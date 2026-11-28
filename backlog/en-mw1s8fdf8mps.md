---
id: EN-MW1S8FDF8MPS
title: Separate two evidenced CI recovery reruns from repair rounds without reducing repair autonomy
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [T-MW1G3UHXXI25]
blocked_reason: null
created: 2026-11-04
origin: {"by": "operator", "via": "seedling", "note": "~/orbit-dev-ideas/2026-11-04-the-repository-s-two-retry-limit-this-bites-ofte.md"}
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "chain/briefs/AGENT.md section 3 and yolo rule 4 distinguish at most two CI recovery reruns from the existing two repair rounds. Recovery is unchanged-code rerun, including an explicitly uncertain diagnostic rerun; a defect-fixing code/test/CI-config patch is repair even when labelled env. Replace the blanket rerun-once-then-stop sentence with the conditional second-rerun policy. Preserve current repair-round limits, changed-diagnosis rule and program fresh-agent retry: no cumulative two-repair limit across agents. Tests pin the rendered instructions and the preserved playbook behavior; they establish instruction content, not live-agent compliance."
    check: {"command": "grep -q 'CI recovery allowance' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs tests/yolo.test.mjs tests/yolo-briefs.test.mjs tests/playbook.test.mjs", "expected_exit": 0}
  - id: AC2
    done: true
    text: "The failure path inspects job evidence before local test reproduction. A runner/service failure with no test verdict takes an explicit infrastructure path, waits for an available recovery/reset signal or bounded backoff, and uses recovery allowance without inventing a failing test file. Guard/authority/product stops remain unchanged; persistent faults or exhausted recovery use existing route/hold behavior, with no new generic CI park state. A named instruction regression covers runner outage then recovery exposing a code defect, leaving both repair rounds available."
    check: {"command": "grep -q 'no test verdict' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs tests/yolo.test.mjs", "expected_exit": 0}
  - id: AC3
    done: true
    text: "A second recovery rerun requires remaining allowance and new evidence supporting transient recovery. Changed failure signature alone never authorizes it. Repeating the same failure without new evidence moves to diagnosis, repair or routing. Tracked flakes match test case, failure signature and relevant environment evidence, not filename alone; local pass alone is insufficient. Instructions and named cases cover same failure/no new evidence, changed signature/no transient evidence, and affirmative new infrastructure evidence permitting the second rerun. No third recovery rerun is allowed."
    check: {"command": "grep -q 'changed signature alone' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs tests/yolo.test.mjs", "expected_exit": 0}
  - id: AC4
    done: true
    text: "Every agent, including a program-relaunched agent and standalone dispatch, reconstructs recovery use from existing PR CI-attempt evidence reconciled with workflow run/attempt history before another rerun. Distinguish attempt numbers for reruns of the same run id; preserve a single recovery allowance across heads, signatures, agents and replacement PRs for the same work. Incomplete, interrupted or contradictory evidence stays unknown and routes instead of resetting. Document how an intended rerun is recorded before requesting it and reconciled after interruption so a pending/unknown request cannot cause a duplicate retry; do not claim transactional or machine enforcement. Instructions cover a successor after two recoveries, a replaced PR and missing history. Recovery exhaustion cannot be bypassed by spending repair rounds on unchanged-code reruns; existing repair/relaunch allowances are preserved."
    check: {"command": "grep -q 'recovery history is unknown' chain/briefs/AGENT.md && grep -q 'recovery' ops/task_brief.mjs && node --test tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs tests/operator-docs.test.mjs", "expected_exit": 0}
  - id: AC5
    done: true
    covers: docs-accurate
    text: "docs/BATCH.md has a CI recovery allowance section and docs/PROGRAM.md, ops/task_brief.mjs and yolo rule 4 agree with the policy. Existing CI attempts cause prefixes remain compatible; per-attempt identity and evidence are retained, unknown stays unknown, and ci_attempts/first_pass semantics are not redefined to hide recovery runs. Green reruns leave tracked flake defects open and still require the normal green checks. Include mixed-outcome and restart worked examples. CHANGELOG.md under Unreleased explains the next orbit update change and how to decline further automatic reruns. Only section 3 of the chain agent brief changes; no other chain brief section or program runtime policy changes. Tests pin operator instructions/help where applicable and all commands named by changed docs are checked against existing code/help."
    check: {"command": "grep -q '^### CI recovery allowance' docs/BATCH.md && grep -q 'recovery allowance' docs/PROGRAM.md && grep -qs 'recovery reruns' CHANGELOG.md changelog.d/en-mw1s8fdf8mps.md && node --test tests/operator-docs.test.mjs tests/operator-help.test.mjs tests/yolo-briefs.test.mjs", "expected_exit": 0}
  - id: AC6
    done: true
    text: "Review item: docs/BATCH.md has a CI recovery evidence subsection describing a bounded audit of the latest ten test-failure stops since 2026-10-24, or all available if fewer, with cutoff/run ids, denominator, unavailable records and source-paired classification. Distinguish one-rerun stops, repair exhaustion, infrastructure without test verdicts and fresh-agent restarts; include primary PR 499 as a historical example outside the current sample when applicable. Inspect read-only evidence before altering policy, report findings in the PR, and do not close the task merely because few cases are found. No live trials, reruns or paid calls for the audit. If source access is unavailable, report the missing audit explicitly, never invent results. The heading check proves presence only; substantive attribution and limitations require PR review."
    check: {"command": "grep -q '^#### CI recovery evidence' docs/BATCH.md", "expected_exit": 0}
  - id: AC7
    covers: suite-green
    text: "The whole suite passes, including tests/scan.test.mjs and tests/operator-docs.test.mjs. Final-head required ci-ok is suite-green evidence: record run id, head SHA and result in the PR body and leave local suite-green unset until that evidence exists. Follow repository affected-test checks; do not run the full suite locally as a unit agent."
    check: {"command": "npm test", "expected_exit": 0}
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 13.202083, session: f9d8a6ab-4bc7-4c8d-96e4-ff73b3b0cb90, usage: { input: 84, cache_creation: 177210, cache_read: 6864443, output: 55852 }, context_pct: 20.7 }
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: CI recovery and repair allowances still apply to BATCH and standalone/drain-dispatched agents; retained program retry behavior and docs/PROGRAM.md are compatibility obligations, not an endorsement of new programs.
The operator reports unrelated flaky/infrastructure failures consuming the opportunity to repair a PR.
Give unchanged-code CI recovery a separate allowance of two reruns, preserve current repair/relaunch autonomy,
and require stronger evidence before the second rerun. This is an instruction-policy change with documentation
and tests, using existing PR evidence. It does not introduce an engine-enforced budget, new state schema,
database, scheduler or generic parking state.

