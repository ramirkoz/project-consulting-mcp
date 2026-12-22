import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRemoteIndexHandler} from "./handler.mjs";
import {ENDPOINT, BODY_LIMIT, RESPONSE_LIMIT, makeLimiter, makeUpstream} from "./guards.mjs";
const names=[...readFileSync(new URL("../../src/index.mjs",import.meta.url),"utf8").matchAll(/server\.registerTool\('([^']+)'/g)].map(m=>m[1]).sort();
const never=async()=>{throw new Error("unexpected upstream");};
const version="2026-07-28";
const meta={"io.modelcontextprotocol/protocolVersion":version,"io.modelcontextprotocol/clientInfo":{name:"hostpro-acceptance",version:"1.0.0"},"io.modelcontextprotocol/clientCapabilities":{}};
function post(method,params={},opts={}){
  const modern=opts.modern!==false;
  const headers={"content-type":"application/json","accept":"application/json, text/event-stream",
    ...(modern?{"mcp-protocol-version":version,"mcp-method":method,...(method==="tools/call"?{"mcp-name":params.name}:{})}:{}),
    ...opts.headers};
  const notification=method.startsWith("notifications/");
  return new Request(opts.url||ENDPOINT,{method:"POST",headers,
    body:opts.raw??JSON.stringify({jsonrpc:"2.0",...(notification?{}:{id:1}),method,
      params:modern?{...params,_meta:meta}:params})});
}
async function result(response){
  const type=response.headers.get("content-type")||"";
  assert.equal(response.status,200);
  assert.equal(response.headers.has("mcp-session-id"),false);
  assert.equal(response.headers.get("cache-control"),"no-store");
  if(type.includes("text/event-stream")){
    const text=await response.text();
    const rows=text.split(/\r?\n/).filter(l=>l.startsWith("data:")).map(l=>JSON.parse(l.slice(5).trim()));
    const terminal=rows.find(x=>x.id===1&&(x.result||x.error));
    assert.ok(terminal,"finite SSE terminal result");
    assert.ok(!terminal.error,JSON.stringify(terminal.error));
    return terminal.result;
  }
  const json=await response.json();assert.ok(!json.error,JSON.stringify(json.error));return json.result;
}
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{"content-type":"application/json"}});
test("modern discovery, list and static package guide on actual pinned SDK",async()=>{
  let calls=0;const handler=createRemoteIndexHandler({fetchImpl:async()=>{calls++;return json({},503);}});
  assert.ok(await result(await handler(post("server/discover"))));
  const list=await result(await handler(post("tools/list")));
  assert.equal(names.length,8);assert.deepEqual(list.tools.map(t=>t.name).sort(),names);
  assert.ok(list.tools.every(t=>t.annotations.readOnlyHint===true&&t.annotations.destructiveHint===false));
  const res=await result(await handler(post("tools/call",{name:"project_consulting_discover",arguments:{}})));
  assert.notEqual(res.isError,true);assert.equal(res.structuredContent.packageVersion,"0.1.6");assert.equal(res.structuredContent.mcp.localFileAudit,false);
  assert.equal(res.structuredContent.liveAvailabilityChecked,false);
  const guide=await result(await handler(post("tools/call",{name:"coster_export_guide",arguments:{provider:"openai"}})));
  assert.notEqual(guide.isError,true);assert.equal(calls,0);
});
test("legacy initialize, notification, stateless list and finite call on actual SDK",async()=>{
  let calls=0;const handler=createRemoteIndexHandler({fetchImpl:async()=>{calls++;return json({},503);}});
  const init=await result(await handler(post("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"hostpro",version:"1.0.0"}},{modern:false})));
  assert.equal(init.protocolVersion,"2025-11-25");
  const legacy={modern:false,headers:{"mcp-protocol-version":"2025-11-25"}};
  const ack=await handler(post("notifications/initialized",{},legacy));assert.equal(ack.status,202);assert.equal(await ack.text(),"");
  const list=await result(await handler(post("tools/list",{},legacy)));assert.deepEqual(list.tools.map(t=>t.name).sort(),names);
  const res=await result(await handler(post("tools/call",{name:"project_consulting_discover",arguments:{}},legacy)));
  assert.notEqual(res.isError,true);assert.equal(calls,0);
});
test("modern FTS two bounded mocked reads and actual metadata result",async()=>{
  const seen=[];
  const handler=createRemoteIndexHandler({fetchImpl:async(url,options)=>{
    seen.push([url,options.method,options.body]);
    assert.equal(options.redirect,"error");
    assert.equal(Object.keys(options.headers).some(k=>/authorization|cookie/i.test(k)),false);
    if(url.endsWith("/capabilities"))return json({product:"Project Consulting Index Agent Sidecar",freeAgentFtsSearch:{endpoint:"/index-agent/v1/agent-fts-search",method:"POST",configured:true,free:true,paymentRequired:false,selectionScope:"bounded_top_k",maxLimit:24,totalMatchesAvailable:false,browserTransportAllowed:false}});
    return json({ok:true,rankingVersion:"pcdf-fts5-v3",selectionScope:"bounded_top_k",totalMatches:null,limit:2,count:0,sourceRunId:"20261222T000000Z",catalogRows:100,refreshStatus:"current",proof:"publisher_declared_installation_metadata_only",installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,attribution:{source:"RONINFORGE_STATE_OF_MCP",date:"2026-09-13",license:"CC-BY-4.0"},items:[]});
  }});
  const res=await result(await handler(post("tools/call",{name:"index_full_text_search",arguments:{search:"browser automation",limit:2}})));
  assert.notEqual(res.isError,true);assert.equal(res.structuredContent.count,0);
  assert.deepEqual(seen,[["https://pc.zp.ua/index-agent/v1/capabilities","GET",undefined],["https://pc.zp.ua/index-agent/v1/agent-fts-search","POST",JSON.stringify({search:"browser automation",limit:2})]]);
});
test("five other upstream tools dispatch once and stop on service failure",async()=>{
  const calls=[];const handler=createRemoteIndexHandler({fetchImpl:async(url,opts)=>{calls.push([url,opts.method]);throw new Error("synthetic timeout");}});
  for(const [name,args,path,method] of [
    ["index_search_mcp_servers",{query:"browser automation"},"/api/v1/index/agent-purpose-search","POST"],
    ["index_shortlist_mcp_servers",{query:"browser automation"},"/index-agent/v1/agent-structured-shortlist","POST"],
    ["index_compare_mcp_servers",{names:["example/a","example/b"]},"/index-agent/v1/agent-exact-compare","POST"],
    ["index_installation_metadata",{name:"example/a"},"/index-agent/v1/agent-installation-metadata","POST"],
    ["index_capabilities",{},"/api/v1/index/capabilities","GET"]
  ]){
    const n=calls.length,res=await result(await handler(post("tools/call",{name,arguments:args})));
    assert.equal(res.isError,true);assert.equal(calls.length,n+1);
    assert.deepEqual(calls.at(-1),["https://pc.zp.ua"+path,method]);
  }
});
test("reject host/origin/auth/session/body/method/unknown tool before upstream",async()=>{
  let calls=0;const handler=createRemoteIndexHandler({fetchImpl:async()=>{calls++;return json({},503);}});
  const variants=[
    [post("tools/list",{},{url:"https://evil.invalid/index-agent/v1/mcp"}),404],
    [post("tools/list",{},{headers:{host:"evil.invalid"}}),404],
    [post("tools/list",{},{headers:{origin:"https://evil.invalid"}}),403],
    [post("tools/list",{},{headers:{authorization:"Bearer synthetic"}}),403],
    [post("tools/list",{},{headers:{cookie:"x=y"}}),403],
    [post("tools/list",{},{headers:{"mcp-session-id":"synthetic"}}),400],
    [new Request(ENDPOINT,{method:"GET"}),405],
    [new Request(ENDPOINT,{method:"DELETE"}),405],
    [post("tools/list",{},{headers:{"content-type":"text/plain"}}),415],
    [post("tools/list",{},{raw:"x".repeat(BODY_LIMIT+1)}),413],
    [post("tools/list",{},{raw:"[]"}),400],
    [post("tools/list",{},{raw:"{"}),400],
    [post("tools/call",{name:"execute_shell",arguments:{}}),400],
    [post("subscriptions/listen"),400]
  ];
  for(const [request,status] of variants){const res=await handler(request);assert.equal(res.status,status);assert.equal(res.headers.get("access-control-allow-origin"),null);}
  assert.equal(calls,0);
});
test("SDK rejects modern header/body mismatch; never forwards request",async()=>{
  let calls=0;const handler=createRemoteIndexHandler({fetchImpl:async()=>{calls++;return json({},503);}});
  const res=await handler(post("tools/call",{name:"index_capabilities",arguments:{}},{headers:{"mcp-name":"index_search_mcp_servers"}}));
  const body=await res.json();assert.equal(res.status,400);assert.ok(body.error);assert.equal(calls,0);
});
test("limiter bounded per process, idempotent release and window rollover",()=>{
  let clock=0;const l=makeLimiter({maxRequests:3,maxActive:2,now:()=>clock});
  const a=l.take(),b=l.take();assert.ok(a&&b);assert.equal(l.take(),null);
  a();a();const c=l.take();assert.ok(c);b();c();assert.equal(l.take(),null);clock=60000;assert.ok(l.take());
});
test("upstream route/redirect policy, cap and two-call budget without real network",async()=>{
  const calls=[];
  const mock=async(url,opts)=>{calls.push([url,opts]);return new Response("x".repeat(RESPONSE_LIMIT+1),{headers:{"content-type":"application/json"}});};
  let f=makeUpstream(mock,new AbortController().signal);
  assert.equal((await f("https://evil.invalid/api/v1/index/capabilities",{})).status,503);assert.equal(calls.length,0);
  assert.equal((await f("https://pc.zp.ua/api/v1/index/capabilities",{headers:{authorization:"synthetic"}})).status,503);
  assert.equal(calls.length,1);assert.equal(calls[0][1].headers.authorization,undefined);assert.equal(calls[0][1].redirect,"error");
  assert.equal((await f("https://pc.zp.ua/api/v1/index/capabilities",{})).status,503);assert.equal(calls.length,1);
});
