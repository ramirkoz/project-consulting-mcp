import test from 'node:test';
import assert from 'node:assert/strict';
import {searchIndex,indexCapabilities,validateSearch} from '../src/index-tools.mjs';
import {exportGuide,PROVIDERS} from '../src/coster-guide.mjs';
import {CAPABILITIES} from './capabilities-fixture.mjs';
const reply=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
test('search validation rejects bad inputs before network',async()=>{
  assert.match(validateSearch({query:'a'}),/2–56/);
  assert.match(validateSearch({query:'a'.repeat(57)}),/2–56/);
  assert.match(validateSearch({query:'abc',limit:25}),/Limit/);
  assert.match(validateSearch({query:'abc',offset:70001}),/Offset/);
  let called=0;
  const out=await searchIndex({query:'?'},{fetchImpl:async()=>{called++;throw Error('should not fetch')}});
  assert.equal(out.isError,true);assert.equal(called,0);
});
test('search forwards bounded query to official API without browser headers',async()=>{
  const seen=[];
  const fetchImpl=async(url,options)=>{
    seen.push({url,options});
    return reply({ok:true,proof:'metadata_only',totalMatches:1,hasMore:false,nextOffset:null,
      items:[{name:'Example',description:'Metadata listing only'}],
      taskSuccessVerified:false,currentUptimeVerified:false});
  };
  const out=await searchIndex({query:'PostgreSQL',limit:3,offset:2},{fetchImpl});
  assert.equal(seen.length,1);
  assert.equal(seen[0].url,'https://pc.zp.ua/index-agent/v1/agent-purpose-search');
  assert.equal(seen[0].options.method,'POST');
  assert.deepEqual(JSON.parse(seen[0].options.body),{search:'PostgreSQL',offset:2,limit:3});
  assert.equal(Object.keys(seen[0].options.headers).some(x=>/^(?:origin|sec-fetch-)/i.test(x)),false);
  assert.equal(out.structuredContent.items[0].name,'Example');
  assert.equal(out.structuredContent.taskSuccessVerified,false);
  assert.match(out.content[0].text,/not prove uptime, safety/i);
});
test('HTTP errors 400/413/429/503 do not retry',async()=>{
  const codes=new Map([[400,'INVALID_SEARCH_TERM'],[413,'SEARCH_TOO_LARGE'],
    [429,'RATE_LIMITED'],[503,'INDEX_UNAVAILABLE']]);
  for(const [status,code] of codes){
    let count=0;
    const result=await searchIndex({query:'abc'},{fetchImpl:async()=>{count++;return reply({},status)}});
    assert.equal(result.isError,true);
    assert.equal(result.structuredContent.error,code);
    assert.equal(count,1);
  }
});
test('network errors retry once, never indefinitely',async()=>{
  let count=0;
  const result=await indexCapabilities({fetchImpl:async()=>{
    count++;if(count===1)throw Error('temporary TCP');
    return reply(CAPABILITIES);
  }});
  assert.equal(count,2);
  assert.equal(result.structuredContent.free,true);
});
test('capabilities: what works, how fresh the data is, shared limits; internals and disabled features stay out',async()=>{
  const seen=[];
  const r=await indexCapabilities({fetchImpl:async url=>{seen.push(url);return reply(CAPABILITIES);}}),p=r.structuredContent,t=r.content[0].text;
  assert.deepEqual(seen,['https://pc.zp.ua/index-agent/v1/capabilities']);
  assert.deepEqual(p.sharedRequestLimits,{windowSeconds:600,search:2400,purposeSearch:300});
  assert.deepEqual([p.liveChecks.updated,p.liveChecks.endpointsChecked,p.qualitySignals.checks.length,p.tools.index_search_mcp_servers.censusDate],['2026-12-25',10100,2,'2026-09-13']);
  assert.deepEqual([p.safetyVerified,p.uptimeVerified,p.taskSuccessVerified],[false,false,false]);
  assert.doesNotMatch(JSON.stringify(p)+t,/agentDatasetSales|licensedAggregate|demandSignals|privacyNotice/);
  for(const part of ['index_full_text_search: available; up to 24 results','no public documentation to build it from: cursor','reads the nightly registry snapshot','10,100 public endpoints checked, 5,842 answered MCP initialize; updated 2026-12-25',
    'per 10 minutes: 2,400 requests for full-text search','no proof of safety, uptime or task success'])assert.ok(t.includes(part),part+' in '+t);
  // A part the Index does not report is "not available", never a guess; a foreign or failed answer is an error.
  const bare=await indexCapabilities({fetchImpl:async()=>reply({ok:true,product:'Project Consulting Index Agent Sidecar',freeAgentLiveChecks:'yes',sharedRequestLimits:{windowSeconds:600}})});
  assert.deepEqual([bare.structuredContent.tools.index_full_text_search.available,bare.structuredContent.liveChecks.available,bare.structuredContent.sharedRequestLimits],[false,false,null]);
  assert.match(bare.content[0].text,/index_full_text_search: not available right now/);
  for(const bad of [{ok:false,product:'Project Consulting Index'},{ok:true,product:'Another service'},{}])
    assert.equal((await indexCapabilities({fetchImpl:async()=>reply(bad)})).structuredContent.error,'INVALID_INDEX_RESPONSE');
});
test('a used-up shared limit says what to do',async()=>{
  const r=await searchIndex({query:'abc'},{fetchImpl:async()=>reply({},429)});
  assert.match(r.content[0].text,/^RATE_LIMITED: The request limit shared by all users .* renews within ten minutes/);
});
test('Coster guide is static, six providers (Together AI and Fireworks AI included); no local audits',()=>{
  assert.deepEqual(PROVIDERS,['openai','openrouter','anthropic','gemini','together','fireworks']);
  const out=exportGuide();
  assert.equal(out.structuredContent.guides.length,6);
  assert.match(exportGuide('together').content[0].text,/Download CSV/);
  assert.match(exportGuide('fireworks').content[0].text,/export-usage-costs --start-time YYYY-MM-DD --end-time YYYY-MM-DD/);
  assert.match(exportGuide('fireworks').content[0].text,/only the last 24 hours/);
  assert.match(exportGuide('fireworks').content[0].text,/up to 31 days/);
  assert.equal(exportGuide('mistral').isError,true);
  assert.equal(out.structuredContent.phase,'A');
  assert.match(out.content[0].text,/does not read or audit local files/);
  const single=exportGuide('openrouter');
  assert.equal(single.structuredContent.guides.length,1);
  assert.match(single.content[0].text,/single authoritative Spend view/);
});

