# Refusal evidence for dispatched routing gates

[Documentation index](../README.md)

Research for BF-MVZ65CMGYVZM, observed **2026-11-03** at the merge of PR #1023. The question: is there a
trustworthy, explicit source of refusal observations for work reached by Ops or headless dispatch, so the
evaluation gate ([routing-evidence.md, "Evaluation gate"](routing-evidence.md#evaluation-gate)) can decide for a
dispatched candidate?

**Historical answer (2026-11-03): no such source existed.** A dispatched task has no seat that can refuse its work, so there is
nothing to observe, and a merged pull request or a green CI run is not an observation of zero refusals. The one
source that does record refusals, the program log, covers only program member runs. This note documents the
current behaviour, compares the sources, sets out the evidence contract and names the decision the operator and
the gate maintainer must take. It changes no code and no admission policy, collects no new production data and
relabels no scoped exception as a gate pass.

The [2026-11-04 objective-outcome contract](#evidence-contract-2026-11-04-objective-outcomes) below supersedes that
review-based policy. The original observations and decisions are retained as history, not current instructions.

## Behaviour observed 2026-11-03

**Two actuals shapes.** `done` writes one of two `actuals` blocks (ops/backlog_cli.mjs `closeActuals`, line 558):

- **A BATCH unit** gets `actualsOf` (ops/backlog_cli.mjs:495). It sets `refusals` only `if (programKnown)`
  (line 546), that is, only when the run is a program member run and that program's `log.jsonl` is on the
  closing machine. The count is the program's `health` lines at this unit whose code is `coordinator-refused`
  (line 548). Since 2026-11-03 the `intake-decision` lines with `outcome: 'rejected'` for tasks the unit minted are
  a separate `intake_rejections` count. Without a program log both keys are left out.
- **A dispatched session** (Ops, headless, Codex or Mirror) gets `dispatchedActuals` (ops/task_actuals.mjs:87).
  Its shape is `{ session, harness, model?, cost_usd?, usage?, context_pct? }`: `sessionActuals` (line 24) reads a transcript
  for model and token counts, and `mirrorActuals` reads Mirror's agent store. Neither writes `refusals`, `pr`,
  `outcome`, `ci_attempts` or `first_pass`. The lint's own shape string says the same
  (ops/backlog_cli.mjs:568, `ACTUALS_SHAPE`).

**The ledger keeps unknown as null.** `ledgerRows` (ops/backlog_ledger.mjs:125) copies `refusals` only when it
is a whole number: `refusals: count(a.refusals) ? a.refusals : null`. EN-MVXJ2FMF7G4P derives `pr`, `outcome`,
CI rounds and landed cycles for dispatched rows. It derives no refusal count.

**The gate refuses to guess.** `metrics` (ops/backlog_ledger.mjs:170) counts refusals only over rows where the
field is not null, keeps that sample size as `refusals.n`, and counts the accepted rows among them as
`refusals.accepted_observed`. The refusal check (line 205) is
`c.accepted && c.refusals.accepted_observed === c.accepted ? c.refusals.total === 0 : null`: unless every accepted
candidate row is observed, the check is null, not a pass (EN-MVZW9HCUX6J7, 2026-11-03).
Any null check makes the verdict `insufficient` with the reason `refusals unknown on one side` (line 221). So
unknown refusal observations block promotion and are never read as zero. The incumbent's refusal count is
printed for context but is not required.

**Probe of the current gate** (hand-built rows, the recorded checkout): five candidate and five incumbent rows, every
row accepted, first-pass, one CI attempt and a 30-minute landed cycle.

| Candidate refusals | Refusal check | Verdict before 2026-11-03 | Verdict now |
|---|---|---|---|
| null on all five | `null` | `insufficient`, "refusals unknown on one side" | `insufficient`, "refusals unknown on one side (observed on 0 of 5 accepted)" |
| `0` on one row, null on four | `true` before, `null` now | `pass` | `insufficient`, "… (observed on 1 of 5 accepted)" |
| `0` on all five | `true` | `pass` | `pass` |

The second row was the coverage observation taken up under the approval boundary below. Since EN-MVZW9HCUX6J7
(decided 2026-11-03) every accepted unit needs an observation; tests/backlog-ledger.test.mjs pins all three rows.

**The committed record** (`backlog/archive/` and `backlog/`, this checkout):

| Actuals form | Blocks | With `refusals` |
|---|---|---|
| session (dispatched) | 177 | 0 |
| run/unit (BATCH) | 203 | 115, all `0`: 72 Codex, 43 Claude |

No session-form block carries `refusals`, `pr`, `outcome`, `ci_attempts` or `first_pass`. The native Mirror trial
(docs/research/model-intake-harnesses.md, "Native Mirror trial record") is the worked example: four of five units
merged with first-run green CI, yet the gate returned `insufficient`, and the record left refusals unknown
rather than back-filling them.

## What a refusal means

The gate's refusal is a judgment by a seat other than the author:

- `coordinator-refused` is the boundary seat's refusal of what a unit built. docs/PROGRAM.md:1725 calls it
  "review feedback on what was built"; chain/playbook.mjs:47 routes it as a product task.
- `intake-decision: rejected` is the program's refusal of a task the unit minted (chain/program-events.mjs:32;
  written at chain/program.mjs:302).

Stage 2 of the gate names only `coordinator-refused`. Before 2026-11-03 the ledger's `refusals` added rejected
intakes; they are now a separate `intake_rejections` count, reported beside the gate's (routing-evidence.md,
"Routing ledger", Fields).

Two other events share the word and are a different thing. A model's safety refusal (Claude's `stop_reason:
refusal`) is the model declining a request. A provider's capacity refusal (chain/codex.mjs `codexCapacityIn`) is
the vendor declining to serve. Neither is a reviewer refusing delivered work. Counting them would change what
the gate measures, so they are not substitutes.

