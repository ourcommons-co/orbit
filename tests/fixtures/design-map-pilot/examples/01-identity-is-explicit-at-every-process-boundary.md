# Example 01: Identity is explicit at every process boundary

## Source excerpt

A program's unit agents ran the full test suite as part of every unit. The program-runtime module read two of the
session's own environment variables as defaults, so the suite, started inside a member session, inherited that
session's lease and program id: ten lease and settlement tests failed, and one unit's suite took thirty-eight minutes
instead of three because the tests waited on a lease that a live session really held. Run from a plain shell, the same
suite passed. The fix was not in the runtime but at the boundary: a helper that clears every inherited variable of the
family before any chain module loads, imported first by each test file that needs it, and a test that enforces the
import order.

## Critique

Kind: unsupported claim.

The note assumes the suite's environment is whatever the session that starts it has (an unsupported claim about inherited state): the failing tests read the session's own lease and program from the environment, so the result depends on who runs the suite, not on the code. A boundary that clears the inherited family before any chain module loads, with a test that enforces the import order, would make the suite's verdict the same from any parent.
