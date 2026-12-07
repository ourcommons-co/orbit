# Task-kind templates

[Documentation index](README.md)

Orbit's repeated agent jobs used to start from nothing: each minting session worked out again what good criteria
look like for a bug fix or a new Ops view, and each dispatched agent decided alone which tests prove its work. A
**kind template** fixes that once per kind of task.

## What a template is

One Markdown file per kind under `templates/kinds/<kind>.md`: `feature`, `bugfix`, `refactor`, `docs`, `hook`
(plugin hooks and guards) and `ops-view` (Ops menu views and rows). Its YAML front matter gives

- `kind`: the file's own name;
- `required`: the criteria every task of that kind must carry, each `{ tag, text, check_hint }`. Every kind requires
  `suite-green` (`npm test` passes); a bugfix also requires `regression-test` (a test that fails before the fix and
  passes after it), and so on.

Its body has two required sections: **Acceptance criteria**, good and bad example criteria for the kind with their check
commands, and **Tests that prove it**, the test shapes that work for the kind in this repository, naming real test
files as models. `ops/templates.mjs` loads and validates them and exports the kind list; `tests/templates.test.mjs`
checks every file.

## How it is enforced

On the built-in backlog (`ops/backlog_cli.mjs`; docs/CONFIG.md, "The built-in backlog"), `lint`:

- requires `kind:`, a known kind, on every open task that has acceptance criteria (a freshly minted task, with none
  yet, lints clean; archived tasks are not checked);
- requires, for each tag the kind lists in `required`, some criterion that carries `covers: <tag>` (one tag, or a
  list) and a check command;
- refuses a `covers` naming a tag the kind does not have.

Its two refusals for a missing kind or an uncovered tag end by naming the fix, `backlog_cli.mjs kind <id> <kind>`.
That command retrofits an open task written before the templates (or before a kind gained a tag): it sets `kind:` and,
for each tag the kind requires that no criterion with a check covers yet, appends a criterion
`{ id: AC<n>, covers: <tag>, text, check: { command: <check_hint>, expected_exit: 0 } }`, numbered on from the task's
last AC. A criterion already covering a tag is left as it is; a closed task or an unknown kind is refused. The task
lints clean at once, but an appended criterion's text and check are the template's defaults (`check_hint` still has
its `<placeholders>`), to be sharpened by hand for the task. `backlog_cli.mjs kind --untagged [--json]` lists every
open task that fails these checks, with what each misses (`kind`, or the uncovered tags), and exits 0 either way.

The mint brief has the minting session pick the kind, read its template and write the criteria from it as rules.
The dispatch brief gives the agent its kind's "Tests that prove it" as the tests it must write. `npm test` runs the
lint over Orbit's own backlog.

## Guidance across agent briefs

`ops/templates.mjs` exports `TEMPLATE_POINTER`, one sentence naming the absolute `TEMPLATE_DIR`, the available
kinds, the required tags and checks, both template sections, and the rule for template observations. On the
built-in backlog, these renderers include it:

- Ops SEEDLING's `backlogWork` in `ops/brainstorm_brief.mjs`, when a backlog worktree is assigned; adapters
  receive it inside `ctx.defaultBrief`.
- Ops NOT LANDED's `resumeBrief` in `ops/stranded_resume.mjs`.
- PROGRAM planning's Entry facts in `chain/program_brief.mjs`, including when a project supplies its own
  `chain.briefs.program` Markdown brief.
- The headless PROGRAM boundary launch prompt in `chain/program-runtime.mjs`.
- BATCH unit handovers in `chain/run.mjs`, for unit tests and found-work criteria.

`chain/briefs/BACKLOG-UNIT.md` defers its tests to the kind template named by the handover;
`chain/briefs/AGENT.md` and `chain/briefs/PROGRAM.md` defer found-work criteria to the templates named by the
handover, Entry facts or launch prompt. This instruction is conditional: a project using its own backlog CLI
gets no rendered pointer. A brainstorm without a backlog worktree keeps its existing draft-then-MINT flow.

MINT retains its kind-list and template-file pointer in `ops/backlog_mint_brief.mjs`; dispatch retains its
inline tests section and template-file path in `ops/task_brief.mjs`. Neither output changes. The pointer does
not grant writes: a read-only brainstorm records template observations in its idea note, rather than memory.
The yolo rules, `show` text output, template content and lint rules are unchanged.

## The bugfix method

The bugfix template also has a **How** section. `ops/task_brief.mjs` includes that section inline only for tasks with
`kind: bugfix`, across Claude, Codex, and Antigravity, and `packs/implement-bugfix.md` pins its core steps for
`SessionStart` and `PreCompact` re-injection ([PACKS.md](PACKS.md)). It gives the agent seven steps:

1. Reproduce first: run the failing test against the parent commit before any fix, and record the command and failure.
2. Localise with evidence to a `file:line` or log line; for boundary or multi-process bugs on Claude, Codex, or
   Antigravity, read `$ORBIT_HOME/plugin/skills/systematic-debugging/SKILL.md`.
