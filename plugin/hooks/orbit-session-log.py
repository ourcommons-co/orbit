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
import json, os, sys, subprocess, datetime
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "lib"))
from session_record import append_record

LOG = os.path.expanduser('~/.claude/logs/orbit-sessions.jsonl')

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
        first_ts = None
        with open(tp, 'r', encoding='utf-8', errors='replace') as fh:
            for line in fh:
                try:
                    d = json.loads(line)
                except Exception:
                    continue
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
    append_record(LOG, rec)

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print("session log unavailable: " + type(error).__name__, file=sys.stderr)
    sys.exit(0)
