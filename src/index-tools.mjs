// Read-only Index API helpers. No credentials, tracking, dynamic hosts, or raw billing files.
import * as z from 'zod/v4';
import {indexSearchOutputSchema,indexCapabilitiesOutputSchema,indexStructuredShortlistOutputSchema,indexExactCompareOutputSchema,indexInstallationOutputSchema} from './output-schemas.mjs';
import {USER_AGENT} from './version.mjs';
import {listingLine,numbered,facts,line,shownText,waysText,UNTRUSTED} from './result-text.mjs';
import {TEMPLATE_CLIENTS,installationLines,onlyClient,templateLines} from './installation-text.mjs';
import {comparisonLines} from './comparison-text.mjs';
import {capabilitiesProjection,capabilitiesText} from './capabilities.mjs';
import {SERVER_PAGES,PAGES_LINE,serverPage} from './server-pages.mjs';
const ORIGIN='https://pc.zp.ua';
const TIMEOUT_MS=15000;
const EXACT_COMPARE_NAME=/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/;

// All users share the limits; they renew by themselves, so a loop of retries only prolongs the wait.
export const RATE_LIMIT_TEXT='The request limit shared by all users of the Index is used up. It renews within ten minutes; repeated retries do not help.';
const INVALID={
  400:'INVALID_SEARCH_TERM',
  413:'SEARCH_TOO_LARGE',
  429:'RATE_LIMITED',
  503:'INDEX_UNAVAILABLE'
};
function error(code,message){
  return {isError:true,structuredContent:{error:code,message},
    content:[{type:'text',text:code+': '+message}]};
}
export function validateSearch({query,limit=12,offset=0}={}){
  if(typeof query!=='string'||query.length<2||query.length>56||
     !/^[\p{L}\p{N}_./ -]{2,56}$/u.test(query)||query.trim()!==query)
     return 'Search query must be 2–56 characters: letters, numbers, spaces, underscores, periods, slashes, or dashes.';
  if(!Number.isInteger(limit)||limit<1||limit>24)
     return 'Limit must be between 1 and 24.';
  if(!Number.isInteger(offset)||offset<0||offset>70000)
     return 'Offset must be between 0 and 70000.';
  return null;
}
async function request(path,{method='GET',body,fetchImpl=fetch,timeoutMs=TIMEOUT_MS,errorCodes={}}={}){
  let response;
  for(let attempt=0;attempt<2;attempt++){
    try{
      response=await fetchImpl(ORIGIN+path,{
        method,redirect:'error',
        headers:{
          'Accept':'application/json',
          'User-Agent':USER_AGENT,
          ...(body?{'Content-Type':'application/json'}:{})
        },
        ...(body?{body:JSON.stringify(body)}:{}),
        signal:AbortSignal.timeout(timeoutMs)
      });
      break;
    }catch(err){
      if(attempt===1)
        return error('INDEX_UNAVAILABLE','Index could not be reached. No billing files were sent.');
    }
  }
  if(!response?.ok){
    const code=errorCodes[response?.status]||INVALID[response?.status]||'INDEX_UNAVAILABLE';
    return error(code,response?.status===429?RATE_LIMIT_TEXT:
      response?.status===400?'Check the search term and retry.':
      response?.status===413?'Search request is too large.':
      code==='STRUCTURED_SHORTLIST_UNAVAILABLE'?
      'Structured Index shortlist is not enabled on this server. The published MCP 0.1.1 search remains available.':
      'The Index API is unavailable.');
  }
  let data;
  try{data=await response.json()}catch{
    return error('INVALID_INDEX_RESPONSE','Index returned non-JSON data.');
  }
  if(!data||typeof data!=='object'||Array.isArray(data))
    return error('INVALID_INDEX_RESPONSE','Index returned an unexpected result shape.');
  return data;
}
// Since Index API P45 both older searches read the nightly catalog; without it they read the dated one, and the text says which.
const isNightly=p=>p.searchScope==='whole_nightly_catalog'&&/^\d{4}-\d{2}-\d{2}$/.test(p.sourceDate);
const withPages=p=>isNightly(p)?{...p,serverPages:SERVER_PAGES}:p,pagesLine=(p,count)=>isNightly(p)&&count?'\n'+PAGES_LINE:'';
function matchesText(p,offset,count){
 const nightly=isNightly(p),all=p.wholeCatalog?.totalMatches;
 return shownText({totalMatches:nightly&&Number.isSafeInteger(all)?all:p.totalMatches,offset,count,nextOffset:p.nextOffset},
  nightly?' in the nightly catalog of '+p.sourceDate:' in the dated catalog (census of 2026-09-13 and registry updates)');
}
export async function searchIndex(args={},options={}){
  const failure=validateSearch(args);
  if(failure)return error('INVALID_SEARCH_TERM',failure);
  const {query,limit=12,offset=0}=args;
  const payload=await request('/index-agent/v1/agent-purpose-search',{
    method:'POST',body:{search:query,offset,limit},...options
  });
  if(payload.isError)return payload;
  // The Index endpoint defines a metadata-only envelope. A superficially
  // successful HTTP response is not proof that the expected contract is present.
  if(payload.ok!==true||payload.proof!=='metadata_only'||
     payload.taskSuccessVerified!==false||!Array.isArray(payload.items)||
     !Number.isSafeInteger(payload.totalMatches)||payload.items.length>24||
     !indexSearchOutputSchema.safeParse(payload).success)
    return error('INVALID_INDEX_RESPONSE','Index response did not match the public metadata-only contract.');
  const items=payload.items.slice(0,limit);
  return {structuredContent:withPages(payload),content:[{type:'text',text:
    (items.length?matchesText(payload,offset,items.length)+' '+UNTRUSTED+'\n'+
      numbered(items,x=>{const ways=waysText(x);return listingLine(x,180)+(ways?' ['+ways+']':'');}):'No matching catalog entries.')+pagesLine(payload,items.length)+
    '\nMetadata only. Listings do not prove uptime, safety, or successful use. Check official records before installing.'}]};
}
export async function indexCapabilities(options={}){
  const payload=await request('/index-agent/v1/capabilities',options);
  if(payload.isError)return payload;
  const checked=indexCapabilitiesOutputSchema.safeParse(capabilitiesProjection(payload));
  if(!checked.success)return error('INVALID_INDEX_RESPONSE','Capabilities response did not match the Index API contract.');
  return {structuredContent:checked.data,content:[{type:'text',text:capabilitiesText(checked.data)}]};
}


