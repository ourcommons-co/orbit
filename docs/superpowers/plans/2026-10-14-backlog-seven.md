# Seven backlog tasks implementation plan

> Execute sequentially in this worktree using superpowers:executing-plans and test-driven-development.

**Goal:** Deliver the seven operator-selected tasks as four independently verified units.

**Architecture:** Extend the existing local CLI and config system for the fixed design-map contract. Keep historical eval contexts temporary and isolated. Correct path-dependent budgeting and diagnose synchronization failures in the fixture harness.

**Tech stack:** Node >=22, the existing YAML dependency, Bash/zsh, Node test runner and Python PTY fixtures.

**Spec:** The acceptance criteria in backlog/archive/nf-mv7hzxb5phq2.md, backlog/archive/en-mv7gtg6zkil8.md, backlog/archive/en-mv7gtgbmrd7g.md, backlog/archive/bf-mv4trzx0yarl.md, backlog/archive/bf-mv61l4chcqkc.md, backlog/archive/bf-mv71bq2zs5fg.md and backlog/t-mv73dgn4b35j.md are the fixed specifications supplied by the operator.

## Global constraints

- Work only in this dev worktree, based on 391f7b5; leave the main checkout, installed copy and external map build unchanged.
- Sequential units and test runs; no pushes, PRs, merges or installed updates without instruction.
- No book-derived text, personal names, home paths or secrets in shipped changes.
- Preserve the existing 16000-character brief cap and all PTY assertions; no increased waits or retries as fixes.
- Run npm test at normal concurrency and shellcheck -S warning on changed Bash; zsh -n on changed zsh.

## Review focus

- Invalid YAML, duplicate codes, path mismatches and symlinks must fail clearly before map writes.
- Stable hashing and seeded splits must survive filesystem ordering and preserve unrelated metadata.
- Rendering must produce loadable profiles without stale examples or provider/model settings.
- Eval commit resolution and cleanup must work on errors, preserve the current checkout, and keep answer keys out of prompts.
- PTY readiness must represent an actual state transition, not a sleep or a buffered header from an unready viewer.

### Task 1: Design-map CLI

Files: ops/design_map.mjs; plugin/lib/config.mjs; bin/orbit; lib/operator-help.mjs; tests/design-map.test.mjs; templates/design-map/; docs/DESIGN-MAP.md, CONFIG.md, SOCRATES.md and README.md.

Consumes: loadProject config and the fixed entry front matter schema. Produces: lint/list/hash/split/search/render commands, a resolved designMap.dir, deterministic index.json/map.json and a profile loadable by loadProfile.

- [x] Write child-process tests using six scratch entries and temporary HOME; exercise all commands, schema failures, config routing, reproducibility and generated profile loading.
- [x] Run `node --test tests/design-map.test.mjs`; expect missing CLI / config failures before implementation.
- [x] Implement strict input validation, deterministic sorted traversal and lexical search, framed SHA-256, seed-derived ranking for splitting, safe render output, CLI routing and config.
- [x] Generalise starter entries from the pilot concepts into original generic rules; cite the starter itself, not books. Cover the applicable taxonomy domains.
- [x] Document each command and format, add config/Socrates/index links and operator help.
- [x] Run `node --test tests/design-map.test.mjs tests/config.test.mjs tests/operator-docs.test.mjs tests/scan.test.mjs`, `node ops/design_map.mjs lint --dir templates/design-map`, `shellcheck -S warning bin/orbit`, and `npm test`; expect exit 0.
- [x] Record acceptance evidence and commit this unit locally.

### Task 2: Socrates historical contexts and judgments

Files: ops/socrates_eval.mjs; tests/socrates-eval.test.mjs; docs/SOCRATES.md; the two EN task files.

Consumes: current eval CLI, reviewTurn and loadProfile. Produces: optional eval-manifest.json mapping note names to commits, temporary detached contexts and report context_commit/judgments/review_minutes fields.

- [x] Add stub-reviewer tests against a scratch repository with two commits, missing/invalid commits, absent manifest, cleanup on reviewer error, and blank report annotations.
- [x] Run `node --test tests/socrates-eval.test.mjs`; expect the new assertions to fail before implementation.
- [x] Resolve manifests before reviewer launch; allocate detached worktrees only for pinned notes and remove them in finally. Preserve current contexts for unpinned notes and record resolved commit hashes.
- [x] Render one blank judgment per finding with allowed vocabulary, and review minutes per profile, without changing findings/matcher semantics.
- [x] Document manifest shape, context commit rationale and human interpretation of adjacent findings.
- [x] Run `node --test tests/socrates-eval.test.mjs tests/socrates-profile.test.mjs` and `npm test`; expect exit 0. Record evidence and commit locally.

