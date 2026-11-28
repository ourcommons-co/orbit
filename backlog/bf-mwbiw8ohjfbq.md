---
id: BF-MWBIW8OHJFBQ
title: Accept the harmless shapes of a design-map record, and say what is wrong with a rejected line
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`lintDesignMapRecord` accepts four shapes it rejects today, each as its own named case in the test 'the lint accepts the harmless record shapes seen in failed runs' in tests/design-map-check-pr.test.mjs, each failing on the code before the fix: (A) a `Queries` label with a parenthetical or with nothing after the colon, followed by a bulleted or numbered list of quoted queries, with the valid verdicts after it still counted; (C) `- not applicable: <reason>` where no record is required; (E) a valid record that is the body's last section, followed by `Lesson: none` and the generated-with footer; (F) a source tag after a code, `- <CODE> (project): applied: <where>`, whose entry carries the code without the tag. The same bodies pass `orbit design-map check-pr --body-file <file> --format-only` with exit 0."
    check:
      command: "grep -q 'the lint accepts the harmless record shapes seen in failed runs' tests/design-map-check-pr.test.mjs && node --test tests/design-map-check-pr.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: regression-test
    text: "What was wrong before stays wrong, and each rejected line now gets a reason of its own after `line N:`. A domain name or `none` where a code belongs (`- interfaces-and-apis: not applicable: <why>`, `- none: not applicable: <why>`) is refused with a message that shows `none found (<domain>)`; a sentence of prose inside the section is refused with a message saying notes go under another heading; a query line outside a `Queries` list is refused. A record with no verdict still fails with '## Design map has no verdict entries'. The test 'a rejected design-map line says what is wrong with it' covers each, and asserts that the query-list rule of AC1 does not let a domain-as-code line through."
    check:
      command: "grep -q 'a rejected design-map line says what is wrong with it' tests/design-map-check-pr.test.mjs && node --test tests/design-map-check-pr.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    text: "docs/DESIGN-MAP.md's paragraph on the record's lines ('Keep one verdict per line') names the four accepted shapes and the reasons a line is refused, and nothing it says about the grammar is now wrong."
    check:
      command: "grep -q 'source tag' docs/DESIGN-MAP.md && grep -qi 'list of queries' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/design-map-pr.mjs }
    - { kind: path, ref: ops/design_map_check_pr.mjs }
    - { kind: doc, ref: docs/research/pr-pipeline-audit-2026-11.md }
  outputs:
    - { kind: interface, ref: "lib/design-map-pr.mjs lintDesignMapRecord", ac: [AC1, AC2] }
    - { kind: path, ref: docs/DESIGN-MAP.md, ac: [AC3] }
  effects:
    writes: [lib/design-map-pr.mjs, tests/design-map-check-pr.test.mjs, docs/DESIGN-MAP.md]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 4.235313, session: 195f71f4-1945-42a7-9a95-2b0771d86745, usage: { input: 804, cache_creation: 107932, cache_read: 2916730, output: 26789 }, context_pct: 13.9 }
---

The format lint that CI runs on a pull request body's `## Design map` record refuses four shapes that carry a valid
record, and prints one sentence for every refused line whatever is wrong with it. Accept the four, and make the
message say what to change. This is the one fix for the largest cause of red pull-request runs that reaches every
harness with no change to what an agent is told.

## What happened

The pull request pipeline audit (docs/research/pr-pipeline-audit-2026-11.md) found 162 failed pull-request runs
shorter than three minutes for pull requests opened 2026-10-26 to 2026-11-10. On 2026-11-11 the logs of 30 of them
were read, and each failing body was recovered from the pull request's edit history and linted again with the
repository's own `lintDesignMapRecord`; every one printed exactly the errors in its log.

- 29 of the 30 failed in `scope`, step "lint design-map PR record". The other never started: an account billing
  failure, as did four more of the 162 by the same five-second duration. So about 157 are this lint, on 152 pull
  requests of 501 opened.
- Two messages account for all of it: `line N: invalid design-map verdict; expected CODE: applied: reason, CODE: not
  applicable: reason, or none found (context)` (93 lines in 23 runs) and `## Design map has no verdict entries` (10 runs).
- 18 of the 29 bodies were written by Codex and 11 by Claude Code. A Claude plugin guard alone (EN-MWBGD0IN4P79)
  reaches a little over a third of these.

The shapes, by primary cause per run:

| Shape | Runs of 29 | Written by | Example of the refused lines | Record valid? |
|---|---|---|---|---|
| A. Queries as a labelled list | 15 | Codex | `Queries (project first):` or `Queries:`, then `- project: "what broke when ..."`, `- testing-and-verification: "Prefer ..."`; also `Queries, in order:` with `1. Project: “...”` | yes |
| B. Record inside the brief's code fence | 6 | Claude Code | the heading, then the whole record fenced | yes; T-MW2ALAIIIM2N names the fence |
| C. A reason after bare not-applicable | 3 | both | `- not applicable: observation-only documentation` | yes |
| D. Prose in the section | 2, and 5 more beside A | both | `Four fitting entries read:`; a remark after the verdicts | no: prose and a broken verdict look alike |
| E. Record is the last section | 1, and 1 beside C | Claude Code | `Lesson: none` and the generated-with footer read as verdicts | yes |
| F. A source tag after the code | 2 | Claude Code | `- PH...-S1-..._RACE (project): applied: ...` | yes |
| G. A domain name where a code belongs | 1, beside F | Claude Code | `- interfaces-and-apis: not applicable: the results were about ...` | no: `none found (<domain>)` is the form |

