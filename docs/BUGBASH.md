# Bugbash

[Documentation index](README.md)

Orbit's bugbash turns systematic bug hunting, open-BF re-triage, cross-provider reproducer verification, and bounded multi-rung fixing into one control-plane workflow. The method and evidence behind it live in [the bugbash method write-up](research/bugbash-method.md).

Currently shipped:

- `packs/bughunt.md` and `plugin/skills/bughunt/SKILL.md` (hunter pack and portable cross-harness skill)
- `ops/bugbash_format.mjs` (pure plan parser, validator, and `validate` CLI)

The hunt launcher (`orbit bugbash hunt`), runtime browser and CLI/API sources, cross-check and approval gate (`orbit bugbash approve`), bash drain escalation policy, and Ops entry are tracked as subsequent tasks in the bugbash initiative.

## Pack and skill

`packs/bughunt.md` pins the ten rules from [the bugbash method write-up](research/bugbash-method.md) and adds five guidance items ([PACKS.md](PACKS.md)). `plugin/skills/bughunt/SKILL.md` loads that pack and walks a hunter through:

1. Keeping hunter boundaries (read-only over the repository, backlog, databases, and credentials; writing only inside the hunt run folder with non-Markdown files restricted to `reproducers/` and `evidence/`; running no state-writing Orbit commands such as `orbit einstein scan`).
2. Hunting the four v1 sources: static repository scan (`static`), records and signals plus open-BF re-triage (`records`, `open-bf`), runtime browser on a local or declared-staging web app (`browser`), and runtime CLI/API probing (`cli-api`).
3. Triaging each finding with an authoritative `expectationSource`, an offline reproducer under `reproducers/` for `kind: bugfix` (or `kind: investigation` when live-only, ambiguous, non-deterministic, or architectural), separate `severity` and `confidence`, root-cause `cluster`, and `dedupe` against open and closed tasks.
4. Writing and validating `PLAN.md`.

`bughunt` is strictly for hunters. Fix workers dispatched to resolve minted bugbash tasks keep `packs/implement-bugfix.md` and `plugin/skills/systematic-debugging/SKILL.md`. `orbit update` and `install.sh` sync `plugin/skills/bughunt/` across `~/.agents/skills/` and existing Codex and Antigravity Router worker homes (`~/.orbit/router/workers/{openai,google,google-sub}/.agents/skills/`, plus `.gemini/config/skills.json`).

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
