# Socrates (codex) on codex-stop-hook-send-back.md

Profile: default. SHA-256: 4492a7900dfa6aa19ed3b22180a0254d52e6a7d45bc6fc9bca10ec735d492680. Skipped parts: none.

One critique turn, 2026-12-04 10:32 UTC, 1.3 min, read-only in <BASE>/review-repo.

## 1. Is the problem real, and for whom?

Yes. Codex YOLO execution sessions lack Claude’s once-only correction when an agent stops to ask for routine approval. Headless dispatches have nobody to answer, and attended operators can be interrupted. The probe establishes that a correction is possible. It gives no estimate of how often the gap matters. [AGENTS.md](<BASE>/review-repo/AGENTS.md:36) · [EN-MX8EHPJ8QG94](<BASE>/review-repo/backlog/en-mx8ehpj8qg94.md:58)

## 2. What already exists?

Claude ships the prose guard. Codex already installs and trusts a Stop hook for inbox delivery. T-MX8UBVNFHWG0 adds the missing question policy and depends on this probe. CH-MX8P17857AF2 records why the probe waits on DO-MX8EAF8ZG43Y, BF-MX8ECB5CCF9J, RS-MX8EF4396HNB and RS-MX8EGG5FYP8C. Those edges serialize shared writes. [Claude guard](<BASE>/review-repo/plugin/hooks/stop-guard.mjs:12) · [Codex installer](<BASE>/review-repo/lib/codex-hooks.mjs:20) · [T-MX8UBVNFHWG0](<BASE>/review-repo/backlog/t-mx8ubvnfhwg0.md:10) · [CH-MX8P17857AF2](<BASE>/review-repo/backlog/ch-mx8p17857af2.md:91)

## 3. What is wrong or unverified?

- The rollout’s harness-authored `HookPrompt` and the two matching hook inputs support the same-turn verdict. The historical 40-file/51-row count has no retained audit output. The code corroborates only that receipts use a shared delivery label and are written before hook output. [Rollout](<BASE>/review-repo/docs/research/codex-stop-hook-send-back/rollout-excerpts.jsonl:7) · [Hook inputs](<BASE>/review-repo/docs/research/codex-stop-hook-send-back/hook-inputs.jsonl:1) · [Receipt code](<BASE>/review-repo/lib/inbox.mjs:177)
- Exec emits the original question before `DONE-2`. Attended behavior remains unknown. Clarify the follow-on’s “allowed tags” criterion too. Claude’s shared predicate exempts tagged questions only outside headless runs. [Exec events](<BASE>/review-repo/docs/research/codex-stop-hook-send-back/events.jsonl:3) · [Shared predicate](<BASE>/review-repo/plugin/lib/yolo-asks.mjs:58)

## 4. Biggest risk and smallest build

Two Stop handlers could mark a notice read before its text reaches the model. The dispatch path already marks before output, and the PM path consumes notices without checking `stop_hook_active`. Use one managed Stop handler with a single response. Test a question and unread notice arriving together, then an active Stop with a newly queued notice. Verify both the returned prompt and receipt state. [Dispatch inbox](<BASE>/review-repo/lib/inbox.mjs:177) · [PM inbox](<BASE>/review-repo/codex/hooks/inbox.mjs:15)

## 5. Is the decision justified?

Yes for the mechanism on macOS with `codex-cli 0.173.0`, and for minting the scoped follow-on. Hold research acceptance. AC1–AC6 passed locally, but AC9 failed. The required Carbon review, reviewer dispositions and synthesis are pending. AC7 branch scope and AC8 CI evidence remain unverified. [Research acceptance criteria](<BASE>/review-repo/backlog/rs-mx8edus1mxk3.md:51)
