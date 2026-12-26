import './prepare-pty.mjs';
import { build } from 'esbuild';

await build({
  entryPoints: ['src/main/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  outfile: 'dist/main/index.js',
  external: ['electron', 'ssh2', 'socks', 'node-pty'],
  // Use createRequire for CJS interop with ESM
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
  sourcemap: true,
  minify: false,
});

console.log('Main process built successfully');