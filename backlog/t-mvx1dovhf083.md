---
id: T-MVX1DOVHF083
title: Investigate Entire as a forge layer beside GitHub for Orbit's CI cost and delay
type: RS
status: WONTFIX
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review item: docs/research/entire-forge.md exists with the sections '## What Entire is', '## Local trial', '## Against Orbit's CI', '## Recommendation' and '## Repository claim checks'; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/entire-forge.md; test -f $f && for s in 'What Entire is' 'Local trial' \"Against Orbit's CI\" 'Recommendation' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "'## What Entire is' pins what was read: the entireio/cli repository with its commit or release tag, docs.entire.com, and the date. It says which of Entire's features are stable and which are preview (Trails, checkpoints and the Entire-Checkpoint commit trailer, Continuous Memory, Dispatches, the Continuous Integration integrations with Buildkite and Depot), and how the GitHub mirror works: GitHub stays the source of truth, and branch protection and required checks still apply. Every feature claim cites the page or source file it came from."
    check:
      command: "f=docs/research/entire-forge.md; grep -q 'entireio/cli' $f && grep -q 'docs.entire.com' $f && grep -qE 'v[0-9]+\\.[0-9]+\\.[0-9]+' $f && for w in Trails Checkpoint Buildkite Depot mirror preview; do grep -qi \"$w\" $f || exit 1; done"
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: "'## Local trial' records a hands-on run on this machine only: the CLI installed, its `entire --version` output, `entire enable` in a throwaway git repository outside every Orbit checkout and worktree, with one agent session captured and its checkpoint linked to a commit. It shows what the checkpoint stores and where (the refs or files git holds), and says plainly that no GitHub App was installed and nothing was pushed. Afterwards the throwaway repository is deleted and the CLI uninstalled or left as the record says."
    check:
      command: "f=docs/research/entire-forge.md; grep -q 'entire --version' $f && grep -q 'entire enable' $f && grep -qi 'no GitHub App' $f && grep -qi 'nothing was pushed' $f"
      expected_exit: 0
  - id: AC4
    covers: docs-accurate
    text: "'## Against Orbit's CI' scores Entire against what Orbit's CI costs today, read from .github/workflows/test.yml (the required ci-ok aggregate, the three Ubuntu shards from tests/helpers/ci-shard.mjs, the bounded macOS trial, a push cancelling a superseded run) and .github/workflows/design-map-pr.yml, and against the Actions spending-limit stop that kept PR #1000's ci-ok from starting in late October 2026. For each cost (minutes, wall-clock wait, re-runs, agent-generated git traffic) it says whether Entire removes it, moves it (to Buildkite or Depot), or leaves it, with the evidence. It cites at least three design-map entries by full code from the routed domains (process-and-delivery, architecture-and-boundaries, testing-and-verification) found with `orbit design-map search --map all --hybrid --rerank`."
    check:
      command: "f=docs/research/entire-forge.md; for p in .github/workflows/test.yml .github/workflows/design-map-pr.yml tests/helpers/ci-shard.mjs; do test -f $p && grep -q \"$p\" $f || exit 1; done && grep -q 'ci-ok' $f && test \"$(grep -oE '\\b[A-Z][A-Z0-9]{1,7}-(S?[0-9]+[A-Z]?)-[A-Z0-9_]+\\b' $f | sort -u | wc -l)\" -ge 3"
      expected_exit: 0
  - id: AC5
    covers: docs-accurate
    text: "'## Recommendation' opens with exactly one of 'Adopt', 'Trial' or 'Reject', then the decision rule and evidence behind it. A Trial or Adopt names the next step as a follow-up task, minted in this pull request as found work (listed under 'Found work' in the PR body), and says what the operator must do that an agent may not (installing the Entire GitHub App on the organisation, any billing). Every proposed Orbit change is marked proposed."
    check:
      command: "f=docs/research/entire-forge.md; awk '/^## Recommendation/{getline; while($0==\"\"){getline}; print; exit}' $f | grep -qE '^\\**(Adopt|Trial|Reject)\\b' && grep -qi 'proposed' $f"
      expected_exit: 0
  - id: AC6
    covers: docs-accurate
    text: "'## Repository claim checks' lists each claim the note makes about this repository with its repository-relative path and how it was checked; every path it names exists. docs/README.md indexes the note. It names no home folder or private path."
    check:
      command: "f=docs/research/entire-forge.md; grep -q 'entire-forge.md' docs/README.md && ps=$(awk '/^## Repository claim checks/{on=1;next} /^## /{on=0} on' $f | grep -oE '`[A-Za-z0-9_./-]+\\.(mjs|md|yml|zsh|sh|json)`' | tr -d '`' | sort -u) && test \"$(printf '%s\\n' \"$ps\" | grep -c .)\" -ge 3 && for p in $ps; do test -e \"$p\" || exit 1; done"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; the final PR head's required ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: .github/workflows/test.yml }
    - { kind: path, ref: tests/helpers/ci-shard.mjs }
    - { kind: doc, ref: AGENTS.md }
    - { kind: doc, ref: backlog/ch-mv9f0fmxjbyp.md }
  outputs:
    - { kind: doc, ref: docs/research/entire-forge.md, ac: [AC1, AC2, AC3, AC4, AC5, AC6] }
  effects:
    writes: [docs/research/entire-forge.md, docs/README.md, "backlog/*.md"]
  capabilities:
    required: [design-map]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted; nothing is done. A spec block was added and one check fixed.

