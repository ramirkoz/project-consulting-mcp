#!/usr/bin/env python3
"""Fixture-only disabled selection/rollback; no listener, proxy, app registration or deployment."""
import fcntl
import hashlib
import json
import os
import re
import stat
import uuid
from contextlib import contextmanager
from pathlib import Path

def need(ok, code):
    if not ok:
        raise ValueError(code)

def encode(obj):
    return (json.dumps(obj,sort_keys=True,separators=(",",":"))+"\n").encode()

def sha(data):
    return hashlib.sha256(data).hexdigest()

def present(path):
    return os.path.lexists(str(path))

def directory(root):
    s=root.lstat()
    need(root.resolve()==root and stat.S_ISDIR(s.st_mode) and stat.S_IMODE(s.st_mode)==0o700
         and s.st_uid==os.getuid(),"UNSAFE_FIXTURE_ROOT")

def read(path):
    s=path.lstat()
    need(path.resolve()==path and stat.S_ISREG(s.st_mode) and stat.S_IMODE(s.st_mode)==0o600
         and s.st_uid==os.getuid() and s.st_nlink==1 and s.st_size<=16384,"UNSAFE_STATE")
    return path.read_bytes()

def syncdir(root):
    fd=os.open(str(root),os.O_RDONLY|os.O_DIRECTORY)
    try: os.fsync(fd)
    finally: os.close(fd)

def exclusive(path,data):
    fd=os.open(str(path),os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,"wb") as handle:
        handle.write(data);handle.flush();os.fsync(handle.fileno())
    syncdir(path.parent)

def replace(root,expected,data):
    target=root/"selection.json"
    need(read(target)==expected,"SELECTION_DRIFT")
    temp=root/("pending-"+uuid.uuid4().hex)
    exclusive(temp,data)
    need(read(target)==expected,"SELECTION_DRIFT")
    os.replace(str(temp),str(target));syncdir(root)
    need(read(target)==data,"SELECTION_READBACK_STOP")

@contextmanager
def lock(root):
    directory(root)
    p=root/"fixture.lock"
    fd=os.open(str(p),os.O_RDWR|os.O_NOFOLLOW)
    try:
        s=os.fstat(fd)
        need(stat.S_ISREG(s.st_mode) and stat.S_IMODE(s.st_mode)==0o600 and s.st_uid==os.getuid() and s.st_nlink==1,"LOCK_STOP")
        fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
        yield
    finally: os.close(fd)

def initialize_fixture(root):
    directory(root);need(not any(root.iterdir()),"FIXTURE_OCCUPIED")
    exclusive(root/"fixture.lock",b"")
    exclusive(root/"selection.json",encode({"enabled":False,"selected":None}))

def stage_fixture(root,manifest_sha,source_pin):
    need(re.fullmatch("[0-9a-f]{64}",manifest_sha) and re.fullmatch("[0-9a-f]{40}",source_pin),"CANDIDATE_PIN_STOP")
    with lock(root):
        need(set(p.name for p in root.iterdir())=={"fixture.lock","selection.json"},"UNRESOLVED_OR_OCCUPIED")
        before=read(root/"selection.json")
        need(json.loads(before)=={"enabled":False,"selected":None},"BASELINE_STOP")
        after=encode({"enabled":False,"selected":{"manifestSha256":manifest_sha,"sourceCommit":source_pin}})
        exclusive(root/"stage-intent.json",encode({"before":before.decode(),"after":after.decode(),"beforeSha256":sha(before),"afterSha256":sha(after)}))
        replace(root,before,after)
        exclusive(root/"stage-terminal.json",encode({"status":"STAGED_DISABLED","afterSha256":sha(after)}))
        return sha(after)

def rollback_fixture(root):
    with lock(root):
        need(set(p.name for p in root.iterdir())=={"fixture.lock","selection.json","stage-intent.json","stage-terminal.json"},"UNRESOLVED_OR_OCCUPIED")
        intent=json.loads(read(root/"stage-intent.json"))
        terminal=json.loads(read(root/"stage-terminal.json"))
        before=intent["before"].encode();after=intent["after"].encode()
        need(sha(before)==intent["beforeSha256"] and sha(after)==intent["afterSha256"] and
             terminal=={"status":"STAGED_DISABLED","afterSha256":sha(after)} and
             json.loads(before)=={"enabled":False,"selected":None} and json.loads(after)["enabled"] is False,
             "JOURNAL_STOP")
        need(read(root/"selection.json")==after,"SELECTION_DRIFT")
        exclusive(root/"rollback-intent.json",encode({"restoreSha256":sha(before),"fromSha256":sha(after)}))
        replace(root,after,before)
        exclusive(root/"rollback-terminal.json",encode({"status":"RESTORED_DISABLED","restoreSha256":sha(before)}))
        return sha(before)
