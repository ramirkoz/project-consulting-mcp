# Agent Integration Kit

Two reusable [Agent Skills](https://agentskills.io/specification) for working with existing free Index and Coster Local interfaces. Each folder packages task-driven decision procedures, worked illustrative handoffs, precise request contracts, a pinned MCP configuration example and a declarative workflow. Neither skill installs software automatically, claims client compatibility, adds telemetry or changes package versions.

| Skill | Use when | Files |
| --- | --- | --- |
| [index-mcp-discovery](index-mcp-discovery/SKILL.md) | Find MCP servers for a task, shortlist, compare exact names and inspect installation declarations; [decision workflow](index-mcp-discovery/references/decision-workflows.md) | [Configuration](index-mcp-discovery/assets/mcp-config.example.json) · [Workflow](index-mcp-discovery/assets/workflow.json) |
| [coster-local-billing-audit](coster-local-billing-audit/SKILL.md) | Audit owner-selected local AI billing exports and explain cost evidence; [audit triage](coster-local-billing-audit/references/audit-triage.md) | [Configuration](coster-local-billing-audit/assets/mcp-config.example.json) · [Workflow](coster-local-billing-audit/assets/workflow.json) |

For Claude Code there is also a small [plugin](../plugins/project-consulting-index/README.md): the remote Index connector and one skill, `/plugin install project-consulting-index --marketplace ramirkoz/project-consulting-mcp`.

## Integrate in an agent

1. Review the complete skill folder and license.
2. Copy the desired folder (including references and assets) into a skill directory supported by your actual agent client. Consult that client's current installation instructions. No specific client acceptance is claimed.
3. If using MCP, configure the pinned server independently with explicit owner approval; example config is not an auto-installer. For Index, the authorized server-side direct HTTP route is a separate option. For Coster, choose the real local file before startup and use a trusted client.
4. Invoke a relevant task. For example: "Find MCP servers suitable for browser automation, compare actual candidates and explain what is unverified" or "Summarize spending from the owner-selected local AI API billing export, keeping providers separate."
5. Read actual outputs. Do not execute third-party tools or publish financial data from discovery/audit as an implicit follow-up.

Machine-readable inventory: [catalog.json](catalog.json). The workflow files use a project-specific descriptive format; adapt them to the actual orchestrator after its schema and consent model have been checked. They are not import-ready n8n, LangGraph or other framework packages. Skill versions describe this source tree, not an updated published GitHub release or npm package. Illustrative examples are not real outputs; external agent-client and directory acceptance remains unverified.

[Developer documentation (EN)](https://pc.zp.ua/developers/en/) · [Документація (UA)](https://pc.zp.ua/developers/uk/) · [Capabilities](https://pc.zp.ua/capabilities.json) · [Live Index Agent capabilities](https://pc.zp.ua/index-agent/v1/capabilities).
