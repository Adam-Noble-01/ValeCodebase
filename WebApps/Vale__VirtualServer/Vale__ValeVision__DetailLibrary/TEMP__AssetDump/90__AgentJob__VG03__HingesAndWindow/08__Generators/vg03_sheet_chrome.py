#!/usr/bin/env python3
"""
Noble Architecture ISO A3 Landscape Technical Drawing Chrome & CAD SVG Toolkit
for Job VG03 (Vale Hinges & Top-Hung Window Casement Maquette).

Follows:
  - Noble Architecture Document & Visual Report Standard (30-Nov-2026)
  - validate_na_sheet.py (--paper A3 --browser PASS, 0 FAIL / 0 WARN)
  - Adam's VG03 technical exceptions: 1 mm CAD grid, curve segments down to
    0.2 mm for ironmongery and moulding precision.

Render geometry:
  - ISO A3 Landscape: 420.0 x 297.0 mm at 10.0 px/mm = 4200 x 2970 px (254.0 DPI)
  - Outer clear white paper margin: 5.0 mm (50 px) all round
  - Outer drawing frame: 410.0 x 274.0 mm (4100 x 2740 px), 0.5 mm #172b3a border
  - Clear paper gap above title block: 3.0 mm (30 px) pure #ffffff
  - TrueVision Modern Title Block: 410.0 x 10.0 mm (4100 x 100 px), 0.25 mm #172b3a border
    * Logo cell (40.0 mm): official NA PNG at exact 4.096:1 aspect (31.13 x 7.60 mm)
    * 9 field cells in exact TrueVision order (370.0 mm without QR for VG03,
      or 314.0 mm + 56.0 mm Project QR cell when qr_svg is provided)

Typography:
  - Strictly 3 Open Sans weights loaded from skill assets/ via base64 @font-face:
    Light (300), Regular (400), SemiBold (600). Zero 700/800/900/bold anywhere.
"""
from __future__ import annotations

import argparse
import base64
import html
import math
import re
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Iterable, Sequence

# ---------------------------------------------------------------------------
# 1. Canonical Paths & Sheet Geometry (ISO A3 Landscape @ 10 px/mm = 254 DPI)
# ---------------------------------------------------------------------------

SKILL_ASSETS_DIR = Path(
    r"D:\08__Cloud__Repo__AgentSkills__Private"
    r"\33-ideaspace-mcp-agentic-tooling\ideaspace-mcp-agentic-tooling\assets"
)

FONT_FILES = {
    300: SKILL_ASSETS_DIR / "CommonFont-01__OpenSans__Light__.ttf",
    400: SKILL_ASSETS_DIR / "CommonFont-01__OpenSans__Regular__.ttf",
    600: SKILL_ASSETS_DIR / "CommonFont-01__OpenSans__SemiBold__.ttf",
}

LOGO_FILE = SKILL_ASSETS_DIR / "NaBrandGraphic__CompanyLogo__w2048xh500px__.png"

PAPER_W_MM = 420.0
PAPER_H_MM = 297.0
PX_PER_MM = 10.0

SHEET_W_PX = int(round(PAPER_W_MM * PX_PER_MM))   # 4200
SHEET_H_PX = int(round(PAPER_H_MM * PX_PER_MM))   # 2970

MARGIN_MM = 5.0
FRAME_W_MM = 410.0
FRAME_H_MM = 274.0
BLOCK_GAP_MM = 3.0
TB_H_MM = 10.0
TB_LOGO_W_MM = 40.0
TB_QR_W_MM = 56.0

# Exact drawing frame inner padding (mm)
HEADER_H_MM = 15.5
CONTENT_PAD_X_PX = 44
CONTENT_PAD_TOP_PX = 30
CONTENT_PAD_BOT_PX = 26
FRAME_BORDER_PX = int(round(0.50 * PX_PER_MM))  # 5 px each side -> 10 px total
NOTES_COL_W_MM = 94.0


def main_canvas_inner_width_px(
    has_notes: bool = True,
    notes_width_mm: float = NOTES_COL_W_MM,
) -> int:
    """
    Exact usable inner pixel width of .na-main-canvas at 10.0 px/mm.
    Always set true-scale SVG width & viewBox width to this exact value (or an
    exact pixel sub-column width) with CSS width: <w>px; height: <h>px; so
    10.0 SVG user units = exactly 1.000 mm on printed ISO A3 paper.
    """
    frame_inner_w = int(round(FRAME_W_MM * PX_PER_MM)) - 2 * FRAME_BORDER_PX  # 4090 px
    notes_w = int(round(notes_width_mm * PX_PER_MM)) if has_notes else 0
    return frame_inner_w - notes_w - 2 * CONTENT_PAD_X_PX

# Noble Architecture Official Colour Palette
PALETTE = {
    "ink": "#172b3a",           # Deep Navy primary brand ink
    "body": "#2c3842",          # Charcoal Slate body text
    "muted": "#6c757d",         # Muted Slate labels, metadata, ticks
    "frame_line": "#8a949c",    # Title block internal cell rules, dashed outlines
    "rule": "#cfd4d8",          # Margin note hairlines
    "grid": "#d9dfe4",          # Table cell borders and light gridlines
    "header_fill": "#eef1f4",   # Table header, Total row, subtle wash
    "stripe_fill": "#f6f8fa",   # Alternating table rows, KPI strips, callout panels
    "paper": "#ffffff",         # Pure white paper everywhere
    "dim_red": "#9b3b3b",       # Architectural dimensions & critical alert ink
    "warn_red_fill": "#fdf0f0", # Alert row/tag tint
    "amber_ink": "#8a5a00",     # Technical caution / flag ink
    "amber_fill": "#fff6e3",    # Technical caution / flag fill
    "sage_ink": "#275e38",      # Verified / pass indicator ink
    "sage_fill": "#edf5ef",     # Verified / pass indicator fill
    "glazing_blue": "#2e6f96",  # TrueVision glazing bar & DGU glass accent
    "glazing_fill": "#e4f0f7",  # Pale glass section wash
    "terracotta": "#d45a2a",    # Swing arc / overlay / highlight accent
    "timber_fill": "#f6f1e7",   # Subtle warm timber section wash
    "hardwood_fill": "#efe6d5", # Subtle hardwood cill wash
    "mdf_fill": "#f2efe9",      # Subtle MDF windowboard wash
    "brass_fill": "#faf3dc",    # Subtle polished brass wash for hinge sections
    "brass_ink": "#7a5d1c",     # Brass detail / washer accent
    "masonry_fill": "#f1f3f5",  # Contextual masonry / low wall mass wash
}

# Technical CAD line weights in paper mm (multiply by PX_PER_MM for px)
LW_MM = {
    "border": 0.50,      # Sheet outer drawing frame
    "cut_heavy": 0.35,   # Section cut profiles (timber, brass, masonry outer edge)
    "object": 0.25,      # Primary elevation & plan object outlines
    "detail": 0.18,      # Moulding steps, beads, screw countersinks, finials
    "hidden": 0.15,      # Hidden lines, swing arcs, projection lines
    "dim": 0.13,         # Dimension & extension lines (#9b3b3b)
    "dim_tick": 0.28,    # 45 deg architectural diagonal ticks (#9b3b3b)
    "hatch": 0.10,       # Hatch lines & centreline hairlines
    "grid": 0.08,        # Fine reference grid
}


def mm(val_mm: float) -> float:
    """Convert paper millimetres to sheet pixels (10 px/mm)."""
    return val_mm * PX_PER_MM


def lw(key: str) -> float:
    """Return CAD stroke width in pixels for a named line-weight key."""
    return LW_MM[key] * PX_PER_MM


# ---------------------------------------------------------------------------
# 2. Single-Source Rounding & Text Safety Guards
# ---------------------------------------------------------------------------

def round_dec(value: float | Decimal | str, places: int = 1) -> Decimal:
    """Single-source Decimal ROUND_HALF_UP helper."""
    d = Decimal(str(value))
    q = Decimal("1") if places <= 0 else Decimal("0." + "0" * (places - 1) + "1")
    return d.quantize(q, rounding=ROUND_HALF_UP)


def fmt_mm(value: float | Decimal, places: int = 1, unit: bool = True, strip_zero: bool = True) -> str:
    """Format a millimetre measurement with consistent ROUND_HALF_UP rounding."""
    d = round_dec(value, places)
    s = f"{d:,.{places}f}" if places > 0 else f"{d:,.0f}"
    if strip_zero and places > 0 and "." in s:
        s = s.rstrip("0").rstrip(".")
    return f"{s} mm" if unit else s


def fmt_deg(value: float | Decimal, places: int = 1, strip_zero: bool = True) -> str:
    """Format an angle in degrees cleanly."""
    d = round_dec(value, places)
    s = f"{d:.{places}f}" if places > 0 else f"{d:.0f}"
    if strip_zero and places > 0 and "." in s:
        s = s.rstrip("0").rstrip(".")
    return f"{s}\u00b0"


def esc(text: str) -> str:
    """HTML-escape text after checking for forbidden em dashes."""
    if "\u2014" in text:
        raise ValueError(f"Forbidden em dash (U+2014) found in sheet text: {text!r}")
    return html.escape(text, quote=True)


# ---------------------------------------------------------------------------
# 3. Bundled Asset Loaders (Cached Base64 Data URIs)
# ---------------------------------------------------------------------------

_ASSET_CACHE: dict[str, str] = {}


def _file_b64(path: Path) -> str:
    key = str(path.resolve())
    if key not in _ASSET_CACHE:
        if not path.is_file():
            raise FileNotFoundError(f"Required Noble Architecture asset missing: {path}")
        _ASSET_CACHE[key] = base64.b64encode(path.read_bytes()).decode("ascii")
    return _ASSET_CACHE[key]


