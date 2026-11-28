---
id: BF-MV61L4CHCQKC
title: program-brief length cap counts the checkout path, so the test fails in a worktree with a long branch name
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/program-brief.test.mjs's compact-prefix test measures the brief with the checkout path and the fixture root replaced by a fixed placeholder (or sets the cap on the prefix file plus a bounded entry-facts allowance), so its verdict is the same from ~/orbit-dev and from a worktree whose path is 100 characters longer; a named case runs the test with import.meta.dirname-length padding and still passes, and the case fails on the code before the fix."
    check:
      command: node --test tests/program-brief.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

tests/program-brief.test.mjs ('shared brief stays a compact stable prefix') asserts body.length < 16000, but the body embeds the checkout's absolute path once (chain/program_brief.mjs:24, the docs/PROGRAM.md reference), so the cap moves with where the checkout lives: 15942 from ~/orbit-dev, 16022 from a dispatched worktree under .claude/worktrees/ with a 69-character branch name, where the test fails with no change to the brief. Found by RS-MV5XYS00903K (2026-10-13).

Reproduce: `git worktree add .claude/worktrees/<a 69-character branch name> main && npm ci && node --test
tests/program-brief.test.mjs` fails on `assert.ok(body.length < 16000)` with length 16022; the same test from
~/orbit-dev measures 15942. The brief mentions the checkout path once and the fixture root once, so the margin is
58 characters at ~/orbit-dev and shrinks by one per character of path.

Root-cause hypothesis: the cap was set as a budget for the shared prefix (chain/briefs/PROGRAM.md) plus entry facts,
but the entry facts carry two absolute paths whose length the test does not control. Fix the test to normalise the
paths before measuring, or assert the prefix and the entry facts separately with the paths excluded. Do not raise
the cap: the point of the test is that the prefix stays compact and cache-stable.

Implementation evidence (2026-10-14): fixed together with BF-MV4TRZX0YARL. A named regression pads paths by import.meta.dirname.length plus 100, fails against the original raw-length budget and passes with fixed placeholders for known path values. Added prose still counts against the original 16000 limit. All 18 program-brief tests pass. Whole-suite evidence is recorded separately at the final branch gate.

Final verification (2026-10-14): `env -u NO_COLOR npm test` passed all 1795 tests at normal concurrency, with no skips (507.8 seconds). An earlier full run exposed a missing review-inventory registration for the new design-map module, now corrected, and the pre-existing MERGE QUEUE stale-row failure tracked by BF-MV4Z6C15JNX9; that case passed unchanged in isolation and in the final full run. No assertions, waits or concurrency limits were weakened.
