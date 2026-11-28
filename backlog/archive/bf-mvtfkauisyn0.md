---
id: BF-MVTFKAUISYN0
title: Verify locale handling in production lsof path readers
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "For each production lsof reader that compares a path it reads (a cwd or an open file) with a path Orbit holds, record native UTF-8/C comparisons and fix only demonstrated identity, hold or cleanup errors. Keep a named regression for each confirmed error that fails on the parent and passes after the fix, plus a failed-query case (lsof fails with stderr, or prints no row for a live pid) that refuses cleanup rather than reading the folder as free. Record unaffected readers explicitly."
    check:
      command: node --test tests/ops-worktrees.test.mjs tests/ops-codex.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18a46-1eee-7640-850c-335ad1578513, usage: { input: 147355, cache_read: 7333888, output: 29947 } }
---

Found during BF-MVTBA7Z52YA5: native macOS `lsof -Fn` prints a non-ASCII path's own bytes under
`LC_ALL=en_US.UTF-8` (and `C.UTF-8`) but escapes them as `\xNN` under `LC_ALL=C`. A live `/bin/sleep` whose cwd was
`<tmp>/wt-é` read `n<tmp>/wt-é` under UTF-8 and `n<tmp>/wt-\xc3\xa9` under C; U+2028 and `ï` behaved the same.
The production lsof readers inherit the caller's locale, so a caller running in C (no `LANG`, a launchd or cron job,
an explicit `LC_ALL=C`) reads a path that names no folder. Readers to check:

- `ops/agents.zsh:918`, `_wt_whois`'s cwd field: `_wt_end` compares `_agent_root "$cwd"` with the worktree and
  `continue`s on a mismatch, so an agent in a non-ASCII worktree may be left running while its worktree goes.
- `ops/agent_holds.mjs:99` and `:162`: the cwd and rollout rows behind AGENT/HOLD records and the cleanup gate; an
  escaped cwd fails `git -C`, so a live agent may hold no worktree.
- `ops/tab_status.mjs:295`, `openRollouts`: the rollout paths the live tab matches against the sessions folder.
- `ops/ops_menu.zsh:265` and `ops/agents.zsh:1364`: cwd readers in the menu and `_wt_procs`.

Reproduce each consumer's behavior before changing it: an escaped byte alone does not prove a wrong hold or an unsafe
cleanup. Note that pinning C, as the ps readers do, is the wrong fix here (it causes the escaping); a reader that
compares paths needs the bytes, as `ops/dispatch_headless.mjs:commandOf` now reads ps in a UTF-8 locale.

## Tests that prove it

- The smallest confirmed input as a named test beside that reader's tests, with a PATH `lsof` replaying the native
  bytes per locale (the shape of tests/helpers/locale-ps.mjs), failing on the parent first.
- A failed query: lsof exits 1 with stderr, or prints no `n` row for a live pid; the cleanup refuses (keeps the
  worktree) and no hold is dropped, never reading the folder as free.
- An ASCII path reads the same in both locales; preserve each reader's existing contract.

## Boundaries

ps readers are BF-MVTBA7Z52YA5's (done) and BF-MVT5MPZBNU6J's. Do not change readers with no demonstrated error, and
do not broaden this into process-reader consolidation or different ownership rules.

## Investigation (2026-10-30)

Parent: `879b9dd5e68af5e9a5c3085c39fccd18307ef167`.
Native macOS reproduction: launch `/bin/sleep 60` in a temporary `wt-<name>` with an inherited
open `rollout-test.jsonl`, query `/usr/sbin/lsof -a -p <pid> -F <fields>` for `n`, `pfn`, `pn`,
and `pRcn` under `en_US.UTF-8`, `C.UTF-8`, and `C`, then terminate and reap the owned sleep.
Every query exited 0. Both UTF-8 locales returned the cwd and file's own bytes; C returned
`é` as `\xc3\xa9`, `ï` as `\xc3\xaf`, and U+2028 as `\xe2\x80\xa8`. ASCII was identical.
`tests/helpers/locale-lsof.mjs` replays these rows at the executable boundary.

