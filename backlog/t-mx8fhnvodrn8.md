---
id: T-MX8FHNVODRN8
title: Run a Socrates panel of every frontier reviewer and record a synthesis, by default on research findings
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: [T-MX8FD4XGYYB6]
blocked_reason: null
created: 2026-12-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-04-yolo-mode-and-migration-revisit.md", session: 3e4c0768-d48b-491b-8432-18fb9c182e3e }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`node ops/socrates.mjs panel --file <doc.md> --context <checkout>` runs each requested reviewer (default `codex,claude,antigravity`; `--reviewers` narrows it) once, serially, through the same `reviewTurn` path as a single review, writes each critique at `critiquePath(file, <reviewer>)`, and writes one record at `critiquePath(file, 'panel')`. The record names the document's SHA-256, the profile and its hash, and has a reviewer table whose first column is the reviewer, with status `ran`, `unavailable` or `failed`, the reason when not `ran`, the model, how it was run and the critique path. A reviewer whose harness cannot run (missing executable, no login or worker home, a preflight refusal) is `unavailable` with the reason and does not fail the panel; the panel exits 0 when at least one reviewer ran and 1 when none did. When `antigravity` was requested and did not run, the record's first line after its title is `**Carbon did not run:** <reason>`. Tests in a new tests/socrates-panel.test.mjs, with stub `codex`, `claude` and `agy` on a scratch PATH: 'the Socrates panel runs codex, claude and antigravity once each and writes one record', 'a reviewer whose harness is missing is recorded unavailable and the panel still exits 0', 'the panel record says at the top when Carbon was asked for and did not run'."
    check:
      command: "f=tests/socrates-panel.test.mjs; grep -q 'the Socrates panel runs codex, claude and antigravity once each and writes one record' $f && grep -q 'a reviewer whose harness is missing is recorded unavailable and the panel still exits 0' $f && grep -q 'the panel record says at the top when Carbon was asked for and did not run' $f && node --test $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Passes are bounded: one pass per reviewer per panel run, and a second panel run on a file that already has a panel record refuses (exit 64, no model turn) unless `--again <reason>` is given; the new record then names the pass number, the reason and the previous record's document SHA-256. Test: 'a second panel pass on the same file needs --again with a reason' in tests/socrates-panel.test.mjs."
    check:
      command: "grep -q 'a second panel pass on the same file needs --again with a reason' tests/socrates-panel.test.mjs && node --test tests/socrates-panel.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`node ops/socrates.mjs panel check --file <write-up> [--require antigravity]` reads the write-up's `## Adversarial review` section beside the panel record and exits 0 only when: the section's reviewer table has one row per reviewer the record lists, each with the record's status (a reviewer the record has as `unavailable` or `failed` cannot be shown as run, nor the reverse); every challenge row reads with `parseDispositions` (lib/socrates-incorporation.mjs:50) as Accepted, Rejected or Deferred, with a non-empty reason and a Raised by column naming only reviewers that ran, or the section says `No challenges.`; a line starts `**Synthesis:**` with text after it; and with `--require antigravity`, the antigravity row ran on `gemini-4-carbon-high`. Otherwise it exits 1 naming each gap. A fixture write-up that passes `panel check --require antigravity` also passes the adversarial-review check shape of the worked example (RS-MX8EF4396HNB AC10). Tests: 'panel check refuses a challenge without a disposition and a reason', 'panel check --require antigravity refuses a write-up whose Carbon row did not run', 'a write-up panel check accepts has the worked example adversarial-review shape'."
    check:
      command: "f=tests/socrates-panel.test.mjs; grep -q 'panel check refuses a challenge without a disposition and a reason' $f && grep -q 'panel check --require antigravity refuses a write-up whose Carbon row did not run' $f && grep -q 'a write-up panel check accepts has the worked example adversarial-review shape' $f && node --test $f"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "A dispatched research task (`type: RS`) gets a brief section `## Adversarial review (a research task)` from ops/task_brief.mjs, telling the agent to run the panel on its write-up before opening the pull request, write the write-up's `## Adversarial review` section from the record (accept or reject each challenge with its reason, re-test a challenge that would change the verdict), and run `panel check --require antigravity`; a task of another type gets no such section, and `socrates.researchPanel: false` in the project config removes it. Tests in tests/backlog-cli.test.mjs beside the existing task_brief cases (around line 1584): 'a research task brief asks for the Socrates panel and its synthesis before the pull request' and 'socrates.researchPanel false leaves the research brief without the panel section'."
    check:
      command: "grep -q 'a research task brief asks for the Socrates panel and its synthesis before the pull request' tests/backlog-cli.test.mjs && grep -q 'socrates.researchPanel false leaves the research brief without the panel section' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "`<backlog cli> kind <id> docs` on an open `type: RS` task also appends an adversarial-review criterion (`covers: docs-accurate`, text in the shape of RS-MX8EF4396HNB AC10, check `node \"$ORBIT_HOME/ops/socrates.mjs\" panel check --file <write-up> --require antigravity` for the minter to sharpen), unless one is present; on a task of another type, or with `socrates.researchPanel: false`, it appends none. The task still lints clean. Test: 'kind on a research task appends the adversarial-review criterion unless the project opts out' in tests/backlog-cli.test.mjs."
    check:
      command: "grep -q 'kind on a research task appends the adversarial-review criterion unless the project opts out' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md has a section `## Panel` covering the command, the default reviewers, unavailable and failed reviewers, the Carbon line, the record, who writes the synthesis, `panel check`, `--again`, and the research default with its opt-out. docs/CONFIG.md has a row for `socrates.researchPanel` (default true) and plugin/lib/config.mjs accepts the key. plugin/skills/orbit-mint/SKILL.md says a research task carries the adversarial-review criterion."
    check:
      command: "grep -q '^## Panel' docs/SOCRATES.md && grep -q 'panel check' docs/SOCRATES.md && grep -q -- '--again' docs/SOCRATES.md && grep -q 'socrates.researchPanel' docs/CONFIG.md && grep -q 'researchPanel' plugin/lib/config.mjs && grep -q 'adversarial-review' plugin/skills/orbit-mint/SKILL.md"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-updated
    text: "changelog.d/t-mx8fhnvodrn8.md has one bullet: the next `orbit update` adds `socrates.mjs panel` and makes research tasks' briefs ask for it and `kind` add its criterion; to opt out, set `socrates.researchPanel: false` in .orbit/config.json."
    check:
      command: "test -f changelog.d/t-mx8fhnvodrn8.md && grep -q 'panel' changelog.d/t-mx8fhnvodrn8.md && grep -q 'researchPanel' changelog.d/t-mx8fhnvodrn8.md"
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: "The whole suite passes; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "ops/socrates.mjs --reviewer antigravity", from: T-MX8FD4XGYYB6 }
    - { kind: path, ref: ops/socrates.mjs }
    - { kind: path, ref: lib/socrates-incorporation.mjs }
    - { kind: path, ref: ops/socrates_adjudication.mjs }
    - { kind: path, ref: ops/task_brief.mjs }
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: plugin/lib/config.mjs }
    - { kind: doc, ref: backlog/rs-mx8ef4396hnb.md }
  outputs:
    - { kind: interface, ref: "ops/socrates.mjs panel", ac: [AC1, AC2] }
    - { kind: interface, ref: "ops/socrates.mjs panel check", ac: [AC3] }
    - { kind: interface, ref: "ops/task_brief.mjs research section", ac: [AC4] }
    - { kind: interface, ref: "backlog_cli.mjs kind on an RS task", ac: [AC5] }
    - { kind: doc, ref: docs/SOCRATES.md, ac: [AC6] }
    - { kind: doc, ref: changelog.d/t-mx8fhnvodrn8.md, ac: [AC7] }
  effects:
    writes: [ops/socrates.mjs, ops/socrates_panel.mjs, ops/socrates_research.mjs, ops/task_brief.mjs, ops/backlog_cli.mjs, plugin/lib/config.mjs, plugin/skills/orbit-mint/SKILL.md, tests/socrates-panel.test.mjs, tests/socrates-profile.test.mjs, "tests/fixtures/socrates-panel/**", tests/backlog-cli.test.mjs, docs/SOCRATES.md, docs/CONFIG.md, changelog.d/t-mx8fhnvodrn8.md, backlog/t-mx8fhnvodrn8.md]
    changes: [cli-surface, config-schema]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a24224-a059-73f1-ba1e-73265d53bfff, usage: { input: 110243, cache_read: 2301312, output: 21022 }, context_pct: 26.6 }
