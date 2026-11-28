---
id: RS-MWYQGMYGSYXB
title: Design harness-neutral delivery of project memory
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
unblock: { kind: decision, effort: hard }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "The research note maps capture, approval and reads to current code and records the delivery evidence for Claude Code, Codex, Mirror and Antigravity by launch mode. The check pairs a current resolver claim with its source and checks provider coverage. Review the evidence and gaps in the PR."
    check:
      command: >-
        f=docs/research/project-memory-delivery.md && grep -q 'plugin/lib/claude-paths.mjs' "$f" &&
        grep -q 'export function memoryDir' plugin/lib/claude-paths.mjs &&
        for provider in 'Claude Code' Codex Mirror Antigravity; do grep -Fq "$provider" "$f" || exit 1; done
      expected_exit: 0
    done: true
  - id: AC2
    text: "A reproducible offline probe compares the current delivery path with the smallest candidate using a synthetic approved lesson, a pending revision and an unrelated project. Record exactly what reached a fresh session and which topic revision it could read. Fixture and live observations are labelled separately."
    check:
      command: >-
        test -s docs/research/project-memory-delivery/fixture.test.mjs &&
        node --test docs/research/project-memory-delivery/fixture.test.mjs &&
        grep -Fq 'fixture.test.mjs' docs/research/project-memory-delivery.md
      expected_exit: 0
    done: true
  - id: AC3
    text: "Review item: the note compares delivery options, recommends a contract and records its compatibility, failure cases and open decisions. The check verifies the named sections. Review the design and the evidence for the choice in the PR."
    check:
      command: >-
        f=docs/research/project-memory-delivery.md &&
        for section in 'Delivery options' 'Recommended contract' 'Compatibility and recovery'; do grep -Fxq "## $section" "$f" || exit 1; done
      expected_exit: 0
    done: true
  - id: AC4
    text: "Review item: the note gives an ordered implementation and verification plan, with a smallest end-to-end slice, affected entry points, dependencies, rollout, rollback and a measurable go/no-go criterion. The check verifies the Implementation plan heading and link from the docs index. Review the plan in the PR."
    check:
      command: >-
        grep -Fxq '## Implementation plan' docs/research/project-memory-delivery.md &&
        grep -Fq 'research/project-memory-delivery.md' docs/README.md
      expected_exit: 0
    done: true
  - id: AC5
    covers: suite-green
    text: The repository suite passes, including the backlog, generality and operator-docs checks.
    check: { command: npm test, expected_exit: 0 }
    done: false
spec:
  inputs:
    - { kind: doc, ref: docs/research/shared-memory.md }
    - { kind: doc, ref: docs/MEMORY.md }
    - { kind: doc, ref: docs/PROVIDERS.md }
    - { kind: path, ref: plugin/lib/claude-paths.mjs }
    - { kind: path, ref: ops/task_brief.mjs }
  outputs:
    - { kind: doc, ref: docs/research/project-memory-delivery.md, ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: docs/research/project-memory-delivery/fixture.test.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/README.md, ac: [AC4] }
  effects:
    writes: [docs/research/project-memory-delivery.md, "docs/research/project-memory-delivery/**", docs/README.md, backlog/rs-mwyqgmygsyxb.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: complex
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 60.260352, session: e012219f-b7ad-4b22-877b-4c7a28ab8724, usage: { input: 283, cache_creation: 604453, cache_read: 42697026, output: 178879 }, context_pct: 46.5 }
---

Design how an adopted project's curated lessons reach a fresh agent through whichever harness Orbit launches.
A lesson captured in one harness, approved by the operator and relevant to the next task should be discoverable
and readable in another harness at the same approved revision. Keep one authoritative lesson body. Each harness
can use the brief, instruction file, hook or other delivery mechanism its launch mode actually supports.

## Why revisit this

RS-MUXPZF58WVB2 found an asymmetry in how lessons load and left a small shared-read experiment open. Since then,
an adopter has had to specify shared instruction pages and path-scoped pointers because its lessons lived in a
Claude-only index. That makes the cost concrete. Whether a portable memory index improves a task outcome still
needs measuring. The adopters own their permanent repository instructions. Orbit owns the mechanism and the
evidence that a reader can reach a curated project lesson. Contributor rules that must always hold still belong
in repository instructions, tests or guards.

