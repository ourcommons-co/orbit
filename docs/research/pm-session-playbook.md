# The PM session playbook: what one multi-wave session taught, and where each lesson lives

[Documentation index](../README.md) · [PM.md](../PM.md)

Design and evidence note for EN-MX7M5ZWENEMI, 2026-12-04. It reads one interactive `orbit pm` session, held over
2026-12-02 while the operator ran waves 5 and 6 of a compounding drain on Orbit's own backlog, and places each
practice that session relied on in the layer of Orbit that can keep it. It is an observational case study of one
session, not a trial: nothing here was run twice, against a control, or on another project. Where it says a practice
helped, it means the receipts below show the practice was used and the work landed, not that the practice caused it.

## The four layers

[skills-and-roles.md](skills-and-roles.md) (RS-MX5W0IM196U1) sorts the ways procedure reaches a session into four
routes and argues each guarantee belongs where it can be kept. Read for a PM session, the layers are:

| Layer | What it guarantees | PM examples |
|---|---|---|
| 1. Enforced code and T0 state | Holds whatever the model does: a hook refuses, a zero-LLM command reports | `plugin/lib/pm-guard.mjs`, `plugin/lib/rule-guard.mjs`, `orbit pm status` (`lib/pm-snapshot.mjs`) |
| 2. Pushed opening brief | Every PM session reads it, on every harness, at launch | `ops/pm_brief.mjs` |
| 3. Procedural skill | Loaded when the model chooses, or read from its file path | `plugin/skills/orbit-pm/SKILL.md`, which leaves task authoring to `plugin/skills/orbit-mint/SKILL.md` |
| 4. Docs and research | Read on demand by the operator or the model | [PM.md](../PM.md), this note |

The rule this note follows: a practice whose failure would let a session do harm or report something false goes in
layer 1. A short rule every session needs goes in layer 2. A multi-step procedure goes in layer 3, named from layer 2.
The reasoning and evidence go in layer 4.

Layer 2 names the skill by its file path as well as by name. This is a fallback, not verification. A harness that has
not loaded `orbit-pm` can still read the file, but RS-MX5W0IM196U1 records that a commanded read is never confirmed:
nothing checks that the file was opened. The Claude plugin ships `orbit-pm`, and `install.sh` links each shipped skill into `~/.agents/skills` for the other harnesses. Whether
the brief's rules or the skill's procedure change what a PM session does is for the passive telemetry EN-MX66ER4C38QS
added: `skill_loads` and `brief_digest` in each run's evidence ([ROUTER.md](../ROUTER.md), [DRAIN.md](../DRAIN.md)).
This note makes no claim about it.

## What the session did, with its receipts

Every receipt below is a merged pull request on Orbit's `main` (its merge commit is in `git log --merges`), a backlog
task file under `backlog/`, or a drain's `REPORT.md` under the project state folder (`.orbit/drain/<id>/`). Drain
reports are local state on the machine that ran the drain, not part of the repository. The counts quoted from them can
be checked there, not from a clone.

### 1. Localize first, then mint a plan

When the session had already read the code, it wrote the task itself and piped the JSON plan to
`orbit pm mint --plan -`. That skips the drafting worker `--brief` would start.

| Mint PR | Task | Landed by |
|---|---|---|
| #164 | BF-MX5MS4ZKCZTA (authoritative task status from `main` in `orbit router request`) | #166 |
| #167 | BF-MX5UB2ZXDR6G (Ops HOME false warnings, LIMITS layout, router budget leak, telemetry 0%) | #170 |
| #176 | EN-MX5ZM35591LN (wave 6 umbrella) | drained as wave 6 |

Denominator: three plan mints, each opened one backlog PR, and both single-task plans landed within the same day.
This is evidence that the path works, not that it is faster or cheaper: no `--brief` mint of the same tasks was run
for comparison. `ops/pm_mint.mjs` bounds a `--brief` worker at 10 minutes and $2. Those numbers are caps, not
measured spend, and this note has no measured cost for either path.

The PM guard blocks writes outside `<ideas>/*.md`, so a plan file in `/tmp` is refused. Stdin is the path that works:
`node -e` writes the JSON and a pipe carries it, with no heredoc and no file.

### 2. Audit the last drain's report before the next wave

Between waves the session read the last drain's `REPORT.md`: its `Unrouted launches`, `Failed` and `Blocked`
sections and, for a failed attempt, the run's own status lines. It was looking for one cause behind many failures, a
multiplier, rather than fixing tasks one by one.

