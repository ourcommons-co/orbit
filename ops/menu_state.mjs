// The open menu's publisher. Requests are serialized by the shell's menu lock;
// one process shares attention and grouping reads across all background jobs.
import { existsSync, readFileSync, realpathSync, writeFileSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { main as attention } from './for_you.mjs';
import { groupRows, parseRows } from './menu_sections.mjs';

const read = file => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const readJson = file => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const canon = p => { try { return realpathSync(p); } catch { return resolve(p); } };

/** True when `orbit maintain` is scheduled for `main` and has no open pull refusal. */
export function maintainAutoActive(main, env = process.env) {
  if (!main) return false;
  const home = env.HOME || homedir();
  const dir = join(env.XDG_CONFIG_HOME || join(home, '.config'), 'orbit', 'maintain');
  const schedule = readJson(join(dir, 'schedule.json'));
  if (!schedule || typeof schedule.cadence !== 'string' || !schedule.cadence || schedule.cadence === 'off') return false;
  const listed = readJson(join(dir, 'projects.json'));
  if (listed?.version !== 1 || !Array.isArray(listed.projects)) return false;
  const target = canon(main);
  if (!listed.projects.some(p => typeof p === 'string' && canon(p) === target)) return false;
  const outcomes = readJson(join(dir, 'outcomes.json'));
  if (outcomes?.version === 1 && outcomes.projects && typeof outcomes.projects === 'object') {
    for (const [k, v] of Object.entries(outcomes.projects)) {
      if (v && canon(k) === target) return false;
    }
  }
  return true;
}

const [cache, command, ...args] = process.argv.slice(2);
let lastRefs;
async function request(command, args) {
  if (command === 'attention') {
    const [at, status] = read(join(cache, 'queue.state')).trim().split(' ');
    if (at) attention(['queue', cache, at, status]);
    // Main checkouts use .git directly. Linked-worktree callers fall back to Git.
    const git = join(process.env.ORBIT_MAIN, '.git'), head = read(join(git, 'HEAD'));
    const signature = (name, seen = new Set()) => {
      if (seen.has(name)) return ''; // Git will diagnose a symbolic-ref cycle.
      seen.add(name);
      const value = read(join(git, name));
      return `${name}\n${value}\n${value.startsWith('ref: ') ? signature(value.trim().slice(5), seen) : ''}`;
    };
    const refs = signature('HEAD') + signature(`refs/remotes/origin/${process.env.ORBIT_BASE}`) + read(join(git, 'packed-refs'));
    if (!head || existsSync(join(git, 'reftable')) || refs !== lastRefs) {
      const r = spawnSync('git', ['-C', process.env.ORBIT_MAIN, 'rev-list', '--left-right', '--count', `HEAD...origin/${process.env.ORBIT_BASE}`], { encoding: 'utf8' });
      const [ahead = '', behind = ''] = r.status === 0 ? r.stdout.trim().split(/\s+/) : [];
      writeFileSync(join(cache, 'main.state'), `${behind}\t${ahead}\n`);
      lastRefs = r.status === 0 ? refs : undefined;
    }
    writeFileSync(join(cache, 'maintain.auto'), `${maintainAutoActive(process.env.ORBIT_MAIN) ? '1' : '0'}\n`);
    // The published overview must include the refs collected by this request.
    attention(['publish', cache, ...args]);
  } else if (command === 'local') {
    attention(['publish-local', cache, ...args]);
  } else if (command === 'aristotle') {
    // One background cache build, using this existing process rather than another Node startup.
    const { readAristotleSnapshot, buildAristotleView, previewText } = await import('./aristotle_view.mjs');
    let text;
    try {
      const ideas = process.env.ORBIT_IDEAS || (await import('../plugin/lib/config.mjs')).loadProject(process.env.ORBIT_MAIN).ideas;
      text = previewText(buildAristotleView(readAristotleSnapshot(ideas)), { width: Number(args[0]) });
    } catch (e) { text = `aristotle preview: ${e.message}`; }
    const pane = join(cache, 'pane.__aristotle__');
    writeFileSync(`${pane}.new`, `${text}\n`);
    renameSync(`${pane}.new`, pane);
  } else if (command === 'group') {
    const palette = process.env.NO_COLOR ? {} : Object.fromEntries(['info', 'input', 'accent', 'border', 'dim']
      .map(role => [role, process.env[`OPS_HEX_${role.toUpperCase()}`]]).filter(([, value]) => value));
    const rows = parseRows(read(join(cache, 'for_you.rows')));
    for (const frame of ['off', 'on']) {
      const text = groupRows(parseRows(read(join(cache, `raw.${frame}`))), rows, { width: Number(args[0]), height: Number(args[1]), palette }).join('\n');
      writeFileSync(join(cache, `menu.${frame}.new`), `${text}\n`);
      renameSync(join(cache, `menu.${frame}.new`), join(cache, `menu.${frame}`));
    }
  } else throw new Error(`unknown menu state request: ${command}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // A terminal can disappear without running the shell's normal cache teardown.
  // The inherited FIFO writer otherwise keeps the publisher alive indefinitely.
  const owner = Number(process.env.OPS_MENU_PARENT);
  if (owner > 0) setInterval(() => {
    try { process.kill(owner, 0); } catch (e) { if (e.code === 'ESRCH') process.exit(0); }
  }, 1000).unref();
  if (command === '--serve') {
    for await (const line of createInterface({ input: process.stdin })) {
      const [token, cmd, ...argv] = line.split('\t');
      try { await request(cmd, argv); process.stdout.write(`${token} ok\n`); }
      catch (e) { process.stderr.write(`${e.message}\n`); process.stdout.write(`${token} failed\n`); }
    }
  } else await request(command, args);
}
