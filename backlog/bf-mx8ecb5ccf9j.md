---
id: BF-MX8ECB5CCF9J
title: Recognise an operator's own agy permission flag under yolo, and log Antigravity's refusals and merges to the yolo log
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-04-yolo-mode-and-migration-revisit.md", session: 3e4c0768-d48b-491b-8432-18fb9c182e3e }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Reproduced first: with yolo on, `agy --dangerously-skip-permissions 'hi'` launches agy with `--dangerously-skip-permissions` once, not twice, because `_yolo_own_flag` now has an `antigravity` branch that reads Antigravity's own permission flag as a chosen mode. The test 'BF-MX8ECB5CCF9J: an agy permission flag the operator typed wins' in tests/autonomy-flags.test.mjs (with an `agy` stub beside the claude and codex ones) fails on the parent commit, where the flag appears twice."
    check:
      command: "grep -qF 'BF-MX8ECB5CCF9J: an agy permission flag the operator typed wins' tests/autonomy-flags.test.mjs && node --test tests/autonomy-flags.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "A Codex permission word on an `agy` line no longer suppresses yolo's flag: with yolo on, `agy -s read-only 'hi'` and `agy --full-auto 'hi'` each launch agy with yolo's `--dangerously-skip-permissions`, while the existing claude and codex cases ('a permission flag the operator typed wins') keep passing. The test 'BF-MX8ECB5CCF9J: a Codex permission word on an agy line does not suppress yolo' in tests/autonomy-flags.test.mjs fails on the parent commit, where the Codex branch matches `-s` and `--full-auto` and adds nothing."
    check:
      command: "grep -qF 'BF-MX8ECB5CCF9J: a Codex permission word on an agy line does not suppress yolo' tests/autonomy-flags.test.mjs && node --test tests/autonomy-flags.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: regression-test
    text: "Reproduced first: in a yolo repository, a call `plugin/antigravity/orbit/hooks/pre-tool.mjs` refuses through the rule guard (a `write_file` into the main checkout, and a `run_command` of `git push --force`) writes a `refused` event to the yolo log with the session, the mapped tool, the reason and the command or path, as plugin/hooks/rule-bypass-guard.mjs:64 and codex/hooks/pre-tool.mjs:128-130 do; a permitted `gh pr merge` writes a `merged` event; outside yolo neither is written, and the refusal and exit code are unchanged. `renderReport` (lib/yolo-report.mjs) lists the Antigravity refusal. The test 'BF-MX8ECB5CCF9J: the Antigravity guard logs refused and merged events in yolo' in tests/antigravity-plugin.test.mjs fails on the parent commit, which logs nothing."
    check:
      command: "grep -qF 'BF-MX8ECB5CCF9J: the Antigravity guard logs refused and merged events in yolo' tests/antigravity-plugin.test.mjs && grep -q 'logEvent' plugin/antigravity/orbit/hooks/pre-tool.mjs && node --test tests/antigravity-plugin.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    done: true
    text: "changelog.d/bf-mx8ecb5ccf9j.md has one bullet: after the next `orbit update`, a permission flag the operator types on `agy` is no longer doubled by yolo's, a Codex flag on an `agy` line no longer drops it, and `orbit yolo report` includes Antigravity's refusals and merges; to keep yolo's flag off an `agy` launch, set `ORBIT_INTERACTIVE_NO_YOLO` as before."
    check:
      command: "test -f changelog.d/bf-mx8ecb5ccf9j.md && grep -q 'agy' changelog.d/bf-mx8ecb5ccf9j.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: lib/antigravity-adapter.mjs }
    - { kind: path, ref: plugin/antigravity/orbit/hooks/pre-tool.mjs }
    - { kind: path, ref: plugin/hooks/rule-bypass-guard.mjs }
    - { kind: path, ref: codex/hooks/pre-tool.mjs }
  outputs:
    - { kind: interface, ref: "_yolo_own_flag antigravity: Antigravity's own permission flag suppresses yolo's, Codex words do not", ac: [AC1, AC2] }
    - { kind: interface, ref: "Antigravity pre-tool hook: refused and merged yolo log events", ac: [AC3] }
    - { kind: doc, ref: changelog.d/bf-mx8ecb5ccf9j.md, ac: [AC4] }
  effects:
    writes: ["ops/agents.zsh", "plugin/antigravity/orbit/hooks/pre-tool.mjs", "tests/autonomy-flags.test.mjs", "tests/antigravity-plugin.test.mjs", "changelog.d/bf-mx8ecb5ccf9j.md", "backlog/bf-mx8ecb5ccf9j.md"]
    changes: [cli-surface, plugin-hook]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2402a-8ef2-7ab1-b35c-00b36e13ce12, usage: { input: 61540, cache_read: 1024896, output: 4582 }, context_pct: 15.6 }
