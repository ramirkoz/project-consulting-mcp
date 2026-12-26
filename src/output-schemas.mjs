// MCP read-only output contracts. New P1.5f exact comparison is metadata only.
// Enforce stable core fields while allowing new additive fields from Index API.
// Tool errors use MCP isError=true; the SDK is expected to skip success-schema
// validation for errors. Tests MUST exercise real 2.4.0 stdio client behavior.
import * as z from 'zod/v4';
import {PROVIDERS as EXPORT_GUIDE_PROVIDERS} from './coster-guide.mjs';
import {installationLiveChecksSchema,liveCheckCompactSchema} from './live-checks.mjs';
import {installationQualitySchema,qualitySummarySchema} from './quality-signals.mjs';
import {serverPagesSchema,serverPageSchema} from './server-pages.mjs';

export const indexSearchOutputSchema=z.object({
  ok:z.literal(true),
  proof:z.literal('metadata_only'),
  taskSuccessVerified:z.literal(false),
  totalMatches:z.number().int().nonnegative(),
  items:z.array(z.object({
    name:z.string().min(1).max(160),
    title:z.string().max(150).optional(),
    description:z.string().max(550).optional(),
    version:z.string().max(60).optional(),
    matchField:z.enum(['name','title','description','multiple']).optional(),
    verification:z.enum([
      'PUBLISHER_METADATA_ONLY',
      'REGISTRY_METADATA_ONLY',
      'GITHUB_REPOSITORY_METADATA_ONLY'
    ]).optional()
  }).passthrough()).max(24),
  serverPages:serverPagesSchema
}).passthrough();

// What works right now, how fresh the data is and which limits all users share: a projection of the Index Agent capabilities.
const available=z.boolean();
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount=z.number().int().nonnegative();
export const indexCapabilitiesOutputSchema=z.object({
  ok:z.literal(true),
  product:z.literal('Project Consulting Index'),
  source:z.literal('https://pc.zp.ua/index-agent/v1/capabilities'),
  free:z.literal(true),
  tools:z.object({
    index_full_text_search:z.object({available,maxResults:amount.nullable(),totalCountAndPages:z.boolean(),maxOffset:amount.nullable(),constraints:z.array(z.string().max(40)).max(16),
      constraintsOverWholeCatalog:z.boolean().describe('false: the constraints choose from the best matches only.'),
      order:z.object({servers:amount.nullable(),updated:day.nullable(),method:z.string().max(120).nullable()}).nullable().describe('The published order of the results; null when the earlier search answers.')}),
    index_installation_metadata:z.object({available,templateClients:z.array(z.string().max(32)).max(32),clientsWithoutDocumentation:z.array(z.string().max(32)).max(32)}),
    index_compare_mcp_servers:z.object({available,nightlySnapshot:z.boolean()}),
    index_search_mcp_servers:z.object({available,catalogDate:day.nullable().describe('Date of the nightly catalog it reads; null while it reads the older dated one.'),censusDate:day.nullable()}),
    index_shortlist_mcp_servers:z.object({available}),
    index_similar_servers:z.object({available,method:z.string().max(120).nullable()})
  }),
  liveChecks:z.object({available,updated:day.nullable(),endpointsChecked:amount.nullable(),endpointsAnswered:amount.nullable(),method:z.string().max(120).nullable()}),
  qualitySignals:z.object({available,updated:day.nullable(),checks:z.array(z.string().max(48)).max(64),packageVersions:amount.nullable(),repositories:amount.nullable(),method:z.string().max(120).nullable()}),
  pages:z.object({servers:z.string().max(120).nullable().describe('Address of the page of one server for people; {name} is its exact name.'),topics:z.string().max(120).nullable().describe('Overview of the pages by topic.'),
    newByTopic:z.string().max(120).nullable().describe('Atom feed of the servers of one topic that the Index first saw in the last 30 days; {topic} is the last part of the address of its page.')})
    .describe('Pages of the website with the same facts; data.json after an address gives them to programs. null: not offered right now.'),
  sharedRequestLimits:z.object({windowSeconds:amount,search:amount,purposeSearch:amount}).nullable().describe('Requests all users together may send in one window: search is full-text search, comparison and installation metadata; purposeSearch is purpose search, shortlist and similar servers.'),
  safetyVerified:z.literal(false),uptimeVerified:z.literal(false),taskSuccessVerified:z.literal(false)
});

