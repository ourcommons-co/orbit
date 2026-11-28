---
id: EN-MW1D2UMZQP9U
title: Memory topic bodies name the task, PR or run that produced the lesson; inbox-add warns when one is missing
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - BF-MWYRH5HFAJ9K
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-the-prompt-is-written-to-tmp-claude-0-home-user.md", session: 21bd9313-c9b0-4970-9a11-ccd8234f42ef }
spec:
  inputs:
    - { kind: path, ref: plugin/scripts/memory-inbox-add.mjs }
    - { kind: path, ref: plugin/scripts/memory-topic-validator.mjs }
    - { kind: path, ref: plugin/scripts/memory-row-validator.mjs }
  outputs:
    - { kind: path, ref: plugin/scripts/memory-inbox-add.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/MEMORY.md, ac: [AC2] }
  effects:
    writes:
      - plugin/scripts/memory-inbox-add.mjs
      - tests/memory-inbox-add.test.mjs
      - docs/MEMORY.md
      - tests/operator-docs.test.mjs
      - changelog.d/en-mw1d2umzqp9u.md
      - backlog/en-mw1d2umzqp9u.md
      - tests/fixtures/review-coverage-extra/docs.json
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "plugin/scripts/memory-inbox-add.mjs, run as the plugin runs it, still adds the row and exits 0 when the topic file's body (below the front matter) names no source, but prints one warning line on stderr saying the body should cite the task id, pull request, run id or repository path the lesson came from; a body that names any one of them (a task id such as `T-XXXXXXXXXXXX`, `#<n>`, a `<date>-<n>-...` run id, or a tracked path) adds the row silently. The hook and name rules (no dates, PR numbers, SHAs or closed-work words) are unchanged and still refuse."
    check:
      command: "grep -q 'inbox-add warns when the topic body names no source' tests/memory-inbox-add.test.mjs && node --test tests/memory-inbox-add.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/MEMORY.md says a topic file's body names the task, pull request, run or path that produced the lesson so a later reader or an Einstein run can reach the evidence, that the citation belongs in the body and never in the hook, and that inbox-add warns when the body names none."
    check:
      command: grep -q 'inbox-add warns' docs/MEMORY.md && grep -q 'warn' plugin/scripts/memory-inbox-add.mjs
      expected_exit: 0
  - id: AC3
    done: false
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 3.218083, session: 9b1852c9-9e97-453e-a987-571fde84cca2, usage: { input: 770, cache_creation: 93132, cache_read: 1972171, output: 17094 }, context_pct: 10.5 }
---

## Ordering note (2026-11-27)

A member of EN-MWYXU5YGEKC2 now. It waits on BF-MWYRH5HFAJ9K, which changes the same script and test file
(plugin/scripts/memory-inbox-add.mjs, tests/memory-inbox-add.test.mjs) and lands first; EN-MWYXU6GZ8B8U waits on
this task for the same reason. A drain does not check file overlap, so the edges keep the three apart. Scope and
criteria are unchanged.

## Review note (2026-11-27, checked at the head after #1584)

Two things changed.

AC1 ran the whole existing test file, which passes today with nothing done. It now requires the test 'inbox-add
warns when the topic body names no source'. It fails today.

The spec block had no capabilities: it now names `node-tests` with a standard tier hint, for a low, ordinary
task. No write is on a severity list.

Memory compresses well at the index: hooks are at most 80 characters, rows 120 bytes, the index 20 KiB, and a hook
may not carry a date, PR number, SHA or closed-work word (`plugin/scripts/memory-row-validator.mjs:25-28, 88-91`;
docs/MEMORY.md). The topic body, where the lesson lives, is not checked at all
(`plugin/scripts/memory-topic-validator.mjs:73-81`): a citation is allowed and required nowhere. The lesson's origin
is recorded only outside memory, in the PR body's `Lesson:` line and BATCH's `unit-end.lesson` (docs/MEMORY.md:49-51,
`chain/run.mjs:111`), and nothing in chain/, ops/, lib/ or plugin/ reads `unit-end.lesson`.

So an investigator that reads a topic file cannot reach the run or task behind it. The rule the seedling settled on:
compress the index, never the evidence. The hook stays as it is (a run id contains a date and would be refused in a
hook anyway); the body names its source; inbox-add warns rather than refuses, because an older lesson copied from a
conversation may have no source to name and a refusal there would lose the lesson.

Not in scope: feeding `unit-end.lesson` into the inbox as a cited row (it is the natural feed; a follow-up once this
rule exists), and any scoring or eviction of memories by whether they helped (`docs/research/shared-memory.md:300-325`
proposes a paired ablation that was never built).

## Decisions carried from the seedling note

- Operator decision (2026-11-04): narrow the Meta-Harness areas to three tasks: per-unit trace paths in briefs-report
  (EN-MW1D2UJ41PWU), a falsifier field plus an outcomes join into the next Einstein brief (EN-MW1D2UF82KQW), and a
  memory body citation rule (this task).
- Agent decision (2026-11-04, yolo): inbox-add warns, never refuses, and the 80-character hook rule is untouched. Why: a refusal would lose a lesson that has no source to name, and the hook is the compressed index, not the evidence. Alternatives: refuse a body without a citation (rejected: a lesson copied from a conversation may have no source to name, and a refusal loses it); a required `source:` front-matter key (rejected: a new field for every existing topic file to retrofit, when the body already holds the prose where a citation reads naturally).

## Tests that prove it

- tests/memory-inbox-add.test.mjs: the script as a child process with a temporary memory folder, over a topic body
  with a task id, one with a PR number, one with a run id, one with none (row added, exit 0, the warning on stderr),
  and a hook that still violates the hook rules (refused as before).

## Verified spec scope (2026-11-16)

The proposed implementation adds an advisory body-citation check in plugin/scripts/memory-inbox-add.mjs, which already returns and prints warnings. The topic and row validators are read-only inputs: keep capture refusals, locks, publication and hook/name validation unchanged. The write set includes the CLI regression, operator-doc assertion, docs/MEMORY.md and the new changelog.d/en-mw1d2umzqp9u.md fragment.

The task file itself is included for criterion marks and closure. Any implementation that needs other writes must
update this characterization from code evidence before using the expanded scope.

## Agent decisions

- Agent decision (2026-11-28, yolo): the write set gains `tests/fixtures/review-coverage-extra/docs.json`, one row routing `docs/MEMORY.md` to `tests/operator-docs.test.mjs`. Why: `tests/review-inventory.test.mjs` (R16, "every doc or brief a test reads by path selects that test") fails on the new docs assertion the spec lists without that row, so the characterization is updated from that evidence. Alternatives: drop the operator-doc assertion (rejected: the spec's write set names `tests/operator-docs.test.mjs`, and AC2 is then proven only by a grep); put the assertion in `tests/memory-inbox-add.test.mjs` instead (rejected: the same R16 rule then needs a row for that test, and a CLI test file is the wrong home for a prose check).
- Agent decision (2026-11-28, yolo): a repository path counts as cited when the body holds a slash-separated token with a file extension (for example `plugin/scripts/memory-inbox-add.mjs`); inbox-add does not check it against git. Why: the memory folder is its own repository and the lesson's repository is not known to the command, so a tracked-file check has nothing to ask. Alternatives: resolve the path against the main checkout (rejected: inbox-add runs under worker HOMEs and other clones, where the main checkout is not reliably reachable); require the path to exist on disk (rejected: a lesson may name a path that a later change renamed, and the warning is advisory).

