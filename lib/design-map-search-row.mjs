// CLI and MCP expose the same applicability preview: first clause, at most 160 Unicode code points.
export const applicabilityPreview = value => Array.from(value.trim().split(/[,;.!?\r\n]/u, 1)[0].trim()).slice(0, 160).join('');

export function searchRow({ code, title, directive, applies_when, kind, confidence, path }) {
  return { code, title, directive, applies_when: applicabilityPreview(applies_when), kind, confidence, path };
}

export function cliSearchRow(entry) {
  const { map, domain, score, rerank_score } = entry;
  return { ...(map === undefined ? {} : { map }), ...searchRow(entry), domain, score,
    ...(rerank_score === undefined ? {} : { rerank_score }) };
}

// Accept already-projected CLI rows, including those returned by a multi-map child process.
export function searchRowText(row) {
  return [...(row.map === undefined ? [] : [row.map]), row.code, row.domain, row.title, row.path,
    row.directive, row.applies_when, row.kind, row.confidence].map(value => String(value).replace(/[\r\n\t]+/g, ' ')).join('\t');
}
