---
id: EN-MW1GTT08VOEV
title: "Make Seedling interviews follow adaptive intent and research stages"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: {"by":"operator","via":"seedling","note":"~/orbit-dev-ideas/2026-11-04-a-bunch-of-different-ideas-for-seedlings-and-min.md"}
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Both Claude and Codex default Seedling briefs expose the ordered adaptive flow: freestyle capture, intent clarification, split/research-route proposal, proportionate investigation, decisions, qualification/mint, host handoff. The agent fills intent coverage from the conversation, asks one consequential missing question at a time, reuses already-known answers, and may return to clarification when evidence changes. A small already-specified fix does not require a full interview or web survey. Rendered-brief fixtures cover both providers, fresh/resumed sessions, and adapter fallback; review explicitly distinguishes prompt-contract coverage from demonstrated model compliance. The test 'the rendered brief orders capture, intent, route, investigation, decisions, mint and handoff' in tests/seedling-intake.test.mjs proves the order for both providers. Review item: model compliance is reviewed in the pull request, not checked."
    check:
      command: "grep -q \"^test('the rendered brief orders capture, intent, route, investigation, decisions, mint and handoff'\" tests/seedling-intake.test.mjs && node --test tests/seedling-intake.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A canonical intent-record representation and checker, integrated with the rendered workflow and existing note, records problem/current symptom, users, desired outcome/success signal, initial scope/non-goals, constraints/risks, evidence/assumptions and unresolved questions. Before substantive research the brief requires a concise corpus/domain/question route; unknowns may be named research targets. Before implementation-task minting, decision-critical unknowns must be resolved or represented by an explicit prerequisite. Fixtures through the checker entry point cover complete, missing, unknown, not-applicable and changed-intent records; no inferred operator answer silently becomes a decision. Preserve the existing eight note sections and Project/Provider/Session/Launch/Backlog-worktree metadata. The test 'the intent checker flags missing, unknown and changed-intent records' in tests/seedling-intake.test.mjs proves the checker."
    check:
      command: "grep -q \"^test('the intent checker flags missing, unknown and changed-intent records'\" tests/seedling-intake.test.mjs && node --test tests/seedling-intake.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Existing ready, duplicate, parked and rejected outcomes remain distinct. Only qualified ready work is minted; duplicate evidence points to existing tasks. Split proposals require explicit approval and do not launch children in this task. Early orientation reads are allowed only to inform clarification; deep research is routed into a bounded task. Progress can be expressed briefly without asking approval for every lookup. Existing mint provenance, sandbox limits, host landing and custom-adapter behavior continue to pass their focused tests. The test 'ready, duplicate, parked and rejected outcomes stay distinct and a split launches no child' in tests/seedling-intake.test.mjs proves the outcomes."
    check:
      command: "grep -q \"^test('ready, duplicate, parked and rejected outcomes stay distinct and a split launches no child'\" tests/seedling-intake.test.mjs && node --test tests/seedling-intake.test.mjs tests/brainstorm-brief.test.mjs tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md and relevant adapter documentation describe the adaptive stages, required agent-maintained intent coverage, research-route display, bug/defect intake playbook and limits of automated enforcement. Explain how the bug path is entered/corrected, its read-only investigation boundary and its evidence handoff to mint/dispatch. changelog.d/en-mw1gtt08voev.md describes the changed default brief and the existing custom-brief opt-out. Documentation checks pair the new claims with the rendered/checker behavior."
    check:
      command: "test -f tests/seedling-intake-docs.test.mjs && test -f changelog.d/en-mw1gtt08voev.md && node --test tests/seedling-intake-docs.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    covers: behaviour-test
    text: "The shared Seedling workflow includes a canonical bug/defect intake playbook informed by the applicable map entries in this task. It fills known facts before asking one consequential missing question, preserves actual versus expected behavior and the expectation's source, triggering inputs/environment, reproducibility/frequency, impact/urgency and evidence, and distinguishes observations from unconfirmed causes. Suspected bug classification is visible and correctable; it never silently proves a defect, forces bugfix kind or implies dispatch priority. Explore and document automatic recognition versus explicit selection during this task rather than treating either as an approved launch contract. Real rendered-brief and record/checker fixtures cover both providers, a clear report, an intermittent report, missing evidence, a corrected classification and a duplicate. Review the substantive playbook and selection rationale; deterministic fixtures establish the prompt/record contract, not model detection accuracy."
    check:
      command: "grep -q \"^test('the bug playbook keeps actual versus expected, reproduction and impact apart from urgency'\" tests/seedling-bug-intake.test.mjs && node --test tests/seedling-bug-intake.test.mjs tests/seedling-intake.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC6
    done: true
    covers: behaviour-test
    text: "The bug playbook connects bounded read-only investigation to the resulting task: inspect duplicates/history and relevant code/tests/logs, distinguish evidence from hypotheses, and identify a discriminating next check without requiring Seedling to implement or reproduce through forbidden writes. The note-to-task handoff preserves reported reproduction conditions, observed versus not-run verification, related tasks, relevant repository documentation and historical references with applicability, current internal-practice pointers and remaining unknowns. A bounded bugfix can proceed with an unknown cause when scope and regression acceptance are clear; otherwise record the research question or missing prerequisite instead of inventing a fix. Reuse canonical kind templates and execution consultation; intake evidence does not discharge the implementer's failing-before/passing-after proof. Fixtures through the actual handoff/checker path cover unknown cause, unavailable reproduction, stale or unavailable historical references, duplicate reuse and correction away from bugfix, while preserving origin and sandbox boundaries."
    check:
      command: "grep -q \"^test('the bug handoff keeps reproduction, verification state and unknowns for the task'\" tests/seedling-bug-intake.test.mjs && node --test tests/seedling-bug-intake.test.mjs tests/brainstorm-brief.test.mjs tests/templates.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes the required ci-ok whole-suite checks, including privacy scan and operator documentation tests. Record CI run id, head SHA and result in the PR body; leave local suite-green unset until that evidence exists. Follow repository affected-test and shell syntax checks; unit agents do not run npm test locally."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm_brief.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: doc, ref: templates/kinds/bugfix.md }
    - { kind: doc, ref: docs/ADAPTER.md }
  outputs:
    - { kind: path, ref: ops/brainstorm_brief.mjs, ac: [AC1, AC3, AC5] }
    - { kind: path, ref: lib/seedling-intake.mjs, ac: [AC2, AC6] }
    - { kind: path, ref: tests/seedling-intake.test.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/seedling-bug-intake.test.mjs, ac: [AC5, AC6] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC4] }
  effects:
    writes: [ops/brainstorm_brief.mjs, ops/brainstorm.mjs, lib/seedling-intake.mjs, tests/seedling-intake.test.mjs, tests/seedling-bug-intake.test.mjs, tests/seedling-intake-docs.test.mjs, tests/brainstorm-brief.test.mjs, tests/templates.test.mjs, docs/OPS-MENU.md, docs/ADAPTER.md, changelog.d/en-mw1gtt08voev.md]
  capabilities:
    required: [ node-tests ]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22f94-a609-7bd0-9995-ae9c117f70ec, usage: { input: 112745, cache_read: 4031360, output: 32100 }, context_pct: 31.3 }
