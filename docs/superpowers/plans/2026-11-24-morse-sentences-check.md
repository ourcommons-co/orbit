# Morse Sentences Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Find out whether Jev can judge a sentence saying what changed, on examples built to be hard, before anything that
depends on it is built. Check 0c of the design.

**Architecture:** The first study's question, scorer parts and resume rule, on new works and written sentences. One writer; two
blind labellers; disputes are unknown. A control gives each sentence the wrong work, so a judge that reads the writer's style
and not the fit is caught. Everything is registered before the first label.

**Tech Stack:** Node built-ins, `experiments/jev/impact/` from the first study, the System One client, `claude` and `codex` CLIs.

**Spec:** [docs/superpowers/specs/2026-11-24-morse-alignment-design.md](../specs/2026-11-24-morse-alignment-design.md) (draft 3), "Check 0c"

[Documentation index](../../README.md)

## Global Constraints

- No CI: local until December, on this branch. Jev under USD 0.25. Caps in the checkpoint file: 220 writer and labeller turns, 360 Haiku turns.
  Headroom before every batch (`claudeHold` for Claude; `runTurn` checks Codex).
- `IMPACT_QUESTIONS` and `validateImpact` are the registered ones, unchanged. The request is `impactRequest({ change, work })` with `change` =
  `changeText({ kind: 'announced by another agent', task: { title: 'Announcement', summary: sentence }, files: paths })` and `work` = `workText({ task, files })`; the
  mapping is hashed in the registration. `paths` are the tracked files the writer names, as `--path` would.
- A work is a task landed since 1 October 2026 that is a receiver in neither the first study's sample nor `announced.json`, with at least two declared code paths. Files are
  shown as of its landing's first parent, so no reader sees the task's own work.
- One work is smoked through every stage first, outside the set. One Jev resume after a stop; a second stop is inconclusive.
- The held-out half opens once. Nothing here changes the first study's result.

## Review Focus

1. A writer that says whether it matters ("unchanged", "must now"): the sentence is refused and rewritten once, then its work is dropped whole. (Task 1)
2. Jev reading the writer's style and not the fit: the wrong-work control voids a pass. (Task 3)
3. A writer's model among its labellers: refused by the runner. (Task 2)
4. A work in both halves: never; halves are by work. (Task 1)
5. Too few left after drops and unknowns: the verdict is `too-few`, not a pass on what is left. (Task 3)

---

### Task 1: The set

**Files:** Create `experiments/jev/impact/sentences.mjs`; modify `tests/jev-impact.test.mjs` and its coverage map

**Interfaces, produces:** `worksFrom({ landings, used, seed, want: 95 }): [{ id, work, files, neighbour, rev }]` (`neighbour` is a tracked file its declared paths name);
`clues(sentence): string[]` (the banned words found); `frozen(works, written): { rows, dropped }` with `rows` `[{ id, work_id, kind, sentence, paths, work, half, weight: 1 }]`, `kind` one
of `alters`, `same-file`, `same-rule`, `elsewhere`; `swapped(rows, seed): rows` (each sentence with another work of its half, never its own).

Each work gets four sentences, at most 400 characters, written as the author of the change would: `alters` (the work would adjust, redo or wait); `same-file` and `same-rule` (a real change
in the same file, and in the same function, flag or rule, that it would carry on through); `elsewhere` (another part of the repository). The writer is `claude-opus-5-5`, shown the task, its
files and the neighbour's text. Banned, case-insensitive: `unchanged`, `unaffected`, `unrelated`, `remain`, `still work`, `no impact`, `does not affect`, `need not`, `must now`, `you should`, `your`.

- [ ] **Step 1: Write the failing tests**: `clues finds each banned word and passes a plain sentence`; `a used task is never a work`; `a work is in one half`; `the same seed gives the same set`; `kinds that differ over 15%
  in mean length are refused`; `a work missing a kind is dropped whole and counted`; `swapped never pairs a sentence with its own work or the other half`
