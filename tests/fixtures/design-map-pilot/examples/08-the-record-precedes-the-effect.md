# Example 08: The record precedes the effect

## Source excerpt

Member-run supervisors ended without writing their stop record: the process exited at the last handover, and the log
held no `supervisor-stop`. Four consequences followed from the one missing record: each run settled its full
supervisor allowance (about five dollars against forty cents observed), the program logged a launch-failed retry for
a run that had ended cleanly, the lane idled up to the hang limit after the handover, and the views showed a live
supervisor that was gone. The fix did not add a monitor; it made the ending an event the supervisor writes at the
terminal handover, recovered a missing one in reconciliation from the session's own usage record, and never
substituted zero for an unknown cost.

## Critique

Kind: wrong consequence.

The note lets a supervisor end without writing its own ending (a wrong consequence of an effect with no record): four faults follow from the one missing event, including settling a five-dollar allowance for forty cents of work and a retry for a run that ended cleanly. The ending must be an event the supervisor appends at its terminal handover, and reconciliation must recover a missing one from the session's own usage rather than substitute zero.
