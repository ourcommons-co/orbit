# KEEP AWAKE implementation target

Revision: existing Ops HOME and CONFIG components, plus the operator's 2026-10-30
keep-awake decisions. This is an extension of the existing terminal design system.
Claude Design artifact/revision/export remain pending; no new visual target is
needed for these existing rows, preview and explicit action chooser.

## Reference lock

Keep the existing terminal layout, semantic palette, stable hidden IDs, fzf focus
and key bindings. KEEP AWAKE lives beside LOAD in CONFIG. Enter opens explicit
On / Off / Back choices; focus and previews never change power state. HOME includes
"keep awake" with observed state and "Orbit" ownership, independent of project.
No new colors, bitmap assets, display-keep-on mode or generic process manager.

Refero live research: Warp style `40a9c295-7a6f-48b3-ae15-2c4d171cf8fb`
(restraint only, no web palette), Enode reachability screen
`ffc0ac77-9141-4207-b76b-f2fbe0d87cb2` (separate named choices and explanations),
Chargetrip settings flow `9269` (current state remains visible after a change).
Their web styling is not a terminal implementation target.

## Observable examples

- Empty: no record on macOS means Off; viewing never creates user state or edits
  the repository. Off describes Orbit's assertion only, not all sleep blockers.
- Loading: before the first collection show Unknown; during verified startup
  show Starting. No successful spawn or saved preference alone means On.
- Success: On requires the owned live child and its idle-system-sleep assertion.
  Screen sleep is allowed, on battery and AC; power use increases. Closing Ops
  or its terminal does not stop it. Off or restart releases it; no login enable.
- Stopping: show Stopping while release is unconfirmed, then Off only when the
  owned child has exited. Failure remains Failed and explicitly recoverable.
- Error: early child exit means Failed; failed inspection, malformed or expired
  observations mean Unknown, never a retained green On. Retry On/Off is explicit.
- Permission: private same-user state and authenticated commands; refusal is
  visible and cannot signal another process. Non-macOS shows Unsupported.
- Recovery: a second Ops instance changes shared state; next completed local
  collection republishes HOME and KEEP AWAKE without changing selection.
- Responsive/accessibility: test 30/40/60/80 columns, short panes, ANSI stripped
  labels, keyboard-only choice, visible existing focus and stable navigation.
  Text carries all state meaning; retain the existing color roles. Browser zoom,
  HTML roles and a browser WCAG audit do not apply to this terminal surface.

## Design map

Queries (project first):
- project: why Ops HOME local refresh preserves cursor and capability availability
- interfaces-and-apis: Prefer explicit observed On and Off state over implicit toggles for host keep-awake controls
- all domains: terminal keep awake user interface states usability accessible semantic html prototype

MSAD-11A-MENU_TITLES_UNAMBIGUOUS: applied to explicit On / Off / Back labels.
PH2CB9DF12D60C65BBEC96-S1-MENU_AVAILABILITY_FROM_CAPABILITIES: not applicable to
project capabilities; this is host-scoped, with an explicit Unsupported state.
SDAE-05-GIVEN_WHEN_THEN_CRITERIA: applied to the lifecycle and view examples above.
AAEG-16-THREE_UX_SURFACES is brainstorming guidance; AAPW-04A concerns HTML,
neither dictates a terminal redesign (no additional full-entry reads).

## Mechanism

Detached Node supervisor owns `caffeinate -i -w <supervisor pid>` and serves
bounded authenticated loopback requests. Its working directory is `/`, with
ignored standard streams and no agent environment. A private host/user cache and
short-lived bakery gate serialize independent callers without signaling saved
PIDs. On is observed through process identity and `pmset -g assertions`.

A bare detached caffeinate was rejected because signaling saved PIDs has an
identity race. A transient launchd job was assessed and rejected because the
local launchctl manual explicitly prohibits relying on print output as an API.
Persistent power settings have the wrong lifetime. No load slot is held.
