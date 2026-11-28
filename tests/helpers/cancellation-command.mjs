// Hold the fixture's mutating shell command until its parent releases it. Keep
// mutation in sh so inherited ignored SIGINT still exposes backgrounding bugs.
import { existsSync, writeFileSync } from 'node:fs';

const gate = setInterval(() => {
  if (!existsSync(process.env.RELEASE)) return;
  clearInterval(gate);
}, 10);
writeFileSync(process.env.READY, '');
