# BF-MVCBI89SXSQ7: drain the resident fixture search on watchdog failure

Base: `b9416db` (merged unit 5). The change is confined to the resident test
fixture and its regression; production code and CI configuration are unchanged.

## Controlled regression

The fixture started `first`, then awaited a separate startup watchdog before
observing that promise. A missing acknowledgement bypassed the normal await;
the close-only teardown rejected `first` with `embedding session closed` after
the test had finished.

The named missing-acknowledgement regression invokes the actual fixture in an
isolated Node test runner, suppressing only the acknowledgement and recording
the real child PID independently. It requires exit 1 with the original watchdog
diagnostic, exactly one failed test, no unhandled rejection or post-test activity,
and bounded PID and process-group absence. The nested runner clears
`NODE_TEST_CONTEXT`, following the existing chain-isolation fixture.

Before the fix, this command failed on the forbidden asynchronous activity and
`unhandledRejection` diagnostic, after the intended watchdog assertion:

```sh
env -u NO_COLOR -u CHAIN_REPO_ROOT node --test --test-name-pattern='resident missing startup acknowledgement' tests/design-map.test.mjs
```

Full sanitized output: `BF-MVCBI89SXSQ7-red.txt`.

## Correction and review

The fixture registers an async teardown immediately after creating `first`.
It closes the search and awaits `first.catch`, observing and draining the
close-induced rejection before the hook finishes. It preserves failures from
the watchdog and normal assertions. Death/restart, malformed response, exact
299/300 ms timeout boundaries, repeated lexical fallback and warning/start-count
assertions remain intact.

An independent read-only reviewer found one Important issue in the new test's
fallback cleanup: the earlier scratch-root removal hook deletes its PID file.
The correction caches the PID list immediately after the subprocess returns,
before any assertion. A controlled probe substituted a real detached child
and forced a failure before the explicit cleanup assertion: with the old
file-rereading cleanup the child survived; with cached PIDs it was absent.
The probe killed and verified absence of the old-path survivor as well.
Results: `BF-MVCBI89SXSQ7-cleanup-probe.json`. No other review findings.

The AC1 command passed 4/4 after this correction:

```sh
env -u NO_COLOR -u CHAIN_REPO_ROOT node --test --test-name-pattern='resident .*bounded and falls back|resident missing startup acknowledgement' tests/design-map.test.mjs
```

Output: `BF-MVCBI89SXSQ7-ac1.txt`. The complete test file passed 145/145
(`BF-MVCBI89SXSQ7-design-map.txt`); the final full suite also exercises the
PID-cache correction. The sibling search found no other fixture that starts a
resident search and waits on a separate startup watchdog before awaiting it.
Other nearby resident tests await each search directly.

No new work was found. Lesson: none.

## Local full suite

Command: `orbit load run --priority program -- env -u NO_COLOR -u CHAIN_REPO_ROOT npm test`.
Revision: `17835d4b7006a90de138ebb7f22745a3c032ddf0`; working tree clean at launch.
UTC: 2026-10-20T05:04:27.615Z to 2026-10-20T05:13:21.743Z. Exit: 0.
Both pre/post `orbit load check --json` readings returned `fit`; each check
was independently verified to append its own timestamped machine-history sample.
Full readings and history verification: `BF-MVCBI89SXSQ7-local-suite.json`.
Full sanitized output: `BF-MVCBI89SXSQ7-local-suite.txt`.

```text
ℹ tests 2511
ℹ suites 0
ℹ pass 2511
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 533454.57
```

The subsequent evidence commit records validation, task closure and the cursor;
the tested source and test files are unchanged after this suite.
