---
plan_version: 1
batch: p12-aristotle
title: "Aristotle in its dependency order: voice, session, teaching session, Ops row"
engine:
  provider: codex
  model: "gpt-6-astra"
  reasoning_effort: high
  reason: "operator: move the remaining Fable load onto Codex's frontier model at high effort (the operator, 2026-10-25), since Claude's 7d window is at 87% and Codex's at 10%"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-aristotle/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-aristotle-unit-{unit}"
  branch: "feat/p12-aristotle-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 60
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: nf-mvk74ldr6tku
    title: "Aristotle voice: optional Kokoro worker, deterministic listening rules and project pronunciation"
    scope:
      tasks: [NF-MVK74LDR6TKU]
    acceptance:
      - "Every acceptance criterion of NF-MVK74LDR6TKU holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MVK74LDR6TKU is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The design is docs/research/aristotle-voice-and-brake-launch.md (RS-MVFZNDSK9SZE, DONE); the unit implements it and does not reopen it. The Kokoro worker is optional and proved with a stub worker; no model download runs in the tests."
      - "Live qualification: AC4's manual Mac probe of actual Kokoro playback needs the optional worker installed, its model on disk and an audio device, which a Codex unit's sandbox may not reach. The unit runs it if it can and records the command and result in the task body; if the sandbox refuses it (no device, no model, a denied download), the unit lands the fixture-proved worker, client and adapter, records the exact refusal, leaves AC4 unmarked and routes the task `ops` (`access`: the operator runs the manual probe), ending routed rather than closed. A green CI run never stands in for the probe."
    checks:
      - "node --test tests/aristotle-speech.test.mjs tests/aristotle-worker.test.mjs"
      - "node --test tests/aristotle-speech.test.mjs"
      - "node --test tests/aristotle-speech.test.mjs tests/config.test.mjs tests/scan.test.mjs"
      - "node --test tests/aristotle-worker.test.mjs tests/aristotle-speech.test.mjs"
      - "node --test tests/operator-docs.test.mjs && grep -q speech.pronunciationFile docs/CONFIG.md && grep -q Kokoro docs/ARISTOTLE-VOICE.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mvk74o9grdit
    title: "Aristotle session: digest launch, shared sandbox profile, audio boundary and host exit"
    scope:
      tasks: [NF-MVK74O9GRDIT]
    acceptance:
      - "Every acceptance criterion of NF-MVK74O9GRDIT holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MVK74O9GRDIT is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "After NF-MVK74LDR6TKU in this lane. No new backlog workspace or second sandbox-builder implementation, as the task says."
      - "Live qualification: AC3's live Mac qualification (real provider permissions and live audio through NF-MVK74LDR6TKU's client) is the same: the unit runs it if its sandbox allows and records the evidence; otherwise it lands the fixture-proved launcher, digest and adapter, records the exact refusal, leaves the live part unmarked and routes the task `ops` (`access`), ending routed. Tests with provider transcript fixtures never stand in for the live record."
    checks:
      - "node --test tests/aristotle-session.test.mjs tests/ops-brainstorm.test.mjs"
      - "node --test tests/aristotle-session.test.mjs"
      - "node --test tests/aristotle-session.test.mjs tests/aristotle-speech.test.mjs"
      - "node --test tests/aristotle-session.test.mjs tests/operator-docs.test.mjs && grep -q 'memory inbox-add' docs/ARISTOTLE-SESSION.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mv8rzejaf8x2
    title: "Aristotle: orbit aristotle, a read-only teaching session that baselines the operator's understanding of the repo and teaches it from the record"
    scope:
      tasks: [NF-MV8RZEJAF8X2]
    acceptance:
      - "Every acceptance criterion of NF-MV8RZEJAF8X2 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV8RZEJAF8X2 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "After the two units before it in this lane. Its AC7 is the task's own restriction and stands whatever the program says about the 2026-10-15 coordination freeze: this unit does not change plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs or .github/workflows/test.yml (it may import from brainstorm_brief without changing it), and its `git diff --quiet` check on those files holds."
    checks:
      - "node --test tests/aristotle-brief.test.mjs"
      - "node --test tests/aristotle.test.mjs tests/aristotle-session.test.mjs"
      - "node --test tests/aristotle.test.mjs tests/aristotle-speech.test.mjs"
      - "node --test tests/aristotle.test.mjs tests/aristotle-bar.test.mjs"
      - "node --test tests/aristotle-brief.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs && grep -q aristotle lib/operator-help.mjs && shellcheck -S warning bin/orbit"
      - "git diff --quiet $(git merge-base HEAD origin/main) HEAD -- plugin/lib/config.mjs ops/einstein_qualify.mjs ops/brainstorm_brief.mjs .github/workflows/test.yml && node --test tests/scan.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mv8rzeja9y3w
    title: "Aristotle row in Ops: open a teaching session in a new tab, with a read-only preview of the learner profile"
    scope:
      tasks: [NF-MV8RZEJA9Y3W]
    acceptance:
      - "Every acceptance criterion of NF-MV8RZEJA9Y3W holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV8RZEJA9Y3W is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "After NF-MV8RZEJAF8X2 in this lane; modelled on the EINSTEIN row as the task says."
    checks:
      - "node --test tests/ops-aristotle.test.mjs"
      - "node --test tests/ops-aristotle.test.mjs && zsh -n ops/ops_menu.zsh"
      - "grep -q '^## ARISTOTLE' docs/OPS-MENU.md && grep -q 'ops-aristotle.test.mjs' docs/OPS-MENU.md && grep -q 'Ops' docs/ARISTOTLE.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-aristotle

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `aristotle`: 4 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
