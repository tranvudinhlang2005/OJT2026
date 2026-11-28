package com.p02.training.audit;

import com.p02.training.entity.enums.SecurityAction;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;

/** Public correlation metadata for a rejection that was recorded in the security audit. */
public record SecurityIncident(String eventId, String fingerprint, String traceId, Reason reason) {

    public enum Reason {
        ACCESS_POLICY, CSRF_INVALID, AUTHENTICATION_REJECTED
    }

    static SecurityIncident create(SecurityAction action, Reason reason, String traceId) {
        // Hash only versioned event types and the server-generated trace ID.
        String normalized = "ojt-security-incident-v1\n" + action.name() + "\n" + reason.name()
                + "\n" + UUID.fromString(traceId);
        String fingerprint = sha256(normalized);
        return new SecurityIncident("SEC-" + fingerprint.substring(0, 16), fingerprint, traceId, reason);
    }

    public static SecurityIncident fromAudit(SecurityAction action, Map<String, Object> details) {
        if (details == null || !(details.get("traceId") instanceof String traceId)
                || !(details.get("incidentReason") instanceof String reason)
                || !details.containsKey("fingerprint")) {
            return null;
        }
        try {
            SecurityIncident incident = create(action, Reason.valueOf(reason), traceId);
            return incident.eventId().equals(details.get("eventId"))
                    && incident.fingerprint().equals(details.get("fingerprint")) ? incident : null;
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    private static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }
}