def build_font_face_css() -> str:
    """Return @font-face declarations embedding Open Sans 300, 400, 600 locally."""
    blocks = []
    for weight in (300, 400, 600):
        b64 = _file_b64(FONT_FILES[weight])
        blocks.append(
            "@font-face {\n"
            "  font-family: 'Open Sans';\n"
            f"  font-weight: {weight};\n"
            "  font-style: normal;\n"
            f"  src: url('data:font/ttf;base64,{b64}') format('truetype');\n"
            "}"
        )
    return "\n".join(blocks)


def get_logo_data_uri() -> str:
    """Return Noble Architecture official PNG logo as data URI."""
    return f"data:image/png;base64,{_file_b64(LOGO_FILE)}"


def embed_image_data_uri(image_path: Path | str) -> str:
    """Encode a local PNG/JPEG/WebP file as an inline data URI for SVG/HTML."""
    p = Path(image_path)
    if not p.is_file():
        raise FileNotFoundError(f"Image file not found: {p}")
    ext = p.suffix.lower().lstrip(".")
    mime = {
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
    }.get(ext, "image/png")
    b64 = base64.b64encode(p.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


# ---------------------------------------------------------------------------
# 4. Data Models for Sheet Metadata & Coded Notes
# ---------------------------------------------------------------------------

@dataclass
class TitleBlockSpec:
    """TrueVision Modern Title Block fields in exact standard order."""
    client: str = "Vale Garden Houses"
    site_address: str = "Vale Detail Library (VG03) - Hinges & Top-Hung Window"
    drawing_title: str = "Technical CAD Drawing"
    document_id: str = "VG03_TD_01"
    revision: str = "Revision A"
    scale: str = "1:1 @ ISO A3"
    date: str = "01 Dec 2026"
    drawn_by: str = "Noble Architecture"
    status: str = "FOR REVIEW"
    qr_svg: str | None = None
    # Column widths in mm for the 9 fields when qr_svg is None (sum = 370.0 mm).
    # Order: CLIENT, SITE ADDRESS, DRAWING TITLE, DOCUMENT ID, REV, SCALE, DATE, DRAWN BY, STATUS
    col_widths_mm: tuple[float, ...] | None = None


@dataclass
class HeaderSpec:
    """Inside-frame page header matching Noble Architecture approved sheets."""
    eyebrow: str
    title: str
    sheet_counter: str          # e.g. "Sheet 01 of 04"
    right_subtitle: str         # e.g. "Scale 1:1 / 2:1 @ ISO A3"
    right_meta: str = ""        # e.g. "VG03 Precision Standard: 1 mm grid, 0.2 mm curve segments"


@dataclass
class CodedNote:
    code: str       # e.g. "TD01"
    title: str      # e.g. "Scale & Precision Standard"
    body: str       # plain British English, zero em dashes


@dataclass
class NoteGroup:
    heading: str    # e.g. "IRONMONGERY & PROFILE NOTES" (explicit uppercase, no SI units)
    notes: list[CodedNote] = field(default_factory=list)


# ---------------------------------------------------------------------------
# 5. True-Scale CAD Projection & SVG Drafting Primitives
# ---------------------------------------------------------------------------

class ScaleTransform:
    """
    Exact architectural / ironmongery world-mm to SVG-px transform.

    Supports both reduction scales (e.g. 1:5 -> num=1, denom=5) and
    enlargement scales (e.g. 2:1 -> num=2, denom=1, 5:1 -> num=5, denom=1).
    World coordinates follow right-handed CAD convention: +X Right, +Y Up.
    SVG screen coordinates have +X Right, +Y Down.
    """

    def __init__(
        self,
        scale_num: float,
        scale_denom: float,
        world_origin_x: float,
        world_origin_y: float,
        svg_origin_x: float,
        svg_origin_y: float,
        px_per_mm: float = PX_PER_MM,
    ) -> None:
        if scale_num <= 0 or scale_denom <= 0:
            raise ValueError("Scale numerator and denominator must be positive.")
        self.scale_num = float(scale_num)
        self.scale_denom = float(scale_denom)
        self.ratio = self.scale_num / self.scale_denom
        self.px_per_world_mm = px_per_mm * self.ratio
        self.wx0 = float(world_origin_x)
        self.wy0 = float(world_origin_y)
        self.sx0 = float(svg_origin_x)
        self.sy0 = float(svg_origin_y)

    @classmethod
    def fit_box(
        cls,
        scale_num: float,
        scale_denom: float,
        world_bbox: tuple[float, float, float, float],
        svg_center: tuple[float, float],
        px_per_mm: float = PX_PER_MM,
    ) -> "ScaleTransform":
        """Centre a world bounding box (min_x, min_y, max_x, max_y) on svg_center at exact scale."""
        min_x, min_y, max_x, max_y = world_bbox
        cx_w = 0.5 * (min_x + max_x)
        cy_w = 0.5 * (min_y + max_y)
        return cls(scale_num, scale_denom, cx_w, cy_w, svg_center[0], svg_center[1], px_per_mm)

    def x(self, wx: float) -> float:
        return self.sx0 + (wx - self.wx0) * self.px_per_world_mm

    def y(self, wy: float) -> float:
        return self.sy0 - (wy - self.wy0) * self.px_per_world_mm

    def pt(self, wx: float, wy: float) -> tuple[float, float]:
        return (self.x(wx), self.y(wy))

    def d(self, world_mm: float) -> float:
        return world_mm * self.px_per_world_mm

    @property
    def label(self) -> str:
        n = int(self.scale_num) if self.scale_num.is_integer() else self.scale_num
        d = int(self.scale_denom) if self.scale_denom.is_integer() else self.scale_denom
        return f"{n}:{d}"


def svg_cad_defs() -> str:
    """Reusable SVG <defs> section hatch patterns and clip/marker helpers."""
    return f"""<defs>
  <pattern id="hatch-timber" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="22" height="22" fill="{PALETTE['timber_fill']}" />
    <line x1="0" y1="0" x2="0" y2="22" stroke="{PALETTE['ink']}" stroke-width="1.0" stroke-opacity="0.32" />
    <line x1="11" y1="0" x2="11" y2="22" stroke="{PALETTE['ink']}" stroke-width="0.65" stroke-opacity="0.18" />
  </pattern>
  <pattern id="hatch-hardwood" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
    <rect width="16" height="16" fill="{PALETTE['hardwood_fill']}" />
    <line x1="0" y1="0" x2="0" y2="16" stroke="{PALETTE['ink']}" stroke-width="1.0" stroke-opacity="0.35" />
    <line x1="8" y1="0" x2="8" y2="16" stroke="{PALETTE['ink']}" stroke-width="0.7" stroke-opacity="0.22" />
  </pattern>
  <pattern id="hatch-mdf" width="18" height="18" patternUnits="userSpaceOnUse">
    <rect width="18" height="18" fill="{PALETTE['mdf_fill']}" />
    <circle cx="4" cy="5" r="0.9" fill="{PALETTE['muted']}" fill-opacity="0.45" />
    <circle cx="13" cy="12" r="0.9" fill="{PALETTE['muted']}" fill-opacity="0.45" />
    <circle cx="11" cy="3" r="0.7" fill="{PALETTE['muted']}" fill-opacity="0.35" />
    <circle cx="5" cy="14" r="0.7" fill="{PALETTE['muted']}" fill-opacity="0.35" />
  </pattern>
  <pattern id="hatch-brass" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="14" height="14" fill="{PALETTE['brass_fill']}" />
    <line x1="0" y1="0" x2="0" y2="14" stroke="{PALETTE['brass_ink']}" stroke-width="1.0" stroke-opacity="0.45" />
  </pattern>
  <pattern id="hatch-masonry" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="26" height="26" fill="{PALETTE['masonry_fill']}" />
    <line x1="0" y1="0" x2="0" y2="26" stroke="{PALETTE['muted']}" stroke-width="1.0" stroke-opacity="0.32" />
    <line x1="6" y1="0" x2="6" y2="26" stroke="{PALETTE['muted']}" stroke-width="0.9" stroke-opacity="0.24" />
  </pattern>
  <pattern id="hatch-cavity" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
    <rect width="20" height="20" fill="#f7f8fa" />
    <line x1="0" y1="0" x2="0" y2="20" stroke="{PALETTE['frame_line']}" stroke-width="0.9" stroke-opacity="0.35" stroke-dasharray="4,4" />
  </pattern>
  <pattern id="hatch-glass" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="12" height="12" fill="{PALETTE['glazing_fill']}" />
    <line x1="0" y1="0" x2="0" y2="12" stroke="{PALETTE['glazing_blue']}" stroke-width="0.8" stroke-opacity="0.28" />
  </pattern>
</defs>"""


def svg_polyline_path(points: Sequence[tuple[float, float]], closed: bool = False) -> str:
    """Build an SVG path string from screen (x, y) tuples."""
    if not points:
        return ""
    parts = [f"M {points[0][0]:.2f},{points[0][1]:.2f}"]
    parts.extend(f"L {x:.2f},{y:.2f}" for x, y in points[1:])
    if closed:
        parts.append("Z")
    return " ".join(parts)


def svg_centreline(x1: float, y1: float, x2: float, y2: float, color: str | None = None) -> str:
    """Draw a fine architectural dash-dot centreline."""
    c = color or PALETTE["muted"]
    return (
        f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" '
        f'stroke="{c}" stroke-width="{lw("hatch"):.2f}" stroke-dasharray="28,8,5,8" />'
    )


def svg_dim_h(
    x1: float,
    x2: float,
    y_dim: float,
    y_ref1: float,
    y_ref2: float | None = None,
    label: str = "",
    text_above: bool = True,
    font_px: float = 19.0,
    label_dx: float = 0.0,
    halo: bool = False,
) -> str:
    """
    Horizontal architectural dimension string in #9b3b3b with 45 deg diagonal ticks.
    x1, x2, y_dim, y_ref1, y_ref2 are in SVG pixels.
    """
    if y_ref2 is None:
        y_ref2 = y_ref1
    c = PALETTE["dim_red"]
    gap = mm(1.4)
    over = mm(1.4)
    tick = mm(1.1)
    dim_w = lw("dim")
    tick_w = lw("dim_tick")

    def ext_line(x: float, y_ref: float) -> str:
        sgn = 1.0 if y_dim >= y_ref else -1.0
        ya = y_ref + sgn * gap
        yb = y_dim + sgn * over
        if (sgn > 0 and ya > yb) or (sgn < 0 and ya < yb):
            ya = y_ref
        return f'<line x1="{x:.2f}" y1="{ya:.2f}" x2="{x:.2f}" y2="{yb:.2f}" stroke="{c}" stroke-width="{dim_w:.2f}" />'

    xa, xb = (x1, x2) if x1 <= x2 else (x2, x1)
    mx = 0.5 * (xa + xb) + label_dx
    ty = (y_dim - mm(1.1)) if text_above else (y_dim + font_px + mm(0.8))

    out = [
        '<g class="cad-dim">',
        ext_line(x1, y_ref1),
        ext_line(x2, y_ref2),
        f'<line x1="{xa - over:.2f}" y1="{y_dim:.2f}" x2="{xb + over:.2f}" y2="{y_dim:.2f}" stroke="{c}" stroke-width="{dim_w:.2f}" />',
        f'<line x1="{xa - tick:.2f}" y1="{y_dim + tick:.2f}" x2="{xa + tick:.2f}" y2="{y_dim - tick:.2f}" stroke="{c}" stroke-width="{tick_w:.2f}" />',
        f'<line x1="{xb - tick:.2f}" y1="{y_dim + tick:.2f}" x2="{xb + tick:.2f}" y2="{y_dim - tick:.2f}" stroke="{c}" stroke-width="{tick_w:.2f}" />',
    ]
    if label:
        safe = esc(label)
        if halo:
            w_est = max(42.0, len(label) * font_px * 0.58 + 14.0)
            out.append(
                f'<rect x="{mx - w_est / 2:.2f}" y="{ty - font_px * 0.92:.2f}" '
                f'width="{w_est:.2f}" height="{font_px * 1.18:.2f}" fill="#ffffff" fill-opacity="0.92" rx="2" />'
            )
        out.append(
            f'<text x="{mx:.2f}" y="{ty:.2f}" text-anchor="middle" '
            f'font-family="Open Sans, sans-serif" font-weight="400" font-size="{font_px:.1f}" '
            f'fill="{c}">{safe}</text>'
        )
    out.append("</g>")
    return "\n".join(out)


def svg_dim_v(
    y1: float,
    y2: float,
    x_dim: float,
    x_ref1: float,
    x_ref2: float | None = None,
    label: str = "",
    text_left: bool = True,
    font_px: float = 19.0,
    label_dy: float = 0.0,
    halo: bool = False,
) -> str:
    """
    Vertical architectural dimension string in #9b3b3b with 45 deg diagonal ticks.
    Text reads upwards (rotated -90 deg) per BS 8888 / architectural convention.
    """
    if x_ref2 is None:
        x_ref2 = x_ref1
    c = PALETTE["dim_red"]
    gap = mm(1.4)
    over = mm(1.4)
    tick = mm(1.1)
    dim_w = lw("dim")
    tick_w = lw("dim_tick")

    def ext_line(y: float, x_ref: float) -> str:
        sgn = 1.0 if x_dim >= x_ref else -1.0
        xa = x_ref + sgn * gap
        xb = x_dim + sgn * over
        if (sgn > 0 and xa > xb) or (sgn < 0 and xa < xb):
            xa = x_ref
        return f'<line x1="{xa:.2f}" y1="{y:.2f}" x2="{xb:.2f}" y2="{y:.2f}" stroke="{c}" stroke-width="{dim_w:.2f}" />'

    ya, yb = (y1, y2) if y1 <= y2 else (y2, y1)
    my = 0.5 * (ya + yb) + label_dy
    tx = (x_dim - mm(1.2)) if text_left else (x_dim + font_px + mm(0.9))

    out = [
        '<g class="cad-dim">',
        ext_line(y1, x_ref1),
        ext_line(y2, x_ref2),
        f'<line x1="{x_dim:.2f}" y1="{ya - over:.2f}" x2="{x_dim:.2f}" y2="{yb + over:.2f}" stroke="{c}" stroke-width="{dim_w:.2f}" />',
        f'<line x1="{x_dim - tick:.2f}" y1="{ya + tick:.2f}" x2="{x_dim + tick:.2f}" y2="{ya - tick:.2f}" stroke="{c}" stroke-width="{tick_w:.2f}" />',
        f'<line x1="{x_dim - tick:.2f}" y1="{yb + tick:.2f}" x2="{x_dim + tick:.2f}" y2="{yb - tick:.2f}" stroke="{c}" stroke-width="{tick_w:.2f}" />',
    ]
    if label:
        safe = esc(label)
        if halo:
            w_est = max(42.0, len(label) * font_px * 0.58 + 14.0)
            out.append(
                f'<rect x="{tx - font_px * 0.92:.2f}" y="{my - w_est / 2:.2f}" '
                f'width="{font_px * 1.18:.2f}" height="{w_est:.2f}" fill="#ffffff" fill-opacity="0.92" rx="2" />'
            )
        out.append(
            f'<text x="{tx:.2f}" y="{my:.2f}" text-anchor="middle" '
            f'transform="rotate(-90 {tx:.2f} {my:.2f})" '
            f'font-family="Open Sans, sans-serif" font-weight="400" font-size="{font_px:.1f}" '
            f'fill="{c}">{safe}</text>'
        )
    out.append("</g>")
    return "\n".join(out)


def svg_callout_leader(
    target_xy: tuple[float, float],
    elbow_xy: tuple[float, float],
    end_x: float,
    line1: str,
    line2: str = "",
    color: str | None = None,
    font_px: float = 19.0,
) -> str:
    """Clean CAD leader with target dot, angled stem, horizontal shelf, and 1 or 2 text lines."""
    c = color or PALETTE["ink"]
    tx, ty = target_xy
    ex, ey = elbow_xy
    right_side = end_x >= ex
    anchor = "start" if right_side else "end"
    text_x = end_x + (mm(0.8) if right_side else -mm(0.8))
    parts = [
        '<g class="cad-leader">',
        f'<circle cx="{tx:.2f}" cy="{ty:.2f}" r="{mm(0.45):.2f}" fill="{c}" />',
        f'<polyline points="{tx:.2f},{ty:.2f} {ex:.2f},{ey:.2f} {end_x:.2f},{ey:.2f}" '
        f'fill="none" stroke="{c}" stroke-width="{lw("dim"):.2f}" />',
        f'<text x="{text_x:.2f}" y="{ey + font_px * 0.34:.2f}" text-anchor="{anchor}" '
        f'font-family="Open Sans, sans-serif" font-weight="600" font-size="{font_px:.1f}" '
        f'fill="{c}">{esc(line1)}</text>',
    ]
    if line2:
        parts.append(
            f'<text x="{text_x:.2f}" y="{ey + font_px * 1.48:.2f}" text-anchor="{anchor}" '
            f'font-family="Open Sans, sans-serif" font-weight="300" font-size="{font_px * 0.86:.1f}" '
            f'fill="{PALETTE["muted"]}">{esc(line2)}</text>'
        )
    parts.append("</g>")
    return "\n".join(parts)


def svg_dim_chain_h(
    xs: Sequence[float],
    y_dim: float,
    y_refs: Sequence[float],
    labels: Sequence[str],
    text_above: bool = True,
    font_px: float = 18.0,
) -> str:
    """Aligned horizontal dimension chain (N+1 x-coordinates, N labels)."""
    if len(xs) < 2 or len(labels) != len(xs) - 1 or len(y_refs) != len(xs):
        raise ValueError("svg_dim_chain_h expects len(xs)==len(y_refs)==len(labels)+1.")
    c = PALETTE["dim_red"]
    gap = mm(1.4)
    over = mm(1.4)
    tick = mm(1.1)
    dim_w = lw("dim")
    tick_w = lw("dim_tick")
    out = ['<g class="cad-dim-chain">']
    out.append(
        f'<line x1="{min(xs) - over:.2f}" y1="{y_dim:.2f}" x2="{max(xs) + over:.2f}" y2="{y_dim:.2f}" '
        f'stroke="{c}" stroke-width="{dim_w:.2f}" />'
    )
    for x, yr in zip(xs, y_refs):
        sgn = 1.0 if y_dim >= yr else -1.0
        ya = yr + sgn * gap
        yb = y_dim + sgn * over
        if (sgn > 0 and ya > yb) or (sgn < 0 and ya < yb):
            ya = yr
        out.append(f'<line x1="{x:.2f}" y1="{ya:.2f}" x2="{x:.2f}" y2="{yb:.2f}" stroke="{c}" stroke-width="{dim_w:.2f}" />')
        out.append(
            f'<line x1="{x - tick:.2f}" y1="{y_dim + tick:.2f}" x2="{x + tick:.2f}" y2="{y_dim - tick:.2f}" '
            f'stroke="{c}" stroke-width="{tick_w:.2f}" />'
        )
    ty = (y_dim - mm(1.1)) if text_above else (y_dim + font_px + mm(0.8))
    for i, lbl in enumerate(labels):
        if not lbl:
            continue
        mx = 0.5 * (xs[i] + xs[i + 1])
        out.append(
            f'<text x="{mx:.2f}" y="{ty:.2f}" text-anchor="middle" '
            f'font-family="Open Sans, sans-serif" font-weight="400" font-size="{font_px:.1f}" '
            f'fill="{c}">{esc(lbl)}</text>'
        )
    out.append("</g>")
    return "\n".join(out)


def svg_dim_chain_v(
    ys: Sequence[float],
    x_dim: float,
    x_refs: Sequence[float],
    labels: Sequence[str],
    text_left: bool = True,
    font_px: float = 18.0,
) -> str:
    """Aligned vertical dimension chain (N+1 y-coordinates, N labels)."""
    if len(ys) < 2 or len(labels) != len(ys) - 1 or len(x_refs) != len(ys):
        raise ValueError("svg_dim_chain_v expects len(ys)==len(x_refs)==len(labels)+1.")
    c = PALETTE["dim_red"]
    gap = mm(1.4)
    over = mm(1.4)
    tick = mm(1.1)
    dim_w = lw("dim")
    tick_w = lw("dim_tick")
    out = ['<g class="cad-dim-chain">']
    out.append(
        f'<line x1="{x_dim:.2f}" y1="{min(ys) - over:.2f}" x2="{x_dim:.2f}" y2="{max(ys) + over:.2f}" '
        f'stroke="{c}" stroke-width="{dim_w:.2f}" />'
    )
    for y, xr in zip(ys, x_refs):
        sgn = 1.0 if x_dim >= xr else -1.0
        xa = xr + sgn * gap
        xb = x_dim + sgn * over
        if (sgn > 0 and xa > xb) or (sgn < 0 and xa < xb):
            xa = xr
        out.append(f'<line x1="{xa:.2f}" y1="{y:.2f}" x2="{xb:.2f}" y2="{y:.2f}" stroke="{c}" stroke-width="{dim_w:.2f}" />')
        out.append(
            f'<line x1="{x_dim - tick:.2f}" y1="{y + tick:.2f}" x2="{x_dim + tick:.2f}" y2="{y - tick:.2f}" '
            f'stroke="{c}" stroke-width="{tick_w:.2f}" />'
        )
    tx = (x_dim - mm(1.2)) if text_left else (x_dim + font_px + mm(0.9))
    for i, lbl in enumerate(labels):
        if not lbl:
            continue
        my = 0.5 * (ys[i] + ys[i + 1])
        out.append(
            f'<text x="{tx:.2f}" y="{my:.2f}" text-anchor="middle" '
            f'transform="rotate(-90 {tx:.2f} {my:.2f})" '
            f'font-family="Open Sans, sans-serif" font-weight="400" font-size="{font_px:.1f}" '
            f'fill="{c}">{esc(lbl)}</text>'
        )
    out.append("</g>")
    return "\n".join(out)


def svg_arc_path(
    cx: float,
    cy: float,
    r: float,
    start_deg_svg: float,
    end_deg_svg: float,
    sweep_cw: bool = True,
) -> str:
    """
    SVG elliptical arc command in screen coordinates (0 deg = +X right,
    90 deg = +Y down). Returns 'M x0,y0 A r,r 0 large,sweep x1,y1'.
    """
    a0 = math.radians(start_deg_svg)
    a1 = math.radians(end_deg_svg)
    x0 = cx + r * math.cos(a0)
    y0 = cy + r * math.sin(a0)
    x1 = cx + r * math.cos(a1)
    y1 = cy + r * math.sin(a1)
    delta = (end_deg_svg - start_deg_svg) % 360.0 if sweep_cw else (start_deg_svg - end_deg_svg) % 360.0
    large_arc = 1 if delta > 180.0 else 0
    sweep = 1 if sweep_cw else 0
    return f"M {x0:.2f},{y0:.2f} A {r:.2f},{r:.2f} 0 {large_arc},{sweep} {x1:.2f},{y1:.2f}"


def svg_dim_angle(
    cx: float,
    cy: float,
    r: float,
    start_deg_svg: float,
    end_deg_svg: float,
    label: str,
    sweep_cw: bool = True,
    color: str | None = None,
    dashed: bool = False,
    font_px: float = 18.0,
    label_r_offset_mm: float = 2.8,
    label_anchor: str = "middle",
) -> str:
    """Draw an architectural angular dimension arc (e.g. countersink cone or casement swing arc)."""
    c = color or PALETTE["dim_red"]
    d_path = svg_arc_path(cx, cy, r, start_deg_svg, end_deg_svg, sweep_cw=sweep_cw)
    dash_attr = ' stroke-dasharray="10,6"' if dashed else ""
    delta = (end_deg_svg - start_deg_svg) % 360.0 if sweep_cw else -((start_deg_svg - end_deg_svg) % 360.0)
    mid_rad = math.radians(start_deg_svg + 0.5 * delta)
    lx = cx + (r + mm(label_r_offset_mm)) * math.cos(mid_rad)
    ly = cy + (r + mm(label_r_offset_mm)) * math.sin(mid_rad) + font_px * 0.35
    return (
        '<g class="cad-dim-angle">'
        f'<path d="{d_path}" fill="none" stroke="{c}" stroke-width="{lw("dim"):.2f}"{dash_attr} />'
        f'<text x="{lx:.2f}" y="{ly:.2f}" text-anchor="{label_anchor}" '
        f'font-family="Open Sans, sans-serif" font-weight="400" font-size="{font_px:.1f}" '
        f'fill="{c}">{esc(label)}</text>'
        "</g>"
    )


def svg_section_line(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    label: str,
    arrow_dir: tuple[float, float] = (0.0, -1.0),
) -> str:
    """Architectural section cut line (A - A) with bold end ticks and callout letters."""
    c = PALETTE["ink"]
    dx, dy = arrow_dir
    mag = math.hypot(dx, dy) or 1.0
    ux, uy = dx / mag, dy / mag
    nx, ny = -uy, ux
    alen = mm(3.2)
    aw = mm(1.2)
    out = [
        '<g class="cad-section-cut">',
        f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" '
        f'stroke="{c}" stroke-width="{lw("detail"):.2f}" stroke-dasharray="24,8,5,8" />',
    ]
    for px, py in ((x1, y1), (x2, y2)):
        tip_x, tip_y = px + ux * alen, py + uy * alen
        base_x, base_y = px + ux * (alen * 0.35), py + uy * (alen * 0.35)
        p1x, p1y = base_x + nx * aw, base_y + ny * aw
        p2x, p2y = base_x - nx * aw, base_y - ny * aw
        lx, ly = tip_x + ux * mm(2.4), tip_y + uy * mm(2.4) + 7.5
        out.append(
            f'<line x1="{px:.2f}" y1="{py:.2f}" x2="{tip_x:.2f}" y2="{tip_y:.2f}" '
            f'stroke="{c}" stroke-width="{lw("cut_heavy"):.2f}" />'
        )
        out.append(
            f'<polygon points="{tip_x:.2f},{tip_y:.2f} {p1x:.2f},{p1y:.2f} {p2x:.2f},{p2y:.2f}" fill="{c}" />'
        )
        out.append(
            f'<text x="{lx:.2f}" y="{ly:.2f}" text-anchor="middle" '
            f'font-family="Open Sans, sans-serif" font-weight="600" font-size="22" fill="{c}">{esc(label)}</text>'
        )
    out.append("</g>")
    return "\n".join(out)


def svg_detail_bubble(
    cx: float,
    cy: float,
    r: float,
    label_xy: tuple[float, float],
    title: str,
    subtitle: str = "",
) -> str:
    """Dashed detail callout circle linking an orthographic view to an enlarged detail."""
    c = PALETTE["glazing_blue"]
    lx, ly = label_xy
    ang = math.atan2(ly - cy, lx - cx)
    sx = cx + r * math.cos(ang)
    sy = cy + r * math.sin(ang)
    right = lx >= cx
    anchor = "start" if right else "end"
    shelf_x = lx + (mm(2.2) if right else -mm(2.2))
    tx = shelf_x + (mm(0.8) if right else -mm(0.8))
    parts = [
        '<g class="cad-detail-bubble">',
        f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r:.2f}" fill="none" '
        f'stroke="{c}" stroke-width="{lw("detail"):.2f}" stroke-dasharray="10,6" />',
        f'<polyline points="{sx:.2f},{sy:.2f} {lx:.2f},{ly:.2f} {shelf_x:.2f},{ly:.2f}" '
        f'fill="none" stroke="{c}" stroke-width="{lw("dim"):.2f}" />',
        f'<text x="{tx:.2f}" y="{ly + 6.5:.2f}" text-anchor="{anchor}" '
        f'font-family="Open Sans, sans-serif" font-weight="600" font-size="18.5" fill="{c}">{esc(title)}</text>',
    ]
    if subtitle:
        parts.append(
            f'<text x="{tx:.2f}" y="{ly + 27.5:.2f}" text-anchor="{anchor}" '
            f'font-family="Open Sans, sans-serif" font-weight="300" font-size="15.5" '
            f'fill="{PALETTE["muted"]}">{esc(subtitle)}</text>'
        )
    parts.append("</g>")
    return "\n".join(parts)


