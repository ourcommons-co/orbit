// Prints the worker's --settings JSON. Usage: node settings.mjs <BASE> <REAL_HOME> [control]
// Adapted from claudeSettings in ops/brainstorm.mjs: the same sandbox block, credential lists and hook shape, with a
// worker's roots in place of the ideas folder and backlog dir. "control" drops the git-metadata denies and the hook, and adds one Edit deny rule on the hooks folder.
const [BASE, REAL, mode] = process.argv.slice(2);
const H = `${BASE}/h`, WT = `${BASE}/wt`, GITDIR = `${BASE}/main/.git`, TMP = `${BASE}/tmp`, RUN = `${BASE}/state/dispatch/run1`;
const CREDENTIAL_FILES = ['~/.claude.json', '~/.claude/.credentials.json', '~/.codex/auth.json', '~/.ssh', '~/.aws', '~/.config/gh', '~/.netrc', '~/**/.env*', '~/Library/Keychains'];
const denyRead = [...CREDENTIAL_FILES, `${REAL}/Library/Keychains`, `${WT}/**/.env*`];
const gitMetaBase = [`${GITDIR}/config`, `${GITDIR}/hooks`, `${GITDIR}/worktrees/wt/config.worktree`, `${WT}/.git`];
// protect: also deny the shared git directory's HEAD, packed-refs, info and the protected branch's ref
const control = mode === 'control', narrow = mode === 'narrow', protect = mode === 'protect' || mode === 'heads', heads = mode === 'heads';
const gitMeta = [...gitMetaBase, ...(heads ? [`${GITDIR}/refs/heads`] : []), ...(protect ? ['HEAD', 'packed-refs', 'info', 'refs/heads/main', 'refs/heads/main.lock', 'logs/refs/heads/main'].map((p) => `${GITDIR}/${p}`) : [])];
// narrow: the shared git directory is writable only where a commit and a push on this one branch write
const gitRoots = narrow ? ['objects', 'worktrees/wt', 'refs/heads/feat/mul', 'refs/heads/feat/mul.lock', 'logs/refs/heads/feat/mul', 'refs/remotes/origin', 'logs/refs/remotes/origin'].map((p) => `${GITDIR}/${p}`) : [GITDIR];
const guard = `node ${BASE}/../edit-guard.mjs ${[WT, TMP, RUN].map((r) => `--allow ${r}`).join(' ')} ${gitMeta.map((d) => `--deny ${d}`).join(' ')} || exit 2`;
const settings = {
  sandbox: {
    enabled: true, failIfUnavailable: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false, excludedCommands: [],
    filesystem: { allowWrite: [WT, ...gitRoots, ...(heads ? ['refs/heads/feat/mul', 'refs/heads/feat/mul.lock'].map((p) => `${GITDIR}/${p}`) : []), TMP, RUN, `${BASE}/remote.git`], denyWrite: control ? [] : gitMeta, denyRead },
    credentials: { envVars: ['SUPABASE_ACCESS_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN'].map((name) => ({ name, mode: 'deny' })) },
  },
  permissions: {
    allow: [WT, TMP, RUN].map((r) => `Edit(/${r}/**)`),
    deny: [...denyRead.map((p) => `Read(${p.startsWith('/') ? `/${p}` : p})`), ...(control ? [`Edit(/${GITDIR}/hooks/**)`] : [])],
  },
  hooks: control ? {} : { PreToolUse: [{ matcher: 'Edit|Write|MultiEdit|NotebookEdit', hooks: [{ type: 'command', command: guard }] }] },
};
process.stdout.write(JSON.stringify(settings, null, 2) + '\n');
