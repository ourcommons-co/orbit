---
id: EN-MX5F82QORDXQ
title: Admit and recover isolated Seedling children through the host launcher
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - EN-MW1GTT08VOEV
  - EN-MX5F7YKAI9AZ
blocked_reason: null
created: 2026-12-02
origin: { by: agent, via: drain, drain: en-mx5em9pgiuc7 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: Run two host admission callers against one project. Count active, uncertain and reserved slots, recheck fresh machine/provider headroom and preflight the whole approved set before starting any. With the feature disabled, stale consent, insufficient capacity or unavailable provider, show the reason and zero starts. Replay cannot start a child twice. Confirmed counts and actual counts are visible.
    check:
      command: test -f tests/seedling-split-launch.test.mjs && grep -q 'concurrent host admission reserves the exact roster' tests/seedling-split-launch.test.mjs && node --test tests/seedling-split-launch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: With each supported provider drive the existing command and tab boundary from the host, preserving effective policy and credential walls. Bind immutable context and pinned SHA to stable child/attempt identity and private result directory. Prevent shared ideas, sibling or repo writes, saved-note backlog acquisition, child mint/landing or an operator control channel. Preserve provider-specific subagent restrictions. Crash before and after tab creation, decline, missing session and failed policy leave explicit status. Never reopen an ambiguous attempt. Renaming reuses its original binding.
    check:
      command: test -f tests/seedling-split-launch.test.mjs && grep -q 'both child launches isolate writes and recover by identity' tests/seedling-split-launch.test.mjs && node --test tests/seedling-split-launch.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: Document the proposed brainstorm.splitMaxChildren setting, default zero and capacity holds in docs/CONFIG.md, plus launch counts, safe recovery and how to disable in docs/OPS-MENU.md. Add the adopter changelog fragment with opt-out.
    check:
      command: test -f changelog.d/en-mx5f82qordxq.md && grep -Fiq 'brainstorm.splitMaxChildren' docs/CONFIG.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: Final-head ci-ok passes. Record run ID, SHA and result in the pull request.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/seedling-intake.mjs
      from: EN-MW1GTT08VOEV
    - kind: path
      ref: ops/seedling_split_review.mjs
      from: EN-MX5F7YKAI9AZ
    - kind: path
      ref: ops/brainstorm.mjs
    - kind: path
      ref: ops/seedling.mjs
    - kind: path
      ref: lib/admission.mjs
    - kind: path
      ref: chain/headroom.mjs
  outputs:
    - kind: path
      ref: ops/seedling_split_launch.mjs
      ac:
        - AC1
        - AC2
    - kind: path
      ref: tests/seedling-split-launch.test.mjs
      ac:
        - AC1
        - AC2
    - kind: doc
      ref: docs/OPS-MENU.md
      ac:
        - AC3
  effects:
    writes:
      - ops/seedling_split_launch.mjs
      - tests/seedling-split-launch.test.mjs
      - ops/agents.zsh
      - ops/brainstorm.mjs
      - ops/brainstorm_brief.mjs
      - ops/seedling.mjs
      - plugin/lib/config.mjs
      - docs/CONFIG.md
      - docs/OPS-MENU.md
      - changelog.d/en-mx5f82qordxq.md
    changes:
      - config-schema
      - ops-view
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: frontier
  consequence: high
  complexity: complex
unblock:
  kind: build
  effort: hard
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.757684, session: c7bb9d39-30d0-47ff-b6de-812e3bb20b1f, usage: { input: 120, cache_creation: 283468, cache_read: 11424702, output: 110226 }, context_pct: 29.9 }
---

Consume a confirmed split at the existing Seedling host boundary. Add disabled-by-default project admission, isolated child result roots and durable at-most-once launch claims. Preserve the ordinary single-parent opener and provider policies.

