// R4 of docs/research/test-reliability.md: the wall clock coordinates nothing. Time as the coordinator is the largest
// class in the failure record (30 rows): a test slept a literal number of milliseconds so that something else could
// happen, or asserted that a real elapsed time stayed under a bound, and a loaded host broke the order. This file is
// the static rule the report asks for (F2). It reads every source under tests/ and refuses two shapes:
//
//   1. A literal pause of PAUSE_MS or more: `sleep(1000)`, `setTimeout(resolve, 600)`, `Atomics.wait(..., 3500)`,
//      a shell `sleep 1.2` or a Python `time.sleep(2)` in a fixture string or script. Readiness is a handshake
//      (a file the child publishes, an event, a pipe), and a wait polls that handshake under a bounded deadline.
//      A timer whose callback ends the wait with a failure (`reject`, `throw`, `kill`) is a deadline, not a pause,
//      and a pause of HANG_MS or more stands in for a process that never ends on its own; neither is refused.
//   2. An upper bound on a real elapsed time: `assert.ok(Date.now() - started < 5000)` or `ac.duration_ms < 15000`.
//      Recorded durations are recognized narrowly as `.duration_ms < literal` or `.duration_ms <= literal` on
//      one line, including indexed receivers such as `record.criteria[0]`. Timestamp differences are recognized
//      as `<expr>.at - <expr>.at < literal` (or `<=`), for the `at:` fields recorded
//      by producer traces and the PTY driver. Receivers may have member access and indexes; the difference may
//      be parenthesized. A comparison against a controlled value rather than a literal is not refused.
//      PTY elapsed aliases match `event` or `failure` followed by `.step_elapsed`, `.phase_elapsed` or `.elapsed`
//      and a literal ceiling.
//      `diagnostic.step_elapsed` is recognized too. The ambiguous `r.ms` and bare `ms` aliases are recognized
//      only in ops-ui.test.mjs, ops-menu-pty-teardown.test.mjs and ops-help.test.mjs; elsewhere ms may be a
//      controlled value or an option. The one-line recognizer without a file checks all these lexical forms.
//      Python's `assert literal <= elapsed < literal` is also recognized (either comparison may be inclusive).
//      These are lexical names, not clock provenance: other PTY receiver names, aliases, bracket property access,
//      reversed comparisons and other Python elapsed expressions are not traced. A lower bound only grows under
//      load, and a bounded poll
//      (`Date.now() < deadline`) fails loudly, so neither is refused. Performance
//      budgets run only in the isolated ORBIT_PERF_CHECK steps, and a line naming that flag is exempt.
//
// A line that must keep its literal (a real-time negative: a command that outlasts a production deadline, a claim
// about production source) carries `clock-allow: <reason>` after `//` or `#`, on the same line or the line above
// (for a sleep inside a multi-line shell string). The rule reads one line at a time: a call spread over several
// lines is not seen, so keep a pause on one line where the rule can judge it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SELF = 'tests/no-clock-coordination.test.mjs';
/** The shortest literal pause read as coordination (the report's threshold). */
export const PAUSE_MS = 500;
/** From here up a literal pause stands in for a process that never ends on its own, and only a kill ends it. */
export const HANG_MS = 30_000;
const ALLOW = /(?:\/\/|#)\s*clock-allow:\s*\S.+/;
const DEADLINE = /\b(?:reject|fail|throw|kill|abort|Error|timed\s?out)\b/;
const SOURCE = /\.(?:mjs|cjs|js|sh|zsh|py)$/;

const ms = text => Number(text.replaceAll('_', ''));
/** Every literal pause on a line, in milliseconds, before the threshold and allow rules are applied. */
export function literalPauses(line) {
  const found = [];
  for (const m of line.matchAll(/\b(?:sleep|delay|nap|pause|sleepTimer)\s*\(\s*(\d[\d_]*)\s*\)/g)) found.push({ ms: ms(m[1]), text: m[0] });
  for (const m of line.matchAll(/\bsetTimeout\s*\(\s*(?:(\d[\d_]*)\s*\)|(.*?),\s*(\d[\d_]*)\s*[,)])/g)) {
    if (m[1] !== undefined) found.push({ ms: ms(m[1]), text: m[0] });
    else if (!DEADLINE.test(m[2])) found.push({ ms: ms(m[3]), text: m[0] });
  }
  for (const m of line.matchAll(/\bAtomics\.wait\s*\(.*?,\s*(\d[\d_]*)\s*\)/g)) found.push({ ms: ms(m[1]), text: m[0] });
  for (const m of line.matchAll(/(?<![\w.$/-])sleep\s+(\d+(?:\.\d+)?)(?![\w.])/g)) found.push({ ms: Number(m[1]) * 1000, text: m[0] });
  for (const m of line.matchAll(/\btime\.sleep\s*\(\s*(\d+(?:\.\d+)?)\s*\)/g)) found.push({ ms: Number(m[1]) * 1000, text: m[0] });
  return found;
}
/** The literal pauses the rule refuses on a line: PAUSE_MS or more, under HANG_MS. */
export const coordinatingPauses = line => literalPauses(line).filter(p => p.ms >= PAUSE_MS && p.ms < HANG_MS);

