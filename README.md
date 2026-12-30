# Project Consulting MCP — agent-native Index

[![Codex answers a question about PostgreSQL servers with the tools of this server](https://pc.zp.ua/index/demo/index-demo-20261226-poster.png)](https://pc.zp.ua/index/demo/)

[Eight real questions in Codex](https://pc.zp.ua/index/demo/), as a film and in writing.

Free, read-only MCP tools for MCP-server discovery and metadata comparison, plus static AI-billing export guidance. Index and Coster remain free.

**Set it up:** [step-by-step guide with example questions](https://pc.zp.ua/index/connect/) for Claude, Claude Code, ChatGPT, VS Code, Codex and Gemini CLI · [privacy](https://pc.zp.ua/index/privacy/): what is received and kept · [terms of use](https://pc.zp.ua/index/terms/).

**Current release: 0.1.21** (December 2026) on [npm](https://www.npmjs.com/package/@ramirkoz/project-consulting-mcp/v/0.1.21) and the [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.ramirkoz%2Fproject-consulting/versions/0.1.21). Ten read-only tools are available locally; the remote endpoint adds `search` and `fetch`.

**Remote endpoint (since 0.1.9):** `https://mcp.pc.zp.ua/mcp` — MCP Streamable HTTP, no sign-in, read-only. Add it as a custom connector in a client that supports remote MCP servers (for example a Claude custom connector, or a custom MCP server in ChatGPT Business and Enterprise plans), including the `/mcp` path. It serves the same Index tools plus `search` and `fetch`. Checked with a Claude custom connector on 24 December 2026. Stateless JSON responses; the limits are shared by all users ([current numbers](https://pc.zp.ua/index/connect/#limits)). Send public identifiers and generic keywords only.

**New in 0.1.21: what is new for a task.** `index_full_text_search` and `index_similar_servers` take `constraints.addedWithinDays`, from 1 to 30, and then return only servers that the Index first saw in the registry within so many last days. “Servers for invoices from the last week” is one request. Every result says on which day it was first seen, and the answer says from which day it counts back. When nothing is new, the answer names the closest older servers. Every [page by topic](https://pc.zp.ua/index/topics/) now has an Atom feed of its new servers, such as `https://pc.zp.ua/index/topics/postgresql/feed.xml`, and `index_capabilities` gives the address. The registry passed 106,000 servers in December; this version also reads answers from a catalog of more than 200,000. Tool names and older inputs are unchanged.

[English](README.md) · [Українська](README.uk.md) · [Developer documentation (EN)](https://pc.zp.ua/developers/en/) · [Index agent guide](https://pc.zp.ua/index/en/) · [Machine-readable capabilities](https://pc.zp.ua/capabilities.json) · [llms.txt](https://pc.zp.ua/llms.txt) · [Security](SECURITY.md) · [Release verification](docs/RELEASE-VERIFICATION.md)

## Agent Integration Kit

[Portable Agent Skills and workflow examples](skills/README.md) for MCP server discovery and owner-selected local AI billing audit. Use the skill relevant to the task; review its instructions and configure the pinned interface independently. [Machine-readable inventory](skills/catalog.json). No package upgrade or new server required.

[Plugin for Claude Code and Codex](plugins/project-consulting-index/README.md): the remote Index connector and a skill that knows which tool answers which question. In Claude Code: `/plugin install project-consulting-index --marketplace ramirkoz/project-consulting-mcp`. In Codex: `codex plugin marketplace add ramirkoz/project-consulting-mcp`, then `codex plugin add project-consulting-index@ramirkoz-agent-skills`. The folder follows the open [Agent Plugins](https://agent-plugins.org/) format, which VS Code, Cursor, GitHub Copilot, ChatGPT, Codex and other apps read.

Extension for Gemini CLI: `gemini extensions install https://github.com/ramirkoz/project-consulting-mcp` adds the remote connector and the two skills of this repository. It starts no program and asks for no key.

[Version-pinned agent integration recipes](docs/agent-recipes/README.md) include local stdio configuration, bounded server-side HTTP examples and the separate owner-selected Coster Local workflow.

The published [Context7 documentation library](https://context7.com/ramirkoz/project-consulting-mcp) provides indexed integration examples for these packages. Documentation indexing is not proof of installation or successful agent use.

## Glama listing

Browse the [Index MCP listing on Glama](https://glama.ai/mcp/servers/ramirkoz/project-consulting-mcp) for directory metadata and documentation. Directory assessments are not security reviews or proof of successful execution. Glama currently does not offer a deployable release for this server; use the pinned local stdio setup below.

## Choose the free MCP package

| Task | Package | Runtime |
| --- | --- | --- |
| Discover and compare MCP servers using public metadata | [Index / Project Consulting MCP 0.1.21](https://www.npmjs.com/package/@ramirkoz/project-consulting-mcp/v/0.1.21) | Node.js 20+, local stdio; selected tools use the Index HTTPS API |
| The same Index tools from a remote MCP client | `https://mcp.pc.zp.ua/mcp` | MCP Streamable HTTP, no sign-in, read-only |
| Audit selected local AI billing CSV or JSON files; estimate and compare selected Claude Code and Codex sessions (CLI) | [Coster Local 0.0.13](https://www.npmjs.com/package/@ramirkoz/coster-local/v/0.0.13) | Node.js 24+, local stdio; no audit-time network requests by the audit implementation |

These are independent packages, not two modes of one server. Index has ten tools and Coster Local has one. Both are free. Index tools are also served at the remote endpoint above; Coster Local runs only on your machine. Neither grants research consent or accepts payments.

## Free Index Agent full-text search (direct HTTP)

For task-oriented search across the current Index catalog, agents and server-side clients can use the live full-text HTTP endpoint without an API key:

```bash
curl --request POST https://pc.zp.ua/index-agent/v1/agent-fts-search \
  --header 'Content-Type: application/json' \
  --data '{"search":"browser automation","limit":5}'
```

Check [live Agent capabilities](https://pc.zp.ua/index-agent/v1/capabilities) for availability. Search accepts 2–160 characters, up to 12 tokens, limit 1–24 (default 12) and an optional `offset` from 0 to 10,000, with a 1,024-byte JSON body maximum and no URL parameters. With `offset` the answer has `totalMatches`, `hasMore` and `nextOffset`; without it, only the first results. Results are ranked publisher metadata, not verified installation, security, uptime or task success. Check item status and refreshStatus. HTTP 429 means reduce request rate. Browser-origin requests are not supported.

Only what the nightly reading of the registry saw for the first time in the last days (1–30), with that day in every result:

```bash
curl --request POST https://pc.zp.ua/index-agent/v1/agent-fts-search \
  --header 'Content-Type: application/json' \
  --data '{"search":"invoices","limit":5,"constraints":{"addedWithinDays":7}}'
```

What else there is like one server, by its exact name:

```bash
curl --request POST https://pc.zp.ua/index-agent/v1/agent-similar-servers \
  --header 'Content-Type: application/json' \
  --data '{"name":"io.github.github/github-mcp-server","limit":5}'
```

It takes the same `limit` and `constraints`; the body maximum is 640 bytes. `found: false` means that the name is in no listing. [The rules](https://pc.zp.ua/index/ranking/#similar) compare public texts only. Everything the Index knows about one server, or the servers of one topic, needs no search at all:

```bash
curl https://pc.zp.ua/index/server/io.github.github/github-mcp-server/data.json
curl https://pc.zp.ua/index/topics/postgresql/data.json
```

The same addresses without `data.json` are pages for people; [the list of topics](https://pc.zp.ua/index/topics/data.json) is JSON too, with the number of servers and of new ones for each topic. `https://pc.zp.ua/index/topics/postgresql/feed.xml` is a feed of the new servers of one topic. All of these routes are described in [OpenAPI 3.1](integrations/openapi/index-agent-fts.openapi.json).

**Privacy:** public identifiers and generic keywords only. The text of a search is not stored; the security filters of the hosting company may record a request they block. [What is received and kept](https://pc.zp.ua/index/privacy/). Never submit secrets, personal data, customer information or private prompts. This direct HTTP route is not itself an MCP endpoint; the remote MCP endpoint is `https://mcp.pc.zp.ua/mcp`. The local stdio tool `index_full_text_search` and the remote endpoint access the same service.

## Product discovery in 0.1.5

Adds the seventh read-only tool, `project_consulting_discover`. Call with `{}` for a typed, package-local directory of the two free products, official documentation, public capabilities catalog, and live Index capabilities URL. It makes no network requests, reads no billing files, grants no consent, and is not a live availability check. Existing six tool names and API contracts remain unchanged. No new dependencies.

## Tools in release 0.1.21

| Tool | Operation | Basis |
| --- | --- | --- |
| `index_full_text_search` | Full-text search: public `search`, optional `limit` (1–24, default 12) and `offset`, optional `explain`, closed `constraints` (how a server runs, package types, no required secret, active, first seen in the last days), `liveChecks` (per-result live check, default on) and `qualitySignals` (per-result quality signals, default on) | Live agent FTS API over the nightly catalog; checks capabilities first; total count and pages, no automatic retries |
| `index_search_mcp_servers` | Plain keyword search with short answers over the same nightly catalog, with offset paging and a total count | Live `/index-agent/v1/agent-purpose-search` API |
| `index_shortlist_mcp_servers` | Keyword search that keeps only servers with a public repository link, an endpoint link or a certain status, and returns the links | Existing Index Agent API |
| `index_compare_mcp_servers` | **Compare 2–4 exact MCP names side by side**: packages, remote endpoints, needed settings, release, license, repository, quality checks and live check | Live `/index-agent/v1/agent-exact-compare` HTTP API |
| `index_installation_metadata` | Dated publisher package and remote declarations by exact name; optional `client` for one client’s configuration template or `templates: true` for all; live checks of public remote endpoints and quality signals by default (`liveChecks: false`, `qualitySignals: false` to omit) | Live `/index-agent/v1/agent-installation-metadata` API |
| `index_capabilities` | What works now, how fresh the data is, shared limits, addresses of the pages by server and by topic and of the feeds of new servers | Live `/index-agent/v1/capabilities` API |
| `index_similar_servers` | Alternatives to one exact MCP server: the active servers whose public listings have the most in common with its own, close or only related, with the shared terms; optional `limit` (1–24, default 8), the same closed `constraints`, `liveChecks` and `qualitySignals` (default on) | Live `/index-agent/v1/agent-similar-servers` API over the nightly catalog, by [published rules](https://pc.zp.ua/index/ranking/#similar) |
| `index_catalog_changes` | Recent Official MCP Registry changes observed by MCP Index: added servers (package registries, remote transports, required secret) and optionally disappeared ones, last 1–7 days | Static feed https://pc.zp.ua/index/changes/ |
| `coster_export_guide` | Static billing-export instructions: OpenAI, OpenRouter, Anthropic, Gemini, Together AI, Fireworks AI | No uploaded-file access |
| `project_consulting_discover` | Product and documentation discovery | Package-local, no network access |

Example for the **exact comparison tool**:

```json
{"names":["io.github.example/pdf-reader","github:example/pdf-cleaner"]}
```

The tool passes **only** the exact requested names to the fixed HTTPS origin, without browsing, remote MCP tool execution, secrets, file uploads or telemetry. It preserves request order and explicitly marks missing names. Historical RoninForge evidence is dated **2026-09-13**; it is not present-day uptime, task success, installation or security certification. The output rejects claims of those properties and never invents installation commands.

The `index_installation_metadata` tool accepts `{"name":"io.github.ramirkoz/project-consulting"}` and calls `POST https://pc.zp.ua/index-agent/v1/agent-installation-metadata`. It returns dated publisher declarations, not verified installation, security or authentication instructions.

### API and transport limits

MCP uses **local stdio** (Node.js 20+) with the pinned `@modelcontextprotocol/server` SDK v2.4.0. The new tool calls `POST https://pc.zp.ua/index-agent/v1/agent-exact-compare`, checks 2–4 unique strict names and a 640-byte input cap, validates a typed read-only response and returns errors rather than fabricated success. The API is machine-facing and intentionally rejects browser Origin headers. This package itself runs over stdio only; the same tools are served separately at the remote endpoint described above.

### Installation and development

Configure a local MCP client using this stdio command:

```bash
npx -y @ramirkoz/project-consulting-mcp@0.1.21
```

Example MCP client configuration (clients may use different configuration formats):

```json
{"mcpServers":{"project-consulting":{"command":"npx","args":["-y","@ramirkoz/project-consulting-mcp@0.1.21"]}}}
```

The exact source commit and npm integrity of the current release are recorded in [docs/RELEASE-VERIFICATION.md](docs/RELEASE-VERIFICATION.md) after publication.

Coster Web Free Audit and Full Report are free; Full Report requires explicit ResearchBundle consent in the browser application. **The Index MCP package** cannot grant that consent, audit local billing files, process ResearchBundles or take payments.

## Earlier releases

**New in 0.1.20: a page for every server, and long questions.** Answers now name the page of each server on the website, `https://pc.zp.ua/index/server/<exact name>/`: what its publisher declares, configuration for every client, the Index’s own checks and similar servers, for people to read and to pass on. On the remote endpoint `search` and `fetch` return this page as the address of the source, and `fetch` takes it in place of the name. `index_capabilities` also links [the pages by topic](https://pc.zp.ua/index/topics/), such as PostgreSQL, Google Sheets or invoices. A question of more than twelve words is no longer cut after the twelfth: “I want to find an MCP server that can read my emails from Gmail and create calendar events from them” is searched as “read emails Gmail create calendar events”, and the answer says which words were searched. Shorter questions, lists of keywords and other languages are read as before. Together with new rules of the search itself, which every version gets, [40 new questions](https://github.com/ramirkoz/project-consulting-mcp/tree/main/benchmarks/long-questions) had 3.2 useful servers among the first five results on average, before 2.1. Tool names and older inputs are unchanged.

**New in 0.1.19: what else there is like this server.** `index_similar_servers` now compares the listing of one server with the other listings of the whole nightly catalog, by [published rules](https://pc.zp.ua/index/ranking/#similar), instead of searching for its single words. Each result says whether the two listings are close or only related, which telling words they share, whether publisher or repository are the same, how the server runs and whether it needs a declared secret, with the live check and quality signals next to it. `constraints` such as “remote, no required secret” choose from the whole catalog, and `limit` goes up to 24. When little is alike, fewer results come back instead of weak ones. One request answers a question that took up to six before. In a [check with 54 servers](https://github.com/ramirkoz/project-consulting-mcp/tree/main/benchmarks/similar-servers) an average answer held 5.2 useful results of eight, before 3.4. The comparison is about texts: nobody has tried whether one server can replace another. Tool names and older inputs are unchanged.

**New in 0.1.18: every match, page by page.** `index_full_text_search` now says how many servers match and opens further pages: `nextOffset` of an answer is the `offset` of the next one. Constraints choose from the whole catalog instead of its best candidates, and the answer says how many servers fit them. Each result says how the server runs (remote endpoint, npm, PyPI, container image and so on) and whether its publisher declares a required secret. A question can be typed as it is: other punctuation is ignored, only the first 12 words are searched, and a part that looks like an access key, an e-mail address or a “name=value” pair never leaves the package. `index_search_mcp_servers` and `index_shortlist_mcp_servers` read the same nightly catalog in the same order. Published answer contracts are open for additions, so a client that keeps an older tool list accepts new fields. Tool names are unchanged; `offset` is the only new input.

**New in 0.1.17: why a result stands where it stands.** The Index orders full-text results by [published rules](https://pc.zp.ua/index/ranking/), and `index_full_text_search` now passes on the facts behind each place: the public fields that hold the words, matching tool names, whether the search names the publisher, the stars of the publisher's own repository and a checked fault, if there is one. A question may be a product, a few words or a short sentence. When a word of it stands in no listing, the answer says so instead of passing over it. Constraints choose from up to 120 candidates instead of 24. `index_capabilities` links the rules. [How the order was checked](https://github.com/ramirkoz/project-consulting-mcp/tree/main/benchmarks/index-order), with every question and grade. Tool names and inputs are unchanged.

**New in 0.1.16: plainer tool descriptions.** Each description now only states what the tool does, what it returns and what the result does not prove. None tells the model what to do or names another tool. Tool names, inputs and answers are unchanged.

**New in 0.1.15: a comparison to decide on.** `index_compare_mcp_servers` reads the nightly registry snapshot and shows 2–4 servers side by side with their declared packages and remote endpoints, the settings each one needs, release date, license, repository activity, quality checks and live check. `index_capabilities` answers in a few lines what works now, how fresh the data is and which limits apply. On the remote endpoint, parallel calls wait a moment for a free place instead of being refused. Tool names and inputs are unchanged.

**New in 0.1.14: complete answers in every client.** Some MCP clients show the model only the text of a result, so the text now carries the findings themselves: names, descriptions, warnings, packages, endpoints, required settings and dated checks. `index_installation_metadata` takes an optional `client` (for example `claude_code`, `vscode`, `codex`) and returns the configuration template for that one client in an answer less than half the size. Tool names, inputs and structured results of 0.1.13 keep working.

**New in 0.1.13: the source repository.** Quality signals now also cover the GitHub repository a publisher declares: whether it is public, archived, pushed to in the last 180 days and owned by the publisher, with its license and current address. Installation metadata returns the facts in `qualitySignals.repository`; a server without a repository is not marked down for it. The listing now carries an icon.

**New in 0.1.12: quality signals.** `index_installation_metadata` and `index_full_text_search` include, by default, published checks of the declared npm, PyPI and NuGet versions, the registry listing and the remote endpoint: the version exists and is the latest, release date, license, deprecation, public advisories, verified build provenance and reachability. Every check is `pass`, `note` or `warning` with a source and a date; checks without data are left out. Installation metadata returns every check with its facts; search results return the count and the checks that did not pass. No hidden weights, not a safety, uptime or task-success guarantee. Pass `qualitySignals: false` to omit them. The remote `fetch` document shows the same signals. Rules and sources: https://pc.zp.ua/index/quality-signals/

**New in 0.1.11:** every tool description now starts with when to use it and how it differs from its neighbours (for example, start with `index_full_text_search`; use `index_similar_servers` or `index_installation_metadata` once you have one exact name). The remote endpoint uses the same descriptions, so it also describes live checks and accepts `liveChecks` on installation metadata.

**New in 0.1.10: live checks.** `index_installation_metadata` and `index_full_text_search` include, by default, MCP Index's own dated observation of each public remote endpoint: whether it answered MCP `initialize` and which tool names it listed (`tools/list`). The check never calls tools or sends credentials, and it is not an uptime, security or task-success guarantee. Pass `liveChecks: false` to omit it. The remote `fetch` document shows the same observation. Method and limits: https://pc.zp.ua/index/live-checks/

**New in 0.1.9:** `index_similar_servers` finds alternatives to one exact MCP server from the key terms of its own public listing (product name, title, description), ranked by shared terms. Metadata only. `coster_export_guide` now also gives export steps for Together AI and Fireworks AI.

**New in 0.1.8:** `index_catalog_changes` reads recent Official MCP Registry changes observed by MCP Index (added servers with declared package registries, remote transports and required-secret flag; optionally disappeared ones) for the last 1–7 daily logs, with filters. Listings only. Source: the public feed https://pc.zp.ua/index/changes/.

**New in 0.1.7:** `index_full_text_search` accepts an optional `explain` flag and closed `constraints` (deployment, package types, no declared required secrets, active only). `index_installation_metadata` accepts optional `templates: true` and returns per-client configuration templates (Claude Code, Claude Desktop, VS Code, Codex, Gemini CLI, Cline, Zed, Devin) with secrets as placeholders only. The templates are publisher declarations: never run them automatically. Tool names are unchanged.

## Separate Coster Local MCP 0.0.13

[Official Registry record](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.ramirkoz%2Fcoster-local/versions/0.0.13) · MIT license · Node.js 24+.

Since 0.0.3 Coster Local reads FOCUS 1.x billing exports. AI services from them are reported under closed labels such as `Amazon Bedrock (FOCUS)`; any other service appears as `Other AI service (FOCUS)`. Since 0.0.4 it also reports partner and open models billed through Vertex AI in the Google Cloud billing export (Claude, Llama, DeepSeek, Qwen and others) under one closed label, `Vertex AI partner and open models`. Since 0.0.5 it also reads the DeepSeek Platform monthly usage export (usage and cost CSV files; user ids and API keys are never read into results). Since 0.0.6 it also reads the xAI account usage CSV (Billing Item ID, Usage JSON, Pricing Contracted; public examples cover Grok products; e-mails and principal ids are never read into results). Since 0.0.7 the `coster_local_audit` tool takes an optional `budgetUsd` (CLI: `--budget-usd=N`, exit code 3 when a provider is over): each provider's billed total for the export period is marked `WITHIN`, `EXCEEDED` or `UNKNOWN`; totals are never combined and the limit is not stored. Since 0.0.8, exports with daily rows from the first day of the month also give each provider a month-end projection, and the budget adds a pace: `ON_TRACK`, `AT_RISK` or `PROJECTED_TO_EXCEED`. Since 0.0.9, savings screens use the versioned price catalog (list prices checked on 2026-12-24, with effective dates) and the summary names the price date in `prices.snapshot`. Since 0.0.10, each provider carries `listPrice`: counts of billed models whose cost matches, is below or is above the list prices of the billing period (no model names; a gap is a reason to check the invoice, not proof of an overcharge). Since 0.0.11 it also reads the Together AI cost analytics CSV (Date, Line Item, Dimensions, Quantity, Unit Price (USD), Amount (USD)): billed amounts by line item and day. Token counts are not derived because the unit of Quantity is not documented. It also reads the Fireworks AI usage costs CSV from firectl billing export-usage-costs: rated subtotals by model and day, not the invoice; no token counts, and account, user and API key ids are never returned. 0.0.11 also fixes Google Cloud Cost Table exports whose cost column is headed "Cost (USD)": earlier versions found no Gemini or Vertex partner total in them. When an export has no request counts and a model's input passes its long-context threshold, `listPrice` now counts it as a range (`withinRange`) instead of pricing every token at the long-context rate.

Since 0.0.12 the CLI also counts the tokens of one selected Claude Code or Codex session log and estimates its cost from your own rates (`session`, in English or Ukrainian). Since 0.0.13 it compares projects by their estimates (`projects`) and sets a daily USD API bill of OpenAI or Anthropic against session usage (`billing`), in English, Ukrainian or JSON. These commands are CLI only: the MCP tool reads billing exports and nothing else, and no command looks for logs on its own. An estimate is not a payment. [Commands and examples](https://pc.zp.ua/developers/en/#projects-cli).

After choosing a trusted local MCP client, configure the separate server with an explicit owner-selected file:

```json
{
  "mcpServers": {
    "coster-local": {
      "command": "npx",
      "args": ["-y", "@ramirkoz/coster-local@0.0.13", "--file=/absolute/path/export.csv"]
    }
  }
}
```

Replace the example path before startup. Invoke `coster_local_audit` with `{}`. It returns a minimized financial summary from the selected startup files. The tool does not accept new paths or reread files; restart the server to change the selection. The configured client may forward the financial summary to a model provider. Package retrieval via npx can access the network; no audit-time network request by the implementation is not an OS-level isolation guarantee. Limits: up to 16 CSV/JSON files, 4 MiB each, 16 MiB total. No Full Report, ResearchBundle upload or research consent.

For precise setup and limitations see [Coster Local setup and limitations](https://pc.zp.ua/developers/en/#coster-local-mcp). The local package is distributed via npm; this repository contains the Index source, not the private Coster backend. Client configuration syntax varies; cross-platform/client-specific acceptance is not claimed.

Source notes: [P15f exact comparison candidate](docs/INDEX_NEXT_P15F_EXACT_COMPARE_MCP_013_SOURCE.md).

- [Agent-native integrations (OpenAPI and skills-only plugins)](integrations/README.md)
