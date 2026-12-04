---
id: RS-MWR94VEEHS5L
title: Investigate Homebrew toolchain compatibility before scheduling the remaining upgrades
type: RS
status: WONTFIX
owner: operator
stream: needs_operator
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-22
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: Brewfile }
    - { kind: path, ref: npm-globals.txt }
    - { kind: path, ref: install.sh }
    - { kind: interface, ref: "brew outdated --json=v2" }
  outputs:
    - { kind: doc, ref: backlog/rs-mwr94veehs5l.md, ac: [AC1, AC2, AC3, AC4] }
  effects: { writes: [backlog/rs-mwr94veehs5l.md], changes: [] }
  capabilities: { required: [macos-only, node-tests], tier_hint: frontier }
  consequence: high
  complexity: complex
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Complete the investigation before designing an implementation. For each named tool record installed source and version, candidate, actual callers, explicit or implicit constraints, evidence and uncertainty. Distinguish a confirmed hold from searched-and-none-found or unknown. Review the dates and provenance in the PR."
    check:
      command: >-
        grep -Eq '^Investigation completed: [0-9]{4}-.+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^Supabase constraints: .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^libpq constraints: .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^Vercel constraints: .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^ICU constraints: .+' backlog/rs-mwr94veehs5l.md &&
        grep -q 'bundle install --no-upgrade' install.sh
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "Compare installed and candidate behavior on representative, isolated fixtures. Record the versions, command, expected and actual result for each tool, or identify the specific blocker and recheck trigger. Review target selection, client/server compatibility, binary ownership and linkage in the PR."
    check:
      command: >-
        grep -Eq '^Supabase probe: (pass|fail|blocked) — .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^libpq probe: (pass|fail|blocked) — .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^Vercel probe: (pass|fail|blocked) — .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^ICU probe: (pass|fail|blocked) — .+' backlog/rs-mwr94veehs5l.md
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: "After the findings, record a disposition for every outstanding package, grouped where appropriate. Publish a sequence of individually scoped windows with prerequisites, owner, time or observable trigger, validation and a usable recovery or hold condition. Review the schedule in the PR."
    check:
      command: >-
        grep -Eq '^Design based on: .+' backlog/rs-mwr94veehs5l.md &&
        awk '/^Investigation completed: / {seen=1} /^Design based on: / && seen {ok=1} END {exit !ok}' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^Supabase decision: (schedule|retain|defer|already current) — .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^libpq decision: (schedule|retain|defer|already current) — .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^Remaining inventory: .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^Windows and recovery: .+' backlog/rs-mwr94veehs5l.md
      expected_exit: 0
  - id: AC4
    covers: docs-accurate
    text: "Carry a qualified Vercel cask migration and linked ICU consumer update through their scheduled windows. Record the two aliases and linkage/consumer checks on success or a specific hold, owner and revisit trigger for each. Review the evidence before closing."
    check:
      command: >-
        grep -Eq '^Vercel outcome: (migrated|already on cask|held) — .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^Vercel verification or hold: .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^ICU outcome: (dependents updated|already transitioned|held) — .+' backlog/rs-mwr94veehs5l.md &&
        grep -Eq '^ICU verification or hold: .+' backlog/rs-mwr94veehs5l.md
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: Record the final PR head, ci-ok run ID and passing result in the PR body under the repository’s suite-green rules.
    check: { command: npm test, expected_exit: 0 }
---

## Review note (2026-11-27, checked at the head after #1582)

Still wanted. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. Its spec block was complete except for the tier hint, now
frontier beside a high consequence and a complex task.

Versions have moved since this was written: the Supabase candidate is 3.4.0 (the text says 3.2.0), the Node
candidate is a later build, one ICU version has a rebuild, and one OpenSSL formula shows an installed version newer
than its current one, a downgrade that belongs in the inventory. Refresh the figures when the work starts.

One clause of AC1's check proves nothing: it greps install.sh for `bundle install --no-upgrade`, which is already
there. The rest of AC1 fails today, as do AC2 to AC4, so the criterion still fails first; treat that clause as
context, not evidence.

**The operator's step:** hold the quiet windows AC4 needs. An agent can do AC1 to AC3 now: they are research on
isolated fixtures. Its ICU item overlaps CH-MWR94V1L9GK4's Brotli window, since the Node candidate moves ICU: plan
the two together.

Determine what keeps the workstation on its current toolchain, whether each proposed replacement works for its actual callers, and when each qualified change can run. Append the findings first, then derive the implementation plan from them. The deliverable is this record with the dated investigation, schedule and disposition of the Vercel and ICU changes.

## Phase 1. Establish the baseline and investigate constraints

On 2026-11-22 `brew list --pinned` was empty. Orbit’s [Brewfile](../Brewfile) selects the Supabase tap and unversioned libpq. Its [installer](../install.sh) uses `brew bundle install --no-upgrade` and accepts an existing [Vercel executable](../npm-globals.txt) on PATH. The installed Supabase receipt came from Homebrew core. These observations explain how versions can lag while leaving the reason on this host open.

