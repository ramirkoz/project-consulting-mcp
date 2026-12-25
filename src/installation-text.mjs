// One exact server as plain text, shared by index_installation_metadata and the remote `fetch` tool:
// declared packages, remote endpoints, settings, live checks, quality facts and, on request, one client's configuration.
import {facts} from './result-text.mjs';
import {liveItemText} from './live-checks.mjs';
import {installationQualityText,packageFactLines,repositoryFactLine} from './quality-signals.mjs';
const MAX=6;
const settings=(list,label)=>{
 const all=list??[],needed=all.filter(v=>v.isRequired!==false),optional=all.length-needed.length;
 return [needed.length?label+': '+needed.map(v=>v.name+(v.isSecret?' (secret)':'')).join(', '):null,optional?'optional '+label+' not listed: '+optional:null];
};
function describePackage(p){
 const args=(p.runtimeArgumentCount??0)+(p.packageArgumentCount??0);
 return facts([[p.registryType,p.identifier,p.version,p.transport?.type?'via '+p.transport.type:null].filter(Boolean).join(' '),
  ...settings(p.environmentVariables,'settings'),args?'declares '+args+' command argument'+(args>1?'s':'')+', see the registry record':null]);
}
function describeRemote(r){
 return facts([[r.type,r.url??(r.urlTemplateDeclared?'URL template declared':null)].filter(Boolean).join(' '),...settings(r.headers,'headers')]);
}
const list=(label,items,render)=>{
 const known=(items??[]).map(render).filter(Boolean);
 return label+': '+(known.length?known.slice(0,MAX).join(' | ')+(known.length>MAX?' | and '+(known.length-MAX)+' more':''):'none declared');
};
const needsHeader=r=>(r.headers??[]).some(h=>h.isRequired===true);
function liveLines(lc,remotes){
 if(!lc)return [];
 if(lc.status==='unavailable')return ['Live checks are unavailable right now.'];
 if(lc.status==='not_observed')return remotes.length?['Live check: none'+(remotes.every(needsHeader)?', endpoints that declare required headers are not checked.':' yet for the declared remote endpoints.')]:[];
 const items=[...lc.items].sort((a,b)=>Number(b.respondedToInitialize)-Number(a.respondedToInitialize)||(a.checkedAt<b.checkedAt?1:a.checkedAt>b.checkedAt?-1:0));
 return [...items.slice(0,3).map(o=>'Live check '+o.checkedAt.slice(0,10)+' of '+o.url+': '+liveItemText(o)+'.'),
  ...(items.length>3?[items.length+' endpoints were observed.']:[]),
  'Live checks are the Index\u2019s own dated MCP handshake observations (initialize and tools/list only; no tool calls, no credentials), not uptime, security or task-success guarantees. Method: '+lc.method];
}
function qualityLines(q){
 if(!q)return [];
 return [installationQualityText(q),...packageFactLines(q).map(l=>'Package facts: '+l+'.'),...[repositoryFactLine(q)].filter(Boolean).map(l=>'Repository: '+l+'.')];
}
export function installationLines({item,liveChecks,qualitySignals}){
 return [facts([item.version?'Declared version: '+item.version:null,item.publisherStatus?'Registry status: '+item.publisherStatus:null])||null,
  list('Local packages',item.packages,describePackage),list('Remote endpoints',item.remotes,describeRemote),
  'Installation metadata retrieved from the Official MCP Registry at '+item.retrievedAt+'.',
  ...liveLines(liveChecks,item.remotes??[]),...qualityLines(qualitySignals)].filter(Boolean);
}

export const TEMPLATE_CLIENTS=Object.freeze(['claude_code','claude_desktop','claude_connector','vscode','codex','gemini_cli','cline','zed','devin']);
const words=id=>String(id).replace(/_/g,' ');
// Only the asked client's configuration stays in the result: the other eight would only cost the reader tokens.
export function onlyClient(templates,client){
 return {...templates,clients:templates.clients.filter(c=>c===client),
  options:templates.options.map(o=>({...o,templates:o.templates&&Object.hasOwn(o.templates,client)?{[client]:o.templates[client]}:null}))};
}
function templateText(o,client){
 const what=o.id+' ('+(o.kind==='package'?['local',o.registryType,o.identifier,o.version]:['remote',o.transport,o.url]).filter(Boolean).join(' ')+')';
 const t=o.templates?.[client],open=facts([o.incomplete?'incomplete: '+o.incompleteReasons.map(words).join(', '):null,o.notes.length?o.notes.map(words).join(', '):null]);
 const tail=open?'\n'+open.charAt(0).toUpperCase()+open.slice(1)+'.':'';
 if(!t||t.available!==true)return what+': no configuration for this client'+(t?.reason?' ('+words(t.reason)+')':'')+'.'+tail;
 if(t.format==='ui')return what+': '+facts([t.content?.steps,t.content?.url,t.content?.authentication?'authentication: '+words(t.content.authentication):null,
  Array.isArray(t.content?.requestHeaders)&&t.content.requestHeaders.length?'request headers: '+t.content.requestHeaders.join(', '):null])+'.'+tail;
 const paths=t.paths?' ('+Object.entries(t.paths).map(([os,p])=>os+': '+p).join('; ')+')':'';
 return what+', file '+t.file+paths+':\n'+(typeof t.content==='string'?t.content.trimEnd():JSON.stringify(t.content,null,2))+(t.cli?'\nThe same as a command: '+t.cli:'')+tail;
}
export function templateLines(templates,client){
 if(!templates)return [];
 const review='Unverified placeholders built from publisher declarations: review them and never run them automatically.';
 if(!client)return ['Configuration templates for '+templates.options.length+' declared option(s) are in the structured result. '+review+' To get one client\u2019s configuration as text, pass client: '+templates.clients.join(', ')+'.'];
 return ['Configuration for '+client+'. '+review+' '+templates.placeholders,...templates.options.map(o=>templateText(o,client)),
  ...(templates.options.length?[]:['The publisher declares no package and no remote endpoint.']),...(templates.optionsCapped?['More options are declared than shown here.']:[])];
}
