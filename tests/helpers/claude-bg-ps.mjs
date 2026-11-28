// A background Claude session's process tree at the `ps` boundary. Claude Code retitles a background session's
// processes: the pid that holds the session record reports `claude bg-spare`, under `claude bg-pty-host` and the
// daemon, whose name is its executable's path and which holds no record of its own.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SPARE = 90002, PTY_HOST = 90003, DAEMON = 90004;

/** Writes <bin>/ps answering `-o ppid=,comm= -p <pid>` for that tree, with `shell` (a real pid) as the session's zsh. */
export function backgroundClaudePs(bin, shell) {
  const rows = [[shell, SPARE, '/bin/zsh'], [SPARE, PTY_HOST, 'claude bg-spare'], [PTY_HOST, DAEMON, 'claude bg-pty-host'],
    [DAEMON, 1, '/fixture/claude-code/2.1.308/claude']];
  writeFileSync(join(bin, 'ps'), `#!/bin/sh
[ "$1" = -o ] && [ "$2" = ppid=,comm= ] && [ "$3" = -p ] || exit 1
case "$4" in
${rows.map(([pid, ppid, comm]) => `  ${pid}) printf '%s\\n' '${ppid} ${comm}' ;;`).join('\n')}
  *) exit 1 ;;
esac
`, { mode: 0o755 });
}
