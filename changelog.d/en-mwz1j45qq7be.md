- `orbit drain` adds `--provider antigravity --profile <id>` with pre-start readiness checks, paid-ceiling holds while
  own runs are live, and `paid-bound` stops when the Google bound or paid ceiling is spent (including HTTP 402). Pass
  another `--provider` to keep existing drain behavior.
