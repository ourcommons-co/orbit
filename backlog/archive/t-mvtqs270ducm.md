---
id: T-MVTQS270DUCM
title: Give the Python test helpers an LC_ALL=C tri-state ps reading and extend R5's rule to Python ps probes in tests
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/helpers/acceptance-processes.py and tests/helpers/open_view_processes.py read ps through one shared Python reading that runs under LC_ALL=C and answers alive (with its rows), dead or unknown, never dead for a failed spawn, a nonzero exit with stderr or output that is not rows; a test drives each case with a fake ps on PATH (the suite has no Python runner: a node test runs the Python cases), and the inline `subprocess.run(['/bin/ps', ...]).stdout.strip() in ('', 'Z')` in tests/open-view-processes.test.mjs reads through it."
    check:
      command: "grep -q LC_ALL tests/helpers/acceptance-processes.py && grep -q LC_ALL tests/helpers/open_view_processes.py && node --test tests/open-view-processes.test.mjs tests/acceptance-evidence.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: regression-test
    text: "tests/static-safety.test.mjs's R5 rule refuses a raw ps call in Python under tests/ (a `subprocess.run`, `check_output` or `Popen` whose argv starts with ps or /bin/ps, in a .py file or a Python string inside a test) as it refuses raw pgrep and ps in JavaScript, with a fake ps a test writes and a `CalledProcessError(7, ['/bin/ps'])` a test raises as allowed; run once against the parent commit, it finds today's Python ps calls."
    check:
      command: "grep -q \"check_output(\\['/bin/ps'\" tests/static-safety.test.mjs && node --test tests/static-safety.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18aca-8c83-72a2-aa5c-1a34f7db124d, usage: { input: 83696, cache_read: 1126912, output: 14524 } }
---

Found during BF-MVRU3BTRVF7N (2026-10-30), which gave tests/helpers/probe.mjs `readPs` and `exited` and made
tests/static-safety.test.mjs refuse a raw `ps` call in a JavaScript test. R5 of docs/research/test-reliability.md
holds for the Python side of the suite too, and nothing guards it there:

- tests/helpers/acceptance-processes.py `census` (line 12) and its identity probe (line 76) check the return code
  but run `/bin/ps` without `LC_ALL=C`, so a process name's own bytes, not their meta notation, reach
  `split()` (BF-MVTBA7Z52YA5 is the ps-locale incident on the JavaScript side).
- tests/helpers/open_view_processes.py `snapshot` (line 24) raises on a nonzero exit, also without `LC_ALL=C`.
- tests/open-view-processes.test.mjs line 220, Python inside a template string, reads
  `subprocess.run(['/bin/ps', '-o', 'stat=', '-p', ...]).stdout.strip() in ('', 'Z')` as "the writer ended": a
  failed spawn or a nonzero exit prints nothing and passes as dead.
- tests/program-pty-teardown.test.mjs line 20 and tests/open-view-teardown.test.mjs line 21 use `check_output`
  (fails loudly) without the byte locale.

The JavaScript rule (`rawPsLine`) matches only spawn-family calls, so none of these are seen. Add one Python reading
(a small module beside the two helpers, imported by both, same tri-state contract as `readPs`), convert the probes,
and extend the R5 rule to Python ps calls in tests/, with the same allowances as for JavaScript (a fake ps a test
writes, a mock, a claim about production source, a `probe-allow` comment with a reason). Production code's own ps
calls stay out of scope.

## Tests that prove it

- Cases for the Python reading: alive, dead, and unknown on a failed spawn, a nonzero exit with stderr and output
  that is not rows, each with a fake ps on PATH, run from a node test beside the helpers' existing tests (the suite
  has no Python runner; tests/open-view-processes.test.mjs already runs Python cases through python3).
- An `R5: ...` case in tests/static-safety.test.mjs with refused and allowed Python samples, run once against the
  parent commit to show it finds today's raw calls.

