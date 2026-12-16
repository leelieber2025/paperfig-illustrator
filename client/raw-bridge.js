/* Pure JS/WASM raw TIFF/OME-TIFF/ImageJ loader queue. No external process required. See LICENSE. */
(function (root) {
  'use strict';
  var S = root.SciScientific;
  var NATIVE_TIFF_MAX = 268435456;

  function create(extensionPath) {
    var fs = root.require('fs');
    var path = root.require('path');
    var queue = Promise.resolve();

    if (root.PaperFigTiff && root.PaperFigTiff.configure && extensionPath) {
      root.PaperFigTiff.configure({ clientDir: path.join(extensionPath, 'client') });
    }

    function readNative(source, req) {
      return new Promise(function (resolve, reject) {
        fs.readFile(source, function (err, buf) { if (err) { reject(err); } else { resolve(buf); } });
      }).then(function (buf) { return S.nativeTiff(buf, req); });
    }

    function decodeWithWasm(source, req) {
      if (!root.PaperFigTiff || !root.PaperFigTiff.decodeRaw) {
        return Promise.reject(new Error('The built-in TIFF decoder failed to load. Reinstall PaperFig.'));
      }
      return root.PaperFigTiff.decodeRaw(source, req).then(function (d) {
        return S.prepare(d);
      });
    }

    function load(source, plane) {
      plane = plane || {};
      var req = { source: source, series: Number(plane.series || 0), z: Number(plane.z || 0), t: Number(plane.t || 0) };
      var task = function () {
        return Promise.resolve().then(function () {
          if (!/\.tiff?$/i.test(String(source || ''))) {
            throw new Error('Only TIFF, OME-TIFF and ImageJ TIFF are supported; this file format is not supported.');
          }
          var st = fs.statSync(source);
          if (st.size <= NATIVE_TIFF_MAX) {
            return readNative(source, req).catch(function () {
              return decodeWithWasm(source, req);
            });
          }
          return decodeWithWasm(source, req);
        });
      };
      var result = queue.then(task, task);
      queue = result.catch(function () {});
      return result;
    }

    function stop() {
      if (root.PaperFigTiff && root.PaperFigTiff.terminate) {
        try { root.PaperFigTiff.terminate(); } catch (ignore) {}
      }
    }

    return {
      load: load,
      stop: stop
    };
  }

  root.SciRawBridge = { create: create };
}(typeof window !== 'undefined' ? window : this));
