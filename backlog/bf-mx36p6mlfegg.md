---
id: BF-MX36P6MLFEGG
title: Allow Codex SessionStart to claim codex:<ms> worktree reservations and use Codex ancestor PID across Codex hooks
type: BF
status: TODO
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-30
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A Codex `SessionStart` in a worktree reserved with `orbit:session=codex:<ms>` transitions the git worktree lock to that Codex session's ID so `codex/hooks/pre-tool.mjs` allows edits and `git commit` for that session while blocking a different session ID, and `codex/hooks/session-start.mjs` does not falsely report ownership when `claim()` refuses. Proven by 'codex session-start claims a codex:<ms> worktree reservation so pre-tool allows edits and commits' in `tests/codex-hooks.test.mjs`.
    check:
      command: grep -q 'codex session-start claims a codex:<ms> worktree reservation so pre-tool allows edits and commits' tests/codex-hooks.test.mjs && node --test --test-name-pattern 'codex session-start claims a codex:<ms> worktree reservation so pre-tool allows edits and commits' tests/codex-hooks.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: regression-test
    text: "`codex/hooks/session-end.mjs` releases a worktree lock claimed by that Codex session on `SessionEnd` (using `codexPid` / matching `session_id`) without touching another session's or foreign lock. Proven by 'codex session-end releases a claimed codex worktree lock on exit' in `tests/codex-hooks.test.mjs`."
    check:
      command: grep -q 'codex session-end releases a claimed codex worktree lock on exit' tests/codex-hooks.test.mjs && node --test --test-name-pattern 'codex session-end releases a claimed codex worktree lock on exit' tests/codex-hooks.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: plugin/lib/worktree-owner.mjs
    - kind: path
      ref: codex/hooks/session-start.mjs
    - kind: path
      ref: codex/hooks/pre-tool.mjs
    - kind: path
      ref: codex/hooks/session-end.mjs
    - kind: path
      ref: tests/codex-hooks.test.mjs
  outputs:
    - kind: path
      ref: plugin/lib/worktree-owner.mjs
      ac:
        - AC1
        - AC2
    - kind: path
      ref: codex/hooks/session-start.mjs
      ac:
        - AC1
    - kind: path
      ref: codex/hooks/pre-tool.mjs
      ac:
        - AC1
    - kind: path
      ref: codex/hooks/session-end.mjs
      ac:
        - AC2
    - kind: path
      ref: tests/codex-hooks.test.mjs
      ac:
        - AC1
        - AC2
  effects:
    writes:
      - plugin/lib/worktree-owner.mjs
      - codex/hooks/session-start.mjs
      - codex/hooks/pre-tool.mjs
      - codex/hooks/session-end.mjs
      - tests/codex-hooks.test.mjs
      - tests/worktree-owner.test.mjs
    changes:
      - plugin-hook
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Headless and interactive Codex sessions launched in Orbit-reserved worktrees are blocked by Orbit's own ownership guard (`codex/hooks/pre-tool.mjs`) on file edits or `git add`/`git commit` because the worktree remains locked to `orbit:session=codex:<ms>`.

## Root cause (verified on HEAD)

1. `plugin/lib/worktree-owner.mjs:332` (`reserveIn`) reserves Codex worktrees with `orbit:session=codex:<ms>` (no pid, no successor).
2. `codex/hooks/session-start.mjs:41-44` checks `isCodexReserve = o.kind === 'session' && /^codex:\d+$/.test(o.id)` and calls `claim(t, session, Date.now(), claudePid())` expecting to take over the lock.
3. `plugin/lib/worktree-owner.mjs:243-244` (`claim`) only permits `o.kind === 'unlocked' || o.kind === 'launch' || standing(...) === 'own'`. Because `standing()` returns `'other'` for `codex:<ms>`, `claim()` silently returns `false` and never updates the lock.
4. `codex/hooks/session-start.mjs:45-46` ignores `claim()`'s return value and still prints `WORKTREE: this session works in its own worktree ... locked to it by Orbit. Work here.`, after which `codex/hooks/pre-tool.mjs:119` refuses the session's edits/commits as another session's worktree.
5. Additionally, `codex/hooks/session-start.mjs`, `codex/hooks/pre-tool.mjs`, and `codex/hooks/session-end.mjs` all pass `claudePid` (which looks for an ancestor `claude` process and returns `null` inside Codex). Consequently `codex/hooks/session-end.mjs:19` (`hold.pid === null`) never releases a claimed Codex worktree lock on exit.

## What done looks like

- In `plugin/lib/worktree-owner.mjs`: add a `codexPid` helper (matching an ancestor `codex` process, mirroring `claudePid`/`claudeComm`), and extend `claim(tree, session, now, pid, opts)` with `{ acceptCodexReserve = false }` so when `acceptCodexReserve: true`, `claim()` atomically transitions `orbit:session=codex:<ms>` to `orbit:session=<session>[@<pid>]` under `withTransition`. Default `acceptCodexReserve: false` preserves existing isolation so Claude or unrelated callers never steal a `codex:<ms>` lock; once claimed to a real `<session-id>`, a second Codex session sees a normal session lock and cannot steal it.
- In `codex/hooks/session-start.mjs`: pass `codexPid()` and `{ acceptCodexReserve: true }` to `claim(...)`, re-check actual ownership after claiming, and emit the `WORKTREE: ... Work here.` notice only when this session genuinely owns the lock (otherwise emit `WORKTREE LAUNCH NOTICE`).
- In `codex/hooks/pre-tool.mjs` and `codex/hooks/session-end.mjs`: use `codexPid` instead of `claudePid`, and allow `session-end.mjs` to release this session's own lock cleanly (including when `hold.pid === null` if no Codex ancestor existed at claim time, or when `hold.pid === codexPid()` / `!alive(hold.pid)`).
- Add fails-first regression tests in `tests/codex-hooks.test.mjs` proving: (1) a Codex `SessionStart` transitions `orbit:session=codex:<ms>` to the Codex session lock so `codex/hooks/pre-tool.mjs` allows `apply_patch`/edits and `git commit` for that session while still blocking a different session ID, and (2) `codex/hooks/session-end.mjs` releases the claimed Codex worktree lock on exit without touching foreign locks.
