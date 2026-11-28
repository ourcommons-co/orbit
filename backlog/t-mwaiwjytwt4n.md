---
id: T-MWAIWJYTWT4N
title: orbit dispatch --provider mirror runs on Codex when routing is automatic, and says Mirror
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
type: BF
kind: bugfix
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "An explicit `orbit dispatch <id> --headless --provider <p>` (and the picker's Claude, Codex and Mirror rows) pins that harness: under router mode automatic the Router may choose a model within it but never switches harness. Only the 'Let Orbit decide' path lets the decision choose the harness. A pinned harness whose route is refused or unqualified refuses with its reason; it never launches another harness."
    check:
      command: "node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "The 'dispatched … headless to …' line (ops/agents.zsh ~1962) and run.json name the harness, provider and model that actually launched, read from the launch record, not the requested --provider."
    check:
      command: "node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 15.958362, session: 5b594cef-33c1-4b94-a8ac-d4c7af2bb1b4, usage: { input: 128, cache_creation: 447874, cache_read: 7052607, output: 66121 }, context_pct: 4.5 }
---

On 2026-11-10 the operator ran `orbit dispatch T-MVZRQ59XKBV2 --headless --provider mirror` to try Beam. It printed
`dispatched T-MVZRQ59XKBV2 headless to Beam (Mirror)`, but the run's `run.json` says `provider: codex`, route
`gpt-6.1-sol` high on the OpenAI worker home: the Router re-chose the harness. In `ops/dispatch_headless.mjs`
(~line 235–275) `--provider` is only the site's fixed fallback when the router mode is automatic:
`dispatchHarness(context, provider, decision, gates)` may select another harness and the code then sets
`provider = selected`. `--model` already opts out (`ownModel`), but a bare `--provider` does not, and the success line
in `ops/agents.zsh` prints the requested engine, not what ran.

An operator who names a harness means it; "Let Orbit decide" is the path that leaves the harness to the Router.
T-MWA9SW8PYMAF (DeepSeek picker row) depends on the same pinning, so a pinned DeepSeek profile cannot be re-routed.

Tests that prove it: `tests/dispatch-headless.test.mjs` (automatic mode with a decision choosing codex while
`--provider mirror` is given: launches mirror or refuses, never codex; success output and run.json name the
launched harness and model; the orbit-auto path still follows the decision).

## Agent decisions

Agent decision (2026-11-10, yolo): an explicit --provider pins the harness and the Router may still pick the model within it. Why: it honours the operator's choice while keeping routed budgets and qualification for that harness. Alternatives: treat --provider like --model and skip routing entirely (rejected: loses paid admission and model choice the operator still wants inside the harness); keep re-routing and only fix the message (rejected: the operator still cannot try a specific harness).
Agent decision (2026-11-10, yolo): a pinned dispatch handed a decision for another harness refuses with the launch-site resolver's existing `site-harness` reason. Why: the criterion says a pinned harness refuses with its reason and never launches another, and every other pinned site (BATCH, the bare wrappers) already refuses this way. Alternatives: run the pinned harness's fixed configuration and log the mismatch (rejected: it would start an unrouted, possibly unbudgeted session where the Router said something else); add a new reason code for dispatch (rejected: a second name for the refusal `siteRoute` already makes).
Agent decision (2026-11-10, yolo): "Let Orbit decide" reaches the launcher as an internal `--router-harness` flag that only the chooser's row passes; `orbit dispatch` gains no new option. Why: the criterion names that row as the only path that leaves the harness to the decision, and the smallest change keeps the command's contract. Alternatives: `orbit dispatch --provider auto` (rejected: a new adopter-facing form with its own fallback and drain questions, minted as NF-MWAMERLQGTM2 instead); an environment variable the chooser sets (rejected: it would leak into nested dispatches and is invisible in the launch's argv).
Agent decision (2026-11-10, yolo): `orbit drain` launches stay pinned to the drain's `--provider`, including its `claude` default, and a pinned run's bounded-recovery successor stays in its harness. Why: the drain dispatches through `orbit dispatch --headless --provider`, the criterion pins that form with no exception, and docs/DRAIN.md already says `--provider` is the harness every dispatch uses and checks capabilities against it. Alternatives: let a drain with no `--provider` leave the harness to the Router (rejected: it needs the open CLI form above and a capability check per chosen harness, so it is its own task); let recovery cross harnesses for pinned runs (rejected: a second meaning of pinned, and the criterion says it never launches another harness).
Agent decision (2026-11-10, yolo): run.json gains `requested` ({ harness, pinned }) and `launched` ({ harness, model, effort, model_provider }) beside the existing fields, and the dispatched line is built from `launched` as read back from run.json (`Codex, gpt-6.1-sol high`; Mirror reads `Mirror, <model> on <provider>` instead of the fixed "Beam (Mirror)"). Why: readers of `provider`, `route` and Mirror's `model` keep working, and the line can no longer name a model or harness that did not start. Alternatives: change `provider` to an object (rejected: the drain, the launch ledger and task actuals read it as a string); keep "Beam (Mirror)" for every Mirror run (rejected: the Router can choose another Mirror model, and the line would then name the wrong one).
