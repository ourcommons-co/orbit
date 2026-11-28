# Test efficiency before compute

[Documentation index](../README.md)

Integration checkpoint, **2026-11-01**: PR **#1005** combines the three qualified changes below on
base `9515a778723713f52839662c8edb1ad9600e1a6f`, after PR **#1004** landed and its main run
**41261569678** passed with verified tested-tree reuse. The dated sections below retain their
original experiment states and source identities; statements about unmerged branches and unavailable
Actions describe those checkpoints. The combined publication record at the end supersedes their
publication status, without changing their contracts, challenges or benchmark provenance.

First-family checkpoint, **2026-10-31**, on base
`ce50561dc6a137ef7977a8e5f260dbbc1e0a7c5c`, tree
`0bc7d2741788b89f410e85b0c4980ea3d1b92b05`, branch
`perf/test-efficiency-first-family`. The [evidence record](test-efficiency.json) holds the
inventory, source identities, frozen contracts, observations and criterion decisions.

**Retain the program-check fixture improvement:** three interleaved local pairs all improved,
with median paired reductions of **22.46% wall time and 24.17% aggregate child CPU**. This
misses the 30% target. It meets the playbook's smaller-change retention rule: no new dependency,
validation exemption, runtime change or shared-helper coupling. All 143 original cases remain;
the candidate passes 147 including four new isolation/control cases. All 12 frozen faults retain
detection. Hosted suite-green, total CI cost and the programme's 50% hypothesis remain **pending**.

The implementation gives each owned fixture an accurate `ORBIT_MAIN`, allowing the existing
ordinary-checkout shortcut to avoid repeated Git startup. Real Git, dynamic config reads and
unhinted CLI coverage remain. The initial index-reuse hypothesis was revised after attribution
showed root discovery dominated cost; no frozen semantic expectation changed.

## Execution baseline

The inventory reads test source without importing test modules. It contains **197 top-level test
files**, both package manifests and **33 validation/setup/control entry points**, including all
workflow `run` steps. Literal `test(` counts describe source, not discovered runtime cases.

| Entry point | Selection and environment |
| --- | --- |
| `bin/orbit test affected` | Changed files, maps and helper readers select local files; execute the returned files with `node --test`. Unknown dependencies retain conservative routing. |
| Root `npm test` | All 197 top-level modules, backlog-read audit preload, spec and timing reporters. Justified side/operator runs use the load slot; this is not a routine unit-agent gate. |
| `npm run test:memory-guard` | Explicit shell guard fixture. It is a separate package entry point, not included by the top-level Node glob. |
| Worker package | No test script declared. Worker-related root tests remain in the top-level glob. |
| Commit/push hooks | Installed-copy/main-branch protection; no automatic test invocation. Required local checks remain agent/operator policy. |
| PR/full main/merge group | Three Ubuntu shards, plus full macOS, with Node 22. Named scan/adopt/propagation steps run once on Ubuntu shard 1 and are excluded from its functional glob. |
| Ubuntu placement | Greedy historical-duration assignment, shard-1 overhead retained; current static selection is 64/65/65 functional files plus the three named acceptance files. |
| Isolated performance | Token-pane and backlog-map patterns run once per platform before the functional suite. These enforce distinct performance obligations. |
| Backlog-only | Lint, scan and `BACKLOG_INTEGRITY_TESTS`; only when the proof classifier permits it. |
| Exact-tree reuse | Main push only with compatible successful PR/tree/workflow/platform evidence. Missing evidence runs the broad matrix. |
| Verdict | One `ci-ok` runs even after failure and rejects unexpected skip combinations. |
| Acceptance audit | Non-suite criterion commands on the checked-out revision; suite-green depends on the same revision's aggregate. |
| PR-body edit | Separate format-only lint, with no full-suite republication. |
| Scheduled | No scheduled workflow at this base; not applicable. |

The nested chain-isolation suite runs plan-check/start/run under hostile inherited environment
and proves that the named scratch repository is unchanged. Other nested runners inject provider,
clock, caller, artifact or failure conditions. These are distinct contracts, not automatically
duplicate evidence. Nested durations and concurrent file durations cannot be summed as CPU time.

### Landed versus prepared

Current `main` still runs macOS on pull requests as a bounded placement trial: `MACOS_ON_PR=true`.
PR **#1004**, head `40cdd7ce3a80af6d15ced25eaaa5d14baec1c28e`, is **open and unmerged**.
It proposes job time bounds and a selectable macOS runner, retaining per-PR macOS. The saved
`1298b520` main-only rollback is not the prepared PR's behavior. None of these proposed changes
is included in this baseline or credited as a saving. No runner is activated.

