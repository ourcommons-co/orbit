---
id: DO-MV3IAGAMDF5C
title: Index the docs by audience in docs/README.md and pin every guide to it
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/README.md is the documentation index, with four sections: \"## Try Orbit\" (a tester's first hour: what Orbit is in three sentences, the one-line install from README once NF-MV3IAFT1A2SV lands or the clone-and-install.sh path until then, the manual steps, then open the deck, open BACKLOG on Orbit's own backlog, dispatch one task, read the result), \"## Run it\" (operator: OPS-MENU.md by section, MEMORY.md, BATCH.md, PROGRAM.md, STYLE.md when it exists), \"## Adopt it\" (adopter: CONFIG.md, ADAPTER.md, TEMPLATES.md, the project setup-script convention), \"## Change it\" (contributor and agent: AGENTS.md, chain/briefs/, plugin/commands/, REVIEW.md, research/ and voyager/ as appendices, superpowers/ as the yolo design record). Every docs/*.md and every docs/*/ directory is linked from it with one line saying what the reader gets there, and every path it names exists."
    check:
      command: "for s in 'Try Orbit' 'Run it' 'Adopt it' 'Change it'; do grep -q \"^## $s\" docs/README.md || exit 1; done && for f in docs/*.md; do n=$(basename $f); [ $n = README.md ] || grep -q \"$n\" docs/README.md || { echo missing $n; exit 1; }; done && for d in docs/*/; do grep -q \"$(basename $d)/\" docs/README.md || { echo missing $d; exit 1; }; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "README.md at the root stays the short front page: what Orbit is, set up a machine, adopt a project, update, and one line per plugin command, each pointing into docs/README.md's section rather than repeating it; it links docs/README.md in its first screen. tests/operator-docs.test.mjs gains a test that every top-level docs/*.md and docs/*/ is linked from docs/README.md and that README.md links docs/README.md, so a new guide cannot land unindexed."
    check:
      command: "grep -q 'docs/README.md' README.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: the \"Try Orbit\" walk-through was followed on a machine or fixture by the agent, and each step names the command or key it uses, so a tester never has to guess; the pull request says which steps were run. The check proves only that the section lists the five steps."
    check:
      command: "grep -c '^[0-9]\\. ' docs/README.md | awk '{exit ($1 >= 5) ? 0 : 1}'"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-ops-surfaces-0-5, unit: 10, model: gpt-6.1-sol, pr: 226, cycle_minutes: 47, ci_attempts: 1, first_pass: true }
---

Orbit already has the volume of a documentation set: eight guides under docs/ and about twenty research notes, with
T-MUV6RM3U8A0T's daily-work and recovery paths at the front of docs/OPS-MENU.md. What it lacks is an entry point
other than README.md, which links six of the guides and none of REVIEW.md, TEMPLATES.md, research/, superpowers/ or
voyager/, and no page tells a reader which guides are theirs: operator, adopter, or contributor and agent are
separated by convention only. The brainstorm's "comprehensive set of documentation, as opposed to single readme" is
therefore an index and an audience split, plus a first-hour page for the testers the operator wants to share Orbit
with, not more guides.

Surfaces: docs/README.md (new), README.md, tests/operator-docs.test.mjs. The guides themselves are not rewritten.

Related, not depended on: DO-MV3FHHSSV6TF (drop a stale reference in OPS-MENU.md), CH-MV3FHH7CKFAA and
DO-MV3FHHOIOJHG (docs/voyager and program docs accuracy) change guide contents; this task links the files and
touches none of those passages, so the four can land in any order.

Agent decision (2026-10-11, yolo): an in-repo index, not a docs site. Why: the guides are read from the checkout
and the Ops menu links into them by path; a site is a second copy to keep current, and the repository's visibility
is still the operator's decision. Alternatives: GitHub Pages (parked until the repository is public), a docs/ reorder
into audience folders (rejected: every doc path is cited by tasks, tests and hooks; moving them is churn without a
reader gain).

Source: the 2026-10-11 brainstorm "Explore how to make orbit redeployable and productised", thread 4.

Agent decision (2026-10-12, yolo): keep the clone-and-install path while the bootstrap task remains routed,
keep all guide paths, and add only index backlinks to existing guides. Why: AC1 explicitly allows this
installation fallback and the index needs reliable navigation without rewriting guide contents.
Alternatives: promise the unfinished bootstrap, move the guides, or expand into their content fixes (rejected).

Verification: the first-hour walkthrough was followed through fixture tests for bare-machine --check,
idempotent installation and pending logins, adoption/default registration with a stub deck compiler,
AppleScript deck selection/compilation without launch, BACKLOG Ready/tab/full-view/d dispatch through fake fzf,
and the activity viewer. The 11 selected cases passed. Actual installation, logins, permissions, GUI launch
and real task dispatch were not performed. Result-reading instructions were independently reviewed and
corrected to distinguish activity previews, background Claude Agent View, and live recorded Codex tabs.
The source-pair test pins those claims; the index coverage and local link/anchor checks pass.

Initial full-suite verification inherited the launcher's NO_COLOR=1 and CHAIN_PROVIDER=codex, exposing the
existing environment fixtures and known TOKENS watcher failure. Reproduced context/color cases pass with
those settings removed in the test child only. Existing follow-ups: BF-MV3UXFSPDEY4, BF-MV4W0O4DCB86,
and BF-MV4Z6C15JNX9; no duplicates minted and no existing assertion weakened.

AC4 proof: the complete package test script (node --test tests/*.test.mjs, also invoked by npm test),
scanner, adoption/propagation fixtures and isolated performance checks passed in the macOS job of CI
run 38249359617 on docs commit 7f6d2f7. Both platform jobs must pass on the closing commit before merge.
The isolated local full run finished 1582/1583 with only BF-MV4Z6C15JNX9's MERGE QUEUE watcher failure.
