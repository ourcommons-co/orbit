# Grouped Ops menu implementation

Spec: [reviewed handoff](../../design/ops-menu-v2/README.md), task EN-MVOFGMJD9TBA.

Keep the shell row renderer and cache collectors. A pure `menu_sections.mjs`
adapter groups their rows and computes navigation from the displayed snapshot.
Use fzf 0.73's `{*f}` snapshot for transforms, never interpolate labels into actions.
Retain hidden IDs, availability guards, tracking and all shipped destinations.

- [x] Add regression fixtures for section order, opaque attention rows, unavailable
  actions, separators at boundaries, reload removal, and 40/60/80-cell fitting.
  Run the new suite and confirm it fails against the old menu.
- [x] Implement grouping, whole-row spacing, section navigation and activation
  guards. Keep attention collection and help invocation in their successor tasks.
- [x] Update the real zsh wiring and PTY assertions. Centre the wordmark, move
  checkout context to PULL, align icons, and trim rows and footer to cell width.
- [x] Update operator docs and review coverage, run affected suites and shell
  checks, mark local ACs and propose task closure. Review before committing.
- [ ] Push, create the PR and queue the authorized merge. Record each CI attempt
  and final-head ci-ok evidence in its body; keep local AC6 unset.

Review focus: snapshot changes between publication and fzf reload; unavailable
first rows; separators at both edges and consecutive separators; labels containing
shell/fzf metacharacters; narrow/short terminals with optional attention/help.

Reference lock: the supplied handoff and offline mock own the four-section order,
compact cell layout, TokyoNight role colours and centred wordmark. No new visual
direction or data sources are introduced.

Review outcomes: fixed zsh’s empty local ORBIT_MAIN with a real cache-assembly
regression. Tick recovery stores an ID as data and resolves it at load against the
new displayed snapshot; the next-surviving-row PTY failed before this change and
passes on fzf 0.73. Updated stale operator action-number references.

Local validation: all 802 tests in the 20 affected suites passed without skips;
ShellCheck and zsh syntax checks passed. AC1–AC5 are marked and the task closure is
proposed. AC6 stays unset locally; the PR body will carry final-head CI evidence.
