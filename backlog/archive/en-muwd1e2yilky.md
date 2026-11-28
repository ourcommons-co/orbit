---
id: EN-MUWD1E2YILKY
title: Cap a chain agent's helpers at launch and sweep its worktree after
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      chain/launch-agent.sh exports into the agent `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` and
      `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` from the project's `chain.launch` config (`{ subagents, subagentDepth,
      processes }`, defaults 5, 1 and 2000; validated in plugin/lib/config.mjs) and runs the agent under
      `ulimit -u <processes>` so one unit's test fan-out cannot take the machine to its per-user process limit; a
      dry-run launch shows the same values. If the installed Claude Code documents a memory ceiling for its
      language-server helper (the TypeScript server it starts per session), the launcher applies it the documented
      way; if it documents none, docs/BATCH.md says so and names the symptom to watch (one language-server process
      per session at several gigabytes). tests/run.test.mjs or tests/start.test.mjs covers the exported values and
      the limit over a dry launch; tests/config.test.mjs covers the key.
    check: { command: "node --test tests/run.test.mjs tests/config.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      A run's ended worktrees are cleaned up by the clean-up the shell layer already has, never by a second
      implementation: `wt clean` (`_wt_clean` in ops/agents.zsh, with its merged-PR guard, its lock rules from
      plugin/lib/worktree-owner.mjs and its dry run) is reachable from a headless session as `orbit wt clean [-n]`
      (bin/orbit routes it if it does not already; the function runs under zsh with the project's exports), and
      chain/briefs/SUPERVISOR.md section 3 runs `orbit wt clean -n` then `orbit wt clean` at the end of a run,
      additively, reporting what was removed and what was kept and why. A worktree with uncommitted changes, with
      commits absent from `origin/<base>`, locked to a live session, or locked with a reason Orbit did not write is
      never removed, as `wt clean` already rules. tests/ops-worktrees.test.mjs or a new test covers the `orbit`
      entry over the existing fixtures; tests/batch-briefs.test.mjs pins the supervisor brief's line.
    check: { command: "grep -q 'wt clean' chain/briefs/SUPERVISOR.md && grep -q 'wt' bin/orbit && node --test tests/batch-briefs.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      docs/CONFIG.md lists `chain.launch` and its defaults; docs/BATCH.md section 5 names the environment the
      launcher exports and its stop or end description says the supervisor runs `wt clean`; docs/OPS-MENU.md's
      `wt clean` entry mentions the `orbit wt clean` form; any new runtime file has rows in
      tests/fixtures/review-coverage.json and docs/REVIEW.md.
    check: { command: "grep -q 'chain.launch' docs/CONFIG.md && grep -q 'wt clean' docs/BATCH.md", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

What breaks a machine running several chain agents is not the agent process (a few hundred megabytes) but its
helpers and their growth: one TypeScript language server per session at two to four gigabytes with no cap, up to
twenty concurrent subagents per session by default, test runners that fan out into thousands of processes (a
reported fleet hit the macOS per-user process limit when one job spiked, and every agent on the machine failed
with "fork: Resource temporarily unavailable"), and worktrees with their own dependency folders that nothing
removes when an agent crashes. The Claude Code and Codex sandboxes bound files and network only, never memory or
processes (the planning session's report on agent fleet resource and CI limits, 2026-10-06).

Orbit's launcher is the one place every chain agent passes through, so the caps go there, configurable per
project because a project's test suite decides the right process budget. The agent brief already removes a unit's
worktree after a merge; what a crash, a stop or a kill leaves behind is exactly what `wt clean` already judges
(its merged-PR guard, the live-agent probes, and the lock rules the yolo work landed: `orbit:session=<id>@<pid>`
with a successor once the process is gone, `orbit:launch=<ms>` for a reserved worktree, foreign reasons never
touched), so this task gives the supervisor a way to call it rather than a second rule set that would drift.

The language-server ceiling is written as "apply it if documented": the research found the symptom in the CLI's
issue tracker but no documented knob, and this task must not guess at an undocumented setting.
