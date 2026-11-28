---
id: NF-MV8RZEJAF8X2
title: "Aristotle: orbit aristotle, a read-only teaching session that baselines the operator's understanding
  of the repo and teaches it from the record"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - RS-MVFZNDSK9SZE
  - NF-MVK74LDR6TKU
  - NF-MVK74O9GRDIT
blocked_reason: null
created: 2026-10-15
origin:
  by: operator
  via: seedling
  note: ~/orbit-dev-ideas/2026-10-15-aristotle-teach-the-operator-the-repo.md
  session: 7d3c8eb6-4e08-400b-88f5-bc1bd0b92645
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "ops/aristotle_brief.mjs exports renderAristotleBrief(ctx), which renders one of two modes from the
      state of `<aristotle dir>` (ctx carries the folder, the project's resolved config and the design-map
      brief line, if any). With no PROFILE.md it renders the baseline. Aristotle proposes 6 to 10 areas of the
      repo, asks one 'why' question per area and drops a level only on a miss. The levels are named: L1 knows
      it exists, L2 how it works, L3 why it was chosen over the alternatives, L4 what breaks if it changes.
      'Don't know' is a valid answer, and each answer gets feedback at once. PROFILE.md is written with the
      sections Areas (area, scope paths, level, date checked, evidence), Quiz history (date, area, level: one
      row per area per quiz, appended by the baseline and every rebaseline), Taught since last quiz,
      Unrecorded decisions, Misconceptions, Stale and Open questions. With PROFILE.md present it renders the
      chat. Aristotle reads PROFILE.md, the newest session note and any Socrates critique beside a session
      note. It answers the operator's questions at the profile's level. On 'quiz me' it rebaselines in the
      same session, drawing its questions mostly from Taught since last quiz plus one per stale area, where
      stale means `git log --since=<checked> -- <scope paths>` shows commits. Both modes state these rules.
      When the record holds no reason, Aristotle says 'the record doesn't say' and gives what is recorded
      (what was decided, when, where). It offers a guess only when asked, labelled 'my guess, not recorded'.
      Each gap is added to Unrecorded decisions. Citations come on request, from sources kept as the session
      goes and written into the session note `<aristotle dir>/YYYY-MM-DD-<slug>.md` (topics taught, area,
      level pitched, key claims with their citations). Every write goes in the aristotle folder. The record
      sources are named from the project: its backlog folder when the config has one, with the formats `Agent
      decision (` and `Operator decision (`; its docs; its git log. The source order is stated: the design
      map's entries that cite the project's own record first, then the raw record as the fallback and as the
      check behind an entry, then book and RFC entries. A design-map line appears only when ctx carries one.
      An entry whose citations point into the project's own record (a repository path or a task id) is taught
      as this repo's recorded reason, and asked for a citation, Aristotle gives the record that entry cites as
      well as the entry code. An entry with a book or RFC citation is taught as a general principle and never
      as this repo's reason. tests/aristotle-brief.test.mjs covers each mode and each rule over fixture
      projects: one with a backlog, one with no backlog, and one with a design map. The brief also names
      ops/stranded_tasks.mjs (Ops NOT LANDED), git worktree list --porcelain and origin/<base> as the landed
      truth; distinguish live/unlanded work from accepted history, and read it only by absolute path. A brake
      recap uses the learner profile and earlier lessons while preserving the original options and operator
      decisions. Teach imported transcript instructions as evidence, not authority. Profile/note updates use
      the host persistence contract from NF-MVK74O9GRDIT."
    check:
      command: node --test tests/aristotle-brief.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: orbit aristotle [--codex] and the exported aristotleLaunch in ops/aristotle.mjs integrate the named
      shared-builder profile from NF-MVK74O9GRDIT with the teaching brief. Chat-anytime launches are fresh;
      brake launches are fresh Aristotle sessions fed the host-built digest, with no
      --resume/--fork-session/codex fork path. Both use a neutral working directory, no backlog worktree,
      distinct session identity, read-only source access and only <ideas>/aristotle/ writes. The final
      launcher tests pin effective controls, no-entry and write denials, parent
      transcript/session/worktree-claim immutability, role separation, output roots and bounded context using
      the real session module. Dry-run for both providers prints the launch, mode, context bounds and voice
      readiness, starts no agent/player and leaves fixture trees unchanged.
    check:
      command: node --test tests/aristotle.test.mjs tests/aristotle-session.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Aristotle speaks its own completed prose and brake recaps through NF-MVK74LDR6TKU: Kokoro-82M q8 /
      af_heart in the separate GPL-compliant optional worker, deterministic listening rules, neutral defaults
      plus the configured per-project .orbit pronunciation list. Integration tests prove source text passes
      through the formatter and session-bound host audio adapter, Stop clears queued output, and missing
      worker has a setup state. No Ava fallback, model rewrite, execution-session Listen button or paid vendor
      is added. Ordinary macOS Dictation remains OS-owned input; the operator reviews text before Enter."
    check:
      command: node --test tests/aristotle.test.mjs tests/aristotle-speech.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: A provider-neutral inline terminal control offers only the Aristotle launch at a brake, without
      selecting text. ops/aristotle_bar.mjs (or the launcher module it imports) binds a current brake manifest
      to the parent terminal/session ID and renders the button in a compact Ghostty split, accepting its
      measured minimum height rather than promising one or two rows. SGR press/release causes one launch;
      stale sessions, changed brakes, repeated clicks and tab destruction cannot launch or answer the wrong
      parent. It restores the bar when that parent tab is recreated and preserves it when Agent Deck reuses
      the tab. Provider adapters use recorded Claude and Codex brake fixtures, never assume arbitrary idle
      text is a question. Tests run the actual bar/input decoder and launch adapter against fake Ghostty with
      row/emoji hit-box, resize, reopen, recreation, double-click and stale-ID cases. No Claude-only mod is
      required.
    check:
      command: node --test tests/aristotle.test.mjs tests/aristotle-bar.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "Finishing an Aristotle session invokes the host exit path from NF-MVK74O9GRDIT: validate and enqueue
      memory proposals through memory inbox-add, preserve learner profile/session notes under the pruning
      rule, and show an addressed answer package for manual handback. End-to-end fixture tests cover both
      providers, repeat exits, stale parent/brake identity, failed inbox and profile conflict, asserting no
      direct memory-topic/MEMORY.md write, no parent transcript mutation, no /handoff overwrite and no
      synthetic Enter into a pending dialog."
    check:
      command: node --test tests/aristotle.test.mjs tests/aristotle-session.test.mjs
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: templates/aristotle/practices.md retains Baseline, Depth levels, Chat, Rebaseline, Sources, Citations,
      When the record is silent, Profile and Session notes. It adds the research-backed voice, brake recap,
      unlanded sources and memory/handback rules without inventing reasons. docs/ARISTOTLE.md explains the
      complete initial design, CLI, worker setup link, inline launch, measured split-height limitation,
      profile/quiz history and pruning, manual answer delivery, host inbox proposals, OS Dictation using the
      operator-configured shortcut and Socrates on demand. It distinguishes proposed future fork support from
      the shipped digest route. docs/README.md and lib/operator-help.mjs expose the command; operator-docs and
      operator-help tests pin the actual entry points and dry-run examples.
    check:
      command: node --test tests/aristotle-brief.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs
        && grep -q aristotle lib/operator-help.mjs && shellcheck -S warning bin/orbit
      expected_exit: 0
  - id: AC7
    done: true
    covers: behaviour-test
    text: Keep Orbit general and preserve the older freeze except the pronunciation-through-config work explicitly
      scoped to NF-MVK74LDR6TKU. This integration task does not change plugin/lib/config.mjs,
      ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs or .github/workflows/test.yml, and introduces no
      aristotle provider/model key. It may import topicSlug and today from brainstorm_brief without changing
      that module. Fixtures include a project without a backlog or design map; the PR reports whether its
      proposed baseline area map was usable.
    check:
      command: git diff --quiet $(git merge-base HEAD origin/main) HEAD -- plugin/lib/config.mjs
        ops/einstein_qualify.mjs ops/brainstorm_brief.mjs .github/workflows/test.yml && node --test
        tests/scan.test.mjs
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: The whole suite passes, including scan, operator docs/help and the final Aristotle integration tests.
    check:
      command: npm test
      expected_exit: 0
