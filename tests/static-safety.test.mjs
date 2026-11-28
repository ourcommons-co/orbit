// Discover files from git so adding a script automatically adds its safety checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
const root = fileURLToPath(new URL('..', import.meta.url));
function discoverSources(root) {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  return [...new Set(files)].flatMap(file => {
    try {
      return [[file, readFileSync(join(root, file), 'utf8')]];
    } catch (error) {
      // The index still lists the old path after an unstaged move or deletion.
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  });
}
const sources = discoverSources(root);
const available = cmd => !spawnSync(cmd, ['--version']).error;

function trackedRepo(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'orbit-static-safety-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q', root]); hermeticGit(root);
  for (const [file, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), source);
  }
  execFileSync('git', ['add', '--', '.'], { cwd: root });
  return root;
}

test('static-safety walk tolerates a tracked backlog task moved without staging', t => {
  const root = trackedRepo(t, { 'backlog/task.md': '# Task\n' });
  mkdirSync(join(root, 'backlog/archive'));
  renameSync(join(root, 'backlog/task.md'), join(root, 'backlog/archive/task.md'));
  assert.equal(execFileSync('git', ['ls-files', '--cached'], { cwd: root, encoding: 'utf8' }), 'backlog/task.md\n');
  assert.deepEqual(discoverSources(root), [['backlog/archive/task.md', '# Task\n']]);
});

test('static-safety walk still reports a present tracked unsafe file beside a missing path', t => {
  const root = trackedRepo(t, { 'missing.md': '# Task\n', 'unsafe.mjs': '// fixture\nchild.exec("x");\n' });
  rmSync(join(root, 'missing.md'));
  assert.deepEqual(unsafeShellHits(discoverSources(root)), ['unsafe.mjs:2']);
});

test('static-safety walk propagates read errors other than ENOENT', t => {
  const root = trackedRepo(t, { 'script.mjs': 'export const value = 1;\n' });
  rmSync(join(root, 'script.mjs'));
  mkdirSync(join(root, 'script.mjs'));
  assert.throws(() => discoverSources(root), { code: 'EISDIR' });
});

