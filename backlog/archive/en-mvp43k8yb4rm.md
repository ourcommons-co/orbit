---
id: EN-MVP43K8YB4RM
title: Record why dispatch waits about 90s on the design-map brief
type: RS
kind: docs
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/dispatch-brief-latency.md names the slow dispatch path as it is in the code: `_task_pick`/`_task_headless` (ops/agents.zsh) call `_task_brief`, then ops/task_brief.mjs, then `designMapConsultation` and `designMapBrief`, then `readBuiltMap`, then `readMap` (ops/design_map.mjs), then `projectUnitFaults` and the generality scan (plugin/lib/generality.mjs). Every function and file the note names exists."
    check:
      command: "f=docs/research/dispatch-brief-latency.md; test -f $f && for w in _task_brief task_brief.mjs designMapConsultation designMapBrief readBuiltMap readMap projectUnitFaults generality.mjs; do grep -q \"$w\" $f || exit 1; done && grep -q 'export function designMapConsultation' lib/design-map-brief.mjs && grep -q 'function readBuiltMap' lib/design-map-brief.mjs && grep -q 'export function readMap' ops/design_map.mjs && grep -q 'export function projectUnitFaults' ops/design_map_project.mjs && grep -q '^_task_brief()' ops/agents.zsh"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the note has a `## Stage timings` section that times each dispatch step separately in fresh processes: the main-checkout sync, `git worktree add`, `_task_brief --branch`, the brief render with both maps configured, and the same render with no map configured. It also counts the full `readMap` passes one brief makes (today one over the design map and two over the project map: `projectMap()` inside `designMapBrief`, then again for `projectSearch` in `designMapConsultation`). The substance is reviewed in the pull request; the check proves only that the section, the reproduction helper and the counted call sites exist."
    check:
      command: "f=docs/research/dispatch-brief-latency.md; grep -q '^## Stage timings' $f && grep -q 'tests/helpers/dispatch-brief-benchmark.mjs' $f && test \"$(grep -c 'readBuiltMap(' lib/design-map-brief.mjs)\" -ge 3"
      expected_exit: 0
  - id: AC3
    done: true
    text: "tests/helpers/dispatch-brief-benchmark.mjs is a manual experiment, not a CI wall-clock assertion. It builds a temporary HOME and a fixture project whose config names a synthetic design map and project map, made with tests/helpers/project-map-corpus.mjs (writeCorpus) plus the term and vector indexes, as tests/helpers/project-map-benchmark.mjs does. It then times `node ops/task_brief.mjs <id> claude ...` in fresh processes, once with the maps configured and once with neither, and counts the readMap passes. It prints one JSON object with entry counts, both timings and the pass count, and exits 0. It needs no download, embedding model or provider quota. With small counts it finishes in seconds."
    check:
      command: "node tests/helpers/dispatch-brief-benchmark.mjs 64 64 | node -e 'let s=\"\";process.stdin.on(\"data\",d=>s+=d).on(\"end\",()=>{const r=JSON.parse(s);process.exit([r.withMaps,r.withoutMaps,r.readMapPasses].every(Number.isFinite)?0:1)})'"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "The note explains why a project with no `designMap.dir` in its config dispatches at once: `designMapBrief` throws 'no map configured', `designMapConsultation` then returns an empty string, and no entry is read. It gives the timeline: projectMap.dir has been in Orbit's own .orbit/config.json since 2026-10-25 (5ffac90), routed consultation came in d06dd71, and the bounded hash memo of BF-MVOJTWXUUT3B (0616717, docs/research/design-map-cold-retrieval.md) shortened each pass but kept the full validation at dispatch."
    check:
      command: "f=docs/research/dispatch-brief-latency.md; grep -q 'no map configured' $f && grep -q 'no map configured' lib/design-map-brief.mjs && grep -q 'BF-MVOJTWXUUT3B' $f && grep -q 'design-map-cold-retrieval.md' $f && grep -q '5ffac90' $f"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "The note ends with a `## Remediation options` section. Each option is marked **proposed** and names its trade-off against the trust boundary in design-map-cold-retrieval.md (search and get validate current bytes): a cheap pointer check at dispatch, one read shared by both pointer steps, a validation cache keyed by map hash. No runtime code changes: the branch touches nothing under ops/, lib/, plugin/ or bin/. docs/README.md lists the note beside the other research entries."
    check:
      command: "f=docs/research/dispatch-brief-latency.md; grep -q '^## Remediation options' $f && grep -q '\\*\\*proposed\\*\\*' $f && grep -q 'research/dispatch-brief-latency.md' docs/README.md && git diff --quiet origin/main...HEAD -- ops lib plugin bin"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Dispatching an Orbit task from BACKLOG now takes a minute or more between choosing the agent and the
