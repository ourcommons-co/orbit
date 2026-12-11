# Agent reference

[Documentation index](README.md)

The front door for an agent that needs to know how Orbit works or how to change it. It is an index: each section
says how the parts connect in a few lines and links the guide that holds the detail. Nothing loads it into a
session; open it when a question needs it. Every command, path and anchor it names is checked by
[tests/operator-docs.test.mjs](../tests/operator-docs.test.mjs), so a rename that breaks it fails the suite.

## How Orbit works

A repository adopts Orbit with one `.orbit/config.json` ([CONFIG.md](CONFIG.md)) and, for behaviour config cannot
express, an adapter ([ADAPTER.md](ADAPTER.md)). Work then flows through one loop:

1. **Dispatch.** The operator picks a task in BACKLOG (`task`, or Ops → WORK → BACKLOG) and chooses Claude or Codex
   ([BACKLOG](OPS-MENU.md#backlog-the-backlog-in-six-lenses)). Dispatch is the operator's; an agent that manages
   others hands back a ranked list instead.
2. **Worktree.** `wt` cuts the task's branch from `origin/<base>` into its own worktree
   ([WORKTREES](OPS-MENU.md#worktrees-map-and-clean-up)); `ops/agent_holds.mjs` records which live agent holds it,
   so another session must never `cd` into it.
3. **Brief.** `ops/task_brief.mjs` writes the starting brief: the task's summary and criteria, its kind template
   ([TEMPLATES.md](TEMPLATES.md)) and the found-work and landing rules. The plugin's hooks
   (`plugin/hooks/hooks.json`) guard the session (the installed copy, the worktree, the repository's rules) and,
   in yolo, `plugin/hooks/yolo-session.mjs` adds the rules `orbit yolo rules` prints.
4. **Pull request.** The agent commits with explicit paths, marks each criterion (`ops/backlog_cli.mjs ac`) and
   proposes closure (`ops/backlog_cli.mjs done`, which sets `status: DONE` and leaves the file where it is) in the
   same pull request. `status` is the lifecycle and `backlog/archive/` is frozen history from older closes, so a
   `backlog/<id>.md` link holds for life and nothing is repointed.
5. **ci-ok.** The required `ci-ok` check in `.github/workflows/test.yml` aggregates the shards; its run is the
   suite-green evidence, named in the pull request body. CI also records each closed task's criteria
   ([Acceptance evidence](BATCH.md#acceptance-evidence)).
6. **Close.** The merge lands the closure on `<base>`. REFRESH closes rows whose criteria are all done, and NOT
   LANDED (`wt stranded`) lists tasks that never reached `<base>` ([Daily work](OPS-MENU.md#daily-work)).

Around that loop:

| Flow | What it is | How it relates | Guide |
|---|---|---|---|
| PM (front door) | `orbit pm` / `wt pm` / Ops → PM: temporal interactive Project Manager across Claude, Codex and Antigravity with zero-LLM `status`/`health`/`orbit-info`, cross-family `critique`, and async detached `mint` | Single front door unifying ideation, status, drain design, Orbit Q&A, async minting, and maintenance | [PM.md](PM.md) |
| BRAINSTORM | SEEDLING (`wt seedling`): a read-only sandbox where an idea is talked through into a note in `paths.ideas` | Operator intake: ready ideas become built-in backlog tasks or drafts for the project | [SEEDLING](OPS-MENU.md#seedling-brainstorm-a-read-only-sandbox-for-idea-sessions) |
| Socrates | One read-only critique turn (`ops/socrates.mjs`) on an idea note or document | Asked for from a brainstorm, and once inside each Einstein run | [SOCRATES.md](SOCRATES.md) |
| MINT | `wt mint`: an interview that writes a task file through the backlog CLI | Feeds BACKLOG; an execution session mints found work with the backlog CLI's `new` instead | [Daily work](OPS-MENU.md#daily-work), [TEMPLATES.md](TEMPLATES.md) |
| EINSTEIN | `orbit einstein run`: an unattended investigation that proposes problems, never fixes | The operator qualifies its proposals into the backlog | [EINSTEIN.md](EINSTEIN.md) |
| ARISTOTLE | `orbit aristotle`: a read-only teaching session that quizzes, then teaches the operator the repository from its record | Looks backward where Einstein looks forward; launched by hand or from a brake's inline control | [ARISTOTLE.md](ARISTOTLE.md) |
| BATCH | `orbit chain start`: a supervised chain of headless agents over a plan, one unit per task | Runs the dispatch loop without the operator per task, under a standing grant | [BATCH.md](BATCH.md), [the unit loop](BATCH.md#4-the-unit-loop) |
| PROGRAM | Retired (`orbit chain program` removed) | Replaced by `orbit drain`; legacy `chain.programGrant` config keys stay accepted as no-ops | [PROGRAM.md](PROGRAM.md) |
| DRAIN | `orbit drain <EN-id>`: a loop with no model call that dispatches an initiative's ready tasks headless, up to `--workers` at once, reading the backlog fresh at every pick | Use for new initiatives, opt-in under the project's drain grant | [DRAIN.md](DRAIN.md) |
| Lander | `orbit land`: a loop with no model call that tests batches of the pull requests labelled `ready-to-land` and fast-forwards the base; `--shadow` records what it would land | Off unless `landing.authority: lander`: agents merge their own pull requests until then, and under it `gh pr merge` is refused. `orbit land unhold [--with <pr>]` releases a held batch and is the operator's: an agent whose pull request fixes the hold's cause says so there and stops, and under `lander` the rule-bypass guard refuses the command in a Claude session | [LAND.md](LAND.md) |
| Router | `router.mode` in the config, `orbit router request`, `orbit plan route`, `orbit router gate show` and `orbit router grant show`: which configuration runs a piece of work | Fixed by default; `automatic` applies a decision at a launch only with a granted qualification and current G1–G4 records or, for G2–G4, operator exceptions, and recording any of them is the operator's, so an agent hands over the evidence and the command | [ROUTER.md](ROUTER.md#using-the-router) |

**Guard refusals are logged.** Each refusal by the rule-bypass guard (Claude's plugin hook, and the same judge in the
Codex and Antigravity hooks), in yolo or not, appends a row to `<state>/guard/<repository>.jsonl`
(`plugin/lib/guard-log.mjs`): time, session, harness, tool, the reason, a stable rule id (`rg-` and 12 hex, the same for
every refusal by one rule whatever it named), `rules_version` (the hash of `plugin/lib/rule-guard.mjs`) and
`orbit: { version, sha }`. A yolo session's refusals also go to its yolo log, as before.

## Operations

For new initiative work use `orbit drain` ([DRAIN.md](DRAIN.md)); programs are retired
([decision](research/drain-vs-program.md#decision)). For these requests run the command; do not survey Orbit's code to rediscover the procedure. The backlog CLI is
`orbit config get backlog.cli`; on Orbit's own backlog it is `ops/backlog_cli.mjs` (`orbit help backlog`).

<!-- operations: rendered from plugin/lib/operations.mjs; tests/operations-list.test.mjs checks it -->
| Request | Command |
|---|---|
| Mint a task | `orbit mint`, `orbit backlog new`, skill `orbit-mint`. Mint when authorized, target code read, evidence cited, done settled, no open operator decision. Otherwise WORK → SEEDLING (headless: route). Execution found work: backlog new in assigned PR. |
| Identify work | `orbit backlog ready`, `orbit backlog blockers`, `orbit backlog unblockers`. Hand back a ranked list: dispatch stays the operator's. |
| Status of my PRs and runs | `orbit status` |
| Drain an initiative | `orbit drain`. It launches agents under the drain grant: run it only when the operator asks. |
| Audit the pull request pipeline | `orbit pr audit` |
<!-- /operations -->

The table is rendered from one source, `plugin/lib/operations.mjs`. The plugin's SessionStart hook
`plugin/hooks/operations-list.mjs` gives the same list, with example requests and calls, to every Claude session in
a repository with `.orbit/config.json`; the operator's own MINT interview stays `wt mint`. The same hook closes with
the delegation guidance (`plugin/lib/delegation-guidance.mjs`), which Codex reads in its `~/.codex/AGENTS.md` block and
Mirror in its dispatch brief ([PROVIDERS.md](PROVIDERS.md), "Side by side"); list and guidance share one byte budget.

## Building Orbit

Quick reference for changing Orbit itself. [AGENTS.md](../AGENTS.md) holds the rules; this section only points.

- **Tests as you work.** `orbit test affected` lists the tests your change touches; run them with
  `node --test <files>` from the repository root. The map is `tests/fixtures/review-coverage.json`; a new runtime
  file needs a row there ([validation](BATCH.md#local-presubmit-and-post-submit-validation)).
- **CI evidence.** Unit agents do not run `npm test` locally. Name the final head's `ci-ok` run id, head SHA and
  result in the pull request body; a heavy local run goes through `orbit load run --priority side -- npm test`.
- **Kind templates.** `templates/kinds/` defines each kind's required criterion tags and its tests; `ops/backlog_cli.mjs lint`
  enforces them. Suggestions go to memory, not the template ([Adding or changing a kind](TEMPLATES.md#adding-or-changing-a-kind)).
- **Adding a doc.** Give it a `[Documentation index](README.md)` link back and add it to
  [docs/README.md](README.md) with a reading purpose; the operator-docs test checks both, and every local link
  and anchor.
- **Adding a config key.** Add it to the validator's known keys in `plugin/lib/config.mjs` and to the
  [Keys](CONFIG.md#keys) table; `tests/config.test.mjs` checks that the table describes what the validator knows.
- **Reaching a machine.** `orbit update` moves the installed copy to the newest eligible version tag, and never past
  it: CI tags a commit green, and a tag is eligible as soon as it exists, unless it is revoked or reverted. With none
  eligible the copy stays put and the step says why. `orbit version target` names the version, `update.follow: main`
  opts out, and `orbit update --to <version>` rolls back to an older eligible one ([Orbit's versions](OPS-MENU.md)).
- **Generality.** Orbit names no project, person, home folder or secret: `tests/scan.test.mjs` fails on denylisted
  names (kept as hashes), `/Users/<name>` paths and secret shapes. Project facts go in the project's config or adapter.
- **Shell files.** `shellcheck -S warning <file>` for sh and bash, `zsh -n <file>` for zsh.
- **Where things live.** The Ops files: [What lives where](OPS-MENU.md#what-lives-where). The chain engine:
  `chain/` and its briefs in `chain/briefs/`. The Claude plugin: `plugin/` (hooks, commands, `plugin/lib/`).
  The `orbit` command: `bin/orbit`, with its help in `lib/operator-help.mjs`. The backlog: `backlog/`.

## Where to look next

- **Provider facts** (Claude Code and Codex side by side, and the two worker-seat harnesses, Mirror and
  Antigravity): [PROVIDERS.md](PROVIDERS.md), the flags each launch site passes, sandboxes, what each lacks against
  Claude Code, which guards cover it, and the version each fact was checked against.
- **UI work** (a task tagged `ui`, a `#ui` seedling topic): `orbit ui-design preflight --provider claude|codex`, the
  Refero skill and read-only research, the handoff record (`orbit ui-design handoff init|select|check --task <id>`) and
  the UI evidence record ([UI-DESIGN.md](UI-DESIGN.md)). Not UI-scoped: nothing of this.
- **Why something is the way it is:** `git log` on the file and the closed task files under `backlog/` (older ones
  under `backlog/archive/`, frozen history).
- **Every guide:** [the documentation index](README.md).
