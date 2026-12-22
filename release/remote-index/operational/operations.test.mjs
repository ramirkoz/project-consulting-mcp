import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,chmodSync,renameSync} from "node:fs";
import {resolve,join} from "node:path";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {DatabaseSync} from "node:sqlite";
import {initializeFixture,openAggregate} from "./aggregate.mjs";
import {createOperationalHandler} from "./handler.mjs";
import {inspectRaw,fromBoundedBytes} from "./raw-gate.mjs";
function fixture(clock=Date.now){
  const dir=mkdtempSync(resolve("aggregate-fixture-")),file=join(dir,"gate.sqlite");
  const seal=initializeFixture(file);
  return {dir,file,seal,gate:openAggregate(file,seal,{clock})};
}
test("shared global rolling admission, independent egress budget and backward clock fail closed",()=>{
  let now=100000;const {file,seal,gate}=fixture(()=>now);
  const other=openAggregate(file,seal,{clock:()=>now});
  const a=gate.admit(),b=other.admit();assert.ok(a&&b);
  assert.equal(gate.admit(),null);
  assert.equal(other.reserveEgress(a),true);assert.equal(gate.reserveEgress(a),true);
  assert.equal(other.reserveEgress(a),false);
  assert.equal(gate.release(a),true);assert.equal(other.release(a),false);
  assert.equal(other.reserveEgress(a),false);
  assert.equal(gate.reserveEgress(b),true);assert.equal(other.reserveEgress(b),true);other.release(b);
  for(let i=2;i<30;i++){const id=other.admit();assert.ok(id);assert.equal(gate.reserveEgress(id),true);assert.equal(other.reserveEgress(id),true);gate.release(id);}
  assert.deepEqual(gate.snapshot(),{active:0,admitted:30,egress:60});
  now+=59999;assert.equal(other.admit(),null);
  now++;assert.ok(gate.admit());now--;assert.throws(()=>other.admit());
});
test("egress rolling window independently denies delayed requests after admission rollover",()=>{
  let now=200000;const {gate}=fixture(()=>now);
  const one=gate.admit();now+=10000;assert.ok(gate.reserveEgress(one));assert.ok(gate.reserveEgress(one));gate.release(one);
  for(let i=1;i<30;i++){const id=gate.admit();assert.ok(id);assert.ok(gate.reserveEgress(id));assert.ok(gate.reserveEgress(id));gate.release(id);}
  now=260000;const next=gate.admit();assert.ok(next);assert.equal(gate.reserveEgress(next),false);
  now=270000;assert.ok(gate.reserveEgress(next));gate.release(next);
});
const moduleUrl=new URL("./aggregate.mjs",import.meta.url).href;
const childScript='import {openAggregate} from '+JSON.stringify(moduleUrl)+';'+
  'const gate=openAggregate(process.argv[1],JSON.parse(process.argv[2]));'+
  'try{const id=gate.admit();console.log(id?"ADMITTED":"DENIED");if(id)process.stdin.resume();}catch{console.log("BUSY");}';
