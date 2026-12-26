// The reasons for the tool hints, as the review form of the plugin directory of ChatGPT and Codex asks for them: one for every hint of every
// tool the endpoint offers, and always the value that the endpoint really announces.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRemoteIndexHandler} from '../handler.mjs';
import {ENDPOINT} from '../guards.mjs';
const {tools}=JSON.parse(readFileSync(new URL('../../scripts/openai-tool-hints.json',import.meta.url),'utf8')),HINTS=['readOnlyHint','openWorldHint','destructiveHint'];
test('every hint of every tool has a reason that fits its value',async()=>{
 const handler=createRemoteIndexHandler({fetchImpl:async()=>{throw new Error('no network in this test');}});
 const answer=await handler(new Request(ENDPOINT,{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream','mcp-protocol-version':'2025-06-18'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}));
 const listed=(await answer.json()).result.tools;
 assert.deepEqual(Object.keys(tools).sort(),listed.map(t=>t.name).sort());
 for(const t of listed){
  assert.deepEqual(Object.keys(tools[t.name]),HINTS,t.name);
  for(const h of HINTS){
   const {value,why}=tools[t.name][h];assert.equal(value,t.annotations[h],t.name+' '+h);
   assert.ok(why.length>=40&&why.length<=300&&why.trim()===why&&why.endsWith('.')&&!why.includes('\n'),t.name+' '+h);
  }
  assert.equal(/internet/.test(tools[t.name].openWorldHint.why),t.annotations.openWorldHint,t.name);
  if(!Object.keys(t.inputSchema.properties??{}).length)assert.match(tools[t.name].destructiveHint.why,/takes no input/,t.name);
  else assert.doesNotMatch(tools[t.name].destructiveHint.why,/takes no input/,t.name);
 }
});
