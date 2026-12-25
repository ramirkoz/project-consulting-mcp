// 0.1.17: the published order of full-text results. Every result says why it stands where it stands; an Index without these
// facts, or with a changed shape of them, still answers the search itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as z from 'zod/v4';
import {indexFullTextSearch,indexFullTextOutputSchema} from '../src/index-full-text.mjs';
import {similarServers} from '../src/index-similar.mjs';
import {capabilitiesProjection,capabilitiesText} from '../src/capabilities.mjs';
import {indexCapabilitiesOutputSchema} from '../src/output-schemas.mjs';
import {TOOL_DESCRIPTIONS} from '../src/tool-descriptions.mjs';
const proof='publisher_declared_installation_metadata_only',METHOD='https://pc.zp.ua/index/ranking/';
const refinement={version:'pcdf-p35-refinement-v1',explain:true,constraints:['deployment','packageTypes','noDeclaredRequiredSecrets','activeOnly'],
 constraintsAvailable:true,maxCandidatePool:24,proof,installationVerified:false,authenticationVerified:false};
const caps={product:'Project Consulting Index Agent Sidecar',freeAgentFtsSearch:{endpoint:'/index-agent/v1/agent-fts-search',method:'POST',configured:true,free:true,
 paymentRequired:false,selectionScope:'bounded_top_k',maxLimit:24,totalMatchesAvailable:false,browserTransportAllowed:false,refinement}};
const why=(o={})=>({matched:['name','description'],matchedTools:[],publisherNameAsked:false,ownRepositoryStars:null,serversSharingRepository:null,fault:null,...o});
const it=(name,orderedBy)=>({name,status:'active',title:'T',description:'D',descriptionSource:'MCP_OFFICIAL_REGISTRY',reason:'lexical_bm25',proof,...(orderedBy?{orderedBy}:{})});
const order={version:'pcdf-p44-order-v1',method:METHOD,catalogGeneratedAt:'2026-12-25T04:10:00.000Z'};
const answer=(items,extra={})=>({ok:true,rankingVersion:'pcdf-fts5-v3',selectionScope:'bounded_top_k',totalMatches:null,limit:12,count:items.length,sourceRunId:'20261225T023010Z',
 catalogRows:105223,refreshStatus:'current',proof,installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,
 attribution:{source:'RONINFORGE_STATE_OF_MCP',date:'2026-09-13',license:'CC-BY-4.0'},items,...extra});
const json=v=>new Response(JSON.stringify(v),{status:200,headers:{'Content-Type':'application/json'}});
const run=async(value,input={search:'notion'})=>{const r=[json(caps),json(value)];const x=await indexFullTextSearch(input,{fetchImpl:async()=>r.shift()});assert.notEqual(x.isError,true,JSON.stringify(x.structuredContent));return x;};
const items=()=>[it('com.notion/mcp',why({publisherNameAsked:true,matchedTools:['notion-search','notion-fetch']})),it('io.example/a',why({ownRepositoryStars:12345,serversSharingRepository:1,fault:'repository_archived'})),it('io.example/b',why({ownRepositoryStars:1}))];

