---
id: NF-MV3GIZXE2PNQ
title: "Einstein: add orbit einstein run, a headless sandboxed run that finds problems and suggests solutions, on demand"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - RS-MV3GIZOBQST7
  - NF-MV3HDH37V1T5
  - EN-MV3G8Q5KY5XI
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit einstein run [--lens <lens>] [--provider claude|codex] --dry-run` prints the launch it would make and starts nothing. The launch is headless (`claude -p` with a fixed --session-id, or `codex exec`), runs in the seedling sandbox from ops/brainstorm.mjs with its limits present whether yolo is on or off (shell sandbox kept, --strict-mcp-config, Edit and Write through edit-guard limited to *.md files in the run's folder <ideas>/einstein/<date>-<slug>/), web access as the seedling has it, no backlog worktree, and --max-budget-usd from `einstein.budgetUsd`. With `--provider codex`, which has no monetary cap (`codex exec` rejects --max-budget-usd), the launch is bounded instead by a time cap, `einstein.agentMinutes` (default 60), enforced by the launcher the way chain/codex-agent.mjs enforces `limits.agent_minutes`, and the run records `cost_usd: null`; `einstein.budgetUsd` bounds Claude runs only. A test pins argv and settings for both providers, with yolo on and with yolo off."
    check:
      command: "node --test tests/einstein.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Before launching, a run reads `orbit chain headroom --json` and refuses when it blocks, or when another Einstein run is live. On every exit it appends one line to <state>/einstein/runs.jsonl: {id, started, lenses, why, provider, cost_usd, proposals, outcome}, with outcome one of proposals, none, failed, capped or skipped, and a reason when skipped or failed. Tested with stubbed headroom and a stub agent on a temporary HOME."
    check:
      command: "node --test tests/einstein.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "ops/einstein_brief.mjs renderEinsteinBrief names docs/research/einstein-method.md and gives the run these instructions. Explore and write any Markdown it wants in its run folder. Start with a signal scan across the method's lenses and choose where to look, weighing signal strength against recent coverage (the last runs' lenses from runs.jsonl, which the brief embeds), unless --lens forces one. Before testing, check each candidate problem against open and archived tasks (`list --json`, archive included) and earlier pool runs, rejected and refuted problems included. Take each remaining candidate through the method's investigation cycle: observe, define, hypothesise, test, measure, rank pairwise. Then suggest at least two solutions plus doing nothing, or 'solution unknown: investigate'. Label each solution Executable by AI (yes, partly or no, with why), a label that never removes a problem. Cite evidence for every claim, and record refuted hypotheses. Run the one-round critique once on the ranked shortlist with the other provider, through ops/socrates.mjs with the profile `einstein.socratesProfile` names, and record each finding's disposition. End with PROPOSALS.md, or 'No recommendations' with what was scanned and refuted. ops/einstein_pool.mjs parseProposals reads a PROPOSALS.md into {run, lenses, problems: [{id, title, lens, family, statement, hypothesis, test_result, impact, confidence, rank, solutions: [{option, recommended, executable_by_ai}], verdict}]}, tested over fixtures including a no-recommendations note and a confirmed problem whose solution is unknown."
    check:
      command: "node --test tests/einstein-brief.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/EINSTEIN.md describes what a run does and may do, its sandbox, the run folder and PROPOSALS.md's sections, runs.jsonl, and the config keys. docs/CONFIG.md lists `einstein.budgetUsd`, `einstein.provider` and `einstein.socratesProfile`."
    check:
      command: "test -f docs/EINSTEIN.md && grep -q 'einstein.budgetUsd' docs/CONFIG.md && grep -q 'PROPOSALS.md' docs/EINSTEIN.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-socrates-einstein-3-0-1, unit: 1, model: gpt-6.1-sol, pr: 269, cycle_minutes: 149 }
---

The core of Einstein (2026-10-11 Einstein brainstorm, idea note
`2026-10-11-assess-feasibility-and-explore-designs-for-an-on.md` in the ideas folder): an agent that works on its
own initiative in the repository Orbit runs in. It reads logs, bugs, memory, run actuals and recurring problems,
researches online and in the project's corpora (`brainstorm.mcpServers`), identifies problems by a scientific method
(observe, define, hypothesise, test, measure, rank), and only then suggests solutions: features, structural
improvements, tech-debt cuts, compute savings and reuse of shared code. It has a brainstorm's freedom of thought and
none of its own to act: it reads everything, writes Markdown only in its run folder, and never touches code, a
database or the backlog. Its proposals go to the pool, the ideas folder's `einstein/` subfolder, and reach the
backlog only through the operator's qualification (NF-MV3GJ01WXBJB). "No recommendations" is a valid outcome.

Today a yolo brainstorm deletes its sandbox and drops --strict-mcp-config and --disallowedTools
(ops/brainstorm.mjs:178, :183-184), which is acceptable with the operator watching a tab and not for an unattended
run. So this task waits on EN-MV3G8Q5KY5XI, which keeps the sandbox in both modes.

Operator decision (2026-10-11): Einstein picks where to look from the evidence, may explore at its own discretion,
and writes and documents as it sees fit, as a brainstorm with the operator present would.
Operator decision (2026-10-11): the scan and the selection follow a regimented scientific method about the problem
itself, not its manner of fixing. Each solution is labelled "Executable by AI", and a problem AI cannot fully solve
is still proposed for investigation.
Agent decision (2026-10-11, yolo): weigh the signal scan against recent coverage so it does not keep returning to one
lens; --lens forces one. Alternatives: strongest signal only (rejected: it repeats), fixed rotation (rejected by the
operator).
Agent decision (2026-10-11, yolo): a folder per run for free-form notes plus one fixed-section PROPOSALS.md, and no
per-run proposal cap. Why: freedom to document, one place for qualification and analysis to read, and volume limited
by the pool's backpressure (NF-MV3GJ06DWUC9). Alternatives: a single fixed note (rejected: limits documentation);
a cap of three (rejected: an arbitrary limit on exploration).
Agent decision (2026-10-11, yolo): a run never mints. Why: the operator said ideas never go straight into the backlog.
Alternatives: mint as DEFERRED (rejected: that is the backlog).
Agent decision (2026-10-11, yolo): build Socrates first. Einstein depends on NF-MV3HDH37V1T5 and calls ops/socrates.mjs
with the profile named by `einstein.socratesProfile` (default: Socrates' default profile). Why: Einstein relies on
the critique, so building it against the finished interface avoids rework. The operator's experiments then change
a profile, never Einstein's code. Alternatives: build both at once through the review_once.mjs alias (rejected:
Einstein would be built against an interface about to change); no critique step (rejected: the operator asked for
the comparative step at least once per run).

Agent decision (2026-10-11, yolo, at the operator's /unblock: "just handle it"): unblocked. EN-MV3G8Q5KY5XI goes in depends_on and the row is TODO. Why: the block was only an ordering wait. Alternatives: keep it BLOCKED (rejected, as for EN-MV3GIZSVRK3O).

Agent decision (2026-10-13, yolo): route undone, back to owner agent, by the program session. Why: program 2026-10-11-3 routed units 5-8 of socrates-einstein-2 ops (#258) when both of unit 5's agents hit the Codex vendor error "Selected model is at capacity"; a probe of gpt-6.1-sol at 08:15Z answered, so the capacity condition has passed and the lane hold 5674f289 is released. Alternatives: wait for the operator (rejected: a transient vendor condition, not a decision); switch the lane to Claude (rejected: the operator asked for Codex, and a started stage's plan is not edited).

Agent decision (2026-10-13, yolo): program 2026-10-11-3's boundary cleared unit 6's product route and wrote AC1's Codex case: a time cap (`einstein.agentMinutes`, default 60) enforced by the launcher, `cost_usd: null`, with `einstein.budgetUsd` bounding Claude only. Why: verified that `codex exec --max-budget-usd` exits 2, and Orbit already bounds every Codex agent this way (chain/codex-agent.mjs, chain/briefs/AGENT.md: a launcher-enforced `limits.agent_minutes` time cap instead of a dollar cap), so the missing criterion has an established answer. Alternatives: keep the route for the operator (rejected: the existing pattern answers it, and the stage's last two units wait on it); drop Codex support from `orbit einstein run` (rejected: removes a provider the task promises).

Agent decision (2026-10-14, yolo): reuse the seedling sandbox builders on the read-only main checkout, with a unique Markdown run folder and one fenced-YAML problem list in PROPOSALS.md. Why: preserves existing sandbox enforcement and avoids resetting another brainstorm session while giving qualification one validated format. Alternatives: reuse the shared brainstorm checkout (rejected: its refresh can disrupt an interactive session); create a snapshot worktree for every run (rejected: adds git state and lifecycle work the investigation does not need).
Agent decision (2026-10-14, yolo): default Einstein to Claude with a configurable USD 5 budget, while Codex keeps the specified 60-minute default cap and null cost. Why: follows the existing brainstorm provider and provides a finite, easily changed unattended spending limit. Alternatives: default to an unbounded Claude run (rejected: contradicts the required budget cap); default to USD 1 (rejected: likely truncates the scan before the required investigation and critique).

Agent decision (2026-10-13, yolo): route undone and the unit finished by the program session. Why: unit 1 of socrates-einstein-3 stopped at its 60-minute cap with PR #269 complete except the review inventory (three new ops/einstein*.mjs files unmapped), an ops condition with nothing to decide; the mapping is added, AC5 is proved by CI on the finishing pull request, and the lane hold 2f56285a is released so units 2 and 3 can run. Alternatives: wait for the operator (rejected: transient); relaunch a Codex unit on the open PR (rejected: the claims refuse the unit's own open PR, BF-MV5ILF35PXD3).
