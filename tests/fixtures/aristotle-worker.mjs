import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
const mode = process.argv[2];
console.log(JSON.stringify({ v: mode === 'bad-version' ? 2 : 1, type: 'ready' }));
let index = 0;
for await (const line of createInterface({ input: process.stdin })) {
  const request = JSON.parse(line);
  if (process.argv[3]) appendFileSync(process.argv[3], JSON.stringify({ text: request.text }) + '\n');
  if (mode === 'timeout') continue;
  if (mode === 'crash') process.exit(2);
  if (mode === 'oversize') { console.log('x'.repeat(8000000)); continue; }
  if (mode === 'delayed' && index > 0) await new Promise(r => setTimeout(r, 150));
  const pcm = Buffer.alloc(4800);
  ++index;
  for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(mode === 'silent' ? 0 : index * 1000, i);
  console.log(JSON.stringify({ v: 1, type: 'audio', id: mode === 'wrong-id' ? 'stale' : request.id, text: mode === 'truncated' ? 'lost' : request.text, sampleRate: 24000, pcm: pcm.toString('base64') }));
}
