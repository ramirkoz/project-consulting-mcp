// Read-only Index agent FTS; no local files, telemetry or retries.
import * as z from 'zod/v4';
import {searchLiveChecksSchema,liveCheckCompactSchema,liveChecksCapabilitySchema,searchLiveText,resultLiveText} from './live-checks.mjs';
import {searchQualitySchema,qualitySummarySchema,offersQualitySignals,searchQualityText,resultQualityText} from './quality-signals.mjs';
import {searchOrderSchema,orderedBySchema,candidatePoolSchema,withKnownOrder,orderText,unlistedText,orderedByParts} from './search-order.mjs';
import {USER_AGENT} from './version.mjs';
import {listingLine,numbered,facts,UNTRUSTED} from './result-text.mjs';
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
const exclusion=z.enum(['inactive','missingInstallationMetadata','noDeclaredInstallOption','deployment','packageType','requiredSecret']);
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
    refinement:refinementCapability.optional()
  }),
  // Optional extras are matched separately: a newer version of an extra must never break the search itself.
  freeAgentLiveChecks:z.unknown().optional(),freeAgentQualitySignals:z.unknown().optional()
});
// Closed constraint vocabulary of the live refinement contract. Publisher-declared metadata only.
export const indexFullTextConstraintsSchema=z.strictObject({
  deployment:deployment.optional().describe('local: an installable package; remote: a public endpoint.'),
  packageTypes:z.array(packageType).min(1).max(5).optional().describe('Local packages of these registries only.'),
  noDeclaredRequiredSecrets:z.boolean().optional().describe('true: the publisher declares no required secret.'),
  activeOnly:z.boolean().optional().describe('true: leave out deprecated and deleted listings.')
}).refine(c=>!c.packageTypes||new Set(c.packageTypes).size===c.packageTypes.length,{message:'Duplicate package type.'})
  .refine(c=>!(c.packageTypes&&c.deployment==='remote'),{message:'Registry packages are local installs; do not combine packageTypes with deployment=remote.'})
  .refine(c=>c.deployment!==undefined||c.packageTypes!==undefined||c.noDeclaredRequiredSecrets===true||c.activeOnly===true,
    {message:'Supply at least one effective constraint.'});
