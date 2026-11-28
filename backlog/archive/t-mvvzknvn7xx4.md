---
id: T-MVVZKNVN7XX4
title: S2 — preregistration, application questions and freeze
type: RS
kind: feature
status: DONE
owner: agent
stream: implement
points: 5
depends_on: [T-MVVZKNIS2F01]
unblock: { kind: build, effort: hard }
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: S2-FREEZE
    done: true
    covers: behaviour-test
    text: "Same canonical inventory/seed produces identical registered allocation and freeze (RA4 permits 40–45 recent and 20–15 classic); duplicate/overlapping source section, post-freeze mutation, study/probe index mixing, an unauthorized ninth pilot question, or a thirteenth from any book fail; RA2 permits ninth/tenth questions for reallocated slots and RA3 allows recorded same-era capacity transfers up to twelve; RA4 adds recorded classic-to-recent transfers down to fifteen classic."
    check: {command: "node --test tests/design-map-depth-freeze.test.mjs", expected_exit: 0}
  - id: S2-QUESTIONS
    done: true
    text: "Sixty application questions plus ten probes cite seeded canonical section IDs/spans/hashes with source-backed atomic facts, section-only author inputs and pre-answer freeze; missing source support, leaked cards/index hits or arm metadata fail."
    check: {command: 'node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S2', expected_exit: 0}
  - id: S2-CALIBRATE
    done: true
    text: "Eight rubric anchors are reconciled with the delegated reviewer before any S3 answer; reviewer family differs from judge, and the signed reconciliation hash is in the final registration; a missing or unsigned reconciliation fails."
    check: {command: 'node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S2 --calibration', expected_exit: 0}
  - id: S2-REG
    done: true
    covers: docs-updated
    text: "Initial registration precedes canonical-section sampling/authoring; final source/index/question hashes and calibration precede signed supervisor go/no-go and S3; option-B arms, probe retrieval, coverage reporting, seeds, budgets, exclusions and unchanged decision boundaries are explicit."
    check: {command: "node docs/research/design-map-depth/verify.mjs --public --unit S2", expected_exit: 0}
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes the whole suite; PR body records ci-ok run ID, head SHA and result."
    check: {command: "npm test", expected_exit: 0}
  - id: AC-PRIVACY
    done: true
    text: "Public changes contain no private source or study payload; private/public verifier checks the export allowlist."
    check: {command: "node --test tests/scan.test.mjs", expected_exit: 0}
actuals: { model: gpt-6-astra, harness: codex, session: 01a19611-7927-71e3-804e-e0305f47776a, usage: { input: 182621, cache_read: 39076864, output: 68204 } }
---

## Current reconciliation (2026-11-01)

The operator requested reconciliation after the whole-library corpus landed. Corpus
PR #1013 merged at `77d7efc282de3d33ca3349c267ae4bb37eca4b03`; final-head run
41290521872 attempt 2 and post-merge run 41293126992 passed, including explicit `ci-ok`.
Corpus completion preserves its source-quality flags and does not close S1's strict
canonical evidence criterion.

The separate signed S2 supervisor record has verdict **GO** and SHA-256
`a3f344acaa89069d72bf60d92378d363312a26dcd3cf2cd35f61dfb87eed2424`.
All five sealed files and 88 packet-evidence files verify, with zero mismatches;
final registration and calibration bindings agree. The supervisor accepted the ten
seeded targets and retained review caveats without a re-freeze. Earlier supervisor-pending
text below, including the canonical-v5 verifier's label, is historical evidence.
The signed record remains private and immutable.

Baseline re-verification is satisfied by the retained #1000 verification: final-head
run 41275916028 and post-merge run 41277061711 passed, and frozen recovery bytes match.
S1/S2 implementation landed in #1010: head
`73d9ed61e10bedd1c5fa5d29c0a0e31ffa468a91`, final-head run 41282244799 and
post-merge run 41283349773 passed. No source, question, key, annotation, registration,
calibration or verifier bytes are changed by this reconciliation.

Closure here is conditional on this reconciliation PR's final-head `ci-ok`; the local
AC-SUITE mark stays unset until that hosted result is recorded in the PR body.
The signed GO explicitly leaves S3 dispatch unauthorized. T-MVVZKO245SHR retains the
current headroom, frozen allowance/budget and explicit network-dispatch requirements.
The ten-answer opening proposal is not authorized, no credit cap is set, and no new
research/model calls or consolidation are performed.

## S2 completion (historical: local checkpoint before supervisor reconciliation)

Authoring, separate annotation, the question freeze and the new calibration are
complete. The seeded ten-question supervisor packet is ready; the route is `ops`.
No S3 answers or treatment judgments were made, and no new Claude calls occurred.
No push, pull request, merge or installed-copy update is authorized by this result.

- Study counts in frozen source order: 9/9/1/8/9/0/12/4/0/8; 44 recent and 16 classic.
- Probes: five per source, ten total. All 70 drafts are retained and frozen.
- Author families: Claude 45 (historical), Beam 18, GPT 7.
- Author launches: Claude 70 (historical), Reflection 46, Codex nine; 125 total.
  Two evidenced local startup failures are uncharged, leaving 123 charged author
  attempts. This continuation made 26 Reflection and five Codex author calls.
- Separate annotation: 43 Reflection launches, 38 answered and five failed;
  all 2,466 source-assigned card entries for the eight represented sources inspected.
  Parent review records nine accepted and five rejected witness dispositions plus
  six explicit per-card coverage corrections; raw outputs remain unchanged.
- Tags: nine card-sufficient and 51 section-only; recent 5/39, classic 4/12.
- Shared accounting: 143/145 additional attempts used, two remaining. Empty failed
  transports remain charged; annotation did not add an attempt allowance.
- New I1 rejections: one author attempt and one annotation attempt, both discarded.
  The annotation tool result reported interruption; no valid output was accepted.
  No three-consecutive-violation stop occurred. Absolute prevention remains deferred.
- New calibration: one Beam judge call and one fresh isolated Codex reviewer call,
  after the question freeze. Agreement 8/8; disagreements zero. Both transcripts,
  session separation, native isolation and the signed reconciliation are sealed.

The packet retains one source-quality review item for the supervisor. It does not
change the frozen source or silently replace the question. Baseline status remains
provisional, and signed supervisor go/no-go remains required before S3.

### Local acceptance status

- [x] S2-FREEZE: deterministic allocation/refusal fixtures and final private freeze pass.
- [x] S2-QUESTIONS: 60 study questions plus ten probes, exact support and full annotations verified.
- [x] S2-CALIBRATE: fresh Beam/GPT 8/8 agreement, signed hash and independent transcripts verified.
- [x] S2-REG: prospective registrations, final hashes and supervisor packet verified; launch stays gated.
- [ ] AC-SUITE: CI unavailable; suite-green remains unmarked and pending.
- [x] AC-PRIVACY: repository scan and strict aggregate export checks pass; private material stays outside Git.

## Evidence (local, pre-CI)

- `bin/orbit test affected` selects fifteen files; the final selection is rerun after
  the last repository change. `node --test --test-concurrency=1 <listed files>`:
  512/513 pass. The only failure is the pre-existing static scanner false positive
  tracked by T-MVWYZZWNE2GZ, which remains DEFERRED and outside this unit.
- `node --test tests/design-map-depth-beam.test.mjs tests/design-map-depth-freeze.test.mjs`:
  60/60 pass, including retry accounting, failed-turn replay, isolation, mutation,
  source-family pins and independent calibration checks.
- `node --test tests/scan.test.mjs`: 4/4 pass. The whole continuation's additions
  also undergo the private identifier/source-shingle scan before final commit.
