---
id: T-MVG44YQFNNVZ
title: Investigate the clipboard-copy fixture losing copied.txt under full-suite load
type: BF
status: BLOCKED
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [T-MVNF9LUWJEBU]
blocks: [{task: T-MV46V1SL0M3S, ac: AC2, evidence: "tests/handoff.test.mjs:98"}]
blocked_reason: "waiting for a CI or full-suite run in which the clipboard fixture loses copied.txt with the subprocess trace PR #970 added; re-dispatch with that run id"
created: 2026-10-20
origin: { by: agent, program: 2026-10-20-1, run: 2026-10-20-1-fixtures-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "Investigate and remove the full-suite clipboard fixture failure at tests/handoff.test.mjs:98 (ENOENT copied.txt after the save returns). A controlled regression for the confirmed cause fails before the fix and passes after it. Preserve proof of a real clipboard copy, missing/failing-tool fallbacks and saved-handoff contents; do not merely increase the production clipboard timeout or drop the copy assertion."
    check:
      command: "grep -qF 'clipboard copy under load:' tests/handoff.test.mjs && node --test tests/handoff.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes at normal concurrency."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: fixture, ref: tests/helpers/handoff-clipboard-trace.mjs }
    - { kind: path, ref: plugin/scripts/handoff-save.mjs }
    - { kind: path, ref: tests/handoff.test.mjs }
  outputs:
    - { kind: path, ref: tests/handoff.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/handoff.test.mjs, tests/helpers/handoff-clipboard-trace.mjs, plugin/scripts/handoff-save.mjs, changelog.d/t-mvg44yqfnnvz.md]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1580)

Still BLOCKED, and the wait is still real; the `blocked_reason` above is unchanged. The last thirty `test` runs
all passed, and none of the forty most recent failed runs (2026-11-18 to 2026-11-27) has a line naming
`copied.txt`. Failures from 2026-10-30 to 2026-11-18 were not searched. The task that this one unblocks,
T-MV46V1SL0M3S, is DONE, and so is its dependency; both stay as history.

The line references are stale: the assertion is now at about line 112 of tests/handoff.test.mjs (a later task
moved it and made the save print what each clipboard tool did), and the timeout is at about line 26 of
plugin/scripts/handoff-save.mjs.

The check used to pass with nothing done (the file passes today). It now requires a test named
'clipboard copy under load: <the confirmed cause>', whose stimulus comes from the traced run when one exists. It
fails today. The task needs `gh` to read that run's log. The changelog fragment is needed only if
plugin/scripts/handoff-save.mjs changes.

Found in program mint slot 4 during unit 2's single full suite at 32647b5:
2026-10-20 03:06:42.781123–03:15:59.776779 UTC, exit 1, 2504/2506 passed.
`a clipboard tool on PATH gets a copy, and a failing one never fails the save`
failed at tests/handoff.test.mjs:98 with ENOENT opening its scratch copied.txt;
its reported duration was 3084.629 ms. The file is unchanged by that unit.
This test was unowned when it failed; minting this task does not retroactively
waive that red under the program's known-flake exception.

Root-cause hypothesis to investigate: the fixture assumes its shell pbcopy helper
copies before handoff-save's 3000 ms subprocess timeout (plugin/scripts/handoff-save.mjs:29).
A standalone scratch control using the real save and an immediate shell/cat
helper saved and copied successfully in 2397 ms. Delaying that helper four seconds
left copied.txt absent while the handoff still saved and the command returned 0
after 3109 ms, reproducing the assertion's condition. This confirms a possible
timeout mechanism, not the full run's exact process ordering; capture the real
probe result before selecting a repair. No handoff source or fixture was changed.

Tests that prove it: reproduce the recorded failure with controlled helper
startup/execution, retain a real successful copy and failing/missing clipboard
cases, and verify that saved handoff data is never lost on copy failure. Keep
the production time budget and normal suite concurrency. Search sibling helper
launch assumptions without widening this task. The finding unit's evidence is
in docs/plans/validation-delivery/fixture-reliability/T-MV46V1SL0M3S.md.

Agent decision (2026-10-20, yolo): mint this independently with a claim on T-MV46V1SL0M3S AC2. Why: its failing assertion makes that unit's required local suite red, while changing this fixture is outside the assigned launcher work. Alternatives: call the newly minted owner a retroactive waiver (rejected: the failure was unowned at run time); silently rerun the full suite (rejected: the standing decision does not permit a blind retry).


