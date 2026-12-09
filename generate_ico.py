import struct
from pathlib import Path
from PIL import Image, ImageDraw

# 16-Bit Emerald & Mint Palette
BG_DARK = (13, 25, 27, 255)         # #0d191b Deep obsidian slate
BG_MID = (18, 40, 42, 255)          # #12282a Subtle CRT scanline/panel tone
BORDER_DARK = (20, 102, 93, 255)    # #14665d Outer 16-bit frame shadow
BORDER_MID = (27, 133, 121, 255)    # #1b8579 Inner bevel edge
EMERALD_FILL = (20, 158, 138, 255)  # #149e8a Core emerald fill
MINT_BRIGHT = (110, 231, 183, 255)  # #6ee7b7 Neon mint highlight / outline
MINT_GLOW = (52, 211, 153, 255)     # #34d399 Crisp mid-mint accent


def draw_pixel_grid(
    draw: ImageDraw.ImageDraw,
    grid: list[str],
    palette: dict[str, tuple[int, int, int, int]],
    scale: int,
    ox: int = 0,
    oy: int = 0,
) -> None:
    """Render an exact 16x16 pixel-art grid at integer scale for razor-sharp edges."""
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            color = palette.get(ch)
            if color:
                x0 = ox + x * scale
                y0 = oy + y * scale
                draw.rectangle([x0, y0, x0 + scale - 1, y0 + scale - 1], fill=color)


def create_16bit_icon_frame(size: int) -> Image.Image:
    """Create a single crisp 16-bit emerald 'T' icon frame at the target resolution."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    grid = [
        "..DDDDDDDDDDDD..",
        ".DMMMMMMMMMMMMD.",
        "DM............MD",
        "DM..BBBBBBBB..MD",
        "DM..BEEEEEEB..MD",
        "DM..BEEEEEEB..MD",
        "DM..BBBEEBBB..MD",
        "DM....BEEB....MD",
        "DM....BEEB....MD",
        "DM....BEEB....MD",
        "DM....BEEB....MD",
        "DM....BEEB....MD",
        "DM....BBBB....MD",
        "DM............MD",
        ".DMMMMMMMMMMMMD.",
        "..DDDDDDDDDDDD..",
    ]

    palette = {
        ".": BG_DARK,
        "D": BORDER_DARK,
        "M": BORDER_MID,
        "B": MINT_BRIGHT,
        "E": EMERALD_FILL,
    }

    scale = max(1, size // 16)
    offset = (size - (16 * scale)) // 2
    draw_pixel_grid(draw, grid, palette, scale=scale, ox=offset, oy=offset)

    corner_cuts = [
        (0, 0), (1, 0), (0, 1),
        (14, 0), (15, 0), (15, 1),
        (0, 14), (0, 15), (1, 15),
        (15, 14), (14, 15), (15, 15),
    ]
    for cx, cy in corner_cuts:
        x0 = offset + cx * scale
        y0 = offset + cy * scale
        draw.rectangle([x0, y0, x0 + scale - 1, y0 + scale - 1], fill=(0, 0, 0, 0))

    return img


def generate_ico(out_path: Path) -> None:
    """Write a native 32-bit DIB multi-size ICO for Inno Setup 6 & Windows compatibility."""
    sizes = [16, 24, 32, 48, 64, 256]
    frames = [create_16bit_icon_frame(s) for s in sizes]

    header = struct.pack("<HHH", 0, 1, len(frames))
    entries = bytearray()
    blobs = bytearray()
    offset = 6 + 16 * len(frames)

    for im in frames:
        w, h = im.size
        raw = b"".join(im.crop((0, y, w, y + 1)).tobytes("raw", "BGRA") for y in range(h - 1, -1, -1))
        and_mask = b"\x00" * (((w + 31) // 32) * 4 * h)
        bih = struct.pack("<IIIHHIIIIII", 40, w, h * 2, 1, 32, 0, len(raw) + len(and_mask), 0, 0, 0, 0)
        blob = bih + raw + and_mask
        entries += struct.pack(
            "<BBBBHHII",
            0 if w >= 256 else w,
            0 if h >= 256 else h,
            0,
            0,
            1,
            32,
            len(blob),
            offset,
        )
        blobs += blob
        offset += len(blob)

    out_path.write_bytes(header + entries + blobs)
    print(f"[OK] Generated 16-bit emerald icon -> {out_path}")


def generate_wizard_small(out_path: Path) -> None:
    """110x116 high-DPI Inno Setup top-right wizard icon (BMP)."""
    w, h = 110, 116
    img = Image.new("RGBA", (w, h), BG_MID)
    badge = create_16bit_icon_frame(80)
    img.alpha_composite(badge, ((w - 80) // 2, (h - 80) // 2))
    img.convert("RGB").save(out_path, format="BMP")
    print(f"[OK] Generated wizard small BMP   -> {out_path}")


def generate_wizard_large(out_path: Path) -> None:
    """240x386 high-DPI Inno Setup left CRT sidebar banner (BMP)."""
    w, h = 240, 386
    img = Image.new("RGBA", (w, h), BG_DARK)
    draw = ImageDraw.Draw(img)

    # Subtle 16-bit CRT scanlines
    for y in range(0, h, 4):
        draw.line([(0, y), (w, y)], fill=BG_MID, width=1)

    # Double 16-bit emerald/mint border frame
    draw.rectangle([6, 6, w - 7, h - 7], outline=BORDER_DARK, width=2)
    draw.rectangle([12, 12, w - 13, h - 13], outline=BORDER_MID, width=1)

    # Centered 128x128 16-bit 'T' emblem
    badge = create_16bit_icon_frame(128)
    img.alpha_composite(badge, ((w - 128) // 2, 54))

    # Minimal 16-bit status bars below the emblem
    bar_x = 36
    bar_w = w - 72
    for idx, fill_ratio in enumerate([1.0, 0.78, 0.56]):
        by = 216 + idx * 24
        draw.rectangle([bar_x, by, bar_x + bar_w, by + 10], outline=BORDER_MID, fill=BG_MID)
        fill_w = int((bar_w - 4) * fill_ratio)
        color = MINT_BRIGHT if idx == 0 else (MINT_GLOW if idx == 1 else EMERALD_FILL)
        draw.rectangle([bar_x + 2, by + 2, bar_x + 2 + fill_w, by + 8], fill=color)

    img.convert("RGB").save(out_path, format="BMP")
    print(f"[OK] Generated wizard large BMP   -> {out_path}")


if __name__ == "__main__":
    assets_dir = Path(__file__).resolve().parent / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)

    generate_ico(assets_dir / "tarz.ico")
    generate_wizard_small(assets_dir / "wizard_small.bmp")
    generate_wizard_large(assets_dir / "wizard_large.bmp")