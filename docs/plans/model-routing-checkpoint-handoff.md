# Practical model routing checkpoint handoff — 2026-11-09


## Claude native qualification and ready preview — 2026-11-09

The operator explicitly authorized a small Claude probe despite the capacity hold. One startup-only attempt
used an isolated config directory that hid the existing login; it consumed zero model tokens. Native startup
also migrated the default model from `opus` to `opus[1m]`; the exact original settings bytes were restored and
verified by SHA-256. The corrected probe uses the existing login location, isolated Orbit test authority and
unchanged operator settings. Its first child was refused because the probe omitted Read from the available
root tools; the native client emitted a start event but no child inference or completion. Orbit held that identity
and released no dependency. That failed probe is retained, not presented as a pass.

The next real native child applied Fable low and passed the frozen marker check, but its receipt remained
unknown because the native API request omits `provider`. The implementation now uses the preceding native
OAuth credential-context attachment on pinned Claude Code 2.1.309, correlated by session and agent identity,
and requires the OAuth request beta. Inspection of the pinned executable confirms that attachment is emitted
only on the Claude.ai OAuth path. An explicit provider still takes precedence; unrelated context, another build,
or missing evidence stays unknown. Model names and requested assignments never fill the gap.

Final native root `f5d51e47-bd43-42a2-a374-302b4196fc21` passed the corrected real guard/lifecycle path:
one native read-only child, Fable low rather than the requested Opus high, confirmed receipt, independent marker
acceptance and dependent request release. Earlier native hook events prove unregistered and duplicate requests
were denied. The three model-consuming root probes (two child inferences total) reported 1,488 output tokens,
13,841 uncached input tokens including cache creation, and 23,502 cache-read tokens. Their USD0.3356955
list-price estimate is subscription accounting, not observed paid API spend. No capacity refusal occurred.

The existing read-only activation preview now returns **ready: true, blockers: []**. Mirror G1 is current;
all supported policy surfaces have scoped native/fixture evidence in the private draft. Routing remains inactive.
The receipt fix still needs its final local validation and final-head CI before landing and release. Operator-terminal
activation and any later dispatch/drain remain separate actions. T-MW8JQAKLWJ1P stays open for that rollout.

## Launcher, recovery and paid-admission qualification — 2026-11-09

The follow-up native checks now pass for the supported non-Claude-child boundaries:

- BATCH launch-site recovery: Sol medium `01a1bfd6-92ad-71b3-9503-6ae041301d60` deliberately failed a frozen
  acceptance check; after the process group stopped, Astra high `01a1bfd6-b89a-71e0-9c8a-5651aad2acf5`
  repaired the same artifact. Duplicate and third attempts were held; the public run identity and original engine
  snapshot were unchanged. This valid higher-consequence contract is separate from the earlier refused Sol-low case.
- Actual BATCH Codex monitor: session `01a1bfd8-8aef-7800-8905-ec49894389cd` published its native identity,
  moved its launch record to that identity, recorded a confirmed receipt and completed the persisted attempt.
  The first fixture setup omitted its Codex engine and was refused before a native call; the recorded positive case
  uses an explicit permitted engine, without changing any qualification or guard.
- Actual headless monitor: native receipt and exact nonce matched, completion stopped the attempt and revoked
  parent authority. A separate controlled failure passed through the monitor's automatic recovery path: normal
  routing admitted one stronger successor, preserved the frozen contract, and completed after its acceptance passed.
- Actual managed-child recovery: sessions `01a1bfda-94b4-79a1-b690-6e739c5aba31` and
  `01a1bfda-b06c-7b41-8df7-6f48ac6c6233` produced deliberate wrong results. Frozen independent checks rejected
  both, Sol low escalated once to Sol high, duplicate requests reused the assignment, and a third attempt was held.
- Actual DeepSeek paid launch: shared admission reserved the evidenced USD9.98 allowance before execution;
  the native Flash-none receipt was confirmed, token usage recorded, and unavailable dollar usage retained the
  reservation. A post-run harness assertion mistakenly expected `deepseek-v4-flash`; the actual frozen decision
  and native receipt both name the catalogue ID `deepseek-flash`. Existing persisted evidence was reconciled without
  another paid call. The earlier native Jev advice check and deterministic budget cases complete this surface evidence.

