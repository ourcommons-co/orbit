---
id: T-MX36XLTQAJZI
title: Antigravity SessionStart cannot claim its antigravity:<ms> worktree reservation
status: TODO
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

## Tests that prove it

- The reported input as its own named test in `tests/antigravity-plugin.test.mjs`: a worktree locked
  `orbit:session=antigravity:<ms>`, SessionStart, then pre-tool on an edit and `git commit` for that session (allowed)
  and for another session (refused). Run it against the parent commit first: it must fail there.
- A failure mode: a foreign lock or another session's lock at SessionStart is never claimed and yields the launch
  notice, not the ownership notice.
