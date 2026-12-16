/* ImageJ-compatible pixel operations: Gaussian Blur, Unsharp Mask, and LUT application. See LICENSE. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  if (root) { root.PaperFigImageOps = api; }
}(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null)), function (root) {
  'use strict';

  function clampByte(v) {
    return v <= 0 ? 0 : (v >= 255 ? 255 : Math.round(v));
  }

  function makeGaussianKernel(sigma, accuracy) {
    var s = Number(sigma);
    var acc = Number(accuracy || 0.002);
    if (!(s > 0)) { return new Float64Array([1]); }
    var radius = Math.ceil(s * Math.sqrt(-2 * Math.log(acc))) + 1;
    var k = new Float64Array(radius);
    var sum = 1.0;
    k[0] = 1.0;
    for (var i = 1; i < radius; i += 1) {
      var val = Math.exp(-0.5 * (i * i) / (s * s));
      k[i] = val;
      sum += 2.0 * val;
    }
    for (var j = 0; j < radius; j += 1) {
      k[j] /= sum;
    }
    return k;
  }

  function convolveChannelFloat(src, width, height, kernel) {
    var n = width * height;
    var tmp = new Float32Array(n);
    var out = new Float32Array(n);
    var r = kernel.length - 1;
    var k0 = kernel[0];
    var x, y, i, rowOff, lx, rx, ty, by, acc;

    /* Horizontal pass (nearest edge clamping) */
    for (y = 0; y < height; y += 1) {
      rowOff = y * width;
      for (x = 0; x < width; x += 1) {
        acc = src[rowOff + x] * k0;
        for (i = 1; i <= r; i += 1) {
          lx = x - i; if (lx < 0) { lx = 0; }
          rx = x + i; if (rx >= width) { rx = width - 1; }
          acc += (src[rowOff + lx] + src[rowOff + rx]) * kernel[i];
        }
        tmp[rowOff + x] = acc;
      }
    }

    /* Vertical pass (nearest edge clamping) */
    for (y = 0; y < height; y += 1) {
      rowOff = y * width;
      for (x = 0; x < width; x += 1) {
        acc = tmp[rowOff + x] * k0;
        for (i = 1; i <= r; i += 1) {
          ty = y - i; if (ty < 0) { ty = 0; }
          by = y + i; if (by >= height) { by = height - 1; }
          acc += (tmp[ty * width + x] + tmp[by * width + x]) * kernel[i];
        }
        out[rowOff + x] = acc;
      }
    }
    return out;
  }

  function gaussianBlurRgba(data, width, height, sigma, accuracy) {
    var n = width * height;
    if (n <= 0 || !(sigma > 0)) { return data; }
    var kernel = makeGaussianKernel(sigma, accuracy || 0.002);
    var ch = new Float32Array(n);
    var c, i, blurred;
    for (c = 0; c < 3; c += 1) {
      for (i = 0; i < n; i += 1) { ch[i] = data[i * 4 + c]; }
      blurred = convolveChannelFloat(ch, width, height, kernel);
      for (i = 0; i < n; i += 1) { data[i * 4 + c] = clampByte(blurred[i]); }
    }
    return data;
  }

  function unsharpMaskRgba(data, width, height, sigma, weight) {
    var n = width * height;
    var w = weight == null ? 0.40 : Number(weight);
    var s = sigma == null ? 1.0 : Number(sigma);
    if (n <= 0 || !(s > 0) || !(w > 0 && w < 0.999)) { return data; }
    var kernel = makeGaussianKernel(s, 0.01);
    var inv = 1.0 / (1.0 - w);
    var ch = new Float32Array(n);
    var c, i, blurred;
    for (c = 0; c < 3; c += 1) {
      for (i = 0; i < n; i += 1) { ch[i] = data[i * 4 + c]; }
      blurred = convolveChannelFloat(ch, width, height, kernel);
      for (i = 0; i < n; i += 1) {
        data[i * 4 + c] = clampByte((ch[i] - w * blurred[i]) * inv);
      }
    }
    return data;
  }

  function applyLutRgba(data, lutName, lutsApi) {
    var L = lutsApi || (root && root.PaperFigLuts);
    if (!L || !lutName || lutName === 'None') { return data; }
    var table = L.get(lutName);
    if (!table) { return data; }
    for (var i = 0; i < data.length; i += 4) {
      var y = Math.round((299 * data[i] + 587 * data[i + 1] + 114 * data[i + 2]) / 1000);
      if (y < 0) { y = 0; } else if (y > 255) { y = 255; }
      var o = y * 3;
      data[i] = table[o];
      data[i + 1] = table[o + 1];
      data[i + 2] = table[o + 2];
    }
    return data;
  }

  return {
    makeGaussianKernel: makeGaussianKernel,
    gaussianBlurRgba: gaussianBlurRgba,
    unsharpMaskRgba: unsharpMaskRgba,
    applyLutRgba: applyLutRgba
  };
}));
