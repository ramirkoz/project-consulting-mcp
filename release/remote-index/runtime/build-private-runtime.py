#!/usr/bin/env python3
"""Private candidate only: pinned source + already accepted MCPB dependencies. No network."""
import hashlib
import io
import json
import os
import re
import stat
import sys
import zipfile
from pathlib import Path

SHA = "56337ce11a64b29a6611278e3868e44bc692401120ad51908ce7fbbd68cddbd2"
PREFIXES = ("node_modules/@modelcontextprotocol/core/", "node_modules/@modelcontextprotocol/server/", "node_modules/zod/")
SOURCES = (
    "src/index-tools.mjs", "src/index-full-text.mjs", "src/coster-guide.mjs",
    "src/product-discovery.mjs", "src/output-schemas.mjs",
    "release/remote-index/factory.mjs", "release/remote-index/guards.mjs", "release/remote-index/handler.mjs",
    "release/remote-index/operational/aggregate.mjs", "release/remote-index/operational/handler.mjs",
    "release/remote-index/operational/raw-gate.mjs", "release/remote-index/runtime/http-adapter.mjs",
)
LIMIT = 16 * 1024 * 1024
MANIFEST = "candidate-manifest.json"

def need(ok, code):
    if not ok:
        raise ValueError(code)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def read_file(path, cap=LIMIT):
    st = path.lstat()
    need(path.resolve() == path and stat.S_ISREG(st.st_mode) and st.st_nlink == 1 and st.st_uid == os.getuid()
         and st.st_size <= cap, "UNSAFE_FILE")
    with path.open("rb") as handle:
        data = handle.read(cap+1)
    need(len(data) == st.st_size, "FILE_DRIFT")
    return data

def safe(rel):
    need(isinstance(rel, str) and len(rel) <= 240 and all(re.fullmatch(r"[A-Za-z0-9_@.+ -]+", x) and x not in (".","..")
         for x in rel.split("/")), "UNSAFE_RELATIVE_PATH")
    return rel

def build(source, archive, output, pin):
    need(re.fullmatch(r"[0-9a-f]{40}", pin) and source.resolve() == source and output.parent.resolve() == output.parent
         and output.parent.is_dir() and stat.S_IMODE(output.parent.stat().st_mode) == 0o700 and
         output.parent.stat().st_uid == os.getuid() and not os.path.lexists(str(output)), "OUTPUT_OR_PIN_STOP")
    archive_bytes = read_file(archive, 4*1024*1024)
    need(len(archive_bytes) == 3513346 and digest(archive_bytes) == SHA, "MCPB_PIN_STOP")
    output.mkdir(mode=0o700)
    entries, seen = [], set()
    total = 0
    def put(name, data):
        nonlocal total
        safe(name)
        need(name.casefold() not in seen and len(entries) < 1020 and total+len(data) <= LIMIT, "PAYLOAD_CAP_STOP")
        seen.add(name.casefold())
        dest = output / name
        dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        with dest.open("xb") as fd:
            fd.write(data)
        need(stat.S_IMODE(dest.stat().st_mode) == 0o600, "PRIVATE_MODE_STOP")
        entries.append({"path":name,"bytes":len(data),"sha256":digest(data)})
        total += len(data)
    for name in SOURCES:
        put(name,read_file(source/name,512*1024))
    put("package.json",b'{"name":"private-remote-index-candidate","private":true,"type":"module","version":"0.0.0-source-only"}\n')
    count = 0
    with zipfile.ZipFile(io.BytesIO(archive_bytes),"r") as z:
        need(len(z.infolist())==1007,"ARCHIVE_COUNT_STOP")
        for member in z.infolist():
            if not member.filename.startswith("node_modules/"):
                continue
            need(member.filename.startswith(PREFIXES) and stat.S_ISREG(member.external_attr >> 16) and
                 member.file_size <= LIMIT-total,"DEPENDENCY_MEMBER_STOP")
            data=z.read(member)
            need(len(data)==member.file_size,"DEPENDENCY_SIZE_STOP")
            put(member.filename,data)
            count+=1
    need(count==994,"DEPENDENCY_COUNT_STOP")
    for prefix,name,version in zip(PREFIXES,("@modelcontextprotocol/core","@modelcontextprotocol/server","zod"),("2.4.0","2.4.0","4.6.7")):
        meta=json.loads(read_file(output/(prefix+"package.json"),65536))
        need(meta["name"]==name and meta["version"]==version,"DEPENDENCY_IDENTITY_STOP")
    manifest={"kind":"PRIVATE_REMOTE_INDEX_CANDIDATE_V1","enabled":False,"sourceCommit":pin,
              "acceptedMcpbSha256":SHA,"totalBytes":total,"files":sorted(entries,key=lambda x:x["path"])}
    data=(json.dumps(manifest,sort_keys=True,separators=(",",":"))+"\n").encode()
    with (output/MANIFEST).open("xb") as fd:
        fd.write(data)
    manifest_sha=digest(data)
    verify(output,manifest_sha,pin)
    print("PRIVATE_RUNTIME_SHA256="+manifest_sha)
    print("PRIVATE_RUNTIME_FILES={} BYTES={} DEPENDENCIES=994 READBACK=PASS ENABLED=NO".format(len(entries),total))

