// P35.2 MCP: optional explain/constraints over the live pcdf-p35-refinement-v1 contract. Synthetic fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {indexFullTextSearch} from '../src/index-full-text.mjs';
const proof='publisher_declared_installation_metadata_only';
const refinementCap={version:'pcdf-p35-refinement-v1',explain:true,
 constraints:['deployment','packageTypes','noDeclaredRequiredSecrets','activeOnly'],constraintsAvailable:true,
 maxCandidatePool:24,proof,installationVerified:false,authenticationVerified:false};
const fts={endpoint:'/index-agent/v1/agent-fts-search',method:'POST',configured:true,free:true,paymentRequired:false,
 selectionScope:'bounded_top_k',maxLimit:24,totalMatchesAvailable:false,browserTransportAllowed:false};
const caps=(refinement=refinementCap)=>({product:'Project Consulting Index Agent Sidecar',
 freeAgentFtsSearch:refinement?{...fts,refinement}:{...fts}});
const base={ok:true,rankingVersion:'pcdf-fts5-v3',selectionScope:'bounded_top_k',totalMatches:null,
 limit:3,count:1,sourceRunId:'20261222T023006Z',catalogRows:101734,refreshStatus:'current',proof,
 installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,
 attribution:{source:'RONINFORGE_STATE_OF_MCP',date:'2026-09-13',license:'CC-BY-4.0'}};
const item={name:'io.github.example/postgres',status:'active',title:'Example Postgres',description:'Synthetic PostgreSQL server',
 descriptionSource:'MCP_OFFICIAL_REGISTRY',reason:'lexical_bm25',proof};
const refinement=(extra={})=>({version:'pcdf-p35-refinement-v1',explain:false,
 concepts:{total:2,known:['postgres','database'],unmatchedKnown:[],unmatchedUnknownCount:0},
 constraintsApplied:null,candidatesConsidered:3,poolCapped:false,excluded:null,alternatives:[],suggestions:[],
 proof,installationVerified:false,authenticationVerified:false,taskSuccessVerified:false,...extra});
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const mock=(...responses)=>{const calls=[];
 return {calls,fetchImpl:async(url,options)=>{calls.push({url,options});assert.ok(responses.length);return responses.shift();}};};
const constrained=()=>refinement({constraintsApplied:{deployment:'local',packageTypes:[],noDeclaredRequiredSecrets:false,activeOnly:true},
 candidatesConsidered:13,excluded:{inactive:1,missingInstallationMetadata:0,noDeclaredInstallOption:0,deployment:7,packageType:0,requiredSecret:0},
 alternatives:[{name:'io.github.example/remote-pg',status:'active',title:'Remote PG',exclusion:'deployment'}],
 suggestions:[{kind:'relax_constraint',constraint:'deployment',excluded:7}]});