---

The operator wants research findings attacked by every frontier model, with the findings synthesised, as the norm.
Three research tasks minted on 2026-12-04 carry that requirement by hand (RS-MX8EF4396HNB AC10 and its "Adversarial
review before it closes" section; RS-MX8EGG5FYP8C and RS-MX8EDUS1MXK3 likewise). This task makes it a default: one
command runs Codex, Claude and Antigravity (Gemini 4 Carbon at high effort, from T-MX8FD4XGYYB6) on one file and
writes a record, a check says whether the write-up's synthesis is complete, and a research task gets the step in its
brief and the criterion when it is minted.

## What exists

- **Single reviews.** `ops/socrates.mjs` runs one reviewer per call and writes `critiquePath(file, reviewer)`
  (socrates.mjs:32-38), so three reviewers already land in three distinct files. `reviewSetup` and `reviewTurn`
  (121-166) are the path a panel reuses; `main` (168-251) holds the file checks and the atomic write, which the panel
  should share rather than copy.
- **Accept and reject already has a format.** `parseDispositions` (lib/socrates-incorporation.mjs:44-98) reads
  findings as bullets (`- F1: Accepted — target: ...`), table rows (`| F1 | Accepted | targets | rationale |`) or
  heading blocks, with the dispositions Accepted, Rejected and Deferred. `verifyIncorporation` (102-120) checks each
  accepted finding against a diff, and both the drain gate (ops/drain.mjs:1183-1184, 1302-1308) and the health
  scorecard (ops/health_scorecard.mjs:226-259) read it. The challenge table uses this format, so those readers can read
  a panel's dispositions too.
- **ops/socrates_adjudication.mjs is not that format.** It builds blinded sheets and scores human labels (`supported`,
  `adjacent`, `unsupported`, `irrelevant`) for eval runs (lines 1-40); it records no author's accept or reject.
- **Nothing merges critiques today.** Socrates writes the reviewer's prose as given. Eval asks for a JSON `findings`
  envelope (ops/socrates_eval.mjs:13, `--output-schema`/`--json-schema`), matches by keywords, and says matching is a
  coarse signal that never asks another model to grade (docs/SOCRATES.md:208-231). Grouping paraphrased challenges
  across reviewers is a judgment.
- **Where a research task gets its instructions.** A dispatched task's brief comes from ops/task_brief.mjs (lines
  104-133): objective, criteria, the kind's "Tests that prove it", where to work, how to finish. A research task is
  `type: RS` with `kind: docs`; the docs template (templates/kinds/docs.md) is shared with every docs task, so a
  research-only rule does not belong there. `setKind` (ops/backlog_cli.mjs:884-935) appends a kind's required
  criteria when a task is minted; lint refuses a covers tag foreign to the kind (tests/backlog-cli.test.mjs:733), so the
  added criterion covers `docs-accurate`, as AC10 of the worked example does. chain/briefs/ serve BATCH units, which
  read the task file and so get the criterion from it.