Root-cause hypothesis (before production edits): the named lsof readers inherit C and accept
nonempty escaped names as filesystem identities. Exact matching then silently loses ownership,
while missing-row guards do not run. Pinning only these lsof calls to the platform's UTF-8 locale
should restore the same consumer decisions as ASCII. It is refuted if native-byte replay still
loses those identities. One additional confirmed parser issue in this same path is
`openRollouts`'s `^n.*` regex: its dot excludes U+2028, so even UTF-8 fails there. Match the
whole newline-delimited record. A query that exits 1 with stderr after printing cwd rows also
currently passes `liveProcs`'s error-only check; the scan must refuse that incomplete evidence.

Before-fix commands:
- `node --test --test-name-pattern=BF-MVTFKAUISYN0 tests/ops-worktrees.test.mjs tests/ops-codex.test.mjs tests/ops-tooling.test.mjs`
- `node --test --test-name-pattern='BF-MVTFKAUISYN0: liveProcs reads' tests/ops-codex.test.mjs`

Observed consumer failures (all named regressions, before production edits):
- `ops/agents.zsh:_wt_whois` → `_wt_end`: C returns success without signalling the idle agent;
  UTF-8 signals it before reporting success. `_agent_root` cannot resolve the escaped cwd.
- `ops/agent_holds.mjs:liveProcs` → `collect`: C loses the folder HOLD; escaped open-rollout
  paths also lose the working status and workdir HOLD. `roots` loses the agent because git
  cannot resolve the escaped cwd. ASCII holds/roots remain intact.
- `ops/tab_status.mjs:openRollouts` → `findCodexRollout`: an old resumed session under a
  non-ASCII sessions folder returns null under C, and U+2028 also fails under UTF-8.
- `ops/agents.zsh:_wt_procs` → `clean_view.openIn`: C loses the running process's worktree
  association (zero active processes instead of one); this reader is informational, not a cleanup veto.
- `ops/ops_menu.zsh:_index_lock_ok`: C calls a live git's lock stale and offers removal when
  git has no open descriptor on the lock. Failed/empty cwd queries also offer removal.
- `liveProcs` accepts partial stdout despite exit 1 with stderr. Empty/error queries without
  a cwd already refuse cleanup. `_wt_end` already keeps a worktree on an absent cwd.

Unaffected contracts: ASCII paths; `_index_lock_ok`'s `lsof -t <lock>` only returns pids and
needs no locale change; roots is a best-effort display/launch reading, not cleanup authority;
openRollouts returns [] on an empty/failed query. No ps readers or ownership rules change.

Final pre-fix replay: 36 cases, 12 pass and 24 fail (exit 1). The ASCII controls and existing
missing-cwd refusal pass. C identity regressions fail; `openRollouts` with U+2028 fails in UTF-8 too.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
CLI searches used the dispatch's ORBIT_DESIGN_MAP_SESSION and `--hybrid --rerank`.
Queries, in order:
1. Project: `what broke when lsof path readers and agent hold cleanup changed`
2. testing-and-verification: `Prefer native-output regression tests at executable boundaries when locale changes process path identity`
3. code-design-and-refactoring: `Prefer local fixes to demonstrated path parsing failures over consolidating process readers`
4. reliability-and-operations: `Refuse destructive cleanup when process ownership queries return incomplete evidence`

