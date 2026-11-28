---
id: EN-MWYXU5YGEKC2
title: "Project memory: prove a lesson helps before building delivery, and approve lesson bodies, not only rows"
type: EN
status: TODO
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - BF-MWYRH5HFAJ9K
  - EN-MW1D2UMZQP9U
  - RS-MWYXU64RVM49
  - EN-MWYXU6GZ8B8U
  - RS-MWYZRGNATMHE
  - T-MWYZRP3KGANC
  - RS-MWYZRPHTI99R
  - RS-MWYZRQ13MSTU
  - RS-MWYZRQLIA10N
  - T-MWYZRR9EFVVF
  - RS-MWYZRY4B7E51
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Every member is DONE (`orbit backlog delivery-map EN-MWYXU5YGEKC2 --json` lists no open member, members RS-MWYXU64RVM49 adds included), each landed through its own pull request whose final head passed the required `ci-ok` check, and this file's '## Outcome' section names each member's merged pull request and its ci-ok run, and says which branch RS-MWYXU64RVM49's verdict took. Review item: the check proves the statuses and that the section exists; that each named run was green, and that the outcome matches the verdict, is reviewed in the pull request that adds the section."
    check:
      command: "node ops/backlog_cli.mjs delivery-map EN-MWYXU5YGEKC2 --json | node -e \"const j=JSON.parse(require('fs').readFileSync(0,'utf8')).data; process.exit(j.members.length>=4&&j.members.every(m=>m.status==='DONE')?0:1)\" && grep -q '^## Outcome' backlog/en-mwyxu5ygekc2.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-accurate
    text: "The drain's view ends complete: `orbit drain EN-MWYXU5YGEKC2 --check --json` names no missing member and reports every task in its scope `landed`."
    check:
      command: "bin/orbit drain EN-MWYXU5YGEKC2 --check --json | node -e \"const j=JSON.parse(require('fs').readFileSync(0,'utf8'));process.exit(j.scope.missing.length===0&&j.tasks.length>0&&j.tasks.every(t=>t.state==='landed')?0:1)\""
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
    - { kind: doc, ref: docs/research/shared-memory.md }
  outputs:
    - { kind: doc, ref: backlog/en-mwyxu5ygekc2.md, ac: [AC1, AC2] }
  effects:
    writes: [backlog/en-mwyxu5ygekc2.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: small
---

The next phases of the project-memory research (docs/research/project-memory-delivery.md, research tasks
RS-MWYQGMYGSYXB, RS-MWYTVLX72OV3 and RS-MWYV87MXLJXH, all DONE). That note showed a session **reads** an approved copy
of the project's lessons through every carrier tried. It did not show that reading a lesson **helps** a real task,
and it said nothing past a first slice should be built until that is measured. This initiative orders what follows:
outcome evidence first, delivery only if it pays, and one fix to the memory loop that is worth having either way.

## Members and order

| Task | What | Waits on |
|---|---|---|
| BF-MWYRH5HFAJ9K | Refuse a capture into a missing memory folder instead of creating a stranded store (the note's slice 0) | nothing |
| EN-MW1D2UMZQP9U | A lesson's body names the task, pull request or run it came from; `inbox-add` warns when it names none | BF-MWYRH5HFAJ9K (same file) |
| RS-MWYXU64RVM49 | Find real task–lesson pairs in Orbit's own history and decide whether the outcome trial can run | nothing |
| EN-MWYXU6GZ8B8U | Stage an edit to an indexed lesson until the operator's swap installs it (the note's slice 2) | EN-MW1D2UMZQP9U |

The BF, RS-MWYXU64RVM49 and the EN-MW1D2UMZQP9U → EN-MWYXU6GZ8B8U chain share no files, so the first two can run
at once. RS-MWYXU64RVM49 reads the memory folder and the main checkout's run folders, outside its worktree: dispatch
it on Claude Code, whose worker reads them by absolute path; a sandboxed Codex worker may not reach them.

**What RS-MWYXU64RVM49's verdict decides.** If it finds at least two eligible task families, it mints, as found work
added to this file's `depends_on`: gate A's three tasks (register, the operator's launch, fill and decide), and the
selection and schema lines (measure the schema, prepare the selection study, the operator's marking of the gold
sample, the offline run). If it finds fewer, it records the stop: none of those are minted, and the delivery slices
(the note's slices 1, 3, 4 and 5) are not built. EN-MWYXU6GZ8B8U stands in both cases. Every spend in the later
tasks sits behind an operator task: gate A's launch and the gold-sample marking.

## Decisions

Operator decision (2026-11-27, by approving the plan for these phases): open decision 0 of the delivery note is
answered no. No delivery adapter lands before outcome evidence. Gate A is a replay of landed tasks from their parent
commits in disposable clones, driven by a script that can import docs/research/project-memory-delivery/candidate.mjs,
so it needs no shipped slice 1. Slice 1 is minted only when gate A passes.

Operator decision (2026-11-27, same approval): open decision 1 is answered yes. A pending edit stops replacing an
indexed lesson's body, built now as EN-MWYXU6GZ8B8U, with the machine-readable list of the rows a proposal placed
(the first half of open decision 4). The approval ref of decision 4 is not built.

Operator decision (2026-11-27, same approval): open decision 5 is answered yes, for when the selection line runs:
task text from Orbit's own backlog may go to a hosted judge for this study only, through the Jev door Orbit's
design-map rerank already uses (ops/design_map_jev.mjs), and the operator marks the gold sample of about 30 tasks
once.

Agent decision (2026-11-27, yolo): the selection line (prepare, mark, run) and the schema measurement are minted by RS-MWYXU64RVM49 on an eligible verdict, not now as the approved plan listed them. Why: both Socrates critiques of the plan found that the selection rule adopts a selector only after an online arm inside gate A, so a stop verdict would leave the operator's labelling and the line's spend with nothing to decide, and the schema fields feed only that line's scoped tier and open decision 7. Alternatives: mint them now as the plan listed (rejected: spends the operator's marking on a line a stop verdict ends); mint them now and block them on RS-MWYXU64RVM49 (rejected: their content, the sample and the families, depends on what that task finds).

Agent decision (2026-11-27, yolo): RS-MWYXU64RVM49's verdict is cross-checked by one Socrates turn each from Claude Code and Codex before it is final, rather than confirmed by the operator before anything is minted. Why: the task judges its own evidence, and a second reader catches a family claimed on thin evidence; the spend it unlocks already waits on the operator's launch task. Alternatives: the operator confirms the verdict before any later task is minted (rejected: an operator step in front of tasks that spend nothing); no cross-check (rejected: self-judged eligibility leans toward eligible).

The delivery note's other open decisions (2, 3, 6, 7, 8, 9) need no answer yet and stay as the note recommends.

## Tests that prove it

Each member names its own. This file's criteria check the members' statuses, the drain's view and the suite.
