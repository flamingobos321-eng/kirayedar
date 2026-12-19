# Dependency security and release decision

Reviewed 2026-10-28. This is an exposure assessment, not a clean-scan claim or permission to publish.

## Current findings

The latest full dependency audit still reports **one high, one moderate and one
low finding**. Package-version scanners do not account for the local backports
and bounded Expo mitigation below. No advisory is suppressed, no package version
is relabelled, and no firewall/release-age restriction is bypassed.

| Package / advisory | Actual exposure | Treatment and remaining decision |
| --- | --- | --- |
| Zod 3.25.76 / GHSA-mrhx-c7xc-m3w5 | Retained by Expo CLI 57.0.32. Its development-tools plugin schemas validate plugin descriptions, command parameters and output arrays. It is not the API's tenant, billing or management validator. This project currently discovers **zero** development-tool plugins. | A tracked, consumer-tested CLI patch now preflights both exported schemas before Zod 3 collection parsing and bounds output accumulation before JSON parsing. Zod 3's contract is preserved; this is not a global validator override or a claim that its package version is fixed. The high version finding stays visible. No patched Zod 3 release was found; current CLI 57.0.32 and inspected 58.1.16 both require Zod 3. Residual tooling risk requires explicit owner review. |
| decode-uri-component 0.2.2 / GHSA-vcc3-ghjq-m6fr | Runtime: Expo Router's query-string 7 decoder processes navigation/deep-link query strings. Malformed input can reach it without a tenant API request, so HTTP body limits alone do not fix it. | A pnpm patch replaces the recursive fallback with bounded UTF-8 sequence scanning, adapting the 0.5.0 approach while preserving its callable CommonJS export, tolerant decoding, plus signs and replacement-character behaviour. Package 0.5.0 is ESM; query-string 10 is ESM and requires Node 22. Neither is globally forced into Expo. The package-version finding remains visible pending an upstream-compatible replacement. |
| deepmerge 4.3.1 / GHSA-gcqx-w48m-w2h4 | Expo configuration/prebuild/Metro tooling merges project configuration. It is not used by our Express tenant/payment handlers. Attacker-controlled project/plugin configuration must still be considered unsafe. | A pnpm patch rejects `__proto__`, `constructor` and `prototype` on both source and target copying, including nested merges. It covers the package source plus published CJS/UMD entry points. Normal arrays, nested records and custom merging are regression-tested. Latest inspected deepmerge is still 4.3.1; no patched upstream release was available. The version finding remains visible. |
| node-forge 1.4.1 | Expo signing/build tooling; no longer in the audit findings. | Preserve the compatible patched version already installed. Do not revert to the older version mentioned in the initial audit. |

## Validation behaviour owners should know

- Zod 4 is a major validation upgrade, not a schema/data migration. No database columns, tenant records, package prices or stored subscriptions are changed.
- Generated UUID checks now enforce valid UUID versions/variants more strictly. Malformed UUID-shaped strings previously accepted by Zod 3 may return a validation error. Actual valid UUIDs remain accepted.
- Integers must be finite, integral and safely representable. Numeric strings are not silently accepted as rent/payment amounts. Existing monetary minimums/maximums remain enforced.
- Tenant defaults, zero deposits, optional/null property links and unknown-field stripping are retained. Unknown fields cannot assign an account owner or change tenant ownership.
- API request-body limits, account-aware rate limits and generic validation errors remain in place. Do not relax those to accommodate a failing client.
- The unused Zod-3-only error formatter was removed from the mobile development dependencies. React type definitions are aligned to one compatible type identity; runtime React/Expo versions were not upgraded.

## Local patch maintenance

### Expo legacy-schema mitigation and exposure

`patches/@expo__cli@57.0.32.patch` is deliberately scoped to development-tool
metadata/output, the CLI's legacy collection-validation surface. It wraps `PluginSchema`
and `DevToolsPluginOutputSchema` with a fatal preprocessor: arrays over 1,024,
more than 4,096 visited nodes, depth over 8, more than 128 object keys, strings
over 32,768 characters or more than 1,048,576 aggregate characters are rejected
before legacy validation. Cycles and accessor-bearing input are rejected;
ordinary optional undefined fields, unknown-field stripping and readonly
environment arrays retain their normal contract.

Output collection additionally rejects chunks over 256 KiB **before JSON
parsing**, caps total text at 1 MiB characters, chunks at 256 and records at
4,096 (plus one truncation notice). Repeated empty chunks cannot bypass the
limit. This replaces the former V8-maximum-string limit, which was not a useful
operational memory boundary. Oversized metadata/output is intentionally rejected
or truncated; trusted plugin authors must paginate or write larger output to
files. Normal text, image and audio output remains supported.

The other CLI Zod import, `createMCPDevToolsExtensionSchema`, builds a strict
object of scalar command arguments from already validated metadata, not an
unbounded array parser. Its ordinary scalar arguments and rejection of array
arguments are also covered by the consumer test.

The installed project's real autolinker currently returns no development-tool
plugins. A credential-free gate test fails if a new one appears, requiring an
exposure review rather than silently expanding that surface. Metadata comes
from installed project packages; CLI extension stdout/stderr is parsed by the
bounded collector. This does **not** sandbox installed JavaScript, prevent a
trusted extension spawning processes, or bound arbitrary external code before
it reaches these boundaries. Only trusted projects/plugins may run in isolated
development/build tooling; do not expose the CLI as a public production service.

