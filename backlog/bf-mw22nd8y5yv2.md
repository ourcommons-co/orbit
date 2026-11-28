---
id: BF-MW22ND8Y5YV2
title: Find a session's transcript by id wherever it lives, so a healthy worktree agent never looks hung
kind: bugfix
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Reproduces the reported failure. From a main checkout whose Claude projects folder has no <session>.jsonl, with the transcript only under a worktree's projects folder (a temporary CLAUDE_CONFIG_DIR with that layout), `context-pct --session <id> --json` and `usage --session <id> --json` both exit 0 and report the worktree folder's path, for the Claude provider by default and with `--provider claude`. On the code before the fix both exit 2 with ENOENT."
    check:
      command: grep -qF 'finds a worktree transcript from the main checkout' tests/transcript-lookup.test.mjs && node --test --test-name-pattern='finds a worktree transcript from the main checkout' tests/transcript-lookup.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    done: true
    text: "`orbit chain transcript --session <id> --json` exits 0 and prints one JSON object: `transcript` (the path), `subagents` (the paths of every <session>/subagents/*.jsonl beside it), `changed_at` (ISO time of the newest change across them all) and `idle_minutes` (minutes since then, one decimal), so a subagent's writes count as activity while the parent transcript is still. In the worktree layout of AC1, with a subagent file newer than the parent (both times set with utimes), it lists that file and reports its time. `--provider codex` returns the exact rollout from the existing `codexTranscript` lookup with an empty `subagents`; the provider defaults to CHAIN_PROVIDER, else claude, and `--provider mirror` or a malformed --session exits 1 with a usage message."
    check:
      command: grep -qF 'lists subagent transcripts and their newest change' tests/transcript-lookup.test.mjs && node --test --test-name-pattern='lists subagent transcripts and their newest change' tests/transcript-lookup.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC3
    done: true
    text: "A session whose transcript is in no projects folder makes `orbit chain transcript` exit 2 and print no path, and `context-pct` and `usage` keep exiting 2. When the same id is in more than one folder, the most recently changed file is the one returned. CLAUDE_CONFIG_DIR is honoured, and a projects folder that does not exist, or an entry that cannot hold or be the transcript (a plain file among the project folders, a folder named <session>.jsonl), reads as not found, not as a crash."
    check:
      command: grep -qF 'reports a missing transcript as not found' tests/transcript-lookup.test.mjs && node --test --test-name-pattern='reports a missing transcript as not found' tests/transcript-lookup.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC4
    done: true
    text: "An agent's boundary measure works from any directory: with the unit's worktree directory removed, the session's transcript still in that worktree's projects folder, and the cwd in the main checkout or a later unit's worktree, `context-pct --session <id> --json` exits 0 with the right percentage. The recipe in chain/briefs/AGENT.md section 3 therefore keeps its order."
    check:
      command: grep -qF 'measures the boundary after the worktree is removed' tests/transcript-lookup.test.mjs && node --test --test-name-pattern='measures the boundary after the worktree is removed' tests/transcript-lookup.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC5
    done: true
    text: "chain/briefs/SUPERVISOR.md's hang check uses `orbit chain transcript --provider <claude|codex> --session <session_id> --json`, names no fixed transcript path, and says: a kill of a Claude or Codex agent needs a transcript that was found and whose newest change, subagents included, is older than `hang_minutes`; exit 2 is a failed check, not idleness, so the supervisor does not kill, tells the operator and goes round again. A Mirror unit has no transcript Orbit reads and keeps the check of the run log and agent log. The case 'the hang check kills only on a found transcript older than hang_minutes' in tests/batch-briefs.test.mjs pins each of these."
    check:
      command: grep -qF 'the hang check kills only on a found transcript older than hang_minutes' tests/batch-briefs.test.mjs && node --test tests/batch-briefs.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC6
    done: true
    text: "`transcript` is routed by `orbit chain` and listed in its usage line and in lib/operator-help.mjs. docs/BATCH.md's command table documents it with its exit codes, and the row of its `hang` stop reason states the found-transcript rule. changelog.d/bf-mw22nd8y5yv2.md has one bullet for the new command and the corrected hang check (nothing to opt out of)."
    check:
      command: grep -qE 'run\|ready\|.*\|transcript[|)].* exec node' bin/orbit && grep -qE 'orbit chain run\|ready\|.*\|transcript' bin/orbit && grep -qF 'orbit chain transcript' lib/operator-help.mjs && grep -qF 'orbit chain transcript' docs/BATCH.md && grep -qE '^\| .hang. \|.*found' docs/BATCH.md && grep -qF 'orbit chain transcript' changelog.d/bf-mw22nd8y5yv2.md
      expected_exit: 0
      timeout_s: 30
  - id: AC7
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/lib/claude-paths.mjs }
    - { kind: path, ref: chain/context-pct.mjs }
    - { kind: path, ref: chain/usage.mjs }
    - { kind: path, ref: chain/codex.mjs }
    - { kind: path, ref: chain/briefs/SUPERVISOR.md }
    - { kind: path, ref: bin/orbit }
    - { kind: path, ref: tests/context-pct.test.mjs }
    - { kind: path, ref: tests/batch-briefs.test.mjs }
    - { kind: doc, ref: docs/BATCH.md }
  outputs:
    - { kind: interface, ref: "context-pct, usage and claudeSessionUsage: a Claude session's transcript found by id in any projects folder", ac: [AC1, AC3, AC4] }
    - { kind: interface, ref: "orbit chain transcript --provider <claude|codex> --session <id> --json", ac: [AC2, AC3, AC6] }
    - { kind: interface, ref: "chain/briefs/SUPERVISOR.md: the wait step's hang check", ac: [AC5] }
    - { kind: doc, ref: "docs/BATCH.md command table and hang stop reason; lib/operator-help.mjs; changelog.d/bf-mw22nd8y5yv2.md", ac: [AC6] }
  effects:
    writes: ["plugin/lib/claude-paths.mjs", "chain/context-pct.mjs", "chain/usage.mjs", "chain/transcript.mjs", "bin/orbit", "lib/operator-help.mjs", "chain/briefs/SUPERVISOR.md", "docs/BATCH.md", "docs/REVIEW.md", "tests/transcript-lookup.test.mjs", "tests/batch-briefs.test.mjs", "tests/fixtures/review-coverage.json", "tests/fixtures/review-coverage-extra/transcript-lookup.json", "changelog.d/bf-mw22nd8y5yv2.md", "backlog/bf-mw22nd8y5yv2.md"]
    changes: [chain-brief, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2089c-1276-7883-b2fd-089df19fdba0, usage: { input: 70615, cache_read: 1317376, output: 11308 }, context_pct: 18.8 }
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: transcript lookup and hang checks still protect BATCH agents; the program-runtime siblings remain compatibility references, not a reason to start new programs.

