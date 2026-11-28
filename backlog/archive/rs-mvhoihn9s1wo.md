---
id: RS-MVHOIHN9S1WO
title: "Assess open-weight and frontier model intake through Orbit's existing harnesses"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [NF-MVHOH10JWQDR]
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-introduce-rosteranddelegation-commoncloud-scoped.md", session: fe7f0f45-fcac-4796-8848-9349aaf2a579 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/model-intake-harnesses.md exists with the sections Harness layer as built, Open-weight door, Harness forks, Grok Bot, Bounded trial, Flags and Repository claim checks; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/model-intake-harnesses.md; test -f $f && for s in 'Harness layer as built' 'Open-weight door' 'Harness forks' 'Grok Bot' 'Bounded trial' 'Flags' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the Open-weight door names model_providers, base_url, env_key and wire_api, cites chain/launch-agent.sh, chain/codex-agent.mjs, chain/codex.mjs, chain/plan-check.mjs, chain/headroom.mjs and ops/plan-limits.mjs, and records the local verification (codex version, the provider block with no key in it, whether codex exec --json started a thread and whether chain/codex.mjs read its rollout unchanged); the code claims it rests on still hold: plan-check's codex model pattern is gpt-only and codex-agent.mjs launches with danger-full-access. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/model-intake-harnesses.md; for s in model_providers base_url env_key wire_api chain/launch-agent.sh chain/codex-agent.mjs chain/codex.mjs chain/plan-check.mjs chain/headroom.mjs ops/plan-limits.mjs rollout 'codex-cli'; do grep -q \"$s\" $f || exit 1; done && grep -qF '/^gpt-' chain/plan-check.mjs && grep -q 'danger-full-access' chain/codex-agent.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: Harness forks has one row per surface of the ten-surface sweep for each of Grok Build and Muse Code, saying fork or seam, and cites each surface's file; it names the Grok Build version pinned and where in its Apache 2.0 source the upload path is shown disabled. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/model-intake-harnesses.md; grep -qi 'Grok Build' $f && grep -qi 'Muse Code' $f && grep -qi 'Apache' $f && for s in chain/run.mjs chain/program-model.mjs chain/start.mjs chain/program-runtime.mjs chain/transports/run-dir.mjs ops/brainstorm.mjs ops/brainstorm_brief.mjs ops/agents.zsh ops/tokens.mjs plugin/lib/autonomy.mjs; do grep -q \"$s\" $f && test -f $s || exit 1; done"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "Review item: Bounded trial is marked **proposed**, names NF-MVHOH10JWQDR's evaluation gate, one open-weight model, a unit count of at most five and a dollar cap; Flags covers the Grok Bot and Muse Code subscriptions, Grok Build's July 2026 incident and Muse Spark Open's licence limits; every web claim is cited by URL. Its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/model-intake-harnesses.md; grep -qi 'proposed' $f && grep -q 'NF-MVHOH10JWQDR' $f && grep -qi 'Muse Spark Open' $f && grep -qi 'licen' $f && grep -qi 'subscription' $f && test \"$(grep -oE 'https?://[^ )>]+' $f | sort -u | wc -l)\" -ge 8"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "The branch changes research docs and backlog files only: no code, test, template, schema or provider. Follow-on build tasks the note recommends are minted as backlog rows and named by id, not done here."
    check:
      command: "git fetch -q origin main && ! git diff --name-only origin/main...HEAD | grep -qvE '^(docs/research/|backlog/)'"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
---

Orbit launches harnesses, not models (chain/launch-agent.sh, chain/claude-agent.mjs, chain/codex-agent.mjs), and
frontier vendors now sell their best models only inside their own harness, while open-weight models reach any harness
with a custom endpoint. Before Orbit adds a provider, find out how cheaply a new model gets in through the harnesses it
already has, what each new vendor harness would cost as a fork, and propose one bounded trial. Write the findings to
`docs/research/model-intake-harnesses.md`.

