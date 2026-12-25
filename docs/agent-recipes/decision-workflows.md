# Practical agent scenarios: from evidence to action

These source examples use published Index MCP 0.1.19 (local stdio, or the remote endpoint `https://mcp.pc.zp.ua/mcp`) and Coster Local 0.0.11. No actual tool execution or client acceptance is implied. [Setup and request schemas](README.md).

## Scenario 1 — Find an integration for a task

A user asks for a read-only document extraction workflow. Identify must-haves (extraction, read-only scope, deployment/privacy constraints) before sending only generic public keywords. With a configured trusted Index MCP, choose **one** route:

- `index_capabilities({})` then `index_search_mcp_servers` for ordinary purpose discovery if `freeAgentPurposeSearch.enabled` is true.

```json
{"query":"pdf text","limit":5,"offset":0}
```

- Or if the user explicitly requires active publisher records, `index_shortlist_mcp_servers` if `freeAgentStructuredShortlist.enabled` is true.

```json
{"query":"pdf text","limit":5,"offset":0,"filters":{"statuses":["active"],"excludeDeprecated":true}}
```

- Or use `index_full_text_search` (the same nightly catalog in the same order, with ways to run, live checks and quality signals; the tool checks the capability itself).

```json
{"search":"pdf text","limit":5}
```

- If the user already has a server and wants others like it, `index_similar_servers` with its exact name instead of a search.

```json
{"name":"io.github.github/github-mcp-server","limit":5}
```

Choose one of them. A server-side direct HTTPS client is a separate authorized option; [HTTP contract](../../skills/index-mcp-discovery/references/http.md). Stop on error, no automatic fallback.

## Scenario 2 — Compare and prepare a verification handoff

If two to four actual relevant distinct names remain, use `index_compare_mcp_servers` with those exact names, only with applicable `freeAgentExactCompare.enabled` evidence. One candidate needs no comparison. For the leading candidate only, use `index_installation_metadata` when necessary and sidecar `freeAgentInstallationMetadata.enabled` is confirmed via already permitted capability access. A missing flag or result is an evidence gap, not permission to switch transport. No fictional identifiers, pagination or repeat. Bound discovery, compare and installation to one logical call each, plus applicable capability checks. Never dereference returned URLs or run packages.

Decision: mark each must-have declared, missing, conflicting or contradicted. A matching name alone is missing evidence. A declared stdio package does not establish local-only processing. A deprecated record fails a new active-integration requirement. Report exact names and actual observed source/version/freshness, strongest lead, open evidence and next verification question. Use dispositions `ready_for_independent_verification`, `needs_evidence`, `does_not_meet_requirement`. First does not imply verified safety, current uptime or task success. [Worked decision example and ledger](../../skills/index-mcp-discovery/references/decision-workflows.md).

## Scenario 3 — Identify an AI billing review priority

Use the separately configured Coster Local, with explicit owner startup-file selection and approved trusted client (which may forward the minimized summary). Call `coster_local_audit` once with:

```json
{}
```

Read actual status, sources, provider periods and quality flags before comparing observed model-family spending; null is unknown. If partial, choose an evidence correction; if no supported data, stop. If sufficiently covered, identify one cost driver and question. Optional requested period comparison needs separately selected and authorized summarized runs, same provider, matched disjoint duration, scope, coverage, currency and cost basis. Example only: 120000000 vs 150000000 micro-USD corresponds to $120 vs $150, +$30/+25% when comparable, not a savings claim. If coverage is uncertain, mark not comparable. No provider total combination, raw export forwarding, account change, or automatic restart. [Worked audit handoffs](../../skills/coster-local-billing-audit/references/audit-triage.md).

The task ends with a decision or evidence question; any independent verification, installation, cost-data sharing or configuration change requires separately authorized action.
