// A complete executable fixture for update's fresh-process health checks.
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const root = join(import.meta.dirname, '../..');
export function copyUpdateRuntime(destination) {
  mkdirSync(destination, { recursive: true });
  for (const name of ['bin', 'codex', 'lib', 'ops', 'chain', 'plugin', 'templates', 'package.json', 'package-lock.json', 'node_modules']) {
    cpSync(join(root, name), join(destination, name), { recursive: true });
  }
}
