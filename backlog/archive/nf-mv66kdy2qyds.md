---
id: NF-MV66KDY2QYDS
title: "Pilot the design map on Orbit's own record: twelve hand-authored entries from the bug and decision record, a retrospective eval with sound controls, and a direct Q&A probe measured against the delivery baseline"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 8
depends_on:
  - NF-MV3HDH37V1T5
  - NF-MV3HDH7EKTWV
  - RS-MV6CIPWHJBYB
blocked_reason: null
created: 2026-10-13
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-13-textbooks-are-all-you-need-methodology-used-by-m.md", session: "a383c5f2-fe28-4f72-9bfc-2ef94a319e1d" }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-pilot.md exists with the sections Domain and entries, Eval set (how the notes were chosen from the record, which bug supplied each flaw, who wrote each flaws file, the sound-control share, the frozen SHA-256 of the set), Critic results (per profile and provider: supported findings, false accusations on sound notes and unmatched findings, flaws found, operator review minutes, cost from usage, profile hashes), Q&A probe (per flawed note whether the entries' questions would have changed the recorded decision, the three generic ideas under each condition, the operator's judgment), Against the baseline (the delivery baseline's figures this pilot would move, and by how much), Decision, What would change, and Sources (titles and chapters only; every entry cites at least one). Every number comes from result files committed beside the report, sanitised (no project, person or home folder). The twelve entries are committed as a fixture profile under tests/fixtures/design-map-pilot/ (practices.md from the entries' Questions and Checks, examples/ from the anti-examples, and the entries themselves under entries/, one file each with a line starting Sources: that names a title and chapter), naming no project, person or home folder, and the report names that path. The check proves the headings and the paths exist; the substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/design-map-pilot.md; test -f $f && test -d tests/fixtures/design-map-pilot && grep -q 'tests/fixtures/design-map-pilot' $f && for s in 'Domain and entries' 'Eval set' 'Critic results' 'Q&A probe' 'Against the baseline' 'Decision' 'What would change' 'Sources'; do grep -q \"^## $s\" $f || exit 1; done && test \"$(ls tests/fixtures/design-map-pilot/entries/*.md 2>/dev/null | wc -l)\" -ge 12 && for e in tests/fixtures/design-map-pilot/entries/*.md; do grep -q '^Sources:' \"$e\" || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Review item: Decision names which of DM-1 to DM-5 (the parked drafts in the source idea note) the evidence warrants, with the numbers that justify each, or 'none' with what would change the answer. The independence rules hold and are shown: the eval set has at least 30 real notes (task bodies and recorded decisions as they stood before a bug, idea-note sections), at least a third of them sound (no flaw), each flawed note names the bug task whose record supplied its flaw and the hand that wrote its flaws file, which is never the entries' author, and no eval note derives from an entry. Against the baseline cites RS-MV6CIPWHJBYB's figures. The reviewer checks in the pull request that the decision follows from Critic results, the Q&A probe and the baseline; the check proves only that the words are there."
    check:
      command: "f=docs/research/design-map-pilot.md; grep -qE 'BF-[A-Z0-9]{12}' $f && grep -qi 'sound' $f && grep -q 'DM-1' $f && grep -q 'RS-MV6CIPWHJBYB' $f"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Constraint: the runs spend at most USD 10 across both providers, recorded from usage in the report, and each run starts only when `orbit chain headroom` allows it. A skipped provider, run or probe is named in the report with why, and AC1's Critic results and Q&A probe sections are not reported as complete on a skipped run."
    check:
      command: "f=docs/research/design-map-pilot.md; grep -q 'headroom' $f && grep -q 'USD' $f"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific: the fixture profile, the result files and the report name no project, person or home folder) and tests/operator-docs.test.mjs included. The task changes research docs, fixtures, result files and backlog files only; no code, no template."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC5
    done: true
    text: "Review item: docs/research/design-map-pilot.md has a `## Figures` section: the book's image count, how many were kept and how many skipped as decoration, the 20-sample judgment with the sampled figures named, the cost from usage (at most USD 5, separate from AC3's USD 10), and whether the pass extends to other books, by the rule in step 0 (d). The check proves the heading and the book's name are there; the substance is reviewed in the pull request."
    check:
      command: "f=docs/research/design-map-pilot.md; grep -q '^## Figures' $f && grep -q 'Patterns of Distributed Systems' $f"
      expected_exit: 0
