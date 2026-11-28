# Example 09: Bounded pools, shed in order

## Source excerpt

A backlog refresh waited for its close-out pull request's checks with the watch command but no interval, so the tool
polled every ten seconds, six times the agreed rate. Nothing failed in that session; the cost was paid by the other
sessions sharing the account's pool, which were closer to the limit for the next hour. The rule existed in the
repository's own instructions and in a test that pinned the call; the fix was the interval the rule already named.

## Critique

Kind: false premise.

The note polls a shared API pool every ten seconds because nothing in its own session failed (a false premise that the pool is its own): the account's pool is shared by every session, and the cost lands on the others later. The rule, once a minute, already exists in the repository's instructions and in a pinned test; the call should carry the interval.