A BATCH supervisor can kill a healthy agent as hung, because it looks for the agent's transcript in the wrong folder.
Make every lookup of a Claude session's transcript find it by session id, wherever it lives.

## What happened

Run pilot-closure-l2-2026-11-04, unit 1, agent session 5a49421e-6bfb-4ee0-87bc-ad35c5866acb, pid 51048. At
2026-11-04T09:21Z the supervisor's hang watcher reported idle=2720s, over the plan's `hang_minutes` of 45. The agent
was healthy: its transcript had been written 42 seconds earlier and a Playwright run was in progress. The supervisor
checked by hand before killing, so nothing was killed. A supervisor following the brief literally would have killed it.

## Root cause

A yolo unit agent calls EnterWorktree, which moves its transcript to the worktree's Claude projects folder:

- looked for: `<claude home>/projects/<main checkout slug>/<session>.jsonl` (does not exist)
- actual: `<claude home>/projects/<main checkout slug>--worktrees-<unit>/<session>.jsonl`

`idle_minutes` (the `next` command, chain/run.mjs) only measures time since `log.jsonl`'s last line, and the agent writes that only at
lifecycle events; here it was silent from 08:36:26Z (unit-start). The confirming check then has nothing to confirm with:
the agent log had not changed for about 50 minutes either. So any unit that goes `hang_minutes` between events looks
hung, and every unit that enters its worktree is exposed.

