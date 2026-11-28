---
id: CH-MUWD1FBW2C4T
title: Add CI concurrency groups, merge-group runs and job-level gating to the test workflow
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      .github/workflows/test.yml declares a workflow-level `concurrency` group keyed on the workflow and the ref,
      with `cancel-in-progress` true for pull-request and push runs and false for merge-group runs (cancelling a
      merge-group run ejects the pull request from the queue), and triggers on `merge_group` beside `push` to the
      base branch and `pull_request`, so a merge queue, if the repository enables one, runs the same checks. The
      `scope`, `backlog` and `test` jobs keep job-level `if:` gating and the workflow uses no `paths` filter, so a
      required check can never be left pending by a skipped workflow. tests/ci-workflow.test.mjs pins all three
      (the group and its cancel rule, the merge-group trigger, the absence of a paths filter) and still covers the
      backlog-only and code paths it pins today.
    check: { command: node --test tests/ci-workflow.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: >-
      AGENTS.md "Making a change" says a push to a branch with a run in progress cancels that run (so an agent
      that pushes a fix need not wait for the superseded run), and that the repository may land through a merge
      queue once the operator enables it in the repository settings, with `gh pr merge --auto` then queuing the
      merge; docs/BATCH.md's landing description says the same in one sentence. Nothing either says is now wrong.
    check: { command: "grep -q 'cancel' AGENTS.md && grep -q 'merge queue' AGENTS.md", expected_exit: 0 }
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Orbit's own workflow has no concurrency group, so an agent that pushes a fix while its first run is still going
pays for both runs, and with several lanes landing at once the GitHub-hosted macOS runners (five concurrent jobs
below the Enterprise plan) fill with superseded work. It also has no `merge_group` trigger, so enabling GitHub's
merge queue, which the research recommends for several lanes landing at once (build concurrency equal to the
lane count, small groups, a flake rate that bounds the batch size), would leave queued merges with no checks.
And a workflow-level `paths` filter would leave a required check pending on a pull request it skips, which
blocks the merge; Orbit gates at job level already and this task pins that so it stays so (the planning
session's report on agent fleet resource and CI limits, 2026-10-06).

This is the repository's own CI etiquette. Enabling the merge queue is a repository setting and the operator's
step; this task makes the workflow ready for it and documents the agent-facing consequences. tests/ci-workflow.test.mjs
already parses the workflow, so the pins are small additions.
