// Read-only Index agent FTS; no local files, telemetry or retries.
import * as z from 'zod/v4';
import {searchLiveChecksSchema,liveCheckCompactSchema,liveChecksCapabilitySchema,searchLiveText,resultLiveText} from './live-checks.mjs';
import {searchQualitySchema,qualitySummarySchema,offersQualitySignals,searchQualityText,resultQualityText} from './quality-signals.mjs';
import {searchOrderSchema,orderedBySchema,candidatePoolSchema,withKnownOrder,orderText,unlistedText,orderedByParts} from './search-order.mjs';
import {USER_AGENT} from './version.mjs';
import {listingLine,numbered,facts,many,shownText,waysText,UNTRUSTED} from './result-text.mjs';
import {readSearch} from './search-term.mjs';
import {SERVER_PAGES,PAGES_LINE,serverPagesSchema,offersServerPages} from './server-pages.mjs';
const root='https://pc.zp.ua';
const endpoint='/index-agent/v1/agent-fts-search';
const proof=z.literal('publisher_declared_installation_metadata_only');
const REFINEMENT='pcdf-p35-refinement-v1';
const packageType=z.enum(['npm','pypi','oci','nuget','mcpb']);
const deployment=z.enum(['local','remote']);
const itemName=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/);
const itemStatus=z.enum(['active','deprecated','deleted','unknown']);
const count24=z.number().int().min(0).max(24);
const count12=z.number().int().min(0).max(12);
const label=z.string().min(1).max(48);
const exclusion=z.enum(['addedEarlier','inactive','missingInstallationMetadata','noDeclaredInstallOption','deployment','packageType','requiredSecret']);
const ways=z.array(z.string().regex(/^[a-z0-9-]{1,16}$/)).max(8);
export const MAX_OFFSET=10000;
// Days are those of the Index's own change logs: when its nightly reading of the registry first saw a server.
export const MAX_DAYS=30;
export const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const days=z.number().int().min(1).max(MAX_DAYS);
export const catalogRows=z.number().int().min(1).max(10_000_000);
const refinementCapability=z.object({
  version:z.literal(REFINEMENT),explain:z.literal(true),constraints:z.array(z.string().max(40)).max(8),
  constraintsAvailable:z.boolean(),maxCandidatePool:z.number().int().min(1).max(24),proof,
  installationVerified:z.literal(false),authenticationVerified:z.literal(false)
});
const capability=z.object({
  product:z.literal('Project Consulting Index Agent Sidecar'),
  freeAgentFtsSearch:z.object({
    endpoint:z.literal(endpoint),method:z.literal('POST'),configured:z.boolean(),
    free:z.literal(true),paymentRequired:z.literal(false),selectionScope:z.literal('bounded_top_k'),
    maxLimit:z.literal(24),totalMatchesAvailable:z.literal(false),browserTransportAllowed:z.literal(false),
    refinement:refinementCapability.optional(),paging:z.unknown().optional()
  }),
  // Optional extras are matched separately: a newer version of an extra must never break the search itself. Pages are one too.
  freeAgentLiveChecks:z.unknown().optional(),freeAgentQualitySignals:z.unknown().optional(),freeAgentServerPages:z.unknown().optional()
});
// Since Index API P45 every match can be counted and paged through, while its nightly catalog is there.
const pagingSchema=z.object({available:z.boolean(),maxOffset:z.number().int().min(24).max(100000)});
// Closed constraint vocabulary of the live refinement contract. Publisher-declared metadata only.
export const indexFullTextConstraintsSchema=z.strictObject({
  deployment:deployment.optional().describe('local: an installable package; remote: a public endpoint.'),
  packageTypes:z.array(packageType).min(1).max(5).optional().describe('Local packages of these registries only.'),
  noDeclaredRequiredSecrets:z.boolean().optional().describe('true: the publisher declares no required secret.'),
  activeOnly:z.boolean().optional().describe('true: leave out deprecated and deleted listings.'),
  addedWithinDays:days.optional().describe('Only servers the Index first saw in the registry within so many last days (1–30); each result then has addedOn.')
}).refine(c=>!c.packageTypes||new Set(c.packageTypes).size===c.packageTypes.length,{message:'Duplicate package type.'})
  .refine(c=>!(c.packageTypes&&c.deployment==='remote'),{message:'Registry packages are local installs; do not combine packageTypes with deployment=remote.'})
  .refine(c=>c.deployment!==undefined||c.packageTypes!==undefined||c.noDeclaredRequiredSecrets===true||c.activeOnly===true||c.addedWithinDays!==undefined,
    {message:'Supply at least one effective constraint.'});