## Where the wrong lookup lives

- `transcriptCandidates` (chain/context-pct.mjs), which its `main` uses: only the main checkout's folder and the cwd's. Run from the main
  checkout, where supervisors run, it exits 2 with ENOENT, with `--provider claude --json` too.
- `claudeSessionUsage` and `main` (chain/usage.mjs): the same candidates, same ENOENT. A member run's
  `supervisor-stop` needs this output for usage and `cost_usd`, and the `unit-end` log in chain/run.mjs and the
  `close` handler of chain/claude-agent.mjs read through it, so they silently lose usage in this layout.
- The `wait` step of `chain/briefs/SUPERVISOR.md`: the hang check names `context-pct` "when available". It fails as above, leaving
  only the agent log, and it also exits 2 for a transcript with no assistant usage yet, so it cannot tell "not found"
  from "too new". This is why a new command is needed instead of reusing it.

The boundary question in the report, checked: the recipe in `chain/briefs/AGENT.md` section 3 measures from the unit's
worktree before `cleanup`, so the first boundary works. A later boundary in the same session runs after `continue)
cleanup` with a different cwd, and hits the same wrong lookup; the recipe's `exit 1` then stops the agent. Searching by
id fixes both, without reordering the recipe (AC4).

## What to build

1. A shared resolver: given a session id and env, search `<claudeHome(env)>/projects/*/` for `<session>.jsonl`, return
   the most recently changed match and its `<session>/subagents/*.jsonl`. It belongs beside `claudeHome` in
   `plugin/lib/claude-paths.mjs`. A machine here has thousands of project folders, so stat the one expected filename in
   each; never read or walk their contents.
2. `context-pct`, `usage` and `claudeSessionUsage` use it. Keep `transcriptCandidates` and its existing tests unless
   nothing calls it any more.
3. `chain/transcript.mjs`, the `orbit chain transcript` command of AC2 and AC3, routed in `bin/orbit`.
4. Correct the `wait` step of `chain/briefs/SUPERVISOR.md` and the docs of AC5 and AC6. That step is the only brief
   text the pull request changes, as AGENTS.md asks; keep the two pins tests/batch-briefs.test.mjs already has on it
   (no `~/.claude/projects`, and `--provider <claude|codex>`).
5. Rows for `chain/transcript.mjs` in docs/REVIEW.md's inventory and tests/fixtures/review-coverage.json, and a map
   tests/fixtures/review-coverage-extra/transcript-lookup.json naming the other files the new test reads or runs
   (chain/context-pct.mjs, chain/usage.mjs, plugin/lib/claude-paths.mjs, bin/orbit and its helpers).

`transcriptCandidates` keeps its other callers (the siblings below), so it and its tests stay. A session in one folder
is returned from that folder; with several, the newest. A failed read of a match falls back to not found, exit 2.

Tests go in a new `tests/transcript-lookup.test.mjs`, using `hermeticEnv` and a temporary `CLAUDE_CONFIG_DIR` as
`tests/context-pct.test.mjs` does. Run the AC1 test against the parent commit first and record the failure.

Siblings that stay as they are unless the fix needs them, listed as found work if they prove wrong:
`sessionObservation` in `chain/program-runtime.mjs` and `readSession` in `chain/transports/run-dir.mjs` (sessions started
in the main checkout), `sessionObservation` in `lib/router/session-observation.mjs`, and the two lookups in
`ops/task_actuals.mjs` (one already adds its own worktree folders).

## Out of scope

The project-owned supervisor brief named in the report (its `docs/runbooks/batch-orchestrator/SUPERVISOR-BRIEF.md`
hard-codes the main checkout path) and any copy of this lookup in a project. `scripts/orbit-extraction.test.mjs` in that
project fails on a copy, so the generic change belongs here.

