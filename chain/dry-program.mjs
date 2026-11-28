#!/usr/bin/env node
// A boundary launch probe: observe and record the action without running a model or doing unit work.
import { queryProgram } from './program.mjs';
const id = process.argv[2];
try {
  const decision = await queryProgram(id, { write: true });
  console.log(JSON.stringify({ dry_run: true, program: id, would_do: decision }));
} catch (e) { console.error(e.message); process.exitCode = 1; }
