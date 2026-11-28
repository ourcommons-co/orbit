---
id: T-MW2ALA3B5DYA
title: Let gh pr merge --auto through the rule-bypass guard when the base branch's ruleset requires a check that has not reported yet
type: BF
status: DONE
owner: agent
stream: implement
kind: hook
points: 2
depends_on:
  - BF-MWEN52YWDK7D
blocked_reason: null
created: 2026-11-05
origin: { by: agent, program: 2026-11-04-1, run: 2026-11-04-1-ci-capacity-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "Run as Claude Code runs it, on stdin JSON with a fake gh, the guard allows `gh pr merge <n> --auto` (exit 0, empty stderr) when no required check has reported on the pull request yet (no checks at all, or only others) and the base branch's ruleset requires one, and still blocks it with exit 2 and its message when the ruleset requires none (no rules, rules of other types only, a required_status_checks rule with an empty list or entries that name no context). The case 'auto merge passes on a ruleset's required check that has not reported' in tests/rule-guard.test.mjs covers both. It fails on the code before the fix."
    check:
      command: "grep -q 'auto merge passes on a ruleset' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: hook-test
    text: "When the ruleset cannot be read (no base branch name, no access, a timeout, malformed output), the guard still blocks --auto unless the reported checks show a required one, as it does today, and the case 'auto merge is refused when the ruleset cannot be read' in tests/rule-guard.test.mjs covers it, the timeout through the injected run and clock rather than a real wait."
    check:
      command: "grep -q 'ruleset cannot be read' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    covers: hook-test
    text: "The ruleset opens nothing but --auto in the checkout's own repository. With a ruleset that requires a check and none reported, the guard still refuses with exit 2 and today's reasons: `--auto --admin`, `--admin`, a direct merge while checks are pending or absent, every gh pr merge under landing.authority: lander, and --auto with -R, --repo or a pull request URL (whose base is not this repository's to read). The fake gh's call log shows the rules are read only for a merge with --auto on which no required check is reported, and for no other command beyond today's. The case 'a required check in the ruleset opens nothing but auto merge' in tests/rule-guard.test.mjs holds these, and the existing merge tests there pass unchanged."
    check:
      command: "grep -q 'a required check in the ruleset opens nothing but auto merge' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC4
    done: true
    text: "Yolo rule 4 says a required check shows in `gh pr checks <n> --required` or in the base branch's rules (`rules/branches/<base>`), held by the test 'yolo rule 4 reads required checks from the base branch rules too' in tests/autonomy.test.mjs, and nothing else in rule 4 changes. Amendment 10 of docs/superpowers/specs/2026-10-06-yolo-mode-design.md says the same, and changelog.d/t-mw2ala3b5dya.md has one bullet saying what the next `orbit update` changes."
    check:
      command: "grep -q 'yolo rule 4 reads required checks from the base branch rules too' tests/autonomy.test.mjs && grep -q 'rules/branches' docs/superpowers/specs/2026-10-06-yolo-mode-design.md && test -f changelog.d/t-mw2ala3b5dya.md && node --test tests/autonomy.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/lib/rule-guard.mjs }
    - { kind: path, ref: plugin/lib/autonomy.mjs }
    - { kind: path, ref: plugin/hooks/rule-bypass-guard.mjs }
    - { kind: path, ref: tests/rule-guard.test.mjs }
    - { kind: path, ref: tests/autonomy.test.mjs }
    - { kind: doc, ref: docs/superpowers/specs/2026-10-06-yolo-mode-design.md }
  outputs:
    - { kind: interface, ref: "judgeMerge: --auto passes when a required check is reported or the base branch's ruleset requires one; unreadable rules refuse as today", ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: "yolo rule 4 (plugin/lib/autonomy.mjs); docs/superpowers/specs/2026-10-06-yolo-mode-design.md, amendment 10; changelog.d/t-mw2ala3b5dya.md", ac: [AC4] }
  effects:
    writes: ["plugin/lib/rule-guard.mjs", "plugin/lib/autonomy.mjs", "tests/rule-guard.test.mjs", "tests/autonomy.test.mjs", "docs/superpowers/specs/2026-10-06-yolo-mode-design.md", "changelog.d/t-mw2ala3b5dya.md", "backlog/t-mw2ala3b5dya.md"]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a209d3-6203-7841-9bca-51b0383ecc46, usage: { input: 70401, cache_read: 941568, output: 9344 }, context_pct: 34.1 }
