// A shortened answer of https://pc.zp.ua/index-agent/v1/agent-similar-servers (Index API since its P46).
export const SIMILAR_RULES='https://pc.zp.ua/index/ranking/#similar';
export const LIVE=Object.freeze({version:'pcdf-p38-live-checks-v1',method:'https://pc.zp.ua/index/live-checks/',proof:'own_dated_mcp_handshake_observation',toolsCalled:false,credentialsSent:false,
 uptimeVerified:false,securityVerified:false,taskSuccessVerified:false,status:'available',generatedAt:'2026-12-25T01:18:14.581Z'});
export const QUALITY=Object.freeze({version:'pcdf-p40-quality-signals-v1',method:'https://pc.zp.ua/index/quality-signals/',proof:'dated_public_facts_and_published_rules',packageFacts:'available',
 packageFactsGeneratedAt:'2026-12-25T17:52:04.771Z',sources:['deps.dev','GitHub API'],safetyVerified:false,securityVerified:false,uptimeVerified:false,taskSuccessVerified:false});
export const alike=(name,x={})=>({name,title:name,status:'active',description:'Search and read Notion pages.',closeness:'close',sharedTerms:['notion','search'],samePublisher:false,
 orderedBy:{ownRepositoryStars:null,serversSharingRepository:null,fault:null},sameRepository:false,offers:['npm'],offersWithoutRequiredSecret:['npm'],...x});
export const SOURCE=Object.freeze({name:'com.notion/mcp',title:'Notion',status:'active',description:'Search, read and update your Notion workspace.'});
export const similarAnswer=(items,x={})=>({ok:true,similarityVersion:'pcdf-p46-similar-v1',similarityBasis:'shared_public_listing_terms',method:SIMILAR_RULES,name:SOURCE.name,found:true,source:{...SOURCE},
 terms:['notion','workspace','search','update','read'],limit:8,count:items.length,items,constraintsApplied:null,sourceRunId:'20261225T023010Z',catalogRows:105223,catalogGeneratedAt:'2026-12-25T18:31:24.731Z',refreshStatus:'current',
 proof:'publisher_declared_installation_metadata_only',replacementVerified:false,installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false,paymentRequired:false,researchContributionRecorded:false,...x});
export const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
// With both extras, as the tool asks for them by default.
export const checkedAnswer=(items,x={})=>similarAnswer(items.map(i=>({liveCheck:null,quality:null,...i})),{liveChecks:LIVE,qualitySignals:QUALITY,...x});
