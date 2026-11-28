---
id: BF-MVT0K4WO5EWA
title: Refuse hold-sensitive actions when agent transcript scans cannot be read
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "An unreadable Claude projects directory or subagents directory, or an unreadable Claude/Codex transcript needed to discover a live agent's by-path holds, reports incomplete hold evidence instead of silently treating it as no touches. Missing paths retain their documented no-record behavior. Named fixtures fail on the parent and pass after the fix."
    check:
      command: "grep -q 'collect: unreadable transcript sources report incomplete holds' tests/ops-tooling-agent-holds.test.mjs && node --test tests/ops-tooling-agent-holds.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Cleanup and duplicate-launch/dispatch guards refuse to act on incomplete hold evidence, naming the failed source; readable sources keep their existing holds. Fixture cleanup removes no worktree and the launch guard starts no agent when transcript discovery is unreadable. Chain-only nesting warnings retain their nonblocking behavior."
    check:
      command: "grep -q 'unreadable transcript holds refuse cleanup and launch' tests/ops-tooling.test.mjs && node --test tests/ops-tooling.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Found while fixing BF-MVR13EYWQXTI. Unlike that task's chain-nesting scan, the other `listDir` callers in
`ops/agent_holds.mjs` discover worktree holds: `collect` enumerates Claude projects and each session's
subagents. The helper catches every error as `[]`; adjacent Claude transcript reads and `codexThreads`
also swallow read failures. The daemon's `readHead` catch can lose a rollout before `codexThreads` sees it.

A scratch reproduction on d5508f3b used OPS_PROCS, OPS_CLAUDE_SESSIONS and OPS_CLAUDE_PROJECTS: a live Claude
session's readable transcript contained a Bash `cd` into a second worktree. `collect` returned holds for
both its own folder and that target. Replacing the projects directory with a regular file returned only
the own-folder hold, without an error. This can make a cleanup or dispatch guard judge an incomplete scan
as complete. Backlog, archive and git-log searches found no duplicate task.

Hypothesis: blanket filesystem catches erase non-ENOENT evidence failures. Confirm each affected path
with deterministic ENOTDIR/EISDIR fixtures before changing it. Preserve normal missing-record handling
and the distinct display-only chain warnings introduced by BF-MVR13EYWQXTI; this task is independent of
that fix. Do not broaden into transcript syntax/status handling without reproduction evidence.

## Tests that prove it

- Add `collect: unreadable transcript sources report incomplete holds` in tests/ops-tooling-agent-holds.test.mjs.
  Use temporary fake processes, session records and transcripts; demonstrate the healthy target hold first,
  then replace each source with a file/directory of the wrong kind. Cover Claude projects, subagents,
  transcript reads and Codex rollout/daemon-header reads; assert a diagnostic instead of successful absence.
- Add `unreadable transcript holds refuse cleanup and launch` in tests/ops-tooling.test.mjs using its scratch
  repositories and fake provider binaries. Assert no cleanup or launch effects on a failed scan, and normal
  holds with readable sources. Missing-source fixtures still succeed where absence is legitimate.
- Run those named cases on the parent before the fix; use final PR CI for suite-green.

## Cause

Confirmed hypothesis: blanket filesystem catches in `collect` (ops/agent_holds.mjs) turned every read failure into
"no record". `listDir` (`catch { return []; }`) read the Claude projects folder and each session's sub-agents folder;
the transcript read (`catch { continue; }`), the sub-agent transcript read (`catch { /* gone */ }`), `codexThreads`'
rollout read (`catch { continue; }`) and the daemon's `readHead` (`catch { /* gone */ }`) did the same. Evidence: on the
parent, `collect: unreadable transcript sources report incomplete holds` replaced each source with the wrong kind
(projects and sub-agents folders with a file: ENOTDIR; a transcript, a sub-agent transcript, a Codex rollout and a
daemon rollout with a folder: EISDIR). Every case returned a scan with the target hold silently gone (for example
`cd claude:70 cd` and `sub claude:70 edit` missing with the projects folder a file), and the CLI exited 0 printing the
partial records. The missing-source cases already passed.

Fix: `readSource` returns null only for a missing source (ENOENT; for a per-project transcript path also ENOTDIR, a
stray file beside the project folders) and otherwise throws `hold scan incomplete: cannot read <source> <path>
(<code>)`. The CLI then exits nonzero, which every hold-sensitive caller already treats as a refusal: `wt clean`
prints `cleanup refused: live-agent checks failed`, and `_wt_take` (dispatch and launch) prints `cannot verify live
agents`. In both, the scan's own message names the source. Chain nesting failures stay display-only CHAIN_ERROR records.

## Agent decisions

Agent decision (2026-10-29, yolo): an unreadable hold source fails the whole scan (the CLI exits nonzero) instead of adding a new record type. Why: that is the existing contract for incomplete hold evidence (liveProcs' "cannot inspect ... cleanup refused"), and wt clean, _wt_take (dispatch and launch), resume and BACKLOG's live scan already refuse on a failed _agent_holds; easiest to undo. Alternatives: a HOLD_ERROR record beside CHAIN_ERROR (rejected: every acting consumer would have to learn to refuse on it, and one that missed it would act on partial holds); marking the agent's holds unknown so it blocks every worktree (rejected: new semantics in the views and guards for a rare fault, a larger change).
Agent decision (2026-10-29, yolo): ENOTDIR on a per-project transcript path counts as missing; on the projects folder or a sub-agents folder it fails. Why: under a readable projects folder that error can only mean the entry is a stray file (a .DS_Store), which holds no transcript. Alternatives: list only directory entries (rejected: a symlinked project folder would be dropped silently); fail on every ENOTDIR (rejected: one stray file in the projects folder would refuse every cleanup and launch).
Agent decision (2026-10-29, yolo): the Claude projects folder is read only once a live Claude session needs it. Why: the criteria ask for failure when a source is needed to discover a live agent's holds. Alternatives: read it on every scan as before (rejected: an unreadable folder would refuse cleanup on a machine running only Codex agents, where it holds no evidence); re-read it per session (rejected: repeated reads for the same answer).
Agent decision (2026-10-29, yolo): transcript parsing stays outside the narrowed catch, so an exception from claudeTouches or hold now propagates instead of skipping the transcript. Why: the old try wrapped read and parse together and hid both; claudeTouches already skips malformed lines itself. Alternatives: keep a catch-all around the parse (rejected: reintroduces the blanket catch this task removes); catch only TypeError there (rejected: guessing at transcript syntax handling without a reproduction, which this task excludes).
