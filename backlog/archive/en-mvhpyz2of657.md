---
id: EN-MVHPYZ2OF657
title: "Harness registry: capability fields replace the run-log provider enum and the codex forks in metering, headroom and plan limits"
type: EN
status: DONE
owner: agent
stream: implement
kind: refactor
points: 5
depends_on:
  - NF-MVHOH10JWQDR
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "tests/plan-check.test.mjs, tests/plan-limits.test.mjs, tests/headroom.test.mjs, tests/run.test.mjs, tests/program.test.mjs, tests/chain-usage.test.mjs and tests/session-rollup.test.mjs pass without edits to their assertions; a plan naming `engine.provider: codex` validates, launches, meters and forecasts exactly as before."
    check:
      command: node --test tests/plan-check.test.mjs tests/plan-limits.test.mjs tests/headroom.test.mjs tests/run.test.mjs tests/program.test.mjs tests/chain-usage.test.mjs tests/session-rollup.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-unchanged
    text: "One module, chain/harnesses.mjs, exports the registry: a row per harness (`claude`, `codex`) with `metering` (`dollars` or `tokens`), `resume` (bool), `guards` (`plugin-hooks` or `githooks-only`), `sandbox` (the name of the per-harness sandbox translation, or null), `headroom` (the reader's name in ops/tokens.mjs or null), `model_pattern` and `default_model`. chain/program-model.mjs's three `=== 'codex'` branches, ops/plan-limits.mjs's three, chain/plan-check.mjs's model pattern, default model, effort and `agent_minutes` branches and chain/headroom.mjs's `modelAdvice` provider check read the registry instead of the literal; the run-log `provider` fields in chain/run.mjs validate against the registry's keys, and docs/BATCH.md's event table says so. A negative grep proves the literal is gone from those sites."
    check:
      command: "test -f chain/harnesses.mjs && ! grep -nE \"=== ?'codex'|!== ?'codex'\" chain/program-model.mjs ops/plan-limits.mjs chain/headroom.mjs && grep -q 'harnesses' docs/BATCH.md"
      expected_exit: 0
actuals: { run: 2026-10-21-3-routing-0-1, unit: 2, model: "claude-fable-5-1[1m]", harness: claude, pr: 554, cost_usd: 12.07, cycle_minutes: 45, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Follow-on from NF-MVHOH10JWQDR (docs/research/routing-evidence.md, "Harness and model registry"). On 2026-10-21,
51 non-test code files mention codex and 31 branch on the literal; `codex` doubles as "token-metered, no dollar cap"
in chain/program-model.mjs (:102, :202, :236), ops/plan-limits.mjs branches on it three times (:62, :66, :81),
chain/headroom.mjs `modelAdvice` throws on any other provider (:243), and the run-log event types `agent-launched`
and `agent-usage` carry `provider: enum(claude|codex)` (chain/run.mjs:89, :91). A third harness today is a third
copy of each fork. The research note's registry puts the capability a fork encodes into a field, so the sites that
ask "is this codex?" ask "how is this harness metered?" instead.

This is the schema-adjacent change the note flagged: the run-log `provider` enum becomes the registry's key set. It
is a refactor: two harnesses in, two harnesses out, every behaviour the same; a third harness row is a later feature
(RS-MVHOIHN9S1WO's intake note says which). Out of scope here: the launcher's if/else (chain/launch-agent.sh:154),
the per-harness monitors and readers (chain/codex-agent.mjs, chain/claude-agent.mjs, chain/codex.mjs), the shell and
status surfaces (ops/agents.zsh, ops/tab_status.mjs) and the sandbox translations (ops/brainstorm.mjs): the registry
names them by capability; it does not move them.

## Tests that prove it

- The existing suites over the code, unchanged: tests/plan-check.test.mjs, tests/plan-limits.test.mjs,
  tests/headroom.test.mjs, tests/run.test.mjs, tests/program.test.mjs, tests/chain-usage.test.mjs,
  tests/session-rollup.test.mjs. Say in the pull request which ones cover each moved branch.
- A new tests/harnesses.test.mjs pins the two rows' fields and that a run-log line with an unknown provider is still
  refused.

## Agent decisions

Agent decision (2026-10-21, yolo): the rows carry `title`, `effort_values` and `time_limited` beside the seven fields the criterion names, `sandbox` names `claudeSettings` and `codexArgs` (each harness's whole read-only launch translation in ops/brainstorm.mjs), and `headroom` names `claudePlan` and `codexLimits`. Why: plan-check's effort and `agent_minutes` branches and headroom's titles need a field to read, and the research note's `markdownOnlyDenies` is a helper both sandboxes share, not Codex's translation. Alternatives: keep the seven fields and leave those branches on the literal (rejected: the criterion names the effort and `agent_minutes` branches as sites to move); name `sandboxFilesystem` and `codexFilesystem` (rejected: those are the filesystem rules alone, not the translation each launch passes).
Agent decision (2026-10-21, yolo): `harness(id)` and `metering(id)` read an absent or unknown id as the default harness (`claude`), while `isHarness` and the run-log validation stay strict and `readCredentials` of an unknown id returns null. Why: the forks this replaces asked "is this codex?" and treated everything else as Claude, so a snapshot without an engine or a launch line without `provider` must keep its answer; a login for an unknown CLI does not exist. Alternatives: throw on an unknown id everywhere (rejected: older run logs and snapshots without `provider` would start failing in the program budget); read Claude's credentials for an unknown id, as the old else-branch did (rejected: no caller passes one, and a token for the wrong vendor is a latent bug, not behaviour to keep).
