#!/usr/bin/env python3
"""Extract only pinned runtime dependencies from the already accepted private MCPB."""
import hashlib
import json
import runpy
import stat
import sys
import zipfile
from pathlib import Path

MIB = 1024 * 1024
SHA = "56337ce11a64b29a6611278e3868e44bc692401120ad51908ce7fbbd68cddbd2"
PRIOR_SIZE = 3513346
PINS = {"node_modules/@modelcontextprotocol/core": "2.4.0",
        "node_modules/@modelcontextprotocol/server": "2.4.0",
        "node_modules/zod": "4.6.7"}


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def main():
    need(len(sys.argv) == 2, "exact prior private archive path required")
    root = Path(__file__).resolve().parents[2]
    safe_name = runpy.run_path(str(root / "release/packaging/build-private.py"))["safe_name"]
    archive = Path(sys.argv[1])
    need(archive.is_file() and not archive.is_symlink() and archive.stat().st_size == PRIOR_SIZE,
         "prior archive identity/size")
    need(hashlib.sha256(archive.read_bytes()).hexdigest() == SHA, "prior accepted digest mismatch")
    need(not (root / "node_modules").exists(), "dependency destination occupied")
    lock = json.loads((root / "package-lock.json").read_text())
    prod = {p: v["version"] for p, v in lock["packages"].items() if p and not v.get("dev")}
    need(prod == PINS, "runtime dependency versions changed")
    total = 0
    count = 0
    seen = set()
    with zipfile.ZipFile(str(archive), "r") as z:
        need(len(z.infolist()) == 1007, "prior archive membership count")
        for info in z.infolist():
            name = info.filename
            if not name.startswith("node_modules/"):
                continue
            safe_name(name)
            need(any(name.startswith(p + "/") for p in PINS), "unexpected dependency package")
            need(stat.S_ISREG(info.external_attr >> 16), "unsafe dependency member type")
            need(name.casefold() not in seen, "duplicate dependency member")
            seen.add(name.casefold())
            need(info.file_size >= 0 and total + info.file_size <= 16*MIB, "reuse disk cap")
            data = z.read(info)
            need(len(data) == info.file_size, "dependency archive byte count")
            target = root / name
            target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with target.open("xb") as fd:
                fd.write(data)
            total += len(data)
            count += 1
    for p, version in PINS.items():
        info = json.loads((root / p / "package.json").read_text())
        need(info["name"] == p[len("node_modules/"):] and info["version"] == version,
             "extracted dependency identity")
    print("ACCEPTED_MCPB_REUSE=PASS DEPENDENCIES=3/3 FILES={} BYTES={}".format(count, total))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("DEPENDENCY_REUSE_STOP: " + str(exc), file=sys.stderr)
        sys.exit(1)