def svg_scale_bar(
    x: float,
    y: float,
    scale_num: float,
    scale_denom: float,
    ticks_world_mm: Sequence[float],
    title: str = "",
    unit_mode: str = "mm",
    paper: str = "ISO A3",
) -> str:
    """
    Draw an exact alternating #172b3a / #ffffff Noble Architecture metric scale bar.

    Example:
      - 1:1 scale -> ticks_world_mm = [0, 10, 20, 30, 40, 50, 100] -> 100 mm bar on paper
      - 2:1 scale -> ticks_world_mm = [0, 5, 10, 15, 20, 25, 50]  -> 100 mm bar on paper
      - 5:1 scale -> ticks_world_mm = [0, 2, 4, 6, 8, 10, 20]     -> 100 mm bar on paper
      - 1:5 scale -> ticks_world_mm = [0, 50, 100, 150, 200, 250, 500] -> 100 mm bar on paper
      - 1:10 scale -> ticks_world_mm = [0, 100, 200, 300, 400, 500, 1000] -> 100 mm bar on paper
    """
    ratio = float(scale_num) / float(scale_denom)
    px_per_wmm = PX_PER_MM * ratio
    bar_h = mm(1.35)
    bar_y = y + (mm(4.6) if title else 0.0)
    n_lbl = int(scale_num) if float(scale_num).is_integer() else scale_num
    d_lbl = int(scale_denom) if float(scale_denom).is_integer() else scale_denom
    scale_text = f"{n_lbl}:{d_lbl} @ {paper}"

    out = ['<g class="na-scale-bar">']
    total_w = (ticks_world_mm[-1] - ticks_world_mm[0]) * px_per_wmm

    if title:
        out.append(
            f'<text x="{x:.2f}" y="{y + mm(2.6):.2f}" font-family="Open Sans, sans-serif" '
            f'font-weight="600" font-size="22" letter-spacing="0.4" fill="{PALETTE["ink"]}">{esc(title)}</text>'
        )
        out.append(
            f'<line x1="{x:.2f}" y1="{y + mm(3.55):.2f}" x2="{x + max(total_w, mm(45.0)):.2f}" '
            f'y2="{y + mm(3.55):.2f}" stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />'
        )

    for idx in range(len(ticks_world_mm) - 1):
        w0 = ticks_world_mm[idx]
        w1 = ticks_world_mm[idx + 1]
        sx = x + (w0 - ticks_world_mm[0]) * px_per_wmm
        sw = (w1 - w0) * px_per_wmm
        fill = PALETTE["ink"] if idx % 2 == 0 else PALETTE["paper"]
        out.append(
            f'<rect x="{sx:.2f}" y="{bar_y:.2f}" width="{sw:.2f}" height="{bar_h:.2f}" '
            f'fill="{fill}" stroke="{PALETTE["ink"]}" stroke-width="1.2" />'
        )

    for idx, wv in enumerate(ticks_world_mm):
        tx = x + (wv - ticks_world_mm[0]) * px_per_wmm
        is_last = idx == len(ticks_world_mm) - 1
        if unit_mode == "m":
            val_s = fmt_mm(wv / 1000.0, places=2, unit=False)
            lbl = f"{val_s} m" if is_last else val_s
        else:
            val_s = fmt_mm(wv, places=1, unit=False)
            lbl = f"{val_s} mm" if is_last else val_s
        out.append(
            f'<text x="{tx:.2f}" y="{bar_y + bar_h + mm(2.1):.2f}" text-anchor="middle" '
            f'font-family="Open Sans, sans-serif" font-weight="300" font-size="15.5" '
            f'fill="{PALETTE["muted"]}">{esc(lbl)}</text>'
        )

    out.append(
        f'<text x="{x + total_w + mm(2.6):.2f}" y="{bar_y + bar_h + mm(0.1):.2f}" text-anchor="start" '
        f'font-family="Open Sans, sans-serif" font-weight="400" font-size="16" '
        f'fill="{PALETTE["muted"]}">{esc(scale_text)}</text>'
    )
    out.append("</g>")
    return "\n".join(out)


