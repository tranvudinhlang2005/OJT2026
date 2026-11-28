"""Project only approved WAF fields to the dashboard volume."""

from collections import OrderedDict
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import os
from pathlib import Path
import re
import signal
import socket
import subprocess
import threading
import time

RUN = Path("/run/p02-waf")
DATA = Path("/var/lib/p02-waf")
EVENTS = DATA / "events" / "events.ndjson"
STATUS = DATA / "events" / "status.json"
POLICY = DATA / "policy" / "policy.json"
MANAGED_RULES = {920300, 1008466}
POLICY_DEFAULT = (0, frozenset(), frozenset())
EDGE_ID = re.compile(r"[a-f0-9]{32}\Z")
TRACE_ID = re.compile(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\Z")
MAX_EVENTS_BYTES = 750_000
MAX_CORRELATIONS = 4096

current = POLICY_DEFAULT
event_lock = threading.Lock()
correlation_lock = threading.Lock()
recent_access = OrderedDict()
pending_audits = OrderedDict()
stop = threading.Event()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def write_json(path, value):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, separators=(",", ":")) + "\n", encoding="ascii")
    temporary.replace(path)


def normalize_ip(address):
    return str(ipaddress.ip_address(address))


def append_event(category, action, ip, edge_id, status, rules, trace_id=None):
    if not isinstance(edge_id, str) or not EDGE_ID.fullmatch(edge_id):
        return
    try:
        address = normalize_ip(ip)
    except ValueError:
        return
    event = {"at": now(), "category": category, "action": action, "ip": address, "edgeId": edge_id,
             "httpStatus": status if isinstance(status, int) and 100 <= status <= 599 else None,
             "traceId": trace_id if isinstance(trace_id, str) and TRACE_ID.fullmatch(trace_id) else None,
             "ruleIds": rules}
    line = json.dumps(event, separators=(",", ":"))
    with event_lock:
        if EVENTS.exists() and EVENTS.stat().st_size >= MAX_EVENTS_BYTES:
            EVENTS.replace(EVENTS.with_name("events.previous.ndjson"))
        with EVENTS.open("a", encoding="ascii") as output:
            output.write(line + "\n")