const CLOCK = String.raw`(?:Date|performance)\.now\(\)`;
const CEILING = [
  new RegExp(String.raw`${CLOCK}\s*(?:/\s*\d+\s*)?-\s*[\w.$]+(?:\s*-\s*[\w.$]+)*\s*\)?\s*(?:/\s*\d+\s*)?<=?\s*\d`),
  new RegExp(String.raw`[\w.$]+\s*-\s*${CLOCK}\s*(?:/\s*\d+)?\s*\)?\s*<=?\s*\d`),
  /\.duration_ms\s*<=?\s*\d/,
  /\.at\s*-\s*[\w$]+(?:\.[\w$]+|\[[^\]\r\n]+\])*\.at\s*\)?\s*<=?\s*\d/,
  /\b(?:event|failure)\.(?:step_elapsed|phase_elapsed|elapsed)\s*<=?\s*\d/,
  /\bdiagnostic\.step_elapsed\s*<=?\s*\d/,
  /\bassert\s+\d[\d_]*(?:\.\d+)?\s*<=?\s*elapsed\s*<=?\s*\d/,
];
const PTY_MS_FILES = new Set(['tests/ops-ui.test.mjs', 'tests/ops-menu-pty-teardown.test.mjs', 'tests/ops-help.test.mjs']);
const PTY_MS_CEILING = /(?<![\w.$])(?:r\.)?ms\s*<=?\s*\d/;
/** A lexical elapsed ceiling; file context limits ambiguous PTY aliases without tracing clock provenance. */
export const elapsedCeiling = (line, file) => CEILING.some(re => re.test(line))
  || ((file === undefined || PTY_MS_FILES.has(file)) && PTY_MS_CEILING.test(line));

export const allowed = (line, previous = '') => ALLOW.test(line) || ALLOW.test(previous) || /ORBIT_PERF_CHECK/.test(line);

/** The rule over [file, source] pairs: one entry per refused line, `file:line: <what>`. */
export function clockHits(sources) {
  const hits = [];
  for (const [file, source] of sources) {
    if (!file.startsWith('tests/') || !SOURCE.test(file) || file === SELF) continue;
    const lines = source.split('\n');
    lines.forEach((line, i) => {
      if (allowed(line, lines[i - 1] ?? '')) return;
      for (const pause of coordinatingPauses(line)) hits.push(`${file}:${i + 1}: literal pause of ${pause.ms} ms (${pause.text.trim()})`);
      if (elapsedCeiling(line, file)) hits.push(`${file}:${i + 1}: upper bound on a real elapsed time`);
    });
  }
  return hits;
}

function discoverSources() {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', 'tests'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  return [...new Set(files)].flatMap(file => {
    try {
      return [[file, readFileSync(join(root, file), 'utf8')]];
    } catch (error) {
      if (error.code === 'ENOENT') return [];   // the index still lists the old path after an unstaged move
      throw error;
    }
  });
}

