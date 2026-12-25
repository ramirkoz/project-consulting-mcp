// The Claude plugin in plugins/project-consulting-index: one remote connector and one skill that names only real tools and clients.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {TOOL_DESCRIPTIONS} from '../src/tool-descriptions.mjs';
import {TEMPLATE_CLIENTS} from '../src/installation-text.mjs';
import {ENDPOINT} from '../remote/guards.mjs';
const root=new URL('../',import.meta.url),dir=new URL('plugins/project-consulting-index/',root);
const text=p=>readFileSync(new URL(p,dir),'utf8'),json=p=>JSON.parse(text(p));
const files=(d='')=>readdirSync(new URL(d,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(d+e.name+'/'):[d+e.name]).sort();

test('plugin: manifest, marketplace entry and connector agree',()=>{
 const manifest=json('.claude-plugin/plugin.json'),market=JSON.parse(readFileSync(new URL('.claude-plugin/marketplace.json',root),'utf8'));
 const entry=market.plugins.find(p=>p.name===manifest.name);
 assert.deepEqual([entry.version,entry.description,entry.source],[manifest.version,manifest.description,'./plugins/project-consulting-index']);
 for(const k of ['homepage','documentationUrl','supportUrl','privacyPolicyUrl'])assert.match(manifest[k],/^https:\/\//,k);
 assert.deepEqual(json('.mcp.json'),{mcpServers:{'project-consulting-index':{type:'http',url:ENDPOINT}}});
});
test('plugin: text and one picture only, nothing that runs on the computer',()=>{
 assert.deepEqual(files(),['.claude-plugin/plugin.json','.mcp.json','LICENSE','README.md','logo.png','skills/find-mcp-server/SKILL.md']);
 for(const f of files())assert.ok(statSync(new URL(f,dir)).size<256*1024,f);
});
test('plugin: the skill and the README name only tools and clients that exist',()=>{
 for(const f of ['skills/find-mcp-server/SKILL.md','README.md']){
  const s=text(f);
  for(const name of s.match(/\b(?:index|coster|project_consulting)_[a-z_]+\b/g)??[])assert.ok(name in TOOL_DESCRIPTIONS,f+' '+name);
 }
 const skill=text('skills/find-mcp-server/SKILL.md');
 for(const client of /for example ((?:`[a-z_]+`(?:, )?)+) \|/.exec(skill)[1].match(/[a-z_]+/g))assert.ok(TEMPLATE_CLIENTS.includes(client),client);
 const head=/^---\nname: find-mcp-server\ndescription: (.+)\nlicense: MIT\n---\n/.exec(skill.replace(/\r\n/g,'\n'));
 assert.ok(head&&head[1].length<=1024,'front matter');
});
