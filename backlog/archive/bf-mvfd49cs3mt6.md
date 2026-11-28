---
id: BF-MVFD49CS3MT6
title: "ops-ui 'delayed readiness preserves every idle MINT title transition' failed once on hosted Ubuntu: not landed where done was expected"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The cause is confirmed before a fix: why the sixth title change of the startupDelayMs 4000 case read `📤 not landed` (with no PR number) after the PR was set MERGED, instead of `✅`. A deterministic regression orders the same events (a refresh whose PR read precedes the MERGED state publishing after it, or whatever the trace shows), red before the fix and green after, without raising waits or retrying. The case's title sequence and its 'nothing retitles once landed' check keep their assertions."
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while landing BF-MVF5W26G1LBN (PR #440). Hosted run **39268647848**, attempt 1, Ubuntu shard 1 (job
118114953854, on the refreshed partition `post-F-timings-39255978401`): `tests/ops-ui.test.mjs:1473`, case "mint not
landed: delayed readiness preserves every idle MINT title transition" (the `startupDelayMs: 4000` variant), failed at
line 1512:

```
merged: done, though origin/staging has not been fetched
+ '🟠 📤 not landed T-7K3M9P2Q4R5W fixture'
- '🟠 ✅ T-7K3M9P2Q4R5W fixture'
```

Titles 1 to 5 matched (busy, not landed, not landed · PR #42, waiting, not landed · PR #42). After
`fx.setPrs([... state: 'MERGED' ...])`, the sixth title change was a plain `not landed`, without the PR number, so
a refresh appears to have published a result computed from a state where no PR was visible, after the merge was
set. A re-run of the failed job (attempt 2) passed. The case passed in every recorded local suite
(docs/plans/validation-delivery/fixture-reliability/*-local-suite.txt).

This is the second hosted flake on the refreshed partition in two ordinary runs (the other is BF-MVFC51PRDC2J);
the refresh moved which files share a shard, so both may be timing sensitivity that new neighbours exposed. That
matters for RS-MVEMUCQO4FEG, whose A4 option waits on ten ordinary runs without a flaky red.

## Tests that prove it

- A deterministic ordering of the watcher's refresh against the PR-state change, red before and green after.
- The four `mint not landed` cases keep their assertions.

## Investigation

Root-cause hypothesis (before the fix): `landingFixture.setPrs` overwrites `prs.sh` with
`writeFileSync` (`tests/ops-ui.test.mjs:1384` on the parent), exposing a truncated file to the
concurrent shell sourcing it at line 1397. Empty stdout becomes `null` in `mintPr`
(`ops/stranded_tasks.mjs:104-106`), so `landingNote` returns plain `not landed`. The watcher
queries and publishes synchronously (`ops/tab_status.mjs:274-293`), ruling out overlapping
refreshes publishing out of order. A prior complete OPEN read would retain PR #42.

Confirmation experiment: pause the response writer after opening/truncating its destination,
allow an acknowledged watcher refresh to read, finish writing MERGED, then release that
captured reply. The predicted sixth title is plain `not landed`, with empty captured stdout.
A complete OPEN/MERGED reply under that ordering would refute the hypothesis.

Confirmed on parent `9c2c0c1`, before changing the publication logic:
`node --test --test-name-pattern='a refresh reading during the MERGED write' tests/ops-ui.test.mjs`
exited 1 (0/1 passed). The real watcher produced the same sixth-title assertion as hosted
Ubuntu: actual `🟠 📤 not landed T-7K3M9P2Q4R5W fixture`, expected `🟠 ✅ T-7K3M9P2Q4R5W fixture`.
The trace ended `gh-enter → gh-snapshot <empty> → merged-written → gh-reply → title not landed`.
The test's injected writer splits the existing write at open/truncate and waits for the
actual shell reader; it neither fabricates a PR reply nor changes production refresh logic.
The original hosted log did not capture PR stdout; this controlled reproduction confirms
the truncation defect and its exact observable failure rather than supplying a historical
syscall trace for that run.

Fix: write the prepared response to a sibling file, then rename it over `prs.sh`. A reader
overlapping the write gets the complete previous OPEN response; the next refresh sees MERGED.
The four existing cases retain every assertion, and the new delayed case runs the same full
six-title sequence plus the settled-title/query checks. No waits or retries were increased.

Agent decision (2026-10-20, yolo): fix atomic publication in the fixture. Why: the deterministic trace identifies a torn fixture response, while production refreshes are synchronous and cannot overtake one another. Alternatives: retain the previous PR in production on query failure (rejected: changes real error handling to mask a fixture defect); increase waits or retry the title assertion (rejected: hides the invalid intermediate title and weakens the required sequence).

## Sibling search and failure coverage

`setPrs` is the only concurrently sourced shell PR-response writer under `tests/`.
Its null/failed-query response now uses the same atomic publication path. The existing
exited-MINT case proves Git landing still works while gh fails; the NOT LANDED scan case
asserts the explicit missing-PR-numbers warning when gh cannot list PRs.

Nearby session JSON updates also write in place, but an incomplete read is ignored by
`agentStatus`/`show`, retaining the current title until a complete read. The other PR writer
in `tests/ops-tooling.test.mjs` prepares data before starting its synchronous reader commands.
Neither has this invalid-title publication path. Found work: none.

Lesson: none. The violated publication invariant is captured by the regression.

## Validation

- Deterministic regression: red before publication changed (exit 1), green after (exit 0,
  1/1 passed). The green trace captures complete OPEN data, then `merged-written`, then
  `gh-reply`, followed by a fresh MERGED query and the done title.
- Independent code review: no remaining findings. The read acknowledgement is emitted after
  both snapshot and trace writes, so test scheduling cannot reorder the evidence.
- AC1: `node --test tests/ops-ui.test.mjs` exited 0: 110/110 passed, 0 skipped.
- AC2: `orbit load run --priority side -- npm test` exited 0: 2,494/2,494 passed,
  0 skipped, 605.7 s. The full suite ran once, after the final test changes.