At **2026-10-31 05:53 UTC**, both workflow definitions were active, but existing run
`41169122415` on the prepared head had unstarted jobs. Check `124443055607` reports an account
payment/spending-limit restriction. Latest listed runs `41169203083`, `41169173520` and
`41169122415` were failed. Read-only API inspection triggered no run and changed no setting.
**Hosted execution is unavailable; suite-green remains PENDING.** Workflow enablement is not
evidence that capacity is available.

## Sources and limitations

| ID | Date and revision | Coverage and limits |
| --- | --- | --- |
| S1 | 2026-10-24; `9c723811513d265dcaae26c69099045f8fcffdb5` | Nine interleaved local full suites in clean/task/program conditions. Apple M1 Pro, 8 cores, 16 GB, Node 26.3.0, macOS 26.3. File wall times include contention and nested execution. Current suite has grown. |
| S2 | Collected 2026-10-24; per-run heads in JSON | 1,000 hosted runs from October 13–24, 103 abnormal runs/113 attempts, 60 successful baseline runs. Job wall minutes are not rounded billing. |
| S3 | Written 2026-10-25; source `9c72381` | Historical test-reliability task classifications. Task mentions measure repair burden, not independent failures or current failure probability. |
| S4 | 2026-10-20; `0b51ddc3be5fb0c6a57f217bd1ddf7858e7c36a4` | Ubuntu placement snapshot, tested merge `305255d4e2718489667886d473e09ea4cc930149`. Historical file set; not a current performance baseline. |
| S5 | 2026-10-19; `fb45dec6cd5ec490c0565d73967600760702801f` | Closure-evidence reuse study; a proposal, not permission to relax tested-tree evidence. |
| S6 | 2026-10-19; `857cd254ec30057e552f26b526683d135a98f694`, refreshed `a2600108f75921dcc2542f140f3c3141010015c2` | Local-suite overlap study, subsequently superseded by affected local checks. |
| S7 | 2026-10-31; prepared `40cdd7ce`, base `ce50561d` | October Actions billing/run/job snapshot retained on `fix/ci-cost-phase0`; not landed documentation. Per-run heads remain in its JSON. |

Source paths and SHA-256 identities are in the adjacent JSON. S1–S3 are retained under
`docs/research/test-reliability/`; S4 is `tests/fixtures/ci-timings.json`.
The [reliability report](test-reliability.md), [closure study](pr-closure-evidence-reuse.md)
and [overlap study](overlap-local-suite.md) explain their collection methods.

S7 records 2,957 October runs, including 2,401 test runs. The late-October two-day window has
253 executed macOS suites and 253 executions of each Ubuntu shard. Its estimated rounded cost
is $282.21; that is distinct from $280.29 net daily billing. The all-account October net snapshot
is $1,002.98, of which Orbit accounts for $807.88. Timing API responses reporting zero are
unusable billable-minute measurements, not free runs.

**78 of 80 recent main fallbacks had tested-tree mismatches.** Different trees require
validation; that work cannot simply be called redundant. The 52 duplicate PR-head run IDs had
first runs fail in scope before the matrix, so they are not 52 duplicate full suites.

Queueing, checkout/dependencies, imports, fixture setup, execution and cleanup remain separate
questions. Current per-family subdivisions are unknown; historical file duration includes the
latter four. Do not add overlapping timings. Agent repair time is not currently measured; the
historical report estimates roughly ten minutes per fix round. Failure classes remain product
defect, incorrect expectation, fixture/isolation, infrastructure, selection/verdict and unknown.

## Cost and repair rankings

The first ranking uses equal nine-run exposure in S1 as an aggregate-execution proxy. Its order
also matches clean median order below. It cannot establish current hosted/billing cost. S4's
separate hosted ranking is retained in JSON; its top file is Ops UI at 97.05 seconds.

