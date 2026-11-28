- After the next `orbit update`, agents count CI recovery reruns apart from repair rounds: a pull request's work gets at
  most two reruns on unchanged code (the second only on new evidence of a transient cause, never a third, and not
  refilled by a new agent or a replacement pull request) beside the unchanged two fix rounds, and a failure with no
  test verdict waits and reruns instead of ending the work (docs/BATCH.md, "CI recovery allowance"). To decline
  further automatic reruns for a piece of work, write `CI recovery: declined` in its task file or in a pull request
  comment.
