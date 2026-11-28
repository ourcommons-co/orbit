---
id: BF-MW2WV1RCCLZQ
title: "Codex seedlings run with no sandbox: 24 of 25 rollouts record danger-full-access instead of the brainstorm permission profile"
type: BF
status: DONE
owner: agent
stream: implement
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
    text: "A Codex seedling started the way the tab starts it (the brainstorm command line through the shell's codex launcher, in a project with yolo on) reaches Codex with the brainstorm permission profile in force: the argv carries no --dangerously-bypass-approvals-and-sandbox, and no user-level sandbox_mode replaces the profile. A test drives the launcher with a recording codex stub in a yolo fixture project and asserts the argv; it fails on the code before the fix."
    check:
      command: "node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Before the tab opens, the launch checks the policy Codex would run under, as it already checks the MCP inventory, and refuses to open a seedling whose effective policy is not the brainstorm profile, naming what replaced it. A test with a fake codex that reports danger-full-access asserts the refusal and its message; a failed probe refuses too rather than opening."
    check:
      command: "node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Review item: the task body has a Cause section that says which candidate turned the profile off (the yolo flag the launcher prepends, the user config's sandbox_mode, or both), shown by a probe with a scratch CODEX_HOME and no model turn. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Cause' backlog/bf-mw2wv1rcclzq.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.442187, session: c0c9968c-c8d8-4151-a9cc-070d14c05255, usage: { input: 72, cache_creation: 230016, cache_read: 5601754, output: 74071 }, context_pct: 24.3 }
---

A Codex seedling is meant to run under the `brainstorm` permission profile (`codexArgs` in ops/brainstorm.mjs:
`:read-only` plus the ideas folder and the backlog dir writable, credential files denied, no approvals). The
rollouts say it has not: of the 25 Codex rollouts recorded in a brainstorm space between 2026-10-07 and 2026-11-04
(16 root threads, 9 sub-agent threads), 24 record `sandbox_policy: danger-full-access` and one, the first, records
`workspace-write`. Behaviour matches the record: three sessions ran `git commit`, `git push`, `gh pr create` and
`gh pr merge` to completion, one ran `git worktree add`, two ran `npm ci` and `npm test`, and six spawned sub-agents
although the launch passes `--disable multi_agent`. So for Codex neither of the seedling's purposes is enforced: it
can start the work, and it reads every credential with the network open.

Two candidate causes, both present on the machine the rollouts came from; which one applies is not verified:

- `_agent_launch` (ops/agents.zsh) prepends the yolo flags (`plugin/lib/autonomy.mjs`:
  `--dangerously-bypass-approvals-and-sandbox` for Codex) unless `_yolo_own_flag` sees a permission mode on the
  command line, and it recognises `-s`, `--sandbox`, `-a`, `--ask-for-approval`, `--full-auto` and `--yolo`, not the
  `-c default_permissions=...` a seedling passes. The Claude seedling is unaffected: its own flag removes prompts
  only, and its sandbox comes from `--settings`.
- The user-level Codex config sets `sandbox_mode = "danger-full-access"`, which may replace the profile as the
  `-s` flag does (the header of ops/brainstorm.mjs records that `-s read-only` replaces it).

Root-cause hypothesis to confirm with the regression test: the launcher's yolo flag turns the sandbox off for a
command line that chose its permissions with `-c default_permissions`. Evidence that would refute it: the recording
stub shows no bypass flag in a yolo project, in which case the user config is the cause and the fix is to make the
profile win over it (or refuse the launch).

Once the profile is back in force, every Codex seedling meets the temp-file refusal of BF-MW2WV7DAYZPC, seen in the
one sandboxed session: land that task with this one or straight after it.

Security change: this restores walls recorded in EN-MV3G8Q5KY5XI. The operator reviews this task's pull request
personally.

Found by BF-MVXIJKLGUCDF's review of the seedling sandbox (docs/research/seedling-sandbox.md, which ranks this task among its follow-ups).

## Cause

The yolo flag the launcher prepends, on its own. The user config's `sandbox_mode` did not turn the profile off in any
version probed. Refuted: "both", and the task's second candidate.

`_yolo_own_flag` (ops/agents.zsh) did not read `-c default_permissions=...` as a chosen permission mode, so in a yolo
project `_agent_launch` put `--dangerously-bypass-approvals-and-sandbox` first. The recording stub on the parent commit
e9c0da22 received `--dangerously-bypass-approvals-and-sandbox -c default_permissions="brainstorm" ...`
(`node --test tests/brainstorm-codex-walls.test.mjs`: R1 failed there on that assertion).

Probe: `codex <words> debug prompt-input` with a scratch `CODEX_HOME` and no login, codex-cli 0.166.0, no model turn.
It prints the prompt a session on those words starts with, whose permissions block states the policy.

