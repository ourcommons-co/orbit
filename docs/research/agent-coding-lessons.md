# Coding, testing and review lessons for Orbit's agents, from the batch-4 sources

[Documentation index](../README.md) · Briefs: [BATCH.md](../BATCH.md), [PROGRAM.md](../PROGRAM.md) · Review ledger:
[REVIEW.md](../REVIEW.md) · Retrieval lessons from the same intake: [design-map-rag-lessons.md](design-map-rag-lessons.md)
· Intake record: [design-map-build-batch4.md](design-map-build-batch4.md)

Written 2026-10-22 during the fourth design-map intake. Ten of its sources are about AI-assisted coding, testing
and agent engineering; this note reads them against what Orbit's briefs, docs, kind templates and the plugin
skill tell an agent today. It is a review, not a result: each block names a candidate change and what would show
it helped, and the cheapest changes are minted as backlog tasks (listed at the end). Nothing here changed a brief
in the intake. One block per lesson; "Orbit today" cites the file that says (or fails to say) it, and those
citations were checked against the files (the bugfix template's parent-commit and failure-mode lines, the feature
template's lack of both, the unit brief's step 2 and 3 wording, the agent brief's CI failure path and cause
vocabulary); line numbers in sources are approximate positions in the converted files, and the heading names are
the stable reference. Lessons Orbit's briefs already state are left out or named only in the closing lists.

Orbit facts held fixed while judging the sources: the critic study (docs/research/design-map-measurement.md,
summarised in docs/research/design-map-rag-lessons.md ~368-369) found injected generic directives add noise
and no catches (*corrected 2026-10-29:* it found no net catches and more findings when one reviewer had a rendered
profile on 20 easy planted flaws, provisional and without headroom on its gate; it injected nothing into
implementers' prompts, so "add noise" goes beyond it: docs/research/design-map-test-validity.md); the kind templates (templates/kinds/*.md) require criteria with checks (command plus expected
exit); `ci-ok` gates merges; unit agents run only `orbit test affected` output and criterion checks locally, never
the full suite (docs/BATCH.md ~628-646); `ops/acceptance_evidence.mjs` re-runs every closed task's checks in CI
but gates nothing until twenty accepted units are measured (docs/BATCH.md ~276-284).

Orbit files read: chain/briefs/AGENT.md, BACKLOG-UNIT.md, SUPERVISOR.md, PROGRAM.md; docs/REVIEW.md,
AGENT-REFERENCE.md, BATCH.md (sections 1, 4, 7), TEMPLATES.md (skimmed), AGENTS.md; templates/kinds/bugfix.md,
feature.md, refactor.md; plugin/skills/orbit-mint/SKILL.md (the only skill under plugin/skills/).

---

## 1. Reading and planning before changing an unfamiliar codebase

### 1.1 A file-level plan written before the first edit is the cheapest review there is

- **Claim.** An execution plan (files to create or modify, dependencies to add, hypotheses, the test that will
  prove it) reviewed before any code is "the first and most important form of code review": fixing a line of a
  plan costs seconds, refactoring an implementation built on a wrong assumption costs hours and tokens. Agents
  that show their plan first (Jules) remove "the anxiety of wondering whether the agent understood". The plan is
  "the model's commitment device"; a structured plan (typed steps with expected output and success predicate)
  beats prose, and irreversible steps must come after an approval step.
- **Source.** `code-revealed`, 5.1.1 "The Execution Plan: Aligning Before Acting" (~2547-2573, 2599-2635);
  `beyond-vibe-coding`, ch 10 "Plan" (~3846-3852) and "Leverage Agent-Specific Planning and Oversight Features"
  (~4060-4066); `ai-agent-engineers-guide`, ch 3.3 "Plan-before-act" (~909) and Agent 19 "Plan-Then-Execute"
  (~3630-3648, PLAN_PROMPT ~3674-3694).
- **Orbit today.** BACKLOG-UNIT.md step 2 (~21-23): "Decide the approach in a few lines, in the pull request
  description as you go: what you will change, what you will not, and why." No fixed shape, no file list, and
  "as you go" means it can be written after the edits. AGENT.md §0 (~18-22) has the ack restate the goal only.
  Nothing compares the plan with the delivered diff.
- **Candidate change.** Give step 2's note a fixed shape and a time: a `## Plan` section in the PR body, written
  before the first code edit and committed with the first commit, with four lists: files to change, files not
  to change, tests to add (file and case name), assumptions to verify (each with the command that verifies
  it). The close-out shell already has `gh pr diff <pr> --name-only`; log the plan-vs-diff difference on
  `unit-end` as `unplanned_files`.
- **Measure.** `unplanned_files` count per unit against `ci_attempts`, fix rounds and review findings; the
  share of units whose plan commit precedes the first code commit (git log order).
- **Cost.** Tiny for the brief sentence; small for the `unplanned_files` field.

### 1.2 A refactor needs a characterization baseline before the first structural step

- **Claim.** Before any significant refactor, ensure tests exist for the code; if not, the agent's first task is
  to write tests that capture current behaviour, have a human confirm they cover the critical uses, and only
  proceed once they pass ("test-first refactoring"). If tests fail after a step, revert the step, do not patch
  the test.
- **Source.** `code-revealed`, 5.3.1 "Generate and Refactor Supervised Code" (~2857-2867); `ai-assisted-coding`,
  4.3.3 "Test-Driven Refactoring" (~4159-4163).
- **Orbit today.** templates/kinds/refactor.md requires `behaviour-unchanged`: "the tests that covered the code
  before the change pass unchanged after it" (~4-6, 21-22). It says nothing about code that no test covers, and
  unlike bugfix.md it has no "How" section.
- **Candidate change.** Add a "How" section to refactor.md: "1. Name the suites that exercise the code you will
  restructure (`orbit test affected` on a scratch edit lists them). If none exercises a path you will move,
  write a characterization test of its current behaviour first, run it on the unchanged code, and commit it
  before the first structural commit. 2. One structural step per commit (a split, a rename, a merge); the
  `behaviour-unchanged` suites run after each. 3. A step that fails them is reverted, not patched."
- **Measure.** Refactor-kind PRs whose first commit adds or extends a test; bugfix tasks later filed against
  files a refactor touched (escape rate per kind).
- **Cost.** Tiny.

### 1.3 Freeze the signature and name the goal before each refactor step, or the refactor grows

- **Claim.** With AI tools "there is a great risk that things will get out of hand and you'll rebuild too much":
  modify only the internal structure, state "do not change the signature" explicitly (the tool usually obeys but
  not always), work in small committed steps so you are "at most one step away from a functioning
  implementation", and before each step ask whether it moves toward the stated goal; if not, skip it.
- **Source.** `ai-assisted-coding`, 4.3.1-4.3.4 (~4143-4173).
- **Orbit today.** BACKLOG-UNIT.md step 4 (~28): "Implement the smallest change that meets the criteria."
  refactor.md's example criterion pins a source-level shape (~19-20) but nothing says exported signatures are
  frozen, and found-work rules (AGENT.md ~196-219) are the only brake on scope growth.
- **Candidate change.** One line in refactor.md's "How": "Exported names and signatures stay as they are unless
  a criterion names the change; a call site you want to improve on the way is found work, not part of this
  task."
- **Measure.** For refactor-kind PRs: number of exported-symbol changes in the diff (a cheap `git diff` grep on
  `export`), diff size, and `found` entries on `unit-end`.
- **Cost.** Tiny.

### 1.4 A third-party API the repository does not already use is a training-cutoff risk; read the live docs first

