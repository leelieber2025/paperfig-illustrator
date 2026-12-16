'use strict';
const assert = require('assert');
const Luts = require('../client/luts.js');
const Ops = require('../client/image-ops.js');

let count = 0;
function test(name, fn) {
  fn();
  count += 1;
  console.log('PASS ' + name);
}

test('LUT tables contain all 5 named LUTs with exact 256x3 entries', () => {
  for (const name of ['Grays', 'Fire', 'Ice', 'Spectrum', 'Glasbey']) {
    const t = Luts.get(name);
    assert(t instanceof Uint8Array && t.length === 768, name + ' length');
  }
  assert.equal(Luts.get('None'), null);
  assert.equal(Luts.get('Unknown'), null);
  /* Fire endpoints: 0 -> (0,0,0), 255 -> (255,255,255) */
  const fire = Luts.get('Fire');
  assert.deepEqual([fire[0], fire[1], fire[2]], [0, 0, 0]);
  assert.deepEqual([fire[765], fire[766], fire[767]], [255, 255, 255]);
  /* Ice index 0: (0, 156, 140) */
  const ice = Luts.get('Ice');
  assert.deepEqual([ice[0], ice[1], ice[2]], [0, 156, 140]);
  /* Spectrum index 0: red (255, 0, 0) */
  const spec = Luts.get('Spectrum');
  assert.deepEqual([spec[0], spec[1], spec[2]], [255, 0, 0]);
  /* Glasbey index 0: (0,0,0), index 1: (255,255,255) or distinct vivid color */
  const glas = Luts.get('Glasbey');
  assert.equal(glas.length, 768);
});

test('Gaussian blur kernel is normalized and preserves constant image', () => {
  const k = Ops.makeGaussianKernel(0.8, 0.002);
  let sum = k[0];
  for (let i = 1; i < k.length; i++) sum += 2 * k[i];
  assert(Math.abs(sum - 1) < 1e-12);
  const w = 16, h = 12;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 123; data[i * 4 + 1] = 45; data[i * 4 + 2] = 200; data[i * 4 + 3] = 180;
  }
  Ops.gaussianBlurRgba(data, w, h, 0.8, 0.002);
  for (let i = 0; i < w * h; i++) {
    assert.equal(data[i * 4], 123);
    assert.equal(data[i * 4 + 1], 45);
    assert.equal(data[i * 4 + 2], 200);
    assert.equal(data[i * 4 + 3], 180);
  }
});

test('Gaussian blur smooths impulse symmetrically', () => {
  const w = 11, h = 11;
  const data = new Uint8ClampedArray(w * h * 4);
  const c = (5 * w + 5) * 4;
  data[c] = 255; data[c + 1] = 255; data[c + 2] = 255; data[c + 3] = 255;
  Ops.gaussianBlurRgba(data, w, h, 0.8, 0.002);
  assert(data[c] < 120 && data[c] > 40, 'center impulse blurred: ' + data[c]);
  assert.equal(data[(5 * w + 4) * 4], data[(5 * w + 6) * 4]);
  assert.equal(data[(4 * w + 5) * 4], data[(6 * w + 5) * 4]);
});

test('Unsharp mask (sigma=1, weight=0.40) enhances step edge and preserves flat regions', () => {
  const w = 16, h = 8;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = x < 8 ? 80 : 180;
      const p = (y * w + x) * 4;
      data[p] = v; data[p + 1] = v; data[p + 2] = v; data[p + 3] = 255;
    }
  }
  Ops.unsharpMaskRgba(data, w, h, 1.0, 0.40);
  /* Far from edge remains flat */
  assert.equal(data[(4 * w + 0) * 4], 80);
  assert.equal(data[(4 * w + 15) * 4], 180);
  /* Edge pixels overshoot (sharpened) */
  assert(data[(4 * w + 7) * 4] < 80, 'dark side undershoots: ' + data[(4 * w + 7) * 4]);
  assert(data[(4 * w + 8) * 4] > 180, 'bright side overshoots: ' + data[(4 * w + 8) * 4]);
});

test('LUT application maps RGB via ImageJ luminance and preserves alpha', () => {
  const data = new Uint8ClampedArray([0, 0, 0, 200, 255, 255, 255, 128, 100, 150, 200, 255]);
  Ops.applyLutRgba(data, 'Fire', Luts);
  assert.deepEqual(Array.from(data.slice(0, 4)), [0, 0, 0, 200]);
  assert.deepEqual(Array.from(data.slice(4, 8)), [255, 255, 255, 128]);
  const y = Math.round((299 * 100 + 587 * 150 + 114 * 200) / 1000);
  const fire = Luts.get('Fire');
  assert.deepEqual(Array.from(data.slice(8, 12)), [fire[y * 3], fire[y * 3 + 1], fire[y * 3 + 2], 255]);
});

console.log('\n' + count + ' image-ops & LUT checks passed.');