- `node docs/research/design-map-depth/verify.mjs --public --unit S2`: public-verified.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S2`:
  private-verified, 60 questions, ten probes, calibration verified, supervisor pending.
  For verifier commands, `STUDY` denotes the active private run root, as documented.
- The same private command with `--calibration`: calibration-verified, 8/8, zero disagreements.
- Private annotation preflight, native replay, accounting checkpoint build and
  independent verification pass. Supervisor packet contains ten seeded targets.
- `node ops/backlog_cli.mjs lint` and `git diff --check`: pass. No shell file changed;
  the affected static checks also passed ShellCheck and zsh parsing.

Evidence hashes:

- Question freeze: `a26c50751df1b0e634f3f440896e52423f534abc3e7ff699a3547a819655a501`.
- Annotation evidence: `115cdffd88139fe666c570cce99333ad2312b31eff32488a48d0b22bf2d3100f`.
- Calibration return: `e87949507fce472bb87e57811021fd1504ef8df56bcc5347e46a82b6aaefff7a`.
- Accounting checkpoint seal: `db9d3e8f6cf2a757aca43c1ee4b1f2ce76720af700ba72ad67fe60328478f2f1`.
- Shared go/no-go packet: `6e8104c971bb7ac9eddd393f4933411b023e82f6092a5094cade991858dbac8c`.
- Shared packet seal: `4828656d4b5c0e813f0f367b00c932a9c7ce49058e4c44366e07b808c0892335`.

Found work: T-MVX0D1M5ZR8L records the load-sensitive fixture readiness failure
observed in an earlier affected run; its isolated and serial reruns pass, but the
underlying reliability investigation remains DEFERRED. BF-MVWY0PMQAGD9 remains
DEFERRED for absolute tool prevention. T-MVWYZZWNE2GZ remains DEFERRED unchanged.

The supervisor consumes the shared go/no-go packet, ten seeded question/source
checks, all registrations, source/index hashes, 70 frozen questions and atomic
keys, separate annotations, attempt ledgers and the new calibration. Only a signed
supervisor decision plus baseline re-verification can authorize the next S3 unit.
Its registered answer/judgment budgets and decision rules remain unchanged.


## Author retry accounting (2026-11-01, prospective amendment)

Agent decision (2026-11-01, yolo): authoring transport/schema retries draw from RA1's author-attempt ceiling (145), not a separate 10% allowance; local launch failures where no provider request was made (e.g. Codex start-up failures) are logged but don't consume attempts. The feasibility guard still stops when the remaining attempts can't fill the remaining slots at the observed yield. The 10% rule continues to govern S3 answers and judgments. Why: the 10% rule was designed for fixed-count answer and judgment records, while authoring already has its own frozen attempt ceiling. Alternatives: keep the 10% cap for authoring (rejected: it stalls a unit with ample attempt budget); remove all retry limits (rejected: uncontrolled cost).

The author accounting amendment was committed prospectively as `1d186ae7`.
The two local startup failures are retained with an exact-hash disposition;
unknown failures remain charged. Author retries no longer consume the separate
answer/judgment retry counter. The freeze tooling now accepts the registered
author families and keeps the old calibration immutable; current calibration
requires independent Beam/GPT transcripts bound to the preceding question freeze.
Focused synthetic tests pass 58/58, including transcript mutation and disagreement
stops. These tooling fixes do not authorize S3 or mark unfinished study criteria.

## I1 result (2026-11-01, historical)

Agent decision (2026-11-01, yolo): enforce tool-free Beam calls (Mirror isolation boundary I1): every call adds `--approval-mode approve` (in exec mode approvals fail rather than prompt, so tools needing approval are refused) and `--max-iterations 1` (one model turn, no tool loop), runs from the empty `$STUDY/mirror-scratch`, and after each call the adapter inspects the Mirror session record. Any executed tool marks the attempt protocol-violating: its output is discarded, it counts against the attempt allowance, and the event is logged. Attempt 87's draft is excluded on this basis. Why: Mirror is agentic, and `--approval-mode auto` allowed a shell and Python call despite the prompt; flags plus post-call verification make the no-tools rule enforceable. Alternatives: prompt-only instruction (rejected: already failed once); drop Beam (rejected: the operator chose Beam for bulk text).

The operator resolved the previous protocol route. Historical attempt and call records remain immutable; the I1 disposition references their hashes. More than three consecutive I1 violations stops further calls.

I1 was committed prospectively as `042454a4`. Four new Reflection calls used the
required approval/iteration flags, the empty scratch directory, the pinned host,
and read-only native session inspection. Every one recorded one assistant/request,
zero tools and no compaction. Native replay of the historical excluded attempt
confirms the detector recognizes its tool request and execution evidence.

Three new Codex launches occurred: two failed locally before session creation due
to app-server initialization permissions; one fresh tool-disabled fallback completed.
The successful fallback follows two Beam failures for its slot, including excluded
attempt 87. The local startup failures remain recorded and charged. No Claude calls
occurred. Subsequent calls used the approved execution path while retaining the child
isolation settings.

The run stops at attempt 94: its response is malformed JSON. Transport/schema retries
are now 7/7, including the earlier supervisor disposition and both local startup
failures. A sentinel invocation proves the next attempt is refused before either
provider callback; no next launch exists. This is an allowance stop, not an I1 stop.

Agent decision (2026-11-01, yolo): retain both local startup failures in the immutable attempt and retry accounting, and route the exhausted allowance instead of refunding them. Why: the registered cross-provider retry rule has no automatic refund for local startup errors. Alternatives: remove the failed launches (rejected: erases evidence); increase or reinterpret the ceiling locally (rejected: changes the registered allowance without prospective operator disposition).

Retained: 55/70, comprising 40 recent, 15 classic and zero probes. Allocation remains
44 recent / 16 classic / ten probes, with five per probe source. The remaining fifteen
slots are four recent, one classic and ten probes. Author families are Claude 45,
Beam eight and GPT two. Cumulative launches: 94 (Claude 70 historical, Reflection 20,
Codex four), with 71/145 RA1 attempts used and 74 remaining. One new mechanically
accepted draft was rejected during scenario review; its bytes are preserved.

**I1 rejection count: zero new attempts.** The one historical tool-violating draft
remains excluded. No tool execution was observed in the four I1 calls.

Checkpoint packet SHA-256: `0d2a655f3ae6e7e6493be0fb926a9aa93767a3be6f27736cd936e666dfc09b69`.
Checkpoint seal SHA-256: `361fc9e1e66d0e5c8d98c83d6ead7d39184e68c4d7c95ed83ea8ff7c9df5221c`.

### Local criterion status

- [ ] S2-FREEZE: deterministic allocation/mutation fixtures pass; final freeze pending.
- [ ] S2-QUESTIONS: 55 reviewed drafts; fifteen slots and annotation pending.
- [ ] S2-CALIBRATE: new Beam/GPT calibration pending; no new calibration call made.
- [ ] S2-REG: prospective I1 committed; final hashes and supervisor go/no-go pending.
- [ ] AC-SUITE: CI unavailable; suite-green remains unmarked.
- [x] AC-PRIVACY: private payloads remain outside Git; aggregate/hash exports only.

Found work: BF-MVWY0PMQAGD9 remains DEFERRED because absolute tool-execution
prevention is stronger than I1's detection/discard boundary. Its remaining scope
is updated. T-MVWYZZWNE2GZ is DEFERRED for the pre-existing static scanner false
positive on an unannotated regular-expression match; no CI-red claim is made.

The next S2 unit consumes the sealed I1 checkpoint, 94 immutable attempts, 55 retained
drafts, native session snapshots, scenario dispositions and all prior registrations.
It requires prospective retry-allowance disposition before making another author call.
Annotation, question freeze, Beam/GPT calibration and the ten-question go/no-go packet
remain unfinished. S3 remains gated; this checkpoint is not a go/no-go packet.

## Evidence (local, pre-CI)

- `node --test tests/design-map-depth-beam.test.mjs tests/mirror-adapter.test.mjs`:
  39/39 pass before adding the two final replay/disposition fixtures. An initial
  sandboxed run lacked process visibility; the approved rerun passes all tests.
- `node --test tests/design-map-depth-beam.test.mjs tests/design-map-depth-freeze.test.mjs`:
  final focused run passes 50/50. Fixtures cover exact flags, a native tool execution,
  clean native single-turn JSON, missing telemetry, non-Reflection abort, the fourth
  consecutive violation, read-only database access and exact-hash disposition.
- `bin/orbit test affected` selected fifteen files. The full affected run plus
  `tests/scan.test.mjs` passes 504/505 before the two final fixtures. Its only failure
  is the unchanged regex line tracked in T-MVWYZZWNE2GZ. The final rerun is retained
  with local evidence; this known failure remains pending and is not suite-green.
- Private checkpoint build and independent verification pass: original seals,
  new prompt/output hashes, exact support, native I1 records, isolated Codex output,
  scenario review, private file permissions and the retry refusal all replay.
- Strict private S2, private calibration and public S2 verifiers each exit 1, as
  expected for incomplete questions, annotation, freeze and current calibration.
- Repository privacy scan passes. The complete-resume private identifier/source-shingle
  scan passes with zero hits; backlog lint passes for 718 files.
- No full-suite run, PR, push, merge or final-head CI evidence is claimed.

## RA5 protocol checkpoint (2026-11-01, historical)

The supervisor's false-refusal disposition is recorded verbatim below and committed
as `0ac363a4`. That old route is resolved. No new provider call was made during this
resume. Attempt 87 is a completed provider attempt, with valid schema and exact
source support, but its draft is not usable under the no-tools protocol.

Read-only replay of the native records confirms two Reflection requests, one shell
tool invocation and its completed result. That tool wrote source material into a
temporary file and invoked Python without isolated mode. Both requests used the
pinned Reflection model, with no compaction. This is an actual protocol violation,
not another false classification of source wording. The original detector had
stopped before checking native usage; the fixed detector now reaches the existing
single-inference guard and refuses the response. The combined regression covers
this ordering and verifies that a later call remains blocked.

The temporary file's bytes exactly matched the recorded tool write. It was moved
into the mode-0700 private checkpoint and set to mode 0600. Native record snapshots,
command hash, original attempt/output hashes and the recovery disposition are sealed.
The old attempt, call and checkpoint files remain unchanged and verify independently.
No provider substitution, consent change, guard override or relaxation is applied.

Agent decision (2026-11-01, yolo): record the supervisor-dispositioned attempt as completed but unusable, account for one additional transport/schema retry, and stop on the confirmed native tool execution. Why: the supervisor expressly retains protocol stops, and fixing a classifier cannot undo an executed tool or make a prompt-only restriction enforceable. Alternatives: retain the draft because its support strings match (rejected: does not satisfy the no-tools boundary); launch another attempt immediately (rejected: repeats a known unenforced protocol boundary before disposition).

Counts are unchanged: 52 retained (39 recent, 13 classic, zero probes), 18 missing.
Allocation remains 44 recent / 16 classic / 10 probes. By frozen source position,
allocation/retained pairs are 9/9, 9/9, 1/1, 8/8, 9/9, 0/0, 12/9, 4/4, 0/0, 8/3;
the two probes are 5/0 and 5/0. Author families: Claude 45, Beam 6, GPT 1.
Author attempts: Claude 70 historical, Reflection 16, Codex 1; total 87, with
64/145 RA1 attempts used and 81 remaining. The disposition adds one retry to the
historical three: 4/7. No next attempt was launched. No new Claude calls occurred.
The native extra request is preserved in usage, not presented as a new author slot.

Protocol packet SHA-256: `23ea023c2419bfec5c4a49252d16f3a66efc1b2e87cca8bd136711083dedf42f`.
Protocol seal SHA-256: `9fbb0dd0e8f802844f6e65570a575f02855991196e68845d1008359ed22897dd`.

### Local criterion status

- [ ] S2-FREEZE: allocation and mutation fixtures pass; the final freeze is pending.
- [ ] S2-QUESTIONS: 52 reviewed drafts remain; 18 slots and annotation are pending.
- [ ] S2-CALIBRATE: Beam/GPT calibration is pending; historical evidence is insufficient.
- [ ] S2-REG: RA1–RA5 remain registered; final hashes and supervisor go/no-go are pending.
- [ ] AC-SUITE: CI unavailable; suite-green remains unmarked.
- [x] AC-PRIVACY: staged source-shingle/identifier scan and repository scan pass.

Found work: BF-MVWY0PMQAGD9, DEFERRED under the test-reliability cutoff, specifies an
enforced no-tools boundary or fail-before-transmission behavior. It grants no study
calls or protocol changes. This task routes the separate protocol clash to product.

The next S2 unit consumes both sealed checkpoints, the explicit supervisor disposition,
87 immutable attempts, 52 retained drafts, RA1–RA5 registration and the new native
protocol evidence. It needs supervisor disposition and an enforceable launch boundary.
Annotation, question freeze, new calibration and the ten-question go/no-go packet are
unfinished. The protocol checkpoint is not the go/no-go packet; S3 remains gated.

## Evidence (local, pre-CI)

- `node --test tests/design-map-depth-beam.test.mjs tests/design-map-depth-freeze.test.mjs`:
  44/44 pass, including valid JSON plus multiple native requests and later-call refusal.
- Private protocol checkpoint builder and independent `--verify`: pass; replay validates
  native records, original output/support hashes, old seals and the new checkpoint seal.
- Strict private S2, private calibration and public S2 verification: each exits 1, as
  expected for unfinished authoring, annotation, freeze and current calibration.
- `node ops/backlog_cli.mjs lint`: 717 task files pass after preserving the verbatim
  decisions as single paragraphs required by the decision linter.
- Staged and complete-resume private source-shingle/identifier scans: zero hits.
- Native usage audit: 16 Reflection launches, 17 requests, no unknown usage; only
  attempt 87 has multiple requests. No attempt 88 exists.
- `bin/orbit test affected` selected eleven files; those plus `tests/scan.test.mjs`
  ran with `node --test`: 402/413 passed. Eleven process-containment failures came
  from sandbox denial of `/bin/ps` in backlog checks and their nested affected-test
  fixture. All study tests and the repository privacy scan passed. This is local
  environment evidence, not a CI-red product failure. A rerun with the required
  process visibility passes 413/413, exit zero.
- Final `bin/orbit test affected` followed by `node --test` over its eleven listed
  files plus `tests/scan.test.mjs`: 413/413 pass with process visibility enabled.
  The selected files are `backlog-lint`, `design-map-depth-beam`,
  `design-map-depth-final`, `design-map-depth-freeze`, `design-map-depth-section-index`,
  `design-map-depth-source`, `design-map-depth-substitution`, `operator-docs`,
  `ops-test-affected`, `review-inventory` and `test-affected` (all under `tests/`,
  with suffix `.test.mjs`). No process-containment behavior was weakened.
- No new provider usage or reported cost; no full-suite run or CI evidence is claimed.

## Supervisor disposition (2026-11-01)

Agent decision (2026-11-01, yolo): the attempt blocked by the adapter's misclassification of "rate limit" wording in a successful draft is treated as a completed provider attempt; the draft is retained if it passes the normal mechanical, support and review checks, otherwise the slot proceeds to its next attempt as a transport/schema retry under the 10% rule. Why: no provider refusal occurred, and the classifier bug is fixed and tested. Alternatives: discard the draft and charge a full attempt (rejected: penalizes a correct draft for a tooling bug); re-run without recording (rejected: hides the event).

Agent decision (2026-11-01, yolo): a defect in this unit's own tooling, once fixed with a regression test, doesn't require a supervisor stop: record it in the task file and continue. Stops remain for genuine provider refusals or quota limits, a non-Reflection host, protocol or rule clashes, and the feasibility guard. Why: avoids round-trips for self-correctable bugs while keeping every safety stop. Alternatives: stop on every tooling defect (rejected: slow, with no added safety); auto-resolve all stops (rejected: removes supervisor control of protocol issues).

The previous false-classification route is cleared by the supervisor's instruction.
Original attempt and call records remain immutable.

## RA5 resumed result (2026-11-01, historical)

The operator's consent resolution was verified, and the pinned Beam adapter was committed
as `5e9d488a`. Sixteen Reflection calls ran from the empty mode-0700 scratch directory,
with the Reflection host checked from each launch record before transmission. One fresh,
tool-disabled Codex fallback followed two failed Beam drafts for its slot. No new
Claude calls were made. All seventy historical attempts and 45 retained drafts remain
unchanged. New runtime files contain generic implementation and fixture tests only.

The run stopped at attempt 87 on a local guard refusal. Mirror actually returned exit
zero and a schema-valid JSON draft; the local detector incorrectly matched rate-limit
wording inside that source-derived draft. This was **not an observed provider quota or
rate refusal**. The detector now treats successful JSON as data and checks provider
failure diagnostics separately; a regression fixture covers this case. The original
blocked attempt and call record remain immutable. Under the repository's guard-refusal
rule, no attempt 88 was launched and no guard override or reclassification was applied.
The supervisor must disposition the sealed checkpoint before authoring resumes.

Agent decision (2026-11-01, yolo): preserve the false-refusal checkpoint and route it to the supervisor after fixing the classifier, without relaunching or accepting the blocked draft. Why: the repository requires stopping at a guard refusal, and immutable evidence must not be rewritten. Alternatives: clear the blocked record locally (rejected: bypasses the checkpoint); resend the same section (rejected: consumes a new call and violates the no-reuse rule).

Agent decision (2026-11-01, yolo): include the historical interrupted call in the seven-call transport/schema retry allowance across providers. Why: RA5 preserves the allowance instead of resetting it at the provider switch. Alternatives: count only new Reflection failures (rejected: drops historical usage); count exact-support failures as transport retries (rejected: confuses content validation with transport/schema failure).

| Manifest position | Era | Allocation | Retained |
| --- | --- | ---: | ---: |
| 1 | recent | 9 | 9 |
| 2 | recent | 9 | 9 |
| 3 | recent | 1 | 1 |
| 4 | recent | 8 | 8 |
| 5 | recent | 9 | 9 |
| 6 | recent | 0 | 0 |
| 7 | classic | 12 | 9 |
| 8 | classic | 4 | 4 |
| 9 | classic | 0 | 0 |
| 10 | recent | 8 | 3 |
| Probe 1 | probe | 5 | 0 |
| Probe 2 | probe | 5 | 0 |

RA4's sealed capacity transfers now allocate 44 recent / 16 classic / 10 probes.
Retained: 52 (39 recent, 13 classic, zero probes); 18 remain. Author-family split:
Claude 45, Beam 6, GPT 1. Cumulative attempts: Claude 70 historical, Reflection 16,
Codex 1; 87 total, 64/145 under RA1, 81 remaining. Transport/schema retries: 3/7.
Four new mechanically accepted drafts failed separate scenario/support review; their
original bytes and rejection reasons are preserved. The blocked draft is not retained.

### Local criterion status

- [ ] S2-FREEZE: deterministic allocation and mutation fixtures pass; final freeze pending.
- [ ] S2-QUESTIONS: 52 reviewed drafts; 18 missing; annotation pending.
- [ ] S2-CALIBRATE: new Beam/GPT calibration pending; historical 8/8 is not current evidence.
- [ ] S2-REG: RA1–RA5 seals verify; final question/calibration hashes and go/no-go pending.
- [ ] AC-SUITE: CI unavailable; suite-green remains unmarked.
- [x] AC-PRIVACY: only generic code, synthetic fixtures, aggregates, hashes and verdicts enter Git.

Checkpoint packet SHA-256: `8295f1d0244730dfd3d907a67675c4c7360e32eabc2bac9c4f5c373d91d74216`.
Checkpoint seal SHA-256: `7384ad90da258e528823c2508f6e8b8285ec3bb05baf98bd13e84524f2d46d15`.

No separate found work: the classifier defect is fixed within this task. The next S2
session consumes the sealed 87 attempts, 52 retained drafts, RA1–RA5 registrations,
RA4 transfer chain, original refusal and read-only diagnostic. It needs supervisor
checkpoint disposition before any further provider call. Annotation, final freeze,
Beam/GPT calibration and the seeded ten-question supervisor go/no-go packet remain
unfinished. This checkpoint is not a go/no-go packet; S3 remains gated.

## Evidence (local, pre-CI)

- Reflection scratch preflight: ready, no problems; directory empty and mode 0700.
- Private resume checkpoint builder and independent `--verify`: replay all prompt/output
  hashes, exact support for mechanically accepted drafts, original seals, provider/model
  pins, scratch launch paths, complete card inventory and private mode-0600 permissions.
- Strict private S2 and calibration verification refuse the incomplete RA5 checkpoint;
  historical Claude calibration cannot satisfy the new pairing. Public completion remains
  pending. No final annotation, freeze or go/no-go pass is claimed.
- `node --test tests/design-map-depth-beam.test.mjs tests/design-map-depth-freeze.test.mjs`:
  adapter/fallback, cross-provider retry accounting, false-refusal regression, historical
  calibration refusal and existing allocation tests pass.
- Initial affected run: 405/408 pass; three coverage-inventory failures identified missing
  mappings and an unstaged new runtime file. Those were corrected; all three targeted
  regressions pass. The corrected affected run passes 412/412, exit zero.
- Final affected command: `node --test tests/backlog-lint.test.mjs tests/design-map-depth-beam.test.mjs tests/design-map-depth-final.test.mjs tests/design-map-depth-freeze.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs tests/scan.test.mjs`.
- Private identifier/source-shingle scan of all additions since the resume base: zero hits.
  Backlog lint passes for 716 files; `git diff --check` is clean.
- Native usage evidence: sixteen Reflection calls, at most three per rolling minute,
  136,264 input tokens including cache reads and 85,358 output tokens. Cost remains unknown.
  The diagnostic reads the already completed blocked session; it makes no new provider call.
- No full-suite run, final-head CI or suite-green evidence is claimed. Local commits only.

## RA5 consent resolution (2026-11-01, historical)


The operator resolved Mirror consent by trusting this task worktree and the empty
private scratch directory. Read-only preflight passes; the scratch directory is empty
and mode 0700. Every Beam call will use that scratch directory and verify the
Reflection host from its launch record before transmission. No trust settings were
changed by this session. RA5 remains registered before resumed authoring.

## RA5 result (2026-11-01, historical)

RA5 was committed as `7111bb63` before any model call. It records the operator's provider
decision verbatim, excludes further Claude/Anthropic calls, pins Beam author/judge through
Reflection and Codex answerer/reviewer/fallback, retains all 45 existing drafts, registers
S4 author-family sensitivity, and requires new eight-anchor calibration. RA1–RA4 ceilings
and allocation rules remain unchanged. The previous provider-authorization route was
removed in that commit; this checkpoint records a distinct local consent blocker.

Mirror's read-only preflight found the task worktree is not a trusted directory. Its
adapter requires the operator to open Mirror interactively in that directory once.
Per the repository's guard-refusal rule, no trust file was changed, no alternate launch
path was attempted, and no provider call was made. The Beam study-call adapter and its
fixture tests remain pending; implementation stopped at the access guard.

The RA4 checkpoint replays and verifies unchanged. Private RA5 registration, preflight,
per-question author provenance and access checkpoint are sealed. All 45 retained drafts
have their original launch family/model recorded without modifying their bytes.

| Manifest position | Era | Allocation | Retained |
| --- | --- | ---: | ---: |
| 1 | recent | 8 | 8 |
| 2 | recent | 8 | 8 |
| 3 | recent | 1 | 1 |
| 4 | recent | 8 | 8 |
| 5 | recent | 9 | 8 |
| 6 | recent | 0 | 0 |
| 7 | classic | 12 | 7 |
| 8 | classic | 6 | 3 |
| 9 | classic | 1 | 0 |
| 10 | recent | 7 | 2 |
| Probe 1 | probe | 5 | 0 |
| Probe 2 | probe | 5 | 0 |

Allocated: 41 recent / 19 classic / 10 probes. Retained: 35 recent / 10 classic /
0 probes. Author-family split: Claude 45, Beam 0, GPT 0. Author attempts by provider:
Claude 70 historical, Reflection 0, Codex 0. RA1 usage remains 47/145, with 98 remaining.
New Beam/GPT calibration is pending; historical Claude/GPT calibration is 8/8 agreement.
No annotation, final freeze or supervisor go/no-go packet is claimed.

### Local criterion status

- [ ] S2-FREEZE: deterministic allocation/checkpoint replay passes; final freeze pending.
- [ ] S2-QUESTIONS: 45 retained, 25 missing; annotation and Beam adapter pending.
- [ ] S2-CALIBRATE: new Beam/GPT pairing pending; earlier 8/8 retained only as history.
- [ ] S2-REG: prospective RA1–RA5 registered; final hashes and supervisor packet pending.
- [ ] AC-SUITE: CI unavailable; suite-green remains unmarked.
- [x] AC-PRIVACY: public changes contain registration, aggregates, hashes and verdicts only.

RA5 registration SHA-256: `a46f44a5f2ebf0ad424ac23cd9ad22b72339a42dd9a1558b951b12d7dcbad401`.
RA5 checkpoint SHA-256: `cf3e3e49f70b4a9f6f45078f86bec16713da95df440dfa90207fc30e6e233690`.

No separate found work: the consent route blocks this task. The next S2 session consumes
RA1–RA5 seals, the unchanged seventy attempts and 45 drafts, per-question provenance,
RA4 allocation/cursor and complete card inventory. S3 remains gated. The private RA5
access checkpoint is not the requested supervisor go/no-go packet.

## Evidence (local, pre-CI)

- `node lib/mirror-adapter.mjs preflight --provider reflection --worktree .`: ready false,
  sole problem `consent` (untrusted directory). No network call.
- Existing private RA4 checkpoint `--verify`: pass, 70 attempts, 45 retained drafts,
  unchanged allocation and sealed bytes.
- RA5 private checkpoint seal verification: pass; 45 per-question provenance records;
  new private directory mode 0700 and files mode 0600.
- `./bin/orbit test affected`: ten files selected during work and after the final task edit.
- `node --test tests/backlog-lint.test.mjs tests/design-map-depth-final.test.mjs tests/design-map-depth-freeze.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs tests/scan.test.mjs`:
  398/398 pass, exit zero, with process-table access. The initial sandboxed run failed
  containment fixtures because `ps` was denied and was stopped before this successful rerun.
- Strict private and public S2 completion verifiers both return exit one, as expected for
  the incomplete checkpoint; neither is claimed as a completion pass.
- `node ops/backlog_cli.mjs lint`: passes for 716 task files. `git diff --check`: clean.
- No full-suite run, final-head CI or suite-green evidence is claimed. Local commits only.

## RA4 result (2026-11-01, historical)

RA4 was committed as `0f330992` before any resumed author call. Its verbatim decision
is in the registration. A sealed first transfer at attempt boundary seventy moves one
unfilled classic slot to the recent recipient at manifest position five. The allocation
is now 41 recent / 19 classic, with probes 5/5. The standing rule retains accepted draft
IDs, applies feasible RA3 same-era transfers first, then uses RA2's frozen recent order
with a persistent round-robin cursor, cap twelve and minimum fifteen classic.

Agent decision (2026-11-01, yolo): retain RA2's frozen recent recipient order and persist its round-robin cursor across RA4 transfers; apply feasible RA3 same-era transfers first. Why: preserves the registered ordering and avoids repeatedly favoring the first recipient. Alternatives: restart the cursor after each failure (rejected: defeats round robin); rank recipients by observed question quality (rejected: outcome-dependent allocation).

Automatic approval review rejected the external author command twice. After the first
rejection, the pinned provider registration and the shared specification's bounded
source-context exception were supplied as evidence. The second rejection still required
explicit trusted user authorization for private canonical sections to that destination.
No alternative execution path was attempted. A precise authorization question is pending.
No new provider call, headroom request, or attempt-seventy-one launch occurred.

| Manifest position | Era | RA4 allocation | Clean | Eligible total | Eligible unused | Retained drafts |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | recent | 8 | 56 | 28 | 22 | 8 |
| 2 | recent | 8 | 222 | 91 | 85 | 8 |
| 3 | recent | 1 | 67 | 0 | 0 | 1 |
| 4 | recent | 8 | 78 | 11 | 2 | 8 |
| 5 | recent | 9 | 126 | 123 | 115 | 8 |
| 6 | recent | 0 | 12 | 0 | 0 | 0 |
| 7 | classic | 12 | 88 | 53 | 41 | 7 |
| 8 | classic | 6 | 81 | 12 | 3 | 3 |
| 9 | classic | 1 | 19 | 1 | 1 | 0 |
| 10 | recent | 7 | 57 | 29 | 26 | 2 |
| Probe 1 | probe | 5 | 125 | 104 | 104 | 0 |
| Probe 2 | probe | 5 | 48 | 36 | 36 | 0 |

Attempts remain 47/145 under RA1, 98 remaining; seventy cumulative. Retained drafts
remain 45: 35 recent, ten classic, zero probes. Tags: card-sufficient 0, section-only 0,
unannotated 45. No final annotation pass, question freeze or go/no-go packet is claimed.
Calibration remains 8/8. Known author cost remains USD 2.6547878000000007; the original
interrupted call and independent reviewer cost remain unknown.

### Local criterion status

- [ ] S2-FREEZE: allocation, floor, cap, determinism and mutation tests pass; final freeze pending.
- [ ] S2-QUESTIONS: 45 retained drafts; 25 missing; final annotation pending.
- [x] S2-CALIBRATE: signed independent reconciliation verifies 8/8, unchanged.
- [ ] S2-REG: prospective RA1–RA4 seals verify; final question/tag hashes and supervisor packet pending.
- [ ] AC-SUITE: CI unavailable; suite-green remains unmarked.
- [x] AC-PRIVACY: public changes contain generic implementation, counts, hashes and verdicts only.

- RA4 registration SHA-256: `eccc1fd18a0f28e60ca4bad4337043a42ed971e6c3116f1b6a8fb6e41f8bb3a7`.
- Access checkpoint SHA-256: `7e4bbd084684b918a355a5cf9019deed3f89a6d5a2e64b544fd95bdca47ec57b`.
- Checkpoint freeze SHA-256: `430b23d23d55932352f47614b217da01a146535dec7f2d98cdcdb1ba86b5c0bc`.

No separate found work was minted: this is the current task's access route. The resumed
S2 consumes the sealed RA4 allocation/cursor, original seventy attempts, 45 reviewed drafts,
complete frozen card inventory, pre-screen and preserved calibration. S3 remains gated.
The public pilot export remains historical and incomplete.

## RA4 evidence (local, pre-CI)

- Prospective RA4 registration and sealed transfer replay pass; all original prompt/output
  hashes, accepted exact-support checks, RA1 eligibility and no-reuse checks pass.
- Observed-yield and source-capacity guards permit resumption at this checkpoint; the
  automatic approval review, rather than a study feasibility guard, prevents authoring.
- Private checkpoint build and independent `--verify` invocation pass; new private files
  are mode 0600 and the amendment directory is mode 0700.
- Calibration verifier passes: eight agreements, zero disagreements, GPT reviewer / Claude judge.
- `./bin/orbit test affected`: ten files selected during implementation and after the final task change.
- `node --test tests/backlog-lint.test.mjs tests/design-map-depth-final.test.mjs tests/design-map-depth-freeze.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`:
  394/394 pass, exit zero, with process access for containment fixtures.
- Focused freeze checks: 29/29 pass, including five new RA4 boundary tests.
- Private export scan of additions since the resume base: zero private identifier hits
  and zero twelve-word source-shingle hits.
- Strict private and public S2 completion each returns exit one as expected; the
  incomplete checkpoint is never accepted as a final freeze.
- `node ops/backlog_cli.mjs lint`: passes for 716 task files. `git diff --check`: clean.
- No full-suite run, final-head CI or suite-green evidence is claimed. Local commits only.

## RA3 result (2026-11-01, historical)

RA3 was committed as `3cb372a9` before any resumed author call. The initial transfer
at attempt boundary 63 moved one unfilled classic slot from position 8 to position 7,
raising its allocation to eleven. A second sealed automatic transfer after attempt 69
raised position 7 to twelve. Every call retained RA1's eligibility, cumulative observed-yield,
reported-cost and provider-headroom checks. Original prompts and failed outputs are intact.

Seven new attempts produced four reviewed drafts, one author rejection for an unsuitable
section, and two exact-source-support failures. The last failure exhausted recipient
capacity: position 8 has three drafts and three eligible unused sections for seven slots;
position 7 is already capped at twelve, and position 9 has only one eligible section.
Even perfect future yield gives 12 + 6 + 1 = 19 classic questions. Attempt 71 was refused
before headroom or provider access. RA3 does not authorize a thirteenth question or a
pre-screen/support relaxation, so this is a product route for a prospective amendment.

| Manifest position | Era | Current allocation | Clean | Eligible total | Eligible unused | Retained drafts |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | recent | 8 | 56 | 28 | 22 | 8 |
| 2 | recent | 8 | 222 | 91 | 85 | 8 |
| 3 | recent | 1 | 67 | 0 | 0 | 1 |
| 4 | recent | 8 | 78 | 11 | 2 | 8 |
| 5 | recent | 8 | 126 | 123 | 115 | 8 |
| 6 | recent | 0 | 12 | 0 | 0 | 0 |
| 7 | classic | 12 | 88 | 53 | 41 | 7 |
| 8 | classic | 7 | 81 | 12 | 3 | 3 |
| 9 | classic | 1 | 19 | 1 | 1 | 0 |
| 10 | recent | 7 | 57 | 29 | 26 | 2 |
| Probe 1 | probe | 5 | 125 | 104 | 104 | 0 |
| Probe 2 | probe | 5 | 48 | 36 | 36 | 0 |

Attempts: 47/145 under RA1, 98 remaining; 70 cumulative, seven under RA3. Cumulative
mechanical outcomes: 52 accepted, 16 support failures, one author rejection and one
historical interruption. Seven separately rejected drafts leave 45 reviewed provisional
drafts: 35 recent, ten classic and zero probes. Tags: card-sufficient 0, section-only 0,
unannotated 45. Known author cost is USD 2.6547878000000007; the historical interrupted
call and independent reviewer cost remain unknown. Calibration remains 8/8.

Agent decision (2026-11-01, yolo): stop before attempt 71 when RA3's same-era recipients reach their authorized capacity, preserve the failed sections as consumed, and route the one-slot shortage. Why: the cap of twelve leaves maximum classic capacity nineteen despite sufficient global attempt allowance. Alternatives: give position 7 a thirteenth question (rejected: exceeds RA3); recover failed drafts by normalizing quotations (rejected: loosens the registered exact-support check).

### Local criterion status

- [ ] S2-FREEZE: deterministic transfer/refusal and mutation tests pass; final question freeze
  remains pending because authoring cannot reach seventy questions.
- [ ] S2-QUESTIONS: 45 reviewed provisional drafts; 25 missing, annotation pending.
- [x] S2-CALIBRATE: original signed independent reconciliation verifies 8/8; hash unchanged.
- [ ] S2-REG: RA1–RA3 are prospective and sealed; final question/tag hashes, seeded
  ten-question packet and signed supervisor launch gate remain pending.
- [ ] AC-SUITE: CI unavailable; suite-green remains unmarked.
- [x] AC-PRIVACY: public changes contain only generic implementation, counts, hashes and verdicts.

The private checkpoint is `pilot/ra3/shortage-packet.json` under the active study root,
sealed by `pilot/ra3/checkpoint-freeze.json`. It is not a go/no-go packet. No final
annotation, question freeze or seeded ten-question spot-check is claimed.

- RA1 registration SHA-256: `3b5616e2492a5c9efb0977cc5b0dd1fee1076ab5e865a8761aea7c7fab57aae6`.
- RA2 registration SHA-256: `d4ea716db27c5b49b0c7f2396b9f460547c120ad0083e27816316de0edf3bfd3`.
- RA3 registration SHA-256: `9951769b63f76b239cfbcef4ef488b742086449e49601a5d9f29290faa81b304`.
- Shortage packet SHA-256: `a4a87cc9b36658c8091ab6d328f138506e4c27e350c09580dacf8c9d1b778da7`.
- Checkpoint freeze SHA-256: `38fba9a8ddc7cc2c1628a135998597c95559a5bc922106a9eb1e4ca5b76bf7ad`.

No separate found work was minted: this is the same task's protocol route. A resumed S2
consumes the 70 attempts, 45 reviewed drafts, both replayable RA3 transfers, frozen
pre-screen, complete card inventory and preserved 8/8 calibration after a prospective
supervisor decision. S3 consumes nothing yet and remains gated. The existing public pilot
export remains explicitly historical rather than claiming a completed pilot.

## RA3 evidence (local, pre-CI)

- RA3 registration committed before authoring; initial and standing-rule transfers replay
  at attempt boundaries 63 and 69 with sealed selections, attempts and rejection records.
- `node --test tests/design-map-depth-freeze.test.mjs`: 24/24 pass, including same-era
  transfers, retained draft IDs, larger/probe shortage refusal and cap-twelve exhaustion.
- Private RA3 checkpoint builder and independent replay invocation: pass all seventy
  prompt/output hashes, exact support for accepted drafts, RA1 eligibility, no reused new
  sections, per-call headroom, 45 scenario-review dispositions and complete card inventory.
- Sentinel headroom/provider callbacks confirm attempt 71 is refused at recipient capacity;
  no attempt-71 launch file exists. The cumulative observed-yield guard alone still passes.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S2 --calibration`:
  passes, 8/8 agreement, zero disagreements, GPT reviewer / Claude judge.
