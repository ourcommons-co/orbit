---
id: BF-MVT5MPZBNU6J
title: Read worktree-owner's ancestor ps under LC_ALL=C
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`claudePid` and `operatorSession` (plugin/lib/worktree-owner.mjs) run `ps -o ppid=,comm= -p <pid>` under `LC_ALL=C`, as ops/agent_holds.mjs:137 runs its ps. A named test 'worktree-owner reads ps under LC_ALL=C' in tests/worktree-owner.test.mjs puts a fake `ps` on PATH that answers the ancestor chain only when `LC_ALL` is `C` and otherwise exits 1 with macOS's `illegal byte sequence` message (the shape of tests/helpers/pgrep-fixture.mjs), runs both functions in a child node process with `LC_ALL=C.UTF-8`, and asserts `claudePid` steps past the fake shell and `operatorSession` returns the record. It fails on the parent commit."
    check:
      command: "grep -q 'worktree-owner reads ps under LC_ALL=C' tests/worktree-owner.test.mjs && node --test tests/worktree-owner.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a186dd-449d-7540-9bea-a1f54a779715, usage: { input: 63601, cache_read: 1063808, output: 10879 } }
---

`plugin/lib/worktree-owner.mjs` spawns a raw `ps -o ppid=,comm= -p <pid>` in `claudePid` (line 65, every claim and
guard hook) and in `operatorSession` (the ancestor walk behind `! orbit wt claim` and Ops-dispatch actuals), with the
caller's locale. Orbit's other process readers pin the C locale (ops/agent_holds.mjs:137, tests/helpers/probe.mjs's
pgrep after 3ef79168), and BF-MVRU3BTRVF7N extends that rule to the tests' raw ps probes while leaving production
`ps` calls out of its scope. Here the production side is still open: when ps refuses or rewrites a row under the
operator's locale, `claudePid` falls back to the hook's parent and `operatorSession` returns null, so a lock names
a pid that dies with the hook, or a close records no actuals, with nothing reported.

