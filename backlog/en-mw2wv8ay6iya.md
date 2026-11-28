---
id: EN-MW2WV8AY6IYA
title: Read-only GitHub lookups for seedlings through a host-side door, since the sandboxed shell cannot read gh's configuration
type: EN
status: DONE
owner: operator
stream: needs_operator
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A seedling of either agent can read, for the project's own repository, a pull request's title, state, body and checks, the open pull requests, and a workflow's recent runs, through a host-side read-only door started outside the shell sandbox as the project's brainstorm servers are. The door exposes only those lookups: a test drives each against a fake gh and asserts that creating, merging, commenting, dispatching and any other repository cannot be expressed through it."
    check:
      command: "node --test tests/brainstorm-github-read.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The gh configuration folder stays in CREDENTIAL_FILES: the seedling's shell and Read tool still cannot read the token, and the door never returns it. A test pins the list and the door's output for a lookup."
    check:
      command: "node --test tests/brainstorm-github-read.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's BRAINSTORM section names the door, what it reads and that it writes nothing."
    check:
      command: "grep -qi 'pull request' docs/OPS-MENU.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.357999, session: 4ddbc6d0-9809-4cb2-989d-2527c5decc5d, usage: { input: 72, cache_creation: 205321, cache_read: 5887513, output: 76882 }, context_pct: 22 }
route: { class: ops, detail: "access: this pull request needs the operator's personal security review before it merges (the task's body, docs/research/seedling-sandbox.md: none is merged on a green check alone), so the agent did not merge it. Also weigh: gh's login is in the macOS keychain on this machine, not in the denied folder, and a metadata-only keychain lookup succeeded from both seedling sandboxes; the secret was not retrieved. This predates the door." }
---

A seedling's shell cannot run `gh`: `~/.config/gh` is one of the credential files denied to it (`CREDENTIAL_FILES` in
ops/brainstorm.mjs), so `gh pr view <n> --json title,state,body` answers `failed to read configuration: open
~/.config/gh/config.yml: operation not permitted`. That deny is doing its job: the token can write to the
repository, and the seedling has the open web. The cost is every read-only lookup with it: 7 refused calls in 5 of 18
Claude seedlings, `orbit status` reporting that pull requests could not be listed in 2, and in the record a refresh
dry-run that skipped the rows the operator asked about, Actions run lists that were never read and a pull request
left unconfirmed. One subagent worked around it with `curl` against the public API, which only works for a public
repository.

The same pattern the project's database server uses fits: a server the agent starts on the host, which holds the
login and offers only reads. The shell's wall does not move.

Security change: this lets a seedling read through a credential it cannot read itself. The operator reviews this
task's pull request personally.

Found by BF-MVXIJKLGUCDF's review of the seedling sandbox (docs/research/seedling-sandbox.md, which ranks this task among its follow-ups).

Agent decision (2026-11-05, yolo): open the pull request and route it to the operator instead of merging on green. Why: this task and docs/research/seedling-sandbox.md both say a change that gives a seedling a new server is reviewed personally and never merged on a green check alone; a review cannot follow a merge, and an open pull request is the easiest state to undo. Alternatives: merge under the drain grant's general terms (rejected: the task's own narrower words govern this task, and the merge would pre-empt the review they ask for); leave the commits unpushed (rejected: the operator would have no pull request to review, and the drain grant allows pushing).
Agent decision (2026-11-05, yolo): add GH_TOKEN, GITHUB_TOKEN, GH_ENTERPRISE_TOKEN and GITHUB_ENTERPRISE_TOKEN to CREDENTIAL_VARS. Why: AC2 says the shell cannot read the token, and a token in the environment was still visible to a Claude seedling's shell whatever ~/.config/gh denied. Alternatives: leave the list as it was (rejected: the file deny would hold while the same login sat in a variable); read tokens only from a door-owned file (rejected: changes how the operator logs in, for no gain over scrubbing).
Agent decision (2026-11-05, yolo): the door is a self-contained ops/github_read_mcp.mjs on socrates_mcp.mjs's shape, with its own copy of the JSON-RPC framing. Why: the operator reviews every line of this door personally, so its whole protocol surface sits in one file and socrates_mcp.mjs stays out of this diff. Alternatives: extract a shared MCP helper from socrates_mcp.mjs (rejected: moves a live door's code inside a security change; better done alone); a brainstorm.mjs subcommand like supabase-mcp (rejected: that one execs a third-party server, whereas this one is the server, and it would load all of brainstorm.mjs).
Agent decision (2026-11-05, yolo): the door is on for every seedling, with no config key, and reads nothing without a GitHub origin. Why: the task asks for it on both agents, and the door is safe by construction on a project that has no GitHub. Alternatives: opt in through brainstorm.mcpServers (rejected: every project would need the config to fix a refusal every project meets); an opt-out key (rejected: more config surface, with no project that has asked for it; the operator's review can add one).
Agent decision (2026-11-05, yolo): probe the keychain with metadata only, and report the result. Why: the token sits in the keychain on this machine, so whether the shell reaches it bears on AC2, but retrieving the secret to find out would itself read the credential. Alternatives: run `security ... -w` and count the bytes (rejected: pulls the live token through an agent's shell to prove a point the operator can settle); say nothing (rejected: AC2's sentence would read as proven when it is not).

Correction (2026-11-06): #1129 merged without the personal review this task requires. The landing session read the open pull request as an agent that had failed to merge, told the operator so, and merged on the operator's go-ahead without reading this task's review rule, so that go-ahead was given without it. The review is still owed; this task's route stays until it is done.

Agent decision (2026-11-06, yolo): leave the merge in place and ask the operator to review it before the next `orbit update`. Why: nothing reaches a machine's installed copy until that update, so the review can still come first, and the operator can still choose a revert. Alternatives: revert now (rejected: three more CI runs and a re-merge for work the operator may accept, and the choice is theirs once they know); say nothing and treat the go-ahead as the review (rejected: the operator did not know a review was owed).
