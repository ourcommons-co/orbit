// Deterministic Promptfoo custom provider for replaying tasks against lib/router/simple-router.mjs.
import { selectRoute } from '../../lib/router/simple-router.mjs';
import { effectiveConsequence } from '../../lib/task-readiness.mjs';

export function evaluateTask(taskInput) {
  const { consequence } = effectiveConsequence({
    spec: { consequence: taskInput.consequence ?? 'low', effects: { writes: taskInput.writes ?? [] } },
  });
  return selectRoute({
    consequence,
    complexity: taskInput.complexity ?? 'medium',
    points: taskInput.points ?? null,
    preferredHarness: taskInput.preferredHarness ?? 'claude',
    quota: taskInput.quota ?? {},
  });
}

export default class OrbitSimpleRouterProvider {
  id() { return 'orbit-simple-router'; }
  async callApi(prompt) {
    const task = JSON.parse(prompt);
    return { output: JSON.stringify(evaluateTask(task)) };
  }
}
