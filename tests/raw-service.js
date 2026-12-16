'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');
const clientDir = path.join(root, 'client');
const fixtureDir = path.join(__dirname, 'fixtures', 'tiff');

globalThis.require = require;
vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'vendor/tiff-wasm/tiff-wasm.iife.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'tiff-metadata.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'tiff-worker.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'tiff-decoder.js'), 'utf8'));
globalThis.SciScientific = require('../client/scientific-core');
vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'raw-bridge.js'), 'utf8'));

(async () => {
  const bridge = globalThis.SciRawBridge.create(root);

  const omeFile = path.join(fixtureDir, 'ome_deflate_2c2z2t.ome.tif');
  const ijFile = path.join(fixtureDir, 'ij_hyperstack.tif');

  const [r1, r2] = await Promise.all([
    bridge.load(omeFile, { series: 0, z: 1, t: 1 }),
    bridge.load(ijFile, { series: 0, z: 1, t: 0 })
  ]);

  assert.equal(r1.bits, 16);
  assert.deepEqual(r1.names, ['DAPI', 'GFP']);
  assert.equal(r1.histograms.length, 2);
  assert(Math.abs(r1.physical.x - 0.325) < 1e-6);
  console.log('PASS Raw bridge queues compressed OME-TIFF and ImageJ hyperstack without external process');

  assert.equal(r2.bits, 16);
  assert.equal(r2.planes.length, 2);
  assert(Math.abs(r2.physical.x - 0.25) < 1e-6);

  await assert.rejects(
    () => bridge.load(path.join(fixtureDir, 'fake.czi'), { series: 0, z: 0, t: 0 }),
    /Only TIFF, OME-TIFF and ImageJ TIFF are supported/
  );
  console.log('PASS Raw bridge rejects proprietary formats (.czi) with a clear error');

  bridge.stop();
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
