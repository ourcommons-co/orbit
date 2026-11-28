---
id: T-MW4MLKS2QLZX
title: "Deliver packs from files at every boundary: dispatch writes .orbit/pack.md, SessionStart and a new PreCompact hook re-inject Pinned"
type: T
status: DONE
owner: agent
stream: implement
kind: hook
points: 3
depends_on:
  - T-MW4MLKO745CW
  - T-MW4MLKKS4DL3
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "Dispatch writes the task kind's pack to .orbit/pack.md in the worktree; SessionStart on startup, resume, clear and compact injects its ## Pinned section verbatim (≤1.5 KB) and a pointer; a new PreCompact hook writes .orbit/checkpoint.md (Pinned + the latest state record) and the post-compact SessionStart injects from that file; the brief keeps its current prose (packs run beside it until T-MW63KVBA41KD's trigger holds) and tells Codex to re-read .orbit/pack.md before every push."
    check:
      command: test -f tests/hooks-packs.test.mjs && node --test tests/hooks-packs.test.mjs tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.622883, session: 1a215f06-c0b0-41c9-a1fe-f16727fdb553, usage: { input: 60, cache_creation: 192368, cache_read: 4412497, output: 60060 }, context_pct: 20.6 }
---

**Why.** There is no PreCompact hook today (`plugin/hooks/hooks.json`); only the durable-plan capsule is re-sent on a
revision change. Deterministic checkpoints recalled 93–98% of planted facts against 52–75% for model summaries
(transparent-compact). Standing rules belong in re-read files, never in a handover. §2 and §10 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** Hook wiring in `plugin/hooks/`, dispatch write, the brief's pointer line, Codex pointer in the managed AGENTS block.
The brief's own prose stays: replacing it waits on proof that packs do better (Operator decision, 2026-11-07, decision 3; T-MW63KVBA41KD).
Record `pack_delivery: hook | prose | prepend` per launch so EN-2's Einstein scanner can compare harnesses. CHANGELOG line.

Agent decision (2026-11-08, yolo): record `pack_delivery` in its own `<state>/pack-delivery.jsonl`, plus `run.json` for a headless run. Why: every launch gets a row whatever the project's router setting. Alternatives: a field on the router's `launches.jsonl` (rejected: that log is written only when the project configures `router`); `run.json` alone (rejected: an interactive dispatch has no run folder).
Agent decision (2026-11-08, yolo): put the Codex re-read line in the brief's "Where to work", not "How to finish". Why: the land pack takes over "How to finish" when T-MW63KVBA41KD triggers, and this line must outlive that. Alternatives: a new line in "How to finish" (rejected: it fails the land pack's coverage test and would be removed with that prose); a section of its own (rejected: more brief text for one sentence).
Agent decision (2026-11-08, yolo): deliver only `implement-<kind>`, and lint its Pinned to 1,500 bytes. Why: the criterion names the task kind's pack, and `land`'s Pinned is 4.5 KB, over the session-start cap. Alternatives: inject `land` too (rejected: breaks the cap); shorten `land` (rejected: Pinned is moved word for word).