function child(file,seal){
  const p=spawn(process.execPath,["--max-old-space-size=64","--input-type=module","-e",childScript,file,JSON.stringify(seal)],{stdio:["pipe","pipe","pipe"]});
  let line="",err="";
  p.stderr.on("data",s=>{err+=s;});
  const exit=once(p,"exit");
  const ready=new Promise((yes,no)=>{
    const timer=setTimeout(()=>{p.kill("SIGKILL");no(Error("child timeout"));},5000);
    p.stdout.on("data",s=>{line+=s;if(line.includes("\n")){clearTimeout(timer);yes(line.trim());}});
    p.on("error",e=>{clearTimeout(timer);no(e);});
    p.on("exit",()=>{clearTimeout(timer);if(!line.includes("\n"))no(Error(err));});
  });
  return {p,ready,exit};
}
test("independent Node processes share the same limit; SIGKILL never reclaims a lease",async()=>{
  const {file,seal,gate}=fixture();const workers=[];
  try{
    const a=child(file,seal);workers.push(a);assert.equal(await a.ready,"ADMITTED");
    const b=child(file,seal);workers.push(b);assert.equal(await b.ready,"ADMITTED");
    const c=child(file,seal);workers.push(c);assert.equal(await c.ready,"DENIED");await c.exit;
    a.p.kill("SIGKILL");await a.exit;
    assert.equal(gate.admit(),null);assert.equal(gate.snapshot().active,2);
  }finally{for(const w of workers){if(w.p.exitCode===null&&w.p.signalCode===null)w.p.kill("SIGKILL");await w.exit;}}
});
test("busy SQLite, unsafe mode, wrong generation and replacement deny without fallback",()=>{
  const {file,seal,gate}=fixture();const lock=new DatabaseSync(file,{timeout:0});
  try{lock.exec("BEGIN IMMEDIATE");assert.throws(()=>gate.admit());}finally{lock.exec("ROLLBACK");lock.close();}
  chmodSync(file,0o644);assert.throws(()=>gate.admit());chmodSync(file,0o600);
  assert.throws(()=>openAggregate(file,{...seal,generation:"wrong"}).admit());
  renameSync(file,file+".preserved");initializeFixture(file);
  assert.throws(()=>gate.admit());
});
test("strict raw ingress rejects duplicates, alternate framing, path and forwarded host",()=>{
  const payload=Buffer.from('{"jsonrpc":"2.0"}');
  const raw={method:"POST",url:"/index-agent/v1/mcp",rawHeaders:["Host","pc.zp.ua","Content-Type","application/json","Content-Length",String(payload.length)]};
  assert.ok(fromBoundedBytes(raw,payload).request);
  assert.equal(fromBoundedBytes(raw,Buffer.from("x")).error.status,400);
  for(const [name,value] of [["host","pc.zp.ua"],["Content-Length","20"],["Transfer-Encoding","chunked"],["Expect","100-continue"],["Mcp-Session-Id","x"]]){
    assert.equal(inspectRaw({...raw,rawHeaders:[...raw.rawHeaders,name,value]}).error.status,400);
  }
  assert.equal(inspectRaw({...raw,url:raw.url+"?x=1"}).error.status,404);
  assert.equal(inspectRaw({...raw,rawHeaders:["X-Forwarded-Host","pc.zp.ua",...raw.rawHeaders.slice(2)]}).error.status,404);
  assert.equal(inspectRaw({...raw,rawHeaders:[...raw.rawHeaders,"Origin","https://pc.zp.ua"]}).error.status,403);
});
function post(name,args={}){
  const method="tools/call",version="2026-07-28";
  const bytes=Buffer.from(JSON.stringify({jsonrpc:"2.0",id:1,method,params:{name,arguments:args,_meta:{
    "io.modelcontextprotocol/protocolVersion":version,"io.modelcontextprotocol/clientInfo":{name:"hostpro",version:"1.0.0"},
    "io.modelcontextprotocol/clientCapabilities":{}}}}));
  const raw={method:"POST",url:"/index-agent/v1/mcp",rawHeaders:["Host","pc.zp.ua","Content-Type","application/json",
    "Content-Length",String(bytes.length),"Accept","application/json, text/event-stream","Mcp-Protocol-Version",version,"Mcp-Method",method,"Mcp-Name",name]};
  return fromBoundedBytes(raw,bytes).request;
}
test("actual pinned SDK behind shared admission: static and completed mock egress release, failed egress retained",async()=>{
  const {file,seal,gate}=fixture();
  let calls=0,fail=false;
  const fetchImpl=async()=>{calls++;if(fail)throw Error("synthetic upstream failure");return new Response(JSON.stringify({ok:true}),{headers:{"content-type":"application/json"}});};
  const a=createOperationalHandler({gate,fetchImpl});
  const b=createOperationalHandler({gate:openAggregate(file,seal),fetchImpl});
  const staticResult=await a(post("project_consulting_discover"));
  assert.equal(staticResult.status,200);assert.equal((await staticResult.json()).result.structuredContent.packageVersion,"0.1.6");
  assert.equal(calls,0);assert.equal(gate.snapshot().active,0);
  // Tool result content may reject the synthetic payload; full upstream EOF is what the gate proves.
  assert.equal((await b(post("index_capabilities"))).status,200);
  assert.equal(calls,1);assert.deepEqual(gate.snapshot(),{active:0,admitted:2,egress:1});
  fail=true;
  assert.equal((await a(post("index_capabilities"))).status,503);
  assert.equal((await b(post("index_capabilities"))).status,503);
  assert.equal(gate.snapshot().active,2);
  assert.equal((await a(post("project_consulting_discover"))).status,429);
  assert.equal(calls,3);
});
