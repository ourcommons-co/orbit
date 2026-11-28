---
id: NF-MVUDMJGZH1XQ
title: Control macOS keep-awake from Ops with live HOME status
type: NF
kind: ops-view
tags: [ui]
status: DONE
owner: agent
stream: implement
points: 5
depends_on:
  - EN-MVUDFV8OFX13
blocked_reason: null
created: 2026-10-30
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-30-give-ops-panel-a-default-landing-item-atm-the-de.md" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "The main Ops menu exposes a KEEP AWAKE control and HOME shows the observed state for the host running Ops. Pure rendering fixtures cover Off, Starting, On, Stopping, Failed, Unknown/stale and Unsupported; labels distinguish Orbit's assertion from a guarantee about all system sleep. Preview explains screen sleep is allowed, the lifetime, and power use. Narrow layouts and ANSI-stripped output remain readable. Reading/rendering status writes nothing to the project repository."
    check:
      command: "test -f tests/ops-keep-awake.test.mjs && node --test tests/ops-keep-awake.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Initially disabled on macOS. Explicit On starts an idle-system-sleep assertion without a terminal tab or display/disk sleep assertion and without persistent system power-setting changes. It continues across navigation, menu cache teardown, Ops exit and launching-terminal closure until explicit Off or restart. It does not auto-enable after restart. Off releases only the assertion owned by this feature. Exercise the actual control/lifecycle entry points with a controlled OS-process boundary; prove survival after the launching shell exits and release on Off."
    check:
      command: "test -f tests/keep-awake.test.mjs && node --test tests/keep-awake.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "All Ops instances for the same OS user on the same host share status and control, including different project checkouts. Concurrent/repeated On produces one owned assertion; repeated Off is safe. Stale/corrupt records, reboot/boot-identity change, PID reuse and competing On/Off cannot kill an unrelated process or turn a saved intention into an On status. Failed startup, early child exit, missing caffeinate and failed inspection/stop produce truthful recoverable states. State and lock files live outside project repositories with safe atomic ownership handling."
    check:
      command: "test -f tests/keep-awake.test.mjs && node --test tests/keep-awake.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "The existing local Ops refresh path observes changes made by another Ops window and unexpected helper exit within its next completed local refresh. Reuse existing publication/navigation patterns; do not create an independent UI polling service. Fixture tests drive source wiring and real zsh entry points, preserving selection on refresh and keeping HOME available. Non-macOS hosts report unsupported without invoking macOS commands or failing Ops startup."
    check:
      command: "test -f tests/ops-keep-awake.test.mjs && test -f tests/keep-awake.test.mjs && node --test tests/ops-keep-awake.test.mjs tests/keep-awake.test.mjs tests/ops-home.test.mjs tests/ops-menu-sections.test.mjs && zsh -n ops/ops_menu.zsh && shellcheck -S warning ops/ops_view.sh"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md documents KEEP AWAKE, its host/user scope, On/Off, status/error meanings, screen-sleep behavior, battery/AC behavior, lifetime and recovery. Behaviour the tests pin names the new tests. Help/glossary reflect the control. CHANGELOG.md under Unreleased says the next orbit update adds an opt-in control, disabled by default, with Off as the opt-out. Document idle-sleep limits without promising closed-lid operation or overriding explicit sleep; distinguish persistent OS settings as a separate user choice."
    check:
      command: "rg -q 'KEEP AWAKE' docs/OPS-MENU.md && rg -q 'ops-keep-awake.test.mjs' docs/OPS-MENU.md && rg -i -q 'keep.awake' CHANGELOG.md && test -f tests/ops-keep-awake.test.mjs && node --test tests/ops-keep-awake.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The final PR head's required ci-ok check passes; name its run ID, head SHA and result in the PR body and leave suite-green unset until evidence exists. Run affected tests and required shell checks per AGENTS.md. Unit agents do not run npm test locally."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c07-6690-7150-9757-5c6e83c964a7, usage: { input: 167422, cache_read: 9526528, output: 64869 } }
