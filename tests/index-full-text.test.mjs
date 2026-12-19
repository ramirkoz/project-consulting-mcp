import test from 'node:test';
import assert from 'node:assert/strict';
import {indexFullTextSearch} from '../src/index-full-text.mjs';
const proof='publisher_declared_installation_metadata_only';
const caps={product:'Project Consulting Index Agent Sidecar',freeAgentFtsSearch:{
 endpoint:'/index-agent/v1/agent-fts-search',method:'POST',configured:true,free:true,paymentRequired:false,
 selectionScope:'bounded_top_k',maxLimit:24,totalMatchesAvailable:false,browserTransportAllowed:false
}};
const result={ok:true,rankingVersion:'pcdf-fts5-v3',selectionScope:'bounded_top_k',totalMatches:null,
 limit:12,count:1,sourceRunId:'20261219T023013Z',catalogRows:98098,refreshStatus:'current',proof,
 installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,
 attribution:{source:'RONINFORGE_STATE_OF_MCP',date:'2026-09-13',license:'CC-BY-4.0'},
 items:[{name:'io.github.example/test',status:'active',title:'Example',description:'Example metadata',descriptionSource:null,reason:'exact_id',proof}]};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const mock=(...responses)=>{
 const calls=[];
 return {calls,fetchImpl:async (url,options)=>{calls.push({url,options});assert.ok(responses.length);return responses.shift();}};
};
test('FTS sends one capability GET and one bounded POST; preserves metadata evidence',async()=>{
 const m=mock(json(caps),json(result));
 const r=await indexFullTextSearch({search:'  github  '},m);
 assert.deepEqual(r.structuredContent,result);
 assert.equal(m.calls.length,2);
 assert.equal(m.calls[0].url,'https://pc.zp.ua/index-agent/v1/capabilities');
 assert.equal(m.calls[1].url,'https://pc.zp.ua/index-agent/v1/agent-fts-search');
 assert.equal(m.calls[0].options.method,'GET');
 assert.equal(m.calls[1].options.method,'POST');
 assert.deepEqual(JSON.parse(m.calls[1].options.body),{search:'github',limit:12});
 assert.equal(m.calls[1].options.redirect,'error');
 assert.equal(m.calls[1].options.headers.Origin,undefined);
});
test('FTS rejects invalid input, disabled capability, rate limits and overstated proof',async()=>{
 const bad=mock();
 assert.equal((await indexFullTextSearch({search:'??'},bad)).structuredContent.error,'INVALID_SEARCH_TERM');
 assert.equal(bad.calls.length,0);
 const disabled=mock(json({...caps,freeAgentFtsSearch:{...caps.freeAgentFtsSearch,configured:false}}));
 assert.equal((await indexFullTextSearch({search:'github'},disabled)).structuredContent.error,'FTS_SEARCH_DISABLED');
 assert.equal(disabled.calls.length,1);
 const limited=mock(json(caps),json({ok:false,code:'RATE_LIMITED'},429));
 assert.equal((await indexFullTextSearch({search:'github'},limited)).structuredContent.error,'RATE_LIMITED');
 assert.equal(limited.calls.length,2);
 const falseProof=mock(json(caps),json({...result,taskSuccessVerified:true}));
 assert.equal((await indexFullTextSearch({search:'github'},falseProof)).structuredContent.error,'INVALID_INDEX_RESPONSE');
 const wrongCount=mock(json(caps),json({...result,count:2}));
 assert.equal((await indexFullTextSearch({search:'github'},wrongCount)).structuredContent.error,'INVALID_INDEX_RESPONSE');
});
