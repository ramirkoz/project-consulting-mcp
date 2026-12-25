# From discovery to an integration decision

This is an agent decision procedure, not another tool reference. Use it when an existing tool cannot satisfy an actual user task. It works with the published [MCP contracts](mcp.md) and [HTTP contracts](http.md); it never authorizes a connection or installation.

## 1. Capture the decision before discovery

Record locally: task, **must-have** requirements, preferences, prohibited data/actions, and what would count as independent verification. For example, for a PDF review workflow: text extraction is a must-have, local stdio is a deployment preference, and document content must not leave the owner-approved environment. Only the public words `pdf text` may be sent to Index. A declared local transport is not evidence that the server itself never uses the network.

Choose exactly one discovery route:

- Specific publisher/status/repository filters explicitly requested: structured shortlist. Do not require an endpoint merely to support stdio.
- Plain task keywords, short answers: `index_search_mcp_servers`.
- A product, a task in words or closed constraints (local or remote, package type, no declared required secret): full-text search.
- Something like one exact server the user already named: `index_similar_servers`. It has [rules of its own](https://pc.zp.ua/index/ranking/#similar).

All of them read the same nightly catalog, the first three in the same [published order](https://pc.zp.ua/index/ranking/).

Use the capability checks in the contracts. In the base response, inspect `freeAgentPurposeSearch.enabled` and `freeAgentStructuredShortlist.enabled` for the applicable route. For sidecar comparison and installation inspect `freeAgentExactCompare.enabled` and `freeAgentInstallationMetadata.enabled` in the authorized sidecar capability response; FTS checks `freeAgentFtsSearch.configured`. Do not assume that the base response contains all sidecar flags. If a needed flag cannot be read using an already permitted interface, omit that operation and record the limitation. Never switch transports automatically.

## 2. Make the shortlist decision

Budget: at most one discovery call (limit 5), one exact comparison (2–4 distinct relevant exact names), and one installation metadata lookup for the leading candidate; at most one base and one sidecar capability read by the agent, as applicable. The FTS MCP implementation performs its own capability check; legacy transport internals may retry a transport exception. These are logical agent call bounds, not HTTP request counts. No agent retry, extra searches or wider query without a new explicit decision; one further page is allowed when the first holds no fitting candidate. Stop on error/rate limiting. If more than four relevant candidates, compare the four most aligned with explicit must-haves; report why the remaining item was not compared. If fewer than two, skip exact compare.

For each candidate, make an evidence ledger:

| Criterion | Evidence to preserve | Decision rule |
| --- | --- | --- |
| Task capability | Actual returned title/description/declared capability | A name or search match alone does not meet a must-have. |
| Publisher status | Actual status, name, source, version if supplied | Deprecated/deleted records do not qualify for a requested new installation; unknown stays unknown. Active is not live health. |
| Deployment | Declared package, version and transport, from exact lookup if needed | Missing declaration is not absence; do not generate install commands. An endpoint is not proof of remote MCP compatibility. |
| Privacy/security | Explicit publisher evidence, version/source conflicts, missing authentication evidence | Never infer safety, local-only processing, permissions, or no auth. |
| Freshness | Actual source run/retrieval/freshness and historical evidence separately | Historical reachability is not current uptime. Preserve contradictory versions/dates; do not combine records into a fictional consistent card. |

For every must-have mark `declared`, `missing`, `conflicting`, or `contradicted`. These are agent-side annotations, not API fields. Disposition:
- **does_not_meet_requirement**: a must-have is contradicted, or the user excludes the returned status.
- **needs_evidence**: a must-have has missing/conflicting metadata or a required route could not be used.
- **ready_for_independent_verification**: relevant declarations align with all must-haves; no independent execution/security/uptime verification is implied.

Prefer aligned candidates, then unresolved candidates; never rank an explicit contradiction above a potentially suitable one. Report ties as ties, do not invent a numerical score. A missing exact comparison entry stays missing (not an invented server or proof of removal). If none meet the decision threshold, return the gap and stop rather than suggesting package execution.

## 3. Produce an actionable handoff

Return the user task, public terms, exact candidate names, evidence/source/freshness if present, criterion statuses and disposition. Name the next independent verification needed (official current package/repo, license, data flow, permissions, client/transport compatibility, authentication and required task behavior). Do not fetch publisher-returned URLs, start packages, send credentials or open connections as a follow-up to discovery. A separate owner approval and appropriate isolated environment are required for those actions.

### Worked decision — illustrative, not returned data

User wants PDF text extraction in a local stdio workflow, read-only documents, no transfer outside an approved environment.

| Illustrative record | Observed declaration (fictional) | Decision |
| --- | --- | --- |
| Candidate A | Active; description says PDF extraction; declared stdio package; network behavior unknown | needs_evidence — local stdio does not establish document privacy. Verify data flow and read-only scope independently. |
| Candidate B | Deprecated; description says PDF extraction | does_not_meet_requirement when new active integration is required. |
| Candidate C | Active; only title matches PDF; comparison version conflicts | needs_evidence — obtain official current version and evidence of extraction. |

Expected handoff: A is the strongest lead, C unresolved, B excluded. No candidate is ready for independent verification on **all** must-haves yet. Ask the owner whether to authorize independent source review of A; no package started, no document sent. These labels are not real server names; never pass them to a tool.
