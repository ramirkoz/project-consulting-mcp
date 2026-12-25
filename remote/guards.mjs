// Public read-only remote MCP boundaries for https://mcp.pc.zp.ua/mcp. No listener or logging here.
// Stateless Streamable HTTP with JSON responses only: no sessions, no SSE streams, no credentials.
import {VERSION} from "../src/version.mjs";
export const HOST="mcp.pc.zp.ua", PATH="/mcp", ENDPOINT="https://"+HOST+PATH;
export const REMOTE_VERSION=VERSION;
// REQUEST_LIMIT is the largest question the Index API takes (full-text search, 1,024 bytes since its P45).
export const BODY_LIMIT=16384, REQUEST_LIMIT=1024, RESPONSE_LIMIT=512*1024, UPSTREAM_CALLS=8, UPSTREAM_TIMEOUT_MS=8000;
export const TOOLS=new Set(["search","fetch","index_full_text_search","index_search_mcp_servers","index_shortlist_mcp_servers",
  "index_compare_mcp_servers","index_installation_metadata","index_capabilities","index_catalog_changes","index_similar_servers",
  "coster_export_guide","project_consulting_discover"]);
// Request methods the SDK may answer. Anything else gets a JSON-RPC "method not found" without reaching the SDK,
// so stream-opening methods (for example subscriptions) never start.
const METHODS=new Set(["initialize","ping","server/discover","tools/list","tools/call","resources/list",
  "resources/templates/list","prompts/list","completion/complete","logging/setLevel"]);