### Task 3: Path-independent program brief cap

Files: tests/program-brief.test.mjs; chain/program_brief.mjs or chain/briefs/PROGRAM.md only if evidence requires; two BF task files.

Consumes: generated brief and checkout/fixture paths. Produces: a stable cap with a named long-path regression.

- [x] Reproduce the failure with paths padded by 100 characters and record measured lengths.
- [x] Add a named regression comparing normalized brief lengths and proving added non-path text still consumes budget.
- [x] Run `node --test tests/program-brief.test.mjs`; expect the long-path case to fail before the fix.
- [x] Normalize known path values to fixed placeholders for budget measurement; keep the 16000 limit and content assertions intact.
- [x] Run the focused file and `npm test`; expect exit 0. Record evidence and commit locally.

### Task 4: Live-tab and BACKLOG PTY flakes

Files: tests/ops-ui.test.mjs and fixture helpers; ops/tab_status.mjs, ops/agents.zsh or ops/backlog.zsh only as the reproduction requires; BF and T task files.

Consumes: existing watcher and real-fzf fixture synchronization. Produces: controlled regression(s) and evidence for each task without changing test deadlines.

- [x] Inspect the merged sibling Codex watcher fix, Claude source reads and the PTY driver transitions.
- [x] Reproduce the Claude first-title failure with a four-second startup delay; gate status changes on a successful source read while retaining the original title budget and all status assertions.
- [ ] Reproduce and fix the historical BACKLOG PTY timeout. Controlled producer, startup-action, terminal-size and opener delays all passed. Preserve the task as open; no deadline reset is accepted as a fix.
- [x] Inspect sibling fixtures. Apply source-read readiness to the two mint watchers; keep existing fresh-output gating in onTty. Isolate HOME and record PTY sent/opened state on failure.
- [x] Pass ten consecutive final-version ops-ui file runs (90 tests each), ten selected real-fzf runs, and the complete suite at normal concurrency.
- [x] Record the demonstrated Claude fix and the incomplete PTY investigation; commit locally.

## Completion

Use a fresh reviewer on the complete branch, fix material findings with regression tests, and report all verification failures or limitations. Keep the branch and worktree for operator review; do not install, push or merge.

## Verification and final state

Six tasks are complete locally. T-MV73DGN4B35J remains TODO: repeated green tests do not establish its required controlled failure and fix. Its backlog record holds the probes, rejected deadline change and diagnostic additions.

Focused checks ran per unit; whole-suite verification was consolidated at the final branch gate to avoid repeated full-suite contention with concurrent work. The final run of `env -u NO_COLOR npm test` passed 1795/1795 tests, with zero failures or skips, at normal concurrency in 507.8 seconds. NO_COLOR was unset because the launch environment sets it and existing colour assertions expect styled output.

| Gate | Result |
| --- | --- |
| Design-map CLI | 10 tests pass; all commands, schema/config, stable hash/split, generated profile and dangling metadata links covered |
| Socrates eval/profile | 22 tests pass; historical contexts, cleanup, invalid manifests and blank human annotations covered |
| Program brief | 18 tests pass; padded paths fail the old budget and pass normalized budgeting under the unchanged cap |
| UI repetition | Final fixture version passes ten consecutive full-file runs, 90 tests each |
| Real fzf repetition | Ten consecutive selected runs pass; historical root cause remains unconfirmed |
| Final complete suite | 1795 pass, zero failures/skips |
| Static/manual gates | Starter lint (nine entries), shellcheck on bin/orbit, JavaScript syntax, runtime review inventory and whitespace checks pass |

The first final-suite attempt passed 1793/1795. It caught a missing runtime review-inventory registration for ops/design_map.mjs, which was added after independent review. The other failure matched existing BF-MV4Z6C15JNX9: MERGE QUEUE's pane advanced to ready while its menu row stayed busy. That unchanged case passed in isolation and in the final complete run; its underlying flake is not claimed fixed here.

Independent review found one material design-map defect: existsSync missed dangling metadata links. lstat preflight now checks both destinations before either write, with two regressions proving links and sibling metadata remain intact. Final review found no further material defects. Live provider/MCP behavior, hostile concurrent filesystem changes and the historical PTY cause were not established by these checks.

Changes remain on the local development branch. No push, pull request, merge, installation or installed update was performed.