test('the facts behind each place reach the structured result and the text',async()=>{
 const r=await run(answer(items(),{order})),lines=r.content[0].text.split('\n');
 assert.deepEqual(r.structuredContent.order,order);assert.deepEqual(r.structuredContent.items.map(x=>x.orderedBy),items().map(x=>x.orderedBy));
 assert.ok(lines[0].includes('Ordered by published rules, no paid places: '+METHOD));
 assert.match(lines[1],/^1\. com\.notion\/mcp .*\[publisher has the name asked for; matching tools: notion-search, notion-fetch\]$/);
 assert.match(lines[2],/\[own repository: 12,345 stars\]$/);assert.match(lines[3],/\[own repository: 1 star\]$/);
});
test('an Index without the facts, or with another shape of them, answers the search itself',async()=>{
 const plain=await run(answer([it('io.example/a')]));
 assert.ok(!('order' in plain.structuredContent)&&!('orderedBy' in plain.structuredContent.items[0]));assert.doesNotMatch(plain.content[0].text,/Ordered by/);
 const bad=[answer(items(),{order:{...order,method:'https://example.com/rules/'}}),answer(items()),answer([...items(),it('io.example/c')],{order}),
  answer([it('io.example/a',why({ownRepositoryStars:'many'}))],{order}),answer([it('io.example/a',why({matchedTools:['two words']}))],{order}),answer([it('io.example/a',why({fault:'<b>'}))],{order})];
 for(const value of bad){
  const r=await run(value);assert.equal(r.structuredContent.count,value.items.length);
  assert.ok(!('order' in r.structuredContent)&&r.structuredContent.items.every(x=>!('orderedBy' in x)),JSON.stringify(value.order)+JSON.stringify(value.items.at(-1)));
 }
 // A field, a fault or a fact the Index adds later does not break this version.
 const later=await run(answer([it('io.example/a',{...why({matched:['name','vendor_docs'],fault:'package_removed'}),newFact:1})],{order:{...order,version:'pcdf-p51-order-v2'}}));
 assert.equal(later.structuredContent.items[0].orderedBy.fault,'package_removed');assert.equal(later.structuredContent.order.version,'pcdf-p51-order-v2');
});
test('a word that stands in no listing is said, with results and without',async()=>{
 const some=await run(answer(items(),{order:{...order,wordsInNoListing:1}}),{search:'acmecorp crm'});
 assert.equal(some.structuredContent.order.wordsInNoListing,1);assert.match(some.content[0].text.split('\n')[0],/ 1 word of the search stands in no listing and played no part\./);
 const none=await run(answer([],{order:{...order,wordsInNoListing:2}}),{search:'acmecorp wxyzflow'});
 assert.match(none.content[0].text.split('\n')[0],/ 2 words of the search stand in no listing\./);assert.match(none.content[0].text,/No matching entries/);
 assert.doesNotMatch((await run(answer(items(),{order:{...order,wordsInNoListing:0}}))).content[0].text,/in no listing/);
 const odd=await run(answer(items(),{order:{...order,wordsInNoListing:'one'}}));assert.ok(!('order' in odd.structuredContent));assert.equal(odd.structuredContent.count,3);
});
test('constraints: the text gives the full numbers of the pool, the older fields stop at 24',async()=>{
 const zero={inactive:0,missingInstallationMetadata:0,noDeclaredInstallOption:0,deployment:0,packageType:0,requiredSecret:0};
 const refined=pool=>answer([{...it('io.example/a',why()),constraintMatch:{deployment:'local',registryType:'npm',transport:'stdio'}}],{order,limit:5,
  refinement:{version:'pcdf-p35-refinement-v1',explain:false,concepts:{total:1,known:[],unmatchedKnown:[],unmatchedUnknownCount:0},
   constraintsApplied:{deployment:'local',packageTypes:[],noDeclaredRequiredSecrets:false,activeOnly:false},candidatesConsidered:24,poolCapped:true,excluded:{...zero,deployment:24},
   ...(pool?{candidatePool:pool}:{}),alternatives:[],suggestions:[],proof,installationVerified:false,authenticationVerified:false,taskSuccessVerified:false}});
 const input={search:'postgres',limit:5,constraints:{deployment:'local'}},pool={considered:120,limit:120,excluded:{...zero,deployment:71,requiredSecret:3}};
 const r=await run(refined(pool),input);
 assert.deepEqual(r.structuredContent.refinement.candidatePool,pool);assert.match(r.content[0].text,/constraints deployment=local over 120 candidates, 74 excluded \(pool capped\)/);
 for(const other of [undefined,{considered:-1,limit:120,excluded:{}}]){
  const x=await run(refined(other),input);
  assert.ok(!('candidatePool' in x.structuredContent.refinement));assert.match(x.content[0].text,/over 24 candidates, 24 excluded/);assert.ok(x.structuredContent.order);
 }
});
test('similar servers read an ordered answer and keep their own result',async()=>{
 const source={...it('io.example/weather',why()),title:'Weather',description:'Weather forecast'};
 const fetchImpl=async(url,o)=>{const q=JSON.parse(o.body);return json(answer(q.search==='io.example/weather'?[source]:[source,{...it('io.other/weather',why()),title:'Weather',description:'forecast'}],{order,limit:q.limit}));};
 const r=await similarServers({name:'io.example/weather'},{fetchImpl});
 assert.notEqual(r.isError,true);assert.deepEqual(r.structuredContent.items.map(x=>x.name),['io.other/weather']);assert.ok(!('orderedBy' in r.structuredContent.items[0]));
});
test('capabilities say how the results are ordered; the declared output covers every new field',()=>{
 const reported={...caps,ok:true,freeAgentFtsSearch:{...caps.freeAgentFtsSearch,order:{version:order.version,method:METHOD,enabled:true,generatedAt:order.catalogGeneratedAt,servers:105223,paidPlaces:false,constraintPool:120}}};
 const p=capabilitiesProjection(reported);
 assert.deepEqual(p.tools.index_full_text_search.order,{servers:105223,updated:'2026-12-25',method:METHOD});
 assert.match(capabilitiesText(p),/index_full_text_search: .*order by published rules over 105,223 servers: https:\/\/pc\.zp\.ua\/index\/ranking\//);
 assert.equal(indexCapabilitiesOutputSchema.shape.tools.safeParse(p.tools).success,true);
 for(const o of [undefined,{enabled:false,method:METHOD}]){
  const old=capabilitiesProjection({...reported,freeAgentFtsSearch:{...caps.freeAgentFtsSearch,order:o}});
  assert.equal(old.tools.index_full_text_search.order,null);assert.doesNotMatch(capabilitiesText(old),/published rules/);
 }
 const schema=z.toJSONSchema(indexFullTextOutputSchema),item=schema.properties.items.items;
 assert.deepEqual(Object.keys(item.properties.orderedBy.properties),Object.keys(why()));assert.ok(schema.properties.order&&schema.properties.refinement.properties.candidatePool);
 assert.ok(!schema.required.includes('order')&&!item.required.includes('orderedBy'));
 assert.match(TOOL_DESCRIPTIONS.index_full_text_search,/ordered by published rules/);
});
