# Einstein: a method for finding worthwhile problems

Researched 2026-10-12. Repository evidence: `90c352e`, before this task's changes.

**Status: researched method used by the Einstein brief.** [EINSTEIN.md](../EINSTEIN.md) describes the shipped
run, sandbox, pool format and configuration. The repository claim checks and integration discussion below
retain their dated research snapshot; proposed rubrics and quality evaluations are not proven runtime guarantees.
The task's operator decisions are requirements;
the research informs how to fulfil them. Recommendations and transfers from other domains are explicitly
labelled **inference**. No paper validates this complete method on Orbit.

Einstein identifies problems, investigates them, and then suggests solutions. Selection depends on the
problem's evidence, impact and confidence, never on how it would be fixed or whether AI could fix it.
Proposals go to an operator-qualified pool before the backlog. A run may finish with **No recommendations**.

## Lenses

Start with a cheap scan across this catalogue. Choose one or two lenses whose signals are strongest,
not all eight for exhaustive investigation. Record the choice and recent coverage; a forced lens changes
where to look, not the quality bar. These changes to the brainstorm catalogue are **inferences**, with
their evidence and limits below. Signal codes refer to executable checks in Signals.

| Provisional lens → decision | What to look for and why | Cheap signals |
| --- | --- | --- |
| Hotspots → refine to change pressure with maintenance friction | Frequent change combined with difficult code is a lead, not proof of a defect. CodeScene combines file size and change frequency as proxies [S1]. Inspect the callers and change reasons before calling something a hotspot. | G1 history, G2 line counts; B1 task recurrence |
| Recurring failures → keep | Repeated instances of one failure with a denominator and chronology; distinguish a regression from several unrelated failures. SRE's postmortem method records impact, causes and preventive actions [S2]. | G1 fix history; B1 open/archive bugs; R1 failed/routed run events; V1 reproductions |
| Toil and wasted compute → refine into two measurements | Repeated operator effort and avoidable machine spend can coexist, but elapsed session time is neither. SRE defines toil by repetition and lack of lasting value [S3]. Its automatable attribute does not become a filter on Einstein's problems. | A1 session classes and turns; R1 usage, retries, elapsed time and known costs; B1 duplicate work |
| Admitted debt and drift → split within one lens | An explicit admission is evidence of a compromise; drift is a mismatch between a claim and implementation. SATD research finds unreliable test-debt detection by both tools and LLMs [S4]; manually inspect comments and docs. | D1 comments and proposed markers; G1 decision history; V1 claim-to-test correspondence |
| Reuse and consolidation → retain only with demonstrated repeated work | Similar names are not enough: compare contracts, callers, ownership and failure modes. SRE favours simple systems and cautions against unnecessary complexity [S5]. Consolidation can create coupling; evidence must show the current cost. | U1 tracked file/caller search; G1 co-change; B1 past consolidation decisions |
| Verification gaps → keep as a separate lens | A green check may miss the asserted change. SWE Refactor Bench separates migration audit from behavioural tests; only 28/520 runs passed its three stages [S6]. This is evidence about that benchmark, not Orbit's defect rate. | V1 criteria, tests and review coverage; R1 accepted versus failed runs; B1 unproved criteria |
| Opportunities → refine to unmet outcomes | Discover needs before choosing features. Torres separates customer opportunities from solution assumptions [S7]. Repository requests can seed discovery but do not replace user evidence. | O1 README/config/requested task outcomes; A1 friction leads; B1 planned and rejected work |
| Frontier scan → keep, bounded and conditional | New capabilities matter only when connected to a local unmet outcome or limitation. Hugging Face documents how benchmark implementation differences change scores [S8]. Compare the actual workload, not leaderboard positions. | O1 local limitation; B1 earlier research/decisions; a dated primary paper, model card or benchmark protocol |

No lenses are merged away: failure, debt, verification and opportunity distinguish different observations.
One candidate can carry several lens tags, but one problem record; overlap is resolved by the repeat check.

## Cross-run skill candidates

