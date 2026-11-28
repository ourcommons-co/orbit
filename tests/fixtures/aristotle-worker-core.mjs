// Stand in only for the native model; exercise the worker's production framing and synthesis core.
import { serve } from '../../workers/aristotle-kokoro/core.mjs';
serve({
  input: process.stdin,
  send: value => process.stdout.write(JSON.stringify(value) + '\n'),
  close: code => process.exit(code),
  engine: { generate: async () => { await new Promise(r => setTimeout(r, 20)); return new Float32Array([0.2, -0.2]); } },
});
