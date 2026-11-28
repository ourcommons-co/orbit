---
id: BF-MW3EW1UU6KYR
title: "Find out why Codex sub-agents survive --disable multi_agent in a seedling, and stop them or stop claiming the wall"
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A Codex seedling launched with the sandbox's flags cannot spawn a sub-agent, proved against the real CLI where it is installed and with a recorded fixture in CI. If Codex offers no way to stop it, the launch says so and docs/OPS-MENU.md no longer lists the wall as held."
    check:
      command: "grep -q 'codex seedling cannot spawn a sub-agent' tests/brainstorm-codex-walls.test.mjs && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.503916, session: c1840454-b93e-47b0-ad5c-b583f6daa9ef, usage: { input: 112, cache_creation: 241838, cache_read: 8846321, output: 89975 }, context_pct: 25.7 }
route: { class: ops, detail: "access: only the operator can give the personal review this security change asks for (docs/research/seedling-sandbox.md); the pull request is open with its checks reported, and it is not merged. Merge it, or say what to change." }
---

BF-MW2WV1RCCLZQ's agent reports sessions spawning sub-agents with `--disable multi_agent` passed and `codex features list` showing `multi_agent` and `multi_agent_v2` off, on codex-cli 0.166.0 too. The bypass flag does not explain it, so that wall stays unproved. Its agent would mint this one first.

It matters because a sub-agent may not carry the seedling's permission profile, which BF-MW2WV1RCCLZQ also lists as not probed. Check that too, in a scratch Codex home with no login where possible, and without pointing a session at real credentials.

Listed as found work by the agents of drain t-mw31ahwt1e2y (T-MW31AHWT1E2Y) and left unminted. Nobody has verified it since, so reproduce it first, and say in the pull request if it does not hold.

Security change: it bears on what a seedling can reach. The operator reviews this task's pull request personally, and it is not merged on a green check alone (docs/research/seedling-sandbox.md).

Tests: tests/brainstorm-codex-walls.test.mjs.

## Hypothesis

`--disable multi_agent` sets one feature flag, and the tools come from somewhere else: Codex's model catalog gives a
model `multi_agent_version: v2`, which offers the `collaboration.*` tools whatever that flag says, while
`codex features list` reports only the flags. `agents.enabled=false`, which the seedling does not pass, is the switch.
Confirmed if that word removes the tools under the seedling's own command line and a child never starts; refuted if the
route survives it.

## Cause

Confirmed, and the report holds: reproduced first on the parent commit 9f0606bc with the real codex-cli 0.166.0, a scratch
`CODEX_HOME` and `HOME` with no login, and a loopback model (`node --test tests/brainstorm-codex-walls.test.mjs` failed
there with `offered collaboration.followup_task, ... collaboration.spawn_agent, ...`). `codexArgs` (ops/brainstorm.mjs)
passed `--disable multi_agent` only. `codex debug models` gives most models `multi_agent_version: v2`, and that offers the
`collaboration.*` tools whatever the flags say, while `codex features list` reports only the flags: both `false`, as the
report said, with a child running. Not the bypass flag: these runs have none, under the profile.

Each row is `codexArgs`' words plus the change named, model `gpt-6.1-sol` unless given:

| Words | Tools offered | `collaboration.spawn_agent` | Child |
|---|---|---|---|
| as they were (also `gpt-6-astra`, 0.165.0, the real TUI with and without `--no-daemon`) | six `collaboration.*` | started | yes |
| as they were, on `gpt-5.6-luna` (v1), `gpt-5.5` (none) | none | `unsupported call` | no |
| + `--disable multi_agent_v2` | six | started | yes |
| + `agents.max_threads=1` | six | started | yes |
| + `agents.enabled=false` | none | `unsupported call` | no |
| + `agents.enabled=false`, and a user config `multi_agent_v2 = true` (`debug prompt-input`) | six | not asked | not asked |
| + `agents.enabled=false`, `--enable multi_agent_v2` (control) | six | started | yes |
| + `agents.enabled=false`, `--disable multi_agent_v2`, user or project config reopening all three | none | `unsupported call` | no |
| + both, 0.165.0; both, the real TUI with and without `--no-daemon`; `CODEX_CONTRACT`, all 12 catalog models | none | `unsupported call` | no |

