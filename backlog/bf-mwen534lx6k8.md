---
id: BF-MWEN534LX6K8
title: "Make clean-up's merged pull request lookup honour its one-minute cache"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on:
  - BF-MWT3DF3DEQ3G
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Two `_wt_clean` probes (two previews, or a preview then a clean) within a minute on one repository, each in its own zsh that sources agents.zsh afresh, call `gh pr list --state merged` once: the list is kept at `$HOME/.cache/orbit/merged-prs/<key>.json`, the key a hash of the main checkout's path, and fetched again only when that file's mtime is more than 60 seconds old or in the future. A failed gh call still leaves no merged pull request known and ends no session. The test 'the merged pull request list is fetched at most once a minute' in tests/ops-tooling.test.mjs counts a stub gh's calls for: a second run inside the minute (one call), the file's mtime set two minutes back (a second call), set an hour ahead (a third call), and a second main checkout under the same HOME (a call of its own). It fails on the code before the fix, where every probe calls gh."
    check:
      command: "grep -q 'the merged pull request list is fetched at most once a minute' tests/ops-tooling.test.mjs && node --test tests/ops-tooling.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/OPS-MENU.md's paragraph beginning '**The merged-PR guard.**' names the cache folder (~/.cache/orbit/merged-prs) and says the list is refetched after a minute and dropped when gh fails. changelog.d/bf-mwen534lx6k8.md has one bullet: after the next `orbit update` the list is kept per repository for a minute, so a pull request merged in the last minute may not count yet; there is nothing to opt out of."
    check:
      command: "grep -q 'merged-prs' docs/OPS-MENU.md && test -f changelog.d/bf-mwen534lx6k8.md"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: tests/ops-tooling.test.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: interface, ref: "_ops_merged_refresh: one gh call a minute per repository, shared by every shell of the user; a failed call removes the list", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md, the merged-PR guard; changelog.d/bf-mwen534lx6k8.md", ac: [AC3] }
  effects:
    writes: ["ops/agents.zsh", "tests/ops-tooling.test.mjs", "docs/OPS-MENU.md", "docs/PROVIDERS.md", "changelog.d/bf-mwen534lx6k8.md", "backlog/bf-mwen534lx6k8.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a207f3-d5de-7a43-939b-1a1c49c8adda, usage: { input: 89576, cache_read: 3399552, output: 11395 }, context_pct: 22 }
---

`_ops_merged_refresh` (ops/agents.zsh) runs
`gh pr list --state merged --limit 200 --json number,headRefName,headRefOid`. Its comment says "fetched at most
once a minute", and docs/OPS-MENU.md says the same ("cached for a minute like the open PRs"), but the code has no
age check, and the cache file lives in a `mktemp -d` folder made each time the file is sourced, so every
`orbit wt clean`, every WORKTREES view and every menu pane refresh fetches it again. Every session on the account
draws on one GitHub API pool (AGENTS.md).

## Fix

Persist the cache per repository under the user's cache folder, with its fetch time, and skip the call while it is
under 60 seconds old. Write it atomically.

- A function (`_ops_merged_file`) prints the path, computed when it is called: `ORBIT_MAIN` is not set yet when
  agents.zsh is sourced, so `_OPS_MERGED`, a variable set at source time, cannot hold it. `_wt_probe` runs the refresh
  in the background, so a variable it set would not reach `_wt_clean` either: both ask the function.
- The fetch time is the file's mtime (zstat, as `_wt_times` reads it; never `stat -f`, which Linux lacks). The fetch
  goes to a temporary file in the same folder, then `mv -f`.
- A cached list that does not parse as JSON is refetched.
- `_OPS_PR_CACHE` and `_OPS_PRS` (the open pull requests) stay as they are. REFRESH and tests/backlog-detached-holds.test.mjs
  remove `_OPS_PR_CACHE` on exit, so the merged list must not live there.
- The existing case 'merged pr guard: ...' in tests/ops-tooling.test.mjs pins the old refresh by its source text; move
  that assertion to the new one. A case that runs two probes over different merged lists in one fixture removes the
  cached file between them. Cases that stub `_ops_merged_refresh` keep working unchanged.

## Edge cases

- Two shells refresh at once: last writer wins; both lists are valid.
- A cache from another repository or base: keyed by the repository, never shared.
- The clock moves backwards: treat a future timestamp as stale.

Agent decision (2026-11-23, yolo): keep the list at ~/.cache/orbit/merged-prs/<hash of the main checkout's path>.json, its mtime the fetch time. Why: ops/load.mjs already keeps Orbit's per-user files in ~/.cache/orbit, and a rename makes the list and its time one write. Alternatives: a timestamp field inside the JSON (rejected: wraps gh's output, which `_wt_clean` reads as it is); the repository's git folder (rejected: the body names the user's cache folder).

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

## Root cause and reproduction

Before the fix, `node --test --test-name-pattern='the merged pull request list is fetched at most once a minute' tests/ops-tooling.test.mjs` failed: two fresh-shell probes made 2 merged-list calls, expected 1. Runtime code was unchanged from parent 7b38e978.

Hypothesis: ops/agents.zsh:1053 stores the merged list in the source-time temporary open-PR folder, and :1054-1057 fetch unconditionally. A shared runtime-computed path plus an mtime freshness check should reduce two probes to one call; a second call while fresh would refute this hypothesis. Consult the routed design map before implementing.

Confirmed: the regression passes with a runtime `_ops_merged_file` query shared by the background refresh and the clean-up reader. The file's zstat mtime gates reuse for nonnegative ages below 60 seconds; malformed JSON refetches. A same-directory unique temporary file and rename publish data and fetch time together. A failed query removes both the temporary file and cached list and returns normally. The existing guard regression confirms no session ends on query failure.

Sibling search: `_ops_prs_refresh` also has no age check and uses the per-shell temporary folder. It is explicitly excluded by this task; recorded as found work outside this drain's assigned merged-list fix, without minting. The merged-list callers all now ask `_ops_merged_file`; fixtures that stub refresh remain unchanged.

Local affected checks found that adding the cache functions moved three launch-site citations in docs/PROVIDERS.md beyond their checked line windows. Updated only those line numbers (+20) to match agents.zsh; this is documentation maintenance required by the runtime edit.

## Local evidence and proposed closure

AC1's exact check passed: 104 tests, zero failures. The final strengthened call-count regression passed after adding exact key and disposable-folder assertions. AC3's grep and fragment checks passed, as did `zsh -n ops/agents.zsh`. AC2 remains unmarked locally: final-head ci-ok is recorded in the PR, and this task's DONE status is a proposed closure conditional on green CI and merge. Lesson: none; the invariant is captured by the regression.
