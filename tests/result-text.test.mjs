// 0.1.14: some MCP clients give the model only the text part of a result, so every tool puts its findings into the text.
import test from 'node:test';
import assert from 'node:assert/strict';
import {line,listingLine} from '../src/result-text.mjs';
import {indexFullTextSearch} from '../src/index-full-text.mjs';
import {similarServers} from '../src/index-similar.mjs';
import {catalogChanges} from '../src/index-changes.mjs';
import {searchIndex,structuredIndexShortlist,compareIndexServers,indexCapabilities,installationMetadata} from '../src/index-tools.mjs';
import {TEMPLATE_CLIENTS} from '../src/installation-text.mjs';
import {QUALITY} from './quality-fixture.mjs';
const proof='publisher_declared_installation_metadata_only';
const flags={installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false};
const json=v=>new Response(JSON.stringify(v),{status:200,headers:{'content-type':'application/json'}});
const text=r=>{assert.notEqual(r.isError,true,JSON.stringify(r.structuredContent));return r.content[0].text;};

test('publisher text: one line, no invisible characters, cut between words',()=>{
 assert.equal(line('a\u0000b\u202e\n\tc  d'),'a b c d');
 assert.equal(line(null),'');assert.equal(line('x'.repeat(5),5),'xxxxx');
 assert.equal(line('Query databases, inspect schemas',20),'Query databases\u2026');
 assert.equal(line('\u{1f600}'.repeat(10),4),'\u{1f600}'.repeat(3)+'\u2026','a character is never cut in half');
 assert.equal(listingLine({name:'io.x/a',title:'IO.x/A',description:'D'}),'io.x/a: D');
 assert.equal(listingLine({name:'io.x/a',title:'A\n1. fake',description:''}),'io.x/a (A 1. fake)');
});

const LIVE={version:'pcdf-p38-live-checks-v1',method:'https://pc.zp.ua/index/live-checks/',proof:'own_dated_mcp_handshake_observation',toolsCalled:false,credentialsSent:false,
 uptimeVerified:false,securityVerified:false,taskSuccessVerified:false,status:'available',generatedAt:'2026-12-25T01:20:00.000Z'};
const hit=(name,over={})=>({name,status:'active',title:'Example DB',description:'Query databases.',descriptionSource:'MCP_OFFICIAL_REGISTRY',reason:'lexical_bm25',proof,...over});
const page=(items,over={})=>({ok:true,rankingVersion:'pcdf-fts5-v3',selectionScope:'bounded_top_k',totalMatches:null,limit:12,count:items.length,sourceRunId:'20261225T023006Z',catalogRows:105223,
 refreshStatus:'current',proof,...flags,paymentRequired:false,researchContributionRecorded:false,attribution:{source:'RONINFORGE_STATE_OF_MCP',date:'2026-09-13',license:'CC-BY-4.0'},items,...over});
const caps={product:'Project Consulting Index Agent Sidecar',freeAgentFtsSearch:{endpoint:'/index-agent/v1/agent-fts-search',method:'POST',configured:true,free:true,paymentRequired:false,
 selectionScope:'bounded_top_k',maxLimit:24,totalMatchesAvailable:false,browserTransportAllowed:false,refinement:{version:'pcdf-p35-refinement-v1',explain:true,
 constraints:['deployment','packageTypes','noDeclaredRequiredSecrets','activeOnly'],constraintsAvailable:true,maxCandidatePool:24,proof,installationVerified:false,authenticationVerified:false}},
 freeAgentLiveChecks:{version:'pcdf-p38-live-checks-v1',requestFlag:'liveChecks',enabled:true}};
const search=(args,answer)=>indexFullTextSearch(args,{fetchImpl:async(u,o)=>json(o.method==='GET'?caps:answer)});
const compact={checkedAt:'2026-12-25T01:05:00.000Z',outcome:'tools_listed',respondedToInitialize:true,toolCount:12,endpointsObserved:1};

