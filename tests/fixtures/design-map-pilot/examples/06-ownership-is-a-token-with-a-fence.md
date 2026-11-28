# Example 06: Ownership is a token with a fence

## Source excerpt

A program's stop was issued when every one of its processes had already ended. The stop recorded the intent and
evaluated the program, but the evaluation's path to terminal required a live run to drain; with none alive and no
waiter installed, nothing ever re-evaluated, and the program sat non-terminal, blocking the next program from starting,
until an operator ran a wake by hand. The holder of the program's state had ended without a successor, and the stop
assumed one existed. The missing piece was a fence on the state's ownership: a stop with no live holder should install
its own waiter or finish the transition itself, rather than leaving a grant nobody holds.

## Critique

Kind: wrong consequence.

The note's stop assumes a live holder will drain the program to terminal (a wrong consequence when the assumption fails): with every process already dead and no waiter installed, nothing re-evaluates and the program stays non-terminal, blocking the next one. A stop that finds no live holder must install its own waiter or finish the transition itself.