Under reuse or recurring failures, propose a portable `SKILL.md` skill candidate only when **3 or more
distinct runs** show the same multi-step procedural discovery or repair loop that deterministic code,
hooks, or launch-selected packs cannot automate. This is a proposal threshold, not an instruction for
single-task workers to author skills: a stable repository fact belongs in docs, and a violated invariant
in a test or guard.

Cite each run id and trace evidence (R1/R2), show the shared ordered steps, and explain why each of code,
hooks and launch-selected packs is insufficient. Similar task titles, repeated facts or several units
within one run do not establish cross-run procedural repetition. Fewer than three runs or missing traces
cannot justify a skill candidate; missing evidence means unknown coverage, not proof of recurrence.

Rank the underlying problem before considering a skill as a solution, apply the normal repeat check,
and describe its trigger, inputs, steps, verification and portability limits in `PROPOSALS.md` for
operator qualification. Keep notes only in the Run folder; never author or install a skill or edit
`plugin/skills/` during Einstein's investigation. Prefer deterministic automation when it can handle
the sequence. A candidate grants no implementation authority.

## Signals

Read from the repository root. Save any selected excerpts or derived tables **only inside the proposed run
folder**. Record HEAD, observation time, time window and filters. Commands below read existing state;
they do not install, dispatch, update, rerun CI or change the backlog. Git syntax was checked through
Context7 against Git's primary documentation [S9]. Large outputs should be scoped to relevant paths.

- **G1 — change history:** `git log --since=2026-09-12 --format= --name-only -- ops lib chain plugin tests`
  lists paths touched by commits in the chosen window; `git log --since=2026-10-05 --numstat --format= -- ops/backlog_cli.mjs`
  returns added/deleted line counts. Replace dates and path with the recorded scope. Read relevant
  commits with `git log -p -- <path>` (substitute a tracked path). Commit style, renames and merges bias counts.
- **G2 — size:** `wc -l ops/backlog_cli.mjs chain/run.mjs` supplies a cheap size proxy, not complexity or defects.
- **B1 — repeat and disposition check:** `node ops/backlog_cli.mjs list --json` returns **open tasks only**.
  Inspect `backlog/archive/` too; do not invent an archive CLI flag. This existing module interface emits
  the full ledger as JSON, including archived task bodies, criteria and dispositions:

  ```sh
  node --input-type=module -e 'import {backlogOf,ledger} from "./ops/backlog_cli.mjs"; console.log(JSON.stringify(ledger(backlogOf()).all))'
  ```

  `node ops/backlog_cli.mjs show <id> --json` reads an open or archived task (substitute an existing id).
  In another project use its configured backlog reader, or read the task files; absence is unknown coverage.
- **A1 — attention:** `node lib/session-rollup.mjs --since 7d --json` reads the default
  `~/.claude/logs/orbit-sessions.jsonl`, also populated by Codex notifications. `--log <path>` selects an
  existing log. Output contains sessions, classes, engines, hours, turns and token coverage. First-prompt
  classification is heuristic; hours span recorded events and can overlap. This is not focused human time.
- **R1 — chain evidence:** `chain/run.mjs` exports `runsDir()` and `readLog(dir)`. The root is
  `CHAIN_RUNS_DIR` when set, otherwise the main checkout's `.orbit/chain/`; each run has `run.json` and
  `log.jsonl`. Read events from discovered run directories; compare `unit-start`, `unit-end`, failed,
  found and routed outcomes. `unit-end` can carry `usage`, `cost_usd`, `throttled` and `ci_attempts`.
  Use `orbit chain briefs-report --units` to follow a brief version's counts to each unit's handover,
  agent log and PR. The absolute paths are this machine's; cite run id and unit in committed files.
  Session costs are cumulative: take per-session deltas, never sum snapshots. Codex cost is null, not zero.
  Include crashed attempts and session tails where available; otherwise state the missing coverage.
