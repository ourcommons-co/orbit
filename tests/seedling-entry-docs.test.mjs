import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { operatorHelp } from '../lib/operator-help.mjs';

test('operator docs, help and the update fragment point to Seedling and retain the adapter interview', () => {
  const docs = readFileSync(new URL('../docs/OPS-MENU.md', import.meta.url), 'utf8');
  const fragment = readFileSync(new URL('../changelog.d/en-mw1gttdn5fst.md', import.meta.url), 'utf8');
  for (const text of [docs, operatorHelp('wt'), fragment]) {
    for (const term of ['WORK → SEEDLING', 'wt mint', 'commands.mint', 'commands.mintBrief']) assert.ok(text.includes(term), term);
  }
  assert.match(docs, /^\| 2 \| WORK \| PM, BACKLOG, SEEDLING,/m);
  assert.doesNotMatch(docs, /Ops → MINT/);
  assert.match(docs, /tests\/seedling-entry\.test\.mjs/);
  assert.match(docs, /tests\/seedling-entry-docs\.test\.mjs/);
  assert.match(operatorHelp('mint'), /orbit mint --from <draft>/);
  assert.match(fragment, /orbit update/);
});
