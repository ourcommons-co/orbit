---
id: T-MWLJZGUDCMSB
title: Research TypeScript 7's native language server (tsc --lsp) as an opt-in for Orbit projects, with off staying the default
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/native-typescript-lsp.md has a '## Diagnostics after edits' section that says, from a headless Claude Code session in a scratch HOME with the Claude Code and TypeScript versions named, whether the edited file's own diagnostics reach the agent from `tsc --lsp --stdio` (RS-MVZTE3LGFNRJ saw only the tsconfig's pushed diagnostics with Claude Code 2.1.311 and TypeScript 7.0.2), and whether any documented setting on either side changes that; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/native-typescript-lsp.md; test -f $f && grep -q '^## Diagnostics after edits' $f && grep -q 'tsc --lsp' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the note has a '## Measurements' section recording peak RSS of the native server on the same repository and commit as docs/research/capped-typescript-lsp.md (vscode 1.95.0), repeated with docs/research/capped-typescript-lsp/lsp-probe.mjs, beside a run on a repository with its dependencies installed; it proposes no memory setting the TypeScript or Claude Code docs do not document (project-map decisions PHD36C6A99DF7E02166B2D-S1-NO_LANGUAGE_SERVER_MEMORY_CAP and PH7D158585DA3BC5D88CF5-S1-LANGUAGE_SERVER_MEMORY_UNDOCUMENTED); its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/native-typescript-lsp.md; test -f $f && grep -q '^## Measurements' $f && grep -q 'lsp-probe.mjs' $f && ls docs/research/native-typescript-lsp/result-*.json >/dev/null 2>&1"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: the note has '## Decision rule' (written before its measurements) and '## Verdict' sections, build, park or reject; if build, the feature task's acceptance criteria, reusing the per-project opt-in path docs/research/capped-typescript-lsp.md proved; its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/native-typescript-lsp.md; test -f $f && grep -q '^## Decision rule' $f && grep -q '^## Verdict' $f && grep -qE '^Verdict: (build|park|reject)' $f"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/capped-typescript-lsp.md }
    - { kind: path, ref: docs/research/capped-typescript-lsp/lsp-probe.mjs }
    - { kind: fixture, ref: docs/research/capped-typescript-lsp/result-ts7-native.json }
    - { kind: path, ref: claude/settings.json }
  outputs:
    - { kind: doc, ref: docs/research/native-typescript-lsp.md, ac: [AC1, AC2, AC3] }
  effects:
    writes: [docs/research/native-typescript-lsp.md, "docs/research/native-typescript-lsp/**", tests/operator-docs.test.mjs, docs/README.md]
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23154-7925-7d53-83c7-93b6f78ea26b, usage: { input: 89774, cache_read: 2434176, output: 17087 }, context_pct: 23.8 }
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted; nothing is done. A spec block was added and two checks tightened.

The baselines it builds on exist: the capped-server research, its probe script and the native result recorded
there. The setting that keeps the official TypeScript plugin off is unchanged.

Each check passed on bare headings. AC2 now also requires a committed result file under
docs/research/native-typescript-lsp/, and AC3 a line starting `Verdict:` with build, park or reject. All three
fail today. "Tests that prove it" below asks for a test that holds the note to its results, as the capped-server
research has in tests/operator-docs.test.mjs; no criterion checks for it, so it is reviewed in the pull request,
as is the link from docs/README.md.

It needs a signed-in Mac: the headless runs use a scratch home folder with the sign-in linked in, as the earlier
research describes, and a large clone and install over the network. They draw on the subscription, not on a paid
balance: `consequence: low`.

Found while working RS-MVZTE3LGFNRJ, whose note (docs/research/capped-typescript-lsp.md) rejected a memory-capped typescript-language-server: its
`maxTsServerMemory` cap limits V8's old space, so below a project's need it aborts the tsserver and the server stops,
and at or above it the memory is unchanged. The same run found a different candidate. TypeScript 7.0.2, the
`typescript` package npm installs today, ships a native language server, `tsc --lsp --stdio`. On the same
vscode 1.95.0 clone it peaked at 1,349 MB in one process, against 2,134 MB for typescript-language-server with
TypeScript 6.0.3, and it answered references (700, as the old server did) in 55 ms.

In a Claude Code 2.1.311 session it gave the LSP tool the same 700 references across 318 files. The edited file's
type error did not reach the agent, though: Claude Code delivered only the server's pushed diagnostics, which were
the tsconfig's nine, and the native server reports a file's diagnostics on request (it advertises
`diagnosticProvider`). Diagnostics after edits are half of what code intelligence gives an agent, so this is
research, not a feature.

Off stays the default (`claude/settings.json`'s `typescript-lsp@claude-plugins-official: false`). Do not change
claude/settings.json or install.sh in this task. Measure in a scratch HOME and a throwaway clone, as
docs/research/capped-typescript-lsp.md's method does. The per-project opt-in path is already proven there: a plugin
installed but off at user scope, enabled in one checkout's `.claude/settings.json`.

## Tests that prove it

- A grep for each claim, paired with a test of the evidence it rests on (committed probe results, as
  tests/operator-docs.test.mjs does for docs/research/capped-typescript-lsp.md).

## Agent decisions

Agent decision (2026-12-01, yolo): compare the identical VS Code commit before and after dependency installation and require edit-error delivery plus clearing before build. Why: this isolates dependency cost and prevents navigation alone from passing the diagnostics gate. Alternatives: use a smaller installed repository (rejected: confounds dependency cost with project size); build on references alone (rejected: does not resolve the task's diagnostics question).

## Research result

Verdict: park. Claude Code 2.1.330 did not pull edited-file diagnostics from TypeScript 7.0.2 even with diagnostics explicitly enabled; the direct control returned 0, 1, then 0 diagnostics. Native VS Code peaks were 1358 MiB bare and 1377 MiB with root dependencies installed, with 700 references in each run. See docs/research/native-typescript-lsp.md and its committed results. AC1–AC3 pass locally; proposed closure remains conditional on final-head ci-ok and merge, with AC4 intentionally unmarked.

Agent decision (2026-12-01, yolo): install the pinned VS Code root dependencies with npm ci --ignore-scripts and document the generated/native-workspace limitation. Why: language-service dependencies and type declarations are present without building an old Electron development environment. Alternatives: full historical native build (rejected: adds unrelated toolchain and generated-workspace variables); a different smaller repository (rejected: loses the identical-source comparison).