| Rank | Family | Clean median seconds | First intervention eligibility |
| --- | --- | ---: | --- |
| 1 | `program.test.mjs` | 268.26 | Real dry agents and repeated fixtures; open T-MVTZXBIYE5NM owns child-run changes in this file and shared helpers. Defer overlap. |
| 2 | `chain-isolation.test.mjs` | 248.32 | Necessary hostile-environment rerun; narrowing requires Phase 6 evidence. |
| 3 | `ops-ui.test.mjs` | 225.69 | Active PTY/readiness/cleanup work, including BF-MVT5KLOACDTI and BF-MVSUJ8QNOGZA. Defer overlap. |
| 4 | `run.test.mjs` | 207.00 | Process/liveness/dry-run contracts need current attribution before a bounded edit can be named. |
| 5 | `ops-tooling.test.mjs` | 193.31 | Active T-MVTFIWA2UGEM PTY teardown work; defer overlap. |
| 6 | `design-map.test.mjs` | 182.59 | Candidate 2; separating config/Git-dependent and map-only cases needs contract work. |
| 7 | `program-state.test.mjs` | 179.46 | Most decision examples already run in-process; real persistence/report paths need separate attribution. |
| 8 | `program-check.test.mjs` | 174.12 | Candidate 1; existing injection supports a narrow assertion-preserving change. |
| 9 | `backlog-cli.test.mjs` | 156.91 | CLI/Git/config isolation and a separate performance budget; no bounded optimization established. |
| 10 | `ci-workflow.test.mjs` | 154.94 | Candidate 3; real workflow/verdict integration must stay. |

Repair ranking uses S2's red attempts, with attributed attempt runner minutes as context:

| Family | Red attempts | Attributed runner minutes |
| --- | ---: | ---: |
| Ops UI | 13 | 325.1 |
| Operator docs | 9 | 199.4 |
| Review inventory | 8 | 193.2 |
| Load | 6 | 151.7 |
| Generality/secret scan | 6 | 63.6 |

Each attempt is charged in full to every failing file; **do not sum those rows**. The scan's
six include five cancellations. Across all abnormal attempts, S2 records 1,937.2 runner minutes,
including 199.7 associated with flakes, 1,113.8 fix rounds and 361.2 cancellations. Classified
task references separately include 37 Ops UI mentions, 18 affected-selector mentions and 14
review-inventory mentions; these are not comparable denominators.

Static inspection covers the union of the ten cost families and five repair families, plus
base-verdict, affected-selection and criterion-selection tests. The JSON gives each disposition.
Documentation, generality, environment and verdict guards enforce real policy; their static
shape or absence of historical failures is not a removal reason.

## Three bounded candidate briefs

1. **Program checker repository-root discovery — selected after attribution.** Initial
   nomination was immutable index reuse. The current profile instead identified repeated root
   discovery as the dominant bounded mechanism. Only `tests/program-check.test.mjs` changes:
   fixture-owned main hints are restored on teardown, and children receive their own fixture
   fact. Existing real-Git/default-reader paths, strict schema/numeric bounds, lexical ownership,
   dependency order, local/landed checks and grants remain. Independent source: `docs/PROGRAM.md`
   section 3. Exact baseline command:
   `bin/orbit load run --priority side -- node --test --test-reporter=tap tests/program-check.test.mjs`.
   Risk was environment leakage or wrong-root resolution; frozen faults and independent normal,
   refusal, thrown-exception, reversed-order and outer-teardown controls qualify that boundary.
2. **Design-map minimum semantic fixtures — deferred.** Historical repeated `makeProject()`
   setup creates/commits a small adopted Git fixture even for map examples. Limit a future edit
   to this test file, retaining config/path/process integrations. First profile
   `bin/orbit load run --priority side -- node --test --test-reporter=tap tests/design-map.test.mjs`.
   The setup share and safe case partition are unknown; savings are hypothetical.
3. **Workflow immutable source preparation — deferred.** `scopeOf()` repeatedly copies the
   same runtime input sources. A future test-file-only change could reuse their immutable bytes
   while keeping a separate HOME, Git repo, mutable proof and real shell for every case. First
   profile `bin/orbit load run --priority side -- node --test --test-reporter=tap tests/ci-workflow.test.mjs`.
   Setup share is unknown; verdict/platform/exact-tree faults must retain detection. No workflow
   or selection-rule change belongs in this optimization.

The initial nominations were hypotheses, not savings. Attribution changed the first intervention
within the same family and write scope; the other two remain unimplemented proposals.

## Baseline — do not recount

