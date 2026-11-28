# The proposed lesson schema, measured on Orbit's own memory store

RS-MWYZRQ13MSTU, 2026-11-27. Line M's first measurement from the delivery note
([project-memory-delivery.md](../project-memory-delivery.md), "A schema to investigate"): what the **proposed** lesson
fields would hold on Orbit's own store, and what proposing them costs. The schema stays proposed; nothing here changes
it, the validator or the store.

The record is [schema-measurement.json](schema-measurement.json), checked by
[schema-measurement.mjs](schema-measurement.mjs). It names each lesson by the sha256 of its body and carries, per
lesson, only whether each field got a value, the load tier and the status. The proposed values themselves, with the
lesson names and the reasons, are in the main checkout's `.orbit/studies/project-memory-outcome/` (git-ignored by
`.git/info/exclude`), never in the memory folder and never in this repository.

## What was measured

| Set | Lessons | Where the body was read |
|---|---|---|
| Indexed | 27 | the index at the 2026-11-18 swap (`9129a84e`), the revision `exportApproved` delivers; 3 rows name files tracked only after the swap, read at memory HEAD `edfabe37` |
| Orphan | 13 | topic files at memory HEAD linked by neither swap's index: the 9 RS-MWYXU64RVM49 found plus 4 queued on 2026-11-27 |

RS-MWYXU64RVM49 reported 28 indexed lessons; the index at the swap has 27 rows. The record says so under
`amendments`.

For each of the 40 lessons one pass proposed the seven fields by these rules, written before the pass and kept
beside the proposals:

| Field | Rule |
|---|---|
| `when` | the index row's hook (indexed) or the inbox row's hook (orphan), moved into the lesson |
| `applies.paths` | globs against a task's declared write set, only where the lesson applies to tasks writing named areas; otherwise none |
| `applies.kinds` | task kinds, only where the lesson is kind-specific; otherwise none |
| `load` | `always` where the row carries priority high or every dispatched task's loop meets the condition; `scoped` where `applies` is set; `judged` otherwise |
| `verified` | the latest date on which a reproduction, repeat use or state check confirmed the lesson, recorded in the body or in eligibility.json; capture alone does not count |
| `supersedes` | lessons this one replaces outright |
| `status` | `retired` where the repository (rules, docs, a guard or a landed fix) now carries what the lesson says; `superseded` where another lesson replaces it; `active` otherwise |

## What the fields would hold

| Field | Lessons with a value (of 40) | Note |
|---|---|---|
| `when` | 40 | every lesson has a hook today, in the index or the inbox; 11 hooks name a path, a command or an observable failure |
| `applies.paths` | 11 | most lessons trigger on a request, a symptom or a tool, not on a write set |
| `applies.kinds` | 4 | all four are research work, kind `docs` |
| `load` | 40 | always 7, scoped 11, judged 22 |
| `verified` | 9 | 8 after the check below; the other 31 have never been confirmed since capture |
| `supersedes` | 1 | one project note replaces an earlier one on the same programme |
| `status` | 40 | active 37, superseded 1, retired 2 |

**Retired or replaced: 3 of 40.** Two lessons are carried by the repository now: a rule the yolo rules and the
dispatch brief state, and a defect that landed as a fix with the directive in AGENTS.md. One project note is
superseded by its successor; the live store already deleted the file and swapped the index row by hand, which is the
`supersedes` field written without a schema. The other 37 stay active. Three R16 lessons looked carried by PR #1573,
which made R16 report untracked files, but plain `orbit test affected` still omits the floor that runs R16, so their
advice to run it locally stands.

**What this says for the selection study** (RS-MWYZRQLIA10N): a scope-only selector reading `applies.paths` sees
11 lessons and cannot see the other 29. Of the 7 lessons every task should load, 4 hold only in one harness or tool
(the isolated Claude Code shell, the zsh test list, an fzf PTY): the schema has no `applies.harness`.

## What proposing them cost

