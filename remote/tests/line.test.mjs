// The short waiting line in front of the shared places, and when a place is given back.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,chmodSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRemoteHttpServer,createHttpAdapter,makeLine,MAX_WAITING} from "../http-adapter.mjs";
import {initializeFixture,openAggregate,MAX_ACTIVE,MAX_REQUESTS,MAX_EGRESS,WINDOW} from "../gate.mjs";
import {HOST,UPSTREAM_CALLS} from "../guards.mjs";
import {CAPABILITIES} from "../../tests/capabilities-fixture.mjs";

const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Counts like the real gate, in memory: ids, false when all places are taken, null when the minute is used up.
function fakeGate({places=2,requests=Infinity}={}){
  const active=new Set();let next=1,admitted=0,peak=0;
  return {active,peak:()=>peak,
    admit(){if(admitted>=requests)return null;if(active.size>=places)return false;const id="id"+next++;admitted++;active.add(id);peak=Math.max(peak,active.size);return id;},
    reserveEgress:id=>active.has(id),release:id=>active.delete(id)};
}
const never=new AbortController().signal;

test("line: first come, first served; a freed place goes to the next one at once",async()=>{
  const g=fakeGate({places:1}),line=makeLine(g,{pollMs:60000});
  const first=await line.enter(never),order=[];
  const others=["a","b","c"].map(n=>line.enter(never).then(p=>{order.push(n);return p;}));
  assert.equal(line.waiting(),3);
  line.leave(first.id);line.leave((await others[0]).id);line.leave((await others[1]).id);line.leave((await others[2]).id);
  assert.deepEqual(order,["a","b","c"]);assert.equal(g.peak(),1);assert.equal(g.active.size,0);assert.equal(line.waiting(),0);
});
test("line: places freed elsewhere are found by looking again; a failing gate is tried again as well",async()=>{
  const g=fakeGate({places:1}),line=makeLine(g,{pollMs:5}),{id}=await line.enter(never);
  const next=line.enter(never);await wait(12);
  const admit=g.admit;let failures=2;g.admit=()=>{if(failures-->0)throw new Error("database is locked");return admit();};
  g.release(id);
  assert.ok((await next).id);
});
test("line: refused at once when it is full or the minute is used up, after the longest wait otherwise",async()=>{
  const full=fakeGate({places:1}),a=makeLine(full,{maxWaiting:1,maxWaitMs:20,pollMs:5});
  await a.enter(never);const waiting=a.enter(never);
  assert.deepEqual(await a.enter(never),{status:429,retryAfter:2});assert.deepEqual(await waiting,{status:429,retryAfter:2});assert.equal(a.waiting(),0);
  const spent=fakeGate({places:1,requests:1}),b=makeLine(spent,{pollMs:5}),{id}=await b.enter(never);
  const late=b.enter(never);b.leave(id);
  assert.deepEqual(await late,{status:429,retryAfter:60});assert.deepEqual(await b.enter(never),{status:429,retryAfter:60});
  const broken={admit(){throw new Error("damaged");},release(){}};
  assert.deepEqual(await makeLine(broken).enter(never),{status:503});
});
test("line: a caller that gives up leaves it and takes no place",async()=>{
  const g=fakeGate({places:1}),line=makeLine(g,{pollMs:5}),{id}=await line.enter(never);
  const gone=new AbortController(),lost=line.enter(gone.signal),next=line.enter(never);
  gone.abort();assert.deepEqual(await lost,{status:499});
  line.leave(id);assert.ok((await next).id);assert.equal(g.active.size,1);
  const before=new AbortController();before.abort();
  assert.deepEqual(await line.enter(before.signal),{status:499});assert.equal(line.waiting(),0);
});

async function serve(t,options){
  const server=createRemoteHttpServer(options);
  await new Promise(r=>server.listen(0,"127.0.0.1",r));t.after(()=>new Promise(r=>server.close(r)));
  const port=server.address().port;let id=1;
  return (name,args,{abortAfter}={})=>new Promise((resolve,reject)=>{
    const data=Buffer.from(JSON.stringify({jsonrpc:"2.0",id:id++,method:"tools/call",params:{name,arguments:args}}));
    const req=http.request({host:"127.0.0.1",port,path:"/mcp",method:"POST",setHost:false,agent:false,headers:{host:HOST,"content-type":"application/json","content-length":data.length,
      accept:"application/json, text/event-stream","mcp-protocol-version":"2025-06-18"}},res=>{
      const chunks=[];res.on("data",c=>chunks.push(c));res.on("end",()=>{const text=Buffer.concat(chunks).toString("utf8");resolve({status:res.statusCode,retry:res.headers["retry-after"]??null,body:text?JSON.parse(text):null});});
    });
    req.on("error",e=>abortAfter?resolve({aborted:true}):reject(e));req.end(data);
    if(abortAfter)setTimeout(()=>req.destroy(),abortAfter);
  });
}
const json=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{"content-type":"application/json"}});

