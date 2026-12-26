import { build } from 'esbuild';

await build({
  entryPoints: ['src/preload/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: 'dist/preload/index.cjs',
  external: ['electron'],
  sourcemap: true,
});

console.log('Preload script built successfully');