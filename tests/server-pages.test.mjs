// 0.1.20: the answers name the page of each server for people. Only servers of the nightly catalog have one, and only an Index that
// offers the pages is believed to have them.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SERVER_PAGES,PAGES_LINE,serverPage,nameOnPage,offersServerPages} from '../src/server-pages.mjs';
import {indexFullTextSearch,indexFullTextOutputSchema} from '../src/index-full-text.mjs';
import {searchIndex,installationMetadata} from '../src/index-tools.mjs';
import {similarServers} from '../src/index-similar.mjs';
import {capabilitiesProjection,capabilitiesText} from '../src/capabilities.mjs';
import {indexCapabilitiesOutputSchema,indexSearchOutputSchema} from '../src/output-schemas.mjs';
import {discoverProducts,productDiscoveryOutputSchema} from '../src/product-discovery.mjs';
import {CAPABILITIES} from './capabilities-fixture.mjs';
import {SOURCE,alike,similarAnswer} from './similar-fixture.mjs';
const proof='publisher_declared_installation_metadata_only',NAME='io.github.example/db';
const OFFER={freeAgentServerPages:{address:'https://pc.zp.ua/index/server/<name>/',data:'https://pc.zp.ua/index/server/<name>/data.json',free:true},
 freeAgentTopicPages:{address:'https://pc.zp.ua/index/topics/<topic>/',topics:'https://pc.zp.ua/index/topics/data.json',free:true}};
const caps=extra=>({product:'Project Consulting Index Agent Sidecar',freeAgentFtsSearch:{endpoint:'/index-agent/v1/agent-fts-search',method:'POST',configured:true,free:true,
 paymentRequired:false,selectionScope:'bounded_top_k',maxLimit:24,totalMatchesAvailable:false,browserTransportAllowed:false,paging:{available:true,maxOffset:10000}},...extra});
const order={version:'pcdf-p44-order-v1',method:'https://pc.zp.ua/index/ranking/',catalogGeneratedAt:'2026-12-25T18:31:24.000Z'};
const orderedBy={matched:['name'],matchedTools:[],publisherNameAsked:false,ownRepositoryStars:null,serversSharingRepository:null,fault:null};
const answer=(items,extra={})=>({ok:true,rankingVersion:'pcdf-fts5-v3',selectionScope:'whole_catalog_pages',totalMatches:items.length,offset:0,hasMore:false,nextOffset:null,limit:12,count:items.length,
 sourceRunId:'20261225T023010Z',catalogRows:105223,refreshStatus:'current',proof,installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,
 attribution:{source:'RONINFORGE_STATE_OF_MCP',date:'2026-09-13',license:'CC-BY-4.0'},items,order,...extra});
const row=(name=NAME)=>({name,status:'active',title:'T',description:'D',descriptionSource:null,reason:'lexical_bm25',proof,orderedBy});
const json=v=>new Response(JSON.stringify(v),{status:200,headers:{'Content-Type':'application/json'}});
const ask=(offered,answered)=>indexFullTextSearch({search:'db'},{fetchImpl:async(_u,o)=>json(o.method==='GET'?caps(offered):answered)});

