# Public release verification

Recorded on 2026-12-31. These are the SHA-256 digests of the exact accepted npm archives whose public readback and corresponding MCP Registry entries were confirmed by the release operator. The checks below let a consumer independently compare the downloaded bytes. They do not establish a cryptographic build provenance attestation, a security audit, reproducibility, or current service availability.

| Package | Accepted archive SHA-256 |
| --- | --- |
| [@ramirkoz/project-consulting-mcp@0.1.21](https://www.npmjs.com/package/@ramirkoz/project-consulting-mcp/v/0.1.21) | `8ac506027e978c4078c40050d358ea2a40ed59c48b4feaad8df1fa0f96c3dbe3` |
| [@ramirkoz/coster-local@0.0.13](https://www.npmjs.com/package/@ramirkoz/coster-local/v/0.0.13) | `23020233d265f4177b75a4af44b7072c9f8dd8c4f7e637ca813bd384dcd66597` |

Official MCP Registry records: [Index 0.1.21](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.ramirkoz%2Fproject-consulting/versions/0.1.21) and [Coster Local 0.0.13](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.ramirkoz%2Fcoster-local/versions/0.0.13). The [developer documentation](https://pc.zp.ua/developers/) describes the two distinct interfaces.

## Verify without installing or executing a package

In a private temporary directory, using Bash, npm CLI, curl and sha256sum:

```bash
set -euo pipefail
umask 077
work=$(mktemp -d)
cd "$work"
npm view @ramirkoz/project-consulting-mcp@0.1.21 dist.integrity \
  --registry=https://registry.npmjs.org/
npm view @ramirkoz/coster-local@0.0.13 dist.integrity \
  --registry=https://registry.npmjs.org/

index_url=$(npm view @ramirkoz/project-consulting-mcp@0.1.21 dist.tarball \
  --registry=https://registry.npmjs.org/)
coster_url=$(npm view @ramirkoz/coster-local@0.0.13 dist.tarball \
  --registry=https://registry.npmjs.org/)
case "$index_url" in https://registry.npmjs.org/*) ;; *) exit 1 ;; esac
case "$coster_url" in https://registry.npmjs.org/*) ;; *) exit 1 ;; esac
curl --fail --silent --show-error --proto '=https' --max-time 60 \
  "$index_url" -o index.tgz
curl --fail --silent --show-error --proto '=https' --max-time 60 \
  "$coster_url" -o coster-local.tgz
printf '%s  %s\n' \
  8ac506027e978c4078c40050d358ea2a40ed59c48b4feaad8df1fa0f96c3dbe3 index.tgz \
  23020233d265f4177b75a4af44b7072c9f8dd8c4f7e637ca813bd384dcd66597 coster-local.tgz \
  | sha256sum -c -
```

Expected: two OK lines. Stop if the verification fails. This example downloads files but does not extract or run the packages. It intentionally does not use npm publish, npm install, or a build workflow. The registry-provided dist.integrity is separately displayed for inspection; it is not the comparison SHA-256.

For Index the public source release commit is documented in the [README](../README.md). The npm archive digest is an artifact identity check. Index 0.1.12 and later also carry npm's signed build provenance, which names the commit and the workflow: see [how Index releases are published](NPM-PROVENANCE-PREPARATION.md). Earlier versions and Coster Local have no provenance. Report suspected mismatches using the [security policy](../SECURITY.md), without publishing sensitive data.

## Українською

Контрольні суми вище ідентифікують прийняті архіви двох публічних випусків. Команди завантажують архіви з офіційного npm Registry та порівнюють їхні SHA-256 без встановлення або запуску пакетів. У разі невідповідності припиніть перевірку та повідомте розробника відповідно до політики безпеки. Для Index 0.1.12 і новіших версій npm також зберігає підписане підтвердження, з якого коміту і яким процесом зібрано пакет. Це не аудит безпеки і не підтвердження працездатності сторонніх сервісів.
