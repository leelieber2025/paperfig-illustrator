#!/usr/bin/env python3
"""Generate compact TIFF/OME-TIFF/ImageJ test fixtures and raw pixel references."""
import hashlib
import json
import os
import numpy as np
import tifffile
from PIL import Image

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tiff")
os.makedirs(OUT_DIR, exist_ok=True)

W, H = 32, 24


def make_gray8():
    yy, xx = np.mgrid[0:H, 0:W]
    return ((xx * 7 + yy * 9) % 256).astype(np.uint8)


def make_gray16():
    yy, xx = np.mgrid[0:H, 0:W]
    return (1000 + xx * 900 + yy * 600).astype(np.uint16)


def make_rgb8():
    yy, xx = np.mgrid[0:H, 0:W]
    r = ((xx * 8) % 256).astype(np.uint8)
    g = ((yy * 10) % 256).astype(np.uint8)
    b = (((xx + yy) * 5) % 256).astype(np.uint8)
    return np.stack([r, g, b], axis=-1)


def make_rgba8():
    rgb = make_rgb8()
    yy, xx = np.mgrid[0:H, 0:W]
    a = np.where((xx + yy) % 2 == 0, 255, 180).astype(np.uint8)
    return np.concatenate([rgb, a[..., None]], axis=-1)


def make_rgb16():
    yy, xx = np.mgrid[0:H, 0:W]
    r = (500 + xx * 1000).astype(np.uint16)
    g = (2000 + yy * 1500).astype(np.uint16)
    b = (100 + (xx + yy) * 700).astype(np.uint16)
    return np.stack([r, g, b], axis=-1)


manifest = {}


def record_file(name, meta):
    full = os.path.join(OUT_DIR, name)
    h = hashlib.sha256(open(full, "rb").read()).hexdigest()
    manifest[name] = {"sha256": h, **meta}


def write_ref(name, arr):
    raw_name = name + ".raw"
    arr_le = np.ascontiguousarray(arr)
    if arr_le.dtype.byteorder == ">":
        arr_le = arr_le.astype(arr_le.dtype.newbyteorder("<"))
    with open(os.path.join(OUT_DIR, raw_name), "wb") as f:
        f.write(arr_le.tobytes())
    return raw_name


