---
id: EN-MWK1WQUCI4XH
title: "Morse finalisation: answer, coordinate and transfer work end to end for Claude and Codex sessions"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 8
depends_on:
  - BF-MWK1WHVLQ2HI
  - BF-MWK1WI5BV220
  - EN-MWK1WIG2P3TI
  - EN-MWK1WISW1QQ3
  - RS-MWK1WJ70SVTX
  - EN-MWK1WJIIDJXP
  - EN-MWK1WJSTM602
  - EN-MWK1WK3VX0R0
  - BF-MWK1WKDY0LW4
  - T-MWER8SVF7PY4
  - EN-MWK1WL0D7XVX
  - EN-MWK1WLPM7XWZ
  - EN-MWK1WMD4O20O
  - EN-MWK1WNFZTTPD
  - BF-MWK1WNTJ42C1
  - EN-MWK1WO8GA1P1
  - DO-MWK1WOU5S1OX
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "In Orbit's own repository Morse runs at the transfer stage: `.orbit/config.json` has `morse.stage: transfer`, and this file's '## Evidence' records one delegated question answered and applied, one host-launched task, and one real transfer, each with its journal reference. Review item for the substance."
    check:
      command: "grep -q '\"stage\": \"transfer\"' .orbit/config.json && (grep -q '^## Evidence' backlog/en-mwk1wquci4xh.md || grep -q '^## Evidence' backlog/archive/en-mwk1wquci4xh.md)"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-accurate
    text: "`orbit morse capabilities` on the operator's machine shows probed (a passed probe on the installed version) or qualified for Claude answer, wake and pause and for Codex app-server capture, answer, pause, notice and wake on the installed client versions; recorded under '## Evidence' on a line starting 'Capabilities qualified:', with the versions."
    check:
      command: "grep -q '^Capabilities qualified:' backlog/en-mwk1wquci4xh.md || grep -q '^Capabilities qualified:' backlog/archive/en-mwk1wquci4xh.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "Every member is DONE and the whole suite passes on main."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 180.244204, session: 9d1c8043-e524-45c3-b023-2eb2000e51dc, usage: { input: 889, cache_creation: 3422947, cache_read: 156972390, output: 252816 }, context_pct: 64.3 }
---

Morse landed on 2026-11-16 with four stages (docs/MORSE.md), but only `observe` works end to end. This initiative makes `answer`, `coordinate` and `transfer` work for Claude and Codex sessions, proves each capability on the installed clients, and gives the operator the surfaces to run it. The operator's decisions (2026-11-17): all four stages are switched on, transfer only after it is rehearsed; the Codex app-server path is built, so Claude and Codex sessions talk through Morse and Codex can take part in transfers; a managed Mirror path is deferred (EN-MWK1WR8E289O) and follows the Codex integration; no observation period, since no code enforces one: each switch-on is followed by a check.

## Order of work

At most two agents work on Orbit at once: one on this initiative, one on the Router programme (order in [CH-MW2S3PNR0GSW](ch-mw2s3pnr0gsw.md)). Tasks in one row below never run together with a task in another lane that writes the same hub file; the hub each stage owns is named.

