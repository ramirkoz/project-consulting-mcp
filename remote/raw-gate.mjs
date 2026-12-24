// Pre-normalization HTTP ingress checks on the raw request Passenger hands to Node. Never trust forwarded host/URL.
import {ENDPOINT,HOST,PATH,BODY_LIMIT,headerGate,reply} from "./guards.mjs";
// A repeated copy of a header this server reads is ambiguous framing; other repeats (proxy chains) are ignored.
const CRITICAL=new Set(["host","content-length","content-type","content-encoding","transfer-encoding","expect","upgrade","trailer",
  "mcp-session-id","last-event-id","mcp-protocol-version","mcp-method","mcp-name"]);
export function inspectRaw({method,url,rawHeaders}={}){
  if(url!==PATH)return {error:reply(404,-32600)};
  if(method!=="POST")return {error:reply(405,-32600,{allow:"POST"})};
  if(!Array.isArray(rawHeaders)||rawHeaders.length%2||rawHeaders.length>160)return {error:reply(400,-32600)};
  let bytes=0;const values=new Map();
  for(let i=0;i<rawHeaders.length;i+=2){
    const k=rawHeaders[i],v=rawHeaders[i+1];
    if(typeof k!=="string"||typeof v!=="string"||!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(k)||/[\x00-\x1f\x7f]/.test(v))return {error:reply(400,-32600)};
    bytes+=Buffer.byteLength(k)+Buffer.byteLength(v)+4;
    const name=k.toLowerCase();
    if(values.has(name)){if(CRITICAL.has(name))return {error:reply(400,-32600)};continue;}
    values.set(name,v);
  }
  if(bytes>8192)return {error:reply(431,-32600)};
  if(values.get("host")!==HOST)return {error:reply(404,-32600)};
  for(const name of ["transfer-encoding","expect","upgrade","trailer","mcp-session-id","last-event-id"]){
    if(values.has(name))return {error:reply(400,-32600)};
  }
  const len=values.get("content-length");
  if(typeof len!=="string"||!/^(0|[1-9][0-9]{0,4})$/.test(len))return {error:reply(len===undefined?411:400,-32600)};
  if(Number(len)>BODY_LIMIT)return {error:reply(413,-32600)};
  if(values.has("content-encoding")&&values.get("content-encoding")!=="identity")return {error:reply(415,-32600)};
  const headers=new Headers();
  for(const k of ["host","content-type","content-length","accept","user-agent","mcp-protocol-version","mcp-method","mcp-name"]){
    if(values.has(k))headers.set(k,values.get(k));
  }
  const error=headerGate(new Request(ENDPOINT,{method:"POST",headers}));
  if(error)return {error};
  return Object.freeze({length:Number(len),headers:Object.freeze([...headers].map(a=>Object.freeze(a)))});
}
export function fromBoundedBytes(raw,bytes,signal){
  const checked=inspectRaw(raw);if(checked.error)return checked;
  if(!(bytes instanceof Uint8Array)||bytes.byteLength!==checked.length||signal?.aborted)return {error:reply(400,-32600)};
  return {request:new Request(ENDPOINT,{method:"POST",headers:checked.headers,body:bytes,signal})};
}