test('a literal pause of 500 ms or more is coordination; a shorter one, a deadline or a hang is not', () => {
  const pauses = line => coordinatingPauses(line).map(p => p.ms);
  assert.deepEqual(pauses('await sleep(500);'), [500]);
  assert.deepEqual(pauses('await new Promise(resolve => setTimeout(resolve, 1000));'), [1000]);
  assert.deepEqual(pauses('await new Promise(r => setTimeout(r, 600)); // exceeds the 200 ms poll'), [600]);
  assert.deepEqual(pauses("spawnSync(process.execPath,['-e','setTimeout(()=>{},1300)']);"), [1300]);
  assert.deepEqual(pauses('await setTimeout(2_000);'), [2000], 'timers/promises');
  assert.deepEqual(pauses('Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3500);'), [3500]);
  assert.deepEqual(pauses('nap(750);'), [750]);
  assert.deepEqual(pauses("prependStub(m, 'brew', 'if [ \"$1\" = bundle ]; then sleep 1.2; fi');"), [1200], 'a shell sleep in a fixture string');
  assert.deepEqual(pauses('  sleep 2'), [2000], 'a shell line inside a multi-line string');
  assert.deepEqual(pauses('    time.sleep(0.5)'), [500], 'a Python fixture');
  assert.deepEqual(pauses('await sleep(499);'), [], 'under the threshold');
  assert.deepEqual(pauses('command sleep 0.25; done'), [], 'a short shell poll interval');
  assert.deepEqual(pauses("const timer = setTimeout(() => reject(new Error(`timed out waiting for ${label}`)), 10_000);"), [], 'a deadline that fails the wait');
  assert.deepEqual(pauses("closeTimer = setTimeout(() => reject(new Error('progress process group did not exit')), 5000);"), []);
  assert.deepEqual(pauses('const timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);'), [], 'no literal');
  assert.deepEqual(pauses("spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'])"), [], 'a hang stand-in, ended by a kill');
  assert.deepEqual(pauses("'exec sleep 60'"), [], 'a shell hang stand-in');
  assert.deepEqual(pauses('    time.sleep(60)'), []);
  assert.deepEqual(pauses('count() { pgrep -f "sleep 61.$1" | wc -l; }'), [], 'a pattern, not a duration');
  assert.deepEqual(pauses('await sleep(ms);'), [], 'a variable is not a literal');
  assert.deepEqual(pauses('{ timeout: 5000 }'), [], 'an option is a deadline');
});

test('an upper bound on a real elapsed time is a ceiling; a lower bound, a poll deadline or a window is not', () => {
  assert.ok(elapsedCeiling("assert.ok(Date.now() - started < 20000, 'the audit did not wait');"));
  assert.ok(elapsedCeiling('assert.ok(Date.now()-started<15000);'));
  assert.ok(elapsedCeiling("assert.ok(performance.now() - started < 30_000, 'bounded');"));
  assert.ok(elapsedCeiling("assert.ok(Date.now() - started - initialAt < 15000, 'one phase');"));
  assert.ok(elapsedCeiling('assert.ok(Math.abs(saved.at - Date.now() / 1000) < 60);'));
  assert.ok(elapsedCeiling('assert.ok(tries > 1 && Date.now() - started <= 2_000);'));
  assert.ok(!elapsedCeiling("assert.ok(Date.now() - t0 >= 1000, 'it waited');"), 'a lower bound only grows under load');
  assert.ok(!elapsedCeiling("assert.ok(Date.now() < end, `waited for ${file}`);"), 'a bounded poll fails loudly');
  assert.ok(!elapsedCeiling("while (!exited(pid)) assert.ok(performance.now() < deadline, 'fixture process exited');"));
  assert.ok(!elapsedCeiling('assert.ok(seconds >= minimum && seconds <= Math.ceil((Date.now() - started) / 1000));'), 'the bound is the test\'s own elapsed time');
  assert.ok(!elapsedCeiling('assert.ok(saved.at >= before && saved.at <= Date.now() / 1000);'), 'a window closed by now');
  assert.ok(!elapsedCeiling('statSync(n).mtimeMs > Date.now() - 60000'), 'a recency filter, not an assertion on elapsed time');
  assert.deepEqual(clockHits([['tests/ops-menu-pty-teardown.test.mjs',
    "if (process.env.ORBIT_PERF_CHECK === '1') assert.ok(ms < 500);",
  ]]), [], 'a budget behind the flag');
});

