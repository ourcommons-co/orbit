---
id: BF-MWN35Z30QPNW
title: A headless dispatch from an agent's own shell is refused before any worktree is cut, and says why
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MW33DDAQJSC8
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit dispatch <id> --headless --provider <p>` run from a shell that an agent session started (an agent process, as ops/agent_holds.mjs `agentTool` tells one, among the shell's ancestors) is refused before anything is prepared: exit 1, one line on stderr, `<id> not dispatched: an agent session cannot launch a headless dispatch: hand the operator the list (orbit backlog ready)`, the main checkout not pulled, no worktree or branch cut, no `npm ci`, no reservation and no run folder. The same command from a shell with no agent above it (the operator's terminal, a cron line, `orbit drain`, the Morse host) dispatches as today. The case 'an agent session's own shell cannot dispatch headless, and nothing is cut' in tests/dispatch-headless.test.mjs drives `_task_headless` with a fake process table (`OPS_PROCS`) in which the launching shell descends from a `claude` process, and fails on the code before the fix, where the worktree is cut before the refusal."
    check:
      command: "grep -q 'own shell cannot dispatch headless, and nothing is cut' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "The Router no longer names a launcher as its own competitor. When the only live work `readHolds` (ops/router.mjs) finds on the task's worktree is held by an agent that is an ancestor of the requesting process, the handout refuses with its own reason, code `agent-launcher`, detail `an agent session cannot launch this: <holder> is the session asking, not competing work; hand the operator the list`, and not with `competing-work: <id> is held by claude:<pid>`. Another session's hold is still `competing-work`, and a hold that matches `request.caller.session` is still no reason at all. The case 'a launcher that holds the worktree itself is named as the launcher, not as competing work' in tests/router-request.test.mjs, beside 'a live agent on the task's worktree is competing work unless it is the caller' (line 177), builds the process table with the requesting process under the holding agent."
    check:
      command: "grep -q 'is named as the launcher, not as competing work' tests/router-request.test.mjs && node --test tests/router-request.test.mjs tests/router-eligibility.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    text: "docs/OPS-MENU.md, 'Headless dispatch: orbit dispatch --headless', no longer lists 'a supervising session's Bash' among the shells that may run it: it says the command is the operator's and their unattended launchers' (a script or cron line of theirs, `orbit drain`, the Morse host), that an agent session's shell is refused, and what that session does instead (a ranked list, AGENTS.md). docs/ROUTER.md's handout row lists `agent-launcher` with the other reason codes. A changelog fragment, changelog.d/bf-mwn35z30qpnw.md, says what the next `orbit update` changes: a headless dispatch from an agent session's shell is refused, in every routing mode, and the operator runs it from their own terminal, script or `orbit drain` instead."
    check:
      command: "grep -q 'agent-launcher' docs/ROUTER.md && grep -q 'an agent session' docs/OPS-MENU.md && ! grep -q \"a supervising session's\" docs/OPS-MENU.md && test -f changelog.d/bf-mwn35z30qpnw.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: ops/router.mjs }
    - { kind: path, ref: lib/router/eligibility.mjs }
    - { kind: path, ref: lib/router/dispatch.mjs }
    - { kind: path, ref: ops/agent_holds.mjs }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
    - { kind: doc, ref: docs/ROUTER.md }
    - { kind: doc, ref: AGENTS.md }
  outputs:
    - { kind: interface, ref: "orbit dispatch --headless from an agent session's shell: refused before the pull, the cut and the install", ac: [AC1] }
    - { kind: interface, ref: "the Router handout's agent-launcher reason for a hold that is the requesting process's own ancestor", ac: [AC2], contract: "docs/ROUTER.md" }
    - { kind: doc, ref: "docs/OPS-MENU.md, 'Headless dispatch'; docs/ROUTER.md, the handout row; changelog.d/bf-mwn35z30qpnw.md", ac: [AC3] }
  effects:
    writes: ["ops/agents.zsh", "ops/agent_holds.mjs", "ops/router.mjs", "lib/router/eligibility.mjs", "docs/OPS-MENU.md", "docs/ROUTER.md", "changelog.d/bf-mwn35z30qpnw.md", "tests/dispatch-headless.test.mjs", "tests/router-request.test.mjs", "tests/router-eligibility.test.mjs", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1fd8c-68b1-7ad2-926e-141068521317, usage: { input: 132766, cache_read: 6010496, output: 18244 }, context_pct: 55 }
---

`orbit dispatch --headless` run from an agent session's shell cuts the worktree, installs, and is then refused by the Router as competing work held by the launching session itself, leaving the worktree behind.

## What was seen

On 2026-11-19 about 05:10Z, from a Claude Code session's Bash tool (the session's process was `claude:50711`), installed version 2026.11.19-1, `router.mode: automatic`:

```
orbit dispatch T-MWLSMRIA5VR4 --headless --provider codex
```

It fast-forwarded the main checkout, cut `.claude/worktrees/feat-t-mwlsmria5vr4-morse-a-headless-mirror-run-s-brief-says`, ran `npm ci` there, then printed:

```
dispatch: router: automatic-refused: the decision is refused; nothing launches automatically
dispatch: router: competing-work: T-MWLSMRIA5VR4 is held by claude:50711
dispatch: route refused: automatic-refused, competing-work
not dispatched: T-MWLSMRIA5VR4 (the headless launch failed; <worktree> released, so you can retry at once)
```

No other agent was on the task: `orbit dispatch status` showed no live run and the task was ready.

## What is wrong

- **The order.** `_task_headless` (ops/agents.zsh:2112-2160) pulls the main checkout (:2119), runs the double-dispatch guard (`_backlog_guard`, :2121), cuts the worktree (`_bg_wt`), runs `npm ci` in it, reserves it (`_wt_take`), and only then starts `ops/dispatch_headless.mjs launch` (:2154). The Router is asked inside that last step: `launchActivated` calls `buildDecision` with the worktree as `dir` (ops/dispatch_headless.mjs:297), which runs `orbit router request` and `orbit plan route` with the worktree as their folder (lib/router/dispatch.mjs:66-75). docs/OPS-MENU.md says as much: "Dispatch rechecks the task, permissions, grants and budgets after preparing its worktree".
- **The hold.** The Router's handout reads live work with the hold scan: `readHolds` (ops/router.mjs:126-145) calls `collect` (ops/agent_holds.mjs:515) and keeps every hold on a worktree that carries the task's token. The scan's rule is that an agent holds a worktree when "a process it started runs there" (ops/agent_holds.mjs:7), which it applies to every descendant of an agent process by its folder (`how: 'child'`). The `orbit router request` process is such a descendant when an agent's shell ran the dispatch, and its folder is the new worktree. So the launching session is found holding the worktree its own dispatch just cut.
- **The exemption does not fit.** `handoutReasons` leaves out a hold whose holder equals `request.caller.session` (lib/router/eligibility.mjs:62). The caller's session is `--session`, else the Claude session id `operatorSession` reads from an ancestor's session record, else `CODEX_THREAD_ID` (ops/router.mjs:194; plugin/lib/worktree-owner.mjs:198-215). The holder is `a.session || h.key` (ops/router.mjs:138): the agent's session id when its record gave one, else its key, `claude:<pid>`. The refusal above named `claude:50711`, a key, so the scan had no session id for that process, and a key never equals a session id. Whether the two would have matched with a record present is not something this task relies on.
- **What is left behind.** The failure path releases the reservation and keeps the worktree (`_wt_untake`, ops/agents.zsh:2155; `_task_uncut`, :2234, which removes an untouched cut, is not called there), with an `npm ci` already paid for.
- **The message.** It names the caller as a competitor (`held by claude:50711`), which reads as another agent on the task.
- **The docs disagree.** docs/OPS-MENU.md:1482-1484 says the command runs "from any shell and with no terminal to watch: a script, a supervising session's Bash, a cron line". AGENTS.md ("Rules for agents": "Dispatch is the operator's ... a session that manages other agents hands the operator a ranked dispatch list instead"), plugin/lib/operations.mjs:24 and docs/AGENT-REFERENCE.md:62 ("Hand back a ranked list: dispatch stays the operator's") say an agent does not dispatch.

## Root-cause hypothesis

The dispatch asks the Router whether the task is free only after it has made the launching process tree a holder of the task's worktree, and nothing before that asks whether the launcher is an agent at all. Confirming evidence: on the code before the fix, `_task_headless` run in the dispatch fixture with an `OPS_PROCS` table that puts the launching shell under a `claude` process cuts the worktree and fails at the launch with `competing-work` naming that process. Refuting evidence would be a refusal before the cut, or a hold attributed to some other process.

Confirmed on parent `83f0f792` with `node --test --test-name-pattern='own shell cannot|named launcher can|is named as the launcher|handout distinguishes' tests/dispatch-headless.test.mjs tests/router-request.test.mjs tests/router-eligibility.test.mjs`. In automatic mode the fixture printed `pulled 1 commit(s)`, prepared the task branch, then refused with `competing-work: T-HEADLESS0001 is held by claude:85018` and released the reservation. Fixed routing pulled and started Codex. The standalone Router request classified its own ancestor as `competing-work` too. The pull in `_task_headless` preceded any caller check, and `readHolds` discarded the holder's process relationship when building the handout.

## How

Follow templates/kinds/bugfix.md: write the AC1 and AC2 cases first and run them on the parent commit.

1. **Refuse first.** At the top of `_task_headless`, after the argument checks and before `_main_sync`, ask whether an agent process is above this shell (one helper, for example a mode of ops/agent_holds.mjs that walks the caller's ancestors through the same process source `collect` reads, so `OPS_PROCS` drives it in tests). If one is, print the AC1 line and return 1, whatever `router.mode` is. A launcher that names itself (`ORBIT_ADMISSION_BY`: `orbit drain`, ops/drain.mjs:1177; the Morse host, lib/morse/schedule.mjs:84; BACKLOG's multi-dispatch, ops/backlog.zsh:203) acts under the operator's recorded grant or their own key press and skips this check, so those launches behave as today; step 2 still gives any of them the plain reason if the Router finds its own ancestor holding the worktree.
2. **Name it in the Router too.** In `readHolds`, mark a hold whose agent is an ancestor of the requesting process (for example `launcher: true`); in `handoutReasons`, give such a hold the `agent-launcher` reason instead of `competing-work`. This covers every path that reaches the Router without going through `_task_headless`'s new check.
3. **Docs** (AC3).
4. Search for siblings: the interactive dispatch (`task`, the BACKLOG `d` key, ops/agents.zsh:1838-1916) cuts before its launch too; say under Found work whether an agent's shell can reach it, without changing it here.

Agent decision (2026-11-19, yolo): keep the rule that dispatch is the operator's, and make the command refuse an agent's shell early and plainly. Why: AGENTS.md, the operations list and docs/AGENT-REFERENCE.md all say it, and the refusal already happens today, late and with a misleading reason. Alternatives: exempt the launching agent's own hold so a supervising session can dispatch (rejected: it reverses a standing operator rule; the operator can choose that later, and this change does not stand in its way); leave it (rejected: the refusal names the caller as a competitor and leaves a cut, installed worktree behind).

Agent decision (2026-11-19, yolo): the early check looks for an agent process above the shell, not for an environment variable. Why: the hold scan that refuses today already tells agents by their process (ops/agent_holds.mjs `agentTool`), so the early answer and the late one cannot disagree, and a shell that unset a variable is still under its agent. Alternatives: test `CLAUDECODE` or `CODEX_THREAD_ID` (rejected: one variable per harness, none for Mirror, and each is the caller's to unset); reuse `operatorSession` (rejected: it knows Claude only, and returns nothing for an agent with no session record, the case seen).

Agent decision (2026-11-19, yolo): the early refusal applies in every routing mode and only to a dispatch no launcher named; `orbit drain`, the Morse host and BACKLOG's own dispatch are left as they are. Why: the rule is about who dispatches, not about routing, and under `router.mode: fixed` nothing refuses an agent's shell today, so the rule held in one mode only; the named launchers run under the operator's grant or key press. This is adopter-visible (a project on fixed routing whose supervising session dispatched from its shell is now refused), so it carries a changelog fragment. Alternatives: refuse only where the Router's handout would (rejected: the rule would depend on a routing setting, and the docs could not state it plainly); refuse the named launchers too when an agent is above them (rejected: whether a drain an agent started under the drain grant is the operator's dispatch is the operator's call, not settled by any rule today; list it under Found work).

## Resolution and found work

The headless entry point now checks the caller's process ancestry before its first preparation step. The Router uses the process snapshot from its hold scan to identify the same relationship on every binding task hold. It still exempts the caller's matching session and reports other holders individually.

Agent decision (2026-11-21, yolo): refuse direct headless dispatch if the process table cannot be read. Why: the caller's eligibility is unknown before preparation, and Orbit already refuses an unreadable hold scan. Alternatives: continue dispatch (rejected: preparation would proceed without checking the caller); label the caller an agent (rejected: a failed read cannot establish its identity).

The interactive sibling is reachable from an agent shell with a controlling terminal and an interactive picker selection. `task` enters `_task_select`, which syncs main, and BACKLOG's detail-view `d` supplies the selected task to `_task_pick`. Its interactive provider paths can then cut a worktree. An unattended shell without a picker selection cannot dispatch a task through that public entry point. The single-task “Let Orbit decide” choice also goes through `_task_headless` after the pick. Named launchers keep their existing admission checks. Whether an agent-started drain should count as the operator's dispatch is outside this initiative.

## Tests that prove it

- tests/dispatch-headless.test.mjs (its fixture already sets `OPS_PROCS`, line 102): with the launching shell under a `claude` process in the table, `orbit dispatch <id> --headless --provider codex` exits 1 with the AC1 line; `git worktree list` in the fixture has only the main checkout, no branch carries the task's token, the fake `npm` was not run, and the dispatch folder has no run. With no agent above the shell, the existing 'codex: starts codex exec --json in the task worktree' case (line 291) still dispatches.
- tests/router-request.test.mjs: as the case at line 177 builds a worktree and a process table, with the requesting process's ancestor as the `claude` process whose folder (or whose child's folder) is the worktree: `f.decide().reasons` has `agent-launcher` and not `competing-work`; with a second, unrelated `claude` in the worktree it has `competing-work` for that one.
- tests/router-eligibility.test.mjs: `handoutReasons` over hand-built holds, one marked as the launcher's, one not.

## Checks

AC1 to AC3 fail today: neither test file has the named cases, docs/ROUTER.md does not contain `agent-launcher`, docs/OPS-MENU.md still contains `a supervising session's`, and no changelog fragment exists.

## Out of scope

- Letting a supervising session dispatch (the first decision above).
- AGENTS.md's own wording. Its line says `task` and BACKLOG's dispatch key have "no scripted path"; `orbit dispatch --headless` is one. That file is the operator's rules, so this task changes docs/OPS-MENU.md to agree with the rule and leaves the sentence for the operator.
- Removing a worktree that a launch refused for another reason left behind.

## Related

T-MWLSMRIA5VR4 is the task whose dispatch showed this. BF-MW2VZTLJ070M and BF-MWLPZ9H1HE7F are other open tasks on which session owns a worktree; neither covers a launcher refused as its own competitor. Not a member of EN-MWN36015LQNW. Independent: no `depends_on`.

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on BF-MW33DDAQJSC8 for ordering only (both write ops/router.mjs and tests/router-request.test.mjs). It needs none of that task's behaviour.