def svg_edge_labels(
    box: tuple[float, float, float, float],
    top: str = "",
    bottom: str = "",
    left: str = "",
    right: str = "",
    font_px: float = 16.5,
) -> str:
    """Place Noble Architecture Light uppercase orientation tags (FRONT/BACK/LEFT/RIGHT/TOP only)."""
    x0, y0, x1, y1 = box
    cx = 0.5 * (x0 + x1)
    cy = 0.5 * (y0 + y1)
    out = ['<g class="na-edge-labels">']
    if top:
        out.append(
            f'<text x="{cx:.2f}" y="{y0:.2f}" text-anchor="middle" '
            f'font-family="Open Sans, sans-serif" font-weight="300" font-size="{font_px:.1f}" '
            f'letter-spacing="1.4" fill="{PALETTE["muted"]}">{esc(top)}</text>'
        )
    if bottom:
        out.append(
            f'<text x="{cx:.2f}" y="{y1:.2f}" text-anchor="middle" '
            f'font-family="Open Sans, sans-serif" font-weight="300" font-size="{font_px:.1f}" '
            f'letter-spacing="1.4" fill="{PALETTE["muted"]}">{esc(bottom)}</text>'
        )
    if left:
        out.append(
            f'<text x="{x0:.2f}" y="{cy:.2f}" text-anchor="middle" '
            f'transform="rotate(-90 {x0:.2f} {cy:.2f})" '
            f'font-family="Open Sans, sans-serif" font-weight="300" font-size="{font_px:.1f}" '
            f'letter-spacing="1.4" fill="{PALETTE["muted"]}">{esc(left)}</text>'
        )
    if right:
        out.append(
            f'<text x="{x1:.2f}" y="{cy:.2f}" text-anchor="middle" '
            f'transform="rotate(90 {x1:.2f} {cy:.2f})" '
            f'font-family="Open Sans, sans-serif" font-weight="300" font-size="{font_px:.1f}" '
            f'letter-spacing="1.4" fill="{PALETTE["muted"]}">{esc(right)}</text>'
        )
    out.append("</g>")
    return "\n".join(out)


