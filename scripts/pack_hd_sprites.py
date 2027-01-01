#!/usr/bin/env python3
"""
HD-2D 32-bit Sprite Sheet Slicer, Chroma-Key Despill Cutout & WebP Atlas Packer
for 《微光魔塔》(Tower of Ember) v5.

Zero extra dependencies beyond Python 3 stdlib + Pillow (PIL).
Reads 12 raw sprite sheets (84 characters: 18 Heroes + 54 Monsters + 12 NPCs),
slices along optimal low-foreground chroma valleys, removes exterior & enclosed
chroma backgrounds with premultiplied-alpha LANCZOS downsampling and edge despill,
bottom-anchors every sprite cleanly, packs 2 inline WebP atlases into
`src/assets/hdSprites.ts`, and emits a dark-stone QA contact sheet for inspection.
"""

from __future__ import annotations

import argparse
import base64
from collections import deque
import io
import json
import math
import os
from pathlib import Path
import sys
from typing import Dict, List, Literal, Tuple

from PIL import Image, ImageDraw, ImageFont

ChromaKind = Literal["green", "magenta"]
AtlasId = Literal["heroes_bosses", "mobs_npcs"]

DEFAULT_RAW_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "4b638eac-2dd8-480d-86a1-d34547ab80d6/scratch/v5_raw_sheets"
)
DEFAULT_CONTACT_SHEET = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "4b638eac-2dd8-480d-86a1-d34547ab80d6/scratch/v5_hd_contact_sheet.png"
)
REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT_TS = REPO_ROOT / "src" / "assets" / "hdSprites.ts"