test('explain=true is sent only when asked and evidence is preserved',async()=>{
 const m=mock(json(caps()),json({...base,items:[{...item,evidence:{fields:['title','description'],conceptsMatched:2,conceptsTotal:2}}],
  refinement:refinement({explain:true})}));
 const r=await indexFullTextSearch({search:'postgres database',limit:3,explain:true},m);
 assert.notEqual(r.isError,true);
 assert.deepEqual(JSON.parse(m.calls[1].options.body),{search:'postgres database',limit:3,explain:true});
 assert.deepEqual(r.structuredContent.items[0].evidence.fields,['title','description']);
 assert.equal(r.structuredContent.refinement.concepts.total,2);
 assert.match(r.content[0].text,/known concepts 2\/2/);
});
test('constraints are forwarded, rechecked locally and summarised',async()=>{
 const m=mock(json(caps()),json({...base,items:[{...item,constraintMatch:{deployment:'local',registryType:'npm',transport:'stdio'}}],refinement:constrained()}));
 const r=await indexFullTextSearch({search:'postgres database',limit:3,constraints:{deployment:'local',activeOnly:true}},m);
 assert.notEqual(r.isError,true);
 assert.deepEqual(JSON.parse(m.calls[1].options.body).constraints,{deployment:'local',activeOnly:true});
 assert.equal(r.structuredContent.refinement.excluded.deployment,7);
 assert.match(r.content[0].text,/deployment=local, activeOnly over 13 candidates, 8 excluded/);
 assert.match(r.content[0].text,/relax_constraint:deployment/);
});
test('overstated or mismatched filtering is rejected',async()=>{
 const wrongDeployment=mock(json(caps()),json({...base,items:[{...item,constraintMatch:{deployment:'remote',registryType:null,transport:'streamable-http'}}],refinement:constrained()}));
 assert.equal((await indexFullTextSearch({search:'postgres',limit:3,constraints:{deployment:'local',activeOnly:true}},wrongDeployment)).structuredContent.error,'INVALID_INDEX_RESPONSE');
 const inactive=mock(json(caps()),json({...base,items:[{...item,status:'deprecated',constraintMatch:{deployment:'local',registryType:'npm',transport:'stdio'}}],refinement:constrained()}));
 assert.equal((await indexFullTextSearch({search:'postgres',limit:3,constraints:{deployment:'local',activeOnly:true}},inactive)).structuredContent.error,'INVALID_INDEX_RESPONSE');
 const missingRefinement=mock(json(caps()),json({...base,items:[item]}));
 assert.equal((await indexFullTextSearch({search:'postgres',limit:3,explain:true},missingRefinement)).structuredContent.error,'INVALID_INDEX_RESPONSE');
 const verified=mock(json(caps()),json({...base,items:[{...item,evidence:{fields:['title'],conceptsMatched:1,conceptsTotal:2}}],refinement:refinement({explain:true,installationVerified:true})}));
 assert.equal((await indexFullTextSearch({search:'postgres',limit:3,explain:true},verified)).structuredContent.error,'INVALID_INDEX_RESPONSE');
 const pkg=mock(json(caps()),json({...base,items:[{...item,constraintMatch:{deployment:'local',registryType:'oci',transport:'stdio'}}],
  refinement:refinement({constraintsApplied:{deployment:null,packageTypes:['npm'],noDeclaredRequiredSecrets:false,activeOnly:false},
   excluded:{inactive:0,missingInstallationMetadata:0,noDeclaredInstallOption:0,deployment:0,packageType:2,requiredSecret:0}})}));
 assert.equal((await indexFullTextSearch({search:'postgres',limit:3,constraints:{packageTypes:['npm']}},pkg)).structuredContent.error,'INVALID_INDEX_RESPONSE');
});
test('invalid constraints are refused before any network call',async()=>{
 for(const constraints of [{},{deployment:'cloud'},{deployment:'remote',packageTypes:['npm']},{packageTypes:['npm','npm']},
   {packageTypes:[]},{activeOnly:false},{transport:'stdio'},{packageTypes:['apt']}]){
  const m=mock();
  const r=await indexFullTextSearch({search:'postgres',constraints},m);
  assert.equal(r.structuredContent.error,'INVALID_SEARCH_TERM',JSON.stringify(constraints));
  assert.equal(m.calls.length,0);
 }
 const m=mock();
 assert.equal((await indexFullTextSearch({search:'postgres',explain:'yes'},m)).structuredContent.error,'INVALID_SEARCH_TERM');
 assert.equal(m.calls.length,0);
});
test('capability gating: no refinement offered, or installation metadata unavailable',async()=>{
 const old=mock(json(caps(null)));
 assert.equal((await indexFullTextSearch({search:'postgres',explain:true},old)).structuredContent.error,'FTS_REFINEMENT_UNAVAILABLE');
 assert.equal(old.calls.length,1);
 const down=mock(json(caps({...refinementCap,constraintsAvailable:false})));
 assert.equal((await indexFullTextSearch({search:'postgres',constraints:{deployment:'local'}},down)).structuredContent.error,'FTS_CONSTRAINTS_UNAVAILABLE');
 assert.equal(down.calls.length,1);
 const activeOnly=mock(json(caps({...refinementCap,constraintsAvailable:false})),
  json({...base,items:[{...item,constraintMatch:null}],refinement:refinement({constraintsApplied:{deployment:null,packageTypes:[],noDeclaredRequiredSecrets:false,activeOnly:true},
   excluded:{inactive:0,missingInstallationMetadata:0,noDeclaredInstallOption:0,deployment:0,packageType:0,requiredSecret:0}})}));
 assert.notEqual((await indexFullTextSearch({search:'postgres',limit:3,constraints:{activeOnly:true}},activeOnly)).isError,true);
});
test('plain search keeps the exact prior request body and output shape',async()=>{
 const m=mock(json(caps()),json({...base,items:[item]}));
 const r=await indexFullTextSearch({search:'postgres',limit:3},m);
 assert.deepEqual(JSON.parse(m.calls[1].options.body),{search:'postgres',limit:3});
 assert.equal(r.structuredContent.refinement,undefined);
 assert.equal(Buffer.byteLength(JSON.stringify({search:'x'.repeat(10)+' '.repeat(0),limit:24,explain:true,
  constraints:{deployment:'local',packageTypes:['npm','pypi','oci','nuget','mcpb'],noDeclaredRequiredSecrets:true,activeOnly:true}}))<512,true);
});
