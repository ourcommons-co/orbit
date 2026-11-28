---
id: NF-MVHOH10JWQDR
title: "Routing evidence: audit the data half and specify the routing ledger, the harness × model registry and the model evaluation gate"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-introduce-rosteranddelegation-commoncloud-scoped.md", session: fe7f0f45-fcac-4796-8848-9349aaf2a579 }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/routing-evidence.md exists with the sections The record as built, Gaps, Routing ledger, Harness and model registry, Flow policy, Evaluation gate, Benchmark weighting, Prior decision reopened, Recommendation and Repository claim checks; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/routing-evidence.md; test -f $f && for s in 'The record as built' 'Gaps' 'Routing ledger' 'Harness and model registry' 'Flow policy' 'Evaluation gate' 'Benchmark weighting' 'Prior decision reopened' 'Recommendation' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: every field the note says the record has today is cited to chain/run.mjs, docs/BATCH.md or docs/CONFIG.md (unit-end, agent-launched, agent-usage, actuals); it names chain/headroom.mjs, ops/plan-limits.mjs and chain/program-model.mjs; it quotes bounded-model-routing.md's decision 'do not build a model registry or worker interface now' and says what that decision did and did not consider; it cites at least eight design-map entry codes in full; and it marks each proposed interface **proposed** and flags each schema-adjacent proposal (actuals fields, the run-log provider enum) for a follow-on task. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/routing-evidence.md; grep -q 'unit-end' $f && grep -q 'actuals' $f && grep -q 'chain/run.mjs' $f && grep -q 'docs/CONFIG.md' $f && grep -q 'chain/headroom.mjs' $f && grep -q 'ops/plan-limits.mjs' $f && grep -q 'chain/program-model.mjs' $f && grep -q 'bounded-model-routing' $f && grep -q 'registry or worker interface now' $f && test \"$(grep -oE '\\b(ADP|BAAA|BAAS|DAI|LLMF|SAHP|AALM|AIE|BRAS)-[A-Z0-9]+-[A-Z0-9_]+' $f | sort -u | wc -l)\" -ge 8 && grep -qi 'proposed' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "The branch changes research docs and backlog files only: no code, test, template or schema. Follow-on build tasks the note recommends are minted as backlog rows and named by id in its Recommendation, not done here."
    check:
      command: "git fetch -q origin main && ! git diff --name-only origin/main...HEAD | grep -qvE '^(docs/research/|backlog/)'"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Orbit's per-unit record is built for cost accounting, not routing evidence. A router that learns which harness and
model suits which work cannot be built on it. Audit the data half and write the specification a router would need, as
research: docs/research/routing-evidence.md. Research docs and backlog files only.

**The record as built** (verified 2026-10-21, cite each in the note):
- `unit-end` carries `usage`, `cost_usd`, `throttled`, `ci_attempts`, `lesson`, `closed`/`routed`/`minted`/`found`
  (chain/run.mjs:103-105; docs/BATCH.md:847). `agent-launched` and `agent-usage` carry
  `provider: enum(claude|codex)` (chain/run.mjs:89,91; docs/BATCH.md:836,848).
- A closed task carries `actuals: { run, unit, model, pr, cost_usd, cycle_minutes, ci_attempts, first_pass }`
  (docs/CONFIG.md:142-148); `ops/backlog_cli.mjs actuals` tables them against `points_mint` (docs/CONFIG.md:165-166).
- lib/session-rollup.mjs:72 folds every session into two engines (`codex` or `claude-code`).
- `codex` doubles as "token-metered" in the program model (chain/program-model.mjs:102,202,236), and
  ops/plan-limits.mjs branches on `provider === 'codex'` (:62,66,81). Reconcile with chain/headroom.mjs and the
  command providers in ops/tokens.mjs.

**Gaps to name** for a router that learns: provider on actuals (only `model` today); the reason a provider/model was
chosen (BRAS-S029-COMBINE_ROUTER_CACHE_BATCH_LOOKUP's check, DAI-02-AUTO_ROUTING_NEEDS_VISIBILITY); quality signals
beyond `first_pass` and `ci_attempts` (coordinator-refused, review findings, reverts, missed work, loops); one
cross-project join of task kind and points to outcome; metering normalisation (plan quota against metered dollars:
Codex token-only, Claude dollars, a metered API key dollars again).

**Specify, as proposed:**
- the routing ledger: fields, writer, and where it lives under the rails rule (project-owned and reviewed in the repo;
  operator's and machine's under HOME). The idea note leaves the location open for this note to propose and the
  operator to decide in review;
- the harness × model registry that replaces the `=== 'codex'` forks with capability fields (metering, resume,
  guards, sandbox translation, headroom reader). Orbit launches harnesses, not models: few harness rows, each a fork,
  over many model rows, which are data. Start from the idea note's sweep (47 non-test files mention codex, 35 branch on
  it; nine of ten surfaces a third provider touches are forks);
