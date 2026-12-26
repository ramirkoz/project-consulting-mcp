import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,chmodSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRemoteIndexHandler} from "../handler.mjs";
import {ENDPOINT,HOST,BODY_LIMIT,REQUEST_LIMIT,TOOLS,makeUpstream} from "../guards.mjs";
import {registryUrl} from "../server.mjs";
import {initializeFixture,openAggregate,LEASE_TTL,MAX_ACTIVE} from "../gate.mjs";
import {createRemoteHttpServer} from "../http-adapter.mjs";
import {VERSION,USER_AGENT} from "../../src/version.mjs";
import {QUALITY,QUALITY_META} from "../../tests/quality-fixture.mjs";
import {SOURCE,alike,checkedAnswer} from "../../tests/similar-fixture.mjs";

const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{"content-type":"application/json"}});
const CAPS={product:"Project Consulting Index Agent Sidecar",freeAgentFtsSearch:{endpoint:"/index-agent/v1/agent-fts-search",method:"POST",configured:true,free:true,paymentRequired:false,selectionScope:"bounded_top_k",maxLimit:24,totalMatchesAvailable:false,browserTransportAllowed:false}};
const item=(name,title,description="Query databases.")=>({name,status:"active",title,description,descriptionSource:"MCP_OFFICIAL_REGISTRY",reason:"lexical_bm25",proof:"publisher_declared_installation_metadata_only"});
const FTS=(items,limit=items.length||1)=>({ok:true,rankingVersion:"pcdf-fts5-v3",selectionScope:"bounded_top_k",totalMatches:null,limit,count:items.length,sourceRunId:"20261224T023003Z",catalogRows:104129,refreshStatus:"current",proof:"publisher_declared_installation_metadata_only",installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,attribution:{source:"RONINFORGE_STATE_OF_MCP",date:"2026-09-13",license:"CC-BY-4.0"},items});
const NAME="io.github.example/db";
const INSTALL={ok:true,name:NAME,free:true,paymentRequired:false,proof:"publisher_declared_installation_metadata_only",installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,found:true,item:{
  name:NAME,version:"1.2.3",sourceCode:"MCP_OFFICIAL_REGISTRY",sourceUrl:registryUrl(NAME),retrievedAt:"2026-12-24T02:30:03Z",
  packages:[{registryType:"npm",identifier:"@example/db-mcp",version:"1.2.3",registryBaseUrl:null,runtimeHint:"npx",transport:{type:"stdio",url:null,headers:null,urlTemplateDeclared:false,authMode:null},environmentVariables:[{name:"DB_URL",isRequired:true,isSecret:true}],runtimeArgumentCount:0,packageArgumentCount:0,publisherFileSha256:null}],
  remotes:[{type:"streamable-http",url:"https://db.example.com/mcp",headers:[{name:"Authorization",isRequired:true,isSecret:true}],urlTemplateDeclared:false,authMode:null}],
  packageCount:1,remoteCount:1,projectionLimited:true,proof:"publisher_declared_installation_metadata_only",installCommand:null,installationVerified:false,taskSuccessVerified:false,currentUptimeVerified:false,securityCertificationVerified:false,authMode:null,publisherStatus:"active"}};

let nextId=1;
function post(method,params={},opts={}){
  const notification=method.startsWith("notifications/");
  const headers={"content-type":"application/json","accept":"application/json, text/event-stream","mcp-protocol-version":"2025-06-18",...opts.headers};
  for(const [k,v] of Object.entries(headers))if(v===null)delete headers[k];
  return new Request(opts.url||ENDPOINT,{method:"POST",headers,
    body:opts.raw??JSON.stringify({jsonrpc:"2.0",...(notification?{}:{id:opts.id??nextId++}),method,params})});
}
async function rpc(response){
  assert.equal(response.status,200);
  assert.equal(response.headers.has("mcp-session-id"),false);
  assert.match(response.headers.get("content-type"),/^application\/json/);
  return response.json();
}
async function result(response){const body=await rpc(response);assert.ok(!body.error,JSON.stringify(body.error));return body.result;}
const call=(h,name,args)=>h(post("tools/call",{name,arguments:args})).then(result);
const LIVE={version:"pcdf-p38-live-checks-v1",method:"https://pc.zp.ua/index/live-checks/",proof:"own_dated_mcp_handshake_observation",
  toolsCalled:false,credentialsSent:false,uptimeVerified:false,securityVerified:false,taskSuccessVerified:false,status:"observed",
  generatedAt:"2026-12-25T01:20:00.000Z",items:[{url:"https://db.example.com/mcp",checkedAt:"2026-12-25T01:05:00.000Z",outcome:"auth_required",
  respondedToInitialize:false,httpStatus:401,protocolVersion:null,serverName:null,serverVersion:null,toolCount:null,toolNames:[],toolNamesTruncated:false}]};
