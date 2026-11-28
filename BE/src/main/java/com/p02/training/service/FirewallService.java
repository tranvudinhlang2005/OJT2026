package com.p02.training.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.p02.training.exception.ApiException;
import com.p02.training.exception.ErrorCode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class FirewallService {
    private static final List<Rule> RULES = List.of(
            new Rule(920300, "Thiếu header Accept", "OWASP CRS"),
            new Rule(1008466, "Tín hiệu chẩn đoán WAF", "P02"));
    private static final Pattern IPV4 = Pattern.compile(
            "(?:(?:0|[1-9][0-9]{0,2})\\.){3}(?:0|[1-9][0-9]{0,2})");
    private static final Duration HEARTBEAT_TIMEOUT = Duration.ofSeconds(15);
    private static final Policy EMPTY = new Policy(0L, List.of(), List.of());

    private final Path state;
    private final ObjectMapper mapper;
    private final JdbcTemplate database;

    public FirewallService(@Value("${p02.waf.directory:/var/lib/p02-waf}") String directory, ObjectMapper mapper,
            JdbcTemplate database) {
        this.state = Path.of(directory);
        this.mapper = mapper;
        this.database = database;
    }

    public record Event(Instant at, String category, String action, String ip, String edgeId, Integer httpStatus,
            List<Integer> ruleIds, String traceId) {
    }

    public record GatewayStatus(String mode, boolean healthy, Instant checkedAt, long policyRevision) {
    }

    public record Overview(GatewayStatus gateway, boolean databaseReachable, int eventCount, Map<String, Long> counts) {
    }

    public record Rule(int id, String name, String source) {
    }

    public record Policy(@NotNull @PositiveOrZero Long revision, @NotNull @Size(max = 50) List<@NotBlank String> deniedIps,
            @NotNull @Size(max = 2) List<@NotNull Integer> disabledRules) {
    }

    public Overview overview() {
        List<Event> events = storedEvents();
        Map<String, Long> counts = events.stream().collect(Collectors.groupingBy(
                Event::category, TreeMap::new, Collectors.counting()));
        return new Overview(gatewayStatus(), databaseReachable(), events.size(), counts);
    }

    public List<Event> events() {
        List<Event> events = storedEvents();
        Collections.reverse(events);
        return List.copyOf(events.subList(0, Math.min(events.size(), 100)));
    }

    public List<Rule> rules() {
        return RULES;
    }

    public Policy policy() {
        Path file = policyFile();
        if (Files.notExists(file)) {
            return EMPTY;
        }
        try {
            return mapper.readValue(file.toFile(), Policy.class);
        } catch (IOException e) {
            throw unavailable();
        }
    }

    public synchronized Policy updatePolicy(Policy requested) {
        Path file = policyFile();
        if (!Files.isDirectory(file.getParent())) {
            throw unavailable();
        }
        for (String ip : requested.deniedIps()) {
            if (!IPV4.matcher(ip).matches()
                    || Arrays.stream(ip.split("\\.")).mapToInt(Integer::parseInt).anyMatch(part -> part > 255)) {
                throw ApiException.validation("deniedIps", "Nhập địa chỉ IPv4 hợp lệ.");
            }
        }
        for (int id : requested.disabledRules()) {
            if (RULES.stream().noneMatch(rule -> rule.id() == id)) {
                throw ApiException.validation("disabledRules", "Rule không thuộc danh sách quản lý.");
            }
        }

        Policy existing = policy();
        if (!existing.revision().equals(requested.revision())) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT);
        }
        Policy next = new Policy(existing.revision() + 1,
                List.copyOf(new LinkedHashSet<>(requested.deniedIps())),
                List.copyOf(new LinkedHashSet<>(requested.disabledRules())));
        try {
            Path temporary = Files.createTempFile(file.getParent(), "policy-", ".tmp");
            try {
                mapper.writeValue(temporary.toFile(), next);
                Files.move(temporary, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temporary);
            }
        } catch (IOException e) {
            throw unavailable();
        }
        return next;
    }

    private Path policyFile() {
        return state.resolve("policy/policy.json");
    }

    private boolean databaseReachable() {
        try {
            return Integer.valueOf(1).equals(database.queryForObject("SELECT 1", Integer.class));
        } catch (DataAccessException e) {
            return false;
        }
    }

    private GatewayStatus gatewayStatus() {
        try {
            GatewayStatus status = mapper.readValue(state.resolve("events/status.json").toFile(), GatewayStatus.class);
            if (status.checkedAt() != null && status.checkedAt().isAfter(Instant.now().minus(HEARTBEAT_TIMEOUT))) {
                return status;
            }
        } catch (IOException e) {
            return new GatewayStatus("UNAVAILABLE", false, null, -1);
        }
        return new GatewayStatus("UNAVAILABLE", false, null, -1);
    }

    private List<Event> storedEvents() {
        List<Event> results = new ArrayList<>();
        for (String name : List.of("events.previous.ndjson", "events.ndjson")) {
            Path file = state.resolve("events").resolve(name);
            try {
                if (Files.size(file) <= 800_000) {
                    try (var lines = Files.lines(file)) {
                        lines.forEachOrdered(line -> readEvent(line, results));
                    }
                }
            } catch (IOException e) {
                // A file can be missing before the first event or briefly during rotation.
            }
        }
        return results;
    }

    private void readEvent(String line, List<Event> results) {
        try {
            Event event = mapper.readValue(line, Event.class);
            if (event != null && event.at() != null && event.category() != null) {
                results.add(event);
            }
        } catch (JsonProcessingException e) {
            // Ignore a partially written line; never log its content.
        }
    }

    private static ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "WAF_UNAVAILABLE",
                "Không thể kết nối với trạng thái WAF.", Map.of());
    }
}