| Measure | Value |
|---|---|
| Lessons | 40 |
| Wall clock, first pass | 5.2 minutes (13:41:30Z to 13:46:39Z) |
| What the pass did | read each body once with its hook; 3 repository checks (R16 and the pre-screen floor, six task statuses, the docs' version rule); wrote the proposals file |
| Who | the dispatched Claude Code agent |

An operator approving each proposal, as the delivery note's backfill row asks, would add their reading time; this
number is the model's share only.

## The hand check

A second pass checked 13 lessons: every fourth lesson in population order, plus every lesson whose status is not
active or whose `supersedes` is not empty. For each it re-read the body and checked each path, task, commit and date
the first pass cited.

| Result | Count |
|---|---|
| Lessons in the sample | 13 |
| Field judgements (7 a lesson) | 91 |
| Fields agreed | 89 |
| Lessons where all seven fields agreed | 12 |

The two disagreements are on one reference lesson about an fzf PTY: the second pass found the menu code it concerns
in `ops/`, so `applies.paths` could name those files and `load` would be `scoped` rather than `judged`. One error was
found outside the sample while re-reading eligibility.json: a `verified` date rested on a reproduction made for a
test file, not the doc kind that lesson covers. After the check, `verified` holds for 8 lessons.

The second pass was the same agent minutes later, so this agreement is a ceiling, not an independent reading. The
delivery note's "check a sample by hand" wants the operator's reading; this record gives them the sample to start
from.

## Gaps the proposals exposed

- **No `applies.harness`.** Four lessons hold only in one harness or tool and would be loaded everywhere.
- **No expiry.** Two notes are bound to a date (a budget reset, a weekly activation); `verified` says when a note was
  last right, not when it stops being so.
- **No status for an unqualified capture.** Two notes say they await analysis or reproduction; `active` overstates
  them and `verified: null` is the only way to say it.
- **Two live lessons on one failure.** The two zsh test-list lessons give opposite advice on command substitution.
  A consolidation would merge them; `supersedes` can only say that one replaces the other.

## What stays as it is

- The memory topic validator, `plugin/scripts/memory-topic-validator.mjs`, is unchanged. New fields start as
  warnings only after the selection run says which pay (the delivery note's "Can agents fill the fields at capture?").
- `source` stays in the body, as EN-MW1D2UMZQP9U decided; this record proposes no `source` field.
- No topic file, index row or inbox row was written. The study folder holds the proposals; the memory folder holds
  nothing from this task.

## Reproducing the check

```sh
d=docs/research/project-memory-outcome
node $d/schema-measurement.mjs --verify $d/schema-measurement.json
# on the machine with the store: every hash is a topic file at the swap or memory head
node $d/schema-measurement.mjs --verify $d/schema-measurement.json --memory "$(orbit memory dir)"
# rebuild the record from the private study files
node $d/schema-measurement.mjs --build "$(git rev-parse --show-toplevel)/.orbit/studies/project-memory-outcome"
```

`--verify` refuses a key outside the schema, a string over 200 characters, a count that the lesson rows do not give,
a sample lesson that is not in the record, and proposal minutes that the stamps do not give.

## Limits

The record's `limits` carries them: the same-agent second pass, the time being the model's share, `verified` empty
for 31 lessons, `applies.paths` empty for 29, the three schema gaps and the zsh pair.

## Sources

- docs/research/project-memory-delivery.md, "Structure of a lesson" and "A schema to investigate"
- docs/research/project-memory-outcome.md and eligibility.json (RS-MWYXU64RVM49): the swaps, the 28 and 9, the
  reproductions cited for `verified`
- The memory store at swap `9129a84e` and HEAD `edfabe37`, read with `git show`; the live index and inbox for hooks
- Repository head `a06970a4`: ops/test_affected.mjs (`PRESCREEN_FLOOR`, plain `affected` omitting it),
  tests/review-inventory.test.mjs and PR #1573, AGENTS.md, docs/DRAIN.md, docs/OPS-MENU.md, `orbit yolo rules`,
  the backlog statuses of six tasks
