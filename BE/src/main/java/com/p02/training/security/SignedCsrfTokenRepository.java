package com.p02.training.security;

import com.p02.training.config.JwtProperties;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.DefaultCsrfToken;
import org.springframework.web.util.WebUtils;

/** Signed double-submit tokens scoped to the browser challenge and, after login, its access token. */
public final class SignedCsrfTokenRepository implements CsrfTokenRepository {

    private static final String COOKIE = "XSRF-TOKEN";
    private static final String BINDING_COOKIE = "__Host-P02-CSRF";
    private static final String NEW_BINDING = SignedCsrfTokenRepository.class.getName() + ".binding";
    private static final String ALGORITHM = "HmacSHA256";
    private static final Duration LIFETIME = Duration.ofMinutes(30);
    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Pattern BINDING_FORMAT = Pattern.compile("[A-Za-z0-9_-]{32}");
    private static final Pattern TOKEN_FORMAT =
            Pattern.compile("[0-9]{1,18}\\.[A-Za-z0-9_-]{32}\\.[A-Za-z0-9_-]{43}");

    private final SecureRandom random = new SecureRandom();
    private final SecretKeySpec signingKey;
    private final Clock clock;

    public SignedCsrfTokenRepository(JwtProperties properties, Clock clock) {
        SecretKeySpec master = new SecretKeySpec(properties.secret().getBytes(StandardCharsets.UTF_8), ALGORITHM);
        signingKey = new SecretKeySpec(hmac(master, "p02/csrf/v1"), ALGORITHM);
        this.clock = clock;
    }

    @Override
    public CsrfToken generateToken(HttpServletRequest request) {
        String freshBinding = nonce();
        request.setAttribute(NEW_BINDING, freshBinding);
        return issue(freshBinding, authenticatedSession(request));
    }

    @Override
    public CsrfToken loadToken(HttpServletRequest request) {
        Cookie tokenCookie = WebUtils.getCookie(request, COOKIE);
        Cookie bindingCookie = WebUtils.getCookie(request, BINDING_COOKIE);
        if (tokenCookie == null || bindingCookie == null) {
            return null;
        }

        String binding = bindingCookie.getValue();
        String value = tokenCookie.getValue();
        if (binding == null || value == null
                || !BINDING_FORMAT.matcher(binding).matches() || !TOKEN_FORMAT.matcher(value).matches()) {
            return null;
        }

        int expiryEnd = value.indexOf('.');
        if (Long.parseLong(value.substring(0, expiryEnd)) <= clock.instant().getEpochSecond()) {
            return null;
        }

        int signatureStart = value.lastIndexOf('.') + 1;
        byte[] expected = ENCODER.encode(signature(binding, authenticatedSession(request),
                value.substring(0, signatureStart - 1)));
        byte[] received = value.substring(signatureStart).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, received) ? token(value) : null;
    }

    @Override
    public void saveToken(CsrfToken token, HttpServletRequest request, HttpServletResponse response) {
        if (token == null) {
            clearCookies(response);
            return;
        }

        String binding = (String) request.getAttribute(NEW_BINDING);
        if (binding == null) {
            throw new IllegalStateException("CSRF generation did not provide a browser binding");
        }
        writeCookies(response, binding, token.getToken(), LIFETIME);
    }

    /** Replace the anonymous challenge when authentication succeeds, using the newly issued access token. */
    public void startSession(HttpServletResponse response, String accessToken) {
        String binding = nonce();
        writeCookies(response, binding, issue(binding, accessToken).getToken(), LIFETIME);
    }

    public void clearCookies(HttpServletResponse response) {
        writeCookies(response, "", "", Duration.ZERO);
    }

    private CsrfToken issue(String binding, String session) {
        String payload = clock.instant().plus(LIFETIME).getEpochSecond() + "." + nonce();
        return token(payload + "." + ENCODER.encodeToString(signature(binding, session, payload)));
    }

    private byte[] signature(String binding, String session, String payload) {
        return hmac(signingKey, binding + "." + payload + "." + session);
    }

    private static String authenticatedSession(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof AuthenticatedUser
                ? AuthCookies.read(request).orElse("")
                : "";
    }

    private static CsrfToken token(String value) {
        return new DefaultCsrfToken(SecurityConfig.CSRF_HEADER, "_csrf", value);
    }

    private String nonce() {
        byte[] bytes = new byte[24];
        random.nextBytes(bytes);
        return ENCODER.encodeToString(bytes);
    }

    private static byte[] hmac(SecretKeySpec key, String input) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(key);
            return mac.doFinal(input.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("CSRF signature is unavailable", ex);
        }
    }

    private static void writeCookies(HttpServletResponse response, String binding, String token, Duration maxAge) {
        response.addHeader(HttpHeaders.SET_COOKIE, cookie(BINDING_COOKIE, binding, true, maxAge).toString());
        response.addHeader(HttpHeaders.SET_COOKIE, cookie(COOKIE, token, false, maxAge).toString());
    }

    private static ResponseCookie cookie(String name, String value, boolean httpOnly, Duration maxAge) {
        return ResponseCookie.from(name, value).secure(true).httpOnly(httpOnly).sameSite("Strict")
                .path("/").maxAge(maxAge).build();
    }
}
