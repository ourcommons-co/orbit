// Dedicated sibling fixtures; the existing BACKLOG and prompt PTY helpers stay separate.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnExited } from './child-status.mjs';

const ops = new URL('../../ops/', import.meta.url).pathname;
const driver = new URL('./sibling-producer-pty.py', import.meta.url).pathname;
export const shellQuote = s => `'${s.replaceAll("'", "'\\''")}'`;
const realFzf = spawnSync('sh', ['-c', 'command -v fzf'], { encoding: 'utf8' }).stdout.trim();
export const NO_SIBLING_PTY = !realFzf || spawnSync('sh', ['-c', 'command -v zsh']).status !== 0;

export function siblingPicker(fx, { producer = '', shellProducer, command, setup = '', keys, producerExit = 0, extraArgs = '', producerArg = '', initialEofBarrier = false, publications = [], expectedError }) {
  const directory = mkdtempSync(join(fx.base, 'sibling-'));
  const gate = join(directory, 'gate.mjs');
  writeFileSync(gate, `import { existsSync, writeFileSync } from 'node:fs';
    const directory = ${JSON.stringify(directory)};
    writeFileSync(directory + '/started', 'ready');
    while (!existsSync(directory + '/release')) await new Promise(r => setTimeout(r, 5));
  `);
  const q = shellQuote;
  const script = `source ${q(join(ops, 'agents.zsh'))}
    node() {
      if [[ $1 == ${q(producer.startsWith('/') ? producer : join(ops, producer))} && " $* " == *${q(producerArg)}* ]]; then
        command node --import ${q(gate)} "$@" ${extraArgs}
        local result=$?
        print -r -- "$result" > ${q(join(directory, 'exited.new'))}
        mv -- ${q(join(directory, 'exited.new'))} ${q(join(directory, 'exited'))}
        ${initialEofBarrier ? `# Keep the initial pipe open after its rows and exit marker are visible.
        gate_deadline=$(( SECONDS + 120 ))
        while [[ ! -f ${q(join(directory, 'eof-release'))} ]]; do
          [[ -d ${q(directory)} ]] && (( SECONDS < gate_deadline )) || exit 1
          sleep 0.01
        done
        [[ -d ${q(directory)} ]] || exit 1` : ''}
        return "$result"
      fi
      command node "$@"
    }
    ${shellProducer ? `functions[_fixture_producer]=$functions[${shellProducer}]
    ${shellProducer}() {
      command node ${q(gate)} </dev/null 2>/dev/null
      _fixture_producer "$@"
      local result=$?
      print -r -- "$result" > ${q(join(directory, 'exited.new'))}
      mv -- ${q(join(directory, 'exited.new'))} ${q(join(directory, 'exited'))}
      ${initialEofBarrier ? `# Shell producers can also publish rows before closing their pipe.
      gate_deadline=$(( SECONDS + 120 ))
      while [[ ! -f ${q(join(directory, 'eof-release'))} ]]; do
        [[ -d ${q(directory)} ]] && (( SECONDS < gate_deadline )) || exit 1
        sleep 0.01
      done
      [[ -d ${q(directory)} ]] || exit 1` : ''}
      return "$result"
    }` : ''}
    fzf() {
      # MINT's first name box is stubbed; its work-type picker is real.
      if [[ "$*" == *'mint a backlog task'* ]]; then print -r -- 'Fixture title'; return 0; fi
      gate_deadline=$(( SECONDS + 120 ))
      while [[ ! -f ${q(join(directory, 'started'))} ]]; do
        [[ -d ${q(directory)} ]] && (( SECONDS < gate_deadline )) || exit 1
        sleep 0.01
      done
      [[ -d ${q(directory)} ]] || exit 1
      command ${q(realFzf)} "$@" ${initialEofBarrier ? `--bind=${q(`ctrl-g:execute-silent(touch ${q(join(directory, 'eof-release'))})`)}` : ''}
    }
    ${setup}
    ${command}
    print PICKER_RETURNED
  `;
  const r = spawnExited('python3', [driver, JSON.stringify({ script, directory, keys, producerExit, initialEofBarrier, publications, expectedError })], {
    cwd: fx.main, env: { ...fx.env, TERM: 'xterm-256color', FZF_DEFAULT_OPTS: '', FZF_DEFAULT_OPTS_FILE: '' },
    // Raw-mode readiness and each expected publication renew a ten-second phase once.
    // Include the original five-second teardown margin in the outer hard bound.
    encoding: 'utf8', timeout: 15000 + (publications.length + (publications.length ? 1 : 0)) * 10000,
  });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const result = JSON.parse(r.stdout);
  assert.deepEqual(result.events.slice(0, 2), ['producer-started-before-raw', 'producer-exited-after-raw']);
  return result;
}

export function memorySnapshot(fx) {
  mkdirSync(fx.cache, { recursive: true });
  writeFileSync(join(fx.cache, 'snapshot.json'), JSON.stringify({ files: {
    'MEMORY.md': { text: '## Reference\n[Fixture](topic.md) - open this topic\n' },
    'topic.md': { text: '---\nname: Fixture\ndescription: Fixture topic\nmetadata:\n  type: reference\n---\nMEMORY_BODY\n' },
  } }));
}