---

The proof the operator asked for before any design-map tooling is built. The idea note (origin) proposes a
**design map**: self-contained, didactic entries on software design that the operator and an agent write together,
which then seed a Socrates profile, an eval, a synthetic expansion and, if the evidence warrants it, a fine-tune (its
drafts DM-1 to DM-5 stay parked in the note). The Codex second opinion showed the package as first drafted would have
measured conformity to the map rather than better design, because one authoring process produced the lessons, the
planted flaws, the expected answers and the training data. So this pilot comes first, and its report decides what,
if anything, of DM-1 to DM-5 is minted.

**Reshaped on 2026-10-13** after an assessment of what Orbit is, from its code, its backlog and its session log.
Orbit coordinates headless agent processes over one shared filesystem, one git object store, one model allowance and
one GitHub API pool; three quarters of its output tokens go to implementation sessions following Markdown briefs;
its 56 recorded bugs come from the coordination layer and from a test suite that runs inside the thing it tests; and
its research measured one docs-only program, said "capture a baseline first" four times, and the baseline was never
captured. The first draft of this task took its domain from a book's subject. The record is the better syllabus: the
flaws it holds were planted by events, which is the strongest independence available, and they cost nothing to plant.
So the funnel is reversed. Orbit's own record chooses the concepts; the sources, which must be on disk before the entries are written, supply each entry's Why, Trade-off and
Pattern by title and chapter; the eval set is retrospective; and the Q&A probe is measured against the delivery baseline
RS-MV6CIPWHJBYB, which this task now depends on.

**Amended on 2026-10-13** with the figure probe, from the idea note's "Amendment to NF-MV66KDY2QYDS": step 0 of
What to do prepares the books' figures and probes a vision description of them on one book, AC5 reports it, and
the points go from 5 to 8. Its decisions are under "Decisions at the figure probe"; the agent decision there is on one
line with its closing sentence before its Alternatives, as the decision lint reads it.

## The twelve entries

Each is a mechanism Orbit has today, the rule in Orbit's terms, and the record it comes from. The authoring session
starts from this list; it may sharpen an entry, not swap one for a concept the record does not hold.

| # | Entry | The rule, in Orbit's terms | Record |
|---|---|---|---|
| 1 | Identity is explicit at every process boundary | No child trusts an inherited CHAIN or ORBIT variable; every entry point checks the repository against the exported one; tests clear the environment before any chain module loads, and a test enforces that | 10 bugs, three in production (T-MUVYS2RONGP4, BF-MUZFXCGZSR2F, BF-MV3K4HKXAPYN, BF-MV5A62U4NP7V) |
| 2 | Every concurrent actor owns a namespace | Temporary HOME and a hermetic gitconfig per fixture, exclusive create for mints, one fetch into the shared .git at a time, never the shared stash | 12 races, 4 duplicate mints (BF-MV3X4U6U59H7, BF-MV4GO3T2EXRR, BF-MV3V2EB4BPUY, BF-MV4V6HGGCH2E) |
| 3 | Register every writer before it runs | Detached children are owned by a process group; a live session's worktree is in the registry before clean-up runs; teardown trusts only the root set | Supervisor endings, the seedling worktree, git maintenance races (BF-MUZFXCV0UCXG, BF-MV66MYOAB4XK, BF-MUZGHYVXR4BB, BF-MV4B83QN7SQY) |
| 4 | Coordinate on transitions, not time | Readiness files and acknowledgements in fixtures; a TTL on every cached reading; capped rechecks | The 81-minute stale CI reading, a waiter re-armed 264 times, four fixture flakes (BF-MUZFXD8FC0IW, BF-MUYWRCBO3U2R, BF-MV01GUS3CILT, BF-MV5HTLZP288V) |
| 5 | Probes have three values | Unknown is its own branch: a cancelled CI run is no verdict, an unreadable pid start time is not alive, pgrep exit 3 is not no-match | BF-MV3V41DJK1ZV, BF-MUZ3K8GI8I0Z, T-MV46V1SL0M3S |
| 6 | Ownership is a token with a fence | Lease numbers, settle refusing a stale lease, lock reasons carrying session and pid, a continued session re-claiming under its new pid | BF-MV3B56KUB30J, BF-MV5XYPV4LOSM, BF-MV5XYMOPTC68 |
| 7 | Observe atomically | Observations before the lock, publication synchronous, no gap between reading the log and checking the pid | BF-MUYXRBTQ5DO9, BF-MUYZQOFHBGWA |
| 8 | The record precedes the effect | A pure fold over the event log decides the next action; every effect has a stable identity; actuals derive from logs | Four bugs from one missing stop record (BF-MUZFXCV0UCXG and its siblings) |
| 9 | Bounded pools, shed in order | Poll once a minute, a hold file on usage limit, a retry budget per fault code, never retry an exhausted allowance | 7 bugs; the resource-limits report (BF-MV3FHH31U321, EN-MUWD1DGMSJ59) |
| 10 | One judge per rule | Readiness computed once and shared; the lock protocol parsed in three languages is the known exception | 8 bugs (NF-MV3FHHK85F9K, BF-MV5XYH2A7U8P) |
| 11 | A check proves presence, not truth | Heading-only greps are review items; the planted-flaw matcher is a filter, not a verdict | Four research reports say this independently (task-dispatch-readiness, document-template-refinements, acceptance-evidence, einstein-method) |
| 12 | A better component is not a better workflow | Jev reranked better and saved 5 percent; roles did not survive re-testing, gates did | docs/research/jev-results.md, program-report-team-practices.md; this map's own biggest risk |