// P1.5f is an unpublished 0.1.3 candidate. Existing shortlist is retained;
// the new exact comparison API was owner-accepted on 2026-11-24.
const sources=new Set(['RONINFORGE_STATE_OF_MCP','MCP_OFFICIAL_REGISTRY','GITHUB_PUBLIC_REPOSITORY']);
const statuses=new Set(['active','deprecated','candidate','unknown']);
const topKeys=new Set(['query','limit','offset','filters']);
const facetKeys=new Set([
  'sourceCodes','statuses','requireRepositoryUrl','requireEndpointUrl','excludeDeprecated'
]);
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const enumList=(value,allow,max)=>Array.isArray(value)&&value.length<=max&&
  new Set(value).size===value.length&&value.every(s=>typeof s==='string'&&allow.has(s));

export function validateStructuredShortlist(args={}){
  if(!isRecord(args)||Object.keys(args).some(k=>!topKeys.has(k)))
    return 'Unexpected structured shortlist input field.';
  const basic=validateSearch(args);
  if(basic)return basic;
  const filters=args.filters??{};
  if(!isRecord(filters)||Object.keys(filters).some(k=>!facetKeys.has(k))||
     (filters.sourceCodes!==undefined&&!enumList(filters.sourceCodes,sources,3))||
     (filters.statuses!==undefined&&!enumList(filters.statuses,statuses,4))||
     (filters.requireRepositoryUrl!==undefined&&typeof filters.requireRepositoryUrl!=='boolean')||
     (filters.requireEndpointUrl!==undefined&&typeof filters.requireEndpointUrl!=='boolean')||
     (filters.excludeDeprecated!==undefined&&typeof filters.excludeDeprecated!=='boolean'))
    return 'Invalid metadata filter; only documented source, status, and HTTPS URL requirements are allowed.';
  if(filters.excludeDeprecated!==false&&filters.statuses?.includes('deprecated'))
    return 'Cannot select deprecated items while excludeDeprecated is enabled.';
  return null;
}

