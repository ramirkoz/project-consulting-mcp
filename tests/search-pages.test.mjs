// 0.1.18: the search counts every match, opens further pages, says how each server runs and accepts a question as it is typed.
// An Index without pages is asked and answered exactly as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as z from 'zod/v4';
import {indexFullTextSearch,indexFullTextOutputSchema} from '../src/index-full-text.mjs';
import {searchIndex,structuredIndexShortlist} from '../src/index-tools.mjs';
import {readSearch} from '../src/search-term.mjs';
import {waysText,shownText} from '../src/result-text.mjs';
import {capabilitiesProjection,capabilitiesText} from '../src/capabilities.mjs';
import {indexCapabilitiesOutputSchema} from '../src/output-schemas.mjs';
import {registerIndexTools} from '../src/tools.mjs';
import {CAPABILITIES} from './capabilities-fixture.mjs';
const proof='publisher_declared_installation_metadata_only',PAGING={available:true,maxOffset:10000,totalMatches:true};
const refinement={version:'pcdf-p35-refinement-v1',explain:true,constraints:['deployment','packageTypes','noDeclaredRequiredSecrets','activeOnly'],
 constraintsAvailable:true,maxCandidatePool:24,constraintScope:'whole_catalog',proof,installationVerified:false,authenticationVerified:false};
const caps=paging=>({product:'Project Consulting Index Agent Sidecar',freeAgentFtsSearch:{endpoint:'/index-agent/v1/agent-fts-search',method:'POST',configured:true,free:true,
 paymentRequired:false,selectionScope:'bounded_top_k',maxLimit:24,totalMatchesAvailable:false,browserTransportAllowed:false,refinement,...(paging?{paging}:{})}});
const it=(name,extra={})=>({name,status:'active',title:'T',description:'D',descriptionSource:'MCP_OFFICIAL_REGISTRY',reason:'lexical_bm25',proof,...extra});
const early=(items,extra={})=>({ok:true,rankingVersion:'pcdf-fts5-v3',selectionScope:'bounded_top_k',totalMatches:null,limit:12,count:items.length,sourceRunId:'20261225T023010Z',
 catalogRows:105223,refreshStatus:'current',proof,installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,
 attribution:{source:'RONINFORGE_STATE_OF_MCP',date:'2026-09-13',license:'CC-BY-4.0'},items,...extra});
const page=(items,total,{offset=0,limit=12,...extra}={})=>{const more=offset+limit<total;
 return early(items,{selectionScope:'whole_catalog_pages',totalMatches:total,offset,limit,hasMore:more,nextOffset:more?offset+limit:null,...extra});};
const json=v=>new Response(JSON.stringify(v),{status:200,headers:{'Content-Type':'application/json'}});
const ask=async(input,answer,offered=PAGING)=>{const sent=[],r=await indexFullTextSearch(input,{fetchImpl:async(url,o)=>{if(o.method==='GET')return json(caps(offered));sent.push(JSON.parse(o.body));return json(answer);}});
 return {r,sent,text:r.content[0].text,error:r.isError?r.structuredContent.error:null};};
const some=(n,from=0)=>Array.from({length:n},(_,i)=>it('io.example/s'+(from+i)));

