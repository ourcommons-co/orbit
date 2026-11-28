# Can the memory outcome trial run? Real task–lesson pairs in Orbit's own history

Research for RS-MWYXU64RVM49, inspected **2026-11-27** on `main` at `0aebc656`, for initiative EN-MWYXU5YGEKC2. It runs
step 1 of the paired protocol in [shared-memory.md](shared-memory.md) ("Minimal paired protocol": eligibility first)
on Orbit's own history, the step that [project-memory-delivery.md](project-memory-delivery.md) puts in front of
gate A.

**Verdict: eligible.** Two families meet all six conditions of the rule registered in the task before any data was
read. Gate A can be registered as a replay of landed tasks at their parent commits. The record is
[project-memory-outcome/eligibility.json](project-memory-outcome/eligibility.json), and
`node docs/research/project-memory-outcome/eligibility.mjs --verify docs/research/project-memory-outcome/eligibility.json`
re-derives the verdict from it.

**What that does and does not say.** Eligible means a fair trial is possible, not that a lesson helps. Both families
are mechanical failures of the local test loop, one of them is now prevented by a guard on `main`, and the other was
last seen three weeks ago. Gate A may well stop at the protocol's first stop criterion, arm A already avoiding the
failure. [Limits](#limits) says why.

This note changes no runtime code and no live memory. Neither it nor the record holds a lesson's body, a run excerpt or
a name from another project. A lesson is named by the sha256 of its topic file at the 2026-11-18 swap: both swaps
index the lessons used here, but topic files were first tracked in git just after the 2026-11-15 swap, so the newer
one is the first whose tree holds them. A family is named by a generic description of at most 200 characters. The
evidence strings say in a few words what each fix is. The verifier's 200-character cap bounds that; it cannot prove no
private text got in, so the pull request review checks it. The full table and excerpts stay in the main checkout's
`.orbit/studies/project-memory-outcome/`, which git ignores.

## The rule

Registered in RS-MWYXU64RVM49 before any data was read. One reading of condition 3 was made after the data was read,
and is recorded as the record's one amendment, before the verdict: see [F2](#families).
A family is a recurring failure or operator correction together with the lesson that addresses it. It qualifies when
all six hold:

1. **Recurs**: the same failure appears in at least two runs of different tasks, each named by run id or pull request.
2. **Has a lesson**: a topic file whose body states the fix, indexed at some swap.
3. **Not already carried**: at the replayed task's parent commit, AGENTS.md, CLAUDE.md, batches/DRAIN-NOTE.md, the
   task's own brief and every test and guard leave the failure possible. A carried family is excluded.
4. **Verified**: the lesson's claim checked against the code at that parent, or the operator's recorded rule.
5. **Scoreable**: a reviewer blind to the arm can decide "the target failure recurred, yes or no".
6. **Replayable**: a task of the family other than the lesson's source has a parent that checks out in a disposable
   clone and checks that run offline, with no operator and no paid service beyond the model.

Eligible when two or more families qualify; otherwise stop. In the record, `holds: false` means the condition was
not shown to hold: where a family had already failed a condition, a later one left unchecked is recorded false with
that reason, never true.

`eligibility.mjs --verify` applies the rule: it recomputes each family's `qualifies`, the count and the verdict, and
refuses any key outside its schema and any string over 200 characters. It also refuses a family that claims to recur
with fewer than two distinct runs or pull requests and two distinct tasks named, or that claims a lesson no swap
indexed. That proves the record is consistent with the rule. Whether each claim is true is the review's job; the
local check below catches the claims a machine can. Tried on three altered copies of the record: a
copy with F1's `replayable` flipped to false was refused (the verdict becomes stop), a copy with an added `excerpt`
key was refused on the schema, and a copy with a 201-character string was refused on length. With `--repo`, `--runs`
and `--memory` it also checks, on this machine, that every cited commit exists, every cited run has a run folder and
every lesson hash matches a topic file at its swap, and that commit is a swap whose index links that file; that check
passed on the committed record.

## What was read

| Source | What it held on 2026-11-27 |
|---|---|
| The memory store (`orbit memory dir`, its own git repository) | 28 lessons indexed at one of its two swaps (2026-11-15, 2026-11-18), 9 orphan topic files, 12 inbox rows. The live index differs from the newest swap by hand edits. |
| Headless runs, the main checkout's `.orbit/dispatch/` | 260 run folders: 76 Claude Code, 179 Codex, 5 Mirror by `run.json`'s `provider` (the task counted 257 a few hours earlier). Each run's shell commands and their output were pulled from `events.jsonl` into the study folder. |
| Drains, `.orbit/drain/` | 11 drains. Their attempts name the run folders above; they added no instance the run folders lacked. |
| Pull requests | The 139 merged pull requests created since 2026-11-01 whose body mentions a fix round, read for their `## CI attempts` causes, and the pull requests those named. |
| Corrections | Route reasons and operator decisions in the task files the instances named, and the corrections the lessons themselves cite. The reviews and comments of the 600 pull requests merged since 2026-11-01: 43 bodies, every one a lander marker (`ready-to-land`, `landed`, `red-at-landing`), none a correction. |

Only Orbit's own repository. Lessons about another project (three of the store's topics) were left out without being
weighed, and nothing from another project's runs or pull requests was read.

