---
id: EN-MV3G8Q5KY5XI
title: "Seedling access: open web, read everything, write Markdown only"
type: EN
status: DONE
owner: operator
stream: needs_operator
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Network is open in both modes: WebSearch, WebFetch and shell network (sandbox network unrestricted). Skills and read-only subagents are allowed. Worktree, cron, remote-trigger and Workflow tools stay denied. A test pins the argv and settings for both modes."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Writes go only to `*.md` files in the ideas folder and the backlog worktree's backlog dir: edit-guard gains the `.md` check, and the sandbox's `allowWrite` is kept in yolo too. A pinned test shows a shell write to the main checkout, the snapshot or a `.mjs` file in the backlog dir refused in both modes."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`--strict-mcp-config` holds in both modes, with the project's `brainstorm.mcpServers` plus context7 and their write tools denied. Reading credential files (`~/.claude.json`, `.env*`, the Supabase token source) is denied."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "The brief says the seedling may search and fetch freely, cites web sources in the note, and delegates deep research as an RS task or a read-only subagent."
    check:
      command: "node --test tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "The yolo spec's \"Brainstorm\" row and docs/OPS-MENU.md's BRAINSTORM section describe the access. Any wall dropped in yolo because it prompts (shown by a test or a recorded observation) is listed in the spec; no other wall is dropped."
    check:
      command: "grep -q 'WebFetch' docs/OPS-MENU.md && grep -q 'WebFetch' docs/superpowers/specs/2026-10-06-yolo-mode-design.md"
      expected_exit: 0
  - id: AC6
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

A brainstorm denies network outside yolo (ops/brainstorm.mjs, strict empty allowlist), so it cannot research. In yolo
the walls are gone: `claudeArgs` drops the sandbox, `--strict-mcp-config` and `--disallowedTools`
(ops/brainstorm.mjs:163-169), so a yolo brainstorm already has network, can read secrets, and can call write-capable
MCP tools. That is the private data + untrusted web content + a way out combination.

Operator decision (2026-10-11): give seedlings the broadest web access, in both modes, shell included. The only
concern is the code surface: no changes to the codebase, a database or anything like that. Writes are Markdown files
only. Broad web search and explore rights, corpus access and skills.

Agent decisions (2026-10-11, yolo) within it:
- Corpora: keep `--strict-mcp-config` with `brainstorm.mcpServers` plus context7, write tools denied. Why: adding a
  corpus is one config line, and Orbit cannot tell which tools of an arbitrary server write. Alternatives: load every
  configured server (rejected: brings write tools such as Drive trash/share); a fixed corpus list (rejected: Orbit
  names no project).
- Credentials: deny reading known credential files. Why: ideation never needs them, and with open network they are the
  one high-value thing to leak. Alternatives: no read limits (rejected: secrets plus open network for no gain); a
  network allowlist (rejected by the operator).

Reverses the yolo spec's "Brainstorm" row (docs/superpowers/specs/2026-10-06-yolo-mode-design.md:80). Security change:
the operator reviews this task's PR personally.

Source: draft D11 of the 2026-10-10 triage brainstorm.

## Unit 9 investigation and route (2026-10-12)

The operator's outcome is achievable, but AC2's proposed enforcement does not supply it on both supported
providers/platforms. `sandboxFilesystem` currently grants the ideas and backlog directories. A `.md` edit hook
judges native edits only; it does not judge Bash output. Keeping those directory grants in yolo would leave shell
writes to new non-Markdown files allowed. No runtime change or criterion rewrite was made in this unit.

Recorded observation: Codex CLI 0.160.1, macOS, scratch HOME and output directories, no model turn. Running
`codex sandbox --permission-profile probe` with `probe.extends=":read-only"` and directory write rules allowed
both a new idea `.md` and a new backlog `.mjs`, while refusing main-checkout and snapshot writes with `EPERM`.
Replacing the directory rules with `*.md` write rules exited 1 before running the command: the parser supports
extension globs for deny access, not write grants. Exact write rules for pre-created regular `.md` files allowed
those files but refused a dynamically named new task `.md` with `EPERM`.