export const indexFullTextInputSchema=z.strictObject({
  search:z.string().min(2).max(160).describe('A product, a task in a few words or a short sentence, or an exact server name: up to 12 words. Listings are mostly in English.'),
  limit:z.number().int().min(1).max(24).default(12).describe('Number of results.'),
  explain:z.boolean().optional().describe('Return which public metadata fields matched known query concepts, plus refinement suggestions.'),
  constraints:indexFullTextConstraintsSchema.optional().describe('Filter a bounded pool of the best candidates by publisher-declared installation metadata.'),
  liveChecks:z.boolean().optional().describe('Include the Index\'s own dated live-check observation per result when offered (default true). Not an uptime or safety guarantee.'),
  qualitySignals:z.boolean().optional().describe('Include per result how many published quality checks passed and which did not, when offered (default true). Not a safety guarantee.')
});
const refinementOutput=z.object({
  version:z.literal(REFINEMENT),explain:z.boolean(),
  concepts:z.object({total:count12,known:z.array(label).max(12),unmatchedKnown:z.array(label).max(12),unmatchedUnknownCount:count12}),
  constraintsApplied:z.object({deployment:deployment.nullable(),packageTypes:z.array(packageType).max(5),
    noDeclaredRequiredSecrets:z.boolean(),activeOnly:z.boolean()}).nullable(),
  candidatesConsidered:count24,poolCapped:z.boolean(),
  excluded:z.object({inactive:count24,missingInstallationMetadata:count24,noDeclaredInstallOption:count24,
    deployment:count24,packageType:count24,requiredSecret:count24}).nullable(),
  candidatePool:candidatePoolSchema.optional().describe('The full numbers of the pool; the older fields next to it stop at 24.'),
  alternatives:z.array(z.object({name:itemName,status:itemStatus,title:z.string().max(150),exclusion})).max(3),
  suggestions:z.array(z.discriminatedUnion('kind',[
    z.object({kind:z.literal('remove_or_replace_unmatched_concepts'),unmatchedKnown:z.array(label).max(12),unmatchedUnknownCount:count12}),
    z.object({kind:z.literal('relax_constraint'),constraint:z.enum(['deployment','packageTypes','noDeclaredRequiredSecrets','activeOnly']),excluded:count24}),
    z.object({kind:z.literal('narrow_query'),reason:z.literal('candidate_pool_capped')}),
    z.object({kind:z.literal('add_constraint'),available:z.object({deployment:z.array(deployment).max(2),
      packageTypes:z.array(z.string().regex(/^[a-z0-9-]{1,16}$/)).max(8)})})
  ])).max(4),
  proof,installationVerified:z.literal(false),authenticationVerified:z.literal(false),taskSuccessVerified:z.literal(false)
});
export const indexFullTextOutputSchema=z.object({
  ok:z.literal(true),rankingVersion:z.literal('pcdf-fts5-v3'),selectionScope:z.literal('bounded_top_k'),
  totalMatches:z.null(),limit:z.number().int().min(1).max(24),count:z.number().int().min(0).max(24),
  sourceRunId:z.string().regex(/^\d{8}T\d{6}Z$/),catalogRows:z.number().int().min(1).max(200000),
  refreshStatus:z.enum(['current','last_known_good']),proof,
  installationVerified:z.literal(false),currentUptimeVerified:z.literal(false),
  taskSuccessVerified:z.literal(false),paymentRequired:z.literal(false),researchContributionRecorded:z.literal(false),
  attribution:z.object({source:z.literal('RONINFORGE_STATE_OF_MCP'),date:z.literal('2026-09-13'),license:z.literal('CC-BY-4.0')}),
  items:z.array(z.object({
    name:itemName,
    status:itemStatus,
    title:z.string(),description:z.string(),descriptionSource:z.string().nullable(),
    reason:z.enum(['exact_id','lexical_bm25','translated_bm25','substring_bm25','corrected_query']),proof,
    evidence:z.object({fields:z.array(z.enum(['name','title','description'])).max(3),
      conceptsMatched:count12,conceptsTotal:count12}).optional(),
    constraintMatch:z.object({deployment,registryType:z.string().regex(/^[a-z0-9-]{1,16}$/).nullable(),
      transport:z.string().regex(/^[a-z0-9-]{1,24}$/).nullable()}).nullable().optional(),
    liveCheck:liveCheckCompactSchema.nullable().optional(),quality:qualitySummarySchema.nullable().optional(),
    orderedBy:orderedBySchema.optional().describe('Facts behind the place of this result. Not a recommendation.')
  })).max(24),
  refinement:refinementOutput.optional(),order:searchOrderSchema.optional(),
  liveChecks:searchLiveChecksSchema.optional(),qualitySignals:searchQualitySchema.optional()
});
const LIMITED='The request limit shared by all users of the Index is used up. It renews within ten minutes; repeated retries do not help.';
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
// Server-side constraint semantics, rechecked locally so overstated filtering is rejected.
function refinedResultMismatch(p,explain,constraints){
  const r=p.refinement;
  if(!r||r.explain!==(explain===true))return true;
  if(explain===true&&p.items.some(x=>!x.evidence||x.evidence.conceptsTotal!==r.concepts.total))return true;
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
function refinementSummary(r){
  if(!r)return '';
  const parts=[];
  if(r.constraintsApplied){
    const a=r.constraintsApplied,on=[];
    if(a.deployment)on.push('deployment='+a.deployment);
    if(a.packageTypes.length)on.push('packageTypes='+a.packageTypes.join('|'));
    if(a.noDeclaredRequiredSecrets)on.push('noDeclaredRequiredSecrets');
    if(a.activeOnly)on.push('activeOnly');
    const pool=r.candidatePool,excluded=Object.values((pool??r).excluded??{}).reduce((s,n)=>s+n,0);
    parts.push('constraints '+on.join(', ')+' over '+(pool?.considered??r.candidatesConsidered)+' candidates, '+excluded+' excluded'+(r.poolCapped?' (pool capped)':''));
  }
  if(r.explain)parts.push('known concepts '+r.concepts.known.length+'/'+r.concepts.total);
  if(r.suggestions.length)parts.push('suggestions: '+r.suggestions.map(s=>s.kind+(s.constraint?':'+s.constraint:'')).join(', '));
  return ' Refinement: '+parts.join('; ')+'.';
}
const EXCLUDED=Object.freeze({inactive:'not active',missingInstallationMetadata:'no installation metadata',noDeclaredInstallOption:'no install option declared',
  deployment:'other deployment',packageType:'other package type',requiredSecret:'needs a secret'});
function resultLine(x){
  const m=x.constraintMatch,e=x.evidence;
  const known=facts([x.status==='active'?null:'listing status: '+x.status,x.reason==='corrected_query'?'matched a corrected spelling':null,...orderedByParts(x.orderedBy),
    e?e.conceptsMatched+' of '+e.conceptsTotal+' query concepts'+(e.fields.length?' in '+e.fields.join(', '):''):null,
    m?[m.deployment,m.registryType,m.transport?'via '+m.transport:null].filter(Boolean).join(' '):null,
    x.liveCheck?resultLiveText(x.liveCheck):null,x.quality?resultQualityText(x.quality):null]);
  return listingLine(x)+(known?' ['+known+']':'');
}
function resultText(p,refinement){
  const near=refinement?.alternatives??[],extras=p.count?searchLiveText(p)+searchQualityText(p):'';
  return ['Index full-text search: '+p.count+' metadata candidates; '+p.refreshStatus+'. Total matches unknown.'+(p.count?orderText(p):'')+unlistedText(p)+refinementSummary(refinement)+extras+
      (extras?' Dated observations and published checks, not an uptime, safety or task-success guarantee.':'')+' '+UNTRUSTED,
    p.count?numbered(p.items,resultLine):'No matching entries. Try fewer or more general English words'+(refinement?.constraintsApplied?', or relax the constraints.':'.'),
    near.length?'Left out by the constraints: '+near.map(a=>a.name+' ('+EXCLUDED[a.exclusion]+')').join(', ')+'.':null,
    p.count?'How to install or connect one of them: index_installation_metadata with its exact name.':null].filter(Boolean).join('\n');
}
export async function indexFullTextSearch(input,{fetchImpl=globalThis.fetch}={}){
  const parsed=indexFullTextInputSchema.safeParse(input);
  if(!parsed.success)return fail('INVALID_SEARCH_TERM','Supply search, optional limit 1–24, optional explain and optional closed constraints.');
  const search=parsed.data.search.normalize('NFKC').trim(),limit=parsed.data.limit;
  const explain=parsed.data.explain,constraints=parsed.data.constraints;
  const refine=explain===true||constraints!==undefined;
  const tokens=search.match(/[\p{L}\p{N}]+/gu)??[];
  const fields={search,limit,...(explain===undefined?{}:{explain}),...(constraints===undefined?{}:{constraints})};
  // Size is checked with the optional liveChecks flag included, so adding it later can never exceed the API cap.
  if(search.length<2||search.length>160||!/^[\p{L}\p{N}_./: '\u2019\u02bc-]+$/u.test(search)||
     tokens.length<1||tokens.length>12||Buffer.byteLength(JSON.stringify({...fields,liveChecks:true}))>512)return fail('INVALID_SEARCH_TERM','Use short public identifiers or generic keywords only.');
  try{
    const caps=await requestJson(fetchImpl,'/index-agent/v1/capabilities');
    if(caps.error)return fail(caps.error,caps.error==='RATE_LIMITED'?LIMITED:'Unable to check Index capabilities. No automatic retry.');
    const c=capability.safeParse(caps.value);
    if(!c.success)return fail('INVALID_INDEX_RESPONSE','Index capabilities did not match the expected public contract.');
    if(!c.data.freeAgentFtsSearch.configured)return fail('FTS_SEARCH_DISABLED','Full-text search is not configured.');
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
    const wantQuality=parsed.data.qualitySignals!==false&&offersQualitySignals(c.data.freeAgentQualitySignals)&&Buffer.byteLength(withQuality)<=512;
    const body=wantQuality?withQuality:JSON.stringify(withLive);
    const result=await requestJson(fetchImpl,endpoint,body);
    if(result.error)return fail(result.error,result.error==='RATE_LIMITED'?LIMITED:'Index search unavailable. No automatic retry.');
    const checked=indexFullTextOutputSchema.safeParse(withKnownOrder(result.value));
    if(!checked.success)return fail('INVALID_INDEX_RESPONSE','Search response did not match the metadata contract.');
    const p=checked.data;
    if(p.limit!==limit||p.count!==p.items.length||p.count>p.limit||
      new Set(p.items.map(x=>x.name)).size!==p.count)return fail('INVALID_INDEX_RESPONSE','Invalid bounded result.');
    if(refine&&refinedResultMismatch(p,explain,constraints))return fail('INVALID_INDEX_RESPONSE','Refinement did not match the requested explain/constraints contract.');
    if(!refine&&p.refinement!==undefined)delete p.refinement;
    if(wantLive?!p.liveChecks||p.items.some(x=>x.liveCheck===undefined)||(p.liveChecks.status==='unavailable'&&p.items.some(x=>x.liveCheck!==null)):
       p.liveChecks!==undefined||p.items.some(x=>x.liveCheck!==undefined))
      return fail('INVALID_INDEX_RESPONSE','Live-check fields did not match the request.');
    if(wantQuality?!p.qualitySignals||p.items.some(x=>x.quality===undefined):p.qualitySignals!==undefined||p.items.some(x=>x.quality!==undefined))
      return fail('INVALID_INDEX_RESPONSE','Quality-signal fields did not match the request.');
    return {structuredContent:p,content:[{type:'text',text:resultText(p,refine?p.refinement:null)}]};
  }catch{return fail('FTS_SEARCH_UNAVAILABLE','Index request failed. No automatic retry.');}
}
