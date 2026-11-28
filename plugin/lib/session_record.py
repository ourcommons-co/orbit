"""Private, serialised session records with credential redaction before truncation."""
import fcntl
import json
import os
import re


def redact_prompt(text):
    text = str(text or '')
    text = re.sub(r'(?i)\b(?:sk-[\w-]+|gh[pousr]_[\w]+|github_pat_[\w]+|xox[baprs]-[\w-]+)\b', '[redacted]', text)
    text = re.sub(r'(?i)(\b(?:password|passwd|secret|token|api[_-]?key|authorization)\s*[:=]\s*)(?:"[^"\n]*"|\'[^\'\n]*\'|[^\s,;]+)', r'\1[redacted]', text)
    text = re.sub(r'(?i)\bbearer\s+[^\s,;]+', 'Bearer [redacted]', text)
    text = re.sub(r'(https?://)[^\s/@]+:[^\s/@]+@', r'\1[redacted]@', text)
    return text[:200]


def append_record(file, record):
    launch = os.environ.get('ORBIT_ROUTER_INTERACTIVE_LAUNCH', '')
    if re.fullmatch(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', launch):
        record['router_launch'] = launch
    record['first_prompt'] = redact_prompt(record.get('first_prompt'))
    os.makedirs(os.path.dirname(file), mode=0o700, exist_ok=True)
    fd = os.open(file, os.O_WRONLY | os.O_APPEND | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        os.fchmod(fd, 0o600)
        data = (json.dumps(record, ensure_ascii=False) + '\n').encode('utf-8')
        while data:
            data = data[os.write(fd, data):]
    finally:
        os.close(fd)
