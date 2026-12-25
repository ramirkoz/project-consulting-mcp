// index_capabilities: the useful part of the Index Agent capabilities (which tools work, how fresh the data is, shared limits).
// Everything is read defensively: a part the Index does not report becomes "not available" or null, never a guess.
import {facts} from './result-text.mjs';
const SOURCE='https://pc.zp.ua/index-agent/v1/capabilities';
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const part=v=>isObject(v)?v:{};
const strings=(v,max)=>Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,max):[];
const amount=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):null;
const page=v=>typeof v==='string'&&v.startsWith('https://pc.zp.ua/')?v.slice(0,120):null;
export function capabilitiesProjection(c){
 const fts=part(c?.freeAgentFtsSearch),install=part(c?.freeAgentInstallationMetadata),compare=part(c?.freeAgentExactCompare),purpose=part(c?.freeAgentPurposeSearch),
  live=part(c?.freeAgentLiveChecks),quality=part(c?.freeAgentQualitySignals),limits=c?.sharedRequestLimits,templates=part(install.templates);
 return {ok:c?.ok===true,product:String(c?.product??'').startsWith('Project Consulting Index')?'Project Consulting Index':null,source:SOURCE,free:true,
  tools:{index_full_text_search:{available:fts.configured===true,maxResults:amount(fts.maxLimit),constraints:strings(part(fts.refinement).constraints,16),
    order:part(fts.order).enabled===true?{servers:amount(part(fts.order).servers),updated:day(part(fts.order).generatedAt),method:page(part(fts.order).method)}:null},
   index_installation_metadata:{available:install.enabled===true,templateClients:strings(templates.clients,32),clientsWithoutDocumentation:strings(templates.unknownClients,32)},
   index_compare_mcp_servers:{available:compare.enabled===true,nightlySnapshot:compare.registrySnapshot===true},
   index_search_mcp_servers:{available:purpose.enabled===true,censusDate:day(purpose.sourceDate)},
   index_shortlist_mcp_servers:{available:part(c?.freeAgentStructuredShortlist).enabled===true}},
  liveChecks:{available:live.enabled===true,updated:day(live.generatedAt),endpointsChecked:amount(live.endpointsChecked),endpointsAnswered:amount(live.endpointsResponded),method:page(live.method)},
  qualitySignals:{available:quality.packageFacts==='available',updated:day(quality.packageFactsGeneratedAt),checks:strings(quality.checks,64),
   packageVersions:amount(quality.versionsObserved),repositories:amount(quality.repositoriesObserved),method:page(quality.method)},
  sharedRequestLimits:isObject(limits)&&[limits.windowSeconds,limits.indexedRoutes,limits.rankedRoutes].every(v=>amount(v)!==null)?
   {windowSeconds:limits.windowSeconds,search:limits.indexedRoutes,purposeSearch:limits.rankedRoutes}:null,
  safetyVerified:false,uptimeVerified:false,taskSuccessVerified:false};
}
const num=n=>n.toLocaleString('en-US');
export function capabilitiesText(p){
 const t=p.tools,state=x=>x.available?'available':'not available right now';
 const l=p.liveChecks,q=p.qualitySignals,s=p.sharedRequestLimits;
 return ['Project Consulting Index, what works now (free, read-only, no sign-in):',
  '- index_full_text_search: '+facts([state(t.index_full_text_search),t.index_full_text_search.maxResults?'up to '+t.index_full_text_search.maxResults+' results without a total count':null,
   t.index_full_text_search.order?.method?'order by published rules'+(t.index_full_text_search.order.servers===null?'':' over '+num(t.index_full_text_search.order.servers)+' servers')+': '+t.index_full_text_search.order.method:null,
   t.index_full_text_search.constraints.length?'constraints '+t.index_full_text_search.constraints.join(', '):null]),
  '- index_installation_metadata: '+facts([state(t.index_installation_metadata),t.index_installation_metadata.templateClients.length?'configuration for '+t.index_installation_metadata.templateClients.join(', '):null,
   t.index_installation_metadata.clientsWithoutDocumentation.length?'no public documentation to build it from: '+t.index_installation_metadata.clientsWithoutDocumentation.join(', '):null]),
  '- index_compare_mcp_servers: '+facts([state(t.index_compare_mcp_servers),t.index_compare_mcp_servers.nightlySnapshot?'reads the nightly registry snapshot':null]),
  '- index_search_mcp_servers and index_shortlist_mcp_servers: '+facts([state({available:t.index_search_mcp_servers.available&&t.index_shortlist_mcp_servers.available}),
   t.index_search_mcp_servers.censusDate?'dated catalog, census of '+t.index_search_mcp_servers.censusDate+' and registry updates':null]),
  '- Live checks: '+facts([state(l),l.endpointsChecked===null?null:num(l.endpointsChecked)+' public endpoints checked, '+num(l.endpointsAnswered??0)+' answered MCP initialize',l.updated?'updated '+l.updated:null,l.method]),
  '- Quality signals: '+facts([state(q),q.checks.length?q.checks.length+' published checks':null,q.packageVersions===null?null:num(q.packageVersions)+' package versions and '+num(q.repositories??0)+' repositories observed',q.updated?'updated '+q.updated:null,q.method]),
  s?'- Limits shared by all users, per '+Math.round(s.windowSeconds/60)+' minutes: '+num(s.search)+' requests for full-text search, comparison and installation metadata, '+num(s.purposeSearch)+' for purpose search and shortlist.':null,
  'Metadata and dated observations only: no proof of safety, uptime or task success.'].filter(Boolean).join('\n');
}