def main():
    g8 = make_gray8()
    g16 = make_gray16()
    rgb8 = make_rgb8()
    rgba8 = make_rgba8()
    rgb16 = make_rgb16()

    # 1. Little-endian & Big-endian uncompressed RGB8
    tifffile.imwrite(os.path.join(OUT_DIR, "rgb8_le.tif"), rgb8, byteorder="<")
    record_file("rgb8_le.tif", {"ref": write_ref("rgb8_le", rgb8), "width": W, "height": H, "bits": 8, "spp": 3})

    tifffile.imwrite(os.path.join(OUT_DIR, "rgb8_be.tif"), rgb8, byteorder=">")
    record_file("rgb8_be.tif", {"ref": write_ref("rgb8_be", rgb8), "width": W, "height": H, "bits": 8, "spp": 3})

    # 2. LZW (via Pillow/libtiff), Deflate (+ predictor=2 via tifffile), PackBits (via Pillow/libtiff)
    Image.fromarray(rgb8, mode="RGB").save(os.path.join(OUT_DIR, "rgb8_lzw.tif"), compression="tiff_lzw")
    record_file("rgb8_lzw.tif", {"ref": write_ref("rgb8_lzw", rgb8), "width": W, "height": H, "bits": 8, "spp": 3})

    tifffile.imwrite(os.path.join(OUT_DIR, "rgb8_deflate.tif"), rgb8, compression="zlib", predictor=True)
    record_file("rgb8_deflate.tif", {"ref": write_ref("rgb8_deflate", rgb8), "width": W, "height": H, "bits": 8, "spp": 3})

    Image.fromarray(g8, mode="L").save(os.path.join(OUT_DIR, "gray8_packbits.tif"), compression="packbits")
    record_file("gray8_packbits.tif", {"ref": write_ref("gray8_packbits", g8), "width": W, "height": H, "bits": 8, "spp": 1})

    # 3. Min-is-white gray8
    tifffile.imwrite(os.path.join(OUT_DIR, "gray8_miniswhite.tif"), g8, photometric="miniswhite")
    record_file("gray8_miniswhite.tif", {"ref": write_ref("gray8_miniswhite", (255 - g8).astype(np.uint8)), "width": W, "height": H, "bits": 8, "spp": 1})

    # 4. RGBA8 LZW
    Image.fromarray(rgba8, mode="RGBA").save(os.path.join(OUT_DIR, "rgba8_lzw.tif"), compression="tiff_lzw")
    record_file("rgba8_lzw.tif", {"ref": write_ref("rgba8_lzw", rgba8), "width": W, "height": H, "bits": 8, "spp": 4})

    # 5. Tiled RGB8 Deflate
    tifffile.imwrite(os.path.join(OUT_DIR, "rgb8_tiled.tif"), rgb8, tile=(16, 16), compression="zlib")
    record_file("rgb8_tiled.tif", {"ref": write_ref("rgb8_tiled", rgb8), "width": W, "height": H, "bits": 8, "spp": 3})

    # 6. Planar RGB8 & RGB16
    tifffile.imwrite(os.path.join(OUT_DIR, "rgb8_planar.tif"), np.transpose(rgb8, (2, 0, 1)), planarconfig="separate", photometric="rgb", compression="zlib")
    record_file("rgb8_planar.tif", {"ref": write_ref("rgb8_planar", rgb8), "width": W, "height": H, "bits": 8, "spp": 3})

    tifffile.imwrite(os.path.join(OUT_DIR, "rgb16_planar.tif"), np.transpose(rgb16, (2, 0, 1)), planarconfig="separate", photometric="rgb", compression="zlib", predictor=True)
    record_file("rgb16_planar.tif", {"ref": write_ref("rgb16_planar", rgb16), "width": W, "height": H, "bits": 16, "spp": 3})

    # 7. Gray16 LZW (Pillow) & Gray16 Deflate+predictor & Gray16 with ImageJ min/max
    Image.fromarray(g16).save(os.path.join(OUT_DIR, "gray16_lzw.tif"), compression="tiff_lzw")
    record_file("gray16_lzw.tif", {"ref": write_ref("gray16_lzw", g16), "width": W, "height": H, "bits": 16, "spp": 1})

    tifffile.imwrite(os.path.join(OUT_DIR, "gray16_ij_minmax.tif"), g16, description="ImageJ=1.54f\nmin=5000.0\nmax=35000.0\n", metadata=None)
    record_file("gray16_ij_minmax.tif", {"ref": write_ref("gray16_ij_minmax", g16), "width": W, "height": H, "bits": 16, "spp": 1, "min": 5000, "max": 35000})

    # 8. BigTIFF 16-bit Deflate
    tifffile.imwrite(os.path.join(OUT_DIR, "gray16_bigtiff.tif"), g16, bigtiff=True, compression="zlib")
    record_file("gray16_bigtiff.tif", {"ref": write_ref("gray16_bigtiff", g16), "width": W, "height": H, "bits": 16, "spp": 1})

    # 9. JPEG-compressed RGB8 (lossy via Pillow/libtiff)
    Image.fromarray(rgb8, mode="RGB").save(os.path.join(OUT_DIR, "rgb8_jpeg.tif"), compression="jpeg", quality=95)
    record_file("rgb8_jpeg.tif", {"ref": write_ref("rgb8_jpeg", rgb8), "width": W, "height": H, "bits": 8, "spp": 3, "lossy": True})

    # 10. Compressed OME-TIFF (2C x 2Z x 2T, uint16, Deflate, physical size in um)
    ome_data = np.zeros((2, 2, 2, H, W), dtype=np.uint16)
    for t in range(2):
        for c in range(2):
            for z in range(2):
                ome_data[t, c, z] = (g16 // 2 + c * 10000 + z * 2000 + t * 500).astype(np.uint16)
    tifffile.imwrite(
        os.path.join(OUT_DIR, "ome_deflate_2c2z2t.ome.tif"),
        ome_data,
        ome=True,
        compression="zlib",
        metadata={
            "axes": "TCZYX",
            "Channel": {"Name": ["DAPI", "GFP"]},
            "PhysicalSizeX": 0.325,
            "PhysicalSizeXUnit": "µm",
            "PhysicalSizeY": 0.325,
            "PhysicalSizeYUnit": "µm",
        },
    )
    record_file("ome_deflate_2c2z2t.ome.tif", {
        "ref_t1_z1_c0": write_ref("ome_t1_z1_c0", ome_data[1, 0, 1]),
        "ref_t1_z1_c1": write_ref("ome_t1_z1_c1", ome_data[1, 1, 1]),
        "width": W, "height": H, "bits": 16, "sizeC": 2, "sizeZ": 2, "sizeT": 2,
    })

    # 11. Multi-series OME-TIFF (2 series in one file)
    s0 = (g16 + 100).astype(np.uint16)[None, ...]
    s1 = np.stack([(g16 + 200).astype(np.uint16), (g16 + 300).astype(np.uint16)], axis=0)
    with tifffile.TiffWriter(os.path.join(OUT_DIR, "ome_multiseries.ome.tif"), ome=True) as tif:
        tif.write(s0, compression="zlib", metadata={"axes": "CYX", "Channel": {"Name": ["BF"]}})
        tif.write(s1, compression="zlib", metadata={"axes": "CYX", "Channel": {"Name": ["RFP", "CY5"]}})
    record_file("ome_multiseries.ome.tif", {
        "ref_s0_c0": write_ref("ome_ms_s0_c0", s0[0]),
        "ref_s1_c0": write_ref("ome_ms_s1_c0", s1[0]),
        "ref_s1_c1": write_ref("ome_ms_s1_c1", s1[1]),
        "seriesCount": 2,
    })

    # 12. ImageJ hyperstack (TZCYX -> 1T x 2Z x 2C, Deflate, unit=micron)
    ij_data = np.zeros((1, 2, 2, H, W), dtype=np.uint16)
    for z in range(2):
        for c in range(2):
            ij_data[0, z, c] = (g16 // 3 + c * 8000 + z * 1500).astype(np.uint16)
    tifffile.imwrite(
        os.path.join(OUT_DIR, "ij_hyperstack.tif"),
        ij_data,
        imagej=True,
        compression="zlib",
        resolution=(4.0, 4.0),  # 4 px/micron => 0.25 um/px
        metadata={"axes": "TZCYX", "unit": "um"},
    )
    record_file("ij_hyperstack.tif", {
        "ref_z1_c0": write_ref("ij_z1_c0", ij_data[0, 1, 0]),
        "ref_z1_c1": write_ref("ij_z1_c1", ij_data[0, 1, 1]),
        "width": W, "height": H, "bits": 16, "sizeC": 2, "sizeZ": 2, "sizeT": 1, "umPerPx": 0.25,
    })

    # 13. Unlabelled multi-page Z stack (3 pages gray16)
    zstack = np.stack([g16, (g16 + 1000).astype(np.uint16), (g16 + 2000).astype(np.uint16)], axis=0)
    with tifffile.TiffWriter(os.path.join(OUT_DIR, "unlabelled_zstack.tif")) as tif:
        for zi in range(3):
            tif.write(zstack[zi], compression="zlib", metadata=None)
    record_file("unlabelled_zstack.tif", {
        "ref_z2": write_ref("zstack_z2", zstack[2]),
        "width": W, "height": H, "bits": 16, "sizeZ": 3,
    })

    # 14. Negative test fixtures: float32 & int16
    tifffile.imwrite(os.path.join(OUT_DIR, "unsupported_float32.tif"), g8.astype(np.float32))
    record_file("unsupported_float32.tif", {"unsupported": True})

    tifffile.imwrite(os.path.join(OUT_DIR, "unsupported_int16.tif"), g8.astype(np.int16) - 100)
    record_file("unsupported_int16.tif", {"unsupported": True})

    with open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, sort_keys=True)
    print(f"Generated {len(manifest)} TIFF fixtures in {OUT_DIR}")


if __name__ == "__main__":
    main()
