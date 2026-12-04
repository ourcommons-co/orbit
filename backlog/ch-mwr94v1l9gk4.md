---
id: CH-MWR94V1L9GK4
title: Qualify the Brotli security update and apply it when Node jobs are settled
type: CH
status: WONTFIX
owner: operator
stream: needs_operator
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-22
origin: { by: operator }
spec:
  inputs:
    - { kind: interface, ref: "brew upgrade --dry-run brotli" }
    - { kind: interface, ref: "orbit status --json" }
    - { kind: path, ref: package.json }
  outputs:
    - { kind: doc, ref: backlog/ch-mwr94v1l9gk4.md, ac: [AC1, AC2, AC3] }
  effects: { writes: [backlog/ch-mwr94v1l9gk4.md], changes: [] }
  capabilities: { required: [macos-only, node-tests], tier_hint: frontier }
  consequence: high
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Establish whether this Mac needs a Brotli update. Record the installed and candidate builds, the upstream fix, the running Node build’s Brotli version and the refreshed package changes Homebrew predicts. Review the evidence supporting the verdict in the PR."
    check:
      command: >-
        grep -Eq '^Brotli assessment: (update needed|already fixed|unaffected) — .+' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Homebrew preview: .+' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Consumer evidence: .+' backlog/ch-mwr94v1l9gk4.md
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "For a needed update, show two dated workload observations, how new relevant work was kept out of the window, and the final check immediately before the change. Already-fixed or unaffected installations may close on verified no-change evidence. Review the observations and restore procedure in the PR."
    check:
      command: >-
        (grep -Eq '^First workload check: [0-9]{4}-.+' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Pre-upgrade workload check: [0-9]{4}-.+' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Recovery: .+' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Brotli assessment: update needed — .+' backlog/ch-mwr94v1l9gk4.md) ||
        (grep -Eq '^Brotli assessment: (already fixed|unaffected) — .+' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^No-change proof: .+' backlog/ch-mwr94v1l9gk4.md)
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: "Close an applied update only after recording the targeted command, installed result, successful linkage and Node Brotli round trip, and a representative affected workflow passing from a fresh process. A no-change result must agree with the assessment. A busy window or failed smoke check leaves the task open."
    check:
      command: >-
        (grep -Eq '^Brotli outcome: applied$' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Brotli assessment: update needed — .+' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Applied command: brew upgrade brotli$' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Installed after: .+' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Smoke results: linkage passed, Node round trip passed, workflow passed — .+' backlog/ch-mwr94v1l9gk4.md) ||
        (grep -Eq '^Brotli outcome: no change$' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^Brotli assessment: (already fixed|unaffected) — .+' backlog/ch-mwr94v1l9gk4.md &&
        grep -Eq '^No-change proof: .+' backlog/ch-mwr94v1l9gk4.md)
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: Record the final PR head, ci-ok run ID and passing result in the PR body under the repository’s suite-green rules.
    check: { command: npm test, expected_exit: 0 }
---

## Review note (2026-11-27, checked at the head after #1582)

Still wanted, not done. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. Its spec block was complete except that the tier
hint said standard beside a high consequence; it now says frontier, by the review's rule.

Today: Brotli 1.2.0 is installed and 1.2.1 is the candidate; Node reports Brotli 1.2.0. Two things have moved
since this was written. The Node candidate is now a later build than the one named below. And that candidate
depends on a newer ICU major version, so upgrading Brotli now also moves Node across an ICU major, which overlaps
the ICU item in RS-MWR94VEEHS5L: the two quiet windows should be planned together. An ICU line and an `Intl` probe
in the smoke record (AC3) would cover it.

**The operator's step:** hold a quiet window (Morse and drains paused) and approve or run the upgrade. An agent can
do AC1 now, since it is read-only, check for running workloads, and run the smoke tests afterwards. All three
checks fail today.

Determine whether the workstation’s copy of Brotli needs the decoder fix. If it does, complete the targeted Homebrew upgrade in an observed quiet window. The repository deliverable is the dated maintenance result appended to this record. Host changes and probes belong on the affected Mac. CI checks the record.

## Investigate before designing the change

On 2026-11-22 Homebrew reported Brotli 1.2.0 with 1.2.1 available. The installed Node 26.10.0_1 receipt listed Brotli 1.2.0 and `node -p 'process.versions.brotli'` returned 1.2.0. Upstream identifies 1.2.1 as the security release for CVE-2026-111497. The OSV finding for the Perl XS distribution describes a bundled copy with its own remediation. Match the upstream advisory to the actual library used by each affected process. [Brotli release](https://github.com/google/brotli/releases/tag/v1.2.1) · [Perl distribution advisory](https://osv.dev/vulnerability/CVE-2026-115946)

Repeat `brew list --versions brotli node`, the runtime probe, `brew list --pinned` and `brew upgrade --dry-run brotli`. Check package receipts, linkage and any local version constraint. The targeted preview on that date also selected Node 26.13.1_2, Playwright CLI, Poppler, fontconfig, FreeType and HarfBuzz. Package selection can change. If already fixed or demonstrably unaffected, record the versions and evidence and close without touching the installation. If evidence is incomplete, record what would resolve it and keep the task open. [Homebrew upgrade semantics](https://docs.brew.sh/Manpage#upgrade-options-installed_formulainstalled_cask-)

## Choose the window, then apply and verify

- Identify running Node consumers of the affected installation from executable paths, parent processes and Orbit run status. Include active jobs, watchers and tools that can launch new children with the old runtime. `orbit status --json` and `ps -axo pid,ppid,comm` together are starting points. An empty Homebrew service list or low CPU is insufficient. Record workload categories and timestamps, omitting private arguments and identifiers.
- Agree on a quiet boundary using the existing job owners and schedules. Let active work finish naturally. Identify long-lived helpers and how they can be restarted normally if affected. Keep new relevant jobs out during the change and immediately repeat the workload check and package preview. When jobs return, ownership is unknown or the package set changes materially, defer to the next observable boundary. A waiting task records the trigger and next check. Never terminate someone’s work to manufacture an idle window.
- Before changing packages, test the current workflow and identify a usable restoration source for the affected runtime and its libraries. Account for Homebrew’s automatic cleanup. If the update is necessary and the boundary still holds, run `brew upgrade brotli`. Check the installed version and runtime provenance, `brew linkage --test brotli node`, and compress/decompress a fixed string with `node:zlib` in a fresh Node process. Repeat the same real consumer smoke test. On failure stop, use the verified recovery path and record what remains open.
- Append the dated verdict, relevant command results, and any retry or rollback here. The criterion checks recognize outcome/evidence lines. PR review verifies their substance. The related [remaining upgrades](rs-mwr94veehs5l.md) can be investigated in parallel. Keep Git, fzf, OpenSSL and other independently requested package updates in that schedule.

Design Map `SEAG-25A-GRACEFUL_DRAIN_ON_RESCHEDULE` supplies the ordering for a planned interruption. Adapt it to local job admission, completion and an immediate recheck. `SEAG-21A-TEST_EVIDENCE_OVER_VERSION_ESTIMATES` motivates repeating an actual consumer workflow after the runtime changes.

Agent decision (2026-11-22, yolo): Limit the requested live command to Brotli and its Homebrew-selected dependencies and dependents. Why: the request names Brotli and its Node window. Alternatives: combine it with Git, fzf and OpenSSL (rejected: widens the change); stop after writing a recommendation (rejected: misses the conditional upgrade).

Sweep (2026-11-27, DO-MWXJLF7QVFTQ): operator, routed ops so an unattended grant does not launch it. Evidence: the upgrade runs only in an observed quiet window with new Node jobs kept out, and an unattended Morse grant keeps launching them; only the operator can hold the window.

Operator decision (2026-12-04): close WONTFIX; superseded by orbit tools upgrade. vercel 68.0.0 and node 26.14.0 already upgraded via orbit update; the operator runs --all-brew in quiet windows.