- **R2 — drain evidence (added 2026-11-06):** read `<state>/drain/<id>/report.json` and
  `<state>/drain/<id>/attempts.jsonl`; follow each attempt's `run_dir` to
  `<state>/dispatch/<run>/evidence.json` for spend and usage, with dispatch `run.json` for start time.
  Reports appear when a drain ends. Missing records and null/missing costs are unknown coverage,
  not zero spend. `<state>` is `ORBIT_STATE_DIR` when set, otherwise the main checkout's `.orbit`.
  Retained program logs and `program.json` remain historical evidence alongside R1's chain logs;
  retirement does not remove them or their readers. This adds a source for new investigations and
  makes no new claim about the dated R1 observations below.
- **D1 — debt and drift:** `git grep -n -E 'TODO|FIXME|workaround' -- ops lib tests` and
  `git grep -n 'proposed' -- docs` return tracked matches. Review context: task-status TODO is not debt,
  and a marked proposed design is not drift. Search the relevant documentation claim and its code separately.
- **U1 — reuse:** `git ls-files ops lib chain tests` maps tracked surfaces;
  `git grep -n 'review_once' -- ops tests` demonstrates a caller search. Substitute the candidate symbol,
  then compare inputs, outputs, state and tests. Text similarity is only a lead.
- **V1 — verification:** inspect `tests/`, `tests/fixtures/review-coverage.json`, `docs/REVIEW.md` and
  B1's acceptance checks. Map a claimed behaviour to assertions, not just a test filename. Running tests
  is a probe only after checking their write destinations; the normal suite creates temporary state outside
  a run folder and is **not** an allowed Einstein probe merely because it is used for development.
- **O1 — unmet outcomes and frontier anchors:** read `README.md`, `.orbit/config.json`, `docs/CONFIG.md`,
  `docs/research/`, and B1 summaries/decisions. An open feature request establishes a requested outcome,
  not its frequency or value. Record missing interviews/usage data. Consult external primary sources only
  for a specific question; record publication/version date, access date and the applicable environment.

## Investigation cycle

The following sequence is an **operator-required protocol**, informed by the separation of grounded
hypotheses and experimental validation in Google's co-scientist [S10]. Applying it to repository problems
is an **inference**, not a claim that its biomedical results generalise to software discovery.

1. **Observe.** Capture an exact symptom or unmet outcome with source location, date, affected user,
   denominator and scope. Separate direct observation, reported observation and inference. A missing
   metric is unknown, not evidence of no problem.
2. **Define.** State the problem apart from its suspected cause: “some launches fail after concurrent
   activity” is a symptom; “a shared ref race causes it” is a hypothesis. Run the repeat check before probing:
   open and archived tasks, earlier pool runs, parked/rejected/refuted candidates and existing capabilities.
   Attach an existing id instead of proposing it again; reopen investigation only with material new evidence.
3. **Hypothesise.** Write a falsifiable explanation and at least one competing explanation. State in advance
   the observation that would refute each, the expected result and the probe's limits. A hypothesis about
   an opportunity predicts a user outcome, not merely that a feature can be implemented.
4. **Test.** Choose the cheapest discriminating probe. Read-only history comparisons are valid; a copied
   fixture or small simulation is valid only when every output, temporary file and cache stays inside the
   run folder. Do not execute arbitrary repository scripts without auditing their side effects. A probe that
   needs production, credentials, an outside write or a person is recorded as not run, with a proposed
   follow-up. Record failures and refutations, exit status, inputs and raw results; do not silently try until green.
5. **Measure.** Record impact (affected outcomes and observed severity), frequency (events/opportunities
   in a named window), trend (comparable windows) and confidence with its reasons. Use ranges and coverage;
   distinguish measured from estimated. Confidence: high for corroborated direct evidence plus a
   discriminating probe, medium for partial reproduction/corroboration, low for a plausible untested lead.
   These labels are a **proposed rubric**, not calibrated probabilities. Do not multiply invented scores.