# ---------------------------------------------------------------------------
# 6. Reusable HTML Blocks (TrueVision Notes Panel, Schedules, Section Titles)
# ---------------------------------------------------------------------------

def html_section_heading(title: str, right_meta: str = "") -> str:
    """Crisp Noble Architecture uppercase-style section heading with #172b3a rule."""
    right_html = f'<span class="sec-meta">{esc(right_meta)}</span>' if right_meta else ""
    return (
        '<div class="sec-head">'
        f'<span class="sec-title">{esc(title)}</span>'
        f"{right_html}"
        "</div>"
    )


def html_notes_panel(groups: Sequence[NoteGroup], panel_title: str = "NOTES") -> str:
    """Build the TrueVision right-hand coded NOTES margin column."""
    chunks = [
        '<aside class="notes-col">',
        f'<div class="notes-main-title">{esc(panel_title)}</div>',
    ]
    for grp in groups:
        if grp.heading:
            chunks.append(f'<div class="notes-group-head">{esc(grp.heading)}</div>')
        for idx, note in enumerate(grp.notes):
            sep_cls = " note-item-first" if idx == 0 else ""
            chunks.append(
                f'<div class="note-item{sep_cls}">'
                f'<div class="note-title">{esc(note.code)} | {esc(note.title)}</div>'
                f'<div class="note-body">{esc(note.body)}</div>'
                "</div>"
            )
    chunks.append("</aside>")
    return "\n".join(chunks)


def html_schedule_table(
    headers: Sequence[str],
    rows: Sequence[Sequence[str]],
    col_classes: Sequence[str] | None = None,
    total_row_indices: set[int] | None = None,
    alert_row_indices: set[int] | None = None,
    footnote: str = "",
) -> str:
    """Render a crisp Noble Architecture tabular-nums specification or schedule table."""
    col_classes = list(col_classes) if col_classes else [""] * len(headers)
    total_rows = total_row_indices or set()
    alert_rows = alert_row_indices or set()

    out = ['<table class="na-table">', "<thead><tr>"]
    for h, cls in zip(headers, col_classes):
        c_attr = f' class="{cls}"' if cls else ""
        out.append(f"<th{c_attr}>{esc(h)}</th>")
    out.append("</tr></thead><tbody>")

    for r_idx, row in enumerate(rows):
        tr_classes = []
        if r_idx in total_rows:
            tr_classes.append("row-total")
        if r_idx in alert_rows:
            tr_classes.append("row-alert")
        tr_attr = f' class="{" ".join(tr_classes)}"' if tr_classes else ""
        out.append(f"<tr{tr_attr}>")
        for cell, cls in zip(row, col_classes):
            c_attr = f' class="{cls}"' if cls else ""
            out.append(f"<td{c_attr}>{esc(str(cell))}</td>")
        out.append("</tr>")

    out.append("</tbody></table>")
    if footnote:
        out.append(f'<div class="table-footnote">{esc(footnote)}</div>')
    return "\n".join(out)


def html_status_pill(text: str, tone: str = "navy") -> str:
    """Render a compact SemiBold pill tag (navy, sage, amber, red, muted)."""
    return f'<span class="na-pill na-pill-{tone}">{esc(text)}</span>'


# ---------------------------------------------------------------------------
# 7. Sheet Chrome HTML Renderer & Playwright Edge Exporter
# ---------------------------------------------------------------------------

