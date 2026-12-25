// The plugin in plugins/project-consulting-index, for Claude and in the open Agent Plugins format: one remote connector and one skill that names only real tools and clients.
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
test('plugin: the manifest and the connector in the Agent Plugins format say the same',()=>{
 const claude=json('.claude-plugin/plugin.json'),{$schema,...open}=json('plugin.json'),mcp=json('mcp.json');
 // The format has no fields for the picture, the documentation and the support page; every other top-level field is closed.
 for(const [k,v] of Object.entries(open))assert.deepEqual(v,claude[k],k);
 assert.deepEqual(Object.keys(claude).filter(k=>!(k in open)).sort(),['$schema','documentationUrl','icon','supportUrl']);
 assert.equal($schema,'https://agent-plugins.org/schemas/1.1.0/plugin.schema.json');
 assert.deepEqual(mcp,{$schema:'https://agent-plugins.org/schemas/1.1.0/mcp.schema.json',mcpServers:{'project-consulting-index':{type:'streamable-http',url:ENDPOINT}}});
});
test('plugin: text and one picture only, nothing that runs on the computer',()=>{
 assert.deepEqual(files(),['.claude-plugin/icon.png','.claude-plugin/plugin.json','.mcp.json','LICENSE','README.md','mcp.json','plugin.json','skills/find-mcp-server/SKILL.md']);
 for(const f of files())assert.ok(statSync(new URL(f,dir)).size<256*1024,f);
 // The Claude directory takes the picture from this place.
 assert.equal(json('.claude-plugin/plugin.json').icon,'./.claude-plugin/icon.png');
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