---

Let the operator keep unattended agent work running on the Mac hosting Ops without a stray
terminal running caffeinate. Provide an explicit main-menu control and current status in HOME.
The setting concerns this host and OS user, not an individual project or a remote machine viewed
from this terminal. Start disabled. When enabled, prevent idle system sleep on battery or AC while
allowing the display to sleep; state that continued wakefulness uses more power in the preview.

Operator decision (2026-10-30): Expose sleep prevention through Ops, hide the supporting process from terminal tabs, and keep its status current in the Ops view.

Operator decision (2026-10-30): Scope keep-awake to macOS, allow the screen to sleep, and keep it enabled after Ops closes until switched off or the machine restarts. Give the implementing agent researched options and discretion over the implementation mechanism.

Agent decision (2026-10-30, yolo): mint keep-awake as a 5-point ops-view task depending on EN-MVUDFV8OFX13, with a main-menu control and status in HOME. Why: the shared host lifetime needs lifecycle/concurrency coverage and the status integration consumes HOME. Alternatives: combine both changes in one task (rejected: navigation is independently deliverable); declare no dependency while requiring HOME integration (rejected: the integration would lack its target).

## Researched options and implementation discretion

1. Recommended starting point: an Orbit-owned detached `caffeinate -i` helper. Apple's manual
   says `-i` prevents idle system sleep and its assertions end when caffeinate exits. Validate
   launch readiness, ownership and lifetime rather than assuming a successful spawn proves On.
2. If it simplifies reliable identity/readiness/termination, use a small Orbit supervisor owning
   the same assertion. This is an engineering alternative, not a requirement for another service.
   Choose the smallest approach that passes the lifecycle and concurrency criteria, and record why.
3. Persistent OS settings are a documented alternative for operators, but do not implement this
   toggle by changing them: their persistent machine-wide lifetime differs from the accepted scope.

Apple's source manual, also checked with local `man caffeinate`:
https://raw.githubusercontent.com/apple-oss-distributions/PowerManagement/main/caffeinate/caffeinate.8
The flags are distinct: `-d` prevents display sleep, `-m` disk sleep, `-s` is AC-only system-sleep
prevention, `-t` adds a timeout, and `-w` releases on the target PID's exit. Consequently `-dims`
does more than requested, and tying `-w` to the Ops PID would violate the accepted lifetime.
A supervisor-PID binding may be used if its lifetime satisfies the task.

Apple's persistent laptop/desktop setting reference:
https://support.apple.com/guide/mac-help/set-sleep-and-wake-settings-mchle41a6ccd/mac
Prior art for separate computer/display controls and explicit mode/status:
https://learn.microsoft.com/en-us/windows/powertoys/awake
Borrow the separation and observable state, not Windows implementation details.

No timers, scheduled wake, login auto-enable, battery cutoff policy, Linux/Windows backend,
display-keep-on option, or changes to permanent power settings are required. Do not claim
protection against every sleep cause or closed-lid operation. Unsupported platforms must remain
usable. A helper failure is visible and recoverable; do not silently preserve a green On flag.

## Existing seams and boundaries

- EN-MVUDFV8OFX13 supplies HOME, hence the dependency. Integrate status into that landed view.
- `ops/ops_menu.zsh` owns menu actions and local cache publication. `_ops_cache_stop` runs before
  opening selected actions, so it cannot own the keep-awake helper's lifetime.
- `ops/menu_sections.mjs`, `ops/ops_view.sh`, `ops/menu_state.mjs` and the HOME/overview code own
  grouped rows, rendering and publication. Keep cursor state and stable IDs during updates.
- NF-MVOFH3VEHZ2E established local collector reuse and coherent freshness; reuse that refresh
  path rather than a new UI poller. A necessary process supervisor is separate from UI polling.
- `plugin/lib/state.mjs` provides atomic-write/locking patterns. `ops/load.mjs:31–49` demonstrates
  process-start identity checks. Assess reuse; do not make this helper hold a load slot.
