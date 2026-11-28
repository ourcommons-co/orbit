---
id: T-MVOUP2I44MI1
title: Make the operations-routing research module safe for stdin imports
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: The operations-routing research module imports silently from explicit Node stdin and a nonexistent argv entry without throwing or writing state; real and symlink score CLI entries and existing usage failures keep their behavior, with no paid model turns.
    covers: regression-test
    check:
      command: test -f tests/operations-routing-stdin.test.mjs && node --test tests/operations-routing-stdin.test.mjs tests/operations-list.test.mjs
      expected_exit: 0
  - id: AC2
    text: The final PR head's required ci-ok passes; record its run ID, head SHA and result in the PR body and leave the local suite-green mark unset.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-ops-fixes-0-1, unit: 5, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 829, cost_usd: 3.65, cycle_minutes: 22, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found during BF-MVOSZGSRXBK4's repository-wide sibling search, outside its twelve
Ops callers. `docs/research/operations-routing.run.mjs:195` has the same unguarded
`realpathSync(process.argv[1])` executable-entry predicate. Its exported `PHRASINGS`
and `score` cannot be imported from explicit Node stdin.

Reproduced before any change to this research module using an absolute module URL
in `node --input-type=module -`, fresh temporary cwd and HOME, and no `-` file:

```js
await import('<absolute file URL of docs/research/operations-routing.run.mjs>');
```

It exits 1 with:

```text
Error: ENOENT: no such file or directory, lstat '<fixture>/-'
    at realpathSync (node:fs:2771:29)
    at file://<repo>/docs/research/operations-routing.run.mjs:195:24
```

Setting `process.argv[1]` to a nonexistent entry path before the dynamic import
also exits 1 at the same line. Hypothesis: the guard treats every truthy entry as
an existing filesystem path; catch resolution failure in entry detection while
preserving realpath comparison for symlink invocation. Consider `lib/is-main.mjs`
from BF-MVOSZGSRXBK4 once available, or the guarded predicate in `ops/chain_watch.mjs`.
No dependency is required: the repair is independently possible. Keep the study,
scoring, model launch, and filesystem logic unchanged; never run the paid `run`
command while reproducing or validating this bug.

Tests to add in `tests/operations-routing-stdin.test.mjs`: named subprocess cases
for explicit stdin, absent argv, missing path, ordinary importer; assert success,
no CLI output and unchanged temporary project/HOME contents. Show these fail
before the fix. Exercise real-file and symlink `score` invocations over a small
hand-written JSONL fixture, plus missing/malformed input that retains the current
CLI failure. Run the existing `tests/operations-list.test.mjs` tests too. Follow
the bugfix template's reproduction, hypothesis, design-map consultation, sibling
search and cause-recording steps.

Duplicate check: no matching open/archive task or relevant guard fix in the
research script's recent history. Related tasks: BF-MVOSZGSRXBK4 and T-MVOQ597P4KA1.

Agent decision (2026-10-26, yolo): mint this research-only guard separately. Why: its two subprocess failures are confirmed but it is outside the twelve Ops modules assigned to BF-MVOSZGSRXBK4. Alternatives: fix it in the Ops task (rejected: expands the explicit scope); leave it untracked (rejected: loses a concrete reproducible sibling).

Root-cause hypothesis (2026-10-28): the entry guard at `docs/research/operations-routing.run.mjs:195`, `process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)`, treats every truthy `argv[1]` as an existing path. Explicit stdin (`-`) and a missing entry path make `realpathSync` throw ENOENT at import, before the comparison; an absent `argv[1]` short-circuits and an existing importer path compares unequal, so those two already import. Confirming evidence: the explicit-stdin and missing-path imports fail at line 195 with ENOENT while the other two pass; replacing the guard with `lib/is-main.mjs` `isMain`, which catches resolution failure and keeps the realpath comparison, should pass all four and keep the real-file and symlink `score` CLI.

Confirmed before implementation on base `b18a229`: `node --test tests/operations-routing-stdin.test.mjs` failed 2 of 17, `explicit stdin` and `missing entry path`, each with `Error: ENOENT: no such file or directory, lstat '<fixture>/-'` (or `'<fixture>/missing-entry.mjs'`) at `operations-routing.run.mjs:195:24`; `absent argv`, `ordinary importer` and every real-file and symlink `score` and usage case passed.

Agent decision (2026-10-28, yolo): replace the inline guard with `isMain(import.meta.url)` from `lib/is-main.mjs`. Why: it is the shared predicate BF-MVOSZGSRXBK4 landed for the same defect, catching resolution failure while keeping the realpath comparison that symlink entries need. Alternatives: wrap the inline comparison in its own try/catch (rejected: a second copy of a predicate the repository already shares); compare `resolve(process.argv[1])` without realpath (rejected: a symlinked entry would stop running its CLI).

Fix: `docs/research/operations-routing.run.mjs` imports `isMain` and guards its CLI with `isMain(import.meta.url)`; the study, scoring, model launch and filesystem logic are unchanged and no test invokes the paid `run` command. `tests/fixtures/review-coverage-extra/operations-routing-stdin.json` routes the module to its new test (R16). After the fix `node --test tests/operations-routing-stdin.test.mjs tests/operations-list.test.mjs` passes 21/21: all four import entries are silent with unchanged project and HOME, and real-file and symlink `score` JSON, report, missing-log, malformed-log and usage results are as before.

Sibling search: `git grep "realpathSync(process.argv\[1\])"` finds only guarded uses (`lib/is-main.mjs`, `ops/backlog_view.mjs:788`, `ops/chain_watch.mjs:45`, `ops/stranded_tasks.mjs:273`, each in try/catch). The other entry guards in `chain/` and `docs/research/` compare `resolve()`, `pathToFileURL()` or literal paths, which do not touch the filesystem and so cannot throw on stdin or a missing path. No sibling of this defect found.