test('the address of a page is the exact name; the name comes back from the address',()=>{
 assert.equal(serverPage(NAME),'https://pc.zp.ua/index/server/io.github.example/db/');
 for(const odd of ['github:example/pdf','no-slash','a/b/c','a/b c','../x','a/<b>'])assert.equal(serverPage(odd),null,odd);
 for(const tail of ['','/','/uk','/uk/','/data.json'])assert.equal(nameOnPage('https://pc.zp.ua/index/server/'+NAME+tail),NAME,tail);
 for(const other of [NAME,'https://pc.zp.ua/index/server/','https://pc.zp.ua/index/topics/pdf/','https://example.com/index/server/a/b/','https://pc.zp.ua/index/server/a/b/c/','x'])assert.equal(nameOnPage(other),other);
 assert.ok(offersServerPages(OFFER));for(const none of [null,{},{freeAgentServerPages:true},{freeAgentServerPages:{address:'https://example.com/<name>/'}}])assert.ok(!offersServerPages(none));
});
test('full-text search names the pages once, for a nightly catalog of an Index that offers them',async()=>{
 const r=await ask(OFFER,answer([row(),row('a.b/c')]));
 assert.equal(r.structuredContent.serverPages,SERVER_PAGES);assert.ok(indexFullTextOutputSchema.safeParse(r.structuredContent).success);
 assert.ok(r.content[0].text.endsWith('\n'+PAGES_LINE));assert.equal(r.content[0].text.split(PAGES_LINE).length,2);
 const {order:_,...earlier}=answer([row()]);
 for(const [offered,answered] of [[{},answer([row()])],[{freeAgentServerPages:{address:'https://example.com/'}},answer([row()])],[OFFER,{...earlier,items:[{...row(),orderedBy:undefined}]}]]){
  const without=await ask(offered,answered);assert.notEqual(without.isError,true);assert.ok(!('serverPages' in without.structuredContent));assert.doesNotMatch(without.content[0].text,/index\/server\//);
 }
 assert.doesNotMatch((await ask(OFFER,answer([]))).content[0].text,/index\/server\//);
});
test('keyword search names them only while it reads the nightly catalog',async()=>{
 const found={ok:true,proof:'metadata_only',taskSuccessVerified:false,totalMatches:1,items:[{name:NAME,title:'T',description:'D'}]};
 const nightly=await searchIndex({query:'db'},{fetchImpl:async()=>json({...found,searchScope:'whole_nightly_catalog',sourceDate:'2026-12-25'})});
 assert.equal(nightly.structuredContent.serverPages,SERVER_PAGES);assert.ok(indexSearchOutputSchema.safeParse(nightly.structuredContent).success);assert.ok(nightly.content[0].text.includes('\n'+PAGES_LINE+'\nMetadata only.'));
 const dated=await searchIndex({query:'db'},{fetchImpl:async()=>json(found)});
 assert.ok(!('serverPages' in dated.structuredContent));assert.doesNotMatch(dated.content[0].text,/index\/server\//);
});
test('similar servers name them; a server that is not found has no page',async()=>{
 const some=await similarServers({name:SOURCE.name,liveChecks:false,qualitySignals:false},{fetchImpl:async()=>json(similarAnswer([alike('a.b/c')]))});
 assert.equal(some.structuredContent.serverPages,SERVER_PAGES);assert.ok(some.content[0].text.endsWith(PAGES_LINE));
 const none=await similarServers({name:SOURCE.name,liveChecks:false,qualitySignals:false},{fetchImpl:async()=>json(similarAnswer([]))});
 assert.doesNotMatch(none.content[0].text,/index\/server\//);
 const absent=await installationMetadata({name:NAME,liveChecks:false,qualitySignals:false},{fetchImpl:async()=>json({ok:true,name:NAME,free:true,paymentRequired:false,proof,installationVerified:false,currentUptimeVerified:false,
  taskSuccessVerified:false,found:false,item:null})});
 assert.equal(absent.structuredContent.found,false);assert.ok(!('page' in absent.structuredContent));assert.doesNotMatch(absent.content[0].text,/index\/server\//);
});
test('capabilities and the product overview say where the pages are',()=>{
 const p=capabilitiesProjection({...CAPABILITIES,...OFFER});
 assert.deepEqual(p.pages,{servers:SERVER_PAGES,topics:'https://pc.zp.ua/index/topics/',newByTopic:null});assert.ok(indexCapabilitiesOutputSchema.safeParse(p).success);
 assert.match(capabilitiesText(p),/\n- Pages of the website with the same facts \(data\.json after an address gives them to programs\): one server https:\/\/pc\.zp\.ua\/index\/server\/\{name\}\/; servers by topic https:\/\/pc\.zp\.ua\/index\/topics\/\n/);
 for(const offered of [{},{freeAgentServerPages:{address:'https://example.com/<name>/'},freeAgentTopicPages:'yes'}]){
  const none=capabilitiesProjection({...CAPABILITIES,...offered});assert.deepEqual(none.pages,{servers:null,topics:null,newByTopic:null});assert.doesNotMatch(capabilitiesText(none),/Pages of the website/);
 }
 const d=discoverProducts();assert.ok(productDiscoveryOutputSchema.safeParse(d.structuredContent).success);
 assert.deepEqual([d.structuredContent.products[1].serverPages,d.structuredContent.products[1].topicPages],[SERVER_PAGES,'https://pc.zp.ua/index/topics/']);
 assert.match(d.content[0].text,/one server https:\/\/pc\.zp\.ua\/index\/server\/\{name\}\/, servers by topic https:\/\/pc\.zp\.ua\/index\/topics\//);
});
