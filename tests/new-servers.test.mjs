// 0.1.21: servers the Index first saw in the last days, in the search and among similar servers; and a catalog of any size.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as z from 'zod/v4';
import {indexFullTextSearch,indexFullTextInputSchema,indexFullTextOutputSchema} from '../src/index-full-text.mjs';
import {similarServers,indexSimilarInputSchema,indexSimilarOutputSchema} from '../src/index-similar.mjs';
import {capabilitiesProjection,capabilitiesText} from '../src/capabilities.mjs';
import {indexCapabilitiesOutputSchema} from '../src/output-schemas.mjs';
import {CAPABILITIES} from './capabilities-fixture.mjs';
import {alike,checkedAnswer,json,SOURCE} from './similar-fixture.mjs';
const proof='publisher_declared_installation_metadata_only',UNTIL='2026-12-26';
const CAPS={product:'Project Consulting Index Agent Sidecar',freeAgentFtsSearch:{endpoint:'/index-agent/v1/agent-fts-search',method:'POST',configured:true,free:true,paymentRequired:false,selectionScope:'bounded_top_k',maxLimit:24,
 totalMatchesAvailable:false,browserTransportAllowed:false,paging:{available:true,maxOffset:10000,totalMatches:true},refinement:{version:'pcdf-p35-refinement-v1',explain:true,
 constraints:['deployment','packageTypes','noDeclaredRequiredSecrets','activeOnly','addedWithinDays'],constraintsAvailable:true,maxCandidatePool:24,constraintScope:'whole_catalog',proof,installationVerified:false,authenticationVerified:false}}};
const server=(name,extra={})=>({name,status:'active',title:'T',description:'D',descriptionSource:'MCP_OFFICIAL_REGISTRY',reason:'lexical_bm25',proof,...extra});
const applied=days=>({deployment:null,packageTypes:[],noDeclaredRequiredSecrets:false,activeOnly:false,...(days?{addedWithinDays:days}:{})});
const refined=(days,extra={})=>({version:'pcdf-p35-refinement-v1',explain:false,concepts:{total:1,known:['invoice'],unmatchedKnown:[],unmatchedUnknownCount:0},constraintsApplied:applied(days),addedUntil:UNTIL,constraintScope:'whole_catalog',
 serversFittingConstraints:8577,candidatesConsidered:3,poolCapped:false,excluded:{addedEarlier:2,inactive:0,missingInstallationMetadata:0,noDeclaredInstallOption:0,deployment:0,packageType:0,requiredSecret:0},alternatives:[],suggestions:[],proof,
 installationVerified:false,authenticationVerified:false,taskSuccessVerified:false,...extra});
const answer=(items,extra={})=>({ok:true,rankingVersion:'pcdf-fts5-v3',selectionScope:'whole_catalog_pages',totalMatches:items.length,offset:0,hasMore:false,nextOffset:null,limit:12,count:items.length,sourceRunId:'20261226T023003Z',
 catalogRows:106343,refreshStatus:'current',proof,installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,
 attribution:{source:'RONINFORGE_STATE_OF_MCP',date:'2026-09-13',license:'CC-BY-4.0'},items,...extra});
const search=async(input,said)=>{const sent=[],r=await indexFullTextSearch(input,{fetchImpl:async(url,o)=>{if(o.method==='GET')return json(CAPS);sent.push(o.body);return json(said);}});return {r,sent,text:r.content[0].text,s:r.structuredContent};};
const like=async(input,said)=>{const sent=[],r=await similarServers(input,{fetchImpl:async(url,o)=>{sent.push(o.body);return json(said);}});return {r,sent,text:r.content[0].text,s:r.structuredContent};};

