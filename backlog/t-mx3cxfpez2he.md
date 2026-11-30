---
id: T-MX3CXFPEZ2HE
title: "Router: preserve exact validated build identity at authority consumers"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: [BF-MWYRXBX9E8K6]
blocked_reason: null
created: 2026-11-30
origin: { by: agent, via: drain, drain: en-mx32l31eqgl5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Launch and child comparisons preserve valid build text exactly, including surrounding spaces and long identifiers; edge tabs and unsafe or oversized versions are refused before a routed launch or child assignment. Named regressions fail before the fix and cover failed version reads without a launch."
    check:
      command: "rg -q 'launch and child build comparisons preserve validated identity' tests/router-launch-sites.test.mjs && node --test tests/router-launch-sites.test.mjs tests/router-child-request.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Supplemental upgrade evidence containing an unsafe or oversized build is never copied into effective activation authority, even when current.json and a matching qualified result.json agree; valid exact text remains unchanged. Failed reads and refused evidence leave persisted files unchanged."
    check:
      command: "rg -q 'supplemental upgrade authority rejects invalid build text' tests/router-cli-upgrades.test.mjs && node --test tests/router-cli-upgrades.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/build-identity.mjs, from: BF-MWYRXBX9E8K6 }
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: lib/router/upgrade-evidence.mjs }
  outputs:
    - { kind: interface, ref: Exact validated build comparisons, ac: [AC1] }
    - { kind: interface, ref: Validated supplemental build authority, ac: [AC2] }
  effects:
    writes: [lib/router/launch-site.mjs, lib/router/children.mjs, lib/router/upgrade-evidence.mjs, tests/router-launch-sites.test.mjs, tests/router-child-request.test.mjs, tests/router-cli-upgrades.test.mjs, tests/router-request.test.mjs]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a22e63-5b6f-7b82-aafb-12c2a71b3d66, usage: { input: 54422, cache_read: 843392, output: 3228 }, context_pct: 25.6 }
---

Preserve validated build identity at the remaining authority consumers found during BF-MWYRXBX9E8K6. This is needed by the initiative's Router correctness work. Reuse the producer's strict durable-text contract without changing the qualified identity.

## Evidence and scope

`lib/router/launch-site.mjs:70` and `lib/router/children.mjs:314` trim version stdout before comparing it with activation authority. A leading tab can disappear before the child's plainData check, and valid surrounding spaces no longer match the exact activation identity. `lib/router/upgrade-evidence.mjs:22-28` copies matching current/result build strings into effective authority after only type and equality checks. It does not enforce durable character or size bounds on stored supplemental records. BF-MWX8KGJICQJU explicitly left version trimming unchanged; BF-MWYRXBX9E8K6 addresses activation/grant producers, not these consumers. No duplicate task found in backlog, archive or path history.

## How and tests that prove it

Follow templates/kinds/bugfix.md: reproduce before runtime edits, state one root-cause hypothesis, and consult docs/ROUTER.md's exact-build boundary contract. Add the named launch regression to tests/router-launch-sites.test.mjs and matching child coverage to tests/router-child-request.test.mjs using their fixture activation and version probes. Include tab-prefixed output matching an otherwise qualified version, exact space preservation, 4096/4200-unit bounds, and failed probes that launch nothing. In tests/router-cli-upgrades.test.mjs, write matching current.json/result.json fixtures with invalid build text, assert no effective authority is granted and compare bytes before/after. Valid paired evidence remains exact. Run affected tests and final-head CI.

Agent decision (2026-12-01, yolo): group the remaining launch and supplemental-evidence consumers in one follow-up using the producer helper. Why: they enforce the same exact-build authority contract and are outside the assigned producer fix. Alternatives: broaden the current task (rejected: its stated scope is producer validation); leave only an informal note (rejected: the initiative needs the remaining authority gaps tracked).

## Reproduction and root cause

Before runtime edits, on parent `0babdb5c85861f0161a06e6bdd6bf5d15e8c8ad5`, ran:

```sh
node --test --test-name-pattern='launch and child build comparisons preserve validated identity|child build comparisons preserve validated identity|supplemental upgrade authority' tests/router-launch-sites.test.mjs tests/router-child-request.test.mjs tests/router-cli-upgrades.test.mjs
```

Exit 1: 11 passed, 18 failed (including failed parent subtests). The launch accepted tab-prefixed and unsafe matching identities, the child accepted edge tabs instead of throwing and returned `fixture` for ` fixture `, and all three supplemental harnesses adopted a matching tab-prefixed stored build. The exact 4096-unit controls passed.