ops/agents.zsh:770–786 ordinarily cuts a mint tree, while ops/brainstorm.mjs:784–805 can recover one from a saved note. Its command builder at lines 819–858 checks policy, writes metadata and appends a host landing tail. Child preparation must bypass both paths to a backlog grant. lib/admission.mjs:48–71 serializes headless task admission. It does not count Seedling tabs.

The host module and focused test named in the spec are proposed outputs. Use the contract in docs/research/seedling-splits.md.

## Tests that prove it

Run the host opener against scratch git trees with fake tab/provider executables at the external boundary. Inspect effective roots and command, emitted tabs/IDs, result files and absence of a backlog tree or landing tail for each child. Include shared-space refresh, symlink escape, unavailable provider before and after reservation, a capacity race between parents, missing Codex notification, unverifiable resume and both sides of the write-ahead crash window. Preserve existing tests/ops-brainstorm.test.mjs and tests/brainstorm-codex-walls.test.mjs. Review isolation before enabling any nonzero cap. Build fixtures with tests/helpers/ops-fixture.mjs and strip inherited Orbit state. No paid provider calls.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Session splitting must be proposed for explicit approval, with the matters assigned to each proposed session shown first. Prefer running the approved sessions concurrently. Prevent recursive uncontrolled spawning; further subdivision must remain under a manual check rather than inheriting blanket approval from the first split. The operator used two or three sessions as an example, not a fixed concurrency cap.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

## Agent decisions

- Agent decision (2026-12-02, yolo): child result folders live under `$XDG_STATE_HOME` (default `~/.local/state`)`/orbit/seedling-children/<project>/<parent>/<child>/<launch>/`. Why: both sandboxes deny writes to the main checkout and the worktrees folder, and a deny wins over an allow beneath it, so a result folder must sit outside both, the ideas folder and the brainstorm space. Alternatives: under the main checkout's `.orbit/` (rejected: the Claude sandbox's main-checkout deny would block the child's own result); a sibling of the ideas folder (rejected: it shares a parent folder that sessions can name, and nothing else in Orbit's host state lives there).
- Agent decision (2026-12-02, yolo): children read a detached checkout pinned at the approved SHA (`seedling-split-<parent>-<sha>` in the worktrees folder, locked `ops seedling split snapshot`), removed once the last child exits or is released. Why: the shared brainstorm space moves on every refresh, and a non-`orbit:` lock reason is one `wt clean` keeps. Alternatives: the shared space (rejected: a refresh moves it under a running child); one checkout per child (rejected: more disk and git work for identical read-only content).
- Agent decision (2026-12-02, yolo): a child never resumes from this host; `resume` refuses with the reason, and a new attempt needs a fresh parent review. Why: the contract never reopens an ambiguous attempt, and a Codex resume's policy cannot be checked; verified Claude reopen and fresh attempts belong to parent reconciliation (EN-MX5F870DQCSN). Alternatives: reopen a Claude child by its host-bound session (rejected: it needs a new slot and result binding rules this slice does not define); reopen any exited child (rejected: Codex's resume policy is unverifiable).
- Agent decision (2026-12-02, yolo): a recorded tab stays `opened` while no live process is seen, shown as `no live session seen`; only a write-ahead `starting` claim with no record becomes `unknown`. Why: a just-opened tab has no provider process for a moment, and a closed tab is freed by `release`, which refuses while a live session carries the launch id. Alternatives: demote an unseen opened tab to unknown (rejected: every fresh launch would read unknown); release automatically when no process is seen (rejected: the contract releases capacity only on confirmed termination).
- Agent decision (2026-12-02, yolo): Claude children are denied `AskUserQuestion` and get no Socrates server or adapter brief. Why: the contract gives a child no direct operator prompt or second provider process, and an adapter cannot widen a child's rights. Alternatives: keep the ordinary seedling tool set (rejected: it gives a child a question channel to the operator); let the adapter build on the child brief (rejected: an adapter brief could re-grant mint or landing steps in words).
