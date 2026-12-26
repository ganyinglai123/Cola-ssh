// Run with pnpm icons. Electron provides the same PNG resampler on macOS and Windows.
const { app, nativeImage } = require('electron');
const { writeFileSync } = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const write = (file, data) => writeFileSync(path.join(root, file), data);

function generate() {
  const original = nativeImage.createFromPath(path.join(root, 'build/icon.png'));
  const { width, height } = original.getSize();
  if (width !== height || width < 1024) throw new Error('build/icon.png must be square, at least 1024px');
  const pngs = new Map();
  function png(size) {
    if (!pngs.has(size)) {
      const bytes = original.resize({ width: size, height: size, quality: 'best' }).toPNG();
      if (bytes.readUInt32BE(16) !== size || bytes.readUInt32BE(20) !== size) throw new Error('Incorrect PNG size');
      pngs.set(size, bytes);
    }
    return pngs.get(size);
  }

  // macOS uses big-endian chunk lengths and separate Retina representations.
  function chunk(type, data) {
    const header = Buffer.alloc(8);
    header.write(type, 'ascii');
    header.writeUInt32BE(8 + data.length, 4);
    return Buffer.concat([header, data]);
  }
  const mac = { icp4: 16, icp5: 32, icp6: 64, ic07: 128, ic08: 256, ic09: 512,
    ic11: 32, ic12: 64, ic13: 256, ic14: 512, ic10: 1024 };
  const entries = Object.entries(mac).map(([type, size]) => chunk(type, png(size)));
  write('build/icon.icns', chunk('icns', Buffer.concat(entries)));

  // Windows ICO embeds PNG frames. A zero dimension in the directory means 256px.
  const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
  const index = Buffer.alloc(6 + sizes.length * 16);
  index.writeUInt16LE(1, 2);
  index.writeUInt16LE(sizes.length, 4);
  let offset = index.length;
  sizes.forEach((size, i) => {
    const base = 6 + i * 16;
    index[base] = index[base + 1] = size % 256;
    index.writeUInt16LE(1, base + 4);
    index.writeUInt16LE(32, base + 6);
    index.writeUInt32LE(png(size).length, base + 8);
    index.writeUInt32LE(offset, base + 12);
    offset += png(size).length;
  });
  write('build/icon.ico', Buffer.concat([index, ...sizes.map(png)]));
  write('src/renderer/brand.png', png(64));
  write('docs/brand/preview.png', png(256));
  console.log('Generated macOS, Windows and header icons');
}

app.dock?.hide();
app.whenReady().then(() => {
  generate();
  app.quit();
}).catch(err => {
  console.error(err);
  app.exit(1);
});
