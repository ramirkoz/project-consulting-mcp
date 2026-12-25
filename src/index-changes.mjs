// 0.1.8: recent Official MCP Registry changes observed by MCP Index, read from the public static change feed
// (https://pc.zp.ua/index/changes/). Registry listings only: no execution, usage, safety, uptime or task-success proof.
// Fixed origin, GET only, no redirects, bounded responses; every field is validated before it is returned.
import * as z from 'zod/v4';
import {USER_AGENT} from './version.mjs';
const ORIGIN = 'https://pc.zp.ua';
const TIMEOUT_MS = 15000;
const MAX_BYTES = 8_000_000;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._\/-]{0,199}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const REGISTRIES = ['npm', 'pypi', 'oci', 'nuget', 'mcpb'];
export const REMOTES = ['streamable-http', 'sse'];
export const catalogChangesInputSchema = z.strictObject({
  days: z.number().int().min(1).max(7).default(1).describe('How many of the latest daily logs to read.'),
  date: z.string().regex(DATE).optional().describe('One day, YYYY-MM-DD, instead of days.'),
  registry: z.enum(REGISTRIES).optional().describe('Only servers that declare a package in this registry.'),
  remote: z.enum(REMOTES).optional().describe('Only servers that declare a remote endpoint with this transport.'),
  requiredSecret: z.boolean().optional().describe('false: only servers that declare no required secret; true: only those that do.'),
  includeDisappeared: z.boolean().default(false).describe('Also list servers that are gone from the registry.'),
  limit: z.number().int().min(1).max(100).default(25).describe('Maximum number of servers in each list.')
});
const day = z.string().regex(DATE);
export const catalogChangesOutputSchema = z.object({
  ok: z.literal(true),
  proof: z.literal('registry_listing_only'),
  taskSuccessVerified: z.literal(false),
  source: z.string().max(200),
  days: z.array(z.object({date: day, catalogRows: z.number().int().nonnegative().nullable(),
    added: z.number().int().nonnegative(), disappeared: z.number().int().nonnegative(), matchingAdded: z.number().int().nonnegative()})).max(7),
  added: z.array(z.object({date: day, name: z.string().regex(NAME), version: z.string().max(40).nullable(),
    registries: z.array(z.string().max(16)).max(8), remotes: z.array(z.string().max(20)).max(8), requiredSecret: z.boolean()})).max(100),
  disappeared: z.array(z.object({date: day, name: z.string().regex(NAME), lastVersion: z.string().max(40).nullable()})).max(100),
  truncated: z.boolean(),
  caveats: z.array(z.string().max(200)).max(4)
});
function error(code, message) {
  return {isError: true, structuredContent: {error: code, message}, content: [{type: 'text', text: code + ': ' + message}]};
}
async function getJson(path, fetchImpl) {
  const response = await fetchImpl(ORIGIN + path, {method: 'GET', redirect: 'error',
    headers: {Accept: 'application/json', 'User-Agent': USER_AGENT}, signal: AbortSignal.timeout(TIMEOUT_MS)});
  if (!response.ok) throw new Error('HTTP_' + response.status);
  const text = await response.text();
  if (text.length > MAX_BYTES) throw new Error('TOO_LARGE');
  return JSON.parse(text);
}
const strings = (v, max, n) => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string').slice(0, n).map(x => x.slice(0, max));
const count = (v, fallback) => (Number.isSafeInteger(v) && v >= 0 ? v : fallback);
function changesText(d) {
  const added = s => s.date + ' ' + s.name + (s.version ? ' ' + s.version : '') + ' (' + [s.registries.join(', ') || null,
    s.remotes.length ? 'remote ' + s.remotes.join(', ') : null, s.requiredSecret ? 'declares a required secret' : 'no required secret declared'].filter(Boolean).join('; ') + ')';
  return ['Official MCP Registry changes observed by MCP Index.',
    ...d.days.map(x => x.date + ': ' + x.added + ' added, ' + x.disappeared + ' disappeared, ' + x.matchingAdded + ' added match the filters' + (x.catalogRows === null ? '' : '; ' + x.catalogRows + ' servers in the catalog') + '.'),
    d.added.length ? 'Added:\n' + d.added.map(s => '- ' + added(s)).join('\n') : 'No added server matches the filters.',
    d.disappeared.length ? 'Disappeared:\n' + d.disappeared.map(s => '- ' + s.date + ' ' + s.name + (s.lastVersion ? ' ' + s.lastVersion : '')).join('\n') : null,
    d.truncated ? 'More servers match than are listed: raise limit or narrow the filters.' : null, ...d.caveats].filter(Boolean).join('\n');
}
export async function catalogChanges(args = {}, {fetchImpl = fetch} = {}) {
  const parsed = catalogChangesInputSchema.safeParse(args ?? {});
  if (!parsed.success)
    return error('INVALID_ARGUMENTS', 'Use days 1–7 or one date (YYYY-MM-DD), optional registry, remote, requiredSecret, includeDisappeared, limit 1–100.');
  const a = parsed.data;
  let index;
  try { index = await getJson('/index/changes/index.json', fetchImpl); }
  catch { return error('CHANGES_UNAVAILABLE', 'The Index change feed could not be read. Try again later.'); }
  const available = (Array.isArray(index?.days) ? index.days : []).map(d => d?.date).filter(d => typeof d === 'string' && DATE.test(d));
  if (!available.length) return error('CHANGES_UNAVAILABLE', 'The Index change feed lists no days.');
  let dates;
  if (a.date) {
    if (!available.includes(a.date)) return error('DATE_NOT_AVAILABLE', 'Available days: ' + available.slice(0, 14).join(', ') + '.');
    dates = [a.date];
  } else dates = available.slice(0, a.days);
  const days = [], added = [], disappeared = [];
  let truncated = false;
  for (const date of dates) {
    let doc;
    try { doc = await getJson('/index/changes/' + date + '.json', fetchImpl); }
    catch { return error('CHANGES_UNAVAILABLE', 'The change log for ' + date + ' could not be read.'); }
    if (doc?.date !== date || !Array.isArray(doc.added) || !Array.isArray(doc.disappeared))
      return error('CHANGES_INVALID', 'The change log for ' + date + ' has an unexpected shape.');
    const match = doc.added.filter(s => s && typeof s.name === 'string' && NAME.test(s.name) &&
      (!a.registry || strings(s.registries, 16, 8).includes(a.registry)) &&
      (!a.remote || strings(s.remotes, 20, 8).includes(a.remote)) &&
      (a.requiredSecret === undefined || Boolean(s.requiredSecret) === a.requiredSecret));
    days.push({date, catalogRows: Number.isSafeInteger(doc.catalogRows) ? doc.catalogRows : null,
      added: count(doc.counts?.added, doc.added.length), disappeared: count(doc.counts?.disappeared, doc.disappeared.length), matchingAdded: match.length});
    for (const s of match) {
      if (added.length >= a.limit) { truncated = true; break; }
      added.push({date, name: s.name, version: typeof s.version === 'string' ? s.version.slice(0, 40) : null,
        registries: strings(s.registries, 16, 8), remotes: strings(s.remotes, 20, 8), requiredSecret: Boolean(s.requiredSecret)});
    }
    if (a.includeDisappeared) for (const s of doc.disappeared) {
      if (!s || typeof s.name !== 'string' || !NAME.test(s.name)) continue;
      if (disappeared.length >= a.limit) { truncated = true; break; }
      disappeared.push({date, name: s.name, lastVersion: typeof s.lastVersion === 'string' ? s.lastVersion.slice(0, 40) : null});
    }
  }
  const out = catalogChangesOutputSchema.safeParse({ok: true, proof: 'registry_listing_only', taskSuccessVerified: false,
    source: 'Official MCP Registry metadata observed by MCP Index (https://pc.zp.ua/index/changes/)', days, added, disappeared, truncated,
    caveats: ['Registry listings, not usage, installs, safety, uptime or quality.',
      'Added and disappeared mean first observed and no longer observed by the MCP Index reader.']});
  if (!out.success) return error('CHANGES_INVALID', 'The change feed returned data outside the expected contract.');
  return {structuredContent: out.data, content: [{type: 'text', text: changesText(out.data)}]};
}
