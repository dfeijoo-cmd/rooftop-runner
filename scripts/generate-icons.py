#!/usr/bin/env python3
"""Generate custom launcher icons for Rooftop Surfers Kaka's edition.

Uses 2x supersampled procedural vector rendering (Pillow) to produce:
- assets/icon-background.png (1024x1024)
- assets/icon-foreground.png (1024x1024, transparent, content strictly inside central 64% safe zone)
- assets/icon-master.png (1024x1024, full-bleed composite)
- public/favicon.png (512x512, rounded-square icon)
- android/app/src/main/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/
    - ic_launcher.png (48, 72, 96, 144, 192)
    - ic_launcher_round.png (48, 72, 96, 144, 192)
    - ic_launcher_foreground.png (108, 162, 216, 324, 432)
    - ic_launcher_background.png (108, 162, 216, 324, 432)
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Iterable

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "assets"
PUBLIC_DIR = ROOT / "public"
ANDROID_RES_DIR = ROOT / "android" / "app" / "src" / "main" / "res"

BASE_SIZE = 1024
SCALE = 2  # Render at 2048x2048 for crisp LANCZOS anti-aliasing
S = BASE_SIZE * SCALE

# Safe zone for Android Adaptive Icons (central 64% diameter)
SAFE_RATIO = 0.64
SAFE_HALF = (BASE_SIZE * SAFE_RATIO) / 2.0  # 327.68 px from center at 1024x1024

MIPMAP_LAUNCHER_SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

MIPMAP_ADAPTIVE_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/freefont/FreeSansBoldOblique.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
]


def load_font(size: int, italic: bool = True) -> ImageFont.FreeTypeFont:
    ordered = FONT_CANDIDATES if italic else [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]
    for path in ordered:
        if Path(path).exists():
            return ImageFont.truetype(path, size=size)
    raise FileNotFoundError("No bold TrueType font found on system")


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_color(c1: tuple[int, ...], c2: tuple[int, ...], t: float) -> tuple[int, ...]:
    t = max(0.0, min(1.0, t))
    return tuple(int(round(lerp(a, b, t))) for a, b in zip(c1, c2))


def cubic_bezier(
    p0: tuple[float, float],
    p1: tuple[float, float],
    p2: tuple[float, float],
    p3: tuple[float, float],
    steps: int = 24,
) -> list[tuple[float, float]]:
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def smooth_closed_catmull(pts: list[tuple[float, float]], segs: int = 10) -> list[tuple[float, float]]:
    """Smooth a closed polygon with Catmull-Rom spline interpolation."""
    n = len(pts)
    out: list[tuple[float, float]] = []
    for i in range(n):
        p0 = pts[(i - 1) % n]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n]
        for j in range(segs):
            t = j / segs
            t2 = t * t
            t3 = t2 * t
            x = 0.5 * (
                (2 * p1[0])
                + (-p0[0] + p2[0]) * t
                + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
            )
            y = 0.5 * (
                (2 * p1[1])
                + (-p0[1] + p2[1]) * t
                + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
            )
            out.append((x, y))
    return out


def sc(pts: Iterable[tuple[float, float]]) -> list[tuple[float, float]]:
    """Scale normalized 1024-space coordinates to supersampled S-space."""
    return [(x * SCALE, y * SCALE) for x, y in pts]


def radial_glow(
    size: int,
    center: tuple[float, float],
    radius: float,
    color: tuple[int, int, int],
    max_alpha: int,
    falloff: float = 2.0,
) -> Image.Image:
    """Create a smooth radial glow RGBA image."""
    grid = 256
    gx_scale = size / grid
    cx, cy = center[0] / gx_scale, center[1] / gx_scale
    rad = radius / gx_scale
    img = Image.new("RGBA", (grid, grid), (0, 0, 0, 0))
    px = img.load()
    r_c, g_c, b_c = color
    for y in range(grid):
        dy = y - cy
        dy2 = dy * dy
        for x in range(grid):
            dx = x - cx
            dist = math.sqrt(dx * dx + dy2) / rad
            if dist < 1.0:
                a = int(max_alpha * ((1.0 - dist) ** falloff))
                if a > 0:
                    px[x, y] = (r_c, g_c, b_c, a)
    return img.resize((size, size), Image.Resampling.BICUBIC)


def draw_outlined_capsule_limb(
    d: ImageDraw.ImageDraw,
    pts: list[tuple[float, float]],
    width: float,
    fill: tuple[int, ...],
    outline: tuple[int, ...] = (6, 10, 24, 255),
    outline_w: float = 6.0,
) -> None:
    """Draw a smooth rounded limb polyline with crisp outer contour."""
    spts = sc(pts)
    outer_w = int((width + outline_w * 2) * SCALE)
    inner_w = int(width * SCALE)
    d.line(spts, fill=outline, width=outer_w, joint="curve")
    for px, py in spts:
        r = outer_w / 2.0
        d.ellipse([px - r, py - r, px + r, py + r], fill=outline)
    d.line(spts, fill=fill, width=inner_w, joint="curve")
    for px, py in spts:
        r = inner_w / 2.0
        d.ellipse([px - r, py - r, px + r, py + r], fill=fill)


def build_background() -> Image.Image:
    """Render cinematic Barça blaugrana gradient + skyline + golden glow (S x S)."""
    grid = 256
    grad = Image.new("RGBA", (grid, grid))
    px = grad.load()

    blue_deep = (0, 58, 117)      # #003a75 (requested)
    blue_mid = (14, 44, 112)      # deep royal blaugrana transition
    purple_mid = (74, 18, 92)     # rich violet-plum transition
    grana = (158, 0, 63)          # #9e003f (requested)
    grana_dark = (100, 0, 42)     # cinematic corner depth

    for y in range(grid):
        ny = y / (grid - 1)
        for x in range(grid):
            nx = x / (grid - 1)
            t = 0.56 * nx + 0.44 * ny
            if t < 0.36:
                c = lerp_color(blue_deep, blue_mid, t / 0.36)
            elif t < 0.62:
                c = lerp_color(blue_mid, purple_mid, (t - 0.36) / 0.26)
            elif t < 0.88:
                c = lerp_color(purple_mid, grana, (t - 0.62) / 0.26)
            else:
                c = lerp_color(grana, grana_dark, (t - 0.88) / 0.12)

            vx = (nx - 0.5) * 2.0
            vy = (ny - 0.45) * 2.0
            vd = math.sqrt(vx * vx + vy * vy)
            dark = max(0.0, min(0.36, (vd - 0.64) * 0.44))
            c = (
                int(c[0] * (1.0 - dark)),
                int(c[1] * (1.0 - dark)),
                int(c[2] * (1.0 - dark)),
                255,
            )
            px[x, y] = c

    bg = grad.resize((S, S), Image.Resampling.BICUBIC)

    # Diagonal blaugrana kinetic sheen bands
    stripes = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stripes)
    stripe_defs = [
        ((-120, 620), (360, -80), 96, (0, 128, 255, 24)),
        ((40, 860), (620, -60), 70, (255, 42, 102, 22)),
        ((260, 1060), (960, -40), 110, (0, 108, 212, 20)),
        ((520, 1140), (1160, 200), 82, (220, 0, 84, 24)),
    ]
    for p1, p2, w, col in stripe_defs:
        sd.line(sc([p1, p2]), fill=col, width=w * SCALE)
    stripes = stripes.filter(ImageFilter.GaussianBlur(radius=8 * SCALE))
    bg = Image.alpha_composite(bg, stripes)

    # Golden central radial glow (warm amber bloom + bright champagne core)
    bg = Image.alpha_composite(bg, radial_glow(S, (512 * SCALE, 445 * SCALE), 480 * SCALE, (245, 158, 11), 138, 2.1))
    bg = Image.alpha_composite(bg, radial_glow(S, (512 * SCALE, 435 * SCALE), 300 * SCALE, (255, 224, 90), 180, 1.8))
    bg = Image.alpha_composite(bg, radial_glow(S, (512 * SCALE, 425 * SCALE), 165 * SCALE, (255, 248, 200), 130, 2.0))

    # Subtle spark specks in upper sky
    specks = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    spd = ImageDraw.Draw(specks)
    stars = [
        (160, 150, 3.0, 130), (275, 115, 2.2, 110), (745, 130, 3.2, 145),
        (855, 205, 2.5, 120), (130, 310, 2.4, 100), (885, 360, 3.0, 135),
        (355, 205, 2.8, 120), (675, 210, 2.6, 130), (210, 445, 2.0, 95),
        (815, 470, 2.2, 100), (470, 140, 2.0, 90), (610, 125, 2.2, 105),
    ]
    for sx, sy, sr, sa in stars:
        spd.ellipse(
            [(sx - sr) * SCALE, (sy - sr) * SCALE, (sx + sr) * SCALE, (sy + sr) * SCALE],
            fill=(255, 238, 175, sa),
        )
    bg = Image.alpha_composite(bg, specks)

    # Distant hazy city skyline
    far_city = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    fcd = ImageDraw.Draw(far_city)
    far_buildings = [
        (0, 690, 95), (85, 635, 165), (155, 675, 225), (210, 585, 290),
        (285, 645, 360), (345, 600, 415), (410, 630, 480), (475, 575, 550),
        (545, 620, 620), (615, 595, 685), (680, 640, 750), (745, 575, 825),
        (820, 635, 895), (890, 670, 955), (945, 615, 1024),
    ]
    for x0, y0, x1 in far_buildings:
        fcd.rectangle([x0 * SCALE, y0 * SCALE, x1 * SCALE, S], fill=(16, 18, 46, 150))
    bg = Image.alpha_composite(bg, far_city)
    bg = Image.alpha_composite(
        bg,
        radial_glow(S, (512 * SCALE, 750 * SCALE), 430 * SCALE, (255, 170, 40), 78, 1.9),
    )

    # Near dark skyscraper silhouettes
    near_city = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ncd = ImageDraw.Draw(near_city)
    near_buildings = [
        (0, 745, 78, False), (68, 690, 146, True), (140, 735, 206, False),
        (198, 650, 272, True), (264, 710, 332, False), (322, 685, 398, False),
        (392, 730, 472, False), (466, 695, 558, True), (550, 725, 628, False),
        (620, 675, 696, True), (688, 718, 758, False), (750, 655, 826, True),
        (818, 705, 892, False), (884, 685, 954, False), (946, 730, 1024, False),
    ]
    for x0, y0, x1, has_spire in near_buildings:
        ncd.rectangle([x0 * SCALE, y0 * SCALE, x1 * SCALE, S], fill=(7, 11, 28, 228))
        if has_spire:
            mx = (x0 + x1) / 2.0
            ncd.rectangle([(mx - 3) * SCALE, (y0 - 34) * SCALE, (mx + 3) * SCALE, y0 * SCALE], fill=(7, 11, 28, 228))
            ncd.ellipse([(mx - 4) * SCALE, (y0 - 40) * SCALE, (mx + 4) * SCALE, (y0 - 32) * SCALE], fill=(255, 92, 120, 185))
        col_count = max(2, int((x1 - x0) / 18))
        for r in range(6):
            wy = y0 + 18 + r * 24
            if wy > 960:
                break
            for c_idx in range(col_count):
                if ((x0 + r * 17 + c_idx * 31) % 7) in (0, 2):
                    wx = x0 + 10 + c_idx * 16
                    if wx + 7 < x1 - 5:
                        wcol = (255, 214, 102, 78) if (r + c_idx) % 3 else (96, 195, 255, 64)
                        ncd.rectangle(
                            [wx * SCALE, wy * SCALE, (wx + 7) * SCALE, (wy + 11) * SCALE],
                            fill=wcol,
                        )
    bg = Image.alpha_composite(bg, near_city)

    # Bottom depth gradient
    bottom_fade = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bfd = ImageDraw.Draw(bottom_fade)
    for y_step in range(735, 1024, 2):
        alpha = int(lerp(0, 150, (y_step - 735) / 289.0))
        bfd.rectangle([0, y_step * SCALE, S, (y_step + 2) * SCALE], fill=(5, 8, 22, alpha))
    bg = Image.alpha_composite(bg, bottom_fade)

    return bg


def draw_soccer_ball(layer: Image.Image, cx: float, cy: float, r: float) -> None:
    """Draw a radiant golden-ivory soccer ball emblem behind the runner."""
    C_OUTLINE = (7, 11, 26, 255)

    # Warm golden energy aura behind ball
    layer.alpha_composite(radial_glow(S, (cx * SCALE, cy * SCALE), r * 2.2 * SCALE, (255, 210, 56), 175, 1.9))

    ball_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(ball_mask).ellipse(
        [(cx - r + 2) * SCALE, (cy - r + 2) * SCALE, (cx + r - 2) * SCALE, (cy + r - 2) * SCALE],
        fill=255,
    )
    ball_fx = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bd = ImageDraw.Draw(ball_fx)
    bd.ellipse(
        [(cx - r) * SCALE, (cy - r) * SCALE, (cx + r) * SCALE, (cy + r) * SCALE],
        fill=(255, 246, 200, 255),
    )
    # Rich amber shading crescent bottom-right
    bd.ellipse(
        [(cx - r * 0.42) * SCALE, (cy - r * 0.36) * SCALE, (cx + r * 1.48) * SCALE, (cy + r * 1.50) * SCALE],
        fill=(228, 148, 16, 138),
    )

    def poly_pent(px: float, py: float, pr: float, rot: float = -0.35) -> list[tuple[float, float]]:
        return [
            ((px + pr * math.cos(rot + i * 2 * math.pi / 5)) * SCALE,
             (py + pr * math.sin(rot + i * 2 * math.pi / 5)) * SCALE)
            for i in range(5)
        ]

    rot0 = -0.45
    cp = poly_pent(cx - r * 0.05, cy - r * 0.03, r * 0.35, rot=rot0)
    bd.polygon(cp, fill=(14, 24, 52, 255))
    for i in range(5):
        ang = rot0 + i * 2 * math.pi / 5
        vx, vy = cp[i]
        ox = (cx - r * 0.05 + r * 1.05 * math.cos(ang)) * SCALE
        oy = (cy - r * 0.03 + r * 1.05 * math.sin(ang)) * SCALE
        bd.line([(vx, vy), (ox, oy)], fill=(14, 24, 52, 255), width=int(4.2 * SCALE))
        px = cx - r * 0.05 + r * 0.94 * math.cos(ang)
        py = cy - r * 0.03 + r * 0.94 * math.sin(ang)
        bd.polygon(poly_pent(px, py, r * 0.29, rot=ang + math.pi), fill=(14, 24, 52, 255))

    # Crisp white-gold highlight reflection top-left
    bd.ellipse(
        [(cx - r * 0.68) * SCALE, (cy - r * 0.66) * SCALE, (cx - r * 0.14) * SCALE, (cy - r * 0.26) * SCALE],
        fill=(255, 255, 255, 225),
    )

    masked = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    masked.paste(ball_fx, (0, 0), ball_mask)
    layer.alpha_composite(masked)
    ImageDraw.Draw(layer).ellipse(
        [(cx - r) * SCALE, (cy - r) * SCALE, (cx + r) * SCALE, (cy + r) * SCALE],
        outline=C_OUTLINE,
        width=int(6 * SCALE),
    )


def draw_energy_burst(layer: Image.Image, cx: float, cy: float) -> None:
    """Draw dynamic golden starburst rays and sharp tapered kinetic swoosh arcs."""
    fx = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(fx)

    # Sharp golden burst rays strictly inside safe zone
    ray_specs = [
        (-152, 182, 5.5, (255, 220, 82, 210)),
        (-122, 206, 8.5, (255, 240, 140, 235)),
        (-92, 198, 5.5, (255, 198, 48, 205)),
        (-54, 212, 8.0, (255, 236, 122, 225)),
        (-22, 196, 6.0, (255, 205, 52, 210)),
        (10, 186, 5.0, (255, 230, 112, 190)),
        (-174, 152, 4.5, (255, 186, 48, 175)),
    ]
    for deg, length, half_w_deg, col in ray_specs:
        rad = math.radians(deg)
        hw = math.radians(half_w_deg)
        p_tip = (cx + length * math.cos(rad), cy + length * math.sin(rad))
        p_l = (cx + 28 * math.cos(rad - hw), cy + 28 * math.sin(rad - hw))
        p_r = (cx + 28 * math.cos(rad + hw), cy + 28 * math.sin(rad + hw))
        d.polygon(sc([p_l, p_tip, p_r]), fill=col)

    # Tapered golden comet arc sweeping behind runner (pointed at both ends!)
    outer_arc = cubic_bezier((274, 524), (312, 344), (470, 244), (668, 286), steps=30)
    inner_arc = cubic_bezier((668, 286), (484, 266), (344, 366), (274, 524), steps=30)
    d.polygon(sc(outer_arc + inner_arc), fill=(255, 210, 62, 230))

    # Bright ivory-gold inner streak
    s_out = cubic_bezier((296, 496), (336, 356), (478, 264), (648, 290), steps=26)
    s_in = cubic_bezier((648, 290), (490, 278), (356, 368), (296, 496), steps=26)
    d.polygon(sc(s_out + s_in), fill=(255, 250, 218, 238))

    # Secondary Barça red-crimson speed slash above
    r_out = cubic_bezier((288, 464), (328, 314), (464, 236), (620, 254), steps=26)
    r_in = cubic_bezier((620, 254), (472, 254), (346, 330), (288, 464), steps=26)
    d.polygon(sc(r_out + r_in), fill=(255, 58, 96, 208))

    layer.alpha_composite(fx)


def draw_train_car(layer: Image.Image) -> None:
    """Draw unmistakable sleek stylized urban train car angled diagonally."""
    d = ImageDraw.Draw(layer)
    C_OUT = (6, 10, 24, 255)

    # Slightly deeper/taller subway car body so it unmistakably reads as a TRAIN (not a board)
    roof_top = [(240, 560), (636, 478), (762, 508), (326, 598)]
    side_body = [(326, 598), (762, 508), (776, 592), (336, 668)]
    nose_face = [(240, 560), (326, 598), (336, 668), (252, 628)]

    # Warm golden rim glow beneath train edge
    glow_line = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow_line).line(sc([(260, 636), (768, 592)]), fill=(255, 198, 48, 125), width=int(24 * SCALE))
    glow_line = glow_line.filter(ImageFilter.GaussianBlur(radius=9 * SCALE))
    layer.alpha_composite(glow_line)

    # Metallic side hull (deep slate blue steel)
    d.polygon(sc(side_body), fill=(28, 42, 72, 255))

    # Brushed steel lower skirt
    skirt = [(332, 646), (772, 566), (776, 592), (336, 668)]
    d.polygon(sc(skirt), fill=(18, 26, 48, 255))

    # Barça blaugrana racing stripes along upper-mid flank
    stripe_blue = [(328, 608), (764, 518), (766, 530), (329, 619)]
    stripe_red = [(329, 619), (766, 530), (768, 541), (331, 629)]
    d.polygon(sc(stripe_blue), fill=(0, 102, 204, 255))
    d.polygon(sc(stripe_red), fill=(224, 26, 68, 255))

    # Crisp dark glowing passenger windows along side (KEY visual cue for a TRAIN!)
    for idx in range(4):
        t0 = 0.09 + idx * 0.22
        t1 = t0 + 0.165
        p_tl = (lerp(331, 768, t0), lerp(632, 543, t0))
        p_tr = (lerp(331, 768, t1), lerp(632, 543, t1))
        p_br = (lerp(334, 772, t1), lerp(652, 563, t1))
        p_bl = (lerp(334, 772, t0), lerp(652, 563, t0))
        d.polygon(sc([p_tl, p_tr, p_br, p_bl]), fill=(10, 16, 32, 255), outline=C_OUT)
        # Soft cyan-gold interior window light reflection
        g_tl = (lerp(p_tl[0], p_tr[0], 0.12), lerp(p_tl[1], p_bl[1], 0.18))
        g_tr = (lerp(p_tl[0], p_tr[0], 0.88), lerp(p_tr[1], p_br[1], 0.18))
        g_br = (lerp(p_bl[0], p_br[0], 0.88), lerp(p_tr[1], p_br[1], 0.84))
        g_bl = (lerp(p_bl[0], p_br[0], 0.12), lerp(p_tl[1], p_bl[1], 0.84))
        wcol = (118, 224, 255, 255) if idx % 2 == 0 else (255, 224, 112, 255)
        d.polygon(sc([g_tl, g_tr, g_br, g_bl]), fill=wcol)

    # Aerodynamic left front nose with bright windshield & twin headlights
    d.polygon(sc(nose_face), fill=(22, 34, 62, 255))
    # Windshield
    d.polygon(sc([(250, 578), (314, 606), (319, 629), (255, 600)]), fill=(10, 16, 32, 255))
    d.polygon(sc([(255, 583), (309, 607), (313, 622), (259, 597)]), fill=(80, 208, 255, 245))
    d.polygon(sc([(259, 585), (282, 595), (284, 604), (261, 594)]), fill=(228, 250, 255, 235))
    # Bright glowing gold headlights on nose
    d.ellipse([(256) * SCALE, (609) * SCALE, (274) * SCALE, (626) * SCALE], fill=(255, 248, 196, 255), outline=C_OUT, width=int(2.5 * SCALE))
    d.ellipse([(302) * SCALE, (631) * SCALE, (320) * SCALE, (648) * SCALE], fill=(255, 248, 196, 255), outline=C_OUT, width=int(2.5 * SCALE))

    # Brushed metallic silver roof surface
    d.polygon(sc(roof_top), fill=(156, 180, 210, 255))
    roof_sheen = [(274, 566), (644, 488), (710, 502), (312, 584)]
    d.polygon(sc(roof_sheen), fill=(228, 240, 252, 242))

    # Crisp dark roof ribs
    for t in (0.20, 0.40, 0.60, 0.80):
        p_top = (lerp(240, 636, t), lerp(560, 478, t))
        p_bot = (lerp(326, 762, t), lerp(598, 508, t))
        d.line(sc([p_top, p_bot]), fill=(52, 72, 102, 180), width=int(3.0 * SCALE))

    # Raised metallic AC pod on roof right
    ac_side = [(526, 519), (628, 498), (630, 510), (528, 531)]
    ac_top = [(492, 508), (592, 487), (628, 498), (526, 519)]
    d.polygon(sc(ac_side), fill=(52, 70, 98, 255), outline=C_OUT)
    d.polygon(sc(ac_top), fill=(214, 228, 244, 255), outline=C_OUT)

    # Thick cohesive outer contour around entire train
    outer = [(240, 560), (636, 478), (762, 508), (776, 592), (336, 668), (252, 628)]
    d.line(sc(outer + [outer[0]]), fill=C_OUT, width=int(6.2 * SCALE), joint="curve")
    d.line(sc([(240, 560), (326, 598), (762, 508)]), fill=C_OUT, width=int(4.5 * SCALE), joint="curve")
    d.line(sc([(326, 598), (336, 668)]), fill=C_OUT, width=int(4.5 * SCALE))

    # Golden friction/jump sparks trailing behind takeoff point
    spark_pts = [
        ((384, 548), (336, 562), 5.0),
        ((422, 538), (368, 556), 3.6),
        ((466, 532), (420, 548), 3.0),
    ]
    for p1, p2, w in spark_pts:
        d.line(sc([p1, p2]), fill=(255, 228, 96, 255), width=int(w * SCALE))
    for sx, sy, sr in [(328, 564, 4.5), (358, 538, 3.8), (412, 550, 3.4)]:
        d.ellipse([(sx - sr) * SCALE, (sy - sr) * SCALE, (sx + sr) * SCALE, (sy + sr) * SCALE], fill=(255, 248, 204, 255))


def draw_runner(layer: Image.Image) -> None:
    """Draw sleek heroic parkour runner in red hoodie leaping cleanly above the train roof."""
    d = ImageDraw.Draw(layer)
    C_OUT = (6, 10, 24, 255)
    C_HOODIE = (228, 24, 54, 255)
    C_HOODIE_HI = (255, 92, 102, 255)
    C_HOODIE_SH = (146, 12, 40, 255)
    C_PANTS = (15, 26, 54, 255)
    C_PANTS_HI = (54, 88, 148, 255)
    C_SKIN = (242, 194, 152, 255)
    C_SHOE_W = (250, 251, 255, 255)
    C_SHOE_G = (255, 212, 64, 255)

    def draw_outlined_smooth(pts: list[tuple[float, float]], fill: tuple[int, ...], stroke_w: float = 5.5) -> None:
        spts = sc(smooth_closed_catmull(pts, segs=8))
        d.line(spts + [spts[0]], fill=C_OUT, width=int(stroke_w * 2 * SCALE), joint="curve")
        d.polygon(spts, fill=fill)

    # Soft shadow cast onto train roof directly underneath the airborne runner
    sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse(sc([(386, 514), (566, 548)]), fill=(6, 10, 26, 130))
    sh = sh.filter(ImageFilter.GaussianBlur(radius=7 * SCALE))
    layer.alpha_composite(sh)

    # --- Back arm (swept dynamically back-left for speed) ---
    draw_outlined_capsule_limb(d, [(482, 344), (446, 326), (402, 336)], 28, C_HOODIE_SH, C_OUT, 5.2)
    d.ellipse([386 * SCALE, 322 * SCALE, 412 * SCALE, 348 * SCALE], fill=C_SKIN, outline=C_OUT, width=int(4.5 * SCALE))

    # --- Back leg (powerfully extended pushing off diagonally behind) ---
    draw_outlined_capsule_limb(d, [(474, 412), (434, 456), (382, 492)], 34, C_PANTS, C_OUT, 5.4)
    # Back sneaker
    back_shoe = [(356, 480), (388, 490), (392, 514), (350, 524), (340, 506)]
    draw_outlined_smooth(back_shoe, C_SHOE_W, stroke_w=4.8)
    d.line(sc([(344, 512), (388, 506)]), fill=C_SHOE_G, width=int(7.5 * SCALE))
    d.line(sc([(356, 498), (384, 500)]), fill=C_HOODIE, width=int(5.0 * SCALE))

    # --- Front leg (tucked high in heroic parkour vault leap) ---
    draw_outlined_capsule_limb(d, [(498, 404), (562, 414), (562, 472)], 34, C_PANTS, C_OUT, 5.4)
    d.line(sc([(508, 400), (558, 408)]), fill=C_PANTS_HI, width=int(5 * SCALE))
    # Front sneaker
    front_shoe = [(544, 464), (586, 464), (618, 476), (616, 494), (546, 492)]
    draw_outlined_smooth(front_shoe, C_SHOE_W, stroke_w=4.8)
    d.line(sc([(548, 488), (614, 488)]), fill=C_SHOE_G, width=int(7.5 * SCALE))
    d.line(sc([(560, 476), (598, 480)]), fill=C_HOODIE, width=int(5.0 * SCALE))

    # --- Flowing athletic red hoodie torso ---
    torso = [
        (456, 398),
        (472, 344),
        (514, 314),
        (548, 336),
        (546, 386),
        (512, 424),
        (468, 424),
    ]
    draw_outlined_smooth(torso, C_HOODIE, stroke_w=5.6)

    # Smooth inner shadow crescent & bright back/shoulder rim highlight
    shade = [(460, 404), (470, 366), (496, 366), (498, 418), (472, 420)]
    d.polygon(sc(smooth_closed_catmull(shade, segs=6)), fill=C_HOODIE_SH)
    d.line(sc([(468, 368), (484, 332), (518, 318)]), fill=C_HOODIE_HI, width=int(6 * SCALE))
    # Subtle golden trim accent on chest
    d.line(sc([(524, 346), (538, 372)]), fill=(255, 224, 90, 225), width=int(4.5 * SCALE))

    # --- Head & aerodynamic flowing hood ---
    head_cx, head_cy, head_r = 548, 294, 32
    d.ellipse(
        [(head_cx - head_r) * SCALE, (head_cy - head_r) * SCALE, (head_cx + head_r) * SCALE, (head_cy + head_r) * SCALE],
        fill=C_SKIN,
        outline=C_OUT,
        width=int(5.6 * SCALE),
    )
    # Dark sporty hair peaking cleanly inside hood
    d.polygon(sc([(536, 266), (572, 272), (582, 288), (562, 286), (546, 298)]), fill=(18, 20, 36, 255))
    # Sweeping red hood
    hood = [
        (462, 316),
        (488, 270),
        (534, 254),
        (566, 268),
        (538, 282),
        (526, 306),
        (532, 328),
        (494, 336),
        (448, 338),
    ]
    draw_outlined_smooth(hood, C_HOODIE, stroke_w=5.2)
    d.line(sc([(488, 278), (526, 261), (554, 268)]), fill=C_HOODIE_HI, width=int(5.2 * SCALE))

    # --- Front arm (reaching dynamically forward-right, CLEAR of soccer ball!) ---
    draw_outlined_capsule_limb(d, [(522, 348), (568, 372), (618, 356)], 28, C_HOODIE, C_OUT, 5.2)
    d.line(sc([(532, 344), (568, 366), (610, 352)]), fill=C_HOODIE_HI, width=int(4.2 * SCALE))
    d.ellipse([606 * SCALE, 342 * SCALE, 634 * SCALE, 370 * SCALE], fill=C_SKIN, outline=C_OUT, width=int(4.5 * SCALE))


def draw_kakas_emblem(layer: Image.Image) -> None:
    """Draw bold bottom emblem badge with crisp gold-gradient 'KAKA'S' text."""
    badge = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bd = ImageDraw.Draw(badge)

    cx, cy = 512, 696
    # Wider clean plate so K and S have crisp breathing room inside the gold border
    plate_outer = [
        (264, 640), (760, 640), (736, 744), (512, 770), (288, 744),
    ]
    shadow_plate = [(x, y + 8) for x, y in plate_outer]
    bd.polygon(sc(shadow_plate), fill=(4, 6, 18, 210))

    # Outer dark contour + metallic gold border
    bd.line(sc(plate_outer + [plate_outer[0]]), fill=(6, 10, 24, 255), width=int(18 * SCALE), joint="curve")
    bd.polygon(sc(plate_outer), fill=(255, 206, 56, 255))

    # Inner deep obsidian-navy plate
    plate_inner = [
        (280, 651), (744, 651), (722, 733), (512, 757), (302, 733),
    ]
    bd.polygon(sc(plate_inner), fill=(8, 14, 34, 255))

    # Subtle diagonal Barça blue & grana accent slashes on far corners only
    bd.polygon(sc([(280, 651), (318, 651), (308, 734), (302, 733)]), fill=(0, 88, 182, 200))
    bd.polygon(sc([(744, 651), (706, 651), (716, 734), (722, 733)]), fill=(192, 14, 72, 200))

    layer.alpha_composite(badge)

    # Bold "KAKA'S" text with clean metallic gold-yellow vertical gradient + thick dark stroke
    text = "KAKA'S"
    font = load_font(size=98 * SCALE, italic=True)

    tmp = Image.new("RGBA", (1, 1))
    td = ImageDraw.Draw(tmp)
    bbox = td.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = int(cx * SCALE - tw / 2 - bbox[0])
    ty = int((cy - 2) * SCALE - th / 2 - bbox[1])

    # Layer 1: hard dark 3D extrusion
    text_shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    tsd = ImageDraw.Draw(text_shadow)
    for dy in (9, 5, 2):
        tsd.text((tx, ty + dy * SCALE), text, font=font, fill=(5, 8, 22, 255), stroke_width=int(9 * SCALE), stroke_fill=(5, 8, 22, 255))
    layer.alpha_composite(text_shadow)

    # Layer 2: thick dark contour outline
    text_outline = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(text_outline).text(
        (tx, ty),
        text,
        font=font,
        fill=(7, 11, 26, 255),
        stroke_width=int(8 * SCALE),
        stroke_fill=(7, 11, 26, 255),
    )
    layer.alpha_composite(text_outline)

    # Layer 3: rich continuous gold-yellow vertical gradient inside glyphs
    text_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(text_mask).text((tx, ty), text, font=font, fill=255)

    grad_img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad_img)
    y_top = ty + bbox[1]
    y_bot = ty + bbox[3]
    span = max(1, y_bot - y_top)
    c_top = (255, 252, 206)     # radiant champagne highlight
    c_mid1 = (255, 224, 64)     # vibrant golden yellow
    c_mid2 = (245, 162, 8)      # rich amber gold
    c_bot = (192, 92, 0)        # deep warm bronze
    for y in range(y_top, y_bot + 1, 2):
        t = (y - y_top) / span
        if t < 0.38:
            col = lerp_color(c_top, c_mid1, t / 0.38)
        elif t < 0.74:
            col = lerp_color(c_mid1, c_mid2, (t - 0.38) / 0.36)
        else:
            col = lerp_color(c_mid2, c_bot, (t - 0.74) / 0.26)
        gd.rectangle([0, y, S, y + 2], fill=col + (255,))

    gold_text = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gold_text.paste(grad_img, (0, 0), text_mask)
    layer.alpha_composite(gold_text)