## Reproduction and root-cause hypothesis

Parent: `1c20a56aab4a5254c879686d8f5785bde75a5cd1`. Before changing either helper or the rule,
`node --test --test-name-pattern='R5:.*Python' tests/open-view-processes.test.mjs tests/static-safety.test.mjs`
failed both new regressions: the ownership snapshot's fake ps reported `wrong ps locale: en_US.UTF-8`
and exited 7; the rule returned false for `subprocess.run(['ps', ...])`.

Hypothesis: Python process observations bypass the centralized R5 reading. `open_view_processes.py:24`
inherits the locale, `acceptance-processes.py:12,76` accepts exit 1 with empty stdout without inspecting stderr,
and the inline writer probe reads stdout alone. `static-safety.test.mjs:159` checks only JavaScript spawn-family
calls and its source walk excludes `.py`. A shared byte-locale reading that validates status and complete rows,
plus recognition of Python subprocess calls, should make both regressions pass. A fake ps seeing a non-C locale,
any unreadable query being classified dead, or a raw Python probe escaping the rule would refute the fix.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries (project first, then one per domain, all with the dispatched design-map session):
- project: "what broke when Python test process probes or ps locale readings treated errors as absence"
- testing-and-verification: "Prefer deterministic fake process probes over live failures when testing unknown readings and locale"
- code-design-and-refactoring: "Prefer one shared process-reading boundary over duplicated subprocess parsing when callers need the same tri-state contract"
- reliability-and-operations: "Prefer explicit unknown results over absence when an external process query fails or returns malformed output"
- PH4DFAB4AC74997F8AF2BF-S1-PGREP_EXIT_3_GUARD_PROOF: applied: `ps_probe.py` scopes the byte locale to the child, retains stderr and reports unknown errors.
- SEAG-13B-CONTRACT_TESTS_FOR_FAKES: applied: `open-view-processes.test.mjs` checks fake ps outcomes and real live/reaped processes through the same reader.
- REF-03-ELIMINATE_DUPLICATED_CODE: applied: one Python module owns process reading and row parsing for all seven call sites.
- CLAG-06A-PARSE_OUTPUT_WHEN_EXIT_CODE_LIES: applied: empty or malformed success output remains unknown, with the output in diagnostics.

## Agent decisions

Agent decision (2026-10-30, yolo): Keep explicit `/bin/ps` in cleanup callers and allow the shared reader to use PATH for executable-boundary tests, retaining the snapshot's query PID and text-row interface. Why: cleanup must bypass fixture ps stubs and existing ownership-race tests depend on identifying the ps process. Alternatives: inherit PATH in every caller (rejected: empty fixture stubs could hide survivors); duplicate locale and status logic in each caller (rejected: leaves the R5 contract scattered).

## Confirmation

Before converting any probes, ran the new R5 rule against parent sources obtained with
`git ls-tree -r --name-only HEAD -- tests` and `git show HEAD:<file>` in a temporary copy of the static test,
then `node --test --test-name-pattern='R5: Python ps' tests/.r5-parent.test.mjs` (temporary file removed).
It failed with all seven original calls: acceptance-processes.py:12,76; open_view_processes.py:24;
open-view-processes.test.mjs:37,221; open-view-teardown.test.mjs:21; program-pty-teardown.test.mjs:20.
This confirms both the unguarded Python calls and the missing locale observed in the first red test.
The shared reader fixes the cause by handling spawning, bounded communication, locale, exit status and row
validation together; unknown is rejected by the callers and by `exited`, not converted to absence.

Sibling search: searched subprocess run/check_output/Popen ps calls across `tests/`, including multiline calls.
The extra column probe in open-view-processes.test.mjs was converted with the other embedded probes.
No additional out-of-scope sibling was found. Production ps calls remain out of scope.

Lesson: none; the violated invariant is now held by the executable-boundary tests and R5 guard.
