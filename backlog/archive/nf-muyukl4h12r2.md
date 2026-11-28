---
id: NF-MUYUKL4H12R2
title: Add a LOAD row to Ops and an orbit load check that agents run before heavy local work
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    text: "chain/headroom.mjs gains readGpu, read with the other machine readers and shown in its JSON and line: macOS from `ioreg -r -d 1 -c IOAccelerator` (PerformanceStatistics \"Device Utilization %\"), Linux from `nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits` where it exists, otherwise `{ value: null, reason }`. A new DEFAULT_THRESHOLDS key gpuWarnPct (default 90) makes a high reading warn `headroom-gpu`; GPU never blocks, and a null GPU reading warns headroom-unknown like the others. tests/headroom.test.mjs covers both platforms' parsing with a fake sh, the null reason when the tool is missing or its output unparseable, and the threshold at, above and below."
    check:
      command: "node --test tests/headroom.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "A new module ops/load.mjs builds the LOAD pane and row from a headroom reading as pure functions (loadPane(reading, thresholds, { width }) and loadRow(reading, thresholds)): one line each for memory (pressure level and reclaimable GB on macOS, available share on Linux), CPU idle %, GPU utilisation %, processes against the per-user limit, and the verdict; an unreadable resource shows its reason, never 0. The row reads `LOAD · <level> <worst resource>` (for example `LOAD · warn memory`). It reads only the machine readers (memory, cpu_idle_pct, gpu, processes), never gh, so the pane never waits on the network. tests/ops-load.test.mjs pins the lines and the row over fixture readings (normal, warn, critical, all-null), with ANSI stripped before matching, and digests a fixture tree before and after to show the view writes nothing."
    check:
      command: "node --test tests/ops-load.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "`orbit load check [--mem-gb <n>] [--cpu <cores>] [--json]` (bin/orbit routes `load` to ops/load.mjs) answers an agent about to start heavy local work (a full test suite, a build, a model or a parallel fan-out): exit 0 when it fits, 1 when starting it would choke the machine, 2 on usage. It refuses (exit 1) when memory pressure is warn or critical, when --mem-gb exceeds the reclaimable (macOS) or available (Linux) memory, or when --cpu exceeds the idle cores (idle share times the core count); an unreadable resource never refuses and is named in the output. --json prints the reading, the verdict and each refusal reason. tests/ops-load.test.mjs drives the check over injected readings for each exit code and asserts bin/orbit's routing and its usage line."
    check:
      command: "node --test tests/ops-load.test.mjs && grep -q 'orbit load check' bin/orbit"
      expected_exit: 0
  - id: AC4
    done: true
    text: "ops/ops_menu.zsh shows LOAD as a row after TOKENS with no number key, its row text from loadRow and its preview pane from loadPane, rebuilt on the same poll as TOKENS; Enter on it opens the full-screen pane. The wiring is pinned at source level (always run) in tests/ops-ui.test.mjs, and the real menu function against a throwaway checkout behind `{ skip: NO_ZSH }`."
    check:
      command: "node --test tests/ops-ui.test.mjs && grep -q 'load.mjs' ops/ops_menu.zsh"
      expected_exit: 0
  - id: AC5
    done: true
    text: "chain/briefs/AGENT.md tells a unit agent to run `orbit load check` (with --mem-gb or --cpu when it can estimate them) before heavy local work and, on exit 1, to wait and re-check or run the work serially instead of in parallel, rather than starting it and racing CI or timing out. tests/batch-briefs.test.mjs pins the sentence."
    check:
      command: "grep -q 'orbit load check' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md gains a \"LOAD: machine load\" section (what each line reads, the row text, the gpuWarnPct threshold, `orbit load check` and its exit codes), the full menu order names LOAD after TOKENS, and its \"Behaviour the tests pin\" list names tests/ops-load.test.mjs. docs/CONFIG.md's chain.headroom lists gpuWarnPct."
    check:
      command: "grep -q '^## LOAD' docs/OPS-MENU.md && grep -q 'ops-load.test.mjs' docs/OPS-MENU.md && grep -q 'gpuWarnPct' docs/CONFIG.md"
      expected_exit: 0
  - id: AC7
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on ops/ops_menu.zsh and shellcheck -S warning on bin/orbit included."
    check:
      command: "npm test && zsh -n ops/ops_menu.zsh && shellcheck -S warning bin/orbit"
      expected_exit: 0
---

Agents start memory- and CPU-heavy local work (full test suites, builds, parallel subagents) without knowing what the
machine has left, so parallel units choke each other: CI races, timeouts and waits that running serially would have
avoided. The operator wants machine load visible in Ops and an answer an agent can ask before it starts such work.

Orbit already reads most of it: `chain/headroom.mjs` (`orbit chain headroom`) has memory pressure, CPU idle and the
process table, but only as a pre-flight for a new BATCH lane and a compact line in the BATCH pane. This task adds a
GPU reading, gives the machine readings their own Ops row (LOAD), and adds `orbit load check`, a per-task question
("may I start something that needs N GB and M cores?") that `chain/briefs/AGENT.md` tells unit agents to ask.

Out of scope: a forecast of load from where programs and their batched units stand. That needs load history and
calibration first; RS-MUY1I472NRM5 (PM forecast and resource-limit calibration) is where that evidence is gathered,
and a forecast task should follow from it. Also out of scope: changing the BATCH lane pre-flight's blocks.

Agent decision (2026-10-08, yolo): extend chain/headroom.mjs's readers and add ops/load.mjs, rather than a new sensor. Why: the readers, their null-with-reason rule and their tests already exist; a second sensor would disagree with the pre-flight. Alternatives: a standalone ops/load.mjs sensor; putting LOAD inside TOKENS.
Agent decision (2026-10-08, yolo): GPU warns but never blocks, and `orbit load check` refuses on memory and CPU only. Why: on Apple silicon memory is unified, so memory pressure already carries GPU memory, and utilisation alone is a poor reason to stop work. Alternatives: a --gpu flag that refuses above gpuWarnPct.
Agent decision (2026-10-08, yolo): type EN rather than NF. Why: it extends the existing headroom sensor. Alternatives: NF.

Related: RS-MUY1I472NRM5 (forecast and resource-limit calibration, the follow-up's evidence), EN-MUXKKWN33GG3 (done:
plan limits that steer dispatch, the model side of headroom).

Agent decision (2026-10-08, yolo): show the busiest GPU and preserve each device in JSON; use binary GB for memory estimates. Why: a device average could hide saturation, and the memory readers supply bytes/pages. Alternatives: average GPU utilisation; decimal GB.
Agent decision (2026-10-08, yolo): give LOAD an independent watcher at the TOKENS polling interval. Why: account fetch latency must not hold up machine readings. Alternatives: rebuild LOAD inside the TOKENS watcher.