| Report finding | Count | Fix |
|---|---|---|
| Wave 5 (EN-MX5EM9PGIUC7) `Unrouted launches`: `antigravity-build-unqualified` | 12 of 12 | BF-MX5U4B3IMOU9, #178 (merged 2026-12-02 11:46Z) |
| Wave 6 (EN-MX5ZM35591LN) `Unrouted launches`: `antigravity-build-unqualified` | 10 of 10, 7 after #178 merged | the same fix, not yet on the machine (below) |
| A requalify probe refused by the guard (BF-MX56I5VH9U25) | one task | #145 |
| Retries refused on proposed-closure branches (BF-MX5MS4ZKCZTA) | one task | #166 |
| T-MVZTP6F5SCN1 attempt 1 routed after the rule-bypass guard refused a read-only `core.hooksPath` query | one attempt | attempt 2 landed as #183; the guard fix is in this task |

The wave 6 row is the clearest multiplier and also shows a separate gap. #178 merged at 11:46Z. The first version tag
containing it, `2026.12.02-7`, was created at 21:51Z. Seven of wave 6's ten unrouted launches came between those two
times. Orbit updates a machine to the newest eligible version tag, not to `main`, so a merged fix does nothing until it
is tagged and `orbit update` runs. A PM session could not see that lag. `orbit pm status` now reports it as
`orbitUpdate` (below).

### 3. Sort every warning into one of three buckets

When the operator showed HOME warnings, the session traced each to the code that printed it before answering, then
sorted it:

1. **A real operator decision.** A product question goes to `UNBLOCK` with its options.
2. **Stale local state an operator command clears.** One example is a router usage record that `orbit router usage settle` closes.
3. **An Orbit bug.** BF-MX5UB2ZXDR6G collected the layout and false-warning defects of one screen into one task, #170,
   rather than one task per symptom.

### 4. Hand the operator commands that work the first time

The commands the session gave the operator were pre-flighted first: the drain's `--check` form, the pull request's
merge state, and the installed Orbit's version. Each was written as one line the operator could paste. A heredoc or a
`\` continuation can break when pasted into a terminal or a chat, and costs a round trip. This is observed ergonomics,
with no count of bounced commands behind it.

## Where each lesson now lives

| Lesson | Layer | Where |
|---|---|---|
| PM sessions write Markdown in the ideas folder, plus Antigravity's own plan artifacts | 1 | `pm-guard.mjs`: top-level `.md` files in `~/.gemini/antigravity-cli/brain/<conversationId>/`, for a UUID `conversationId` the Antigravity hook passes, and no other conversation's folder, subfolder or symlink out |
| A read-only `git config core.hooksPath` query is not a hooks bypass | 1 | `rule-guard.mjs` allows a single-key read (read and scope flags only, one key) and refuses every write, file flag, extra value and `git -c core.hooksPath=` |
| A merged fix is not on the machine until `orbit update` | 1 | `orbit pm status`: `orbitUpdate` from the cached advisory, and a `medium` Needs you item when the copy is behind |
| Localize first, then `--plan -` | 2, 3 | brief workflow 5; skill workflow 5, which leaves task rules to `orbit-mint` |
| Audit `REPORT.md` for multipliers before the next wave | 2, 3 | brief workflow 2; skill workflow 2 |
| Three-bucket warning triage | 2, 3 | brief workflow 4; skill workflow 4 |
| Zero-bounce operator commands (one line, at most 120 characters, no heredoc, no `\`) | 2, 3 | brief workflow 7; skill operating principle 5 |
| Watch GitHub issues alongside the backlog | 1, 2, 3, 4 | `pm-snapshot.mjs`: bounded open `issues`, Project Pulse count and low `github-issues` intake signal; brief workflow 4: intake and untrusted issue bodies/comments; skill workflow 4: verify against `main` and backlog, mint with `Closes #<n>`, seek operator confirmation before closure; [PM.md](../PM.md): visibility and intake contract |
| The reasoning and receipts | 4 | this note |

`orbitUpdate` reads only the cache that the session-start hooks and the Ops menu refresh
(`plugin/lib/installed-behind.mjs`, `cachedOnly`). It starts no subprocess and makes no network call. Its target is
the eligible version `ops/version.mjs` chose when the cache was written. A cold, stale or corrupt cache reports
nothing, never a guess.

## What this note does not show

- That any rule changes behaviour. One session, no control: the brief and skill text is a hypothesis for
  EN-MX66ER4C38QS's telemetry to test.
- Cost. No receipt here records spend, and the mint caps are limits.
- That the session's practices generalise past Orbit's own backlog. Every receipt is from one repository and one
  operator's drains.
