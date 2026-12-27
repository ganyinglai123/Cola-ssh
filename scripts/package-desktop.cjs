// Read pnpm list --prod --json --depth Infinity on stdin. Electron-builder can
// stall walking a pnpm store, so build from only the resolved runtime packages.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const pkg = require('../package.json');
const [root] = JSON.parse(fs.readFileSync(0, 'utf8'));
const target = process.platform + '-' + process.arch;
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'cola-desktop-'));
const installed = new Map();

function copyModule(name, dependency) {
  if (installed.has(name)) {
    if (installed.get(name) !== dependency.version) throw new Error('Conflicting versions of ' + name);
    return;
  }
  installed.set(name, dependency.version);
  const source = fs.realpathSync(dependency.path);
  fs.cpSync(source, path.join(stage, 'node_modules', name), {
    recursive: true,
    filter(file) {
      const [top, platform] = path.relative(source, file).split(path.sep);
      if (['node_modules', '.git', '.env'].includes(top)) return false;
      if (name !== 'node-pty') return true;
      if (['src', 'third_party', 'deps', 'build', 'typings'].includes(top)) return false;
      return top !== 'prebuilds' || !platform || (platform === target && !file.endsWith('.pdb'));
    },
  });
  for (const [child, info] of Object.entries({ ...dependency.dependencies, ...dependency.optionalDependencies })) {
    copyModule(child, info);
  }
}

try {
  // The renderer and preload are bundled. Keep the external main-process modules.
  const dependencies = {};
  for (const name of ['node-pty', 'ssh2', 'socks']) {
    copyModule(name, root.dependencies[name]);
    dependencies[name] = installed.get(name);
  }
  const { devDependencies, packageManager, scripts, ...metadata } = pkg;
  fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ ...metadata, dependencies }, null, 2));
  for (const file of ['dist', 'build/icon.icns', 'build/icon.ico', 'build/icon.png', 'LICENSE', 'electron-builder.yml']) {
    fs.cpSync(file, path.join(stage, file), { recursive: true });
  }
  const electronDist = path.join(path.dirname(require.resolve('electron/package.json')), 'dist');
  execFileSync(process.execPath, [
    require.resolve('electron-builder/cli.js'), '--dir', '--publish', 'never',
    '--config.electronVersion=' + devDependencies.electron,
    '--config.electronDist=' + electronDist,
    '--config.directories.output=' + path.resolve(process.argv[2] || 'release'),
  ], { cwd: stage, stdio: 'inherit' });
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
