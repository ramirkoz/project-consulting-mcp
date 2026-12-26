// Read-only "similar servers": what else there is like one exact MCP server. The Index compares the listing of that server
// with the other listings of its nightly catalog, by published rules (Index API since its P46): one request, no retries.
// Likeness of public texts only: no proof that one server can replace another, no installation, uptime, safety or
// task-success verification.
import * as z from 'zod/v4';
import {requestJson,indexFullTextConstraintsSchema,constraintNames,daysMismatch,catalogRows,day,LIMITED} from './index-full-text.mjs';
import {searchLiveChecksSchema,liveCheckCompactSchema,searchLiveText,resultLiveText} from './live-checks.mjs';
import {searchQualitySchema,qualitySummarySchema,searchQualityText,resultQualityText} from './quality-signals.mjs';
import {listingLine,numbered,facts,many,waysText,UNTRUSTED} from './result-text.mjs';
import {orderedBySchema,orderedByParts} from './search-order.mjs';
import {SERVER_PAGES,PAGES_LINE,serverPagesSchema} from './server-pages.mjs';
const ENDPOINT='/index-agent/v1/agent-similar-servers';
const MAX=24;
const name=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/);
const status=z.enum(['active','deprecated','deleted','unknown']);
const terms=z.array(z.string().min(1).max(64)).max(5);
const ways=z.array(z.string().regex(/^[a-z0-9-]{1,16}$/)).max(8);
const closeness=z.enum(['close','related']);
const time=z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/);
export const indexSimilarInputSchema=z.strictObject({
  name:name.describe('Exact MCP server name, such as io.github.owner/server.'),
  limit:z.number().int().min(1).max(MAX).default(8).describe('Most results to return. There are fewer when few listings are alike.'),
  constraints:indexFullTextConstraintsSchema.optional().describe('Choose from the whole catalog by publisher-declared installation metadata, status or age of the listing.'),
  liveChecks:z.boolean().optional().describe('Include the Index\'s own dated live-check observation per result when offered (default true). Not an uptime or safety guarantee.'),
  qualitySignals:z.boolean().optional().describe('Include per result how many published quality checks passed and which did not, when offered (default true). Not a safety guarantee.')
});
const item=z.object({
  name,title:z.string(),status,description:z.string(),
  closeness:closeness.describe('close: the two listings have most of it in common; related: only a part, or a neighbouring task.'),
  sharedTerms:terms.describe('Telling words that stand in both listings.'),
  samePublisher:z.boolean(),sameRepository:z.boolean(),
  offers:ways.describe('Ways to run it that the publisher declares: remote (a public endpoint), npm, pypi, oci, mcpb, nuget or another package.'),
  offersWithoutRequiredSecret:ways.describe('Those of them that declare no required secret.'),
  addedOn:day.nullable().optional().describe('Day the Index first saw this server; only with addedWithinDays.'),
  orderedBy:orderedBySchema.pick({ownRepositoryStars:true,serversSharingRepository:true,fault:true}),
  liveCheck:liveCheckCompactSchema.nullable().optional(),quality:qualitySummarySchema.nullable().optional()
});
export const indexSimilarOutputSchema=z.object({
  ok:z.literal(true),
  source:z.object({name,title:z.string(),status,description:z.string()}).describe('The listing that was asked about.'),
  terms:terms.describe('The most telling words of that listing.'),
  count:z.number().int().min(0).max(MAX),items:z.array(item).max(MAX),
  similarityBasis:z.literal('shared_public_listing_terms'),similarityVersion:z.string().regex(/^[a-z0-9][a-z0-9-]{2,47}$/),
  method:z.string().regex(/^https:\/\/pc\.zp\.ua\/[a-z0-9/_#-]{1,100}$/).describe('Page with every rule of the comparison and its weight.'),
  constraintsApplied:z.object({deployment:z.enum(['local','remote']).nullable(),packageTypes:z.array(z.string().regex(/^[a-z0-9-]{1,16}$/)).max(5),
    noDeclaredRequiredSecrets:z.boolean(),activeOnly:z.boolean(),addedWithinDays:z.number().int().min(1).max(30).optional()}).nullable(),
  addedUntil:day.optional().describe('The day addedWithinDays counts back from: the newest change log.'),
  serversFittingConstraints:z.number().int().min(0).optional().describe('Servers of the whole catalog that fit the constraints, alike or not.'),
  catalogRows,catalogServers:catalogRows.optional().describe('Size of the catalog where catalogRows stops short of it.'),catalogGeneratedAt:time,refreshStatus:z.enum(['current','last_known_good']),
  liveChecks:searchLiveChecksSchema.optional(),qualitySignals:searchQualitySchema.optional(),serverPages:serverPagesSchema,
  proof:z.literal('publisher_declared_installation_metadata_only'),
  replacementVerified:z.literal(false),installationVerified:z.literal(false),taskSuccessVerified:z.literal(false)
});
// The answer to a name that is in no listing has no source and says so.
const answerSchema=z.object({ok:z.literal(true),name,found:z.boolean()});
const fail=(error,message)=>({isError:true,structuredContent:{error,message},content:[{type:'text',text:error+': '+message}]});
// Live checks and quality signals are extras: one that was not asked for or has an unknown shape is left out, never the answer.
function withKnownExtras(p,wanted){
  if(p===null||typeof p!=='object'||!Array.isArray(p.items))return p;
  const out={...p,items:p.items.map(x=>({...x}))};
  for(const [flag,field,about,each] of [['liveChecks','liveCheck',searchLiveChecksSchema,liveCheckCompactSchema],['qualitySignals','quality',searchQualitySchema,qualitySummarySchema]]){
    if(wanted[flag]&&about.safeParse(out[flag]).success&&out.items.every(x=>each.nullable().safeParse(x[field]).success))continue;
    delete out[flag];for(const x of out.items)delete x[field];
  }
  return out;
}
// The conditions are checked here once more, so an answer that promises more than it holds is refused.
function fits(x,c){
  const ways=c.noDeclaredRequiredSecrets?x.offersWithoutRequiredSecret:x.offers;
  if(c.activeOnly&&x.status!=='active')return false;
  if(c.packageTypes?.length)return ways.some(way=>c.packageTypes.includes(way));
  if(c.deployment)return ways.some(way=>(way==='remote')===(c.deployment==='remote'));
  return !c.noDeclaredRequiredSecrets||ways.length>0;
}
const sameConditions=(a,c={})=>(a?.deployment??null)===(c.deployment??null)&&(a?.activeOnly===true)===(c.activeOnly===true)&&
  (a?.noDeclaredRequiredSecrets===true)===(c.noDeclaredRequiredSecrets===true)&&(a?.packageTypes??[]).join()===[...(c.packageTypes??[])].sort().join();
function resultLine(x){
  return listingLine(x)+' ['+facts([x.closeness==='close'?'close':'related',x.sharedTerms.length?'shared terms: '+x.sharedTerms.join(', '):null,x.status==='active'?null:'listing status: '+x.status,
    x.addedOn?'first seen '+x.addedOn:null,x.samePublisher?'same publisher':null,x.sameRepository?'same repository':null,...orderedByParts({...x.orderedBy,publisherNameAsked:false,matchedTools:[]}),waysText(x),
    x.liveCheck?resultLiveText(x.liveCheck):null,x.quality?resultQualityText(x.quality):null])+']';
}
function resultText(p){
  const n=p.count,extras=n?searchLiveText(p)+searchQualityText(p):'',conditions=p.constraintsApplied?constraintNames(p.constraintsApplied).join(', '):'';
  const head='Servers like '+p.source.name+': '+(n?n+(n===1?' server whose public listing has':' servers whose public listings have')+' the most in common with its own':'no other active server has a public listing that is alike enough')+
    (p.terms.length?' ('+p.terms.join(', ')+')':'')+'.'+(p.source.status==='active'?'':' Listing status of '+p.source.name+': '+p.source.status+'.')+
    (conditions?' Constraints '+conditions+' chosen from the whole catalog'+(p.serversFittingConstraints===undefined?'':', '+many(p.serversFittingConstraints)+' servers fit them')+(p.addedUntil?', days counted back from '+p.addedUntil:'')+'.':'')+
    (p.refreshStatus==='current'?'':' From the last good catalog, not from tonight\u2019s.');
  return [head+(n?' Ordered by published rules, no paid places: '+p.method:'')+extras+(extras?' Dated observations and published checks, not an uptime, safety or task-success guarantee.':'')+
      ' Likeness of texts does not prove that one server can replace another. '+UNTRUSTED,
    n?numbered(p.items,resultLine):(conditions?'Relax the constraints, or search':'Search')+' for the task itself instead.',
    n?'How to install or connect one of them: index_installation_metadata with its exact name.':null,n?PAGES_LINE:null].filter(Boolean).join('\n');
}
export async function similarServers(args,{fetchImpl=globalThis.fetch}={}){
  const parsed=indexSimilarInputSchema.safeParse(args??{});
  if(!parsed.success)return fail('INVALID_ARGUMENTS','Use one exact MCP server name, optional limit 1\u201324 and optional closed constraints.');
  const {name:asked,limit,constraints}=parsed.data,wanted={liveChecks:parsed.data.liveChecks!==false,qualitySignals:parsed.data.qualitySignals!==false};
  const body=JSON.stringify({name:asked,limit,...(constraints?{constraints}:{}),...(wanted.liveChecks?{liveChecks:true}:{}),...(wanted.qualitySignals?{qualitySignals:true}:{})});
  try{
    const r=await requestJson(fetchImpl,ENDPOINT,body);
    if(r.error==='RATE_LIMITED')return fail(r.error,LIMITED);
    if(r.error)return fail(r.error==='FTS_SEARCH_UNAVAILABLE'?'SIMILAR_SERVERS_UNAVAILABLE':r.error,'Similar servers are not available right now. No automatic retry.');
    const known=answerSchema.safeParse(r.value);
    if(!known.success||known.data.name!==asked)return fail('INVALID_INDEX_RESPONSE','The answer did not match the metadata contract.');
    if(!known.data.found)return fail('NOT_FOUND','No MCP server with this exact name is in the Index catalog.');
    const checked=indexSimilarOutputSchema.safeParse(withKnownExtras(r.value,wanted));
    if(!checked.success)return fail('INVALID_INDEX_RESPONSE','The answer did not match the metadata contract.');
    const p={...checked.data,serverPages:SERVER_PAGES},names=new Set(p.items.map(x=>x.name));
    if(p.source.name!==asked||p.count!==p.items.length||p.count>limit||names.size!==p.count||names.has(asked)||!sameConditions(p.constraintsApplied,constraints)||daysMismatch(p.items,constraints?.addedWithinDays,p.constraintsApplied?.addedWithinDays,p.addedUntil)||
      constraints&&!p.items.every(x=>fits(x,constraints)))return fail('INVALID_INDEX_RESPONSE','The answer did not match the request.');
    return {structuredContent:p,content:[{type:'text',text:resultText(p)}]};
  }catch{return fail('INDEX_UNAVAILABLE','Index request failed. No automatic retry.');}
}
