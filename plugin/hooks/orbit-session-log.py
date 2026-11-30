#!/usr/bin/env python3
"""orbit-session-log.py: Claude Code Stop hook (the Orbit plugin).

Appends ONE JSON line per Stop event to ~/.claude/logs/orbit-sessions.jsonl:
  engine, session_id, start, end, cwd, branch, first_prompt (<=200 chars),
  turns, tool_calls, tokens {input, output, cache_read, cache_create}.

Everything is derived from the hook payload (session_id, cwd, transcript_path)
and the session transcript JSONL. Nothing regexes tool_input (a command string
that merely mentions a word is not that event). A session emits one line per
Stop; the roll-up (orbit sessions) collapses by session_id (min start, max end,
last turn/tool/token counts). Append-only. Never blocks: every failure exits 0
silently.
"""
import hashlib, json, os, sys, subprocess, datetime
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "lib"))
from session_record import append_record, redact_prompt

LOG_DIR = os.path.expanduser('~/.claude/logs')
LOG = os.path.join(LOG_DIR, 'orbit-sessions.jsonl')
STATE_DIR = os.path.join(LOG_DIR, 'orbit-session-state')
TOKEN_KEYS = ('input', 'output', 'cache_read', 'cache_create')


def sidecar_path(sid):
    if not sid:
        return None
    digest = hashlib.sha256(sid.encode('utf-8')).hexdigest()[:32]
    return os.path.join(STATE_DIR, f'{digest}.json')


HEAD_FINGERPRINT_BYTES = 512


def file_head_sha(path, length):
    if not length:
        return ''
    try:
        with open(path, 'rb') as fh:
            data = fh.read(length)
        if len(data) != length:
            return None
        return hashlib.sha256(data).hexdigest()
    except Exception:
        return None


def load_sidecar(path, st, tp):
    if not path:
        return None
    try:
        with open(path, 'r', encoding='utf-8') as fh:
            state = json.load(fh)
    except Exception:
        return None
    if not isinstance(state, dict):
        return None
    offset = state.get('offset')
    head_len = state.get('head_len')
    head_sha = state.get('head_sha')
    if (state.get('inode') != st.st_ino
            or not isinstance(offset, int) or offset < 0 or offset > st.st_size
            or not isinstance(head_len, int) or head_len < 0 or head_len > st.st_size
            or not isinstance(head_sha, str)
            or file_head_sha(tp, head_len) != head_sha
            or not isinstance(state.get('turns'), int)
            or not isinstance(state.get('tool_calls'), int)
            or not isinstance(state.get('tokens'), dict)):
        return None
    return state


def save_sidecar(path, state):
    if not path:
        return
    try:
        os.makedirs(STATE_DIR, mode=0o700, exist_ok=True)
        tmp = f'{path}.{os.getpid()}.tmp'
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o600)
        try:
            os.fchmod(fd, 0o600)
            data = json.dumps(state, ensure_ascii=False).encode('utf-8')
            while data:
                data = data[os.write(fd, data):]
        finally:
            os.close(fd)
        os.replace(tmp, path)
    except Exception:
        pass


def main():
    try:
        payload = json.load(sys.stdin)
    except Exception:
        return
    if not isinstance(payload, dict):
        return
    sid = payload.get('session_id') or ''
    cwd = payload.get('cwd') or os.getcwd()
    tp = payload.get('transcript_path') or ''
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    rec = {'engine': 'claude-code', 'session_id': sid, 'start': None, 'end': now,
           'cwd': cwd, 'branch': None, 'first_prompt': None, 'turns': 0,
           'tool_calls': 0, 'tokens': {'input': 0, 'output': 0, 'cache_read': 0, 'cache_create': 0}}
    try:
        rec['branch'] = subprocess.run(['git', '-C', cwd, 'rev-parse', '--abbrev-ref', 'HEAD'],
                                       capture_output=True, text=True, timeout=5).stdout.strip() or None
    except Exception:
        pass
    if tp and os.path.exists(tp):
        st = os.stat(tp)
        spath = sidecar_path(sid)
        state = load_sidecar(spath, st, tp)
        if state is not None:
            offset = state['offset']
            first_ts = state.get('first_ts')
            rec['first_prompt'] = state.get('first_prompt')
            rec['turns'] = state['turns']
            rec['tool_calls'] = state['tool_calls']
            rec['tokens'] = {k: int(state['tokens'].get(k) or 0) for k in TOKEN_KEYS}
            if rec['branch'] is None and state.get('branch'):
                rec['branch'] = state['branch']
        else:
            offset = 0
            first_ts = None
        new_offset = offset
        with open(tp, 'rb') as fh:
            if offset:
                fh.seek(offset)
            while True:
                raw = fh.readline()
                if not raw:
                    break
                line = raw.decode('utf-8', errors='replace')
                try:
                    d = json.loads(line)
                except Exception:
                    if raw.endswith(b'\n'):
                        new_offset = fh.tell()
                    continue
                new_offset = fh.tell()
                if not isinstance(d, dict):
                    continue
                ts = d.get('timestamp')
                if ts and (first_ts is None or ts < first_ts):
                    first_ts = ts
                if rec['branch'] is None and d.get('gitBranch'):
                    rec['branch'] = d['gitBranch']
                t = d.get('type'); m = d.get('message') if isinstance(d.get('message'), dict) else None
                if t == 'user' and m:
                    c = m.get('content')
                    text = None
                    if isinstance(c, str):
                        text = c
                    elif isinstance(c, list):
                        parts = [b.get('text', '') for b in c if isinstance(b, dict) and b.get('type') == 'text']
                        if parts and not any(isinstance(b, dict) and b.get('type') == 'tool_result' for b in c):
                            text = '\n'.join(parts)
                    if text and not d.get('isMeta') and rec['first_prompt'] is None:
                        s = text.strip()
                        if not s.startswith('<') and not s.startswith('[Request interrupted'):
                            rec['first_prompt'] = s
                elif t == 'assistant' and m:
                    rec['turns'] += 1
                    c = m.get('content')
                    if isinstance(c, list):
                        rec['tool_calls'] += sum(1 for b in c if isinstance(b, dict) and b.get('type') == 'tool_use')
                    u = m.get('usage') or {}
                    rec['tokens']['input'] += int(u.get('input_tokens') or 0)
                    rec['tokens']['output'] += int(u.get('output_tokens') or 0)
                    rec['tokens']['cache_read'] += int(u.get('cache_read_input_tokens') or 0)
                    rec['tokens']['cache_create'] += int(u.get('cache_creation_input_tokens') or 0)
        rec['start'] = first_ts
        head_len = min(new_offset, HEAD_FINGERPRINT_BYTES)
        head_sha = file_head_sha(tp, head_len)
        if head_sha is not None:
            save_sidecar(spath, {
                'inode': st.st_ino,
                'offset': new_offset,
                'head_len': head_len,
                'head_sha': head_sha,
                'turns': rec['turns'],
                'tool_calls': rec['tool_calls'],
                'tokens': rec['tokens'],
                'first_prompt': redact_prompt(rec['first_prompt']) if rec['first_prompt'] is not None else None,
                'first_ts': first_ts,
                'branch': rec['branch'],
            })
    append_record(LOG, rec)

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print("session log unavailable: " + type(error).__name__, file=sys.stderr)
    sys.exit(0)
