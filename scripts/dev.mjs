// npm run dev (from the project folder): starts the API on port 5000 and the website on port 3000 together.
// Each line is marked [api] or [web]. Ctrl+C stops both. If one cannot start, the other keeps running.
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const parts = [
  { name: 'api', folder: 'backend/express-api', colour: 36 },
  { name: 'web', folder: 'backend/nextjs-portal', colour: 35 },
];

const children = parts.map(({ name, folder, colour }) => {
  const child = spawn('npm', ['run', 'dev'], { cwd: path.join(root, folder), shell: true });
  const label = `\x1b[${colour}m[${name}]\x1b[0m `;
  for (const stream of [child.stdout, child.stderr]) {
    let rest = '';
    stream.on('data', (chunk) => {
      const lines = (rest + chunk).split(/\r?\n/);
      rest = lines.pop();
      for (const line of lines) {
        process.stdout.write(label + line + '\n');
        if (line.includes('EADDRINUSE')) {
          process.stdout.write(`${label}\x1b[33mThat port is already used: is the ${name === 'api' ? 'API' : 'website'} already running in another terminal? Stop it there (Ctrl+C) or use only that one.\x1b[0m\n`);
        }
      }
    });
  }
  child.on('exit', (code) => {
    process.stdout.write(`${label}stopped${code ? ` (exit code ${code})` : ''}\n`);
    if (++stopped === children.length) process.exit(0);
  });
  return child;
});

// Ctrl+C reaches every program in this terminal, so the servers stop by themselves; this script waits for them
let stopped = 0;
process.on('SIGINT', () => {});