Refresh `brew outdated --json=v2`, `brew list --pinned`, `brew doctor` and the per-package previews. Capture executable paths, receipts, dependency and reverse-linkage information. Search relevant project manifests, lockfiles, CI action versions, scripts, shell paths, config, documented qualifications and their Git history. Include callers outside Orbit in the inventory where accessible. Keep private paths, customer identifiers, credentials and raw environment dumps out of the record. For each suspected pin state the evidence, owner and reason, or what was searched and what remains unknown. Document before/after behavior on disposable local fixtures with isolated configuration. Preserve the normal workstation PATH and use explicit candidate paths during the comparison.

| Component and observed versions | What the investigation must establish |
|---|---|
| Supabase CLI 2.120.0 → 3.2.0 | Compare the actual scripts’ flags, output, exit codes, noninteractive behavior and target selection. In v3, database commands default to local, hosted mutations require confirmation and config precedence changes. Check older `[inbucket]` sections and v3.2.0’s rejection of local `db.major_version = 13`. Exercise a representative config, local type generation or migration listing in both versions. Test remote targeting and decline behavior with a stub or isolated fixture. Never use a hosted mutation as a smoke test. [v2.120.0 baseline](https://github.com/supabase/cli/releases/tag/v2.120.0) · [v3 migration guide](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3) · [v3.2.0 release](https://github.com/supabase/cli/releases/tag/v3.2.0) |
| PostgreSQL client tools, libpq 18.6 → 19.0 | Inventory `psql`, `pg_dump`, `pg_restore` and linked native clients actually used, their PATH and source/restore server majors. Compare a read-only query and any parsed output. Where dumps are used, round-trip a fixture into the real target major in a disposable database. PostgreSQL warns that dumps from a newer client may fail to restore into an older server. Scope is the client tools. Leave server versions and real databases alone. [PostgreSQL 19 changes](https://www.postgresql.org/docs/19/release-19.html) · [pg_dump compatibility](https://www.postgresql.org/docs/19/app-pgdump.html#PG-DUMP-NOTES) |
| Vercel CLI 62.2.0 formula → cask (66.6.0 in the local catalog) | Homebrew moved the formula to a cask providing both `vercel` and `vc`. Check how each alias resolves, npm-global precedence, config/auth discovery and flags used by build scripts. Compare an offline caller and both aliases with isolated config. Verify that a previous executable can be restored if the cask cannot link. [Homebrew migration map](https://github.com/Homebrew/homebrew-core/blob/main/tap_migrations.json) · [Vercel cask and binaries](https://formulae.brew.sh/cask/vercel) |
| ICU 78.3 (`icu4c@78`) → consumers built against `icu4c@79` | Compare installed receipts and actual dynamic links with current formula dependencies. The installed Node receipt named ICU 78 while the libpq 19.0 formula selected ICU 79. Identify external consumers and running jobs as well as Homebrew dependents. Test representative consumers, including Node’s `Intl` behavior, on the proposed set. Keep 78 available while any consumer still links to it. [ICU 78 deprecation](https://formulae.brew.sh/formula/icu4c@78) · [libpq dependencies](https://formulae.brew.sh/formula/libpq) |

## Phase 2. Design and schedule from the findings

Give each tool an upgrade, retain, defer or already-current decision with supporting evidence. Group the refreshed remainder by impact and urgency, explicitly accounting for the earlier Git, fzf and OpenSSL findings and the Claude Code cask’s recorded [provider qualification](../docs/PROVIDERS.md). Reconcile packages already changed by the [Brotli task](ch-mwr94v1l9gk4.md). The investigations can start independently. Serialize changes that touch the same Node or ICU installation.

For each batch record its exact commands and refreshed dry-run package set, responsible owner, calendar window or observable quiet-period trigger, affected callers, smoke tests, failure threshold, and how to restore a verified prior executable/configuration or retain the current version. Check recovery availability before Homebrew cleanup. A failed, blocked or inconclusive probe needs a named blocker and a specific recheck trigger. Keep confirmed version holds in force until their consumers qualify.

In separate qualified windows, migrate Vercel to the cask, preserve credentials/config and verify both alias paths, versions and the representative caller. Let Homebrew update the linked ICU consumers together. Verify linkage with `brew linkage --test` on the consumers, run the same functional probes and retain any still-used ICU keg. Recheck Node job activity immediately before an overlapping change. Do not use a blanket `brew upgrade`, force unlink dependents, deploy anything, or change a remote database to complete this record. Schedule other qualified batches individually. Append dated results or evidence-backed holds here. PR review verifies the substance behind the criterion checks.

Design Map `SEAG-21A-TEST_EVIDENCE_OVER_VERSION_ESTIMATES` directs the investigation to test actual downstream workflows, particularly changed defaults, output and removed interfaces. Use the observed compatibility results to choose batch boundaries and rollback conditions.

Agent decision (2026-11-22, yolo): Keep the investigations independent and sequence overlapping machine changes in their schedules. Why: pin research can start while Node work is active. Alternatives: block this record on the Brotli update (rejected: delays read-only research); combine all changes into one window (rejected: obscures which upgrade caused a regression).

Sweep (2026-11-27, DO-MWXJLF7QVFTQ): operator, routed ops so an unattended grant does not launch it. Evidence: AC4 carries machine changes through scheduled quiet windows, as CH-MWR94V1L9GK4 does, and an unattended Morse grant keeps launching Node jobs; only the operator can hold the windows.

Operator decision (2026-12-04): close WONTFIX; superseded by orbit tools upgrade. vercel 68.0.0 and node 26.14.0 already upgraded via orbit update; the operator runs --all-brew in quiet windows.
