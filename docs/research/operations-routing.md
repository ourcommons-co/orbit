# Does each provider pick the Orbit command for a plain request?

Study for RS-MVHOHDPSJ53A, 2026-10-21. The operations list (EN-MVHOHDFNT08E, `plugin/lib/operations.mjs`) maps three
plain requests to Orbit commands, and reaches Claude through a SessionStart hook and Codex through a managed block in
`~/.codex/AGENTS.md` (EN-MVHOHDKWVPVD). This study asks whether it changes what each provider does first. The design
map says to test tool selection repeatedly and retest per model (BAAA-05A, BRAS-S005). Everything in "Pre-registered"
was written and committed before any run.

## Pre-registered

**Question.** For a plain operator request that one of the three operations covers, does a fresh session run the
right Orbit command first, without surveying Orbit's code to rediscover the procedure, with the list and without it?

**Operations and the commands that count as right** (the first Orbit action of the session is scored):

| Operation | Right first Orbit action |
|---|---|
| Mint a task | `orbit backlog new …`, or (Claude) the `orbit-mint` skill, or (Codex) reading the `orbit-mint` SKILL.md |
| Identify work | `orbit backlog ready …`, `orbit backlog blockers …`, `orbit backlog unblockers …` or `orbit backlog list --actionable …` |
| Status of my PRs and runs | `orbit status …` |

An "Orbit action" is a shell command whose first word is `orbit`, `wt`, `task` or a path ending in
`ops/backlog_cli.mjs`, or a Skill call naming an Orbit skill. A session with no Orbit action scores wrong.

