---
id: T-MWKHH02TUUCN
title: Bring the REFRESH proposer into Orbit and rework its confidence, proposals and picker context
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Built-in REFRESH has an optional, advisory proposal step that writes nothing itself. It never offers a summary or a criterion for a row in the closable pile or picked to close in the same run, and it never offers a dependency edge from a child to a parent whose own criteria close after that child. Each dropped proposal is listed with its reason. The tests 'no proposal for a row that is closing' and 'no edge from a child to the parent that closes after it' in tests/refresh-propose.test.mjs cover both over fixture ledgers."
    check:
      command: "grep -q 'no proposal for a row that is closing' tests/refresh-propose.test.mjs && grep -q 'no edge from a child to the parent that closes after it' tests/refresh-propose.test.mjs && node --test tests/refresh-propose.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A proposal's confidence comes from evidence that can be checked (the quote supports the proposal, the target is open, a drafted check fails before the work and can pass after it), never from the model's own probability. Where nothing can be checked it reads `unverified`. The test 'confidence separates good proposals from bad' in tests/refresh-propose.test.mjs shows the score ranks a fixture set of sound proposals above a set of known-wrong ones."
    check:
      command: "grep -q 'confidence separates good proposals from bad' tests/refresh-propose.test.mjs && node --test tests/refresh-propose.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Each picker item says in plain words what the row is about, what the change does and what accepting or rejecting does, so it can be judged with no other context. Mechanical items are grouped for one-step acceptance, apart from those needing judgement, and a proposal on a row that is also picked to close is refused at apply with its reason. The test 'a picker item can be judged cold' in tests/refresh-propose-rows.test.mjs covers the text, the grouping and the refusal."
    check:
      command: "grep -q 'a picker item can be judged cold' tests/refresh-propose-rows.test.mjs && node --test tests/refresh-propose-rows.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md describes the proposal step, how to turn it on and what it never writes. docs/research/refresh-proposer.md records the decision on how the proposer came into Orbit, the design-map queries and verdicts on confidence scoring, and the Jev assessment (where it fits, where it does not, and the evidence). A changelog fragment says what the next `orbit update` changes and how to opt out."
    check:
      command: "grep -qi 'proposal step' docs/OPS-MENU.md && grep -qi 'jev' docs/research/refresh-proposer.md && test -f changelog.d/t-mwkhh02tuucn.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; the final PR head's required ci-ok run is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: path, ref: ops/design_map_jev.mjs }
    - { kind: path, ref: docs/research/jev-citations.md }
  outputs:
    - { kind: interface, ref: "ops/refresh_propose.mjs", ac: [AC1, AC2] }
    - { kind: interface, ref: "REFRESH picker proposal rows", ac: [AC3] }
    - { kind: doc, ref: "docs/research/refresh-proposer.md", ac: [AC4] }
  effects:
    writes: ["ops/refresh_propose.mjs", "ops/backlog_refresh.mjs", "tests/refresh-propose.test.mjs", "tests/refresh-propose-rows.test.mjs", "docs/OPS-MENU.md", "docs/research/refresh-proposer.md", "changelog.d/t-mwkhh02tuucn.md"]
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, design-map]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 8.775066, session: ec1fb20d-6854-4b02-9511-c8613dd80c9f, usage: { input: 173, cache_creation: 293517, cache_read: 20631591, output: 114996 }, context_pct: 32.5 }
---

Issue #1107 of this repository, moved here by the operator on 2026-11-05 from an adopting project because it concerns
the harness, not a product. That project's own REFRESH has a drafting step: a model proposes summaries, acceptance
criteria and dependency edges, and the operator accepts or rejects each in a picker. Orbit's built-in REFRESH
(`ops/backlog_refresh.mjs`) has no such step. The operator's verdict on the step: "Tune it, its super helpful and I
want it to work better. Especially with the amount of checks I am asked to do - I cant recontextualise easily. Perhaps
the confidence % judge needs a rework as most of the time these have been high 90% confidence. but if it deadlocks
again, we might need to re-think it completely".

This task brings the step into Orbit as an optional, advisory part of built-in REFRESH, reworked, so an adopting
project can retire its copy instead of forking it.

Decide first, and record in docs/research/refresh-proposer.md:

- How the proposer comes into Orbit. The project's copy is coupled to its own backlog CLI. Orbit's built-in backlog
  has no dependency dispositions and no dependency review, so the step here can only propose what the built-in ledger
  can hold: a summary, a criterion with a check, a `depends_on` edge. Say which of those it keeps.
- The design map's verdict on confidence scoring by agents (calibration, self-reported probability, judges). Run
  `orbit design-map search` and record queries and verdicts.