def build_foreground() -> Image.Image:
    """Render transparent foreground strictly inside the central 64% Adaptive Icon safe zone."""
    fg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    # Back-to-front order: energy burst -> golden soccer ball behind runner -> train car -> leaping runner -> emblem
    draw_energy_burst(fg, 512, 420)
    draw_soccer_ball(fg, 338, 306, 50)
    draw_train_car(fg)
    draw_runner(fg)
    draw_kakas_emblem(fg)
    return fg


def clamp_or_verify_safe_zone(fg_1024: Image.Image) -> Image.Image:
    """Ensure every visible pixel (alpha > 8) lies inside the central 64% safe circle."""
    alpha = fg_1024.split()[3]
    px = alpha.load()
    cx = cy = BASE_SIZE / 2.0
    max_dist = 0.0
    for y in range(BASE_SIZE):
        dy = y + 0.5 - cy
        dy2 = dy * dy
        for x in range(BASE_SIZE):
            if px[x, y] > 8:
                dx = x + 0.5 - cx
                dist = math.sqrt(dx * dx + dy2)
                if dist > max_dist:
                    max_dist = dist

    ratio = (max_dist * 2.0) / BASE_SIZE
    print(f"Foreground bounding diameter ratio: {ratio:.3f} (target <= {SAFE_RATIO:.3f})")

    if max_dist > SAFE_HALF:
        target_r = BASE_SIZE * 0.3125
        scale_factor = target_r / max_dist
        new_sz = int(round(BASE_SIZE * scale_factor))
        resized = fg_1024.resize((new_sz, new_sz), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (BASE_SIZE, BASE_SIZE), (0, 0, 0, 0))
        off = (BASE_SIZE - new_sz) // 2
        canvas.paste(resized, (off, off), resized)
        print(f"Scaled foreground by {scale_factor:.3f}x to fit strictly inside 64% safe zone.")
        return canvas
    return fg_1024


