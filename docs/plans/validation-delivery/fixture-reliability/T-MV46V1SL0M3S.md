# T-MV46V1SL0M3S: unit 2 evidence

Run: 2026-10-20-1-fixtures-0-1. Unit: launcher-guard-pgrep.

The source repair is complete and AC1 is marked. AC2 is unmarked: the single
full suite failed in two previously unowned, unchanged fixture files. The patch
is retained in a draft PR and is not eligible for merge under the current grant.
The new tasks do not retroactively waive the observed red.

## Confirmed guard failure and repair

An unrelated node process with an argv argument containing bytes ff fe makes
native macOS pgrep fail during locale-sensitive regex evaluation. The identical
probe succeeds in the C byte locale. The exact executable reproduction is in
backlog/t-mv46v1sl0m3s.md. This confirms one cause of exit 3; the historical
incident's discarded stderr prevents proving that incident's exact cause.

Native macOS 26.3 observations:

```json
[
  {
    "locale": "C.UTF-8",
    "status": 3,
    "stdout": "",
    "stderr": "pgrep: Regular expression evaluation error (illegal byte sequence)\n"
  },
  {
    "locale": "en_US.UTF-8",
    "status": 3,
    "stdout": "",
    "stderr": "pgrep: Regular expression evaluation error (illegal byte sequence)\n"
  },
  {
    "locale": "C",
    "status": 1,
    "stdout": "",
    "stderr": ""
  }
]
```

The fix scopes LC_ALL=C to the launcher's ASCII guard search, the dry-agent's
readiness search and the fixture's final exit probe. It does not change the
agent's locale. The final proof still requires exactly exit 1 and now preserves
status, signal, spawn error, stdout and stderr on failure.

Automated regression, before changing runtime files at parent 5e1f4ed:
`node --test --test-name-pattern='launcher: guard probes tolerate' tests/run.test.mjs`
failed 0/1, exit 1, with guard=none and the same illegal-byte-sequence diagnostic.
The controlled executable replays that native failure unless LC_ALL=C, then
execs real pgrep. A real guard must still be found and killed. This avoids
poisoning unrelated probes in the parallel suite with a host-wide invalid argv.

After repair, the original case, regression and persistent-internal-error case
passed 3/3. The original case also passed 1/1 while the actual invalid-byte child
was alive. `node --test tests/run.test.mjs tests/program-dry-launch.test.mjs`
passed 111/111. The full suite also passed all three guard cases. ShellCheck,
JavaScript syntax checks, scan/review inventory and backlog lint passed.

Read-only review found no new correctness defect. The existing launcher error
path (`pgrep ... || true`) and sibling probes are explicitly deferred to
T-MVG3L1RLO06J; general process-list errors must eventually stop reporting none.
Lesson: none (the invariant belongs in the regression).

## Local suites

One full suite; no full retry, source fix outside the unit or hosted substitution:

```json
{
  "command": "orbit load run --priority program -- env -u CHAIN_REPO_ROOT npm test",
  "revision": "32647b5dc6b8dc2f26f2f8e2ec6a0b9f74da13b1",
  "start": "2026-10-20T03:06:42.781123Z",
  "end": "2026-10-20T03:15:59.776779Z",
  "exit_status": 1,
  "load_after_exit": 0
}
```

Node reported 2506 tests, 2504 passed, 2 failed, none skipped, 556303.417 ms.
The ignored complete local log is `.orbit/unit-2-evidence/suite.log` in the unit
worktree. Its SHA-256 is `94be00d4eb8effa0ec455b476e17ccf2a642678b582e224f3c338a6a57e89e68`.
The actionable failures are preserved here (machine-specific paths redacted):

```text
✖ failing tests:

test at tests/handoff.test.mjs:93:1
✖ a clipboard tool on PATH gets a copy, and a failing one never fails the save (3084.629417ms)
  Error: ENOENT: no such file or directory, open '<temp>/orbit-handoff-kbFxQ9/copied.txt'
      at readFileSync (node:fs:436:20)
      at TestContext.<anonymous> (file:///repo/tests/handoff.test.mjs:98:16)
      at Test.runInAsyncScope (node:async_hooks:226:14)
      at Test.run (node:internal/test_runner/test:1382:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:960:18)
      at Test.postRun (node:internal/test_runner/test:1522:19)
      at Test.run (node:internal/test_runner/test:1447:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:960:7) {
    errno: -2,
    code: 'ENOENT',
    syscall: 'open',
    path: '<temp>/orbit-handoff-kbFxQ9/copied.txt'
  }

test at tests/ops-codex.test.mjs:104:1
✖ 0.159.3 format: a Codex tab follows a 0.159.3 rollout from start to question to done (6596.786375ms)
  AssertionError [ERR_ASSERTION]: [] 
  
  0 !== 1
  
      at waitFor (file:///repo/tests/ops-codex.test.mjs:135:12)
      at async TestContext.<anonymous> (file:///repo/tests/ops-codex.test.mjs:142:16)
      at async Test.run (node:internal/test_runner/test:1389:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:960:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: 0,
    expected: 1,
    operator: 'strictEqual',
    diff: 'simple'
  }

```

