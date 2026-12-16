# Third-Party Vendored Components

## tiff-wasm 0.2.1 (lite)

- Package: `tiff-wasm@0.2.1` (MIT License, see `tiff-wasm/LICENSE`)
- Bundle tool: `esbuild 0.28.2` (`--bundle --format=iife --global-name=PaperFigTiffWasm --target=chrome88`)

| File | SHA-256 |
|---|---|
| `tiff-wasm-0.2.1.tgz` (upstream npm tarball) | `5cc8c8f2cd52c87f532f5f6e7dfdfb3adfbd60567fdf8a658683294d363961ea` |
| `pkg-lite/tiff_wasm_bg.wasm` (`tiff-wasm/tiff_wasm_bg.wasm`) | `56c391f7821eabc403f0c12643219be259ae0564301b92370923db32dda0eb25` |
| `pkg-lite/tiff_wasm.js` (upstream input) | `69fd5286a6e99729b0f2ff54addf49c96ceb977e036936fe9835852e3ea4fcf8` |
| `js/lite.js` (upstream input) | `01889aec87fa40565f075af03708b235f0f7c8520458f0ab172d3be800fffd70` |
| `tiff-wasm/tiff-wasm.iife.js` (bundled output) | `ecdf0d69a1cc9e155926b51edfa88b60dcc42d3f12b5024e93e123b2a1507624` |

## Lookup Tables (`client/luts.js`)

- `Grays`, `Fire`, `Ice`, `Spectrum`: derived from ImageJ `ij.plugin.LutLoader` (Public Domain).
- `Glasbey`: derived from Fiji `luts/glasbey.lut` (GPL-3.0).