## Why this change

The explicit stop after one failed rerun in chain/briefs/AGENT.md section 3 interrupts work independently of
how the broader two-failed-rounds ceiling is interpreted. Its local-reproduction path also assumes a failing
test file, which a runner outage may not produce. Both mechanisms need addressing; renaming counters alone
leaves the premature stop intact. Existing PR CI-attempt causes already distinguish fix round and flaky retry
(docs/BATCH.md). Preserve that evidence rather than changing aggregate metrics to make reliability look better.

The old two-round rationale comes from EN-MUWD1CUEOUW5 and the resource report, not an Orbit experiment
establishing an optimal limit. This task does not widen code-repair rounds. Program test-failure currently
permits one fresh-agent retry (chain/playbook.mjs and docs/PROGRAM.md); preserve it while preventing that new
agent from replenishing recovery allowance.

## Decisions

Operator decision (2026-11-04): the interruptions to address are “unrelated flaky/infrastructure failures consuming the two rounds.” Focus this discussion on that failure class.

Operator decision (2026-11-04): adopt the recommendation of two separate recovery reruns for flaky/infrastructure failures while retaining two repair rounds for code, test or CI configuration fixes. All attempts remain in CI cost and reliability evidence. Classify failures from evidence, retain uncertainty when a local pass cannot establish an unrelated failure, wait or route for persistent outages, and leave tracked flaky-test defects open after a green rerun. The choice is an initial policy, not an empirically optimal number. Considered alternative: one separate recovery rerun.

Operator decision (2026-11-04): preserve current repair-round and fresh-agent-retry behaviour. Persist only the two-rerun recovery allowance across agents; do not introduce a cumulative two-repair limit across agents.

Operator decision (2026-11-04): require stronger evidence for a second recovery rerun. A different failure can still be a real defect; a changed signature alone must not authorize another rerun. Repeating the same failure without new evidence must move to diagnosis, repair or routing.

