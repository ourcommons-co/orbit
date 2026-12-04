---
id: DO-MX8EAF8ZG43Y
title: Define YOLO once, correct the stale hook claims for Codex and Antigravity, and reconcile the PROVIDERS launch table
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on:
  - EN-MX8E8MBFNQLP
blocked_reason: null
created: 2026-12-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-04-yolo-mode-and-migration-revisit.md", session: 3e4c0768-d48b-491b-8432-18fb9c182e3e }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "One definition of YOLO is used in docs/GLOSSARY.json (the YOLO entry), docs/CONFIG.md (the `yolo` and `yolo.migrations` rows), the YOLO pane prose in ops/ops_menu.zsh and the `orbit yolo` help in lib/operator-help.mjs. Each says, in the same words where the space allows: yolo is the operator's standing approval, for one repository on one machine, for agents to work and land without asking; it removes each harness's permission prompts; it adds no limits of its own beyond Orbit's guards; and its migration ceiling is a rule the agent is told, not a check. None still calls the ceiling something yolo enforces."
    check:
      command: "for f in docs/GLOSSARY.json docs/CONFIG.md ops/ops_menu.zsh lib/operator-help.mjs; do grep -q 'standing approval' $f && grep -q 'not a check' $f || exit 1; done && node -e \"JSON.parse(require('fs').readFileSync('docs/GLOSSARY.json','utf8'))\" && node --test tests/operator-help.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The claims that Codex or Antigravity run no Orbit hooks are gone, and each corrected claim matches the code: Codex runs the installed-copy guard and the rule guard through `codex/hooks/pre-tool.mjs` (installed by lib/codex-hooks.mjs:22-32, which also installs SessionStart, PreCompact, PostToolUse and Stop hooks), Antigravity runs both through `plugin/antigravity/orbit/hooks/pre-tool.mjs`, and lib/inbox.mjs:23 delivers Codex's inbox by `hook`. Corrected: the AGENTS.md guard table (the column 'In a Codex or Mirror session' and its first row's 'no: a Claude plugin hook; only the commit guard below holds') and the sentence beginning 'The plugin's other hooks (rule bypass, worktree claim and isolation, the ask guard) are Claude-only too'; the Codex row of docs/DRAIN.md's delivery table (line 407: `prose`, 'No hooks'); the note in docs/superpowers/specs/2026-10-06-yolo-mode-design.md near lines 9-10 ('including Codex's lack of Claude hooks and worktree self-claim'), with a dated amendment for its Known limits bullet and its 'Known gap' line near 164; the comments at lib/codex-agents.mjs:18 and ops/task_brief.mjs:65."
    check:
      command: "! grep -q 'a Claude plugin hook; only the commit guard below holds' AGENTS.md && ! grep -q 'are Claude-only too' AGENTS.md && ! grep -qE 'Codex \\| .prose. \\| No hooks' docs/DRAIN.md && ! grep -q \"including Codex's lack of Claude hooks\" docs/superpowers/specs/2026-10-06-yolo-mode-design.md && ! grep -q 'Codex runs no hooks' lib/codex-agents.mjs && ! grep -q 'Codex has no hooks' ops/task_brief.mjs && grep -q \"codex: 'hook'\" lib/inbox.mjs && grep -q 'pre-tool.mjs' lib/codex-hooks.mjs && test -f plugin/antigravity/orbit/hooks/pre-tool.mjs && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: docs-accurate
    text: "What stays true stays written: AGENTS.md still says Mirror runs no Orbit hooks and keeps its rules from its brief, that the ask guard and the stop guard are Claude-only, and that Antigravity has no stop event (plugin/antigravity/orbit/hooks.json has no Stop entry). The AGENTS.md sentence that tests/operator-docs.test.mjs:119 pins (the `orbit mint --from <draft>` sentence) is unchanged."
    check:
      command: "grep -q 'Mirror' AGENTS.md && grep -qi 'ask guard' AGENTS.md && grep -qi 'stop guard' AGENTS.md && grep -qi 'no stop event' AGENTS.md && ! grep -q '\"Stop\"' plugin/antigravity/orbit/hooks.json && grep -qF 'An operator-requested mint through `orbit mint --from <draft>` includes its push and pull request; merge still waits for yolo or the operator.' AGENTS.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "The launch table in docs/PROVIDERS.md matches the code: the rows citing chain/program-start.mjs and chain/program-runtime.mjs (neither file exists) are removed, along with the two flow rows near lines 93-94 that name them; three rows cite ops/pm_mint.mjs (Claude `--permission-mode` `dontAsk` with its `--settings`, Codex with the `orbit_mint` permission profile, Antigravity with `--dangerously-skip-permissions`, which it passes whether or not yolo is on, at :180); one row cites the REFRESH drafter in ops/refresh_propose.mjs (`--json-schema` with its isolation words); the SEEDLING Claude row says `--dangerously-skip-permissions` is added only in yolo (ops/brainstorm.mjs:346); every row's line number is re-pinned where the launch moved."
    check:
      command: "! grep -qE 'chain/program-(start|runtime)\\.mjs' docs/PROVIDERS.md && test $(grep -cE '^\\| .ops/pm_mint\\.mjs:[0-9]+' docs/PROVIDERS.md) -ge 3 && grep -qE '^\\| .ops/refresh_propose\\.mjs:[0-9]+' docs/PROVIDERS.md && grep -E '^\\| .ops/brainstorm\\.mjs:[0-9]+. \\| SEEDLING.*\\| Claude Code \\|' docs/PROVIDERS.md | grep -qi 'yolo'"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "docs/PROVIDERS.md no longer promises a check that does not exist. The preamble sentence saying every flag the launch table attributes to a file is checked by tests/operator-docs.test.mjs is replaced by one that says the table is reconciled by hand, gives the date of this reconciliation, and tells the reader to recheck a row against its file before relying on it. No doc test is added or restored."
    check:
      command: "! grep -qF 'launch table attributes to a file is checked by' docs/PROVIDERS.md && grep -qiF 'reconciled by hand' docs/PROVIDERS.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "orbit yolo status --json: { state, since, reason, limits, migrations: { policy, enforced } }", from: EN-MX8E8MBFNQLP }
    - { kind: path, ref: lib/codex-hooks.mjs }
    - { kind: path, ref: codex/hooks/pre-tool.mjs }
    - { kind: path, ref: plugin/antigravity/orbit/hooks.json }
    - { kind: path, ref: lib/inbox.mjs }
    - { kind: path, ref: ops/pm_mint.mjs }
    - { kind: path, ref: ops/refresh_propose.mjs }
  outputs:
    - { kind: doc, ref: docs/GLOSSARY.json, ac: [AC1] }
    - { kind: doc, ref: AGENTS.md, ac: [AC2, AC3] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC4, AC5] }
  effects:
    writes: ["AGENTS.md", "docs/GLOSSARY.json", "docs/CONFIG.md", "docs/DRAIN.md", "docs/PROVIDERS.md", "docs/superpowers/specs/2026-10-06-yolo-mode-design.md", "ops/ops_menu.zsh", "lib/operator-help.mjs", "lib/codex-agents.mjs", "ops/task_brief.mjs", "tests/operator-help.test.mjs", "backlog/do-mx8eaf8zg43y.md"]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2407d-eefe-7230-822c-0a59cfb5bf0e, usage: { input: 85832, cache_read: 1365504, output: 7415 }, context_pct: 21.2 }
