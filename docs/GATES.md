# Gates: the registry, the System One client and `orbit gates check`

[Documentation index](README.md)

A gate is one small decision with described options and a truth that is later observed. Gates answer by rules first, and
every gate is in `audit`: its decisions are written down and nothing acts on them. The first half of this page is the
gates ([The five gates](#the-five-gates)); the second is the door a decision model will use, and how to see that it is
answering ([Check](#check)).

## The five gates

`lib/gates/registry.mjs` holds each gate's options, in canonical order, its ordered rules, a model slot that is `null`
today, its fallback and its truth source. The first rule that holds answers; with none, the fallback does. A rule covers
a set of failures only when it covers every one: an empty list, or one failure outside the list, is not a match.

| Gate | Options | Rules, in order | Fallback | Truth source |
|---|---|---|---|---|
| `ci-failure-class` | `flake`, `pre-existing`, `regression`, `infrastructure`, `abstain` | runner-acquire error → `infrastructure`; every failing test on the quarantine list → `flake`; every failing test also fails on the tip → `pre-existing`; a failing test this diff adds → `regression` | `abstain`, to the operator | The Linux rerun on the batch tree and the tip, and the eventual green |
| `macos-only-class` | `timing-flake`, `darwin-real`, `abstain` | every failing test in the Darwin timing quarantine → `timing-flake` | `abstain`, to the operator | The macOS rerun of the failing tests on the batch tree |
| `risk-tier` | `low`, `medium`, `high` | routed `irreversible` → `high`; touches a hub file → `high`; two or more red rounds → `high`; over 500 lines changed → `high`; over 100 lines changed or one red round → `medium`; otherwise → `low` | `high`, deterministic (no diff size given) | Lands green, or red at landing |
| `needs-socrates` | `additive-only`, `changes-pinned`, `abstain` | append detector says `additive` → `additive-only`; says `changes-pinned` → `changes-pinned` | `abstain`, to Socrates: the detector's `unknown` lands here | A sample of the operator's adjudications, and CI |
| `stuck-worker` | `retry-same`, `reroute-family`, `route-operator` | RRR of at least 0.5 over at least 3 cause entries → `reroute-family`; 2 attempts → `route-operator`; fewer → `retry-same` | `route-operator`, to the operator (no attempt count given) | The next attempt's outcome |

RRR is the share of a task's `## CI attempts` causes that repeat an earlier one: `first`, `fix round`, `fix round`, `fix
round` is 0.5.

The caller builds the state, and a field it leaves out only means no rule matches on it:

| Gate | State fields |
|---|---|
| `ci-failure-class` | `runner_acquire_error` (true or false); `failing_tests`, `quarantined_tests`, `tip_failing_tests`, `added_tests` (lists of test names) |
| `macos-only-class` | `failing_tests`, `darwin_quarantined_tests` (lists of test names) |
| `risk-tier` | `route_class`; `paths`, `hub_files` (lists of paths); `prior_red_rounds`, `lines_changed` (numbers) |
| `needs-socrates` | `append_detector`: `additive`, `changes-pinned` or `unknown` |
| `stuck-worker` | `causes` (the list of cause entries); `attempts` (a number) |

## Decide

```js
import { decide } from './lib/gates/decide.mjs';
const { verdict, q, layer, policy_version, abstained, mode } = decide('ci-failure-class', state, { project });
```

`layer` is `rule` or `fallback`; `model` joins them when a gate gets a model. `q` is 1 for a rule and null for a fallback.
`abstained` means the gate escalates to its fallback's owner rather than answering, so a deterministic fallback does not
abstain. `policy_version` is a hash of the gate's whole policy, predicates included, so an edited rule starts a new
version. An unknown gate throws and writes nothing; a state that is not an object reaches the fallback.

### The ledger

Each decision appends one row to `~/.config/orbit/gates/decisions.jsonl`, per machine:

```json
{"at":"2026-11-08T00:00:00.000Z","gate":"ci-failure-class","mode":"audit","layer":"rule","rule":"all-quarantined","verdict":"flake","q":1,"abstained":false,"policy_version":"<hash>","inputs_hash":"<hash>"}
```

The row holds a hash of the state, never the state. It has `truth` only when the caller already knows the outcome, as a
replay does; writing an outcome observed later is not built yet, and a gate needs it before it can move to `enforce`. A
ledger that cannot be written leaves the decision standing and comes back as `ledger_error`, for the
caller to raise.

### Audit, then enforce

A gate's mode is `gates.modes.<gate>` in config ([CONFIG.md](CONFIG.md)), `audit` unless it says `enforce`. In `audit` a
caller gets the verdict and must not act on it; it acts only when `mode` is `enforce`. No caller acts on a verdict today.

Moving a gate to `enforce` is a switch-on for the operator, after at least a week in `audit` and at least 100 judged
decisions, a judged decision being a row whose outcome has been observed from the gate's truth source. A decision model
fills a gate's slot only where a confident wrong answer costs a wasted call later caught by CI, never a hidden
regression, and only if it beats both Haiku and the rules on cost per correct verdict on the same items
([plans/target-architecture.md](plans/target-architecture.md), section 3).

## The door

Jev answers through a System One door. Orbit reaches every door through one client,
`lib/gates/systemone-client.mjs`: the design-map rerank ([DESIGN-MAP.md](DESIGN-MAP.md#jev-reranking)) runs on it today,
and no gate decision does yet ([plans/target-architecture.md](plans/target-architecture.md), section 3). This page is
the visible half: a Jev that stops answering leaves a search on its fallback order and looks like a map ranking a little
worse, so Orbit checks the door directly and keeps the last state where you can see it.

## Check

```bash
orbit gates check [--json] [--timeout-ms <n>]
```

`orbit gates check` sends one known-answer request per enabled backend, all at once, with one attempt and no retry (30
seconds each unless `--timeout-ms` says otherwise). The request is the design map's question shape over a fixed, synthetic
question and passage whose answer is yes, so nothing of a project's leaves the machine. Each backend prints one line:

```text
typesafe  ok  snapshot jev-1.14.0  typesafe https://api.typesafe.ai/v1/systemone
local  timeout  snapshot -  llamacpp http://127.0.0.1:8080/v1/systemone  network-error: fetch failed
```

The exit code is 0 only when every enabled backend is ok, 1 when one is not and 2 when the command could not run (no
project, a bad argument). `--json` prints `{ ok, backends: [{ name, door, endpoint, key_env, expected_snapshot, at,
state, cause, snapshot }] }`. A project with no backend sends nothing, says so and exits 0.

`orbit drain` runs the check at its start and resume, for at most 15 seconds. A backend that is not ok is a warning on
stderr and a `gates-check` row in the drain's `log.jsonl`; it never refuses ([DRAIN.md](DRAIN.md)).

## States

| State | Means | Comes from | Look at |
|---|---|---|---|
| `ok` | The backend gave the known answer, from the pinned snapshot | HTTP 200, valid body, Noul of at least 0.5 | Nothing |
| `auth` | The key is missing, refused or out of credit | No key variable set (nothing is sent); HTTP 401, 402, 403 | The variable the line names, and the account |
| `model-missing` | The door does not have the model, or the door itself has moved | HTTP 404; HTTP 400 naming the model | The door's model list and its retirement notices, then `gates.backends.<name>.model` |
| `model-mismatch` | The door answered, from another model than the pinned id: the pinned snapshot has moved | HTTP 200 whose `model` differs from `snapshot`; the line prints the model that answered | Whether the new model is acceptable, then `gates.backends.<name>.snapshot` and `model` |
| `schema` | The door answered, but not as System One does | Any other 4xx; a body that fails validation; a wrong known answer | The endpoint and door in config; a vendor change |
| `cooldown` | The door is telling callers to wait, and a search would rest | HTTP 429, 529, 5xx. In the record, also a search that scored nothing, with the failure as its cause | Wait, or the vendor's status |
| `timeout` | No answer | The time limit passed, or the connection failed (cause `network-error`) | The network, the proxy variables, or the local server |

A disabled backend prints `disabled`, is sent nothing and does not affect the exit code.

## Backends

A backend is a door with its settings, named under `gates.backends` ([CONFIG.md](CONFIG.md)). A backend's door defaults
to its name, and the door's defaults fill what the entry leaves out:

| Door | Endpoint | Model | Snapshot | Key variable |
|---|---|---|---|---|
| `typesafe` (the default) | `https://api.typesafe.ai/v1/systemone` | `jev-1.14.0` | `jev-1.14.0` | `TYPESAFE_API_KEY` |
| `openrouter` (optional) | `https://openrouter.ai/api/alpha/decisions` | `typesafe/jev-1.14` | `typesafe/jev-1.14-20261014` | `OPENROUTER_API_KEY` |
| `llamacpp` (optional) | `http://127.0.0.1:8080/v1/systemone` | `kev-4b` | any | none |

Orbit calls TypeSafe directly unless a project says otherwise: one key and one pinned snapshot, shared with the projects
that adopt Jev. OpenRouter adds a hop and no second provider for Jev, so it stays an optional backend.

A gateway's `POST /v1/decisions` is the `openrouter` door with its own `endpoint`, `model` and `keyEnv`:

```json
{
  "gates": {
    "rerank": "typesafe",
    "backends": {
      "typesafe": { "keyEnv": "TYPESAFE_API_KEY" },
      "openrouter": { "enabled": false },
      "gateway": { "door": "openrouter", "endpoint": "https://gateway.example/v1/decisions", "model": "jev-latest", "keyEnv": "GATEWAY_KEY" },
      "local": { "door": "llamacpp", "model": "kev-4b", "enabled": false }
    }
  }
}
```

With no `gates` key, a project with `designMap.rerank.jev` on has one backend, `typesafe`, and any other project has
none. `gates.rerank` picks the backend the design-map rerank uses; unset, it is `typesafe`, and naming another backend
under `gates.backends` does not move the rerank. A project with the rerank on always has its backend checked, named or
not. To stay on OpenRouter, set `gates.rerank` to `openrouter` and name it under `gates.backends`.

The rerank keeps its registered question, window, attempts and cooldown on every door. A door's `snapshot`, or a
configured one, is held to the response; a backend that sets its own `model` has no pin until it names a `snapshot`. The
study behind the rerank measured Jev 1.14 through OpenRouter
([design-map-jev-rerank-larger.md](research/design-map-jev-rerank-larger.md)); `jev-1.14.0` is the same release at
TypeSafe's own door, and it, like any model a project chooses, has not been re-measured there.

A plain http endpoint must be on the loopback address, and config holds a key variable's name, never a key. Codex hands
a stdio server only a short list of variables, so `orbit design-map setup` and the seedling launch name the rerank
backend's key variable for it. A registration made before the default moved reads stale in `orbit design-map setup
--check` until setup runs again, and until then a rerank in a Codex session reads `auth`.

## What is recorded

Both files are per machine, in `~/.cache/orbit/`, and neither holds a key. A fault writing them never reaches a check or
a search.

- `gates-state.json`: each backend's last state, cause, snapshot, time, end of rest (`until`) and `source` (`check` or
  `rerank`). A search writes on a stop, on a cooldown and on its session's first success after either, so the last state
  stays current between checks.
- `gates-cooldowns.jsonl`: one row for every cooldown and every stop, with its cause, from a search or a check.

TOKENS reads the first as its `jev:` line, with no line until there is a record:

```text
jev: cooldown until 14:03  timeout  2m ago
```

With more than one backend, the line names each. The record is per machine, so a backend's row can come from any project
on it, and a backend no project uses any more keeps its last row and its age.
