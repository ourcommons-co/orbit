---
id: DO-MVRMU9V7O1RD
title: Name the command forms a worktree-isolated session refuses in the unit brief's traps
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-ops-fixes-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "chain/briefs/BACKLOG-UNIT.md's '## Traps' section gains one entry: in a worktree-isolated session, commands whose operands are computed (an environment variable or a `$(...)` substitution as an operand) and inline `sh -c '...'` scripts inside `$(...)` are refused, so a criterion check of that shape is run from a script file written in the unit's worktree, and the agent says so in the pull request. The entry names a form that runs, and is pinned in tests/batch-briefs.test.mjs."
    check:
      command: "sed -n '/^## Traps/,$p' chain/briefs/BACKLOG-UNIT.md | grep -q 'worktree-isolated' && grep -q 'worktree-isolated' tests/batch-briefs.test.mjs && node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The entry's claim is true where it is made: the implementer runs one refused form and its script-file replacement in a worktree-isolated session and records both commands and outcomes in the pull request body. Review item: the check only proves the pin exists; the run is reviewed in the pull request."
    check:
      command: "grep -q 'worktree-isolated' chain/briefs/BACKLOG-UNIT.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18635-3ffd-7691-84d2-308a1ea97635, usage: { input: 82624, cache_read: 541696, output: 5390 } }
---

**What is wrong.** Unit agents keep losing turns to refusals in worktree-isolated Claude sessions, and the unit brief
does not warn them. This stage: unit 1's AC1 check (`env -u ... sh -c '. ./ops/style.sh; ...'` inside `$(...)`) was
refused inline, and the unit could run it only from a script file in its worktree. Earlier in this program:
chain-fixes unit 4 (step 2's `node "$ORBIT_HOME/ops/task_brief.mjs" ... "$PWD"` and `node --test $(orbit test
affected)`, now DO-MVR13EVHXGX7) and unit 8 (`shellcheck -s sh`, held for `/unblock`).

Found by run 2026-10-27-1-ops-fixes-0-1, unit 1 (T-MVKBJ48KMOHE). Minted at the ops-fixes stage-end boundary of
program 2026-10-27-1 (mint slot 17).

**Where the refusal comes from.** The units name "the worktree-isolation hook". Orbit's
plugin/hooks/worktree-isolation-guard.sh is a SessionStart hook that never blocks, and no PreToolUse hook in
plugin/hooks/hooks.json refuses computed operands. So the refusal is most likely Claude Code's own worktree-isolation
check, which Orbit cannot change: the brief is where it can help. The implementer confirms this first, and re-kinds
the task as hook if an Orbit hook is the source.

**Change.** One brief section per pull request (AGENTS.md): the Traps section only. DO-MVR13EVHXGX7 changes step 2
(section "How to do one"), so the two land separately. Neither depends on the other.

## Tests that prove it

- AC1's grep of the Traps entry, paired with its pin in tests/batch-briefs.test.mjs.
- AC2's recorded run of a refused form and its script-file replacement.

## Agent decisions

Agent decision (2026-10-29, yolo): retain kind docs and limit the warning to worktree-isolated Claude sessions, using the original Claude tool results plus a fresh Codex replay for the reviewed evidence. Why: the original transcript establishes the refusal and successful script invocation, Orbit's registered hooks have no matching rule, and this dispatched session uses Codex. Alternatives: change an Orbit hook (rejected: none caused the refusal); report the Codex replay as a fresh Claude refusal (rejected: it would misstate the evidence).

AC2 evidence: Claude session a0058b81-3a56-4a04-990a-2d804de2a5dc refused the inline check at
2026-10-27T22:07:14.579Z, then accepted `bash .orbit/scratch/ac1-check.sh` at 22:15:34.816Z (exit 0,
226 tests passed). The PR records both tool calls and results. This task's isolated Codex session replayed
the nested style assertions inline and via `bash .orbit/scratch/ac-check.sh`: both exited 0 with no output.
The fresh replay verifies the check and replacement; the original Claude transcript verifies the refusal.
