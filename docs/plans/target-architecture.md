# Orbit target architecture (v0.2, 2026-11-06)

[Documentation index](../README.md)

This is the design the initiatives EN-1 (CI), EN-2 (harness) and EN-3 (switch-ons) implement. Each task names the
section it builds. The evidence behind it (per-source research briefs, the landing proposal and its independent
review, the Actions cost plan) lives in the operator's project notes, not in this repository; numbers quoted here are
from those primary sources. Nothing here is built until its task lands; paths under `lib/gates/`, `ops/land*.mjs`,
`ops/plan_compile.mjs`, `packs/` and the like are proposals.


The operator's 2026-11-09 rollout decision supersedes calendar trials and minimum production sample sizes as
activation prerequisites. Functional contracts, available historical replay, fault injection and bounded native
integration gate activation; the original economic and comparative-quality thresholds below remain evaluation
goals. The implemented consequence scale is `low|high`, and TypeSafe is the default Jev backend. Track actual
completion and missing acceptance evidence in [the rollout checklist](target-rollout.md).

## 1. The top layer: Meta's layering with Orbit's names

**Observed.** `orbit drain` is pure Node: 60 s tick, no model call, child processes only `git`, `gh`,
`orbit load check`, `orbit dispatch` (`ops/drain.mjs:3, 237-301, 821`; `docs/DRAIN.md:8-10`). The per-task state
machine is `classify()` (`ops/drain.mjs:89-159`): `landed | running | waiting-pr | retry | failed | free | waiting |
blocked`, attempt rows `launching → live | refused | not-launched → ended | landed`. There is no "drain template"
or workflow template anywhere (grep across ops/, docs/, chain/, templates/ returns nothing); the drain applies one
fixed loop to every task, and inside a worker's run there are no phases — the brief is flat sections
(`ops/task_brief.mjs:114-141`), with the bugfix kind's 8-step `## How` the only ordered procedure. There is no
long-lived model orchestrator: Ops is a zsh/fzf menu; the retired BATCH supervisor was the only one.

**Proposed: four tiers, each with a name, an owner and a hard rule about what it may not do.**

