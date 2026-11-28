---
id: T-MVNS7WP4XXJD
title: Make the configured Node MERGE QUEUE PTY reload check deterministic
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled named regression reproduces the missing MERGE_RELOADED output under delayed reload scheduling before the fix and passes after it. The configured Node MERGE QUEUE case still proves producer-before-raw/exit-after-raw ordering, initial and reloaded rows, Escape return and terminal restoration without retries or wider deadlines.
    check:
      command: 'node --test --test-name-pattern="remaining producer: configured Node MERGE QUEUE" tests/ops-ui.test.mjs'
      expected_exit: 0
  - id: AC2
    done: true
    text: The PTY regression rejects a suppressed or failed reload rather than accepting MERGE_INITIAL as success; adjacent producer cases retain their raw-mode, diagnostic and cancellation assertions.
    check:
      command: 'node --test --test-name-pattern="remaining producer:" tests/ops-ui.test.mjs tests/ops-tooling.test.mjs'
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a174d6-39c4-7ce0-9448-6cd10b135555, usage: { input: 95020, cache_read: 1626752, output: 12565 } }
---

Found during BF-MVKGNJKJHR6O verification on parent e9683c4bae6356b555ea8426c61893bcdd977265.
`node --test tests/backlog-lint.test.mjs tests/ops-ui.test.mjs tests/review-inventory.test.mjs`
failed the unchanged `remaining producer: configured Node MERGE QUEUE stays raw and its timed reload
still draws rows` case after 10.14 seconds. The trace contained `producer-started-before-raw`,
`producer-exited-after-raw` and `MERGE_INITIAL`, but no `MERGE_RELOADED`; the Python driver failed
`PTY deadline before all keys were sent` at `tests/helpers/sibling-producer-pty.py:68`.
The isolated AC1 command passed unchanged in 6.57 seconds. Other test runs were active on the machine;
scheduling sensitivity is a hypothesis, not a confirmed cause.

The test is at `tests/ops-ui.test.mjs` (search its exact name) and uses `remainingProducerFixture`,
`tests/helpers/sibling-producer-fixture.mjs` and the Python PTY driver, independently of landingFixture.
It sets `_OPS_MQ_POLL=0.2`, observes a real configured Node producer and uses real fzf/zsh.
Trace the reload trigger and row publication before choosing a fixture or production fix. Establish
a controlled ordering that reproduces the omission on the parent; do not hide it with retries,
a larger timeout or weaker assertions. Keep the scratch HOME and all external-service stubs.

Tests that prove it: retain the real producer/raw-mode ordering and exact initial/reload markers,
add a named controlled delayed-reload case beside this test, and a negative control that suppresses
or fails reload and must be rejected with a diagnostic. Retain the neighbouring failed-UNBLOCK and
Escape/terminal-restoration checks. AC1/AC2 may legitimately pass before implementation because the
observed failure is intermittent; the controlled pre-fix regression is required evidence, not a
passing isolated retry. AC3 runs through the final PR head's required CI.

Related: BF-MVGBTJ7MX432 landed the producer descriptor isolation; its failure was terminal-mode
restoration, unlike this missing reload. No dependency is needed because that fix is already landed.

Agent decision (2026-10-25, yolo): capture the intermittent MERGE QUEUE reload omission as a separate bugfix. Why: it uses an unchanged separate fixture and fixing it would expand the assigned landing-fixture task. Alternatives: change the PTY deadline here (rejected: hides an unlocalized failure and widens scope); ignore the passing isolated rerun's earlier failure (rejected: loses reproducible trace evidence for a flaky check).

## Investigation

Root-cause hypothesis (2026-10-26, before the fix): `_ops_mq_view` binds every timer tick directly
to `reload-sync`. A tick cancels the preceding reload when the configured producer takes longer
than `_OPS_MQ_POLL`; `reload-sync` delays row publication until completion but does not serialize
commands. Repeated cancellation therefore keeps the initial rows without publishing the reload.
Confirmation: delay each reload past the 0.2-second poll, trace process starts/publications, and
observe repeated starts without a publication. Refutation: the delayed command completes and
publishes while the marker is still absent (which would instead implicate rendering/observation).

Pre-fix evidence on dispatch parent `904cab2a9981f22ffd23043735d7e8ae5ff7a777`:
`node --test --test-name-pattern="remaining producer: configured Node MERGE QUEUE publishes a controlled" tests/ops-ui.test.mjs`
failed after 10.14 seconds with `PTY deadline before all keys were sent`. The real configured
producer's reload was delayed 400 ms against the unchanged 200 ms timer; its trace recorded
repeated `reload-started` processes and no `reload-published`. Production `_ops_mq_view` and both
sibling PTY helper files are identical to reported parent `e9683c4bae6356b555ea8426c61893bcdd977265`.
The unchanged isolated original case passed; this is not used as regression evidence.

The retained delayed case was also run against an archive of the originally reported parent
`e9683c4bae6356b555ea8426c61893bcdd977265`, with only the new test block overlaid. The same command
failed after 10.08 seconds: both producer/raw events, `MERGE_INITIAL`, 46 reload starts,
zero publications and no `MERGE_RELOADED`. No production or helper changes were present in that archive.

Confirmed cause and fix: `ops/ops_menu.zsh:752` launched another `reload-sync` every 200 ms,
cancelling a producer that needed 400 ms before publishing. `_ops_mq_view` now unbinds its timer
at start and during a reload, then rebinds it on `load`. The stream's EOF controls rearming, so
both the initial stream and a slow reload finish before another starts. The regression verifies
two completed timed generations from their original producer PIDs and keeps the real PTY's raw,
Escape and restoration assertions. A producer exiting 7 must be rejected with an explicit
`awaiting 'MERGE_RELOADED'` diagnostic even though the initial row was drawn. The poll stays at
0.2 seconds and the existing 10-second PTY/15-second subprocess deadlines are unchanged.

Agent decision (2026-10-26, yolo): serialize MERGE QUEUE timer reloads at fzf's load boundary. Why: traced cancellation prevents publication in production as well as the fixture. Alternatives: increase the test deadline or poll interval (rejected: hides producer starvation); replace timed reload with a test-only manual trigger (rejected: stops exercising the broken production path).

Sibling search: `_ops_tokens_view` and `_ops_load_view` use the same direct periodic reload;
recorded separately as T-MVOB5NZW6RXH. Their fix is outside this task. Other reload bindings use
manual actions or change probes rather than this pattern.

Validation: AC1's three cases and AC2's eight cases pass. The final PR head's required `ci-ok`
will supply AC3; the local suite-green mark remains unset and closure is conditional on that CI.
Lesson: none (the violated publication invariant is captured in the regression).