const NOTIFICATION=/^notifications\/[a-z][A-Za-z_/]{0,60}$/;
const ROUTES=new Map([
  ["/index-agent/v1/capabilities","GET"],["/index-agent/v1/agent-fts-search","POST"],["/index-agent/v1/agent-purpose-search","POST"],
  ["/index-agent/v1/agent-structured-shortlist","POST"],["/index-agent/v1/agent-exact-compare","POST"],
  ["/index-agent/v1/agent-installation-metadata","POST"],["/index-agent/v1/agent-similar-servers","POST"],["/index/changes/index.json","GET"]
]);
const CHANGE_DAY=/^\/index\/changes\/20\d\d-\d\d-\d\d\.json$/;
const routeMethod=p=>ROUTES.get(p)??(CHANGE_DAY.test(p)?"GET":undefined);
const SAFE_HEADERS={"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"};
const MESSAGES={404:"Not found",405:"Use POST",413:"Request too large",415:"Use application/json",429:"Rate limit reached: all users share it, retry after the given time",431:"Headers too large",503:"Service unavailable"};
export function reply(status,code,extra={}){
  return new Response(JSON.stringify({jsonrpc:"2.0",id:null,error:{code,message:MESSAGES[status]||"Request rejected"}}),
    {status,headers:{...SAFE_HEADERS,...extra}});
}
// A well-formed request for something this server does not offer: HTTP 200 with a JSON-RPC error and the caller's id.
export function rpcError(id,code,message){
  return new Response(JSON.stringify({jsonrpc:"2.0",id,error:{code,message}}),{status:200,headers:SAFE_HEADERS});
}
export function headerGate(req){
  if(req.url!==ENDPOINT||(req.headers.has("host")&&req.headers.get("host")!==HOST))return reply(404,-32600);
  if(req.method!=="POST")return reply(405,-32600,{allow:"POST"});
  // Stateless server: it never issues a session or an event stream, so a client must not resume one.
  if(req.headers.has("mcp-session-id")||req.headers.has("last-event-id"))return reply(400,-32600);
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")||"")||
     (req.headers.has("content-encoding")&&req.headers.get("content-encoding")!=="identity"))return reply(415,-32600);
  const len=req.headers.get("content-length");
  if(len!==null&&(!/^\d+$/.test(len)||Number(len)>BODY_LIMIT))return reply(413,-32600);
  if([...req.headers].reduce((a,[k,v])=>a+k.length+v.length,0)>8192)return reply(431,-32600);
  return null;
}
export function bodyGate(body){
  if(!body||typeof body!=="object"||Array.isArray(body)||body.jsonrpc!=="2.0"||typeof body.method!=="string")return reply(400,-32600);
  if(NOTIFICATION.test(body.method))return Object.hasOwn(body,"id")?reply(400,-32600):null;
  const id=body.id;
  if(!(Number.isSafeInteger(id)||(typeof id==="string"&&id.length>0&&id.length<=128)))return reply(400,-32600);
  if(!METHODS.has(body.method))return rpcError(id,-32601,"Method not found");
  if(body.method==="tools/call"&&!TOOLS.has(body.params?.name))return rpcError(id,-32602,"Unknown tool");
  return null;
}
export function makeLimiter({maxRequests=600,maxActive=8,now=Date.now}={}){
  let start=now(), count=0, active=0;
  return {
    take(){
      const t=now();
      if(t>=start+60000||t<start){start=t;count=0;}
      if(count>=maxRequests||active>=maxActive)return null;
      count++;active++;
      let released=false;
      return ()=>{if(!released){active--;released=true;}};
    }
  };
}
export class BodyLimitError extends Error{}
export function abortable(promise,signal){
  if(signal.aborted){void Promise.resolve(promise).catch(()=>{});return Promise.reject(new Error("deadline"));}
  return new Promise((resolve,reject)=>{
    const end=()=>reject(new Error("deadline"));
    signal.addEventListener("abort",end,{once:true});
    Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener("abort",end));
  });
}
export async function readBounded(body,max,signal){
  if(!body)return Buffer.alloc(0);
  const reader=body.getReader(),chunks=[];
  let size=0;
  try{
    for(;;){
      const {done,value}=await abortable(reader.read(),signal);
      if(done)break;
      size+=value.byteLength;
      if(size>max)throw new BodyLimitError("size");
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks,size);
  }catch(e){void reader.cancel().catch(()=>{});throw e;}
  finally{try{reader.releaseLock();}catch{}}
}
const unavailable=(status=503)=>new Response('{"error":"INDEX_UNAVAILABLE"}',{status,headers:{"content-type":"application/json"}});
// The only egress: fixed public Index routes on https://pc.zp.ua, a bounded number of calls per MCP request,
// no caller headers forwarded, no redirects. Failures become a 503 response (the shared helpers retry on throw).
// Usage classes in the Index demand counters: requests made for real MCP clients use the MCP user agent (counted as
// "our_mcp" with the version); our own checks (a client user agent starting with project-consulting-) stay "internal".
export const upstreamUserAgent=internal=>internal?"project-consulting-index-remote/"+REMOTE_VERSION:"project-consulting-mcp/"+REMOTE_VERSION+" (remote)";
export function makeUpstream(fetchImpl,parent,{calls:budget=UPSTREAM_CALLS,timeoutMs=UPSTREAM_TIMEOUT_MS,internal=false}={}){
  if(typeof fetchImpl!=="function")throw new TypeError("explicit upstream required");
  let calls=0;
  return async (url,options={})=>{
    try{
      if(++calls>budget||parent.aborted)return unavailable();
      const u=new URL(url), method=options.method||"GET";
      if(u.origin!=="https://pc.zp.ua"||u.username||u.password||u.search||u.hash||routeMethod(u.pathname)!==method||
         String(url)!=="https://pc.zp.ua"+u.pathname)return unavailable();
      if(method==="GET"&&options.body!==undefined)return unavailable();
      if(method==="POST"&&(typeof options.body!=="string"||Buffer.byteLength(options.body)>REQUEST_LIMIT))return unavailable();
      const signal=AbortSignal.any([parent,AbortSignal.timeout(timeoutMs)]);
      const res=await abortable(fetchImpl(u.href,{
        method,redirect:"error",signal,headers:{accept:"application/json","user-agent":upstreamUserAgent(internal),
          ...(method==="POST"?{"content-type":"application/json"}:{})},
        ...(method==="POST"?{body:options.body}:{})
      }),signal);
      if(res.status!==200){
        void res.body?.cancel().catch(()=>{});
        return unavailable([400,404,413,429,503].includes(res.status)?res.status:503);
      }
      if(!/^application\/json(?:\s*;|$)/i.test(res.headers.get("content-type")||"")){
        void res.body?.cancel().catch(()=>{});return unavailable();
      }
      const len=res.headers.get("content-length");
      if(len!==null&&(!/^\d+$/.test(len)||Number(len)>RESPONSE_LIMIT)){
        void res.body?.cancel().catch(()=>{});return unavailable();
      }
      const bytes=await readBounded(res.body,RESPONSE_LIMIT,signal);
      return new Response(bytes,{status:200,headers:{"content-type":"application/json"}});
    }catch{return unavailable();}
  };
}
// Process-level cache in front of the Index API. All traffic of this endpoint shares one rate bucket there, so repeated
// reads must not spend it twice. GET routes (capabilities, change feed files) live for 5 minutes, identical POST searches
// for 2 minutes; only complete 200 JSON answers are kept, and a copy is deleted when its time is over.
export function makeCachedFetch(fetchImpl,{getTtlMs=300000,postTtlMs=120000,max=256,now=Date.now}={}){
  if(typeof fetchImpl!=="function")throw new TypeError("explicit upstream required");
  const store=new Map();
  const answer=bytes=>new Response(bytes,{status:200,headers:{"content-type":"application/json"}});
  const cached=async(url,options={})=>{
    const method=options.method||"GET";
    if(method!=="GET"&&method!=="POST")return fetchImpl(url,options);
    const key=method+" "+url+(method==="POST"?" "+String(options.body??""):"");
    const t=now(),hit=store.get(key);
    if(hit&&hit.until>t)return answer(hit.bytes);
    if(hit)store.delete(key);
    const res=await fetchImpl(url,options);
    if(res.status!==200||!/^application\/json(?:\s*;|$)/i.test(res.headers.get("content-type")||""))return res;
    const signal=options.signal||new AbortController().signal;
    const bytes=await readBounded(res.body,RESPONSE_LIMIT,signal);
    if(store.size>=max)store.delete(store.keys().next().value);
    const ttl=method==="GET"?getTtlMs:postTtlMs,until=t+ttl;
    store.set(key,{bytes,until});
    setTimeout(()=>{if(store.get(key)?.until===until)store.delete(key);},ttl).unref();
    return answer(bytes);
  };
  return Object.assign(cached,{copies:()=>store.size});
}