---

## Review note (2026-11-27, checked at 43cd7f01)

Still wanted, and nothing has landed for it. The default brief (ops/brainstorm_brief.mjs, about lines 109-121)
still runs investigation first (backlog, code, claims, web). It has "One question at a time" but no intent stage,
no research-route stage and no shortcut for a small, already-specified fix. None of the named test files exists.

What this review changed, so a worker with nobody to ask can finish it:

- **Each check now names a test.** Before, every check began with `test -f` on a file the task creates, which shows
  only that the file is missing. Each behaviour criterion now greps for one named test at the start of a line and
  then runs the file. The names are in the criteria; the fixtures are the ones each criterion already lists.
- **What a check cannot show is a review item.** Whether a model follows the brief (AC1), and the comparison of
  automatic recognition with explicit selection (AC5), are reviewed in the pull request. The tests prove the
  rendered brief and the record checker, not model behaviour.
- **The changelog entry is a fragment**, changelog.d/en-mw1gtt08voev.md: CI refuses a direct edit to CHANGELOG.md.
- **AC3 takes up to 900 s**: tests/ops-brainstorm.test.mjs alone ran 234 s on a loaded machine.
- **Points: 8.** Six criteria across the intake stages, the intent record and the bug playbook.

Agent decision (2026-11-27, yolo): for AC5, document both automatic recognition and explicit selection, and ship the visible, correctable classification the criterion already requires; neither becomes a launch contract. Why: the criterion asks to explore and document rather than choose, and a worker cannot ask; a correctable label is the smallest behaviour that satisfies it. Alternatives: ship automatic recognition as the default (rejected: the criterion forbids treating it as approved); leave the choice open in the code (rejected: nothing would be testable).