- `./bin/orbit test affected`: ten files selected during implementation and after the last
  implementation/task change.
- `node --test tests/backlog-lint.test.mjs tests/design-map-depth-final.test.mjs tests/design-map-depth-freeze.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`:
  both runs pass 389/389, exit 0, with process access for containment fixtures.
- `node --test tests/design-map-depth-freeze.test.mjs tests/scan.test.mjs`: 28/28 pass
  (24 focused tests and four generic privacy checks). The final additions also pass the
  generic scanner with zero hits.
- Private export scan of additions since the resume base: zero identifier hits and zero
  twelve-word source-shingle hits. All 57 new private artifacts have correct permissions.
- Strict private/public S2 completion each returns exit 1 as expected; neither accepts the
  incomplete checkpoint as a final freeze. No attempt-71 launch or final question file exists.
- `node ops/backlog_cli.mjs lint`: passes for 716 task files. `git diff --check`: clean.
- No full-suite run, final-head CI or suite-green evidence is claimed. Local commits only.


## RA2 result (2026-11-01, historical)

RA2 was committed as `e863357b` before authoring. It deterministically reallocates the
15 RA1 shortages within era, with unchanged 40/20 study totals and 5/5 probes. Runtime
allocation replay, exact support validation, provider headroom, dollar ceiling and cumulative
observed-yield checks were active. The original selection, RA1 screen and old attempts remain
sealed. No source text, prompt, quote or prior output was corrected retrospectively.

