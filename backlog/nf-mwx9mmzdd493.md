---
id: NF-MWX9MMZDD493
title: "Name aged stray processes in orbit load: idle orphans of deleted folders, forgotten containers and debug browsers"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "tests/ops-load.test.mjs has the test 'strays: aged idle processes nothing owns are named, live work never is': over a hand-built process table and injected readers, `orbit load strays --json` lists (a) a process at 0% CPU, older than the age floor, whose working folder no longer exists, (b) a browser started with --remote-debugging-port whose --user-data-dir is under an agent job folder and older than the floor, (c) a container runtime's virtual machine that is up with no container running, and (d) a container older than the floor that no live session's process tree started; each row gives pid or name, age, and memory from a reader that counts compressed pages. It lists none of: this process's ancestors, a process in a live folder, a session's own children, anything younger than the floor."
    check:
      command: "grep -q 'strays: aged idle processes nothing owns are named, live work never is' tests/ops-load.test.mjs && node --test tests/ops-load.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "tests/ops-load.test.mjs has the test 'a refused load check says what strays hold': when `orbit load check --mem-gb <n>` refuses for memory and strays exist, its output adds one line with their count and total memory and points at `orbit load strays`; when it fits, or no reader could run (no container runtime installed, a failed process read), it adds nothing and its exit code is what it was. `orbit load strays` ends no process and offers no kill."
    check:
      command: "grep -q 'a refused load check says what strays hold' tests/ops-load.test.mjs && node --test tests/ops-load.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md, in the LOAD section beside salvage, says what `orbit load strays` lists, the age floor, that it only reports, and that memory is read with compressed pages counted; `orbit load --help` lists the command."
    check:
      command: "grep -q 'orbit load strays' docs/OPS-MENU.md && grep -q 'strays' ops/load.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/load.mjs }
    - { kind: path, ref: ops/load_forecast.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: ops/load.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ops-load.test.mjs, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: ["ops/load.mjs", "ops/load_strays.mjs", "lib/operator-help.mjs", "tests/ops-load.test.mjs", "docs/OPS-MENU.md", "changelog.d/*.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23155-2578-7f43-a9a0-ba2b3811a685, usage: { input: 79531, cache_read: 2241280, output: 16837 }, context_pct: 21.5 }
---

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F7). `orbit load check` refuses lanes for lack of
memory and says nothing about memory held by things no live work needs. On the machine the opening report sampled,
a container runtime's virtual machine pinned by one forgotten container (4.6 GB) and a debug browser left by an agent
job (634 MB) had sat for eight days while the check kept refusing.

## Measured (2026-11-26, 16 GB laptop, 8 cores, top's MEM column)

On the machine this research ran on, six orphaned processes of Orbit's own tests and drains, re-parented to launchd,
4 to 12 days old, 182 MB with their children: two `tests/fixtures/drain/agent-stub.mjs` from a worktree that no
longer exists (12 days), three `leader.mjs` whose temp folders are gone (4 to 7 days), and one `tail -F` on a drain
log (7 days). `orbit load salvage` answered "Nothing to salvage: no process of yours is using CPU in a deleted
folder." No container runtime and no debug browser were up at the time, so those two readers are specified from the
report, not re-measured.

## Root cause

- `checkLoad` (`ops/load.mjs:384`) judges memory pressure, requested capacity and idle cores. It reads no process.
- `salvagePlan` (`ops/load.mjs:458`) offers only processes at or above `SALVAGE_MIN_CPU` (`ops/load.mjs:408`, 1% of
  a core). An idle stray holds memory and no CPU, so it is never a candidate, even when its folder is gone.
- `readProcessLoads` (`ops/load_forecast.mjs:108`) records memory from `ps` RSS, which leaves out compressed pages:
  the report's 4.1 GB virtual machine showed as 167 MB. Load history therefore under-records exactly these.

## What to build

`orbit load strays [--json]`: a read-only report of aged things nothing owns, with the four classes of AC1, an age
floor of a day by default, and memory read with compressed pages counted (on macOS `top -l 1 -stats pid,mem,cmprs`
or footprint(1); where no such reader exists, say so in the row, never print RSS as if it were the footprint). A
refused `orbit load check` names their total. It reports only: ending a process stays with `salvage` and the
operator. Readers that cannot run (no container CLI, a denied probe) leave their class out and say why in `--json`.
EN-MWKSTXGWP7UQ put untracked CPU by process class into load history; this belongs beside it.

## Out of scope

Killing or stopping anything. The KEEP AWAKE toggle (EN-MWX9MND75W7H). The tests that leave the orphans
(BF-MWX9MNRAR3RJ).

## Tests that prove it

tests/ops-load.test.mjs, in the style of 'salvagePlan offers only busy processes in deleted folders, never this
process tree, and names the busiest live ones': a pure planner over a hand-built table and injected readers. The
failure modes: a container CLI that is missing or times out, and a process whose folder cannot be read.

## Agent decisions

Agent decision (2026-12-01, yolo): use local Docker inspection with live PID labels, bind mounts and Compose working folders as container ownership evidence, and leave unavailable container footprints unknown. Why: Docker does not retain launcher ancestry and its stats are not a compressed-page footprint, so this keeps the report read-only and honest about observable evidence. Alternatives: treat Docker stats or RSS as footprint (rejected: compressed pages would be omitted); require a new persistent container-launch registry (rejected: changes launch contracts beyond this diagnostic task).
