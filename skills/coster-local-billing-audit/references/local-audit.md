# Coster Local 0.0.13

Published package: [@ramirkoz/coster-local@0.0.13](https://www.npmjs.com/package/@ramirkoz/coster-local/v/0.0.13), MIT, Node.js 24+. Supports recognized UTF-8 CSV/JSON billing exports from OpenAI, OpenRouter, Anthropic and Google Gemini, and, since 0.0.3, AI service rows from FOCUS 1.x cloud billing exports under closed labels such as `Amazon Bedrock (FOCUS)` (any other service appears as `Other AI service (FOCUS)`), and, since 0.0.4, partner and open models billed through Vertex AI in the Google Cloud billing export under one closed label, `Vertex AI partner and open models`, and, since 0.0.5, the DeepSeek Platform monthly usage export (usage and cost CSV files), and, since 0.0.6, the xAI account usage CSV (public examples cover Grok products). Since 0.0.7, pass `budgetUsd` (CLI: `--budget-usd=N`; exit code 3 when a provider is over) to get a per-provider `WITHIN`, `EXCEEDED` or `UNKNOWN` status against one limit; never add provider totals together. Since 0.0.8, a provider with daily rows from the first day of the month also carries `projection` (the month-end total with a low/high range), and the budget's `pace` says whether the month will fit. Since 0.0.9, `prices.snapshot` is the date the price catalog was checked; savings screens use list prices in force on the audit day. Up to 16 regular files, 4 MiB each, 16 MiB total; no ZIP. Coverage depends on the exact export. Package installation may access the network; the audit implementation itself does not. A trusted client receives exact summaries and may forward them to a model provider.

## Local stdio

Owner-selected example:

```json
{"mcpServers":{"coster-local":{"command":"npx","args":["-y","@ramirkoz/coster-local@0.0.13","--file=/absolute/path/export.csv"]}}}
```

Replace the path **before startup**. Check client documentation for the configuration format. CLI/MCP configuration and package installation require owner approval. The one tool `coster_local_audit` accepts only `{}`. It returns the fixed startup selection without rereading or accepting new paths. For a different file selection, the owner restarts the configured server.

## Result contract

Read the actual response, not a synthetic example. The published local MCP contract includes:
- `schemaVersion`: `coster-local-audit-v1`
- `status`: OK, PARTIAL, or NO_SUPPORTED_DATA
- `sources`: sourceIndex, provider when recognized, source status (included, excluded_duplicate, excluded_unrecognized, rejected), and optional reason
- `providers`: per-provider USD actualCostMicroUsd, period (start/end), requests, input/output/cached/cache-write/reasoning-token counts if known, modelFamilies with spendMicroUsd and usage, dataQualityFlags, otherQualityFlagCount, savingsStatus (FOUND, NONE_IN_CLASS, INSUFFICIENT_DATA)
- `limitations`: provider totals not combined, format-dependent coverage, savings not verified, no Full Report

Amounts are integer USD micro-units or null; divide by 1,000,000 for dollars and preserve adjustments and missing values. Null never means zero. Summarize providers separately, handle periods and coverage before comparison. Do not recalculate costs from unsupported assumptions or claim that pricing suggestions are proven savings.

## Authorized local CLI

If the owner explicitly selects files and allows the local CLI, install the pinned package in an appropriate local working directory, not on a remote shared service:

```bash
npm install --ignore-scripts --no-audit --no-fund @ramirkoz/coster-local@0.0.13
node node_modules/@ramirkoz/coster-local/local-coster/bin-cli.mjs audit -- /absolute/path/export.csv
```

The placeholder is not a real path. Do not automatically run the commands, inspect unrelated files or send the output outside the authorized context. CLI result may contain financial details; consume only what the user authorized. Non-OK status is not a successful complete audit. If the client cannot keep the required data boundary, stop and provide setup guidance instead.

## Session logs, projects and API charges

These commands are CLI only. The owner names every file; the CLI does not look for logs. Rates are USD per million tokens of uncached input, cache reads, cache writes and output, in this order, and come from the owner.

```bash
node node_modules/@ramirkoz/coster-local/local-coster/bin-cli.mjs session en claude --rates=1,2,3,4 -- /absolute/path/claude.jsonl
node node_modules/@ramirkoz/coster-local/local-coster/bin-cli.mjs projects en claude P1 2026-12-10 1,2,3,4 /absolute/path/claude.jsonl codex P2 2026-12-10 1,2,3,4 /absolute/path/codex.jsonl
node node_modules/@ramirkoz/coster-local/local-coster/bin-cli.mjs billing json codex review /absolute/path/openai.csv 1,2,3,4 /absolute/path/codex.jsonl
```

The numbers above are examples, not real rates. `en` can be `uk`; `projects` and `billing` also take `json`. One session per file, up to 4 MiB; up to eight files and 8 MiB together; the cost CSV up to 1 MiB with whole UTC days in USD. Use `-` for unknown rates in `projects`: such a project stays out of the ranking. In `billing`, `review` never claims comparability; `api` needs the owner's confirmation of the same account, complete UTC days and no other traffic; `subscription` and `credits` name other funding. Exit code 0 includes a valid `NOT_COMPARABLE` report, so read `status` and `issues` before using a difference. A valid but shortened log can undercount. Estimates leave out subscription terms, credits, taxes and discounts.

No Full Report, ResearchBundle upload, automatic research consent, remote MCP or payments. Do not publish actual summaries or raw files as examples. For setup/limits: [official documentation](https://pc.zp.ua/developers/en/#coster-local-mcp).

Since 0.0.11 the Together AI cost analytics CSV (`Date`, `Line Item`, `Dimensions`, `Quantity`, `Unit Price (USD)`, `Amount (USD)`) is read for billed amounts by line item and day; token counts are not derived because the unit of `Quantity` is not documented. The Fireworks AI usage costs CSV (`account_id`, `date`, `group_by_dimension`, `group_by_value`, `subtotal_usd`, `currency`) gives rated subtotals by model and day, not the invoice; it has no token counts, and account, user and API key ids are never returned. 0.0.11 also reads Google Cloud Cost Table exports whose cost column is headed "Cost (USD)"; earlier versions returned no Gemini or Vertex partner total for them. Without request counts, a model whose input passes its long-context threshold is counted in `withinRange`, not priced at the long-context rate alone.

Since 0.0.10 each provider also has `listPrice` (`checked`, `matches`, `withinRange`, `belowList`, `aboveList`, `noListPrice`): counts of billed models compared with the list prices of the billing period. Model names are never returned. A gap is a reason to check the invoice, not proof of an overcharge.