## Unit 2 investigation (2026-10-23)

Run `2026-10-23-1-affected-fixtures-1-1`, unit 2, parent `4fe5b85`.
The recorded incident did **not** reproduce in this bounded investigation. Per
unit 2's explicit plan acceptance, land sharper assertions and this evidence,
route `ops`, and leave the task open. Neither AC1 nor AC2 is locally marked.

Hypothesis retained: scheduling/startup of the shell/cat helper can exhaust the
real clipboard subprocess's 3000 ms budget. Confirmation would require the
original missing-copy assertion under concurrent load plus the actual clipboard
subprocess result; successful load probes do not confirm it. A forced delay
establishes only a possible mechanism. No production code, timeout, helper body,
copy-content assertion or normal suite concurrency is changed.

### Concurrent reproduction before the assertion change

Host: macOS Darwin 25.3.0, Node v26.3.0, availableParallelism() = 8. Each round
launched seven independent `node --test tests/handoff.test.mjs` processes and
waited for all seven before the next round. This matches the suite's seven file
workers here; it repeats this file rather than running a local full suite. Each
file retained all 11 tests, including successful, failing and absent clipboard
helpers. `orbit load check` returned fit before each fan-out; ORBIT_MAIN was
unset in every worker per the inherited environment issue.

| Probe | UTC interval | Rounds × workers | File failures | File duration range |
| --- | --- | --- | --- | --- |
| Unchanged file, no preload | 14:05:38.073–14:06:42.390 | 10 × 7 = 70 | 0 | 5211–6647 ms |
| Unchanged file, clipboard trace plus suite audit preload | 14:06:56.668–14:08:01.738 | 10 × 7 = 70 | 0 | 5286–6704 ms |
| Unchanged file, final bounded traced probe | 14:08:44.764–14:10:54.218 | 20 × 7 = 140 | 0 | 5217–6798 ms |

Total: 280 complete file runs, 3080 passing tests, no natural missing copy.
The 210 traced successful pbcopy subprocesses returned status 0, no signal/error,
and took 342–2532 ms. The deliberately failing helpers returned status 1 in all
210 cases. The other 1890 pbcopy probes returned ENOENT where these tests install
no helper. No traced pbcopy returned ETIMEDOUT. Instrumentation forwards calls
and preserves their input, arguments, stdio and 3000 ms timeout; it adds startup
and logging overhead, so these measurements are not interchangeable with the
historical run. Repeated copies of one file also do not recreate the full suite's
mix of subprocess and I/O work. Neither limitation is a waiver of the original red.

Ignored probe artifacts were `.orbit/unit-2-evidence/{baseline,traced,traced-final}-summary.json`
and `clipboard-trace.jsonl`. The trace SHA-256 was
`09ac9479f5a7f05de7852ae9c5e015ef6978a7038419ffbf8990666e809af160`.
The portable observations and reproduction scripts are preserved below; raw
machine-specific paths and logs are not committed.

### Controlled timeout and sharper diagnostic

With only the test-created pbcopy shell delayed four seconds before its original
body, the old assertion failed at line 98 with ENOENT, test duration 3104.678 ms.
The real clipboard probe returned error ETIMEDOUT, status null, signal SIGTERM,
elapsed 3008 ms, timeout still 3000 ms. wl-copy/xclip then returned ENOENT;
the save command returned status 0, no signal, empty stderr, no copied.txt.
This reproduces the condition, not the historical load failure's proven cause.

After sharpening the assertion, the identical forced delay still fails (as it
must), now with `clipboard helper did not create copied.txt` and the save's
status/signal/error/stdout/stderr. It first passed the exact saved-handoff-content
assertion, proving the saved data survives this timeout. The second real probe
returned ETIMEDOUT/SIGTERM in 3005 ms and save returned 0 in 3090 ms. The normal
file then passed all 11 tests, including the actual copy-content assertion and
missing/failing-tool fallbacks. This is diagnostic verification, not a red/green
repair of AC1.

Sibling search: the other fake-helper startup assumptions named in this lane
are already scoped to the Codex rollout and persistent-viewer units. No new
independent clipboard caller/helper was found in the nearby scripts/tests.