---

Two small Antigravity gaps under yolo, one pull request.

**(a) `agy` takes Codex's branch of `_yolo_own_flag`.** `agy()` calls `_agent_launch antigravity`
(ops/agents.zsh:3448). `_agent_launch` adds yolo's flags unless `_yolo_own_flag` says the operator already chose a
permission mode (:3322-3324). `_yolo_own_flag` (:3132-3147) has a branch for `claude` and an `else` that tests
Codex's words (`-s`, `--sandbox`, `-a`, `--ask-for-approval`, `--full-auto`, `--yolo`,
`--dangerously-bypass-approvals-and-sandbox`, `-c default_permissions=`). Antigravity's own permission flag is
`--dangerously-skip-permissions` (lib/antigravity-adapter.mjs:13-18, `PERMISSION_MODES` at :94), which that branch
does not know. So a flag the operator types on `agy` is not read as a chosen mode and yolo's flag is added again, and
a Codex word on an `agy` line wrongly suppresses yolo's flag. Fix: an `antigravity` branch that matches Antigravity's
own permission flags. Check `agy --help` for any other permission flag, list what it shows in the PR body with the
agy version, and match those too.

**(b) The Antigravity guard writes nothing to the yolo log but `session`.** When the rule guard refuses a call,
plugin/hooks/rule-bypass-guard.mjs:64 and codex/hooks/pre-tool.mjs:128-130 log a `refused` event in a yolo
repository, and both log `merged` when a `gh pr merge` passes (:68-69 and :134-135). The Antigravity hook
(plugin/antigravity/orbit/hooks/pre-tool.mjs, the rule-guard block near lines 71-88) denies with no event, so
`orbit yolo report` cannot see an Antigravity refusal. Fix: log the same two events with the same fields, using
`ctx.at(cwd)` for the repository's yolo state and name, as the other two hooks do. The session-start hook already
imports `logEvent` (plugin/antigravity/orbit/hooks/session-start.mjs:12).

## How

Write AC1, AC2 and AC3's tests first and run them against the parent commit; record the observed failures in the PR
body. Then search for siblings: any other `_agent_launch` caller whose tool falls into the `else` branch, and any
other hook path that refuses without logging. List them as found work; they do not widen this task.

## Decisions

Operator decision (2026-12-04): fix both: the same limits on what an agent may touch in every harness, enforced by Orbit, and the same prompt behaviour in every harness. Why: the operator's answer to the three options offered ("We should fix both 1 & 2"). Alternatives: limits only; prompt behaviour only; neither, fixing just the badge wording and the stale table.

## What this task does not do

It does not change which flag yolo gives Antigravity (`FLAGS` in plugin/lib/autonomy.mjs:16), add a bounded
Antigravity mode (T-MWWVV68MWYOZ owns that qualification), or log the ask or stop events Antigravity has no hooks for.
The one permissions table that would replace `_yolo_own_flag` is the plan's parked phase 3, which lands after this.

Related: T-MWWVV68MWYOZ, BF-MW2WV1RCCLZQ (the earlier `_yolo_own_flag` fix for Codex's permission profile), EN-MX8EHPJ8QG94, the
initiative that lists this task.

## Investigation

Root-cause hypothesis (before runtime edits): ops/agents.zsh:3276 routes Antigravity through Codex matching, and plugin/antigravity/orbit/hooks/pre-tool.mjs:84 denies without emitting an event. Confirmed if parent regression tests show doubled bypass, missing bypass for Codex words, and zero audit events; refuted if those inputs already behave correctly.

Parent reproduction: `node --test --test-name-pattern BF-MX8ECB5CCF9J tests/autonomy-flags.test.mjs tests/antigravity-plugin.test.mjs` on the unchanged parent runtime failed all three: AC1 2 !== 1 flags; AC2 argv ["-s","read-only","hi"] missing bypass; AC3 0 !== 3 events. This confirms the hypothesis. Dedicated provider matching and the existing ctx.at(cwd)/logEvent pattern address those exact causes.

Agent decision (2026-12-04, yolo): recognise --mode, --mode=* and --sandbox alongside Antigravity's bypass flag. Why: agy 1.5.23 --help identifies these as execution/permission controls. Alternatives: bypass only (rejected: overrides operator plan/sandbox choice); copy Codex matching (rejected: reproduces incorrect suppression).

## Found work

Caller search found only claude, codex and antigravity passed to _agent_launch; no additional provider sibling. Other pre-tool denial paths (PM, installed-copy and project .codex controls, plus guard exceptions) do not emit refused events; equivalent early denials exist in other harnesses. These broader audit-policy paths are outside this initiative's specified rule-guard parity fix and are recorded without widening scope or minting unrelated work.