---

Three kinds of drift in the docs about yolo and the harnesses, fixed in one pull request.

**(a) YOLO is defined three ways.** docs/GLOSSARY.json (the YOLO entry, around lines 120-124) calls it the
authorization to land "within its migration ceiling"; docs/CONFIG.md (lines 105-106) calls it a switch that removes
permission prompts, with the ceiling as a migration control; the Ops pane (ops/ops_menu.zsh:134-136) and operator
help (lib/operator-help.mjs:466-469) call it a prompt bypass. Write one definition and use it in all four: it is the
operator's standing approval, for one repository on one machine, for agents to work and land without asking; it
removes each harness's permission prompts; it adds no limits of its own beyond Orbit's guards; its migration ceiling
is a rule the agent is told, not a check. The ceiling's three values stay described in CONFIG as they are.

**(b) Stale claims that Codex or Antigravity run no Orbit hooks.** The code says otherwise. `lib/codex-hooks.mjs`
(lines 22-32) installs SessionStart, SessionEnd, PreCompact, PreToolUse (`Bash|apply_patch|Edit|Write`, the
installed-copy guard and the rule guard's `judge()` in `codex/hooks/pre-tool.mjs`), PostToolUse and Stop (the inbox,
`codex/hooks/inbox.mjs`). `codex/hooks/session-start.mjs` claims the session's worktree and gives the yolo rules and
the pack. Antigravity runs SessionStart, PreToolUse (the same `judge()`, in
`plugin/antigravity/orbit/hooks/pre-tool.mjs`) and PreInvocation (`plugin/antigravity/orbit/hooks.json`). lib/inbox.mjs:23
records Codex's and Antigravity's inbox delivery as `hook`. The stale places are listed in AC2. The design record is a
historical document: correct its status note at the top, and add a dated amendment for the body's Known limits
bullet and its "Known gap" line rather than rewriting them.

