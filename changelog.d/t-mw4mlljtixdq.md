- After the next `orbit update`, `orbit land` can land: with `landing.authority: lander` in `.orbit/config.json` it tests
  each batch on `land/<id>` and fast-forwards the base on a green run, the rule-bypass guard refuses `gh pr merge`, and
  yolo rule 4 says apply `ready-to-land`. It is off unless you set it, so nothing changes until then; to opt out, leave
  the key unset or set it to `agents`.