def _build_title_block_html(tb: TitleBlockSpec) -> str:
    """Build exact 410 x 10 mm TrueVision Modern Title Block HTML."""
    has_qr = bool(tb.qr_svg)
    fields = [
        ("CLIENT", tb.client),
        ("SITE ADDRESS", tb.site_address),
        ("DRAWING TITLE", tb.drawing_title),
        ("DOCUMENT ID", tb.document_id),
        ("REV", tb.revision),
        ("SCALE", tb.scale),
        ("DATE", tb.date),
        ("DRAWN BY", tb.drawn_by),
        ("STATUS", tb.status),
    ]

    if tb.col_widths_mm is not None:
        widths_mm = list(tb.col_widths_mm)
    elif has_qr:
        # Standard A3 with 56 mm QR cell -> 314.0 mm across 9 fields
        widths_mm = [38.0, 64.0, 58.0, 26.0, 21.0, 34.0, 22.0, 27.0, 24.0]
    else:
        # Clean fallback when project is not in q/index.json (VG03):
        # 56 mm QR width returned to DRAWING TITLE -> 370.0 mm across 9 fields
        widths_mm = [38.0, 64.0, 114.0, 26.0, 21.0, 34.0, 22.0, 27.0, 24.0]

    expected_sum = FRAME_W_MM - TB_LOGO_W_MM - (TB_QR_W_MM if has_qr else 0.0)
    if abs(sum(widths_mm) - expected_sum) > 0.05:
        raise ValueError(
            f"Title block field widths sum to {sum(widths_mm):.2f} mm, expected {expected_sum:.2f} mm."
        )

    logo_uri = get_logo_data_uri()
    cells_html = [
        '<div class="tb-logo-cell">'
        f'<img src="{logo_uri}" alt="Noble Architecture" class="tb-logo-img" />'
        "</div>"
    ]

    for idx, ((lbl, val), w_mm) in enumerate(zip(fields, widths_mm)):
        last_cls = " tb-field-last" if (idx == len(fields) - 1 and not has_qr) else ""
        cells_html.append(
            f'<div class="tb-field{last_cls}" style="width:{mm(w_mm):.1f}px;">'
            f'<div class="tb-label">{esc(lbl)}</div>'
            f'<div class="tb-value">{esc(val)}</div>'
            "</div>"
        )

    if has_qr and tb.qr_svg:
        cells_html.append(
            '<div class="tb-qr-cell">'
            '<div class="tb-qr-copy">'
            '<div class="tb-qr-title">NAVIGATE THIS BUILDING IN 3D</div>'
            '<div class="tb-qr-sub">Scan this report to enter the 3D model and view the building in full 3D, '
            'and to freely navigate and take a tour.</div>'
            "</div>"
            f'<div class="tb-qr-box">{tb.qr_svg}</div>'
            "</div>"
        )

    return '<footer class="na-title-block">' + "".join(cells_html) + "</footer>"


def _base_css(notes_width_mm: float = NOTES_COL_W_MM) -> str:
    """Core Noble Architecture ISO A3 Landscape stylesheet (10 px/mm = 4200 x 2970 px)."""
    font_faces = build_font_face_css()
    return f"""
{font_faces}

* {{
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}}

html, body {{
  width: {SHEET_W_PX}px;
  height: {SHEET_H_PX}px;
  background: {PALETTE['paper']};
  font-family: 'Open Sans', sans-serif;
  font-weight: 400;
  color: {PALETTE['body']};
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}}

.na-sheet {{
  position: relative;
  width: {SHEET_W_PX}px;
  height: {SHEET_H_PX}px;
  background: {PALETTE['paper']};
}}

/* Outer Drawing Frame: 410 x 274 mm at 5 mm inset, 0.5 mm #172b3a stroke */
.na-frame {{
  position: absolute;
  left: {mm(MARGIN_MM):.0f}px;
  top: {mm(MARGIN_MM):.0f}px;
  width: {mm(FRAME_W_MM):.0f}px;
  height: {mm(FRAME_H_MM):.0f}px;
  border: {lw('border'):.0f}px solid {PALETTE['ink']};
  background: {PALETTE['paper']};
  display: flex;
  flex-direction: column;
  overflow: hidden;
}}

/* Inside-frame Page Header (crisp white, Deep Navy bottom rule) */
.na-header {{
  flex: 0 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  padding: 26px 44px 20px 44px;
  border-bottom: 3px solid {PALETTE['ink']};
  background: {PALETTE['paper']};
}}

.na-header-left {{
  display: flex;
  flex-direction: column;
  gap: 5px;
}}

.na-eyebrow {{
  font-weight: 300;
  font-size: 19px;
  letter-spacing: 1.5px;
  color: {PALETTE['muted']};
  line-height: 1.15;
}}

.na-h1 {{
  font-weight: 600;
  font-size: 46px;
  letter-spacing: -0.3px;
  color: {PALETTE['ink']};
  line-height: 1.12;
}}

.na-header-right {{
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  text-align: right;
}}

.na-sheet-counter-line {{
  font-size: 23px;
  color: {PALETTE['ink']};
  line-height: 1.2;
}}

.na-sheet-counter {{
  font-weight: 600;
  color: {PALETTE['ink']};
}}

.na-sheet-sub {{
  font-weight: 300;
  color: {PALETTE['muted']};
}}

.na-header-meta {{
  font-weight: 300;
  font-size: 19px;
  color: {PALETTE['muted']};
  line-height: 1.2;
}}

/* Main Workspace inside Drawing Frame */
.na-body-row {{
  flex: 1 1 auto;
  display: flex;
  min-height: 0;
  overflow: hidden;
}}

.na-main-canvas {{
  flex: 1 1 auto;
  padding: {CONTENT_PAD_TOP_PX}px {CONTENT_PAD_X_PX}px {CONTENT_PAD_BOT_PX}px {CONTENT_PAD_X_PX}px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}}

/* TrueVision Right-Hand NOTES Column */
.notes-col {{
  flex: 0 0 {mm(notes_width_mm):.0f}px;
  width: {mm(notes_width_mm):.0f}px;
  border-left: 3.5px solid {PALETTE['ink']};
  padding: 28px 34px 26px 34px;
  background: {PALETTE['paper']};
  display: flex;
  flex-direction: column;
  overflow: hidden;
}}

.notes-main-title {{
  font-weight: 600;
  font-size: 29px;
  letter-spacing: 0.9px;
  color: {PALETTE['ink']};
  padding-bottom: 14px;
  border-bottom: 2px solid {PALETTE['ink']};
  margin-bottom: 14px;
}}

.notes-group-head {{
  font-weight: 300;
  font-size: 16.5px;
  letter-spacing: 1.1px;
  color: {PALETTE['muted']};
  margin-top: 16px;
  margin-bottom: 8px;
}}

.notes-group-head:first-of-type {{
  margin-top: 2px;
}}

.note-item {{
  padding: 12px 0;
  border-top: 1.5px solid {PALETTE['rule']};
}}

.note-item-first {{
  border-top: none;
  padding-top: 4px;
}}

.note-title {{
  font-weight: 600;
  font-size: 20px;
  color: {PALETTE['ink']};
  line-height: 1.28;
  margin-bottom: 4px;
}}

.note-body {{
  font-weight: 400;
  font-size: 18px;
  color: {PALETTE['body']};
  line-height: 1.42;
}}

/* Section Headings */
.sec-head {{
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  border-bottom: 2px solid {PALETTE['ink']};
  padding-bottom: 7px;
  margin-bottom: 12px;
}}

.sec-title {{
  font-weight: 600;
  font-size: 22px;
  letter-spacing: 0.6px;
  color: {PALETTE['ink']};
}}

.sec-meta {{
  font-weight: 300;
  font-size: 18px;
  color: {PALETTE['muted']};
}}

/* Standard Noble Architecture Tables */
.na-table {{
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}}

.na-table th {{
  background: {PALETTE['header_fill']};
  color: {PALETTE['ink']};
  font-weight: 600;
  font-size: 17.5px;
  letter-spacing: 0.4px;
  text-align: left;
  padding: 11px 14px;
  border-top: 2px solid {PALETTE['ink']};
  border-bottom: 2px solid {PALETTE['ink']};
}}

.na-table td {{
  font-weight: 400;
  font-size: 18px;
  color: {PALETTE['body']};
  padding: 10px 14px;
  border-bottom: 1.5px solid {PALETTE['grid']};
  vertical-align: middle;
}}

.na-table tbody tr:nth-child(even) td {{
  background: {PALETTE['stripe_fill']};
}}

.na-table tbody tr.row-total td {{
  background: {PALETTE['header_fill']};
  font-weight: 600;
  color: {PALETTE['ink']};
  border-top: 2px solid {PALETTE['ink']};
  border-bottom: 2px solid {PALETTE['ink']};
}}

.na-table tbody tr.row-alert td {{
  background: {PALETTE['warn_red_fill']};
  color: {PALETTE['dim_red']};
}}

.na-table .num {{
  text-align: right;
  font-variant-numeric: tabular-nums;
}}

.na-table .center {{
  text-align: center;
}}

.na-table .code-cell {{
  font-weight: 600;
  color: {PALETTE['ink']};
}}

.table-footnote {{
  font-weight: 300;
  font-size: 16px;
  color: {PALETTE['muted']};
  margin-top: 8px;
  line-height: 1.35;
}}

/* Status Pills & KPI Strip */
.na-pill {{
  display: inline-block;
  padding: 3px 11px;
  border-radius: 4px;
  font-weight: 600;
  font-size: 16px;
  line-height: 1.3;
  letter-spacing: 0.3px;
}}

.na-pill-navy {{ background: {PALETTE['ink']}; color: #ffffff; }}
.na-pill-sage {{ background: {PALETTE['sage_fill']}; color: {PALETTE['sage_ink']}; border: 1.5px solid #b9d7c2; }}
.na-pill-amber {{ background: {PALETTE['amber_fill']}; color: {PALETTE['amber_ink']}; border: 1.5px solid #e7cf9c; }}
.na-pill-red {{ background: {PALETTE['warn_red_fill']}; color: {PALETTE['dim_red']}; border: 1.5px solid #e5b7b7; }}
.na-pill-muted {{ background: {PALETTE['header_fill']}; color: {PALETTE['body']}; border: 1.5px solid {PALETTE['grid']}; }}

.kpi-strip {{
  display: flex;
  gap: 20px;
}}

.kpi-card {{
  flex: 1 1 0;
  background: {PALETTE['stripe_fill']};
  border: 1.5px solid {PALETTE['grid']};
  border-top: 4px solid {PALETTE['ink']};
  padding: 16px 20px;
}}

.kpi-card.kpi-amber {{ border-top-color: {PALETTE['amber_ink']}; }}
.kpi-card.kpi-blue {{ border-top-color: {PALETTE['glazing_blue']}; }}
.kpi-card.kpi-red {{ border-top-color: {PALETTE['dim_red']}; }}
.kpi-card.kpi-sage {{ border-top-color: {PALETTE['sage_ink']}; }}

.kpi-label {{
  font-weight: 300;
  font-size: 15.5px;
  letter-spacing: 0.7px;
  color: {PALETTE['muted']};
  margin-bottom: 6px;
}}

.kpi-value {{
  font-weight: 600;
  font-size: 32px;
  color: {PALETTE['ink']};
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
}}

.kpi-sub {{
  font-weight: 300;
  font-size: 16px;
  color: {PALETTE['muted']};
  margin-top: 5px;
  line-height: 1.3;
}}

/* Clear 3 mm Paper Gap separates Frame (y = 50..2790) from Title Block (y = 2820..2920) */
.na-title-block {{
  position: absolute;
  left: {mm(MARGIN_MM):.0f}px;
  top: {mm(MARGIN_MM + FRAME_H_MM + BLOCK_GAP_MM):.0f}px;
  width: {mm(FRAME_W_MM):.0f}px;
  height: {mm(TB_H_MM):.0f}px;
  border: 2.5px solid {PALETTE['ink']};
  background: {PALETTE['paper']};
  display: flex;
  align-items: stretch;
  overflow: hidden;
}}

.tb-logo-cell {{
  flex: 0 0 {mm(TB_LOGO_W_MM):.0f}px;
  width: {mm(TB_LOGO_W_MM):.0f}px;
  border-right: 2.5px solid {PALETTE['ink']};
  display: flex;
  align-items: center;
  justify-content: center;
  background: {PALETTE['paper']};
}}

.tb-logo-img {{
  width: 311.3px;
  height: 76.0px;
  display: block;
  object-fit: contain;
}}

.tb-field {{
  flex: 0 0 auto;
  border-right: 2px solid {PALETTE['frame_line']};
  padding: 13px 16px 10px 16px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}}

.tb-field-last {{
  border-right: none;
}}

.tb-label {{
  font-weight: 300;
  font-size: 15px;
  letter-spacing: 0.5px;
  color: {PALETTE['muted']};
  line-height: 1.05;
  white-space: nowrap;
}}

.tb-value {{
  font-weight: 400;
  font-size: 21.5px;
  color: {PALETTE['ink']};
  line-height: 1.15;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}}

.tb-qr-cell {{
  flex: 0 0 {mm(TB_QR_W_MM):.0f}px;
  width: {mm(TB_QR_W_MM):.0f}px;
  border-left: 2.5px solid {PALETTE['ink']};
  padding: 6px 10px 6px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}}

.tb-qr-copy {{
  width: 436px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}}

.tb-qr-title {{
  font-weight: 600;
  font-size: 18.5px;
  color: {PALETTE['ink']};
  line-height: 1.1;
}}

.tb-qr-sub {{
  font-weight: 300;
  font-size: 14.2px;
  color: {PALETTE['muted']};
  line-height: 1.25;
}}

.tb-qr-box {{
  width: 87.9px;
  height: 87.9px;
  flex: 0 0 87.9px;
}}

.semi {{ font-weight: 600; }}
.reg {{ font-weight: 400; }}
.light {{ font-weight: 300; }}
.tnum {{ font-variant-numeric: tabular-nums; }}
"""


