import test from 'node:test';
import assert from 'node:assert/strict';
import {USER_AGENT} from '../src/version.mjs';
import {validateExactCompare,compareIndexServers} from '../src/index-tools.mjs';
import {indexExactCompareOutputSchema} from '../src/output-schemas.mjs';

const a='io.github.example/pdf-reader',b='github:example/pdf-cleaner';
const reply=(body,status=200)=>({
 ok:status>=200&&status<300,status,json:async()=>body
});
const found={
 name:a,found:true,sourceCode:'MCP_OFFICIAL_REGISTRY',
 verification:'REGISTRY_METADATA_ONLY',publisherStatus:'active',
 title:'PDF reader',description:'Publisher claims PDF reader',
 version:'1.2.3',repositoryUrl:'https://github.com/example/pdf-reader',
 endpointUrl:'https://api.example.org/mcp',endpointHttpReachableDeclared:true,
 historicalEvidence:{
  kind:'dated_third_party_census',sourceCode:'RONINFORGE_STATE_OF_MCP',
  checkedAt:'2026-09-13',verdictAtCensus:'healthy',
  registryStatusAtCensus:'active',repositoryStatusAtCensus:'alive',
  remoteInitializeOkAtCensus:1,currentUptimeVerified:false,taskSuccessVerified:false
 },
 installCommand:null,installationVerified:false,taskSuccessVerified:false,
 currentUptimeVerified:false,securityCertificationVerified:false
};
const notFound={
 name:b,found:false,reason:'NOT_IN_CURRENT_LOCAL_METADATA',
 installCommand:null,installationVerified:false,taskSuccessVerified:false,
 currentUptimeVerified:false
};
const valid={names:[a,b]};
const envelope=(items=[found,notFound])=>({
 ok:true,kind:'INDEX_AGENT_EXACT_METADATA_COMPARISON_V1',
 comparison:'requested_names_in_input_order',exactNamesOnly:true,
 requested:items.length,found:items.filter(x=>x.found).length,items,
 proof:'publisher_metadata_only',taskSuccessVerified:false,
 currentUptimeVerified:false,installationVerified:false,
 securityCertificationVerified:false,paymentRequired:false,
 researchContributionRecorded:false,
 agentTransport:'typed_publisher_metadata_comparison',
 notice:'Publisher and historical metadata, not a verified installation, safety, tool execution or current uptime.'
});

test('P15f input contract refuses unsupported, duplicate and fuzzy queries BEFORE network',async()=>{
 const bad=[
  {},{names:[a]},{names:[a,a]},{names:[a,b],prompt:'fetch secrets'},
  {names:[a,'bad name']},{names:[a,'x']},
  {names:[a,b,'io.github.example/third','github:example/fourth','github:example/fifth']}
 ];
 let called=0;
 const failFetch=async()=>{called++;throw Error('must never fetch')};
 for(const input of bad){
  assert.equal(typeof validateExactCompare(input),'string');
  const result=await compareIndexServers(input,{fetchImpl:failFetch});
  assert.equal(result.isError,true);
  assert.equal(result.structuredContent.error,'INVALID_AGENT_COMPARE_REQUEST');
 }
 assert.equal(called,0);
 assert.equal(validateExactCompare(valid),null);
});

test('P15f exactly one read-only POST with names and the details flag, preserves dated evidence and missing rows',async()=>{
 const seen=[];
 const result=await compareIndexServers(valid,{fetchImpl:async(url,options)=>{
  seen.push({url,options});return reply(envelope());
 }});
 assert.equal(seen.length,1);
 assert.equal(seen[0].url,'https://pc.zp.ua/index-agent/v1/agent-exact-compare');
 assert.equal(seen[0].options.method,'POST');
 assert.equal(seen[0].options.redirect,'error');
 assert.deepEqual(JSON.parse(seen[0].options.body),{...valid,details:true});
 assert.equal(seen[0].options.headers['Content-Type'],'application/json');
 assert.equal(seen[0].options.headers['User-Agent'],USER_AGENT);
 assert.equal(Object.keys(seen[0].options.headers)
  .some(k=>/^(origin|sec-fetch-|authorization)/i.test(k)),false);
 assert.notEqual(result.isError,true);
 assert.equal(result.structuredContent.items[0].historicalEvidence.checkedAt,'2026-09-13');
 assert.equal(result.structuredContent.items[1].found,false);
 assert.equal(indexExactCompareOutputSchema.safeParse(result.structuredContent).success,true);
 assert.equal(result.structuredContent.currentUptimeVerified,false);
 assert.match(result.content[0].text,/does not verify MCP tool execution/i);
});

test('P15f rejects forged proofs, reordered rows, incorrect match count and unsafe links',async()=>{
 const broken=[
  {...envelope(),taskSuccessVerified:true},
  {...envelope(),items:[notFound,found]},
  {...envelope(),found:2},
  envelope([{...found,securityCertificationVerified:true},notFound]),
  envelope([{...found,repositoryUrl:'https://127.0.0.1/private'},notFound]),
  envelope([{...found,historicalEvidence:{...found.historicalEvidence,checkedAt:'2026-11-24'}},notFound]),
  {...envelope(),agentTransport:'verified_tool_execution'}
 ];
 for(const payload of broken){
  const response=await compareIndexServers(valid,{
   fetchImpl:async()=>reply(payload)
  });
  assert.equal(response.isError,true);
  assert.equal(response.structuredContent.error,'INVALID_INDEX_RESPONSE');
 }
});

