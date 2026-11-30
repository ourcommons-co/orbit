---
id: BF-MX36P6MLFEGG
title: Allow Codex SessionStart to claim codex:<ms> worktree reservations and use Codex ancestor PID across Codex hooks
type: BF
status: DONE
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
    done: true
    covers: regression-test
    text: A Codex `SessionStart` in a worktree reserved with `orbit:session=codex:<ms>` transitions the git worktree lock to that Codex session's ID so `codex/hooks/pre-tool.mjs` allows edits and `git commit` for that session while blocking a different session ID, and `codex/hooks/session-start.mjs` does not falsely report ownership when `claim()` refuses. Proven by 'codex session-start claims a codex:<ms> worktree reservation so pre-tool allows edits and commits' in `tests/codex-hooks.test.mjs`.
    check:
      command: grep -q 'codex session-start claims a codex:<ms> worktree reservation so pre-tool allows edits and commits' tests/codex-hooks.test.mjs && node --test --test-name-pattern 'codex session-start claims a codex:<ms> worktree reservation so pre-tool allows edits and commits' tests/codex-hooks.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.339234, session: cc4065b1-4981-4ef2-a2d1-f13458d626a5, usage: { input: 120, cache_creation: 139791, cache_read: 6769130, output: 43330 }, context_pct: 15.2 }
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

## Hypothesis, evidence and fix (2026-11-30)

Hypothesis: `claim()` (`plugin/lib/worktree-owner.mjs`) refuses the `orbit:session=codex:<ms>` reservation because
`standing()` reads it as `other`, so the lock never moves to the Codex session; `codex/hooks/session-start.mjs` ignores
that refusal and announces ownership. Confirmed if a SessionStart over such a worktree leaves the lock unchanged;
refuted if the lock moves and pre-tool still refuses.

Reproduction, on the parent commit 97957f2 with only the new tests added:
`node --test tests/codex-hooks.test.mjs` failed both regression tests at the claim assertion:
`actual: 'orbit:session=codex:1764460800000', expected: 'orbit:session=codex-thread-1@<pid>'` (and the same for
`codex-end-a`). The lock was never re-keyed: hypothesis confirmed.

One correction to the report: `claudePid` does not look for a `claude` process and never returns null; it returns the
hook's parent (or its parent past a non-exec'ing shell). Inside Codex that is whatever spawned the hook, not a located
Codex process, and a pid-less claim was never released by `session-end.mjs` because it refused `hold.pid === null`.

Fix:
- `plugin/lib/worktree-owner.mjs`: `claim(tree, session, now, pid, { acceptCodexReserve = false })` also takes a
  `codex:<ms>` reservation when the option is set, judged again inside `withTransition`; `isCodexReserve(owner)`;
  `codexComm` and `codexPid()`, which walks `ps` up to the nearest Codex process and returns null when there is none,
  ps fails, or that process is a shared `codex app-server` / `mcp-server`.
- `codex/hooks/session-start.mjs`: claims with `codexPid()` and `{ acceptCodexReserve: true }`, then emits the
  `WORKTREE: ... Work here.` notice only when the lock now names this session (`standing` is `own`), else the
  `WORKTREE LAUNCH NOTICE`. A throwing claim (busy transition) no longer drops the notice.
- `codex/hooks/pre-tool.mjs`: `codexPid` in place of `claudePid`.
- `codex/hooks/session-end.mjs`: `codexPid` in place of `claudePid`; releases this session's lock also when it carries
  no pid; a same-id lock held by another live process still stays.

Regression tests: 'codex session-start claims a codex:<ms> worktree reservation so pre-tool allows edits and commits'
and 'codex session-end releases a claimed codex worktree lock on exit' (tests/codex-hooks.test.mjs), with a fake `ps`
on PATH deciding the Codex ancestor so they hold under any harness; unit tests for the option and `codexPid` in
tests/worktree-owner.test.mjs.

Siblings: `plugin/antigravity/orbit/hooks/session-start.mjs` has the same bug for `antigravity:<ms>`: minted as
T-MX36XLTQAJZI. Mirror's `mirror:<ms>` has no claim hook (noted there).

## Agent decisions

- Agent decision (2026-11-30, yolo): codexPid returns null for a shared Codex server (`codex app-server`, `codex mcp-server`), so the claim is pid-less there. Why: one app-server process hosts many sessions, and a lock carrying its pid would make every other session in it a successor that owns the worktree, which breaks "a second Codex session cannot steal it". Alternatives: return any Codex ancestor's pid (rejected: shares ownership across app-server sessions); always claim pid-less (rejected: a crashed Codex TUI's lock could then never be swept by releaseEnded or taken by its successor).
- Agent decision (2026-11-30, yolo): a claimed Codex lock keeps the ordinary `orbit:session=<id>@<pid>` form, with no `codex:` marker. Why: the task asks for that form, and it makes the lock an ordinary session lock to standing, releaseEnded and the rule guard. Alternatives: `orbit:session=codex:<id>@<pid>` (rejected: owner() would parse it, but the resume tooling reads a `codex:` id as a launch time); keep the reservation and teach standing() about Codex sessions (rejected: every caller would need the Codex session id mapping).
- Agent decision (2026-11-30, yolo): the regression tests fake `ps` on PATH to fix the Codex ancestor. Why: the suite may itself run under Codex, where a real Codex ancestor would make the "different session" a successor. Alternatives: an environment override read by codexPid (rejected: a hidden production knob); reparenting the hook process in the test (rejected: fragile and slow).
