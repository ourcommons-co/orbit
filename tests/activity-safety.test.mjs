import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync, statSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendActivity } from '../ops/activity.mjs';
const cli = join(import.meta.dirname, '../ops/activity.mjs');
const fixture = t => { const dir = mkdtempSync(join(tmpdir(), 'orbit-activity-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };

test('R18: activity logs redact credentials, tighten permissions and refuse symlinks', t => {
  const dir = fixture(t), file = join(dir, 'activity'), link = join(dir, 'link');
  writeFileSync(file, '', { mode: 0o644 });
  appendActivity(file, 'password=hidden api_key=hidden Bearer hidden sk-hidden https://user:hidden@example.invalid\n');
  assert.doesNotMatch(readFileSync(file, 'utf8'), /hidden/);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  symlinkSync(file, link);
  const before = readFileSync(file, 'utf8');
  assert.throws(() => appendActivity(link, 'overwritten'));
  assert.equal(readFileSync(file, 'utf8'), before);
});

test('R18: simultaneous activity writers retain complete records and rotate privately', async t => {
  const dir = fixture(t), file = join(dir, 'activity');
  await Promise.all(Array.from({ length: 8 }, (_, i) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, 'append', file], { stdio: ['pipe', 'ignore', 'pipe'] });
    let err = ''; child.stderr.on('data', b => err += b);
    child.on('error', reject); child.on('close', code => code === 0 ? resolve() : reject(new Error(err)));
    child.stdin.end(`writer-${i}\n`);
  })));
  assert.equal(new Set(readFileSync(file, 'utf8').trim().split('\n')).size, 8);
  appendActivity(file, 'x'.repeat(2100000));
  appendActivity(file, '\nlatest\n', { rotate: true });
  assert.equal(statSync(file).size, 1000000);
  assert.match(readFileSync(file, 'utf8'), /latest\n$/);
});