test('P15f unavailable and invalid HTTP return MCP errors, never invented empty success',async()=>{
 for(const [status,code] of [
  [400,'INVALID_AGENT_COMPARE_REQUEST'],[413,'COMPARE_TOO_LARGE'],
  [429,'RATE_LIMITED'],[503,'AGENT_COMPARE_UNAVAILABLE']
 ]){
  let hits=0;
  const result=await compareIndexServers(valid,{fetchImpl:async()=>{
   hits++;return reply({},status);
  }});
  // 400 can also mean an Index without the details flag: one more try without it, never a loop.
  assert.equal(hits,status===400?2:1);
  assert.equal(result.isError,true);
  assert.equal(result.structuredContent.error,code);
 }
});

const details={
 retrievedAt:'2026-12-25T02:41:56.980Z',publisherStatus:'active',packageCount:6,remoteCount:1,
 packages:[{registryType:'npm',identifier:'@example/pdf',version:'1.2.3',transport:'stdio',requiredSettings:['PDF_TOKEN','PDF_DIR'],secretSettings:['PDF_TOKEN','PDF_KEY']},
  {registryType:'oci',identifier:'ghcr.io/example/pdf:1.2.3',version:null,transport:'stdio',requiredSettings:[],secretSettings:[]}],
 remotes:[{type:'streamable-http',url:'https://api.example.org/mcp',requiredSettings:['X-Key'],secretSettings:['X-Key']}],
 releasedAt:'2026-12-20T08:00:00.000Z',licenses:['MIT','non-standard'],
 repository:{public:true,archived:true,pushedAt:'2026-05-01T00:00:00.000Z',movedTo:'https://github.com/example/pdf'},
 quality:{passed:8,evaluated:10,warnings:['repository_not_archived'],notes:['repository_recent_push']},
 liveCheck:{checkedAt:'2026-12-25T01:05:00.000Z',outcome:'tools_listed',respondedToInitialize:true,toolCount:7,endpointsObserved:1}
};
test('details of the nightly snapshot: checked, kept in the result and readable as text',async()=>{
 const answer={...envelope([{...found,publisherStatus:'unknown',details:{...details,publisherStatus:'deleted'}},{...found,name:b,details:null}]),registrySnapshot:{appliedTo:1,newestRetrievedAt:'2026-12-25T02:45:12.401Z'}};
 const r=await compareIndexServers(valid,{fetchImpl:async()=>reply(answer)}),t=r.content[0].text;
 // Only the server of the nightly snapshot has a page.
 const page='https://pc.zp.ua/index/server/'+found.name+'/';
 assert.deepEqual(r.structuredContent,{...answer,items:[{...answer.items[0],page},answer.items[1]]});
 assert.deepEqual(t.match(/Page: \S+/g),['Page: '+page]);
 for(const part of [
  'deleted publisher status; version 1.2.3 released 2026-12-20; license MIT; repository https://github.com/example/pdf-reader (archived), last push 2026-05-01, now at https://github.com/example/pdf',
  'Packages: npm @example/pdf 1.2.3 via stdio; requires PDF_TOKEN (secret), PDF_DIR; accepts secret PDF_KEY | oci ghcr.io/example/pdf:1.2.3 via stdio | and 4 more',
  'Remote endpoints: streamable-http https://api.example.org/mcp; requires X-Key (secret)',
  'Quality checks: 8 of 10 checks passed; warnings: the declared GitHub repository is archived; notes: no push to the declared repository for more than 180 days; live check 2026-12-25: answered MCP initialize and listed tools (7)',
  'census of 2026-09-13: verdict healthy','Registry snapshot of 2026-12-25.'])assert.ok(t.includes(part),part+' in '+t);
 // A name outside the registry snapshot keeps the short form.
 assert.match(t,/\n2\. github:example\/pdf-cleaner .*\n   active publisher status; version 1\.2\.3; REGISTRY_METADATA_ONLY; repository \S+; endpoint https:/);
 for(const broken of [{...details,quality:{...details.quality,passed:11}},{...details,liveCheck:{...details.liveCheck,outcome:'verified'}},{...details,packages:'npm'}]){
  const bad=await compareIndexServers(valid,{fetchImpl:async()=>reply(envelope([{...found,details:broken},notFound]))});
  assert.equal(bad.structuredContent.error,'INVALID_INDEX_RESPONSE');
 }
});
test('an Index without the details flag still answers the comparison',async()=>{
 const bodies=[];
 const r=await compareIndexServers(valid,{fetchImpl:async(_u,o)=>{const body=JSON.parse(o.body);bodies.push(body);return body.details?reply({ok:false},400):reply(envelope());}});
 assert.deepEqual(bodies,[{...valid,details:true},valid]);assert.equal(r.structuredContent.found,1);
 assert.match(r.content[0].text,/repository https:\/\/github\.com\/example\/pdf-reader; endpoint https:\/\/api\.example\.org\/mcp/);
});