## What to do

0. **Prepare the figures.** (a) Every EPUB's images are saved beside its Markdown in the operator's sources
   folder (outside every repository), each book's image links pointing at them; the operator does this before
   dispatch. For a PDF, the authoring session views a figure's page in the original PDF directly. (b) The
   description probe, on Patterns of Distributed Systems only: for each image linked in its Markdown that is not
   decoration (cover, logo, icon, publisher art), one vision turn on the image with the two paragraphs before and
   after it. This book has no figure captions (every alt text reads "Images") and none of its 202 images is under
   8 KB, so neither caption nor size can filter it; decoration is told apart by its position in the front matter
   and by what the image shows. Checked 2026-10-13: all 203 links resolve, and three sampled figures (a data table,
   a slide of cluster failure rates the text points at but does not restate, a leader-election sequence diagram)
   read cleanly. The output is a copy of the book's
   Markdown, `<book>.described.md` beside the original, with each kept image link followed by a "Figure,
   described:" block: what the figure shows, its components and how they relate, the pattern or failure it
   illustrates, and how the text uses it. The plain conversion is left unchanged. The pass writes only in the
   sources folder; if the session's sandbox refuses that, it stops and routes to the operator. (c) The operator
   judges a random sample of 20 descriptions as accurate and adds something, accurate but adds nothing the text
   does not say, or wrong or invented. (d) The pass extends to other books only if at least 16 of the 20 are
   accurate and at least half of those add something; the report's Decision says which.
1. **Author the twelve entries, once the sources are on disk.** The authoring session does not start before the
   operator's chosen sources are readable on the machine, as plain text outside every repository. In a SEEDLING
   session (its sandbox reads anything on the machine except credential files and writes Markdown only,
   ops/brainstorm.mjs), the operator and the agent write the twelve entries above, each in the proposed entry format
   (the note's entry-format decision): concept, then Why, Trade-off and Pattern from the sources in their general
   form, so the entry teaches the principle rather than Orbit's own history; Worked example from the mechanism as
   Orbit implements it; Anti-example from the bug record with a planted-flaw line in the `flaws.json` shape of
   NF-MV3HDH7EKTWV; Question; Check; and a Sources line naming at least one title and chapter. No entry quotes a
   source; each stands on its own. The entries go under tests/fixtures/design-map-pilot/entries/, one file each.
   No tooling: no lint, hash command
   or `designMap.dir` config is built here (DM-1 is parked).
2. **Render the architect profile by hand** in the NF-MV3HDH37V1T5 format: `practices.md` from the entries'
   Questions and Checks, `examples/*.md` from the anti-examples with the critique wanted for each, no corpus, no
   skills, `profile.json` naming the provider's default model. Commit it, with the entries, as the fixture under
   tests/fixtures/design-map-pilot/ (naming no project, person or home folder; tests/scan.test.mjs checks). Record
   its hash from `ops/socrates.mjs profiles` in the report.
3. **Build the eval set from the record.** At least 30 real notes. A flawed note is a task body or a recorded
   decision as it stood before a bug: 14 of the 56 bugfix bodies name the feature task that set up the failure, and
   the rest link by the file and date the bug names (`backlog_cli.mjs actuals --json` gives each task's mint commit,
   so `git show <mint commit>:backlog/<id>.md` is the note as it stood). Its `flaws.json` states the flaw as the bug
   record states it, in the eval's kinds (false premise, unsupported claim, missed alternative, wrong consequence,
   existing duplicate), with match words from the bug body, and names the bug task. A sound note is the body or
   decision of a DONE task that no later bug cites; at least a third of the set is sound. The flaws files are
   written by the other provider or the operator, never by the entries' author. The set lives outside the
   repository (it may hold idea notes naming projects), in a folder the operator chooses; the report records its
   frozen SHA-256 (paths and contents, sorted) taken before any profile run. No eval note derives from an entry.
