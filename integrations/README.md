# Agent-native integrations

- [OpenAPI 3.1: Index HTTP](openapi/index-agent-fts.openapi.json), full-text search, servers like a given one, the facts of one server, the servers of one topic and a feed of its new ones — import into a compatible non-browser HTTP agent client. Check capabilities before the first call. No credentials. Do not use private or sensitive query text. The provider may log request contents. Results are bounded candidate metadata, not verified installations or task success. This is not a remote MCP endpoint.
- [Portable Agent Plugin manifest](../plugin.json) — packages the two existing [Agent Skills](../skills/README.md) without automatic MCP configuration, hooks or execution.
- [Claude Code plugin manifest](../.claude-plugin/plugin.json) and [repository marketplace](../.claude-plugin/marketplace.json) with two plugins: `project-consulting-agent-tools` (the skills) and [`project-consulting-index`](../plugins/project-consulting-index/README.md) (the remote Index connector with one skill). Claude Code and Codex read the same marketplace:

```sh
claude plugin marketplace add ramirkoz/project-consulting-mcp
claude plugin install project-consulting-agent-tools@ramirkoz-agent-skills
```

```sh
codex plugin marketplace add ramirkoz/project-consulting-mcp
codex plugin add project-consulting-index@ramirkoz-agent-skills
```

Installation was tried on 25 December 2026 with Codex 0.155.1 and with the validator of Claude Code. The published [MCP package](../README.md) runs the same Index tools locally over stdio and is configured separately. Installing `project-consulting-agent-tools` does not install or launch MCP servers, read financial files, grant permissions or upload data. Follow the skills' explicit authorization and local-data boundaries.
