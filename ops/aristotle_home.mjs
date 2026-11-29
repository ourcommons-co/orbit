// Where Aristotle keeps its per-machine state: the neutral directory, qualification receipts, and live records.
import { homedir } from 'node:os';
import { join } from 'node:path';

/** ORBIT_ARISTOTLE_HOME, else ~/.orbit/aristotle. */
export function aristotleHome({ env = process.env, home = env.HOME ?? homedir() } = {}) {
  return env.ORBIT_ARISTOTLE_HOME || join(home, '.orbit', 'aristotle');
}
