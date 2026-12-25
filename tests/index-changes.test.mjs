// 0.1.8 index_catalog_changes: reads the public static change feed; synthetic fixtures, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {USER_AGENT} from '../src/version.mjs';
import {catalogChanges} from '../src/index-changes.mjs';

const index = {days: [{date: '2026-12-23'}, {date: '2026-12-22'}, {date: 'bad'}]};
const day23 = {date: '2026-12-23', catalogRows: 102994, counts: {added: 1283, disappeared: 23, changed: 3775},
  added: [
    {name: 'io.github.a/npm-tool', version: '1.0.0', registries: ['npm'], remotes: [], requiredSecret: true},
    {name: 'com.example/remote', version: '2.0', registries: [], remotes: ['streamable-http'], requiredSecret: false},
    {name: '<script>x</script>', version: '1', registries: ['npm'], remotes: [], requiredSecret: false},
    {name: 'io.github.b/both', version: '3', registries: ['pypi'], remotes: ['streamable-http'], requiredSecret: true}],
  disappeared: [{name: 'io.github.gone/x', lastVersion: '0.9'}, {name: 'bad name', lastVersion: '1'}]};
const day22 = {date: '2026-12-22', catalogRows: 101734, counts: {added: 1392, disappeared: 11, changed: 1649},
  added: [{name: 'io.github.c/older', version: null, registries: ['oci'], remotes: [], requiredSecret: false}], disappeared: []};
function stub(map) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({url, options});
    if (!(url in map)) return {ok: false, status: 404, text: async () => 'not found'};
    return {ok: true, status: 200, text: async () => JSON.stringify(map[url])};
  };
  return {fetchImpl, calls};
}
const BASE = 'https://pc.zp.ua/index/changes/';
const all = () => stub({[BASE + 'index.json']: index, [BASE + '2026-12-23.json']: day23, [BASE + '2026-12-22.json']: day22});

test('0.1.8 catalog changes: latest day by default, invalid names dropped, fixed origin and GET only', async () => {
  const {fetchImpl, calls} = all();
  const r = await catalogChanges({}, {fetchImpl});
  assert.notEqual(r.isError, true);
  const s = r.structuredContent;
  assert.equal(s.proof, 'registry_listing_only');
  assert.equal(s.taskSuccessVerified, false);
  assert.deepEqual(s.days, [{date: '2026-12-23', catalogRows: 102994, added: 1283, disappeared: 23, matchingAdded: 3}]);
  assert.deepEqual(s.added.map(a => a.name), ['io.github.a/npm-tool', 'com.example/remote', 'io.github.b/both']);
  assert.deepEqual(s.disappeared, []);
  assert.deepEqual(calls.map(c => c.url), [BASE + 'index.json', BASE + '2026-12-23.json']);
  for (const c of calls) {
    assert.equal(c.options.method, 'GET');
    assert.equal(c.options.redirect, 'error');
    assert.equal(c.options.headers['User-Agent'], USER_AGENT);
  }
});

test('0.1.8 catalog changes: filters by registry, remote and required secret; disappeared on request', async () => {
  const {fetchImpl} = all();
  let r = await catalogChanges({registry: 'npm'}, {fetchImpl});
  assert.deepEqual(r.structuredContent.added.map(a => a.name), ['io.github.a/npm-tool']);
  r = await catalogChanges({remote: 'streamable-http', requiredSecret: false}, {fetchImpl});
  assert.deepEqual(r.structuredContent.added.map(a => a.name), ['com.example/remote']);
  r = await catalogChanges({days: 2, includeDisappeared: true}, {fetchImpl});
  assert.deepEqual(r.structuredContent.days.map(d => d.date), ['2026-12-23', '2026-12-22']);
  assert.deepEqual(r.structuredContent.disappeared, [{date: '2026-12-23', name: 'io.github.gone/x', lastVersion: '0.9'}]);
  assert.equal(r.structuredContent.added.at(-1).name, 'io.github.c/older');
  r = await catalogChanges({days: 2, limit: 2}, {fetchImpl});
  assert.equal(r.structuredContent.added.length, 2);
  assert.equal(r.structuredContent.truncated, true);
  r = await catalogChanges({date: '2026-12-22'}, {fetchImpl});
  assert.deepEqual(r.structuredContent.added.map(a => a.name), ['io.github.c/older']);
});

test('0.1.8 catalog changes: bad input is refused before any request; errors fail closed', async () => {
  const {fetchImpl, calls} = all();
  for (const bad of [{days: 8}, {date: '23.12.2026'}, {registry: 'cargo'}, {limit: 0}, {path: '/etc'}]) {
    const r = await catalogChanges(bad, {fetchImpl});
    assert.equal(r.isError, true);
    assert.equal(r.structuredContent.error, 'INVALID_ARGUMENTS');
  }
  assert.equal(calls.length, 0);
  let r = await catalogChanges({date: '2026-11-01'}, {fetchImpl});
  assert.equal(r.structuredContent.error, 'DATE_NOT_AVAILABLE');
  r = await catalogChanges({}, {fetchImpl: async () => { throw new Error('offline'); }});
  assert.equal(r.structuredContent.error, 'CHANGES_UNAVAILABLE');
  const wrong = stub({[BASE + 'index.json']: index, [BASE + '2026-12-23.json']: {...day23, date: '2026-12-01'}});
  r = await catalogChanges({}, {fetchImpl: wrong.fetchImpl});
  assert.equal(r.structuredContent.error, 'CHANGES_INVALID');
});
