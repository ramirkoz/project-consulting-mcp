// Index quality signals (Index API P40, repositories since P41): published checks over dated public facts about the declared
// packages, the declared GitHub repository, the registry listing and the remote endpoint. `warnings` and `notes` name checks
// that did NOT pass; a check without data is left out. Never a safety, uptime or task-success guarantee.
// The Index may add checks and facts under the same contract: check ids are bounded by a pattern, unknown fields are dropped.
import * as z from 'zod/v4';

export const QUALITY_VERSION='pcdf-p40-quality-signals-v1';
export const QUALITY_METHOD='https://pc.zp.ua/index/quality-signals/';
const time=z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/);
const checkId=z.string().regex(/^[a-z][a-z0-9_]{2,47}$/);
const checks=z.record(checkId,z.enum(['pass','note','warning']));
const maybe=schema=>schema.nullable().optional();
const meta={version:z.literal(QUALITY_VERSION),method:z.literal(QUALITY_METHOD),proof:z.literal('dated_public_facts_and_published_rules'),
 packageFacts:z.enum(['available','unavailable']),packageFactsGeneratedAt:time.nullable(),
 sources:z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 .,/()-]{1,79}$/)).min(1).max(16),
 safetyVerified:z.literal(false),securityVerified:z.literal(false),uptimeVerified:z.literal(false),taskSuccessVerified:z.literal(false)};

