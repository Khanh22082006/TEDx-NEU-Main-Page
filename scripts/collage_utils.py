#!/usr/bin/env python3
"""
Shared multi-photo thumbnail composer for TEDx NEU Fanpage cards (`1200x720`).

Supports all 6 Facebook-standard horizontal layouts by attachment count `N`:
  - N == 1: single crisp high-res photo (max width 2048px)
  - N == 2: 2 equal vertical columns (left | right)
  - N == 3: 1 large left photo (~58%) + 2 stacked right photos (~42%)
  - N == 4: 2x2 balanced grid
  - N == 5: 2 top + 3 bottom tiles cleanly (NO '+1' overlay)
  - N >= 6: 2 top + 3 bottom tiles with '+(N - 4)' on tile #5
            (counts the overlaid 5th tile + hidden photos: 6->+2, 7->+3, 19->+15)
"""
from __future__ import annotations

import os
from pathlib import Path
from typing import Sequence

from PIL import Image, ImageDraw, ImageFont, ImageOps

COLLAGE_WIDTH = 1200
COLLAGE_HEIGHT = 720
COLLAGE_GAP = 6
COLLAGE_BG = (5, 7, 21)


def load_bold_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    try:
        return ImageFont.load_default(size=size)
    except Exception:
        return ImageFont.load_default()


def save_single_image(img: Image.Image, dest: Path) -> None:
    rgb = img.convert("RGB")
    if rgb.width > 2048:
        ratio = 2048 / rgb.width
        rgb = rgb.resize((2048, max(1, int(rgb.height * ratio))), Image.Resampling.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp.jpg")
    rgb.save(tmp, format="JPEG", quality=90)
    os.replace(tmp, dest)


def compute_extra_overlay_count(total_attachments: int, rendered_slots: int) -> int:
    """Return +X overlay count for the last rendered tile when total_attachments exceeds rendered_slots."""
    total = int(total_attachments or rendered_slots)
    if rendered_slots < 4 or total <= rendered_slots:
        return 0
    return total - (rendered_slots - 1)


def _fit_tile(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    return ImageOps.fit(img.convert("RGB"), size, method=Image.Resampling.LANCZOS, centering=(0.5, 0.35))


def _apply_count_overlay(tile: Image.Image, label: str) -> Image.Image:
    w, h = tile.size
    tile_rgba = tile.convert("RGBA")
    overlay = Image.new("RGBA", (w, h), (5, 7, 21, 165))
    tile_rgba = Image.alpha_composite(tile_rgba, overlay)
    draw = ImageDraw.Draw(tile_rgba)
    font = load_bold_font(86)
    bbox = draw.textbbox((0, 0), label, font=font)
    tx = (w - (bbox[2] - bbox[0])) // 2 - bbox[0]
    ty = (h - (bbox[3] - bbox[1])) // 2 - bbox[1]
    draw.text((tx, ty), label, font=font, fill=(255, 255, 255, 245))
    return tile_rgba.convert("RGB")


def compose_post_thumbnail(
    imgs: Sequence[Image.Image],
    dest: Path,
    total_attachments: int | None = None,
) -> tuple[int, int]:
    """Compose a thumbnail at `dest` using the layout matching photo count & `total_attachments`."""
    if not imgs:
        raise ValueError("At least 1 image is required")

    if len(imgs) == 1 and (total_attachments is None or int(total_attachments) <= 1):
        save_single_image(imgs[0], dest)
        with Image.open(dest) as saved:
            return saved.size

    slot_count = min(len(imgs), 5)
    if slot_count == 1:
        save_single_image(imgs[0], dest)
        with Image.open(dest) as saved:
            return saved.size

    w_total, h_total, gap = COLLAGE_WIDTH, COLLAGE_HEIGHT, COLLAGE_GAP
    canvas = Image.new("RGB", (w_total, h_total), COLLAGE_BG)

    if slot_count == 2:
        w1 = (w_total - gap) // 2
        w2 = w_total - gap - w1
        for idx, (x, w) in enumerate([(0, w1), (w1 + gap, w2)]):
            canvas.paste(_fit_tile(imgs[idx], (w, h_total)), (x, 0))
    elif slot_count == 3:
        w_left = 700
        w_right = w_total - gap - w_left
        h_top = (h_total - gap) // 2
        h_bot = h_total - gap - h_top
        canvas.paste(_fit_tile(imgs[0], (w_left, h_total)), (0, 0))
        canvas.paste(_fit_tile(imgs[1], (w_right, h_top)), (w_left + gap, 0))
        canvas.paste(_fit_tile(imgs[2], (w_right, h_bot)), (w_left + gap, h_top + gap))
    elif slot_count == 4:
        w1 = (w_total - gap) // 2
        w2 = w_total - gap - w1
        h1 = (h_total - gap) // 2
        h2 = h_total - gap - h1
        boxes = [
            (0, 0, w1, h1),
            (w1 + gap, 0, w2, h1),
            (0, h1 + gap, w1, h2),
            (w1 + gap, h1 + gap, w2, h2),
        ]
        extra4 = (
            compute_extra_overlay_count(total_attachments, 4)
            if total_attachments is not None and total_attachments > 4
            else 0
        )
        for idx, (x, y, w, h) in enumerate(boxes):
            tile = _fit_tile(imgs[idx], (w, h))
            if idx == 3 and extra4 > 0:
                tile = _apply_count_overlay(tile, f"+{extra4}")
            canvas.paste(tile, (x, y))
    else:
        top_h = 380
        bot_h = h_total - top_h - gap
        top_w1 = (w_total - gap) // 2
        top_w2 = w_total - gap - top_w1
        for idx, (x, w) in enumerate([(0, top_w1), (top_w1 + gap, top_w2)]):
            canvas.paste(_fit_tile(imgs[idx], (w, top_h)), (x, 0))

        bot_w = (w_total - 2 * gap) // 3
        bot_w3 = w_total - 2 * gap - 2 * bot_w
        extra = compute_extra_overlay_count(
            total_attachments if total_attachments is not None else len(imgs),
            slot_count,
        )
        for idx, (x, w) in enumerate([(0, bot_w), (bot_w + gap, bot_w), (2 * bot_w + 2 * gap, bot_w3)]):
            tile = _fit_tile(imgs[idx + 2], (w, bot_h))
            if idx == 2 and extra > 0:
                tile = _apply_count_overlay(tile, f"+{extra}")
            canvas.paste(tile, (x, top_h + gap))

    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp.jpg")
    canvas.save(tmp, format="JPEG", quality=92)
    os.replace(tmp, dest)
    return (w_total, h_total)
