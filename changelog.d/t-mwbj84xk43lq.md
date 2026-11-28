- After the next `orbit update`, `orbit land` under `landing.authority: lander` takes a pull request into a batch only on
  the tick after it first saw it ready at that head (one extra minute, once), keeps `<state>/land/seen.json` for that,
  and cancels a batch's run (`gh run cancel`) when a member's head or the base moves under it, rebuilding on the next
  tick. Yolo rule 4 and the agent brief say the pin is the last push. There is nothing to opt out of.