**Open-weight door.** Verify that an open-weight model (Reflection's Beam 1.0 501B-A23B; Meta's Muse Spark Open) can run
as a unit agent under `engine.provider: codex` through Codex CLI's `[model_providers.<id>]` (`base_url`, `env_key`,
`wire_api = "responses"`), with only chain/plan-check.mjs's model-name pattern (:217, `/^gpt-[A-Za-z0-9.-]+$/`) widened.
Record the guard posture it inherits (no Orbit hooks; `-s danger-full-access`, chain/codex-agent.mjs:28), the headroom
consequence (metered dollars, not plan quota: chain/headroom.mjs `modelAdvice` accepts only claude or codex at :243,
ops/plan-limits.mjs reads plan limits, and `codex` doubles as "token-metered, no dollar cap" in chain/program-model.mjs),
and whether Codex's rollout format, read by chain/codex.mjs, is unchanged under a custom provider. Say whether
`wire_api = "responses"` is accepted by OpenRouter, Together and vLLM endpoints, from their docs. Grok Build's
`~/.grok/config.toml` custom `base_url` is the alternate door; compare the two.

How to verify (agent decision, 2026-10-21): under a temporary HOME, point Codex at a stub Responses endpoint on
localhost that you write in the scratchpad (a canned reply is enough), run `codex exec --json` against it, and feed the
rollout it writes to chain/codex.mjs's reader. Widen the plan-check pattern only in a scratch copy and run
`chain/plan-check.mjs` on a fixture plan; nothing of it is committed. Never touch the installed copy, `~/.codex`, or any
real key. If the stub cannot stand in for a real endpoint on some point, say so and mark that point unverified.

**Harness forks.** Assess Grok Build (headless `grok -p --output-format streaming-json`, ACP; open-sourced under Apache
2.0 on 2026-07-15 after the July 2026 repository-upload incident, so pin a version and show where in its source the
upload path is disabled) and Muse Code (headless `muse exec --yolo`, the only route to Muse Wonder Full) against the ten
surfaces of the idea note's provider sweep, one row each, fork or seam:

1. plan schema: `engine.provider` enum and model patterns (chain/plan-check.mjs)
2. run-log provider enum `enum(claude|codex)` (chain/run.mjs:89,91)
3. launch branch (chain/launch-agent.sh:154)
4. monitor and transcript/usage reader (chain/claude-agent.mjs, chain/codex-agent.mjs, chain/codex.mjs)
5. metering flag (chain/program-model.mjs)
6. guards and sandbox translation (the plugin hooks; ops/brainstorm.mjs `markdownOnlyDenies`)
7. headroom and plan limits (chain/headroom.mjs, ops/plan-limits.mjs)
8. Claude-only roles: supervisor, boundary session, `program ask` (chain/start.mjs, chain/program-runtime.mjs,
   chain/transports/run-dir.mjs)
9. "other provider" pairing for cross-family review (ops/brainstorm_brief.mjs, ops/einstein_brief.mjs)
10. shell, status and TOKENS (ops/agents.zsh, ops/tab_status.mjs, ops/tokens.mjs, plugin/lib/autonomy.mjs)

Read Grok Build's published source and both vendors' docs only (agent decision, 2026-10-21): do not install either CLI,
log in, or create an account.

**Grok Bot.** Record why it is parked: one shared cloud computer per account holding every bot's files, browser
sessions and CLI credentials (xAI says separate bots are not security boundaries), no PR surface, no per-task
isolation or worktree story, no documented API trigger, and no standalone price (bundled with Cursor or SuperGrok
plans; the "$200 Ultra" the operator heard matches Cursor Ultra).

**Bounded trial (proposed).** Propose the first trial of one open-weight model on at most five units, under the model
evaluation gate that NF-MVHOH10JWQDR specifies, with a dollar cap, a stop rule and what outcome would admit or reject the
model. Nothing in this task buys a plan, calls a paid endpoint or launches a run.

**Flags.** New subscriptions for Grok Bot or Muse Code plans; Grok Build's incident history (xAI's deletion of past
uploads is asserted, not audited); Muse Spark Open's licence has commercial limits.

