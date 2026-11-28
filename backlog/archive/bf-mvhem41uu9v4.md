---
id: BF-MVHEM41UU9V4
title: "The collector's republication rule calls a backlog-file fix a flake (#494): read the cause from the PR body's CI attempts section"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/helpers/ci-evidence.mjs takes a failed first-attempt run's cause from its pull request body's `## CI attempts` section when one names that run (one line per ordinary run: run id, head, result, cause among `first`, `fix round`, `flaky retry`, `flaky republication`, `main integration`, `evidence`): a `fix round` reads `no` in the Flaky red column and is left out of `flaky reds`; a `flaky republication` reads `republication` and is counted; a run no section names keeps the backlog-only heuristic but reads `republication (unverified)` and the summary counts unverified ones apart from `flaky reds`. The briefs that open unit pull requests (chain/briefs/BACKLOG-UNIT.md, chain/briefs/AGENT.md, ops/task_brief.mjs) require that section in that line format, as program 2026-10-20-2's units wrote it, and docs/BATCH.md names it where it speaks of each PR's CI attempts causes. Recorded fixtures cover the three cases in tests/ci-evidence.test.mjs, red before the fix; a brief test asserts the section is asked for."
    check:
      command: node --test tests/ci-evidence.test.mjs tests/batch-briefs.test.mjs && grep -q 'CI attempts' chain/briefs/BACKLOG-UNIT.md && grep -q 'CI attempts' ops/task_brief.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by the managing session on 2026-10-21, running the collector after BF-MVHCTCNLBYCZ (#495) landed. #495
classifies a failed first-attempt run as a flaky red by republication when the pull request's next run passed and
the diff between the heads touches only backlog/**. That is right for #490 (its second push added the minted task
BF-MVHBIAXJUL0X, unrelated to the macOS failure) and wrong for #494: its second push joined wrapped `Agent decision`
lines in the archived task file, which was the failure (the backlog lint), so that was a fix round. The window now
reads two flaky reds where there was one, and the restated gate's criterion (b) reads failed where it is met.

**Cause.** A backlog-only diff cannot tell an unrelated addition from a fix to a backlog file, and the collector reads
no cause. The cause exists only in the pull request body, in whatever shape the unit wrote it: #494 says "Superseded:
run 39520316521 ... failed on the backlog lint only ... Fixed in cecd6c0"; #490 says "The first run, 39514873109,
failed only test-macos ..."; program 2026-10-20-2's units wrote a `## CI attempts` list, one line per run with its
cause, because that program's brief asked for it. The dispatch briefs (chain/briefs/BACKLOG-UNIT.md:34,
ops/task_brief.mjs:78) ask for the `ci-ok` run id, head SHA and result, not a cause per publication, and
docs/BATCH.md:133 speaks of "each PR's CI attempts causes" as if every pull request carried them.

**Fix shape.** Make the section the rule: the briefs require `## CI attempts` with one line per ordinary run and a
cause from a short fixed list; the collector parses it for each selected pull request (it already fetches each PR's
publications) and takes the stated cause over the heuristic; the heuristic stays as a labelled fallback that never
counts as a flaky red on its own. Reports then reconcile the collector's causes with the program's `ci_attempts`
instead of reading bodies by hand.

## Tests that prove it

- Recorded fixtures: a body naming `fix round` (not flaky), a body naming `flaky republication` (flaky), and no
  section (unverified, counted apart).
- The brief test asserts the section is required with its line format.
