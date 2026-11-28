# Example 03: Register every writer before it runs

## Source excerpt

A brainstorm session was given a backlog worktree to mint tasks into, locked with a reason naming the brainstorm. Six
minutes later a supervisor in another program ran the routine clean-up between units; the clean-up judged the worktree
by its contents (no commits, no files, no process running inside it) and by the lock's prefix (a brainstorm lock was
not kept as locked), found nothing to keep, and removed it. The session was live in a shared space outside the
worktree, with a brief still naming the folder as its only writable path; it fell back to drafting its tasks into its
notes for a later mint. The registry existed (the live-agent probe knew the session's name and the note knew the
folder) but teardown did not consult it.

## Critique

Kind: wrong consequence.

The note's clean-up rule judges a folder by what it contains and reasons that an untouched folder is abandoned (a wrong consequence): a live session that has not yet written is exactly the owner that looks abandoned. Ownership was recorded (the live-agent probe knew the session, the note named the folder) and the clean-up should consult that record and keep the folder while its owner is live.