3. State one root-cause hypothesis in the task before changing code with confirming/refuting evidence; read
   `systematic-debugging` mandatorily before any 2nd hypothesis attempt.
4. Fix the cause with the smallest change the evidence supports.
5. Verify the regression test fails before the fix and passes after it, with the test files the fix touches; the whole
   suite runs once at the end of the unit, not after each edit.
6. Search for siblings of the same pattern in callers and nearby code; list any as found work through the
   repository's process, without expanding the task's scope.
7. Record the confirmed cause and supporting evidence in the task body.

**The portable `systematic-debugging` skill.** Orbit ships `plugin/skills/systematic-debugging/SKILL.md` (requiring no
external or Claude-only debugging plugin) to extend `packs/implement-bugfix.md` without repeating its pinned rules. It
supplies four multi-step diagnostic playbooks:

1. Cross-process, hook, and macOS Seatbelt (`sandbox-exec`) boundary tracing without weakening guards.
2. Minimal hermetic git and worktree reproduction harnesses (`withoutOrbitEnv`, `adoptFixture`, `hermeticGit`).
3. Deterministic lock, race, and timing isolation without wall-clock sleeps (`plugin/lib/state.mjs`, `tests/helpers/probe.mjs`).
4. The 2-refuted-hypothesis stop rule requiring fresh trace instrumentation before any 3rd production edit.

How bugfix tasks load it across harnesses:

- **Claude Code:** exposed directly by the Orbit plugin (`orbit@orbit`), loadable through the `Skill` tool or by
  reading `$ORBIT_HOME/plugin/skills/systematic-debugging/SKILL.md`; `SessionStart` and `PreCompact` inject
  `packs/implement-bugfix.md` `## Pinned`.
- **Codex:** `install.sh` and `orbit update` (`orbitSkillsSteps` in `lib/personal-sync.mjs`) symlink
  `$ORBIT/plugin/skills/systematic-debugging` into `~/.agents/skills/systematic-debugging` and existing Router worker
  homes (`~/.orbit/router/workers/openai/.agents/skills/`); Codex `SessionStart` hooks inject `## Pinned` alongside the
  inline `## How (a bugfix)` brief section.
- **Antigravity:** `orbitSkillsSteps` links `systematic-debugging` into `~/.agents/skills/` and existing Antigravity
  Router worker homes (`~/.orbit/router/workers/{google,google-sub}/.agents/skills/`) and registers
  `<workerHome>/.agents/skills` in `<workerHome>/.gemini/config/skills.json`; Antigravity `SessionStart` hooks inject
  `## Pinned` alongside the inline `## How (a bugfix)` brief section.

`lib/router/skill-refusals.mjs` passively records completed skill calls and `SKILL.md` reads as `skill_loads` across all
three harnesses. This is an agent method, not a new backlog lint rule: lint still checks the required tags and check
commands, and does not enforce the method's prose. Other kinds' dispatch briefs are unchanged.

## The bugbash policy block

