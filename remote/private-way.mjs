// The way from this endpoint to the Index API inside one hosting account. The API opens a Unix socket in a private
// directory, and the questions go there instead of to https://pc.zp.ua. Through the public address each question keeps
// two workers of the hosting's web server busy, the caller's and our own: twenty questions at once used up the spare
// workers, and the whole site waited for seconds.
// The public address stays for all the rest: static files, any failure of the private way, an API that is not running
// (only a public request starts it) and one question a minute, because the hosting stops programs it sees no requests for.
import {request} from "node:http";
import {RESPONSE_LIMIT} from "./guards.mjs";
export const PUBLIC_EVERY_MS=60000;
// Gives the complete answer; anything less is an error, so the caller can still ask the public address.
function ask(socketPath,url,{method="GET",headers={},body,signal}){
  return new Promise((resolve,reject)=>{
    const req=request({socketPath,path:url.pathname,method,signal,agent:false,
      headers:{host:url.host,...headers,...(body===undefined?{}:{"content-length":Buffer.byteLength(body)})}},res=>{
      const chunks=[];
      let size=0;
      const answer=()=>resolve({status:res.statusCode,type:res.headers["content-type"]||"",bytes:Buffer.concat(chunks)});
      res.on("error",reject);
      // One byte over the limit is enough: the guard in front of this function refuses the answer.
      res.on("data",chunk=>{chunks.push(chunk);size+=chunk.length;if(size>RESPONSE_LIMIT){answer();res.destroy();}});
      res.on("end",()=>{if(res.complete)answer();else reject(new Error("incomplete answer"));});
    });
    req.on("error",reject);
    req.end(body);
  });
}
export function createIndexFetch({socketPath,publicFetch=globalThis.fetch,publicEveryMs=PUBLIC_EVERY_MS,now=Date.now}={}){
  if(typeof socketPath!=="string"||!socketPath||typeof publicFetch!=="function")throw new TypeError("explicit socket path and public way required");
  let nextPublic=-Infinity;
  return async(url,options={})=>{
    const u=new URL(url);
    if(u.origin!=="https://pc.zp.ua"||!u.pathname.startsWith("/index-agent/"))return publicFetch(url,options);
    const t=now();
    if(t>=nextPublic){nextPublic=t+publicEveryMs;return publicFetch(url,options);}
    try{
      const {status,type,bytes}=await ask(socketPath,u,options);
      return new Response(bytes.length?bytes:null,{status,headers:{"content-type":type}});
    }catch(e){
      if(options.signal?.aborted)throw e;
      return publicFetch(url,options);
    }
  };
}
