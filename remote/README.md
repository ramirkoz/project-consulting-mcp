# Remote MCP endpoint

`https://mcp.pc.zp.ua/mcp` serves the same read-only Project Consulting Index tools as the local package, plus `search`
and `fetch` in the shape ChatGPT connectors expect. No sign-in, no sessions, no file access.

- Transport: MCP Streamable HTTP, stateless, JSON responses only (POST `/mcp`; GET returns 405).
- Protocol: 2025-era clients (`initialize`) and 2026-07-28 clients.
- Tools: `search`, `fetch`, `index_full_text_search`, `index_search_mcp_servers`, `index_shortlist_mcp_servers`,
  `index_compare_mcp_servers`, `index_installation_metadata`, `index_capabilities`, `index_catalog_changes`,
  `coster_export_guide`, `project_consulting_discover`. All are read-only and titled.
- Limits: 16 KiB request body, at most 4 concurrent requests and 120 requests per minute for the whole endpoint,
  25 s per request. Results are dated publisher metadata, not proof of safety, uptime or task success.
- Privacy: send public identifiers and generic keywords only. Origin, Authorization and Cookie headers are ignored and
  never forwarded. The hosting keeps standard web server access logs.

Layout: `bootstrap.cjs` (Passenger startup file) loads `app.mjs`, which opens the shared admission gate and listens.
The operator creates the gate state directory once; the app never creates or repairs it. Tests: `npm test`.
