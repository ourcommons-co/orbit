---
id: EN-MWN35JZA9IJY
title: Let the operator settle a Morse action that failed or was escalated, so FOR YOU stops listing it
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - BF-MWN0PQPBD62A
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit morse settle <action-id> applied|failed [--reason \"<why>\"]`, an operator command (refused by `notOperator` in an enrolled session's or a dispatched run's shell and without a terminal), records the operator's judgement of an action that is escalated, uncertain or failed: one `action.completed` record with that outcome and a receipt whose `via` is `operator` and whose reason is the one given. Afterwards the action is no longer among the actions needing attention: `attentionOf(state).failures` (lib/morse/attention.mjs) and `orbit morse status --json`'s `failures` leave it out, so FOR YOU's `morse-attention` row goes when it was the last one, while a failed action nobody has settled still shows. An unknown id, an outcome other than applied or failed, an action already applied, and one the operator already settled are each refused with exit 2 and write nothing. A settled launch is also recorded as a launch (`launch.recorded`, as lib/morse/reconcile.mjs does), so `launchOne`'s next key for that task moves on. The test 'the operator settles an escalated action' in tests/morse-host.test.mjs drives the command through `main` (ops/morse.mjs) on the escalated actions its reconcile case builds."
    check:
      command: "grep -q 'the operator settles an escalated action' tests/morse-host.test.mjs && node --test tests/morse-host.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Compaction drops what the operator settled: `prune` (lib/morse/store.mjs) deletes an action the operator settled 7 days after its receipt, whatever state it was in before, and still keeps an escalated or uncertain action nobody has settled. Each line of `orbit morse status --details`' 'Actions needing attention' and of FOR YOU's `morse-attention` preview (ops/for_you.mjs `morseDetail`) carries the action's id, and the preview's action line names `orbit morse settle`. Named cases in tests/morse-host.test.mjs (prune) and tests/morse-attention.test.mjs (the preview)."
    check:
      command: "grep -q 'orbit morse settle' ops/for_you.mjs && grep -q 'orbit morse settle' tests/morse-attention.test.mjs && node --test tests/morse-attention.test.mjs tests/morse-host.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/MORSE.md says, in 'Launches' beside the reconciliation table, how the operator settles an action Morse could not (`orbit morse settle`, what each outcome means, that a settled launch joins the lineage), and its command list and docs/OPS-MENU.md's FOR YOU section name the command. A changelog fragment, changelog.d/en-mwn35jza9ijy.md, says what the next `orbit update` adds."
    check:
      command: "grep -q 'orbit morse settle' docs/MORSE.md && grep -q 'orbit morse settle' docs/OPS-MENU.md && test -f changelog.d/en-mwn35jza9ijy.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/reconcile.mjs }
    - { kind: path, ref: lib/morse/broker.mjs }
    - { kind: path, ref: lib/morse/store.mjs }
    - { kind: path, ref: lib/morse/attention.mjs }
    - { kind: path, ref: lib/morse/schedule.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "orbit morse settle <action-id> applied|failed [--reason]", ac: [AC1], contract: "docs/MORSE.md#launches" }
    - { kind: interface, ref: "prune's rule for an operator-settled action, and the action id and command on the status and FOR YOU lines", ac: [AC2] }
    - { kind: doc, ref: "docs/MORSE.md, 'Launches' and the command list; docs/OPS-MENU.md, FOR YOU; changelog.d/en-mwn35jza9ijy.md", ac: [AC3] }
  effects:
    writes: ["ops/morse.mjs", "lib/morse/broker.mjs", "lib/morse/schedule.mjs", "lib/morse/attention.mjs", "ops/for_you.mjs", "plugin/lib/rule-guard.mjs", "docs/MORSE.md", "docs/OPS-MENU.md", "changelog.d/en-mwn35jza9ijy.md", "tests/morse-host.test.mjs", "tests/morse-attention.test.mjs", "tests/rule-guard.test.mjs", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface, ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f3b2-1498-7ee2-8261-12efd399ee81, usage: { input: 95094, cache_read: 1843584, output: 10349 }, context_pct: 40.4 }
---

An escalated, failed or uncertain Morse action stays among the actions needing attention for good: no operator command settles or dismisses one, and compaction never prunes an escalated or uncertain action. Found by EN-MWK1WIG2P3TI (the drain report of EN-MWK1WQUCI4XH, "Found work"), not minted there.

## What is missing

- The host escalates an action no rule settles after 10 ticks (`ESCALATE_AFTER`, lib/morse/reconcile.mjs:15, :81-84): it records `action.checked` with an escalation, the store sets the action's state to `escalated` (lib/morse/store.mjs:127-130), and the host never checks it again (`reconcileAction` returns at once for any state but intended or uncertain, lib/morse/reconcile.mjs:69). The reason it records says "the operator decides whether it happened".
- Nothing lets the operator decide. `ops/morse.mjs`'s verbs (the usage line at :458) have none for an action: `answer`, `respond` and `close` take a question id, `chat cancel` a queued message. The broker's `complete` (lib/morse/broker.mjs:296-303) is called only by the launch and the Codex reply themselves; it returns without a record when the outcome equals the action's state, so it cannot acknowledge an action that is already `failed`.
- The action stays listed: `attentionOf` puts every `failed`, `uncertain` and `escalated` action in `failures` (lib/morse/attention.mjs:41), FOR YOU shows a `morse-attention` row while that list is not empty (ops/for_you.mjs:150), HOME counts it as an action to check (ops/morse_home.mjs:114, :202), and `orbit morse status --details` prints it (ops/morse.mjs:117, :145).
- Compaction keeps it: `prune` deletes only `applied` and `failed` actions, 7 days after their receipt (lib/morse/store.mjs:219). An `escalated` or `uncertain` action has no rule, so it survives every checkpoint. A `failed` one stays listed until a checkpoint is written, which happens only once the journal passes 4 MB (docs/MORSE.md, "Broker and state").
- An escalated launch also blocks its task. `launchOne` builds its idempotency key from the task's launch records (`launch:<task>:<n>`, lib/morse/schedule.mjs:76-78); an escalated launch has an action with that key and no launch record, so the next attempt finds the same key, sees a state other than `intended` and returns `already escalated` (lib/morse/schedule.mjs:80). Reconciliation avoids this for the launches it settles by recording `launch.recorded` (lib/morse/reconcile.mjs:73-77); nothing does for an escalated one.
- The FOR YOU preview's lines name the action's kind, target, state and reason but not its id (ops/for_you.mjs:899-903), so the operator has nothing to pass to a command.

## Design

One operator command, `orbit morse settle <action-id> applied|failed [--reason "<why>"]`, added to `operatorVerbs` (ops/morse.mjs:268) so `notOperator` guards it as it guards `answer` and `close`.

- A broker function (for example `settleAction(dir, id, outcome, { reason, now })` in lib/morse/broker.mjs) checks the action exists, is `escalated`, `uncertain` or `failed`, and was not already settled by the operator, then emits `action.completed` with the outcome and `receipt(outcome, 'operator', { reason, now })`. For a launch it also emits `launch.recorded` in the same transaction, with the fields lib/morse/reconcile.mjs:74-76 writes (`outcome: 'launched'` for applied, `'lost'` for failed, `run: null`, the operator's reason as `detail`), so the next attempt's key moves on.
- "Settled by the operator" is read from the receipt: `a.receipt?.via === 'operator'`. `attentionOf` and `statusOf` leave such an action out of `failures`; HOME's and FOR YOU's counts follow, since both read `attentionOf`.
- `prune` treats an operator-settled action like any settled one: it already deletes `applied` and `failed` 7 days after `receipt.at`, and both outcomes the operator can give are those two states, so the rule needs no new state. Confirm with a case that an escalated action settled as failed is pruned and an unsettled escalated one is kept.
- Print the id on the 'Actions needing attention' line (it is there already, ops/morse.mjs:145) and on the FOR YOU preview's lines, and name the command in the preview's action line.

Agent decision (2026-11-19, yolo): the operator's judgement is recorded as the existing `action.completed` record with a receipt whose `via` is `operator`, not as a new record type or a new action state. Why: a host started before the change throws on a record type it does not know and stops (lib/morse/store.mjs:159; T-MWLSIY4OZLO2 is that failure), and `prune` already drops `applied` and `failed` actions. Alternatives: a new `action.settled` record with a `dismissed` state (rejected: a running older host stops on it, and it needs a journal version step); delete the action from the state (rejected: the journal would lose who decided and why).

Agent decision (2026-11-19, yolo): one verb with the outcome as its argument, and no separate `dismiss`. Why: an escalation's own text asks the operator whether the action happened, and "failed" is the honest record of a dismissed one. Alternatives: `orbit morse dismiss <id>` beside it (rejected: a second verb that records the same `failed`); prune escalated actions by age with no operator act (rejected: an escalated launch blocks its task's next launch until someone judges it, and silence would hide that).

Agent decision (2026-11-19, yolo): use the launch intent's attempt number when settling it and write the dispatch receipt and launch history in one transaction. Why: a dispatch failure can already have history, and a late dispatch result must preserve the operator's judgement. Alternatives: append another attempt (rejected: one launch would count twice); keep the two dispatch writes separate (rejected: settlement could land between them and lose its launch detail).

## Tests that prove it

- tests/morse-host.test.mjs, beside 'the host reconciles an uncertain launch' (line 187 onward, which ends with two escalated actions): through `main(['settle', id, 'failed', '--reason', 'checked by hand'], env, { cwd, tty: true })` the action's state is `failed`, its receipt's `via` is `operator`, and `attentionOf(load(dir).state).failures` no longer names it while the other escalated action stays. An escalated launch settled as failed leaves a `lost` launch record, and a `launchOne` after it gets a new key.
- Refusals, each with exit 2 and the journal's bytes unchanged: an unknown id, an outcome of `uncertain`, an `applied` action, a second settle of the same action, `tty: false`, and an environment with `ORBIT_MORSE_TOKEN` set.
- `prune` at 8 days: the settled action is gone, the unsettled escalated one is kept.
- tests/morse-attention.test.mjs: `morseDetail` for a `morse-attention` item prints each failure's id and an action line naming `orbit morse settle`.

## Checks

AC1 to AC3 fail today: no file under ops/, docs/ or tests/ contains `orbit morse settle` or 'the operator settles an escalated action', and no changelog fragment exists.

## Out of scope

- Settling from the console or the FOR YOU row with a key: the command comes first; a key is a later view task.
- Changing when the host escalates (`ESCALATE_AFTER`) or what reconciliation settles on its own.
- Questions: `orbit morse close` already closes one.

## Related

EN-MWK1WIG2P3TI (DONE) added the escalation. T-MWLSIY4OZLO2 is why no new record type is used. This task waits on BF-MWN0PQPBD62A in `depends_on` for file-overlap sequencing only (both write ops/morse.mjs and lib/morse/broker.mjs, and `orbit drain` does not check file overlap); it needs none of that task's behaviour. Member of EN-MWN36015LQNW.
