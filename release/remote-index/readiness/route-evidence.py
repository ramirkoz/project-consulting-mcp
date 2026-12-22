#!/usr/bin/env python3
"""Read-only topology receipt plus synthetic first-route rollback rehearsal."""
import hashlib
import json
import os
import stat
from pathlib import Path

ROUTE=("index-agent","v1","mcp")
MARKER=b"# INERT FIXTURE ONLY - NOT PASSENGER CONFIGURATION\n"
def need(ok,code):
    if not ok: raise ValueError(code)
def present(path):
    return os.path.lexists(str(path))
def sha(data):
    return hashlib.sha256(data).hexdigest()
def encode(obj):
    return (json.dumps(obj,sort_keys=True,separators=(",",":"))+"\n").encode()
def identity(s):
    return {"dev":s.st_dev,"ino":s.st_ino,"mode":stat.S_IMODE(s.st_mode),"uid":s.st_uid}
def directory(path):
    s=path.lstat()
    need(path.resolve()==path and stat.S_ISDIR(s.st_mode) and s.st_uid==os.getuid(),"UNSAFE_ROUTE_DIRECTORY")
    return identity(s)
def read(path,cap=131072):
    s=path.lstat()
    need(path.resolve()==path and stat.S_ISREG(s.st_mode) and s.st_nlink==1 and s.st_uid==os.getuid() and s.st_size<=cap,"UNSAFE_ROUTE_FILE")
    fd=os.open(str(path),os.O_RDONLY|os.O_NOFOLLOW)
    with os.fdopen(fd,"rb") as h:
        data=h.read(cap+1);a=os.fstat(h.fileno())
    need(len(data)==s.st_size and identity(a)==identity(s) and a.st_mtime_ns==s.st_mtime_ns,"ROUTE_FILE_DRIFT")
    return data,{**identity(s),"bytes":len(data),"sha256":sha(data)}
def snapshot(docroot):
    # No recursion or scanning of unrelated sites. No config content returned.
    entries={};location=docroot
    for parts in [(),ROUTE[:1],ROUTE[:2],ROUTE]:
        location=docroot.joinpath(*parts);key="/".join(parts) or "."
        if not present(location):
            entries[key]=None
            continue
        info=directory(location);conf=location/".htaccess"
        info["htaccess"]=read(conf)[1] if present(conf) else None
        entries[key]=info
    return entries
def syncdir(path):
    fd=os.open(str(path),os.O_RDONLY|os.O_DIRECTORY)
    try:os.fsync(fd)
    finally:os.close(fd)
def exclusive(path,data):
    fd=os.open(str(path),os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,"wb") as h:
        h.write(data);h.flush();os.fsync(h.fileno())
    syncdir(path.parent)
def fixture_root(root):
    need(directory(root)["mode"]==0o700 and read(root/"fixture-only")[0]==MARKER,"FIXTURE_SCOPE_STOP")
    docroot=root/"docroot";directory(docroot)
    return docroot
def initialize_fixture(root):
    need(directory(root)["mode"]==0o700 and not any(root.iterdir()),"FIXTURE_ROOT_STOP")
    exclusive(root/"fixture-only",MARKER)
    (root/"docroot").mkdir(mode=0o700)
    (root/"docroot"/"index-agent").mkdir(mode=0o700)
    exclusive(root/"docroot"/"index-agent"/".htaccess",b"# existing Index fixture - preserve\n")
def stage_fixture(root):
    docroot=fixture_root(root)
    need(set(p.name for p in root.iterdir())=={"fixture-only","docroot"},"UNRESOLVED_OR_OCCUPIED")
    before=snapshot(docroot)
    need(before["index-agent"] is not None and before["index-agent/v1/mcp"] is None,"TARGET_NOT_ABSENT")
    exclusive(root/"route-intent.json",encode({"before":before}))
    for parts in [ROUTE[:2],ROUTE]:
        p=docroot.joinpath(*parts)
        if before["/".join(parts)] is None:
            p.mkdir(mode=0o700);syncdir(p.parent)
    target=docroot.joinpath(*ROUTE)/".htaccess"
    # No actual route directives even in fixture.
    exclusive(target,MARKER)
    after=snapshot(docroot)
    data=encode({"before":before,"after":after,"intentSha256":sha(read(root/"route-intent.json")[0])})
    exclusive(root/"route-terminal.json",data)
    return sha(data)
def rollback_fixture(root,terminal_sha):
    docroot=fixture_root(root)
    need(set(p.name for p in root.iterdir())=={"fixture-only","docroot","route-intent.json","route-terminal.json"},"UNRESOLVED_OR_OCCUPIED")
    raw,_=read(root/"route-terminal.json")
    need(sha(raw)==terminal_sha,"TERMINAL_PIN_STOP")
    receipt=json.loads(raw);before=receipt["before"];after=receipt["after"]
    intent,_=read(root/"route-intent.json")
    need(sha(intent)==receipt["intentSha256"] and json.loads(intent)=={"before":before},"INTENT_PIN_STOP")
    need(before["index-agent/v1/mcp"] is None and snapshot(docroot)==after,"ROUTE_DRIFT_STOP")
    target=docroot.joinpath(*ROUTE);conf=target/".htaccess"
    need(read(conf)[0]==MARKER and set(p.name for p in target.iterdir())=={".htaccess"},"TARGET_OCCUPIED_STOP")
    v1=target.parent
    if before["index-agent/v1"] is None:
        need(set(p.name for p in v1.iterdir())=={"mcp"},"NEW_PARENT_OCCUPIED_STOP")
    exclusive(root/"rollback-intent.json",encode({"terminalSha256":terminal_sha}))
    # Independent compare immediately before exact removal. Same-UID writers
    # must be quiescent in a future live operator; this is not live mutation.
    need(snapshot(docroot)==after and set(p.name for p in target.iterdir())=={".htaccess"},"ROUTE_DRIFT_STOP")
    conf.unlink();syncdir(target)
    target.rmdir();syncdir(v1)
    if before["index-agent/v1"] is None:
        v1.rmdir();syncdir(v1.parent)
    need(snapshot(docroot)==before,"ROLLBACK_READBACK_STOP")
    exclusive(root/"rollback-terminal.json",encode({"status":"RESTORED_ABSENT","baselineSha256":sha(encode(before))}))
    return sha(encode(before))
