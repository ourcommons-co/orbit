---
id: EN-MVUDFV8OFX13
title: Make HOME the permanent first Ops landing item
type: EN
kind: ops-view
tags: [ui]
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-30-give-ops-panel-a-default-landing-item-atm-the-de.md" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "HOME is the first selectable item with and without attention rows and is selected on a fresh Ops open. Its preview shows the existing project overview even with no alerts. Pure fixture tests cover empty, populated, stale and unavailable snapshots, 40/60/80-column layouts, ANSI-stripped output, and no repository writes."
    check:
      command: "test -f tests/ops-home.test.mjs && node --test tests/ops-home.test.mjs tests/ops-menu-sections.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Key 1 selects HOME without running an action; keys 2–4 retain WORK/MAINTAIN/CONFIG. Attention remains reachable below HOME. Enter on HOME stays in Ops and displays the overview; it cannot fall through to TERMINAL. Refresh preserves a surviving selected ID and never steals focus to HOME; removed selections retain the existing next-survivor/WORK fallback. Source wiring checks and real zsh/PTY fixtures cover startup, navigation, Enter, refresh and alert appearance/disappearance."
    check:
      command: "test -f tests/ops-home.test.mjs && node --test tests/ops-home.test.mjs tests/ops-menu-sections.test.mjs tests/ops-ui.test.mjs && zsh -n ops/ops_menu.zsh && shellcheck -S warning ops/ops_view.sh"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md documents HOME, its default selection and key 1, updates the old empty-FOR-YOU/key mapping contract, and names the new tests in Behaviour the tests pin. Help/glossary match the keys. CHANGELOG.md under Unreleased explains the next orbit update's HOME behavior and that existing destinations remain available; there is no new configuration toggle."
    check:
      command: "rg -q 'HOME.*overview|overview.*HOME' docs/OPS-MENU.md && rg -q 'ops-home.test.mjs' docs/OPS-MENU.md && rg -q 'HOME' CHANGELOG.md && test -f tests/ops-home.test.mjs && node --test tests/ops-home.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The final PR head's required ci-ok check passes. Record its run ID, head SHA and result in the PR body; leave suite-green unset until evidence exists. Follow AGENTS.md for affected tests and shell validation; do not run npm test locally as a unit agent."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b96-bb77-7610-8982-01b490f11bf2, usage: { input: 60454, cache_read: 2018176, output: 9479 } }
---

Give Ops a stable landing destination. The overview already exists in `ops/for_you.mjs`, but
`ops/ops_view.sh` exposes it through attention panes. `ops/menu_sections.mjs` hides FOR YOU when
empty, so opening Ops without an alert has no permanent overview destination.

Operator decision (2026-10-30): HOME should be permanent as item #1 and provide the default Ops overview, including when there is no alert.

Agent decision (2026-10-30, yolo): map key 1 to HOME and retain keys 2–4, place attention below HOME, and preserve selection during live refresh. Why: this implements the requested permanent first destination while retaining the other section shortcuts and current identity-based refresh behavior. Alternatives: insert a fifth numbered section and renumber all existing shortcuts (rejected: unnecessary disruption); keep key 1 unavailable when attention is empty (rejected: fails the permanent destination requirement).

Agent decision (2026-10-30, yolo): mint HOME independently at 2 points with no prerequisites; keep-awake scope remains in the idea note until its lifetime is settled. Why: HOME is already requested and independently testable. Alternatives: couple navigation to power management (rejected: would delay an independent improvement); mint an executable keep-awake task with an assumed lifetime (rejected: the operator has not settled that product choice).

Reuse `ops/for_you.mjs` overview rendering and the existing menu-state publisher. Add the HOME
row/preview/dispatch wiring in `ops/menu_sections.mjs`, `ops/ops_view.sh` and `ops/ops_menu.zsh`.
Do not introduce another collector or polling service. Keep existing stale/unavailable semantics,
hidden action IDs, capability handling, semantic colors and bounded terminal layouts. Returning from
an action may retain the current menu-reopen behavior; live refresh must not reset the cursor.

Related completed work: EN-MVOFGMJD9TBA (grouping and keys; this deliberately revises its empty
FOR YOU omission), NF-MVOFH3VEHZ2E (overview/attention freshness), NF-MVOFH4FU2X33 (help),
EN-MVOFH5ALM0M1 (Ops as first Deck tab, a separate concept). BF-MVTHB30KYNOC and
T-MVTFIWA2UGEM concern adjacent PTY fixtures, not required feature prerequisites.

## Tests that prove it

