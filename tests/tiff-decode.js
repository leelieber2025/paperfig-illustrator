'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');
const fixtureDir = path.join(__dirname, 'fixtures', 'tiff');
const manifest = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'manifest.json'), 'utf8'));

function loadDecoder() {
  const clientDir = path.join(root, 'client');
  globalThis.require = require;
  vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'vendor/tiff-wasm/tiff-wasm.iife.js'), 'utf8'));
  vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'tiff-metadata.js'), 'utf8'));
  vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'tiff-worker.js'), 'utf8'));
  vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'tiff-decoder.js'), 'utf8'));
  globalThis.PaperFigTiff.configure({ clientDir });
  return globalThis.PaperFigTiff;
}

function readRawU8(name) {
  const buf = fs.readFileSync(path.join(fixtureDir, name));
  return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

function readRawU16(name) {
  const buf = fs.readFileSync(path.join(fixtureDir, name));
  return new Uint16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

function expected16To8(u16, spp, minOverride, maxOverride) {
  const n = u16.length / spp;
  const out = new Uint8ClampedArray(n * 4);
  const chCount = spp >= 3 ? 3 : 1;
  const mins = [], scales = [];
  for (let c = 0; c < chCount; c++) {
    let lo = minOverride != null ? minOverride : 65535;
    let hi = maxOverride != null ? maxOverride : 0;
    if (minOverride == null) {
      for (let i = 0; i < n; i++) {
        const v = u16[i * spp + c];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    mins.push(lo);
    scales.push(hi === lo ? 1 : 256 / (hi - lo));
  }
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    if (spp === 1) {
      const g = Math.max(0, Math.min(255, Math.floor((u16[i] - mins[0]) * scales[0] + 0.5)));
      out[p] = g; out[p + 1] = g; out[p + 2] = g; out[p + 3] = 255;
    } else {
      for (let c = 0; c < 3; c++) {
        out[p + c] = Math.max(0, Math.min(255, Math.floor((u16[i * spp + c] - mins[c]) * scales[c] + 0.5)));
      }
      out[p + 3] = 255;
    }
  }
  return out;
}

(async function main() {
  const Tiff = loadDecoder();
  await Tiff.init();
  let count = 0;
  async function test(name, fn) {
    await fn();
    count += 1;
    console.log('PASS ' + name);
  }

  /* 1. 8-bit lossless RGB/RGBA/Gray variants */
  for (const name of ['rgb8_le.tif', 'rgb8_be.tif', 'rgb8_lzw.tif', 'rgb8_deflate.tif', 'gray8_packbits.tif', 'gray8_miniswhite.tif', 'rgba8_lzw.tif', 'rgb8_tiled.tif', 'rgb8_planar.tif']) {
    await test('Display decode exact match: ' + name, async () => {
      const meta = manifest[name];
      const res = await Tiff.decodeDisplay(path.join(fixtureDir, name));
      assert.equal(res.width, meta.width);
      assert.equal(res.height, meta.height);
      const ref = readRawU8(meta.ref);
      const n = meta.width * meta.height;
      for (let i = 0; i < n; i++) {
        const p = i * 4;
        if (meta.spp === 1) {
          assert.equal(res.data[p], ref[i]);
          assert.equal(res.data[p + 1], ref[i]);
          assert.equal(res.data[p + 2], ref[i]);
          assert.equal(res.data[p + 3], 255);
        } else if (meta.spp === 3) {
          assert.equal(res.data[p], ref[i * 3]);
          assert.equal(res.data[p + 1], ref[i * 3 + 1]);
          assert.equal(res.data[p + 2], ref[i * 3 + 2]);
          assert.equal(res.data[p + 3], 255);
        } else {
          assert.equal(res.data[p], ref[i * 4]);
          assert.equal(res.data[p + 1], ref[i * 4 + 1]);
          assert.equal(res.data[p + 2], ref[i * 4 + 2]);
          assert.equal(res.data[p + 3], ref[i * 4 + 3]);
        }
      }
    });
  }

  /* 2. JPEG RGB8 (lossy) */
  await test('Display decode JPEG RGB8: rgb8_jpeg.tif', async () => {
    const meta = manifest['rgb8_jpeg.tif'];
    const res = await Tiff.decodeDisplay(path.join(fixtureDir, 'rgb8_jpeg.tif'));
    assert.equal(res.width, meta.width);
    assert.equal(res.height, meta.height);
    const ref = readRawU8(meta.ref);
    let maxDiff = 0;
    for (let i = 0; i < meta.width * meta.height; i++) {
      for (let c = 0; c < 3; c++) {
        const d = Math.abs(res.data[i * 4 + c] - ref[i * 3 + c]);
        if (d > maxDiff) maxDiff = d;
      }
    }
    assert(maxDiff < 25, 'JPEG maxDiff too high: ' + maxDiff);
  });

  /* 3. 16-bit display mapping (auto range, ImageJ min/max, BigTIFF, planar RGB16) */
  for (const name of ['gray16_lzw.tif', 'gray16_ij_minmax.tif', 'gray16_bigtiff.tif', 'rgb16_planar.tif']) {
    await test('Display decode 16->8 ImageJ range: ' + name, async () => {
      const meta = manifest[name];
      const res = await Tiff.decodeDisplay(path.join(fixtureDir, name));
      assert.equal(res.width, meta.width);
      assert.equal(res.height, meta.height);
      const ref16 = readRawU16(meta.ref);
      const expected = expected16To8(ref16, meta.spp, meta.min, meta.max);
      assert.deepEqual(Array.from(res.data), Array.from(expected));
    });
  }

  /* 4. OME-TIFF compressed 2C x 2Z x 2T */
  await test('Raw decode compressed OME-TIFF (2C x 2Z x 2T + um/px)', async () => {
    const meta = manifest['ome_deflate_2c2z2t.ome.tif'];
    const raw = await Tiff.decodeRaw(path.join(fixtureDir, 'ome_deflate_2c2z2t.ome.tif'), { series: 0, z: 1, t: 1 });
    assert.equal(raw.width, meta.width);
    assert.equal(raw.height, meta.height);
    assert.equal(raw.bits, 16);
    assert.deepEqual(raw.names, ['DAPI', 'GFP']);
    assert.equal(raw.sizeZ, 2);
    assert.equal(raw.sizeT, 2);
    assert.equal(raw.seriesCount, 1);
    assert(Math.abs(raw.physical.x - 0.325) < 1e-6);
    assert(Math.abs(raw.physical.y - 0.325) < 1e-6);
    assert.deepEqual(Array.from(raw.planes[0]), Array.from(readRawU16(meta.ref_t1_z1_c0)));
    assert.deepEqual(Array.from(raw.planes[1]), Array.from(readRawU16(meta.ref_t1_z1_c1)));
  });

  /* 5. Multi-series OME-TIFF */
  await test('Raw decode multi-series OME-TIFF (series 0 and 1)', async () => {
    const meta = manifest['ome_multiseries.ome.tif'];
    const s0 = await Tiff.decodeRaw(path.join(fixtureDir, 'ome_multiseries.ome.tif'), { series: 0, z: 0, t: 0 });
    assert.equal(s0.seriesCount, 2);
    assert.deepEqual(s0.names, ['BF']);
    assert.deepEqual(Array.from(s0.planes[0]), Array.from(readRawU16(meta.ref_s0_c0)));

    const s1 = await Tiff.decodeRaw(path.join(fixtureDir, 'ome_multiseries.ome.tif'), { series: 1, z: 0, t: 0 });
    assert.equal(s1.seriesCount, 2);
    assert.deepEqual(s1.names, ['RFP', 'CY5']);
    assert.deepEqual(Array.from(s1.planes[0]), Array.from(readRawU16(meta.ref_s1_c0)));
    assert.deepEqual(Array.from(s1.planes[1]), Array.from(readRawU16(meta.ref_s1_c1)));
  });

  /* 6. ImageJ hyperstack */
  await test('Raw decode ImageJ hyperstack (2C x 2Z + unit=um resolution)', async () => {
    const meta = manifest['ij_hyperstack.tif'];
    const raw = await Tiff.decodeRaw(path.join(fixtureDir, 'ij_hyperstack.tif'), { series: 0, z: 1, t: 0 });
    assert.equal(raw.bits, 16);
    assert.equal(raw.sizeZ, 2);
    assert.equal(raw.sizeT, 1);
    assert.equal(raw.planes.length, 2);
    assert(Math.abs(raw.physical.x - meta.umPerPx) < 1e-6, 'expected 0.25 um/px, got ' + raw.physical.x);
    assert.deepEqual(Array.from(raw.planes[0]), Array.from(readRawU16(meta.ref_z1_c0)));
    assert.deepEqual(Array.from(raw.planes[1]), Array.from(readRawU16(meta.ref_z1_c1)));
  });

  /* 7. Unlabelled multi-page Z stack */
  await test('Raw decode unlabelled multi-page Z stack', async () => {
    const meta = manifest['unlabelled_zstack.tif'];
    const raw = await Tiff.decodeRaw(path.join(fixtureDir, 'unlabelled_zstack.tif'), { series: 0, z: 2, t: 0 });
    assert.equal(raw.unlabelledStack, true);
    assert.equal(raw.sizeZ, 3);
    assert.deepEqual(Array.from(raw.planes[0]), Array.from(readRawU16(meta.ref_z2)));
  });

  /* 8. Negative tests: float32, int16, multi-page in display mode */
  await test('Rejects float32, signed int16, and multi-page in RGB display mode', async () => {
    await assert.rejects(() => Tiff.decodeDisplay(path.join(fixtureDir, 'unsupported_float32.tif')), /Cannot read this TIFF/);
    await assert.rejects(() => Tiff.decodeDisplay(path.join(fixtureDir, 'unsupported_int16.tif')), /Cannot read this TIFF/);
    await assert.rejects(() => Tiff.decodeDisplay(path.join(fixtureDir, 'unlabelled_zstack.tif')), /Multi-page TIFF/);
  });

  console.log('\n' + count + ' TIFF WASM decode checks passed.');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