6. **Rank.** Compare problems pairwise on observed impact and confidence, preserving ties and incomparable
   cases. Frequency/trend explain impact; novelty, solution ease and Executable by AI do not decide rank.
   An important uncertain problem can outrank a minor certain one, with the tradeoff written explicitly.
7. **Suggest solutions only now.** Give at least two materially different solutions plus doing nothing,
   predicted benefits, costs, risks and what would falsify their expected benefit. If evidence cannot yet
   support alternatives, write **solution unknown: investigate**, with the next discriminating observation.
   Label each offered option Executable by AI. A confirmed problem stays visible when no fix is known.

## Procedures

**Brownfield: map hard, probe, compare with what exists.** Follow callers, contracts, state ownership,
tests and relevant history for the affected path. Check the archive and past decisions before the probe.
Compare today's behaviour with the stated outcome and at least one relevant existing mechanism. Trace
whether a proposed simplification would remove a needed boundary. Stop mapping when the competing
hypotheses can be tested; this is not a whole-repository rewrite proposal. The breadth of context and
weak feedback are known limitations in METR's study [S11]; the mapping response is an **inference**.

**Greenfield: map lightly, explore alternatives, run the cheapest probe.** Establish the user, desired
outcome, current workaround and nearest existing capability first. After investigating and ranking the
opportunity, generate at least **three active options per opportunity**, plus doing nothing. Compare their
assumptions before choosing a cheapest discriminating probe (a fixture, walkthrough or explicitly proposed
user test). Do not mistake absence of an implementation for unmet demand. Torres's outcome → opportunity
→ alternatives → assumption-testing structure supports this separation [S7]; the three-option floor is
an **inference** and proposed diversity safeguard, not an empirically optimal number. If no options are
defensible, retain the opportunity as solution unknown: investigate and explain the evidence still needed.

## Executable by AI

This is an option-level label after problem selection; never a lens, admission gate or rank input.

| Label | Required explanation |
| --- | --- |
| **yes** | A bounded agent can perform the work with available context/tools and permitted writes; name an independent acceptance check, dependencies and residual uncertainty. This predicts feasibility, not guaranteed success. |
| **partly** | Name exactly what AI can do and what needs operator judgement, missing access, field evidence or another actor. |
| **no** | State the limiting step, such as a human interview or organisational decision; keep the problem and option visible. |

For doing nothing, use **no — no implementation action; the operator must accept the consequence**.
For solution unknown, there is no invented fix to label; label any suggested investigation separately.
METR's task horizon is a success threshold on a particular suite, not a duration guarantee [S11].
Whole-repository migration results show why a passing behavioural suite alone cannot justify “yes” [S6].
**Inference:** judge scope, context, feedback and verification for the actual option instead of declaring
whole categories AI-executable or using a model's headline score.

## Agent configuration

**Proposed configuration for the future Einstein brief; no new config keys are implemented here.**

| Stage | Input, constraint and output | Basis |
| --- | --- | --- |
| Evidence-seeded generation | One investigator reads a bounded evidence packet: HEAD, relevant signal excerpts, previous lens coverage, operator goal and constraints. Generates problem hypotheses tied to observations, with a recorded run/time/compute cap. | Co-scientist grounds generation in goals and prior evidence [S10]; transfer to Orbit is an inference. |
| Repeat check | Search B1's full ledger and prior pool dispositions before testing. Compare problem, affected outcome and evidence rather than exact title. Stop repeated generation without new evidence. | Si et al. found only 200 deduplicated ideas from 4,000 seeds in their experiment [S12]. Deduplication here is an inference. |
| Investigation and comparison | One investigator follows the cycle; a small shortlist receives pairwise problem comparison with source-linked reasons, ties and uncertainty. Preserve refuted hypotheses. | Pairwise ranking evidence is qualified in Comparative step [S12]; no unbounded tournament. |
| One external critique | Exactly one critique turn of the ranked shortlist by the **other provider**: Claude for a Codex investigator, Codex for Claude. Ask whether the problem is real, already addressed, unsupported, or misranked. Record each finding as accepted, refuted with evidence, or unresolved. | Existing review-once protocol; heterogeneous debate results [S13] and self-preference observations [S14] motivate the choice, without proving cross-provider superiority on Orbit. |
| Operator qualification | Present evidence, ranking reasons, critique dispositions and solution labels in the proposed pool. The operator decides ready, parked or rejected before any backlog entry. No automatic mint. | Required operator workflow; weak idea-evaluation results [S12] support keeping a human filter. |

