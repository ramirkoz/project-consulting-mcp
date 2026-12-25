// A shortened answer of https://pc.zp.ua/index-agent/v1/capabilities, with parts that must not reach the result.
export const CAPABILITIES=Object.freeze({
 ok:true,product:'Project Consulting Index Agent Sidecar',schemaVersion:'0.5.0',
 freeAgentPurposeSearch:{endpoint:'/index-agent/v1/agent-purpose-search',enabled:true,sourceDate:'2026-09-13'},
 freeAgentStructuredShortlist:{enabled:true},
 freeAgentExactCompare:{enabled:true,registrySnapshot:true,requestFlag:'details'},
 licensedAggregateAccess:{enabled:false},agentDatasetSales:{enabled:false,price:null},demandSignals:{collected:true},
 sharedRequestLimits:{windowSeconds:600,indexedRoutes:2400,rankedRoutes:300,ranked:['/index-agent/v1/agent-purpose-search']},
 freeAgentInstallationMetadata:{enabled:true,templates:{requestFlag:'templates',clients:['claude_code','vscode'],unknownClients:['cursor']}},
 freeAgentFtsSearch:{privacyNotice:'Public identifiers only.',endpoint:'/index-agent/v1/agent-fts-search',configured:true,maxLimit:24,
  refinement:{constraints:['deployment','packageTypes'],constraintsAvailable:true}},
 freeAgentLiveChecks:{method:'https://pc.zp.ua/index/live-checks/',enabled:true,generatedAt:'2026-12-25T01:18:14.581Z',endpointsChecked:10100,endpointsResponded:5842,requestFlag:'liveChecks'},
 freeAgentQualitySignals:{method:'https://pc.zp.ua/index/quality-signals/',packageFacts:'available',packageFactsGeneratedAt:'2026-12-25T04:05:51.473Z',
  versionsObserved:31032,repositoriesObserved:46175,checks:['version_published','listing_active']}
});
