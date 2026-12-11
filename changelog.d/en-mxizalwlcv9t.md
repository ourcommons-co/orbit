- After the next `orbit update`, Orbit has a cloud mode for cloud Claude Code sessions (`CLAUDE_CODE_REMOTE=true`,
  docs/CLOUD.md). There, `orbit` refuses the commands that need your machine (dispatch, drain, BATCH, land, deck,
  update, wt) with the reason; the plugin runs adopted repositories' own PreToolUse hooks in project cloud threads,
  where Claude Code does not, and starts each repository's new `cloud.setup` command at session start; `orbit status`
  reads pull requests through REST when GraphQL is refused; and `orbit cloud doctor|setup|setup-script` is new.
  Nothing changes outside a cloud session. Opt out with `ORBIT_CLOUD=0`, or `ORBIT_CLOUD_PROJECT_HOOKS=0` for the
  bridge alone.