# Exact 12-sheet manifest -> 84 canonical HD sprite keys
SHEET_MANIFEST: List[Dict] = [
    # --- Atlas 1: heroes_bosses (30 sprites @ 128x128) ---
    {
        "file": "hero_paladin.jpg",
        "cols": 3,
        "rows": 2,
        "chroma": "green",
        "size": 128,
        "atlas": "heroes_bosses",
        "keys": [
            "hero_paladin_r0",
            "hero_paladin_r1",
            "hero_paladin_r2",
            "hero_paladin_r3",
            "hero_paladin_r4",
            "hero_paladin_r5",
        ],
    },
    {
        "file": "hero_berserker.jpg",
        "cols": 3,
        "rows": 2,
        "chroma": "green",
        "size": 128,
        "atlas": "heroes_bosses",
        "keys": [
            "hero_berserker_r0",
            "hero_berserker_r1",
            "hero_berserker_r2",
            "hero_berserker_r3",
            "hero_berserker_r4",
            "hero_berserker_r5",
        ],
    },
    {
        "file": "hero_arcanist.jpg",
        "cols": 3,
        "rows": 2,
        "chroma": "magenta",
        "size": 128,
        "atlas": "heroes_bosses",
        "keys": [
            "hero_arcanist_r0",
            "hero_arcanist_r1",
            "hero_arcanist_r2",
            "hero_arcanist_r3",
            "hero_arcanist_r4",
            "hero_arcanist_r5",
        ],
    },
    {
        "file": "bosses_major.jpg",
        "cols": 3,
        "rows": 2,
        "chroma": "green",
        "size": 128,
        "atlas": "heroes_bosses",
        "keys": [
            "boss_skeleton_captain",
            "boss_blood_lord",
            "boss_frost_dragon_knight",
            "boss_false_demon_king",
            "boss_primordial_shadow",
            "npc_princess",
        ],
    },
    {
        "file": "bosses_mini.jpg",
        "cols": 3,
        "rows": 2,
        "chroma": "magenta",
        "size": 128,
        "atlas": "heroes_bosses",
        "keys": [
            "miniboss_rot_sentinel",
            "miniboss_thorn_dryad",
            "miniboss_frost_alpha",
            "miniboss_forge_demon",
            "miniboss_twin_warden",
            "npc_knight_spirit",
        ],
    },
    # --- Atlas 2: mobs_npcs (54 sprites @ 96x96) ---
    {
        "file": "monsters_act1.jpg",
        "cols": 3,
        "rows": 3,
        "chroma": "magenta",
        "size": 96,
        "atlas": "mobs_npcs",
        "keys": [
            "slime_green",
            "slime_red",
            "bat_small",
            "skeleton",
            "mage_apprentice",
            "bat_big",
            "slime_black",
            "skeleton_soldier",
            "orc_guard",
        ],
    },
    {
        "file": "monsters_act2.jpg",
        "cols": 3,
        "rows": 3,
        "chroma": "magenta",
        "size": 96,
        "atlas": "mobs_npcs",
        "keys": [
            "moss_crawler",
            "crypt_spider",
            "orc_warrior",
            "vampire_bat",
            "skeleton_knight",
            "dark_mage",
            "spore_wraith",
            "shadow_assassin",
            "blood_acolyte",
        ],
    },
    {
        "file": "monsters_act3.jpg",
        "cols": 3,
        "rows": 3,
        "chroma": "green",
        "size": 96,
        "atlas": "mobs_npcs",
        "keys": [
            "ice_slime",
            "frost_wolf",
            "glacial_sentry",
            "snow_witch",
            "frost_stalker",
            "ice_golem",
            "blizzard_mage",
            "crimson_priest",
            "dark_knight",
        ],
    },
    {
        "file": "monsters_act4.jpg",
        "cols": 3,
        "rows": 3,
        "chroma": "green",
        "size": 96,
        "atlas": "mobs_npcs",
        "keys": [
            "ember_imp",
            "magma_slime",
            "hell_hound",
            "cinder_archer",
            "obsidian_golem",
            "abyss_mage",
            "lava_brute",
            "dread_knight",
            "crimson_vampire",
        ],
    },
    {
        "file": "monsters_act5.jpg",
        "cols": 4,
        "rows": 2,
        "chroma": "green",
        "size": 96,
        "atlas": "mobs_npcs",
        "keys": [
            "astral_wisp",
            "void_stalker",
            "star_sentinel",
            "abyss_templar",
            "void_channeler",
            "abyss_warden",
            "eclipse_vampire",
            "astral_colossus",
        ],
    },
    {
        "file": "npcs_cast.jpg",
        "cols": 3,
        "rows": 2,
        "chroma": "magenta",
        "size": 96,
        "atlas": "mobs_npcs",
        "keys": [
            "npc_fairy",
            "npc_scholar",
            "npc_merchant",
            "npc_elder_1",
            "npc_elder_2",
            "npc_elder_3",
        ],
    },
    {
        "file": "npcs_altars.jpg",
        "cols": 2,
        "rows": 2,
        "chroma": "magenta",
        "size": 96,
        "atlas": "mobs_npcs",
        "keys": [
            "npc_altar_1",
            "npc_altar_2",
            "npc_altar_3",
            "npc_altar_4",
        ],
    },
]


def chroma_excess(r: int, g: int, b: int, kind: ChromaKind) -> int:
    """Measures how strongly a pixel skews toward pure lime-green or pure magenta."""
    if kind == "green":
        return g - (r if r > b else b)
    return (r if r < b else b) - g