def apply_mask_with_rim(
    img: Image.Image,
    mask_type: str,
    size: int,
) -> Image.Image:
    """Apply rounded-square or circular mask with crisp thin golden rim."""
    hi = size * 4
    base = img.resize((hi, hi), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (hi, hi), 0)
    md = ImageDraw.Draw(mask)

    if mask_type == "round":
        md.ellipse([0, 0, hi - 1, hi - 1], fill=255)
    elif mask_type == "rounded":
        radius = int(hi * 0.21)
        md.rounded_rectangle([0, 0, hi - 1, hi - 1], radius=radius, fill=255)
    else:
        return base.resize((size, size), Image.Resampling.LANCZOS)

    out = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    out.paste(base, (0, 0), mask)

    rim = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim)
    rim_w = max(2, int(hi * 0.016))
    if mask_type == "round":
        rd.ellipse(
            [rim_w // 2, rim_w // 2, hi - rim_w // 2 - 1, hi - rim_w // 2 - 1],
            outline=(255, 222, 110, 110),
            width=rim_w,
        )
    elif mask_type == "rounded":
        radius = int(hi * 0.21)
        rd.rounded_rectangle(
            [rim_w // 2, rim_w // 2, hi - rim_w // 2 - 1, hi - rim_w // 2 - 1],
            radius=radius,
            outline=(255, 222, 110, 105),
            width=rim_w,
        )
    out = Image.alpha_composite(out, rim)
    return out.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

    print("Rendering background (2048x2048 supersampled)...")
    bg_hi = build_background()
    print("Rendering foreground (2048x2048 supersampled)...")
    fg_hi = build_foreground()

    bg_1024 = bg_hi.resize((BASE_SIZE, BASE_SIZE), Image.Resampling.LANCZOS)
    fg_1024 = fg_hi.resize((BASE_SIZE, BASE_SIZE), Image.Resampling.LANCZOS)
    fg_1024 = clamp_or_verify_safe_zone(fg_1024)

    # Full-bleed master icon (scale foreground up ~1.28x so legacy/store icons fill boldly)
    fg_master_scale = 1.28
    fg_ms_sz = int(round(BASE_SIZE * fg_master_scale))
    fg_ms = fg_1024.resize((fg_ms_sz, fg_ms_sz), Image.Resampling.LANCZOS)
    fg_ms_canvas = Image.new("RGBA", (BASE_SIZE, BASE_SIZE), (0, 0, 0, 0))
    offset = (BASE_SIZE - fg_ms_sz) // 2
    fg_ms_canvas.paste(fg_ms, (offset, offset), fg_ms)

    master_1024 = Image.alpha_composite(bg_1024, fg_ms_canvas)

    bg_1024.save(ASSETS_DIR / "icon-background.png", "PNG", optimize=True)
    fg_1024.save(ASSETS_DIR / "icon-foreground.png", "PNG", optimize=True)
    master_1024.save(ASSETS_DIR / "icon-master.png", "PNG", optimize=True)
    print("Saved assets/icon-background.png, icon-foreground.png, icon-master.png")

    favicon = apply_mask_with_rim(master_1024, "rounded", 512)
    favicon.save(PUBLIC_DIR / "favicon.png", "PNG", optimize=True)
    print("Saved public/favicon.png (512x512)")

    for folder, sz in MIPMAP_LAUNCHER_SIZES.items():
        out_dir = ANDROID_RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        ic_sq = apply_mask_with_rim(master_1024, "rounded", sz)
        ic_rd = apply_mask_with_rim(master_1024, "round", sz)
        ic_sq.save(out_dir / "ic_launcher.png", "PNG", optimize=True)
        ic_rd.save(out_dir / "ic_launcher_round.png", "PNG", optimize=True)
        print(f"Saved {folder}/ic_launcher.png & ic_launcher_round.png ({sz}x{sz})")

    for folder, sz in MIPMAP_ADAPTIVE_SIZES.items():
        out_dir = ANDROID_RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        fg_out = fg_1024.resize((sz, sz), Image.Resampling.LANCZOS)
        bg_out = bg_1024.resize((sz, sz), Image.Resampling.LANCZOS)
        fg_out.save(out_dir / "ic_launcher_foreground.png", "PNG", optimize=True)
        bg_out.save(out_dir / "ic_launcher_background.png", "PNG", optimize=True)
        print(f"Saved {folder}/ic_launcher_foreground.png & ic_launcher_background.png ({sz}x{sz})")

    print("Done! All icons generated successfully.")


if __name__ == "__main__":
    main()