What stays true and must stay written: Mirror runs no Orbit hooks; the ask guard and the stop guard are Claude-only;
Antigravity has no stop event. Check each claim you write against the hook files before writing it.

**(c) The PROVIDERS launch table has drifted from the code.** Verified at fb83ff1: two rows cite
`chain/program-start.mjs:140` and `chain/program-runtime.mjs:511`, and neither file exists; ops/pm_mint.mjs has three
launches with no row (Claude at :151, Codex at about :165, Antigravity at :180, where it passes
`--dangerously-skip-permissions` unconditionally); the REFRESH drafter (ops/refresh_propose.mjs:589, `claudeDrafter`)
has no row; the SEEDLING Claude row lists `--dangerously-skip-permissions` as if always passed, though
ops/brainstorm.mjs:346 adds it only in yolo; and several line numbers have moved (the SEEDLING Claude row cites :352
for a launch at :344-350). The table's own preamble says tests/operator-docs.test.mjs checks every row, but that
check was removed on 2026-11-28 (commit 5ca7a2a), when the operator narrowed that test to structural link, CLI and
config checks. So the promise is stale too. This task does not bring the check back: it corrects the promise (AC5)
and reconciles the rows by hand. A mechanical check belongs with the one permissions table the plan parks as phase 3,
where the page can be checked against a single source.

## Decisions

Operator decision (2026-12-04): fix both: the same limits on what an agent may touch in every harness, enforced by Orbit, and the same prompt behaviour in every harness. Why: the operator's answer to the three options offered ("We should fix both 1 & 2"). Alternatives: limits only; prompt behaviour only; neither, fixing just the badge wording and the stale table.

Agent decision (2026-12-04, yolo): correct the preamble's promise and reconcile the table by hand, without restoring the launch-table test. Why: the operator narrowed tests/operator-docs.test.mjs to structural link, CLI and config checks on 2026-11-28 (commit 5ca7a2a), and an agent does not reverse that without being asked; the operator may choose to restore a narrow check at review. Alternatives: restore the removed check under a new test name (rejected: it reverses a deliberate operator simplification made six days earlier); check only that each cited file exists (rejected: still a doc test of the kind the narrowing removed, and it would miss moved lines).

Agent decision (2026-12-04, yolo): this task depends on EN-MX8E8MBFNQLP rather than running beside it. Why: both edit ops/ops_menu.zsh, docs/CONFIG.md, docs/OPS-MENU.md and the operator help, and the definition here should describe the reworded status that task pins. Alternatives: run both at once and merge whichever lands second (rejected: the same lines in four files, so a certain conflict); fold both into one task (rejected: one is a behaviour change with a changelog fragment, the other docs only, and the plan sized them apart).

## What this task does not do

It changes no behaviour: no hook, guard, launch flag or default. It does not add a per-harness permissions row to the
status (the plan's parked phase 3) or touch the migration ceiling's meaning. It does not reword the YOLO status line
or badge, which EN-MX8E8MBFNQLP owns.

Related: EN-MX8E8MBFNQLP (prerequisite), EN-MX8EHPJ8QG94, the initiative that lists both.

## Execution evidence

Agent decision (2026-12-04, yolo): extend only the public YOLO help test and retain the historical design body with a dated provider-hook amendment. Why: the task requires a stable operator definition while preserving the historical record and the operator's narrowed doc-test scope. Alternatives: rewrite the historical Known limits and Known gap text (rejected: destroys the design record the task explicitly preserves); add a launch-table regression test (rejected: reverses the operator's deliberate test narrowing).

AC1–AC5 check commands pass locally. Operator help/docs and generality scan pass (39 tests); zsh syntax passes.
Closure is proposed, conditional on final-head ci-ok and merge. AC6 remains unset for CI evidence in the PR body.
The launch rows were reviewed against their argv constructors and shared adapters on 2026-12-04.
