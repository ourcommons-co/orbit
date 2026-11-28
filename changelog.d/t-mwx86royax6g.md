- After the next `orbit update`, `orbit router activate` no longer refuses when the settings file leaves out Reflection
  (`bounds.reflection`) or DeepSeek (`homes.deepseek` and `bounds.deepseek`): it activates without that provider's
  profiles, warns that it is out, and selection takes the next eligible profile. Settings that name them activate
  exactly as before, with all of that provider's evidence still required; to opt out of the change, keep naming them.
