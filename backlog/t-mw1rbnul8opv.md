---
id: T-MW1RBNUL8OPV
title: Run orbit update automatically once a machine opts in, and notify when it has
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
tags: [concurrency]
points: 5
depends_on: [T-MW1RBMCMXLC3, T-MW1RBMOJQSEQ, T-MW1RBMY14U4T, T-MW1RBNBKCUO5, T-MW1RBNLJY6CI]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Opted in, a tick updates to the newest eligible version and notifies with both versions and the CHANGELOG lines. It does not update under a freeze, an ineligible (revoked or reverted) version, or local changes. A failed health check rolls back and notifies. A long block notifies, naming the holder. Not opted in, nothing changes."
    check:
      command: "test -f tests/maintain-auto-update.test.mjs && grep -qF 'opted in, a tick updates to the newest eligible version and notifies with both versions' tests/maintain-auto-update.test.mjs && node --test tests/maintain-auto-update.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's UPDATE section and AGENTS.md's safeguards table describe automatic UPDATE; changelog.d/t-mw1rbnul8opv.md says what changes and how to opt out."
    check:
      command: "grep -q 'orbit maintain' AGENTS.md && grep -q 'opts in to automatic update' docs/OPS-MENU.md && grep -qi 'automatic' changelog.d/t-mw1rbnul8opv.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/maintain.mjs }
    - { kind: path, ref: ops/update.mjs }
    - { kind: path, ref: lib/update-transaction.mjs }
    - { kind: fixture, ref: tests/helpers/installed-fixture.mjs }
  outputs:
    - { kind: path, ref: ops/maintain.mjs, ac: [AC1] }
    - { kind: path, ref: tests/maintain-auto-update.test.mjs, ac: [AC1] }
    - { kind: doc, ref: AGENTS.md, ac: [AC2] }
  effects:
    writes: [ops/maintain.mjs, lib/update-notice.mjs, lib/operator-help.mjs, tests/maintain-auto-update.test.mjs, docs/OPS-MENU.md, AGENTS.md, changelog.d/t-mw1rbnul8opv.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a24187-642d-7891-8148-3597635b85e5, usage: { input: 101675, cache_read: 2569856, output: 12065 }, context_pct: 46 }
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still wanted, and all five tasks it waited on are DONE. Most of the machinery exists: `orbit update --automatic`
and its freeze gate (ops/update.mjs, lib/adopt.mjs), version eligibility (lib/versions.mjs), the restore to the
last good version after a failed health check (lib/update-transaction.mjs) and `--rollback`. What is missing is the
wiring: the maintain tick only pulls (ops/maintain.mjs, about lines 85-120), nothing notifies, and AGENTS.md's
safeguards table has no row for `orbit maintain`.

One thing below is out of date: a version being "too young" no longer exists. The soak was removed in #1197, so an
eligible version is one that is tagged green and neither revoked nor reverted.

Agent decision (2026-11-27, yolo): the notice quotes the bullets of CHANGELOG.md between the old and the new version, read from the installed copy after the update. Why: changelog entries are written as fragments but compiled into CHANGELOG.md for each version, so that file is where a version's lines are. Alternatives: read the fragments (rejected: a released version's fragments are already folded in and removed); print only the two version numbers (rejected: AC1 asks for the lines).

Agents still never run `orbit update`: this is the machine updating itself on the operator's opt-in, and the rule
stays. AC1 used to run a file that does not exist; it now requires the file and one named test. AC2's Ops-menu
grep already matched and its changelog half named CHANGELOG.md; it now pins a phrase absent today and the
fragment. Both fail today. Tests run against a temporary HOME with stand-ins for `claude`, `npm` and the
notifier; a failing notifier must not fail the update.

ops/maintain.mjs is on the Router's medium severity list, and the task changes the installed copy with nobody
watching: `consequence: high`, `complexity: consequential`. Files this task creates: lib/update-notice.mjs,
tests/maintain-auto-update.test.mjs and the fragment.

The tick also updates the machine's installed Orbit: to the newest eligible version (T-MW1RBMCMXLC3), only through the safe path (T-MW1RBMOJQSEQ), blocked only by a freeze besides the existing refusals, off until the machine opts in. Guard changes are not treated specially, by decision; rollback and the notice are what remain. Yolo rule 8 stays: agents still never run `orbit update`; this is the operator's opted-in ticker, and AGENTS.md's table says so.

Add a machine-level notification (none exists; the Ops history and toast are the only records today, and `osascript` is already used by the shell layer): after an update, naming the old and new version and the CHANGELOG lines; after a failed health check and rollback; and for a block past the limit, naming what holds it. Notice failure must not fail the update.

Tests that prove it: tests/maintain-auto-update.test.mjs with a temporary HOME, scratch remote and stubs for `claude`, `npm` and the notifier: eligible updates and notifies; held by a run's freeze; revoked or too young; local changes; health check fails and rolls back; not opted in. Assert the installed HEAD and the notice text.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): UPDATE runs automatically when it is safe to do so; a notification is given when it has updated; Orbit gains version numbering. Considered: guard changes wait for a press, arm-then-wait, fully automatic, stay manual. What "safe" covers is still open.
- Operator decision (2026-11-04): A version that changes the guards themselves (hooks, yolo rules, the update path, freeze code) updates like any other; CI and soak are the bar. Considered: hold for one press (agent's recommendation, because an agent could otherwise loosen its own limits and have that go live with nobody looking), auto with a loud notice and longer soak. Consequence accepted: yolo rule 8's ban on agents running `orbit update` stays, but the operator's press no longer stands between a self-merged guard change and the machine; last-good rollback and the update notice are what remain.
- Operator decision (2026-11-04): Only a freeze blocks an automatic UPDATE: not live runs, programs, drains or interactive sessions. Considered: unattended work blocks (agent's recommendation), any live agent blocks. This overrides the convention in RUNTIME_CHANGE_LAGS_INSTALLED_COPY that supervisors keep their code until the program ends; how a running supervisor stays safe is the next question.
- Operator decision (2026-11-04): Runs hold a freeze while live: a run, program or drain takes a freeze tied to its own life, and an automatic UPDATE waits for it. Considered: versioned installs with an atomic swap (agent's recommendation; biggest piece, changes the installed copy's layout), accept the risk. Known cost: a continuous drain could hold updates off, so the long-block notice applies.
- Agent decision (2026-11-04, yolo): Automatic UPDATE is off by default and opted into per machine. Why: `orbit update` is an adopter-facing contract (CHANGELOG.md's rule) and each machine's operator accepts the risk. Alternatives: on by default with an opt-out (rejected: changes every adopter's machine on one update); opted in per repository (rejected: the installed copy belongs to the machine, not a project).

Agent decision (2026-12-05, yolo): compare the compiled changelog bullets at the two commits in the update journal. Why: released trees can share an Unreleased heading, and the journal pins the activation even if another tick starts. Alternatives: select entries by version headings (rejected: compiled entries currently share one heading); compare the mutable checkout before and after the tick (rejected: a concurrent update can change which revisions it observes).

Agent decision (2026-12-05, yolo): use the existing machine opt-in and cadence, always selecting eligible tags for the automatic checkout. Why: the unattended update requires green tag evidence even when manual updates follow main. Alternatives: use the manual follow-main setting for both (rejected: unattended updates could activate an untagged commit); disable automatic updates on follow-main machines (rejected: those machines can safely activate eligible tags).
