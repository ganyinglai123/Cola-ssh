import { build } from 'esbuild';

await build({
  entryPoints: ['src/main/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  outfile: 'dist/main/index.js',
  external: [
    'electron',
    'node-pty',
    // Keep native modules external so their .node bindings load properly
    'better-sqlite3',
    'ssh2',
    'cpu-features',
    'socks',
    'ws',
    '@anthropic-ai/sdk',
    'openai',
    '@modelcontextprotocol/sdk',
    'drizzle-orm',
  ],
  // Use createRequire for CJS interop with ESM
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
  sourcemap: true,
  minify: false,
});

console.log('Main process built successfully');