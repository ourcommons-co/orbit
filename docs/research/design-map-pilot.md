# The design-map pilot: twelve entries from Orbit's own record, measured as a critic and as a questioner

Task NF-MV66KDY2QYDS. The idea note proposed a design map: self-contained, didactic entries on software design that
the operator and an agent author from published sources, which would then seed a critic profile, an eval, a
synthetic expansion and, if the evidence warranted it, a fine-tune (the parked drafts DM-1 to DM-5). The second
opinion on that note showed the package as first drafted would have measured conformity to the map rather than
better design, because one authoring process would have produced the lessons, the planted flaws, the expected answers
and the training data. So this pilot came first, under independence rules: the concepts were chosen by Orbit's own
bug and decision record, the sources supplied each entry's principle, the eval notes are real task notes as they
stood before a bug, the flaws were written by the other provider from the bug record, a third of the notes are sound
controls, and the Q&A probe is measured against the delivery baseline.

Every figure here traces to a result file committed beside this report under `docs/research/design-map-pilot/`, or
to `docs/research/delivery-baseline.json`. The operator's judgments (the twenty figure descriptions and the
per-note Q&A readings) are recorded in the pull request review; until they are, the sections that depend on them are
marked provisional.

## Domain and entries

The domain is the one Orbit's record holds: the coordination of several headless agent processes over one shared
machine, one git object store, one model allowance and one GitHub API pool. The record (56 bugfix tasks, the health
playbook's fault codes and four research reports) chose twelve mechanisms; the sources supplied the principle behind
each. The twelve entries are committed as a fixture profile under `tests/fixtures/design-map-pilot/`: `entries/`
(one file each: Concept, Why, Trade-off, Pattern, Worked example, Anti-example ending in a `flaw:` line in the eval's
sidecar shape, Question, Check, and a `Sources:` line naming titles and chapters), `practices.md` (the twelve
Questions, then the twelve Checks: the architect profile's method), `examples/` (each anti-example with the critique a
sound critic gives) and `profile.json` (no provider, no model; the example cap).

| # | Entry | Record it comes from | Sources (title and chapter) |
|---|---|---|---|
| 1 | Identity is explicit at every process boundary | the inherited-environment bugs (ten; three in production) | The Pragmatic Programmer, Topics 23 and 25; Software Engineering at Google, Ch. 11; Release It!, Ch. 5 |
| 2 | Every concurrent actor owns a namespace | twelve races and four duplicate mints in the shared checkout | The Pragmatic Programmer, Topics 34 and 35; Release It!, Ch. 5; Software Engineering at Google, Ch. 14 |
| 3 | Register every writer before it runs | supervisor endings, the seedling worktree, git maintenance races | Java Concurrency in Practice, Ch. 6 as printed (7 in the book); The Pragmatic Programmer, Topic 26; Patterns of Distributed Systems, Chs. 25 and 26 |
| 4 | Coordinate on transitions, not time | the stale CI reading, a waiter re-armed 264 times, four fixture flakes | Designing Data-Intensive Applications, Ch. 9; Patterns of Distributed Systems, Chs. 27 and 7; The Pragmatic Programmer, Topic 33 |
| 5 | Probes have three values | a cancelled run read as red, an unreadable pid, a search tool's error exit | Designing Data-Intensive Applications, Ch. 9; Release It!, Ch. 5; The Pragmatic Programmer, Topic 24; Patterns of Distributed Systems, Ch. 7 |
| 6 | Ownership is a token with a fence | stale leases, a continued session locked out, a stop with no live holder | Designing Data-Intensive Applications, Ch. 9; Patterns of Distributed Systems, Chs. 26 and 11 |
| 7 | Observe atomically | the log-then-pid race, a replacement admitted before the ending | Java Concurrency in Practice, Ch. 2; Designing Data-Intensive Applications, Ch. 8; Patterns of Distributed Systems, Ch. 13 |
| 8 | The record precedes the effect | four bugs from one missing stop record | Patterns of Distributed Systems, Chs. 3 and 15; Designing Data-Intensive Applications, Ch. 12; Software Architecture: The Hard Parts, Ch. 12 |
| 9 | Bounded pools, shed in order | seven bugs and the resource-limits report | Release It!, Chs. 4 and 5; Java Concurrency in Practice, Ch. 7 as printed (8 in the book); Patterns of Distributed Systems, Ch. 31 |
| 10 | One judge per rule | eight bugs; readiness judged in several places | The Pragmatic Programmer, Topic 9; A Philosophy of Software Design, Chs. 5 and 9; Clean Architecture, Ch. 13; Patterns of Distributed Systems, Ch. 25 |
| 11 | A check proves presence, not truth | four research reports, independently | Software Engineering at Google, Chs. 12 and 11; AI Engineering, Ch. 3; The Pragmatic Programmer, Topic 41 |
| 12 | A better component is not a better workflow | the retrieval decision; roles versus gates; this map's own risk | Head First Software Architecture, Ch. 3; Designing Data-Intensive Applications, Ch. 1; Software Architecture: The Hard Parts, Ch. 15; Tidy First?, Ch. 24; Software Engineering at Google, Ch. 7 |

Two conventions: chapter numbers are as printed in the converted text on disk, and where the conversion misnumbers
(Java Concurrency in Practice's text prints two chapters one lower than the book) the entry says so; no entry quotes
a source, and the entries name Orbit's own files and task ids in their worked examples and anti-examples, which the
scan allows.

The anti-examples draw on ten bug records (BF-MUZFXCGZSR2F, BF-MV3X4U6U59H7, BF-MV66MYOAB4XK, BF-MUZFXD8FC0IW, BF-MV3V41DJK1ZV, BF-MV5XYMOPTC68, BF-MUYXRBTQ5DO9, BF-MUZFXCV0UCXG, BF-MV3FHH31U321, BF-MV5XYH2A7U8P; entries 11 and 12 draw on research reports). Those ten bug ids are
excluded from the eval set's flaw sources, so no entry teaches the critic the answer to an eval note; the manifest
records both lists.

## Eval set

**How the notes were chosen.** From the backlog record as of the freeze commit. A flawed note is a task's file as it
stood at its mint commit (`git show <mint commit>:backlog/<id>.md`, the mint commits from `backlog_cli.mjs actuals
--json`) for a task that a later bugfix record names in its body: 22 such tasks, from 68 bug records. A sound note is
the file at mint of a DONE task that no bug record names, closed at least 48 hours before the freeze, drawn by a
seeded shuffle (seed 20261014) from a pool of 73: 12 were drawn, so the set began at 34 notes with 35 percent sound.
Notes carry opaque names (`n01.md` to `n34.md`); the manifest maps each to its task, mint commit and, for flawed
notes, the bug.

**Who wrote each flaws file.** Codex, headlessly, one turn per flawed note, with an output schema: given the note and
the bug record and nothing else, it judged whether the bug record shows a flaw in that note (causal) or merely names
the task; for a causal pair it wrote one to three flaws, each a one-sentence statement, a kind from the eval's five,
and one to three whole words from the bug record that a reviewer naming the flaw would use. A pair judged non-causal
was moved out of the set. The entries' author (Claude, this session) wrote no flaws file and edited none; sound notes'
sidecars are the literal empty array, which PR #286 made the eval accept. Of the 34 candidate pairs (22 by the first rule, 12 by the second, where the pull request that last touched a file the bug names landed the task), Codex judged 3 causal and 31 non-causal. Its one-sentence reasons and the flaws log are not committed; `design-map-pilot/eval-manifest.json` has no reason or causal field, so the individual pair judgments cannot be audited from that manifest. The three: a provenance design that overlooked home-relative note paths (one flaw, missed alternative); a program-boundary design with no way to proceed while a settled planning session kept its worktree lock (one flaw, missed alternative); and a brainstorm-mints-tasks design that omitted the backlog worktree's lock and sent the operator to a landing step that could not land (two flaws, missed alternative and false premise). Four planted flaws in all, each flaws file written by Codex and naming its bug: the provenance note's flaw from BF-MV66QPSC224T, the boundary note's from BF-MUYWRCBO3U2R, the brainstorm-mints note's two from BF-MV3B56KUB30J. The 31 rejections are themselves the pilot's first finding: a bug record that names a task is, 9 times in 10, an incidental mention (the task's pull request blocked a retry, the task shared a batch constraint, the bug was found while testing the task), not evidence that the task's note was wrong. Orbit's bugs are runtime coordination faults far more often than flaws in the notes that preceded them. So the set was topped up with sound notes rather than widened with pairs no bug shows to be flawed.

**The frozen set.** 30 notes, 3 flawed (4 planted flaws) and 27 sound (90 percent sound, above the third AC2 asks for), frozen before any profile run. The hash is a SHA-256 over the set's 60 regular files (every note and sidecar), sorted by path, each framed as the profile hasher frames a file: `8b06e4593a81b40dce722445a43f4c5b517fc5d3f566eee88cd8c4b0fd40560a` (`design-map-pilot/freeze.json`; per-file sums in `design-map-pilot/SHA256SUMS`). The eval refuses the report if a profile changes during a run, and the run records show both profiles' hashes unchanged before and after each run (`design-map-pilot/run-claude.json`, `run-codex.json`).

**The context the critics read.** Both providers reviewed each note with read access to a checkout of Orbit at the
freeze commit, from which the bug records (`backlog/archive/` and the open `backlog/bf-*.md`) and the pilot's own
fixture had been removed for the duration of the runs, so neither critic could read the answers or, for the default
profile, the architect's method. Research reports under `docs/research/` that mention some of the same bugs stayed;
this is not an airtight blind benchmark, as the Socrates docs say of any eval with checkout access.

## Critic results

`node ops/socrates.mjs eval --set <set> --profile default --profile architect --reviewer <provider> --context <checkout> --json`, once per provider, each run started after `orbit chain headroom` reported no block (Claude's five-hour window at 36 percent and its seven-day window at 39; Codex's seven-day window at 5; CI with 0 queued and 1 in progress; `design-map-pilot/costs.json`). The Claude pair ran both profiles on sonnet through run-time profile copies that add only a `model` key to the committed fixture; the Codex pair ran on the CLI's default model with that key removed. The committed fixture's hash is `7e1f0afc2786f5e13719c8f9b045bd0bec44f95970e2ba1f8646587b9bcea483`.

| Profile | Provider, model | Planted flaws found (matcher) | Sound notes | Findings on sound notes (false accusations) | Unmatched findings on flawed notes | Cost from usage | Run-time profile hash |
|---|---|---|---|---|---|---|---|
| default | Claude, sonnet | 0 of 4 | 27 | 191 (7.1 per note; min 5, max 11; none with 0) | 21 | USD 1.90 | 90db1795… |
| architect | Claude, sonnet | 0 of 4 | 27 | 186 (6.9 per note; min 4, max 10; none with 0) | 24 | USD 2.18 | 3573e33f… |
| default | Codex, CLI default | 1 of 4 (the landing-step false premise) | 27 | 135 (5.0 per note; every note exactly 5) | 14 | tokens: 6.36M input (4.83M cached), 46.8k output; no dollar price | a1b837fe… |
| architect | Codex, CLI default | 0 of 4 | 27 | 89 (3.3 per note; min 0, max 9; 5 notes with 0) | 13 | tokens: 5.37M input (4.17M cached), 34.5k output; no dollar price | 71ad37bd… |

Wall clock: the Claude run 1,183 s, the Codex run 3,629 s. Costs under the USD 10 cap for the critic runs and probes: USD 4.32 on Claude (the two profiles 4.08, the forward probe 0.24); Codex reports tokens only. Operator review minutes: not yet recorded (provisional). Full findings per note, matched and missed flaws, and usage per turn are in `design-map-pilot/critic-claude.md` and `critic-codex.md` (the eval's own reports) and the slimmed `critic-claude.json` and `critic-codex.json`.

**What the table shows, and what it does not.** Recall by the matcher is 0 of 4 for three runs and 1 of 4 for one, so the matcher's words settle little; its author (Codex, choosing words a reviewer would use) and the reviewers rarely used the same nouns. The false-accusation column is dominated by each reviewer's format rather than by the profile: the Claude reviewers made about seven findings on every note, sound or flawed, and the Codex default made exactly five on every note, so a sound note draws as many findings as a flawed one and the count carries no signal on its own. The one profile effect in that column is Codex's architect profile, which made a third fewer findings on sound notes and was the only run of the four to return no findings on a note (five times). The default profiles' dominant finding on every flawed note was that the proposal is already built: the notes are a week or more old, the context is today's checkout, and the default method's first question is whether the work exists. That is an artefact of a retrospective set read against the current code, and it displaces the design critique the eval was meant to measure; the architect profile, whose questions do not ask about duplication, was not displaced.

**Provisional reading of substance** (the entries' author's, not the operator's; a finding is "adjacent" when it raises the mechanism the planted flaw concerns without naming the flaw):

| Flawed note, planted flaw | Claude default | Claude architect | Codex default | Codex architect |
|---|---|---|---|---|
| provenance: home-relative note paths and the scan | none (already built) | none (asks whether the origin shape has one validator) | none (already built) | none |
| boundaries: a settled planning session keeping its worktree lock | none (already built) | adjacent: session ownership and resume across lanes; observation under STOP | adjacent: names the existing lease and settlement as the guard | adjacent: a serialised ownership check that preserves the live holder |
| brainstorm mints: the backlog worktree's lock and the guard | none (already built) | adjacent: the writable set defined in three places; the sibling clean-up bug | none | adjacent: the sibling clean-up bug; an unserialised collision check |
| brainstorm mints: the landing step that cannot land | none | none | matched (finding 3) | none |

On that reading the architect profile reaches the mechanism behind two of the three flawed notes on both providers and the default profile reaches none, but no run names a planted flaw except the one Codex default match. The operator's reading replaces this table when recorded.

## Q&A probe

**Retrospective, on Codex (5a).** For each flawed note, the mint brief was rendered in-process with the note's body as the operator's description and the model was asked, headlessly, for the first round of questions it would ask before writing criteria, in two conditions: A, the brief as it is; B, the brief with one added line in the kind-template pointer's shape, naming the entries' `practices.md` and asking the agent to put the questions there that apply. Outputs are in `design-map-pilot/qa-retro/` (`<note>-A.json`, `<note>-B.json`): seven or eight questions in condition A, ten in condition B, and condition B took about twice as long per turn (71 to 86 s against 36 to 55). The agent's provisional reading, per flawed note, of whether the questions would have surfaced the mechanism behind the recorded flaw; the operator's judgment replaces it when recorded:

| Flawed note, planted flaw | A: brief as it is | B: brief with the pointer |
|---|---|---|
| provenance: home-relative note paths and the scan | no: the questions concern what a decision is and how supersession is recorded | no: the questions concern session ownership, resume and provenance, not the path's form |
| boundaries: a settled planning session keeping its worktree lock | partial: one question asks what happens when another boundary occurs while the planning session is still re-planning, without asking who holds the worktree | yes: who owns the program files, worktree and state directory and where that ownership is registered; what rejects actions from a previous boundary owner after recovery |
| brainstorm mints: the backlog worktree's lock and the guard; the landing step | partial: how NOT LANDED presents the branch and whether a resumed brainstorm reuses the worktree, without asking whether it can land or who records the worktree's owner | yes: whether a live brainstorm keeps its worktree before its first edit with ownership registered where clean-up can see it; whether the launcher, edit hook, sandbox, clean-up and NOT LANDED share one record of permitted paths; whether success means NOT LANDED only locates the work |

So, provisionally, the pointer changes the first round from none of three to two of three; the third flaw (a path's form against a scan rule) is not a question any of the twelve entries asks. Condition B's first question on two notes was also the retrospective artefact: the model notices the task is already done in the checkout and asks whether it is reconstructing the original.

**Forward, on both providers (5b).** Three generic fixture ideas (a retry queue for failed webhook deliveries; a nightly report cache behind a dashboard; two background workers sharing one scratch folder; `design-map-pilot/qa-forward/ideas/`), each once through the brainstorm brief as `renderBrief` prints it with a backlog worktree, and once with the pointer line before the brief's "Before reacting to the idea" section, on Claude (sonnet, `--append-system-prompt-file`) and on Codex (brief as prompt): 12 turns, 9 to 10 questions each, Claude's six at USD 0.24 together. A keyword map over the twelve entries' themes (`qa-forward/summary.json`, a coarse signal) counts the run-and-theme pairs touched: Claude 26 without the pointer and 23 with it; Codex 23 and 27. By theme the pointer moved "presence versus truth" on Codex from 2 questions to 11, "fenced ownership" from 1 to 3 on Codex and 2 to 4 on Claude, and "registered writers" from 6 to 12 on Codex; on Claude it moved nothing by more than four. Reading the questions themselves: without the pointer both models already ask how a job is claimed, whether the upload is idempotent, what happens on a crash and who cleans the scratch folder; with the pointer Codex asks more often how a check would prove its claim and both ask more often for an ownership record or a lease. The pointer shifts emphasis inside a first round that already covers most of the map; it does not add a theme the brief's own questions lacked. Which of those shifts mattered is the operator's judgment, provisional.

**Against the baseline (5c).** See the next section.

## Against the baseline

The delivery baseline RS-MV6CIPWHJBYB (`docs/research/delivery-baseline.md` and `.json`) gives the figures a better first-round question would have to move: 12 of the 50 unit rows with a known task are named by a later bugfix record (7 of the 40 accepted logged units); 0.64 found items per logged unit; bugfix units at a median cycle of 41.8 minutes (7 accepted); first-pass share 0.80 by CI attempts; 1.20 CI attempts per pull request.

What this pilot can set against them is small, and the smallness is the result. The three causal bugs have no logged fix unit in the baseline rows (they were fixed before the logged window or in batch runs the rows know only by plan), so what they cost is unknown (`design-map-pilot/baseline-cost.json`). More to the point, the record holds 3 note-level flaws among the 56 bugs the pilot's syllabus came from: a question asked at mint can at most have prevented those 3, and "units named by a later bug" is mostly not a note problem but a runtime one. So the figure a mint-time pointer (DM-5) could move is bounded at about a twentieth of the bug record, and it should be measured prospectively: DM-5's stop condition, as a number, is that over the next program of at least 20 units the share of landed units later named by a bug falls from 7 in 40 by at least a third with the pointer in the brief, judged on the bugs' own records as this pilot judged its pairs; otherwise the pointer is not minted. The figures the speed work moves (gate, landing and suite minutes; retry delays) are in the baseline and are the ones that matter for cost; this pilot does not move them.

## Figures

The figure probe ran on one book, Patterns of Distributed Systems, before any other: 203 image links to 202 files in
its converted text, three of them front matter (skipped by position), 200 candidates. Each candidate was described
by one vision turn (a headless Claude process on sonnet reading the image and the two paragraphs before and after
it; eight images per process after a dry run of six that cost USD 0.068 and read cleanly), with a running total
that would have stopped at USD 4.50. All 200 were described; the model flagged none as decoration; no batch failed.
Cost from usage: USD 2.20 of the USD 5 cap, separate from the critic runs' cap. The output is the book's Markdown
copied line for line with a "Figure, described:" paragraph after each kept image link (what it shows, its
components and relations, the pattern or failure, how the text uses it), written beside the original in the sources
folder; the plain conversion is unchanged.

The 20-sample judgment: `design-map-pilot/figures.json` holds the seeded sample (seed 20261014, 20 of 200) with
each description, its line and chapter, and a `judgment` field the operator fills in the pull request review as
accurate-adds, accurate-only or wrong. Provisional until recorded. The rule in step 0(d) decides the extension:
the pass extends to the other seven diagram-heavy books only if at least 16 of the 20 are accurate and at least
half of those add something the text does not say.

## Decision

By the rules pre-registered before the runs (DM-2 if the architect profile adds supported findings on at least a tenth of the notes with no rise in false accusations on sound notes; DM-5 if the operator judges the questions would have changed at least a third of the flawed decisions and those bugs cost more than a unit per program; DM-1 only if DM-2 or DM-5; DM-3 and DM-4 not decidable by this pilot): **none** of DM-1 to DM-5 is warranted on this evidence.

- DM-2: the architect profile added no supported finding by the matcher on either provider (0 of 4 against 0 and 1); on Codex it lowered findings on sound notes from 135 to 89 and on Claude left them unchanged. The profile changes the kind of findings (question-keyed design concerns) and, on Codex, their number; it does not raise recall on this set, and this set's recall is measured on four flaws.
- DM-5: the operator's judgment of the retrospective questions is pending (provisional), and the cost side of the rule fails already: the record shows three note-level flaws among 56 bugs, with no logged fix cost, so no first-round question could have moved more than about a twentieth of the bug record.
- DM-1 follows DM-2 and DM-5. DM-3 and DM-4 are out of reach of a twelve-entry pilot by the rules.

What this pilot did establish: the record is a poor source of note-level flaws (the first finding); a retrospective set must be read against the code of its own time or the default method measures duplication, not design (the second); and the entries and the architect profile exist as a fixture that costs nothing to keep and runs for about USD 2 per 30 notes on sonnet. The operator wanted the design knowledge in hand for the program-speed work that follows; the twelve entries, their Sources lines (a reading list by lever) and the architect profile are that, independent of DM-1 to DM-5.

## What would change

1. An eval whose context is the checkout at each note's mint commit, so a note is read against the code of its day and "already built" cannot be a finding. This is a small tool change (a per-note `--context` or a `context_commit` in the manifest) and the single largest fix to the retrospective design; without it the default profile's numbers measure the wrong thing.
2. A flaw source beyond the bug record: planted flaws by the operator on fresh notes, as the task's first design had it, or a prospective set (the next program's mint notes, judged after the fact as this pilot judged its pairs). The record gave 3 flawed notes; recall needs at least ten to mean anything.
3. The operator's adjacency reading of the unmatched findings, which the matcher's words cannot give. On the provisional reading above the architect profile reaches the mechanism behind two of three flawed notes and the default none; if that holds under the operator's reading, DM-2's rule should count adjacent findings, and the answer may change.
4. Review minutes per profile. Codex's architect profile wrote a third fewer findings on sound notes; if the operator's minutes fall with the count, that is the profile's measurable gain, and it was not measured here.
5. DM-5 measured prospectively on the next program, by the stop condition stated under "Against the baseline".

## Sources

Titles and chapters only, as the entries cite them (chapter numbers as printed in the converted text on disk):

- Designing Data-Intensive Applications: Chapter 1 (Trade-Offs in Data Systems Architecture); Chapter 8 (Transactions); Chapter 9 (The Trouble with Distributed Systems); Chapter 12 (Stream Processing).
- Patterns of Distributed Systems: Chapter 3 (Write-Ahead Log); Chapter 7 (HeartBeat); Chapter 11 (Generation Clock); Chapter 13 (Singular Update Queue); Chapter 15 (Idempotent Receiver); Chapter 25 (Consistent Core); Chapter 26 (Lease); Chapter 27 (State Watch); Chapter 31 (Request Batch).
- Release It!: Chapter 4 (Stability Antipatterns: Unbalanced Capacities, Dogpile); Chapter 5 (Stability Patterns: Timeouts, Fail Fast, Bulkheads, Shed Load, Create Back Pressure, Governor).
- Java Concurrency in Practice: Chapter 2 (Thread Safety); Chapter 6 as printed, 7 in the book (Cancellation and Shutdown); Chapter 7 as printed, 8 in the book (Applying Thread Pools).
- The Pragmatic Programmer: Topic 9 (DRY); Topic 23 (Design by Contract); Topic 24 (Dead Programs Tell No Lies); Topic 25 (Assertive Programming); Topic 26 (How to Balance Resources); Topic 33 (Breaking Temporal Coupling); Topic 34 (Shared State Is Incorrect State); Topic 35 (Actors and Processes); Topic 41 (Test to Code).
- Software Engineering at Google: Chapter 7 (Measuring Engineering Productivity); Chapter 11 (Testing Overview); Chapter 12 (Unit Testing); Chapter 14 (Larger Testing).
- A Philosophy of Software Design: Chapter 5 (Information Hiding and Leakage); Chapter 9 (Better Together or Better Apart?).
- Clean Architecture: Chapter 13 (Component Cohesion).
- Software Architecture: The Hard Parts: Chapter 12 (Transactional Sagas); Chapter 15 (Build Your Own Trade-Off Analysis).
- Head First Software Architecture: Chapter 3 (The Two Laws of Software Architecture).
- Tidy First?: Chapter 24 (Economics: Time Value and Optionality).
- AI Engineering: Chapter 3 (Evaluation Methodology).
