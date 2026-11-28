package com.p02.training.security;

import com.p02.training.common.ApiPaths;
import com.p02.training.common.TraceIdFilter;
import com.p02.training.config.AppProperties;
import com.p02.training.config.JwtProperties;
import com.p02.training.entity.enums.UserRole;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.util.Collections;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.NullSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Security filter chain and the central role rules.
 *
 * <p>Filter order: JWT cookie authentication → CSRF → login rate limit → authorization. Role rules
 * live only in {@link #securityFilterChain}, so every role check is in one place and its refusals
 * are logged by {@link SecurityErrorHandler}. Roles come from the database through
 * {@link AccessTokenAuthenticator}.
 */
@Configuration
public class SecurityConfig {

    public static final String CSRF_HEADER = "X-XSRF-TOKEN";

    /** The profile in which the OpenAPI docs and Swagger UI are public. */
    public static final String DEV_PROFILE = "dev";
    static final String[] OPENAPI_PATHS = {"/v3/api-docs", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html"};

    private static final String ADMIN = UserRole.TRAINING_ADMIN.name();
    private static final String INSTRUCTOR = UserRole.INSTRUCTOR.name();
    private static final String STUDENT = UserRole.STUDENT.name();
    private static final String MANAGER = UserRole.TRAINING_MANAGER.name();

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, SecurityErrorHandler errorHandler,
            AccessTokenAuthenticator accessTokenAuthenticator, LoginRateLimiter loginRateLimiter,
            Environment environment, AppProperties properties, SignedCsrfTokenRepository csrfTokens) throws Exception {
        boolean dev = environment.acceptsProfiles(Profiles.of(DEV_PROFILE));
        http
                .cors(Customizer.withDefaults())
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfTokens)
                        .csrfTokenRequestHandler(csrfHeaderHandler(properties.cors().allowedOrigin())))
                // The JWT filter rebuilds authentication on each read. Login explicitly rotates CSRF.
                .securityContext(context -> context.securityContextRepository(new NullSecurityContextRepository()))
                .sessionManagement(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .addFilterBefore(new JwtAuthenticationFilter(accessTokenAuthenticator), CsrfFilter.class)
                .addFilterAfter(new LoginRateLimitFilter(loginRateLimiter, errorHandler), CsrfFilter.class)
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(errorHandler)
                        .accessDeniedHandler(errorHandler))
                // OpenAPI docs and Swagger UI: public in the dev profile only. Elsewhere springdoc is
                // disabled and these paths fall through to the authenticated rule below.
                .authorizeHttpRequests(authorize -> {
                    if (dev) {
                        authorize.requestMatchers(OPENAPI_PATHS).permitAll();
                    }
                })
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers(HttpMethod.GET, ApiPaths.CSRF).permitAll()
                        .requestMatchers(HttpMethod.POST, ApiPaths.LOGIN).permitAll()
                        // TR01 account management: Training Admin only (spec part 3).
                        .requestMatchers(ApiPaths.USERS, ApiPaths.USERS + "/**").hasRole(ADMIN)
                        // TR02: every role reads courses (non-Admins see active ones only, in the
                        // service); only Training Admins write.
                        .requestMatchers(HttpMethod.GET, ApiPaths.COURSES, ApiPaths.COURSES + "/**").authenticated()
                        .requestMatchers(ApiPaths.COURSES, ApiPaths.COURSES + "/**").hasRole(ADMIN)
                        // TR03: an instructor reads only their own profile; everything else is Admin.
                        // Must come before the general rule, which also matches /me.
                        .requestMatchers(HttpMethod.GET, ApiPaths.MY_INSTRUCTOR_PROFILE).hasRole(INSTRUCTOR)
                        .requestMatchers(ApiPaths.INSTRUCTORS, ApiPaths.INSTRUCTORS + "/**").hasRole(ADMIN)
                        // TR04: a student reads only their own profile; everything else is Admin
                        // (a student calling /students/{id} gets 403).
                        .requestMatchers(HttpMethod.GET, ApiPaths.MY_STUDENT_PROFILE).hasRole(STUDENT)
                        // TR10 "my enrollments": Student. Must come before the general /students rule.
                        .requestMatchers(HttpMethod.GET, ApiPaths.MY_ENROLLMENTS).hasRole(STUDENT)
                        // TR15 "my results": Student. Must come before the general /students rule.
                        .requestMatchers(HttpMethod.GET, ApiPaths.MY_RESULTS).hasRole(STUDENT)
                        .requestMatchers(ApiPaths.STUDENTS, ApiPaths.STUDENTS + "/**").hasRole(ADMIN)
                        // TR06 rooms: Admin only, reads included.
                        .requestMatchers(ApiPaths.ROOMS, ApiPaths.ROOMS + "/**").hasRole(ADMIN)
                        // TR06: every role reads a class's sessions; the service limits the scope.
                        .requestMatchers(HttpMethod.GET, ApiPaths.CLASSES + "/*/sessions").authenticated()
                        // TR05, TR06, TR07 writes: Admin only. Listed one by one, so later features
                        // under /classes and /sessions (TR09-TR16) set their own rules.
                        .requestMatchers(HttpMethod.POST, ApiPaths.CLASSES).hasRole(ADMIN)
                        .requestMatchers(HttpMethod.PUT, ApiPaths.CLASSES + "/*", ApiPaths.CLASSES + "/*/instructor")
                        .hasRole(ADMIN)
                        .requestMatchers(HttpMethod.PATCH, ApiPaths.CLASSES + "/*/capacity").hasRole(ADMIN)
                        .requestMatchers(HttpMethod.POST, ApiPaths.CLASSES + "/*/publish", ApiPaths.CLASSES + "/*/unpublish",
                                ApiPaths.CLASSES + "/*/start", ApiPaths.CLASSES + "/*/cancel",
                                ApiPaths.CLASSES + "/*/sessions")
                        .hasRole(ADMIN)
                        .requestMatchers(HttpMethod.DELETE, ApiPaths.CLASSES + "/*").hasRole(ADMIN)
                        .requestMatchers(HttpMethod.PUT, ApiPaths.SESSIONS + "/*").hasRole(ADMIN)
                        .requestMatchers(HttpMethod.DELETE, ApiPaths.SESSIONS + "/*").hasRole(ADMIN)
                        // TR10, TR12: only students register and cancel (others: 403 + ACCESS_DENIED).
                        .requestMatchers(HttpMethod.POST, ApiPaths.ENROLLMENTS, ApiPaths.ENROLLMENTS + "/*/cancel")
                        .hasRole(STUDENT)
                        // TR13: Admin or Instructor; Students and Managers get 403 + ACCESS_DENIED. The
                        // service then limits an instructor to their own classes.
                        .requestMatchers(HttpMethod.GET, ApiPaths.CLASSES + "/*/students").hasAnyRole(ADMIN, INSTRUCTOR)
                        // TR14 attendance: view Admin or Instructor; save and lock Instructor; unlock
                        // Admin. The service limits an instructor to their assigned classes.
                        .requestMatchers(HttpMethod.GET, ApiPaths.SESSIONS + "/*/attendance")
                        .hasAnyRole(ADMIN, INSTRUCTOR)
                        .requestMatchers(HttpMethod.PUT, ApiPaths.SESSIONS + "/*/attendance").hasRole(INSTRUCTOR)
                        .requestMatchers(HttpMethod.POST, ApiPaths.SESSIONS + "/*/lock").hasRole(INSTRUCTOR)
                        .requestMatchers(HttpMethod.POST, ApiPaths.SESSIONS + "/*/unlock").hasRole(ADMIN)
                        // TR15 results: view Admin or Instructor; save and submit Instructor (assigned,
                        // checked in the service).
                        .requestMatchers(HttpMethod.GET, ApiPaths.CLASSES + "/*/results").hasAnyRole(ADMIN, INSTRUCTOR)
                        .requestMatchers(HttpMethod.PUT, ApiPaths.CLASSES + "/*/results").hasRole(INSTRUCTOR)
                        .requestMatchers(HttpMethod.POST, ApiPaths.CLASSES + "/*/results/submit").hasRole(INSTRUCTOR)
                        // TR16: Admin only; Instructors and Students get 403.
                        .requestMatchers(HttpMethod.POST, ApiPaths.CLASSES + "/*/results/return",
                                ApiPaths.CLASSES + "/*/results/confirm", ApiPaths.CLASSES + "/*/complete")
                        .hasRole(ADMIN)
                        // TR17: Student or Instructor; Admins and Managers get 403.
                        .requestMatchers(HttpMethod.GET, ApiPaths.MY_SCHEDULE).hasAnyRole(STUDENT, INSTRUCTOR)
                        // TR18: dashboard for Admin and Manager; grade audit for Admin only.
                        .requestMatchers(ApiPaths.DASHBOARD, ApiPaths.DASHBOARD + "/**").hasAnyRole(ADMIN, MANAGER)
                        .requestMatchers(ApiPaths.AUDIT, ApiPaths.AUDIT + "/**").hasRole(ADMIN)
                        .requestMatchers(HttpMethod.GET, ApiPaths.FIREWALL + "/overview").hasAnyRole(ADMIN, MANAGER)
                        .requestMatchers(ApiPaths.FIREWALL, ApiPaths.FIREWALL + "/**").hasRole(ADMIN)
                        // TR09 (GET /classes, /classes/{id}): every logged-in role, scoped by the
                        // service; covered by the rule below.
                        .anyRequest().authenticated());
        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(AppProperties properties) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(List.of(properties.cors().allowedOrigin()));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Content-Type", CSRF_HEADER));
        configuration.setExposedHeaders(List.of(TraceIdFilter.RESPONSE_HEADER));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SignedCsrfTokenRepository csrfTokens(JwtProperties properties, Clock clock) {
        return new SignedCsrfTokenRepository(properties, clock);
    }

    private static CsrfTokenRequestAttributeHandler csrfHeaderHandler(String allowedOrigin) {
        return new CsrfTokenRequestAttributeHandler() {
            @Override
            public String resolveCsrfTokenValue(HttpServletRequest request, CsrfToken token) {
                List<String> origins = Collections.list(request.getHeaders(HttpHeaders.ORIGIN));
                // A client without an Origin still needs the signed cookie/header pair.
                if (!origins.isEmpty() && !origins.equals(List.of(allowedOrigin))) {
                    return null;
                }
                return request.getHeader(token.getHeaderName());
            }
        };
    }
}
