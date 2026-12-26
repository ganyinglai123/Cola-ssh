import { chmodSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

// npm tarballs may strip the executable bit from node-pty's bundled Darwin helper.
if (process.platform === 'darwin') {
  const require = createRequire(import.meta.url);
  const root = path.dirname(require.resolve('node-pty/package.json'));
  for (const arch of ['arm64', 'x64']) {
    const helper = path.join(root, 'prebuilds', 'darwin-' + arch, 'spawn-helper');
    if (existsSync(helper) && (statSync(helper).mode & 0o111) !== 0o111) chmodSync(helper, 0o755);
  }
}