Sources checked on 2026-10-12:
- [Codex permission compiler](https://github.com/openai/codex/blob/main/codex-rs/core/src/config/permissions.rs),
  `compile_read_write_glob_path`: write grants accept exact paths or a trailing `/**` subtree, not `*.md`.
- [Codex permissions](https://developers.openai.com/codex/permissions): extension write globs are not portable
  on Linux, WSL and Windows; deny-read glob expansion is distinct from a write allowlist.
- [Anthropic sandbox runtime](https://github.com/anthropics/sandbox-runtime/blob/main/README.md), Path Syntax
  (Linux): write rules bind literal paths; other write globs are skipped. macOS glob support alone is insufficient.

An independent read-only review confirmed that allowing only pre-created files cannot preserve the current
`backlog_cli new` workflow. Claude Write/Edit behind a `.md` hook can create files with read-only Bash, but Codex
`apply_patch` checks its filesystem policy too. A cross-provider option is an Orbit-owned narrow Markdown writer
outside the read-only shell, exposing fixed-root note/task operations, with canonical-path, symlink, regular-file
and concurrent-write checks. That changes the specified mechanism and needs an explicit exception to AC3's
write-tool denial. Preallocated task slots would instead introduce a cap and placeholder lifecycle.

Agent decision (2026-10-12, yolo): route this task as product/premise, retaining its criteria and TODO status.
Why: the unit brief requires routing a wrong premise instead of rewriting criteria to match the implementation.
Alternatives: directory grants plus an edit hook (do not enforce the shell requirement); Markdown write globs
(unsupported); exact pre-created files (prevent new tasks); a narrow host writer (recommended mechanism for a
revised task, but changes AC2/AC3). Runtime temp storage should also be distinguished from persistent output roots
when specifying the revised write boundary. The existing personal-review requirement remains on the feature PR.

Routing-record validation: `env -u CHAIN_PROVIDER npm test` passed 1526/1526, backlog lint passed and
`git diff --check` passed. AC6 is checked for the suite result; AC1–AC5 remain unchecked and unimplemented.
This validation does not prove the requested access feature. No shell source changed.

## Unit 10 implementation (2026-10-12)

The operator re-dispatched the routed task unchanged, which this unit took as the decision to deliver the outcome
with the mechanism AC2 names (directory grants, the `.md` edit hook, the sandbox kept in yolo), made portable where
the two sandboxes allow and recorded where they do not.

Agent decisions (2026-10-12, yolo):
- Shell `.md` wall: three deny-write glob patterns per writable folder (`markdownOnlyDenies` in ops/brainstorm.mjs:
  `*.*[-a-ce-z0-9_]`, `*.*[-a-ln-z0-9_]d`, `*.*[-a-z0-9_]md`, under `<folder>/**/`), which together match every
  dotted name whose extension is not `md`; the same three strings go to Claude's `denyWrite` and Codex's profile as
  `deny` entries. Why: unit 9 showed `*.md` write grants are unsupported, but deny globs are supported by both
  compilers, and a complement of `.md` is expressible with positive classes (no negated class: Claude Code reads
  `[!d]` as a literal `!` or `d`; seatbelt matches case-insensitively, so classes are lowercase; a trailing `-` in a
  class reads as a range, so it leads). Alternatives: a narrow host writer MCP server (rejected: a new server and an
  exception to AC3's write-tool denial, more to review for the same outcome); exact pre-created files (rejected:
  no new tasks); directory grants alone (rejected: no shell wall at all). Limits, recorded in docs/OPS-MENU.md: a
  dotless name passes (nothing executes or imports one from these folders); Claude Code skips write globs on Linux
  and WSL2 and Codex calls them less portable off macOS, so the folder grants are the wall there.
- Network: no `network` block in the Claude sandbox and `WebFetch(domain:*)` plus `WebSearch` in
  `permissions.allow`. Why: the documented rule pre-allows every host for sandboxed commands as well as every
  fetch, so nothing prompts in either mode; `allowedDomains: ["*"]` is undocumented. Codex: the profile's
  `network.enabled = true` (direct network). Alternatives: a domain allowlist (rejected by the operator).
- Credentials: one list, `CREDENTIAL_FILES` (`~/.claude.json`, `~/.claude/.credentials.json`,
  `~/.codex/auth.json`, `~/.ssh`, `~/.aws`, `~/.config/gh`, `~/.netrc`, `~/**/.env*`), applied as sandbox
  `denyRead`, as `Read(...)` deny rules (the Read tool; a deny rule holds under `--dangerously-skip-permissions`)
  and as Codex `deny` entries with `~/` resolved; `SUPABASE_ACCESS_TOKEN` scrubbed from sandboxed commands. Why:
  the AC names `~/.claude.json`, `.env*` and the Supabase token source; the rest are the usual key files and cost
  nothing. Codex accepted the unbounded `~/**/.env*` deny in 25 ms.
- context7 for Claude: a fixed `{ type: "http", url: "https://mcp.context7.com/mcp" }` entry in `--mcp-config`.
  Why: under `--strict-mcp-config` only the listed servers load, and the user's own context7 entry may carry a key
  that must not reach the command line; the URL is the one `brainstormServers` already accepts for Codex.
- Yolo: Claude keeps the sandbox, `--strict-mcp-config` and `--disallowedTools` and adds only
  `--dangerously-skip-permissions`; Codex's arguments are identical in both modes (no bypass flag). Why: none of
  those walls prompts (sandboxed Bash auto-allows, hosts are pre-allowed, Codex approvals are off), so yolo has
  nothing to remove. The spec row now says so.
- Edit guard order: folder first (on the resolved path), then `.md` on the written and the resolved name.
  Why: a path outside the folders keeps its "outside" message; a `.md` symlink to a non-`.md` file inside them is
  refused.
- Landing: the PR is opened and CI watched, but not merged by this unit. Why: the task records the operator's own
  decision that they review this PR personally (a security change); that is more specific than the yolo landing
  rule and easier to undo. Alternative: auto-merge on green (rejected for that reason).
- Routing: `route --undo` cleared the unit 9 route, since the re-dispatch answered it; owner and stream were left
  as the CLI leaves them.

Recorded observation (2026-10-12, macOS 15, Claude Code 2.1.296, Codex CLI 0.160.1; scratch folders in /tmp and a
job folder, never the real ideas folder or a checkout):
- Claude, one haiku turn each under `--dangerously-skip-permissions` and `--permission-mode default`, `--settings`
  with the writable folder, the three patterns, `denyRead` and a `WebFetch(domain:*)` allow: `t-new.md`,
  `archive/new.md`, a dotless `evil` and `mkdir sub` allowed; `evil.mjs`, `.env` and the main-checkout write
  refused (`Operation not permitted`); `~/.claude.json` and a `.env` unreadable; `curl https://example.com`
  returned 200. A baseline turn without the three patterns allowed `evil.mjs`. The first probe, run inside
  `~/.claude/jobs/...`, refused every write: Claude Code protects that tree on its own, which is why the probe moved.
- seatbelt directly (`sandbox-exec`, the regexes Claude Code's `globToRegex` emits): `t.md`, `T.MD`, `a.b.md`,
  `x-y_z.md` and `x.md~` allowed; `evil.mjs`, `evil.MJS`, `x.pd`, `t.cmd`, `.env`, `.gitkeep`, `x.ab`,
  `t.md.bak`, `x.sh`, `x.tar.gz` refused. `[A-Za-ce-z0-9_-]` failed to compile ("unterminated bracket
  expression") and, without the dash, matched `d` through `D` case-insensitively.
- Codex, `codex sandbox -P probe` on `:read-only` plus the folder as `write`, the three patterns and the credential
  paths as `deny`, `network.enabled = true`: the same verdicts as Claude on every name above, `ls archive` and a read
  of `archive/old.md` allowed, `~/.claude.json` and a `.env` refused, `curl` 200. An earlier variant with the full
  complement (`*[!d]` and friends, no dot required) hid the `archive` directory from `ls`, which is why the patterns
  require a dot.