Agent decision (2026-11-04, yolo): mint one docs-kind instruction-policy task using existing PR-attempt evidence, with unknown history refusing automatic recovery rather than resetting it. Preserve current runtime repair/relaunch policy and add no new state schema or scheduler. Why: current limits are already instructions, the PR evidence already distinguishes causes, and this is the smallest change that implements the agreed policy. A machine-enforced recovery counter is a larger alternative, not required or claimed here. Sequence after T-MW1G3UHXXI25 to avoid concurrent changes to the same brief section. Alternatives: add a machine-enforced counter now (rejected: introduces a state contract beyond the selected instruction-policy scope); impose a cumulative repair cap alongside recovery persistence (rejected: the operator explicitly chose to preserve existing repair autonomy).

## How

1. Read the current section-3 failure/landing path, plugin/lib/autonomy.mjs yolo rule 4, ops/task_brief.mjs,
   docs/BATCH.md, docs/PROGRAM.md, the tests named below, and T-MW1G3UHXXI25's landed result. Confirm current
   commands and attempt evidence after that prerequisite; this task must not undo its counting fix.
2. Inspect the bounded recent-stop sample of AC6 and report uncertainty. This establishes what the policy
   addresses without turning the retrospective sample into proof that two reruns is optimal.
3. Specify the recovery procedure in the existing briefs and docs, including mixed failures, missing history,
   no-test-verdict infrastructure, same-signature repetition and handoffs. Record each recovery request before
   issuing it in the existing PR evidence; reconcile with actual run/attempt history after restart. Preserve
   historical causes and record uncertainties. Do not reset an unresolved request or substitute another PR.
   If history cannot establish remaining authority, route with the specific evidence gap.
4. Replace the one-rerun blanket stop and update the yolo text and standalone-task pointers so all paths
   follow the same policy. Preserve the existing repair-round and program-relaunch rules. Only section 3 of
   chain/briefs/AGENT.md changes, to keep brief outcome comparisons attributable.
5. Add the tests and worked examples below, verify documented commands, update the changelog, and follow
   the repository's affected-test and final-head CI evidence procedure. A new machine-enforced counter or
   persistence schema is outside scope; if deemed necessary, explain why the documented unknown-history
   routing is insufficient and route that expansion rather than inventing it here.

## Tests that prove it

- Extend tests/batch-briefs.test.mjs to replace the rerun-once pin with the separate allowance and evidence
  conditions, using named cases for no-test-verdict infrastructure, repeated signature without new evidence,
  changed signature alone, affirmative new transient evidence, mixed recovery then repair, and exhausted or
  unknown recovery history on handoff. These are instruction-content checks; do not claim they simulate an
  agent or establish live adherence. Worked scenarios in docs/BATCH.md are reviewed for the same outcomes.
- Extend tests/yolo.test.mjs and tests/yolo-briefs.test.mjs so rendered yolo and standalone task instructions
  agree. Keep tests/playbook.test.mjs's existing test-failure fresh-agent policy unchanged and green.
- Extend tests/operator-docs.test.mjs and tests/operator-help.test.mjs where their user-facing contract applies.
  Pair each documented command/path claim with existing implementation/help; proposed interfaces must be
  labelled proposed and are not needed to complete this task.
- All grep markers in the criteria are proposed prose headings/phrases to add, not shipped CLI interfaces.
  Heading checks establish presence only; review establishes the audit and worked-example substance.

## Boundaries and sequencing

T-MW1G3UHXXI25 must land first because both tasks edit section 3; its corrected aggregate accounting is also
useful context, but the recovery allowance is reconstructed from per-attempt evidence, not inferred from one
ci_attempts total. T-MW1M7LEIMIZ5 is adjacent research, not a prerequisite. No agent dispatch, provider-capacity
policy, permission guard, acceptance check, assertion weakening, test quarantine or unrelated flaky-test fix
belongs here. A tracked flaky defect remains open after a green rerun.

## Sources and related work

- EN-MUWD1CUEOUW5: original two-round rule; EN-MVIXIGN5E16S: local reproduction, layered diagnosis and rerun stop.
- NF-MUW7E4JRXVQT: existing health playbook and retry episode accounting.
- docs/research/program-pm-practice.md: numeric retry examples require calibration.
- docs/research/test-reliability.md: the same test file can contain both flakes and repairable defects.
- PR 499, CI attempts: unchanged-head flaky retry explicitly recorded as ordinary failure round 1; repeat
  kill-EPERM teardown failure stopped reruns, and later main integration brought PR 500's repair
  (EN-MVHE446NTQ2U, BF-MVHJ9V8FTU6P). This is a concrete example, not a current prevalence estimate.
