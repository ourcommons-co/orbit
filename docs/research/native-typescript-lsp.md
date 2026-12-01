# Native TypeScript language server: opt-in research

[Documentation index](../README.md)

Research for T-MWLJZGUDCMSB, 2026-12-01. Off stays the default.

## Decision rule

Recorded before the measurements on 2026-12-01. Build only if all three gates hold:

1. Claude Code delivers an edited file's injected type error to the agent, then clears it after repair,
   through the native server alone, without a compiler hook or a diagnostics adapter.
2. The unchanged capped-server probe returns hover and the baseline 700 references on vscode 1.95.0,
   commit `912bb683`, both before and after dependencies are installed, without crashes or surviving processes.
3. Each native peak tree RSS is below the prior uncapped server's 2,134 MiB. This is a comparison threshold,
   not a promised memory budget or a configurable cap.

Park if navigation works but diagnostics require client integration or a gate remains unproven. Reject if the
native server cannot provide correct diagnostics even to a client requesting them, or cannot serve the project.
A build would reuse the already proven plugin installed but disabled at user scope, enabled only in one
checkout's `.claude/settings.json`, with the official TypeScript plugin disabled there. No undocumented memory
setting will be proposed (PHD36C6A99DF7E02166B2D-S1-NO_LANGUAGE_SERVER_MEMORY_CAP and
PH7D158585DA3BC5D88CF5-S1-LANGUAGE_SERVER_MEMORY_UNDOCUMENTED).

## Diagnostics after edits

**Claude Code 2.1.330 with TypeScript 7.0.2: the edited file's diagnostics did not reach the agent.**
The headless subscription session used its own scratch HOME, with only `Library/Keychains` linked to the real
HOME for macOS sign-in, and a session-local plugin running `tsc --lsp --stdio`. No Orbit hooks, compiler hook,
user settings, or official TypeScript plugin were loaded from the operator's HOME. The fixture was:

```typescript
export const nativeProbe: number = 1;
```

Its `tsconfig.json` enabled `strict` and `noEmit` and included only `index.ts`. The agent read the file, used
`Edit` to change `1` to `"native-error"`, waited ten seconds using `Bash`, called LSP hover, repaired the
literal to `1`, and waited another ten seconds. Hover returned `const nativeProbe: number`. It reported no
system diagnostics; clearing is therefore **unproven in Claude Code**, not a successful clear. Its final reply
asked for another turn rather than producing the requested JSON, but both edits and waits completed. The
protocol trace and diagnostic registry establish the result independently of that reply.

Evidence: [result-claude.json](native-typescript-lsp/result-claude.json) contains the plugin, fixture,
tool calls and results, agent report, debug diagnostic-registry lines, and every protocol message except
`window/logMessage` chatter. The transparent [lsp-tap.mjs](native-typescript-lsp/lsp-tap.mjs) forwards bytes
unchanged and records the protocol; it does not add diagnostics or pull requests. Claude advertised pushed
`publishDiagnostics`, not pull-diagnostic capability. The server advertised `diagnosticProvider`. Claude sent
**zero `textDocument/diagnostic` requests**, and the only pushed diagnostic report was an **empty tsconfig**
report. Every recorded registry check had zero pending diagnostics. This repeats the earlier 2.1.311 failure
with a newer client and a small configured fixture, rather than VS Code's missing dependencies.

A direct control separates server correctness from client integration:
[result-diagnostics-control.json](native-typescript-lsp/result-diagnostics-control.json) records explicit
`textDocument/diagnostic` pulls before edit, after the in-memory edit, and after repair. The counts are
**0 → 1 → 0**. The error is TS2322, `Type 'string' is not assignable to type 'number'.` The native server
can report and clear the error; Claude Code does not request it in this session.