All native checks used isolated scratch authority and ledgers, with real installed CLIs and existing worker login
or key. They did not activate production routing or dispatch project tasks. The BATCH/headless probes used native
read-only or workspace-write sandboxes; they do not claim remote cancellation or unrestricted-write isolation.
The focused launcher/Mirror/child/practical suite passed **130 tests, zero failures**. Its deterministic cases cover
concurrent reservations/recovery, unknown usage, settlement, snapshot retention, unsupported Mirror seats and
identity publication; these are not relabelled as native observations. Raw probe scripts, failures and successes
are retained privately. The activation draft now records unattended, runtime-recovery and paid-budget evidence.

The operator recorded Mirror's current-build G1 pass at 2026-11-09 10:33:59 UTC, expiring November 16.
The gate store confirms it is current. Its evidence is the native Beam-low tool identity plus control regressions,
restricted to fresh explicitly writable root sessions. Read-only, unsupported child and resume surfaces remain held. Claude native-child qualification remains pending at 99% weekly utilization. PR #1220 was returned
to draft and automatic merge disabled at the operator's request to finish qualification before landing more progress.

## Native child and launcher evidence — 2026-11-09

The operator confirmed DeepSeek uses manual top-ups only. The observed USD9.98 prepaid balance now supplies
an expiring provider allowance in the private activation draft; refresh it before any top-up or automatic-payment
change. Reflection's free allowance and TypeSafe's bounded request were already evidenced. No new credentials,
logins or invented USD50 vendor caps are needed. The read-only preview has no remaining billing blockers.

Codex 0.166.0 managed read-only execution now has real native evidence through `runManagedChild`: an exact
nonce result was accepted only after native receipt reconciliation and the frozen independent check. A dependent
request was admitted; duplicate execution and execution after parent revocation were refused. A second native
child exited zero with an intentionally wrong result: independent acceptance failed and its dependent remained
held. Both used isolated fixture authorization and the dedicated real worker login, never production activation.
Operator configuration stayed unchanged. The success harness initially failed because its diagnostic regex omitted
“revoked”; persisted evidence was reconciled without repeating the native launch. The private draft qualifies only
the Codex managed read-only boundary; managed writable children remain held.

The shared `prepareUnattended` adapter completed native session `01a1bfcd-dfd9-7a20-bf70-d494b6bf2dd7`:
Sol low was selected, its native model/effort were confirmed, the exact nonce matched, continuation reused the
assignment, a changed contract was held, and completion revoked parent authority. This qualifies that adapter
composition, not every public launcher. A separate BATCH experiment was refused before native launch because
its Sol-low snapshot did not cover high-consequence implementation; the policy was not relaxed and no positive
BATCH evidence was recorded. Full BATCH/headless monitor and recovery composition remain open.

Focused child request/guard/managed, practical policy and recovery regressions passed **55 tests, zero failures**.
These deterministic tests cover concurrency, restart, orphan/unknown identities, changed activation/builds and
frozen acceptance; they are distinguished from the real native executions above. Raw scripts, transcripts,
results and account evidence remain in the private rollout bundle. Claude's latest weekly reading is **99%**;
the probe protocol holds it until capacity returns (reported reset 2026-11-09 18:00 UTC, November 10 05:00 Sydney).
Claude native children, remaining launcher/recovery and paid-budget qualification, Mirror's current operator G1
record and final operator activation remain open. Routing remains inactive.

#1218 merged at `da5a40a6f2919eae080e90fc27d5a08d84bb7863`; required PR run `42596872739` passed.
Its post-merge main run `42597657911` was cancelled, so it supplies no full-suite pass or eligible-release claim.

## Reflection account evidence — 2026-11-09

The operator supplied billing and key screenshots. The account is on the limited-time beta free daily allowance:
10 million uncached input tokens and 1 million output tokens; cached input is not counted, and allowance resets
at 00:00 UTC. API access is enabled and the existing Orbit key is active. No credentials need replacement.
Account/payment identifiers and screenshots stay in the private machine-local evidence, not this repository.

