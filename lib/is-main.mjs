import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Resolve symlink CLI entries, but treat stdin and unresolvable paths as imports.
export function isMain(moduleURL) {
  try {
    return Boolean(process.argv[1]) && fileURLToPath(moduleURL) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}
