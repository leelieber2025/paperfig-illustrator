#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('PASS ' + name);
}

test('JSX has zero eval() calls and sciBitmapParseJSON rejects code injection', () => {
  const hostSrc = fs.readFileSync(path.join(root, 'jsx/bitmap.jsx'), 'utf8');
  const sciSrc = fs.readFileSync(path.join(root, 'jsx/science.jsx'), 'utf8');
  assert.strictEqual(/\beval\s*\(/.test(hostSrc), false, 'bitmap.jsx must not call eval()');
  assert.strictEqual(/\beval\s*\(/.test(sciSrc), false, 'science.jsx must not call eval()');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(hostSrc, ctx);
  assert.strictEqual(JSON.stringify(ctx.sciBitmapParseJSON('{"a":1,"b":[true,false,null,"\\u00b5m"]}')), JSON.stringify({ a: 1, b: [true, false, null, '\u00b5m'] }));
  assert.throws(() => ctx.sciBitmapParseJSON('(new File("/tmp/x").remove(), {})'));
  assert.throws(() => ctx.sciBitmapParseJSON('1+1'));
});

test('sciBitmapJSON escapes control chars and round-trips through JSON.parse', () => {
  const hostSrc = fs.readFileSync(path.join(root, 'jsx/bitmap.jsx'), 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(hostSrc, ctx);
  const raw = 'a\x00b\x08c\x0cd\ne\rf\tg\u2028h';
  const json = ctx.sciBitmapJSON({ name: raw });
  assert.strictEqual(JSON.parse(json).name, raw);
});

test('sciBitmapFileNormQuad respects 180-deg rotation and horizontal flip (axis-aligned)', () => {
  const sciSrc = fs.readFileSync(path.join(root, 'jsx/science.jsx'), 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(sciSrc, ctx);
  // Horizontally flipped image: TL corner is at x=100, TR is at x=0 (ux = -100)
  const flippedCorners = [[100, 100], [0, 100], [0, 0], [100, 0]];
  const fakeItem = { geometricBounds: [0, 100, 100, 0] };
  const q = ctx.sciBitmapFileNormQuad(fakeItem, flippedCorners, [
    { x: 0, y: 0 }, { x: 0.25, y: 0 }, { x: 0.25, y: 0.25 }, { x: 0, y: 0.25 }
  ]);
  // File x=0 must map to artboard x=100 (flipped), not x=0!
  assert.strictEqual(q[0][0], 100);
  assert.strictEqual(q[1][0], 75);
});

test('SciHistogram.draw does not color bin 255 red on full-range 8-bit image', () => {
  const src = fs.readFileSync(path.join(root, 'client/histogram-view.js'), 'utf8');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const fills = [];
  const fakeCanvas = {
    width: 256,
    height: 60,
    getContext() {
      return {
        _style: '',
        set fillStyle(v) { this._style = v; },
        get fillStyle() { return this._style; },
        strokeStyle: '',
        fillRect(x, y, w, h) { fills.push({ x, y, w, h, color: this._style }); },
        beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}
      };
    }
  };
  const hist = new Uint32Array(256);
  hist[255] = 10;
  ctx.window.SciHistogram.draw(fakeCanvas, hist, 0, 255);
  // Bin bars are the 256 fillRect calls after the 1 background clear
  const bin255 = fills[1 + 255];
  assert.strictEqual(bin255.color, '#82b9df', 'bin 255 at high=255 must not be red');
});

test('interaction-policy ignores right-click and keeps user host jobs FIFO', () => {
  require(path.join(root, 'client/interaction-policy.js'));
  const P = global.PaperFigInteraction;
  assert.strictEqual(P.previewPointerAction({ button: 2, marqueeMode: 'inset', cropArmed: true }), 'none');
  const u1 = { id: 'u1', background: false };
  const u2 = { id: 'u2', background: false };
  const poll = { id: 'poll', background: true };
  const res = P.acceptHostJob([u1, poll], true, u2);
  assert.deepStrictEqual(res.queue, [u1, u2]);
  assert.deepStrictEqual(res.dropped, [poll]);
});

test('SciScientific rejects prototype units and explicit zero crop', () => {
  const S = require(path.join(root, 'client/scientific-core.js'));
  assert.throws(() => S.um(10, 'toString'), /Unsupported length unit/);
  assert.throws(() => S.um(10, 'constructor'), /Unsupported length unit/);
  const d = S.prepare({ width: 4, height: 4, bits: 8, names: ['C1'], planes: [new Uint8Array(16)] });
  assert.throws(() => S.render(d, S.recipe(d), { crop: { left: 0, top: 0, width: 0, height: 0 } }), /Crop outside raw plane/);
});

test('SciBitmapWorkflow guards mapChannels span<=0 and encodeTiff dpi=0', () => {
  const W = require(path.join(root, 'client/bitmap-workflow.js'));
  const px = new Uint8ClampedArray([100, 100, 100, 255]);
  const cs = { enabled: true, components: [
    { name: 'R', color: '#ff0000', low: 120, high: 120, visible: true },
    { name: 'G', color: '#00ff00', low: 0, high: 255, visible: true },
    { name: 'B', color: '#0000ff', low: 0, high: 255, visible: true }
  ]};
  W.mapChannels(px, cs, 'merged');
  assert.ok(!Number.isNaN(px[0]) && px[0] === 0);
  assert.throws(() => W.encodeTiff({ width: 1, height: 1, data: px }, 0, Buffer), /DPI/);
});

test('PaperFigFileStamp.classify returns changed without throwing on missing file', () => {
  const Stamp = require(path.join(root, 'client/file-stamp.js'));
  assert.strictEqual(Stamp.classify('/nonexistent/path/for/paperfig-test.tif', 'sha256:abc123'), 'changed');
});

test('dark-select scroll guard, styles.css CEP compat, and raw-service.groovy UTF-8/null guard', () => {
  const darkSelect = fs.readFileSync(path.join(root, 'client/dark-select.js'), 'utf8');
  assert.ok(darkSelect.includes('openMenu.contains(e.target)'), 'dark-select must ignore scroll inside openMenu');
  const css = fs.readFileSync(path.join(root, 'client/styles.css'), 'utf8');
  assert.strictEqual(/\binset\s*:/.test(css), false, 'styles.css must not use inset: shorthand (breaks CEP 9/10)');
  assert.strictEqual(/:focus-visible\b/.test(css), false, 'styles.css must not use :focus-visible (breaks CEP 9/10)');
  const groovy = fs.readFileSync(path.join(root, 'scripts/raw-service.groovy'), 'utf8');
  assert.ok(groovy.includes("parse(requestFile, 'UTF-8')"), 'raw-service.groovy must parse JSON as UTF-8');
  assert.ok(groovy.includes("if (listed == null)"), 'raw-service.groovy must guard listFiles() null');
});

console.log(passed + ' audit-fix regression checks passed.');
