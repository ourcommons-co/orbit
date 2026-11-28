---
id: RS-MWYXU64RVM49
title: Find real task-lesson pairs in Orbit's own history and decide whether the memory outcome trial can run
type: RS
status: DONE
owner: agent
stream: plan
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "A committed script, docs/research/project-memory-outcome/eligibility.mjs, and its record, eligibility.json, hold the eligibility search over Orbit's own history: one entry per candidate family with the six conditions of the rule below, each true or false with its evidence (run ids, pull request numbers, task ids, commit SHAs), and the verdict. `eligibility.mjs --verify <record>` re-derives the verdict from the record by the registered rule (eligible exactly when two or more families meet all six) and refuses a record with keys outside its schema or any string over 200 characters, so no lesson text or run excerpt can be committed. The note docs/research/project-memory-outcome.md reports the search, the verdict and their limits."
    check:
      command: "d=docs/research/project-memory-outcome && test -s $d/eligibility.mjs && node --check $d/eligibility.mjs && node $d/eligibility.mjs --verify $d/eligibility.json && grep -Fq 'eligibility.json' docs/research/project-memory-outcome.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The verdict's branch is carried out. Eligible: the record's `minted` lists the seven tasks named under 'If eligible' below, each exists in backlog/ and is in EN-MWYXU5YGEKC2's `depends_on`. Stop: the record's `move_to_instructions` lists (possibly empty) the lessons that belong in instructions, a test or a guard, and `moved_by` names the task minted to move them, or null when the list is empty. Either way docs/research/project-memory-delivery.md carries a dated revision naming this task: open decision 0 answered no, gate A as a replay rather than a drain, and this verdict."
    check:
      command: "node -e \"const fs=require('fs'),r=JSON.parse(fs.readFileSync('docs/research/project-memory-outcome/eligibility.json','utf8')),en=fs.readFileSync('backlog/en-mwyxu5ygekc2.md','utf8');const ok=r.verdict==='eligible'?Array.isArray(r.minted)&&r.minted.length===7&&r.minted.every(id=>fs.existsSync('backlog/'+id.toLowerCase()+'.md')&&en.includes(id)):r.verdict==='stop'&&Array.isArray(r.move_to_instructions)&&(r.move_to_instructions.length===0)===(r.moved_by===null);process.exit(ok?0:1)\" && grep -q 'RS-MWYXU64RVM49' docs/research/project-memory-delivery.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: the note's '## Review' section reports one Socrates turn each from Claude Code and Codex on the record and the note before the verdict was final (`node ops/socrates.mjs --reviewer claude|codex --file docs/research/project-memory-outcome.md --context .`), and what changed because of them. That each claimed family is real, that the committed files hold no lesson text, and that nothing from another project is in them, are reviewed in the pull request; the check proves only that the section exists and names the protocol."
    check:
      command: "grep -q '^## Review' docs/research/project-memory-outcome.md && grep -qi 'socrates' docs/research/project-memory-outcome.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
    - { kind: doc, ref: docs/research/shared-memory.md }
    - { kind: path, ref: docs/research/project-memory-delivery/candidate.mjs }
    - { kind: path, ref: lib/router/skill-refusals.mjs }
  outputs:
    - { kind: path, ref: docs/research/project-memory-outcome/eligibility.mjs, ac: [AC1] }
    - { kind: fixture, ref: docs/research/project-memory-outcome/eligibility.json, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/research/project-memory-outcome.md, ac: [AC1, AC3] }
    - { kind: doc, ref: docs/research/project-memory-delivery.md, ac: [AC2] }
  effects:
    writes: [docs/research/project-memory-outcome.md, "docs/research/project-memory-outcome/**", docs/research/project-memory-delivery.md, backlog/rs-mwyxu64rvm49.md, backlog/en-mwyxu5ygekc2.md, "backlog/*.md"]
    changes: []
  capabilities: { required: [node-tests, gh-api], tier_hint: frontier }
  consequence: low
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 7.638606, session: 95f8d975-217b-48f8-819e-58ab41b4dd82, usage: { input: 168, cache_creation: 276720, cache_read: 15643771, output: 114771 }, context_pct: 29.1 }
---

## Why

The delivery note (docs/research/project-memory-delivery.md) recommends building nothing past its first slice until
a paired trial on real tasks shows a lesson helps. That trial's protocol (docs/research/shared-memory.md, "Minimal
paired protocol", step 1) starts with eligibility: two real task families, each with a verified lesson, before any
model run. If none qualify, both notes say stop and build nothing. This task is that step, run on Orbit's own
history, which is on this machine. It is cheap: it reads files and makes no model call beyond its own session and
the two Socrates turns.

The note planned gate A "as drains". A drain lands each task once, and the protocol needs the same task three times
per arm in disposable repositories. So gate A, if it runs, is a replay: a landed task re-run from its parent commit in
a disposable clone. That is why "replayable" is one of the conditions below.

## What to read

As of 2026-11-27, counted with the commands given:

- **The memory store**: the folder `bin/orbit memory dir` prints, its own git repository. `bin/orbit memory lint`
  reports 29 indexed rows, 9 orphan topic files and 12 inbox rows pending. A swap is a commit that adds
  `_archive/MEMORY.<date>.md` (the note's rule; `approvedRevision` in candidate.mjs); its `_archive/` holds two,
  2026-11-15 and 2026-11-18. Read each topic's history from inside that folder's own repository (it is not a
  session's worktree).
- **Headless runs**: `<main checkout>/.orbit/dispatch/<run>/` with run.json, brief.md, events.jsonl, final.md and
  evidence.json. `find <main checkout>/.orbit/dispatch -mindepth 2 -maxdepth 2 -name run.json | wc -l` gives 257:
  74 Claude Code, 178 Codex, 5 Mirror by run.json's `provider`. A Codex run has never been handed a lesson, so a
  failure that Codex runs repeat and Claude Code runs avoid after the lesson was approved is the strongest sign.
- **Drains**: `<main checkout>/.orbit/drain/<id>/` with attempts.jsonl and report.json (10 drains).
- **Corrections**: pull request reviews and comments (`gh pr view <n> --json reviews,comments`), route reasons and
  "Operator decision" lines in task files under backlog/ and backlog/archive/, and the `Lesson:` lines of pull
  request bodies.

Only Orbit's own repository. Nothing from another project's memory, runs or pull requests, here or in the record.
A run folder names its worktree: never enter it or point git at it (AGENTS.md); read a parent commit's files with
`git show <sha>:<path>` from this task's own worktree.

## The eligibility rule, registered before any data is read

A family is a recurring failure or operator correction together with the lesson that addresses it. It qualifies
when all six hold:

1. **Recurs**: the same failure or correction appears in at least two runs of different tasks, each named by run id
   or pull request number.
2. **Has a lesson**: a topic file whose body states the fix, indexed at some swap.
3. **Not already carried**: at the parent commit of the task to be replayed, AGENTS.md, CLAUDE.md,
   batches/DRAIN-NOTE.md, the task's own brief and every test and guard leave the failure possible. A family whose fix
   they carry is recorded and excluded: arm A would already avoid it, which is the protocol's first stop criterion.
4. **Verified**: the lesson's claim is checked against the code at that parent commit, or against the operator's
   recorded rule.
5. **Scoreable**: a reviewer blind to the arm can decide "the target failure recurred, yes or no" from a run's diff,
   events or final message, and the task's own checks score correctness.
6. **Replayable**: at least one task of the family, other than the one the lesson was learned from, has a parent
   commit that checks out in a disposable clone, and its checks run offline with no operator and no paid service
   beyond the model.

**Verdict**: eligible when two or more families qualify; otherwise stop. Synthetic tasks never count. The rule is not
changed after data is read; a change found necessary is recorded in the note as an amendment, with its reason,
before the verdict. If reading the memory history and the run history finds no candidate that recurs at all, stop
there: do not widen the search to other projects or invent tasks.

Agent decision (2026-11-27, yolo): condition 3 excludes a family the repository's instructions or guards already cover, rather than only recording what they carry. Why: the protocol's step 1 records it, and its first stop criterion ends the trial when arm A already avoids the correction, which a carried fix guarantees. Alternatives: record and keep such families (rejected: a trial whose control already has the fix measures nothing); exclude only families covered by a test or guard (rejected: Orbit's drain workers are handed AGENTS.md and the drain note, so a fix carried there reaches arm A too).

Agent decision (2026-11-27, yolo): condition 3 is read as: a check that only CI runs leaves the failure possible, and one the brief's local loop runs on the new file carries it; recorded as the record's one amendment before the verdict. Why: at F2's replay parent R16 saw tracked files only, so the brief's loop passed locally and CI failed, which is the path all four instances took. Alternatives: any test that would catch it carries it (rejected: R16 caught it only in CI, after the repair round the lesson is about; under it the verdict is stop, as the note says); leave the reading unstated (rejected: both reviews asked for it, and the verdict depends on it).

Agent decision (2026-11-27, yolo): a lesson is hashed at the 2026-11-18 swap even where the 2026-11-15 swap first indexed it. Why: topic files were first tracked in git just after the 2026-11-15 swap, so its tree holds no body to hash; the newer swap is what exportApproved delivers. Alternatives: hash the tracking commit after the first swap (rejected: not a swap, so not an approval by the note's rule); hash the live file (rejected: unapproved edits could differ).

Agent decision (2026-11-27, yolo): after the Socrates reviews, the gate A registration task registers an arm-A pilot that stops a family whose arm A avoids the failure, states the Claude Code empty-memory control as a deviation, and leaves the selection line's online arm to a later round; the operator's marking task also waits on gate A's fill. Why: both reviewers found gate A could spend on families arm A already avoids, and the selection verdict only qualifies a selector for a later online arm. Alternatives: mint the seven tasks exactly as first drafted (rejected: spends B runs and operator labelling a stop would void); route the verdict to the operator (rejected: the rule decides it, and every spend already waits on an operator task).

Agent decision (2026-11-27, yolo): F1's fix (how to pass the affected list in zsh) is listed as found work and not minted. Why: gate A replays parents that predate any change, so moving it does not touch the trial, but the drain's grant says to mint only work the initiative needs. Alternatives: mint a DO task now (rejected: outside the initiative's scope); hold it until gate A decides (rejected: Codex's review showed the parents already preserve the trial).

## Privacy

Lesson text is private to this machine and can hold names and paths the generality scan refuses. The committed
record names each lesson by the sha256 of its topic file at the swap that approved it, and each family by a generic
description of at most 200 characters. The full table, excerpts and lesson text stay in a study folder under the
main checkout's `.orbit/studies/project-memory-outcome/`, which git ignores. tests/scan.test.mjs catches denylisted
names, home folders and secret patterns only, so the pull request review checks the rest (AC3).

## What the verdict leads to

### If eligible

Mint seven tasks as found work in this task's pull request, add each to EN-MWYXU5YGEKC2's `depends_on`, and list them
in the record's `minted` and the pull request body:

- **Register gate A** (RS, docs, agent; waits on this task). Freeze, per family, the tasks to replay at their parent
  commits and the lesson snapshot (`exportApproved` in docs/research/project-memory-delivery/candidate.mjs), leaving
  out any lesson derived from the task being replayed and any fix, instruction or guard that landed after that
  commit. Arms per harness: Codex, A nothing (today) against B the approved copy with its pointer (`memoryPointer`,
  `withMemoryPointer`). Claude Code, the delivery question (A native memory pointed at an empty folder, B the copy,
  both by `autoMemoryDirectory`) registered separately from the body-revision question (approved against live
  bodies), which runs only where a live body differs; say that a Claude Code arm with its native memory left on is
  expected to differ little. Three fresh repeats per task, arm and harness, interleaved, at most 48 runs. Scoring:
  shared-memory.md step 5, with a blinded reviewer. Pass rule: gate A's outcome rule in the delivery note, verbatim.
  Disposable homes and clones as docs/research/project-memory-delivery/fixture.mjs and live-probe.mjs make them. One
  smoke run end to end before the registration is final; the cost cap is the smoke run's cost times the run count,
  in USD, with one registered resume from the stopped run after a provider throttle.
- **Launch gate A** (T, docs, owner operator, stream needs_operator; waits on the registration). The operator accepts
  the cap and starts it.
- **Fill gate A and apply its rule** (RS, docs, agent; waits on the launch).
- **Measure the proposed lesson schema** (RS, docs, agent; waits on this task). For the indexed and orphan lessons,
  propose values for the fields in the delivery note's "A schema to investigate", written to the study folder and
  never the memory folder; commit the time it took and the counts of lessons that would be retired or replaced, with
  a hand-checked sample. `source` stays in the body, as EN-MW1D2UMZQP9U decided. No validator change: that waits on
  the selection run.
- **Prepare the selection study** (RS, docs, agent; waits on the schema measurement). A sample of at most 30 past
  tasks, each with the index revision at its dispatch; the four selectors (none, scope-only, Jev through
  `createJevReranker` in ops/design_map_jev.mjs, a strong model); recall at 3 and 5, precision, bytes, latency, cost
  and agreement across three runs; a verdict script; the registration, with a request ceiling, one registered
  resume after a throttle, and no threshold tuned on the scoring sample. One smoke call per paid selector on an item
  outside the sample; propose the line's spend cap from those calls. Build the marking sheet.
- **Mark the gold lessons** (T, docs, owner operator, stream needs_operator; waits on the preparation). The operator
  marks the sample and accepts the proposed cap.
- **Run the selectors offline** (RS, docs, agent; waits on the marking). Its decision block is the verdict script's
  output and can say only "qualifies for gate A's online arm", "scope-only" or "neither": the note's rule adopts a
  judge only after an online arm.

Each follows its kind's template. Task text from Orbit's own backlog may go to the hosted judge (operator decision,
2026-11-27, recorded in EN-MWYXU5YGEKC2).

### If stop

Record the stop. List in `move_to_instructions` the lessons that the search found should be instructions, a test or a
guard (the four-way test in docs/MEMORY.md), and mint one DO task as found work to move them, named in `moved_by`.
The delivery slices are not built; EN-MWYXU6GZ8B8U stands.

### Either way

Add a dated revision to the delivery note's "Implementation plan": open decision 0 answered no (operator decision,
2026-11-27, in EN-MWYXU5YGEKC2), gate A as a replay, this task's verdict, and a link to the new note.

## Tests that prove it

- `node docs/research/project-memory-outcome/eligibility.mjs --verify docs/research/project-memory-outcome/eligibility.json`
  exits 0 on the committed record. Try it once on a copy with one family's condition flipped: the verdict check
  refuses it. Try it once on a copy with an added `excerpt` key: the schema check refuses it.