- **The `socrates` config key** takes `profilesDir` and `defaultProfile` (plugin/lib/config.mjs:486-492, 755;
  docs/CONFIG.md:94-95).

## What to build

- `panel` in ops/socrates.mjs (or a new ops/socrates_panel.mjs it calls): flags `--file`, `--context`, `--profile`,
  `--reviewers`, `--deny-credentials`, `--again <reason>`. Reviewers run serially, one turn each. Before each, check
  that it can run (its executable on PATH; for `antigravity`, the adapter's preflight and a Carbon worker home), so an
  unavailable reviewer costs no turn.
- The record, written by the tool: title, `**Carbon did not run:** <reason>` when that applies, document SHA-256,
  profile and hash, pass number, the reviewer table, and a ready-to-paste `## Adversarial review` skeleton for the
  write-up: the reviewer rows pre-filled with status and how each ran, an empty challenge table with the columns
  `| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |` (the first three in
  `parseDispositions` order), and a `**Synthesis:**` line to fill.
- The author (the calling agent) fills the write-up's section: one challenge per row, the reviewers that raised it,
  where they disagree, Accepted, Rejected or Deferred with the reason, and the synthesis. `panel check` verifies it
  mechanically.
- The research default in two places, both off under `socrates.researchPanel: false`: a brief section from
  ops/task_brief.mjs for `type: RS`, and the criterion `setKind` appends for an RS task. The criterion's and the brief's
  wording come from one shared constant so they cannot drift. The worked example is RS-MX8EF4396HNB: a task minted
  after this lands should carry the same section and a criterion whose check is `panel check --require antigravity`.
- A second pass: only after a material rewrite, by `--again "<what changed>"`. Each reviewer still gets one turn in
  that pass.

Tests: tests/socrates-panel.test.mjs is new; it reaches ops/socrates.mjs by static import or by spawning
`ops/socrates.mjs`, which `orbit test affected` maps (ops/test_affected.mjs:30-37). If the panel lands in a new
runtime file (ops/socrates_panel.mjs), a test must import or spawn it by that path. Run
`node --test tests/review-inventory.test.mjs tests/static-safety.test.mjs` with the affected list; a regular
expression's `.exec(` in runtime code needs a same-line `// safety-allow:` comment. Stub the three CLIs as
tests/socrates.test.mjs does, never the operator's HOME, and strip ORBIT_* variables (`withoutOrbitEnv`).

## Decisions

Operator decision (2026-12-04): double all the spend caps; and for any of the research tasks, adversarially test the findings, using Socrates or otherwise, with Gemini 4 Carbon at high effort through Antigravity; synthesising the findings of all frontier models should be the norm. Why: the operator's instruction and its clarification ("Double all the spend caps, and add at least one pass through antigravity at Carbon 4 model, high effort"; then "I mean for any of the research tasks - adversarially test the findings (whether using Socrates or otherwise) using Carbon 4 at high effort. Its a wonderful model that should offer better insights than Codex, but obviously synthesising the findings of all frontier models should be the norm."). Alternatives: keep the first caps (USD 10; fifteen turns and ten minutes a run); review with Socrates' two reviewers only; a qualification run through Antigravity, which the agent first read the instruction as and then withdrew.

Operator decision (2026-12-04): Socrates gains Gemini 4 Carbon through Antigravity as a reviewer, with a three-reviewer synthesis as its default for research findings, minted as its own work. Why: the operator chose the first of two options ("1."). Alternatives: not yet, keeping the per-task hand-run and seeing how the three reviews go first.

Agent decision (2026-12-04, yolo): the tool assembles the record mechanically (who ran, how, the critiques, the Carbon line, a skeleton), and the calling agent writes the synthesis, which `panel check` verifies. Why: Socrates writes reviewer prose verbatim and nothing in Orbit merges critiques; eval's keyword matching is documented as a coarse signal (docs/SOCRATES.md:228-231), and accepting or rejecting a challenge is the author's call. Alternatives: a mechanical merge of structured findings (rejected: grouping paraphrased challenges across reviewers is a judgment, and Antigravity has no findings envelope); a fourth model writes the synthesis (rejected: a model judging models, more spend, and the author still has to accept or reject).

Agent decision (2026-12-04, yolo): the challenge table uses `parseDispositions`' table format (Accepted, Rejected, Deferred) rather than a new one, and not the adjudication labels. Why: the drain gate and the health scorecard already read that format (lib/socrates-incorporation.mjs:44-120), while ops/socrates_adjudication.mjs labels blinded eval findings, not an author's decisions. Alternatives: a new JSON record (rejected: a second format beside one three readers share); the adjudication labels (rejected: they grade findings for an experiment and say nothing about what the author did).

Agent decision (2026-12-04, yolo): the research default lives in ops/task_brief.mjs (a section for `type: RS`) and in `setKind` (a criterion for an RS task), with one line in the mint skill, behind `socrates.researchPanel`. Why: task_brief is what a dispatched task reads (ops/task_brief.mjs:104-133), `setKind` is where a minted task gets its kind's criteria (ops/backlog_cli.mjs:884-935), and both are type-aware without touching the docs template every docs task shares. Alternatives: a `research` kind template (rejected: kind and type are separate axes, and a new kind would change lint for every existing RS task); a lint rule refusing an RS task without the criterion (rejected: it would fail the open research tasks minted before the default); chain/briefs only (rejected: they reach BATCH units, not a task dispatched from Ops).

Agent decision (2026-12-04, yolo): a reviewer that cannot run is `unavailable` and a turn that fails is `failed`, the panel exits 0 when at least one reviewer ran, and `panel check --require antigravity` is what makes Carbon mandatory for research. Why: the operator wants all frontier models as the norm and Carbon as the required pass on research, and a missing harness on one machine should not block the others' critiques. Alternatives: fail the panel when any reviewer is missing (rejected: a machine without one CLI could never run it); make Carbon mandatory in `panel` itself (rejected: a non-research review would then need Antigravity too).

Agent decision (2026-12-04, yolo): a second pass needs `--again <reason>` and is recorded with its pass number. Why: the operator's norm is synthesis, not repeated review, and the research tasks already allow a second pass only after a material rewrite (RS-MX8EF4396HNB, Decisions). Alternatives: no limit (rejected: an unbounded review loop is the cost to avoid); never a second pass (rejected: a rewrite after accepted challenges deserves a fresh look).

Agent decision (2026-12-04, yolo): type EN, 8 points, consequence low. Why: it extends Socrates, the brief and `kind`, with tests for each and a config key; it reviews documents and grants nothing. Alternatives: 5 points (rejected: four surfaces each with tests and docs); consequence high (rejected: no write, credential or landing boundary moves; T-MX8FD4XGYYB6 carries the containment).

## What this task does not do

It does not change who may merge, the seedling's one-turn `review` tool (ops/socrates_mcp.mjs), the drain's pre-drain
gate, the docs kind template, BATCH briefs, or the reviewers' launches (T-MX8FD4XGYYB6 owns Antigravity's). It does
not edit the three research tasks minted by hand; they remain the worked example. It makes no claim about any
reviewer's quality.

