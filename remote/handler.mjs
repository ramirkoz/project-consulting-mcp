// Fetch-standard MCP handler. 2025-era (legacy) requests get a fresh stateless SDK transport in JSON response mode;
// 2026-07-28 requests use one strict modern handler per process. No sessions, no SSE streams, ever.
import {AsyncLocalStorage} from "node:async_hooks";
import {createMcpHandler,isLegacyRequest,WebStandardStreamableHTTPServerTransport} from "@modelcontextprotocol/server";
import {createRemoteServer} from "./server.mjs";
import {ENDPOINT,BODY_LIMIT,RESPONSE_LIMIT,reply,headerGate,bodyGate,makeLimiter,makeUpstream,makeCachedFetch,readBounded,abortable,BodyLimitError} from "./guards.mjs";
const silent=()=>{};
const logger={debug:silent,info:silent,warn:silent,error:silent,log:silent};
export const REQUEST_DEADLINE_MS=25000;
async function legacyJson(clean,body,upstream,signal){
  const server=createRemoteServer(upstream);
  const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true,maxRequestBodySize:BODY_LIMIT});
  try{
    await server.connect(transport);
    const res=await abortable(transport.handleRequest(clean,{parsedBody:body}),signal);
    const data=await readBounded(res.body,RESPONSE_LIMIT,signal);
    return {res,data};
  }finally{
    void transport.close().catch(()=>{});void server.close().catch(()=>{});
  }
}
export function createRemoteIndexHandler({fetchImpl,limiter=makeLimiter(),deadlineMs=REQUEST_DEADLINE_MS,cache=true}={}){
  if(typeof fetchImpl!=="function")throw new TypeError("explicit upstream injection required");
  const upstreamFetch=cache?makeCachedFetch(fetchImpl):fetchImpl;
  const scope=new AsyncLocalStorage();
  // The per-request upstream budget reaches the shared modern handler's factory through AsyncLocalStorage.
  const modern=createMcpHandler(()=>{const u=scope.getStore();if(!u)throw new Error("no request scope");return createRemoteServer(u);},
    {legacy:"reject",responseMode:"json",keepAliveMs:0,onerror:silent,logger,maxRequestBodySize:BODY_LIMIT});
  return async req=>{
    if(!(req instanceof Request))return reply(400,-32600);
    const rejected=headerGate(req);
    if(rejected)return rejected;
    const release=limiter.take();
    if(!release)return reply(429,-32000,{"retry-after":"60"});
    const control=new AbortController();
    const timer=setTimeout(()=>control.abort(),deadlineMs);
    const signal=AbortSignal.any([req.signal,control.signal]);
    try{
      // Only these headers reach the SDK; credentials, cookies and origins are never forwarded or logged.
      const headers=new Headers({"content-type":"application/json","accept":"application/json, text/event-stream"});
      for(const key of ["mcp-protocol-version","mcp-method","mcp-name"]){
        if(req.headers.has(key))headers.set(key,req.headers.get(key));
      }
      let bytes,body;
      try{
        bytes=await readBounded(req.body,BODY_LIMIT,signal);
        body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
      }catch(e){return reply(e instanceof BodyLimitError?413:400,-32700);}
      const gated=bodyGate(body);
      if(gated)return gated;
      // The client user agent only selects the usage class; it is never forwarded.
      const upstream=makeUpstream(upstreamFetch,signal,{internal:/^project-consulting-/i.test(req.headers.get("user-agent")||"")});
      const clean=new Request(ENDPOINT,{method:"POST",headers,body:bytes,signal});
      let res,data;
      if(await isLegacyRequest(clean,body,{maxRequestBodySize:BODY_LIMIT}))({res,data}=await legacyJson(clean,body,upstream,signal));
      else{
        res=await scope.run(upstream,()=>abortable(modern.fetch(clean),signal));
        data=await readBounded(res.body,RESPONSE_LIMIT,signal);
      }
      if(res.headers.has("mcp-session-id"))return reply(503,-32603);
      const type=res.headers.get("content-type");
      if(data.length&&!/^application\/json(?:\s*;|$)/i.test(type||""))return reply(503,-32603);
      const out=new Headers({"cache-control":"no-store","x-content-type-options":"nosniff"});
      if(type)out.set("content-type",type);
      if(res.headers.has("allow"))out.set("allow",res.headers.get("allow"));
      return new Response(data.length?data:null,{status:res.status,headers:out});
    }catch{return reply(503,-32603);}
    finally{control.abort();clearTimeout(timer);release();}
  };
}