---

Yolo rule 4 says to queue the merge at once when the base branch has required checks. `ghRequired` in
`plugin/lib/rule-guard.mjs` answers that with `gh pr checks <n> --required`, which lists only checks already reported, and
on this repository `ci-ok`, the one required check, reports only after the jobs it needs finish. So the guard refuses
`--auto` for the whole CI run, and by the time it would allow it, the merge can be direct: the queueing the rule describes
never happens. Two sessions met this in program 2026-11-04-1, unit 1 of ci-capacity and a boundary (PR 1095).

The guard's reason is sound: with no required check, --auto could merge at once. Keep it. Read what the base branch
requires, for example `gh api repos/{owner}/{repo}/rules/branches/<base>` and its `required_status_checks` rule, instead of
inferring it from what has reported. The hook runs on every Bash call, so call GitHub only for a merge with --auto, and keep
the 5 s timeout. Change the guard's message and yolo rule 4's text in `plugin/lib/autonomy.mjs` only as far as the new
behaviour needs, with tests/autonomy.test.mjs still passing.

## The fix rule

- `ghRequired` stays as it is and is asked first. Only when it says no does `judgeMerge` ask a new reader, its own
  injectable member of `context` beside `strict`, so `guard()` in tests/rule-guard.test.mjs gives it a default of no
  and no in-process test runs a real gh. It shares `ghStrict`'s way of reading the pull request's base and
  `repos/{owner}/{repo}/rules/branches/<base>`, and that pair of calls shares one 5 s budget as `ghStrict`'s does.
- It says yes only for a rule of type `required_status_checks` whose `parameters.required_status_checks` is a list with
  at least one entry whose `context` is a nonempty string. Everything else, unreadable answers included, is no.
- It is not asked when the command has `-R` or `--repo` in any form, or names the pull request by URL: the placeholders
  resolve to the checkout's repository, not that one. Today's answer stands there.
- The refusal keeps its current opening and adds that the base branch's rules state no required check, or could not be
  read. Rule 4's change is its parenthesis about `gh pr checks <n> --required` and nothing more. The same words in
  chain/briefs/AGENT.md are left alone: a brief section changes in its own pull request.

Agent decision (2026-11-23, yolo): AC1 says no required check has reported, where it said no check. Why: the reported case is a run whose other checks report first, and the title already says it. Alternatives: only when no check at all has reported (rejected: leaves the defect for most of the run); any pending check (rejected: wider than the ruleset's promise).
Agent decision (2026-11-23, yolo): leave -R, --repo and URLs to today's answer. Why: this repository's ruleset says nothing of another's base branch. Alternatives: read that repository's rules (rejected: enlarges the task); ignore the flag (rejected: would allow --auto on an unprotected base elsewhere).
Agent decision (2026-11-23, yolo): a separate reader, not a longer ghRequired. Why: tests pin ghRequired's calls and 5 s timeout. Alternatives: extend ghRequired (rejected: changes those tests); replace it by the rules alone (rejected: loses classic branch protection).

Tests: the named cases, running the guard as a child process with a fake `gh`, as the test 'the hook with a fake gh: a
merely behind direct merge lands on non-strict rules, and is refused otherwise' does. No call reaches GitHub.

Agent decision (2026-11-24, yolo): share the base-and-rules transport between ghStrict and the new ghRulesRequired reader while keeping their verdicts separate. Why: both reads use the same encoded base endpoint and one five-second deadline. Alternatives: duplicate the transport (rejected: timeout and parsing behaviour could drift); extend ghRequired (rejected: the task requires its existing reported-check contract unchanged).