export const qualitySummarySchema=z.object({
 passed:z.number().int().min(0).max(512),
 evaluated:z.number().int().min(0).max(512).describe('Checks with data; checks without data are left out.'),
 warnings:z.array(checkId).max(64).describe('Checks that did NOT pass and point to a concrete problem: not_deprecated here means the version IS deprecated.'),
 notes:z.array(checkId).max(64).describe('Checks that did NOT pass and only weaken the evidence.')
}).refine(q=>q.passed<=q.evaluated&&q.warnings.length+q.notes.length<=q.evaluated-q.passed);
export const searchQualitySchema=z.object(meta);
const packageSignals=z.object({
 registryType:z.string().regex(/^[a-z0-9-]{1,16}$/).nullable(),identifier:z.string().max(360).regex(/^[A-Za-z0-9@][^\s<>{}\\"'`]*$/).nullable(),
 version:z.string().max(80).regex(/^[A-Za-z0-9][A-Za-z0-9@._/:+-]*$/).nullable(),status:z.string().regex(/^[a-z_]{3,32}$/),observedAt:time.nullable(),
 facts:z.object({exists:maybe(z.boolean()),publishedAt:maybe(time),latest:maybe(z.boolean()),deprecated:maybe(z.boolean()),
  licenses:maybe(z.array(z.string().regex(/^[A-Za-z0-9.+\-() ]{1,100}$/)).max(8)),verifiedProvenance:maybe(z.boolean()),
  sourceRepository:maybe(z.string().regex(/^[a-z.]{4,40}\/[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}$/)),
  advisories:maybe(z.array(z.string().regex(/^[A-Z][A-Z0-9]{1,15}-[A-Za-z0-9-]{1,48}$/)).max(32)),fileHashDeclared:maybe(z.boolean())}).nullable(),
 checks
});
const githubUrl=z.string().max(200).regex(/^https:\/\/github\.com\/[A-Za-z0-9][A-Za-z0-9_-]{0,63}\/[A-Za-z0-9._-]{1,100}$/);
const repositorySignals=z.object({
 status:z.string().regex(/^[a-z_]{3,32}$/).describe('observed, not_observed (declared, no data yet), not_covered (not on GitHub) or not_declared.'),
 url:githubUrl.nullable(),observedAt:time.nullable(),
 facts:z.object({public:maybe(z.boolean()),archived:maybe(z.boolean()),pushedAt:maybe(time).describe('Last push to any branch, automated pushes included.'),
  license:maybe(z.string().regex(/^[A-Za-z0-9.+\-() ]{1,100}$/)),movedTo:maybe(githubUrl).describe('Current address when the repository was renamed or transferred.')}).nullable(),
 checks
});
export const installationQualitySchema=z.object({...meta,summary:qualitySummarySchema,packages:z.array(packageSignals).max(16),
 listing:z.object({observedAt:time.nullable(),
  facts:z.object({publisherStatus:maybe(z.enum(['active','deprecated','deleted'])),declaredRequiredSecrets:maybe(z.number().int().min(0).max(1024))}),checks}),
 remote:z.object({observedAt:time,facts:z.object({outcome:maybe(z.string().regex(/^[a-z_]{3,40}$/)),toolCount:maybe(z.number().int().min(0).max(100000))}),checks}).nullable(),
 repository:repositorySignals.nullable().optional().describe('The source repository the publisher declared, as GitHub showed it. Absent or null when the Index has no data about it.')
});
const capability=z.object({version:z.literal(QUALITY_VERSION),requestFlag:z.literal('qualitySignals')});
export const offersQualitySignals=advertised=>capability.safeParse(advertised).success;

// What a check that did not pass means. The bare id would read as its opposite ("not_deprecated"), so text never shows it alone.
const FAILED=Object.freeze({
 version_published:'the declared package version was not found in its registry',not_deprecated:'the declared package version is marked deprecated',
 no_known_advisories:'a public security advisory names the declared package version',listing_active:'the registry listing is deprecated or deleted',
 latest_version:'the listing does not name the latest package version',recent_release:'the declared version is more than 180 days old',
 license_identified:'no license with an SPDX identifier',verified_provenance:'no verified build provenance',
 publisher_matches_source:'built from a repository of another GitHub owner',file_hash_declared:'no SHA-256 declared for the bundle file',
 remote_reachable:'the remote endpoint did not answer in its latest live check',repository_public:'the declared GitHub repository is not public',
 repository_not_archived:'the declared GitHub repository is archived',repository_recent_push:'no push to the declared repository for more than 180 days',
 publisher_matches_repository:'the declared repository belongs to another GitHub owner'});
const meaning=id=>Object.hasOwn(FAILED,id)?FAILED[id]:'check "'+id+'" did not pass';
const CAVEAT=' Published checks of dated public facts, not a safety, uptime or task-success guarantee.';
export function qualitySummaryText(s){
 return s.passed+' of '+s.evaluated+' checks passed'+(s.warnings.length?'; warnings: '+s.warnings.map(meaning).join(', '):'')+
  (s.notes.length?'; notes: '+s.notes.map(meaning).join(', '):'');
}
const listingOnly=q=>q.remote===null&&q.repository?.status!=='observed'&&!q.packages.some(p=>p.status==='observed');
export function installationQualityText(q){
 return 'Quality signals: '+qualitySummaryText(q.summary)+'.'+(q.packageFacts==='unavailable'?' Package facts are unavailable right now.':
  listingOnly(q)?' Only the registry listing was checked: no facts about a package, a repository or a remote endpoint yet.':'')+CAVEAT+' Rules: '+q.method;
}
// One search result: warnings are named, notes only weaken the evidence and stay in the structured result.
export function resultQualityText(s){
 if(s.evaluated<=1&&!s.warnings.length)return 'only the registry listing was checked';
 return s.passed+' of '+s.evaluated+' checks passed'+(s.warnings.length?', warnings: '+s.warnings.map(meaning).join(', '):'');
}
// One line per observed package for documents: license, release date, source repository and advisories.
export function packageFactLines(q){
 return q.packages.filter(p=>p.status==='observed'&&p.facts?.exists===true).slice(0,4).map(p=>{
  const f=p.facts,licenses=(f.licenses??[]).filter(l=>l!=='non-standard');
  return [p.registryType,p.identifier,p.version].filter(Boolean).join(' ')+': '+[licenses.length?'license '+licenses.join(', '):'no SPDX license identified',
   f.publishedAt?'released '+f.publishedAt.slice(0,10):null,f.sourceRepository?'verified build from '+f.sourceRepository:null,
   f.advisories?.length?'advisories '+f.advisories.slice(0,8).join(', '):null].filter(Boolean).join('; ')+(p.observedAt?' (observed '+p.observedAt.slice(0,10)+')':'');
 });
}
// One line about the declared repository; null without an observation.
export function repositoryFactLine(q){
 const r=q.repository,f=r?.status==='observed'?r.facts:null;
 if(!f||!r.url)return null;
 return r.url.slice(8)+': '+(f.public===false?'not public or not found':[f.archived?'archived':null,f.pushedAt?'last push '+f.pushedAt.slice(0,10):null,
  f.license?'license '+f.license:null,f.movedTo?'now at '+f.movedTo.slice(8):null].filter(Boolean).join('; ')||'public')+(r.observedAt?' (observed '+r.observedAt.slice(0,10)+')':'');
}
export function searchQualityText(p){
 if(!p.qualitySignals)return '';
 const seen=p.items.filter(i=>i.quality),warned=seen.filter(i=>i.quality.warnings.length);
 return ' Quality signals: '+(!seen.length?'none for these results yet':warned.length?warned.length+' of '+p.items.length+' results carry warnings':
   'no warnings on the '+seen.length+' of '+p.items.length+' results that have signals')+'.'+
  (p.qualitySignals.packageFacts==='unavailable'?' Package facts are unavailable right now.':'');
}
