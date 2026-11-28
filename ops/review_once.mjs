#!/usr/bin/env node
// Legacy name for Socrates; both entry points run the same read-only, one-turn protocol.
export * from './socrates.mjs';
import { isMain } from '../lib/is-main.mjs';
import { main } from './socrates.mjs';

if (isMain(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