const shScripts = sources => sources.filter(([f, s]) => !f.endsWith('.zsh') && (/\.(sh|bash)$/.test(f) || /^#!.*\b(?:ba)?sh\b/.test(s)));
test('every discovered sh/bash script passes shellcheck', { skip: available('shellcheck') ? false : 'shellcheck is not installed' }, () => {
  const scripts = shScripts(sources).map(([f]) => f);
  assert.ok(scripts.includes('ops/fzf_style.sh') && scripts.includes('ops/progress.sh'));
  for (const file of scripts) {
    const r = spawnExited('shellcheck', ['-S', 'warning', file], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 0, `${file}\n${r.stdout}${r.stderr}`);
  }
});

test('every discovered zsh script parses', { skip: available('zsh') ? false : 'zsh is not installed' }, () => {
  for (const [file, source] of sources.filter(([f, s]) => f.endsWith('.zsh') || /^#!.*\bzsh\b/.test(s))) {
    const r = spawnExited('zsh', ['-n', file], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 0, `${file}\n${r.stderr}`);
  }
});

// bash before 4.4 (macOS's /bin/bash is 3.2) calls an empty array expanded under set -u unbound, and a sourced helper
// inherits its caller's set -u. CI's bash 5 accepts the bare form, so it is held here: an array initialised empty
// (name=(), or local -a name with no values) is expanded as ${name[@]+"${name[@]}"} until a non-empty assignment
// fills it or a ${#name[@]} length test checks it (BF-MVSRDMHZEF4E). += appends conditionally, so it fills nothing.
const ARRAY_EVENT = /(?<![\w$])(?:local|declare|typeset)[ \t]+-a[ \t]+(?<declared>[A-Za-z_]\w*(?:[ \t]+[A-Za-z_]\w*)*)[ \t]*(?=$|[;&|#])|(?<![\w$])(?<assigned>[A-Za-z_]\w*)=\((?<empty>\s*\))?|\$\{#(?<counted>[A-Za-z_]\w*)\[@\]\}|(?<!\[@\]:?\+"?)\$\{(?<expanded>[A-Za-z_]\w*)\[@\]\}/gm;
export function bareEmptyArrayLines(source) {
  const code = source.replace(/^[ \t]*#.*$/gm, '');   // whole-line comments, keeping the line count
  const state = new Map();
  const lines = [];
  for (const m of code.matchAll(ARRAY_EVENT)) {
    const { declared, assigned, empty, counted, expanded } = m.groups;
    if (declared) for (const name of declared.split(/[ \t]+/)) state.set(name, 'empty');
    else if (assigned) state.set(assigned, empty ? 'empty' : 'filled');
    else if (counted) state.set(counted, 'checked');
    else if (state.get(expanded) === 'empty') lines.push(code.slice(0, m.index).split('\n').length);
  }
  return lines;
}
function bareEmptyArrayHits(sources) {
  return shScripts(sources).flatMap(([f, s]) => bareEmptyArrayLines(s).map(line => `${f}:${line}`));
}
test('an array initialised empty is never expanded bare', t => {
  const picker = binds => ['#!/usr/bin/env bash', 'set -euo pipefail', 'pick() {', '  local -a args binds', '  args=(--ansi)',
    '  [ "$1" != help ] || binds+=(--bind=resize:refresh)', `  fzf "\${args[@]}" ${binds}`, '}', ''].join('\n');
  const bare = trackedRepo(t, { 'ops/picker.sh': picker('"${binds[@]}"') });
  assert.deepEqual(bareEmptyArrayHits(discoverSources(bare)), ['ops/picker.sh:7']);
  const guarded = trackedRepo(t, { 'ops/picker.sh': picker('${binds[@]+"${binds[@]}"}') });
  assert.deepEqual(bareEmptyArrayHits(discoverSources(guarded)), []);
  assert.deepEqual(bareEmptyArrayLines('x=()\ncmd ${x[@]}\n'), [2], 'unquoted too');
  assert.deepEqual(bareEmptyArrayLines('local pkg x=() n=0\ncmd "${x[@]}"\n'), [2], 'an empty assignment among others');
  assert.deepEqual(bareEmptyArrayLines('x=()\n[ ${#x[@]} -gt 0 ] && cmd "${x[@]}"\n'), [], 'a length test guards it');
  assert.deepEqual(bareEmptyArrayLines('x=(); [ -z "$y" ] || x=(--y)\ncmd "${x[@]}"\n'), [], 'a non-empty assignment fills it');
  assert.deepEqual(bareEmptyArrayLines('x=()\n# cmd "${x[@]}"\ncmd ${x[@]:+"${x[@]}"}\n'), [], 'comments and the :+ guard pass');
  assert.deepEqual(bareEmptyArrayHits(sources), []);
});

// Recognize a single-line literal initializer, optionally after a plain && expression.
// Other receivers still need an exemption; quoted text and slash characters are excluded from the prefix.
// Mask the method name alone: shell calls in its arguments or later on the line must remain visible.
function regexInitializerExec(line) {
  const prefix = /^[ \t]*(?:const|let|var)[ \t]+[A-Za-z_$][\w$]*[ \t]*=[ \t]*(?:[^"'`/;\r\n]*&&[ \t]*)?\/(?![/*])/.exec(line);
  if (!prefix) return line;
  const start = prefix[0].length;
  let inClass = false;
  for (let i = start; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\') { i++; continue; }
    if (ch === '[') inClass = true;
    else if (ch === ']') inClass = false;
    else if (ch === '/' && !inClass) {
      const flags = /^[a-z]*/.exec(line.slice(i + 1))[0];
      try { new RegExp(line.slice(start, i), flags); } catch { return line; }
      const end = i + 1 + flags.length;
      const method = /^[ \t]*\.[ \t]*exec[ \t]*\(/.exec(line.slice(end));
      if (!method) return line;
      const offset = end + method[0].indexOf('exec');
      return line.slice(0, offset) + '____' + line.slice(offset + 4);
    }
  }
  return line;
}

// Namespace calls are included; unknown receivers carry explicit exemptions.
export function unsafeShellLine(line) {
  return /\bexecSync\b|\bexec\s*\(|\bshell\s*:\s*true\b/.test(regexInitializerExec(line)) && !/\/\/\s*safety-allow:\s*\S.+/.test(line);
}
function unsafeShellHits(sources) {
  return sources.filter(([f]) => f.endsWith('.mjs') && !f.startsWith('tests/')).flatMap(([f, s]) => s.split('\n').flatMap((l, i) => unsafeShellLine(l) ? [`${f}:${i + 1}`] : []));
}
test('shell execution needs a same-line safety-allow comment with a reason', () => {
  assert.ok(unsafeShellLine('exec("x")'));
  assert.ok(unsafeShellLine('child.execSync("x")'));
  assert.ok(unsafeShellLine('spawn(cmd, { shell: true })'));
  assert.ok(unsafeShellLine('child.exec(cmd)'));
  assert.ok(!unsafeShellLine('/x/.exec(value) // safety-allow: regular-expression match'));
  assert.ok(!unsafeShellLine('exec(cmd) // safety-allow: operator-authored command'));
  assert.deepEqual(unsafeShellHits(sources), []);
});

test('literal regex initializers do not require a shell exemption', () => {
  for (const line of [
    '    const marker=/^ {0,3}(`{3,}|~{3,})/.exec(line);',
    String.raw`const result = /a\/b/gi.exec(value);`,
    String.raw`let result = /[/\]]+/.exec(value);`,
    'var result = /x/ . exec(value);',
    String.raw`const setext=i+1<lines.length&&line.trim()&&/^ {0,3}(=+|-+)\s*$/.exec(lines[i+1]);`,
    String.raw`let result = ready && /a\/b[\]]+/gi.exec(value);`,
  ]) assert.equal(unsafeShellLine(line), false, line);
  assert.deepEqual(unsafeShellHits([['fixture.mjs', 'const result = /x/.exec(value);\nchild.exec(cmd);']]),
    ['fixture.mjs:2'], 'discovery still reports the shell call and its original line');
});

test('regex recognition cannot hide shell execution or ambiguous receivers', () => {
  for (const line of [
    'const result = /x/.exec(child.exec(cmd));',
    'const result = /x/.exec(execSync(cmd));',
    'const result = /x/.exec(spawn(cmd, { shell: true }));',
    'const result = /x/.exec(value); child.exec(cmd);',
    'const result = /x/.exec(value); execSync(cmd);',
    'const result = /x/.exec(value); spawn(cmd, { shell: true });',
    'const result = a / b / child.exec(cmd);',
    'const result = /x/; child.exec(cmd);',
    'const result = receiver.exec(cmd);',
    'const result = /unterminated.exec(cmd);',
    'const result = /[/ .exec(cmd);',
    'const result = /x/z.exec(cmd);',
    'const result = /x/gg.exec(cmd);',
    'const result = // comment /x/.exec(cmd);',
    'const result = /* comment */ child.exec(cmd);',
    'const result = child.exec(cmd) && /x/.exec(value);',
    'const result = ready && /x/.exec(child.exec(cmd));',
    'const result = ready && /x/.exec(execSync(cmd));',
    'const result = ready && /x/.exec(spawn(cmd, { shell: true }));',
    'const result = ready && /x/.exec(value); child.exec(cmd);',
    'const result = ready && /x/.exec(value); execSync(cmd);',
    'const result = ready && /x/.exec(value); spawn(cmd, { shell: true });',
    'const result = ready && receiver.exec(cmd);',
    'const result = ready && a / b / child.exec(cmd);',
    'const result = ready && /x/z.exec(cmd);',
    'const result = ready && /unterminated.exec(cmd);',
    'const result = ready && /[/ .exec(cmd);',
    'const result = "&& /x/"; child.exec(cmd);',
    'const result = `&& /x/${child.exec(cmd)}`;',
    'const result = /* && /x/ */ child.exec(cmd);',
  ]) assert.equal(unsafeShellLine(line), true, line);
});

// R8 (docs/research/test-reliability.md): a missing-tool fixture once found the operator's real Mirror through
// its inherited PATH and sent a fixture key to the hosted provider. Executable creation is a file-wide signal:
// helpers often receive the scratch path as an argument, so do not guess its variable name or trace data flow.
// Every inherited PATH line in such a file needs its own path-allow reason naming the tools it still needs.
export function inheritedFixturePathLines(source) {
  const code = source.replace(/^[ \t]*(?:\/\/|#|\*).*$/gm, ''); // keep line numbers
  if (!/\bchmodSync\s*\([^;]*?,\s*0o755\s*\)|\bmode\s*:\s*0o755\b/.test(code)) return [];
  return code.split('\n').flatMap((line, i) =>
    /\bprocess\s*\.\s*env\s*\.\s*PATH\b(?!\s*=(?!=))|\$\{\s*PATH\s*\}|\$PATH\b/.test(line)
      && !/(?:\/\/|#)\s*path-allow:[ \t]*\S[^\r\n]*/.test(line) ? [i + 1] : []);
}
function inheritedFixturePathHits(sources) {
  // This file contains the rule's deliberately unsafe samples, as for R5.
  return sources.filter(([f]) => f.startsWith('tests/') && f !== 'tests/static-safety.test.mjs')
    .flatMap(([f, s]) => inheritedFixturePathLines(s).map(line => `${f}:${line}`));
}
test('R8: a stub executable refuses inherited PATH on every unannotated line', () => {
  const source = [
    "writeFileSync(join(bin, 'mirror'), script);",
    'chmodSync(join(bin, "mirror"), 0o755);',
    'const env = { PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}` };',
    'export PATH="${bin}:${PATH}"',
    'env.PATH = bin + ":" + process.env.PATH;',
  ].join('\n');
  assert.deepEqual(inheritedFixturePathLines(source), [3, 4, 5]);
});
test('R8: a stub executable allows a PATH built from named tool folders', () => {
  const source = [
    "writeFileSync(join(bin, 'mirror'), script, { mode: 0o755 });",
    'const env = { PATH: [bin, dirname(process.execPath), dirOf("git"), dirOf("zsh"), dirOf("ps")].join(":") };',
  ].join('\n');
  assert.deepEqual(inheritedFixturePathLines(source), []);
});
test('R8: path-allow needs a reason on the inherited PATH line itself', () => {
  const source = [
    "writeFileSync(join(bin, 'gh'), script, { mode: 0o755 });",
    'const env = { PATH: `${bin}:${process.env.PATH}` }; // path-allow: git and zsh run the scratch repository commands',
    'export PATH="${bin}:${PATH}" # path-allow: git runs the scratch repository commands',
    'env.PATH = `${bin}:${process.env.PATH}`; // path-allow:   ',
    '// path-allow: git is required on the next line',
    'env.PATH = `${bin}:${process.env.PATH}`;',
  ].join('\n');
  assert.deepEqual(inheritedFixturePathLines(source), [4, 6]);
});
test('R8: a file without executable creation and whole-line comments do not trigger the rule', () => {
  const path = 'const env = { PATH: process.env.PATH };';
  assert.deepEqual(inheritedFixturePathLines(path), []);
  assert.deepEqual(inheritedFixturePathLines(`// chmodSync(file, 0o755);\n${path}`), []);
  assert.deepEqual(inheritedFixturePathLines(`chmodSync(file, 0o644);\n${path}`), []);
  assert.deepEqual(inheritedFixturePathLines('chmodSync(file, 0o755);\n// PATH: `${bin}:${process.env.PATH}`'), []);
  assert.deepEqual(inheritedFixturePathLines('chmodSync(file, 0o755);\nprocess.env.PATH = bin;'), [], 'replacing PATH does not read it');
});
test('R8: the discovered tests walk reports inherited fixture PATH as file:line', t => {
  const unsafe = 'writeFileSync(join(bin, "gh"), script, { mode: 0o755 });\nconst env = { PATH: `${bin}:${process.env.PATH}` };\n';
  const root = trackedRepo(t, {
    'tests/new-fixture.test.mjs': unsafe,
    'tests/helpers/new-fixture.cjs': unsafe,
    'ops/example.mjs': unsafe,
  });
  assert.deepEqual(inheritedFixturePathHits(discoverSources(root)), ['tests/helpers/new-fixture.cjs:2', 'tests/new-fixture.test.mjs:2']);
});
test('R8: every discovered tests file keeps stub executables off the operator PATH or explains why', () => {
  assert.deepEqual(inheritedFixturePathHits(sources), []);
});

// R5 (docs/research/test-reliability.md): a test asks whether a process runs only through tests/helpers/probe.mjs,
// which runs pgrep under LC_ALL=C and answers alive, dead or unknown. A raw call reads exit 3 or an unreadable list
// as a verdict. A fake pgrep a test writes, or a claim about production source, is not a call.
export function rawPgrepLine(line) {
  return (/\b(?:spawn|spawnSync|spawnExited|execFile|execFileSync|exec|execSync)\s*\(\s*(['"`])pgrep\b/.test(line)
    || /(['"`])-c\1\s*,\s*(['"`])(?:[^'"`]*[;&|(]\s*)?pgrep\s/.test(line))
    && !/\/\/\s*probe-allow:\s*\S.+/.test(line);
}
// The helper runs pgrep; this file holds the rule's samples.
const RAW_PGREP_EXEMPT = new Set(['tests/helpers/probe.mjs', 'tests/static-safety.test.mjs']);
function rawPgrepHits(sources) {
  return sources.filter(([f]) => f.startsWith('tests/') && /\.(?:mjs|cjs|js)$/.test(f) && !RAW_PGREP_EXEMPT.has(f))
    .flatMap(([f, s]) => s.split('\n').flatMap((l, i) => rawPgrepLine(l) ? [`${f}:${i + 1}`] : []));
}
test('R5: a test probes a process through tests/helpers/probe.mjs, never raw pgrep', () => {
  assert.ok(rawPgrepLine("const r = spawnSync('pgrep', ['-f', marker], { encoding: 'utf8', env: hermeticEnv({ LC_ALL: 'C' }) });"));
  assert.ok(rawPgrepLine('const r = spawn("pgrep", ["-f", marker]);'));
  assert.ok(rawPgrepLine('execSync(`pgrep -f ${marker}`)'));
  assert.ok(rawPgrepLine("spawnSync('sh', ['-c', 'pgrep -f x || true'])"));
  assert.ok(rawPgrepLine("spawnSync('sh', ['-c', 'command -v pgrep && pgrep -f x'])"));
  assert.ok(!rawPgrepLine("writeFileSync(join(fx.bin, 'pgrep'), script)"), 'a fake pgrep is not a probe');
  assert.ok(!rawPgrepLine("spawnSync('sh', ['-c', 'command -v pgrep'])"), 'locating pgrep is not a probe');
  assert.ok(!rawPgrepLine('assert.match(launcher, /pgrep -f "cozempic/)'), 'a claim about production source is not a probe');
  assert.ok(!rawPgrepLine("spawnSync('pgrep', ['-f', x]) // probe-allow: replays the native error"));
  assert.deepEqual(rawPgrepHits(sources), []);
});

// R5, the ps half: a test reads a pid's state through probe.mjs or ps_probe.py (ps under LC_ALL=C, alive, dead
// or unknown). A raw ps call reads a failed spawn, a nonzero exit or output that is not rows as a state. A fake ps a
// test writes, a mock of spawnSync, or a claim about production source is not a call.
const PYTHON_PS = /\bsubprocess\s*\.\s*(?:run|check_output|Popen)\s*\(\s*\[\s*(['"])(?:\/bin\/)?ps\1/;
const PROBE_ALLOW = /(?:\/\/|#)\s*probe-allow:\s*\S.+/;
export function rawPsLine(line) {
  if (/^\s*(?:\/\/|#|\*)/.test(line)) return false;
  return (/\b(?:spawn|spawnSync|spawnExited|execFile|execFileSync|exec|execSync)\s*\(\s*(['"`])(?:\/bin\/)?ps(?:\1|\s)/.test(line)
    || /(['"`])-c\1\s*,\s*(['"`])(?:[^'"`]*[;&|(]\s*)?(?:\/bin\/)?ps\s/.test(line)
    || PYTHON_PS.test(line))
    && !PROBE_ALLOW.test(line);
}
const RAW_PS_EXEMPT = new Set([...RAW_PGREP_EXEMPT, 'tests/helpers/ps_probe.py']);
function rawPsHits(sources) {
  return sources.filter(([f]) => f.startsWith('tests/') && /\.(?:mjs|cjs|js|py)$/.test(f) && !RAW_PS_EXEMPT.has(f))
    .flatMap(([f, s]) => {
      const lines = s.split('\n');
      const hits = new Set(lines.flatMap((l, i) => rawPsLine(l) ? [i] : []));
      // Python commonly puts argv on the next line; report the call's starting line.
      for (const match of s.matchAll(new RegExp(PYTHON_PS, 'g'))) {
        const start = s.slice(0, match.index).split('\n').length - 1;
        const end = start + match[0].split('\n').length;
        if (!/^\s*(?:\/\/|#|\*)/.test(lines[start]) && !lines.slice(start, end).some(l => PROBE_ALLOW.test(l))) hits.add(start);
      }
      return [...hits].sort((a, b) => a - b).map(i => `${f}:${i + 1}`);
    });
}
test('R5: a test reads a process through tests/helpers/probe.mjs, never raw ps', () => {
  assert.ok(rawPsLine("const r = spawnSync('ps', ['-o', 'pid=', '-p', pid], { encoding: 'utf8' });"));
  assert.ok(rawPsLine("const state = spawnSync('/bin/ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim();"));
  assert.ok(rawPsLine('const r = spawn("ps", ["-A", "-ww", "-o", "pid=,command="]);'));
  assert.ok(rawPsLine('execSync(`ps -o stat= -p ${pid}`)'));
  assert.ok(rawPsLine("spawnSync('sh', ['-c', 'ps -p $1 -o stat=', 'sh', pid])"));
  assert.ok(rawPsLine("spawnSync('sh', ['-c', 'kill -0 $pid && ps -p $pid'])"));
  assert.ok(!rawPsLine("writeFileSync(join(bin, 'ps'), script, { mode: 0o755 })"), 'a fake ps is not a probe');
  assert.ok(!rawPsLine("cp.spawnSync = (file, args) => file === '/bin/ps' && args[0] === '-axo' ? census : real(file, args);"), 'a mock of spawnSync is not a probe');
  assert.ok(!rawPsLine("spawnSync('sh', ['-c', 'command -v ps'])"), 'locating ps is not a probe');
  assert.ok(!rawPsLine("assert.match(source, /spawnSync\\('ps', \\['-axo'/)"), 'a claim about production source is not a probe');
  assert.ok(!rawPsLine("spawnSync('psql', ['-c', 'select 1'])"), 'another command');
  assert.ok(!rawPsLine("spawnSync('ps', ['-axo', 'pid='], { encoding: 'utf8' }) // probe-allow: evidence capture records the raw reading"));
  assert.deepEqual(rawPsHits(sources), []);
});

test('R5: Python ps probes in files and embedded scripts use the shared reading', () => {
  const raw = [
    "subprocess.run(['ps', '-o', 'stat=', '-p', str(pid)])",
    "subprocess.check_output(['/bin/ps', '-axo', 'pid='], text=True)",
    'with subprocess.Popen(["/bin/ps", "-axo", "pid="], stdout=subprocess.PIPE) as query:',
  ];
  for (const sample of raw) assert.ok(rawPsLine(sample), sample);
  assert.deepEqual(rawPsHits([
    ['tests/helpers/example.py', raw[0]],
    ['tests/example.test.mjs', `const script = \`\n${raw[1]}\n\`;`],
    ['ops/example.py', raw[2]],
    ['tests/multiline.py', "subprocess.run(\n    [\n        'ps', '-o', 'pid='])"],
    ['tests/allowed.py', "subprocess.run(\n    ['ps']) # probe-allow: captures the native error"],
  ]), ['tests/helpers/example.py:1', 'tests/example.test.mjs:2', 'tests/multiline.py:1']);
  for (const sample of [
    "pathlib.Path(bin, 'ps').write_text(script)",
    "subprocess.Popen = lambda *args, **kwargs: fake_query",
    "raise subprocess.CalledProcessError(7, ['/bin/ps'])",
    "assert.match(source, /subprocess\\.check_output\\(\\['\/bin\/ps'/)",
    "subprocess.run(['ps']) # probe-allow: replays the native failure",
    "subprocess.check_output(['/bin/ps']) // probe-allow: captures raw evidence",
    "subprocess.run(['psql', '-c', 'select 1'])",
  ]) assert.ok(!rawPsLine(sample), sample);
  assert.ok(rawPsLine("subprocess.run(['ps']) # probe-allow:"), 'an allowance needs a reason');
  assert.deepEqual(rawPsHits(sources), []);
});

// R5, the file half: a test that sees a file exist and parses it at once reads a half-written file as a verdict
// (BF-MVBW1RRJ3G8G: the parent parsed the start file before the child had written its JSON). So in tests/ a
// JSON.parse of a file guarded only by existsSync on it carries a safety-allow comment with its reason on the
// existsSync line: the writer publishes the file whole (tests/helpers/probe.mjs's publish, or a sibling write and a
// rename), or it has exited before the read. A reader that has to wait polls probe.mjs's readParsed, which answers
// null until the parse succeeds, and needs no existsSync. A Number, parseInt or unary plus of such a read is the
// same shape with no parse error to retry on (T-MVTP336SWRBL): Number('12') of a half-written pid 123 is another,
// possibly live, process, so a pid file is published by rename and read through readParsed(file, Number).
const SAFETY_ALLOW = /\/\/\s*safety-allow:\s*\S.+/;
const literally = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
// existsThenParse(lines, i): the path expression line i guards with existsSync and then parses, or null. The parse is
// JSON.parse, Number, parseInt, parseFloat or a unary plus of readFileSync on the same expression in the same
// statement: on the line, or on the next two lines when the statement runs on past the guard (`if (existsSync(f)) {`).
export function existsThenParse(lines, i) {
  const line = lines[i];
  if (/^\s*(?:\/\/|\*)/.test(line) || SAFETY_ALLOW.test(line)) return null;
  for (const m of line.matchAll(/\bexistsSync\s*\(\s*((?:[^()]|\([^()]*\))+?)\s*\)/g)) {
    const path = m[1].trim();
    const span = /;/.test(line.slice(m.index + m[0].length)) ? line : lines.slice(i, i + 3).join('\n');
    const read = `(?:\\w+\\.)?readFileSync\\s*\\(\\s*${literally(path)}\\s*[,)]`;
    const parsed = new RegExp(`(?:JSON\\.parse|Number|parseInt|parseFloat)\\s*\\(\\s*${read}`).test(span)
      || new RegExp(`(?:^|[(=,:?\\[]|\\breturn)\\s*\\+\\s*${read}`, 'm').test(span) // a unary plus, not a concatenation
      || new RegExp(`${read}[^;\\n]*JSON\\.parse\\b`).test(span);
    if (parsed) return path;
  }
  return null;
}
// The helper reads for the pollers; this file holds the rule's samples.
const EXISTS_PARSE_EXEMPT = new Set(['tests/helpers/probe.mjs', 'tests/static-safety.test.mjs']);
function existsThenParseHits(sources) {
  return sources.filter(([f]) => f.startsWith('tests/') && /\.(?:mjs|cjs|js)$/.test(f) && !EXISTS_PARSE_EXEMPT.has(f))
    .flatMap(([f, s]) => { const lines = s.split('\n'); return lines.flatMap((_, i) => existsThenParse(lines, i) ? [`${f}:${i + 1}`] : []); });
}
test('R5: a test never parses a file guarded only by existsSync on it', () => {
  const one = line => existsThenParse([line], 0);
  assert.equal(one("if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'))"), 'f');
  assert.equal(one("const calls = () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\\n').map(JSON.parse) : [];"), 'log', 'a JSON Lines log');
  assert.equal(one("const set = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];"), 'f', 'through the fs namespace');
  assert.equal(existsThenParse(['    if (existsSync(file)) {', "      const { supervisor } = JSON.parse(readFileSync(file, 'utf8'));", '    }'], 0), 'file', 'the parse on the guarded statement\'s next line');
  assert.equal(one("if (existsSync(join(dir, 'drained.json'))) end(JSON.parse(readFileSync(join(dir, 'drained.json'), 'utf8')).pid)"), "join(dir, 'drained.json')");
  assert.equal(one("if (existsSync(pidFile)) pid = Number(readFileSync(pidFile, 'utf8'))"), 'pidFile', 'a pid file read with Number: a half-written pid is another, possibly live, process');
  assert.equal(one("await endPids(pids.filter((file) => existsSync(file)).map((file) => Number(readFileSync(file, 'utf8'))));"), 'file', 'a teardown mapping the pid files that exist');
  assert.equal(one("const n = fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) : 0;"), 'file', 'a counter through the fs namespace');
  assert.equal(one("const pid = existsSync(f) ? +readFileSync(f, 'utf8') : null;"), 'f', 'unary plus is Number');
  assert.equal(one("if (existsSync(f)) pid = parseInt(readFileSync(f, 'utf8'), 10);"), 'f', 'parseInt stops at the first non-digit, so a prefix parses too');
  assert.equal(one("if (existsSync(f)) owned = JSON.parse(readFileSync(f, 'utf8')); // safety-allow: published whole by publish()"), null);
  assert.equal(one("const report = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null; // safety-allow: the audit ran with spawnSync, so it has exited"), null);
  assert.equal(one("while (!(owned = readParsed(identity))) await sleep(20);"), null, 'a reader that retries until the parse succeeds needs no existsSync');
  assert.equal(one("const pid = readParsed(pidFile, Number); if (pid !== null) await endPids([pid]);"), null, 'a pid file read through readParsed, whose writer publishes it by rename, needs no existsSync');
  assert.equal(one("const text = existsSync(f) ? readFileSync(f, 'utf8') : '';"), null, 'a text read is compared whole, not parsed');
  assert.equal(one("const state = existsSync(lock) ? JSON.parse(readFileSync(snapshot, 'utf8')) : null;"), null, 'a parse of another file');
  assert.equal(existsThenParse(["assert.ok(existsSync(file), 'the evidence is committed');", "const rows = JSON.parse(readFileSync(file, 'utf8'));"], 0), null, 'a guard that ends its statement gates nothing');
  assert.equal(one("// if (existsSync(f)) JSON.parse(readFileSync(f, 'utf8'))"), null, 'a comment');
  assert.equal(one("assert.ok((doc + readFileSync(other, 'utf8')).includes(claim), claim);"), null, 'a binary plus concatenates');
  assert.equal(one("const dir = existsSync(f) ? dirname(readFileSync(f, 'utf8')) : null;"), null, 'a call other than a number or JSON parse');
  assert.deepEqual(existsThenParseHits(sources), []);
});

// A file may exist but still be empty: Number('') is zero, which kill interprets as the caller's process group.
// Recognise direct file reads and local aliases passed to process.kill or endPids. Like the other source guards,
// this is a bounded syntax check, not a JavaScript control-flow analyser: use readPidFile for more complex flows.
function firstSignalArgument(source, start) {
  const closers = [')'];
  let quote;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if ('\'"`'.includes(c)) { quote = c; continue; }
    if (c === ',' && closers.length === 1) return source.slice(start, i);
    if ('([{'.includes(c)) closers.push(')]}'['([{'.indexOf(c)]);
    else if (')]}'.includes(c)) {
      if (closers.pop() !== c) return '';
      if (!closers.length) return source.slice(start, i);
    }
  }
  return '';
}
export function unsafePidFileLines(source) {
  const code = source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, match => match.replace(/[^\n]/g, ' '));
  const lines = [];
  for (const call of code.matchAll(/\b(?:process\.kill|endPids)\s*\(/g)) {
    const before = code.slice(0, call.index);
    const argument = firstSignalArgument(code, call.index + call[0].length).trim();
    const bindings = new Map();
    for (const binding of before.matchAll(/(?<![=!<>+\-*/%&|^])\b(?:(?:const|let|var)\s+)?(\w+)\s*=(?![=>])\s*([^;]+)/g)) {
      bindings.set(binding[1], binding[2]);
    }
    const fromFile = (expression, seen = new Set()) => {
      expression = expression.trim();
      if (/^(?:\w+\.)?(?:readFileSync|readParsed|read)\s*\(/.test(expression)) return true;
      const conversion = /^(?:Number|parseInt|parseFloat)\s*\(/.exec(expression);
      if (conversion) return fromFile(firstSignalArgument(expression, conversion[0].length), seen);
      if (expression.startsWith('+')) return fromFile(expression.slice(1), seen);
      if (/\.map\s*\(/.test(expression) && /\breadParsed\s*\(/.test(expression)) return true;
      if (expression.startsWith('[') && expression.endsWith(']')) return expression.slice(1, -1).split(',').some(item => fromFile(item, seen));
      const name = /^(\w+)(?:\.trim\(\))?$/.exec(expression)?.[1];
      if (!name || !bindings.has(name) || seen.has(name)) return false;
      seen.add(name);
      return fromFile(bindings.get(name), seen);
    };
    if (!fromFile(argument)) continue;
    // A positive condition must enclose this call; a previous, completed if does not guard a later signal.
    const condition = /\bif\s*\(([^{};]*)\)\s*(?:\{\s*)?(?:try\s*\{\s*)?$/.exec(before)?.[1];
    if (/^\w+$/.test(argument) && condition
      && new RegExp(`^\\s*(?:Number\\.is(?:Safe)?Integer\\(\\s*${argument}\\s*\\)\\s*&&\\s*)?${argument}\\s*>\\s*0\\s*$`).test(condition)) continue;
    lines.push(code.slice(0, call.index).split('\n').length);
  }
  return lines;
}
function unsafePidFileHits(sources) {
  return sources.filter(([f]) => f.startsWith('tests/') && /\.(?:mjs|cjs|js)$/.test(f) && f !== 'tests/static-safety.test.mjs')
    .flatMap(([f, s]) => unsafePidFileLines(s).map(line => `${f}:${line}`));
}
test('a teardown never signals a pid read from an empty pid file', t => {
  const root = trackedRepo(t, {
    'tests/direct.test.mjs': "t.after(() => process.kill(Number(readFileSync(file, 'utf8')), 'SIGKILL'));\n",
    'tests/alias.test.mjs': "const pid = Number(readFileSync(file, 'utf8'));\nt.after(() => process.kill(pid, 'SIGKILL'));\n",
    'tests/guarded.test.mjs': "const pid = Number(readFileSync(file, 'utf8'));\nt.after(() => { if (Number.isSafeInteger(pid) && pid > 0) { process.kill(pid, 'SIGKILL'); } });\n",
    'tests/helper.test.mjs': "const pid = readPidFile(file);\nt.after(() => { if (pid !== null) process.kill(pid, 'SIGKILL'); });\n",
    'tests/wait.test.mjs': "t.after(async () => { await endPids(files.map(file => readParsed(file, Number)).filter(pid => pid !== null)); });\n",
  });
  assert.deepEqual(unsafePidFileHits(discoverSources(root)), ['tests/alias.test.mjs:2', 'tests/direct.test.mjs:1', 'tests/wait.test.mjs:1']);
  assert.deepEqual(unsafePidFileLines("const text = fs.readFileSync(file, 'utf8');\nprocess.kill(Number(text));"), [2]);
  assert.deepEqual(unsafePidFileLines("const pid = readParsed(file, Number);\nif (pid > 0) try { process.kill(pid); } catch {}"), []);
  assert.deepEqual(unsafePidFileLines("const pid = Number(readFileSync(file));\nif (pid > 0) { seen(pid); }\nprocess.kill(pid);"), [3]);
  assert.deepEqual(unsafePidFileLines("const pid = Number(readFileSync(file));\nif (pid > 0 || force) process.kill(pid);"), [2]);
  assert.deepEqual(unsafePidFileLines("process.kill(Number(\n  fs.readFileSync(join(base, 'pid'), 'utf8')\n), 'SIGKILL');"), [1]);
  assert.deepEqual(unsafePidFileLines("const pid = Number(\n readFileSync(file, 'utf8')\n);\nprocess.kill(pid);"), [4]);
  assert.deepEqual(unsafePidFileLines("const pid = Number(readFileSync(file));\nif (!(pid > 0)) process.kill(pid);"), [2]);
  assert.deepEqual(unsafePidFileHits(sources), []);
});

// R2 (docs/research/test-reliability.md): fixture git is hermetic. Git's detached auto-maintenance, started by a
// commit, fetch or push, kept writing into fixtures after their test ended (BF-MUZGHYVXR4BB, BF-MVFC51PRDC2J), and
// maintenance on a bare fixture rewrote objects its hardlinked clones shared (BF-MV4B83QN7SQY). So a line that
// creates a repository (a `git init` or `git clone` call, in JavaScript or shell form, or an `['init', '-q', ...]`
// argument array) sets maintenance.auto=false and gc.auto=0 on the same line, through tests/helpers/hermetic-git.mjs
// (hermeticGit(dir)), tests/helpers/hermetic-git.sh (hermetic_git dir) or two config calls, before any commit,
// fetch or push on that line; a clone also passes --no-hardlinks or --no-local. A claim about a command's text
// carries a hermetic-allow comment with its reason on the same line.
const FIXTURE_GIT_CALL = /(?<!-q?m(?:['"])\s*,\s*)(?<!\w)(['"])(init|clone)\1\s*(?:,|[)\]])/g;
const FIXTURE_GIT_SHELL = /\bgit\s+(?:-[cC]\s+\S+\s+)*(init|clone)\b/g;
const HERMETIC_MARK = /\bhermeticGit\s*\(|\bhermetic_git\b|\bmaintenance\.auto\b/;
// fixtureGitLine <line>: the subcommands of each repository the line creates, in order; [] for a line that creates none.
export function fixtureGitLine(line) {
  if (/^\s*(?:\/\/|#|\*)/.test(line)) return [];
  const calls = /\bgit\b/.test(line) || /\[\s*(['"])(?:init|clone)\1\s*,\s*(['"])-/.test(line)
    ? [...line.matchAll(FIXTURE_GIT_CALL)].map(m => ({ index: m.index, sub: m[2] })) : [];
  const shell = [...line.matchAll(FIXTURE_GIT_SHELL)].map(m => ({ index: m.index, sub: m[1] }));
  return [...calls, ...shell].sort((a, b) => a.index - b.index);
}
// unhermeticGitLine <line>: why the line breaks the rule, or null. The config marker has to follow each creation on
// the same line, with no commit, fetch, push or pull between the two.
export function unhermeticGitLine(line) {
  if (/(?:\/\/|#)\s*hermetic-allow:\s*\S.+/.test(line)) return null;
  for (const { index, sub } of fixtureGitLine(line)) {
    const rest = line.slice(index), at = rest.search(HERMETIC_MARK);
    if (at < 0) return `${sub} without hermeticGit`;
    const between = rest.slice(0, at);
    if (/\b(?:commit|fetch|push|pull)\b/.test(between)) return `${sub} commits before hermeticGit`;
    if (sub === 'clone' && !/--no-(?:hardlinks|local)\b/.test(between)) return 'clone with hardlinks';
    if (!/\bhermeticGit\s*\(|\bhermetic_git\b/.test(rest) && !/\bgc\.auto\b/.test(rest)) return `${sub} sets maintenance.auto without gc.auto`;
  }
  return null;
}
// The helpers own the config; this file holds the rule's samples.
const HERMETIC_EXEMPT = new Set(['tests/helpers/hermetic-git.mjs', 'tests/helpers/hermetic-git.sh', 'tests/static-safety.test.mjs']);
function unhermeticGitHits(sources) {
  return sources.filter(([f]) => f.startsWith('tests/') && /\.(?:mjs|cjs|js|sh|zsh|bash|py)$/.test(f) && !HERMETIC_EXEMPT.has(f))
    .flatMap(([f, s]) => s.split('\n').flatMap((l, i) => { const why = unhermeticGitLine(l); return why ? [`${f}:${i + 1}: ${why}`] : []; }));
}
test('R2: fixture git is hermetic', t => {
  assert.deepEqual(fixtureGitLine("git('init', '-q', '-b', 'staging', main);").map(c => c.sub), ['init']);
  assert.deepEqual(fixtureGitLine("assert.equal(spawnSync('git', ['init', '-q', root], { env }).status, 0);").map(c => c.sub), ['init']);
  assert.deepEqual(fixtureGitLine("git(base, 'clone', '-q', origin, other); git(base, 'init', '-q', '--bare', remote);").map(c => c.sub), ['clone', 'init']);
  assert.deepEqual(fixtureGitLine("for (const a of [['init', '-q', '--bare', origin], ['-C', main, 'commit', '-q', '-m', 'x']]) {").map(c => c.sub), ['init'], 'an argument array without git on its line');
  assert.deepEqual(fixtureGitLine('git init -q --bare "$ORIGIN"').map(c => c.sub), ['init']);
  assert.deepEqual(fixtureGitLine('git -C "$BASE" clone -q "$ORIGIN" "$MAIN"').map(c => c.sub), ['clone']);
  assert.deepEqual(fixtureGitLine("git(dir, 'commit', '-q', '-m', 'init');"), [], 'a commit message is not a subcommand');
  assert.deepEqual(fixtureGitLine("const r = p.cli('init', p.file);"), [], 'a run init is not git');
  assert.deepEqual(fixtureGitLine("spawnSync('node', [RUN, 'init', FIXTURE, runId]);"), [], 'neither is an argument array without git');
  assert.deepEqual(fixtureGitLine("// a fixture `git init` follows"), [], 'a comment');
  assert.equal(unhermeticGitLine("git('init', '-q', '-b', 'staging', main); hermeticGit(main);"), null);
  assert.equal(unhermeticGitLine("git('init', '-q', '-b', 'staging', main);"), 'init without hermeticGit');
  assert.equal(unhermeticGitLine("git('init', '-q'); git('add', '.'); git('commit', '-qm', 'base'); hermeticGit(dir);"), 'init commits before hermeticGit');
  assert.equal(unhermeticGitLine("git('init', '-q', '--bare', origin); hermeticGit(origin); git('push', '-qu', 'origin', 'staging');"), null, 'a push after the config');
  assert.equal(unhermeticGitLine("git('clone', '-q', '--no-hardlinks', origin, other); hermeticGit(other);"), null);
  assert.equal(unhermeticGitLine("git('clone', '-q', origin, other); hermeticGit(other);"), 'clone with hardlinks');
  assert.equal(unhermeticGitLine("git(dir, ['init', '-q']); git(dir, ['config', 'maintenance.auto', 'false']); git(dir, ['config', 'gc.auto', '0']);"), null, 'two config calls');
  assert.equal(unhermeticGitLine("git(dir, ['init', '-q']); git(dir, ['config', 'maintenance.auto', 'false']);"), 'init sets maintenance.auto without gc.auto');
  assert.equal(unhermeticGitLine('git init -q --bare "$ORIGIN"; hermetic_git "$ORIGIN"'), null);
  assert.equal(unhermeticGitLine('git clone -q -b staging "$ORIGIN" "$MAIN"; hermetic_git "$MAIN"'), 'clone with hardlinks');
  assert.equal(unhermeticGitLine("assert.match(r.stderr, /git clone .* ~\\/orbit-dev/); // hermetic-allow: a claim about the message"), null);
  const root = trackedRepo(t, {
    'tests/loose.test.mjs': "import { hermeticGit } from './helpers/hermetic-git.mjs';\ngit('init', '-q', '-b', 'main', main);\ngit('clone', '-q', '--no-hardlinks', main, other); hermeticGit(other);\n",
    'tests/tight.test.mjs': "import { hermeticGit } from './helpers/hermetic-git.mjs';\ngit('init', '-q', '-b', 'main', main); hermeticGit(main);\n",
    'tests/hooks/loose.test.sh': '. "$HERE/../helpers/hermetic-git.sh"\ngit init -q "$PROJ"\n',
    'tests/helpers/hermetic-git.mjs': "execFileSync('git', ['-C', dir, 'config', 'maintenance.auto', 'false']);\n",
    'docs/git.md': 'Run `git init -q` first.\n',
  });
  assert.deepEqual(unhermeticGitHits(discoverSources(root)), ['tests/hooks/loose.test.sh:2: init without hermeticGit', 'tests/loose.test.mjs:2: init without hermeticGit']);
  assert.deepEqual(unhermeticGitHits(sources), []);
});

// R2 also requires a fixture's own author identity: a developer's global gitconfig can hide a missing one.
// Look through relative tests/ imports because wrappers and written gitconfigs often live in helpers.
export function missingFixtureIdentityHits(sources) {
  const files = new Map(sources.filter(([file]) => file.startsWith('tests/') && /\.(?:mjs|cjs|js|sh|bash|zsh)$/.test(file)));
  const hasIdentity = (file, seen = new Set()) => {
    if (seen.has(file) || !files.has(file)) return false;
    seen.add(file);
    const source = files.get(file);
    if (/\buser\.email\b|\bGIT_(?:AUTHOR|COMMITTER)_EMAIL\b|(?:^|\n|\\n)(?:[ \t]|\\t)*email\s*=/m.test(source)) return true;
    for (const match of source.matchAll(/\b(?:import|export)\s+(?:[^;'"]*?\s+from\s*)?['"](\.[^'"]+)['"]|\b(?:import|require)\s*\(\s*['"](\.[^'"]+)['"]/g)) {
      const imported = posix.normalize(posix.join(posix.dirname(file), match[1] ?? match[2]));
      if (imported.startsWith('tests/') && hasIdentity(imported, seen)) return true;
    }
    return false;
  };
  return [...files].filter(([file, source]) => {
    if (file === 'tests/static-safety.test.mjs') return false; // This rule's samples.
    if (/(?:\/\/|\/\*|#)[ \t]*identity-allow:[ \t]*[^\s*][^\n]*/.test(source)) return false;
    const code = source.replace(/^\s*(?:\/\/|#)[^\n]*/gm, '');
    const commits = /(['"])commit\1|\bgit\s+[^\n;&|]*\bcommit\b/.test(code);
    return commits && !hasIdentity(file);
  }).map(([file]) => `${file}: commits without its own author identity`);
}
test('a fixture commit names its own author identity', t => {
  const commit = "execFileSync('git', ['-C', repo, 'commit', '-q', '-m', 'a']);\n";
  const root = trackedRepo(t, {
    'tests/missing.test.mjs': "import { hermeticGit } from './helpers/hermetic-git.mjs';\n" + commit,
    'tests/call.test.mjs': "execFileSync('git', ['-C', repo, '-c', 'user.email=fixture@localhost.invalid', 'commit', '-qm', 'a']);\n",
    'tests/helper.test.mjs': "import {\n  fixture,\n} from './helpers/fixture.mjs';\n" + commit,
    'tests/helpers/fixture.mjs': "export { fixture } from './config.mjs';\n",
    'tests/helpers/config.mjs': String.raw`writeFileSync(config, '[user]\n\temail = fixture@localhost.invalid\n');`,
    'tests/helpers/hermetic-git.mjs': "execFileSync('git', ['-C', dir, 'config', 'maintenance.auto', 'false']);\n",
    'tests/author.test.mjs': "const env = { GIT_AUTHOR_EMAIL: 'fixture@localhost.invalid' };\n" + commit,
    'tests/committer.test.mjs': "const env = { GIT_COMMITTER_EMAIL: 'fixture@localhost.invalid' };\n" + commit,
    'tests/allowed.test.mjs': '// identity-allow: the parent fixture supplies the gitconfig\n' + commit,
    'tests/shell.sh': 'git -C "$repo" commit -qm a\n',
    'tests/shell-identity.sh': 'git -c user.email=fixture@localhost.invalid commit -qm a\n',
    'tests/outside.test.mjs': "import '../runtime.mjs';\n" + commit,
    'runtime.mjs': "const env = { GIT_AUTHOR_EMAIL: 'outside@localhost.invalid' };\n",
    'tests/cycle.test.mjs': "import './helpers/cycle.mjs';\n" + commit,
    'tests/helpers/cycle.mjs': "import '../cycle.test.mjs';\n",
    'tests/not-a-comment.test.mjs': "const note = 'identity-allow: missing comment';\n" + commit,
    'tests/empty-allow.test.mjs': '// identity-allow: \n' + commit,
    'tests/missing-import.test.mjs': "import './helpers/absent.mjs';\n" + commit,
    'tests/no-commit.test.mjs': "execFileSync('git', ['status']);\n",
    'tests/static-safety.test.mjs': commit,
  });
  assert.deepEqual(missingFixtureIdentityHits(discoverSources(root)), [
    'tests/cycle.test.mjs', 'tests/empty-allow.test.mjs', 'tests/missing-import.test.mjs',
    'tests/missing.test.mjs', 'tests/not-a-comment.test.mjs', 'tests/outside.test.mjs', 'tests/shell.sh',
  ].map(file => `${file}: commits without its own author identity`));
  assert.deepEqual(missingFixtureIdentityHits(sources), []);
});

// R3 (docs/research/test-reliability.md): a test file that starts a process group (a Node spawn with detached: true,
// or setsid) and removes a folder owns those groups through tests/helpers/owned-processes.mjs, whose teardown ends
// them and waits for their reaping before it removes the folder. A detached git HEAD, or a group a reaper of its own
// already owns, carries an owned-allow comment with its reason on the same line.
export function groupSpawnLine(line) {
  return (/\bdetached\s*:\s*true\b/.test(line) || /\bos\.setsid\(\)|(['"`])setsid\1/.test(line))
    && !/\/\/\s*owned-allow:\s*\S.+/.test(line);
}
// The helper is the owner; this file holds the rule's samples.
const OWNED_EXEMPT = new Set(['tests/helpers/owned-processes.mjs', 'tests/static-safety.test.mjs']);
function unownedGroupFiles(sources) {
  return sources.filter(([f]) => f.startsWith('tests/') && /\.(?:mjs|cjs|js)$/.test(f) && !OWNED_EXEMPT.has(f))
    .filter(([, s]) => s.split('\n').some(groupSpawnLine) && /\b(?:rmSync|removeTree)\s*\(/.test(s) && !/owned-processes\.mjs['"]/.test(s))
    .map(([f]) => f);
}
test('R3: a spawning test reaps its groups before rmSync', t => {
  assert.ok(groupSpawnLine("const child = spawn('zsh', ['-f', '-c', script], { cwd, env, detached: true });"));
  assert.ok(groupSpawnLine("spawnSync('python3', ['-c', 'import os, sys; os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])', 'zsh'])"));
  assert.ok(groupSpawnLine("spawn('setsid', ['zsh', '-f'])"));
  assert.ok(!groupSpawnLine("fx.add('loose', { detached: true }); // owned-allow: a detached git HEAD, not a process"));
  assert.ok(!groupSpawnLine("const child = spawn('zsh', ['-f'], { cwd, env });"), 'a child in the runner\'s own group dies with the spawn');
  const root = trackedRepo(t, {
    'tests/unowned.test.mjs': "const c = spawn('zsh', [], { detached: true });\nt.after(() => rmSync(base, { recursive: true }));\n",
    'tests/owned.test.mjs': "import { ownedProcesses } from './helpers/owned-processes.mjs';\nconst c = spawn('zsh', [], { detached: true });\nownedProcesses(t, base)(c.pid);\n",
    'tests/no-removal.test.mjs': "const c = spawn('zsh', [], { detached: true });\n",
  });
  assert.deepEqual(unownedGroupFiles(discoverSources(root)), ['tests/unowned.test.mjs']);
  assert.deepEqual(unownedGroupFiles(sources), []);
});

// R3's siblings (T-MVSR1A1AWNLU): a child in the runner's own process group is waited for, not only signalled, before
// its folder goes. kill() only sends the signal, so a child still writing (or one of its own children) raced an rmSync
// in the same hook (ENOTEMPTY, BF-MVHBIAXJUL0X). An after hook that calls .kill( on a child and then removes a folder
// awaits between the two (the child's exit), or the test spawns the child detached and ends it through
// tests/helpers/owned-processes.mjs. process.kill(pid) signals a pid, not a child whose exit can be awaited, so a
// hook that signals one (a grandchild read from a pid file, or a group as -pgid) waits the same way before it removes
// the folder: endPids or endGroups in the helper, or its own bounded liveness poll (T-MVSVUVCCYK0F).
// afterHooks <source>: [line, code] for each after/afterEach call, its code running to the parenthesis that closes
// the call, with strings, template text and comments blanked. A call whose close the scan cannot find (a bracket in a
// regex literal) is left out.
export function afterHooks(source) {
  return [...source.matchAll(/\bafter(?:Each)?\s*\(/g)].flatMap((m) => {
    const closers = [')'];
    let code = '';
    for (let i = m.index + m[0].length; i < source.length; i++) {
      const c = source[i];
      if (closers.at(-1) === '`') {
        if (c === '\\') i++;
        else if (c === '`') closers.pop();
        else if (c === '$' && source[i + 1] === '{') { closers.push('}'); i++; }
      } else if (c === "'" || c === '"') {
        for (i++; i < source.length && source[i] !== c && source[i] !== '\n'; i++) if (source[i] === '\\') i++;
        code += ' ';
      } else if (c === '`') closers.push('`');
      else if (source.startsWith('//', i)) { i = (source.indexOf('\n', i) + 1 || source.length) - 1; code += ' '; }
      else if (source.startsWith('/*', i)) {
        const end = source.indexOf('*/', i + 2);
        if (end < 0) return [];
        i = end + 1; code += ' ';
      } else if ('([{'.includes(c)) { closers.push(')]}'['([{'.indexOf(c)]); code += c; }
      else if (')]}'.includes(c)) {
        if (closers.pop() !== c) return [];
        if (!closers.length) return [[source.slice(0, m.index).split('\n').length, code]];
        code += c;
      } else code += c;
    }
    return [];
  });
}
// A removal in the hook with a .kill( (a child's, or process.kill) before it and no await between that kill and the
// removal.
export function unwaitedKill(code) {
  return [...code.matchAll(/\b(?:rmSync|removeTree)\s*\(/g)].some((rm) => {
    const before = code.slice(0, rm.index);
    const kill = [...before.matchAll(/\.kill\s*\(/g)].at(-1);
    return Boolean(kill) && !/\bawait\b/.test(before.slice(kill.index));
  });
}
function unwaitedKillHooks(sources) {
  return sources.filter(([f]) => f.startsWith('tests/') && /\.(?:mjs|cjs|js)$/.test(f) && f !== 'tests/static-safety.test.mjs')
    .flatMap(([f, s]) => afterHooks(s).filter(([, code]) => unwaitedKill(code)).map(([line]) => `${f}:${line}`));
}
test('a teardown waits for a killed child before it removes the folder', t => {
  assert.deepEqual(afterHooks("t.after(() => { k.kill(')'); rmSync(base); }); rmSync(other);\n"), [[1, '() => { k.kill( ); rmSync(base); }']]);
  assert.deepEqual(afterHooks('t.after(() => k.kill(/[(]/));\n'), [], 'a hook whose close the scan cannot find is left out');
  assert.ok(unwaitedKill("() => { for (const k of kids) k.kill('SIGKILL'); rmSync(state, { recursive: true }); }"));
  assert.ok(unwaitedKill('async () => { await settle(); agent.kill(); w.kill(); rmSync(base); }'), 'the await comes before the kill');
  assert.ok(!unwaitedKill('async () => { const gone = once(k, "exit"); k.kill(); await gone; rmSync(base); }'));
  assert.ok(!unwaitedKill('() => k.kill()'), 'no removal');
  const root = trackedRepo(t, {
    'tests/kills.test.mjs': "const k = spawn('sleep', ['60']);\nt.after(() => {\n  k.kill();\n  rmSync(base, { recursive: true });\n});\n",
    'tests/awaits.test.mjs': "const k = spawn('sleep', ['60']);\nt.after(async () => { const gone = once(k, 'exit'); k.kill(); await gone; rmSync(base); });\n",
    'tests/owned.test.mjs': "import { ownedProcesses } from './helpers/owned-processes.mjs';\nconst track = ownedProcesses(t, base);\nconst k = spawn('sleep', ['60'], { detached: true }); track(k.pid);\n",
    'tests/late-await.test.mjs': "const k = spawn('sleep', ['60']);\nt.after(async () => { k.kill(); rmSync(base); await settle(); });\n",
  });
  assert.deepEqual(unwaitedKillHooks(discoverSources(root)), ['tests/kills.test.mjs:2', 'tests/late-await.test.mjs:2']);
  assert.deepEqual(unwaitedKillHooks(sources), []);
});
test('a teardown waits for a signalled pid before it removes the folder', t => {
  assert.ok(unwaitedKill('() => { try { process.kill(pid, "SIGKILL"); } catch {} rmSync(base); }'), 'a pid from a file, signalled and removed in one turn');
  assert.ok(unwaitedKill('() => { try { process.kill(-child.pid, "SIGTERM"); } catch {} rmSync(dir, { recursive: true }); }'), 'a group, the same');
  assert.ok(unwaitedKill('async () => { process.kill(pid, "SIGKILL"); rmSync(base); await gone(pid); }'), 'an await only after the removal');
  assert.ok(!unwaitedKill('async () => { process.kill(pid, "SIGKILL"); while (pidAlive(pid)) await sleep(20); rmSync(base); }'), 'a liveness wait between the two');
  assert.ok(!unwaitedKill('async () => { await endPids([pid]); rmSync(base); }'), 'the helper signals and waits');
  assert.ok(!unwaitedKill('() => { process.kill(pid, 0); }'), 'a liveness probe with no removal');
  const root = trackedRepo(t, {
    'tests/signals.test.mjs': "const pid = Number(readFileSync(file, 'utf8'));\nt.after(() => {\n  try { process.kill(pid, 'SIGKILL'); } catch {}\n  rmSync(base, { recursive: true });\n});\n",
    'tests/group.test.mjs': "const c = spawn('zsh', [], { detached: true });\nt.after(() => { try { process.kill(-c.pid, 'SIGTERM'); } catch {} rmSync(dir); });\n",
    'tests/polls.test.mjs': "t.after(async () => { process.kill(pid, 'SIGKILL'); while (pidAlive(pid)) await sleep(20); rmSync(base); });\n",
    'tests/helper.test.mjs': "import { endPids } from './helpers/owned-processes.mjs';\nt.after(async () => { await endPids([pid]); rmSync(base); });\n",
    'tests/late-await.test.mjs': "t.after(async () => { process.kill(pid, 'SIGKILL'); rmSync(base); await gone(pid); });\n",
  });
  assert.deepEqual(unwaitedKillHooks(discoverSources(root)), ['tests/group.test.mjs:2', 'tests/late-await.test.mjs:1', 'tests/signals.test.mjs:2']);
  assert.deepEqual(unwaitedKillHooks(sources), []);
});

// Sleeping shell gates need their own deadline: the node runner's timeout disappears if it is killed.
function unboundedFileWaitHits(sources) {
  const conditionBound = /(?:EPOCHREALTIME|SECONDS|\w*deadline\w*)[\s\S]*(?:[<>]|-lt|-le|-gt|-ge)|(?:[<>]|-lt|-le|-gt|-ge)[\s\S]*\w*deadline\w*/;
  // Body bounds must refuse to continue: a comparison or a variable named deadline alone is not a bound.
  const clockGuard = /(?:EPOCHREALTIME|EPOCHSECONDS|SECONDS|\w*deadline\w*)[^;\n]*(?:[<>]|-lt|-le|-gt|-ge)[^;\n]*\)\)[^;\n]*\|\|(?:[^;\n]*exit|\s*\{[^}]*\bexit)/;
  const countGuard = /\[[^;\n]*(?:-lt|-le|-gt|-ge)[^;\n]*\w*deadline\w*[^;\n]*\][^;\n]*\|\|[^;\n]*exit/;
  return sources.filter(([file]) => file.startsWith('tests/') && file !== 'tests/static-safety.test.mjs')
    .flatMap(([file, source]) => {
      // Embedded shell scripts often spell newlines as literal backslash-n; preserve offsets for file:line.
      const code = source.replace(/\\n/g, '  ');
      return [...code.matchAll(/\b(?:while|until)\s+(\[\[?[^;]*?);\s*do\b([\s\S]*?)\bdone\b/g)]
        .filter(([, condition, body]) => /\bsleep\s/.test(body)
          && /^\[\[?\s*!?\s*-[efs]\s+/.test(condition)
          && !conditionBound.test(condition) && !clockGuard.test(body) && !countGuard.test(body))
        .map(match => `${file}:${source.slice(0, match.index).split('\n').length}`);
    });
}

test('a shell wait for a file in a test is bounded', () => {
  const bare = [
    'while [[ ! -e x ]]; do sleep 0.05; done',
    'until [[ -e x ]]; do sleep 0.05; done',
    'while [ ! -e x ]; do sleep 0.05; done',
  ];
  assert.deepEqual(unboundedFileWaitHits([['tests/gates.mjs', bare.join('\n')]]),
    ['tests/gates.mjs:1', 'tests/gates.mjs:2', 'tests/gates.mjs:3']);
  const bounded = [
    'while [[ ! -e x && -d dir ]] && (( EPOCHREALTIME < deadline )); do sleep 0.05; done',
    'until [[ -e x || ! -d dir ]] || (( EPOCHREALTIME >= deadline )); do sleep 0.05; done',
    'while [ ! -e x ] && [ -d dir ] && [ "$SECONDS" -lt "$deadline" ]; do sleep 0.05; done',
  ];
  assert.deepEqual(unboundedFileWaitHits([['tests/gates.mjs', bounded.join('\n')]]), []);
  assert.deepEqual(unboundedFileWaitHits([['tests/other.mjs',
    'while [[ $n -lt 4 ]]; do sleep 0.05; done\nwhile [[ ! -e x ]]; do echo waiting; done']]), []);
  assert.deepEqual(unboundedFileWaitHits([['ops/runtime.zsh', bare.join('\n')]]), []);
  assert.deepEqual(unboundedFileWaitHits([['tests/embedded.mjs', 'header\\n' + bare[0]]]), ['tests/embedded.mjs:1']);
  assert.deepEqual(unboundedFileWaitHits([['tests/gates.mjs', 'while [[ ! -e deadline ]]; do sleep 0.05; done']]), ['tests/gates.mjs:1']);
  assert.deepEqual(unboundedFileWaitHits([['tests/gates.mjs', 'while [[ ! -e x && -d dir ]]; do sleep 0.05; done']]), ['tests/gates.mjs:1']);
  assert.deepEqual(unboundedFileWaitHits(sources), []);
});

test('a shell wait for a regular or nonempty file in a test is bounded', () => {
  for (const form of ['while [[ ! -f x ]]', 'while [ -f x ]', 'until [[ -f x ]]', 'while [[ ! -s x ]]', 'until [ -s x ]', 'while [[ -s x ]]']) {
    const bare = form + '; do sleep 0.01; done';
    assert.deepEqual(unboundedFileWaitHits([['tests/gates.mjs', bare]]), ['tests/gates.mjs:1'], form);
    assert.deepEqual(unboundedFileWaitHits([['tests/gates.mjs', form + '; do (( SECONDS < deadline )) || exit 1; sleep 0.01; done']]), []);
    assert.deepEqual(unboundedFileWaitHits([['tests/gates.mjs', form + ' && [ "$count" -lt "$deadline" ]; do sleep 0.01; done']]), []);
    assert.deepEqual(unboundedFileWaitHits([['tests/gates.mjs', form + '; do (( SECONDS < deadline )); sleep 0.01; done']]), ['tests/gates.mjs:1']);
    assert.deepEqual(unboundedFileWaitHits([['tests/gates.mjs', form + '; do kill -STOP "$$"; done']]), []);
  }
  assert.deepEqual(unboundedFileWaitHits(sources), []);
});