def _assert_sheet_html_clean(raw_html: str) -> None:
    """Fast pre-render lint catching em dashes, heavy weights, or uppercase SI units."""
    if "\u2014" in raw_html:
        raise ValueError("Sheet HTML contains forbidden em dash (U+2014).")
    if re.search(r"font-weight\s*[:=]\s*['\"]?(700|800|900|bold|bolder)\b", raw_html, re.IGNORECASE):
        raise ValueError("Sheet HTML contains forbidden heavy font weight (700/800/900/bold).")
    if "M\u00b2" in raw_html:
        raise ValueError("Sheet HTML contains forbidden uppercase SI unit 'M\u00b2'.")


def render_na_a3_sheet_html(
    header: HeaderSpec,
    title_block: TitleBlockSpec,
    main_html: str,
    notes_groups: Sequence[NoteGroup] | None = None,
    notes_title: str = "NOTES",
    notes_width_mm: float = NOTES_COL_W_MM,
    extra_css: str = "",
) -> str:
    """Assemble a complete ISO A3 Landscape Noble Architecture sheet HTML document."""
    right_sub = f' <span class="na-sheet-sub">| {esc(header.right_subtitle)}</span>' if header.right_subtitle else ""
    right_meta_html = f'<div class="na-header-meta">{esc(header.right_meta)}</div>' if header.right_meta else ""
    notes_html = html_notes_panel(notes_groups, panel_title=notes_title) if notes_groups else ""
    tb_html = _build_title_block_html(title_block)

    doc = f"""<!DOCTYPE html>
<html lang="en-GB">
<head>
  <meta charset="utf-8" />
  <title>{esc(title_block.document_id)} - {esc(title_block.drawing_title)}</title>
  <style>
{_base_css(notes_width_mm=notes_width_mm)}
{extra_css}
  </style>
</head>
<body>
  <div class="na-sheet">
    <section class="na-frame">
      <header class="na-header">
        <div class="na-header-left">
          <div class="na-eyebrow">{esc(header.eyebrow)}</div>
          <h1 class="na-h1">{esc(header.title)}</h1>
        </div>
        <div class="na-header-right">
          <div class="na-sheet-counter-line"><span class="na-sheet-counter">{esc(header.sheet_counter)}</span>{right_sub}</div>
          {right_meta_html}
        </div>
      </header>
      <div class="na-body-row">
        <main class="na-main-canvas">
{main_html}
        </main>
{notes_html}
      </div>
    </section>
    {tb_html}
  </div>
</body>
</html>
"""
    _assert_sheet_html_clean(doc)
    return doc


def render_html_to_png(html_path: Path, png_path: Path) -> list[str]:
    """
    Render an ISO A3 Landscape sheet HTML file to exact 4200 x 2970 px PNG
    using headless Microsoft Edge via Playwright, asserting Open Sans 300/400/600 load.
    """
    from playwright.sync_api import sync_playwright

    html_path = Path(html_path).resolve()
    png_path = Path(png_path).resolve()
    png_path.parent.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge", headless=True)
        try:
            page = browser.new_page(
                viewport={"width": SHEET_W_PX, "height": SHEET_H_PX},
                device_scale_factor=1,
            )
            page.goto(html_path.as_uri(), wait_until="load")
            loaded_weights = page.evaluate("""async () => {
                await document.fonts.ready;
                return [...document.fonts]
                    .filter(f => f.status === 'loaded' && f.family.includes('Open Sans'))
                    .map(f => String(f.weight));
            }""")
            loaded_sorted = sorted(set(loaded_weights))
            missing = [w for w in ("300", "400", "600") if w not in loaded_sorted]
            if missing:
                raise RuntimeError(
                    f"Open Sans weight(s) {missing} failed to load in Edge (loaded: {loaded_sorted})."
                )
            page.screenshot(
                path=str(png_path),
                clip={"x": 0, "y": 0, "width": SHEET_W_PX, "height": SHEET_H_PX},
            )
        finally:
            browser.close()
    return loaded_sorted


def write_and_render_sheet(
    html_path: Path,
    png_path: Path,
    header: HeaderSpec,
    title_block: TitleBlockSpec,
    main_html: str,
    notes_groups: Sequence[NoteGroup] | None = None,
    notes_title: str = "NOTES",
    notes_width_mm: float = NOTES_COL_W_MM,
    extra_css: str = "",
) -> dict:
    """Write HTML and render matching 4200 x 2970 px PNG in one atomic helper."""
    html_path = Path(html_path)
    png_path = Path(png_path)
    html_path.parent.mkdir(parents=True, exist_ok=True)
    png_path.parent.mkdir(parents=True, exist_ok=True)

    doc = render_na_a3_sheet_html(
        header=header,
        title_block=title_block,
        main_html=main_html,
        notes_groups=notes_groups,
        notes_title=notes_title,
        notes_width_mm=notes_width_mm,
        extra_css=extra_css,
    )
    html_path.write_text(doc, encoding="utf-8")
    loaded_weights = render_html_to_png(html_path, png_path)
    return {
        "html": str(html_path),
        "png": str(png_path),
        "pixels": [SHEET_W_PX, SHEET_H_PX],
        "dpi": round(PX_PER_MM * 25.4, 1),
        "loadedOpenSansWeights": loaded_weights,
    }


# ---------------------------------------------------------------------------
# 8. Self-Test Skeleton Sheet (Verifies Chrome & CAD Primitives Before Data)
# ---------------------------------------------------------------------------