Agent decision (2026-10-23, yolo): follow the plan's diagnostic-and-route fallback after bounded concurrent reproduction attempts do not reproduce the recorded incident. Why: a forced delay proves only a possible timeout mechanism. Alternatives: claim the controlled timeout establishes the original cause (rejected: it does not capture the original process ordering); change the helper or increase the production time budget speculatively (rejected: no confirmed cause supports a repair and the task forbids increasing that budget).

### Reproduction scripts

Recreate these ignored files under `.orbit/unit-2-evidence/`. The load harness
below is the final version: its traced runs include the suite audit preload;
the first 70-run baseline preceded addition of that preload. It writes per-file
logs and a summary. Run from the repository root:

```sh
node .orbit/unit-2-evidence/load-probe.mjs 10 baseline
node .orbit/unit-2-evidence/load-probe.mjs 10 traced
node .orbit/unit-2-evidence/load-probe.mjs 20 traced-final
```

`load-probe.mjs`:

```js
import { spawn } from 'node:child_process';
import { availableParallelism, platform, release } from 'node:os';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const label = process.argv[3] || 'baseline';
const traced = label.startsWith('traced');
const rounds = Number(process.argv[2] || 10);
const concurrency = Math.max(1, availableParallelism() - 1);
const evidence = resolve('.orbit/unit-2-evidence');
const started = new Date().toISOString();
const results = [];
console.log(JSON.stringify({ started, rounds, concurrency, node: process.version, platform: platform(), release: release() }));
for (let round = 1; round <= rounds; round++) {
  const rows = await Promise.all(Array.from({ length: concurrency }, (_, i) => new Promise((done, reject) => {
    const at = performance.now();
    const env = { ...process.env };
    delete env.ORBIT_MAIN;
    if (traced) env.CLIPBOARD_TRACE = `${evidence}/clipboard-trace.jsonl`;
    const args = [...(traced ? ['--require', `${evidence}/clipboard-trace.cjs`] : []), '--import', './tests/helpers/backlog-read-audit.mjs', '--test', 'tests/handoff.test.mjs'];
    const child = spawn(process.execPath, args, { env });
    let stdout = '', stderr = '';
    child.stdout.on('data', d => stdout += d);
    child.stderr.on('data', d => stderr += d);
    child.on('error', reject);
    child.on('close', (status, signal) => {
      const row = { round, worker: i + 1, status, signal, elapsed_ms: Math.round(performance.now() - at) };
      writeFileSync(`${evidence}/${label}-${round}-${i + 1}.log`, stdout + stderr);
      if (status !== 0) row.failure = stdout + stderr;
      done(row);
    });
  })));
  results.push(...rows);
  console.log(JSON.stringify({ round, runs: rows.length, failed: rows.filter(r => r.status !== 0), max_ms: Math.max(...rows.map(r => r.elapsed_ms)) }));
}
const summary = { started, ended: new Date().toISOString(), rounds, concurrency, runs: results.length, failures: results.filter(r => r.status !== 0), results };
writeFileSync(`${evidence}/${label}-summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ runs: results.length, failed: summary.failures.length, ended: summary.ended }));
```

`clipboard-trace.cjs` (captures the real subprocess result without replacing it):

```js
const children = require('node:child_process');
const { appendFileSync, existsSync } = require('node:fs');
const { syncBuiltinESMExports } = require('node:module');
const { join } = require('node:path');
const original = children.spawnSync;
const trace = process.env.CLIPBOARD_TRACE;
children.spawnSync = function(command, args, options) {
  const isSave = Array.isArray(args) && args[0]?.endsWith('/plugin/scripts/handoff-save.mjs');
  const isClipboard = ['pbcopy', 'wl-copy', 'xclip'].includes(command);
  if (isSave) options = { ...options, env: { ...options.env, CLIPBOARD_TRACE: trace, NODE_OPTIONS: `--require=${JSON.stringify(__filename)}` } };
  const start = performance.now();
  const result = original.call(this, command, args, options);
  if (trace && (isSave || isClipboard)) {
    appendFileSync(trace, JSON.stringify({ at: new Date().toISOString(), pid: process.pid, type: isSave ? 'save' : 'clipboard', command: isSave ? 'handoff-save' : command, elapsed_ms: Math.round(performance.now() - start), timeout: options?.timeout ?? null, status: result.status, signal: result.signal, error: result.error && { code: result.error.code, message: result.error.message }, ...(isSave ? { stdout: result.stdout, stderr: result.stderr, copied_exists: existsSync(join(options.env.HOME, 'copied.txt')) } : {}) }) + '\n');
  }
  return result;
};
syncBuiltinESMExports();
```

`delay-fixture.cjs` (controlled mechanism only; never part of natural-load probes):

```js
const fs = require('node:fs');
const { syncBuiltinESMExports } = require('node:module');
const write = fs.writeFileSync;
fs.writeFileSync = function(path, data, ...rest) {
  if (String(path).endsWith('/bin/pbcopy') && typeof data === 'string' && data.startsWith('#!/bin/sh\n')) {
    data = data.replace('#!/bin/sh\n', '#!/bin/sh\n/bin/sleep 4\n');
  }
  return write.call(this, path, data, ...rest);
};
syncBuiltinESMExports();
```

Run the control, expecting exit 1 both before and after the diagnostic change:

```sh
CLIPBOARD_TRACE="$PWD/.orbit/unit-2-evidence/delayed.jsonl" node \
  --require ./.orbit/unit-2-evidence/delay-fixture.cjs \
  --require ./.orbit/unit-2-evidence/clipboard-trace.cjs \
  --test --test-name-pattern='a clipboard tool on PATH' tests/handoff.test.mjs
