# Example 02: Every concurrent actor owns a namespace

## Source excerpt

A unit's agent merged its pull request and fetched the moved branch from its worktree; at the same moment the
supervisor launched the next unit, whose launcher pulled the same branch in the main checkout. Both wrote into one
object store: the launcher's pull read the remote ref, the agent's fetch moved it, and the pull failed to lock the
ref it had just read. The launch was reported as failed, the run ended, and the program spent a retry on a collision
that recurs by chance at every unit boundary. The fix was a lock around every fetch into the shared store, a retry on
git's transient lock error, and a fast-forward merge in place of the pull.

## Critique

Kind: missed alternative.

The note treats the shared object store as if only one process fetched into it at a time (a missed alternative): the launcher's pull and the agent's post-merge fetch overlap at every unit boundary, so the ref-lock failure recurs by chance. The alternatives it did not weigh are a lock around every fetch into the shared store, a retry on git's transient lock error, and a fast-forward merge in place of a pull that reads a movable fetch head.
