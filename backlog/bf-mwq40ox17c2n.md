---
id: BF-MWQ40OX17C2N
title: "Router: renew the TypeSafe bounded-request qualification from operator evidence before 2026-12-09, keeping the pricing re-check"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: [RS-MWK1WPZ9N7WA]
blocked_reason: null
created: 2026-11-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "After the built-in date, a current operator TypeSafe bound renews the qualification. With `now` after 2026-12-09T00:00:00Z (for example 2026-12-10), activation settings whose `bounds.typesafe` is a bounded request for the pinned direct backend (door `typesafe`, endpoint `https://api.typesafe.ai/v1/systemone`, model and snapshot `jev-1.14.0`) carrying fresh operator pricing evidence (a check date at most 30 days before `now`, an expiry no later than 30 days after that check date, a reference, and a per-request reserve no lower than the documented maximum request) make `activationPreview` report no `typesafe:` blocker, and `routingAdvice` given that bound as `bound` (as lib/router/practical.mjs passes `activation.bounds.typesafe`) reserves it and makes its one request instead of returning `paid-exposure-unbounded`. The case 'a current operator TypeSafe bound renews the bounded request after its built-in date' in tests/router-practical.test.mjs holds both and fails on the code before the fix."
    check:
      command: "grep -q 'a current operator TypeSafe bound renews the bounded request after its built-in date' tests/router-practical.test.mjs && node --test tests/router-practical.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "The pricing re-check stays explicit: an operator TypeSafe bound is refused, both by `activationPreview` (the `typesafe: current provider-enforced allowance required` blocker stays) and by `routingAdvice` (`paid-exposure-unbounded`, no transport call, no reservation), when its evidence is stale (check date more than 30 days before `now`), when it is over-long (expiry more than 30 days after its check date, or already past), when it names a different model, snapshot or endpoint than the pinned backend, when its reserve is below the documented maximum request, or when it has no reference. The case 'a stale, over-long or mispinned operator TypeSafe bound is refused' in tests/router-practical.test.mjs holds each refusal as its own assertion."
    check:
      command: "grep -q 'a stale, over-long or mispinned operator TypeSafe bound is refused' tests/router-practical.test.mjs && node --test tests/router-practical.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: regression-test
    text: "With no operator TypeSafe bound the built-in qualification still governs: `boundedJevRequest()` keeps its 2026-12-09 expiry and pins; before that date `activationPreview` has no `typesafe:` blocker and `routingAdvice` reserves USD0.003; from that date the blocker returns and `routingAdvice` returns `paid-exposure-unbounded`. An operator bound for a custom (non-pinned) backend is still refused. The case 'without an operator TypeSafe bound the built-in expiry still applies' in tests/router-practical.test.mjs holds it; the existing case 'Jev reserves its enforced single-request maximum without a vendor account cap' still passes unchanged in its assertions."
    check:
      command: "grep -q 'without an operator TypeSafe bound the built-in expiry still applies' tests/router-practical.test.mjs && grep -q 'Jev reserves its enforced single-request maximum without a vendor account cap' tests/router-practical.test.mjs && node --test tests/router-practical.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    done: true
    text: "docs/ROUTER.md's TypeSafe/Jev paragraph in the activation section gains a paragraph starting 'To renew the TypeSafe bound', saying which fields the operator's `bounds.typesafe` evidence carries, the 30-day maximum lifetime from its check date, the pins it must match, that the provider limits and pricing pages are re-read each renewal, and that the built-in default (expiring 2026-12-09) applies when no operator bound is given. changelog.d/bf-mwq40ox17c2n.md has one bullet saying what the next `orbit update` changes (an activation settings file can renew the TypeSafe bounded request with fresh pricing evidence) and that leaving the settings unchanged keeps today's behaviour."
    check:
      command: "grep -q 'To renew the TypeSafe bound' docs/ROUTER.md && test -f changelog.d/bf-mwq40ox17c2n.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; the final PR head's required ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/advice.mjs }
    - { kind: path, ref: lib/router/activation.mjs }
    - { kind: path, ref: lib/router/practical.mjs }
    - { kind: path, ref: lib/router/budget.mjs }
    - { kind: path, ref: tests/router-practical.test.mjs }
    - { kind: doc, ref: docs/ROUTER.md }
  outputs:
    - { kind: interface, ref: "the TypeSafe bounded-request qualification shared by routingAdvice and activationPreview: the built-in boundedJevRequest by default, or a validated operator bound with fresh pricing evidence, pinned to the direct jev-1.14.0 backend and at most 30 days from its check date", ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: "docs/ROUTER.md, the activation section's TypeSafe/Jev renewal paragraph; changelog.d/bf-mwq40ox17c2n.md", ac: [AC4] }
  effects:
    writes: ["lib/router/advice.mjs", "lib/router/activation.mjs", "lib/router/jev-meter.mjs", "tests/router-practical.test.mjs", "docs/ROUTER.md", "changelog.d/bf-mwq40ox17c2n.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1fda9-b451-7962-bff2-57b8cd504611, usage: { input: 71548, cache_read: 1655040, output: 10024 }, context_pct: 32.2 }
---

**Deadline: this must land on `main`, and reach the installed copy through a version tag, before 2026-12-09.**
Better before the operator's next weekly Router renewal (on or before 2026-12-01): that renewal is meant to run 30
days, and without this fix its Jev advice stops on 2026-12-09, part way through the grant.

## What is wrong

`boundedJevRequest()` (lib/router/advice.mjs:15-21) hard-codes `expires_at = '2026-12-09T00:00:00.000Z'` for the
TypeSafe Jev bounded request (jev-1.14.0, USD0.003 per request, pricing checked 2026-11-09) and returns null once
`now >= expires_at`. Two consequences from 2026-12-09:

1. `routingAdvice()` (same file, lines 38-40) returns `paid-exposure-unbounded` for every TypeSafe advice request,
   because `bounded` is null, whatever bound the activation record carries (lib/router/practical.mjs:31 passes
   `activation.bounds.typesafe` as `bound`).
2. `activationPreview()` (lib/router/activation.mjs:83-91) adds the blocker
   `typesafe: current provider-enforced allowance required`, because its `requestBound` needs
   `boundedJevRequest(undefined, now)` to be truthy. So `orbit router activate ... --check` can never be ready again
   after 2026-12-09 without a code edit, whatever the operator puts in the activation settings file. The settings
   file's `bounds.typesafe.expires_at` cannot extend it either: `requestBound` requires
   `b.expires_at <= bounded.expires_at`.

Verified on origin/main a5bc8f3e (2026-11-21): with `now = 2026-12-10T12:00Z` and settings
`bounds.typesafe = { kind: 'bounded-request', usd: 0.003, expires_at: '2027-01-05T00:00:00.000Z', reference: '...checked 2026-12-08' }`,
`boundedJevRequest(undefined, now)` is `null` and `activationPreview(...).blockers` contains
`typesafe: current provider-enforced allowance required`.

The comment above the function says the expiry is deliberate ("Requalification expires rather than silently
extending a pricing assumption on each launch"). The fix keeps that: the qualification still lapses, and renewing
it still needs a fresh, explicit pricing re-check. What changes is where that re-check is recorded: in the
operator's activation settings as evidence, instead of in a code edit and a release each time.

## What is wanted

A way to renew the TypeSafe bounded-request qualification before it lapses without editing code, keeping the
explicit pricing re-check. The design is the implementer's. One shape that fits: the operator's
`bounds.typesafe` carries the re-check's evidence (check date, the context limit and input price it read, the
provider pages it read, the model/snapshot/endpoint it applies to); Orbit validates it against the pinned backend,
caps its lifetime at 30 days from the check date, requires its reserve to cover the documented maximum request,
and uses it in place of the built-in `boundedJevRequest` when valid. `boundedJevRequest` stays the default when no
operator bound is given. `routingAdvice` and `activationPreview` use one shared validation, so a bound the preview
accepts is the bound advice accepts.

Root-cause hypothesis: the only source of the comparison bound is a constant in code, so both gates read the
operator's bound only through `b.expires_at <= <built-in expiry>`. Confirmed if, with a validated operator bound
used as the comparison bound, the AC1 case passes and the existing Jev case is unchanged.

Reproduction on parent `028032d2`: `node --test --test-name-pattern='a current operator TypeSafe bound' tests/router-practical.test.mjs` exited 1 with both the TypeSafe allowance blocker and `paid-exposure-unbounded` at December 10. The bound reaches both call sites. The preview (activation.mjs:84–86) and advice (advice.mjs:37–40) both require the November qualification, which advice.mjs:18 expires. If independently validating the December check clears just these gates and preserves the November boundary, that confirms the hypothesis.

Confirmed by the same regression turning green with the shared qualification. Preview carries the dated record into advice, which reserves the operator's USD amount before transport and settles billed input tokens at the reviewed rate. The original single-request test still passes. A search of Router and ops found the two affected gates and no other copy of this expiry check.

Agent decision (2026-11-21, yolo): carry the explicit review in `bounds.typesafe.evidence` and use its input price for both admission and settlement. Why: the activation record already reaches advice intact and one dated review can supply both amounts. Alternatives: move only the built-in expiry (rejected: renewal would still require a release); accept an extended expiry with only a reference (rejected: it cannot verify the provider pins, maximum cost or review lifetime).

Context: the operator's current renewal settings are at `~/.orbit/router/rollout-2026-11-21/activation.json`
(operator-owned; an agent never edits it). Its `bounds.typesafe` today copies the built-in record
(expires 2026-12-09). After this lands, the operator re-checks the TypeSafe pricing and limits and writes the new
evidence there; that step stays the operator's.

Related: T-MW8JQAKLWJ1P (Router live qualification and operator activation; its 2026-11-09 decision set the
30-day evidence expiry this task renews), T-MW8JQ856E02N (bounded Jev advice, DONE). Neither covers renewal.

Agent decision (2026-11-21, yolo): kind bugfix, type BF. Why: the defect is a dated failure of an existing gate (activation can never be ready again after 2026-12-09) and the fix restores renewal, which the 30-day evidence decision assumed. Alternatives: feature/EN (rejected: no new surface beyond accepting evidence the settings file already has a slot for); docs-only renewal procedure of editing the constant (rejected: a code edit and release every 30 days, which is what the defect is).
