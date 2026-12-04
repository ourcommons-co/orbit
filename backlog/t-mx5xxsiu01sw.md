---
id: T-MX5XXSIU01SW
title: Name orbit-pm where the docs and install.sh's report name only orbit-mint, and hold its frontmatter to the portable fields
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/PROVIDERS.md's Skills row says `install.sh` links both `~/.agents/skills/orbit-mint` and `~/.agents/skills/orbit-pm` for Codex, as install.sh's `codex-skills` step does (`names=(orbit-mint orbit-pm)`)."
    check:
      command: "grep '^| Skills |' docs/PROVIDERS.md | grep -q 'orbit-pm' && grep -q 'names=(orbit-mint orbit-pm)' install.sh"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "install.sh's `codex-skills` report lines no longer say orbit-pm links to `plugin/skills/orbit-mint`: each names the plugin's skills folder, or each skill's own target."
    check:
      command: "! grep -q 'orbit-pm) link to \\$ORBIT/plugin/skills/orbit-mint\"' install.sh && ! grep -q 'orbit-pm) to \\$ORBIT/plugin/skills/orbit-mint\"' install.sh && bash -n install.sh && node --test tests/install.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "tests/orbit-skills.test.mjs holds `plugin/skills/orbit-pm/SKILL.md` to the portable frontmatter it holds orbit-mint to: exactly `name` and `description`, the name equal to its folder, the description at most 1,024 characters."
    check:
      command: "grep -q 'orbit-pm' tests/orbit-skills.test.mjs && node --test tests/orbit-skills.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23788-23d7-7bf1-bbe4-827a3aad2ae0, usage: { input: 43185, cache_read: 755200, output: 3815 }, context_pct: 22.6 }
---

Found by RS-MX5W0IM196U1 (docs/research/skills-and-roles.md, "What a skill cannot carry in Orbit today"). Orbit
ships two skills, and three places still speak as if it shipped one:

- docs/PROVIDERS.md, "Side by side", row Skills, says `install.sh` links `~/.agents/skills/orbit-mint`. The
  `codex-skills` step links two names (`local -a names=(orbit-mint orbit-pm)`, install.sh). The row does not name
  `orbit-pm`.
- The same step's report lines read "`~/.agents/skills/orbit-mint (and orbit-pm) link to
  $ORBIT/plugin/skills/orbit-mint`" (the `ok`, `would` and `set` reports). `orbit-pm` links to
  `plugin/skills/orbit-pm`, so the line states a wrong target.
- tests/orbit-skills.test.mjs holds only `orbit-mint` to the portable frontmatter (keys exactly `name` and
  `description`, the name equal to the folder, the description within 1,024 characters). `orbit-pm` is checked only
  for its first line (tests/pm-launch.test.mjs). A key added to `orbit-pm` that the Router's guard refuses
  (lib/router/skill-resolution.mjs) or that another harness rejects would pass the suite today.

The change is to the docs row, the three report strings and one test. It changes no behaviour: `orbit-pm`'s
frontmatter already holds only the two keys, so AC3's check already passes on the test's second half and is held by
its first (the test file does not yet name `orbit-pm`).

## Tests that prove it

- A grep for each claim, paired with a grep of the code it describes (AC1 pairs the docs row with install.sh's list).
- tests/orbit-skills.test.mjs gains the `orbit-pm` frontmatter assertions; tests/install.test.mjs keeps passing
  with the corrected report strings (it matches `~/.agents/skills/orbit-mint` in the `would` and `manual` lines).

## Agent decisions

Agent decision (2026-12-03, yolo): Show each link with its full target on the existing report line. Why: Operators can verify both mappings and the install test can still match the full mint target. Alternatives: name only the parent folder (rejected: the preview test checks the full mint target); emit a separate report per skill (rejected: that changes the one-line step report).
