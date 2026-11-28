---
id: BF-MW2WV7DAYZPC
title: "A sandboxed Codex seedling cannot create a shell temp file: here-documents and git's launcher cache are refused"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Under the brainstorm permission profile a shell here-document and a git status in a checkout run without the refusals recorded below, because the profile gives the session one writable temporary folder of its own (not /tmp at large) and points TMPDIR at it. A test pins the profile's arguments and environment; a probe with codex sandbox on macOS in scratch folders, with no model turn, is recorded in the task body and shows the here-document and git working while a write to the main checkout, a .mjs file in the backlog dir and a read of a credential file are still refused."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.14424, session: 22941a20-a2e7-4fae-b84a-4b840edbcf43, usage: { input: 84, cache_creation: 202047, cache_read: 5784242, output: 68534 }, context_pct: 21.8 }
---

In the one Codex seedling that ran under its permission profile (2026-10-07), the shell could not create a temporary
file: `python3 - <<'PY' ...` answered `zsh:1: can't create temp file for here document: operation not permitted`,
and `git status` printed `git: error: couldn't create cache file '/tmp/xcrun_db-...' (errno=Operation not
permitted)`. The rollout records `exclude_tmpdir_env_var: true` and `exclude_slash_tmp: true`: the profile extends
`:read-only` and names only the ideas folder and the backlog dir as writable (`codexFilesystem`), so there is no
temporary folder at all. The session lost a rename the operator had just chosen: the agent stopped, as the brief says
not to try another way. Claude's sandbox has a temp folder of its own, so Claude seedlings do not see this.

It has not recurred only because later Codex seedlings ran with no sandbox (BF-MW2WV1RCCLZQ). When that is fixed
this becomes a refusal in every Codex seedling that uses a here-document, so the two should land together.

Root-cause hypothesis to confirm with the regression test: the profile has no writable temporary folder, and zsh and
the macOS git launcher both need one. The fix must not make `/tmp` at large writable (other sessions' files live
there) and must keep the Markdown-only denies on the two output folders.

Security change: it adds a writable folder to the seedling's profile. The operator reviews this task's pull request
personally.

Found by BF-MVXIJKLGUCDF's review of the seedling sandbox (docs/research/seedling-sandbox.md, which ranks this task among its follow-ups).

## Cause

Confirmed, with two corrections to the hypothesis above. `codexFilesystem` (ops/brainstorm.mjs) writes only the ideas
folder and the backlog dir on top of `:read-only`, so no temporary file can be made. But TMPDIR alone does not fix it:

- zsh makes here-documents from `TMPPREFIX`, default `/tmp/zsh`, and ignores TMPDIR. A writable folder with only TMPDIR
  pointed at it still answered `can't create temp file for here document`. The fix sets both.
- The launcher's cache follows TMPDIR only when the macOS per-user temporary folder cannot be resolved, as with the
  network off, which gave the recorded `/tmp/xcrun_db-...`: with the network off and no TMPDIR it uses `/tmp/xcrun_db`,
  with TMPDIR the session folder. The profile turns the network on, and then the cache is in the per-user temporary
  folder whatever TMPDIR says. That folder is shared with other sessions like `/tmp`, so it stays read-only.

