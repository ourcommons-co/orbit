---
id: RS-MVHOHVEIEM87
title: "Orchestrator legibility and the three-role split: audit the program layer against the corpus and specify the status surface that replaces live/dead"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [NF-MVHOH10JWQDR]
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-introduce-rosteranddelegation-commoncloud-scoped.md", session: fe7f0f45-fcac-4796-8848-9349aaf2a579 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/orchestrator-legibility.md exists with the sections '## Corpus entries', '## Seats', '## Status surface', '## Gaps', '## Recommendation' and '## Repository claim checks'; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/orchestrator-legibility.md; test -f $f && for s in 'Corpus entries' 'Seats' 'Status surface' 'Gaps' 'Recommendation' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "'## Corpus entries' cites at least six design-map entry codes by full code (the seven in the body, plus what `orbit design-map search --hybrid --rerank` adds), each with the entry's rule and whether Orbit meets it. '## Seats' names the four point-in-time seats for coordinator oversight, delegator dispatch and worker execution (planner, program boundary session, supervisor, unit), each with the file that implements it (chain/briefs/PROGRAM.md, chain/program-runtime.mjs, chain/briefs/SUPERVISOR.md, chain/briefs/AGENT.md) and what it may read and decide, so that no agent discerns its own routing. It states, as a **proposed** interface and not a redesign, how the delegator seat reads the routing ledger and harness × model table that NF-MVHOH10JWQDR specifies (docs/research/routing-evidence.md). Every proposed surface or interface is marked proposed."
    check:
      command: "f=docs/research/orchestrator-legibility.md; test \"$(grep -oE '\\b(ADP|AALM|BAAA|BAAS|BRAS|DAI|LLMF|SAHP)-[A-Z0-9]+-[A-Z0-9_]+' $f | sort -u | wc -l)\" -ge 6 && for p in chain/briefs/PROGRAM.md chain/program-runtime.mjs chain/briefs/SUPERVISOR.md chain/briefs/AGENT.md; do test -f $p && grep -q \"$p\" $f || exit 1; done && grep -q 'NF-MVHOH10JWQDR' $f && grep -q 'routing-evidence.md' $f && grep -qi 'proposed' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "'## Status surface' starts from today's states, read from `programState` in ops/program_watch.mjs (unreadable, recorded, complete, stopped, ended, stopping, live, waiting, dead), and says for each what the proposed surface shows instead. The proposed surface gives, per program and per lane: the stage, what it waits on, the next wake, the last decision and its reason, and when (and why) it surfaced for help; for a program shown `dead` today it says which waiter or boundary is gone, the last logged event, and the cause where one is logged (BF-MVGHVB6CKJTP is a case with none). It keeps the operator out of the flow unless asked, quoting the settled docs/PROGRAM.md Decisions rows (only the program initiates; no huddle; not resident). '## Gaps' records where `orbit program status` (chain/program.mjs), the PROGRAMS pane (ops/program_watch.mjs, ops/ops_menu.zsh) and the health playbook's `health` lines (docs/PROGRAM.md section 10, chain/playbook.mjs) already meet the corpus entries and where they do not."
    check:
      command: "f=docs/research/orchestrator-legibility.md; grep -q \"state('dead'\" ops/program_watch.mjs && for p in ops/program_watch.mjs chain/program.mjs ops/ops_menu.zsh chain/playbook.mjs docs/PROGRAM.md; do test -f $p && grep -q \"$p\" $f || exit 1; done && for w in dead waiting live stopping 'next wake' 'last decision' 'surfaced' 'BF-MVGHVB6CKJTP'; do grep -qi \"$w\" $f || exit 1; done"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "'## Repository claim checks' lists each claim the note makes about the repository with its repository-relative path (optionally `:line`) and how it was checked; every path that section names exists. It names repository paths only (no home-folder paths)."
    check:
      command: "f=docs/research/orchestrator-legibility.md; s=$(awk '/^## Repository claim checks/{p=1;next} /^## /{p=0} p' $f); test -n \"$(printf '%s' \"$s\" | grep -oE '[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)+\\.(mjs|md|zsh|sh|json)')\" && printf '%s\\n' \"$s\" | grep -oE '[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)+\\.(mjs|md|zsh|sh|json)' | sort -u | while read -r p; do test -e \"$p\" || { echo \"missing $p\"; exit 1; }; done"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "As backlog-only changes in the same pull request, the build work '## Recommendation' calls for is minted as follow-on tasks (at least the status surface that replaces live/dead), each with a kind, criteria covering its kind's required tags with checks, points and a body that names docs/research/orchestrator-legibility.md; '## Recommendation' lists their ids. The research itself changes no code, test or template."
    check:
      command: "node ops/backlog_cli.mjs lint && grep -l 'orchestrator-legibility.md' backlog/*.md | grep -v 'rs-mvhohveiem87.md' | grep -q . && test -z \"$(git diff --name-only origin/main...HEAD | grep -vE '^(docs/research/|backlog/)')\""
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included. Evidence is the final PR head's required `ci-ok` run, named in the PR body with its run id, head SHA and result (AGENTS.md, Making a change, step 2)."
    check:
      command: npm test
      expected_exit: 0
---

The program layer is Orbit's orchestrator: program → headless supervisor → unit, a typed run-log protocol, and the
health playbook. The operator keeps a side session open to learn where a program is up to and why a tab shows
"dead": `programState` in ops/program_watch.mjs collapses everything that is not complete, stopped, stopping, live or
waiting into `dead`, which says nothing will move the program but not why or what it was doing. This research audits
the layer against the design map's orchestration entries, names the point-in-time seats that do coordinator
oversight, delegator dispatch and worker execution, and specifies (as **proposed**) the operator-facing status surface
that replaces live/dead. It writes docs/research/orchestrator-legibility.md and mints the follow-on build tasks; it
changes research docs and backlog files only.