Root-cause hypothesis, recorded before runtime edits: launch-site.mjs:70 and children.mjs:314 normalise identity before validation/comparison, while upgrade-evidence.mjs:20-23 treats equality as sufficient authority. Reusing buildIdentity at probe boundaries and requiring stored builds to pass it unchanged should reject unsafe input and preserve exact valid text. Confirm with the same failing regressions turning green and unchanged persisted evidence bytes; refute if valid spaced builds still fail downstream or invalid matching records still become effective authority. This follows docs/ROUTER.md, Boundaries and child coverage: only the exact observed build is qualified.

Agent decision (2026-12-01, yolo): reuse buildIdentity for probe text and require its result to equal stored supplemental text, retaining existing fixed-launch fallback behavior. Why: stdout framing belongs only to probes, and stored authority must already be canonical. Alternatives: trim or sanitise stored identities (rejected: changes the qualified identity); introduce a separate validator (rejected: duplicates the producer contract).

The hypothesis is confirmed: the identical regression command now exits 0 (29 passed). Launch probes and child request/launch revalidation use the producer helper; supplemental records must validate unchanged before becoming effective authority. Exact surrounding spaces and 4096-unit identities survive, while edge tabs, C1/bidi controls, lone surrogates and 4200-unit builds are refused. Invalid child requests and failed child launch revalidation leave parent bytes unchanged; malformed or absent supplemental files grant nothing and are not rewritten.

Sibling search: inspected all `stdout.trim()` and build-identity call sites under lib/router, ops/router.mjs and ops/dispatch_headless.mjs. The remaining trims are process/branch metadata, JSON output parsing, or dispatch `cli_version` telemetry (ops/dispatch_headless.mjs:220), not activation authority consumers. Producer paths already use buildIdentity from PR #65. No additional initiative work was found.

## Validation and proposed closure

AC1's exact check command passed (121 tests); AC2's exact check command passed (12 tests). The focused before/after regression is retained. AC3 remains unset locally: this proposed closure is conditional on final-head CI and merge. No local full-suite run was performed. CI evidence and run attempts belong in the PR body, without an evidence-only commit.

The durable lesson is enforced by the new regressions: exact build authority must reject unsafe identity before comparison and must never normalise stored supplemental text into authority.

The 99-file affected run completed with 2712/2720 passing. Four child-metadata assertions plus their parent test expected the old `ctx.builds.claude` error path; updated the two fixture expectations in router-request.test.mjs to the shared producer helper's `builds.claude`, preserving the rejection, no-output and unchanged-parent assertions. The other three failures match existing T-MX37KFS29K3J exactly: PM fixtures default to the dispatched process's ORBIT_STATE_DIR while readers use fixture environments. No duplicate task minted; those PM files are outside this Router fix. Recheck the failing files under the repository's hermeticEnv helper.

Follow-up verification: all 77 tests in router-request.test.mjs, pm-mint.test.mjs and pm-snapshot.test.mjs pass when spawned with tests/helpers/hermetic-env.mjs's hermeticEnv. Only diagnostic expectations changed after the 99-file run; runtime and all other passing tests are unchanged. The final affected selection is unchanged, and the initially failing files have now passed. Found work is already tracked by T-MX37KFS29K3J, not duplicated here.


## CI finding

Run 46453144140 attempt 1 on 4c01a421dbad504a25e8c9dd844a6a2fbc99e18d passed five Ubuntu shards and failed only the plan-select drain fixture's initial-fetch ref-lock race (job 141968930698, tests/plan-select.test.mjs:344). Found work T-MX3G13G7N8IM tracks the independent fixture defect. Runtime and tests are unchanged for recovery; the follow-up publication carries this required found-work task in the same PR.

Agent decision (2026-12-01, yolo): use one flaky republication to carry the required found-work task and retry CI on unchanged runtime and tests. Why: Git's expected-versus-actual ref error proves concurrent fixture contention, and the same file passed locally. Alternatives: rerun first and publish the task afterward (rejected: spends an extra CI cycle); alter unrelated fixture code here (rejected: requires a separately scoped reproduction).

Recovery allowance before publication: zero used, run attempt 1, no declined recovery instruction.

## Operator-requested landing retry

The operator resumed PR #68 after run 46455369138 and explicitly requested merging origin/main and publishing a fresh head. Integrated main at 5eb9227 without conflicts, preserving T-MX3G13G7N8IM unchanged. Re-ran AC1 (121 passed) and AC2 (12 passed) on the integrated tree and restored the conditional DONE closure. AC3 remains unset locally and must be discharged by final-head CI; no local full-suite run.

The affected tests run with the repository's hermeticEnv helper, as in the prior PM-fixture verification, to exclude the dispatch environment. CI attempt history and the final affected result are recorded in PR #68. Prior runs 46453144140 and 46455369138 both remain at attempt 1; one recovery publication was already used. The operator-requested main integration publication consumes the second recovery publication; no repair round has been used and no further unchanged-code recovery is planned.
