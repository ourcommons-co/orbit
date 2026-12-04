// Reads the inputs a plan revision cites (docs/DURABLE-PLAN.md#planfence), from the plan's own worktree and this Orbit.
// It never throws: an input it cannot read is null, so a write through the store never fails on a citation.
import { readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseTask } from './backlog-source.mjs';
import { readConfig } from '../plugin/lib/config.mjs';

const ORBIT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const TASK_ID = /^[A-Za-z]{1,3}-[0-9A-Za-z-]+$/;
const KIND = /^[a-z][a-z-]*$/;
// Fields the task's life writes. Ticking a criterion, closing or routing a task changes no input the plan came from.
const LIFECYCLE = ['status', 'owner', 'stream', 'blocked_reason', 'actuals', 'route'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const attempt = read => { try { return read(); } catch { return null; } };
const fileSha = path => attempt(() => sha(readFileSync(path)));
export const hermeticGitEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_') && !k.startsWith('ORBIT_')));

function taskText(worktree, dir, id, baseSha = null) {
  if (!dir || typeof id !== 'string' || !TASK_ID.test(id)) return null;
  const name = `${id.toLowerCase()}.md`;
  for (const path of [join(worktree, dir, name), join(worktree, dir, 'archive', name)]) {
    const text = attempt(() => readFileSync(path, 'utf8'));
    if (text === null) continue;
    if (baseSha) {
      const refPath = relative(worktree, path);
      const git = args => execFileSync('git', ['-c', 'core.fsmonitor=false', ...args], {
        cwd: worktree, env: hermeticGitEnv(), encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'],
      });
      // Only committed progress is ignored. Dirty, staged and untracked task files still cite disk bytes.
      const clean = attempt(() => git(['status', '--porcelain', '--untracked-files=all', '--', refPath])) === '';
      if (clean) return attempt(() => git(['show', `${baseSha}:${refPath}`])) ?? text;
    }
    return text;
  }
  return null;
}

function taskFileSha(text, { fm, body }) {
  if (!fm) return sha(text);
  const work = Object.fromEntries(Object.entries(fm).filter(([k]) => !LIFECYCLE.includes(k)));
  if (Array.isArray(work.acceptance_criteria)) work.acceptance_criteria = work.acceptance_criteria.map(({ done, ...criterion }) => criterion);
  return sha(JSON.stringify([work, body]));
}

function dependencies(worktree, dir, fm) {
  if (!Array.isArray(fm?.depends_on)) return fm ? {} : null;
  const ids = fm.depends_on.filter(id => typeof id === 'string' && TASK_ID.test(id)).sort();
  return Object.fromEntries(ids.map(id => {
    const text = taskText(worktree, dir, id);
    const status = text === null ? null : parseTask(text).fm?.status;
    return [id, typeof status === 'string' ? status : null];
  }));
}

/** The fork point, not the owner's head: a base that moved on alone says nothing about this plan's inputs. */
function forkPoint(worktree, base) {
  for (const ref of [`refs/remotes/origin/${base}`, `refs/heads/${base}`]) {
    const fork = attempt(() => execFileSync('git', ['-c', 'core.fsmonitor=false', 'merge-base', ref, 'HEAD'], { cwd: worktree, env: hermeticGitEnv(), encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim());
    if (fork) return fork;
  }
  return null;
}

/** The current inputs of a plan bound as given: its first task binding, else its first initiative. */
export function derivedFrom(identity, bindings) {
  const { worktree, repository } = identity;
  const config = attempt(() => readConfig(worktree) ?? readConfig(dirname(repository)));
  const dir = config?.backlog?.dir, base = config?.branches?.base ?? 'main';
  const bound = Array.isArray(bindings) ? bindings : []; // Input not yet validated: the transition refuses it after this.
  const owner = bound.find(b => b?.kind === 'task') ?? bound.find(b => b?.kind === 'initiative');
  const baseSha = forkPoint(worktree, base);
  const text = owner ? taskText(worktree, dir, owner.id) : null;
  const citedText = owner ? taskText(worktree, dir, owner.id, baseSha) : null;
  const parsed = text === null ? { fm: null } : parseTask(text);
  const kind = typeof parsed.fm?.kind === 'string' && KIND.test(parsed.fm.kind) ? parsed.fm.kind : null;
  return {
    task_file_sha: citedText === null ? null : taskFileSha(citedText, parseTask(citedText)),
    deps: text === null ? null : dependencies(worktree, dir, parsed.fm),
    base_sha: baseSha,
    kind_template_sha: kind && fileSha(join(ORBIT_ROOT, 'templates', 'kinds', `${kind}.md`)),
    pack_revision: kind && fileSha(join(ORBIT_ROOT, 'packs', `implement-${kind}.md`)),
  };
}