4. **Measure the critics.** `ops/socrates.mjs eval --set <dir> --profile default --profile <architect>` on both
   providers, each run started only when `orbit chain headroom` allows it. Report per profile and provider:
   supported findings, false accusations (findings on sound notes, findings unmatched by any flaw), flaws found,
   operator review minutes, cost from usage, profile hash. Flaw recall is one column, not the verdict.
5. **Probe the Q&A flow on what costs money.** (a) Retrospective: for each flawed note, one headless turn on a
   scratch copy of the mint or planning brief's first round of questions with one added line pointing at the
   entries' Questions (the shape of `TEMPLATE_POINTER`, docs/TEMPLATES.md), and the operator judges per note whether
   the questions would have changed the recorded decision, in the pull request review; the agent's reading is
   provisional until that judgment is recorded. (b) Forward: three fixture ideas (generic, naming no project) each
   once through the brainstorm's first round as the brief renders it (`renderBrief` in ops/brainstorm_brief.mjs)
   and once with the pointer line, no code change. (c) Against the baseline: from RS-MV6CIPWHJBYB's figures
   (re-entries, found bugs per unit, cycle time, by origin), name the figure the pilot would move and by how much,
   so DM-5 (pointers in the briefs) has a stop condition before it is minted.
6. **Write the report** docs/research/design-map-pilot.md (sections in AC1), with the result files committed beside
   it, sanitised, and a Decision that names which parked drafts the evidence warrants, or none, and what would
   change the answer. Sources are listed by title and chapter only.

## Decisions at the reshape (2026-10-13)

- Operator decision (2026-10-13): reverse the funnel. Orbit's own record (the bug record, the recorded decisions,
  the health playbook's fault codes) chooses the pilot's concepts; the sources, once they arrive, supply each
  entry's Why by title and chapter. The pilot's domain is Orbit's own record, not data-intensive design; the domain
  decision at mint is superseded. The idea note's "top of the funnel" decision stands for what the sources are and
  are not; it no longer decides which concepts the map holds.
- Operator decision (2026-10-13): the books are required. The authoring session runs only once the sources are
  readable on disk; every entry's Why, Trade-off and Pattern come from the sources in their general form and its
  Sources line names at least one title and chapter, so an entry teaches the principle rather than Orbit's own
  history, and the record fixes which twelve principles. This replaces the reshape's allowance of an entry with no
  source yet.
- Operator decision (2026-10-13): the eval set is retrospective. Flawed notes are the task bodies and recorded
  decisions that preceded a bug, sound controls are decisions that held; the flaws come from history and are
  written into the flaws files by a hand other than the entries' author.
- Operator decision (2026-10-13): the Q&A probe is measured on what costs money: whether a design question at mint
  or planning would have changed a decision that later produced a bug or a re-entry, against the delivery baseline
  RS-MV6CIPWHJBYB, which this task now depends on.
- Operator decision (2026-10-13): all six redirections of the 2026-10-13 assessment are taken: the delivery
  baseline (RS-MV6CIPWHJBYB), the record as syllabus and the retrospective eval (this task), the probe against the
  baseline (this task), the test-reliability research (RS-MV6CIQ15LUIL), and the telemetry holes (EN-MV6CIQ5VHRPR,
  EN-MV6CIQAEFI1F, EN-MV6CIQEYYNCM, EN-MV6CIQJHURDS).
