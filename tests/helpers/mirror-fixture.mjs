// Mirror's stores and records for tests (tests/mirror-adapter.test.mjs, tests/mirror-workers.test.mjs): the SQLite
// schema of mirror 0.1.1's CLI store (cli/migrations/0001_initial.sql) and agent store (as installed), with hand-built
// rows, and AgentMessage payloads encoded by the release's own protobuf descriptors (mirror/protocol/agent_pb2), so
// the adapter's decoder is checked against Mirror's encoding rather than a copy of itself. No model is called.
import { DatabaseSync } from 'node:sqlite';

/** The model the fixtures name: Reflection's slug on OpenRouter. */
export const BEAM_MODEL = 'reflection/beam-1.0-501b-a23b';

/** Mirror's CLI store (cli_user_messages) with the given rows. */
export function cliStore(file, rows) {
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE IF NOT EXISTS cli_user_messages (conversation_id TEXT NOT NULL, entry_id TEXT NOT NULL, sequence INTEGER NOT NULL, timestamp TEXT NOT NULL, content TEXT NOT NULL, cwd TEXT NOT NULL, git_key TEXT, model TEXT NOT NULL, PRIMARY KEY (conversation_id, entry_id))');
  const insert = db.prepare('INSERT INTO cli_user_messages VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (const r of rows) insert.run(r.conversation_id, r.entry_id, r.sequence, r.timestamp, r.content, r.cwd, r.git_key ?? null, r.model);
  db.close();
}

/** Mirror's agent store (react_session, react_entry) with the given sessions and entries, in sequence order. */
export function agentStore(file, sessions, entries) {
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE IF NOT EXISTS react_session (id TEXT PRIMARY KEY, workspace TEXT NOT NULL, lineage TEXT NOT NULL DEFAULT '[]', fork_points TEXT NOT NULL DEFAULT '[]')");
  db.exec('CREATE TABLE IF NOT EXISTS react_entry (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL REFERENCES react_session(id), sequence INTEGER NOT NULL, entry_id TEXT NOT NULL, payload BLOB NOT NULL, UNIQUE (session_id, sequence), UNIQUE (session_id, entry_id))');
  for (const s of sessions) db.prepare('INSERT OR IGNORE INTO react_session (id, workspace) VALUES (?, ?)').run(s.id, s.workspace);
  entries.forEach((e, i) => db.prepare('INSERT INTO react_entry (session_id, sequence, entry_id, payload) VALUES (?, ?, ?, ?)').run(e.session_id, i + 1, e.entry_id, e.payload));
  db.close();
}

/** AgentMessage payloads encoded by the release's descriptors: ids and usage as named. */
export const HEX = {
  user_u1: '12027531221412100a0e4669782074686520706172736572380172067475726e2d31',
  assistant_a1: '1202613122141a060a04646f6e652a0808e8071032189003380142380a1d7265666c656374696f6e2f6265616d2d312e302d353031622d6132336212176f70656e61692d636861742d636f6d706c6574696f6e7372067475726e2d31',   // prompt 1000, completion 50, cached 400
  assistant_a2: '1202613222161a060a04646f6e652a0a08d00f106418dc0b200a380142380a1d7265666c656374696f6e2f6265616d2d312e302d353031622d6132336212176f70656e61692d636861742d636f6d706c6574696f6e7372067475726e2d31',   // prompt 2000, completion 100, cached 1500, cache write 10
  assistant_a3_no_usage: '12026133220a1a060a04646f6e65380142380a1d7265666c656374696f6e2f6265616d2d312e302d353031622d6132336212176f70656e61692d636861742d636f6d706c6574696f6e7372067475726e2d31',
  compaction_c1: '120263315a6b0a01731a660a1d7265666c656374696f6e2f6265616d2d312e302d353031622d6132336212380a1d7265666c656374696f6e2f6265616d2d312e302d353031622d6132336212176f70656e61692d636861742d636f6d706c6574696f6e73220373756d2a0608b81710c801',   // prompt 3000, completion 200
  tool_approval_t1: '120274316a00',
  anthropic_x1: '1202783122131a060a04646f6e652a0708f40310141864380142330a1d7265666c656374696f6e2f6265616d2d312e302d353031622d613233621212616e7468726f7069632d6d6573736167657372067475726e2d31',   // api anthropic-messages
  cached_over_prompt_x2: '1202783222131a060a04646f6e652a070864101418ac02380142380a1d7265666c656374696f6e2f6265616d2d312e302d353031622d6132336212176f70656e61692d636861742d636f6d706c6574696f6e7372067475726e2d31',   // cached 300 > prompt 100
  no_id: '220d1a030a01782a04080110013801',
};
export const bytes = hex => Uint8Array.from(Buffer.from(hex, 'hex'));
/** A react_entry row for a named payload (the entry id is the name's last part unless given). */
export const entry = (name, id = name.split('_').at(-1)) => ({ entry_id: id, payload: bytes(HEX[name]) });

/**
 * The tokens the two assistant records a1 and a2 add up to, as the adapter's four buckets: input is the prompt less
 * its cache reads (OpenRouter's protocol counts cached tokens inside prompt_tokens).
 */
export const A1_A2_TOKENS = Object.freeze({ input: 1100, cache_creation: 10, cache_read: 1900, output: 150 });

/**
 * The records a fixture `mirror` writes for a session as the real one does: the CLI store row (cli_store.record_user_message:
 * id, cwd, model) and the agent store's session and entries, chosen at run time by the fragment's `usage` variable:
 * `known` (a1 and a2: A1_A2_TOKENS), `malformed` (a truncated payload beside a known one: the total stays unknown),
 * `none` (a session with no usage record). A script fragment for a fixture executable running under node with
 * node:sqlite, in scope of `stdin` (the brief) and `model` (the --model argument).
 */
export function recordScript({ session }) {
  return `
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const home = path.join(process.env.HOME, '.mirror');
require('fs').mkdirSync(home, { recursive: true });
{
  const db = new DatabaseSync(path.join(home, 'cli.db'));
  db.exec('CREATE TABLE IF NOT EXISTS cli_user_messages (conversation_id TEXT NOT NULL, entry_id TEXT NOT NULL, sequence INTEGER NOT NULL, timestamp TEXT NOT NULL, content TEXT NOT NULL, cwd TEXT NOT NULL, git_key TEXT, model TEXT NOT NULL, PRIMARY KEY (conversation_id, entry_id))');
  db.prepare('INSERT OR REPLACE INTO cli_user_messages VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(${JSON.stringify(session)}, 'u1', 1, new Date().toISOString(), stdin.slice(0, 80), process.cwd(), null, model);
  db.close();
}
{
  const db = new DatabaseSync(path.join(home, 'state.db'));
  db.exec("CREATE TABLE IF NOT EXISTS react_session (id TEXT PRIMARY KEY, workspace TEXT NOT NULL, lineage TEXT NOT NULL DEFAULT '[]', fork_points TEXT NOT NULL DEFAULT '[]')");
  db.exec('CREATE TABLE IF NOT EXISTS react_entry (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL REFERENCES react_session(id), sequence INTEGER NOT NULL, entry_id TEXT NOT NULL, payload BLOB NOT NULL, UNIQUE (session_id, sequence), UNIQUE (session_id, entry_id))');
  db.prepare('INSERT OR IGNORE INTO react_session (id, workspace) VALUES (?, ?)').run(${JSON.stringify(session)}, process.cwd());
  const rows = ${JSON.stringify({ known: [['a1', HEX.assistant_a1], ['a2', HEX.assistant_a2]], malformed: [['a1', HEX.assistant_a1], ['bad', HEX.assistant_a2.slice(0, 40)]], none: [] })}[usage] ?? [];
  rows.forEach(([id, hex], i) => db.prepare('INSERT OR IGNORE INTO react_entry (session_id, sequence, entry_id, payload) VALUES (?, ?, ?, ?)').run(${JSON.stringify(session)}, i + 1, id, Uint8Array.from(Buffer.from(hex, 'hex'))));
  db.close();
}`;
}