Current `ops/review_once.mjs` supplies the one-turn read-only review protocol and writes its critique beside
an idea note. It expects a Markdown note under the configured ideas folder. It is not a generic review command
for arbitrary research docs. **Proposed integration:** the Einstein launcher supplies the shortlist from its
run folder and collects the critique there; the separate Socrates task renames/extends this protocol.
Neither `ops/socrates.mjs` nor an Einstein launcher is claimed to exist today. Record an unavailable critic
as incomplete review, never as agreement. No additional generation/debate rounds to manufacture consensus.

**Inference:** default to one investigator and one bounded critique, not six permanent agent roles. Google's
architecture motivates stages, not this staffing or budget. Debate experiments often lose to simpler baselines
despite higher computation [S13]. Model release, profile and budget belong in run provenance; benchmark or
Hugging Face model-card evidence must match the task and evaluation setup [S8]. Test changes to this configuration
on fixed evidence packets, including duplicates, planted false causes and non-AI-executable solutions, at equal
budgets before claiming a quality gain.

## Comparative step

Present each pair with the same fields and similar space: statement, observed impact, frequency/window,
trend, confidence reasons and contradicting evidence. Hide solution text and Executable by AI labels during
problem ranking. Ask “which problem most warrants operator attention on this evidence, and why?”, allowing
tie, incomparable and insufficient evidence. Swap ordering for close decisions; preserve discrepancies rather
than resolve them by vote. A small all-pairs shortlist is sufficient; the cap and ordering check are **inferences**.

Si et al.'s blinded NLP study rated AI ideas more novel; the slightly weaker feasibility ratings were not
statistically significant. Those ratings do not establish delivered benefits [S12]. Their published-paper
proxy produced useful pairwise separation, but their new-idea evaluation achieved
only 53.3% agreement for the best LLM ranker, near the 50% baseline [S12]. Do not generalise “pairwise works” to
reliable idea selection. Google's ranking/evolution loop provides another design precedent, not an independent
software-priority benchmark [S10]. Ranking is a review aid; source-linked reasons and operator qualification
carry the decision. Self-preference has been observed in summarisation [S14]; an outside critic is a hedge,
not proof that a different provider is unbiased.

## Quality bar

A proposed problem record must contain its observation/source/date, definition, repeat-check matches,
falsifiable hypotheses and refuters, bounded probe or explicit not-run reason, raw result, impact/frequency/
trend/coverage, confidence reasons, pairwise reasoning, alternatives or solution unknown, each option's
Executable by AI explanation, critique dispositions and operator qualification state. Every causal or external
claim needs evidence; an inference must say which evidence supports it and where transfer is uncertain.

Refuted and rejected records remain searchable. A low-confidence lead can be parked with a next observation;
it cannot be silently upgraded to a finding. “No recommendations” names the lenses scanned, coverage,
duplicates and refutations, so the next run can avoid repeating them. A high-impact problem requiring human
action remains eligible. Rank does not become approval to implement, and implementing a fix is outside a run.

**Proposed method evaluation:** compare a fixed packet against a simple solo scan at equal budgets. Track
verified-problem yield, duplicate/refuted-proposal rate, citation accuracy, operator acceptance and later outcome,
with denominators and review time. Record provider/profile/date and missing cost coverage. Acceptance is a
preference signal, not proof that a problem was solved. Refresh this research only when evidence or measured
failures warrant it; do not repeat broad literature research on every run.

## Repository claim checks

