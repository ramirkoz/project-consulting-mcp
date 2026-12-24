// 0.1.10: live checks in full-text search are requested only when the Index advertises the exact P38 contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import {indexFullTextSearch} from '../src/index-full-text.mjs';
const proof='publisher_declared_installation_metadata_only';
const fts={endpoint:'/index-agent/v1/agent-fts-search',method:'POST',configured:true,free:true,paymentRequired:false,
 selectionScope:'bounded_top_k',maxLimit:24,totalMatchesAvailable:false,browserTransportAllowed:false};
const live={version:'pcdf-p38-live-checks-v1',requestFlag:'liveChecks',enabled:true};
const caps=(extra={})=>({product:'Project Consulting Index Agent Sidecar',freeAgentFtsSearch:fts,...extra});
const meta={version:'pcdf-p38-live-checks-v1',method:'https://pc.zp.ua/index/live-checks/',proof:'own_dated_mcp_handshake_observation',
 toolsCalled:false,credentialsSent:false,uptimeVerified:false,securityVerified:false,taskSuccessVerified:false};
const it=(name,liveCheck)=>({name,status:'active',title:'T',description:'D',descriptionSource:null,reason:'lexical_bm25',proof,
 ...(liveCheck===undefined?{}:{liveCheck})});
const base=items=>({ok:true,rankingVersion:'pcdf-fts5-v3',selectionScope:'bounded_top_k',totalMatches:null,limit:12,count:items.length,
 sourceRunId:'20261224T023006Z',catalogRows:104129,refreshStatus:'current',proof,installationVerified:false,currentUptimeVerified:false,
 taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,
 attribution:{source:'RONINFORGE_STATE_OF_MCP',date:'2026-09-13',license:'CC-BY-4.0'},items});
const seen={checkedAt:'2026-12-25T01:05:00.000Z',outcome:'tools_listed',respondedToInitialize:true,toolCount:7,endpointsObserved:1};
const json=data=>new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
const mock=(...responses)=>{const calls=[];return {calls,fetchImpl:async(url,options)=>{calls.push({url,options});return responses.shift();}};};
const good={...base([it('io.example/a',seen),it('io.example/b',null)]),liveChecks:{...meta,status:'available',generatedAt:'2026-12-25T01:20:00.000Z'}};

test('0.1.10 FTS: liveChecks sent when advertised; compact observations validated and summarized',async()=>{
 const m=mock(json(caps({freeAgentLiveChecks:live})),json(good));
 const r=await indexFullTextSearch({search:'weather'},m);
 assert.notEqual(r.isError,true);
 assert.deepEqual(JSON.parse(m.calls[1].options.body),{search:'weather',limit:12,liveChecks:true});
 assert.deepEqual(r.structuredContent.items[0].liveCheck,seen);assert.equal(r.structuredContent.items[1].liveCheck,null);
 assert.match(r.content[0].text,/Live checks: 1 of 2 results observed, 1 answered MCP initialize\./);
});
test('0.1.10 FTS: no flag without the advertised contract or with liveChecks: false; stray fields fail closed',async()=>{
 const plain=base([it('io.example/a')]);
 let m=mock(json(caps()),json(plain));
 assert.notEqual((await indexFullTextSearch({search:'weather'},m)).isError,true);
 assert.deepEqual(JSON.parse(m.calls[1].options.body),{search:'weather',limit:12});
 m=mock(json(caps({freeAgentLiveChecks:live})),json(plain));
 assert.notEqual((await indexFullTextSearch({search:'weather',liveChecks:false},m)).isError,true);
 assert.deepEqual(JSON.parse(m.calls[1].options.body),{search:'weather',limit:12});
 m=mock(json(caps()),json(good));
 assert.equal((await indexFullTextSearch({search:'weather'},m)).isError,true,'unrequested live fields');
});
test('0.1.10 FTS: requested live fields must be complete, closed and never claim verification',async()=>{
 const bad=[base([it('io.example/a',seen)]),{...good,items:[it('io.example/a',seen),it('io.example/b')]},
  {...good,liveChecks:{...good.liveChecks,uptimeVerified:true}},
  {...good,items:[it('io.example/a',{...seen,outcome:'healthy'}),it('io.example/b',null)]},
  {...good,liveChecks:{...good.liveChecks,status:'unavailable'}}];
 for(const body of bad){
  const m=mock(json(caps({freeAgentLiveChecks:live})),json(body));
  assert.equal((await indexFullTextSearch({search:'weather'},m)).isError,true,JSON.stringify(body).slice(0,100));
 }
 const unavailable={...base([it('io.example/a',null)]),liveChecks:{...meta,status:'unavailable',generatedAt:null}};
 const m=mock(json(caps({freeAgentLiveChecks:live})),json(unavailable));
 const r=await indexFullTextSearch({search:'weather'},m);
 assert.notEqual(r.isError,true);assert.match(r.content[0].text,/Live checks are unavailable right now\./);
});
