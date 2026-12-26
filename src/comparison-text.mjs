// One compared server as text: the same facts as in the structured result, short enough to read four of them side by side.
import {facts,line} from './result-text.mjs';
import {qualitySummaryText} from './quality-signals.mjs';
import {resultLiveText} from './live-checks.mjs';
const settings=r=>{
 const secret=new Set(r.secretSettings),more=r.secretSettings.filter(n=>!r.requiredSettings.includes(n));
 return [r.requiredSettings.length?'requires '+r.requiredSettings.map(n=>n+(secret.has(n)?' (secret)':'')).join(', '):null,more.length?'accepts secret '+more.join(', '):null];
};
const words=parts=>parts.filter(Boolean).join(' ');
const list=(label,items,total,render)=>label+': '+(items.length?items.map(render).join(' | ')+(total>items.length?' | and '+(total-items.length)+' more':''):'none declared');
const census=h=>h?facts(['census of '+h.checkedAt+': verdict '+(h.verdictAtCensus??'unknown'),h.registryStatusAtCensus?'registry status '+h.registryStatusAtCensus:null,
 h.repositoryStatusAtCensus?'repository '+h.repositoryStatusAtCensus.replace(/_/g,' '):null,
 h.remoteInitializeOkAtCensus===null?null:'remote endpoints that answered initialize: '+h.remoteInitializeOkAtCensus]):null;
function repository(url,r){
 if(!url)return 'no public repository link';
 return 'repository '+url+(r?.public===false?' (not public or not found)':r?.archived?' (archived)':'')+(r?.pushedAt?', last push '+r.pushedAt.slice(0,10):'')+(r?.movedTo?', now at '+r.movedTo:'');
}
export function comparisonLines(x){
 const d=x.details,licenses=(d?.licenses??[]).filter(l=>l!=='non-standard');
 const main=facts([(d?.publisherStatus??x.publisherStatus)+' publisher status',x.version?'version '+line(x.version,60)+(d?.releasedAt?' released '+d.releasedAt.slice(0,10):''):null,
  d?null:x.verification,licenses.length?'license '+licenses.join(', '):null,repository(x.repositoryUrl,d?.repository),d||x.endpointUrl?null:'no public endpoint link',!d&&x.endpointUrl?'endpoint '+x.endpointUrl:null]);
 return [main,...(d?[
  list('Packages',d.packages,d.packageCount,p=>facts([words([p.registryType,p.identifier,p.version,p.transport?'via '+p.transport:null]),...settings(p)])),
  list('Remote endpoints',d.remotes,d.remoteCount,r=>facts([words([r.type,r.url??'URL template declared']),...settings(r)])),
  facts([d.quality?'Quality checks: '+qualitySummaryText(d.quality):null,d.liveCheck?resultLiveText(d.liveCheck):null])]:[]),census(x.historicalEvidence),x.page?'Page: '+x.page:null].filter(Boolean);
}
