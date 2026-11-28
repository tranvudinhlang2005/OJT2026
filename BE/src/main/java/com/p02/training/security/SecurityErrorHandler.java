package com.p02.training.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.p02.training.audit.SecurityAuditLogger;
import com.p02.training.audit.SecurityIncident;
import com.p02.training.common.ApiPaths;
import com.p02.training.dto.response.ApiErrorResponse;
import com.p02.training.entity.enums.SecurityAction;
import com.p02.training.exception.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.stereotype.Component;

/**
 * Writes the standard error body for failures raised in the filter chain, outside MVC.
 *
 * <p>Spring's CSRF filter runs before authorization, but spec 0.3 checks the session (401) before
 * CSRF (403). An anonymous CSRF failure is therefore a 401, except on the public login endpoint,
 * which has no session to check. {@link JwtAuthenticationFilter} runs before CsrfFilter, so a
 * logged-in user is already known here.
 *
 * <p>Role refusals and authenticated CSRF refusals are written to AppSecurityLog as ACCESS_DENIED
 * in an independent transaction. The original status and error code are preserved.
 */
@Component
public class SecurityErrorHandler implements AuthenticationEntryPoint, AccessDeniedHandler {

    private static final Set<String> LOGGED_METHODS =
            Set.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS");
    private static final Pattern SAFE_AUDIT_PATH = Pattern.compile(ApiPaths.V1
            + "/(?:auth|users|courses|instructors|students|classes|sessions|rooms|enrollments|me|dashboard|audit)"
            + "(?:/(?:[0-9]{1,19}|me|csrf|login|logout|password|reset-password|status|role|activate|deactivate"
            + "|instructor|capacity|publish|unpublish|start|cancel|sessions|students|attendance|lock|unlock"
            + "|results|submit|return|confirm|complete|enrollments|schedule|security-alerts|grade-logs"
            + "|overview|classes|summary|semesters)){0,4}");

    private final ObjectMapper objectMapper;
    private final SecurityAuditLogger auditLogger;

    public SecurityErrorHandler(ObjectMapper objectMapper, SecurityAuditLogger auditLogger) {
        this.objectMapper = objectMapper;
        this.auditLogger = auditLogger;
    }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
            AuthenticationException authException) throws IOException {
        writeError(response, ErrorCode.UNAUTHENTICATED);
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
            AccessDeniedException accessDeniedException) throws IOException {
        ErrorCode errorCode = resolve(request, accessDeniedException);
        Map<String, ?> publicDetails = Map.of();
        if (errorCode == ErrorCode.FORBIDDEN) {
            publicDetails = auditLogger.recordIndependently(
                    SecurityAction.ACCESS_DENIED, currentUsername(), requestDetails(request))
                    .map(SecurityErrorHandler::publicIncidentDetails).orElseGet(Map::of);
        } else if (errorCode == ErrorCode.CSRF_INVALID && isAuthenticated()) {
            publicDetails = auditLogger.recordIndependently(SecurityAction.ACCESS_DENIED, currentUsername(),
                    requestDetails(request), SecurityIncident.Reason.CSRF_INVALID)
                    .map(SecurityErrorHandler::publicIncidentDetails).orElseGet(Map::of);
        }
        writeError(response, errorCode, publicDetails);
    }

    /** Writes the spec 0.4 error body. Also used by {@link LoginRateLimitFilter}. */
    public void writeError(HttpServletResponse response, ErrorCode errorCode) throws IOException {
        writeError(response, errorCode, Map.of());
    }

    private void writeError(HttpServletResponse response, ErrorCode errorCode, Map<String, ?> details)
            throws IOException {
        response.setStatus(errorCode.status().value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        objectMapper.writeValue(response.getWriter(), ApiErrorResponse.of(errorCode.name(), errorCode.message(), details));
    }

    private static Map<String, String> publicIncidentDetails(SecurityIncident incident) {
        return Map.of("eventId", incident.eventId(), "fingerprint", incident.fingerprint());
    }

    private static Map<String, Object> requestDetails(HttpServletRequest request) {
        String method = request.getMethod();
        String path = request.getRequestURI();
        return Map.of("method", LOGGED_METHODS.contains(method) ? method : "OTHER",
                "path", path.length() <= 255 && SAFE_AUDIT_PATH.matcher(path).matches() ? path : "[redacted]");
    }

    private static ErrorCode resolve(HttpServletRequest request, AccessDeniedException exception) {
        if (!(exception instanceof CsrfException)) {
            return ErrorCode.FORBIDDEN;
        }
        boolean publicEndpoint = ApiPaths.LOGIN.equals(request.getRequestURI());
        return isAuthenticated() || publicEndpoint ? ErrorCode.CSRF_INVALID : ErrorCode.UNAUTHENTICATED;
    }

    private static boolean isAuthenticated() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null
                && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken);
    }

    /** Only a real account's username is logged (A-21). */
    private static String currentUsername() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getPrincipal() instanceof AuthenticatedUser user
                ? user.username()
                : null;
    }

}
