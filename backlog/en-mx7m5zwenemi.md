---
id: EN-MX7M5ZWENEMI
title: Codify the PM session playbook, installed-Orbit status lag, conversation-scoped Antigravity plan artifacts, and bare core.hooksPath reads
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on:
  - BF-MX5X08Z9PSOO
  - EN-MX66EQE6WHMF
blocked_reason: null
created: 2026-12-03
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Four deterministic PM and guard behaviours fail before the change and pass after it: (1) `judgeGit` in `plugin/lib/rule-guard.mjs` allows read-only single-key `git config` queries of `core.hooksPath` (`git config core.hooksPath`, `git config --local --show-origin core.hooksPath`, `git config --get core.hooksPath`) and `-l`/`--list` while failing closed on any second positional value (`git config core.hooksPath /tmp/evil`, `git config --show-origin core.hooksPath /tmp/evil`), any write/edit/file flag (`--unset`, `--unset-all`, `--replace-all`, `--add`, `--remove-section`, `--rename-section`, `-e`, `--edit`, `-f`, `--file`, `--blob`), or `git -c core.hooksPath=...`; (2) `plugin/antigravity/orbit/hooks/pre-tool.mjs` passes `input.conversationId` into `judgePm` (`plugin/lib/pm-guard.mjs`), which allows top-level `.md` writes strictly inside `<home>/.gemini/antigravity-cli/brain/<conversationId>/<file>.md` for a valid UUID `conversationId` while refusing non-UUID/absent `conversationId`, other conversations' `brain/<other-uuid>/` folders, nested paths (`.system_generated/`, `scratch/`), non-`.md` files, and symlinks resolving outside `brain/<conversationId>`; (3) `collectPmSnapshot` (`lib/pm-snapshot.mjs`) reads cached installed-Orbit lag via `installedBehind({ cachedOnly: true })` (zero subprocesses, zero network) into `orbitUpdate` and adds a `medium` `needsYou` advisory when `behind > 0`, rendered in `renderPmStatus` and `renderProjectPulse`; and (4) `renderPmBrief` (`ops/pm_brief.mjs`) includes the `orbit-pm/SKILL.md` path fallback alongside pushed workflow rules (`--plan -`, post-drain `REPORT.md` multiplier audit, 3-bucket warning triage, and single-line `<=120`-char operator commands without heredocs), while `plugin/skills/orbit-pm/SKILL.md` keeps portable frontmatter and delegates task-authoring schema rules to `orbit-mint/SKILL.md`."
    check:
      command: node --test tests/rule-guard.test.mjs tests/pm-guard.test.mjs tests/pm-snapshot.test.mjs tests/pm-launch.test.mjs tests/orbit-skills.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "`docs/research/pm-session-playbook.md` documents the receipt-backed PM session analysis and four-layer placement (`RS-MX5W0IM196U1`), `docs/PM.md` links to `docs/research/pm-session-playbook.md` and documents `orbitUpdate` and per-conversation Antigravity plan-artifact support, a changelog fragment in `changelog.d/` summarises the adopter-visible changes, and `tests/operator-docs.test.mjs` and `tests/scan.test.mjs` pass."
    check:
      command: test -s docs/research/pm-session-playbook.md && grep -q "pm-session-playbook.md" docs/PM.md && node --test tests/operator-docs.test.mjs tests/scan.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: ops/pm_brief.mjs
    - kind: path
      ref: plugin/skills/orbit-pm/SKILL.md
    - kind: path
      ref: plugin/skills/orbit-mint/SKILL.md
      from: EN-MX66EQE6WHMF
    - kind: path
      ref: lib/pm-snapshot.mjs
      from: BF-MX5X08Z9PSOO
    - kind: path
      ref: plugin/lib/installed-behind.mjs
    - kind: path
      ref: plugin/lib/pm-guard.mjs
    - kind: path
      ref: plugin/antigravity/orbit/hooks/pre-tool.mjs
    - kind: path
      ref: plugin/lib/rule-guard.mjs
    - kind: doc
      ref: docs/PM.md
      from: EN-MX66EQE6WHMF
    - kind: doc
      ref: docs/research/skills-and-roles.md
  outputs:
    - kind: path
      ref: ops/pm_brief.mjs
      ac:
        - AC1
    - kind: path
      ref: plugin/skills/orbit-pm/SKILL.md
      ac:
        - AC1
    - kind: path
      ref: lib/pm-snapshot.mjs
      ac:
        - AC1
    - kind: path
      ref: plugin/lib/pm-guard.mjs
      ac:
        - AC1
    - kind: path
      ref: plugin/antigravity/orbit/hooks/pre-tool.mjs
      ac:
        - AC1
    - kind: path
      ref: plugin/lib/rule-guard.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/research/pm-session-playbook.md
      ac:
        - AC2
    - kind: doc
      ref: docs/PM.md
      ac:
        - AC2
  effects:
    writes:
      - docs/research/pm-session-playbook.md
      - docs/PM.md
      - ops/pm_brief.mjs
      - plugin/skills/orbit-pm/SKILL.md
      - lib/pm-snapshot.mjs
      - plugin/lib/pm-guard.mjs
      - plugin/antigravity/orbit/hooks/pre-tool.mjs
      - plugin/lib/rule-guard.mjs
      - tests/rule-guard.test.mjs
      - tests/pm-guard.test.mjs
      - tests/pm-snapshot.test.mjs
      - tests/pm-launch.test.mjs
    changes:
      - ops-view
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.202636, session: adec8eb1-8d87-4cb7-8868-a1f0995695f4, usage: { input: 138, cache_creation: 177756, cache_read: 9518381, output: 43818 }, context_pct: 19 }
---

