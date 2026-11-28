---
id: NF-MV3HDH37V1T5
title: "Socrates: profiles the operator shapes, with practices, worked examples, skills, corpus and model"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - EN-MV3GIZSVRK3O
  - RS-MV3HHV8ZFTH5
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A Socrates profile is a folder <profilesDir>/<name>/ holding: practices.md (how Socrates critiques: its method, questions and tone), examples/*.md (worked examples, each a source excerpt with the critique the operator wants for it), corpus/ (reference documents Socrates may read), skills/ (a plugin folder of skills), and profile.json ({provider, model, mcpServers, maxExampleChars}). profilesDir is `socrates.profilesDir`, default <repo>/.orbit/socrates. Orbit ships a default profile in templates/socrates/default/ holding today's review-once prompt as practices.md. `ops/socrates.mjs --profile <name>` (default `socrates.defaultProfile`, else Orbit's default) loads it, and a missing file means that part is empty. ops/socrates_profile.mjs loadProfile is tested over fixture profiles, including a partial one and an invalid profile.json."
    check:
      command: "node --test tests/socrates-profile.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The launch carries the profile to each provider. Claude: practices through --append-system-prompt-file; examples, up to maxExampleChars, in the prompt as worked examples; corpus/ through --add-dir; skills/ through --plugin-dir; mcpServers (names from the project's config) through --mcp-config with --strict-mcp-config and their write tools denied; the model through --model. Codex: the same through its equivalents (prompt text, --add-dir, -m, -c overrides). Where Codex has no equivalent for a part, the run says which part was skipped in the output header and does not fail. Read-only stays as review_once.mjs has it. A test pins argv for both providers over a fixture profile with every part present."
    check:
      command: "node --test tests/socrates-profile.test.mjs tests/socrates.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Every Socrates output's header names the profile and a SHA-256 over the profile's files (paths and contents, sorted), so each critique traces to the exact profile that produced it. `ops/socrates.mjs profiles` lists the profiles with their hashes and parts, and `--json` gives the same as data."
    check:
      command: "node --test tests/socrates-profile.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/SOCRATES.md (new) explains how to shape Socrates: what each part of a profile does, how each provider receives it, what a provider cannot take, and that this shapes Socrates' context on every run rather than retraining the model. It explains how to keep confidential material out of the repository with socrates.profilesDir. docs/CONFIG.md lists socrates.profilesDir and socrates.defaultProfile."
    check:
      command: "test -f docs/SOCRATES.md && grep -q 'socrates.profilesDir' docs/CONFIG.md && grep -q 'examples/' docs/SOCRATES.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included: Orbit's default profile names no project."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-socrates-einstein-2-0-4, unit: 4, model: gpt-6.1-sol, pr: 254, cycle_minutes: 57, ci_attempts: 1, first_pass: true }
---

The operator wants room to experiment with how Socrates is trained: to give it specific training data, choose its
skills, and shape its knowledge corpus and practices (2026-10-11 Einstein brainstorm, idea note
`2026-10-11-assess-feasibility-and-explore-designs-for-an-on.md` in the ideas folder). Neither the Claude nor the
Codex CLI retrains model weights. What they do take on every run is context, and each part of that context has a
launch flag:
- `command claude --help` (verified 2026-10-11): --append-system-prompt-file, --plugin-dir, --mcp-config, --add-dir,
  --model, --agents.
- `command codex exec --help` (verified 2026-10-11): -c overrides, --profile (a layered config), --add-dir, -m.

So a profile is the operator's training material, kept as files they edit:
- practices (the method);
- worked examples (the closest thing to training data a CLI run takes);
- skills;
- a corpus of reference documents and read-only MCP servers;
- the model.

Several named profiles let the operator try variants side by side, and NF-MV3HDH7EKTWV measures them. Einstein runs
Socrates with a profile it names (`einstein.socratesProfile`, NF-MV3GIZXE2PNQ), so the operator's experiments shape
Einstein's critique step without touching Einstein's code.

Flag (confidentiality): examples and corpus may hold confidential or client material. Profiles live in the project
by default (reviewable, versioned). `socrates.profilesDir` points elsewhere, for example a private folder, when they
should not be committed. A profile's MCP servers are read-only, with write tools denied, as in a brainstorm.

Operator decision (2026-10-11): give the operator room to shape Socrates: training data, skills, knowledge corpus and
practices.
Agent decision (2026-10-11, yolo): profiles as folders of plain files, carried by the CLIs' context flags, with a
hash on every output. Why: the operator edits files, not code. Every part maps to a verified flag, and the hash makes
each experiment traceable. Alternatives: fine-tuning (rejected: not offered through these CLIs); a single config
key per part (rejected: no named variants to compare); Orbit-hosted training data (rejected: Orbit names no project
and holds no project data).
Agent decision (2026-10-11, yolo): a part a provider cannot take is skipped and named in the output, not an error.
Why: a profile stays usable with either provider. Alternatives: refuse the run (rejected: blocks experiments on the
other parts).
Agent decision (2026-10-11, yolo): wait on RS-MV3HHV8ZFTH5 (an open-weight Socrates). If it recommends adoption, this
task's profile format includes what that report's Integration section names (a `local` provider and a `training/`
part, versioned and hashed with the profile), so profiles are not reworked after. Why: the operator asked to consider
an open-weight model instead. Alternatives: build Claude and Codex profiles now and retrofit (rejected: rework).

Agent decision (2026-10-11, yolo, at the operator's /unblock: "just handle it"): approved as is, ahead of NF-MV3GIZXE2PNQ. Why: nothing in it needs to change for the rows waiting on it.

Agent decision (2026-10-13, yolo): preserve legacy reviewer/model/server defaults when profile keys are absent, allow --reviewer to override a profile provider, and skip Claude plugin skills on Codex with a trace-header explanation. Why: the existing callers remain compatible and each explicit profile controls its own context. Alternatives: force a provider in every profile (rejected: breaks current reviewer-selecting callers); translate Claude plugins into persistent Codex installation (rejected: modifies operator tooling outside a one-turn review).
Agent decision (2026-10-13, yolo): reject malformed metadata, symlinks and special files; hash all sorted relative file paths and bytes using length framing. Why: profile identity is deterministic and cannot silently include material outside its folder. Alternatives: follow linked files (rejected: leaks unreviewed external material); hash only attached prompt text (rejected: loses corpus and skills identity).