**Documented settings checked, 2026-12-01.** Claude Code's
[`lspServers` reference](https://code.claude.com/docs/en/plugins/manifest-reference.md#lspservers) documents
`diagnostics` (defaults to `true`), `initializationOptions`, and `settings`. The tested manifest explicitly sets
`diagnostics: true`; that does not make Claude pull. The switch controls context injection, and the reference
lists no pull-diagnostic selector. Its [code-intelligence guide](https://code.claude.com/docs/en/plugins/code-intelligence.md)
describes automatic edit diagnostics, but supplies no alternate diagnostic transport setting.
The [TypeScript extension README](https://github.com/microsoft/TypeScript/blob/main/packages/vscode-typescript/README.md),
its [configuration declarations](https://github.com/microsoft/TypeScript/blob/main/packages/vscode-typescript/package.json),
and TypeScript 7.0.2's `tsc --help --all` disclose no setting to switch file diagnostics to push. None of the
reviewed documented settings resolves this gap. This is a bounded documentation search and observed protocol
behavior, not a claim that every possible client or internal server option was tested. No undocumented
initialization option, runtime memory variable, or diagnostics adapter is recommended.

## Measurements

The unchanged [lsp-probe.mjs](capped-typescript-lsp/lsp-probe.mjs) from the capped-server research ran twice on a throwaway
clone of microsoft/vscode **1.95.0**, full commit `912bb683695358a54ae0c670461738984cbb5b95`, first without
`node_modules`, then after **`npm ci --ignore-scripts`** installed 1,574 packages, including 36 directories under
`node_modules/@types`. The lockfile was unchanged. Ignoring install scripts avoids native Electron builds;
JavaScript packages and type declarations are installed, but this is not a fully built VS Code development
environment. Nested install/postinstall workspaces and generated declarations can still be missing.

The host was Darwin 25.6.0 arm64, Node 26.14.0, TypeScript 7.0.2. `orbit load check` said `fit` before both runs;
the installed run warned of 0% CPU idle. Timings are observations on a busy host. Each run opened the same three
files and positions as the earlier research, sampled the process tree every 500 ms, pulled first-file
diagnostics, requested hover and references, and held for 30 seconds. Peaks are sampled RSS floors, in MiB
(the probe calls its field `peakTreeMb`). One run per condition cannot establish a dependency-cost distribution.

| Run | Peak tree MiB | Hover ms | References | References ms |
|---|---:|---:|---:|---:|
| Prior TS 6.0.3 uncapped | 2134 | 14 | 700 | 309 |
| Prior TS 7.0.2 native, bare | 1349 | 21 | 700 | 55 |
| Repeat TS 7.0.2 native, bare | 1358 | 17 | 700 | 69 |
| Repeat TS 7.0.2 native, installed | 1377 | 25 | 700 | 78 |

The two new native readings are below the comparison threshold by 776 and 757 MiB (36% and 35%). Their 19 MiB
difference is not enough evidence to attribute an exact cost to dependencies. Both had one sampled server
process, nonempty hover, 700 references, no request timeouts, and no surviving processes. Both returned zero
first-file diagnostics; that is not a whole-project clean bill. Both accepted `shutdown`, then exited with code 1
and `context canceled` / `exit: EOF` messages after the protocol `exit`; neither crashed during queries or the
30-second hold, and no forced kill was needed. The control showed the same exit behavior.

Evidence: [bare result](native-typescript-lsp/result-vscode-bare.json),
[installed result](native-typescript-lsp/result-vscode-installed.json),
[environment and install record](native-typescript-lsp/environment.json), and the
[prior results and method](capped-typescript-lsp.md#measurements). The raw samples remain in each result.

### Reproduction

Use a fresh `/tmp/orbit-native-lsp` folder; the committed trace helper intentionally uses that scratch path.
From Orbit's repository root:

```bash
S=/tmp/orbit-native-lsp
mkdir -p "$S/tools" "$S/bin" "$S/scratch-home/Library"
npm install --prefix "$S/tools" typescript@7.0.2
git clone --depth 1 --branch 1.95.0 https://github.com/microsoft/vscode.git "$S/vscode"
ln -s "$HOME/Library/Keychains" "$S/scratch-home/Library/Keychains"
cat > "$S/bin/tsc7-lsp" <<'WRAPPER'
#!/bin/sh
exec /tmp/orbit-native-lsp/tools/node_modules/.bin/tsc --lsp "$@"
WRAPPER
chmod +x "$S/bin/tsc7-lsp"
P=docs/research/capped-typescript-lsp/lsp-probe.mjs
orbit load check
node "$P" --server "$S/bin/tsc7-lsp" --root "$S/vscode" \
  --open src/vs/workbench/workbench.desktop.main.ts \
  --open src/vs/workbench/services/editor/common/editorService.ts \
  --open src/vs/platform/instantiation/common/instantiation.ts \
  --hover src/vs/workbench/services/editor/common/editorService.ts:17:31 \
  --refs src/vs/platform/instantiation/common/instantiation.ts:103:17 \
  --init '{}' --hold 30 --diag-timeout 120 --out "$S/result-bare.json"
(cd "$S/vscode" && npm ci --ignore-scripts)
# Repeat the probe command, changing --out to "$S/result-installed.json".
```

For the Claude experiment, recreate `fixture` and `plugin/.claude-plugin/plugin.json` from `result-claude.json`'s
`fixture` and `plugin` objects, and copy the committed `lsp-tap.mjs` to `$S/tap.mjs`. Validate the scratch plugin
with `HOME="$S/scratch-home" claude plugin validate "$S/plugin"`. From the scratch fixture directory run:

```bash
HOME=/tmp/orbit-native-lsp/scratch-home claude -p --model haiku --max-budget-usd 1 \
  --permission-mode acceptEdits --plugin-dir /tmp/orbit-native-lsp/plugin \
  --allowedTools 'Read,Edit,Bash(sleep *),LSP' --output-format stream-json --verbose \
  --debug-file /tmp/orbit-native-lsp/claude-debug.log \
  'Read index.ts. Edit the number literal to "native-error" keeping the number annotation. Sleep 10 seconds. Report only system-delivered diagnostics, or NONE. Use LSP hover. Repair the literal to 1. Sleep 10 seconds and report whether diagnostics cleared. Do not run a compiler. Complete all steps in this session.'
```

This uses the signed-in subscription, as confirmed by `HOME="$S/scratch-home" claude auth status`; raw auth output is
not committed. After the fixture is restored, from Orbit's root run the direct control:

```bash
node docs/research/native-typescript-lsp/diagnostics-probe.mjs \
  "$S/tools/node_modules/.bin/tsc" "$S/fixture" "$S/result-control.json"
```

## Verdict

Verdict: park

Navigation and the measured RSS comparison pass; agent-visible edit diagnostics fail. The direct control
rules out rejecting the server for inability to diagnose this error. Revisit when a documented Claude Code
release supports pull diagnostics, or a documented server mode pushes edited-file diagnostics. Re-run error
injection **and clearing** in that client before proposing a feature. A client/server fix is an upstream
condition, not an Orbit implementation assigned here.

No feature task is minted while that gate fails. A **proposed** future opt-in must reuse the
[proven per-project path](capped-typescript-lsp.md#per-project-opt-in): install the native plugin disabled at
user scope; enable it in only the chosen checkout; explicitly disable the official plugin there if necessary;
verify unrelated checkouts start no native server. This research adds no plugin or configuration interface.
`claude/settings.json` still sets `typescript-lsp@claude-plugins-official` to `false`; `install.sh` is unchanged.
The memory numbers are measurements, not a supported memory setting or a per-session guarantee.