- **Claim.** Models prefer old, well-represented library APIs; the OpenAI API change one month after the
  training cutoff made ChatGPT unable to use its own vendor's API, and "it's not compatible, can you help?"
  produced a second wrong version. Naming the version in the prompt helps "only to a limited extent"; pointing
  at current documentation is what worked. Reviewers should check any unfamiliar library call against the
  installed version's docs.
- **Source.** `ai-assisted-coding`, 13.1.1 "Old, Cumbersome Code" (~11989-11993) and 13.2.1 "Outdated
  Information" (~12051-12095); `beyond-vibe-coding`, ch 5 "Using outdated APIs" (~2043-2044) and ch 8 "Provide
  Updates to Compensate for Training Cutoffs" (heading ~3125).
- **Orbit today.** BACKLOG-UNIT.md step 1 (~18-20) has the agent read code, tests, docs and callers; nothing
  about third-party APIs or CLI flags. docs/PROVIDERS.md records the version each provider fact was checked
  against (AGENT-REFERENCE.md ~88-89), which is the same idea applied to Claude and Codex only.
- **Candidate change.** BACKLOG-UNIT.md step 1: "A library call, Node API or `gh`/`git` flag you did not see
  used in this repository: read the installed version's documentation (`--help`, the package's README at the
  locked version) before using it, and name the version in the PR body."
