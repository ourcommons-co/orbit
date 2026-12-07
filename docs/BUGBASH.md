# Bugbash

[Documentation index](README.md)

Orbit's bugbash turns systematic bug hunting, open-BF re-triage, cross-provider reproducer verification, and bounded multi-rung fixing into one control-plane workflow. The method and evidence behind it live in [the bugbash method write-up](research/bugbash-method.md).

Currently shipped:

- `packs/bughunt.md` and `plugin/skills/bughunt/SKILL.md` (hunter pack and portable cross-harness skill)
- `ops/bugbash_format.mjs` (pure plan parser, validator, and `validate` CLI)
- `orbit bugbash hunt` (`ops/bugbash.mjs`, `ops/bugbash_brief.mjs`): the hunt over the static, records and open-BF sources ([Hunt](#hunt))

The runtime browser and CLI/API sources, cross-check and approval gate (`orbit bugbash approve`), bash drain escalation policy, and Ops entry are tracked as subsequent tasks in the bugbash initiative.

## Pack and skill

`packs/bughunt.md` pins the ten rules from [the bugbash method write-up](research/bugbash-method.md) and adds five guidance items ([PACKS.md](PACKS.md)). `plugin/skills/bughunt/SKILL.md` loads that pack and walks a hunter through:

1. Keeping hunter boundaries (read-only over the repository, backlog, databases, and credentials; writing only inside the hunt run folder with non-Markdown files restricted to `reproducers/` and `evidence/`; running no state-writing Orbit commands such as `orbit einstein scan`).
2. Hunting the four v1 sources: static repository scan (`static`), records and signals plus open-BF re-triage (`records`, `open-bf`), runtime browser on a local or declared-staging web app (`browser`), and runtime CLI/API probing (`cli-api`).
3. Triaging each finding with an authoritative `expectationSource`, an offline reproducer under `reproducers/` for `kind: bugfix` (or `kind: investigation` when live-only, ambiguous, non-deterministic, or architectural), separate `severity` and `confidence`, root-cause `cluster`, and `dedupe` against open and closed tasks.
4. Writing and validating `PLAN.md`.

`bughunt` is strictly for hunters. Fix workers dispatched to resolve minted bugbash tasks keep `packs/implement-bugfix.md` and `plugin/skills/systematic-debugging/SKILL.md`. `orbit update` and `install.sh` sync `plugin/skills/bughunt/` across `~/.agents/skills/` and existing Codex and Antigravity Router worker homes (`~/.orbit/router/workers/{openai,google,google-sub}/.agents/skills/`, plus `.gemini/config/skills.json`).

## Hunt

```sh
orbit bugbash hunt [--focus <area>] [--since <ref>] [--provider claude|codex] [--dry-run]
```

Run it in an adopted project, on demand (no schedule in v1). It starts one headless hunter, Claude or Codex, which loads the bughunt skill and pack and writes notes (FINDINGS.md and others), reproducers and a proposed `PLAN.md` in a run folder of its own. The host then validates the plan and records the run. The hunt mints nothing, and the hunter edits nothing outside its run folder. The operator approves a plan as a whole, dropping or editing items, before any task is minted (a later task, `orbit bugbash approve`).

| Flag | Meaning |
| --- | --- |
| `--focus <area>` | An area to hunt first (a path, a subsystem): one line, at most 200 characters. It names the run folder and becomes the ledger's `focus`. |
| `--since <ref>` | Hunt the changes since a git ref first. The ref must name a commit in the main checkout; the inventory lists the files changed from it to `HEAD` (at most 500). The ledger's `focus` reads `since <ref>`, after the area when both are given. |
| `--provider claude\|codex` | The hunter. Default: the project's `einstein.provider`. |
| `--dry-run` | Prints `{ provider, runDir, session, cwd, argv, sources, skipped, focus }` as JSON and starts nothing: no run folder, no ledger row, no lock and no records gather. |

The hunt reuses Einstein's launcher and caps ([EINSTEIN.md](EINSTEIN.md)): `einstein.budgetUsd` for Claude, `einstein.agentMinutes` for Codex, `orbit chain headroom` before the run. It refuses to start while another hunt is live in the same project (`<state>/bugbash/live.lock`).

### Sources

This hunt implements three of the v1 sources. `browser` and `cli-api` are a later task, and the brief tells the hunter to report them as skipped in `## Coverage`.

- **`static`:** the repository at `HEAD`, read-only, starting from `--since` or `--focus`.
- **`records`:** the host runs Einstein's scanners itself (`gather` and `scan` in `ops/einstein_scan.mjs`: merged pull requests with their `## CI attempts`, drain attempts, gate decisions, land records and plans). It writes the result to `<runDir>/evidence/candidates.json`, which the plan's `recordsSnapshot` must cite. It writes no Einstein state. If the records cannot be gathered (for example `gh pr list` fails), `records` is dropped from the run's sources and listed as skipped with the reason. It is never read as zero findings.
- **`open-bf`:** on Orbit's built-in backlog, the host reads every BF task (another backlog CLI, or none, skips this source with the reason). An open, agent-owned `TODO` BF is a candidate to re-check. These are listed but excluded, with their reason:
  - `DEFERRED` or `BLOCKED` tasks (with the `blocked_reason`);
  - `IN_PROGRESS` or `IN_REVIEW` tasks;
  - operator-owned tasks (`owner` equal to `backlog.operator`);
  - tasks routed to the operator;
  - tasks with a `waits_for`.

  The operator may still include an excluded task at approval. Closed BF tasks (the newest 500) are listed for dedupe. A `TODO` task held by a live session or open pull request is not detected (that needs the hand-out rule's worktree scan); the hunter re-checks it like any other.

The host writes this inventory to `<runDir>/INVENTORY.md`: a summary, plus the whole inventory in one fenced `json` block. The same summary is part of the hunter's brief (`<runDir>/BRIEF.md`).

### Sandbox

The hunter runs in the Einstein/seedling sandbox ([OPS-MENU.md](OPS-MENU.md), "SEEDLING"; the header of `ops/brainstorm.mjs`):

- The main checkout, every worktree and the project directory are read-only.
- Credential files are denied to reads, and credential variables are scrubbed.
- The run folder is the only writable path.
- MCP servers are limited to the project's `brainstorm.mcpServers`, Orbit's read-only GitHub door and context7. There is no Socrates server: the cross-check is a later step. Claude runs under `--strict-mcp-config`. On Codex, the seedling's preflight (`codexPreflight`) refuses the launch before any model turn if Codex would start a server outside that list, or run under any other policy.

Inside the run folder:

- **Directly in `<runDir>`:** Markdown only. The Markdown-only patterns (`markdownOnlyDenies(runDir, { except })`) cover files directly in the run folder and in every first-level folder except `reproducers/` and `evidence/`. Those other folders are matched by `segmentsBeside`, a set of globs that match any folder name but the two.
- **`<runDir>/reproducers/` and `<runDir>/evidence/`:** any file, written directly in the folder by the sandboxed shell (a here-document, a command's redirected output). On Codex, a file one level deeper is allowed too.
- **Claude's Edit and Write tools:** Markdown directly in the run folder only. They run outside the OS sandbox, and the shell could swap an open folder for a link to elsewhere (BF-MW3DJJAYOZQ9). So `edit-guard` refuses them there and names the shell as the way (`--open`).
- **Claude's Edit deny rules:** Claude Code also gives these rules to its sandbox. They therefore leave the two open folders out, one level deep, and deny every other sub-folder.
- **Claude's permission check:** a hunt never passes Claude `--dangerously-skip-permissions`, even in yolo, so the check stays on. It resolves a folder swapped for a link to a path no allow rule covers.

Seedling and Einstein sandboxes are unchanged: their whole run folder stays Markdown-only. `tests/bugbash-hunt.test.mjs` checks these walls in the real Claude and Codex sandboxes where they can start (macOS). Limits:

- A first-level folder name whose distinguishing character is not a lower-case letter, digit, `-`, `_` or `.` (macOS matches case-insensitively) is not covered by the Markdown-only patterns. Neither is a file name with no dot. Such a file grants nothing the open folders do not.
- On Linux, Claude Code skips write globs, so there only the edit guard and the folder grants hold.

### Plan validation and the ledger

When the hunter exits, the host reads `<runDir>/PLAN.md` with `parsePlan` and `validatePlan`. It also checks that the plan describes this run:

- its `run` and `hunter`;
- only the sources this run hunted, in the front matter and on each finding;
- only open-BF candidates from the inventory;
- every `crossCheck` left `null` for the other provider;
- `recordsSnapshot` citing the host's snapshot, unchanged since the host wrote it (SHA-256).

Each run that gets past the lock appends one row to `<state>/bugbash/runs.jsonl` (`<state>` is `ORBIT_STATE_DIR` or the main checkout's `.orbit`) and prints it on stdout:

```json
{ "id": "2026-12-08-static-records-1a2b3c4d", "started": "…", "sources": ["static", "records", "open-bf"], "focus": null, "provider": "claude", "cost_usd": 0.25, "findings": 1, "outcome": "plan" }
```

| Outcome | When | Exit |
| --- | --- | --- |
| `plan` | a valid plan with findings | 0 |
| `none` | a valid plan with `No findings` | 0 |
| `invalid` | `PLAN.md` missing, unparseable, failing validation or not this run's; `reasons` lists every reason, and the outcome line names them, so it never reads as an empty run | 1 |
| `failed` | the hunter exited non-zero, a preflight refused the launch (an unknown MCP server, a replaced Codex policy), or another error; `reason` says which | 1 |
| `capped` | the Claude budget, the Codex time limit, an interrupt, or blocked headroom (where Einstein records `skipped`: the hunt has no `skipped` outcome) | 1 |

`cost_usd` is Claude's reported cost, or `null` (Codex, or unknown). A refusal before the lock (a bad flag or `--since` ref: exit 64; another live hunt: exit 1) records no row. Progress and a one-line outcome go to stderr.

## Plan format

`ops/bugbash_format.mjs` exports `parsePlan(markdown)`, `validatePlan(plan, { now })`, and `formatPlan(plan)`, and exposes a CLI validator:

```sh
node ops/bugbash_format.mjs validate <PLAN.md> [--json]
```

`validate` exits `0` when the plan is valid and `1` otherwise, printing every parse or validation failure on stderr (or `{ ok, errors }` JSON with `--json`). `validatePlan` is pure and reads no machine state; approval-time checks against paid `remaining_usd` (`lib/router/budget.mjs`), current profile readiness, and on-disk reproducer digests run later at approval.

### Document layout

A `PLAN.md` file begins with YAML front matter (`--- ... ---`), followed by:

- `## Summary` (optional): a one-sitting review table (`id | kind | severity | confidence | cluster | source/task | crossCheck | title | points`) sorted by `severity`, `cluster`, and `confidence`.
- `## Coverage` (required, non-empty): records `HEAD`, observation timestamp, `recordsSnapshot` age, scanned sources, and any skipped or unreadable sources with reasons.
- `## Findings` (required): either one fenced `yaml` code block holding the list of findings (with no surrounding prose) or the exact line `No findings`.
- `## Excluded` (required, non-empty): lists excluded `DEFERRED`, `BLOCKED`, operator-owned, active `IN_PROGRESS`/`IN_REVIEW`, and non-reproducing `TODO` open BFs, `duplicate-drop` items, and cross-check-excluded findings with reasons (or `None.`), optionally as a fenced `yaml` list.

### Front matter fields

| Field | Contract |
| --- | --- |
| `run` | Non-empty run identifier string without path separators or `..`. |
| `focus` | Non-empty `--focus` or `--since` scope string, or `null`. |
| `sources` | Non-empty list of distinct slugs from `static`, `records`, `browser`, `cli-api`, `open-bf`. |
| `hunter` | Harness that ran the hunt: `claude` or `codex`. |
| `recordsSnapshot` | `{ path, scanned_at }` (`path` non-empty, `scanned_at` valid ISO-8601 date or timestamp) for the host-provided `candidates.json`, or `null` when `records` was skipped (refused if `sources` includes `records`). |
| `policy.maxAttempts` | Positive integer with `1 <= maxAttempts <= policy.ladder.length`. |
| `policy.ladder` | Non-empty ordered list of Router profile ids; every id must exist in `PROFILES` and be absent from `RETIRED_PROFILES` in `lib/router/profiles.mjs` ([ROUTER.md](ROUTER.md)). |
| `policy.rungReserveUsd` | Mapping from every id in `policy.ladder` to a positive finite list-price dollar reservation. |
| `policy.budgetUsdPerBug` | Positive finite list-price dollars; must be at least the largest `rungReserveUsd` entry and at most `policy.budgetUsdPerBash`. |
| `policy.budgetUsdPerBash` | Positive finite list-price dollars. At approval, if any rung runs on paid auth, this is bounded by the machine's paid `remaining_usd` in `lib/router/budget.mjs`. |
| `policy.exceptionExpires` | Valid ISO-8601 date or timestamp in the future (defaults to 7 days from approval, capped at 30 days). |

### Finding fields

| Field | Contract |
| --- | --- |
| `id` | Unique non-empty finding id across `findings` (for example, `F1`). |
| `title` | Non-empty defect title. |
| `source` | One of `static`, `records`, `browser`, `cli-api`, `open-bf`. |
| `task` | Existing backlog `BF` id string when `source` is `open-bf`; `null` otherwise. |
| `kind` | `bugfix` or `investigation`. |
| `expected` | Non-empty description of expected behaviour. |
| `actual` | Non-empty description of observed actual behaviour. |
| `expectationSource` | Required non-empty authoritative citation for `kind: bugfix`; non-empty string (such as `"ambiguous — <reason>"`) or `null` for `kind: investigation`. |
| `reproducer` | `{ path, command, sha256 }` where `path` is a relative path under `reproducers/` without `..`, `command` is a non-empty command, and `sha256` is a 64-character lowercase hex digest. Required for `kind: bugfix`; `null` or object for `kind: investigation`. |
| `crossCheck` | `null` before cross-check, or `{ provider, verdict, expectation, reason }` where `provider` is `claude` or `codex` and differs from `hunter`, `verdict` is `confirm`, `refute`, or `unclear`, `expectation` is `supported`, `unsupported`, or `unclear`, and `reason` is non-empty. |
| `severity` | Technical defect class: `critical`, `high`, `medium`, or `low` (kept separate from impact and urgency). |
| `confidence` | Verification strength: `high`, `medium`, or `low`. |
| `points` | Positive integer size estimate. |
| `cluster` | Non-empty kebab-case slug grouping findings by suspected root cause. |
| `dedupe` | `{ matches, verdict }` where `matches` is a list of inspected task or finding ids (may be empty) and `verdict` is `new`, `existing-open-bf`, `duplicate-drop`, or `regression-of-archived`. |

### Example PLAN.md

````markdown
---
run: 2026-12-08-static-a1b2c3d4
focus: ops/example.mjs
sources:
  - static
  - records
hunter: claude
recordsSnapshot:
  path: .orbit/einstein/candidates.json
  scanned_at: 2026-12-08T00:00:00.000Z
policy:
  maxAttempts: 4
  ladder:
    - hydrogen-sub-xhigh
    - opus-high
    - neon-sub-xhigh
    - astra-high
  rungReserveUsd:
    hydrogen-sub-xhigh: 10
    opus-high: 10
    neon-sub-xhigh: 10
    astra-high: 10
  budgetUsdPerBug: 30
  budgetUsdPerBash: 60
  exceptionExpires: 2026-12-15T00:00:00.000Z
---

# Bugbash plan: 2026-12-08-static-a1b2c3d4

## Coverage

Scanned `static` and `records` at `HEAD` abc1234 (snapshot age 5m). Skipped `browser` and `cli-api` (no runtime target configured).

## Findings

```yaml
- id: F1
  title: Null config throws unhandled TypeError
  source: static
  task: null
  kind: bugfix
  expected: Explicit error naming the missing config path
  actual: Throws TypeError reading properties of null
  expectationSource: docs/CONFIG.md#validation
  reproducer:
    path: reproducers/null-config.test.mjs
    command: node --test reproducers/null-config.test.mjs
    sha256: 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
  crossCheck: null
  severity: high
  confidence: high
  points: 2
  cluster: config-null-guard
  dedupe:
    matches: []
    verdict: new
```

## Excluded

None.
````
