---
name: coster-local-billing-audit
description: Turn owner-selected local AI API billing CSV or JSON exports into evidence-led cost review, coverage-gap triage and optional like-for-like period comparison. Use for OpenAI, OpenRouter, Anthropic or Google Gemini cost questions, model family spend and observed changes. With the local CLI it also estimates and compares selected Claude Code and Codex sessions. Does not upload files, verify savings or create a web Full Report.
license: MIT
compatibility: Local trusted MCP client with Coster Local 0.0.13, or authorized local CLI with Node.js 24+. Owner-selected CSV/JSON only. An installation may need network access; the audit implementation does not make network requests.
metadata:
  author: ramirkoz
  version: "1.11"
  package-version: "0.0.13"
---

# Audit AI API costs locally

Coster Local is a separate free stdio MCP server and CLI. The owner chooses the billing files before the server starts. The tool does not accept paths or read additional files. Do not confuse it with the Index MCP 0.1.21 static export guide or with the separate browser Coster Full Report.

## Procedure

1. Confirm that the request actually concerns supported billing exports and that the owner authorizes the selected local files and their financial summary being available to this trusted client. Do not search folders, enumerate files, infer file paths, read raw export contents into the model context, or upload them. Explain that the MCP client may forward the financial summary to a model provider; local audit processing does not guarantee local-only model processing.
2. If Coster Local is already configured with the intended owner-selected files, call `coster_local_audit` with exactly `{}`, or with `{"budgetUsd": N}` when the owner gives a budget in USD (since 0.0.7). The result is a fixed snapshot; repeated calls do not refresh it. If files are missing, outdated, or the intended selection is uncertain, ask the owner to configure/restart the local server. Never pass paths to the tool or silently change the startup configuration.
3. If stdio MCP is unavailable but the owner explicitly permits local CLI use, follow [the CLI and MCP reference](references/local-audit.md) on the owner's device with only the specified files. Do not invoke a remote shell or upload files to get around environment restrictions. If no local execution is possible, offer setup instructions, not a fabricated audit.
4. Inspect `status`, source statuses, provider summaries and quality flags. Keep providers separate and show periods. Convert USD micro-units to dollars exactly (divide by 1,000,000); treat null amounts/counts as unknown, not zero. Report duplicates/exclusions and partial coverage before discussing opportunities.
5. Summarize the largest model families by observed spending where available, usage/caching metrics that are present, and concrete follow-up questions. Treat `savingsStatus` as an observation from the audit, not proof of achievable savings. Do not invent prices, merge provider totals, estimate savings without evidence, or automatically change models, quotas or account settings.
6. Use the [audit triage and worked handoffs](references/audit-triage.md) to choose one next action: correct evidence, inspect a cost driver, or review a comparable change. Compare periods only on explicit request and approved summarized context from separate owner-selected runs, after matching provider, non-overlapping duration, scope, coverage, currency and basis. If noncomparable, do not calculate a percentage. No automatic restart or account change.
7. If `PARTIAL` or `NO_SUPPORTED_DATA`, clearly flag the missing evidence. Ask the owner to supply the correct export through the same local selection workflow if needed. The Index MCP `coster_export_guide` can offer static export instructions when already available; it cannot inspect files.

## Session logs, projects and API charges (CLI only)

Since 0.0.12 and 0.0.13 the local CLI has three more commands. They are not MCP tools. Use them only when the owner names the files and allows the CLI; the commands are in [the CLI reference](references/local-audit.md).

- `session`: tokens of one completed Claude Code or Codex session log, and a cost estimate only from rates that the owner gives.
- `projects`: up to eight logs, each with an alias `P1` to `P99` and a day that the owner assigns. Only projects with a complete estimate are ranked.
- `billing`: one daily USD cost CSV of OpenAI or Anthropic against the session logs. Start with `review`. Use `api` only when the owner confirms the same account, complete UTC days and no other traffic. `NOT_COMPARABLE` is a valid answer, not an error.

Do not look for session logs, do not guess rates, do not call an estimate a payment, and do not assign a payment to a session or project.

## Output

- Audit status and coverage: sources included, excluded, rejected; evidence limits.
- Per-provider period, actual observed costs (USD), requests/tokens if available, leading model families.
- If a budget was given: each provider's `WITHIN`, `EXCEEDED` or `UNKNOWN` status against the same limit. `UNKNOWN` means there is no billed total, not that spending is within budget. Since 0.0.8 also report the `pace` (`ON_TRACK`, `AT_RISK`, `PROJECTED_TO_EXCEED`) and the projected month-end total, and say that the projection is an estimate. Since 0.0.9, name the price date from `prices.snapshot` when you mention possible savings.
- Together AI cost analytics CSV (since 0.0.11): billed amounts by line item and day only. Requests and tokens are not derived from it, so do not report them as zero usage.
- Fireworks AI usage costs CSV (since 0.0.11): rated subtotals by model and day, not the invoice. No tokens; account, user and key ids are never returned.
- `listPrice` per provider (since 0.0.10): how many billed models match, are below or are above the list prices of the billing period. Below list can mean batch pricing, discounts or credits; above list can mean priority tiers, long context or taxes. Tell the owner to check the invoice; never call it an overcharge.
- Quality and coverage caveats; data-backed review opportunities, not verified financial savings.
- If requested and comparable, observed per-provider change; otherwise explain why no comparison.
- Next action for the owner, with no account or billing changes made automatically.

Never send billing data, financial summaries or private file paths to Index discovery, public services, telemetry or an unapproved third party. This skill does not request research consent, create reports on a website, initiate payments, or grant any new data access.

## Setup and references

- [Owner-selected MCP configuration example](assets/mcp-config.example.json) — replace placeholder locally before startup; do not commit actual paths.
- [Audit triage and worked handoffs](references/audit-triage.md)
- [Local audit contract and CLI](references/local-audit.md)
- [Declarative workflow example](assets/workflow.json)
- [Official Coster Local documentation](https://pc.zp.ua/developers/en/#coster-local-mcp) · [UK documentation](https://pc.zp.ua/developers/uk/#coster-local-mcp) · [Registry record](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.ramirkoz%2Fcoster-local/versions/0.0.13)
