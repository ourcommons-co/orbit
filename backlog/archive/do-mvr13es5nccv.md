---
id: DO-MVR13ES5NCCV
title: Say that a re-run of the test workflow keeps the pull request's original event payload
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-chain-fixes-0-1, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/DESIGN-MAP.md, beside its paragraph on the required `test` workflow's scope job linting the event payload, says that `gh run rerun` replays the run's original pull_request payload, so after a PR body's design-map record is corrected the scope job still lints the old body; publishing the corrected body takes a new push or a close and reopen of the pull request."
    check:
      command: "grep -q 'gh run rerun' docs/DESIGN-MAP.md && grep -q 'reopen' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The claim it builds on still holds: the scope job reads the PR body from the event payload file (`GITHUB_EVENT_PATH`), not from the live pull request. This check passes before the change, legitimately: it pins the code fact the new sentence describes, so the two cannot drift apart."
    check:
      command: "grep -q 'GITHUB_EVENT_PATH' docs/DESIGN-MAP.md && grep -rqs 'GITHUB_EVENT_PATH' .github/workflows"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

**What is wrong.** A re-run of the test workflow (`gh run rerun`) keeps the run's original pull_request event payload.
After an agent corrects a PR body's `## Design map` record, re-running the failed run makes the scope job lint the old
body again. Neither docs/DESIGN-MAP.md (the "required `test` workflow lints the event payload in its scope job"
paragraph) nor the briefs say so. PR #811 needed a close and reopen to republish the same head, which cost unit 3
extra CI attempts.

Found by run 2026-10-27-1-chain-fixes-0-1, unit 3 (T-MVMHTTQI4RG8). Minted at the chain-fixes stage-end boundary of
program 2026-10-27-1 (mint slot 4).

**Change.** Add the sentence to docs/DESIGN-MAP.md only. A brief change, if one is wanted, is a separate pull request
(AGENTS.md: one brief section per pull request).

## Tests that prove it

- AC1's grep for the new claim, paired with AC2's grep of the workflow fact it describes.
- tests/operator-docs.test.mjs and tests/scan.test.mjs pass unchanged (nothing project-specific in the new text).