- Affected local checks and final-head hosted `ci-ok` instead of routine unit-agent full suites.
- Three measured Ubuntu shards, shard-1 overhead, and macOS acceptance files included only once.
- Backlog-only jobs, exact-tree/platform reuse, main-only push trigger and isolated PR-body lint.
- Existing hermetic Git, CHAIN/ORBIT/ANSI isolation, readiness controls and owned process cleanup.
- Existing `createTextScanner` candidate-hash memo; the API is already implemented.
- Existing setup-only program init/rebase in-process (`24f7a235`, CH-MVEMUCE0J54R), and the already-shipped `mainCheckout` shortcut. This experiment changes fixture facts only.
- The comparison repository's completed optimizations belong to its separate baseline and are
  never credited as new Orbit savings.

## Inventory checkpoint (historical)

P0-AC1–6 **PASS**: commands are inventoried, measurements have dated revisions, proposals are
separated, availability was inspected read-only, no test collection/production/protected-path
inspection occurred, and prior optimizations are explicit. P1-AC1–5 **PASS** for nomination:
three bounded hypotheses, behavioral and historical cost descriptions, distinct-tree obligations,
no infrastructure dependency, and exact baseline command. At that inventory checkpoint the current baseline and subsequent phases were pending; their
completed results and remaining gates are recorded below.

No process was started in this phase beyond synchronous read-only commands. No test module was
imported, no hosted run triggered, no installed-copy edit made and no commit/push/merge performed.
Only this report and its JSON changed. The next action is the selected command above, then freeze
contract/challenge definitions before optimization. Phase checkpoint only: these artifacts do not
establish repository C1–C6 closure or completion of the programme.

## Current attribution and frozen semantic baseline

The current scoped baseline passed **143/143**, zero skipped, in **83.380 seconds** on
Node 26.10.0, macOS arm64. A second, instrumented pass took 81.242 seconds. Instrumentation
was diagnostic and uncalibrated; those two timings are not a performance comparison.
The raw log references, hashes and source identity are in JSON.

The direct test process issued 2,690 `git rev-parse` calls taking 30.259 seconds, compared
with 177 index reads taking 2.132 seconds. Other Git calls took 11.897 seconds and 34 Node
children took 32.232 seconds. These categories are disjoint direct calls; their descendants
must not be added again. Setup/import/cleanup subdivisions remain unknown.

**Revise the intervention within the same file:** set each fixture's own `ORBIT_MAIN` so
existing `mainCheckout` can recognize its ordinary Git layout without repeated subprocesses.
Retain real Git, `topLevel`, dynamic config reads, all original assertions, mutable roots and
unhinted CLI coverage. Restore the prior main hint after each fixture, including failure and
asynchronous teardown. The index-cache idea is deferred: its maximum observed contribution
is only 2.6% of whole-file wall time. This is one fixture execution change, not a runtime change.

Seven source-grounded contract records cover format, numeric bounds, stage ordering,
canonical paths, lexical ownership, dependencies and command/file boundaries. All existing
groups are kept. Numeric cases generated from `LIMITS` characterize those constants; they do
not independently establish that the constants match the documented bounds.

Before implementation, **12/12 deliberate faults failed for their intended named assertions**
and **four valid controls passed** (ten named cases). Faults F09–F12 are reserved for candidate
qualification; F12 reintroduces the historical literal-bracket regression. Setup crashes,
missing cases and cancelled/skipped output cannot count as detections. Frozen definitions,
source hashes, exact mutations, commands, results and log hashes are embedded in JSON.

P2 semantic criteria pass; the new main-hint restoration and cross-root isolation evidence
remains pending until the fixture mechanism exists. The next action is the bounded implementation
above, then development challenges and a fresh verifier's paired whole-file comparison.
No owned baseline or challenge process remains. This report is the committed resume pointer;
hosted validation and programme closure remain pending.

## Implementation checkpoint

The candidate supplies the fixture-owned main hint to the shared semantic fixture and each
independent grant project, including its children. Teardown restores the previous fact before
removing scratch. Two additional top-level cases (four cases including subtests) check valid
and wrong-case input with and without the hint, independent asynchronous grant success/refusal,
restoration and fixture removal. The original 143 cases and all their assertions remain.

Local checks passed: **147/147** complete family cases, **eight/eight development faults**
detected, **four/four controls** passed, and **120/120** documentation, dependency-inventory,
environment-isolation and static-safety checks. The mechanism control alone passed four cases.
An instrumented candidate pass took **49.536 seconds**, with 1,125 root-discovery subprocesses
versus 2,690 in the instrumented baseline. These are diagnostics, not paired qualification.

P2 and P3 criteria pass. No runtime, workflow, selector or shared helper changed. The direct
revert is the test-file diff. No reporter changed; existing assertion output supplies the name,
expected/actual values and source location. To rerun the added cases:

```sh
node --test --test-reporter=tap --test-name-pattern='^fixture main hint' tests/program-check.test.mjs
```

Frozen challenge records additionally carry the exact per-case command, failure category and
hashed TAP artifact, and reject missing output. The next action is fresh-context qualification
with reserved faults F09–F12, all valid controls, order/isolation checks, and three interleaved
baseline/candidate pairs. All owned implementation commands have ended. C2/C4 are satisfied
by this checkpoint commit; hosted suite-green and programme closure remain pending.

## Independent qualification and publication handoff

A fresh verifier reproduced the reserved F09–F12 faults, all four controls (ten named cases),
20 independent restoration/order cases, and two deliberate test-body exceptions whose following
cleanup controls and outer teardown passed. No prior meaningful fault became undetected.
All original assertions are unchanged. Every complete baseline run passed 143/143; every
candidate run passed 147/147, with zero missing, skipped or cancelled cases.

| Pair order | Baseline seconds | Candidate seconds | Wall reduction | CPU reduction |
| --- | ---: | ---: | ---: | ---: |
| Baseline / candidate | 66.894 | 47.721 | 28.66% | 27.20% |
| Candidate / baseline | 61.155 | 52.796 | 13.67% | 24.17% |
| Baseline / candidate | 60.958 | 47.270 | 22.46% | 23.76% |

All three pairs improve, so no extension was run. The median **paired percentage** is 22.46%
wall and 24.17% CPU; it is not the ratio of independently chosen median durations. The 30%
initial target is explicitly **not met**. Retention follows the permitted smaller-change rule.

Both variants used the same Node 26.10.0, Git 2.55.0, Apple M1 Pro (8 logical CPUs, 16 GiB),
macOS 26.6.2, lockfile and dependencies. Each used a fresh Node invocation and fresh fixture
repositories; filesystem caches were uncontrolled and likely warm. The same base archive supplied
both variants, with only the test file changed. Its candidate input tree is
`d7d128e68af694213498ba5ac3217b2b387660ad`, distinct from the eventual PR tree containing these
evidence documents. The side load slot serialized all expensive work. Six child invocations
plus 2.977 seconds of archive/setup/cleanup/reporting overhead took 339.769 seconds; 1.421
seconds of that overhead was archive/setup. Imports, setup, execution and internal cleanup are
included in each child time but not separately attributed. Queue wait and dependency installation
are excluded. These three pairs establish neither p95 nor future reliability.

The verifier's first unpaired baseline pass left four `dry-handover-*` directories. Unchanged
`chain/dry-agent.mjs:86` creates each 67-byte `body.md` without removing its directory. The
71.840-second / 50.973-CPU-second stopped measurement remains in experiment effort, excluded
from paired estimates. After identifying the source, the harness required **exactly four matching
shapes and body hashes** in every baseline and candidate run, rejected any new residue/live group,
and removed its owned artifacts after timing. This is existing cleanup debt; product code and
semantic expectations were not weakened. Independent altered-fixture probes required empty
scratch. One measurement-harness correction occurred; no product or test-oracle repair did.

P4-AC1–7 **PASS for scoped local qualification**. Job/critical-path impact is unmeasured: shard
concurrency, Node 22 on hosted CI, platform differences and extra evidence-document scan work
prevent transferring the local percentage into a job or billing claim. No new dependency or
maintenance framework was added. Agent repair effort and total investigation cost remain unknown;
the JSON preserves measured verifier effort including the stopped attempt, rather than counting
only successful comparisons. A separate bounded cleanup task could address the existing handover
files; it is not part of this optimization.

Raw artifacts and reproducibility scripts are retained outside tracked documentation under
`$HOME/.local/state/orbit/test-efficiency/2026-10-31`, with the same suffixes as the `/tmp/orbit-test-efficiency`
paths in JSON. Hashes identify the frozen spec, runner, logs and measurements. Private environment
values remain only in the local raw artifacts; tracked metadata is generic.

**Next exact action:** run the final `bin/orbit test affected` list, publish this coherent change
once, then record final head, required `ci-ok` run and result in the PR body. A refused hosted run
stays unavailable/PENDING; do not retry or claim suite-green. Keep merge with the operator. This
report is the committed resume pointer, and the implementation revert is the test-file diff.