Authoring stopped before attempt 64 at the eligible-source feasibility gate. Four exact
support failures consumed four of book 8's twelve eligible sections, leaving eight unused
sections for nine allocated slots. Even perfect future yield gives only 10 + 8 + 1 = 19
classic questions under the cap of ten. The remaining global attempt allowance is sufficient;
source availability is the blocker. Supervisor protocol approval is needed before resumption.

| Manifest position | Era | RA2 allocation | Clean | Eligible total | Eligible remaining now | Retained drafts |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | recent | 8 | 56 | 28 | 22 | 8 |
| 2 | recent | 8 | 222 | 91 | 85 | 8 |
| 3 | recent | 1 | 67 | 0 | 0 | 1 |
| 4 | recent | 8 | 78 | 11 | 2 | 8 |
| 5 | recent | 8 | 126 | 123 | 115 | 8 |
| 6 | recent | 0 | 12 | 0 | 0 | 0 |
| 7 | classic | 10 | 88 | 53 | 43 | 6 |
| 8 | classic | 9 | 81 | 12 | 8 | 0 |
| 9 | classic | 1 | 19 | 1 | 1 | 0 |
| 10 | recent | 7 | 57 | 29 | 26 | 2 |
| Probe 1 | probe | 5 | 125 | 104 | 104 | 0 |
| Probe 2 | probe | 5 | 48 | 36 | 36 | 0 |

Attempts: 40/145 additional, 63 cumulative, 105 additional attempts unused. Of the new
calls, 35 passed mechanical support checks and five failed them. Separate scenario review
rejected six new drafts: two placeholder keys, one undefined formula-recall question, and
three ambiguous scenarios. With the historical rejection, 48 mechanically accepted attempts
leave 41 reviewed provisional drafts: 35 recent, six classic, zero probes. Cumulative failures
are 14 support failures and one historical interrupted call. Tags remain card-sufficient 0,
section-only 0, unannotated 41. No annotation pass or final question freeze is claimed.

The four book-8 failures are exact quotation mismatches; a diagnostic whitespace-normalized
comparison matches every fact quote in those four outputs. This diagnostic changes nothing:
normalization was not applied, failed drafts were not recovered, and the attempts/sections
remain consumed. Known author cost is USD 2.3850389000000005; the historical interrupted
call and independent reviewer cost remain unknown. Calibration still verifies 8/8.

Agent decision (2026-11-01, yolo): treat an exact-source-support failure as a rejected authored candidate and advance to the next eligible section in frozen seed order. Why: the task requires source-backed keys and the next seeded candidate after a pre-answer rejection, and RA1 excludes previously attempted sections from its remaining frame. Alternatives: regenerate a failed section after seeing its support failure (rejected: revisits consumed candidates); normalize quotations (rejected: loosens the registered exact-support check).

Agent decision (2026-11-01, yolo): preserve drafted question IDs and redistribute only unfilled same-era slots in original slot order. Why: existing attempts remain replayable and no retained draft changes source. Alternatives: renumber all questions (rejected: breaks existing provenance); replace the original selection (rejected: destroys prospective evidence).

Agent decision (2026-11-01, yolo): prepare the supervisor target selector as seeded round robin across nonempty era/tag strata using purpose supervisor-spotcheck, but do not generate the ten-question packet from incomplete drafts. Why: it preserves the existing stratified-review pattern and requires a verified final freeze. Alternatives: spot-check provisional drafts as if complete (rejected: misstates readiness); choose targets by apparent quality (rejected: selection bias).

The annotation inventory now reconstructs all 2,949 frozen cards from the sealed S1
assignment audit (2,963 source memberships), retaining resolved aliases and shared cards.
A preliminary unsealed manifest-title inventory omitted aliases; it is preserved privately
as rejected preparation evidence. No tags were assigned from it. Final sealing and replay
now reject reduced inventories and verify the original calibration transcript signature.

### Local criterion status

- [ ] S2-FREEZE: amended selection, caps, mutation/refusal and seeded-target tests pass;
  final question freeze remains blocked by incomplete authoring.
- [ ] S2-QUESTIONS: 41 reviewed provisional drafts; 29 missing, annotation pending.
- [x] S2-CALIBRATE: original independent reconciliation verifies 8/8; unchanged hash.
- [ ] S2-REG: prospective RA1/RA2 and allocation hashes verified; final question hashes,
  ten-question packet and signed supervisor gate pending.
- [ ] AC-SUITE: CI unavailable; suite-green remains unmarked.
- [x] AC-PRIVACY: generic scan and private export scan pass; public additions contain only
  generic implementation, counts, hashes and verdicts.

The sealed private shortage packet is `pilot/ra2/shortage-packet.json` under the active
study root, with `pilot/ra2/checkpoint-freeze.json`. This is **not** a go/no-go packet.

- RA2 registration SHA-256: `d4ea716db27c5b49b0c7f2396b9f460547c120ad0083e27816316de0edf3bfd3`.
- RA1 registration SHA-256: `3b5616e2492a5c9efb0977cc5b0dd1fee1076ab5e865a8761aea7c7fab57aae6`.
- Shortage packet SHA-256: `1aaacfc1304ef7ce087b194f38e28006564f800a10c8c8b327090a1dde3dc5e3`.
- Checkpoint freeze SHA-256: `439b9264a19e84de84d4c4cdd1061219a16299e55d4f5a3e0561a79879124ad4`.

No separate found work was minted: this is the task's protocol route, and inventory
completeness was corrected within this task. A resumed S2 consumes the sealed allocation,
63 attempts, 41 reviewed drafts, all failed/rejected outputs, full card inventory and 8/8
calibration after a prospective supervisor decision. S3 consumes nothing yet and remains gated.
The existing public pilot JSON remains explicitly historical; this section records the current
RA2 checkpoint without presenting incomplete evidence as a final pilot export.

## RA2 evidence (local, pre-CI)

- `./bin/orbit test affected`: ten files selected during implementation and final checking.
- `node --test tests/backlog-lint.test.mjs tests/design-map-depth-final.test.mjs tests/design-map-depth-freeze.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`:
  385/385 pass, exit 0, with process access for containment fixtures. The initial sandboxed
  run failed process-containment fixtures because process inspection/signalling was denied;
  the same affected selection passed after process access was granted.
- `node --test tests/design-map-depth-freeze.test.mjs`: 20/20 pass, including RA2 allocation,
  retained-ID/era preservation, observed-yield boundary, source exhaustion, unauthorized caps,
  deterministic targets and complete source-assignment inventory.
- `node --test tests/scan.test.mjs`: 4/4 pass.
- Private checkpoint builder/replay: passes all 63 prompt/output hashes, accepted exact
  support checks, 40 eligible distinct new sections, 41 scenario-review dispositions,
  complete card inventory, registration/allocation seals and shortage arithmetic.
