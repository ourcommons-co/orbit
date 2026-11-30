"""R5: the Python counterpart of probe.mjs's readPs and exited."""
import json
import os
import re
import subprocess


COUNT_FIELDS = {'pid', 'ppid', 'pgid', 'uid', 'sess', 'tpgid'}


def _row(line, fields):
    # The last field keeps its spaces (args, command, lstart).
    values = line.strip().split(None, len(fields) - 1)
    if len(values) != len(fields):
        return None
    row = dict(zip(fields, values))
    if any(field in COUNT_FIELDS and not re.fullmatch(r'[0-9]+', value)
           for field, value in row.items()):
        return None
    return row


def read_ps(pids, *, fields=('pid',), env=None, executable='ps', timeout=2):
    """Return state (alive/dead/unknown), parsed rows, detail and the query PID.

    Like readPs: alive needs exit 0 and complete rows; dead needs a PID selection,
    exit 1 and no output on either stream. Everything else is unknown. The query
    PID lets a full census exclude ps itself without treating its exit as churn.
    Cleanup callers select /bin/ps to bypass deliberately empty fixture stubs.
    timed_out identifies a killed/reaped query for callers with a retry budget;
    its state remains unknown, never dead.
    """
    if not fields:
        raise ValueError('ps needs at least one field')
    selected = [] if pids is None else list(pids) if isinstance(pids, (list, tuple)) else [pids]
    args = [executable, '-ww', '-o', ','.join(field + '=' for field in fields)]
    args += ['-p', ','.join(map(str, selected))] if selected else ['-A']
    # env-allow: Python fixtures already receive the environment built by their Node owner
    byte_env = {**(os.environ if env is None else env), 'LC_ALL': 'C'}
    stdout, stderr, status, query_pid, error = '', '', None, None, None
    timed_out = False
    try:
        with subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                              text=True, encoding='utf-8', errors='replace', env=byte_env) as query:
            query_pid = query.pid
            try:
                stdout, stderr = query.communicate(timeout=timeout)
            except subprocess.TimeoutExpired as exc:
                timed_out = True
                query.kill()
                stdout, stderr = query.communicate()
                error = str(exc)
            status = query.returncode
    except OSError as exc:
        error = str(exc)
    detail = json.dumps(dict(args=args, status=status, error=error, stdout=stdout, stderr=stderr))
    rows = [_row(line, fields) for line in stdout.splitlines() if line.strip()]
    state = 'unknown'
    if error is None and status == 0 and rows and all(row is not None for row in rows):
        state = 'alive'
    elif error is None and status == 1 and selected and not stdout and not stderr:
        state = 'dead'
    return dict(state=state, rows=rows if state == 'alive' else [], detail=detail, query_pid=query_pid, timed_out=timed_out)


def exited(pid, **options):
    """A zombie has ended; an unknown reading fails loudly, never proves exit."""
    reading = read_ps(pid, fields=('stat',), **options)
    if reading['state'] == 'dead':
        return True
    if reading['state'] == 'alive':
        return reading['rows'][0]['stat'].startswith('Z')
    raise RuntimeError(f"ps reading for pid {pid} is unknown, not dead or alive: {reading['detail']}")
