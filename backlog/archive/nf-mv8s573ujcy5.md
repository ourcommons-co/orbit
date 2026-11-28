---
id: NF-MV8S573UJCY5
title: Port the faithfulness repair pass into Orbit's design-map tooling and finish repairing the book entries
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [NF-MVJE171USKR6]
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map repair --dir <map> --sources <books> --out <copy> [--provider codex|claude] [--batch N] [--parallel N] [--usage-stop P]` checks each entry's title, directive and rationale against its cited source windows and makes the smallest edit that restores the source's strength, conditions and exceptions or removes an unsupported justification; editorial fields change only when the source contradicts them; no field is ever emptied; a drop needs an unsupported or contradicted central claim with no narrower rule. It edits field by field in a copy, never the source map, logs every grade, mode and before-and-after, resumes from its batch records, backs off on rate limits and stops starting batches at the usage gate. Tests cover the rubric's refusals (emptied field, added claim), resume, the gate and a stub provider."
    check:
      command: node --test tests/design-map-repair.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Entries whose citation names a file that does not resolve under the sources folder (including `<sources>/<stem>/<file>` layouts and non-.md files) are skipped and listed, never sent for grading; a test proves an entry with missing sources is neither revised nor dropped."
    check:
      command: node --test tests/design-map-repair.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the repair pass, its rubric and the re-audit that measures it (RS-MV82K9IPPN2P, RS-MV85NF5KKJWY: faithful 39.3 to 58.0 percent on identical entries). The record of the completed run over the remaining book entries (entries processed, revised, kept and dropped, and the usage it took) moved to CH-MVJFPQVA3UA7, the operator-side run the dispatch note names."
    check:
      command: "grep -q 'design-map repair' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

The faithfulness repair that lifted fully faithful entries from 39.3 to 58.0 percent on identical entries (RS-MV85NF5KKJWY) ran overnight on 2026-10-15 as a Python script outside the repository (headless Codex batches of thirty, read-only, a JSON schema, merged entries first, then a seeded random order). It processed 5,430 of the 10,991 book entries before the Codex usage gate stopped it. The rubric that worked took three pilots: the first dropped everything because a source path did not resolve, the second deleted useful trade-offs and checks, the third checks only the claim (title, directive, rationale) and never empties a field. That knowledge lives in a script on one machine.

Port it into Orbit as a design-map command, reusing the distill pipeline's provider isolation, usage gate and records, then finish the remaining entries once the provider window allows. This supersedes BF-MV83LRVTYSFQ (the first audit's severe entries, which the repair addresses) and T-MV8A7KLIXIKK (adjudicating the re-audit's residual findings, which a finished repair and a later audit supersede).

Agent decision (2026-10-15, yolo): port the pass rather than rerun the script. Why: the rubric and the safeguards are what made it work, and they belong with the map's other tooling and tests. Alternatives: keep the script beside the map (rejected: untested, one machine); repair entries by hand from the audit list (rejected: the audit sampled 200 of 10,991).

Note (2026-10-22, from the batch-4 run of the script, docs/research/design-map-build-batch4.md): two defects to
avoid in the port. The script substitutes a revised field's first front-matter line, but the map writer folds long
scalars over indented continuation lines, so 2,545 revised entries were left unparseable and had to be rebuilt
from the batch records with the Node serializer: the port writes entries with the map's own serializer. And six
revisions reproduced a run of twelve source words, which the quotation gate refuses: the rubric tells the grader a
revision may not copy twelve consecutive source words, and the port runs the source lint on its output.

Dispatch note (2026-10-22): depends on NF-MVJE171USKR6 so the port appends a `verified: {by: process:design-map-repair/<version>, at}` event to each entry it grades. The unit delivers the command and its tests only; the run over the remaining original entries is an operator-side job (it takes about 38 points of Codex's weekly window and five hours), followed by `orbit design-map assemble` and `swap`. The port must read the existing batch records under the v2 map's `repair/` folder, or convert them, so that run skips the 5,430 entries already processed; it writes entries with the map's own serializer and runs `lint --sources` on its output.

Agent decision (2026-10-22, yolo): move AC3's run record to a found-work task, CH-MVJFPQVA3UA7, and keep AC3 to the docs. Why: the dispatch note makes the run over the remaining entries an operator-side job (about 38 points of Codex's weekly window and five hours), while AC3 asked this task's body to record it; the operator task carries that record with its own checks. Alternatives: run the 5,561 entries from this session (rejected: the dispatch note reserves it for the operator, and it outlasts a unit); leave AC3 unmet and the task open (rejected: it would block the command's landing on a job outside the unit).

Agent decision (2026-10-22, yolo): resume by entry code from the script's own batch records, read in place, rather than converting them. Why: the records already name every graded code, so the operator's run uses the same copy and folder the first run left, and `--records` reads any other folder without writing there. Alternatives: convert the records into a new format (rejected: a second copy of 5,430 results to keep in step); resume by batch number as the script did (rejected: a changed entry list would shift every batch).

Agent decision (2026-10-22, yolo): enforce the rubric's mechanical rules on each reply (an emptied field, a field grown by more than a fifth plus two words, a number in neither the entry nor its windows, a twelve-word copy of the windows, a new field outside applies when / does not apply when, a drop or revision the grade does not allow), refusing that field alone and recording why. Why: the second pilot showed the grader will delete useful fields when the prompt alone asks it not to; checked against the first run's 6,443 field changes, the growth limit refuses 47. Alternatives: trust the prompt (rejected: the pilots); refuse a whole entry on any fault (rejected: discards the faithful part of a revision).

Agent decision (2026-10-22, yolo): show up to 400 cited lines per window (the script showed 160 lines in all), mark a window still cut short, and refuse a drop against it. Why: 250 of the 5,561 remaining entries cite more than 120 lines, and a cut window let the grader call a claim unsupported on text it never saw. Alternatives: keep 160 lines (rejected: the drop-without-source failure the first pilot showed); skip long citations as missing sources (rejected: 250 entries left unrepaired).

Agent decision (2026-10-22, yolo): a provider "usage limit" error stops the run rather than backing off, and Codex turns are not `--ephemeral`. Why: the gate reads Codex's weekly window from the session files turns leave (an ephemeral run would read a frozen percentage and run on to the limit), and an exhausted window does not return within the back-off; resuming is the same command. Alternatives: keep backing off (rejected: up to 31 minutes per batch against a closed window); refresh the account reading from the run (rejected: network and credentials inside a batch tool, where the session files already serve).

Run-readiness, checked read-only on 2026-10-22: the copy's `repair/` records hold 5,430 graded codes (next batch 181), `repair --stats` reproduces the first run's revise 3,699, keep 1,722, drop 9, and all 5,561 remaining entries resolve their citations under the converted books' `<stem>/<file>` layout.
