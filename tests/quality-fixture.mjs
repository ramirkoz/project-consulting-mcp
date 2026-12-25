// Synthetic Index API P40 answer (same shape as the live contract) shared by the package and remote tests.
export const QUALITY_META={version:'pcdf-p40-quality-signals-v1',method:'https://pc.zp.ua/index/quality-signals/',proof:'dated_public_facts_and_published_rules',
 packageFacts:'available',packageFactsGeneratedAt:'2026-12-25T03:52:00.000Z',
 sources:['deps.dev','OSV.dev advisories via deps.dev','npm and PyPI registries','Official MCP Registry listing','Index live checks'],
 safetyVerified:false,securityVerified:false,uptimeVerified:false,taskSuccessVerified:false};
export const QUALITY={...QUALITY_META,summary:{passed:6,evaluated:10,warnings:['not_deprecated','no_known_advisories'],notes:['latest_version','verified_provenance']},
 packages:[{registryType:'npm',identifier:'@example/db-mcp',version:'1.2.3',status:'observed',observedAt:'2026-12-25T03:51:00.000Z',
  facts:{exists:true,publishedAt:'2026-12-01T10:00:00.000Z',latest:false,deprecated:true,licenses:['MIT'],verifiedProvenance:false,sourceRepository:null,advisories:['GHSA-aaaa-bbbb-cccc']},
  checks:{version_published:'pass',latest_version:'note',recent_release:'pass',license_identified:'pass',not_deprecated:'warning',no_known_advisories:'warning',verified_provenance:'note'}},
  {registryType:'mcpb',identifier:'https://github.com/example/db/releases/download/v1/db.mcpb',version:'1.2.3',status:'listing_only',observedAt:null,facts:{fileHashDeclared:true},checks:{file_hash_declared:'pass'}}],
 listing:{observedAt:'2026-12-25T02:45:42.117Z',facts:{publisherStatus:'active',declaredRequiredSecrets:1},checks:{listing_active:'pass'}},
 remote:{observedAt:'2026-12-25T01:05:00.000Z',facts:{outcome:'auth_required',toolCount:null},checks:{remote_reachable:'pass'}}};
