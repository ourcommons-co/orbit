---
id: EN-MX4LOHG465OM
title: "Wave 4 compounding drain: close Waves 1-2 & EN-MWEN53FDRT8P, pm-mint fix, observer/reader perf, stray load & D5 triage"
type: EN
status: DONE
owner: agent
stream: implement
tags: [initiative-closure]
points: 2
depends_on:
  - EN-MWEN53FDRT8P
  - BF-MX3XHVVFGC02
  - BF-MX4E9H1DSRUS
  - EN-MWX9MM5R4XFD
  - EN-MWX9MMLK1GIH
  - NF-MWX9MMZDD493
  - T-MW2AL9NSKO6T
  - T-MW2B00DOWRNF
  - T-MWLJZGUDCMSB
  - CH-MX4LOH7OPZGS
blocked_reason: null
created: 2026-12-01
origin: { by: operator }
acceptance_criteria: []
---

Socrates-reviewed 10-task (27pt) consequence-low compounding drain: closes EN-MWEN53FDRT8P + Wave 1-2 umbrellas (EN-MX32L31EQGL5, EN-MX3WQCEDLU5Q), fixes single-task pm mint, eliminates the initial-fetch drain flake, cuts O(N) backlog reader/observer re-parsing, surfaces aged stray processes in orbit load, investigates macOS PTY startup timeout, triages the 12 D5 Router findings, and completes TS7 LSP research. Zero file or semantic overlap with live BF-MX4KRPE43MX2.

## Members

- [EN-MWEN53FDRT8P](en-mwen53fdrt8p.md)
- [BF-MX3XHVVFGC02](bf-mx3xhvvfgc02.md)
- [BF-MX4E9H1DSRUS](bf-mx4e9h1dsrus.md)
- [EN-MWX9MM5R4XFD](en-mwx9mm5r4xfd.md)
- [EN-MWX9MMLK1GIH](en-mwx9mmlk1gih.md)
- [NF-MWX9MMZDD493](nf-mwx9mmzdd493.md)
- [T-MW2AL9NSKO6T](t-mw2al9nsko6t.md)
- [T-MW2B00DOWRNF](t-mw2b00dowrnf.md)
- [T-MWLJZGUDCMSB](t-mwljzgudcmsb.md)
- [CH-MX4LOH7OPZGS](ch-mx4loh7opzgs.md)

Operator decision (2026-12-04): close as DONE; all 10 members are DONE or WONTFIX, with waived members retaining their reasons in their own files.