export const indexFullTextInputSchema=z.strictObject({
  search:z.string().min(2).max(400).describe('A product, a task in a few words or a short sentence, or an exact server name. Of more than 12 words only the telling ones are searched. Listings are mostly in English.'),
  limit:z.number().int().min(1).max(24).default(12).describe('Results per page.'),
  offset:z.number().int().min(0).max(MAX_OFFSET).default(0).describe('Results to skip; nextOffset of an answer opens the next page.'),
  explain:z.boolean().optional().describe('Return which public metadata fields matched known query concepts, plus refinement suggestions.'),
  constraints:indexFullTextConstraintsSchema.optional().describe('Choose from the whole catalog by publisher-declared installation metadata, status or age of the listing.'),
  liveChecks:z.boolean().optional().describe('Include the Index\'s own dated live-check observation per result when offered (default true). Not an uptime or safety guarantee.'),
  qualitySignals:z.boolean().optional().describe('Include per result how many published quality checks passed and which did not, when offered (default true). Not a safety guarantee.')
});
const refinementOutput=z.object({
  version:z.literal(REFINEMENT),explain:z.boolean(),
  concepts:z.object({total:count12,known:z.array(label).max(12),unmatchedKnown:z.array(label).max(12),unmatchedUnknownCount:count12}),
  constraintsApplied:z.object({deployment:deployment.nullable(),packageTypes:z.array(packageType).max(5),
    noDeclaredRequiredSecrets:z.boolean(),activeOnly:z.boolean(),addedWithinDays:days.optional()}).nullable(),
  addedUntil:day.optional().describe('The day addedWithinDays counts back from: the newest change log.'),
  candidatesConsidered:count24,poolCapped:z.boolean(),
  excluded:z.object({addedEarlier:count24.optional(),inactive:count24,missingInstallationMetadata:count24,noDeclaredInstallOption:count24,
    deployment:count24,packageType:count24,requiredSecret:count24}).nullable(),
  candidatePool:candidatePoolSchema.optional().describe('The best matches without the constraints and why some of them do not fit; the older fields next to it stop at 24.'),
  constraintScope:z.enum(['whole_catalog','candidate_pool']).optional().describe('Where the constraints choose from.'),
  serversFittingConstraints:z.number().int().min(0).optional().describe('Servers of the whole catalog that fit the constraints, whatever the search.'),
  alternatives:z.array(z.object({name:itemName,status:itemStatus,title:z.string().max(150),exclusion})).max(3),
  suggestions:z.array(z.discriminatedUnion('kind',[
    z.object({kind:z.literal('remove_or_replace_unmatched_concepts'),unmatchedKnown:z.array(label).max(12),unmatchedUnknownCount:count12}),
    z.object({kind:z.literal('relax_constraint'),constraint:z.enum(['deployment','packageTypes','noDeclaredRequiredSecrets','activeOnly','addedWithinDays']),excluded:count24}),
    z.object({kind:z.literal('narrow_query'),reason:z.literal('candidate_pool_capped')}),
    z.object({kind:z.literal('add_constraint'),available:z.object({deployment:z.array(deployment).max(2),
      packageTypes:z.array(z.string().regex(/^[a-z0-9-]{1,16}$/)).max(8)})})
  ])).max(4),
  proof,installationVerified:z.literal(false),authenticationVerified:z.literal(false),taskSuccessVerified:z.literal(false)
});
export const indexFullTextOutputSchema=z.object({
  ok:z.literal(true),rankingVersion:z.literal('pcdf-fts5-v3'),selectionScope:z.enum(['whole_catalog_pages','bounded_top_k']),
  totalMatches:z.number().int().min(0).nullable().describe('Servers that match the search and the constraints; null while they cannot be counted.'),
  offset:z.number().int().min(0).max(MAX_OFFSET).optional(),hasMore:z.boolean().optional(),nextOffset:z.number().int().min(1).max(MAX_OFFSET).nullable().optional(),
  limit:z.number().int().min(1).max(24),count:z.number().int().min(0).max(24),
  sourceRunId:z.string().regex(/^\d{8}T\d{6}Z$/),catalogRows,catalogServers:catalogRows.optional().describe('Size of the catalog where catalogRows stops short of it.'),
  refreshStatus:z.enum(['current','last_known_good']),proof,
  installationVerified:z.literal(false),currentUptimeVerified:z.literal(false),
  taskSuccessVerified:z.literal(false),paymentRequired:z.literal(false),researchContributionRecorded:z.literal(false),
  attribution:z.object({source:z.literal('RONINFORGE_STATE_OF_MCP'),date:z.literal('2026-09-13'),license:z.literal('CC-BY-4.0')}),
  items:z.array(z.object({
    name:itemName,
    status:itemStatus,
    title:z.string(),description:z.string(),descriptionSource:z.string().nullable(),
    offers:ways.optional().describe('Ways to run it that the publisher declares: remote (a public endpoint), npm, pypi, oci, mcpb, nuget or another package.'),
    offersWithoutRequiredSecret:ways.optional().describe('Those of them that declare no required secret.'),
    addedOn:day.nullable().optional().describe('Day the Index first saw this server; only with addedWithinDays.'),
    reason:z.enum(['exact_id','lexical_bm25','translated_bm25','substring_bm25','corrected_query']),proof,
    evidence:z.object({fields:z.array(z.enum(['name','title','description'])).max(3),
      conceptsMatched:count12,conceptsTotal:count12}).optional(),
    constraintMatch:z.object({deployment,registryType:z.string().regex(/^[a-z0-9-]{1,16}$/).nullable(),
      transport:z.string().regex(/^[a-z0-9-]{1,24}$/).nullable()}).nullable().optional(),
    liveCheck:liveCheckCompactSchema.nullable().optional(),quality:qualitySummarySchema.nullable().optional(),
    orderedBy:orderedBySchema.optional().describe('Facts behind the place of this result. Not a recommendation.')
  })).max(24),
  refinement:refinementOutput.optional(),order:searchOrderSchema.optional(),
  liveChecks:searchLiveChecksSchema.optional(),qualitySignals:searchQualitySchema.optional(),serverPages:serverPagesSchema
});
export const LIMITED='The request limit shared by all users of the Index is used up. It renews within ten minutes; repeated retries do not help.';
const fail=(error,message)=>({isError:true,structuredContent:{error,message},content:[{type:'text',text:error+': '+message}]});
const maxBytes=512*1024;
export async function requestJson(fetchImpl,path,body){
  const response=await fetchImpl(root+path,{
    method:body===undefined?'GET':'POST',
    headers:{Accept:'application/json','User-Agent':USER_AGENT,...(body===undefined?{}:{'Content-Type':'application/json'})},
    ...(body===undefined?{}:{body}),redirect:'error',signal:AbortSignal.timeout(12000)
  });
  if(response.status!==200){
    await response.body?.cancel().catch(()=>{});
    return {error:response.status===429?'RATE_LIMITED':response.status===503?'FTS_SEARCH_UNAVAILABLE':'INDEX_HTTP_ERROR'};
  }
  if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||'')||!response.body){
    await response.body?.cancel().catch(()=>{});
    return {error:'INVALID_INDEX_RESPONSE'};
  }
  const reader=response.body.getReader(), chunks=[];
  let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>maxBytes){await reader.cancel();return {error:'INVALID_INDEX_RESPONSE'};}
      chunks.push(Buffer.from(value));
    }
  }finally{reader.releaseLock();}
  try{return {value:JSON.parse(Buffer.concat(chunks,size).toString('utf8'))};}
  catch{return {error:'INVALID_INDEX_RESPONSE'};}
}
// Is every day of an answer one of the last days that were asked for?
export function daysMismatch(items,asked,applied,until){
  if((applied??null)!==(asked??null))return true;
  if(asked===undefined)return false;
  if(until===undefined)return true;
  const from=new Date(Date.parse(until)-(asked-1)*86400000).toISOString().slice(0,10);
  return items.some(x=>!x.addedOn||x.addedOn<from||x.addedOn>until);
}
// Server-side constraint semantics, rechecked locally so overstated filtering is rejected.
function refinedResultMismatch(p,explain,constraints){
  const r=p.refinement;
  if(!r||r.explain!==(explain===true))return true;
  if(explain===true&&p.items.some(x=>!x.evidence||x.evidence.conceptsTotal!==r.concepts.total))return true;
  if(daysMismatch(p.items,constraints?.addedWithinDays,r.constraintsApplied?.addedWithinDays,r.addedUntil))return true;
  if(!constraints)return r.constraintsApplied!==null||p.items.some(x=>x.constraintMatch!==undefined);
  const a=r.constraintsApplied;
  if(!a||a.deployment!==(constraints.deployment??null)||a.activeOnly!==(constraints.activeOnly===true)||
    a.noDeclaredRequiredSecrets!==(constraints.noDeclaredRequiredSecrets===true)||
    a.packageTypes.join(',')!==[...(constraints.packageTypes??[])].sort().join(','))return true;
  const needsInstallation=a.deployment!==null||a.packageTypes.length>0||a.noDeclaredRequiredSecrets;
  return p.items.some(x=>(a.activeOnly&&x.status!=='active')||
    (needsInstallation&&(!x.constraintMatch||(a.deployment!==null&&x.constraintMatch.deployment!==a.deployment)||
      (a.packageTypes.length>0&&!a.packageTypes.includes(x.constraintMatch.registryType)))));
}
// The conditions of an answer as short words: deployment=remote, noDeclaredRequiredSecrets.
export const constraintNames=a=>[a.deployment?'deployment='+a.deployment:null,a.packageTypes.length?'packageTypes='+a.packageTypes.join('|'):null,
  a.noDeclaredRequiredSecrets?'noDeclaredRequiredSecrets':null,a.activeOnly?'activeOnly':null,a.addedWithinDays?'addedWithinDays='+a.addedWithinDays:null].filter(Boolean);