Corpus entries to start from: LLMF-05A-ORCHESTRATOR_OWNS_WORKFLOW_CONTROL, BAAS-S006-CWD_ROLE_SEPARATION,
LLMF-05B-SUPERVISOR_CANNOT_CLEAR_FLAGS, ADP-07-DEFINE_PROTOCOL_AND_SHARED_ONTOLOGY, SAHP-11-ORCHESTRATOR_PER_WORKFLOW,
BAAA-03B-ASYNC_STATUS_TRANSPARENCY, DAI-06B-SHARED_CONTROL_INTERFACE_PATTERNS (all present in the design map,
checked 2026-10-21), plus what `orbit design-map search --hybrid --rerank` adds (DAI-02-AUTO_ROUTING_NEEDS_VISIBILITY
and BRAS-S029 are named in the idea note for the routing-reason half).

Where to read: chain/briefs/PROGRAM.md (the program's may/may-not lists), chain/program-runtime.mjs (the boundary
session), chain/briefs/SUPERVISOR.md, chain/briefs/AGENT.md, chain/program.mjs (`orbit program status`/`next`),
ops/program_watch.mjs and tests/ops-program-watch.test.mjs (the PROGRAMS pane and its states), docs/PROGRAM.md
sections 8.2 (parked and held programs, the waiter) and 10 (health playbook) with chain/playbook.mjs, and the
Decisions table at the end of docs/PROGRAM.md. The idea note's "Roster and delegation" and "Who should read a routing
table" sections carry a subagent sweep with line cites to start from; re-check each before citing it.

Decision lines (copied from the idea note):

- Operator decision (2026-10-21): no resident Chief-of-Staff agent. The coordinating roles are point-in-time (BAAS-S006's coordinator oversight, delegator dispatch, worker execution), and individual agents never discern their own routing.
- Operator decision (2026-10-21): the orchestrator need not be interacted with unless it surfaces for help; what it needs is legibility, since a live/dead status is not enough; align with LLMF-05A, BAAA-03B, DAI-06B and whatever else in the corpus is relevant.
- Operator decision (2026-10-21): the three threads are minted as three separate research (RS) tasks rather than solved in this session.

Decisions at minting:

- Operator decision (2026-10-21): the research mints its follow-on build tasks (at least the status surface) in the same pull request, rather than only naming them.
- Operator decision (2026-10-21): 3 points, and the task depends on NF-MVHOH10JWQDR (routing evidence), since the Seats section states how the delegator seat consumes that task's routing ledger and harness × model table.
- Agent decision (2026-10-21): the Status surface section walks each state `programState` returns today and gives a `dead` program its cause where one is logged, so the spec is pinned to the code it replaces. Alternatives: specify the new surface from the corpus alone (rejected: nothing ties it to the states the operator sees today, so a state could be dropped unnoticed); leave `dead` diagnosis to BF-MVGHVB6CKJTP (rejected: that bug covers one cause, and the operator's question is why any program shows `dead`).

Related: NF-MVHOH10JWQDR (routing evidence, Draft 2, lands first); RS-MVHOIHN9S1WO (model intake, Draft 3);
BF-MVGHVB6CKJTP (a waiter whose wake throws leaves no waiter and no logged reason, one source of `dead`);
T-MV96CYLRJKBE and BF-MV5WC82KXAMK (open PROGRAMS pane rows); EN-MVHE44OFXYJS and NF-MV5XYNR84HIN (supervisor
handover, durable program chaining); NF-MV8S57RUSFLF and DO-MVFY8EB7VJZI (dispatch stays the operator's); archived
EN-MV91Y77KWK0A (the PROGRAMS states list), EN-MV91WATQ5OAR (logged holds in status), EN-MV3G8QNSBZ72 (what status
says a program is for); docs/research/bounded-model-routing.md and docs/research/program-brainstorm.md (adjacent
settled decisions).

Decisions in execution:

- Agent decision (2026-10-21, yolo): the three follow-on mints carry `origin: { by: operator }` with their provenance (this task and the note) in the body. Why: lint's agent origin requires a run id and unit, which a dispatched task session has none of; the routing-evidence note's mints took the same form. Alternatives: invent a run and unit (rejected: false provenance); extend lint with a research origin (rejected: a code change in a docs-only task).
- Agent decision (2026-10-21, yolo): three mints, the status fields as a feature (EN-MVHR832WI81B), the view as an ops-view depending on it and on T-MV96CYLRJKBE (EN-MVHR837F612R), the seats as a docs task (DO-MVHR83BVCWY8). Why: the PROGRAMS view is pure over the status query today, so the facts land in the model first and the view stays a renderer; the open one-point row-count task lands first rather than being absorbed. Alternatives: one combined task (rejected: mixes model and view across two test files); folding T-MV96CYLRJKBE into the view (rejected: closes another task's criterion from this one).
- Agent decision (2026-10-21, yolo): the proposed state words are `working`, `parked`, `held` and `stalled`, keeping the terminal states. Why: each maps onto who owns the next move (a run or session, code at a wake, the operator, nobody), which is DAI-06B's working-versus-waiting-on-input rule, and onto `programState`'s existing precedence. Alternatives: keep live/waiting/dead and add a why line (rejected: `waiting` still mixes code's holds with the operator's and `live` still names an idle waiter); more words (rejected: the status carries nothing that tells them apart).
