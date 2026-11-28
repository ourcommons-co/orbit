# Router Ops pane: design, telemetry and execution plan

[Documentation index](../README.md)

**Status: plan of proposed work, produced by T-MW1M6DF4ALAQ on 2026-11-05.** Nothing here is built unless it names a
shipped path. Every interface that does not exist yet is marked **proposed**, and "Names fixed" under
[Proposed execution tasks](#proposed-execution-tasks) settles each name before its task dispatches. The
[Router design baseline](../superpowers/specs/2026-11-02-model-routing-design.md) and its
[2026-11-05 amendment](../superpowers/specs/2026-11-02-model-routing-design.md#amendments) stay authoritative for routing;
[docs/ROUTER.md](../ROUTER.md) describes what is built.

The operator's vision, 2026-11-04: a pane to "enable / disable the whole thing, choose which models are on the router, add
new models, test harness functionality, and view data about how the router is operating". The seedling session of
2026-11-04 (idea note `~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md`, session 88a0d8bc-70fd-4a1e-bbe5-2e1c22e8d21a) turned
that into the decisions below. This plan writes them down, checks them against the code, and corrects what the code or the
2026-11-05 amendment overtook.

The pane's job, in the operator's order: (1) is the Router in automatic, and is it working; (2) every failure to route
correctly; (3) which models can be routed to, on or off one by one; (4) later, diagnostics.

## Operator decisions

### The task's open questions

| # | Question | Answer | By |
|---|---|---|---|
| 1 | Enable and disable | No mode switch in the pane. The Router is meant to stay on, so the header says whether it is failing and is not a toggle. A non-main source (a branch's config, any later machine-local switch) may only lower the mode, automatic → shadow → fixed; raising takes a merged pull request | Operator 2026-11-04 for the end state; agent decision 2026-11-04 (yolo) for the rule, because the operator's answer on testing a mode change on a branch was "idk". T-MW1QPLHR3EW7 implements it |
| 2 | What "on the Router" means | Per machine: an exclusion (`off`) plus a qualification record. No per-project list. The record may be proven by a trial or granted by the operator ([S10](model-routing.md#s10)) | Seedling; amended 2026-11-05 |
| 3 | Adding new models | Deferred. A new model stays a code change to `MODELS` in `chain/harnesses.mjs`. **What settles it:** the seedling tied this to D4, which the 2026-11-05 decision cancels, so it now waits on the operator wanting a model that is not on the roster, and on S10's grant being what a new entrant must bring | Operator 2026-11-04, deferred |
| 4 | Recording gates from a pane | Yes: record and withdraw behind `[y/N]`, with the evidence reference pre-filled and editable; the agent-session refusal still applies. No gate is recorded from evidence without an operator step. G2–G4 may also be `excepted` ([S11](model-routing.md#s11)), so the page offers that too | Operator 2026-11-04; amended 2026-11-05; exception key by agent decision, below |
| 5 | Harness test | Deferred: it needs a probe Ops can run. **What settles it:** a task that wraps the `fixture-client` class of [the probes](../research/model-routing-probes.md) (the installed client against a loopback fake provider, scratch home, zero model calls). Recommendation for that task: on request only, spending nothing; a native run that spends is a separate confirmed action | Operator 2026-11-04, deferred |
| 6 | Telemetry | Keep every raw line forever, size-rotated, never age-pruned. Ids and codes only: no prompts, diffs or briefs. Rollups at two grains, 7 days and all time. Privacy is not a concern, product optimisation is the goal. Nothing leaves the machine | Operator 2026-11-04 |
| 7 | Placement | CONFIG, beside YOLO, always visible, also when `router` is unset | Operator 2026-11-04 |
| 8 | Scope of the vision | Build the pane and the log; no docs-first sequencing. Read-only pane, then writes. Adding models, the harness test and the rest are deferred, listed under [Deliberately deferred](#deliberately-deferred) | Operator 2026-11-04 |

### Other decisions carried from the seedling

- **The design is the future state.** The locked mock is the Router working; today's state is its empty rendering. Terse
  rows with plain labels; the models table is the centre; checks, quota detail and a glossary sit behind keys.
- **The spec goes to Claude Design.** The design assets come back to the pane task's agent for implementation.
- **Five tasks were minted:** the four execution tasks below, plus this plan. All four depend on this one.

### What the 2026-11-05 amendment changed

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what happens after
we implement." So, against the seedling:

- **A check can be `excepted`.** The pane shows `excepted` apart from `pass`, in the header count and on the checks page.
- **A model can be `granted`.** The models table shows a granted model apart from a proven one. A grant labelled
  `operator-exception` is never shown as `proven`.
- **A rules predictor exists in the plan (S12).** "No predictor task is minted" is superseded, and so is "the G4 experiments
  decide after D5". The launch log feeds the operator's own G4 and G6 verdicts, not experiments.
- **The operator's grant writes the qualification record.** The note's finding that only a gate trial can enable a model is
  superseded. Enabling is `orbit router grant qualification` from the operator's terminal once S10 lands.

## Pane design

### Placement and the row

A row keyed `__router__` **proposed** joins the `config` tuple of `sections` in `ops/menu_sections.mjs`, after `__yolo__`. A
row in an existing section leaves the footer's `1-4 section` in `keyHints` as it is. It never hides: it stays out of
`_ops_capabilities`, as EINSTEIN and TOKENS do. Its name joins the key-to-name `case` in `ops/ops_view.sh`.

| State | Row label |
|---|---|
| No report yet | `🧭  ROUTER · Off · no data` |
| Today, on a machine with G1 for Codex only | `🧭  ROUTER · Off · checks 1 of 4 (codex)` |
| Shadow | `🧭  ROUTER · Watching · checks 1 of 4 (codex)` |
| Automatic by exception | `🧭  ROUTER · On · checks 1 pass + 3 excepted` |
| Failing | `🧭  ROUTER · On · failing · 4 problems` |

The row counts the routed surface closest to ready and names it when the surfaces differ; see "the count is per surface"
below. The glyph is **proposed**, for Claude Design to confirm.

### The locked mock

Reproduced from the note's "Pane mock (locked)", unchanged. The numbers illustrate the layout and measure nothing.

Future state (automatic, all checks current):

```text
ROUTER   ● On                                                              updated 12 s ago

Mode        automatic                       all 4 checks pass · next expiry 10 Jan 2027 (Check 2)

Models      model                    status      7d share   first-pass   rework   cost/task
            Claude Opus 5.5 (1M)     proven  ●     52%         91%         9%      $4.10
            GPT-6.1 Sol              proven  ●     31%         88%        12%      $2.30
            Claude Fable 5.1 (1M)    proven  ●     12%         94%         6%      $6.80
            GPT-6 Astra              proven  ○      5%         71%        29%      $1.90
            Beam 1.0 via Mirror      off     —       —           —          —         —
            Beam 1.0 via Codex       unproven —      —           —          —         —

Launches    7d  42   routed 30 · kept default 8 · held 3 · refused 1
            applied 29 · mismatch 1                      Claude 62% · Codex 90% · Mirror —  quota

Problems    1   13:40  headless  T-…  decision file unreadable

d off/on   p problems   g checks   j raw report   ? terms
```

Today (fixed), same layout:

```text
ROUTER   ○ Off                                                             updated 12 s ago

Mode        fixed                           checks 1 of 4 · next: Check 2 → T-MW1GHX9PVIFT

Models      model                    status      7d share   first-pass   rework   cost/task
            Claude Opus 5.5 (1M)     default ●    100%         83%        17%      $4.10
            Claude Fable 5.1 (1M)    unproven —      —           —          —         —
            GPT-6.1 Sol              unproven —      —           —          —         —
            GPT-6 Astra              unproven —      —           —          —         —
            Beam 1.0 via Codex       unproven —      —           —          —         —
            Beam 1.0 via Mirror      off     —       —           —          —         —

Launches    7d  42   all default                              Claude 62% · Codex 90% · Mirror —  quota

Problems    none

d off/on   p problems   g checks   j raw report   ? terms
```

Shadow: header `◐ Watching`, plus one Launches line `Router would differ 9 of 38`.

### What the code and the amendment change in that mock

Each row is why the mock cannot be built exactly as drawn. The layout, the columns and the key line stand.

| Mock | Correction | Why |
|---|---|---|
| `all 4 checks pass`, `checks 1 of 4` | Counts `pass` and `excepted` apart, and per surface | S11; `gateGaps` in `lib/router/modes.mjs` refuses a record scoped to another surface. An unscoped `orbit router gate show` says G1 is current on this machine while `--surface claude` says it is not, so an unscoped count would overstate |
| `next: Check 2 → T-MW1GHX9PVIFT` | Next points at the check's owner from `router.checkOwners` **proposed**, and at nothing when unset | T-MW1GHX9PVIFT and T-MW1GHXV4PHD3 are `DONE`, and D5 failed. Orbit names no project (AGENTS.md), so another project's pane cannot carry Orbit's task ids in code |
| `proven` for every qualified model | `proven` or `granted`, from the record's `authority` | S10, R22 |
| Six model rows | Seven: `MODELS` has Beam on Mirror twice, through OpenRouter and through Reflection | `chain/harnesses.mjs` |
| `applied 29` | The pane's word `applied` is the code's `confirmed` | `launchReceipt` in `lib/router/launch.mjs` |
| `default` on one row | The incumbent record's row; with no record, each harness's `default_model` | `incumbents.json` has no writer until S10. `HARNESSES` names the default a plan gets. So today Sol reads `default` as well as Opus, which is true for this repository's Codex units |
| `100%` share on the default row | Launches with no known model are counted apart as `model unknown N` until the ledger names one | An interactive launch's model is `null`: "unknown here, never guessed" (`lib/router/launch-site.mjs`) |
| `Problems none` with no log | `Problems no data`. `none` needs a log that says so | "Every `—` is no data, never 0" applies here too |

### The rendering after the amendment

Automatic by exception, the state [S17](model-routing.md#s17) leads to. This is the design target beside the locked mock;
Claude Design works from both.

```text
ROUTER   ● On                                                              updated 12 s ago

Mode        automatic       claude 1 pass · 3 excepted    codex 1 pass · 3 excepted
                            next expiry 10 Jan 2027 (Check 2, excepted)

Models      model                    status      7d share   first-pass   rework   cost/task
            Claude Opus 5.5 (1M)     granted ●     52%         91%         9%      $4.10
            GPT-6.1 Sol              granted ●     31%         88%        12%         —
            Claude Fable 5.1 (1M)    granted ○     12%         94%         6%      $6.80
            GPT-6 Astra              proven  ●      5%         71%        29%         —
            Beam 1.0 via Codex       unproven —      —           —          —         —
            Beam 1.0 Mirror/OpenR    off      —      —           —          —         —
            Beam 1.0 Mirror/Reflct   unproven —      —           —          —         —

Launches    7d  42   routed 30 · kept default 8 · held 3 · refused 1
            applied 29 · mismatch 1                      Claude 62% · Codex 90% · Mirror —  quota

Problems    1   13:40  headless  T-…  decision file unreadable

d off/on   p problems   g checks   j raw report   ? terms
```

The empty rendering: no log yet, no router config, G1 recorded for Codex only.

```text
ROUTER   ○ Off                                                             updated 12 s ago

Mode        fixed           claude 0 of 4    codex 1 of 4

Models      model                    status      7d share   first-pass   rework   cost/task
            Claude Opus 5.5 (1M)     default ●      —           —           —          —
            Claude Fable 5.1 (1M)    unproven —     —           —           —          —
            GPT-6.1 Sol              default ●      —           —           —          —
            GPT-6 Astra              unproven —     —           —           —          —
            Beam 1.0 via Codex       unproven —     —           —           —          —
            Beam 1.0 Mirror/OpenR    default —      —           —           —          —
            Beam 1.0 Mirror/Reflct   unproven —     —           —           —          —

Launches    no data
Problems    no data

d off/on   p problems   g checks   j raw report   ? terms
```

### The header and "is it working"

| State | Header | When |
|---|---|---|
| Off | `○ Off` | The main checkout's `router.mode` is `fixed` or unset |
| Watching | `◐ Watching` | `shadow` |
| On | `● On` | `automatic`, and not failing |
| On · failing | `✕ On · failing` | `automatic`, and either automatic is unavailable right now on every routed surface (`ROUTED_HARNESSES`: Claude and Codex), or at least 3 problems in the last 24 hours |

A surface that is down while the other works keeps `● On`, and the Mode line names it: `codex unavailable: Check 3`. The
report computes the state, so EINSTEIN reads the same answer. In `shadow` and `fixed` a problem shows on the Problems line
and changes no header word: the locked vocabulary has no other failing state, and those modes route nothing.

### Blocks: what each shows, and when it has nothing

| Block | Source | Full | No data | Could not read |
|---|---|---|---|---|
| Header | report `state`, `generated_at` | as above | `○ Off`, because unset is fixed | `? unknown: <why>` |
| Mode | `router.mode` in main's config; `gateView` per surface | mode, counts per surface, soonest expiry or next unmet check | `claude 0 of 4 · codex 0 of 4` | `checks unknown: <why>`; an unreadable store line is named, as `gate show` does |
| Models | `MODELS`, the stores, `excluded.json`, launch log, ledger | one row per roster row, by share, then roster order | every row, every number `—` | `models unknown: <why>` |
| Launches | launch log | counts by outcome, then receipts, then TOKENS' cached quota row | `no data` | `unreadable lines N`, counted beside the totals |
| Problems | launch log | count and newest | `no data` | as Launches |
| Key line | fixed | always | always | always |

Rules that hold everywhere: every missing number is `—` or `no data`, never 0. `held` and `refused` are outcomes, not
problems. Below 5 rows a rate reads `—` (`GATE.min_units` in `ops/backlog_ledger.mjs`), and the raw report still has the
numbers and their `n`. A shadow line reads `unknown` where the Router gave no recommendation.

### Model status

The status comes from the report, per configuration. `eligibility` itself needs a role and a request, which a pane does not
have, so the report asks one narrower question: does any current record admit this configuration for at least one role.

| Status | Meaning | Source |
|---|---|---|
| `off` | Excluded on this machine | `excluded.json` **proposed** |
| `granted` | A current qualification with `authority: operator-exception` | `qualifications.json`, S10's field |
| `proven` | A current qualification with `authority: evidence` | the same |
| `default` | An incumbent or harness default, with no current qualification. It runs fixed, and `eligibility` will not choose it (`unqualified-role`) | `incumbents.json`, `HARNESSES` |
| `expired` **proposed** | Its only qualification has passed its `expires_at` | the same store |
| `unproven` | On the roster and nothing more (`registered-only`) | `MODELS` |

The order is the table's: `off` wins, and a qualification beats `default`. `●` is eligible on quota too, `○` is admitted but
out of quota or unknown, `—` is neither. A Mirror row can be `granted` and still never route while `ROUTED_HARNESSES` leaves
Mirror out (T-MW1EB25ZHDKA), so it reads `○`. Model labels are a roster-bound table in the view; an unknown id prints raw.

### Pages and keys

Previewed on the menu, the pane is read-only and draws from cache. Enter opens `_ops_router` **proposed**, a viewer like
`_ops_tokens_view` whose list is the model rows, so `d` has a row under the cursor. `esc`, `q` and `←` go back.

| Key | Where | Does | Writes | Confirmation |
|---|---|---|---|---|
| `d` | a model row | model off, or back on | `excluded.json`, this machine, through `orbit router exclude\|include` **proposed** | `Switch <model> off on this machine? [y/N]` |
| `p` | page | problems page: every problem, newest first | nothing | none |
| `g` | page | checks page | nothing | none |
| `j` | page | prints the report's path | nothing | none |
| `?` | page | glossary | nothing | none |
| `r` | a check row | record a pass | `gates.jsonl` through `orbit router gate record` | `Record Check 1 pass on claude? [y/N]`, after evidence and expiry prompts |
| `x` **proposed** | a check row, G2–G4 only | except it | `gates.jsonl` through `orbit router gate except` (S11) | `Except Check 2 on codex until <date>? [y/N]`, after reference and expiry prompts |
| `w` | a check row with a record | withdraw it | `gates.jsonl`: `fail`, with the reason as evidence | `Withdraw Check 1 on claude? [y/N]`, after a reason prompt |

Confirmations follow YOLO's `read -q` in `_ops_yolo` (`ops/ops_menu.zsh`): anything but `y` changes nothing and reports
`cancelled`. Inside an agent session each write key prints `operator only` and writes nothing, as the commands refuse
(`agentSession`, `ops/dispatch_review.mjs`). **Nothing in the pane changes `router.mode`.**

Pre-filled values, each editable: the evidence or reference from `router.checkOwners` **proposed** when set, for an exception
the amendment's own link, and an expiry 90 days out. A pass on an unset owner starts blank and refuses blank, as
`gateRecord` does. A pre-filled reference names where the evidence lives, and does not assert the operator reviewed code
([the D5 protocol](../research/router-d5-protocol.md) records why that matters).

The checks page, with plain names beside the gate ids:

```text
CHECKS                                    gate   claude      codex       expires
Check 1  the plumbing works               G1     —           pass        4 Feb 2027
Check 2  the judge tells good from bad    G2     excepted    excepted    10 Jan 2027
Check 3  trials watched and accepted      G3     excepted    excepted    10 Jan 2027
Check 4  it helped on real work           G4     excepted    excepted    10 Jan 2027
Check 5  recovery is safe                 G5     —           —           —
Check 6  child work is covered            G6     —           —           —
Check 7  still valid over time            G7     —           —           —

automatic needs Checks 1–4; Check 1 cannot be excepted
r record   x except   w withdraw   esc back
```

The problems page, newest first, one per line: time, site, task, plain words, and the code. Empty with a log: `none in 7 days`.
With no log: `no data`. The glossary covers fixed, shadow, automatic, default, proven, granted, check, excepted, held,
refused, workerHome and "this machine only".

### Cost, widths and accessibility

- **No added latency, polling or token spend.** A cursor move runs no node, inside the 25 ms budget
  (`tests/ops-latency.test.mjs`). The row and pane are the cached `router.row` and `router.pane` **proposed**, written by a
  background watch. That watch tests the mtimes of the log, the gate store, `excluded.json` and the config from zsh, with no
  process, and runs `orbit router report --json` only when one moved, or every 10 minutes for expiries. It writes the pane
  only when the text changed, as `_ops_tokens_put` does. `updated N s ago` is `{{elapsed}}`, which `ops_view.sh pane` already
  redraws on its tick from `anim.<key>`, at no process.
- **The pane computes nothing.** Pure functions in `ops/router_view.mjs` **proposed** format one report. The report embeds the
  gate view and the mode, so the pane has one input.
- **Widths.** Pinned at 100 and 80 columns. Columns drop in a fixed order, never wrap: `cost/task` first, then `rework`, then
  `first-pass`. Status and `7d share` always stay, since they answer the operator's first and third questions. The quota row takes its own Launches line when it does not fit, as it will at 100: the mock's quota lines run to 102.
- **Not colour alone.** Every state has a glyph and a word, and `NO_COLOR` keeps both. Colour follows the existing roles in
  `ops/style.mjs`: dim for `—`, warn for `○`, fail for `✕`. The list uses fzf's own focus and keys.
- **The three surfaces (AAEG-16).** Intake is the row's keys, whose failure is a mistaken write: `[y/N]` and no mode key.
  Progress is the header and `updated`, whose failure is a stale reading looking live: the age is on screen and the report
  says when its ledger is old. Output is the Problems line, whose failure is an empty line meaning two things: `none` and `no
  data` are different words.

### Examples the pane task builds from

Given-when-then, including the failure and permission cases (SDAE-05). T-MW1QPL9D683J turns these into view tests.

1. Given no log, no `router` key and no gate records, when the row renders, then it reads `ROUTER · Off · no data`, and the
   pane shows `Launches no data` and `Problems no data`, with no `0` anywhere.
2. Given mode `automatic`, G1 passing and G2–G4 excepted on Claude only, then the header is `● On`, the Mode line shows
   `claude 1 pass · 3 excepted` and `codex unavailable`, and `excepted` is never counted as `pass`.
3. Given mode `automatic` and every surface's gates stale, then the header is `✕ On · failing` with no launch logged.
4. Given 2 problems in 24 hours, then the header is `● On` and the Problems line shows 2. Given 3, then `✕ On · failing`.
5. Given 5 launches that were `held` or `refused` with reasons not in the problem list, then they count under Launches, and
   Problems is unchanged.
6. Given a model with 4 ledger rows, then its rate cells read `—`; with 5, they read a percentage.
7. Given `d` on a row and the answer `n`, then nothing is written; with `y`, the row reads `off` on the next rebuild.
8. Given an agent session, when `r`, `x`, `w` or `d` is pressed, then the key prints `operator only` and nothing is written.
9. Given a report that cannot be parsed, then the header reads `? unknown: <why>`, and the menu still opens.

### Handoff to Claude Design

The spec goes to Claude Design through **T-MW1QPL9D683J's handoff record**, in that task's attended Claude session, because
Claude Design has no API or Codex surface ([docs/UI-DESIGN.md](../UI-DESIGN.md), "Permission and handoff boundaries"). This
session makes no artifact and starts no handoff record of its own: the operator placed the design in the pane task.

```sh
orbit ui-design handoff init --task T-MW1QPL9D683J --input note:~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md \
  --input spec:docs/plans/router-ops-pane.md --input map:AAEG-16-THREE_UX_SURFACES
orbit ui-design handoff select --task T-MW1QPL9D683J --artifact <artifact> --revision <revision> --export <file in the folder>
orbit ui-design handoff check --task T-MW1QPL9D683J
```

- **States to design:** Off, Watching, On, On · failing, each with no-data, partial-data and full-data renderings; the `g`, `p`
  and `?` pages; the `[y/N]` confirmations.
- **Constraints:** monospace, fixed width, ANSI only; no added latency, polling or token spend; every empty value `—` or
  `no data`; `held` and `refused` are outcomes, not errors. A terminal needs its own patterns, not web styling
  (docs/UI-DESIGN.md), and the export is a visual target the pane adapts, compared at 100 and 80 columns.
- **Design map inputs:** PHD341D3D934BBCCAB3C99-S1-OPS_PANE_NO_OVERHEAD, PH4E0755B2BCEB3CCBD8C2-S1-ACTIVITY_LOG_KEEPS_RAW_LINES,
  AAEG-10B-ROUTER_ANTI_PATTERNS, PHEE4B25B9FAAFC0DED841-S1-LOCAL_LAUNCH_HARNESS_SKEW, AAEG-16-THREE_UX_SURFACES, plus
  PHCD139FA3895B2C63E8E2-S1-STATE_LINE_REPLACES_ENDED_LINES (one state line first) and
  PHA6D9310B5054CEDF9135-S1-STOPPED_PROGRAM_INVISIBLE_IN_PANE (read recorded states; a stopped thing must not look live).
- **House style:** the TOKENS and EINSTEIN panes ([docs/OPS-MENU.md](../OPS-MENU.md), "TOKENS", "EINSTEIN").

**Refero references (signed-in session, 2026-11-05).** Adapted for structure, not copied, and they prove no accessibility.

| Reference | Id | What the pane takes | How it was read |
|---|---|---|---|
| Monarch connection status | screen 8dc5ed24-86cd-4377-bb4b-11a6538ff6da | One row per provider with health columns ranked by use, and "How do I read the data?" beside the table: the models table and `?` | image |
| Zendesk status | screen 7957c520-682f-4b22-ba1d-d86b77ed661c | The verdict first as a plain line, the `Updated` stamp under it, per-service rows below: header, `updated`, then rows | image |
| Rork models | screen 6ef91f56-ced9-446c-aa3f-1d63561d2602 | Usage summary beside a table of models with cost: Launches beside Models | search result only |
| OpenAI limits | screen 379b23fb-5be7-4ecf-b7ce-aa9dfad91d09 | Limits per model in one table, with a status label by the title | search result only |
| Vercel deployments | screen 8c510eb3-57b1-4a0f-a46b-8e2d85c7e695 | Stacked one-line event rows with status first: the problems page | search result only |
| Warp, Hyperstudio | styles 3aff8b9c-ac69-4392-9862-c82e9db2dec7, 8c796b69-7c95-425b-b716-5544ff14b530 | Monochrome base with colour kept for status only. The project's `ops/style.mjs` roles outrank them | search result only |

Flows were not searched: a `[y/N]` is one step, and YOLO already sets its pattern.

## Telemetry

### The launch log

One raw line per launch, in one place, written by the launch site (`.orbit/router/launches.jsonl` **proposed**). Today the
outcomes go to stderr, shadow evidence is split three ways, and receipts exist only for headless dispatch. Decoration
belongs in the view (PH4E0755B2BCEB3CCBD8C2-S1-ACTIVITY_LOG_KEEPS_RAW_LINES).

**Location.** The main checkout's `.orbit/router/`, shared by every worktree: per machine, per project, like `gates.jsonl`. The
folder is `0700` and self-ignoring, the file `0600` (`appendGateRecord`, `lib/router/gates.mjs`).

**When a line is written.** For a project whose config carries a `router` key, in every mode. A project with none writes
nothing and its row reads `no data`, so `orbit update` starts no new file in any project that did not ask. Removing the key
is the opt-out. Orbit's own config gains `"router": { "mode": "fixed" }` to start its log.

**A line.** About 500 bytes:

```json
{"v":1,"id":"<uuid>","at":"2026-11-05T13:40:00.000Z","site":"headless","task":"T-EXAMPLE","run":"<run id or null>",
 "mode":"automatic","mode_source":"main","main_mode":"automatic",
 "fixed":{"harness":"claude","model":null,"effort":null},
 "chosen":{"harness":"claude","model":"claude-opus-5-5[1m]","effort":null},
 "executed":{"harness":"claude","model":"claude-opus-5-5[1m]","effort":null},
 "outcome":"routed","reasons":[],"authority":"operator-exception","excepted":["G2","G3","G4"],
 "receipt":"unknown","shadow":null}
```

| Field | Holds |
|---|---|
| `at`, `site`, `task`, `run` | `site` is `interactive`, `batch` or `headless`. `task` is null for a bare launch; `run` is the run or dispatch id |
| `mode`, `mode_source`, `main_mode` | The effective mode, `main` or `worktree:<branch>`, and main's mode, so a launch that ran lower can be counted |
| `fixed`, `chosen`, `executed` | The configurations, each `{harness, model, effort}`. `fixed.model` is null where the site does not know it. `executed` is null when nothing launched |
| `outcome` | `fixed`, `shadowed`, `routed`, `kept-default`, `held`, `refused` or `error` |
| `reasons` | Reason codes only, never the detail text, which can hold paths |
| `authority`, `excepted` | `evidence` or `operator-exception`; the gates this launch relied on by exception (R22, S11's AC3) |
| `receipt` | `confirmed`, `mismatch` or `unknown`, as `launchReceipt` words them. A launch knows only `unknown`: what the harness applied is seen later, so EN-MW33DCECIYFS appends `{v, kind: "receipt", id, receipt}` and the reader takes the latest for each `id` |
| `shadow` | `{recommended, disagrees, decision_cost}` in shadow, else null. `disagrees` is null when `fixed.model` is null |

**Each site has to be told what it does not know.** `launch-site.mjs` has neither a task nor a site argument today.

| Site | Entry | Change |
|---|---|---|
| Interactive | `_agent_launch` → `_route_flags` → `lib/router/launch-site.mjs` | Pass `--site interactive` and `--task` **proposed**, using the id the wrapper already derives for `-n`. A launch where the operator chose `-m` skips the resolver today, so it passes `--own-model` **proposed**, logging `kept-default` with reason `operator-model`, or the denominators lose it. A passthrough such as `claude --version` logs nothing |
| BATCH | `chain/launch-agent.sh` | Pass `--site batch` and `--task` from the unit |
| Headless | `launch` in `ops/dispatch_headless.mjs` | Append there. `modeRoute` runs only when a decision file exists, so logging inside it would miss every undecided launch |

`fixed` still prints nothing, and argv and environment stay byte-identical. The append happens before `launch-site.mjs`'s early
return for `fixed`. A failed append is one stderr line and never stops a launch. docs/ROUTER.md's "reads only the config" line
changes with it.

**Appending.** One `appendFileSync` of one line. Unlike `appendGateRecord`, it must not read the whole file to look for a torn
last line, since a launch would then read up to 64 MiB: it reads the last byte only.

**An unreadable line.** The reader counts and names it, and skips only that line. This departs from the gate store, where a
later line replaces an earlier one, so an unreadable line could have said anything about any gate. A launch line says nothing
about any other line, and voiding months of history for one torn write would contradict "keeps every raw line".

**Retention.** Every raw line, forever. Past 64 MiB the file is renamed `launches.<YYYY-MM-DD>.jsonl` (with `-2` and so on for a
second rotation that day) and a fresh one starts. Nothing is age-pruned. The reader takes every rotated file in order. At the
note's sizing that is a few MB a year.

**Privacy.** Ids and codes only: no prompts, diffs, briefs, file contents, or reason detail text. Nothing leaves the machine.

### The report

`orbit router report [--since <days>] [--fresh] [--json]` **proposed**, in `ops/router.mjs` over `lib/router/report.mjs`
**proposed**. It is read-only apart from its cache. Exit 0, also with no data; exit 2 on a usage error.

```text
{ v, generated_at,
  mode: { main, source }, state: off|watching|on|failing, state_why,
  surfaces: { claude: { pass, excepted, of: 4, gaps, next_expiry: { gate, at }, automatic }, codex: {...} },
  gates: [ { gate, surface, verdict, current, evidence, expires_at } ],
  models: [ { harness, model, label, status, available, launches, share, first_pass, rework, cost_per_task,
              n: { launches, ledger, cost }, authority, expires_at, exclusion } ],
  launches: { '7d': { total, by_outcome, by_site, by_harness, model_unknown, ran_lower, receipts }, all: {...} } | null,
  shadow: { recorded, would_differ, would_refuse, unknown } | null,
  problems: { last_24h, last_7d, items: [ { at, site, task, code } ] } | null,
  coverage: { log, unreadable_lines, ledger: { status, as_of, why }, availability, stores },
  limitations }
```

`limitations` carries `OUTCOME_LIMITATIONS` from `ops/backlog_ledger.mjs`. Nothing in the report claims product benefit, or that
an unchosen configuration would have succeeded (amendment, item 6).

**The cache, and why not mtimes.** `.orbit/router/report.json` **proposed** holds the two grains, 7 days and all time. The log's
part rebuilds when its size or mtime changes. The ledger cannot be keyed that way: it is derived, never a file
(`ops/backlog_ledger.mjs`), and a walk took 92 seconds on this repository on 2026-11-05 (51 s of user time, 426 rows). So its rows
are cached in `.orbit/router/ledger-rows.json` **proposed**, keyed on the main checkout's `HEAD`, refreshed in the background by
at most one process, at most hourly, under `orbit load run --priority side`. The report reads what is there and states its age
in `coverage.ledger.as_of`. `--fresh` walks now, for someone at a terminal who will wait. A read-only caller reads
`report.json` and never starts a refresh.

**Problems** are what the operator asked to see, as opposed to the Router saying no correctly (AAEG-10B-ROUTER_ANTI_PATTERNS):

| Code | Meaning | Counted when |
|---|---|---|
| `decision-unreadable` **proposed** | The decision file could not be parsed (exit 2 today) | any mode but `fixed` |
| `gate-store-unreadable` | Exists today on stderr | `automatic` |
| `automatic-unavailable` | The gate evidence is missing or stale | `automatic` |
| `no-decision` | No decision for a launch carrying a task: dispatch should have built one | `automatic`, with `task` set |
| `site-harness`, `worker-home-required` | Wiring refused a launch | `automatic` |
| `mode-raise-refused` **proposed** | A worktree asked for more than main. Until T-MW1QPLHR3EW7 lands, the report counts a line whose mode outranks `main_mode` the same way | any |
| receipt `mismatch` | The harness did not apply what was asked. Needs the observer in EN-MW33DCECIYFS | any |

A bare `no-decision` with no task is `kept-default`, not a problem: nothing was going to decide it.

### Each metric

| Metric | Source | Today | Unknown reads as |
|---|---|---|---|
| Mode, checks | `router.mode`, `gateView` | Built | `? unknown: <why>` |
| Launches, share, by site and harness | Launch log | New | `no data` |
| Outcomes and reason codes | Launch log | New; stderr only today | `no data` |
| Problems | Launch log | New | `no data`, never `none` |
| Ran lower | `mode` against `main_mode` | New | `no data` |
| Excepted launches, granted launches | `excepted`, `authority` | New with S10, S11 | `—` |
| Disagreement with fixed | Launch log's `shadow` | Split across three logs, none for headless | `unknown` where `disagrees` is null |
| Decision cost | Launch log's `shadow.decision_cost` | `decision.cost`, null in every walk step | `—` |
| Harness misfires | `receipt` | `unknown` for every launch: `observedClaude` and `observedCodex` have no production caller, so EN-MW33DCECIYFS adds one | `unknown` count beside the rest; `mismatch` is only shown where something observed it |
| First-pass | Ledger `first_pass`, joined to the log by task | Field exists; on 2026-11-05 known for 42 of 46 Opus (1M) rows, 135 of 148 Sol rows, 1 of 155 Astra rows | `—` below 5 rows |
| Rework | Ledger: `ci_attempts > 1`, `refusals > 0`, or a linked defect in `objective_outcome.defects` | Field exists. On 2026-11-05: 48 rows with several CI attempts, 0 with refusals, 0 with defects, and `refusals` known on 118 of 426 rows. So today it is nearly the complement of first-pass, as the mock's numbers are; a linked defect is what will split them | `—` below 5 rows |
| Cost per task | Ledger `cost_usd`, the mean over rows that have it | Known for Claude rows; 0 of 303 Codex and 0 of 6 Mirror rows (T-MVX0S2Z3WX97) | `—`, never $0 |
| Quota | TOKENS' cached row | Built | `—` |
| Expiring soon | `next_expiry` | Built, from `gateView` | `—` |
| Eligibility exclusions by reason | `models[].status` | Roster and stores built | `models unknown: <why>` |
| Evidence coverage | `coverage`, `n` | New | Always present, so unknown never reads as zero |

The ledger's rows name `claude-opus-5-5` and `claude-opus-5-5[1m]` apart, and the roster only the second. The report folds a
context suffix when joining, as `sameModel` in `lib/router/launch.mjs` does, and counts anything still off the roster on a
`not on roster` line in the raw report. A task's model comes from the log's `executed`, else the ledger row's `model`.

Holds under the supervisor (`lib/router/supervisor.mjs`) stay out of the first report: they write to a directory the caller
names, with no fixed location. The launch log's `held` outcome covers a held decision; a supervisor hold is deferred.

### How EINSTEIN reads it

EINSTEIN keeps proposing problems and never changes routing (docs/EINSTEIN.md). It reads the file the pane reads,
`<main>/.orbit/router/report.json`, and the raw `launches*.jsonl` for detail. It does not run the command: its brief requires
every output and cache to stay in its run folder, and a refresh would write outside it. One clause in `ops/einstein_brief.mjs`
names the two paths, and says a missing file is unknown coverage, not an absence of problems. EINSTEIN then reports routing
problems as it does any other, and the operator qualifies them. The all-time grain is what it uses. A stamp recording that it
read the report is deferred.

## Leftovers

### The walk: docs/ROUTER.md's "Using the Router", by hand

Run on 2026-11-05 on a throwaway project built with `project()` from `tests/helpers/backlog-fixture.mjs`, with a temporary HOME,
this branch's `bin/orbit`, and the real `_agent_launch` in `ops/agents.zsh` with a stand-in harness that records its argv. No model
ran. The first pass had two faults of the fixture's own (an uncommitted task; a worktree config left behind), so these results
are from the rerun.

| Step | Result | Found |
|---|---|---|
| 1. `gate show` | Works, with and without `--surface` | Once a record names a surface, unscoped answers automatic per surface (S11's `automatic_by_surface`), while a gate's row can still come from any surface; the pane never uses the unscoped form |
| 2. `request` as written | **Fails** without the two files the step assumes: exit 2, `untrusted plan path: expected owned, private, non-symlink storage`, for a `dispatch.json` that is simply absent | The message misleads (BF-MW33DDAQJSC8). The step did not say what the file holds or that a plan is created first. **Fixed in this pull request's docs/ROUTER.md** |
| 2. `plan route` as written | Exit 4, `no active plan`, until `orbit plan create` ran and the binding matched the plan's | Same doc fix |
| 2. Nothing qualified, as today | Exit 0: `refused`, `no-eligible-candidate`. The shadow line reads `recommended: null` | Correct, and the docs say so |
| 2. Stores hand-built, as S10 will write them | `selected`, `single-eligible`; the launch's argv unchanged in shadow; the recommendation in `shadow.jsonl` | The line reads `disagrees: true` whatever was recommended: `fixed.model` is null on an interactive launch, so `same()` in `modes.mjs` can never match. **Every interactive shadow line with a recommendation reads as a disagreement.** Assigned to T-MW1QPL50NFJN |
| 3. `gate record` here | Refused inside this agent session, as designed. On the fixture store, run without agent markers as `tests/router-gates.test.mjs` does: recorded | The operator's real store was not touched, and the guard was not overridden |
| 4. `automatic`, gates current | Claude routed: `--model`, the guard's `--settings` | Works |
| 4. No decision | Fixed, and `no-decision` on stderr | Works |
| 4. Codex, with Claude's records | Fixed, `automatic-unavailable` naming the gates | Works |
| 4. A decision choosing another harness | **Nothing starts:** `site-harness`, exit 1, "not started: the router refused this launch" | With a rules predictor this stops being rare. Assigned to T-MW1QPLHR3EW7 |
| 4. Withdraw by recording `fail` | Next launch fixed, `automatic-unavailable: G4` | Works |
| 5. `fixed` | Argv unchanged, in the main checkout, with a malformed decision file named | Works for this site; headless differs, next section |

Other corrections to the same section: it said G2 waits on T-MW1GHX9PVIFT and G3 and G4 on T-MW1GHXV4PHD3. Both are `DONE`, D5
failed, and the amendment drops the trials, so the section now says what is actually waiting. **Headless and BATCH were not walked to a live launch**: BATCH's resolver and headless dispatch's argument handling were run by hand as commands, and `tests/router-launch-sites.test.mjs` covers the rest.

### Each leftover

| Leftover | Result |
|---|---|
| Usage steps not proven by hand | **Settled:** the walk above. Docs fixed here; defects assigned below |
| A malformed decision file | **Settled**, by agent decision below: `automatic` stops a BATCH unit and an interactive launch runs fixed, because an unattended run should not silently run unrouted and an operator at a keyboard should not be blocked by a stale variable. **But the walk found two launches that break the rule the docs state.** Headless dispatch parses `--router-decision` before reading the mode, so a malformed file fails it even in `fixed` (exit 1), against "a malformed decision file cannot change a fixed launch". BATCH stops the unit in `shadow` too (exit 2, and `launch-agent.sh` treats any failure as a refusal), against "launches run as before". Assigned to BF-MW33DBOAT759. Each counts as `decision-unreadable` |
| Noise from `no-decision` | **Settled**, by agent decision below: keep it for a launch carrying a task, since dispatch should have decided it. A bare launch stays silent and is only logged. T-MW1QPL50NFJN |
| Worktree config | **Settled by T-MW1QPLHR3EW7:** main is the ceiling; local config may only lower it, with `mode-raise-refused` for a raise. Confirmed live: with main at `fixed` and a worktree at `automatic`, that worktree's launch routed. With main at `automatic` and a worktree at `shadow`, it ran shadow, which the rule allows and the log will count as `ran lower` |
| Headless shadow | **Assigned** to T-MW1QPL50NFJN. `siteRoute` already computes the recommendation for headless and `modeRoute` drops it; the log line carries it |
| Operator steps | **The operator's:** run `orbit update` after PR #1075 on each machine, and record no pass until its evidence exists. This session records no gate |

## Proposed execution tasks

### The tasks

The first four were minted by the seedling; each now carries an amendment pointing here. The last three are found work from
the walk, minted in this pull request.

| Task | What | Kind | Pts | Depends on | This plan adds |
|---|---|---|---|---|---|
| T-MW1QPL50NFJN | Log every launch and `orbit router report` | feature | 5 | T-MW1M6DF4ALAQ | Fields `authority`, `excepted`; site arguments; no void on an unreadable line; ledger cache on `HEAD`, not mtimes; `disagrees` null when the fixed model is unknown; `router` key gates the log; EINSTEIN's clause |
| T-MW1QPL9D683J | ROUTER row and pane, read-only (`ui`, attended Claude session) | ops-view | 5 | T-MW1M6DF4ALAQ, T-MW1QPL50NFJN | `granted`, `excepted`, `expired`; per-surface count; `router.checkOwners`; seven rows; the examples above; the Claude Design handoff |
| T-MW1QPLDL0KH9 | Pane writes: model off/on, check record, except, withdraw (`ui`) | feature | 3 | T-MW1M6DF4ALAQ, T-MW1QPL9D683J, EN-MW2S3GG0CVO0 | The `x` key and its dependency on S11; a malformed `excluded.json` refuses |
| T-MW1QPLHR3EW7 | Dispatch produces a decision; a non-main source may only lower the mode | feature | 8 | T-MW1M6DF4ALAQ, T-MW1QPL50NFJN | A 5-second bound with cached ledger rows; the harness rule below |
| BF-MW33DBOAT759 | A malformed decision file stops a launch that should run fixed | bugfix | 2 | none | Found work: headless in `fixed`, BATCH in `shadow` |
| EN-MW33DCECIYFS | Observe what the harness applied, at every site | feature | 5 | T-MW1QPL50NFJN | Found work: without it, every `receipt` is `unknown` and "harness misfires" can never show |
| BF-MW33DDAQJSC8 | `orbit router request --dispatch` misreports a missing file | bugfix | 1 | none | Found work: from step 2 of the walk |

Order: the log first, then the pane and dispatch decisions in either order, then pane writes. S10, S11 and S12 run independently of
these. [S16](model-routing.md#s16) needs the log and dispatch decisions, and it is the pane's first real data.

**The dispatch bound.** A dispatch waits at most 5 seconds for its route input. A live ledger walk took 92, so `orbit router
request --ledger-cached` **proposed** reads `ledger-rows.json`, and the request can then finish in time. A missing cache starts the
refresh, and the launch runs fixed with `no-decision` and the detail `input pending`.

**The harness rule.** A decision naming another harness than the site launches starts nothing (`site-harness`), and once S12's
rules prefer a configuration on another harness that becomes routine. BACKLOG and headless dispatch, which pick the launcher, launch
the decision's harness. A BATCH unit and a bare interactive launch, whose harness is already fixed, ask with `orbit router request
--harness <h>` **proposed**, which limits the roster to that harness.

### Names fixed

Each stays **proposed** until its task lands; these are the names those tasks use.

| Name | Is | Task |
|---|---|---|
| `.orbit/router/launches.jsonl`, `launches.<YYYY-MM-DD>.jsonl` | The log and its rotated files | T-MW1QPL50NFJN |
| `.orbit/router/report.json`, `ledger-rows.json` | The report's cache and the cached ledger rows | T-MW1QPL50NFJN |
| `orbit router report [--since <days>] [--fresh] [--json]`, `lib/router/report.mjs` | The report | T-MW1QPL50NFJN |
| `--site`, `--task`, `--own-model` on `lib/router/launch-site.mjs` | What a site tells the log | T-MW1QPL50NFJN |
| `__router__`, `ops/router_view.mjs`, `_ops_router`, `router.row`, `router.pane` | The row, view, viewer and cache files | T-MW1QPL9D683J |
| `router.checkOwners` | `{ "G2": "<ref>", ... }` in `.orbit/config.json`, validated in `plugin/lib/config.mjs` | T-MW1QPL9D683J |
| `expired` | A model status | T-MW1QPL9D683J |
| `.orbit/router/excluded.json`, `orbit router exclude\|include <harness>/<model>` | The exclusion store and its commands | T-MW1QPLDL0KH9 |
| `excluded-by-operator`, `exclusions-unknown` | Eligibility codes. A missing store is `none-recorded`, since nothing has been excluded; a malformed one is `unknown` and excludes every candidate, so a model the operator switched off is never routed | T-MW1QPLDL0KH9 |
| `x` | The checks page's exception key | T-MW1QPLDL0KH9 |
| `mode-raise-refused`, `sources.mode` (`{ status, mode, source }`) | The ceiling's reason code and the request's report | T-MW1QPLHR3EW7 |
| `--ledger-cached`, `--harness` on `orbit router request` | The two request options above | T-MW1QPLHR3EW7 |
| `decision-unreadable` | The reason code for a malformed decision | BF-MW33DBOAT759 |
| A gate record's `verdict: "excepted"` | The field the pane reads. S11 owns its shape; if it chooses otherwise, the pane follows | EN-MW2S3GG0CVO0 |

### Deliberately deferred

| Item | What would unpark it |
|---|---|
| Adding new models from the pane | The operator wants a model not on the roster |
| The harness-test key | A task wrapping the `fixture-client` probes |
| A pane key for grants | The operator finds S16's command list too slow. A grant takes roles, consequence, tools, permissions, a reference and an expiry, which is a form, not a `[y/N]` |
| A pane key for the mode | None intended: the operator wants the Router left on |
| Cost per task for Codex and Mirror | T-MVX0S2Z3WX97 |
| Diagnostics beyond the models table (under- and over-routing, token efficiency) | Real launches to look at; the metrics are derived later, as the operator said |
| Supervisor holds in the report | A fixed location for holds |
| An EINSTEIN read-stamp | EINSTEIN consuming the report, and a reason to know it did |
| A `failing` state for shadow | A shadow run that went wrong unnoticed |

### Agent decisions

Under yolo, recorded here and in the task and pull request.

- **The failing rule.** Automatic and either unavailable on every routed surface, or at least 3 problems in 24 hours. Why: the note left this to the plan, and the header must be one glance. Alternatives: any one problem (rejected: a single transient flips the alarm, and the Problems line shows it anyway); a rate over launches (rejected: small counts swing, and there is no data yet to choose one).
- **The log needs a `router` key.** Why: `orbit update` adds no file to a project that did not ask, and the opt-out needs no new key. Alternatives: log every adopted project, with an opt-out key (rejected: a new file and a new key for everyone); log only in shadow and automatic (rejected: loses the fixed baseline and leaves today's rendering empty).
- **An unreadable line is skipped.** Why: a launch line says nothing about any other line. Alternatives: void the records before it, as the gate store does (rejected: one torn write erases history the operator chose to keep forever); stop reading at it (rejected: the same, for everything after it).
- **The ledger cache keys on `HEAD`, at most hourly, in the background.** Why: the ledger is no file and a walk took 92 s. Alternatives: mtimes as the task said (rejected: there is no file); a walk per report (rejected: breaks the no-overhead rule).
- **A 5-second dispatch bound over cached rows.** Why: a dispatch should not wait a minute and a half for facts that change slowly. Alternatives: walk live (rejected: 92 s); always build in the background (rejected: every task's first launch would run fixed).
- **`x` joins the checks page; grants stay in the terminal.** Why: G2–G4 can now only be covered by exception, so a page with `r` alone could not do its job, while a grant is a form. Alternatives: no exception key (rejected: as above); a grant key too (rejected: too many fields for a `[y/N]`, and S10 has not landed).
- **A malformed decision keeps the site difference under `automatic` only.** Why: the unattended case should stop and the attended one should not. Alternatives: stop everywhere (rejected: a stale variable would block the operator); fixed everywhere (rejected: an unattended run would hide an Orbit bug).
- **`no-decision` prints only for a launch carrying a task.** Why: once dispatch decides, that line means something failed. Alternatives: always print (rejected: noise on every bare launch); log only (rejected: a failed dispatch would vanish from the tab where it can be seen).
- **BACKLOG and headless launch the decision's harness; BATCH and bare launches limit the request to theirs.** Why: a choice that starts nothing is not routing. Alternatives: always limit to the harness asked for (rejected: the Router could then never move work across harnesses, which the models table exists to show); leave the refusal (rejected: routine failures once S12 lands).
- **Claude Design and the handoff record stay in T-MW1QPL9D683J.** Why: the operator's seedling decision places them there and AC3 says so. Alternatives: run `/design` in this session (rejected: the assets would have no implementing task to return to); start a handoff record under this task (rejected: a second record for one design).
