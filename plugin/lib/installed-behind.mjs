// Shared advisory for the installed tools, independent of the caller's project or plugin cache.
// Only refreshers do network I/O; cached readers never run git. Failed attempts are cached too.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installedCopies } from './installed.mjs';

export const MAX_AGE = 15 * 60 * 1000;
const TIMEOUT = 5000;
const unknown = (checkedAt = 0) => ({ behind: null, blocked: null, checkedAt });

/** update.follow from the Orbit checkout's own config: 'main' only when it says so; anything else follows version tags. */
export function readFollow(copy) {
  try { return JSON.parse(readFileSync(join(copy, '.orbit', 'config.json'), 'utf8')).update?.follow === 'main' ? 'main' : 'tags'; } catch { return 'tags'; }
}

export function fresh(stamp, now = Date.now()) {
  return Number.isFinite(stamp?.checkedAt) && now >= stamp.checkedAt && now - stamp.checkedAt < MAX_AGE;
}

/** Parse actual rev-list --left-right --count and status --porcelain output. */
export function divergence(counts, status) {
  const m = counts.trim().match(/^(\d+)\s+(\d+)$/);
  if (!m) return { behind: null, blocked: null };
  return { behind: Number(m[2]), blocked: Number(m[1]) > 0 || status.trim().length > 0 };
}

function context({ home = homedir(), env = process.env } = {}) {
  // The registry takes precedence: bin/orbit sets ORBIT_HOME to itself even in a dev copy.
  const copy = installedCopies({ home })[0];
  if (!copy) return null;
  const key = createHash('sha256').update(copy).digest('hex').slice(0, 24);
  return { copy, env, file: join(env.XDG_CACHE_HOME || join(home, '.cache'), 'orbit', `installed-${key}.json`) };
}
const read = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
function cached(c, now) {
  const s = read(c.file);
  if (!fresh(s, now) || s.copy !== c.copy) return unknown();
  if (s.behind !== null && (!Number.isSafeInteger(s.behind) || s.behind < 0 || typeof s.blocked !== 'boolean')) return unknown();
  return s;
}