```

Ops follow-up: capture a naturally failing run's actual clipboard subprocess
outcome and process ordering, retaining the sharper assertion's save result.
Use that evidence to select and prove a repair before closing AC1. Final-head
suite evidence for this diagnostic PR belongs in its PR body, not a local mark.

Operator decision (2026-10-29, at plan review): keep AC1 and AC2 unmarked and wait for R4 (T-MVNF9LUWJEBU, the
no-wall-clock guard, which converts this fixture) before choosing a repair: the task is BLOCKED on it and returns
to an agent when it lands. A natural recurrence under the sharper assertion before then is the evidence AC1
needs; its captured save result goes here. Why: 280 runs did not reproduce the loss, closing as covered would
discard the root-cause requirement, and R4's conversion changes the very fixture a repair would touch.
Alternatives: WONTFIX now (rejected: knowingly drops an unexplained red); dispatch now (rejected: no new evidence
since 2026-10-23).

Unblocked (2026-10-30, at Juncture 3): its only dependency, T-MVNF9LUWJEBU (R4, the no-wall-clock guard), landed in
#927; REFRESH's summary listed this row as unblockable. Re-examine the fixture under R4's conversion before choosing
a repair, as the 2026-10-29 decision says; AC1 and AC2 stay unmarked.


## Post-R4 investigation (2026-10-30)

Parent: `fd143fb2`. R4 (#927, `0d042f01`) did **not** convert this fixture: its diff has no
`tests/handoff.test.mjs`, whose last change remains the diagnostic in `4750e3b2`. The guard checks literal
coordination pauses and elapsed-time ceilings under `tests/`; this fixture has neither. Its implicit deadline
is the real clipboard call at `plugin/scripts/handoff-save.mjs:26`. Thus landing R4 did not establish a repair.

Hypothesis before any change: helper startup/execution can exhaust that 3000 ms budget before creating
`copied.txt`, while the already-written handoff remains intact. A natural missing-copy failure with the actual
`spawnSync` result `ETIMEDOUT` would confirm the timeout mechanism for that recurrence; a different result
would refute it. Controlled delay alone still does not identify the historical incident's cause.

On this parent, the documented four-second delay control failed at `tests/handoff.test.mjs:102` with
`clipboard helper did not create copied.txt`, after its exact saved-content assertion passed. The real probe
returned `ETIMEDOUT`, status null, signal `SIGTERM`, elapsed 3011 ms, timeout 3000; later tools returned
`ENOENT`. Save returned 0, no signal, empty stderr in 3243 ms. Command: the existing delayed reproduction
above, with `CLIPBOARD_TRACE` ending in `delayed-post-r4.jsonl`. This reconfirms the possible mechanism only.

### Bounded recheck and diagnostic coverage

macOS Darwin 25.6.0, Node v26.10.0, availableParallelism() = 8. The unchanged file ran with the documented
trace and backlog-audit preloads, seven independent file workers per round. `orbit load check` said fit before
both fan-outs (with a CPU-idle warning). The 3-round probe ran 05:17:16.489–05:17:46.017 UTC: 21 files,
5641–10065 ms. The final 10-round probe ran 05:18:26.546–05:20:10.416 UTC: 70 files, 6144–12621 ms.
All 91 files / 1001 tests passed. All 91 successful pbcopy calls returned 0 (351–2688 ms); all 91 deliberately
failing calls returned 1 (558–2726 ms); 819 missing pbcopy calls returned ENOENT. No natural ETIMEDOUT or
missing copy occurred. A separate handoff/guard run overlapped the first fan-out; the delayed control above
overlapped the start of the final one. These are bounded targeted probes, not the full suite's workload or proof
of the historical process ordering. The raw trace SHA-256 is
`4a3d9044b5085684671f174912163b64deef0275a1fb73f857cb0a18efc3e9c2`; ignored artifacts are under
`.orbit/unit-2-evidence/` (`traced-post-r4{,-final}-summary.json` and `clipboard-trace.jsonl`).

The missing information is now captured by the regular fixture, so a future CI failure does not need an
external preload. `tests/helpers/handoff-clipboard-trace.mjs` forwards real spawnSync calls, arguments, input,
stdio and timeout unchanged, then records command/args, pid, monotonic start/elapsed time, timeout, status,
signal and error code. `save()` attaches these per-save results to the existing missing-copy diagnostic.
The trace adds logging overhead; it does not establish the original failure's cause. No production file,
clipboard budget, successful helper body, copy-content assertion or suite concurrency changes.

The new named case `a clipboard timeout preserves the handoff and records the real probe outcome` uses
`exec /bin/sleep 60`: the real deadline ends that process without leaving a descendant. With just that case
added to the parent fixture, `node --test --test-name-pattern='a clipboard timeout preserves'
tests/handoff.test.mjs` exited 1: saved contents were exact, but probe evidence was undefined. After the
trace change the case passes, reporting ETIMEDOUT/SIGTERM and the later ENOENT fallbacks. This red/green
proves diagnostic coverage, **not** AC1's unresolved historical-cause repair. Existing real copy and
missing/failing-tool cases remain; the failing helper may itself time out under load and still must preserve
the save, so the test does not introduce a requirement that it exits 1 before the deadline.

The original successful-copy assertion still rejects a delayed helper. Run the existing `delay-fixture.cjs`
with `node --require ./.orbit/unit-2-evidence/delay-fixture.cjs --test
--test-name-pattern='a clipboard tool on PATH' tests/handoff.test.mjs`: exit 1, test duration 3089.945 ms;
the assertion now includes pbcopy ETIMEDOUT/SIGTERM in 3005.692 ms, timeout 3000, followed by missing
wl-copy and xclip. Saved-content verification passes before that assertion. No separate clipboard-trace
preload is needed for this command on the new fixture.

Sibling search: `rg -n 'pbcopy|wl-copy|xclip|fakeClipboard' plugin tests ops` found only this caller/fixture.
The broader startup-deadline analogues are already tracked: BF-MVLHWQVF83I6 (CLI version),
T-MVG44YUNBBCO (Codex helper), and T-MVG580GJALGW (persistent viewer). No new independent sibling was minted.

Agent decision (2026-10-30, yolo): retain diagnostic-only changes and leave AC1 and AC2 unmarked. Why: R4 did not convert this fixture and 91 more natural probes supplied no missing-copy failure; a timeout mechanism alone still cannot satisfy the retained root-cause requirement. Alternatives: mark AC1 repaired by R4 (rejected: its diff never touched this fixture); replace the helper or freeze its deadline now (rejected: that selects a repair without the required evidence).

Routing reason (premise): the 2026-10-29 review assumed R4 would convert this fixture; it did not. Preserve
the operator's root-cause requirement and leave the task open for review of that premise or a natural failure
with the now-integrated probe evidence. The diagnostic pull request is not a proposed task closure. AC1's
check can pass without satisfying its historical root-cause requirement. AC2 evidence belongs to the final
pull-request head's ci-ok run in its body; no local full suite was run.

Agent decision (2026-10-30, yolo): hold this task BLOCKED, owner agent, until a run fails with PR #970's clipboard subprocess trace, instead of routing it. Why: 91 traced runs did not reproduce the loss, and the root-cause requirement can only be met from a traced failure; nothing in it needs an operator choice. Alternatives: route to the operator to review the premise (rejected: the premise holds, it just lacks a reproduction); close it WONTFIX as not reproducible (rejected: the historical failure is real and the trace now makes the next one diagnosable).
