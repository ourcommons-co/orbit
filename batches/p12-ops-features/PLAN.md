---
plan_version: 1
batch: p12-ops-features
title: "Ops features with design judgement, the brand before the icon that uses it"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "capability: operator-facing features with design judgement in the Ops views and the brand, the operator's engine rule (Opus where needed)"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-ops-features/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-ops-features-unit-{unit}"
  branch: "feat/p12-ops-features-unit-{unit}"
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
  - id: en-mv3iag6awq82
    title: "Render Markdown low-fi in every Ops text view through one module"
    scope:
      tasks: [EN-MV3IAG6AWQ82]
    acceptance:
      - "Every acceptance criterion of EN-MV3IAG6AWQ82 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MV3IAG6AWQ82 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test tests/ops-markdown.test.mjs"
      - "node --test tests/ops-backlog.test.mjs tests/ops-ui.test.mjs tests/ops-markdown.test.mjs"
      - "grep -q 'ops-markdown' docs/OPS-MENU.md && grep -qi 'markdown' docs/STYLE.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mv3iafk5fx90
    title: "Add a text wordmark and a mark for Orbit, and show them on the Ops header, orbit help and install"
    scope:
      tasks: [NF-MV3IAFK5FX90]
    acceptance:
      - "Every acceptance criterion of NF-MV3IAFK5FX90 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV3IAFK5FX90 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "docs/STYLE.md (EN-MV3IAFFWEXJ0, DONE) holds the brand's rules; the wordmark and mark follow it and are recorded there."
    checks:
      - "node --test tests/brand.test.mjs"
      - "node --test tests/brand.test.mjs tests/operator-help.test.mjs tests/ops-ui.test.mjs tests/install.test.mjs"
      - "grep -q '^## Wordmark' docs/STYLE.md && test -f assets/wordmark.txt && test -f assets/mark.svg"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mv3iafohjg2b
    title: "Give Agent Deck.app Orbit's icon and tell the operator how to open it at the end of install"
    scope:
      tasks: [EN-MV3IAFOHJG2B]
    acceptance:
      - "Every acceptance criterion of EN-MV3IAFOHJG2B holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MV3IAFOHJG2B is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "After NF-MV3IAFK5FX90 in this lane (the mark it uses). install.sh is a bash file: `shellcheck -S warning install.sh`; only `install.sh --check` is run, never an install."
    checks:
      - "node --test tests/agent-deck.test.mjs tests/adopt.test.mjs"
      - "node --test tests/install.test.mjs tests/operator-help.test.mjs"
      - "grep -q -- '--open' lib/operator-help.mjs && grep -q 'Agent Deck' README.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mv8s57rusflf
    title: "Dispatch a backlog task to a headless Claude or Codex session from the command line, as Ops does in a terminal"
    scope:
      tasks: [NF-MV8S57RUSFLF]
    acceptance:
      - "Every acceptance criterion of NF-MV8S57RUSFLF holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV8S57RUSFLF is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The command is proved with stub `claude` and `codex` binaries on a scratch PATH; no real session is launched by the tests."
    checks:
      - "node --test tests/dispatch-headless.test.mjs"
      - "grep -rq 'dispatch.*--headless' docs/"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mv64mqq8n2h1
    title: "Let a seedling obtain an authenticated second opinion without exposing credentials"
    scope:
      tasks: [NF-MV64MQQ8N2H1]
    acceptance:
      - "Every acceptance criterion of NF-MV64MQQ8N2H1 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV64MQQ8N2H1 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The credential boundary stays: the seedling's shell children still cannot read the reviewer's credential files; the authenticated path runs on the host side."
    checks:
      - "node --test tests/ops-brainstorm.test.mjs"
      - "node --test tests/ops-brainstorm.test.mjs tests/brainstorm-brief.test.mjs"
      - "grep -q 'authenticated review' docs/OPS-MENU.md && node --test tests/operator-docs.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mvfzlfhgdp7f
    title: "Speak a tab's state change by its task name, with a Ghostty bell flash: needs your input, finished, merged"
    scope:
      tasks: [NF-MVFZLFHGDP7F]
    acceptance:
      - "Every acceptance criterion of NF-MVFZLFHGDP7F holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MVFZLFHGDP7F is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Speech and the bell are optional and off where the platform lacks them; the tests stub `say` (or the configured speaker) and the terminal."
    checks:
      - "node --test tests/tab-speech.test.mjs"
      - "node --test tests/tab-speech.test.mjs && node --test tests/ops-ui.test.mjs"
      - "grep -qx 'bell-features = attention,title,border' ghostty/config.ghostty && ! grep -qE '^bell-features.*(system|audio)' ghostty/config.ghostty"
      - "grep -q 'Spoken cues' docs/OPS-MENU.md && grep -q 'OPS_TAB_SPEAK' docs/OPS-MENU.md && grep -q 'tab-speech.test.mjs' docs/OPS-MENU.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvis4rqr05c7
    title: "Show a completion view for an ended program: run stats, tasks closed, routed to the operator, faults and fixes"
    scope:
      tasks: [T-MVIS4RQR05C7]
    acceptance:
      - "Every acceptance criterion of T-MVIS4RQR05C7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVIS4RQR05C7 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "The view reads `program status --json` of an ended program; it writes nothing to the program's state."
    checks:
      - "node --test tests/ops-program-watch.test.mjs"
      - "node --test tests/ops-program-watch.test.mjs tests/ops-tooling.test.mjs"
      - "grep -q 'completionDetail' docs/OPS-MENU.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-ops-features

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `ops-features`: 7 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
