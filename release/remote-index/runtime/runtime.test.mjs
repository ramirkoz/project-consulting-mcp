import test from "node:test";
import assert from "node:assert/strict";
import {PassThrough} from "node:stream";
import {EventEmitter} from "node:events";
import {mkdtempSync} from "node:fs";
import {resolve,join} from "node:path";
import {pathToFileURL} from "node:url";
const root=process.env.PRIVATE_RUNTIME_ROOT;
assert.ok(root&&root.startsWith("/"));
const runtime=await import(pathToFileURL(join(root,"release/remote-index/runtime/http-adapter.mjs")).href);
const {initializeFixture,openAggregate}=await import(pathToFileURL(join(root,"release/remote-index/operational/aggregate.mjs")).href);
const payload=name=>Buffer.from(JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:{},_meta:{
  "io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{name:"hostpro",version:"1.0.0"},
  "io.modelcontextprotocol/clientCapabilities":{}}}}));
class Reply extends EventEmitter{
  constructor(hold=false){super();this.hold=hold;this.destroyed=false;this.headersSent=false;this.writableFinished=false;}
  writeHead(status,headers){this.status=status;this.headers=headers;this.headersSent=true;}
  end(bytes){this.bytes=bytes;this.emit("output");if(!this.hold)this.finish();}
  finish(){this.writableFinished=true;this.emit("finish");}
  destroy(){this.destroyed=true;this.emit("close");}
}
function request(name="project_consulting_discover",opts={}){
  const body=payload(name),req=new PassThrough({autoDestroy:false});
  Object.assign(req,{method:"POST",url:"/index-agent/v1/mcp",httpVersion:"1.1",complete:true,aborted:false,
    rawHeaders:["Host","pc.zp.ua","Content-Type","application/json","Content-Length",String(body.length),"Accept","application/json, text/event-stream",
      "Mcp-Protocol-Version","2026-07-28","Mcp-Method","tools/call","Mcp-Name",name],...opts});
  return {req,body};
}
function fixture(){
  const d=mkdtempSync(resolve("runtime-db-")),file=join(d,"gate.sqlite"),seal=initializeFixture(file);
  return {gate:openAggregate(file,seal),other:openAggregate(file,seal)};
}
const never=async()=>{throw Error("unexpected fetch");};
async function invoke(adapter,name,opts={}){
  const {req,body}=request(name,opts);const res=new Reply();
  const done=adapter(req,res);req.end(body);await done;return res;
}
test("private runtime unbound server, bounded parser, no default egress",()=>{
  const {gate}=fixture();
  assert.throws(()=>runtime.createUnboundCandidate({gate}));
  const server=runtime.createUnboundCandidate({gate,fetchImpl:never});
  assert.equal(server.listening,false);assert.equal(server.headersTimeout,5000);
  assert.equal(server.requestTimeout,8000);assert.equal(server.maxRequestsPerSocket,1);
  assert.equal(server.maxHeadersCount,0);
  assert.ok(server.listenerCount("checkContinue")===1&&server.listenerCount("clientError")===1);
});
test("wrong raw target and duplicate framing rejected before reading body or leasing",async()=>{
  const {gate}=fixture(),adapter=runtime.createHttpAdapter({gate,fetchImpl:never});
  let r=await invoke(adapter,"project_consulting_discover",{url:"/index-agent/v1/mcp?x=1"});
  assert.equal(r.status,404);
  const {req,body}=request();req.rawHeaders.push("Content-Length",String(body.length));
  r=new Reply();await adapter(req,r);assert.equal(r.status,400);assert.equal(gate.snapshot().admitted,0);
});
test("global admission occurs before body read and a finished SDK result holds slot until output finishes",async()=>{
  const {gate,other}=fixture();let calls=0;
  const a=runtime.createHttpAdapter({gate,fetchImpl:async()=>{calls++;return new Response("{}",{headers:{"content-type":"application/json"}});}});
  const b=runtime.createHttpAdapter({gate:other,fetchImpl:never});
  const first=request(),second=request(),one=new Reply(true),two=new Reply(true);
  const p=a(first.req,one),q=b(second.req,two);
  assert.equal(gate.snapshot().active,2);
  const denied=await invoke(a);assert.equal(denied.status,429);
  const outputOne=new Promise(r=>one.once("output",r)),outputTwo=new Promise(r=>two.once("output",r));
  first.req.end(first.body);second.req.end(second.body);
  await Promise.all([outputOne,outputTwo]);assert.equal(one.status,200);assert.equal(two.status,200);
  assert.equal(JSON.parse(one.bytes).result.structuredContent.packageVersion,"0.1.6");
  assert.equal(gate.snapshot().active,2);assert.equal(calls,0);
  one.finish();two.finish();await Promise.all([p,q]);
  assert.deepEqual(gate.snapshot(),{active:0,admitted:2,egress:0});
});
test("bounded body deadline, length mismatch and disconnect before SDK do not leak leases",async()=>{
  const {gate}=fixture(),a=runtime.createHttpAdapter({gate,fetchImpl:never,bodyMs:30});
  const first=request(),one=new Reply();await a(first.req,one);assert.equal(one.status,408);assert.equal(gate.snapshot().active,0);
  const second=request(),two=new Reply();const p=a(second.req,two);second.req.end(Buffer.from("x"));await p;
  assert.equal(two.status,400);assert.equal(gate.snapshot().active,0);
  const third=request(),three=new Reply();const q=a(third.req,three);third.req.emit("aborted");await q;
  assert.equal(gate.snapshot().active,0);
});
test("disconnected output and uncertain upstream retain slots, no late admission",async()=>{
  const {gate}=fixture();let calls=0;
  const a=runtime.createHttpAdapter({gate,fetchImpl:async()=>{calls++;throw Error("mock unavailable");}});
  const first=request(),one=new Reply(true);
  const ready=new Promise(r=>one.once("output",r));const p=a(first.req,one);first.req.end(first.body);await ready;
  one.destroy();await p;assert.equal(gate.snapshot().active,1);
  const two=await invoke(a,"index_capabilities");assert.equal(two.status,503);assert.equal(calls,1);
  assert.equal(gate.snapshot().active,2);assert.equal((await invoke(a)).status,429);
});
test("output deadline destroys stalled response and retains lease after SDK entry",async()=>{
  const {gate}=fixture(),a=runtime.createHttpAdapter({gate,fetchImpl:never,outputMs:30});
  const {req,body}=request(),res=new Reply(true);
  const keepAlive=setTimeout(()=>{},200);
  try{const p=a(req,res);req.end(body);await p;assert.equal(res.destroyed,true);assert.equal(gate.snapshot().active,1);}
  finally{clearTimeout(keepAlive);}
});
