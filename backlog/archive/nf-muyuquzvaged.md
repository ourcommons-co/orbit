---
id: NF-MUYUQUZVAGED
title: Forecast machine load from where programs and their batched units stand
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - NF-MUYUKL4H12R2
  - RS-MUY1I472NRM5
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    text: "Load history: every LOAD poll and every `orbit load check` appends one sample (time, memory, cpu_idle_pct, gpu, processes, and the ids of the BATCH units running on the machine at that moment) to ~/.cache/orbit/load-history.jsonl, kept to the last 14 days. Units come from the local program and run state, read only. A sample with a null reading keeps the null and its reason. tests/load-forecast.test.mjs drives the append and the pruning over a temporary HOME and fixture run state."
    check:
      command: "node --test tests/load-forecast.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "ops/load_forecast.mjs exports forecastLoad(history, programs, { horizonMin, minSamples }): from the history it estimates each unit kind's typical load while running (the median of its samples, the attribution method taken from RS-MUY1I472NRM5's recommendation), then sums it over the units running now and those the programs will dispatch next within the horizon, per 15-minute slot. A kind with fewer than minSamples samples is reported as `insufficient` with its count, never filled with a constant. tests/load-forecast.test.mjs pins the result over fixture history and programs: running-only, queued units entering the horizon, an insufficient kind, and an empty history."
    check:
      command: "node --test tests/load-forecast.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "`orbit load forecast [--horizon <minutes>] [--json]` prints the forecast per slot, marks each slot where the forecast memory or CPU would cross the LOAD thresholds, and names the insufficient kinds; it exits 0, or 2 on usage. It writes nothing, not even a history sample; the LOAD pane gains a forecast line (the first slot that crosses a threshold, or `no pressure forecast`). Tested in tests/load-forecast.test.mjs and tests/ops-load.test.mjs."
    check:
      command: "node --test tests/load-forecast.test.mjs tests/ops-load.test.mjs && grep -q 'orbit load forecast' bin/orbit"
      expected_exit: 0
  - id: AC4
    done: true
    text: "chain/briefs/SUPERVISOR.md tells the supervisor to read `orbit load forecast --json` before dispatching a unit and to hold or serialise units whose dispatch the forecast marks as crossing a threshold, so planned parallelism does not cause CI races, timeouts or parallel waits. tests/batch-briefs.test.mjs pins the sentence."
    check:
      command: "grep -q 'orbit load forecast' chain/briefs/SUPERVISOR.md && node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's LOAD section describes the history file, the forecast line and `orbit load forecast`, and its \"Behaviour the tests pin\" list names tests/load-forecast.test.mjs; docs/BATCH.md says how the supervisor uses the forecast."
    check:
      command: "grep -q 'orbit load forecast' docs/OPS-MENU.md && grep -q 'load-forecast.test.mjs' docs/OPS-MENU.md && grep -q 'orbit load forecast' docs/BATCH.md"
      expected_exit: 0
  - id: AC6
    done: true
    covers: suite-green
    text: "The whole suite passes, shellcheck -S warning on bin/orbit included."
    check:
      command: "npm test && shellcheck -S warning bin/orbit"
      expected_exit: 0
---

NF-MUYUKL4H12R2 shows the machine's load now and lets an agent ask before it starts heavy work. The operator also
wants a forecast: the load to expect from where programs and their batched units stand and what they will dispatch
next, so planning can choose how much to run in parallel before the machine chokes, rather than finding out from
CI races and timeouts.

A forecast needs history to stand on, so this task records load samples tagged with the units running at the time,
learns each unit kind's typical load from them, and projects it over the units running and about to start. It
waits on NF-MUYUKL4H12R2 (the sensor, the LOAD row and `orbit load check` it extends) and on RS-MUY1I472NRM5,
whose report decides how load is attributed to units and how many samples are enough; follow that report where it
differs from the defaults here.

Agent decision (2026-10-08, yolo): a median per unit kind over local samples, with `insufficient` below a minimum sample count, not fixed per-kind constants. Why: RS-MUY1I472NRM5 forbids inventing universal resource constants, and a median over local history is simple to check and replace. Alternatives: a regression on points and kind; per-task estimates written into plans.
Agent decision (2026-10-08, yolo): the forecast advises (pane line, supervisor brief) and never blocks a dispatch. Why: a forecast can be wrong; `orbit load check` and the headroom pre-flight already refuse on the actual reading. Alternatives: block dispatch when a slot crosses a threshold.
Agent decision (2026-10-08, yolo): depend on RS-MUY1I472NRM5 as well as NF-MUYUKL4H12R2. Why: the research sets the attribution method and sample sufficiency the forecast relies on. Alternatives: build now and calibrate later.

Agent decision (2026-10-08, yolo): attribute local RSS and CPU cores to each launched agent's process tree; take a median per distinct unit before a median per kind, requiring five units by default. Why: the research specifically rejects charging unrelated machine load to units and counting correlated polls as independent samples. Alternatives: admit only samples with one tracked unit and no untracked sessions.

Agent decision (2026-10-08, yolo): estimate dispatch times from completed local units' median durations, respect stage/lane order and holds, and leave successor timing unknown when a predecessor has no duration evidence or exceeds its typical duration. Use machine baselines only while at most fifteen minutes old. Why: this gives the horizon evidence without inventing universal duration or resource constants; stale load cannot establish current headroom. Alternatives: fixed durations, projecting every queued unit immediately, or treating old readings as current.

Agent decision (2026-10-08, yolo): warn on projected Linux available memory below its existing LOAD boundary and on macOS reclaimable exhaustion or already-observed kernel pressure. Why: RSS is measurable but cannot predict macOS kernel pressure levels; the distinction is explicit in the docs and forecast remains advisory. Alternatives: invent a pressure-to-RSS conversion or omit macOS memory forecasts.
