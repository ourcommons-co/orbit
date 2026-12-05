---
id: T-MW1GMTFSD3XN
title: "Give Einstein the seedling's host-side Socrates review so its critique can run"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: [EN-MW1E5UMS3FSL]
blocked_reason: null
created: 2026-11-04
origin: { by: agent, via: einstein, note: "~/orbit-dev-ideas/einstein/2026-11-04-signal-scan-8cde3701/PROPOSALS.md", run: "2026-11-04-signal-scan-8cde3701" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "For a Claude-provider run, einsteinLaunch's argv carries the socrates MCP server bound to the run's SHORTLIST.md with reviewer codex and the main checkout as context, and its settings let the `review` tool run under --permission-mode dontAsk. On the old launcher the test fails because no socrates server is present."
    check:
      command: "grep -qF 'einsteinLaunch for claude carries the socrates server bound to SHORTLIST.md' tests/einstein.test.mjs && node --test tests/einstein.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "For a Codex-provider run, the launch carries the same server with reviewer claude and the existing long tool timeout, and the Codex MCP inventory check accepts it rather than failing the run as an unexpected server."
    check:
      command: "grep -qF 'einsteinLaunch for codex carries the socrates server with reviewer claude' tests/einstein.test.mjs && node --test tests/einstein.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "The Einstein brief names the review tool and no longer prescribes running socrates.mjs from the shell. It still requires one critique, a disposition for each finding, and a recorded failure with its reason when the tool refuses or fails."
    check:
      command: "grep -qF 'the Einstein brief names the review tool and not the socrates script' tests/einstein-brief.test.mjs && node --test tests/einstein-brief.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "A configured einstein.socratesProfile reaches the critique through the server, which has no profile argument today: socrates_mcp.mjs takes it at launch and passes it to its socrates.mjs turn, and the tool's own argument stays file alone. With none configured, Socrates' default profile applies as before."
    check:
      command: "grep -q -- '--profile' ops/socrates_mcp.mjs && grep -qF 'a configured einstein.socratesProfile reaches the review turn' tests/einstein.test.mjs && node --test tests/einstein.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    text: "A test covers the order a run really uses: the server starts while SHORTLIST.md does not exist, a review call then is refused with its reason, and the same call succeeds as far as the stubbed turn once the file is written. A path other than the shortlist stays refused."
    check:
      command: "grep -qF 'a review of a SHORTLIST.md not yet written is refused and succeeds once it is written' tests/socrates.test.mjs && node --test tests/socrates.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    text: "docs/EINSTEIN.md says the critique runs through the host-side review tool, and states that a live run is its real proof and that this task did not perform one."
    check:
      command: "grep -q 'socrates_mcp' docs/EINSTEIN.md"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/einstein.mjs }
    - { kind: path, ref: ops/einstein_brief.mjs }
    - { kind: path, ref: ops/socrates_mcp.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
  outputs:
    - { kind: path, ref: ops/einstein.mjs, ac: [AC1, AC2, AC4] }
    - { kind: path, ref: tests/einstein.test.mjs, ac: [AC1, AC2, AC4] }
    - { kind: path, ref: ops/einstein_brief.mjs, ac: [AC3] }
    - { kind: path, ref: ops/socrates_mcp.mjs, ac: [AC4, AC5] }
    - { kind: doc, ref: docs/EINSTEIN.md, ac: [AC6] }
  effects:
    writes: [ops/einstein.mjs, ops/einstein_brief.mjs, ops/socrates_mcp.mjs, ops/brainstorm.mjs, tests/einstein.test.mjs, tests/einstein-brief.test.mjs, tests/socrates.test.mjs, docs/EINSTEIN.md, changelog.d/t-mw1gmtfsd3xn.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.729412, session: cd63d30e-0836-4514-986f-040e537b818c, usage: { input: 52, cache_creation: 103723, cache_read: 2450300, output: 20468 }, context_pct: 11.9 }
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still wanted. `einsteinLaunch` (ops/einstein.mjs, about line 70) passes no review server and replaces only
`--settings`; the brief still tells the investigator to run Socrates from its shell (ops/einstein_brief.mjs, about
line 31), which its sandbox cannot do with the other provider's login; and ops/socrates_mcp.mjs takes no
`--profile`. The Codex server inventory check already accepts a `socrates` server (ops/brainstorm.mjs), so AC2
needs no change there, but a profile has to travel through `socratesServer` in that file, which is why it is in
the write set.

Several checks grepped words that say little: `review` already appears in the brief, `socratesProfile` already
appears in the test file, and AC3's quoted `! grep` could not match. Each behaviour check now greps for one named
test (the names are in the checks) before running its file. All six fail today.

This task gives a sandboxed investigator a tool that runs on the host with the other provider's login, which
crosses a sandbox boundary: `consequence: high`, although no write is on a severity list. AC6 already says a live
Einstein run is the real proof and that this task performs none. Files this task creates:
changelog.d/t-mw1gmtfsd3xn.md.

Shared files with other open tasks, none a prerequisite: ops/einstein.mjs and its test (BF-MW3DJISP8OAW,
BF-MW3DJJAYOZQ9, BF-MW3DJJNCI3M5, BF-MWM0NUGTONU5, EN-MW1D2UF82KQW), ops/socrates_mcp.mjs and ops/brainstorm.mjs
(BF-MW3FI0Z4GTSO, T-MW30UALEB0FT). Whichever lands later merges `origin/main` first.

Einstein's one required outside critique can't run from its own sandbox, so proposals reach the operator without it.

`ops/einstein_brief.mjs:31` prescribes `socrates.mjs` from the shell, and `ops/socrates_mcp.mjs:2-7` records that this fails
from a seedling's shell, which is why seedlings have a host-side MCP review. `einsteinLaunch` (`ops/einstein.mjs:68`) passes
no `review` to the shared launcher. Observed on 2026-11-04 in run 2026-11-04-signal-scan-8cde3701: exit 1 with `failed to
initialize in-process app-server client: Operation not permitted`, no critique written. `tests/einstein-brief.test.mjs:48`
checks the brief's text only.

Root-cause hypothesis, to confirm: Einstein reuses the seedling sandbox but not its authenticated review path. Limits: one
run, and the observed error is EPERM at start-up rather than the authentication failure the comment describes, so the exact
sandbox rule is inferred. The live run named below is what settles it.

## Decisions

Operator decision (2026-11-04): graduate P3 with solution A: give Einstein the seedling's host-side review, with `ops/socrates_mcp.mjs` bound to `SHORTLIST.md` and its tool named in the brief.
Operator decision (2026-11-04): the task lands on stubbed launcher tests; the next Einstein run the operator already schedules or starts is the live proof, and its Socrates section shows the result. The task spends no live run and says plainly that it closes before live proof.

## How

- `claudeArgs` and `codexArgs` in `ops/brainstorm.mjs` already add the server when given `review: { note, reviewer }`, and
  `socratesServer` builds it. `einsteinLaunch` then replaces `--settings` and `--disallowedTools` in the argv, so check its own
  settings still allow the tool, and that `claudeDeny` does not remove it.
- `checkRequest` (`ops/socrates_mcp.mjs:48-56`) resolves the note on each call, so binding a file that doesn't exist yet
  should be refused only until it is written. AC5 pins that. The Codex inventory check at `ops/einstein.mjs:210` runs against
  `brainstormServers`, so it may need the server added.
- `--ideas` has to be the run folder, which `einsteinLaunch` already passes as `ideas: runDir`.
- The critique's cost sits outside Claude's `--max-budget-usd` as a host-side child, as it would have from the shell. Record
  whether it is counted in the run's outcome; do not build new accounting here.
- The brief change alters the Einstein brief only, not a chain brief, so the one-section rule does not apply.

## Tests

`tests/einstein.test.mjs`: AC1, AC2 and AC4 over `einsteinLaunch`'s argv. `tests/einstein-brief.test.mjs`: AC3, for both
providers. `tests/socrates.test.mjs`: AC5, with a stubbed turn and no real reviewer launch. No test imports `checkRequest` today.

Related: NF-MV64MQQ8N2H1 (archived, the seedling's review) and NF-MV3GJ01WXBJB (archived, Einstein qualification).

## Cause (2026-12-05, confirmed)

Hypothesis: Einstein reuses the seedling sandbox but not its authenticated review path. Evidence that would refute it:
a socrates server already present in `einsteinLaunch`'s argv. Reproduced on the parent commit (66d2a2d): the new tests
`einsteinLaunch for claude carries the socrates server bound to SHORTLIST.md` and `einsteinLaunch for codex carries the
socrates server with reviewer claude` failed with "the claude/codex launch defines a socrates MCP server", and the
routed Codex run's effective inventory held no `socrates` server. Localised to `ops/einstein.mjs` `einsteinLaunch`
(it built `base` with no `review`, so `claudeArgs`, `claudeSettings` and `codexArgs` added no server and no
`mcp__socrates` allow rule) and `ops/einstein_brief.mjs` (its Socrates section prescribed `node socrates.mjs` from the
shell). The exact sandbox rule behind the observed EPERM stays inferred: only a live run settles it.

Fix: `einsteinLaunch` passes `review: { note: <runDir>/SHORTLIST.md, reviewer: <other provider>, profile:
einstein.socratesProfile }`, so both providers get the seedling's host-side server and Claude's settings pre-approve
`mcp__socrates` under dontAsk (`--disallowedTools` never names it). `socratesServer` appends `--profile` when given;
`socrates_mcp.mjs` takes `--profile` at launch and passes it to its `socrates.mjs` turn, and refuses a call on a
not-yet-written note with that reason. The brief names the `review` tool. The critique's cost is a host-side child of
the server and is not counted in the run's `cost_usd`, as from the shell; no new accounting was built.

Not proven live: the task closes on stubbed launcher tests (operator decision, 2026-11-04). The next Einstein run's
Socrates section is the proof.

## Agent decisions

Agent decision (2026-12-05, yolo): the profile travels as `review.profile` through `socratesServer`, appended as `--profile` only when set. Why: it keeps one server builder for seedlings and Einstein and leaves seedling argv unchanged. Alternatives: an environment variable for the server (rejected: invisible in the argv the inventory check and tests read); a `profile` tool argument (rejected: AC4 keeps the tool's argument file alone).
Agent decision (2026-12-05, yolo): a call on a note that does not exist yet gets its own refusal, "has not been written yet: write it, then call review again". Why: the old reason ("is not a Markdown note in the ideas folder, so this server reviews nothing") reads as permanent to an investigator that writes the shortlist later. Alternatives: keep the old message (rejected: misleads the run order Einstein really uses); have the host create an empty SHORTLIST.md at launch (rejected: the host would write in the investigator's folder and an empty file could be reviewed).
