---
id: EN-MV3G8P0X9CBE
title: Give dispatched sessions the same found-work step as BATCH units
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [NF-MV3G8ORUXYLF]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/task_brief.mjs renders a found-work step that names the backlog CLI's `new`, the rule that the task is minted in the agent's own task branch and filled from the kind template, and the PR-body heading \"Found work\". The agent then carries on with its own task."
    check:
      command: "node --test tests/yolo-briefs.test.mjs tests/ops-tooling.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "The yolo spec's rule 5 and docs/OPS-MENU.md (dispatch) say where found work goes."
    check:
      command: "grep -q 'Found work' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-program-yolo-0-3, unit: 5, model: gpt-6.1-sol, pr: 235, cycle_minutes: 42, ci_attempts: 1, first_pass: true }
---

Yolo rule 5 says "Found work. Mint it without asking", but not how. ops/task_brief.mjs (the brief for a task
dispatched from BACKLOG) has no found-work step, so a dispatched agent may open a separate MINT, a separate PR, or
nothing. Give it chain/briefs/AGENT.md step 5's rule: `<backlog cli> new` in its own task branch, fill the file from
the kind template, list it in the PR body under "Found work", and carry on. The new task lands with the agent's PR at
no extra CI run, and the next dispatch or plan picks it up.

Agent decision (2026-10-11, yolo): depends_on NF-MV3G8ORUXYLF, although the draft said none. Why: the note's
phased-plan dependency line (D2, D4 ← D1) puts it after D1 in the same lane, and both edit the yolo rules text.
Alternatives: no dependency, as drafted (rejected: the two would conflict on the same lines if run in parallel).

Source: draft D4 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-13, yolo): share the found-work step between the dispatch brief and live yolo rule 5, and mint discoveries in the assigned task branch. Why: both entry points give the same reversible procedure and the discovery lands with the assigned work without another CI run. Alternatives: keep separate copies of the instructions (rejected: the dispatch brief and live rules can drift); open a separate MINT session and pull request (rejected: it changes the execution role and adds the extra landing cycle this task removes).