def category(rule_ids):
    for key, name in ((942, "SQL_INJECTION"), (941, "XSS"), (930, "PATH_TRAVERSAL")):
        if any(rule // 1000 == key for rule in rule_ids):
            return name
    return "DIAGNOSTIC" if 1008466 in rule_ids and len(rule_ids) == 1 else "REQUEST_POLICY"


def publish_audit(edge_id, ip, ids, access=None):
    row = access or {}
    append_event(category(ids), "DETECTED", ip, edge_id, row.get("status"), sorted(ids)[:30], row.get("traceId"))


def remember_audit(edge_id, ip, ids):
    if not isinstance(edge_id, str) or not EDGE_ID.fullmatch(edge_id):
        return
    with correlation_lock:
        access = recent_access.pop(edge_id, None)
        if access is None:
            pending_audits[edge_id] = (time.monotonic(), ip, ids)
            if len(pending_audits) > MAX_CORRELATIONS:
                old_id, (_, old_ip, old_ids) = pending_audits.popitem(last=False)
                publish_audit(old_id, old_ip, old_ids)
            return
    publish_audit(edge_id, ip, ids, access)


def flush_late_audits():
    older_than = time.monotonic() - 5
    with correlation_lock:
        while pending_audits and next(iter(pending_audits.values()))[0] < older_than:
            edge_id, (_, ip, ids) = pending_audits.popitem(last=False)
            publish_audit(edge_id, ip, ids)


def collect_audit():
    with os.fdopen(os.open(RUN / "audit.fifo", os.O_RDWR), "rb") as source:
        audit_ready.set()
        while not stop.is_set():
            line = source.readline(1_048_576)
            if not line.endswith(b"\n"):
                while line and not line.endswith(b"\n"):
                    line = source.readline(1_048_576)
                continue
            try:
                tx = json.loads(line)["transaction"]
                details = (entry.get("details", {}) for entry in tx.get("messages", []))
                ids = {int(str(row["ruleId"])) for row in details
                       if str(row.get("ruleId", "")).isdigit() and len(str(row["ruleId"])) <= 8}
                if ids:
                    remember_audit(tx["unique_id"], tx["client_ip"], ids)
            except (TypeError, ValueError, KeyError, AttributeError):
                # Never echo the raw record when the format is unexpected.
                continue


def collect_access(sock):
    while not stop.is_set():
        data, _ = sock.recvfrom(4096)
        try:
            record = json.loads(data[data.index(b"{"):])
            edge_id = record["edgeId"]
            if not isinstance(edge_id, str) or not EDGE_ID.fullmatch(edge_id):
                continue
            if record.get("status") == 429 and record.get("limit") == "REJECTED":
                append_event("RATE_LIMIT", "BLOCKED", record["ip"], record["edgeId"], 429, [])
            with correlation_lock:
                pending = pending_audits.pop(edge_id, None)
                if pending is None:
                    recent_access[edge_id] = {"status": record.get("status"), "traceId": record.get("traceId")}
                    if len(recent_access) > MAX_CORRELATIONS:
                        recent_access.popitem(last=False)
            if pending is not None:
                _, ip, ids = pending
                publish_audit(edge_id, ip, ids, record)
        except (TypeError, ValueError, KeyError):
            continue


class LocalPolicy(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == "/health":
            healthy = audit_thread.is_alive() and access_thread.is_alive() and not stop.is_set()
            self.reply(204 if healthy else 503)
        elif self.path == "/ip":
            address = self.headers.get("X-P02-Checked-Ip", "")
            try:
                address = normalize_ip(address)
            except ValueError:
                self.reply(503)
                return
            denied = address in current[1]
            if denied:
                append_event("IP_DENYLIST", "BLOCKED", address, self.headers.get("X-P02-Edge-Id"), 403, [])
            self.reply(403 if denied else 204)
        else:
            self.reply(404)

    def reply(self, code):
        self.send_response(code)
        self.end_headers()


def read_policy():
    if not POLICY.exists():
        return POLICY_DEFAULT
    data = json.loads(POLICY.read_text(encoding="ascii"))
    addresses = frozenset(normalize_ip(value) for value in data["deniedIps"])
    disabled = frozenset(data["disabledRules"])
    if not disabled <= MANAGED_RULES or len(addresses) > 50:
        raise ValueError("invalid policy")
    return int(data["revision"]), addresses, disabled


def exclusions(disabled):
    path = RUN / "exclusions.conf"
    temporary = path.with_suffix(".tmp")
    temporary.write_text("".join(f"SecRuleRemoveById {rid}\n" for rid in sorted(disabled)), encoding="ascii")
    temporary.replace(path)


def refresh(nginx):
    global current
    latest = read_policy()
    if latest == current:
        return
    if latest[2] != current[2]:
        exclusions(latest[2])
        check = subprocess.run(["nginx", "-t"], capture_output=True, check=False)
        if check.returncode:
            exclusions(current[2])
            raise ValueError("invalid Nginx configuration")
        nginx.send_signal(signal.SIGHUP)
    current = latest


def gateway():
    global current, audit_ready, audit_thread, access_thread
    RUN.mkdir(exist_ok=True)
    (DATA / "events").mkdir(exist_ok=True)
    POLICY.parent.mkdir(exist_ok=True)
    os.chown(POLICY.parent, 100, 101)
    os.chmod(POLICY.parent, 0o750)
    current = read_policy()

    fifo = RUN / "audit.fifo"
    os.mkfifo(fifo, 0o600)
    os.chown(fifo, 101, 101)
    audit_ready = threading.Event()
    audit_thread = threading.Thread(target=collect_audit, daemon=True)
    audit_thread.start()
    if not audit_ready.wait(5):
        raise RuntimeError("WAF audit reader unavailable")
    access_socket = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    access_socket.bind(("127.0.0.1", 8091))
    access_thread = threading.Thread(target=collect_access, args=(access_socket,), daemon=True)
    access_thread.start()
    local = ThreadingHTTPServer(("127.0.0.1", 8090), LocalPolicy)
    threading.Thread(target=local.serve_forever, daemon=True).start()

    exclusions(current[2])
    subprocess.run(["nginx", "-t"], check=True)
    nginx = subprocess.Popen(["nginx", "-g", "daemon off;"])
    signal.signal(signal.SIGTERM, lambda *_: stop.set())
    signal.signal(signal.SIGINT, lambda *_: stop.set())
    try:
        while nginx.poll() is None and not stop.is_set():
            accepted = True
            try:
                refresh(nginx)
            except (OSError, ValueError, TypeError, KeyError):
                accepted = False
            flush_late_audits()
            readers = audit_thread.is_alive() and access_thread.is_alive()
            write_json(STATUS, {"mode": "DETECTION_ONLY", "healthy": readers and accepted, "checkedAt": now(),
                                "policyRevision": current[0]})
            if not readers:
                break
            stop.wait(2)
        return 0 if stop.is_set() else 1
    finally:
        if nginx.poll() is None:
            nginx.send_signal(signal.SIGQUIT)
            nginx.wait(timeout=12)


if __name__ == "__main__":
    raise SystemExit(gateway())
