# Agent-native integrations

- [OpenAPI 3.1: Index full-text HTTP](openapi/index-agent-fts.openapi.json) — import into a compatible non-browser HTTP agent client. Check capabilities before calling search. No credentials. Do not use private or sensitive query text. The provider may log request contents. Results are bounded candidate metadata, not verified installations or task success. This is not a remote MCP endpoint.
- [Portable Agent Plugin manifest](../plugin.json) — packages the two existing [Agent Skills](../skills/README.md) without automatic MCP configuration, hooks or execution.
- [Claude Code plugin manifest](../.claude-plugin/plugin.json) and [repository marketplace](../.claude-plugin/marketplace.json). In a compatible Claude Code client, explicitly add the repository and install the skills:

```sh
claude plugin marketplace add ramirkoz/project-consulting-mcp
claude plugin install project-consulting-agent-tools@ramirkoz-agent-skills
```

The source manifests are provided for integration; client installation has not been validated here. No third-party marketplace listing or approval is claimed. The separate published MCP package is 0.1.7 and provides `index_full_text_search` through explicitly configured local stdio. Installing these skills does not install or launch MCP servers, read financial files, grant permissions or upload data. Follow the skills' explicit authorization and local-data boundaries.