Phases 6 and 7 remain separate bounded work: establish a material avoidable frequency problem
before a selector experiment, and rank/measure the companion repository from its completed
baseline before another family change. No selector, platform obligation, schedule, runner,
billing setting or Entire pilot changed. A 20-landed-change cohort and capacity recommendation
are unavailable without future authorized landing and observations. C2/C4 are satisfied by this
checkpoint commit; final C1–C6 and programme completion remain pending. Final publication results
belong in the PR body, without an evidence-only commit or redundant push.


## Second Orbit experiment: accidental scanner registration

Checkpoint **2026-10-31**, branch `perf/program-state-scan-import`, based independently on
`ce50561dc6a137ef7977a8e5f260dbbc1e0a7c5c`. The first experiment remains in
PR **#1005**, locally qualified but unmerged
and blocked on hosted validation. Its implementation is not included in this branch.
This report carries its earlier evidence forward; neither experiment is a landed billing saving.

Orbit remains the priority: source S7 attributes $807.88 of the $1,002.98 October net snapshot
to this repository. The other repository's follow-on investigation is paused. No extra hosted
run, setting change, runner purchase or infrastructure activation is requested.

The scoped current baseline passes **166 cases in 229.54 seconds**, including **135.235 seconds**
inside the full repository scan. `program-state.test.mjs` imports `scanText` from
`scan.test.mjs`, registering its four executable cases before its own 162 cases. Ubuntu already
runs the scanner in its named acceptance step; macOS and local full suites include it in their
top-level glob. This is an accidental second execution on the same tree and platform, distinct
from necessary different-tree validation and the historical tested-tree mismatches.

The bounded change imports the same existing implementation directly from
`plugin/lib/generality.mjs`. All program-state assertions and all four standalone scanner
declarations remain byte-for-byte unchanged. The generality dependency row gains program-state;
the existing broad scan-to-program-state row stays. Workflow commands, `ci-ok`, runtime code,
fixtures, environment isolation, reporters and process cleanup are unchanged.

Six frozen contracts cover portable report paths, boundary names, narrative preservation,
active-program refusal, scanner diagnostics and tracked/untracked standalone scanning. Their
sources include the historical BF-MV6XK85RAA29 and T-MVI3YB5ZDS78 fixes. The frozen baseline
detects all **12 meaningful faults** and passes **four controls comprising 11 cases**. All eight
development faults remain detected after the change. No setup failure counts as detection.
Four faults are reserved for the independent verifier. Exact fault definitions and raw logs
are retained externally; identities and sanitized descriptions are in the adjacent JSON.

All **405 affected cases passed** before qualification, with no failures, skips or cancellations.
Independent local qualification now passes; hosted qualification, job critical-path impact,
rounded billing impact and the programme's 50% cost hypothesis remain pending. This changes module execution only; it does
not activate a candidate selector, narrow broad routes or replace live qualification.

The independent results follow. Revert the import and additive map entry to restore prior
behavior. Owned challenge scratch and child processes have stopped.

### Independent qualification of the scanner import

**Retain the change:** all three interleaved pairs improved, with median paired reductions of
**62.03% wall time and 68.91% aggregate test-child CPU**. The 30% family target is met.
The median paired wall saving is **139.396 seconds**.

| Pair order | Baseline seconds | Candidate seconds | Wall reduction |
| --- | ---: | ---: | ---: |
| baseline / candidate | 226.617 | 84.292 | 62.80% |
| candidate / baseline | 224.497 | 86.525 | 61.46% |
| baseline / candidate | 224.731 | 85.335 | 62.03% |

Every baseline passed 166 cases; every candidate passed 162, with zero failures, skips or
cancellations. The dynamic name multiset differs only by the four scanner registrations. The
scanner source remains unchanged and required independently. All 12 frozen faults retain
detection; the fresh verifier independently reviewed the reserved four and all 11 control cases.
The workflow's existing file-selection test and all 11 R16 cases pass. No fixture state or
assertion changed, and every measured invocation used a fresh process and owned temporary root.

The verifier's unchanged baseline initially left eight dry-agent handover files. That stopped
measurement (219.177 seconds wall, 190.093 child CPU) is retained separately and excluded from
paired estimates. `chain/dry-agent.mjs` creates these files without removing them; all are
67-byte bodies with the recorded identical hash. Before the fresh pairs, the verifier froze an
expectation of exactly those eight files, rejected extra/missing/different/symlink residue and
live owned processes, and removed only its own files after timing. Both variants matched on
every run. This is existing cleanup debt; no new cleanup failure or repository exemption was
introduced. The repair ledger also records a corrected research-document generality finding.

