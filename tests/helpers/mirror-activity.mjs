// AgentMessage payloads shaped like the entries mirror 0.1.1 writes while a turn runs, for the activity reader's tests.
// The field numbers were read from live sessions in Mirror's agent store on 2026-11-04 (lib/mirror-adapter.mjs,
// decodeActivity). This encoder is hand-written, not the release's descriptors, so it pins the shape Orbit observed.
const varint = (n) => {
  const out = [];
  let v = BigInt(n);
  do { let b = Number(v & 0x7fn); v >>= 7n; if (v) b |= 0x80; out.push(b); } while (v);
  return out;
};
const int = (number, n) => [...varint((number << 3) | 0), ...varint(n)];
const bytes = (number, value) => {
  const body = typeof value === 'string' ? [...Buffer.from(value)] : value;
  return [...varint((number << 3) | 2), ...varint(body.length), ...body];
};

const SECONDS = 1793752975;
const envelope = (id, rest) => Uint8Array.from([...bytes(2, id), ...bytes(3, [...int(1, SECONDS), ...int(2, 129409000)]), ...rest]);
const usage = (u) => (u ? bytes(5, [...int(1, u.prompt), ...int(2, u.completion), ...int(3, u.cached ?? 0)]) : []);

/** The model's reply: its reasoning, its tool calls as [name, arguments], its usage. */
export function assistantEntry({ id = 'assistant', reasoning = null, tools = [], usage: u = null, inference = null } = {}) {
  const calls = tools.flatMap(([name, args], i) => bytes(2, [
    ...bytes(1, `call-${i}`), ...bytes(2, 'function'),
    ...bytes(3, [...bytes(1, name), ...bytes(2, typeof args === 'string' ? args : JSON.stringify(args))]),
  ]));
  const assistant = [...calls, ...(reasoning === null ? [] : bytes(3, reasoning))];
  return envelope(id, [...bytes(4, [...bytes(3, assistant), ...usage(u), ...int(7, 1)]),
    ...(inference ? bytes(8, [...bytes(1, inference.model), ...bytes(2, inference.api), ...bytes(4, inference.reasoning_effort)]) : [])]);
}

/** A tool's result: exit is the shell's code; ran false is a tool that failed before running. */
export function resultEntry({ id = 'result', name = 'bash', output = 'done', exit = 0, ran = true } = {}) {
  const result = bytes(4, [...bytes(1, 'call-0'), ...bytes(2, output), ...bytes(3, name)]);
  return envelope(id, [...bytes(4, [...result, ...(ran ? int(7, 1) : [])]), ...(ran ? bytes(12, int(2, exit)) : [])]);
}

/** A failed model request. */
export const errorEntry = ({ id = 'notice', message = 'model request failed: 520' } = {}) => envelope(id, bytes(6, [...bytes(1, 'error'), ...bytes(2, message)]));

/** A compaction of the conversation. */
export const compactionEntry = ({ id = 'window' } = {}) => envelope(id, bytes(11, bytes(3, bytes(1, 'Beam'))));
