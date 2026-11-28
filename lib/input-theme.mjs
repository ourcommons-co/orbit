// One install/update implementation. No terminal/client processes; --check only reads.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import TOML from '@iarna/toml';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { isMain } from './is-main.mjs';

export const THEME = 'orbit-input';
const read = file => {
  try { return readFileSync(file, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return ''; throw e; }
};

/** Preserve all unrelated TOML bytes. Refuse unusual spellings rather than add duplicate keys. */
export function codexTheme(text) {
  const before = TOML.parse(text);
  if (before.tui?.theme === THEME) return text;
  if (before.tui !== undefined && (!before.tui || typeof before.tui !== 'object' || Array.isArray(before.tui))) {
    throw new Error('tui must be a table; select orbit-input with /theme');
  }
  const expected = { ...before, tui: { ...before.tui, theme: THEME } };
  const lines = text.split('\n');
  let table = '', section = -1, changed = false;
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i].match(/^\s*\[([^\]]+)\]\s*(?:#.*)?$/);
    if (header) { table = header[1].trim(); if (table === 'tui') section = i; }
    const key = table === 'tui' ? 'theme' : table === '' ? 'tui\\.theme' : null;
    if (!key) continue;
    const assignment = new RegExp(`^(\\s*${key}\\s*=\\s*)(?:"[^"\\n]*"|'[^'\\n]*')(\\s*(?:#.*)?)$`);
    if (assignment.test(lines[i])) {
      lines[i] = lines[i].replace(assignment, (_, start, end) => `${start}"${THEME}"${end}`);
      changed = true;
    }
  }
  let next;
  if (changed) next = lines.join('\n');
  else if (section >= 0) { lines.splice(section + 1, 0, `theme = "${THEME}"`); next = lines.join('\n'); }
  else next = `tui.theme = "${THEME}"\n${text}`;
  // Also catches multiline strings that resemble table headings, quoted keys, inline tables, and duplicates.
  try { if (isDeepStrictEqual(TOML.parse(next), expected)) return next; } catch { /* report the safe manual path */ }
  throw new Error('cannot preserve this tui.theme syntax; select orbit-input with /theme');
}

/** Update only the two ANSI slots; retain the rest of the operator's Ghostty config and local overrides. */
export function ghosttyPalette(text) {
  let next = text;
  for (const [slot, hex] of [[1, '#ff9e64'], [9, '#e0af68']]) {
    const setting = `palette = ${slot}=${hex}`;
    const pattern = new RegExp(`^[ \\t]*palette[ \\t]*=[ \\t]*${slot}[ \\t]*=.*$`, 'gm');
    if (pattern.test(next)) next = next.replace(pattern, setting);
    else {
      const local = next.search(/^config-file\s*=\s*\?local\.ghostty\s*$/m);
      next = local >= 0 ? next.slice(0, local) + `${setting}\n` + next.slice(local)
        : `${next}${next && !next.endsWith('\n') ? '\n' : ''}${setting}\n`;
    }
  }
  return next;
}

export function inputThemeSteps({ check = false, home = homedir(), env = process.env } = {}) {
  if (env.ORBIT_INPUT_THEME === 'off') return [{ status: 'ok', step: 'input-theme', detail: 'skipped (ORBIT_INPUT_THEME=off): keep the operator’s palette and themes' }];
  const codex = env.CODEX_HOME || join(home, '.codex');
  const ghostty = join(env.XDG_CONFIG_HOME || join(home, '.config'), 'ghostty', 'config.ghostty');
  const files = [
    ['codex-theme', join(codex, 'themes', `${THEME}.tmTheme`), () => readFileSync(new URL(`../codex/${THEME}.tmTheme`, import.meta.url), 'utf8')],
    ['codex-theme', join(codex, 'config.toml'), codexTheme],
    ['input-palette', ghostty, ghosttyPalette],
  ];
  return files.map(([step, file, transform]) => {
    const label = file.startsWith(`${home}/`) ? `~/${file.slice(home.length + 1)}` : file;
    try {
      const before = read(file), after = transform(before);
      if (before === after) return { status: 'ok', step, detail: `${label} is current` };
      if (check) return { status: 'would', step, detail: `apply input-only red to ${label}` };
      // Keep the original preference once; repeat updates never replace the recovery copy.
      if (before && !existsSync(`${file}.orbit-before-input-theme`)) writeAtomic(`${file}.orbit-before-input-theme`, before);
      writeAtomic(file, after);
      return { status: 'set', step, detail: `applied input-only red to ${label}` };
    } catch (e) {
      // Do not echo parser messages: settings may contain credentials.
      return { status: 'FAIL', step, detail: `could not apply input-only red to ${label}; file left unchanged (check its syntax and permissions, or set ORBIT_INPUT_THEME=off)` };
    }
  });
}

if (isMain(import.meta.url)) {
  const steps = inputThemeSteps({ check: process.argv.includes('--check') });
  for (const { status, step, detail } of steps) process.stdout.write(`${status}\t${step}\t${detail}\n`);
  process.exitCode = steps.some(s => s.status === 'FAIL') ? 1 : 0;
}
