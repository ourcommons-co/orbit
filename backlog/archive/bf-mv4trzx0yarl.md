---
id: BF-MV4TRZX0YARL
title: Program brief length test fails in a checkout with a long path
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-12
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`shared brief stays a compact stable prefix with no pasted runtime observations` (tests/program-brief.test.mjs) passes in a checkout whose absolute path is 120 characters long, as it does in a short one: the cap judges the brief's text, not the length of the paths the entry facts embed."
    check:
      command: "node --test tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

In a dev worktree under `.claude/worktrees/feat-en-mv3g8q5ky5xi-seedling-access-open-web-read-everything` (a
checkout path of about 110 characters), `npm test` fails one test: `shared brief stays a compact stable prefix
with no pasted runtime observations` (tests/program-brief.test.mjs:39) asserts `body.length < 16000`.
`chain/briefs/PROGRAM.md` is 15352 bytes since ca188c4 ("feat(backlog): share readiness across unattended
dispatch", 2026-10-12), and the brief's "Entry facts" tail embeds absolute paths (`TEMPLATE_POINTER` names the
checkout's `templates/kinds` folder: 524 characters here), so the total depends on where the checkout lives. CI on
`main` is green (short runner paths); a long local path tips it over. Found while running the suite for
EN-MV3G8Q5KY5XI, whose branch does not touch `chain/` or that test.

Fix so the cap measures what it means to guard (the stable prefix, or the brief with its paths normalised) rather
than the checkout's path length; trimming PROGRAM.md back under the cap with headroom is the other half.

Implementation evidence (2026-10-14): the controlled long-path case measured 15933 versus 16185 raw characters for identical content. The budget now replaces only known checkout, fixture and worktree paths with a fixed placeholder. The named regression uses import.meta.dirname-length padding plus 100 characters, proves equal normalized lengths, and proves additional prose still consumes the unchanged 16000-character cap. All 18 program-brief tests pass; no production brief changes were needed. Whole-suite evidence is recorded separately at the final branch gate.

Final verification (2026-10-14): `env -u NO_COLOR npm test` passed all 1795 tests at normal concurrency, with no skips (507.8 seconds). An earlier full run exposed a missing review-inventory registration for the new design-map module, now corrected, and the pre-existing MERGE QUEUE stale-row failure tracked by BF-MV4Z6C15JNX9; that case passed unchanged in isolation and in the final full run. No assertions, waits or concurrency limits were weakened.
