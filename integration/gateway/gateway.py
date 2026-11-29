"""Run the loopback lab gateway and project audit matches to IDs only."""

import json
import os
from pathlib import Path
import re
import selectors
import signal
import subprocess

AUDIT = Path("/tmp/ojt-audit/stream")
EDGE_ID = re.compile(r"[a-f0-9]{32}")
RULE_ID = re.compile(r"[0-9]{1,8}")
FRAME_LIMIT = 1024 * 1024


def publish(frame):
    try:
        transaction = json.loads(frame)["transaction"]
        edge = transaction["unique_id"]
        if not isinstance(edge, str) or not EDGE_ID.fullmatch(edge):
            return
        ids = set()
        for message in transaction.get("messages", []):
            value = str(message.get("details", {}).get("ruleId", ""))
            if RULE_ID.fullmatch(value):
                ids.add(int(value))
    except (ValueError, TypeError, KeyError, AttributeError, RecursionError):
        print('{"wafDiagnostic":"invalid_audit_frame"}', flush=True)
        return
    if ids:
        print(json.dumps({"wafEdgeId": edge, "ruleIds": sorted(ids)[:64]}), flush=True)


def drain(fd, nginx):
    pending = bytearray()
    oversized = False
    with selectors.DefaultSelector() as selector:
        selector.register(fd, selectors.EVENT_READ)
        while nginx.poll() is None:
            if not selector.select(timeout=0.25):
                continue
            parts = os.read(fd, 65536).split(b"\n")
            for index, part in enumerate(parts):
                if not oversized and len(pending) + len(part) <= FRAME_LIMIT:
                    pending.extend(part)
                else:
                    pending.clear()
                    oversized = True
                if index < len(parts) - 1:
                    if oversized:
                        print('{"wafDiagnostic":"oversize_audit_frame"}', flush=True)
                    elif pending:
                        publish(pending)
                    pending.clear()
                    oversized = False


def main():
    AUDIT.parent.mkdir(mode=0o700)
    os.mkfifo(AUDIT, 0o600)
    fd = os.open(AUDIT, os.O_RDWR | os.O_NONBLOCK)
    try:
        nginx = subprocess.Popen(["nginx", "-g", "daemon off;"])
        for stop in (signal.SIGTERM, signal.SIGINT):
            signal.signal(stop, lambda *_: nginx.send_signal(signal.SIGQUIT))
        try:
            drain(fd, nginx)
            return nginx.wait()
        finally:
            if nginx.poll() is None:
                nginx.terminate()
                nginx.wait(timeout=10)
    finally:
        os.close(fd)


if __name__ == "__main__":
    raise SystemExit(main())
