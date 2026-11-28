- After the next `orbit update`, Enter on the MORSE row no longer drops straight back to the menu when the console fails
  (its message waits for a key, as respond's does from FOR YOU) or when stray terminal input reaches it: the console
  discards what was pending as it opens and ignores terminal replies. It also redraws in place, so it stops flickering
  and keeps its header on screen. There is nothing to opt out of.
