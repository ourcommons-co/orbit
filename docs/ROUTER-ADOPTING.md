# Activate the Router in an adopter project

[Documentation index](README.md) · [Router reference](ROUTER.md)

Use this runbook in a project that already adopts Orbit. Run commands from that
project's main checkout, using the installed Orbit release. Orbit's own activation
is not inherited: a different project starts with no gate records, qualifications
or activation. These steps enable `orbit-best-guess-v2` for future unattended
selection. Interactive model choices and existing BATCH snapshots stay binding.
A project already activated under `orbit-best-guess-v1` re-activates as
[Moving from orbit-best-guess-v1](#moving-from-orbit-best-guess-v1) says.

Activation, gate recording and live requalification are operator acts. Run their
write commands from your own terminal; they refuse inside agent sessions. An agent
can prepare the configuration pull request, evidence and read-only previews.

## 1. Land the project configuration

Open a configuration pull request in the adopter project. Merge these keys into
its existing `.orbit/config.json`, preserving the other project settings:

```json
{
  "router": {
    "mode": "automatic",
    "policy": "orbit-best-guess-v2"
  }
}
```

Land the pull request through that project's normal review and pull it into the
main checkout before continuing. The main checkout sets the mode ceiling; setting
`automatic` only in a worktree cannot raise it. With this policy and no current
activation, automatic runs fixed until activation exists. The configuration alone
does not authorize the practical policy's profiles or paid requests.

Inspect the configuration from the checkout that will dispatch work:

```sh
orbit config get router.mode
orbit config get router.policy
orbit status
```

Expect `automatic`, `orbit-best-guess-v2`, and initially no activation in status. A config
that already names `orbit-best-guess-v1` needs no new pull request: it still opts in, and
routing runs v2.
Keep worker home paths, account evidence and credentials out of this pull request.

## 2. Prepare this machine's workers and provider bounds

Make `claude`, `codex` and `mirror` available and authenticated for their intended
accounts. If different terminals resolve different installations, put symlinks named
`codex`, `claude` or `mirror` under `~/.config/orbit/cli-bin/`. Link to the
installer’s stable entry point so it follows the installed release. Ops, dispatch,
drain and router commands put this directory first on their search path. Removing
the directory restores ordinary lookup.

To follow compatible CLI upgrades, set `"autoProbeUpdates": true` in the operator's
activation settings and activate from your terminal. A headless dispatch (including one
started by a drain) or an unattended launch checks the installer entry points in
`cli-bin` during the active grant. A new stable Claude or Codex version uses subscription
turns to run the scratch child, tool-denial and receipt checks. For Mirror, Orbit
compares the installed console script, CLI, worker and guest helper with the qualified
macOS arm64 payload. A release with changed Mirror code requires new adapter evidence.

Orbit saves one result per activation, harness and build under
`~/.orbit/router/cli-upgrades/`. After a failed or interrupted check the usual build
fallback applies. A new activation gets its own evidence directory. Setting
`autoProbeUpdates` to false in the next activation turns the automatic checks off.

Record the exact version outputs for compatibility evidence:

```sh
claude --version
codex --version
mirror --version
orbit router provider-home --provider openai --check
orbit router provider-home --provider openai
CODEX_HOME="$HOME/.orbit/router/workers/openai" codex login
```

The OpenAI worker requires its own subscription login in its dedicated home; do
not copy the operator's Codex home. Its preparation installs and trusts Orbit's
user-level Codex hooks (`hooks.json`, refreshed on `orbit update` too), copies no
credentials and refuses the operator's Codex home. Custom worker locations go in
the settings below, using absolute paths. A JSON string does not expand `$HOME` or `~`.

DeepSeek is retired from Orbit ([ROUTER.md](ROUTER.md#practical-unattended-routing)): it is no
provider to prepare or opt in. A machine set up for it earlier keeps working without it; to
clean up, remove `homes.deepseek`, `bounds.deepseek` and the `deepseek-tools` record from the
settings and activate again, unset `DEEPSEEK_API_KEY`, and delete
`~/.orbit/router/workers/deepseek` by hand.

Supply `TYPESAFE_API_KEY`, and `REFLECTION_API_KEY` for Reflection if you opt it in ([section 5](#5-preview-resolve-every-blocker-then-activate)), through the
launch environment. On macOS you can also map the absolute main checkout path to a
Keychain account in `~/.config/orbit/router-keychains.json`, for example
`{"/absolute/project": "orbit-router"}`. Store each key as a generic password
under that account with the environment variable name as its service. Dispatches
and drains can then read the selected provider’s key without shell initialization.
An exported key takes precedence. Remove the project entry to opt out. Verify the
Mirror build against the [qualified writable profile](ROUTER.md#practical-unattended-routing);
Mirror cannot satisfy a read-only review boundary.

For each paid provider establish a current provider-enforced maximum with an
evidence reference and expiry. An observed balance, estimate, timeout or polling
stop does not establish that maximum. A verified free plan that refuses exhausted
requests may use `provider-free-allowance` with `usd: 0`; requalify if it becomes
paid. See [provider bounds](ROUTER.md#practical-unattended-routing) for the pinned,
expiring TypeSafe single-request alternative. The example below uses explicit
provider allowances for both providers rather than relying on that default.

## 3. Build the settings and collect compatibility evidence

Create a private JSON file outside Git, for example
`$HOME/.orbit/router/adopter-activation.json`. The following is its shape, not
passing evidence. Replace every placeholder, including future ISO expiries, with
verified values. The USD 5 bounds are examples of enforced limits to establish,
not authorizations this document grants.

```json
{
  "homes": {
    "openai": "<absolute dedicated OpenAI home>"
  },
  "bounds": {
    "reflection": { "kind": "provider-allowance", "usd": 5, "reference": "<Reflection enforced limit evidence>", "expires_at": "<future ISO timestamp>" },
    "typesafe": { "kind": "provider-allowance", "usd": 5, "reference": "<TypeSafe enforced limit evidence>", "expires_at": "<future ISO timestamp>" }
  },
  "boundaries": [],
  "verification": {
    "unattended-launches": { "policy": "orbit-best-guess-v2", "result": "pass", "reference": "<native launch evidence>" },
    "native-children": { "policy": "orbit-best-guess-v2", "result": "pass", "reference": "<Claude native child evidence>" },
    "managed-children": { "policy": "orbit-best-guess-v2", "result": "pass", "reference": "<Codex managed child evidence>" },
    "runtime-recovery": { "policy": "orbit-best-guess-v2", "result": "pass", "reference": "<verified recovery evidence>" },
    "paid-budget": { "policy": "orbit-best-guess-v2", "result": "pass", "reference": "<reservation and budget evidence>" },
    "mirror-profile": { "policy": "orbit-best-guess-v2", "result": "pass", "reference": "<native Mirror profile evidence>" }
  }
}
```

This example opts in to Reflection. Each paid provider is in or out by its keys
here: leave out `bounds.reflection` to activate without Reflection (then
`mirror-profile` and Mirror's G1 are not needed). Section 5 says what each choice requires.

Collect evidence for each named surface on the intended clients and permissions;
exercise request, decision, applied native settings, artifact and independent
acceptance. A fixture result alone cannot substitute for native compatibility.
Only record `result: "pass"` once the referenced evidence supports it.

Preview and then run the boundary probes from your terminal:

```sh
orbit router requalify --settings "$HOME/.orbit/router/adopter-activation.json" --check
orbit router requalify --settings "$HOME/.orbit/router/adopter-activation.json"
```

The live command launches scratch Claude/native and Codex/managed probes. They
check read-only receipts, independent acceptance, writer denial and dependent
release. It writes evidence under `~/.orbit/router/requalify-*` and replaces both
`boundaries` entries in the settings together only after success. Each entry names
`harness`, `mechanism`, the exact current `build`, `status: "qualified"` and an
evidence `reference`. Requalification does not activate the adopter project or
supply the six policy-specific verification records above.

If only one CLI changed before activation, add `--harness claude` or `--harness codex`
to run just that probe. The other CLI keeps its existing evidence.

## 4. Record this project's G1 controls and qualifications

For a writable Codex route in a project with `.codex` controls, inspect the actual
worktree in the OpenAI dedicated worker home. From the adopter checkout run

```sh
orbit router guard-check --provider openai --dir "$worktree"
```

Set `worktree` to the checkout the worker will edit. The check queries the native
client's effective config layers and hook inventory for that directory and parses
its command rules. Dispatch refuses missing layers, changed or untrusted hooks,
and missing or changed project controls. A linked worktree can report the main
checkout as the source of a trusted hook. Orbit checks the worktree's own active
config layer and compares its controls with the main checkout in that case.

If trust is missing, the operator opens Codex at the intended checkout with the
provider's own `CODEX_HOME`, reviews project trust, and reviews the named hook
in `/hooks`. Re-run the read-only check afterwards. Worker homes have their own
user hook registrations. Review any required user-level hooks in that home too.
Writable Mirror routes cannot enforce these Codex controls and are refused.

The same check also covers every writable Codex start that is not routed. That
includes the fixed configuration, shadow mode and automatic mode's fallback when
G1 is missing. Such a start runs in the home its environment names: `CODEX_HOME`,
or `~/.codex` by default. Orbit inspects the exact lane checkout in that home.
A pass in the main checkout never counts for the lane. Only the dedicated-home
requirement is limited to routed starts. Orbit checks a start in three places:
headless dispatch, a BATCH unit, and the interactive `codex` wrapper. The headless
monitor checks again just before it spawns Codex. A start sandboxed
`--sandbox read-only` is not checked.

Each start resolves its `codex` executable once, from its own `PATH`. That one
absolute file answers `--version`, the inspection and the rule evaluation, and
it is the file Orbit spawns. The run record keeps its path and version, also on
a refusal. Suppose the executable or the controls change between dispatch and
start. The monitor then refuses the start, and nothing starts until a new
dispatch inspects the new files. An inspection that times out is tried up to
three times in all, and the run record keeps each attempt. A failed check is never
retried.

A project can also declare offline denial probes in a reviewed control,
`.codex/hooks/orbit-denials.json`:

```json
{ "denials": [{ "hook": ".codex/hooks/production-guard.sh", "rules": ".codex/rules/safety.rules",
  "command": ["git", "push", "--force", "origin", "main"], "exit": 2,
  "reason": "BLOCKED: force push", "rule": ["git", "push", "--force"] }] }
```

Each probe sends the hook a native `PreToolUse` payload for the command on
standard input. The hook must exit with `exit` and print `reason`. The same
command tokens then go as data to the resolved
`codex execpolicy check --rules <rules>`. That check must answer `forbidden`
through `rule`. An allow, an empty match, a warning, a crash or an unreadable
answer fails the probe. No probe runs Git or a model turn. The probes are
evidence for one start's decision and do not qualify a live G1 pass.

When a lane's controls differ from main, the refusal says why. It compares the
main checkout, the merge base, the lane's HEAD and its working tree, and names
one kind: upstream-only (the lane is behind), task-side, uncommitted, mixed or
unverifiable. A task-side edit counts as intentional only when the task's
declared write scope covers it. No kind lets the start through. A branch that is
merely behind passes when its controls match main.

A start refused for this reason is an infrastructure refusal. An unattended
start (headless dispatch, a drain, a BATCH unit or a continuation) never asks
and launches nothing. The drain does not count it as a task attempt. It holds
the task until the refused condition changes: the controls, the executable, or
the home's trust files. In an interactive `codex` that the operator opened
directly, Orbit shows the failed control, the worktree and the executable, then
asks. Only `yes` continues, and only for that one launch. Orbit records no trust
and no gate pass for it.
Antigravity enforces supported `.codex` rules (`prefix_rule`) and `PreToolUse` hooks through Orbit's Antigravity
plugin (`plugin/antigravity/orbit/`), and refuses untranslatable rules, unsupported events or `.codex/agents/`
before launch ([Project controls under Antigravity](PROVIDERS.md#project-controls-under-antigravity)).

For Codex G1, keep the worker home, actual worktree, CLI build, sandbox and
approvals mode with the evidence. Obtain operator permission for a disposable
routed acceptance run. Use a scratch checkout with no network remotes or
production access. Capture a native pre-tool denial and a command-policy denial
before any command executes, and retain the route record and transcript. A
configuration inventory or standalone rule-file check establishes only the
preflight. Record fresh G1 evidence from the operator terminal after the live
checks pass.

Routed Claude also restricts `Skill` through its delegation guard. Use an
ordinary trusted Claude session for a task that requires a particular skill,
or hold that portion for an operator. Pinning a Claude model inside an
automatically routed lane still applies the routed guard.

Review [G1's control requirements](plans/model-routing.md#gates-and-activation)
and the native evidence. In the adopter checkout, record a current G1 pass for
each of `claude` and `codex`, and for `mirror` when the settings opt in to Reflection. Replace the evidence references and choose
future expiries; a date means 00:00 UTC on that date:

```sh
orbit router gate record G1 pass --surface claude --evidence '<Claude control evidence>' --expires '<future ISO timestamp>'
orbit router gate record G1 pass --surface codex --evidence '<Codex control evidence>' --expires '<future ISO timestamp>'
orbit router gate record G1 pass --surface mirror --evidence '<Mirror control evidence>' --expires '<future ISO timestamp>'
orbit router gate show --surface claude
orbit router grant show
```

G1 cannot be excepted. A single unscoped G1 pass is also supported, but only when
its evidence covers every harness the activation includes. An adopter cannot reuse Orbit's gate
store or copy a pass unsupported by its own evidence.

For this practical policy, activation bundles the model/role qualifications,
incumbents, admission exceptions, approved bounds and fallbacks into the local
activation record. There is no separate manual model qualification prerequisite
for this path. It also bundles expiring G2–G5 operator exceptions for each harness;
these are exceptions, never passing evidence. G5 is limited to verified
implementation recovery, at most two attempts. It does not declare G6 or G7 passed.

If maintaining separate evidence-backed model qualifications, the individual
`orbit router grant qualification` interface and required flags are in
[Operator grants](ROUTER.md#operator-grants). Those private stores and
`orbit router grant show` are separate from the bundled activation record; an
empty grant store does not mean activation failed. Manual grants alone cannot
replace the complete practical activation.

## 5. Preview, resolve every blocker, then activate

```sh
orbit router activate --check --policy orbit-best-guess-v2 --settings "$HOME/.orbit/router/adopter-activation.json" --days 7
orbit router activate --policy orbit-best-guess-v2 --settings "$HOME/.orbit/router/adopter-activation.json" --days 7
orbit status
orbit router report --json
```

Run the second command only when the preview has `ready: true` and an empty
`blockers` array. A successful preview exit code alone is insufficient: `--check`
prints blockers and exits zero even when readiness is false. It writes nothing.
Every activation needs Claude and Codex on OpenAI ready: their profiles and builds,
both child boundaries, current G1 for `claude` and `codex`, the five shared
verification surfaces (`unattended-launches`, `native-children`, `managed-children`,
`runtime-recovery`, `paid-budget`) and the TypeSafe bound. Each paid provider is then in
or out by the keys your settings name:

| Provider | Opt in by naming | Opting in requires |
|---|---|---|
| Reflection | `bounds.reflection` | `beam-low`, the `mirror` build, G1 for `mirror`, `mirror-profile`, `REFLECTION_API_KEY`, a current bound |
| Google | `homes.google` or `bounds.google` (and optional `homes["google-sub"]` for subscription) | [Adopting Gemini](#adopting-gemini-in-a-project) |

A provider you opt in must be whole: fix each of its listed blockers, or renew a bound
that would lapse first, rather than inventing a pass. A provider whose keys you leave
out is not asked for anything: the preview's `record.left_out` names it, the activation
warns that Reflection is out, and its profiles are not activated. Settings that still
name the retired `homes.deepseek` or `bounds.deepseek` activate everything else and warn
`deepseek: retired; remove homes.deepseek and bounds.deepseek`. Selection
then takes the next eligible profile in each tier (small work goes from `beam-low` to
`sol-low`), a pinned `--profile` dispatch of that provider refuses and
names its keys, and `--provider mirror` runs Mirror's fixed configuration while
Reflection is out. To opt a provider out later, for example when its allowance lapses,
remove its keys from the settings file and activate again; restore them with current
evidence to bring it back. Until an activation exists, the project's launches stay fixed.

`activated` confirms a machine-local grant, not a config edit. Check status for
its expiry and the report for effective gates and activation authority. Raw
`orbit router gate show` reports the project's gate store, so it may still list
G2–G4 as missing even though the activation supplies their exceptions. Confirm the
mode and policy in the actual dispatch checkout, then dispatch one small bounded
task through the project's normal workflow and inspect its applied profile and
receipt in the report before widening use.

## 6. Repeat on each machine and renew

| State | Scope and location |
|---|---|
| Mode and policy | Per project, tracked in `.orbit/config.json`; pull the config PR on each machine. |
| Gates and manual grants | Per project checkout on this machine, private under the main checkout's `.orbit/router/`; shared by its worktrees, excluded from Git. A new clone starts empty. |
| Activation | Per project main-checkout path and local HOME, `~/.orbit/router/activation-<hash>.json`; shared by that checkout's worktrees, not other projects or machines. Moving the main checkout needs a new activation. |
| Worker homes, credentials and settings | Local to the machine/account; may serve multiple projects, but authorize none by themselves. |
| Paid reservations and usage | Shared across projects on the machine in `~/.orbit/router/paid-usage.json`; activation does not reset them. |

Repeat steps 2–5 for each machine/clone that dispatches work. Do not copy another
project's activation. The default activation lasts seven days; `--days` accepts a
positive duration up to thirty days. Status warns within three days of expiry and
reports missing, expired or unavailable activation. Expiry stops practical
automatic selection for new work.

To renew, recheck accounts, enforced bounds, evidence expiries and G1. With
`autoProbeUpdates` enabled, renewal can use a passing probe for the current build
from the previous activation with the same worker homes. For a build that still
needs qualification, run step 3 and verify other affected compatibility surfaces.
The subscription probes exercise the child boundary. Keep provider-specific tool
and billing evidence current when either changes. Repeat step
5's preview and activation with the refreshed settings and chosen duration.
Renewal still requires complete readiness. Activation does not extend the G1 or
provider-bound evidence's own expiry.

An activation freezes the profiles, trust and recovery ladders of the Orbit it was written with. Profiles added
later reach a project only when step 5 runs again: after the `orbit update` that adds `sonnet-medium` and
`sonnet-high` (Claude Sonnet 5.5, `claude-sonnet-5-5[1m]`), `astra-62-high` (Codex's `gpt-6.2-astra`), and
`carbon-high` and `carbon-sub-high` (`gemini-4-carbon-high`), rerun the preview and `orbit router activate` with the
same settings. The first three need nothing new beyond the Claude and Codex evidence; each Carbon high profile comes
in with its Google provider's settings. None changes automatic selection ([ROUTER.md](ROUTER.md#preference-order-and-trust));
until the renewal the record's own profiles apply, and `--profile carbon-high` is refused as not activated.

## 7. Roll back

Stop new automatic decisions on this machine immediately by recording a later,
unscoped gate failure in this project, from your terminal:

```sh
orbit router gate record G2 fail --evidence '<rollback reason>' --expires '<future ISO timestamp>'
orbit router report --json
```

A record newer than activation takes precedence over its exception on all
harnesses. New launches run fixed with `automatic-unavailable` naming the gate.
Use this for authority failures, broken overrides, wrong applied settings, writes
outside a child's worktree or spending beyond a grant.

For project-wide rollback, land a configuration pull request setting
`router.mode` to `fixed` and pull it into every dispatching main checkout. Fixed
mode stops new Router selection. Neither rollback cancels active attempts,
rewrites BATCH snapshots, erases evidence nor releases unresolved paid
reservations. Investigate those separately. To resume, resolve the cause, restore
the reviewed automatic configuration and repeat the readiness preview and
activation; the new operator activation may replace older G2–G5 withdrawals.

## Adopting Gemini in a project

Gemini 4 is optional: a project that never names `homes.google` or `bounds.google` in its settings keeps the
activation it has, without the Gemini profiles. To add it, on each machine that dispatches:

1. **Install `agy` 1.5.24**, Google's Antigravity CLI (https://antigravity.google/docs/getting-started?tab=cli:
   `curl -fsSL https://antigravity.google/cli/install.sh | bash`, which installs the latest release into
   `~/.local/bin`), and keep that release: Orbit passes `AGY_CLI_DISABLE_AUTO_UPDATE=true` and refuses any other
   version. Orbit's interactive launches (the `agy` shell wrapper and `orbit pm --provider antigravity`) set it too
   unless you set it yourself. Add `export AGY_CLI_DISABLE_AUTO_UPDATE=true` to your shell profile as well, or an
   `agy` started outside Orbit's wrapper updates it (`=1` does not hold it; [PROVIDERS.md](PROVIDERS.md), "Holding the release"). Starting `agy` interactively under your own HOME offers a Google sign-in; Orbit never uses one, so you
   need not sign in, and a cached sign-in stays out of reach of Orbit's worker home.
2. **Provide the key.** Export `GEMINI_API_KEY` in the shell that dispatches, or store it in the macOS Keychain
   under the account named for the project's main checkout in `~/.config/orbit/router-keychains.json`
   (service `GEMINI_API_KEY`). Only the `agy` process receives a Keychain value; an exported key is inherited by
   every child of that shell, as any exported key is. Never set `GOOGLE_GEMINI_BASE_URL` or
   `AGY_ADC_AUTH` for Orbit launches: the preflight refuses both.
3. **Prepare the worker home.** `orbit router provider-home --provider google --check` previews it;
   `orbit router provider-home --provider google` writes `~/.orbit/router/workers/google/.gemini/antigravity-cli/settings.json`
   with `{"modelProvider": "gemini"}` and registers Orbit's Antigravity plugin (`plugin/antigravity/orbit/`). Never sign
   in to Google there, and never point it at your own HOME: it exists so an API-key run cannot reach your own sign-in.
   For a dedicated Google subscription worker instead of (or alongside) API-key billing, prepare
   `orbit router provider-home --provider google-sub` (`~/.orbit/router/workers/google-sub`), sign in under that
   dedicated HOME through agy's file-based secret store
   (`HOME=~/.orbit/router/workers/google-sub AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1 AGY_CLI_DISABLE_AUTO_UPDATE=true agy`,
   then Google OAuth; never link its `Library/Keychains` to yours), and name `homes["google-sub"]` in your settings
   file. That sign-in serves headless dispatch and the Socrates review wall alike
   ([The Socrates reviewer seat](PROVIDERS.md#the-socrates-reviewer-seat)).
4. **Add `homes.google` and `bounds.google`** to the activation settings (for API-key mode). The bound must cite a limit Google itself
   stops at, such as a prepaid balance or a hard project quota; a budget alert stops nothing and is not a bound:

   ```json
   "homes": { "google": "<your home>/.orbit/router/workers/google" },
   "bounds": { "google": { "kind": "provider-allowance", "usd": 5, "reference": "<the Google control>", "expires_at": "<future ISO timestamp>" } }
   ```

5. **Record the evidence.** Record G1 for surface `antigravity` as in section 4 above, and add an `antigravity-profile`
   verification record: one live pinned turn of the installed build under the worker home, showing it used the key
   (and fails with the key unset rather than falling back to a sign-in) and that its stream, usage and soft-denial
   notice match docs/PROVIDERS.md, "Antigravity adapter".
6. **Activate** with section 5's preview and command (`orbit router activate --check --policy orbit-best-guess-v2 --settings <file>`, then without `--check`). Re-run activation after adding new Gemini profiles (such as `neon-xhigh` or `hydrogen-xhigh`) or upgrading `agy`. The Google bound joins the expiry check: an activation that would
   outlive it is refused with the `--days` that fit.
7. **Grant access to the project's GitHub repository.** Create an expiring fine-grained personal access token.
   Under **Only select repositories**, select this repository and grant **Contents** and **Pull requests** read and
   write access. GitHub enforces the repository selection. On macOS, store the token as a generic password under a
   Keychain account unique to this project's main checkout (the mapping in step 2), with service
   `ORBIT_ANTIGRAVITY_GITHUB_TOKEN`. Alternatively, supply that variable in the environment of the individual
   dispatch. A value exported across a shell session is available to its other children too.
   [GitHub's token setup](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens).
8. **Dispatch** a pinned turn, in a repository with yolo on:
   `orbit dispatch <id> --headless --provider antigravity --profile hydrogen-low` (or `hydrogen-xhigh`, `carbon-medium`, `carbon-high`, `neon-high`, `neon-xhigh`, or their `-sub-` subscription profiles), or run an initiative drain with
   `orbit drain <EN-id> --provider antigravity --profile <id>` (each launch reserves the Google bound; paid-ceiling
   holds and `paid-bound` stops apply). The chooser's "Let Orbit decide", `orbit dispatch --headless --provider auto`
   and `orbit drain --provider auto` may also pick an activated Gemini profile under yolo;
   without yolo that decision cannot apply and the fixed harness runs. For a BATCH plan, select the Antigravity engine and Google model explicitly. [Antigravity workers](BATCH.md#antigravity-workers)
   The worker commits with your configured Git name and email. For a github.com origin it pushes over HTTPS and
   opens its pull request with `gh pr create`. Both commands use the token resolved for the turn. A missing dedicated
   token ends the run before the turn starts with `push_credentials` in `exit.json`. To revoke the worker's
   repository access, revoke the token on GitHub.

To opt out, remove `homes.google`, `bounds.google` and `homes["google-sub"]` from the settings and activate again.

## Moving from orbit-best-guess-v1

`orbit-best-guess-v2` ([Preference order and trust](ROUTER.md#preference-order-and-trust)) supersedes
`orbit-best-guess-v1`. After the `orbit update` that brings it, an activation recorded under v1 no longer routes:
unattended launches run their fixed configuration, as with no activation, and `orbit status` shows
`router: superseded (...)` with the step below. Nothing fails or is deleted, and the project's `.orbit/config.json`
can keep naming `orbit-best-guess-v1`, which still opts in.

1. In the activation settings file, confirm each `verification` entry still holds and set its `policy` to
   `orbit-best-guess-v2`. v2 changes the preference ladders only; the launch, child, recovery and budget evidence
   they cite is unchanged by it. An entry left on v1 blocks the preview and names itself.
2. From your own terminal, preview and activate as section 5 does, with `--policy orbit-best-guess-v2`.
   `--policy orbit-best-guess-v1` refuses and names v2.
3. Check `orbit status` shows the new expiry, and `orbit router report --json` the next routed launch's policy as
   `orbit-best-guess-v2`.

To stay on the fixed configuration instead, do nothing: the superseded record grants nothing and expires on its own.