function refinementSummary(r){
  if(!r)return '';
  const parts=[];
  if(r.constraintsApplied){
    const on=constraintNames(r.constraintsApplied),pool=r.candidatePool,excluded=Object.values((pool??r).excluded??{}).reduce((s,n)=>s+n,0);
    parts.push('constraints '+on.join(', ')+(r.constraintScope==='whole_catalog'?' chosen from the whole catalog'+(r.serversFittingConstraints===undefined?'':', '+many(r.serversFittingConstraints)+' servers fit them'):
      ' over '+(pool?.considered??r.candidatesConsidered)+' candidates, '+excluded+' excluded'+(r.poolCapped?' (pool capped)':'')));
    if(r.addedUntil)parts.push('days counted back from '+r.addedUntil);
  }
  if(r.explain)parts.push('known concepts '+r.concepts.known.length+'/'+r.concepts.total);
  if(r.suggestions.length)parts.push('suggestions: '+r.suggestions.map(s=>s.kind+(s.constraint?':'+s.constraint:'')).join(', '));
  return ' Refinement: '+parts.join('; ')+'.';
}
const EXCLUDED=Object.freeze({addedEarlier:'first seen earlier',inactive:'not active',missingInstallationMetadata:'no installation metadata',noDeclaredInstallOption:'no install option declared',
  deployment:'other deployment',packageType:'other package type',requiredSecret:'needs a secret'});
