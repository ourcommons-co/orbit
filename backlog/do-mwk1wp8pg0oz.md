---
id: DO-MWK1WP8PG0OZ
title: "Router docs: reconcile the lines that still describe a fixed or shadow-first Router"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - T-MWKFJK3FB731
  - BF-MW33DDAQJSC8
  - BF-MWN35Z30QPNW
  - BF-MWOCD9EFRQXO
  - BF-MWOCD7X8IPKC
  - BF-MW33DBOAT759
  - T-MW33LMXRX82X
  - T-MWA9SW8PYMAF
  - T-MW30UAD8KCRF
  - EN-MW33DCECIYFS
  - BF-MWOCD5PE7MDU
  - BF-MWOCDBYN0GZH
  - T-MWINU9DKL4C8
  - T-MWITGRNSMIV7
  - EN-MW2S3LG99DUC
  - T-MW1EB25ZHDKA
  - DO-MWK1WPNSH7KX
  - RS-MWK1WPZ9N7WA
  - BF-MWQ40OX17C2N
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/ROUTER.md no longer says the status is fixed, that Mirror has no qualified adapter, or that recovery stays manual where activation grants it; docs/plans/model-routing.md marks the shadow-first S16 and S17 text as superseded; docs/plans/router-remediation.md's table shows the members' real status. Review item for the substance; the check pins the three ROUTER.md lines."
    check:
      command: >-
        grep -Fq 'selects `automatic` with `orbit-best-guess-v1`' docs/ROUTER.md &&
        grep -Fq 'For unrestricted Beam, `mirrorLaunch` supplies the Reflection provider' docs/ROUTER.md &&
        grep -Fq 'one stronger successor after a verified implementation failure' docs/ROUTER.md
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2020a-a420-7013-b2e5-828b99bd8427, usage: { input: 96683, cache_read: 1399552, output: 9094 }, context_pct: 42.5 }
---

Found on 2026-11-17: docs/ROUTER.md around lines 175 ('Status: fixed'), 616 (Mirror) and 853 (recovery), docs/plans/model-routing.md around 76, 216 and 225, and the remediation table (M1 and U5 shown open, both DONE). Confirm each line's wording before writing the check, and adjust the greps to the real text. Run last in the Router programme: nearly every router task edits docs/ROUTER.md.

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): this is the initiative's last member and depends on every other member, since nearly all of them edit docs/ROUTER.md; T-MW1EB25ZHDKA in particular changes the same "Launch sites" Mirror line and docs/plans/model-routing.md. The dependencies are for ordering only.

## Agent decisions

Agent decision (2026-11-22, yolo): retain the Mirror launch wording landed in #1439 and pin all three current claims in AC1. Why: the qualified scope already matches the adapter, and positive matches also detect a deleted claim. Alternatives: rewrite the Mirror paragraph (rejected: it already describes the qualified launch sites precisely); keep the two absence checks alone (rejected: they pass even when the guide omits all three claims).