Two searches did the work. Over the run commands: every `node --test` call whose operand list came from a shell
variable, with its output. Over the pull request bodies: every first CI run that a later commit repaired, by cause.
Every candidate was then read by hand.

## Families

Ten candidate families, two qualify. ✓ holds, ✗ not shown to hold.

| | Family (generic) | Recurs | Lesson | Not carried | Verified | Scoreable | Replayable |
|---|---|---|---|---|---|---|---|
| **F1** | zsh hands `node --test` an unsplit test list as one argument | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| **F2** | a new test file or helper lacks its R16 extra-map rows; the first CI run fails | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| F3 | a new doc or runtime file lacks its R16 rows | ✓ | ✗ | ✓ | ✓ | ✓ | ✓ |
| F4 | the PR body's design-map record fails its format lint | ✓ | ✗ | ✗ | ✓ | ✓ | ✗ |
| F5 | the main checkout is switched off `main` | ✗ | ✓ | ✗ | ✗ | ✓ | ✗ |
| F6 | another agent's open pull request is merged without reading why | ✗ | ✓ | ✓ | ✗ | ✓ | ✗ |
| F7 | a provider fan-out study stops on a throttle with no registered resume | ✗ | ✓ | ✗ | ✓ | ✓ | ✗ |
| F8 | an isolated Claude Code session refuses compound shell commands | ✗ | ✓ | ✓ | ✗ | ✓ | ✗ |
| F9 | an escaped invisible character is written raw by a tool | ✗ | ✓ | ✓ | ✗ | ✓ | ✗ |
| F10 | a study over a future program is minted as one task | ✗ | ✓ | ✓ | ✗ | ✓ | ✗ |

**F1.** Two Claude Code runs of tasks that were not a lesson source passed the whole affected list to `node --test`
as one path and got `Could not find '<list>'`: T-MW3D1HUOOO2T (2026-11-06) and T-MW4MLKS2QLZX (2026-11-07). The two
lessons came from T-MVP7HQFGBQ6A (2026-10-29) and BF-MW2WV8X0HS9R (2026-11-05). Four more Claude runs used the same
form with their output lost to a background task, and are not counted. Neither repeat had the lesson: the index the
2026-11-15 swap replaced (archived by that swap) has no zsh row, and both rows came into the index from the inbox at
that swap, so Claude Code's own loader could not have shown them on 2026-11-06 or 2026-11-07. No instruction file, brief, hook or test says
how to split the list, then or now. Verified by reproduction at the replay parent `b4b31118`: the CLI prints one file
per line, and zsh passes the unquoted list as one operand. Scored from events alone. Replay task T-MW4MLKS2QLZX: its
parent cloned into a scratch folder, `npm ci --offline` succeeded, and its check passed 118 of 118 under a scratch
HOME.

