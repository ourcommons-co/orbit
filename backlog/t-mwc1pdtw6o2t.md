---
id: T-MWC1PDTW6O2T
title: Let orbit yolo on, off and status read past a config key this Orbit does not know
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In a repository whose `.orbit/config.json` holds a `yolo` block and a key this Orbit's validator does not know (one top-level, one under a known section), `orbit yolo on`, `orbit yolo off` and `orbit yolo status` succeed, reading the config the way `loadProject` and the autonomy check do (`omitUnknown` in plugin/lib/config.mjs), and name the ignored keys once on stderr. A malformed known key still refuses, naming it. A test in tests/yolo.test.mjs (or the file that tests lib/yolo.mjs) drives each command and fails on the parent commit."
    check: { command: "node --test tests/yolo.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 0.994978, session: cddac394-a223-43ac-bbf9-23ab3801afbf, usage: { input: 36, cache_creation: 67828, cache_read: 1504951, output: 7561 }, context_pct: 9.9 }
---

## What and why

Found while fixing T-MWBXZLZGVXG5 (orbit update rolling back on a key the updating Orbit did not know). The
same strict read remains in one more runtime command: `repo()` in lib/yolo.mjs calls the strict `validate` on
the repository's config, so `orbit yolo on`, `orbit yolo off` and `orbit yolo status` (the YOLO row in the Ops
menu) refuse with `.orbit/config.json is invalid: <key>: unknown key` on a machine whose installed Orbit is
older than the config. The autonomy check beside it (plugin/lib/autonomy.mjs, `runtimeProblems`) and every
other runtime reader (`loadProject`, and after T-MWBXZLZGVXG5 `orbit update`) read past such a key with a
warning; docs/CONFIG.md says the autonomy check does. So the switch cannot be flipped on the very machine
where the operator would run `orbit update` to catch up, while the allowance it reads is already honoured.

`orbit adopt` for one repository and `orbit config check` stay strict (docs/CONFIG.md): they are where a
misspelt key is caught before it lands. Only the three yolo commands change.

## Tests that prove it

- The smallest input: a fixture repository with `yolo: {}` plus `futureKey: true` and `router: { mode: "fixed",
  futureMember: 1 }`; `switchOn`, `switchOff` and `status` each succeed and the warning names both keys.
- The failure mode: the same config with `router.mode: "sideways"` still refuses, and the refusal names
  `router.mode`, not the unknown keys alone.

## How

Replace `validate(config)` in `repo()` with `omitUnknown(config, { root: main })`: return `{ error }` when
`errors` is non-empty, else warn once with the ignored paths (the `loadProject` wording) and continue. Run the
regression test against the parent commit first and record its failure in this body.

## Reproduction, cause and fix

**Reproduced on the parent commit (9f146ef2)** with the regression tests added first:
`node --test --test-name-pattern='^R[12]:' tests/yolo.test.mjs` exited 1. R1 failed with
`.orbit/config.json is invalid: futureKey: unknown key (docs/CONFIG.md lists them)` and
`router.futureMember: unknown (mode, workerHome, rules, policy, severity)` from `switchOn`. R2, the malformed
`router.mode` failure mode, already refused (it guards the fix, not the bug).

**Hypothesis.** `repo()` in lib/yolo.mjs (line 29 on the parent) runs the strict `validate`, which counts unknown
keys as problems; nothing else on the path refuses. Confirmed if swapping it for `omitUnknown` makes R1 pass
while R2 still refuses; refuted if R1 still fails. It passes, and R2 still refuses naming `router.mode`.

**Fix.** `repo()` reads the config with `omitUnknown(config, { root: main })`, refuses on `errors`, and otherwise
warns once with the ignored paths in `loadProject`'s wording (through an injectable `warn`, default stderr), so
`switchOn` and `status` agree with the autonomy check's `runtimeProblems`. `switchOff` never validated (it only
reads the name for the log), and R1 covers it too. `orbit config check` and `orbit adopt` stay strict.

**Siblings.** `lib/durable-plan-dispatch.mjs:45` filters strict `validate` by `router.rules`/`router.mode`/
`router.workerHome` prefixes, but unknown members under `router.rules` are not classed as unknown by
`configProblems`, so `omitUnknown` refuses them too: it already agrees with the runtime policy. No found work.

Agent decision (2026-11-12, yolo): give lib/yolo.mjs's options an injectable `warn` (default: `orbit: <message>` on stderr) rather than export config.mjs's private `warnOnce`. Why: each command reads the config once, so one write is "once", and tests can capture it without touching the module's shared set. Alternatives: export `warnOnce` (rejected: widens config.mjs's surface for one caller and its process-wide set hides repeat warnings between tests); return the warning in the result (rejected: `status` returns a bare string the Ops row prints, so its shape would change).
