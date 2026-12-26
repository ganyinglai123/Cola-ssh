import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import electron from 'electron';

// Freeze the build used by a preview window. Rebuilding the app during a session
// must not remove its lazy-loaded terminal chunks or replace its preload bridge.
const root = path.resolve(import.meta.dirname, '..');
const dest = path.join(root, 'release');
mkdirSync(dest, { recursive: true });
const out = mkdtempSync(path.join(dest, 'preview-'));
for (const part of ['package.json', 'build/icon.png', 'dist']) cpSync(path.join(root,part),path.join(out,part),{recursive:true});
const html = path.join(out, 'dist/renderer/index.html');
writeFileSync(html,readFileSync(html,'utf8').replace('<html ', '<html data-preview="true" '));
const child = spawn(electron,[out],{cwd:out, stdio:'inherit',env:{
  ...process.env, VITE_DEV_SERVER:'', COLA_ISOLATED_PREVIEW:'1', OPENAI_API_KEY:'', ANTHROPIC_API_KEY:'',
}});
child.on('exit', code => { process.exitCode = code ?? 0; });
