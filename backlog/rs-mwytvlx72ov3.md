---
id: RS-MWYTVLX72OV3
title: "Extend the project-memory note: drain and manual dispatch only, each provider's memory model, selective injection, and a memory schema"
type: RS
kind: docs
status: DONE
owner: agent
stream: plan
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "The note describes two launches only, a drain and a manual dispatch, and says how memory moves through each: what a drain's brief already carries, when a lesson captured in a drain can reach another worker, what the swap's quiet point sees, and what a retry reads. The retired launch modes are named nowhere in the note or its probe. The check pairs the drain claim with the code that builds a drain's note."
    check:
      command: >-
        f=docs/research/project-memory-delivery.md &&
        ! grep -rqiE 'batch|program' "$f" docs/research/project-memory-delivery/fixture.test.mjs docs/research/project-memory-delivery/observations.json &&
        grep -q 'drain.note' "$f" && grep -q 'export function noteFor' ops/drain.mjs &&
        node --test docs/research/project-memory-delivery/fixture.test.mjs
      expected_exit: 0
    done: true
  - id: AC2
    text: "Review item: the note records, for each model provider Orbit launches, who writes memory, where it is stored, how it is loaded, how it is inspected and how it is improved, from that provider's own documentation, with each source and the date it was read, and says what a shared memory would have to do with that provider's native store."
    check:
      command: >-
        f=docs/research/project-memory-delivery.md && grep -Fxq '## How each provider handles memory' "$f" &&
        for provider in 'Claude Code' Codex Mirror Antigravity; do grep -Fq "$provider" "$f" || exit 1; done
      expected_exit: 0
    done: true
  - id: AC3
    text: "Review item: selective injection is a main line of the note: a mandatory set and a judged set, applied the same way in every harness, with what providers and the market do, the costs and failure modes, and an experiment that says whether a judge is viable."
    check:
      command: grep -Fxq '## Selective injection' docs/research/project-memory-delivery.md
      expected_exit: 0
    done: true
  - id: AC4
    text: "Review item: the note sets out structured metadata and a schema for a lesson as a required line of investigation, with what is known about memory structure, and marks a knowledge graph for further investigation with the evidence found for and against it."
    check:
      command: grep -Fxq '## Structure of a lesson' docs/research/project-memory-delivery.md
      expected_exit: 0
    done: true
  - id: AC5
    covers: suite-green
    text: The repository suite passes; final-head ci-ok is the evidence.
    check: { command: npm test, expected_exit: 0 }
    done: false
spec:
  inputs:
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
    - { kind: doc, ref: docs/DRAIN.md }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
  outputs:
    - { kind: doc, ref: docs/research/project-memory-delivery.md, ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: docs/research/project-memory-delivery/fixture.test.mjs, ac: [AC1] }
  effects:
    writes: [docs/research/project-memory-delivery.md, "docs/research/project-memory-delivery/**", docs/README.md, backlog/rs-mwytvlx72ov3.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: complex
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 71.917444, session: e012219f-b7ad-4b22-877b-4c7a28ab8724, usage: { input: 217, cache_creation: 258310, cache_read: 60143924, output: 132103 }, context_pct: 73.2 }
---

The operator read docs/research/project-memory-delivery.md (RS-MWYQGMYGSYXB) and asked for four changes, in order.

1. **Drain and manual dispatch only.** The note treated two retired launch modes as live. Remove them from the note
   and its probe, and trace how a shared memory would move through `orbit drain` and through a manual dispatch.
2. **Each provider's own memory model.** Private native stores are the problem being solved: every agent should run
   on the same memory. Read each provider's documentation with a targeted search for memory and related concepts,
   and record how each one writes, stores, loads, inspects and improves memory.
3. **Selective injection as a main line.** Think afresh about a step, before a worktree is given its memory, where
   a strong model reads the task and loads a mandatory set and a set chosen for the work. The earlier design-map
   retrieval test is not the precedent: the volume, the use and perhaps the method differ. Say whether a judge is
   viable and how to find out, uniformly across harnesses.
4. **Structure.** Structured metadata and a schema for a lesson are a required line of investigation. Mark a
   knowledge graph for further investigation. Report what is known about the best structure for memory.

No runtime code changes. Every interface stays marked proposed.

Agent decision (2026-11-27, yolo): mint this task for the operator's follow-up instead of reopening RS-MWYQGMYGSYXB. Why: that task is closed and merged, and the four pieces need their own criteria and record. Alternatives: reopen the closed task (rejected: its acceptance criteria are met and its pull request has landed); change the note with no task (rejected: the decisions below would have no task file to live in).

Agent decision (2026-11-27, yolo): do the provider and literature reading in this session, with search, gh and direct page fetches, instead of subagents. Why: the Router's delegation guard refuses every Agent call in this background session (its assignment variable never reached the process), and the work can go on without it. Alternatives: wait for the operator to stop the job and resume it in a tab (rejected: it needs the operator, the resume path is untested, and nothing is lost by continuing since the branch is pushed); write the provider section from search snippets alone (rejected: the operator asked for each provider's documentation to be read with care).

Agent decision (2026-11-27, yolo): propose selection in three tiers (mandatory, scoped, judged) with the whole index still reachable, gated on an offline and an online experiment with a decision rule set in advance. Why: every provider already uses a small always-on tier and a conditional one, no evidence yet says a judge beats scope matching on a store this size, and a selector that removes lessons can lose the one a task needs. Alternatives: build a judge into dispatch now (rejected: nothing measures it, and it puts a paid model call in every launch); keep handing over the index and drop selection (rejected: the operator asked for it to be a main line, and bulk context is shown to cost without helping).

Agent decision (2026-11-27, yolo): recommend optional front-matter fields with typed supersession links, validated as warnings first, and no graph store yet. Why: the fields recur across every system read, they keep the Markdown files the one source of truth, and at 20 to 200 lessons the links are already a graph. Alternatives: adopt a knowledge-graph store now (rejected: its measured advantage is on questions about the set, which nobody has yet shown Orbit needs, and it must be extracted on every write); leave the three fields as they are (rejected: scope matching, trust and retirement cannot be computed from them).
