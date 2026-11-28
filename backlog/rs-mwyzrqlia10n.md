---
id: RS-MWYZRQLIA10N
title: "Prepare the lesson selection study: sample, selectors, verdict script and registration"
type: RS
status: WONTFIX
owner: agent
stream: plan
kind: docs
points: 5
depends_on:
  - RS-MWYZRQ13MSTU
blocked_reason: null
created: 2026-11-27
origin: { by: agent, via: drain, drain: en-mwyxu5ygekc2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/project-memory-outcome/selection.json registers the offline selection study and `node docs/research/project-memory-outcome/selection.mjs --check-registration docs/research/project-memory-outcome/selection.json` exits 0. It refuses a registration with more than 30 sample tasks, a task without the memory index revision at its dispatch, other than the four selectors (none, scope-only, Jev through `createJevReranker` in ops/design_map_jev.mjs, a strong model), metrics other than recall at 3 and 5, precision, bytes, latency, cost and agreement across three runs, no request ceiling, no registered resume after a throttle, or a threshold derived from the scoring sample."
    check:
      command: "d=docs/research/project-memory-outcome && node --check $d/selection.mjs && node $d/selection.mjs --check-registration $d/selection.json && grep -q 'createJevReranker' ops/design_map_jev.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "One smoke call per paid selector, each on an item outside the sample, is recorded in selection.json with its cost, and the registration proposes the line's spend cap from those calls. The verdict script (`selection.mjs --verdict <results>`) can print only 'qualifies for gate A's online arm', 'scope-only' or 'neither', by the delivery note's decision rule, and the marking sheet for the operator is in the private study folder with its row count recorded. Review item: the smoke calls are reviewed in the pull request."
    check:
      command: "node -e \"const r=JSON.parse(require('fs').readFileSync('docs/research/project-memory-outcome/selection.json','utf8'));process.exit(r.smoke&&r.smoke.length>=2&&r.smoke.every(s=>s.cost_usd>=0&&s.outside_sample===true)&&r.proposed_cap_usd>0&&r.marking_sheet_rows>0&&r.marking_sheet_rows<=30?0:1)\""
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
    - { kind: path, ref: ops/design_map_jev.mjs }
    - { kind: fixture, ref: docs/research/project-memory-outcome/schema-measurement.json }
  outputs:
    - { kind: path, ref: docs/research/project-memory-outcome/selection.mjs, ac: [AC1, AC2] }
    - { kind: fixture, ref: docs/research/project-memory-outcome/selection.json, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/research/project-memory-outcome/selection.md, ac: [AC2] }
  effects:
    writes: ["docs/research/project-memory-outcome/**", backlog/rs-mwyzrqlia10n.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: low
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.894207, session: 457aed18-ece3-475f-b860-07af3e79f314, usage: { input: 108, cache_creation: 205482, cache_read: 7814293, output: 84353 }, context_pct: 21.9 }
---

Line S of docs/research/project-memory-delivery.md ("Selective injection", "Whether it is viable: the experiment"):
everything the offline comparison of four lesson selectors needs, short of the operator's gold marks.

## Why

Selection is built into the launcher only if its decision rule is met, and a judge is adopted only after an online
arm. Task text from Orbit's own backlog may go to the hosted judge for this study (operator decision, 2026-11-27,
EN-MWYXU5YGEKC2).

## What

A sample of at most 30 past Orbit tasks, each with the memory index revision at its dispatch. The four selectors. The
metrics. A verdict script. The registration, with a request ceiling, one registered resume after a throttle, and no
threshold tuned on the scoring sample. One smoke call per paid selector on an item outside the sample, and the
proposed spend cap from those calls. The marking sheet, in the private study folder.

## Tests that prove it

The registration check (AC1) and the smoke and sheet fields (AC2).

## Agent decisions

- Agent decision (2026-11-28, yolo): the judges score every candidate on their own; the three-tier pipeline is not compared as one selector. Why: the note's rule compares a judge with scope-only, which needs each measured alone. Alternatives: judge only what scope-only left (rejected: a judge's recall would include scope's picks, so the 15-point comparison is circular); run both forms (rejected: doubles paid calls for an arm the rule does not use).
- Agent decision (2026-11-28, yolo): Jev reads a lesson's name, hook and scope, never its body. Why: the note's design gives Jev one line a lesson, and the operator's decision covers task text going to the hosted judge, not lesson bodies. Alternatives: send the body (rejected: lesson text to a third party no decision covers); hook only (rejected: the note's tier 3 reads the scope too).
- Agent decision (2026-11-28, yolo): sample only tasks first dispatched after the 2026-11-18 swap, leaving out this initiative's own tasks. Why: every task then has the same 27 candidates with schema proposals, and no task is about the study's own subject. Alternatives: include tasks at the 2026-11-15 index (rejected: rows dropped since have no proposals for scope-only); keep the initiative's tasks (rejected: their text is about lessons, which flatters a judge).
- Agent decision (2026-11-28, yolo): "beats the bare index" reads as the same 15-point recall margin over none. Why: offline the bare index injects nothing, so any recall above zero would beat it. Alternatives: any recall above zero (rejected: ships a selector that finds almost nothing); a fixed floor such as 0.5 (rejected: a number the note never names).
- Agent decision (2026-11-28, yolo): the strong model is isolated `claude -p --model opus`, and the tests and their coverage rows live in tests/ although the spec's writes name only the study folder. Why: it is the strongest model this machine drives with a per-call cost, and R16 needs the coverage rows. Alternatives: Codex (rejected: no per-call cost in its output); no test file (rejected: the registration check and verdict would have no pinned refusals).
