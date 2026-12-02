---
id: EN-MX5F7YKAI9AZ
title: Record operator approval for an exact Seedling split proposal
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - RS-MW1GTU568YK7
  - EN-MW1GTT08VOEV
blocked_reason: null
created: 2026-12-02
origin: { by: agent, via: drain, drain: en-mx5em9pgiuc7 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: Through the real host review entry from the Seedling picker, show project and parent, version, immutable decisions, pinned checkout, each child ID/name/provider, scope and exclusions, expected output and exact concurrency. Only explicit confirmation in the host Ops view records the displayed snapshot and its receipt. Two equal names have distinct IDs. Reopening or double confirmation of one version returns its original receipt.
    check:
      command: test -f tests/seedling-split-review.test.mjs && grep -q 'the host reviews an exact roster' tests/seedling-split-review.test.mjs && node --test tests/seedling-split-review.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: Read the draft only as validated inert data. Missing fields, duplicate IDs, changed count/scope, stale receipt, cancellation/EOF, partial decline, terminal control text, child-authored approval and yolo must yield no usable approval for a new set. A new revision revokes unused old authority. A child subdivision goes to the root for a fresh review. No tab is opened by this slice.
    check:
      command: test -f tests/seedling-split-review.test.mjs && grep -q 'a changed or forged review admits nothing' tests/seedling-split-review.test.mjs && node --test tests/seedling-split-review.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: Document the operator review, cancellation and revision rules in docs/OPS-MENU.md. Describe the split proposal receipt and how to keep using an unsplit Seedling. Add the adopter changelog fragment with opt-out.
    check:
      command: test -f changelog.d/en-mx5f7ykai9az.md && grep -Fiq 'split proposal receipt' docs/OPS-MENU.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: Final-head ci-ok passes. Record run ID, SHA and result in the pull request.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/seedling-intake.mjs
      from: EN-MW1GTT08VOEV
    - kind: doc
      ref: docs/research/seedling-splits.md
      from: RS-MW1GTU568YK7
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: ops/seedling.mjs
  outputs:
    - kind: path
      ref: ops/seedling_split_review.mjs
      ac:
        - AC1
        - AC2
    - kind: path
      ref: tests/seedling-split-review.test.mjs
      ac:
        - AC1
        - AC2
    - kind: doc
      ref: docs/OPS-MENU.md
      ac:
        - AC3
  effects:
    writes:
      - ops/seedling_split_review.mjs
      - tests/seedling-split-review.test.mjs
      - tests/templates.test.mjs
      - ops/agents.zsh
      - ops/brainstorm_brief.mjs
      - lib/seedling-intake.mjs
      - docs/OPS-MENU.md
      - changelog.d/en-mx5f7ykai9az.md
    changes:
      - ops-view
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: frontier
  consequence: low
  complexity: ordinary
unblock:
  kind: build
  effort: hard
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23450-541c-74a1-8243-3e445a607880, usage: { input: 92014, cache_read: 2631168, output: 17931 }, context_pct: 46.8 }
---

Add the operator-side review that turns a staged Seedling split into a versioned host receipt. Today the parent brief presents matters and stops. This slice ends at a durable approval or refusal. Opening tabs belongs to the next slice.

lib/seedling-intake.mjs:104–113 supplies the parent proposal stage. ops/agents.zsh:724–786 opens the ordinary session. ops/seedling.mjs:58–83 reads an editable note and selects resume context. Neither an editable header nor a provider transcript authenticates operator consent.

The host module and focused test named in the spec are proposed outputs. Use the contract in docs/research/seedling-splits.md.

## Tests that prove it

Drive the actual Ops review action with the existing picker fixture pattern in tests/ops-brainstorm.test.mjs:196–258, a temporary project/HOME and controlled operator input. Inspect rendered review and stored records across two host invocations. Include a note edit between review and confirmation, a legacy parent, a rebound project and a forged note-side receipt. Check byte-for-byte preservation of the approved context and that the fixture tab directory stays empty. Build fixtures with tests/helpers/ops-fixture.mjs and strip inherited Orbit state. No paid provider calls.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Session splitting must be proposed for explicit approval, with the matters assigned to each proposed session shown first. Prefer running the approved sessions concurrently. Prevent recursive uncontrolled spawning; further subdivision must remain under a manual check rather than inheriting blanket approval from the first split. The operator used two or three sessions as an example, not a fixed concurrency cap.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

## Agent decisions

Agent decision (2026-12-02, yolo): Use Ctrl-R on a saved root note and store its immutable revisions in a locked host ledger in the main checkout. Why: the picker already identifies the parent and the host can bind confirmation to the displayed snapshot across concurrent reviews. Alternatives: confirm in the provider conversation (rejected: a transcript cannot authenticate host input); insert a review prompt on every resume (rejected: it interrupts ordinary unsplit Seedlings).
