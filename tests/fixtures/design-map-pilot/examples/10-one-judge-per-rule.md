# Example 10: One judge per rule

## Source excerpt

A program's `ready` command and its `start` command judged the same plans differently. Both used the shared gatherer
and judge for grants, but only the start path read the yolo switch and filtered the block that switch lifts; the
`ready` command did not, so with yolo on it blocked every stage plan outside the standing grant as unauthorised while
`start` would have accepted them. The operator landed an authorisation file beside each of ten plans, one extra
pull-request cycle, before the program could begin. The rule had one judge for grants and a second, partial judge for
the switch.

## Critique

Kind: existing duplicate.

The note adds the yolo switch to the start path only, leaving the ready command to judge the same plans by the old rule (an existing duplicate of the authorisation judge): the two commands disagree on every plan outside the standing grant, costing the operator an extra pull-request cycle per plan. The switch belongs in the one judge both commands call.