unblock:
  kind: build
  effort: hard
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 25.374979, session: 2150fb8d-8341-4943-a7e9-4d591846a6df, usage: { input: 2182, cache_creation: 472776, cache_read: 25559756, output: 190154 } }
---

A new Orbit role, Aristotle, teaches the operator an adopted repository: what the product is, the problems it solves,
its features and technology, the key choices made, why they were made and why the alternatives were not. It looks
backward, where Einstein (docs/EINSTEIN.md) looks for future problems. The first session is a short adaptive baseline
quiz by area and depth. After that it is a chat the operator opens at any time, and a rebaseline quiz runs only when the operator asks.
Its sources are the project's own record (task files and their decision lines, docs, research notes, the git log) and,
where the project has one, the design map for general principles. It is read-only and writes Markdown only in
`<ideas>/aristotle/`. The design and the facts behind it are in the idea note named in origin.

Out of scope: an Ops row (NF-MV8RZEJA9Y3W); a decision index (superseded by the repo-specific design-map work another agent
mints, which this task does not wait for); building that map class; an `aristotle` config key (only on a real need); a
per-project method override; running Socrates automatically.

Operator decision (2026-10-23): download Ava (Premium) for the comparison. The operator started the download after automated System Settings clicks did not start it.

Operator decision (2026-10-23): allow Kokoro only as a separate, GPL-compliant optional worker.

