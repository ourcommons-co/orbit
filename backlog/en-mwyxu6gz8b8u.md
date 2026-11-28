---
id: EN-MWYXU6GZ8B8U
title: Stage an edit to an indexed lesson until the operator's swap installs it
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - BF-MWYRH5HFAJ9K
  - EN-MW1D2UMZQP9U
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit memory inbox-add --topic-file` for a topic file the live index links writes the draft to a staged copy inside the memory folder, leaves the live topic byte-equal, queues the row and commits the staged copy and the inbox by name. A second edit before a swap replaces the staged copy. A topic the index does not link is still published live at once, as today. The test 'an edit to an indexed topic is staged until the swap installs it' in tests/memory-inbox-add.test.mjs runs the script as a child process over a temporary memory repository and fails on the parent commit."
    check:
      command: "grep -q 'an edit to an indexed topic is staged until the swap installs it' tests/memory-inbox-add.test.mjs && node --test --test-name-pattern='staged until the swap installs it' tests/memory-inbox-add.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The swap installs a staged body only for a row the proposal placed, and only the bytes the proposal saw. `/memory-consolidate` writes a fourth proposal file, a machine-readable list of every inbox row's disposition (placed, archived or dropped) with, for a row that has a staged body, that body's sha256; `orbit memory swap` parses it strictly, rechecks each hash under the inbox lock and refuses with nothing changed when one differs or a staged body has no disposition. It installs a matched staged body for a placed row, archives the staged body of an archived or dropped row under `_archive/`, and commits those paths by name with the existing six. A failure after the first body moves exits 3 and names what moved, with every replaced live body kept under `_archive/`. A store with nothing staged swaps exactly as today: the six named paths, and the existing tests in tests/memory-swap.test.mjs pass unchanged. The test 'swap installs a staged body only for a placed row whose hash matches' covers placed, archived, dropped, a changed hash and a missing disposition."
    check:
      command: "grep -q 'swap installs a staged body only for a placed row whose hash matches' tests/memory-swap.test.mjs && node --test tests/memory-swap.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The operator approves what they can see, and the hand-run path stays in step. plugin/commands/memory-consolidate.md tells the model to read the staged body of every inbox row that has one, to write the disposition list, and to write the hand-run swap commands so that they install and archive the same files `orbit memory swap` does (or to omit them, saying why, when bodies are staged). tests/memory-workflow-contract.test.mjs pins those three instructions and the swap's step list against the command file, and still pins `plugin/scripts/memory-inbox-add.mjs` and `plugin/scripts/memory-swap.mjs` as the only writers of the index or the inbox. `orbit memory lint` counts a staged body as neither an orphan topic nor a dangling link."
    check:
      command: "grep -q 'staged' plugin/commands/memory-consolidate.md && node --test tests/memory-workflow-contract.test.mjs tests/memory-index-lint.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "The research probe records the new behaviour. docs/research/project-memory-delivery/fixture.test.mjs and its pinned observations.json change where they recorded today's: after a pending edit to an indexed lesson the live topic still holds the approved body, the native-index rows answer approved instead of pending, and the `unverified` case of an edit queued before a swap that kept the old row no longer arises from `inbox-add`. The probe passes, and docs/research/project-memory-delivery.md carries a dated line naming this task and the findings it changes."
    check:
      command: "node --test docs/research/project-memory-delivery/fixture.test.mjs && grep -q 'EN-MWYXU6GZ8B8U' docs/research/project-memory-delivery.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/MEMORY.md describes the staged copy, the disposition list and the swap's hash check, and says what is not covered (a direct write into a live topic file in the memory folder is a residual bypass, as the guard's header lists). changelog.d/en-mwyxu6gz8b8u.md, one bullet, says what the next `orbit update` changes (an edit to an indexed lesson no longer goes live until the swap installs it) and how to opt out, or that a store with nothing staged needs nothing."
    check:
      command: "grep -qi 'staged' docs/MEMORY.md && grep -qi 'disposition' docs/MEMORY.md && test -s changelog.d/en-mwyxu6gz8b8u.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/scripts/memory-inbox-add.mjs }
    - { kind: path, ref: plugin/scripts/memory-swap.mjs }
    - { kind: path, ref: plugin/scripts/memory-index-lint.mjs }
    - { kind: path, ref: plugin/commands/memory-consolidate.md }
    - { kind: path, ref: plugin/hooks/memory-index-guard.sh }
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
  outputs:
    - { kind: interface, ref: "orbit memory inbox-add --topic-file stages an edit to an indexed topic instead of replacing the live body", ac: [AC1] }
    - { kind: interface, ref: "orbit memory swap installs a staged body only for a placed row whose sha256 matches the proposal's disposition list", ac: [AC2] }
    - { kind: path, ref: plugin/commands/memory-consolidate.md, ac: [AC3] }
    - { kind: path, ref: plugin/scripts/memory-index-lint.mjs, ac: [AC3] }
    - { kind: fixture, ref: docs/research/project-memory-delivery/observations.json, ac: [AC4] }
    - { kind: doc, ref: docs/MEMORY.md, ac: [AC5] }
    - { kind: path, ref: changelog.d/en-mwyxu6gz8b8u.md, ac: [AC5] }
  effects:
    writes:
      - plugin/scripts/memory-inbox-add.mjs
      - plugin/scripts/memory-swap.mjs
      - plugin/scripts/memory-index-lint.mjs
      - plugin/commands/memory-consolidate.md
      - tests/memory-inbox-add.test.mjs
      - tests/memory-swap.test.mjs
      - tests/memory-workflow-contract.test.mjs
      - tests/memory-index-lint.test.mjs
      - docs/MEMORY.md
      - docs/research/project-memory-delivery.md
      - "docs/research/project-memory-delivery/**"
      - changelog.d/en-mwyxu6gz8b8u.md
      - backlog/en-mwyxu6gz8b8u.md
    changes: [cli-surface]
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.890909, session: 230af420-3de1-4a58-986e-8692288dce4b, usage: { input: 146, cache_creation: 259358, cache_read: 14414804, output: 96625 }, context_pct: 27.3 }
---

## What is wrong

The operator's swap approves index rows, not lesson bodies (docs/research/project-memory-delivery.md, "How a lesson
moves today"). `orbit memory inbox-add --topic-file` writes the topic into the memory folder at once and queues its
row (`addLockedInboxRow` in plugin/scripts/memory-inbox-add.mjs, the `writeAtomic(topicPath, topicText)` call). For a
topic the index already links, that replaces the approved body under the approved row, before anyone has reviewed
it. Claude Code's native loader, SEEDLING's brief and any session the operator starts by hand then read the
unapproved text: the research probe shows it offline, and live `claude -p` turns answered with the pending body.

The swap cannot tell either: it commits six named paths and no topic (`commitPaths` in
plugin/scripts/memory-swap.mjs), and its checks bind the inbox and the proposal files, not the bodies. A queued row
can read the same as the installed one while the body under it changed.

## What to build

1. **Stage at capture.** For a topic the live index links, `inbox-add --topic-file` writes the draft to a staged
   copy in the memory folder (the name and folder are the implementer's; `orbit memory lint` lists only top-level
   `.md` files, `topicFiles` in plugin/scripts/memory-index-lint.mjs) and leaves the live body alone. An unindexed
   topic is published live as today: nothing reads it until a row is placed.
2. **Show the operator the body.** `/memory-consolidate` reads each staged body with its row, and writes a
   machine-readable disposition list beside its three proposal files: every inbox row, its disposition, and the
   sha256 of its staged body if it has one. This is the first half of the delivery note's open decision 4; the
   approval ref it also names is not built (operator decision, 2026-11-27, in EN-MWYXU5YGEKC2).
3. **Install only the bytes approved.** The swap parses the list strictly (as `parseSummary` reads only the hash and
   the date), rechecks every staged hash under the inbox lock it already holds, installs matched bodies for placed
   rows, archives the others, and commits them by name. Keep the order documented and pinned: a new step goes into
   `SWAP_STEPS` and the command file's step 6 together.
4. **Recovery.** A failure after the first body moves exits 3 (`EXIT.PARTIAL`) and names what moved; every live body
   it replaced is kept under `_archive/` first, so the old state can be restored by hand, as the old index is today.

Not in scope: blocking a direct write into a live topic file in the memory folder (the guard lists it among its
accepted bypasses, plugin/hooks/memory-index-guard.sh), the delivery adapter (slice 1), and any change to who may run
the swap.

## Why now

Operator decision (2026-11-27, by approving the plan for these phases): open decision 1 of the delivery note is
answered yes. A pending edit stops replacing an indexed lesson's body, built now, whatever the outcome trial finds:
it is what stops sessions started outside Orbit and SEEDLING's brief from reading unapproved text.

Agent decision (2026-11-27, yolo): bind each staged install to the body's sha256 in the disposition list and recheck it under the inbox lock, and have `/memory-consolidate` read the staged body. Why: the Codex critique of the plan found that a placed-row list alone approves rows again, since capture can replace a body while the row's text stays the same; the Claude critique found that an operator approving a row whose staged body the proposal never read repeats the defect. Alternatives: a placed-row list without hashes (rejected: approves rows, not bytes); a git ref marking each approval (rejected: the archive-path rule already names the swap, and a ref adds a second record of approval that a hand-run swap would not write).

Agent decision (2026-11-28, yolo): fold the staged-body moves into the existing swap steps (check-inbox-hash also checks the staged hashes; archive-index also copies each replaced live body; archive-drained-inbox also archives each unplaced staged body; install-proposal first installs each placed staged body) and keep `SWAP_STEPS` as it is. Why: AC2 requires the existing tests in tests/memory-swap.test.mjs to pass unchanged, and they pin `SWAP_STEPS` to the eight names; the command file's step 6 names the same eight with what each now does, pinned by tests/memory-workflow-contract.test.mjs. Alternatives: new steps such as install-topics (rejected: changes the pinned step list, so an existing test would have to change); a separate staged-body pass after git-commit (rejected: a second commit, and bodies installed after the index they belong to).

Agent decision (2026-11-28, yolo): staged copies live in `_staged/<file>`, the disposition list is `MEMORY.proposed.dispositions.json` (JSON, exactly `inbox_sha256` and `rows`), a replaced live body is kept as `_archive/<topic>.<date>.topic.md` and an unplaced staged body as `_archive/<topic>.<date>.staged.md`, and the shared names sit in plugin/scripts/memory-row-validator.mjs. Why: a subfolder is outside the lint's top-level topic list and the loader's index, the `MEMORY.` prefix keeps the list out of every topic scan, the suffixes cannot collide with `_archive/ARCHIVE.<date>.md` or the index archive, and the validator is the one module all three scripts already share. Alternatives: a `<file>.staged` sibling in the top level (rejected: every top-level reader would have to learn to skip it); the list as Markdown in the summary (rejected: the swap would parse prose again).

Agent decision (2026-11-28, yolo): with no disposition list and nothing staged the swap runs as before; a list that exists is always parsed strictly and must cover every inbox row and name the summary's inbox snapshot. Why: stores with nothing staged keep swapping proposals written before this change, while a list that is present binds to the same inbox as the summary. Alternatives: require the list always (rejected: every existing proposal and test fixture would be refused); ignore the list when nothing is staged (rejected: a stale list would go unnoticed).

## Order

Waits on BF-MWYRH5HFAJ9K and EN-MW1D2UMZQP9U, which change plugin/scripts/memory-inbox-add.mjs and its test file
first. A drain does not check file overlap, so the edges keep them apart.

## Tests that prove it

- tests/memory-inbox-add.test.mjs: 'an edit to an indexed topic is staged until the swap installs it': the script as
  a child process over a temporary memory repository with an indexed topic; after `--topic-file`, the live body is
  byte-equal, the staged copy holds the draft, the inbox holds the row, and the commit names exactly those paths; an
  unindexed topic is live at once; a second edit replaces the staged copy.
- tests/memory-swap.test.mjs: 'swap installs a staged body only for a placed row whose hash matches': placed and
  matched (installed, old body archived), archived and dropped (staged body archived, live unchanged), a hash changed
  after the proposal (refused, nothing changed), a staged body with no disposition (refused), and the existing
  nothing-staged case (the six paths).
- tests/memory-workflow-contract.test.mjs: the command file's staged-body read, disposition list and hand-run step
  agree with `SWAP_STEPS`; the writer list is unchanged.
- tests/memory-index-lint.test.mjs: a staged body is neither an orphan nor dangling.
- docs/research/project-memory-delivery/fixture.test.mjs: its pinned observations updated as AC4 says.
