# Target architecture rollout

[Documentation index](../README.md)

This is the acceptance checklist for the operator's 2026-11-09 expedited rollout of
[target architecture §§1–10](target-architecture.md). Calendar delays and minimum production sample sizes are
not activation requirements. Historical economics and comparative quality remain evaluation goals. Missing
research evidence remains missing. Consequence uses `low|high`; the default Jev backend is TypeSafe.

Each row requires four separate observations: **I** (implemented and connected), **V** (functional verification),
**E** (effective runtime enablement), **O** (operational observation). `pending` is not a failed trial or a passing
claim. Existing test files below are starting points, not claims that they cover all the listed requirements.
A row closes only with its command, revision, result and, for native execution, receipt or GitHub run identifier.

For §4, the current enablement and observation ledger is the activation receipt in PR #1227, supplemented by
`orbit land status --json`. Those columns point to the live receipt rather than treating configuration alone as
proof that the production process is enabled.

| Architecture requirement | Acceptance contract and evidence location | I / V / E / O |
|---|---|---|
| §1 deterministic controller; models only in bounded child jobs | Drain and lander process tests reject in-process model requests and record escalation reasons | pending / pending / pending / pending |
| §1 existence and required-field pre-launch checks | Existing `tests/drain-prelaunch.test.mjs`; duplicate PR/worktree and missing criteria/spec hold without launch | pending / pending / pending / pending |
| §1 resource, currency, route and write-lock pre-launch checks | Fault-inject stale plans, no budget, red lander, overlapping writes; no child starts | pending / pending / pending / pending |
| §1 event gate | Source, scope, mode and subscriptions route only owned events; duplicates collapse and unowned residue batches once per tick | pending / pending / pending / pending |
| §2 seven workflow packs | Implement, land, repair-red, triage, plan, review, dispatch; rule-by-rule preservation before removing brief duplication; `tests/packs.test.mjs` | pending / pending / pending / pending |
| §2 pack limits | ≤3,000 tokens, pinned ≤1.5 KB, boundary ≤3 KB, shared AGENTS target ≤4 KB; explicit accounting | pending / pending / pending / pending |
| §2 boundary delivery | Changed revisions delivered at supported boundaries, Codex prose and Mirror one-turn prepend; `tests/hooks-packs.test.mjs` | pending / pending / pending / pending |
| §2 compaction survival | Plant pinned facts; independently check after three compactions | pending / pending / pending / pending |
| §2 observation store and recall | Content-addressed, bounded, byte-exact recall; supported output substitution only, unsupported delivery reported | pending / pending / pending / pending |
| §3 five decision-model residuals | Rules first; canonical options, abstention, timeout, fallback, bounded children; `tests/gates-registry.test.mjs` and native receipts | pending / pending / pending / pending |
| §3 thresholds and backend | TypeSafe default; heuristic thresholds explicitly uncalibrated; `tests/gates-check.test.mjs` | existing / pending / pending / pending |
| §3 truth | Stable decision IDs; append task, attempt, policy and outcome truth without rewriting the decision | pending / pending / pending / pending |
| §3 authority | A model cannot expand grants or authorize red landing | partial / pending / pending / pending |
| §4 batch composition | Size 3, 20-minute maximum wait, barriers, no speculation; `tests/land-shadow.test.mjs` | existing / fixture + native verified / PR #1227 receipt / PR #1227 receipt |
| §4 lifecycle | Foreground supervised start/status/stop; persisted batch resumes; remote lease remains authority | implemented / fixture + native verified / PR #1227 receipt / PR #1227 receipt |
| §4 spending | >80% target ≥4; >95% holds new tests; unknown visible; maximum wait below stop; `tests/land-path.test.mjs` | implemented / fixture + native verified / PR #1227 receipt / PR #1227 receipt |
| §4 red-batch handling | Flake permits one retry, never red push; unknown holds; eviction needs reproduced culprit; `tests/land-path.test.mjs` | implemented / fixture + native verified / PR #1227 receipt / PR #1227 receipt |
| §4 lease and restart faults | Conflict, moved head/base, lease loss, ambiguous push, crash recovery; no duplicate landing | existing / fixture + native verified / PR #1227 receipt / PR #1227 receipt |
| §4 worker handoff | Reconcile drain notes, packs, briefs, yolo and standing grants; pin tested heads, label, exit without polling/merging | implemented / grant/pack/brief checks verified / PR #1227 receipt / PR #1227 receipt |
| §4 CI reuse | Full Linux and Darwin subset on batch; main fast-forwards to exact green SHA and reuses it | existing / fixture + native verified / PR #1227 receipt / PR #1227 receipt |
| §4 macOS deduplication | Existing scope job checks exact-SHA full-macOS evidence; `tests/ci-macos-placement.test.mjs` | existing / fixture verified / PR #1227 receipt / PR #1227 receipt |
| §4 cost reporting | Separate job execution, estimates and actuals for PR pre-screen, batch, main reuse, scheduled macOS and retry | implemented / unit + live API verified / PR #1227 receipt / PR #1227 receipt |
| §4 native activation | Two scratch GitHub PRs → one batch → one green landing SHA → main reuse with no suite jobs | implemented / fixture + native verified / PR #1227 receipt / PR #1227 receipt |
| §5 task-relative lineage | Own declared changes remain valid; unrelated invalidations hold; replan updates parent references | pending / pending / pending / pending |
| §5 protected boundaries | Currency at dispatch, amendment, pre-push and landing; `tests/durable-plan-fence.test.mjs` | partial / pending / pending / pending |
| §5 semantic amendments | Pinned acceptance/merge rules; Socrates on high-consequence creation and semantic revision diff | pending / pending / pending / pending |
| §6 task revision CAS | Every writer uses expected revision; legacy zero; enforcement opt-in; concurrent stale edits change nothing | pending / pending / pending / pending |
| §6 structured reports | One current status per key plus supersession history; bounded narrator cannot invent verified checks | partial / pending / pending / pending |
| §6 scope evidence | Record actual writes, escapes and landing invalidations affecting live tasks | pending / pending / pending / pending |
| §7 phase routing | Explicit plan → implement → fix-ci → review; exact qualified route, no mid-implementation route change | partial / pending / pending / pending |
| §7 confidence repair | ≥70 first same-session repair; missing/low confidence or repetition invokes qualified recovery | partial / pending / pending / pending |
| §7 isolated recovery | Two candidates only within one authorized round; shared limits, independent tests, selected successor alone takes lease | pending / pending / pending / pending |
| §7 inbox handling | Task/run/plan-revision routing; code-first help, bounded reply or hold, no peer chat; `tests/inbox.test.mjs` | partial / pending / pending / pending |
| §7 native route receipts | Real supported providers, outage, abstention, missing confidence, exhausted budgets and recovery crashes | existing / pending / automatic configured / pending |
| §8 scanners | Invalidations, escapes, delivery, asymmetry, gate truth, lander and generation; count independent attempt families and missing coverage | partial / pending / pending / pending |
| §8 candidates | Revision-pinned replace-by-rule-ID proposals; heterogeneous bounded verification | pending / pending / pending / pending |
| §8 admission/promotion | Anchor and paired-outcome/sign-test rules; stale lineage and repeated attempts fail admission | pending / pending / pending / pending |
| §8 fixture end-to-end | Beneficial candidate reaches promotion PR; regression and inadequate evidence remain candidates; no live pack writes or self-granted merge | pending / pending / pending / pending |
| §9 migration | Every open executable task has grounded spec or explicit missing-field block; no invented requirements; `tests/backlog-spec.test.mjs` | partial / pending / off / none |
| §9 spec enforcement | Require feature/bugfix/refactor/hook specs on Orbit after migration; mint supplies them; other adopters opt in | pending / pending / off / none |
| §9 compiler operations | Preconditions, effects and invalidated surfaces per operation; failed actions expose no outputs | partial / pending / shadow / pending |
| §9 capabilities/interfaces | Exact harness/model/effort capability checks; interfaces require producer or contract | partial / pending / shadow / pending |
| §9 bounded search | ORDER/NOPLAN/LIMIT distinct; 2,048 expansions; LIMIT fallback independently validated or held; `tests/plan-compile.test.mjs` | partial / pending / shadow / pending |
| §9 proposers | Three independent qualified families, spans and one schema repair; outage leaves deterministic valid path | pending / pending / off / none |
| §9 selector | 64 rollouts over executable candidates/supported retries; conservative uncertain priors; unknown cost not free; deterministic ties | partial / pending / shadow / pending |
| §9 actual dispatch | Selected plan controls execution; recompute on report-back/invalidation; enforce live write exclusion; `tests/plan-select.test.mjs` | pending / pending / off / none |
| §10 generations | Restart after cycle or 90 minutes; persist launches, phase, cursors, revision and bounded negative results | pending / pending / pending / pending |
| §10 recovery | Reconcile processes/external jobs; no restart-triggered duplicate launch; persist STOP/inactivity/limit reasons | pending / pending / pending / pending |
| §§1–10 effective rollout check | One read-only view reports modes, prerequisites, health and exact missing activation steps | pending / pending / pending / pending |
| §§1–10 rollback | Stop new scheduling, preserve ownership/evidence, restore modes; active lander batch finishes or explicitly holds | pending / pending / pending / pending |
| §§1–10 final flow | Typed dependency + overlap → selected plan → routed packed worker + notice → compaction/restart/verified repair → pinned batch → reused green main → release/truth/Einstein | pending / pending / pending / pending |

Implementation order is reconciliation, lander/CI activation, task integrity, planner, phases/gates/inbox,
packs/observations/generations, Einstein, then full-flow reconciliation. Do not activate the lander merely by setting
configuration: the scratch GitHub gate and process health must pass first. Operator-only router grant commands
remain operator-only. Never install this dev tree; release through the normal green tag and update path.

Local evidence (2026-11-09): the final selected 24-file run passed all 545 tests. Backlog lint passed all
945 task files; `git diff --check` passed. `orbit land status --json` reported manual authority, no process,
no lease and no saved batches. Fixture verification is not the scratch GitHub activation gate.
The lander functional gate subsequently passed: private repository ID 1451963112, batch b-e03ef36b7fe4,
tested/main SHA a2ce99f3ade35f66d66933a68fa0beeb27dae3bd, batch run 42719520029 (one bounded retry),
main reuse run 42726507898 (zero executed suite jobs; successful reuse-verified marker). Both PRs merged.
A clean controller restart retained the batch SHA and run ID under a new lease. Scratch workflows were disabled
and receipts retained. Production startup, current effective health and final-head CI evidence are recorded in
PR #1227 after the normal green-tag/update path. Research qualification remains a post-activation evaluation goal.
