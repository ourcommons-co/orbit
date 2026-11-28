// Render generated configuration as data, never as shell or TOML syntax.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeAtomic } from '../plugin/lib/state.mjs';
export function renderZsh(text, root) {
  if (/[\r\n\0]/.test(root)) throw new Error('checkout path contains a line break or NUL');
  return text.replaceAll('__ORBIT__', () => root.replace(/[\\"$`]/g, '\\$&'));
}
export function renderCodex(text, home) {
  return text.replaceAll('__HOME__', () => JSON.stringify(home).slice(1, -1));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, file, value] = process.argv.slice(2);
  if (cmd === 'atomic-stdin') writeAtomic(file, readFileSync(0));
  else if (cmd === 'zsh') process.stdout.write(renderZsh(readFileSync(file, 'utf8'), value));
  else if (cmd === 'codex') writeAtomic(file, renderCodex(readFileSync(value, 'utf8'), process.env.HOME));
  else throw new Error('unknown template operation');
}
