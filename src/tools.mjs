// The ten read-only tools of the npm package (stdio) and of the remote endpoint. One declaration, so the two never differ:
// names, titles, descriptions, inputs, outputs and hints. The remote endpoint only injects its own bounded fetch.
import * as z from 'zod/v4';
import {TOOL_TITLES,TOOL_DESCRIPTIONS} from './tool-descriptions.mjs';
import {searchIndex,indexCapabilities,structuredIndexShortlist,compareIndexServers,installationMetadata,installationInputSchema} from './index-tools.mjs';
import {indexFullTextSearch,indexFullTextInputSchema,indexFullTextOutputSchema} from './index-full-text.mjs';
import {catalogChanges,catalogChangesInputSchema,catalogChangesOutputSchema} from './index-changes.mjs';
import {similarServers,indexSimilarInputSchema,indexSimilarOutputSchema} from './index-similar.mjs';
import {exportGuide,PROVIDERS as EXPORT_GUIDE_PROVIDERS} from './coster-guide.mjs';
import {discoverProducts,productDiscoveryOutputSchema} from './product-discovery.mjs';
import {indexSearchOutputSchema,indexCapabilitiesOutputSchema,costerExportGuideOutputSchema,indexStructuredShortlistOutputSchema,indexExactCompareOutputSchema,indexInstallationOutputSchema} from './output-schemas.mjs';

// The published answer contracts are open for additions: a client that keeps the tool list from before an update must not refuse
// an answer because of a field it does not know yet. Every answer is still checked against the closed contracts before it leaves.
const opened=node=>Array.isArray(node)?node.map(opened):node===null||typeof node!=='object'?node:
 Object.fromEntries(Object.entries(node).filter(([key,value])=>key!=='additionalProperties'||value!==false).map(([key,value])=>[key,opened(value)]));
export function openForAdditions(schema){
 const {version,vendor,validate,jsonSchema}=schema['~standard'];
 return {'~standard':{version,vendor,validate,jsonSchema:{input:options=>opened(jsonSchema.input(options)),output:options=>opened(jsonSchema.output(options))}}};
}
const readonly=(title,openWorld)=>({title,readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:openWorld});
export function registerReadOnlyTool(server,name,{title,openWorld,outputSchema,...config},run){
 return server.registerTool(name,{title,annotations:readonly(title,openWorld),...config,outputSchema:openForAdditions(outputSchema)},run);
}
const page={
 query:z.string().min(2).max(56).describe('Generic keywords: letters, digits, spaces and _ . / -'),
 limit:z.number().int().min(1).max(24).default(12).describe('Results per page.'),
 offset:z.number().int().min(0).max(70000).default(0).describe('Results to skip.')
};
const unique=list=>new Set(list).size===list.length;
const shortlistInput=z.strictObject({...page,filters:z.strictObject({
 sourceCodes:z.array(z.enum(['RONINFORGE_STATE_OF_MCP','MCP_OFFICIAL_REGISTRY','GITHUB_PUBLIC_REPOSITORY'])).max(3).refine(unique).optional().describe('Only entries from these sources.'),
 statuses:z.array(z.enum(['active','deprecated','candidate','unknown'])).max(4).refine(unique).optional().describe('Only entries with these publisher statuses.'),
 requireRepositoryUrl:z.boolean().optional().describe('true: only entries with a public repository link.'),
 requireEndpointUrl:z.boolean().optional().describe('true: only entries with a public endpoint link.'),
 excludeDeprecated:z.boolean().optional().describe('Leave out deprecated entries (default true).')
}).optional()});
const names=z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/)).min(2).max(4).refine(unique).describe('Two to four exact MCP server names, such as io.github.owner/server.');

export function registerIndexTools(server,{fetchImpl,discover=discoverProducts}={}){
 const options=fetchImpl?{fetchImpl}:{};
 const add=(name,openWorld,inputSchema,outputSchema,run)=>registerReadOnlyTool(server,name,
  {title:TOOL_TITLES[name],description:TOOL_DESCRIPTIONS[name],openWorld,inputSchema,outputSchema},run);
 add('index_full_text_search',true,indexFullTextInputSchema,indexFullTextOutputSchema,args=>indexFullTextSearch(args,options));
 add('index_search_mcp_servers',true,z.object(page),indexSearchOutputSchema,args=>searchIndex(args,options));
 add('index_shortlist_mcp_servers',true,shortlistInput,indexStructuredShortlistOutputSchema,args=>structuredIndexShortlist(args,options));
 add('index_compare_mcp_servers',true,z.strictObject({names}),indexExactCompareOutputSchema,args=>compareIndexServers(args,options));
 add('index_installation_metadata',true,installationInputSchema,indexInstallationOutputSchema,args=>installationMetadata(args,options));
 add('index_capabilities',true,z.object({}),indexCapabilitiesOutputSchema,()=>indexCapabilities(options));
 add('index_catalog_changes',true,catalogChangesInputSchema,catalogChangesOutputSchema,args=>catalogChanges(args,options));
 add('index_similar_servers',true,indexSimilarInputSchema,indexSimilarOutputSchema,args=>similarServers(args,options));
 add('coster_export_guide',false,z.object({provider:z.enum(EXPORT_GUIDE_PROVIDERS).optional().describe('One provider; without it all guides are returned.')}),costerExportGuideOutputSchema,({provider})=>exportGuide(provider));
 add('project_consulting_discover',false,z.strictObject({}),productDiscoveryOutputSchema,()=>discover());
 return server;
}