The account's billing explanation says saving a card does not purchase credits; top-ups require an explicit
purchase. Reflection's [rate-limit documentation](https://developers.reflection.ai/rate-limits) specifies
HTTP 429 with `daily_allowance_exhausted` and `x-should-retry: false` when the daily allowance is exhausted.
This supports an expiring zero-dollar provider-free allowance for the current account plan, rather than
inventing a USD50 paid cap. A plan/billing change withdraws that evidence. Orbit now accepts that explicit
bound, retains a zero-dollar reservation while measured usage is unknown, and reports any positive settlement
as a bound violation. DeepSeek recharge confirmation and other native activation checks remain open.

## Remaining-blocker work — 2026-11-09

#1215 merged at `173e68947393b2a4a4ec5ffad3832db6a0731765`; required PR run
`42572412862` and full post-merge run `42572936467` passed.

After operator directory consent, Mirror 0.1.1 completed one native tool read with an exact nonce return.
Session `be761ae818b944309da1d27e8457baa8` confirms Reflection `Beam-1.0-501B-A23B`, effort low;
two inference requests, 7,977 input / 7,808 cache-read / 146 output tokens. Dollar usage remains unknown.
A probe-result reader initially used the wrong activity property; the existing native session was reconciled
without launching again. Mirror profile compatibility now passes; this is not a sandbox or child-ownership claim.

The actual Jev routing-advice path passed with a USD0.003 reservation before transport. The provider returned
a valid pinned response, but the top two scores (0.93, 0.81) did not meet the required margin: the capable
default was correctly retained. The reservation remains unresolved rather than recording zero spend.
The default-context single-request limit removes the need for an unsupported per-key TypeSafe cap; its
price/context evidence expires on 2026-12-09. Larger advice inputs are refused before network admission.

Native persisted recovery passed with Codex 0.166.0: Sol low session
`01a1bf99-3564-7c03-ab62-5806982cf36c` wrote an intentionally failing artifact; an unchanged frozen test
independently detected the failure. The actual process group stopped, the shared store refused a competing
attempt, and one Sol high successor `01a1bf99-5c03-7d73-8e7b-df8cf72c2f53` repaired the same artifact.
The independent check then passed and a third attempt was held. Operator configuration stayed unchanged.
This is a controlled failure-injection check of native workers plus the persisted controller, not model-quality
evidence or blanket qualification of every unattended/child launcher. Its probe-only grant never activated routing.

Claude remains held at 98% weekly utilization under the native probe protocol; the reported reset is
2026-11-09 18:00 UTC. DeepSeek reports USD9.98 prepaid credit, but automatic recharge behavior is unconfirmed.
Reflection billing requires a web login; no billing-control API was established from its public documentation.
No account balance is invented as a hard allowance. Full child/admission qualification and operator activation
remain open in T-MW8JQAKLWJ1P, with other child tasks retaining their ownership.

## Landed implementation and rollout reconciliation — 2026-11-09

#1208 is merged at `d224ae851dc2e78b09ce635d9cacfbc65b235ec0`. Head
`29e8afc82a5c99640c281cf63f676a612a083bf2` passed required `ci-ok` run `42563898145`;
post-merge push run `42566145773` passed. The separate macOS run `42566639936` failed
in the pull-launch-lock test; #1212 subsequently landed its fix. These are separate
from the installed-copy update incident: #1213 documents that #1206 enabled
`designMap.sections` before the installed version understood the key, causing project
validation to fail and update to roll back. That fix remains owned by its existing session.

Six practical tasks now describe delivered code; the activation task retains live
qualification and operator actions. Closure remains conditional on the reconciliation
PR's final-head CI. Other unfinished child tasks remain open. No activation, installed-copy
update, dispatch or drain has occurred.

Native checks from the dev copy used Codex 0.166.0 and existing dedicated worker homes:

| Check | Result / native session |
|---|---|
| OpenAI Sol medium, read-only tool cycle | pass, `01a1beee-7a51-7580-a83f-97a7a9fc7d6b` |
| DeepSeek Flash low | pass, `01a1beee-bf8b-7ba0-8195-9ef63c1ef0d0` |
| DeepSeek Flash none | pass, `01a1bef1-f6a4-7c60-9396-5025f4dbc3e1` |
| DeepSeek v4 Pro high | pass, `01a1bef1-95a9-7da2-b000-647adf14a2dd` |
| DeepSeek v4 Pro max | pass, `01a1bef2-2524-7aa2-b42e-4890bb4057d9` |
| TypeSafe Jev | pass, pinned `jev-1.14.0`, valid Noul 0.97 |
| Mirror 0.1.1 | held: dev worktree lacks interactive directory consent |
| Claude 2.1.309 | held: reported weekly utilization 98%, above probe protocol limit |

