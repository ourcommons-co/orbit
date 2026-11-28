- After the next `orbit update`, a strict routed Claude launch also loads a project or user legacy command
  (`.claude/commands/<name>.md`) that passes the same checks as a skill, and refuses a skill whose files are not the
  ones the session started with: the launch records them in `<assignment>.skills.json` as it starts. Lanes already
  running keep the earlier checks until they relaunch. There is nothing to opt out of.
