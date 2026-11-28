---
id: BF-MW3DJI45M3EV
title: "Prove and close a seedling shell's route to the gh token: the macOS keychain, GH_TOKEN under Codex and a relocated gh config"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A sandboxed Claude and Codex seedling shell cannot read a secret from the keychain: a test on macOS creates a throwaway keychain item under a test-only service name, confirms the host can read it, and asserts `security find-generic-password -w` for that item fails inside both profiles. It never reads the real gh item. If the sandbox cannot block the read, the task records that and the launch refuses or the operator's option is named instead."
    check:
      command: "grep -q 'seedling shell cannot read a keychain secret' tests/brainstorm-codex-walls.test.mjs && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "With GH_TOKEN, GITHUB_TOKEN, GH_ENTERPRISE_TOKEN and GITHUB_ENTERPRISE_TOKEN exported, a Codex seedling's shell sees none of them: codexArgs excludes them through shell_environment_policy, and a test pins it, with a fake value, against the real CLI where it is installed and against the argv everywhere."
    check:
      command: "grep -q 'codex seedling shell sees no gh token variable' tests/brainstorm-codex-walls.test.mjs && node --test tests/brainstorm-codex-walls.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "With GH_CONFIG_DIR or XDG_CONFIG_HOME pointing elsewhere, gh's real config folder is denied to the shell and the Read tool, or the launch refuses because it cannot be covered."
    check:
      command: "grep -q 'relocated gh config is denied to a seedling' tests/ops-brainstorm.test.mjs && node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.566908, session: e15da872-0464-447a-8786-5016aa4112a2, usage: { input: 94, cache_creation: 252453, cache_read: 7923240, output: 98113 }, context_pct: 26.5 }
---

A seedling has open web access, so a shell that can read a write-scoped GitHub token could send it anywhere. Three routes remain, and none needs #1129 to exist.

- **Keychain.** On a machine whose gh login is in the macOS keychain, the token is not in the denied config folder. EN-MW2WV8AY6IYA's agent saw a metadata-only keychain lookup succeed from both the Claude and Codex sandboxes. Nobody has tried the secret itself, on purpose: never read the live token through an agent's shell. Use a throwaway item. The review notes that gh's keyring library reads through the same binary without a prompt, so a read is likely to work; that is reasoning, not a test. One option the agent named: `gh auth login --insecure-storage`, at the cost of a plaintext file outside the sandbox.
- **GH_TOKEN under Codex.** Probed on codex-cli 0.166.0 with fake values: `GH_TOKEN=fake codex sandbox -- /usr/bin/env` prints it, and `-c 'shell_environment_policy.exclude=["GH_TOKEN"]'` removes it.
- **Relocated config.** The wall hardcodes `~/.config/gh`, but gh honours GH_CONFIG_DIR and XDG_CONFIG_HOME. From reading the deny list, not tested.

Security change: it bears on what a seedling can read or write. The operator reviews this task's pull request personally, and it is not merged on a green check alone, under a drain's grant or otherwise (docs/research/seedling-sandbox.md).

The findings come from one review pass with no second verification. Each says how far it was tested; check a finding before fixing it, and say in the pull request if one does not hold.

Tests: tests/brainstorm-codex-walls.test.mjs and tests/ops-brainstorm.test.mjs, in a temporary HOME; only fake values and a throwaway keychain item, removed afterwards.

## Cause

Root-cause hypothesis, stated before the fix: `CREDENTIAL_FILES` and `CREDENTIAL_VARS` name gh's token by one storage place, `~/.config/gh`, while gh reads it from several: the token variables, GH_CONFIG_DIR or XDG_CONFIG_HOME/gh, and the keychain's file. It would be refuted if denying the keychain folder left the read working. Confirmed: denying it refused the lookup.

Evidence on the parent commit, by finding (codex-cli 0.166.0, Claude Code 2.1.309, gh 2.102.0):

- **Keychain: holds, on both.** A throwaway item in the login keychain, read with `security find-generic-password -w` from the real Codex sandbox and the real Claude sandbox, printed the fake value, with the same Claude sandbox refusing a `touch` in the home folder. The real gh item was never read. The item was deleted afterwards. Denying `~/Library/Keychains` refuses the lookup, the file by name, `cat`, and a symlink. So the sandbox can block the read: neither a refusal nor `gh auth login --insecure-storage` is needed.
- **GH_TOKEN under Codex: holds.** All four variables reached `codex sandbox -- /usr/bin/env`, and the exclude removes them. It also holds on Claude, which the finding did not name: GH_TOKEN and GITHUB_TOKEN reached its shell.
- **Relocated config: holds.** gh read a fake config.yml from GH_CONFIG_DIR, and from XDG_CONFIG_HOME/gh, with GH_CONFIG_DIR winning; and the shell and Read tool could read a fake hosts.yml there.
- **Does not hold: a hard link as a way round.** `ln` of a read-denied file into the ideas folder was already refused on the parent.

The fix makes `credentialFiles` the one source for all layers, adds the keychain folder, and adds the four variables. It addresses the cause because every layer now takes gh's token places from one list that follows the launch's environment.

Two things the tests turned up. A `-c shell_environment_policy.exclude` replaces the operator's own list, so a first version of this fix would have brought back what their Codex config excluded; the launch now carries that list on. And Claude's sandbox takes the `Read` deny rules too, so each layer holds alone, and its permission rules refuse a command whose text names a denied path, which is why the shell tests read from a script.

Limits: a variable set only by a shell profile the launch's process never loaded is not seen; the keychain wall is proven on macOS only; the suite's keychain item lives in a throwaway keychain in a temporary HOME, and the login keychain was probed by hand once (above).

## Agent decisions

Agent decision (2026-11-05, yolo): the suite's throwaway item lives in a throwaway keychain under a temporary HOME, on that HOME's search list. Why: `security` follows HOME, so a default lookup finds it, the wall is at the same path, and `npm test` never writes to the operator's login keychain. Alternatives: an item in the login keychain on every run (rejected: writes to the operator's real keychain on each suite run and depends on it being unlocked); only an argv assertion (rejected: proves the rule is passed, not that it holds).
Agent decision (2026-11-05, yolo): also scrub the gh variables from Claude's shell through `CREDENTIAL_VARS`. Why: the probe showed the same leak, and one list feeds both agents and Einstein. Alternatives: Codex only as the finding named (rejected: leaves a proven route open); a separate Codex list (rejected: two lists drift).
Agent decision (2026-11-05, yolo): a GH_CONFIG_DIR or XDG_CONFIG_HOME that is not absolute or holds glob characters refuses the launch. Why: the AC allows it, gh would resolve a relative value against whichever folder the shell is in, so no rule can name it. Alternatives: resolve it against the launch's folder (rejected: names a folder gh may not read, so it only looks covered); ignore it (rejected: leaves the login readable with no sign).
Agent decision (2026-11-05, yolo): merge the operator's own `shell_environment_policy.exclude` into the launch's. Why: `-c` replaces that list, tested, so not merging would weaken a wall they set. Alternatives: refuse the launch when they have one (rejected: blocks a safe setup); leave it replaced (rejected: re-exposes variables they chose to hide).
Agent decision (2026-11-05, yolo): push and open the pull request without queuing its merge. Why: this task's body says the operator reviews it personally and it is not merged on a green check alone, under a drain's grant or otherwise, which is more specific than yolo's landing rule. Alternatives: queue `gh pr merge --auto` as yolo's rule 4 says (rejected: it would land on the green check this task rules out); leave the branch unpushed (rejected: the operator would have nothing to review).
