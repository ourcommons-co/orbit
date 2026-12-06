# implement-feature

A new capability: a command, a module, a flag or a field that did not exist before.

## Pinned

- R-vg8a (source: templates/kinds/feature.md) A test drives the new behaviour through its real entry point (the module's export, the command, the view) over fixtures, and would fail without the change.
- R-7k3f (source: templates/kinds/feature.md) The docs that describe the area say what the feature does and how to use it, and nothing they say is now wrong.
- R-yhmj (source: templates/kinds/feature.md) The whole suite passes.
- R-bicz (source: templates/kinds/feature.md) A failure mode, not only the happy path, naming the feature's own boundary: the malformed input, missing file or failed subprocess it will meet, asserting it refuses or reports rather than carrying on.
- R-0rs2 (source: templates/kinds/feature.md) Assert the outcome the criterion states (printed JSON, exit code, the file written), never a private field, a stub's call count or that a row merely exists.
- R-9uww (source: templates/kinds/feature.md) A stub stands in for a process boundary, never for the module under test.
- R-e0kr (source: templates/kinds/feature.md) Never the operator's real HOME or checkout: build fixtures with tests/helpers/ops-fixture.mjs and strip inherited ORBIT_* variables (`withoutOrbitEnv`).
- R-spg1 (source: templates/kinds/feature.md) For RS, AR, NF, EN, wave plans, or complex/high-consequence features, follow `$ORBIT_HOME/plugin/skills/socrates-panel/SKILL.md` (Claude, Codex, Antigravity) and pass `panel check --require-rewrite`.

## Guidance

- R-ttos Good: each criterion names one observable outcome and the check that proves it.
- R-mayj `covers: behaviour-test`: "`backlog_cli.mjs map --json` prints every open task another open task waits on, with its impact as the summed points of its waiters." Check: `node --test tests/backlog-map.test.mjs`.
- R-99c6 `covers: docs-updated`: "docs/CONFIG.md's 'The built-in backlog' describes `map` and the `unblock` field." Check: `grep -q 'unblock' docs/CONFIG.md`.
- R-9g0f `covers: suite-green`: "The whole suite passes." Check: `npm test`.
- R-x0ff Bad: "The map works well" (no outcome to observe), "Add tests" (says what to do, not what is true), a criterion whose check is `true` or a command that passes whether or not the feature exists.
- R-4eo4 A pure module tested over hand-built inputs in the shapes the real caller passes, one named test per criterion rule, and no case that proves nothing a named case already proves: tests/backlog-map.test.mjs, tests/unblock.test.mjs (the queue).
- R-21qx The command run as a child process on a scratch git repository with a temporary HOME, asserting its output and exit code: tests/backlog-cli.test.mjs (`project()`), tests/unblock.test.mjs (the worktree cutter).
- R-spnl Cross-harness frontier Socrates panel skill: on Claude, Codex, and Antigravity, read `$ORBIT_HOME/plugin/skills/socrates-panel/SKILL.md` (linked into `~/.agents/skills/socrates-panel` by `orbit update` and `install.sh`, and into Router worker homes) for the 6-step protocol (complete V1 draft, parallel `orbit socrates panel --require-all`, cross-examination of 1-of-3 lone catches and inter-model disagreements against repository code, cohesive V2 rewrite of prose/spec blocks/Mermaid schematics, `## Adversarial review` audit trail, and `orbit socrates panel check --require-rewrite`).
