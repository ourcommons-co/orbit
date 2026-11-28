// Writable routes must see the project's controls through the worker's own native client.
import { spawnSync } from 'node:child_process';
import { statSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readClientControls } from '../durable-plan-codex-capability.mjs';
import { inspectCodexControlsForAntigravity } from './codex-controls.mjs';
import { isMain } from '../is-main.mjs';

const file = fileURLToPath(import.meta.url);
const stat = path => statSync(path, { throwIfNoEntry: false });
const manifestNames = ['config.toml', 'hooks.json'];
const controlDirs = ['rules', 'hooks', 'agents'];
function controlFiles(root) {
  const folder = join(root, '.codex'), files = [];
  for (const name of manifestNames) if (stat(join(folder, name))) files.push(name);
  for (const name of controlDirs) {
    if (!stat(join(folder, name))) continue;
    for (const entry of readdirSync(join(folder, name), { recursive: true })) {
      if (stat(join(folder, name, entry))?.isFile()) files.push(join(name, entry));
    }
  }
  return files;
}

const samePath = (left, right) => typeof left === 'string' && stat(left) && stat(right) && realpathSync(left) === realpathSync(right);
export async function inspectControls(cwd, env, main) {
  const folder = join(cwd, '.codex');
  const { config, hooks } = await readClientControls({ cwd, env });
  const layers = config?.layers?.filter(l => l.name?.type === 'project' && samePath(l.name.dotCodexFolder, folder));
  if (layers?.length !== 1 || layers[0].disabledReason) throw new Error('project configuration is absent or untrusted');
  const rows = hooks?.data?.filter(row => samePath(row.cwd, cwd));
  if (rows?.length !== 1 || !Array.isArray(rows[0].hooks) || !Array.isArray(rows[0].warnings)
    || !Array.isArray(rows[0].errors) || rows[0].warnings.length || rows[0].errors.length)
    throw new Error('native hook inventory unavailable');
  const declared = join(folder, 'hooks.json');
  const projectHooks = rows[0].hooks.filter(h => h.source === 'project');
  if (projectHooks.some(h => h.enabled !== true || h.trustStatus !== 'trusted' || !/^sha256:[\da-f]{64}$/i.test(h.currentHash)))
    throw new Error('project hook disabled, modified or untrusted; review /hooks in the worker home');
  if (stat(declared)) {
    const manifest = JSON.parse(readFileSync(declared, 'utf8')).hooks;
    if (config.config?.features?.hooks === false || !manifest || typeof manifest !== 'object' || Array.isArray(manifest))
      throw new Error('project hook manifest disabled or invalid');
    for (const [event, groups] of Object.entries(manifest)) {
      const key = event.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
      for (const [i, group] of groups.entries()) for (const [j] of group.hooks.entries()) {
        // A linked worktree may report the main checkout's canonical hook key. The
        // source and lane controls were compared before querying this exact cwd.
        if (!projectHooks.some(h => (samePath(h.sourcePath, declared) || samePath(h.sourcePath, join(main, '.codex/hooks.json')))
          && h.key === `${h.sourcePath}:${key}:${i}:${j}`))
          throw new Error(`missing reviewed project hook ${event}[${i}][${j}]`);
      }
    }
  }
  const rules = controlFiles(cwd).filter(name => name.startsWith('rules/') && name.endsWith('.rules'));
  if (rules.length) {
    const r = spawnSync('codex', ['execpolicy', 'check', ...rules.flatMap(name => ['--rules', join(folder, name)]), '--', 'orbit-policy-readiness'],
      { cwd, env, encoding: 'utf8', timeout: 3000, maxBuffer: 65536 });
    if (r.status !== 0 || !Array.isArray(JSON.parse(r.stdout).matchedRules)) throw new Error('project command rules could not be loaded');
  }
}

export function requireProjectGuards({ harness, cwd, main = cwd, workerHome, flags = [], env = process.env }) {
  if (!['codex', 'mirror', 'antigravity'].includes(harness)) return;
  if (stat(join(main, '.git'))) {
    // An uncommitted deletion, including a staged one, cannot silently redefine a protected project.
    const paths = [...manifestNames, ...controlDirs].map(name => `.codex/${name}`);
    const state = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=no', '--', ...paths],
      { cwd: main, env, encoding: 'utf8', timeout: 3000, maxBuffer: 65536 });
    if (state.status !== 0) throw new Error('could not inspect tracked project controls');
    const deleted = state.stdout.split('\0').find(entry => entry.slice(0, 2).includes('D'));
    if (deleted) throw new Error(`missing tracked project control ${deleted.slice(3)}`);
  }
  const controls = controlFiles(main), local = controlFiles(cwd);
  if (!controls.length && !local.length) return false;
  if (harness === 'mirror') throw new Error('Mirror has no qualified equivalent for this project’s Codex controls');
  for (const name of controls) {
    if (!local.includes(name)) throw new Error(`working tree lacks .codex/${name}`);
    if (resolve(main) !== resolve(cwd) && !readFileSync(join(main, '.codex', name)).equals(readFileSync(join(cwd, '.codex', name))))
      throw new Error(`working tree differs from the reviewed .codex/${name}`);
  }
  for (const name of local) {
    if (!controls.includes(name)) throw new Error(`working tree has unreviewed .codex/${name}`);
  }
  if (harness === 'antigravity') {
    inspectCodexControlsForAntigravity(main, controls);
    return true;
  }
  if (!workerHome || !stat(workerHome)?.isDirectory() || (stat(join(env.HOME, '.codex')) && samePath(workerHome, join(env.HOME, '.codex'))))
    throw new Error('a separate Codex worker home is required');
  const ordinary = new Set(['--json', '--skip-git-repo-check', '--sandbox', '-s', '--ask-for-approval', '-a',
    '--dangerously-bypass-approvals-and-sandbox', '--model', '-m', '--output-last-message', '-o']);
  if (flags.some(f => typeof f !== 'string' || (f.startsWith('-') && !ordinary.has(f))))
    throw new Error('explicit client configuration or working-directory flags cannot be qualified');
  const r = spawnSync(process.execPath, [file, resolve(cwd), resolve(main)], { cwd, env: { ...env, CODEX_HOME: workerHome },
    encoding: 'utf8', timeout: 8000, killSignal: 'SIGKILL', maxBuffer: 8192 });
  if (r.status !== 0) throw new Error(r.stderr?.trim() || 'native project guard inspection failed');
  return true;
}

if (isMain(import.meta.url)) {
  try { await inspectControls(realpathSync(process.argv[2]), process.env, realpathSync(process.argv[3] ?? process.argv[2])); }
  catch (e) { console.error(`Codex project guard check failed: ${e.message}`); process.exitCode = 1; }
}
