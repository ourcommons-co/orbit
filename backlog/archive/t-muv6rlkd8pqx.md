---
id: T-MUV6RLKD8PQX
title: Replace BATCH’s separate status dump with a shared run browser
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: BATCH run status and wt chain --browse open the same shared-style browser, list every initialized run
      including older ended runs, and show a selected run’s state, progress, PR and event lines. A fixture
      with at least seven runs can select its oldest run; empty and single-run cases are explicit. Extend
      tests/ops-chain-watch.test.mjs and tests/ops-tooling.test.mjs.
    check:
      command: node --test tests/ops-chain-watch.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    text: The browser refreshes while open, preserves selection by run id, and exits on the same back keys as
      WORKTREES without a success toast. A selected run that disappears is explained. Tests drive the picker
      with changing fixture logs and assert no run files, authorization, STOP file or agent process are
      changed.
    check:
      command: node --test tests/ops-chain-watch.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC3
    text: Remove the independent six-run status loop. wt chain [run] keeps its plaintext event output and orbit
      chain run status keeps its existing machine contract. Honor CHAIN_RUNS_DIR on both browser paths. Update
      docs/OPS-MENU.md and docs/BATCH.md with the entry points and keys.
    check:
      command: node --test tests/ops-chain-watch.test.mjs tests/run.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC4
    text: The full suite passes. Run shellcheck -S warning on changed sh/bash files and zsh -n on changed zsh
      files; update the affected operator help and docs with the final behavior.
    check:
      command: npm test
      expected_exit: 0
---

Kind: duplicate
Surfaces: ops/agents.zsh (_wt_batch_status and wt chain), ops/chain_watch.mjs, ops/ops_menu.zsh, docs/OPS-MENU.md, docs/BATCH.md; BATCH → run status and wt chain.

The BATCH preview already renders chain_watch.mjs run states, units, PRs and last-event ages. Enter → run status instead invokes run.mjs status in a separate loop, stops after six runs despite its comment and picker promising every run, and then auto-returns through a completion toast. wt chain provides the event detail separately and defaults to one run. The operator cannot select the seventh run or drill from the pane's run identity to its events.

Replace the operator-only six-run dump with one read-only run browser shared by BATCH and an explicit wt chain --browse entry. Reuse chain_watch's observations and event renderer, with run.mjs status available as selected-run detail where it adds useful next-action information. Keep wt chain [run] plaintext and orbit chain run status for scripts and supervisors; those interfaces serve distinct purposes. Remove the old capped loop rather than keeping another competing status view.

Related: T-MUV5GNL196VU concerns budgets, not run navigation. T-MUV6AP7JOOFN may refactor helpers but does not add this browser or change the status interaction. No prerequisite is required.
