// Outer layer: every request holds one shared lease; every upstream call reserves egress on it. No listener.
import {AsyncLocalStorage} from "node:async_hooks";
import {createRemoteIndexHandler} from "./handler.mjs";
import {headerGate,reply} from "./guards.mjs";
const unavailable=()=>reply(503,-32603);
const refused=()=>reply(429,-32000,{"retry-after":"60"});
export function createOperationalHandler({gate,fetchImpl}={}){
  if(!gate||typeof gate.admit!=="function"||typeof gate.reserveEgress!=="function"||
     typeof gate.release!=="function"||typeof fetchImpl!=="function")throw new TypeError("explicit shared gate and upstream required");
  const context=new AsyncLocalStorage();
  const inner=createRemoteIndexHandler({fetchImpl:async(url,opts)=>{
    const lease=context.getStore();
    if(!lease||lease.closed||opts?.signal?.aborted)return unavailable();
    try{if(!gate.reserveEgress(lease.id))return refused();}
    catch{return unavailable();}
    const token={};lease.pending.add(token);
    // Any rejected/aborted request or incomplete response retains its lease.
    // The remote server may still be processing after client-side cancellation.
    const response=await fetchImpl(url,opts);
    if(!(response instanceof Response))throw new TypeError("invalid upstream response");
    // An answer with an error status ends the call as well: the tool explains it to the caller and the place is free again.
    // Only silence is uncertain: no answer at all, or a body that never completed.
    if(!response.body||response.status!==200){
      if(!opts?.signal?.aborted)lease.pending.delete(token);
      return response;
    }
    const reader=response.body.getReader();
    const body=new ReadableStream({
      async pull(controller){
        try{
          const item=await reader.read();
          if(item.done){
            if(!opts?.signal?.aborted)lease.pending.delete(token);
            reader.releaseLock();controller.close();
          }else controller.enqueue(item.value);
        }catch(e){controller.error(e);}
      },
      cancel(reason){void reader.cancel(reason).catch(()=>{});}
    });
    return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
  }});
  return async req=>{
    if(!(req instanceof Request))return reply(400,-32600);
    const rejected=headerGate(req);if(rejected)return rejected;
    let id;
    try{id=gate.admit();}catch{return unavailable();}
    if(!id)return refused();
    const lease={id,pending:new Set(),closed:false};
    let response;
    try{response=await context.run(lease,()=>inner(req));}
    catch{return unavailable();}
    finally{lease.closed=true;}
    // A 503, abort, unknown completion, or failed lease release is never
    // optimistically recycled. No asynchronous callback can dispatch after close.
    if(response.status===503||req.signal.aborted||lease.pending.size)return unavailable();
    try{if(!gate.release(id))return unavailable();}
    catch{return unavailable();}
    return response;
  };
}
