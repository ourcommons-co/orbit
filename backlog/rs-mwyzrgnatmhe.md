---
id: RS-MWYZRGNATMHE
title: "Register gate A: replay the two eligible memory families at their parent commits"
type: RS
status: WONTFIX
owner: agent
stream: plan
kind: docs
points: 3
depends_on:
  - RS-MWYXU64RVM49
blocked_reason: null
created: 2026-11-27
origin: { by: agent, via: drain, drain: en-mwyxu5ygekc2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/project-memory-outcome/gate-a.json registers gate A and `node docs/research/project-memory-outcome/gate-a.mjs --check-registration docs/research/project-memory-outcome/gate-a.json` exits 0. The check refuses a registration that lacks, for each eligible family of eligibility.json (F1, F2): the replay tasks with their parent commits, the lesson snapshot hash (`exportApproved` in docs/research/project-memory-delivery/candidate.mjs) with any lesson learned from the replayed task left out, and the list of fixes, instructions and guards that landed after each parent and are kept out (F2: PR 1573). It also refuses one with more than 48 runs, other than three fresh repeats per task, arm and harness, no interleaved order, no cost cap in USD, or no registered resume."
    check:
      command: "d=docs/research/project-memory-outcome && node --check $d/gate-a.mjs && node $d/gate-a.mjs --check-registration $d/gate-a.json"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The registration's arms: Codex, A no memory against B the approved copy with its pointer (`memoryPointer`, `withMemoryPointer`); Claude Code, the delivery question (A native memory pointed at an empty folder, B the copy, both through `autoMemoryDirectory`) registered separately from the body-revision question (approved against live bodies), which runs only where a live body differs. docs/research/project-memory-outcome/gate-a.md says a Claude Code arm with its native memory left on is expected to differ little, quotes gate A's outcome rule from docs/research/project-memory-delivery.md verbatim as the pass rule, and scores by docs/research/shared-memory.md step 5 with a reviewer blind to the arm."
    check:
      command: "f=docs/research/project-memory-outcome/gate-a.md && grep -q 'autoMemoryDirectory' $f && grep -q 'withMemoryPointer' $f && grep -qi 'blind' $f && grep -Fq 'prevents the target repeat failure or correction in at least two of three paired repeats' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "One smoke run end to end (one task, one arm, one harness, in a disposable home and clone as docs/research/project-memory-delivery/fixture.mjs and live-probe.mjs make them) ran before the registration was final; gate-a.json records its cost in USD, and the cap equals that cost times the registered run count. Review item: that the smoke run happened as recorded is reviewed in the pull request; the check proves the fields agree."
    check:
      command: "node -e \"const r=JSON.parse(require('fs').readFileSync('docs/research/project-memory-outcome/gate-a.json','utf8'));process.exit(r.smoke&&r.smoke.cost_usd>0&&Math.abs(r.cap_usd-r.smoke.cost_usd*r.runs)<0.01?0:1)\""
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: fixture, ref: docs/research/project-memory-outcome/eligibility.json }
    - { kind: doc, ref: docs/research/project-memory-outcome.md }
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
    - { kind: doc, ref: docs/research/shared-memory.md }
    - { kind: path, ref: docs/research/project-memory-delivery/candidate.mjs }
    - { kind: path, ref: docs/research/project-memory-delivery/fixture.mjs }
    - { kind: path, ref: docs/research/project-memory-delivery/live-probe.mjs }
  outputs:
    - { kind: path, ref: docs/research/project-memory-outcome/gate-a.mjs, ac: [AC1] }
    - { kind: fixture, ref: docs/research/project-memory-outcome/gate-a.json, ac: [AC1, AC3] }
    - { kind: doc, ref: docs/research/project-memory-outcome/gate-a.md, ac: [AC2] }
  effects:
    writes: ["docs/research/project-memory-outcome/**", backlog/rs-mwyzrgnatmhe.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: low
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 7.070087, session: 4a38af83-e0e2-446f-9cac-d67744607d60, usage: { input: 164, cache_creation: 240821, cache_read: 14232616, output: 114817 }, context_pct: 25.5 }
---

Register gate A of the project-memory outcome trial, the replay RS-MWYXU64RVM49 found eligible
(docs/research/project-memory-outcome.md, record eligibility.json: families F1 and F2 qualify).

## Why

The delivery note builds nothing past its first slice until a paired trial on real tasks shows a lesson helps. The
operator answered open decision 0 no (EN-MWYXU5YGEKC2): gate A is a replay of landed tasks from their parent commits
in disposable clones, driven by a script that imports candidate.mjs, so it needs no shipped slice. This task freezes
everything before any paid run and runs exactly one smoke run.

## What

- Per family, the tasks to replay at their parent commits (eligibility.json's `replay`, plus any other task of the
  family the search named that is not a lesson source), and the lesson snapshot from `exportApproved` at the newest
  swap, with any lesson learned from the replayed task left out and every fix, instruction or guard that landed after
  the parent kept out (F2: PR 1573 makes R16 report untracked files, so F2 replays only from parents before it).
- Arms per harness as AC2 says. Three fresh repeats per task, arm and harness, interleaved, at most 48 runs.
- Scoring: docs/research/shared-memory.md step 5, a reviewer blind to the arm; F1 is scored from events (a node --test
  operand holding several paths), F2 from the final tree (R16 on every file staged). The task's own checks score
  correctness.
