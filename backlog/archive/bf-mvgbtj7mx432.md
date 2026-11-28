---
id: BF-MVGBTJ7MX432
title: Isolate remaining Ops view producers from fzf terminal modes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: agent, program: 2026-10-20-1, run: 2026-10-20-1-fixtures-0-3, unit: 9 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Controlled PTY tests start each remaining streaming Node producer before
      fzf raw initialization and finish it afterwards. UNBLOCK retains raw mode
      even on a real producer failure, visibly reports diagnostics and returns on
      Escape without starting work. Reproduce TOKENS, LOAD, PROGRAMS and configured
      Node MERGE QUEUE streams individually before choosing caller fixes; preserve
      their rows, reloads, selection and cancellation. Tests fail before each fix
      and pass afterwards without retries or wider deadlines.
    check:
      command: node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes at normal concurrency, and changed zsh passes zsh -n.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-ops-0-1, unit: 4, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 604, cycle_minutes: 21, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

UNBLOCK still restores canonical/echo beneath real fzf when its Node producer starts before raw initialization and exits afterwards; survey the analogous TOKENS, LOAD and PROGRAMS streams separately.

Found by unit 9 of run 2026-10-20-1-fixtures-0-3, program mint slot 8. This is
outside T-MVCBNBORMWYQ's three named producers and blocks no remaining plan unit.

Evidence: at source base 263d70c, `ops/ops_menu.zsh:785` streams
`unblock_view.mjs` into fzf with inherited terminal stdin/stderr. The unit's new
`tests/helpers/sibling-producer-fixture.mjs` can exercise it with
`producer: 'unblock_view.mjs'`, `command: '_ops_unblock_view'`,
`setup: 'ORBIT_BACKLOG_CLI=fixture_cli'`, `producerExit: 1` and an Escape key.
Using `openViewFixture` gives a scratch HOME and unadopted scratch directory;
the real producer's configuration failure then exits after raw initialization.
The driver deterministically fails `producer restored canonical/echo mode
beneath fzf` before sending input. No real backlog or agent is touched.

The same source pattern remains in `_ops_tokens_view` and `_ops_load_view`
(`ops/ops_menu.zsh:760,772`), `_wt_programs`' program/member pickers
(`ops/agents.zsh:659,668`), and MERGE QUEUE when its configured command runs
Node (`ops/ops_menu.zsh:748`). Those are source-review candidates, not yet
caller-specific reproductions. Survey them before selecting changes; do not
rewrite the shared fzf helper or alter already isolated sibling producers.

Tests that prove it: named controlled producer-start/raw/producer-exit cases
next to the view tests, real producer diagnostics, normal Escape and existing
reload/selection behavior. Keep scratch HOME/repositories and stub every
account fetch, viewer and agent; never read real account sessions or credentials.

## Unit 4 investigation (2026-10-23)

Root-cause hypothesis before the fix: the initial streaming producers inherit terminal
stdin and stderr, so Node saves canonical/echo at startup and restores those flags
when it exits after fzf has gone raw. Detaching both descriptors at each caller
should preserve raw mode; a failure of the same ordered PTY cases would refute it.

Confirmed before implementation on merged base daec0e6: `node --test
--test-name-pattern='remaining producer:' tests/ops-ui.test.mjs tests/ops-tooling.test.mjs`
reports `producer restored canonical/echo mode beneath fzf` for TOKENS, LOAD,
UNBLOCK, configured Node MERGE QUEUE and PROGRAMS program rows. The individually
selected PROGRAMS live-member case reports the same assertion. UNBLOCK's real
producer prints `unblock_view: fixture_cli list --json failed` before the failure.
Every case uses scratch HOME/repositories; TOKENS disables account fetches and
redirects session paths, and credentials, agents and GitHub commands are stubbed.

Agent decision (2026-10-23, yolo): isolate the six initial streaming callers with the existing stdin detach/stderr relay pattern. Why: all six ordered PTY cases reproduce terminal-mode restoration and pass with caller-local redirection. Alternatives: collect all rows before opening fzf (rejected: changes streaming and error timing); change the shared fzf helper (rejected: the producer already starts outside it and the task excludes that rewrite).

Cause confirmed after the fix: all six named timing cases pass without retries or
deadline changes. `ops/ops_menu.zsh` isolates UNBLOCK, TOKENS, LOAD and MERGE QUEUE;
`ops/agents.zsh` isolates PROGRAMS' initial program and live-member rows. Plain
output and fzf reload/preview commands keep their existing paths. The real-fzf
scroll regression still covers row reorder/selection, offset past the first
screen, bottom-follow append, shrink and Escape. Its descriptor observations
confirm the existing preview renderer, locked worker, movement transforms and
cached previews all run without a terminal on fd 0, 1 or 2. No viewport helper
or shared fzf helper change is needed.
