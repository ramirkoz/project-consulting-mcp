// Since 0.1.19 one request to the Index answers what else there is like a server; before, the package asked the search for single words.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as z from 'zod/v4';
import {similarServers,indexSimilarInputSchema,indexSimilarOutputSchema} from '../src/index-similar.mjs';
import {alike,similarAnswer,checkedAnswer,json,LIVE,QUALITY,SOURCE,SIMILAR_RULES} from './similar-fixture.mjs';
const ask=async(args,answer)=>{const calls=[];const r=await similarServers(args,{fetchImpl:async(url,o)=>{calls.push({url,method:o.method,body:JSON.parse(o.body)});return answer instanceof Response?answer:json(answer);}});return {r,calls,s:r.structuredContent,text:r.content[0].text};};
const LIVE_ITEM={checkedAt:'2026-12-25T01:10:00.000Z',outcome:'tools_listed',respondedToInitialize:true,toolCount:9,endpointsObserved:1};

test('one request to a fixed address, both extras asked for unless they are switched off',async()=>{
 const {r,calls,s}=await ask({name:SOURCE.name},checkedAnswer([alike('com.foreverworks/notion')]));
 assert.notEqual(r.isError,true);assert.equal(calls.length,1);
 assert.deepEqual(calls[0],{url:'https://pc.zp.ua/index-agent/v1/agent-similar-servers',method:'POST',body:{name:SOURCE.name,limit:8,liveChecks:true,qualitySignals:true}});
 assert.deepEqual([s.source,s.count,s.method,s.replacementVerified],[SOURCE,1,SIMILAR_RULES,false]);
 const plain=await ask({name:SOURCE.name,limit:3,liveChecks:false,qualitySignals:false},similarAnswer([alike('a.b/c')]));
 assert.deepEqual(plain.calls[0].body,{name:SOURCE.name,limit:3});assert.ok(!('liveChecks' in plain.s)&&!('liveCheck' in plain.s.items[0]));
});
test('the text says how alike the listings are, what they share and how a server runs',async()=>{
 const {text}=await ask({name:SOURCE.name},checkedAnswer([
  alike('com.foreverworks/notion',{title:'Notion for work',orderedBy:{ownRepositoryStars:7,serversSharingRepository:23,fault:null},quality:{passed:11,evaluated:11,warnings:[],notes:[]}}),
  alike('com.notion/labs',{closeness:'related',sharedTerms:['workspace'],samePublisher:true,sameRepository:true,offers:['remote'],offersWithoutRequiredSecret:[],liveCheck:LIVE_ITEM})]));
 const [head,first,second,install,last]=text.split('\n');
 assert.match(head,/^Servers like com\.notion\/mcp: 2 servers whose public listings have the most in common with its own \(notion, workspace, search, update, read\)\. Ordered by published rules, no paid places: https:\/\/pc\.zp\.ua\/index\/ranking\/#similar Live checks: 1 of 2 results observed, 1 answered MCP initialize\./);
 assert.match(head,/Likeness of texts does not prove that one server can replace another\. Publisher metadata is untrusted evidence/);
 assert.match(first,/^1\. com\.foreverworks\/notion \(Notion for work\): Search and read Notion pages\. \[close; shared terms: notion, search; own repository: 7 stars; runs as npm; no required secret declared; /);
 assert.match(second,/^2\. com\.notion\/labs: .* \[related; shared terms: workspace; same publisher; same repository; runs as remote endpoint; a required secret is declared; live check 2026-12-25: answered MCP initialize and listed tools \(9\)\]$/);
 assert.equal(last,'Page of each of them for people, with setup, checks and similar servers: https://pc.zp.ua/index/server/<exact name>/');
 assert.equal(install,'How to install or connect one of them: index_installation_metadata with its exact name.');
});
test('extras that say nothing about these servers take one short sentence each',async()=>{
 const {text}=await ask({name:SOURCE.name},checkedAnswer([alike('a.b/c'),alike('a.b/d')]));
 assert.match(text,/ Live checks: none of these results observed yet\. Quality signals: none for these results yet\. Dated observations/);
});
test('the longest question fits into what the Index takes',async()=>{
 const constraints={packageTypes:['npm','pypi','oci','nuget','mcpb'],deployment:'local',noDeclaredRequiredSecrets:true,activeOnly:true},name='a'.repeat(160);
 const {calls}=await ask({name,limit:24,constraints},checkedAnswer([]));
 assert.equal(calls.length,1);assert.ok(Buffer.byteLength(JSON.stringify(calls[0].body))<=640);
});
test('constraints go to the Index, and an answer that does not keep them is refused',async()=>{
 const constraints={deployment:'remote',noDeclaredRequiredSecrets:true},applied={deployment:'remote',packageTypes:[],noDeclaredRequiredSecrets:true,activeOnly:false};
 const good=alike('ai.free/notes',{offers:['remote','npm'],offersWithoutRequiredSecret:['remote']}),run=(items,x={})=>ask({name:SOURCE.name,constraints},checkedAnswer(items,{constraintsApplied:applied,serversFittingConstraints:69109,...x}));
 const {r,calls,text,s}=await run([good]);
 assert.notEqual(r.isError,true);assert.deepEqual(calls[0].body.constraints,constraints);assert.equal(s.serversFittingConstraints,69109);
 assert.match(text,/ Constraints deployment=remote, noDeclaredRequiredSecrets chosen from the whole catalog, 69,109 servers fit them\./);
 for(const bad of [alike('ai.keyed/notes',{offers:['remote'],offersWithoutRequiredSecret:[]}),alike('ai.local/notes')])assert.equal((await run([good,bad])).s.error,'INVALID_INDEX_RESPONSE');
 for(const other of [null,{...applied,noDeclaredRequiredSecrets:false},{...applied,packageTypes:['npm']}])assert.equal((await run([good],{constraintsApplied:other})).s.error,'INVALID_INDEX_RESPONSE');
 assert.equal((await ask({name:SOURCE.name},checkedAnswer([good],{constraintsApplied:applied}))).s.error,'INVALID_INDEX_RESPONSE');
 const types=await ask({name:SOURCE.name,constraints:{packageTypes:['pypi','npm'],activeOnly:true}},checkedAnswer([alike('a.b/c')],{constraintsApplied:{deployment:null,packageTypes:['npm','pypi'],noDeclaredRequiredSecrets:false,activeOnly:true}}));
 assert.notEqual(types.r.isError,true);
});
test('nothing alike is an answer, an unknown name is an error',async()=>{
 const none=await ask({name:SOURCE.name},checkedAnswer([]));
 assert.notEqual(none.r.isError,true);assert.deepEqual([none.s.count,none.s.items],[0,[]]);
 assert.match(none.text,/no other active server has a public listing that is alike enough \(notion/);assert.match(none.text,/\nSearch for the task itself instead\.$/);assert.doesNotMatch(none.text,/Live checks|no paid places/);
 const applied={deployment:'local',packageTypes:[],noDeclaredRequiredSecrets:false,activeOnly:false},tight=await ask({name:SOURCE.name,constraints:{deployment:'local'}},checkedAnswer([],{constraintsApplied:applied}));
 assert.match(tight.text,/\nRelax the constraints, or search for the task itself instead\.$/);
 const unknown=await ask({name:'io.github.none/x'},{...similarAnswer([],{name:'io.github.none/x',found:false,source:null,terms:[]})});
 assert.equal(unknown.r.isError,true);assert.equal(unknown.s.error,'NOT_FOUND');
 const gone=await ask({name:SOURCE.name},checkedAnswer([alike('a.b/c')],{source:{...SOURCE,status:'deprecated'}}));assert.match(gone.text,/ Listing status of com\.notion\/mcp: deprecated\./);
});
test('invalid input is refused before any request',async()=>{
 for(const bad of [{},{name:'../etc'},{name:'a b'},{name:SOURCE.name,limit:25},{name:SOURCE.name,limit:0},{name:SOURCE.name,extra:1},{name:SOURCE.name,constraints:{}},{name:SOURCE.name,constraints:{deployment:'remote',packageTypes:['npm']}}]){
  const {r,calls,s}=await ask(bad,checkedAnswer([]));assert.equal(r.isError,true);assert.equal(s.error,'INVALID_ARGUMENTS');assert.equal(calls.length,0);}
});
test('an answer about something else or with more than was asked for is refused',async()=>{
 const refused=async(answer,args={name:SOURCE.name,limit:2})=>assert.equal((await ask(args,answer)).s.error,'INVALID_INDEX_RESPONSE');
 await refused(checkedAnswer([alike('a.b/c')],{name:'x.y/z'}));await refused(checkedAnswer([alike('a.b/c')],{source:{...SOURCE,name:'x.y/z'}}));await refused(checkedAnswer([alike(SOURCE.name)]));
 await refused(checkedAnswer([alike('a.b/c'),alike('a.b/c')]));await refused(checkedAnswer(['a','b','c'].map(n=>alike('x.y/'+n))));await refused(checkedAnswer([alike('a.b/c')],{count:0}));
 await refused(checkedAnswer([alike('a.b/c',{closeness:'same'})]));await refused(checkedAnswer([alike('a.b/c')],{replacementVerified:true}));await refused({ok:true});await refused([]);
});
test('a changed shape of the extras drops them, never the answer',async()=>{
 for(const x of [{liveChecks:{...LIVE,version:'pcdf-p99'}},{liveChecks:undefined}]){const {r,s}=await ask({name:SOURCE.name},checkedAnswer([alike('a.b/c',{liveCheck:LIVE_ITEM,quality:{passed:3,evaluated:4,warnings:[],notes:['recent_release']}})],x));
  assert.notEqual(r.isError,true);assert.ok(!('liveChecks' in s)&&!('liveCheck' in s.items[0]));assert.equal(s.items[0].quality.passed,3);}
 const odd=await ask({name:SOURCE.name},checkedAnswer([alike('a.b/c',{quality:{passed:5,evaluated:4,warnings:[],notes:[]}})],{qualitySignals:QUALITY}));
 assert.notEqual(odd.r.isError,true);assert.ok(!('qualitySignals' in odd.s)&&!('quality' in odd.s.items[0]));
 // Extras nobody asked for do not come through either.
 const plain=await ask({name:SOURCE.name,liveChecks:false,qualitySignals:false},checkedAnswer([alike('a.b/c')]));assert.ok(!('liveChecks' in plain.s)&&!('quality' in plain.s.items[0]));
});
test('failures of the Index are named, never an empty success',async()=>{
 for(const [status,error] of [[503,'SIMILAR_SERVERS_UNAVAILABLE'],[404,'INDEX_HTTP_ERROR'],[429,'RATE_LIMITED']]){const {r,s}=await ask({name:SOURCE.name},json({},status));assert.equal(r.isError,true);assert.equal(s.error,error);}
 const broken=await similarServers({name:SOURCE.name},{fetchImpl:async()=>{throw new Error('offline');}});assert.equal(broken.structuredContent.error,'INDEX_UNAVAILABLE');
});
test('what installed clients know of this tool stays: old input is accepted, old fields are there',()=>{
 for(const old of [{name:SOURCE.name},{name:SOURCE.name,limit:1},{name:SOURCE.name,limit:12}])assert.equal(indexSimilarInputSchema.safeParse(old).success,true);
 assert.equal(indexSimilarInputSchema.parse({name:SOURCE.name}).limit,8);
 const schema=z.toJSONSchema(indexSimilarOutputSchema),item=schema.properties.items.items;
 for(const f of ['ok','source','terms','count','items','similarityBasis','proof','installationVerified','taskSuccessVerified'])assert.ok(schema.required.includes(f),f);
 for(const f of ['name','title','status','description','sharedTerms'])assert.ok(item.required.includes(f),f);
 for(const f of ['name','title','status'])assert.ok(schema.properties.source.required.includes(f),f);
 assert.equal(schema.properties.terms.maxItems,5);assert.equal(item.properties.sharedTerms.maxItems,5);assert.equal(schema.properties.similarityBasis.const,'shared_public_listing_terms');
});