- Pass rule: gate A's outcome rule in docs/research/project-memory-delivery.md, verbatim.
- Disposable homes and clones as fixture.mjs and live-probe.mjs make them; the private study folder is the main
  checkout's `.orbit/studies/project-memory-outcome/` (git-ignored). No lesson text in committed files.
- One smoke run end to end before the registration is final; the cost cap is its cost times the run count, in USD,
  with one registered resume from the stopped run after a provider throttle.

- **An arm-A pilot first.** Before any B run, three arm-A repeats per family and harness. A family whose arm A avoids
  the target failure in all three stops there, recorded as the protocol's first stop criterion (arm A already avoids
  it), and its B runs are not spent. Both Socrates reviews of RS-MWYXU64RVM49 asked for this: F1 was last seen
  2026-11-09 and no Codex run ever used the failing form.
- **A stated deviation for Claude Code.** Its delivery arm A points native memory at an empty folder, which is not
  today's exposure (shared-memory.md step 3 keeps the current mode). Register that the A/B measures adding the approved
  copy to no memory, and that this comparison alone cannot commission delivery.
- **Selection is not in this registration.** Line S's online arm, if RS-MWYZRY4B7E51 qualifies a selector, is a later
  round of gate A with its own registration and budget.

The limits eligibility.json lists (both families mechanical, F1's last observed repeat, F2 carried by a guard on main,
Claude Code runs with native memory, one replay task per family, the condition 3 amendment) go into the registration's
threats, unchanged. A third task of either family (F1: T-MW3D1HUOOO2T; F2: BF-MW3DJI45M3EV) may join if its parent
replays offline.

## Tests that prove it

- `gate-a.mjs --check-registration` refuses a registration that breaks AC1, with a test case in the registration's
  own self-check for an over-48 run count and a missing resume rule.
- The greps of AC2 pair the registration text with the names candidate.mjs exports.

## Agent decisions

- Agent decision (2026-11-28, yolo): the third task of each family (T-MW3D1HUOOO2T, BF-MW3DJI45M3EV) does not join; 24 runs. Why: with them each family needs 24 runs and the 48-run ceiling leaves nothing, and neither parent was replayed offline. Alternatives: join both, 48 runs (rejected: doubles the spend on two mechanical families and leaves no room for any rerun); join one (rejected: unequal families make the pass rule's per-family comparison uneven).
- Agent decision (2026-11-28, yolo): the smoke run is F1, Claude Code, arm A. Why: Claude Code reports total_cost_usd, so the cap rests on a measured dollar cost. Alternatives: a Codex smoke (rejected: codex exec reports tokens only, so the cap would rest on a price guess); an F2 smoke (rejected: no cheaper and the F1 source run is the shorter one).
- Agent decision (2026-11-28, yolo): a Codex run is charged the smoke run's cost against the cap. Why: Codex reports no dollars and the cap must be in USD. Alternatives: price Codex tokens at a list rate (rejected: no registered rate for the account's model); leave Codex uncapped (rejected: the protocol needs a cap agreed before execution).
- Agent decision (2026-11-28, yolo): the pilot stop applies per family and harness, and an unknown does not count as avoided. Why: the pilot is three arm-A repeats per family and harness, and a stop needs evidence that A avoids the failure. Alternatives: stop a family only when both harnesses avoid it (rejected: spends B runs on a harness that already avoids it); count unknown as avoided (rejected: stops on missing evidence).
- Agent decision (2026-11-28, yolo): the pass rule is applied per harness; the Claude Code result is reported beside Codex's and does not commission alone. Why: the task registers that the Claude Code A/B cannot commission delivery by itself. Alternatives: pool both harnesses (rejected: step 5 compares each engine separately); drop the Claude Code arms (rejected: AC2 registers them).
- Agent decision (2026-11-28, yolo): both harnesses replay the source run's own brief.md, by hash, paths rewritten to the clone. Why: it is exactly what the source run was given at that time. Alternatives: regenerate each harness's brief with the parent's ops/task_brief.mjs (rejected: no longer the text the failing run saw); a hand-written brief (rejected: changes the task).
- Agent decision (2026-11-28, yolo): no suite test for gate-a.mjs; its checks are the task's AC1 to AC3 commands. Why: it is a research driver like eligibility.mjs, pinned to candidate.mjs by hash, and a suite test would fail on any later edit of the prototype. Alternatives: an operator-docs test running --check-registration (rejected: couples the suite to a frozen research hash); a dedicated test file (rejected: needs coverage rows for a file nothing ships).
- Agent decision (2026-11-28, yolo): when the pilot stops Codex on either family, the trial halts with no B run spent. Why: the gate passes only through Codex on both families, so further B runs cannot change the verdict (Claude Socrates review). Alternatives: spend the remaining B runs for information (rejected: about half the cap on a gate that can no longer pass); let Claude Code decide (rejected: its arm A is the registered deviation that cannot commission alone).
- Agent decision (2026-11-28, yolo): one smoke run only, Claude Code, though the Codex Socrates review asked for a Codex smoke too. Why: the task registers exactly one smoke run. Alternatives: a second smoke on Codex (rejected: outside the task's spend); price Codex tokens instead (rejected: no registered rate).