- the flow policy for adding a model (BAAA-13-DEFINE_CONTEXT_FLOW_BOUNDARIES);
- the evaluation gate a model passes before it joins the roster (BAAA-02A-REVISIT_MODEL_SELECTION,
  AALM-S027-TEST_ROUTER_WITH_LABELED_DATASET, ADP-19-MULTI_AGENT_EVALUATION_QUESTIONS);
- the benchmark-weighting rule: Orbit's own outcomes first (AALM-S034-BENCHMARK_SCORES_GO_STALE,
  AIE-04C-BENCHMARK_CONTAMINATION_RISK).

**Reopen the prior decision.** docs/research/bounded-model-routing.md:10-11 decided "do not build a model registry or
worker interface now", with its `orbit models` interface marked proposed (:101, :200). Quote it, say what it did and
did not consider, and weigh it against the new fact: third and fourth vendors.

Nothing here changes runtime, schema or templates. Flag the schema-adjacent proposals (actuals fields, the run-log
provider enum) and mint them as follow-on tasks. Use `orbit design-map search --hybrid --rerank` for further entries.

Decision lines (copied from the idea note):
- Operator decision (2026-10-21): the data half is uplifted from financial/cost accounting to routing evidence: model effectiveness, errors and bugs, missed work, loops and other functional signals; a routing ledger and a model evaluation gate before a model joins the roster; a flow policy shaped around adding models; benchmarks weighted properly, with primary reliance on Orbit's own experience.
- Operator decision (2026-10-21): no resident Chief-of-Staff agent. The coordinating roles are point-in-time (BAAS-S006's coordinator oversight, delegator dispatch, worker execution), and individual agents never discern their own routing.
- Operator decision (2026-10-21): a shared cloud instance (Grok Bot's shared computer, a hosted Linux box) as Orbit's state layer is off the cards; the rails stay where they are (project-owned and reviewed in the repo; operator's and machine's under HOME).
- Operator decision (2026-10-21): frontier models are called through their vendors' own harnesses; the thin CLI/harness layer is kept and iterated.
- Operator decision (2026-10-21): the three threads are minted as three separate research (RS) tasks rather than solved in this session.

Agent decision (2026-10-21, yolo): type RS and kind docs, with AC3 added to hold the research-only scope. Why: the idea note's operator-approved draft sets research first, as RS-MV6CIQ15LUIL did. Alternatives: kind feature with a build of the ledger (rejected: the operator decided research first, and the ledger's location is still the operator's call); one doc for all three idea-note threads (rejected: the operator decided three separate RS tasks).

The idea note's Drafts 1 (orchestrator legibility) and 3 (model intake through harnesses) depend on this task and are
not yet minted.

Related: EN-MUYTT40FFTAW, EN-MUYZQOJKB3MQ, EN-MUXKKWN33GG3, RS-MUY1I3Z7S8JQ (DONE: the provider seam, planner
headroom pick, plan-limit fetch, bounded model routing); BF-MV6EFCUNNS40, EN-MV6CIQJHURDS (TODO: per-provider failure
classification and usage reading, which a registry's capability fields would absorb); RS-MUXPZF58WVB2 (DONE: shared
memory "no build now", the flow-policy precedent).

Agent decision (2026-10-21, yolo): the routing ledger is specified as a derived view (option A: four new `actuals` keys plus the existing run log, joined by a reader command) and no new store is recommended. Why: every field but two already sits where the rails rule places it, and a derived view adds no writer, file or conflict surface; the operator decides A or B in review. Alternatives: an operator roll-up under HOME beside orbit-sessions.jsonl (rejected: unreviewed and one machine's view, a second write path, the step for when a second project runs routed work); an in-repo backlog/ledger.jsonl (rejected: every closing PR appends to one shared file, the backlog's known conflict cost).

Agent decision (2026-10-21, yolo): the schema-adjacent proposals are minted as three follow-on tasks, EN-MVHPYYXR8AG7 (actuals keys, feature), EN-MVHPYZ2OF657 (harness registry and the run-log enum, refactor) and NF-MVHPYZ7FAHYF (ledger export and gate runner, feature), with `origin: { by: operator }` as the CLI writes outside a batch run. Why: AC3 forbids code here, and three tasks keep the committed-record change, the refactor and the reader separately reviewable. Alternatives: one task for all three (rejected: a refactor and two features with different kinds and tests); minting none and listing candidates in the note (rejected: the task body says to mint them).
