---
id: EN-MWN35XWZIH4K
title: "Morse: a grant can name the only tasks the host may launch (orbit morse grant project-lead --only)"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - EN-MWN35T0VC0OC
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit morse grant project-lead --only <task-id>` (repeatable, with the other grant flags) records a grant whose `only` lists those ids, and host code then refuses every launch of any other task: `authorize(state, { action: 'launch', task })` (lib/morse/grant.mjs) returns `{ ok: false }` with a reason naming the task and the grant's list, so the schedule's plan holds it (lib/morse/schedule.mjs `plan`), the host's launch and its recheck never start it (`launchNext`), `orbit morse schedule` does not launch it, and a wake of its run is refused (lib/morse/wake.mjs:102). A task that is both named and excluded stays excluded. A grant with no `only` (every grant recorded before this change, and one made without the flag) launches as today, and `validateGrant` still accepts it. Answering questions is not narrowed: `only` bounds launches. The test 'grant: only the named tasks may be launched' in tests/morse-grant.test.mjs holds `authorize` and `validateGrant`; a case in tests/morse-schedule.test.mjs shows `schedule --stage coordinate` under `--only T-LEAF` dispatching T-LEAF and never T-HUB, which the plan would otherwise launch first."
    check:
      command: "grep -q 'grant: only the named tasks may be launched' tests/morse-grant.test.mjs && grep -q -- '--only' tests/morse-schedule.test.mjs && node --test tests/morse-grant.test.mjs tests/morse-schedule.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The scope shows wherever the operator reads the grant: `orbit morse grant project-lead --only ...` confirms it in its one line (`launches only T-A, T-B`), `orbit morse grant show` prints it (and `only` in `--json`), and `orbit morse schedule --check` says `launches limited to T-A, T-B (the grant's --only)` above its rows, lists every other eligible task under `held` in `--json` with that reason, and names a listed id that is not an open task of the backlog. A word that is not a task id is refused with exit 2 and no grant recorded. Named cases in tests/morse-schedule.test.mjs and tests/morse-claude.test.mjs ('orbit morse grant, status and capabilities', line 308)."
    check:
      command: "grep -q 'launches limited to' lib/morse/schedule.mjs && grep -q 'launches limited to' tests/morse-schedule.test.mjs && node --test tests/morse-schedule.test.mjs tests/morse-claude.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/MORSE.md says, in 'Grant' and 'Launches' and in the 'Contracts' table's Grant row, what `--only` does (launches and wakes, not answers), that a new grant revision made without it drops the limit as it drops `--exclude`, how to run a first trial launch of one approved task with it, and that a host started before the update that ships this does not know the field and must be restarted first. A changelog fragment, changelog.d/en-mwn35xwzih4k.md, says what the next `orbit update` adds."
    check:
      command: "grep -q -- '--only' docs/MORSE.md && test -f changelog.d/en-mwn35xwzih4k.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/grant.mjs }
    - { kind: path, ref: lib/morse/contracts.mjs }
    - { kind: path, ref: lib/morse/schedule.mjs }
    - { kind: path, ref: lib/morse/wake.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: tests/morse-grant.test.mjs }
    - { kind: path, ref: tests/morse-schedule.test.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "the grant's `only` list: orbit morse grant project-lead --only, enforced by authorize for the launch action", ac: [AC1], contract: "docs/MORSE.md#contracts" }
    - { kind: interface, ref: "the scope in orbit morse grant project-lead's line, orbit morse grant show and orbit morse schedule --check", ac: [AC2] }
    - { kind: doc, ref: "docs/MORSE.md, 'Grant', 'Launches' and 'Contracts'; changelog.d/en-mwn35xwzih4k.md", ac: [AC3] }
  effects:
    writes: ["lib/morse/grant.mjs", "lib/morse/contracts.mjs", "lib/morse/schedule.mjs", "ops/morse.mjs", "docs/MORSE.md", "changelog.d/en-mwn35xwzih4k.md", "tests/morse-grant.test.mjs", "tests/morse-schedule.test.mjs", "tests/morse-claude.test.mjs", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f405-903a-7e33-b80e-10f1c520755c, usage: { input: 105869, cache_read: 3541120, output: 11288 }, context_pct: 44.1 }
---

At the coordinate stage the host launches the first eligible task of the whole backlog; the grant can exclude tasks but cannot limit launches to named ones, so a first trial launch cannot be held to one approved task.

## What is missing

- At the coordinate stage each tick builds the plan from every open row and launches its first task: `plan` walks all rows with status TODO (lib/morse/schedule.mjs:37-58) and `launchNext` takes `p.launch[0]` (lib/morse/schedule.mjs:154-163). The order is most unblocking first, then by id (:56), so which task goes first is the backlog's doing, not the operator's.
- The grant's only per-task control is exclusion. `projectLeadGrant` takes `excluded` (lib/morse/grant.mjs:18-25), `authorize` refuses a task in it (lib/morse/grant.mjs:50), and the command passes `--exclude` (ops/morse.mjs:259, :404). The grant contract has no other task field: `validateGrant` lists `v`, `id`, `revision`, `project`, `objective`, `allowed`, `excluded`, `limits`, `scope_editing`, `delegated_classes`, `valid_until`, `granted` and `by`, and refuses any other key (lib/morse/contracts.mjs:186-202, :44-52).
- So to let the host launch one approved task, the operator would have to `--exclude` every other open task by id, and add each newly minted one before the next tick. `--workers 1` bounds how many run, not which.
- docs/MORSE.md, "Grant" (:199-206) and "Launches" (:488-494), describe only the exclusion.

## Design

- **The field.** An optional `only` on the grant: a list of task ids. Absent or empty means no limit. `validateGrant` accepts it as an optional list of tokens, so every recorded grant stays valid. `projectLeadGrant({ ..., only })` sets it when given.
- **The check.** In `authorize`, after the exclusion: for `action: 'launch'` with a task, `g.only?.length && !g.only.includes(task.id)` is refused with `<id> is not among the tasks the grant names (--only: <ids>)`. That one place covers the plan, the host's launch and its recheck, `orbit morse schedule` and the host's wake of an exited run, which all call `authorize` with the launch action (lib/morse/schedule.mjs:43, :160, :190; lib/morse/wake.mjs:102). Exclusion is checked first, so a task both named and excluded is refused.
- **The command.** `--only` is a repeatable option of `orbit morse grant project-lead` (ops/morse.mjs:259 for the parser, :404-407 for the grant and its line). `grant show` prints the grant as JSON already (:393), so the field appears there; add it to the confirmation line.
- **The schedule.** `scheduleCommand` (lib/morse/schedule.mjs:170-197) prints the limit above its rows and names a listed id that no open row has, so a mistyped id reads as a reason and not as an idle host.

Agent decision (2026-11-19, yolo): `only` bounds launches (and wakes, which are launches), not the questions Morse may answer. Why: the need is a first trial launch held to one approved task, and a session the operator dispatched by hand on another task should still get its questions answered at the answer stage. Alternatives: `only` as the grant's whole scope, answers included (rejected: it would silently stop Morse answering every other session the moment a trial grant is made); a schedule flag, `orbit morse schedule --only` (rejected: the running host launches by itself each tick and reads no flag, only the grant).

Agent decision (2026-11-19, yolo): a new optional grant field, read in `authorize`, with no journal version step. Why: `grant.set` is an existing record whose grant the store keeps whole (lib/morse/store.mjs:132), and an optional key leaves every recorded grant valid. The cost is stated in the docs: a host started on older code keeps running and ignores the field, so it must be restarted after the update before a limited grant is relied on (`orbit update` already names a running host to restart, EN-MWK1WNFZTTPD). Alternatives: a new record type or contract version (rejected: an older host stops dead on either, T-MWLSIY4OZLO2, a worse failure than the documented restart); express it as `excluded` computed from the backlog at grant time (rejected: every task minted afterwards would be launchable).

Agent decision (2026-11-20, yolo): refuse a launch under a nonempty `only` when the backlog row is unavailable. Why: a wake can receive a missing row and cannot establish that its task is on the list. Alternatives: allow the wake (rejected: a missing row would bypass the grant); require a row for every grant (rejected: it changes existing unrestricted grants).

## Tests that prove it

- tests/morse-grant.test.mjs, beside 'grant: revoked, expired, excluded, blocked and undelegated work is refused' (line 49): with `only: ['T-A']`, `authorize` for a launch of T-A is ok, of T-B is refused with a reason naming T-B and T-A; an answer on T-B's question is still ok; `only: ['T-A']` with `excluded: ['T-A']` refuses T-A as excluded; a grant with no `only` and one with `only: []` allow both; `projectLeadGrant({ only: 'T-A' })` throws; `validateGrant` accepts a grant recorded without the key.
- tests/morse-schedule.test.mjs, on `customProject` (line 39): after `grant project-lead --only T-LEAF --workers 3`, `schedule --check --json` has T-LEAF alone under `launch` and T-HUB under `held` with the `--only` reason; the text form has the `launches limited to T-LEAF` line; `schedule --stage coordinate` dispatches T-LEAF only; `--only T-NOSUCH` is named as not an open task and nothing launches.
- tests/morse-claude.test.mjs: `grant project-lead --only T-A` prints `launches only T-A`, and `grant show --json` carries `only`.

## Checks

AC1 to AC3 fail today: no test file has the named cases, `--only` is in neither docs/MORSE.md nor tests/morse-schedule.test.mjs, lib/morse/schedule.mjs does not contain `launches limited to`, and no changelog fragment exists.

## Out of scope

- Narrowing what Morse answers, reprioritises or transfers by task.
- A console or panel control for the grant's scope.
- Launch order within the named tasks: the plan's order stands.

## Related

EN-MWK1WIG2P3TI (DONE) made the host launch the schedule. This task waits on EN-MWN35T0VC0OC in `depends_on` for file-overlap sequencing only (both write ops/morse.mjs, lib/morse/schedule.mjs and tests/morse-schedule.test.mjs, and `orbit drain` does not check file overlap); it needs none of that task's behaviour. Member of EN-MWN36015LQNW.
