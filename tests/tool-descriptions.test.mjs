// 0.1.11: one source of truth for tool descriptions; each says when to use the tool and keeps its caveat.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TOOL_DESCRIPTIONS} from '../src/tool-descriptions.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const TOOLS=['index_full_text_search','index_search_mcp_servers','index_shortlist_mcp_servers','index_compare_mcp_servers','index_installation_metadata',
 'index_capabilities','index_catalog_changes','index_similar_servers','coster_export_guide','project_consulting_discover'];
test('both servers take every tool description from the shared module',()=>{
 assert.deepEqual(Object.keys(TOOL_DESCRIPTIONS).sort(),[...TOOLS].sort());
 for(const file of ['src/index.mjs','remote/server.mjs']){
  const s=read(file);
  for(const t of TOOLS)assert.ok(s.includes('TOOL_DESCRIPTIONS.'+t),file+' '+t);
  assert.doesNotMatch(s,/description:'Free agent-only full-text|description:'Search dated MCP server metadata/);
 }
});
test('descriptions say when to use each search tool and point to the right neighbour; caveats stay',()=>{
 const d=TOOL_DESCRIPTIONS;
 assert.match(d.index_full_text_search,/^Start here to find MCP servers/);
 assert.match(d.index_search_mcp_servers,/prefer index_full_text_search/);
 assert.match(d.index_shortlist_mcp_servers,/not for first discovery/);
 assert.match(d.index_compare_mcp_servers,/^Use when you already have 2–4 exact/);
 assert.match(d.index_similar_servers,/^Use when you have one exact MCP server name and want alternatives/);
 assert.match(d.index_installation_metadata,/^Use when you have one exact MCP server name and need how to install/);
 assert.match(d.index_catalog_changes,/not for task search/);
 assert.match(d.coster_export_guide,/unrelated to MCP server search/);
 assert.match(d.project_consulting_discover,/not an MCP server search/);
 for(const t of TOOLS)assert.ok(d[t].length<=900,t);
 for(const t of ['index_full_text_search','index_search_mcp_servers','index_shortlist_mcp_servers','index_compare_mcp_servers','index_installation_metadata','index_similar_servers','index_catalog_changes'])
  assert.match(d[t],/(not proof|NOT proof|no proof|No verified|no MCP execution|no installation|No installation|no usage)/i,t);
 for(const t of ['index_installation_metadata','index_full_text_search'])assert.match(d[t],/liveChecks: false or qualitySignals: false omits them/,t);
 // One input contract for both servers.
 for(const file of ['src/index.mjs','remote/server.mjs'])assert.match(read(file),/inputSchema:installationInputSchema/,file);
});
