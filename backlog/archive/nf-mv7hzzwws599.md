---
id: NF-MV7HZZWWS599
title: "orbit chain base-verdict: one judge of the base branch's CI for the agent gate and the readiness adapter, with base-pending as a stop code"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "chain/base-verdict.mjs exports a pure `judge(facts)` and a `gather({ base, bound, sh, git })` that reads `origin/<base>`'s tip, its first-parent commits (at most three back), each commit's runs (`gh run list --branch <base> --commit <sha> --json databaseId,status,conclusion,name,createdAt`), the jobs of a run that needs them (`gh run view <id> --json jobs`) and tree ids (`git rev-parse <sha>^{tree}`), through an injectable runner. `orbit chain base-verdict --base <branch> [--bound <minutes>] [--json]` prints one of `green`, `pending`, `red`, `unknown` with a detail (pending carries `past_bound`), exit 0 green, 1 red, 3 pending, 4 unknown. The rule: a run on the tip that concluded success with the matrix job present (`test (ubuntu-latest)`) is green; a lint-only success defers to the first parent's verdict by the same rule, at most three commits back, else unknown; no runs at all is green; a queued or running run is pending, past_bound once older than the bound (default 35 minutes); a failed or timed-out run is red; a cancelled run on the tip is unknown with detail `cancelled` (re-run it); a reading that fails is unknown with the error; a tip whose tree equals the tree of a commit with a green matrix run is green via tree. tests/base-verdict.test.mjs covers each case over fixtures, with the pending-within-bound and past-bound cases, cancelled on the tip and cancelled with a moved tip, lint-only over green and lint-only over red, and the unreadable reading."
    check:
      command: node --test tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "chain/briefs/AGENT.md section 2 step 1 replaces the hand-run gate with the command and its mapping: `green` go on; `pending` poll the command once a minute in the foreground until it changes; `past_bound` stop with `base-pending: <detail>`; `red` stop with `base-red: <workflow> on <sha>`; `unknown` with `cancelled` re-run the run (`gh run rerun <id>`) if nothing newer is queued and poll, any other `unknown` fetch again and retry twice a minute apart, then stop with `base-pending: <detail>`. `base-pending` joins ORBIT_STOP_CODES (chain/plan-check.mjs) and the stop table in docs/BATCH.md; docs/PROGRAM.md's playbook row for it keeps its retries. chain/base-verdict.mjs also exports `baseCiStatus` in the adapter's shape (docs/ADAPTER.md) so a project's adapter can re-export it, and a test proves the adapter export and the command agree on the same fixtures. tests/batch-briefs.test.mjs's pin for the gate (the BF-MV3V41DJK1ZV test) is retitled presence-only and asserts the brief names the command, the four verdicts and both stop codes."
    check:
      command: node --test tests/batch-briefs.test.mjs tests/plan-check.test.mjs tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md documents the command, its rule, the bound's default and where it came from (main's runs took 10 to 25 minutes from creation to conclusion over 2026-10-13 and 14), and the `base-pending` code; docs/ADAPTER.md names the export; docs/PROGRAM.md's playbook table says base-pending is a run stop too."
    check:
      command: grep -q 'base-verdict' docs/BATCH.md && grep -q 'base-verdict' docs/ADAPTER.md && grep -q 'base-pending' docs/BATCH.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "One full-suite run per unit and actuals once per stage: chain/briefs/BACKLOG-UNIT.md step 5 and chain/briefs/AGENT.md section 3 step 1 say the unit runs the test files it touches while it works and the project's full test command once, at the end, and that this run is the suite-green evidence unless a file changed after it; templates/kinds/bugfix.md step 5 says the same; chain/briefs/PROGRAM.md's acceptance paragraph refills closed tasks' actuals once per stage at stage-end rather than at every boundary. tests/batch-briefs.test.mjs and tests/templates.test.mjs pin the lines, titled presence-only."
    check:
      command: node --test tests/batch-briefs.test.mjs tests/templates.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Lever 4 of the program speed design, re-shaped by the architect critique of 2026-10-14 (findings 1, 5, 6 and 7),
with levers 1 and 9 as brief lines, and the fix for BF-MV75K811GSP1 (the 20-minute bound stopping `base-red` while
main's run was still going; the same pull request closes both).

Why a command. Today the gate is a paragraph in chain/briefs/AGENT.md that each agent runs by hand, and the
readiness pre-flight's `baseCiStatus` is a separate adapter hook that Orbit's own config leaves at "green, not
checked"; two consumers, two rules. Every `base-red` in the 2026-10-11-3 logs came from the brief's paragraph. A
pure rule over the runs GitHub reports, with fixtures for each case, is one judge both consumers call, and a brief
pin then only needs to prove the brief names it. The rule also closes the hole lever 3 of the design opens
(CH-MV7HZZSETTUQ): a backlog-only push to main runs the lint alone, so a green run on the tip no longer proves the
matrix ran there; the walk-back to the first parent restores the proof at the cost of one `gh run view` per
lint-only commit.

The bound. The last twelve main runs (2026-10-13 18:51 to 2026-10-14 00:37 UTC) took 10 to 25 minutes from
creation to conclusion, the slowest queued behind the run before it (which CH-MV7HZZSETTUQ removes). 35 minutes
covers them; a run still going past it is reported `base-pending`, the playbook retries it at 2, 4 and 8 minutes,
and only a failed run is `base-red`.

Agent decision (2026-10-14, yolo): the gate becomes a command with a pure, fixture-tested rule, and the brief calls it. Why: findings 5 and 7 of the critique, one judge and presence versus truth; a rule in code is tested, a rule in prose is only pinned. Alternatives: restate the rule in the brief and the adapter docs (rejected: two judges); make `orbit chain ready` the gate (rejected: the pre-flight is run-level and reads far more than CI).
Agent decision (2026-10-14, yolo): the default readiness adapter keeps "green, not checked" and the export is opt-in. Why: a project without `gh` or GitHub would otherwise block every start with base-red. Alternatives: read GitHub by default (rejected: a behaviour change for every adopted project); drop the adapter hook (rejected: projects with their own CI need it).
Agent decision (2026-10-14, yolo): a lint-only run defers to its first parent, at most three commits back. Why: the matrix proof is transitive over backlog-only merges and three covers a boundary merge plus a mint plus a close-out. Alternatives: require the matrix on every push to main (rejected: the wait lever 3 removes); treat lint-only as green (rejected: finding 6, presence versus truth).
