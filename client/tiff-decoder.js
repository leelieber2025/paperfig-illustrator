/* PaperFig built-in TIFF/OME-TIFF/ImageJ WASM decoder with Blob Worker and main-thread fallback. See LICENSE. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  if (root) { root.PaperFigTiff = api; }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  var MAX_FILE_BYTES = 1024 * 1024 * 1024; /* 1 GB */
  var WORKER_TIMEOUT_MS = 10000;
  /* Decode jobs get 10 s plus 1 s per 10 MB of file data, so large TIFFs are not mistaken for a hung worker. */
  var WORKER_TIMEOUT_PER_BYTES = 10 * 1024 * 1024;
  function workerTimeoutFor(payload) {
    var n = payload && payload.bytes && payload.bytes.byteLength ? payload.bytes.byteLength : 0;
    return WORKER_TIMEOUT_MS + Math.ceil(n / WORKER_TIMEOUT_PER_BYTES) * 1000;
  }

  var nodeRequire = (typeof window !== 'undefined' && window.require) ||
    (root && typeof root.require === 'function' && root.require) ||
    (typeof require === 'function' && require);
  var fs = nodeRequire ? nodeRequire('fs') : null;
  var path = nodeRequire ? nodeRequire('path') : null;

  var baseDir = '';
  var forceMainThread = false;
  var wasmBytesCache = null;
  var mainReady = false;
  var mainInitPromise = null;
  var workerState = null; /* { worker, url, readyPromise, nextId, pending } */
  var workerDisabled = false;

  function resolveClientDir() {
    if (baseDir) { return baseDir; }
    if (typeof __dirname === 'string' && __dirname) { return __dirname; }
    if (typeof window !== 'undefined' && window.__adobe_cep__ && path) {
      try {
        var ext = window.__adobe_cep__.getSystemPath('extension');
        if (ext) { return path.join(normalizeFsPath(ext), 'client'); }
      } catch (ignore) {}
    }
    if (typeof document !== 'undefined' && document.location && document.location.pathname && path) {
      var p = decodeURIComponent(document.location.pathname);
      if (/^\/[A-Za-z]:\//.test(p)) { p = p.slice(1); }
      return path.dirname(p);
    }
    return '';
  }

  /* CEP returns file:///C:/... or file:///Users/...; fs needs a plain path. */
  function normalizeFsPath(p) {
    var s = String(p || '');
    try { s = decodeURI(s); } catch (ignore) {}
    s = s.replace(/^file:\/\//i, '');
    if (/^localhost\//i.test(s)) { s = s.slice('localhost'.length); }
    if (/^\/[A-Za-z]:[\\/]/.test(s)) { s = s.slice(1); }
    return s;
  }

  function configure(opts) {
    opts = opts || {};
    if (opts.clientDir) { baseDir = String(opts.clientDir); }
    if (typeof opts.forceMainThread === 'boolean') {
      forceMainThread = opts.forceMainThread;
      if (forceMainThread) { terminate(); }
    }
  }

  function loadWasmBytes() {
    if (wasmBytesCache) { return wasmBytesCache; }
    if (!fs || !path) {
      throw new Error('The built-in TIFF decoder failed to load. Reinstall PaperFig.');
    }
    var dir = resolveClientDir();
    var wasmPath = path.join(dir, 'vendor', 'tiff-wasm', 'tiff_wasm_bg.wasm');
    try {
      var buf = fs.readFileSync(wasmPath);
      wasmBytesCache = new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
      return wasmBytesCache;
    } catch (err) {
      throw new Error('The built-in TIFF decoder failed to load. Reinstall PaperFig.');
    }
  }

  /* Main-thread fallback. Older Chromium builds, including the Chromium 99 in
   * Illustrator's CEP 12, refuse to compile WebAssembly synchronously on the main
   * thread when the module is larger than 4 KB ("WebAssembly.Compile is disallowed
   * on the main thread..."). tiff-wasm initSync() compiles synchronously, so the
   * main thread uses the asynchronous init(), which compiles with
   * WebAssembly.instantiate. One shared promise serves concurrent callers. */
  function ensureMainThread() {
    if (mainReady) { return Promise.resolve(); }
    if (mainInitPromise) { return mainInitPromise; }
    var W = root && root.PaperFigTiffWasm;
    if (!W || typeof W.init !== 'function') {
      return Promise.reject(new Error('The built-in TIFF decoder failed to load. Reinstall PaperFig.'));
    }
    if (W.isReady()) {
      mainReady = true;
      return Promise.resolve();
    }
    var bytes;
    try {
      bytes = loadWasmBytes();
    } catch (err) {
      return Promise.reject(err);
    }
    mainInitPromise = Promise.resolve().then(function () {
      return W.init(new Uint8Array(bytes));
    }).then(function () {
      mainReady = true;
      mainInitPromise = null;
    }, function (err) {
      mainInitPromise = null;
      throw err;
    });
    return mainInitPromise;
  }

  function canUseWorker() {
    return !forceMainThread && !workerDisabled &&
      typeof Worker === 'function' &&
      typeof Blob === 'function' &&
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' &&
      !!fs && !!path;
  }

  function terminate() {
    if (!workerState) { return; }
    var st = workerState;
    workerState = null;
    try { st.worker.terminate(); } catch (ignore) {}
    try { if (st.url) { URL.revokeObjectURL(st.url); } } catch (ignoreUrl) {}
    var keys = Object.keys(st.pending);
    for (var i = 0; i < keys.length; i += 1) {
      var job = st.pending[keys[i]];
      clearTimeout(job.timer);
      job.reject(new Error('TIFF worker terminated'));
    }
  }

  function sendWorker(st, payload, transfers) {
    return new Promise(function (resolve, reject) {
      var id = ++st.nextId;
      payload.id = id;
      var isInit = payload.cmd === 'init';
      var timer = setTimeout(function () {
        delete st.pending[id];
        if (isInit) {
          /* Worker never started: stop trying it for this session. */
          workerDisabled = true;
          terminate();
          reject(new Error('TIFF worker timed out'));
          return;
        }
        /* A slow decode is not a broken worker: decode this job on the main
         * thread, drop the busy worker, and start a fresh one for the next job. */
        if (workerState === st) { terminate(); } else { try { st.worker.terminate(); } catch (ignoreT) {} }
        reject(new Error('TIFF worker timed out'));
      }, isInit ? WORKER_TIMEOUT_MS : workerTimeoutFor(payload));
      st.pending[id] = {
        resolve: resolve,
        reject: reject,
        timer: timer
      };
      try {
        st.worker.postMessage(payload, transfers || []);
      } catch (err) {
        clearTimeout(timer);
        delete st.pending[id];
        reject(err);
      }
    });
  }

  function getWorker() {
    if (!canUseWorker()) { return Promise.reject(new Error('Worker unavailable')); }
    if (workerState) { return workerState.readyPromise.then(function () { return workerState; }); }
    try {
      var dir = resolveClientDir();
      var iife = fs.readFileSync(path.join(dir, 'vendor', 'tiff-wasm', 'tiff-wasm.iife.js'), 'utf8');
      var meta = fs.readFileSync(path.join(dir, 'tiff-metadata.js'), 'utf8');
      var core = fs.readFileSync(path.join(dir, 'tiff-worker.js'), 'utf8');
      var blob = new Blob([iife, '\n;\n', meta, '\n;\n', core], { type: 'application/javascript' });
      var url = URL.createObjectURL(blob);
      var worker = new Worker(url);
      var st = { worker: worker, url: url, nextId: 0, pending: {}, readyPromise: null };
      worker.onmessage = function (ev) {
        var msg = ev.data || {};
        var job = st.pending[msg.id];
        if (!job) { return; }
        delete st.pending[msg.id];
        clearTimeout(job.timer);
        if (msg.ok) { job.resolve(msg.result); }
        else { job.reject(new Error(msg.error || 'TIFF decode failed')); }
      };
      worker.onerror = function (err) {
        workerDisabled = true;
        var keys = Object.keys(st.pending);
        for (var i = 0; i < keys.length; i += 1) {
          var job = st.pending[keys[i]];
          clearTimeout(job.timer);
          job.reject(new Error((err && err.message) || 'TIFF worker error'));
        }
        st.pending = {};
        if (workerState === st) { terminate(); }
      };
      var wasmCopy = new Uint8Array(loadWasmBytes());
      workerState = st;
      st.readyPromise = sendWorker(st, { cmd: 'init', wasmBytes: wasmCopy.buffer }, [wasmCopy.buffer]);
      return st.readyPromise.then(function () { return st; }, function (err) {
        workerDisabled = true;
        terminate();
        throw err;
      });
    } catch (err) {
      workerDisabled = true;
      return Promise.reject(err);
    }
  }

  function readFileBytes(filePath) {
    return new Promise(function (resolve, reject) {
      if (!fs) { reject(new Error('Node.js fs unavailable')); return; }
      fs.stat(filePath, function (stErr, st) {
        if (stErr) { reject(stErr); return; }
        if (st.size > MAX_FILE_BYTES) {
          reject(new Error('Image exceeds the size limit (64M pixels per plane, 8 channels).'));
          return;
        }
        fs.readFile(filePath, function (rdErr, buf) {
          if (rdErr) { reject(rdErr); return; }
          var copy = new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
          resolve(copy);
        });
      });
    });
  }

  function decodeDisplayBytes(bytes, options) {
    var input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (canUseWorker()) {
      var transfer = new Uint8Array(input);
      return getWorker().then(function (st) {
        return sendWorker(st, { cmd: 'decodeDisplay', bytes: transfer.buffer, options: options || null }, [transfer.buffer]);
      }).catch(function (workerErr) {
        if (workerDisabled || !workerState) {
          return ensureMainThread().then(function () {
            return root.PaperFigTiffCore.decodeDisplayBytes(input, options || null);
          });
        }
        throw workerErr;
      });
    }
    return ensureMainThread().then(function () {
      return root.PaperFigTiffCore.decodeDisplayBytes(input, options || null);
    });
  }

  function readMetadataBytes(bytes) {
    var input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (canUseWorker()) {
      var transfer = new Uint8Array(input);
      return getWorker().then(function (st) {
        return sendWorker(st, { cmd: 'readMetadata', bytes: transfer.buffer }, [transfer.buffer]);
      }).catch(function (workerErr) {
        if (workerDisabled || !workerState) {
          return ensureMainThread().then(function () {
            return root.PaperFigTiffCore.readMetadataBytes(input);
          });
        }
        throw workerErr;
      });
    }
    return ensureMainThread().then(function () {
      return root.PaperFigTiffCore.readMetadataBytes(input);
    });
  }

  function decodeRawBytes(bytes, request) {
    var input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (canUseWorker()) {
      var transfer = new Uint8Array(input);
      return getWorker().then(function (st) {
        return sendWorker(st, { cmd: 'decodeRaw', bytes: transfer.buffer, request: request || {} }, [transfer.buffer]);
      }).catch(function (workerErr) {
        if (workerDisabled || !workerState) {
          return ensureMainThread().then(function () {
            return root.PaperFigTiffCore.decodeRawBytes(input, request || {});
          });
        }
        throw workerErr;
      });
    }
    return ensureMainThread().then(function () {
      return root.PaperFigTiffCore.decodeRawBytes(input, request || {});
    });
  }

  function decodeDisplay(filePath, options) {
    return readFileBytes(filePath).then(function (bytes) {
      return decodeDisplayBytes(bytes, options);
    });
  }

  function decodeRaw(filePath, request) {
    return readFileBytes(filePath).then(function (bytes) {
      return decodeRawBytes(bytes, request);
    });
  }

  var TIFF_TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };
  /* Strip, tile, and thumbnail payloads. Header calibration never needs pixel bytes. */
  var TIFF_SKIP_VALUE = { 273: 1, 279: 1, 288: 1, 289: 1, 324: 1, 325: 1, 330: 1, 513: 1, 514: 1, 519: 1, 520: 1, 521: 1 };
  var TIFF_DESC_CAP = 2 * 1024 * 1024;
  var TIFF_VALUE_CAP = 64 * 1024;

  function tiffU16(buf, off, le) {
    return le ? (buf[off] + buf[off + 1] * 256) : (buf[off] * 256 + buf[off + 1]);
  }
  function tiffU32(buf, off, le) {
    return le
      ? (buf[off] + buf[off + 1] * 256 + buf[off + 2] * 65536 + buf[off + 3] * 16777216)
      : (buf[off] * 16777216 + buf[off + 1] * 65536 + buf[off + 2] * 256 + buf[off + 3]);
  }
  function tiffAscii(raw) {
    var end = raw.length;
    var i;
    var s = '';
    while (end > 0 && raw[end - 1] === 0) { end -= 1; }
    for (i = 0; i < end; i += 1) { s += String.fromCharCode(raw[i]); }
    return s;
  }
  function tiffDecodeValue(type, count, raw, le) {
    var i;
    var vals;
    if (type === 2) { return tiffAscii(raw); }
    if (type === 3) {
      vals = [];
      for (i = 0; i < count; i += 1) { vals.push(tiffU16(raw, i * 2, le)); }
      return count === 1 ? vals[0] : vals;
    }
    if (type === 4) {
      vals = [];
      for (i = 0; i < count; i += 1) { vals.push(tiffU32(raw, i * 4, le)); }
      return count === 1 ? vals[0] : vals;
    }
    if (type === 5) {
      vals = [];
      for (i = 0; i < count; i += 1) {
        var den = tiffU32(raw, i * 8 + 4, le);
        vals.push(den ? tiffU32(raw, i * 8, le) / den : 0);
      }
      return count === 1 ? vals[0] : vals;
    }
    return null;
  }

  /* Read byte order, the first IFD, and small metadata values. Does not read strips or tiles. */
  function readTiffHeaderMeta(read, size) {
    function slice(off, len) {
      var buf;
      if (off < 0 || len < 0 || off + len > size) { throw new Error('Truncated TIFF header'); }
      buf = read(off, len);
      if (!buf || buf.length < len) { throw new Error('Truncated TIFF header'); }
      return buf;
    }
    var hdr = slice(0, 8);
    var le = hdr[0] === 73 && hdr[1] === 73;
    var be = hdr[0] === 77 && hdr[1] === 77;
    var magic;
    var big;
    var ifdOff;
    var count;
    var entrySize;
    var inlineN;
    var base;
    var dir;
    var i;
    var fields;
    var width;
    var height;
    var bits;
    var spp;
    var xRes;
    var yRes;
    var resUnit;
    if (!le && !be) { throw new Error('Not a TIFF'); }
    magic = tiffU16(hdr, 2, le);
    if (magic === 42) {
      big = false;
      ifdOff = tiffU32(hdr, 4, le);
    } else if (magic === 43) {
      hdr = slice(0, 16);
      if (tiffU16(hdr, 4, le) !== 8 || tiffU16(hdr, 6, le) !== 0) { throw new Error('Not a TIFF'); }
      big = true;
      ifdOff = tiffU32(hdr, 8, le) + tiffU32(hdr, 12, le) * 4294967296;
    } else {
      throw new Error('Not a TIFF');
    }
    if (big) {
      var countBuf = slice(ifdOff, 8);
      if (tiffU32(countBuf, 4, le) !== 0) { throw new Error('TIFF directory too large'); }
      count = tiffU32(countBuf, 0, le);
      entrySize = 20;
      inlineN = 8;
      base = 8;
    } else {
      count = tiffU16(slice(ifdOff, 2), 0, le);
      entrySize = 12;
      inlineN = 4;
      base = 2;
    }
    if (!(count >= 0) || count > 4096) { throw new Error('TIFF directory too large'); }
    dir = slice(ifdOff, base + count * entrySize);
    fields = {};
    for (i = 0; i < count; i += 1) {
      var e = base + i * entrySize;
      var tag = tiffU16(dir, e, le);
      var type = tiffU16(dir, e + 2, le);
      var cnt;
      var inlineBuf;
      var typeSize;
      var valueBytes;
      var cap;
      var raw;
      var valOff;
      if (TIFF_SKIP_VALUE[tag]) { continue; }
      if (big) {
        if (tiffU32(dir, e + 8, le) !== 0) { continue; }
        cnt = tiffU32(dir, e + 4, le);
        inlineBuf = dir.subarray ? dir.subarray(e + 12, e + 20) : dir.slice(e + 12, e + 20);
      } else {
        cnt = tiffU32(dir, e + 4, le);
        inlineBuf = dir.subarray ? dir.subarray(e + 8, e + 12) : dir.slice(e + 8, e + 12);
      }
      typeSize = TIFF_TYPE_SIZE[type] || 0;
      if (!typeSize || !(cnt >= 0) || cnt > 10000000) { continue; }
      valueBytes = cnt * typeSize;
      cap = tag === 270 ? TIFF_DESC_CAP : TIFF_VALUE_CAP;
      if (valueBytes > cap) { continue; }
      if (valueBytes <= inlineN) {
        raw = inlineBuf.subarray ? inlineBuf.subarray(0, valueBytes) : inlineBuf.slice(0, valueBytes);
      } else {
        valOff = big
          ? (tiffU32(inlineBuf, 0, le) + tiffU32(inlineBuf, 4, le) * 4294967296)
          : tiffU32(inlineBuf, 0, le);
        raw = slice(valOff, valueBytes);
      }
      fields[tag] = tiffDecodeValue(type, cnt, raw, le);
    }
    width = Number(fields[256]) || 0;
    height = Number(fields[257]) || 0;
    if (!(width > 0) || !(height > 0)) { throw new Error('Not a TIFF'); }
    bits = fields[258];
    if (Array.isArray(bits)) { bits = bits[0]; }
    spp = Number(fields[277]) || 1;
    xRes = fields[282];
    yRes = fields[283];
    resUnit = fields[296];
    return {
      width: width,
      height: height,
      bitsPerSample: Number(bits) || 0,
      samplesPerPixel: spp,
      description: fields[270] ? String(fields[270]) : '',
      xResolution: typeof xRes === 'number' ? xRes : null,
      yResolution: typeof yRes === 'number' ? yRes : null,
      resolutionUnit: resUnit == null ? null : resUnit,
      resolution: {
        x: typeof xRes === 'number' ? xRes : null,
        y: typeof yRes === 'number' ? yRes : null,
        unit: resUnit == null ? null : resUnit
      },
      photometric: fields[262] == null ? null : Number(fields[262]),
      sampleFormat: 'uint'
    };
  }

  function readTiffFileHeaderMeta(filePath) {
    if (!fs) { throw new Error('Node.js fs unavailable'); }
    var fd = fs.openSync(filePath, 'r');
    try {
      var st = fs.fstatSync(fd);
      if (st.size > MAX_FILE_BYTES) {
        throw new Error('Image exceeds the size limit (64M pixels per plane, 8 channels).');
      }
      function readAt(off, len) {
        var buf = Buffer.alloc(len);
        var n = fs.readSync(fd, buf, 0, len, off);
        if (n < len) { throw new Error('Truncated TIFF header'); }
        return buf;
      }
      var page = readTiffHeaderMeta(readAt, st.size);
      var Meta = root && root.PaperFigTiffMeta;
      var ds;
      var ser;
      if (!Meta || typeof Meta.inspectDataset !== 'function') { throw new Error('TIFF metadata parser unavailable'); }
      ds = Meta.inspectDataset([page], { relaxPlaneCount: true });
      ser = ds.series && ds.series[0];
      return {
        kind: ds.kind,
        reader: ds.reader,
        width: ser ? ser.sizeX : page.width,
        height: ser ? ser.sizeY : page.height,
        physical: (ser && ser.physical) || {}
      };
    } finally {
      try { fs.closeSync(fd); } catch (ignoreClose) {}
    }
  }

  function readMetadata(filePath) {
    return Promise.resolve().then(function () {
      return readTiffFileHeaderMeta(filePath);
    });
  }

  function init() {
    if (canUseWorker()) {
      return getWorker().then(function () { return true; }).catch(function () {
        return ensureMainThread().then(function () { return true; });
      });
    }
    return ensureMainThread().then(function () {
      return true;
    });
  }

  return {
    init: init,
    configure: configure,
    decodeDisplay: decodeDisplay,
    decodeRaw: decodeRaw,
    readMetadata: readMetadata,
    readTiffHeaderMeta: readTiffHeaderMeta,
    decodeDisplayBytes: decodeDisplayBytes,
    decodeRawBytes: decodeRawBytes,
    readMetadataBytes: readMetadataBytes,
    terminate: terminate
  };
}));
