---
id: T-MVZTP65OSH7B
title: Continue a dispatched Claude task in its existing background session instead of a second claude --bg
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-02
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md", session: 34e87158-bc49-442e-ac9a-0cca7c7de2d5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named regression 'continue reuses the background session' drives _task_pick's claude branch with a `continue` verdict (task IN_PROGRESS, worktree exists under .claude/worktrees, no live agent) and a stubbed `claude` whose `agents --json --all` lists a done or stopped background row with cwd = that worktree; it asserts the stub receives `--bg --resume <sessionId>` and never a second plain `--bg`, so the worktree still has one row. With no existing row, `--bg` is used as today. It fails on the parent commit, which always runs `--bg`."
    check:
      command: "grep -qF 'continue reuses the background session' tests/ops-tooling.test.mjs && node --test --test-name-pattern='continue reuses the background session' tests/ops-tooling.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "A row in state working or blocked for that worktree refuses the continue with a message naming the row and 'claude agents' (today's `_wt_take` refusal, kept), and a resume that fails (exit nonzero) releases the reservation and prints 'not dispatched' as the `--bg` failure path does (BF-MVEWBSCR3A6B). The tests 'continue refuses a live row' and 'a failed continue releases the reservation' in tests/ops-tooling.test.mjs prove it."
    check:
      command: "grep -qF 'continue refuses a live row' tests/ops-tooling.test.mjs && grep -qF 'a failed continue releases the reservation' tests/ops-tooling.test.mjs && node --test --test-name-pattern='continue refuses a live row|a failed continue releases the reservation' tests/ops-tooling.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    done: true
    covers: regression-test
    text: "The routed dispatch path resumes too: with the Router's decision applied, a `continue` verdict resumes the worktree's ended background session with `--bg --resume <sessionId>` and starts no second one. The test 'routed continue resumes the background session' in tests/router-dispatch-decision.test.mjs proves it and fails on the code before the fix."
    check:
      command: "grep -q \"^test('routed continue resumes the background session'\" tests/router-dispatch-decision.test.mjs && node --test tests/router-dispatch-decision.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC5
    done: true
    text: "docs/OPS-MENU.md's dispatch passage says a continued Claude task resumes its background session and when a new one starts instead. Review item: the check pins the phrase; the passage is reviewed in the pull request."
    check:
      command: "grep -q 'resumes its background session' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head has a passing required ci-ok run, recorded with run id and head SHA in the PR body.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: interface, ref: "claude --bg --resume <session-id>" }
  outputs:
    - { kind: path, ref: ops/agents.zsh, ac: [AC1, AC2, AC4] }
    - { kind: path, ref: tests/ops-tooling.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/router-dispatch-decision.test.mjs, ac: [AC4] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC5] }
  effects:
    writes: [ops/agents.zsh, tests/ops-tooling.test.mjs, tests/router-dispatch-decision.test.mjs, docs/OPS-MENU.md, changelog.d/t-mvztp65osh7b.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a236a5-962a-7713-95f2-c3d2bbf0352a, usage: { input: 102530, cache_read: 3143808, output: 11986 }, context_pct: 48.3 }
---

## Review note (2026-11-27, checked at 086665a8)

Still present, at two launch sites, not one: the fixed launch (ops/agents.zsh line 2068) and the routed launch
(line 2176), which the text below does not name and which is the one in use while `router.mode` is automatic. Both
always run a plain `--bg`. The line references below are stale: the continue verdict is now in
ops/backlog_view.mjs (about lines 747-751), and `_wt_take` is at about line 2605.

