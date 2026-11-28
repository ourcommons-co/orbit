---
id: T-MV46V1SL0M3S
title: Investigate the intermittent pgrep internal error in the launcher guard fixture
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: [T-MVG44YQFNNVZ, T-MVG44YUNBBCO]
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-tooling-0-4, unit: 8 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The launcher guard fixture in tests/run.test.mjs reliably proves the stand-in guard has exited; a regression for the discovered cause fails before the fix and passes after it, and a pgrep internal error is never treated as proof that no guard exists."
    check:
      command: "node --test tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The full suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found in program 2026-10-11-3, run 2026-10-11-3-tooling-0-4, unit 8 (mint slot 7).
The second full suite on the briefs-kind-templates worktree failed only
`launcher: reports no guard as none, and a guard it stopped as stopped` at tests/run.test.mjs:220:
`spawnSync('pgrep', ['-f', 'cozempic guard <fixture-session>']).status` was 3, expected 1.
The preceding full suite passed this fixture (its sole failure was untracked diagnostic logs in the scanner).
Two isolated repeats of `node --test --test-name-pattern='launcher: reports no guard' tests/run.test.mjs`
passed. The platform's pgrep manual defines 3 as an internal error and 1 as no match.
The assertion does not preserve the probe's stderr, so the underlying cause remains unknown.

Investigate the actual process-inspection failure before changing the fixture or launcher. Preserve the proof
that the stand-in guard is gone; never accept an indeterminate probe as a successful kill. Add the smallest
regression for the confirmed cause and record the before/after command, failure and evidence. Check nearby
process probes for the same pattern. Unit 8 records the discovery without changing the guard or its tests.

Agent decision (2026-10-12, yolo): typed BF with kind bugfix, 3 points, owner agent. Why: this is remediation
of an existing launcher test failure; the cause is unestablished and must be investigated, not guessed.
Alternatives: RS for diagnosis alone; rejected because completion must preserve and restore the fixture's proof.

## Investigation (2026-10-20)

Root-cause hypothesis, before implementation: macOS pgrep's locale-sensitive regex
evaluation can fail on an unrelated process's non-UTF-8 arguments, even for an ASCII
session UUID. A native probe beside a child with an argument containing bytes ff fe
returned exit 3 and `pgrep: Regular expression evaluation error (illegal byte sequence)`
under both C.UTF-8 and en_US.UTF-8. The identical probe under LC_ALL=C returned exit 1.
This confirms a cause of the reported failure, rather than proving the historical
incident's cause: its stderr was discarded. The original named fixture passed, as
did 500 native probes and 2,000 more beside four bounded process-churn workers.

Agent decision (2026-10-20, yolo): use the C locale only for the launcher's ASCII guard matcher, its dry-agent readiness probe and the fixture's exit probe, preserving exit 1 as the only proof of absence and reporting probe diagnostics. Why: the native experiment isolates regex decoding of unrelated argv bytes; a per-probe locale keeps the session's own locale intact. Alternatives: accept exit 3 or retry it (rejected: an indeterminate probe proves no exit and retries do not remove the invalid bytes); replace guard discovery with PID tracking (rejected: real SessionStart guards are discovered by their session command line, and changing that lifecycle exceeds this defect).

The automated regression replays this observed pgrep error at the executable
boundary unless its caller supplies LC_ALL=C, then delegates to native pgrep. It
still launches and kills a real stand-in guard. Keeping the invalid-byte child
in the manual native reproduction avoids poisoning other concurrently tested
process probes across the whole host.

Native reproduction on macOS 26.3, before and after the repair:

```sh
python3 <<'PY'
import subprocess, os, shutil, uuid
pattern = str(uuid.uuid4())
child = subprocess.Popen([os.fsencode(shutil.which('node')), b'-e',
    b'process.stdout.write("ready\\n");setTimeout(()=>{},30000)', b'\xff\xfe'],
    stdout=subprocess.PIPE)
try:
    assert child.stdout.readline() == b'ready\n'
    for locale in ['C.UTF-8', 'en_US.UTF-8', 'C']:
        r = subprocess.run(['/usr/bin/pgrep', '-f', pattern],
            env={**os.environ, 'LC_ALL': locale}, capture_output=True)
        print(locale, r.returncode, r.stderr.decode())
    r = subprocess.run(['node', '--test',
        '--test-name-pattern=launcher: reports no guard', 'tests/run.test.mjs'],
        env={**os.environ, 'LC_ALL': 'C.UTF-8'})
    assert r.returncode == 0
finally:
    child.terminate()
    child.wait()
PY
```

