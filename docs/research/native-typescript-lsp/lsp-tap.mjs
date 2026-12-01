import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const child = spawn('/tmp/orbit-native-lsp/tools/node_modules/.bin/tsc', ['--lsp','--stdio'], {stdio:['pipe','pipe','inherit']});
function observe(input, output, direction) {
 let buffer = Buffer.alloc(0);
 input.on('data', chunk => {
  output.write(chunk);
  buffer = Buffer.concat([buffer,chunk]);
  for (;;) {
   const at = buffer.indexOf('\r\n\r\n'); if(at<0) return;
   const n = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0,at).toString())[1]); // safety-allow: regular-expression match of LSP header, no shell execution
   if(buffer.length<at+4+n) return;
   const msg = JSON.parse(buffer.subarray(at+4,at+4+n)); buffer=buffer.subarray(at+4+n);
   appendFileSync('/tmp/orbit-native-lsp/wire.jsonl', JSON.stringify({time:new Date().toISOString(),direction,...msg})+'\n');
  }
 });
}
observe(process.stdin, child.stdin,'client'); observe(child.stdout,process.stdout,'server');
process.stdin.on('end',()=>child.stdin.end());
child.on('exit',code=>process.exit(code||0));
process.on('SIGTERM',()=>child.kill('SIGTERM'));
