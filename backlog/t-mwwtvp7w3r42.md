---
id: T-MWWTVP7W3R42
title: Keep a routed launch's skills to the files it started with, and load legacy commands
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: [T-MWUMTJY8F9ZV]
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A strict routed launch whose session started with an operator skill that forks, beside a clean project skill of the same name, refuses that Skill call with skill-changed after the operator's whole skills folder is removed or swapped mid-run, as it does after a project's .claude folder, a linked skill's parent or the operator's commands folder is swapped or removed, or a new .git below the git root or a linked worktree's new skills folder changes which folders count; each file left would pass on its own."
    check: { command: "node --test tests/router-skill-guard.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    text: "The launch's SessionStart hook (startup and resume) records what answers each skill and command name beside the assignment, writing nothing to the session, and nothing for a compacted or cleared session, a revoked assignment or a passthrough parent; a folder it cannot read leaves no record and fails the hook. A launch with the hook and no record loads no skill; one launched before the hook existed is judged as before."
    check: { command: "node --test tests/router-skill-guard.test.mjs tests/router-launch-claude.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    text: "A project or user legacy command (.claude/commands/<name>.md or <name>/SKILL.md) is let through like a skill file, and denied for the same reasons: it forks, sets the model, runs a command on load, shares its file with another name, or shares its name with a file that fails."
    check: { command: "node --test tests/router-skill-guard.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    text: "On the installed Claude build a routed launch loads a legacy project command and records the snapshot; a forking command is refused with no child request, where an unguarded launch starts its agent; and an operator's forking skill stays refused after its skills folder is removed or swapped mid-run, where an unguarded launch still forks it."
    check: { command: "node --test tests/router-skill-native.test.mjs", expected_exit: 0 }
  - id: AC5
    done: true
    text: "docs/ROUTER.md, \"Skills in a routed launch\", describes the snapshot and that legacy commands load, and no longer lists the removed or swapped folder as unseen."
    check: { command: "grep -q 'skill-snapshot' docs/ROUTER.md && ! grep -q 'Not seen: the operator' docs/ROUTER.md", expected_exit: 0 }
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/skill-resolution.mjs, from: T-MWUMTJY8F9ZV }
    - { kind: path, ref: lib/router/delegation-guard.mjs }
  outputs:
    - { kind: path, ref: lib/router/skill-resolution.mjs, ac: [AC1, AC3, AC4] }
    - { kind: path, ref: lib/router/launch.mjs, ac: [AC2] }
    - { kind: path, ref: docs/ROUTER.md, ac: [AC5] }
  effects:
    writes: [lib/router/skill-resolution.mjs, lib/router/delegation-guard.mjs, lib/router/launch.mjs, docs/ROUTER.md, changelog.d/t-mwumtjy8f9zv.md, changelog.d/t-mwwtvp7w3r42.md, tests/router-skill-guard.test.mjs, tests/router-skill-native.test.mjs, tests/router-launch-claude.test.mjs]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 9.236265999999999, session: 4f528a53-0351-4a8a-9611-bbf6abbc07f7, usage: { input: 238, cache_creation: 315804, cache_read: 21780512, output: 117639 }, context_pct: 28.8 }
---

Two limits T-MWUMTJY8F9ZV (PR #1517, version 2026.11.25-1) left in the strict delegation guard, which the operator
asked to fix on 2026-11-26.

**A held skill could get through after its folder was removed or swapped mid-run.** Claude Code 2.1.311 keeps the
skills it loaded at the start. The guard checked each file and folder against the launch time, but a path that is gone
passes that check, and a swapped parent keeps its children's change times. So with an operator skill that forks and a
clean project skill of the same name, removing `~/.claude/skills` (or swapping it, a project's `.claude`, or a linked
skill's target parent) left only clean files to inspect, while Claude still forked the one it held. The cheap fix,
checking the parent folder's change time, does not work for the operator's side: `~/.claude` changes every minute or
so (Claude rewrites its history file there), so it would deny every skill on a machine without a user skills folder.

Root cause: the guard had no record of what it was comparing against, only a time. Confirmed by the native probe
before the fix (the unguarded launch forks; the guarded one let the call through) and by the new unit and native tests
failing with the comparison switched off.

Fix: the launch adds a `SessionStart` hook (startup and resume) that runs the guard with `--skill-snapshot`. It writes
`<assignment>.skills.json`: for each folder the session reads skills and commands from, the file identity
(device and inode) of each file answering each name, and which folders each starting folder reads. A Skill call is
refused `skill-changed` when what answers its name in a recorded folder differs, or when the folders a starting folder
reads have changed (an independent review found that a new `.git` below the git root, or a linked worktree gaining its
own `skills` folder, otherwise dropped the folder holding the forking skill from the check). The record is bound to
the client's pid and taken by the guard, not the launch writers, so none of them changes.

**Legacy commands were refused.** `.claude/commands/<name>.md` was inspected only beside a skill of the same name;
alone it was `skill-unresolved`. An adopter's `wrap-up`, `mint-task` and `batch-plan` are such commands. They now count
as files that answer their name, project and user, with the same checks as a skill file. A command in a subfolder
(`<folder>:<name>`) stays refused, as before.

## Agent decisions

Agent decision (2026-11-26, yolo): take the snapshot in a SessionStart hook the guard runs, not in the launch writers. Why: one place, the same code that reads it, and it covers every routed Claude launch. Alternatives: write it where each launch writes the assignment (rejected: several writers, and each must know the client's folder and environment); compare the parent folder's change time (rejected: `~/.claude` changes every minute, so it denies every skill where the operator has no skills folder).
Agent decision (2026-11-26, yolo): judge a launch started before the hook existed as before, and deny every skill where the hook ran but left no record. Why: running lanes run the new guard as soon as a machine updates, and denying them all would undo #1517 until they relaunch. Alternatives: require the record everywhere (rejected: denies every skill in running lanes after `orbit update`); never require it (rejected: deleting the record would switch the check off).
Agent decision (2026-11-26, yolo): let legacy commands load in the guard rather than move an adopter's commands to skill folders. Why: it fixes every adopter, and that adopter pins those paths in its own tests and hooks. Alternatives: move the adopter's files (rejected: a change in another repository while its drains run, and the pinned paths); keep them refused (rejected: the operator asked for both to be fixed).

## Limits

- Plugin skills are not in the snapshot; their folders and install record are still checked against the launch time.
- The record sits beside the assignment, so it is exactly as trustworthy as the assignment.
- A change in the moment between Claude reading its skills and the hook recording them is not seen.