Agent decision (2026-11-27, yolo): a continue resumes with `claude --bg --resume <sessionId>`; `respawn` and removing the old row are not used. Why: the installed client (2.1.326) documents that `--bg` with `--resume <session-id>` "continues that session in the background under the same ID", and that `rm` deletes the session's worktree, which would destroy the task's work. Alternatives: `respawn <id>` (rejected: not in the installed client's help); remove the old row and start a new one (rejected: `rm` deletes the worktree).

So wherever the text below says `respawn`, read `--bg --resume <sessionId>`, and skip its steps to record the
client's `--help` and to attach a screenshot. `_bg_sessions` (about lines 429-441) does not carry `sessionId` yet,
and tests/ops-tooling.test.mjs pins its fields: both change. The live-row refusal in `_wt_take` stays.

AC2's check used to pass with nothing done: a name pattern that matches no test exits 0. Each check now greps for
its test names first. AC4 (the routed path) and AC5 (the docs) are new. All checks fail today. Files this task
creates: changelog.d/t-mvztp65osh7b.md. EN-MWEWJOU7RHMJ edits the same `--bg` launch lines: no prerequisite either
way; whichever lands later merges `origin/main` first.

## What is wrong

Stacks of Agent View rows for one worktree (operator, 2026-11-03). BACKLOG's dispatch guard returns `continue` for
a task that is IN_PROGRESS or IN_REVIEW with no live agent in its worktree (`ops/backlog_view.mjs:670-673`).
`_task_existing` reuses that worktree (`ops/agents.zsh` ~:1852-1859, :1716) and the claude branch of `_task_pick`
then starts a NEW `command claude --bg ... <brief>` there (~:1732): a fresh conversation, not the earlier session.
`_wt_take` takes over the earlier session's lock (`--takeover`, ~:2149-2150) and only refuses when a live agent holds
the folder (~:2129-2134) or a `~/.claude/jobs` record for the task is non-terminal (~:2135-2144). So each continue
after the earlier process has gone adds another row for the same worktree, each with its own context, and the new
one starts without the old one's conversation.

Claude Code offers the primitives: `claude respawn <id>` "Restart[s] a session, running or stopped ... A session
that has a saved conversation resumes it"; `claude agents --json --all` lists completed rows with `id`, `sessionId`
and `cwd`; `--cwd <path>` filters by start directory; a finished-or-waiting session unattached about an hour has
its process stopped by the supervisor and "the next time you attach or reply, the session resumes where it left
off" (https://code.claude.com/docs/en/agent-view). Orbit's interactive resume paths already resume rather than
restart (`claude --resume <session>` in `_wt_view_action`/`_wt_resume`, ~:1501-1506, :1607-1614) but open a tab;
only the background dispatch route forgets the earlier session.

## Root-cause hypothesis

The claude branch of `_task_pick` has one launch form (`--bg` with a brief) for both `dispatch` and `continue`
(`act` at ~:1690). Fix: when `act == continue` and the worktree has an existing background row, resume that row.
The continue brief still has to reach the session; options, implementer's call, documented in the PR: (a)
`claude respawn <id>` then deliver the brief as a reply if a CLI reply verb exists in the installed version
(verify with `claude --help`; the docs name attach, logs, stop, respawn, rm); (b) `claude --bg --resume <sessionId>
<brief>` from inside the worktree if `--bg` accepts `--resume` (verify; PHBC64AAEB729E6DD6967E notes resume/fork of
ended sessions was unverified on the installed CLI); (c) `claude rm <id>` the finished row first, then `--bg`, so
the worktree keeps one row, losing the old context but not accumulating. Prefer (a) or (b); fall back to (c) only
if neither delivers the brief, and say so in the task body. Confirming evidence: after the fix, two continues on a
fixture produce one row id in the stub's log; before, two.

## How

Follow templates/kinds/bugfix.md. Reproduce with the fixture first (tests/ops-tooling.test.mjs stubs `claude` and
`_bg_sessions`, ~:274). Record the installed `claude --help` output for `respawn`, `rm`, `--bg`/`--resume` in the
PR body, since the docs page omits flag detail. Keep PHBA4F87B42ADA3DFE3ABE1: a worktree a BATCH run claims is
refused for dispatch and continue even when idle, independent of rows. Keep the `_wt_take` jobs check for live
rows. Keep BF-MVEWBSCR3A6B: a launch that never started releases the reservation at once.

Siblings as found work: typed `claude --bg` from the wrapper skips the one-agent guard (~:2186) and the main checkout
has no reservation (~:2171), so rows can pile in main from the Agent View prompt itself (the operator's screenshot
shows Agent View's "New sessions" cwd set to the last backgrounded conversation's worktree, not main); the
`launch=$ORBIT_MAIN` default for `ORBIT_WT` worktrees (~:1713-1723).

## Design map and project map

Routed domains: architecture-and-boundaries, interfaces-and-apis, process-and-delivery. Read in the seedling:

- PHBA4F87B42DA3DFE3ABE1-S1-BATCH_WORKTREE_CLAIM_DOUBLE_AGENT (incident): checking only for a live agent lets a
  second agent start in a worktree; check the claim, not just liveness. Here the claim is the existing session row.
- PH11BC6C6BFA66506EAB97-S1-IDLE_SESSION_STALE_PATH_HOLD and PH6DEC12BEBAFD0185B892-S1-ONLY_FOLDER_AND_CHILD_HOLDS_BIND_IDLE:
  what counts as a binding hold for an idle agent; the existing row is the thing to resume, not a hold to ignore.
- PHF6BD737A268CBD624FF3-S1-HANDOFF_KEPT_LIVE_HOLDER_GUARD: resume keeps handoffs and refuses a live duplicate holder.
- PHBC64AAEB729E6DD6967E-S1-RESUME_UNTESTED_ON_INSTALLED_CLI: verify resume/respawn on the installed CLI before
  relying on it; record the version (operator screenshot shows Claude Code v2.1.309).
- BAAA-03B-PERSIST_SESSION_STATE_EXTERNALLY and AAPM-S017-SESSION_SERVICE_STATE: keep context across turns through
  the session, not by restarting it.
- BVC-10-ASYNC_COORDINATION_PARADOX, CR-07B-MULTI_AGENT_IMPLICIT_ASSUMPTION_RISK: a second agent on the same task
  diverges from the first's assumptions; one task, one conversation.

## Tests that prove it

- tests/ops-tooling.test.mjs: 'continue reuses the background session' (one row after two continues; the stub log
  shows respawn/resume, no second `--bg`); 'continue refuses a live row' (working/blocked row → refusal naming
  `claude agents`); 'respawn failed' (nonzero exit → reservation released, 'not dispatched'); 'dispatch without a row
  still uses --bg'.
- Source pins on `_task_pick` for the continue branch, as tests/ops-tooling.test.mjs:159-178 pin `_bg_wt` and
  `_wt_clean` ordering.
- docs/OPS-MENU.md's dispatch section says continue resumes the existing background session.

## Related

Seedling: ~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md. Archived:
BF-MVEWBSCR3A6B, EN-MV3G8PNPWKN9 (resume from previous conversation), T-MVUD3KAWIMP3 (:194-197, :358: whether
opening a stopped row restarts it). Companions: T-MVZTP5WF8AWN (rm on clean, which gives `_bg_sessions --all`),
T-MVZTP613F46M, T-MVZTP6AGE4NH, T-MVZTP6F5SCN1.

## Reproduction and cause (2026-12-02)

On parent b6dde2aa, `node --test --test-name-pattern='continue reuses the background session|routed continue resumes the background session' tests/ops-tooling.test.mjs tests/router-dispatch-decision.test.mjs` failed both tests. The fixed-path stub received two plain `--bg -n` commands for an IN_PROGRESS task with a stopped row. The routed stub also received `--bg -n` with the selected model and no session ID.

Hypothesis before the fix: the guard selects the existing worktree, but the fixed and routed calls at ops/agents.zsh:2431 and :2540 submit only a name and brief. The row probe at :380 omits the conversation ID. The same tests should pass when both launches carry the matching sessionId and the continue brief; an additional plain background launch would refute the fix.

Agent decision (2026-12-02, yolo): scan all background rows under the launch reservation, using the first resumable ended row for the exact worktree in Agent View order. Why: existing duplicate rows can be continued without deleting work, and a later live row must still block dispatch. Alternatives: refuse whenever multiple ended rows exist (rejected: it strands the affected tasks); launch a new conversation when the row scan fails (rejected: it can recreate the duplicate).

The two launcher traces confirmed the hypothesis. Both paths now pass their verdict to the same launcher after `_wt_take`. It reads the extra sessionId field only for a continue, matches the exact worktree, checks all matching rows for a live holder and sends the current brief through `--bg --resume`. The fixed regression observed the same session ID twice and one row. The routed regression observed one launch carrying both the selected model and the existing session ID. An unreadable listing or a matching row with no usable session ID refuses the launch and releases the reservation.

Found work outside this initiative: manually running `claude --bg` in the main checkout still has no linked-worktree reservation. The legacy launch from main for an external `ORBIT_WT` folder can likewise leave a row whose cwd names main, as also recorded in T-MVZTP5WF8AWN. Neither row identifies a dispatched conversation for a particular worktree.
