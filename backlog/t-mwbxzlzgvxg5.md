---
id: T-MWBXZLZGVXG5
title: Let orbit update finish when a registered project's config has a key the updating Orbit does not know yet
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a registered project whose `.orbit/config.json` holds a key the updating Orbit's validator does not know (one top-level, one under a known section such as `router`, the 2026-11-11 case), `orbit update` to a newer version finishes: the project step is `warn`, names the project and each ignored key and says the key takes effect once the installed Orbit knows it; the auto-mode step writes the rules of every project from configs with the unknown members omitted; no step is FAIL, no rollback step is printed, the checkout stays on the target and last-good records it. The test 'an update finishes when a registered project config has a key this Orbit does not know' in tests/update-safety.test.mjs drives the update and fails on the parent commit, which prints FAIL for project, auto-mode and adopters and restores last-good."
    check:
      command: "grep -q 'an update finishes when a registered project config has a key this Orbit does not know' tests/update-safety.test.mjs && node --test tests/update-safety.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "Strictness stays where it catches mistakes. A registered project whose config has a malformed value of a known key still fails the project step and the update still rolls back (the test 'a malformed known key still fails the update and rolls it back' in tests/update-safety.test.mjs). `orbit adopt` in a repository and `orbit config check` still refuse an unknown key, with their existing tests in tests/adopt.test.mjs and tests/config.test.mjs unchanged. `orbit update --check` reports the same `warn` and no FAIL for an unknown key. docs/CONFIG.md's paragraph on unknown keys names `orbit update` beside the runtime as reading past them, and changelog.d/t-mwbxzlzgvxg5.md says what the next `orbit update` changes."
    check:
      command: "grep -q 'a malformed known key still fails the update and rolls it back' tests/update-safety.test.mjs && node --test tests/update-safety.test.mjs tests/adopt.test.mjs tests/config.test.mjs && grep -q 'orbit update' docs/CONFIG.md && test -f changelog.d/t-mwbxzlzgvxg5.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/adopt.mjs }
    - { kind: path, ref: lib/update-transaction.mjs }
    - { kind: path, ref: plugin/lib/config.mjs }
  outputs:
    - { kind: interface, ref: "lib/adopt.mjs adoptAll", ac: [AC1, AC2] }
    - { kind: interface, ref: "lib/adopt.mjs autoModeStep", ac: [AC1] }
    - { kind: doc, ref: docs/CONFIG.md, ac: [AC2] }
  effects:
    writes: [lib/adopt.mjs, plugin/lib/config.mjs, tests/update-safety.test.mjs, docs/CONFIG.md, changelog.d/t-mwbxzlzgvxg5.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 5.690255, session: 5640c581-95b6-4eda-8005-a1ebbd4f8e40, usage: { input: 1418, cache_creation: 133550, cache_read: 5952698, output: 30338 }, context_pct: 16.4 }
---

`orbit update` cannot move a machine forward while any registered project's config holds a key the installed Orbit
does not know. It moves the checkout, refreshes the plugin, fails its project step on the key, and puts the checkout
back. It has happened twice in three days on Orbit's own repository:

- **2026-11-09, `designMap.sections`.** The update rolled back; the key was taken out of Orbit's config and put back
  after the next version was installed (T-MW8V1U891MNC, two pull requests).
- **2026-11-11, `router.severity`** (added 2026-11-10 with its validator). The installed copy was on version
  2026.11.10-4; the update printed `FAIL project … router.severity: unknown (mode, workerHome, rules, policy)`, the
  same for auto-mode and adopters, then `set rollback restored checkout and dependencies to last-good`. That machine
  also carried a dispatch bug fixed in the next version (2026.11.11-1), so nothing could be dispatched from BACKLOG
  while the update kept rolling back.

Every other command already reads past such a key: `loadProject` warns `ignoring router.severity, unknown to this
Orbit, which is likely older than the config: an orbit update is likely due` (BF-MVNDHDIGBEV5, BF-MVU5JZH9IK5G). The
update is the one command that warning sends the operator to, and the one that refuses.

## Cause

Confirmed by reading the code at 2026.11.10-4 and at `main`; the test in AC1 is the reproduction.

- `adoptAll` (lib/adopt.mjs:225) and `autoModeStep` (lib/adopt.mjs:148) call the strict `validate` on each registered
  project's config and turn any message into a FAIL step.
- `refreshUpdate`'s `append` (lib/adopt.mjs:421-424) throws on any FAIL step when it is not `--check`, and
  `updateTransaction` (lib/update-transaction.mjs:75-78) answers a throw by restoring last-good.
- The process doing this is the one that started the update. Its modules were loaded before the checkout moved, so
  the validator consulted is the old version's, even when the version just checked out knows the key. Only the
  health phase runs in fresh processes.

So the config's project is right, the new version is right, and the old version refuses both.

## Root cause (confirmed 2026-11-11)