Dispatch has no boundary seat and no intake review. The dispatched agent opens its own pull request and, under
yolo or the standing grant, queues its own merge; found work lands in the same pull request without an intake
decision. So for a dispatched task the event the gate counts has no actor to produce it, and a count of zero
would describe a review that never happened.

## Sources compared

Each source is read for semantics, provenance and coverage. "Available" means Orbit can read it today without a
new writer.

| Source | What it records | Provenance | Coverage | Refusal evidence? |
|---|---|---|---|---|
| Program log `health` and `intake-decision` (`actualsOf`) | boundary refusals and rejected intakes, per unit | written by the boundary seat, a separate session from the unit agent | program member runs whose log is on the closing machine | **yes**, and the only one |
| Plain BATCH run log (`unit-end`, `routed`) | the unit's own end, routes and minted tasks | written by the unit agent | every BATCH run | no: the author writes it, and `routed` is an outcome |
| Dispatched session actuals (`dispatchedActuals`) | session id, harness, model, tokens, Claude cost | read from the session's transcript or Mirror's store at `done` | every dispatched close with telemetry | no: no field, and `done` runs before the pull request exists |
| Claude and Codex transcripts | the agent's turns, tool calls, stop reasons | the harness | the machine that ran the session | no: a model refusal is not a review refusal |
| Headless run folder (the main checkout's `.orbit/dispatch/<run>/`) | `run.json` (`id`, `task`, `provider`, `worktree`, `flags`, `session`, `started`, `pid`), `events.jsonl`, `final.md`, `exit.json` | ops/dispatch_headless.mjs; `exit.json` at line 206 (Mirror: `state`, `failure`) and line 258 (`code`, `signal`, `ended`) | headless dispatches on that machine | no: process exit and adapter state only |
| Codex capacity detection (`codexCapacityIn`) | a terminal "at capacity" or exhausted 503 | chain/codex.mjs | Codex event streams | no: a vendor refusal |
| Landing commit (`archiveLandings`, EN-MVXJ2FMF7G4P) | the pull request number and an accepted outcome | git history, offline | dispatched tasks whose archive move landed by pull request | no: landing shows acceptance, not the absence of refusal |
| CI runs (`ledger --ci`) | executed attempts and the first green `ci-ok` | GitHub Actions | derived pull requests, opt-in | no: tests passing is not a reviewer accepting |
| GitHub pull-request reviews | review states and bodies | GitHub, by account | any pull request | **unavailable**: see the observation below |
| Backlog `route` and `WONTFIX` | a task handed to the operator, or closed unbuilt | the task file | every task | no: an outcome, with no link to the session whose work was refused |

**Observed on this machine** (machine-local, not committed): the main checkout's `.orbit/dispatch` holds 78
headless runs, 59 Codex, 14 Claude and 5 Mirror. Every one has an `exit.json`. All five Mirror runs end
`state: answered` with no failure. No `events.jsonl` contains `"stop_reason":"refusal"`. None of these files has a
field for a reviewer's judgment.

**GitHub reviews are unavailable as a source.** PR #984 (a native Mirror trial unit) and PR #1021
(EN-MVXJ2FMF7G4P, a dispatched Codex task) each have zero reviews and an empty review decision; both were merged.
The `main` ruleset requires the `ci-ok` check and asks for no review (AGENTS.md). Agents open pull requests under
the operator's GitHub account, and GitHub does not let an author approve or request changes on their own pull
request. So a review state cannot separate the operator's judgment from the authoring agent's, and an absent
review is an absent observer, not zero refusals.

## Evidence contract (2026-11-04: objective outcomes)

This replaces the operator-seat policy decided on 2026-11-03 below. G3 and G4 judge dispatched trials from
**objective outcomes**, following the operator's choice in [D5](router-d5-protocol.md). `orbit review` remains
optional feedback, reported separately; it neither supplies an observation nor changes objective acceptance.
The earlier source comparison is historical: it asked whether sources reproduced a person's review decision.
The new contract measures observable failures instead, and makes a narrower claim.

- **Accepted:** the required `ci-ok` check succeeds on the recorded final PR head, every acceptance criterion's
  exact command is rerun on that head in a session other than the author and returns its expected exit, and an
  independent collector has completed the 14-day observation window after landing with no linked defect.
- **Refused:** a recorded final-head required check fails, an independent acceptance check returns the wrong exit,
  or a later task explicitly links a defect to that task, PR and head inside the window (both endpoints included).
  One refused unit counts once, even if several signals fail. Failure wins over missing checks, an open window,
  or an insufficient sample. This is a binary failed-unit count, not the old count of review rounds.
- **Unknown:** everything else, including a merge alone, a green CI run alone, absent or malformed evidence,
  author-run checks, a stale check head, a criterion without an executable check, or an unfinished window.
  An unknown dispatched candidate unit blocks the gate even beside five accepted units. No backfill from reviews.
- **Late defects:** linked observations after day 14 are listed separately in the row's `outside_window`; they
  do not retroactively change this bounded trial's score. They remain evidence for G7 and requalification.

G3 uses the same 14-day window already approved for G4, so trial reports can be compared without unequal follow-up.
G4's quality, benefit, severity and statistical margins are unchanged. G4 reports must retain the original
submitted head and all attempts to measure first-pass acceptance; a repaired final-head pass cannot rewrite an
initial failure. The stage-2 ledger's existing CI first-pass measure remains a separate metric.
Program boundary counts remain `refusal_source: program`; dispatched objective counts are `objective`.
Historical program review counts and objective failed-unit counts are different measurements, not interchangeable
quality rates. The gate reports optional operator decisions and rejected intakes separately.

### Recording and reading evidence

The read-only ledger reads `<state>/dispatch/outcomes.jsonl`, beside `reviews.jsonl`. State is the main checkout's
`.orbit`, or `ORBIT_STATE_DIR`. A separately launched trial collector writes one JSON object per task snapshot;
there is no automatic collector or acceptance runner in this change. The trial protocol must launch the independent
reruns and preserve their outputs. The ledger executes no commands from the file and makes no network calls unless
`--ci` is requested. `--ci` collects attempt metrics; it does not manufacture an objective snapshot.

Each snapshot is version 1, bound to the task and the PR derived from landing history. The collector reads the PR's
final `headRefOid` and merge time from GitHub, saves that response at `source`, obtains the required check result
and reruns the task's checks in a clean scratch checkout of that exact head. `session` must identify the collector,
not the worker. Each rerun also identifies its executing session and a retained log in `evidence`. After scanning
open and archived defect tasks at the end of the window, append a snapshot with `observed_through` set to that
scan's timestamp. Do not set it ahead of time. Last snapshot wins; a structurally invalid last snapshot is unknown,
and malformed JSON aborts the command instead of exposing an older green snapshot. Missing files stay unknown.

```json
{"version":1,"task":"T-000000000001","pr":12,"head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","session":"collector-session","source":"trial/pr-12.json","landed_at":"2026-10-01T00:00:00Z","observed_through":"2026-10-15T00:00:00Z","required_check":{"name":"ci-ok","head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","conclusion":"success","evidence":"trial/ci-run.json"},"acceptance_checks":[{"id":"AC1","command":"node --test acceptance.mjs","head":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","session":"verifier-session","exit_code":0,"evidence":"trial/AC1.log"}]}
```

Every criterion needs a rerun entry matching its ID and command; the expected exit comes from the task, defaulting
to zero. A missing criterion or evidence reference stays unknown. Snapshots and referenced artifacts are trusted
collector records, not authenticated attestations: the reader validates their shape, identity, independence markers
and coverage, but does not verify that an artifact's contents are honest or fetch its reference. Retain and inspect
those artifacts with the trial report. Off-machine records that were not transferred remain unknown.

A later bug task (open or archived) carries a `defects` frontmatter list. Each link explicitly identifies the causal
change and the timestamp at which its defect was observed, supported by a reproduction or failing regression test:

```yaml
defects:
  - task: T-000000000001
    pr: 12
    head: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
    observed_at: 2026-10-05T12:00:00Z
    evidence: "tests/regression.test.mjs: fails at the linked head, passes before it and with the fix"
```

Lint checks link shape. The ledger uses this field, not titles or keyword matches, and deduplicates each later task.
The later task must have a creation date on or after the landing date; observations before landing or in the future
do not count. Window membership uses `observed_at`, so a defect reported later can still be attributed to its actual
observation date. Attribution and the reproduction's correctness remain limitations of the recorded evidence.

### What the gate report cannot claim

Every JSON and text gate report states that objective outcomes test the recorded contract, not whether the work
solves the right problem. Incomplete requirements, weak or jointly mistaken tests, untested interactions, and defects
never linked or discovered after the window can all escape. An independently run weak test is still weak. A window
with no linked defect is not proof of defect absence or product fitness. Optional operator feedback can expose these
limits but is neither required nor silently substituted into the score. G4's report must state these limits alongside
its unchanged margins, including the provenance of any high-severity classification.

## Historical recommendation (superseded 2026-11-04)

1. **Run gate trials as program member units.** Stage 2 already assigns the bounded trial to "the planner and
   boundary seats, as any run". A program member run records `refusals` today with no new code, for Claude,
   Codex and Mirror units (chain/run.mjs carries the Mirror unit handover). Ops and headless dispatch then stay
   outside gate-backed promotion. Their rows still inform the operator, and their refusal check stays unknown.
2. **Close the provenance hole in the lint. Done (BF-MVZTJ9DSYON3).** The lint used to accept `refusals`, `pr`,
   `outcome`, `ci_attempts`, `first_pass`, `cycle_minutes` and `reason` on a session-form block, though its shape
   string excluded them and no writer produces them: the session branch (`if ('session' in a)`, now
   ops/backlog_cli.mjs:575) checked identity only, and `bad('refusals', …)` (line 598) checks type only. A
   hand-edited `refusals: 0` on a dispatched block would have counted as an observation with no observer. The
   session branch now refuses each run-only key by name, so the documented shape holds. This preserves the current
   policy; no committed block carried any of these keys.
3. **Do not build the proposed review observation until it is approved.** It adds a seat to dispatch, which is a
   workflow change for the operator, not a ledger change.

## Historical approval boundary (superseded 2026-11-04)

This note decides nothing. The following stay as they are until someone with the authority named changes them:

- **Unknown stays insufficient.** Missing refusal observations block a verdict. Treating a merged pull request, a
  green CI run or an absent review as zero refusals is a policy waiver. It needs the gate maintainer's separate,
  recorded approval in routing-evidence.md, first, as that note requires for its thresholds.
- **Scoped exceptions keep their own authority.** The native Mirror trial and any other scoped admission stand on
  their own records. None of them is relabelled as a gate pass by this note or by the proposed contract.

Decisions needed:

| Decision | Who | Options |
|---|---|---|
| Where gate-backed trials run | the operator | (a) program member runs only, which works today; (b) also dispatched work, which requires approving the proposed review seat and its feature task |
| Whether one observed row is enough | the gate maintainer | the current check passes on one observed row of five accepted (the probe above). Requiring an observation on every accepted candidate row, or a minimum observed count, is a stricter policy. It is a change to stage 2 in routing-evidence.md first, then to `gateReport` |
| Whether rejected intakes belong in the gate's count | the gate maintainer | stage 2 names `coordinator-refused` only, and the ledger adds rejected intakes. A dispatched count could only ever cover the first |

## Decisions recorded (2026-11-03)

The review-seat requirement below was superseded by the objective-outcome contract on 2026-11-04.

Taken under yolo during the Router v2 follow-up, with the operator present. The operator can override any of them;
none waives the current policy, and unknown stays insufficient until the tasks below land.

- **Where gate-backed trials run: (b1) dispatched work, with the operator as the review seat.** The operator no
  longer runs programs (6–8× slower than manual dispatch), so program-only trials would never produce evidence.
  The operator records accepted or refused on each trial pull request, at most five per candidate.
  [EN-MVZW9H8PAOFH](../../backlog/archive/en-mvzw9h8paofh.md) built the seat: `orbit review <pr> accept|refuse`
  (docs/CONFIG.md, "The operator review seat"), with `refusal_source` on every ledger row. A launched reviewing session (b2) stays proposed.
- **Coverage: every accepted trial unit needs an observed refusal check.** One observed row of five no longer
  suffices. [EN-MVZW9HCUX6J7](../../backlog/en-mvzw9hcux6j7.md) changes stage 2 in routing-evidence.md first, then
  `gateReport`.
- **Rejected intakes are reported, not gated.** The gate counts review refusals (`coordinator-refused` or a review
  `refused` line) only, matching stage 2's text, so program and dispatched rows measure the same thing.

## Reproduce

```bash
# The gate's null handling and the dispatched shape, in this checkout
grep -n "refusals: count(a.refusals)" ops/backlog_ledger.mjs
grep -n "c.refusals.accepted_observed === c.accepted" ops/backlog_ledger.mjs
grep -n "if (programKnown)" ops/backlog_cli.mjs
# Committed coverage: session-form blocks with refusals (0), run-form blocks with refusals
grep -h '^actuals:.*session:' backlog/archive/*.md backlog/*.md | grep -c refusals
grep -h '^actuals:.*run:' backlog/archive/*.md | grep -c refusals
# Review state of a dispatched pull request (one GitHub call)
gh pr view 984 --json reviewDecision,reviews
```
