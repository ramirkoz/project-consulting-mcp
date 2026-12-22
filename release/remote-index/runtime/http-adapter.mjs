// Unbound candidate; never starts a listener or chooses live fetch/ingress.
import {AsyncLocalStorage} from "node:async_hooks";
import {createServer} from "node:http";
import {createOperationalHandler} from "../operational/handler.mjs";
import {inspectRaw,fromBoundedBytes} from "../operational/raw-gate.mjs";
import {reply,readBounded,RESPONSE_LIMIT} from "../guards.mjs";
const reject=(status)=>reply(status,status===503?-32603:-32600,status===429?{"retry-after":"60"}:{});
function readExact(req,length,signal,ms){
  return new Promise((resolve,reject)=>{
    let total=0,settled=false;const chunks=[];
    const finish=(error)=>{
      if(settled)return;settled=true;clearTimeout(timer);
      req.off("data",onData);req.off("end",onEnd);signal.removeEventListener("abort",onAbort);
      if(error){req.pause();reject(error);}else resolve(Buffer.concat(chunks,total));
    };
    const onAbort=()=>finish(499);
    const onData=chunk=>{
      if(!Buffer.isBuffer(chunk)||chunk.length>length-total)return finish(413);
      total+=chunk.length;chunks.push(chunk);
    };
    const onEnd=()=>finish(req.complete&&total===length?null:400);
    const timer=setTimeout(()=>finish(408),ms);
    if(signal.aborted)return finish(499);
    signal.addEventListener("abort",onAbort,{once:true});
    req.on("data",onData);req.once("end",onEnd);
    req.resume();
  });
}
function rawGate(req){
  if(req.httpVersion!=="1.1")return {error:reject(400)};
  const checked=inspectRaw(req);if(checked.error)return checked;
  for(let i=0;i<req.rawHeaders.length;i+=2){
    const k=req.rawHeaders[i].toLowerCase(),v=req.rawHeaders[i+1].toLowerCase();
    if((k==="connection"&&!/^(close|keep-alive)$/.test(v))||k==="proxy-connection"||k==="te")return {error:reject(400)};
  }
  return checked;
}
async function respond(res,response,signal,ms){
  if(signal.aborted||res.destroyed||res.headersSent)return false;
  const output=AbortSignal.any([signal,AbortSignal.timeout(ms)]);
  const bytes=await readBounded(response.body,RESPONSE_LIMIT,output);
  if(output.aborted)return false;
  const headers={"connection":"close","content-length":String(bytes.length),
    "cache-control":"no-store","x-content-type-options":"nosniff"};
  for(const k of ["content-type","allow","retry-after"])if(response.headers.has(k))headers[k]=response.headers.get(k);
  return new Promise(resolve=>{
    const end=ok=>{
      output.removeEventListener("abort",aborted);res.off("close",closed);res.off("error",closed);res.off("finish",finished);
      resolve(ok);
    };
    const aborted=()=>{res.destroy();end(false);};
    const closed=()=>end(res.writableFinished===true);
    const finished=()=>end(true);
    output.addEventListener("abort",aborted,{once:true});res.once("close",closed);res.once("error",closed);res.once("finish",finished);
    try{res.writeHead(response.status,headers);res.end(bytes);}catch{res.destroy();end(false);}
  });
}
// Pre-body admission consumes the SAME global lease used by SDK. It stays held
// until the response finishes; inner release only marks a safe SDK completion.
export function createHttpAdapter({gate,fetchImpl,bodyMs=3000,outputMs=3000}={}){
  if(!gate||typeof gate.admit!=="function"||typeof gate.release!=="function"||typeof gate.reserveEgress!=="function"||
     typeof fetchImpl!=="function"||!Number.isInteger(bodyMs)||bodyMs<1||bodyMs>3000||
     !Number.isInteger(outputMs)||outputMs<1||outputMs>3000)throw new TypeError("explicit bounded dependencies required");
  const context=new AsyncLocalStorage();
  const scoped={
    admit(){const s=context.getStore();if(!s||s.claimed||s.closed)return null;s.claimed=true;return s.id;},
    reserveEgress(id){const s=context.getStore();return !!s&&!s.closed&&s.claimed&&!s.safe&&id===s.id&&gate.reserveEgress(id);},
    release(id){const s=context.getStore();if(!s||s.closed||!s.claimed||s.safe||id!==s.id)return false;s.safe=true;return true;}
  };
  const operational=createOperationalHandler({gate:scoped,fetchImpl});
  return async(req,res)=>{
    req.pause();
    const abort=new AbortController(),signal=abort.signal;
    const stop=()=>abort.abort();
    const close=()=>{if(!res.writableFinished)stop();};
    req.on("aborted",stop);req.on("error",stop);res.on("error",stop);res.on("close",close);
    let state=null,finished=false,entered=false;
    const send=async r=>{finished=await respond(res,r,signal,outputMs);if(!finished&&!res.destroyed)res.destroy();};
    try{
      if(req.destroyed||res.destroyed||req.aborted)return;
      const checked=rawGate(req);
      if(checked.error){await send(checked.error);return;}
      let id;
      try{id=gate.admit();}catch{await send(reject(503));return;}
      if(!id){await send(reject(429));return;}
      state={id,claimed:false,safe:false,closed:false};
      let bytes;
      try{bytes=await readExact(req,checked.length,signal,bodyMs);}
      catch(status){if(!signal.aborted)await send(reject(status===408?408:status===413?413:400));return;}
      if(signal.aborted)return;
      const next=fromBoundedBytes(req,bytes,signal);
      if(next.error){await send(next.error);return;}
      entered=true;
      const response=await context.run(state,()=>operational(next.request));
      state.closed=true;
      if(!signal.aborted)await send(response);
    }catch{
      if(!signal.aborted&&!res.headersSent)try{await send(reject(503));}catch{res.destroy();}
      else if(!res.destroyed)res.destroy();
    }finally{
      if(state){
        state.closed=true;
        // Prior to SDK, no upstream has been dispatched; no lingering body read.
        // After SDK entry release only on confirmed safe completion + finished output.
        if(!entered||(state.safe&&finished&&!signal.aborted)){
          try{gate.release(state.id);}catch{/* preserve uncertain lease */}
        }
      }
      req.off("aborted",stop);req.off("error",stop);res.off("error",stop);res.off("close",close);
    }
  };
}
// A future operator may integrate this factory only after independent ingress GO.
// All tests use event/stream fixtures; neither this module nor tests call listen.
export function createUnboundCandidate(options){
  const adapter=createHttpAdapter(options);
  const server=createServer({maxHeaderSize:8192,headersTimeout:5000,requestTimeout:8000,
    keepAliveTimeout:1000,connectionsCheckingInterval:1000,insecureHTTPParser:false},(req,res)=>{
    void adapter(req,res).catch(()=>res.destroy());
  });
  server.maxHeadersCount=0; // do not silently truncate before raw duplicate/count rejection
  server.maxRequestsPerSocket=1;
  server.maxConnections=4; // per process only; edge/account-wide control still required
  server.on("checkContinue",(_req,res)=>{res.writeHead(417,{"connection":"close","content-length":"0"});res.end();});
  server.on("checkExpectation",(_req,res)=>{res.writeHead(417,{"connection":"close","content-length":"0"});res.end();});
  server.on("upgrade",(_req,socket)=>socket.destroy());
  server.on("connect",(_req,socket)=>socket.destroy());
  server.on("clientError",(_err,socket)=>socket.destroy());
  return server;
}