def verify(root, manifest_sha, pin):
    mode=root.lstat()
    need(root.resolve()==root and stat.S_ISDIR(mode.st_mode) and stat.S_IMODE(mode.st_mode)==0o700 and mode.st_uid==os.getuid(),"ROOT_MODE_STOP")
    raw=read_file(root/MANIFEST,256*1024)
    need(digest(raw)==manifest_sha and re.fullmatch(r"[0-9a-f]{40}",pin),"MANIFEST_PIN_STOP")
    m=json.loads(raw)
    need(m["kind"]=="PRIVATE_REMOTE_INDEX_CANDIDATE_V1" and m["enabled"] is False and m["sourceCommit"]==pin and m["acceptedMcpbSha256"]==SHA,"MANIFEST_SCOPE_STOP")
    expected={MANIFEST};total=0
    need(len(m["files"])==len(SOURCES)+1+994,"FILE_COUNT_STOP")
    for f in m["files"]:
        rel=safe(f["path"])
        need(rel not in expected,"DUPLICATE_STOP")
        expected.add(rel)
        data=read_file(root/rel)
        need(len(data)==f["bytes"] and digest(data)==f["sha256"],"FILE_DIGEST_STOP")
        total+=len(data);need(total<=LIMIT,"PAYLOAD_CAP_STOP")
    actual=set()
    for directory, dirs, files in os.walk(str(root),followlinks=False):
        for leaf in dirs+files:
            p=Path(directory)/leaf;st=p.lstat()
            need(p.resolve()==p and st.st_uid==os.getuid(),"PATH_STOP")
            if stat.S_ISDIR(st.st_mode):
                need(stat.S_IMODE(st.st_mode)==0o700,"DIRECTORY_MODE_STOP")
            else:
                need(stat.S_ISREG(st.st_mode) and st.st_nlink==1 and stat.S_IMODE(st.st_mode)==0o600,"FILE_MODE_STOP")
                actual.add(str(p.relative_to(root)))
    need(actual==expected and total==m["totalBytes"],"EXACT_MEMBERSHIP_STOP")
    return m

if __name__=="__main__":
    try:
        args=sys.argv[1:]
        need(len(args)==5 and args[0]=="build","EXACT_BUILD_ARGUMENTS_REQUIRED")
        build(Path(args[1]),Path(args[2]),Path(args[3]),args[4])
    except Exception as exc:
        print("PRIVATE_RUNTIME_STOP="+(str(exc) if isinstance(exc,ValueError) and re.fullmatch("[A-Z_]+",str(exc)) else type(exc).__name__),file=sys.stderr)
        sys.exit(1)
