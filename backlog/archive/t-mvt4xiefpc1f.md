---
id: T-MVT4XIEFPC1F
title: Refuse hold-sensitive actions when a live Claude session record cannot be read
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In collect (ops/agent_holds.mjs), a live claude process whose session record (OPS_CLAUDE_SESSIONS/<pid>.json) cannot be read for a reason other than ENOENT (a folder in its place: EISDIR) fails the scan, naming the record, instead of dropping the session id and with it the transcript's by-path holds. A missing record keeps its documented no-record behavior, and a record that is not valid JSON keeps its current handling (out of scope: no reproduction). The named test fails on the parent and passes after the fix."
    check:
      command: "grep -q 'collect: an unreadable Claude session record reports incomplete holds' tests/ops-tooling-agent-holds.test.mjs && node --test tests/ops-tooling-agent-holds.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.27379, session: 703b228d-de88-45a8-bd76-35c7cacf957d, usage: { input: 34, cache_creation: 84333, cache_read: 1573450, output: 14215 } }
---

Found while fixing BF-MVT0K4WO5EWA, which made the Claude projects folder, transcripts, sub-agents and Codex rollout
reads in `collect` fail the scan on anything but a missing source. The session record those reads start from is a
sibling it left alone: `claudeRecord` (ops/agent_holds.mjs) reads `<sessions>/<pid>.json` through `readJson`, which
returns null for every failure, read or parse. With no record the agent has no session id, so `collect` never opens
its transcript and the by-path holds it shows (a `cd`, an edit, a sub-agent's work) silently vanish; only the
process's own folder still holds. `wt clean`, the dispatch guard and a launch then treat a worktree the agent works in
as free.

Reproduced on this task's parent (scratch script, OPS_PROCS + OPS_CLAUDE_SESSIONS + OPS_CLAUDE_PROJECTS): a live
`claude` (pid 70) whose readable transcript `cd`s into a second worktree held `own folder` and `target cd`. Replacing
`70.json` with a directory returned only `own folder`, without an error.

`roots()` also reads the record through `claudeRecord`, for a display and launch-guard reading that already leaves out
what it cannot read; decide there whether an unreadable record should just lose its status or refuse, and keep the
two callers' behavior stated in the code.

## How

Use BF-MVT0K4WO5EWA's `readSource` pattern: ENOENT is no record; any other read error throws
`hold scan incomplete: cannot read Claude session record <path> (<code>)`. Keep the JSON parse failure (a record caught
mid-write) as it is unless a reproduction shows it loses holds; do not broaden into record syntax handling.

## Tests that prove it

- Add `collect: an unreadable Claude session record reports incomplete holds` in
  tests/ops-tooling-agent-holds.test.mjs, next to BF-MVT0K4WO5EWA's `holdSourcesFixture`: show the healthy `cd` hold
  first, then a folder in place of the record (EISDIR) makes `collect` throw with the record's path, and a missing
  record still scans, holding only the process's own folder.
- Run it on the parent before the fix; the final PR's CI run is the suite-green evidence.

## Cause

Hypothesis (stated before the fix): `claudeRecord` reads `<sessions>/<pid>.json` through `readJson`, which returns
null for EISDIR as for a missing file, so `a.session` stays unset and `collect` skips the transcript loop. A strict
read that throws on anything but ENOENT would make the scan fail instead.

Evidence: on the parent, the new test `collect: an unreadable Claude session record reports incomplete holds` saw
the healthy `cd claude:70 cd` hold, then with a folder in place of `70.json` failed with "Missing expected
exception": the scan returned without the record's error. With `claudeRecord` reading through `readSource`
('Claude session record'), the same test passes: EISDIR throws `hold scan incomplete: cannot read Claude session
record <path> (EISDIR)`, a missing record still scans (only `claude:70`'s folder holds), and a record that is not
JSON keeps its no-record handling. That confirms the hypothesis; the fix reads the record the way the transcript
reads already do.

`roots()` masks the throw (`recordOf`): the record there only gives a status and tells a claimed Agent View spare
from a warm one. `_agent_layers` drops stderr and prints nothing when `--roots` fails, so refusing would hide every
agent from the one-agent guard. Pinned by `roots: an unreadable Claude session record loses its status, never the
reading`, which fails when `roots()` refuses.

Siblings: the sub-agent `.meta.json` read (`readJson`) only names `via` and holds nothing; `tab_status.mjs` reads
the record for a tab's status display. Neither drops a hold, so no found work.

## Agent decisions

Agent decision (2026-10-29, yolo): roots() reads an unreadable session record as no record (loses its status; a claimed Agent View spare reads as infra) instead of refusing. Why: _agent_layers swallows a --roots failure and prints nothing, so a refusal would show the one-agent guard no agent at all, which fails open; the project map's unreadable-holder convention exempts non-destructive status reads. Alternatives: refuse in roots() too (rejected: hides every agent from the launch guard and picker); count an unreadable record's process as an agent with unknown status (rejected: changes roots()' documented leave-out-what-it-cannot-read contract beyond this task's scope).