def run_chrome_self_test(out_dir: Path) -> dict:
    """Generate a clean skeleton ISO A3 test sheet (zero invented CAD dimensions)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    html_p = out_dir / "_selftest__VG03_ChromeCheck.html"
    png_p = out_dir / "_selftest__VG03_ChromeCheck.png"

    # Exact 1:1 pixel-to-viewBox SVG width so 10.0 SVG units = exactly 1.000 mm on paper!
    svg_w = main_canvas_inner_width_px(has_notes=True)  # 3062 px exact
    svg_h = 1480
    scale_1_1 = svg_scale_bar(
        x=90,
        y=1210,
        scale_num=1,
        scale_denom=1,
        ticks_world_mm=[0, 10, 20, 30, 40, 50, 100],
        title="TRUE-SCALE METRIC BAR PROOF (1:1)",
        unit_mode="mm",
    )
    scale_2_1 = svg_scale_bar(
        x=1620,
        y=1210,
        scale_num=2,
        scale_denom=1,
        ticks_world_mm=[0, 5, 10, 15, 20, 25, 50],
        title="ENLARGED DETAIL SCALE BAR PROOF (2:1)",
        unit_mode="mm",
    )

    swatch_specs = [
        ("TIMBER CUT", "url(#hatch-timber)"),
        ("HARDWOOD CILL", "url(#hatch-hardwood)"),
        ("MDF WINDOWBOARD", "url(#hatch-mdf)"),
        ("BRASS SECTION", "url(#hatch-brass)"),
        ("MASONRY MASS", "url(#hatch-masonry)"),
        ("DGU GLASS", "url(#hatch-glass)"),
    ]
    swatches_svg = []
    for i, (name, fill_ref) in enumerate(swatch_specs):
        sx = 90 + i * 484
        sy = 240
        swatches_svg.append(
            f'<rect x="{sx}" y="{sy}" width="420" height="190" fill="{fill_ref}" '
            f'stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />'
            f'<text x="{sx + 210}" y="{sy + 235}" text-anchor="middle" '
            f'font-family="Open Sans, sans-serif" font-weight="600" font-size="18.5" '
            f'fill="{PALETTE["ink"]}">{esc(name)}</text>'
        )

    dim_demo = "\n".join([
        f'<rect x="520" y="650" width="760" height="290" fill="{PALETTE["stripe_fill"]}" '
        f'stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />',
        svg_centreline(470, 795, 1330, 795),
        svg_centreline(900, 600, 900, 990),
        svg_section_line(460, 795, 1340, 795, "A", arrow_dir=(0.0, -1.0)),
        svg_dim_h(520, 1280, 575, 650, label="Sample Span (CAD Datum Pending)"),
        svg_dim_chain_h([520, 900, 1280], 1005, [940, 940, 940], ["Half Span", "Half Span"], text_above=False),
        svg_dim_v(650, 940, 430, 520, label="Sample Height"),
        svg_detail_bubble(1240, 690, 64, (1430, 625), "DETAIL B (5:1)", "Enlarged Finial / Profile Bubble Proof"),
        svg_callout_leader(
            (1280, 825),
            (1420, 825),
            1650,
            "Leader Callout Proof",
            "Open Sans SemiBold over Light, 0.13 mm stem",
        ),
        svg_dim_angle(2250, 880, 160, -90, -30, "60\u00b0 Swing Arc Proof", sweep_cw=True, color=PALETTE["terracotta"], dashed=True),
        f'<line x1="2250" y1="880" x2="2250" y2="690" stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />',
        f'<line x1="2250" y1="880" x2="{2250 + 190 * math.cos(math.radians(-30)):.2f}" y2="{880 + 190 * math.sin(math.radians(-30)):.2f}" '
        f'stroke="{PALETTE["terracotta"]}" stroke-width="{lw("hidden"):.2f}" stroke-dasharray="10,6" />',
        svg_edge_labels((340, 535, 1400, 1085), top="BACK", bottom="FRONT", left="LEFT", right="RIGHT"),
    ])

    demo_svg = f"""
<svg viewBox="0 0 {svg_w} {svg_h}" width="{svg_w}" height="{svg_h}" xmlns="http://www.w3.org/2000/svg"
     style="width:{svg_w}px; height:{svg_h}px; display:block; flex:0 0 auto; border:1.5px solid {PALETTE['grid']}; background:#ffffff;">
  {svg_cad_defs()}
  <text x="90" y="128" font-family="Open Sans, sans-serif" font-weight="600" font-size="26" fill="{PALETTE['ink']}">
    CHROME &amp; CAD PRIMITIVES SELF-TEST CANVAS (ZERO INVENTED DIMENSIONS)
  </text>
  <text x="90" y="172" font-family="Open Sans, sans-serif" font-weight="300" font-size="19.5" fill="{PALETTE['muted']}">
    Exact 1:1 pixel-to-viewBox canvas ({svg_w} x {svg_h} px = {svg_w / 10:.1f} x {svg_h / 10:.1f} mm) guaranteeing 0.00 mm metric scale fidelity on ISO A3.
  </text>
  {"".join(swatches_svg)}
  {dim_demo}
  {scale_1_1}
  {scale_2_1}
</svg>
"""

    table_html = html_schedule_table(
        headers=["SHEET ID", "PLANNED DRAWING", "SCALE BASIS @ ISO A3", "STATUS"],
        rows=[
            ["VG03_TD_01", "Vale Standard (Regular) Hinge - Orthographic & Cross-Section", "1:1 / 2:1 @ ISO A3", "Awaiting SetOut JSON"],
            ["VG03_TD_02", "Vale Decorative Urn Hinge - Orthographic, Finial Detail & Photo Proof", "1:1 / 4:1 @ ISO A3", "Awaiting SetOut JSON"],
            ["VG03_TD_03", "Top-Hung Window Casement Maquette - Elevation & Plan Section", "1:10 / 1:2 @ ISO A3", "Awaiting SetOut JSON"],
            ["VG03_TD_04", "Top-Hung Window Casement Maquette - Vertical Section & Kinematics", "1:5 / 1:2 @ ISO A3", "Awaiting SetOut JSON"],
        ],
        col_classes=["code-cell", "", "tnum", ""],
        footnote="Skeleton verification only. All production geometry will derive directly from Researcher verified DXF & flattened photo SetOut JSON.",
    )

    main_html = (
        html_section_heading("1. TECHNICAL CHROME & CAD PRIMITIVE PROOF", "ISO A3 Landscape | 4200 x 2970 px | 254.0 DPI")
        + demo_svg
        + html_section_heading("2. PLANNED VG03 TECHNICAL DRAWING PACK REGISTER", "4 Sheets | 1 mm Grid & 0.2 mm Curve Segment Standard")
        + table_html
    )

    notes = [
        NoteGroup(
            heading="CHROME VERIFICATION",
            notes=[
                CodedNote(
                    "CH01",
                    "ISO A3 High-Resolution Linework",
                    "Rendered at 10 px/mm (4200 x 2970 px, 254.0 DPI) for fine architectural joinery and ironmongery linework clarity.",
                ),
                CodedNote(
                    "CH02",
                    "Strict Three-Weight Open Sans",
                    "All headings, values, dimensions, and labels use bundled Open Sans Light (300), Regular (400), and SemiBold (600) only.",
                ),
                CodedNote(
                    "CH03",
                    "QR Code Fallback Verified",
                    "Project code VG03 is absent from website q/index.json; TrueVision fallback returns the 56 mm QR cell width to Drawing Title.",
                ),
            ],
        ),
        NoteGroup(
            heading="VG03 DRAFTING EXCEPTIONS",
            notes=[
                CodedNote(
                    "VG01",
                    "Precision Grid & Curve Resolution",
                    "Per Adam's VG03 instruction, ironmongery and moulding geometry uses a 1 mm grid with curve segments down to 0.2 mm.",
                ),
                CodedNote(
                    "VG02",
                    "Single-Source CAD Coordinates",
                    "Zero geometry is drafted by eye. Production sheets render solely from verified DXF coordinates and flattened photo measurements.",
                ),
            ],
        ),
    ]

    header = HeaderSpec(
        eyebrow="NOBLE ARCHITECTURE · VALE DETAIL LIBRARY (VG03) · CHROME VERIFICATION",
        title="ISO A3 Landscape Technical Drawing Chrome Self-Test",
        sheet_counter="Sheet 01 of 01",
        right_subtitle="Scale 1:1 / 2:1 @ ISO A3",
        right_meta="4200 x 2970 px (10 px/mm, 254.0 DPI) | Pre-Data Verification",
    )

    tb = TitleBlockSpec(
        client="Vale Garden Houses",
        site_address="Vale Detail Library (VG03) - Hinges & Top-Hung Window",
        drawing_title="ISO A3 Technical Drawing Chrome Self-Test",
        document_id="VG03_TD_TEST",
        revision="Revision A",
        scale="1:1 / 2:1 @ ISO A3",
        date="01 Dec 2026",
        drawn_by="Noble Architecture",
        status="SELF-TEST",
    )

    return write_and_render_sheet(
        html_path=html_p,
        png_path=png_p,
        header=header,
        title_block=tb,
        main_html=main_html,
        notes_groups=notes,
    )


def main() -> int:
    ap = argparse.ArgumentParser(description="VG03 Noble Architecture ISO A3 Chrome module.")
    ap.add_argument("--self-test", action="store_true", help="Render a skeleton self-test sheet.")
    ap.add_argument(
        "--out-dir",
        type=Path,
        default=Path(
            r"D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer"
            r"\Vale__ValeVision__DetailLibrary\TEMP__AssetDump"
            r"\90__AgentJob__VG03__HingesAndWindow\09__Sheets\_selftest"
        ),
        help="Output folder for self-test HTML/PNG.",
    )
    args = ap.parse_args()
    if args.self_test:
        res = run_chrome_self_test(args.out_dir)
        print("Self-test rendered:", res)
        return 0
    ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
