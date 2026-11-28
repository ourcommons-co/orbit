---
id: EN-MUWD1CUEOUW5
title: Poll pull-request checks slowly and cap automatic re-entries
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      Every place Orbit tells a session to watch a pull request's checks polls at sixty seconds and stops on the
      first failure: `gh pr checks <pr> --watch --interval 60 --fail-fast` in chain/briefs/AGENT.md section 3 step
      6, chain/batch_plan_brief.mjs, ops/backlog_mint_brief.mjs, plugin/commands/unblock.md, AGENTS.md "Making a
      change" step 5, and the yolo rules' landing rule (`yoloRules` in plugin/lib/autonomy.mjs, rule 4). The flag
      exists on the installed `gh` (`gh pr checks --help` lists `--interval`). Every brief keeps its yolo pointer
      line (tests/yolo-briefs.test.mjs pins it).
    check: { command: "grep -q -- '--interval 60' chain/briefs/AGENT.md && grep -q -- '--interval 60' chain/batch_plan_brief.mjs && grep -q -- '--interval 60' ops/backlog_mint_brief.mjs && grep -q -- '--interval 60' plugin/commands/unblock.md && grep -q -- '--interval 60' AGENTS.md && grep -q -- '--interval 60' plugin/lib/autonomy.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      chain/briefs/AGENT.md section 3 step 6 allows two rounds of fixes after a red check, not three, before the
      agent stops with `test-failure`, and says why in one clause (each automatic re-entry costs a full CI run and
      the evidence is that two is where the odds stop improving); the yolo rules' landing rule says two rounds
      too, so the two texts agree. docs/BATCH.md section 4 or 7 says the same where it describes the agent's
      landing. tests/batch-briefs.test.mjs pins the interval flag and the two-rounds wording in the agent brief and
      the two command briefs; tests/yolo.test.mjs pins it in the rules.
    check: { command: "grep -q 'two' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs tests/yolo.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

`gh pr checks --watch` refreshes every ten seconds by default. One practitioner measured about ninety polls per
fifteen-minute wait, several API requests each, and every session on an account draws on the same five-thousand
requests an hour (GitHub's documented user-token pool); several agent-run repositories filed the same issue. With
several lanes each watching a pull request, Orbit's chain drains that pool before any runner is busy, and a
drained pool shows up as mysterious `gh` failures in unrelated sessions. Sixty seconds with `--fail-fast` is the
documented fix, and the interval flag exists on the installed `gh`.

The re-entry cap comes from the same research (the planning session's report on agent fleet resource and CI
limits, 2026-10-06): each failed check cuts a pull request's merge odds by about fifteen percent, agent pull
requests cost two to three CI runs each, and merge-queue practice caps automatic re-entries at two. The brief's
"three failed rounds" becomes two; the third attempt is the operator's or a routed task.

Smallest possible change: brief and doc text only, with the tests that pin it. No engine code.

Agent decision (2026-10-06, yolo): the agent brief's watch step also says to watch again when `gh pr checks --watch` returns while only a gate job is listed, and the rule-bypass guard's two "wait with gh pr checks --watch" messages name the same sixty-second command. Why: unit 2 of this run saw `--watch` return 0 with only the `scope` job listed, before its gated test jobs existed; and the guard's messages are instructions to a session, which the criteria want at sixty seconds. Alternatives: leave both for a separate task.