- PH8E7DF347F89236ADEA99-S1-EMPTY_LSOF_OUTPUT_NOT_FAILURE: applied: retain liveProcs' per-pid checks for silent exit 1 with or without rows, preserving the exited-pid contract; refuse diagnostic-bearing failures.
- PH3F7C84936CC823838915-S1-UNREADABLE_LIVE_HOLDER_KEEPS_REFUSING: applied: failed/empty live-pid queries keep worktrees; no liveness exceptions widened.
- WELC-02-TESTS_DETECT_CHANGE: applied: native-byte replay pins downstream decisions plus ASCII and existing failure contracts.
- SEAG-15-PREFER_INCREMENTAL_IN_PLACE: applied: fix the proven lsof call sites in place without replacing or consolidating process readers.
- none found (design reliability-and-operations): no additional returned directive had a fitting applies_when for these process readers; the two project directives above govern the cleanup behavior.

Agent decision (2026-10-30, yolo): Pin each demonstrated lsof path reader to the platform UTF-8 locale and refuse incomplete destructive probes. Why: native replay isolates path presentation as the cause and existing ownership rules suffice. Alternatives: decode C escapes (rejected: adds a separate filename decoding contract); consolidate all process readers (rejected: outside scope and unnecessary to fix the demonstrated errors).


Additional pre-fix failure: `node --test --test-name-pattern='_wt_whois with partial-error'
tests/ops-tooling.test.mjs` exited 1: a failed lsof that printed a cwd still signalled the
fixture agent and removed its worktree. `_wt_whois` now discards failed partial output,
so the existing missing-cwd refusal protects it.

## Found work

- T-MVU9BZZJR167 — Preserve non-ASCII cwd identity in LOAD salvage lsof probes.
  Sibling search: `rg -n lsof ops chain lib plugin`. LOAD's macOS `readProcs` is
  outside the assigned consumers. Native-row replay through readProcs/salvagePlan
  classified an existing `wt-é` as a salvage candidate under C, but not UTF-8.
  Its reader remains unchanged here; the minted bugfix carries reproduction and checks.

Lesson: none. The violated path-identity and incomplete-query invariants are captured in tests.

The first post-fix replay passed 35/37 cases and exposed the remaining exact-path failure
for trailing U+2028 in the same hold/roots consumer: `roots` trims git's entire output
(`agent_holds.mjs:208`), and the cleanup CLI trims each input worktree (`:655`).
Both remove a real trailing filename character, so the locale fix alone is insufficient.
These cases also failed on the parent. Refined hypothesis: preserving lsof bytes must extend
through these two comparison inputs; removing only git's LF terminator and retaining each
LF-delimited stdin path should make the already-failing root/cleanup regressions pass.
This changes no ownership rules or process discovery.

The broad AC1 run caught an over-strict first implementation of the lsof exit check.
A native follow-up with one owned live sleep plus a nonexistent pid returned exit 1,
valid rows, and no stderr; the live-only query returned 0 and the gone-only query 1
with no rows. Therefore silent exit 1 (including surviving rows) must retain the existing
per-pid liveness checks. Only diagnostic-bearing/nonstandard failures refuse outright.
The partial-error regression includes stderr and remains a refusal. A named mixed-pid
control pins this native contract beside the existing zombie tests.

## Verification and proposed closure

- Final AC1 command: exit 0, 173/173 tests, zero skips or cancellations.
- Targeted mixed-pid/failure and memory-fixture verification: 22/22 pass.
- `zsh -n ops/agents.zsh` and `zsh -n ops/ops_menu.zsh`: exit 0.
- Generality/secret scan passed; backlog lint passed (679 task files); static safety passed (15/15).
- `orbit test affected` was run during the work and after the final code/test change.
  Its 31 files are run as the exact AC1 command plus the remaining files; final results go in the PR.
- AC1 is marked. Closure is proposed conditional on the final PR head's required ci-ok;
  AC2 remains locally unset and its `npm test` command unchanged. No local full suite was run.

The final fix preserves path bytes in the six confirmed probes and their comparison inputs,
rejects failed destructive probes, and preserves the native silent-exit-1 race contract.
The existing memory-swap fixture now supplies its own empty process list, so testing its
terminal refusal cannot depend on the host's agents.
