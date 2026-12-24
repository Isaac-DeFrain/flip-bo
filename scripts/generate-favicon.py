#!/usr/bin/env python3
"""Generate SNES-style flip-bo favicon.ico (16 and 32 px)."""

from __future__ import annotations

import struct
import zlib
from pathlib import Path
Color = tuple[int, int, int, int]


def new_canvas(w: int, h: int) -> list[Color]:
    return [(0, 0, 0, 0)] * (w * h)


def put(canvas: list[Color], w: int, x: int, y: int, color: Color) -> None:
    if 0 <= x < w and 0 <= y < len(canvas) // w:
        canvas[y * w + x] = color


def fill_rect(
    canvas: list[Color], width: int, x0: int, y0: int, x1: int, y1: int, color: Color
) -> None:
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            put(canvas, width, x, y, color)


def stroke_rect(
    canvas: list[Color], width: int, x0: int, y0: int, x1: int, y1: int, color: Color
) -> None:
    for x in range(x0, x1 + 1):
        put(canvas, width, x, y0, color)
        put(canvas, width, x, y1, color)
    for y in range(y0, y1 + 1):
        put(canvas, width, x0, y, color)
        put(canvas, width, x1, y, color)


def draw_plus(canvas: list[Color], w: int, cx: int, cy: int, arm: int, thick: int, color: Color) -> None:
    for t in range(-thick // 2, thick // 2 + 1):
        for i in range(-arm, arm + 1):
            put(canvas, w, cx + i, cy + t, color)
            put(canvas, w, cx + t, cy + i, color)


def draw_minus(canvas: list[Color], w: int, cx: int, cy: int, arm: int, thick: int, color: Color) -> None:
    for t in range(-thick // 2, thick // 2 + 1):
        for i in range(-arm, arm + 1):
            put(canvas, w, cx + i, cy + t, color)


def render(size: int) -> tuple[int, int, list[Color]]:
    w = h = size
    c = new_canvas(w, h)
    a = 255

    shadow = (16, 8, 24, a)
    border = (48, 40, 80, a)
    window = (168, 152, 240, a)
    hi = (232, 224, 255, a)
    felt = (32, 88, 48, a)
    face = (240, 232, 216, a)
    card_edge = (72, 64, 56, a)
    pos = (26, 120, 56, a)
    neg = (176, 32, 72, a)
    gold = (248, 224, 48, a)
    back = (72, 104, 216, a)

    margin = 1 if size <= 16 else 2
    outer = margin
    inner = size - 1 - margin

    # Drop shadow (SNES UI)
    fill_rect(c, w, outer + 1, inner, inner + 1, inner, shadow)

    stroke_rect(c, w, outer, outer, inner, inner, border)
    fill_rect(c, w, outer + 1, outer + 1, inner - 1, inner - 1, window)

    inset = outer + (1 if size <= 16 else 2)
    stroke_rect(c, w, inset, inset, inner - 1, inner - 1, hi)

    pad = inset + (1 if size <= 16 else 2)
    fill_rect(c, w, pad, pad, inner - 2, inner - 2, felt)

    # Card proportions
    cw = max(8, int(size * 0.52))
    ch = max(10, int(size * 0.62))
    cx0 = (size - cw) // 2
    cy0 = (size - ch) // 2 + (0 if size <= 16 else 1)

    # Blue peek (flip-bo: card turning)
    peek = max(2, size // 10)
    fill_rect(c, w, cx0 + peek, cy0 - peek, cx0 + cw + peek, cy0 + ch - peek, back)
    stroke_rect(c, w, cx0 + peek, cy0 - peek, cx0 + cw + peek, cy0 + ch - peek, border)

    stroke_rect(c, w, cx0, cy0, cx0 + cw, cy0 + ch, card_edge)
    fill_rect(c, w, cx0 + 1, cy0 + 1, cx0 + cw - 1, cy0 + ch - 1, face)

    mid_x = cx0 + cw // 2
    fill_rect(c, w, mid_x, cy0 + 1, mid_x, cy0 + ch - 1, card_edge)

    if size <= 16:
        draw_plus(c, w, cx0 + cw // 4, cy0 + ch // 2 - 1, 2, 1, pos)
        draw_minus(c, w, cx0 + (3 * cw) // 4, cy0 + ch // 2, 2, 1, neg)
        put(c, w, cx0 + 2, cy0 + 2, gold)
    else:
        draw_plus(c, w, cx0 + cw // 4, cy0 + ch // 2, 4, 2, pos)
        draw_minus(c, w, cx0 + (3 * cw) // 4, cy0 + ch // 2 + 1, 4, 2, neg)
        # Corner studs like SNES dialog chrome
        for x, y in ((inset + 1, inset + 1), (inner - 2, inset + 1), (inset + 1, inner - 2), (inner - 2, inner - 2)):
            put(c, w, x, y, gold)
        # Tiny sun / moon pixels (pos / neg), like in-game cards
        put(c, w, cx0 + 2, cy0 + 2, pos)
        put(c, w, cx0 + 2, cy0 + 3, gold)
        put(c, w, cx0 + cw - 2, cy0 + ch - 2, neg)
        put(c, w, cx0 + cw - 3, cy0 + ch - 2, hi)

    return w, h, c


def png_bytes(width: int, height: int, pixels: list[Color]) -> bytes:
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        for x in range(width):
            raw.extend(pixels[y * width + x])
    compressed = zlib.compress(bytes(raw), 9)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", compressed) + chunk(b"IEND", b"")


def ico_bytes(images: list[tuple[int, int, bytes]]) -> bytes:
    count = len(images)
    header = struct.pack("<HHH", 0, 1, count)
    offset = 6 + count * 16
    entries = bytearray()
    bodies = bytearray()
    for width, height, png in images:
        w_byte = 0 if width >= 256 else width
        h_byte = 0 if height >= 256 else height
        entries.extend(struct.pack("<BBBBHHII", w_byte, h_byte, 0, 0, 1, 32, len(png), offset))
        bodies.extend(png)
        offset += len(png)
    return header + bytes(entries) + bytes(bodies)


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    out = root / "apps/web/app/favicon.ico"
    images: list[tuple[int, int, bytes]] = []
    for size in (32, 16):
        w, h, px = render(size)
        images.append((w, h, png_bytes(w, h, px)))
    out.write_bytes(ico_bytes(images))
    print(f"wrote {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()