import { spawn } from 'node:child_process';
import path from 'node:path';

const cwd = path.resolve(import.meta.dirname, '..');
const server = spawn(process.execPath, ['server/index.mjs'], { cwd, stdio: 'inherit' });
const vite = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite'], { cwd, stdio: 'inherit', shell: true });

const shutdown = () => {
  server.kill();
  vite.kill();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
