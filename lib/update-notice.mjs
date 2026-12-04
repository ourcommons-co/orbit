// Machine notifications from a completed automatic update and the maintenance tick's long-block record.
import { spawnSync } from 'node:child_process';
import { newestVersion } from './versions.mjs';

function git(orbit, env, ...args) {
  const r = spawnSync('git', ['-C', orbit, ...args], { env, encoding: 'utf8', timeout: 5000, maxBuffer: 4 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

// Compiles add whole Markdown bullets to CHANGELOG.md, including wrapped continuation lines.
export function newChangelogBullets(before, after) {
  const bullets = text => text.match(/^- .+(?:\n[ \t]+\S.*)*/gm) ?? [];
  const previous = new Set(bullets(before));
  return bullets(after).filter(line => !previous.has(line)).join('\n');
}

export function transactionNotice({ steps, journal, orbit, env }) {
  if (!journal) return null;
  const version = sha => newestVersion((git(orbit, env, 'tag', '--points-at', sha) ?? '').split('\n')) ?? sha.slice(0, 12);
  const health = steps.find(s => s.step === 'health');
  if (health?.status === 'FAIL') {
    const rollback = steps.find(s => s.step === 'rollback');
    const recovery = rollback?.status === 'set' ? `Rolled back to ${version(journal.rollback)}.` : `Rollback incomplete. ${rollback?.detail ?? ''}`;
    return `Automatic update failed its health check. ${recovery}\n${health.detail}`;
  }
  if (health?.status !== 'ok' || journal.before === journal.target) return null;
  const before = git(orbit, env, 'show', `${journal.before}:CHANGELOG.md`);
  const after = git(orbit, env, 'show', `${journal.target}:CHANGELOG.md`);
  const lines = before === null || after === null ? 'CHANGELOG.md unavailable.' : newChangelogBullets(before, after) || 'No new CHANGELOG.md entries.';
  return `Orbit updated from ${version(journal.before)} to ${version(journal.target)}.\n${lines}`;
}

/** Pass release text as data, including quotes and newlines. Desktop delivery is best effort. */
export function sendUpdateNotice(message, env) {
  const opts = { env, stdio: 'ignore', timeout: 5000, killSignal: 'SIGKILL' };
  message = message.replaceAll('\0', '\uFFFD'); // argv cannot carry NUL from a changelog or diagnostic
  if (process.platform === 'darwin') {
    spawnSync('osascript', ['-e', 'on run argv\n display notification (item 1 of argv) with title "Orbit"\nend run', '--', message], opts);
  } else if (process.platform === 'linux') {
    spawnSync('notify-send', ['--', 'Orbit', message], opts);
  }
}
