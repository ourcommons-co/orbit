---
id: EN-MW1D2UF82KQW
title: Einstein proposals carry a falsifier; orbit einstein outcomes joins verdicts and landing state into OUTCOMES.md, which the next brief reads
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-the-prompt-is-written-to-tmp-claude-0-home-user.md", session: 21bd9313-c9b0-4970-9a11-ccd8234f42ef }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`parseProposals` accepts an optional `falsifier` on a problem record: either a mapping `{command, baseline, window}` (a read-only shell command, the baseline reading it gave at proposal time, and the dated window or HEAD it was read against) or the string `none — <reason>`; a record with a falsifier of any other shape is rejected like every other malformed field, and a record without one still parses. The brief's example proposal shows both forms. Nothing in this task executes a falsifier. The test 'parseProposals carries a falsifier mapping or a none reason and refuses any other shape' in tests/einstein-brief.test.mjs proves it."
    check:
      command: "grep -q \"^test('parseProposals carries a falsifier mapping or a none reason and refuses any other shape'\" tests/einstein-brief.test.mjs && node --test tests/einstein-brief.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit einstein outcomes` (ops/einstein_outcomes.mjs) over a fixture pool, state dir and backlog writes one `<run>/OUTCOMES.md` per run that has at least one qualified or parked/rejected proposal, with one record per proposal: the operator's verdict and reason from qualified.json/verdicts.json (or `unqualified`); for a graduated proposal the task id, its status read from the task file, and whichever of `actuals` pr, outcome, ci_attempts, cost_usd, run, unit are present, each absent one printed `unknown` (a dispatch close records `session` and `harness` and none of pr/outcome), never `not landed`; a graduated task is found in `backlog/` or, once closed and archived, `backlog/archive/`; the proposal's recorded `falsifier` verbatim with a `readings:` list that this task leaves empty; and the date and HEAD of this join. The file carries raw fields and ids, no interpretation. Re-running rewrites the file in place and never doubles a record; a run with no verdicts gets no file. Nothing is written to host state, the map or memory."
    check:
      command: "test -f tests/einstein-outcomes.test.mjs && node --test tests/einstein-outcomes.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The rendered Einstein brief names `<pool>/*/OUTCOMES.md` among the files the investigator reads before the repeat check, says it holds the operator's verdicts with reasons and each graduated task's landing state for earlier proposals, and tells the investigator to read those files and the traces themselves rather than a summary, and to write its own reading of them in SHORTLIST.md. The test 'the brief names OUTCOMES.md and asks for the raw files' in tests/einstein-brief.test.mjs proves it."
    check:
      command: "grep -q \"^test('the brief names OUTCOMES.md and asks for the raw files'\" tests/einstein-brief.test.mjs && node --test tests/einstein-brief.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/EINSTEIN.md documents the `falsifier` field (both forms, not executed by this command), `orbit einstein outcomes` and OUTCOMES.md's record fields with `unknown` semantics; changelog.d/en-mw1d2uf82kqw.md says the next `orbit update` adds the command and that it writes only to the pool."
    check:
      command: "grep -q 'einstein outcomes' docs/EINSTEIN.md && grep -q 'OUTCOMES.md' docs/EINSTEIN.md && grep -q 'falsifier' docs/EINSTEIN.md && grep -q 'einstein outcomes' changelog.d/en-mw1d2uf82kqw.md"
      expected_exit: 0
  - id: AC5
    done: false
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/einstein_pool.mjs }
    - { kind: path, ref: ops/einstein_brief.mjs }
    - { kind: path, ref: ops/einstein_qualify.mjs }
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: fixture, ref: tests/helpers/ops-fixture.mjs }
    - { kind: doc, ref: docs/EINSTEIN.md }
  outputs:
    - { kind: path, ref: ops/einstein_pool.mjs, ac: [AC1] }
    - { kind: interface, ref: "orbit einstein outcomes", ac: [AC2] }
    - { kind: path, ref: tests/einstein-outcomes.test.mjs, ac: [AC2] }
    - { kind: path, ref: ops/einstein_brief.mjs, ac: [AC1, AC3] }
    - { kind: doc, ref: docs/EINSTEIN.md, ac: [AC4] }
  effects:
    writes: [ops/einstein_pool.mjs, ops/einstein_brief.mjs, ops/einstein.mjs, ops/einstein_outcomes.mjs, lib/operator-help.mjs, tests/einstein-brief.test.mjs, tests/einstein-outcomes.test.mjs, docs/EINSTEIN.md, changelog.d/en-mw1d2uf82kqw.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22f94-6ebe-7fc0-84b4-28c1f07d9b95, usage: { input: 92649, cache_read: 712832, output: 7865 }, context_pct: 18.1 }
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: the falsifier schema, outcomes join and Einstein brief do not depend on programs; the downstream end trigger moves to drains in EN-MW3FCCLJ9KX4, which follows up EN-MW1E5UMS3FSL.

Einstein's pool records what was proposed and the host records what the operator decided (`qualified.json`,
`verdicts.json`), but the next run is handed only the last 20 `runs.jsonl` rows (`ops/einstein_brief.mjs:27`,
`ops/einstein.mjs:161-162`): id, lenses, outcome, count. Whether a graduated task landed sits in its task file's
`actuals`; the lens graduation rate exists only in the Ops view (`ops/einstein_view.mjs:63-78`). So a run cannot
learn that a lens's proposals land, or that a family of hypotheses was parked three times for the same reason.

This task is the deterministic half of closing that loop: a join, written as a raw per-run artifact in the pool,
and a brief that sends the investigator to it. It executes nothing. The second half, replaying each proposal's
falsifier under explicit limits and triggering the join at a program's end, is EN-MW1E5UMS3FSL and depends on this.

