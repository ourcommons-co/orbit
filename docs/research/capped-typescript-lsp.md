# Capped TypeScript language server: an opt-in, tested

[Documentation index](../README.md)

Research note for RS-MVZTE3LGFNRJ, **2026-11-18**. It changes no code: `claude/settings.json` and `install.sh` are
untouched, and `typescript-lsp@claude-plugins-official` stays off at user scope by default.

Orbit turns the official TypeScript plugin off because per-session TypeScript servers took about 7 GB on a 16 GB
laptop in the 2026-10-04 incident. The question here is narrower: can one project that values code intelligence opt
in to a **memory-capped** server instead, with typescript-language-server's documented
`initializationOptions.maxTsServerMemory` passed through a Claude Code plugin's documented `lspServers` entry?

## Summary

- **Two plugins claiming `.ts` do not error, but only one serves.** Claude Code loads both, logs a warning for each
  shared extension and starts only the one registered first. Which one that is follows install order, not
  anything a plugin declares.
- **A per-project opt-in works.** Install a plugin but keep it off at user scope, then enable it in one checkout's
  `.claude/settings.json` `enabledPlugins`: `claude plugin list --json` shows it enabled there and disabled
  elsewhere, and the capped server starts there and nowhere else. A project-scope `false` also beats a user-scope
  `true` for the official plugin.
- **The cap is a crash threshold, not a memory budget.** On vscode 1.95.0 (4,244 TypeScript files under `src/`)
  the tree peaked at 2,134 MB uncapped, and at 2,161 MB and 2,104 MB with the cap at 3072 and 2048 MB. At 1536 MB
  the semantic tsserver reached 1,716 MB of RSS, aborted on the heap limit 9.3 s in, and typescript-language-server
  stopped itself. In Claude Code the server then restarts on the next lookup and answers from the files it has open
  (2 references instead of 700) without an error, before crashing again.
- **Verdict: reject** the capped server. A cap set above a project's need changes nothing measurable, and one below
  it leaves the agent with wrong answers. Off stays the default.
- **A different lead turned up.** TypeScript 7.0.2, which `npm install typescript` now installs, has no
  `tsserver.js`, so typescript-language-server refuses to start with it. It ships its own native server
  (`tsc --lsp --stdio`), which peaked at 1,349 MB on the same project and answered references in 55 ms. In Claude
  Code its post-edit diagnostics for the edited file did not reach the agent. Follow-up: T-MWLJZGUDCMSB.

## What was run

All on a 16 GB, 8-core macOS machine (Darwin 25.6.0) with a one-worker drain live, so CPU idle was near 0% and
`orbit load check` said `fit` before every reading. Timings are slowed by that; resident memory is not.

| Piece | Version |
|---|---|
| Claude Code | 2.1.311 |
| typescript-language-server | 6.1.0 |
| TypeScript (for typescript-language-server) | 6.0.3 |
| TypeScript (native server) | 7.0.2 |
| Node | 26.10.0 |
| Repository | microsoft/vscode tag 1.95.0, commit `912bb683`, shallow clone, no `node_modules` |

Everything lived under one scratch folder (`/tmp/rs-lsp` here): the tools, the clone, the fixtures, and a scratch
HOME for Claude Code. The scratch HOME's `.claude` folder was its own: the operator's settings were neither read
nor written. On macOS `security` finds the login keychain under `$HOME/Library/Keychains`, so that one folder was
linked into the scratch HOME to let `claude` sign in. Each Claude Code run was a headless `claude -p` on Haiku with
`--max-budget-usd 0.5`.

```bash
S=/tmp/rs-lsp
mkdir -p $S/tools $S/ts7 $S/scratch-home/Library $S/bin
(cd $S/tools && npm init -y && npm install typescript-language-server@6.1.0 typescript@6.0.3)
(cd $S/ts7 && npm init -y && npm install typescript-language-server@6.1.0 typescript@7.0.2)
git clone --depth 1 --branch 1.95.0 https://github.com/microsoft/vscode.git $S/vscode
ln -s "$HOME/Library/Keychains" $S/scratch-home/Library/Keychains
# every claude command below runs as: HOME=$S/scratch-home claude ...
```

## Extension conflict

