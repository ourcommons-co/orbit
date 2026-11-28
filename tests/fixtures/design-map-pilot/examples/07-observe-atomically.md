# Example 07: Observe atomically

## Source excerpt

A program's reconciliation read a snapshot of a run's log and then, in a separate step, checked whether the run's
supervisor process was alive. A fast supervisor could write its stop record and exit between the two reads. The
reconciler then held a stale snapshot without the stop and a dead pid, and recorded "supervisor gone" as the fault,
losing the real reason the run ended; independently, the lane could admit a replacement run before the first run's
ending was recorded, and the replacement could complete the program instead of applying the retry. Both were
check-then-act races between a log read and a process observation. The fix observed the log and the pid together
under one lock and recorded the ending before admitting anything.

## Critique

Kind: wrong consequence.

The note reads the run log and then checks the supervisor's pid as two separate observations (a check-then-act race with a wrong consequence): a fast supervisor can write its stop and exit between them, so the reconciler records a fault that did not happen and may admit a replacement before the ending is recorded. Observe the log and the pid together under the lock and record the ending before admitting anything.
