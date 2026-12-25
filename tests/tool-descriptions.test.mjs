// One source of truth for tool descriptions; each says what the tool is for, keeps its caveat and gives no orders (0.1.16).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as z from 'zod/v4';
import {TOOL_DESCRIPTIONS,TOOL_TITLES} from '../src/tool-descriptions.mjs';
import {registerIndexTools} from '../src/tools.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const TOOLS=['index_full_text_search','index_search_mcp_servers','index_shortlist_mcp_servers','index_compare_mcp_servers','index_installation_metadata',
 'index_capabilities','index_catalog_changes','index_similar_servers','coster_export_guide','project_consulting_discover'];
const registered=(options={})=>{const out=new Map();registerIndexTools({registerTool:(name,config,run)=>out.set(name,{...config,run})},options);return out;};
test('one declaration of the ten tools serves both servers',()=>{
 for(const list of [TOOL_DESCRIPTIONS,TOOL_TITLES])assert.deepEqual(Object.keys(list).sort(),[...TOOLS].sort());
 assert.match(read('src/index.mjs'),/registerIndexTools\(/);assert.match(read('remote/server.mjs'),/registerIndexTools\(server,\{fetchImpl,/);
 for(const file of ['src/index.mjs','remote/server.mjs'])assert.doesNotMatch(read(file),/registerTool\(|index_full_text_search'/,file);
 const tools=registered();
 assert.deepEqual([...tools.keys()],TOOLS);
 for(const [name,t] of tools){
  assert.deepEqual([t.title,t.description,t.annotations.title],[TOOL_TITLES[name],TOOL_DESCRIPTIONS[name],TOOL_TITLES[name]]);
  assert.deepEqual([t.annotations.readOnlyHint,t.annotations.destructiveHint,t.annotations.idempotentHint],[true,false,true]);
  assert.equal(t.annotations.openWorldHint,!['coster_export_guide','project_consulting_discover'].includes(name));
 }
});
test('every input field explains itself',()=>{
 const walk=(schema,path)=>{for(const [k,p] of Object.entries(schema.properties??{})){assert.ok(p.description||p.type==='object'||p.properties,path+'.'+k);walk(p,path+'.'+k);}};
 for(const [name,t] of registered())walk(z.toJSONSchema(t.inputSchema,{io:'input'}),name);
});
test('descriptions stay factual, without advertising words',()=>{
 for(const [name,text] of Object.entries(TOOL_DESCRIPTIONS))assert.doesNotMatch(text,/\b(?:free|best|leading|powerful|our products|always|prefer|must)\b/i,name);
});
test('no description gives orders to the model or names another tool',()=>{
 const remote=[...read('remote/server.mjs').matchAll(/registerReadOnlyTool\(server,'(\w+)',[\s\S]*?description:'([^']+)'/g)].map(m=>[m[1],m[2]]);
 assert.deepEqual(remote.map(x=>x[0]),['search','fetch']);
 for(const [name,text] of [...Object.entries(TOOL_DESCRIPTIONS),...remote]){
  assert.doesNotMatch(text,/\b(?:you|your|start here|use|call|run this|never|ignore|instead of calling|do not|don.t)\b/i,name);
  for(const other of [...TOOLS,'fetch'])if(other!==name)assert.doesNotMatch(text,new RegExp('\\b'+other+'\\b'),name+' names '+other);
 }
});
test('descriptions say what each search tool is for and how it differs; caveats stay',()=>{
 const d=TOOL_DESCRIPTIONS;
 assert.match(d.index_full_text_search,/^Finds MCP servers for a task or by name/);
 assert.match(d.index_search_mcp_servers,/^Plain keyword search with short answers: the same nightly catalog and order as the full-text search/);
 assert.match(d.index_shortlist_mcp_servers,/not for first discovery/);
 assert.match(d.index_compare_mcp_servers,/^Puts 2–4 MCP servers, given by their exact names, side by side/);
 assert.match(d.index_similar_servers,/^Alternatives to one MCP server, given by its exact name/);
 assert.match(d.index_installation_metadata,/^How to install or connect one MCP server, given by its exact name/);
 assert.match(d.index_catalog_changes,/not a task search/);
 assert.match(d.coster_export_guide,/unrelated to MCP server search/);
 assert.match(d.project_consulting_discover,/not an MCP server search/);
 for(const t of TOOLS)assert.ok(d[t].length<=900,t);
 for(const t of ['index_full_text_search','index_search_mcp_servers','index_shortlist_mcp_servers','index_compare_mcp_servers','index_installation_metadata','index_similar_servers','index_catalog_changes'])
  assert.match(d[t],/(not proof|NOT proof|no proof|No verified|no MCP execution|no installation|No installation|no usage)/i,t);
 for(const t of ['index_installation_metadata','index_full_text_search'])assert.match(d[t],/liveChecks: false or qualitySignals: false omits them/,t);
});