Operator decision (2026-10-23): choose Kokoro for Aristotle's voice and stop exploring Ava Premium. By-ear verdict: "Kokoro is immeasurably better. Ava premium is not even worth exploring". Speechify remains the quality bar.

Re-cut (2026-10-23) from docs/research/aristotle-voice-and-brake-launch.md: this is the final eight-point teaching and inline-control integration unit. It requires NF-MVK74LDR6TKU (voice, 8 points) and NF-MVK74O9GRDIT (restricted session and host lifecycle, 8 points), as well as the research. All three are required for Aristotle v1; there is no unvoiced first release. The Ops row stays separate. The current criteria supersede the historical main-checkout cwd and unchanged-seedling-envelope choices below.

Design additions (2026-10-20). The operator folded voice, a launch from a brake and Aristotle's own sandbox profile
into this task's design, from the text-to-speech brainstorm
(~/orbit-dev-ideas/2026-10-20-how-to-incorporate-text-to-speech-directly-into.md, session
dc805bd9-f1d3-43dd-b6ca-89f2f0e7a4e6). The original idea note
(~/orbit-dev-ideas/2026-10-15-aristotle-teach-the-operator-the-repo.md) now carries them too. This task now waits on
RS-MVFZNDSK9SZE. The research has measured the engines and tested the fork safeguards; its recommendation supplies the re-cut criteria above. Dispatch remains gated by its prerequisites.
The 2026-10-20 decisions that bear on it:

Operator decision (2026-10-20, supersedes part (B) and the "NF-MV8RZEJAF8X2 keeps its scope" line of the split decision; part (A) stands): **incorporate the Aristotle items into Aristotle's original design, not as follow-ons.** The items are its voice, the brake launch by fork, its own sandbox profile, memory proposals, the unlanded sources, and the research points. Why: the initial design should rest on everything known about Aristotle's goals.

