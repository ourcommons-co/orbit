# BF-MVC2RIVBAL7X: heavy-slot wait-notice fixture clock

Base: `2c6dcf7` (merged unit 4). Production code and CI configuration are unchanged.

## Controlled regression

The original holder fixture controlled only the notice cadence clock. Its age
assertion accepted 120–129 seconds while `holderText` read the real `Date.now()`
independently (`ops/load.mjs:84-89`). A scheduling pause crossing 130 seconds
therefore failed on correct production output.

Before correcting the assertion, the original test used started=1000000 and a
test-scoped `Date.now()`=1130000. The unchanged `/12\ds/` assertion rejected
`Waiting for heavy slot: held by pid 42, program, 130s, npm test`.

```sh
env -u NO_COLOR node --test --test-name-pattern='load run wait notices' tests/ops-load.test.mjs
```

Result before the correction: exit 1, 0/1 passed. Full sanitized output:
`BF-MVC2RIVBAL7X-red.txt`.

## Fixture correction

The real `loadWaitNotice` now runs with a test-scoped `Date.now()` replacement.
Named cases cover 120000ms, 129999ms, and exactly 130000ms of holder age, with
literal expected ages 120s, 129s, and 130s. Each verifies the complete immediate
notice and next deadline, silence one millisecond before the cadence deadline,
and the complete notice exactly at that deadline after advancing the reader by
one minute (180s, 189s, and 190s). A separate null-holder case checks the exact
queue-arbitration message and the same cadence.

The synchronous test context restores its clock replacement automatically. No
child process, persistent fixture state, production clock hook, timeout change,
or broader age regex was added. The sibling search found no additional live
holder-age assertions outside this test. Production callers remain unchanged.

## Review and validation

The AC1 command above passed 4/4. The complete changed test file passed 40/40:
`env -u NO_COLOR node --test tests/ops-load.test.mjs` (35.311 seconds).
Scan and review inventory passed 3/3; backlog lint passed (362 task files).
An independent read-only reviewer found no Critical, Important, or Minor source
issues. Full-suite evidence and closure bookkeeping were pending that review;
the reviewer made no claims about those unfinished steps.

No new work was found. Lesson: none.

## Local full suite

Command: `orbit load run --priority program -- env -u NO_COLOR -u CHAIN_REPO_ROOT npm test`.
Revision: `ae99bf3c244d10576fad7fffc3c378989bafb21f`; working tree clean at launch.
UTC: 2026-10-20T04:38:25.313Z to 2026-10-20T04:47:09.256Z. Exit: 0.
Both pre/post `orbit load check --json` readings returned `fit`; both checks
were independently verified to append their sample to machine load history.
Full readings and history verification: `BF-MVC2RIVBAL7X-local-suite.json`.
Full sanitized output: `BF-MVC2RIVBAL7X-local-suite.txt`.

```text
ℹ tests 2510
ℹ suites 0
ℹ pass 2510
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 523283.333209
```

The subsequent commit records validation evidence, task closure and the cursor;
the tested source and test files are unchanged after this suite.
