# Index MCP 0.1.5 tool contract

Local stdio: Node.js 20+, `@ramirkoz/project-consulting-mcp@0.1.5`. The owner installs/configures the pinned package. No remote MCP endpoint is offered by this release. Source: [published release source](https://github.com/ramirkoz/project-consulting-mcp/tree/eadfa0b502afa86534e2b357e96a53ef7ff17d02/src) and [official documentation](https://pc.zp.ua/developers/en/#official-index-mcp).

| Tool | Example input | Notes |
| --- | --- | --- |
| index_capabilities | `{}` | Base Index feature flags; not the direct FTS sidecar capability. |
| index_search_mcp_servers | `{"query":"browser automation","limit":5,"offset":0}` | Dated purpose search; not the separate full-text route. |
| index_shortlist_mcp_servers | `{"query":"pdf text","limit":5,"offset":0,"filters":{"statuses":["active"],"excludeDeprecated":true}}` | Optional explicit publisher filters; available only when configured. |
| index_compare_mcp_servers | `{"names":["io.github.example/a","io.github.example/b"]}` | Placeholder names here; use 2–4 unique exact real names from evidence. |
| index_installation_metadata | `{"name":"io.github.ramirkoz/project-consulting"}` | Exact name; metadata only, not installation commands. |
| project_consulting_discover | `{}` | Static package directory of products; not a live service check. |
| coster_export_guide | `{"provider":"openai"}` | Static export guidance only; never a local file audit. |

Search/shortlist: trimmed query 2–56 characters; letters, numbers, space, underscore, period, slash and hyphen. Limit integer 1–24; offset integer 0–70000. Optional shortlist filters: `sourceCodes` (RONINFORGE_STATE_OF_MCP, MCP_OFFICIAL_REGISTRY, GITHUB_PUBLIC_REPOSITORY), `statuses` (active, deprecated, candidate, unknown), `requireRepositoryUrl`, `requireEndpointUrl`, `excludeDeprecated` (true by default). Do not require an endpoint URL for stdio-only candidates. Exact name 2–160 ASCII characters from the released schema; exact comparison body max 640 bytes. Additional fields not accepted in exact comparison or installation lookup.

Where available, read MCP structuredContent rather than reconstructing results from prose. Check `isError` first; never turn an error into an empty successful result. Exact comparison preserves input order and explicitly marks not-found names. Installation output is a publisher-declared projection; authMode and installCommand are not established. Fields may be absent; do not invent values.

All network calls contain public identifiers or generic keywords only. Hosting may log request bodies, even rejected requests. Respect rate limits; no automated retry loops or bulk retrieval. No assertion that a client can install or execute the listed third-party tools.
