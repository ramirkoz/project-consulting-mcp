# Index MCP 0.1.12 tool contract

Local stdio: Node.js 20+, `@ramirkoz/project-consulting-mcp@0.1.12`. The owner installs/configures the pinned package. The same tools, plus `search` and `fetch`, are also served at `https://mcp.pc.zp.ua/mcp` (Streamable HTTP, no sign-in, shared limits of 4 concurrent and 120 requests per minute). Source: [published release source](https://github.com/ramirkoz/project-consulting-mcp/tree/471f4f1ae30f8b033f2bd59276675225005269b8/src) and [official documentation](https://pc.zp.ua/developers/en/#official-index-mcp).

| Tool | Example input | Notes |
| --- | --- | --- |
| index_capabilities | `{}` | Base Index feature flags; not the direct FTS sidecar capability. |
| index_full_text_search | `{"search":"postgres query","limit":5}` or `{"search":"postgres query","limit":5,"explain":true,"constraints":{"deployment":"local","activeOnly":true}}` | Checks FTS capabilities, sends one bounded POST when configured. No total match count or automatic retry. Optional `explain` and `constraints` since 0.1.7. |
| index_search_mcp_servers | `{"query":"browser automation","limit":5,"offset":0}` | Dated purpose search; not the separate full-text route. |
| index_shortlist_mcp_servers | `{"query":"pdf text","limit":5,"offset":0,"filters":{"statuses":["active"],"excludeDeprecated":true}}` | Optional explicit publisher filters; available only when configured. |
| index_compare_mcp_servers | `{"names":["io.github.example/a","io.github.example/b"]}` | Placeholder names here; use 2–4 unique exact real names from evidence. |
| index_installation_metadata | `{"name":"io.github.ramirkoz/project-consulting"}` or `{"name":"io.github.ramirkoz/project-consulting","templates":true}` | Exact name; publisher metadata. Optional `templates: true` (since 0.1.7) adds per-client configuration templates with secrets as placeholders only; templates are publisher declarations, never run them automatically. |
| project_consulting_discover | `{}` | Static package directory of products; not a live service check. |
| coster_export_guide | `{"provider":"fireworks"}` | Static export steps for openai, openrouter, anthropic, gemini, together or fireworks; never a local file audit. |

Full text: public identifiers or one to three generic keywords, not a long sentence. Search 2–160 characters, at most 12 tokens, limit 1–24 (default 12). No pagination or total count. Optional `explain: true` returns which public fields matched known query concepts and refinement suggestions. Optional closed `constraints` filter a bounded pool of 24 candidates by publisher-declared installation metadata only: `deployment` (`local` or `remote`), `packageTypes` (1–5 unique of `npm`, `pypi`, `oci`, `nuget`, `mcpb`; not with `deployment: remote`), `noDeclaredRequiredSecrets: true`, `activeOnly: true`; set at least one. See [HTTP contract](http.md) for constraints.

Search/shortlist: trimmed query 2–56 characters; letters, numbers, space, underscore, period, slash and hyphen. Limit integer 1–24; offset integer 0–70000. Optional shortlist filters: `sourceCodes` (RONINFORGE_STATE_OF_MCP, MCP_OFFICIAL_REGISTRY, GITHUB_PUBLIC_REPOSITORY), `statuses` (active, deprecated, candidate, unknown), `requireRepositoryUrl`, `requireEndpointUrl`, `excludeDeprecated` (true by default). Do not require an endpoint URL for stdio-only candidates. Exact name 2–160 ASCII characters from the released schema; exact comparison body max 640 bytes. Additional fields not accepted in exact comparison or installation lookup.

Where available, read MCP structuredContent rather than reconstructing results from prose. Check `isError` first; never turn an error into an empty successful result. Exact comparison preserves input order and explicitly marks not-found names. Installation output is a publisher-declared projection; authMode and installCommand are not established. Fields may be absent; do not invent values.

All network calls contain public identifiers or generic keywords only. Hosting may log request bodies, even rejected requests. Respect rate limits; no automated retry loops or bulk retrieval. No assertion that a client can install or execute the listed third-party tools.

Since 0.1.8, `index_catalog_changes` returns recent Official MCP Registry changes observed by MCP Index (servers added in the last 1–7 daily logs with declared package registries, remote transports and a required-secret flag; optionally disappeared servers). Use it for "what is new" questions; it lists registry entries only and proves nothing about usage, safety or uptime.

Since 0.1.10, `index_installation_metadata` and `index_full_text_search` request the Index’s own dated live checks by default (`liveChecks: false` omits them). An observation states the check date, a closed outcome (for example `tools_listed`, `auth_required`, `timeout`), the protocol version and up to 128 tool names. The check sends only `initialize` and `tools/list`, never calls tools or sends credentials, and is not an uptime, security or task-success guarantee. Method and limits: https://pc.zp.ua/index/live-checks/

Since 0.1.12, the same two tools also request quality signals by default (`qualitySignals: false` omits them): published checks with a source and a date, each `pass`, `note` or `warning`. `warnings` and `notes` name the checks that did **not** pass, so `not_deprecated` there means the version is deprecated. Checks without data are left out, and a result that rests on the registry listing alone says so. Not a safety, uptime or task-success guarantee. Rules: https://pc.zp.ua/index/quality-signals/