test('R4: duration ceilings are rejected', async t => {
  for (const [file, source] of [
    ['tests/acceptance-timeout.test.mjs', 'assert.ok(record.criteria[0].duration_ms >= 600 && record.criteria[0].duration_ms < 3000);'],
    ['tests/acceptance-evidence.test.mjs', 'assert.ok(ac.duration_ms >= 900 && ac.duration_ms < 15000, String(ac.duration_ms));'],
  ]) await t.test(file, () => {
    assert.ok(elapsedCeiling(source), source);
    assert.deepEqual(clockHits([[file, `// fixture\n${source}`]]), [
      `${file}:2: upper bound on a real elapsed time`,
    ]);
  });
  assert.ok(elapsedCeiling('assert.ok(ac.duration_ms <= 15_000);'), 'inclusive literal ceiling');
  const accepted = [
    'assert.ok(record.criteria[0].duration_ms >= 600);',
    'assert.ok(ac.duration_ms >= 900, String(ac.duration_ms));',
    'assert.ok(ac.duration_ms > 900);',
    'const shorter = next.duration_ms < lightest.duration_ms;',
    'assert.ok(ac.duration_ms_limit < 3000);',
    'for (const end = Date.now() + 5000; !existsSync(f); nap(50)) assert.ok(Date.now() < end);',
  ];
  for (const source of accepted) assert.ok(!elapsedCeiling(source), source);
  assert.deepEqual(clockHits([['tests/fixture.test.mjs', accepted.join('\n')]]), []);
  assert.deepEqual(clockHits([['tests/fixture.test.mjs', [
    'assert.ok(ac.duration_ms < 3000); // clock-allow: duration comes from a controlled fixture clock',
    "if (process.env.ORBIT_PERF_CHECK === '1') assert.ok(ac.duration_ms < 3000);",
  ].join('\n')]]), [], 'existing explicit clock and performance exemptions still apply');
});

test('R4: timestamp-difference ceilings are rejected narrowly', async t => {
  const file = 'tests/fixture.test.mjs';
  for (const [name, source, ceiling] of [
    ['producer trace under a literal', 'assert.ok(trace[4].at - trace[3].at < 2900);', true],
    ['PTY publications at an inclusive ceiling', 'assert.ok(publications[1].at - publications[0].at <= 5000);', true],
    ['parenthesized difference with nested indexed receivers', 'assert.ok((r.publications[i + 1].at - r.publications[i].at) < 5_000);', true],
    ['inclusive lower bound', 'assert.ok(trace[4].at - trace[3].at >= 2900);', false],
    ['strict lower bound', 'assert.ok(trace[4].at - trace[3].at > 2900);', false],
    ['controlled ceiling', 'assert.ok(trace[4].at - trace[3].at < controlled.limit);', false],
    ['controlled inclusive ceiling', 'assert.ok(trace[4].at - trace[3].at <= controlled.limit);', false],
    ['single timestamp is not an elapsed difference', 'assert.ok(trace[4].at < 2900);', false],
    ['similar field name is not a timestamp', 'assert.ok(trace[4].at - trace[3].attempt < 2900);', false],
  ]) await t.test(name, () => {
    assert.equal(elapsedCeiling(source, file), ceiling);
    assert.deepEqual(clockHits([[file, source]]), ceiling ? [`${file}:1: upper bound on a real elapsed time`] : []);
  });
  await t.test('clock-allow with a reason exempts a timestamp ceiling', () => {
    const source = 'assert.ok(trace[4].at - trace[3].at < 2900); // clock-allow: timestamps use a controlled fixture clock';
    assert.equal(elapsedCeiling(source, file), true, 'lexical recognition precedes the explicit exemption');
    assert.deepEqual(clockHits([[file, source]]), []);
  });
  await t.test('empty clock-allow does not exempt a timestamp ceiling', () => {
    const source = 'assert.ok(trace[4].at - trace[3].at < 2900); // clock-allow:';
    assert.equal(elapsedCeiling(source, file), true);
    assert.deepEqual(clockHits([[file, source]]), [`${file}:1: upper bound on a real elapsed time`]);
  });
});