| Scratch config | Command line | Reported |
|---|---|---|
| none | the profile | `workspace-write`, roots exactly the ideas folder and backlog dir, credentials denied |
| `sandbox_mode = "danger-full-access"` | the profile | the same: the config does not replace the profile |
| project `.codex/config.toml` with that line | the profile | the same |
| none | bypass flag + the profile | `danger-full-access` |
| `sandbox_mode = "danger-full-access"` | bypass flag + the profile | `danger-full-access` |
| `sandbox_mode = "danger-full-access"` | no profile (the control) | `danger-full-access`: the config is read, and works when nothing overrides it |
| none | `-s read-only` + the profile | `read-only`: as the header of ops/brainstorm.mjs records |

The same in the record the task counted: the real TUI under a pty, on a scratch home with that config line and a model
provider at a closed local port, so no model could be reached. Each rollout's `turn_context` read:

| Version | Command line | `sandbox_policy` |
|---|---|---|
| 0.166.0 and 0.160.1 (the newest and oldest full-access rollouts) | the profile | `workspace-write`, `writable_roots` the two folders, the shape of the one sandboxed rollout |
| 0.166.0 and 0.160.1 | bypass flag + the profile | `danger-full-access`, the shape of the other 24 |
| 0.166.0, with an app server listening for that home | the profile | `workspace-write` (the session attaching to it was not separately proved) |

The profile holds when it is in force: `codex sandbox <words>` in scratch folders allowed a `.md` in the ideas folder
and the backlog dir and a plain read, and refused a `.mjs` in the ideas folder, a write in the working directory and a
read of a denied credential file.

Why the fix addresses it: the launcher now leaves its flag off a command line that names a profile, so the words reach
Codex alone, and a user-level `sandbox_mode` was shown not to replace them. Since the flag is added outside
brainstorm.mjs and a later Codex may rank these differently, the launch also asks Codex what it would run under, and
refuses anything else.

Limits. The record cannot name the launch line of each past session: `~/.config/orbit/yolo.json` holds one `since`
(2026-10-08T02:57Z for the dev copy), later than the first full-access rollouts of 2026-10-07 from 05:33Z, though the
launcher had the flag from 2026-10-06 (f610204e). Whatever was on those days, the probes show only that flag gives this
record on those versions. The policy check runs brainstorm.mjs's words directly, so it cannot see a flag the shell adds;
R1 is what guards the launcher. A `codex resume` of a thread opened before this fix was not probed: the check reads the
words, not the thread.

The bypass flag does not explain the sub-agents. The launch passes `--disable multi_agent`, `codex features list` under
it reports `multi_agent` and `multi_agent_v2` off, and sessions still spawned agents, on 0.166.0 too. A lead, not
verified: `aristotleProfile` records that this flag does not override V2 model metadata. Sub-agent rollouts record their
parent's policy, so under the profile they should carry it (not probed); that wall is separate, and is listed under
Found work in the pull request.

Agent decision (2026-11-05, yolo): read the policy from `codex debug prompt-input` and refuse when its text cannot be read. Why: it is one short process with no model turn, it renders the same config a session starts from, and its report of both policies matched the rollouts' record. Alternatives: `codex app-server` `thread/start` (rejected: a JSON-RPC session and a persisted thread for one check); scanning config files for `sandbox_mode` (rejected: the probes show that key is not what decides it, and it cannot see plugins, profiles or a later Codex's precedence).
Agent decision (2026-11-05, yolo): compare the roots and denied reads with the profile's own words, not only sandbox_mode. Why: Codex renders a profile as workspace-write, so a user config's workspace-write would pass a name-only check with the working directory writable and no credential denied. Alternatives: sandbox_mode alone (rejected: that false pass); a hard-coded list of the folders (rejected: BF-MW2WV7DAYZPC is about to add one, and the check would drift from what the launch passes).
Agent decision (2026-11-05, yolo): recognise only `default_permissions` among config words in `_yolo_own_flag`. Why: it is what the evidence names and the smallest change on a line the operator reviews. Alternatives: also `-c sandbox_mode` and `-c approval_policy` (rejected: no launch here passes them through the shell layer, so listed as found work); a seedling-only switch such as an environment variable (rejected: a study or an operator naming a profile by hand would still lose it).
Agent decision (2026-11-05, yolo): do not merge this pull request on green checks; leave it open and route the task to the operator for the personal review this task asks for. Why: this task, minted after the drain grant, says the operator reviews this pull request personally and docs/research/seedling-sandbox.md says none of these is merged on a green check alone, while the grant speaks of drain tasks in general; waiting costs a review and merging could not be taken back unseen. Alternatives: merge under the drain grant (rejected: a general grant does not lift a specific reservation on a security change); hold the pull request back unpushed (rejected: the operator would have nothing to review).