const provider=z.enum(EXPORT_GUIDE_PROVIDERS);
export const costerExportGuideOutputSchema=z.object({
  phase:z.literal('A'),
  guides:z.array(z.object({
    provider,
    dashboard:z.string().url(),
    instructions:z.array(z.string().min(1)).min(1),
    notes:z.string()
  })).min(1).max(EXPORT_GUIDE_PROVIDERS.length),
  freeAuditUrl:z.literal('https://pc.zp.ua/coster/'),
  notice:z.string().min(1)
}).passthrough();

 
// NEXT candidate only: structured shortlists are never verified MCP executions.
// Keep success schema strict on provenance/verification claims; SDK isError
// responses remain outside this success schema.
const sourceCode=z.enum(['RONINFORGE_STATE_OF_MCP','MCP_OFFICIAL_REGISTRY','GITHUB_PUBLIC_REPOSITORY']);
const entryStatus=z.enum(['active','deprecated','candidate','unknown']);
const publicHttps=z.string().url().refine(value=>{
  try{
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&
      !u.search&&!u.hash&&u.hostname.includes('.')&&
      u.hostname!=='localhost'&&!/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname);
  }catch{return false}
});
const codeHostHttps=publicHttps.refine(value=>{
  const host=new URL(value).hostname;
  return ['github.com','gitlab.com','codeberg.org','bitbucket.org'].includes(host);
});
export const indexStructuredShortlistOutputSchema=z.object({
  ok:z.literal(true),
  proof:z.literal('metadata_only'),
  taskSuccessVerified:z.literal(false),
  currentUptimeVerified:z.literal(false),
  independentTaskVerification:z.literal(false),
  paymentRequired:z.literal(false),
  researchContributionRecorded:z.literal(false),
  agentTransport:z.literal('structured_publisher_metadata_only'),
  selectionScope:z.literal('full_local_metadata_before_ranking'),
  rankingVersion:z.literal('index-catalog-ranking-v3-unchanged'),
  totalMatches:z.number().int().nonnegative(),
  eligibleCatalogRows:z.number().int().min(0).max(70000),
  offset:z.number().int().min(0).max(70000),
  limit:z.number().int().min(1).max(24),
  hasMore:z.boolean(),
  nextOffset:z.number().int().nonnegative().nullable(),
  filtersApplied:z.object({
    sourceCodes:z.array(sourceCode).max(3),
    statuses:z.array(entryStatus).max(4),
    requireRepositoryUrl:z.boolean(),
    requireEndpointUrl:z.boolean(),
    excludeDeprecated:z.boolean()
  }),
  items:z.array(z.object({
    name:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/),
    verification:z.enum([
      'PUBLISHER_METADATA_ONLY','REGISTRY_METADATA_ONLY','GITHUB_REPOSITORY_METADATA_ONLY'
    ]),
    sourceCode,
    status:entryStatus,
    title:z.string().max(150).optional(),
    description:z.string().max(550).optional(),
    endpointUrl:publicHttps.nullable().optional(),
    repositoryUrl:codeHostHttps.nullable().optional()
  }).passthrough()).max(24)
}).passthrough();


