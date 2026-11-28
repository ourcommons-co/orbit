# Orbit documentation

Choose the section for what you want to do. Guides keep their existing paths; research and design records are
appendices, with their own statements of what is shipped or proposed.

## Try Orbit

Orbit is an agent toolkit for Claude Code and Codex that any repository adopts with one config file.
It shares machine setup, an Ops menu and Agent Deck, a Claude plugin, and program and batch execution across projects.
You dispatch work from a backlog and inspect the task, agent output and pull request before calling it done.

A tester's first hour on a Mac:

1. **Set up the machine.** Obtain this repository's clone URL from the person sharing Orbit; replace
   `<this repository>` below with it. Git and Node 22 or newer must be available before running the installer
   (see [package.json](../package.json)); if missing, install them first. The clone-and-install path is current;
   a streamed bootstrap is not shipped.

   ```bash
   git clone <this repository> ~/orbit
   ~/orbit/install.sh --check
   ~/orbit/install.sh
   ```

   Install only from the copy your machine uses, normally `~/orbit`; never install from a dev copy.
   `--check` writes nothing. Reports use `ok`, `set`, `would`, `manual` and `FAIL`; exit 0 is current, 2 means
   a preview would change something, 3 means a manual step remains, and 1 means failure.
   Long apply steps show a spinner, elapsed seconds and completion output; logs and `--check` have no spinner.
   The installer prepares tools from [Brewfile](../Brewfile) and [npm-globals.txt](../npm-globals.txt), Ghostty,
   the shell, Claude settings and plugin, Codex notification settings, and adopted projects.

2. **Complete the manual steps.** Read the installer's final report. Run `claude auth login`, `codex login`,
   and `gh auth login`, then `gh auth setup-git`, when their logins are pending. In System Settings →
   Privacy & Security, allow Ghostty Accessibility and Notifications; allow Automation for Ghostty and
   osascript when first prompted. Re-run `~/orbit/install.sh --check` to inspect what remains.
   Open a new terminal so the installed shell block is loaded.