export async function structuredIndexShortlist(args={},options={}){
  const invalid=validateStructuredShortlist(args);
  if(invalid)return error('INVALID_SHORTLIST_INPUT',invalid);
  const {query,limit=12,offset=0,filters={}}=args;
  const applied={
    sourceCodes:filters.sourceCodes??[],
    statuses:filters.statuses??[],
    requireRepositoryUrl:filters.requireRepositoryUrl??false,
    requireEndpointUrl:filters.requireEndpointUrl??false,
    excludeDeprecated:filters.excludeDeprecated??true
  };
  const payload=await request('/index-agent/v1/agent-structured-shortlist',{
    method:'POST',body:{search:query,limit,offset,filters:applied},
    errorCodes:{503:'STRUCTURED_SHORTLIST_UNAVAILABLE'},...options
  });
  if(payload.isError)return payload;
  if(!indexStructuredShortlistOutputSchema.safeParse(payload).success||
     payload.limit!==limit||payload.offset!==offset||
     payload.items.length>limit||
     payload.totalMatches>payload.eligibleCatalogRows||
     Object.keys(applied).some(key=>JSON.stringify(payload.filtersApplied[key])!==JSON.stringify(applied[key])))
    return error('INVALID_INDEX_RESPONSE','The Index did not return a valid filtered publisher-metadata contract.');
  const summary=numbered(payload.items,x=>listingLine(x,160)+' ['+facts([x.status==='unknown'?'unknown publisher status':x.status+' publisher status',x.verification,
    waysText(x),x.repositoryUrl?'repository '+x.repositoryUrl:null,x.endpointUrl?'endpoint '+x.endpointUrl:null])+']');
  return {
    structuredContent:withPages(payload),
    content:[{type:'text',text:
      (summary?matchesText(payload,offset,payload.items.length)+' '+UNTRUSTED+'\n'+summary:'No publisher metadata matches the requested filters.')+pagesLine(payload,payload.items.length)+
      '\nMetadata only. Registry listing and HTTPS URLs do not verify tool safety, uptime, actual execution, or agent task success.'}]
  };
}


// P1.5f: a fifth read-only MCP tool over the already-live Index Agent route.
// Strictly exact-name comparison; no fuzzy discovery, credential use or tool execution.
export function validateExactCompare(args={}){
 if(!isRecord(args)||Object.keys(args).length!==1||
    !Object.hasOwn(args,'names')||!Array.isArray(args.names)||
    args.names.length<2||args.names.length>4||
    !args.names.every(name=>typeof name==='string'&&EXACT_COMPARE_NAME.test(name))||
    new Set(args.names).size!==args.names.length)
  return 'Provide exactly 2–4 unique MCP server names with supported characters; no additional fields.';
 if(Buffer.byteLength(JSON.stringify({names:args.names}),'utf8')>640)
  return 'Comparison request exceeds the 640-byte limit.';
 return null;
}
export async function compareIndexServers(args={},options={}){
 const invalid=validateExactCompare(args);
 if(invalid)return error('INVALID_AGENT_COMPARE_REQUEST',invalid);
 const names=[...args.names];
 const call=extra=>request('/index-agent/v1/agent-exact-compare',{
  method:'POST',body:{names,...extra},errorCodes:{
   400:'INVALID_AGENT_COMPARE_REQUEST',
   413:'COMPARE_TOO_LARGE',
   429:'RATE_LIMITED',
   503:'AGENT_COMPARE_UNAVAILABLE'
  },...options
 });
 let payload=await call({details:true});
 // An Index deployment without the details rejects the unknown flag: retry once without it.
 if(payload.isError&&payload.structuredContent?.error==='INVALID_AGENT_COMPARE_REQUEST')payload=await call({});
 if(payload.isError)return payload;
 if(!indexExactCompareOutputSchema.safeParse(payload).success||
    payload.requested!==names.length||payload.items.length!==names.length||
    payload.found!==payload.items.filter(item=>item.found).length||
    payload.items.some((item,i)=>item.name!==names[i]))
  return error('INVALID_INDEX_RESPONSE',
    'Index exact comparison did not match its bounded publisher-metadata-only contract.');
 // Details come from the nightly snapshot, and every server in it has a page; an entry of the dated census alone has none.
 payload={...payload,items:payload.items.map(x=>{const page=x.details?serverPage(x.name):null;return page?{...x,page}:x;})};
 const summary=UNTRUSTED+'\n'+numbered(payload.items,x=>x.found?[listingLine(x,300),...comparisonLines(x)].join('\n   '):
  x.name+': not in the Index. index_full_text_search finds the exact name of a listed server.');
 return {
  structuredContent:payload,
  content:[{type:'text',text:summary+
   (typeof payload.registrySnapshot?.newestRetrievedAt==='string'?'\nRegistry snapshot of '+payload.registrySnapshot.newestRetrievedAt.slice(0,10)+'.':'')+
   '\nPublisher and dated historical metadata only. This does not verify MCP tool execution, installation, security, task success, or current uptime.'}]
 };
}

