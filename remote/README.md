# Remote MCP endpoint

`https://mcp.pc.zp.ua/mcp` serves the same read-only Project Consulting Index tools as the local package, plus `search`
and `fetch` in the shape ChatGPT connectors expect. No sign-in, no sessions, no file access.

- Transport: MCP Streamable HTTP, stateless, JSON responses only (POST `/mcp`; GET returns 405).
- Protocol: 2025-era clients (`initialize`) and 2026-07-28 clients.
- Finding the endpoint without a manual: `GET /mcp/server-card` is the MCP Server Card (SEP-2127: name, version, address,
  protocol versions), and `GET /.well-known/ai-catalog.json` lists it for clients that know only the host. Both are
  answered from memory, with `ETag`, one hour of caching and open CORS, and take no place in the line below. The texts
  are in `documents.mjs`; a test asks the endpoint in every protocol version the card names.
- Tools: `search`, `fetch`, `index_full_text_search`, `index_search_mcp_servers`, `index_shortlist_mcp_servers`,
  `index_compare_mcp_servers`, `index_installation_metadata`, `index_capabilities`, `index_catalog_changes`,
  `index_similar_servers`, `coster_export_guide`, `project_consulting_discover`. All are read-only and titled.
- Limits for the whole endpoint: 600 requests per minute, 200 calls to the Index API per minute, 8 requests at the same
  time. The next 12 wait in line for up to 6 s; more than that get HTTP 429 with `retry-after`. 16 KiB request body, 25 s
  per request. The numbers are in `gate.mjs` and `http-adapter.mjs`, with the reasons for them.
- Results are dated publisher metadata, not proof of safety, uptime or task success.
- Privacy: send public identifiers and generic keywords only. Origin, Authorization and Cookie headers are ignored and
  never forwarded. What is received and kept: https://pc.zp.ua/index/privacy/

Layout: `bootstrap.cjs` (Passenger startup file) loads `app.mjs`, which opens the shared admission gate and listens.
`private-way.mjs` asks the Index API of the same hosting account through a Unix socket instead of the public address, and
falls back to the public address by itself.
The operator creates the gate state directory once; the app never creates or repairs it. Tests: `npm test`.