test('a 200 response without verified metadata-only envelope is NOT treated as a successful search',async()=>{
 const broken=await searchIndex({query:'pdf'},{
   fetchImpl:async()=>reply({ok:true,items:[{name:'untrusted'}],totalMatches:1})
 });
 assert.equal(broken.isError,true);
 assert.equal(broken.structuredContent.error,'INVALID_INDEX_RESPONSE');
 const malformedItem=await searchIndex({query:'pdf'},{
   fetchImpl:async()=>reply({ok:true,proof:'metadata_only',
     totalMatches:1,taskSuccessVerified:false,
     items:[{name:'',description:'malformed'}]})
 });
 assert.equal(malformedItem.isError,true);
 assert.equal(malformedItem.structuredContent.error,'INVALID_INDEX_RESPONSE');
 const negativeCount=await searchIndex({query:'pdf'},{
   fetchImpl:async()=>reply({ok:true,proof:'metadata_only',
     totalMatches:-1,taskSuccessVerified:false,items:[]})
 });
 assert.equal(negativeCount.isError,true);
 const badCap=await indexCapabilities({
   fetchImpl:async()=>reply({message:'unrelated JSON'})
 });
 assert.equal(badCap.isError,true);
 assert.equal(badCap.structuredContent.error,'INVALID_INDEX_RESPONSE');
});
