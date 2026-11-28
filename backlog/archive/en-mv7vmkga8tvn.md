---
id: EN-MV7VMKGA8TVN
title: "Socrates profile rendered from the design map: render profile writes a profile whose corpus is the map folder, docs show the recipe, and a rendered profile passes the profile checks"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs render profile --out <dir> [--domain <d>] [--max <n>]` writes `profile.json` with `corpusDir` set to the map folder (absolute, or `~/`-relative when the map is configured so), `maxExampleChars`, and no provider or model; ops/socrates.mjs accepts `corpusDir` in profile.json (an existing directory outside the profile, validated like `socrates.profilesDir`), names it in the prompt and passes it as `--add-dir`, and a profile with `corpusDir` lists and hashes as before (the corpus is referenced, not hashed); `--max` bounds the questions in practices.md (default 40, ranked as `render directives` ranks). tests/design-map.test.mjs renders a profile from the fixture map and tests/socrates.test.mjs runs `socrates profiles` and a stub critique over it, asserting the corpus line and the `--add-dir` argument."
    check:
      command: node --test tests/design-map.test.mjs tests/socrates.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md shows the two-command recipe (render the profile into `socrates.profilesDir`, then critique by name) and documents `corpusDir`; docs/DESIGN-MAP.md's deployment layer 2 links it."
    check:
      command: grep -q 'corpusDir' docs/SOCRATES.md && grep -q 'corpusDir' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Deployment layer 2 of the design knowledge base (docs/DESIGN-MAP.md). The pilot's architect profile was twelve
hand-written entries; the map now holds 10,991. `render profile` (NF-MV7HZXB5PHQ2) already writes practices.md and
examples from the map, but a Socrates profile can only reach a corpus through a `corpus/` folder inside itself, and
symlinks inside a profile are refused, so a rendered profile cannot point at the map without copying 43 MB into every
profile. A `corpusDir` setting in profile.json, validated the way `socrates.profilesDir` is, lets the reviewer read
the map on demand (`--add-dir`), which is what the brief pointer in the pilot showed shifts a first round's emphasis.

Agent decision (2026-10-14, yolo): the corpus is referenced by path in profile.json, not copied into the profile. Why: the map is 43 MB and changes with every intake; a reference keeps one copy and the profile hash stable. Alternatives: copy the entries into `corpus/` (rejected: size and drift); allow a symlink (rejected: the profile loader refuses symlinks for a reason, confidential material).