- **Measure.** Fix rounds whose cause is a wrong API or flag (see 5.2's cause tags); review findings of the
  "outdated API" class.
- **Cost.** Tiny.

---

## 2. Brief design: what a brief must carry

### 2.1 A task spec has four parts; the one Orbit's tasks lack is an explicit constraints block

- **Claim.** A precise specification has objective, constraints, input context and expected output structure;
  the common failure modes are overgeneralisation ("a broader solution than intended"), under-specification and
  context drift. The engineers' guide's worked example: the "friendly, brief and disastrous" prompt has no
  output contract, no refusal path and no bounds; the re-specified version is six times longer and "roughly ten
  times less likely to silently produce nonsense. Specification is the work." Constraints such as "do not modify
  files in this module", "use this library and not another" are what keep the human "in the strategic driver's
  seat".
- **Source.** `modern-software-engineering-with-codex`, "Writing High-Precision Task Specifications"
  (~1175-1189) and "Avoiding Ambiguity and Failure Modes" (~1277-1289); `ai-agent-engineers-guide`, 3.2
  (~852-895); `code-revealed`, 5.1.1 (~2555).
- **Orbit today.** The kind templates and plugin/skills/orbit-mint/SKILL.md steps 3-5 give objective (summary),
  output structure (criteria with checks) and input context (related ids, seedling decisions). There is no
  field for constraints: nothing says which files or interfaces a task must not touch or which dependency
  must not be added. BACKLOG-UNIT.md "Traps" (~56-63) and AGENT.md §6 (~466-473) carry only Orbit-wide
  constraints.
- **Candidate change.** An optional `constraints:` list in the task file (free text lines: "do not change
  ops/backlog_cli.mjs's JSON shape", "no new dependency"), written by MINT when the mint has a reason, and
  echoed by `show <id>` so the unit agent reads it with the criteria; the plan section of 1.1 copies it into
  "files not to change". No generic constraint is added by default (the critic study).
- **Measure.** Share of tasks with constraints; for those tasks, `unplanned_files` (1.1) and surface-check
  events at the program boundary (PROGRAM.md ~126-127).
- **Cost.** Tiny (a field the CLI passes through) to small (lint and `show`).

### 2.2 Keep the invariant layer short and first; re-anchor the unit's goal at each step instead of adding prose

- **Claim.** A well-designed prompt has four layers in order: invariant (identity and unconditional rules, the
  cached prefix), role, task, frame (the dynamic content). In long hierarchical chains the top-level
  instruction drifts into the middle of the context and is under-weighted ("lost in the middle"); the remedy is
  to pass a short tagged anchor of the critical constraint with every hand-off, not to add more text. Context
  exhaustion's false antidote is a bigger context window.
- **Source.** `ai-agent-engineers-guide`, 3.1 (~821-850), 15.3 (~9827-9833); `agentic-architectural-patterns`,
  "Persistent Instruction Anchoring" (~5501-5535). *Contradiction noted:* docs/research/design-map-rag-lessons.md
  5.2 (~365-367) records that Chroma's experiments found no consistent position effect, so the "lost in the
  middle" mechanism is contested; the cheap part (re-state the goal at each step) does not depend on it.
- **Orbit today.** AGENT.md is ~480 lines; the never-list (§6, ~466-473) is last, the one-shell recipes are in
  the middle, and the handover body is the frame. The goal is restated once at the ack (~21-22). The cursor and
  handover carry run state, not the unit's criteria text. The critic study already shows that adding generic
  directives to this brief hurts.
- **Candidate change.** Two mechanical moves, no new prose: (a) move §6 "Never" to the top of AGENT.md as the
  first section (invariant layer first, and it is the part every provider's prompt cache should share); (b) have
  the step-3 refresh shell print the retained tasks' criteria text (`show <id>` already runs) so the goal
  re-enters context right before the work, and have the close-out shell print it again before the PR body is
  written.
- **Measure.** Context percentage and tokens per unit from `unit-end.usage`; the "silent success on the wrong
  task" rate from 7.1's labelled set; `tests/batch-briefs.test.mjs` keeps the structural contract.
- **Cost.** Small (the brief is read by a test; a section move needs its test updated).

### 2.3 Change one thing in a brief at a time, version it, and compare unit outcomes pairwise

- **Claim.** "Most prompt iteration is superstition": three changes at once, one example looks better, shipped,
  unreproducible three weeks later. The discipline: a fixed evaluation set (20-50 labelled cases, new ones to a
  held-out set), one variable per change, every prompt version tagged and stored, and pairwise comparison
  ("version 5 beats version 4 on cases 12, 17 and 23, loses on 6") rather than absolute pass rates.
- **Source.** `ai-agent-engineers-guide`, 3.4 "A working method for prompt iteration" (~921-945).
- **Orbit today.** Briefs are versioned in git and structurally tested, and BACKLOG-UNIT.md "Traps" (~60-63)
  warns that a brief change reaches the next agent at once. `unit-end` records cost, usage, `ci_attempts`,
  closed/routed/found; task actuals are filled from logs (PROGRAM.md ~131-132). No record ties a unit to the
  brief text it ran under, so outcomes cannot be grouped by brief version.
- **Candidate change.** `orbit chain launch` records the blob hashes of the agent and unit briefs on
  `agent-launched` (`briefs: {agent: <sha>, unit: <sha>}`); a repository rule that one PR changes one brief
  section; a small `chain/turnaround.mjs`-style report that groups accepted units by brief hash and prints
  `ci_attempts`, `cost_usd`, stops and routes per version side by side.
- **Measure.** The report itself: per-brief-version medians with the units listed, so a brief change can be
  reverted on evidence.
- **Cost.** Small.

### 2.4 Point the agent at the real test file to imitate; a bare instruction produces tests of the wrong shape

- **Claim.** Given the full source and a typed signature, ChatGPT covered every branch of `add`, but without
  "valid TypeScript" in the prompt its third test did not compile, and it bundled several assertions per test
  until told otherwise; with database or Docker-backed tests "you probably need to write a few tests manually
  first ... so that it can learn how to write others". Few-shot examples of the output shape reduce guessing.
- **Source.** `ai-assisted-coding`, 5.2.1 (~4412, 4434-4469); `ai-assisted-programming-planning-coding-testing`,
  ch 9 "Unit Tests", David Lee quote (~4130-4134); `software-testing-with-generative-ai`, 2.4.5 "Few-shot
  prompting" (~945-959).
- **Orbit today.** Each kind template's "Tests that prove it" names real test files and helpers (feature.md
  ~28-36: tests/helpers/ops-fixture.mjs, `withoutOrbitEnv`). BACKLOG-UNIT.md step 3 (~27) says to use the kind
  template only "if your handover, Entry facts or launch prompt names the kind templates";
  docs/research/template-guidance-reuse.md (~60) records that no brief says what to do with `kind`.
- **Candidate change.** BACKLOG-UNIT.md step 3: "Before writing a test, open the test file your kind template
  names for this shape and copy its fixture setup; a new test file starts as a copy of the nearest existing
  one in tests/." Make the kind template read unconditional (drop the "if your handover names" clause) once
  `show <id> --json` carries `kind` for every task.
- **Measure.** Review findings of the "fixture misuse / real HOME / inline fixture" class; new test files that
  import nothing from tests/helpers.
- **Cost.** Tiny.

---

## 3. Verification: tests the agent writes, tests it is given, and how test generation goes wrong

### 3.1 A test is evidence only once it has been seen to fail; add the red commit and a CI check that reverts the implementation

- **Claim.** In Kofler's TDD walk-through the stub `return true` made the second test pass without any code
  change: a test that passes on the old code proves nothing. Osmani: if AI-written tests fail, "either there's
  a bug or the tests expected something else", and the act of deciding which forces the intended behaviour to
  be defined.
- **Source.** `ai-assisted-coding`, 5.3.2 (~4608-4610); `beyond-vibe-coding`, ch 8 (~3177-3179).
- **Orbit today.** bugfix.md says it twice (~22-23, ~27-28, ~35-36): run the regression test against the parent
  commit before the fix. feature.md's `behaviour-test` text says "would fail without the change" (~5) with no
  procedure, and BACKLOG-UNIT.md step 3 (~24) says "a test that fails without the change" with no verification
  step. Nothing in CI checks it.
- **Candidate change.** (a) BACKLOG-UNIT.md step 3: "Commit the test before the implementation; run it at that
  commit and paste its failing output under the criterion in the PR body." (b) A side-priority CI step: check
  out the PR's test files onto the base commit, run only the added or changed test files, and expect at least
  one failure; a PR whose new tests all pass on base is annotated `tautology` (warning, not a gate, like
  acceptance evidence).
- **Measure.** Share of PRs with a red commit preceding the implementation; the `tautology` annotation rate;
  acceptance-evidence m1 (false acceptance) over the same window.
- **Cost.** Tiny for (a); medium for (b).

### 3.2 Generated tests assert internals, freeze the mock, or check mere existence; require assertions through the surface the criterion names

- **Claim.** A test generator "doesn't know what is relevant" and asserts a random id or timestamp; mocking at
  the wrong boundary "merely freezes the current state of the implementation" so a schema change passes the
  test and fails in production; mocking too much means "the automated test eventually tests the mock". The
  automation-bias example: an "element A exists" check kept passing while users saw an empty box, because the
  human's implicit oracle was stripped to one instruction. Winteringham's model omitted the needed mock until
  told to evaluate its own solution first.
- **Source.** `ai-and-software-testing`, ch 5 "Test oracles for unit tests" (~1584-1588) and "Preconditions and
  parameters" (~1594-1596); `software-testing-with-generative-ai`, 3.2.1 "Automation bias" (~1287-1293), 2.4.8
  (~1009-1023); `beyond-vibe-coding`, ch 7 (~2839: AI tests "are sometimes trivial or assume an
  implementation").
- **Orbit today.** feature.md requires the test to drive the behaviour "through its real entry point" over
  fixtures (~5, 28-36) and never the operator's HOME. Nothing says what may be asserted, or where a stub may
  stand. docs/REVIEW.md R16 (~120-126) states coverage means execution, not branch coverage.
- **Candidate change.** feature.md "Tests that prove it": "Assert the outcome the criterion states (printed
  JSON, exit code, the file written, the row changed), never a private field, a stub's call count or that a
  row merely exists. A stub stands in for a process boundary (git, gh, a provider, launchctl), never for the
  module under test; when the module's job is the command it issues, assert the argv, as
  tests/brainstorm-brief.test.mjs does."
- **Measure.** Review findings tagged "tests internals / tests the stub"; pr-test-analyzer findings per PR where
  it is used.
- **Cost.** Tiny.

### 3.3 Property and metamorphic checks suit AI-written transformations: state the invariant, let a generator hunt the edge

- **Claim.** Property-based testing "can be especially useful for AI-generated code": idempotence
  (normalise twice equals once), round trip (`decode(encode(s)) == s`), length preserved by sort, filter returns
  no more than unfiltered; the framework generates hundreds of inputs and finds the counterexample the author
  did not imagine. Metamorphic relations give an oracle when the exact expected value is hard to state.
- **Source.** `beyond-vibe-coding`, ch 8 "Property-based testing and fuzzing" (~3183-3194); `code-revealed`,
  5.4.1 (~2953) and 6.1.2 (~3330-3336); `ai-and-software-testing`, ch 4 "Metamorphic testing" (~1444-1450).
- **Orbit today.** The suite is example-based; no generator dependency. docs/REVIEW.md's findings R3, R4, R11,
  R15, R19 (~23-36, 83-88, 114-118, 145-150) are all path-resolution and quoting edge cases (link-before-parent,
  dangling links, dot run ids, metacharacters), exactly the class a generator over path strings finds.
- **Candidate change.** One pilot property test over plugin/lib/paths.mjs (containment: for any generated path
  with `..`, symlink and dot components, `resolveInside(root, p)` either throws or returns a path under root;
  resolving twice equals once), written with node:test and a 30-line generator (no new dependency; fast-check
  as a devDependency if the pilot earns it). feature.md "Tests that prove it" gains: "For a pure transformation
  (a parser, a path resolver, a renderer), one property stated as an invariant over generated inputs."
- **Measure.** Run the pilot on current main first: counterexamples found counts as evidence; later, the share
  of review findings in the path/quoting class.
- **Cost.** Small.

### 3.4 Mutation checks tuned to the errors agents make tell you whether the new tests bite

- **Claim.** Cassani's teams mutate AI-generated code with "mutations that simulate typical AI errors":
  inverted conditions, omitted borderline cases, wrong null/undefined handling, and expect the tests to catch
  them. The engineers' guide's meta-rule: "run the eval against intentionally-broken agents. If the eval
  doesn't catch known-bad agents, it's not a useful eval."
- **Source.** `code-revealed`, 6.1.2 "Enhanced Mutation Testing" (~3338-3344); `ai-agent-engineers-guide`,
  14.9 (~9787-9791).
- **Orbit today.** tests/review-inventory.test.mjs requires an execution test per runtime file (REVIEW.md
  ~120-126, 208-223); no mutation or strength check. `ops/acceptance_evidence.mjs` measures whether checks pass,
  not whether they could fail.
- **Candidate change.** An `ops/mutate_check.mjs` run through `orbit load run --priority side` on the runtime
  files a PR touches: apply three mutant classes (flip a comparison, delete an `if` guard that returns or
  throws, replace `?? x` / `|| x` defaults with the raw value), run `orbit test affected` for the file, report
  surviving mutants per file as a PR annotation. Not a gate; a Stryker trial is the alternative.
- **Measure.** Surviving-mutant rate per PR, before and after 3.1-3.3 land; correlation with later bugfix tasks
  on the same files.
- **Cost.** Medium.

### 3.5 The criteria checks are the oracle the agent did not write; lint them for "passes before the work exists"

- **Claim.** The oracle problem is "telling right from wrong"; test automation can only enforce consistency
  with an expectation someone else stated. A generated test is a suggestion, "not the ground truth"; the check
  that came with the task is the thing the agent must not bend. Winteringham: "tools check and humans test";
  do not let the LLM be "the sole arbiter of what to test".
- **Source.** `ai-and-software-testing`, ch 5 "The oracle problem" (~1542-1548) and "Testing versus test
  automation" (~1560-1564); `beyond-vibe-coding`, ch 8 (~3179); `software-testing-with-generative-ai`, 4.3
  (~1554-1556), 3.3.1 (~1339).
- **Orbit today.** Covered in principle: criteria have executable checks, BACKLOG-UNIT.md "Traps" (~57-59)
  forbids rewriting criteria to fit, AGENT.md §6 (~473) forbids weakening a check, and acceptance evidence
  re-runs checks in CI. feature.md (~25-26) names "a command that passes whether or not the feature exists" as
  bad, but nothing detects it: `backlog_cli.mjs lint` checks shape, not strength.
- **Candidate change.** `backlog_cli.mjs lint --run-checks` (or a mint-time step in the orbit-mint skill, step
  7): run each non-suite check on the current tree before the work exists and warn `check already passes` for
  any that exits as expected. Mint fixes the check or records why it already passes (a docs criterion that
  greps a line already present is a real case).
- **Measure.** acceptance-evidence m4 (unproved substance) and m1 (false acceptance); count of
  `check already passes` warnings at mint.
- **Cost.** Small.

---

## 4. Reviewing AI-written code

### 4.1 Keep an agent-specific review list, grown from findings Orbit has actually recorded, not from a generic checklist

- **Claim.** What slips through review of AI code is a recognisable set: functionality nobody asked for
  ("sometimes it will add an extra feature it 'thinks' is useful"), the majority solution's hidden assumptions
  (input sorted, valid, ASCII), a docstring that says one thing while the code does another, outdated APIs,
  dropped edge classes (unicode, time zones, overflow, single-element and all-duplicate collections),
  "artificial over-engineering", and a new dependency where the project already had one. Osmani's advice for
  agents specifically: "agent-specific review checklists ... Document common quirks you spot as you work with
  the agent". A reflection critic works when it names the task class's failure modes and over-reaches when
  generic.
- **Source.** `beyond-vibe-coding`, ch 5 (~1961-1977, 1983-2001, 2023-2049), ch 10 (~4076-4078);
  `code-revealed`, 5.3.1 (~2869-2879); `ai-agent-engineers-guide`, Agent 47 (~7267, 7301).
- **Orbit today.** docs/REVIEW.md is a findings ledger (R1-R21) and a coverage inventory; it has no review
  checklist and is not read by a reviewer prompt. The program's independent review is `socrates.mjs --reviewer
  <other-provider>` on a snapshot (PROGRAM.md ~73). The critic study warns that generic injected directives add
  noise, which is exactly the generic-checklist failure. *Corrected 2026-10-29:* the critic study measured one
  reviewer given a rendered map profile on 20 easy planted flaws (provisional, no headroom on its gate), not a
  review checklist; its extra findings are finding counts that track output format, so this lesson, and "the
  study's lesson" under Measure, rest on the sources above alone
  ([design-map-test-validity.md](design-map-test-validity.md)).
- **Candidate change.** A `docs/REVIEW.md` section "Recurring findings in unit PRs", starting empty and
  populated only from recorded findings (REVIEW.md rows, review comments on landed unit PRs, bugfix tasks that
  trace to a feature PR), each line as "quirk, example PR, the test that would have caught it". The Socrates
  reviewer prompt for a unit PR reads that section, not a generic list.
- **Measure.** Per-line catch count (findings that cite the line) and dismissals; a line with no catch after N
  reviews is removed, which is the study's lesson applied continuously.
- **Cost.** Small.

### 4.2 Show the check, not the claim: paste each criterion's command and output into the PR body

- **Claim.** The Logbook is "an immutable, readable log of every change"; an automated "compliancy checker"
  compares plan with journal and journal with the files actually changed, and flags "a feature not planned, a
  file modified not documented". "Don't merge code you don't understand"; a reviewer who hears "the AI did it
  and I assume it's right" has found a red flag. Output schemas carry a `rationale` field next to each decision
  "in a place where you can audit it".
- **Source.** `code-revealed`, 5.1.2 (~2649-2657, 2665-2669), 5.3.2 "Consistency Checker" (~2891), 5.4.1
  "Cognitive Test" (~2949); `beyond-vibe-coding`, "Golden Rules" (~1560-1564), ch 8 (~3403-3409);
  `ai-agent-engineers-guide`, 3.3 (~911).
- **Orbit today.** Strong on the suite: the PR body must carry the `ci-ok` run id, head SHA and result and a
  `## CI attempts` list (AGENT.md ~247-262), and acceptance evidence re-runs the checks. Weak on non-suite
  checks: BACKLOG-UNIT.md step 3 (~25-26) allows "a short note in the pull request saying how you verified it",
  and the `ac` mark (~43-45) is an assertion without output.
- **Candidate change.** A `## Checks` section in the PR body: one block per criterion id with the command run
  and its last lines of output (or the test name and its pass line), written at the moment the `ac` mark is set.
  The acceptance-evidence collector can diff the agent's recorded exit against CI's.
- **Measure.** Agreement between the agent's recorded result and CI's acceptance-evidence `outcome` per
  criterion; m1 false acceptance.
- **Cost.** Tiny.

### 4.3 The second look must be a separate call, another model family, and keyed to named failure modes

- **Claim.** Self-review in the same call is unreliable ("the model has committed to the conclusion and finds
  reasons to justify it"); a second pass of the same model in the same role grades leniently on chains it would
  have produced; a different family helps only when failures are uncorrelated. Judges have length, style,
  confidence, position and self-preference biases: swap positions and keep only consistent verdicts, judge
  correctness not style, calibrate against human labels. Case: a code-review agent keyed to two failure modes
  ("false-positive style nitpick", "missed real bug despite plausible comment") raised per-comment thumbs-up
  from 31% to 67%; a CoT auditor cut invalid conclusions from 8% to 0.5% at 2.4x cost.
- **Source.** `ai-agent-engineers-guide`, Agent 8 (~2422-2428, 2464, 2472-2474), Agent 47 (~7257-7267,
  7307-7309), 14.3 (~9616-9626), 14.6 (~9704-9734); `code-revealed`, 5.3.2 reviewer roles (~2883-2891).
- **Orbit today.** PROGRAM.md (~73) already uses the other provider as reviewer, which is the cross-family rule.
  The reviewer's output shape and its relation to the task's criteria are not specified; findings are prose.
- **Candidate change.** The unit-PR review call takes the task's criteria and 4.1's recurring-findings list
  as input and returns rows `{ac, verdict: holds|does-not-hold|not-checked, evidence: file:line or command}`
  plus free findings tagged with a 4.1 line or `other`. Run it only for kinds and surfaces the plan marks as
  reviewed (cost gating, see 7.4).
- **Measure.** Precision: findings accepted by the operator or turned into tasks, over findings made; recall
  proxy: bugfix tasks filed later against reviewed PRs versus unreviewed ones.
- **Cost.** Small.

### 4.4 Two process-health numbers the sources name: modification rate after generation and validation-to-generation time

- **Claim.** Cassani's teams track the share of AI-generated code humans modify afterwards (above ~40% "may
  indicate a problem in the process rather than the generated code"), the ratio of validation time to generation
  time (ideal about 1:3), and technical-debt accumulation (codebase growth versus feature growth, stylistic
  divergence). These are asserted rules of thumb, not measured thresholds; a Qodo survey of 609 developers is
  cited for context loss during refactoring (65%).
- **Source.** `code-revealed`, 6.1.1 (~3254-3280).
- **Orbit today.** Task actuals carry cost, time and `ci_attempts`; CI attempts classify `fix round` versus
  `flaky retry` (AGENT.md ~261). Nothing measures how much of the first push survives to merge, or lines added
  per criterion.
- **Candidate change.** On `unit-end` for a merged PR, record `first_push_sha` (already derivable from the CI
  attempts list) and compute `post_first_push_change`: lines changed between the first pushed head and the merge
  head over lines in the first push. Add `diff_lines` per PR so growth per accepted criterion can be charted.
- **Measure.** These two series per kind and provider over the acceptance-evidence window; the thresholds are
  Orbit's to set from its own data, not the book's 40% / 1:3.
- **Cost.** Small.

---

## 5. Debugging with AI

### 5.1 Reproduce the failure locally before the first fix round; a failure that does not reproduce is classified, not patched

- **Claim.** The six-step cycle begins "Reproduce the issue" and "Locate the source"; "developers should begin
  by reproducing the issue consistently before attempting fixes"; LDB's gain (bug-fix success 35% to 67%,
  SWE-Bench 23.7% to 31.4%, logic errors 15% to 48%) came from giving the model the variable state after each
  basic block of the failing run instead of only the error message, then regenerating the first block where
  state deviates. The "two steps back" cycle is what happens when fixes are proposed from symptoms.
- **Source.** `code-revealed`, "Case Study: LDB Framework" (~2981-3100, table ~3053-3058);
  `beyond-vibe-coding`, ch 5 "Debugging Strategies" (~2059-2087), ch 3 (~1398-1412);
  `modern-software-engineering-with-codex`, "Best Practices for Troubleshooting Systems" (~4337-4343).
- **Orbit today.** bugfix.md "How" (~25-39) has reproduce, localise with evidence, one hypothesis: good, but it
  applies to bugfix tasks. AGENT.md's CI failure path (~329-331) is "read it (`gh run view --log-failed`), fix it
  in the worktree, commit, push, and watch again; after two failed rounds stop", with no local reproduction
  step before the push.
- **Candidate change.** AGENT.md step 6 failure path: "Before changing anything, run the failing test file
  locally (`node --test <file>`, with the shard's environment from the log). If it fails, trace it to a file:line
  and say so in the CI attempts line. If it passes locally, do not change code: name it `flaky retry` or
  `environment` with the evidence (the differing variable, OS or timing), re-run CI once, and stop with
  `test-failure: <what fails>` if it fails again."
- **Measure.** Fix rounds per PR; the `flaky retry` to `fix round` ratio; second-round success rate; the
  reversal-rule series in docs/BATCH.md (~668-671) already tracks attempts per PR.
- **Cost.** Tiny.

### 5.2 Classify the failure layer first: code, test, environment, or premise; the premise case is a route, not a third attempt

- **Claim.** Agentic failures come in three layers: syntactic or runtime, logical, and "reasoning or
  interpretation errors" where the agent misread the instruction or context; "treating all failures as coding
  issues leads to inefficient resolution cycles". The five canonical agent failure modes include "silent success
  on the wrong task" and "goal drift", for which more code edits are the wrong response.
- **Source.** `modern-software-engineering-with-codex`, "Understanding Debugging in Agentic and Traditional
  Systems" (~4139-4141), "Error Classification and Interpretation" (~4185-4191), "Debugging Agentic Instruction
  Failures" (~4223-4235); `ai-agent-engineers-guide`, 1.6 (~584-602).
- **Orbit today.** Route classes (product, ops, irreversible; BACKLOG-UNIT.md ~52-54, AGENT.md ~266-272) and
  stop codes (docs/BATCH.md ~792-813) classify after the fact; the CI attempts `cause` vocabulary (AGENT.md
  ~261) is `first`, `fix round`, `flaky retry`, `flaky republication`, `main integration`, `evidence`, with no
  layer inside `fix round`.
- **Candidate change.** Extend the cause to `fix round (code|test|env|premise)`. A `premise` diagnosis (the
  task's assumption is wrong, the check tests something the change cannot make true) routes `product` at once
  instead of spending the second round. The CI evidence collector keeps reading the first two words.
- **Measure.** Distribution of fix-round layers per kind; `test-failure` stops avoided by an earlier route;
  time from first red to route.
- **Cost.** Tiny.

---

## 6. AI-assisted testing practice

### 6.1 Ask for risks on a slice of the system, not for test cases; give the model the characteristics, the story, and the risks already known

- **Claim.** "Weak prompts mean weak suggestions": asking for risks over a whole flow produced a list dominated
  by token/security cases; the same request for one slice (the booking-list compilation) returned correctness,
  boundary, invalid-data and caching risks with specific status codes. A good risk prompt supplies quality
  characteristics (so irrelevant risks are not hallucinated), the user story, and the risks already listed (so
  the model does not repeat them), and asks it to work out candidates before answering. Asking for "more" has
  diminishing returns and rising hallucination. Test cases are generated last, from the risks, if at all.
- **Source.** `software-testing-with-generative-ai`, 5.2.1-5.3.1 (~1958-2032), 5.4.1 (~2144-2146), 8.1.1
  (~3100-3168), 4.2.2 "Generating more ideas" (~1536-1538).
- **Orbit today.** MINT (orbit-mint SKILL.md steps 3-5) goes from scope to criteria directly; Socrates
  (docs/SOCRATES.md) is a critique turn on a note; Einstein proposes problems. No step names the risks a
  change carries before its criteria are written.
- **Candidate change.** orbit-mint SKILL.md step 5, one sentence: "Before writing criteria, list in the task
  body the two or three ways this change could be wrong for its data, its interfaces, its platform and over time
  (SFDIPOT), and make sure a criterion retires each." For a Socrates call on a task file, pass the task's
  summary, the kind's required tags and the listed risks, and ask for risks not yet listed.
- **Measure.** Bugfix tasks later filed against feature tasks (escape rate), split by whether the task body
  listed risks; Socrates suggestions adopted into criteria.
- **Cost.** Tiny.

### 6.2 Generated fixture data needs its invariants asserted, and generated in small batches

- **Claim.** Kofler's ten generated customers had `lastOrderDate` after `registrationDate` by luck: "the AI
  tool could also have reversed the date values here without any further specifications"; beyond ~10 records,
  duplicates creep in or the tool truncates ("40 more data records may still follow"). Smith/Black: when ground
  truth is unknown, a previous version is a pseudo-oracle (back-to-back testing); a 2021 study found a 3.4%
  label error rate in popular benchmarks, so even reference data must be checked.
- **Source.** `ai-assisted-coding`, 5.1 (~4306-4324); `ai-and-software-testing`, ch 4 "Back-to-back testing"
  (~1474-1480), ch 5 "The consistency oracle" (~1560-1564).
- **Orbit today.** Fixtures are built by helpers (tests/helpers/ops-fixture.mjs, program-test-fixture.mjs,
  jev-fixtures.mjs); design-map tests use synthetic sources (REVIEW.md ~188-199). Nothing states that a fixture
  builder asserts its own invariants, and ops-ui snapshot tests are the only back-to-back pattern.
- **Candidate change.** feature.md "Tests that prove it": "A fixture an agent generates asserts its own
  invariants in the builder (ordering, uniqueness, containment under the fixture root) so a silently wrong
  fixture fails the test that uses it. For a renderer or view, keep one snapshot of the current output on the
  base commit and diff against it (back-to-back) rather than re-asserting each field."
- **Measure.** Test failures traced to a bad fixture; snapshot tests added per view change.
- **Cost.** Tiny.

### 6.3 Generated tests are cheap to make and expensive to keep: the marginal test must earn its maintenance

- **Claim.** "The first test case is much more valuable than the thousandth"; generated cases are hard for
  humans to understand and so hard to maintain, and "a valuable test can easily be turned into useless ballast"
  by a maintainer who cannot tell what made it valuable. Ask of a generation tool: are the cases realistic, do
  they cover key business risks, what is the criterion for discarding them. Winteringham: avoid a "monoculture
  of test cases".
- **Source.** `ai-and-software-testing`, ch 5 "Assessing test case generation tools" (~1752-1756);
  `software-testing-with-generative-ai`, 5.4.1 (~2144-2146).
- **Orbit today.** feature.md asks for "one test per rule the criteria name" (~29-30), which is the right unit.
  Nothing caps or names tests; a unit agent asked for "comprehensive tests" has no rule against twenty
  near-duplicate cases, and suite time is already budgeted (docs/BATCH.md "CI concurrency budget" ~35;
  tests/helpers/ci-timings-budget.mjs).
- **Candidate change.** BACKLOG-UNIT.md step 3: "One named test per criterion rule, named for the rule it
  proves; a case that proves nothing a named case does not already prove is not added." Have
  tests/ci-timings-budget.mjs report per-PR added test wall time as an annotation.
- **Measure.** Added tests per criterion; CI shard time growth per accepted unit.
- **Cost.** Tiny.

---

## 7. Agent evaluation and failure handling that bear on the supervisor and boundary flows

### 7.1 Evaluate at the unit and run level against a labelled set, and prove the boundary catches known-bad PRs

- **Claim.** "The unit of evaluation for agentic systems is the session, not the prompt": per-prompt pass 87%
  can coexist with session pass 41%. Build a labelled trajectory set: capture, stratify by outcome with extra
  weight on confident-but-unclear cases, pair every label with a specific rubric question, two-rater agreement
  on 10% (below 80% means rewrite the rubric), version the set, keep a holdout. Then evaluate the evaluation:
  run it against intentionally broken and intentionally good agents. Composition failures (hand-off drift,
  budget thrashing, refusal cascade) show only end to end.
- **Source.** `ai-agent-engineers-guide`, 14.2 (~9608-9614), 14.5 (~9665-9702), 14.7 (~9747-9761), 14.9
  (~9785-9801); `agentic-architectural-patterns`, "Instruction Fidelity Auditing" (~5279-5320: a worker
  reports SUCCESS having skipped the "only if first order" constraint; an auditor compares output with the
  original instruction and fails it).
- **Orbit today.** Session-level records exist: `unit-end` (closed, routed, found, ci_attempts, usage, cost),
  task actuals, stage reports with `accepted_units_per_hour` and `boundary_usd_per_accepted_unit`
  (PROGRAM.md ~135-139), `chain/turnaround.mjs`. Program tests replay fixtures through the real commands
  (REVIEW.md ~437-443, 469-474). There is no labelled set of past unit PRs with rubric questions, and no check
  that the boundary's acceptance would reject a PR that passes CI while not meeting its criteria.
- **Candidate change.** A `tests/fixtures/unit-outcomes/` set: 20-40 past unit PRs (merged and stopped), each
  with `expected: accept|reject|route`, a one-line rubric question per criterion, and the final PR head; a
  `chain/dry-boundary` mode that runs the boundary's acceptance (and 4.3's review call when enabled) over them
  and reports catch and false-reject rates. Populate it with the known-bad kind first: a merged PR whose later
  bugfix task names it.
- **Measure.** Catch rate on `reject` cases and false-reject rate on `accept` cases, re-run whenever the
  boundary, the briefs (2.3) or the review prompt change.
- **Cost.** Medium.

### 7.2 A question to the operator is a typed question with options, a waiting policy and a re-entry point

- **Claim.** The default "here is the transcript, is this OK?" fails predictably: the reviewer rubber-stamps or
  rejects without specifics. Structured intervention means a decision point attached to a step, a question
  template with an expected-answer schema and options, a waiting policy (block, timeout, default-and-flag,
  async), and resumption "from the exact state at which the human was consulted" with preconditions
  re-validated. Delayed escalation reserves humans for issues automation could not resolve, with "a full context
  packet"; escalation fatigue is mitigated by per-reviewer rate limits.
- **Source.** `ai-agent-engineers-guide`, Agent 42 (~6498-6518, 6556-6566); `agentic-architectural-patterns`,
  "Agent Calls Human" (~7961-7977), "Delayed Escalation Strategy" (~6022, 6031-6037).
- **Orbit today.** Close: `route <id> <class> --detail` records who can answer (AGENT.md ~266-272); PROGRAM.md
  (~146-147) says the task "names options and recommendation"; `/unblock` asks most-unblocking first and lands
  answers as one PR; question timeouts resolve by decision with "defensible defaults" (~150-151). The detail is
  free text, so options and the recommended default are prose the operator must parse, and resumption after
  an answer is "the next run picks it up".
- **Candidate change.** `route` gains `--options "a|b|c" --recommend b` stored as fields; `/unblock` renders a
  pick with the recommendation preselected and writes the chosen option into the task's Decisions; a program
  question with a recommended default may use `default_and_flag` after its timeout (log the flag on the
  decision) rather than parking the lane, when the plan marks the lane as tolerant of defaults.
- **Measure.** Time from route to answer; share of routes answered by pick versus prose; lanes parked on
  question-timeout.
- **Cost.** Small.

### 7.3 A second fix round that repeats the first diagnosis is wasted; mutate the approach or stop now

- **Claim.** When a failure is deterministic, "simply resending the same request is futile"; the retry must
  mutate the input (rephrase, add the failing example, decompose, tighten the constraint) or escalate. The
  model is bad at deciding whether to replan: it either replans constantly or clings to the plan; use an
  explicit trigger with hysteresis and a no-repeat constraint ("each new plan must differ structurally from the
  most recent rejected plans"). Reflection's knee is one to two rounds; more rounds "often degrade".
- **Source.** `agentic-architectural-patterns`, "Adaptive Retry with Prompt Mutation" (~6235-6256);
  `ai-agent-engineers-guide`, Agent 20 (~3740-3750, 3788-3794), 4B.3 (~1303).
- **Orbit today.** AGENT.md (~329-331) allows two failed CI rounds then `test-failure`; SUPERVISOR.md
  (~88-107) recovers a crashed unit once with a handover the supervisor writes from the evidence (which is a
  mutation of the input, the right shape); the program playbook retries with `until` and caps (PROGRAM.md
  ~153-179). Nothing requires the agent's own second round to differ from its first.
- **Candidate change.** AGENT.md step 6: "A second fix round states in its CI attempts line what changed in
  the diagnosis (the file:line and cause), not only in the code. If the diagnosis is unchanged, stop now with
  `test-failure` instead of spending the round." Pairs with 5.1 and 5.2.
- **Measure.** Second-round success rate; `test-failure` stops at one round versus two; CI runs per stop.
- **Cost.** Tiny.

### 7.4 Set the cost ceiling per unit first, then admit verification passes from that budget

- **Claim.** "Most agent failures in 2026 production aren't quality failures. They're economic failures."
  Patterns multiply baseline cost by known factors (reflection 2-3x, CoT audit 1.5-2x, self-consistency 4-8x);
  set the ceiling, then choose from a budget; start at the knee and add only when quality is below the floor.
  Auditing "is justified when the cost of a wrong conclusion exceeds the cost of the audit by a significant
  multiplier".
- **Source.** `ai-agent-engineers-guide`, 4B.1-4B.3 (~1245-1309), Agent 8 "Trade-offs" (~2456).
- **Orbit today.** Budgets exist per agent (`budget_usd_per_agent`, `agent_minutes`), per program (appetite,
  caps) and are reported (`boundary_usd_per_accepted_unit`). There is no stated share of a unit's cost that
  verification may spend, so a review call (4.3) or property pilot (3.3) has no admission rule.
- **Candidate change.** A plan field `verification.budget_pct` (default 0: no extra passes) and a list of
  kinds or surfaces that earn the extra pass (hook, guard, path-handling modules: the ones REVIEW.md's findings
  cluster in). The boundary admits 4.3's review only within that share and logs its cost separately on
  `unit-accepted`.
- **Measure.** Verification cost per accepted unit against post-merge bugfix rate for reviewed versus
  unreviewed kinds.
- **Cost.** Small.

### 7.5 Route new work by recent outcomes per provider, and canary a brief change on a subset before it reaches every agent

- **Claim.** A trust score per worker (up on success, down on failure or timeout, decaying toward baseline) lets
  the orchestrator route away from degrading workers, with "agent starvation" as the known failure. A new agent
  version runs as a canary in shadow against the stable one on a slice of traffic and is promoted on
  evidence; regression rate of canary outputs is the metric.
- **Source.** `agentic-architectural-patterns`, "Trust Decay and Scoring" (~7605-7613, 7693-7695), "Canary
  Agent Testing" (~7717-7724), table 7.2 (~7878-7888).
- **Orbit today.** Provider choice is by quota headroom (SUPERVISOR.md ~27-41, AGENT.md ~34-45) and by the
  operator's stage routing (memory: program-engine-routing); a brief change lands on main and "each agent is
  launched on the freshly pulled base and reads the briefs from there" (BACKLOG-UNIT.md ~60-63), so every
  running program takes the change at once.
- **Candidate change.** (a) `orbit chain headroom` adds, as advice next to quota, each provider's last-N-unit
  outcome summary from `unit-end` records (accepted, mean `ci_attempts`, stops), with a floor so a provider is
  never starved. (b) A plan may pin `briefs.agent`/`briefs.unit` to a committed path (a copy under
  `chain/briefs/canary/`), so one program runs the changed brief while others keep the stable one; 2.3's
  per-brief report is the comparison.
- **Measure.** Accepted units per provider before and after; regression (ci_attempts, stops, routes) of the
  canary brief against the stable one over the same window.
- **Cost.** Medium.

---

## 8. "Vibe coding" failure modes and the habits the sources say prevent them

### 8.1 The demo-quality trap: the happy path works, the failure path was never written; require one failure-mode test per feature

- **Claim.** AI-built demos work on the happy path and collapse on real use: "error messages that make no sense
  ... edge cases that crash the application"; Osmani's reliability section tells you to shut the database down
  and see whether the API answers or crashes, because "AI might not think of these failure modes on its own".
  Human testing must be "deliberately non-standard" beyond nulls and empty strings.
- **Source.** `beyond-vibe-coding`, ch 3 "The demo-quality trap" (~1432-1438), ch 8 "Error handling"
  (~3201-3208); `code-revealed`, 5.4.1 (~2951).
- **Orbit today.** bugfix.md "Tests that prove it" requires "A failure mode, not only the happy path: a failed
  query, a missing file, a malformed config, asserting the code refuses or reports it" (~44-45). feature.md
  (~28-36) has no such line; REVIEW.md's R6, R7, R8, R10, R13 (~46-64, 74-81, 98-103) are all features that
  carried on after a failed read.
- **Candidate change.** Copy bugfix.md's failure-mode line into feature.md's "Tests that prove it", naming the
  feature's own boundary: "the malformed input, missing file or failed subprocess this feature will meet,
  asserting it refuses or reports rather than carrying on."
- **Measure.** Share of feature PRs with a failure-path test; later findings of the "failed probe treated as
  empty" class.
- **Cost.** Tiny.

### 8.2 Overconfidence is measured, not felt: developers with an assistant trusted less secure code more

- **Claim.** A 2022 study found developers using an AI assistant were more confident in their code's security
  even when it was objectively less secure; "you need to counteract that overconfidence with actual tests".
  Reviewers must not assume correctness "because the AI wrote it and the tests pass". Smith/Black on vendor
  claims: a 2019 survey found no evidence of AI in 40% of 2,830 "AI" start-ups; apply the same scepticism to
  tool and model claims.
- **Source.** `beyond-vibe-coding`, ch 8 (~3171), ch 7 (~2872), "Code Review Strategies" (~3403);
  `ai-and-software-testing`, ch 5 "Assessing claims of tool vendors" (~1734-1736).
- **Orbit today.** The evidence rules (ci-ok in the PR body, acceptance evidence run by CI, "an agent's own
  `done: true` marks ... remain assertions", docs/BATCH.md ~282-284) are the structural answer and already
  stronger than the books ask. The remaining assertion-only surface is the PR prose about non-suite checks
  (4.2) and the premise of a task (verify-premise-routes memory).
- **Candidate change.** None beyond 4.2 and 3.1; record here that Orbit's trust boundary already matches the
  sources' strongest advice.
- **Measure.** m1 false acceptance from acceptance evidence is the overconfidence meter.
- **Cost.** None.

### 8.3 The sunk-cost question for an almost-done agent PR needs a written rule, not a per-case mood

- **Claim.** When an agent PR is 80% there on a task "that originally wasn't worth much dev time", teams must
  decide "in which situations would they discard the pull request, and in which situations would they invest
  the time to get it the last 20%"; the engineers' guide's "sunk-cost escalation" is a team that keeps adding
  patterns to a 60%-quality agent instead of changing approach.
- **Source.** `beyond-vibe-coding`, ch 10 "Report" (~3882); `ai-agent-engineers-guide`, 0.4 Pattern 3
  (~445-449).
- **Orbit today.** A stop pushes the branch and names where it is (AGENT.md ~451-452); a recovery happens once,
  `second-crash` ends the run; `test-failure` and `operator` stops leave an open PR. What happens to that PR
  (finish in a later unit, close and reopen the task, route) is decided ad hoc by the operator or the program
  boundary ("route closed unmerged/absent PRs and log unit-skipped", PROGRAM.md ~129-130).
- **Candidate change.** A `disposition` on the program's `unit-skipped` / stop handling: `finish` (a later unit
  resumes the branch, so the plan names it), `discard` (PR closed, task back to TODO with the branch name in
  its body), `route`; with a default rule: a stopped PR whose CI is green and whose remaining work is a
  criterion check fix is `finish`; one with a `premise` diagnosis (5.2) is `discard` plus route.
- **Measure.** Time from stop to disposition; cost sunk per discarded PR (`unit-end.cost_usd`); share of
  `finish` dispositions that land.
- **Cost.** Small.

### 8.4 Isolate each accepted change in its own commit so a wrong step can be bisected and reverted alone

- **Claim.** "Commit more frequently when using AI assistance ... Each time the AI produces a significant chunk
  of code that you accept, consider making a commit"; isolate AI-introduced changes so a bad one can be
  disentangled; small steps mean "you're at most one step away from a functioning implementation". The
  "two steps back" loop is a sign changes were not isolated.
- **Source.** `beyond-vibe-coding`, ch 3 "AI as first drafter" (~1473-1477), "Golden Rules" (~1557-1558);
  `ai-assisted-coding`, 4.3.2 (~4151-4157).
- **Orbit today.** BACKLOG-UNIT.md step 6 (~43-45): "Commit the mark with the work that met it", which implies
  one commit per criterion but does not say it; AGENT.md (~277) says commit with explicit paths. Nothing
  forbids one squashed commit per unit.
- **Candidate change.** BACKLOG-UNIT.md step 6: "One commit per criterion met, with its `ac` mark; the test
  commit of 3.1 precedes it. Never amend or squash a pushed commit (the CI attempts list refers to heads)."
- **Measure.** Commits per criterion in merged unit PRs; reverts that had to take a whole PR versus one commit.
- **Cost.** Tiny.

---

## Contradictions between sources

- **Generate tests from the code versus do not let the generator be the oracle.** Osmani (ch 5 ~2134-2138, ch 8
  ~3173-3179) and the Codex book (~1809-1817, "coverage consistency") present asking the AI to write tests for its
  own code as a double check. Smith/Black (~1584-1618) and Winteringham (~1287-1293, ~2144-2146) show those tests
  assert noise, freeze the implementation, and are no oracle; the engineers' guide (~2424, ~7263) says same-call
  self-review is unreliable. Resolution used above: agent-written tests are evidence only after the red run
  (3.1), through the named surface (3.2), and the given checks remain the oracle (3.5).
- **AI first for debugging versus traditional first.** Kurni (~8635-8650: "AI reduces debugging time by
  50-80%", no source) and the Codex book treat agentic debugging as the default; Taulli (~4010) says "using an
  AI-assisted programming tool is not something you should start off with when debugging". The LDB case
  (Cassani ~2989-3049) supports both only in the sense that AI debugging works when fed an execution trace,
  which is what 5.1 asks for.
- **Plan review as the quality gate versus the model deciding to replan.** Osmani (~4064) makes plan review the
  "primary quality gate"; the engineers' guide (~3746) says the model "is bad at this decision" and wants an
  explicit trigger. Both hold: the plan is reviewed structurally (plan-vs-diff, 1.1) and the replan trigger is
  a rule (7.3), never the agent's judgment.
- **Lost in the middle.** The architectural-patterns book (~5503-5506) builds a pattern on it; Orbit's own
  rag-lessons note (~365-367) records Chroma found no consistent position effect. 2.2 keeps only the part that
  does not depend on it.
- **Reviewer personas.** Cassani (~2883-2891) recommends several role-played reviewer agents; the engineers'
  guide (~7301) warns that a generic critic "flags style preferences as issues" and Orbit's critic study agrees.
  4.1 and 4.3 keep the separate-call idea and drop the personas in favour of named, recorded failure modes.

## What the sources do NOT support

- Adding generic directives to a brief: "be careful and thorough", "do not loop", "make sure you understood the
  question", "only cite real sources", "if in doubt, refuse" each have "no measurable effect" or make things
  worse (`ai-agent-engineers-guide` ~7259, ~9813, ~9851, ~9859, ~9867). This matches Orbit's critic study. Every
  candidate above is a structural check, a field, or a specific repository-derived line.
- Treating the implementing agent's same-turn self-review, or its "tests pass" prose, as verification
  (~2424, ~7263; Winteringham ~1009-1023). Orbit's evidence rules already refuse this.
- The numeric thresholds in `code-revealed` 6.1.1 (40% modification rate, 1:3 validation ratio, Intent
  Clarity Score) and Kurni's "50-80%" debugging gain: asserted, not measured; 4.4 records the series and leaves
  the thresholds to Orbit's data.
- Using a frontier model as judge without calibration against human labels, position swapping and a different
  family (~9618-9626, ~9704-9734): a model-as-judge verdict is not acceptance evidence.
- Generating large test suites for coverage: marginal value falls, maintenance cost rises, and generated cases
  are hard to maintain (`ai-and-software-testing` ~1756; Winteringham ~2146).
- A larger context window as the fix for a long session losing its goal (~9833); lowering temperature to fix
  goal drift (~9841); regex "sanitising" as the defence against instruction-in-data (~9825). Orbit's hooks and
  guards are the structural kind the sources do ask for.
- Prompt-level enforcement of schemas, refusal or step bounds past "a certain ceiling" (~947-965): a validator,
  a runtime check or a hard bound in the harness is required. Orbit's `run.mjs` event contract, budget caps and
  `hang_minutes` kill are of that kind.
- Multi-agent parallel development without coordination: the "async coordination paradox" and environmental
  drift between sandboxes (`beyond-vibe-coding` ~4021-4029). Orbit's one-agent-per-run rule, lane surfaces and
  base verdict already answer this; no change proposed.

## Minted tasks

The cheapest candidate changes became backlog tasks on 2026-10-22; the lessons each draws on are in brackets.

- EN-MVIXIGITTPRC: feature template and unit brief carry the red-commit rule, a failure-mode test, assertions
  through the named surface, one named test per rule, the nearest-fixture rule and a fixed-shape plan note
  [1.1, 2.4, 3.1, 3.2, 6.3, 8.1, 8.4].
- EN-MVIXIGN5E16S: the agent brief's CI failure path reproduces locally first, tags the fix-round layer, routes a
  premise diagnosis and stops a repeated diagnosis [5.1, 5.2, 7.3].
- EN-MVIXIGRMYLHT: `backlog lint --run-checks` warns when a criterion check already passes before the work
  exists [3.5].
- EN-MVIXIGW4WVG9: brief blob hashes on `agent-launched` and a per-brief-version outcome report [2.3, 7.5a].

Not minted, recorded for a later pass: the CI tautology step that runs a PR's new tests on base (3.1b), the
refactor template's characterization and frozen-signature lines (1.2, 1.3), the third-party API line (1.4), a task
`constraints:` field (2.1), the invariant-first brief layout (2.2), the property-test pilot (3.3), mutation checks
(3.4), the recurring-findings review list and structured review rows (4.1, 4.3), the `## Checks` PR section
(4.2), the process-health series (4.4), risk listing at mint (6.1), fixture invariants (6.2), the labelled
unit-outcome set and dry boundary (7.1), typed route options (7.2), a verification budget (7.4), canary briefs
(7.5b) and the stopped-PR disposition rule (8.3).

## Already said by Orbit's briefs (left out above)

Investigate before changing, read callers and git log (BACKLOG-UNIT.md step 1); do not guess past a wrong
premise, route it (BACKLOG-UNIT.md ~52-54); never weaken a test or check (AGENT.md §6); tests first where the
change has behaviour (step 3); match surrounding code and update docs (step 4); the suite-green evidence is the
final head's `ci-ok` run named in the PR body; a stop pushes the branch and says where it is; one recovery, then
`second-crash`; hang and budget kills; reproduce-first for bugfixes (bugfix.md); checks are commands with
expected exits (all kind templates); the other provider reviews (PROGRAM.md ~73); dispatch stays the operator's.
