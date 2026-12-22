# Turn a local audit into a cost-review decision

Use the [local audit contract](local-audit.md) with the owner's chosen inputs and trusted client. These steps create a review handoff, not a pricing estimator. Never request real billing files through a public service.

## Review in order

1. **Coverage gate.** Record status, included/excluded/rejected sources (source indices only), per-provider period, data quality and nullable amounts. `NO_SUPPORTED_DATA`: stop and offer the correct local export instructions. `PARTIAL`: describe what was really observed, identify the missing evidence, and do not represent it as a complete period. Duplicates/exclusions and missing periods are explicit, not assumed zero. Even OK does not prove all billed usage is covered.
2. **Prioritize questions.** For each provider, if cost and model-family spend are present, identify the largest observed family; where token/request measures are present, distinguish volume from cost. An important family with no comparable cost basis or missing measures is an evidence gap. Do not infer rates, caching eligibility or achievable savings from counts alone.
3. **Choose one review action.** If evidence is insufficient, request a corrected owner-selected export; if a family dominates observed spend, ask the owner to inspect its workload, required quality and billing scope; if comparably measured costs change across periods, prioritize reviewing the absolute change and any missing coverage. No model switches, quota changes, new payments or automatic savings claims.

## Optional comparison across two periods

Only if requested and authorized, use summarized snapshots from two separately owner-selected runs of the same local audit (one `coster_local_audit({})` call per startup). The owner must approve retaining/using the prior minimized summary in this trusted client; do not copy raw data or restart/reconfigure automatically. Compare the **same provider**, non-overlapping matched-duration periods, same account/project scope, coverage, currency and cost basis. If any dimension cannot be established, label not comparable; no percentage or extrapolation. Preserve adjustments and nulls; no percent if baseline is zero or negative. Never combine providers into a total. Only compare model families with compatible identities and present costs.

For comparable known values, difference = later actualCostMicroUsd minus earlier actualCostMicroUsd; divide by 1,000,000 for dollars. Percentage = difference / earlier actualCostMicroUsd × 100, when baseline is positive. This is an observed spending change, not a verified saving or price change.

## Worked handoffs — entirely synthetic, not live audit results

**Coverage gap:** a partial result has one included OpenAI source, one rejected source, a known observed USD amount and null requests. Output: partial observed cost and source counts; requests unknown; next ask the owner to select a corrected export and confirm period/scope. No inferred rate, no full-period total.

**Comparable change:** suppose the owner confirms two equal disjoint periods of the same provider, matching scope, coverage and basis; the two audited costs are 120000000 and 150000000 USD micro-units. Report $120 → $150, +$30 (+25%). If a comparable model family shows the largest observed absolute increase, review that family's workload first. Do not claim changing models would save $30. If either period has unestablished coverage/scope, remove the percentage and mark not comparable instead.

## Output decision card

- Provider, period, coverage and status; observed USD and nullable usage.
- Evidence-backed cost driver or explicitly missing evidence.
- If separately authorized and comparable: observed per-provider change with uncertainty; otherwise state why no comparison.
- One specific owner review question and the evidence needed to answer it.
- No financial data leaving the authorized client, no account changes, no verified savings.

For export instructions only, a separately configured Index tool `coster_export_guide` accepts a provider; never pass audit summaries, filenames or account details to it. Coster Local remains separate from Index and the web Full Report.
