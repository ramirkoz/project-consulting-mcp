// One real stdio client from the extracted private archive; no live tool invocation.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {createInterface} from "node:readline";

const root=resolve(process.argv[2] || ".");
const manifest=JSON.parse(readFileSync(resolve(root,"manifest.json"),"utf8"));
const expected=manifest.tools.map(t=>t.name).sort();
const denyFetch="data:text/javascript,"+encodeURIComponent("globalThis.fetch=()=>{throw new Error('live HTTP disabled in package acceptance')}");
const child=spawn(process.execPath,["--max-old-space-size=128","--import",denyFetch,resolve(root,"src/index.mjs")],{
  cwd:root,env:{PATH:dirname(process.execPath),HOME:root,TMPDIR:root,NODE_ENV:"production"},
  stdio:["pipe","pipe","pipe"]
});
const pending=new Map();
let failed=false, nextId=1;
const rl=createInterface({input:child.stdout,crlfDelay:Infinity});
function rejectAll(err) {
  failed=true;
  for(const q of pending.values()){clearTimeout(q.timer);q.reject(err);}
  pending.clear();
}
child.on("error",rejectAll);
child.on("exit",()=>rejectAll(new Error("stdio server exited")));
child.stderr.resume();
child.stdin.on("error",rejectAll);
rl.on("line",line=>{
  try {
    const m=JSON.parse(line), q=pending.get(m.id);
    if(!q)return;
    pending.delete(m.id);clearTimeout(q.timer);
    if(m.error)q.reject(new Error("MCP error "+m.error.code));else q.resolve(m.result);
  }catch(err){rejectAll(err);}
});
function notify(method,params){
  child.stdin.write(JSON.stringify({jsonrpc:"2.0",method,params})+"\n");
}
function request(method,params){
  return new Promise((resolve,reject)=>{
    if(failed){reject(new Error("stdio unavailable"));return;}
    const id=nextId++;
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error("MCP request timeout: "+method));},10000);
    pending.set(id,{resolve,reject,timer});
    child.stdin.write(JSON.stringify({jsonrpc:"2.0",id,method,params})+"\n");
  });
}
try{
  const init=await request("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"packaging-acceptance",version:"1.0.0"}});
  assert.ok(["2025-11-25","2025-06-18","2025-03-26","2024-11-05"].includes(init.protocolVersion));
  assert.equal(init.serverInfo.name,"project-consulting-index");
  assert.equal(init.serverInfo.version,"0.1.6");
  notify("notifications/initialized",{});
  const list=await request("tools/list",{});
  assert.equal(list.tools.length,8);
  assert.deepEqual(list.tools.map(t=>t.name).sort(),expected);
  assert.ok(list.tools.every(t=>t.annotations?.readOnlyHint===true));
  assert.ok(!list.nextCursor);
  const result=await request("tools/call",{name:"project_consulting_discover",arguments:{}});
  assert.notEqual(result.isError,true);
  const x=result.structuredContent;
  assert.equal(x.packageVersion,"0.1.6");assert.equal(x.source,"package_static");
  assert.equal(x.liveAvailabilityChecked,false);
  assert.equal(x.mcp.transport,"stdio");assert.equal(x.mcp.localFileAudit,false);
  assert.equal(x.mcp.remoteTransport,false);assert.equal(x.mcp.researchConsentAuthority,false);
  assert.equal(x.mcp.paymentSupport,false);assert.equal(x.mcp.readOnly,true);
  console.log("INSTALLED_STDIO_INITIALIZE=PASS TOOLS=8/8 STATIC_DISCOVERY=PASS");
}catch(e){console.error("INSTALLED_STDIO_STOP: "+e.message);process.exitCode=1;}
finally{rl.close();child.stdin.end();child.kill();const force=setTimeout(()=>child.kill("SIGKILL"),2000);force.unref();}