test('the last days are a condition of their own, from one to thirty',()=>{
 for(const schema of [z.object(indexFullTextInputSchema.shape??indexFullTextInputSchema),z.object(indexSimilarInputSchema.shape??indexSimilarInputSchema)]){
  const words=schema.shape.search?{search:'invoice'}:{name:SOURCE.name},ok=days=>schema.safeParse({...words,constraints:{addedWithinDays:days}}).success;
  assert.deepEqual([1,7,30].map(ok),[true,true,true]);assert.deepEqual([0,31,1.5,-7,'7',null].map(ok),[false,false,false,false,false,false]);
 }
});
test('a search for what is new: the filter is sent, every result says its day, and the text names both ends',async()=>{
 const {r,sent,text,s}=await search({search:'invoice',constraints:{addedWithinDays:7}},answer([server('io.a/one',{addedOn:UNTIL}),server('io.a/two',{addedOn:'2026-12-20'})],{refinement:refined(7)}));
 assert.notEqual(r.isError,true,text);assert.deepEqual(JSON.parse(sent[0]).constraints,{addedWithinDays:7});
 assert.match(text,/addedWithinDays=7/);assert.match(text,/days counted back from 2026-12-26/);assert.match(text,/\n1\. io\.a\/one .*first seen 2026-12-26/);assert.match(text,/\n2\. io\.a\/two .*first seen 2026-12-20/);
 assert.deepEqual([s.items[0].addedOn,s.refinement.addedUntil,s.refinement.constraintsApplied.addedWithinDays,s.refinement.excluded.addedEarlier],[UNTIL,UNTIL,7,2]);
 assert.ok(z.object(indexFullTextOutputSchema.shape??indexFullTextOutputSchema).safeParse(s).success);
});
test('an answer that does not keep to the days is refused',async()=>{
 const good=server('io.a/one',{addedOn:'2026-12-25'}),ask=(items,refinement)=>search({search:'invoice',constraints:{addedWithinDays:7}},answer(items,{refinement}));
 assert.notEqual((await ask([good],refined(7))).r.isError,true);
 for(const [items,refinement] of [[[good,server('io.a/old',{addedOn:'2026-12-19'})],refined(7)],[[good,server('io.a/next',{addedOn:'2026-12-27'})],refined(7)],[[good,server('io.a/unknown',{addedOn:null})],refined(7)],[[good,server('io.a/silent')],refined(7)],
  [[good],refined(30)],[[good],refined(null)],[[good],refined(7,{addedUntil:undefined})]])assert.equal((await ask(items,refinement)).s.error,'INVALID_INDEX_RESPONSE',JSON.stringify(items.at(-1)));
 // Nobody asked for days: a day beside a result does no harm.
 assert.notEqual((await search({search:'invoice'},answer([good]))).r.isError,true);
});
test('nothing new is an answer, with the older servers named as such',async()=>{
 const {r,text}=await search({search:'golf',constraints:{addedWithinDays:7}},answer([],{refinement:refined(7,{excluded:{addedEarlier:3,inactive:0,missingInstallationMetadata:0,noDeclaredInstallOption:0,deployment:0,packageType:0,requiredSecret:0},
  alternatives:[{name:'io.a/golf',status:'active',title:'Golf',exclusion:'addedEarlier'}],suggestions:[{kind:'relax_constraint',constraint:'addedWithinDays',excluded:3}]})}));
 assert.notEqual(r.isError,true,text);assert.match(text,/io\.a\/golf.*first seen earlier/);assert.match(text,/relax_constraint:addedWithinDays/);
});
test('similar servers take the same condition and check it the same way',async()=>{
 const input={name:SOURCE.name,constraints:{addedWithinDays:30}},conditions={constraintsApplied:applied(30),addedUntil:UNTIL,serversFittingConstraints:34325},fresh=alike('io.a/one',{addedOn:'2026-12-02'});
 const {r,sent,text,s}=await like(input,checkedAnswer([fresh],conditions));
 assert.notEqual(r.isError,true,text);assert.deepEqual(JSON.parse(sent[0]).constraints,{addedWithinDays:30});assert.match(text,/addedWithinDays=30/);assert.match(text,/days counted back from 2026-12-26/);assert.match(text,/first seen 2026-12-02/);
 assert.deepEqual([s.addedUntil,s.items[0].addedOn],[UNTIL,'2026-12-02']);assert.ok(z.object(indexSimilarOutputSchema.shape??indexSimilarOutputSchema).safeParse(s).success);
 for(const [items,extra] of [[[alike('io.a/old',{addedOn:'2026-11-26'})],conditions],[[alike('io.a/silent')],conditions],[[fresh],{...conditions,addedUntil:undefined}],[[fresh],{...conditions,constraintsApplied:applied(7)}],[[fresh],{...conditions,constraintsApplied:null}]])
  assert.equal((await like(input,checkedAnswer(items,extra))).s.error,'INVALID_INDEX_RESPONSE',JSON.stringify(extra));
});
test('the longest requests still fit into what the Index takes',async()=>{
 const constraints={packageTypes:['npm','pypi','oci','nuget','mcpb'],deployment:'local',noDeclaredRequiredSecrets:true,activeOnly:true,addedWithinDays:30},conditions={...applied(30),packageTypes:['mcpb','npm','nuget','oci','pypi'],deployment:'local',noDeclaredRequiredSecrets:true,activeOnly:true};
 const one=await like({name:'a'.repeat(160),limit:24,constraints},checkedAnswer([],{constraintsApplied:conditions,addedUntil:UNTIL}));assert.ok(Buffer.byteLength(one.sent[0])<=640,String(Buffer.byteLength(one.sent[0])));
 const two=await search({search:('\u0457'.repeat(12)+' ').repeat(12).trim(),limit:24,offset:10000,explain:true,constraints},answer([]));assert.ok(Buffer.byteLength(two.sent[0])<=1024,String(Buffer.byteLength(two.sent[0])));
});
test('a catalog of more than 200,000 servers is no fault',async()=>{
 for(const [rows,servers] of [[200000,480000],[480000,undefined],[10_000_000,undefined]]){
  const size={catalogRows:rows,...(servers?{catalogServers:servers}:{})},a=await search({search:'invoice'},answer([server('io.a/one')],size)),b=await like({name:SOURCE.name},checkedAnswer([alike('io.a/one')],size));
  assert.deepEqual([a.s.catalogRows,a.s.catalogServers,b.s.catalogRows,b.s.catalogServers],[rows,servers,rows,servers],a.text);
 }
});
test('the capabilities name the feed of a topic when the Index has one',()=>{
 const topics={address:'https://pc.zp.ua/index/topics/<topic>/',feed:'https://pc.zp.ua/index/topics/<topic>/feed.xml',free:true},p=capabilitiesProjection({...CAPABILITIES,freeAgentTopicPages:topics});
 assert.equal(p.pages.newByTopic,'https://pc.zp.ua/index/topics/{topic}/feed.xml');assert.ok(indexCapabilitiesOutputSchema.safeParse(p).success);assert.match(capabilitiesText(p),/Atom feed of the new servers of a topic https:\/\/pc\.zp\.ua\/index\/topics\/\{topic\}\/feed\.xml/);
 for(const feed of [undefined,'https://example.com/<topic>/feed.xml','https://pc.zp.ua/index/topics/<topic>/',7])assert.equal(capabilitiesProjection({...CAPABILITIES,freeAgentTopicPages:{...topics,feed}}).pages.newByTopic,null);
});