Both variants use the same frozen base, Node 26.10.0, dependencies, lockfile, hardware and
local command: `node --test --test-reporter=tap tests/program-state.test.mjs`. The tested trees
are `0bc7d2741788b89f410e85b0c4980ea3d1b92b05` (baseline) and
`f2e073a6b68035c06ac648c346cf4ec5f49845dd` (candidate). The publication tree also includes this
report and evidence, so these isolated measurements do not establish final-head CI performance.
Caches were uncontrolled; each run used a fresh Node process. Three pairs establish neither
p95 performance nor future reliability. Setup took 4.379 seconds outside measurement. The six
runs totaled 932.922 seconds including recorded cleanup; monitoring used 30.755 CPU seconds
outside the reported test-child CPU. Monitor wall overlaps test wall and is not added to it.

**CI differs from this local benchmark.** Its functional runner preloads the backlog-read audit.
That audit wraps program-state but exempts the standalone scanner. The imported scan catches
read errors, so audit-rejected backlog reads may be omitted from its CI scan. The independently
required scanner remains the full gate. This further prevents converting local scan duration
into a hosted-job or billing estimate. Final local validation includes the CI audit. No workflow,
selector, platform check, exact-tree proof or `ci-ok` aggregation changes.

The raw contracts, stopped observation, six timed logs, wrappers, source identities and hashes
are retained under `$HOME/.local/state/orbit/test-efficiency/2026-10-31/scan-import`, using the
same suffixes as `/tmp/orbit-scan-efficiency`. The adjacent JSON carries criterion-level decisions.
After this report's final edit and commit, run the listed affected files plus the standalone scan
with `--import ./tests/helpers/backlog-read-audit.mjs`; the exact committed-head result is
recorded in retained `final-checks.json` and `handoff-final.json`. This avoids changing the tested
head solely to record its result. The prepared PR body is retained beside those files.

Publication and hosted qualification await available Actions capacity. No push, new hosted run,
retry or merge was requested for this branch. If PR #1005 lands first, reconcile the shared
report additions while preserving both experiments. The standalone scanner's remaining cost
can justify a separate bounded experiment using its existing invocation-local hash memo; that
proposal is unimplemented and has no claimed saving. The 20-landed-change cohort, repair-effort
measurements and remaining capacity recommendation still require later evidence.


## Scanner follow-up: read failures must fail validation

Checkpoint **2026-10-31**, branch `fix/scan-read-errors`, based on the preceding locally
qualified import correction at `145af5eff1ff1b11a059d679ed6ba1961bb97ef5`. That dependency
must land first: the old program-state test import also runs the scanner under the CI read
audit, where ignored read exceptions masked its unintended repository reads. This change
adds no workflow exemption and makes no new performance claim.

The proposed shared scanner memo was profiled on base `ce50561d`, over the same **2,226 files**
and input manifest. Reusing the existing bounded memo reduced actual SHA256 calls from
**96,632,786 to 96,159,862**, just **0.49%**. One instrumented pair took 163.026 versus 141.637
seconds, but it has no interleaved replication or cache/ambient-load control. It does not
qualify a speedup or establish why timings differ. The memo optimization is deferred; no
scanner implementation, cache bound or scan coverage was changed for that experiment.

A separate controlled probe found that a synthetic prohibited value correctly failed when
readable, but the same file passed when its read threw `EACCES`. A trace confirmed the read
was attempted. The scanner caught every read exception and continued. Its new catch keeps
the existing `ENOENT` behavior for working-tree deletions still named by the Git index, and
fails other read errors with a relative file path and error category. Neither file contents
nor exception detail are echoed. This is failure handling; it does not alter match rules.

The frozen regression suite has **eight read-failure cases**: permission denied, operation
not permitted, I/O failure and an exception without a code, each through tracked and new-file
selection. All eight fail against the old handler. Four controls pass there and after the fix:
clean readable files, readable prohibited content, working-tree deletions, and binary/ignored
exclusions. More errno variants would repeat the same promise. Existing scanner semantic,
line-number, policy-isolation and bounded-cache tests remain required.

All **43 focused checks pass** with CI's read-audit preload, including the new regressions,
environment isolation and dependency inventory. The fixture uses the existing hermetic child
environment and child-status reporter; each owns and removes a tiny Git repository. Dependency
map rows are additive. No test or required platform route is removed. This change deliberately
preserves existing absent-file behavior; it does not claim a new policy for missing inputs.

