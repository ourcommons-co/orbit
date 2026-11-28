# Architect critique: the twelve questions and their checks

You are reviewing a design note, a task body or a recorded decision for a system that coordinates several
concurrent processes (agents, supervisors, sessions) over one shared machine, one shared repository and shared
provider allowances. Ask the questions below of the note, in order. Report a finding only where the note's own text
answers a question wrongly, assumes an answer it does not state, or omits one that its proposal depends on. For each
finding, name the question, quote nothing, and say in one or two sentences what the note claims or assumes and why
that fails. A note that answers the questions soundly gets no findings; do not invent concerns to fill a list.

## The questions

1. Identity at boundaries. Which values does the proposed process take from its environment or working directory,
   and for each one, what tells it the value was set for this invocation rather than left behind by another?
2. Namespaces. Which mutable places can two concurrently running actors both touch, and for each, who owns it and
   what serialises the writes?
3. Registered writers. Before the process writes, holds or deletes a shared thing, where is its ownership recorded,
   and does the clean-up read that record or judge by what it finds?
4. Transitions, not time. What event tells the code that the thing it waits for is ready or has changed, and if the
   answer is "about this long", what happens when the machine is ten times slower? Does every cached reading carry
   its age, and does every recheck loop have a cap?
5. Three-valued probes. For each probe (a pid, a file, a run status, a tool's exit code), what does the design do
   when the probe itself fails, and is that the same as what it does on a definite no?
6. Fenced ownership. If the current holder of a lock or lease pauses and comes back, what refuses its next action,
   and where does the refusal get its number from?
7. Atomic observation. Between the reading of state and the action on it, what can another process change, and is
   the reading taken under the same protection as the action?
8. Record before effect. If the process dies after its effect and before its note about it, what in the log says the
   effect happened, and what does the next reader do about the gap? Is the state derivable from the log?
9. Bounded pools. Which shared pool does each call draw on, at what rate, what happens on the pool's limit error,
   and what is shed first when the pool runs short?
10. One judge. Which other command, view or hook decides the same thing this design decides, and do they call the
    same function or reimplement it?
11. Presence versus truth. What does each proposed check prove when it passes, who judges the rest, and does the
    artefact say which is which?
12. Workflow, not component. What figure of the whole workflow does the change claim to move, against which
    baseline, measured on inputs its author did not choose, and what does doing nothing cost?

## The checks a sound note names

A note answers a question soundly when it names the check that would prove it, in these shapes:

1. Every entry point names the identity it expects and refuses on a mismatch; a test runs the suite with the
   inherited family deliberately set to a foreign session and passes.
2. Two writers against the shared store at once, one outcome, the lock's log showing them serialised; a fixture test
   that proves the home and environment are fresh.
3. An owner started with an empty, untouched resource survives the clean-up, which names the owner as the blocker;
   stale entries expire by a rule the test can trigger, not by emptiness.
4. The watched process is delayed by a controlled amount and the waiter still passes; an aged reading reads unknown;
   a recheck loop driven past its cap stops with a reason.
5. Each probe is made to fail (unreadable pid, cancelled run, a tool's error exit) and the third branch is taken: no
   removal, no retry, a named unknown.
6. A lease is granted, the generation advanced, and the first holder's effect replayed: refused with both numbers.
7. The window between the two reads is widened and the decision is unchanged; two writers through the serialised
   path produce one outcome.
8. The process is killed between record and effect and replayed: the effect happens once; a state file removed and
   rebuilt from the log is the same state.
9. The rate of every call into a shared pool is pinned; the limit error produces a hold until reset; a spent retry
   budget produces a route.
10. Each consumer of a rule is run over the same inputs and gives the same verdict; the rule's logic is found in
    one module, with the listed exceptions pinned by one test.
11. Every presence-only check is labelled as a review item in the criterion's text; matcher scores are printed
    beside their unmatched findings and false accusations.
12. The decision record names the workflow figure, its baseline, the measured value and the gate; the held-out set
    is independent of the author; the cost of the change sits beside its benefit.

A green check that proves only the presence of a heading, a word or a file is the presence this review is about;
say so rather than counting it as proof.
