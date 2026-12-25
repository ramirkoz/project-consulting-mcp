// The private way to the Index API of the same hosting account, and the public address behind it.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createIndexFetch} from "../private-way.mjs";
import {createRemoteIndexHandler} from "../handler.mjs";
import {makeUpstream,makeCachedFetch,ENDPOINT,HOST,RESPONSE_LIMIT,REMOTE_VERSION} from "../guards.mjs";
import {CAPABILITIES} from "../../tests/capabilities-fixture.mjs";

const API="https://pc.zp.ua/index-agent/v1/",FEED="https://pc.zp.ua/index/changes/index.json";
const never=new AbortController().signal,wait=ms=>new Promise(r=>setTimeout(r,ms));
let number=0;
function place(t){
  if(process.platform==="win32")return "\\\\.\\pipe\\pc-private-way-"+process.pid+"-"+ ++number;
  const dir=mkdtempSync(join(tmpdir(),"way-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return join(dir,"api.sock");
}
// What the Index API does on its socket; `seen` keeps the questions.
async function api(t,answer=(req,res)=>{res.writeHead(200,{"content-type":"application/json; charset=utf-8"});res.end('{"ok":true,"way":"private"}');}){
  const socketPath=place(t),seen=[];
  const server=http.createServer((req,res)=>{let body="";req.on("data",c=>body+=c).on("end",()=>{seen.push({method:req.method,path:req.url,headers:req.headers,body});answer(req,res);});});
  await new Promise(r=>server.listen(socketPath,r));t.after(()=>{server.closeAllConnections();server.close();});
  return {socketPath,seen,server};
}
function address(){
  const seen=[],publicFetch=async(url,options={})=>{seen.push({url,method:options.method||"GET",body:options.body});return new Response('{"ok":true,"way":"public"}',{status:200,headers:{"content-type":"application/json"}});};
  return {seen,publicFetch};
}
const way=async r=>(await r.json()).way;

test("private way: one question a minute goes to the public address, the others to the socket; static files stay public",async t=>{
  const {socketPath,seen}=await api(t),open=address();
  let at=1000;
  const f=createIndexFetch({socketPath,publicFetch:open.publicFetch,now:()=>at});
  const post={method:"POST",headers:{accept:"application/json","user-agent":"project-consulting-mcp/1.2.3 (remote)","content-type":"application/json"},body:'{"search":"pдf"}',signal:never};
  assert.equal(await way(await f(API+"agent-fts-search",post)),"public");
  assert.equal(await way(await f(API+"agent-fts-search",post)),"private");
  assert.equal(await way(await f(API+"capabilities")),"private");
  assert.equal(await way(await f(FEED)),"public");
  at+=59999;assert.equal(await way(await f(API+"health")),"private");
  at+=1;assert.equal(await way(await f(API+"health")),"public");
  assert.equal(await way(await f(API+"health")),"private");
  const [first,second]=seen;
  assert.deepEqual([first.method,first.path,first.body],["POST","/index-agent/v1/agent-fts-search",post.body]);
  assert.deepEqual([first.headers.host,first.headers["user-agent"],first.headers["content-type"],first.headers["content-length"]],
    ["pc.zp.ua","project-consulting-mcp/1.2.3 (remote)","application/json",String(Buffer.byteLength(post.body))]);
  assert.deepEqual([second.method,second.path,second.body],["GET","/index-agent/v1/capabilities",""]);
  assert.equal(open.seen.length,3);
});
test("private way: no socket, a refused, cut or half answer: the public address answers",async t=>{
  const cut={
    refused:(req,res)=>res.socket.destroy(),
    half:(req,res)=>{res.writeHead(200,{"content-type":"application/json","content-length":100});res.write('{"ok":');setTimeout(()=>res.socket.destroy(),10);}};
  for(const [name,answer] of Object.entries(cut)){
    const {socketPath,seen}=await api(t,answer),open=address(),f=createIndexFetch({socketPath,publicFetch:open.publicFetch});
    await f(API+"health");
    assert.equal(await way(await f(API+"agent-exact-compare",{method:"POST",body:'{"names":["a","b"]}'})),"public",name);
    assert.equal(seen.length,1);assert.deepEqual(open.seen[1],{url:API+"agent-exact-compare",method:"POST",body:'{"names":["a","b"]}'});
  }
  const open=address(),f=createIndexFetch({socketPath:place(t),publicFetch:open.publicFetch});
  for(let i=0;i<3;i++)assert.equal(await way(await f(API+"health")),"public");
  assert.throws(()=>createIndexFetch({publicFetch:open.publicFetch}),TypeError);
});
test("private way: an error answer of the API is passed on, and a caller that gives up asks nobody else",async t=>{
  const refusing=await api(t,(req,res)=>{res.writeHead(429,{"content-type":"application/json"});res.end('{"ok":false,"code":"RATE_LIMITED"}');}),open=address();
  const f=createIndexFetch({socketPath:refusing.socketPath,publicFetch:open.publicFetch});
  await f(API+"health");
  const r=await f(API+"health");
  assert.equal(r.status,429);assert.equal((await r.json()).code,"RATE_LIMITED");assert.equal(open.seen.length,1);
  const silent=await api(t,()=>{}),g=createIndexFetch({socketPath:silent.socketPath,publicFetch:open.publicFetch}),gone=new AbortController();
  await g(API+"health");
  const lost=assert.rejects(g(API+"health",{signal:gone.signal}));
  while(!silent.seen.length)await wait(5);
  gone.abort();await lost;assert.equal(open.seen.length,2);
});
test("private way: an answer over the limit is not collected whole, and the guard refuses it",async t=>{
  let sent=0;
  const {socketPath}=await api(t,(req,res)=>{
    res.writeHead(200,{"content-type":"application/json"});
    const chunk=Buffer.alloc(65536,32),more=()=>{while(!res.destroyed&&sent<64*1024*1024){sent+=chunk.length;if(!res.write(chunk))return res.once("drain",more);}res.end();};more();
  }),open=address(),f=createIndexFetch({socketPath,publicFetch:open.publicFetch});
  await f(API+"health");
  assert.equal((await makeUpstream(f,never)(API+"capabilities")).status,503);
  assert.ok(sent<16*RESPONSE_LIMIT,String(sent));assert.equal(open.seen.length,1,"not asked again");
});
test("private way: a tool call of the endpoint gets its answer through the socket",async t=>{
  const found={ok:true,found:true,name:"io.example/one",item:{name:"io.example/one"}};
  const {socketPath,seen}=await api(t,(req,res)=>{res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(req.url.endsWith("/capabilities")?CAPABILITIES:found));});
  const open=address(),f=createIndexFetch({socketPath,publicFetch:open.publicFetch});
  await f(API+"health");
  const handler=createRemoteIndexHandler({fetchImpl:f});
  const res=await handler(new Request(ENDPOINT,{method:"POST",headers:{host:HOST,"content-type":"application/json",accept:"application/json, text/event-stream","mcp-protocol-version":"2025-06-18"},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"index_capabilities",arguments:{}}})}));
  assert.equal(res.status,200);assert.equal((await res.json()).result.isError??false,false);
  assert.ok(seen.length>=1&&seen.every(s=>s.path.startsWith("/index-agent/v1/")&&s.headers["user-agent"]==="project-consulting-mcp/"+REMOTE_VERSION+" (remote)"));
  assert.equal(open.seen.length,1);
});
test("cache: a copy is deleted when its time is over, not only ignored",async()=>{
  const f=makeCachedFetch(async()=>new Response('{"ok":true}',{status:200,headers:{"content-type":"application/json"}}),{postTtlMs:20,getTtlMs:60000});
  await f(API+"agent-fts-search",{method:"POST",body:'{"search":"pdf"}'});await f(API+"capabilities");
  assert.equal(f.copies(),2);
  for(let i=0;i<100&&f.copies()>1;i++)await wait(10);
  assert.equal(f.copies(),1);
});