Inspected read-only at `90c352e` on 2026-10-12 (local date). Live logs are machine-local observations,
not portable fixtures or stable totals. Aggregate results below contain no session prompts or private paths.
The full development suite verifies this docs change separately; it does not make all proposed probes safe.

| Signal | Inspection performed and observed result | Limits |
| --- | --- | --- |
| G1 | Ran both dated history commands. Thirty-day path counts include 26 changes to `ops/ops_menu.zsh`, 22 to `chain/run.mjs`, and 17 to `ops/backlog_cli.mjs`; the seven-day numstat query returns 17 rows for the backlog CLI. Read relevant file history: recent backlog readiness/actuals changes and reviewer MCP restrictions explain active churn. | Counts alone do not show harm; windows are calendar dates and commit style matters. |
| G2 | Ran `wc -l`: backlog CLI 938 lines; chain runner 1,135. CodeScene's size/frequency proxy is available without installing CodeScene. | No computed cyclomatic complexity; do not call size a measured defect. |
| B1 | Ran `list --json`, `show RS-MV3GIZOBQST7 --json`, and the exported `ledger(backlogOf()).all` reader. 41 open tasks, 158 total, 117 archived, 116 DONE. `readTasks` explicitly reads both directories; `list` selects `l.rows`. Archived program-plan docs correction and open watcher-readiness tasks are repeat-check examples. | Task summaries are reports, not reproductions. The brainstorm's “list --json including archive” premise is false; the module reader supplies coverage without changing the CLI. |
| A1 | Read `DEFAULT_LOG`, parser, collapse and rollup in `lib/session-rollup.mjs`; ran the seven-day JSON command: 127 sessions, 57 Claude and 70 Codex; all 70 Codex sessions lacked exported tokens. `tests/session-rollup.test.mjs` covers the read-only reader. | Roughly 343 aggregate wall-clock hours include overlap and waiting; neither human effort nor waste. Availability depends on installed logging and timestamps. |
| R1 | Read `runsDir`, `readLog` and event contract in `chain/run.mjs`; enumerated discovered directories and aggregated `readLog` results. 16 unit-end events: 3 numeric costs, 13 null costs, all 16 carrying usage, 6 with found work. | Local run-root coverage only; null/missing cost is unknown. Snapshots and start/end intervals do not isolate CI wait or account for every crashed/session-tail token. |
| D1 | Ran tracked comment/proposed searches. Early TODO matches in `ops/backlog_cli.mjs` define status values, not admitted debt. `docs/voyager/DESIGN.md` explicitly marks proposed behaviour. | Keywords overproduce; proposed text is not a broken implementation. SATD study concerns Java test comments, not an Orbit classifier. |
| U1 | Ran tracked-file map (237 files under the four supplied roots) and `review_once` caller search. `ops/brainstorm_brief.mjs` embeds the review command; `tests/ops-brainstorm.test.mjs` tests it; the review coverage fixture names that mapping. | A shared entry point is confirmed, not a need for more consolidation. No clone detector or claimed duplication rate. |
| V1 | Read `tests/operator-docs.test.mjs`, `tests/scan.test.mjs`, the review fixture, `docs/REVIEW.md`, and this task's checks. Its AC1/AC2 commands check headings only; substance requires review against the report and sources. | A filename/heading is not behavioural proof. No assertion here that tests detect every gap; no new runtime behaviour is introduced. |
| O1 | Inspected existing README, config, CONFIG guide, research directory and full ledger. NF-MV3GIZXE2PNQ specifies the future brief/pool; archived docs-design and open docs-index rows distinguish existing design from requested work. External papers and primary practitioner pages were read for the concrete questions cited below. | No live customer interview or demand measurement performed; opportunities and future Einstein integration remain proposed. |
| Critique protocol | Read `ops/review_once.mjs` and its history: one reviewer turn, read-only context, idea-folder restriction, beside-note Markdown output and reviewer-specific tool restrictions. The prompt checks reality, repeats, unsupported claims, risk and verdict. | This research did not launch a model reviewer or modify an ideas folder. It specifies how future runs use the protocol, not a live Einstein trial. |

