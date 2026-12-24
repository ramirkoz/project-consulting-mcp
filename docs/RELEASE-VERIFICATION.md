# Public release verification

Recorded on 2026-12-24. These are the SHA-256 digests of the exact accepted npm archives whose public readback and corresponding MCP Registry entries were confirmed by the release operator. The checks below let a consumer independently compare the downloaded bytes. They do not establish a cryptographic build provenance attestation, a security audit, reproducibility, or current service availability.

| Package | Accepted archive SHA-256 |
| --- | --- |
| [@ramirkoz/project-consulting-mcp@0.1.10](https://www.npmjs.com/package/@ramirkoz/project-consulting-mcp/v/0.1.10) | `59a815ac3bede91738fd14395f13a5cd31740f3b84751a1250ab6cc007858d51` |
| [@ramirkoz/coster-local@0.0.11](https://www.npmjs.com/package/@ramirkoz/coster-local/v/0.0.11) | `82e480655bf08cadfe61aa2a0674d0f4b7f7502ad96bfd24291e0b31970c695f` |

Official MCP Registry records: [Index 0.1.10](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.ramirkoz%2Fproject-consulting/versions/0.1.10) and [Coster Local 0.0.11](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.ramirkoz%2Fcoster-local/versions/0.0.11). The [developer documentation](https://pc.zp.ua/developers/) describes the two distinct interfaces.

## Verify without installing or executing a package

In a private temporary directory, using Bash, npm CLI, curl and sha256sum:

```bash
set -euo pipefail
umask 077
work=$(mktemp -d)
cd "$work"
npm view @ramirkoz/project-consulting-mcp@0.1.10 dist.integrity \
  --registry=https://registry.npmjs.org/
npm view @ramirkoz/coster-local@0.0.11 dist.integrity \
  --registry=https://registry.npmjs.org/

index_url=$(npm view @ramirkoz/project-consulting-mcp@0.1.10 dist.tarball \
  --registry=https://registry.npmjs.org/)
coster_url=$(npm view @ramirkoz/coster-local@0.0.11 dist.tarball \
  --registry=https://registry.npmjs.org/)
case "$index_url" in https://registry.npmjs.org/*) ;; *) exit 1 ;; esac
case "$coster_url" in https://registry.npmjs.org/*) ;; *) exit 1 ;; esac
curl --fail --silent --show-error --proto '=https' --max-time 60 \
  "$index_url" -o index.tgz
curl --fail --silent --show-error --proto '=https' --max-time 60 \
  "$coster_url" -o coster-local.tgz
printf '%s  %s\n' \
  59a815ac3bede91738fd14395f13a5cd31740f3b84751a1250ab6cc007858d51 index.tgz \
  82e480655bf08cadfe61aa2a0674d0f4b7f7502ad96bfd24291e0b31970c695f coster-local.tgz \
  | sha256sum -c -
```

Expected: two OK lines. Stop if the verification fails. This example downloads files but does not extract or run the packages. It intentionally does not use npm publish, npm install, or a build workflow. The registry-provided dist.integrity is separately displayed for inspection; it is not the comparison SHA-256.

For Index the public source release commit is documented in the [README](../README.md). The npm archive digest is an artifact identity check, not proof that a particular source tree was built by a trusted CI runner. For more about signed provenance, see [npm documentation](https://docs.npmjs.com/generating-provenance-statements/). Do not assume provenance is present based on this page. Report suspected mismatches using the [security policy](../SECURITY.md), without publishing sensitive data.

## Українською

Контрольні суми вище ідентифікують прийняті архіви двох публічних випусків. Команди завантажують архіви з офіційного npm Registry та порівнюють їхні SHA-256 без встановлення або запуску пакетів. У разі невідповідності припиніть перевірку та повідомте розробника відповідно до політики безпеки. Це не атестація походження збірки, не аудит безпеки і не підтвердження працездатності сторонніх сервісів.

## Future provenance preparation

See [the staged Index npm provenance protocol](NPM-PROVENANCE-PREPARATION.md) for an inert future-release design. It does not attest any already published version or authorize publishing; the original archive evidence above is unchanged.
