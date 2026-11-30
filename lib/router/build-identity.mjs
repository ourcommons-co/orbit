import { plainData } from '../durable-plan.mjs';

/** Version command framing is a terminal LF; all other identity text must survive unchanged or be refused. */
export function buildIdentity(stdout, harness) {
  if (typeof stdout !== 'string') throw new Error(`builds.${harness}: build unknown`);
  const build = stdout.replace(/\n+$/, '');
  plainData({ builds: { [harness]: build } });
  if (!build.trim()) throw new Error(`builds.${harness}: build unknown`);
  return build;
}
