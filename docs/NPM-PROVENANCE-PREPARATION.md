# How Index releases are published

Since 0.1.12 (25 December 2026) the npm package `@ramirkoz/project-consulting-mcp` and its Official MCP Registry entry are published by one GitHub workflow, [publish.yml](../.github/workflows/publish.yml). The maintainer starts it by hand for a version that is already merged to `main`. Nothing is published on a push, a tag or a pull request.

## What the workflow checks before it publishes

- The run is on `main` of this repository and the version is not on npm yet.
- [release-check.mjs](../scripts/release-check.mjs): the same version in `package.json`, `package-lock.json`, `server.json`, the sources and both READMEs, and only the intended files in the package.
- Every test passes on dependencies installed from the lock file, without install scripts.

## How it signs in

- **npm:** [trusted publishing](https://docs.npmjs.com/trusted-publishers/). GitHub signs in for that one run, so no npm token is stored anywhere. npm adds a signed build provenance statement that names this repository, the commit and the workflow.
- **Official MCP Registry:** the GitHub sign-in of the same run. The Registry limits it to names under `io.github.ramirkoz/`. The publisher program is pinned by its checksum.
- Third-party actions are pinned by full commit hash.

## Check the provenance

The [npm page](https://www.npmjs.com/package/@ramirkoz/project-consulting-mcp) shows the commit and the workflow under "Provenance". From the command line, in a project that has the package installed:

```bash
npm audit signatures
```

Provenance proves where the package was built and from which commit. It is not a security, quality or privacy audit.

Versions up to 0.1.11 were published without provenance, and Coster Local has no public source repository, so it has none either. Their archive digests are in [release verification](RELEASE-VERIFICATION.md).
