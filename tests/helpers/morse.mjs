// A decision by Morse names its running host generation (lib/morse/broker.mjs decide): tests that decide as Morse
// start a host generation first, as the host does.
import { decide } from '../../lib/morse/broker.mjs';
import { startHost } from '../../lib/morse/host.mjs';
import { load } from '../../lib/morse/store.mjs';

export function morseDecide(dir, args) {
  const host = load(dir).state.host;
  const generation = host.state === 'running' && host.pid === process.pid ? host.generation : startHost(dir).generation;
  return decide(dir, { ...args, by: 'morse', generation });
}