Accepting A, C, E and F would have cleared 15 of the 29 sampled runs outright.

## Root-cause hypothesis

`lintDesignMapRecord` (lib/design-map-pr.mjs) treats every non-empty line between the heading and the next `#` or
`##` heading as a verdict unless it is `Domains:` or `Queries:` with text after the colon on the same line. So a
query written on its own line, a closing line with no heading before it, a tag between the code and the colon, and a
reason after `not applicable` are each read as a malformed verdict. Confirm by linting the four example bodies before
any change: each prints the errors above and no other. If one of them passes, this hypothesis is wrong for that
shape: look again before changing the rule.

## Fix direction

- **A needs care.** A query line `- <domain>: "<query>"` and shape G's `- <domain>: not applicable: <why>` begin
  alike. Accept list lines only while a `Queries` list is open (after the label, before the first verdict), and only
  when what follows the label is a quoted query, straight or curly quotes. AC2 pins that G is still refused.
- **E.** Decide where the section ends when no `#` or `##` heading follows and record the decision. The cases to
  hold: `Lesson: none` and the generated-with footer after a valid record pass; a `### ` heading or a `---` rule after
  the record no longer turns into a refused line; a sentence of prose inside the record (shape D) is still refused.
- **Messages.** Keep `line N:` first, since agents and the audit both read it. One reason per kind of fault.
- **Not here.** A record fenced together with its heading, or under a variant heading (`### Design map`,
  `## Design Map`), passes without being read. Refusing those is a new rule that would add failures; mint it only
  with evidence that such records are wrong in practice. A body with no `## Design map` heading passes by design
  unless it carries the study's arm B comment (docs/DESIGN-MAP.md, "C1").
- The lint has one implementation and three callers: the `scope` job, the `design-map PR record` workflow and
  `orbit design-map check-pr`. Change the one function; do not fork a lenient copy.

## Tests that prove it

- tests/design-map-check-pr.test.mjs: one named case per shape in AC1 and per refusal in AC2, each body in the shape
  the failed runs carried (the table above), run through `lintDesignMapRecord` and, for one case of each kind, through
  ops/design_map_check_pr.mjs as a child process asserting exit code and stderr.
- Run each AC1 case against the parent commit once before the fix and record that it fails there.
- The failure mode: a body mixing an accepted query list with a domain-as-code line reports the one bad line and
  counts the valid verdicts.

Related: EN-MWBGD0IN4P79 (the check before publication and the brief, which land after this so they do not refuse
harmless bodies), T-MW2ALAIIIM2N (a fenced record named as fenced; a corrected body with no new commit).

## Agent decisions

Agent decision (2026-11-11, yolo): mint a lint change of its own and land it before the guard and the brief. Why: 18 of 29 sampled failing bodies were written by Codex, which runs no plugin hook, and the four harmless shapes are 15 of the 29, so loosening the lint is the only fix that reaches every harness without relying on what an agent reads. Alternatives: rely on the guard in EN-MWBGD0IN4P79 (rejected: it reaches about a third, and it would refuse the same harmless bodies earlier); fix it in the brief alone by saying "one line" (rejected: the brief already shows a one-line `Queries:` and 15 runs still wrote a list).

Agent decision (2026-11-11, yolo): leave unlinted records (fenced with their heading, or under a variant heading) passing. Why: none appeared among the failures, and refusing them is a new rule, not a repair. Alternatives: refuse a variant heading (rejected: two current bodies use `## Design map note` on purpose, to hold remarks); warn without failing (rejected: nothing reads a warning from `scope`).

Agent decision (2026-11-11, yolo): the record ends at the next heading of any level, a thematic break (`---`, `***`, `___`), a `Lesson:` line or the generated-with footer; anything else before that is linted. Why: those are the lines that followed a last-section record in the failed runs and in the unit brief's own PR-body contract, so naming them keeps a remark inside the record refused (shape D) while a `### ` heading or `---` rule no longer becomes a refused line. Alternatives: end the record at the first blank line after a verdict (rejected: a remark after a blank line would pass unlinted, and the brief's record carries no blank lines, so the rule would hold on accident); end it only at `#`/`##` as before (rejected: the Lesson line and the footer stay refused, which is shape E).

## Root cause (confirmed 2026-11-11)

The hypothesis held. Before the fix, lib/design-map-pr.mjs read every non-empty line after the heading as a verdict unless it was `Domains:` or `Queries:` with text on the same line, and ended the section only at a `#` or `##` heading. Linting the audit's example bodies against the parent commit (10da1877) printed, for each of A, C, E and F, only `line N: invalid design-map verdict; ...` on the query, reason, closing and tagged lines, and `## Design map has no verdict entries` where that line was the only verdict; no other error. The fix keeps the one function and parses the section in stages: a `Queries` label opens a list of quoted queries that the first verdict closes; `not applicable` may carry a reason where no record is required; a parenthesised tag after the code is dropped; the section ends as the decision above says; and each refused line gets one reason for its kind of fault. Evidence: `node --test tests/design-map-check-pr.test.mjs` fails the two new tests on the parent lint (2 of 28) and passes all 28 with the fix.
