'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const clientDir = path.join(root, 'client');

globalThis.require = require;
vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'vendor', 'tiff-wasm', 'tiff-wasm.iife.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'tiff-metadata.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'tiff-worker.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(clientDir, 'tiff-decoder.js'), 'utf8'));
const TiffWasm = globalThis.PaperFigTiffWasm;
const TiffCore = globalThis.PaperFigTiffCore;
const TiffDec = globalThis.PaperFigTiff;
const S = require(path.join(clientDir, 'scientific-core.js'));
const Core = require(path.join(clientDir, 'bitmap-core.js'));
const Workflow = require(path.join(clientDir, 'bitmap-workflow.js'));
const Output = require(path.join(clientDir, 'bitmap-output.js'));
const FileStamp = require(path.join(clientDir, 'file-stamp.js'));
const rawFixture = require(path.join(__dirname, 'raw-fixture.js'));

const wasmBytes = fs.readFileSync(path.join(clientDir, 'vendor', 'tiff-wasm', 'tiff_wasm_bg.wasm'));
TiffWasm.initSync(new Uint8Array(wasmBytes));
TiffDec.configure({ clientDir, forceMainThread: true });

/* Helper: build a minimal little-endian uncompressed classic TIFF with arbitrary pages. */
function makeClassicTiff(pages) {
  const ifdOffsets = [];
  const chunks = [];
  let cursor = 8;
  const header = Buffer.alloc(8);
  header.write('II', 0);
  header.writeUInt16LE(42, 2);

  /* Build each page: pixel data, extra tag data, then IFD. */
  const pageBlocks = pages.map((pg) => {
    const w = pg.width;
    const h = pg.height;
    const bits = pg.bits || 8;
    const spp = pg.spp || 1;
    const photo = pg.photometric != null ? pg.photometric : (spp >= 3 ? 2 : 1);
    const pixBuf = Buffer.from(pg.data.buffer, pg.data.byteOffset, pg.data.byteLength);
    const entries = [];
    const extras = [];

    function addExtra(buf) {
      const idx = extras.length;
      extras.push(buf);
      return idx;
    }

    entries.push({ tag: 256, type: 4, count: 1, val: w });
    entries.push({ tag: 257, type: 4, count: 1, val: h });
    if (spp === 1) {
      entries.push({ tag: 258, type: 3, count: 1, val: bits });
    } else {
      const bBuf = Buffer.alloc(spp * 2);
      for (let i = 0; i < spp; i += 1) { bBuf.writeUInt16LE(bits, i * 2); }
      entries.push({ tag: 258, type: 3, count: spp, extra: addExtra(bBuf) });
    }
    entries.push({ tag: 259, type: 3, count: 1, val: 1 });
    entries.push({ tag: 262, type: 3, count: 1, val: photo });
    if (pg.description) {
      const dBuf = Buffer.from(pg.description + '\0', 'utf8');
      if (dBuf.length <= 4) {
        const pad = Buffer.alloc(4);
        dBuf.copy(pad);
        entries.push({ tag: 270, type: 2, count: dBuf.length, val: pad.readUInt32LE(0) });
      } else {
        entries.push({ tag: 270, type: 2, count: dBuf.length, extra: addExtra(dBuf) });
      }
    }
    entries.push({ tag: 273, type: 4, count: 1, isPixelOffset: true });
    entries.push({ tag: 274, type: 3, count: 1, val: 1 });
    entries.push({ tag: 277, type: 3, count: 1, val: spp });
    entries.push({ tag: 278, type: 4, count: 1, val: h });
    entries.push({ tag: 279, type: 4, count: 1, val: pixBuf.length });
    if (pg.xRes) {
      const rBuf = Buffer.alloc(8);
      rBuf.writeUInt32LE(pg.xRes[0], 0);
      rBuf.writeUInt32LE(pg.xRes[1], 4);
      entries.push({ tag: 282, type: 5, count: 1, extra: addExtra(rBuf) });
    }
    if (pg.yRes) {
      const rBuf = Buffer.alloc(8);
      rBuf.writeUInt32LE(pg.yRes[0], 0);
      rBuf.writeUInt32LE(pg.yRes[1], 4);
      entries.push({ tag: 283, type: 5, count: 1, extra: addExtra(rBuf) });
    }
    entries.push({ tag: 284, type: 3, count: 1, val: 1 });
    entries.push({ tag: 296, type: 3, count: 1, val: 1 });
    entries.sort((a, b) => a.tag - b.tag);
    return { pixBuf, entries, extras };
  });

  const extraOffsets = [];
  const pixOffsets = [];
  for (let p = 0; p < pageBlocks.length; p += 1) {
    const pb = pageBlocks[p];
    pixOffsets[p] = cursor;
    chunks.push(pb.pixBuf);
    cursor += pb.pixBuf.length;
    extraOffsets[p] = [];
    for (let e = 0; e < pb.extras.length; e += 1) {
      extraOffsets[p][e] = cursor;
      chunks.push(pb.extras[e]);
      cursor += pb.extras[e].length;
    }
  }
  for (let p = 0; p < pageBlocks.length; p += 1) {
    ifdOffsets[p] = cursor;
    cursor += 2 + pageBlocks[p].entries.length * 12 + 4;
  }
  header.writeUInt32LE(ifdOffsets[0], 4);
  const ifdBufs = pageBlocks.map((pb, p) => {
    const buf = Buffer.alloc(2 + pb.entries.length * 12 + 4);
    buf.writeUInt16LE(pb.entries.length, 0);
    pb.entries.forEach((en, idx) => {
      const off = 2 + idx * 12;
      buf.writeUInt16LE(en.tag, off);
      buf.writeUInt16LE(en.type, off + 2);
      buf.writeUInt32LE(en.count, off + 4);
      if (en.isPixelOffset) {
        buf.writeUInt32LE(pixOffsets[p], off + 8);
      } else if (en.extra != null) {
        buf.writeUInt32LE(extraOffsets[p][en.extra], off + 8);
      } else if (en.type === 3 && en.count === 1) {
        buf.writeUInt16LE(en.val, off + 8);
      } else {
        buf.writeUInt32LE(en.val, off + 8);
      }
    });
    const nextOff = p + 1 < pageBlocks.length ? ifdOffsets[p + 1] : 0;
    buf.writeUInt32LE(nextOff, 2 + pb.entries.length * 12);
    return buf;
  });
  return Buffer.concat([header, ...chunks, ...ifdBufs]);
}