It follows the Meta-Harness finding that a proposer given scores alone did no better than one given summaries,
and that raw traces were what helped (Lee et al., arXiv 2603.28052, Table 3: medians 34.6 / 34.9 / 50.0, on text
classification), so OUTCOMES.md is raw fields, not a number and not a digest; and the design-map rule that accepted
or rejected feedback should change what the agent investigates next (UXAI-S009).

## Shape

- **Falsifier.** A proposal's `test_result` already records the probe; the falsifier is the same probe written so
  it can be re-read later: a read-only command, the reading it gave, and the window. A proposal that no command can
  measure says `none — <reason>`; the method doc forbids invented scores. Recording it here is what makes the
  replay task possible; this task only parses and carries it.
- **`orbit einstein outcomes`.** Host-owned, like qualification. For each run with a verdict it joins
  `qualified.json` → the task file (`origin.via: einstein` and `origin.run` are the back-link,
  `ops/einstein_qualify.mjs:81-83`) and its `actuals` (`ops/backlog_cli.mjs:40-45, 468`), and writes
  `<run>/OUTCOMES.md`. Absent fields are `unknown`: a task closed outside BATCH has no pr or outcome, and an
  unlanded task is simply still open. Outcomes are per machine, as `qualified.json` is today.
- **Brief.** The investigator reads OUTCOMES.md files alongside earlier PROPOSALS.md before the repeat check and
  writes its own reading in SHORTLIST.md. Do not have the host summarise them into the brief.

## Decisions carried from the seedling note

- Operator decision (2026-11-04): narrow the Meta-Harness areas to three tasks: per-unit trace paths in briefs-report
  (EN-MW1D2UJ41PWU), a falsifier field plus an outcomes join into the next Einstein brief (this task), and a memory
  body citation rule (EN-MW1D2UMZQP9U); E, F and a run source class close as recorded decisions (DO-MW1D2UR0XMZP);
  the harness lens waits for briefs-report's trace paths.
- Operator decision (2026-11-04): area A takes option 1 with the program-end trigger: a `falsifier` field in
  PROPOSALS.md; `orbit einstein outcomes` joins qualified.json, verdicts.json and task actuals, re-runs falsifiers
  read-only and writes `<run>/OUTCOMES.md` in the pool; `programEnded` also starts it, schedule-gated like the map
  refresh; the brief names OUTCOMES.md. No run-produced file lands in the repository from a hook.
- Operator decision (2026-11-04): after Socrates, split A: this task is the join (A1); the falsifier replay under
  explicit limits and the program-end trigger are EN-MW1E5UMS3FSL (A2), which depends on this one. Reason: A1
  already closes the verdict-feedback loop with nothing executed; replay limits are unproven and deserve their own
  acceptance.
- Agent decision (2026-11-04, yolo): absent landing fields print `unknown`, never `not landed`. Why: a non-BATCH close records no pr or outcome (`ops/backlog_cli.mjs:548`), and an open task is not a failed one. Alternatives: `not landed` for any missing pr (rejected: wrong for Ops and headless closes); skip proposals without BATCH actuals (rejected: hides exactly the operator-closed tasks the next run should know about).

## Where the code is (checked at 43cd7f01, 2026-11-27)

`parseProposals` is in ops/einstein_pool.mjs and drops any field it does not list; `falsifier` appears today only
inside the brief's example text (ops/einstein_brief.mjs line 18). Its existing tests are in
tests/einstein-brief.test.mjs (line 58), not tests/einstein.test.mjs, so AC1's test goes there. There is no
ops/einstein_outcomes.mjs and no OUTCOMES.md anywhere.

Two things have changed since this task was written, and AC2 now names both:

- `actuals` has a second shape. A task closed by an Ops or headless dispatch (a drain's or Morse's worker) records
  `{ session, harness, model?, cost_usd?, usage? }` and no `run`, `unit`, `pr` or `outcome`
  (ops/backlog_cli.mjs, the comment at lines 49-53 and `ACTUALS_FIELDS` at 521). Most tasks close that way now. The
  join prints the fields that are present and `unknown` for the rest, for either shape.
- A closed task may sit in `backlog/archive/`. The join looks in both folders.

The changelog entry is a fragment, changelog.d/en-mw1d2uf82kqw.md: CI refuses a direct edit to CHANGELOG.md's
[Unreleased]. Files this task creates: ops/einstein_outcomes.mjs, tests/einstein-outcomes.test.mjs and that
fragment. AC1 and AC3 grep for their named tests at the start of a line, so both fail today; AC2 fails because its
test file does not exist. Points: 5 (4 is not on the scale).

## Tests that prove it

- tests/einstein-brief.test.mjs: `parseProposals` over hand-built records with each falsifier form (the mapping,
  `none — <reason>`), a number, a mapping missing `window`, and no falsifier.
- tests/einstein-outcomes.test.mjs: the command as a child process over a fixture pool, state dir and backlog
  (tests/helpers/ops-fixture.mjs, `withoutOrbitEnv`): a graduated task with BATCH actuals, one closed outside BATCH
  (dispatch-shaped actuals, `unknown` fields), one closed and archived, one still open, a parked and a rejected proposal with reasons, a run with no verdicts (no
  file), and the idempotent re-run.
- tests/einstein-brief.test.mjs: the rendered brief names OUTCOMES.md and the raw-reading instruction.

Agent decision (2026-12-01, yolo): write OUTCOMES.md as fenced YAML with raw per-proposal fields and refuse mismatched task provenance before writing. Why: this preserves the recorded values in a readable, reusable artifact and avoids attributing another run's task. Alternatives: prose summaries (rejected: hides raw evidence); trust task id without the Einstein back-link (rejected: can attribute unrelated task actuals).
