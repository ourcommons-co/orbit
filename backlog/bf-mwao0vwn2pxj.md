---
id: BF-MWAO0VWN2PXJ
title: Remove the backlog observer's socket folder under /tmp when the observer exits
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With an observer started for a temporary state directory and then stopped, the test 'an observer that exits removes its socket folder' in tests/backlog-state.test.mjs passes: the observer's `/tmp/orbit-state-<uid>-<hash>` folder is gone after a clean exit and after an idle exit, and an observer that does not own the lock removes nothing. A second observer that claims the lock while the first is leaving still answers a ping: the test 'an observer that starts while another leaves still listens' in the same file passes. Both fail on the code before the fix."
    check:
      command: "grep -q \"^test('an observer that exits removes its socket folder'\" tests/backlog-state.test.mjs && grep -q \"^test('an observer that starts while another leaves still listens'\" tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_observer.mjs }
    - { kind: path, ref: lib/backlog-state.mjs }
    - { kind: path, ref: tests/backlog-state.test.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_observer.mjs, ac: [AC1] }
    - { kind: path, ref: tests/backlog-state.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/backlog_observer.mjs, lib/backlog-state.mjs, tests/backlog-state.test.mjs, changelog.d/bf-mwao0vwn2pxj.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2343b-29dc-7600-a30a-a805a10e5e45, usage: { input: 85339, cache_read: 2583296, output: 16268 }, context_pct: 43.5 }
---

## Review note (2026-11-27, checked at 086665a8)

Still present. lib/backlog-state.mjs (lines 22-23) creates the folder; the observer's `cleanup`
(ops/backlog_observer.mjs lines 46-55) removes only the socket and the lock. A clean exit and an idle exit both go
through it.

One case the text below does not cover, now in AC1: the leaving observer may remove the folder after a new observer
has created it but before that one listens, and the new observer's `listen` then fails. The new observer creates
the folder before it claims the lock, so the fix creates the folder again after the claim. Clients also create the
folder on every request, whether or not an observer ever starts.

The idle exit waits 60 s. Do not wait for it in the test: use a preload that moves the observer's clock forward once
a control file exists (tests/no-clock-coordination.test.mjs refuses a long literal pause). The "older cases"
paragraph below is mostly moot: all but one of those tests end the observer with SIGTERM, so after the fix it cleans
up itself. The check greps for both named tests at the start of a line, so it fails today. Points: 3, with the
start-up race in scope. Complex, because the lock and the folder are shared across processes. Files this task
creates: changelog.d/bf-mwao0vwn2pxj.md.

Several open tasks write the observer and its test file (ops/backlog_observer.mjs, lib/backlog-index.mjs,
tests/backlog-state.test.mjs): BF-MWAO0VWN2PXJ, BF-MWAOFV7Z8OAT, BF-MWESTRQOJVVM, BF-MWG7D4XQ1M07, BF-MWG7D566WWFH,
EN-MWX9MMLK1GIH and BF-MWYBSBJVBYLC. None is a prerequisite of another; whichever lands later merges `origin/main`
first. BF-MWG7D4XQ1M07 rewrites the same `cleanup`; this task is the smaller change and is better
landed first.

`lib/backlog-state.mjs` puts each observer's socket in `/tmp/orbit-state-<uid>-<hash of the state directory>`. On
exit `ops/backlog_observer.mjs` removes the socket file and the lock, but never the folder. Every state directory
gets its own folder, and each test run uses a temporary HOME, so the folders pile up: one machine held 5,853 of them
while T-MVZSK9Q8E0YG was investigated.

Remove the folder when the observer that owns the lock exits (the same place it removes the socket), and only then:
an observer that lost the lock to another must not remove a folder the other is using. Leave folders from before
this change alone unless you can prove no observer owns them; say in the pull request what happens to them.

An observer that is killed cannot clean up, and the older cases in tests/backlog-state.test.mjs end theirs that way
and leave the folder. Have those cases remove their own socket folder in teardown, as the cases
T-MVZSK9Q8E0YG added to that file do.

Tests: the named case in tests/backlog-state.test.mjs, with the state directory under a temporary HOME as the other
cases there do, run once against the parent commit to see it fail.

## Diagnosis

On parent `3a124eaf176f69686b8a1d2ed5995c2212c76534`, `node --test --test-name-pattern='an observer that (exits|starts while)' tests/backlog-state.test.mjs` failed both named cases. SIGTERM and idle exit left the folder behind. After a replacement took ownership, its ping failed with ENOENT. Removing the empty folder before the successor's lock claim made its listen fail with EACCES on macOS.

Hypothesis before the fix: the socket directory's lifetime extends outside lock ownership. Creation happens before the claim (lib/backlog-state.mjs:23, ops/backlog_observer.mjs:44), the exit path closes the Unix server before checking the token, and the owner removes only the socket and lock (ops/backlog_observer.mjs:64-66). If ownership bounds both setup and cleanup, both exit modes should remove the empty folder, a replacement should keep answering after the old owner exits, and a new claimant should bind after the directory disappears. A remaining folder or failed ping would refute this.

The same exit and handoff cases pass after the observer prepares its private socket directory under the lock and closes the listener and removes the empty directory before releasing that lock. An offline ping now returns ENOENT without creating a folder. A pre-existing file also survives cleanup while the lock is released. The stand-in servers clean up their fixture folders, and real observers get to finish before their fixture removes the lock.

Agent decision (2026-12-02, yolo): Remove only the empty socket folder of the exiting lock owner. Why: the lock identifies the state directory and rmdir preserves unexpected contents. Alternatives: sweep older folders under /tmp (rejected: their ownership is unknown); recursively delete the owned folder (rejected: this could remove unrelated files).
