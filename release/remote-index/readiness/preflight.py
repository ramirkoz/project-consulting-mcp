#!/usr/bin/env python3
"""Read-only HostPro observation. Receipts are written ONLY to explicit private scratch."""
import hashlib
import json
import os
import re
import resource
import runpy
import stat
import subprocess
import sys
from pathlib import Path

HERE=Path(__file__).resolve().parent
route=runpy.run_path(str(HERE/"route-evidence.py"))
builder=runpy.run_path(str(HERE.parent/"runtime/build-private-runtime.py"))
need=route["need"]
PIN="e4cc69a3c1f9d0e6078bf048b5b9d5036360736e"
RUNTIME_SHA="da62c128f6490a837d951109716de61af7c4f1e2675350e50b7140ee2b3cad85"
LIVE_SOURCE="0213dcc251a2c92430fc149a92ac827b1b4b9d0f"
BLOCKERS=[
    "SEPARATE_PASSENGER_APP_AND_EXACT_ROUTE_UNVERIFIED",
    "AUTHORITATIVE_ACCOUNT_QUOTA_AND_LVE_HEADROOM_UNVERIFIED",
    "PRE_ADMISSION_EDGE_RATE_CONNECTION_BODY_HEADER_LIMITS_UNVERIFIED",
    "TLS_RAW_FRAMING_PATH_AND_ABORT_PROPAGATION_UNVERIFIED",
    "PROXY_AND_PROVIDER_LOG_PRIVACY_UNVERIFIED",
    "APP_REGISTRATION_UNDO_AND_WORKER_FENCING_UNVERIFIED",
    "CONTROLLED_CANARY_AND_EXTERNAL_CLIENT_ACCEPTANCE_NOT_AUTHORIZED",
]
def ps_sample():
    # Do not request command arguments, environment, paths or secrets.
    try:
        p=subprocess.run(["ps","-u",str(os.getuid()),"-o","rss=,comm="],stdout=subprocess.PIPE,
                         stderr=subprocess.DEVNULL,timeout=4)
        need(p.returncode==0 and len(p.stdout)<=65536,"PS_STOP")
        rows=[]
        for line in p.stdout.decode("utf-8").splitlines():
            fields=line.split(None,1)
            need(len(fields)==2 and fields[0].isdigit(),"PS_PARSE_STOP")
            rows.append((int(fields[0]),fields[1].lower()))
        need(0<len(rows)<=1000,"PS_COUNT_STOP")
        return {"visibleProcesses":len(rows),"visibleRssKiBSum":sum(x[0] for x in rows),
                "nodeNameMatches":sum(1 for x in rows if x[1].startswith("node")),
                "passengerNameMatches":sum(1 for x in rows if "passenger" in x[1]),
                "authority":"VISIBLE_SAMPLE_ONLY"}
    except Exception:
        return {"authority":"UNAVAILABLE"}
def limits():
    vals={}
    for name in ["RLIMIT_AS","RLIMIT_NPROC","RLIMIT_NOFILE"]:
        if hasattr(resource,name):
            vals[name]=list(resource.getrlimit(getattr(resource,name)))
    return vals