Related: T-MX8FD4XGYYB6 (the Antigravity reviewer, a prerequisite), RS-MX8EF4396HNB, RS-MX8EGG5FYP8C and
RS-MX8EDUS1MXK3 (research tasks carrying the review by hand), EN-MX8EHPJ8QG94 (their initiative; this task is not a
member), T-MW30UALEB0FT (an independent one-pass review seat, separate).

Agent decision (2026-12-05, yolo): keep the shared research wording in ops/socrates_research.mjs, imported by the brief and kind command. Why: importing the panel orchestrator from the backlog CLI introduces a runtime import cycle through Socrates' existing dependencies. Alternatives: duplicate the wording (rejected: the criterion and brief could drift); put it in the docs kind template (rejected: that template also applies to non-research tasks).

Agent decision (2026-12-05, yolo): require changed document bytes as well as a nonempty --again reason for a repeat panel. Why: it mechanically prevents an unchanged finding from consuming another pass while leaving the author responsible for judging materiality. Alternatives: trust the reason alone (rejected: it permits repeated turns on identical input); infer semantic materiality with another model (rejected: it adds spend and another judgment loop).

## CI attempts

- run 47391320075, head 198d52eccad2752f3b7ddf181df435495f308df8, failure, first

The Ubuntu shard 4 evidence identifies the existing exact Socrates settings assertion: it did not expect researchPanel: true. Fix round 1 updates that assertion and verifies false opt-out and rejection of a non-boolean. No recovery reruns used.
