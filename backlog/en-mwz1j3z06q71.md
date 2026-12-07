---
id: EN-MWZ1J3Z06Q71
title: Add a Gemini 4 Neon xhigh profile and let the dispatch chooser pick the Gemini profile
type: EN
status: WONTFIX
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`profileById('neon-xhigh')` (lib/router/profiles.mjs) is harness antigravity, provider google, model `gemini-4-neon-xhigh`, effort `xhigh`, `paid: true`, permissions `['unrestricted-write']`, and `nativeEfforts('antigravity', 'gemini-4-neon-xhigh')` is `['xhigh']`. `RECOVERY['neon-xhigh']` is `['astra-high', 'opus-high']` and names no Google profile. chain/harnesses.mjs has the model row `gemini-4-neon-xhigh` for harness antigravity and templates/capabilities.yaml its route (tests/backlog-spec.test.mjs pins the two together), so `acceptsModel('antigravity', 'gemini-4-neon-xhigh')` holds and a BATCH plan may name it. No PREFERENCES tier lists the profile: each tier still ends in its one Gemini profile, so automatic routing never selects it and only a pinned launch or a plan's engine reaches it. An activation preview whose settings name Google lists four Gemini profiles. The case 'neon-xhigh is a pinned-only Gemini profile outside every preference tier' in tests/router-practical.test.mjs covers the profile, its recovery and the unchanged tiers; tests/harnesses.test.mjs and tests/router-grants.test.mjs name the fourth slug and profile."
    check:
      command: "grep -q 'neon-xhigh is a pinned-only Gemini profile outside every preference tier' tests/router-practical.test.mjs && grep -q 'gemini-4-neon-xhigh' tests/harnesses.test.mjs && grep -q 'neon-xhigh' tests/router-grants.test.mjs && node --test tests/router-practical.test.mjs tests/harnesses.test.mjs tests/router-grants.test.mjs tests/backlog-spec.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    covers: behaviour-test
    text: "`orbit dispatch <id> --headless --provider antigravity --profile neon-xhigh` is accepted in every place that validates the profile: bin/orbit, `_task_headless` in ops/agents.zsh, `PINNED.antigravity.profiles` and the two refusal texts in ops/dispatch_headless.mjs, and the usage text in lib/operator-help.mjs. Over the fixture activation and the stub agy it runs `agy ... --model gemini-4-neon-xhigh --effort xhigh --dangerously-skip-permissions`; run.json records `launched` as `{ harness: antigravity, model: gemini-4-neon-xhigh, effort: xhigh, model_provider: google }` and `requested` as `{ harness: antigravity, pinned: true, profile: neon-xhigh }`, and the paid reservation names the profile. Against an activation recorded before the profile existed (its `profiles` lacks neon-xhigh) the dispatch refuses before a worktree is cut, with 'Gemini profile neon-xhigh is not activated' and the `orbit router activate` command. Every refusal and usage line that lists the Gemini profiles lists four. The case 'a pinned neon-xhigh dispatch launches gemini-4-neon-xhigh at xhigh effort' in tests/dispatch-headless.test.mjs covers it."
    check:
      command: "grep -q 'a pinned neon-xhigh dispatch launches gemini-4-neon-xhigh at xhigh effort' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    covers: behaviour-test
    text: "The slug is qualified live on the adapter's checked release (`AGY_CHECKED.version` in lib/antigravity-adapter.mjs, 1.5.18 today): one unattended turn of `gemini-4-neon-xhigh` with `--effort xhigh` under a scratch worker home in a scratch git repository, a file written and a command run, its stream trimmed as the existing fixtures are into tests/fixtures/antigravity/neon-xhigh-success.ndjson. `AGY_CHECKED.facts` gains `xhigh_effort: 'observed'`. The case 'a captured neon-xhigh turn is answered at xhigh effort and priced at the Neon rate' in tests/antigravity-adapter.test.mjs replays the stream through `readOutcome` and `antigravityRunUsage`: state answered, `init` naming `gemini-4-neon-xhigh` and `always-proceed`, usage counters that reconcile, and a cost from the `gemini-4-neon` row of chain/prices.json. A fact the xhigh run shows differently from the checked ones (how thinking tokens are counted, for one) is corrected in the adapter and named in the pull request."
    check:
      command: "test -f tests/fixtures/antigravity/neon-xhigh-success.ndjson && grep -q 'a captured neon-xhigh turn is answered at xhigh effort and priced at the Neon rate' tests/antigravity-adapter.test.mjs && node -e \"import('./lib/antigravity-adapter.mjs').then(m => process.exit(m.AGY_CHECKED.facts.xhigh_effort === 'observed' ? 0 : 1))\" && node --test tests/antigravity-adapter.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    covers: behaviour-test
    text: "In the BACKLOG dispatch chooser (`_task_pick` in ops/agents.zsh), choosing 'Gemini (via Antigravity), headless' opens a second picker of the Gemini profiles pinned dispatch accepts, `carbon-medium` first and highlighted, so Enter twice runs what the row runs today. Each row's preview is `ops/router_dispatch_choice.mjs <main> <id> --gemini-preview <profile>`: the profile, its model and effort, then 'Ready to run ...' or the reason `pinnedProfileReady` gives for that profile; with no profile argument it previews carbon-medium as it does now. `_task_headless` receives the chosen profile and the result line names it; Esc in the second picker dispatches nothing. The cases 'the Gemini preview names the chosen profile and its readiness' and 'choosing a Gemini profile dispatches that pinned profile' in tests/router-dispatch-choice.test.mjs cover it: the second drives `_task_pick` with a stubbed picker, asserting `headless:T-FIXTURE00001:antigravity::::neon-xhigh` for that choice, carbon-medium for the default and no dispatch on cancel."
    check:
      command: "grep -q 'the Gemini preview names the chosen profile and its readiness' tests/router-dispatch-choice.test.mjs && grep -q 'choosing a Gemini profile dispatches that pinned profile' tests/router-dispatch-choice.test.mjs && zsh -n ops/agents.zsh && node --test tests/router-dispatch-choice.test.mjs tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC5
    covers: docs-updated
    text: "The docs name the fourth profile and say how it reaches a machine. docs/PROVIDERS.md, 'Antigravity adapter': four model rows, and the xhigh qualification with its date and release. docs/ROUTER.md: the profile beside the other three, pinned-only and in no tier. docs/ROUTER-ADOPTING.md, 'Adopting Gemini in a project': step 8 lists it, and a paragraph says that a profile an Orbit update adds is not in an activation recorded before it, with the operator's exact step (`orbit router activate --check --policy orbit-best-guess-v1 --settings <file>`, then the same command without `--check`). docs/OPS-MENU.md: 'Gemini in the dispatch chooser' describes the profile picker and its default, the headless dispatch line lists four profiles, and 'Behaviour the tests pin' names the new cases. docs/BATCH.md, 'Antigravity workers': a plan may name `gemini-4-neon-xhigh`, and the release it says the launcher checks is the checked one (it still says 1.5.17). changelog.d/en-mwz1j3z06q71.md says what the next `orbit update` adds, that the profile needs a new activation, and that nothing changes for an operator who never picks it."
    check:
      command: "grep -q 'neon-xhigh' docs/PROVIDERS.md && grep -q 'neon-xhigh' docs/ROUTER.md && grep -q 'neon-xhigh' docs/ROUTER-ADOPTING.md && grep -q 'neon-xhigh' docs/OPS-MENU.md && grep -q 'gemini-4-neon-xhigh' docs/BATCH.md && ! grep -q 'agy 1.5.17' docs/BATCH.md && test -f changelog.d/en-mwz1j3z06q71.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/profiles.mjs }
    - { kind: path, ref: chain/harnesses.mjs }
    - { kind: path, ref: lib/antigravity-adapter.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: ops/router_dispatch_choice.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: fixture, ref: tests/fixtures/antigravity/success.ndjson }
    - { kind: doc, ref: docs/ROUTER-ADOPTING.md }
  outputs:
    - { kind: interface, ref: "lib/router/profiles.mjs profile neon-xhigh", ac: [AC1] }
    - { kind: interface, ref: "orbit dispatch <id> --headless --provider antigravity --profile neon-xhigh", ac: [AC2] }
    - { kind: fixture, ref: tests/fixtures/antigravity/neon-xhigh-success.ndjson, ac: [AC3] }
    - { kind: interface, ref: "ops/router_dispatch_choice.mjs --gemini-preview <profile>", ac: [AC4] }
    - { kind: doc, ref: docs/ROUTER-ADOPTING.md, ac: [AC5] }
  effects:
    writes: [lib/router/profiles.mjs, chain/harnesses.mjs, templates/capabilities.yaml, lib/antigravity-adapter.mjs, ops/dispatch_headless.mjs, ops/router_dispatch_choice.mjs, ops/agents.zsh, bin/orbit, lib/operator-help.mjs, tests/router-practical.test.mjs, tests/harnesses.test.mjs, tests/router-grants.test.mjs, tests/dispatch-headless.test.mjs, tests/antigravity-adapter.test.mjs, tests/router-dispatch-choice.test.mjs, tests/ops-backlog.test.mjs, tests/operator-docs.test.mjs, tests/fixtures/antigravity/**, docs/PROVIDERS.md, docs/ROUTER.md, docs/ROUTER-ADOPTING.md, docs/OPS-MENU.md, docs/BATCH.md, changelog.d/en-mwz1j3z06q71.md]
    changes: [cli-surface, ops-view]
  capabilities: { required: [node-tests, shell-zsh, macos-only], tier_hint: frontier }
  consequence: high
  complexity: complex
---

The operator wants Google's Gemini 4 Neon at its highest ranked effort usable from Orbit as soon as possible
(request of 2026-11-28). Artificial Analysis' Coding Agent Index v2.1
(https://artificialanalysis.ai/agents/coding-agents/, read 2026-11-28) ranks "Antigravity CLI - Gemini 4 Neon (xhigh)"
first at 59, ahead of Claude Code with Claude Fable 5.2 (xhigh) at 58 and Codex with GPT-6.2 Astra (max) at 53, at
30.5 minutes and USD 6.86 average API cost per task. Orbit runs Neon only at `high` effort, and the BACKLOG chooser
cannot pick Neon at all.

## What is there today (checked on main at a06970a4, 2026-11-28)

- lib/router/profiles.mjs:20-22: three Antigravity profiles, `hydrogen-low`, `carbon-medium` and `neon-high`
  (`gemini-4-neon-high`), each `paid: true` with `permissions: ['unrestricted-write']`. `nativeEfforts` (line 52)
  already accepts a Gemini slug ending in `xhigh`. `RECOVERY` (line 40) has an entry per profile.
- chain/harnesses.mjs:177-179: the three model rows for harness `antigravity`; templates/capabilities.yaml has one
  route per row (tests/backlog-spec.test.mjs fails on a row without one). The harness row's `effort_values` already
  hold `xhigh`.
- `agy models` listed `gemini-4-neon-{xhigh,high,medium,low}` on 2026-11-26 (backlog/nf-mwwrkc0ochur.md, line 154), and
  the installed, checked release 1.5.18 lists `--effort (low|medium|high|xhigh|max)`. No xhigh turn has been run: the
  live qualifications ran `gemini-4-hydrogen-low`.
- chain/prices.json has a `gemini-4-neon` prefix row, so the new slug is already priced.
- The three names are written out by hand in: ops/dispatch_headless.mjs (the header comment at line 29,
  `PINNED.antigravity.profiles` at 297, the refusals at 319 and 368), bin/orbit (the usage comment at 25, lines 156-157,
  170 and 174-175), ops/agents.zsh:2268 and lib/operator-help.mjs:386. Tests pin them in tests/dispatch-headless.test.mjs
  (802, 1046), tests/operator-docs.test.mjs (2097), tests/router-grants.test.mjs (535) and tests/harnesses.test.mjs (205).
  Deriving the refusal and usage texts from one list is welcome where it is a small change; bin/orbit is POSIX sh and
  keeps its own `case`.
- ops/agents.zsh:2007 and 2022: the chooser row "Gemini (via Antigravity), headless" always launches `carbon-medium`;
  ops/router_dispatch_choice.mjs:68 fixes the preview to the same profile. tests/ops-backlog.test.mjs:420 pins that
  fixed wiring and changes with it.
- An activation lists its profile ids (`profiles` in the activation record, lib/router/activation.mjs:176), and
  `pinnedProfileReady` refuses a profile that is not in it (ops/dispatch_headless.mjs:337). An activation recorded
  before this lands stays valid and keeps its three Gemini profiles. `orbit router activate`, `gate record` and
  `requalify` refuse inside agent sessions, so the new profile reaches a machine only when the operator activates
  again. AC5 puts the exact step in docs/ROUTER-ADOPTING.md and the changelog fragment; the pull request says it too.

## What to do

Do the live run first. If Google refuses `gemini-4-neon-xhigh` for the project's key, or the checked release rejects
`--effort xhigh` beside that slug, the premise is false: record the stream and stderr here, route the task
(`premise`), and land no profile. Follow T-MWXIG6T3TR3C's method: a scratch git repository, a scratch worker home
holding only `{"modelProvider": "gemini"}`, never the operator's own HOME or its Google sign-in, the update hold set,
and a trivial brief (write one file, run one command) so the turn costs cents. The key is the project's own, resolved
the way a launch resolves it (an exported `GEMINI_API_KEY`, or the Keychain account mapped for this checkout); the
turn spends against the Google bound. If no key resolves in the session, route the task (`access`) with AC3 open
rather than landing a profile nobody has run. Trim the stream of scratch paths, the init tool list and any account
text before committing it.

Then add the profile end to end (AC1, AC2), the chooser's profile picker (AC4) and the docs (AC5). The fragment
`changelog.d/en-mwz1j3z06q71.md` is part of this task: the change is adopter-visible (a new profile and a new chooser
step), and CI refuses a direct edit to `[Unreleased]`.

## Left out, and who has it

- **The tier order.** `PREFERENCES` is untouched. The operator decided on 2026-11-26 that Gemini ranks last in each
  tier it joins "until `orbit router report` shows outcomes on Orbit's own work", and the report showed no Antigravity
  launch on 2026-11-28. Putting Neon xhigh into a tier, or ahead of another profile, is a separate operator decision.
- **A drain on Gemini.** EN-MWZ1J45QQ7BE. It takes its profile ids from pinned dispatch's list, so neither task waits
  on the other.
- **A scripted "Let Orbit decide".** NF-MWAMERLQGTM2 adds `--provider auto` and refuses it with `--profile`; that rule
  covers the new profile unchanged. It also writes bin/orbit and ops/agents.zsh: no prerequisite either way, and
  whichever lands later merges `origin/main` first.
- **Codex controls under Gemini.** T-MWY9KF0B9GJ4. The picker's preview shows whatever `pinnedProfileReady` says, so
  its earlier refusal appears here with no further change. It writes ops/dispatch_headless.mjs,
  ops/router_dispatch_choice.mjs and lib/antigravity-adapter.mjs too; no prerequisite.
- **A bounded permission mode.** T-MWWVV68MWYOZ. The new profile runs unattended with every tool call approved, under
  yolo only, as the other three do.
- **An interactive agy tab.** T-MWXIVW7VC0S2. The picker starts headless turns only. That task also writes
  ops/agents.zsh, ops/router_dispatch_choice.mjs and tests/router-dispatch-choice.test.mjs; no prerequisite.
- The DeepSeek row keeps its one fixed profile. T-MWWVV5ZCPMIV (DONE) added the Gemini row this task extends.

## Tests that prove it

- tests/router-practical.test.mjs: the named case asserts the profile's fields through `profileById`, its recovery
  onto non-Google profiles, and that the existing tier assertions (one Gemini profile per tier, last) still hold with
  four profiles; an activation built by the fixture helper (`fixtureActivation`, tests/helpers/practical-router.mjs,
  `google: true`) lists it.
- tests/dispatch-headless.test.mjs: the command run as a child process in the fixture project with a temporary HOME
  and the stub agy, asserting the argv, run.json, the reservation and the printed line; a failure mode, the
  activation without the profile, asserting the refusal text and that no worktree was cut. The existing loops over
  the Gemini profiles take the fourth.
- tests/antigravity-adapter.test.mjs: the captured stream replayed through the adapter's reader, outcome and usage
  functions. Never a live call in the suite.
- tests/router-dispatch-choice.test.mjs: the preview as a child process over a fixture activation (ready; yolo off;
  the chosen profile missing from the activation, which is the state every machine is in until the operator
  activates again), and `_task_pick` through the zsh fixture with a stubbed picker. tests/ops-backlog.test.mjs's
  source-wiring case follows the new wiring.
- tests/operator-docs.test.mjs: the usage line with four profiles.

Points: 5. The profile and its validation are mechanical; the live run, the fixture and the chooser's second step
are the weight. `consequence: high` because lib/router/profiles.mjs is on the Router's high severity list and
bin/orbit on its medium one.

## Agent decisions

Agent decision (2026-11-28, yolo): `neon-xhigh` is a pinned-only profile beside `neon-high`, in no `PREFERENCES` tier. Why: the operator's decision of 2026-11-26 keeps Gemini last in each tier until Orbit has its own outcomes, and tests/router-practical.test.mjs pins one Gemini profile per tier. Alternatives: replace `neon-high` with `neon-xhigh` in the complex tier (rejected: it changes what automatic routing spends with no outcome on Orbit's own work); add it to the consequential tier on the benchmark's strength (rejected: reordering tiers is the operator's decision, and an external benchmark is not Orbit's outcomes).
Agent decision (2026-11-28, yolo): the chooser asks for the Gemini profile in a second picker with `carbon-medium` first. Why: Enter twice then does what the row does today, and the chooser keeps one row per provider. Alternatives: one chooser row per Gemini profile (rejected: four rows for one provider crowd the list, and each new profile adds another); change the row's fixed profile to `neon-xhigh` (rejected: it raises the cost of today's default without the operator choosing it).
Agent decision (2026-11-28, yolo): `neon-xhigh` recovers onto `astra-high`, then `opus-high`, as `neon-high` does. Why: the recovery table already sends the strongest Gemini profile there, and no Gemini profile recovers onto Google. Alternatives: no recovery entry (rejected: a failed paid turn would end with no stronger attempt while `neon-high` has one); recover onto `neon-high` (rejected: the tests pin that a Gemini profile never recovers onto a Google profile).
Agent decision (2026-11-28, yolo): the qualification is one live success turn on the new slug, with no repeat of the soft-denial, missing-key or terminal-escape runs. Why: those facts belong to the release and were observed on 1.5.18; only the slug and its effort are new. Alternatives: repeat the full fact set on the xhigh slug (rejected: it spends the operator's balance to observe again what does not depend on the model); add the profile with no live run because `agy models` lists the slug (rejected: a listed slug has never been run here, and the adapter's rule is observed facts).
Agent decision (2026-11-28, yolo): one feature task holds the profile and the chooser step, as the operator's request put them. Why: the chooser's new option is the profile, and the docs and the changelog fragment describe both together. Alternatives: a second ops-view task for the picker (rejected: two pull requests over the same lines of ops/agents.zsh and docs/OPS-MENU.md for one adopter-visible change); only the profile, leaving the chooser fixed (rejected: the operator asked to pick Neon from the chooser).

## Clean-slate verification (2026-11-30)

Remains TODO: the original AC1 check exits 1 because its named pinned-only regression no longer exists. The current lib/router/profiles.mjs explicitly includes neon-xhigh in PREFERENCES.complex and PREFERENCES.consequential; tests/router-practical.test.mjs now asserts that promotion. AC1's requirement that no tier selects it is therefore false on HEAD, even though the profile, pinned dispatch and captured qualification have landed. Do not restore an older routing policy or mark the original criterion met to force closure. Reconcile the superseded pinned-only acceptance claim before closing this task.

The current replacement regression, `node --test --test-name-pattern='gemini profiles lead implementation tiers and recover off-provider' tests/router-practical.test.mjs`, passes (1 test), confirming the automatic-tier policy that superseded the pinned-only claim.

Rechecked after the reconciliation rebase onto runtime HEAD 2d9fe96: AC2, AC3, AC4 and AC5 commands all exit 0. AC1 exits 1 at its missing pinned-only test-name guard; the automatic-tier regression above passes. These passes do not discharge the contradictory AC1 requirement.

Operator decision (2026-12-07): close WONTFIX — superseded: `neon-xhigh`, `neon-sub-xhigh`, and `--gemini-preview` already shipped under v2 routing.