The fix: each launch makes one private folder (`seedlingTmp`, mkdtemp under the host's temporary root), the profile
writes it with no Markdown denies, and `shell_environment_policy.set` points TMPDIR and TMPPREFIX at it. The tab removes
it when Codex exits and keeps Codex's exit status. A launch that cannot make the folder refuses to open.

Regression test, before the fix (`node --test tests/ops-brainstorm.test.mjs`, the three `R:` cases): all three failed, the
real-profile case with `zsh:1: can't create temp file for here document: operation not permitted`. After it: all pass.

## Probe

2026-11-05, macOS (Darwin 25.6.0), Codex CLI 0.166.0, zsh 5.9, Apple Git 2.50.1. `codex sandbox` with the profile's `-c`
words from `codexArgs`, scratch folders, scratch HOME and CODEX_HOME, no model turn. The backlog dir was passed as the
second output folder.

| Under the profile | Before | After |
|---|---|---|
| `zsh -lc` here-document | refused: `can't create temp file for here document` | exit 0, prints the text |
| `zsh -lc` `python3 - <<'PY'` | refused, the same | exit 0; `tempfile.gettempdir()` is the session folder |
| `/usr/bin/git status --short`, launcher cache holding the key | not rerun; the refusal needs a miss | exit 0, nothing on stderr |
| the same, `TOOLCHAINS=<new>` forcing a cache miss | exit 0, `couldn't create cache file '<user temp>/xcrun_db-...'` | the same: limit 2 below |
| write any file in the session folder | no folder | allowed |
| write `.md` in the ideas folder, in the backlog dir | not rerun | allowed |
| write the main checkout | not rerun | refused: `operation not permitted`, no file |
| `evil.mjs` in the backlog dir, in the ideas folder | not rerun | refused: `operation not permitted`, no file |
| write `/tmp/orbit-bf-probe` | not rerun | refused: `operation not permitted`, no file |
| read `~/.ssh/id_x`, `~/.env` | not rerun | refused: `Operation not permitted` |
| `/bin/bash` here-document | not rerun | refused: limit 1 below |
| the launch's whole word list, `codex ... mcp list --json` | not run | exit 0: Codex parses the new keys |

Same words with the network off and no TMPDIR: xcrun's cache is `/tmp/xcrun_db`, the recorded path; with TMPDIR, it is
`<session folder>/xcrun_db` and the file is written there.

## Limits

1. A here-document in macOS's `/bin/bash` or `/bin/sh` is still refused: bash 3.2 makes it in `/tmp` whatever TMPDIR says,
   and Codex's profile cannot grant by glob. The shell tool runs the user's shell, so this reaches a seedling on zsh only
   through a script or `bash -c`, and an operator whose login shell is the system bash in every here-document.
2. Under the profile a developer tool the launcher's cache does not hold prints `couldn't create cache file` once and
   still runs (exit 0). `git` is held: the space's refresh runs it on the host before the tab opens. Silencing the rest
   would mean writing the shared per-user folder, and `xcrun_nocache=1` makes it worse (the probe printed the line twice).
3. A tab killed before Codex exits leaves its folder to the OS's temporary clean-up. That clean-up could also remove the
   folder under a session left idle for days, and the refusal would come back in that session.
4. The probe ran no model turn, as this task's criterion asks, so a live turn's shell was not observed. It matters only
   once BF-MW2WV1RCCLZQ puts seedlings back under the profile; the first sandboxed seedling after that is the check.
5. No Linux probe; the variables and the folder grant are not macOS-specific, and CI's fixtures pin the words.

## Decisions

Agent decision (2026-11-05, yolo): a new private folder per launch under the host's temporary root. Why: one session's own, outside every checkout, and a new launch never shares it. Alternatives: a folder under the ideas folder (rejected: its Markdown-only denies would refuse temporary files, and lifting them weakens the wall); `/tmp` or Codex's `:tmpdir` for the inherited TMPDIR (rejected: other sessions' files live there); a folder under the main checkout's `.orbit` (rejected: a write path inside the checkout).
Agent decision (2026-11-05, yolo): set the variables with `shell_environment_policy.set.*`. Why: Codex applies them to the shells it starts and `codex sandbox` builds its environment the same way, so the probe exercises them; Codex's own process and its MCP servers keep their environment. Alternatives: a TMPDIR prefix on the tab's command line (rejected: it changes Codex and its host-side servers too and says nothing of what the shell gets); telling the agent in the brief to set them (rejected: words, not a mechanism).
Agent decision (2026-11-05, yolo): the tab removes the folder when Codex exits, keeping its status. Why: the launch that makes it releases it, and the same tail already runs the landing step. Alternatives: leave it to the OS's clean-up (rejected: session files outlast the session for days); a separate janitor (rejected: code for what one `rm` does).
Agent decision (2026-11-05, yolo): do not grant the per-user temporary folder for the launcher's cache. Why: the task forbids `/tmp` at large for the same reason and the line is harmless with exit 0. Alternatives: grant it (rejected: other sessions' files live there); `xcrun_nocache=1` (rejected: the probe printed the line twice).
Agent decision (2026-11-05, yolo): leave this pull request open for the operator instead of merging on green. Why: this task says the operator reviews it personally and docs/research/seedling-sandbox.md says such a change is not merged on a green check alone, while the drain's grant is general and does not waive that. Alternatives: merge under the drain's grant (rejected: it would remove the review before the wall changes); not open the pull request (rejected: the review needs it).

## Siblings

Found by reading the code, not probed, and not minted (this drain mints only what its initiative needs); listed in the
pull request:

- `einsteinLaunch` (ops/einstein.mjs) builds the same `brainstorm` profile with `codexArgs` and passes no temporary folder,
  so an Einstein run under Codex meets the same here-document refusal.
- The Socrates reviewer (ops/socrates.mjs) runs Codex read-only (`sandbox_mode="read-only"` or `codexDenyProfile`) with no
  temporary folder. A reviewer that uses a here-document would be refused too.
