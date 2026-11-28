package com.p02.training;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.p02.training.common.ApiPaths;
import com.p02.training.common.TraceIdFilter;
import com.p02.training.entity.User;
import com.p02.training.entity.enums.UserRole;
import com.p02.training.repository.UserRepository;
import com.p02.training.security.AuthCookies;
import com.p02.training.security.JwtService;
import com.p02.training.testsupport.CsrfClient;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
class SecurityAuditAndLockoutIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private UserRepository users;

    @Autowired
    private JwtService jwt;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void aRoleDenialPersistsTheServerTraceAndFingerprint() throws Exception {
        String username = "p9." + UUID.randomUUID();
        User student = users.saveAndFlush(new User(username, username + "@example.invalid", "x".repeat(60),
                "Audit trace fixture", UserRole.STUDENT));
        Cookie token = new Cookie(AuthCookies.ACCESS_TOKEN, jwt.issue(student.getId(), student.getTokenVersion()));

        var response = mvc.perform(get(ApiPaths.USERS).cookie(token))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.details.eventId", matchesPattern("SEC-[a-f0-9]{16}")))
                .andExpect(jsonPath("$.details.fingerprint", matchesPattern("[a-f0-9]{64}")))
                .andReturn().getResponse();

        String trace = response.getHeader(TraceIdFilter.RESPONSE_HEADER);
        assertThat(trace).isNotBlank();
        String fingerprint = db.queryForObject("""
                SELECT details->>'fingerprint' FROM app_security_log
                WHERE action = 'ACCESS_DENIED' AND username = ? AND details->>'traceId' = ?
                    AND details->>'incidentReason' = 'ACCESS_POLICY'
                    AND details->>'method' = 'GET' AND details->>'path' = '/api/v1/users'
                """, String.class, username, trace);
        assertThat(fingerprint).matches("[a-f0-9]{64}");
        assertThat(response.getContentAsString()).contains(trace, fingerprint);
    }

    @Test
    void accountLockRevokesTheExistingSessionJustOnce() throws Exception {
        String username = "p9." + UUID.randomUUID();
        User student = users.saveAndFlush(new User(username, username + "@example.invalid", passwordEncoder.encode("Fixture-only!8"),
                "Lockout fixture", UserRole.STUDENT));
        int originalVersion = student.getTokenVersion();
        Cookie token = new Cookie(AuthCookies.ACCESS_TOKEN, jwt.issue(student.getId(), originalVersion));
        mvc.perform(get(ApiPaths.AUTH + "/me").cookie(token)).andExpect(status().isOk());
        CsrfClient csrf = CsrfClient.bootstrap(mvc);

        for (int attempt = 1; attempt <= 6; attempt++) {
            mvc.perform(csrf.protect(post(ApiPaths.LOGIN)).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"username\":\"" + username + "\",\"password\":\"invalid-test-value\"}"))
                    .andExpect(status().isUnauthorized());
            assertThat(student.getTokenVersion()).isEqualTo(originalVersion + (attempt < 5 ? 0 : 1));
        }
        assertThat(student.getLockedUntil()).isAfter(Instant.now());
        mvc.perform(get(ApiPaths.AUTH + "/me").cookie(token)).andExpect(status().isUnauthorized());

        student.setLockedUntil(Instant.now().minusSeconds(1));
        users.saveAndFlush(student);
        mvc.perform(get(ApiPaths.AUTH + "/me").cookie(token)).andExpect(status().isUnauthorized());
    }

    @Test
    void aFailedLoginPersistsTheServerTraceWithoutTheUnknownUsername() throws Exception {
        String trace = mvc.perform(CsrfClient.bootstrap(mvc).protect(post(ApiPaths.LOGIN))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"p9.missing.account","password":"invalid-test-value"}
                                """))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.traceId").isNotEmpty())
                .andReturn().getResponse().getHeader(TraceIdFilter.RESPONSE_HEADER);

        assertThat(trace).isNotBlank();
        assertThat(db.queryForObject("""
                SELECT count(*) FROM app_security_log WHERE action = 'LOGIN_FAILED' AND username IS NULL
                AND details->>'traceId' = ?
                AND details::text NOT LIKE '%p9.missing.account%' AND details::text NOT LIKE '%invalid-test-value%'
                """, Long.class, trace)).isEqualTo(1L);
    }
}
