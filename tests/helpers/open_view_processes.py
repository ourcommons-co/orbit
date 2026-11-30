"""Own every process group in a fixture PTY session, including fzf reloads."""
import os
import pty
import signal
import subprocess  # Kept as the executable boundary used by teardown fault-injection tests.
import sys
import time
from ps_probe import read_ps  # Shared LC_ALL=C, alive/dead/unknown reading.


def fork(registry_env='OPEN_VIEW_SESSIONS'):
    pid, fd = pty.fork()
    if pid == 0:
        # Register from the child after setsid, before it can start any writers.
        # The registry outlives the driver, including its outer spawnSync timeout.
        registry = os.environ.get(registry_env)
        if registry:
            with open(registry, 'a') as record:
                record.write(str(os.getsid(0)) + '\n')
    return pid, fd


def snapshot(*, deadline=None):
    # A query can lose its scheduling window while teardown still has budget.
    # Retry only timeouts, never interpret their unknown state as absence. Each
    # retry is a fresh census and is bounded by the caller's original deadline.
    detail = 'teardown deadline exhausted before a process query'
    while True:
        remaining = 2 if deadline is None else deadline - time.monotonic()
        if remaining <= 0:
            raise RuntimeError(f"process snapshot is unknown: {detail}")
        # Record ps's PID: it is in its own output but exits before getsid can run.
        reading = read_ps(None, fields=('pid', 'uid', 'stat', 'pgid', 'tty'),
                          executable='/bin/ps', timeout=min(2, remaining))
        if reading['state'] == 'alive':
            return '\n'.join(' '.join(row.values()) for row in reading['rows']), reading['query_pid']
        detail = reading['detail']
        if not reading['timed_out'] or deadline is None:
            raise RuntimeError(f"process snapshot is unknown: {detail}")


def members(sessions, *, deadline=None):
    # Use the real ps, never the fixture's deliberately empty ps stub. getsid is
    # portable; macOS ps's "sess" column is a kernel address, not the session ID.
    def check_deadline():
        if deadline is not None and time.monotonic() >= deadline:
            raise RuntimeError('ownership census exceeded teardown deadline; ownership is unknown')

    rows, query_pid = snapshot(deadline=deadline)
    found, group_sessions, terminal_sessions = [], {}, {}
    uncertain_groups, vanished = set(), []
    for row in rows.splitlines():
        check_deadline()
        pid, uid, state, snapshot_group, terminal = row.split()
        pid, uid, snapshot_group = int(pid), int(uid), int(snapshot_group)
        if uid != os.getuid() or pid == query_pid:
            continue
        try:
            sid = os.getsid(pid)
            check_deadline()
            group = os.getpgid(pid)
            check_deadline()
            if group == snapshot_group:
                group_sessions[group] = sid
                # setsid also moves a process to a new group, so an unmoved row
                # is still in the session that owns its snapshot terminal.
                if terminal.strip('?-'):
                    terminal_sessions.setdefault(terminal, set()).add(sid)
            else:
                # A process that moved groups may also have forked in the old
                # group. Its current session cannot classify that snapshot row.
                uncertain_groups.add(snapshot_group)
            if sid in sessions:
                found.append((pid, group))
        except ProcessLookupError:
            # It may have forked after ps took its snapshot, then exited before
            # getsid. Its new child is absent from this scan, so retry it.
            # An already-zombie snapshot row cannot fork a new writer. macOS
            # reports ESRCH for such rows even while their parent holds the reap.
            if not state.startswith('Z'):
                vanished.append((pid, state, snapshot_group, terminal))

    def may_be_owned(pid, state, snapshot_group, terminal):
        # A session leader's session ID is its own PID. Every member of a
        # process group shares a session, and a terminal controls one session,
        # so a surviving peer in either names it. Unclassified rows stay owned.
        if 's' in state:
            return pid in sessions
        if snapshot_group in group_sessions:
            return group_sessions[snapshot_group] in sessions
        named = terminal_sessions.get(terminal, set())
        return len(named) != 1 or not named.isdisjoint(sessions)

    # Resolve vanished rows only after inspecting all peers, so row order cannot
    # affect the proof. Unrelated churn is harmless once its session is proven
    # foreign; an owned or unclassified row still needs a fresh fork scan.
    raced = (any(group not in group_sessions or group_sessions[group] in sessions
                 for group in uncertain_groups)
             or any(may_be_owned(*row) for row in vanished))
    # Even verified absence needs a complete census within the caller's budget.
    check_deadline()
    return found, raced


def end_sessions(registry):
    try:
        with open(registry) as record:
            sessions = {int(line) for line in record}
    except FileNotFoundError:
        return  # No PTY was started by this fixture.
    assert all(sid > 1 and sid != os.getsid(0) for sid in sessions), 'invalid owned PTY session'
    deadline = time.monotonic() + 5
    while True:
        owned, raced = members(sessions, deadline=deadline)
        if not owned and not raced:
            return
        assert time.monotonic() < deadline, f'owned PTY processes survived teardown: {owned}'
        for pgid in {group for _, group in owned}:
            try:
                # Recheck session membership before signalling a recorded group.
                if any(group == pgid for _, group in members(sessions, deadline=deadline)[0]):
                    os.killpg(pgid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                # ESRCH is an exit race; macOS can report EPERM while reaping.
                # Neither counts as absence: the next observation must prove it.
                pass
        time.sleep(0.01)


if __name__ == '__main__':
    end_sessions(sys.argv[1])
