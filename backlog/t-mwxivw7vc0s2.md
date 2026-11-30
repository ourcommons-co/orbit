---
id: T-MWXIVW7VC0S2
title: Resume a Gemini conversation in an interactive agy tab
type: EN
kind: ops-view
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: A pure resume preview identifies the recorded Gemini conversation, its worktree and the agreed Google identity. With a missing conversation or unavailable identity, the preview explains the refusal. Browsing leaves the project and both homes unchanged.
    check: { command: "grep -q 'Gemini resume preview identifies the conversation and home' tests/router-dispatch-choice.test.mjs && node --test tests/router-dispatch-choice.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: view-test
    text: Selecting resume for an idle Gemini run opens one interactive agy tab in its worktree with the recorded conversation and the agreed home. Cancel, a live holder, a missing session or an unavailable home opens no tab. Interactive launch omits the unattended permission flag.
    check: { command: "grep -q 'an interactive agy tab resumes the recorded conversation' tests/router-dispatch-choice.test.mjs && zsh -n ops/agents.zsh && node --test tests/router-dispatch-choice.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: The Ops menu documents the resume action, the operator's decision about the Google identity and HOME, and the named resume tests under Behaviour the tests pin.
    check: { command: "grep -qi 'interactive agy tab' docs/OPS-MENU.md && grep -q 'Gemini resume preview identifies the conversation and home' docs/OPS-MENU.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/antigravity-adapter.mjs }
  outputs:
    - { kind: interface, ref: interactive Gemini resume preview and chooser action, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: [ops/agents.zsh, ops/router_dispatch_choice.mjs, tests/router-dispatch-choice.test.mjs, docs/OPS-MENU.md]
    changes: [ops-view]
  capabilities: { required: [node-tests, shell-zsh], tier_hint: frontier }
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence (it writes ops/router_dispatch_choice.mjs); it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Nothing else was changed. Every non-suite check was run at this head and fails today, as it should.

T-MWWVV5ZCPMIV adds a headless Gemini chooser row. A completed Antigravity run already stores its
conversation ID in `run.json` as `session` and its checkout as `worktree`. Resume that conversation
through the shared chooser after the live-holder check. Confirm the resume syntax against the
qualified agy build. Starting a fresh conversation does not count as resume.

Resolve the identity decision with the operator before enabling interactive resume. Headless agy
uses a dedicated Google worker HOME. Using the operator's HOME in a tab can read their personal
Google sign-in and may expose a different conversation store. Record the chosen identity and how
the original conversation is available to it. The headless activation alone authorizes only its worker.

Use a fixture run record, separate throwaway homes and a stub agy. Pin the zsh function at source
and run it against a throwaway checkout when zsh is available. Check the tab's argv, working
directory and HOME, and compare file digests before and after preview and refused selections.


## Outcome (2026-11-30)

Already implemented in the source imported at 8dc50aa. All three non-suite criterion commands pass against runtime HEAD 2d9fe96: the pure recorded-conversation/home preview, interactive agy resume with refusal/cancel handling and the documented action; ops/agents.zsh also passes zsh -n. Closure is proposed with this reconciliation; suite-green stays locally unset and the final reconciliation PR head ci-ok is the acceptance evidence.
