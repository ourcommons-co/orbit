---
id: EN-MV3IAFOHJG2B
title: "Give Agent Deck.app Orbit's icon and tell the operator how to open it at the end of install"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [NF-MV3IAFK5FX90]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "compileDeck (lib/adopt.mjs) copies assets/mark.icns over the applet's Contents/Resources/applet.icns after osacompile, so Agent Deck.app shows Orbit's mark in the Dock, Spotlight and ~/Applications; the icon is part of the content hash, so a changed icon recompiles the deck and an unchanged one reports ok. Where mark.icns is absent (non-macOS build, or ops/icon.mjs skipped) the deck compiles as today and the step's detail says the icon was not applied. tests/agent-deck.test.mjs covers both cases with ORBIT_OSACOMPILE stubbed, as it does now."
    check:
      command: "node --test tests/agent-deck.test.mjs tests/adopt.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "install.sh's closing lines, after the manual steps, say how to start: `open ~/Applications/Agent\\ Deck.app` (or the path ORBIT_DECK_APP names) once the macOS permissions are granted, or `ops` in a new zsh. `orbit deck --open` compiles if needed and then opens the app; `orbit deck --check` still writes nothing and opens nothing."
    check:
      command: "node --test tests/install.test.mjs tests/operator-help.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "README.md's \"Set up a machine\" and docs/OPS-MENU.md's Daily work say Agent Deck carries Orbit's icon and how to open it; `orbit help deck` lists --open."
    check:
      command: "grep -q -- '--open' lib/operator-help.mjs && grep -q 'Agent Deck' README.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-features-0-1, unit: 3, model: "claude-opus-5-5[1m]", harness: claude, reason: "capability: operator-facing features with design judgement in the Ops views and the brand, the operator's engine rule (Opus where needed)", pr: 680, cost_usd: 5.06, cycle_minutes: 29, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Agent Deck.app is an osacompile'd applet with the generic script-applet icon (lib/adopt.mjs:50-78), and nothing at
the end of install tells a newcomer that it exists or how to open it (lib/operator-help.mjs:56-57 says `orbit deck`
does not open it). For a tester, the deck is the product's front door; it should look like one and be pointed at.

Surfaces: lib/adopt.mjs (compileDeck), bin/orbit (deck --open), lib/operator-help.mjs, install.sh (closing lines),
README.md, docs/OPS-MENU.md, tests/agent-deck.test.mjs, tests/install.test.mjs.

Agent decision (2026-10-11, yolo): keep the AppleScript applet and give it an icon; do not replace it with a
bundled Ghostty or a signed app. Why: the applet is tested (T-MUV6RM12EGSO), rebuilt by `orbit update` for free,
and a signed .app is parked until the operator chooses a developer account. Alternatives: rename the app to
Orbit.app (rejected: every doc and test names Agent Deck; a rename is a separate chore if wanted), a Ghostty
`.app` copy with Orbit's config inside (rejected: duplicates the brew cask and breaks Ghostty's own updates).

Source: the 2026-10-11 brainstorm "Explore how to make orbit redeployable and productised", thread 1.

Agent decision (2026-10-12, yolo): route undone, back to owner agent. Why: the route only mirrored EN-MV3IAFFWEXJ0's
premise question, and that question is withdrawn (its two source pins were outside the files the no-edit rules name);
the style module landed, so this task's dependency is met. Alternatives: leave it for the operator (rejected: nothing
left to decide).

Agent decision (2026-10-24, yolo): besides copying mark.icns over applet.icns, compileDeck removes osacompile's Assets.car and the plist's CFBundleIconName, then re-signs the applet ad hoc when osacompile signed it. Why: on this macOS the real osacompile output shows the generic applet icon after the copy alone (the asset catalog wins over CFBundleIconFile), and writing into Contents/Resources breaks the ad-hoc seal (codesign --verify: a sealed resource is missing or invalid) that the Automation permission keys on; with both steps the icon macOS renders is the mark and codesign --verify --deep --strict passes. Alternatives: copy applet.icns only, as AC1 words it (rejected: the deck keeps the generic icon, so AC1's outcome fails); compile the mark into a new Assets.car with actool (rejected: needs Xcode, which install.sh does not install).