// One input contract for the stdio package and the remote endpoint.
export const installationInputSchema=z.strictObject({name:z.string().regex(EXACT_COMPARE_NAME).describe('Exact MCP server name, such as io.github.owner/server.'),
 client:z.enum(TEMPLATE_CLIENTS).optional().describe('Return the configuration for this one client, also as text. Smaller than templates: true.'),
 templates:z.boolean().optional().describe('Return configuration templates for every supported client (default false).'),
 liveChecks:z.boolean().optional().describe('Include the Index\u2019s own dated live checks of the server\u2019s public remote endpoints (default true; false to omit).'),
 qualitySignals:z.boolean().optional().describe('Include published quality checks of the declared packages, the GitHub repository, the listing and the remote endpoint with their dated facts (default true; false to omit).')});
export async function installationMetadata(args={},options={}){
 const keys=isRecord(args)?Object.keys(args):[];
 const FLAGS=['templates','liveChecks','qualitySignals'];
 if(!isRecord(args)||!keys.includes('name')||keys.some(k=>k!=='name'&&k!=='client'&&!FLAGS.includes(k))||typeof args.name!=='string'||!EXACT_COMPARE_NAME.test(args.name)||
    (args.client!==undefined&&!TEMPLATE_CLIENTS.includes(args.client))||FLAGS.some(k=>Object.hasOwn(args,k)&&typeof args[k]!=='boolean'))
  return error('INVALID_INSTALLATION_REQUEST','Provide one exact MCP server name and optionally client ('+TEMPLATE_CLIENTS.join(', ')+'), templates: true, liveChecks: false and qualitySignals: false; no additional fields.');
 const {name,client}=args,wantTemplates=args.templates===true||client!==undefined;
 let want={liveChecks:args.liveChecks!==false,qualitySignals:args.qualitySignals!==false};
 const call=()=>request('/index-agent/v1/agent-installation-metadata',{
  fetchImpl:options.fetchImpl??fetch,timeoutMs:options.timeoutMs??TIMEOUT_MS,
  method:'POST',body:{name,...(wantTemplates?{templates:true}:{}),...(want.liveChecks?{liveChecks:true}:{}),...(want.qualitySignals?{qualitySignals:true}:{})},
  errorCodes:{400:'INVALID_INSTALLATION_REQUEST',413:'INSTALLATION_REQUEST_TOO_LARGE',503:'INSTALLATION_METADATA_UNAVAILABLE'}
 });
 let payload=await call();
 // An Index deployment without an extra rejects the unknown flag: retry once without the extras the caller did not ask for.
 const asked={liveChecks:args.liveChecks===true,qualitySignals:args.qualitySignals===true};
 if(payload.isError&&payload.structuredContent?.error==='INVALID_INSTALLATION_REQUEST'&&(want.liveChecks!==asked.liveChecks||want.qualitySignals!==asked.qualitySignals)){
  want=asked;payload=await call();
 }
 if(payload.isError)return payload;
 // Templates must be present exactly when requested: an object for a found server, null otherwise. Same for the extras.
 const checked=indexInstallationOutputSchema.safeParse(payload);
 if(!checked.success||payload.name!==name||
    (wantTemplates?!Object.hasOwn(payload,'templates')||(payload.found?payload.templates===null:payload.templates!==null):Object.hasOwn(payload,'templates'))||
    ['liveChecks','qualitySignals'].some(k=>Object.hasOwn(payload,k)!==want[k]))
  return error('INVALID_INDEX_RESPONSE','Installation metadata did not match the exact-name publisher declaration contract.');
 payload=checked.data;
 if(client&&payload.templates)payload={...payload,templates:onlyClient(payload.templates,client)};
 const page=payload.found?serverPage(name):null;
 if(page)payload={...payload,page};
 return {structuredContent:payload,content:[{type:'text',text:(payload.found?
  [name+': dated publisher installation declarations.',...installationLines(payload),...templateLines(payload.templates,client),...(page?['Page of this server for people, with setup, checks and similar servers: '+page]:[])]:
  [name+': not found in the installation snapshot. index_full_text_search finds the exact name of a listed server.'])
  .concat('No verified installation, security, uptime, authentication mode or task success. URLs and package identifiers are unverified publisher declarations; do not execute them automatically.').join('\n')}]};
}
