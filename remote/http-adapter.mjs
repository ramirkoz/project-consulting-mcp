// Node HTTP adapter behind Passenger. createRemoteHttpServer builds the server; app.mjs is the only caller of listen().
import {AsyncLocalStorage} from "node:async_hooks";
import {createServer} from "node:http";
import {createOperationalHandler} from "./operational.mjs";
import {inspectRaw,fromBoundedBytes} from "./raw-gate.mjs";
import {reply,readBounded,RESPONSE_LIMIT} from "./guards.mjs";
import {answerDocument} from "./documents.mjs";
const reject=(status,retryAfter=60)=>reply(status,status===503?-32603:-32600,status===429?{"retry-after":String(retryAfter)}:status===405?{allow:"POST"}:{});
export const MAX_WAITING=12, MAX_WAIT_MS=6000;
// A short line in front of the shared places. Agents call several tools at once and a call holds its place for well under
// a second, so a request that finds all places taken waits its turn instead of being refused. Refused at once: when the
// requests of the minute are used up (waiting cannot help) and when the line itself is full.
export function makeLine(gate,{maxWaiting=MAX_WAITING,maxWaitMs=MAX_WAIT_MS,pollMs=150}={}){
  const line=[];let timer=null,broken=false;
  const settle=(w,value)=>{
    const i=line.indexOf(w);if(i<0)return;
    line.splice(i,1);clearTimeout(w.timer);w.signal.removeEventListener("abort",w.abort);w.resolve(value);
  };
  const all=value=>{for(const w of [...line])settle(w,value);};
  function serve(){
    clearTimeout(timer);timer=null;
    try{
      broken=false;
      while(line.length){
        const id=gate.admit();
        if(id===null)return all({status:429,retryAfter:60});
        if(!id)break;
        settle(line[0],{id});
      }
    }catch{broken=true;}
    // Places can also be freed by another worker process or by an expired lease, and a busy gate file is free again in
    // milliseconds: look again shortly.
    if(line.length)timer=setTimeout(serve,pollMs);
  }
  return {
    async enter(signal){
      if(!line.length){
        let id;
        try{id=gate.admit();}catch{return {status:503};}
        if(id)return {id};
        if(id===null)return {status:429,retryAfter:60};
      }
      if(line.length>=maxWaiting)return {status:429,retryAfter:2};
      return new Promise(resolve=>{
        const w={resolve,signal};
        w.abort=()=>settle(w,{status:499});w.timer=setTimeout(()=>settle(w,broken?{status:503}:{status:429,retryAfter:2}),maxWaitMs);
        line.push(w);
        if(signal.aborted)return w.abort();
        signal.addEventListener("abort",w.abort,{once:true});
        if(!timer)timer=setTimeout(serve,pollMs);
      });
    },
    leave(id){try{gate.release(id);}catch{/* the lease expires by itself */}if(line.length)serve();},
    waiting:()=>line.length
  };
}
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
  if(req.httpVersion!=="1.1"&&req.httpVersion!=="1.0")return {error:reject(400)};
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
// After an aborted or unanswered call the Index may still be at work: its place is given back settleMs later.
export function createHttpAdapter({gate,fetchImpl,bodyMs=3000,outputMs=3000,settleMs=3000,line=gate&&makeLine(gate)}={}){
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
      const place=await line.enter(signal);
      if(!place.id){if(place.status!==499)await send(reject(place.status,place.retryAfter));return;}
      state={id:place.id,claimed:false,safe:false,closed:false};
      if(signal.aborted)return;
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
        // After SDK entry the place is free at once only on confirmed safe completion + finished output.
        const {id}=state;
        if(!entered||(state.safe&&finished&&!signal.aborted))line.leave(id);
        else setTimeout(()=>line.leave(id),settleMs).unref();
      }
      req.off("aborted",stop);req.off("error",stop);res.off("error",stop);res.off("close",close);
    }
  };
}
// Tests use event/stream fixtures and never call listen.
export function createRemoteHttpServer(options){
  const adapter=createHttpAdapter(options);
  const server=createServer({maxHeaderSize:8192,headersTimeout:5000,requestTimeout:MAX_WAIT_MS+8000,
    keepAliveTimeout:1000,connectionsCheckingInterval:1000,insecureHTTPParser:false},(req,res)=>{
    if(answerDocument(req,res))return;
    void adapter(req,res).catch(()=>res.destroy());
  });
  server.maxHeadersCount=0; // do not silently truncate before raw duplicate/count rejection
  server.maxRequestsPerSocket=1;
  server.maxConnections=32; // per process: 8 at work, 12 waiting and room to refuse the rest politely
  server.on("checkContinue",(_req,res)=>{res.writeHead(417,{"connection":"close","content-length":"0"});res.end();});
  server.on("checkExpectation",(_req,res)=>{res.writeHead(417,{"connection":"close","content-length":"0"});res.end();});
  server.on("upgrade",(_req,socket)=>socket.destroy());
  server.on("connect",(_req,socket)=>socket.destroy());
  server.on("clientError",(_err,socket)=>socket.destroy());
  return server;
}