- Refusal replay with sentinel headroom/provider callbacks: stops at source availability
  before either callback; no attempt-64 launch record exists. Observed-yield gate alone passes.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S2 --calibration`:
  passes 8/8 agreement, zero disagreements, GPT reviewer / Claude judge.
- Strict private/public S2 completion remains rejected; no final freeze or completed export exists.
- Private export scan of additions since the resume base: zero identifier hits and zero
  source-shingle hits. `node ops/backlog_cli.mjs lint` and `git diff --check` pass.
- No full-suite run, final-head CI or suite-green evidence is claimed. Local commits only.

## RA1 result (2026-11-01, historical)

RA1 was committed as `ba44d17f` before applying the pre-screen or launching any further
author. The deterministic pre-screen is complete over the unchanged seeded clean frame.
Three books cannot fill their quotas, even assuming every eligible remaining section yields
an accepted question. Stop at this source-availability gate; the supervisor decides.

The canonical metadata uses example/other types based on block presence. Applying the
registered type filter literally excludes thin examples and sections typed other. No semantic
reclassification, source substitution, quota reduction or new author call was performed.
The pinned E5 tokenizer recounted all 979 canonical bodies, excluding the generated provenance
heading and envelope; all 979 body hashes and tokenizer pins match their canonical records.
The private report retains every remaining candidate and skip reason in original seed order.

| Manifest position | Clean | Eligible total | Eligible remaining | Drafts/quota | Shortfall |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 56 | 28 | 24 | 6/6 | 0 |
| 2 | 222 | 91 | 89 | 5/6 | 0 |
| 3 | 67 | 0 | 0 | 1/6 | 5 |
| 4 | 78 | 11 | 11 | 0/6 | 0 |
| 5 | 126 | 123 | 123 | 0/6 | 0 |
| 6 | 12 | 0 | 0 | 0/5 | 5 |
| 7 | 88 | 53 | 53 | 0/7 | 0 |
| 8 | 81 | 12 | 12 | 0/7 | 0 |
| 9 | 19 | 1 | 1 | 0/6 | 5 |
| 10 | 57 | 29 | 29 | 0/5 | 0 |
| Probe 1 | 125 | 104 | 104 | 0/5 | 0 |
| Probe 2 | 48 | 36 | 36 | 0/5 | 0 |

Prior attempts: 23 (13 mechanically accepted, nine source-support failures, one interrupted).
RA1 attempts: 0/145. Retained provisional drafts: 12 (12 recent, zero classic, zero probe).
Tag split: card-sufficient 0, section-only 0, unannotated 12. These drafts remain subject to
review and annotation; retention is not a final question-quality or tag claim. The observed-yield
guard permits resumption numerically, but cannot overcome the per-source section shortage.
Known author cost remains USD 0.7989289000000002; no additional provider cost was incurred.

Agent decision (2026-11-01, yolo): apply RA1 to the frozen canonical section types without reclassification and stop before another author call when three source quotas are infeasible. Why: RA1 explicitly delegates exhausted eligible-source decisions to the supervisor, and all three shortages persist even at perfect author yield. Alternatives: infer richer semantic types (rejected: changes the deterministic registered pre-screen); spend calls on other books first (rejected: cannot complete the fixed quota and spends budget after a known blocker).

### Local criterion status

- [ ] S2-FREEZE: deterministic selection and negative-case tests pass; actual question freeze pending.
- [ ] S2-QUESTIONS: 12 provisional drafts; 58 missing, annotation and final source review pending.
- [x] S2-CALIBRATE: preserved independent reconciliation verifies 8/8, GPT reviewer / Claude judge.
- [ ] S2-REG: prospective initial registration and RA1 committed; final hashes and signed gate pending.
- [ ] AC-SUITE: CI unavailable; suite-green remains unmarked.
- [x] AC-PRIVACY: public changes contain only generic logic, counts, hashes and verdicts; checks below.

The private shortage packet is `pilot/ra1/shortage-packet.json` under the active study root;
`pilot/ra1/pre-screen.json` records the full ordered dispositions, and
`pilot/ra1/evidence-freeze.json` seals the report, recount, canonical inputs and preserved evidence.
This is a shortage packet, not the requested completed ten-question go/no-go packet. No question
freeze, seeded ten-question spot-check, final annotation or supervisor launch approval is claimed.

- RA1 registration SHA-256: `3b5616e2492a5c9efb0977cc5b0dd1fee1076ab5e865a8761aea7c7fab57aae6`.
- Shortage packet SHA-256: `b923583976dcc3b5c251cdfdb4c8fec33065203922db3dc9a19a6a33b0a73657`.
- RA1 evidence-freeze file SHA-256: `fe15afbb58985752009c04b2f8d425cab0f175ac6a0e3bb13776a12ee961eea7`.

No separate found work: the section-type interpretation is this task's supervisor protocol
route. The supervisor consumes RA1, the shortage packet and ordered dispositions. A resumed S2
consumes the original selection, 23 attempts, 12 retained drafts and 8/8 calibration after a
prospective supervisor decision. S3 consumes nothing from this checkpoint and remains gated.
The existing author executor remains fail-closed at its historical allowance; no invocation or
partial switch to a larger runtime allowance was made after the source gate failed.

## RA1 evidence (local, pre-CI)

- RA1 committed before recount/pre-screen; zero additional author launches.
- Offline private screen: all 979 canonical body hashes and pinned-tokenizer settings verified;
  registered tokenizer recounted all bodies; three shortages, 15 aggregate unfillable slots.
- Private S2 calibration verifier: passes, 8/8 agreement, zero disagreements.
- `node --test tests/design-map-depth-freeze.test.mjs tests/scan.test.mjs`: passes 16/16
  (12 selection/freeze/pre-screen tests and four generic privacy tests).
- RA1 seal and ordered-disposition replay: passes; 12 sources, 979 bodies, three short sources,
  15 unfillable slots, zero new launches. Exact evidence hashes are recorded above.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S2 --checkpoint`:
  passes the preserved historical checkpoint, 23 attempts and 12 provisional drafts.
- Strict private S2 verification: expected exit 1; incomplete evidence remains rejected.
- Private export scan of every addition since the resume base: passes, zero identifier and
  zero 12-word source-shingle hits.
- `node ops/backlog_cli.mjs lint`: passes, 716 task files. `git diff --check`: passes.
- `./bin/orbit test affected`: initial, implementation and final selections are the same ten
  files. `node --test tests/backlog-lint.test.mjs tests/design-map-depth-final.test.mjs tests/design-map-depth-freeze.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`:
  passes 377/377, exit 0, with process access for containment fixtures.
- Public S2 checkpoint verifier: passes, explicitly without checking private evidence. Strict
  public S2 verification: expected exit 1. The public pilot export remains the historical
  pre-RA1 checkpoint; the current RA1 evidence hashes and disposition are recorded here.
- No full-suite run or CI evidence claimed; suite-green remains pending.

## S2 blocked authoring checkpoint (2026-11-01)

The two original blockers are resolved and their decisions are preserved below. Initial
registration was committed before sampling as `932d3ceb`; provisional baseline pins remain
unchanged and must be re-verified at merge. The seeded selection has 60 study slots (40 recent,
20 classic), ten probe slots (5/5), and 909 reserves. No source spans overlap in that selection.

Authoring stopped incomplete after 23 launches: 13 mechanically accepted drafts, nine exact
source-support failures and one interrupted call. Separate scenario review rejected one
accepted draft because its key was a placeholder, leaving 12 provisional drafts. In final
manifest order the per-book draft counts are 6/5/1/0/0/0/0/0/0/0; all 12 are recent, zero are
classic. Both probe sources have zero drafts. No final questions or tags exist: card-sufficient
0, section-only 0, unannotated provisional drafts 12. Known author cost is USD 0.7989289000000002;
the interrupted author call and Codex review have unknown cost.

The support checker rejected quotation strings that did not occur byte-for-byte in canonical
source bodies, including PDF line wrapping. Original prompts, responses and failed attempts
are retained. The serial background loop completed two further failed calls and launched one
interrupted call after the seven-spare feasibility boundary became impossible. This is a
recorded stop-latency deviation, not successful compliance. The 77 total-call ceiling was not
reached. The implementation now refuses the first next call whenever remaining attempts cannot
fill the fixed quota; regression tests cover that boundary. No retrospective quote normalization,
source change, question-count reduction or budget expansion was applied.

Agent decision (2026-11-01, yolo): stop S2 incomplete and preserve the authoring checkpoint when the registered allowance cannot fill all 70 slots. Why: after 23 launches only 54 attempts remain for 58 missing drafts, and the protocol forbids expanding the allowance silently. Alternatives: normalize failed support quotations retrospectively (rejected: changes the frozen support validation and does not recover consumed duplicate attempts); increase the call allowance (rejected: requires a prospective supervisor budget decision).

The eight-anchor packet was reviewed by a fresh, isolated Codex session using only the packet
and rubric. Agreement is 8/8, disagreements 0. The original review events, session identity,
GPT reviewer family, Claude judge family, attestation, independent labels and reconciliation
are retained. Its hash is in registration. This completes calibration evidence, not live-judge
reliability or supervisor sign-off.

### Local criterion status

- [ ] S2-FREEZE: deterministic allocation, negative cases and synthetic seal checks pass;
  the actual pilot freeze is pending because authoring is incomplete.
- [ ] S2-QUESTIONS: 12 provisional drafts, zero completed/frozen questions; annotation pending.
- [x] S2-CALIBRATE: independent eight-anchor reconciliation verified, 8/8 agreement, registration hash recorded.
- [ ] S2-REG: initial registration and sampling boundary verified; final hashes and supervisor gate pending.
- [ ] AC-SUITE: pending; CI unavailable, no suite-green claim.
- [x] AC-PRIVACY: generic scan 4/4 and private staged-export check pass (zero identifier or shingle hits).

No supervisor go/no-go packet is claimed or produced. No S3 harness, answering or judging
was run. S2 resumption consumes the immutable selection, attempt/checkpoint seals and signed
calibration after a prospective supervisor decision; S3 consumes nothing until S2 finishes
and the baseline and supervisor gates are resolved. No separate found work was minted: the
early author-feasibility guard belongs to this task and was fixed here.

## Historical checkpoint evidence (local, pre-CI)

- Initial `./bin/orbit test affected`: nine inherited test files selected.
- `node --test tests/design-map-depth-freeze.test.mjs`: 11/11 focused tests pass.
- Private S1 verifier with `--allow-pending-baseline`: passes; 2,949 cards, 1,346 study
  sections and 233 probe sections; baseline and CI remain pending.
- Private S2 verifier with `--checkpoint`: passes incomplete checkpoint replay (23 attempts,
  12 provisional drafts); does not claim completion.
- Private S2 verifier with `--calibration`: passes, 8/8 agreement, GPT reviewer / Claude judge.
- Public S2 verifier with `--checkpoint`: passes and explicitly says private evidence not checked.
- Strict private/public S2 verification: expected exit 1; incomplete evidence is not accepted.
- `freeze.mjs draft` refuses incomplete authoring; `author.mjs` refuses the next call at the
  allowance gate before headroom/provider invocation. Launch count remains 23.
- `node --test tests/scan.test.mjs`: passes 4/4. Private staged-export privacy verifier:
  passes, zero identifier hits and zero 12-word source-shingle hits.
- First broader affected run: 373/376. The old S1-only assertion and missing transitive
  test-routing rows were corrected. Focused source/freeze rerun passes 78/78; both routing
  regression checks pass 2/2. These are task integration fixes, not unrelated found work.
- Final `./bin/orbit test affected` selects ten files. The full rerun passes 376/376, exit 0:
  `node --test tests/backlog-lint.test.mjs tests/design-map-depth-final.test.mjs tests/design-map-depth-freeze.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`.
  This is local affected evidence only; final-head CI and suite-green remain pending.
- `node ops/backlog_cli.mjs lint`: passes, 716 task files. `git diff --check`: passes.

## S2 resumed (2026-11-01)

Agent decision (2026-11-01, yolo): the independent reviewer is a fresh, isolated Codex (GPT-family) session, because the baseline pins Claude as judge and the reviewer must be a different model family; the reviewer session is separate from the question-author and answering sessions, and both families are recorded in calibration and every packet. Why: satisfies the different-family rule with the pinned judge unchanged. Alternatives: Claude as reviewer (rejected: same family as the judge); swap the judge (rejected: changes the pinned baseline).

Agent decision (2026-11-01, yolo): with two probe sources, cap probe questions at 5 per source (10 in total) instead of 4. Why: the 4-per-source cap was written for 3–4 probe sources to spread questions; 5/5 keeps the 10-question probe and the spread. Alternatives: 8 probe questions (rejected: shrinks the probe); add a PDF probe source (rejected: those failed the layer-1 gates).

Both prior routes are resolved. Initial registration is committed before sampling;
provisional pins remain subject to merge verification. The historical checkpoint below
records the earlier stop and is superseded by this resumption.

## S2 pre-registration checkpoint (2026-11-01, historical)

Stopped before registration, sampling or authoring under the dispatch's protocol-contradiction
rule. No provider calls, questions, tags, freeze or calibration packet were produced.
The requested tasks-branch merge is complete; S1's completed task remains unchanged.

### Supervisor decisions (verbatim)

- Agent decision (2026-11-01, yolo): use provisional baseline pins from PR #1000's final head (SHA given in the dispatch note below) because CI is billing-blocked and #1000 can't merge; record the head SHA, re-verify the pins at merge, and re-register before any S3 answer if they differ. Why: #1000's content is final and only CI is missing; waiting would idle the study. Alternatives: wait for the merge (rejected: idle for an unknown period); invent pins (rejected: unverifiable).
- S3 stays gated on PR #1000 merging, or on explicit operator approval.

Provisional baseline head: `a25f57a9a3684e6c9e64aaacf3558ed819be3df4`.
At that exact head, `docs/research/design-map-retest/recovery.json` records
`model_plan.answer = codex / gpt-6.1-sol / high` and
`model_plan.judge = claude / claude-sonnet-5-5 / high`.
The accompanying `docs/research/design-map-retest.md` explicitly confirms the sealed
launches and says the earlier delegated Claude review did not use a different family.
This is a verified conflict with S2-CALIBRATE and the dispatch's requested Claude reviewer,
not a reason to infer that the judge was Codex from older review metadata.

