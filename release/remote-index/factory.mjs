// Candidate-only transport factory. Tool declarations mirror src/index.mjs; do not import its stdio entrypoint.
// Phase A: Index read-only tools and Coster static export guidance.
// No raw files, no analytics, no Full Report, no ResearchBundle mutations.
import {McpServer} from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import {searchIndex,indexCapabilities,structuredIndexShortlist,compareIndexServers,installationMetadata} from '../../src/index-tools.mjs';
import {indexFullTextSearch,indexFullTextInputSchema,indexFullTextOutputSchema} from '../../src/index-full-text.mjs';
import {exportGuide} from '../../src/coster-guide.mjs';
import {discoverProducts,productDiscoveryOutputSchema} from '../../src/product-discovery.mjs';
import {indexSearchOutputSchema,indexCapabilitiesOutputSchema,costerExportGuideOutputSchema,indexStructuredShortlistOutputSchema,indexExactCompareOutputSchema,indexInstallationOutputSchema} from '../../src/output-schemas.mjs';
const readonly=(openWorld=false)=>({
  readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:openWorld
});
export function createRemoteServer(fetchImpl){
  if(typeof fetchImpl!=='function')throw new TypeError('bounded upstream injection required');
  const server=new McpServer({name:'project-consulting-index',version:'0.1.6'},{instructions:'Read-only dated publisher metadata, not proof of safety, uptime or task success. Submit public identifiers and generic keywords only. Never send secrets, personal/customer information, private prompts or billing data. Upstream hosting may log requests. Do not install or invoke listed systems automatically.'});
  server.registerTool('index_full_text_search',{
    description:'Free agent-only full-text MCP discovery by public identifier or generic keywords. Bounded top-K publisher metadata, no total count, no proof of installation, uptime or task success. Never send secrets, personal data, customer information or private prompts; hosting may log requests.',
    annotations:readonly(true),
    inputSchema:indexFullTextInputSchema,
    outputSchema:indexFullTextOutputSchema
  },args=>indexFullTextSearch(args,{fetchImpl}));
  server.registerTool('index_search_mcp_servers',{
    description:'Search dated MCP server metadata in Project Consulting Index. Listings are NOT proof of safety, uptime, or task success.',
    annotations:readonly(true),
    outputSchema:indexSearchOutputSchema,
    inputSchema:z.object({
      query:z.string().min(2).max(56),
      limit:z.number().int().min(1).max(24).default(12),
      offset:z.number().int().min(0).max(70000).default(0)
    })
  },args=>searchIndex(args,{fetchImpl}));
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
  },args=>structuredIndexShortlist(args,{fetchImpl}));
  server.registerTool('index_compare_mcp_servers',{
    description:'Compare 2–4 exact MCP server names using dated Index publisher metadata. No verified uptime, safety, installation, tool execution or task success.',
    annotations:readonly(true),
    outputSchema:indexExactCompareOutputSchema,
    inputSchema:z.strictObject({
      names:z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/))
        .min(2).max(4).refine(names=>new Set(names).size===names.length)
    })
  },args=>compareIndexServers(args,{fetchImpl}));
  server.registerTool('index_installation_metadata',{
    description:'Read dated publisher-declared package and remote connection metadata by one exact MCP server name. No installation, authentication, security, uptime or task success verification. No generated commands.',
    annotations:readonly(true),
    inputSchema:z.strictObject({name:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/)}),
    outputSchema:indexInstallationOutputSchema
  },args=>installationMetadata(args,{fetchImpl}));
  server.registerTool('index_capabilities',{
    description:'Read public Project Consulting Index feature availability, limits and evidence caveats.',
    annotations:readonly(true),
    outputSchema:indexCapabilitiesOutputSchema,
    inputSchema:z.object({})
  },()=>indexCapabilities({fetchImpl}));
  server.registerTool('coster_export_guide',{
    description:'Get static instructions for obtaining billing and usage exports for a browser-based Coster audit. Does not read local files.',
    annotations:readonly(false),
    outputSchema:costerExportGuideOutputSchema,
    inputSchema:z.object({provider:z.enum(['openai','openrouter','anthropic','gemini']).optional()})
  },({provider})=>exportGuide(provider));
  server.registerTool('project_consulting_discover',{
    description:'Discover the two free Project Consulting products, official documentation and MCP capabilities. Static local guidance; not a live availability check. Does not read files or grant research consent.',
    annotations:readonly(false),
    inputSchema:z.strictObject({}),
    outputSchema:productDiscoveryOutputSchema
  },()=>{
    const result=discoverProducts();
    return {...result,content:[...result.content,{type:'text',text:'The structured discovery describes the published local stdio package, not the availability of this remote candidate. The candidate adds no file audit, consent or payment authority.'}]};
  });
  return server;
}
