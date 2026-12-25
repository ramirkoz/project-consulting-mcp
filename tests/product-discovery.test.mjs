import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverProducts,productDiscoveryOutputSchema} from '../src/product-discovery.mjs';

test('package discovery is deterministic, typed and requires no HTTP',()=>{
  const saved=globalThis.fetch;
  globalThis.fetch=()=>{throw Error('unexpected network access')};
  try{
    const result=discoverProducts();
    const p=result.structuredContent;
    assert.deepEqual(result,discoverProducts());
    assert.ok(productDiscoveryOutputSchema.safeParse(p).success);
    assert.equal(p.productCatalog,'https://pc.zp.ua/capabilities.json');
    assert.equal(p.indexRuntimeCapabilities,'https://pc.zp.ua/index-agent/v1/capabilities');
    assert.deepEqual(p.products.map(x=>x.id),['coster','index']);
    assert.equal(p.mcp.tools.length,10);
    assert.ok(p.mcp.tools.includes('index_catalog_changes'));
    assert.ok(p.mcp.tools.includes('index_similar_servers'));
    assert.equal(p.liveAvailabilityChecked,false);
    assert.equal(p.mcp.paymentSupport,false);
    assert.equal(p.mcp.researchConsentAuthority,false);
    assert.deepEqual(p.mcp.remoteEndpoint,{url:'https://mcp.pc.zp.ua/mcp',transport:'streamable-http',signIn:false,additionalTools:['search','fetch']});
    assert.equal(p.products[0].localAuditPackage,'@ramirkoz/coster-local');
    assert.match(result.content[0].text,/https:\/\/mcp\.pc\.zp\.ua\/mcp/);
    assert.doesNotMatch(result.content[0].text,/No .*remote MCP transport/);
  }finally{globalThis.fetch=saved}
});
test('discovery contract rejects invented verification, other endpoints, file access and extra fields',()=>{
  for(const change of [
    p=>{p.liveAvailabilityChecked=true},
    p=>{p.products[1].verification.taskSuccess=true},
    p=>{p.mcp.localFileAudit=true},
    p=>{p.mcp.remoteEndpoint.url='https://example.com/mcp'},
    p=>{p.mcp.remoteEndpoint.signIn=true},
    p=>{p.mcp.remoteTransport=false},
    p=>{p.products[0].localAuditPackage='@example/other'},
    p=>{p.mcp.researchConsentAuthority=true},
    p=>{p.mcp.paymentSupport=true},
    p=>{p.products[0].secret='unexpected'}
  ]){
    const p=discoverProducts().structuredContent;
    change(p);
    assert.equal(productDiscoveryOutputSchema.safeParse(p).success,false);
  }
});
