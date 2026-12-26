// One source of truth for the tool titles and descriptions of the local stdio package and the remote endpoint.
// Each description says what the tool is for and how it differs from its neighbours, then states what the result does not
// prove. Facts about this one tool: no orders to the model, no other tool by name and no advertising. The Claude and the
// ChatGPT directory both ask for that, and the owner confirms it with every submission.
export const TOOL_TITLES=Object.freeze({
 index_full_text_search:'Full-text MCP server search',index_search_mcp_servers:'Search MCP servers by purpose',index_shortlist_mcp_servers:'Shortlist MCP servers with filters',
 index_compare_mcp_servers:'Compare MCP servers',index_installation_metadata:'MCP server installation metadata',index_capabilities:'Index capabilities',
 index_catalog_changes:'Recent MCP Registry changes',index_similar_servers:'Similar MCP servers',coster_export_guide:'AI billing export guide',
 project_consulting_discover:'Documentation and tool list'
});
export const TOOL_DESCRIPTIONS=Object.freeze({
 index_full_text_search:'Finds MCP servers for a task or by name: a product, keywords, a short sentence or an exact identifier, searched in the nightly snapshot of the Official MCP Registry (100,000+ servers). '+
  'Returns pages of matches ordered by published rules, with a total count. Each result says how the server runs (remote endpoint, npm, PyPI, container image) and whether a secret is required, plus the Index\u2019s own dated live check '+
  'and quality signals: checks passed and warnings such as a known advisory or an archived repository (liveChecks: false or qualitySignals: false omits them). '+
  'constraints choose from the whole catalog by deployment, package type, required secret, status and age of the listing; explain: true adds which fields matched. '+
  'Public names and generic keywords are enough; secrets and personal data are not needed. Publisher metadata only: no proof of installation, safety, uptime or task success.',
 index_search_mcp_servers:'Plain keyword search with short answers: the same nightly catalog and order as the full-text search, without its constraints, live checks and quality signals; with offset paging and a total count. '+
  'Listings are not proof of safety, uptime or task success.',
 index_shortlist_mcp_servers:'Keyword search of the same nightly catalog that keeps only servers with a public repository link, a public endpoint link or a certain status, and returns those links; not for first discovery. '+
  'Entries of the dated census of 2026-09-13 and GitHub candidates are included when named as a source. '+
  'Metadata only: no MCP execution, uptime, safety or task-success verification.',
 index_compare_mcp_servers:'Puts 2\u20134 MCP servers, given by their exact names, side by side: status, version and release date, declared packages and remote endpoints with the settings each one needs, '+
  'license, repository activity, quality checks and the Index\u2019s own live check, from the nightly registry snapshot, plus dated census evidence. No verified uptime, safety, installation, tool execution or task success.',
 index_installation_metadata:'How to install or connect one MCP server, given by its exact name: dated publisher-declared packages, remote endpoints and required settings. '+
  'client adds a configuration template for one app, such as Claude Code, VS Code or Codex; templates: true adds them for every supported app. Templates are text with placeholders instead of secrets: nothing is installed or run. '+
  'Also returned by default: live checks, the Index\u2019s own dated observation of whether each public endpoint answered MCP initialize and which tool names it listed, '+
  'and quality signals, published checks with dated facts on release, license, deprecation, advisories, provenance and the GitHub repository (liveChecks: false or qualitySignals: false omits them). '+
  'No installation, authentication, security, uptime or task-success verification.',
 index_capabilities:'What works right now and how fresh it is: available tools, coverage and dates of live checks and quality signals, clients with configuration templates and the request limits shared by all users, as published by the Index API; not a server search.',
 index_catalog_changes:'What is new in or gone from the Official MCP Registry in the last days, not a task search: servers added in the last 1\u20137 daily logs (declared package registries, remote transports, whether a required secret is declared) and, optionally, servers that disappeared. '+
  'Filters added servers by registry, remote transport or required secret. Listings only: no usage, safety, uptime or task-success verification.',
 index_similar_servers:'Alternatives to one MCP server, given by its exact name: the active servers of the nightly catalog whose public listings have the most in common with its own, ordered by published rules. '+
  'Each result names the shared terms and says whether the listings are close or only related, whether publisher or repository are the same, how the server runs and whether a secret is required, '+
  'plus the Index\u2019s own dated live check and quality signals (liveChecks: false or qualitySignals: false omits them). '+
  'constraints choose from the whole catalog by deployment, package type, required secret, status and age of the listing. '+
  'Likeness of texts only: no proof that one server can replace another, and no installation, uptime, safety or task-success verification.',
 coster_export_guide:'Step-by-step instructions for exporting AI API usage and cost files from a provider\u2019s own console: OpenAI, OpenRouter, Anthropic, Google Gemini, Together AI or Fireworks AI. '+
  'Static text from the documentation of the Coster cost audit; unrelated to MCP server search. Reads no files and sends no data.',
 project_consulting_discover:'Documentation links, tool list and limits of this server and of the related Coster cost audit. '+
  'Static package data without network requests: not an MCP server search and not a live availability check. Does not read files or grant research consent.'
});
