var PaperFigTiffWasm = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // package/js/lite.js
  var lite_exports = {};
  __export(lite_exports, {
    TAG_IDS: () => TAG_IDS,
    TAG_NAMES: () => TAG_NAMES,
    Tags: () => Tags,
    TiffError: () => TiffError,
    TiffPage: () => TiffPage,
    TiffReader: () => TiffReader,
    TiffWriter: () => TiffWriter,
    countPages: () => countPages,
    decodeTiff: () => decodeTiff,
    default: () => init,
    encodeTiff: () => encodeTiff,
    extractPages: () => extractPages,
    init: () => init,
    initSync: () => initSync2,
    isReady: () => isReady,
    mergeTiffs: () => mergeTiffs,
    openTiff: () => openTiff,
    readTiffInfo: () => readTiffInfo,
    splitTiff: () => splitTiff
  });

  // package/pkg-lite/tiff_wasm.js
  var import_meta = {};
  var TiffDecoder = class {
    __destroy_into_raw() {
      const ptr = this.__wbg_ptr;
      this.__wbg_ptr = 0;
      TiffDecoderFinalization.unregister(this);
      return ptr;
    }
    free() {
      const ptr = this.__destroy_into_raw();
      wasm.__wbg_tiffdecoder_free(ptr, 0);
    }
    /**
     * RGBA of a page, or of a region in displayed coordinates (`width` 0: the whole page).
     * @param {number} page
     * @param {number} x
     * @param {number} y
     * @param {number} width
     * @param {number} height
     * @param {number} orientation_code
     * @returns {Uint8Array}
     */
    decodeRgba(page, x, y, width, height, orientation_code) {
      const ret = wasm.tiffdecoder_decodeRgba(this.__wbg_ptr, page, x, y, width, height, orientation_code);
      if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
      }
      var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
      wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
      return v1;
    }
    /**
     * Samples of a page or of a region in stored coordinates, as a typed array (see `TiffFile::decode_samples`).
     * @param {number} page
     * @param {number} x
     * @param {number} y
     * @param {number} width
     * @param {number} height
     * @returns {any}
     */
    decodeSamples(page, x, y, width, height) {
      const ret = wasm.tiffdecoder_decodeSamples(this.__wbg_ptr, page, x, y, width, height);
      if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
      }
      return takeFromExternrefTable0(ret[0]);
    }
    /**
     * File offset of a page's directory (main page or SubIFD handle).
     * @param {number} page
     * @returns {number}
     */
    directoryOffset(page) {
      const ret = wasm.tiffdecoder_directoryOffset(this.__wbg_ptr, page);
      if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
      }
      return ret[0];
    }
    /**
     * Width and height as rendered with this orientation handling (0 apply, 1 libtiff, 2 ignore).
     * @param {number} page
     * @param {number} orientation_code
     * @returns {Uint32Array}
     */
    displaySize(page, orientation_code) {
      const ret = wasm.tiffdecoder_displaySize(this.__wbg_ptr, page, orientation_code);
      if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
      }
      var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
      wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
      return v1;
    }
    /**
     * Opens a TIFF file (the bytes are copied into the decoder). `max_pixels` caps the size of one decode
     * (0: 2^28 pixels). Throws when the header or first directory is unreadable.
     * @param {Uint8Array | number[]} bytes
     * @param {number} max_pixels
     */
    constructor(bytes, max_pixels) {
      const val2 = +max_pixels;
      const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
      const len0 = WASM_VECTOR_LEN;
      const ret = wasm.tiffdecoder_new(ptr0, len0, val2);
      if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
      }
      this.__wbg_ptr = ret[0];
      TiffDecoderFinalization.register(this, this.__wbg_ptr, this);
      return this;
    }
    /**
     * Number of pages (main directories).
     * @returns {number}
     */
    get pageCount() {
      const ret = wasm.tiffdecoder_pageCount(this.__wbg_ptr);
      return ret >>> 0;
    }
    /**
     * Stored height (from the directory only).
     * @param {number} page
     * @returns {number}
     */
    pageHeight(page) {
      const ret = wasm.tiffdecoder_pageHeight(this.__wbg_ptr, page);
      if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
      }
      return ret[0] >>> 0;
    }
    /**
     * Stored width (from the directory only).
     * @param {number} page
     * @returns {number}
     */
    pageWidth(page) {
      const ret = wasm.tiffdecoder_pageWidth(this.__wbg_ptr, page);
      if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
      }
      return ret[0] >>> 0;
    }
    /**
     * Handles of a page's SubIFD images; they work wherever a page index does.
     * @param {number} page
     * @returns {Uint32Array}
     */
    subPages(page) {
      const ret = wasm.tiffdecoder_subPages(this.__wbg_ptr, page);
      if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
      }
      var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
      wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
      return v1;
    }
  };
  if (Symbol.dispose) TiffDecoder.prototype[Symbol.dispose] = TiffDecoder.prototype.free;
  var TiffEncoder = class {
    __destroy_into_raw() {
      const ptr = this.__wbg_ptr;
      this.__wbg_ptr = 0;
      TiffEncoderFinalization.unregister(this);
      return ptr;
    }
    free() {
      const ptr = this.__destroy_into_raw();
      wasm.__wbg_tiffencoder_free(ptr, 0);
    }
    /**
     * Encodes samples (chunky, one little-endian element per sample) as a page.
     * @param {Uint8Array | number[]} data
     * @param {number} width
     * @param {number} height
     * @param {number} samples_per_pixel
     * @param {number} bits
     * @param {number} format
     * @param {number} photometric
     * @param {Uint16Array | number[] | null | undefined} colormap
     * @param {Uint16Array | number[]} extra
     * @param {number} compression
     * @param {number} dpi
     * @param {number} quality
     * @param {number} tile_width
     * @param {number} tile_height
     * @param {boolean} predictor
     * @param {Uint8Array | number[]} tags
     */
    addRaster(data, width, height, samples_per_pixel, bits, format, photometric, colormap, extra, compression, dpi, quality, tile_width, tile_height, predictor, tags) {
      const val5 = +width;
      const val6 = +height;
      const val7 = +samples_per_pixel;
      const val8 = +bits;
      const val9 = +format;
      const val10 = +photometric;
      const val11 = +compression;
      const val12 = +dpi;
      const val13 = +quality;
      const val14 = +tile_width;
      const val15 = +tile_height;
      const val16 = +predictor;
      let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3;
      try {
        ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = isLikeNone(colormap) ? 0 : passArray16ToWasm0(colormap, wasm.__wbindgen_malloc);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passArray16ToWasm0(extra, wasm.__wbindgen_malloc);
        len2 = WASM_VECTOR_LEN;
        ptr3 = passArray8ToWasm0(tags, wasm.__wbindgen_malloc);
        len3 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr3) {
          wasm.__wbindgen_free(ptr3, len3 * 1, 1);
        }
        if (ptr2) {
          wasm.__wbindgen_free(ptr2, len2 * 2, 2);
        }
        if (ptr1) {
          wasm.__wbindgen_free(ptr1, len1 * 2, 2);
        }
        if (ptr0) {
          wasm.__wbindgen_free(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      const ret = wasm.tiffencoder_addRaster(this.__wbg_ptr, ptr0, len0, val5, val6, val7, val8, val9, val10, ptr1, len1, ptr2, len2, val11, val12, val13, val14, val15, val16, ptr3, len3);
      if (ret[1]) {
        throw takeFromExternrefTable0(ret[0]);
      }
    }
    /**
     * Encodes RGBA pixels (`width * height * 4` bytes) as a page. `mode`: 0 auto, 1 bilevel, 2 gray, 3 RGB,
     * 4 RGBA. `compression`: 0 auto (G4 for bilevel, LZW otherwise) or a TIFF code. `tags`: serialised extra tags.
     * @param {Uint8Array | number[]} rgba
     * @param {number} width
     * @param {number} height
     * @param {number} mode
     * @param {number} compression
     * @param {number} threshold
     * @param {number} dpi
     * @param {number} quality
     * @param {number} tile_width
     * @param {number} tile_height
     * @param {boolean} predictor
     * @param {Uint8Array | number[]} tags
     */
    addRgba(rgba, width, height, mode, compression, threshold, dpi, quality, tile_width, tile_height, predictor, tags) {
      const val3 = +width;
      const val4 = +height;
      const val5 = +mode;
      const val6 = +compression;
      const val7 = +threshold;
      const val8 = +dpi;
      const val9 = +quality;
      const val10 = +tile_width;
      const val11 = +tile_height;
      const val12 = +predictor;
      let ptr0, len0, ptr1, len1;
      try {
        ptr0 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passArray8ToWasm0(tags, wasm.__wbindgen_malloc);
        len1 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr1) {
          wasm.__wbindgen_free(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_free(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      const ret = wasm.tiffencoder_addRgba(this.__wbg_ptr, ptr0, len0, val3, val4, val5, val6, val7, val8, val9, val10, val11, val12, ptr1, len1);
      if (ret[1]) {
        throw takeFromExternrefTable0(ret[0]);
      }
    }
    /**
     * Copies pages of a TIFF as they are (no decoding, no re-compression): all of them, or the 0 based `pages` in
     * the given order. Returns the number of pages added.
     * @param {Uint8Array | number[]} bytes
     * @param {Uint32Array | number[] | null} [pages]
     * @returns {number}
     */
    addTiff(bytes, pages) {
      let ptr0, len0, ptr1, len1;
      try {
        ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = isLikeNone(pages) ? 0 : passArray32ToWasm0(pages, wasm.__wbindgen_malloc);
        len1 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr1) {
          wasm.__wbindgen_free(ptr1, len1 * 4, 4);
        }
        if (ptr0) {
          wasm.__wbindgen_free(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      const ret = wasm.tiffencoder_addTiff(this.__wbg_ptr, ptr0, len0, ptr1, len1);
      if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
      }
      return ret[0] >>> 0;
    }
    /**
     * The TIFF file. The encoder is empty afterwards and can build another one.
     * @returns {Uint8Array}
     */
    finish() {
      const ret = wasm.tiffencoder_finish(this.__wbg_ptr);
      if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
      }
      var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
      wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
      return v1;
    }
    /**
     * `big`: write a BigTIFF.
     * @param {boolean} big
     */
    constructor(big) {
      const ret = wasm.tiffencoder_new(big);
      this.__wbg_ptr = ret;
      TiffEncoderFinalization.register(this, this.__wbg_ptr, this);
      return this;
    }
    /**
     * Pages added so far.
     * @returns {number}
     */
    get pageCount() {
      const ret = wasm.tiffencoder_pageCount(this.__wbg_ptr);
      return ret >>> 0;
    }
  };
  if (Symbol.dispose) TiffEncoder.prototype[Symbol.dispose] = TiffEncoder.prototype.free;
  function __wbg_get_imports() {
    const import0 = {
      __proto__: null,
      __wbg_Error_208446807d0d1e30: function(arg0, arg1) {
        const ret = Error(getStringFromWasm0(arg0, arg1));
        return ret;
      },
      __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
        throw new Error(getStringFromWasm0(arg0, arg1));
      },
      __wbg_new_from_slice_1ed4a41a79189233: function(arg0, arg1) {
        const ret = new Uint16Array(getArrayU16FromWasm0(arg0, arg1));
        return ret;
      },
      __wbg_new_from_slice_31fd9592d83f3fe6: function(arg0, arg1) {
        const ret = new BigInt64Array(getArrayI64FromWasm0(arg0, arg1));
        return ret;
      },
      __wbg_new_from_slice_3512352010266e02: function(arg0, arg1) {
        const ret = new Uint32Array(getArrayU32FromWasm0(arg0, arg1));
        return ret;
      },
      __wbg_new_from_slice_355c10c5d8f2addb: function(arg0, arg1) {
        const ret = new Float32Array(getArrayF32FromWasm0(arg0, arg1));
        return ret;
      },
      __wbg_new_from_slice_4ebeaebaf10267f2: function(arg0, arg1) {
        const ret = new BigUint64Array(getArrayU64FromWasm0(arg0, arg1));
        return ret;
      },
      __wbg_new_from_slice_aaf85a9746711968: function(arg0, arg1) {
        const ret = new Float64Array(getArrayF64FromWasm0(arg0, arg1));
        return ret;
      },
      __wbg_new_from_slice_b8daf545a41c6aa0: function(arg0, arg1) {
        const ret = new Uint8Array(getArrayU8FromWasm0(arg0, arg1));
        return ret;
      },
      __wbg_new_from_slice_c8184102bc38811b: function(arg0, arg1) {
        const ret = new Int16Array(getArrayI16FromWasm0(arg0, arg1));
        return ret;
      },
      __wbg_new_from_slice_d9c5662e7fd80ccd: function(arg0, arg1) {
        const ret = new Int8Array(getArrayI8FromWasm0(arg0, arg1));
        return ret;
      },
      __wbg_new_from_slice_e0c60a796e12bb7c: function(arg0, arg1) {
        const ret = new Int32Array(getArrayI32FromWasm0(arg0, arg1));
        return ret;
      },
      __wbindgen_init_externref_table: function() {
        const table = wasm.__wbindgen_externrefs;
        table.set(0, void 0);
        table.set(1024, void 0);
        table.set(1025, null);
        table.set(1026, true);
        table.set(1027, false);
      }
    };
    return {
      __proto__: null,
      "./tiff_wasm_bg.js": import0
    };
  }
  var TiffDecoderFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
  }, unregister: () => {
  } } : new FinalizationRegistry((ptr) => wasm.__wbg_tiffdecoder_free(ptr, 1));
  var TiffEncoderFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
  }, unregister: () => {
  } } : new FinalizationRegistry((ptr) => wasm.__wbg_tiffencoder_free(ptr, 1));
  function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
  }
  function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
  }
  function getArrayI16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
  }
  function getArrayI32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
  }
  function getArrayI64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getBigInt64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
  }
  function getArrayI8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
  }
  function getArrayU16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
  }
  function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
  }
  function getArrayU64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getBigUint64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
  }
  function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
  }
  var cachedBigInt64ArrayMemory0 = null;
  function getBigInt64ArrayMemory0() {
    if (cachedBigInt64ArrayMemory0 === null || cachedBigInt64ArrayMemory0.byteLength === 0) {
      cachedBigInt64ArrayMemory0 = new BigInt64Array(wasm.memory.buffer);
    }
    return cachedBigInt64ArrayMemory0;
  }
  var cachedBigUint64ArrayMemory0 = null;
  function getBigUint64ArrayMemory0() {
    if (cachedBigUint64ArrayMemory0 === null || cachedBigUint64ArrayMemory0.byteLength === 0) {
      cachedBigUint64ArrayMemory0 = new BigUint64Array(wasm.memory.buffer);
    }
    return cachedBigUint64ArrayMemory0;
  }
  var cachedFloat32ArrayMemory0 = null;
  function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
      cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
  }
  var cachedFloat64ArrayMemory0 = null;
  function getFloat64ArrayMemory0() {
    if (cachedFloat64ArrayMemory0 === null || cachedFloat64ArrayMemory0.byteLength === 0) {
      cachedFloat64ArrayMemory0 = new Float64Array(wasm.memory.buffer);
    }
    return cachedFloat64ArrayMemory0;
  }
  var cachedInt16ArrayMemory0 = null;
  function getInt16ArrayMemory0() {
    if (cachedInt16ArrayMemory0 === null || cachedInt16ArrayMemory0.byteLength === 0) {
      cachedInt16ArrayMemory0 = new Int16Array(wasm.memory.buffer);
    }
    return cachedInt16ArrayMemory0;
  }
  var cachedInt32ArrayMemory0 = null;
  function getInt32ArrayMemory0() {
    if (cachedInt32ArrayMemory0 === null || cachedInt32ArrayMemory0.byteLength === 0) {
      cachedInt32ArrayMemory0 = new Int32Array(wasm.memory.buffer);
    }
    return cachedInt32ArrayMemory0;
  }
  var cachedInt8ArrayMemory0 = null;
  function getInt8ArrayMemory0() {
    if (cachedInt8ArrayMemory0 === null || cachedInt8ArrayMemory0.byteLength === 0) {
      cachedInt8ArrayMemory0 = new Int8Array(wasm.memory.buffer);
    }
    return cachedInt8ArrayMemory0;
  }
  function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
  }
  var cachedUint16ArrayMemory0 = null;
  function getUint16ArrayMemory0() {
    if (cachedUint16ArrayMemory0 === null || cachedUint16ArrayMemory0.byteLength === 0) {
      cachedUint16ArrayMemory0 = new Uint16Array(wasm.memory.buffer);
    }
    return cachedUint16ArrayMemory0;
  }
  var cachedUint32ArrayMemory0 = null;
  function getUint32ArrayMemory0() {
    if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
      cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
    }
    return cachedUint32ArrayMemory0;
  }
  var cachedUint8ArrayMemory0 = null;
  function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
      cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
  }
  function isLikeNone(x) {
    return x === void 0 || x === null;
  }
  function passArray16ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 2, 2) >>> 0;
    getUint16ArrayMemory0().set(arg, ptr / 2);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
  }
  function passArray32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getUint32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
  }
  function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
  }
  function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
  }
  var cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true });
  cachedTextDecoder.decode();
  var MAX_SAFARI_DECODE_BYTES = 2146435072;
  var numBytesDecoded = 0;
  function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
      cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true });
      cachedTextDecoder.decode();
      numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
  }
  var WASM_VECTOR_LEN = 0;
  var wasmModule;
  var wasmInstance;
  var wasm;
  function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedBigInt64ArrayMemory0 = null;
    cachedBigUint64ArrayMemory0 = null;
    cachedFloat32ArrayMemory0 = null;
    cachedFloat64ArrayMemory0 = null;
    cachedInt16ArrayMemory0 = null;
    cachedInt32ArrayMemory0 = null;
    cachedInt8ArrayMemory0 = null;
    cachedUint16ArrayMemory0 = null;
    cachedUint32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
  }
  async function __wbg_load(module, imports) {
    if (typeof Response === "function" && module instanceof Response) {
      if (!module.ok) {
        throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
      }
      if (typeof WebAssembly.instantiateStreaming === "function") {
        try {
          return await WebAssembly.instantiateStreaming(module, imports);
        } catch (e) {
          const validResponse = expectedResponseType(module.type);
          if (validResponse && module.headers.get("Content-Type") !== "application/wasm") {
            console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);
          } else {
            throw e;
          }
        }
      }
      const bytes = await module.arrayBuffer();
      return await WebAssembly.instantiate(bytes, imports);
    } else {
      const instance = await WebAssembly.instantiate(module, imports);
      if (instance instanceof WebAssembly.Instance) {
        return { instance, module };
      } else {
        return instance;
      }
    }
    function expectedResponseType(type) {
      switch (type) {
        case "basic":
        case "cors":
        case "default":
          return true;
      }
      return false;
    }
  }
  function initSync(module) {
    if (wasm !== void 0) return wasm;
    if (module !== void 0) {
      if (Object.getPrototypeOf(module) === Object.prototype) {
        ({ module } = module);
      } else {
        console.warn("using deprecated parameters for `initSync()`; pass a single object instead");
      }
    }
    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
      module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
  }
  var __wbg_init_promise;
  async function __wbg_init(module_or_path) {
    if (wasm !== void 0) return wasm;
    if (__wbg_init_promise === void 0) {
      __wbg_init_promise = __wbg_init_once(module_or_path);
      __wbg_init_promise.catch(() => {
        __wbg_init_promise = void 0;
      });
    }
    return __wbg_init_promise;
  }
  async function __wbg_init_once(module_or_path) {
    if (module_or_path !== void 0) {
      if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
        ({ module_or_path } = module_or_path);
      } else {
        console.warn("using deprecated parameters for the initialization function; pass a single object instead");
      }
    }
    if (module_or_path === void 0) {
      module_or_path = new URL("tiff_wasm_bg.wasm", import_meta.url);
    }
    const imports = __wbg_get_imports();
    if (typeof module_or_path === "string" || typeof Request === "function" && module_or_path instanceof Request || typeof URL === "function" && module_or_path instanceof URL) {
      module_or_path = fetch(module_or_path);
    }
    const { instance, module } = await __wbg_load(await module_or_path, imports);
    return __wbg_finalize_init(instance, module);
  }

  // package/js/tags.js
  var TIFF_TAGS = {
    254: "NewSubfileType",
    255: "SubfileType",
    256: "ImageWidth",
    257: "ImageLength",
    258: "BitsPerSample",
    259: "Compression",
    262: "PhotometricInterpretation",
    263: "Threshholding",
    264: "CellWidth",
    265: "CellLength",
    266: "FillOrder",
    269: "DocumentName",
    270: "ImageDescription",
    271: "Make",
    272: "Model",
    273: "StripOffsets",
    274: "Orientation",
    277: "SamplesPerPixel",
    278: "RowsPerStrip",
    279: "StripByteCounts",
    280: "MinSampleValue",
    281: "MaxSampleValue",
    282: "XResolution",
    283: "YResolution",
    284: "PlanarConfiguration",
    285: "PageName",
    286: "XPosition",
    287: "YPosition",
    288: "FreeOffsets",
    289: "FreeByteCounts",
    290: "GrayResponseUnit",
    291: "GrayResponseCurve",
    292: "T4Options",
    293: "T6Options",
    296: "ResolutionUnit",
    297: "PageNumber",
    301: "TransferFunction",
    305: "Software",
    306: "DateTime",
    315: "Artist",
    316: "HostComputer",
    317: "Predictor",
    318: "WhitePoint",
    319: "PrimaryChromaticities",
    320: "ColorMap",
    321: "HalftoneHints",
    322: "TileWidth",
    323: "TileLength",
    324: "TileOffsets",
    325: "TileByteCounts",
    330: "SubIFDs",
    332: "InkSet",
    333: "InkNames",
    334: "NumberOfInks",
    336: "DotRange",
    337: "TargetPrinter",
    338: "ExtraSamples",
    339: "SampleFormat",
    340: "SMinSampleValue",
    341: "SMaxSampleValue",
    342: "TransferRange",
    347: "JPEGTables",
    512: "JPEGProc",
    513: "JPEGInterchangeFormat",
    514: "JPEGInterchangeFormatLength",
    515: "JPEGRestartInterval",
    517: "JPEGLosslessPredictors",
    518: "JPEGPointTransforms",
    519: "JPEGQTables",
    520: "JPEGDCTables",
    521: "JPEGACTables",
    529: "YCbCrCoefficients",
    530: "YCbCrSubSampling",
    531: "YCbCrPositioning",
    532: "ReferenceBlackWhite",
    700: "XMLPacket",
    32781: "ImageID",
    32995: "Matteing",
    32996: "DataType",
    32997: "ImageDepth",
    32998: "TileDepth",
    33421: "CFARepeatPatternDim",
    33422: "CFAPattern",
    33432: "Copyright",
    33723: "IPTCNAA",
    34377: "Photoshop",
    34665: "ExifIFD",
    34675: "ICCProfile",
    34853: "GPSIFD",
    37724: "ImageSourceData",
    40965: "InteroperabilityIFD",
    50706: "DNGVersion"
  };
  var EXIF_TAGS = {
    33434: "ExposureTime",
    33437: "FNumber",
    34850: "ExposureProgram",
    34852: "SpectralSensitivity",
    34855: "PhotographicSensitivity",
    34856: "OECF",
    34864: "SensitivityType",
    36864: "ExifVersion",
    36867: "DateTimeOriginal",
    36868: "DateTimeDigitized",
    36880: "OffsetTime",
    36881: "OffsetTimeOriginal",
    36882: "OffsetTimeDigitized",
    37121: "ComponentsConfiguration",
    37122: "CompressedBitsPerPixel",
    37377: "ShutterSpeedValue",
    37378: "ApertureValue",
    37379: "BrightnessValue",
    37380: "ExposureBiasValue",
    37381: "MaxApertureValue",
    37382: "SubjectDistance",
    37383: "MeteringMode",
    37384: "LightSource",
    37385: "Flash",
    37386: "FocalLength",
    37396: "SubjectArea",
    37500: "MakerNote",
    37510: "UserComment",
    37520: "SubSecTime",
    37521: "SubSecTimeOriginal",
    37522: "SubSecTimeDigitized",
    40960: "FlashpixVersion",
    40961: "ColorSpace",
    40962: "PixelXDimension",
    40963: "PixelYDimension",
    40964: "RelatedSoundFile",
    40965: "InteroperabilityIFD",
    41483: "FlashEnergy",
    41484: "SpatialFrequencyResponse",
    41486: "FocalPlaneXResolution",
    41487: "FocalPlaneYResolution",
    41488: "FocalPlaneResolutionUnit",
    41492: "SubjectLocation",
    41493: "ExposureIndex",
    41495: "SensingMethod",
    41728: "FileSource",
    41729: "SceneType",
    41730: "CFAPattern",
    41985: "CustomRendered",
    41986: "ExposureMode",
    41987: "WhiteBalance",
    41988: "DigitalZoomRatio",
    41989: "FocalLengthIn35mmFilm",
    41990: "SceneCaptureType",
    41991: "GainControl",
    41992: "Contrast",
    41993: "Saturation",
    41994: "Sharpness",
    41995: "DeviceSettingDescription",
    41996: "SubjectDistanceRange",
    42016: "ImageUniqueID",
    42032: "CameraOwnerName",
    42033: "BodySerialNumber",
    42034: "LensSpecification",
    42035: "LensMake",
    42036: "LensModel",
    42037: "LensSerialNumber"
  };
  var GPS_TAGS = {
    0: "GPSVersionID",
    1: "GPSLatitudeRef",
    2: "GPSLatitude",
    3: "GPSLongitudeRef",
    4: "GPSLongitude",
    5: "GPSAltitudeRef",
    6: "GPSAltitude",
    7: "GPSTimeStamp",
    8: "GPSSatellites",
    9: "GPSStatus",
    10: "GPSMeasureMode",
    11: "GPSDOP",
    12: "GPSSpeedRef",
    13: "GPSSpeed",
    14: "GPSTrackRef",
    15: "GPSTrack",
    16: "GPSImgDirectionRef",
    17: "GPSImgDirection",
    18: "GPSMapDatum",
    19: "GPSDestLatitudeRef",
    20: "GPSDestLatitude",
    21: "GPSDestLongitudeRef",
    22: "GPSDestLongitude",
    23: "GPSDestBearingRef",
    24: "GPSDestBearing",
    25: "GPSDestDistanceRef",
    26: "GPSDestDistance",
    27: "GPSProcessingMethod",
    28: "GPSAreaInformation",
    29: "GPSDateStamp",
    30: "GPSDifferential",
    31: "GPSHPositioningError"
  };
  var byName = (table) => Object.fromEntries(Object.entries(table).map(([id, name]) => [name, Number(id)]));
  var TAG_IDS = { tiff: byName(TIFF_TAGS), exif: byName(EXIF_TAGS), gps: byName(GPS_TAGS) };
  var TAG_NAMES = { tiff: TIFF_TAGS, exif: EXIF_TAGS, gps: GPS_TAGS };
  var COMPRESSION = {
    1: "none",
    2: "ccitt-rle",
    3: "ccitt-g3",
    4: "ccitt-g4",
    5: "lzw",
    6: "ojpeg",
    7: "jpeg",
    8: "deflate",
    32773: "packbits",
    32946: "deflate",
    34887: "lerc",
    34925: "lzma",
    5e4: "zstd",
    50001: "webp",
    50002: "jpegxl"
  };
  var PHOTOMETRIC = {
    0: "min-is-white",
    1: "min-is-black",
    2: "rgb",
    3: "palette",
    4: "mask",
    5: "separated",
    6: "ycbcr",
    8: "cielab",
    9: "icclab",
    10: "itulab",
    32844: "logl",
    32845: "logluv"
  };

  // package/js/directory.js
  var TiffError = class extends Error {
    constructor(message, options) {
      super(message, options);
      this.name = "TiffError";
    }
  };
  var Tags = class {
    /** @param {'tiff' | 'exif' | 'gps'} kind */
    constructor(kind, fields = /* @__PURE__ */ new Map()) {
      this.kind = kind;
      this.fields = fields;
      this.exif = void 0;
      this.gps = void 0;
    }
    /** Value of a tag by number or name ('ImageWidth'), or undefined. */
    get(tag) {
      return this.fields.get(typeof tag === "number" ? tag : TAG_IDS[this.kind][tag]);
    }
    has(tag) {
      return this.get(tag) !== void 0;
    }
    /** Name of a tag number in this directory kind, or undefined when unknown. */
    nameOf(tag) {
      return TAG_NAMES[this.kind][tag];
    }
    /** [tag number, value] pairs. */
    [Symbol.iterator]() {
      return this.fields[Symbol.iterator]();
    }
    /** Plain object of the tags by name (unknown tags by number), with `exif` and `gps` nested. */
    toJSON() {
      const out = {};
      for (const [tag, value] of this.fields) {
        out[this.nameOf(tag) ?? String(tag)] = ArrayBuffer.isView(value) ? Array.from(value) : value;
      }
      if (this.exif) out.Exif = this.exif.toJSON();
      if (this.gps) out.GPS = this.gps.toJSON();
      return out;
    }
  };
  var first = (value) => value === void 0 ? void 0 : typeof value === "number" || typeof value === "string" ? value : value[0];
  var list = (value) => value === void 0 ? [] : typeof value === "number" ? [value] : Array.from(value);
  function pageInfo(tags) {
    const width = first(tags.get(256)) ?? 0;
    const height = first(tags.get(257)) ?? 0;
    const compressionCode2 = first(tags.get(259)) ?? 1;
    const photometricCode = first(tags.get(262));
    const bits = list(tags.get(258));
    const unit = first(tags.get(296)) ?? 2;
    const x = first(tags.get(282));
    const y = first(tags.get(283));
    const pageNumber = tags.get(297);
    const extra = list(tags.get(338));
    return {
      width,
      height,
      compression: COMPRESSION[compressionCode2] ?? `unknown-${compressionCode2}`,
      compressionCode: compressionCode2,
      photometric: photometricCode === void 0 ? void 0 : PHOTOMETRIC[photometricCode] ?? `unknown-${photometricCode}`,
      photometricCode,
      bitsPerSample: bits.length ? bits[0] : 1,
      samplesPerPixel: first(tags.get(277)) ?? 1,
      sampleFormat: { 1: "uint", 2: "int", 3: "float" }[first(tags.get(339)) ?? 1] ?? "unknown",
      alpha: extra.length === 0 ? "none" : extra[0] === 1 ? "premultiplied" : extra[0] === 2 ? "straight" : "none",
      planar: (first(tags.get(284)) ?? 1) === 2,
      tiled: tags.has(322) && tags.has(324),
      tileWidth: tags.has(324) ? first(tags.get(322)) : void 0,
      tileHeight: tags.has(324) ? first(tags.get(323)) : void 0,
      subImages: list(tags.get(330)).length,
      orientation: first(tags.get(274)) ?? 1,
      fillOrder: first(tags.get(266)) ?? 1,
      predictor: first(tags.get(317)) ?? 1,
      resolution: x === void 0 ? void 0 : { x, y: y ?? x, unit: unit === 3 ? "cm" : unit === 1 ? "none" : "inch" },
      pageNumber: pageNumber === void 0 ? void 0 : { index: list(pageNumber)[0], total: list(pageNumber)[1] },
      subfileType: first(tags.get(254)) ?? 0,
      description: first(tags.get(270)),
      documentName: first(tags.get(269)),
      pageName: first(tags.get(285)),
      software: first(tags.get(305)),
      dateTime: first(tags.get(306)),
      artist: first(tags.get(315)),
      make: first(tags.get(271)),
      model: first(tags.get(272)),
      copyright: first(tags.get(33432))
    };
  }
  function toBytes(data) {
    if (data instanceof Uint8Array) return data;
    if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    if (data instanceof ArrayBuffer || typeof SharedArrayBuffer !== "undefined" && data instanceof SharedArrayBuffer) return new Uint8Array(data);
    throw new TiffError("expected an ArrayBuffer, a typed array, a DataView or a Buffer");
  }
  var bytesOf = (v, o, n) => n === 1 ? v.getUint8(o) : new Uint8Array(v.buffer.slice(v.byteOffset + o, v.byteOffset + o + n));
  var TYPES = {
    1: [1, bytesOf],
    // BYTE
    2: [1, readAscii],
    // ASCII
    3: [2, (v, o, n, le) => many(n, Uint16Array, (i) => v.getUint16(o + 2 * i, le))],
    // SHORT
    4: [4, (v, o, n, le) => many(n, Uint32Array, (i) => v.getUint32(o + 4 * i, le))],
    // LONG
    5: [8, (v, o, n, le) => many(n, Array, (i) => v.getUint32(o + 8 * i, le) / v.getUint32(o + 8 * i + 4, le))],
    // RATIONAL
    6: [1, (v, o, n) => many(n, Int8Array, (i) => v.getInt8(o + i))],
    // SBYTE
    7: [1, bytesOf],
    // UNDEFINED
    8: [2, (v, o, n, le) => many(n, Int16Array, (i) => v.getInt16(o + 2 * i, le))],
    // SSHORT
    9: [4, (v, o, n, le) => many(n, Int32Array, (i) => v.getInt32(o + 4 * i, le))],
    // SLONG
    10: [8, (v, o, n, le) => many(n, Array, (i) => v.getInt32(o + 8 * i, le) / v.getInt32(o + 8 * i + 4, le))],
    // SRATIONAL
    11: [4, (v, o, n, le) => many(n, Float32Array, (i) => v.getFloat32(o + 4 * i, le))],
    // FLOAT
    12: [8, (v, o, n, le) => many(n, Float64Array, (i) => v.getFloat64(o + 8 * i, le))],
    // DOUBLE
    13: [4, (v, o, n, le) => many(n, Uint32Array, (i) => v.getUint32(o + 4 * i, le))],
    // IFD
    16: [8, (v, o, n, le) => many(n, Array, (i) => Number(v.getBigUint64(o + 8 * i, le)))],
    // LONG8
    17: [8, (v, o, n, le) => many(n, Array, (i) => Number(v.getBigInt64(o + 8 * i, le)))],
    // SLONG8
    18: [8, (v, o, n, le) => many(n, Array, (i) => Number(v.getBigUint64(o + 8 * i, le)))]
    // IFD8
  };
  function many(count, ArrayType, read) {
    if (count === 1) return read(0);
    const out = new ArrayType(count);
    for (let i = 0; i < count; i++) out[i] = read(i);
    return out;
  }
  function readAscii(view, offset, count) {
    const strings = [];
    let current = "";
    for (let i = 0; i < count; i++) {
      const code = view.getUint8(offset + i);
      if (code === 0) {
        strings.push(current);
        current = "";
      } else {
        current += String.fromCharCode(code);
      }
    }
    if (current) strings.push(current);
    return strings.length === 1 ? strings[0] : strings;
  }
  function readHeader(bytes) {
    if (bytes.byteLength < 8) throw new TiffError("not a TIFF file");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const order = view.getUint16(0);
    if (order !== 18761 && order !== 19789) throw new TiffError("not a TIFF file");
    const little = order === 18761;
    const magic = view.getUint16(2, little);
    if (magic === 42) return { view, little, big: false, first: view.getUint32(4, little) };
    if (magic === 43 && bytes.byteLength >= 16) return { view, little, big: true, first: Number(view.getBigUint64(8, little)) };
    throw new TiffError("not a TIFF file");
  }
  function readDirectory(header, offset, tags, seen) {
    const { view, little, big } = header;
    const entrySize = big ? 20 : 12;
    const inline = big ? 8 : 4;
    if (offset + (big ? 8 : 2) > view.byteLength) throw new TiffError(`directory at ${offset} is outside the file`);
    const count = big ? Number(view.getBigUint64(offset, little)) : view.getUint16(offset, little);
    const start = offset + (big ? 8 : 2);
    if (start + count * entrySize + inline > view.byteLength) throw new TiffError(`directory at ${offset} is outside the file`);
    for (let i = 0; i < count; i++) {
      const entry = start + i * entrySize;
      const tag = view.getUint16(entry, little);
      const type = view.getUint16(entry + 2, little);
      const n = big ? Number(view.getBigUint64(entry + 4, little)) : view.getUint32(entry + 4, little);
      const spec = TYPES[type];
      if (!spec || n === 0) continue;
      const byteLength = spec[0] * n;
      const field = entry + (big ? 12 : 8);
      const at = byteLength > inline ? big ? Number(view.getBigUint64(field, little)) : view.getUint32(field, little) : field;
      if (at + byteLength > view.byteLength) continue;
      const value = spec[1](view, at, n, little);
      tags.fields.set(tag, value);
      if ((tag === 34665 || tag === 34853) && typeof value === "number" && !seen.has(value)) {
        seen.add(value);
        const kind = tag === 34665 ? "exif" : "gps";
        try {
          tags[kind] = readDirectory(header, value, new Tags(kind), seen).tags;
        } catch {
        }
      }
    }
    const nextField = start + count * entrySize;
    const next = big ? Number(view.getBigUint64(nextField, little)) : view.getUint32(nextField, little);
    return { tags, next };
  }
  function readDirectories(bytes, limit = Infinity) {
    const header = readHeader(bytes);
    const pages = [];
    const seen = /* @__PURE__ */ new Set();
    let offset = header.first;
    while (offset && pages.length < limit && !seen.has(offset)) {
      seen.add(offset);
      let result;
      try {
        result = readDirectory(header, offset, new Tags("tiff"), seen);
      } catch (error) {
        if (pages.length === 0) throw error;
        break;
      }
      pages.push(result.tags);
      offset = result.next;
    }
    if (pages.length === 0) throw new TiffError("the TIFF file has no pages");
    return pages;
  }
  function readDirectoryAt(bytes, offset) {
    const header = readHeader(bytes);
    return readDirectory(header, offset, new Tags("tiff"), /* @__PURE__ */ new Set([offset])).tags;
  }

  // package/js/lite.js
  var ready = false;
  var loading;
  async function init(input) {
    if (ready) return;
    loading ??= __wbg_init(input === void 0 ? void 0 : { module_or_path: input }).then(
      () => {
        ready = true;
      },
      (error) => {
        loading = void 0;
        throw error;
      }
    );
    await loading;
  }
  function initSync2(module) {
    if (ready) return;
    initSync({ module });
    ready = true;
  }
  function isReady() {
    return ready;
  }
  function requireReady() {
    if (!ready) throw new TiffError("tiff-wasm is not loaded yet: call `await init()` (or `initSync`) first");
  }
  function call(action) {
    try {
      return action();
    } catch (error) {
      if (error instanceof TiffError) throw error;
      throw new TiffError((error == null ? void 0 : error.message) ?? String(error), { cause: error });
    }
  }
  function createCanvas(width, height) {
    if (typeof OffscreenCanvas !== "undefined" && typeof document === "undefined") return new OffscreenCanvas(width, height);
    if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    }
    throw new TiffError("no canvas here (neither document nor OffscreenCanvas)");
  }
  function imageDataOf(image) {
    if (typeof ImageData === "undefined") throw new TiffError("ImageData is not available here; use decode()");
    return new ImageData(image.data, image.width, image.height);
  }
  async function canvasToBlob(canvas, type, quality) {
    if (canvas.convertToBlob) return canvas.convertToBlob({ type, quality });
    return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new TiffError("canvas encoding failed")), type, quality));
  }
  var ORIENTATIONS = { apply: 0, libtiff: 1, none: 2 };
  function orientationCode(orientation = "apply") {
    const code = ORIENTATIONS[orientation];
    if (code === void 0) throw new TiffError(`unknown orientation '${orientation}' (use 'apply', 'libtiff' or 'none')`);
    return code;
  }
  function regionArgs(region) {
    if (region === void 0) return [0, 0, 0, 0];
    const { x = 0, y = 0, width, height } = region;
    for (const v of [x, y, width, height]) {
      if (!Number.isInteger(v) || v < 0) throw new TiffError("region: x, y, width and height must be non-negative integers");
    }
    if (width === 0 || height === 0) throw new TiffError("region: width and height must be at least 1");
    return [x, y, width, height];
  }
  var TiffPage = class _TiffPage {
    /**
     * @param {TiffReader} reader
     * @param {number} index 0 based page index, or -1 for a SubIFD image
     * @param {number} handle the decoder's handle for this image
     */
    constructor(reader, index, handle = index) {
      this.reader = reader;
      this.index = index;
      this._handle = handle;
      this._tags = void 0;
    }
    /** Displayed width: the stored width, or the height for Orientation 5-8 (rotated pages). */
    get width() {
      return call(() => this.reader._wasm().displaySize(this._handle, 0)[0]);
    }
    /** Displayed height (see width). */
    get height() {
      return call(() => this.reader._wasm().displaySize(this._handle, 0)[1]);
    }
    /** All tags of the page, with `exif` and `gps` when present. */
    get tags() {
      if (this._tags) return this._tags;
      if (this.index >= 0) return this._tags = this.reader._directories()[this.index] ?? new Tags("tiff");
      const offset = call(() => this.reader._wasm().directoryOffset(this._handle));
      return this._tags = readDirectoryAt(this.reader._bytes, offset);
    }
    /** What the page is: compression, photometric, bits, resolution, orientation, page number, texts... */
    get info() {
      return pageInfo(this.tags);
    }
    /** The page's SubIFD images (reduced resolutions, thumbnails...), in file order. */
    get subPages() {
      const handles = call(() => this.reader._wasm().subPages(this._handle));
      return Array.from(handles, (handle) => new _TiffPage(this.reader, -1, handle));
    }
    /**
     * Pixels as 8-bit RGBA, top row first, straight alpha: `{ width, height, data }` with a Uint8ClampedArray, ready
     * for `new ImageData(data, width, height)`. Fax, gray, palette, CMYK, YCbCr, CIELab, LogLuv, 16-bit and float
     * pages all become RGBA. Options:
     * - region: `{ x, y, width, height }` in displayed coordinates: only the strips/tiles it touches are decoded.
     * - orientation: 'apply' (default: the page as it should be shown), 'libtiff' (as LibTIFF's RGBA interface and
     *   tiff.js: Orientation 5-8 are flipped but not rotated) or 'none' (stored order).
     */
    decode({ region, orientation } = {}) {
      const wasm2 = this.reader._wasm();
      const code = orientationCode(orientation);
      const args = regionArgs(region);
      const rgba = call(() => wasm2.decodeRgba(this._handle, ...args, code));
      const [width, height] = region ? [region.width, region.height] : call(() => wasm2.displaySize(this._handle, code));
      return { width, height, data: new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength) };
    }
    /** The page as an ImageData (page or worker). Options as decode(). */
    toImageData(options) {
      return imageDataOf(this.decode(options));
    }
    /** The page as an ImageBitmap: cheap to draw, and transferable from a worker to the page. */
    toImageBitmap(options) {
      return createImageBitmap(this.toImageData(options));
    }
    /** The page on a new canvas: OffscreenCanvas in a worker, HTMLCanvasElement in a page. */
    toCanvas(options) {
      const image = this.decode(options);
      const canvas = createCanvas(image.width, image.height);
      canvas.getContext("2d").putImageData(imageDataOf(image), 0, 0);
      return canvas;
    }
    /** The page encoded by the browser (PNG by default) as a Blob. */
    toBlob(type = "image/png", quality, options) {
      return canvasToBlob(this.toCanvas(options), type, quality);
    }
    /** The page as a data URL (PNG by default). Needs a DOM canvas: in a worker, use toBlob(). */
    toDataURL(type = "image/png", quality, options) {
      const canvas = this.toCanvas(options);
      if (!canvas.toDataURL) throw new TiffError("toDataURL needs a DOM canvas; in a worker use toBlob()");
      return canvas.toDataURL(type, quality);
    }
    /**
     * The page's samples, for processing rather than display: chunky (interleaved), one array element per sample,
     * rows in stored order (Orientation is not applied). `data` is a Uint8Array for 1 to 8 bits (1, 2, 4 and other
     * sub-byte samples get a byte each), Uint16Array (9 to 16 bits), Uint32Array, BigUint64Array, the signed
     * counterparts, Float32Array (16, 24 and 32-bit floats) or Float64Array. Normalised so that 0 is black
     * (min-is-white pages are inverted), alpha is straight, and YCbCr is RGB. Palette pages give indices into
     * `palette` (8-bit RGB triplets). `region`: `{ x, y, width, height }` in stored coordinates.
     */
    readRaster({ region } = {}) {
      const wasm2 = this.reader._wasm();
      const args = regionArgs(region);
      const data = call(() => wasm2.decodeSamples(this._handle, ...args));
      const info = this.info;
      const width = region ? region.width : info.width;
      const height = region ? region.height : info.height;
      const palette = info.photometric === "palette" ? paletteOf(this.tags.get(320), info.bitsPerSample) : void 0;
      let photometric = info.photometric;
      if (photometric === "min-is-white" || photometric === void 0 && info.compression.startsWith("ccitt")) photometric = "min-is-black";
      if (photometric === "ycbcr") photometric = "rgb";
      return {
        width,
        height,
        samplesPerPixel: data.length / (width * height),
        bitsPerSample: info.bitsPerSample,
        sampleFormat: info.sampleFormat,
        photometric: photometric ?? "min-is-black",
        data,
        palette
      };
    }
  };
  function paletteOf(colorMap, bits) {
    if (!colorMap) return void 0;
    const n = 2 ** bits;
    const eightBit = Array.prototype.slice.call(colorMap, 0, 3 * n).every((v) => v < 256);
    const out = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) {
        const v = colorMap[c * n + i] ?? 0;
        out[i * 3 + c] = eightBit ? v : v >> 8;
      }
    }
    return out;
  }
  var TiffReader = class {
    constructor(data, { maxPixels = 0 } = {}) {
      requireReady();
      const bytes = toBytes(data);
      this._decoder = call(() => new TiffDecoder(bytes, maxPixels));
      this._bytes = bytes;
      this._tags = void 0;
    }
    /** Number of pages. */
    get pageCount() {
      return this._wasm().pageCount;
    }
    /** A page by 0 based index. */
    page(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.pageCount) {
        throw new TiffError(`page ${index} is out of range (the file has ${this.pageCount} pages)`);
      }
      return new TiffPage(this, index);
    }
    /** All pages, in order. */
    pages() {
      return Array.from({ length: this.pageCount }, (_, i) => new TiffPage(this, i));
    }
    *[Symbol.iterator]() {
      for (let i = 0; i < this.pageCount; i++) yield new TiffPage(this, i);
    }
    /** Frees the decoder and its copy of the file. Further calls throw. */
    close() {
      var _a;
      (_a = this._decoder) == null ? void 0 : _a.free();
      this._decoder = null;
      this._bytes = null;
      this._tags = void 0;
    }
    [Symbol.dispose]() {
      this.close();
    }
    _wasm() {
      if (!this._decoder) throw new TiffError("the TIFF reader is closed");
      return this._decoder;
    }
    _directories() {
      this._wasm();
      return this._tags ??= readDirectories(this._bytes);
    }
  };
  function openTiff(data, options) {
    return new TiffReader(data, options);
  }
  function decodeTiff(data, { pages, orientation, maxPixels } = {}) {
    const reader = new TiffReader(data, { maxPixels });
    try {
      const indices = pages ?? Array.from({ length: reader.pageCount }, (_, i) => i);
      return indices.map((i) => reader.page(i).decode({ orientation }));
    } finally {
      reader.close();
    }
  }
  function readTiffInfo(data) {
    return readDirectories(toBytes(data)).map((tags, index) => ({ index, ...pageInfo(tags), tags }));
  }
  function countPages(data) {
    return readDirectories(toBytes(data)).length;
  }
  var MODES = { auto: 0, bilevel: 1, gray: 2, rgb: 3, rgba: 4 };
  var COMPRESSIONS = { auto: 0, none: 1, "ccitt-g4": 4, lzw: 5, jpeg: 7, deflate: 8, packbits: 32773, zstd: 5e4 };
  var PHOTOMETRICS = { "min-is-white": 0, "min-is-black": 1, rgb: 2, palette: 3, separated: 5, cmyk: 5 };
  var TAG_TYPES = { byte: 1, ascii: 2, short: 3, long: 4, rational: 5, sbyte: 6, undefined: 7, sshort: 8, slong: 9, srational: 10, float: 11, double: 12, long8: 16, slong8: 17 };
  var TYPE_SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8, 17: 8 };
  function inferType(value) {
    if (typeof value === "string" || Array.isArray(value) && typeof value[0] === "string") return 2;
    if (value instanceof Uint8Array || value instanceof Uint8ClampedArray) return 7;
    if (value instanceof Int8Array) return 6;
    if (value instanceof Uint16Array) return 3;
    if (value instanceof Int16Array) return 8;
    if (value instanceof Uint32Array) return 4;
    if (value instanceof Int32Array) return 9;
    if (value instanceof Float32Array) return 11;
    if (value instanceof Float64Array) return 12;
    if (value instanceof BigUint64Array) return 16;
    if (value instanceof BigInt64Array) return 17;
    const values = typeof value === "number" ? [value] : Array.from(value);
    if (!values.every((v) => typeof v === "number" && Number.isFinite(v))) throw new TiffError("tag values must be finite numbers or strings");
    if (!values.every(Number.isInteger)) return values.some((v) => v < 0) ? 10 : 5;
    if (values.some((v) => v < 0)) return 9;
    return values.every((v) => v <= 65535) ? 3 : 4;
  }
  function rationalParts(value) {
    if (!Number.isFinite(value) || value === 0) return [0, 1];
    if (Number.isInteger(value) && Math.abs(value) <= 2147483647) return [value, 1];
    let den = 1e4;
    while (den > 1 && Math.abs(value * den) > 2147483647) den /= 10;
    return [Math.round(value * den), den];
  }
  function tagBytes(type, value) {
    if (type === 2) {
      const text = (Array.isArray(value) ? value : [value]).map(String).join("\0") + "\0";
      const bytes = new TextEncoder().encode(text);
      return [bytes.length, bytes];
    }
    if ((type === 1 || type === 7 || type === 6) && ArrayBuffer.isView(value)) {
      const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice();
      return [bytes.length, bytes];
    }
    const values = typeof value === "number" || typeof value === "bigint" ? [value] : Array.from(value);
    const size = TYPE_SIZES[type];
    const out = new DataView(new ArrayBuffer(values.length * size));
    values.forEach((v, i) => {
      const at = i * size;
      switch (type) {
        case 1:
        case 7:
          out.setUint8(at, Number(v));
          break;
        case 6:
          out.setInt8(at, Number(v));
          break;
        case 3:
          out.setUint16(at, Number(v), true);
          break;
        case 8:
          out.setInt16(at, Number(v), true);
          break;
        case 4:
          out.setUint32(at, Number(v), true);
          break;
        case 9:
          out.setInt32(at, Number(v), true);
          break;
        case 11:
          out.setFloat32(at, Number(v), true);
          break;
        case 12:
          out.setFloat64(at, Number(v), true);
          break;
        case 16:
          out.setBigUint64(at, BigInt(v), true);
          break;
        case 17:
          out.setBigInt64(at, BigInt(v), true);
          break;
        default: {
          const [num, den] = rationalParts(Number(v));
          if (type === 5) {
            if (num < 0) throw new TiffError("RATIONAL tags cannot hold negative values (use srational)");
            out.setUint32(at, num, true);
            out.setUint32(at + 4, den, true);
          } else {
            out.setInt32(at, num, true);
            out.setInt32(at + 4, den, true);
          }
        }
      }
    });
    return [values.length, new Uint8Array(out.buffer)];
  }
  function serializeTags(tags) {
    if (!tags) return new Uint8Array(0);
    const parts = [];
    for (const [key, raw] of Object.entries(tags)) {
      const tag = /^\d+$/.test(key) ? Number(key) : TAG_IDS.tiff[key];
      if (!Number.isInteger(tag) || tag < 1 || tag > 65535) throw new TiffError(`unknown tag '${key}'`);
      const explicit = raw !== null && typeof raw === "object" && !ArrayBuffer.isView(raw) && !Array.isArray(raw);
      const value = explicit ? raw.value : raw;
      let type = explicit && raw.type !== void 0 ? typeof raw.type === "number" ? raw.type : TAG_TYPES[raw.type] : inferType(value);
      if (!TYPE_SIZES[type]) throw new TiffError(`tag '${key}': unknown type '${raw.type}'`);
      const [count, bytes] = tagBytes(type, value);
      if (count === 0) continue;
      const head = new DataView(new ArrayBuffer(12));
      head.setUint16(0, tag, true);
      head.setUint16(2, type, true);
      head.setUint32(4, count, true);
      head.setUint32(8, bytes.length, true);
      parts.push(new Uint8Array(head.buffer), bytes);
    }
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }
  function compressionCode(compression) {
    const code = COMPRESSIONS[compression];
    if (code === void 0) throw new TiffError(`unknown compression '${compression}'`);
    return code;
  }
  function tileArgs(tileSize) {
    if (tileSize === void 0) return [0, 0];
    const [w, h] = typeof tileSize === "number" ? [tileSize, tileSize] : [tileSize.width, tileSize.height];
    if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0 || w % 16 || h % 16) throw new TiffError("tileSize: width and height must be positive multiples of 16");
    return [w, h];
  }
  function pixelsOf(image) {
    if (image && typeof image.width === "number" && image.data && image.data.length !== void 0) return image;
    if (image && typeof image.getContext === "function") {
      const context = image.getContext("2d");
      return context.getImageData(0, 0, image.width, image.height);
    }
    if (image && typeof image.width === "number") {
      const width = image.naturalWidth ?? image.width;
      const height = image.naturalHeight ?? image.height;
      const canvas = createCanvas(width, height);
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, width, height);
    }
    throw new TiffError("expected ImageData, { width, height, data }, a canvas, an ImageBitmap or an image");
  }
  function sampleTypeOf(data) {
    if (data instanceof Uint8Array || data instanceof Uint8ClampedArray) return [1, 8];
    if (data instanceof Uint16Array) return [1, 16];
    if (data instanceof Uint32Array) return [1, 32];
    if (data instanceof BigUint64Array) return [1, 64];
    if (data instanceof Int8Array) return [2, 8];
    if (data instanceof Int16Array) return [2, 16];
    if (data instanceof Int32Array) return [2, 32];
    if (data instanceof BigInt64Array) return [2, 64];
    if (data instanceof Float32Array) return [3, 32];
    if (data instanceof Float64Array) return [3, 64];
    throw new TiffError("raster data must be a typed array");
  }
  var littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
  function leBytes(data) {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    if (littleEndian || data.BYTES_PER_ELEMENT === 1) return bytes;
    const size = data.BYTES_PER_ELEMENT;
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i += size) for (let j = 0; j < size; j++) out[i + j] = bytes[i + size - 1 - j];
    return out;
  }
  function colorMapOf(palette, bits) {
    if (palette === void 0) return void 0;
    const n = 2 ** bits;
    if (palette instanceof Uint16Array) {
      if (palette.length !== 3 * n) throw new TiffError(`a ${bits}-bit ColorMap has ${3 * n} values`);
      return palette;
    }
    const out = new Uint16Array(3 * n);
    for (let i = 0; i < Math.min(n, palette.length / 3); i++) {
      for (let c = 0; c < 3; c++) out[c * n + i] = palette[i * 3 + c] * 257;
    }
    return out;
  }
  var TiffWriter = class {
    constructor({ bigtiff = false } = {}) {
      requireReady();
      this._encoder = new TiffEncoder(Boolean(bigtiff));
    }
    /** Pages added so far. */
    get pageCount() {
      return this._wasm().pageCount;
    }
    /**
     * Copies pages of a TIFF (bytes or an open TiffReader) without re-encoding: all of them, or the 0 based `pages`
     * in the given order (repeats allowed). Exif, GPS and SubIFD images are carried over.
     */
    addPages(source, pages) {
      const bytes = source instanceof TiffReader ? (source._wasm(), source._bytes) : toBytes(source);
      call(() => this._wasm().addTiff(bytes, pages ? Uint32Array.from(pages) : void 0));
      return this;
    }
    /**
     * Encodes an image as a page. `image`: ImageData, `{ width, height, data }` (RGBA), a canvas, an ImageBitmap or
     * an <img>. Options:
     * - mode: 'auto' (default: black-and-white, gray, RGB or RGBA, whichever holds the pixels), 'bilevel', 'gray',
     *   'rgb' or 'rgba'. Bilevel and gray flatten alpha onto white; bilevel cuts at `threshold` (default 128).
     * - compression: 'auto' (default: 'ccitt-g4' for bilevel, else 'lzw'), 'none', 'ccitt-g4', 'lzw', 'deflate',
     *   'zstd', 'packbits' or 'jpeg' (lossy, `quality` 1-100, default 90; gray or RGB).
     * - predictor: horizontal predictor for LZW, Deflate and ZSTD (default true).
     * - tileSize: write tiles of this size (a multiple of 16, or `{ width, height }`) instead of strips.
     * - dpi: resolution to record (e.g. 200 or 300 for scans); left out by default.
     * - tags: extra tags, `{ ImageDescription: 'scan', Software: 'app', 33432: '(c) me', Make: { type: 'ascii',
     *   value: 'X' } }`. Tags that describe the pixel layout are written by the encoder and refused here.
     */
    addImage(image, { mode = "auto", compression = "auto", threshold = 128, dpi = 0, quality = 90, predictor = true, tileSize, tags } = {}) {
      if (!(mode in MODES)) throw new TiffError(`unknown mode '${mode}'`);
      const code = compressionCode(compression);
      const { width, height, data } = pixelsOf(image);
      const rgba = data instanceof Uint8Array ? data : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const blob = serializeTags(tags);
      call(() => this._wasm().addRgba(rgba, width, height, MODES[mode], code, threshold, dpi, quality, ...tileArgs(tileSize), predictor, blob));
      return this;
    }
    /**
     * Encodes samples as they are (no conversion to 8-bit): 16-bit, 32-bit, float, signed, palette, CMYK... `raster`:
     * `{ width, height, data, samplesPerPixel?, photometric?, bitsPerSample?, palette?, alpha? }` with chunky data in a
     * typed array (one element per sample; its type gives the sample format). Options as addImage (mode and
     * threshold do not apply).
     * - photometric: 'min-is-black' (default for 1-2 samples), 'rgb' (default for 3-4), 'min-is-white', 'palette'
     *   (`palette`: 8-bit RGB triplets or the 16-bit ColorMap) or 'separated' (CMYK).
     * - bitsPerSample: for Uint8Array data, 1, 2, 4 or 8 (default 8), each sample in its own byte.
     * - alpha: what the samples after the colour channels are: 'straight' (default), 'premultiplied' or 'none'.
     */
    addRaster(raster, { compression = "auto", dpi = 0, quality = 90, predictor = true, tileSize, tags } = {}) {
      const { width, height, data } = raster;
      const [format, elementBits] = sampleTypeOf(data);
      const bits = raster.bitsPerSample ?? elementBits;
      if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) throw new TiffError("raster: width and height must be positive integers");
      const spp = raster.samplesPerPixel ?? data.length / (width * height);
      if (!Number.isInteger(spp) || spp < 1 || spp * width * height !== data.length) throw new TiffError("raster: data length must be width * height * samplesPerPixel");
      const photometricName = raster.photometric ?? (raster.palette ? "palette" : spp >= 3 ? "rgb" : "min-is-black");
      const photometric = PHOTOMETRICS[photometricName];
      if (photometric === void 0) throw new TiffError(`unknown photometric '${photometricName}'`);
      const colors = photometric === 2 ? 3 : photometric === 5 ? 4 : 1;
      const extraCode = { straight: 2, premultiplied: 1, none: 0 }[raster.alpha ?? "straight"];
      if (extraCode === void 0) throw new TiffError(`unknown alpha '${raster.alpha}'`);
      const extra = Uint16Array.from({ length: Math.max(0, spp - colors) }, (_, i) => i === 0 ? extraCode : 0);
      const colormap = photometric === 3 ? colorMapOf(raster.palette, bits) : void 0;
      if (photometric === 3 && !colormap) throw new TiffError("palette rasters need a palette");
      const blob = serializeTags(tags);
      const code = compressionCode(compression);
      call(() => this._wasm().addRaster(leBytes(data), width, height, spp, bits, format, photometric, colormap, extra, code, dpi, quality, ...tileArgs(tileSize), predictor, blob));
      return this;
    }
    /** The TIFF file. The writer is empty afterwards and can build another file. */
    finish() {
      return call(() => this._wasm().finish());
    }
    /** The TIFF file as a Blob (image/tiff). */
    toBlob() {
      return new Blob([this.finish()], { type: "image/tiff" });
    }
    /** Frees the writer. */
    close() {
      var _a;
      (_a = this._encoder) == null ? void 0 : _a.free();
      this._encoder = null;
    }
    [Symbol.dispose]() {
      this.close();
    }
    _wasm() {
      if (!this._encoder) throw new TiffError("the TIFF writer is closed");
      return this._encoder;
    }
  };
  function withWriter(build, options) {
    const writer = new TiffWriter(options);
    try {
      build(writer);
      return writer.finish();
    } finally {
      writer.close();
    }
  }
  function mergeTiffs(sources) {
    return withWriter((writer) => {
      for (const source of sources) {
        if (source && !ArrayBuffer.isView(source) && !(source instanceof ArrayBuffer) && "data" in source) writer.addPages(source.data, source.pages);
        else writer.addPages(source);
      }
    });
  }
  function extractPages(data, pages) {
    return withWriter((writer) => writer.addPages(data, pages));
  }
  function splitTiff(data) {
    const count = countPages(data);
    return Array.from({ length: count }, (_, i) => extractPages(data, [i]));
  }
  function encodeTiff(images, options = {}) {
    const list2 = Array.isArray(images) ? images : [images];
    return withWriter((writer) => list2.forEach((image) => writer.addImage(image, options)), { bigtiff: options.bigtiff });
  }
  return __toCommonJS(lite_exports);
})();
