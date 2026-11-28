---
id: T-MW4MLKVYVZP7
title: "Run inbox: an envelope-validated inbox.jsonl per run, notices from the drain, help and confidence from workers"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW4MLKKS4DL3
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "lib/inbox.mjs validates an envelope { messageId, contextId, taskId, referenceTaskIds, from, kind: notice|help|clarify|report|status, parts, metadata { plan_revision, provenance, verified }, ts } and refuses any other kind, a taskId outside the run, or more than 4 KB; the drain appends a notice when main moves under a live task's paths and when its PR's CI finishes; a Claude worker receives unread notices at its next turn boundary through a hook, stamped as from Orbit, never as an approval; worker-to-worker delivery is impossible."
    check:
      command: test -f tests/inbox.test.mjs && node --test tests/inbox.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/DRAIN.md documents the inbox and its envelope.
    check:
      command: grep -q 'inbox.jsonl' docs/DRAIN.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.305614, session: da475b58-a8b2-429d-a0cd-94c36bd8f4bd, usage: { input: 56, cache_creation: 234989, cache_read: 4749890, output: 73775 }, context_pct: 25 }
---

**Why.** Silos, not a room: every vendor shipping code agents converged on hub-and-spoke; in MAST's 1,642 traces
information withholding (0.85%) and ignored peer input (1.9%) were the rarest failures, and Claude Code agent teams are
disabled under `claude -p` anyway. The useful traffic is orchestrator → worker notices and worker → orchestrator help
(C2C: 66–83% of useful messages). A2A's vocabulary, not its transport. §7 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** Module, drain writers, Claude delivery (a turn-boundary hook reading the run's inbox; Claude Code's
cross-session socket is acceptable if the hook path is worse, decide and record it), Codex reads the file at phase
boundaries (prose, logged `delivery: prose`), Mirror none. CHANGELOG line.

**Agent decisions.**

Agent decision (2026-11-08, yolo): Claude delivery is a hook on PostToolUse, PostToolUseFailure and Stop reading the run's inbox, not Claude Code's cross-session socket. Why: the file is the store of record either way, a socket message is also read only between tool calls, and the hook needs no launch setting or throttle. Alternatives: the cross-session socket (rejected: needs crossSessionInbound accept and has a held-message case for bypass senders, for no earlier delivery); UserPromptSubmit (rejected: fires once in a headless session).