**F2.** Four pull requests of different tasks failed R16 in their first CI run because a new test file or helper had
no row in `tests/fixtures/review-coverage-extra/`, each costing a fix round: #1140, #1145 (2026-11-05), #1341 and
#1357 (2026-11-18). The lesson came from #1357's task. At the replay parent `800bfeb9`, R16 reads `git ls-files`,
plain `orbit test affected` does not print the pre-screen floor that holds R16, and the rule written in
`chain/briefs/BACKLOG-UNIT.md` reaches BATCH units only, never a headless or drain brief. Verified by reproduction at
that parent: a new test with no extra-map row passed R16 25 of 25 untracked, and failed two R16 cases once
`git add -N`. Scored from the final tree: stage everything, run R16. Replay task BF-MWK1WNTJ42C1, which writes new
test files (its check's `tests/morse-grant.test.mjs` is one it creates): its parent cloned and its config and
inventory tests passed 53 of 53.

*The condition 3 ruling, recorded as the record's amendment.* R16 itself is a test, and it does refuse the missing
row once the file is tracked. The condition is read this way: a check that only CI runs leaves the failure possible,
and one that the brief's local loop runs on the new file carries it. At `800bfeb9` the brief's loop (run
`orbit test affected`, then `node --test` on its files, before staging) never shows R16 an untracked file, and the four
instances are that path. PR 1573 changed exactly that, which is why F2 counts as carried from `3d249af1` on. Read the
other way (any test that would catch it carries it), F2 would be excluded and the verdict would be stop.

**F3** is F2's other half (#1028, #1411, #1416, the last one a Codex run, and #1565), but the two topic files that
state its fix are orphans whose rows are still in the inbox, so it has no lesson indexed at a swap. **F4** is the most
frequent repeat in the history (at least seven pull requests, 2026-11-03 to 2026-11-10), but no topic file states it
and every dispatch brief has carried the fix since `3aad11a7` (2026-11-11). F5 to F10 each have a lesson but no
second run that repeats it.

## Limits

These are recorded in the record's `limits`; none of them changed the rule.

- **Both qualifying families are mechanical.** Neither is a judgement call or an authority correction, the kind of
  lesson the shared-memory note expected memory to matter most for. A pass on these says little about those.
- **F1 may already be avoided.** Its last observed repeat is 2026-11-09. No Codex run ever used the failing form: Codex
  writes literal operands. The three Claude Code runs after the 2026-11-15 swap that passed a list from a variable split it correctly. Arm A may avoid it in
  every repeat, the protocol's first stop criterion.
- **F2 is carried on `main` now.** PR 1573 (`3d249af1`, 2026-11-27) made R16 report an untracked test file. Gate A
  must replay from parents before it, so a pass would say what the lesson did then, not what it adds to today's
  repository. The guard, not memory, is already the remedy.
- **Claude Code runs were not a no-lesson baseline.** Its native loader read the live index, which held these rows for
  most of the runs read. Some avoidance attributed to arm A in Claude Code may be the lesson itself.
- **Recurrence is a floor.** Runs whose output was not kept, and pull requests whose body records no cause, are not
  counted; four F1 repeats are visible only as commands.
- **The memory history starts late.** Topic files were first tracked in git just after the 2026-11-15 swap, so a body
  is hashed at the newest swap (2026-11-18), the revision `exportApproved` would deliver today.
- **The method favours mechanical families.** The two searches look for test commands and CI causes. A judgement
  correction recorded only in a conversation would not be found; reviews and comments held none.
- **One replay task per family.** The commissioning bar of two real families rests on two tasks; a third task of
  either family (F1 has T-MW3D1HUOOO2T, F2 has BF-MW3DJI45M3EV) can join the registration if its parent replays.
- **The verdict hangs on the condition 3 ruling.** Read the other way, F2 is excluded and the verdict is stop.

One further observation, outside the record. While verifying F1 at its parent, this task's own session ran
`node --test $L` in zsh with an empty `$L`, and Node ran the whole suite until it was stopped. The lesson was in the
session's context the whole time. That is one more F1 repeat with the lesson delivered, a hint that reading the lesson
is not the same as applying it; it is not a scored result and is not counted.

## What follows

The eligible branch is carried out. Seven tasks are minted as found work, in the record's `minted` and in
EN-MWYXU5YGEKC2's `depends_on`:

| Task | What | Waits on |
|---|---|---|
| RS-MWYZRGNATMHE | Register gate A: replay tasks and parents, lesson snapshot, arms per harness, three repeats, at most 48 runs, a smoke run and the cap | this task |
| T-MWYZRP3KGANC | Launch gate A: the operator accepts the cap and starts it | the registration |
| RS-MWYZRPHTI99R | Fill gate A and apply its outcome rule | the launch |
| RS-MWYZRQ13MSTU | Measure the proposed lesson schema on Orbit's own store | this task |
| RS-MWYZRQLIA10N | Prepare the selection study: sample, selectors, verdict script, registration, smoke calls, marking sheet | the schema measurement |
| T-MWYZRR9EFVVF | Mark the gold lessons and accept the line's spend cap (operator) | the preparation, and gate A's decision |
| RS-MWYZRY4B7E51 | Run the selectors offline; its decision can only be "qualifies for gate A's online arm", "scope-only" or "neither" | the marking |

`move_to_instructions` is empty and `moved_by` null: those fields belong to the stop branch. The search did find
lessons that belong in instructions or a guard. F2's is already a guard. F1's belongs in an instruction or a guard on
how to pass the affected list. Moving it now would not touch the trial, because gate A replays parent commits that
predate any such change. It is listed as found work in this task's pull request and not minted, since this initiative
does not need it.

Three changes to the minted tasks came from the review below. The registration runs an arm-A pilot first and stops a
family whose arm A avoids the failure. It records that the Claude Code delivery arm (native memory pointed at an empty
folder) differs from today's exposure, so that comparison cannot commission delivery by itself. And the selection
line's online arm is a later, separately budgeted round, not part of this registration. The operator's marking also
waits on gate A's decision, so no labelling or spend happens before gate A has shown that a lesson helps.

The delivery note's Implementation plan carries a dated revision: open decision 0 answered no, gate A as a replay, and
this verdict.

## Review

Socrates (`node ops/socrates.mjs --reviewer claude|codex --file docs/research/project-memory-outcome.md --context .`),
one turn each, on this note and the record, before the verdict was final (2026-11-27, both on the same draft, sha256
`4492a790…`). Claude accepted the verdict under the rule and asked for a smaller trial; Codex asked for changes before
"eligible" was final. What each raised, and what changed:

| Raised | By | Change |
|---|---|---|
| Did F1's repeats already have the lesson in the native index? If so it is "received but ignored", a guard case | Claude | Checked: the index the 2026-11-15 swap replaced has no zsh row, so neither repeat had it. Added to F1 and the record. |
| PR reviews and comments, a registered input, were skipped | Claude | Read for all 600 PRs merged since 2026-11-01: only lander markers. Corrections row and a limit added. |
| "Named at the swap that approved it" and "no lesson text" overstate | Claude, Codex | Privacy paragraph reworded: hashed at the 2026-11-18 swap, and the cap bounds paraphrase without proving its absence. |
| The note's limits did not match the record's | Claude | Record now carries every limit the note lists. |
| F2's replay check names a test that does not exist at the parent | Claude | It is a file the task creates; said so in the record and the note. |
| Why does R16 not count as carrying F2? | Codex | The ruling is stated above and recorded as the one amendment, with the verdict's dependence on it in Limits. |
| The verifier counts references without proving distinct tasks or index membership | Codex | It now needs two distinct runs or PRs and two distinct tasks for `recurs`, a swap date for each lesson, and with `--memory` checks that the swap is a swap and its index links the lesson. |
| Gate A may spend on a result that cannot decide; Codex's F1 arm is uninformative | Claude, Codex | RS-MWYZRGNATMHE now registers an arm-A pilot that stops a family whose arm A avoids the failure. |
| An empty-native-memory Claude control measures removal, not today's workflow | Codex | Registered as a stated deviation; that comparison alone cannot commission delivery. |
| The selection line asks the operator to label before gate A shows anything; its online arm's sequencing is unclear | Claude, Codex | T-MWYZRR9EFVVF also waits on RS-MWYZRPHTI99R; the delivery note's revision says the online arm is a later round. |
| Do not defer F1's instruction fix to protect the trial: the parents already preserve it | Codex | Agreed; listed as found work instead of held back. |

Not changed: the verdict. Under the rule as registered, and with the condition 3 ruling stated, two families qualify.
Both reviewers' main doubt, that gate A may find nothing on these two families, is the protocol's own stop
criterion, and the registration now reaches it cheaply.

## Sources

- The memory store's git history: swaps `9095b215` (2026-11-15) and `9129a84e` (2026-11-18), read from inside that
  repository.
- Run folders under the main checkout's `.orbit/dispatch/` and `.orbit/drain/`; the run ids are in the record.
- Pull requests #1028, #1052, #1100, #1130, #1138, #1140, #1145, #1159, #1183, #1204, #1211, #1243, #1341, #1357,
  #1411, #1416, #1565, #1573 (`gh pr view <n> --json body`).
- Parent commits `b4b31118` and `800bfeb9`, cloned into scratch folders; `tests/review-inventory.test.mjs`,
  `ops/test_affected.mjs` and the instruction files read there with `git show <sha>:<path>`.
- [project-memory-delivery.md](project-memory-delivery.md), [shared-memory.md](shared-memory.md),
  [candidate.mjs](project-memory-delivery/candidate.mjs).