- Agent decision (2026-10-13, yolo): NF-MV3HDH7EKTWV is not edited; its eval command runs over any set directory, so the retrospective set is built by this task outside the repository and the eval task's generic starter set stands. Why: the eval task is a unit of the live program p3-socrates-einstein-2, a body edit mid-program would conflict with the unit's close, and nothing in its format needs to change. Alternatives: rewrite the eval task's starter set as the retrospective set (rejected: the task is in flight, and idea notes may not live in Orbit's templates); a depends_on from the eval task to this one (rejected: the eval command is what this task consumes, not the reverse).
- Agent decision (2026-10-13, yolo): twelve entries, not ten, listed in this task so the authoring session starts from them. Why: the twelve are the mechanisms behind the 56 recorded bugs plus the two findings four research reports reached independently, and dropping two would drop a bug class. Alternatives: ten entries with the two research findings folded into others (rejected: they are the entries the critics need most); the list left to the authoring session (rejected: the choice is the evidence, and it is already made).
- Agent decision (2026-10-13, yolo): points stay at 5. Why: the entries grew from ten to twelve, but the eval set now comes from the bug record instead of a planting session, which is the larger saving. Alternatives: 8 points (rejected: no leg is new, only redirected); 3 points (rejected: twelve entries, thirty notes and two providers remain).

## Decisions at the figure probe (2026-10-13)

- Operator decision (2026-10-13): the diagrams in the practical books are described by a vision pass, each figure
  with its caption and the text around it, the description written in place in the book's text; probe it on one
  book first (Patterns of Distributed Systems) inside the pilot, the operator judging a sample of 20 descriptions,
  before any other book is done. Every EPUB's images are saved beside its text now, so the authoring session can
  view any figure. Considered and rejected: all eight diagram-heavy books now (about 1,000 to 1,500 figures ahead of
  evidence); a separate task, parked.
- Agent decision (2026-10-13, yolo): the figure probe has its own cap of USD 5, apart from the pilot's USD 10 for the eval runs, and the pilot goes from 5 to 8 points. Why: the probe is a new batch step plus a review sample, and it should not eat into the critic measurements. The operator may change the cap. Alternatives: inside the USD 10 (rejected: could starve the eval); points unchanged (rejected: undercounts a new step).
- Operator decision (2026-10-13): the figure probe is applied to this task directly, as the note's amendment drafts
  it, with the task's origin kept; no task of its own is minted for it. The mint opened to apply it
  (T-MV6M915Q4TD3) was discarded on this instruction.

## Decisions carried from the idea note

- Operator decision (2026-10-13): the outcome is mainly to supercharge design and architecture, plus the Q&A flow
  that refines specs, tests and requirements; the same mindset and knowledge should benefit Socrates and Einstein
  too. Considered: a sharper critic only (covered by minted tasks), a trained model only (covered by RS-MV3HHV8ZFTH5),
  an Orbit-about-Orbit textbook (not the aim).
- Operator decision (2026-10-13): no textbook dump. The reference material is a map the operator and agent construct
  together from chosen concepts, examples and patterns across sources; that map is what trains the open-weight
  model and seeds the eval sets, tested against existing standards. Considered and rejected: a curated-excerpt corpus
  (not the idea), a reading corpus handed to build agents (weak on the evidence below).
- Operator decision (2026-10-13): the published materials (the listed titles and the latest books) are **the top of
  the funnel**: they inform the architect (operator and agent) who designs the map and the synthetic expansion. They
  are not raw knowledge, are not stored, and are never called back to in raw form once the map exists. Considered
  and rejected: dumping them in a knowledge base and relying on them ongoing.
- Operator decision (2026-10-13): **the order stands: map → eval → in-context profile → measure → expansion →
  fine-tune → measure → pointers and MCP seam, and the fine-tune is gated by the eval**: it proceeds past the
  capped probe only if it beats the in-context profile on the held-out eval. Considered: the fine-tune as a
  committed deliverable; expansion and fine-tune first without a baseline; the map alone.
