---
id: T-MVNF9MICCBND
title: "Guard that fixture git repositories are hermetic: maintenance off, no hardlinked clones (R2)"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-project-map-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A static rule fails a test file whose fixture `git init` or `git clone` does not set maintenance.auto=false and gc.auto=0 before its first commit, or clones without --no-hardlinks; a named case, 'fixture git is hermetic', fails on the parent commit wherever a fixture misses either, and passes after the conversions."
    check:
      command: "grep -rq 'fixture git is hermetic' tests && node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "BF-MVFC51PRDC2J's 'view writes nothing' case still passes, and every converted fixture's own test file passes."
    check:
      command: "node --test --test-name-pattern='view writes nothing' tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 3.105056, session: 2aaa16e4-9ef8-4d3c-b744-b470818f93fa, usage: { input: 740, cache_creation: 89012, cache_read: 1793062, output: 17383 } }
---

Rule R2 and recommendation F5 of docs/research/test-reliability.md (RS-MV6CIQ15LUIL, #689): Git's detached auto-maintenance (the cause BF-MVFC51PRDC2J reproduced) and hardlinked clones are the two fixture git leaks (3 records). The report notes R2 is partly in place today; this makes it a rule.

Found at the project-map stage end of program 2026-10-23-1, from a deferred unit-end item, and minted under program slot 25.

Agent decision (2026-10-25, yolo): mint this as an agent-owned bugfix at the project-map stage end. Why: the unit could not mint (plan mint: none), and the item names a concrete failing rule or defect with its evidence. Alternatives: hold it as found-held for a brainstorm (rejected: the report already specifies it and the slots allow it); fold several rules into one task (rejected: each guard converts its own files and closes its own open rows).

## Cause (2026-10-29)

Reproduced: the new rule `R2: fixture git is hermetic` (tests/static-safety.test.mjs) run against the parent commit
f5e1e266 (a clone of origin/main with only the rule and tests/helpers/hermetic-git.{mjs,sh} copied in) fails with
262 flagged lines (`init without hermeticGit` and clones with hardlinks) across the test tree; after the conversions
it passes. Cause: nothing held R2. tests/helpers/project.mjs set `maintenance.auto` and `gc.auto` inline, and every
other fixture `git init`/`git clone` under tests/ (about 260 lines in 86 files) left Git's defaults, so a commit, fetch
or push in a fixture could start a detached `git maintenance` child that wrote into the fixture after its test ended
(BF-MUZGHYVXR4BB, BF-MVFC51PRDC2J), and a bare fixture's gc could rewrite objects a hardlinked clone shared
(BF-MV4B83QN7SQY). Fix: one helper (`hermeticGit(dir)`, `hermetic_git dir` for shell) called on the same line as
each creation before its first commit, every clone with `--no-hardlinks`, and a static rule that scans every
tests/ source for a creating line without the marker, a commit before it, a clone without `--no-hardlinks`, or a
`maintenance.auto` set without `gc.auto`. A line that only names a command's text carries `hermetic-allow: <reason>`.

Agent decision (2026-10-29, yolo): the rule reads one source line and requires the helper call on the creating line. Why: it keeps the fix next to its cause and makes every fixture greppable; the rule stays a regular expression, as the other static-safety rules are. Alternatives: a cross-line flow analysis (rejected: a parser for every spawn idiom in 86 files, with more false negatives than the same-line rule); a global `GIT_CONFIG_*` env in every fixture (rejected: each fixture builds its own env, and a child spawned with a clean env loses it).