An initiative that `orbit bugbash approve` mints (an EN task whose members are the bash's BF and RS tasks) carries a
`bugbash:` block in its front matter: the approved plan's policy and where it came from. The bash drain reads it for
attempts, the escalation ladder, budgets and the scoped exception's expiry ([BUGBASH.md](BUGBASH.md#approve)).

```yaml
bugbash:
  run: 2026-12-08-static-records-1a2b3c4d   # the hunt run it was approved from
  hunter: codex                            # who hunted, and the other provider who cross-checked
  checker: claude
  approved: { by: operator, at: 2026-12-08T10:00:00.000Z, command: orbit bugbash approve 2026-12-08-static-records-1a2b3c4d }
  policy:                                  # the plan's policy, with the operator's edits; the plan format's rules hold
    maxAttempts: 2
    ladder: [opus-high, astra-high]
    rungReserveUsd: { opus-high: 10, astra-high: 10 }
    budgetUsdPerBug: 20
    budgetUsdPerBash: 40
    exceptionExpires: 2026-12-15T00:00:00.000Z
```

The block's members are the EN's `depends_on`. Its kind is `docs`, with one criterion that every member is `DONE` or
`WONTFIX` and one for the suite. Each new BF member is `kind: bugfix`; its regression criterion is the pending
reproducer, run with its marker removed. Each investigation is an RS task (`kind: docs`) whose criterion is a
recorded `## Cause`.

## The typed spec block

A template types a task's checks; the optional `spec:` block types the rest: what the work consumes and produces, what
it touches and what it needs. A planner and a write-set overlap check read these fields, not the prose
(docs/plans/target-architecture.md, section 9).

```yaml
spec:
  inputs:                       # what the work consumes; kind path, interface, fixture or doc
    - { kind: path, ref: ops/drain.mjs }
    - { kind: interface, ref: "orbit plan validate", from: T-MW4MLL4CUE1K }   # from: the task in depends_on producing it
  outputs:                      # what holds afterwards; ac names the criteria that prove it
    - { kind: interface, ref: "orbit gates check", ac: [AC1], contract: docs/GATES.md#check }
    - { kind: doc, ref: docs/GATES.md, ac: [AC2] }
  effects:
    writes: [lib/gates/**, docs/GATES.md]   # paths or globs
    changes: [cli-surface]      # surface ids from the catalogue
  capabilities:
    required: [node-tests, gh-api]          # capability ids from the catalogue
    tier_hint: standard         # cheap, standard or frontier: a hint, never a decision
  consequence: high             # the router's scale, low or high (lib/router/eligibility.mjs)
  complexity: ordinary          # small, ordinary, complex or consequential (lib/router/characterization.mjs)
```

`complexity` is the planner's statement of how hard the work is, which the Router's characterization reads when the
launch states none (`task.spec.complexity` as its source). It is a fact the Router may act on, not a model choice: it
only selects a cheaper route when the rest of the characterization is complete and the consequence is low, and
`small` also needs the small-fix contract (low consequence, a reversible launch, every criterion checked).
`extraction` is not a task's to claim: it stays a launch's explicit read-only operation.

Every field is optional in form, and `ops/task-spec.mjs` is the one judge. **Lint** fails a field of the wrong shape, a
field the block does not have, an output naming a criterion the task lacks, an input's `from` outside `depends_on`, a
capability or surface not in the catalogue and, for an open `feature`, `bugfix`, `refactor` or `hook`, a block with
no `effects.writes`. A closed task's capabilities and surfaces are not checked against the catalogue, which moves on
after it closes. With `backlog.requireSpec: true`, lint also fails a missing block (`spec_missing`) for tasks
created from the rollout date, **2026-11-27**, on the same open kinds. Older tasks keep their dispatch-only hold;
with `requireSpec` false or unset lint adds no missing-block refusal. **`backlog ready`** adds three codes:

- `spec_missing`, on an open `feature`, `bugfix`, `refactor` or `hook` with no block. With
  `backlog.requireSpec: true`, it is a holding reason and `ready` exits 1. Otherwise it is only a warning:
  under `warnings` in `--json`, or on stderr in text, with the verdict and exit code unchanged.
- `output_unmapped`, a reason, for an output with no criteria or naming a missing one, and for a criterion no output
  names, unless it covers `suite-green`.
- `capability_unknown`, a reason, for a capability not in the catalogue.

A reason holds a task back as any other does (BATCH and PROGRAM drop it), so declaring a block commits a task to it. The
block is required for those four kinds when `backlog.requireSpec: true` (on in Orbit, off by default for adopters).
Adopters opt in through `.orbit/config.json`; setting it to `false` restores warning-only readiness. The mint skill asks for it, and the
dispatch brief prints it under the objective. A custom backlog's free-text `spec` string is printed as it was and is
not judged.

**A starter block.** Where the project sets `backlog.specBlock: starter` (docs/CONFIG.md; Orbit's own config does), `backlog kind
<id> feature|bugfix|refactor|hook` gives an open task with no block this starter, so a minted task cannot quietly go
without one:

```yaml
spec:
  effects:
    writes: []
  consequence: unfilled
  complexity: unfilled
```

Lint refuses it until it is filled: `spec.consequence: the starter is unfilled`, the same for `complexity`, and
`spec.effects.writes: required` for the empty writes. A task that already has a block, and every other kind, is left
alone. Under the default, `optional`, `kind` adds no block.

The catalogue is `templates/capabilities.yaml`, and it holds three lists:

- `capabilities`: what a task can need, each `provided_by` the `machine` (`node-tests`, `gh-api`, `shell-zsh`,
  `macos-only`, `design-map`) or the `route` (`browser`, `plugin-hooks`, `session-resume`).
- `surfaces`: the named surfaces `effects.changes` draws on (`cli-surface`, `config-schema`, ...).
- `routes`: one row per (harness, model) in `chain/harnesses.mjs`, with the harness's `efforts`, `hooks`, `metering`,
  `resume`, `max_context` and `tools`, the `provided_by: route` capabilities it has. `tests/backlog-spec.test.mjs` pins
  these rows to the registry, so a new harness or model row fails that test until it has a route here.

Adding an id is an ordinary pull request. Nothing refuses a route for a missing capability yet: the planner tasks read
the catalogue for that.

## Adding or changing a kind

A template is code: it changes only through an ordinary pull request, with its tests. To add a kind, add
`templates/kinds/<kind>.md` with both sections and at least one required tag (with `suite-green`), name real test
files as its models, and run `npm test`. A changed `required` list applies to every open task of that kind, so tag
their criteria in the same pull request, or lint fails on them.

## Suggestions go to memory, not to the template

An agent that thinks a template is wrong or missing something does not edit it, in a mint or in a dispatched task
that is not about templates. It records the observation as a memory (docs/MEMORY.md): a topic file, then
`orbit memory inbox-add`. The operator reviews those and changes the template through a pull request.

Templates are Orbit's only for now: a project-level override is left for later.