Hypothesis: `adoptAll` (lib/adopt.mjs:225) and `autoModeStep` (lib/adopt.mjs:148) judge each registered
project's config with the strict `validate`, so an unknown key becomes a FAIL step; `refreshUpdate`'s `append`
(lib/adopt.mjs:421-424) throws on a FAIL, and `updateTransaction` (lib/update-transaction.mjs:75-78) answers the
throw with a rollback. Confirming evidence: the reproduction's step lines. Refuting evidence would have been a
FAIL from another step, or the health phase, before the project step.

Reproduction, on the parent commit (5c0604fb) with the new tests appended:

```
node --test --test-name-pattern='does not know|malformed known key|unknown-key warning' tests/update-safety.test.mjs
```

prints, for the test `an update finishes when a registered project config has a key this Orbit does not know`:

```
FAIL    project       <project>: futureKey: unknown key (docs/CONFIG.md lists them); router.futureMember: unknown (mode, workerHome, rules, policy, severity)
FAIL    auto-mode     could not update ~/.claude/settings.json: <project>: futureKey: unknown key ...
FAIL    adopters      <project>: futureKey: unknown key ...
set     rollback      restored checkout and dependencies to last-good 3e8b624...
```

and the same two FAIL steps for `update --check reports the unknown-key warning and no failure`. The test `a
malformed known key still fails the update and rolls it back` passes before and after: it guards the strict path.
The fix gives the update's project and auto-mode steps the runtime's read (`omitUnknown` in plugin/lib/config.mjs,
the policy `loadProject` already applies), so the only FAIL left is a malformed known key.

## What to build

- In the update's project and auto-mode steps, read each registered project's config with the runtime policy
  `loadProject` already has: `configProblems` marks an unknown member with `unknown: { path, object, key }`
  (plugin/lib/config.mjs:142-147, 695-708). When unknown members are the only problems, the project step is `warn`
  with the keys named, the members are omitted from the in-memory config, and the steps carry on. Any other problem
  is a FAIL, as now.
- Keep `orbit adopt` for one repository (lib/adopt.mjs:197) and `orbit config check` strict: they are where a
  misspelt key is caught before it lands.
- `orbit update --check` reports the same statuses, so the check stops predicting a failure that no longer happens.

This helps from the first version that contains it: a copy already installed cannot be changed. Until every machine
has that version, AGENTS.md's rule holds as written: a config key lands in a form the project's current installed
copy accepts, and is switched on after `orbit update`.

## Tests that prove it

- tests/update-safety.test.mjs, with its fixture installed copy and temporary HOME: a registered fixture project
  whose config has an unknown top-level key and an unknown `router` member; an update to a newer commit; assert the
  step statuses, the absence of a rollback step, the head and the last-good record (AC1).
- The failure mode: the same fixture with a known key of the wrong type still fails and rolls back, and the unknown
  key's warning does not mask it when both are present (AC2).
- The auto-mode file written from a config with an unknown member holds the project's rules, not an empty list.

## Agent decisions

Agent decision (2026-11-11, yolo): make the update read past unknown config keys with a warning, the policy the runtime has had since 2026-10-27. Why: the update is the command the runtime's warning points to, and it has rolled back twice in three days on a key the new version knew. Alternatives: run the project and adopter steps in a fresh process after the checkout moves, so the new version's validator judges (rejected: it fails the same way when the config is ahead of the newest eligible version, the state between a merge and its version tag); a CI check that Orbit's own config passes the newest version tag's validator (rejected: it protects one repository, makes every new key a two pull request change, and leaves adopters' machines failing the same way).
Agent decision (2026-11-11, yolo): put the runtime's read in one exported helper, `omitUnknown` in plugin/lib/config.mjs, used by `loadProject` and by the update's project and auto-mode steps. Why: one authoritative representation of the "unknown keys warn, malformed keys fail" rule, so the next caller cannot drift (design map PP-02A). Alternatives: repeat the configProblems filtering inline in lib/adopt.mjs (rejected: a third copy of the rule, which is how the update came to differ from the runtime); make `validate` itself lenient (rejected: `orbit adopt` and `orbit config check` must stay strict, and every strict caller would need a new opt-in).
Agent decision (2026-11-11, yolo): the project step's warn line reads `<project>: ignoring <keys>, unknown to this Orbit; each takes effect once the installed Orbit knows it`, and the update's `--check` test asserts only that the exit code is not 1 and no step is FAIL. Why: the wording is what AC1 asks for, and `--check` exits 3 in the fixture because its pull cache is cold (`manual pull`), a fact unrelated to this fix. Alternatives: reuse loadProject's stderr wording, which ends "an orbit update is likely due" (rejected: wrong inside the update itself); assert exit 2 for --check (rejected: couples the test to the pull cache's state).

## Found work

- T-MWC1PDTW6O2T: Let orbit yolo on, off and status read past a config key this Orbit does not know (lib/yolo.mjs `repo()` keeps the strict `validate`; `plugin/lib/autonomy.mjs` already reads past unknown keys). Other strict callers looked at and left: lib/backlog-state.mjs:30 falls back to `loadProject`; lib/durable-plan-dispatch.mjs:45 only holds on `router.rules|mode|workerHome` problems; `orbit adopt` for one repository stays strict by design.

