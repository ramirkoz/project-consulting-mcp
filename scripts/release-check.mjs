// Release gate shared by the publish workflow and local checks: one version everywhere and only the intended files in the package.
// Usage: node scripts/release-check.mjs <version>
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const version=process.argv[2],root=new URL('../',import.meta.url);
const text=p=>readFileSync(new URL(p,root),'utf8'),json=p=>JSON.parse(text(p));
const pkg=json('package.json'),lock=json('package-lock.json'),server=json('server.json');
const problems=[];
const same=(label,value)=>{if(value!==version)problems.push(label+' is '+value);};
same('package.json',pkg.version);same('package-lock.json',lock.version);same('package-lock root',lock.packages[''].version);
same('server.json',server.version);same('server.json package',server.packages?.[0]?.version);
same('remote version',/REMOTE_VERSION="([^"]+)"/.exec(text('remote/guards.mjs'))?.[1]);
same('stdio server',/version:'([^']+)'/.exec(text('src/index.mjs'))?.[1]);
if(server.name!==pkg.mcpName||server.packages?.[0]?.identifier!==pkg.name)problems.push('names differ');
for(const readme of ['README.md','README.uk.md'])if(!text(readme).includes(pkg.name+'@'+version))problems.push(readme+' does not name '+version);
const npm=process.platform==='win32'?['cmd',['/c','npm']]:['npm',[]];
const packed=JSON.parse(execFileSync(npm[0],[...npm[1],'pack','--dry-run','--json','--ignore-scripts'],{cwd:fileURLToPath(root),encoding:'utf8'}))[0];
const extra=packed.files.map(f=>f.path).filter(p=>!/^(?:package\.json|README(?:\.uk)?\.md|server\.json|LICENSE|src\/[a-z0-9-]+\.mjs)$/.test(p));
if(extra.length)problems.push('unexpected files: '+extra.join(', '));
if(problems.length){for(const p of problems)console.error('RELEASE_CHECK '+p);process.exit(1);}
console.log('RELEASE_CHECK=PASS '+pkg.name+'@'+version+' files='+packed.files.length);
