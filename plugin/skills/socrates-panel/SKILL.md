---
name: socrates-panel
description: Use when drafting or reviewing a spec, design, schematic, research write-up, or multi-task wave plan across RS, AR, NF, EN, or high-consequence tasks to run the parallel 3-seat frontier Socrates panel, cross-examine critiques against repository code, rewrite V2, and verify before minting or draining. Not for small, low-consequence tasks or for reviewing a code diff.
---

# Socrates frontier panel synthesis

Run an independent, blinded multi-model adversarial review at high effort, cross-examine every finding against repository code, rewrite targeted sections into a cohesive V2 document, and pass mechanical verification before minting or draining. Portable across Claude, Codex, and Antigravity.

## When this protocol applies

Use this skill whenever drafting or finalizing:
- Any `RS`, `AR`, `NF`, or `EN` spec, design note, schematic, or research write-up.
- Any multi-task wave plan (`>= 2` tasks or initiative members) or `consequence: high` task.
- Any `complex` or `consequential` feature plan before implementation.

When a repository sets `socrates.specPanelGate: true` in its Orbit project config (`$ORBIT_HOME/plugin/lib/config.mjs`), `$ORBIT_HOME/ops/mint_land.mjs` (`orbit mint --from`) and `$ORBIT_HOME/ops/pm_mint.mjs` (`orbit pm mint`) enforce Step 6 mechanically on the source note (`--note` or `plan.panelNote`) unless an explicit operator override (`--skip-panel "<reason>"`) is recorded.

## Keep the session's boundaries

Resolve `ORBIT_HOME` from the environment exported by Orbit's shell setup; if unset, locate the checkout holding the `orbit` executable on `PATH` after resolving symlinks. Never weaken reviewer sandboxes, bypass credentials denials, or edit Orbit's installed copy. Inside a contained brainstorm seedling, never run `$ORBIT_HOME/ops/socrates.mjs` directly from the shell (reviewer logins are denied there); call the host-side `socrates` MCP server's `review` tool (`$ORBIT_HOME/ops/socrates_mcp.mjs` with `--panel`).

## The 6-step protocol

### Step 1: Author a complete V1 draft

Write a self-contained Markdown V1 document with clear `## <Heading>` sections before invoking any critic:
- Ground every problem statement and assumption in verified repository evidence (`file:line`, config keys, guards, tests).
- Include concrete architecture, interfaces, typed `spec:` blocks or wave decomposition, acceptance checks, open risks, and Mermaid schematics where components interact.
- Never submit a bullet stub or placeholder outline: reviewers can only falsify concrete claims.

### Step 2: Run the parallel blinded frontier panel

Invoke the parallel 3-seat panel from the repository checkout (in a PM session, `orbit pm critique <note.md>` runs the panel by default; in a contained seedling, call the `socrates` MCP `review` tool when launched with `--panel`):

```sh
orbit socrates panel --file <note.md> --require-all
```

- `$ORBIT_HOME/ops/socrates_panel.mjs` runs `codex`, `claude`, and `antigravity` concurrently via `Promise.all`, blinded to sibling `.socrates-*.md` critiques, and resolves each seat from `FRONTIER_REVIEW_SEATS` in `$ORBIT_HOME/lib/router/profiles.mjs` (`codex`: `astra-62-high` -> `astra-high`; `claude`: `fable-high` -> `opus-high`; `antigravity`: `carbon-sub-high` -> `carbon-high`) with preflight headroom checks and automatic runtime quota, 402, or 429 fallback.
- Seat enforcement is platform-aware: macOS (`darwin`) requires all three seats (`codex`, `claude`, `antigravity` on `gemini-4-carbon-high`); non-macOS hosts require `codex` and `claude` and record `antigravity` as `unavailable` (`non-darwin`).
- Only pass `--allow-degraded "<reason>"` when a required seat is genuinely blocked (for example, Carbon prepayment credits depleted) and never drop `--require-all` silently.
- The panel writes one `.socrates-panel.md` record beside an idea note (or in the checkout's reviews folder for repository docs) containing reviewer rows, critique paths, normalized body hash, and per-`## Heading` pre-review SHA-256 digests.

### Step 3: Read all raw critiques and cross-examine against repository code

Open and read every raw `.socrates-<reviewer>.md` critique file named in `.socrates-panel.md`. Do not summarize from memory or rely on a single model:
- **Never discard 1-of-3 lone catches.** A defect spotted by only one frontier model (for example, a write-set collision, frontmatter invariant, or sandbox boundary) is often the highest-value catch. Verify every lone catch directly against repository code before accepting or rejecting it.
- **Resolve inter-model disagreements with code, never by vote.** When reviewers disagree on a fact, constraint, or trade-off, inspect the actual source files, tests, guards, and docs (`file:line`) to establish ground truth and record both sides of the disagreement.
- Separate repository facts from operator product decisions; never silently overturn an explicit `Operator decision` line.

### Step 4: Perform a cohesive V2 rewrite

Rewrite every affected `## <Heading>` section from top to bottom so V2 reads as one coherent document:
- Update targeted prose, interface contracts, typed `spec:` blocks, acceptance criteria, dependency edges, and Mermaid schematics together so no contradicted V1 claim remains anywhere in the note.
- Never attempt a 1-space edit, blank-line tweak, or tail-only addendum: `$ORBIT_HOME/lib/socrates-incorporation.mjs` normalizes whitespace before hashing every `## <Heading>` section, so cosmetic edits fail verification.
- If a rewrite changes the premise materially and warrants a second critique pass, run `orbit socrates panel --file <note.md> --require-all --again "<what changed>"`.

### Step 5: Record the `## Adversarial review` audit trail

Append the `## Adversarial review` section from `.socrates-panel.md` into the V2 document:
- Copy the reviewer table verbatim (exact statuses, reasons, models, `How it ran` fallback provenance, and critique paths).
- Fill one row per substantive challenge in the 7-column table: `ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge`.
- Use `Accepted`, `Rejected`, or `Deferred`. Every `Accepted` row must name the concrete `## <Heading>` section(s) (or repository file paths) rewritten in Step 4. Record lone catches in `Raised by` and explicit conflicts in `Disagreement`. Use `No challenges.` only when reviewers raised none.
- Write a concrete `**Synthesis:**` paragraph explaining what converged, how lone catches and disagreements were resolved against code, and what changed in V2.

### Step 6: Verify mechanically before minting or draining

Run the mechanical panel checker before minting tasks or starting a drain:

```sh
orbit socrates panel check --file <note.md> --require-all --require-rewrite
```

- Pass `--allow-degraded "<reason>"` only when Step 2 ran degraded.
- Confirm exit `0` (`panel synthesis complete`), proving reviewer table fidelity, valid dispositions and raisers, non-empty `**Synthesis:**`, platform-aware seat coverage, and changed normalized SHA-256 digests on every targeted `## <Heading>` section.
- When minting under `socrates.specPanelGate: true`, pass `--note <note.md>` to `orbit mint --from <draft> --note <note.md>` or `orbit pm mint --title ... --note <note.md>`, or set `panelNote` in the `orbit pm mint --plan` JSON. Use `--skip-panel "<reason>"` only with explicit operator provenance.
- The same verified `.socrates-panel.md` + rewritten V2 document also satisfies the pre-drain `checkSocratesGate` verifier in `$ORBIT_HOME/lib/socrates-incorporation.mjs` (see `$ORBIT_HOME/docs/SOCRATES.md`).
