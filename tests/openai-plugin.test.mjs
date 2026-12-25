// The package for the plugin directory of ChatGPT and Codex: complete, within the published limits of the directory, and true to the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateRawSync} from 'node:zlib';
import {packageFiles,zip} from '../scripts/build-openai-plugin.mjs';
import {TOOL_DESCRIPTIONS} from '../src/tool-descriptions.mjs';
import {ENDPOINT} from '../remote/guards.mjs';
const files=packageFiles(),manifest=JSON.parse(files.get('plugin.json')),{interface:ui,review,publication}=manifest.extensions['com.openai'];
const line=(s,max)=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=max&&!s.includes('\n');
const luminance=hex=>{const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);return 0.2126*r+0.7152*g+0.0722*b;};
const contrast=(a,b)=>{const [x,y]=[luminance(a),luminance(b)].sort((m,n)=>n-m);return (x+0.05)/(y+0.05);};

test('package: only the manifest, the connection without a sign-in, one skill, pictures and the license',()=>{
 assert.deepEqual([...files.keys()].sort(),['LICENSE','assets/icon-dark.png','assets/icon.png','mcp.json','plugin.json','skills/find-mcp-server/SKILL.md']);
 assert.deepEqual(JSON.parse(files.get('mcp.json')),{$schema:'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
  mcpServers:{'project-consulting-index':{type:'streamable-http',url:ENDPOINT,extensions:{'com.openai':{auth:{type:'none'}}}}}});
 assert.equal(manifest.$schema,'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
 assert.match(manifest.name,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);assert.match(manifest.version,/^\d+\.\d+\.\d+$/);assert.ok(manifest.name.length<=64&&manifest.keywords.length<=25);
 for(const [name,data] of files)if(!name.endsWith('.png'))assert.doesNotMatch(data.toString('utf8'),/\r|BEGIN [A-Z ]*PRIVATE KEY|npm_[A-Za-z0-9]{20}|gh[pousr]_[A-Za-z0-9]{20}|sk-[A-Za-z0-9]{20}/,name);
});
test('listing: every text fits the published limits and says nothing about prices or other products',()=>{
 assert.ok(line(ui.displayName,30)&&line(ui.shortDescription,30)&&line(ui.developerName,80));
 assert.ok(ui.longDescription.length>200&&ui.longDescription.length<=4000);
 assert.ok(ui.capabilities.length<=20&&ui.capabilities.every(c=>line(c,120)));
 assert.ok(ui.defaultPrompt.length<=3&&new Set(ui.defaultPrompt).size===ui.defaultPrompt.length&&ui.defaultPrompt.every(p=>line(p,128)&&!p.includes(' @')));
 for(const k of ['websiteURL','supportURL','privacyPolicyURL','termsOfServiceURL'])assert.ok(/^https:\/\/[^\s?#@]+$/.test(ui[k])&&ui[k].length<=1024,k);
 assert.doesNotMatch([ui.shortDescription,ui.longDescription,...ui.capabilities].join('\n'),/\bfree\b|\bprices?\b|cheap|\bbest\b|unlike |better than/i);
 assert.ok(contrast(ui.brandColor,'#FFFFFF')>=2&&contrast(ui.brandColorDark,'#212121')>=2);
 for(const k of ['logo','logoDark','composerIcon','composerIconDark']){
  const png=files.get(ui[k].replace(/^\.\//,''));assert.ok(ui[k].startsWith('./')&&png,k);
  assert.equal(png.toString('latin1',1,4),'PNG',k);assert.ok(png.readUInt32BE(16)===png.readUInt32BE(20)&&png.readUInt32BE(16)>=48&&png.readUInt32BE(16)<=4096&&png.length<5*1024*1024,k);
 }
});
test('review: five cases that use a real tool, three that must not, a recording and release notes',()=>{
 const {positive,negative}=review.test_cases;
 assert.deepEqual([positive.length,negative.length],[5,3]);
 for(const c of positive){
  assert.ok(line(c.description,4000)&&line(c.prompt,1000)&&line(c.expected_behavior,4000),c.description);
  for(const tool of c.tools_triggered.split(', '))assert.ok(tool in TOOL_DESCRIPTIONS,tool);
 }
 for(const c of negative){assert.deepEqual(Object.keys(c),['description','prompt']);assert.ok(line(c.description,4000)&&line(c.prompt,1000));}
 assert.equal(new Set([...positive,...negative].map(c=>c.prompt)).size,8);
 assert.match(review.demo_recording_url,/^https:\/\/pc\.zp\.ua\//);assert.equal(review.commerce,false);
 assert.deepEqual(publication.countries,[]);assert.ok(publication.release_notes.length>40);
});
test('ZIP: unpacks to the same files and is the same every time',()=>{
 const a=zip(files);assert.deepEqual(a,zip(packageFiles()));
 const end=a.length-22;assert.equal(a.toString('latin1',end,end+4),'PK\x05\x06');
 let p=a.readUInt32LE(end+16);const seen=[];
 for(let i=0;i<a.readUInt16LE(end+10);i++){
  const size=a.readUInt32LE(p+20),length=a.readUInt16LE(p+28),name=a.toString('utf8',p+46,p+46+length),at=a.readUInt32LE(p+42);
  assert.equal(a.toString('utf8',at+30,at+30+length),name);
  assert.deepEqual(inflateRawSync(a.subarray(at+30+length,at+30+length+size)),files.get(name),name);
  seen.push(name);p+=46+length;
 }
 assert.deepEqual(seen,[...files.keys()]);
});
