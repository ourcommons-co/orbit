---
id: BF-MWEN52EPWI92
title: "Let a by-path worktree hold lapse once the session has moved on"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A live, working session whose transcript holds one `cd <worktree>` from more than 30 minutes ago and from an earlier turn, with no later touch of that worktree, no longer binds a hold on it: BACKLOG offers the worktree's task and clean-up does not list the session as holding it. A touch in the current turn, or within 30 minutes, still binds; the session's own folder and a child process there bind always; a transcript whose turn boundaries or timestamps cannot be read binds (fail closed). tests/ops-tooling-agent-holds.test.mjs proves each in the test 'a by-path hold lapses once the session has moved on', on the direct path and the incremental path (lib/harness-observations.mjs)."
    check:
      command: "grep -q 'a by-path hold lapses once the session has moved on' tests/ops-tooling-agent-holds.test.mjs && node --test tests/ops-tooling-agent-holds.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "`make -C <worktree>`, `tar -C <worktree>` and any other non-git command with ` -C <path>` create no hold; `git -C <worktree> commit` and other git calls that are not proven read-only still do. The existing case that asserts `other-tool -C /w/target status` holds is changed on purpose, and the test 'only git -C counts as working in a worktree' passes."
    check:
      command: "grep -q 'only git -C counts as working in a worktree' tests/ops-tooling-agent-holds.test.mjs && node --test tests/ops-tooling-agent-holds.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1d94f-05b8-7131-a52c-75f2ef61d39b, usage: { input: 93587, cache_read: 2690176, output: 10955 }, context_pct: 42.9 }
---

The hold scan (ops/agent_holds.mjs) reads a session's whole transcript, with no time or turn window, and keeps
every by-path touch for as long as the session lives: a `cd` or `pushd` to a worktree, a ` -C <absolute path>` in
any command (`DASH_C_RE`, about line 285), an edit there, or a tool call run with that folder as cwd. `hold()` only
adds. A by-path hold binds whenever the agent is working or waiting (`holdBinds` in ops/backlog_view.mjs,
`_binding_holds` in ops/agents.zsh), so an operator's all-day managing session that once ran `cd` into a worktree
blocks that task's dispatch and that worktree's clean-up in every later turn. Reported from an adopting project:
five of sixteen worktrees were held only by one long session.

The safety purpose stays: never dispatch a task, or remove a worktree, that another live agent is working in.

## Fix

- A by-path hold binds only if its latest touch (`at`) falls in the session's current turn or the last 30 minutes.
  Each tool call run in a worktree refreshes `at`, so an agent actually working there keeps its hold.
- `folder` and `child` holds are unchanged.
- Narrow the ` -C` pattern to `git`.

## Edge cases

- `cd <worktree> && <long-running child>`: covered by the `child` hold.
- A sub-agent's transcript: same rule, by its own touches.
- A Codex session with no per-call timestamps (`at` of 0): binds.
- An idle or done agent: unchanged, never binds by path.
- AGENTS.md and the task brief tell agents never to `cd` into another session's worktree; keep that text, since a
  fresh `cd` still binds.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

## Investigation

Reproduced against the unchanged parent runtime with `node --test --test-name-pattern='a by-path hold lapses|only git -C counts' tests/ops-tooling-agent-holds.test.mjs`: both tests failed (stale hold count 1 instead of 0; make -C returned a target).

Root-cause hypothesis: ops/agent_holds.mjs:494 aggregates all touches without turn/age qualification, and :285 accepts every command's -C. lib/harness-observations.mjs retains touches but no turn boundary. Filtering with each transcript's own readable current-turn boundary and a 30-minute window should release stale touches on both paths; unreadable timing must retain them. Direct/incremental regression parity and unchanged folder/child holds will confirm this; any lost current or unknown-time hold refutes it.

Confirmed cause: the collector had no temporal qualification, and the incremental cursor had no current-turn clock. Both readers now share native boundary recognition (Claude user prompts, Codex task_started) and the collector filters each transcript's touches before aggregation. Unknown timestamps, missing boundaries and malformed records retain holds; undated incremental touches cannot be overwritten by dated ones. Folder/child aggregation and consumer idle/done rules are unchanged. Command target scanning is now scoped to git invocations.

Agent decision (2026-11-14, yolo): filter stale touches once in the collector before combining transcripts. Why: BACKLOG, clean-up and the incremental observer receive the same ownership evidence, with each sub-agent's own turn clock. Alternatives: add expiry separately to every consumer (rejected: duplicated safety rules and record-format changes); expire all touches after 30 minutes (rejected: releases a long current turn).

Sibling search: checked BACKLOG holdBinds, shell _binding_holds, clean_view and incremental observations. The two readers required the same fix and are covered here; no additional out-of-scope defect was found. The initiative's failure recording and automatic clean-up remain in their existing member tasks.

Local validation: AC1 and AC2 exact check commands each passed, 36 tests each. AC3 remains unmarked for final-head CI. The broader affected run reproduced the existing observer watch timeout tracked by BF-MWESTRQOJVVM; isolated diagnosis reports `watch update missing`, while the shared-harness case passes in isolation. No duplicate task was minted.

The 29-file affected run finished with 1,209 passes and five failures. Two review-inventory failures identified missing selector edges for the regression's new imports; added both to tests/fixtures/review-coverage-extra/harness-observations.json. The other failures are the existing watcher timeout, shared harness collection count 2 instead of 1, and missing BACKLOG pane inside the ten-second startup window. The latter two pass unchanged in isolation and are recorded as BF-MWG794WH36RM (shared harness cache reuse verification) and BF-MWG795346J41 (Ops startup readiness / process-count budget). No runtime fix for those follow-ups is included here.
