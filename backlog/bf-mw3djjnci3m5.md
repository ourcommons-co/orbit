---
id: BF-MW3DJJNCI3M5
title: "Fix the review findings on #1129, which merged with them open: the GitHub read door a seedling uses"
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 5
depends_on:
  - BF-MW3DJI45M3EV
  - BF-MW3DJISP8OAW
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The door refuses any host gh is not logged in to, normalises github.com's SSH aliases, and always passes `github.com/owner/repo` for a github.com origin. Three tests in tests/brainstorm-github-read.test.mjs prove it: 'door reads only a host gh is logged in to: a gitlab.com origin runs no gh', '...: an SSH alias reads github.com/owner/repo' and '...: a login to another host only gets no github.com lookup'."
    check:
      command: "[ \"$(grep -c 'door reads only a host gh is logged in to' tests/brainstorm-github-read.test.mjs)\" -ge 3 ] && node --test tests/brainstorm-github-read.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "docs/OPS-MENU.md's limit paragraph says what BF-MW3DJI45M3EV proved (the keychain route is closed) instead of calling it unproven, and an Einstein run either keeps the door's login or does not get the door, as docs/OPS-MENU.md states. `CLICOLOR_FORCE` and `GH_FORCE_TTY` do not break the door's JSON, and repeated lookups use a short cache and a minimum interval. Tests named 'door survives forced colour: ...' and 'door paces repeated lookups: ...' (tests/brainstorm-github-read.test.mjs) and 'einstein run keeps the door login or has no door' (tests/einstein.test.mjs) prove it."
    check:
      command: "grep -q 'door survives forced colour' tests/brainstorm-github-read.test.mjs && grep -q 'door paces repeated lookups' tests/brainstorm-github-read.test.mjs && grep -q 'einstein run keeps the door login or has no door' tests/einstein.test.mjs && node --test tests/brainstorm-github-read.test.mjs tests/einstein.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/github_read_mcp.mjs }
    - { kind: path, ref: ops/einstein.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: path, ref: ops/github_read_mcp.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/brainstorm-github-read.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: ops/einstein.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC2] }
  effects:
    writes: [ops/github_read_mcp.mjs, ops/einstein.mjs, tests/brainstorm-github-read.test.mjs, tests/einstein.test.mjs, docs/OPS-MENU.md, docs/REVIEW.md, changelog.d/bf-mw3djjnci3m5.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.885085, session: 58c27fb4-c7d5-428a-a449-3024499e94e9, usage: { input: 136, cache_creation: 154891, cache_read: 8288367, output: 49387 }, context_pct: 16.9 }
route: { class: ops, detail: "access: the operator reviews this change to a door that carries a GitHub login personally; pull request #271 is green (ci-ok run 47514441098, head f516d4e)" }
---

Work in a new branch from `origin/main` and a new pull request. The earlier instruction, to push to #1129's own
branch (`feat/en-mw2wv8ay6iya-read-only-github-lookups-for-seedlings-t`) and open no other pull request, can no longer be followed: #1129 merged on 2026-11-05 (merge commit
39d2d14d) with these findings open, and its branch is gone from origin. Closing this task goes in the new pull request.

**Landing.** The operator reviews this task's pull request personally: the task says so below, and a general
merge approval does not waive it. The worker opens the pull request, gets its checks green, and then routes this
task to the operator (`route BF-MW3DJJNCI3M5 ops --detail "access: the operator reviews this change to a door that carries a GitHub login personally; pull request
#<n> is green"`) instead of queueing the merge.

## Review note (2026-11-27, checked at 086665a8)

BF-MW3DJI45M3EV is DONE, so this task is free; the edge stays as history. One finding has since been met:
docs/OPS-MENU.md's Codex cell now names both servers. The rest still stand:

- **Any host counts as Enterprise.** ops/github_read_mcp.mjs lines 99-100 accept any host and pass no explicit host
  for github.com.
- **Einstein** deletes the token variables from its children (ops/einstein.mjs, about line 200).
- **Forced colour:** `CLICOLOR_FORCE` and `GH_FORCE_TTY` pass through (lines 31 and 118). **No cache or throttle**
  (131-144).
- **Docs:** docs/OPS-MENU.md still says a project with no GitHub origin "reads nothing" and calls the keychain
  unproven; docs/REVIEW.md lists the door under another module's boundaries.

For the cache and the minimum interval there is a precedent in the project's history
(PHDC24048CD0169EC402E6-S1-GH_RATE_LIMIT_CACHED_SIXTY_SECONDS): `gh` is called for rate limits at most once every
60 seconds, with the result kept in a cache file.

AC2 no longer asks to edit EN-MW2WV8AY6IYA's criterion: that task is DONE and closed files are not rewritten; the
docs paragraph carries the correction. tests/brainstorm-github-read.test.mjs (about lines 186-191) pins today's
`githubRepo` forms and changes with the fix. Model the tests on the `world` and fake-`gh` fixtures already in that
file. All checks fail today. Points: 5. `consequence: high`, `complexity: consequential`: a token could be sent to
a third-party host.

