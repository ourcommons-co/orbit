---
id: T-MW1RBMCMXLC3
title: Number Orbit's versions, tagged by CI on green main, with a soak and revocation
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
tags: [ci]
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit version` prints a `YYYY.MM.DD-N` version and commit in a tagged checkout and says untagged otherwise. A version is eligible only when checks were green, age is at least the soak, it is not revoked and it is not reverted; unreadable facts mean not eligible."
    check:
      command: "node --test tests/orbit-versions.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A workflow on `main` cuts the version tag only after the required checks pass, macOS included."
    check:
      command: "grep -rlq 'YYYY.MM.DD\\|%Y.%m.%d' .github/workflows"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "The docs describe versions, the soak, what the soak does not prove, and `orbit version revoke`; a changelog fragment carries the line for [Unreleased] (`orbit changelog compile` folds it in)."
    check:
      command: "grep -q 'orbit version revoke' docs/OPS-MENU.md && grep -rq 'orbit version revoke' CHANGELOG.md changelog.d"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.27646, session: 4af74b3f-5a60-4179-8e83-bb239bcc5c1d, usage: { input: 34, cache_creation: 129557, cache_read: 1506139, output: 46932 }, context_pct: 14.6 }
---

Orbit has no version: `package.json` has no `version`, `orbit version` prints the commit (bin/orbit:28), the repository has one unrelated tag, and CHANGELOG.md has only `[Unreleased]`. Automatic UPDATE needs a name for its notice and for last-good, and something other than main's head to move to.

A CI job on `main` tags a commit `YYYY.MM.DD-N` only once that commit's checks are green, macOS included. `orbit version` prints the version and the commit. A pure module answers whether a version is eligible.

Socrates: a date and a soak are choices, not safety evidence, so define them. A version is eligible when its checks were green, its age is at least the soak (`update.soak`, default one hour), it is not revoked, and no newer commit on `main` reverts it. Revocation is a recorded act, `orbit version revoke <version>`, shared through the remote. What a soak observes: only those signals, nothing about how the code behaves. Say so in the docs.

Open for the implementer: whether a tag ruleset can restrict version tags to CI; if it needs the operator in repository settings, route that to them. Adopter-visible: add a CHANGELOG line.

Tests that prove it: tests/orbit-versions.test.mjs, the module over hand-built version records (too young, revoked, red, reverted, eligible, unreadable meaning not eligible) and `orbit version` as a child process on a scratch repository with a temporary HOME.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): UPDATE runs automatically when it is safe to do so; a notification is given when it has updated; Orbit gains version numbering. Considered: guard changes wait for a press, arm-then-wait, fully automatic, stay manual. What "safe" covers is still open.
- Agent decision (2026-11-04, yolo): Versions are date-based with a daily counter (`2026.11.04-3`), tagged by CI only on a `main` commit whose checks are green including macOS; default soak one hour, configurable; UPDATE moves between versions rather than following `main`'s head. Why: Orbit ships continuously and the notice and last-good need a name. Alternatives: semver (rejected: no release moment to give it meaning); following head with a soak (rejected: no name for the notice or last-good, and nothing to revoke).

Implementation decisions:

- Agent decision (2026-11-06, yolo): Tag from a separate `workflow_run` workflow, `.github/workflows/version.yml`. Why: the green-base gates read the test run's conclusion, so a failed tag step there would read as a red main and stall units. Alternatives: a job in test.yml (rejected: its failure turns main's run red); a scheduled scan of main (rejected: delay with no gain, and it would still read the same run facts).
- Agent decision (2026-11-06, yolo): A revocation is an annotated `revoked/<version>` tag pushed to origin. Why: it records who, when and why, works without a pull request when something is on fire, and every machine reads it by fetch. Alternatives: a file committed on main (rejected: an emergency would wait for a full CI run); a GitHub release or issue (rejected: needs gh and a token on every reader).
- Agent decision (2026-11-06, yolo): A version counts as reverted when a later main commit reverts it or any commit it contains. Why: such a version still holds code main took back. Alternatives: only a revert naming the version's own commit (rejected: a revert of the pull request's inner commit would miss it); only commits since the previous version (rejected: older versions holding the code would stay eligible).
- Agent decision (2026-11-06, yolo): `update.soak` is read from the Orbit checkout's own `.orbit/config.json`, as `<n>m|h|d`. Why: updating Orbit is a machine matter, not any open project's, and a later `orbit update` caller has no project. Alternatives: the current project's config (rejected: the answer would change with the directory); seconds as a number (rejected: unreadable next to `--since 7d`).
- Agent decision (2026-11-06, yolo): Add `orbit version eligible <version>`, a command the brief did not name. Why: it is the only path joining git's facts to the module, and T-MW4MLK1JAY23 builds on `readRecord`. Alternatives: the pure module alone (rejected: revocations and reverts would be read by nothing); folding eligibility into bare `orbit version` (rejected: it would add a fetch to a command that works offline).
- Agent decision (2026-11-06, yolo): The tag ruleset is left to the operator as found work, unminted. Why: reports say the default GITHUB_TOKEN cannot be a ruleset bypass actor, so restricting creation needs a GitHub App or token only the operator can provide, and the drain's terms mint only what the initiative needs. Alternatives: routing this task (rejected: everything else lands without it); minting an operator-owned task (rejected: it would hold the drain open as blocked).
- Agent decision (2026-11-06, yolo): AC3 now accepts the line in a changelog fragment, before or after a compile. Why: T-MW4MLJD5LE74 landed after this task was minted, and CI refuses any line in [Unreleased] but a fold of fragments already on the base, so a pull request cannot add its own line there. Alternatives: a second pull request to compile afterwards (rejected: the closing pull request would still fail the old check); naming the command elsewhere in CHANGELOG.md to satisfy the grep (rejected: it passes the check without meeting the criterion).
