import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {IDENTITY} from '../src/server-identity.mjs';
import {VERSION,USER_AGENT} from '../src/version.mjs';
import {REMOTE_VERSION} from '../remote/guards.mjs';

const root=new URL('../', import.meta.url);
const readJson=relative=>JSON.parse(readFileSync(new URL(relative,root),'utf8'));
const readText=relative=>readFileSync(new URL(relative,root),'utf8');

test('one version everywhere: npm, Registry, both servers and the User-Agent',()=>{
  const pkg=readJson('package.json');
  const lock=readJson('package-lock.json');
  const registry=readJson('server.json');

  assert.equal(pkg.name,'@ramirkoz/project-consulting-mcp');
  assert.equal(pkg.version,VERSION);
  assert.equal(lock.name,pkg.name);
  assert.equal(lock.version,pkg.version);
  assert.equal(lock.packages[''].version,pkg.version);
  assert.equal(lock.packages[''].name,pkg.name);
  assert.equal(registry.name,pkg.mcpName);
  assert.equal(registry.version,pkg.version);
  assert.equal(registry.packages.length,1);
  assert.equal(registry.packages[0].registryType,'npm');
  assert.equal(registry.packages[0].identifier,pkg.name);
  assert.equal(registry.packages[0].version,pkg.version);
  assert.equal(registry.packages[0].transport.type,'stdio');
  assert.deepEqual(registry.remotes,[{type:'streamable-http',url:'https://mcp.pc.zp.ua/mcp'}]);
  // The listing and the server introduce themselves the same way.
  assert.deepEqual([registry.title,registry.websiteUrl,registry.icons],[IDENTITY.title,IDENTITY.websiteUrl,IDENTITY.icons]);
  assert.equal(USER_AGENT,'project-consulting-mcp/'+VERSION);assert.equal(REMOTE_VERSION,VERSION);
  // No other file of the two servers writes a version of its own.
  for(const dir of ['src','remote'])for(const f of readdirSync(new URL(dir+'/',root)).filter(f=>f.endsWith('.mjs')&&f!=='version.mjs'))
    assert.doesNotMatch(readText(dir+'/'+f),/project-consulting-mcp\/\d|(?:version|VERSION)\s*[:=]\s*["']\d+\.\d+\.\d+["']/,dir+'/'+f);
  assert.equal(pkg.dependencies['@modelcontextprotocol/server'],'2.4.0');
  assert.equal(pkg.engines.node,'>=20');
  assert.deepEqual(pkg.files,['src','README.md','README.uk.md','server.json','LICENSE']);
});

test('the Gemini CLI extension: our remote endpoint, nothing to run, the version of the package',()=>{
  const x=readJson('gemini-extension.json');
  assert.deepEqual(Object.keys(x),['name','version','description','mcpServers']);
  assert.match(x.name,/^[a-zA-Z0-9-]+$/);assert.equal(x.version,VERSION);
  assert.ok(x.description.length<=200&&!/best|leading|#1/i.test(x.description));
  // The address of the Registry entry. No command, no headers, no settings: the extension starts no program and asks for no key.
  assert.deepEqual(x.mcpServers,{'project-consulting':{url:readJson('server.json').remotes[0].url,type:'http'}});
  // Folders in the root that Gemini CLI would load with the extension: only our two skills.
  const top=readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name);
  for(const d of ['hooks','commands','agents','policies'])assert.ok(!top.includes(d),d);
  assert.ok(!readdirSync(root).includes('GEMINI.md'));
  assert.deepEqual(readdirSync(new URL('skills/',root),{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name).sort(),['coster-local-billing-audit','index-mcp-discovery']);
});