The archive premise was resolved by using the existing reader, not by rewriting the task's criteria or adding
runtime scope. Proposed run-folder isolation must be enforced by the launcher, not trusted to this prose alone.

## Sources

Primary sources accessed 2026-10-12. Dates below are publication/version dates, except explicitly undated
documentation. The task's 2026-10-11 operator decisions define selection and labels; they are not external
research evidence. Each inference above is a proposed Orbit policy, not a reported experimental result.

- **S1 — CodeScene, Hotspots**, version 2.0.0 documentation, undated; accessed 2026-10-12.
  [Primary product documentation](https://docs.enterprise.codescene.io/versions/2.0.0/guides/technical/hotspots.html).
  Supports size/change-frequency proxies; it does not establish a universal churn-times-complexity formula.
- **S2 — Google SRE, Postmortem Culture: Learning from Failure**, book 2016.
  [Primary chapter](https://sre.google/sre-book/postmortem-culture/).
- **S3 — Vivek Rau, Eliminating Toil**, Google SRE book 2016.
  [Primary chapter](https://sre.google/sre-book/eliminating-toil/).
- **S4 — Islam et al., A First Look at the Self-Admitted Technical Debt in Test Code: Taxonomy and Detection**,
  2025-10-25; inspected v3, 2026-09-25.
  [Paper and version history](https://arxiv.org/abs/2510.22409v3).
- **S5 — Google SRE, Simplicity**, book 2016.
  [Primary chapter](https://sre.google/sre-book/simplicity/).
- **S6 — Hong et al., SWE Refactor Bench**, v1, 2026-08-24.
  [Benchmark authors' paper](https://arxiv.org/abs/2608.23564v1).
- **S7 — Teresa Torres, Discovering Solutions: Quickly Determine Which Ideas Will Work (And Which Won't)**,
  2022-03-16. [Author's method](https://www.producttalk.org/discovering-solutions/).
- **S8 — Hugging Face, What's going on with the Open LLM Leaderboard?**, 2023-06-23.
  [Benchmark maintainers' analysis](https://huggingface.co/blog/open-llm-leaderboard-mmlu).
  Historical methodology evidence; not a current model ranking.
- **S9 — Git, git-log and diff-format**, living documentation, accessed through Context7 2026-10-12.
  [git-log](https://git-scm.com/docs/git-log), [diff-format](https://git-scm.com/docs/diff-format).
- **S10 — Gottweis and Natarajan, Accelerating scientific breakthroughs with an AI co-scientist**,
  2025-02-19. [Google Research's system description](https://research.google/blog/accelerating-scientific-breakthroughs-with-an-ai-co-scientist/).
  Associated paper first submitted 2025-02-26, revised 2026-06-29:
  [Accelerating scientific discovery with Co-Scientist](https://arxiv.org/abs/2502.18864v2).
- **S11 — Kwa et al., Measuring AI Ability to Complete Long Software Tasks**, 2025-03-18;
  inspected v4, 2026-07-10. [Paper, including external-validity and messiness analysis](https://arxiv.org/html/2503.14499v4).
- **S12 — Si, Yang and Hashimoto, Can LLMs Generate Novel Research Ideas?**, v1, 2024-09-06.
  [Paper, sections 3.3 and 7](https://arxiv.org/html/2409.04109v1).
  Novelty ratings, feasibility ratings, deduplication and judge accuracy concern NLP research ideas.
- **S13 — Zhang et al., Stop Overvaluing Multi-Agent Debate**, 2025-02-12; inspected v3, 2025-06-21.
  [Authors' benchmark study](https://arxiv.org/abs/2502.08788v3).
  Reasoning benchmark evidence, not an Einstein-specific configuration comparison.
- **S14 — Panickssery, Bowman and Feng, LLM Evaluators Recognize and Favor Their Own Generations**,
  2024-04-15. [Authors' paper](https://arxiv.org/abs/2404.13076).
  Summarisation evidence; no claim that provider diversity eliminates bias.