function upstream(routes){
  const seen=[];
  const f=async(url,opts)=>{
    seen.push({url,method:opts.method,body:opts.body,headers:opts.headers});
    const r=routes[new URL(url).pathname];
    if(!r)return json({},404);
    return typeof r==="function"?r(opts):json(r);
  };
  f.seen=seen;return f;
}

test("legacy initialize (2025-06-18 and 2025-11-25), initialized notification and tools/list",async()=>{
  const h=createRemoteIndexHandler({fetchImpl:upstream({})});
  for(const v of ["2025-06-18","2025-11-25"]){
    const init=await result(await h(post("initialize",{protocolVersion:v,capabilities:{},clientInfo:{name:"test",version:"1"}})));
    assert.equal(init.protocolVersion,v);assert.equal(init.serverInfo.name,"project-consulting-index");assert.ok(init.capabilities.tools);
  }
  const ack=await h(post("notifications/initialized"));assert.equal(ack.status,202);
  const list=await result(await h(post("tools/list")));
  assert.deepEqual(list.tools.map(t=>t.name).sort(),[...TOOLS].sort());
  for(const t of list.tools){
    assert.ok(t.name.length<=64);
    assert.equal(typeof t.title,"string");assert.equal(t.annotations.title,t.title);
    assert.equal(t.annotations.readOnlyHint,true);assert.equal(t.annotations.destructiveHint,false);
    assert.ok(t.outputSchema,"outputSchema for "+t.name);
  }
});
test("search: ChatGPT shape, sanitized term, structuredContent equals the JSON text",async()=>{
  const f=upstream({"/index-agent/v1/capabilities":CAPS,"/index-agent/v1/agent-fts-search":()=>json(FTS([item(NAME,"Example DB"),item("ai.example/same","ai.example/same")],10))});
  const h=createRemoteIndexHandler({fetchImpl:f});
  const r=await call(h,"search",{query:"Which MCP server can query a Postgres database? (read-only, please!)"});
  assert.notEqual(r.isError,true);
  assert.deepEqual(r.structuredContent,{results:[
    {id:NAME,title:"Example DB ("+NAME+")",url:"https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.example%2Fdb"},
    {id:"ai.example/same",title:"ai.example/same",url:registryUrl("ai.example/same")}]});
  assert.deepEqual(JSON.parse(r.content[0].text),r.structuredContent);
  const sent=JSON.parse(f.seen[1].body);
  assert.equal(sent.limit,10);assert.ok(sent.search.split(/\s+/).length<=12);assert.ok(!/[?(),!]/.test(sent.search));
  assert.equal(f.seen[1].headers["user-agent"],USER_AGENT+" (remote)");
});
test("search: a query with no usable words returns empty results without any upstream call",async()=>{
  const f=upstream({});const h=createRemoteIndexHandler({fetchImpl:f});
  const r=await call(h,"search",{query:"?!"});
  assert.deepEqual(r.structuredContent,{results:[]});assert.equal(f.seen.length,0);
});
test("search asks for no extras because its results cannot carry them; the full-text tool does",async()=>{
  const offered={...CAPS,freeAgentQualitySignals:{version:QUALITY_META.version,requestFlag:"qualitySignals"}};
  const f=upstream({"/index-agent/v1/capabilities":offered,"/index-agent/v1/agent-fts-search":o=>{const q=JSON.parse(o.body).qualitySignals===true;const b=FTS([{...item(NAME,"Example DB"),...(q?{quality:QUALITY.summary}:{})}],JSON.parse(o.body).limit);return json(q?{...b,qualitySignals:QUALITY_META}:b);}});
  const h=createRemoteIndexHandler({fetchImpl:f});
  assert.notEqual((await call(h,"search",{query:"postgres"})).isError,true);
  assert.deepEqual(JSON.parse(f.seen.at(-1).body),{search:"postgres",limit:10});
  const r=await call(h,"index_full_text_search",{search:"postgres"});
  assert.notEqual(r.isError,true);assert.equal(JSON.parse(f.seen.at(-1).body).qualitySignals,true);
  assert.deepEqual(r.structuredContent.items[0].quality,QUALITY.summary);
});
test("similar servers: one question to the Index, its answer comes through whole",async()=>{
  const answer=checkedAnswer([alike("a.b/c"),alike("a.b/d",{closeness:"related"})]),f=upstream({"/index-agent/v1/agent-similar-servers":()=>json(answer)});
  const r=await call(createRemoteIndexHandler({fetchImpl:f}),"index_similar_servers",{name:SOURCE.name,limit:3});
  assert.notEqual(r.isError,true);assert.deepEqual(r.structuredContent.items,answer.items);
  assert.deepEqual(f.seen.map(s=>JSON.parse(s.body)),[{name:SOURCE.name,limit:3,liveChecks:true,qualitySignals:true}]);
});
test("search and fetch point to the page of the server while the nightly catalog answers and the Index offers pages",async()=>{
  const order={version:"pcdf-p44-order-v1",method:"https://pc.zp.ua/index/ranking/",catalogGeneratedAt:"2026-12-25T18:31:24.000Z"};
  const row={...item(NAME,"Example DB"),orderedBy:{matched:["name"],matchedTools:[],publisherNameAsked:false,ownRepositoryStars:null,serversSharingRepository:null,fault:null}};
  const page="https://pc.zp.ua/index/server/io.github.example/db/",offered={...CAPS,freeAgentServerPages:{address:"https://pc.zp.ua/index/server/<name>/"}};
  const f=upstream({"/index-agent/v1/capabilities":offered,"/index-agent/v1/agent-fts-search":o=>json({...FTS([row],JSON.parse(o.body).limit),order}),"/index-agent/v1/agent-installation-metadata":o=>json(JSON.parse(o.body).name===NAME?{...INSTALL,liveChecks:LIVE,qualitySignals:QUALITY}:{ok:false},JSON.parse(o.body).name===NAME?200:400)});
  const h=createRemoteIndexHandler({fetchImpl:f});
  assert.equal((await call(h,"search",{query:"example database"})).structuredContent.results[0].url,page);
  const r=await call(h,"fetch",{id:NAME});
  assert.equal(r.structuredContent.url,page);assert.ok(r.structuredContent.text.includes("\nRegistry entry: "+registryUrl(NAME)+"\n"));
  // The url of a result is as good as its id, with every ending a page can have.
  for(const id of [page,page.slice(0,-1),page+"uk/",page+"data.json"]){const again=await call(h,"fetch",{id});assert.equal(again.structuredContent.id,NAME,id);assert.deepEqual(again.structuredContent,r.structuredContent);}
  const bad=await call(h,"fetch",{id:"https://example.com/index/server/io.github.example/db/?x=1"});assert.equal(bad.isError,true);assert.equal(bad.structuredContent.error,"INVALID_ID");
});
test("fetch: listing + installation metadata become one document with a source URL",async()=>{
  const f=upstream({"/index-agent/v1/agent-fts-search":()=>json(FTS([{...item(NAME,"Example DB"),reason:"exact_id"}],1)),"/index-agent/v1/agent-installation-metadata":o=>{const b=JSON.parse(o.body);return json({...INSTALL,...(b.liveChecks?{liveChecks:LIVE}:{}),...(b.qualitySignals?{qualitySignals:QUALITY}:{})});}});
  const h=createRemoteIndexHandler({fetchImpl:f});
  const r=await call(h,"fetch",{id:NAME});
  assert.notEqual(r.isError,true);
  const d=r.structuredContent;
  assert.equal(d.id,NAME);assert.equal(d.title,"Example DB ("+NAME+")");assert.equal(d.url,INSTALL.item.sourceUrl);
  assert.match(d.text,/npm @example\/db-mcp 1\.2\.3 via stdio; settings: DB_URL \(secret\)/);
  assert.match(d.text,/streamable-http https:\/\/db\.example\.com\/mcp; headers: Authorization \(secret\)/);
  assert.match(d.text,/untrusted/);
  assert.match(d.text,/Live check 2026-12-25 of https:\/\/db\.example\.com\/mcp: requires authorization\./);
  assert.match(d.text,/not uptime, security or task-success guarantees/);
  assert.match(d.text,/Quality signals: 8 of 14 checks passed; warnings: the declared package version is marked deprecated, a public security advisory names/);
  assert.match(d.text,/Package facts: npm @example\/db-mcp 1\.2\.3: license MIT; released 2026-12-01; advisories GHSA-aaaa-bbbb-cccc \(observed 2026-12-25\)\./);
  assert.match(d.text,/not a safety, uptime or task-success guarantee\. Rules: https:\/\/pc\.zp\.ua\/index\/quality-signals\//);
  assert.equal(d.metadata.qualityChecksPassed,8);assert.equal(d.metadata.qualityChecksEvaluated,14);
  assert.match(d.text,/Repository: github\.com\/example\/db: archived; last push 2026-01-10; license MIT; now at github\.com\/example\/db-mcp \(observed 2026-12-25\)\./);
  assert.equal(d.metadata.status,"active");assert.equal(d.metadata.catalogRun,"20261224T023003Z (current)");
  assert.deepEqual(JSON.parse(r.content[0].text),d);
  assert.equal(f.seen.length,2);
});
test("fetch: unknown and invalid ids are explicit errors; invalid ids never reach upstream",async()=>{
  const f=upstream({"/index-agent/v1/agent-fts-search":()=>json(FTS([],1)),"/index-agent/v1/agent-installation-metadata":{...INSTALL,name:"io.github.example/none",found:false,item:null,liveChecks:null,qualitySignals:null}});
  const h=createRemoteIndexHandler({fetchImpl:f});
  const miss=await call(h,"fetch",{id:"io.github.example/none"});
  assert.equal(miss.isError,true);assert.equal(miss.structuredContent.error,"NOT_FOUND");
  const n=f.seen.length;
  const bad=await call(h,"fetch",{id:"../../etc/passwd"});
  assert.equal(bad.isError,true);assert.equal(f.seen.length,n);
});
test("catalog changes over three days fits the per-request upstream budget",async()=>{
  const day=d=>({date:d,catalogRows:104000,counts:{added:1,disappeared:0},added:[{name:"io.github.a/"+d,version:"1",registries:["npm"],remotes:[],requiredSecret:false}],disappeared:[]});
  const f=upstream({"/index/changes/index.json":{days:[{date:"2026-12-24"},{date:"2026-12-23"},{date:"2026-12-22"}]},
    "/index/changes/2026-12-24.json":day("2026-12-24"),"/index/changes/2026-12-23.json":day("2026-12-23"),"/index/changes/2026-12-22.json":day("2026-12-22")});
  const h=createRemoteIndexHandler({fetchImpl:f});
  const r=await call(h,"index_catalog_changes",{days:3});
  assert.notEqual(r.isError,true);assert.equal(r.structuredContent.added.length,3);assert.equal(f.seen.length,4);
});
test("unknown methods, stream methods and unknown tools get JSON-RPC errors with the caller id",async()=>{
  const f=upstream({});const h=createRemoteIndexHandler({fetchImpl:f});
  for(const [method,params,code] of [["subscriptions/listen",{},-32601],["sampling/createMessage",{},-32601],["tools/call",{name:"execute_shell",arguments:{}},-32602]]){
    const body=await rpc(await h(post(method,params,{id:77})));
    assert.equal(body.id,77);assert.equal(body.error.code,code);
  }
  const res=await rpc(await h(post("resources/list")));assert.ok(res.error||res.result);
  assert.equal(f.seen.length,0);
});
test("origin, authorization and cookies are ignored and never forwarded; odd Accept still works",async()=>{
  const f=upstream({"/index-agent/v1/capabilities":CAPS,"/index-agent/v1/agent-fts-search":()=>json(FTS([item(NAME,"Example DB")],10))});
  const h=createRemoteIndexHandler({fetchImpl:f});
  const r=await h(post("tools/call",{name:"search",arguments:{query:"database"}},{headers:{origin:"https://chatgpt.com",authorization:"Bearer synthetic",cookie:"a=b",accept:"*/*"}}));
  const out=await result(r);assert.equal(out.structuredContent.results.length,1);
  assert.equal(r.headers.get("access-control-allow-origin"),null);
  for(const s of f.seen)assert.equal(Object.keys(s.headers).some(k=>/authorization|cookie|origin/i.test(k)),false);
});
test("transport rejections happen before any upstream call",async()=>{
  const f=upstream({});const h=createRemoteIndexHandler({fetchImpl:f});
  for(const [request,status] of [
    [post("tools/list",{},{url:"https://evil.invalid/mcp"}),404],
    [post("tools/list",{},{headers:{host:"evil.invalid"}}),404],
    [new Request(ENDPOINT,{method:"GET"}),405],
    [new Request(ENDPOINT,{method:"DELETE"}),405],
    [post("tools/list",{},{headers:{"mcp-session-id":"synthetic"}}),400],
    [post("tools/list",{},{headers:{"content-type":"text/plain"}}),415],
    [post("tools/list",{},{raw:"x".repeat(BODY_LIMIT+1)}),413],
    [post("tools/list",{},{raw:"[]"}),400],
    [post("tools/list",{},{raw:"{"}),400]
  ]){const res=await h(request);assert.equal(res.status,status);}
  const get=await h(new Request(ENDPOINT,{method:"GET"}));assert.equal(get.headers.get("allow"),"POST");
  assert.equal(f.seen.length,0);
});
test("upstream: fixed routes only, no redirects, bounded calls",async()=>{
  const calls=[];const mock=async(url,opts)=>{calls.push([url,opts]);return json({});};
  const f=makeUpstream(mock,new AbortController().signal,{calls:3});
  assert.equal((await f("https://evil.invalid/index/changes/index.json")).status,503);
  assert.equal((await f("https://pc.zp.ua/index/changes/../../x.json")).status,503);
  assert.equal((await f("https://pc.zp.ua/index/changes/2026-12-24.json")).status,200);
  assert.equal((await f("https://pc.zp.ua/index/changes/index.json")).status,503);
  assert.equal(calls.length,1);assert.equal(calls[0][1].redirect,"error");
});
test("upstream: a question as large as the Index API takes goes out, a larger one does not",async()=>{
  const sent=[],f=makeUpstream(async(url,opts)=>{sent.push(Buffer.byteLength(opts.body));return json({});},new AbortController().signal);
  const ask=size=>f("https://pc.zp.ua/index-agent/v1/agent-fts-search",{method:"POST",body:"x".repeat(size)});
  assert.equal(REQUEST_LIMIT,1024);
  assert.equal((await ask(REQUEST_LIMIT)).status,200);assert.equal((await ask(REQUEST_LIMIT+1)).status,503);assert.deepEqual(sent,[REQUEST_LIMIT]);
});
function gateFixture(clock){
  const d=mkdtempSync(join(tmpdir(),"remote-gate-"));chmodSync(d,0o700);
  const file=join(d,"gate.sqlite"),seal=initializeFixture(file);
  return openAggregate(file,seal,{clock});
}
test("shared gate: bounded concurrency, and leases of dead requests are reclaimed after the TTL",{skip:process.platform==="win32"&&"POSIX file modes"},()=>{
  let now=1_000_000;const g=gateFixture(()=>now);
  const ids=[];for(let i=0;i<MAX_ACTIVE;i++){const id=g.admit();assert.ok(id);ids.push(id);}
  assert.equal(g.admit(),false);
  now+=LEASE_TTL+1;
  const fresh=g.admit();assert.ok(fresh);assert.equal(g.snapshot().active,1);
  assert.equal(g.release(fresh),true);
});
test("Node HTTP server end to end on loopback: initialize, list, search",{skip:process.platform==="win32"&&"POSIX file modes"},async()=>{
  const g=gateFixture(Date.now);
  const f=upstream({"/index-agent/v1/capabilities":CAPS,"/index-agent/v1/agent-fts-search":()=>json(FTS([item(NAME,"Example DB")],10))});
  const server=createRemoteHttpServer({gate:g,fetchImpl:f});
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const base="http://127.0.0.1:"+server.address().port;
  const send=async(body,headers={})=>{
    const http=await import("node:http");
    return new Promise((resolve,reject)=>{
      const data=Buffer.from(JSON.stringify(body));
      const req=http.request(base+"/mcp",{method:"POST",setHost:false,headers:{host:HOST,"content-type":"application/json","content-length":data.length,accept:"application/json, text/event-stream","x-forwarded-for":"203.0.113.1",...headers}},res=>{
        const chunks=[];res.on("data",c=>chunks.push(c));res.on("end",()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString("utf8")}));
      });
      req.on("error",reject);req.end(data);
    });
  };
  try{
    const init=await send({jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-06-18",capabilities:{},clientInfo:{name:"t",version:"1"}}});
    assert.equal(init.status,200);assert.equal(JSON.parse(init.body).result.protocolVersion,"2025-06-18");
    const list=await send({jsonrpc:"2.0",id:2,method:"tools/list"},{"mcp-protocol-version":"2025-06-18"});
    assert.equal(JSON.parse(list.body).result.tools.length,TOOLS.size);
    const s=await send({jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"search",arguments:{query:"database"}}},{"mcp-protocol-version":"2025-06-18"});
    assert.equal(s.status,200);assert.equal(JSON.parse(s.body).result.structuredContent.results[0].id,NAME);
    assert.equal(s.headers["cache-control"],"no-store");
    const wrong=await send({jsonrpc:"2.0",id:4,method:"tools/list"},{host:"pc.zp.ua"});assert.equal(wrong.status,404);
    assert.equal(g.snapshot().active,0);
  }finally{await new Promise(r=>server.close(r));}
});
test("modern 2026-07-28 requests: discover, list and a tool call answer in JSON",async()=>{
  const f=upstream({"/index-agent/v1/capabilities":CAPS,"/index-agent/v1/agent-fts-search":()=>json(FTS([item(NAME,"Example DB")],10))});
  const h=createRemoteIndexHandler({fetchImpl:f});
  const meta={"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{name:"modern",version:"1"},"io.modelcontextprotocol/clientCapabilities":{}};
  const modern=(method,params={})=>post(method,{...params,_meta:meta},{headers:{"mcp-protocol-version":"2026-07-28","mcp-method":method,...(method==="tools/call"?{"mcp-name":params.name}:{})}});
  assert.ok(await result(await h(modern("server/discover"))));
  const list=await result(await h(modern("tools/list")));
  assert.deepEqual(list.tools.map(t=>t.name).sort(),[...TOOLS].sort());
  const r=await result(await h(modern("tools/call",{name:"search",arguments:{query:"database"}})));
  assert.equal(r.structuredContent.results[0].id,NAME);
});
test("upstream cache: capabilities once per 5 minutes, identical searches once per 2 minutes, errors never cached",async()=>{
  const {makeCachedFetch}=await import("../guards.mjs");
  let t=0,calls=[];
  const base=async(url,opts)=>{calls.push(opts.method+" "+url+" "+(opts.body||""));
    if(url.endsWith("/fail"))return new Response("{}",{status:503,headers:{"content-type":"application/json"}});
    return json({ok:true,n:calls.length});};
  const f=makeCachedFetch(base,{now:()=>t});
  const caps="https://pc.zp.ua/index-agent/v1/capabilities",fts="https://pc.zp.ua/index-agent/v1/agent-fts-search";
  assert.deepEqual(await (await f(caps,{method:"GET"})).json(),{ok:true,n:1});
  assert.deepEqual(await (await f(caps,{method:"GET"})).json(),{ok:true,n:1});
  await f(fts,{method:"POST",body:'{"search":"a"}'});await f(fts,{method:"POST",body:'{"search":"a"}'});await f(fts,{method:"POST",body:'{"search":"b"}'});
  assert.equal(calls.length,3);
  t=121000;await f(fts,{method:"POST",body:'{"search":"a"}'});assert.equal(calls.length,4);
  await f(caps,{method:"GET"});assert.equal(calls.length,4);
  t=301000;await f(caps,{method:"GET"});assert.equal(calls.length,5);
  await f("https://pc.zp.ua/fail",{method:"GET"});await f("https://pc.zp.ua/fail",{method:"GET"});assert.equal(calls.length,7);
});
test("a second search through one handler reuses the cached capabilities",async()=>{
  const f=upstream({"/index-agent/v1/capabilities":CAPS,"/index-agent/v1/agent-fts-search":()=>json(FTS([item(NAME,"Example DB")],10))});
  const h=createRemoteIndexHandler({fetchImpl:f});
  await call(h,"search",{query:"database"});await call(h,"search",{query:"postgres"});
  assert.equal(f.seen.filter(s=>s.url.endsWith("/capabilities")).length,1);
  assert.equal(f.seen.filter(s=>s.url.endsWith("/agent-fts-search")).length,2);
});
test("usage class: real clients count as our MCP, our own checks stay internal, the client agent is never forwarded",async()=>{
  const f=upstream({"/index-agent/v1/capabilities":CAPS,"/index-agent/v1/agent-fts-search":()=>json(FTS([item(NAME,"Example DB")],10))});
  const h=createRemoteIndexHandler({fetchImpl:f,cache:false});
  await result(await h(post("tools/call",{name:"search",arguments:{query:"database"}},{headers:{"user-agent":"openai-mcp/1.0"}})));
  await result(await h(post("tools/call",{name:"search",arguments:{query:"database"}},{headers:{"user-agent":"project-consulting-health/1.0"}})));
  const uas=f.seen.map(s=>s.headers["user-agent"]);
  assert.deepEqual([...new Set(uas)],[USER_AGENT+" (remote)","project-consulting-index-remote/"+VERSION]);
  assert.ok(!uas.some(u=>/openai|health/.test(u)));
});
