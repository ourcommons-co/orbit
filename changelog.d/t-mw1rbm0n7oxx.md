- After the next `orbit update`, REFRESH offers a BLOCKED row for unblocking only when every dependency is DONE
  and its `blocked_reason` is empty or names one of those dependencies; a reason waiting on anything else (a CI
  run, a decision) lists the row under unjudged instead. There is no opt-out for this read-only pile.