function resultLine(x){
  const m=x.constraintMatch,e=x.evidence;
  const known=facts([x.status==='active'?null:'listing status: '+x.status,x.addedOn?'first seen '+x.addedOn:null,x.reason==='corrected_query'?'matched a corrected spelling':null,...orderedByParts(x.orderedBy),
    e?e.conceptsMatched+' of '+e.conceptsTotal+' query concepts'+(e.fields.length?' in '+e.fields.join(', '):''):null,
    waysText(x)??(m?[m.deployment,m.registryType,m.transport?'via '+m.transport:null].filter(Boolean).join(' '):null),
    x.liveCheck?resultLiveText(x.liveCheck):null,x.quality?resultQualityText(x.quality):null]);
  return listingLine(x)+(known?' ['+known+']':'');
}
function countText(p){
 if(p.totalMatches===null)return p.count+' metadata candidates; '+p.refreshStatus+'. Total matches unknown.';
 return shownText(p)+(p.refreshStatus==='current'?'':' From the last good catalog, not from tonight\u2019s.');
}
function nothingText(p,refinement){
 return p.totalMatches?'No results from this offset on; smaller offsets have them.':'No matching entries. Try fewer or more general English words'+(refinement?.constraintsApplied?', or relax the constraints.':'.');
}
function resultText(p,refinement,notes=[]){
  const near=refinement?.alternatives??[],extras=p.count?searchLiveText(p)+searchQualityText(p):'';
  return ['Index full-text search: '+countText(p)+notes.map(note=>' '+note).join('')+(p.count?orderText(p):'')+unlistedText(p)+refinementSummary(refinement)+extras+
      (extras?' Dated observations and published checks, not an uptime, safety or task-success guarantee.':'')+' '+UNTRUSTED,
    p.count?numbered(p.items,resultLine):nothingText(p,refinement),
    near.length?'Left out by the constraints: '+near.map(a=>a.name+' ('+EXCLUDED[a.exclusion]+')').join(', ')+'.':null,
    p.count?'How to install or connect one of them: index_installation_metadata with its exact name.':null,
    p.count&&p.serverPages?PAGES_LINE:null].filter(Boolean).join('\n');
}
export async function indexFullTextSearch(input,{fetchImpl=globalThis.fetch}={}){
  const parsed=indexFullTextInputSchema.safeParse(input);
  if(!parsed.success)return fail('INVALID_SEARCH_TERM','Supply search, optional limit 1–24, optional offset 0–10000, optional explain and optional closed constraints.');
  const {term:search,notes}=readSearch(parsed.data.search),{limit,offset,explain,constraints}=parsed.data;
  if(search.length<2)return fail('INVALID_SEARCH_TERM',[...notes,'Name a product, a task or a server in at least one word.'].join(' '));
  const refine=explain===true||constraints!==undefined;
  try{
    const caps=await requestJson(fetchImpl,'/index-agent/v1/capabilities');
    if(caps.error)return fail(caps.error,caps.error==='RATE_LIMITED'?LIMITED:'Unable to check Index capabilities. No automatic retry.');
    const c=capability.safeParse(caps.value);
    if(!c.success)return fail('INVALID_INDEX_RESPONSE','Index capabilities did not match the expected public contract.');
    if(!c.data.freeAgentFtsSearch.configured)return fail('FTS_SEARCH_DISABLED','Full-text search is not configured.');
    const pages=pagingSchema.safeParse(c.data.freeAgentFtsSearch.paging),paged=pages.success&&pages.data.available,cap=pages.success?1024:512;
    if(offset&&!paged)return fail('FTS_PAGING_UNAVAILABLE','Further pages are not available right now; offset 0 still answers with the first results.');
    const fields={search,limit,...(paged?{offset}:{}),...(explain===undefined?{}:{explain}),...(constraints===undefined?{}:{constraints})};
    // Size is checked with the optional liveChecks flag included, so adding it later can never exceed the API cap.
    if(Buffer.byteLength(JSON.stringify({...fields,liveChecks:true}))>cap)return fail('INVALID_SEARCH_TERM','The search is too long together with its constraints. Fewer words fit.');
    if(refine){
      const r=c.data.freeAgentFtsSearch.refinement;
      if(!r)return fail('FTS_REFINEMENT_UNAVAILABLE','This Index deployment does not offer explain/constraints. Retry without them.');
      if(constraints&&Object.keys(constraints).some(k=>!r.constraints.includes(k)))
        return fail('FTS_REFINEMENT_UNAVAILABLE','A requested constraint is not offered by this Index deployment.');
      const needsInstallation=constraints&&(constraints.deployment!==undefined||constraints.packageTypes!==undefined||constraints.noDeclaredRequiredSecrets===true);
      if(needsInstallation&&!r.constraintsAvailable)
        return fail('FTS_CONSTRAINTS_UNAVAILABLE','Installation metadata is temporarily unavailable. Retry later or use activeOnly only.');
    }
    // Live checks and quality signals are requested only when this Index deployment advertises their exact contracts.
    const wantLive=parsed.data.liveChecks!==false&&liveChecksCapabilitySchema.safeParse(c.data.freeAgentLiveChecks).success;
    const withLive=wantLive?{...fields,liveChecks:true}:fields,withQuality=JSON.stringify({...withLive,qualitySignals:true});
    // A long query keeps its room under the API cap: quality signals give way, the search itself never fails because of them.
    const wantQuality=parsed.data.qualitySignals!==false&&offersQualitySignals(c.data.freeAgentQualitySignals)&&Buffer.byteLength(withQuality)<=cap;
    const body=wantQuality?withQuality:JSON.stringify(withLive);
    const result=await requestJson(fetchImpl,endpoint,body);
    if(result.error)return fail(result.error,result.error==='RATE_LIMITED'?LIMITED:'Index search unavailable. No automatic retry.');
    const checked=indexFullTextOutputSchema.safeParse(withKnownOrder(result.value));
    if(!checked.success)return fail('INVALID_INDEX_RESPONSE','Search response did not match the metadata contract.');
    const p=checked.data;
    if(p.limit!==limit||p.count!==p.items.length||p.count>p.limit||
      new Set(p.items.map(x=>x.name)).size!==p.count)return fail('INVALID_INDEX_RESPONSE','Invalid bounded result.');
    if((p.selectionScope==='whole_catalog_pages')!==paged||(paged?p.totalMatches===null||p.offset!==offset||p.hasMore!==(offset+limit<p.totalMatches)||
      p.count>Math.max(0,p.totalMatches-offset)||(p.nextOffset??offset+limit)!==offset+limit:p.totalMatches!==null))
      return fail('INVALID_INDEX_RESPONSE','The page did not match the request.');
    if(refine&&refinedResultMismatch(p,explain,constraints))return fail('INVALID_INDEX_RESPONSE','Refinement did not match the requested explain/constraints contract.');
    if(!refine&&p.refinement!==undefined)delete p.refinement;
    if(wantLive?!p.liveChecks||p.items.some(x=>x.liveCheck===undefined)||(p.liveChecks.status==='unavailable'&&p.items.some(x=>x.liveCheck!==null)):
       p.liveChecks!==undefined||p.items.some(x=>x.liveCheck!==undefined))
      return fail('INVALID_INDEX_RESPONSE','Live-check fields did not match the request.');
    if(wantQuality?!p.qualitySignals||p.items.some(x=>x.quality===undefined):p.qualitySignals!==undefined||p.items.some(x=>x.quality!==undefined))
      return fail('INVALID_INDEX_RESPONSE','Quality-signal fields did not match the request.');
    delete p.serverPages;
    if(p.order&&offersServerPages(c.data))p.serverPages=SERVER_PAGES;
    return {structuredContent:p,content:[{type:'text',text:resultText(p,refine?p.refinement:null,notes)}]};
  }catch{return fail('FTS_SEARCH_UNAVAILABLE','Index request failed. No automatic retry.');}
}
