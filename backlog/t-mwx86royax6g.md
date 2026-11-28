---
id: T-MWX86ROYAX6G
title: Make Reflection and DeepSeek optional in a Router activation, as Google is
type: EN
kind: feature
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "activationPreview (lib/router/activation.mjs) treats Reflection and DeepSeek as Google is treated. A settings file naming bounds.reflection opts Reflection in, and then beam-low, the mirror build, G1 for surface mirror, the mirror-profile record and a current provider-enforced reflection bound are all required. One naming neither leaves beam-low out of record.profiles and the grants, and requires none of them. Likewise, settings naming homes.deepseek or bounds.deepseek opt DeepSeek in, requiring flash-none, flash-low, pro-high, the dedicated home and its catalogue, DEEPSEEK_API_KEY, the deepseek-tools record and a current deepseek bound; settings naming neither leave those profiles out and require none of them. The record names the providers it left out. The opt-in signal is the settings file, never activation's own default homes. The case 'reflection and deepseek are optional like google' in tests/router-grants.test.mjs covers each provider in and out, through activationPreview and orbit router activate --check."
    check:
      command: "grep -q 'reflection and deepseek are optional like google' tests/router-grants.test.mjs && node --test tests/router-grants.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A settings file that names every provider, as the current one does, produces the same activation record as before the change: the case compares activationPreview's record for the existing fixture settings (tests/helpers/practical-router.mjs) with the record captured from the base commit, and a record written before the change still reads, routes and renews. An expiring Reflection or DeepSeek bound in an opted-in settings file still blocks with the fitting --days, as now."
    check:
      command: "grep -q 'every provider named keeps the activation record unchanged' tests/router-practical.test.mjs && node --test tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "With Reflection left out, automatic selection in the small tier picks the next eligible profile (flash-low), and with DeepSeek also out it picks sol-low, as PREFERENCES orders them. A pinned DeepSeek dispatch (orbit dispatch --headless --provider codex --profile pro-high) under an activation without DeepSeek refuses before cutting a worktree, saying DeepSeek is not in the current activation and naming the settings keys that opt it in; a Mirror dispatch under an activation without Reflection runs its fixed configuration, as an unactivated harness does. Cases in tests/router-practical.test.mjs ('a provider left out of the activation hands its tier to the next profile') and tests/dispatch-headless.test.mjs ('DeepSeek refuses when the activation leaves it out')."
    check:
      command: "grep -q 'a provider left out of the activation hands its tier to the next profile' tests/router-practical.test.mjs && grep -q 'DeepSeek refuses when the activation leaves it out' tests/dispatch-headless.test.mjs && node --test tests/router-practical.test.mjs tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md and docs/ROUTER-ADOPTING.md no longer say partial activation is refused or that every provider must be ready: they say each paid provider (Reflection, DeepSeek, Google) is in or out per activation by its settings keys, what opting in requires, how selection falls through when one is out, and how to opt one out (remove its keys and activate again)."
    check:
      command: "! grep -q 'Partial activation is refused' docs/ROUTER-ADOPTING.md && grep -q 'in or out per activation' docs/ROUTER.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "changelog.d/t-mwx86royax6g.md has one bullet: after the next orbit update, an activation whose settings leave out Reflection or DeepSeek activates without that provider's profiles instead of refusing; settings that name them activate exactly as before."
    check:
      command: "test -f changelog.d/t-mwx86royax6g.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/activation.mjs }
    - { kind: path, ref: lib/router/profiles.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: tests/helpers/practical-router.mjs }
  outputs:
    - { kind: interface, ref: lib/router/activation.mjs activationPreview per-provider opt-in, ac: [AC1, AC2] }
    - { kind: interface, ref: Router selection and pinned dispatch with a provider left out, ac: [AC3] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC4] }
    - { kind: doc, ref: docs/ROUTER-ADOPTING.md, ac: [AC4] }
    - { kind: doc, ref: changelog.d/t-mwx86royax6g.md, ac: [AC5] }
  effects:
    writes: [lib/router/activation.mjs, ops/dispatch_headless.mjs, tests/router-grants.test.mjs, tests/router-practical.test.mjs, tests/dispatch-headless.test.mjs, tests/helpers/practical-router.mjs, docs/ROUTER.md, docs/ROUTER-ADOPTING.md, changelog.d/t-mwx86royax6g.md]
    changes: [config-schema, cli-surface]
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: ordinary
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 35.000121, session: 420f809d-d905-457c-9fa0-d998be1cefb5, usage: { input: 196, cache_creation: 307939, cache_read: 23986181, output: 97064 }, context_pct: 33.8 }
---