Independent review **passes**. The fixed source passes all 15 selected cases. Restoring the old
catch causes eight intended failures while all four controls pass; appending exception detail
causes eight privacy failures; removing the deletion exception fails its control. The verifier
confirmed unchanged frozen sources, additive routing, hostile-environment isolation and no
owned leftovers or live processes. A TAP-classifier indentation correction reused existing
logs; no completed test was rerun. Final-head affected checks remain pending at this snapshot. Raw profile,
red/green traces, frozen contracts and the prepared publication record are retained outside
tracked docs under `$HOME/.local/state/orbit/test-efficiency/2026-10-31/scan-read-errors` using
the same suffixes as `/tmp/orbit-scanner-memo`. Hosted qualification remains pending while
Actions is unavailable. The known dry-agent handover cleanup debt remains separate work.

After this report's last edit and commit, run all affected files with the existing CI read-audit
preload, including the standalone scanner and new regression file. Retained `final-checks.json`
and `handoff-final.json` record the exact commit, tree, commands and results. No additional
commit is needed solely to write those results. Revert this commit to restore prior scanner
failure handling; the dependency import correction can remain independently.


## Combined publication checkpoint

The coordinated PR retains the original commits for fixture-root discovery, the scanner import
correction and visible scanner read failures. It integrates the qualified runtime-cap base before
publication. The fixture-root, program-state and scanner implementation files match their independently qualified
source hashes. The read-error regression fixture received the Git-isolation correction described below.
Resolving the reports preserves every first-experiment JSON value and both follow-up records.

| Change | Source checkpoint | Retained local evidence |
| --- | --- | --- |
| Fixture-owned main roots | `8a7f9bc1e9aabec831f0e2c02b93a9fbb71e4640` | 22.46% median paired family wall reduction; all 12 faults detected |
| Direct scanner implementation import | `145af5eff1ff1b11a059d679ed6ba1961bb97ef5` | 62.03% median paired family wall reduction; all 12 faults detected |
| Visible scanner read failures | `41153602abf2eacc3ff5a29f2118cfd343a6424e` | Eight read-failure regressions, four controls and independent privacy challenges |

These are historical local family measurements, not whole-job or billing savings. The scanner
benchmark omitted the CI read-audit preload. No benchmark is repeated solely for consolidation;
unchanged inputs preserve the original evidence's limited scope. The combined affected checks use
Node 22 and the CI audit. The standalone scanner, broad dependency routes, all assertions, platform
obligations and single `ci-ok` remain required. No selector or scanner memo optimization is added.

Final combined local checks, an independent integration review and final-head hosted qualification
are pending at this committed checkpoint. Their exact head/tree, commands, results and retained log
hashes are recorded outside tracked documentation under
`$HOME/.local/state/orbit/test-efficiency/2026-11-01-landing/pr1005`, and the final hosted run is recorded
in the PR body. This avoids an evidence-only commit invalidating a qualified head. Earlier independent
benchmarks and fault definitions retain their original revisions and hashes.

The fixture-root change can be reverted independently. Revert scanner read-error hardening before
reverting the scanner import correction, or revert both together: restoring the executable test import
while keeping strict read-error handling would reintroduce audited repository reads in program-state.
The standalone scanner remains the required gate in either case. The broader cohort, repair-effort and
billing/capacity phases remain incomplete after these landings.


### Local integration correction: isolate fixture Git maintenance

The first combined Node 22 batch at `98711a2ed38323e568e98ca867e5486b651f8f74` passed **595 of
596 cases**, with no skips or cancellations. The existing static-safety R2 guard found that the new
read-error fixture initialized Git without the required `hermeticGit` helper. All twelve scanner
regression/control cases passed, but that does not discharge the fixture policy. No hosted run was
published for this failed combined checkpoint.

The fixture now uses the existing helper immediately after its checked initialization, before adding
files. This disables automatic Git maintenance and collection inside the owned scratch repository.
The same hermetic child environment and checked Git results remain; no assertion, fault definition,
control, timeout or exclusion changes. The helper gains an additive coverage-map route. There is no
new helper or policy exemption. Earlier frozen source hashes remain historical; the corrected fixture
has a separately recorded identity and needs fresh final checks and an independent challenge review.

The stopped publication's complete red log and twelve known baseline handover bodies were recorded;
only invocation-owned scratch was removed afterward. The corrected fixture does not invalidate the
unchanged family benchmark implementations or justify repeating their historical performance runs.
