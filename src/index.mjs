#!/usr/bin/env node
// Phase A: Index read-only tools and Coster static export guidance.
// No raw files, no analytics, no Full Report, no ResearchBundle mutations.
import {McpServer} from '@modelcontextprotocol/server';
import {serveStdio} from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import {searchIndex,indexCapabilities,structuredIndexShortlist,compareIndexServers,installationMetadata} from './index-tools.mjs';
import {indexFullTextSearch,indexFullTextInputSchema,indexFullTextOutputSchema} from './index-full-text.mjs';
import {exportGuide} from './coster-guide.mjs';
import {discoverProducts,productDiscoveryOutputSchema} from './product-discovery.mjs';
import {catalogChanges,catalogChangesInputSchema,catalogChangesOutputSchema} from './index-changes.mjs';
import {similarServers,indexSimilarInputSchema,indexSimilarOutputSchema} from './index-similar.mjs';
import {indexSearchOutputSchema,indexCapabilitiesOutputSchema,costerExportGuideOutputSchema,indexStructuredShortlistOutputSchema,indexExactCompareOutputSchema,indexInstallationOutputSchema} from './output-schemas.mjs';
import {PROVIDERS as EXPORT_GUIDE_PROVIDERS} from './coster-guide.mjs';
import {TOOL_DESCRIPTIONS} from './tool-descriptions.mjs';
const readonly=(openWorld=false)=>({
  readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:openWorld
});
export function createServer(){
  const server=new McpServer({name:'project-consulting-index',version:'0.1.11'});
  server.registerTool('index_full_text_search',{
    description:TOOL_DESCRIPTIONS.index_full_text_search,
    annotations:readonly(true),
    inputSchema:indexFullTextInputSchema,
    outputSchema:indexFullTextOutputSchema
  },args=>indexFullTextSearch(args));
  server.registerTool('index_search_mcp_servers',{
    description:TOOL_DESCRIPTIONS.index_search_mcp_servers,
    annotations:readonly(true),
    outputSchema:indexSearchOutputSchema,
    inputSchema:z.object({
      query:z.string().min(2).max(56),
      limit:z.number().int().min(1).max(24).default(12),
      offset:z.number().int().min(0).max(70000).default(0)
    })
  },args=>searchIndex(args));
  server.registerTool('index_shortlist_mcp_servers',{
    description:TOOL_DESCRIPTIONS.index_shortlist_mcp_servers,
    annotations:readonly(true),
    outputSchema:indexStructuredShortlistOutputSchema,
    inputSchema:z.strictObject({
      query:z.string().min(2).max(56),
      limit:z.number().int().min(1).max(24).default(12),
      offset:z.number().int().min(0).max(70000).default(0),
      filters:z.strictObject({
        sourceCodes:z.array(z.enum([
          'RONINFORGE_STATE_OF_MCP','MCP_OFFICIAL_REGISTRY','GITHUB_PUBLIC_REPOSITORY'
        ])).max(3).refine(a=>new Set(a).size===a.length).optional(),
        statuses:z.array(z.enum(['active','deprecated','candidate','unknown']))
          .max(4).refine(a=>new Set(a).size===a.length).optional(),
        requireRepositoryUrl:z.boolean().optional(),
        requireEndpointUrl:z.boolean().optional(),
        excludeDeprecated:z.boolean().optional()
      }).optional()
    })
  },args=>structuredIndexShortlist(args));
  server.registerTool('index_compare_mcp_servers',{
    description:TOOL_DESCRIPTIONS.index_compare_mcp_servers,
    annotations:readonly(true),
    outputSchema:indexExactCompareOutputSchema,
    inputSchema:z.strictObject({
      names:z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/))
        .min(2).max(4).refine(names=>new Set(names).size===names.length)
    })
  },args=>compareIndexServers(args));
  server.registerTool('index_installation_metadata',{
    description:TOOL_DESCRIPTIONS.index_installation_metadata,
    annotations:readonly(true),
    inputSchema:z.strictObject({name:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/),templates:z.boolean().optional(),
      liveChecks:z.boolean().optional().describe('Include the Index’s own dated live checks of the server’s public remote endpoints (default true; false to omit).')}),
    outputSchema:indexInstallationOutputSchema
  },args=>installationMetadata(args));
  server.registerTool('index_capabilities',{
    description:TOOL_DESCRIPTIONS.index_capabilities,
    annotations:readonly(true),
    outputSchema:indexCapabilitiesOutputSchema,
    inputSchema:z.object({})
  },()=>indexCapabilities());
  server.registerTool('index_catalog_changes',{
    description:TOOL_DESCRIPTIONS.index_catalog_changes,
    annotations:readonly(true),
    inputSchema:catalogChangesInputSchema,
    outputSchema:catalogChangesOutputSchema
  },args=>catalogChanges(args));
  server.registerTool('index_similar_servers',{
    description:TOOL_DESCRIPTIONS.index_similar_servers,
    annotations:readonly(true),
    inputSchema:indexSimilarInputSchema,
    outputSchema:indexSimilarOutputSchema
  },args=>similarServers(args));
  server.registerTool('coster_export_guide',{
    description:TOOL_DESCRIPTIONS.coster_export_guide,
    annotations:readonly(false),
    outputSchema:costerExportGuideOutputSchema,
    inputSchema:z.object({provider:z.enum(EXPORT_GUIDE_PROVIDERS).optional()})
  },({provider})=>exportGuide(provider));
  server.registerTool('project_consulting_discover',{
    description:TOOL_DESCRIPTIONS.project_consulting_discover,
    annotations:readonly(false),
    inputSchema:z.strictObject({}),
    outputSchema:productDiscoveryOutputSchema
  },()=>discoverProducts());
  return server;
}
// SDK v2 serves from a factory. serveStdio returns a handle, not a Promise.
// Never call createServer() here or append .catch() to that handle.
void serveStdio(createServer);