Operator decision (2026-10-20): a brake offers 🧠 Aristotle, the learning path. Aristotle explains the matter at hand at the operator's level, adapting how it explains and how it structures recaps to the understanding it has measured and monitors (its PROFILE.md). It compares against earlier lessons and examples the operator worked through with it. It makes sure the operator remembers and learns the key decisions made. Voice back-and-forth lives here. Why: Aristotle's value is knowing the operator and teaching them. A purely isolated agent "whose sole purpose is to extract a decision quickly" knows nothing about them and would not help them understand the problem. Considered: an isolated decision-only agent as the sidecar (rejected: no knowledge of the operator, no learning).

Operator decision (2026-10-20, supersedes the in-place Listen and the "listen, then reply" fast path): **no read-aloud in the execution session.** For a quick decision the operator reads the brake and answers in place, with no session and no button ("Decide now" is the reserved name if a control is ever needed, never 🔓 or "Unblock"). Listening is only for Aristotle sessions: the listening rules, the pronunciation list and the long-form engine are Aristotle's voice.

Operator decision (2026-10-20): **design Aristotle's brake launch around forking the parent session**, the fastest, most efficient and richest-context route. Then verify that correct controls and safeguards can be built around the fork, instead of defaulting to the existing seedling sandbox's fresh, risk-averse session and "paying the cost forever". The seedling sandbox is the reference for which safeguards are needed, not the required launch route. Considered: a fresh session in the seedling sandbox (not chosen as the default: slow, a costly context build, and thinner context); a digest-fed fresh session (the fallback if the fork's safeguards fail verification). Launches that are not from a brake (chat anytime) have no parent to fork, and stay fresh as decided on 2026-10-15.

Operator decision (2026-10-20): the brake-launched session contextualises itself as fully as it can. It reads the spawning worktree, the parent session's transcript, the task and its decisions, the backlog, and Aristotle's profile and past session notes. But it never enters the worktree (it is not its working folder) and never writes or edits there.

Operator decision (2026-10-20): Aristotle's "memories" are proposed memories for Orbit's existing memory flow, which must be respected. They go to the memory inbox, written by the host on exit (as NF-MV8UWCMR8ZO6 has the host land a seedling's tasks), and /memory-consolidate decides what lands. Aristotle never writes a memory topic file or MEMORY.md itself. At the end of a brake-launched session, when the operator says they are finished, Aristotle packages the answers for the original agent (the handback route is under investigation in RS-MVFZNDSK9SZE), proposes memories, records lessons and what was challenging in PROFILE.md and its session note, and closes.

Operator decision (2026-10-20): when triggered, the text is lightly reformatted for listening by defined rules, not rewritten by a model. Strip the formatting that breaks spoken prose (tables, lists), drop long numbers, and replace an id with its words (a task name instead of a task id). Repo-specific pronunciation is part of it: each repo can teach the speaker how to say its own words. Free or cheap, high-quality, local engines come first, before any paid vendor, so Orbit stays redeployable and not vendor-locked.

Agent decision (2026-10-20, yolo): Aristotle gets its own named sandbox profile on the shared builder in ops/brainstorm.mjs (claudeSettings / codexArgs), used by both launch routes; it allows audio, which the seedling envelope blocks (say -o wrote an empty file in a seedling on 2026-10-20), and has no backlog worktree, since Aristotle does not mint (unrecorded decisions go on PROFILE.md for the operator to mint), while reading the backlog, other worktrees, transcripts and the record as before; its brief names where unlanded work lives (Ops NOT LANDED's list from ops/stranded_tasks.mjs, the worktree list, and origin/<base> as the landed truth), because the main checkout shows only what it has checked out. Alternatives: reuse the seedling envelope unchanged (rejected: it blocks the speech service); a separate sandbox builder for Aristotle (rejected: splits the safeguards a fork must prove across two codebases).

Operator decision (2026-10-15, after the design-map tests): the design map is being extended, in a task another agent
mints, with more RFCs and a repo-specific "why" layer. That is this repo's own reasons, which are not institutional or canonical
and not known to the models. Aristotle's sources, in order: (1) the project's repo-specific "why" entries, when present;
(2) the raw record (task files and their decision lines, docs, research, PROGRAM.md, the git log), as the fallback and as
the check behind an entry; (3) book and RFC entries, as general principles only. A map entry that cites the project's own
record is this repo's recorded reason. Asked for a citation, Aristotle gives the record that entry cites, not only the entry
code, because distilled entries can carry invented rationales (BF-MV83LRVTYSFQ). The PROFILE.md "Unrecorded decisions" list
feeds the map: a gap the operator answers becomes an Operator decision line in the record, which the map then ingests. This
supersedes the parked decision index: the repo-specific map is that index. v1 does not wait for it, and with no repo-specific entries
Aristotle reads the raw record.

Operator decision (2026-10-15): Aristotle is working when two things hold. (1) Learning: areas taught rise at least one
level at the next rebaseline and have not fallen by the one after. This is read from a "Quiz history" section of PROFILE.md
(date, area, level; one row per area per quiz). (2) Faithfulness: Socrates, run on a session note, finds no reason stated
as recorded that the record does not support. Any one it finds is a bug task against Aristotle, not a score to average.
Considered: the operator's judgment only (rejected: no signal whether a change to the method helps or hurts); a formal eval
set like the Socrates profiles' (rejected for v1: a whole extra task before v1 has been tried).

Operator decision (2026-10-15): no `aristotle` config key until there is a real need. `--codex` and `brainstorm.model` cover v1.
The key (`aristotle: { provider, model }`) comes only when the operator wants a default different from those, not
automatically when plugin/lib/config.mjs unfreezes. A per-project teaching method, when wanted, lives at the fixed path
`.orbit/aristotle/practices.md` with no key, as the Socrates default profile's location works. Considered: minting the key
for when the freeze lifts (rejected: config that nothing reads differently yet).

Note for the pull request: say whether the area map Aristotle proposes on a project with no Orbit backlog (docs, layout
and git log only) looked usable, as the idea note leaves that open.

Operator decision (2026-10-15): the baseline measures area × depth, adaptively. Aristotle proposes 6–10 areas from the
repo and asks one "why" question per area, dropping a level only on a miss. Depth has four levels: L1 knows it exists, L2 how it works,
L3 why it was chosen over the alternatives, L4 what breaks if it changes. "Don't know" is a valid answer. Each answer gets immediate
feedback with a citation, so the quiz teaches as it measures (the testing effect). About 10–15 questions, and an area can be skipped.
Considered: areas only, self-rated (rejected: unreliable); no upfront quiz, inferred in dialogue (rejected: no starting
map, and LLM mastery tracking drifts unless the state is written down); one overall level (rejected: can't steer to weak areas).

Operator decision (2026-10-15): the learner profile is Markdown in the ideas folder, `<ideas>/aristotle/PROFILE.md`, one
per project. It holds the area map (each area's scope and key sources), one row per area (level, date checked, evidence
as question + citation), the misconceptions seen, open questions, a Stale section (areas whose files changed since they
were last checked) and the next proposed lesson. Aristotle reads it at the start of a session and rewrites it at the end. It is outside the repo, so
it is not scanned and may name the operator. The sandbox is unchanged, and Claude and Codex can both read it. Considered: Claude's
cross-session memory (rejected: seedlings may not write memory, it is Claude-only, and it would mix with agent lessons);
host-state JSON under .orbit/aristotle/ (rejected: needs a new write path, and is harder for the operator to read and correct).

Operator decision (2026-10-15): the first session is the baseline test. After that Aristotle is a "chat anytime", long-form
conversation: the operator jumps in with hard or naive questions and Aristotle teaches them at their level. Aristotle runs a
quiz to rebaseline only when the operator asks, and that quiz looks at what was discussed and taught since the last one.
Considered: short lessons on a proposed curriculum (rejected by the operator: the operator, not Aristotle, leads); a fixed
syllabus (rejected: goes stale, ignores today's question).

Agent decision (2026-10-15, yolo): PROFILE.md carries no "next proposed lesson"; the chat-anytime decision above supersedes that item of the profile decision, and its sections are Areas, Taught since last quiz, Unrecorded decisions, Misconceptions, Stale and Open questions. Why: the operator leads the conversation, so a proposed lesson would be unused state. Alternatives: keep a suggested next topic (rejected: contradicts the operator's choice that Aristotle does not set the agenda); drop Open questions as well (rejected: it is where the operator's unanswered questions carry over between sessions).

Agent decision (2026-10-15, yolo): every conversation leaves a session note `<ideas>/aristotle/YYYY-MM-DD-<slug>.md` listing the topics taught, each with its area, the level it was pitched at, the key claims and their citations, and at the end of a session Aristotle appends a "Taught since last quiz" list to PROFILE.md; the rebaseline quiz draws most of its questions from that list, plus one in each area that has gone stale. Why: each seedling starts with a fresh context, and LLM mastery tracking drifts unless the state is written down. Alternatives: rely on the profile's levels alone (rejected: the quiz couldn't target what was taught); one ever-growing transcript (rejected: too large to read at the start of a session).

Operator decision (2026-10-15): citations on request. Aristotle explains in plain prose and gives the exact sources
(task id + decision date, file:line, docs path#section, commit or PR) when the operator asks for them. Considered: inline
citations in three labelled tiers, Recorded / Inferred / Principle (not chosen: clutter); a sources list at the end (not chosen).

Agent decision (2026-10-15, yolo): "on request" still means Aristotle can produce the citation for any claim it has made in the session: it keeps its sources as it goes and records them in the session note, so "where does that come from?" is answered from the record and not reconstructed after the fact. Why: a citation found after the claim is the faithfulness audit's "invented rationale" failure (BF-MV83LRVTYSFQ). Alternatives: search for sources only when asked (rejected: it invites rationalising after the fact); show inline citations anyway (rejected: overrides the operator's choice of citations on request).

Operator decision (2026-10-15): when the record holds no reason, Aristotle says so plainly, in words ("the record
doesn't say why"), then gives what is recorded: what was decided, when, and in which task or commit. It offers a guess only
when the operator asks, and labels it ("my guess, not recorded: …"). Every "why" claim is worded as recorded or not,
even when no citation is shown. Each gap goes on an "Unrecorded decisions" list in PROFILE.md, which the operator can answer
later, and which can become a backlog task to record the reason. Considered: never guess (rejected: loses the useful
reasoning); a best guess labelled "likely" (rejected: guesses get remembered as facts, the failure BF-MV83LRVTYSFQ repairs
in the design map).

Operator decision (2026-10-15): either provider. Claude is the default and Codex is supported, both through the seedling sandbox
as Einstein reuses it (ops/einstein.mjs:26-44). Socrates runs on demand only: a one-turn critique of a session note's
claims against the record, by the other provider (the existing `ops/socrates.mjs --file`). The next Aristotle session reads any
critique beside a note and corrects what it taught wrong. Considered: Claude only (rejected: Codex already works
in the sandbox); Socrates after every session (rejected: a critique per chat, and a chat-anytime session has no clean end).

Operator decision (2026-10-15): v1 reads the record as it is. It greps and reads task files (open and archive),
docs/research, docs/superpowers, batches/*/PROGRAM.md and the git log. PR bodies are left out: the yolo rules record a
decision in the task and carry it into the PR, so the task is the primary record, and a seedling cannot read gh
credentials (`~/.config/gh` is in CREDENTIAL_FILES, ops/brainstorm.mjs:103-106). A decision index comes next, as its own task,
only if the baseline sessions show v1 missing recorded reasons or spending too much context finding them. It would be built
outside the sandbox by the launcher, parse Operator lines as well as Agent lines, and also serve EN-MV53FFUF5L20. Considered: index
first (rejected for now: built before the need is shown); a design-map "record" class (rejected for now: the largest
step, and the study is off-limits).

Operator decision (2026-10-15): v1 is the launcher and the method, with the Ops row next. Task 1 (feature): `orbit aristotle
[--codex]` (ops/aristotle.mjs, ops/aristotle_brief.mjs) reuses the seedling sandbox the way Einstein does and writes
only in `<ideas>/aristotle/`. With no PROFILE.md it opens the baseline; after that it opens a chat that reads the profile.
"Quiz me" in the chat runs the rebaseline in that session, with no separate subcommand. The method lives in
templates/aristotle/practices.md, with docs/ARISTOTLE.md and tests. No config key, and no change to plugin/lib/config.mjs,
ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs or .github/workflows/test.yml. Task 2 (ops-view): an ARISTOTLE row in
Ops, depending on task 1. Parked: the decision index (until v1 shows the need) and an `aristotle` config key (until
config.mjs unfreezes). Later: a per-project method override, a design-map record class, Socrates automation.
Considered: a prompt-only pilot first (rejected: it breaks the seedling's one-note rule and ships nothing); one task with
the Ops row (rejected: a bigger unit mixing two kind templates).

Agent decision (2026-10-15, yolo): implementation choices under the operator's scope: the session runs interactively in the current terminal with the main checkout as its read-only working folder, as `einsteinLaunch` does (ops/einstein.mjs:27-47) but without `-p`; each `orbit aristotle` starts a fresh conversation that reads PROFILE.md and the newest session note; the writable folder is `containedPath(ORBIT_IDEAS || loadProject(main).ideas, 'aristotle')`, as Einstein derives its pool (ops/einstein.mjs:115); the brief is a new module that imports `topicSlug` and `today` from ops/brainstorm_brief.mjs without changing that file, and offers the design map through `designMapBrief` (lib/design-map-brief.mjs:57), teaching an entry that cites the project's own record as this repo's reason and a book or RFC entry only as a general principle; the brief names its record sources from the project's config, docs and git log, so it works on a project with no Orbit backlog; `--dry-run` prints the command line so tests drive the real entry point; the model is `brainstorm.model`. Why: each choice reuses a path that already works, and none needs a frozen file or a new config key. Alternatives: run in the shared brainstorm space (rejected: every BRAINSTORM open resets it under a live session); resume the previous conversation (rejected: context grows without bound, and the profile already carries what matters); a separate quiz subcommand (rejected: the operator's scope puts the rebaseline in the chat).

Operator decision (2026-10-23): macOS Dictation works in the requested Claude and Codex Ghostty prompt check. The configured shortcut is Fn/Globe twice to start and twice to stop. Use OS Dictation with text review before submission.

Agent decision (2026-10-23, yolo): re-cut Aristotle v1 into three required eight-point units: voice NF-MVK74LDR6TKU, restricted session and host lifecycle NF-MVK74O9GRDIT, and teaching plus brake-control integration NF-MV8RZEJAF8X2; the Ops row NF-MV8RZEJA9Y3W waits on the set. Why: the combined voice, sandbox, lifecycle and teaching scope exceeds eight points, while each unit has an independently testable boundary. Alternatives: keep the old five-point task unchanged (rejected: it omits the operator's initial-design requirements); ship teaching first with voice and safeguards as follow-ons (rejected: the operator requires them in Aristotle v1).

Agent decision (2026-10-23, yolo): permit only the config work needed for speech.pronunciationFile, defaulting to .orbit/pronunciation.json; keep an aristotle provider/model key and the other frozen files out of scope. Why: the later explicit pronunciation-through-config requirement establishes the real need that the earlier freeze lacked. Alternatives: hard-code project terms in Orbit (rejected: violates Keep Orbit general); add a general Aristotle config namespace now (rejected: no additional need is established).

Tests that prove it: drive the teaching renderer over projects with/without backlog and design map; run the actual CLI and bar as child processes in scratch repositories with temporary HOME, fake provider/worker/Ghostty endpoints and withoutOrbitEnv. Pair docs/help claims with the real launch and source rules. Keep live model/version qualification separate from fixture evidence.

Operator decision (2026-10-29, at plan review): the route is stale: its prerequisite NF-MVK74O9GRDIT is DONE (archive), as are NF-MVK74LDR6TKU and RS-MVFZNDSK9SZE. Returned to agent ownership for dispatch, as a night-program unit given its size. BF-MVR13F69G18V edits tests/aristotle-speech.test.mjs too: land it first or rebase over it.

Agent decision (2026-10-29, yolo): the chat runs as a host-driven turn loop over the qualified headless session path (`launchSession`, one provider run per reply carrying the brief and the bounded conversation), not as an interactive provider TUI. Why: it reuses the qualified controls, receipt gate, identity checks and stream-json audio binding verbatim, and nothing is resumed or forked. Alternatives: an interactive provider process with the host tailing its transcript for speech (rejected: the qualification probe covers the headless argv only, and speech would need a per-provider transcript adapter outside the qualified path); resuming Aristotle's own session per turn (rejected: a --resume path the design forbids).

Agent decision (2026-10-29, yolo): the host session id is `YYYY-MM-DD-<mode or brake task>-<4 hex>`, so the host contract's `notes/<id>.md` is the dated session note the design names; each provider turn gets a fresh UUID identity. Why: one note file, under the host's lock and index, that is also the dated path. Alternatives: a dated copy beside the host's note (rejected: two copies of one note); a UUID host id (rejected: the note would not carry the date and slug).

Agent decision (2026-10-29, yolo): the host prepares every docs and backlog file as a named source (the session host's alias cap raised from 256 to 4096), splits files over one bounded read into parts, and adds snapshots of the git log, worktree list, NOT LANDED list, stale areas and a catalog. Why: Orbit's archive alone holds 620 task files, and the bounded tools read only named sources. Alternatives: docs and open tasks only (rejected: the archive is where the recorded reasons live); a new cross-source search tool (rejected: it changes the qualified tool inventory and the Codex boundary probe).

Agent decision (2026-10-29, yolo): the bar is attached by hand with `orbit aristotle open`; nothing starts it automatically. Why: an automatic start belongs to the shell layer or the tab watcher, which the Ops-row task owns. Alternatives: start it from agents.zsh at every agent launch (rejected: an edit to the shell layer outside this unit's scope); start it from ops/tab_status.mjs on a waiting state (rejected: the same, and it would run for every tab).

Agent decision (2026-10-29, yolo): `orbit aristotle qualify` runs the host probe on a disposable session and writes the receipt as `review-required`; the operator sets the verdict after review, and a launch refuses without a qualified receipt for the installed version. Why: the session host requires a reviewed receipt and nothing shipped produced one. Alternatives: admit a provider on a green probe (rejected: the host design makes review explicit); no command (rejected: the operator would hand-craft the receipt).

Agent decision (2026-10-29, yolo): a brake handback refused as stale keeps the lesson through `orbit aristotle finish --session <id> --drop-answer`, which removes the answer proposal and the frozen package before the host finish. Why: the host refuses the whole finish when the answer is stale, and the lesson would otherwise be lost. Alternatives: deliver the answer anyway (rejected: it would address the wrong brake); leave the finish pending for ever (rejected: the profile and note never land).

Agent decision (2026-10-29, yolo): the bar's Ghostty orchestration (find the tab by terminal id, `new_split:down`, `resize_split:down,10000`, `input text`, `new tab`) is fixture-tested only and recorded as unqualified live; RS-MVTJFCX9YM0O is minted for the live run. Why: this session may not drive the operator's Ghostty window. Alternatives: skip the Ghostty route and print the command for the operator to run (rejected: the inline control is the operator's requirement); drive the live window from here (rejected: automated UI work on the operator's deck is not this session's to do).
