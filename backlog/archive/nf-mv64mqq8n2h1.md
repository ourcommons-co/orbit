---
id: NF-MV64MQQ8N2H1
title: Let a seedling obtain an authenticated second opinion without exposing credentials
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-socrates-einstein-2-0-3, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A seedling can request one critique from the other provider through a bounded authenticated review path while its shell and read tools remain unable to read default reviewer credential files. A fixture with synthetic file-backed credentials and a provider stub that requires them drives the real seedling review entry point and returns a critique beside the idea note; it fails on the pre-change path. No real account, token or model request is used."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The authenticated path accepts only the designated idea Markdown input, one other-provider turn and the existing read-only reviewer arguments. Fixture checks reject path escapes, credential-reading requests, arbitrary commands and repository output destinations. Failed authentication or provider execution leaves no critique, and the seedling records the reason without a sandbox bypass. Existing credential and write-denial tests remain green."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md explains how the seedling obtains an authenticated review, which process may use the credentials, the retained sandbox walls and how a failed review is recorded. It distinguishes fixture verification from any optional live-provider smoke and does not promise successful shell-child authentication."
    check:
      command: "grep -q 'authenticated review' docs/OPS-MENU.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-features-0-1, unit: 5, model: "claude-opus-5-5[1m]", harness: claude, reason: "capability: operator-facing features with design judgement in the Ops views and the brand, the operator's engine rule (Opus where needed)", pr: 682, cost_usd: 5.57, cycle_minutes: 35, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Unit 2 added the in-seedling command trigger and failure recording. Default file-backed reviewer authentication remains denied to shell children by the seedling credential boundary. Provide a bounded authenticated review path while keeping credential reads denied to the seedling and retaining the existing read-only reviewer arguments.


Found in unit 2's independent review. `ops/brainstorm.mjs:97-105` lists default credential files denied to seedling shell children; `ops/brainstorm.mjs:185-197` applies those read denials and `:254-258` builds the Codex equivalent. `ops/review_once.mjs` currently launches a reviewer as a shell child. The unit's AC2 explicitly concerns the brief instruction, so this discovery is not a blocking claim against its completed criterion. Standard file-backed authentication is not covered by the fake-provider tests and no live review was claimed.

Agent decision (2026-10-13, yolo): mint this as a feature with fixture authentication and unchanged credential walls required. Why: the trigger task explicitly changes the brief but a reliable authenticated review needs a separate capability. Alternatives: relax credential reads in the seedling (rejected: exposes login material to the thinking session); declare stubbed CLI success a live authentication proof (rejected: the fixtures do not authenticate).

Program mint slot 20. Lesson: none.

Agent decision (2026-10-25, yolo): the authenticated path is an Orbit MCP server (`ops/socrates_mcp.mjs`) that the seedling's agent starts host-side, fixed at launch to the session's note and the other provider, with one `review` tool taking only `file`. Why: Claude and Codex already run the seedling's MCP servers outside the shell sandbox (supabase-mcp reads its own token that way), so the login works there while every shell and Read wall stays. Alternatives: a request-file broker the launcher runs beside the session (rejected: a second long-lived process to supervise, and Markdown-only writes make the request format awkward); a Claude PreToolUse hook that runs the review (rejected: Claude only, and hook timeouts sit far below a critique turn).
Agent decision (2026-10-25, yolo): the server passes socrates.mjs a new `--deny-credentials`, which denies the reviewer's own read tools the same login files through socrates' existing `denyRead` (Codex's read-only permission profile in place of `-s read-only`, Claude's `Read` deny rules). Why: the critique goes back to the seedling, so a note asking the reviewer to quote a login would otherwise leak it. Alternatives: keep `-s read-only` alone (rejected: it reads the home folder's login files); redact the critique text (rejected: pattern matching misses encodings, denial does not depend on the output).