test('R4: PTY elapsed ceilings are rejected', async t => {
  for (const [name, file, source] of [
    ['help cumulative steps', 'tests/ops-help.test.mjs', 'event.step_elapsed >= 2.7 && event.step_elapsed < 12.5'],
    ['help stalled step', 'tests/ops-help.test.mjs', 'failure.step_elapsed >= 10 && failure.step_elapsed < 13'],
    ['help total elapsed', 'tests/ops-help.test.mjs', 'failure.elapsed >= failure.step_elapsed && failure.elapsed < 25'],
    ['BACKLOG stalled phase', 'tests/ops-ui.test.mjs', 'failure.phase_elapsed >= 10 && failure.phase_elapsed < 12'],
    ['incomplete registry', 'tests/ops-ui.test.mjs', '    assert 5 <= elapsed < 8'],
  ]) await t.test(name, () => {
    assert.deepEqual(clockHits([[file, `// fixture\n${source}`]]), [
      `${file}:2: upper bound on a real elapsed time`,
    ]);
    assert.ok(elapsedCeiling(source), source);
  });
  assert.ok(elapsedCeiling('assert.ok(failure.phase_elapsed <= 12);'), 'inclusive property ceiling');
  assert.ok(elapsedCeiling('assert 5 < elapsed <= 8'), 'inclusive Python ceiling');
  const accepted = [
    'event.step_elapsed >= 2.7',
    'failure.step_elapsed >= 10',
    'failure.elapsed >= failure.step_elapsed',
    'failure.phase_elapsed >= 10',
    'assert 5 <= elapsed',
    'assert elapsed >= 5',
    'assert failure.phase_elapsed < phase.budget',
    'assert.ok(failure.phase_elapsed_limit < 12);',
    'assert 5 <= elapsed_count < 8',
    'while not registry.exists() and time.monotonic() < deadline: time.sleep(0.005)',
    'while (!exited(pid)) assert.ok(performance.now() < deadline);',
  ];
  for (const source of accepted) assert.ok(!elapsedCeiling(source), source);
  assert.deepEqual(clockHits([['tests/fixture.test.mjs', accepted.join('\n')]]), []);
});

test('R4: remaining PTY elapsed ceilings are rejected', async t => {
  // The original locations keep diagnostics tied to the eight reported expressions, including repeated aliases.
  for (const [name, file, line, source] of [
    ['BACKLOG refusal', 'tests/ops-ui.test.mjs', 4587, 'r.ms < 10000'],
    ['output-first incomplete', 'tests/ops-ui.test.mjs', 4618, 'r.ms < 4000'],
    ['echo-unread incomplete', 'tests/ops-ui.test.mjs', 4664, 'r.ms < 4000'],
    ['EOF before Opened', 'tests/ops-ui.test.mjs', 4674, 'r.ms < 10000'],
    ['writing shell never exits', 'tests/ops-ui.test.mjs', 4698, 'r.ms < 5000'],
    ['menu teardown', 'tests/ops-menu-pty-teardown.test.mjs', 117, 'ms < 8000'],
    ['menu stalled-step completion', 'tests/ops-menu-pty-teardown.test.mjs', 155, 'ms < 8000'],
    ['menu stalled-step diagnostic', 'tests/ops-menu-pty-teardown.test.mjs', 162, 'diagnostic.step_elapsed >= 3 && diagnostic.step_elapsed < 5'],
  ]) await t.test(name, () => {
    assert.deepEqual(clockHits([[file, '\n'.repeat(line - 1) + source]]), [
      `${file}:${line}: upper bound on a real elapsed time`,
    ]);
    assert.ok(elapsedCeiling(source), source);
  });
  for (const source of ['r.ms <= 10_000', 'ms <= 8_000', 'diagnostic.step_elapsed <= 5']) {
    assert.ok(elapsedCeiling(source), source);
  }
  const accepted = [
    'assert.ok(r.ms >= 1000);',
    'assert.ok(ms >= 3000);',
    'assert.ok(diagnostic.step_elapsed >= 3);',
    'assert.ok(diagnostic.elapsed >= diagnostic.step_elapsed);',
    'assert.ok(diagnostic.last_progress.elapsed < diagnostic.elapsed);',
    'assert.ok(r.ms < next.ms);',
    'assert.ok(diagnostic.step_elapsed_limit < 5);',
    'assert.ok(items < 8000);',
    'assert.ok(timers.ms < 8000);',
    'for (const until = Date.now() + 2000; running(pid) && Date.now() < until;) wait(10);',
  ];
  for (const source of accepted) assert.ok(!elapsedCeiling(source), source);
  assert.deepEqual(clockHits([['tests/ops-menu-pty-teardown.test.mjs', accepted.join('\n')]]), []);
  assert.deepEqual(clockHits([['tests/fixture.test.mjs', 'ms <= 2000\nr.ms < 10000']]), [],
    'ambiguous ms aliases outside the known PTY files are not traced');
  assert.deepEqual(clockHits([['tests/ops-menu-pty-teardown.test.mjs',
    'assert.ok(ms < 8000); // clock-allow: a controlled fixture clock',
  ]]), [], 'the explicit clock exemption still applies to aliases');
});

