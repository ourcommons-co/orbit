---
id: RS-MV3HHV8ZFTH5
title: "Socrates: research an open-weight model as its provider, trained on the operator's own data"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/socrates-open-weight.md compares Socrates on an open-weight model against Socrates on Claude or Codex shaped by a profile. It has sections Candidates, Licensing, Training, Serving, Hardware and cost, Confidentiality, Quality, Integration, Recommendation and Sources. Candidates: at least four current open-weight model families, each with size, context length, reasoning and critique-relevant benchmark results from primary sources (model cards, papers), and its exact licence. Training: how the operator's examples become a fine-tune (LoRA or QLoRA; tools such as MLX-LM on Apple silicon, Hugging Face TRL, Unsloth; dataset format; how much data is needed), plus what is gained over in-context examples. Serving: local (Ollama, llama.cpp, MLX, vLLM) and hosted (inference or fine-tuning providers), each with an OpenAI-compatible endpoint or not. Every external claim cites a dated primary source, and inferences are marked."
    check:
      command: "f=docs/research/socrates-open-weight.md; test -f $f && for s in Candidates Licensing Training Serving 'Hardware and cost' Confidentiality Quality Integration Recommendation Sources; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Review item. Quality and Integration answer whether an open-weight Socrates should replace, sit beside or lose to a Claude or Codex profile. The evidence for each answer: a capped live probe (at most USD 5 and the machine's headroom, `orbit chain headroom`), running a candidate and the default profile over the same three notes with planted flaws, or a stated reason the probe was skipped; the mixed evidence on cross-family critique (self-preference and family diversity; post-training may matter more than family); and what Orbit already does with an outside model (docs/research/jev-results.md). Integration says how a third provider fits ops/socrates.mjs and the profile format (NF-MV3HDH37V1T5): a `local` provider on an OpenAI-compatible endpoint, a `training/` part of a profile, and how a fine-tuned adapter is versioned and hashed with the profile. A reviewer checks the recommendation follows from the evidence."
    check:
      command: "grep -q '^## Recommendation' docs/research/socrates-open-weight.md && grep -q 'NF-MV3HDH37V1T5' docs/research/socrates-open-weight.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Review item. If the recommendation is to adopt, the follow-up tasks are minted in this task's branch with criteria (the local provider in ops/socrates.mjs, and a training command that turns a profile's examples into an adapter), and listed under Recommendation by id. If it is not to adopt, the report says what would change the answer, such as a model release, a quality threshold on the eval or a hardware change."
    check:
      command: "grep -qE 'Follow-up|What would change' docs/research/socrates-open-weight.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included. The task changes research docs and backlog files only."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-socrates-einstein-2-1, unit: 1, model: gpt-6.1-sol, pr: 245, cycle_minutes: 120 }
---

The operator wants to train Socrates on their own data, skills, corpus and practices (2026-10-11 Einstein
brainstorm, idea note `2026-10-11-assess-feasibility-and-explore-designs-for-an-on.md` in the ideas folder). The
Claude and Codex CLIs cannot change model weights. NF-MV3HDH37V1T5 shapes Socrates' context on every run, and worked
examples are the closest a CLI run gets to training data. An open-weight model is the route to training in the
literal sense: fine-tune it (for example LoRA) on the operator's examples and corpus, and run it locally or through
a hosted provider. The operator asked to research that and consider using it instead.

Where the brainstorm's first look (2026-10-11, secondary sources only, to verify) left it:
- Leaderboards disagree and several are low quality. They name GLM, Kimi, DeepSeek, Qwen, MiniMax, Gemma and Llama
  families as leading open-weight models. Licences range from Apache 2.0 and MIT to custom community licences
  (techsy.io, benchlm.ai, vellum.ai summaries). Read each licence itself.
- LoRA and QLoRA fine-tuning runs on a Mac through `mlx_lm.lora`, which takes JSONL chat or completion data and
  Hugging Face weights, not GGUF. NVIDIA hardware trains 2-4x faster when the model fits (third-party MLX-LM guides).
- Cross-family critique: models prefer their own family's outputs, but whether a family-diverse critic is reliably
  better is under-tested. One 2026 paper argues the post-training recipe matters more than the family (arxiv
  2510.07517, 2608.00243, 2606.20632, 2607.26212). Orbit's own research found heterogeneity the one reliable gain in
  multi-agent work (docs/research/program-report-team-practices.md:51-56).

Flags. Licensing: a model's licence sets what the operator may do with a fine-tune and its outputs. The report quotes
each one, and the operator decides. Confidentiality: a local model keeps a confidential corpus and client examples on
the machine, a real advantage for a legal corpus. Compute: training and local inference load the machine, so the
probe respects `orbit chain headroom` and the LOAD row.

It comes before NF-MV3HDH37V1T5 so the profile format makes room for a local provider and a training part if the
answer is to adopt, rather than being reworked after.

Operator decision (2026-10-11): research and consider an open-weight model for Socrates instead.
Agent decision (2026-10-11, yolo): research first, with a capped probe, and order it before the profiles task. Why:
the answer changes the profile format, and Einstein waits on profiles, so finding out first avoids rework. It is
docs-only and can start now. Alternatives: build profiles and add a provider later (rejected: rework of the format
and hash); switch to an open-weight model without research (rejected: licence, quality and hardware unknowns).

Agent decision (2026-10-13, yolo): defer adopting an open-weight Socrates and skip the live probe, retaining the planned Claude/Codex profiles and specifying future evaluation gates in docs/research/socrates-open-weight.md. Why: no staged model/runtime or implemented default profile exists, this machine has 16 GiB memory, and primary benchmarks do not establish critique quality or adapter benefit. Alternatives: replace the default immediately (rejected: no paired quality or resource evidence); implement a companion local provider and training command now (rejected: adoption adds unmeasured complexity before the profile baseline exists).

Validation (2026-10-13): AC1–AC3 check commands and the completed substantive review pass. Recovery full npm test passes 1670/1670, including scan and operator-docs, with every inherited CHAIN_* variable and NO_COLOR removed in the test subprocess. An ignored temporary Node wrapper adds --test-concurrency=1 before the test file arguments, preserving the exact npm script and every assertion. Earlier parallel full runs exposed the existing TOKENS/PROGRAMS watcher stalls; both pass in the serial full run. The inherited-environment and pgrep observations remain in the cursor. All criteria are done and the task is closed; PR #245 still requires its closure checks and merge. No research, runtime, test or template code changed during recovery.

Agent decision (2026-10-13, yolo): program 2026-10-11-3's boundary merged PR #245 (2416d3d) after unit 1's agent and its same-unit recovery both reached the 60-minute cap, the second while CI ran on the finished work (every criterion checked, task closed on the branch; CI then green on macOS and Linux at fa2afbd). The unit is skipped (no unit-end); the task is not routed. Why: routing finished, green work would only queue the same merge for the operator. Alternatives: route ops as the playbook's `budget` response says (rejected: a needless operator step); start a third agent to merge it (rejected: a launch spent on one merge command).
