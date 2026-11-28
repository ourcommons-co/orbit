# The lesson selection study: registration

RS-MWYZRQLIA10N, 2026-11-28. Line S of the delivery note ([project-memory-delivery.md](../project-memory-delivery.md),
"Selective injection", "Whether it is viable: the experiment"): everything the offline comparison of four lesson
selectors needs, short of the operator's gold marks. Nothing has been scored. The registration below is frozen before
any scored call. The only paid calls so far are the two smoke calls, on a task outside the sample.

The registration is [selection.json](selection.json), checked by [selection.mjs](selection.mjs). It names tasks by
backlog id and lessons by the sha256 of their body. Lesson names, hooks and bodies, the marking sheet and the
operator's marks stay in the main checkout's `.orbit/studies/project-memory-outcome/` (git-ignored by
`.git/info/exclude`), never in this repository.

The selection step this study measures is **proposed**: nothing in the launcher selects or injects lessons today.

## The sample

| | |
|---|---|
| Rule | each task whose first headless run on this machine started between the 2026-11-18 swap (`9129a84e`, 2026-11-18T10:20:04Z) and 2026-11-27T14:00:00Z, whose file on `main` is DONE and does not name this study's initiative EN-MWYXU5YGEKC2 |
| Population | 110 tasks (4 excluded as the initiative's own, 1 not done) |
| Draw | ordered by sha256 of `selection/1:` and the task id; the first 30 are the sample, the 31st (EN-MWYB7VFH1BHX) is the smoke item |
| Sample | 30 tasks, dispatched 2026-11-19 to 2026-11-27: 23 bugfix, 5 feature, 1 docs, 1 hook |
| Index revision at dispatch | `9129a84e` for every task: the last memory commit to touch `MEMORY.md` before each dispatch, which is the 2026-11-18 swap |
| Task text | the task file at the last `main` commit before the dispatch (`task_commit`) |

Each sampled task records its run id, its dispatch time, the index revision at its dispatch and that commit.
`--check-registration` refuses a task without its index revision. The initiative's own tasks are left out because
their text is about lessons and memory, so a judge would be scored partly on the study's own subject.

## The candidates

The 27 rows of the index at `9129a84e`, the revision `exportApproved` delivers. Each body is read at the swap, and
the 3 rows whose files were tracked only after it are read at memory head `edfabe37`, as the schema measurement did
([schema-measurement.md](schema-measurement.md)). The registration lists the 27 body hashes. `--run` refuses to start
if the candidates at the revision are not those.

## The four selectors

| Selector | Reads | Ranks and keeps |
|---|---|---|
| none | nothing: the agent gets the index only | injects nothing |
| scope-only | `applies.paths` and `applies.kinds` proposed by RS-MWYZRQ13MSTU, against the task's kind and its spec's write set; both must hold where set | the matching lessons in index order |
| Jev | through `createJevReranker` in `ops/design_map_jev.mjs`, on the project's door (TypeSafe direct, `jev-1.14.0`). The query is the task's kind, title, summary and write set; the passage is each lesson's name, hook and scope, no body. One request per lesson | by Noul, kept at Noul 0.5 or above |
| strong model | one isolated `claude -p --model opus` call a dispatch (no settings, tools, MCP servers or session), reading the task file, its criteria and write set, and every lesson's name, hook, scope and body | its own list of at most 5 codes, most needed first |

Every selector's picks are cut, in rank order, to the note's caps: at most 5 lessons and 6 KB of bodies. A lesson
that would pass 6 KB is skipped, never truncated. Jev is asked the design map's registered question unchanged
(`createJevReranker` pins it, and the registration pins its digest), so it answers a question written for design
guidance. That is a limit of this study, not a new question. Writing a lesson question would be a new rubric with
its own registration.

## The metrics

Per task and run, then averaged over the three runs and the sample:

| Metric | Definition |
|---|---|
| `recall_at_3`, `recall_at_5` | gold lessons among the first 3 or 5 kept picks, over the gold set; tasks with no gold lesson are left out |
| `precision` | gold lessons among the kept picks, over the picks; runs that keep nothing are left out |
| `bytes` | the kept picks' body bytes |
| `latency_ms` | the median over every call |
| `cost_usd` | per dispatch: Jev's billed input tokens at USD 0.042 a million (`lib/router/jev-meter.mjs`), the strong model's reported `total_cost_usd` |
| `agreement` | the mean pairwise Jaccard overlap of the three runs' kept picks |

## The decision rule

The note's rule, set before any run: adopt a judge only if, offline, it finds at least 80% of the gold lessons
within 5 picks and beats scope-only by 15 points of recall. If scope-only reaches the same recall, ship scope-only
and no judge. If neither beats the bare index, ship neither. Offline, the bare index injects nothing, so its recall
is 0. This registration reads "beats the bare index" with the same 15-point margin, and does not count any recall
above 0 as a win. `selection.mjs --verdict <results>` re-derives every metric from the per-run picks and the gold
marks, then prints exactly one line:

1. **qualifies for gate A's online arm**: the Jev or strong-model selector has `recall_at_5` ≥ 0.80 and is at
   least 0.15 above scope-only;
2. **scope-only**: otherwise, if scope-only's `recall_at_5` is at least 0.15 above none's;
3. **neither**: otherwise.

The online half of the rule (rediscovery steps, no loss of correctness, token overhead within 10%) is a later round of
gate A, with its own registration. This study can only qualify a selector for it.

Some results files cannot carry a verdict, and the script refuses them and prints none: a run ended inconclusive, a
missing or doubled run, a pick outside the candidates or over the caps, an unmarked task, requests over the ceiling,
or fewer than 10 tasks with a gold lesson. With fewer, a recall of 0.80 rests on too few tasks to read.

Every threshold is fixed here: 0.80 and 0.15 come from the note, and the 0.15 margin over none, Noul 0.5 and the
10-task floor come from this registration. `--check-registration` refuses a threshold whose source is anything else,
or one derived from a sampled task.

## Request ceiling, throttle and resume

| | Jev | Strong model |
|---|---|---|
| Planned calls | 30 tasks x 3 runs = 90, plus 1 resume re-send | the same, 91 |
| Requests a call | 27, one per lesson, at most 2 attempts each | 1 |
| Ceiling | 4914 requests | 91 requests |

The run goes run by run, then task by task, then selector by selector, so the three runs of a task are apart in time.
A provider stop (a throttle, a timeout, a Jev call that leaves a lesson unscored, a failed `claude -p` turn) ends that
call. There is **one registered resume**: after a 10-minute pause the stopped call is re-sent whole and its partial
answers are discarded. Its requests still count against the ceiling, and the second segment has what the first left
of the ceiling and the cap. A second stop ends the run **inconclusive**, with no verdict. Reaching the ceiling does
the same. This is the rule the Jev resume lesson asks a provider fan-out study to register up front.

## The smoke calls

One call per paid selector, on EN-MWYB7VFH1BHX, the 31st task in the draw and outside the sample, on 2026-11-27 at
14:21Z:

| Selector | Requests | Input tokens | Cost | Latency | Kept picks |
|---|---|---|---|---|---|
| Jev (`jev-1.14.0`, TypeSafe) | 27 | 16189 | USD 0.00068 | 389 ms | 0 |
| Strong model (`claude-opus-5-5`) | 1 | not reported | USD 0.19324 | 11231 ms | 5 |

Both ran the whole path the scored run uses: the sample file, the candidates at the revision, the selector and the
caps. Jev kept nothing at Noul 0.5 on this item, and the strong model used all 5 picks. This is one item outside
the sample, so no threshold was changed for it. It is a warning that Jev's recall may be low at the registered
threshold, and that the strong model may pick to the cap.

**Proposed spend cap: USD 35.30**, which is 2 x (USD 0.00068 + USD 0.19324) x 91 calls, rounded up to the cent.
Almost all of it is the strong model. The cap is the operator's to accept in T-MWYZRR9EFVVF. Until then nothing is
run on the sample.

## The marking sheet

`.orbit/studies/project-memory-outcome/selection-sheet.md` in the main checkout: the 27 candidates by code (L01 to
L27) with name, hook and scope, then one row for each of the 30 sampled tasks with an empty Gold column. The operator
writes the codes of the lessons each task needed, or `none`. The sheet shows no selector's picks. The registration
records its row count (30) and its sha256, so an edit to the sheet before marking shows.

## What the next tasks run

```sh
d=docs/research/project-memory-outcome
s="$(git rev-parse --path-format=absolute --git-common-dir)/../.orbit/studies/project-memory-outcome"
node $d/selection.mjs --check-registration $d/selection.json
# T-MWYZRR9EFVVF: after marking, read the marks back as lesson hashes (refuses an unmarked row)
node $d/selection.mjs --gold --study "$s" --memory "$(orbit memory dir)"
# RS-MWYZRY4B7E51: the scored run, which reads the marks first and runs nothing on an unmarked sheet, then the verdict
node $d/selection.mjs --run --study "$s" --memory "$(orbit memory dir)" --out "$s/selection-results.json"
node $d/selection.mjs --verdict "$s/selection-results.json"
```

`--run` puts the marks in the results file before its first call. If the file already exists, the run continues
from it, and the marks must be unchanged.

`--prepare`, `--smoke` and `--register` rebuilt this registration from the study files. They read the dispatch run
folders, the memory repository and `schema-proposals.json`, and `--prepare` rewrites the sheet, so the marking task
must not run them again.

## Agent decisions

- Agent decision (2026-11-28, yolo): the judges score every candidate on their own, and the three-tier pipeline is not
  compared as one selector. Why: the note's rule compares a judge with scope-only, which needs each measured alone.
  Alternatives: judge only the lessons scope-only left (rejected: then a judge's recall includes scope's picks and the
  15-point comparison is circular); run both forms (rejected: doubles the paid calls for an arm the rule does not use).
- Agent decision (2026-11-28, yolo): Jev reads a lesson's name, hook and scope, never its body. Why: the note's design
  gives Jev one line a lesson, and the operator's decision covers task text going to the hosted judge, not lesson
  bodies. Alternatives: send the body (rejected: lesson text to a third party that no decision covers); send the
  hook only (rejected: the note's tier 3 reads the scope too).
- Agent decision (2026-11-28, yolo): sample only tasks first dispatched after the 2026-11-18 swap. Why: every task then
  has the same 27 candidates, all with schema proposals for scope-only. Alternatives: include earlier tasks at the
  2026-11-15 index (rejected: rows dropped since then have no proposals, so scope-only could not read them); include
  tasks with an earlier run (rejected: none fell in the window, and the index at their first dispatch differs).
- Agent decision (2026-11-28, yolo): "beats the bare index" reads as the same 15-point margin over none. Why: the bare
  index injects nothing offline, so any recall above zero would beat it. Alternatives: any recall above zero (rejected:
  it ships a selector that finds almost nothing); a fixed recall floor such as 0.5 (rejected: a number the note never
  names).
- Agent decision (2026-11-28, yolo): the strong model is Claude Code headless with the `opus` alias, isolated as
  `ops/design_map_distill.mjs` isolates its extraction turns. Why: it is the strongest model this machine already
  drives and reports a cost for each call. Alternatives: Codex (rejected: metered in tokens with no per-call cost in its
  output); a direct API call (rejected: no key wired for it in Orbit).

## Limits

The registration's `limits` lists them: Jev's design-map question, the judges' different evidence, scope-only
reading proposed and not approved fields (5 of the 27 lessons carry one), one index revision across the sample, one
marker with no second reading, and the strong model's cost being the CLI's figure, not an invoice.

## Sources

- docs/research/project-memory-delivery.md: "Selective injection", "Implementation plan" (line S)
- docs/research/project-memory-outcome/schema-measurement.md and the proposals it left in the study folder
- `ops/design_map_jev.mjs` (`createJevReranker`, `jevSettings`, `QUESTION_SHA256`), `lib/gates/systemone-client.mjs`,
  `lib/router/jev-meter.mjs`
- The dispatch run folders on this machine, the memory repository at `9129a84e` and `edfabe37`, and `main` at
  `24642ced`
