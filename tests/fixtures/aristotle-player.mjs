import { readFileSync, appendFileSync, existsSync } from 'node:fs';
import { testOwner, exitWithTestOwner } from '../helpers/test-owner.mjs';
// A killed test cannot release its hold file or run its cleanup hooks. Bound the
// fixture independently, even when the owner probe becomes unreadable.
const owner = process.env.TEST_ARISTOTLE_PLAYER_OWNER
  ? JSON.parse(process.env.TEST_ARISTOTLE_PLAYER_OWNER) : testOwner(process.ppid);
exitWithTestOwner(owner, { maxMs: 8000 });
const [log, file] = process.argv.slice(2);
const wav = readFileSync(file);
appendFileSync(log, JSON.stringify({ event: 'start', sample: wav.readInt16LE(44), pid: process.pid }) + '\n');
while (existsSync(`${log}.hold`)) await new Promise(r => setTimeout(r, 10));
await new Promise(r => setTimeout(r, 100));
appendFileSync(log, JSON.stringify({ event: 'end' }) + '\n');
