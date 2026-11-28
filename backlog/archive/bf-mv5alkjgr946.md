---
id: BF-MV5ALKJGR946
title: Pin Ops menu and UI color fixtures independently of inherited NO_COLOR
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-12
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-program-yolo-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With NO_COLOR=1 inherited, Ops menu and UI fixtures explicitly select their intended color mode and tests/ops-tooling.test.mjs and tests/ops-ui.test.mjs pass; reproduce the affected ANSI assertions before the fix and preserve dedicated NO_COLOR coverage and production plain output.
    check:
      command: NO_COLOR=1 node --test tests/ops-tooling.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes in its ordinary CI color mode.
    check:
      command: env -u NO_COLOR -u CHAIN_PROVIDER npm test
      expected_exit: 0
---

Found while verifying BF-MV3K4HKXAPYN in a Codex unit. The launcher inherits NO_COLOR=1 and the production shared style correctly emits plain output, but menu/UI fixtures implicitly expect ANSI roles. Initial npm test failed the four Ops menu color rows in tests/ops-tooling.test.mjs (PROGRAMS, MERGE QUEUE, MEMORY, TOKENS) and eleven ANSI/style cases in tests/ops-ui.test.mjs, including shared fzf styling, PULL flashing, result lines, gutter styling, rules, spinner frames and the YOLO reverse-red row. A separate zsh SIGINT cancellation failure passed its focused rerun and is not part of this color defect.

Root-cause hypothesis: color-specific fixtures inherit the launcher's preference instead of explicitly selecting ANSI mode; dedicated NO_COLOR fixtures already select plain mode. Reproduce a narrow affected assertion with NO_COLOR=1 before implementation, pin fixture mode rather than changing production rendering, search siblings and run the kind's regression and suite checks. Keep all expected colors, timing and cancellation assertions intact.

Existing discoveries cover the other failures from the same initial suite: BF-MV4W0O4DCB86 covers token color fixtures and BF-MV3UXFSPDEY4 covers inherited Codex provider in context fixtures. Do not duplicate their scope.

Agent decision (2026-10-13, yolo): mint only the uncovered Ops menu/UI color fixtures. Why: the initial suite produced evidence here while the token/provider defects already have tasks; fixing test isolation is outside the backlog CLI unit. Alternatives: duplicating the existing tasks (rejected: would split ownership); changing production NO_COLOR behavior (rejected: would break its public contract).
Program mint slot 17.

Implemented together with BF-MV7SME3O93PA: tests/helpers/ansi-env.mjs clears inherited NO_COLOR before
production imports and shell children in the three Ops ANSI fixture files. Production styling is unchanged.
Baseline evidence and the confirmed import-time cause are recorded in BF-MV7SME3O93PA. A focused baseline
run reproduced all four token assertions and all four menu-row assertions plus seven UI ANSI assertions.
The new failed-provider ANSI regression failed before the preload; explicit NO_COLOR=1/0 children preserve
plain output and visible diagnostics. Existing shell and JavaScript no-color checks remain intact.

AC1 verification: `NO_COLOR=1 node --test tests/ops-tokens.test.mjs tests/ops-ui.test.mjs tests/ops-tooling.test.mjs`
passed all 186 tests (106.4 seconds), including this task's complete test files. Independent review: no findings.

Final suite verification: `NO_COLOR=1 npm test && env -u NO_COLOR npm test` exited 0.
Each run passed 1931/1931 tests with zero failures or skips (1087.7s and 792.0s respectively).
CHAIN_PROVIDER was absent throughout, so these runs also verify the narrower tasks' env -u CHAIN_PROVIDER
suite checks. All three affected files passed within each full suite. No timing rerun or weakened assertion
was needed. Lesson: none; no additional found work.
