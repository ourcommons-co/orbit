// Teardown must never turn an empty file into kill(0), which signals the runner's entire process group.
// Writers still publish by rename: a nonempty prefix of a PID is indistinguishable from another valid PID.
import { readParsed } from './probe.mjs';

export function readPidFile(file) {
  return readParsed(file, text => {
    const value = text.trim();
    if (!/^\d+$/.test(value)) return null;
    const pid = Number(value);
    return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
  });
}