The supervisor must authorize a different-family reviewer or a prospective judge-pin
amendment. Neither was silently substituted. The latest dispatch specifies two probe
sources, whereas this task still specifies ten probes over three or four sources and
at most four per source. Confirm a prospective 5/5 exception or provide another eligible
source before committing the registration. No source payload was inspected or selected.

### Local criterion status and hand-off

- [ ] S2-FREEZE: pending; implementation and sampling have not started.
- [ ] S2-QUESTIONS: pending; zero questions from every book and probe source, zero recent
  and zero classic; card-sufficient/section-only counts both zero (no annotation).
- [ ] S2-CALIBRATE: blocked on reviewer-family resolution; no calibration packet exists.
- [ ] S2-REG: blocked before initial registration; no valid registration is claimed.
- [ ] AC-SUITE: pending; CI unavailable, no local suite-green claim.
- [x] AC-PRIVACY: local scan passes 4/4; no private study payload added.

Next execution resumes S2 from the unchanged S1 hand-off after the supervisor's protocol
decision. S3 consumes nothing from this checkpoint and remains gated. No separate found
work was minted: both open questions concern this task's existing registration contract.

## Historical evidence (local, pre-CI)

- `git merge --no-edit chore/design-map-depth-tasks`: passed; four S2–S5 task files merged.
- `git show a25f57a9a3684e6c9e64aaacf3558ed819be3df4:docs/research/design-map-retest.md`
  and the same head's `docs/research/design-map-retest/recovery.json`: verified the actual
  answer/judge pins above; no network or provider calls.
- `./bin/orbit test affected`: initial and final selections returned the same nine test files.
- `node --test tests/backlog-lint.test.mjs tests/design-map-depth-final.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`:
  passed 365/365 with process access, exit 0. This is local affected evidence only, not suite-green.
- `node --test tests/scan.test.mjs`: passed 4/4, exit 0.
- `node ops/backlog_cli.mjs lint`: passed, 716 task files. `git diff --check`: passed.
- Initial affected-test execution was not green: the decision record was initially line-wrapped
  incompatibly with lint (corrected), and sandbox process-table/signal restrictions failed
  containment fixtures. Rerun with process access; no production code changed.

## What and why

Preregister the pilot, author 60 application questions plus ten probes without treatment leakage, calibrate the rubric, and seal selection/evidence before answers. Obtain the signed supervisor feasibility decision before S3 can start.

## Dispatch note and dependencies

**Study base (S0-prep):** `~/.local/share/orbit/studies/design-map-depth-20261031`.
**Active v5 run:** bind `export STUDY="$HOME/.local/share/orbit/studies/design-map-depth-20261031/canonical-v5"`
to S1’s handed-off root before private checks; verify its v5 manifest and seal. This private directory lives
outside every checkout. Historical anchoring attempts remain untouched in their prior roots; never point
v5 verifiers at them or overwrite their evidence. A different active root must be recorded in dispatch.

After S1 (T-MVVZKNIS2F01), require verified S0 pins, S1 per-source canonical-layer quality gates, generated source spot-check packets (supervisor review is part of S2’s launch gate) and frozen study/probe indexes, author headroom and one budgeted independent calibration turn. Signed calibration and supervisor go/no-go are external evidence.

Shared source: v5 plan `~/.claude/jobs/08e5de28/tmp/v5/plan-v5.md` (2026-10-31), especially
Common specification and evidence contract, this unit, Measurement specification, and Risks and
traceability. Source notes: `~/.claude/plans/design-map-retrieval-rework-sources.md`.
Shared rules below are copied for self-contained dispatch. Cross-unit contracts describe
hand-offs; implement only this unit’s owned outputs. No dispatch or merge authority is granted.

## Unit specification

**RS / feature / 5 / Codex; depends_on S1**, author headroom and one budgeted independent calibration turn. Implement `R/sample.mjs`, `R/freeze.mjs` (pilot mode only), `tests/design-map-depth-freeze.test.mjs`; commit `registration.md` **before sampling/authoring**, with canonical inventory and both index hashes, allocation, budgets, descriptive retrieval coverage and unchanged analysis methods. Then private `pilot/{questions.jsonl,selection.json,freeze.json}` and `authoring/` transcripts; public registration/question hashes. Freeze the isolated-author call allowance from the common contract before authoring; never batch multiple source sections into one author context to fit the old turn cap.

Allocate recent questions 6/6/6/6/6/5/5 and classics 7/7/6 in frozen manifest order. Rank eligible canonical section IDs within books using the fixed seed; one question per distinct section, skipping overlapping source spans/procedures with recorded reasons. Each isolated authoring session sees only its selected canonical section and the common scenario rubric, never other sections, cards, indexes, arm descriptions, retrieved hits or results. It writes an application scenario and source-backed key, never a treatment answer. A separate annotator compares frozen draft keys with the unchanged source-book card inventory to assign tags under the Measurement specification; this is content-sufficiency annotation, never a card-to-source anchoring prerequisite. Reject cloze, quotations, trivia and ambiguous scenarios before answers; use the next seeded candidate. Do not enforce a tag quota by inventing section-only facts. Seed-select one section per probe question from S1’s canonical probe-section inventory, round-robin across 3–4 frozen sources: 4/3/3 or 3/3/2/2, at most four per source. The selected source section supplies the question/key only; at execution compare closed-book with the top-2 sections retrieved by the same question query from the separate probe index. No probe cards or oracle section injection. Seal probe sections/facts and unused S5/P reserves; implement no follow-on modes. After authoring and calibration, commit final registration hashes, then obtain a signed supervisor go/no-go: per-source layer-1 quality reports and signed source spot-check packets, both index freezes, and a seeded ten-question spot check for realism, source-backed keys and ambiguity. No S3 harness work begins before go. No-go records reasons and requires corrected, refrozen pre-exposure evidence and renewed review.

## Inputs, outputs and schema ownership

`R=docs/research/design-map-depth`; `R/...` paths are checkout-relative. New research scripts,
flags, tests and evidence artifacts are **proposed** until the owning implementation lands.
Acceptance commands are contracts to implement at the stated paths, not existing CLI claims.

Own pilot selection/question/fact provenance, calibration reconciliation and freeze records using S1 v2 closed schemas. Seal canonical source inventory, study/probe index/config hashes, registration commits, questions, keys, tags, probe facts and unused reserves. Implement pilot mode only; S5/P modes are not this task.

## Shared specification and evidence contract (v5)

Paths are **proposed**, checkout-relative unless prefixed `$STUDY` or `$PRODUCT`. `$STUDY` is operator-supplied, private and outside Git; the explicit S0-prep instruction records the study base in each task’s dispatch-note section; v5 commands use the separate active run root there. `$PRODUCT` identifies the private product checkout. `R=docs/research/design-map-depth`; commands spell it out.

**Public:** `R/registration.md`, `R/baseline.json`, `R/schema.json`, `R/README.md`, scripts named below, `R/public/{sources,pilot,sizing,confirmation,audit,progressive}.json`, and `docs/research/design-map-depth.md`. Public records contain aggregates, hashes, model/config versions and verdicts; no source titles, filenames, local paths, text, questions, keys, answers, raw codes or reviewer transcripts. Use synthetic fixtures under `tests/fixtures/design-map-depth/`; register new runtime files in `tests/fixtures/review-coverage.json`. Index public documents in `docs/README.md` with backlinks.

**Private:** `$STUDY/{originals,converted,canonical,section-index,probe-index,repairs,map,authoring,pilot,confirmation,progressive,audit,review}`; `$STUDY/manifest.json`, `section-inventory.jsonl`, `quality.json`, `budget.json`, `events.jsonl`, `freeze.json`. `baseline.json` copies the verified S0 model/rubric/delegation pins and public CI evidence; never embeds private baseline payloads. Make directories mode 0700 and evidence files 0600. No private artifacts in CI uploads or PR attachments. Provider payloads may contain source material only to pinned author/answer/judge/reviewer providers; Jev receives the question and existing card fields for card ranking, and only the frozen nonverbatim keyword descriptors specified below for section ranking; never source-section bodies, keys, titles, local paths or project-map material. Canonical corpus files and indexes remain private and local only; bounded transient source context to pinned study providers retains v4’s exception, extended to the explicitly authorized Codex structure-repair pass. No remote corpus hosting or distributed map is permitted.

**Version-2 study schemas** (retain version-1 historical replay separately) (`additionalProperties:false`, explicit nullable fields, UTF-8 JSON/JSONL):

| Record | Required fields and invariants |
|---|---|
| Manifest | `schema_version`, `study_id`, `baseline_sha`, `sources[]`; source: opaque `source_id`, private `original_path`, `original_sha256`, `converted_path`, `converted_sha256`, `edition`, audited `publication_date`, `date_evidence`, `earliest_procedure_date` or null, `era`, `domains[]`, `in_map`, converter name/version/arguments, `conversion_review`, `generated`, `verified[]`. Unknown dates are not silently classified. |
| Canonical section | `section_id`, source/edition identity, heading path, page/location ranges, source-span map, type, character/token counts, conversion/repair provenance, original/extracted/body/file hashes, `generated`, `verified[]`, size exception and eligibility/reason. See layer-1 profile. No card-to-section anchor record is required. |
| Section index | corpus role (`study` or `probe`), ordered section IDs/hashes, corpus/inventory/config digests, E5 model/tokenizer/prefix/pooling pins, BM25 analyzer/parameters, RRF/candidate-depth pins, reranker and descriptor hashes, vectors/postings and implementation hashes. Source sets must be disjoint. |
| Question | `qid`, `stage`, `source_id`, `section_ids[]`, `era`, `domains[]`, `difficulty` (1–3), `procedure_type`, scenario, decision request (combined maximum 2,000 Unicode characters), key, acceptable alternatives, `facts[]`, `tag`, author/session provenance, review status. Fact: `fact_id`, proposition, `kind: step\|prerequisite\|exception`, required boolean, supporting canonical section ID/span/hash, acceptable equivalents. Tags: `card-sufficient\|section-only`; probe tag is null because no card exists. |
| Retrieval | `qid`, query/hash, map/config/model digests, ordered hit codes/card hashes/section hashes, leg ranks, actual reranker, fallback/unscored counts, token counts, context hashes. Separate card and section legs, with index role/hash, ordered top-2 section IDs/hashes, descriptors, per-leg ranks/scores and transport evidence. Same card hit list, preview bytes and full-card bytes in arms 2/3. Probes have null card fields but real probe-index retrieval records; authored-from IDs are evaluation-only, never retrieval filters. |
| Retrieval coverage | `qid`, authored-from section ID/hash, required fact IDs, top-2 retrieved section IDs/hashes, per-fact support status and supporting retrieved span/hash (or null), assessor provenance, covered/required counts, fraction and all-required-covered flag. Missing annotation is unresolved, never silently zero. This is descriptive, never a continuation gate. |
| Answer | `qid`, private arm, opaque `answer_id`, attempt, session ID, model/effort/settings, prompt/context hashes, status, response, `needed_context` boolean, missing-context reason, timestamps, latency, input/cache/output/unique-context tokens, reported USD or null. |
| Judgment/review | opaque `answer_id`, question/key hashes, judge/rubric version, label, per-fact `present\|absent\|contradicted`, unsupported claims, rationale, calibration ID, session/model; review adds delegation reference, reviewer family (different from judge family), sealed packet hash, independent label and adjudication reason. Arm mapping lives separately. |

S1 implements common schema/hash/privacy verification. S1–S4 implement pilot modes only; S5 and P add their own freeze/verifier modes on dispatch. Study and probe inventories have stable source/section IDs, heading paths, source spans, hashes, eligibility and exclusion reasons. Old anchors remain historical evidence only; no v5 eligibility, ranking or authoring depends on them. `verify.mjs --public --unit Sx` checks structure, provenance and arithmetic; `--private "$STUDY" --unit Sx` additionally recomputes public tables from sealed private evidence. Public-only success must say **private evidence not checked**. Missing private evidence, tampering, unknown enums and incomplete required rows fail strict verification (exit 1); `--checkpoint` verifies an honestly incomplete record without declaring completion. Verifiers never invoke models or copy text to public output.

**Execution contract:** Card ranking uses production E5/RRF, cross-encoder and explicit Jev on the frozen map. Section ranking uses E5 + BM25/RRF and Jev via the section adapter below. Both require no fallback/unscored candidates and captured transport results. Query = scenario + decision request, constructed once and passed byte-identically to both indexes; no rewrites, authored-from section filters or target forcing. Freeze top-5 previews/top-2 cards once for arms 2/3, plus the independently retrieved top-2 canonical sections for arm 3. Return complete section bodies with contextual headers. Canonical sizing replaces the old 12k-character cropped-span rule; frozen size exceptions remain whole. Model-window overflow blocks before answering, never shrinks context or substitutes a hit. Each answer runs isolated, without keys/tools/MCP/repository instructions; P permits only its registered source tool.

**Freeze:** normalize converted text once to LF; retain original bytes. Canonical JSON sorts object keys recursively, preserves array order and uses no insignificant whitespace. Hash files with SHA-256; aggregate hash is SHA-256 of canonical sorted `[relative_path, byte_length, sha256]` tuples. Exclude the aggregate’s own file. Seal original/extracted/canonical inventories, quality rules/reports, repairs, card snapshot and both section-index/config hashes in S1, registration commit plus question/key/tag hashes in S2, retrieval/context/order hashes before S3’s first answer, and raw answers before judging. Freeze judgments and review packets separately. Changed bytes invalidate dependent stages; no quiet re-freeze after exposure.

