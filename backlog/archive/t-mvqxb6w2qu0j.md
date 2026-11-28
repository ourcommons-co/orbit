---
id: T-MVQXB6W2QU0J
title: Keep yolo on when the config holds a top-level key the installed Orbit does not know
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-chain-fixes-0-1, unit: 6 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With yolo switched on for a repository whose `.orbit/config.json` allows it and also holds a top-level key this Orbit does not know (the BF-MVNDHDIGBEV5 case: a merged unit adds a key before the installed copy's `orbit update`), `autonomy()` in plugin/lib/autonomy.mjs still returns `yolo: true`, so the ask guard, the stop guard, the rule guard and `orbit yolo rules` keep the operator's yolo rules. A named test in tests/autonomy.test.mjs, 'autonomy: a config key this Orbit does not know leaves yolo on', fails on the parent commit (which returns off)."
    check:
      command: "grep -q 'a config key this Orbit does not know leaves yolo on' tests/autonomy.test.mjs && node --test tests/autonomy.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Autonomy still never fails open: any other validation problem (a malformed `yolo` value, a bad type, an unknown nested key) still reads as yolo off, and tests/autonomy.test.mjs's existing 'autonomy: never fails open' case passes unchanged."
    check:
      command: node --test tests/autonomy.test.mjs tests/yolo.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**What is wrong.** `autonomy()` (plugin/lib/autonomy.mjs:44) reads yolo as off whenever `validate(config)` reports any
problem: `if (!config || validate(config).length || !config.yolo) return off;`. That includes a top-level key the
installed Orbit does not know yet. BF-MVNDHDIGBEV5 fixed the same pattern in `loadProject`: the runtime now warns and
carries on for an unknown top-level key, and `orbit config check` still refuses it. `autonomy()` validates the config
itself and does not go through `loadProject`. So when a merged unit adds a config key mid-program, every installed
hook that asks `autonomy()` (plugin/hooks/ask-guard.mjs, stop-guard.mjs, yolo-session.mjs, worktree-claim.mjs,
plugin/lib/rule-guard.mjs, lib/yolo.mjs's `rules`) silently switches yolo off. A headless BATCH agent then meets
non-yolo ask and stop rules it cannot answer, until the operator's `orbit update`.

Found by run 2026-10-27-1-chain-fixes-0-1, unit 6, while fixing BF-MVNDHDIGBEV5 (bugfix step 7's sibling search).
That task's scope was `loadProject` and the runtime behind it, so this sibling is listed here, not fixed there.

**Root-cause hypothesis.** `autonomy()` treats an unknown top-level key like any other validation error. Confirm with
AC1's test on the parent commit. It returns `yolo: false` for a config that is otherwise valid and allows yolo.

**Fix shape (the implementer confirms).** Use the same filter `loadProject` uses: `unknownKeys(config)` from
plugin/lib/config.mjs, so the problems that turn yolo off are `validate`'s minus the unknown top-level keys. One
shared helper beside `unknownKeys` keeps both callers aligned. `lib/yolo.mjs`'s `repo()`, used when the operator
switches yolo on, may stay strict: that is an operator action, and refusing there is where a misspelling should
surface.

## Tests that prove it

- The reported input as its own named case in tests/autonomy.test.mjs, beside 'autonomy: never fails open': a
  fixture repository whose config allows yolo and holds an extra top-level key, with this machine's switch on.
  `autonomy()` returns `yolo: true` (red on the parent commit, which returns off).
- A failure mode: the same fixture with a malformed known value (for example `yolo: { migrations: "everything" }`)
  or an unknown nested key still returns off.

AC2's check passes before the change, legitimately: it guards that autonomy keeps failing closed, so the existing
tests must stay green through the fix rather than turn green because of it. AC1 carries the regression.

## Cause (confirmed 2026-10-28)

`autonomy()` gated yolo on `validate(config).length` (plugin/lib/autonomy.mjs:44), and `validate()` reports each
top-level key outside `KNOWN_KEYS` as `<key>: unknown key (docs/CONFIG.md lists them)`. Evidence: the new test
'autonomy: a config key this Orbit does not know leaves yolo on' failed on the parent code with
`an unknown top-level key alone — actual: false, expected: true` (`node --test tests/autonomy.test.mjs`).
Fix: `runtimeProblems(config, opts)` beside `unknownKeys` in plugin/lib/config.mjs returns `validate()`'s problems
minus the unknown top-level keys; `loadProject` and `autonomy()` both use it, so the two runtime readers tolerate the
same thing. Every other problem (a bad ceiling, an unknown `yolo.*` key, a bad known type) still turns yolo off, and
`orbit config check`, `orbit adopt` and `orbit yolo on` stay strict.

Siblings searched: `validate(` callers in plugin/, lib/, ops/, chain/. `config check`, `adopt`, `adopt --all` (and its
auto-mode step) and `lib/yolo.mjs`'s `repo()` are operator actions or run inside `orbit update`, when the installed
copy already knows the newer keys; strict is correct there. No found work.

Agent decision (2026-10-28, yolo): name the shared helper `runtimeProblems` and keep `loadProject`'s error text listing every validate() problem. Why: one helper keeps both runtime readers aligned and the error message unchanged. Alternatives: a `{ tolerateUnknown }` option on validate() (rejected: changes validate's contract for every caller, including the strict ones); inline the filter in autonomy() (rejected: two copies of the same rule drift).
