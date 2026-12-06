// socrates-incorporation.mjs: deterministic pre-drain Socrates gate and mechanical diff-incorporation check (PR-9).
// Enforces a single cross-family read-only review (zero design-map profile injection) for initiatives with >=3 tasks
// or any path-derived high-consequence task, and verifies every Accepted finding maps to an actual file diff.
import { readFileSync, existsSync } from 'node:fs';
import { effectiveConsequence, matchesGlob } from './task-readiness.mjs';

export const SOCRATES_MIN_MEMBERS = 3;
export const CROSS_FAMILY_HARNESSES = Object.freeze(['antigravity', 'claude', 'codex']);

/** Whether an initiative requires a pre-drain Socrates review before launching unattended workers. */
export function needsSocratesGate(tasks = []) {
  const list = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
  const highTasks = list.filter((t) => effectiveConsequence(t).consequence === 'high');
  if (highTasks.length > 0) {
    return {
      required: true,
      reason: 'high-consequence',
      high_tasks: highTasks.map((t) => t.id ?? 'unknown'),
      member_count: list.length,
    };
  }
  if (list.length >= SOCRATES_MIN_MEMBERS) {
    return {
      required: true,
      reason: 'initiative-size',
      high_tasks: [],
      member_count: list.length,
    };
  }
  return { required: false, reason: null, high_tasks: [], member_count: list.length };
}

/**
 * Return the recommended cross-family reviewer for a plan author.
 * With carbonFirst (default true), recommends `antigravity` first whenever the plan author is not `antigravity`;
 * with carbonFirst false (or an antigravity author), returns the opposite claude <-> codex family.
 */
export function crossFamilyReviewer(planAuthor = 'claude', { carbonFirst = true } = {}) {
  const author = String(planAuthor ?? 'claude').toLowerCase();
  if (carbonFirst && author !== 'antigravity') return 'antigravity';
  if (author === 'claude') return 'codex';
  if (author === 'codex') return 'claude';
  return 'codex';
}

