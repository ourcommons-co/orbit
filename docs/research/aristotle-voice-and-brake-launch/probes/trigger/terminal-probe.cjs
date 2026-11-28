const fs = require('node:fs');
const log = '<research>/terminal-events.jsonl';
function record(type, data) {
 fs.appendFileSync(log, JSON.stringify({pid:process.pid,type,data,rows:process.stdout.rows,cols:process.stdout.columns,at:Date.now()})+'\n');
}
process.stdin.setRawMode(true); process.stdin.resume();
process.stdout.write('\x1b[?1000h\x1b[?1006h\r🧠 Aristotle research probe — Ctrl-C exits\r\n');
record('start',null); process.stdout.on('resize',()=>record('resize',null));
process.stdin.on('data',b=>{record('input',b.toString('hex'));if(b.includes(3)){process.stdout.write('\x1b[?1000l\x1b[?1006l');process.exit();}});