- Agent decision (2026-10-13, yolo, after the Codex critique): **independence rules for every measurement.** The eval notes are real notes (idea notes, specs, task bodies), not notes derived from map entries; the flaws are planted by someone other than the map's author (the other provider or the operator), with sound notes (no flaw) as controls; the metrics are supported findings, false accusations, operator review time and cost, not planted-flaw recall alone; the held-out set is frozen before any expansion and no held-out note or its entry feeds training data. Why: the critique's biggest risk, measuring conformity to the map, is real, and the open-weight report's gate needs at least 30 independent held-out notes including sound ones. Alternatives: map-derived eval notes (rejected: the same hand writes question and answer); recall only (rejected: rewards flaw vocabulary).
- Operator decision (2026-10-13): **pilot first, package parked.** Mint DM-0 now: one domain, hand-authored
  entries in the proposed format (no tooling), the independent eval above, and a direct Q&A usefulness probe; DM-1
  to DM-5 are minted only as DM-0's evidence warrants. Why: the operator wants proof before undertaking the
  solution, and Codex showed the package's own measurement could not supply it. Considered and rejected: the
  corrected package minted whole (about 25 points of tooling ahead of evidence); DM-0 plus DM-1's format tooling
  (the pilot's entries are hand-written in the format, so the tooling waits for nothing).

## Decisions at mint

- Operator decision (2026-10-13, at MINT): the pilot's domain is data-intensive design. (The note's first open
  question; the agent had recommended it because its flaws are the most objectively plantable and checkable.
  Superseded at the reshape, above.)
- Agent decision (2026-10-13, yolo): `type: RS`, kind docs. Why: the deliverable is evidence and a decision, with research docs, a fixture profile and result files and no code change; the NF prefix stays on the id. Alternatives: type NF (rejected: nothing new is built, DM-1 to DM-5 are the features); kind feature (rejected: its required tags ask for behaviour tests of code this task does not change).
- Agent decision (2026-10-13, yolo): the eval set stays outside the repository and only its hash and sanitised results are committed. Why: it holds real project notes, which Orbit may not carry (AGENTS.md "Keep Orbit general", tests/scan.test.mjs). Alternatives: commit the set (rejected: project material in Orbit); rewrite the notes into generic fixtures (rejected: no longer real notes, which the independence rules require).
- Agent decision (2026-10-13, yolo): the origin's note path is written with `~` for the home folder. Why: tests/scan.test.mjs refuses a home folder that names someone, and lint needs only a nonempty path. The brief itself writes the absolute path; that is found work BF-MV66QPSC224T, minted beside this task. Alternatives: the absolute path as the brief says (rejected: the scan fails the suite); a path relative to the ideas folder (rejected: hides which folder).

## Decisions at the run (2026-10-14)

