---
id: T-MX9U7FATXA67
title: Stop concurrent plan hooks failing as untrusted plan path in durable-plan-claude's two-session test
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named test in tests/durable-plan-store.test.mjs (or tests/durable-plan-claude.test.mjs) forces the interleaving that made a concurrent plan hook print `durable-plan: invalid: untrusted plan path: expected owned, private, non-symlink storage`, through a small test-only seam rather than a process loop, and asserts the read or write succeeds. It fails on the code before the fix and passes after it. `two simultaneous attached sessions both land their native tasks; an unattached session lands nothing` still passes 8 runs in a row."
    check:
      command: "node --test tests/durable-plan-store.test.mjs && for i in 1 2 3 4 5 6 7 8; do node --test --test-name-pattern 'two simultaneous attached' tests/durable-plan-claude.test.mjs >/dev/null || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/durable-plan-store.mjs
    - kind: path
      ref: tests/durable-plan-claude.test.mjs
  outputs:
    - kind: path
      ref: lib/durable-plan-store.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/durable-plan-store.mjs
      - tests/durable-plan-store.test.mjs
      - tests/durable-plan-claude.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.84585, session: 05e705c5-b6f8-4833-8b82-b0f2b2179b27, usage: { input: 90, cache_creation: 84137, cache_read: 3573771, output: 22882 }, context_pct: 9.8 }
---

Found during BF-MX9SL95AZ4AG. Its pull request (#251) had one failing test on CI, in a file that change does not touch:
run 47470852347, job `test (ubuntu-latest, 2)`, head 5f31e3a, 2026-12-05. The failing test was
`two simultaneous attached sessions both land their native tasks; an unattached session lands nothing`
(tests/durable-plan-claude.test.mjs:141). Eight hook processes record native tasks on one plan at once. One of them
exited 0 but wrote to stderr:

```
durable-plan: invalid: untrusted plan path: expected owned, private, non-symlink storage
```

The same test passed 5 runs in a row locally on macOS at that head.

T-MW7AP2U91221 (DONE) fixed an earlier race in this test, which printed `untrusted record`: a reader's fstat saw
nlink 0 after a writer renamed over the record. This message is a different one. It comes from `trusted()` in
lib/durable-plan-store.mjs (line 18), which lstats a path and refuses when the path is missing, a symlink, the wrong
type, foreign-owned, group- or world-writable, or (for a file) when nlink is not 1. `trusted()` is called on each plan
directory as `planPaths` creates it (line 65), on the record before each read attempt in `readBoundedJson` (line 84),
and on the record in `commit` before the rename (line 161). Not yet established: which call failed and why. Candidates
to check first:

- `planPaths` with `create: true` in several processes at once: one process's `mkdirSync` can lose to another's,
  and the winner's directory is what the loser checks.
- `readBoundedJson` and `commit` on the record while another process renames a new revision over it.
- Some other file read through `readBoundedJson` by the hook, for example a file written without the private mode.

Reproduce first, as the bugfix template says: run the named test under load on Linux (the CI runner), or add a seam
where each candidate's check runs, and record which call refuses. Do not loosen `trusted()`'s ownership, mode, symlink
or hard-link checks. A path replaced by a complete new revision, or a directory created by a sibling process, is no
threat; the fix should treat those as ordinary concurrency, as T-MW7AP2U91221 did for nlink 0.

AC1's check names existing files and passes before the regression test is written; the criterion is met only once
the named test exists and has been seen to fail on the code before the fix.

## Cause (2026-12-05)

Hypothesis, stated before the fix: the refusing call is `trusted()` at the top of `readBoundedJson`'s read loop
(lib/durable-plan-store.mjs, the `trusted(full, ...)` call). The hook's compare-and-swap loop (`mutate` in
lib/durable-plan-claude.mjs) reads the record through `readPlan` outside the writer lock. `lstat` resolves the path
and then reads the inode's attributes. When another hook's `commit` renames a new revision over the record between
those two steps, `lstat` returns the replaced inode with nlink 0, and the `nlink !== 1` check refuses it as an
untrusted plan path. `mutate` retries only `stale` and `conflict`, so the hook gave up with `invalid`. This would be
refuted if `lstat` never reports nlink 0 under concurrent renames, or if the regression seam below does not reproduce
the message. Evidence:

- A probe (one `lstat` loop against two processes renaming files over one path, 10 s) saw nlink 0 on 103,814 of
  8,837,502 `lstat` calls in a Linux container (node:22-slim) and on 12,177 of 1,928,655 on macOS. It never saw any
  other nlink. Linux hits it twice as often, which fits CI catching it while 5 local macOS runs passed.
- The regression test `a record replaced between its lstat and its open is read, not refused as an untrusted plan
  path` (tests/durable-plan-store.test.mjs) mocks `fs.lstatSync` to return the replaced inode's real stats (an
  `fstat` of a descriptor held across a real `writePlan`) until the reader opens the path. On the parent commit it
  fails with `untrusted plan path: expected owned, private, non-symlink storage`. After the fix it passes.
- The named two-session test, run 40 times on each tree in a 2-CPU Linux container (node:22-bookworm) with six busy
  loops, passed every time both before and after the fix. The window is a few microseconds per read, so the
  end-to-end test seldom lands in it. The probe above and the seam test are what localise it.
- The other candidates are ruled out. `planPaths` checks directories, which `trusted()` never checks for nlink, and
  `mkdir` creates a directory with its mode in one step. `commit`'s `trusted()` runs under `writer.lock`, so no other
  writer can rename over the record while it runs.

Fix: `readBoundedJson`'s pre-open check accepts nlink 0, and only nlink 0. An nlink of 0 means the path was just
replaced; it is not a hard link. The `fstat` on the descriptor actually read stays authoritative. It still refuses
nlink > 1, a foreign owner, a group- or world-writable mode and a non-file, and it rereads a replaced snapshot
(T-MW7AP2U91221). Every other `trusted()` caller keeps the strict nlink 1, as do ownership, mode and symlink checks.
A second test confirms that an nlink 0 `lstat` with a foreign uid or a group-writable mode is still refused.

Siblings: no other check has this race. `ops/seedling_split_results.mjs` checks nlink with `fstat` on a
write-once result file, and `writeDelivered` in lib/durable-plan-claude.mjs checks a directory.