function test(name, fn) {
  fn();
  console.log('PASS ' + name);
}

/* 1. CSP allows blob: workers */
test('CSP in client/index.html allows blob: workers', () => {
  const html = fs.readFileSync(path.join(clientDir, 'index.html'), 'utf8');
  assert(/worker-src[^"]*blob:/i.test(html), 'CSP must include worker-src with blob:');
});

/* 2. 16-bit TIFF display range: reports auto-stretch range and honors uniform fixed range */
test('16-bit TIFF decode reports displayRange and supports uniform fixed range', () => {
  const lowArr = new Uint16Array([0, 2000, 0, 2000]);
  const highArr = new Uint16Array([0, 20000, 0, 20000]);
  const tifLow = makeClassicTiff([{ width: 2, height: 2, bits: 16, spp: 1, data: lowArr }]);
  const tifHigh = makeClassicTiff([{ width: 2, height: 2, bits: 16, spp: 1, data: highArr }]);

  const autoLow = TiffCore.decodeDisplayBytes(tifLow);
  const autoHigh = TiffCore.decodeDisplayBytes(tifHigh);
  assert.strictEqual(autoLow.displayRange.mode, 'auto');
  assert.strictEqual(autoLow.displayRange.min, 0);
  assert.strictEqual(autoLow.displayRange.max, 2000);
  assert.strictEqual(autoHigh.displayRange.max, 20000);
  assert.strictEqual(autoLow.data[4], 255);
  assert.strictEqual(autoHigh.data[4], 255);

  /* Uniform fixed range [0, 20000] preserves the 10x intensity difference */
  const fixedRange = { displayRange: { min: 0, max: 20000 } };
  const uniLow = TiffCore.decodeDisplayBytes(tifLow, fixedRange);
  const uniHigh = TiffCore.decodeDisplayBytes(tifHigh, fixedRange);
  assert.strictEqual(uniLow.displayRange.mode, 'fixed');
  assert.strictEqual(uniLow.displayRange.max, 20000);
  assert.strictEqual(uniHigh.data[4], 255);
  assert(uniLow.data[4] >= 24 && uniLow.data[4] <= 27, 'expected ~26, got ' + uniLow.data[4]);
});

/* 3. ImageJ RGB stack reads all 3 channels (R, G, B) instead of dropping G & B */
test('ImageJ RGB stack decodes R, G, and B channels in Raw mode', () => {
  const slice0 = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]);
  const slice1 = new Uint8Array([11, 22, 33, 44, 55, 66, 77, 88, 99, 111, 122, 133]);
  const desc = 'ImageJ=1.54f\nimages=2\nslices=2\nunit=\\u00B5m\n';
  const tif = makeClassicTiff([
    { width: 2, height: 2, bits: 8, spp: 3, data: slice0, description: desc, xRes: [4, 1], yRes: [4, 1] },
    { width: 2, height: 2, bits: 8, spp: 3, data: slice1 }
  ]);
  const raw = TiffCore.decodeRawBytes(tif, { z: 1 });
  assert.deepStrictEqual(raw.names, ['R', 'G', 'B']);
  assert.strictEqual(raw.planes.length, 3);
  assert.strictEqual(raw.planes[0][0], 11);
  assert.strictEqual(raw.planes[1][0], 22);
  assert.strictEqual(raw.planes[2][0], 33);
  assert.strictEqual(raw.physical.x, 0.25);
});