def sample_sheet_bg(img: Image.Image, kind: ChromaKind) -> Tuple[int, int, int]:
    """Samples the actual median chroma background RGB around the sheet border."""
    w, h = img.size
    pix = img.load()
    samples: List[Tuple[int, int, int]] = []
    inset = max(2, min(w, h) // 80)
    for frac in (0.02, 0.15, 0.35, 0.5, 0.65, 0.85, 0.98):
        pts = [
            (int(w * frac), inset),
            (int(w * frac), h - 1 - inset),
            (inset, int(h * frac)),
            (w - 1 - inset, int(h * frac)),
        ]
        for x, y in pts:
            r, g, b = pix[x, y][:3]
            if chroma_excess(r, g, b, kind) > 45:
                samples.append((r, g, b))
    if not samples:
        return (0, 255, 0) if kind == "green" else (255, 0, 255)
    rs = sorted(p[0] for p in samples)
    gs = sorted(p[1] for p in samples)
    bs = sorted(p[2] for p in samples)
    mid = len(samples) // 2
    return (rs[mid], gs[mid], bs[mid])


def is_bg_pixel(
    r: int, g: int, b: int, bg: Tuple[int, int, int], kind: ChromaKind
) -> bool:
    ex = chroma_excess(r, g, b, kind)
    dist = abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2])
    if dist < 115 and ex > 32:
        return True
    if kind == "green":
        return ex > 54 and g > 72
    return ex > 54 and (r if r < b else b) > 72


