// The notes app (README.md): a node http server with no dependencies. `--pids <file>` (Orbit's tests) also starts a
// child process and writes both pids, so a test can prove the whole process group stops.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import http from 'node:http';

const args = process.argv.slice(2);
if (args.includes('--reset')) process.exit(0);
const port = Number(process.env.PORT || 4310);
const off = process.env.OFF_ORIGIN || 'http://127.0.0.1:9';
const notes = [];
let next = 1;

const page = () => `<!doctype html><html><head><title>Notes</title></head><body>
<h1>Notes</h1>
<form id="add"><input name="text" id="text" placeholder="A note"><button type="submit">Add</button></form>
<p id="status"></p>
<ul id="notes"></ul>
<script>
async function load() {
  const list = await (await fetch('/api/notes')).json();
  document.getElementById('notes').innerHTML = list.map((n) => '<li>' + n.text + '</li>').join('');
  document.title = 'Notes (' + list.length + ')';
}
document.getElementById('add').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = document.getElementById('text').value;
  const r = await fetch('/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
  const body = await r.json();
  document.getElementById('status').textContent = r.ok ? 'added ' + body.id : body.error;
  load();
});
load();
</script></body></html>`;

const widget = () => `<!doctype html><html><head><title>Widget</title></head><body>
<h1>Partner widget</h1><img src="${off}/pixel.png" alt="">
<script>fetch('${off}/track').then(() => console.log('tracked'), (e) => console.error('track failed', String(e)));</script>
</body></html>`;

const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (req.method === 'GET' && url.pathname === '/') return send(res, 200, page(), 'text/html');
  if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, 'ok', 'text/plain');
  if (req.method === 'GET' && url.pathname === '/widget') return send(res, 200, widget(), 'text/html');
  if (req.method === 'GET' && url.pathname === '/away') { res.writeHead(302, { location: `${off}/landed` }); return res.end(); }
  if (req.method === 'GET' && url.pathname === '/api/notes') return send(res, 200, notes);
  if (req.method === 'POST' && url.pathname === '/api/notes') {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      let body;
      try { body = JSON.parse(raw || '{}'); } catch { return send(res, 400, { error: 'invalid JSON' }); }
      const text = String(body.text ?? "").trim();
      if (text.length > 200) return send(res, 400, { error: 'text is too long' });
      const note = { id: next++, text };
      notes.push(note);
      return send(res, 201, note);
    });
    return undefined;
  }
  return send(res, 404, { error: 'not found' });
});
server.on('error', (e) => { console.error(e.message); process.exit(1); });

server.listen(port, '127.0.0.1', () => {
  console.log(`notes listening on http://127.0.0.1:${port}`);
  const at = args.indexOf('--pids');
  if (at !== -1) {
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    writeFileSync(args[at + 1], JSON.stringify({ server: process.pid, child: child.pid }));
  }
});
