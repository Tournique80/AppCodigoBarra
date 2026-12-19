#!/usr/bin/env python3
"""Generate opaque navy PNG icons with a white barcode mark."""

import struct
import zlib
from pathlib import Path

NAVY = (11, 31, 58)
WHITE = (255, 255, 255)
ROOT = Path(__file__).resolve().parents[1] / "public"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, width: int, height: int, pixels: list[tuple[int, int, int]]) -> None:
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        for x in range(width):
            raw.extend(pixels[y * width + x])
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def barcode_icon(size: int) -> list[tuple[int, int, int]]:
    pixels = [NAVY] * (size * size)
    margin_x = int(size * 0.18)
    margin_y = int(size * 0.28)
    bar_top = margin_y
    bar_bottom = size - margin_y
    pattern = [3, 1, 2, 1, 1, 2, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 2, 1, 1, 3, 1, 2]
    unit = max(1, (size - 2 * margin_x) // sum(pattern))
    x = margin_x
    draw_bar = True
    for width_units in pattern:
        w = width_units * unit
        if draw_bar:
            for yy in range(bar_top, bar_bottom):
                for xx in range(x, min(size - margin_x, x + w)):
                    pixels[yy * size + xx] = WHITE
        x += w
        draw_bar = not draw_bar
        if x >= size - margin_x:
            break
    return pixels


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    write_png(ROOT / "apple-touch-icon.png", 180, 180, barcode_icon(180))
    write_png(ROOT / "icon-192.png", 192, 192, barcode_icon(192))
    write_png(ROOT / "icon-512.png", 512, 512, barcode_icon(512))
    write_png(ROOT / "favicon.png", 64, 64, barcode_icon(64))
    print("icons written to", ROOT)


if __name__ == "__main__":
    main()