- T-MW1G3UHXXI25: prerequisite accounting/brief change; T-MW1M7LEIMIZ5: continuation study, not blocking.

The seedling origin names the consolidated idea and its one Socrates review. Source decision lines above
are copied verbatim; neither the reviewer nor the historical map card authorizes a different policy.

## Practical-routing amendment (2026-11-09)

Coordinate runtime recovery with T-MW8JQA4QBE8S. CI reruns remain distinct from verified code repair. Pending CI blocks a second writer; router and drain share one persisted stronger-attempt allowance.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.

## Audit evidence (2026-11-11)

From docs/research/pr-pipeline-audit-2026-11.md, for the bounded sample of AC6: flaky and infrastructure failures are
not the only failures unrelated to the code that use up a fix round. Of the 482 pull requests merged 2026-10-26 to
2026-11-09, 126 had a failed run only on the pull request body's design-map record (under three minutes, failing job
`scope`), against 60 with a slower failure in the tests. That class is a repair, not a recovery rerun, and
EN-MWBGD0IN4P79 and T-MW2ALAIIIM2N remove its cause; classify it separately when sampling stops so it does not read
as a code defect or as a flake.

## Agent decisions (2026-11-12)

Agent decision (2026-11-12, yolo): AC5's check reads the changelog bullet from `changelog.d/en-mw1s8fdf8mps.md` or, after a compile, from CHANGELOG.md, instead of CHANGELOG.md alone. Why: the criterion predates changelog fragments; CI now refuses a direct edit to `[Unreleased]`, and a compile of a fragment added in the same pull request is refused too (`ops/changelog.mjs`, `changeProblems`). Alternatives: edit `[Unreleased]` directly (rejected: CI refuses it and AGENTS.md forbids it); run `orbit changelog compile` in this pull request (rejected: the check folds only fragments already on the base, so it fails, and it would fold thirty unrelated fragments).

Agent decision (2026-11-12, yolo): a recovery request is recorded as a prose line in `## CI attempts` (`Recovery request <1|2> of 2: ...`), and its result as an ordinary `flaky retry` bullet. Why: `parseCiAttempts` accepts only `success|failure|cancelled` bullets, so a pending bullet would be reported malformed, while prose in the section is skipped and the seven cause prefixes stay as they are. Alternatives: a bullet with a `pending` result (rejected: malformed to the existing parser, which would need a code change outside this docs task); a pull request comment (rejected: the allowance would be split over two places a successor must reconcile).

Agent decision (2026-11-12, yolo): declining further automatic reruns is a line `CI recovery: declined` in the task file or a pull request comment, read by the agent. Why: AC5 asks how to decline, and the task rules out a new config key, state schema or command. Alternatives: a `.orbit/config.json` key (rejected: a new machine contract, outside the instruction-policy scope); no opt-out beyond routing by hand (rejected: the criterion requires one).

Agent decision (2026-11-12, yolo): the first-rerun wait on a failure with no test verdict is a recovery signal or one ten-minute backoff. Why: the criterion asks for a bounded backoff and none existed; ten minutes fits inside a Codex agent's cap margin and one base-verdict poll cycle. It is an initial value like the allowance itself. Alternatives: thirty minutes (rejected: longer than most agents can hold a session open on a wait); no wait (rejected: an immediate rerun into a live outage spends the allowance for nothing).

## CI recovery evidence (2026-11-12)

The bounded audit of AC6 is in docs/BATCH.md, "CI recovery evidence". Eight stops were found since 2026-10-24, not
ten: one one-rerun stop, two where a flake held or used a repair round, two with no test verdict, three
deterministic failures outside the change that this policy does not shorten, and no fresh-agent restart. Four of
the eight also spent their first round on the pull request body's design-map record. Run logs on other machines
and stops that left no route commit were unavailable.

## Practical-routing amendment: what this task did

The instructions keep CI reruns distinct from verified code repair, as the amendment requires. Nothing here adds
or changes runtime recovery, a persisted stronger-attempt allowance or a second-writer block: those belong to
T-MW8JQA4QBE8S, and this task's allowance is reconstructed by the agent from pull request evidence only.
