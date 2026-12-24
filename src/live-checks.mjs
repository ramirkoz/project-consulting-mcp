// Index live checks (Index API P38): the Index's own dated observation of a public remote MCP endpoint
// answering initialize and tools/list. Strict contracts: an observation is never an uptime, security or
// task-success guarantee, and the check never calls tools or sends credentials.
import * as z from 'zod/v4';

export const LIVE_CHECKS_VERSION='pcdf-p38-live-checks-v1';
export const LIVE_CHECKS_METHOD='https://pc.zp.ua/index/live-checks/';
export const LIVE_OUTCOMES=Object.freeze(['tools_listed','initialize_ok_no_tools','initialize_ok_tools_failed','initialize_error',
 'auth_required','access_denied','not_found','method_not_allowed','rate_limited','server_error','http_error',
 'redirect_not_followed','invalid_response','response_too_large','timeout','dns_unresolved','address_not_public',
 'tls_error','connection_failed']);
const time=z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/);
const outcome=z.enum(LIVE_OUTCOMES);
const toolCount=z.number().int().min(0).max(100000).nullable();
const meta={version:z.literal(LIVE_CHECKS_VERSION),method:z.literal(LIVE_CHECKS_METHOD),
 proof:z.literal('own_dated_mcp_handshake_observation'),toolsCalled:z.literal(false),credentialsSent:z.literal(false),
 uptimeVerified:z.literal(false),securityVerified:z.literal(false),taskSuccessVerified:z.literal(false)};

export const liveCheckItemSchema=z.strictObject({
 url:z.string().max(360).regex(/^https:\/\/[^\s{}\\]+$/),checkedAt:time,outcome,respondedToInitialize:z.boolean(),
 httpStatus:z.number().int().min(100).max(599).nullable(),protocolVersion:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
 serverName:z.string().regex(/^[A-Za-z0-9@][A-Za-z0-9 @._/:+()-]{0,79}$/).nullable(),
 serverVersion:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._+-]{0,39}$/).nullable(),
 toolCount,toolNames:z.array(z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.:/-]{0,63}$/)).max(128),toolNamesTruncated:z.boolean()
});
export const installationLiveChecksSchema=z.strictObject({...meta,
 status:z.enum(['observed','not_observed','unavailable']),generatedAt:time.nullable(),items:z.array(liveCheckItemSchema).max(16)
}).refine(x=>x.status==='observed'?x.items.length>0:x.items.length===0);
export const searchLiveChecksSchema=z.strictObject({...meta,status:z.enum(['available','unavailable']),generatedAt:time.nullable()});
export const liveCheckCompactSchema=z.strictObject({checkedAt:time,outcome,respondedToInitialize:z.boolean(),toolCount,
 endpointsObserved:z.number().int().min(1).max(16)});
export const liveChecksCapabilitySchema=z.object({version:z.literal(LIVE_CHECKS_VERSION),requestFlag:z.literal('liveChecks'),enabled:z.boolean()});

const PHRASE=Object.freeze({
 tools_listed:'answered MCP initialize and listed tools',initialize_ok_no_tools:'answered MCP initialize without declaring tools',
 initialize_ok_tools_failed:'answered MCP initialize, but tools/list failed',initialize_error:'returned an error to initialize',
 auth_required:'requires authorization',access_denied:'denied access',not_found:'was not found (HTTP 404/410)',
 method_not_allowed:'did not accept POST',rate_limited:'rate-limited the check',server_error:'returned a server error',
 http_error:'returned an HTTP error',redirect_not_followed:'redirected elsewhere',invalid_response:'did not answer as an MCP server',
 response_too_large:'sent an oversized response',timeout:'timed out',dns_unresolved:'has a host name that did not resolve',
 address_not_public:'resolved to a non-public address',tls_error:'failed TLS verification',connection_failed:'refused or dropped the connection'});
const best=items=>[...items].sort((a,b)=>Number(b.respondedToInitialize)-Number(a.respondedToInitialize)||
 (a.checkedAt<b.checkedAt?1:a.checkedAt>b.checkedAt?-1:0))[0];
const CAVEAT=' Our own dated observation, not an uptime, security or task-success guarantee.';
// One observation as plain text for documents: outcome, tool count and up to 12 sanitized tool names.
export function liveItemText(o){
 const names=o.outcome==='tools_listed'&&o.toolNames.length?': '+o.toolNames.slice(0,12).join(', ')+(o.toolNames.length>12||o.toolNamesTruncated?', …':''):'';
 return PHRASE[o.outcome]+(o.outcome==='tools_listed'&&o.toolCount!==null?' ('+o.toolCount+')':'')+names;
}

export function installationLiveText(lc){
 if(lc===undefined||lc===null)return '';
 if(lc.status==='unavailable')return ' Live checks are unavailable right now.';
 if(lc.status==='not_observed')return ' No live check of a public remote endpoint for this server yet.';
 const b=best(lc.items);
 return ' Live check '+b.checkedAt.slice(0,10)+': the endpoint '+PHRASE[b.outcome]+
  (b.outcome==='tools_listed'&&b.toolCount!==null?' ('+b.toolCount+')':'')+
  (lc.items.length>1?'; '+lc.items.length+' endpoints observed':'')+'.'+CAVEAT;
}
export function searchLiveText(p){
 if(!p.liveChecks)return '';
 if(p.liveChecks.status!=='available')return ' Live checks are unavailable right now.';
 const seen=p.items.filter(i=>i.liveCheck),ok=seen.filter(i=>i.liveCheck.respondedToInitialize);
 return ' Live checks: '+seen.length+' of '+p.items.length+' results observed, '+ok.length+' answered MCP initialize.'+CAVEAT;
}
