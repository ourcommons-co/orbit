# Example 05: Probes have three values

## Source excerpt

A program's workflow cancelled the previous push's CI run on the shared branch whenever a newer push arrived, and
under a program a boundary's small pull request lands minutes after every unit's. The next unit's gate found the
cancelled run on the tip it had fetched, read "not green" as red, and stopped the run; the program then waited out a
thirty-minute retry. The run had been cancelled, not failed, and the newer run on the moved tip was green. Two fixes
followed: the workflow keeps every run on the shared branch, and the gate's text says what a cancelled run means.

## Critique

Kind: false premise.

The note reads a cancelled run as not green and therefore red (a false premise about what the probe says): cancellation is the absence of a verdict, not a failure, and under a program a newer push cancels the previous run at every unit. The gate needs a third branch, fetch the moved tip or wait for a re-run, and the workflow should keep every run on the shared branch.