- `ops/clean_view.mjs:170–172` treats caffeinate as quiet. Preserve that behavior; if a supervisor
  is introduced, ensure it is not mistaken for a task agent or a worktree hold.

## Tests that prove it

Add `tests/keep-awake.test.mjs` for the real control/lifecycle entry points, using temporary HOME,
scratch checkouts and `withoutOrbitEnv` from existing fixtures. Stub only OS process/power
boundaries, not the module under test. Use a real controlled child to prove detached lifetime
and cleanup, with deterministic barriers for simultaneous enable/disable and early exit. All
children must be cleaned up by the test owner. Never change the operator machine's power policy
or assert a real keep-awake request in tests. Inject boot identity and process observations for
restart, stale identity, PID reuse, failed inspection and unsupported-platform cases.

Add `tests/ops-keep-awake.test.mjs` for pure row/pane content, read-only repository digests,
source-level wiring pins and real zsh fixture entry points behind the existing availability skip.
Drive two independent control callers to prove shared state, change the helper state outside the
menu, then assert the next local refresh shows it without cursor movement. Include narrow widths,
unavailable data, unsupported platform and rendering before startup completes.

Run `orbit test affected` after the last implementation change and the files it lists. Run zsh -n
and ShellCheck on changed shell files. Mint check commands require the future test files so they
cannot pass merely because existing unrelated tests are green; leave done marks unset.

## UI design handoff

Follow docs/UI-DESIGN.md in the dispatched task's worktree. Inputs: this task and idea note,
existing Ops terminal rows/HOME, the Apple/PowerToys references above, and maps
MSAD-11A-MENU_TITLES_UNAMBIGUOUS and
PH2CB9DF12D60C65BBEC96-S1-MENU_AVAILABILITY_FROM_CAPABILITIES. Preserve the current terminal
layout, semantic colors, focus visibility and concise state labels. The implementer chooses the
exact menu placement and On/Off interaction consistent with explicit state and no accidental toggle
on focus. Cover Off/Starting/On/Stopping/Failed/Unknown/Unsupported. No bitmap assets or redesign.
Any required handoff artifacts belong in the implementation worktree, not this brainstorm.

The source note's Session was pending at mint, so origin intentionally omits session.

## Additional observed context

The source brainstorm's read-only process investigation on 2026-10-30 found two existing
`caffeinate -dims` processes (one detached, one terminal-owned), both holding macOS power
assertions; a transient agent-owned caffeinate also appeared. See the idea note for the dated
evidence. This reinforces AC1/AC3: Off means this feature's assertion is off, not that nothing
else prevents sleep. Do not automatically adopt or terminate external helpers. A compact
read-only existing-assertions detail is an implementation option, not a requirement to build
a general runtime/process manager. That broader view remains unminted pending demonstrated need.

Agent decision (2026-10-30, yolo): use a detached Node supervisor with authenticated loopback control and a directly owned caffeinate -i child bound to the supervisor with -w. Why: ownership and release avoid signaling a saved PID, readiness observes the real idle-sleep assertion, and no UI polling service or load slot is needed. Alternatives: a bare detached caffeinate (rejected: safe termination has a saved-PID race); transient launchd job (rejected: launchctl's local manual explicitly disclaims print output as a production API); persistent power settings (rejected: wrong scope and lifetime).

Agent decision (2026-10-30, yolo): reuse existing Ops rows, preview, explicit chooser and semantic colors with KEEP AWAKE beside LOAD, Back initially selected and observed status in HOME. Why: the operator requested an existing-terminal extension without a redesign; the Refero skill supports an existing design-system direct build. Alternatives: toggle immediately on Enter (rejected: an explicit On/Off chooser communicates scope and avoids accidental reversal); defer the existing-component implementation for a new visual design (rejected: no new visual target is required).

Claude Design remains unavailable and its export is recorded pending, not complete.