**Question:** with a second enabled plugin declaring an `lspServers` entry for `.ts`, `.tsx`, `.js` (and the other
five extensions the official plugin lists), does it conflict with `typescript-lsp@claude-plugins-official`, and
which one handles the files?

**Answer (Claude Code 2.1.311):** nothing fails, and one server serves every shared extension. The docs say so
([plugin components, LSP servers](https://code.claude.com/docs/en/plugins/components.md#lsp-servers)): "when two
enabled servers claim the same extension, the first registered handles those files and the other isn't used for
them". The run shows what "first registered" means in practice.

Setup, in the scratch HOME: the official marketplace (`claude plugin marketplace add
anthropics/claude-plugins-official`), `typescript-lsp@claude-plugins-official` installed, and a local stand-in
marketplace `rs-lsp-lab` with one plugin, `typescript-lsp-capped`. That plugin's whole manifest is an `lspServers`
entry with the same eight extensions, `initializationOptions: { "maxTsServerMemory": 1536 }`, `restartOnCrash:
true` and `maxRestarts: 3`. It passed `claude plugin validate`. To tell the two servers apart, each `command` was a
two-line wrapper that logs its name to `starts.log` and `exec`s the same typescript-language-server: a
`typescript-language-server` wrapper first on `PATH` for the official plugin, and an absolute path for the capped
one. Both plugins were enabled at user scope. A headless session in a small fixture project was asked to make one
edit to a `.ts` file.

With the official plugin installed first, the debug log read:

```text
Loaded 1 LSP server(s) from plugin: typescript-lsp
Loaded 1 LSP server(s) from plugin: typescript-lsp-capped
Total LSP servers loaded: 2
[WARN] LSP: extension .ts already handled by "plugin:typescript-lsp:typescript"; "plugin:typescript-lsp-capped:typescript-capped" will not be used for .ts files
```

The same warning followed for `.tsx`, `.js`, `.jsx`, `.mts`, `.cts`, `.mjs` and `.cjs`. On the edit, only
`plugin:typescript-lsp:typescript` started (`starts.log`: one `official` line, no `capped` line).

Then the official plugin was uninstalled and reinstalled, so it came after the capped one in
`installed_plugins.json` and in `enabledPlugins`. The next session loaded the capped plugin first, and the warning
reversed: `extension .ts already handled by "plugin:typescript-lsp-capped:typescript-capped";
"plugin:typescript-lsp:typescript" will not be used for .ts files`.

So the winner is decided by local install history, which no plugin and no project controls. An opt-in that
depends on winning that order is fragile. The robust form is to make sure only one TypeScript server is enabled
wherever the capped one is. That already holds by default, because Orbit installs the official plugin as `false`
at user scope. Where an operator has turned it back on, the project should turn it off again (next section).

## Per-project opt-in

**Question:** can one project opt in without changing any other, in particular through a separate small plugin in
Orbit's marketplace enabled for one checkout by `enabledPlugins` in that project's `.claude/settings.json`?

**Answer: yes, with one condition.** The plugin must be installed but **off** at user scope. `claude plugin install`
writes `true` at user scope, so the user-scope `false` has to be set afterwards, which is what Orbit's
`claude/settings.json` already does for the official plugin.

The stand-in for "a plugin in Orbit's marketplace" was the `rs-lsp-lab` directory marketplace above. Orbit's own
marketplace is also a directory source (`.claude-plugin/marketplace.json`, the local checkout), so a second entry
there would be `typescript-lsp-capped@orbit` and load the same way. User scope in the scratch HOME was set as Orbit
leaves it:

```json
{ "enabledPlugins": { "typescript-lsp@claude-plugins-official": false, "typescript-lsp-capped@rs-lsp-lab": false } }
```

The opted-in checkout (`proj-in`) had `.claude/settings.json`:

```json
{ "enabledPlugins": { "typescript-lsp-capped@rs-lsp-lab": true } }
```

`claude plugin list --json`, run from each checkout (fields trimmed to `id`, `enabled`, `projectEnabled`):

| Checkout | `typescript-lsp-capped@rs-lsp-lab` | `typescript-lsp@claude-plugins-official` |
|---|---|---|
| `proj-in` (opted in) | enabled `true`, projectEnabled `true` | enabled `false` |
| `proj-out` (no project settings) | enabled `false`, projectEnabled `false` | enabled `false` |

One headless edit session in each:

- `proj-in`: `Total LSP servers loaded: 1`, then `Starting LSP server instance:
  plugin:typescript-lsp-capped:typescript-capped`. The wrapper logged the start in `proj-in`, and a second later
  both tsservers ran with `--max-old-space-size=1536`. So the `initializationOptions` reach the server.
- `proj-out`: `Total LSP servers loaded: 0`, no start.

**Where the operator has re-enabled the official plugin.** With user scope set to
`"typescript-lsp@claude-plugins-official": true`, the project file listed both keys:

```json
{ "enabledPlugins": { "typescript-lsp@claude-plugins-official": false, "typescript-lsp-capped@rs-lsp-lab": true } }
```

Inside `proj-in`, `claude plugin list --json` showed the official plugin `enabled: false` and the capped one `true`.
The session loaded one server, the capped one, with no conflict warning. Outside, the official plugin stayed
`enabled: true`. Project scope beat user scope key by key, as the adopting project's T-GVG9PYHG8HKV relied on.

**Not tested:** a plugin listed in a project's `enabledPlugins` but never installed on the machine. Claude Code may
offer to install it in an interactive session; a headless dispatch cannot answer that offer. A feature would have
to install the plugin itself.

## Decision rule

The task set the rule's shape on 2026-11-03, before any reading: build only if the capped tree stays within a
stated per-session budget and agents get code-intelligence answers that the edit hook and `tsc` do not give them.
Here it is made concrete. The budget is the cap itself: a memory-capped server is only worth offering if the
number an operator sets is the memory a session costs. On one TypeScript repository of at least monorepo size:

1. **Bounded.** With `maxTsServerMemory` set below the uncapped peak, the tree's peak RSS (server, both tsservers
   and the typings installer) stays at or under the cap plus the roughly 150 MB that the server and typings
   installer take on their own.
2. **Serving.** Under that cap the server keeps answering diagnostics, references and hover. Slower answers are
   acceptable; no answers, or wrong ones, are not.
3. **Worth it.** The agent gets answers that a whole-project `tsc --noEmit` (what an edit hook runs) and text search
   do not give it.

**Build** if all three hold. **Park** if 3 holds and 1 or 2 fails for a reason that a documented setting could fix
later. **Reject** if 1 or 2 fails because of what the setting is. In every case, no undocumented setting is
proposed (project-map decisions PHD36C6A99DF7E02166B2D-S1-NO_LANGUAGE_SERVER_MEMORY_CAP and
PH7D158585DA3BC5D88CF5-S1-LANGUAGE_SERVER_MEMORY_UNDOCUMENTED). Both halves used here are documented:
`initializationOptions` in Claude Code's
[`lspServers` reference](https://code.claude.com/docs/en/plugins/manifest-reference.md#lspservers), and
`maxTsServerMemory` in typescript-language-server's
[configuration](https://github.com/typescript-language-server/typescript-language-server/blob/master/docs/configuration.md).

## Measurements

### Method

[`capped-typescript-lsp/lsp-probe.mjs`](capped-typescript-lsp/lsp-probe.mjs) is a minimal LSP client. It starts the
server with `--stdio` and sends `initialize` with the given `initializationOptions`. It opens three files, waits for
the first file's diagnostics (pushed, or pulled where the server offers `textDocument/diagnostic`), asks one hover
and one references, and holds for 30 s. Every 500 ms it samples `ps -axo pid=,ppid=,rss=,command=` and sums the RSS
of the server and all its descendants, following docs/research/machine-throttle.md's M1 method. It records each
process's peak and its `--max-old-space-size` flag, then shuts the server down and checks that no process outlived
it. A 500 ms sample can miss a shorter spike, so a peak here is a floor.

The positions used: hover on `createDecorator` at `editorService.ts:17:31`, references to `createDecorator` from its
declaration at `instantiation.ts:103:17`. One configuration ran at a time, with `orbit load check` before each, and
every tree was gone before the next. To repeat a reading:

```bash
S=/tmp/rs-lsp; P=docs/research/capped-typescript-lsp/lsp-probe.mjs
orbit load check
node $P --server $S/tools/node_modules/.bin/typescript-language-server --root $S/vscode \
  --open src/vs/workbench/workbench.desktop.main.ts \
  --open src/vs/workbench/services/editor/common/editorService.ts \
  --open src/vs/platform/instantiation/common/instantiation.ts \
  --hover src/vs/workbench/services/editor/common/editorService.ts:17:31 \
  --refs src/vs/platform/instantiation/common/instantiation.ts:103:17 \
  --init '{"maxTsServerMemory":1536}' --hold 30 --diag-timeout 120 --out result.json
```

Use `--init '{}'` for unset. For the native server, pass `--server` a two-line script that runs
`$S/ts7/node_modules/.bin/tsc --lsp "$@"`. The committed results are `capped-typescript-lsp/result-<config>.json`,
samples included.

### Peak RSS on vscode 1.95.0

| Config | Peak tree | Semantic tsserver | Syntax tsserver | Diagnostics | Hover | References |
|---|---|---|---|---|---|---|
| TS 6.0.3, `maxTsServerMemory` unset | 2,134 MB at 8.1 s | 1,929 MB | 222 MB | 8.3 s | yes | 700 |
| TS 6.0.3, `maxTsServerMemory` 3072 | 2,161 MB at 9.1 s | 1,954 MB | 206 MB | 8.1 s | yes | 700 |
| TS 6.0.3, `maxTsServerMemory` 2048 | 2,104 MB at 8.1 s | 1,905 MB | 226 MB | 7.6 s | yes | 700 |
| TS 6.0.3, `maxTsServerMemory` 1536 | 2,079 MB at 6.6 s | 1,716 MB, SIGABRT at 9.3 s | 211 MB | none | none | none (server exited) |
| TS 7.0.2 native, `tsc --lsp --stdio` | 1,349 MB at 1.8 s | one process | — | 1.8 s (pulled) | yes | 700 in 55 ms |

The server itself took 64 MB and the typings installer 88 MB in every TypeScript 6 run, neither capped. Both
tsservers, syntax and semantic, ran with `--max-old-space-size=<cap>`. typescript-language-server turns the
option into exactly that Node flag: its `lib/cli.mjs` pushes `--max-old-space-size=` followed by
`configuration.maxTsServerMemory` onto each tsserver's arguments.

Earlier exploratory runs, with the same positions but an older probe that waited out its timeouts after a crash,
read 2,034 MB and 2,156 MB unset, 2,054 MB at 3072, 2,145 MB at 2048, and 1,866 MB at 1536, which also aborted
(at 9.3 s). So a run-to-run spread of about 120 MB covers every difference between unset, 3072 and 2048.

### What happens at the cap

`maxTsServerMemory` limits **V8's old space, not RSS**. RSS also counts new space, code, and memory outside the V8
heap. So the 1536 MB tsserver reached 1,716 MB of RSS before V8 hit the limit, and the tree peaked at 2,079 MB,
above the 2,034 MB of one uncapped run. At the limit, V8 does not degrade: the tsserver aborts (SIGABRT), and
typescript-language-server ends itself with exit code 1:

```text
Error: tsserver process has exited (exit code: null, signal: SIGABRT). Stopping the server.
```

Under Claude Code, with the capped plugin enabled for the vscode clone, a session made one edit, slept 20 s, then
called the LSP tool for references to `createDecorator`:

```text
03:08:07.678 Starting LSP server instance: plugin:typescript-lsp-capped:typescript-capped
03:08:16.724 [LSP SERVER ...] Error: tsserver process has exited (exit code: null, signal: SIGABRT) ...
03:08:16.726 [ERROR] LSP server plugin:typescript-lsp-capped:typescript-capped crashed with exit code 1
03:08:29.922 Starting LSP server instance: plugin:typescript-lsp-capped:typescript-capped
03:08:30.447 tool=LSP ... outcome=ok durationMs=527
```

Claude Code did not restart the server when it crashed. It restarted it lazily on the next LSP call, and that call
was answered at once, before the new tsserver had loaded the project. The agent reported "2 references across 1
file", where the uncapped server gives 700 across 318. The diagnostics it saw after the edit were "NONE", and there
was no error. A first session that called the LSP tool under 0.3 s after the server started got 4 references across 2
files the same way. The fast partial answer most likely comes from the syntax tsserver, which answers from open
files while the semantic one loads; that is inferred, not traced. Each later call would restart and crash the
server again, until `maxRestarts` (3 here) runs out. That limit was not reached in these runs.

The same session at 3072 MB peaked at 2,173 MB (sampled from outside, all processes from the scratch tools
folder). It reported "700 references across 318 files". The edit's own type error, "Type 'string' is not
assignable to type 'number'", reached the agent on its next turn, 8 s after the edit.

### What the answers are worth

- **References.** For a unique name the server matches text search: 700 references to `createDecorator`, against
  704 lines from `git grep -w createDecorator -- 'src/*.ts'`. For a shared name it is far more precise: 384
  references to `IEditorService.openEditor` (`editorService.ts:250:2`, at cap 2048), against 895 lines from
  `git grep -w openEditor`, which also counts every other `openEditor`.
- **Hover.** A resolved signature with its doc comment (`createDecorator<IEditorService>(serviceId: string):
  ServiceIdentifier<IEditorService>`) in 11 to 16 ms. Text search does not give this, and neither does `tsc`.
- **Diagnostics after edits.** `tsc --noEmit -p src/tsconfig.json` on the same clone took 5.6 s and peaked at
  1,880 MB of RSS (`/usr/bin/time -l`), then exited. So an edit hook holds that memory for seconds, where the
  server holds about 2 GB for the whole session. The server's diagnostics reach the agent on its next turn, not
  with the edit's result. In a one-shot `claude -p` session the first edit's diagnostics came about 1 s after the
  edit, after the reply, and were never seen.

Navigation is the part an edit hook and `tsc` cannot give, so rule 3 holds, at least for navigation.

### Limits of this reading

- The clone had no `node_modules`, so `@types` packages were missing (`tsc` reported seven TS2688 errors). A
  project with its dependencies installed loads more and peaks higher. This reading is a floor for vscode, not a
  measure of it.
- One repository and one run per configuration with the final probe, beside the exploratory runs above.
- The machine was busy, so the times in seconds are slow. Peak RSS is per process and was not under memory
  pressure, since `orbit load check` said `fit` throughout.

## Verdict

**Reject** the memory-capped typescript-language-server as an Orbit opt-in.

- Rule 1 fails: the cap does not bound the tree. Set below the project's need (1536 MB), the tree still reached
  2,079 MB before the tsserver aborted. Set above it (2048 or 3072 MB), the peak was within run-to-run noise of
  uncapped. There is no setting at which the number chosen is the memory spent.
- Rule 2 fails at every cap that binds. The server exits instead of degrading. Under Claude Code it then comes back
  on each LSP call long enough to give a partial answer that looks complete, which is worse for an agent than no
  server at all.
- Both failures come from what the setting is, a V8 old-space limit on a process that aborts at the limit, so no
  value of `maxTsServerMemory` fixes them. Rule 3 holds for navigation, but it cannot carry the verdict alone.

No feature task follows. Off stays the default, and three uncapped sessions on this project would still hold about
6.4 GB (3 × 2,134 MB, arithmetic). What carries forward:

- **The per-project path is sound** for whatever server comes next: a plugin installed but off at user scope,
  enabled in one checkout's `.claude/settings.json`, with the official plugin set `false` there too.
- **TypeScript 7 changes the ground.** `npm install -g typescript-language-server typescript`, the install command
  that Claude Code's [code intelligence page](https://code.claude.com/docs/en/plugins/code-intelligence.md) gives,
  now installs TypeScript 7.0.2. That release ships no `lib/tsserver.js`, so typescript-language-server 6.1.0 fails
  `initialize` ("Could not find a valid TypeScript installation"). It works only in a workspace whose own
  `node_modules` holds TypeScript 6 or older. TypeScript 7's native `tsc --lsp --stdio` used 37% less memory than
  the TypeScript 6 server on this project, in one process, and has no V8 heap to cap. In Claude Code 2.1.311 it
  served the LSP tool (700 references across 318 files). The edited file's diagnostics did not reach the agent,
  though: Claude Code delivered only the pushed diagnostics, which were the tsconfig's nine, while the native server
  gives a file's diagnostics on request (`diagnosticProvider`). Whether that gap closes, and what the native server
  costs on a project with dependencies installed, is T-MWLJZGUDCMSB.
