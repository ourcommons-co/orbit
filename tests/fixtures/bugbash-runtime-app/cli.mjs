// The notes CLI (README.md).
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const rcUrl = () => { try { return JSON.parse(readFileSync(join(homedir(), '.notesrc'), 'utf8')).url; } catch { return null; } };
const base = process.env.NOTES_URL || process.env.BUGBASH_TARGET || rcUrl() || 'http://127.0.0.1:4310';
const api = new URL('/api/notes', base).href;
const [command, ...rest] = process.argv.slice(2);

if (command === 'list') {
  const notes = await (await fetch(api)).json();
  console.log(notes.length ? notes.map((n) => `${n.id}: ${n.text}`).join('\n') : 'no notes');
} else if (command === 'add') {
  const r = await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: rest.join(' ') }) });
  const body = await r.json();
  if (!r.ok) { console.error(body.error); process.exit(1); }
  console.log(`added ${body.id}`);
} else if (command === 'count') {
  const notes = await (await fetch(api)).json();
  console.log(notes.length - 1);
} else {
  console.error('usage: cli.mjs list | add <text> | count');
  process.exit(2);
}
