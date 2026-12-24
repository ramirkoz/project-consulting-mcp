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
const readonly=(openWorld=false)=>({
  readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:openWorld
});
export function createServer(){
  const server=new McpServer({name:'project-consulting-index',version:'0.1.10'});
  server.registerTool('index_full_text_search',{
    description:'Free agent-only full-text MCP discovery by public identifier or generic keywords. Bounded top-K publisher metadata, no total count, no proof of installation, uptime or task success. Optional explain=true returns which public fields matched known query concepts and refinement suggestions; optional constraints (deployment local|remote, packageTypes npm|pypi|oci|nuget|mcpb, noDeclaredRequiredSecrets, activeOnly) filter a bounded pool of 24 candidates by publisher-declared installation metadata only. Never send secrets, personal data, customer information or private prompts; hosting may log requests. Each result can carry the Index’s own dated live check (answered MCP initialize, tool count); liveChecks: false omits it.',
    annotations:readonly(true),
    inputSchema:indexFullTextInputSchema,
    outputSchema:indexFullTextOutputSchema
  },args=>indexFullTextSearch(args));
  server.registerTool('index_search_mcp_servers',{
    description:'Search dated MCP server metadata in Project Consulting Index. Listings are NOT proof of safety, uptime, or task success.',
    annotations:readonly(true),
    outputSchema:indexSearchOutputSchema,
    inputSchema:z.object({
      query:z.string().min(2).max(56),
      limit:z.number().int().min(1).max(24).default(12),
      offset:z.number().int().min(0).max(70000).default(0)
    })
  },args=>searchIndex(args));
  server.registerTool('index_shortlist_mcp_servers',{
    description:'Filter dated Index publisher metadata by explicit source, status and public HTTPS link requirements, then reuse unchanged Ranking v3. Metadata only: no MCP execution, uptime, safety, or task success verification. Live Index endpoint is independently released; metadata-only, no task execution.',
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
    description:'Compare 2–4 exact MCP server names using dated Index publisher metadata. No verified uptime, safety, installation, tool execution or task success.',
    annotations:readonly(true),
    outputSchema:indexExactCompareOutputSchema,
    inputSchema:z.strictObject({
      names:z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/))
        .min(2).max(4).refine(names=>new Set(names).size===names.length)
    })
  },args=>compareIndexServers(args));
  server.registerTool('index_installation_metadata',{
    description:'Read dated publisher-declared package and remote connection metadata by one exact MCP server name. Optional templates: true adds per-client configuration templates (Claude Code, Claude Desktop, VS Code, Codex, Gemini CLI, Cline, Zed, Devin) with secrets as placeholders only. No installation, authentication, security, uptime or task success verification; never execute templates automatically. Live checks (default on) add the Index’s own dated observation of each public remote endpoint: whether it answered MCP initialize and which tool names it listed; the check never calls tools or sends credentials and is not an uptime or safety guarantee.',
    annotations:readonly(true),
    inputSchema:z.strictObject({name:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/),templates:z.boolean().optional(),
      liveChecks:z.boolean().optional().describe('Include the Index’s own dated live checks of the server’s public remote endpoints (default true; false to omit).')}),
    outputSchema:indexInstallationOutputSchema
  },args=>installationMetadata(args));
  server.registerTool('index_capabilities',{
    description:'Read public Project Consulting Index feature availability, limits and evidence caveats.',
    annotations:readonly(true),
    outputSchema:indexCapabilitiesOutputSchema,
    inputSchema:z.object({})
  },()=>indexCapabilities());
  server.registerTool('index_catalog_changes',{
    description:'Read recent Official MCP Registry changes observed by MCP Index: servers added in the last 1–7 daily logs (declared package registries, remote transports, whether a required secret is declared) and, optionally, servers that disappeared. Filter added servers by registry, remote transport or required secret. Listings only: no usage, safety, uptime or task-success verification.',
    annotations:readonly(true),
    inputSchema:catalogChangesInputSchema,
    outputSchema:catalogChangesOutputSchema
  },args=>catalogChanges(args));
  server.registerTool('index_similar_servers',{
    description:'Find alternatives to one exact MCP server: candidates whose public listings share the key terms of its own listing (product name, title, description), ranked by shared terms. Metadata only: no installation, uptime, safety or task-success verification.',
    annotations:readonly(true),
    inputSchema:indexSimilarInputSchema,
    outputSchema:indexSimilarOutputSchema
  },args=>similarServers(args));
  server.registerTool('coster_export_guide',{
    description:'Get static instructions for obtaining billing and usage exports for a browser-based Coster audit. Does not read local files.',
    annotations:readonly(false),
    outputSchema:costerExportGuideOutputSchema,
    inputSchema:z.object({provider:z.enum(EXPORT_GUIDE_PROVIDERS).optional()})
  },({provider})=>exportGuide(provider));
  server.registerTool('project_consulting_discover',{
    description:'Discover the two free Project Consulting products, official documentation and MCP capabilities. Static local guidance; not a live availability check. Does not read files or grant research consent.',
    annotations:readonly(false),
    inputSchema:z.strictObject({}),
    outputSchema:productDiscoveryOutputSchema
  },()=>discoverProducts());
  return server;
}
// SDK v2 serves from a factory. serveStdio returns a handle, not a Promise.
// Never call createServer() here or append .catch() to that handle.
void serveStdio(createServer);