The note does not exist, nothing else in the repository mentions the product, and its CLI is not installed. The
version named below is a month old: re-read it.

**AC4's picture of Orbit's CI is out of date.** It was written on 2026-10-31 and says to score against "the
bounded macOS trial". Today a pull request runs no macOS at all and is gated on a pre-screen, one Ubuntu runner
running the affected tests; the three Ubuntu shards run when the pre-screen falls open and on pushes to `main`;
macOS is a scheduled full run (AGENTS.md, step 2; .github/workflows/test.yml). Score against that.

AC6 would have passed with no paths at all in its claim-checks section, because a loop over nothing succeeds; it
now requires at least three. AC3 and AC5 are phrase greps: whether a trial was really run, and whether a Trial or
Adopt verdict mints its follow-up, are reviewed in the pull request. All six checks fail today.

**The local trial may need a person.** It installs a third-party CLI, enables it in a throwaway repository outside
every checkout, and captures one agent session, which means a nested agent session: a sandboxed headless worker
may be refused that (not verified). If it is, record the trial as not run, with the reason, and route the task.
The recommendation goes to the operator, and the steps AC5 names (the GitHub App, billing) are theirs. It reads
workflow files that are on the Router's high severity list but writes only the note: `consequence: low`.

Entire (github.com/entireio/cli, MIT; stable v0.12.2 dated 26 October 2026 when this task was minted, with nightlies
after it) calls itself a git forge built for agent and human collaboration. Its CLI also works on plain git:
`entire enable` captures agent sessions as checkpoints, linked to commits by an `Entire-Checkpoint` trailer. Trails
score agent evaluations on each push and can require checks. A GitHub mirror (through the Entire GitHub App) keeps
GitHub as the source of truth. CI integrates through Buildkite or Depot, in public preview. The operator sees it as
bleeding-edge and wants a serious look at whether it could replace or augment GitHub for Orbit's heaviest costs:
CI minutes, the wait for ci-ok on every agent PR, re-runs, and the Actions spending limit that stopped PR #1000's
checks from starting at the end of October 2026.

This is a research spike. It changes no Orbit behaviour and adopts nothing. The answer is a recommendation
backed by a local trial and the docs.

Operator decision (2026-11-01): mint the Entire investigation and the CI/CD corpus intake (NF-MVX0V9MXZ89H) as two tasks.
Operator decision (2026-11-01): desk research plus a local throwaway trial only: run `entire enable` in a scratch git repository on this machine; no GitHub App on the organisation, nothing pushed.

Agent decision (2026-11-01, yolo): independent of NF-MVX0V9MXZ89H. Why: the investigation needs Entire's docs and source and Orbit's own CI files, not the CI/CD library; waiting on the design-map uplift would hold a time-sensitive look at a fast-moving tool for no reason. If the library lands first, the note may cite its entries too. Alternatives: depend on NF-MVX0V9MXZ89H (rejected: it is blocked on the uplift for format reasons that do not apply here); fold Entire into the intake task (rejected: the operator asked for two tasks, and the outcomes differ).

Agent decision (2026-11-01, yolo): kind docs, type RS, with the research-note shape of RS-MVHOHVEIEM87 (fixed sections, a claim-checks section, a single-word recommendation). Why: the output is a decision note, and the fixed sections let the checks fail until each part exists. Alternatives: kind feature with a prototype integration (rejected: the operator limited it to research and a local trial); a free-form note (rejected: its checks could not fail on a missing part).

Related: CH-MV9F0FMXJBYP (self-hosted Ubuntu runner, DEFERRED) is the other route to lower CI cost; the note should say how Entire compares with it. AGENTS.md's "Making a change" step 2 describes today's CI shape.

Tests that prove it: the AC checks above. tests/scan.test.mjs keeps home paths out of the note. tests/operator-docs.test.mjs covers the docs index entry.

## Outcome (2026-12-06)

WONTFIX by operator decision (2026-12-06): Repository moved out of private; GitHub Actions CI cost layer no longer needed.