Each successful Codex run returned a random file nonce through a real shell tool and
confirmed the requested provider/model/effort from its exact native session transcript.
The operator Codex configuration hash was unchanged. Token usage was captured; paid
dollar usage remains unknown. Failed probe attempts are retained: an initial missing
probe PATH, an incorrectly requested `deepseek-pro` name (the shipped profile already
uses `deepseek-v4-pro`), the missing required catalogue field, and a Jev HTTP 422.

The latter two exposed production fixes: generated DeepSeek metadata now includes
`experimental_supported_tools`; only the exact old generated catalogue is migrated.
Jev routing advice now serializes its JSON request as the shared transport requires.
The tests assert actual wire serialization and preserve refusal of custom catalogues.

The operator approved USD50 per paid provider and confirmed no provider-enforced caps.
The activation draft records those as operator budgets, not fabricated provider allowances.
Existing keys and the OpenAI worker login need no replacement. Fresh interactive zsh
supplies the keys; arbitrary unattended launch environments are not yet qualified.
Native child ownership, recovery, full unattended admission and paid-budget qualification
remain open; single native tool cycles do not satisfy those broader surfaces.

## Takeover implementation — 2026-11-09

The checkpoint below remains historical evidence. Takeover preserved the pre-existing fixes in `32a8fa28` and
merged current main, including #1210 and #1211, without copying patches or discarding work. #1208 remains draft
until the final-head required check passes. Routing configuration remains shadow and no activation has occurred.

Implemented since the checkpoint: stable public BATCH run identifiers with distinct unit/attempt identities;
shared BATCH attempt admission and stopped-monitor completion; durable child assignments and receipts; native
identity reconciliation; activation/build/parent/durable-stage revalidation; bounded child recovery with immutable
acceptance and receipt history; and operator billing reconciliation. The shared attempt store now rejects an
unauthorized second worker itself. Fast Codex/Mirror BATCH sessions publish the router record before exposing
the native session identifier, so final usage cannot race the launch-record rename.

Focused integrated routing validation passed 44 tests, followed by focused real task-backed/taskless BATCH,
initial snapshot, text acceptance recovery and cold-ledger-cache checks. Active practical routing now reads
the effective router configuration; unavailable derived ledger evidence stays unknown without vetoing an
otherwise qualified explicit activation. Legacy routing retains its cache requirement. Backlog lint passed
942 files and all seven unfinished routing tasks passed readiness checks. Final affected validation and
final-head CI remain pending; these local checks are not suite-green evidence. The first takeover affected
run passed 4,713 tests with one skip and exposed one fixed-BATCH environment leak; the monitor now removes
its private launch-record path before spawning the native CLI. The next affected run passed 4,716 tests
with one skip and exposed a Mirror publication race: exit.json preceded the native completion record. The
monitor now writes that record first, so an exited run cannot expose a null completion state. Final validation
must include this ordering correction.
All unfinished backlog tasks remain open. Managed writable children still require a qualified ownership boundary;
provider allowances and genuine native compatibility evidence remain rollout prerequisites.

## Historical checkpoint status and ownership

This draft checkpoint preserves incomplete integration on branch `feat/practical-model-routing-integration`, based on `16dcc31d464f1ee1d7db08468a858a4fdc274521`. It is not ready to land or activate. The next session owns completing the draft, fixing checks, monitoring CI and landing through the normal repository workflow before continuing rollout. Merely polling this draft will not complete the work.

Read `AGENTS.md`, `docs/plans/model-routing.md` and the amended design baseline before editing. Work in a dedicated dev worktree. The operator explicitly requested checkpoint commit, branch push and a draft PR; this checkpoint does not claim completed acceptance. Keep the policy inactive and all incomplete tasks open. No installed-copy edits, guard bypasses or agent-side activation. Use affected tests; do not run a direct full `npm test`. Check for `.orbit/pack.md` before every push.

## Intent and policy

