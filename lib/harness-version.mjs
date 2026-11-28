// The bound every harness `--version` probe shares. macOS checks a newly written executable on its first launch, and
// the check grows with the binary: the harness CLIs are 200 to 350 MB single Mach-O files, and the first run after an
// upgrade took agy 1.5.18 3.4 s (T-MWXIG6T3TR3C), claude 2.1.326 4.3 s and codex 0.171.0 6.2 s (T-MWXLVOODI5VD). A
// shorter bound killed that run and read the build as unknown. Warm, each answers in well under a second, and spawnSync
// returns as soon as the binary does, so the bound costs time only on a binary that never answers.

/** How long a harness `--version` probe may take. */
export const VERSION_TIMEOUT_MS = 15000;

/** Whether a spawnSync result is a probe killed at its bound, rather than one that answered or failed. */
export const versionTimedOut = result => result?.error?.code === 'ETIMEDOUT';

/** What a caller reports for a probe of `command` killed at its bound, `ms` (the shared one unless it had its own). */
export const versionTimeoutDetail = (command, ms = VERSION_TIMEOUT_MS) =>
  `${command} --version did not answer within ${ms / 1000} s, so its build is unknown: run it once by hand (a binary's first run after an upgrade is slow while macOS checks it) and try again`;