Files this task creates: lib/seedling-intake.mjs, the three test files named in the criteria and the changelog
fragment. Its edits to ops/brainstorm.mjs meet those of T-MVULFARGQSIW, BF-MW3DJISP8OAW and BF-MWXCEF9Z925D:
whichever lands later merges `origin/main` first. EN-MW1GTTDN5FST waits on this task, because its first criterion
asserts entry into the staged flow this task builds.

## Summary

Seedling currently tells agents to investigate before reacting, without an explicit intent-clarification or visible research-route phase. Introduce the accepted staged conversation while preserving freestyle operator input and making depth proportional to uncertainty. The record/checker prevents missing information from being treated as a complete intent statement; it does not claim that strings alone prove semantic quality.

Include bug/defect reports as a concrete specialised intake path within this work: a map-informed playbook for questions, bounded investigation and an evidence-bearing minted task. Explore its detailed template and how the agent recognises or the operator selects it here. This extends the existing adaptive flow; it is not a separate task or a general classifier platform.

## Scope, evidence and tests

Primary surfaces: ops/brainstorm_brief.mjs, ops/brainstorm.mjs where integration is needed, tests/brainstorm-brief.test.mjs, tests/ops-brainstorm.test.mjs, docs/OPS-MENU.md and the adapter contract. Use a small canonical helper/record, not a general workflow platform. Keep presentation labels separate from stable note/launch identity. Fit intent evidence into the existing note sections; do not create a competing spec document by default.

Map references: SDAE-02-ENGINEERING_INTENT_DEFINITION, SDAE-02-INTENT_READINESS_CHECKLIST, MSAD-03A-SCOPE_AGREEMENT_QUESTIONS and AAPT-07-STARBURSTING_QUESTION_IDEATION. Consult their applicability. The first explicitly excludes small already-specified changes. Primary sources: https://www.gov.uk/service-manual/agile-delivery/how-the-discovery-phase-works and https://www.designcouncil.org.uk/resources/the-double-diamond/ . Do not import government duration or approval rules.

Tests use temporary fixture projects/HOME and the actual renderer/checker entry points. Include a vague idea, a clear fix, an unknown that belongs in research, a duplicate and a changed premise. Pin what the program can enforce; mark generated-model behavior claims as review items. Do not add paid model tests or weaken existing sandbox guards. No parallel session runtime, composer replacement or mint-gate classifier is implemented here.

## Bug/defect playbook: evidence and design constraints

The operator added this use case from the follow-up Seedling note
`~/orbit-dev-ideas/2026-11-04-what-do-i-do-when-i-observe-a-bug-i-cant-dispatc.md`.
Preserve this task's original origin. Explore the concrete template and automatic recognition versus manual
selection within this task; neither a mandatory launch picker nor a new persisted mode/schema is pre-approved.
Recognition should remain correctable, with existing answers reused. The guide is for the agent, not a required
form the operator must fill out. Keep the existing five-point scope by using the shared brief/intent-record and
handoff surfaces; do not add a classifier service, a universal profile framework or an incident-management system.

Map grounding, read 2026-11-04. Codes below resolve in the configured design map unless marked project map;
read their full applicability and cited source during implementation rather than treating search rank as authority.

- `PP-03-GATHER_ACCURATE_BUG_DATA` (testing-and-verification; Pragmatic Programmer, Topic 20): preserve the
  reporter's exact conditions and ask for missing evidence. Capture trigger/inputs, actual versus expected result,
  expectation source, environment/version, frequency and first/last known occurrence, evidence and workaround.
  Its clean-build instruction belongs to execution where applicable, not a mandatory Seedling intake step.
- `SDAE-24-GROUP_ERRORS_DEFINE_URGENCY` (reliability-and-operations; Spec-Driven AI Engineering, 24.4): define
  what counts as failure, what evidence to capture, who reviews it and what makes it urgent; group identical
  failures with their evidence. Adapt that production-error-tracking guidance to a concise triage record and
  disposition, without introducing monitoring infrastructure. Compare symptoms/reproductions before declaring a
  duplicate; matching words or a guessed common cause is insufficient. Related project-map entry
  `PH95034514F3DECC15F6DD-S1-MINT_NEW_BUG_ID_DISTINCT_SYMPTOM` cites PR 264, commit
  `0f4b6816f0dc801cc8e7c7a662e897760157e979`, which added BF-MV6LQO9HM6GW for a distinct observed timeout.