ops/einstein.mjs is also written by BF-MW3DJISP8OAW, BF-MWM0NUGTONU5 and EN-MW1D2UF82KQW: no prerequisite among
them; whichever lands later merges `origin/main` first. It waits on BF-MW3DJI45M3EV because the door's premise, that a shell cannot read the token, is unproven until then.

Findings from the review of #1129 (EN-MW2WV8AY6IYA) at head 1fdaee6a. Each says how far it was tested; the reviewer used only fake token values and never read a real secret.

- **Any host counts as Enterprise (ops/github_read_mcp.mjs:100).** Tried live: with a gitlab.com origin, gh sent a GraphQL query to gitlab.com. gh uses GH_ENTERPRISE_TOKEN for non-github.com hosts, so that token would go to the third party when set. SSH aliases and `ssh.github.com` lose a working door. This contradicts the docs' line that a project with no GitHub origin reads nothing.
- **Host left to gh's default.** Probed with a temporary GH_CONFIG_DIR holding one other host: `--repo acme/widgets` went to that host, so the door can return another repository's text as the project's own.
- **Einstein.** Adding the token variables to `CREDENTIAL_VARS` deletes them from Einstein's whole child environment, so its servers inherit no token: on a machine whose only gh login is GH_TOKEN, every lookup fails. Einstein also gets the door, so an unattended open-web agent gains private pull request text, and neither the task nor the docs say so. Read, not run.
- **Forced colour.** Confirmed with CLICOLOR_FORCE=1: gh prints ANSI codes to a pipe and the door blames gh's answer. GH_FORCE_TTY is inferred from gh's docs.
- **No throttle.** An auto-approved tool can spend the account's shared GitHub API pool without limit.
- **Smaller:** the framing is a near copy of ops/socrates_mcp.mjs, and `scrub` is a third token matcher; docs/REVIEW.md puts the door under another tool's boundaries; OPS-MENU's Codex cell still says two servers. Mint the shared-framing work rather than doing it here.

The keychain and Codex GH_TOKEN findings from the same review are in BF-MW3DJI45M3EV, since they exist without this pull request.

Security change: it bears on what a seedling can read or write. The operator reviews this task's pull request personally, and it is not merged on a green check alone, under a drain's grant or otherwise (docs/research/seedling-sandbox.md).

The findings come from one review pass with no second verification. Each says how far it was tested; check a finding before fixing it, and say in the pull request if one does not hold.

Agent decision (2026-11-05, yolo): hold #1125, #1128 and #1129 and put each review's findings in tasks rather than in the chat or as pull request comments. Why: the operator asked for these reviews while waiting, the findings bear on what a seedling can reach, and a dispatched agent reads the task file. Alternatives: merge them on green and fix later (rejected: each widens what a seedling reaches, and the tasks reserve them for the operator's review); leave the findings in the session (rejected: they would be lost with it).

Operator decision (2026-12-05): stage branch closure (ops/backlog_cli.mjs done BF-MW3DJJNCI3M5) on the pull request branch before routing (ops/backlog_cli.mjs route BF-MW3DJJNCI3M5 ops --detail "...") and do not queue gh pr merge --auto; the interactive PM session audits the green pull request diff personally and merges under pm.allowMerge so the merge lands status: DONE cleanly.

## Reproduction (2026-12-05, at 4fa5851)

