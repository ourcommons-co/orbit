---
kind: feature
required:
  - tag: behaviour-test
    text: A test drives the new behaviour through its real entry point (the module's export, the command, the view) over fixtures, and would fail without the change.
    check_hint: node --test tests/<area>.test.mjs
  - tag: docs-updated
    text: The docs that describe the area say what the feature does and how to use it, and nothing they say is now wrong.
    check_hint: grep -q '<the new command or key>' docs/<FILE>.md
  - tag: suite-green
    text: The whole suite passes.
    check_hint: npm test
---

A new capability: a command, a module, a flag or a field that did not exist before.

## Acceptance criteria

Good: each criterion names one observable outcome and the check that proves it.

- `covers: behaviour-test`: "`backlog_cli.mjs map --json` prints every open task another open task waits on, with its
  impact as the summed points of its waiters." Check: `node --test tests/backlog-map.test.mjs`.
- `covers: docs-updated`: "docs/CONFIG.md's 'The built-in backlog' describes `map` and the `unblock` field." Check:
  `grep -q 'unblock' docs/CONFIG.md`.
- `covers: suite-green`: "The whole suite passes." Check: `npm test`.

Bad: "The map works well" (no outcome to observe), "Add tests" (says what to do, not what is true), a criterion
whose check is `true` or a command that passes whether or not the feature exists.

## Tests that prove it

- A pure module tested over hand-built inputs in the shapes the real caller passes, one named test per criterion rule,
  and no case that proves nothing a named case already proves: tests/backlog-map.test.mjs, tests/unblock.test.mjs (the queue).
- The command run as a child process on a scratch git repository with a temporary HOME, asserting its output and
  exit code: tests/backlog-cli.test.mjs (`project()`), tests/unblock.test.mjs (the worktree cutter).
- A failure mode, not only the happy path, naming the feature's own boundary: the malformed input, missing file or
  failed subprocess it will meet, asserting it refuses or reports rather than carrying on.
- Assert the outcome the criterion states (printed JSON, exit code, the file written), never a private field,
  a stub's call count or that a row merely exists.
- A stub stands in for a process boundary, never for the module under test.
- Never the operator's real HOME or checkout: build fixtures with tests/helpers/ops-fixture.mjs and strip inherited
  ORBIT_* variables (`withoutOrbitEnv`).

## Spec and design review

- For RS, AR, NF, EN, wave plans, or complex/high-consequence features, follow
  `$ORBIT_HOME/plugin/skills/socrates-panel/SKILL.md` (Claude, Codex, Antigravity) and pass `panel check --require-rewrite`.