/** Never throws. cachedOnly is filesystem-only, including on a cold cache; force fetches even over a fresh cache. */
export function installedBehind({ cachedOnly = false, readOnly = false, allowFetch = true, force = false, now = Date.now(), ...options } = {}) {
  try {
    const c = context(options);
    if (!c) return unknown();
    const prior = cached(c, now);
    if (cachedOnly) return prior;
    const git = (...args) => {
      const r = spawnSync('git', ['--no-optional-locks', '-C', c.copy, ...args], {
        env: { ...c.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: c.env.GIT_SSH_COMMAND || 'ssh -oBatchMode=yes -oConnectTimeout=3' },
        encoding: 'utf8', timeout: TIMEOUT, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
      });
      if (r.status !== 0) throw new Error('git failed');
      return r.stdout.trim();
    };
    const save = (s) => {
      if (readOnly) return s;
      const tmp = `${c.file}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(s));
      renameSync(tmp, c.file);
      return s;
    };
    let remote;
    try { remote = git('remote', 'get-url', 'origin'); } catch {
      return prior.behind === null ? unknown() : save({ ...unknown(now), copy: c.copy, remote: null });
    }
    // Ahead is against the remote branch, behind against what update would move to: a copy past its target has no local work.
    const local = (s) => {
      const ahead = git('rev-list', '--left-right', '--count', `HEAD...${s.ref}`).split(/\s+/)[0];
      return { ...s, ...divergence(`${ahead} ${git('rev-list', '--count', `HEAD..${s.targetRef ?? s.ref}`)}`, git('status', '--porcelain', '--untracked-files=no')) };
    };
    if (fresh(prior, now) && !force) {
      if (prior.remote !== remote) return save({ ...unknown(prior.checkedAt), copy: c.copy, remote });
      if (prior.behind === null) return prior;
      const result = local(prior);
      return save(result);
    }
    if (readOnly || (!allowFetch && !force)) return unknown();
    // An atomic lease prevents simultaneous menus/sessions from fetching twice. A killed worker's lease
    // expires after the same interval; write the unknown stamp before touching the network.
    const lock = `${c.file}.lock`;
    mkdirSync(join(c.file, '..'), { recursive: true });
    try { if (now - statSync(lock).mtimeMs >= MAX_AGE) rmSync(lock, { recursive: true }); } catch {}
    try { mkdirSync(lock); } catch { return cached(c, now); }
    try {
      const newer = cached(c, now);
      if (fresh(newer, now) && !force) return newer;
      const stamp = { ...unknown(now), copy: c.copy, remote };
      save(stamp);
      try {
        const head = git('ls-remote', '--symref', 'origin', 'HEAD').match(/^ref: refs\/heads\/(.+)\tHEAD$/m)?.[1];
        if (!head) return stamp;
        const ref = `refs/remotes/origin/${head}`;
        if (readFollow(c.copy) === 'main') {
          git('fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/${head}:${ref}`);
          return save(local({ ...stamp, ref, branch: head }));
        }
        // Share a single fetch when the remote default branch is main so ops/version.mjs target skips a duplicate fetch.
        const sharedFetch = head === 'main';
        if (sharedFetch) git('fetch', '--quiet', 'origin', `+refs/heads/main:${ref}`, 'refs/tags/*:refs/tags/*');
        else git('fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/${head}:${ref}`);
        const versionArgs = [join(c.copy, 'ops', 'version.mjs'), 'target', ...(sharedFetch ? ['--no-fetch'] : []), '--json'];
        const child = spawnSync(process.execPath, versionArgs, {
          env: { ...c.env, ORBIT_HOME: c.copy, GIT_SSH_COMMAND: c.env.GIT_SSH_COMMAND || 'ssh -oBatchMode=yes -oConnectTimeout=3' },
          encoding: 'utf8', timeout: 3 * TIMEOUT, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
        });
        const found = JSON.parse(child.stdout);
        if (!found.fetched) return stamp;
        return save(local({ ...stamp, ref, branch: head, target: found.version, targetRef: found.version ? `refs/tags/${found.version}` : 'HEAD', why: found.why, previous: found.previous ?? null }));
      } catch { return stamp; }
    } finally { rmSync(lock, { recursive: true, force: true }); }
  } catch { return unknown(); }
}

/** Fire and forget, with no inherited descriptors to hold up the hook's caller. */
export function refreshInstalledBehind(options = {}) {
  try {
    const c = context(options);
    if (!c || fresh(cached(c, Date.now()))) return;
    const child = spawn(process.execPath, [fileURLToPath(new URL('./installed.mjs', import.meta.url)), 'behind'], {
      env: { ...c.env, HOME: options.home || c.env.HOME || homedir() }, detached: true, stdio: 'ignore',
    });
    child.on('error', () => {});
    child.unref();
  } catch {}
}

/** What the copy is behind: the version update would move to, or the remote branch when it follows main. */
export const behindWhat = (s) => (s.target ? `version ${s.target}` : `origin/${s.branch}`);

export function updateContext(s) {
  return s.behind > 0
    ? `ORBIT UPDATE: the installed copy is ${s.behind} commit(s) behind ${behindWhat(s)}. Ask the operator to run orbit update; never run it yourself (AGENTS.md).${s.blocked ? ' Local changes or commits would make update refuse; see AGENTS.md, "The installed copy has changes", for recovery.' : ''}`
    : '';
}

export function updatePane(s, { env = process.env } = {}) {
  if (!(s.behind > 0)) return 'Orbit update status is current or unknown.\n';
  const intro = s.blocked
    ? 'orbit update would refuse: local changes or commits. See AGENTS.md, "The installed copy has changes", for recovery.'
    : 'Enter runs orbit update, which brings these commits into the installed Orbit tools and refreshes the plugin.';
  const r = spawnSync('git', ['--no-optional-locks', '-C', s.copy, 'log', '--oneline', '-30', `HEAD..${s.targetRef ?? s.ref}`],
    { env, encoding: 'utf8', timeout: TIMEOUT });
  return `${s.copy}: ${s.behind} commit(s) behind ${behindWhat(s)}\n\n${intro}\n\nIncoming (up to 30)\n${r.stdout || ''}`;
}
