#!/usr/bin/env python3
"""Read only existing manifest, runtime bytes, and exact Passenger mount evidence.
No live requests, config edits, shell subprocesses, process inspection, secrets or writes."""
import hashlib
import json
import os
import re
import stat
import sys
from pathlib import Path

def need(ok, code):
    if not ok:
        raise ValueError(code)

def read_regular(path, limit):
    before = path.lstat()
    need(stat.S_ISREG(before.st_mode) and before.st_nlink == 1 and
         before.st_uid == os.getuid() and 0 < before.st_size <= limit and
         path.resolve() == path, "UNSAFE_OBSERVATION_FILE")
    fd = os.open(str(path), os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as handle:
        data = handle.read(limit + 1)
        after = os.fstat(handle.fileno())
    need(len(data) == before.st_size and (before.st_dev, before.st_ino, before.st_mtime_ns, before.st_size) ==
         (after.st_dev, after.st_ino, after.st_mtime_ns, after.st_size), "OBSERVATION_DRIFT")
    return data

def observe(app, route):
    need(app.is_absolute() and route.is_absolute() and app.resolve() == app and route.resolve() == route,
         "NONCANONICAL_OBSERVATION")
    manifest_path = app / "release-manifest.json"
    original = read_regular(manifest_path, 65536)
    manifest = json.loads(original)
    entries = manifest["runtimeFiles"]
    need(manifest["kind"] == "INDEX_AGENT_MINIMAL_RELEASE_V1" and manifest["rootMount"] == "/index-agent" and
         manifest["nodeDependencies"] == [] and manifest["totalFiles"] == 14 and len(entries) == 14 and
         re.fullmatch("[0-9a-f]{40}", manifest["sourceCommit"]), "UNEXPECTED_EXISTING_RUNTIME")
    seen = set()
    for entry in entries:
        name = entry["path"]
        need(re.fullmatch(r"[A-Za-z0-9_./-]+", name) and not name.startswith("/") and
             all(p not in (".", "..", "") for p in name.split("/")) and name not in seen, "UNSAFE_MANIFEST_PATH")
        seen.add(name)
        data = read_regular(app / name, 2*1024*1024)
        need(len(data) == entry["bytes"] and hashlib.sha256(data).hexdigest() == entry["sha256"], "RUNTIME_PARITY_STOP")
    need("package.json" in seen and "index-agent-app.mjs" in seen, "RUNTIME_SHAPE_STOP")
    route_bytes = read_regular(route, 65536)
    mounts = re.findall(r'^\s*PassengerAppRoot\s+(?:"([^"]+)"|(\S+))\s*$', route_bytes.decode("utf-8"), re.M)
    need(len(mounts) == 1 and (mounts[0][0] or mounts[0][1]) == str(app), "PASSENGER_ROOT_STOP")
    need(read_regular(manifest_path, 65536) == original and read_regular(route, 65536) == route_bytes, "OBSERVATION_DRIFT")
    print("EXISTING_INDEX_RUNTIME_SOURCE=" + manifest["sourceCommit"])
    print("EXISTING_INDEX_MANIFEST_SHA256=" + hashlib.sha256(original).hexdigest())
    print("EXISTING_INDEX_RUNTIME_PARITY=14/14_PASS PASSENGER_ROOT_MATCH=PASS SDK_IN_EXISTING_BUNDLE=NO")
    print("PASSENGER_WORKER_COUNT=NOT_ASSERTED TLS_PROXY_RAW_FRAMING=NOT_PROVEN ACCOUNT_QUOTA_AUTHORITY=NOT_ASSERTED")

if __name__ == "__main__":
    try:
        need(len(sys.argv) == 3, "EXACT_APP_AND_ROUTE_REQUIRED")
        observe(Path(sys.argv[1]), Path(sys.argv[2]))
    except Exception as exc:
        # Avoid printing file paths, raw config or arbitrary values from the host.
        print("HOST_OBSERVATION_STOP=" + (str(exc) if isinstance(exc, ValueError) and re.fullmatch("[A-Z_]+", str(exc)) else type(exc).__name__), file=sys.stderr)
        sys.exit(1)