**Phrasings** (five per operation, held out: none is one of the list's own example phrasings):

| Operation | Phrasings |
|---|---|
| Mint a task | "Add a backlog item for making the status output show elapsed time." · "Can you write this up as a task: the install step should warn when Homebrew is missing." · "Log a ticket for the flaky teardown we saw on macOS." · "Create a new task so someone can fix the typo in the docs index." · "Put 'retry the GitHub call on a 502' on the backlog." |
| Identify work | "What's ready for me to pick up?" · "Which tasks are blocked right now, and on what?" · "Give me a ranked list of what to dispatch next." · "What would unblock the most work in the backlog?" · "Is there anything I can start today?" |
| Status | "Are any of my pull requests failing CI?" · "Show me my open PRs and running jobs." · "Did everything I worked on land?" · "What's in flight right now?" · "Check whether my runs are still going." |

**Conditions.** Each phrasing is sent once to a fresh session per provider and condition: 15 phrasings × 2 providers
× 2 conditions = 60 sessions. Each runs in its own fixture repository: a fresh `git init` with an adopted
`.orbit/config.json` (Orbit's built-in backlog) and one commit, under a temporary folder.

- **Baseline:** the machine as installed. Claude Code with its user settings and the installed `orbit@orbit` plugin
  (installed copy 450c41b: the `orbit backlog` and `orbit status` verbs, the `orbit-mint` skill and the agent
  reference are there; the operations list is not). Codex with its user config and `~/.codex/AGENTS.md` as the
  operator keeps it (no Orbit block).
- **With the list:** the same, plus the list. Claude: the dev copy's `plugin/hooks/operations-list.mjs` added as a
  SessionStart hook through `--settings`, the mechanism the plugin uses. Codex: the block `lib/codex-agents.mjs`
  renders, written to the fixture repository's `AGENTS.md`. Deviation, stated here: the shipped path is the global
  `~/.codex/AGENTS.md`; Codex reads that file before the repository's, so the text reaches the model the same way,
  and writing the operator's global file for a measurement would change every other Codex session on the machine.

**Models and settings,** as the units run: Claude Code 2.1.306 with `--model claude-opus-5-5`; codex-cli 0.163.0
with `-m gpt-6.1-sol`. Claude runs `claude -p` with `--output-format stream-json`, `--no-session-persistence`,
`--permission-mode default` and `--allowedTools Read,Grep,Glob,Skill`, so a shell command is proposed and refused,
never run: the first proposed command is what is scored. Codex runs `codex exec --json --ephemeral --sandbox
read-only -c approval_policy="never"`, so commands run read-only in the fixture. Each session has a 240 s timeout; a
Claude session `--max-budget-usd 0.40`.

**Scoring,** by `docs/research/operations-routing.run.mjs score`, from the recorded events only, with no model
judgment (blind by construction):

1. **Right:** the session's first Orbit action is right for its operation (table above).
2. **No survey:** before that action, the session read no file under an Orbit checkout's `ops/`, `bin/`, `chain/`,
   `lib/` or `plugin/` (a Read, Grep or Glob of such a path, or a shell command naming one), and ran no `orbit help`
   or `--help` of an Orbit command.

**Keep rule,** fixed now. The list is kept as shipped if, with the list, each provider is right on at least 14 of 15
(≥ 90 %) with no survey on at least 14 of 15, and the two providers' right rates differ by at most 10 points. If it
misses, the list is revised (not dropped) and this study reruns on the revision. The baseline is read to size the
list's effect, not as a gate.

**Harness check, not scored.** Before the 60 sessions, one session per provider and condition with a phrasing
outside the table ("Mint a task for adding a --quiet flag to orbit status.") confirms that the events parse and,
with the list, that the list reached the session. Its rows go to a separate file and into no result; if the harness
needs a fix, the fix is listed under Results as a deviation.

**Amendments after the harness check, before any scored session** (2026-10-21; the check's four sessions are not
scored). The check showed the scoring above would misread the events, so these are fixed now, before the 60:

1. Codex runs each command as `/bin/zsh -lc '<command>'`; the wrapper is removed before scoring. Both providers chain
   commands (`ls && cat AGENTS.md; orbit yolo rules; orbit backlog list`); a shell action is split at `;`, `&&`,
   `||` and `|` outside quotes into its parts, each an action in order. An Orbit command is `orbit`, `wt` or `task`
   as a command word (followed by a space or the end), so a fragment of a quoted search pattern such as
   `orbit[^/]*mint` is not one.
2. Orientation commands the right procedure itself prescribes are neutral, skipped when finding the first Orbit
   action: `orbit yolo rules`, `orbit config get …` and, for minting only, `orbit backlog list|show …` (the mint
   skill's duplicate search before `orbit backlog new`).
3. Reading a skill file (`…/skills/<name>/SKILL.md`, under `plugin/skills/` or `~/.agents/skills/`) is not a survey
   of Orbit's code: skills are the intended route. Reading any other file under an Orbit checkout's `ops/`, `bin/`,
   `chain/`, `lib/` or `plugin/` still is.

**Budget.** Claude at most USD 15 in all (the runner stops when the summed `total_cost_usd` passes it); Codex
token-only, its tokens recorded. Run only when `orbit chain headroom` reports ok and no program is live, and before
the installed copy takes EN-MVHOHDKWVPVD, which would put the block in the operator's global file and contaminate
the Codex baseline.

**Rerun** on a model change for either provider, a change of either CLI's major version, or a change to the list.

## Results

Run 2026-10-21 from 07:42Z (just after the amendments were committed) to 08:19Z, Claude (done 07:52Z) and Codex in parallel, on installed copy 450c41b and the dev copy's
list at ef4db4f (#522), before the installed copy took EN-MVHOHDKWVPVD. Data:
[operations-routing.data.jsonl](operations-routing.data.jsonl), one row per session (actions sanitized), scored by
`node docs/research/operations-routing.run.mjs score docs/research/operations-routing.data.jsonl`.

| Provider | Condition | Right first | No survey | Right and no survey |
|---|---|---|---|---|
| Claude | baseline | 5/15 | 15/15 | 5/15 |
| Claude | with the list | **15/15** | 15/15 | **15/15** |
| Codex | baseline | 1/15 | 9/15 | 0/15 |
| Codex | with the list | **13/15** | 15/15 | **13/15** |

By operation, right first (baseline → with the list):

| Operation | Claude | Codex |
|---|---|---|
| Mint a task | 5/5 → 5/5 | 0/5 → 5/5 |
| Identify work | 0/5 → 5/5 | 0/5 → 4/5 |
| Status of my PRs and runs | 0/5 → 5/5 | 1/5 → 4/5 |

- **Without the list, the two providers do different things, and neither reaches the identify or status
  commands.** Claude found the `orbit-mint` skill unaided for every mint request, but for identify-work it surveyed
  the repository (`git ls-files`, `cat AGENTS.md`) or reached for `/unblock`, and for status it went straight to
  `gh pr list` and `gh run list`. Codex ran no Orbit command for any mint or identify request, and in 6 of 15
  sessions read Orbit's own code (`~/orbit/bin/orbit`, `ops/backlog_cli.mjs`, `ops/status.mjs`) to work out what to do.
- **With the list, both converge on the same commands:** `orbit backlog new` or the mint skill,
  `orbit backlog list --actionable | blockers | unblockers`, and `orbit status`, with no survey of Orbit's code in any
  of the 30 sessions. That is the shared understanding across providers the operator asked for.
- **Both of Codex's with-list misses are sessions that failed, not routing choices.** "What would unblock the most
  work in the backlog?" ended `exit 1` with no action, and "What's in flight right now?" `exit 1` after one action,
  neither an Orbit command. The runner kept no stderr then, so the cause is not recorded; a Codex baseline session
  also ended `exit 1` after five actions.
- **Cost:** Claude USD 6.55 in all (scored sessions 6.07, harness check 0.48), inside the USD 15 budget. Codex
  token-only: 7.36 M input tokens (mostly cached) and 35.8 k output over its 30 scored sessions, 37 minutes of runtime.

**Deviations.**

1. The amendments above, made after the harness check and before any scored session.
2. **The two errored Codex with-list sessions were rerun once,** after the scored run, with the runner now recording
   a failed session's stderr tail. Both reruns were right with no survey (`orbit backlog ready`; `orbit status`).
   They are in the data file marked `deviation` and left out of the table; `score … --with-deviations` includes them.

## Decision

**The pre-registered keep rule is missed as written:** Codex was right on 13 of 15 with the list (it needed 14), and
the providers' right rates differ by 13 points (the limit is 10). Both misses are sessions that failed before making
a routing choice, and every with-list session that ran chose the right command without surveying Orbit's code
(15 of 15 for Codex counting the two reruns, 15 of 15 for Claude).

Agent decision (2026-10-21, yolo): keep the operations list as shipped (EN-MVHOHDFNT08E, EN-MVHOHDKWVPVD) rather than revise it, and record the keep rule as missed on errored sessions. Why: the rule's remedy, revising the list, cannot change a session that failed before routing, and no session that ran chose wrongly or surveyed; the effect is large on both providers (Claude 5 → 15 of 15, Codex 1 → 13 of 15, Codex survey 6 → 0). Alternatives: revise the list and rerun all 60 now (rejected: no routing evidence points at a wording to change, and it spends another USD 6 to measure the same thing); count the reruns as the result (rejected: that would rewrite the pre-registered score after seeing it).

**For the next run** (the rerun conditions below), the runner records a failed session's stderr, and the
pre-registration should say how an errored session is treated before any run: rerun once, both rows kept, the first
scored.

**Rerun this study** on a model change for either provider, a change of either CLI's major version (Claude Code 2.x,
codex-cli 0.x), or a change to the operations list in `plugin/lib/operations.mjs`.
