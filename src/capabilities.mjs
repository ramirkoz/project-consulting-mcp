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
const pageOf=(v,mark,to)=>{const address=page(v);return address?.endsWith(mark)?address.slice(0,-mark.length)+to:null;};
export function capabilitiesProjection(c){
 const fts=part(c?.freeAgentFtsSearch),similar=part(c?.freeAgentSimilarServers),install=part(c?.freeAgentInstallationMetadata),compare=part(c?.freeAgentExactCompare),purpose=part(c?.freeAgentPurposeSearch),
  live=part(c?.freeAgentLiveChecks),quality=part(c?.freeAgentQualitySignals),limits=c?.sharedRequestLimits,templates=part(install.templates),paging=part(fts.paging),
  nightly=purpose.searchType==='published_order_over_the_nightly_catalog',scope=part(fts.refinement).constraintScope;
 return {ok:c?.ok===true,product:String(c?.product??'').startsWith('Project Consulting Index')?'Project Consulting Index':null,source:SOURCE,free:true,
  tools:{index_full_text_search:{available:fts.configured===true,maxResults:amount(fts.maxLimit),totalCountAndPages:paging.available===true,maxOffset:paging.available===true?amount(paging.maxOffset):null,
    constraints:strings(part(fts.refinement).constraints,16),constraintsOverWholeCatalog:scope==='whole_catalog',
    order:part(fts.order).enabled===true?{servers:amount(part(fts.order).servers),updated:day(part(fts.order).generatedAt),method:page(part(fts.order).method)}:null},
   index_installation_metadata:{available:install.enabled===true,templateClients:strings(templates.clients,32),clientsWithoutDocumentation:strings(templates.unknownClients,32)},
   index_compare_mcp_servers:{available:compare.enabled===true,nightlySnapshot:compare.registrySnapshot===true},
   index_search_mcp_servers:{available:purpose.enabled===true,catalogDate:nightly?day(purpose.sourceDate):null,censusDate:nightly?null:day(purpose.sourceDate)},
   index_shortlist_mcp_servers:{available:part(c?.freeAgentStructuredShortlist).enabled===true},
   index_similar_servers:{available:similar.enabled===true,method:page(similar.rule)}},
  liveChecks:{available:live.enabled===true,updated:day(live.generatedAt),endpointsChecked:amount(live.endpointsChecked),endpointsAnswered:amount(live.endpointsResponded),method:page(live.method)},
  qualitySignals:{available:quality.packageFacts==='available',updated:day(quality.packageFactsGeneratedAt),checks:strings(quality.checks,64),
   packageVersions:amount(quality.versionsObserved),repositories:amount(quality.repositoriesObserved),method:page(quality.method)},
  pages:{servers:pageOf(part(c?.freeAgentServerPages).address,'<name>/','{name}/'),topics:pageOf(part(c?.freeAgentTopicPages).address,'<topic>/',''),
   newByTopic:pageOf(part(c?.freeAgentTopicPages).feed,'<topic>/feed.xml','{topic}/feed.xml')},
  sharedRequestLimits:isObject(limits)&&[limits.windowSeconds,limits.indexedRoutes,limits.rankedRoutes].every(v=>amount(v)!==null)?
   {windowSeconds:limits.windowSeconds,search:limits.indexedRoutes,purposeSearch:limits.rankedRoutes}:null,
  safetyVerified:false,uptimeVerified:false,taskSuccessVerified:false};
}
const num=n=>n.toLocaleString('en-US');
export function capabilitiesText(p){
 const t=p.tools,state=x=>x.available?'available':'not available right now';
 const l=p.liveChecks,q=p.qualitySignals,s=p.sharedRequestLimits;
 return ['Project Consulting Index, what works now (free, read-only, no sign-in):',
  '- index_full_text_search: '+facts([state(t.index_full_text_search),t.index_full_text_search.maxResults?'up to '+t.index_full_text_search.maxResults+' results'+(t.index_full_text_search.totalCountAndPages?' a page, with a total count and further pages':' without a total count'):null,
   t.index_full_text_search.order?.method?'order by published rules'+(t.index_full_text_search.order.servers===null?'':' over '+num(t.index_full_text_search.order.servers)+' servers')+': '+t.index_full_text_search.order.method:null,
   t.index_full_text_search.constraints.length?'constraints '+t.index_full_text_search.constraints.join(', ')+(t.index_full_text_search.constraintsOverWholeCatalog?' over the whole catalog':''):null]),
  '- index_installation_metadata: '+facts([state(t.index_installation_metadata),t.index_installation_metadata.templateClients.length?'configuration for '+t.index_installation_metadata.templateClients.join(', '):null,
   t.index_installation_metadata.clientsWithoutDocumentation.length?'no public documentation to build it from: '+t.index_installation_metadata.clientsWithoutDocumentation.join(', '):null]),
  '- index_compare_mcp_servers: '+facts([state(t.index_compare_mcp_servers),t.index_compare_mcp_servers.nightlySnapshot?'reads the nightly registry snapshot':null]),
  '- index_search_mcp_servers and index_shortlist_mcp_servers: '+facts([state({available:t.index_search_mcp_servers.available&&t.index_shortlist_mcp_servers.available}),
   t.index_search_mcp_servers.catalogDate?'the same nightly catalog in the same order, of '+t.index_search_mcp_servers.catalogDate:null,
   t.index_search_mcp_servers.censusDate?'dated catalog, census of '+t.index_search_mcp_servers.censusDate+' and registry updates':null]),
  '- index_similar_servers: '+facts([state(t.index_similar_servers),t.index_similar_servers.method?'by published rules: '+t.index_similar_servers.method:null]),
  '- Live checks: '+facts([state(l),l.endpointsChecked===null?null:num(l.endpointsChecked)+' public endpoints checked, '+num(l.endpointsAnswered??0)+' answered MCP initialize',l.updated?'updated '+l.updated:null,l.method]),
  '- Quality signals: '+facts([state(q),q.checks.length?q.checks.length+' published checks':null,q.packageVersions===null?null:num(q.packageVersions)+' package versions and '+num(q.repositories??0)+' repositories observed',q.updated?'updated '+q.updated:null,q.method]),
  p.pages.servers||p.pages.topics?'- Pages of the website with the same facts (data.json after an address gives them to programs): '+facts([p.pages.servers?'one server '+p.pages.servers:null,p.pages.topics?'servers by topic '+p.pages.topics:null,p.pages.newByTopic?'Atom feed of the new servers of a topic '+p.pages.newByTopic:null]):null,
  s?'- Limits shared by all users, per '+Math.round(s.windowSeconds/60)+' minutes: '+num(s.search)+' requests for full-text search, comparison and installation metadata, '+num(s.purposeSearch)+' for purpose search, shortlist and similar servers.':null,
  'Metadata and dated observations only: no proof of safety, uptime or task success.'].filter(Boolean).join('\n');
}
