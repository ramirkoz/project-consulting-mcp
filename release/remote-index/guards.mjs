// Candidate-only public read-only transport boundaries. No listener or logging.
export const ENDPOINT="https://pc.zp.ua/index-agent/v1/mcp";
export const BODY_LIMIT=4096, RESPONSE_LIMIT=512*1024;
const methods=new Set(["server/discover","initialize","notifications/initialized","notifications/cancelled","ping","tools/list","tools/call"]);
const tools=new Set(["index_full_text_search","index_search_mcp_servers","index_shortlist_mcp_servers","index_compare_mcp_servers","index_installation_metadata","index_capabilities","coster_export_guide","project_consulting_discover"]);
const routes=new Map([
  ["/api/v1/index/capabilities","GET"],["/api/v1/index/agent-purpose-search","POST"],
  ["/index-agent/v1/capabilities","GET"],["/index-agent/v1/agent-fts-search","POST"],
  ["/index-agent/v1/agent-structured-shortlist","POST"],["/index-agent/v1/agent-exact-compare","POST"],
  ["/index-agent/v1/agent-installation-metadata","POST"]
]);
export function reply(status,code,extra={}){
  return new Response(JSON.stringify({jsonrpc:"2.0",id:null,error:{code,message:status===429?"Rate limit reached":status===503?"Service unavailable":"Request rejected"}}),{
    status,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff",...extra}
  });
}
export function headerGate(req){
  if(req.url!==ENDPOINT || (req.headers.has("host")&&req.headers.get("host")!=="pc.zp.ua"))return reply(404,-32600);
  // Agent/server-side clients only; deliberately no browser Origin or CORS support.
  if(req.headers.has("origin")||req.headers.has("authorization")||req.headers.has("cookie"))return reply(403,-32600);
  if(req.method!=="POST")return reply(405,-32600,{allow:"POST"});
  if(req.headers.has("mcp-session-id")||req.headers.has("last-event-id"))return reply(400,-32600);
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")||"")||
     (req.headers.has("content-encoding")&&req.headers.get("content-encoding")!=="identity"))return reply(415,-32600);
  const len=req.headers.get("content-length");
  if(len!==null&&(!/^\d+$/.test(len)||Number(len)>BODY_LIMIT))return reply(413,-32600);
  if([...req.headers].reduce((a,[k,v])=>a+k.length+v.length,0)>8192)return reply(431,-32600);
  return null;
}
export function bodyGate(body){
  if(!body||typeof body!=="object"||Array.isArray(body)||body.jsonrpc!=="2.0"||
     !methods.has(body.method))return reply(400,-32600);
  const notify=body.method.startsWith("notifications/");
  const id=body.id;
  if(notify?Object.hasOwn(body,"id"):!(Number.isSafeInteger(id)||(typeof id==="string"&&id.length<=128)))return reply(400,-32600);
  if(body.method==="tools/call"&&!tools.has(body.params?.name))return reply(400,-32602);
  return null;
}
export function makeLimiter({maxRequests=30,maxActive=2,now=Date.now}={}){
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
const unavailable=()=>new Response('{"error":"INDEX_UNAVAILABLE"}',{status:503,headers:{"content-type":"application/json"}});
export function makeUpstream(fetchImpl,parent){
  if(typeof fetchImpl!=="function")throw new TypeError("explicit upstream required");
  let calls=0;
  return async (url,options={})=>{
    // Return a 503 instead of throwing: existing stdio helper retries on exceptions.
    try{
      if(++calls>2||parent.aborted)return unavailable();
      const u=new URL(url), method=options.method||"GET";
      if(u.origin!=="https://pc.zp.ua"||u.username||u.password||u.search||u.hash||routes.get(u.pathname)!==method||
         String(url)!=="https://pc.zp.ua"+u.pathname)return unavailable();
      if(method==="GET"&&options.body!==undefined)return unavailable();
      if(method==="POST"&&(typeof options.body!=="string"||Buffer.byteLength(options.body)>640))return unavailable();
      const signal=AbortSignal.any([parent,AbortSignal.timeout(5000)]);
      const res=await abortable(fetchImpl(u.href,{
        method,redirect:"error",signal,headers:{accept:"application/json","user-agent":"project-consulting-index-remote-candidate",
          ...(method==="POST"?{"content-type":"application/json"}:{})},
        ...(method==="POST"?{body:options.body}:{})
      }),signal);
      if(res.status!==200){
        void res.body?.cancel().catch(()=>{});
        const status=[400,413,429,503].includes(res.status)?res.status:503;
        return new Response('{"error":"INDEX_UNAVAILABLE"}',{status,headers:{"content-type":"application/json"}});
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