The package version is unchanged and remains flagged. On 2026-10-28 the owner
explicitly selected **“Accept restricted tooling risk”** after reviewing the
mitigation, passing checks and remaining audit finding. This acceptance is
limited to the patched tools for trusted development and builds. It is not
approval to publish, expose the CLI publicly, run untrusted plugins, remove the
patches or suppress the advisory. Adding development plugins or changing these
boundaries requires a new exposure review. Credential isolation and full
command-runner integration coverage remain separate follow-ups; this acceptance
does not assert those controls already exist.

Public release still requires the independent privacy, recovery, billing and
native-build gates.

The tracked `patches/` files and `patchedDependencies` entries in `pnpm-workspace.yaml` are required application inputs. Install with the lockfile; never deploy just the package manifests without the patches. A patch that no longer applies must fail the update, not be skipped.

Before changing these parents, compare the upstream implementation and rerun the consumer-resolved regression tests. Remove a local patch only when an upstream fix is installed and equivalent tests pass. Do not bypass the audit by ignoring advisories or assigning a fictitious fixed version.

## Enforced regression gate

Run **`pnpm run security:check`** from the workspace root. Both root build commands (`build` and `build:product`) run it before building. Native EAS builds run it through the mobile package's `eas-build-post-install` hook. `.github/workflows/security-regression.yml` installs the frozen lockfile and runs the gate and its failure tests on pull requests, main/master pushes and manual dispatch. GitHub branch-protection requirements must be enabled separately by a repository owner; this change does not configure repository settings or publish anything.

The gate:

- Requires all three tracked patch declarations, their exact SHA-256 lockfile hashes, and patched resolution snapshots (including CLI peer-context snapshots). Real consumer-resolved tests also reject an installed unpatched nested copy.
- Requires the API, shared schemas and Drizzle package to resolve the same patched Zod 4 runtime, and the generator to explicitly select version 4.
- Regenerates schemas and the API client in an isolated temporary directory and compares every generated file. It fails on missing, additional or stale output without editing the real generated files.
- Bundles **only** the pure backend validation-migration test. Its dependency allowlist excludes database and provider services; external imports are limited to Node's test/assert modules. Database-dependent billing/deletion tests are intentionally not part of this credential-free gate.
- Runs 16 focused validation, consumer-security and release-safety checks. These include a million-invalid-elements rejection under a 64 MiB heap, bounded plugin output, normal legacy-schema compatibility and actual project plugin discovery. Children receive a minimal environment, a temporary home directory and no inherited credentials or `NODE_OPTIONS`. Temporary generated files are removed on success or failure.

Run **`pnpm run security:check:self-test`** to verify the gate's failure behaviour. Five tests cover omitted patch metadata, bad lock hashes/snapshots, stale generated output, validator identity drift, and complete-gate failure under simulated nested merge/decoder regressions. Fault injection is child-process-only; it never modifies installed dependencies, customer records or provider accounts.

Build/CI environments must install development tools with `pnpm install --frozen-lockfile`; missing tools are a failure, not a reason to skip the gate. The check is intentionally not an automatic audit waiver: the residual findings and release gate below still apply.

```sh
pnpm install --frozen-lockfile
pnpm run security:check
pnpm run security:check:self-test
pnpm --filter @workspace/api-spec run codegen
pnpm run typecheck
node --test artifacts/my-kirayedaar/scripts/dependency-security.test.cjs \
  artifacts/my-kirayedaar/scripts/release-safety.test.cjs
CI=1 pnpm --filter @workspace/my-kirayedaar exec expo install --check
pnpm run build:product
```

Backend validation/billing/access/deletion tests use the existing bundled Node-test convention; run only isolated synthetic fixtures. The regression tests resolve deepmerge and the decoder through their real Expo consumers, rather than accidentally testing a different root copy.

## Release gate

**Do not describe dependencies as clean or approve public release from this review.** The API high-severity exposure was removed, and the two moderate implementations were patched and tested, but the upstream package findings remain. The development-tool Zod finding needs an upstream-compatible fix or explicit owner review of the residual tooling risk. Until then, keep build/development tooling isolated from the public production backend, use only trusted project/plugins, and do not accept external configuration/plugin output.

Latest verification: code generation, workspace typechecks, 16 security gate
checks, five gate failure tests, all 57 backend validation/billing/access/privacy
checks, Expo package alignment, and Android/iOS Metro exports completed. Native
exports produced Hermes bundles for both platforms in ignored
`generated-artifacts/native-security-check`; these are development-environment
verification outputs, **not signed store packages or release approval**.
Audit results remain one high, one moderate and one low finding, as listed above.
After restarting the patched Expo workflow, web compilation succeeded. The
optional desktop React Native debugger could not install because this headless
Linux environment lacks `libglib-2.0.so.0`; this did not prevent Metro or either
native export. This separate development-tool limitation is not a clean-log claim.

Verification completed: code generation; workspace typechecks; 35 backend and 7 tool/release regression checks; Expo package alignment; API build and minified Android/iOS JavaScript bundles/manifests. Static and privacy scans reported no findings. These are **not signed AAB/IPA builds or real-device acceptance tests**, and do not prove store submission readiness.