| Stage | Tasks, in order | Hub files this lane owns | Operator's steps after |
|---|---|---|---|
| 1 | BF-MWK1WHVLQ2HI, BF-MWK1WI5BV220, EN-MWK1WIG2P3TI; BF-MWK1WKDY0LW4 and BF-MWK1WNTJ42C1 between them; RS-MWK1WJ70SVTX any time | ops/morse.mjs, lib/morse/** | none |
| 2 | EN-MWK1WISW1QQ3; then T-MWER8SVF7PY4, EN-MWK1WL0D7XVX | ops/agents.zsh | Run the Claude probes (`orbit morse probe claude ...`), grant, raise the stage to `answer`, then `coordinate` |
| 3 | EN-MWK1WJIIDJXP, EN-MWK1WJSTM602, EN-MWK1WK3VX0R0 | ops/dispatch_headless.mjs, chain/harnesses.mjs, docs/PROVIDERS.md, docs/CONFIG.md | Run the Codex probes; set `morse.codex: app-server` |
| 4 | EN-MWK1WLPM7XWZ, EN-MWK1WO8GA1P1, EN-MWK1WNFZTTPD, EN-MWK1WMD4O20O | ops/ops_menu.zsh, lib/status.mjs | Run `orbit morse probe transfer`; grant with --transfer; raise the stage to `transfer` |
| 5 | DO-MWK1WOU5S1OX | docs/MORSE.md | An adopter raises its stages after the release that carries these |

## Switching a stage on

- `answer`: the version is recorded, the Claude probes are recorded for the installed client, the operator has granted. Check: one delegated question is answered and shows as applied in `orbit morse status`.
- `coordinate`: the host schedules. Check: `orbit morse schedule --check` matches what the host launches, never over the grant's workers.
- `transfer`: fixture tests green, then `orbit morse probe transfer` passes every leg in that project. An adopter also waits until one real transfer has completed in a project already at the stage. Rollback: `orbit morse transfer abort`, `orbit morse grant revoke`, stage back to `coordinate`.

## Members

| Task | What it closes |
|---|---|
| [BF-MWK1WHVLQ2HI](bf-mwk1whvlq2hi.md) | No client version is recorded, so no documented capability can be supported |
| [BF-MWK1WI5BV220](bf-mwk1wi5bv220.md) | A dead host reads as running |
| [EN-MWK1WIG2P3TI](en-mwk1wig2p3ti.md) | The host neither reconciles nor schedules |
| [EN-MWK1WISW1QQ3](en-mwk1wisw1qq3.md) | Qualification is typed, not observed (Claude) |
| [RS-MWK1WJ70SVTX](rs-mwk1wj70svtx.md) | The Codex app-server protocol is unproven |
| [EN-MWK1WJIIDJXP](en-mwk1wjiidjxp.md) | Nothing launches Codex under app-server |
| [EN-MWK1WJSTM602](en-mwk1wjstm602.md) | Codex gets no messages and cannot be in a transfer |
| [EN-MWK1WK3VX0R0](en-mwk1wk3vx0r0.md) | Qualification is typed, not observed (Codex) |
| [BF-MWK1WKDY0LW4](bf-mwk1wkdy0lw4.md) | An interactive session is not told it can ask Morse |
| [T-MWER8SVF7PY4](t-mwer8svf7py4.md) | Clean-up can drop a transfer's lock; hand-over is not atomic on the zsh side |
| [EN-MWK1WL0D7XVX](en-mwk1wl0d7xvx.md) | The worktrees pane shows no transfers |
| [EN-MWK1WLPM7XWZ](en-mwk1wlpm7xwz.md) | Transfers have no rehearsal |
| [EN-MWK1WMD4O20O](en-mwk1wmd4o20o.md) | No menu surface for grant, run, stop, status |
| [EN-MWK1WNFZTTPD](en-mwk1wnfzttpd.md) | Status and update say nothing about Morse |
| [BF-MWK1WNTJ42C1](bf-mwk1wntj42c1.md) | Named test files are missing |
| [EN-MWK1WO8GA1P1](en-mwk1wo8ga1p1.md) | Coordinate may not read a custom backlog |
| [DO-MWK1WOU5S1OX](do-mwk1wou5s1ox.md) | The doc's final accuracy pass |

## Evidence

Collected on the operator's machine, 2026-11-19 and 2026-11-20, in Orbit's own repository; journal references are
seq numbers in the project's `.orbit/morse/journal.jsonl`. `.orbit/config.json` has `morse.stage: transfer` on main
since #1385.

**Stage answer: one delegated question answered and applied.** Host generation 3 at stage `answer` (seq 695,
2026-11-19T07:30:41Z), grant revision 1. Question `q-40ed9930-2895-4a33-a261-d37f469987f0`, asked with `orbit morse
ask` by `morse:claude:9d1c8043-e524-45c3-b023-2eb2000e51dc`, class scope, two options: seq 710 `question.opened`
(07:33:37Z); seq 712 `turn.started` and seq 713 `turn.finished` (the reasoning turn); seq 714 `question.proposed`; seq
715 `question.decided`, `by: morse`, "Route both helpers through ownedProcesses so the started processes are reaped
before the folder is cleared" (07:34:23Z, citing rules R3 and R4 of docs/research/test-reliability.md); seq 717
`question.receipt`, `stage: applied`, `via: cli`, "printed to the asking command" (07:34:24Z). An earlier wording
(`q-6f72f246-4de7-4cde-912c-1d5d6adaa4ae`) cited no rule text, was escalated to the operator, and was cancelled by the
asking session before it was asked again.

**Stage coordinate: one host-launched task.** Grant revision 2 (`grant-e6bbde0d-cad3-462e-8373-2577870416f5`, seq
2822, `--only BF-MWNFX5O4QDLP --workers 1`); `orbit morse schedule --check` printed "1 of 1 slot(s) free; launches
limited to BF-MWNFX5O4QDLP (the grant's --only); launch BF-MWNFX5O4QDLP". Seq 2827 `host.started`, generation 6, stage
coordinate, provider codex (2026-11-20T01:53:29Z); seq 2829 `action.intended`
`act-f83341bf-234a-41df-828d-04810468e41b`, kind launch, target BF-MWNFX5O4QDLP, key `launch:BF-MWNFX5O4QDLP:1`
(01:53:30Z); seq 2830 `action.completed`, outcome applied, receipt `via: dispatch`, evidence
`bf-mwnfx5o4qdlp-20261120T015352Z-b2eb`, and seq 2831 `launch.recorded` launched; seq 2832 `session.enrolled`
`morse:codex:bf-mwnfx5o4qdlp-20261120T015352Z-b2eb`, mode exec, codex-cli 0.170.0 (01:53:55Z). No command from the
operator or an agent launched the run. It exited 0 at 02:30:57Z (seq 2909 retires its incarnation); its PR #1401 merged
at 02:28:55Z (merge 4a90d4f8) and the task is DONE.

**Stage transfer: one real transfer.** Rehearsal first: `orbit morse probe transfer` at main 479c66c37647 passed all
five legs (claude-to-claude, claude-to-codex, codex-to-claude, abort-mid-release, live-writer-refused). Grant revision 3
(`grant-3caab6a8-ff80-42ca-b89b-38b282f59d53`, seq 2903, with `--transfer`); host generation 7 at stage transfer (seq
2906, 02:30:53Z). Predecessor `morse:claude:2d8c2b14-5ea7-432d-8ed9-71993a502d3e` (Claude interactive 2.1.311,
dispatched from BACKLOG on BF-MWN35WPNJW5U, its worktree locked to it); successor
`morse:claude:9d1c8043-e524-45c3-b023-2eb2000e51dc`. Ticket `tr-658997ac-1a16-410d-bae3-c26965d5b213`: seq 3370
`transfer.recorded` pausing, requested by the operator (06:25:20Z); seq 3373 still pausing, "2 other process(es) still
work in the worktree" (pids 41626 and 41634: a status-line script and a usage tool it runs), with the session's three
stdio MCP servers and its keep-awake helper set aside (06:25:44Z); seq 3382 assigned, released by the predecessor, writer
stop `others: 0` with four helpers set aside, snapshot HEAD 163b8259, 0 changed, 0 untracked (06:29:12Z); seq 3387
acknowledged by the successor with `orbit morse transfer ack` (06:29:22Z). The worktree's lock moved from
`orbit:session=2d8c2b14-5ea7-432d-8ed9-71993a502d3e@14370` to `orbit:session=9d1c8043-e524-45c3-b023-2eb2000e51dc`. An
earlier ticket on the same worktree, `tr-89c3fc38-7504-4c98-90b8-20f69a2b5deb` (seq 3288), was aborted by Morse's own
lock check (seq 3365): the predecessor had been resumed after the request, which re-enrolled it (seq 3292) and moved its
lock's pid from `@50975` to `@14370`. The four defects met on the way are minted as three tasks, outside this initiative:
BF-MWOLXJ02K6PY (the resumed session's stale credential and the kept-credential lookup, one fix site), BF-MWOLXM7X45WK
(the resume invalidates a pending ticket) and BF-MWOLXMWFKEW1 (a status-line command counted as a writer).

**Capabilities.** Each probe's passing line, on the installed clients: Claude interactive answer (PreToolUse allow
with `updatedInput.answers`, PostToolUse answers equal; session f13bae91), wake (idle after its first turn, a new turn
quoted probe-msg-80cfc39e) and pause (from the session's shell no other writer, four helpers set aside, two snapshots
a second apart equal; 2026-11-20, after BF-MWN4V8NY4RJP); Codex app-server capture (`item/tool/requestUserInput`
arrived), answer (answered with alpha, `serverRequest/resolved`, the turn completed "PROBE=alpha"), notice (a new turn
quoted probe-msg-6a4bee00), pause (`turn/interrupt` acknowledged, the turn completed interrupted, the child exited 0,
no cwd holder) and wake (a replacement child resumed the thread and a new turn quoted probe-msg-78a9ba97).

Capabilities qualified: `orbit morse capabilities` on 2026-11-20 reads `probed` for claude interactive answer, wake and pause on Claude Code 2.1.311, and for codex app-server capture, answer, pause, notice and wake on codex-cli 0.170.0 (a passed probe on the installed version; AC2 as amended below).

**Suite.** Every member is DONE; the last, DO-MWK1WOU5S1OX, merged in #1354 (92b39634) and is carried by version tags
from 2026.11.18-2 on; the newest, 2026.11.20-1, is 4a90d4f8. The full macOS suite passed on main at that commit
(scheduled run 44667537650, `test-macos-full` success), as did its push run (44661104840, three Ubuntu shards) and the
push run on main's head 0917fc27 (44668255236). AC3's own evidence is the closing pull request's final-head `ci-ok`.

Agent decision (2026-11-20, yolo): AC2 reads probed or qualified. Why: a probe can only record probed; qualified is a registry status no probe sets, so the criterion as written could never pass; the operator was told and did not object. Alternatives: leave AC2 open until the registry marks them qualified (rejected: nothing in Orbit does that, so the initiative would never close); edit the registry to qualified (rejected: that would claim more than one probe on one machine shows).

Agent decision (2026-11-17, yolo): build the Codex protocol spike before the launch mode. Why: the launch mode, messaging and probes all rest on an undocumented protocol, and the last probe was the costliest place to learn it differs. Alternatives: build straight to the documented guess (rejected: a wrong guess reworks three tasks); park the Codex work until Claude transfers have run (rejected: the operator chose to build it).
