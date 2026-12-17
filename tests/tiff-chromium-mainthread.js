'use strict';
/* Chromium before version 114, including the Chromium 99 inside Illustrator's CEP 12,
 * throws on the main thread when WebAssembly is compiled synchronously from more than
 * 4 KB: "WebAssembly.Compile is disallowed on the main thread, if the buffer size is
 * larger than 4KB. Use WebAssembly.compile, or compile on a worker thread."
 * Node.js has no such limit, so each case runs in a child process that applies the
 * Chromium rule to WebAssembly.Module and WebAssembly.Instance before the decoder loads. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cp = require('child_process');
const assert = require('assert');

const root = path.resolve(__dirname, '..');
const fixtureDir = path.join(__dirname, 'fixtures', 'tiff');
const LIMIT_MESSAGE = 'WebAssembly.Compile is disallowed on the main thread, if the buffer size is larger than 4KB. Use WebAssembly.compile, or compile on a worker thread.';

function byteLengthOf(source) {
  if (!source) return 0;
  if (typeof source.byteLength === 'number') return source.byteLength;
  return 0;
}

function applyChromiumMainThreadLimit() {
  const RealModule = WebAssembly.Module;
  const RealInstance = WebAssembly.Instance;
  function LimitedModule(bytes) {
    if (!(this instanceof LimitedModule)) return new LimitedModule(bytes);
    if (byteLengthOf(bytes) > 4096) throw new RangeError(LIMIT_MESSAGE);
    return new RealModule(bytes);
  }
  LimitedModule.prototype = RealModule.prototype;
  Object.setPrototypeOf(LimitedModule, RealModule);
  function LimitedInstance(module, imports) {
    if (!(this instanceof LimitedInstance)) return new LimitedInstance(module, imports);
    if (!(module instanceof RealModule)) throw new TypeError('WebAssembly.Instance(): Argument 0 must be a WebAssembly.Module');
    return new RealInstance(module, imports);
  }
  LimitedInstance.prototype = RealInstance.prototype;
  Object.setPrototypeOf(LimitedInstance, RealInstance);
  WebAssembly.Module = LimitedModule;
  WebAssembly.Instance = LimitedInstance;
}

function loadDecoder(scenario) {
  const clientDir = path.join(root, 'client');
  globalThis.require = require;
  if (scenario === 'worker-throws') {
    globalThis.Worker = function () { throw new Error('SecurityError: mock worker blocked'); };
  } else if (scenario === 'worker-silent') {
    globalThis.Worker = function () { this.postMessage = function () {}; this.terminate = function () {}; };
  } else if (scenario === 'no-worker') {
    globalThis.Worker = undefined;
  }
  ['vendor/tiff-wasm/tiff-wasm.iife.js', 'tiff-metadata.js', 'tiff-worker.js', 'tiff-decoder.js'].forEach(function (f) {
    vm.runInThisContext(fs.readFileSync(path.join(clientDir, f), 'utf8'));
  });
  globalThis.PaperFigTiff.configure({ clientDir: clientDir });
  if (scenario === 'force-main') globalThis.PaperFigTiff.configure({ forceMainThread: true });
  return globalThis.PaperFigTiff;
}

async function child(scenario) {
  applyChromiumMainThreadLimit();
  const wasm = fs.readFileSync(path.join(root, 'client/vendor/tiff-wasm/tiff_wasm_bg.wasm'));
  assert.ok(wasm.length > 4096, 'vendored wasm is larger than 4 KB');
  assert.throws(function () { new WebAssembly.Module(wasm); }, /disallowed on the main thread/, 'limit simulation active');

  const Tiff = loadDecoder(scenario);
  const rgbPath = path.join(fixtureDir, 'rgb8_lzw.tif');
  const grayPath = path.join(fixtureDir, 'gray16_lzw.tif');
  const rgbRef = fs.readFileSync(path.join(fixtureDir, 'rgb8_lzw.raw'));
  const grayRef = fs.readFileSync(path.join(fixtureDir, 'gray16_lzw.raw'));

  /* Concurrent calls must share one asynchronous compile. */
  const results = await Promise.all([
    Tiff.init(),
    Tiff.decodeDisplay(rgbPath),
    Tiff.decodeRaw(grayPath, {}),
    Tiff.decodeDisplayBytes(new Uint8Array(fs.readFileSync(rgbPath)))
  ]);
  assert.strictEqual(results[0], true, 'init');
  const disp = results[1];
  assert.strictEqual(disp.data.length, disp.width * disp.height * 4, 'display RGBA size');
  const raw = results[2];
  const plane = raw.planes[0] instanceof Uint16Array ? raw.planes[0] : new Uint16Array(raw.planes[0].buffer || raw.planes[0]);
  const ref16 = new Uint16Array(grayRef.buffer.slice(grayRef.byteOffset, grayRef.byteOffset + grayRef.byteLength));
  assert.deepEqual(Array.from(plane), Array.from(ref16), 'raw 16-bit plane matches reference');
  assert.deepEqual(Array.from(results[3].data), Array.from(disp.data), 'decodeDisplayBytes matches decodeDisplay');
  assert.strictEqual(disp.width * disp.height * 3, rgbRef.length, 'rgb reference size');
  for (let i = 0, j = 0; i < rgbRef.length; i += 3, j += 4) {
    if (disp.data[j] !== rgbRef[i] || disp.data[j + 1] !== rgbRef[i + 1] || disp.data[j + 2] !== rgbRef[i + 2]) {
      assert.fail('display pixel mismatch at ' + i / 3);
    }
  }
  const again = await Tiff.decodeDisplay(rgbPath);
  assert.deepEqual(Array.from(again.data), Array.from(disp.data), 'second decode');
  console.log(JSON.stringify({ scenario: scenario, ok: true, display: disp.width + 'x' + disp.height, raw: raw.width + 'x' + raw.height }));
}

if (process.argv[2] === '--child') {
  child(process.argv[3]).then(function () { process.exit(0); }, function (err) {
    console.error(err && err.stack || err);
    process.exit(1);
  });
} else {
  const scenarios = ['force-main', 'no-worker', 'worker-throws', 'worker-silent', 'worker'];
  let failed = 0;
  scenarios.forEach(function (scenario) {
    const res = cp.spawnSync(process.execPath, [__filename, '--child', scenario], { encoding: 'utf8', timeout: 120000 });
    if (res.status === 0) {
      console.log('PASS Chromium main-thread 4 KB WASM limit, ' + scenario + ': ' + res.stdout.trim());
    } else {
      failed += 1;
      console.log('FAIL Chromium main-thread 4 KB WASM limit, ' + scenario);
      console.log(res.stdout + res.stderr);
    }
  });
  if (failed) process.exitCode = 1;
  else console.log(scenarios.length + ' Chromium main-thread WASM checks passed.');
}
