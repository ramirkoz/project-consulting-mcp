// Package-local product discovery: no network, files, telemetry or consent.
import * as z from 'zod/v4';
const root='https://pc.zp.ua/';
const tools=['index_full_text_search','index_search_mcp_servers','index_shortlist_mcp_servers','index_compare_mcp_servers','index_installation_metadata','index_capabilities','index_catalog_changes','index_similar_servers','coster_export_guide','project_consulting_discover'];
export const productDiscoveryOutputSchema=z.strictObject({
  schemaVersion:z.literal(1),
  packageVersion:z.literal('0.1.8'),
  source:z.literal('package_static'),
  liveAvailabilityChecked:z.literal(false),
  website:z.literal(root),
  documentation:z.literal(root+'developers/'),
  productCatalog:z.literal(root+'capabilities.json'),
  llms:z.literal(root+'llms.txt'),
  indexRuntimeCapabilities:z.literal(root+'api/v1/index/capabilities'),
  indexOpenApi:z.literal(root+'api/v1/index/openapi.json'),
  products:z.tuple([
    z.strictObject({id:z.literal('coster'),url:z.literal(root+'coster/'),humanAccess:z.literal('free'),
      freeAudit:z.literal('browser_local'),fullReport:z.literal('explicit_browser_research_consent_required'),
      exportGuideTool:z.literal('coster_export_guide'),localMcpFileAudit:z.literal(false)}),
    z.strictObject({id:z.literal('index'),url:z.literal(root+'index/'),humanAccess:z.literal('free'),
      evidence:z.literal('dated_publisher_metadata'),
      verification:z.strictObject({installation:z.literal(false),security:z.literal(false),uptime:z.literal(false),taskSuccess:z.literal(false)})})
  ]),
  mcp:z.strictObject({transport:z.literal('stdio'),readOnly:z.literal(true),
    tools:z.tuple([z.literal('index_full_text_search'),z.literal('index_search_mcp_servers'),z.literal('index_shortlist_mcp_servers'),z.literal('index_compare_mcp_servers'),z.literal('index_installation_metadata'),z.literal('index_capabilities'),z.literal('index_catalog_changes'),z.literal('index_similar_servers'),z.literal('coster_export_guide'),z.literal('project_consulting_discover')]),
    remoteTransport:z.literal(false),localFileAudit:z.literal(false),researchConsentAuthority:z.literal(false),paymentSupport:z.literal(false)})
});
export function discoverProducts(){
  const structuredContent={
    schemaVersion:1,packageVersion:'0.1.8',source:'package_static',liveAvailabilityChecked:false,
    website:root,documentation:root+'developers/',productCatalog:root+'capabilities.json',
    llms:root+'llms.txt',indexRuntimeCapabilities:root+'api/v1/index/capabilities',
    indexOpenApi:root+'api/v1/index/openapi.json',
    products:[
      {id:'coster',url:root+'coster/',humanAccess:'free',freeAudit:'browser_local',
       fullReport:'explicit_browser_research_consent_required',exportGuideTool:'coster_export_guide',localMcpFileAudit:false},
      {id:'index',url:root+'index/',humanAccess:'free',evidence:'dated_publisher_metadata',
       verification:{installation:false,security:false,uptime:false,taskSuccess:false}}
    ],
    mcp:{transport:'stdio',readOnly:true,tools:[...tools],remoteTransport:false,
      localFileAudit:false,researchConsentAuthority:false,paymentSupport:false}
  };
  return {structuredContent,content:[{type:'text',text:
    'Project Consulting: Coster (free browser-local AI cost audit) and Index (free dated MCP publisher metadata). '+
    'Static package guidance only; use index_capabilities for live Index feature information. '+
    'No local MCP billing-file audit, remote MCP transport, consent authority or payments. '+
    'Official docs: https://pc.zp.ua/developers/'}]};
}
