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

  function readMetadata(filePath) {
    return readFileBytes(filePath).then(function (bytes) {
      return readMetadataBytes(bytes);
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
    decodeDisplayBytes: decodeDisplayBytes,
    decodeRawBytes: decodeRawBytes,
    readMetadataBytes: readMetadataBytes,
    terminate: terminate
  };
}));
