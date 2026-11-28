---
id: T-MW1RBMY14U4T
title: Add scoped, expiring freezes split by who set them, with a long-block notice
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
tags: [concurrency]
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "An agent's freeze or unreadable state stops automatic PULL, UPDATE and REFRESH but not a press, and ends with its holder or expiry. The operator's freeze also refuses PULL and dispatch naming who, why and until when, with a logged typed override. A holder-bound freeze never expires while its holder lives. A block older than the limit is reported."
    check:
      command: "node --test tests/freeze.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md describes `orbit freeze`, the split by owner and the limit that owner class is attribution, not authentication; changelog.d/t-mw1rbmy14u4t.md supplies the Unreleased line through the required fragment workflow."
    check:
      command: "grep -q 'orbit freeze' docs/OPS-MENU.md && grep -q 'attribution' docs/OPS-MENU.md && grep -q 'orbit freeze' changelog.d/t-mw1rbmy14u4t.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1babf-6a78-7681-8859-1c3f35b36ed5, usage: { input: 86892, cache_read: 1259264, output: 18623 }, context_pct: 44.4 }
---

Add `orbit freeze`: a recorded statement that PULL, UPDATE or REFRESH must not run, for what facts cannot show ("I am testing at this commit").

A freeze has a scope (`pull`, `update`, `refresh`), a project or the machine, an owner class, a reason and an expiry. An agent's freeze also names a holder (pid and start time) and lapses when the holder dies or it expires; a holder-bound freeze has no expiry while its holder lives, so expiry never lets an update go under surviving workers. Power follows the decision below. Reading block state comes first in any gate (LOCAL_STOP_SKIPS_PROGRAM_LOAD); a record that cannot be read stops automation and does not stop a press (FAILED_PROBE_FAILS_CLOSED). Only the owner or the operator's command lifts a freeze, and an agent's own freeze cannot stop dispatch.

Honest limit: the owner class is attribution, not authentication. `switchOn` (lib/yolo.mjs:39) shows Orbit has no operator proof at command level, and agents run as the operator's user. The design survives that because an agent's freeze is weak and a forged operator freeze errs towards stopping. The docs say so. Plugin hooks do not bind Codex or Mirror sessions, so refusals sit in the command.

The operator's freeze stops PULL and dispatch for that project through `_main_sync` and `syncMain`'s existing refusal, with a typed override logged. A pure function reports blocks older than a limit, for the notice.

Tests that prove it: tests/freeze.test.mjs on a temporary HOME and fixture project: each scope and owner class; a dead holder; expiry; an unreadable record; an agent trying to lift the operator's freeze; dispatch and press behaviour; the long-block report.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): Freeze power splits by who set it, because a faulty block must not kill everything and the block must be risk-appropriate. An agent's freeze, or any block state that cannot be read, stops automatic PULL, UPDATE and REFRESH only: the operator's press still works, and it ends when its holder dies or it expires. The operator's freeze also stops PULL and dispatch for that project, with a reason, an expiry and a typed override. Any block that outlasts a limit notifies the operator. Considered: automation-only for everyone (a dispatch's own sync would move a checkout under test), any freeze stops new work (needs proof of genuineness that is hard when agents run as the operator's user).

## Agent decisions

Agent decision (2026-11-08, yolo): Use the required changelog fragment and align AC2 with it. Why: AGENTS.md forbids direct Unreleased edits. Alternatives: directly edit CHANGELOG.md (rejected: violates the repository rule); omit release documentation (rejected: loses adopter guidance).

Agent decision (2026-11-08, yolo): Keep freezes in one machine-local atomic store and make operator override a typed, audited lift. Why: UPDATE affects every project and a single explicit lift preserves the existing sync refusal path. Alternatives: per-worktree stores (rejected: miss freezes in sibling worktrees); persistent bypass flags (rejected: could skip later freezes silently).
