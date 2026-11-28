---
id: T-MWLQQKKD55W0
title: "Add orbit wt run: one command that hands a worktree to the agent it starts"
type: NF
kind: feature
status: TODO
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: bin/orbit }
    - { kind: path, ref: ops/agents.zsh }
  outputs:
    - { kind: path, ref: ops/wt_run.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/wt-run.test.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: docs/PROVIDERS.md, ac: [AC4] }
    - { kind: path, ref: docs/OPS-MENU.md, ac: [AC4] }
  effects:
    writes:
      - ops/wt_run.mjs
      - bin/orbit
      - ops/agents.zsh
      - ops/test_affected.mjs
      - tests/wt-run.test.mjs
      - docs/PROVIDERS.md
      - docs/OPS-MENU.md
      - docs/REVIEW.md
      - changelog.d/t-mwlqqkkd55w0.md
      - backlog/t-mwlqqkkd55w0.md
    changes: [cli-surface]
  capabilities: { required: [node-tests, shell-zsh], tier_hint: frontier }
  consequence: high
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`orbit wt run <worktree> -- <command> [args...]` reserves the worktree for the session the command starts, runs the command with its cwd at the worktree root and the caller's stdin, stdout and stderr, and exits with the command's exit code. While the command runs the worktree's lock is the launch reservation (`orbit:launch=<ms>`), which a Claude session's SessionStart claim turns into its own. A command that cannot be started exits nonzero, says why, and leaves the worktree without the reservation it wrote. tests/wt-run.test.mjs proves it by running bin/orbit on a fixture repository in the test 'orbit wt run: reserves, starts the command in the worktree and passes its exit code on'."
    check:
      command: "grep -q 'orbit wt run: reserves, starts the command in the worktree and passes its exit code on' tests/wt-run.test.mjs && node --test --test-name-pattern='reserves, starts the command in the worktree' tests/wt-run.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "`orbit wt run` hands over only a worktree that is the caller's or nobody's, with no takeover flag. It proceeds on an unheld worktree, on a session lock whose process has ended, and on a session lock that names the calling Claude session (found as `orbit wt claim` finds it: the nearest Claude ancestor's session record). It refuses, exits nonzero, starts nothing and leaves the lock unchanged for the main checkout, a path that is no worktree, a foreign lock, a transfer lock, a live launch reservation and a session lock held by any other live process. When the caller's own lock was handed over and the command has exited, the caller's next write there is allowed (the child's lock names an ended process, which the caller's session may claim). tests/wt-run.test.mjs proves the three allowed and six refused cases in the test 'orbit wt run: hands over only a worktree that is the caller's or nobody's'."
    check:
      command: "grep -q \"orbit wt run: hands over only a worktree that is the caller's or nobody's\" tests/wt-run.test.mjs && node --test --test-name-pattern='hands over only a worktree' tests/wt-run.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: behaviour-test
    text: "For a harness that runs no Claude hooks, `orbit wt run --codex` and `--mirror` (also chosen when the command's name is `codex` or `mirror`) lock the worktree with the lasting session lock those launches use today (`orbit:session=codex:<ms>`, `orbit:session=mirror:<ms>`) while the command runs, and drop it when the command exits if it is still the reason the command wrote; a lock that changed in the meantime (a Morse enrolment adopted it, a transfer moved it) is left alone. tests/wt-run.test.mjs proves both in the test 'orbit wt run: a hookless harness holds the worktree while it runs and gives it back'."
    check:
      command: "grep -q 'orbit wt run: a hookless harness holds the worktree while it runs and gives it back' tests/wt-run.test.mjs && node --test --test-name-pattern='a hookless harness holds the worktree' tests/wt-run.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: docs-updated
    text: "docs/PROVIDERS.md and docs/OPS-MENU.md (beside `orbit wt claim`) describe `orbit wt run`: what it hands over and what it refuses, that it is the way a session or a script starts another agent in a worktree the starter holds or in one for Codex or Mirror, that a Claude session started in an unheld worktree needs no command at all, and that it launches nothing by itself: no routing, no backlog dispatch and no grant. The `orbit wt` usage line lists `run`. docs/REVIEW.md's inventory and ops/test_affected.mjs map ops/wt_run.mjs to its test. changelog.d/t-mwlqqkkd55w0.md has one bullet."
    check:
      command: "test -f changelog.d/t-mwlqqkkd55w0.md && grep -q 'orbit wt run' docs/PROVIDERS.md && grep -q 'orbit wt run' docs/OPS-MENU.md && grep -q 'wt_run.mjs' docs/REVIEW.md && grep -q 'run' <(bin/orbit wt 2>&1)"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence (it writes bin/orbit and ops/test_affected.mjs); it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Nothing else was changed. Every non-suite check was run at this head and fails today, as it should.

Give every launcher, a person's script and an agent alike, one command that starts an agent in a worktree and gets
the ownership right, so nobody has to learn the reservation protocol.

## Why

Worktree ownership is a git lock (plugin/lib/worktree-owner.mjs). Today a launcher hands a worktree to the session
it starts by reserving it first (`reserve()`, the lock `orbit:launch=<ms>`, claimed at SessionStart within 10
minutes) and releasing it if the launch never starts (`release()`). Only Orbit's own launchers do this:
`_wt_reserve`, `_wt_release` and `_agent_reserve` in ops/agents.zsh, and chain/program-runtime.mjs. The protocol has
rules a caller must get right: reserve immediately before the spawn, release on a failed start, pass `--takeover`
for a held worktree, pass `--codex` or `--mirror` for a harness without hooks. The project map records incidents
from each of them (a lock stuck for ten minutes after a failed dispatch and after an aborted launch, a planner and a
wrapper both reserving, a wrapper refusing its own pending launch).

BF-MWLPZ9H1HE7F removes the need for any of it in the common case: a Claude session owns the unheld worktree it
starts in. Two cases remain, and both matter once agents start their own agents:

1. **The starter holds the worktree.** When a Claude session runs `git worktree add`, the claim hook
   (plugin/hooks/worktree-claim.mjs) locks the new worktree to that session. A child started there is refused as
   being in another session's worktree, because its parent is alive.
2. **Codex and Mirror run no hooks.** Nothing claims for them; the launcher's lock is the only ownership they get.

## What to build

`orbit wt run <worktree> [--codex|--mirror] -- <command> [args...]`, in a new ops/wt_run.mjs reached from the `wt)`
case in bin/orbit (line 135) and the `wt` function in ops/agents.zsh (line 2168, as `footprint` is at line 2182).
It uses `reserve()`, `release()`, `owner()` and `operatorSession()` from plugin/lib/worktree-owner.mjs and adds no
locking logic of its own; every lock change stays inside the transition lock those functions take.

The caller never sees the sequence: reserve, start, release on a failed start, and for a hookless harness unlock on
exit. The rule for what may be handed over is AC2's: the caller's own worktree or nobody's, never another live
holder's, so the command needs no takeover flag and an agent cannot use it to take a worktree.

Out of scope: moving Orbit's own launchers onto this command (a later refactor once it has run in use); any routing,
admission or Morse enrolment (the Router's managed writable child boundary stays held, docs/ROUTER.md "Boundaries and
child coverage"; a Claude child enrols itself at SessionStart); and backlog dispatch, which stays the operator's.

## Decisions

Operator decision (2026-11-18): hand-offs that start-claims cannot cover go in this task as one front-door command, `orbit wt run`, instead of publishing raw `orbit wt reserve` and `release`. The operator wants agents to start their own agents easily and often through the model router, without one closed launch path.

Agent decision (2026-11-18, yolo): the command hands over only the caller's own worktree or an unheld one and has no takeover flag. Why: `reserve --takeover` takes any session's lock, which an agent must never be able to do, and the operator already has `orbit wt claim` and stranded resume for recovery. Alternatives: expose `--takeover` (rejected: it lets a session take a live session's worktree); refuse every held worktree (rejected: it leaves out the parent that created the worktree for its child, the main case this task is for).

Agent decision (2026-11-18, yolo): criteria AC1 to AC4 were written by the minting agent. Why: the operator chose the command and its purpose, and yolo rule 3 has the agent write missing criteria. Alternatives: ask the operator for each criterion (rejected: implementation detail under the decision above); leave the task without criteria for the executing agent (rejected: lint refuses it and the task could not be dispatched).

## Tests

tests/wt-run.test.mjs runs bin/orbit as a child process on a scratch git repository with a temporary HOME
(tests/helpers/ops-fixture.mjs, `withoutOrbitEnv`), as tests/worktree-owner.test.mjs does for `reserve`. The started
command is a small node script that writes what it saw (its cwd and the worktree's lock from `git worktree list
--porcelain`) to a file and exits with a chosen code. The calling Claude session is supplied through the seam the
existing `operatorSession` tests use (`OPS_CLAUDE_SESSIONS`; see tests/dispatch-headless.test.mjs). One named test
per criterion; the failure modes are AC1's command that cannot start and AC2's six refusals, each asserting the exit
code, that nothing was started and that the lock is unchanged.

`zsh -n ops/agents.zsh` after editing it.

## Related

- BF-MWLPZ9H1HE7F, start-claims and the guard fixes. Independent; either may land first.
- T-MVZTP613F46M, releasing the session lock when its Claude session ends. Independent.
