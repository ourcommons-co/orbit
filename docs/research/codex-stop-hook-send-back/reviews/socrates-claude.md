# Socrates (claude) on codex-stop-hook-send-back.md

Profile: default. SHA-256: 4492a7900dfa6aa19ed3b22180a0254d52e6a7d45bc6fc9bca10ec735d492680. Skipped parts: none.

One critique turn, 2026-12-04 10:31 UTC, 0.8 min, read-only in <BASE>/review-repo.

## Socrates review: Codex Stop hook send-back probe

**1. Is the problem real, and for whom?**
Yes. In yolo mode, Codex workers can end a turn on a permission question in prose, and Codex has no stop guard (`backlog/rs-mx8edus1mxk3.md:89-93`). Before building one, the team needs to know that a Codex Stop hook can send a turn back. Operators running Codex yolo sessions benefit. So does the Codex inbox, which already relies on this mechanism without proof (`lib/codex-hooks.mjs:30`, `lib/inbox.mjs:188`).

**2. Does it already exist?**
Partly:
- Claude's guard is `plugin/hooks/stop-guard.mjs`. It lets the second stop through at line 12 and logs `stop-blocked` at line 23.
- The Codex Stop hook is already installed for the inbox. `handleInboxHook` returns block/reason and skips a stop when `stop_hook_active` is set (`lib/inbox.mjs:180,188`).
- The note's claim about `markDelivered` checks out. `INBOX_DELIVERY.claude` is the generic value `'hook'` (`lib/inbox.mjs:23,143-146,186`).
- The follow-on, T-MX8UBVNFHWG0, exists as a file. The PROVIDERS row is already updated (`docs/PROVIDERS.md:115`).

**3. What is wrong or unverified?**
- **The artifacts match the note.** `hook-inputs.jsonl` has two Stops in the same turn, with `stop_hook_active` false and then true. `rollout-excerpts.jsonl:7-8` shows the hook prompt tagged `provenance: {type: harness, hook: true}`, followed by `DONE-2`. That is good evidence, better than counting two assistant messages.
- **The "40 files / 51 rows" survey can't be checked.** No listing or script is committed. Either commit the paths, or cut it down to "no historical evidence found".
- **The note leaves out a delivery path.** The task names two: `codex/hooks/inbox.mjs` for PM sessions and `handleInboxHook` for dispatches (`rs-mx8edus1mxk3.md:95-98`). The note discusses only the second.
- **`permission_mode: "bypassPermissions"` is reported but never explained**, even though the turn ran read-only with approval `never`. A guard that keys on permission mode would misread this. Flag it as a known oddity for the follow-on.
- **There is no negative control.** No run shows that an untrusted hook, or one that prints nothing, leaves the turn ending at "Shall I continue?". As a result, the note doesn't show that trust is *necessary*. That is exactly the fact the installer depends on.
- **The sample size is one** (one exec turn, one model, low effort). The verdict wording already limits it to this version and platform, which is fair. TUI behavior is untested, which the task allowed (`rs-mx8edus1mxk3.md:111`).

**4. Biggest risk, and the smallest version worth building**
The risk sits in the follow-on.
- **Trust.** Orbit trusts only the hooks its regex recognises: `HOOK_FILES` and `ORBIT_CMD_RE` (`lib/codex-hooks.mjs:17-18,155`). A new `codex/hooks/stop-guard.mjs` would install but stay untrusted, and it would silently never run. T-MX8UBVNFHWG0 AC3 says only "persists trust". It should name the regex and file-list change and include an installer test for it.
- **Two Stop hooks that both block.** The probe never tested how Codex merges them. `markDelivered` writes before returning, so if Codex drops one reason, inbox notices are lost.

The smallest safe version is one Stop entry point: `inbox.mjs`, extended to run the guard after inbox delivery and producing a single combined block. A one-line addition to the probe would help: run it with two Stop hooks configured and record whether both reasons reach the model. Also note that Codex passes `last_assistant_message` directly, so the guard doesn't need to parse the transcript the way Claude's `lastAssistantText` does.

**5. Is the decision justified?**
- **Verdict "yes": justified** as a statement about the mechanism on codex-cli 0.173.0.
- **Minting the follow-on: justified**, and its scope is honest ("proposed, not installed", no runtime changes in this PR).
- **Not ready to land.** The Adversarial review section says "Reviews pending", so AC9 fails as written. It needs an `antigravity` row with `gemini-4-carbon-high` that actually ran, plus `codex` and `claude` rows, accepted/rejected entries and a `**Synthesis:**` line. AC8 (CI run id) is also outstanding.

If a reviewer pushes on trust, the cheap negative control (an untrusted hook) is the re-test the note promises.
