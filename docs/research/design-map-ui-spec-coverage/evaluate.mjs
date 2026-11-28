import assert from 'node:assert/strict';

// Semantic judgments are explicit analyst inputs; this function only validates and aggregates them.
export function gate(set, grades) {
  assert.equal(grades.length, set.questions.length, 'complete pilot required');
  assert.equal(new Set(grades.map(g => g.id)).size, grades.length, 'unique grades required');
  assert.equal(new Set(set.questions.map(q => q.id)).size, set.questions.length, 'unique questions required');
  const rows = set.questions.map(q => {
    const g = grades.find(g => g.id === q.id);
    assert.ok(g && g.items.length === q.rubric.length && g.items.every(v => typeof v === 'boolean') &&
      typeof g.contradiction === 'boolean', 'complete boolean rubric judgments required');
    return { stratum: q.stratum, correct: g.items.every(Boolean) && !g.contradiction };
  });
  return Object.fromEntries([...new Set(rows.map(r => r.stratum))].map(stratum => {
    const selected = rows.filter(r => r.stratum === stratum);
    assert.equal(selected.length, 5, 'five questions per stratum required');
    const correct = selected.filter(r => r.correct).length;
    return [stratum, { correct, total: 5, accuracy: correct / 5,
      decision: correct >= 4 ? 'stop-intake' : 'source-assisted-follow-up-only' }];
  }));
}
