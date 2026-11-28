#!/usr/bin/env node
// orbit gates check (docs/GATES.md): one known-answer request per configured System One backend. Exit 0 only when every
// enabled backend is ok, 1 when one is not, 2 when the command could not run.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadProject } from '../plugin/lib/config.mjs';
import { allOk, rowLine, runGatesCheck } from '../lib/gates/check.mjs';
import { gatesBackends } from '../lib/gates/systemone-client.mjs';

const USAGE = 'usage: orbit gates check [--json] [--timeout-ms <n>]';

export async function main(argv, env = process.env) {
  let values, positionals;
  try { ({ values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { json: { type: 'boolean' }, 'timeout-ms': { type: 'string' } } })); }
  catch (error) { process.stderr.write(`orbit gates: ${error.message}\n${USAGE}\n`); return 2; }
  const timeoutMs = values['timeout-ms'] === undefined ? null : Number(values['timeout-ms']);
  if (positionals.join(' ') !== 'check' || (timeoutMs !== null && !(Number.isSafeInteger(timeoutMs) && timeoutMs > 0))) { process.stderr.write(`${USAGE}\n`); return 2; }
  let project;
  try { project = loadProject(process.cwd()); } catch (error) { process.stderr.write(`orbit gates: ${error.message}\n`); return 2; }
  const rows = await runGatesCheck(gatesBackends(project), { env, timeoutMs });
  const ok = allOk(rows);
  if (values.json) process.stdout.write(`${JSON.stringify({ ok, backends: rows }, null, 2)}\n`);
  else process.stdout.write(rows.length ? `${rows.map(rowLine).join('\n')}\n` : 'no System One backend configured (gates.backends, designMap.rerank.jev; docs/GATES.md): nothing sent\n');
  return ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
