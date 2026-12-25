// One source of truth for the tool descriptions of the local stdio package and the remote endpoint.
// Each description starts with when to use the tool and how it differs from its neighbours, then keeps the caveats.
const LIVE='the Index\u2019s own dated observation of whether each public remote endpoint answered MCP initialize and which tool names it listed (no tool calls, no credentials, not an uptime or safety guarantee),';

export const TOOL_DESCRIPTIONS=Object.freeze({
 index_full_text_search:'Start here to find MCP servers for a task or by name: keyword or exact-identifier search over the current Official MCP Registry snapshot (about 100,000 entries). '+
  'Bounded top-K publisher metadata, no total count, no proof of installation, uptime or task success. explain=true returns which public fields matched known query concepts and refinement suggestions; '+
  'constraints (deployment local|remote, packageTypes npm|pypi|oci|nuget|mcpb, noDeclaredRequiredSecrets, activeOnly) filter a bounded pool of 24 candidates by publisher-declared installation metadata only. '+
  'Results carry the Index\u2019s own dated live check and quality signals: how many published checks passed, with warnings (deprecated version, known advisory, archived repository) '+
  '(liveChecks: false or qualitySignals: false omits them). Never send secrets, personal data, customer information or private prompts; hosting may log requests.',
 index_search_mcp_servers:'Purpose search over the dated historical Index catalog with offset paging; for current Official MCP Registry entries prefer index_full_text_search. '+
  'Listings are NOT proof of safety, uptime, or task success.',
 index_shortlist_mcp_servers:'Narrow the dated historical Index catalog with explicit filters (source, status, public HTTPS link) when a plain search returns too much; not for first discovery. '+
  'Reuses unchanged Ranking v3. Metadata only: no MCP execution, uptime, safety, or task success verification.',
 index_compare_mcp_servers:'Use when you already have 2\u20134 exact MCP server names and need their dated Index publisher metadata side by side. '+
  'No verified uptime, safety, installation, tool execution or task success.',
 index_installation_metadata:'Use when you have one exact MCP server name and need how to install or connect it: dated publisher-declared package and remote connection metadata. '+
  'Optional templates: true adds per-client configuration templates (Claude Code, Claude Desktop, Claude connector, VS Code, Codex, Gemini CLI, Cline, Zed, Devin) with secrets as placeholders only; never execute templates automatically. '+
  'On by default: live checks, '+LIVE+' and quality signals, published checks with dated facts: license, release date, deprecation, advisories, provenance, GitHub repository (archived, last push) '+
  '(liveChecks: false or qualitySignals: false omits them). No installation, authentication, security, uptime or task success verification.',
 index_capabilities:'Check which Project Consulting Index features, limits and evidence caveats apply before relying on them; not a server search.',
 index_catalog_changes:'Use for what is new or removed in the Official MCP Registry recently, not for task search: servers added in the last 1\u20137 daily logs (declared package registries, remote transports, whether a required secret is declared) and, optionally, servers that disappeared. '+
  'Filter added servers by registry, remote transport or required secret. Listings only: no usage, safety, uptime or task-success verification.',
 index_similar_servers:'Use when you have one exact MCP server name and want alternatives to it: candidates whose public listings share the key terms of its own listing (product name, title, description), ranked by shared terms. '+
  'Metadata only: no installation, uptime, safety or task-success verification.',
 coster_export_guide:'AI billing export steps for the free browser-based Coster audit at https://pc.zp.ua/coster/ (OpenAI, OpenRouter, Anthropic, Google Gemini, Together AI, Fireworks AI); unrelated to MCP server search. '+
  'Static instructions; does not read files.',
 project_consulting_discover:'Static directory of the two free Project Consulting products, their documentation and MCP capabilities; not an MCP server search and not a live availability check. '+
  'Does not read files or grant research consent.'
});
