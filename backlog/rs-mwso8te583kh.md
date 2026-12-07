---
id: RS-MWSO8TE583KH
title: Record the operator's decision on who may dispatch (the picker in an agent shell, an agent-started drain) and mint the follow-ups
type: RS
status: WONTFIX
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "The operator's decision on the first question (the interactive picker) is recorded in docs/OPS-MENU.md beside the headless refusal, under a heading or bold lead 'Who may dispatch', as a line 'Operator decision (<date>): ...' saying whether an agent's shell may dispatch through the `task` picker and BACKLOG's dispatch key. What the code does today is stated as it is. Review item: the check proves the passage exists; that it says what the operator decided is reviewed in the pull request."
    check:
      command: "s=$(awk '/Who may dispatch/{on=1} on' docs/OPS-MENU.md | head -40); printf '%s\\n' \"$s\" | grep -q 'Operator decision (2026-11-26)' && printf '%s\\n' \"$s\" | grep -qi 'picker'"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "The decision on the second question is recorded in docs/DRAIN.md's 'The grant' section as a line about an agent-started drain, saying whether it counts as the operator's dispatch, and AGENTS.md's 'Dispatch is the operator's' rule and the session-start text (plugin/lib/operations.mjs) do not contradict it. Review item, as above."
    check:
      command: "s=$(awk '/^## The grant/{f=1;next} /^## /{f=0} f' docs/DRAIN.md); printf '%s\\n' \"$s\" | grep -qi 'agent-started' && printf '%s\\n' \"$s\" | grep -q 'Operator decision (2026-11-26)'"
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: "If either decision changes what the code refuses, a follow-up task for that change is minted and named in this file's '## Follow-up' section; if neither does, that section says none is needed. Review item, as above."
    check:
      command: "ids=$(awk '/^## Follow-up/{on=1;next} /^## /{on=0} on' backlog/rs-mwso8te583kh.md | grep -oE '[A-Z]{1,2}-[A-Z0-9]{12}' | sort -u); test -n \"$ids\" && for i in $ids; do l=$(echo $i | tr 'A-Z' 'a-z'); test -f backlog/$l.md || test -f backlog/archive/$l.md || exit 1; done"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: AGENTS.md }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: doc, ref: docs/AGENT-REFERENCE.md }
  outputs:
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC1] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC2] }
    - { kind: path, ref: backlog/rs-mwso8te583kh.md, ac: [AC3] }
  effects:
    writes: [docs/OPS-MENU.md, docs/DRAIN.md, backlog/rs-mwso8te583kh.md, "backlog/*.md"]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1583)

**The decision is made; recording it is what is left.** The operator answered both questions on 2026-11-26 (the
decision line below: the picker is refused in an agent's shell, and an agent-started drain is the operator's
dispatch when the operator asked for it, with the drain's record saying who started it) and handed the task to an
agent to write it up and mint the follow-ups. Nothing else records it yet: the Ops menu and drain documents do
not carry it. The title now says what is left.

Agent decision (2026-11-27, yolo): the task's route to the operator is cleared. Why: the route asked the two questions the operator answered on 2026-11-26, in the same commit that made an agent the owner; left in place it makes Morse refuse a task that has nothing left for the operator. Alternatives: leave the route (rejected: the task could then never be launched unattended, against the hand-over); ask the operator to clear it (rejected: they have already answered and handed it over).

The facts the write-up rests on still hold: the interactive picker has no check for an agent ancestor, the
headless path has one, and the headless refusal is documented in docs/OPS-MENU.md.

The three checks were loose. AC1's two greps were independent, so any decision line anywhere in the Ops menu
document satisfied it; it now requires the 2026-11-26 decision and the word "picker" within forty lines of "Who
may dispatch". AC2 now requires the decision line in the drain document's grant section, beside "agent-started".
AC3 passed on a bare heading; since both answers change what the code does (the picker gains the check, and the
drain's record gains who started it), it now requires at least one task id in the follow-up section that resolves
to a task file. All three fail today.

"Dispatch is the operator's" (AGENTS.md). BF-MWN35Z30QPNW (#1418) made the headless path hold that rule and left two
questions it could not answer, because they are about what the rule means and not about a defect. Both were left as
found work; this task is for the operator to answer them. An agent can then write the record and mint what follows.

## Facts

Read on origin/main 520756af; the picker was read and not exercised.

- `_task_headless` (ops/agents.zsh) refuses a headless dispatch when `node ops/agent_holds.mjs --agent-ancestor` finds an
  agent session above the caller, *unless* ORBIT_ADMISSION_BY is set, which the drain, Morse and BACKLOG's marked
  dispatch set. The process table being unreadable refuses too.
- The interactive path is not covered. `task` and BACKLOG's `d` go through `_task_pick`, which has no such check for
  `claude`, `codex`, `codex-tab` or `mirror-tab`. It needs a terminal and a selection made in a picker, so an agent's
  plain shell tool cannot reach it, and an agent shell with a controlling terminal can. The picker's "Let Orbit decide"
  and DeepSeek choices do go through the headless check.
- `orbit drain` has no check of who starts it. It needs the operator's grant file (docs/DRAIN.md, "The grant"), and its
  launches carry `ORBIT_ADMISSION_BY=drain`. The session-start text tells agents to run `orbit drain` "only when the
  operator asks for that drain" (plugin/lib/operations.mjs), and docs/AGENT-REFERENCE.md says the same.
- No misuse of either was observed. Both were found by reading.

## Question 1: may an agent's shell dispatch through the picker?

- **A (recommended): refuse it.** `_task_pick` runs the same `--agent-ancestor` check before it syncs or cuts anything,
  with the same hand-the-operator-a-list message. It keeps one rule on every path. Cost: an operator who opens Ops in a
  terminal that an agent session started is refused there too and has to use their own tab.
- B: leave it, and say in the docs that the picker is the operator's by convention. Nothing to build; the rule then holds
  by words on one path and by code on the other.
- C: refuse it only in a dispatched run or an enrolled Morse session. Narrower, and misses a plain agent session.

## Question 2: is an agent-started drain the operator's dispatch?

- **A (recommended): yes, when the operator asked for that drain.** The recorded grant is the authority and the agent is
  the hand that types it, as the session-start text already says. Write that down, and have the drain record who started
  it (drain.json), so a drain nobody asked for can be seen. Cost: it stays a rule an agent keeps, not one the code holds.
- B: no. `orbit drain` refuses to start under an agent ancestor and the operator starts every drain from a terminal.
  Cost: a session asked to run a drain can only hand over the command.
- C: yes, always, under the grant alone. Simplest, and it makes the grant a standing permission for any agent.

## How to close

Answer in this file or to a session, as 'Operator decision (<date>): ...' lines. Whoever records it writes the two
passages (AC1, AC2) and, where the answer is 1A, 1C, 2A's record or 2B, mints the follow-up (AC3). This task changes no
code.

Operator decision (2026-11-26): question 1 is A, refuse it: `_task_pick` runs the same `--agent-ancestor` check as the headless path before it syncs or cuts anything, with the same hand-the-operator-a-list message. Question 2 is A: an agent-started drain is the operator's dispatch when the operator asked for that drain, and drain.json records who started it. Handed to an agent to write AC1 and AC2 and mint the follow-ups (AC3).

Operator decision (2026-12-07): close WONTFIX — superseded by `pm.allowDispatch`, `pm.allowDrain`, and `started_by` orchestration authority.
