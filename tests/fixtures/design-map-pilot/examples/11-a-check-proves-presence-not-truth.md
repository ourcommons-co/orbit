# Example 11: A check proves presence, not truth

## Source excerpt

A research report audited the acceptance criteria of a program's landed tasks and found that several criteria whose
only check was a grep for their own section headings had been marked done by that check, with the sections present
and their substance never reviewed; three criteria whose check was the full test command rested on CI having run it.
Nothing was false in any check: the headings were there. The reports were accepted on presence, and the question of
whether the sections said anything true had no owner. The remedy was labelling: a criterion with a presence-only
check now says so in its text, and the audit counts such criteria as unproved until a reader signs them.

## Critique

Kind: unsupported claim.

The note marks criteria as done when a grep finds their section headings (an unsupported claim that presence is substance): the sections exist and nobody has judged whether they say anything true. A criterion with a presence-only check must say so in its text, and the audit must count it as unproved until a reader signs it.