test('R4: help PTY teardown elapsed ceiling is rejected', () => {
  const file = 'tests/ops-help.test.mjs';
  const source = '    assert.ok(ms < 8000, `teardown is bounded: ${ms} ms`);';
  assert.deepEqual(clockHits([[file, '\n'.repeat(404) + source]]), [
    `${file}:405: upper bound on a real elapsed time`,
  ]);
  assert.deepEqual(clockHits([[file, [
    'assert.ok(ms >= 3000);',
    'assert.ok(failure.elapsed >= failure.step_elapsed);',
    'assert.ok(ms < next.ms);',
    'for (const until = Date.now() + 2000; running(pid) && Date.now() < until;) pause(10);',
  ].join('\n')]]), []);
  assert.deepEqual(clockHits([['tests/fixture.test.mjs', source]]), [],
    'controlled ms values in other files remain outside the lexical scope');
});

test('a clock-allow comment with a reason exempts the line or the shell line under it; an empty one does not', () => {
  assert.ok(allowed("await sleep(1200); // clock-allow: outlasts the real 1 s window by design"));
  assert.ok(allowed('  sleep 6', '  # clock-allow: a command that outlasts the real 5 s deadline'));
  assert.ok(allowed("if (process.env.ORBIT_PERF_CHECK === '1') assert.ok(Date.now() - t0 < 1000);"));
  assert.ok(!allowed('await sleep(1200); // clock-allow:'), 'a reason is required');
  assert.ok(!allowed('await sleep(1200); // allow: slow'), 'another tag is not this rule\'s');
  assert.ok(!allowed('await sleep(1200);', '// a comment two lines up does not count', ''));
});

test('the rule names file and line for each refused pause or ceiling, and reads only sources under tests/', () => {
  const sources = [
    ['tests/fixture.test.mjs', [
      "import { test } from 'node:test';",
      'await new Promise(resolve => setTimeout(resolve, 1000));',
      "assert.ok(Date.now() - started < 5000, 'bounded');",
      'await sleep(600); // clock-allow: outlasts the fixture\'s 500 ms window on purpose',
      '# clock-allow: the hang the deadline must cut short',
      '  sleep 5',
      "spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)']);",
      'for (const end = Date.now() + 5000; !existsSync(f); nap(50)) assert.ok(Date.now() < end);',
    ].join('\n')],
    ['tests/helpers/stub.sh', '#!/bin/sh\nsleep 1.5\necho done\n'],
    ['tests/fixtures/notes.md', 'sleep 9 is prose here'],
    ['ops/runtime.mjs', 'await sleep(9000);'],
    [SELF, 'await sleep(9000);'],
  ];
  assert.deepEqual(clockHits(sources), [
    'tests/fixture.test.mjs:2: literal pause of 1000 ms (setTimeout(resolve, 1000))',
    'tests/fixture.test.mjs:3: upper bound on a real elapsed time',
    'tests/helpers/stub.sh:2: literal pause of 1500 ms (sleep 1.5)',
  ]);
});

test('the walk tolerates a tracked file moved without staging and propagates other read errors', () => {
  const sources = discoverSources();
  assert.ok(sources.some(([f]) => f === 'tests/static-safety.test.mjs'), 'tracked tests are read');
  assert.ok(sources.every(([f]) => f.startsWith('tests/')));
  // The reader is the same shape as static-safety's: ENOENT after an unstaged move is skipped, EISDIR is not.
  assert.throws(() => readFileSync(join(root, 'tests'), 'utf8'), { code: 'EISDIR' });
});

test('R4: no test coordinates by the wall clock', () => {
  assert.deepEqual(clockHits(discoverSources()), []);
});
