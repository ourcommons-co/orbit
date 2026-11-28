// R1 of docs/research/test-reliability.md: a child's environment is built, never inherited. Twelve recorded failures
// came from a test child that inherited the launcher's environment: a chain session's CHAIN_* (the child acted as
// that session, against its lease), a dispatch's ORBIT_MAIN and ORBIT_BASE (the fixture read a foreign project and
// listed no tasks), a Codex launcher's NO_COLOR and CHAIN_PROVIDER (colour and provider fixtures read as the wrong
// kind), CI (a child took the runner's path at home). Every child environment under tests/ comes from here:
// hermeticEnv(extra) starts from KEEP, the allow-list below, copied from this process, then puts the test's own
// values on top. Nothing else of the parent reaches the child, so a test that needs a variable names it. Production
// code keeps reading those variables; only the test's copy is clean. tests/env-isolation.test.mjs refuses a test
// that spreads or copies process.env instead.

/** The parent's variables a child keeps: where to find programs, files and a temporary folder, the locale and clock. */
export const KEEP = Object.freeze([
  'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'TERM', 'TMPDIR', 'TMP', 'TEMP',
  'LANG', 'LANGUAGE', 'LC_ALL', 'LC_CTYPE', 'LC_COLLATE', 'LC_MESSAGES', 'LC_NUMERIC', 'LC_TIME', 'TZ',
  // tests/helpers/ansi-env.mjs sets FORCE_COLOR for its file; the file's shell children keep that colour mode.
  'FORCE_COLOR',
  // The suite's own read audit (tests/helpers/backlog-read-audit.mjs, preloaded by npm test) follows a test into its
  // Node children on these two: the preload in NODE_OPTIONS and the originating test's name. They are the suite's,
  // not a launcher's; the audit itself drops its preload from a child whose env lacks the name.
  'NODE_OPTIONS', 'NODE_V8_COVERAGE', 'ORBIT_BACKLOG_READ_TEST',
]);

/** The inherited names a child never sees, whatever the allow-list says: the record's four families and CI. */
export const BLOCKED = Object.freeze({ prefixes: ['CHAIN_', 'ORBIT_'], names: ['NO_COLOR', 'CHAIN_PROVIDER', 'CI'] });
/** The allow-list's one ORBIT_ name: the suite's read audit, never set by a launcher. */
export const AUDIT_EXCEPTION = 'ORBIT_BACKLOG_READ_TEST';

export const isBlocked = (name) => name !== AUDIT_EXCEPTION &&
  (BLOCKED.names.includes(name) || BLOCKED.prefixes.some((p) => name.startsWith(p)));

/**
 * hermeticEnv(extra): a child's environment, KEEP copied from this process at call time, then extra on top. A value
 * of undefined in extra leaves that name out (spawn skips undefined). Refuses process.env itself as extra: that
 * would put the whole inherited environment back.
 */
export function hermeticEnv(extra = {}) {
  if (extra === process.env) throw new TypeError('hermeticEnv: pass the child\'s own values, not process.env');
  if (extra === null || typeof extra !== 'object' || Array.isArray(extra)) throw new TypeError('hermeticEnv: extra must be a plain object');
  const env = {};
  for (const name of KEEP) if (!isBlocked(name) && process.env[name] !== undefined) env[name] = process.env[name];
  return { ...env, ...extra };
}
