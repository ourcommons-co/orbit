---
id: NF-MV8N8UDDCJGF
title: Sandbox shell reads of a Claude study unit so control cannot read the design map
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A Claude unit launched in a design-map study denies its shell, not only its Read, Grep and Glob tools, the arm's denied roots (source map, configured map, the study's private folder, and for control the training snapshot), while git, gh, npm and network still work; its launch record names the shell mechanism. A fixture test drives chain/launch-agent.sh with a fixture claude binary and asserts the settings words, and a recorded probe (claude -p on a cheap model, outside CI) shows a cat of a denied file refused."
    check:
      command: node --test tests/design-map-study.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's 'Design-map study' no longer says Claude's shell reads are not sandboxed, and describes the mechanism and its probe."
    check:
      command: node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 6.077481, session: adafa0c7-ce85-454e-af19-2bce026668f8, usage: { input: 962, cache_creation: 161313, cache_read: 3017004, output: 41747 } }
---

Found in NF-MV8141ZZ99FM. A design-map study's Codex units run under a seatbelt permission profile that denies the
arm's map roots to every command. A Claude unit gets `--strict-mcp-config` and permission rules denying the Read
tool (and so Grep and Glob) those roots, but its Bash tool is not sandboxed, so a control agent could still `cat`
the source map or the training snapshot. The launch record says `shell reads are not sandboxed`. Claude Code's
own sandbox (`sandbox.filesystem.denyRead`) could close this, but a unit needs broad writes, the network and
keychain access for `gh`, so the settings must be probed with a real model turn before they are imposed on units
(memory: sandbox-probe-lessons); NF-MV8141ZZ99FM made no model calls.

## Tests that prove it

- tests/design-map-study.test.mjs: the Claude launch test asserts the sandbox settings for both arms and that a
  non-study launch is unchanged.
- The probe result (allowed and refused commands) recorded in this task and the docs.

Operator decision (2026-10-29, at plan review): un-deferred. The unit builds the settings and the fixture test,
writes the probe as one command the operator runs once outside CI (`claude -p` on a cheap model), and records the
pasted allowed/refused output in this task and docs/DESIGN-MAP.md; the pull request waits for that paste. Why:
the only external step is one operator command. Alternatives: stay deferred (rejected: nothing else gates it);
have the unit run the paid probe itself (rejected: no paid model calls from a unit without a grant).

Operator grant (2026-10-29, in the operator's words to the supervising session): "units may run the one claude -p
probe for NF-MV8N8UDDCJGF on a cheap model, capped at USD10." This supersedes the plan-review decision's "the
pull request waits for that paste": the unit ran the probe itself under this grant.

## Probe (2026-10-29, run by the unit under the grant above)

Two `claude -p --model haiku --dangerously-skip-permissions --strict-mcp-config --settings <file>` turns from a
scratch git repository under `/tmp`, the settings from `executionArgs('claude', { deny: [<scratch folder>] })`
with a scratch folder under `/tmp` as the one denied root. Cost USD 0.0072 + 0.0055 = 0.0127 of the USD 10 cap.

Turn 1 (settings without `enableWeakerNetworkIsolation`), the model's report verbatim with the scratch root as
`<denied>` and `<allowed>`:

```text
1: refused | exit 1 | cat: <denied>/entries/secret.md: Operation not permitted
2: allowed | exit 0 | open note: readable                      (cat <allowed>/notes/open.md)
3: refused | exit 1 | ls: <denied>: Operation not permitted
4: allowed | exit 0 | 6bd0a07 probe                            (git commit in a repo under /tmp)
5: allowed | exit 1 | Get "https://api.github.com/user": tls: failed to verify certificate: x509: OSStatus -26276   (gh api user)
6: allowed | exit 0 | npm notice PING https://registry.npmjs.org/ npm notice PONG 262ms
7: refused | exit n/a | File is in a directory that is denied by your permission settings.   (the Read tool)
8: allowed | exit 0 | 200                                      (curl https://api.github.com)
```

Turn 2 (settings as landed, with `enableWeakerNetworkIsolation: true`):

```text
1: refused | exit 1 | cat: <denied>/entries/secret.md: Operation not permitted
2: allowed | exit 0 | <login>                                  (gh api user --jq .login)
3: allowed | exit 0 | github.com / ✓ Logged in to github.com account <login> (keyring) / - Active account: true
4: allowed | exit 0 | 1                                        (git ls-remote --heads <HTTPS origin> main | wc -l)
5: allowed | exit 0 | 14858                                    (gh pr list on a public repository)
```

Verdict: shell reads of a denied root are refused by the sandbox, the Read tool by the permission rules; writes
outside the working directory, git over HTTPS, gh (keyring and API), npm and the network work. `gh` needs
`enableWeakerNetworkIsolation` (macOS's TLS trust service), found by turn 1.

## Agent decisions

Agent decision (2026-10-29, yolo): the unit ran the paid probe itself, two haiku turns, USD 0.0127. Why: the operator grant quoted above authorises it, and the plan-review alternative (the operator pastes the output) had nobody at a terminal tonight. Alternatives: write the probe for the operator and leave the PR waiting (rejected: the grant removed the only reason to wait); skip the probe and land the settings untested (rejected: the task and memory sandbox-probe-lessons require a real turn before settings are imposed on units).

Agent decision (2026-10-29, yolo): `enableWeakerNetworkIsolation: true` for gh's TLS verification. Why: it is the documented switch for Go CLIs under Seatbelt and keeps gh inside the sandbox. Alternatives: `excludedCommands: ["gh *"]` (rejected: gh would run unsandboxed, and `gh pr create --body-file <denied file>` is a read of the map); `allowMachLookup: ["com.apple.trustd.agent"]` (rejected: not the documented remedy for gh, so a future Claude Code could route trust lookups elsewhere and the probe would have to be redone).

Agent decision (2026-10-29, yolo): `failIfUnavailable: true` and `allowWrite: ["/"]`. Why: a control unit that silently ran unsandboxed would void its arm unnoticed, and Codex's profile already gives units `"/"="write"`. Alternatives: fall back to unsandboxed when the sandbox cannot start (rejected: the launch record would claim a wall that did not hold); list the writable folders (rejected: worktree, cache and run folders differ per project, and Orbit names no project).
