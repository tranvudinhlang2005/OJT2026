package com.p02.training.testsupport;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.p02.training.common.ApiPaths;
import com.p02.training.security.SecurityConfig;
import jakarta.servlet.http.Cookie;
import java.util.Objects;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Obtains CSRF credentials through the public endpoint, as the browser does. */
public record CsrfClient(Cookie binding, Cookie token) {

    public static CsrfClient bootstrap(MockMvc mvc, Cookie... access) throws Exception {
        MockHttpServletRequestBuilder request = get(ApiPaths.CSRF);
        if (access.length != 0) {
            request.cookie(access);
        }
        return from(mvc.perform(request).andExpect(status().isNoContent()).andReturn().getResponse());
    }

    public static CsrfClient from(MockHttpServletResponse response) {
        return new CsrfClient(Objects.requireNonNull(response.getCookie("__Host-P02-CSRF")),
                Objects.requireNonNull(response.getCookie("XSRF-TOKEN")));
    }

    public MockHttpServletRequestBuilder protect(MockHttpServletRequestBuilder request, Cookie... access) {
        request.cookie(binding, token).header(SecurityConfig.CSRF_HEADER, token.getValue());
        return access.length == 0 ? request : request.cookie(access);
    }
}
