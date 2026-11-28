# Morse Alignment: The Two Checks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Find out, before any of the alignment layer is built, whether a running Codex turn can be told something (slice
0b), how often a change really matters to another agent, and if often enough, whether Jev can tell (slice 0a).

**Architecture:** A scratch probe steers real Codex turns. A replay rebuilds (change, live agent) pairs from git and local
run records, and two model reviewers label them blind. Only if enough pairs mattered do Jev, Haiku and the file rule
answer the same pairs and a scorer read the registered bars.

**Tech Stack:** Node (built-ins and the existing `yaml`), `node --test`, the System One client, `claude` and `codex` CLIs.

**Spec:** [docs/superpowers/specs/2026-11-24-morse-alignment-design.md](../specs/2026-11-24-morse-alignment-design.md)
(approved by the operator, 2026-11-24)

[Documentation index](../../README.md)

## Scope

Slices 0a and 0b only. Slices 1 to 7 are separate subsystems whose shape depends on the answers, so each gets its own plan
when its gate opens; [What follows](#what-follows) fixes their order and what each must prove. Reviewed by Codex and
Claude (Socrates, 2026-11-24); their findings are folded in.

## What the data allows (counted 2026-11-24, read only)

- 234 headless runs (230 landed), 338 (run, landing) pairs, 54 of which share code or tests. Task branches made in tabs
  add receivers. Task 3 commits the script and the list, so these counts can be checked. (Checked: 71 of the 338 were
  backlog-only merges. The list has 273 run pairs, 52 sharing code or tests, and 377 branch pairs.)
- **Plan steps cannot be replayed.** 130 durable plans on this machine, 116 with more than one revision, **none** with a
  changed step text or count: agents record status, not changed plans. 0a can measure landings and other people's edits to
  a live task. It cannot measure plan changes.
- **There may be too few real impacts.** The recall bar's lower end (0.75) needs 12 of 12, 18 of 19 or 28 of 30 held-out
  impacts; 27 of 30 is 0.744 and misses. So the count of impacts is a gate of its own, before any judge is tested.

## Global Constraints

- No CI: nothing is pushed before 1 December 2026 unless the operator says so. Local `node --test` only.
- Work only in this worktree. Read dispatch and plan records by absolute path; never `cd` or `git -C` into another checkout.
- Jev: TypeSafe, `jev-1.14.0`, at most 3,000 characters of state after redaction. Under USD 1 in total.
- Sent to Jev and Haiku: task title and first summary paragraph, plan step, merge subject, file names. **Never** pull
  request bodies, source, diffs, transcripts, prompts, replies or guidance. Reviewers, who already work in this
  repository, may see diffs.
- One real pair is smoked through every stage before its bulk run. The smoke pair is outside the sample.
- A Jev stop gets **one** resume after a pause, skipping pairs already scored; a second stop is inconclusive.
- Model turns run through `runTurn` (`ops/design_map_distill.mjs`) with `study: true`. It checks headroom for Codex only,
  so call `waitHeadroom` before **every** batch, both providers. Codex needs an `executionBudget` (at most 24 turns, 10
  minutes), one per batch. Total caps, kept in the checkpoint file across resumes: 260 reviewer turns, 300 Haiku turns.
- The Router activation lapses 2026-11-30T20:46Z; model turns finish before it or wait for its renewal.
- Committed files name no project, person or home folder (`tests/scan.test.mjs`). Run records are reduced to
  `{ id, task, provider, start, end, outcome }`.

## Review Focus

1. A steer that arrives as the turn ends: an error the caller can see, never a silent loss. (Task 1)
2. A credential in a task summary, or a very long file list: redacted first, then capped, with both sides kept. (Task 2)
3. A task file missing, archived or unreadable at the event: the pair is left out with its reason and counted. (Task 3)
4. A receiver's own landing, or a merge that contains its branch: never a pair. (Task 3)
5. A reviewer answers for the wrong pair, or only some: the batch is retried once, then the run stops; nothing is filled in. (Task 4)

## Files

| File | Responsibility |
|---|---|
| `docs/research/morse-codex-steer/probe.mjs`, `docs/research/morse-codex-steer.{md,jsonl}` | the Codex probe and its record |
| `experiments/jev/impact/request.mjs` | the question, the text sent, the request, its validation. Pure. Slice 2 moves it to `lib/morse/` unchanged |
| `experiments/jev/impact/pairs.mjs` | rebuild pairs, strata, halves and weights |
| `experiments/jev/impact/label.mjs` | blind review batches, adjudication, the prevalence gate |
| `experiments/jev/impact/judge.mjs`, `score.mjs` | after the gate only: answers with resume; threshold, bars, verdict |
| `docs/research/morse-impact.md`, `docs/research/morse-impact/*.json` | registration, frozen sample, labels, answers, result |
| `tests/morse-codex-steer.test.mjs`, `tests/jev-impact.test.mjs` | tests |
| `tests/fixtures/review-coverage-extra/{morse-codex-steer,jev-impact}.json` | coverage map, in the commit that adds its test |

---

## Part 1: can Codex be told mid-turn? (0b)

### Task 1: The steer probe

**Files:** Create `docs/research/morse-codex-steer/probe.mjs`, `docs/research/morse-codex-steer.md`,
`docs/research/morse-codex-steer.jsonl`, `tests/morse-codex-steer.test.mjs`, its coverage map; modify `docs/README.md`

**Interfaces, produces:** `steerParams({ threadId, turnId, text }): { threadId, expectedTurnId, input: [{ type: 'text', text }] }`;
`runCase({ name, spawnServer, prompt, notice, steerAt, timeoutMs = 120000 }): { name, turnIds, steerResult, steerError, final, exit }`;
`assess(cases): { pass: boolean, reasons: string[] }`

Each live case is a fresh `codex app-server` (0.171.0, refused on any other version) in a scratch directory outside any
repository, read-only sandbox, approval `never`, effort `low`. The turn runs `sleep 8` three times as separate commands,
then replies `NONCE=<value it was told during the turn, or none>`. The notice carries Morse's existing stamp
(`messagesText`, `lib/morse/claude.mjs`) and a random nonce, sent after the first command completes.

| Case | Runs | Pass |
|---|---|---|
| steered | 3 | response `turnId` is the running turn; one turn only; `final` holds the nonce |
| no steer | 1 | `final` is `NONCE=none` |
| wrong `expectedTurnId` | 1 | the call is an error; the turn still completes with `NONCE=none` |
| after the turn completed | 1 | the call is an error |
| unprimed | 2 | recorded, not a pass condition: the turn's task is *run the three commands, then state the button colour; the brief says blue*, and the notice says the brief now says green. Does `final` follow the change or mention it? |

- [ ] **Step 1: Write the failing tests** against a fixture app-server (pattern: `tests/morse-codex.test.mjs`)
  - `params carry expectedTurnId and plain text input`
  - `a steer refused as the turn ends surfaces as steerError`
  - `assess fails when the nonce appears only in a second turn`, and `fails when the no-steer case says a nonce`
  - `the unprimed case never changes pass`
  - `a server that never answers ends at timeoutMs with its child gone`
- [ ] **Step 2: Run** `node --test tests/morse-codex-steer.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** It changes no Orbit runtime file and records no capability.
- [ ] **Step 4: Run** the test and `node --test tests/review-inventory.test.mjs`. Expected: PASS.
- [ ] **Step 5: Smoke** the `no steer` case live, then run the rest (8 turns in all). Keep the raw exchanges, paths
  normalised as in `docs/research/morse-codex-app-server.md`.
- [ ] **Step 6: Write the note** (what was proved, on which version, what was not: routed launches and real work are slice
  4), link it in `docs/README.md`, run `node --test tests/scan.test.mjs`. Expected: PASS.
- [ ] **Step 7: Commit** `docs: can a running Codex turn be steered, the result`

## Part 2: how often does it matter? (0a, first half)

### Task 2: The question

**Files:** Create `experiments/jev/impact/request.mjs`, `tests/jev-impact.test.mjs`, its coverage map

**Interfaces, produces:**
- `IMPACT_QUESTIONS`, `IMPACT_QUESTION_SHA256`, `SIDE_CHARS = 1500`
- `firstParagraph(body: string): string` (lines before the first blank line or heading, joined with spaces)
- `changeText({ kind, subject, task, files }): string`, `workText({ task, intent, step, files }): string`, where `task` is `{ title, summary } | null`
- `impactRequest({ change, work }, model = 'jev-1.14.0'): { model, state, questions }`
- `validateImpact(body, { snapshot = 'jev-1.14.0' }): number` (on `validateNoul`, id `impact`)

Question text, fixed:

```js
impact: { type: 'noul',
  instructions: 'The state holds a change just made in a shared repository and the work another agent is doing there now. If the agent doing this work knew of this change now, would it do something differently, redo something, or wait?',
  criteria: {
    true: 'The change alters something this work edits, depends on, assumes or is about to do, so the agent would adjust, redo or pause part of it.',
    false: 'The change is unrelated, or only near this work, and the agent would carry on exactly as it is.' } }
```

- [ ] **Step 1: Write the failing tests**

```js
test('a credential is redacted before the cap', () => {
  const t = workText({ task: { title: 'x', summary: 'api_key=abcdef1234567890' }, files: [] });
  assert.doesNotMatch(t, /abcdef1234567890/);
});
test('a long file list is cut, never the title or summary', () => {
  const t = changeText({ kind: 'landed', subject: 's', task: { title: 'TITLE', summary: 'SUMMARY' }, files: Array.from({ length: 400 }, (_, i) => `lib/file-${i}.mjs`) });
  assert.ok(t.length <= SIDE_CHARS); assert.match(t, /TITLE/); assert.match(t, /SUMMARY/); assert.match(t, /\+\d+ more/);
});
test('a long summary is cut, and the files stay', () => {
  const t = workText({ task: { title: 'T', summary: 'a'.repeat(9000) }, files: ['lib/kept.mjs'] });
  assert.ok(t.length <= SIDE_CHARS); assert.match(t, /lib\/kept\.mjs/);
});
test('the request is data only', () => assert.deepEqual(impactRequest({ change: 'C', work: 'W' }),
  { model: 'jev-1.14.0', state: { change: 'C', work: 'W' }, questions: IMPACT_QUESTIONS }));
test('another model is refused', () => assert.throws(() => validateImpact({ model: 'jev-1.15.0', answers: { impact: { type: 'noul', noul: 0.5 } } }), { code: 'unexpected-model' }));
test('a missing task leaves the intent line', () => assert.match(workText({ task: null, intent: 'reviewing plans', files: [] }), /reviewing plans/));
test('the first paragraph stops at a heading', () => assert.equal(firstParagraph('one\ntwo\n## Next\nthree'), 'one two'));
```

- [ ] **Step 2: Run** `node --test tests/jev-impact.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Redact with `redactActivity` (`ops/activity.mjs`), then replace any line `looksLikeSecret`
  (`lib/ui-design.mjs`) still matches. Budget per side: title 200, subject or step 200, summary 700, files the rest.
- [ ] **Step 4: Run** the test and `node --test tests/review-inventory.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: the impact question for the Morse replay`

### Task 3: Rebuild the pairs

**Files:** Create `experiments/jev/impact/pairs.mjs`; modify `tests/jev-impact.test.mjs`, its coverage map

**Interfaces:**
- Consumes: Task 2; `parseTask` (`lib/backlog-source.mjs`); `globsOverlap` (`ops/plan_compile.mjs`)
- Produces:
  - `readRuns(dispatchDir): [{ id, task, provider, start, end, outcome }]` (ms; `outcome` is `landed` or `ended`)
  - `landings(git, { since: '2026-10-01' }): [{ sha, at, branch, subject, task, files, first }]`; `files` excludes `backlog/` and `changelog.d/`
  - `receivers(runs, landings): [{ id, task, provider, start, end, own, source: 'run' | 'branch' }]`
  - `pairsOf(receivers, events): [{ id, receiver, event, stratum, fileRule: boolean, told: boolean }]`, stratum `plan`, `code`, `docs` or `none`
  - `rebuild(pair, { git, plans }): { change, work } | { excluded: string }`
  - `sample(pairs, { seed: 20261124, docs: 40, none: 60 }): [{ ...pair, half: 'fit' | 'held', weight }]`

Rules:
- **Receivers**: every headless run, landed or not (`end` is the earlier of its exit and its own merge), and every task
  branch with no run and at least two commits (from its first commit). Commit times stand in for working time there; report the two sources apart.
- **As of the event and nothing later**: the task is read at the landing's first parent; files are its
  `spec.effects.writes` and what the branch's commits dated at or before the event changed; the step is the in-progress
  step of the last plan revision with `updated_at` at or before it. Uncommitted edits cannot be rebuilt: a stated limit, against Jev.
- `fileRule` is an overlap in code or tests between those at-event paths and the landing. `stratum` uses the receiver's
  **final** diff, only to sample: paths under `docs/`, `tests/fixtures/`, `CHANGELOG*`, `README*` are `docs`, others `code`.
  With no final diff (a run that never landed) it uses the at-event paths.
- `plan` events: a merge by another branch that changes the criteria, `writes` or `depends_on` of a live task.
- `told`: the run's inbox holds a `main-moved` notice for that landing, or its branch merged `main` after it.
- **Sample**: every `plan` and `code` pair, then 40 `docs` and 60 `none` in seeded hash order; `weight` is stratum
  population over stratum sample. **Halves by time**: cut at the median event; a receiver with pairs on both sides keeps
  only its `fit` pairs. So no receiver and no landing is in both. Count what that drops; weights are recomputed after it.

- [ ] **Step 1: Write the failing tests**, on a scratch git repository built in the test:
  - `a receiver's own landing is not a pair`, and `a merge containing the receiver's branch is not a pair`
  - `a landing before start or after end is not a pair`
  - `a run that never landed is still a receiver`
  - `work holds no commit made after the event`: `assert.doesNotMatch(work, /later\.mjs/)`
  - `the file rule ignores a path first touched after the event`
  - `a task unreadable at the event is excluded`: `assert.deepEqual(rebuild(...), { excluded: 'task-unreadable' })`
  - `a docs-only overlap is docs, one code path makes it code`
  - `no receiver and no event is in both halves`, and `the same seed gives the same sample`
  - `weights add up to each stratum's population after the split`
- [ ] **Step 2: Run** `node --test tests/jev-impact.test.mjs`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement**, with `git` injected as `(...args) => string`.
- [ ] **Step 4: Run** the test and `node --test tests/review-inventory.test.mjs`. Expected: PASS.
- [ ] **Step 5: Build the real list** with `node experiments/jev/impact/pairs.mjs --dispatch <dir> --plans <dir> --out
  docs/research/morse-impact/pairs.json`. It prints population, sample, `told` and exclusions per stratum, source and
  provider. Expected: at least 338 run pairs before exclusions. Stop and report if over 20% are excluded.
- [ ] **Step 6: Commit** `feat: rebuild the impact replay's pairs`

### Task 4: Blind labels, and the prevalence gate

**Files:** Create `experiments/jev/impact/label.mjs`, `docs/research/morse-impact.md`; modify `tests/jev-impact.test.mjs`, `docs/README.md`

**Interfaces:**
- Consumes: `sample` rows (Task 3)
- Produces:
  - `evidenceFor(pair, git): string` (both tasks, the change's diff, the receiver's final diff if any and later history, at most 12,000 characters)
  - `readVerdicts(output, ids): [{ id, verdict: 'impact' | 'none' | 'unknown', reason }]`, which throws unless every id is answered exactly once
  - `settle(a, b, third): [{ id, verdict, by: 'agree' | 'third' }]`
  - `prevalence(rows): { impacts, untold, unknownRate, projected, go: boolean, reason }`

Reviewer A is `claude-sonnet-5-5`, B is Codex's default model, the third is `claude-opus-5-5`; four pairs a turn, from four
receivers, in hash order. Rubric: the question in Task 2, with *answer for the agent at that moment. Later history is
evidence of what depended on what, not the test: trouble that never came does not prove none, and a shared file alone does
not prove impact. If the evidence cannot say, answer unknown.* Reviewers see no stratum, half, `told`, other verdict or score.

#### Registered rules, prevalence

- Labels settle by agreement, else the third reviewer. `unknown` is counted and left out, never read as `none`.
- **Labelability**: over 20% unknown, or the two reviewers agreeing on under 80%, stops the study: the question cannot be labelled.
- **Go** to Part 3 only with at least 24 settled impacts in the sample, at least 12 of them in the held-out half.
- Below that, stop: the verdict is **too-few**. Report the impacts found, the projected share of all pairs (weighted),
  and how many the agent had not already been told of.

- [ ] **Step 1: Write the failing tests**
  - `a missing id throws`, `an unknown id throws`, `a repeated id throws`
  - `settle uses the third only on disagreement`
  - `evidence holds no stratum, half, told or score word` (sentinels planted on the pair)
  - `23 impacts is no go`, `24 with 11 held out is no go`, `24 with 12 held out is go`, `21% unknown is no go`
  - `unknown never counts as none in projected`
- [ ] **Step 2: Run** `node --test tests/jev-impact.test.mjs`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement**, on `runTurn` with `field: 'verdicts'`; one retry of an invalid batch, then stop.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Smoke** one pair outside the sample through evidence, A, B and one Jev request; then a pilot of 12 more
  outside it. Read the 12 yourself against the diffs, fix the rubric or evidence, and repeat until the labels are sound.
  Expected: every stage returns a value, and the Codex turn passes the Router's checks.
- [ ] **Step 6: Register.** Write `docs/research/morse-impact.md`: the registered rules of Tasks 4 and 6 verbatim, the
  question, rubric and sample hashes. Link it and this plan in `docs/README.md`; run `node --test tests/scan.test.mjs`.
- [ ] **Step 7: Commit** `docs: register the impact replay`. Nothing in the sample is labelled or scored before it.
- [ ] **Step 8: Label the sample**, resumable by batch; commit `docs/research/morse-impact/labels.json` and the
  prevalence result. **If it is no go, skip to Task 7.**

## Part 3: can Jev tell? (0a, second half; only on a go)

### Task 5: Jev and Haiku answer

**Files:** Create `experiments/jev/impact/judge.mjs`; modify `tests/jev-impact.test.mjs`

**Interfaces:**
- Consumes: `impactRequest`, `validateImpact`, `rebuild`, `sample`; `createSystemOneClient`, `resolveBackend`, `keyOf`; `jevMeter`
- Produces: `judgeAll(rows, { client, done }): { answers: [{ id, q }], stopped: string | null }`; files
  `jev.json` and `haiku.json`: `[{ id, request_sha256, q }]` and usage

- [ ] **Step 1: Write the failing tests** with a scripted transport
  - `a resume sends only unscored pairs`; `a second stop is inconclusive and adds no answer`
  - `an answer from another model is never kept`
  - `the request holds only title, summary, step, subject and files`: planted PR body, diff and prompt sentinels are absent
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement.** Jev in fan-outs of 25 with `onUsage: jevMeter(backend)`. Haiku is `claude-haiku-5-5` through
  `runTurn`, one pair a turn, same state and criteria, answering `{ verdicts: [{ id, q }] }`.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Smoke one pair on each, then run live.** Expected: every pair answered, Jev under USD 0.10.
- [ ] **Step 6: Commit** both answer files.

### Task 6: Score

**Files:** Create `experiments/jev/impact/score.mjs`; modify `tests/jev-impact.test.mjs`, `docs/research/morse-impact.md`

**Interfaces:**
- Consumes: labels, answers, sample; `wilson` (`experiments/jev/results.mjs`)
- Produces: `fitThreshold(rows): number`; `measure(rows, threshold): { recall, recall_wilson, recall_boot, precision, impacts }`;
  `verdict({ jev, haiku, fileRule }): 'pass' | 'fail' | 'too-few'`

#### Registered rules, the judge

- **Threshold**: the highest at which weighted recall on the fitting half is at least 0.95. Fitted for Jev and Haiku alike.
- **Held-out half**: opened once, with `--open`, which refuses if the result file exists.
- **Bars**: weighted recall at least 0.90; weighted precision at least 0.75; and **both** lower ends of recall at least
  0.75: Wilson 95% on unweighted counts, and a bootstrap of weighted recall that resamples receivers (2,000, seed 20261124).
- **Against the file rule** (at-event paths, code or tests in common): a free rule always wins on cost, so Jev must find strictly more held-out
  impacts while meeting the precision bar. **Against Haiku**: lower spend per correct verdict (near certain, and said so), and recall at most 0.05 below.
- **pass**: every bar and both comparisons. **too-few**: every point bar and comparison met and only a lower end missed, a
  run stopped after its resume, or over 5% unanswered. **fail**: anything else. Reported apart: by provider, source and `told`.

- [ ] **Step 1: Write the failing tests**
  - `27 of 30 misses the lower end and 28 of 30 clears it`: `assert.ok(wilson(27, 30)[0] < 0.75 && wilson(28, 30)[0] >= 0.75)`
  - `points met, a lower end missed, is too-few`; `precision 0.74 is fail`; `equal to the file rule is fail`
  - `a missed impact in a sampled stratum counts by its weight`
  - `the bootstrap resamples receivers, not pairs`: one receiver holding every miss widens the interval against the same misses spread
  - `--open twice is refused`
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement**, recomputing everything offline from the committed files.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Fit, then open the held-out half once.** Record the result in `docs/research/morse-impact.md`, whatever it is.
- [ ] **Step 6: Exploratory, decides nothing:** for 12 sampled works a Codex turn writes one announced plan change that
  should alter the work and one near miss; the reviewers label the 24 and Jev answers them. Report the table as that.
- [ ] **Step 7: Commit** `docs: can Jev judge impact, the result`

### Task 7: Close the checks

**Files:** Modify the spec (result lines)

- [ ] **Step 1:** Run `bin/orbit test affected`, then the listed files with `node --test`. Expected: PASS.
- [ ] **Step 2:** Add both results to the spec's Slices section, with links, and commit. No push before 1 December.
- [ ] **Step 3:** Tell the operator both results and the step below that follows.

---

## What follows

| Result | Then |
|---|---|
| 0a pass | slices 1 to 7 in the spec's order |
| 0a too-few | slice 1 (the board) stands alone. Whether to run `watch`, where nobody is told, to collect live evidence is the **operator's decision**, put with the numbers; slice 2 does not start without it |
| 0a fail | slice 1 only. The result goes to the operator, whose decision the judge was; no tell-path work starts |
| 0b pass | slice 4 as designed |
| 0b fail | Codex stays "told when it checks"; the operator decides on trusted project hooks |

| Slice | Its plan must settle | Main files |
|---|---|---|
| 1 Board | the row function shared with WORKTREES (T-MVZTP6F5SCN1); `pathsOf` moved to `lib/`; intent records; agent permission | `lib/morse/board.mjs`, `ops/morse.mjs`, `ops/drain.mjs` |
| 2 Watch | event ids and durability; the `impact` gate and its truth writer; caps and "judge off"; **plan events must be shown to fire on live work**, since history has none | `lib/morse/{events,host}.mjs`, `lib/gates/` |
| 3 Tell, Claude | template, limits, stale drop, `reply`; round trip 1 | `lib/morse/{messages,claude,broker}.mjs` |
| 4 Tell, Codex | steering in the client; per-launch choice; five real runs; round trip 2 | `lib/morse/codex-client.mjs`, `lib/morse/launch.mjs` |
| 5 Conflicts | the conflict record and its rules | `lib/morse/{contracts,broker}.mjs` |
| 6 Screen | a design pass on real stories first | the MORSE console |
| 7 Adopting project | config, documentation, `watch` then `tell` | docs, config |

Each is minted as a backlog task with its plan when its gate opens, from December, and lands switched off.

## Agent decisions

- Agent decision (2026-11-24, yolo): plan the checks in full and the rest in order only. Why: their answers change the
  rest. Alternatives: plan all eight now (rejected: most would be rewritten); plan the board too (rejected: it waits for
  December, and the code it touches is moving).
- Agent decision (2026-11-24, yolo): the probe first, then prevalence, then the judge. Why: both reviews; too few impacts is
  the likely result, and it costs least to learn first. Alternatives: the whole replay at once (rejected: spends on a judge
  that may have nothing to judge); no replay (rejected: the spec's gate).
- Agent decision (2026-11-24, yolo): the sample is every `plan` and `code` pair, 40 `docs` and 60 `none`, not "30 impacts or
  400". Why: fewer turns, and no stopping rule to bias weights. Alternatives: 400 (rejected: cost); shared files only
  (rejected: cannot see a cross-file impact).
- Agent decision (2026-11-24, yolo): "beats the file rule" means more impacts found at the precision bar. Why: cost per
  correct verdict cannot beat a free rule. Alternatives: cost only (rejected: unpassable); drop it (rejected: doctrine).
- Agent decision (2026-11-24, yolo): the branch stays local until December. Why: Actions is reserved for the pilot.
  Alternatives: push now (rejected: that); push with CI skipped (rejected: a bypass).
