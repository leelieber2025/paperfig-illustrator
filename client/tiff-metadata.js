/* OME-TIFF, ImageJ hyperstack, and generic multi-page TIFF metadata parser. See LICENSE. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  if (root) { root.PaperFigTiffMeta = api; }
}(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null)), function () {
  'use strict';

  var UNIT_TO_UM = {
    pm: 0.000001,
    'Å': 0.0001,
    '\u212b': 0.0001,
    nm: 0.001,
    um: 1,
    'µm': 1,
    'μm': 1,
    micron: 1,
    microns: 1,
    mm: 1000,
    cm: 10000,
    m: 1000000
  };

  function decodeIjEscapes(text) {
    return String(text || '').replace(/\\u([0-9a-fA-F]{4})/g, function (_, hex) {
      return String.fromCharCode(parseInt(hex, 16));
    });
  }

  function toUm(value, unit) {
    var v = Number(value);
    var key = decodeIjEscapes(String(unit || 'µm')).replace(/^\s+|\s+$/g, '');
    if (!Object.prototype.hasOwnProperty.call(UNIT_TO_UM, key)) {
      throw new Error('Unsupported length unit: ' + key);
    }
    if (!isFinite(v) || v < 1e-12 || v > 1e12) {
      throw new Error('Length outside valid range');
    }
    return v * UNIT_TO_UM[key];
  }

  function fixUtf8Mojibake(text) {
    var s = String(text || '');
    if (!/[\x80-\xff]/.test(s)) { return s; }
    var bytes = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i += 1) {
      var code = s.charCodeAt(i);
      if (code > 255) { return s; }
      bytes[i] = code;
    }
    try {
      if (typeof TextDecoder === 'function') {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      }
    } catch (ignore) {}
    return s;
  }

  function decodeXmlEntities(text) {
    return String(text || '')
      .replace(/&#(x[0-9a-f]+|\d+);/gi, function (_, n) {
        return String.fromCharCode(n.charAt(0).toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : parseInt(n, 10));
      })
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }

  function parseAttrs(text) {
    var a = {};
    String(text || '').replace(/([\w:]+)\s*=\s*(["'])([\s\S]*?)\2/g, function (_, k, q, v) {
      a[k] = decodeXmlEntities(v);
      return _;
    });
    return a;
  }

  function rationalValue(v) {
    if (typeof v === 'number') { return isFinite(v) ? v : null; }
    if (Array.isArray(v) && v.length >= 2 && Number(v[1])) {
      var r = Number(v[0]) / Number(v[1]);
      return isFinite(r) ? r : null;
    }
    return null;
  }

  function parseIjDescription(desc) {
    var text = String(desc || '');
    if (!/^ImageJ=/i.test(text)) { return null; }
    var kv = {};
    var lines = text.split(/\r?\n/);
    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i];
      var eq = line.indexOf('=');
      if (eq > 0) {
        kv[line.slice(0, eq).trim().toLowerCase()] = decodeIjEscapes(line.slice(eq + 1).trim());
      }
    }
    return kv;
  }

  function parseIjDisplayRange(desc) {
    var kv = parseIjDescription(desc);
    if (!kv) { return null; }
    var min = kv.min !== undefined ? Number(kv.min) : NaN;
    var max = kv.max !== undefined ? Number(kv.max) : NaN;
    if (isFinite(min) && isFinite(max) && max >= min) {
      return { min: min, max: max };
    }
    return null;
  }

  function parseIjSliceLabels(ijMetaBytes, ijCounts) {
    if (!ijMetaBytes || !ijCounts || !ijCounts.length) { return []; }
    try {
      var bytes = ijMetaBytes instanceof Uint8Array ? ijMetaBytes : new Uint8Array(ijMetaBytes);
      if (bytes.length < 12) { return []; }
      var magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
      var le = magic === 'IJIJ';
      var be = magic === 'JIJI';
      if (!le && !be) { return []; }
      var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      function u32(o) { return le ? view.getUint32(o, true) : view.getUint32(o, false); }
      function u16(o) { return le ? view.getUint16(o, true) : view.getUint16(o, false); }
      var headerSize = ijCounts[0];
      if (!headerSize || headerSize > bytes.length) { return []; }
      var countIdx = 1;
      var offset = headerSize;
      var labels = [];
      for (var pos = 4; pos + 8 <= headerSize; pos += 8) {
        var type = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
        if (le) { type = type.split('').reverse().join(''); }
        var n = u32(pos + 4);
        for (var k = 0; k < n && countIdx < ijCounts.length; k += 1, countIdx += 1) {
          var len = ijCounts[countIdx];
          if (type === 'labl' && offset + len <= bytes.length) {
            var chars = [];
            for (var j = 0; j + 1 < len; j += 2) {
              var code = u16(offset + j);
              if (code === 0) { break; }
              chars.push(String.fromCharCode(code));
            }
            labels.push(chars.join(''));
          }
          offset += len;
        }
      }
      return labels;
    } catch (ignore) {
      return [];
    }
  }

  function parseOme(xml, pageCount, opts) {
    var relaxPlanes = !!(opts && opts.relaxPlaneCount);
    if (!/<(?:\w+:)?Pixels\b/.test(xml)) { return null; }
    var omeMatch = /<(?:\w+:)?OME\b([^>]*)>/.exec(xml);
    var rootUuid = omeMatch ? (parseAttrs(omeMatch[1]).UUID || '') : '';
    var pixelsRe = /<(?:\w+:)?Pixels\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?Pixels>/g;
    var seriesList = [];
    var m;
    while ((m = pixelsRe.exec(xml))) {
      var a = parseAttrs(m[1]);
      var body = m[2];
      var sizeX = Number(a.SizeX);
      var sizeY = Number(a.SizeY);
      var sizeC = Number(a.SizeC);
      var sizeZ = Number(a.SizeZ);
      var sizeT = Number(a.SizeT);
      if (!(sizeX > 0 && sizeY > 0 && sizeC > 0 && sizeZ > 0 && sizeT > 0)) {
        throw new Error('Invalid OME dimensions');
      }
      var names = [];
      var chRe = /<(?:\w+:)?Channel\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?Channel>)/g;
      var cm;
      while ((cm = chRe.exec(body))) {
        var ca = parseAttrs(cm[1]);
        var spp = Number(ca.SamplesPerPixel || 1);
        if (spp > 1 && sizeC === spp) {
          /* Packed RGB channel in OME-TIFF: expand names per sample */
          for (var s = 0; s < spp; s += 1) {
            names.push(ca.Name ? ca.Name + '-' + (s + 1) : ('C' + (names.length + 1)));
          }
        } else {
          names.push(ca.Name || ('C' + (names.length + 1)));
        }
      }
      while (names.length < sizeC) { names.push('C' + (names.length + 1)); }
      if (names.length > sizeC) { names = names.slice(0, sizeC); }

      var orderStr = String(a.DimensionOrder || 'XYCZT');
      var order = orderStr.slice(2).split('');
      if (order.length !== 3 || order.slice().sort().join('') !== 'CTZ') {
        throw new Error('Invalid OME order');
      }
      var dims = { C: sizeC, Z: sizeZ, T: sizeT };
      var linear = (function (ord, dm) {
        return function (pos) {
          var idx = 0, mul = 1;
          for (var i = 0; i < ord.length; i += 1) {
            var k = ord[i];
            idx += pos[k] * mul;
            mul *= dm[k];
          }
          return idx;
        };
      }(order, dims));

      var mapping = {};
      var tdRe = /<(?:\w+:)?TiffData\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?TiffData>)/g;
      var foundTd = false;
      var tm;
      while ((tm = tdRe.exec(body))) {
        foundTd = true;
        var ta = parseAttrs(tm[1]);
        var tdInner = tm[2] || '';
        var uuidMatch = /<(?:\w+:)?UUID\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?UUID>|<(?:\w+:)?UUID\b([^>]*)\/>/.exec(tdInner);
        if (uuidMatch) {
          var ua = parseAttrs(uuidMatch[1] || uuidMatch[3] || '');
          var uText = decodeXmlEntities((uuidMatch[2] || '').trim());
          if ((uText && rootUuid && uText !== rootUuid) || (ua.FileName && !uText) || (ua.FileName && rootUuid && uText !== rootUuid)) {
            throw new Error('Multi-file OME datasets need a single-file OME-TIFF export first.');
          }
        }
        var start = linear({
          C: Number(ta.FirstC || 0),
          Z: Number(ta.FirstZ || 0),
          T: Number(ta.FirstT || 0)
        });
        var first = Number(ta.IFD || 0);
        var defaultCount = ta.IFD != null ? 1 : (sizeC * sizeZ * sizeT);
        var count = ta.PlaneCount != null ? Number(ta.PlaneCount) : defaultCount;
        if (count === 0) { continue; }
        if (count < 1 || first + count > pageCount) {
          /* Calibration reads one page header. Physical size does not need the plane map. */
          if (relaxPlanes) { continue; }
          throw new Error('Invalid OME plane count');
        }
        for (var q = 0; q < count; q += 1) {
          if (mapping[start + q] != null) { throw new Error('Overlapping OME mapping'); }
          mapping[start + q] = first + q;
        }
      }
      if (!foundTd) {
        /* Fallback: sequential mapping if TiffData omitted in single-series file */
        var total = sizeC * sizeZ * sizeT;
        if (seriesList.length === 0 && total <= pageCount) {
          for (var p = 0; p < total; p += 1) { mapping[p] = p; }
        } else {
          throw new Error('OME TiffData absent');
        }
      }

      var skipped = [];
      function phys(v, u, axis) {
        if (!v) { return null; }
        try { return toUm(v, u || 'µm'); } catch (e) {
          skipped.push(axis + ' ' + v + ' ' + (u || ''));
          return null;
        }
      }
      var physical = {
        x: phys(a.PhysicalSizeX, a.PhysicalSizeXUnit, 'X'),
        y: phys(a.PhysicalSizeY, a.PhysicalSizeYUnit, 'Y')
      };
      if (skipped.length) {
        physical.x = null;
        physical.y = null;
        physical.unitWarning = skipped.join(', ');
      }

      seriesList.push({
        sizeX: sizeX,
        sizeY: sizeY,
        sizeC: sizeC,
        sizeZ: sizeZ,
        sizeT: sizeT,
        names: names,
        physical: physical,
        linear: linear,
        mapping: mapping,
        ifdFor: (function (lin, map) {
          return function (c, z, t) { return map[lin({ C: c, Z: z, T: t })]; };
        }(linear, mapping))
      });
    }
    if (!seriesList.length) { return null; }
    return { kind: 'ome', series: seriesList };
  }

  function parseResolutionPhysical(pageInfo, ijKv) {
    var res = pageInfo.resolution || {};
    var xRes = rationalValue(res.x != null ? res.x : pageInfo.xResolution);
    var yRes = rationalValue(res.y != null ? res.y : pageInfo.yResolution);
    var unit = ijKv && ijKv.unit ? String(ijKv.unit).trim() : '';
    if (!unit) { return {}; }
    var low = unit.toLowerCase();
    if (low === 'inch' || low === 'in' || low === 'cm' || low === 'pixel' || low === 'pixels' || low === 'px') {
      return {};
    }
    var umPerUnit;
    try { umPerUnit = toUm(1, unit); } catch (e) {
      return { x: null, y: null, unitWarning: unit };
    }
    var physical = {};
    if (xRes && xRes > 0) { physical.x = umPerUnit / xRes; }
    if (yRes && yRes > 0) { physical.y = umPerUnit / yRes; }
    return physical;
  }

  /**
   * Inspect TIFF page infos (from tiff-wasm) and return a unified dataset descriptor.
   * pageInfos: array of { width, height, bitsPerSample, samplesPerPixel, sampleFormat, description, xResolution, yResolution, resolutionUnit, tags }
   */
  function inspectDataset(pageInfos, opts) {
    if (!pageInfos || !pageInfos.length) { throw new Error('No TIFF planes'); }
    var first = pageInfos[0];
    var desc = fixUtf8Mojibake(first.description || '');
    var pageCount = pageInfos.length;

    /* 1. OME-TIFF */
    var ome = parseOme(desc, pageCount, opts);
    if (ome) {
      return {
        kind: 'ome',
        reader: 'OME-TIFF (WASM)',
        seriesCount: ome.series.length,
        series: ome.series,
        unlabelledStack: false
      };
    }

    /* 2. ImageJ hyperstack / ImageJ TIFF */
    var ijKv = parseIjDescription(desc);
    if (ijKv && (pageCount > 1 || ijKv.channels || ijKv.slices || ijKv.frames)) {
      var sizeC = Math.max(1, parseInt(ijKv.channels || '1', 10) || 1);
      var sizeZ = Math.max(1, parseInt(ijKv.slices || '1', 10) || 1);
      var sizeT = Math.max(1, parseInt(ijKv.frames || '1', 10) || 1);
      if (sizeC * sizeZ * sizeT !== pageCount && pageCount > 1) {
        if (sizeC === 1 && sizeZ === 1 && sizeT === 1) {
          sizeZ = pageCount;
        }
      }
      var ijSpp = first.samplesPerPixel || 1;
      var ijPacked = false;
      var names = [];
      if (ijSpp >= 3) {
        if (sizeC > 1) {
          throw new Error('Cannot read this TIFF (multi-channel packed RGB stack). Split channels in ImageJ first.');
        }
        ijPacked = true;
        sizeC = 3;
        names = ['R', 'G', 'B'];
      } else {
        var labels = [];
        if (first.tags && first.tags.get) {
          labels = parseIjSliceLabels(first.tags.get(50839), first.tags.get(50838));
        }
        for (var c = 0; c < sizeC; c += 1) {
          var lbl = labels[c] ? String(labels[c]).split('\n')[0].trim() : '';
          names.push(lbl || ('C' + (c + 1)));
        }
      }
      var physical = parseResolutionPhysical(first, ijKv);
      return {
        kind: 'imagej',
        reader: 'ImageJ TIFF (WASM)',
        seriesCount: 1,
        unlabelledStack: false,
        series: [{
          sizeX: first.width,
          sizeY: first.height,
          sizeC: sizeC,
          sizeZ: sizeZ,
          sizeT: sizeT,
          packedSamples: ijPacked,
          names: names,
          physical: physical,
          /* ImageJ order: C fastest, then Z, then T (or 1 IFD per Z/T slice for packed RGB) */
          ifdFor: ijPacked
            ? function (ci, zi, ti) { return ti * sizeZ + zi; }
            : function (ci, zi, ti) { return (ti * sizeZ + zi) * sizeC + ci; }
        }]
      };
    }

    /* 3. Single-page TIFF (or RGB/multi-sample single page) */
    if (pageCount === 1) {
      var spp = first.samplesPerPixel || 1;
      var sNames = [];
      if (spp === 3 || spp === 4) {
        sNames = ['R', 'G', 'B'];
      } else {
        for (var i = 0; i < spp; i += 1) { sNames.push('C' + (i + 1)); }
      }
      return {
        kind: 'single',
        reader: 'TIFF (WASM)',
        seriesCount: 1,
        unlabelledStack: false,
        series: [{
          sizeX: first.width,
          sizeY: first.height,
          sizeC: spp === 4 ? 3 : spp,
          sizeZ: 1,
          sizeT: 1,
          packedSamples: spp > 1,
          names: sNames,
          physical: parseResolutionPhysical(first, ijKv),
          ifdFor: function () { return 0; }
        }]
      };
    }

    /* 4. Unlabelled multi-page TIFF: treat as Z stack if uniform */
    for (var p = 1; p < pageCount; p += 1) {
      var pi = pageInfos[p];
      if (pi.width !== first.width || pi.height !== first.height || pi.bitsPerSample !== first.bitsPerSample) {
        throw new Error('Cannot read this TIFF (mixed page dimensions or bit depth). Supported: 8/16-bit gray or RGB TIFF, OME-TIFF and ImageJ TIFF.');
      }
    }
    var uSpp = first.samplesPerPixel || 1;
    return {
      kind: 'zstack',
      reader: 'Multi-page TIFF Z-stack (WASM)',
      seriesCount: 1,
      unlabelledStack: true,
      series: [{
        sizeX: first.width,
        sizeY: first.height,
        sizeC: uSpp === 4 ? 3 : uSpp,
        sizeZ: pageCount,
        sizeT: 1,
        packedSamples: uSpp > 1,
        names: uSpp >= 3 ? ['R', 'G', 'B'] : ['C1'],
        physical: parseResolutionPhysical(first, ijKv),
        ifdFor: function (ci, zi) { return zi; }
      }]
    };
  }

  return {
    toUm: toUm,
    parseIjDescription: parseIjDescription,
    parseIjDisplayRange: parseIjDisplayRange,
    parseIjSliceLabels: parseIjSliceLabels,
    parseOme: parseOme,
    inspectDataset: inspectDataset
  };
}));
