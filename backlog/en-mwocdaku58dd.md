---
id: EN-MWOCDAKU58DD
title: The static-safety suite refuses a test fixture commit that names no author identity of its own
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "tests/static-safety.test.mjs has a rule, 'a fixture commit names its own author identity': a source file under tests/ that runs a commit (a quoted `'commit'` argument, or a shell `git ... commit`) names an author identity in itself or in a tests/ module it imports (`user.email`, `GIT_AUTHOR_EMAIL` or `GIT_COMMITTER_EMAIL`, or an `email =` line of a gitconfig it writes), or carries an `identity-allow: <reason>` comment; otherwise the rule reports `<file>: commits without its own author identity`. Over `trackedRepo` samples it reports a file shaped like tests/morse-probe.test.mjs before 137b15b1 (`execFileSync('git', ['-C', repo, 'commit', '-q', '-m', 'a'])`, importing only tests/helpers/hermetic-git.mjs), and passes a file that sets `-c user.email=` on the call, one whose imported helper writes a gitconfig with an `email =` line, one with `GIT_AUTHOR_EMAIL` in its environment and one with an `identity-allow` comment. Over the repository's own sources it reports nothing."
    check:
      command: "grep -q 'a fixture commit names its own author identity' tests/static-safety.test.mjs && node --test tests/static-safety.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/research/test-reliability.md's R2 ('Fixture git is hermetic') says that a fixture commit names its own author identity rather than the machine's (a developer's global config hides a missing one and CI has none: EN-MWK1WISW1QQ3's first run), how a file satisfies it, the `identity-allow` comment, and that tests/static-safety.test.mjs holds the rule."
    check:
      command: "grep -q 'identity-allow' docs/research/test-reliability.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/static-safety.test.mjs }
    - { kind: path, ref: tests/helpers/hermetic-git.mjs }
    - { kind: path, ref: tests/fixtures/drain/agent-stub.mjs }
    - { kind: path, ref: tests/helpers/drain-fixture.mjs }
    - { kind: doc, ref: docs/research/test-reliability.md }
  outputs:
    - { kind: interface, ref: "tests/static-safety.test.mjs: the rule 'a fixture commit names its own author identity'", ac: [AC1] }
    - { kind: doc, ref: "docs/research/test-reliability.md, R2", ac: [AC2] }
  effects:
    writes: ["tests/static-safety.test.mjs", "tests/fixtures/drain/agent-stub.mjs", "docs/research/test-reliability.md"]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20587-4500-7233-aeb6-7563d11b1a2c, usage: { input: 54666, cache_read: 545408, output: 3584 }, context_pct: 14.2 }
---

A test fixture that commits without naming an author identity passes on a developer laptop, whose global config
supplies one, and fails on CI, which has none. Nothing catches it before the first CI run. Found by EN-MWK1WISW1QQ3
(PR #1320; drain report of EN-MWK1WQUCI4XH, "Found work": "a static-safety guard that a test fixture commit sets its
own git identity. A developer machine's global config hides a missing one, and CI fails on it (this PR's first run).").

## What is there today

Confirmed on origin/main (b0752c35):

- PR #1320's first head (5bacd57b) failed CI run 44049830452 in tests/morse-probe.test.mjs: the pause-check fixture
  ran `execFileSync('git', ['-C', repo, 'commit', '-q', '-m', 'a'])` with no identity. 137b15b1 fixed it by adding
  `-c user.name=Probe test -c user.email=probe@localhost.invalid` to that call.
- tests/helpers/hermetic-env.mjs keeps `HOME` in every child's environment (its `KEEP` list), so a child's git reads
  the developer's global config. .github/workflows/test.yml sets no identity.
- tests/static-safety.test.mjs holds the fixture-git rule R2 (:498-568: `git init`/`clone` followed by `hermeticGit`
  on the same line), and no rule about identity.
- Fixtures name an identity in several ways: `-c user.email=` on the call (tests/helpers/project.mjs:11), a gitconfig
  written under the fixture's HOME and named by `GIT_CONFIG_GLOBAL` (tests/helpers/backlog-fixture.mjs:22-23,
  tests/dispatch-headless.test.mjs), or `GIT_AUTHOR_*` in the environment.
- A scan of tests/ when this task was minted, by the rule in AC1 (file plus its tests/ imports), found two files that
  commit and name no identity: tests/static-safety.test.mjs (its rule samples, exempt as R2's are) and
  tests/fixtures/drain/agent-stub.mjs, a stand-in agent that commits with the environment the drain fixture gives it
  (tests/helpers/drain-fixture.mjs names one), which carries an `identity-allow` comment saying so.

## How

1. Add the rule to tests/static-safety.test.mjs beside R2, with its pure function and `trackedRepo` samples, in R2's
   style: the samples first, then the repository's own sources (`[]`). Follow relative imports under tests/ only;
   exempt the file itself as R2 does.
2. Annotate tests/fixtures/drain/agent-stub.mjs with an `identity-allow` comment naming where its identity comes from.
3. docs/research/test-reliability.md, R2: the identity sentence (AC2).

Agent decision (2026-11-20, yolo): a file-level rule over the file and its tests/ imports, not a rule per commit call. Why: fixtures commit through local wrappers whose identity lives in the wrapper's definition, a helper or a written gitconfig, so a same-line rule would flag most of tests/ while the file-level rule flags exactly the case CI met and, today, one stand-in. Alternatives: a same-line rule like R2's (rejected: wrappers such as `git('-C', main, 'commit', ...)` carry their identity elsewhere, so it needs an allow comment on most commit lines); make `hermeticGit` set a fixture identity in every repository it configures (rejected: repository config outranks the gitconfig files fixtures write, so it would change the author of commits that tests assert on, and it is not a guard).

## Tests that prove it

- tests/static-safety.test.mjs, the named rule: `trackedRepo` samples for each way to pass and the one failing shape
  from 5bacd57b, then `assert.deepEqual(<hits>(sources), [])` over the repository.

## Checks

AC1 fails today: no such rule. AC2 fails today: the doc does not mention `identity-allow`.

## Out of scope

- Changing how existing fixtures name their identity.
- A runtime check (a test run with the global config hidden).