- `ESF-09A-PRIORITY_VERSUS_SEVERITY` and `ESF-09B-PRIORITY_SEVERITY_INDEPENDENT_DIMENSIONS`
  (reliability-and-operations; Establishing SRE Foundations, 9.3.3/9.3.6): their incident vocabulary separates
  required action from response coordination. Capture concrete impact, urgency and any coordination need;
  use the project's definitions if it has them. Do not automatically equate an alarming symptom with dispatch
  priority or add severity/priority fields to the backlog. `ESF-09B-INCIDENT_INTAKE_ROUTING_FLOW` is scoped to
  on-call rotations and is not applicable as an Orbit assignment or dispatch policy.
- `BAAA-10A-FAILURE_VS_VARIATION_DECISION_TREE` (reliability-and-operations; Building Applications with AI
  Agents, Chapter 10): for model-output complaints, establish success criteria and distinguish systematic failure
  from expected variation using available evidence. It explicitly excludes deterministic components. Do not
  mandate its suggested rerun count, import its illustrative thresholds or start paid/mutating reruns in Seedling;
  name a bounded next experiment when needed. Intermittency alone never disproves a defect.
- `AAEG-16-STRUCTURED_INTAKE` (interfaces-and-apis): clarify consequential ambiguity, while retaining its
  exception for cheap exploratory chat. `CR-02-FAILING_TEST_FIRST_BUG_AGENT` and `PP-09-FIND_BUGS_ONCE`
  (testing-and-verification): a delegated fix needs reproduction and durable regression coverage. Carry the
  candidate regression case into minting; the execution agent supplies the actual failing-before/passing-after
  evidence. A map entry's exception never waives the repository's canonical bugfix requirements.

Suggested investigation sequence to refine: verify expected behavior; compare open/archived task evidence;
inspect implicated code/tests/logs and recent changes; compare working and failing conditions; state hypotheses
and the smallest check that could refute them; record a disposition (existing task, bounded fix, investigation,
parked/rejected with reason). This is bounded read-only scoping, not implementation. Unknown cause need not
block a clearly scoped bugfix; unknown expectations or unbounded acceptance may require clarification/research.

Knowledge handoff: project-map decisions/incidents first, relevant design-map domains second, then current
repository practices and kind templates. Record specific references and why they apply, or unavailable/none
found; check historical claims against current sources. Preserve evidence provenance and what was not run.
Reuse `templates/kinds/bugfix.md`, `plugin/skills/orbit-mint/SKILL.md`, `ops/task_brief.mjs:118-124`,
`lib/design-map-routing.mjs` and `lib/design-map-brief.mjs` rather than authoring a second execution method.
The current brainstorm defaults differ from bugfix domains, so the intake research route must explicitly consider
testing-and-verification, code-design-and-refactoring and reliability-and-operations when applicable, honouring
project overrides. The eventual execution agent rechecks hypothesis/source freshness and follows its own
consultation requirements; intake does not certify those requirements complete.

Extend the AC5/AC6 fixture cases with repeated identical reports versus similar distinct failures, already-fixed
or premise-disproved reports, a deterministic failure versus nondeterministic output variation, and impact versus
urgency that do not align. Reuse real fixture/renderer/checker entry points, with missing-map and unavailable-
reproduction cases, not a parallel mock workflow. Review template quality and recognition behaviour separately
from deterministic contract checks. Prior art already examined: https://bugzilla.mozilla.org/page.cgi?id=bug-writing.html
(facts versus speculation and expected/actual results), https://sre.google/sre-book/effective-troubleshooting/
(system knowledge and falsifiable hypotheses); neither authorises execution outside the Seedling sandbox.

## Dependencies and related work

EN-MW1GTTDN5FST waits on this workflow before removing the old operator entry. RS-MW1GTU568YK7 independently designs actual split orchestration and consumes this accepted flow as context; it need not wait to research. Historical: EN-MV3G8PWSIK5U, EN-MV3G8Q15H3WU, NF-MV7VMKKTYBF4, T-MUV5TS985YMO.

Bug-playbook foundations already shipped: EN-MV3G8RABVFCR (bugfix method), EN-MVNHYCNSJOKR
(kind-gated map consultation), EN-MVNHYCNSGO4K (domain routing). Coordinate evidence reuse with
RS-MW1GTSV1HZL1 (mint-quality policy), without waiting for a future classifier or duplicating its gates.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Consult the design map on bug/defect triage and use its applicable guidance to inform the bug-issue playbook/template. Incorporate this idea into existing EN-MW1GTT08VOEV instead of creating another task; explore the detailed templates during that task.