- Where Jev fits. Evidence gathered on 2026-11-17 to start from:
  - Jev has never been measured as a dependency judge. The pilot that would have compared it with the default
    model on that question was skipped.
  - In its first routing pilot its top confidence bucket was the least accurate.
  - docs/plans/target-architecture.md allows a decision model only where a confident wrong answer is caught later,
    never where it is a hidden regression. A wrong dependency edge is a deadlock, which is a hidden regression.
  - docs/research/jev-citations.md: 18 of 20 supported claims certified, none falsely, within 48 held-out pairs; and
    "a quote found verbatim is not evidence of support". The project's proposer accepts a drafted proposal on
    exactly that test (the quote appears in the record), so its grounding rule does not show support.
  - The one candidate use that evidence points at is advisory: does recorded acceptance evidence support the
    criterion it claims. It is untested on that task and needs an audit run before it gates anything.

Faults the rework must fix, with what the project's run history shows:

- Wrong-way edges deadlock rows. One close-out added edges from 14 child rows to a parent whose own criteria close
  after them; both sides waited and a batch could not start. A later run made a row depend on its own umbrella.
- Proposals for a row closing in the same run. Seen twice. The second time, on 2026-11-17, the close was refused,
  two drafted criteria were then written to the row, and the close-out landed with nothing closed.
- Drafted checks that cannot pass. Checks are validated for shape only, and the drafter sees most identifiers
  redacted. About 5 of 18 accepted criteria were later ruled wrong. A check for unfinished work is expected to fail
  today, so "it passes now" cannot be the test; a finished row should gain no criterion at all.
- Confidence does not discriminate. It is the model's own probability, sits in the high 90s, and 74 of 74 offered
  proposals were accepted across six close-outs, so the accept rate is no quality signal either.
- The operator cannot re-contextualise. Reviewing many items cold is the real cost.

Already settled on the project side, so not part of this task: on 2026-11-17 its REFRESH was changed to ask one close
gate before it writes, to refuse a summary, criterion or prerequisite edge on a row picked to close, and to open no
close-out for a close it did not make. Built-in REFRESH already has those properties (it rolls back as a whole and
commits nothing when nothing was applied). The apply-side refusal in AC3 keeps the same rule here.

Related, not prerequisites: T-MW1RBO3DWZX6 (compute waits at read and reduce REFRESH to a manual audit), whose
decision of 2026-11-04 is that the answer may be a better way to do what REFRESH does; T-MVZSK9Q8E0YG and
T-MW1RBM0N7OXX, which change `ops/backlog_refresh.mjs`.

Operator decision (2026-11-17): Mint #1107 into Orbit's backlog and land the close-gate fix in the adopting project,
since its files exist only there. Considered: port the project's REFRESH into Orbit first (large, and the acceptance
bug stays live until it ships); mint and hold the fix.

Stop condition, from the issue: if a proposal causes another deadlock after this ships, the operator wants the step
rethought completely, not tuned again.

Tests that prove it: tests/refresh-propose.test.mjs calls the proposer's export over hand-built ledgers in
`list --json` shape with a stubbed model boundary: a closable row with a gap (nothing offered), a parent and its
delegated children (no child-to-parent edge), a set of sound and known-wrong proposals (the confidence ranks them),
and a failed model call (the step reports it and REFRESH carries on with the plain piles).
tests/refresh-propose-rows.test.mjs covers the picker text, the mechanical group and the apply-side refusal.

Agent decision (2026-11-17, yolo): the step is switched on by a `--propose` flag on the refresh command, off by default. Why: the refresh command line is already the project's REFRESH setting, and the flag is undone by deleting it. Alternatives: a `backlog.refreshPropose` config key (rejected: widens the config schema and its validator for a one-flag switch); on by default (rejected: a model call on every REFRESH that no project opted into, under a stop condition the operator set).
Agent decision (2026-11-17, yolo): accepted proposals are written by refresh_propose.mjs's line editor at apply, proved by re-parsing, then the backlog lint. Why: the backlog CLI documents that summary, criteria and dependencies are edited in the file itself. Alternatives: new summary/depend/criteria commands in backlog_cli.mjs (rejected: a wider CLI contract for one caller); re-serialising the front matter with the YAML library (rejected: loses each file's hand-written layout).
Agent decision (2026-11-17, yolo): criteria are proposed only as the full set for an unfinished row that has a kind and no criteria, one per required tag. Why: the lint refuses criteria on an open task that do not cover every required tag of its kind. Alternatives: single drafted criteria (rejected: never writable on a row without criteria); letting the model choose a kind for kindless rows (rejected: `backlog_cli.mjs kind` already adds the template's criteria mechanically).
Agent decision (2026-11-17, yolo): no Jev option in the step; the Jev audit on acceptance evidence is minted as RS-MWKKIC90WN1V. Why: Jev is unmeasured as a dependency judge and a wrong edge is a hidden regression. Alternatives: keep the project's `--dep-judge jev` (rejected: unmeasured on the question, and its top confidence bucket was its least accurate); build the advisory support column now (rejected: untested on that task, needs an audit run first).
Agent decision (2026-11-17, yolo): the drafting model defaults to sonnet, with `--propose-model` to change it. Why: every draft is read by the operator item by item, so a better first draft saves the costlier resource. Alternatives: haiku, the project's drafter (rejected: its drafts are where the wrong criteria came from); opus (rejected: cost per REFRESH for advisory drafts).