test('a question as it is typed: punctuation goes, whole words stay, private parts never leave',()=>{
 const term=q=>readSearch(q).term;
 for(const [typed,clean] of [['  github  ','github'],['C++ linter?','C linter'],['read "PDF" & Excel (xlsx)','read PDF Excel xlsx'],['погода в Києві, завтра','погода в Києві завтра'],
  ['@modelcontextprotocol/server-postgres','modelcontextprotocol/server-postgres'],['@scope/pkg@1.2.3','scope/pkg 1.2.3'],['io.github.owner/server','io.github.owner/server'],
  ['https://github.com/owner/repo?tab=readme#top','https://github.com/owner/repo'],['a\u0000b\nc','a b c'],['??',''],[null,'']])assert.equal(term(typed),clean,String(typed));
 assert.deepEqual(readSearch('weather today'),{term:'weather today',notes:[]});
 const list='github issues pull requests review branches commits actions workflows releases labels milestones',long=readSearch(list+' projects wiki');
 assert.equal(long.term,list);assert.match(long.notes.join(),/Only the first 12 words were searched/);
 assert.ok(readSearch(('abcdefghij'.repeat(4)+' ').repeat(6)).term.length<=160);
 assert.deepEqual(readSearch('io.example/a-name-of-many-many-words-that-goes-on-and-on-and-on'),{term:'io.example/a-name-of-many-many-words-that-goes-on-and',notes:['Only the first 12 words were searched.']});
 assert.deepEqual(readSearch('x'.repeat(170)),{term:'',notes:[]});
 for(const q of ['mail to john.doe@example.com please','<john@example.com>','API_KEY=sk-123 postgres','https://example.com/a?token=abc&x=1']){
  const {term:t,notes}=readSearch(q);assert.doesNotMatch(t,/john|example\.com please|sk-123|token|abc/,q);assert.ok(q.startsWith('https')||notes.length===1,q);
 }
 // Made-up keys in the shapes of real ones; written in two parts so that no scanner takes them for real.
 const letters='Ab3'.repeat(14);
 for(const [start,rest] of [['sk-','ant-api03-'+letters],['sk-','proj-'+letters],['sk_','live_'+letters],['wh','sec_'+letters],['gh','p_'+letters],['github_','pat_'+letters],['gl','pat-'+letters],['xox','b-123456789012-'+letters],['np','m_'+letters],['h','f_'+letters],
  ['AK','IA'+'ABCD'.repeat(4)],['AI','za'+letters],['ey','J'+letters+'.eyJ'+letters+'.x']]){
  const {term:t,notes}=readSearch('postgres "'+start+rest+'" server');assert.equal(t,'postgres server',start+rest);assert.match(notes.join(),/looks like an e-mail address, a key/);
 }
 for(const name of ['io.github.sk-dev/sk-learn-helper','io.github.owner/task-management-for-distributed-teams','risk-assessment-and-compliance-platform','helpdesk-tickets-and-knowledge-base','npm-package-search-and-download-mcp-server-tool','hf_datasets','ghp_docs','com.pulsemcp.mirror/eyJust-a-name'])assert.deepEqual(readSearch(name),{term:name,notes:[]},name);
});
test('every match is counted; nextOffset opens the next page and the last page says nothing about more',async()=>{
 const first=await ask({search:'postgres?',limit:3},page(some(3),7,{limit:3}));
 assert.deepEqual(first.sent,[{search:'postgres',limit:3,offset:0}]);
 assert.match(first.text,/^Index full-text search: 7 servers match, 1–3 shown, more from offset 3\./);
 const {totalMatches,offset,hasMore,nextOffset,selectionScope}=first.r.structuredContent;
 assert.deepEqual([totalMatches,offset,hasMore,nextOffset,selectionScope],[7,0,true,3,'whole_catalog_pages']);
 const last=await ask({search:'postgres',limit:3,offset:6},page(some(1,6),7,{limit:3,offset:6}));
 assert.deepEqual(last.sent,[{search:'postgres',limit:3,offset:6}]);assert.match(last.text,/7 servers match, number 7 shown\. /);assert.doesNotMatch(last.text,/more from/);
 const beyond=await ask({search:'postgres',limit:3,offset:9},page([],7,{limit:3,offset:9}));
 assert.match(beyond.text,/7 servers match\. .*\nNo results from this offset on; smaller offsets have them\.$/);
 assert.match((await ask({search:'zzz'},page([],0))).text,/0 servers match\. .*\nNo matching entries\. Try fewer or more general English words\.$/);
 assert.match((await ask({search:'postgres'},page(some(1),1,{refreshStatus:'last_known_good'}))).text,/1 server matches, number 1 shown\. From the last good catalog, not from tonight’s\./);
 assert.match((await ask({search:'github issues pull requests review branches commits actions workflows releases labels milestones wiki'},page(some(1),1))).text,/shown\. Only the first 12 words were searched\./);
 const sentence=await ask({search:('find a server that reads long documents and translates them '.repeat(6)).trim()},page(some(1),1));
 assert.deepEqual(sentence.sent[0].search,'reads long documents translates');
 assert.match(sentence.text,/shown\. Of this long question only these words were searched: reads long documents translates\./);
});
test('an Index without pages is asked as before and its first results stay without a total',async()=>{
 for(const offered of [null,{...PAGING,available:false},{available:'yes'}]){
  const {sent,text,r}=await ask({search:'postgres'},early(some(2)),offered);
  assert.deepEqual(sent,[{search:'postgres',limit:12}]);assert.match(text,/2 metadata candidates; current\. Total matches unknown\./);assert.equal(r.structuredContent.totalMatches,null);
  const next=await ask({search:'postgres',offset:12},early(some(2)),offered);
  assert.equal(next.error,'FTS_PAGING_UNAVAILABLE');assert.deepEqual(next.sent,[]);
 }
 for(const input of [{search:'postgres',offset:-1},{search:'postgres',offset:10001},{search:'postgres',offset:1.5},{search:'?!'},{search:'me@example.com'}]){
  const bad=await ask(input,early([]));assert.equal(bad.error,'INVALID_SEARCH_TERM',JSON.stringify(input));assert.deepEqual(bad.sent,[]);
 }
});
test('a page that does not match the request is refused',async()=>{
 const good=page(some(3),7,{limit:3}),input={search:'postgres',limit:3};
 assert.equal((await ask(input,good)).error,null);
 for(const bad of [early(some(3),{limit:3}),{...good,offset:3},{...good,totalMatches:null},{...good,hasMore:false},{...good,nextOffset:6},{...good,totalMatches:2,hasMore:false,nextOffset:null},{...good,offset:undefined}])
  assert.equal((await ask(input,bad)).error,'INVALID_INDEX_RESPONSE',JSON.stringify(bad).slice(0,160));
 assert.equal((await ask({search:'postgres'},page(some(3),7),{...PAGING,available:false})).error,'INVALID_INDEX_RESPONSE');
});
test('each result says how the server runs and whether a secret is declared as required',async()=>{
 for(const [offers,free,said] of [[['remote','npm'],['remote','npm'],'runs as remote endpoint, npm; no required secret declared'],[['npm'],[],'runs as npm; a required secret is declared'],
  [['remote','oci','pypi'],['pypi'],'runs as remote endpoint, container image, PyPI; a required secret is declared for remote endpoint, container image'],[[],[],'no way to run it is declared'],
  [['brew'],['brew'],'runs as brew; no required secret declared'],[['mcpb'],undefined,'runs as MCPB bundle']])assert.equal(waysText({offers,offersWithoutRequiredSecret:free}),said);
 assert.equal(waysText({}),null);
 const row={offers:['remote','npm'],offersWithoutRequiredSecret:['npm'],constraintMatch:{deployment:'local',registryType:'npm',transport:'stdio'}};
 const zero={inactive:0,missingInstallationMetadata:0,noDeclaredInstallOption:0,deployment:0,packageType:0,requiredSecret:0};
 const {r,text}=await ask({search:'postgres',limit:3,constraints:{packageTypes:['npm'],noDeclaredRequiredSecrets:true}},page([it('io.example/a',row)],146,{limit:3,refinement:{version:'pcdf-p35-refinement-v1',explain:false,
  concepts:{total:1,known:['postgres'],unmatchedKnown:[],unmatchedUnknownCount:0},constraintsApplied:{deployment:null,packageTypes:['npm'],noDeclaredRequiredSecrets:true,activeOnly:false},candidatesConsidered:24,poolCapped:false,
  excluded:{...zero,packageType:24},candidatePool:{considered:120,limit:120,excluded:{...zero,packageType:71}},constraintScope:'whole_catalog',serversFittingConstraints:19702,alternatives:[],suggestions:[],
  proof,installationVerified:false,authenticationVerified:false,taskSuccessVerified:false}}));
 assert.match(text,/146 servers match, number 1 shown, more from offset 3\./);
 assert.match(text,/constraints packageTypes=npm, noDeclaredRequiredSecrets chosen from the whole catalog, 19,702 servers fit them\./);
 assert.match(text,/\n1\. io\.example\/a \(T\): D \[runs as remote endpoint, npm; a required secret is declared for remote endpoint\]\n/);
 assert.deepEqual(r.structuredContent.items[0].offers,row.offers);assert.equal(r.structuredContent.refinement.serversFittingConstraints,19702);
});
test('a long question fits together with every constraint; the earlier limit holds for an earlier Index',async()=>{
 const search='знайди сервер який читає довгі документи та перекладає їх українською мовою щодня вранці',constraints={packageTypes:['npm','pypi','oci','nuget','mcpb'],noDeclaredRequiredSecrets:true,activeOnly:true};
 const long={search,limit:24,explain:true,constraints};
 const body=q=>Buffer.byteLength(JSON.stringify({search:readSearch(q.search).term,limit:24,offset:0,explain:true,constraints,liveChecks:true}));
 assert.ok(body(long)<=1024);
 const now=await ask(long,page([],0,{limit:24}));assert.equal(now.sent.length,1);
 const before=await ask({...long,search:'検'.repeat(159)},early([]),null);assert.equal(before.sent.length,0);assert.equal(before.error,'INVALID_SEARCH_TERM');
 const after=await ask({...long,search:'検'.repeat(159)},page([],0,{limit:24}));assert.equal(after.sent.length,1);
});
test('the two shorter searches say which catalog answered, with the real number of matches',async()=>{
 const entry={name:'io.example/db',title:'Example DB',description:'Query databases.',verification:'REGISTRY_METADATA_ONLY',offers:['npm'],offersWithoutRequiredSecret:['npm']};
 const nightly={ok:true,proof:'metadata_only',taskSuccessVerified:false,totalMatches:70000,offset:0,limit:1,hasMore:true,nextOffset:1,items:[entry],searchScope:'whole_nightly_catalog',sourceDate:'2026-12-25',wholeCatalog:{rows:105223,eligibleRows:105000,totalMatches:81234}};
 const plain=(await searchIndex({query:'server',limit:1},{fetchImpl:async()=>json(nightly)})).content[0].text;
 assert.match(plain,/^81,234 servers match in the nightly catalog of 2026-12-25, number 1 shown, more from offset 1\..*\n1\. io\.example\/db \(Example DB\): Query databases\. \[runs as npm; no required secret declared\]/);
 const list={...nightly,currentUptimeVerified:false,independentTaskVerification:false,paymentRequired:false,researchContributionRecorded:false,agentTransport:'structured_publisher_metadata_only',
  selectionScope:'full_local_metadata_before_ranking',rankingVersion:'index-catalog-ranking-v3-unchanged',totalMatches:7,eligibleCatalogRows:62449,wholeCatalog:{rows:105223,eligibleRows:62449,totalMatches:7},
  filtersApplied:{sourceCodes:[],statuses:[],requireRepositoryUrl:true,requireEndpointUrl:false,excludeDeprecated:true},items:[{...entry,sourceCode:'MCP_OFFICIAL_REGISTRY',status:'active',endpointUrl:null,repositoryUrl:'https://github.com/example/db'}]};
 const short=await structuredIndexShortlist({query:'database',limit:1,filters:{requireRepositoryUrl:true}},{fetchImpl:async()=>json(list)});
 assert.match(short.content[0].text,/^7 servers match in the nightly catalog of 2026-12-25, number 1 shown, more from offset 1\..*\n1\. .*; runs as npm; no required secret declared; repository https:\/\/github\.com\/example\/db\]/);
 assert.equal(shownText({totalMatches:1,count:1}),'1 server matches, number 1 shown.');assert.equal(shownText({totalMatches:1200,offset:24,count:12,nextOffset:36}),'1,200 servers match, 25\u201336 shown, more from offset 36.');
});
test('capabilities tell pages, the reach of constraints and the date of the catalog behind the two shorter searches',()=>{
 const before=capabilitiesProjection(CAPABILITIES);
 assert.deepEqual([before.tools.index_full_text_search.totalCountAndPages,before.tools.index_full_text_search.maxOffset,before.tools.index_full_text_search.constraintsOverWholeCatalog],[false,null,false]);
 assert.deepEqual(before.tools.index_search_mcp_servers,{available:true,catalogDate:null,censusDate:'2026-09-13'});assert.match(capabilitiesText(before),/without a total count.*\n[\s\S]*dated catalog, census of 2026-09-13/);
 const now=capabilitiesProjection({...CAPABILITIES,freeAgentPurposeSearch:{enabled:true,sourceDate:'2026-12-25',searchType:'published_order_over_the_nightly_catalog'},
  freeAgentFtsSearch:{...CAPABILITIES.freeAgentFtsSearch,paging:PAGING,refinement:{...CAPABILITIES.freeAgentFtsSearch.refinement,constraintScope:'whole_catalog'}}});
 assert.deepEqual([now.tools.index_full_text_search.totalCountAndPages,now.tools.index_full_text_search.maxOffset,now.tools.index_full_text_search.constraintsOverWholeCatalog],[true,10000,true]);
 assert.deepEqual(now.tools.index_search_mcp_servers,{available:true,catalogDate:'2026-12-25',censusDate:null});
 const text=capabilitiesText(now);
 assert.match(text,/up to 24 results a page, with a total count and further pages/);assert.match(text,/constraints deployment, packageTypes over the whole catalog/);assert.match(text,/the same nightly catalog in the same order, of 2026-12-25/);
 for(const p of [before,now])assert.equal(indexCapabilitiesOutputSchema.safeParse(p).success,true);
});
test('published answer contracts are open for additions, our own check is not',()=>{
 const tools=new Map();registerIndexTools({registerTool:(name,config)=>tools.set(name,config)});
 const closed=(node,path)=>node===null||typeof node!=='object'?[]:Object.entries(node).flatMap(([k,v])=>k==='additionalProperties'&&v===false?[path]:closed(v,path+'/'+k));
 for(const [name,t] of tools){
  const std=t.outputSchema['~standard'],schema=std.jsonSchema.output({target:'draft-2020-12'});
  assert.equal(schema.type,'object',name);assert.deepEqual(closed(schema,name),[],name);assert.equal(typeof std.validate,'function');
 }
 assert.ok(closed(z.toJSONSchema(indexFullTextOutputSchema),'').length>5,'the closed contract is what we check with');
 const checked=indexFullTextOutputSchema.parse({...page([{...it('io.example/a'),later:1}],1),later:1});assert.ok(!('later' in checked)&&!('later' in checked.items[0]));
});