- [ ] **Step 2: Run** `node --test tests/jev-impact.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement**; generation is resumable by work.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Smoke** one work outside the set; read its four sentences against the code yourself and fix the prompt until each kind is what it says. Then generate 95, freeze to
  `docs/research/morse-sentences/set.json` and commit. Expected: at least 80 works, 320 sentences. Fewer is **too-few**, reported now.

### Task 2: Register, label, answer

**Files:** Create `docs/research/morse-sentences.md`; modify `sentences.mjs`, `experiments/jev/impact/judge.mjs` (export its Haiku loop as `haikuAll(rows, { cap, done, save })`, the first study's command unchanged), the
tests, `docs/README.md`

Labellers: A `claude-sonnet-5-5` (the writer's family, not its model; reported) and B `gpt-6.1-sol`, six sentences a turn, from six works, never two kinds of one work together. They see the work, the files as of its
revision, the sentence and its paths, never the kind. Rubric: the first study's question, with *answer for the agent doing this work, hearing this sentence now; judge what it says, not how it is put.*

#### Registered rules

- **Truth** is agreement. A dispute is `unknown` and left out. Over 20% unknown stops it. Labels, not kinds, are the truth; how often they differ is reported by kind.
- **Enough**: in the held-out half, at least 35 impacts and at least 70 non-impacts written as `same-file` or `same-rule`; else **too-few**. (At 35, recall's lower end needs 32 hits: 0.776; 31 is 0.740.)
- **Threshold**: the highest with recall at least 0.95 on the fitting half. For Jev and Haiku alike.
- **Recall**, held out: at least 0.90, Wilson lower end at least 0.75.
- **False tells** `f`, held out: the rate on non-impacts written as `same-file` or `same-rule`, the population the reach filter lets through. `elsewhere` is reported, never averaged in.
- **Projected precision** `r·p / (r·p + f·(1−p))` at `p` 0.22: at least 0.75 at the point (at `r` 0.95 that is `f` at most 0.089), and at least 0.60 with `f` at its Wilson upper end. Reported, not barred, at 0.10.
- **The control**: every sentence with a wrong work. If Jev's AUC for `alters` against the two hard kinds there is within 0.10 of its AUC on the true works, a pass is **void**: it is reading the writer.
- **Against Haiku**: recall at most 0.05 below, spend per correct verdict lower.
- **pass** permits slice 2 in `watch` and nothing more. **void**, **too-few** and **fail** go to the operator; a fail or a void ends the judge.

- [ ] **Step 1:** Write the failing tests `the runner refuses a labeller that is the writer's model` and `a batch never holds two sentences of one work`; run (FAIL); implement; run (PASS).
- [ ] **Step 2:** Write the page with the rules above verbatim and the set, question, mapping and rubric hashes; commit `docs: register the sentences check` **before** any label.
- [ ] **Step 3:** Label (about 110 turns) and commit; then Jev on the true and the swapped works with `judgeAll`, Haiku on the true works with `haikuAll`, and commit.

### Task 3: Score and report

**Files:** Create `experiments/jev/impact/sentences-score.mjs`; modify the tests and `docs/research/morse-sentences.md`

**Interfaces, produces:** `projected({ recall, falseTells, share }): number`; `sentencesVerdict({ jev, haiku, control, counts }): 'pass' | 'void' | 'too-few' | 'fail'`

- [ ] **Step 1: Write the failing tests**: `projected(0.95, 0.089, 0.22) is at least 0.75 and 0.090 is not`; `34 impacts is too-few and so is 69 hard non-impacts`; `elsewhere never enters false tells`; `a control AUC within 0.10 voids a pass
  and does not turn a fail into one`; `an unknown is never a non-impact`; `--open twice is refused`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** on `fitThreshold`, `openOnce` and `wilson`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5:** Fit, open once, write the result whatever it is, with one independent review recomputing the numbers. Update the design's table. Commit.

## Agent decisions

- Agent decision (2026-11-24, yolo): written sentences, not waited-for ones. Why: no agent has announced anything; waiting measures nothing for months. Alternatives: wait for `watch` (rejected: builds
  first); reuse the 24 (rejected: easy, and seen).
- Agent decision (2026-11-24, yolo): a pass permits `watch` only. Why: written sentences cannot show the share of real ones that matter. Alternatives: permit `tell` (rejected: that); raise the bars (rejected: same gap).
- Agent decision (2026-11-24, yolo): disputes are unknown, with no third labeller. Why: two providers are available, so a third would share a family with one. Alternatives: Opus (rejected: the writer); Codex twice (rejected:
  not independent).
- Agent decision (2026-11-24, yolo): the real-sentence arm is dropped. Why: it decided nothing and its pairs are spent. Alternatives: keep it (rejected: that); make it a bar (rejected: spent labels).
