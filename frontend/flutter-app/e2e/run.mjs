// Runs the app's end-to-end check: a throwaway database and API, the built web app, and two "phones" in Edge.
// Build first:  flutter build web --dart-define=E2E=true --dart-define=API_URL=http://localhost:5100
// Then:         npm install && npm test
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const here = import.meta.dirname;
const web = path.resolve(here, '../build/web');
const api = path.resolve(here, '../../../backend/express-api');
if (!fs.existsSync(path.join(web, 'index.html'))) throw new Error('Build the web app first (see the top of this file).');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const files = http
  .createServer((request, response) => {
    let file = path.join(web, decodeURIComponent(new URL(request.url, 'http://x').pathname));
    if (!file.startsWith(web)) return response.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(response);
  })
  .listen(3200, '127.0.0.1');

// Never the real database: an address nobody answers makes the API start its temporary one
const server = spawn(process.execPath, [path.join(api, 'node_modules/tsx/dist/cli.mjs'), 'src/server.ts'], {
  cwd: api,
  env: { ...process.env, MONGODB_URI: 'mongodb://127.0.0.1:1/none', NODE_ENV: 'development', PORT: '5100', ALLOWED_ORIGINS: 'http://localhost:3200', TEST_LIMIT_FACTOR: '100' },
  stdio: 'ignore',
});
const stop = (code) => {
  server.kill();
  files.close();
  process.exit(code);
};

let ready = false;
for (let i = 0; i < 120 && !ready; i++) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  ready = await fetch('http://localhost:5100/api/v1/health').then((r) => r.ok, () => false);
}
if (!ready) {
  console.log('FAILED the API did not start');
  stop(1);
}
const test = spawn(process.execPath, [path.join(here, 'app.e2e.mjs')], { stdio: 'inherit' });
test.on('exit', (code) => stop(code ?? 1));
