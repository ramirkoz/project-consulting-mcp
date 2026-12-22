#!/usr/bin/env python3
"""P34.13: bounded, private MCPB candidate. No npm CLI, install scripts or publication."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import sys
import tarfile
import urllib.request
import zipfile

MIB = 1024 * 1024
MAX_DOWNLOAD = 8 * MIB
MAX_PAYLOAD = 32 * MIB
MAX_ARCHIVE = 16 * MIB
MAX_FILES = 4096
TOOLS = {
    "index_full_text_search", "index_search_mcp_servers", "index_shortlist_mcp_servers",
    "index_compare_mcp_servers", "index_installation_metadata", "index_capabilities",
    "coster_export_guide", "project_consulting_discover"
}
ROOTS = ("package.json", "package-lock.json", "LICENSE", "README.md", "README.uk.md", "server.json")
NAMES = {"node_modules/@modelcontextprotocol/core", "node_modules/@modelcontextprotocol/server", "node_modules/zod"}


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def safe_name(name):
    need(isinstance(name, str) and len(name) <= 230, "path length")
    parts = name.split("/")
    for p in parts:
        need(re.fullmatch(r"[A-Za-z0-9_@.+ -]+", p or "") is not None
             and p not in (".", "..") and not p.endswith((" ", "."))
             and p.split(".")[0].upper() not in
             {"CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5",
              "COM6", "COM7", "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4",
              "LPT5", "LPT6", "LPT7", "LPT8", "LPT9"}, "unsafe portable path")
    return name


class Payload:
    def __init__(self):
        self.files = {}
        self.folded = set()
        self.total = 0

    def add(self, name, data):
        safe_name(name)
        folded = name.casefold()
        need(folded not in self.folded, "duplicate or case-colliding path")
        need(not any(folded.startswith(x + "/") or x.startswith(folded + "/")
                     for x in self.folded), "file-directory collision")
        need(len(self.files) < MAX_FILES and self.total + len(data) <= MAX_PAYLOAD,
             "bounded payload exceeded")
        need(not name.lower().endswith((".node", ".exe", ".dll", ".so", ".dylib")),
             "native binary not admitted")
        self.files[name] = data
        self.folded.add(folded)
        self.total += len(data)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("unexpected registry redirect")


def get_locked(url):
    need(re.fullmatch(r"https://registry\.npmjs\.org/[A-Za-z0-9@/_\-.]+\.tgz", url) is not None,
         "unexpected dependency URL")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    req = urllib.request.Request(url, headers={"User-Agent": "Project-Consulting-package-preparation/1"})
    with opener.open(req, timeout=15) as res:
        need(res.getcode() == 200 and res.geturl() == url, "unexpected download response")
        data = res.read(MAX_DOWNLOAD + 1)
    need(0 < len(data) <= MAX_DOWNLOAD, "compressed dependency size")
    return data


def admit_dep(payload, prefix, pin, data):
    expected = "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode("ascii")
    need(expected == pin["integrity"], "lock integrity mismatch")
    need(len(data) <= MAX_DOWNLOAD, "compressed dependency size")
    seen_members = set()
    with tarfile.open(fileobj=io.BytesIO(data), mode="r|gz") as archive:
        for member in archive:
            need(len(seen_members) < MAX_FILES, "too many archive members")
            name = member.name.rstrip("/")
            safe_name(name)
            need(name not in seen_members, "duplicate tar member")
            seen_members.add(name)
            need(name == "package" or name.startswith("package/"), "unexpected tar root")
            if member.isdir():
                continue
            need(member.isfile() and not member.issparse() and name.startswith("package/"),
                 "only regular tar files are admitted")
            need(0 <= member.size <= MAX_PAYLOAD - payload.total, "expanded dependency size")
            path = prefix + "/" + name[len("package/"):]
            buf = archive.extractfile(member).read(member.size + 1)
            need(len(buf) == member.size, "short member")
            payload.add(path, buf)
    info = json.loads(payload.files[prefix + "/package.json"].decode("utf-8"))
    need(info.get("name") == prefix[len("node_modules/"):] and info.get("version") == pin["version"],
         "dependency identity drift")
    need(info.get("license") == pin["license"], "dependency license drift")
    need(any(x.startswith(prefix + "/") and x[len(prefix)+1:].upper().startswith("LICENSE")
             and "/" not in x[len(prefix)+1:] for x in payload.files), "license missing")


def read_regular(root, rel):
    path = root / rel
    need(path.is_file() and not path.is_symlink() and path.stat().st_size <= MAX_PAYLOAD,
         "source not bounded regular file")
    return path.read_bytes()


def collect(root):
    payload = Payload()
    for path in ROOTS:
        payload.add(path, read_regular(root, path))
    pkg = json.loads(payload.files["package.json"])
    lock = json.loads(payload.files["package-lock.json"])
    server = json.loads(payload.files["server.json"])
    need(pkg["name"] == "@ramirkoz/project-consulting-mcp"
         and pkg["version"] == lock["version"] == lock["packages"][""]["version"] == server["version"] == "0.1.6",
         "source version changed")
    need(pkg["type"] == "module" and pkg["bin"] == {"project-consulting-mcp": "src/index.mjs"}
         and server["packages"][0]["transport"] == {"type": "stdio"}, "source entrypoint changed")
    need(not (root / "src").is_symlink() and (root / "src").is_dir(), "unsafe source directory")
    for src in sorted((root / "src").iterdir()):
        need(re.fullmatch(r"[a-z0-9-]+\.mjs", src.name) is not None, "unexpected source file")
        payload.add("src/" + src.name, read_regular(root, "src/" + src.name))
    need("src/index.mjs" in payload.files, "missing entry point")
    manifest = read_regular(root, "release/packaging/index.manifest.json")
    m = json.loads(manifest)
    need(m["manifest_version"] == "0.3" and m["name"] == "project-consulting-index"
         and m["version"] == "0.1.6" and m["server"] == {
             "type": "node", "entry_point": "src/index.mjs",
             "mcp_config": {"command": "node", "args": ["${__dirname}/src/index.mjs"]}}
         and "user_config" not in m and len(m["tools"]) == 8
         and {t["name"] for t in m["tools"]} == TOOLS, "bundle manifest mismatch")
    payload.add("manifest.json", manifest)
    pins = json.loads(read_regular(root, "release/packaging/dependency-pins.json"))
    prod = {name: {k: value.get(k) for k in ("version", "resolved", "integrity", "license")}
            for name, value in lock["packages"].items() if name and not value.get("dev")}
    need(set(prod) == NAMES and prod == pins, "production dependency set or pins changed")
    for name in sorted(pins):
        pin = pins[name]
        admit_dep(payload, name, pin, get_locked(pin["resolved"]))
        print("DEPENDENCY_INTEGRITY=PASS " + name + "@" + pin["version"], flush=True)
    return payload


def write_and_readback(payload, out):
    archive = out / "project-consulting-index-0.1.6-private.mcpb"
    extracted = out / "installed"
    need(not archive.exists() and not extracted.exists(), "destination already occupied")
    with zipfile.ZipFile(str(archive), "x", compression=zipfile.ZIP_DEFLATED) as z:
        for name, data in sorted(payload.files.items()):
            info = zipfile.ZipInfo(name, (2026, 12, 22, 0, 0, 0))
            info.create_system = 3
            info.external_attr = (stat.S_IFREG | 0o644) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data)
    need(archive.stat().st_size <= MAX_ARCHIVE, "archive budget")
    extracted.mkdir(mode=0o700)
    with zipfile.ZipFile(str(archive), "r") as z:
        need(z.namelist() == sorted(payload.files), "archive exact membership")
        for name in z.namelist():
            data = z.read(name)
            need(data == payload.files[name], "archive member byte mismatch")
            target = extracted / safe_name(name)
            target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with target.open("xb") as f:
                f.write(data)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    print("MCPB_ARCHIVE_SHA256=" + digest)
    print("MCPB_MEMBER_COUNT=" + str(len(payload.files)) + " PAYLOAD_BYTES=" + str(payload.total)
          + " ARCHIVE_BYTES=" + str(archive.stat().st_size))
    print("MCPB_PRIVATE_ARCHIVE_READBACK=PASS")
    return archive


def main():
    need(len(sys.argv) == 2, "provide new private output directory")
    root = Path(__file__).resolve().parents[2]
    out = Path(sys.argv[1]).resolve()
    need(out.is_dir() and not any(out.iterdir()) and stat.S_IMODE(out.stat().st_mode) == 0o700,
         "private empty destination required")
    write_and_readback(collect(root), out)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("MCPB_PREPARATION_STOP: " + str(exc), file=sys.stderr)
        sys.exit(1)
