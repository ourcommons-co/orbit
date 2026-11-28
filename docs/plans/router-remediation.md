# Router remediation plan

Initiative [EN-MWIJUK8KQQ50](../../backlog/en-mwijuk8kqq50.md). Approved by the operator on 2026-11-16. The member
task files are the source of truth for scope and acceptance; this page records why the work exists, the order and
what changed along the way.

## Why

Orbit's own repository has run `router.mode: automatic` with policy `orbit-best-guess-v1` since 2026-11-09. In its
main checkout's launch log (`.orbit/router/launches.jsonl`, read 2026-11-16), 50 automatic launches produced 4
routed launches, all to the capable default `codex/gpt-6.1-sol` at high effort. No cheap profile (DeepSeek, Fable
low, Sol low, Mirror's Beam) ran outside qualification. There were three causes:

- **(a) Tasks were never fully characterized.** lib/router/characterization.mjs needs a summary, acceptance, scope
  and permissions. Almost no task named its scope (`spec.effects.writes`), and nothing on the task path set
  complexity. So every routed launch was `missing-characterization`, took the capable default, and never reached
  Jev's advice.
- **(b) Unattended parents never delegated.** Routed parents had a two-child grant and used none, for three reasons:
  - no brief told an agent the child commands exist;
  - a parent could not read a managed child's raw output;
  - read-only native children were held under the writable parents every real launch registers.
- **(c) Interactive sessions could not reach cheap workers, and their policy skip looked like a failure.** Under a
  policy they are deliberately unrouted (the 2026-11-09 amendment), but they logged `kept-default` with no reason,
  and they could not register as parents.

## Order and status

| Unit | Task | Part | Status |
|---|---|---|---|
| U1 | [T-MWIJU21R062L](../../backlog/t-mwiju21r062l.md) log `manual-unrouted` and count kept-default by reason | (c) | done, #1292 |
| U2 | [T-MWIJUFXWQRNQ](../../backlog/t-mwijufxwqrnq.md) `spec.complexity`; list-form suite-green covers excluded | (a) | done, #1293 |
| U4 | [T-MWIJUH1SR9BO](../../backlog/t-mwijuh1sr9bo.md) nine hand-verified low-consequence specs | (a) | done, #1296 |
| U7 | [T-MWIJUIRWORYB](../../backlog/t-mwijuirworyb.md) readable managed child result; `orbit router child template` | (b) | done, #1295 |
| U3 | [T-MWIJUGE5CQQE](../../backlog/t-mwijuge5cqqe.md) new tasks start with a spec block lint requires filled | (a) | done, #1298 |
| U6 | [T-MWIJUIHEA218](../../backlog/t-mwijuihea218.md) enforce read-only native children, then allow them under writable parents | (b) | done, #1299 |
| U8 | [T-MWIJUJ0841W7](../../backlog/t-mwijuj0841w7.md) headless parent brief gets a delegation section | (b) | done, #1300 |
| M1 | [T-MWIJUI0XQWFL](../../backlog/t-mwijui0xqwfl.md) measure specified tasks against default launches | (a) | done, #1308 |
| U9 | [T-MWIJUJ7LPLM9](../../backlog/t-mwijuj7lplm9.md) BATCH brief section, one chain-brief section per PR | (b) | done, #1301 |
| U10 | [T-MWIJUJFHV3CW](../../backlog/t-mwijujfhv3cw.md) interactive task sessions register as parents for managed children | (c) | done, #1302 |
| U11 | [T-MWIJUJPQDG7L](../../backlog/t-mwijujpqdg7l.md) interactive native children through a passthrough guard | (c) | done, #1303 |
| U5 | [T-MWIJUHJ8YQ76](../../backlog/t-mwijuhj8yq76.md) require the spec block on Orbit's open feature, bugfix, refactor and hook tasks | (a) | done, #1309 |
| Follow-up | [BF-MWJ6D2GX8ELA](../../backlog/bf-mwj6d2gx8ela.md) let eligible small headless tasks reach the small profiles | (a) | done, #1377 |
| Follow-up | [BF-MWJ6D32BLYRY](../../backlog/bf-mwj6d32blyry.md) count activation exceptions in the report headline | (a) | done, #1379 |
| Follow-up | [T-MWITGRNSMIV7](../../backlog/t-mwitgrnsmiv7.md) test a routed headless parent and its delegation brief end to end | (b) | done, #1436 |

All three specified ordinary tasks in M1 ran on `sol-medium` and landed with zero failed CI runs. That result
gave U5 the go-ahead. [M1 results](../../backlog/t-mwijui0xqwfl.md#results)

Related work has its own records for the [Codex trust case](../../backlog/bf-mwitonuogfg9.md) and
[installed-build qualification and activation](../../backlog/t-mw8jqaklwj1p.md).

## Decisions and changes

- **Specs instead of a scope fallback.** Tasks state real `effects.writes`. The Router does not default scope to the
  worktree root, which would make scope meaningless and let cheap routes through on unverified breadth.
- **A missing consequence stays unknown,** never defaulted to low.
- **A task's spec may state `small`, `ordinary`, `complex` or `consequential`, never `extraction`.** Extraction stays a
  launch's explicit read-only operation.
- **Unattended Claude parents keep strict delegation;** only interactive parents get the passthrough guard (U11).
- **Interactive delegation starts with managed children (U10), then native (U11).**
- **U1 keeps the bridge's empty `decision=` line.** That line is what sends BACKLOG's row through its reserved launch,
  so the reason is logged at the launch site instead.
- **The 2026-11-16 Socrates critique changed four units:**
  - U6 must enforce read-only before relaxing the parent-match check. A "read-only" native child was otherwise given
    Edit and Bash.
  - U4 hand-verifies about ten specs instead of backfilling from task text.
  - U5 is EN-3's switch-on in ops/task-spec.mjs.
  - The measurement M1 precedes U5.
- **Not adopted:** the critique's advice to park (b) and (c) until M1, because the operator asked for all three.

## Activation

Practical routing runs on a machine-local operator activation that lasts seven days by default. It is renewed with
`orbit router activate --policy orbit-best-guess-v1 --settings <file>`, run from the operator's own terminal;
[ROUTER.md](../ROUTER.md) describes the settings file, the bounds and the `--check` preview. A harness build change drops that build's qualification, and `activate --check` names it. On
2026-11-16 the Codex managed read-only child boundary was re-qualified on its new build, the DeepSeek and Reflection
bounds were re-evidenced, Mirror's G1 was recorded again, and the activation was renewed for seven days.

## Verification

- **Each PR:** `orbit test affected`, then `node --test` on the listed files; the final head's `ci-ok` run is the
  suite evidence.
- **(a):** `orbit router request <specified task> --role implement --boundary headless --tool read --tool shell --tool
  edit --permission unrestricted-write --out <file>` records `complete: true`. A task with `spec.complexity` is
  classified from it. One with no complexity reaches Jev's advice, which on 2026-11-16 returned
  `jev-insufficient-margin` (ordinary 0.74, below the 0.8 threshold) and kept the capable default. M1 then shows a
  routed launch below `sol-high` in `orbit router report`.
- **(b):** a routed headless parent's file under `.orbit/router/parents/` shows a child, and `orbit router child run`
  printed its final message.
- **(c):** an interactive task launch logs `manual-unrouted` with the operator's model unchanged, carries
  `ORBIT_ROUTER_PARENT`, runs a managed child, and is revoked on exit. After U11, an ordinary Agent call there still
  works.
- The [eight-day follow-up](../research/router-routed-vs-default.md) reports the routed and default cohorts
  and identifies which outcomes the launch log and ledger could establish.