3. **Open the deck on Orbit's own backlog.** Create a separate dev copy for the work you will dispatch,
   then adopt it using the installed `orbit` command:

   ```bash
   git clone "$(git -C ~/orbit remote get-url origin)" ~/orbit-dev
   cd ~/orbit-dev
   npm ci
   orbit adopt --check
   orbit adopt --default
   open "$HOME/Applications/Agent Deck.app"
   ```

   Adoption compiles the deck, with Orbit's icon, for the default project. The app opens its Ops tab in
   Ghostty; `orbit deck` compiles it but does not launch it, and `orbit deck --open` does both. If the terminal has no `orbit` command, reopen it and follow
   [recovery](OPS-MENU.md#recovery) rather than invoking a dev copy's lifecycle commands.

4. **Dispatch one task.** In the deck's Ops tab, press `2` for WORK, then Enter for BACKLOG (or type `ops` first if at a shell).
   Start in Ready, type to filter, select a small task with the arrow keys and press Enter to read its full
   summary and acceptance criteria. Press `d`, select Claude or Codex in the agent picker, and follow its
   prompt to launch. Only dispatch work you intend to authorize under [AGENTS.md](../AGENTS.md);
   Esc returns without dispatching. Tab and shift-tab change backlog lenses.

5. **Read the result.** Return to Ops; press `a` for activity and select the action with the arrow keys to
   read its retained output in the preview, then Esc to return. For background Claude, switch to the deck's
   ⌘2 tab (`claude agents`) and use Agent View's on-screen controls to inspect the task's session and report.
   For Codex, read the report in its task tab. Press `3` for MAINTAIN, move to WORKTREES, then Enter on the task's worktree to
   navigate to a live agent's recorded tab; an unknown or background tab prints a pointer instead.
   Press `2` for WORK and Enter for BACKLOG, Tab to In flight or All open, and Enter on the task
   to inspect its criteria and state. Inspect the pull request the agent reports before approving landing
   under the repository's rules. An idle or exited tab alone does not prove the task is done.

If a step refuses or fails, start with [OPS-MENU.md recovery](OPS-MENU.md#recovery). A guard's refusal means stop
and report it, not retry through a different tool.

## Run it

- [ARISTOTLE.md](ARISTOTLE.md) — `orbit aristotle`: the read-only teaching session, its baseline quiz, chat, brake launch, inline control, profile and finish.
- [ARISTOTLE-SESSION.md](ARISTOTLE-SESSION.md) — restricted digest launch, audio boundary, host finish and qualification.
- [ARISTOTLE-VOICE.md](ARISTOTLE-VOICE.md) — optional Kokoro worker, listening rules, project pronunciation and live qualification.

For the operator running daily work:

- [AGENT-REFERENCE.md](AGENT-REFERENCE.md) — how Orbit's flows connect and the request → command table, for an agent that needs a point of call.
- [OPS-MENU.md](OPS-MENU.md) — the menu, key bindings, dispatch, inspection and recovery.
  Start with [Daily work](OPS-MENU.md#daily-work) and [Recovery](OPS-MENU.md#recovery).
  Inspect [BACKLOG](OPS-MENU.md#backlog-the-backlog-in-six-lenses),
  [WORKTREES](OPS-MENU.md#worktrees-map-and-clean-up),
  [PROGRAMS status and run history](OPS-MENU.md#programs-status-and-run-history),
  [live runs](OPS-MENU.md#programs-live-chain-run-tiles),
  [MERGE QUEUE](OPS-MENU.md#merge-queue-the-merge-queue-at-a-glance),
  [MEMORY](OPS-MENU.md#memory-browse-the-loaded-index-inbox-and-attention),
  [UNBLOCK](OPS-MENU.md#unblock-what-holds-the-backlog-back),
  [LOAD](OPS-MENU.md#load-machine-load), [TOKENS](OPS-MENU.md#tokens-model-and-github-budgets),
  [Chain watch](OPS-MENU.md#chain-watch) and [SEEDLING](OPS-MENU.md#seedling-brainstorm-a-read-only-sandbox-for-idea-sessions).
- [MEMORY.md](MEMORY.md) — queue useful memory, review a consolidation proposal and perform the operator-only swap.
- [SOCRATES.md](SOCRATES.md) — shape one-turn critiques with named practices, examples, skills and reference profiles.
- [EINSTEIN.md](EINSTEIN.md) — investigate problems on demand in a headless sandbox and retain proposals for operator qualification.
- [BATCH.md](BATCH.md) — plan and supervise batches, read their logs, and stop or hand over at unit boundaries.
- [PROGRAM.md](PROGRAM.md) — coordinate stages and lanes; its reading guide distinguishes shipped runtime from proposed design.
- [DIAGRAMS.md](DIAGRAMS.md) — a project's architecture diagrams, checked against its code by its own command with no model: the config contract, `orbit diagrams`, the daily check and the Ops DIAGRAMS row.
- [GATES.md](GATES.md) — the five gates, their rules and ledger, audit before enforce; and is Jev answering: `orbit gates check`, its states, the System One doors and where the last state is recorded.
- [DRAIN.md](DRAIN.md) — work through an initiative's tasks unattended with `orbit drain`: its grant, selection rule, state folder, STOP, limits, fold-in and report.
- [MORSE.md](MORSE.md) — Morse, the project coordinator: enrolled sessions' questions and messages, its stages, grant, triage, reasoning turn, harness capabilities, FOR YOU rows, shared launch admission and cooperative worktree transfers (`orbit morse`).
- [Codex app-server protocol spike](research/morse-codex-app-server.md) — observed input answers, interrupt, persisted-thread resume and injected turns on client 0.169.0; raw exchanges and constraints for Morse's proposed managed launch and messaging.
- [LAND.md](LAND.md) — the single-writer lander, `orbit land`: its shadow mode, lease and batch record, and the landing path behind `landing.authority`: the fast-forward and the red-batch rules.
- [Test efficiency](research/test-efficiency.md) — execution inventory, measured fixture costs and bounded qualification before capacity decisions.
- [Validation delivery runbook](plans/validation-delivery/RUNBOOK.md) — Orbit's supervised manual CI and test-reliability work; this is not an executable program.
- [STYLE.md](STYLE.md) — the shared Ops palette, glyphs, progress and layout conventions.

The Claude plugin's command briefs define the session actions:

- [/handoff](../plugin/commands/handoff.md) — save a self-contained handoff; in Claude Code the operator then types `/clear` to load it once in a new session, and the save says what was saved, copied and what to do next (a manual recovery in Codex).
- [/unblock](../plugin/commands/unblock.md) — rank backlog holds, collect operator answers and land the resulting task changes.
- [/memory-consolidate](../plugin/commands/memory-consolidate.md) — propose an index under the memory cap; the operator reviews and swaps it.

`orbit help`, `wt --help` and `task --help` list commands without starting work. `orbit update` advances the installed
Orbit copy and refreshes its plugin; Ops PULL advances a project's base checkout. See the Ops recovery section for
local changes, refused updates and manual install steps.

## Adopt it

- [Design maps](DESIGN-MAP.md) — validate, search and render a local knowledge map.
- [UI design tools](UI-DESIGN.md) — Refero and Claude Design in UI-scoped brainstorms, tasks and checks: preflight states, sign-in, the handoff record, the evidence record and the operator smoke.
- [Design-map refusal recovery plan](superpowers/plans/2026-10-23-design-map-refusals.md) — publication partitioning and bounded text recovery implementation.
- [Agent tab glyphs plan](superpowers/plans/2026-10-26-agent-tab-glyphs.md) — optional persistent-role titles, terminal pinning and task-outcome regression coverage.
- [Design map on a second machine plan](superpowers/plans/2026-10-27-design-map-second-machine.md) — the two map repositories, their hygiene, the runtime on another machine and the product's own history map (NF-MVPWU8SQ5NVB).

For the adopter bringing another repository onto Orbit:

- [CONFIG.md](CONFIG.md) — `.orbit/config.json`, project paths, branches, backlog commands and validation.
- [ADAPTER.md](ADAPTER.md) — the optional module for project behaviour that cannot be expressed as config.
- [TEMPLATES.md](TEMPLATES.md) — task kinds, required criterion tags, checks and template ownership.
- [PACKS.md](PACKS.md) — per-workflow rule files under `packs/`, their id-ed bullets and their lint.

Commit the project's config, run `orbit adopt --check`, then `orbit adopt` from that repository with the installed
command. `orbit adopt --default` selects the project opened outside an adopted repository and by Agent Deck.
For extra project setup, keep a project-owned setup script beside its config (for example under `.orbit/`) and
run it according to that project's instructions. This is a convention, not an automatic script invocation by
`orbit adopt`; Orbit does not take over environment files or database setup.

## Change it

- [Ops menu v2 handoff](../design/ops-menu-v2/README.md) — reviewed design, offline mock, glossary and seven implementation tasks.

For contributors and implementation agents:

- [AGENTS.md](../AGENTS.md) — dev-copy isolation, branch and landing rules, guards, and recovery.
- [AGENT-REFERENCE.md](AGENT-REFERENCE.md) — the building-Orbit quick reference: affected tests, CI evidence, templates, config keys, generality and where things live.
- [PROVIDERS.md](PROVIDERS.md) — Claude Code and Codex side by side: launch flags, sandboxes, gaps, guards and checked versions; Mirror workers for BACKLOG, resume, headless dispatch and BATCH; Antigravity (Gemini 4) for headless dispatch and BATCH units.
- [chain/briefs/](../chain/briefs/) — the agent, backlog unit, supervisor and program execution briefs.
- [plugin/commands/](../plugin/commands/) — the source briefs for the Claude plugin commands.
- [REVIEW.md](REVIEW.md) — the dated code review, its findings and reviewed boundaries.
- [plans/](plans/) — implementation plans and supervised manual runbooks for development work.
- [Backlog specification review plan](plans/backlog-spec-review.md) — evidence, acceptance checks, routing and dependency review for every open task.
- [Backlog specification review](research/backlog-spec-review.md) — the result: a ledger row for every open task, every dependency edge with its reason, close candidates and what needs the operator.
- [research/](research/) — research appendices with evidence, experiments, limits and recommendations.
- [Morse conversation and operator surface](research/egm-morse.md) — proposed specification, six research assessments, EGM reuse boundaries and ranked delivery plan; documentation only, with runtime work awaiting review.
- [Durable plan CLI and schema](DURABLE-PLAN.md) — explicit per-worktree plans, ownership, routing references, retirement and recovery.
- [Durable agent plans initiative](plans/durable-agent-plans.md) — umbrella, five delivery tasks and model-routing persistence requirements.
- [Router design baseline](superpowers/specs/2026-11-02-model-routing-design.md) — authoritative selection, revalidation, revision and qualification contracts; activation remains gated.
- [Morse alignment design](superpowers/specs/2026-11-24-morse-alignment-design.md) — agents kept in step through Morse, with Jev judging what agents say changed; draft 3, not built.
- [Morse alignment checks plan](superpowers/plans/2026-11-24-morse-alignment-checks.md) — the two checks that come before any build: steering a running Codex turn, and whether Jev can judge impact.
- [Morse board plan](superpowers/plans/2026-11-24-morse-board.md) — slice 1: who is working, on what, and what landed under you.
- [Morse sentences check plan](superpowers/plans/2026-11-24-morse-sentences-check.md) — whether Jev can judge a sentence saying what changed.
- [Codex steer probe](research/morse-codex-steer.md) — a notice reaches a running Codex turn through `turn/steer`; whether the agent adjusts is not shown.
- [Morse impact replay](research/morse-impact.md) — how often a landing mattered to an agent at work, and whether Jev can tell: rules registered first.
- [Morse sentences check](research/morse-sentences.md) — whether Jev can judge a sentence saying what changed, on hard examples: a pass that is not stable, and permits `watch` only.
- [Backlog lifecycle as a field](superpowers/specs/2026-11-lifecycle-as-a-field.md) — a closed task stays where it is; `archive/` becomes frozen history (operator decision 2026-11-03; build T-MW07I8PZ6KTR).
- [Router architecture probes](research/model-routing-probes.md) — bounded native protocol, deterministic persistence/failure evidence, foundation coordination and later evaluation protocols.
- [ROUTER.md](ROUTER.md) — the Router's eligibility, lock and admission contract before launch, the route input (`orbit router request`), its operator modes, gate records (`orbit router gate`) and grants (`orbit router grant`), a change's severity tier (`orbit router severity`), and how to use it today.
- [ROUTER-ADOPTING.md](ROUTER-ADOPTING.md) — activate the practical Router policy in an adopter project, from its configuration pull request and local evidence to renewal and rollback.
- [Router delivery plan](plans/model-routing.md) — selected launch boundary per harness, slices with validation and rollback, R01–R23/T01–T49 traceability and separate activation gates.
- [Router remediation plan](plans/router-remediation.md) — why routing barely routed after activation, the twelve-task initiative that fixes characterization, child delegation and interactive parents, its order and decisions.
- [Routed versus default launches](research/router-routed-vs-default.md) — an eight-day comparison of launch share, completion costs, first-pass evidence and recorded recovery; advisory and gates nothing.
- [Router Ops pane plan](plans/router-ops-pane.md) — the operator's decisions, the staged pane and its locked mock, the launch log and `orbit router report`, the usage steps walked by hand, and the execution tasks; none of it is built yet.
- [Durable live plans](research/durable-plan.md) — Claude/Codex reset probes, native goals, in-tab progress and proposed build tasks.
- [Seedling sandbox review](research/seedling-sandbox.md) — what the seedling's walls are for, every refusal recorded in past seedlings, three options compared for Claude and Codex, and the follow-up tasks.
- [Dispatched refusal evidence](research/dispatched-refusal-evidence.md) — why dispatched rows have no refusal observation, the sources compared, the implemented and proposed evidence contracts, and the decisions a gate verdict needs.
- [Bounded consolidation audit](research/design-map-depth/audit.md) — seeded candidate and link review, frozen top-five lists, privacy checks and explicit unresolved denominators.
- [October Actions cost investigation](research/actions-cost-2026-10.md): retained billing evidence, runtime bounds and owned-runner qualification.
- [Pull request pipeline audit](research/pr-pipeline-audit-2026-11.md) — every pull request and run to 2026-11-10: time to merge by week, what failed and why, the lander's one live day, a merge-queue comparison, the landing decision put to the operator, and what was measured after the operator's answer.
- [Orbit CI reduction options](research/orbit-ci-reduction.md) — November's bill by repository and runner, the cost of each run path in the current regime, a replay of every red run on `main` against the pre-screen, change lanes, recorded coverage and the Darwin subset, ten options costed from that baseline, and the decision put to the operator; no setting changed.
- [Main push re-test measurement](research/ci-push-retest.md) — every push run on `main` in one week sorted by tree id against green pull request runs' tested trees: reuse, untested trees, full-matrix and pre-screen pull requests, with billed Linux minutes per class and the decision task it warrants; no setting changed.
- [Main push reuse decision](research/ci-push-skip-decision.md) — choose full-Ubuntu tree reuse, retain the full Linux push matrix after a pre-screen, and compare complementary runs and sampling against the observed failures and minutes; implementation is a separate task.
- [Pull request pipeline plan](plans/pr-pipeline.md) — what the operator approved from that audit, the order of work, what is still being investigated and what each answer decides, and what it changes in the target architecture (EN-MWBIJKL3KCMK).
- [Launch destinations and navigation](research/launch-destinations-and-navigation.md) — launch inventory, identity/lifecycle boundaries, placement options and proposed delivery packages; no launch behavior changes.
- [Whether Orbit forks Ghostty](research/ghostty-fork-decision.md) — tab groups, Ops first, colours, Dock icon and badge, and phone answers against six routes; the cost of a fork, the proposed answer contract, verdicts and operator decisions; no behavior changes.
- [Cold project-map retrieval](research/design-map-cold-retrieval.md) — scanner profile, bounded hash memo, regression controls and reproducible fresh-process latency measurements.
- [Dispatch brief latency](research/dispatch-brief-latency.md) — why a mapped dispatch waits on three validated map reads, stage timings in fresh processes and proposed remediation.
- [Jev design-map reranker](research/design-map-jev-rerank.md) — a pre-registered Jev 1.14 arm, through OpenRouter, over the frozen fused top-50 candidates of the 300 dev questions, against the MiniLM and no-reranker arms.
- [Design-map test validity](research/design-map-test-validity.md) — what the earlier design-map tests can and cannot support, issue by issue, the decisions resting on them, and a registered three-stage re-test in an adopting product repository.
- [Design-map re-test](research/design-map-retest.md) — Design half stops for no headroom; project half passes Stage 2 after delegated independent review.
- [Design-map consultation plan](research/design-map-consultation.md) — why dispatched work ignores the map, the kind-routed consultation step and the registered consultation A/B.
- [Design-map consultation A/B](research/design-map-consultation-ab.md) — the A/B's pre-launch record: amendments before launch, stage 0 on 2026-11-03, the procedure, a verdict script under the re-test rule, and the verdict (inconclusive: not launched).
- [Combined retrieval on a fresh query set](research/design-map-retrieval-fresh.md) — the combined retrieval arm against the production baseline on 93 logged agent queries, with pooled blind judgments, nDCG@5, hit@5 and an exact McNemar test.
- [Jev reranking on the fresh design-map queries](research/design-map-jev-rerank-fresh.md) — Jev 1.14 at windows 50 and 100 against the production MiniLM stub on 60 logged design-map queries, with blind judgments of the entries only Jev surfaced and an exact McNemar test.
- [Jev reranking on a larger fresh design-map query set](research/design-map-jev-rerank-larger.md) — Jev 1.14 at window 50 against the production MiniLM stub on a power-sized set of 160 new logged design-map queries, with one-turn pooled judgments, an exact McNemar test and a session-clustered sensitivity.
- [Dispatch-time retrieval](research/design-map-brief-retrieval.md) — what a BM25 or hybrid search at dispatch adds to the brief, and its top-3 relevance on 24 real tasks against their agents' records, from the whole task and from two short queries: injection stays closed.
- [Jev brief inclusion gate](research/design-map-brief-gate.md) — a registered development/held-out measurement of filtering the same retrieved entries, with replayable labels, cost and latency; no brief injection.
- [Ops latency](research/ops-latency.md) — per-keystroke process starts in Ops and BACKLOG and the delayed PULL and UPDATE rows: baselines on the parent commit, the confirmed causes, the fixes and the numbers after them.
- [Project-map faithfulness audit](research/project-map-faithfulness-audit.md) — a pre-registered audit of 50 Haiku-distilled project-history entries against their cited lines and 20 zero-unit sources: 6% unfaithful, no misses, no rerun.
- [Aristotle voice and brake launch](research/aristotle-voice-and-brake-launch.md) — measured engines, fork safeguards, audio boundaries and the proposed initial design.
- [Capped TypeScript language server](research/capped-typescript-lsp.md) — whether a project can opt in to a memory-capped TypeScript server: the extension conflict, the per-project path, measured peak memory with `maxTsServerMemory` unset and set, and the reject verdict.
- [Harness memory](research/harness-memory.md) — what Orbit's long-lived processes hold and why: the design-map server and its model children, the backlog readers that re-parse every tick, the observer's snapshots, aged strays nothing notices; each finding measured, with the fix task minted for it.
- [A lean mint path](research/lean-mint-path.md) — minting from the session that already holds the context: 17 Ops MINT sessions measured against the lean landing of one task, what the guards, the hold scan and backlog-only CI do to it, the proposed `orbit mint --from` command and its preflight, and the build tasks minted.
- [Project memory delivery](research/project-memory-delivery.md) — how a curated lesson reaches a fresh agent through a drain or a manual dispatch in each harness, how each provider's own memory works, an offline probe and live turns that show which revision a session reads, and the proposed design: one approved memory copied into the task's worktree, lessons chosen for the task in three tiers, and a schema for a lesson.
- [voyager/](voyager/) — the Voyager design, contracts and packaging research appendix.
- [superpowers/](superpowers/) — the yolo design record and implementation plan, with shipped amendments noted in the spec.

Follow AGENTS.md to clone a dev copy and work on a branch or assigned worktree. Run `npm ci` in a new worktree,
then `npm test`; shell changes also need ShellCheck or `zsh -n` as the rules specify. Tests use temporary homes,
stubbed tools and fixture projects; [tests/scan.test.mjs](../tests/scan.test.mjs) rejects project-specific names
and secrets. Full command and link claims are pinned in
[tests/operator-docs.test.mjs](../tests/operator-docs.test.mjs) and
[tests/operator-help.test.mjs](../tests/operator-help.test.mjs).

The functional suite reports map and token-pane timing. On an idle machine, run their isolated budgets one at a
time (under 1000 ms for the map including startup, under 500 ms for the pane):

```bash
ORBIT_PERF_CHECK=1 node --test --test-name-pattern='map runs in well under a second' tests/backlog-cli.test.mjs
ORBIT_PERF_CHECK=1 node --test --test-name-pattern='building the pane' tests/ops-tokens.test.mjs
```

Add each new top-level guide or appendix directory to this index with its reading purpose, and give each guide a
`Documentation index` link back here. The operator-docs test checks that coverage.


- [Design-map depth study](research/design-map-depth.md) — reviewed S4 pilot verdict, paired and stratified results, coverage, sizing, limitations and S5 gates.
- [Depth pilot registration](research/design-map-depth/registration.md) — prospective allocation, model pins, budgets, analysis rules and pre-answer stop evidence.
- [Fresh follow-up registration](research/design-map-depth/confirmation-registration.md) — S5 operator continuation, clean-section allocation, bounded authoring and the remaining pre-answer gates.

- [Design-map depth recovery closeout](research/design-map-depth/closeout.md): S4 inconclusive, S5 interrupted and deferred, later trials and parked research; verified preservation and cleanup boundary.

### Architecture rollout

- [Target rollout checklist](plans/target-rollout.md): requirements, functional acceptance and separate implementation, enablement and observation status.