"dispatched" line. Dispatch in a project that configures no design map is still instant. The operator
reads the wait as "making the worktree". The worktree is in fact cut at once. The wait is the brief render
that follows it.

Operator decision (2026-10-26): diagnosis write-up only. Record the cause, timings and remediation options
in docs/research; change no runtime code. A fix is a separate task, minted from the note's options.

What the mint session measured (Apple M1 Pro, Node v26.3.0, against the installed copy at d21f8f9, live
maps of about 17k design entries and 6k project entries):

- `git fetch` of the base: about 1.4s. `agent_holds.mjs`, `backlog_cli.mjs list --json` and
  `task_brief.mjs <id> --branch`: under 0.5s each. The repository's object store is small, so plain
  `git worktree add` (Orbit names no newWorktree command) is not the cost.
- `task_brief.mjs <id> claude <main> <branch> <dir> 1 1`: 112s wall, 87s user. `--design-map` alone: 89s.
- A CPU profile of the `--design-map` render: 81.5s inclusive in `readMap` via `readBuiltMap`
  (lib/design-map-brief.mjs:55), of which about 70s is the per-word SHA-256 generality scan
  (plugin/lib/generality.mjs), 53.5s of it under `projectUnitFaults` (ops/design_map_project.mjs:180).
  The YAML parse is about 9s.
- `designMapBrief` reads the design map once and the project map once (`projectMap()` at :67).
  `designMapConsultation` then reads the project map a second time (:144) only to decide whether to print
  the project-search line. One brief is three full validated reads. Both the Claude path and the Codex path
  in `_task_pick`, and `_task_headless`, render this brief after `_bg_wt`/`wt` has cut the worktree.

The note must reproduce this on synthetic maps, never the operator's live maps or history, and must name no
project, person or home folder (tests/scan.test.mjs). Measure in fresh processes, and report the workload and
environment as design-map-cold-retrieval.md does. Do not re-embed or spend provider quota.

Related: BF-MVOJTWXUUT3B (DONE, archived) cut the same scan cost for MCP cold retrieval with a per-read
hash memo. It deliberately kept full validation on every fresh read and allowed no persisted cache. The
remediation options must weigh against that decision, not reverse it silently.

## Tests to write with the note

- tests/helpers/dispatch-brief-benchmark.mjs (AC3): fixture shape as in tests/helpers/project-map-benchmark.mjs
  (temporary HOME through `withoutOrbitEnv`, `writeCorpus`, `buildTermIndex`, `writeEmbeddings`), plus a
  fixture project `.orbit/config.json` with `designMap.dir` and `projectMap.dir` pointing at the two maps,
  and a one-row backlog JSON on stdin for task_brief.mjs. Count readMap passes without changing runtime
  code, for example by importing ops/design_map.mjs through a loader hook in the child process or by counting
  `readMap` frames in a `--cpu-prof` profile. Arguments: `[project-count] [design-count]`.
- No new CI test: the helper is manual, like project-map-benchmark.mjs. The suite-green criterion covers
  scan and operator-docs.

## Agent decisions

- Agent decision (2026-10-26, yolo): the note states that an adopted project with no `designMap.dir` reaches the `lstat` ENOENT in `readBuiltMap` (config.mjs resolves a default `.orbit/design-map`), not the `no map configured` throw, and names both. Why: the benchmark's unmapped run logs ENOENT, and AC4's outcome (empty pointer, no entry read) holds either way. Alternatives: repeat the brief's wording as written (rejected: the note would misdescribe the code); route the task as a premise fault (rejected: no criterion changes what is delivered).
- Agent decision (2026-10-26, yolo): mint no fix task from the remediation options. Why: the operator decision reserves the fix to a separate task minted from the options, and option 3 reverses BF-MVOJTWXUUT3B, so choosing among them is the operator's. Alternatives: mint option 1 as an enhancement now (rejected: pre-empts the operator's choice of options); mint all three (rejected: option 3 needs a trust-boundary decision first).
