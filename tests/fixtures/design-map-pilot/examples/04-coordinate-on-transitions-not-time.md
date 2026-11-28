# Example 04: Coordinate on transitions, not time

## Source excerpt

A program read the number of CI runs in progress from a cache that was meant to be refreshed every minute, through a
path that returned the cached value whatever its age. The cache went stale at a moment when four runs were in
progress; the real count fell to one within a few minutes, but admission read four for the next thirty-seven minutes
and held the next unit the whole time. The reading was never wrong when it was taken; it was wrong because nothing
said how old it was. The fix bounded the age: a cached-only reading past ten minutes reads unknown, and unknown never
holds.

## Critique

Kind: wrong consequence.

The note takes a cached reading at face value and holds admission on it without asking how old it is (a wrong consequence of an unaged fact): the count was right when taken and wrong for the next thirty-seven minutes. A reading past a bounded age must read unknown, and unknown must not hold.
