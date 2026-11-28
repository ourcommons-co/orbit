import { readFileSync, appendFileSync, existsSync } from 'node:fs';
const [log, file] = process.argv.slice(2);
const wav = readFileSync(file);
appendFileSync(log, JSON.stringify({ event: 'start', sample: wav.readInt16LE(44), pid: process.pid }) + '\n');
while (existsSync(`${log}.hold`)) await new Promise(r => setTimeout(r, 10));
await new Promise(r => setTimeout(r, 100));
appendFileSync(log, JSON.stringify({ event: 'end' }) + '\n');
