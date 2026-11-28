---
id: EN-MVXJ2FMF7G4P
title: "Routing ledger: derive pr, outcome and CI rounds for dispatched tasks, so the evaluation gate can count them"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-01
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`backlog_cli.mjs ledger --json` (ops/backlog_ledger.mjs, ops/backlog_cli.mjs `routingLedger`) fills `pr` and `outcome` for a closed task whose actuals carry a `session` (an Ops or headless dispatch, not a BATCH unit) and no `pr`/`outcome` of their own: `pr` is the pull request number named by the first-parent commit that added `backlog/archive/<id>.md` (the landing commit `archiveLandings` already finds; a merge subject `Merge pull request #<n> from ...` or a squash subject ending `(#<n>)`), and `outcome` is `accepted` when that commit names a pull request. The row carries `outcome_source: landed` (`unit` when the actuals supplied the values, null when neither did). A task whose archive move is not yet committed, or whose landing commit names no pull request (a local `done` committed by hand), keeps `pr` and `outcome` null, never a guess. A BATCH row's recorded values are never overwritten. Read offline, from the checkout, with no GitHub call. Named tests in tests/backlog-cli.test.mjs over a scratch repository: a merge-commit landing, a squash landing, a hand-committed close, an uncommitted archive move, and a BATCH row whose own outcome stands; each asserts the JSON row and the text table's PR and OUTCOME columns."
    check:
      command: "grep -q 'outcome_source' ops/backlog_ledger.mjs && grep -q 'ledger derives pr and outcome for a dispatched task' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`backlog_cli.mjs ledger --ci` (and `ledger --gate <ref> --ci`) additionally fills `ci_attempts` and `first_pass` for rows with a derived `pr` and none recorded, from that pull request's `test` workflow runs (event `pull_request`): `ci_attempts` counts the runs and re-run attempts whose jobs actually executed, up to and including the first whose `ci-ok` concluded success; `first_pass` is true when that was the first executed attempt. A run whose jobs never started (GitHub's billing or spending-limit annotation, a job with no steps) or that was cancelled by a newer push is not an attempt. Without `--ci` the command makes no network call and these fields stay as recorded. With `--ci`, GitHub is read through `gh` in a bounded number of calls (not one per row per attempt; say the bound in the code), and a failed or unauthenticated `gh` leaves the fields null and prints one warning, never failing the ledger. Named tests stub `gh` on PATH with fixture JSON: a first-run green PR, a PR green on its second attempt, a billing-blocked run followed by a green re-run (one attempt, first_pass true), and a failing `gh` (fields null, exit 0, one warning)."
    check:
      command: "grep -q -- '--ci' ops/backlog_cli.mjs && grep -q 'ledger --ci counts executed CI attempts' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`gateReport` (ops/backlog_ledger.mjs) compares cycle minutes like for like: unit cycles against unit cycles as today, and, when either side has no unit cycles, landed cycles against landed cycles, naming the source in the check's detail (`cycle minutes (landed) median ...`). It never mixes a unit median with a landed one. With pr/outcome/CI derived, a fixture of five dispatched candidate rows and five dispatched incumbent rows on the same kind, with explicitly observed refusal counts, reaches a `pass` or `fail` verdict rather than `insufficient`; the same rows with unknown refusals stay `insufficient`, never coerced to zero; one with only four accepted candidate rows stays `insufficient`. Named tests in tests/backlog-ledger.test.mjs (or the file that tests `gateReport` today)."
    check:
      command: "grep -q 'gate compares landed cycles like for like' tests/*.test.mjs && node --test $(grep -l 'gate compares landed cycles like for like' tests/*.test.mjs)"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md's ledger section names `outcome_source`, how `pr`/`outcome` are derived for dispatched rows, the `--ci` flag and what counts as a CI attempt; backlog/README.md's actuals section says dispatched rows get `pr`, `outcome` and (with `--ci`) CI rounds from the ledger, not from `done`; docs/research/routing-evidence.md's stage-2 cycle check says when landed cycles are compared, with the reason (dispatched work has no unit cycle), changed there before the code as that note requires."
    check:
      command: "grep -q 'outcome_source' docs/CONFIG.md && grep -q 'outcome_source' backlog/README.md && grep -qi 'landed cycle' docs/research/routing-evidence.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a19bf8-8926-72f2-8109-3afa015829d7, usage: { input: 98352, cache_read: 2890624, output: 23773 } }
---

**What is wrong.** The routing ledger cannot count a dispatched task as accepted, so the evaluation gate
(docs/research/routing-evidence.md, stage 2) can never decide for any model reached by Ops or headless dispatch.
`done` runs inside the task's own pull request, before that PR exists or merges, so for a dispatched session
(`dispatchedActuals`, ops/task_actuals.mjs) it writes the session form of `actuals` (`session`, `harness`, `model`,
`cost_usd`, `usage`) and nothing else. Only a BATCH unit's actuals (`actualsOf`, from run and program logs) carry
`pr`, `outcome`, `ci_attempts` and `first_pass`. `ledgerRows` copies those fields from actuals, so every dispatched
row shows them as `?`, and `gateReport` counts `outcome === 'accepted'`.