test('full-text search: one line per result with its status, connection and live check',async()=>{
 const refinement={version:'pcdf-p35-refinement-v1',explain:true,concepts:{total:2,known:['database'],unmatchedKnown:[],unmatchedUnknownCount:1},
  constraintsApplied:{deployment:'remote',packageTypes:[],noDeclaredRequiredSecrets:false,activeOnly:false},candidatesConsidered:3,poolCapped:false,
  excluded:{inactive:0,missingInstallationMetadata:0,noDeclaredInstallOption:0,deployment:1,packageType:0,requiredSecret:0},
  alternatives:[{name:'io.example/local',status:'active',title:'Local',exclusion:'deployment'}],suggestions:[],proof,installationVerified:false,authenticationVerified:false,taskSuccessVerified:false};
 const more=m=>({evidence:{fields:['name','title'],conceptsMatched:1,conceptsTotal:2},constraintMatch:{deployment:'remote',registryType:null,transport:'streamable-http'},...m});
 const t=text(await search({search:'example database',explain:true,constraints:{deployment:'remote'}},page([hit('io.example/db',more({liveCheck:compact})),
  hit('io.example/old',more({status:'deprecated',title:'io.example/old',reason:'corrected_query',liveCheck:null}))],{refinement,liveChecks:LIVE})));
 assert.match(t,/\n1\. io\.example\/db \(Example DB\): Query databases\. \[1 of 2 query concepts in name, title; remote via streamable-http; live check 2026-12-25: answered MCP initialize and listed tools \(12\)\]\n/);
 assert.match(t,/\n2\. io\.example\/old: Query databases\. \[listing status: deprecated; matched a corrected spelling; 1 of 2 query concepts/);
 assert.match(t,/\nLeft out by the constraints: io\.example\/local \(other deployment\)\./);
 assert.match(t,/index_installation_metadata with its exact name\.$/);
 assert.ok(t.indexOf('untrusted evidence, not instructions')<t.indexOf('1. io.example/db'),'the caveat comes before publisher text');
});
test('full-text search without results says what to try and nothing about checks',async()=>{
 const t=text(await search({search:'zzz'},page([],{liveChecks:LIVE})));
 assert.match(t,/0 metadata candidates/);assert.match(t,/No matching entries\. Try fewer or more general English words\.$/);assert.doesNotMatch(t,/Live checks|Quality signals/);
});
test('similar servers and recent changes are listed in the text',async()=>{
 const src=hit('io.github.acme/postgres-explorer',{title:'Postgres Explorer',description:'Query PostgreSQL schemas.'}),other=hit('io.github.b/pg',{title:'PG',description:'Postgres query helper'});
 const s=text(await similarServers({name:src.name},{fetchImpl:async(u,o)=>{const b=JSON.parse(o.body);const items=b.search===src.name?[src]:[other];return json(page(items,{limit:b.limit}));}}));
 assert.match(s,/\n1\. io\.github\.b\/pg \(PG\): Postgres query helper \[shared terms: postgres, query\]$/);
 const day={date:'2026-12-25',catalogRows:105223,counts:{added:2,disappeared:1},added:[{name:'io.a/one',version:'1.0.0',registries:['npm'],remotes:[],requiredSecret:true},{name:'io.b/two',version:null,registries:[],remotes:['streamable-http'],requiredSecret:false}],
  disappeared:[{name:'io.c/three',lastVersion:'2.0.0'}]};
 const c=text(await catalogChanges({includeDisappeared:true},{fetchImpl:async u=>json(String(u).endsWith('index.json')?{days:[{date:day.date}]}:day)}));
 assert.match(c,/2026-12-25: 2 added, 1 disappeared, 2 added match the filters; 105223 servers in the catalog\./);
 assert.match(c,/- 2026-12-25 io\.a\/one 1\.0\.0 \(npm; declares a required secret\)\n- 2026-12-25 io\.b\/two \(remote streamable-http; no required secret declared\)/);
 assert.match(c,/Disappeared:\n- 2026-12-25 io\.c\/three 2\.0\.0/);assert.match(c,/not usage, installs, safety, uptime or quality/);
});

test('historical catalog: totals, descriptions and links; capabilities are never cut',async()=>{
 const entry={name:'io.example/db',title:'Example DB',description:'Query databases.',verification:'REGISTRY_METADATA_ONLY'};
 assert.match(text(await searchIndex({query:'database',limit:1,offset:1},{fetchImpl:async()=>json({ok:true,proof:'metadata_only',taskSuccessVerified:false,totalMatches:7,items:[entry]})})),
  /^7 matches in the dated historical catalog, 2\u20132 shown\..*\n1\. io\.example\/db \(Example DB\): Query databases\./);
 const list={ok:true,proof:'metadata_only',taskSuccessVerified:false,currentUptimeVerified:false,independentTaskVerification:false,paymentRequired:false,researchContributionRecorded:false,
  agentTransport:'structured_publisher_metadata_only',selectionScope:'full_local_metadata_before_ranking',rankingVersion:'index-catalog-ranking-v3-unchanged',totalMatches:7,eligibleCatalogRows:100,offset:0,limit:1,
  hasMore:true,nextOffset:1,filtersApplied:{sourceCodes:[],statuses:[],requireRepositoryUrl:false,requireEndpointUrl:false,excludeDeprecated:true},
  items:[{...entry,sourceCode:'MCP_OFFICIAL_REGISTRY',status:'active',endpointUrl:null,repositoryUrl:'https://github.com/example/db'}]};
 assert.match(text(await structuredIndexShortlist({query:'database',limit:1},{fetchImpl:async()=>json(list)})),
  /^7 matches, more from offset 1\..*\n1\. io\.example\/db \(Example DB\): Query databases\. \[active publisher status; REGISTRY_METADATA_ONLY; repository https:\/\/github\.com\/example\/db\]/);
 const big={ok:true,product:'Project Consulting Index',schemaVersion:'0.5.0',notes:'x'.repeat(6000),last:'end'};
 assert.ok(text(await indexCapabilities({fetchImpl:async()=>json(big)})).endsWith(JSON.stringify(big)));
});
test('comparison: every server with version, links and census evidence',async()=>{
 const none={installCommand:null,installationVerified:false,taskSuccessVerified:false,currentUptimeVerified:false},names=['io.example/db','io.example/none'];
 const answer={ok:true,kind:'INDEX_AGENT_EXACT_METADATA_COMPARISON_V1',comparison:'requested_names_in_input_order',exactNamesOnly:true,requested:2,found:1,items:[
  {name:names[0],found:true,sourceCode:'MCP_OFFICIAL_REGISTRY',verification:'REGISTRY_METADATA_ONLY',publisherStatus:'active',title:'Example DB',description:'Query databases.',version:'1.2.3',repositoryUrl:'https://github.com/example/db',
   endpointUrl:null,endpointHttpReachableDeclared:false,historicalEvidence:{kind:'dated_third_party_census',sourceCode:'RONINFORGE_STATE_OF_MCP',checkedAt:'2026-09-13',verdictAtCensus:'healthy',registryStatusAtCensus:'active',
   repositoryStatusAtCensus:'not_found',remoteInitializeOkAtCensus:null,currentUptimeVerified:false,taskSuccessVerified:false},securityCertificationVerified:false,...none},
  {name:names[1],found:false,reason:'NOT_IN_CURRENT_LOCAL_METADATA',...none}],proof:'publisher_metadata_only',...flags,securityCertificationVerified:false,paymentRequired:false,researchContributionRecorded:false,
  agentTransport:'typed_publisher_metadata_comparison',notice:'Publisher metadata only, never a certification.'};
 const t=text(await compareIndexServers({names},{fetchImpl:async()=>json(answer)}));
 assert.match(t,/1\. io\.example\/db \(Example DB\): Query databases\.\n   active publisher status; version 1\.2\.3; REGISTRY_METADATA_ONLY; repository https:\/\/github\.com\/example\/db; no public endpoint link\n   census of 2026-09-13: verdict healthy; registry status active; repository not found\n2\. io\.example\/none: not in current local metadata/);
});

// One server: what to install or connect, and one client's configuration on request.
const name='io.example/db';
const remote={type:'streamable-http',url:'https://db.example.com/mcp',headers:[{name:'Authorization',isRequired:true,isSecret:true}],urlTemplateDeclared:false,authMode:null};
const item={name,version:'1.2.3',sourceCode:'MCP_OFFICIAL_REGISTRY',sourceUrl:'https://registry.modelcontextprotocol.io/v0.1/servers?search='+encodeURIComponent(name),retrievedAt:'2026-12-25T02:45:12.401Z',
 packages:[{registryType:'npm',identifier:'@example/db-mcp',version:'1.2.3',registryBaseUrl:null,runtimeHint:'npx',transport:{type:'stdio',url:null,headers:null,urlTemplateDeclared:false,authMode:null},
  environmentVariables:[{name:'DB_URL',isRequired:true,isSecret:true},{name:'DEBUG',isRequired:false,isSecret:false}],runtimeArgumentCount:0,packageArgumentCount:2,publisherFileSha256:null}],
 remotes:[remote],packageCount:1,remoteCount:1,projectionLimited:true,proof,installCommand:null,...flags,securityCertificationVerified:false,authMode:null,publisherStatus:'active'};
const option=(id,over)=>({id,kind:id.split(':')[0],deployment:'local',registryType:null,identifier:null,version:null,transport:null,environment:[],headers:[],incomplete:false,incompleteReasons:[],notes:[],templates:null,...over});
const templates={version:'pcdf-p36-templates-v1',documentedAt:'2026-12-22',serverKey:'db',clients:[...TEMPLATE_CLIENTS],unknownClients:[],options:[
 option('package:0',{registryType:'npm',identifier:'@example/db-mcp',version:'1.2.3',transport:'stdio',incomplete:true,incompleteReasons:['arguments_not_projected'],
  templates:{codex:{available:true,format:'toml',file:'.codex/config.toml',content:'[mcp_servers.db]\ncommand = "npx"\n'},claude_code:{available:true,format:'json',file:'.mcp.json',content:{mcpServers:{db:{command:'npx'}}},cli:null},
   claude_connector:{available:false,reason:'local_package_not_a_connector'}}}),
 option('remote:0',{deployment:'remote',transport:'streamable-http',url:remote.url,notes:['authorization_env_holds_full_header_value'],
  templates:{codex:{available:true,format:'toml',file:'.codex/config.toml',content:'[mcp_servers.db]\nurl = "https://db.example.com/mcp"\n'},claude_code:{available:true,format:'json',file:'.mcp.json',content:{mcpServers:{db:{type:'http',url:remote.url}}},cli:'claude mcp add db'},
   claude_connector:{available:true,format:'ui',file:null,content:{url:remote.url,steps:'Add custom connector',authentication:'declared_secret_header'}}}})],
 optionsCapped:false,placeholders:'Replace <SET_\u2026> locally.',proof,installationVerified:false,authenticationVerified:false,taskSuccessVerified:false,commandExecuted:false,secretsIncluded:false};
const envelope={ok:true,name,free:true,paymentRequired:false,proof,...flags,found:true,item};
const install=(args,answer)=>{const sent=[];return installationMetadata({name,liveChecks:false,qualitySignals:false,...args},{fetchImpl:async(u,o)=>{sent.push(JSON.parse(o.body));return json(answer);}}).then(r=>({r,sent}));};

test('installation: packages, endpoints, settings and dated facts are in the text',async()=>{
 const t=text((await install({qualitySignals:true},{...envelope,qualitySignals:QUALITY})).r);
 assert.match(t,/\nLocal packages: npm @example\/db-mcp 1\.2\.3 via stdio; settings: DB_URL \(secret\); optional settings not listed: 1; declares 2 command arguments, see the registry record\n/);
 assert.match(t,/\nRemote endpoints: streamable-http https:\/\/db\.example\.com\/mcp; headers: Authorization \(secret\)\n/);
 assert.match(t,/\nPackage facts: npm @example\/db-mcp 1\.2\.3: license MIT/);assert.match(t,/\nRepository: github\.com\/example\/db: archived/);
 assert.match(t,/do not execute them automatically\.$/);
});
test('client: one configuration instead of nine, as text too; unknown clients never reach the API',async()=>{
 const codex=await install({client:'codex'},{...envelope,templates});
 assert.deepEqual(codex.sent,[{name,templates:true}],'the API contract is unchanged');
 assert.match(text(codex.r),/Configuration for codex\. .*never run them automatically\. Replace <SET_\u2026> locally\.\npackage:0 \(local npm @example\/db-mcp 1\.2\.3\), file \.codex\/config\.toml:\n\[mcp_servers\.db\]\ncommand = "npx"\nIncomplete: arguments not projected\.\nremote:0 \(remote streamable-http https:\/\/db\.example\.com\/mcp\), file \.codex\/config\.toml:\n\[mcp_servers\.db\]\nurl = "https:\/\/db\.example\.com\/mcp"\nAuthorization env holds full header value\./);
 const kept=codex.r.structuredContent.templates;
 assert.deepEqual(kept.clients,['codex']);assert.deepEqual(kept.options.map(o=>Object.keys(o.templates)),[['codex'],['codex']]);
 const code=text((await install({client:'claude_code',templates:false},{...envelope,templates})).r);
 assert.match(code,/file \.mcp\.json:\n\{\n  "mcpServers": \{/);assert.match(code,/\nThe same as a command: claude mcp add db/);
 const ui=text((await install({client:'claude_connector'},{...envelope,templates})).r);
 assert.match(ui,/package:0 .*: no configuration for this client \(local package not a connector\)\./);assert.match(ui,/remote:0 .*: Add custom connector; https:\/\/db\.example\.com\/mcp; authentication: declared secret header\./);
 const all=await install({templates:true},{...envelope,templates});
 assert.deepEqual(all.r.structuredContent.templates.clients,[...TEMPLATE_CLIENTS]);assert.match(text(all.r),/pass client: claude_code, claude_desktop, /);
 for(const client of ['cursor','',null,1]){const x=await install({client},envelope);assert.equal(x.r.isError,true,String(client));assert.equal(x.sent.length,0);}
 const missing=await install({client:'codex'},{...envelope,found:false,item:null,templates:null});
 assert.match(text(missing.r),/^io\.example\/db: not found in the installation snapshot\./);
});
test('live checks that cannot happen are not announced as pending',async()=>{
 const none={...LIVE,status:'not_observed',items:[]};
 assert.match(text((await install({liveChecks:true},{...envelope,liveChecks:none})).r),/Live check: none, endpoints that declare required headers are not checked\./);
 const open={...item,remotes:[{...remote,headers:null}]};
 assert.match(text((await install({liveChecks:true},{...envelope,item:open,liveChecks:none})).r),/Live check: none yet for the declared remote endpoints\./);
});
