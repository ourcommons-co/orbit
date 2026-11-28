---
id: BF-MVUYYW0JIX5K
title: Read native Mirror session activity before marking a headless dispatch silent
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A live Mirror dispatch with stale run-folder files and fresh activity for its recorded native session stays running and reports that activity time. A named regression fails on the parent. Stale activity still becomes silent; a different session's activity cannot keep this run alive."
    check:
      command: "grep -qF 'Mirror session activity prevents false silence' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    covers: regression-test
    text: "Missing, unreadable or malformed Mirror activity evidence does not crash status or invent fresh activity. Exited runs, reused PIDs and unknown PID probes retain their existing precedence; Claude and Codex status remains unchanged."
    check:
      command: "grep -qF 'Mirror activity failure preserves status evidence' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/mirror-adapter.mjs }
    - { kind: fixture, ref: tests/helpers/mirror-activity.mjs }
  outputs:
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/dispatch-headless.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [ops/dispatch_headless.mjs, tests/dispatch-headless.test.mjs, changelog.d/bf-mvuyyw0jix5k.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at 086665a8)

Still present. `listRuns` (ops/dispatch_headless.mjs lines 240-243) takes a run's last activity from the newest
file time in its run folder, and `runState` calls a live run silent from that alone. A Mirror turn writes its
activity to Mirror's own store, not the run folder. The reader to use already exists:
`readSessionActivitySync` (lib/mirror-adapter.mjs line 783), whose entries carry a time, keyed by the session the
run records.

Put the two tests beside the status tests in tests/dispatch-headless.test.mjs, using
tests/helpers/mirror-activity.mjs, run-folder files aged with `utimesSync`, and a live pid probe. The checks use
`grep` (not `rg`, which a CI runner may lack) and take up to 900 s: the file ran over three minutes on this
machine. Both fail today. Files this task creates: changelog.d/bf-mvuyyw0jix5k.md.

ops/dispatch_headless.mjs is also written by BF-MWEN52QGNT8O, BF-MWUB8O0GFVBJ, EN-MW3FCC6X1U3C, T-MW30UA9DTRKH and
T-MWY9KF0B9GJ4: no prerequisite among them; whichever lands later merges `origin/main` first.

During CH-MVUG4YU8AOQI's five-unit native Mirror trial on 2026-10-30, the supervising
session reported every active run as `silent` in `orbit dispatch status` even while
Mirror was doing work. Mirror writes intermediate steps to its native state.db;
it emits no provider JSON event stream into the dispatch folder's events.jsonl.

Evidence: ops/dispatch_headless.mjs:listRuns computes files.last solely from the
dispatch directory's direct entries, then runState compares that timestamp with
the silence threshold. The launch record already identifies the Mirror session.
lib/mirror-adapter.mjs reads the native react_session/react_entry store for usage;
docs/PROVIDERS.md describes these records and the missing event stream.

Hypothesis: excluding the recorded session's native activity makes a productive
Mirror turn look idle after the default twenty minutes. Confirm with a fixture
whose dispatch files are old but whose matching session has fresh activity; the
parent must return silent. Refute if fresh matching evidence already reaches
runState. Read activity through the existing native boundary, or use attributable
worktree activity if that is the supported signal; never use a global database
mtime, since another session could refresh it.

## Tests that prove it

- Add the named AC1 regression beside status tests in tests/dispatch-headless.test.mjs,
  with a scratch native store or injected reader, controlled timestamps and a live
  matching PID probe. Keep fresh, stale and unrelated-session cases. Run it against
  the parent before fixing; record the observed failure and confirmed root cause.
- Add AC2 failure cases for absent/corrupt/unreadable records and preserve the
  exited, reused-PID and unknown-probe controls. No real Mirror launch or paid call.
- Consult the routed design map after reproduction and before the fix. Search
  nearby activity readers for siblings, run affected tests, and use final-head
  ci-ok for suite-green. No full local suite.

Related: EN-MVOJ0ATHSDVY wired headless Mirror; CH-MVUG4YU8AOQI supplies the live
observation. Neither is a prerequisite for this independent status fix. The named
checks are absent before implementation, so mint-time checks should fail.
