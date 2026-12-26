// The OpenAPI file describes the HTTP routes the package uses and the JSON behind the pages of servers and topics.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as z from 'zod/v4';
import {SERVER_PAGES,TOPIC_PAGES,serverPage} from '../src/server-pages.mjs';
import {indexFullTextInputSchema} from '../src/index-full-text.mjs';
import {indexSimilarInputSchema} from '../src/index-similar.mjs';
const api=JSON.parse(readFileSync(new URL('../integrations/openapi/index-agent-fts.openapi.json',import.meta.url),'utf8'));
const routes=Object.entries(api.paths).flatMap(([path,item])=>Object.entries(item).map(([method,x])=>({path,method,...x})));

test('every route is free of secrets, has a name of its own and declares the parts of its address',()=>{
 assert.match(api.openapi,/^3\.1\./);assert.deepEqual(api.servers,[{url:'https://pc.zp.ua'}]);assert.deepEqual(api.security??[],[]);assert.ok(!api.components?.securitySchemes);
 assert.equal(new Set(routes.map(r=>r.operationId)).size,routes.length);
 for(const r of routes){
  const [[type,{schema}]]=Object.entries(r.responses['200'].content);assert.ok(r.summary&&(type==='application/json'?schema.properties:type==='application/atom+xml'&&r.path.endsWith('.xml')),r.path);
  assert.deepEqual([...r.path.matchAll(/\{(\w+)\}/g)].map(m=>m[1]),(r.parameters??[]).map(p=>p.name),r.path);
  for(const p of r.parameters??[]){assert.ok(p.in==='path'&&p.required===true);new RegExp(p.schema.pattern,'u');}
 }
});
test('the search, the similar servers and the pages stand under the addresses the package knows',()=>{
 for(const file of ['index-full-text','index-similar']){const [route]=readFileSync(new URL('../src/'+file+'.mjs',import.meta.url),'utf8').match(/\/index-agent\/v1\/agent-[a-z-]+/);assert.ok(api.paths[route]?.post,route);}
 const caps=api.paths['/index-agent/v1/capabilities'].get.responses['200'].content['application/json'].schema.properties;
 assert.equal(caps.freeAgentServerPages.properties.address.const,SERVER_PAGES.replace('{name}','<name>'));assert.equal(caps.freeAgentTopicPages.properties.address.const,TOPIC_PAGES+'<topic>/');
 const facts='/index/server/{publisher}/{server}/data.json';assert.ok(api.paths[facts].get);
 assert.equal('https://pc.zp.ua'+facts.replace('{publisher}','io.github.example').replace('{server}','db'),serverPage('io.github.example/db')+'data.json');
 assert.ok(api.paths['/index/topics/data.json'].get&&api.paths['/index/topics/{topic}/data.json'].get);
 assert.equal(caps.freeAgentTopicPages.properties.feed.const,TOPIC_PAGES+'<topic>/feed.xml');assert.ok(api.paths['/index/topics/{topic}/feed.xml'].get);
});
test('both searches describe the constraints of the tools, and answers of a catalog of any size',()=>{
 for(const [route,input] of [['/index-agent/v1/agent-fts-search',indexFullTextInputSchema],['/index-agent/v1/agent-similar-servers',indexSimilarInputSchema]]){
  const post=api.paths[route].post,schema=x=>x.content['application/json'].schema,told=schema(post.requestBody).properties.constraints.properties,taken=z.toJSONSchema(input).properties.constraints.properties,answer=schema(post.responses['200']).properties;
  assert.deepEqual(Object.keys(told).sort(),Object.keys(taken).sort(),route);
  assert.deepEqual([told.addedWithinDays.minimum,told.addedWithinDays.maximum],[taken.addedWithinDays.minimum,taken.addedWithinDays.maximum]);
  assert.equal(answer.catalogRows.maximum+1,answer.catalogServers.minimum);assert.ok(answer.items.items.properties.addedOn);
 }
});