Implement and activate together Claude, Codex, DeepSeek, Mirror/Beam and Jev for unattended work, leaving interactive choices unchanged. Rules select model AND native effort; Jev only resolves unknown complexity, one request/five seconds with configurable .8 confidence/.2 margin; capable fallback on uncertainty. One persisted stronger retry after verified implementation failure, within existing authority and same artifact/PR; not on pending CI, permissions, missing requirements, infrastructure or budget refusal. Shared paid ledger $25/local day target, $75 total ceiling including unresolved reservations. No research campaign/shadow quota. Operator-only `orbit router activate --policy orbit-best-guess-v1`, read-only `--check`, must not invent passing evidence.

Profiles/prefs implemented in `lib/router/profiles.mjs`: extraction Flash none/Fable low/Sol low; small Beam low/Flash low/Sol low; ordinary Sol medium/Fable medium/Pro high; complex Sol high/Opus high/Astra high; consequential Astra high/Opus high. Independent consequence, reversibility, verification and characterization provenance; no cheap tier based merely on points/type/prompt length.

## Implemented, but integration is not complete

New router modules: profiles, characterization, policy, budget, advice, practical, activation, provider-home, unattended, attempts, completion, children and managed-child. Existing routing/eligibility/grants/locks/fallback/receipts/report/durable-plan modified. DeepSeek native Codex provider and separate worker catalogue/home; Mirror native effort parsing/launch; Codex delegation controls hardened. Headless routing, observations, paid admission, attempt completion/recovery integrated. Scheduled Einstein, Socrates, design-map repair/distill and run-dir coordination wrappers touched. CLI activation/check/provider-home/child commands added in `ops/router.mjs`.

Budget reserves before launch under a machine lock, retains unknown usage/crash reservations and carries those over midnight. $75 interpreted conservatively as total grant lifetime, not a daily reset. Advice uses existing System One client and rubric/cache. G5 bounded recovery exceptions explicitly versioned/max two attempts; withdrawal checked before recovery. Native observed provider/model/effort remain unknown where unavailable; never infer receipt truth from requested flags.

Children: persisted parent authority, count/concurrency, own decisions/contracts, qualified native/managed boundaries, restart idempotency, native guard/start/stop receipts, managed read-only execution, independent frozen checks and dependency release. Managed writable children remain held because a safe quiescent ownership boundary is unproven. New code needs further review and real compatibility evidence.

Docs amended: design baseline, delivery plan, ROUTER, CONFIG, PROVIDERS, changelog fragment. Existing task IDs retained and amended. Seven uncovered tasks minted (all TODO): T-MW8JQ7VS1W2T policy; T-MW8JQ856E02N Jev; T-MW8JQ8MQBBOG DeepSeek; T-MW8JQ94TJESY unattended; T-MW8JQ9MQL0XF budget; T-MW8JQA4QBE8S recovery; T-MW8JQAKLWJ1P activation. Do not close them on partial work.

## User credentials/config clarification

User says TypeSafe credentials were configured for new zsh sessions; DeepSeek signup/API credentials still need provisioning; Jev already exists in Orbit. Verified safely: `zsh -lic` has TYPESAFE_API_KEY exported to Node, `zsh -lc` does not. The operator’s interactive zsh startup references the setup. No secret printed. Existing `lib/gates/systemone-client.mjs` uses https://api.typesafe.ai/v1/systemone and jev-1.14.0; reused, not duplicated.

Prepared `~/.orbit/router/workers/deepseek/models.json` through new CLI, with no credentials or authorization. Preview files `/tmp/orbit-routing-activation-preview.json` and `/tmp/orbit-routing-interactive-preview.json` show not ready. Missing DeepSeek credentials/allowance; Reflection and TypeSafe enforced paid allowances; dedicated logged-in OpenAI worker home; Mirror G1; policy-specific compatibility evidence. Boundary qualifications were added after previews, so regenerate final check. Do not strip agent environment to bypass operator-only activation. Project config remains shadow; no activation record written.

## Outstanding implementation/review gaps

