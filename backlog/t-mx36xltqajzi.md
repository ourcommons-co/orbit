---
id: T-MX36XLTQAJZI
title: Antigravity SessionStart cannot claim its antigravity:<ms> worktree reservation
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "An Antigravity `SessionStart` in a worktree reserved with `orbit:session=antigravity:<ms>` re-keys the lock to that session's ID, so `plugin/antigravity/orbit/hooks/pre-tool.mjs` allows that session's edits and `git commit` and still refuses a different session ID; when the claim is refused the hook emits `WORKTREE LAUNCH NOTICE`, never the `WORKTREE: ... Work here.` ownership notice. Proven by 'antigravity session-start claims an antigravity:<ms> worktree reservation so pre-tool allows edits and commits' in `tests/antigravity-plugin.test.mjs`, which fails on the code before the fix."
    check:
      command: grep -q 'antigravity session-start claims an antigravity:<ms> worktree reservation so pre-tool allows edits and commits' tests/antigravity-plugin.test.mjs && node --test --test-name-pattern 'antigravity session-start claims an antigravity:<ms> worktree reservation so pre-tool allows edits and commits' tests/antigravity-plugin.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: plugin/antigravity/orbit/hooks/session-start.mjs
    - kind: path
      ref: plugin/antigravity/orbit/hooks/pre-tool.mjs
    - kind: path
      ref: plugin/lib/worktree-owner.mjs
  outputs:
    - kind: path
      ref: plugin/antigravity/orbit/hooks/session-start.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/antigravity-plugin.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - plugin/antigravity/orbit/hooks/session-start.mjs
      - plugin/antigravity/orbit/hooks/pre-tool.mjs
      - plugin/lib/worktree-owner.mjs
      - tests/antigravity-plugin.test.mjs
      - tests/worktree-owner.test.mjs
    changes:
      - plugin-hook
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a23075-3d3b-7ee2-a5ed-9e30416dc9d8, usage: { input: 57194, cache_read: 312576, output: 5688 }, context_pct: 28.2 }
---

Found while fixing BF-MX36P6MLFEGG (the same bug for Codex). `plugin/antigravity/orbit/hooks/session-start.mjs:42-45`
treats an `orbit:session=antigravity:<ms>` reservation (written by `plugin/lib/worktree-owner.mjs` reserveIn with
`--antigravity`) as this session's (`isAgyReserve`), calls `claim(t, session, Date.now(), claudePid())`, ignores its
result and prints `WORKTREE: ... locked to it by Orbit. Work here.`. But `claim()` only takes an unlocked, launch or
`standing() === 'own'` lock, and `standing()` reads `antigravity:<ms>` as `other`, so the claim returns false, the lock
never moves to the session, and `plugin/antigravity/orbit/hooks/pre-tool.mjs` (rule-guard `place`) is expected to
refuse that session's edits and commits as another session's worktree. Both hooks also pass `claudePid`, which is the
hook's parent process, not a located Antigravity process.

BF-MX36P6MLFEGG fixed Codex by adding `claim(..., { acceptCodexReserve: true })` and `codexPid()` in
`plugin/lib/worktree-owner.mjs`, and claiming then re-checking ownership in `codex/hooks/session-start.mjs`. Do the
same for Antigravity: generalise the opt-in (for example an `acceptReserve: 'antigravity'` provider name, keeping the
default off so no other caller takes the reservation), decide which process identifies an Antigravity session (or
claim pid-less), and emit the ownership notice only when the lock now names this session. Check whether Antigravity
has a SessionEnd hook that should release the claimed lock, as `codex/hooks/session-end.mjs` does. Mirror's
`mirror:<ms>` reservation has no claim hook at all; whether it needs one is a separate question.

## Investigation before the fix

Parent: 4d6e8c229ac86e3e037aebba7d3af4aa6a8d01ab. With only the regression test added,
`node --test --test-name-pattern 'antigravity session-start claims an antigravity:<ms> worktree reservation so pre-tool allows edits and commits' tests/antigravity-plugin.test.mjs`
exited 1: the lock's actual id remained `antigravity:1796109380547`, expected `agy-session`.

Root-cause hypothesis: SessionStart's `isAgyReserve` at lines 42-45 admits a reservation that
`claim()` at plugin/lib/worktree-owner.mjs:246-253 refuses, since its only provider opt-in is Codex.
The ignored claim result causes a false ownership notice. A provider-scoped opt-in followed by an
exact owner-id check should re-key the lock and allow only the matching conversation. An unchanged
lock with that opt-in, or a different conversation allowed by pre-tool, would refute this hypothesis.

## Agent decisions

Agent decision (2026-12-01, yolo): claim Antigravity locks without a PID and use conversation IDs in pre-tool, preserving the Codex opt-in as a compatibility alias. Why: the hook parent is not evidence of a unique Antigravity session and existing Codex callers must keep working. Alternatives: reuse claudePid (rejected: a shared or short-lived parent can grant another conversation ownership); add Antigravity process discovery (rejected: no verified unique per-conversation process contract).

SessionEnd review: plugin/antigravity/orbit/hooks.json registers only SessionStart, PreToolUse and
PreInvocation, matching docs/PROVIDERS.md. There is no existing SessionEnd hook to repair. This fix
retains pid-less lock retention; it does not invent an unverified exit event. Mirror's reservation
has no claim hook and remains the separate lifecycle question already recorded in this task.

## Regression checks

- The reported input as its own named test in `tests/antigravity-plugin.test.mjs`: a worktree locked
  `orbit:session=antigravity:<ms>`, SessionStart, then pre-tool on an edit and `git commit` for that session (allowed)
  and for another session (refused). Run it against the parent commit first: it must fail there.
- A failure mode: a foreign lock or another session's lock at SessionStart is never claimed and yields the launch
  notice, not the ownership notice.

## Resolution and verification

The regression confirms the hypothesis: provider-specific acceptance in `claim()` re-keys the reservation
under the existing transition lock. SessionStart reads the owner back and requires the exact conversation ID,
including after claim errors. Pre-tool no longer passes an unrelated hook-parent PID.
`node --test tests/antigravity-plugin.test.mjs tests/worktree-owner.test.mjs` passes all 31 tests, including
foreign and other-provider locks, a competing claim, a busy transition, missing conversation ID and shared-parent
isolation. The exact AC1 command passes. AC2 stays locally unset: final-head ci-ok will supply its evidence in
the PR body. DONE is proposed closure conditional on that evidence and operator merge; this dispatch forbids
merging or enabling auto-merge.

Sibling search: Claude's worktree-claim hook conditions its receipt on a successful claim; Codex has its own
opt-in and SessionEnd handling, retained unchanged. Mirror's hookless reservation and Antigravity's absent exit
hook are lifecycle questions already stated in the objective, not newly reproduced defects.