**Randomness:** root seed `design-map-depth-20261031`; rank candidates by SHA-256 of canonical `[seed, stage, purpose, id]`, bytewise ascending, ID tie-break. Separate purposes `sample`, `order`, `judge`, `review`, `bootstrap`, `source-spotcheck`; stage names prevent S5/P reusing S2 order. For bootstrap draws, map SHA-256 of `[seed,stage,"bootstrap",replicate,draw]` to an integer modulo the sampling-frame size; freeze frame order. Save every order. Model seed is pinned if supported; otherwise record unsupported, never promise deterministic model outputs.

**Costs/stops:** S0/S1/S6 make no additional question-author/answer/judge calls. S1 may make Codex structure-repair calls only on mechanically flagged failures: one proposal plus one retry for an invalid proposal per flagged section, with the failure inventory and total call ceiling frozen before the first repair; no quality-driven retry loop. Record repair model/effort, prompts, tokens, cost (unknown if unavailable) and headroom separately within the 24-hour unit ceiling. Index construction uses local E5 and makes no Jev calls; live reranking belongs to S3/S5/P. S2 authoring: propose 70 isolated section-only author turns plus at most 7 additional attempts for rejected pre-answer questions or transport/schema failures, and one short delegated calibration turn; S3: 200 completed answers and 200 completed judgments (≤ 220 attempts each), and one review packet; S5: `2n` completed answers and judgments (≤ 2.2n attempts each), `n≤200`, plus n isolated author turns with at most floor(0.10n) additional pre-answer author attempts and one packet; P: 120 completed answers and judgments (≤132 attempts each), 60 isolated author turns plus at most 6 additional pre-answer author attempts, one packet. These proposed author ceilings replace v4’s 14/20/12 batched-turn caps because each session may now see only one distinct section; all author attempts, including rejected drafts, count. Freeze the exact author allowance, provider headroom and dollar budget in the stage registration before dispatch; this plan revision executes no calls. Stop incomplete if the allowance cannot fill the fixed quota. Answer/judge ceilings and retry rules are unchanged. Each packet allows at most four delegated review turns. Proposed supplementary ceilings: USD 20 reported provider cost per S2/S3/P, USD 40 S5, and USD 2 retrieval per study stage. Unknown Codex dollar cost stays unknown; call ceilings still bind. Pin prices/budget before execution; increases require a new prospective decision.

S0 verifies current headroom CLI forms, including proposed `orbit chain headroom --json --provider codex` / `--provider claude`, for every pinned provider; check before each batch and call. Save decisions privately. Pin an independent reviewer from a different model family than the judge; Claude is suitable only if that condition holds. Record both families in calibration and each packet. No unregistered provider substitution. Use the baseline’s timeout, bounded at 180 seconds per answer/judge call. For a ceiling of C completed records, permit at most C + floor(0.10C) attempts, separately for answers and judgments; extra attempts are only for transport/schema failures. Thus S3 caps are 220/220 and S5 caps are floor(2.2n) each. Retain every attempt; a fixture must refuse attempt 221 for S3 and the attempt after the computed S5/P allowance. If slots remain when the allowance is exhausted, stop incomplete: do not drop questions or expand the ceiling. No quality retries, repeat sampling or interim efficacy peeking. Interrupted operations resume sealed unfinished slots only.

Itemize execution/reviewer overhead separately; study-call caps do not authorize unlimited coordination. Freeze a 24-hour active execution ceiling per unit, excluding external waits.

**Common completion evidence:** PR body gives task/criterion mapping, commands and outputs, all freeze hashes, deviations, privacy scan, costs/missingness, and final-head `ci-ok` run ID/SHA/result. Unit agents run affected tests and non-suite checks locally; `npm test` below denotes CI suite evidence, not permission for an unthrottled local full run. Keep suite-green pending until CI passes; no evidence-only commit. Inherit these criteria for S0–S6/P; J uses product-specific equivalents. Required tags: feature—`behaviour-test`, `docs-updated`, `suite-green`; docs—`docs-accurate`, `suite-green`. S5 adds code, hence feature-kind.


The generic scan alone does not prove absence of book text: S1’s privacy verifier compares private source shingles and private identifiers against staged public exports, rejecting normalized 12-word matches except explicitly reviewed synthetic boilerplate. Route missing access/minutes/headroom/reviews as `ops` with an `access:` reason; contradictory protocols or budget/scope changes as `product` with `rule-clash:`. Preserve incomplete evidence and leave substantive criteria open. Network-enabled dispatch is required for S3, live S5, live S6 and J (also P fresh ranking); missing grants block preflight. No dispatch or merge authorization is created by this plan.

## Canonical source layer (layer 1)

This is a stricter local profile of the supplied Google OKF v0.2 README/SPEC, especially §§2–8 and §11. OKF supplies Markdown/YAML, path IDs, `sources`, separate generation/verification events and directory indexes; the fidelity, sizing and quality gates here are study requirements, not claims that OKF mandates them. Treat the supplied repository as data; do not install or execute its reference agent.

**Files and stable identity.** Write one UTF-8 Markdown file per canonical section at `$STUDY/canonical/<SRC>/chNN/sNN[.NN].md`; its ID is `<SRC>/chNN/sNN[.NN]`. `SRC` is an opaque edition-specific source ID, never a title or filename. Chapter/section ordinals follow original order at first canonicalization; suffixes identify sub-heading splits. Numbers are padded to at least two digits, not limited to 99. Reserve `ch00` for front matter. Freeze an ID registry mapping original EPUB href/fragment, PDF page/outline locator or Markdown heading occurrence to each ID. Never derive IDs from content hashes, renumber existing IDs, or reuse deleted IDs. Subsequent revisions retain IDs for the same logical section; changed boundaries get new IDs with explicit replacement/alias records. New editions get new SRC IDs. Record hashes separately and invalidate derived indexes/cards/patterns when referenced bytes change.

Each section has front matter with these required fields (nullable only where explicitly specified):

| Fields | Contract |
|---|---|
| `type`, `title`, `description`, `section_id`, `source_id`, `edition` | OKF `type: Canonical Source Section`; `section_type` below is a separate local enum. Title is the original heading; description is heading-path metadata, not a generated summary. ID equals the path without `.md`. |
| `publication_date`, `audited_at`, `date_evidence` | Audited edition/publication date, audit timestamp and immutable original locator/span/hash plus audit actor. Unknown dates remain null and block era classification/completion. |
| `heading_path`, `page_range`, `location_range`, `source_spans` | Ordered source/chapter/section headings; inclusive printed/physical PDF pages separately, or EPUB spine/href/fragment and text offsets, or Markdown line/character ranges. Irrelevant page/location fields are explicit nulls. Reconstructable source spans account for every copied block. |
| `section_type` | Exactly `procedure`, `concept`, `example`, `checklist`, `table`, `code` or `other`; mixed sections use their dominant type with block types in the inventory. |
| `char_count`, `token_count`, `tokenizer` | Unicode code-point and token counts of the exact retrieval payload (context line + body, excluding front matter); pinned tokenizer name/version/hash and special-token policy. Also record source-only counts for coverage. |
| `conversion`, `hashes`, `repair_ids`, `size_exception` | Method, tool versions/arguments and rule hash; SHA-256 of original, raw extraction, canonical source-text projection and body. Full-file SHA lives in the inventory to avoid self-hashing. Repair IDs and exception are explicit empty/null when absent. |
| `sources`, `generated`, `verified` | OKF original-resource reference and stable source key; `generated: {by, at}`, `verified: [{by, at}]` with ISO timestamps and separate evidence references. Use `<tool>/<version>`, `process:<id>` or `human:<id>` actors honestly; mechanical checks never imply human review. |

**Faithful body.** Preserve verbatim wording, punctuation and source order. Keep list nesting/order, complete procedures, table rows/columns and code (including meaningful indentation) intact. Figures retain caption plus original alt text. If alt text is absent, a separately labelled editorial visual description may be recorded with its author/evidence; never pass it off as quoted text or silently manufacture facts. A figure that is necessary to understand a procedure and cannot be represented faithfully is flagged for review and is ineligible for question authoring until resolved. Footnotes resolve inline at their marker or as linked end notes in the same section; use end notes by default to preserve text order, with any relocation accounted for in the source-span map. Start the retrieval body with one metadata line `source › chapter › section`; mark that line as generated metadata, excluded from fidelity/coverage numerators. Headers, editorial alt text and other duplicated metadata cannot inflate coverage. Never summarize, correct prose, discard inconvenient paragraphs or fill extraction gaps with model wording.

**Sizing and tiny-section merge rule.** Target 300–3,000 tokens with the frozen tokenizer. Split a large section only at existing sub-headings, in source order, into the largest consecutive heading subtrees fitting 3,000 tokens. Never cut a list, procedure, table or code block, even across a misleading heading. A subtree below 300 tokens merges into its immediate parent's section in original order if the combined payload is at most 3,000 tokens and stays within the chapter; preserve the child heading and its original locator as an alias to the containing ID. Process deepest subtrees first, source-order ties, repeat to a fixed point. Do not duplicate parent and child text. If no legal merge/split exists, retain the complete section and record a typed exception (`atomic-oversize`, `no-subheading`, `tiny-no-merge`) with measured size, original block locators and a mechanically checkable reason. Exceptions remain in the canonical corpus and section index; question eligibility is recorded separately before sampling. The 3,000-token target does not authorize clipping retrieved exceptions.

**Input precedence and extraction.** Copy originals once into a new empty private run directory and hash them. EPUB uses native XHTML headings/blocks in OPF spine order, with navigation/TOC as the reference inventory. PDF uses outline plus `pdftohtml -xml` layout, retaining raw XML and `pdftotext -layout` evidence; map outline titles to existing page text rather than inserting duplicate wording. If outline structure is absent or incomplete, use the frozen A1 typography fallback: font size ≥1.2× the page's character-weighted modal body size, smaller-size modal tie, at most 140 characters/16 words, no terminal period; descending size then bold weight sets levels, capped at six. Record which rule produced every heading and unresolved location. Markdown keeps its existing text/headings as-is apart from LF normalization and canonical packaging. Preserve raw bytes and normalization maps. Python runs with `python3 -I`; reject symlinks, archive traversal and path escapes.

**Codex structure repair.** Only mechanically flagged heuristic failures enter a frozen repair queue (unmatched TOC heading, malformed list/table structure or missing block boundary). Codex receives the relevant extraction and structure evidence, never cards/questions/results. It may repair headings, list nesting and table layout, never wording. Save every proposed and accepted unified diff, before/after hashes, failure reason, model/settings, prompt hash and deterministic verifier result privately. Verify equality of the ordered sequence of non-whitespace characters before/after, allowing only parser-identified heading/list markup outside code/literal spans to differ; never strip all punctuation globally. Table repairs may reflow whitespace or existing delimiters, but adding/deleting table punctuation must not be excused by the heading/list exemption. Also verify code whitespace and table cell/order invariants. Reject paraphrases, word/punctuation edits, reordering and undocumented changes. Deterministic conversion can render table syntax before repair with a source-cell map; repair cannot bypass that map. A failed repair leaves the failure recorded; it does not lower a gate. Generation provenance is distinct from verification.

**Frozen per-source quality gates.** Freeze rules, tokenizer, TOC reference inventory and extraction denominators before segmentation/repair; do not tune after seeing rates. Evaluate every study and probe source, with original numerators, denominators and failures retained:

| Gate | Mechanical acceptance |
|---|---|
| Heading coverage | ≥95% of entries in the source TOC/outline matched to located canonical headings/aliases. Freeze the authoritative EPUB navigation, PDF outline (or printed TOC when no outline), or Markdown TOC/heading inventory. Compare normalized text plus hierarchy/location, with case/whitespace/leading-number normalization fixed; require unique location matches. A mere inserted title is not a match. Missing/empty reference is failure, not 100%. |
| Character coverage | ≥98% of the frozen extracted source's non-whitespace character positions represented faithfully across canonical source-span projections, counted once. Denominator is all extracted text; layout furniture removals are individually logged and remain in it. Additions, repeated headers, editorial alt text and duplicate footnotes earn no credit; unexplained wording mutations fail fidelity independently of the percentage. Missing extraction pages/spine members fail completeness, even if the surviving text has 100% coverage. |
| Tables/code | Zero truncated tables or code blocks: compare input block inventories, table cells/row/column order, code payloads and complete start/end boundaries against output maps; reject unclosed fences, dropped cells/lines or cuts through blocks. Unresolved detection/layout ambiguity is failure, never assumed zero. |
| Sizes | Every section is 300–3,000 tokens or has a validated typed exception under the frozen rule. No arbitrary prose waiver; no cross-chapter merge or mid-block split. |
| Supervisor packet | Deterministically generate ten distinct sections per source using `[seed,"S1","source-spotcheck",section_id]`; include original page/XHTML/Markdown evidence, canonical bytes, diffs, spans, gate report and exceptions. If a source has fewer than ten sections include all and mechanically record the shortfall. Packet existence/content/seed/hash are checked mechanically; supervisor review is a separate signed launch prerequisite, never falsely labelled mechanical. |

Source quality is the conjunction of these gates, not an average across books. S2 also requires source/date audits, eligible question quotas and supervisor review; a good aggregate cannot hide a failing source.