## Research questions and starting evidence

1. Trace a lesson from draft through `orbit memory inbox-add`, consolidation and the operator's swap to the
   first successful read. Inspect `plugin/scripts/memory-inbox-add.mjs`, `plugin/scripts/memory-swap.mjs` and
   `tests/memory-workflow-contract.test.mjs`. Check what a reader sees when a previously indexed topic's body
   is updated while its replacement row is still pending. Identify who owns the bytes at each step.
2. Build a matrix for the registered harnesses in `chain/harnesses.mjs`. Cover supported interactive dispatch,
   headless dispatch and BATCH units. Distinguish bare native sessions from Orbit-managed launches. Trace
   `ops/task_brief.mjs`, custom project briefs, `ops/dispatch_headless.mjs` and the unit launcher. Record what
   starts in context, what takes a tool read, what a confined reader can access, and what happens after resume or
   compaction where supported. Cite code, pinned provider docs or a versioned observation. Label untested modes.
3. Compare the current baseline, shared pages linked from repository instructions, a bounded pointer or snapshot
   carried by Orbit, and native import where available. Existing pack delivery in `lib/pack-delivery.mjs` and
   `docs/PACKS.md` is a precedent to evaluate. For each option account for context size, trigger or path
   relevance, repeated delivery, access from a worktree or isolated worker, and the cost to an adopting project.
4. Decide how to resolve the project, expose approved revisions, and keep agent-private history separate.
   Evaluate existing Claude memory directories, configuration overrides, a linked worktree, a fresh clone and a
   second device. State what stays local and what transfer would require explicit setup. Define behavior for
   empty, missing, stale, oversize or inaccessible content, concurrent proposals and rollback. Mark proposed
   interfaces as proposed. A design that changes a storage path must account for existing adopters.

## Experiment and handoff

Use disposable homes and checkout fixtures. Give the approved body a unique answer to a small task. Place a
different answer in a pending edit and a third in a second project. Compare baseline and candidate from a fresh
reader in a different harness and a linked worktree. Record supplied pointer, successful read, revision and task
answer separately. A host-path read by the launcher alone cannot demonstrate that an isolated agent read it.
Reproduce what can be checked offline and name any live observation still needed. Record fixture commands,
versions, evidence limits and a stop criterion in the report. Use synthetic lessons throughout.

End with a recommended first slice, named integration points, tests that would fail today, and rollout and
rollback steps. If evidence favors using existing mechanisms, specify their configuration and verification.
Runtime changes, adopter content migration and live memory swaps belong to later work.

Agent decision (2026-11-27, yolo): commission a research task with a reproducible transfer probe and an implementation plan. Why: the operator wants to plan a core harness change and the existing research leaves delivery unverified. Alternatives: implement a storage migration now (rejected: writer ownership and compatibility need evidence); duplicate lessons into each provider's memory (rejected: independent copies can diverge).

Agent decision (2026-11-27, yolo): run a bounded live probe on Claude Code and Codex only, three turns an arm, and leave Mirror and Antigravity as named live observations. Why: the task exists because delivery was unverified, and those two harnesses run on account windows with no dollar spend. Alternatives: no live turns (rejected: a stand-in reader cannot show that a model opens the file); all four harnesses (rejected: Mirror and Antigravity bill a hosted provider per turn, and yolo grants no spend).

Agent decision (2026-11-27, yolo): recommend a copy of the operator's newest swap in the task's worktree with a bounded pointer, leaving out any lesson the swap shows it did not install. Why: it is the only option the probe shows giving a confined reader the approved text, and it changes no storage path. Alternatives: a pointer to the live folder (rejected: it hands out a pending edit under an approved row); a new approval ref written by the swap (rejected: it changes the swap, which the first slice avoids, and the path rule already holds for existing adopters).

Agent decision (2026-11-27, yolo): mint BF-MWYRH5HFAJ9K for the stranded capture instead of fixing it here. Why: this task's writes are limited to the research note, its probe folder, the docs index and its own task file. Alternatives: fix it in this pull request (rejected: outside the task's spec.effects.writes); record it only in the note (rejected: a violated invariant in the tooling is tracked as a task).
