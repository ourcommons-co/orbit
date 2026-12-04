---
id: T-MX8KOOASR9TZ
title: Keep agy's approval prompts for interactive no-yolo Gemini launches on subscription accounts
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "buildPmLaunch({ provider: 'antigravity', ... }) in ops/pm.mjs and the interactive Gemini resume (`_gemini_resume` in ops/agents.zsh, from geminiResumePlan in ops/router_dispatch_choice.mjs) pass an explicit agy `--mode` that keeps agy's approval prompts on a Google subscription account, instead of the account's default `auto` mode, in which agy's own reviewer approves routine actions with no prompt. The cases 'pm antigravity launch pins a prompting agy mode' in tests/pm-launch.test.mjs and 'gemini resume pins a prompting agy mode' in tests/router-dispatch-choice.test.mjs assert the launched argv, and fail on the code before the fix."
    check:
      command: "grep -q 'pm antigravity launch pins a prompting agy mode' tests/pm-launch.test.mjs && grep -q 'gemini resume pins a prompting agy mode' tests/router-dispatch-choice.test.mjs && node --test tests/pm-launch.test.mjs tests/router-dispatch-choice.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "docs/PROVIDERS.md (the launch-table rows for ops/pm.mjs and ops/agents.zsh `_gemini_resume`, and the 'Soft denial and auto mode' bullet) and docs/PM.md name the mode those launches pass and the live evidence for which mode keeps the prompts (agy 1.5.23 offers accept-edits, auto and plan; whether accept-edits approves file edits without a prompt must be checked live first). The test 'interactive Gemini launch docs name their agy mode' in tests/operator-docs.test.mjs pins it."
    check:
      command: "grep -q 'interactive Gemini launch docs name their agy mode' tests/operator-docs.test.mjs && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/pm.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/router_dispatch_choice.mjs }
    - { kind: doc, ref: docs/PROVIDERS.md }
  outputs:
    - { kind: path, ref: ops/pm.mjs, ac: [AC1] }
    - { kind: path, ref: ops/router_dispatch_choice.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC2] }
    - { kind: doc, ref: docs/PM.md, ac: [AC2] }
  effects:
    writes: [ops/pm.mjs, ops/agents.zsh, ops/router_dispatch_choice.mjs, tests/pm-launch.test.mjs, tests/router-dispatch-choice.test.mjs, docs/PROVIDERS.md, docs/PM.md]
    changes: [cli-surface]
  capabilities: { required: [node-tests, macos-only], tier_hint: standard }
  consequence: high
  complexity: ordinary
---

Found while requalifying agy 1.5.23 (CH-MX8HHOUV3L73, 2026-12-04). A Google subscription account starts agy in its
`auto` mode: the subscription worker home's logs say "SetCycleMode called: auto" on every release from 1.5.18 to
1.5.23. In that mode a run without `--dangerously-skip-permissions` still reports `request-review` in `init`, but agy's
own reviewer (an LLM monitor) approves routine actions instead of asking. Live, headless, on 1.5.23, a shell command,
a file write in the workspace and a file write outside it all ran with no prompt and no denial. With
`--mode accept-edits` the command was refused as documented (tests/fixtures/antigravity/agy-1-5-23-soft-denied.ndjson).

Orbit's unattended launches are unaffected: they pass `--dangerously-skip-permissions`, and `readOutcome()` refuses
`request-review`. Two interactive no-yolo launches omit that flag so the operator approves each action, and pass no
`--mode`. One is the PM front door (`buildPmLaunch`, ops/pm.mjs, `agy --prompt-interactive`). The other is the NOT
LANDED / WORKTREES Gemini resume (`_gemini_resume`, ops/agents.zsh, `agy --resume`). On a subscription account, agy's
reviewer, not the operator, approves those sessions' routine actions. PM's read-only rule still holds through
plugin/lib/pm-guard.mjs, which runs before agy's own decision. The resume has no such guard beyond Orbit's plugin
hooks.

Root-cause hypothesis: neither launch names a mode, so the account default (`auto`) applies. To confirm it, run an
interactive session under the subscription worker home with and without `--mode <m>` and check whether a command
prompts. First check live which mode prompts for both commands and edits: accept-edits may approve edits unprompted.
