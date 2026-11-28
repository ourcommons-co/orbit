# Cursor: p12-bf-seedling

- Run: 2026-10-23-1-bf-seedling-chain-0-1; last unit: 5 (bf-mvgk7cxmim66).
- BF-MV66MYOAB4XK landed in PR #612; named Claude seedlings retain matching topic-locked backlog trees, including idle turns. Codex topic identity remains separate found work below.
- BF-MV66QPSC224T landed in PR #613; run log and PR body carry final CI/merge evidence.
- Seedling origin.note now uses the existing homeRelative helper. Absolute source-note access stays intact; MINT receives the same rule from plugin/skills/orbit-mint/SKILL.md, its authored source since 2ce14c8. Outside-home paths stay absolute. Docs and regression/provenance checks cover both forms.
- BF-MV8RZEJAD9HU landed in PR #614 (ci-ok 39920848749, head ba43391507782c5a0a074e8a4148a37009f8460b, merge c5ba49d84f7923368b5963f000171063d984ca6b). Backlog scratch directories are orbit-write-* with .md payloads; deny rules remain unchanged.
- BF-MV8UWCMR0QBK landed in PR #615 (ci-ok 39924782689, head 68d56db1767d1a3698d07ed2188b2ed442bcb623, merge 98c8a98564eab59859dbbba6c358f5ef87c8d189). Both brief endings describe host landing after exit; the seedling session still never commits, pushes or opens a PR.
- BF-MVGK7CXMIM66: proposed closed in feat/p12-bf-seedling-unit-5, conditional on final-head ci-ok and merge; run log and PR body carry final evidence. Both CLI entries defer SIGINT/SIGTERM/SIGHUP until synchronous writes release their active locks and exit with 130/143/129; a final event-loop turn delivers queued signals before natural exit.
- Remaining: none. Dropped: none.
- Unit 4 preserves homeRelative(note, home), absolute source-note access, and unit 2's origin tests; MINT wording is authored in plugin/skills/orbit-mint/SKILL.md and embedded by backlog_mint_brief.mjs. Unit 1's shared slugOf and failed ownership-probe refusal remain intact.
- All five backlog writers use withTaskLock and orbit-status-lock. The permanent .status.lock/moved-to-orbit-status-lock reservation survives signal cleanup, including resumed seedlings. Real CLI regressions cover all three signals, completed rotation/status writes, a subsequent writer, old-CLI exclusion and refusal of another live writer's lock. Imported helpers install no listeners; load and chain/run handlers stay intact.
- Local affected tests use env -u ORBIT_MAIN for the known NOT LANDED fixture issue; no full suite was run locally. Suite-green remains unset locally and is discharged in the PR body by CI.
- Found: Codex seedling AGENT records have no topic name, so a live untouched backlog tree cannot acquire the name-based seedling cleanup hold. Minted BF-MVKLF9YBPIA4 (program slot 6); no blocking claim.
- Found: Existing BF-MVKGNJKJHR6O reproduces in the affected ops-ui fixture under inherited foreign ORBIT_MAIN; the isolated check passes with env -u ORBIT_MAIN. No duplicate minted.
- Lesson: none.