def observe(candidate,docroot,app,out,home_kib,fs_kib):
    need(out.resolve()==out and route["directory"](out)["mode"]==0o700 and
         out!=docroot and docroot not in out.parents and out!=app and app not in out.parents and candidate not in out.parents,
         "EVIDENCE_LOCATION_STOP")
    need(not route["present"](out/"preflight.json"),"EVIDENCE_OCCUPIED")
    need(home_kib>=0 and fs_kib>=0,"CAPACITY_INPUT_STOP")
    # Exact accepted disabled artifact; verify in place, no new build or prior test suite.
    manifest=builder["verify"](candidate,RUNTIME_SHA,PIN)
    need(manifest["enabled"] is False and docroot not in candidate.parents and app not in candidate.parents,"CANDIDATE_SCOPE_STOP")
    before=route["snapshot"](docroot)
    raw,live_info=route["read"](app/"release-manifest.json",65536)
    live=json.loads(raw)
    need(live["sourceCommit"]==LIVE_SOURCE and live["rootMount"]=="/index-agent" and live["totalFiles"]==14 and live["nodeDependencies"]==[],"EXISTING_RUNTIME_DRIFT")
    conf,conf_info=route["read"](docroot/"index-agent"/".htaccess")
    mounts=re.findall(r'^\s*PassengerAppRoot\s+(?:"([^"]+)"|(\S+))\s*$',conf.decode("utf-8"),re.M|re.I)
    root_match=(len(mounts)==1 and (mounts[0][0] or mounts[0][1])==str(app))
    need(root_match,"EXISTING_MOUNT_DRIFT")
    need(before["index-agent"]["htaccess"]==conf_info and route["snapshot"](docroot)==before and
         route["read"](app/"release-manifest.json",65536)[1]==live_info,"OBSERVATION_DRIFT")
    target_absent=before["index-agent/v1/mcp"] is None
    policy=home_kib+32*1024+664*1024<=3584*1024 and fs_kib>=(32+664)*1024
    blockers=list(BLOCKERS)
    if not target_absent: blockers.append("CANDIDATE_ROUTE_FILESYSTEM_OCCUPIED")
    if not policy: blockers.append("LOCAL_DISK_POLICY_RESERVE_INSUFFICIENT")
    # Filesystem absence is NOT proof of HTTP route absence; hidden vhost and
    # proxy mappings, inherited rewrite and app collisions still unverified.
    receipt={"schema":"REMOTE_INDEX_READ_ONLY_PREFLIGHT_V1","candidate":{"manifestSha256":RUNTIME_SHA,"sourceCommit":PIN,
             "files":len(manifest["files"]),"enabled":False},
             "route":before,"existingManifest":live_info,"existingSource":LIVE_SOURCE,
             "existingPassengerRootMatch":True,"targetFilesystemAbsent":target_absent,
             "homeAllocatedKiB":home_kib,"filesystemAvailableKiB":fs_kib,"localScratchPolicyMargin":policy,
             "rlimit":limits(),"visibleProcessSample":ps_sample(),"providerQuotaAuthority":False,
             "edgeAuthority":False,"activationReady":False,"blockers":blockers}
    data=route["encode"](receipt);route["exclusive"](out/"preflight.json",data)
    print("ACCEPTED_PRIVATE_RUNTIME_PIN=PASS FILES={} ENABLED=NO".format(len(manifest["files"])))
    print("EXISTING_PASSENGER_ROOT_MATCH=PASS EXISTING_MANIFEST_SHA256="+live_info["sha256"])
    print("NESTED_ROUTE_FILESYSTEM="+("ABSENT" if target_absent else "OCCUPIED")+" HTTP_ROUTE_ABSENCE=NOT_PROVEN")
    print("HOME_POLICY_MARGIN="+("PRESENT" if policy else "STOP")+" ACCOUNT_QUOTA_AUTHORITY=NOT_ASSERTED")
    print("VISIBLE_PROCESS_SAMPLE="+json.dumps(receipt["visibleProcessSample"],sort_keys=True,separators=(",",":")))
    print("SHELL_RLIMIT_NOT_LVE="+json.dumps(receipt["rlimit"],sort_keys=True,separators=(",",":")))
    print("PREFLIGHT_RECEIPT_SHA256="+route["sha"](data))
    print("ACTIVATION_READY=NO BLOCKERS="+",".join(blockers))
    print("P34_14C_READONLY_PREFLIGHT=COMPLETE NO_LIVE_HTTP=YES")

if __name__=="__main__":
    try:
        need(len(sys.argv)==7,"EXACT_ARGUMENTS_REQUIRED")
        observe(*[Path(x) for x in sys.argv[1:5]],int(sys.argv[5]),int(sys.argv[6]))
    except Exception as exc:
        print("PREFLIGHT_STOP="+(str(exc) if isinstance(exc,ValueError) and re.fullmatch("[A-Z_]+",str(exc)) else type(exc).__name__),file=sys.stderr)
        sys.exit(1)