Found while fixing BF-MVT21WI2VYV1 (background sessions' retitled `claude bg-spare` process), which names this as a
sibling out of its scope. Reproduce first: run `ps -o ppid=,comm= -p <pid>` for a process whose name holds a
non-ASCII byte under `LC_ALL=en_US.UTF-8` and under `LC_ALL=C` and record whether the reading differs. If no locale
changes the reading on macOS or Linux, record that evidence here and close the task as not a bug rather than
adding the env. The same applies to plugin/hooks/worktree-isolation-guard.sh's two `ps` calls (lines 40-41):
include them only if the reproduction shows the shell side differs too.

## Tests that prove it

- tests/worktree-owner.test.mjs: 'worktree-owner reads ps under LC_ALL=C', a fake `ps` on PATH (the chain shape of
  tests/helpers/claude-bg-ps.mjs, gated on `LC_ALL` like tests/helpers/pgrep-fixture.mjs), a temporary
  OPS_CLAUDE_SESSIONS folder with one `<pid>.json`, both functions run in a child node process started with
  `LC_ALL=C.UTF-8`; run on the parent once: `operatorSession` returns null there.
- The failure mode: the fake `ps` exiting 1 under every locale still leaves `claudePid` returning the given pid and
  `operatorSession` returning null (never a guessed identity).

## Reproduction and root-cause hypothesis (2026-10-29)

Parent: `4791f63821987e63983452d5b7216f0d47d1fb9f`. Native reproduction on macOS 26.6.2 arm64
(Darwin 25.6.0), before production edits:

```sh
python3 - <<'PY'
import json, os, pathlib, shutil, subprocess
lib = pathlib.Path('plugin/lib/worktree-owner.mjs').resolve().as_uri()
for name in [b'sleep-ascii', 'sleep-é'.encode(), b'sleep-\xff', '/tmp/\u2028/zsh'.encode()]:
    child = subprocess.Popen([name, b'30'], executable=b'/bin/sleep')
    try:
        print('argv0:', repr(name), 'pid:', child.pid, 'parent:', os.getpid())
        for locale in ['en_US.UTF-8', 'C']:
            env = {**os.environ, 'LC_ALL': locale}
            for fields in ['ppid=,comm=', 'comm=', 'ppid=']:
                r = subprocess.run(['/bin/ps', '-o', fields, '-p', str(child.pid)], env=env, capture_output=True)
                print(locale, fields, r.returncode, repr(r.stdout), repr(r.stderr))
            js = f'import {{ claudePid }} from {json.dumps(lib)}; console.log(claudePid({child.pid}));'
            r = subprocess.run([shutil.which('node'), '--input-type=module', '-e', js], env=env, capture_output=True)
            print(locale, 'claudePid:', r.stdout.decode().strip())
        assert child.poll() is None
    finally:
        child.terminate()
        child.wait()
PY
```

Observed: every native query exited 0 with empty stderr. ASCII names and `ppid=` were identical.
Both `ppid=,comm=` and `comm=` preserved bytes `c3 a9` under UTF-8 but rendered `M-CM-)` under C;
raw `ff` became `M^?` under C. No native `illegal byte sequence` error was observed: that error is
an injected executable-boundary failure in the requested regression, not claimed as native evidence.
The U+2028 name preserved `e2 80 a8` under UTF-8 and rendered `M-bM^@M-(` under C. With that name,
the parent code's `claudePid` returned the shell pid 61191 under UTF-8 instead of its parent 61185;
under C it correctly returned 61185. The live process's argv[0] is set explicitly; no executable
with an invalid filesystem name is required. An earlier copied-executable attempt produced defunct
children and the filesystem rejected a raw-ff filename, so those observations were discarded.

Before the fix, `node --test --test-name-pattern='worktree-owner.*ps' tests/worktree-owner.test.mjs`
exited 1: the named locale regression returned `{ pid: 64035, session: null }` instead of
`{ pid: 90002, session: { session: 'locale-session', pid: 90002 } }`; the failed-query case passed.

Hypothesis, stated before the fix: the inherited locale at `plugin/lib/worktree-owner.mjs:65,133`
changes the bytes fed to the ancestor-row parser. Its `(.+?)` cannot match the native U+2028 line
separator, so `claudePid` retains the short-lived hook parent and `operatorSession` stops without
identity. Pinning just these child processes to C should normalize the row, make the locale-gated
regression pass, and preserve the failed-query fallback. A passing parent regression or unchanged
native reading would refute the premise. Both were checked before editing production code.

Agent decision (2026-10-29, yolo): include the shell guard's `comm=` query and leave its numeric `ppid=` query unchanged. Why: the native reproduction changed only name-bearing rows. Alternatives: pin both shell queries (rejected: no locale-dependent numeric reading was observed); omit the shell guard (rejected: its name query demonstrably changes under the same input).

The final pre-fix regression run, `node --test --test-name-pattern='worktree-owner' tests/worktree-owner.test.mjs`,
failed both the locale-gated case and the native U+2028 replay (2 failures, 1 passing error case).
`bash tests/hooks/worktree-isolation-guard.test.sh` failed its locale case (16 passed, 1 failed);
the failed-query case still warned about the live owner.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries (CLI session `ccf399f3-cd1e-4bfb-a523-308765b3655c`, all with `--hybrid --rerank`):

- Project: "what broke when process ancestor ps queries inherited the caller locale in worktree-owner and worktree-isolation-guard"
- testing-and-verification: "Prefer executable-boundary fixtures that reproduce locale-dependent subprocess output and failed queries over happy-path-only tests"
- code-design-and-refactoring: "Prefer pinning LC_ALL=C at process-reading subprocess boundaries over changing parsers or the caller environment"
- reliability-and-operations: "Prefer deterministic C-locale process probes and conservative identity fallback when ancestor queries fail"
- PH10A506ADA9AC563F14E6-S1-SAME_SESSION_RELOCK_AND_LIVE_PID_REFUSAL: applied: retained the existing reclaim/refusal characterization tests and added a shell failed-query check that still warns about a live other owner.
- AAC-S006-TEST_SETUP_TEARDOWN_STRUCTURE: applied: shared `localePsProbe` creates fresh temporary PATH and session records per test, with cleanup; retains this file's existing test style.
- SEAG-08-OPTIMIZE_FOR_READER: applied: explicit per-spawn environment overrides and a comment explaining the native line-separator failure.
- none found (reliability-and-operations): no returned `applies_when` fit this local process reader; no rephrased query.

## Resolution and verification

Both JavaScript name queries now use `env: { ...process.env, LC_ALL: "C" }`; the shell guard uses
`LC_ALL=C ps` only for its name query. This normalizes the native row before parsing without changing
the caller's environment, public function signatures, ownership rules or failed-query fallback.
AC1's exact check passed (13 tests). The shell executable spec passed all 17 cases, and
`shellcheck -S warning plugin/hooks/worktree-isolation-guard.sh tests/hooks/worktree-isolation-guard.test.sh`
passed. Full suite evidence remains conditional on the final PR head's `ci-ok`, as required by AGENTS.md;
AC2's `npm test` command remains unchanged and its local mark is unset.

## Found work

BF-MVTBA7Z52YA5 — Verify locale handling in remaining production process-name readers:
`ops/tab_status.mjs` (daemon and watched-agent queries), `ops/dispatch_headless.mjs:commandOf` and
`ops/agents.zsh:_wt_whois` also inherit locale. This follow-up requires reproduction before changes,
including checking whether escaped non-ASCII paths still compare correctly. Numeric-only readers in
`ops/chain_watch.mjs`, the shell guard and `ops/agent_holds.mjs` showed no matching name-rendering issue.
Tests' raw-ps work is already tracked by BF-MVRU3BTRVF7N.

Lesson: none. The violated invariant is covered by the retained regression tests.
