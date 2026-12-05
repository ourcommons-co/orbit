---
id: BF-MW3DJJNCI3M5
title: "Fix the review findings on #1129, which merged with them open: the GitHub read door a seedling uses"
type: BF
status: TODO
owner: agent
stream: implement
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
    covers: regression-test
    text: "The door refuses any host gh is not logged in to, normalises github.com's SSH aliases, and always passes `github.com/owner/repo` for a github.com origin. Three tests in tests/brainstorm-github-read.test.mjs prove it: 'door reads only a host gh is logged in to: a gitlab.com origin runs no gh', '...: an SSH alias reads github.com/owner/repo' and '...: a login to another host only gets no github.com lookup'."
    check:
      command: "[ \"$(grep -c 'door reads only a host gh is logged in to' tests/brainstorm-github-read.test.mjs)\" -ge 3 ] && node --test tests/brainstorm-github-read.test.mjs"
      expected_exit: 0
  - id: AC2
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
