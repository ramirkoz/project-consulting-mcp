// Package-local product discovery: no network, files, telemetry or consent.
import * as z from 'zod/v4';
import {VERSION} from './version.mjs';
import {SERVER_PAGES,TOPIC_PAGES} from './server-pages.mjs';
const root='https://pc.zp.ua/';
const remote='https://mcp.pc.zp.ua/mcp';
const tools=['index_full_text_search','index_search_mcp_servers','index_shortlist_mcp_servers','index_compare_mcp_servers','index_installation_metadata','index_capabilities','index_catalog_changes','index_similar_servers','coster_export_guide','project_consulting_discover'];
export const productDiscoveryOutputSchema=z.strictObject({
  schemaVersion:z.literal(2),
  packageVersion:z.literal(VERSION),
  source:z.literal('package_static'),
  liveAvailabilityChecked:z.literal(false),
  website:z.literal(root),
  documentation:z.literal(root+'developers/'),
  productCatalog:z.literal(root+'capabilities.json'),
  llms:z.literal(root+'llms.txt'),
  indexRuntimeCapabilities:z.literal(root+'index-agent/v1/capabilities'),
  indexOpenApi:z.literal(root+'api/v1/index/openapi.json'),
  products:z.tuple([
    z.strictObject({id:z.literal('coster'),url:z.literal(root+'coster/'),humanAccess:z.literal('free'),
      freeAudit:z.literal('browser_local'),fullReport:z.literal('explicit_browser_research_consent_required'),
      exportGuideTool:z.literal('coster_export_guide'),localAuditPackage:z.literal('@ramirkoz/coster-local')}),
    z.strictObject({id:z.literal('index'),url:z.literal(root+'index/'),humanAccess:z.literal('free'),
      evidence:z.literal('dated_publisher_metadata'),serverPages:z.literal(SERVER_PAGES),topicPages:z.literal(TOPIC_PAGES),
      verification:z.strictObject({installation:z.literal(false),security:z.literal(false),uptime:z.literal(false),taskSuccess:z.literal(false)})})
  ]),
  mcp:z.strictObject({transport:z.literal('stdio'),readOnly:z.literal(true),
    tools:z.tuple([z.literal('index_full_text_search'),z.literal('index_search_mcp_servers'),z.literal('index_shortlist_mcp_servers'),z.literal('index_compare_mcp_servers'),z.literal('index_installation_metadata'),z.literal('index_capabilities'),z.literal('index_catalog_changes'),z.literal('index_similar_servers'),z.literal('coster_export_guide'),z.literal('project_consulting_discover')]),
    remoteEndpoint:z.strictObject({url:z.literal(remote),transport:z.literal('streamable-http'),signIn:z.literal(false),additionalTools:z.tuple([z.literal('search'),z.literal('fetch')])}),
    localFileAudit:z.literal(false),researchConsentAuthority:z.literal(false),paymentSupport:z.literal(false)})
});
export function discoverProducts(){
  const structuredContent={
    schemaVersion:2,packageVersion:VERSION,source:'package_static',liveAvailabilityChecked:false,
    website:root,documentation:root+'developers/',productCatalog:root+'capabilities.json',
    llms:root+'llms.txt',indexRuntimeCapabilities:root+'index-agent/v1/capabilities',
    indexOpenApi:root+'api/v1/index/openapi.json',
    products:[
      {id:'coster',url:root+'coster/',humanAccess:'free',freeAudit:'browser_local',
       fullReport:'explicit_browser_research_consent_required',exportGuideTool:'coster_export_guide',localAuditPackage:'@ramirkoz/coster-local'},
      {id:'index',url:root+'index/',humanAccess:'free',evidence:'dated_publisher_metadata',serverPages:SERVER_PAGES,topicPages:TOPIC_PAGES,
       verification:{installation:false,security:false,uptime:false,taskSuccess:false}}
    ],
    mcp:{transport:'stdio',readOnly:true,tools:[...tools],
      remoteEndpoint:{url:remote,transport:'streamable-http',signIn:false,additionalTools:['search','fetch']},
      localFileAudit:false,researchConsentAuthority:false,paymentSupport:false}
  };
  return {structuredContent,content:[{type:'text',text:
    'This server, Index: dated MCP publisher metadata from public registries; its current features are in index_capabilities. Pages for people: one server '+SERVER_PAGES+', servers by topic '+TOPIC_PAGES+'. Setup guide: '+root+'index/connect/. Privacy: '+root+'index/privacy/. '+
    'The local package runs over stdio; the same read-only tools are served at '+remote+' (Streamable HTTP, no sign-in). '+
    'Related, separate: Coster, an AI cost audit that runs in the browser ('+root+'coster/), and the local MCP server and CLI @ramirkoz/coster-local for billing files the owner selects. '+
    'This package does not audit billing files, grant research consent or take payments. '+
    'Official docs: https://pc.zp.ua/developers/'}]};
}