Add `tests/ops-home.test.mjs` with pure rendering/grouping fixtures and source wiring pins;
exercise real zsh and PTY entry points using the existing helpers from `tests/ops-ui.test.mjs`
and `tests/helpers/ops-fixture.mjs`, temporary HOME and withoutOrbitEnv. Use platform skips
only for unavailable zsh/fzf/PTY tools; keep pure and source tests unconditional. The new tests
must fail without HOME. Digest the fixture repository before/after rendering. Update existing
grouping and overview assertions as needed, without weakening refresh/navigation guarantees.
Run `orbit test affected` after the final change, execute its listed files, and perform shell checks.

## UI design handoff

Follow docs/UI-DESIGN.md in the implementation session. Inputs: this task, the source idea note,
the existing Ops terminal UI, map MSAD-11A-MENU_TITLES_UNAMBIGUOUS and map
PH2CB9DF12D60C65BBEC96-S1-MENU_AVAILABILITY_FROM_CAPABILITIES. Preserve rows, stable IDs,
preview layout, focus visibility and semantic colors; no visual redesign or image assets.
States: zero/some alerts, healthy/stale/unavailable overview, narrow widths, and refreshed selection.
Create any required handoff artifacts only in the dispatched task's authorized worktree.

Mint validation: checks deliberately require the future `tests/ops-home.test.mjs`; no implementation
or acceptance marks are supplied by this backlog-only mint. The source note's Session was pending,
so origin intentionally omits session.

## Implementation decisions

Agent decision (2026-10-30, yolo): resume for one mechanical fix past the two-round limit. Why: the only red is the R16 test-module import guard that landed on main (2210e04a, PR #975) while this task was in flight, and its message names the exact fix; no behaviour is in question. Alternatives: hold the task for the operator (rejected: no operator choice exists); mint a separate task for the mapping (rejected: a one-line fixture change belongs with the test it covers).

Agent decision (2026-10-30, yolo): implement HOME directly against the existing Ops terminal design and the operator's specified navigation, with live Refero references recorded and Claude Design export pending. Why: this small change preserves the established rows, preview, focus and semantic colors and does not depend on a new visual target. Alternatives: wait for an attended Claude Design export (rejected: headless cannot obtain one and the navigation contract is settled); redesign the overview from web references (rejected: outside the explicit no-redesign scope).

Agent decision (2026-10-30, yolo): Enter on HOME refreshes its cached preview in place, with a dispatch guard that reopens Ops if HOME is accepted by a future binding. Why: it keeps the overview visible and avoids unnecessary cache teardown. Alternatives: accept HOME and always rebuild the menu (rejected: adds work for a destination already open); disable Enter without feedback (rejected: a preview refresh is useful and uses existing fzf behavior).

## Validation

AC1/AC3: HOME, grouping and operator-docs tests passed together (87 tests, no skips).
AC2 behavior is verified by the HOME fixtures (13 tests, three consecutive passes),
real zsh startup/dispatch and fzf keyboard/refresh tests, plus the existing cache-only
preview, capability and WORK-order regressions (3 passes). Zsh and ShellCheck passed.
The broad local Ops UI command also reproduced known host-load fixture failures
BF-MVSUJ8QNOGZA and BF-MVT5KLOACDTI; those tests remain intact. One HOME PTY case
failed in the combined run and passed alone and in three subsequent complete HOME
runs; the final PR evidence records its outcome. This closure remains conditional
on the final-head required ci-ok, and AC4 is deliberately unset locally.

The first functional CI attempt exposed missing coverage-map rows for the new
HOME test's imports. `tests/fixtures/review-coverage-extra/ops-home.json` now maps
its imported modules, source-wiring scripts and fixture helpers to that test.
The exact failing R16 inventory check passes locally after the correction.

Resume validation: current main is merged, including its test-module import guard.
The guard reproduced exactly the missing ANSI helper edge before the correction.
Adding `tests/helpers/ansi-env.mjs` to the HOME coverage map passes all 25 tests in
`tests/review-inventory.test.mjs`. The exact AC1, AC2 and AC3 commands pass with
22, 277 and 78 tests respectively, with no failures or skips; zsh syntax and
ShellCheck pass. Final affected-test and CI evidence is recorded
in PR #976; the archive move is only a proposed closure until final-head ci-ok and
merge, and AC4 remains unset locally.

Agent decision (2026-10-30, yolo): retain the existing worktree-refresh fixtures and record their tracked host-load failures, using focused HOME behavior checks for local AC2 evidence while required CI remains the landing gate. Why: the HOME behavior is independently verified and the unrelated fixture repairs already have tasks. Alternatives: expand this change into those repairs (rejected: overlaps separately tracked work outside HOME); skip or weaken their assertions (rejected: would remove refresh guarantees).