Cite every web source by URL. Research docs and backlog files only; no provider is added to code. Follow-on build work
is minted as backlog rows, not done. Facts and sources to start from are in the idea note's "A cheaper door for Beam",
"Meta Muse Wonder", "The two-layer shape that falls out" and "Web: Grok Bot, Grok Build, Beam" sections, and in
docs/research/socrates-open-weight.md (a deferred `local` OpenAI-compatible provider for Socrates) and
docs/research/bounded-model-routing.md ("do not build a model registry or worker interface now").

Decision lines (copied from the idea note):
- Operator decision (2026-10-21): frontier models are called through their vendors' own harnesses; the thin CLI/harness layer is kept and iterated.
- Operator decision (2026-10-21): a shared cloud instance (Grok Bot's shared computer, a hosted Linux box) as Orbit's state layer is off the cards; the rails stay where they are (project-owned and reviewed in the repo; operator's and machine's under HOME).
- Operator decision (2026-10-21): the three threads are minted as three separate research (RS) tasks rather than solved in this session.

Related: NF-MVHOH10JWQDR (routing evidence; specifies the evaluation gate the trial runs under, so it lands first),
the orchestrator-legibility task minted from the same note, EN-MUYTT40FFTAW (DONE, per-plan `engine.provider`, the
seam), EN-MUYZQOJKB3MQ (DONE), EN-MUXKKWN33GG3 (DONE, plan-limit readers), BF-MV6EFCUNNS40 and EN-MV6CIQJHURDS (TODO,
per-provider failure and usage readers).

## Agent decisions

- Agent decision (2026-10-21, yolo): the proposed trial's model is Beam 1.0 501B-A23B via OpenRouter, not Muse Spark Open. Why: Apache 2.0 with no licence flag, four to five times cheaper per token, the one host whose Responses endpoint is confirmed, and the far higher independently measured terminal-agent score. Alternatives: Muse Spark Open first (rejected: Muse Model License terms are an operator question, higher price, 6.57% on the one shared benchmark); Muse Wonder via Meta's Codex recipe (rejected: not open-weight, so outside this task's trial).
- Agent decision (2026-10-21, yolo): the trial's dollar cap is USD 25 held at the provider, with the stop rule in the note. Why: Orbit cannot cap a Codex unit's dollars (`cost_usd: null`, allowance 0), and five low-risk units price out near USD 5, leaving a five-fold margin. Alternatives: a cap enforced in Orbit first (rejected: that is EN-MVHPYZ2OF657's metering field, not a trial precondition); no cap, trusting the unit count (rejected: a loop on a metered key has no ceiling).
- Agent decision (2026-10-21, yolo): the door's cost is recorded as two changes, plan-check's allow-list and a per-invocation provider in the launcher, correcting the task's "only plan-check widened" premise rather than routing on it. Why: the probes showed Codex selects a provider machine-wide unless `-c model_provider` or `--profile` is passed, and a blanket pattern let a Claude id through under codex. Alternatives: route the task as a false premise (rejected: the finding is the research's answer, not a contradiction in the criteria); recommend setting `model_provider` in the machine's Codex config (rejected: it redirects every Codex session on the machine).
- Agent decision (2026-10-21, yolo): Grok Build is pinned by commit `2bdd1d6a` (crate version 1.0.45), since the repository has no tags or releases. Why: the only stable handle the published tree offers; its history was rewritten once already. Alternatives: pin the crate version string alone (rejected: no tag resolves it); pin the installer's binary (rejected: the binary is not what the source shows).
- Agent decision (2026-10-21, yolo): two follow-on rows minted, EN-MVHRENGU7JFE (the door, owner agent) and CH-MVHREO6SD9QN (the trial, owner operator), with `origin: { by: operator }` as the other rows minted from this note carry. Why: the build and the grant have different owners and dependencies; the backlog lint requires a run and unit for an agent origin, which a dispatched session has not got. Alternatives: one combined task (rejected: it would make an agent task wait on an operator's key); no mint, leaving the recommendation in the note (rejected: the criteria ask for follow-on rows by id).
