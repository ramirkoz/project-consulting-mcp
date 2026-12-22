// Fetch-standard, candidate-only: no node:http, socket, route registration or direct default fetch.
import {createMcpHandler} from "@modelcontextprotocol/server";
import {createRemoteServer} from "./factory.mjs";
import {ENDPOINT,BODY_LIMIT,RESPONSE_LIMIT,reply,headerGate,bodyGate,makeLimiter,makeUpstream,readBounded,abortable,BodyLimitError} from "./guards.mjs";
const silent=()=>{};
const logger={debug:silent,info:silent,warn:silent,error:silent,log:silent};
export function createRemoteIndexHandler({fetchImpl}={}){
  if(typeof fetchImpl!=="function")throw new TypeError("explicit upstream injection required");
  const limiter=makeLimiter();
  return async req=>{
    if(!(req instanceof Request))return reply(400,-32600);
    const rejected=headerGate(req);
    if(rejected)return rejected;
    const release=limiter.take();
    if(!release)return reply(429,-32000,{"retry-after":"60"});
    const control=new AbortController();
    const timer=setTimeout(()=>control.abort(),12000);
    const signal=AbortSignal.any([req.signal,control.signal]);
    let sdk;
    try{
      const headers=new Headers();
      for(const key of ["content-type","accept","mcp-protocol-version","mcp-method","mcp-name"]){
        if(req.headers.has(key))headers.set(key,req.headers.get(key));
      }
      let bytes,body;
      try{
        bytes=await readBounded(req.body,BODY_LIMIT,signal);
        body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
      }catch(e){return reply(e instanceof BodyLimitError?413:400,-32700);}
      const invalid=bodyGate(body);
      if(invalid)return invalid;
      const upstream=makeUpstream(fetchImpl,signal);
      // Fresh SDK handler per POST; legacy compatibility is stateless, never sessionful.
      // The modern result uses JSON; a legacy finite SSE response is buffered without modifying framing.
      sdk=createMcpHandler(()=>createRemoteServer(upstream),{
        legacy:"stateless",responseMode:"json",keepAliveMs:0,onerror:silent,logger,maxRequestBodySize:BODY_LIMIT
      });
      const clean=new Request(ENDPOINT,{method:"POST",headers,body:bytes,signal});
      const res=await abortable(sdk.fetch(clean),signal);
      if(res.headers.has("mcp-session-id"))return reply(503,-32603);
      const data=await readBounded(res.body,RESPONSE_LIMIT,signal);
      const type=res.headers.get("content-type");
      if(data.length&&!/^(application\/json|text\/event-stream)(?:\s*;|$)/i.test(type||""))return reply(503,-32603);
      const out=new Headers({"cache-control":"no-store","x-content-type-options":"nosniff"});
      if(type)out.set("content-type",type);
      if(res.headers.has("allow"))out.set("allow",res.headers.get("allow"));
      return new Response(data.length?data:null,{status:res.status,headers:out});
    }catch{return reply(503,-32603);}
    finally{
      control.abort();clearTimeout(timer);
      // Do not leave request-scoped work or a session retained by this adapter.
      if(sdk)try{await abortable(Promise.resolve(sdk.close()),AbortSignal.timeout(1000));}catch{}
      release();
    }
  };
}