/* 4. Uncompressed single-frame ImageJ TIFF with \u00B5m reads calibration */
test('Uncompressed single-frame ImageJ TIFF with \\u00B5m delegates and reads calibration', () => {
  const px = new Uint16Array([0, 100, 200, 300]);
  const desc = 'ImageJ=1.54f\nunit=\\u00B5m\nmin=0.0\nmax=1000.0\n';
  const tif = makeClassicTiff([
    { width: 2, height: 2, bits: 16, spp: 1, data: px, description: desc, xRes: [2, 1], yRes: [2, 1] }
  ]);
  /* nativeTiff must delegate ImageJ TIFFs to built-in decoder so calibration is not lost */
  assert.throws(() => S.nativeTiff(tif), /built-in decoder/);
  const raw = TiffCore.decodeRawBytes(tif, {});
  assert.strictEqual(raw.physical.x, 0.5);
  assert.strictEqual(raw.physical.y, 0.5);
  const meta = TiffCore.readMetadataBytes(tif);
  assert.strictEqual(meta.physical.x, 0.5);
});

/* 5. OME-TIFF without Channel Name uses C1 consistently in both native and WASM decoders */
test('OME-TIFF without Channel Name yields C1 in both native and WASM paths', () => {
  const xml = '<OME><Image ID="Image:0"><Pixels ID="Pixels:0" DimensionOrder="XYCZT" Type="uint16" SizeX="4" SizeY="2" SizeC="1" SizeZ="1" SizeT="1"><Channel ID="Channel:0:0" SamplesPerPixel="1"/><TiffData/></Pixels></Image></OME>';
  const buf = rawFixture({ planes: [[0, 10, 20, 30, 40, 50, 60, 70]], xml });
  const nat = S.nativeTiff(buf);
  const wasm = TiffCore.decodeRawBytes(buf, {});
  assert.deepStrictEqual(nat.names, ['C1']);
  assert.deepStrictEqual(wasm.names, ['C1']);
});