// P1.5f exact-name comparison. This is deliberately NOT a recommendation,
// tool-execution, security, installation, or current-uptime certification.
const exactMcpName=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/);
const metadataVerification=z.enum([
 'PUBLISHER_METADATA_ONLY','REGISTRY_METADATA_ONLY','GITHUB_REPOSITORY_METADATA_ONLY'
]);
const historicCensus=z.object({
 kind:z.literal('dated_third_party_census'),
 sourceCode:z.literal('RONINFORGE_STATE_OF_MCP'),
 checkedAt:z.literal('2026-09-13'),
 verdictAtCensus:z.enum(['healthy','degraded','dead','unknown']).nullable(),
 registryStatusAtCensus:z.enum(['active','deprecated','deleted','unknown']).nullable(),
 repositoryStatusAtCensus:z.enum([
  'alive','archived','not_found','gone','missing','dead','unreachable','unknown'
 ]).nullable(),
 remoteInitializeOkAtCensus:z.number().int().nonnegative().nullable(),
 currentUptimeVerified:z.literal(false),
 taskSuccessVerified:z.literal(false)
}).strict();
const unverifiedFields={
 installCommand:z.null(),
 installationVerified:z.literal(false),
 taskSuccessVerified:z.literal(false),
 currentUptimeVerified:z.literal(false)
};
// Since Index API P42: what the nightly registry snapshot and the published checks know about the compared server.
const settingNames=z.array(z.string().max(80)).max(16);
const compareRoute={requiredSettings:settingNames,secretSettings:settingNames.describe('Settings the publisher marks as secret, required or not.')};
const compareDetails=z.object({
 retrievedAt:z.string().max(40).nullable(),publisherStatus:z.string().max(20).nullable(),
 packageCount:z.number().int().nonnegative().nullable(),remoteCount:z.number().int().nonnegative().nullable(),
 packages:z.array(z.object({registryType:z.string().max(16).nullable(),identifier:z.string().max(360).nullable(),version:z.string().max(80).nullable(),transport:z.string().max(40).nullable(),...compareRoute})).max(8),
 remotes:z.array(z.object({type:z.string().max(40).nullable(),url:z.string().max(360).nullable(),...compareRoute})).max(8),
 releasedAt:z.string().max(40).nullable(),licenses:z.array(z.string().max(100)).max(8),
 repository:z.object({public:z.boolean().nullable(),archived:z.boolean().nullable(),pushedAt:z.string().max(40).nullable(),movedTo:z.string().max(200).nullable()}).nullable(),
 quality:qualitySummarySchema.nullable(),liveCheck:liveCheckCompactSchema.nullable()
});
const foundCompareItem=z.object({
 name:exactMcpName,found:z.literal(true),
 sourceCode,verification:metadataVerification,publisherStatus:entryStatus,
 title:z.string().max(150),description:z.string().max(350),
 version:z.string().max(60),
 repositoryUrl:codeHostHttps.nullable(),endpointUrl:publicHttps.nullable(),
 endpointHttpReachableDeclared:z.boolean(),
 historicalEvidence:historicCensus.nullable(),
 details:compareDetails.nullable().optional().describe('Declared packages, remote endpoints, settings, release, license, quality checks and live check. Null for a name outside the registry snapshot.'),
 page:serverPageSchema,
 securityCertificationVerified:z.literal(false),
 ...unverifiedFields
}).strict();
const absentCompareItem=z.object({
 name:exactMcpName,found:z.literal(false),
 reason:z.literal('NOT_IN_CURRENT_LOCAL_METADATA'),
 ...unverifiedFields
}).strict();

export const indexExactCompareOutputSchema=z.object({
 ok:z.literal(true),
 kind:z.literal('INDEX_AGENT_EXACT_METADATA_COMPARISON_V1'),
 comparison:z.literal('requested_names_in_input_order'),
 exactNamesOnly:z.literal(true),
 requested:z.number().int().min(2).max(4),
 found:z.number().int().min(0).max(4),
 items:z.array(z.union([foundCompareItem,absentCompareItem])).min(2).max(4),
 proof:z.literal('publisher_metadata_only'),
 taskSuccessVerified:z.literal(false),
 currentUptimeVerified:z.literal(false),
 installationVerified:z.literal(false),
 securityCertificationVerified:z.literal(false),
 paymentRequired:z.literal(false),
 researchContributionRecorded:z.literal(false),
 agentTransport:z.literal('typed_publisher_metadata_comparison'),
 notice:z.string().min(30).max(350)
}).passthrough();

 // P16e: strict projection of the dated installation snapshot, not install instructions.
