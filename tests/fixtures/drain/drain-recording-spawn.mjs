// The real loop (ops/drain.mjs) with one process boundary replaced: what its end would start in the background is
// recorded in spawned.jsonl under the scratch folder and never run, or fails with DRAIN_SPAWN_FAILS as its message.
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { main } from '../../../ops/drain.mjs';

const spawn = (bin, args, { cwd, detached }) => {
  if (process.env.DRAIN_SPAWN_FAILS) throw new Error(process.env.DRAIN_SPAWN_FAILS);
  appendFileSync(join(process.env.DRAIN_STUB, 'spawned.jsonl'), `${JSON.stringify({ bin, args, cwd, detached })}\n`);
  return { on() {}, unref() {} };
};

main(process.argv.slice(2), process.env, { spawn }).then((code) => { process.exitCode = code; });
