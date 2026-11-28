---
id: T-MVTYS1IBRLHL
title: "Static-safety rule: a test fixture that stands in for a missing executable never inherits the operator's PATH"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "tests/static-safety.test.mjs refuses a test under tests/ whose fixture PATH value interpolates process.env.PATH (or ${PATH}) while the same file writes a stub executable onto a scratch bin, unless the line carries a `path-allow: <reason>` comment; a fixture that builds its PATH from the scratch bin, node's folder and the folders of named system tools (as tests/mirror-dispatch.test.mjs does) passes. The rule is tested over hand-built sources: one refused, one allowed, one allowed by comment."
    check:
      command: "node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Every existing test file that the rule refuses is either converted to a hermetic PATH or carries the comment with a reason that names why the operator's tools are needed; the rule reports each hit as file:line."
    check:
      command: "node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/research/test-reliability.md records the rule (an R-numbered row like R2 to R5) with the incident that motivated it: a Mirror dispatch test for a missing CLI found the operator's real `mirror` through the inherited PATH and ran its exec against the hosted provider with a fixture key (rejected 401, no model turn)."
    check:
      command: "grep -qF 'path-allow' docs/research/test-reliability.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes. Required ci-ok on the final PR head supplies the evidence; record run id, head SHA and result in the PR body."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b03-bf2b-7300-b091-c1077e0972eb, usage: { input: 90867, cache_read: 925184, output: 10221 } }
---

A test that proves a tool is absent ("mirror is not on PATH refuses the dispatch") must not be able to find the
operator's real tool. On 2026-10-30, tests/mirror-dispatch.test.mjs's first version built its PATH as
`<scratch bin>:<node>:${process.env.PATH}` (the pattern tests/ops-tooling.test.mjs and others use), so the
"not on PATH" case ran the operator's installed `mirror` with the fixture key `fixture-key-not-real`: Mirror
started an exec turn against OpenRouter, which rejected the key (401). No model turn ran and nothing was spent, but
a fixture key that happened to be valid, or a tool that needs no key, would have made a real call from a test. The
fix in that file was a hermetic PATH (the scratch bin, node's folder, and the folders `command -v` finds git, zsh and
ps in); nothing stops the next fixture from inheriting PATH again.

Add the rule to tests/static-safety.test.mjs beside R2 to R5: a tests/ source that writes a stub executable (a
`chmodSync(..., 0o755)` or `mode: 0o755` on a file under a scratch bin) and whose PATH value interpolates the
process's own PATH is refused, line by line, unless the line carries `path-allow: <reason>`. Convert or annotate the
existing fixtures (many Ops tests append the operator's PATH for `git`, `zsh`, `fzf` and `gh`; a `path-allow` naming
the tools they need is fine where converting is costly). Record the rule and the incident in
docs/research/test-reliability.md.

## Tests that prove it

- The rule's own samples in tests/static-safety.test.mjs, as the R5 samples are: a refused line, an allowed hermetic
  line, a line allowed by its comment, each asserted by the rule function over a hand-built source.
- The walk over every tracked tests/ file, so a new fixture is judged automatically.

## Agent decisions

Agent decision (2026-10-30, yolo): Use a file-wide executable-creation signal with same-line PATH allowances, make the probe and CI-evidence fixtures hermetic, and annotate the remaining integration fixtures with their required tools. Why: this follows the existing static-safety rules and preserves the real system-tool lookups those fixtures exercise. Alternatives: exempt existing fixture files wholesale (rejected: future unsafe lines would escape the rule); convert every integration fixture to a new PATH builder (rejected: broad runtime changes are unnecessary for this guard and obscure its review).