1. BATCH: taskless routing can be skipped because route-unit persists an unavailable decision, so launch-site `!decision` fallback never runs. Run IDs may collide across units. Route at initial engine snapshot/replan and preserve active assignments. Runtime recovery incomplete. Supervisor/program/background launches need full coverage audit; run-dir currently `ownModel:true`, preserving snapshot but not differentiated routing.
2. Children: BATCH parent registration missing. New child CLI is separate from legacy `router request --boundary child`; not yet durable-plan stageRoute integrated. Parent guidance/contracts/docs incomplete. Child retry handling incomplete. Managed process inherits caller sandbox, no separately proven broker; native boundaries need actual qualification evidence. Improve acceptance/scope schema bounds, beginChild build/eligibility revalidation, orphan parent handling, controller/native identity reconciliation. Review parent authority and transcript matching without permitting guessed observations.
3. Recovery: review infrastructure handling versus drain retries, and whether paid recovery admission marks `recovery:true`. Keep shared allowance, stopped predecessor/artifact ownership/CI pending invariants. Check child and BATCH paths, not only headless.
4. Spend: actual direct DeepSeek/Mirror/TypeSafe metering remains unknown, conservatively retaining reservations. Distinguish paid usage from Claude subscription token dollar estimates. Reporting owner task not fulfilled by reservations alone.
5. Native smoke: DeepSeek tool cycle blocked by absent API account/key/allowance; OpenAI dedicated login absent; Mirror writable/read-only capability evidence required. Never mark evidence passed from mocked tests.
6. Docs and mappings: add `children.mjs`, `managed-child.mjs`, helper and three child tests to coverage mappings. Primary `tests/fixtures/review-coverage.json` AND extra router-practical map needed; don't resort whole JSON. PROVIDERS line anchors likely shifted again. ROUTER still says child implementation outstanding; revise accurately. Explain G5 exceptions, child CLI, credentials environments and deferred capabilities.
7. Final testing/CI: broader prior failures had fixes but were not fully rerun. Stage new files for tracked-file coverage checks. Run affected selection after last edit, selected tests, backlog lint/checks and shellcheck; final required ci-ok on PR head and record run ID/SHA/result without evidence-only commit.

## Verification evidence

Latest completed run: `node --test tests/router-child-request.test.mjs tests/router-child-guard.test.mjs tests/router-managed-child.test.mjs tests/router-practical.test.mjs` — **30 passed, 0 failed**, log `/tmp/orbit-routing-children-full.log`. Covers child concurrent slot race/restart/dependencies/revocation, exact profile guards/native mismatch, read-only managed acceptance, policy tiers/fallback, paid concurrency/midnight/unknowns, bounded Jev, recovery and activation preview. Mock/native-process fixtures are not real paid-provider compatibility proof.

Earlier focused policy/backlog/harness/plan-check run: 134/134 passed (`/tmp/orbit-routing-policy.log`), predates children. Backlog lint 940 tasks passed; ready checks all seven passed; run-checks only policy task passed (already-passing checks documented). Shellcheck chain/launch-agent.sh passed before latest edits.

Broad affected run: 3243 tests, 3228 pass, **14 failures** (one remaining result is not a pass/fail; inspect log), `/tmp/orbit-routing-affected.log`. Ran while edits continued; stale, not final evidence. Failures: catalogue context/provider lists, PROVIDERS anchors, two coverage mapping/tracked-file checks, real cached dispatch and no-ledger shadow behavior, lock unsupported effort assumption, practical real-run receipt, two roster/report expectations and safety scanner regex.exec comment. Many were patched (legacy dispatch requires clearing, G5 receipt whitelist, DeepSeek rosters, unsupported effort ultra, scanner comment), but full regression rerun still required. Other logs: `/tmp/orbit-routing-regressions.log`, `/tmp/orbit-routing-focused.log`.

## Required continuation

First read this file and inspect the checkpoint in the assigned worktree. Complete the integration and verification gaps above, preserving the original full activation objective. Poll CI no more frequently than once per minute, fix failures, and record the final head SHA, required ci-ok run ID and result in the PR body. Keep suite-green pending until real evidence exists. Once implementation and required checks pass, mark the draft ready and land through the repository’s authorized workflow. Confirm merge before continuing rollout. Final activation also requires real compatibility checks and missing operator/provider setup; do not fabricate them or strip agent environment to bypass the operator-terminal guard.

Agent decisions to review: the $75 ceiling is a lifetime total grant (chosen over resetting it daily to preserve the stated total); unknown paid usage retains reservations (chosen over estimating zero); managed writable children remain held (chosen over admitting overlapping writers without a proven ownership transfer). These are conservative implementation choices, not evidence that the corresponding integration work is finished.