Both tests were unowned when this suite ran. The clipboard failure is now
T-MVG44YQFNNVZ; the Codex first-title failure is now T-MVG44YUNBBCO. Their
`blocks` claims name this task's AC2 and the actual failing assertion, and this
task's `depends_on` records the reverse edges. The standing known-flake exception
does not retroactively cover these newly minted tasks.

## Load evidence and recording gap

Installed `orbit load check --json` ran immediately before and after the suite;
checks exited 0 with capacity verdict fit. Paths in the maintenance warning are
redacted below; measured fields are unchanged. These observations do not measure
load throughout the interval.

Before:

```json
{
  "reading": {
    "at": 1792465578449,
    "memory": {
      "level": 1,
      "name": "normal",
      "reclaimable_pages": 268793,
      "page_size": 16384,
      "source": "kern.memorystatus_vm_pressure_level"
    },
    "cpu_idle_pct": 77,
    "gpu": {
      "utilization_pct": 1,
      "devices": [
        {
          "utilization_pct": 1
        }
      ],
      "source": "ioreg"
    },
    "processes": {
      "count": 455,
      "limit": 2666
    },
    "cpu_cores": 8,
    "cpu_sample_pct": 97,
    "cpu_load1": 1.85
  },
  "verdict": "fit",
  "refusals": [],
  "unreadable": [],
  "load": {
    "level": "warn",
    "resource": "git-maintenance",
    "block": [],
    "warn": [
      {
        "code": "git-maintenance",
        "detail": "Automatic git maintenance is enabled or unset in the main checkout (path redacted)."
      }
    ]
  }
}
```

After:

```json
{
  "reading": {
    "at": 1792466160351,
    "memory": {
      "level": 1,
      "name": "normal",
      "reclaimable_pages": 240640,
      "page_size": 16384,
      "source": "kern.memorystatus_vm_pressure_level"
    },
    "cpu_idle_pct": 70,
    "gpu": {
      "utilization_pct": 1,
      "devices": [
        {
          "utilization_pct": 1
        }
      ],
      "source": "ioreg"
    },
    "processes": {
      "count": 463,
      "limit": 2666
    },
    "cpu_cores": 8,
    "cpu_sample_pct": 98,
    "cpu_load1": 2.43
  },
  "verdict": "fit",
  "refusals": [],
  "unreadable": [],
  "load": {
    "level": "warn",
    "resource": "git-maintenance",
    "block": [],
    "warn": [
      {
        "code": "git-maintenance",
        "detail": "Automatic git maintenance is enabled or unset in the main checkout (path redacted)."
      }
    ]
  }
}
```

Both checks printed `load history: state lock busy: <cache>/load-history.jsonl.lock;
inspect the writer before removing an abandoned lock`. Neither history append
succeeded. The directory was empty and dated 2026-10-19, which alone does not
prove a writer is dead. No lock was removed or history backfilled. The plan's
machine-history requirement therefore has an explicit evidence gap, recorded in
T-MVG3L1VVIZOK for source diagnostics and safe operator recovery guidance.

## Focused investigation of the unowned reds

Clipboard: a scratch invocation of the real handoff-save script with an immediate
shell/cat pbcopy stand-in succeeded and copied. Delaying that same stand-in four
seconds reproduced the missing copy while preserving successful handoff saving:

```json
[
  {
    "case": "fast",
    "status": 0,
    "elapsed_ms": 2397,
    "copied_exists": true,
    "handoff_saved": true
  },
  {
    "case": "delayed",
    "status": 0,
    "elapsed_ms": 3109,
    "copied_exists": false,
    "handoff_saved": true
  }
]
```

This supports the 3000 ms subprocess timeout hypothesis; it does not prove the
full run's exact scheduling. No handoff source or test was changed. The follow-up
must capture the real subprocess outcome before choosing a repair.

Codex: an ignored Node preload delayed only the fixture's osascript script by
5500 ms before its body. The existing named test then failed in isolation with
no external load: 0/1, exit 1, titles=[], 0 !== 1, at tests/ops-codex.test.mjs:135
and :142, 5399.626 ms. The preload's relevant body was:

```js
if (process.argv[1]?.endsWith('/osascript')) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5500);
}
```

Command: `NODE_OPTIONS='--require=<unit evidence>/delay-title.cjs' node --test
--test-name-pattern='0.159.3 format: a Codex tab follows' tests/ops-codex.test.mjs`.
This reproduced the first-title condition after the existing readiness handshake;
its helper starts Node at :108, and tab_status invokes it synchronously at :237.
The previously completed readiness task is not an open owner for this defect.
No watcher source or fixture changed, and no time budget was widened.

## CI attempts

The draft PR's first publication contains the repair, task marks, discoveries and
this record. Main's backlog-only integration happened before that publication.
No subsequent publication or flaky retry is planned. Hosted green does not
replace the failed required local suite; no merge is authorised by this record.
