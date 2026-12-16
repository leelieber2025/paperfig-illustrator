/* Core TIFF/OME-TIFF/ImageJ decoding engine. Runs in a Blob Worker or on the main thread. See LICENSE. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  if (root) { root.PaperFigTiffCore = api; }
}(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null)), function (root) {
  'use strict';

  var MAX_PIXELS = 64000000;
  var MAX_SAMPLES = 128000000;
  var MAX_CHANNELS = 8;
  var SUPPORTED_COMPRESSIONS = {
    none: 1, uncompressed: 1, lzw: 1, deflate: 1, 'adobe-deflate': 1,
    packbits: 1, jpeg: 1, 'old-jpeg': 1
  };

  function getWasm() {
    var w = root && root.PaperFigTiffWasm;
    if (!w) { throw new Error('The built-in TIFF decoder failed to load. Reinstall PaperFig.'); }
    return w;
  }

  function getMeta() {
    var m = root && root.PaperFigTiffMeta;
    if (!m) { throw new Error('The built-in TIFF decoder failed to load. Reinstall PaperFig.'); }
    return m;
  }

  function validatePage(info) {
    var comp = String(info.compression || 'none').toLowerCase();
    if (comp && !SUPPORTED_COMPRESSIONS[comp]) {
      throw new Error('Unsupported TIFF compression: ' + info.compression + '. Save as LZW, Deflate or uncompressed TIFF.');
    }
    var photo = String(info.photometric || 'min-is-black').toLowerCase();
    if (photo !== 'min-is-black' && photo !== 'min-is-white' && photo !== 'rgb' && photo !== 'ycbcr') {
      throw new Error('Cannot read this TIFF (photometric ' + info.photometric + '). Supported: 8/16-bit gray or RGB TIFF, OME-TIFF and ImageJ TIFF.');
    }
    var sf = String(info.sampleFormat || 'uint').toLowerCase();
    if (sf && sf !== 'uint' && sf !== 'unsigned') {
      throw new Error('Cannot read this TIFF (' + info.sampleFormat + ' samples). Supported: 8/16-bit gray or RGB TIFF, OME-TIFF and ImageJ TIFF.');
    }
    var bits = Number(info.bitsPerSample);
    if (bits !== 8 && bits !== 16) {
      throw new Error('Cannot read this TIFF (' + bits + '-bit samples). Supported: 8/16-bit gray or RGB TIFF, OME-TIFF and ImageJ TIFF.');
    }
    var w = Number(info.width);
    var h = Number(info.height);
    if (!(w > 0 && h > 0)) {
      throw new Error('Cannot read this TIFF (invalid dimensions). Supported: 8/16-bit gray or RGB TIFF, OME-TIFF and ImageJ TIFF.');
    }
    if (w * h > MAX_PIXELS) {
      throw new Error('Image exceeds the size limit (64M pixels per plane, 8 channels).');
    }
  }

  function map16To8Value(v, min, scale) {
    var out = Math.floor((v - min) * scale + 0.5);
    return out < 0 ? 0 : (out > 255 ? 255 : out);
  }

  /**
   * Decode single-page TIFF for RGB workflow display as RGBA8.
   * Supports 8-bit & 16-bit gray/RGB/RGBA, compressed/tiled/planar/BigTIFF.
   */
  function decodeDisplayBytes(bytes) {
    var W = getWasm();
    var Meta = getMeta();
    var input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var reader = W.openTiff(input, { maxPixels: MAX_PIXELS });
    try {
      if (reader.pageCount > 1) {
        throw new Error('Multi-page TIFF/stack detected — export a single merged RGB image first');
      }
      var page = reader.page(0);
      var info = page.info;
      validatePage(info);
      if (info.orientation && info.orientation !== 1) {
        throw new Error('Unsupported TIFF orientation (' + info.orientation + ')');
      }
      var spp = Number(info.samplesPerPixel || 1);
      if (spp !== 1 && spp !== 3 && spp !== 4) {
        throw new Error('Cannot read this TIFF (' + spp + ' samples per pixel). Supported: 8/16-bit gray or RGB TIFF, OME-TIFF and ImageJ TIFF.');
      }
      var raster = page.readRaster();
      var w = raster.width;
      var h = raster.height;
      var n = w * h;
      var rSpp = raster.samplesPerPixel;
      var data = raster.data;
      var rgba = new Uint8ClampedArray(n * 4);
      var i, p;

      if (info.bitsPerSample === 8) {
        if (rSpp === 1) {
          for (i = 0, p = 0; i < n; i += 1, p += 4) {
            var g = data[i];
            rgba[p] = g; rgba[p + 1] = g; rgba[p + 2] = g; rgba[p + 3] = 255;
          }
        } else if (rSpp === 3) {
          for (i = 0, p = 0; i < n; i += 1, p += 4) {
            var s3 = i * 3;
            rgba[p] = data[s3]; rgba[p + 1] = data[s3 + 1]; rgba[p + 2] = data[s3 + 2]; rgba[p + 3] = 255;
          }
        } else {
          for (i = 0, p = 0; i < n; i += 1, p += 4) {
            var s4 = i * rSpp;
            rgba[p] = data[s4]; rgba[p + 1] = data[s4 + 1]; rgba[p + 2] = data[s4 + 2]; rgba[p + 3] = data[s4 + 3];
          }
        }
      } else {
        /* 16-bit -> 8-bit per ImageJ ShortProcessor.create8BitImage */
        var ijRange = Meta.parseIjDisplayRange(info.description);
        var chCount = rSpp >= 3 ? 3 : 1;
        var mins = new Float64Array(chCount);
        var scales = new Float64Array(chCount);
        var c;
        for (c = 0; c < chCount; c += 1) {
          var lo, hi;
          if (ijRange) {
            lo = ijRange.min;
            hi = ijRange.max;
          } else {
            lo = 65535;
            hi = 0;
            for (i = 0; i < n; i += 1) {
              var v = data[i * rSpp + c];
              if (v < lo) { lo = v; }
              if (v > hi) { hi = v; }
            }
          }
          mins[c] = lo;
          scales[c] = hi === lo ? 1 : (256 / (hi - lo));
        }
        if (rSpp === 1) {
          var m0 = mins[0], sc0 = scales[0];
          for (i = 0, p = 0; i < n; i += 1, p += 4) {
            var gv = map16To8Value(data[i], m0, sc0);
            rgba[p] = gv; rgba[p + 1] = gv; rgba[p + 2] = gv; rgba[p + 3] = 255;
          }
        } else {
          var mr = mins[0], sr = scales[0];
          var mg = mins[1], sg = scales[1];
          var mb = mins[2], sb = scales[2];
          for (i = 0, p = 0; i < n; i += 1, p += 4) {
            var idx = i * rSpp;
            rgba[p] = map16To8Value(data[idx], mr, sr);
            rgba[p + 1] = map16To8Value(data[idx + 1], mg, sg);
            rgba[p + 2] = map16To8Value(data[idx + 2], mb, sb);
            rgba[p + 3] = rSpp >= 4 ? (data[idx + 3] >> 8) : 255;
          }
        }
      }
      return {
        width: w,
        height: h,
        bitsPerSample: info.bitsPerSample,
        samplesPerPixel: rSpp,
        data: rgba
      };
    } finally {
      reader.close();
    }
  }

  /**
   * Decode raw planes (uint8 or uint16) for Raw page (OME-TIFF, ImageJ hyperstack, or TIFF).
   */
  function decodeRawBytes(bytes, request) {
    request = request || {};
    var W = getWasm();
    var Meta = getMeta();
    var input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var reader = W.openTiff(input, { maxPixels: MAX_PIXELS });
    try {
      var pageCount = reader.pageCount;
      var pageInfos = [];
      for (var pi = 0; pi < pageCount; pi += 1) {
        var pg = reader.page(pi);
        var inf = pg.info;
        /* Attach tags only on page 0 where OME/ImageJ metadata lives */
        if (pi === 0) { inf = Object.assign({}, inf, { tags: pg.tags }); }
        pageInfos.push(inf);
      }
      var ds = Meta.inspectDataset(pageInfos);
      var seriesIdx = Number(request.series || 0);
      if (seriesIdx < 0 || seriesIdx >= ds.seriesCount || seriesIdx % 1 !== 0) {
        throw new Error('Series index outside dataset');
      }
      var ser = ds.series[seriesIdx];
      var z = Number(request.z || 0);
      var t = Number(request.t || 0);
      if (z < 0 || z >= ser.sizeZ || t < 0 || t >= ser.sizeT || z % 1 !== 0 || t % 1 !== 0) {
        throw new Error('Z/T index outside dataset');
      }
      if (ser.sizeC < 1 || ser.sizeC > MAX_CHANNELS) {
        throw new Error('Image exceeds the size limit (64M pixels per plane, 8 channels).');
      }

      var planes = [];
      var w = 0, h = 0, bits = 0;

      if (ser.packedSamples) {
        var packedIdx = ser.ifdFor(0, z, t);
        var packedPage = reader.page(packedIdx);
        var packedInfo = packedPage.info;
        validatePage(packedInfo);
        var pr = packedPage.readRaster();
        w = pr.width;
        h = pr.height;
        bits = packedInfo.bitsPerSample;
        if (w * h > MAX_PIXELS || w * h * ser.sizeC > MAX_SAMPLES) {
          throw new Error('Image exceeds the size limit (64M pixels per plane, 8 channels).');
        }
        var pn = w * h;
        var pSpp = pr.samplesPerPixel;
        for (var ch = 0; ch < ser.sizeC; ch += 1) {
          var arr = bits === 16 ? new Uint16Array(pn) : new Uint8Array(pn);
          for (var k = 0; k < pn; k += 1) { arr[k] = pr.data[k * pSpp + ch]; }
          planes.push(arr);
        }
      } else {
        for (var c = 0; c < ser.sizeC; c += 1) {
          var ifdIdx = ser.ifdFor(c, z, t);
          if (ifdIdx == null || ifdIdx < 0 || ifdIdx >= pageCount) {
            throw new Error('Missing TIFF plane');
          }
          var pObj = reader.page(ifdIdx);
          var pInfo = pObj.info;
          validatePage(pInfo);
          var r = pObj.readRaster();
          if (c === 0) {
            w = r.width;
            h = r.height;
            bits = pInfo.bitsPerSample;
            if (w * h > MAX_PIXELS || w * h * ser.sizeC > MAX_SAMPLES) {
              throw new Error('Image exceeds the size limit (64M pixels per plane, 8 channels).');
            }
          } else if (r.width !== w || r.height !== h || pInfo.bitsPerSample !== bits) {
            throw new Error('Mixed plane layout');
          }
          var count = w * h;
          if (r.samplesPerPixel === 1) {
            var exact = bits === 16 ? new Uint16Array(count) : new Uint8Array(count);
            exact.set(r.data.subarray(0, count));
            planes.push(exact);
          } else if (c === 0 && r.samplesPerPixel >= ser.sizeC) {
            /* Packed RGB OME page holding all channels in one IFD */
            for (var sc = 0; sc < ser.sizeC; sc += 1) {
              var sArr = bits === 16 ? new Uint16Array(count) : new Uint8Array(count);
              for (var si = 0; si < count; si += 1) { sArr[si] = r.data[si * r.samplesPerPixel + sc]; }
              planes.push(sArr);
            }
            break;
          } else {
            var ch0 = bits === 16 ? new Uint16Array(count) : new Uint8Array(count);
            for (var ji = 0; ji < count; ji += 1) { ch0[ji] = r.data[ji * r.samplesPerPixel]; }
            planes.push(ch0);
          }
        }
      }

      return {
        width: w,
        height: h,
        bits: bits,
        names: ser.names.slice(0, planes.length),
        planes: planes,
        physical: ser.physical || {},
        sizeZ: ser.sizeZ,
        sizeT: ser.sizeT,
        seriesCount: ds.seriesCount,
        series: seriesIdx,
        z: z,
        t: t,
        reader: ds.reader,
        unlabelledStack: !!ds.unlabelledStack
      };
    } finally {
      reader.close();
    }
  }

  /* Worker message loop when running inside a DedicatedWorkerGlobalScope */
  if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined') {
    self.onmessage = function (ev) {
      var msg = ev.data || {};
      var id = msg.id;
      try {
        if (msg.cmd === 'init') {
          var W = getWasm();
          if (!W.isReady()) {
            W.initSync(new Uint8Array(msg.wasmBytes));
          }
          self.postMessage({ id: id, ok: true });
          return;
        }
        if (msg.cmd === 'decodeDisplay') {
          var res = decodeDisplayBytes(new Uint8Array(msg.bytes));
          self.postMessage({ id: id, ok: true, result: res }, [res.data.buffer]);
          return;
        }
        if (msg.cmd === 'decodeRaw') {
          var raw = decodeRawBytes(new Uint8Array(msg.bytes), msg.request);
          var transfers = raw.planes.map(function (p) { return p.buffer; });
          self.postMessage({ id: id, ok: true, result: raw }, transfers);
          return;
        }
        throw new Error('Unknown worker command: ' + msg.cmd);
      } catch (err) {
        self.postMessage({ id: id, ok: false, error: err && err.message ? err.message : String(err) });
      }
    };
  }

  return {
    decodeDisplayBytes: decodeDisplayBytes,
    decodeRawBytes: decodeRawBytes
  };
}));
