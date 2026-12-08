- After the next `orbit update`, fresh launches through Orbit's `claude`, `codex` and `agy` wrappers, `claude --bg`
  task dispatches and Beam (Mirror) tabs in an adopted project reserve a spoken session name before they start, show
  it at launch and in the session's startup context, and bind it to the native conversation (a fresh foreground
  Claude launch now also gets `--session-id` and `-n <name>` unless the operator passed their own); the new
  `session-name` Claude hook joins it at SessionStart. `orbit session register` names a hand-started conversation
  explicitly. Set `ORBIT_NO_SESSION_NAME=1` to launch unnamed, as before.