Operator decision (2026-11-04): Seedling is the single operator entry point, with depth scaled to uncertainty: quick qualification for a clear, evidenced fix and fuller brainstorming for an uncertain idea. Chosen over a full interview and research sequence for every idea.

Operator decision (2026-11-04): Ordinary structured conversational feedback after a freestyle reply is sufficient; proactive suggestions while typing are not required. Explore whether Seedling should maintain mandatory fields/stages regardless of reply format, consulting the design map on early specification and idea development. The typing symptom is earlier text becoming invisible on a new line in a recalled Seedling or MINT description prompt, while the full input still submits.

Operator decision (2026-11-04): Session splitting must be proposed for explicit approval, with the matters assigned to each proposed session shown first. Prefer running the approved sessions concurrently. Prevent recursive uncontrolled spawning; further subdivision must remain under a manual check rather than inheriting blanket approval from the first split. The operator used two or three sessions as an example, not a fixed concurrency cap.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

Agent decision (2026-11-04, yolo): Split delivery into seven tasks: stratified quality policy/evaluation design; adaptive Seedling intake; removal of the operator MINT menu choice; multiline composer investigation; bounded concurrent-split design; verified landing progress; and quality-gated free agent minting. Keep the last dependent on the policy task and the menu change dependent on adaptive intake. Why: the independent UI/lifecycle improvements can progress while classifier, composer and orchestration choices get evidence. Alternatives: one large implementation task (rejected: mixes independent surfaces and unresolved designs); research every topic before any implementation (rejected: delays the already-agreed intake and landing behavior).

## Validation at mint

The proposed test/report paths are intentionally new. The non-suite commands guard those paths before running tests, so absent implementation fails instead of a zero-test run appearing green. No implementation or test success is claimed by this task draft. Canonical template: templates/kinds/feature.md.

Mint validation (2026-11-04): backlog lint passed across 791 task files. The main checkout's backlog CLI ran lint --run-checks EN-MW1GTT08VOEV in the assigned backlog worktree and returned 0 with no already-passing warnings; suite-green checks were intentionally skipped by that command. ready EN-MW1GTT08VOEV --json returned ready:true, unknown:false, reasons:[] (structural readiness only, not dependency clearance or proof of implementation). No done marks were set and no local whole-suite run was made.

Bug-playbook amendment validation (2026-11-04): backlog lint and lint --run-checks EN-MW1GTT08VOEV
passed across 806 task files, with no already-passing warnings. AC5/AC6 guard the intentionally new
tests/seedling-bug-intake.test.mjs before running the real test entry points; implementation remains pending.
Original origin, status, kind, five points and empty dependency list are preserved. No done marks or
suite-green evidence were added, and no implementation or whole-suite tests were run in this Seedling.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Use current repository documentation for knowledge handoff; map consultation is no longer a required capability or regression.

## Implementation decisions and review

Agent decision (2026-12-01, yolo): keep intent coverage as one JSON block in the existing idea note, checked by a read-only module/CLI and copied as a task handoff through the shared default brief. Why: both provider launch paths already render this brief, so no launcher or sandbox change is needed. Alternatives: add a new persisted launch mode and mandatory form (rejected: outside scope and interrupts freestyle intake); enforce a semantic mint gate (rejected: recorded strings cannot establish intent quality or model compliance).

Agent decision (2026-12-01, yolo): retain visible, correctable suspected-bug guidance and document automatic recognition versus explicit selection without choosing a launch contract. Why: ordinary conversational correction meets the accepted scope and preserves known answers. Alternatives: mandatory launch selection (rejected: not approved and adds friction); automatic kind/priority assignment (rejected: a suspected classification proves neither a defect nor urgency).

Local validation uses the actual renderer, checker and read-only handoff command. Deterministic fixtures prove prompt/record contracts only; model compliance and detection accuracy have not been demonstrated with paid model runs. Review of the substantive playbook: expectation source precedes hypothesis, duplicate comparisons use symptoms/reproduction, impact stays separate from urgency, and unavailable reproduction/history stay explicit. Historical map guidance remains context only after clean-slate retirement; current repository kind/mint instructions govern execution. Task closure is proposed conditional on final-head ci-ok and merge; AC-SUITE remains locally unset.