`node --test tests/brainstorm-github-read.test.mjs` with the new tests and the unfixed door: 12 failed, 15 passed.
A gitlab.com origin with GH_ENTERPRISE_TOKEN set ran `gh pr list --repo gitlab.com/acme/widgets` and returned the
fake gh's list. `CLICOLOR_FORCE=1` gave "gh's answer to pull_request was not the JSON this door reads". An
`ssh.github.com` origin passed `--repo ssh.github.com/acme/widgets`. A github.com origin passed `--repo acme/widgets`,
so gh's default host was asked. A second identical lookup ran gh again. Real gh 2.106.1 colours `--json` output to a
pipe under either `CLICOLOR_FORCE=1` or `GH_FORCE_TTY=1`, and `NO_COLOR=1` does not override `CLICOLOR_FORCE`
(probed on this repository's own `gh pr list`). `gh help environment` says GH_ENTERPRISE_TOKEN goes to any host other
than github.com, a ghe.com subdomain or github.localhost.

## Root cause hypothesis

`githubRepo` (ops/github_read_mcp.mjs:99-100) maps a remote to gh's `-R` value from its host alone: any host that
parses counts as an enterprise host, github.com is written without its host, and the door never asks which hosts gh
holds a login for. Separately, `ghRead` (line 118) passes the environment through except four named variables, so
`CLICOLOR_FORCE`, `GH_FORCE_TTY` and the enterprise token variables reach gh. Nothing between `call` and `read`
(lines 131-144) remembers an answer or spaces gh runs. Confirmed if the door, made to name the host always, to check
it against gh's hosts file and GH_TOKEN/GITHUB_TOKEN, to give gh only that host's token variables, to drop the two
colour variables and to keep and pace answers, passes the new tests with the old ones unchanged in substance;
refuted if any of them still fails for another reason.

## Cause (confirmed)

The hypothesis held: the twelve tests that failed at 4fa5851 pass, the old tests change only where they pinned
`--repo acme/widgets`, and nothing else failed. `githubRepo` now always names the host (github.com's `ssh.` and
`www.` aliases read as github.com), so gh's default host is never asked. `createHandler` refuses a host that
`loggedInHosts` does not list (gh's `hosts.yml` keys, under `GH_CONFIG_DIR`, `XDG_CONFIG_HOME/gh` or `~/.config/gh`,
plus github.com when `GH_TOKEN` or `GITHUB_TOKEN` is set), so a gitlab.com origin runs no gh. `hostEnv` gives gh only
github.com's own pair, and only for github.com, so the enterprise pair never reaches any host. `ghRead` drops
`CLICOLOR_FORCE` and `GH_FORCE_TTY` (gh 2.106.1 colours `--json` on a pipe under either; `NO_COLOR` does not override
`CLICOLOR_FORCE`). An answer returned as data is kept 60 s per argv, and gh runs at most once every 5 s, an in-process
pace for each door. Einstein deleted every `CREDENTIAL_VARS` name from its agent's environment, so the door it starts
had no `GH_TOKEN`. It now keeps `GH_TOKEN` and `GITHUB_TOKEN`, which the agent's shells still lose
(`sandbox.credentials.envVars` and `shell_environment_policy.exclude`), and docs/OPS-MENU.md says Einstein has the door.
`einstein run keeps the door login or has no door` failed before the change (the agent saw no token) and passes after.

Findings checked: every review finding held. "Host left to gh's default" was not reprobed live; passing the host
explicitly removes it either way. The OPS-MENU Codex cell finding was already met (review note).

## Siblings (found work, not minted)

- About 30 other modules run `gh ... --json` with the inherited environment (chain/headroom.mjs, ops/tokens.mjs and
  others). None drops `CLICOLOR_FORCE` or `GH_FORCE_TTY`, so an operator shell that sets either would break their JSON
  reads the same way. This is not containment work, so under the drain's rule it is listed here and in the pull request,
  not minted.
- The shared MCP framing (ops/socrates_mcp.mjs and ops/github_read_mcp.mjs) and a single token matcher (TOKEN_SHAPE
  here, ops/activity.mjs, lib/ui-design.mjs, plugin/lib/generality.mjs), as the review asked. Listed, not minted, for
  the same reason.

Agent decision (2026-12-05, yolo): keep the door for Einstein and keep GH_TOKEN and GITHUB_TOKEN in its agent's environment, saying so in docs/OPS-MENU.md. Why: the door's reach was already accepted for a seedling on the grounds that the session can read the repository's code, the same holds for Einstein, and it is a one-line change that is easy to undo. Alternatives: take the door away from Einstein (rejected: needs plumbing in ops/brainstorm.mjs, outside this task's declared writes, and drops a signal source without an operator decision); leave the deletion in place (rejected: the door fails on a machine whose only gh login is GH_TOKEN, which the acceptance criterion rules out).
Agent decision (2026-12-05, yolo): read gh's logins from its hosts file and GH_TOKEN/GITHUB_TOKEN, with no gh call and no `ssh -G` alias resolution. Why: it costs nothing at each lookup, can be tested with the existing fake-gh fixture, and a custom SSH alias refused is a lost door, not a leak. Alternatives: `gh auth status --json hosts` (rejected: a network call per lookup, and it validates every host's token, so a token would still go to each host on file); resolve aliases with `ssh -G` (rejected: OpenSSH reads the passwd home rather than HOME, so it cannot be made hermetic, and `Match exec` would run commands).
Agent decision (2026-12-05, yolo): the cache and pace live inside each door process (60 s per argv, 5 s between gh runs), written nowhere. Why: no private pull request text is left on disk, and each session is bounded at 720 lookups an hour. Alternatives: a cache file shared across doors, as the rate-limit precedent does (rejected: puts private pull request text in a file); a hard per-session budget that refuses (rejected: pacing already bounds the spend without failing a seedling's question).
Agent decision (2026-12-05, yolo): list the shared-framing work and the colour siblings under Found work without minting them. Why: the drain's note says to mint only work this initiative needs, and a minted task would join the containment drain's scope. Alternatives: mint them now as the review asked (rejected: widens a security drain with refactors); fold them into this pull request (rejected: the review asked for the framing work to be done elsewhere, and the colour siblings touch about 30 modules outside this task's writes).
