# Project Consulting Index

Helps your AI assistant find, compare and set up MCP servers. Ask in plain words, and it searches a daily copy of the official MCP registry (more than 100,000 entries) and tells you what is publicly known about each candidate.

## What you can ask

- "Find MCP servers for working with a PostgreSQL database. Show the best five and any warnings about them."
- "How do I add `io.github.github/github-mcp-server` to Claude Code? Show the configuration, do not run it."
- "What are the alternatives to `io.github.github/github-mcp-server`? Compare the two best ones: packages, settings, license, last release."
- "Which MCP servers were added to the official registry today that work remotely and need no secret?"

## Install

Claude Code:

```
/plugin install project-consulting-index --marketplace ramirkoz/project-consulting-mcp
```

Codex:

```
codex plugin marketplace add ramirkoz/project-consulting-mcp
codex plugin add project-consulting-index@ramirkoz-agent-skills
```

In Claude on the web, on a phone or on the desktop, and in ChatGPT, add the connector itself: [setup guide](https://pc.zp.ua/index/connect/).

Other apps: this folder is a plugin in the open [Agent Plugins](https://agent-plugins.org/) format (`plugin.json`, `mcp.json` and the same skill). Its site lists the [apps that read this format](https://agent-plugins.org/compatible-clients), with a link to the setup steps of each one.

## What is inside

- **A connection to one remote MCP server**, `https://mcp.pc.zp.ua/mcp`, run by Project Consulting. No account, no sign-in, no key, no payment. All its tools only read.
- **One skill**, `find-mcp-server`: which tool answers which question, and how to read the warnings and dates.

The plugin has no hooks, no scripts and no local programs. It installs nothing and changes no settings.

## What the assistant gets for a server

- Name, description, status and version from the official registry.
- Packages, remote addresses and required settings that the publisher declares, and a configuration template for your app with placeholders instead of secrets.
- Our own dated live checks: whether a public address answered an MCP handshake and which tools it listed. The check calls no tools and sends no credentials.
- Published quality checks with a source and a date: deprecated versions, public advisories, license, release date, archived repositories. [Rules and sources](https://pc.zp.ua/index/quality-signals/).

None of this proves that a server is safe, works now or solves your task. Look at the source repository before you install one.

## What is sent

The assistant sends the tool name and its arguments to `https://mcp.pc.zp.ua/mcp`: search words, filters and public server names. Please keep secrets, personal data and private text out of a search. We do not store what you search for, only daily totals. [Privacy](https://pc.zp.ua/index/privacy/) · [Terms](https://pc.zp.ua/index/terms/)

## Limits

All users share the same [request limits](https://pc.zp.ua/index/connect/#limits); an assistant may call several tools at once. The catalog is refreshed once a day, so it can be a day behind the registry.

## Help

[Setup guide and troubleshooting](https://pc.zp.ua/index/connect/) · [Questions and problems](https://github.com/ramirkoz/project-consulting-mcp/issues) · MIT license
