// Two small public documents next to the MCP endpoint, for clients that know only the host or the endpoint:
//  /mcp/server-card               who this server is and how to connect (MCP Server Cards, SEP-2127)
//  /.well-known/ai-catalog.json   the catalog of this host, which points at the card (Agent-Card/ai-catalog)
// Both are fixed at start, answered from memory and never reach the MCP server, the shared places or the Index API.
import {createHash} from "node:crypto";
import {IDENTITY} from "../src/server-identity.mjs";
import {ENDPOINT,HOST,PATH,REMOTE_VERSION} from "./guards.mjs";
export const CARD_PATH=PATH+"/server-card",CATALOG_PATH="/.well-known/ai-catalog.json";
export const CARD_TYPE="application/mcp-server-card+json",CATALOG_TYPE="application/ai-catalog+json";
// Only versions this endpoint serves in full: Streamable HTTP starts with 2025-03-26, and that version also asks for request
// batches, which the endpoint does not take. A test asks the endpoint in every version named here.
export const PROTOCOL_VERSIONS=Object.freeze(["2026-07-28","2025-11-25","2025-06-18"]);
export const SERVER_CARD=Object.freeze({
  $schema:"https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
  name:"io.github.ramirkoz/project-consulting",
  version:REMOTE_VERSION,
  title:IDENTITY.title,
  description:"Find an MCP server for a task, compare candidates, see live checks and setup. Free, read-only.",
  websiteUrl:IDENTITY.websiteUrl,
  repository:{url:"https://github.com/ramirkoz/project-consulting-mcp",source:"github"},
  icons:IDENTITY.icons,
  remotes:[{type:"streamable-http",url:ENDPOINT,supportedProtocolVersions:PROTOCOL_VERSIONS}]
});
export const HOST_CATALOG=Object.freeze({
  specVersion:"1.0",
  host:{displayName:"Project Consulting",documentationUrl:"https://pc.zp.ua/index/connect/"},
  entries:[{
    identifier:"urn:air:pc.zp.ua:index:mcp",
    type:CARD_TYPE,
    url:"https://"+HOST+CARD_PATH,
    displayName:"Project Consulting Index",
    version:REMOTE_VERSION,
    description:"Read-only search, comparison and declared installation metadata of public MCP servers. No sign-in. Listings are dated publisher metadata, not proof of safety or task success."
  }]
});
// Public metadata, so a page in a browser may read it as well.
const OPEN=Object.freeze({"access-control-allow-origin":"*","access-control-allow-methods":"GET",
  "access-control-allow-headers":"Content-Type, If-None-Match","access-control-expose-headers":"ETag","connection":"close"});
const document=(type,value)=>{
  const bytes=Buffer.from(JSON.stringify(value,null,2)+"\n");
  return Object.freeze({bytes,headers:Object.freeze({"content-type":type,"etag":'"'+createHash("sha256").update(bytes).digest("hex").slice(0,32)+'"',
    "cache-control":"public, max-age=3600","x-content-type-options":"nosniff",...OPEN})});
};
const DOCUMENTS=new Map([[CARD_PATH,document(CARD_TYPE,SERVER_CARD)],[CATALOG_PATH,document(CATALOG_TYPE,HOST_CATALOG)]]);
const same=(asked,etag)=>typeof asked==="string"&&asked.length<=1024&&asked.split(",").some(x=>x.trim()==="*"||x.trim().replace(/^W\//,"")===etag);
// Answers a question for one of the documents and returns true; every other request is left to the MCP endpoint.
export function answerDocument(req,res){
  const doc=DOCUMENTS.get(String(req.url).split("?",1)[0]);
  if(!doc||req.headers.host!==HOST)return false;
  req.resume();
  if(req.method==="OPTIONS"){res.writeHead(204,{...OPEN,"access-control-max-age":"86400"});res.end();return true;}
  if(req.method!=="GET"&&req.method!=="HEAD"){res.writeHead(405,{...OPEN,"allow":"GET, HEAD, OPTIONS","content-length":"0"});res.end();return true;}
  if(same(req.headers["if-none-match"],doc.headers.etag)){res.writeHead(304,doc.headers);res.end();return true;}
  res.writeHead(200,{...doc.headers,"content-length":String(doc.bytes.length)});
  res.end(req.method==="HEAD"?undefined:doc.bytes);
  return true;
}