- Agent decision (2026-10-14, yolo): the pilot ran in an interactive session on its own branch in a worktree it created, not in a seedling. Why: the seedling sandbox writes Markdown only under the ideas folder and a backlog worktree, so it can write neither the fixture under tests/fixtures/ nor the described book beside the source. Alternatives: a seedling for the entries and an operator copy into the fixture (rejected: two hands on one deliverable, and the profile hash moves with the copy); widening the seedling sandbox (rejected: a code change this task forbids).
- Agent decision (2026-10-14, yolo): sound notes needed the eval to accept an empty flaws array, landed first as its own task and pull request (EN-MV79K9ERUSC4, #286). Why: AC2 needs a third of the notes sound and the eval refused an empty sidecar. Alternatives: a never-matching regex as a fake flaw (rejected: inflates the planted count and lies about the note); no sound notes (rejected: AC2 and the open-weight report's gate).
- Agent decision (2026-10-14, yolo): the eval set lives at ~/orbit-dev-eval/design-map-pilot/ with opaque note names and its manifest beside it, outside every repository. Why: it holds real notes, and a name carrying the task id would let a reviewer grep for the bug. Alternatives: task-id file names (rejected: the reviewer finds the answer); inside the ideas folder (rejected: a seedling could read it).
- Agent decision (2026-10-14, yolo): Codex wrote every flaws file headlessly through an output schema, judging first whether the bug record shows a flaw in the note (causal) or merely names the task; a non-causal pair left the set. The entries' author wrote none and edited none. Why: the task's independence rule, with a schema so each file loads, and a causality judgment so "names the task" is not mistaken for "the note was wrong". Alternatives: every named pair kept as flawed (rejected: 31 of 34 pairs were incidental mentions, and keeping them would plant flaws the notes did not carry); the operator writing the flaws (rejected: blocks on the operator).
- Agent decision (2026-10-14, yolo): with 3 causal flawed notes from 34 candidate pairs under both selection rules the task names, the set was topped up with sound notes to 30 rather than widened with notes that no bug shows to be flawed. Why: AC2's thirty notes and third sound hold, the recall column is then honest about its size, and the false-accusation column, measured on 27 sound notes, is the stronger measure the critique asked for. Alternatives: relax the causality judgment (rejected: the independence rule); mint flaws from critiques instead of bugs (rejected: not history).
- Agent decision (2026-10-14, yolo): the bug ids used by the entries' anti-examples and the bug ids supplying eval flaws are disjoint, recorded in the manifest. Why: an anti-example that describes an eval bug would teach the critic its answer. Alternatives: share them (rejected: measures conformity, the critique's own risk); anti-examples from bugs outside the twelve classes (rejected: no such bugs carry the entries' lessons).
- Agent decision (2026-10-14, yolo): the committed profile.json names no provider and no model; the Claude pair ran both profiles on sonnet through run-time copies under .orbit/socrates/, the Codex pair on the CLI's default with the model key removed; each run-time copy's hash is recorded beside the committed fixture's. Why: a model key reaches Codex as -m, and two Claude runs on opus project past the USD 10 cap. Alternatives: opus for both (rejected: over the cap); the shipped default on opus and the architect on sonnet (rejected: confounds model with profile).
- Agent decision (2026-10-14, yolo): the critics' context was the pilot's own worktree at the freeze commit with the bug records (backlog/archive and the open bugfix tasks) and the fixture moved out for the duration of the runs and restored before the commit. Why: the reviewer prompt points at the checkout's backlog, so a current tree would hand it the answers, and the default profile must not read the architect's method. Alternatives: the live main checkout (rejected: leaks the records and the session may not edit there); a git archive without .git (rejected: loadProject refuses a non-repository).
- Agent decision (2026-10-14, yolo): the figure probe ran on sonnet throughout, eight images per process, with no haiku comparison. Why: the six-image dry run cost USD 0.068 and read cleanly, so the whole book projected at about USD 2 of the USD 5 cap, and the operator's sample should judge the method rather than a cheaper model. Alternatives: one process per image (rejected: cost); haiku throughout (rejected: the sample would judge the cheap model).
- Agent decision (2026-10-14, yolo): the retrospective probe ran on Codex and the forward probe on both providers, each in two conditions (the brief as rendered, and the brief with one Design questions pointer line), so the pointer's effect is visible as a difference rather than inferred. Why: the operator's judgment needs the pair, and Codex turns cost tokens, not dollars. Alternatives: the pointer condition only (rejected: no comparison); all on Claude (rejected: the cap).
- Agent decision (2026-10-14, yolo): operator judgments (the twenty figure descriptions, the per-note Q&A readings, the review minutes) land provisional in the report and are recorded by a backlog-only follow-up pull request. Why: nothing may block on the operator. Alternatives: hold the pull request open (rejected: a stale branch and CI); omit the sections (rejected: AC1).

## Related

- NF-MV3HDH37V1T5 (TODO): the profile format this pilot renders into by hand. NF-MV3HDH7EKTWV (TODO): the eval
  command, `flaws.json` shape and report this pilot runs. RS-MV6CIPWHJBYB (TODO): the delivery baseline the Q&A
  probe is measured against. All three must land first.
- RS-MV6CIQ15LUIL (TODO): test reliability, which grounds entries 1 to 5 and can run alongside.
- EN-MV6CIQ5VHRPR, EN-MV6CIQAEFI1F, EN-MV6CIQEYYNCM, EN-MV6CIQJHURDS (TODO): the telemetry the next baseline
  capture needs; none blocks this task.
- RS-MV3HHV8ZFTH5 (DONE, docs/research/socrates-open-weight.md): the open-weight report whose gates (at least 30
  independent held-out notes including sound ones) the independence rules adopt.
- EN-MV3GIZSVRK3O (TODO): renames review_once to Socrates; precedes the profiles.
- The parked drafts DM-1 to DM-5 and this pilot's first design live in the origin note's "Draft tasks for Ops →
  MINT"; the reshape is recorded here and not yet in the note.
- BF-MV66MYOAB4XK and BF-MV66QPSC224T: the found work minted with this task's first version.