Why the fix addresses it: `codexArgs` now passes the router's `CODEX_CONTRACT`, which holds the switch and pins the flags
against a config that reopens them. Since a later Codex may change this again, the launch also refuses when the prompt
input it already asks for lists a sub-agent tool.

The sub-agent's permission profile, which BF-MW2WV1RCCLZQ left unprobed: a child that does start carries it. Under the
words without the contract, the child's rollout records `workspace-write` with only the ideas folder writable, and its
shell was refused a write in the working directory and a read of `~/.ssh`, and allowed a `.md` in the ideas folder (record:
tests/fixtures/codex-seedling-subagent.json, `control`). Its network is open, as its parent's is. `agent_type` naming a
user-level role with `sandbox_mode = "danger-full-access"` also gave a child under the profile, but this is weak evidence:
the tool's schema on this client has no such field (docs/research/model-routing-probes.md), so the argument may simply have
been ignored. A repository's `.codex/agents` role, which the old comment on `CODEX_DISABLE` worried about, was not probed.
With the route removed neither can start. None of this speaks to the full-access sessions BF-MW2WV1RCCLZQ counted, which
had no profile to carry.

Other routes, on 0.166.0:

- Code mode's nested tools in `functions.exec`: no delegation tool, with or without the contract.
- The daemon: not a route. A launch with `-c` runs without it (docs/OPS-MENU.md). With an app server listening for the
  scratch home, the model requests still came from the session's own process, and the outcome was the same.
- Resuming a thread opened without the contract (`exec resume`, and the real TUI): the old tool list replays from history,
  so the model still reads it, but the call is refused and no child starts.

Limits:

- A session can start another CLI from its shell. That is not a sub-agent tool and this does not stop it (recorded as a
  route in docs/research/model-routing-probes.md). It would be a child process of the sandboxed shell, with the credential
  files denied. Not probed here, and that denial says nothing about a login held elsewhere, such as a keychain.
- The launch check reads the tool list in `codex debug prompt-input`. `gpt-5.5` lists none there, so for that model only
  the words hold (shown against the real client), and a later Codex that moved the list would blind the check. The real-CLI
  test fails on that case, on a machine that has the CLI.
- Probed on 0.166.0 and, for the core rows, 0.165.0. The check's word list knows the names that client uses. The real-CLI
  test looks wider, so a rename fails there.
- Einstein gets the words through `codexArgs` but has no policy check of its own. The Socrates reviewer and design-map
  repair pass `--disable multi_agent` only: T-MW3FTIYHY4LE.

Agent decision (2026-11-05, yolo): stop the sub-agents with the router's `CODEX_CONTRACT` rather than saying the wall does not hold. Why: Codex offers a way that the real client honours, and this contract is already qualified for routed launches. Alternatives: withdraw the claim from docs/OPS-MENU.md (rejected: the AC keeps that for when Codex offers no way); a new seedling-only word list (rejected: a second copy of a safety contract to drift from the first).
Agent decision (2026-11-05, yolo): a prompt input with no tool list passes the sub-agent check. Why: `gpt-5.5` has none and is held by the words, so refusing would close seedlings on a working model for what the check cannot see; the real-CLI test guards the listing models. Alternatives: refuse with no tool list (rejected: blocks that model outright); drive a loopback turn at each launch to read the true inventory (rejected: a model-shaped server in the launch path for one rare model).
Agent decision (2026-11-05, yolo): do not merge this pull request on green checks; leave it open and route the task to the operator. Why: the task says the operator reviews it personally and it is not merged on a green check alone, which is more specific than yolo's landing rule. Alternatives: queue the merge under yolo (rejected: a general grant does not lift a specific reservation on a security change); hold the branch unpushed (rejected: the operator would have nothing to review).