Codify the operating practices from the 2026-12-02 multi-wave PM session alongside two guard fixes and cached installed-Orbit lag visibility, incorporating all 8 accepted findings (`F1`-`F8`) from the cross-family Codex Socrates review.

## Components
1. **Receipt-backed playbook & docs (`docs/research/pm-session-playbook.md`, `docs/PM.md`, `changelog.d/<id>.md`):**
   - Write an observational design & evidence note (generalised cleanly for `tests/scan.test.mjs`) mapping PM session responsibilities across Orbit's four delivery layers (`docs/research/skills-and-roles.md`): enforced hooks/T0 state, pushed `pm_brief.mjs` rules, procedural `orbit-pm/SKILL.md`, and docs.
   - Ground session claims strictly in verifiable repository PR/run receipts and denominators (distinguishing observed ergonomics from paired trials, noting `$2`/`10m` in `ops/pm_mint.mjs` are caps rather than measured spend, and pointing brief efficacy measurement to `EN-MX66ER4C38QS`'s passive `skill_loads`/`brief_digest` telemetry).
2. **Opening brief & `orbit-pm` skill (`ops/pm_brief.mjs`, `plugin/skills/orbit-pm/SKILL.md`):**
   - Add a file-path fallback to `<orbitHome>/plugin/skills/orbit-pm/SKILL.md` in `renderPmBrief` alongside `Skill`, push concise rules for localize-first `orbit pm mint --plan -` (stdin JSON), post-drain `.orbit/drain/<id>/REPORT.md` multiplier audits, 3-bucket warning triage, and zero-bounce single-line (`<=120`-char, no-heredoc, no-`\\`) operator-facing commands.
   - Update `plugin/skills/orbit-pm/SKILL.md` (keeping portable `name` + `description` frontmatter, replacing the `<<'EOF'` heredoc with piped stdin JSON, and delegating task-schema rules to `$ORBIT_HOME/plugin/skills/orbit-mint/SKILL.md` rather than duplicating a schema checklist).
3. **Cached installed-Orbit lag on `orbit pm status` (`lib/pm-snapshot.mjs`):**
   - Call `installedBehind({ cachedOnly: true, home, env, now })` (`plugin/lib/installed-behind.mjs`) in `collectPmSnapshot` (zero subprocesses, zero network, `ops/version.mjs` eligibility preserved) to populate `orbitUpdate` and raise a `medium` `needsYou` advisory in `renderPmStatus` and `renderProjectPulse` whenever `behind > 0`.
4. **Hardened guard fixes (`plugin/lib/pm-guard.mjs`, `plugin/antigravity/orbit/hooks/pre-tool.mjs`, `plugin/lib/rule-guard.mjs`):**
   - Pass `input.conversationId` from `pre-tool.mjs` into `judgePm` and allow top-level `.md` writes strictly inside `<home>/.gemini/antigravity-cli/brain/<conversationId>/<file>.md` when `conversationId` is a valid UUID (refusing absent/invalid UUIDs, other conversations' folders, `.system_generated/**`, `scratch/**`, non-`.md` files, and escaping symlinks).
   - In `judgeGit` (`plugin/lib/rule-guard.mjs`), allow `git config` queries mentioning `core.hooksPath` only when `-l`/`--list` is used with safe flags or when every `-*` flag is in the safe read/scope allowlist (`--get`, `--get-all`, `--local`, `--worktree`, `--global`, `--system`, `--includes`, `--no-includes`, `--show-origin`, `--show-scope`, `-z`, `--null`) AND `pos.length === 1` (`/^core\.hookspath$/i`), refusing all write/file flags and multi-positional calls with adversarial tests.

## Agent decisions

- Agent decision (2026-12-04, yolo): `--get-regexp` stays in the `git config` read allowlist beside the task's list, and the newer `git config get core.hooksPath` form is allowed under the same one-key rule. Why: the old guard already allowed `--get-regexp`, a read, so dropping it would refuse a harmless query that worked before; `get` is read-only by definition. Alternatives: the task's exact list only (rejected: regresses a working read); allow any `git config` subcommand word as positional zero (rejected: `set` and `unset` are writes).
- Agent decision (2026-12-04, yolo): the PM guard also refuses a `brain/<conversationId>/` folder that is itself a symlink. Why: otherwise a symlinked conversation folder would let a PM session write `.md` files anywhere it points, such as a repository's source tree. Alternatives: compare only the resolved parent (rejected: follows the folder symlink out); refuse any symlink anywhere under the home path (rejected: breaks temporary folders on macOS, where `/var` is a symlink).
- Agent decision (2026-12-04, yolo): the Project Pulse always shows the installed-Orbit advisory, appending it when four other Needs you items fill the line. Why: the criterion requires the advisory in `renderProjectPulse`, and a stale toolchain explains other odd behaviour. Alternatives: sort Needs you by urgency (rejected: a `medium` item would still fall off); a separate Pulse line (rejected: shows it twice when there are fewer than four items).
- Agent decision (2026-12-04, yolo): `docs/PM.md` links the playbook note, and `docs/README.md` is left unchanged. Why: the task's declared write set excludes `docs/README.md`, the operator-docs test does not require a research index entry, and PM.md is where a reader looks. Alternatives: also index it in docs/README.md (rejected: outside the declared write set drains plan around); link it from skills-and-roles.md (rejected: also outside the write set).