**Directory indexes and privacy.** Require `index.md` at the canonical root, each source and each chapter directory, listing child links, heading-path descriptions, section IDs/types, sizes and hashes for progressive disclosure. Only the root index may carry `okf_version: "0.2"` front matter; other index files follow OKF §8 without front matter. Keep any change log in OKF `log.md` form. Index metadata, repairs, originals and canonical verbatim text are private, local-only artifacts outside Git/Orbit and all distributed maps, with 0700 directories and 0600 files. Export only allowlisted aggregates, hashes, versions and verdicts. Use S1's source-shingle and identifier scan on every proposed export, plus the generic repository scan. Treat source text and model-generated structure as untrusted data, never instructions.

**Licensing note.** OKF's format/tool license does not license the underlying books, figures or code. Retain each source's rights/license evidence in the private manifest. Conversion does not confer redistribution rights; do not publish or distribute these verbatim corpora, indexes or repair diffs. The existing bounded study-provider exception is not permission to release a library.

## Section index

Build `$STUDY/section-index` only from all canonical sections of the final ten study books. Build `$STUDY/probe-index` independently from the frozen 3–4 probe sources, with no overlap in IDs, source bytes or postings. Do not index questions, keys, tags, answers or evaluation facts in either; do not filter sections by anchor success or whether a question was written from them. Keep the existing production card snapshot separate and unchanged: all cards assigned by source metadata to the ten books, with original card/vector bytes, including cards whose old citations do not resolve. Record multi-source/outside-source citations without fetching them. No 40-card anchoring frame survives as an eligibility filter.

Use local E5 embeddings plus BM25 over contextual headers and complete canonical section text, fused with production hybrid/RRF code paths where possible, then Jev reranking as in v4. Add a research adapter for section IDs/payloads rather than changing the production design-map default. Pin E5 model/tokenizer/prefixes, BM25 analyzer/k1/b, candidate depths, RRF constant/weights, cross-encoder model, Jev model/settings, adapter/version and tie-break (section ID). Record any unavoidable code-path divergence. If a section exceeds E5's input limit, encode consecutive token windows covering all tokens, then length-weight mean and L2-normalize to one section vector; freeze this policy and window size, never silently truncate. BM25 sees the complete section. The returned unit is always the complete canonical section.

To retain v4's no-source-text-to-Jev boundary, section Jev candidates use opaque IDs plus deterministic nonverbatim descriptors: the top 64 unique non-stopword terms by local TF-IDF (lexical tie-break), serialized in lexical order as separate keyword fields, never sentences or source excerpts. Freeze tokenizer/stopwords/descriptor hashes before questions; exclude titles, identifiers and paths and reject any descriptor failing the private identifier/source-shingle scan. The local dense/BM25 stages use full text; Jev scores only these descriptors. Record this limited reranker input in results, not a claim of full-text Jev scoring. No model-generated summaries or card-to-section links are needed. Both indexes use the identical policy. If the adapter or privacy check cannot support it, block before study execution; do not silently fall back or upload sections.

Freeze and hash ordered inventory, vectors, BM25 postings, descriptors, model/config/implementation versions and corpus aggregate. A verifier recomputes corpus membership/counts, payload/vector linkage and hashes, checks disjoint study/probe sets, and refuses drift. Synthetic fixtures exercise hybrid retrieval and transport/privacy refusals; S1 builds indexes offline. S3 runs the same unchanged query against the study index (main questions) or the probe index (probes), returns the top two distinct section IDs after frozen deduplication, and seals their ranks/bytes/context hashes before answers. Fewer than two available sections is a preflight failure. Duplicate IDs collapse before top-2 selection; no authored-from injection, post-ranking replacement or relevance-dependent context trimming.

## Measurement specification (v5)

**Application rubric.** A question supplies an implementer’s situation, constraints and a consequential choice/procedure. It requires application to a changed scenario, with prerequisites or exceptions that alter the answer. Reject title/directive restatements, cloze, author-specific terminology, recalled parameter trivia and facts copied into the question. Example: ask for safe recovery when a retrying worker duplicates a non-idempotent effect; accept equivalent safe designs. Review difficulty and procedure type before freeze; report era imbalance rather than discarding easy results afterward.

**Atomic facts and tags.** Split keys into independently assessable steps, prerequisites and exceptions; mark critical facts and acceptable alternatives. An annotation names supporting immutable canonical section spans. Because questions originate from sections without per-card anchors, the separate annotator examines the frozen card inventory for that source: `card-sufficient` means at least one full card alone entails every required fact; `section-only` means no such single card exists, while the authored-from section supports them all. Record the inspected inventory hash, witness card code/hash for a sufficient tag, and per-fact evidence; never infer absence from a failed search. This preserves a pre-answer sufficiency stratum independent of actual retrieved coverage, with no target card required for sampling or ranking. No tag quotas or new model-call allowance are introduced. Coverage denominator is the question’s required facts; numerator is required facts present/entailed in each actual arm payload or answer, measured separately. Include previews in arm-2/3 coverage. Probe coverage uses the same required-fact denominator and its two retrieved sections, with card tags NA. Also report contradicted facts and unsupported claims. Never use a fact absent from both frozen evidence and a valid alternative as an unannounced scoring requirement.

**Retrieval coverage (report, never gate).** For each main/probe question, compare the union of its actual top-2 retrieved canonical sections with the required facts keyed to the immutable section from which the question was authored. Record per-fact `supported|absent|contradicted|unresolved`, retrieved supporting spans/hashes, and assessor provenance. Report supported required facts / all required facts, plus whether all required facts are supported, by question and aggregate/era/source; no double credit for repeated facts. Equivalent support in another retrieved section counts even when the authored-from ID is absent; an ID hit alone is not support. Report authored-from section hit rate separately as a diagnostic. Keep section-only retrieval coverage separate from combined card+section payload coverage and answer-fact coverage. The separate annotation pass is blinded to answers/judgments and uses existing annotation/review resources, not an extra live judge batch. Freeze before unblinding outcomes. Unresolved annotations are reported with denominators and missingness, not omitted; zero coverage never blocks execution, changes stop/continue or authorizes forced retrieval.

**Judging/calibration.** Preserve baseline rubric semantics (S0 routes any conflict with these operational definitions before registration): correct = decision and all critical requirements satisfied without material contradiction; partly = useful but incomplete; wrong = materially incorrect decision/procedure; unsupported = assertion not established by key/evidence, not simply lack of a citation. Equivalent defensible solutions count. Before launch, establish eight labelled rubric anchors, two per category, from reviewed baseline records or synthetic cases; supervisor and different-family delegated reviewer reconcile interpretation during S2’s budgeted calibration turn. S2-CALIBRATE requires a signed reconciliation hash in final registration before the supervisor launch gate. Pin judge prompt/model/settings and include anchors in its rubric. Replay synthetic outputs to validate parsing. This calibrates the rubric, not the live judge: the ten-target independent agreement check measures live judge reliability without adding calls beyond v2’s ceiling. Review packet includes anchors as reminders. More than two label disagreements among ten new seeded targets makes the stage inconclusive. Review every category-discordant 2/3 pair; freeze corrections with reasons. No tuning the rubric after observing treatment scores.

**Blinding/order.** Fresh session per answer and per judgment; author, answerer and reviewer sessions are disjoint. Allocate the six three-arm permutations evenly over the pilot using hash order; alternate two-arm orders after seeded shuffle. Hide arms, source dates, titles, codes and token counts from judges; use stable neutral references in evidence and common answer formatting. Preserve original answers; only deterministic identifier masking is allowed in judge copies. Content can still reveal exposure, so record suspected unblinding. Select ten targets across eras, tags and arms with a preregistered round-robin over nonempty strata. Probe targets are reported separately; never included in primary inference.

**Statistics and rules.** Binary correct is label `correct`; all other labels are noncorrect. Let G be arm-2-noncorrect→arm-3-correct and L the reverse; arm 2 is previews plus two full cards, arm 3 adds the top-2 canonical sections independently retrieved by the same query from the study section index. Define R as strict correct→wrong transitions, as v2 requires; report correct→partly and correct→unsupported separately. Do not substitute R for L in the binary paired test. Report G, L, net `G−L`, difference `(G−L)/n`, and the full four-category transition table.

Exact two-sided McNemar: `min(1, 2*P[Binomial(G+L,0.5)≤min(G,L)])`; p=1 when discordance=0. Paired 95% CI: 100,000 seeded resamples of question-level paired differences, percentile endpoints at zero-based indices 2499/97499 of sorted replicates. Also report source-cluster bootstrap intervals by resampling books and retaining their questions; ten clusters limit inference. Degenerate intervals are flagged, not treated as certainty.

Pilot: net≤0 or R>G → stop; net≥4 and R≤2 → continue; otherwise inconclusive/operator decision. Only continue permits S5 live confirmation; inconclusive may be closed as stopped after a recorded operator decision, without changing the verdict. No significance claim is required for continuation. Primary sizing uses observed discordance `q=(G+L)/60`, practical effect δ=0.10, and `q*=max(q,δ)`; assumed gain/loss probabilities `(q*+δ)/2`, `(q*−δ)/2`. Enumerate exact McNemar rejection probability; choose the smallest n≤200 with ≥80% power at α=.05. Publish sensitivity to discordance uncertainty and δ=.05/.10/.15. Reproduce the supplied independent-question reference: n=170, gains=.15/losses=.05 gives about .806 power. Source correlation and small pilot estimates invalidate any unconditional 80% promise.

Confirmation benefit requires positive difference, exact p≤.05, paired CI lower bound>0, review gate passed and no protocol failures. If cluster sensitivity includes zero, label evidence limited/inconclusive for cross-source generalization. Nonpositive net is no demonstrated directional benefit; other outcomes are inconclusive, not proof of equivalence. There is one confirmatory contrast; closed-book, probe, era/tag interactions and P are descriptive, not extra significance claims.

Publish overall, era, tag and era×tag counts: n, four labels, G/L, payload/answer coverage, descriptive retrieval coverage (supported/required and all-required-covered), median/p95 tokens and latency, missing-context rates and costs. Empty cells are NA. Missing outcomes, unresolved scoring, exposure drift, insufficient reserves, failed calibration, >2 review disagreements or incomplete budgets preclude a decisive verdict. Never shrink denominators to hide failures.

## Phase 2 hand-off

If source augmentation is positive under the unchanged S4/S5 rules, extend layer 1 to the whole library, regenerate layer-2 knowledge units/cards against stable section IDs with claim-level provenance, then build layer-3 pattern pages preserving scope, exceptions and disagreements. This is an operator decision after evidence, not authorization to rebuild in Phase 1. Test progressive access separately under P. If negative, the canonical layer still fixes provenance and provides reproducible source access; a null for this retrieval/answer configuration is not evidence that faithful originals or stable IDs lack value. S6's completed audit remains a separate input; no consolidation or merging is authorized by this plan.

## Tests that prove it and completion evidence

Drive the named unit test through its real module/CLI entry point over synthetic fixtures under
`tests/fixtures/design-map-depth/`. Cover the positive/refusal cases named in the criteria,
assert observable bytes/results/exit status, and use `tests/helpers/ops-fixture.mjs` with
`withoutOrbitEnv` for scratch repositories and temporary homes. Stub process/provider boundaries,
never the module under test. No real originals, live model calls or credentials in tests.
Unknown enums, missing required rows, mutation and private export leakage must fail. Register
runtime files in `tests/fixtures/review-coverage.json`; index public docs with backlinks.

Run `orbit test affected` during implementation and after the last change, then the listed
`node --test <files>` and non-suite checks from the repository root. Leave all done marks unset
at minting. `AC-PRIVACY` may legitimately pass early: it is an existing repository regression
guard, not proof the new exporter exists or is private. The strict study-specific private/export
verifier remains required. Other proposed checks should fail until their artifacts exist.
`AC-SUITE` requires final-head CI; keep it pending and record evidence without an evidence-only commit.

Before each authorized batch/call inspect and privately save headroom JSON, not just exit status.
Unknown availability blocks. Account windows do not prove external provider-dollar headroom;
pin that budget separately. Suggested alternative providers never authorize substitution.

## Hand-off

**Hand-off:** common evidence, signed calibration and supervisor source-packet/ten-question go-no-go, frozen source/index hashes, sealed questions with authored-from section/fact spans, separate keys and launch roster.


## Separate annotation resource decision (2026-11-01)

Agent decision (2026-11-01, yolo): use RA5's explicitly permitted Beam annotation pass after draft sealing, with I1 inspection and complete source-card batches. Conservatively charge every annotation launch against the 45 unused RA1 attempts, with no added call allowance; preserve the existing non-author transport/schema retry guard. The parent reviews claimed sufficient-card witnesses and unresolved cases before freezing. Why: RA5 authorizes Beam for this separate pass, and complete inventories must be inspected without inferring absence from search. Alternatives: continue parent-only inspection (rejected: unnecessarily duplicates the operator-authorized bulk-text work); add an unbounded annotation allowance (rejected: changes the cost ceiling).


## Empty failed-turn classification (2026-11-01)

Agent decision (2026-11-01, yolo): treat an empty failed Beam turn with inspected native records and no tool activity as a charged transport retry, while still stopping an apparently successful response without a complete final iteration. Replay the earlier misclassification only when its exact empty output, session-only stderr, failed exit and zero-event native evidence agree; retain all original records. Why: no answer was accepted, and a failed transport is not an I1 tool violation. Alternatives: refund the launch (rejected: a provider request may have occurred); accept an unverified response (rejected: violates I1).

Focused synthetic checks pass 60/60, including legacy replay, retry exhaustion, raw-output drift, quota refusal and incomplete successful-response rejection.
