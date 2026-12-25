// The server card and the catalog of this host: true, connected with each other, and served as their specifications ask.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {readFileSync} from "node:fs";
import {createRemoteHttpServer} from "../http-adapter.mjs";
import {createRemoteIndexHandler} from "../handler.mjs";
import {SERVER_CARD,HOST_CATALOG,PROTOCOL_VERSIONS,CARD_PATH,CATALOG_PATH,CARD_TYPE,CATALOG_TYPE} from "../documents.mjs";
import {ENDPOINT,HOST} from "../guards.mjs";
import {IDENTITY} from "../../src/server-identity.mjs";
import {VERSION} from "../../src/version.mjs";

const registry=JSON.parse(readFileSync(new URL("../../server.json",import.meta.url),"utf8"));
const refuse=async()=>{throw new Error("no call expected");};
const gate={admit(){throw new Error("a document takes no shared place");},reserveEgress:()=>false,release:()=>false};
async function serve(t){
  const server=createRemoteHttpServer({gate,fetchImpl:refuse});
  await new Promise(r=>server.listen(0,"127.0.0.1",r));t.after(()=>new Promise(r=>server.close(r)));
  return (path,{method="GET",headers={}}={})=>new Promise((resolve,reject)=>{
    const req=http.request({host:"127.0.0.1",port:server.address().port,path,method,setHost:false,headers:{host:HOST,...headers}},res=>{
      const chunks=[];res.on("data",c=>chunks.push(c));res.on("end",()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString("utf8")}));
    });
    req.on("error",reject);req.end();
  });
}

test("server card: the fields of the specification, the same facts as the Registry entry and the running server",()=>{
  assert.deepEqual(Object.keys(SERVER_CARD),["$schema","name","version","title","description","websiteUrl","repository","icons","remotes"]);
  assert.equal(SERVER_CARD.$schema,"https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json");
  assert.match(SERVER_CARD.name,/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
  assert.ok(SERVER_CARD.description.length<=100&&SERVER_CARD.title.length<=100);
  assert.equal(SERVER_CARD.version,VERSION);
  for(const key of ["name","version","title","description","websiteUrl","repository","icons"])assert.deepEqual(SERVER_CARD[key],registry[key],key);
  for(const key of ["title","websiteUrl","icons"])assert.deepEqual(SERVER_CARD[key],IDENTITY[key],key);
  assert.deepEqual(SERVER_CARD.remotes.map(({type,url})=>({type,url})),registry.remotes);
  assert.equal(SERVER_CARD.remotes[0].url,ENDPOINT);
});
test("server card: the endpoint answers in every protocol version the card names",async()=>{
  const ask=createRemoteIndexHandler({fetchImpl:refuse});
  const post=async(body,headers={})=>{
    const res=await ask(new Request(ENDPOINT,{method:"POST",headers:{host:HOST,"content-type":"application/json",accept:"application/json, text/event-stream",...headers},body:JSON.stringify(body)}));
    assert.equal(res.status,200);return (await res.json()).result;
  };
  const [modern,...legacy]=PROTOCOL_VERSIONS;
  const discovered=await post({jsonrpc:"2.0",id:1,method:"server/discover",params:{_meta:{"io.modelcontextprotocol/protocolVersion":modern,
    "io.modelcontextprotocol/clientInfo":{name:"t",version:"1"},"io.modelcontextprotocol/clientCapabilities":{}}}},{"mcp-protocol-version":modern,"mcp-method":"server/discover"});
  assert.ok(discovered.supportedVersions.includes(modern));
  for(const v of discovered.supportedVersions)assert.ok(PROTOCOL_VERSIONS.includes(v),v);
  for(const v of legacy){
    const init=await post({jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:v,capabilities:{},clientInfo:{name:"t",version:"1"}}});
    assert.equal(init.protocolVersion,v);assert.equal(init.serverInfo.version,SERVER_CARD.version);
  }
  assert.deepEqual(SERVER_CARD.remotes[0].supportedProtocolVersions,PROTOCOL_VERSIONS);
});
test("host catalog: one entry that points at the card, with the version of the card",()=>{
  assert.equal(HOST_CATALOG.specVersion,"1.0");assert.equal(HOST_CATALOG.entries.length,1);
  const [entry]=HOST_CATALOG.entries;
  assert.equal(entry.type,CARD_TYPE);assert.equal(entry.url,ENDPOINT+"/server-card");assert.equal("data" in entry,false);
  assert.match(entry.identifier,/^urn:air:pc\.zp\.ua:[a-z-]+:mcp$/);assert.equal(entry.version,SERVER_CARD.version);
});
test("documents over HTTP: media type, open reading, caching, no shared place and no call to the Index",async t=>{
  const get=await serve(t);
  for(const [path,type,value] of [[CARD_PATH,CARD_TYPE,SERVER_CARD],[CATALOG_PATH,CATALOG_TYPE,HOST_CATALOG]]){
    const r=await get(path,{headers:{accept:type}});
    assert.equal(r.status,200);assert.equal(r.headers["content-type"],type);assert.deepEqual(JSON.parse(r.body),JSON.parse(JSON.stringify(value)));
    assert.equal(r.headers["access-control-allow-origin"],"*");assert.equal(r.headers["cache-control"],"public, max-age=3600");
    assert.match(r.headers.etag,/^"[0-9a-f]{32}"$/);assert.equal(Number(r.headers["content-length"]),Buffer.byteLength(r.body));
    for(const asked of [r.headers.etag,"W/"+r.headers.etag,'"other", '+r.headers.etag,"*"]){
      const again=await get(path,{headers:{"if-none-match":asked}});assert.equal(again.status,304,asked);assert.equal(again.body,"");assert.equal(again.headers.etag,r.headers.etag);
    }
    assert.equal((await get(path,{headers:{"if-none-match":'"other"'}})).status,200);
    assert.equal((await get(path+"?from=a-link")).status,200);
    const head=await get(path,{method:"HEAD"});assert.equal(head.status,200);assert.equal(head.body,"");assert.equal(head.headers["content-length"],r.headers["content-length"]);
    const options=await get(path,{method:"OPTIONS",headers:{origin:"https://example.com","access-control-request-method":"GET"}});
    assert.equal(options.status,204);assert.equal(options.headers["access-control-allow-origin"],"*");assert.match(options.headers["access-control-allow-headers"],/If-None-Match/);
    const post=await get(path,{method:"POST",headers:{"content-length":"0"}});assert.equal(post.status,405);assert.equal(post.headers.allow,"GET, HEAD, OPTIONS");
    assert.equal((await get(path,{headers:{host:"pc.zp.ua"}})).status,404);
  }
  for(const path of ["/","/mcp/","/mcp/server-card/","/mcp/server-card.json","/.well-known/","/server-card"])assert.equal((await get(path)).status,404,path);
  const endpoint=await get("/mcp");assert.equal(endpoint.status,405);assert.equal(endpoint.headers.allow,"POST");
});
