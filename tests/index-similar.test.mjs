import test from 'node:test';
import assert from 'node:assert/strict';
import {similarServers,keyTerms} from '../src/index-similar.mjs';
const item=(name,title,description,status='active')=>({name,status,title,description,descriptionSource:'MCP_OFFICIAL_REGISTRY',reason:'lexical_bm25',proof:'publisher_declared_installation_metadata_only'});
const page=(items,limit)=>({ok:true,rankingVersion:'pcdf-fts5-v3',selectionScope:'bounded_top_k',totalMatches:null,limit,count:items.length,sourceRunId:'20261224T023003Z',catalogRows:104129,refreshStatus:'current',proof:'publisher_declared_installation_metadata_only',installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,attribution:{source:'RONINFORGE_STATE_OF_MCP',date:'2026-09-13',license:'CC-BY-4.0'},items});
const json=v=>new Response(JSON.stringify(v),{status:200,headers:{'content-type':'application/json'}});
const SRC=item('io.github.acme/postgres-explorer','Postgres Explorer','Query PostgreSQL schemas and run read-only SQL.');
function mock(byTerm){
  const calls=[];
  const f=async(url,opts)=>{const b=JSON.parse(opts.body);calls.push(b);
    if(b.search===SRC.name)return json(page([{...SRC,reason:'exact_id'}],1));
    return json(page(byTerm[b.search]??[],b.limit));};
  f.calls=calls;return f;
}
test('key terms: product name first, then title and description, without stop words',()=>{
  assert.deepEqual(keyTerms(SRC),['postgres','explorer','query','postgresql','schemas']);
  assert.deepEqual(keyTerms(item('io.github.x/mcp','MCP server','The MCP server for AI agents')),[]);
});
test('candidates are ranked by shared terms; the source and deleted servers are excluded',async()=>{
  const A=item('io.github.b/pg-tools','PG tools','Postgres query helper and explorer'),
        B=item('io.github.c/sql','SQL','Run SQL on PostgreSQL'),
        D=item('io.github.d/old','Old postgres','postgres','deleted');
  const f=mock({postgres:[SRC,A,D],explorer:[A],query:[A,B],postgresql:[B]});
  const r=await similarServers({name:SRC.name,limit:5},{fetchImpl:f});
  assert.notEqual(r.isError,true);
  const s=r.structuredContent;
  assert.deepEqual(s.terms,['postgres','explorer','query','postgresql','schemas']);
  assert.deepEqual(s.items.map(x=>x.name),['io.github.b/pg-tools','io.github.c/sql']);
  assert.deepEqual(s.items[0].sharedTerms,['postgres','explorer','query']);
  assert.equal(s.count,2);assert.equal(s.similarityBasis,'shared_public_listing_terms');
  assert.ok(f.calls.length<=6);assert.ok(f.calls.slice(1).every(c=>c.limit===24&&!/\s/.test(c.search)));
});
test('unknown names and invalid input are explicit errors',async()=>{
  const f=mock({});
  const miss=await similarServers({name:'io.github.none/x'},{fetchImpl:async()=>json(page([],1))});
  assert.equal(miss.isError,true);assert.equal(miss.structuredContent.error,'NOT_FOUND');
  const bad=await similarServers({name:'../etc'},{fetchImpl:f});
  assert.equal(bad.isError,true);assert.equal(f.calls.length,0);
});
test('upstream failure on the first lookup is an error, never an empty success',async()=>{
  const r=await similarServers({name:SRC.name},{fetchImpl:async()=>new Response('{}',{status:503,headers:{'content-type':'application/json'}})});
  assert.equal(r.isError,true);
});