test("a burst of parallel calls is served in turn; only what exceeds the line is refused with a short delay",async t=>{
  const extra=5,g=fakeGate({places:3});let atOnce=0,most=0,refusals=0,open;
  // The Index answers only after the surplus was refused, so the result does not depend on the speed of the machine.
  const opened=new Promise(r=>open=r);
  const call=await serve(t,{gate:g,fetchImpl:async()=>{most=Math.max(most,++atOnce);await opened;atOnce--;return json({ok:false},404);}});
  const all=await Promise.all(Array.from({length:3+MAX_WAITING+extra},(_,i)=>call("index_installation_metadata",{name:"io.example/s"+i})
    .then(r=>{if(r.status===429&&++refusals===extra)open();return r;})));
  const refused=all.filter(r=>r.status===429);
  assert.equal(all.filter(r=>r.status===200).length,3+MAX_WAITING);assert.equal(refused.length,extra);
  assert.ok(refused.every(r=>r.retry==="2"&&/all users share it/.test(r.body.error.message)));
  assert.equal(most,3);assert.equal(g.active.size,0);
});
test("an answer with an error status reaches the caller as a tool error and frees the place at once",async t=>{
  const g=fakeGate({places:1});let status=429;
  const call=await serve(t,{gate:g,fetchImpl:async()=>json({ok:false},status)});
  const limited=await call("index_installation_metadata",{name:"io.example/a"});
  assert.equal(limited.status,200);assert.equal(limited.body.result.isError,true);assert.match(limited.body.result.content[0].text,/^RATE_LIMITED: The request limit shared by all users/);
  assert.equal(g.active.size,0);
  status=503;assert.equal((await call("index_capabilities",{})).body.result.structuredContent.error,"INDEX_UNAVAILABLE");assert.equal(g.active.size,0);
});
test("after an aborted call its place comes back a little later, not after the lease time",async()=>{
  const g=fakeGate({places:1}),line=makeLine(g,{pollMs:5});
  const adapter=createHttpAdapter({gate:g,fetchImpl:(_u,{signal})=>new Promise((_r,no)=>signal.addEventListener("abort",()=>no(signal.reason))),settleMs:60,line});
  const server=http.createServer((q,s)=>void adapter(q,s));await new Promise(r=>server.listen(0,"127.0.0.1",r));
  try{
    const data=JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"index_capabilities",arguments:{}}});
    const req=http.request({host:"127.0.0.1",port:server.address().port,path:"/mcp",method:"POST",setHost:false,agent:false,headers:{host:HOST,"content-type":"application/json","content-length":Buffer.byteLength(data)}});
    req.on("error",()=>{});req.end(data);
    while(!g.active.size)await wait(2);
    await wait(20);const since=performance.now();req.destroy();
    while(g.active.size&&performance.now()-since<3000)await wait(2);
    assert.equal(g.active.size,0);assert.ok(performance.now()-since>=55,"the Index may still be at work");
  }finally{await new Promise(r=>server.close(r));}
});
test("the capabilities tool works through the endpoint",async t=>{
  const call=await serve(t,{gate:fakeGate(),fetchImpl:async()=>json(CAPABILITIES)});
  const r=(await call("index_capabilities",{})).body.result;
  assert.equal(r.structuredContent.sharedRequestLimits.search,2400);assert.match(r.content[0].text,/what works now/);
});
test("limits fit the account: 40 entry processes, 2400 indexed Index requests per ten minutes",()=>{
  assert.ok(2*MAX_ACTIVE+MAX_WAITING<=30);assert.ok(MAX_EGRESS*10<=2400*0.9);assert.ok(MAX_REQUESTS>=MAX_EGRESS&&UPSTREAM_CALLS<=8);
});
test("shared gate: places, requests of a minute, and rows written under other limits",{skip:process.platform==="win32"&&"POSIX file modes"},()=>{
  const d=mkdtempSync(join(tmpdir(),"remote-line-"));chmodSync(d,0o700);
  try{
    let now=1_000_000;const file=join(d,"gate.sqlite"),g=openAggregate(file,initializeFixture(file),{clock:()=>now});
    const ids=Array.from({length:MAX_ACTIVE},()=>g.admit());assert.ok(ids.every(Boolean));assert.equal(g.admit(),false);
    ids.forEach(id=>g.release(id));
    const db=new DatabaseSync(file);
    for(let i=0;i<MAX_REQUESTS+50;i++)db.prepare("INSERT INTO admissions VALUES(?,?)").run("old"+i,now);
    for(let i=0;i<MAX_ACTIVE+3;i++)db.prepare("INSERT INTO leases VALUES(?,0,?)").run("old"+i,now);
    db.close();
    assert.equal(g.admit(),null,"busy, not damaged");
    now+=WINDOW+1;assert.ok(g.admit());assert.equal(g.snapshot().admitted,1);
  }finally{rmSync(d,{recursive:true,force:true});}
});
