// Run with the packaged Electron binary in Node mode to exercise its actual native ABI.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const resources = path.resolve(process.argv[2]);
const asar = path.join(resources, 'app.asar');
const load = require('node:module').createRequire(path.join(asar, 'package.json'));
assert.equal(process.arch, process.env.TARGET_ARCH);
assert.equal(load('./package.json').version, require('../package.json').version);
assert.deepEqual(fs.readFileSync(path.join(resources, 'Cola-ssh-LICENSE.txt')), fs.readFileSync('LICENSE'));
for (const name of ['.env', '配置.txt', 'HANDOFF.md', 'ai-settings.json', 'cola-ssh.db']) {
  assert(!fs.existsSync(path.join(asar, name)), 'Unexpected file ' + name);
}
for (const name of ['dist/main/index.js', 'dist/renderer/index.html', 'dist/preload/index.cjs', 'build/icon.png']) {
  assert(fs.statSync(path.join(asar, name)).size > 0, 'Missing ' + name);
}
const db = new (require('node:sqlite').DatabaseSync)(':memory:');
assert.equal(db.prepare('SELECT 1 AS ready').get().ready, 1);
db.close();
assert.equal(typeof load('ssh2').Client, 'function');
assert.equal(typeof load('socks').SocksClient.createConnection, 'function');
assert.equal(typeof load('node-pty').spawn, 'function');
const prebuild = path.join(resources, 'app.asar.unpacked', 'node_modules', 'node-pty', 'prebuilds',
  process.platform + '-' + process.arch);
if (process.platform === 'darwin') {
  fs.accessSync(path.join(prebuild, 'spawn-helper'), fs.constants.X_OK);
} else if (process.platform === 'win32') {
  assert.equal(typeof require(path.join(prebuild, 'conpty.node')).startProcess, 'function');
}
console.log('Verified', process.platform, process.arch, 'Electron', process.versions.electron);