**Observed.** CH-MVUG4YU8AOQI's native Mirror trial (docs/research/model-intake-harnesses.md, "Native Mirror trial
record"): four Beam units merged with first-run green CI (#984, #987, #994, #996), yet
`ledger --gate mirror/Beam-1.0-501B-A23B` returned `insufficient` ("0 accepted units of the 5 the note asks for").
The incumbent it picked, `codex/gpt-6-astra`, has 93 bugfix rows, also with zero accepted and zero first-pass or
CI-attempt observations, because those are dispatched too. The record had to cite PR and CI evidence from GitHub
by hand and leave the gate's fields unknown.

**Why derive, not record.** EN-MVT21WOHRO0F solved the same gap for `cycle_minutes` by reading the commit that
landed the archive move (`archiveLandings`): it is offline, it is the merge, and its subject names the pull request.
The same commit gives `pr` and an accepted outcome. CI rounds live only on GitHub, so they are opt-in (`--ci`) to
keep the default ledger offline and off the account's shared API pool. The ledger stays a derived view: nothing is
backfilled into task files.

**Why the cycle check is in scope.** `metrics` excludes `cycle_source: landed` from the cycle comparison (a landed
cycle is measured differently from a unit's), so a dispatched candidate against a dispatched incumbent would still
be `insufficient` ("cycle_minutes unknown on one side") after the fields above are filled. Comparing landed with
landed keeps the like-for-like rule the exclusion protects.

Agent decision (2026-11-01, yolo): scope the task to derived pr/outcome (offline), opt-in CI rounds and a like-for-like landed cycle comparison, so the gate can reach a verdict for dispatched candidates. Why: pr/outcome alone would move the gate's reason from "0 accepted" to "first_pass, ci_attempts, cycle_minutes unknown", which still never decides. Alternatives: have `done` or dispatch record pr/outcome at close (rejected: the PR does not exist yet when `done` runs, and a post-merge write would need an evidence commit per task); backfill the trial's four rows by hand (rejected: the record already refuses that, and it fixes no future row); split CI rounds into a second task (rejected: the gate stays undecided until both land, and they share the landing-commit join).

Out of scope: the `silent` status for running Mirror units (BF-MVUYYW0JIX5K) and implementing a new refusal
collection path. The missing-refusal contingency is now resolved explicitly: `gateReport` checks for null
results, so missing refusal observations **do block a verdict**, even after attribution is repaired. Keep them
unknown and report `insufficient`; neither this task nor Router baseline approval waives admission policy.
AC3's passing fixture must supply observed refusals, with an otherwise identical missing-refusal countercase.
The gate maintainer/operator must separately supply evidence or approve a policy change before gate-derived
promotion. Attribution can ship independently with this limitation documented; existing scoped exceptions
retain their authority and are never relabelled as gate passes.

## Tests that prove it

- tests/backlog-cli.test.mjs, `project()` scratch repository with a temporary HOME and `withoutOrbitEnv`: tasks
  closed with session actuals and moved to the archive in (a) a `--no-ff` merge commit with a `Merge pull request #12
  from ...` subject, (b) a squash commit `... (#13)`, (c) a plain commit with no PR number, (d) an uncommitted move;
  plus a BATCH row with `outcome: routed` that must stay `routed`. Assert `ledger --json` rows and the text columns.
- The same file, `--ci` with a stub `gh` on PATH returning fixture `run list`/`api` JSON: first-run green, green on
  attempt 2, billing-blocked run (no steps, annotation) then a green re-run, and a `gh` that exits 1. Assert the
  fields, the single warning and exit 0; assert no `gh` call without `--ci`.
- `gateReport` over hand-built rows: five plus five dispatched rows with landed cycles reach `pass`/`fail`; four
  accepted stays `insufficient`; mixed unit/landed sides compare within one source only.

## Implementation decisions

Agent decision (2026-11-02, yolo): read CI once per distinct landed PR, using its branch/lifetime and all-attempt job pages, with a 256-call invocation cap and ten-page collection cap. Why: this recovers closed-PR runs with empty PR links without per-task or per-attempt requests, and incomplete evidence remains unknown. Alternatives: scan the newest repository runs only (rejected: it can silently miss earlier failures); query every rerun attempt for every task (rejected: it multiplies shared API usage).

Found work: BF-MVZ65CMGYVZM, Determine refusal evidence for dispatched routing gates. Unknown refusals
continue to block verdicts under the clarified admission policy. The follow-up investigates an explicit
evidence source and does not authorize a policy waiver. Cycle fixtures cover both observed and unknown refusals.

Local evidence: pure gate tests and documentation criteria pass. A bounded live read for the native trial's
PR #984 returned ci_attempts: 1 and first_pass: true. Suite-green remains conditional on final-head CI.
