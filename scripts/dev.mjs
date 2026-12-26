import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import electron from 'electron';

const root = fileURLToPath(new URL('../', import.meta.url));

for (const target of ['main', 'preload']) {
  const build = spawn(process.execPath, [`scripts/build-${target}.mjs`], { cwd: root, stdio: 'inherit' });
  const [code] = await once(build, 'exit');
  if (code !== 0) throw new Error(`Failed to build ${target}`);
}

const server = await createServer({
  root: path.join(root, 'src/renderer'),
  server: {
    host: '127.0.0.1',
    port: Number(process.env.COLA_DEV_PORT || 5173),
    watch: { usePolling: true, interval: 350, ignored: ['**/dist/**', '**/release/**'] },
  },
});
await server.listen();
server.printUrls();
const url = server.resolvedUrls.local[0];
if (!url) throw new Error('无法启动本地预览');

// Renderer updates are live. Restart manually for main/preload changes to avoid dropping SSH sessions.
const child = spawn(electron, ['.'], {
  cwd: root, stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'development', VITE_DEV_SERVER: url,
    COLA_ISOLATED_PREVIEW: process.argv.includes('--preview') ? '1' : process.env.COLA_ISOLATED_PREVIEW },
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => child.kill(signal));
}
const [code] = await once(child, 'exit');
await server.close();
process.exitCode = code ?? 0;