**Due before 2026-12-01.** Reflection's free beta ends then and its bound in the operator's settings lapses with it.
Today that blocks the whole activation, so automatic routing stops for every harness, not just Mirror.

A Router activation is all-or-nothing for every paid provider except Google: ROUTER.md says "no technical or spending
gate may be bypassed to enable only part of the agreed rollout", from the operator-approved 2026-11-09 amendment
("build and verify the complete integration, then activate"). NF-MWWRKC0OCHUR made Google the one exception: a
settings file that names `homes.google` or `bounds.google` opts it in, with all of its evidence required, and one that
names neither leaves the Gemini profiles out (lib/router/activation.mjs, `activationPreview`, the `google` flag; the
record for non-Google settings was verified byte-identical to the base commit). Extend the same pattern to Reflection
(`bounds.reflection`; it has no home) and DeepSeek (`homes.deepseek` or `bounds.deepseek`).
Then a lapsed or absent provider costs only its own profiles, and PREFERENCES' order already says what runs instead.

What stays required whatever the settings: Claude and Codex (OpenAI), their builds, child boundaries and G1, the
shared verification records (unattended-launches, native-children, managed-children, runtime-recovery, paid-budget),
and the TypeSafe bound (advice). The Mirror harness's build, G1 and the mirror-profile record follow Reflection, since
`beam-low` is Mirror's only profile; deepseek-tools follows DeepSeek.

Operator decision (2026-11-26): make Reflection and DeepSeek optional per activation, as Google is ("Sounds good. Do it
for reflection and deepseek too"). This revises the all-or-nothing rule of the 2026-11-09 amendment for paid providers.

How the operator then renews: remove `bounds.reflection` from `~/.orbit/router/rollout-2026-11-26/activation.json`
until Reflection's Developer balance is topped up and evidenced like DeepSeek's
(`rollout-2026-11-21/deepseek-allowance-evidence.json`), then add it back.

Agent decision (2026-11-26, yolo): The record carries `left_out` only when DeepSeek or Reflection is out, and then lists every paid provider left out, Google included. Why: AC2 needs the record for settings that name DeepSeek and Reflection to stay byte-identical, and those settings leave Google out. Alternatives: write `left_out` on every record (rejected: changes every existing record and fails AC2); list only DeepSeek and Reflection (rejected: a list that omits a provider that is out reads as though Google were in).

Agent decision (2026-11-26, yolo): A left-out Reflection or DeepSeek is a preview warning, printed by `orbit router activate` and listed in `--check`; a left-out Google is not. Why: the operator learns at activation that a provider is out, through the channel that exists. Alternatives: a new line on the activate command's stdout (rejected: new output on a line other tools match); no notice (rejected: a silent partial activation is what the old rule guarded against); warn for Google too (rejected: adds a warning to every existing activation whose settings did not change).

Agent decision (2026-11-26, yolo): `admitPaidLaunch` (lib/router/unattended.mjs, outside the task's listed writes) reserves nothing for a harness the activation holds no profile on. Why: without it a Mirror dispatch under an activation without Reflection refuses with `paid-exposure-unbounded`, against AC3; the function serves headless dispatch and the BATCH launch site, so both behave alike. Alternatives: pass no activation from ops/dispatch_headless.mjs alone (rejected: a Mirror BATCH unit would still refuse, so two launch sites would disagree); keep refusing an unbounded Mirror launch (rejected: contradicts AC3).

Agent decision (2026-11-26, yolo): `profileReadiness` gives a profile outside the activation one reason, "not in the current activation", and no others. Why: a decision's exclusions otherwise list a missing build, key and allowance for a provider left out on purpose. Alternatives: keep every reason (rejected: it tells the operator to fix parts that are not broken); filter the reasons in lib/router/practical.mjs (rejected: the pinned dispatch and selection would then describe the same profile differently).

Agent decision (2026-11-26, yolo): `orbit router guard-check --provider deepseek` refuses when the activation leaves DeepSeek out (ops/router.mjs, outside the task's listed writes). Why: the record then has no DeepSeek home, and the check would run against no worker home and could report "verified". Alternatives: leave it (rejected: a pass that inspected the wrong home); fall back to the default home path (rejected: the settings file is the only opt-in signal).

Agent decision (2026-11-26, yolo): Two existing assertions in tests/router-practical.test.mjs that expected a `deepseek:` blocker from settings naming no DeepSeek key now name `homes.deepseek`. Why: they tested that a paid provider's bound is never invented, which still holds once the provider is opted in. Alternatives: delete the assertions (rejected: loses the check that an opted-in provider needs its own bound); assert no DeepSeek blocker (rejected: AC1's case already proves the left-out side).
