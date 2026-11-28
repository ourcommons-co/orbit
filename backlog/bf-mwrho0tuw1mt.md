---
id: BF-MWRHO0TUW1MT
title: Make orbit config get return the Router mode and policy named in the adopter runbook
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-22
origin: { by: agent, via: drain, drain: en-mwq2zkmtwcui }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In a fixture project configured for automatic and orbit-best-guess-v1, bin/orbit config get router.mode and router.policy print the configured values and exit zero. An invalid mode still fails validation. A named CLI regression fails on the parent and passes after the fix."
    check: { command: "node --test tests/config.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes. The final PR head's ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: doc, ref: docs/ROUTER-ADOPTING.md }
    - { kind: path, ref: plugin/lib/config.mjs }
  outputs:
    - { kind: interface, ref: "orbit config get router.mode and router.policy", ac: [AC1] }
  effects:
    writes: [plugin/lib/config.mjs, tests/config.test.mjs, changelog.d/bf-mwrho0tuw1mt.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2021c-39f7-7773-8ab2-79a2911cfe26, usage: { input: 54006, cache_read: 1093120, output: 4250 }, context_pct: 25.7 }
---

The Router adopter runbook and S17 rely on reading the main checkout's router settings. With both keys configured, config get exits 1 for each. Expose the two documented resolved values and cover the public CLI.

Found while verifying DO-MWK1WP8PG0OZ. On 2026-11-22, with the values above in Orbit's configuration,
both commands wrote `orbit config: no value for <key>` to stderr. Step 1 of the adopter runbook shipped in
#1416 uses both commands. S17 (CH-MW2S3PNR0GSW) also relies on the mode lookup.

Root-cause hypothesis: validation accepts the keys, but `loadProject` returns the object from `resolveConfig`,
which omits the Router settings. The CLI's dotted-key lookup therefore reads undefined. Reproduce with a
minimal adopted fixture and the real CLI before changing code. Check the returned value, stdout and exit
status for each setting, and a nonzero exit with a validation error for an invalid mode. Preserve the main
checkout as the source for config get and cover a checkout without a policy. Keep activation and selection
in the existing Router paths. Record the parent failure and confirmed cause with the fix.

## Diagnosis

On parent `f969501fd64c`, `node --test --test-name-pattern=BF-MWRHO0TUW1MT tests/config.test.mjs`
failed for both keys. From a linked worktree, the real CLI exited 1 for each and wrote
`orbit config: no value for router.mode` and `orbit config: no value for router.policy` to stderr.

The hypothesis predicts that the validated input contains both strings and that they disappear in
`resolveConfig`. Finding either string in the resolved object would point back to the CLI lookup instead.
A direct probe on the parent returned no validation errors and read both strings with `getKey` on the input,
but returned `undefined` for both on the resolved object. In `plugin/lib/config.mjs`, lines 256–257 validate
the settings, the object starting at line 715 omits them, line 792 returns it from `loadProject`, and
lines 903–904 report the missing dotted keys.

The fix returns both settings from `resolveConfig`, so the normal main-checkout lookup can read them.
The named CLI regression exercises a linked checkout whose own config has neither key.

Agent decision (2026-11-22, yolo): Default a missing mode to `fixed` and leave a missing policy undefined in the resolver. Why: this matches the documented mode default and preserves the CLI's missing-value diagnostic for an optional policy. Alternatives: default the policy to `orbit-best-guess-v1` (rejected: it would report an opt-in the project never made); return an empty string for missing settings (rejected: it would hide the mode default and signal a successful policy lookup).