## Decisions

Operator decision (2026-11-04): the lost text in the mint description reads as: one shared lookup, for example a search
of the Claude projects folders; change the project's own brief in the project, where it is repo-owned; a supervisor
following the brief finds the agent's real transcript.

Operator decision (2026-11-04): Orbit only. The project-owned supervisor brief is fixed in the project, not by this task.

Operator decision (2026-11-04): the found-transcript kill rule covers Claude and Codex. Mirror has no transcript Orbit
reads and keeps its check of the run log and agent log.

On a failed check the supervisor tells the operator and goes round again; the run's `limits.wall_clock_hours` still
bounds a truly hung agent whose transcript is never found.

Agent decision (2026-11-04): a new `orbit chain transcript` command is the lookup supervisors call, since `context-pct` exit 2 does not separate not found from no usage yet. Alternatives: give `context-pct` a not-found exit code (rejected: it still returns no subagents or change time, and existing callers treat exit 2 as one case); make `run.mjs next` read transcripts for `idle_minutes` (rejected: a wider change to the engine, and the supervisor would still need the found or failed distinction).

Agent decision (2026-11-23, yolo): the command's JSON also carries `idle_minutes`, beside `changed_at`. Why: the supervisor compares it with `hang_minutes` without date arithmetic in its shell. Alternatives: `changed_at` alone (rejected: each supervisor would compute the age its own way); an `--older-than` exit code (rejected: it adds a fourth outcome to a command whose exit 2 must mean only not found).
Agent decision (2026-11-23, yolo): AC5's check is a new named case in tests/batch-briefs.test.mjs and AC6's changelog text is a changelog.d fragment. Why: the greps passed on words already in the brief once the command was named, and CI refuses a direct [Unreleased] edit. Alternatives: keep the three greps (rejected: 'Mirror' is already there, so they do not prove the rule); drop the changelog line (rejected: the new command is adopter-visible).
Agent decision (2026-11-23, yolo): an unreadable entry is tested as a plain file among the folders and a folder named <session>.jsonl. Why: both fail the same way for every user. Alternatives: chmod 000 (rejected: root in CI reads it anyway); leave it untested (rejected: AC3 promises it).

## Investigation (2026-11-24)

Reproduction on the unchanged parent runtime: `node --test --test-name-pattern='finds a worktree transcript from the main checkout' tests/transcript-lookup.test.mjs` fails. Both context-pct and usage exit 2 with ENOENT, by default and with --provider claude.

Root-cause hypothesis: transcriptCandidates (chain/context-pct.mjs:33), used at context-pct:105 and usage:96,151, restricts lookup to main/cwd slugs. A session moved to another projects folder cannot be found. The isolated worktree-only fixture confirms this; finding it with the existing candidates would refute the hypothesis. Resolve by session id across project directories, without depending on cwd or reading unrelated transcripts.

The regression passes with the shared claudeTranscript resolver. Selection stats only the requested filename in every projects entry; only the selected session's subagent directory is listed. Missing/unreadable evidence returns not found; empty transcripts remain observable before usage exists. Existing usage diagnostics retain the missing session filename.

Sibling search: chain/program-runtime.mjs:355, chain/transports/run-dir.mjs:10, lib/router/session-observation.mjs:14 and ops/task_actuals.mjs:164,229 retain transcriptCandidates as scoped. The program readers launch in main; task_actuals already augments candidates with worktree folders. No additional failing runtime scenario was established; these remain compatibility references and no program work was started.

Design consultation completed before the runtime edits: reused existing Codex lookup and usage parsers (PHB6C6989A4CE5F4547A55-S3-REUSE_EXISTING_ROLLOUT_PARSERS), centralized lookup (REF-03-ELIMINATE_DUPLICATED_CODE), and isolated fixtures with cleanup (SEAG-11-HERMETIC_OBVIOUS_TESTS). AAEG-17-INCIDENT_RUNBOOK_SEQUENCE was not applicable: this is a bounded retrospective bugfix, not an active incident runbook rewrite.