| Tier | Orbit name | What it does | May never |
|---|---|---|---|
| T0 **Code** | `orbit drain` (state machine), `orbit land` (§4), `orbit plan validate` (§5), `lib/gates/` rule layer (§3), the pre-launch protocol, the event gate | own every state transition; refuse with a reason; write every ledger row | call a model inside the loop process |
| T1 **Decision model** | `lib/gates/` model layer: Jev via the existing OpenRouter door (`ops/design_map_jev.mjs` pattern), System One shape, local backend later | answer the residual of a gate as a probability over 2–5 described options; abstain → escalate | decide anything whose truth is never later observable; override a rule verdict |
| T2 **Mid-tier model** | "narrator": a Haiku/Luna-class call, file in → file out, under `--max-budget-usd` | routine dispatch narration: `REPORT.md` prose, the state-record rewrite of a worker's `final.md` (§5), the operator-facing summary of a red batch, candidate-plan proposals (§9), pack compilation (§2) | hold a session; merge; edit a task file; be the fallback for a gate |
| T3 **Frontier** | the implementing agent itself (today's route), Socrates, the triage call when the deterministic oracle and T1 are both inconclusive | implement; critique a plan diff; classify a red batch the oracle could not | be called by T0 without a ledger row naming which escalation rule fired |

**The event gate (DeepSeek's code-before-LLM, Meta's step 5), proposed.** Every observation the loop makes —
PR state, check runs, run-folder changes, inbox lines (§7), STOP, operator edits to task files — passes a code gate
first: *source* (who wrote it), *scope* (which task/drain), *mode* per source (`explicit-only | candidate | ignore`),
*subscription* (an event about PR #n goes to the run folder that owns #n, never to the loop's decision path). Only
unowned residue reaches T2/T3, and only in a batch per tick. DeepSeek's ablation puts the cost of skipping this at
+37% tokens (Router pass-through, §7.1 of the super-agent article); Meta reports its orchestrator "performs zero
domain work". The residue is small by construction: with ≤2 workers it is red main, a worker that stopped without
a report-back, and an operator message.

**Pre-launch protocol (Meta's steps 1–5 and 7, all code), proposed.** Before any launch: (1) *existence* — open PR
or a worktree with commits for the task → not free; (2) *required fields* — `kind` resolves, every required tag has
a criterion with a `check`, `depends_on` all `DONE`, the typed `spec` block (§9) validates → otherwise
`blocked: incomplete(<field>)`, never a launch that yolo rule 3 then patches; (3) *reliability* — `orbit load check`,
Actions headroom, lander state (not red-paused), write-set overlap with live tasks (§9); (4) *plan currency* —
`orbit plan validate` (§5): one `replan-required`, then hold; (5) *route* — the router's decision at the declared
boundary (§7); (7) *result handling* — read the state record and the inbox, write the ledger row. Step 6, delegate,
is the launch.

**Test** (T0-1, $0, a day): replay two weeks of drain `log.jsonl` + PR history through the protocol offline; pass if
≥20% of CI/review failures map to a step that would have refused (duplicate worktree, missing criterion patched by
the agent, catch-up merge, launch while main red).

**Wrinkle → mitigation.** The protocol needs fields tasks lack today (typed spec, write-set). Mitigate: §9 adds them
with lint; until a task carries them the protocol holds with `incomplete(<field>)` and the Ops view shows the count,
which is itself the migration tracker.

---

## 2. Knowledge pack: small packs keyed by workflow, read from files at every turn boundary

**Observed — what a headless Claude worker receives at launch.** Brief ≈ 9–10 KB fixed text + task content
(1.3–20 KB) + drain note ≈ 1 KB; native/hook context: `AGENTS.md` 9,418 B (via `CLAUDE.md` import), operations list
1,507 B, yolo rules 5,663 B when on, auto-memory `MEMORY.md` up to 25 KB (`docs/MEMORY.md:5-7`). Roughly 30–70 KB
before Claude Code's own system prompt. `docs/AGENT-REFERENCE.md` (9,511 B) is loaded by nothing ("open it when a
question needs it", `:6-7`). Re-read mid-session: only the durable-plan capsule on UserPromptSubmit when the revision
changed; yolo rules and the operations list are re-injected on SessionStart `resume|clear|compact`. **There is no
PreCompact hook** (`plugin/hooks/hooks.json`). Codex and Mirror get no hooks at all (`docs/PROVIDERS.md:126-131`);
Codex reads `AGENTS.md` natively and an Orbit-managed block in `~/.codex/AGENTS.md`.

**Why placement matters more than size (observed in the sources).** Compaction Cliff: Claude Code `/compact` on
Sonnet 4.6 kept 53% of constraints after one round, 10% after five; TypeCompact's pin-constraints-verbatim kept
0.96–1.00. mem0's replication in Claude Code 2.1.278: rules held only in working context survived 3–4 of 7 after
three compactions; the same rules in `CLAUDE.md` or re-injected from a store survived 63/63, and 16/19 compactions
misfired. HarnessX: six appended reminder rules took compliance 100 → 80.7. SkillGLoW: one big base document was the
worst variant (negative in 4/12). Meta: knowledge files of a few thousand tokens per role, loaded on demand.

**Proposed.**

1. **Packs, not a pack.** `packs/<workflow>.md`, compiled (T2 call, reviewed by PR, then frozen) from `AGENTS.md`,
   `docs/AGENT-REFERENCE.md`, the kind template and the design map's directive snippets, one per workflow × phase:
   `implement-bugfix`, `implement-feature`, `implement-docs`, `implement-refactor`, `implement-hook`, `implement-ops-view`,
   `land`, `repair-red`, `triage`, `plan`, `review`. Cap: **≤3,000 tokens each**, lint-enforced; every rule is an id'd
   bullet (`R-xxxx`) so Einstein's counters (§8) and replace-by-id apply. The kind templates are already the right
   unit (1.5–3.5 KB each); the packs absorb them. `AGENTS.md` shrinks to what every session needs (the two-copies
   rule, the guards, where the packs are) — target ≤4 KB.
2. **Two classes inside a pack, marked.** `## Pinned` (constraints and procedure: acceptance criteria text,
   merge rules, `depends_on`, the never-dos) and `## Guidance` (beliefs and preferences). Pinned text is what the
   compaction verifier checks byte-equal (TypeCompact's Alg. 1, applied by section rather than by classifier —
   Orbit's files are already sectioned).
3. **Where it is read — the fix.** The pack is *not* in the brief. It is a file in the worktree
   (`.orbit/pack.md`, written by dispatch) and is delivered by:
   - Claude: SessionStart on `startup|resume|clear|compact` injects the `## Pinned` section verbatim (≤1.5 KB) plus a
     one-line pointer to the pack path; **add a `PreCompact` hook** that writes the current pinned block and the
     state record (§5) to `.orbit/checkpoint.md` so the post-compact SessionStart can re-inject from a file, never
     from the summary; UserPromptSubmit re-sends only on pack revision change (the durable-plan hook already does
     this for the capsule — same mechanism, `plugin/hooks/durable-plan.mjs:5-8`).
   - Codex: the Orbit-managed block in `~/.codex/AGENTS.md` becomes a pointer; dispatch writes the pack to the
     worktree and the brief says "re-read `.orbit/pack.md` before every push and after any context summary".
     Codex has no hooks, so this is prose, and the ledger records `pack_delivery: prose` so Einstein can measure the
     asymmetry (§8).
   - Mirror: pack prepended to the single `mirror exec` turn (one turn, nothing to re-read).
4. **The brief carries the task; the pack carries the harness.** The brief keeps Objective, criteria, Where to
   work, Final message; it drops the 4.5 KB "How to finish" prose, which becomes the `land` pack's pinned section.
5. **Standing rules live in re-read files (your point 10).** `batches/DRAIN-NOTE.md` and the merge rules move into
   the `land` pack's `## Pinned`; a handover (worker retry note, orchestrator checkpoint) never copies rules, it
   names the pack revision.

**Tests** (K-1 to K-3): (a) the cliff on Orbit content — 20 past task files in context, `/compact` ×3, grep each
criterion verbatim; the mechanism is confirmed if <80% survive (half a day, <$10); (b) pack delivery — plant 10
pinned facts, force 3 compactions, quiz: ≥90% recall, 0 confident-wrong, via the hook path (a day); (c) size — measure
the share of a worker's first prompt that is harness text before and after; target: harness text ≤12 KB per session
and ≤3 KB re-injected per boundary.

**Wrinkle → mitigation.** Compiling packs with a model risks the brevity bias ACE describes. Mitigate: the compiler
may only *move and merge* existing rule bullets, never paraphrase a pinned one (lint compares pinned bullets
byte-equal to their source); Guidance may be paraphrased and is where Einstein's deltas land.

---

## 3. Jev for judgement calls, embedded in code first

**Observed.** Jev is in production in Orbit: `ops/design_map_jev.mjs` reranks design-map results with
`typesafe/jev-1.14` (snapshot `-20261014`) through OpenRouter (`OPENROUTER_API_KEY`), window 50, 2 attempts, 30 s
timeout, stop after 4 consecutive failures, **5-minute cooldown, then silent fallback to cross-encoder order**
(`ops/design_map.mjs:331-361`); adopted on evidence (`docs/research/design-map-jev-rerank-larger.md`: 101 vs 70 of
160 queries useful in the top 5, McNemar p = 7.8e-7). It was rejected for prior-work retrieval on frozen gates
(`docs/research/jev-results.md`: recall fine, reading +38%, Haiku matched it free). The October
prototype used TypeSafe's own door (`/v1/systemone`) and stays a manual experiment. "Jev never owns tasks
and observation triggers no model call" (`docs/CONFIG.md:626`).

**On "not firing lately" (inferred, to verify in the product repo).** The production client's failure mode is
exactly "stops quietly": four failures → cooldown → fallback order, with nothing in Ops. An expired or mis-scoped
`OPENROUTER_API_KEY` (or a Jev snapshot rename) presents as the design map simply ranking a little worse. Today's
check of 2026 primaries found no reported Jev outage or auth change; what it found is that the vendor's Python
adapter had one breaking SDK change (0.2.0, msgspec → pydantic, 2026-09-18), that gateways document the endpoint as
`POST /v1/decisions` with model `jev-latest` while self-hosted llama.cpp speaks `/v1/systemone` (two spellings — a
client must know which door it is on), and that gateway docs advise pinning a version for reproducible judgements —
Orbit's `jev-1.14` snapshot pin is right; a snapshot that disappears from OpenRouter would look exactly like the
symptom. First fix before any new gate: `orbit gates check` (below) and a line in TOKENS/headroom showing
`jev: ok | auth | model-missing | cooldown`.

**Proposed: `lib/gates/` — one module, three layers behind one interface, rules first.**

```
decide(gateId, state) → { verdict, q, layer: rule|model|fallback, policy_version, canonical_order, abstained }
```
- **Registry** (`lib/gates/registry.mjs`): per gate `{id, options: {name: description} (2–5), canonical_order,
  state_builder (code), rules (ordered predicates → verdict), model: {backend, τ, selection_set_hash, fitted_on},
  fallback: deterministic | socrates | operator, truth_source (how the outcome is later observed), mode:
  audit | enforce}`.
- **Layer 1, rules (ships first, no model).** Each gate starts with the predicates Orbit already has. The gate
  interface, ledger row and audit mode are built and exercised with rules alone; the model slot is `null`. This is
  "embed in code at first".
- **Layer 2, model.** The same `decide()` calls a System One client — the OpenRouter door Orbit already uses
  (`openrouter.ai/api/alpha/decisions`) with the `design_map_jev` retry/cooldown code lifted into
  `lib/gates/systemone-client.mjs`; backend switchable to hosted TypeSafe or a local llama.cpp (`/v1/systemone`,
  Kev-4B Apache-2.0) by config, same request shape. Threshold on `max(probabilities)`, not the `confidence` field
  (JEV-as-a-Judge §4: the two correlate 0.95–0.999, and `confidence` is undefined across backends). Explicit
  abstain option; abstain always escalates. Canonical option order stored with τ; two-order averaging on
  high-stakes gates (reordering grew the failure set 27–29% at stable accuracy).
- **Layer 3, fallback:** deterministic default, Socrates, or the operator, per gate. A gate may suppress Socrates
  only where its error is a wasted call later caught by CI, never where it hides a regression (Rao & Callison-Burch:
  96% of LLM verdicts repeat Jev's confident errors).
- **Audit before enforce** (TrueFoundry rule): every gate runs ≥1 week in `audit`, writing
  `{gate, layer, verdict, q, truth (when observed), policy_version}` to the ledger beside the outcome; `enforce` only
  after Einstein reports precision on ≥100 real decisions. **Fail-open with an alert**: a dead backend reverts to
  layer 1 + fallback and raises `gate_error_rate` in Ops — never a silent cooldown again.
- **`orbit gates check`**: one request per configured backend with a known-answer fixture; reports `ok | auth |
  schema | cooldown | timeout` and the snapshot id. Run at drain start and daily.

**The first gates, chosen by the three criteria (few described options, truth later observable, a wrong confident
answer costs a wasted call, not a hidden regression)** — and informed by the landing proposal, whose two LLM
call-sites become gates here:

| Gate | Options | Rule layer (ships first) | Model residual | Truth source |
|---|---|---|---|---|
| `ci-failure-class` (landing call-site a) | flake / regression / environment / infrastructure / abstain | failing test on quarantine list → flake; fails on tip too → not this PR (pre-existing); runner-acquire error → infrastructure; new failing test introduced by this diff → regression | the rest, from `{failing tests, first error line, diff stats, rerun outcome}` | the Linux rerun on batch tree and tip (landing proposal L2 step 6), and the eventual green |
| `macos-only-class` (review C.6) | timing-flake / darwin-real / abstain | test in the Darwin timing quarantine → timing-flake | the rest | macOS rerun of F on batch tree |
| `risk-tier` (landing call-site b, ordering) | low / medium / high | paths touched ∩ hub files, diff size bands, prior red rounds, `route.class: irreversible` → high | `score` question only to refine within a band | lands green / red-at-landing |
| `needs-socrates` (§5) | additive-only / changes-pinned / abstain | append detector says additive and no pinned section changed → additive-only (no Socrates) | the rest | operator adjudication sample + CI |
| `stuck-worker` | retry-same / reroute-family / route-operator | RRR ≥ 0.5 over ≥3 cause entries → reroute (Honest Lying) ; 2 attempts → operator (today's rule) | none at first | next attempt's outcome |

**Tests** (G-1 to G-4): rule-only replay over 30 days of `## CI attempts` and amendments — ≥30% of cases decided
by rules with zero false short-circuits on operator review ($0, half a day); `ci-failure-class` in audit for a week
(~180 landings) — precision ≥0.95 on `flake` vs the recorded cause (zero extra CI); Orbit's own paired-economics rule
from the Jev evaluation — decision model vs Haiku vs rules on the same items, adopt only if it beats both on cost per
correct verdict; τ fitted on ~100 labels with a held-out 100, cascade ≥ fallback −2 pp at ≥50% acceptance.

**Wrinkle → mitigation.** Jev's hosted availability is outside Orbit's control (the current symptom). Mitigate: the
interface is backend-neutral, `gates check` makes outages visible, and a gate in `enforce` with a dead backend
degrades to layer 1 + fallback, which is exactly today's behaviour.

---

## 4. The merge coordinator: the boring fix

**Observed.** There is no coordinator process. `authorisation.merge: coordinator` is a BATCH plan term where "the
coordinator" is the unit agent itself (`chain/briefs/AGENT.md:310`; `chain/plan-check.mjs:197`). The drain never
merges (`docs/DRAIN.md:254`). Each drained worker merges its own PR, told by four sources that disagree: the drain
note ("merge it yourself once its checks pass"), `batches/DRAIN-NOTE.md` (watch `ci-ok`, then `gh pr merge --merge`;
never `--auto` before `ci-ok`), the brief, and yolo rule 4 (`--auto` at once; if behind, merge base). The rule-bypass
guard refuses `--auto` until `ci-ok` reports and refuses direct merges when `BEHIND` or `DIRTY`
(`plugin/lib/rule-guard.mjs:213-231`), so the behind-base instruction *forces* the catch-up merge the cost plan is
removing (31 in five days). CI: no paths filter, `test-macos` on every PR, `ci-ok` the only required check, no merge
queue, zero `merge_group` runs ever.

**The one requirement from the cost plan (observed):** land each tested batch so that main's tip *is* the tested
SHA (fast-forward), because per-PR merges put untested prefix trees on main and forfeit exact-SHA reuse (review C.1;
cost plan lever #4, §5). Everything below is the simplest design that meets it and answers review items C.3–C.11.

**CI remediations this design assumes** (from the options report for T-MW3D1IG4VN7T, 6 Nov).
Measured there: a full run costs $1.22 median ($1.39 p90) at 272 test files; there are 1.41 full runs per main push
and 28 pushes a day (≈ 20 code); spend is ~$51 a day against a $5.60 share. The GitHub plan is Enterprise Cloud, so
hosted macOS concurrency is 50, not the 5 `chain/headroom.mjs` assumes. Where each of the report's items lives:

| Report item | Here |
|---|---|
| 1 catch-up rule removed | §4 "Agents stop merging"; §11 step 0 |
| 2 test selection on PR + ten-test floor (0% fall-open, ~2% real misses) | the L0 pre-screen that §4.2 requires before `ready-to-land`; specified in the cost plan, not here |
| 3 `MACOS_ON_PR=false`, Darwin subset per landing tree, full macOS 2×/day on a schedule | §4.4 runs the subset on `land/**`; the scheduled full run is part of the release gate below |
| 4 control jobs folded into `ci-ok` | cost plan; no interaction with the lander |
| 5 repository-scoped stop budget on Orbit | **required before the lander lands**; a stop halts Orbit's workflows only, and the governor (§4.9) reads the meter it creates |
| 6 test pruning | hygiene; independent of this design |
| 7 batched landings by fast-forward + exact-SHA reuse | §4 steps 3–5 |
| 8 owned Mac | deferred, as the report says |
| 9 scheduled full gate + affected-on-main | **the fallback if the lander is not landing by month end**: switch `test.yml` to affected-on-main + a full run 2–3×/day; the lander design does not change |
| 10 docs change lane | cost plan; independent |
| hub-file fragments | barrier files, §4.3 |

The report adds two things the design itself must carry:

- **The release gate comes first** (T-MW1RBMCMXLC3). `orbit update` moves only to a tag cut from a green *full* run.
  The pre-launch protocol's reliability step (§1) and the lander's red-base rule (§4.7) read "last green tagged
  tip", not main's tip. Then neither a Darwin defect outside the subset (a window of up to 12 hours) nor a reduced
  PR gate can put untested Orbit under the product's agents, and drain does not stall on a stale red.
- **The governor is a dollar rule, not a slot rule.** With 50 macOS slots there is no capacity reason for depth 0,
  only the budget one. `chain/headroom.mjs`'s cap of 5 should be corrected in the same change.

**Proposed: `orbit land` — a single-writer, CAS-protected, stateless tick loop.** Same shape as `drain` (reads
GitHub fresh each tick; state reconstructable from GitHub plus one record file), ~300 lines plus tests.

1. **Lease (C.5).** One lander per repository: a local pid lock like `drain.json`'s, plus a GitHub ref
   `refs/orbit/land-lease` updated with the Git data API's expected-sha compare-and-set (`PATCH /git/refs/...` with
   `sha` + `force:false` fails if moved). Lease TTL 10 min, renewed each tick; a second lander refuses. The lease is
   the only cross-machine state; everything else is in the batch record and on GitHub.
2. **Candidates.** Open PRs with label `ready-to-land`, green pre-screen (`ci-ok` from the L0 job), not `DIRTY`, and
   — new — a **pinned head SHA** recorded when the label was applied. If the head moved since (C.4), the PR is
   dropped from this batch, relabelled `ready-to-land` with the new SHA, and a comment names the reason. Labels are
   advisory; the **batch record** `<state>/land/<batch-id>.json` `{prs: [{number, head_sha}], base_sha, tip_sha,
   run_id, state}` is authoritative.
3. **Build the tip.** Sequential `git merge-tree --write-tree` from `base_sha` over the candidates in order (plan
   order → age → `risk-tier` low first); a conflicting PR gets `conflict` + the exact tip SHA to merge, and is
   handed back to its author (never a central resolver). Batch size from the controller, start 3, bounds [1, 6]; a
   **maximum wait of 20 minutes** from the oldest `ready-to-land` (C.7): when it expires the batch is whatever is
   ready, including 1. Barrier-file PRs (`CHANGELOG.md` until fragments land; `docs/REVIEW.md`; `review-coverage.json`)
   batch alone.
4. **Test once.** Push the tip to `land/<batch-id>`; `test.yml` runs the full Linux matrix + the Darwin subset on
   `push: ['land/**']`, `cancel-in-progress: false`. No speculation (depth 0) until the governor exists (C.11).
5. **Land = fast-forward.** On green: `git push origin land/<id>:main` (fast-forward only). GitHub marks the PRs
   merged, the main push run reuses by `head_sha` (lever #4), and the record moves to `landed`. If the push is
   rejected because main moved (C.3 — an operator merge, a revert, a stray `--auto`): nothing landed, record →
   `rebuild`, next tick rebuilds on the new base. This is the CAS for free the review asked for. Branch deletion is
   explicit (`gh api -X DELETE .../git/refs/heads/<branch>` per landed PR), since push-merged PRs may keep theirs.
6. **Red batch.** The oracle is code first: rerun the failing files F on the batch tree *and* on `base_sha`, Linux,
   bounded 10 min; `ci-failure-class` gate (§3) decides the residual. macOS-only failure (C.6): explicit branch —
   rerun F on macOS on the batch tree; if red there and not on the Darwin timing quarantine → `darwin-real`, bisect;
   if on the quarantine → flake, land. Bisect by files over prefixes, evict only the confirmed culprit
   (`red-at-landing` + failing files + prefix tree), rebuild the rest. Second consecutive red on the same PR with the
   same signature → `test-failure`, route to operator (yolo rule 4's ceiling kept).
7. **Red base (C.9) — one rule.** The lander pauses while main's tip has no green run, *unless* the red is
   pre-existing (fails on `base_sha` with the same failing files, recorded in the batch record) and every failing test
   is quarantined; then it lands. "Fails on both → land anyway" without quarantine is removed.
8. **Crash.** A tick finds the record: `building` → rebuild; `testing` → re-read the run; `landed` → verify main's
   tip contains `tip_sha`, else `rebuild`. Nothing is landed by halves because the only landing action is one
   fast-forward push.
9. **Governor (C.11).** Until the Actions meter (T-MW3D1HUOOO2T) exists, a comment and one hard rule: depth 0.
   When it exists: >80% of Orbit's share → batch floor 4; >95% → hold and surface.

**Amendment (2026-11-11, T-MWBJ85R4J7EA).** Under `landing.direct: when-idle`, off by default, an idle lander with one
ready pull request merges it on GitHub on the check it has passed, and the merge commit is tested by its own push run
after it lands, not before. The requirement above then holds for batches only. It is bounded by one unjudged landing
at a time, the red-base pause, and version tags only from a green full run (docs/LAND.md, 'Landing at once when idle').

**Agents stop merging.** Yolo rule 4 becomes: "push, open the PR, apply `ready-to-land`, write the final message;
never `gh pr merge`, never merge the base unless the lander comments `conflict` with a tip SHA." `batches/DRAIN-NOTE.md`
carries the same text as the interim; the rule-bypass guard adds `gh pr merge` to its refusals when `orbit land` is
configured (`.orbit/config.json` `landing.authority: lander`); STANDING-GRANT's `authorisation.merge` gains the
value `lander`. The queued-handover path (`unit-end` with `merge_sha: null`, `pr-landed` later) is the default, so
no worker polls for 20–90 minutes (C.7). CHANGELOG line required (adopter-visible).

**Where it runs.** On the operator's Mac under `orbit land` first (free, same code as drain); a `workflow_run`
sweep later only if the lease is on GitHub as above.

**Tests** (L-1 to L-4): replay two weeks of PR history offline through the lander — batch pass rate, would-be
full runs per landing, zero cases where a red PR would have landed ($0, a day); kill the lander 10× at random
phases in a scratch repository — 0 duplicate or partial landings; push to main from outside during `testing` —
fast-forward rejected, rebuilt, nothing lost; macOS-only branch on the 8 historical macOS-only failures — 6 timing
classified flake, 2 real classified real.

**Wrinkle → mitigation.** "Who merged" changes in GitHub's UI (review F.3). Mitigate: the lander comments on each PR
with batch id, tip SHA and run id; the PR body's `## CI attempts` gets the lander's row via the ledger. A transient
prefix tree never reaches main, which answers F.4.

---

## 5. PlanFence and reasoning compaction: one mechanism, three places

**Observed.** `orbit plan` record: `{plan_id, revision, parent_revision, goal{text, source}, steps[{id, text,
status, depends_on, native_ids, semantic_revision, requirements_ref}], bindings, extensions, event}`; full history
kept; CAS on `--expected-revision`; capsule ≤1,600 B restored on SessionStart including after `compact`
(`lib/durable-plan.mjs:100-160`; `lib/durable-plan-claude.mjs:14, 111-141`). **Absent:** `derived_from`, per-step
`result`, `superseded_by`, any validation at protected actions, any creator on the drain path. Report-back today is
prose: "End with a short report: what changed (files), each AC with its check result, the PR, decisions you made, and
anything left undone" (`ops/task_brief.mjs:141`); BATCH's `unit-end` JSON exists but is retired.

**Proposed — the mechanism.** A *derived record* is anything a session or the loop writes that was computed from
other records; it carries exact parent ids, and before it is acted on a code check compares cited heads with current
heads. Applied at:

1. **Plans (PlanFence).** Every revision gets `derived_from: {task_file_sha, deps: {id: status}, base_sha,
   kind_template_sha, pack_revision, socrates_profile_hash}`. `orbit plan validate` runs at dispatch, land and
   amend: mismatch → exit 3 `replan-required` naming the deltas, once; second mismatch → block. Drain creates the
   plan at dispatch from the task's criteria (`ORBIT_PLAN_BINDING=task:<id>` is the existing attachment path), so
   every drained task is revisioned without the agent doing anything. Evidence: live study 30/30 valid vs 0/30 for
   owner-head freshness; 231 ms stall per action in replay. Add Cloudflare's `result` (short text or `§sha` handle)
   and `external_job_id` (PR number, CI run id) per step, and a `phase` stash on the loop (`dispatched-awaiting-
   report`) so a restart resumes instead of re-dispatching.
2. **Amendments (append detector, code).** Parse the plan into keyed blocks; reject a revision if a step id appears
   twice, if the diff is tail-only with every prior block byte-identical, or if `## Status`/`## Next` exist in more
   than one copy; reject a *silent rewrite* if a pinned section is not byte-identical. Exit 3 "rewrite the status
   block". Mechanism: an appended plan is a rival value for the same key, and one rival multiplies retrieval loss
   9–110× while neutral filler costs nothing (Liu, 126k trials). This is the rule layer of the `needs-socrates` gate.
3. **Reasoning (compaction).** Three places where reasoning is compacted, each deterministic:
   - *Worker report-back* becomes a typed **state record** — `{facts[], numbers{}, uncertainty[], conclusion,
     next_action, changed_paths[], ac_results{id: pass|fail|skip}, pr, decisions[], left_undone[]}` — written to
     `final.json` beside `final.md`; the loop *replaces* the plan's status block with it, never appends. Hristov
     (REALM 2026): rewriting prior reasoning into state records cut subsequent reasoning tokens −32% pooled
     (151/172 continuations shorter), removed re-verification turns (11/18 → 0), SWE-bench Verified Mini spend −40%
     at equal score; break-even 1.76 continuations. The T2 narrator produces it from `final.md` when the agent did
     not emit JSON (Codex, Mirror), with the paper's own guard: skip blocks ≤12 words, use a cheap model.
   - *Worker compaction* (Claude): the PreCompact hook from §2 writes the pinned block + current state record to
     `.orbit/checkpoint.md`; post-compact SessionStart re-injects from the file. Transparent-compact's finding is the
     justification: deterministic checkpoints recalled 95–98% of planted facts vs 51–75% for model summaries, and
     commitments 74 vs 64; header "a record of what was said, not verification"; re-orient block "re-read required
     docs, check git status, re-read files before editing".
   - *Tool output* goes to an obs store: `<state>/obs/<sha1>.txt`, context sees `§sha head…tail (rc, n lines)` plus
     one deterministic verdict line; `recall §sha` returns exact chunks under a per-tick budget (ARC: NIAH 99.0–99.8%
     vs 36.8%/2.9% full context). `## CI attempts` cites `§sha`. For Claude this is a PostToolUse hook on Bash output
     over N lines; for the loop it is how `gh` output is stored.

**Socrates on the drain path, two points only:** plan creation when `consequence: high` or `route.class:
irreversible`, and amendments the `needs-socrates` gate marks `changes-pinned`. It reviews the diff since the cited
revision, not the document.

**Tests** (P-1 to P-4): plan-currency replay over 30 days — task file or dependency changed between plan creation and
dispatch in ≥5% of landings ($0, a day); state-record A/B on 20 drain tasks — ≥25% fewer amendment/orchestrator
tokens at the same landing rate (~$30); kill mid-tick ×10 after the phase stash — 0 duplicate dispatches; obs-store
replay of one week — ≥40% fewer loop-context tokens with unchanged decisions on 20 replayed ticks.

---

## 6. The shared structured state ("blackboard"), with the papers' improvements

**Observed.** Nothing in Orbit is called a blackboard; the research note that recommends one
(`docs/research/program-report-team-practices.md:41`: a worker's claim enters the shared ledger only after the manager
verified it) is not implemented. The shared state is: backlog task files on `main` (atomic writes, a status lock,
no revision field, history = git, changes reach main only via PR); `<state>/drain/<id>/{drain.json, attempts.jsonl,
log.jsonl, states.json}` (single writer, `states.json` write-only); run folders `<state>/dispatch/<run>/`; the
per-worktree durable plan (the only revisioned store, not shared); and locks (launch mkdir lock, worktree claims).
Agent-to-agent context is dependency PR numbers in the next brief's note. If "the blackboard" means a component in
the product repository, this section still applies to Orbit's own state and should be mapped onto that component.

**Proposed improvements, each from a named result.**

| Improvement | Mechanism | Source |
|---|---|---|
| **Revision + CAS on task state** | `revision` in task front matter; `ac`/`done`/`route` writes carry `--expected-revision`; a stale write exits 3 | DSH agent-team task board; `orbit plan` already does this |
| **Lineage on every derived record** | `derived_from` on plans (§5), on batch records (`base_sha`, PR heads), on Einstein proposals (cited landings) | PlanFence |
| **Typed sections, pinned vs mutable** | task file sections tagged: `acceptance`, `depends_on`, `merge rules` = pinned (byte-equal check after any model-written edit); `## Status`, `## Found work` = mutable, one copy | Compaction Cliff / TypeCompact |
| **One value per key** | `states.json` and the plan hold one status per step, one CI verdict per PR; superseded values move to a decision log with `superseded_by` | Liu (rival values); ReCAP stale-by-overlap |
| **Verification strength on every fact** | `verified: none | agent | tool | customer` on AC results, lessons, proposals; only `tool`/`customer` count as evidence | Zep; the team-practices note's own rule |
| **Attempt families** | retries of one task are one family in every count | Zep |
| **Protected set in any context assembly** | operator messages + latest status per task/PR are never dropped first | ReCAP |
| **External job ids + phase stash** | `external_job_id` (PR, run id) on plan steps and batch records | Cloudflare |
| **Invalidation rows** | when the lander moves the tip, append `{task, files}` for every live task whose write-set intersects the landed diff; the worker's pre-push hook and the pre-launch protocol read the latest | landing proposal L1; PlanFence |
| **Termination conditions as data** | drain/land end on wall-clock, "no state change for N ticks", or STOP — written to `log.jsonl` with the reason | Anthropic patterns |
| **`states.json` becomes readable** | the loop reads it back at generation start (§10) as the phase stash; still rewritten each tick | — |

**Test** (B-1): add `revision` + CAS and replay 10 drains with 2 workers — 0 lost updates, 0 double-claims ($0, a day).

**Wrinkle → mitigation.** A revision field on task files touches every write path (CLI, agents, PRs). Mitigate:
unset revision is accepted for one release (`orbit update` migration adds it), lint warns, then requires.

---

## 7. Intra-agent communication: the steer

**The steer in one line: implementing agents in silos; a structured inbox, not a room; the planner's capability tag
plus the implementer's confidence number as the routing signals; routes applied only at phase boundaries expressed
as child spawns or fresh sessions, so no prompt cache is ever broken in place.**

**Evidence, from the additional research (per-source briefs in the operator's project notes).**

- *Everyone who ships code agents at scale converged on hub-and-spoke.* Anthropic's research system: workers with
  their own context, one spawn prompt (objective, output format, tool guidance, task boundaries), results back to
  the lead only, "subagents can't coordinate"; token usage explained 80% of outcome variance. Codex subagents: the
  parent does all orchestration, waits, consolidates; no peer messaging documented; per-child model/effort is set at
  spawn. Cognition's "Don't build multi-agents": the failure is decomposing *one coherent task* across agents that
  cannot see each other's decisions — not running independent tasks in parallel, which is Orbit's unit (one task,
  one PR, one linear trace). Claude Code agent teams (task list + per-agent inbox + gate hooks) exist but are
  disabled under `claude -p`, so a team is not available to Orbit's workers at all.
- *The chat-first frameworks fail elsewhere.* MAST (1,642 annotated traces, 7 frameworks): specification 11.8%,
  step repetition 15.7%, termination 12.4%, reasoning–action mismatch 13.2%, no/incorrect verification 8.2/9.1%;
  **information withholding 0.85%, ignored peer input 1.9%** — the two communication-content modes sum to under 3%.
  The interventions that moved ChatDev were a clearer role hierarchy (+9.4%) and objective-level verification
  (+15.6%). The one study that varied the channel (C2C, a discrete-event *simulation*) found periodic chatter slower
  than silence on complex work and 66–83% of useful traffic was help-requests to the manager, not peer-to-peer.
  Cohere (read earlier): <1 worker↔worker message per task, no reward gain, cheap-model teams lost 4–7 points.
- *The inbox already exists for Claude.* Cross-session messaging: every `claude -p` session binds a Unix socket
  (`CLAUDE_CODE_MESSAGING_SOCKET`, token in `CLAUDE_CODE_MESSAGING_TOKEN`); any script can post a line; messages are
  tagged "from another session, not from you", cannot approve permissions or run commands; loops are throttled
  (per-sender limit, identical repeats dropped, ≤50 queued); a `-p` worker needs `crossSessionInbound: accept` in
  `--settings`. That is Parley's Stop-hook delivery and peer stamping, shipped by the vendor.

**Proposed.**

1. **Silos.** One task = one agent = one worktree = one linear trace. Shared intent lives in the task file's typed
   `spec` (§9) and the plan revision, never in peer messages. Two live tasks that would conflict in *intent* are the
   pre-launch overlap check's problem (`effects.writes` ∩ live write-sets → hold), which is what Cognition's
   argument actually asks for.
2. **Structured inbox, two directions, no fan-out.** Orchestrator → worker: one-line notices with a plan revision
   and ids — `main moved to <sha>; your base files X changed; invalidation #n`, `CI for PR #n: <verdict> §sha`,
   `lander: conflict, merge tip <sha>`. Worker → orchestrator: `help` / `clarify` / `report` lines (C2C's only useful
   traffic), and the **confidence** number at report-back (below). Store of record: `inbox.jsonl` in the run folder
   with the A2A-vocabulary envelope from v0.1 (`{messageId, contextId, taskId, referenceTaskIds, from, kind, status,
   parts, metadata{plan_revision, provenance, verified}, ts}`). Delivery: Claude via the session socket (rate-limited
   Orbit-side to one notice per landing); Codex via a file the pack tells it to read at phase boundaries and before
   every push (no hooks, so prose — logged as `delivery: prose`); Mirror none (one turn). Never worker ↔ worker.
3. **Routing signal = planner tag + implementer confidence, consumed at boundaries.** The planner (§9, cheap models)
   emits per task a verbalised difficulty/capability tag — VDAR's dimensions minus multilingual (reasoning,
   comprehension, instruction-following, agentic, knowledge, coding) plus Orbit's write surface and `consequence` —
   into `spec.capabilities`. VDAR's ablation: retrieving past outcomes on the verbalised analysis routed better than
   on the raw query (RouterBench reward 48.6 vs 42.4), and the router stays inside its data boundary ("task text is
   never read" — it reads the tag). The implementer's report-back carries `confidence: 0–100 + one reason`. The
   Argonne/Oregon State result (Omni-MATH, n=4,181): self-reported risk predicts failure well (AUROC 0.88) but which
   expensive protocol pays poorly (0.73); the confidence gate solved 78.0% at 45.0K tokens vs 73.8% at 71.3K for a
   frozen LLM router, and trained text routers were *worse than tier-majority*. So: **the tag picks the tier at
   dispatch (cheap | standard | frontier) through the existing code router's matrix; confidence picks escalation at
   the next boundary (re-review, N fix children, bigger model); nothing learned until ~100 tagged launches exist,
   and then only as a kNN over Orbit's own outcomes** (HM-Router/Routing Plateau from the earlier briefs).
4. **Phase boundaries are where routes change, and only there — made precise.** Facts: each Claude model has its own
   cache; switching models recomputes the whole request; on Opus 5.5 / Sonnet 5.5 / Haiku 5.5 / Fable 5.1 via API or
   subscription an *effort* change keeps the cache (not through Bedrock/gateways; Fable since 2.1.260); `/compact`,
   tool-set changes and `/model` break it; a spawned subagent has its own prefix, a fork reuses the parent's. OpenAI:
   `model` and `reasoning.effort` are in the rendered prefix (cold on change), GPT-6+ can change effort via
   `configuration_update` without losing it — whether `codex exec` emits that is undocumented. And the fact that
   settles the design: Claude Code scopes the cache to machine + directory + git snapshot, so **every Orbit worker
   already cold-starts** — the only cache worth protecting is the one inside a task. Hence phases are separate
   launches or child spawns with a hand-off (the state record, §5), never an in-place switch:
   `plan` (cheap, §9) → `implement` (tier from the tag) → `fix-ci` (confidence-gated: same session continues if
   confidence ≥70 and first red; else N=2–3 fix children from the same hand-off with CI as the selector — Turn-BoN's
   gains concentrate on looping, undiagnosed retries and unfailable tests, at bounded cost) → `review` (Socrates
   when the gate says so). Effort-only changes may happen inside a phase on the named Anthropic models, after the
   cache test below confirms it on Orbit's auth mode.
5. **Log it.** `cache_read_input_tokens` / `cache_creation_input_tokens`, auth mode, tag, tier, confidence and
   boundary per launch in `launches.jsonl` — the OpenSquilla record from v0.1 with the two new fields.

**Tests** (C-1 to C-5): notify on vs off over 20 drain runs — stale-base CI failures per landing down, worker tokens
up <5% (a few hours, no infra); audit 30 recent reports for the four spawn-prompt fields and duplicated work; cache
ratio from 20 `claude -p --output-format json` runs — read/creation >0.8 after turn 3, then an A/B of an effort change
mid-task on Fable vs Opus to confirm the documented behaviour on Orbit's auth mode; confidence vs outcome on 50 tasks
— AUROC >0.75; tag backfill for the last 100 launches, leave-one-out kNN (k=10) predicting pass/fail per route — AUROC
>0.7 before any live routing. Plus the explorer/worker pilot: one cheap `plan` child + incumbent `implement` vs the
single incumbent on 10 tasks, cost per green landing.

**Wrinkle → mitigation.** Codex and Mirror get a weaker inbox (prose, no socket) → log delivery per harness; Einstein's
cost scanner shows whether the asymmetry costs landings before anything more is built. `-p` holds messages from a
bypass-permissions sender by default → start workers with `crossSessionInbound: accept`. The inbox could become a
chat by accretion → the envelope `kind` enum is closed (`notice | help | clarify | report | status`) and the schema
validator rejects anything else.

---

## 8. Einstein v2

Agreed points (a)–(e) stand as specified in v0.1 §T7; nothing is re-argued here. The changes this document adds:

- **Re-pointed focus (b).** The first scanners run over orchestrator events, not task text: catch-up merges (→0
  after §4), appended amendments (§5), gate escalations and layer hit rates (§3), `replan-required`/block counts,
  invalidation rows (§6), inbox delivery loss (§7), pack-delivery asymmetry by harness (§2), lander outcomes
  (batch pass rate, evictions, oracle verdict split). Each is a `pattern_key` in attempt families with 3/2/30.
- **The promotion gate is executable (a).** Value on the next window's real landings, paired, anchor rule, sign
  test; "helpful" only on `tool`-verified green; candidates are PRs; Einstein never writes a brief. Rules are id'd
  bullets in the packs (§2) so replace-by-id and counters work.
- **Heterogeneous verification (c)** uses the three families Orbit already runs; a fourth needs a `PROVIDERS.md` row.
- **`briefs-report.mjs`** reads drain run folders and reports pass^k by pack revision, not pass@1 by brief sha.

---

## 9. Planning: MCPP over typed task specs, with a CGAP-style validator and Cohere's division of labour

**Observed — what is typed today.** Ids, status, owner, points, the `depends_on` graph (lint: exists, no self, no
cycle), `kind`, `route`, `unblock`, `origin`, `actuals`, `defects`, `blocks: [{task, ac, evidence}]` claims
(`lib/task-claims.mjs:3-21`), and each criterion's `covers` tag + `check {command, expected_exit, timeout_s}` +
`done` (`ops/backlog_cli.mjs:19-57, 320-329`; `ops/readiness.mjs`). Kind templates require tags per kind
(bugfix: regression-test, suite-green; feature: behaviour-test, docs-updated, suite-green; …). **Free text:** title,
criterion `text`, and the whole body — scope, approach, interface, inputs and outputs, boundaries. No `inputs`,
`outputs`, `interface`, `contract` or `schema` field exists in the schema or any task file; `spec:` is read by the
brief (`ops/task_brief.mjs:116`) but used by no task; no path scope on tasks. So: **Orbit types the checks, not the
spec.** That is half of what CGAP and the planner need.

**Proposed — the typed spec block (lint-enforced, `backlog ready` reason codes added).**

```yaml
spec:
  inputs:                                    # what the work consumes; validator checks they exist at base_sha
    - { kind: path,      ref: ops/drain.mjs }
    - { kind: interface, ref: "orbit plan validate", from: T-… }   # produced by a dependency
    - { kind: fixture,   ref: tests/fixtures/ci-timings.json }
  outputs:                                   # what must exist/hold after; each maps to ≥1 acceptance criterion
    - { kind: path,      ref: lib/gates/registry.mjs, ac: [AC1] }
    - { kind: interface, ref: "orbit gates check", ac: [AC2], contract: docs/GATES.md#check }
    - { kind: doc,       ref: docs/GATES.md, ac: [AC3] }
  effects:                                   # PDDL-style add/delete over named surfaces; used for overlap + ordering
    writes:  [lib/gates/**, docs/GATES.md, tests/gates*.test.mjs]
    changes: [cli-surface, config-schema]    # enumerated surface tags
  capabilities:                              # planner-emitted tags the router consumes (§7)
    required: [node-tests, gh-api]           # from a fixed catalogue
    tier_hint: standard                      # cheap | standard | frontier — a hint, never a decision
  consequence: medium                        # declared; feeds the router's existing inputs
```

Lint: every `outputs[].ac` names an existing criterion; every criterion is covered by an output or marked
`covers: suite-green`; `effects.writes` globs are non-empty for `kind: feature|bugfix|refactor|hook`; `capabilities
.required` ⊆ `templates/capabilities.yaml` (the catalogue). `backlog ready` adds `spec_missing`, `output_unmapped`,
`capability_unknown`. The mint brief asks for the block; T2 drafts it from the body for existing open tasks as a
migration PR the operator reviews (165 open files).

**The capability catalogue (CGAP's first ingredient).** `templates/capabilities.yaml`: harness capabilities
(`node-tests`, `gh-api`, `shell-zsh`, `macos-only`, `design-map`, `browser`, …) and route capabilities per
`(harness, model, effort)` row in `chain/harnesses.mjs` (hooks: yes/no, cost metering, resume, max context, tool
set). The validator refuses a route that lacks a required capability before the planner scores it.

**The planner, three layers — CGAP's division of labour, read in full today: the LLM never plans, it parses; the
compiler is deterministic and propositional; a classical search finds the order or certifies NOPLAN.** (CGAP, WashU,
2610.41040: gpt-oss-20b ToolSandbox 52.3 → 81.2, BFCL-MT 34.0 → 52.0; letting the LLM plan instead of the search cost
−16.8 points average and −27.7 on state-dependent tasks; LLM-written plans were INVALID 23%/19%/4% across three
models; tokens 1.3–1.6× plain, and a compute-matched plain agent gained only 3–6 points.)

1. **Compile (code, `ops/plan_compile.mjs`).** Catalogue actions are Orbit's ~10 operations — `dispatch(task,
   route)`, `ci(pr)`, `land(batch)`, `review(plan)`, `repair(pr)` — each with input/return schemas and pre/effects
   exactly as CGAP's Eq. 1: pre = `Available(required inputs)` ∪ domain preconditions (`Success(dep)` for every
   `depends_on`, plan currency ok, no live write-set overlap), add = `Available(outputs)` ∪ `Success(task)` via the
   terminal `land`, del = the surfaces the task's `effects.changes` invalidates. Task `inputs` become the initial
   state's `Available()` facts (checked to exist at `base_sha`); `outputs` the terminal add-effects; acceptance
   checks are the completion verifier's deterministic step (CI), never an LLM verdict — CGAP's runtime rules R1–R3
   (a call only makes its declared outputs available; failures add nothing) and argument provenance (the model cites
   sources, never writes values) are kept verbatim. Field names are normalised by the task linter, which removes
   CGAP's own stated limitation (name-based matching). The compiled `domain.pddl`/`problem.pddl` are written to
   `<state>/plan/<drain>/` for inspection; breadth-first forward search with budget 2,048 is trivially cheap at this
   size and returns the shortest valid order, `NOPLAN` with the missing fact, or `LIMIT`. **Validity is never a
   score; NOPLAN names the missing `depends_on` or unreachable criterion, which is what Socrates reviews instead
   of prose.**
2. **Propose (cheap models, Cohere's η = 51 for planners).** K = 3 proposers (one per family, empty context, same
   workspace — Fork-and-Flush) each *parse*, not plan: they emit per task the operations it needs, the `spec`
   fields the body implies (for the migration), the capability tag (§7) and a `tier_hint`, plus any grouping they
   argue for — as JSON with evidence spans into the task body (CGAP's Eq. 3 shape, one repair turn on a validator
   reject). The order comes from the search, not from the proposer.
3. **Select (code, MCPP).** Φ from `evidence.json` per (task class, route): Beta-posterior success, log-normal cost
   and duration, shrunk toward the route-wide rate when n < 5. Candidates = valid proposals ∪ the default
   most-unblocking order × retry policy {Retry-1, Retry-2-other-family}; score by 64 Monte-Carlo rollouts of the
   whole drain under a 2-worker scheduling simulation; objective Pr(all land ≤ B, ≤ D); ties by expected cost, then
   wall-clock, then fewer distinct routes. Top-3 with probabilities written to `drain.json`; re-plan at every
   report-back. Frontier is called only when no candidate is valid or the top two differ by < 5 pp and the operator
   has asked for a tie-break — Cohere's "lead sets the ceiling" applies to *decisions*, and here the decision is code.

**Test, CGAP's own (Q-0):** encode 20 historical drain batches as catalogue + task specs; the compiler must reproduce
the landed order or flag a real error (missing `depends_on`, unreachable criterion); pass = ≥2 real ordering errors
caught and zero false NOPLANs on batches that landed (~2 days, $0).

**Tests** (Q-1 to Q-4): typed-spec migration dry run — T2 drafts `spec` for 40 open tasks, operator corrects, count
corrections per field (the field with >50% corrections is not ready for lint); validator replay — 30 days of drains,
count launches the validator would have refused and whether each later failed (pass: precision ≥0.7); MCPP offline
replay over 20 past drains (pass: beats history ≥60%, Pr within ±15 pp; $0); forked proposers vs the default order on
10 drain days, ranked by the validator + MCPP score (pass: a proposal wins ≥7/10; ~$20).

**Wrinkle → mitigation.** Typed `writes` globs will be wrong at first (Skill Issue: stale repo state misled an
optimiser). Mitigate: the worker's write-set hook records actual paths; `scope_escape` rows feed a nightly diff
between declared and actual, and the declared set is corrected by PR, not trusted.

---

## 10. Orchestrator lifetime and standing rules

**Observed.** The loop is Node with no model context, so rot today is a worker problem; it becomes an orchestrator
problem the moment the planner (§9), the narrator (§1 T2) or triage (T3) is given a persistent session. Workers
already live one task (D1/D2); the handover study found 7/8 handover paragraphs never reached a successor.

**Proposed.**
- **Every model step has a fixed life.** T2/T3 calls are one-shot (`claude -p` / `codex exec`, file in, file out);
  no session is reused across ticks. The loop itself runs in generations of one drain cycle or 90 minutes, whichever
  first, then writes a scripted checkpoint and restarts; the checkpoint is `states.json` + the phase stash + the
  inbox cursor + a ≤1-page note generated from `log.jsonl` with one model-written slot ("about to do, why, tried and
  rejected") — the slot is for negative results (Tan: 32/36 forgets produced a new best; forgetting at ~60% of the
  cost of continuing).
- **Standing rules in re-read files, never in a handover.** The `land`/`dispatch` packs' `## Pinned` sections and
  `batches/DRAIN-NOTE.md` are read at every generation start and every worker turn boundary (§2); a handover names a
  pack revision and a plan revision, and nothing else. This is what makes handovers short: the successor re-derives
  state from files that cannot have been summarised.
- **Anchoring lens** (§8): no-op ticks, shrinking dispatched diff size, "limit reached" phrasing → early reset.

**Tests** (O-1, O-2): 48 h drain in two modes (one long narrator session with auto-compaction vs one-shot calls +
generations); pass = generations ≤ long-session on wrong dispatches at ≤80% tokens; plant 10 facts across a
simulated day, checkpoint at 3 boundaries, quiz: ≥90%, 0 confident-wrong.

---

## 11. Order of work and the tests that gate each step

| Step | Lands | Gated by | Cost |
|---|---|---|---|
| 0 (this week) | CI-reduction report items 1–5: catch-up rule removed, test selection + ten-test floor on PR, `MACOS_ON_PR=false` + Darwin subset per landing + full macOS 2×/day, control jobs folded, repository stop budget; exact-SHA reuse in `scope`; yolo rule 4 + DRAIN-NOTE rewritten to "label, never merge"; `headroom.mjs` macOS cap 5 → 50; `orbit gates check`; `revision` on task files (accept-unset) | T0-1 replay; `gates check` shows Jev state; full runs per main push measured for 7 days | $0 (report: ~$1,530 → ~$400/month) |
| 1 (weeks 1–2) | release gate T-MW1RBMCMXLC3 (`orbit update` moves only to green tags; dispatch and lander read the last green tag); `lib/gates/` rules-only in audit; `orbit land` in shadow (builds and tests batches on `land/**`, lands nothing); `derived_from` + `plan validate` + append detector; packs compiled, delivered to Claude via hooks incl. PreCompact | G-1, L-1, P-1, K-1/K-2 | $0–$30 |
| 2 (weeks 3–4) | lander lands (authority `lander`); state-record report-back; obs store; inbox + envelope (§7); typed `spec` lint warning + migration PR. **If the lander is not landing by month end, switch main to the report's hedge** (affected-on-main + full run 2–3×/day) and keep building | L-2–L-4, P-2–P-4, B-1, Q-1 | ~$50 (lander at batch 3: ~$150/month CI) |
| 3 (weeks 5–8) | `ci-failure-class` model layer (audit → enforce); MCPP selector in shadow then selecting; capability tags consumed by the router at phase boundaries; Einstein scanners on orchestrator events; generations | G-2–G-4, Q-2–Q-4, O-1/O-2 | ~$100 + CI |
| 4 (week 9+) | forked proposers; Socrates on drains at the two points; family-scoped pack variants; local System One backend if hosted Jev stays unreliable | §9/§3 tests | — |

Every step reports: full runs per code landing and $/landing (cost plan), time-to-land p50/p90, batch pass rate,
gate layer hit rates and precision, `replan-required`/block counts, pack re-injection count per session, inbox
delivery loss, Einstein candidates/admitted/promoted.

## 12. Decisions for the operator

1. §4: may `orbit land` fast-forward main (changes "merged by" in GitHub's UI) — the cost plan's §10.4, now
   load-bearing for this whole design.
2. §3: hosted Jev through OpenRouter stays the first backend, with `gates check` surfacing auth; or switch the
   design-map rerank and gates to the TypeSafe door; or self-host Kev-4B.
3. §2: packs replace the 4.5 KB "How to finish" prose and the kind templates — yes, or keep the brief as is and
   add packs beside it.
4. §9: typed `spec` as lint *warning* for one release then *required* for `kind: feature|bugfix|refactor|hook`;
   and whether T2 may draft the migration for the 165 open tasks.
5. §7: silos + inbox (recommended) vs any shared room; and whether phase-split dispatch (plan / implement /
   review-fix as separate sessions) is acceptable for the pilot class.
6. §10: generation length — one drain cycle or 90 minutes.
7. §4: the 20-minute maximum batch wait and batch size 3 as starting values. At ~1.5 code landings an hour (the
   CI-reduction report), off-peak batches will often be 1–2; batch 3 is a peak-hours number.
8. The CI-reduction report's decisions A–F are prerequisites of this design, not separate choices: items 1–5 now,
   the release gate before any macOS reduction reaches `orbit update`, fast-forward landing (F = decision 1 above),
   and the scheduled-gate hedge if the lander slips.