def find_grid_cuts(
    img: Image.Image, cols: int, rows: int, bg: Tuple[int, int, int], kind: ChromaKind
) -> Tuple[List[int], List[int], List[str]]:
    """
    Finds optimal low-foreground vertical & horizontal cuts near ideal cell dividers
    so slightly off-center weapons/wings are never clipped across cell edges.
    """
    w, h = img.size
    # Work on half-res for instant density projection
    sw = max(64, w // 2)
    sh = max(64, h // 2)
    small = img.resize((sw, sh), Image.Resampling.BILINEAR)
    raw = small.tobytes()

    col_fg = [0] * sw
    row_fg = [0] * sh
    idx = 0
    for y in range(sh):
        rfg = 0
        for x in range(sw):
            r = raw[idx]
            g = raw[idx + 1]
            b = raw[idx + 2]
            idx += 3
            if not is_bg_pixel(r, g, b, bg, kind):
                col_fg[x] += 1
                rfg += 1
        row_fg[y] = rfg

    warnings: List[str] = []

    def best_cut(counts: List[int], ideal: int, total: int, axis: str) -> int:
        radius = max(4, int(total * 0.12))
        lo = max(2, ideal - radius)
        hi = min(total - 3, ideal + radius)
        min_val = min(counts[lo : hi + 1])
        # Among positions tied at min_val (often 0), pick the center of the widest zero-valley closest to ideal
        best_pos = ideal
        best_score = (10**9, 10**9)
        for p in range(lo, hi + 1):
            c = counts[p]
            # Slight smoothing over 3-px window favors true valleys over 1-px cracks
            win = counts[p - 1] + c * 2 + counts[p + 1]
            score = (win, abs(p - ideal))
            if score < best_score:
                best_score = score
                best_pos = p
        if min_val > 2:
            warnings.append(f"{axis}-cut near {ideal*2}px has {min_val*2} fg px (possible touch)")
        return best_pos

    x_cuts = [0]
    for c in range(1, cols):
        sx = best_cut(col_fg, int(sw * c / cols), sw, "X")
        x_cuts.append(min(w - 1, max(1, sx * 2)))
    x_cuts.append(w)

    y_cuts = [0]
    for r in range(1, rows):
        sy = best_cut(row_fg, int(sh * r / rows), sh, "Y")
        y_cuts.append(min(h - 1, max(1, sy * 2)))
    y_cuts.append(h)

    return x_cuts, y_cuts, warnings


def premultiplied_lanczos_resize(
    img: Image.Image, target_w: int, target_h: int
) -> Image.Image:
    """
    Resizes an RGBA image using premultiplied alpha + LANCZOS so transparent
    neighbors NEVER bleed black or chroma fringes into sprite edges!
    """
    w, h = img.size
    raw = bytearray(img.tobytes())
    pre = bytearray(len(raw))
    for i in range(0, len(raw), 4):
        a = raw[i + 3]
        if a == 0:
            continue
        if a == 255:
            pre[i] = raw[i]
            pre[i + 1] = raw[i + 1]
            pre[i + 2] = raw[i + 2]
            pre[i + 3] = 255
        else:
            pre[i] = (raw[i] * a + 127) // 255
            pre[i + 1] = (raw[i + 1] * a + 127) // 255
            pre[i + 2] = (raw[i + 2] * a + 127) // 255
            pre[i + 3] = a

    pm_img = Image.frombytes("RGBA", (w, h), bytes(pre))
    resized = pm_img.resize((target_w, target_h), Image.Resampling.LANCZOS)
    rraw = bytearray(resized.tobytes())
    out = bytearray(len(rraw))
    for i in range(0, len(rraw), 4):
        a = rraw[i + 3]
        if a <= 4:
            continue
        if a >= 252:
            out[i] = rraw[i]
            out[i + 1] = rraw[i + 1]
            out[i + 2] = rraw[i + 2]
            out[i + 3] = 255
        else:
            out[i] = min(255, (rraw[i] * 255 + a // 2) // a)
            out[i + 1] = min(255, (rraw[i + 1] * 255 + a // 2) // a)
            out[i + 2] = min(255, (rraw[i + 2] * 255 + a // 2) // a)
            out[i + 3] = a
    return Image.frombytes("RGBA", (target_w, target_h), bytes(out))


def cutout_and_normalize_cell(
    cell_rgb: Image.Image,
    bg: Tuple[int, int, int],
    kind: ChromaKind,
    target_size: int,
) -> Tuple[Image.Image, Dict[str, float]]:
    """
    Performs edge BFS chroma removal, pure-chroma interior hole punching,
    2px border despill + smooth fringe suppression, stray dust removal,
    premultiplied LANCZOS scaling, and bottom-anchored centering.
    """
    w, h = cell_rgb.size
    rgb = cell_rgb.tobytes()
    n = w * h

    # 1. Precompute per-pixel excess & exterior bg candidacy
    bg_cand = bytearray(n)
    pure_chroma = bytearray(n)
    ex_arr = [0] * n

    bg_r, bg_g, bg_b = bg
    for i in range(n):
        j = i * 3
        r = rgb[j]
        g = rgb[j + 1]
        b = rgb[j + 2]
        if kind == "green":
            mx = r if r > b else b
            ex = g - mx
            dom = g
        else:
            mn = r if r < b else b
            ex = mn - g
            dom = mn
        ex_arr[i] = ex
        dist = abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)
        if (dist < 118 and ex > 30) or (ex > 54 and dom > 72):
            bg_cand[i] = 1
        if ex > 105 and dom > 150 and dist < 135:
            pure_chroma[i] = 1

    # 2. BFS flood-fill from all 4 edges of the cell
    is_bg = bytearray(n)
    q: deque[int] = deque()

    def seed(idx: int) -> None:
        if not is_bg[idx] and bg_cand[idx]:
            is_bg[idx] = 1
            q.append(idx)

    for x in range(w):
        seed(x)
        seed((h - 1) * w + x)
    for y in range(1, h - 1):
        seed(y * w)
        seed(y * w + (w - 1))

    while q:
        cur = q.popleft()
        cx = cur % w
        cy = cur // w
        if cx > 0:
            ni = cur - 1
            if not is_bg[ni] and bg_cand[ni]:
                is_bg[ni] = 1
                q.append(ni)
        if cx + 1 < w:
            ni = cur + 1
            if not is_bg[ni] and bg_cand[ni]:
                is_bg[ni] = 1
                q.append(ni)
        if cy > 0:
            ni = cur - w
            if not is_bg[ni] and bg_cand[ni]:
                is_bg[ni] = 1
                q.append(ni)
        if cy + 1 < h:
            ni = cur + w
            if not is_bg[ni] and bg_cand[ni]:
                is_bg[ni] = 1
                q.append(ni)

    # 3. Secondary interior-hole cleanup ONLY from strong pure-chroma interior seeds
    for i in range(n):
        if not is_bg[i] and pure_chroma[i]:
            is_bg[i] = 1
            q.append(i)

    while q:
        cur = q.popleft()
        cx = cur % w
        cy = cur // w
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                ni = ny * w + nx
                if not is_bg[ni] and bg_cand[ni]:
                    is_bg[ni] = 1
                    q.append(ni)

    # 4. Connected-component dust filter (remove stray <=0.35% specks far from sprite)
    visited = bytearray(n)
    components: List[List[int]] = []
    total_fg = 0
    for i in range(n):
        if is_bg[i] or visited[i]:
            continue
        comp: List[int] = []
        visited[i] = 1
        q.append(i)
        while q:
            cur = q.popleft()
            comp.append(cur)
            cx = cur % w
            cy = cur // w
            # 8-connected so diagonal pixel-art tips stay attached
            for dy in (-1, 0, 1):
                ny = cy + dy
                if ny < 0 or ny >= h:
                    continue
                row_off = ny * w
                for dx in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nx = cx + dx
                    if 0 <= nx < w:
                        ni = row_off + nx
                        if not is_bg[ni] and not visited[ni]:
                            visited[ni] = 1
                            q.append(ni)
        components.append(comp)
        total_fg += len(comp)

    if total_fg == 0:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0)), {
            "fg_ratio": 0.0,
            "aspect": 1.0,
        }

    # Find largest component bounding box to keep intentional floating sparks near sprite
    components.sort(key=len, reverse=True)
    main_comp = components[0]
    min_keep = max(14, int(total_fg * 0.0035))
    for comp in components[1:]:
        if len(comp) < min_keep:
            for idx in comp:
                is_bg[idx] = 1

    # 5. Compute 1-px & 2-px border flags for precision despill & fringe suppression
    border_dist = bytearray(n)  # 0 = interior, 1 = 1px from bg, 2 = 2px from bg
    for i in range(n):
        if is_bg[i]:
            continue
        cx = i % w
        cy = i // w
        touch1 = False
        for dy in (-1, 0, 1):
            ny = cy + dy
            if ny < 0 or ny >= h:
                touch1 = True
                break
            ro = ny * w
            for dx in (-1, 0, 1):
                nx = cx + dx
                if nx < 0 or nx >= w or is_bg[ro + nx]:
                    touch1 = True
                    break
            if touch1:
                break
        if touch1:
            border_dist[i] = 1

    for i in range(n):
        if is_bg[i] or border_dist[i] == 1:
            continue
        cx = i % w
        cy = i // w
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and border_dist[ny * w + nx] == 1:
                border_dist[i] = 2
                break

    # 6. Build clean RGBA buffer with edge despill & tight bounding box
    rgba = bytearray(n * 4)
    min_x, min_y = w, h
    max_x, max_y = -1, -1

    for i in range(n):
        if is_bg[i]:
            continue
        j = i * 3
        r = rgb[j]
        g = rgb[j + 1]
        b = rgb[j + 2]
        ex = ex_arr[i]
        bd = border_dist[i]
        a = 255

        if bd > 0:
            if kind == "green":
                if ex > 0:
                    # Clamp excess neon green cleanly to max(r, b)
                    cap = r if r > b else b
                    g = cap
                    if bd == 1 and ex > 16:
                        # Soft feather residual JPEG green-blended halo pixels
                        a = max(0, min(255, int(255 * (1.0 - (ex - 14) / 52.0))))
                        # Darken slightly toward dark ink outline so zero bright halo shows on dark stone
                        r = int(r * 0.88)
                        g = int(g * 0.88)
                        b = int(b * 0.88)
                    elif bd == 2 and ex > 26:
                        g = min(g, cap)
            else:
                if ex > 0:
                    # Suppress excess neon magenta cleanly toward g/neutral luminance
                    pull = min(1.0, ex / 55.0) if bd == 1 else min(0.75, ex / 85.0)
                    lum = (r + b) // 2
                    target_rb = int(g + (lum - g) * (1.0 - pull))
                    if r > target_rb:
                        r = target_rb
                    if b > target_rb:
                        b = target_rb
                    if bd == 1 and ex > 16:
                        a = max(0, min(255, int(255 * (1.0 - (ex - 14) / 52.0))))
                        r = int(r * 0.88)
                        g = int(g * 0.88)
                        b = int(b * 0.88)

        if a <= 12:
            continue

        k = i * 4
        rgba[k] = r
        rgba[k + 1] = g
        rgba[k + 2] = b
        rgba[k + 3] = a

        if a > 32:
            cx = i % w
            cy = i // w
            if cx < min_x:
                min_x = cx
            if cx > max_x:
                max_x = cx
            if cy < min_y:
                min_y = cy
            if cy > max_y:
                max_y = cy

    if max_x < min_x or max_y < min_y:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0)), {
            "fg_ratio": 0.0,
            "aspect": 1.0,
        }

    # Include 1px transparent padding around tight bbox before scaling
    x0 = max(0, min_x - 1)
    y0 = max(0, min_y - 1)
    x1 = min(w, max_x + 2)
    y1 = min(h, max_y + 2)

    full_rgba = Image.frombytes("RGBA", (w, h), bytes(rgba))
    cropped = full_rgba.crop((x0, y0, x1, y1))
    cw, ch = cropped.size

    # Scale cleanly to fit 90% of target square, preserving aspect ratio
    max_dim = int(round(target_size * 0.90))
    scale = min(max_dim / max(1, cw), max_dim / max(1, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    scaled = premultiplied_lanczos_resize(cropped, nw, nh)

    # Bottom-anchor at 95% height & center horizontally
    out = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    dx = (target_size - nw) // 2
    bottom_y = int(round(target_size * 0.95))
    dy = max(int(round(target_size * 0.03)), bottom_y - nh)
    if dy + nh > target_size:
        dy = target_size - nh
    out.paste(scaled, (dx, dy), scaled)

    return out, {
        "fg_ratio": total_fg / max(1, n),
        "aspect": cw / max(1, ch),
        "crop_w": cw,
        "crop_h": ch,
    }


def build_contact_sheet(
    sprites: Dict[str, Image.Image], ordered_keys: List[str], out_path: Path
) -> None:
    """Renders all 84 cutout sprites onto a dark dungeon stone grid for visual QA."""
    cols = 12
    rows = math.ceil(len(ordered_keys) / cols)
    cell_w = 136
    cell_h = 152
    pad = 12

    sheet = Image.new("RGB", (cols * cell_w + pad * 2, rows * cell_h + pad * 2), (16, 14, 18))
    draw = ImageDraw.Draw(sheet)

    for idx, key in enumerate(ordered_keys):
        r = idx // cols
        c = idx % cols
        ox = pad + c * cell_w
        oy = pad + r * cell_h

        # Dark dungeon stone checker tile behind sprite so any green/magenta fringe jumps out!
        tile_bg_a = (28, 25, 22)
        tile_bg_b = (22, 20, 18)
        for ty in range(0, 128, 16):
            for tx in range(0, 128, 16):
                col = tile_bg_a if ((tx // 16) + (ty // 16)) % 2 == 0 else tile_bg_b
                draw.rectangle([ox + 4 + tx, oy + 4 + ty, ox + 4 + tx + 15, oy + 4 + ty + 15], fill=col)
        draw.rectangle([ox + 3, oy + 3, ox + 132, oy + 132], outline=(62, 54, 44), width=1)

        spr = sprites[key]
        sx = ox + 4 + (128 - spr.width) // 2
        sy = oy + 4 + (128 - spr.height) // 2
        sheet.paste(spr, (sx, sy), spr)

        label = key.replace("miniboss_", "mb_").replace("boss_", "B_")
        if len(label) > 18:
            label = label[:17] + "."
        draw.text((ox + 5, oy + 136), label, fill=(224, 210, 180))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, format="PNG")


def encode_webp_atlas(
    keys: List[str],
    sprites: Dict[str, Image.Image],
    cell_size: int,
    atlas_cols: int,
    atlas_id: AtlasId,
    quality: int,
) -> Tuple[str, int, Tuple[int, int], Dict[str, Dict]]:
    atlas_rows = math.ceil(len(keys) / atlas_cols)
    atlas_w = atlas_cols * cell_size
    atlas_h = atlas_rows * cell_size
    atlas_img = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    rects: Dict[str, Dict] = {}

    for idx, key in enumerate(keys):
        r = idx // atlas_cols
        c = idx % atlas_cols
        x = c * cell_size
        y = r * cell_size
        spr = sprites[key]
        atlas_img.paste(spr, (x, y), spr)
        rects[key] = {
            "atlas": atlas_id,
            "x": x,
            "y": y,
            "w": cell_size,
            "h": cell_size,
        }

    buf = io.BytesIO()
    atlas_img.save(buf, format="WEBP", quality=quality, method=6)
    raw = buf.getvalue()
    data_url = "data:image/webp;base64," + base64.b64encode(raw).decode("ascii")
    return data_url, len(raw), (atlas_w, atlas_h), rects


def write_hd_sprites_ts(
    out_path: Path,
    atlas_urls: Dict[AtlasId, str],
    rects: Dict[str, Dict],
) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    lines: List[str] = [
        "/**",
        " * Generated by scripts/pack_hd_sprites.py — DO NOT HAND-EDIT.",
        " * Inline transparent WebP HD-2D 32-bit pixel sprite atlases for 《微光魔塔》 v5.",
        f" * Total sprites: {len(rects)} (18 Heroes + 54 Monsters + 12 NPCs).",
        " */",
        "",
        "export type HdAtlasId = 'heroes_bosses' | 'mobs_npcs';",
        "",
        "export interface HdSpriteRect {",
        "  atlas: HdAtlasId;",
        "  x: number;",
        "  y: number;",
        "  w: number;",
        "  h: number;",
        "}",
        "",
        "export const HD_ATLAS_DATA_URLS: Record<HdAtlasId, string> = {",
        f"  heroes_bosses: '{atlas_urls['heroes_bosses']}',",
        f"  mobs_npcs: '{atlas_urls['mobs_npcs']}',",
        "};",
        "",
        "export const HD_SPRITE_RECTS: Record<string, HdSpriteRect> = {",
    ]
    for key, rect in rects.items():
        lines.append(
            f"  '{key}': {{ atlas: '{rect['atlas']}', x: {rect['x']}, y: {rect['y']}, w: {rect['w']}, h: {rect['h']} }},"
        )
    lines.extend(
        [
            "};",
            "",
            "export const HD_SPRITES = HD_SPRITE_RECTS;",
            "export const HD_SPRITE_KEYS: readonly string[] = Object.keys(HD_SPRITE_RECTS);",
            f"export const HD_SPRITE_COUNT = {len(rects)};",
            "",
        ]
    )
    out_path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Pack v5 HD-2D sprite sheets into inline WebP atlases.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    parser.add_argument("--out-ts", type=Path, default=DEFAULT_OUT_TS)
    parser.add_argument("--contact-sheet", type=Path, default=DEFAULT_CONTACT_SHEET)
    parser.add_argument("--quality", type=int, default=86, help="WebP quality (default 86)")
    parser.add_argument(
        "--require-all",
        action="store_true",
        help="Fail if any of the 12 manifest sheets are missing on disk",
    )
    args = parser.parse_args()

    missing = [m["file"] for m in SHEET_MANIFEST if not (args.raw_dir / m["file"]).is_file()]
    if missing and args.require_all:
        print(f"ERROR: Missing {len(missing)} raw sheet(s) in {args.raw_dir}: {missing}", file=sys.stderr)
        return 1
    if missing:
        print(f"INFO: Packing {len(SHEET_MANIFEST) - len(missing)}/{len(SHEET_MANIFEST)} present sheets (deferred: {missing})")

    sprites: Dict[str, Image.Image] = {}
    ordered_keys: List[str] = []
    hb_keys: List[str] = []
    mn_keys: List[str] = []
    all_warnings: List[str] = []

    for spec in SHEET_MANIFEST:
        sheet_path = args.raw_dir / spec["file"]
        if not sheet_path.is_file():
            continue
        img = Image.open(sheet_path).convert("RGB")
        chroma: ChromaKind = spec["chroma"]
        cols: int = spec["cols"]
        rows: int = spec["rows"]
        size: int = spec["size"]
        keys: List[str] = spec["keys"]
        assert len(keys) == cols * rows, f"Manifest key count mismatch for {spec['file']}"

        bg = sample_sheet_bg(img, chroma)
        x_cuts, y_cuts, warns = find_grid_cuts(img, cols, rows, bg, chroma)
        for wmsg in warns:
            all_warnings.append(f"[{spec['file']}] {wmsg}")

        print(
            f"Slicing {spec['file']} ({img.size[0]}x{img.size[1]}, {cols}x{rows}, {chroma} bg={bg}) "
            f"x={x_cuts} y={y_cuts}"
        )

        idx = 0
        for r in range(rows):
            for c in range(cols):
                key = keys[idx]
                idx += 1
                cell = img.crop((x_cuts[c], y_cuts[r], x_cuts[c + 1], y_cuts[r + 1]))
                spr, stats = cutout_and_normalize_cell(cell, bg, chroma, size)
                if stats["fg_ratio"] < 0.02:
                    all_warnings.append(f"[{spec['file']}] {key} has very low foreground ({stats['fg_ratio']:.3f})!")
                elif stats["fg_ratio"] > 0.85:
                    all_warnings.append(f"[{spec['file']}] {key} has very high foreground ({stats['fg_ratio']:.3f}) - chroma fail?")
                sprites[key] = spr
                ordered_keys.append(key)
                if spec["atlas"] == "heroes_bosses":
                    hb_keys.append(key)
                else:
                    mn_keys.append(key)

    if args.require_all:
        assert len(ordered_keys) == 84, f"Expected 84 sprites, got {len(ordered_keys)}"

    # Build dark-stone visual QA contact sheet
    build_contact_sheet(sprites, ordered_keys, args.contact_sheet)
    print(f"Wrote QA contact sheet: {args.contact_sheet}")

    # Pack 2 compact transparent WebP atlases
    hb_url, hb_bytes, hb_dim, hb_rects = encode_webp_atlas(
        hb_keys, sprites, 128, 6, "heroes_bosses", args.quality
    )
    mn_url, mn_bytes, mn_dim, mn_rects = encode_webp_atlas(
        mn_keys, sprites, 96, 9, "mobs_npcs", args.quality
    )

    rects = {**hb_rects, **mn_rects}
    atlas_urls: Dict[AtlasId, str] = {
        "heroes_bosses": hb_url,
        "mobs_npcs": mn_url,
    }
    write_hd_sprites_ts(args.out_ts, atlas_urls, rects)

    total_kb = (hb_bytes + mn_bytes) / 1024.0
    print(
        f"Packed {len(ordered_keys)} HD-2D sprites into {args.out_ts}:\n"
        f"  - heroes_bosses ({len(hb_keys)} @ 128x128, {hb_dim[0]}x{hb_dim[1]}): {hb_bytes/1024:.1f} KB WebP\n"
        f"  - mobs_npcs     ({len(mn_keys)} @  96x96, {mn_dim[0]}x{mn_dim[1]}): {mn_bytes/1024:.1f} KB WebP\n"
        f"  - TOTAL WebP payload: {total_kb:.1f} KB (base64 TS ~{total_kb*1.34:.1f} KB)"
    )
    if all_warnings:
        print("WARNINGS:")
        for w in all_warnings:
            print("  !", w)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
