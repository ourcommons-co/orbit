- After the next `orbit update`, agents merge the base into a branch only when GitHub reports a conflict (`DIRTY`), and
  the rule-bypass guard lets a merely behind pull request merge directly where the base branch's rules do not require
  an up-to-date branch. To opt out, set strict (require branches to be up to date) on the base branch's ruleset.
