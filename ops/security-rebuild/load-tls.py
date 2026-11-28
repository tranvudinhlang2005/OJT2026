"""Load an existing candidate certificate and key into its dedicated Docker volume."""

import io
import json
from pathlib import Path
import subprocess
import sys
import tarfile


PROJECT = "ojt2026_security_rebuild_20261128"
VOLUME = f"{PROJECT}_tlsmaterial"
LABELS = {
    "com.docker.compose.project": PROJECT,
    "com.docker.compose.volume": "tlsmaterial",
}


def main():
    directory = Path(sys.argv[1])
    archive = io.BytesIO()
    with tarfile.open(fileobj=archive, mode="w") as tar:
        for name, mode in [("tls.crt", 0o644), ("tls.key", 0o600)]:
            path = directory / name
            data = path.read_bytes()
            entry = tarfile.TarInfo(name)
            entry.mode = mode
            entry.size = len(data)
            tar.addfile(entry, io.BytesIO(data))

    result = subprocess.run(["docker", "volume", "ls", "-q"], check=True, capture_output=True, text=True)
    if VOLUME not in result.stdout.splitlines():
        arguments = ["docker", "volume", "create"]
        for key, value in LABELS.items():
            arguments.extend(["--label", f"{key}={value}"])
        subprocess.run([*arguments, VOLUME], check=True)

    details = subprocess.check_output(["docker", "volume", "inspect", VOLUME], text=True)
    labels = json.loads(details)[0]["Labels"]
    if any(labels.get(key) != value for key, value in LABELS.items()):
        raise RuntimeError("Candidate TLS volume ownership does not match")
    subprocess.run([
        "docker", "run", "--rm", "-i", "--network", "none",
        "--mount", f"type=volume,source={VOLUME},target=/run/lab-tls",
        "--entrypoint", "sh", "nginx:1.27-alpine", "-ec",
        'set -C; test ! -e /run/lab-tls/tls.crt; test ! -e /run/lab-tls/tls.key; '
        'tar -xf - -C /run/lab-tls; chmod 600 /run/lab-tls/tls.key',
    ], input=archive.getvalue(), check=True)


if __name__ == "__main__":
    main()
