---
id: DO-MVR13EVHXGX7
title: Give the unit brief's design-map render step a form a worktree-isolated session runs
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-chain-fixes-0-1, unit: 4 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "chain/briefs/BACKLOG-UNIT.md step 2 (section 'How to do one') no longer tells the agent to run `node \"$ORBIT_HOME/ops/task_brief.mjs\" ... --design-map \"$PWD\"`, an operand computed from the environment that a worktree-isolated Claude session refuses; it names a form whose operands are literal (for example the resolved path typed out, or an `orbit` command if one exists), and still names ops/task_brief.mjs's design-map rendering."
    check:
      command: "! grep -qF 'node \"$ORBIT_HOME/ops/task_brief.mjs\"' chain/briefs/BACKLOG-UNIT.md && grep -q 'task_brief' chain/briefs/BACKLOG-UNIT.md && node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Every command the changed step names exists and runs as written from a unit worktree: the implementer runs it once in a worktree-isolated session and records the command and its output in the pull request body. The check passes before the change, legitimately: it pins the code the step names, so the brief and ops/task_brief.mjs cannot drift apart; the run itself is reviewed in the pull request."
    check:
      command: "test -f ops/task_brief.mjs && grep -q -- '--design-map' ops/task_brief.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a185ac-2f9c-7a83-b12d-59348216cc3a, usage: { input: 72751, cache_read: 973312, output: 5486 } }
---

**What is wrong.** In a worktree-isolated Claude session, chain/briefs/BACKLOG-UNIT.md step 2's literal
`<backlog cli> list --json | node "$ORBIT_HOME/ops/task_brief.mjs" <id> --design-map "$PWD"` is refused (the operand
to node is computed from the environment), so the agent has to type the paths out. Unit 4 lost two turns to it. The
same session refused `node --test $(orbit test affected)`, a form the brief does not name (step 5 already says to run
the listed files).

Found by run 2026-10-27-1-chain-fixes-0-1, unit 4 (T-MVMHTTHM2JNQ). Minted at the chain-fixes stage-end boundary of
program 2026-10-27-1 (mint slot 5). The unit called the refusing check "the plugin's isolation guard". No hook in
plugin/hooks/hooks.json matches it (worktree-claim.mjs never blocks; rule-bypass-guard.mjs refuses rule bypasses, not
computed operands), so it is probably Claude Code's own worktree-isolation check, which Orbit cannot change. The
implementer confirms the source first. If the refusal comes from an Orbit hook, the fix is that hook instead: re-kind
this task as hook and keep these criteria.

**Change.** One brief section per pull request (AGENTS.md): step 2 only. Update the pins in tests/batch-briefs.test.mjs
that quote the old line.

## Tests that prove it

- AC1's grep that the computed form is gone, paired with tests/batch-briefs.test.mjs pinning the new step.
- AC2's run of the new command from a worktree-isolated session, recorded in the pull request body.

## Agent decisions

Agent decision (2026-10-29, yolo): keep this as docs and spell out the existing renderer's absolute paths after reading them with separate commands. Why: the original refusal is Claude Code's worktree-isolation check, the Orbit hooks contain no matching check, and the transcript records a successful literal-path render. Alternatives: change an Orbit hook (rejected: none caused this refusal); add an orbit render command (rejected: unnecessary runtime scope for a step-2 docs fix).