const normalizeTarget = (raw) => String(raw ?? '').trim().replace(/^`+|`+$/g, '').replace(/^\.\//, '');

/**
 * Parse structured finding dispositions from a Socrates review or response Markdown document.
 * Supports:
 *   - Bullet format: `- F1: Accepted — target: path/a.md, path/b.mjs (note)`
 *   - Table format:  `| F1 | Accepted | path/a.md | rationale |`
 *   - Heading block: `### F1 ...` followed by `Disposition: Accepted` and optional `Target: path/a.md`
 */
export function parseDispositions(markdown = '') {
  const text = String(markdown ?? '');
  const out = [];
  const seen = new Set();
  const push = (id, disposition, targets) => {
    const cleanId = String(id).trim().toUpperCase();
    const disp = String(disposition).trim().toLowerCase();
    if (!cleanId || !['accepted', 'rejected', 'deferred'].includes(disp) || seen.has(cleanId)) return;
    seen.add(cleanId);
    const cleanTargets = (targets ?? [])
      .map(normalizeTarget)
      .filter((t) => t && t !== '-' && t.toLowerCase() !== 'none' && t.toLowerCase() !== 'n/a');
    out.push({ id: cleanId, disposition: disp, targets: cleanTargets });
  };

  for (const line of text.split('\n')) {
    // Bullet: - F1: Accepted (target: foo.md, bar.mjs)
    const bullet = line.match(/^\s*[-*]\s*\*?\*?([A-Za-z]\d+(?:[.-]\d+)?)\*?\*?\s*[:—-]\s*\*?\*?(Accepted|Rejected|Deferred)\*?\*?(.*)$/i);
    if (bullet) {
      const rest = bullet[3] ?? '';
      const targetMatch = rest.match(/targets?\s*:\s*([^);\n]+)/i);
      const targets = targetMatch ? targetMatch[1].split(',').map((s) => s.trim()) : [];
      push(bullet[1], bullet[2], targets);
      continue;
    }
    // Markdown table row: | F1 | Accepted | path/a.md, path/b.md | ... |
    const row = line.match(/^\s*\|\s*\*?\*?([A-Za-z]\d+(?:[.-]\d+)?)\*?\*?\s*\|\s*\*?\*?(Accepted|Rejected|Deferred)\*?\*?\s*\|\s*([^|]*)\|/);
    if (row) {
      const targets = row[3].split(',').map((s) => s.trim());
      push(row[1], row[2], targets);
    }
  }

  // Heading blocks: ### F1 ... Disposition: Accepted ... Target: path/a.md
  const blocks = text.split(/(?=^#{2,4}\s+[A-Za-z]\d+)/m);
  for (const block of blocks) {
    const head = block.match(/^#{2,4}\s+([A-Za-z]\d+(?:[.-]\d+)?)\b/);
    if (!head) continue;
    const disp = block.match(/^\s*(?:[-*]\s*)?Disposition\s*:\s*\*?\*?(Accepted|Rejected|Deferred)\*?\*?/im);
    if (!disp) continue;
    const tgt = block.match(/^\s*(?:[-*]\s*)?Targets?\s*:\s*(.+)$/im);
    const targets = tgt ? tgt[1].split(',').map((s) => s.trim()) : [];
    push(head[1], disp[1], targets);
  }

  return out;
}

/**
 * Mechanical diff-incorporation check: every `accepted` finding must correspond to at least one modified file in
 * `changedFiles` (matching its declared target path/glob when specified, or any changed file if targets are omitted).
 */
export function verifyIncorporation(dispositions = [], changedFiles = []) {
  const changed = [...new Set((changedFiles ?? []).map(normalizeTarget).filter(Boolean))];
  const accepted = (dispositions ?? []).filter((d) => d?.disposition === 'accepted');
  const verified = [];
  const missing = [];
  for (const item of accepted) {
    const targets = (item.targets ?? []).map(normalizeTarget).filter(Boolean);
    if (targets.length > 0) {
      const matched = changed.filter((f) => targets.some((t) => matchesGlob(t, f)));
      if (matched.length > 0) verified.push({ id: item.id, matched });
      else missing.push({ id: item.id, targets, reason: `accepted finding ${item.id} has no matching diff for target(s): ${targets.join(', ')}` });
    } else if (changed.length > 0) {
      verified.push({ id: item.id, matched: changed });
    } else {
      missing.push({ id: item.id, targets: [], reason: `accepted finding ${item.id} has no modified files in diff` });
    }
  }
  return { ok: missing.length === 0, accepted: accepted.length, verified, missing };
}

/** Load a Socrates review JSON record from disk; returns null if unreadable or invalid JSON. */
export function readSocratesReview(file) {
  if (!file || !existsSync(file)) return null;
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

/**
 * Validate the pre-drain Socrates gate for an initiative:
 *   - Skipped when `skip === true` or initiative is below threshold (<3 tasks and no high-consequence task).
 *   - Requires a cross-family review (`antigravity`, `claude`, or `codex`, differing from `plan_author`),
 *     zero design-map profile injection, and verified diff incorporation for every `Accepted` finding.
 *   - Recommends `antigravity` first by default (`carbonFirst: true`), or `codex`/`claude` when `carbonFirst: false`.
 */
export function checkSocratesGate({ tasks = [], reviewRecord = null, changedFiles = null, skip = false, defaultAuthor = 'claude', carbonFirst = true } = {}) {
  const need = needsSocratesGate(tasks);
  const planAuthor = String(reviewRecord?.plan_author ?? defaultAuthor).toLowerCase();
  const recommendedReviewer = crossFamilyReviewer(planAuthor, { carbonFirst });
  const fallbackReviewer = carbonFirst && recommendedReviewer === 'antigravity'
    ? crossFamilyReviewer(planAuthor, { carbonFirst: false })
    : null;
  const recommendationLabel = fallbackReviewer
    ? `${recommendedReviewer} (fallback: ${fallbackReviewer})`
    : recommendedReviewer;
  if (skip) {
    return { ok: true, skipped: true, required: false, reason: 'explicit-skip', recommended_reviewer: recommendedReviewer, code: null, detail: null, incorporation: null };
  }
  if (!need.required) {
    return { ok: true, skipped: false, required: false, reason: null, recommended_reviewer: recommendedReviewer, code: null, detail: null, incorporation: null };
  }
  if (!reviewRecord || typeof reviewRecord !== 'object') {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'socrates_review_missing',
      detail: `pre-drain Socrates review required (${need.reason}; run cross-family review with ${recommendationLabel} and pass --socrates-review <file>, or --skip-socrates)`,
      incorporation: null,
    };
  }
  const reviewer = String(reviewRecord.reviewer ?? '').toLowerCase();
  if (!CROSS_FAMILY_HARNESSES.includes(reviewer)) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'invalid_reviewer',
      detail: `Socrates reviewer must be antigravity, claude or codex (got: ${reviewer || 'none'})`,
      incorporation: null,
    };
  }
  if (reviewer === planAuthor) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'same_family_review',
      detail: `pre-drain Socrates review must be cross-family (plan authored by ${planAuthor} requires ${recommendationLabel}, not ${reviewer})`,
      incorporation: null,
    };
  }
  if (reviewRecord.design_map_injected === true) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'design_map_injected',
      detail: 'pre-drain Socrates review must run without design-map profile injection',
      incorporation: null,
    };
  }
  const dispositions = Array.isArray(reviewRecord.dispositions)
    ? reviewRecord.dispositions
    : parseDispositions(reviewRecord.dispositions_markdown ?? '');
  const files = Array.isArray(changedFiles)
    ? changedFiles
    : (Array.isArray(reviewRecord.changed_files) ? reviewRecord.changed_files : []);
  const incorporation = verifyIncorporation(dispositions, files);
  if (!incorporation.ok) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'unincorporated_findings',
      detail: incorporation.missing.map((m) => m.reason).join('; '),
      incorporation,
    };
  }
  return {
    ok: true, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
    code: null, detail: null, incorporation,
  };
}