/* 6. GIF, BMP, and indexed/4-bit PNG open cleanly without TIFF error */
test('GIF, BMP, and indexed PNG pass readMetadata + Workflow.profile', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperfig-fmt-'));
  try {
    /* Minimal GIF89a header */
    const gifPath = path.join(tmpDir, 'a.gif');
    const gif = Buffer.alloc(16);
    gif.write('GIF89a', 0, 'ascii');
    gif.writeUInt16LE(16, 6);
    gif.writeUInt16LE(12, 8);
    fs.writeFileSync(gifPath, gif);
    const gifProf = Workflow.profile(Core.readMetadata(fs, gifPath, Buffer));
    assert.strictEqual(gifProf.kind, 'RGB8');
    assert.strictEqual(gifProf.width, 16);

    /* Minimal BMP header */
    const bmpPath = path.join(tmpDir, 'b.bmp');
    const bmp = Buffer.alloc(32);
    bmp.write('BM', 0, 'ascii');
    bmp.writeUInt32LE(40, 14);
    bmp.writeInt32LE(20, 18);
    bmp.writeInt32LE(10, 22);
    fs.writeFileSync(bmpPath, bmp);
    const bmpProf = Workflow.profile(Core.readMetadata(fs, bmpPath, Buffer));
    assert.strictEqual(bmpProf.kind, 'RGB8');
    assert.strictEqual(bmpProf.width, 20);

    /* Minimal 4-bit indexed PNG header */
    const pngPath = path.join(tmpDir, 'c.png');
    const png = Buffer.alloc(32);
    Buffer.from('89504e470d0a1a0a', 'hex').copy(png, 0);
    png.writeUInt32BE(24, 16);
    png.writeUInt32BE(18, 20);
    png[24] = 4; /* 4-bit indexed */
    png[25] = 3; /* colorType = 3 (indexed palette) */
    fs.writeFileSync(pngPath, png);
    const pngProf = Workflow.profile(Core.readMetadata(fs, pngPath, Buffer));
    assert.strictEqual(pngProf.kind, 'RGB8');
    assert.strictEqual(pngProf.width, 24);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

/* 7. Scale bar / Label / Inset identity across Apply, Save As, and Duplicate */
test('Scale bar survives Apply & Save As without duplicating, and Duplicate does not delete sibling bar', () => {
  const scienceSrc = fs.readFileSync(path.join(root, 'jsx', 'science.jsx'), 'utf8');
  const groups = [];
  const layer = { typename: 'Layer', pageItems: [] };

  function makeGroup(parent) {
    const g = {
      typename: 'GroupItem',
      name: '',
      note: '',
      parent: parent || layer,
      pageItems: [],
      groupItems: [],
      pathItems: {
        add() {
          const p = { setEntirePath() {}, filled: false, stroked: false, strokeWidth: 1, strokeColor: null };
          g.pageItems.push(p);
          return p;
        }
      },
      textFrames: {
        add() {
          const tf = { contents: '', width: 20, height: 10, position: [0, 0], textRange: { characterAttributes: {} } };
          g.pageItems.push(tf);
          return tf;
        }
      },
      move(target) {
        if (target && target.parent && target.parent.typename === 'GroupItem') {
          g.parent = target.parent;
          if (target.parent.groupItems.indexOf(g) < 0) target.parent.groupItems.push(g);
        }
      },
      zOrder() {},
      remove() {
        const idx = groups.indexOf(g);
        if (idx >= 0) groups.splice(idx, 1);
      }
    };
    groups.push(g);
    return g;
  }

  function makeItem(uuid, note) {
    return {
      typename: 'PlacedItem',
      uuid,
      note: note || '',
      parent: layer,
      boundingBox: [0, 0, 100, -100],
      geometricBounds: [0, 100, 100, 0],
      matrix: { mValueA: 1, mValueB: 0, mValueC: 0, mValueD: 1, mValueTX: 0, mValueTY: 100 },
      move(target) {
        if (target && target.typename === 'GroupItem') {
          this.parent = target;
          if (target.pageItems.indexOf(this) < 0) target.pageItems.push(this);
        }
      }
    };
  }

  let currentItem = makeItem('uuid-1', '');
  let currentKey = 'docA.ai|uuid:uuid-1';
  const sandbox = {
    RGBColor: function () {},
    ElementPlacement: { PLACEBEFORE: 1, PLACEAFTER: 2, PLACEATEND: 3, PLACEATBEGINNING: 4 },
    ZOrderMethod: { BRINGTOFRONT: 1 },
    app: {
      activeDocument: {
        get selection() { return [currentItem]; },
        groupItems: Object.assign(groups, { add() { return makeGroup(layer); } })
      },
      textFonts: [{ name: 'Helvetica', family: 'Helvetica', style: 'Regular' }],
      redraw() {}
    },
    sciBitmapJSON: (v) => JSON.stringify(v),
    sciBitmapResult: (v) => JSON.stringify(v),
    sciBitmapFailure: (e) => JSON.stringify({ ok: false, error: e.message }),
    sciBitmapMatrixValues: (it) => [it.matrix.mValueA, it.matrix.mValueB, it.matrix.mValueC, it.matrix.mValueD, it.matrix.mValueTX, it.matrix.mValueTY],
    sciBitmapAssertLock: () => ({ objectKey: currentKey, sourcePath: '/a.tif' }),
    sciBitmapCollectBitmaps: () => [{ item: currentItem, inGroup: false }],
    sciBitmapFirstBitmapEntry: () => ({ item: currentItem, inGroup: false })
  };
  vm.runInNewContext(scienceSrc, sandbox);

  const spec = JSON.stringify({
    fraction: 0.2, lineWidth: 1.5, fontSize: 9, margin: 8,
    position: 'bottom-right', color: '#ffffff', label: '20 µm',
    length: 20, unit: 'um', displayPixelsX: 100, calibration: { umPerPixelX: 1 }, includeText: true
  });
  const lock = JSON.stringify({ objectKey: currentKey });

  /* Create initial scale bar */
  let res = JSON.parse(sandbox.sciBitmapScaleBar(lock, spec));
  assert.strictEqual(res.ok, true);
  const scaleBars = () => groups.filter((g) => g.note && g.note.indexOf('SCI_SCALE_V1:') === 0);
  assert.strictEqual(scaleBars().length, 1);

  /* Simulate Apply (place-replace): new PlacedItem with new uuid, transfer imageId */
  const replacedItem = makeItem('uuid-2', '');
  replacedItem.parent = currentItem.parent;
  currentItem.parent.pageItems = [replacedItem];
  sandbox.sciBitmapTransferImageId(currentItem, replacedItem);
  currentItem = replacedItem;
  currentKey = 'docA.ai|uuid:uuid-2';
  res = JSON.parse(sandbox.sciBitmapScaleBar(JSON.stringify({ objectKey: currentKey }), spec));
  assert.strictEqual(res.ok, true);
  assert.strictEqual(scaleBars().length, 1, 'Scale bar should be replaced after Apply, not duplicated');

  /* Simulate Save As: docId changes -> objectKey changes, uuid stays same */
  currentKey = 'docB_saved_as.ai|uuid:uuid-2';
  res = JSON.parse(sandbox.sciBitmapScaleBar(JSON.stringify({ objectKey: currentKey }), spec));
  assert.strictEqual(res.ok, true);
  assert.strictEqual(scaleBars().length, 1, 'Scale bar should be replaced after Save As, not duplicated');

  /* Simulate duplicating the wrapper group containing [item, scaleBar] */
  const dupWrapper = makeGroup(layer);
  const dupItem = makeItem('uuid-3', currentItem.note); /* copied note, new uuid */
  dupItem.parent = dupWrapper;
  dupWrapper.pageItems.push(dupItem);
  const origBar = scaleBars()[0];
  const dupBar = makeGroup(dupWrapper);
  dupBar.note = origBar.note; /* copied note */
  dupWrapper.groupItems.push(dupBar);
  assert.strictEqual(scaleBars().length, 2);

  /* Updating original item's scale bar must NOT delete the duplicate's scale bar! */
  res = JSON.parse(sandbox.sciBitmapScaleBar(JSON.stringify({ objectKey: currentKey }), spec));
  assert.strictEqual(res.ok, true);
  assert.strictEqual(scaleBars().length, 2, 'Updating original scale bar must not delete duplicate scale bar');
});

/* 8. Output location 'document' saves in <docDir>/paperfig-out */
test('durableOutputPath supports next-to-document output mode', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperfig-docout-'));
  try {
    const docPath = path.join(tmpDir, 'figure1.ai');
    const desktopSrc = path.join(os.homedir(), 'Desktop', 'sample.tif');
    const out = Output.durableOutputPath(desktopSrc, '.png', { mode: 'document', docPath });
    assert.strictEqual(path.dirname(out), path.join(tmpDir, 'paperfig-out'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

/* 9. quickMetaStamp is O(1) stat-based and previewSourceIdentity uses it */
test('FileStamp.quickMetaStamp avoids full-file hashing and bitmap-panel uses it on select', () => {
  const stamp = FileStamp.quickMetaStamp(path.join(clientDir, 'index.html'));
  assert(/^meta:\d+:/.test(stamp));
  const panelSrc = fs.readFileSync(path.join(clientDir, 'bitmap-panel.js'), 'utf8');
  assert(/function previewSourceIdentity[\s\S]*?quickMetaStamp/.test(panelSrc));
  assert(/rerootAppliedBaseline\(result\.info\.objectKey,output\)/.test(panelSrc));
});

/* 10. macOS install.sh excludes tests and scripts */
test('install.sh excludes tests and scripts when installing from source', () => {
  const sh = fs.readFileSync(path.join(root, 'install.sh'), 'utf8');
  assert(/--exclude 'tests'/.test(sh) && /--exclude='tests'/.test(sh));
  assert(/--exclude 'scripts'/.test(sh) && /--exclude='scripts'/.test(sh));
});

/* 11. Calibration save failure throws instead of silently claiming saved */
test('scientific-panel storeStrict surfaces localStorage quota errors and supports imageId lookup', () => {
  const sciSrc = fs.readFileSync(path.join(clientDir, 'scientific-panel.js'), 'utf8');
  assert(/function storeStrict/.test(sciSrc));
  assert(/storeStrict\(CAL,m\)/.test(sciSrc));
  assert(/m\['id:'\+imgId\]/.test(sciSrc));
  assert(/probeTiffPhysical/.test(sciSrc));
});

console.log('\n11 audit-2.0.1 checks passed.');
