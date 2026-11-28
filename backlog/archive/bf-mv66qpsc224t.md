---
id: BF-MV66QPSC224T
title: "A seedling mint on Orbit's own backlog writes the idea note's absolute home path into origin, which the scan refuses"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With an idea note under the home folder, the seedling brief's mint instruction (renderBrief in ops/brainstorm_brief.mjs) and the MINT brief (ops/backlog_mint_brief.mjs) render the origin's note path home-relative (`note: \"~/…\"`), never `/Users/<name>/…` or `/home/<name>/…`; a note outside the home folder keeps its absolute path. Lint still accepts the task (`origin.note` nonempty). The test sits in tests/brainstorm-brief.test.mjs beside the existing origin assertion (line 206) and fails on the code before the fix."
    check:
      command: "node --test tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; docs/CONFIG.md's origin paragraph and docs/OPS-MENU.md's seedling paragraph say the note path is written home-relative."
    check:
      command: "grep -q 'home-relative' docs/CONFIG.md && npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-0-1, unit: 2, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 613, cycle_minutes: 25, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

**What happened.** Found at the mint of NF-MV66KDY2QYDS, the first seedling-origin task on Orbit's own backlog.
ops/brainstorm_brief.mjs:126 tells a seedling to set `origin: { by: operator, via: seedling, note: <absolute note
path>, session: <id> }` (`JSON.stringify(note)`, under IDEAS_DIR, which defaults to a folder in the home folder),
and ops/backlog_mint_brief.mjs:45 tells MINT to use "the source note path". tests/scan.test.mjs scans every tracked
file in Orbit, backlog/ included, and fails on `/Users/<name>` or `/home/<name>` ("a home folder that names
someone"), so a task minted as the briefs say cannot pass CI on this repository. The mint wrote `~/…` by hand to
land; nothing reads `origin.note` back (lint only requires a nonempty string, ops/backlog_cli.mjs:388), so the
form is free to change. A project's own backlog is not scanned by Orbit's test, so this bites only Orbit's backlog,
whose rules are AGENTS.md's.

**Root-cause hypothesis.** The seedling origin design (EN-MV3G8Q15H3WU, docs/CONFIG.md "origin") chose the
absolute path for an external note and the scan rule was never checked against it. Confirming evidence: the brief
text, the scan's regex, and the mint above. Refuting evidence would be a tracked task with a seedling origin that
passed the scan with an absolute home path; there is none (grep at mint).

**Fix.** Render the path home-relative with `~` in both briefs when the note is under the home folder (keep the
absolute path otherwise), say so in docs/CONFIG.md and docs/OPS-MENU.md, and pin it in tests/brainstorm-brief.test.mjs.
Optional, if cheap: lint on the built-in backlog refuses a home path in `origin.note`, so the scan is not the first
to catch it. Follow templates/kinds/bugfix.md's How.

Agent decision (2026-10-13, yolo): `~` for the home folder, not a path relative to the ideas folder. Why: it reads as a path on any machine with the same home layout and names nobody; a folder-relative form hides which folder. Alternatives: exempt backlog/ from the scan (rejected: the scan is what keeps Orbit general); keep the absolute path and sanitise by hand at every mint (rejected: the briefs would keep instructing a CI failure).

**Implementation evidence (2026-10-23).** The hypothesis is confirmed at ops/brainstorm_brief.mjs:129:
the seedling origin interpolated `JSON.stringify(note)` directly. Before the fix,
`node --test tests/brainstorm-brief.test.mjs` failed the new home-relative origin case with the absolute
home path as actual and `~/project-ideas/…` as expected, and failed the MINT path-rule case. The same tests
pass with the existing `homeRelative(note, home)` helper applied to the origin only. Cases cover both
providers, direct and deferred minting, home-contained Linux/macOS paths, an outside path and a sibling
prefix. Source-note access retains its original absolute path. The backlog CLI's provenance test also
accepts and round-trips `~/orbit-ideas/reminders.md` through creation, show, list and lint.

Agent decision (2026-10-23, yolo): update the shared orbit-mint skill for the MINT path instruction. Why: ops/backlog_mint_brief.mjs now embeds that authored source, moved in commit 2ce14c8. Alternatives: duplicate the instruction in the MINT renderer (rejected: the two sources could diverge); change only the seedling renderer (rejected: deferred minting would keep the faulty instruction).

The reference-skill application check copied the absolute home path before the change and used
`~/orbit-ideas/fixture.md` after it; both outside paths stayed absolute. Closure is conditional on final-head
`ci-ok` and merge; AC2 stays unset locally and its CI evidence belongs in the pull request body.
