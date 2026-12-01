// Pre-launch work characterization. Diff severity, points, kind and prompt length are deliberately not inputs.
import { boundedText } from '../durable-plan.mjs';
const list = v => Array.isArray(v) ? v : [];
const fact = (value, source, inferred = false) => ({
  value: typeof value === 'string' ? boundedText(value) : value, source, inferred,
});
export const COMPLEXITIES = ['extraction', 'small', 'ordinary', 'complex', 'consequential'];
// What a task's spec may state. Extraction stays a launch's explicit read-only operation, never a task's claim.
export const SPEC_COMPLEXITIES = COMPLEXITIES.filter(c => c !== 'extraction');
// A criterion's covers is a tag or a list of tags (ops/kind-gaps.mjs coversOf).
const coversSuite = a => [a?.covers].flat().map(String).includes('suite-green');

export function characterizeWork({ task = {}, declared = {}, requires = {}, context = {} } = {}) {
  const spec = task.spec ?? {}, criteria = list(task.acceptance_criteria).filter(a => !coversSuite(a));
  const checks = criteria.filter(a => typeof a.check?.command === 'string' && Number.isInteger(a.check?.expected_exit));
  // Leave room in the route input for the roster, grants and diagnostics as well as work.
  const scope = list(context.scope ?? spec.effects?.writes).filter(x => typeof x === 'string').slice(0, 32).map(s => boundedText(s, 1024));
  const permissions = list(requires.permissions);
  const consequence = declared.consequence ?? spec.consequence ?? 'unknown';
  // A declared write scope in the launch's own git worktree is what makes the work reversible: the branch is the undo.
  // Under a sandboxed permission that holds for any consequence. Yolo asks for unrestricted-write on every dispatch, and
  // there it holds only for work declared low consequence (decision 1A, BF-MX4KRPE43MX2); any other permission, or a
  // consequence left undeclared, keeps reversibility unknown, and the work then needs high coverage.
  const within = allowed => permissions.every(p => allowed.includes(p));
  const isolated = Boolean(scope.length && context.gitWorktree) && (within(['workspace-write', 'read-only'])
    || (consequence === 'low' && within(['workspace-write', 'read-only', 'unrestricted-write'])));
  const facts = {
    consequence: fact(consequence, declared.consequence ? 'caller' : 'task.spec.consequence'),
    reversibility: fact(declared.reversibility ?? (context.readOnly || isolated ? 'reversible' : 'unknown'), declared.reversibility ? 'caller' : 'launch.isolation', !declared.reversibility),
    verification: fact(declared.verifiability ?? (checks.length && checks.length === criteria.length ? 'independent' : 'unknown'), declared.verifiability ? 'caller' : 'task.acceptance_criteria', !declared.verifiability),
    complexity: COMPLEXITIES.includes(context.complexity) ? fact(context.complexity, 'launch.complexity')
      : SPEC_COMPLEXITIES.includes(spec.complexity) ? fact(spec.complexity, 'task.spec.complexity') : fact('unknown', 'launch.complexity'),
    scope: fact(scope, context.scope ? 'launch.scope' : 'task.spec.effects.writes'),
    permissions: fact(permissions.map(p => typeof p === 'string' ? boundedText(p) : p), 'launch.requires.permissions'),
  };
  const summary = boundedText(context.summary ?? task.summary ?? task.title ?? '');
  const acceptance = criteria.slice(0, 12).map(a => ({ id: boundedText(a.id ?? '', 80), text: boundedText(a.text ?? '', 600),
    check: a.check ? { command: boundedText(a.check.command ?? '', 500), expected_exit: Number.isInteger(a.check.expected_exit) ? a.check.expected_exit : null } : null }));
  const complete = Boolean(summary && acceptance.length && scope.length && permissions.length);
  // Risk restrictions only raise the floor. They never confer permission on an otherwise ineligible profile.
  const consequential = facts.consequence.value === 'high' || facts.reversibility.value === 'irreversible'
    || ['architecture', 'review'].includes(context.role) || permissions.some(p => ['deploy', 'secrets', 'billing', 'production-write'].includes(p));
  let classification = consequential ? 'consequential' : facts.complexity.value;
  let reason = consequential ? 'consequence-floor' : classification !== 'unknown' ? 'declared-complexity' : 'unresolved-complexity';
  if (complete && classification === 'unknown' && Array.isArray(spec.effects?.changes)) {
    const interfaces = spec.effects.changes;
    if (interfaces.some(s => ['config-schema', 'plugin-hook', 'ci-workflow', 'backlog-schema'].includes(s))) {
      classification = 'complex'; reason = 'declared-control-contract';
    } else if (interfaces.length && checks.length === criteria.length && list(spec.outputs).every(o => list(o.ac).length)) {
      classification = 'ordinary'; reason = 'specified-implementation-contract';
    }
  }
  if (!consequential && !complete) { classification = 'unknown'; reason = 'missing-characterization'; }
  // Extraction is bounded by an explicit read-only operation, not keywords in a title.
  if (complete && !consequential && context.readOnly && ['extract', 'summarize'].includes(context.operation)) {
    classification = 'extraction'; reason = 'bounded-extraction';
  }
  if (classification === 'small' && !(facts.consequence.value === 'low' && facts.reversibility.value === 'reversible'
    && facts.verification.value === 'independent' && checks.length && scope.length)) {
    classification = facts.consequence.value === 'low' ? 'ordinary' : 'unknown';
    reason = classification === 'ordinary' ? 'ordinary-small-fix-contract-incomplete' : 'small-fix-contract-incomplete';
  }
  return { facts, classification, reason, complete, summary, acceptance,
    // Unknown risk cannot be lowered by Jev. Small/extraction additionally require the entire low-risk contract.
    eligible_classes: consequential ? ['consequential'] : facts.consequence.value !== 'low'
      ? ['complex', 'consequential'] : ['ordinary', 'complex', 'consequential',
        ...(facts.reversibility.value === 'reversible' && facts.verification.value === 'independent' ? ['small', ...(context.readOnly ? ['extraction'] : [])] : [])],
  };
}

// Only a declared, local tool contract can opt into a narrower headless launch.
export function offlineSmallTask(task) {
  const spec = task?.spec, capabilities = spec?.capabilities?.required;
  if (spec?.complexity !== 'small' || spec.consequence !== 'low' || !Array.isArray(capabilities)
    || !capabilities.every(id => ['node-tests', 'shell-zsh', 'macos-only'].includes(id))) return false;
  const paths = spec.effects?.writes;
  if (!Array.isArray(paths) || !paths.length || !paths.every(p => typeof p === 'string' && /^[a-zA-Z0-9_][a-zA-Z0-9_.* /-]*$/.test(p) && !p.split('/').includes('..'))) return false;
  const work = characterizeWork({ task, requires: { permissions: ['workspace-write'] }, context: { gitWorktree: true } });
  return work.classification === 'small' && list(task.acceptance_criteria).filter(ac => !coversSuite(ac)).every(ac => /^node --test(?: tests\/[a-zA-Z0-9_./-]+\.test\.mjs)+$/.test(ac.check?.command) && !ac.check.command.includes('..'));
}