The native probes returned 3, 3, 1 respectively, with the illegal-byte-sequence
diagnostic on both failures. After the repair the original fixture also passed
1/1 while that actual invalid-byte child was alive. Apple's pgrep source explains
the same exit path: [regex evaluation error](https://github.com/apple-oss-distributions/adv_cmds/blob/6bed8737a34dbb54782a18f47dccf933a9967a12/pkill/pkill.c#L546).

Automated before command:
`node --test --test-name-pattern='launcher: guard probes tolerate' tests/run.test.mjs`
against unchanged runtime files at parent 5e1f4ed. Exit 1: the new regression
reported guard=none and the reproduced pgrep diagnostic (1 test, 0 pass).
After the repair:
`node --test --test-name-pattern='launcher: (reports no guard|guard probes tolerate)|launcher fixture: an internal' tests/run.test.mjs`
exited 0, 3/3 passed. The internal-error case checks that even under LC_ALL=C an
exit-3 process-list failure still fails the fixture's exit proof and retains stderr.

Sibling search: T-MVG3L1RLO06J records remaining callers and the pre-existing
launcher error path that maps other inspection failures to guard=none. Those
general error semantics are deferred; this repair removes the confirmed regex
failure and keeps the fixture's proof strict. T-MVG3L1VVIZOK records the unrelated
load-history recording gap found while collecting this unit's evidence.

Touched-file validation: `node --test tests/run.test.mjs tests/program-dry-launch.test.mjs`
exited 0, 111/111 passed. Scan/review inventory passed 3/3, backlog lint passed,
JavaScript syntax checks and `shellcheck -S warning chain/launch-agent.sh` passed.
Read-only review found no new correctness defect; its evidence-recording note is
addressed above, and the existing general launcher error path is retained in
T-MVG3L1RLO06J. Lesson: none (the invariant belongs in the regression).

## Local suite blocker

The single full suite at 32647b5 ran through the installed program load slot with
`orbit load run --priority program -- env -u CHAIN_REPO_ROOT npm test`,
2026-10-20T03:06:42.781123Z–03:15:59.776779Z. Exit 1: 2504/2506 passed, including
all three launcher guard cases. Two unchanged, previously unowned fixtures failed:
handoff clipboard copy at tests/handoff.test.mjs:98 (ENOENT copied.txt), and the
Codex watcher first title at tests/ops-codex.test.mjs:135/:142 ([] / 0 !== 1).
They are preserved as T-MVG44YQFNNVZ and T-MVG44YUNBBCO with reverse AC2 claims.
Their new ownership does not retroactively make this run a covered known-flake red.

AC1 is complete; AC2 remains unmarked. No blind full-suite retry or unrelated
fixture change was made. The source repair is retained in a draft pull request;
it cannot merge on hosted CI as a substitute for this unowned local red. Both
pre/post load checks reported fit/normal memory but could not append history
because of the pre-existing lock; the readings and warning are preserved in the
unit's evidence and PR body. See
docs/plans/validation-delivery/fixture-reliability/T-MV46V1SL0M3S.md.

## Program boundary ruling (2026-10-20)

PR #455's final head a2d3bcd passed every CI job (ci-ok, the three Ubuntu shards and test-macos, run 39364041295),
but the local full suite's red was unowned when it ran, so standing decision 1 does not cover it. The boundary
closed PR #455 unmerged, kept branch feat/p7-fixtures-unit-2 (the source repair and regression), skipped unit 2
and landed this task's route, evidence and the four found tasks on main. The two `blocks` claims on AC2 cannot be
confirmed by `verify-intake` while its check is `npm test` (chain/program-intake.mjs gives it 120 s); see the found
task minted for that gap. To finish: reopen #455 (or cherry-pick its branch), then run a local full suite on its head.
Once T-MVG44YQFNNVZ and T-MVG44YUNBBCO are open tasks on main, a red that fails only on those tests (same assertion,
files unchanged) is a covered known-flake red under standing decision 1.

Agent decision (2026-10-20, yolo): skip unit 2 and keep the lane moving, rather than accept it on CI evidence or hold the lane. Why: the program applies standing decision 1 as written and never extends it, and the unit agent was right that owners minted after the red are a retroactive waiver; an executed, unaccepted unit blocks every later unit, and units 3–9 do not depend on it. Alternatives: accept unit 2 under standing decision 1 on its green CI (rejected: it extends the operator's exception to owners that did not exist at run time); leave PR #455 open and hold the lane for the operator (rejected: seven independent units would stall on one routed task, and closing the PR is undone by reopening it).

## Landing (2026-10-20, managing session)

The repair and regression from branch feat/p7-fixtures-unit-2 land on main in the managing session's pull request
(merged with main at 181866b; conflicts resolved to main's task records). A local full suite on that tree
(`orbit load run --priority side -- env -u NO_COLOR npm test`, 2026-10-20T07:49:39Z to 07:59:15Z) exited 1 with one
failure, unowned at run time and unrelated to this change: `PTY teardown: ops-ui reports its deadline and reaps a
writing session killed mid-exec` (tests/ops-ui.test.mjs:762, `kill EPERM` on a reused PID), now BF-MVGE7RU9ONX8.
All three launcher guard cases passed. AC2 stays unmarked and the task open: no blind retry, no hosted substitution.
It closes on the next green local full suite, or on this pull request's `ci-ok` once EN-MV9GSKJYWB8L makes the pull
request's CI the suite-green evidence.

## Closure (2026-10-20, managing session)

EN-MV9GSKJYWB8L landed (#470), so a pull request's required `ci-ok` run is the suite-green evidence. #468's final
head 670883b passed it: ordinary pull-request run 39390406817, attempt 1, `ci-ok` success with the three Ubuntu
shards and test-macos green; merged as 16aa033. AC2 is marked on that evidence and the route is cleared.

Agent decision (2026-10-20, yolo): close on #468's green `ci-ok` rather than run a local full suite. Why: the landing note above names that run as the closing evidence once EN lands, and EN's loop runs no local full suite. Alternatives: a side-priority local full suite (rejected: the operator asked for no extra full suites, and it would fail on the owned flakes BF-MVGE7RU9ONX8, T-MVG44YQFNNVZ and T-MVG44YUNBBCO, not this change); leave it open until a fixture program (rejected: nothing remains to do on it).