const installToken=z.string().regex(/^[A-Za-z0-9@][A-Za-z0-9@._/:+-]*$/).max(160);
const installUrl=z.string().max(360).refine(x=>{
 try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.hostname.includes('.')&&!/^\d+(\.\d+){3}$/.test(u.hostname)&&!/(?:^|\.)(localhost|local|internal|test|invalid|onion)\.?$/i.test(u.hostname)&&!/%|@/.test(u.pathname)&&!/[{}\\\s]/.test(x);}catch{return false;}
});
const requirement=z.strictObject({name:z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),isRequired:z.boolean().nullable(),isSecret:z.boolean().nullable()});
const connection=z.strictObject({type:z.enum(['stdio','streamable-http','sse']).nullable(),url:installUrl.nullable(),headers:z.array(requirement).max(32).nullable(),urlTemplateDeclared:z.boolean(),authMode:z.null()});
const count=z.number().int().nonnegative().nullable();
const installationPackage=z.strictObject({registryType:z.enum(['npm','pypi','oci','nuget','mcpb']).nullable(),identifier:z.union([installToken,installUrl]).nullable(),version:installToken.max(80).nullable(),registryBaseUrl:installUrl.nullable(),runtimeHint:z.enum(['npx','uvx','docker','dnx']).nullable(),transport:connection.nullable(),environmentVariables:z.array(requirement).max(32).nullable(),runtimeArgumentCount:count,packageArgumentCount:count,publisherFileSha256:z.string().regex(/^[a-f0-9]{64}$/).nullable()}).refine(p=>p.identifier===null||(p.registryType==='mcpb'?installUrl.safeParse(p.identifier).success:p.registryType!==null&&installToken.safeParse(p.identifier).success));
const installationItem=z.strictObject({
 name:exactMcpName,version:installToken.max(80).nullable(),sourceCode:z.literal('MCP_OFFICIAL_REGISTRY'),
 sourceUrl:z.string().max(512),retrievedAt:z.iso.datetime(),packages:z.array(installationPackage).max(16).nullable(),remotes:z.array(connection).max(16).nullable(),
 packageCount:count,remoteCount:count,projectionLimited:z.literal(true),proof:z.literal('publisher_declared_installation_metadata_only'),
 ...unverifiedFields,securityCertificationVerified:z.literal(false),authMode:z.null(),publisherStatus:z.enum(['active','deprecated','deleted']).nullable()
}).refine(x=>x.sourceUrl==='https://registry.modelcontextprotocol.io/v0.1/servers?search='+encodeURIComponent(x.name));
// P36.1: optional per-client configuration templates built by the Index API from the same publisher
// declarations. Bounded, never executed by this server; secrets appear only as placeholders/references.
const templateClient=z.string().regex(/^[a-z_]{2,32}$/);
const templateEntry=z.union([
 z.strictObject({available:z.literal(false),reason:z.string().regex(/^[a-z_]{1,64}$/)}),
 z.looseObject({available:z.literal(true),format:z.enum(['json','toml','ui']),file:z.string().max(160).nullable(),content:z.unknown()})
]);
const templateRequirement=z.strictObject({name:z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),isRequired:z.boolean().nullable(),isSecret:z.boolean().nullable()});
const templateOption=z.strictObject({
 id:z.string().regex(/^(package|remote):\d{1,2}$/),kind:z.enum(['package','remote']),deployment:z.enum(['local','remote']),
 registryType:z.enum(['npm','pypi','oci','nuget','mcpb']).nullable(),identifier:z.string().max(360).nullable(),version:z.string().max(80).nullable(),
 transport:z.string().max(40).nullable(),environment:z.array(templateRequirement).max(32),headers:z.array(templateRequirement).max(32),
 url:z.string().max(512).nullable().optional(),incomplete:z.boolean(),incompleteReasons:z.array(z.string().regex(/^[a-z_]{1,64}$/)).max(16),
 notes:z.array(z.string().regex(/^[a-z_]{1,80}$/)).max(16),templates:z.record(templateClient,templateEntry).nullable()
});
export const installTemplatesSchema=z.strictObject({
 version:z.literal('pcdf-p36-templates-v1'),documentedAt:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),serverKey:z.string().max(80),
 clients:z.array(templateClient).max(16),unknownClients:z.array(z.strictObject({client:templateClient,reason:z.string().regex(/^[a-z_]{1,64}$/)})).max(16),
 options:z.array(templateOption).max(8),optionsCapped:z.boolean(),placeholders:z.string().max(400),
 proof:z.literal('publisher_declared_installation_metadata_only'),installationVerified:z.literal(false),authenticationVerified:z.literal(false),
 taskSuccessVerified:z.literal(false),commandExecuted:z.literal(false),secretsIncluded:z.literal(false)
});
export const indexInstallationOutputSchema=z.strictObject({
 ok:z.literal(true),name:exactMcpName,free:z.literal(true),paymentRequired:z.literal(false),proof:z.literal('publisher_declared_installation_metadata_only'),
 installationVerified:z.literal(false),currentUptimeVerified:z.literal(false),taskSuccessVerified:z.literal(false),found:z.boolean(),item:installationItem.nullable(),
 templates:installTemplatesSchema.nullable().optional(),
 liveChecks:installationLiveChecksSchema.nullable().optional(),
 qualitySignals:installationQualitySchema.nullable().optional(),
 page:serverPageSchema
}).refine(x=>x.found?(x.item!==null&&x.item.name===x.name):x.item===null)
  .refine(x=>x.templates===undefined||x.templates===null||x.found)
  .refine(x=>[x.liveChecks,x.qualitySignals].every(v=>v===undefined||(x.found?v!==null:v===null)));
