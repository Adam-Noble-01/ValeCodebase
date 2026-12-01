#!/usr/bin/env python3
"""
VG03 Technical CAD Drawing Pack Generator (ISO A3 Landscape @ 10.0 px/mm = 4200 x 2970 px).
Round 2 (Revision B) - 5 ISO A3 Landscape Sheets from VG03__MasterSetOut__v2.0__.json:
  1. VG03_TD_01__Vale_Standard_Hinge          (Sheet 01 of 05 | Door Hinge | 1:1 / 3:1)
  2. VG03_TD_02__Vale_Urn_Hinge               (Sheet 02 of 05 | Door Hinge | 1:1 / 4:1 + Photo Proof)
  3. VG03_TD_03__TopHung_Window_Plan_Elevation (Sheet 03 of 05 | 21_1002 | 1:10 / 1:5 / 1:2)
  4. VG03_TD_04__TopHung_Window_Vertical_Section (Sheet 04 of 05 | 21_1002 | 1:10 / 1:2 + Double-Let)
  5. VG03_TD_05__SideHung_Window_Maquette     (Sheet 05 of 05 | 21_1001 | 1:10 / 1:5 / 1:2 / 1:20)

Standards:
  - Noble Architecture Document & Visual Report Standard (30-Nov-2026)
  - validate_na_sheet.py --paper A3 --browser PASS (0 FAIL / 0 WARN)
  - Adam's VG03 exceptions: 1 mm CAD grid, curve segments down to 0.2 mm
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import math
import sys
from pathlib import Path
from typing import Callable, Iterable, Sequence

from PIL import Image

# Ensure sibling chrome module imports cleanly
THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

from vg03_sheet_chrome import (  # noqa: E402
    CodedNote,
    HeaderSpec,
    NoteGroup,
    PALETTE,
    PX_PER_MM,
    ScaleTransform,
    TitleBlockSpec,
    esc,
    fmt_deg,
    fmt_mm,
    html_schedule_table,
    html_section_heading,
    lw,
    main_canvas_inner_width_px,
    mm,
    svg_arc_path,
    svg_cad_defs,
    svg_callout_leader,
    svg_centreline,
    svg_detail_bubble,
    svg_dim_angle,
    svg_dim_chain_h,
    svg_dim_chain_v,
    svg_dim_h,
    svg_dim_v,
    svg_edge_labels,
    svg_polyline_path,
    svg_scale_bar,
    svg_section_line,
    write_and_render_sheet,
)

# ---------------------------------------------------------------------------
# 1. Canonical Job Paths & Authoritative Data Loaders
# ---------------------------------------------------------------------------

JOB_ROOT = Path(
    r"D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer"
    r"\Vale__ValeVision__DetailLibrary\TEMP__AssetDump"
    r"\90__AgentJob__VG03__HingesAndWindow"
)

PATH_MASTER = JOB_ROOT / "03__Specs" / "VG03__MasterSetOut__v3.0__.json"
PATH_CAD_DUMP = JOB_ROOT / "02__Research" / "DxfExtract__CadFilesDump__.json"
PATH_GREENHOUSE = JOB_ROOT / "02__Research" / "DxfExtract__GreenHouseExample__.json"
PATH_PHOTO_CAL = JOB_ROOT / "03__Specs" / "UrnHinge__PhotoFlattenCalibration__.json"
PATH_PHOTO_PNG = JOB_ROOT / "04__Captures" / "Ref04__UrnHinge__Flattened__150x100mm__.png"
PATH_CASEMENT_CAL = JOB_ROOT / "03__Specs" / "CasementWindowHinge__SurveyCalibration__.json"
PATH_CASEMENT_PHOTO_PNG = JOB_ROOT / "04__Captures" / "CasementHinge__Surveyed__Flattened__.png"
PATH_VALESPEC = JOB_ROOT / "02__Research" / "ValeSpec__HingesAndIronmongery__Audit__.json"
PATH_OBJLIB = JOB_ROOT / "02__Research" / "ObjectLibrary21__ExistingCatalogue__Audit__.json"
OUT_SHEETS_DIR = JOB_ROOT / "09__Sheets"

TITLE_BLOCK_DEFAULTS = dict(
    client="Vale Garden Houses",
    site_address="ValeVision Detail Library (VG03)",
    revision="Revision B",
    date="01 Dec 2026",
    drawn_by="Noble Architecture",
    status="FOR APPROVAL",
)


def load_all_inputs() -> dict:
    return {
        "master": json.loads(PATH_MASTER.read_text(encoding="utf-8")),
        "cad": json.loads(PATH_CAD_DUMP.read_text(encoding="utf-8")),
        "gh": json.loads(PATH_GREENHOUSE.read_text(encoding="utf-8")),
        "photo_cal": json.loads(PATH_PHOTO_CAL.read_text(encoding="utf-8")),
        "casement_cal": json.loads(PATH_CASEMENT_CAL.read_text(encoding="utf-8")),
        "valespec": json.loads(PATH_VALESPEC.read_text(encoding="utf-8")),
        "objlib": json.loads(PATH_OBJLIB.read_text(encoding="utf-8")),
    }


# ---------------------------------------------------------------------------
# 2. Exact DXF Bulge-Arc Tessellator (<= 0.2 mm chord per VG03 rule)
# ---------------------------------------------------------------------------

def lwpoly_to_world_pts(
    entity: dict,
    max_seg_mm: float = 0.2,
    dx: float = 0.0,
    dy: float = 0.0,
    mirror_x_about: float | None = None,
) -> tuple[list[tuple[float, float]], bool]:
    """
    Convert a DXF LWPOLYLINE with vertices_xyb_mm into exact world-mm (x, y)
    points, tessellating every bulge arc to <= 0.2 mm arc steps.
    Exact under translation, reflection, and rotation with zero arc inversions.
    """
    verts = entity.get("vertices_xyb_mm", [])
    if not verts:
        return [], False

    raw_closed = bool(entity.get("closed", False))
    n = len(verts)
    # Treat polylines whose last vertex equals first vertex as closed loops
    dup_close = (
        n >= 3
        and math.hypot(verts[0][0] - verts[-1][0], verts[0][1] - verts[-1][1]) < 1e-3
    )
    is_closed = raw_closed or dup_close
    seg_count = n if raw_closed else (n - 1)

    pts: list[tuple[float, float]] = []
    for i in range(seg_count):
        x0, y0, bulge = float(verts[i][0]), float(verts[i][1]), float(verts[i][2])
        x1, y1 = float(verts[(i + 1) % n][0]), float(verts[(i + 1) % n][1])
        if i == 0:
            pts.append((x0, y0))
        if abs(bulge) < 1e-7:
            pts.append((x1, y1))
            continue

        # Exact DXF bulge arc geometry in right-handed world XY (+b = CCW, -b = CW)
        chord = math.hypot(x1 - x0, y1 - y0)
        if chord < 1e-9:
            continue
        theta = 4.0 * math.atan(bulge)  # signed sweep in (-2*pi, 2*pi)
        half_theta = 0.5 * abs(theta)
        radius = chord / (2.0 * math.sin(half_theta))
        # Midpoint of chord and signed normal offset to arc centre
        mx, my = 0.5 * (x0 + x1), 0.5 * (y0 + y1)
        ux, uy = (x1 - x0) / chord, (y1 - y0) / chord
        # Left normal (-uy, ux)
        nx, ny = -uy, ux
        # Signed distance from midpoint to centre along left normal:
        # For bulge > 0 (CCW) and |bulge| < 1 (minor arc), centre lies to the LEFT (+n).
        # cot(theta/2) = (1 - b^2) / (2 * b) gives the exact signed factor!
        d_center = (chord * 0.5) * ((1.0 - bulge * bulge) / (2.0 * bulge))
        cx = mx + d_center * nx
        cy = my + d_center * ny

        ang0 = math.atan2(y0 - cy, x0 - cx)
        arc_len = radius * abs(theta)
        steps = max(4, int(math.ceil(arc_len / max_seg_mm)))
        for s in range(1, steps + 1):
            a = ang0 + theta * (s / steps)
            pts.append((cx + radius * math.cos(a), cy + radius * math.sin(a)))

    # Apply optional mirror and translation
    out: list[tuple[float, float]] = []
    for x, y in pts:
        if mirror_x_about is not None:
            x = 2.0 * mirror_x_about - x
        out.append((x + dx, y + dy))
    return out, is_closed


def rotate_pts_world(
    pts: Sequence[tuple[float, float]],
    pivot: tuple[float, float],
    angle_deg_ccw: float,
) -> list[tuple[float, float]]:
    """Rotate world (D, Z) points CCW by angle_deg_ccw around pivot."""
    rad = math.radians(angle_deg_ccw)
    ca, sa = math.cos(rad), math.sin(rad)
    px, py = pivot
    return [
        (px + (x - px) * ca - (y - py) * sa, py + (x - px) * sa + (y - py) * ca)
        for x, y in pts
    ]


def svg_path_from_world_pts(
    pts: Sequence[tuple[float, float]],
    tr: ScaleTransform,
    closed: bool = True,
    fill: str = "none",
    stroke: str = PALETTE["ink"],
    stroke_w: float | None = None,
    dasharray: str = "",
    opacity: float | None = None,
) -> str:
    if not pts:
        return ""
    spts = [tr.pt(x, y) for x, y in pts]
    d = svg_polyline_path(spts, closed=closed)
    sw = stroke_w if stroke_w is not None else lw("object")
    da = f' stroke-dasharray="{dasharray}"' if dasharray else ""
    op = f' opacity="{opacity:.2f}"' if opacity is not None else ""
    return (
        f'<path d="{d}" fill="{fill}" stroke="{stroke}" '
        f'stroke-width="{sw:.2f}" stroke-linejoin="round" stroke-linecap="round"{da}{op} />'
    )


def build_urn_finial_polygon_world(
    lathe_pts: Sequence[dict],
    z_barrel_edge: float,
    direction: int = 1,
    z_scale: float = 1.0,
) -> list[tuple[float, float]]:
    """
    Build closed 2D front-elevation polygon of the 32-point DXF urn finial.
    direction = +1 -> top finial above z_barrel_edge (100.0 mm)
    direction = -1 -> bottom finial mirrored below z_barrel_edge (0.0 mm)
    """
    right_side = [
        (float(p["radius_mm"]), z_barrel_edge + direction * float(p["z_above_barrel_top_mm"]) * z_scale)
        for p in lathe_pts
    ]
    left_side = [
        (-float(p["radius_mm"]), z_barrel_edge + direction * float(p["z_above_barrel_top_mm"]) * z_scale)
        for p in reversed(lathe_pts)
    ]
    return right_side + left_side


def crop_flattened_photo_b64(
    photo_path: Path,
    photo_cal: dict,
    crop_x_mm: tuple[float, float],
    crop_z_mm: tuple[float, float],
) -> tuple[str, tuple[int, int]]:
    """Crop the image_flatten PNG to exact world mm bounds and return PNG data URI."""
    wb = photo_cal["ImageFlattenRun"]["OutputWorldBounds_mm"]
    w_px, h_px = photo_cal["ImageFlattenRun"]["OutputImagePx"]
    x_min, x_max = float(wb["x_min"]), float(wb["x_max"])
    z_min, z_max = float(wb["z_min"]), float(wb["z_max"])
    sx = (x_max - x_min) / w_px
    sz = (z_max - z_min) / h_px

    left_px = int(round((crop_x_mm[0] - x_min) / sx))
    right_px = int(round((crop_x_mm[1] - x_min) / sx))
    top_px = int(round((z_max - crop_z_mm[1]) / sz))
    bot_px = int(round((z_max - crop_z_mm[0]) / sz))

    with Image.open(photo_path) as im:
        cropped = im.crop((left_px, top_px, right_px, bot_px))
        buf = io.BytesIO()
        cropped.save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return f"data:image/png;base64,{b64}", cropped.size


def svg_break_line_v(x: float, y1: float, y2: float, color: str | None = None) -> str:
    """Clean architectural vertical break line with central Z-jog."""
    c = color or PALETTE["muted"]
    ym = 0.5 * (y1 + y2)
    j = mm(1.4)
    k = mm(1.1)
    pts = [
        (x, y1),
        (x, ym - j),
        (x + k, ym - j * 0.45),
        (x - k, ym + j * 0.45),
        (x, ym + j),
        (x, y2),
    ]
    return (
        f'<path d="{svg_polyline_path(pts, closed=False)}" fill="none" '
        f'stroke="{c}" stroke-width="{lw("detail"):.2f}" stroke-dasharray="12,5" />'
    )


def svg_break_line_h(x1: float, x2: float, y: float, color: str | None = None) -> str:
    """Clean architectural horizontal break line with central Z-jog."""
    c = color or PALETTE["muted"]
    xm = 0.5 * (x1 + x2)
    j = mm(1.4)
    k = mm(1.1)
    pts = [
        (x1, y),
        (xm - j, y),
        (xm - j * 0.45, y - k),
        (xm + j * 0.45, y + k),
        (xm + j, y),
        (x2, y),
    ]
    return (
        f'<path d="{svg_polyline_path(pts, closed=False)}" fill="none" '
        f'stroke="{c}" stroke-width="{lw("detail"):.2f}" stroke-dasharray="12,5" />'
    )


def svg_view_banner(x: float, y: float, title: str, scale_str: str = "") -> str:
    """Crisp architectural view subtitle inside an SVG canvas."""
    right = (
        f'  <tspan font-weight="300" font-size="18" fill="{PALETTE["muted"]}">  |  {esc(scale_str)}</tspan>'
        if scale_str
        else ""
    )
    return (
        f'<text x="{x:.2f}" y="{y:.2f}" font-family="Open Sans, sans-serif" '
        f'font-weight="600" font-size="21" letter-spacing="0.5" fill="{PALETTE["ink"]}">'
        f'{esc(title)}{right}</text>'
    )


def draw_hinge_barrel_svg(
    tr: ScaleTransform,
    barrel_spec: dict,
    include_flat_caps: bool = False,
    knuckle_ownership_labels: bool = False,
    brass_wash: str = "#f5efe0",
    washer_fill: str = "#d8b878",
) -> str:
    """Draw the shared 100.00 x 12.60 mm 5-knuckle barrel + 4x 2.00 mm washers."""
    r = float(barrel_spec["BarrelOuterRadiusMm"])
    cap_r = float(barrel_spec["PinCapDiameterMm"]) * 0.5
    cap_h = float(barrel_spec["PinCapHeightMm"])
    knuckles = [(0.0, 19.0), (21.0, 39.0), (41.0, 59.0), (61.0, 79.0), (81.0, 100.0)]
    washers = [(19.0, 21.0), (39.0, 41.0), (59.0, 61.0), (79.0, 81.0)]
    owners = ["K5 (L)", "K4 (R)", "K3 (L)", "K2 (R)", "K1 (L)"]  # K1 top -> K5 bottom

    out = ['<g class="hinge-barrel">']
    # Knuckles with subtle cylindrical sheen strip
    for (z0, z1), lbl in zip(knuckles, owners):
        x0, y1 = tr.pt(-r, z0)
        x1, y0 = tr.pt(r, z1)
        w = x1 - x0
        h = y1 - y0
        out.append(
            f'<rect x="{x0:.2f}" y="{y0:.2f}" width="{w:.2f}" height="{h:.2f}" '
            f'fill="{brass_wash}" stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />'
        )
        # Subtle specular highlight stripe along barrel left-third
        out.append(
            f'<rect x="{x0 + w * 0.22:.2f}" y="{y0 + 1.5:.2f}" width="{w * 0.16:.2f}" height="{max(1.0, h - 3.0):.2f}" '
            f'fill="#ffffff" fill-opacity="0.48" />'
        )
        if knuckle_ownership_labels:
            out.append(
                f'<text x="{0.5 * (x0 + x1):.2f}" y="{0.5 * (y0 + y1) + 5.5:.2f}" text-anchor="middle" '
                f'font-family="Open Sans, sans-serif" font-weight="600" font-size="13.5" '
                f'fill="{PALETTE["ink"]}">{esc(lbl)}</text>'
            )

    # 4x 2.00 mm phosphor-bronze washers
    for z0, z1 in washers:
        x0, y1 = tr.pt(-r, z0)
        x1, y0 = tr.pt(r, z1)
        out.append(
            f'<rect x="{x0:.2f}" y="{y0:.2f}" width="{x1 - x0:.2f}" height="{y1 - y0:.2f}" '
            f'fill="{washer_fill}" stroke="{PALETTE["ink"]}" stroke-width="{lw("detail"):.2f}" />'
        )

    if include_flat_caps:
        for z0, z1 in ((100.0, 100.0 + cap_h), (-cap_h, 0.0)):
            x0, y1 = tr.pt(-cap_r, z0)
            x1, y0 = tr.pt(cap_r, z1)
            out.append(
                f'<rect x="{x0:.2f}" y="{y0:.2f}" width="{x1 - x0:.2f}" height="{y1 - y0:.2f}" '
                f'fill="#e8d9b5" stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />'
            )

    out.append("</g>")
    return "\n".join(out)


def draw_folded_out_leaves_svg(
    tr: ScaleTransform,
    barrel_spec: dict,
    holes_spec: Sequence[dict],
    half_width_mm: float = 75.0,
    bore_dia_mm: float = 5.5,
    csk_dia_mm: float = 12.0,
    leaf_fill: str = "#f8f3e6",
    show_hole_labels: bool = True,
) -> str:
    """
    Draw the 180 deg folded-out Left and Right leaves showing true knuckle
    ownership bridges (L: K1, K3, K5; R: K2, K4), 1.0 mm barrel clearance slots
    at X = +/-7.3 mm, and all 8 staggered countersunk screw holes.
    """
    r_bar = float(barrel_spec["BarrelOuterRadiusMm"])           # 6.3
    x_slot = float(barrel_spec["LeafInnerEdgeFromPinClMm"])     # 7.3
    out = ['<g class="hinge-leaves">']

    # Left leaf outer polygon with knuckle bridge tabs into K1 (81..100), K3 (41..59), K5 (0..19)
    left_pts_w = [
        (-half_width_mm, 0.0),
        (-r_bar, 0.0),
        (-r_bar, 19.0),
        (-x_slot, 19.0),
        (-x_slot, 41.0),
        (-r_bar, 41.0),
        (-r_bar, 59.0),
        (-x_slot, 59.0),
        (-x_slot, 81.0),
        (-r_bar, 81.0),
        (-r_bar, 100.0),
        (-half_width_mm, 100.0),
    ]
    # Right leaf outer polygon with knuckle bridge tabs into K2 (61..79) and K4 (21..39)
    right_pts_w = [
        (half_width_mm, 0.0),
        (x_slot, 0.0),
        (x_slot, 21.0),
        (r_bar, 21.0),
        (r_bar, 39.0),
        (x_slot, 39.0),
        (x_slot, 61.0),
        (r_bar, 61.0),
        (r_bar, 79.0),
        (x_slot, 79.0),
        (x_slot, 100.0),
        (half_width_mm, 100.0),
    ]
    out.append(svg_path_from_world_pts(left_pts_w, tr, closed=True, fill=leaf_fill, stroke=PALETTE["ink"], stroke_w=lw("object")))
    out.append(svg_path_from_world_pts(right_pts_w, tr, closed=True, fill=leaf_fill, stroke=PALETTE["ink"], stroke_w=lw("object")))

    # Subtle leaf-to-knuckle parting line along X = +/-7.3 mm where bridges join
    for z0, z1 in ((0.0, 19.0), (41.0, 59.0), (81.0, 100.0)):
        ax, ay = tr.pt(-x_slot, z0)
        bx, by = tr.pt(-x_slot, z1)
        out.append(f'<line x1="{ax:.2f}" y1="{ay:.2f}" x2="{bx:.2f}" y2="{by:.2f}" stroke="{PALETTE["ink"]}" stroke-width="{lw("hatch"):.2f}" stroke-dasharray="6,5" />')
    for z0, z1 in ((21.0, 39.0), (61.0, 79.0)):
        ax, ay = tr.pt(x_slot, z0)
        bx, by = tr.pt(x_slot, z1)
        out.append(f'<line x1="{ax:.2f}" y1="{ay:.2f}" x2="{bx:.2f}" y2="{by:.2f}" stroke="{PALETTE["ink"]}" stroke-width="{lw("hatch"):.2f}" stroke-dasharray="6,5" />')

    # 8 staggered countersunk screw holes
    r_csk = tr.d(csk_dia_mm * 0.5)
    r_bore = tr.d(bore_dia_mm * 0.5)
    ch = r_csk + mm(1.2)
    for h in holes_spec:
        hx, hz = float(h["xz_mm"][0]), float(h["xz_mm"][1])
        cx, cy = tr.pt(hx, hz)
        hid = h["id"]
        # Outer countersink cone bevel wash
        out.append(
            f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r_csk:.2f}" fill="#ede2c4" '
            f'stroke="{PALETTE["ink"]}" stroke-width="{lw("detail"):.2f}" />'
        )
        # Inner through-bore (white paper showing through)
        out.append(
            f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r_bore:.2f}" fill="#ffffff" '
            f'stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />'
        )
        # Fine crosshair
        out.append(
            f'<line x1="{cx - ch:.2f}" y1="{cy:.2f}" x2="{cx + ch:.2f}" y2="{cy:.2f}" '
            f'stroke="{PALETTE["muted"]}" stroke-width="{lw("hatch"):.2f}" />'
            f'<line x1="{cx:.2f}" y1="{cy - ch:.2f}" x2="{cx:.2f}" y2="{cy + ch:.2f}" '
            f'stroke="{PALETTE["muted"]}" stroke-width="{lw("hatch"):.2f}" />'
        )
        if show_hole_labels:
            # Place label neatly inboard (towards barrel) so outer edges stay clean
            inboard_dx = r_csk + mm(1.4) if hx < 0 else -(r_csk + mm(1.4))
            anchor = "start" if hx < 0 else "end"
            out.append(
                f'<text x="{cx + inboard_dx:.2f}" y="{cy + 5.5:.2f}" text-anchor="{anchor}" '
                f'font-family="Open Sans, sans-serif" font-weight="600" font-size="16" '
                f'fill="{PALETTE["ink"]}">{esc(hid)}</text>'
            )

    out.append("</g>")
    return "\n".join(out)


# ---------------------------------------------------------------------------
# 3. SHEET 01 - VALE STANDARD DOOR HINGE (VG_IRN0101 / 30_1001)
# ---------------------------------------------------------------------------

def compute_hinge_holes(half_width_mm: float, screw_spec: dict) -> list[dict]:
    """Compute exact 8 staggered 180-deg point-symmetric CSK hole centres from ScrewHoleStandard."""
    out_in = float(screw_spec["OuterColumnInsetFromLeafEdgeMm"])
    inn_in = float(screw_spec["InnerColumnInsetFromLeafEdgeMm"])
    rows_z = [float(z) for z in screw_spec["RowsZMm_On100mmBarrel"]]
    x_out = round(half_width_mm - out_in, 2)
    x_inn = round(half_width_mm - inn_in, 2)
    return [
        {"id": "L1", "xz_mm": [-x_inn, rows_z[0]]},
        {"id": "L2", "xz_mm": [-x_out, rows_z[1]]},
        {"id": "L3", "xz_mm": [-x_inn, rows_z[2]]},
        {"id": "L4", "xz_mm": [-x_out, rows_z[3]]},
        {"id": "R1", "xz_mm": [x_out, rows_z[0]]},
        {"id": "R2", "xz_mm": [x_inn, rows_z[1]]},
        {"id": "R3", "xz_mm": [x_out, rows_z[2]]},
        {"id": "R4", "xz_mm": [x_inn, rows_z[3]]},
    ]


def render_sheet_01(data: dict) -> dict:
    master = data["master"]
    hinges = master["DoorHinges"]
    barrel = hinges["SharedBarrelSpec"]
    screw = hinges["ScrewHoleStandard"]
    projections = hinges["ValeSpecProjections"]
    proj_4 = projections[0]  # 4" x 4" (101.6 mm)
    proj_5 = projections[1]  # 4" x 5" (127.0 mm)
    proj_6 = projections[2]  # 4" x 6" (152.4 mm hero)
    proj_8 = projections[3]  # 4" x 8" (203.2 mm)

    hw_4 = float(proj_4["HalfWidthFromPinClMm"])  # 50.8
    hw_5 = float(proj_5["HalfWidthFromPinClMm"])  # 63.5
    hw_6 = float(proj_6["HalfWidthFromPinClMm"])  # 76.2
    hw_8 = float(proj_8["HalfWidthFromPinClMm"])  # 101.6
    holes_6_vs = compute_hinge_holes(hw_6, screw)

    canvas_w = main_canvas_inner_width_px(has_notes=True, notes_width_mm=94.0)  # 3062 px exact

    # --- TOP BAND SVG: 1:1 Closed Elevation (Left) + 1:1 Folded-Out Plan with exact ValeSpec 4/5/6/8" overlays ---
    top_h = 1480
    # Left 1:1 Closed Elevation centred at x = 285, Z = 50 at y = 730
    tr_el = ScaleTransform(1.0, 1.0, 0.0, 50.0, 285.0, 730.0)
    # Right 1:1 Folded-Out Plan centred at x = 1792, Z = 50 at y = 752 (8" left edge at x = 776 -> 58 px clear of divider!)
    tr_pl = ScaleTransform(1.0, 1.0, 0.0, 50.0, 1792.0, 752.0)

    top_parts = [
        svg_cad_defs(),
        # Subtle divider between Elevation and Folded-Out Plan at x = 718 (generous white buffer on both sides!)
        f'<line x1="718" y1="30" x2="718" y2="{top_h - 30}" stroke="{PALETTE["grid"]}" stroke-width="1.5" />',
        svg_view_banner(40, 34, "CLOSED FRONT ELEVATION", "1:1 @ ISO A3 | DXF VG_IRN0101"),
        svg_view_banner(748, 34, 'FOLDED-OUT PLAN (180\u00b0 FLAT) - VALESPEC 4" x 6" HERO', "1:1 @ ISO A3"),
    ]

    # 1:1 Closed Front Elevation
    top_parts.append(svg_centreline(tr_el.x(0), tr_el.y(112), tr_el.x(0), tr_el.y(-12)))
    top_parts.append(draw_hinge_barrel_svg(tr_el, barrel, include_flat_caps=True, knuckle_ownership_labels=False))
    # Section cut line A-A across Z = 50 mm
    top_parts.append(svg_section_line(tr_el.x(-14), tr_el.y(50), tr_el.x(14), tr_el.y(50), "A", arrow_dir=(0.0, -1.0)))
    # Elevation dims (#9b3b3b) - offset 100.0 label cleanly above black section A arrow (V2A-F4)
    top_parts.append(svg_dim_v(tr_el.y(102.1), tr_el.y(-2.1), tr_el.x(-22.5), tr_el.x(-6.3), label="104.2 mm"))
    top_parts.append(svg_dim_v(tr_el.y(100.0), tr_el.y(0.0), tr_el.x(-13.5), tr_el.x(-6.3), label="100.0", label_dy=-195.0))
    # Knuckle & washer chain on Right of elevation
    z_chain = [100.0, 81.0, 79.0, 61.0, 59.0, 41.0, 39.0, 21.0, 19.0, 0.0]
    y_chain = [tr_el.y(z) for z in z_chain]
    x_refs = [tr_el.x(6.3)] * len(z_chain)
    lbl_chain = ["19", "", "18", "", "18", "", "18", "", "19"]
    top_parts.append(svg_dim_chain_v(y_chain, tr_el.x(14.5), x_refs, lbl_chain, text_left=False, font_px=16.5))
    top_parts.append(svg_dim_h(tr_el.x(-6.3), tr_el.x(6.3), tr_el.y(113.0), tr_el.y(100.0), label="\u00d812.6", font_px=17.5))
    top_parts.append(
        svg_callout_leader(
            tr_el.pt(5.34, 101.05),
            tr_el.pt(15.5, 108.5),
            tr_el.x(20.5),
            "Flat Pin Cap",
            "\u00d810.69 x 2.10 mm",
            font_px=15.0,
        )
    )
    top_parts.append(
        svg_callout_leader(
            tr_el.pt(6.3, 80.0),
            tr_el.pt(16.5, 85.0),
            tr_el.x(20.5),
            "4x Bronze Washers",
            "2.0 mm (Z=20/40/60/80)",
            font_px=14.5,
        )
    )

    # 1:1 Folded-Out Plan (Exact ValeSpec Hero 4" x 6" = 152.4 mm solid + 4", 5", 8" dashed projection overlays)
    top_parts.append(svg_centreline(tr_pl.x(0), tr_pl.y(112), tr_pl.x(0), tr_pl.y(-14)))
    top_parts.append(svg_centreline(tr_pl.x(-107.5), tr_pl.y(50), tr_pl.x(107.5), tr_pl.y(50)))

    # 8" (203.2 mm ValeSpec / 203 mm grid) outer dashed envelope (drawn first behind solid hero leaf)
    x8_l, y8_t = tr_pl.pt(-hw_8, 100.0)
    x8_r, y8_b = tr_pl.pt(hw_8, 0.0)
    top_parts.append(
        f'<rect x="{x8_l:.2f}" y="{y8_t:.2f}" width="{x8_r - x8_l:.2f}" height="{y8_b - y8_t:.2f}" '
        f'fill="#fdf9f3" fill-opacity="0.55" stroke="{PALETTE["terracotta"]}" stroke-width="2.0" stroke-dasharray="14,7" />'
    )
    # Highlight 28.0 mm fixed mortise fixing band on Left side of Hero 6" leaf
    xfb_l, yfb_t = tr_pl.pt(-hw_6, 100.0)
    xfb_r, yfb_b = tr_pl.pt(-(hw_6 - 28.0), 0.0)
    # Draw Hero 4" x 6" (152.4 mm) solid leaves & barrel
    top_parts.append(
        draw_folded_out_leaves_svg(
            tr_pl,
            barrel,
            holes_6_vs,
            half_width_mm=hw_6,
            bore_dia_mm=screw["ThroughBoreDiameterMm"],
            csk_dia_mm=screw["CountersinkOuterDiameterNominalMm"],
        )
    )
    # Subtle translucent fixing-band tint inside Left outer 28 mm
    top_parts.append(
        f'<rect x="{xfb_l:.2f}" y="{yfb_t:.2f}" width="{xfb_r - xfb_l:.2f}" height="{yfb_b - yfb_t:.2f}" '
        f'fill="{PALETTE["glazing_blue"]}" fill-opacity="0.07" stroke="{PALETTE["glazing_blue"]}" '
        f'stroke-width="1.4" stroke-dasharray="8,5" />'
    )
    top_parts.append(draw_hinge_barrel_svg(tr_pl, barrel, include_flat_caps=True, knuckle_ownership_labels=True))

    # Inner dashed overlays for exact ValeSpec 4" (101.6 mm -> +/-50.8) and 5" (127.0 mm -> +/-63.5)
    for half_w, tag, col, dash in (
        (hw_4, '4" (101.6 mm)', PALETTE["glazing_blue"], "12,6"),
        (hw_5, '5" (127.0 mm)', PALETTE["muted"], "7,5"),
    ):
        for sx in (-half_w, half_w):
            px = tr_pl.x(sx)
            top_parts.append(
                f'<line x1="{px:.2f}" y1="{tr_pl.y(100.0):.2f}" x2="{px:.2f}" y2="{tr_pl.y(0.0):.2f}" '
                f'stroke="{col}" stroke-width="1.8" stroke-dasharray="{dash}" />'
            )
        lx = tr_pl.x(half_w)
        top_parts.append(
            f'<text x="{lx - 6:.2f}" y="{tr_pl.y(95.0):.2f}" text-anchor="end" '
            f'font-family="Open Sans, sans-serif" font-weight="600" font-size="14.2" '
            f'fill="{col}">{esc(tag)}</text>'
        )

    # 8" warning tag inside right 8" extension bay
    x8_mid = 0.5 * (hw_6 + hw_8)  # 88.9 mm
    top_parts.append(
        f'<text x="{tr_pl.x(x8_mid):.2f}" y="{tr_pl.y(53.0):.2f}" text-anchor="middle" '
        f'font-family="Open Sans, sans-serif" font-weight="600" font-size="16" '
        f'fill="{PALETTE["terracotta"]}">8" PROJ.</text>'
        f'<text x="{tr_pl.x(x8_mid):.2f}" y="{tr_pl.y(46.0):.2f}" text-anchor="middle" '
        f'font-family="Open Sans, sans-serif" font-weight="300" font-size="14.5" '
        f'fill="{PALETTE["terracotta"]}">(203.2 mm)</text>'
        f'<text x="{tr_pl.x(x8_mid):.2f}" y="{tr_pl.y(39.5):.2f}" text-anchor="middle" '
        f'font-family="Open Sans, sans-serif" font-weight="600" font-size="13.5" '
        f'fill="{PALETTE["amber_ink"]}">SN. ARCH WARN</text>'
    )
    # Left 8" extension label
    top_parts.append(
        f'<text x="{tr_pl.x(-x8_mid):.2f}" y="{tr_pl.y(50.0):.2f}" text-anchor="middle" '
        f'font-family="Open Sans, sans-serif" font-weight="300" font-size="14.5" '
        f'fill="{PALETTE["terracotta"]}">8" Envelope</text>'
    )

    # Top projection dimension ladder on Folded-Out Plan (cleanly below view banner!)
    top_parts.append(svg_dim_h(tr_pl.x(-hw_8), tr_pl.x(hw_8), tr_pl.y(116.5), tr_pl.y(100.0), label='8" ValeSpec Projection: 203.2 mm (203 mm on 1 mm grid)', font_px=18.0))
    top_parts.append(svg_dim_h(tr_pl.x(-hw_6), tr_pl.x(hw_6), tr_pl.y(108.5), tr_pl.y(100.0), label='Hero 4" x 6" ValeSpec Width: 152.4 mm (152 mm on 1 mm grid)', font_px=18.0))

    # Bottom dimensions: Fixing band (28.0 mm) + Clear throwing throat (44.4 mm) + Net leaf (68.9 mm) + Half-width (76.2 mm)
    top_parts.append(svg_dim_h(tr_pl.x(-hw_6), tr_pl.x(-(hw_6 - 9.0)), tr_pl.y(-6.5), tr_pl.y(12.0), label="9.0", text_above=False, font_px=16.0))
    top_parts.append(svg_dim_h(tr_pl.x(-hw_6), tr_pl.x(-(hw_6 - 18.5)), tr_pl.y(-14.5), tr_pl.y(0.0), label="18.5 Inner Col", text_above=False, font_px=16.0))
    top_parts.append(svg_dim_h(tr_pl.x(-hw_6), tr_pl.x(-(hw_6 - 28.0)), tr_pl.y(-22.5), tr_pl.y(0.0), label="28.0 Fixed Fixing Band", text_above=False, font_px=16.0))
    top_parts.append(svg_dim_h(tr_pl.x(-(hw_6 - 24.5)), tr_pl.x(-7.3), tr_pl.y(-6.5), tr_pl.y(0.0), label='44.4 Clear Throat (6")', text_above=False, font_px=16.0))
    top_parts.append(svg_dim_h(tr_pl.x(7.3), tr_pl.x(hw_6), tr_pl.y(-6.5), tr_pl.y(0.0), label="68.9 Net Flat Leaf", text_above=False, font_px=16.5))
    top_parts.append(svg_dim_h(tr_pl.x(0.0), tr_pl.x(hw_6), tr_pl.y(-16.5), tr_pl.y(0.0), label="76.2 Half-Width (Pin CL)", text_above=False, font_px=16.5))

    # Right-side vertical screw row dimension chain (Z = 100, 88.0, 62.5, 37.5, 12.0, 0.0)
    z_rows = [100.0, 88.0, 62.5, 37.5, 12.0, 0.0]
    top_parts.append(
        svg_dim_chain_v(
            [tr_pl.y(z) for z in z_rows],
            tr_pl.x(111.0),
            [tr_pl.x(hw_8)] * len(z_rows),
            ["12.0", "25.5", "25.0", "25.5", "12.0"],
            text_left=False,
            font_px=17.0,
        )
    )
    # Overall 100.0 mm CAD barrel height on outer right
    top_parts.append(svg_dim_v(tr_pl.y(100.0), tr_pl.y(0.0), tr_pl.x(120.0), tr_pl.x(hw_8), label="100.0 CAD (4\")", text_left=False, font_px=17.5))

    # 1:1 Scale bar neatly inside Left Elevation column
    top_parts.append(
        svg_scale_bar(
            x=36,
            y=1352,
            scale_num=1,
            scale_denom=1,
            ticks_world_mm=[0, 10, 20, 30, 40, 50],
            title="SCALE BAR (1:1 VIEWS)",
            unit_mode="mm",
        )
    )
    top_parts.append(svg_edge_labels((28, 80, 3034, 1300), left="LEFT LEAF (K1, K3, K5)", right="RIGHT LEAF (K2, K4)"))

    top_svg = (
        f'<svg viewBox="0 0 {canvas_w} {top_h}" width="{canvas_w}" height="{top_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{canvas_w}px; height:{top_h}px; display:block; flex:0 0 auto; '
        f'border:1.5px solid {PALETTE["grid"]}; background:#ffffff;">\n'
        + "\n".join(top_parts)
        + "\n</svg>"
    )

    # --- BOTTOM-LEFT SVG: ENLARGED 3:1 CROSS-SECTION A-A THROUGH KNUCKLE, CSK HOLE & DOUBLE-CHOPPED MORTISE ---
    sec_w = 1380
    sec_h = 850
    tr_s = ScaleTransform(3.0, 1.0, 0.0, 2.0, 915.0, 340.0)
    sec_parts = [
        svg_cad_defs(),
        svg_view_banner(28, 42, "SECTION A-A - KNUCKLE BARREL, CSK SCREW & DOUBLE-CHOPPED MORTISE", "3:1 @ ISO A3"),
    ]
    bx, by = tr_s.pt(0.0, 2.0)
    r_bar_s = tr_s.d(6.3)
    r_pin_s = tr_s.d(2.8)
    sec_parts.append(
        f'<circle cx="{bx:.2f}" cy="{by:.2f}" r="{r_bar_s:.2f}" fill="url(#hatch-brass)" '
        f'stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />'
    )
    sec_parts.append(
        f'<circle cx="{bx:.2f}" cy="{by:.2f}" r="{r_pin_s:.2f}" fill="#e6d7b0" '
        f'stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />'
    )
    sec_parts.append(svg_centreline(bx - r_bar_s - 35, by, bx + r_bar_s + 100, by))
    sec_parts.append(svg_centreline(bx, by - r_bar_s - 35, bx, by + r_bar_s + 35))

    # Indicative dashed timber mortise recess around both 4.0 mm leaves (DOUBLE-CHOPPED door fixing!)
    sec_parts.append(
        svg_path_from_world_pts(
            [(-29.2, 4.0), (-28.0, 4.0), (-28.0, 0.0), (-11.8, 0.0)],
            tr_s,
            closed=False,
            fill="none",
            stroke=PALETTE["glazing_blue"],
            stroke_w=2.0,
            dasharray="8,5",
        )
    )
    sec_parts.append(
        svg_path_from_world_pts(
            [(7.3, 0.0), (11.5, 0.0)],
            tr_s,
            closed=False,
            fill="none",
            stroke=PALETTE["glazing_blue"],
            stroke_w=2.0,
            dasharray="8,5",
        )
    )

    # Right leaf cut stub (X = +7.3..+10.8 mm, Y = 0..4.0 mm) showing 1.0 mm clearance slot
    r_leaf_pts = [(7.3, 0.0), (10.8, 0.0), (10.8, 4.0), (7.3, 4.0)]
    sec_parts.append(svg_path_from_world_pts(r_leaf_pts, tr_s, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    sec_parts.append(svg_break_line_v(tr_s.x(10.8), tr_s.y(5.5), tr_s.y(-1.5)))

    # Left leaf inner stub attached to barrel/slot (X = -10.2..-7.3 mm, Y = 0..4.0 mm)
    li_pts = [(-10.2, 0.0), (-7.3, 0.0), (-7.3, 4.0), (-10.2, 4.0)]
    sec_parts.append(svg_path_from_world_pts(li_pts, tr_s, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    sec_parts.append(svg_break_line_v(tr_s.x(-10.2), tr_s.y(5.5), tr_s.y(-1.5)))

    # Left leaf outer fixing zone (broken past clear throat): CSK hole centred at X = -19.0 mm, outer edge at -28.0 mm
    xc = -19.0
    csk_left = [
        (xc - 9.0, 0.0),
        (xc - 2.75, 0.0),
        (xc - 2.75, 0.75),
        (xc - 6.0, 4.0),
        (xc - 9.0, 4.0),
    ]
    csk_right = [
        (xc + 2.75, 0.0),
        (xc + 7.2, 0.0),
        (xc + 7.2, 4.0),
        (xc + 6.0, 4.0),
        (xc + 2.75, 0.75),
    ]
    sec_parts.append(svg_path_from_world_pts(csk_left, tr_s, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    sec_parts.append(svg_path_from_world_pts(csk_right, tr_s, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    sec_parts.append(svg_break_line_v(tr_s.x(xc + 7.2), tr_s.y(5.5), tr_s.y(-1.5)))
    sec_parts.append(
        f'<line x1="{tr_s.x(xc - 6.0):.2f}" y1="{tr_s.y(4.0):.2f}" x2="{tr_s.x(xc + 6.0):.2f}" y2="{tr_s.y(4.0):.2f}" '
        f'stroke="{PALETTE["ink"]}" stroke-width="{lw("hatch"):.2f}" stroke-dasharray="6,5" />'
        f'<line x1="{tr_s.x(xc - 2.75):.2f}" y1="{tr_s.y(0.75):.2f}" x2="{tr_s.x(xc + 2.75):.2f}" y2="{tr_s.y(0.75):.2f}" '
        f'stroke="{PALETTE["ink"]}" stroke-width="{lw("detail"):.2f}" />'
    )
    sec_parts.append(svg_centreline(tr_s.x(xc), tr_s.y(8.5), tr_s.x(xc), tr_s.y(-4.5)))

    # Dashed indicative UK No. 10/12 CSK wood screw profile seated flush
    screw_pts = [
        (xc - 5.5, 3.8),
        (xc + 5.5, 3.8),
        (xc + 2.45, 0.75),
        (xc + 2.45, -3.6),
        (xc - 2.45, -3.6),
        (xc - 2.45, 0.75),
    ]
    sec_parts.append(svg_path_from_world_pts(screw_pts, tr_s, closed=True, fill="none", stroke=PALETTE["glazing_blue"], stroke_w=1.6, dasharray="8,5"))

    # Crisp #9b3b3b dimensions on 3:1 cross-section (zero overlap!)
    sec_parts.append(svg_dim_h(tr_s.x(xc - 6.0), tr_s.x(xc + 6.0), tr_s.y(7.4), tr_s.y(4.0), label="\u00d812.0 CSK (12.41 meas.)", font_px=16.5))
    sec_parts.append(svg_dim_h(tr_s.x(xc - 2.75), tr_s.x(xc + 2.75), tr_s.y(-4.6), tr_s.y(0.0), label="\u00d85.5 Bore", text_above=False, font_px=16.5))
    sec_parts.append(svg_dim_h(tr_s.x(xc - 9.0), tr_s.x(xc), tr_s.y(-8.2), tr_s.y(0.0), label="9.0 Edge Inset", text_above=False, font_px=16.0))
    sec_parts.append(svg_dim_v(tr_s.y(4.0), tr_s.y(0.0), tr_s.x(xc - 10.2), tr_s.x(xc - 9.0), label="4.0 Chop", font_px=16.5))
    sec_parts.append(svg_dim_h(tr_s.x(-6.3), tr_s.x(6.3), tr_s.y(9.8), tr_s.y(2.0), label="\u00d812.60 Barrel", font_px=17.0))
    # 1.0 mm slot dim cleanly offset right of diagonal red tick slash (V2A-F4)
    sec_parts.append(svg_dim_h(tr_s.x(6.3), tr_s.x(7.3), tr_s.y(6.8), tr_s.y(4.0), label="1.0", font_px=15.5, label_dx=52.0))
    sec_parts.append(
        f'<line x1="{tr_s.x(7.3) + mm(1.4):.2f}" y1="{tr_s.y(6.8):.2f}" x2="{tr_s.x(7.3) + 52.0:.2f}" y2="{tr_s.y(6.8):.2f}" '
        f'stroke="{PALETTE["dim_red"]}" stroke-width="{lw("dim"):.2f}" />'
    )
    # 90 deg included cone angle cleanly labelled inside open cone
    ax_csk, ay_csk = tr_s.pt(xc, -2.0)
    sec_parts.append(svg_dim_angle(ax_csk, ay_csk, tr_s.d(4.1), -135, -45, "90\u00b0", sweep_cw=True, font_px=16.0, label_r_offset_mm=1.2))

    # Leaders routed cleanly into open white space below the leaves
    sec_parts.append(
        svg_callout_leader(
            tr_s.pt(xc + 2.75, 0.38),
            tr_s.pt(xc + 8.5, -7.8),
            tr_s.x(-9.5),
            "3.25 mm Cone + 0.75 mm Land",
            "Clears UK No. 10 (4.88) & No. 12 wood screws",
            font_px=15.5,
        )
    )
    sec_parts.append(
        svg_callout_leader(
            tr_s.pt(7.3, 0.2),
            tr_s.pt(9.0, -7.8),
            tr_s.x(7.8),
            "1.0 mm Radial Slot",
            "X = +/-7.3 mm from Pin CL",
            font_px=15.5,
        )
    )
    # Explicit Door Hinge Double-Chopped Fixing Callout Box in bottom-right pocket (clear of leaders & scale bar!)
    sec_parts.append(
        f'<rect x="708" y="716" width="648" height="114" fill="#eef5fa" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.8" />'
        f'<text x="726" y="746" font-family="Open Sans, sans-serif" font-weight="600" font-size="16.5" fill="{PALETTE["ink"]}">DOOR HINGE FIXING: DOUBLE-CHOPPED</text>'
        f'<text x="726" y="775" font-family="Open Sans, sans-serif" font-weight="400" font-size="15" fill="{PALETTE["body"]}">4.0 mm mortise routed/chiselled into BOTH door frame &amp; door leaf.</text>'
        f'<text x="726" y="803" font-family="Open Sans, sans-serif" font-weight="300" font-size="14.5" fill="{PALETTE["glazing_blue"]}">Window casements contrast: double-let into casement ONLY (Sheets 04, 05 &amp; 06).</text>'
    )
    sec_parts.append(
        svg_scale_bar(
            x=32,
            y=742,
            scale_num=3,
            scale_denom=1,
            ticks_world_mm=[0, 5, 10, 15],
            title="SCALE BAR - SECTION A-A",
            unit_mode="mm",
        )
    )

    sec_svg = (
        f'<svg viewBox="0 0 {sec_w} {sec_h}" width="{sec_w}" height="{sec_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{sec_w}px; height:{sec_h}px; display:block; flex:0 0 auto; '
        f'border:1.5px solid {PALETTE["grid"]}; background:#ffffff;">\n'
        + "\n".join(sec_parts)
        + "\n</svg>"
    )

    # --- BOTTOM-RIGHT TABLES: EXACT VALESPEC PROJECTION & FINISH SCHEDULES ---
    proj_rows = []
    for p in projections:
        proj_rows.append([
            p["ImperialNominal"],
            f'{fmt_mm(p["ValeSpecOpenWidthMm"], 1, False)} x {fmt_mm(p["ValeSpecBarrelHeightMm"], 0, False)} mm',
            f'{fmt_mm(p["CadGridOpenWidthMm"], 0, False)} mm',
            fmt_mm(p["NetFlatLeafWidthMm"], 1),
            fmt_mm(p["ClearThroatMm"], 1),
            p["Application"],
        ])
    proj_table = html_schedule_table(
        headers=["NOMINAL", "VALESPEC EXACT", "1 mm GRID", "NET LEAF", "THROAT", "DOOR APPLICATION / VALESPEC RULE"],
        rows=proj_rows,
        col_classes=["code-cell", "num", "num", "num", "num", ""],
        alert_row_indices={3},
    )

    # Build Finishes table with inline swatch chips
    fin_rows_html = []
    for f in hinges["Finishes"]:
        r, g, b = f["Rgb"]
        sw_style = f"display:inline-block;width:16px;height:16px;border:1.5px solid #172b3a;background:rgb({r},{g},{b});vertical-align:middle;margin-right:8px;"
        note_s = f.get("Note", f["EdgeCode"])
        fin_rows_html.append(
            "<tr>"
            f'<td class="code-cell"><span style="{sw_style}"></span>{esc(f["ValeSpecName"])}</td>'
            f'<td>{esc(f["Tier"])}</td>'
            f'<td class="tnum">{esc(f["MatCode"])}</td>'
            f'<td class="tnum">{esc(note_s)}</td>'
            "</tr>"
        )
    fin_table = (
        '<table class="na-table compact-table">'
        "<thead><tr><th>FINISH</th><th>TIER</th><th>CORESU MATERIAL CODE (SSOT)</th><th>EDGE / AUDIT NOTE</th></tr></thead>"
        f'<tbody>{"".join(fin_rows_html)}</tbody></table>'
    )

    main_html = (
        html_section_heading("1. ORTHOGRAPHIC ELEVATION & FOLDED-OUT PROJECTION ENVELOPES", "True Scale 1:1 @ ISO A3 | DXF VG_IRN0101 + Exact ValeSpec Projections")
        + top_svg
        + '<div class="s1-bottom-row">'
        + '<div class="s1-sec-col">'
        + html_section_heading("2. ENLARGED CROSS-SECTION A-A", "3:1 @ ISO A3 | 4.0 mm Leaf, 90\u00b0 CSK & Double-Chopped Mortise")
        + sec_svg
        + "</div>"
        + '<div class="s1-sched-col">'
        + html_section_heading("3. VALESPEC DOOR PROJECTION SCHEDULE (4\" TO 8\")", "Fixed 28.0 mm Outer Mortise Band | 100.0 mm CAD Barrel")
        + proj_table
        + '<div style="height:14px;"></div>'
        + html_section_heading("4. IRONMONGERY FINISH SCHEDULE (SSOT v1.15.0)", "Edge: MTE102__SoftBlack__L20")
        + fin_table
        + "</div>"
        + "</div>"
    )

    notes = [
        NoteGroup(
            heading="VG03 PRECISION & SOURCE",
            notes=[
                CodedNote(
                    "TD01",
                    "1 mm Grid & 0.2 mm Curve Rule",
                    "Confirmed by Adam (01-Dec-2026): ironmongery uses a 1.0 mm primary grid with curve segments down to 0.2 mm and 22.5 deg smooth threshold.",
                ),
                CodedNote(
                    "TD02",
                    "Simonswerk Door Hinge Parity",
                    "Architectural door hinge (VG_IRN0101 Basic, Simonswerk): 100.00 mm ValeSpec CAD barrel height (101.6 mm imp. nom.), dia 12.60 mm, 5 knuckles (19/18/18/18/19 mm), 4x 2.00 mm washers, dia 10.69 x 2.10 mm caps.",
                ),
            ],
        ),
        NoteGroup(
            heading="PROJECTION & DOOR FIXING LOGIC",
            notes=[
                CodedNote(
                    "TD03",
                    "ValeSpec Projection Series (4\" to 8\")",
                    "Exact ValeSpec open widths: 4\" (101.6 mm / 102 grid), 5\" (127.0 mm), 6\" (152.4 mm / 152 grid), 8\" (203.2 mm / 203 grid). Outer 28.0 mm screw band stays constant while extra leaf width extends the solid-brass clear throat (19.0 / 31.7 / 44.4 / 69.8 mm).",
                ),
                CodedNote(
                    "TD04",
                    "8-Hole Staggered CSK Standard",
                    "8 countersunk holes (4 per leaf, 180 deg point-symmetric: outer 9.0 mm, inner 18.5 mm from leaf edge, Z = 88.0/62.5/37.5/12.0 mm; RMS 0.381 mm @ 0.5 mm grid). Dia 5.5 mm bore & 12.0 mm (12.41 meas.) 90 deg CSK clear UK No. 10/12 wood screws.",
                ),
                CodedNote(
                    "TD05",
                    "Door Hinge Fixing - Double-Chopped",
                    "Per Vale workshop standard (Adam, 01-Dec-2026), door hinges are DOUBLE-CHOPPED: a 4.0 mm single-leaf mortise is routed/chiselled into BOTH the outer door frame and the door leaf. Contrasts with window casements, which are double-let into the casement ONLY (Sheets 04, 05 & 06).",
                ),
                CodedNote(
                    "TD06",
                    "Object Library 2.1 Door Family",
                    "Standard Door Hinge family (VG_IRN0101): 30_1001 (4\" x 4\"), 30_1006 (4\" x 5\"), 30_1007 (4\" x 6\"), 30_1008 (4\" x 8\"). 8\" projection triggers ValeSpec WARN_HINGE_PROJECTION_8 (Senior Architect confirmation).",
                ),
            ],
        ),
    ]

    extra_css = """
.s1-bottom-row { display: flex; gap: 28px; align-items: flex-start; }
.s1-sec-col { flex: 0 0 1380px; width: 1380px; }
.s1-sched-col { flex: 1 1 auto; min-width: 0; }
.s1-sched-col .na-table th { font-size: 15.0px; padding: 8px 9px; }
.s1-sched-col .na-table td { font-size: 15.0px; padding: 7px 9px; line-height: 1.24; }
"""

    return write_and_render_sheet(
        html_path=OUT_SHEETS_DIR / "VG03_TD_01__Vale_Standard_Hinge.html",
        png_path=OUT_SHEETS_DIR / "VG03_TD_01__Vale_Standard_Hinge.png",
        header=HeaderSpec(
            eyebrow="NOBLE ARCHITECTURE \u00b7 VALE DETAIL LIBRARY (VG03) \u00b7 DOOR IRONMONGERY TECHNICAL SPECIFICATION",
            title="VALE STANDARD DOOR HINGE (VG_IRN0101 / 30_1001)",
            sheet_counter="Sheet 01 of 06",
            right_subtitle="Scale 1:1 / 3:1 @ ISO A3",
            right_meta="Simonswerk 5-Knuckle Door Hinge Series (4\" to 8\" ValeSpec) | Double-Chopped Fixing",
        ),
        title_block=TitleBlockSpec(
            **TITLE_BLOCK_DEFAULTS,
            drawing_title="Vale Standard Door Hinge (VG_IRN0101 / 30_1001)",
            document_id="VG03_TD_01",
            scale="1:1 / 3:1 @ ISO A3",
        ),
        main_html=main_html,
        notes_groups=notes,
        notes_width_mm=94.0,
        extra_css=extra_css,
    )


# ---------------------------------------------------------------------------
# 4. SHEET 02 - VALE DECORATIVE URN DOOR HINGE (VG_IRN0102 / 30_1005)
# ---------------------------------------------------------------------------

def render_sheet_02(data: dict) -> dict:
    master = data["master"]
    cad = data["cad"]
    photo_cal = data["photo_cal"]

    hinges = master["DoorHinges"]
    barrel = hinges["SharedBarrelSpec"]
    screw = hinges["ScrewHoleStandard"]
    proj_6_vs = hinges["ValeSpecProjections"][2]  # 4" x 6" exact ValeSpec (152.4 mm)
    hw_6 = float(proj_6_vs["HalfWidthFromPinClMm"])  # 76.2 mm
    holes_6_vs = compute_hinge_holes(hw_6, screw)

    urn_cad = cad["Region_A_Hinges_Ref01"]["UrnHinge_Green_VG_IRN0102"]
    lathe_32 = urn_cad["TurnedUrnFinial_LatheHalfProfile_Top_mm"]
    proj_6_cal = photo_cal["ValeSpecProjectionFamilySetOut"]["Projections"][2]
    holes_6_cal = proj_6_cal["holes_8x_xz_mm_0p5mm_grid"]

    full_w = main_canvas_inner_width_px(has_notes=False)  # 4002 px exact

    # --- TOP BAND SVG (4002 x 1785 px): Three True 1:1 Aligned Views ---
    z_mid = 50.0
    top_h = 1785
    y_mid_px = 905.0

    # View 1 (Left): 1:1 Closed Front Elevation centred at x = 215
    tr_el = ScaleTransform(1.0, 1.0, 0.0, z_mid, 215.0, y_mid_px)
    # View 2 (Centre): 1:1 Folded-Out CAD Plan centred at x = 1325 (ValeSpec 152.4 mm leaf x = 563..2087)
    tr_pl = ScaleTransform(1.0, 1.0, 0.0, z_mid, 1325.0, y_mid_px)
    # View 3 (Right): 1:1 Photo-to-CAD Proof cropped [-82..+82, -36..+136 mm] = 1640 x 1720 px, centred at x = 3145
    tr_ph = ScaleTransform(1.0, 1.0, 0.0, z_mid, 3145.0, y_mid_px)

    top_finial_w = build_urn_finial_polygon_world(lathe_32, 100.0, direction=+1)
    bot_finial_w = build_urn_finial_polygon_world(lathe_32, 0.0, direction=-1)

    top_parts = [
        svg_cad_defs(),
        f'<line x1="472" y1="22" x2="472" y2="{top_h - 18}" stroke="{PALETTE["grid"]}" stroke-width="1.5" />',
        f'<line x1="2250" y1="22" x2="2250" y2="{top_h - 18}" stroke="{PALETTE["grid"]}" stroke-width="1.5" />',
        svg_view_banner(24, 34, "1. CLOSED ELEVATION", "1:1 | APPROVED CAD"),
        svg_view_banner(502, 34, '2. FOLDED-OUT PLAN (VALESPEC 4" x 6" | 152.4 x 100.0 mm)', "1:1 @ ISO A3"),
        svg_view_banner(2285, 34, "3. REF 04 PHOTO-TO-CAD RECTIFICATION PROOF", "1:1 @ ISO A3 | 150 mm Cal. Datum"),
    ]

    # Shared horizontal datum hairlines linking Z=100, Z=0 across views 1 & 2
    for zd in (100.0, 0.0):
        yd = tr_el.y(zd)
        top_parts.append(
            f'<line x1="25" y1="{yd:.2f}" x2="2240" y2="{yd:.2f}" '
            f'stroke="{PALETTE["grid"]}" stroke-width="1.0" stroke-dasharray="10,8" />'
        )

    # View 1: 1:1 Closed Elevation
    top_parts.append(svg_centreline(tr_el.x(0), tr_el.y(133), tr_el.x(0), tr_el.y(-33)))
    top_parts.append(draw_hinge_barrel_svg(tr_el, barrel, include_flat_caps=False))
    top_parts.append(svg_path_from_world_pts(top_finial_w, tr_el, closed=True, fill="#efe2bf", stroke=PALETTE["ink"], stroke_w=lw("object")))
    top_parts.append(svg_path_from_world_pts(bot_finial_w, tr_el, closed=True, fill="#efe2bf", stroke=PALETTE["ink"], stroke_w=lw("object")))
    top_parts.append(svg_dim_v(tr_el.y(127.25), tr_el.y(-27.25), tr_el.x(-15.5), tr_el.x(-6.72), label="154.51 mm Approved", font_px=17.5))
    top_parts.append(
        svg_dim_chain_v(
            [tr_el.y(127.25), tr_el.y(100.0), tr_el.y(0.0), tr_el.y(-27.25)],
            tr_el.x(14.0),
            [tr_el.x(6.72), tr_el.x(6.3), tr_el.x(6.3), tr_el.x(6.72)],
            ["27.25", "100.00 Barrel", "27.25"],
            text_left=False,
            font_px=17.0,
        )
    )
    top_parts.append(svg_dim_h(tr_el.x(-6.72), tr_el.x(6.72), tr_el.y(-32.5), tr_el.y(-19.12), label="\u00d813.44 Collar", text_above=False, font_px=16.0))
    # Detail A bubble around top urn finial
    top_parts.append(
        svg_detail_bubble(
            tr_el.x(0.0),
            tr_el.y(114.0),
            mm(15.2),
            (tr_el.x(16.5), tr_el.y(127.0)),
            "DETAIL A",
            "4:1 Below",
        )
    )

    # View 2: 1:1 Folded-Out CAD Plan (exact ValeSpec 4" x 6" = 152.4 mm)
    top_parts.append(svg_centreline(tr_pl.x(0), tr_pl.y(132), tr_pl.x(0), tr_pl.y(-32)))
    top_parts.append(svg_centreline(tr_pl.x(-81.0), tr_pl.y(50), tr_pl.x(81.0), tr_pl.y(50)))
    top_parts.append(draw_folded_out_leaves_svg(tr_pl, barrel, holes_6_vs, half_width_mm=hw_6))
    top_parts.append(draw_hinge_barrel_svg(tr_pl, barrel, include_flat_caps=False, knuckle_ownership_labels=True))
    top_parts.append(svg_path_from_world_pts(top_finial_w, tr_pl, closed=True, fill="#efe2bf", stroke=PALETTE["ink"], stroke_w=lw("object")))
    top_parts.append(svg_path_from_world_pts(bot_finial_w, tr_pl, closed=True, fill="#efe2bf", stroke=PALETTE["ink"], stroke_w=lw("object")))

    # Clean dimensions tucked into the open space above/below the 100 mm leaves
    top_parts.append(svg_dim_h(tr_pl.x(-hw_6), tr_pl.x(hw_6), tr_pl.y(131.0), tr_pl.y(100.0), label='152.4 mm ValeSpec Width (4" x 6" | 152 mm grid)', font_px=18.0, halo=True))
    top_parts.append(svg_dim_h(tr_pl.x(-hw_6), tr_pl.x(-7.3), tr_pl.y(108.5), tr_pl.y(100.0), label="68.9 Net Leaf", font_px=17.0))
    top_parts.append(svg_dim_h(tr_pl.x(7.3), tr_pl.x(hw_6), tr_pl.y(108.5), tr_pl.y(100.0), label="68.9 Net Leaf", font_px=17.0))
    top_parts.append(svg_dim_h(tr_pl.x(-hw_6), tr_pl.x(-(hw_6 - 9.0)), tr_pl.y(-8.5), tr_pl.y(12.0), label="9.0", text_above=False, font_px=16.5))
    top_parts.append(svg_dim_h(tr_pl.x(-hw_6), tr_pl.x(-(hw_6 - 18.5)), tr_pl.y(-18.5), tr_pl.y(0.0), label="18.5 Inner Col", text_above=False, font_px=16.5))
    top_parts.append(svg_dim_h(tr_pl.x(hw_6 - 18.5), tr_pl.x(hw_6 - 9.0), tr_pl.y(-8.5), tr_pl.y(12.0), label="9.5", text_above=False, font_px=16.5))
    top_parts.append(svg_dim_h(tr_pl.x(7.3), tr_pl.x(hw_6 - 24.5), tr_pl.y(-18.5), tr_pl.y(0.0), label="44.4 Clear Throat", text_above=False, font_px=16.5))

    # Vertical screw row chain right of CAD plan
    z_rows = [100.0, 88.0, 62.5, 37.5, 12.0, 0.0]
    top_parts.append(
        svg_dim_chain_v(
            [tr_pl.y(z) for z in z_rows],
            tr_pl.x(83.5),
            [tr_pl.x(hw_6)] * len(z_rows),
            ["12.0", "25.5", "25.0", "25.5", "12.0"],
            text_left=False,
            font_px=16.5,
        )
    )
    # Route 8x CSK callout cleanly into open left-top pocket beside top finial
    top_parts.append(
        svg_callout_leader(
            tr_pl.pt(-(hw_6 - 18.5), 88.0),
            tr_pl.pt(-44.0, 120.5),
            tr_pl.x(-40.0),
            "8x Staggered CSK Holes",
            "\u00d812.0 CSK (90\u00b0) / \u00d85.5 Bore",
            font_px=15.5,
        )
    )

    # View 3: 1:1 Embedded Ref 04 Flattened Photo + Exact Vector Overlays (150 x 100 mm calibration datum)
    crop_x = (-82.0, 82.0)
    crop_z = (-36.0, 136.0)
    photo_uri, _ = crop_flattened_photo_b64(PATH_PHOTO_PNG, photo_cal, crop_x, crop_z)
    px0, py0 = tr_ph.pt(crop_x[0], crop_z[1])
    pw = tr_ph.d(crop_x[1] - crop_x[0])   # 1640.0 px exact
    ph = tr_ph.d(crop_z[1] - crop_z[0])   # 1720.0 px exact

    top_parts.append(
        f'<image x="{px0:.2f}" y="{py0:.2f}" width="{pw:.2f}" height="{ph:.2f}" '
        f'href="{photo_uri}" preserveAspectRatio="none" />'
    )
    top_parts.append(
        f'<rect x="{px0:.2f}" y="{py0:.2f}" width="{pw:.2f}" height="{ph:.2f}" '
        f'fill="none" stroke="{PALETTE["ink"]}" stroke-width="2.0" />'
    )
    # Vector Overlay: 150 x 100 mm photo calibration boundary (crisp emerald green)
    ox0, oy0 = tr_ph.pt(-75.0, 100.0)
    ox1, oy1 = tr_ph.pt(75.0, 0.0)
    top_parts.append(
        f'<rect x="{ox0:.2f}" y="{oy0:.2f}" width="{ox1 - ox0:.2f}" height="{oy1 - oy0:.2f}" '
        f'fill="none" stroke="#22c55e" stroke-width="2.4" />'
    )
    # Vector Overlay: Approved ValeSpec CAD barrel + 32-pt finials (crisp cyan)
    bx0, by0 = tr_ph.pt(-6.3, 100.0)
    bx1, by1 = tr_ph.pt(6.3, 0.0)
    top_parts.append(
        f'<rect x="{bx0:.2f}" y="{by0:.2f}" width="{bx1 - bx0:.2f}" height="{by1 - by0:.2f}" '
        f'fill="none" stroke="#00e5ff" stroke-width="2.2" />'
    )
    for zw in (20.0, 40.0, 60.0, 80.0):
        yw = tr_ph.y(zw)
        top_parts.append(f'<line x1="{bx0:.2f}" y1="{yw:.2f}" x2="{bx1:.2f}" y2="{yw:.2f}" stroke="#00e5ff" stroke-width="1.6" stroke-dasharray="6,4" />')
    top_parts.append(svg_path_from_world_pts(top_finial_w, tr_ph, closed=True, fill="none", stroke="#00e5ff", stroke_w=2.2))
    top_parts.append(svg_path_from_world_pts(bot_finial_w, tr_ph, closed=True, fill="none", stroke="#00e5ff", stroke_w=2.2))

    # Vector Overlay: 8x symmetric CSK (Ø12.0) & through-bore (Ø5.5) circles on calibration datum
    for h in holes_6_cal:
        cx, cy = tr_ph.pt(float(h["xz_mm"][0]), float(h["xz_mm"][1]))
        top_parts.append(
            f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{tr_ph.d(6.0):.2f}" fill="none" stroke="#ff4d6d" stroke-width="2.2" />'
            f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{tr_ph.d(2.75):.2f}" fill="none" stroke="#00e5ff" stroke-width="1.8" stroke-dasharray="5,4" />'
            f'<line x1="{cx - 10:.2f}" y1="{cy:.2f}" x2="{cx + 10:.2f}" y2="{cy:.2f}" stroke="#ff4d6d" stroke-width="1.6" />'
            f'<line x1="{cx:.2f}" y1="{cy - 10:.2f}" x2="{cx:.2f}" y2="{cy + 10:.2f}" stroke="#ff4d6d" stroke-width="1.6" />'
        )

    # Photo apex annotation callouts directly on clean photo background
    top_parts.append(
        f'<line x1="{tr_ph.x(-14):.2f}" y1="{tr_ph.y(132.11):.2f}" x2="{tr_ph.x(18):.2f}" y2="{tr_ph.y(132.11):.2f}" '
        f'stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="8,5" />'
        f'<rect x="{tr_ph.x(19):.2f}" y="{tr_ph.y(135.5):.2f}" width="600" height="58" rx="4" fill="#172b3a" fill-opacity="0.88" />'
        f'<text x="{tr_ph.x(20.5):.2f}" y="{tr_ph.y(132.5):.2f}" font-family="Open Sans, sans-serif" font-weight="600" font-size="15.5" fill="#ffffff">Ref 04 Sample Apex Z = +132.1 mm (Ref. Only)</text>'
        f'<text x="{tr_ph.x(20.5):.2f}" y="{tr_ph.y(130.3):.2f}" font-family="Open Sans, sans-serif" font-weight="300" font-size="14.2" fill="#4ade80">APPROVED ValeSpec CAD Tip Z = +127.25 mm (Modelled)</text>'
    )
    # Compact overlay legend strip along bottom-left of photo
    top_parts.append(
        f'<rect x="{px0 + 18:.2f}" y="{py0 + ph - 72:.2f}" width="1310" height="54" rx="4" fill="#172b3a" fill-opacity="0.88" />'
        f'<text x="{px0 + 34:.2f}" y="{py0 + ph - 39:.2f}" font-family="Open Sans, sans-serif" font-weight="400" font-size="15.0" fill="#ffffff">'
        f'<tspan fill="#4ade80" font-weight="600">GREEN:</tspan> 150.0 x 100.0 mm Cal. Datum (152.4 ValeSpec)   '
        f'<tspan fill="#38e8ff" font-weight="600">CYAN:</tspan> Approved CAD 32-pt Finials   '
        f'<tspan fill="#ff758f" font-weight="600">RED:</tspan> 8x \u00d812.0 CSK (RMS 0.381 mm)'
        f'</text>'
    )

    top_svg = (
        f'<svg viewBox="0 0 {full_w} {top_h}" width="{full_w}" height="{top_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{full_w}px; height:{top_h}px; display:block; flex:0 0 auto; '
        f'border:1.5px solid {PALETTE["grid"]}; background:#ffffff;">\n'
        + "\n".join(top_parts)
        + "\n</svg>"
    )

    # --- BOTTOM-LEFT SVG (1860 x 735 px): 4:1 HORIZONTAL APPROVED TURNED URN FINIAL LATHE PROFILE ---
    fin_w = 1860
    fin_h = 735
    tr_f = ScaleTransform(4.0, 1.0, 0.0, 0.0, 230.0, 432.0)
    fin_parts = [
        svg_cad_defs(),
        svg_view_banner(26, 32, "DETAIL A - APPROVED VALESPEC CAD 32-POINT URN FINIAL LATHE PROFILE", "4:1 @ ISO A3 | 0.2 mm Curve Res."),
    ]

    # Barrel top stub (Z = -3.0..0.0, R = +/-6.30)
    stub_pts = [(-3.0, -6.3), (0.0, -6.3), (0.0, 6.3), (-3.0, 6.3)]
    fin_parts.append(svg_path_from_world_pts(stub_pts, tr_f, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    fin_parts.append(svg_break_line_v(tr_f.x(-3.0), tr_f.y(7.2), tr_f.y(-7.2)))

    # Lathe centreline
    fin_parts.append(svg_centreline(tr_f.x(-4.0), tr_f.y(0.0), tr_f.x(34.0), tr_f.y(0.0)))

    # Exact 32-point APPROVED ValeSpec CAD finial polygon
    upper_half = [(float(p["z_above_barrel_top_mm"]), float(p["radius_mm"])) for p in lathe_32]
    lower_half = [(float(p["z_above_barrel_top_mm"]), -float(p["radius_mm"])) for p in reversed(lathe_32)]
    fin_parts.append(
        svg_path_from_world_pts(
            upper_half + lower_half,
            tr_f,
            closed=True,
            fill="#f5ebd1",
            stroke=PALETTE["ink"],
            stroke_w=lw("object"),
        )
    )
    for z_ring, r_ring in ((2.1, 5.34), (4.27, 3.55), (5.25, 3.05), (18.75, 6.72), (19.12, 6.72), (24.28, 1.76)):
        xr = tr_f.x(z_ring)
        fin_parts.append(
            f'<line x1="{xr:.2f}" y1="{tr_f.y(r_ring):.2f}" x2="{xr:.2f}" y2="{tr_f.y(-r_ring):.2f}" '
            f'stroke="{PALETTE["brass_ink"]}" stroke-width="1.2" stroke-opacity="0.55" />'
        )
    for p in lathe_32:
        vx, vy = tr_f.pt(float(p["z_above_barrel_top_mm"]), float(p["radius_mm"]))
        fin_parts.append(
            f'<circle cx="{vx:.2f}" cy="{vy:.2f}" r="3.4" fill="#ffffff" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.6" />'
        )

    # Dashed Ref 04 physical photo taller finial reference (+4.52 mm -> ~31.8 mm total length, reference only)
    z_ratio = 31.77 / 27.25
    photo_upper = [(float(p["z_above_barrel_top_mm"]) * z_ratio, float(p["radius_mm"])) for p in lathe_32]
    photo_lower = [(float(p["z_above_barrel_top_mm"]) * z_ratio, -float(p["radius_mm"])) for p in reversed(lathe_32)]
    fin_parts.append(
        svg_path_from_world_pts(
            photo_upper + photo_lower,
            tr_f,
            closed=True,
            fill="none",
            stroke=PALETTE["terracotta"],
            stroke_w=1.8,
            dasharray="10,6",
        )
    )

    # Key height chain & overall dims cleanly between banner (y=32) and rim (y=163)
    z_keys = [0.0, 2.1, 5.5, 19.12, 24.28, 27.25]
    y_refs_top = [tr_f.y(6.3), tr_f.y(5.34), tr_f.y(2.88), tr_f.y(6.72), tr_f.y(1.76), tr_f.y(0.0)]
    fin_parts.append(
        svg_dim_chain_h(
            [tr_f.x(z) for z in z_keys],
            tr_f.y(7.75),
            y_refs_top,
            ["2.10", "3.40", "13.62", "5.16", "2.97"],
            text_above=True,
            font_px=15.0,
        )
    )
    fin_parts.append(svg_dim_h(tr_f.x(0.0), tr_f.x(27.25), tr_f.y(9.10), tr_f.y(6.3), tr_f.y(0.0), label="27.25 mm Approved CAD Finial", font_px=16.5))
    fin_parts.append(svg_dim_h(tr_f.x(27.25), tr_f.x(31.77), tr_f.y(9.10), tr_f.y(0.0), tr_f.y(0.0), label="+4.52 Ref Only", font_px=15.0))

    # Diameter & key feature callouts cleanly separated with >140 px horizontal clearance (V2A-F3 preserved!)
    fin_parts.append(svg_dim_v(tr_f.y(6.3), tr_f.y(-6.3), tr_f.x(-4.5), tr_f.x(-3.0), label="\u00d812.60", font_px=16.0))
    fin_parts.append(
        svg_callout_leader(
            tr_f.pt(1.05, -5.34),
            tr_f.pt(1.3, -6.9),
            tr_f.x(1.9),
            "Pin Cap \u00d810.69",
            "Z = 0.00..2.10 mm",
            font_px=14.5,
        )
    )
    fin_parts.append(
        svg_callout_leader(
            tr_f.pt(5.5, -2.88),
            tr_f.pt(8.8, -6.75),
            tr_f.x(9.6),
            "Waist \u00d85.76",
            "Narrowest neck (Z=5.50)",
            font_px=14.5,
        )
    )
    fin_parts.append(
        svg_callout_leader(
            tr_f.pt(19.12, -6.72),
            tr_f.pt(21.8, -6.72),
            tr_f.x(23.0),
            "Rim Collar \u00d813.44",
            "Max Dia (Z=19.12)",
            font_px=14.5,
        )
    )
    fin_parts.append(
        svg_callout_leader(
            tr_f.pt(25.5, 1.89),
            tr_f.pt(31.8, 5.2),
            tr_f.x(32.8),
            "Top Pip \u00d83.78",
            "32 CAD vertices (APPROVED)",
            font_px=14.8,
        )
    )
    fin_parts.append(
        svg_callout_leader(
            tr_f.pt(31.77, -0.4),
            tr_f.pt(33.0, -3.5),
            tr_f.x(33.8),
            "Ref 04 Sample (~31.8 mm)",
            "Reference only - NOT modelled",
            color=PALETTE["terracotta"],
            font_px=14.5,
        )
    )

    fin_svg = (
        f'<svg viewBox="0 0 {fin_w} {fin_h}" width="{fin_w}" height="{fin_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{fin_w}px; height:{fin_h}px; display:block; flex:0 0 auto; '
        f'border:1.5px solid {PALETTE["grid"]}; background:#ffffff;">\n'
        + "\n".join(fin_parts)
        + "\n</svg>"
    )

    # --- BOTTOM-RIGHT: TELEMETRY KPI STRIP + 2-COLUMN CODED NOTES (TD01..TD06) ---
    telemetry_html = """
<div class="kpi-strip s2-kpi">
  <div class="kpi-card kpi-sage">
    <div class="kpi-label">IMAGE_FLATTEN HOMOGRAPHY</div>
    <div class="kpi-value">0.0 px RMS</div>
    <div class="kpi-sub">4-corner rectification fit (0.1082 mm/px)</div>
  </div>
  <div class="kpi-card kpi-blue">
    <div class="kpi-label">PERSPECTIVE HEIGHT PROOF</div>
    <div class="kpi-value">100.73 mm</div>
    <div class="kpi-sub">vs 100.0 mm target (0.73% -> 4" x 6" door)</div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">8-HOLE SYMMETRIC FIT</div>
    <div class="kpi-value">0.381 mm RMS</div>
    <div class="kpi-sub">Max 0.594 mm (0.5 mm grid) | 0.518 mm (1 mm grid)</div>
  </div>
  <div class="kpi-card kpi-sage">
    <div class="kpi-label">URN PROFILE (APPROVED)</div>
    <div class="kpi-value">154.51 mm CAD</div>
    <div class="kpi-sub">Exact ValeSpec 32-pt DXF (27.25 mm each end)</div>
  </div>
</div>
"""

    s2_notes_left = [
        CodedNote("TD01", "Approved ValeSpec CAD Lathe Profile", "APPROVED by Adam (01-Dec-2026): top and bottom urn finials follow all 32 ValeSpec CAD/vectorwork vertices in VG_IRN0102 (154.51 mm overall, 27.25 mm finial each end, max collar dia 13.44 mm)."),
        CodedNote("TD02", "0.2 mm Curve Precision Exception", "Finial curves and knob pip (dia 3.78 mm) use <= 0.2 mm segment resolution on Adam's 1.0 mm VG03 ironmongery grid for crisp 3D lathe turning and 2D vector fidelity."),
        CodedNote("TD03", "Shared 5-Knuckle Door Barrel", "Identical 100.00 x 12.60 mm 5-knuckle barrel (19/18/18/18/19 mm) and 4x 2.00 mm washers match the Standard Door Hinge (Sheet 01) for full component interchangeability."),
    ]
    s2_notes_right = [
        CodedNote("TD04", "Ref 04 Photo Calibration Proof", "Pinhole perspective height recovery yields 100.73 mm vs 150.0 mm photo calibration datum (0.73% match), calibrating the 8-hole staggered CSK set-out (0.381 mm RMS @ 0.5 mm grid, 0.518 mm @ 1 mm) for the 4\" x 6\" (152.4 mm ValeSpec) hero door hinge."),
        CodedNote("TD05", "Ref 04 Sample Pip (Reference Only)", "Physical brass sample (Ref 04) measures ~31.8 mm per finial (+4.52 mm vs CAD); documented on Detail A & View 3 for audit reference ONLY and NOT modelled. Approved 154.51 mm ValeSpec CAD governs."),
        CodedNote("TD06", "Door Fixing (Double-Chopped) & Family", "DOUBLE-CHOPPED into BOTH outer door frame and door panel (4.0 mm mortise each face) across all 4 ValeSpec projections: 4\" (101.6), 5\" (127.0), 6\" (152.4), 8\" (203.2 mm). Codes: 30_1005 (Hero 4\"x6\"), 30_1009..30_1011; MAT612/614/613."),
    ]

    def render_inline_notes_col(items: Sequence[CodedNote]) -> str:
        return "".join(
            f'<div class="s2-note-item{" s2-note-first" if i == 0 else ""}">'
            f'<div class="s2-note-title">{esc(n.code)} | {esc(n.title)}</div>'
            f'<div class="s2-note-body">{esc(n.body)}</div>'
            "</div>"
            for i, n in enumerate(items)
        )

    notes_2col_html = (
        '<div class="s2-notes-wrap">'
        + html_section_heading("NOTES - APPROVED URN FINIAL LATHE, PHOTO CALIBRATION & DOUBLE-CHOPPED DOOR FIXING", "VG03_TD_02 | Door Hinge Spec")
        + '<div class="s2-notes-grid">'
        + f'<div class="s2-notes-col">{render_inline_notes_col(s2_notes_left)}</div>'
        + f'<div class="s2-notes-col">{render_inline_notes_col(s2_notes_right)}</div>'
        + "</div></div>"
    )

    # Exact 1:1 & 4:1 metric scale bars placed cleanly below the 2-column notes
    sb_s2_w = full_w - fin_w - 24  # 2118 px exact
    sb_s2_h = 108
    sb_s2_svg = (
        f'<svg viewBox="0 0 {sb_s2_w} {sb_s2_h}" width="{sb_s2_w}" height="{sb_s2_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{sb_s2_w}px; height:{sb_s2_h}px; display:block; flex:0 0 auto; '
        f'border-top:1.5px solid {PALETTE["grid"]}; padding-top:4px; background:#ffffff;">\n'
        + svg_scale_bar(10, 8, 1, 1, [0, 10, 20, 30, 40, 50, 100], title="SCALE BAR - VIEWS 1 TO 3 (1:1)", unit_mode="mm")
        + "\n"
        + svg_scale_bar(1220, 8, 4, 1, [0, 5, 10, 15, 20], title="SCALE BAR - DETAIL A (4:1)", unit_mode="mm")
        + "\n</svg>"
    )

    main_html = (
        top_svg
        + '<div class="s2-bottom-row">'
        + f'<div class="s2-finial-col">{fin_svg}</div>'
        + f'<div class="s2-right-col">{telemetry_html}{notes_2col_html}{sb_s2_svg}</div>'
        + "</div>"
    )

    extra_css = """
.na-main-canvas { gap: 18px; padding: 24px 44px 20px 44px; }
.s2-bottom-row { display: flex; gap: 24px; align-items: stretch; }
.s2-finial-col { flex: 0 0 1860px; width: 1860px; }
.s2-right-col { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.s2-kpi { gap: 14px; }
.s2-kpi .kpi-card { padding: 12px 16px; }
.s2-kpi .kpi-label { font-size: 13.5px; margin-bottom: 4px; }
.s2-kpi .kpi-value { font-size: 27px; }
.s2-kpi .kpi-sub { font-size: 14px; margin-top: 4px; }
.s2-notes-wrap { flex: 1 1 auto; border-top: 2px solid #172b3a; padding-top: 10px; }
.s2-notes-wrap .sec-head { margin-bottom: 8px; padding-bottom: 5px; border-bottom: 1.5px solid #cfd4d8; }
.s2-notes-grid { display: flex; gap: 28px; }
.s2-notes-col { flex: 1 1 0; }
.s2-note-item { padding: 7px 0; border-top: 1.5px solid #cfd4d8; }
.s2-note-first { border-top: none; padding-top: 2px; }
.s2-note-title { font-weight: 600; font-size: 17.0px; color: #172b3a; margin-bottom: 3px; }
.s2-note-body { font-weight: 400; font-size: 15.3px; color: #2c3842; line-height: 1.34; }
"""

    return write_and_render_sheet(
        html_path=OUT_SHEETS_DIR / "VG03_TD_02__Vale_Urn_Hinge.html",
        png_path=OUT_SHEETS_DIR / "VG03_TD_02__Vale_Urn_Hinge.png",
        header=HeaderSpec(
            eyebrow="NOBLE ARCHITECTURE \u00b7 VALE DETAIL LIBRARY (VG03) \u00b7 DECORATIVE DOOR IRONMONGERY & PHOTO PROOF",
            title="VALE DECORATIVE URN DOOR HINGE (VG_IRN0102 / 30_1005)",
            sheet_counter="Sheet 02 of 06",
            right_subtitle="Scale 1:1 / 4:1 @ ISO A3",
            right_meta="Approved 32-Point ValeSpec CAD Urn Finial (154.51 mm) | Double-Chopped Door Fixing",
        ),
        title_block=TitleBlockSpec(
            **TITLE_BLOCK_DEFAULTS,
            drawing_title="Vale Decorative Urn Door Hinge (VG_IRN0102 / 30_1005)",
            document_id="VG03_TD_02",
            scale="1:1 / 4:1 @ ISO A3",
        ),
        main_html=main_html,
        notes_groups=None,
        extra_css=extra_css,
    )


# ---------------------------------------------------------------------------
# 5. SHEET 03 - TOP-HUNG WINDOW MAQUETTE: ELEVATION & HORIZONTAL PLAN (21_1002)
# ---------------------------------------------------------------------------

def _draw_plan_dxf_cluster(
    tr: ScaleTransform,
    entities: Sequence[dict],
    dx_mm: float = 0.0,
    x_clip: tuple[float, float] | None = None,
    detail_mode: bool = True,
) -> list[str]:
    """Render DXF Region C1 / C2 plan entities cleanly with architectural material fills."""
    out: list[str] = []
    # Draw order: projection lines -> glass/cavity -> seals/spacers -> beads/timber cut profiles
    for e in entities:
        role = e.get("component_role") or ""
        t = e.get("dxftype")
        if role in ("schematic_break_line_94mm", "upright_interface_with_R5_groove"):
            continue
        if t == "LINE":
            if role == "cill_head_projection_line":
                x0, y0 = float(e["start_mm"][0]) + dx_mm, float(e["start_mm"][1])
                x1, y1 = float(e["end_mm"][0]) + dx_mm, float(e["end_mm"][1])
                if x_clip:
                    if max(x0, x1) < x_clip[0] - 0.5 or min(x0, x1) > x_clip[1] + 0.5:
                        continue
                    x0 = max(x_clip[0], min(x_clip[1], x0))
                    x1 = max(x_clip[0], min(x_clip[1], x1))
                p0, p1 = tr.pt(x0, y0), tr.pt(x1, y1)
                out.append(
                    f'<line x1="{p0[0]:.2f}" y1="{p0[1]:.2f}" x2="{p1[0]:.2f}" y2="{p1[1]:.2f}" '
                    f'stroke="{PALETTE["frame_line"]}" stroke-width="{lw("hatch"):.2f}" />'
                )
            continue
        if t != "LWPOLYLINE":
            continue
        bbox = e.get("exact_bbox_mm")
        if x_clip and bbox:
            if bbox[2] + dx_mm < x_clip[0] - 0.5 or bbox[0] + dx_mm > x_clip[1] + 0.5:
                continue

        pts, is_closed = lwpoly_to_world_pts(e, max_seg_mm=0.2, dx=dx_mm)
        if not pts:
            continue

        if role in (
            "frame_upright_44x94_with_twin_R5_side_grooves",
            "left_panel_stile_65x56_actual_62x56",
            "right_panel_stile_65x56_actual_62x56",
            "glazebar_1_26x56",
            "glazebar_2_26x56",
        ):
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="url(#hatch-timber)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
        elif role in (
            "left_staff_bead_15x25",
            "right_staff_bead_15x25",
            "left_adjacent_bay_staff_bead_15x25",
            "right_adjacent_bay_staff_bead_15x25",
            "glazing_bead_10x12",
        ):
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="#ece3d1", stroke=PALETTE["ink"], stroke_w=lw("object")))
        elif role == "dgu_spacer_12x5":
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="#3a454f", stroke=PALETTE["ink"], stroke_w=lw("detail")))
        elif role in ("glazing_seal_ext_reddiseal", "glazing_tape_int_1_5x10"):
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="#505c68", stroke=PALETTE["ink"], stroke_w=lw("hatch")))
        elif role == "stile_outer_perimeter_clearance_2mm" and detail_mode:
            out.append(svg_path_from_world_pts(pts, tr, closed=False, fill="none", stroke=PALETTE["muted"], stroke_w=lw("hatch"), dasharray="4,3"))
        elif role == "dgu_glass_pane_4mm" and detail_mode:
            # Render true parallel 4.0 mm rectangular glass strip from exact DXF bbox
            # (raw DXF glass polylines are 3-vertex open U-shapes at break edges; closing them
            # directly would create a diagonal wedge - V2A-F1 fix).
            if bbox:
                gx0, gy0, gx1, gy1 = float(bbox[0]) + dx_mm, float(bbox[1]), float(bbox[2]) + dx_mm, float(bbox[3])
                if x_clip:
                    gx0 = max(x_clip[0], min(x_clip[1], gx0))
                    gx1 = max(x_clip[0], min(x_clip[1], gx1))
                if gx1 - gx0 > 0.2 and gy1 - gy0 > 0.2:
                    rect_pts = [(gx0, gy0), (gx1, gy0), (gx1, gy1), (gx0, gy1)]
                    out.append(svg_path_from_world_pts(rect_pts, tr, closed=True, fill=PALETTE["glazing_fill"], stroke=PALETTE["glazing_blue"], stroke_w=lw("detail")))
    return out


def render_sheet_03(data: dict) -> dict:
    master = data["master"]
    cad = data["cad"]
    fw = master["WindowFrameworkShared"]
    th = master["TopHungWindowAssembly_21_1002"]
    hl = fw["HorizontalLayout"]
    vs = fw["VerticalStackFromInternalCffl"]
    hp = th["HingeSpec"]

    c1_ents = cad["Region_C1_WindowPlanView_PanelSection_Ref03Middle"]["Entities"]
    c2_ents = cad["Region_C2_WindowPlanView_FrameUpright44x94_Ref03Sides"]["Entities"]

    canvas_w = main_canvas_inner_width_px(has_notes=True, notes_width_mm=94.0)  # 3062 px exact

    # --- SINGLE UNIFIED FULL-CANVAS SVG (3062 x 2490 px) FOR EXACT 1:10 + 1:5 + 1:2 ALIGNMENT ---
    svg_h = 2490

    # Top-Left: 1:10 Front Elevation (1.0 px/mm).
    # Maquette X in [-1015..+1015] (2030 mm wide -> 2030 px). Place X=0 at sx = 1135 (spans x = 120..2150).
    # Z in [-190..+1655] (1845 mm tall -> 1845 px). Place Z=-190 at y = 1865 -> Z=1655 at y = 20?
    # Wait: let's leave top room for horizontal dims (180 px above Z=1655)!
    # Check: if Z=-190 at y=1815, wait: 1815 - 1845 = -30 (clip!).
    # Aha! At 1:12? No, keep pure standard scales: check Z range at 1:10 vs 1:12 vs 1:15!
    # Wait: how tall is the maquette elevation?
    # External ground (-190) to Headbeam top (+1655) = 1845 mm.
    # At 1:10 (1.0 px/mm): 1845 px tall + 170 px top dims + 60 px bottom ground label = 2075 px tall!
    # That leaves 2490 - 2075 = 415 px below — wait: Section B-B at 1:5 is 94 * 2 = 188 px deep + 210 px dims = 398 px tall!
    # WAIT A SECOND!! 2075 + 415 = 2490 — let's check exact vertical budget pixel-by-pixel!
    #   y = 0..46       : Section Banner ("1. FRONT ELEVATION - TOP-HUNG CASEMENT MAQUETTE | 1:10 @ ISO A3")
    #   y = 46..165     : Top horizontal dims (2,030 mm overall + 485.5 / 44 / 971 / 44 / 485.5) -> 119 px!
    #   y = 165..2010   : EXACT 1:10 Elevation (Z=+1655 at y=165 down to Z=-190 at y=2010 = 1845 px exact!)
    #   y = 2010..2045  : Ground line caption + clean divider rule (35 px)
    #   y = 2045..2485  : SECTION B-B (1:5) Full Bay Horizontal Plan Section (440 px tall!):
    #                     - Banner at y=2074
    #                     - Top dim chain (44 / 65 / 263 / 26 / 263 / 26 / 263 / 65 / 44) at y=2128..2178
    #                     - EXACT 1:5 Plan Section (94 mm * 2 = 188 px deep: Back/Interior Y=94 at y=2182, Front/Exterior Y=0 at y=2370!)
    #                     - Bottom overall dims (971 mm clear bay + 1,015 mm CL-to-CL + 1,059 mm) at y=2405..2465!
    # WHOA!! CHECK THAT ARITHMETIC:
    #   165 + 1845 = 2010!  2010 -> 2485 = 475 px!
    #   Plan Section B-B (1:5) takes 188 px + 130 px top + 95 px bottom = 413 px <= 475 px!!
    #   EVEN BETTER: At 1:10 on Top-Left (X = -1015..+1015 -> x = 115..2145 = 2030 px), the right panel
    #   from x = 2215..3062 (847 px wide!) runs ALL THE WAY from y = 0..2490 px:
    #     - y = 0..955    : DETAIL C (1:2) — 44x94 Upright + Twin 15x25 Staff Beads + 65x56 Stile + DGU (470 px tall!)
    #     - y = 975..1890 : DETAIL D (1:2) — 26x56 Glazebar + Twin 10x12 Beads + Twin 20mm DGU & Seals (470 px tall!)
    #     - y = 1910..2485: SCALE BARS (1:10, 1:5, 1:2 @ ISO A3) + DGU GLAZING BUILD-UP SPEC BOX!
    # WAIT A SECOND! Check horizontal width of Section B-B (1:5) at bottom-left (`x = 0..2200 px`):
    #   1,059 mm bay+uprights + 30 mm outer adjacent-bay staff beads = 1,089 mm!
    #   At 1:5 (2.0 px/mm): 1,089 * 2.0 = 2,178 px!
    #   Wait: 2,178 px inside 2,200 px only leaves 11 px on each side for the 94 mm depth dim!
    #   EASY FIX: Place the 94 mm depth dim INSIDE the wide clear glass pane (263 mm * 2 = 526 px wide!! Plenty of open space inside Pane 1 or Pane 3!),
    #   OR centre Section B-B across x = 40..2220 px (`2180 px` span) and start the bottom-right Scale Bars box at `x = 2265..3062 px` (`797 px` wide — plenty for 500 mm @ 1:10 = 500 px, 250 mm @ 1:5 = 500 px, 100 mm @ 1:2 = 500 px!!).
    #   LET'S VERIFY:
    #     - Elevation X=-1015..+1015 centred at sx = 1155 -> spans x = 140..2170 (leaves 140 px on Left for vertical dims `1,845 / 650 / 1,075 / 910 / 70`!).
    #     - Right details column starts at x = 2225..3062 (`837 px` wide!).
    #     - Detail C (1:2, 5.0 px/mm): shows X = -18..+82 mm relative to Upright Left Face (100 mm = 500 px wide x 470 px deep!) -> centred inside 837 px with 168 px each side for crisp callouts!
    #     - Detail D (1:2, 5.0 px/mm): shows X = 85..161 mm of Glazebar 1 (76 mm = 380 px wide x 470 px deep!) -> centred inside 837 px with 228 px each side for crisp callouts!
    #     - Section B-B (1:5, 2.0 px/mm): spans X = -544.5..+544.5 mm (1,089 mm = 2,178 px) centred at sx = 1120 -> spans x = 31..2209! Vertical divider shifts cleanly to x = 2235!
    # THAT FITS TO THE MILLIMETRE WITH ZERO OVERLAP AND TRUE 1:10 / 1:5 / 1:2 SCALE FIDELITY!!

    # EXACT 1:10 Front Elevation (1.0 px/mm = ScaleTransform(1.0, 10.0, ...))!!
    tr_el = ScaleTransform(1.0, 10.0, 0.0, 0.0, 1155.0, 1820.0)  # Z=-190 -> y=2010, Z=0 -> y=1820, Z=1655 -> y=165!

    parts = [
        svg_cad_defs(),
        # Panel dividers (stepped lower divider to x=2305 so Section B-B has generous right margin for 94.0 Frame dim outside upright - V2A-F4!)
        f'<line x1="2235" y1="10" x2="2235" y2="1895" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="2305" y1="2038" x2="2305" y2="{svg_h - 10}" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="10" y1="2038" x2="2305" y2="2038" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="2235" y1="980" x2="{canvas_w - 10}" y2="980" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="2235" y1="1895" x2="{canvas_w - 10}" y2="1895" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        svg_view_banner(24, 34, "1. FRONT ELEVATION - TOP-HUNG CASEMENT MAQUETTE (NO COLUMN)", "1:10 @ ISO A3 | 2,030 mm Symmetric Cut"),
        svg_view_banner(2260, 34, "DETAIL C - UPRIGHT & PANEL STILE", "1:2 @ ISO A3"),
        svg_view_banner(2260, 1018, "DETAIL D - 26 x 56 GLAZEBAR & DGU", "1:2 @ ISO A3"),
        svg_view_banner(24, 2070, "2. SECTION B-B - FULL-BAY HORIZONTAL PLAN SECTION", "1:5 @ ISO A3 | Exact DXF Profiles"),
        svg_view_banner(2325, 1932, "3. TRUE-SCALE METRIC BARS & DGU SPEC", "@ ISO A3"),
    ]

    # ---- ELEVATION (1:10) ----
    # Exact key X positions (centre = 0):
    #   Bay clear opening: [-485.5, +485.5] (971.0 mm)
    #   Left upright 44 mm: [-529.5, -485.5]; Right upright 44 mm: [+485.5, +529.5]
    #   Outer cut ends: [-1015.0, +1015.0] (485.5 mm stub past each upright outer face)
    x_ma_l, x_ma_r = -1015.0, 1015.0
    x_ul0, x_ul1 = -529.5, -485.5
    x_ur0, x_ur1 = 485.5, 529.5
    # Vertical Z positions (Internal CFFL = 0.00, exact v1.1 closure 0.00 mm residual):
    z_gl = vs["ExternalGroundLineZMm"]               # -190.0
    z_cffl = vs["InternalCfflZMm"]                   # 0.0
    z_wtop = vs["LowWallTopZMm"]                     # 450.0
    z_cill_us = vs["CillUndersideZMm"]               # 460.0
    z_cill_ft = vs["CillFrontNoseTopZMm"]            # 509.14
    z_br_bot = vs["CasementBottomRailZRangeMm"][0]   # 518.93 (actual bottom rail timber base)
    z_br_top = vs["CasementBottomRailZRangeMm"][1]   # 586.93 (68.00 mm bottom rail timber)
    z_hr_bot = vs["CasementHeadRailZRangeMm"][0]     # 1490.00 (903.07 mm actual glass sightline!)
    z_hb_us = vs["HeadbeamUndersideZMm"]             # 1585.00 (92.17 mm head rail + 2.83 mm top seal)
    z_hb_top = vs["HeadbeamTopZMm"]                  # 1655.00 (70.00 mm headbeam)

    def rect_el(x0: float, z0: float, x1: float, z1: float, fill: str, stroke: str = PALETTE["ink"], sw: float | None = None, dash: str = "") -> str:
        sx0, sy1 = tr_el.pt(x0, z0)
        sx1, sy0 = tr_el.pt(x1, z1)
        w = sw if sw is not None else lw("object")
        da = f' stroke-dasharray="{dash}"' if dash else ""
        return f'<rect x="{sx0:.2f}" y="{sy0:.2f}" width="{sx1 - sx0:.2f}" height="{sy1 - sy0:.2f}" fill="{fill}" stroke="{stroke}" stroke-width="{w:.2f}"{da} />'

    # Contextual low wall mass (Z = -190..450, masonry hatch) + 10 mm packers strip (450..460)
    parts.append(rect_el(x_ma_l, z_gl, x_ma_r, z_wtop, "url(#hatch-masonry)", PALETTE["muted"], lw("object")))
    parts.append(rect_el(x_ma_l, z_wtop, x_ma_r, z_cill_us, "#d8dee4", PALETTE["muted"], lw("detail")))
    # External ground line extended cleanly
    parts.append(
        f'<line x1="{tr_el.x(x_ma_l - 35):.2f}" y1="{tr_el.y(z_gl):.2f}" x2="{tr_el.x(x_ma_r + 35):.2f}" y2="{tr_el.y(z_gl):.2f}" '
        f'stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />'
    )
    # Dashed Internal CFFL datum across low wall
    parts.append(
        f'<line x1="{tr_el.x(x_ma_l):.2f}" y1="{tr_el.y(z_cffl):.2f}" x2="{tr_el.x(x_ma_r):.2f}" y2="{tr_el.y(z_cffl):.2f}" '
        f'stroke="{PALETTE["glazing_blue"]}" stroke-width="1.6" stroke-dasharray="16,7,4,7" />'
    )
    parts.append(
        f'<text x="{tr_el.x(x_ma_r - 12):.2f}" y="{tr_el.y(z_cffl) - 8:.2f}" text-anchor="end" '
        f'font-family="Open Sans, sans-serif" font-weight="400" font-size="15.5" fill="{PALETTE["glazing_blue"]}">'
        f'Internal CFFL \u00b10.00 (dashed)</text>'
    )

    # Continuous painted hardwood cill (Z = 460..510 visible nose, with weathered top line at 530 dashed behind)
    parts.append(rect_el(x_ma_l, z_cill_us, x_ma_r, z_cill_ft, "#f3ede0", PALETTE["ink"], lw("object")))
    # Dashed hidden 194 x 30 windowboard behind cill (Z = 460..490)
    parts.append(rect_el(x_ma_l, 460.0, x_ma_r, 490.0, "none", PALETTE["frame_line"], lw("hatch"), dash="10,6"))

    # Adjacent stub bays (light grey/white context continuation past uprights - NO column!)
    for bx0, bx1 in ((x_ma_l, x_ul0), (x_ur1, x_ma_r)):
        parts.append(rect_el(bx0, z_br_bot, bx1, z_hb_us, "#f9fafb", PALETTE["frame_line"], lw("detail")))
        # Indicative adjacent stile & pane continuation lines
        if bx1 == x_ul0:
            parts.append(rect_el(x_ul0 - 65.0, z_br_bot, x_ul0, z_hb_us, "#ffffff", PALETTE["frame_line"], lw("detail")))
            parts.append(rect_el(x_ul0 - 65.0 - 263.0, z_br_top, x_ul0 - 65.0, z_hr_bot, "#f2f7fa", PALETTE["frame_line"], lw("hatch")))
            parts.append(rect_el(x_ma_l, z_br_top, x_ul0 - 65.0 - 263.0 - 26.0, z_hr_bot, "#f2f7fa", PALETTE["frame_line"], lw("hatch")))
        else:
            parts.append(rect_el(x_ur1, z_br_bot, x_ur1 + 65.0, z_hb_us, "#ffffff", PALETTE["frame_line"], lw("detail")))
            parts.append(rect_el(x_ur1 + 65.0, z_br_top, x_ur1 + 65.0 + 263.0, z_hr_bot, "#f2f7fa", PALETTE["frame_line"], lw("hatch")))
            parts.append(rect_el(x_ur1 + 65.0 + 263.0 + 26.0, z_br_top, x_ma_r, z_hr_bot, "#f2f7fa", PALETTE["frame_line"], lw("hatch")))
        parts.append(
            f'<text x="{tr_el.x(0.5 * (bx0 + bx1)):.2f}" y="{tr_el.y(1035):.2f}" text-anchor="middle" '
            f'font-family="Open Sans, sans-serif" font-weight="300" font-size="16" fill="{PALETTE["muted"]}">Adjacent Bay Stub (485.5 mm)</text>'
        )

    # Continuous 94 x 70 Headbeam across full maquette width
    parts.append(rect_el(x_ma_l, z_hb_us, x_ma_r, z_hb_top, "#faf8f3", PALETTE["ink"], lw("object")))

    # Two 44 x 94 Frame Uprights (Left & Right flanking the central working bay)
    parts.append(rect_el(x_ul0, z_cill_ft, x_ul1, z_hb_us, "#f5f1e8", PALETTE["ink"], lw("object")))
    parts.append(rect_el(x_ur0, z_cill_ft, x_ur1, z_hb_us, "#f5f1e8", PALETTE["ink"], lw("object")))

    # Central Top-Hung Casement Leaf (971 x 1,075 mm: X = -485.5..+485.5, Z = 510..1585)
    # Outer perimeter joinery (65 mm stiles, 95 mm head rail, 70 mm bottom rail)
    parts.append(rect_el(-485.5, z_br_bot, 485.5, z_hb_us, "#ffffff", PALETTE["ink"], lw("object")))
    # 3 equal 263 x 903.1 mm glazing panes separated by 2x 26 mm glazebars!
    pane_xs = [(-420.5, -157.5, "PANE 1"), (-131.5, 131.5, "PANE 2"), (157.5, 420.5, "PANE 3")]
    for px0, px1, plbl in pane_xs:
        parts.append(rect_el(px0, z_br_top, px1, z_hr_bot, "#e8f2f8", PALETTE["glazing_blue"], lw("detail")))
        parts.append(rect_el(px0 + 4.0, z_br_top + 4.0, px1 - 4.0, z_hr_bot - 4.0, "none", PALETTE["glazing_blue"], 0.9, dash=""))
        cx_p, cy_p = tr_el.pt(0.5 * (px0 + px1), 0.5 * (z_br_top + z_hr_bot))
        parts.append(
            f'<line x1="{cx_p - 45:.2f}" y1="{cy_p + 55:.2f}" x2="{cx_p + 35:.2f}" y2="{cy_p - 65:.2f}" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.1" stroke-opacity="0.35" />'
            f'<line x1="{cx_p - 15:.2f}" y1="{cy_p + 55:.2f}" x2="{cx_p + 50:.2f}" y2="{cy_p - 40:.2f}" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.1" stroke-opacity="0.35" />'
        )

    # UK architectural top-hung opening triangle (subtle dashed #2e6f96 pointing UP to Head Rail mid-point!)
    z_hr_top = vs["CasementHeadRailZRangeMm"][1]  # 1582.17
    parts.append(
        f'<polyline points="{tr_el.x(-482.5):.2f},{tr_el.y(z_br_bot):.2f} {tr_el.x(0.0):.2f},{tr_el.y(z_hr_top):.2f} {tr_el.x(482.5):.2f},{tr_el.y(z_br_bot):.2f}" '
        f'fill="none" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.7" stroke-dasharray="12,8" stroke-opacity="0.82" />'
    )

    # 2x SURVEYED Horizontal 100 mm (104 x 100 x 4 mm, Ø12.0) Flush-Back Top-Hung Hinges (30_1002) along Head Rail
    h_half_len = 0.5 * float(hp["BarrelLengthMm"])              # 50.0 mm
    h_rad = float(hp["BarrelRadiusMm"])                         # 6.0 mm
    z_hinge_cl = float(th["Kinematics"]["PivotPointZMm"])       # 1579.0 mm (spans 1573..1585 flush against headbeam!)
    for h_cl in (-335.5, 335.5):
        parts.append(rect_el(h_cl - h_half_len, z_hinge_cl - h_rad, h_cl + h_half_len, z_hinge_cl + h_rad, "#d4cec5", PALETTE["ink"], lw("object")))
        for dw in (-30.0, -10.0, 10.0, 30.0):
            hx = tr_el.x(h_cl + dw)
            parts.append(f'<line x1="{hx:.2f}" y1="{tr_el.y(z_hinge_cl + h_rad):.2f}" x2="{hx:.2f}" y2="{tr_el.y(z_hinge_cl - h_rad):.2f}" stroke="{PALETTE["ink"]}" stroke-width="1.1" />')

    # Clean architectural cut break lines at Left and Right maquette ends
    parts.append(svg_break_line_v(tr_el.x(x_ma_l), tr_el.y(z_hb_top + 25), tr_el.y(z_gl - 10), PALETTE["ink"]))
    parts.append(svg_break_line_v(tr_el.x(x_ma_r), tr_el.y(z_hb_top + 25), tr_el.y(z_gl - 10), PALETTE["ink"]))

    # Section cut lines A-A and B-B painted BEFORE centreline label halos so dashed lines never strike through text (V2A-F4!)
    parts.append(svg_section_line(tr_el.x(0.0), tr_el.y(z_hb_top + 38), tr_el.x(0.0), tr_el.y(z_gl - 8), "A", arrow_dir=(1.0, 0.0)))
    parts.append(svg_section_line(tr_el.x(-565.0), tr_el.y(965.0), tr_el.x(565.0), tr_el.y(965.0), "B", arrow_dir=(0.0, 1.0)))

    # Pane labels with opaque halos painted ABOVE section line A-A (zero strike-through!)
    for px0, px1, plbl in pane_xs:
        cx_p = tr_el.x(0.5 * (px0 + px1))
        parts.append(
            f'<rect x="{cx_p - 70:.2f}" y="{tr_el.y(1218):.2f}" width="140" height="58" rx="4" fill="#e8f2f8" />'
            f'<text x="{cx_p:.2f}" y="{tr_el.y(1195):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="600" font-size="16" fill="{PALETTE["glazing_blue"]}">{plbl}</text>'
            f'<text x="{cx_p:.2f}" y="{tr_el.y(1170):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="300" font-size="14.5" fill="{PALETTE["muted"]}">263 x 903.1 mm</text>'
        )
    # Low-wall label with crisp opaque white halo pill painted ABOVE section line A-A (zero strike-through!)
    lw_cx, lw_cy = tr_el.pt(0.0, z_wtop * 0.5)
    parts.append(
        f'<rect x="{lw_cx - 435:.2f}" y="{lw_cy - 18:.2f}" width="870" height="36" rx="4" fill="#ffffff" fill-opacity="0.95" />'
        f'<text x="{lw_cx:.2f}" y="{lw_cy + 6:.2f}" text-anchor="middle" '
        f'font-family="Open Sans, sans-serif" font-weight="600" font-size="17.5" fill="{PALETTE["muted"]}">'
        f'CONTEXTUAL LOW WALL MASS BY OTHERS (302 mm CAVITY | 650 mm EXT. / 460 mm INT. CFFL)</text>'
    )

    # Elevation Horizontal Dimension Chains (Top)
    parts.append(svg_dim_h(tr_el.x(x_ma_l), tr_el.x(x_ma_r), tr_el.y(z_hb_top + 96), tr_el.y(z_hb_top), label="2,030 mm Symmetric Maquette Width (2 x 1,015 mm Bay Pitch)", font_px=18.5))
    parts.append(
        svg_dim_chain_h(
            [tr_el.x(x_ma_l), tr_el.x(x_ul0), tr_el.x(x_ul1), tr_el.x(x_ur0), tr_el.x(x_ur1), tr_el.x(x_ma_r)],
            tr_el.y(z_hb_top + 52),
            [tr_el.y(z_hb_top)] * 6,
            ["485.5 Stub", "44", "971.0 Clear Casement Bay", "44", "485.5 Stub"],
            text_above=True,
            font_px=17.0,
        )
    )
    # Surveyed Top-Hung Hinge inset callout (Double-Let into Head Rail 20_1015 ONLY; Headbeam UNCHOPPED!)
    parts.append(
        svg_callout_leader(
            tr_el.pt(335.5, z_hinge_cl),
            tr_el.pt(445.0, 1538.0),
            tr_el.x(550.0),
            "2x Surveyed Hinges (104x100x4, 30_1002)",
            "Double-Let in Head Rail (20_1015); Frame UNCHOPPED",
            color=PALETTE["terracotta"],
            font_px=14.6,
        )
    )
    parts.append(
        svg_callout_leader(
            tr_el.pt(144.5, 810.0),
            tr_el.pt(340.0, 725.0),
            tr_el.x(585.0),
            "2x 26 x 56 Glazebars",
            "Creates 3 equal 263 mm panes (Confirmed)",
            font_px=15.5,
        )
    )

    # Elevation Vertical Dimension Chains (Left side)
    parts.append(svg_dim_v(tr_el.y(z_hb_top), tr_el.y(z_gl), tr_el.x(x_ma_l - 88), tr_el.x(x_ma_l), label="1,845 mm Overall", font_px=18.0))
    z_el_chain = [z_hb_top, z_hb_us, z_hr_bot, z_br_top, z_br_bot, z_cill_us, z_gl]
    parts.append(
        svg_dim_chain_v(
            [tr_el.y(z) for z in z_el_chain],
            tr_el.x(x_ma_l - 42),
            [tr_el.x(x_ma_l)] * len(z_el_chain),
            ["70", "95", "903.1 Glass", "68", "58.9", "650 Ext. Wall"],
            text_left=True,
            font_px=15.5,
        )
    )

    # ---- SECTION B-B (1:5 FULL-BAY HORIZONTAL PLAN SECTION) ----
    # Full bay width = 1,059 mm (-529.5..+529.5), plus adjacent staff beads (-544.5..+544.5 = 1,089 mm).
    # At 1:5 (2.0 px/mm) = 2,178 px! Centred at sx = 1122 (spans x = 33..2211).
    # Depth Y = 0 (Front/Exterior) at y = 2368, Y = 94 (Back/Interior) at y = 2180 (188 px deep).
    tr_p5 = ScaleTransform(1.0, 5.0, 0.0, 47.0, 1122.0, 2274.0)

    # Place exact DXF profiles at true full-bay X positions:
    # 1. Left Upright (C2 local 0..44 -> world -529.5..-485.5 => dx = -529.5)
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c2_ents, dx_mm=-529.5, detail_mode=False))
    # 2. Right Upright (C2 local 0..44 -> world +485.5..+529.5 => dx = +485.5)
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c2_ents, dx_mm=485.5, detail_mode=False))

    # 3. Left Panel Stile & adjacent glazing rebate (C1 local 0..65 -> world -485.5..-420.5 => dx = -485.5)
    c1_left_stile = [e for e in c1_ents if (e.get("exact_bbox_mm") or [999])[0] < 70.0]
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c1_left_stile, dx_mm=-485.5, x_clip=(-486.0, -415.0), detail_mode=False))

    # 4. Glazebar 1 (C1 local 110..136 -> world -157.5..-131.5 => dx = -267.5)
    c1_gb1 = [e for e in c1_ents if 105.0 <= (e.get("exact_bbox_mm") or [0])[0] <= 140.0]
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c1_gb1, dx_mm=-267.5, x_clip=(-162.0, -127.0), detail_mode=False))

    # 5. Glazebar 2 (C1 local 181..207 -> world +131.5..+157.5 => dx = -49.5)
    c1_gb2 = [e for e in c1_ents if 178.0 <= (e.get("exact_bbox_mm") or [0])[0] <= 212.0]
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c1_gb2, dx_mm=-49.5, x_clip=(127.0, 162.0), detail_mode=False))

    # 6. Right Panel Stile (C1 local 252..317 -> world +420.5..+485.5 => dx = +168.5)
    c1_right_stile = [e for e in c1_ents if (e.get("exact_bbox_mm") or [0])[0] >= 250.0]
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c1_right_stile, dx_mm=168.5, x_clip=(415.0, 486.0), detail_mode=False))

    # Continuous cill/head frame lines & 3 full-width 20 mm (4-12-4) DGU panes across exact bay spans
    for y_proj in (0.0, 67.0, 92.0, 94.0):
        p0, p1 = tr_p5.pt(-485.5, y_proj), tr_p5.pt(485.5, y_proj)
        parts.append(f'<line x1="{p0[0]:.2f}" y1="{p0[1]:.2f}" x2="{p1[0]:.2f}" y2="{p1[1]:.2f}" stroke="{PALETTE["frame_line"]}" stroke-width="1.0" />')
    for gx0, gx1 in ((-429.0, -149.0), (-140.0, 140.0), (149.0, 429.0)):
        # Outer 4 mm glass (Y = 29..33) & Inner 4 mm Low-E glass (Y = 45..49)
        for gy0, gy1 in ((29.0, 33.0), (45.0, 49.0)):
            sx0, sy1 = tr_p5.pt(gx0, gy0)
            sx1, sy0 = tr_p5.pt(gx1, gy1)
            parts.append(
                f'<rect x="{sx0:.2f}" y="{sy0:.2f}" width="{sx1 - sx0:.2f}" height="{sy1 - sy0:.2f}" '
                f'fill="{PALETTE["glazing_fill"]}" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.4" />'
            )

    # Full-bay horizontal dimension chain above Section B-B
    x_plan_chain = [-529.5, -485.5, -420.5, -157.5, -131.5, 131.5, 157.5, 420.5, 485.5, 529.5]
    parts.append(
        svg_dim_chain_h(
            [tr_p5.x(x) for x in x_plan_chain],
            tr_p5.y(113.0),
            [tr_p5.y(94.0)] * len(x_plan_chain),
            ["44", "65", "263 Pane 1", "26", "263 Pane 2", "26", "263 Pane 3", "65", "44"],
            text_above=True,
            font_px=16.5,
        )
    )
    parts.append(svg_dim_h(tr_p5.x(-485.5), tr_p5.x(485.5), tr_p5.y(-16.0), tr_p5.y(0.0), label="971.0 mm Clear Opening (65 + 263 + 26 + 263 + 26 + 263 + 65)", text_above=False, font_px=17.5))
    parts.append(svg_dim_h(tr_p5.x(-507.5), tr_p5.x(507.5), tr_p5.y(-36.0), tr_p5.y(0.0), label="1,015.0 mm Upright CL-to-CL Bay Pitch", text_above=False, font_px=17.5))
    # 94.0 Frame vertical dim cleanly OUTSIDE the Right 44 x 94 upright (never crossing glass lines - V2A-F4!)
    parts.append(svg_dim_v(tr_p5.y(94.0), tr_p5.y(0.0), tr_p5.x(564.0), tr_p5.x(529.5), label="94.0 Frame", text_left=False, font_px=15.5))
    parts.append(
        f'<text x="{tr_p5.x(290.0):.2f}" y="{tr_p5.y(101.0):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="300" font-size="14" letter-spacing="1.0" fill="{PALETTE["muted"]}">BACK / INTERIOR (+Y = 94 mm)</text>'
        f'<text x="{tr_p5.x(290.0):.2f}" y="{tr_p5.y(-6.0):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="300" font-size="14" letter-spacing="1.0" fill="{PALETTE["muted"]}">FRONT / EXTERIOR (Y = 0 mm)</text>'
    )
    # Detail C & Detail D bubbles routed cleanly inside Pane 1 & Pane 2 upper open zone (zero dim overlap!)
    parts.append(svg_detail_bubble(tr_p5.x(-475.0), tr_p5.y(47.0), 66, (tr_p5.x(-390.0), tr_p5.y(82.0)), "DETAIL C", "1:2 Right"))
    parts.append(svg_detail_bubble(tr_p5.x(-144.5), tr_p5.y(47.0), 50, (tr_p5.x(-62.0), tr_p5.y(82.0)), "DETAIL D", "1:2 Right"))

    # ---- DETAIL C (1:2): 44 x 94 UPRIGHT + TWIN 15 x 25 STAFF BEADS + 65 x 56 STILE + DGU ----
    tr_dc = ScaleTransform(1.0, 2.0, 55.0, 47.0, 2635.0, 515.0)
    parts.extend(_draw_plan_dxf_cluster(tr_dc, c2_ents, dx_mm=0.0, detail_mode=True))
    c1_dc = [e for e in c1_ents if (e.get("exact_bbox_mm") or [999])[0] < 86.0]
    parts.extend(_draw_plan_dxf_cluster(tr_dc, c1_dc, dx_mm=44.0, x_clip=(43.5, 122.0), detail_mode=True))
    parts.append(svg_break_line_v(tr_dc.x(122.0), tr_dc.y(96.0), tr_dc.y(-2.0)))

    parts.append(
        svg_dim_chain_h(
            [tr_dc.x(0.0), tr_dc.x(44.0), tr_dc.x(47.0), tr_dc.x(109.0)],
            tr_dc.y(106.0),
            [tr_dc.y(94.0), tr_dc.y(94.0), tr_dc.y(65.0), tr_dc.y(65.0)],
            ["44.0 Upright", "", "62.0 Timber (65 nom.)"],
            text_above=True,
            font_px=15.5,
        )
    )
    # 94.0 Frame Depth dim cleanly unobstructed on Left; R5.0 Groove routed below upright (V2A-F4!)
    parts.append(svg_dim_v(tr_dc.y(94.0), tr_dc.y(0.0), tr_dc.x(-22.0), tr_dc.x(0.0), label="94.0 Frame Depth", font_px=16.0))
    parts.append(svg_dim_v(tr_dc.y(65.0), tr_dc.y(9.0), tr_dc.x(128.0), tr_dc.x(109.0), label="56.0 Stile", text_left=False, font_px=15.5))
    parts.append(svg_callout_leader(tr_dc.pt(0.0, 35.0), tr_dc.pt(-8.5, -13.0), tr_dc.x(-4.0), "R5.0 Groove", "Anti-capillary", font_px=14.5))
    parts.append(svg_callout_leader(tr_dc.pt(-7.5, 80.0), tr_dc.pt(-12.0, 122.0), tr_dc.x(-8.0), "15 x 25 Staff Bead", "Adjacent bay (R6.5)", font_px=14.5))
    parts.append(svg_callout_leader(tr_dc.pt(51.5, 80.0), tr_dc.pt(58.0, 122.0), tr_dc.x(66.0), "15 x 25 Staff Bead", "Central bay stop", font_px=14.5))
    parts.append(svg_callout_leader(tr_dc.pt(104.0, 56.5), tr_dc.pt(108.0, 86.0), tr_dc.x(104.0), "10 x 12 Bead", "Ovolo stop", font_px=14.5))
    parts.append(svg_callout_leader(tr_dc.pt(111.0, 39.0), tr_dc.pt(112.0, -24.0), tr_dc.x(106.0), "20 mm DGU (4-12-4)", "12 x 5 Edgetech spacer", font_px=14.5))
    parts.append(svg_callout_leader(tr_dc.pt(45.5, 16.0), tr_dc.pt(44.0, -13.0), tr_dc.x(48.0), "3.0 mm Gap", "Perimeter seal", font_px=14.5))

    # ---- DETAIL D (1:2): 26 x 56 GLAZEBAR + TWIN 10 x 12 BEADS + TWIN DGU & SEALS ----
    tr_dd = ScaleTransform(1.0, 2.0, 123.0, 47.0, 2645.0, 1480.0)
    c1_dd = [e for e in c1_ents if 88.0 <= (e.get("exact_bbox_mm") or [0])[0] <= 156.0 and (e.get("exact_bbox_mm") or [999])[2] <= 158.0]
    parts.extend(_draw_plan_dxf_cluster(tr_dd, c1_dd, dx_mm=0.0, x_clip=(90.0, 156.0), detail_mode=True))
    parts.append(svg_break_line_v(tr_dd.x(90.0), tr_dd.y(96.0), tr_dd.y(-2.0)))
    parts.append(svg_break_line_v(tr_dd.x(156.0), tr_dd.y(96.0), tr_dd.y(-2.0)))

    parts.append(svg_dim_h(tr_dd.x(110.0), tr_dd.x(136.0), tr_dd.y(107.0), tr_dd.y(65.0), label="26.0 Glazebar", font_px=16.5))
    parts.append(svg_dim_v(tr_dd.y(65.0), tr_dd.y(9.0), tr_dd.x(76.0), tr_dd.x(90.0), label="56.0 Depth", font_px=15.5))
    parts.append(svg_dim_v(tr_dd.y(49.0), tr_dd.y(29.0), tr_dd.x(164.0), tr_dd.x(156.0), label="20.0 DGU", text_left=False, font_px=15.5))
    parts.append(svg_callout_leader(tr_dd.pt(115.0, 56.5), tr_dd.pt(96.0, 84.0), tr_dd.x(84.0), "10 x 12 Bead", "Paired ovolo stops", font_px=14.5))
    parts.append(svg_callout_leader(tr_dd.pt(131.0, 49.75), tr_dd.pt(146.0, 82.0), tr_dd.x(156.0), "Technibond 10 x 2", "Internal glazing tape", font_px=14.5))
    parts.append(svg_callout_leader(tr_dd.pt(131.5, 28.0), tr_dd.pt(146.0, 6.0), tr_dd.x(156.0), "Reddiseal 9 x 3", "External glazing seal", font_px=14.5))
    parts.append(svg_callout_leader(tr_dd.pt(113.0, 39.0), tr_dd.pt(96.0, 4.0), tr_dd.x(86.0), "12 x 5 Edgetech", "Warm-edge spacer", font_px=14.5))
    parts.append(svg_callout_leader(tr_dd.pt(123.0, 10.0), tr_dd.pt(123.0, -14.0), tr_dd.x(134.0), "Twin R6.68 Ovolo", "Exterior glazing profile", font_px=14.5))

    # ---- BOTTOM-RIGHT: METRIC SCALE BARS (1:10, 1:5, 1:2) & DGU SPEC BOX (shifted cleanly right of x=2305) ----
    parts.append(svg_scale_bar(2325, 1970, 1, 10, [0, 100, 200, 300, 500], title="ELEVATION SCALE", unit_mode="mm"))
    parts.append(svg_scale_bar(2325, 2090, 1, 5, [0, 50, 100, 150, 250], title="PLAN SECTION B-B SCALE", unit_mode="mm"))
    parts.append(svg_scale_bar(2325, 2210, 1, 2, [0, 20, 40, 60, 100], title="DETAILS C & D SCALE", unit_mode="mm"))

    # Crisp Glazing Spec Box below scale bars
    parts.append(
        f'<rect x="2325" y="2330" width="714" height="140" fill="{PALETTE["stripe_fill"]}" '
        f'stroke="{PALETTE["grid"]}" stroke-width="1.5" />'
        f'<text x="2342" y="2362" font-family="Open Sans, sans-serif" font-weight="600" font-size="16" fill="{PALETTE["ink"]}">DXF GLAZING BUILD-UP (REGION D VERIFIED)</text>'
        f'<text x="2342" y="2390" font-family="Open Sans, sans-serif" font-weight="400" font-size="15" fill="{PALETTE["body"]}">20 mm DGU: 4 mm Float + 12 mm Argon + 4 mm Low-E Soft Coat</text>'
        f'<text x="2342" y="2416" font-family="Open Sans, sans-serif" font-weight="400" font-size="15" fill="{PALETTE["body"]}">Spacer: 12 x 5 mm Edgetech + Delchem perimeter sealant</text>'
        f'<text x="2342" y="2442" font-family="Open Sans, sans-serif" font-weight="400" font-size="15" fill="{PALETTE["body"]}">Glazing Tapes: 9 x 3 mm Reddiseal (ext.) &amp; 10 x 2 mm Technibond (int.)</text>'
    )

    main_svg = (
        f'<svg viewBox="0 0 {canvas_w} {svg_h}" width="{canvas_w}" height="{svg_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{canvas_w}px; height:{svg_h}px; display:block; flex:0 0 auto; '
        f'border:1.5px solid {PALETTE["grid"]}; background:#ffffff;">\n'
        + "\n".join(parts)
        + "\n</svg>"
    )

    # Right-hand NOTES column (TD01..TD04 + Compact Object Library 2.1 Code Table)
    notes_html = """
<aside class="notes-col">
  <div class="notes-main-title">NOTES</div>
  <div class="notes-group-head">MAQUETTE GEOMETRY &amp; CONFIRMATIONS</div>
  <div class="note-item note-item-first">
    <div class="note-title">TD01 | Confirmed 3-Pane Casement (2x Glazebars)</div>
    <div class="note-body">Confirmed by Adam (01-Dec-2026): 2x 26 x 56 glazebars divide the 971 mm clear bay into 3 equal 263 x 903.1 mm panes (65+263+26+263+26+263+65 = 971.0 mm; Ref 05 schematic 910 mm minus 6.93 mm Ref 02 cill slope step = 0.00 mm residual).</div>
  </div>
  <div class="note-item">
    <div class="note-title">TD02 | NO Column &amp; Symmetric 2,030 mm Maquette</div>
    <div class="note-body">Confirmed: exterior classical columns are omitted. Symmetric 2,030 mm cut (2 x 1,015 mm pitch): 485.5 stub + 44 upright + 971 bay + 44 upright + 485.5 stub. Outer curved profiles on 44 x 94 uprights are integral 15 x 25 staff beads.</div>
  </div>
  <div class="note-item">
    <div class="note-title">TD03 | Surveyed Casement Hinge (Double-Let Rule)</div>
    <div class="note-body">Uses Adam's surveyed 104 x 100 x 4 mm, dia 12.0 mm flush-back bronze butt hinge (30_1002, full spec Sheet 06). DOUBLE-LET into the Pocketed Head Rail ONLY (20_1015, 9.17 mm pocket); 94 x 70 headbeam stays 100% flat and unchopped (0.00 mm chop, 0.0 mm3 barrel clash; Sheet 04 Detail 1).</div>
  </div>
  <div class="note-item">
    <div class="note-title">TD04 | Shared Framework with Side-Hung Twin (21_1001)</div>
    <div class="note-body">All 13 unpocketed parts (20_1001..20_1013) are shared directly with Side-Hung Window 21_1001 (Sheet 05), which pairs Pocketed Left Stile 20_1014 with vertical hinge 30_1012.</div>
  </div>
  <div class="notes-group-head" style="margin-top:14px;">OBJECT LIBRARY 2.1 CODE MAP (21_1002)</div>
  <table class="na-table s3-code-table">
    <thead><tr><th>VALE ID</th><th>COMPONENT / PRODUCT</th><th>CAD SIZE</th></tr></thead>
    <tbody>
      <tr><td class="code-cell">20_1001</td><td>Outer Frame Headbeam</td><td class="num">94 x 70</td></tr>
      <tr><td class="code-cell">20_1002</td><td>Hardwood Window Cill</td><td class="num">216 x 70</td></tr>
      <tr><td class="code-cell">20_1003</td><td>Frame Upright (Mullion)</td><td class="num">44 x 94</td></tr>
      <tr><td class="code-cell">20_1004</td><td>Casement Panel Stile</td><td class="num">65 x 56</td></tr>
      <tr><td class="code-cell">20_1015*</td><td>Pocketed Head Rail (20_1005)</td><td class="num">95 x 56</td></tr>
      <tr><td class="code-cell">20_1006</td><td>Ovolo Glazing Bead</td><td class="num">10 x 12</td></tr>
      <tr><td class="code-cell">20_1007</td><td>20 mm DGU (4-12-4)</td><td class="num">263 x 903.1</td></tr>
      <tr><td class="code-cell">20_1008</td><td>Weather &amp; Glazing Seals</td><td class="num">EPDM</td></tr>
      <tr><td class="code-cell">20_1009</td><td>Casement Bottom Rail</td><td class="num">70 x 56</td></tr>
      <tr><td class="code-cell">20_1010</td><td>Vertical Glazebar (x2)</td><td class="num">26 x 56</td></tr>
      <tr><td class="code-cell">20_1011</td><td>Internal Staff Bead</td><td class="num">15 x 25</td></tr>
      <tr><td class="code-cell">20_1012</td><td>MDF Bullnose Windowboard</td><td class="num">194 x 30</td></tr>
      <tr><td class="code-cell">20_1013</td><td>Low Wall Context Mass</td><td class="num">302+25</td></tr>
      <tr class="row-total"><td class="code-cell">30_1002</td><td>Surveyed Top-Hung Hinge (x2)</td><td class="num">104 x 100 x 4</td></tr>
    </tbody>
  </table>
  <div class="table-footnote">*20_1015 = pocketed Head Rail (9.17 mm double-let); 20_1014 = pocketed Left Stile in Side-Hung 21_1001 (Sheet 05).</div>
</aside>
"""

    extra_css = """
.na-main-canvas { padding: 22px 44px 18px 44px; gap: 0; }
.notes-col { padding: 24px 30px 20px 30px; }
.note-title { font-size: 18.5px; }
.note-body { font-size: 16.5px; line-height: 1.36; }
.note-item { padding: 9px 0; }
.s3-code-table th { font-size: 14px; padding: 7px 8px; }
.s3-code-table td { font-size: 14px; padding: 5.5px 8px; }
"""

    # Inject custom notes_html cleanly by passing notes_groups=None and wrapping body-row?
    # Better: keep render_na_a3_sheet_html untouched and place our exact 3062 + 940 flex layout inside full-width!
    # Wait: if we pass notes_groups=None, .na-main-canvas has 44px left/right padding around 4002px.
    # Let's check: with .s3-split-wrap (width 4002px) -> left main_svg (3062px) + right notes_html (940px)!
    # Wait: standard .notes-col sits flush against the right inner border of .na-frame (no right 44px pad).
    # Even cleaner: render_na_a3_sheet_html accepts notes_groups, OR we can pass extra_css overriding .na-main-canvas padding to 0 on Sheet 03 when using our custom flush .notes-col!
    # Wait — let's check: .na-main-canvas padding: 0; then wrap main_svg in padding 22px 44px 18px 44px beside flush 940px .notes-col!
    # Check width: 4090 inner frame - 940 notes-col = 3150 px; minus 88 px left/right pad = 3062 px exact!!
    wrapped_main = (
        '<div class="s3-frame-row">'
        f'<div class="s3-left-pad">{main_svg}</div>'
        f"{notes_html}"
        "</div>"
    )
    extra_css_s3 = """
.na-main-canvas { padding: 0; gap: 0; }
.s3-frame-row { display: flex; flex: 1 1 auto; min-height: 0; width: 4090px; }
.s3-left-pad { flex: 1 1 auto; padding: 22px 44px 18px 44px; display: flex; flex-direction: column; }
.notes-col { padding: 24px 30px 20px 30px; }
.note-title { font-size: 18px; }
.note-body { font-size: 16px; line-height: 1.34; }
.note-item { padding: 8px 0; }
.s3-code-table th { font-size: 13.8px; padding: 6.5px 8px; }
.s3-code-table td { font-size: 13.8px; padding: 5px 8px; }
"""

    return write_and_render_sheet(
        html_path=OUT_SHEETS_DIR / "VG03_TD_03__TopHung_Window_Plan_Elevation.html",
        png_path=OUT_SHEETS_DIR / "VG03_TD_03__TopHung_Window_Plan_Elevation.png",
        header=HeaderSpec(
            eyebrow="NOBLE ARCHITECTURE \u00b7 VALE DETAIL LIBRARY (VG03) \u00b7 TOP-HUNG CASEMENT MAQUETTE",
            title="TOP-HUNG WINDOW CASEMENT MAQUETTE - ELEVATION & PLAN (21_1002)",
            sheet_counter="Sheet 03 of 06",
            right_subtitle="Scale 1:10 / 1:5 / 1:2 @ ISO A3",
            right_meta="Symmetric 2,030 mm Maquette | 971 mm Clear Bay | Surveyed 104 x 100 x 4 mm Double-Let Hinges (30_1002)",
        ),
        title_block=TitleBlockSpec(
            **TITLE_BLOCK_DEFAULTS,
            drawing_title="Top-Hung Window Casement Maquette - Elevation & Plan (21_1002)",
            document_id="VG03_TD_03",
            scale="1:10 / 1:5 / 1:2 @ ISO A3",
        ),
        main_html=wrapped_main,
        notes_groups=None,
        extra_css=extra_css_s3,
    )


# ---------------------------------------------------------------------------
# 6. SHEET 04 - TOP-HUNG WINDOW MAQUETTE: VERTICAL SECTION & KINEMATICS (21_1002)
# ---------------------------------------------------------------------------

def _draw_vertical_dxf_components(
    tr: ScaleTransform,
    ents: Sequence[dict],
    dz_mm: float = 0.0,
    z_clip: tuple[float, float] | None = None,
    rotate_about: tuple[float, float] | None = None,
    rotate_deg_ccw: float = 0.0,
    ghost_only: bool = False,
) -> list[str]:
    """Render Ref 02 Head (dz=+1585) or Cill (dz=0) DXF polygons with exact bulges."""
    out: list[str] = []
    for e in ents:
        t = e.get("dxftype")
        role = e.get("component_role") or ""
        if t != "LWPOLYLINE":
            continue
        pts, _ = lwpoly_to_world_pts(e, max_seg_mm=0.2, dy=dz_mm)
        if not pts:
            continue
        if z_clip is not None:
            pts = [(x, max(z_clip[0], min(z_clip[1], y))) for x, y in pts]
        if rotate_about is not None and abs(rotate_deg_ccw) > 1e-6:
            pts = rotate_pts_world(pts, rotate_about, rotate_deg_ccw)

        if ghost_only:
            if role in (
                "head_rail_95x56",
                "bottom_rail_70x56_actual_68x56",
                "glazing_bead_10x12",
                "dgu_outer_glass_4mm",
                "dgu_inner_glass_4mm",
            ):
                out.append(
                    svg_path_from_world_pts(
                        pts,
                        tr,
                        closed=True,
                        fill=PALETTE["terracotta"] if "rail" in role else "none",
                        stroke=PALETTE["terracotta"],
                        stroke_w=1.8,
                        dasharray="9,5",
                        opacity=0.14 if "rail" in role else 0.78,
                    )
                )
            continue

        if role in ("headbeam_94x70", "head_rail_95x56", "bottom_rail_70x56_actual_68x56"):
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="url(#hatch-timber)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
        elif role in ("cill_rear_body_94x70", "cill_front_weathered_nose_127x49_14_5deg_slope_R5_drip"):
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="url(#hatch-hardwood)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
        elif role == "windowboard_194x30_mdf_bullnose_R12_5":
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="url(#hatch-mdf)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
        elif role in ("staff_bead_15x25", "glazing_bead_10x12"):
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="#ece3d1", stroke=PALETTE["ink"], stroke_w=lw("object")))
        elif role == "dgu_spacer_12x5":
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="#3a454f", stroke=PALETTE["ink"], stroke_w=lw("detail")))
        elif role in ("glazing_seal_ext_reddiseal", "glazing_tape_int_1_5x10"):
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill="#505c68", stroke=PALETTE["ink"], stroke_w=lw("hatch")))
        elif role in ("dgu_outer_glass_4mm", "dgu_inner_glass_4mm"):
            out.append(svg_path_from_world_pts(pts, tr, closed=True, fill=PALETTE["glazing_fill"], stroke=PALETTE["glazing_blue"], stroke_w=lw("detail")))
        elif role in ("bottom_rail_underside_weatherseal_strip", "head_rail_top_weatherseal_clearance_2mm"):
            out.append(svg_path_from_world_pts(pts, tr, closed=False, fill="none", stroke=PALETTE["dim_red"], stroke_w=1.8))
    return out


def render_sheet_04(data: dict) -> dict:
    master = data["master"]
    cad = data["cad"]
    fw = master["WindowFrameworkShared"]
    th = master["TopHungWindowAssembly_21_1002"]
    vs = fw["VerticalStackFromInternalCffl"]
    dd = fw["UnifiedDepthDatumFrontToBackMm"]
    dl = th["DoubleLetCasementJoinery"]
    hk = th["Kinematics"]
    hp = th["HingeSpec"]

    b1_ents = cad["Region_B1_WindowHeadSection_Ref02Top"]["WindowHeadComponents"]
    b2_ents = cad["Region_B2_WindowCillAndLowWallSection_Ref02Bottom"]["WindowCillComponents"]

    # Right NOTES column = 78.0 mm (780 px) -> main canvas inner width = 3222 px exact!
    notes_w_mm = 78.0
    canvas_w = main_canvas_inner_width_px(has_notes=True, notes_width_mm=notes_w_mm)  # 3222 px exact
    svg_h = 2490

    # Layout inside 3222 x 2490 px:
    #   Left Column (x = 0..1130 px): SECTION A-A (1:10) Full Vertical Cross-Section + 45 deg Opening Kinematics + Scale Bars!
    #   Right Column (x = 1148..3222 px, 2074 px wide):
    #     - Top-Right (y = 0..1170 px):
    #         * Left half (x = 1148..2240, 1092 px): DETAIL 1 (1:2) Window Head, Hinge Mortise & ROT001 Kinematics
    #         * Right half (x = 2258..3222, 964 px): Unified 0..94 mm Depth Datum & ROT001 Kinematics Table (rendered as crisp SVG table or HTML!)
    #     - Bottom-Right (y = 1185..2490 px, 2074 x 1305 px):
    #         * DETAIL 2 (1:2) Window Cill (-122..+94), 10 mm Packers, Bottom Rail, DGU & 194x30 Bullnose Windowboard (+82..+276)!
    #           Exact width at 1:2 (5.0 px/mm): 398 mm = 1,990 px! Fits inside 2,074 px with 42 px margins left/right & 650 px above/below for dims!

    parts = [
        svg_cad_defs(),
        f'<line x1="1138" y1="10" x2="1138" y2="{svg_h - 10}" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="1138" y1="1182" x2="{canvas_w - 10}" y2="1182" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="2248" y1="10" x2="2248" y2="1182" stroke="{PALETTE["grid"]}" stroke-width="1.5" />',
        svg_view_banner(22, 34, "1. SECTION A-A - FULL VERTICAL SECTION & 45\u00b0 SWING", "1:10 @ ISO A3"),
        svg_view_banner(1162, 34, "DETAIL 1 - HEAD & SURVEYED DOUBLE-LET HINGE (30_1002)", "1:2 @ ISO A3"),
        svg_view_banner(2272, 34, "UNIFIED DEPTH DATUM (0..94 mm) & ROT001", "CAD Datum Front -> Back"),
        svg_view_banner(1162, 1218, "DETAIL 2 - HARDWOOD CILL, BOTTOM RAIL & BULLNOSE WINDOWBOARD", "1:2 @ ISO A3"),
    ]

    # =========================================================================
    # VIEW 1 (LEFT): 1:10 FULL VERTICAL SECTION A-A + 45 DEG OUTWARD KINEMATICS
    # =========================================================================
    # Scale 1:10 (1.0 px/mm).
    # Horizontal depth D: -746 (45 deg open bottom tip) to +310 (floor slab stub) = 1056 px!
    # Place D = 0.00 (outer frame front face) at sx = 800 -> D = -746 at x = 54, D = +310 at x = 1110!
    # Vertical Z: +1655 (headbeam top) at y = 135 -> Z = 0 (CFFL) at y = 1790 -> Z = -350 (slab bottom) at y = 2140!
    tr_v10 = ScaleTransform(1.0, 10.0, 0.0, 0.0, 800.0, 1790.0)

    def rect_v10(d0: float, z0: float, d1: float, z1: float, fill: str, stroke: str = PALETTE["ink"], sw: float | None = None, dash: str = "") -> str:
        sx0, sy1 = tr_v10.pt(d0, z0)
        sx1, sy0 = tr_v10.pt(d1, z1)
        w = sw if sw is not None else lw("object")
        da = f' stroke-dasharray="{dash}"' if dash else ""
        return f'<rect x="{sx0:.2f}" y="{sy0:.2f}" width="{sx1 - sx0:.2f}" height="{sy1 - sy0:.2f}" fill="{fill}" stroke="{stroke}" stroke-width="{w:.2f}"{da} />'

    # Contextual Low Wall & Floor Mass by Others
    # 102 mm Brickwork (-82..+20), 100 mm PIR Cavity (+20..+120), 100 mm Blockwork (+120..+220),
    # 10 mm Dot-and-dab + 12 mm Plasterboard + 3 mm Skim (+220..+245)
    z_base = -350.0
    parts.append(rect_v10(-82.0, z_base, 20.0, 450.0, "url(#hatch-masonry)", PALETTE["muted"], lw("object")))
    parts.append(rect_v10(20.0, z_base, 120.0, 450.0, "url(#hatch-cavity)", PALETTE["frame_line"], lw("detail")))
    parts.append(rect_v10(120.0, z_base, 220.0, 450.0, "url(#hatch-masonry)", PALETTE["muted"], lw("object")))
    parts.append(rect_v10(230.0, 0.0, 245.0, 460.0, "#eef1f4", PALETTE["muted"], lw("detail")))
    # Cavity closer at top of cavity (417..450)
    parts.append(rect_v10(20.0, 417.0, 120.0, 450.0, "#e2e6ea", PALETTE["muted"], lw("detail")))
    # 10 mm Aluminium Packers (450..460)
    parts.append(rect_v10(-62.0, 450.0, 220.0, 460.0, "#cfd6dc", PALETTE["ink"], lw("detail")))
    # Contextual Floor Slab build-up (+220..+310, Z = -350..0.0)
    parts.append(rect_v10(220.0, -75.0, 310.0, 0.0, "#f2f4f6", PALETTE["muted"], lw("detail")))
    parts.append(rect_v10(220.0, -225.0, 310.0, -75.0, "url(#hatch-cavity)", PALETTE["frame_line"], lw("detail")))
    parts.append(rect_v10(220.0, z_base, 310.0, -225.0, "url(#hatch-masonry)", PALETTE["muted"], lw("detail")))
    parts.append(svg_break_line_v(tr_v10.x(310.0), tr_v10.y(15.0), tr_v10.y(z_base - 10)))
    parts.append(svg_break_line_h(tr_v10.x(-95.0), tr_v10.x(318.0), tr_v10.y(z_base)))
    # External Ground Line (-190) & Internal CFFL (0.00) datums
    parts.append(
        f'<line x1="{tr_v10.x(-220):.2f}" y1="{tr_v10.y(-190):.2f}" x2="{tr_v10.x(-82):.2f}" y2="{tr_v10.y(-190):.2f}" '
        f'stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />'
        f'<line x1="{tr_v10.x(220):.2f}" y1="{tr_v10.y(0):.2f}" x2="{tr_v10.x(322):.2f}" y2="{tr_v10.y(0):.2f}" '
        f'stroke="{PALETTE["glazing_blue"]}" stroke-width="2.0" />'
    )
    parts.append(
        f'<text x="{tr_v10.x(70):.2f}" y="{tr_v10.y(180):.2f}" text-anchor="middle" '
        f'transform="rotate(-90 {tr_v10.x(70):.2f} {tr_v10.y(180):.2f})" '
        f'font-family="Open Sans, sans-serif" font-weight="600" font-size="16" fill="{PALETTE["muted"]}">'
        f'CONTEXTUAL MASS BY OTHERS (302+25 mm)</text>'
    )

    # Exact DXF Head, Cill, Windowboard, Rails, Beads
    parts.extend(_draw_vertical_dxf_components(tr_v10, b1_ents, dz_mm=1585.0, z_clip=(1485.0, 1660.0)))
    parts.extend(_draw_vertical_dxf_components(tr_v10, b2_ents, dz_mm=0.0, z_clip=(455.0, 595.0)))
    # Continuous full-height 20 mm (4-12-4) DGU panes between Bottom Rail (578.43) and Head Rail (1498.5)
    parts.append(rect_v10(29.0, 578.43, 33.0, 1498.5, PALETTE["glazing_fill"], PALETTE["glazing_blue"], lw("detail")))
    parts.append(rect_v10(45.0, 578.43, 49.0, 1498.5, PALETTE["glazing_fill"], PALETTE["glazing_blue"], lw("detail")))
    # Vertical jamb background lines (Frame Upright 0..94 behind section cut)
    for d_bg in (0.0, 67.0, 92.0, 94.0):
        parts.append(
            f'<line x1="{tr_v10.x(d_bg):.2f}" y1="{tr_v10.y(1585.0):.2f}" x2="{tr_v10.x(d_bg):.2f}" y2="{tr_v10.y(530.0):.2f}" '
            f'stroke="{PALETTE["frame_line"]}" stroke-width="1.0" />'
        )

    # Surveyed Top-Hung Flush-Back Hinge Pivot Dot at ROT001 (v3.0: D = +3.0, Z = 1579.0, Ø12.0!)
    piv_w = (float(hk["PivotPointDepthDMm"]), float(hk["PivotPointZMm"]))
    piv_s = tr_v10.pt(*piv_w)
    parts.append(f'<circle cx="{piv_s[0]:.2f}" cy="{piv_s[1]:.2f}" r="6.0" fill="#d4cec5" stroke="{PALETTE["ink"]}" stroke-width="2.0" />')

    # --- 45 DEG OUTWARD OPENING CASEMENT GHOST & SWING ARC ---
    # Right-hand rule around SU axis [-1, 0, 0] moves bottom of casement outward (-D, Left in our section)!
    open_deg = -float(hk["MaxAngleDeg"])  # -45.0 deg CCW = 45 deg outward to Front (-Y)!
    # Casement outer perimeter rotated cleanly by -45 deg around piv_w
    casement_outline = [(9.0, 518.93), (65.0, 518.93), (65.0, 1582.17), (9.0, 1582.17)]
    casement_open = rotate_pts_world(casement_outline, piv_w, open_deg)
    parts.append(
        svg_path_from_world_pts(
            casement_open,
            tr_v10,
            closed=True,
            fill=PALETTE["terracotta"],
            stroke=PALETTE["terracotta"],
            stroke_w=2.0,
            dasharray="12,6",
            opacity=0.10,
        )
    )
    parts.append(
        svg_path_from_world_pts(
            casement_open,
            tr_v10,
            closed=True,
            fill="none",
            stroke=PALETTE["terracotta"],
            stroke_w=2.0,
            dasharray="12,6",
        )
    )
    # Rotated DGU glass inside open ghost
    dgu_open = rotate_pts_world([(29.0, 580.0), (49.0, 580.0), (49.0, 1495.0), (29.0, 1495.0)], piv_w, open_deg)
    parts.append(svg_path_from_world_pts(dgu_open, tr_v10, closed=True, fill="none", stroke=PALETTE["terracotta"], stroke_w=1.3, dasharray="8,5"))

    # Exact circular swing arc swept by casement bottom-front corner (9.0, 518.93) from closed (0 deg) to 45 deg open!
    r_swing = math.hypot(9.0 - piv_w[0], 518.93 - piv_w[1])
    ang_closed_svg = math.degrees(math.atan2(tr_v10.y(518.93) - piv_s[1], tr_v10.x(9.0) - piv_s[0]))
    p_open_bot = rotate_pts_world([(9.0, 518.93)], piv_w, open_deg)[0]
    ang_open_svg = math.degrees(math.atan2(tr_v10.y(p_open_bot[1]) - piv_s[1], tr_v10.x(p_open_bot[0]) - piv_s[0]))
    parts.append(
        svg_dim_angle(
            piv_s[0],
            piv_s[1],
            tr_v10.d(r_swing),
            ang_closed_svg,
            ang_open_svg,
            "45\u00b0 Swing Arc (Clears Cill)",
            sweep_cw=True,
            color=PALETTE["terracotta"],
            dashed=True,
            font_px=16.5,
            label_r_offset_mm=4.6,
            label_anchor="end",
        )
    )
    # Pivot marker callout neatly tucked left-down clear of +1,655 / +1,585 tags
    parts.append(
        svg_callout_leader(
            piv_s,
            tr_v10.pt(-240.0, 1615.0),
            tr_v10.x(-290.0),
            "ROT001__TopHinge Pivot (30_1002)",
            "D = +3.0, Z = +1,579.0 | Axis [-1, 0, 0]",
            color=PALETTE["terracotta"],
            font_px=15.0,
        )
    )
    # Place text PARALLEL (-45 deg SVG = '/' matching open casement slope) cleanly outboard in pure white space!
    parts.append(
        f'<text x="{tr_v10.x(-435):.2f}" y="{tr_v10.y(1165):.2f}" text-anchor="middle" '
        f'transform="rotate(-45 {tr_v10.x(-435):.2f} {tr_v10.y(1165):.2f})" '
        f'font-family="Open Sans, sans-serif" font-weight="600" font-size="16.0" fill="{PALETTE["terracotta"]}">'
        f'OPEN CASEMENT (+45\u00b0 OUTWARD)</text>'
    )

    # Vertical level dims & callouts on Section A-A (exact v1.1 0.00 mm residual closure!)
    z_v10_chain = [1655.0, 1585.0, 1490.0, 586.93, 518.93, 460.0, 0.0, -190.0]
    parts.append(
        svg_dim_chain_v(
            [tr_v10.y(z) for z in z_v10_chain],
            tr_v10.x(285.0),
            [tr_v10.x(94.0), tr_v10.x(94.0), tr_v10.x(65.0), tr_v10.x(65.0), tr_v10.x(65.0), tr_v10.x(276.0), tr_v10.x(245.0), tr_v10.x(220.0)],
            ["70", "95", "903.1 Actual Glass", "68", "58.9", "460 Int. Wall", "190"],
            text_left=False,
            font_px=15.0,
        )
    )
    # Key elevation datum tags on Left (raise -190 Ext. GL cleanly above ground line!)
    for z_lvl, lbl, dy_px in (
        (1655.0, "+1,655 Head Top", -6),
        (1585.0, "+1,585 Head U/S", 14),
        (460.0, "+460 Cill U/S", 5),
        (0.0, "\u00b10.00 CFFL", 5),
        (-190.0, "-190 Ext. GL", -10),
    ):
        yl = tr_v10.y(z_lvl) + dy_px
        xl = tr_v10.x(-90 if z_lvl > 500 else -195)
        parts.append(
            f'<text x="{xl:.2f}" y="{yl:.2f}" text-anchor="end" '
            f'font-family="Open Sans, sans-serif" font-weight="400" font-size="14.5" fill="{PALETTE["ink"]}">{esc(lbl)}</text>'
        )

    # Detail 1 & Detail 2 dashed bubbles on Section A-A (both cleanly in open white space!)
    parts.append(svg_detail_bubble(tr_v10.x(45.0), tr_v10.y(1570.0), 110, (tr_v10.x(-90.0), tr_v10.y(1705.0)), "DETAIL 1", "1:2 Right"))
    parts.append(svg_detail_bubble(tr_v10.x(60.0), tr_v10.y(515.0), 140, (tr_v10.x(-220.0), tr_v10.y(330.0)), "DETAIL 2", "1:2 Right"))

    # Orientation & Scale Bars at bottom of Left Column
    parts.append(
        f'<text x="32" y="2200" font-family="Open Sans, sans-serif" font-weight="300" font-size="15.5" letter-spacing="1.2" fill="{PALETTE["muted"]}">FRONT / EXTERIOR (-Y)</text>'
        f'<text x="1110" y="2200" text-anchor="end" font-family="Open Sans, sans-serif" font-weight="300" font-size="15.5" letter-spacing="1.2" fill="{PALETTE["muted"]}">BACK / INTERIOR (+Y)</text>'
    )
    parts.append(svg_scale_bar(32, 2245, 1, 10, [0, 200, 400, 600, 800, 1000], title="SECTION A-A SCALE", unit_mode="mm"))
    parts.append(svg_scale_bar(32, 2368, 1, 2, [0, 20, 40, 60, 80, 100], title="DETAILS 1 & 2 SCALE", unit_mode="mm"))

    # =========================================================================
    # DETAIL 1 (TOP-MIDDLE, 1:2): SURVEYED FLUSH-BACK 104x100x4 HINGE (30_1002, v3.0)
    # =========================================================================
    # Scale 1:2 (5.0 px/mm). Barrel D = -3.0..+9.0, Headbeam D = 0..94 -> sx0 = 1480 gives
    # balanced 327 px Left margin (from x=1138) and 298 px Right margin (to x=2248)!
    tr_d1 = ScaleTransform(1.0, 2.0, 0.0, 1585.0, 1480.0, 515.0)
    parts.extend(_draw_vertical_dxf_components(tr_d1, b1_ents, dz_mm=1585.0, z_clip=(1468.0, 1660.0)))
    parts.append(svg_break_line_h(tr_d1.x(22.0), tr_d1.x(56.0), tr_d1.y(1468.0)))

    # --- 9.17 mm DOUBLE-LET MORTISE POCKET CUT ONLY INTO HEAD RAIL (20_1015: Z = 1573.0..1582.17, D = 9.0..55.0) ---
    # 94 x 70 Headbeam underside (Z = 1585.00) remains 100% FLAT & UNCHOPPED (0.00 mm mortise!).
    leaf_back_d = float(dl["HingeLeafBackEdgeDMm"])               # 55.0 mm
    fl_z0, fl_z1 = [float(v) for v in dl["FrameLeafZRangeMm"]]    # 1581.0, 1585.0 (4.0 mm)
    cl_z0, cl_z1 = [float(v) for v in dl["CasementLeafZRangeMm"]] # 1573.0, 1577.0 (4.0 mm)
    hr_unp_z = float(dl["CasementHeadRailTopUnpocketedZMm"])      # 1582.17
    piv_d = float(dl["PivotPointDepthDMm"])                       # +3.0 mm
    piv_z = float(hk["PivotPointZMm"])                            # 1579.0 mm
    bar_r = float(hp["BarrelRadiusMm"])                           # 6.0 mm (Ø12.0!)
    d_sc_outer = float(dl["OuterScrewColumnDMm"])                 # 45.0 mm (+5.0 clear of groove!)
    d_sc_inner = float(dl["InnerScrewColumnDMm"])                 # 36.0 mm (in groove band 30..40!)

    # Carve pure-white 9.17 mm double-let pocket ONLY into Head Rail timber (Z = 1573.0..1582.17, D = 9.0..55.0)
    parts.append(
        svg_path_from_world_pts(
            [(8.8, cl_z0), (leaf_back_d, cl_z0), (leaf_back_d, hr_unp_z + 0.3), (8.8, hr_unp_z + 0.3)],
            tr_d1,
            closed=True,
            fill="#ffffff",
            stroke="none",
            stroke_w=0.0,
        )
    )
    # Cut_heavy timber walls of the 9.17 mm double-let pocket (83.0 mm solid timber remains!)
    parts.append(
        svg_path_from_world_pts(
            [(9.0, cl_z0), (leaf_back_d, cl_z0), (leaf_back_d, hr_unp_z)],
            tr_d1,
            closed=False,
            fill="none",
            stroke=PALETTE["ink"],
            stroke_w=lw("cut_heavy"),
        )
    )
    # Crisp blue highlight along 100% FLAT UNCHOPPED headbeam underside (Z = 1585.00, 0.00 mm chop!)
    parts.append(
        f'<line x1="{tr_d1.x(0.0):.2f}" y1="{tr_d1.y(1585.0):.2f}" x2="{tr_d1.x(94.0):.2f}" y2="{tr_d1.y(1585.0):.2f}" '
        f'stroke="{PALETTE["glazing_blue"]}" stroke-width="2.4" />'
    )

    # --- SURVEYED 104 x 100 x 4 mm, Ø12.0 mm FLUSH-BACK CASEMENT HINGE (30_1002) ---
    # 4.0 mm Surface-Fixed Frame Leaf (Z = 1581.0..1585.0, D = 3.0..55.0) flush on flat headbeam!
    parts.append(
        svg_path_from_world_pts(
            [(piv_d, fl_z0), (leaf_back_d, fl_z0), (leaf_back_d, fl_z1), (piv_d, fl_z1)],
            tr_d1,
            closed=True,
            fill="url(#hatch-brass)",
            stroke=PALETTE["ink"],
            stroke_w=lw("object"),
        )
    )
    # 4.0 mm Double-Let Casement Leaf (Z = 1573.0..1577.0, D = 3.0..55.0; 4.0 mm parallel inner fold space 1577..1581!)
    parts.append(
        svg_path_from_world_pts(
            [(piv_d, cl_z0), (leaf_back_d, cl_z0), (leaf_back_d, cl_z1), (piv_d, cl_z1)],
            tr_d1,
            closed=True,
            fill="url(#hatch-brass)",
            stroke=PALETTE["ink"],
            stroke_w=lw("object"),
        )
    )
    # Surveyed screw column centrelines: Outer D=45.0 (clears R5.0 groove!) & Inner D=36.0 (amber groove bridge!)
    for d_sc, col_sc in ((d_sc_inner, PALETTE["amber_ink"]), (d_sc_outer, PALETTE["glazing_blue"])):
        x_sc = tr_d1.x(d_sc)
        parts.append(
            f'<line x1="{x_sc:.2f}" y1="{tr_d1.y(1596.0):.2f}" x2="{x_sc:.2f}" y2="{tr_d1.y(1566.0):.2f}" '
            f'stroke="{col_sc}" stroke-width="1.6" stroke-dasharray="6,4" />'
        )
    # Flush-Back Ø12.0 mm Barrel (R = 6.0) centred at ROT001 (D = +3.0, Z = 1579.0; tangent Z = 1585 & D = 9.0 -> 0.0 mm3 clash!)
    hb_x, hb_y = tr_d1.pt(piv_d, piv_z)
    parts.append(f'<circle cx="{hb_x:.2f}" cy="{hb_y:.2f}" r="{tr_d1.d(bar_r):.2f}" fill="#d4cec5" stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />')
    parts.append(f'<circle cx="{hb_x:.2f}" cy="{hb_y:.2f}" r="{tr_d1.d(2.4):.2f}" fill="#ffffff" stroke="{PALETTE["ink"]}" stroke-width="{lw("detail"):.2f}" />')
    parts.append(svg_centreline(hb_x - 42, hb_y, hb_x + 42, hb_y, PALETTE["terracotta"]))
    parts.append(svg_centreline(hb_x, hb_y - 42, hb_x, hb_y + 42, PALETTE["terracotta"]))

    parts.append(
        svg_dim_angle(
            hb_x,
            hb_y,
            tr_d1.d(21.0),
            90.0,
            135.0,
            "0\u00b0 -> 45\u00b0 Outward",
            sweep_cw=True,
            color=PALETTE["terracotta"],
            dashed=True,
            font_px=14.8,
            label_r_offset_mm=4.2,
            label_anchor="end",
        )
    )

    # Crisp dimensions & leaders on Detail 1 (1:2) - embed/margin dims cleanly in open solid Head Rail below pocket!
    parts.append(svg_dim_h(tr_d1.x(0.0), tr_d1.x(94.0), tr_d1.y(1671.0), tr_d1.y(1655.0), label="94.0 Unchopped Headbeam", font_px=15.8))
    parts.append(svg_dim_h(tr_d1.x(9.0), tr_d1.x(65.0), tr_d1.y(1456.0), tr_d1.y(1490.0), label="56.0 Head Rail", text_above=False, font_px=16.0))
    parts.append(svg_dim_h(tr_d1.x(9.0), tr_d1.x(leaf_back_d), tr_d1.y(1553.0), tr_d1.y(1573.0), label="46.0 Embed (D=9..55)", text_above=False, font_px=14.0, halo=True))
    parts.append(svg_dim_h(tr_d1.x(leaf_back_d), tr_d1.x(65.0), tr_d1.y(1553.0), tr_d1.y(1573.0), label="10.0", text_above=False, font_px=13.5, halo=True))
    parts.append(svg_dim_v(tr_d1.y(1655.0), tr_d1.y(1585.0), tr_d1.x(102.0), tr_d1.x(94.0), label="70.0", text_left=False, font_px=15.5))
    parts.append(svg_dim_v(tr_d1.y(1585.0), tr_d1.y(1490.0), tr_d1.x(102.0), tr_d1.x(65.0), label="95.0 (92.17+2.83)", text_left=False, font_px=14.5))

    # Left leaders (land at D = -17 -> x = 1395, 257 px clean room to x = 1138!)
    parts.append(svg_callout_leader(tr_d1.pt(18.0, 1585.0), tr_d1.pt(-13.0, 1646.0), tr_d1.x(-17.0), "UNCHOPPED HEADBEAM (0.0 mm)", "Flush-back tangent (0.0 mm3 clash)", color=PALETTE["glazing_blue"], font_px=14.0))
    parts.append(svg_callout_leader(tr_d1.pt(36.0, 1590.0), tr_d1.pt(-12.0, 1612.0), tr_d1.x(-17.0), "Stop/Bridge R5.0 Groove", "Inner D=36 in groove; outer D=45 clear", color=PALETTE["amber_ink"], font_px=13.8))
    parts.append(svg_callout_leader((hb_x, hb_y), tr_d1.pt(-14.0, 1579.0), tr_d1.x(-17.0), "SURVEYED 104x100x4 HINGE", "30_1002 (\u00d812 @ D=+3, Z=1,579)", color=PALETTE["terracotta"], font_px=14.0))
    parts.append(svg_callout_leader(tr_d1.pt(28.0, 1495.0), tr_d1.pt(-10.0, 1504.0), tr_d1.x(-17.0), "Reddiseal 9 x 3", "Ext. glazing seal", font_px=14.5))
    parts.append(svg_callout_leader(tr_d1.pt(39.0, 1493.0), tr_d1.pt(-10.0, 1474.0), tr_d1.x(-17.0), "20 mm DGU (4-12-4)", "12 x 5 Edgetech spacer", font_px=14.5))
    # Right leaders (land at D = 104 -> x = 2000, generous 248 px clean room to x = 2248 divider!)
    parts.append(svg_callout_leader(tr_d1.pt(leaf_back_d, 1583.0), tr_d1.pt(101.0, 1644.0), tr_d1.x(104.0), "4.0 mm Surface Frame Leaf", "Flat on unchopped headbeam", font_px=14.0))
    parts.append(svg_callout_leader(tr_d1.pt(leaf_back_d, 1575.0), tr_d1.pt(101.0, 1608.0), tr_d1.x(104.0), "9.17 mm Double-Let (20_1015)", "4+4+4=12 stack | 83.0 solid timber", color=PALETTE["terracotta"], font_px=13.6))
    parts.append(svg_callout_leader(tr_d1.pt(79.0, 1577.5), tr_d1.pt(101.0, 1564.0), tr_d1.x(104.0), "15 x 25 Staff Bead", "D = 67..92 (R6.5)", font_px=14.2))
    parts.append(svg_callout_leader(tr_d1.pt(56.5, 1495.0), tr_d1.pt(101.0, 1510.0), tr_d1.x(104.0), "10 x 12 Ovolo Bead", "+ 10 x 2 Technibond", font_px=14.2))

    # =========================================================================
    # TOP-RIGHT PANEL (x = 2272..3205): UNIFIED DEPTH DATUM TABLE + ROT001 SPEC
    # =========================================================================
    datum_rows = [
        ("Cill Front Nose", "-122.0", "40 mm past brick"),
        ("Cill Drip Groove CL", "-109.0", "R5.0 underside"),
        ("Brickwork Outer Face", "-82.0", "102 mm outer leaf"),
        ("Outer Frame Front Face", "0.00", "Master Datum D=0"),
        ("Hinge Pin Pivot (ROT001)", "+3.00", "30_1002 Z=+1,579.0"),
        ("Casement Leaf Front", "9.00", "56 mm deep rail"),
        ("Ext. Glazing Seal", "27.0..29.0", "Reddiseal 9 x 3"),
        ("20 mm DGU (4-12-4)", "29.0..49.0", "4 + 12 Argon + 4"),
        ("Int. Tape & Ovolo Bead", "49.0..62.5", "1.5 tape + 10x12"),
        ("Casement Leaf Back", "65.00", "2 mm seal gap"),
        ("Internal Staff Bead", "67.0..92.0", "15 x 25 (R6.5)"),
        ("Outer Frame Back Face", "94.00", "94 mm frame"),
        ("MDF Windowboard", "82.0..276.0", "31 mm overhang"),
    ]
    ty_tbl = 74
    parts.append(f'<rect x="2272" y="{ty_tbl}" width="928" height="44" fill="{PALETTE["header_fill"]}" stroke="{PALETTE["ink"]}" stroke-width="1.5" />')
    parts.append(
        f'<text x="2288" y="{ty_tbl + 29}" font-family="Open Sans, sans-serif" font-weight="600" font-size="15.5" fill="{PALETTE["ink"]}">ELEMENT</text>'
        f'<text x="2755" y="{ty_tbl + 29}" text-anchor="end" font-family="Open Sans, sans-serif" font-weight="600" font-size="15.5" fill="{PALETTE["ink"]}">DEPTH D (mm)</text>'
        f'<text x="2785" y="{ty_tbl + 29}" font-family="Open Sans, sans-serif" font-weight="600" font-size="15.5" fill="{PALETTE["ink"]}">TECHNICAL SPEC</text>'
    )
    row_h = 56
    for idx, (el_name, d_val, spec_s) in enumerate(datum_rows):
        ry = ty_tbl + 44 + idx * row_h
        bg = PALETTE["stripe_fill"] if idx % 2 == 1 else "#ffffff"
        if "Master Datum" in spec_s:
            bg = "#eaf2f8"
        elif "ROT001" in el_name:
            bg = "#fdf3ee"
        parts.append(f'<rect x="2272" y="{ry}" width="928" height="{row_h}" fill="{bg}" stroke="{PALETTE["grid"]}" stroke-width="1.0" />')
        fw = "600" if ("Master Datum" in spec_s or "ROT001" in el_name) else "400"
        col_t = PALETTE["terracotta"] if "ROT001" in el_name else PALETTE["ink"]
        parts.append(
            f'<text x="2288" y="{ry + 36}" font-family="Open Sans, sans-serif" font-weight="{fw}" font-size="16" fill="{col_t}">{esc(el_name)}</text>'
            f'<text x="2755" y="{ry + 36}" text-anchor="end" font-family="Open Sans, sans-serif" font-weight="600" font-size="16" fill="{col_t}">{esc(d_val)}</text>'
            f'<text x="2785" y="{ry + 36}" font-family="Open Sans, sans-serif" font-weight="300" font-size="15.5" fill="{PALETTE["body"]}">{esc(spec_s)}</text>'
        )

    # ROT001 Kinematics Card directly beneath Depth Datum table
    ky = ty_tbl + 44 + len(datum_rows) * row_h + 26
    parts.append(
        f'<rect x="2272" y="{ky}" width="928" height="275" fill="#fdf6f2" stroke="{PALETTE["terracotta"]}" stroke-width="2.0" />'
        f'<text x="2294" y="{ky + 36}" font-family="Open Sans, sans-serif" font-weight="600" font-size="17.5" fill="{PALETTE["terracotta"]}">KINEMATICS SPEC - ROT001__TopHinge (SURVEYED 30_1002)</text>'
        f'<text x="2294" y="{ky + 72}" font-family="Open Sans, sans-serif" font-weight="400" font-size="15.6" fill="{PALETTE["body"]}">Target Node: GRP-CASEMENT-TOP (965 x 1,063.24 mm | Pocketed Rail 20_1015)</text>'
        f'<text x="2294" y="{ky + 104}" font-family="Open Sans, sans-serif" font-weight="400" font-size="15.6" fill="{PALETTE["body"]}">Joint Axis (SU Right-Hand Rule): [-1.0, 0.0, 0.0] | Range: 0.0\u00b0 -> +45.0\u00b0 (-Y)</text>'
        f'<text x="2294" y="{ky + 136}" font-family="Open Sans, sans-serif" font-weight="400" font-size="15.6" fill="{PALETTE["body"]}">Flush-Back Barrel: D = +3.0, Z = +1,579.0 (\u00d812: D=-3..+9, 0.0 mm3 clash)</text>'
        f'<text x="2294" y="{ky + 168}" font-family="Open Sans, sans-serif" font-weight="400" font-size="15.6" fill="{PALETTE["body"]}">Double-Let Rule: 9.17 mm pocket in Head Rail ONLY (0.00 mm headbeam chop)</text>'
        f'<text x="2294" y="{ky + 200}" font-family="Open Sans, sans-serif" font-weight="400" font-size="15.6" fill="{PALETTE["body"]}">Leaf Embedment: 46.0 mm in 56 mm rail (D=55.0 | 10.0 mm rear margin)</text>'
        f'<text x="2294" y="{ky + 236}" font-family="Open Sans, sans-serif" font-weight="600" font-size="14.8" fill="{PALETTE["amber_ink"]}">WORKSHOP NOTE: Outer screw D=45 clears groove; locally bridge R5.0 at D=36.</text>'
    )

    # =========================================================================
    # DETAIL 2 (BOTTOM-RIGHT, 1:2): CILL, BOTTOM RAIL, GLAZING & WINDOWBOARD
    # =========================================================================
    # Scale 1:2 (5.0 px/mm). D spans -122.0..+276.0 (398.0 mm = 1,990.0 px exact!).
    # Right panel X spans 1148..3222 (2,074 px wide). Place D = -122 at sx = 1190 -> D = +276 at sx = 3180 (exact 42 px margins!).
    # Place D = 0.00 at sx = 1190 + 122 * 5 = 1800.0!
    # Shift Detail 2 left to sx0 = 1768 (D=-122 at x=1158, D=+276 at x=3148 -> 74 px pure white right margin for '30' dim - V2A-F2!)
    tr_d2 = ScaleTransform(1.0, 2.0, 0.0, 460.0, 1768.0, 2060.0)

    def rect_d2(d0: float, z0: float, d1: float, z1: float, fill: str, stroke: str = PALETTE["ink"], sw: float | None = None) -> str:
        sx0, sy1 = tr_d2.pt(d0, z0)
        sx1, sy0 = tr_d2.pt(d1, z1)
        w = sw if sw is not None else lw("detail")
        return f'<rect x="{sx0:.2f}" y="{sy0:.2f}" width="{sx1 - sx0:.2f}" height="{sy1 - sy0:.2f}" fill="{fill}" stroke="{stroke}" stroke-width="{w:.2f}" />'

    # Contextual wall top & packers directly beneath cill (Z = 420..460)
    parts.append(rect_d2(-82.0, 420.0, 20.0, 450.0, "url(#hatch-masonry)", PALETTE["muted"], lw("object")))
    parts.append(rect_d2(20.0, 420.0, 120.0, 450.0, "#e2e6ea", PALETTE["muted"], lw("detail")))
    parts.append(rect_d2(120.0, 420.0, 220.0, 450.0, "url(#hatch-masonry)", PALETTE["muted"], lw("object")))
    parts.append(rect_d2(230.0, 420.0, 245.0, 460.0, "#eef1f4", PALETTE["muted"], lw("detail")))
    # 3 stacked aluminium packers (450..460) per DXF B2
    for zp0, zp1 in ((450.0, 453.0), (453.5, 456.5), (457.0, 460.0)):
        parts.append(rect_d2(-62.0, zp0, 220.0, zp1, "#cfd6dc", PALETTE["ink"], lw("hatch")))
    parts.append(svg_break_line_h(tr_d2.x(-92.0), tr_d2.x(255.0), tr_d2.y(420.0)))

    # Exact DXF Cill, Windowboard, Bottom Rail, Twin Weatherseals, Staff Bead, Glazing Bead, 20 mm DGU (clipped at Z=606 for generous top breathing room below Detail 2 banner!)
    parts.extend(_draw_vertical_dxf_components(tr_d2, b2_ents, dz_mm=0.0, z_clip=(458.0, 606.0)))
    parts.append(svg_break_line_h(tr_d2.x(22.0), tr_d2.x(56.0), tr_d2.y(606.0)))

    # Crisp dimensions on Detail 2 (1:2)
    parts.append(
        svg_dim_chain_h(
            [tr_d2.x(-122.0), tr_d2.x(-82.0), tr_d2.x(20.0), tr_d2.x(120.0), tr_d2.x(220.0), tr_d2.x(245.0), tr_d2.x(276.0)],
            tr_d2.y(401.0),
            [tr_d2.y(460.0), tr_d2.y(420.0), tr_d2.y(420.0), tr_d2.y(420.0), tr_d2.y(420.0), tr_d2.y(420.0), tr_d2.y(460.0)],
            ["40", "102 Brick", "100 Cavity", "100 Block", "25", "31"],
            text_above=False,
            font_px=15.5,
        )
    )
    # Cill 216.0 mm & Windowboard 194.0 mm span dims (raise 194.0 mm dim to Z=525 so '70 Cill' has clear space below - V2A-F2!)
    parts.append(svg_dim_h(tr_d2.x(-122.0), tr_d2.x(94.0), tr_d2.y(384.0), tr_d2.y(460.0), label="216.0 mm Painted Hardwood Cill", text_above=False, font_px=17.0))
    parts.append(svg_dim_h(tr_d2.x(82.0), tr_d2.x(276.0), tr_d2.y(525.0), tr_d2.y(490.0), label="194.0 mm MDF Bullnose Windowboard (12 mm Tongue)", font_px=16.5))
    parts.append(svg_dim_h(tr_d2.x(9.0), tr_d2.x(65.0), tr_d2.y(613.0), tr_d2.y(586.93), label="56.0 Bottom Rail", font_px=16.0))
    # Vertical heights on Detail 2 ('70 Cill' raised cleanly above windowboard with halo; '30' sits 25 px inside right edge!)
    parts.append(svg_dim_v(tr_d2.y(530.0), tr_d2.y(460.0), tr_d2.x(108.0), tr_d2.x(94.0), label="70 Cill", text_left=False, font_px=15.0, label_dy=-55.0, halo=True))
    parts.append(svg_dim_v(tr_d2.y(490.0), tr_d2.y(460.0), tr_d2.x(280.5), tr_d2.x(276.0), label="30", text_left=False, font_px=15.0))
    parts.append(svg_dim_v(tr_d2.y(586.93), tr_d2.y(518.93), tr_d2.x(-14.0), tr_d2.x(9.0), label="70 Nom. (68.0)", font_px=15.5))

    # Crisp leaders on Detail 2 (10 mm Packers tucked completely between D=245 skim face and D=276 ext line - ZERO crossing!)
    parts.append(svg_callout_leader(tr_d2.pt(-117.0, 498.5), tr_d2.pt(-108.0, 560.0), tr_d2.x(-98.0), "R5.0 Nose & 5\u00b0 Slope", "Painted hardwood cill (NO column)", font_px=15.0))
    parts.append(svg_callout_leader(tr_d2.pt(-109.0, 464.0), tr_d2.pt(-114.0, 434.0), tr_d2.x(-110.0), "R5.0 Drip", "D=-109.0", font_px=14.0))
    parts.append(svg_callout_leader(tr_d2.pt(26.5, 520.0), tr_d2.pt(-38.0, 528.0), tr_d2.x(-46.0), "Twin Weatherseals", "Under 5\u00b0 sloped bottom rail", font_px=15.0))
    parts.append(svg_callout_leader(tr_d2.pt(79.5, 537.5), tr_d2.pt(126.0, 558.0), tr_d2.x(138.0), "15 x 25 Staff Bead", "Z = 530..545 mm (R6.5)", font_px=15.0))
    parts.append(svg_callout_leader(tr_d2.pt(56.5, 582.0), tr_d2.pt(126.0, 594.0), tr_d2.x(138.0), "10 x 12 Ovolo Bead", "+ 20 mm DGU (4-12-4) & Edgetech", font_px=15.0))
    parts.append(svg_callout_leader(tr_d2.pt(276.0, 472.5), tr_d2.pt(232.0, 548.0), tr_d2.x(222.0), "R12.5 Bullnose Edge", "31 mm overhang past skim face", font_px=15.0))
    parts.append(svg_callout_leader(tr_d2.pt(216.0, 455.0), tr_d2.pt(247.0, 438.0), tr_d2.x(249.0), "10 mm Packers", "Z=+450..+460", font_px=13.5))

    main_svg = (
        f'<svg viewBox="0 0 {canvas_w} {svg_h}" width="{canvas_w}" height="{svg_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{canvas_w}px; height:{svg_h}px; display:block; flex:0 0 auto; '
        f'border:1.5px solid {PALETTE["grid"]}; background:#ffffff;">\n'
        + "\n".join(parts)
        + "\n</svg>"
    )

    notes = [
        NoteGroup(
            heading="VERTICAL DATUM & DXF FIX",
            notes=[
                CodedNote(
                    "TD01",
                    "-100.00 mm DXF Cill Offset Corrected",
                    "In raw CAD Files Dump DXF, the upper cill detail block sat at Y = 1,094.00 mm, exactly +100.00 mm above the +460.00 mm packer top. All assembled coordinates apply the verified -100.00 mm correction.",
                ),
                CodedNote(
                    "TD02",
                    "Unified Front-to-Back Depth Datum",
                    "All vertical and plan profiles lock cleanly to Master Datum D = 0.00 mm (Outer Frame Front Face): frame 0..94 mm, casement leaf 9..65 mm (56 mm), 20 mm DGU 29..49 mm, staff bead 67..92 mm.",
                ),
                CodedNote(
                    "TD03",
                    "Exact 0.00 mm Vertical Stack Closure",
                    "Inside the 1,125.00 mm frame opening (460..1,585): bottom rail 518.93..586.93 (68.00 mm) + actual glass sightline 903.07 mm (586.93..1,490.00, -6.93 mm vs Ref 05 schematic 910) + head rail 92.17 mm + 2.83 mm seal = 1,585.00 mm exact.",
                ),
            ],
        ),
        NoteGroup(
            heading="SURVEYED DOUBLE-LET JOINERY & KINEMATICS",
            notes=[
                CodedNote(
                    "TD04",
                    "Double-Let into Head Rail ONLY (20_1015)",
                    "Adam's surveyed 104 x 100 x 4 mm, dia 12.0 mm flush-back hinge (30_1002, Sheet 06) sits inside a 9.17 mm double-let pocket cut ONLY into Head Rail 20_1015 (Z = 1,573..1,582.17; 83.0 mm solid timber left). The 94 x 70 headbeam underside (Z = 1,585.0) stays 100% flat and unchopped (0.00 mm chop).",
                ),
                CodedNote(
                    "TD05",
                    "Flush-Back Zero-Clash Barrel (0.0 mm3)",
                    "Unswaged flat-back leaves (0.0 mm swage) seat the dia 12.0 mm barrel at Pivot (D = +3.0, Z = 1,579.0): tangent to Z = 1,585.0 headbeam & D = 9.0 casement front with 0.0 mm3 clash. Leaves embed 46.0 mm (D = 9..55), leaving 10.0 mm rear margin.",
                ),
                CodedNote(
                    "TD06",
                    "Workshop Groove Bridge & Stays",
                    "Outer screw col (D = 45.0 mm) clears the R5.0 anti-capillary groove (D = 30..40) by +5.0 mm; inner screw col (D = 36.0 mm) falls in the groove -> locally stop/bridge R5.0 groove across the two 100 mm hinge screw zones. Top-hung hardware: 2x bottom-rail stays (> 650 mm).",
                ),
                CodedNote(
                    "TD07",
                    "Confirmed Low Wall Mass & NO Column",
                    "Confirmed by Adam (01-Dec-2026): 302 mm cavity wall + 25 mm internal skim + floor slab modelled as clean contextual mass by others (zero exempt MAT200 NPR brick textures). Exterior column omitted.",
                ),
            ],
        ),
    ]

    extra_css = """
.na-main-canvas { padding: 22px 44px 18px 44px; gap: 0; }
.notes-col { padding: 22px 26px 18px 26px; }
.notes-main-title { font-size: 26px; padding-bottom: 10px; margin-bottom: 10px; }
.note-title { font-size: 17.0px; }
.note-body { font-size: 15.0px; line-height: 1.32; }
.note-item { padding: 8px 0; }
"""

    return write_and_render_sheet(
        html_path=OUT_SHEETS_DIR / "VG03_TD_04__TopHung_Window_Vertical_Section.html",
        png_path=OUT_SHEETS_DIR / "VG03_TD_04__TopHung_Window_Vertical_Section.png",
        header=HeaderSpec(
            eyebrow="NOBLE ARCHITECTURE \u00b7 VALE DETAIL LIBRARY (VG03) \u00b7 VERTICAL SECTION & DOUBLE-LET KINEMATICS",
            title="TOP-HUNG WINDOW CASEMENT MAQUETTE - VERTICAL SECTION & KINEMATICS (21_1002)",
            sheet_counter="Sheet 04 of 06",
            right_subtitle="Scale 1:10 / 1:2 @ ISO A3",
            right_meta="Surveyed 104 x 100 x 4 mm Flush-Back Double-Let Hinge (30_1002) | ROT001 0\u00b0..45\u00b0 Outward",
        ),
        title_block=TitleBlockSpec(
            **TITLE_BLOCK_DEFAULTS,
            drawing_title="Top-Hung Window Casement Maquette - Vertical Section & Kinematics (21_1002)",
            document_id="VG03_TD_04",
            scale="1:10 / 1:2 @ ISO A3",
        ),
        main_html=main_svg,
        notes_groups=notes,
        notes_width_mm=notes_w_mm,
        extra_css=extra_css,
    )


# ---------------------------------------------------------------------------
# 7. SHEET 05 - SIDE-HUNG WINDOW MAQUETTE: ELEVATION, PLAN & HINGE DETAILS (21_1001)
# ---------------------------------------------------------------------------

def render_sheet_05(data: dict) -> dict:
    master = data["master"]
    cad = data["cad"]
    fw = master["WindowFrameworkShared"]
    sh = master["SideHungWindowAssembly_21_1001"]
    vs = fw["VerticalStackFromInternalCffl"]
    hp = sh["HingeSpec"]
    dl = sh["DoubleLetCasementJoinery"]
    sk = sh["Kinematics"]

    c1_ents = cad["Region_C1_WindowPlanView_PanelSection_Ref03Middle"]["Entities"]
    c2_ents = cad["Region_C2_WindowPlanView_FrameUpright44x94_Ref03Sides"]["Entities"]

    canvas_w = main_canvas_inner_width_px(has_notes=True, notes_width_mm=94.0)  # 3062 px exact
    svg_h = 2490

    # EXACT 1:10 Front Elevation (identical scale & maquette footprint to Sheet 03!)
    tr_el = ScaleTransform(1.0, 10.0, 0.0, 0.0, 1155.0, 1815.0)  # Z=-190 -> y=2005, Z=1655 -> y=160!

    parts = [
        svg_cad_defs(),
        # Panel dividers (Panel 1 Elevation top-left, Panel 2 Plan C-C bottom-left, Panel 3 Detail E top-right,
        # Panel 4 Detail F mid-right, Panel 5 1:20 Complete +85 deg Kinematics bottom-right!)
        f'<line x1="2235" y1="10" x2="2235" y2="1865" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="2305" y1="2028" x2="2305" y2="{svg_h - 10}" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="10" y1="2028" x2="2305" y2="2028" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="2235" y1="932" x2="{canvas_w - 10}" y2="932" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        f'<line x1="2235" y1="1865" x2="{canvas_w - 10}" y2="1865" stroke="{PALETTE["grid"]}" stroke-width="1.8" />',
        svg_view_banner(24, 34, "1. FRONT ELEVATION - SIDE-HUNG CASEMENT MAQUETTE (LEFT-HUNG, NO COLUMN)", "1:10 @ ISO A3 | 2,030 mm Cut"),
        svg_view_banner(2258, 34, "DETAIL E - LEFT HANGING STILE & DOUBLE-LET HINGE", "1:2 @ ISO A3"),
        svg_view_banner(2258, 966, "DETAIL F - RIGHT OPENING STILE & FASTENER ZONE", "1:2 @ ISO A3"),
        svg_view_banner(24, 2058, "2. SECTION C-C - FULL-BAY HORIZONTAL PLAN & LEFT STILE CLEARANCE CHECK", "1:5 @ ISO A3 | Exact DXF"),
        svg_view_banner(2324, 1898, "3. COMPLETE +85\u00b0 OUTWARD SWEEP (ROT001)", "1:20 @ ISO A3"),
    ]

    # ---- PANEL 1: 1:10 FRONT ELEVATION (SIDE-HUNG 21_1001, LEFT-HUNG) ----
    x_ma_l, x_ma_r = -1015.0, 1015.0
    x_ul0, x_ul1 = -529.5, -485.5
    x_ur0, x_ur1 = 485.5, 529.5
    z_gl = vs["ExternalGroundLineZMm"]               # -190.0
    z_cffl = vs["InternalCfflZMm"]                   # 0.0
    z_wtop = vs["LowWallTopZMm"]                     # 450.0
    z_cill_us = vs["CillUndersideZMm"]               # 460.0
    z_cill_ft = vs["CillFrontNoseTopZMm"]            # 509.14
    z_br_bot = vs["CasementBottomRailZRangeMm"][0]   # 518.93
    z_br_top = vs["CasementBottomRailZRangeMm"][1]   # 586.93
    z_hr_bot = vs["CasementHeadRailZRangeMm"][0]     # 1490.00
    z_hr_top = vs["CasementHeadRailZRangeMm"][1]     # 1582.17
    z_hb_us = vs["HeadbeamUndersideZMm"]             # 1585.00
    z_hb_top = vs["HeadbeamTopZMm"]                  # 1655.00

    def rect_el(x0: float, z0: float, x1: float, z1: float, fill: str, stroke: str = PALETTE["ink"], sw: float | None = None, dash: str = "") -> str:
        sx0, sy1 = tr_el.pt(x0, z0)
        sx1, sy0 = tr_el.pt(x1, z1)
        w = sw if sw is not None else lw("object")
        da = f' stroke-dasharray="{dash}"' if dash else ""
        return f'<rect x="{sx0:.2f}" y="{sy0:.2f}" width="{sx1 - sx0:.2f}" height="{sy1 - sy0:.2f}" fill="{fill}" stroke="{stroke}" stroke-width="{w:.2f}"{da} />'

    # Contextual low wall mass & 10 mm packers
    parts.append(rect_el(x_ma_l, z_gl, x_ma_r, z_wtop, "url(#hatch-masonry)", PALETTE["muted"], lw("object")))
    parts.append(rect_el(x_ma_l, z_wtop, x_ma_r, z_cill_us, "#d8dee4", PALETTE["muted"], lw("detail")))
    parts.append(
        f'<line x1="{tr_el.x(x_ma_l - 35):.2f}" y1="{tr_el.y(z_gl):.2f}" x2="{tr_el.x(x_ma_r + 35):.2f}" y2="{tr_el.y(z_gl):.2f}" '
        f'stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />'
    )
    parts.append(
        f'<line x1="{tr_el.x(x_ma_l):.2f}" y1="{tr_el.y(z_cffl):.2f}" x2="{tr_el.x(x_ma_r):.2f}" y2="{tr_el.y(z_cffl):.2f}" '
        f'stroke="{PALETTE["glazing_blue"]}" stroke-width="1.6" stroke-dasharray="16,7,4,7" />'
    )
    parts.append(
        f'<text x="{tr_el.x(x_ma_r - 12):.2f}" y="{tr_el.y(z_cffl) - 8:.2f}" text-anchor="end" '
        f'font-family="Open Sans, sans-serif" font-weight="400" font-size="15.5" fill="{PALETTE["glazing_blue"]}">'
        f'Internal CFFL \u00b10.00 (dashed)</text>'
    )

    # Continuous cill & hidden windowboard
    parts.append(rect_el(x_ma_l, z_cill_us, x_ma_r, z_cill_ft, "#f3ede0", PALETTE["ink"], lw("object")))
    parts.append(rect_el(x_ma_l, 460.0, x_ma_r, 490.0, "none", PALETTE["frame_line"], lw("hatch"), dash="10,6"))

    # Adjacent stub bays (NO column!)
    for bx0, bx1 in ((x_ma_l, x_ul0), (x_ur1, x_ma_r)):
        parts.append(rect_el(bx0, z_br_bot, bx1, z_hb_us, "#f9fafb", PALETTE["frame_line"], lw("detail")))
        if bx1 == x_ul0:
            parts.append(rect_el(x_ul0 - 65.0, z_br_bot, x_ul0, z_hb_us, "#ffffff", PALETTE["frame_line"], lw("detail")))
            parts.append(rect_el(x_ul0 - 65.0 - 263.0, z_br_top, x_ul0 - 65.0, z_hr_bot, "#f2f7fa", PALETTE["frame_line"], lw("hatch")))
            parts.append(rect_el(x_ma_l, z_br_top, x_ul0 - 65.0 - 263.0 - 26.0, z_hr_bot, "#f2f7fa", PALETTE["frame_line"], lw("hatch")))
        else:
            parts.append(rect_el(x_ur1, z_br_bot, x_ur1 + 65.0, z_hb_us, "#ffffff", PALETTE["frame_line"], lw("detail")))
            parts.append(rect_el(x_ur1 + 65.0, z_br_top, x_ur1 + 65.0 + 263.0, z_hr_bot, "#f2f7fa", PALETTE["frame_line"], lw("hatch")))
            parts.append(rect_el(x_ur1 + 65.0 + 263.0 + 26.0, z_br_top, x_ma_r, z_hr_bot, "#f2f7fa", PALETTE["frame_line"], lw("hatch")))
        # Centre Adjacent Bay Stub label strictly inside the clean 263 mm adjacent pane (zero line crossing!)
        adj_cx = (x_ul0 - 65.0 - 131.5) if bx1 == x_ul0 else (x_ur1 + 65.0 + 131.5)
        parts.append(
            f'<text x="{tr_el.x(adj_cx):.2f}" y="{tr_el.y(1320):.2f}" text-anchor="middle" '
            f'font-family="Open Sans, sans-serif" font-weight="300" font-size="14.5" fill="{PALETTE["muted"]}">Adjacent Bay Stub (485.5 mm)</text>'
        )

    # Continuous 94 x 70 Headbeam & Two 44 x 94 Frame Uprights
    parts.append(rect_el(x_ma_l, z_hb_us, x_ma_r, z_hb_top, "#faf8f3", PALETTE["ink"], lw("object")))
    parts.append(rect_el(x_ul0, z_cill_ft, x_ul1, z_hb_us, "#f5f1e8", PALETTE["ink"], lw("object")))
    parts.append(rect_el(x_ur0, z_cill_ft, x_ur1, z_hb_us, "#f5f1e8", PALETTE["ink"], lw("object")))

    # Central Side-Hung Casement Leaf (965 x 1,063.24 mm timber inside 971 mm clear bay)
    parts.append(rect_el(-482.5, z_br_bot, 482.5, z_hr_top, "#ffffff", PALETTE["ink"], lw("object")))
    pane_xs = [(-420.5, -157.5, "PANE 1"), (-131.5, 131.5, "PANE 2"), (157.5, 420.5, "PANE 3")]
    for px0, px1, _plbl in pane_xs:
        parts.append(rect_el(px0, z_br_top, px1, z_hr_bot, "#e8f2f8", PALETTE["glazing_blue"], lw("detail")))
        parts.append(rect_el(px0 + 4.0, z_br_top + 4.0, px1 - 4.0, z_hr_bot - 4.0, "none", PALETTE["glazing_blue"], 0.9))
        cx_p, cy_p = tr_el.pt(0.5 * (px0 + px1), 0.5 * (z_br_top + z_hr_bot))
        parts.append(
            f'<line x1="{cx_p - 45:.2f}" y1="{cy_p + 55:.2f}" x2="{cx_p + 35:.2f}" y2="{cy_p - 65:.2f}" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.1" stroke-opacity="0.35" />'
            f'<line x1="{cx_p - 15:.2f}" y1="{cy_p + 55:.2f}" x2="{cx_p + 50:.2f}" y2="{cy_p - 40:.2f}" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.1" stroke-opacity="0.35" />'
        )

    # UK Architectural Side-Hung Opening Triangle '<' pointing LEFT to mid-height of Left Hanging Stile!
    z_mid_case = 0.5 * (z_br_bot + z_hr_top)  # 1050.55 mm
    parts.append(
        f'<polyline points="{tr_el.x(482.5):.2f},{tr_el.y(z_hr_top):.2f} {tr_el.x(-482.5):.2f},{tr_el.y(z_mid_case):.2f} {tr_el.x(482.5):.2f},{tr_el.y(z_br_bot):.2f}" '
        f'fill="none" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.7" stroke-dasharray="12,8" stroke-opacity="0.82" />'
    )

    # 2x SURVEYED Vertical 104 x 100 x 4 mm, Ø12.0 mm Flush-Back Hinges (30_1012) along Left Hanging Stile
    z_h_top = float(hp["TopHingeCentreZMm"])               # 1432.17
    z_h_bot = float(hp["BottomHingeCentreZMm"])            # 668.93
    h_half_z = 0.5 * float(hp["BarrelLengthMm"])           # 50.0
    h_rad_x = float(hp["BarrelRadiusMm"])                  # 6.0
    x_h_cl = -485.5 + float(dl["PivotPointXRelBayMm"])     # -479.5 (spans -485.5..-473.5 flush against Left upright!)
    for z_hcl in (z_h_top, z_h_bot):
        parts.append(rect_el(x_h_cl - h_rad_x, z_hcl - h_half_z, x_h_cl + h_rad_x, z_hcl + h_half_z, "#d4cec5", PALETTE["ink"], lw("object")))
        for dzw in (-30.0, -10.0, 10.0, 30.0):
            hy = tr_el.y(z_hcl + dzw)
            parts.append(f'<line x1="{tr_el.x(x_h_cl - h_rad_x):.2f}" y1="{hy:.2f}" x2="{tr_el.x(x_h_cl + h_rad_x):.2f}" y2="{hy:.2f}" stroke="{PALETTE["ink"]}" stroke-width="1.1" />')

    # Indicative dashed interior Provisional Hardware Zones: Fastener (Right Stile) & 250 mm Stay (Bottom Rail)
    parts.append(rect_el(432.0, 1005.0, 476.0, 1096.0, "#eef5fa", PALETTE["glazing_blue"], 1.5, dash="6,4"))
    parts.append(rect_el(-125.0, 535.0, 125.0, 560.0, "#eef5fa", PALETTE["glazing_blue"], 1.5, dash="6,4"))

    # Architectural cut break lines at Left and Right maquette ends
    parts.append(svg_break_line_v(tr_el.x(x_ma_l), tr_el.y(z_hb_top + 25), tr_el.y(z_gl - 10), PALETTE["ink"]))
    parts.append(svg_break_line_v(tr_el.x(x_ma_r), tr_el.y(z_hb_top + 25), tr_el.y(z_gl - 10), PALETTE["ink"]))

    # Horizontal Plan Cut Line C-C painted BEFORE pane halos so zero strike-through!
    parts.append(svg_section_line(tr_el.x(-565.0), tr_el.y(920.0), tr_el.x(565.0), tr_el.y(920.0), "C", arrow_dir=(0.0, 1.0)))

    # Opaque pane labels & low wall label painted ABOVE cut lines
    for px0, px1, plbl in pane_xs:
        cx_p = tr_el.x(0.5 * (px0 + px1))
        parts.append(
            f'<rect x="{cx_p - 70:.2f}" y="{tr_el.y(1218):.2f}" width="140" height="58" rx="4" fill="#e8f2f8" />'
            f'<text x="{cx_p:.2f}" y="{tr_el.y(1195):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="600" font-size="16" fill="{PALETTE["glazing_blue"]}">{plbl}</text>'
            f'<text x="{cx_p:.2f}" y="{tr_el.y(1170):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="300" font-size="14.5" fill="{PALETTE["muted"]}">263 x 903.1 mm</text>'
        )
    lw_cx, lw_cy = tr_el.pt(0.0, z_wtop * 0.5)
    parts.append(
        f'<rect x="{lw_cx - 435:.2f}" y="{lw_cy - 18:.2f}" width="870" height="36" rx="4" fill="#ffffff" fill-opacity="0.95" />'
        f'<text x="{lw_cx:.2f}" y="{lw_cy + 6:.2f}" text-anchor="middle" '
        f'font-family="Open Sans, sans-serif" font-weight="600" font-size="17.5" fill="{PALETTE["muted"]}">'
        f'CONTEXTUAL LOW WALL MASS BY OTHERS (302 mm CAVITY | 650 mm EXT. / 460 mm INT. CFFL)</text>'
    )

    # Elevation Horizontal Dimension Chains (Top)
    parts.append(svg_dim_h(tr_el.x(x_ma_l), tr_el.x(x_ma_r), tr_el.y(z_hb_top + 96), tr_el.y(z_hb_top), label="2,030 mm Symmetric Maquette Width (2 x 1,015 mm Bay Pitch)", font_px=18.5))
    parts.append(
        svg_dim_chain_h(
            [tr_el.x(x_ma_l), tr_el.x(x_ul0), tr_el.x(x_ul1), tr_el.x(x_ur0), tr_el.x(x_ur1), tr_el.x(x_ma_r)],
            tr_el.y(z_hb_top + 52),
            [tr_el.y(z_hb_top)] * 6,
            ["485.5 Stub", "44", "971.0 Clear Casement Bay", "44", "485.5 Stub"],
            text_above=True,
            font_px=17.0,
        )
    )
    # Hinge vertical spacing chain on Left stub side (150 / 763.24 CL-to-CL / 150)
    z_h_chain = [z_hr_top, z_h_top, z_h_bot, z_br_bot]
    parts.append(
        svg_dim_chain_v(
            [tr_el.y(z) for z in z_h_chain],
            tr_el.x(-585.0),
            [tr_el.x(x_ul0)] * len(z_h_chain),
            ["150", "763.24 Hinge CL", "150"],
            text_left=True,
            font_px=15.0,
        )
    )
    # Crisp Elevation Callout Badges seated strictly inside open unobstructed panes (ZERO dim-chain or stub-line crossings! V2R2A-F2)
    # 1. Left Surveyed Hinges badge inside clear top of PANE 1 (X = -412..-166, Z = 1380..1464) with short non-crossing leader!
    hb_x0, hb_y0 = tr_el.pt(-412.0, 1466.0)
    hb_x1, hb_y1 = tr_el.pt(-166.0, 1384.0)
    h_dot_x, h_dot_y = tr_el.pt(x_h_cl + h_rad_x, z_h_top)
    parts.append(
        f'<g class="cad-leader">'
        f'<circle cx="{h_dot_x:.2f}" cy="{h_dot_y:.2f}" r="{mm(0.45):.2f}" fill="{PALETTE["terracotta"]}" />'
        f'<line x1="{h_dot_x:.2f}" y1="{h_dot_y:.2f}" x2="{hb_x0:.2f}" y2="{h_dot_y:.2f}" stroke="{PALETTE["terracotta"]}" stroke-width="{lw("dim"):.2f}" />'
        f'<rect x="{hb_x0:.2f}" y="{hb_y0:.2f}" width="{hb_x1 - hb_x0:.2f}" height="{hb_y1 - hb_y0:.2f}" rx="4" '
        f'fill="#ffffff" fill-opacity="0.96" stroke="{PALETTE["terracotta"]}" stroke-width="1.3" />'
        f'<text x="{hb_x0 + 10:.2f}" y="{hb_y0 + 24:.2f}" font-family="Open Sans, sans-serif" font-weight="600" font-size="13.8" fill="{PALETTE["terracotta"]}">2x Surveyed Hinges (30_1012)</text>'
        f'<text x="{hb_x0 + 10:.2f}" y="{hb_y0 + 45:.2f}" font-family="Open Sans, sans-serif" font-weight="400" font-size="12.6" fill="{PALETTE["body"]}">104x100x4 | Double-Let (20_1014)</text>'
        f'<text x="{hb_x0 + 10:.2f}" y="{hb_y0 + 65:.2f}" font-family="Open Sans, sans-serif" font-weight="300" font-size="12.2" fill="{PALETTE["muted"]}">Left 44x94 Upright UNCHOPPED</text>'
        f'</g>'
    )
    # 2. Right PROVISIONAL Fastener Zone badge strictly inside Right Adjacent Pane (X = +604..+848, clear of 594.5 & 857.5 mullions!)
    fb_x0, fb_y0 = tr_el.pt(604.0, 1090.0)
    fb_x1, fb_y1 = tr_el.pt(848.0, 1010.0)
    f_dot_x, f_dot_y = tr_el.pt(476.0, 1050.5)
    parts.append(
        f'<g class="cad-leader">'
        f'<circle cx="{f_dot_x:.2f}" cy="{f_dot_y:.2f}" r="{mm(0.45):.2f}" fill="{PALETTE["glazing_blue"]}" />'
        f'<line x1="{f_dot_x:.2f}" y1="{f_dot_y:.2f}" x2="{fb_x0:.2f}" y2="{f_dot_y:.2f}" stroke="{PALETTE["glazing_blue"]}" stroke-width="{lw("dim"):.2f}" />'
        f'<rect x="{fb_x0:.2f}" y="{fb_y0:.2f}" width="{fb_x1 - fb_x0:.2f}" height="{fb_y1 - fb_y0:.2f}" rx="4" '
        f'fill="#ffffff" fill-opacity="0.96" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.3" />'
        f'<text x="{fb_x0 + 10:.2f}" y="{fb_y0 + 24:.2f}" font-family="Open Sans, sans-serif" font-weight="600" font-size="13.8" fill="{PALETTE["glazing_blue"]}">PROVISIONAL Fastener Zone</text>'
        f'<text x="{fb_x0 + 10:.2f}" y="{fb_y0 + 45:.2f}" font-family="Open Sans, sans-serif" font-weight="400" font-size="12.6" fill="{PALETTE["body"]}">1x Brass Fastener (Z=1,050.5)</text>'
        f'<text x="{fb_x0 + 10:.2f}" y="{fb_y0 + 65:.2f}" font-family="Open Sans, sans-serif" font-weight="300" font-size="12.2" fill="{PALETTE["muted"]}">ValeSpec &lt;1,200 mm height rule</text>'
        f'</g>'
    )
    # 3. Right PROVISIONAL 250 mm Stay Zone badge strictly inside Right Adjacent Pane (X = +604..+848, Z = 656..736!)
    sb_x0, sb_y0 = tr_el.pt(604.0, 736.0)
    sb_x1, sb_y1 = tr_el.pt(848.0, 656.0)
    s_dot_x, s_dot_y = tr_el.pt(125.0, 548.0)
    s_kn1_x, s_kn1_y = tr_el.pt(455.0, 548.0)
    s_kn2_x, s_kn2_y = tr_el.pt(560.0, 696.0)
    parts.append(
        f'<g class="cad-leader">'
        f'<circle cx="{s_dot_x:.2f}" cy="{s_dot_y:.2f}" r="{mm(0.45):.2f}" fill="{PALETTE["glazing_blue"]}" />'
        f'<polyline points="{s_dot_x:.2f},{s_dot_y:.2f} {s_kn1_x:.2f},{s_kn1_y:.2f} {s_kn2_x:.2f},{s_kn2_y:.2f} {sb_x0:.2f},{s_kn2_y:.2f}" '
        f'fill="none" stroke="{PALETTE["glazing_blue"]}" stroke-width="{lw("dim"):.2f}" />'
        f'<rect x="{sb_x0:.2f}" y="{sb_y0:.2f}" width="{sb_x1 - sb_x0:.2f}" height="{sb_y1 - sb_y0:.2f}" rx="4" '
        f'fill="#ffffff" fill-opacity="0.96" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.3" />'
        f'<text x="{sb_x0 + 10:.2f}" y="{sb_y0 + 24:.2f}" font-family="Open Sans, sans-serif" font-weight="600" font-size="13.8" fill="{PALETTE["glazing_blue"]}">PROVISIONAL 250 mm Stay</text>'
        f'<text x="{sb_x0 + 10:.2f}" y="{sb_y0 + 45:.2f}" font-family="Open Sans, sans-serif" font-weight="400" font-size="12.6" fill="{PALETTE["body"]}">1x Brass Stay on Bottom Rail</text>'
        f'<text x="{sb_x0 + 10:.2f}" y="{sb_y0 + 65:.2f}" font-family="Open Sans, sans-serif" font-weight="300" font-size="12.2" fill="{PALETTE["muted"]}">Interior face zone (Z = 545 mm)</text>'
        f'</g>'
    )

    # Elevation Vertical Dimension Chains (Far Left)
    parts.append(svg_dim_v(tr_el.y(z_hb_top), tr_el.y(z_gl), tr_el.x(x_ma_l - 88), tr_el.x(x_ma_l), label="1,845 mm Overall", font_px=18.0))
    z_el_chain = [z_hb_top, z_hb_us, z_hr_bot, z_br_top, z_br_bot, z_cill_us, z_gl]
    parts.append(
        svg_dim_chain_v(
            [tr_el.y(z) for z in z_el_chain],
            tr_el.x(x_ma_l - 42),
            [tr_el.x(x_ma_l)] * len(z_el_chain),
            ["70", "95", "903.1 Glass", "68", "58.9", "650 Ext. Wall"],
            text_left=True,
            font_px=15.5,
        )
    )

    # ---- PANEL 2: SECTION C-C (1:5 FULL-BAY HORIZONTAL PLAN SECTION + LEFT STILE +85 DEG CLEARANCE CHECK) ----
    # Y = 94 (Interior) at y = 2186, Y = 0 (Exterior) at y = 2374 -> leaves 116 px below for +85 deg local stub check!
    tr_p5 = ScaleTransform(1.0, 5.0, 0.0, 47.0, 1122.0, 2280.0)

    parts.extend(_draw_plan_dxf_cluster(tr_p5, c2_ents, dx_mm=-529.5, detail_mode=False))
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c2_ents, dx_mm=485.5, detail_mode=False))
    c1_left_stile = [e for e in c1_ents if (e.get("exact_bbox_mm") or [999])[0] < 70.0]
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c1_left_stile, dx_mm=-485.5, x_clip=(-486.0, -415.0), detail_mode=False))
    c1_gb1 = [e for e in c1_ents if 105.0 <= (e.get("exact_bbox_mm") or [0])[0] <= 140.0]
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c1_gb1, dx_mm=-267.5, x_clip=(-162.0, -127.0), detail_mode=False))
    c1_gb2 = [e for e in c1_ents if 178.0 <= (e.get("exact_bbox_mm") or [0])[0] <= 212.0]
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c1_gb2, dx_mm=-49.5, x_clip=(127.0, 162.0), detail_mode=False))
    c1_right_stile = [e for e in c1_ents if (e.get("exact_bbox_mm") or [0])[0] >= 250.0]
    parts.extend(_draw_plan_dxf_cluster(tr_p5, c1_right_stile, dx_mm=168.5, x_clip=(415.0, 486.0), detail_mode=False))

    # Continuous frame lines & 3 full-width parallel 4 mm DGU panes
    for y_proj in (0.0, 67.0, 92.0, 94.0):
        p0, p1 = tr_p5.pt(-485.5, y_proj), tr_p5.pt(485.5, y_proj)
        parts.append(f'<line x1="{p0[0]:.2f}" y1="{p0[1]:.2f}" x2="{p1[0]:.2f}" y2="{p1[1]:.2f}" stroke="{PALETTE["frame_line"]}" stroke-width="1.0" />')
    for gx0, gx1 in ((-429.0, -149.0), (-140.0, 140.0), (149.0, 429.0)):
        for gy0, gy1 in ((29.0, 33.0), (45.0, 49.0)):
            sx0, sy1 = tr_p5.pt(gx0, gy0)
            sx1, sy0 = tr_p5.pt(gx1, gy1)
            parts.append(
                f'<rect x="{sx0:.2f}" y="{sy0:.2f}" width="{sx1 - sx0:.2f}" height="{sy1 - sy0:.2f}" '
                f'fill="{PALETTE["glazing_fill"]}" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.4" />'
            )

    # Surveyed Side-Hung Flush-Back Hinge Barrel Marker & Local +85 deg Outward Stile Stub (v3.0 pivot X=+6.0 -> -479.5, D=+3.0)
    piv_p5_w = (-485.5 + float(dl["PivotPointXRelBayMm"]), float(dl["PivotPointDepthDMm"]))  # (-479.5, +3.0)
    piv_p5_s = tr_p5.pt(*piv_p5_w)
    stile_stub_open = rotate_pts_world([(-482.5, 9.0), (-442.0, 9.0), (-442.0, 65.0), (-482.5, 65.0)], piv_p5_w, -85.0)
    parts.append(
        svg_path_from_world_pts(stile_stub_open, tr_p5, closed=True, fill=PALETTE["terracotta"], stroke=PALETTE["terracotta"], stroke_w=1.8, dasharray="8,5", opacity=0.14)
    )
    parts.append(
        svg_path_from_world_pts(stile_stub_open, tr_p5, closed=True, fill="none", stroke=PALETTE["terracotta"], stroke_w=1.8, dasharray="8,5")
    )
    parts.append(f'<circle cx="{piv_p5_s[0]:.2f}" cy="{piv_p5_s[1]:.2f}" r="{tr_p5.d(6.0):.2f}" fill="#d4cec5" stroke="{PALETTE["ink"]}" stroke-width="1.8" />')
    parts.append(
        svg_dim_angle(
            piv_p5_s[0],
            piv_p5_s[1],
            tr_p5.d(36.0),
            0.0,
            85.0,
            "",
            sweep_cw=True,
            color=PALETTE["terracotta"],
            dashed=True,
            font_px=14.5,
        )
    )
    parts.append(
        f'<text x="{tr_p5.x(-385.0):.2f}" y="{tr_p5.y(-38.0):.2f}" font-family="Open Sans, sans-serif" font-weight="600" font-size="14.5" fill="{PALETTE["terracotta"]}">'
        f'ROT001__SideHinge (X=+6.0, D=+3.0 | 30_1012): +85\u00b0 stub clears Left upright (+3.0 mm) | Full 965 mm sweep at 1:20 right -></text>'
    )

    # Full-bay horizontal dimension chain & 971 clear opening cleanly ABOVE Plan C-C (zero clash with bottom swing!)
    x_plan_chain = [-529.5, -485.5, -420.5, -157.5, -131.5, 131.5, 157.5, 420.5, 485.5, 529.5]
    parts.append(
        svg_dim_chain_h(
            [tr_p5.x(x) for x in x_plan_chain],
            tr_p5.y(110.0),
            [tr_p5.y(94.0)] * len(x_plan_chain),
            ["44", "65", "263 Pane 1", "26", "263 Pane 2", "26", "263 Pane 3", "65", "44"],
            text_above=True,
            font_px=16.0,
        )
    )
    parts.append(svg_dim_h(tr_p5.x(-485.5), tr_p5.x(485.5), tr_p5.y(132.0), tr_p5.y(94.0), label="971.0 mm Clear Opening (965.0 mm Casement Timber + 2 x 3.0 mm Clearance)", font_px=16.8))
    parts.append(svg_dim_v(tr_p5.y(94.0), tr_p5.y(0.0), tr_p5.x(564.0), tr_p5.x(529.5), label="94.0 Frame", text_left=False, font_px=15.5))
    parts.append(
        f'<text x="{tr_p5.x(285.0):.2f}" y="{tr_p5.y(-14.0):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="300" font-size="14" letter-spacing="1.0" fill="{PALETTE["muted"]}">FRONT / EXTERIOR (Y = 0 mm)</text>'
    )
    # Detail E (Left Hanging Stile) & Detail F (Right Opening Stile) bubbles cleanly inside Pane 1 & Pane 3
    parts.append(svg_detail_bubble(tr_p5.x(-475.0), tr_p5.y(47.0), 66, (tr_p5.x(-390.0), tr_p5.y(82.0)), "DETAIL E", "1:2 Right"))
    parts.append(svg_detail_bubble(tr_p5.x(475.0), tr_p5.y(47.0), 66, (tr_p5.x(385.0), tr_p5.y(82.0)), "DETAIL F", "1:2 Right"))

    # ---- PANEL 3: DETAIL E (1:2) - LEFT HANGING STILE & SURVEYED FLUSH-BACK HINGE (30_1012, v3.0) ----
    tr_de = ScaleTransform(1.0, 2.0, 55.0, 47.0, 2652.0, 468.0)
    parts.extend(_draw_plan_dxf_cluster(tr_de, c2_ents, dx_mm=0.0, detail_mode=True))
    c1_de = [e for e in c1_ents if (e.get("exact_bbox_mm") or [999])[0] < 86.0]
    parts.extend(_draw_plan_dxf_cluster(tr_de, c1_de, dx_mm=44.0, x_clip=(43.5, 118.0), detail_mode=True))
    parts.append(svg_break_line_v(tr_de.x(118.0), tr_de.y(96.0), tr_de.y(-2.0)))

    # Carve exact 9.00 mm DOUBLE-LET MORTISE POCKET ONLY into Left Hanging Stile (20_1014: X = 47.0..56.0, D = 9.0..55.0)!
    sh_leaf_back_d = float(dl["HingeLeafBackEdgeDMm"])      # 55.0 mm (46.0 embed, 10.0 rear margin!)
    sh_piv_x = 44.0 + float(dl["PivotPointXRelBayMm"])      # 50.0 mm (X_rel = +6.0; spans 44.0..56.0 flush on upright!)
    sh_piv_d = float(dl["PivotPointDepthDMm"])              # +3.0 mm (D = -3.0..+9.0 flush on casement front!)
    sh_bar_r = float(hp["BarrelRadiusMm"])                  # 6.0 mm (Ø12.0!)
    sh_d_outer = float(dl["OuterScrewColumnDMm"])           # 45.0 mm (+5.0 clear of R5.0 groove!)
    sh_d_inner = float(dl["InnerScrewColumnDMm"])           # 36.0 mm (in groove band 30..40!)

    parts.append(
        svg_path_from_world_pts(
            [(46.8, 8.8), (56.0, 8.8), (56.0, sh_leaf_back_d), (46.8, sh_leaf_back_d)],
            tr_de,
            closed=True,
            fill="#ffffff",
            stroke="none",
            stroke_w=0.0,
        )
    )
    parts.append(
        svg_path_from_world_pts(
            [(47.0, sh_leaf_back_d), (56.0, sh_leaf_back_d), (56.0, 9.0)],
            tr_de,
            closed=False,
            fill="none",
            stroke=PALETTE["ink"],
            stroke_w=lw("cut_heavy"),
        )
    )
    # Blue highlight accent along the 100% FLAT UNCHOPPED Left upright face (X = 44.00, 0.00 mm chop!)
    parts.append(
        f'<line x1="{tr_de.x(44.0):.2f}" y1="{tr_de.y(0.0):.2f}" x2="{tr_de.x(44.0):.2f}" y2="{tr_de.y(94.0):.2f}" '
        f'stroke="{PALETTE["glazing_blue"]}" stroke-width="2.4" />'
    )
    # Surface-Fixed 4.0 mm Frame Leaf (X = 44.0..48.0, D = 3.0..55.0) on flat unchopped upright!
    parts.append(
        svg_path_from_world_pts(
            [(44.0, sh_piv_d), (48.0, sh_piv_d), (48.0, sh_leaf_back_d), (44.0, sh_leaf_back_d)],
            tr_de,
            closed=True,
            fill="url(#hatch-brass)",
            stroke=PALETTE["ink"],
            stroke_w=lw("object"),
        )
    )
    # Double-Let 4.0 mm Casement Leaf (X = 52.0..56.0, D = 3.0..55.0; 4.0 mm inner fold space 48..52) in stile pocket!
    parts.append(
        svg_path_from_world_pts(
            [(52.0, sh_piv_d), (56.0, sh_piv_d), (56.0, sh_leaf_back_d), (52.0, sh_leaf_back_d)],
            tr_de,
            closed=True,
            fill="url(#hatch-brass)",
            stroke=PALETTE["ink"],
            stroke_w=lw("object"),
        )
    )
    # Surveyed screw centrelines: Inner D=36 (amber groove bridge!) & Outer D=45 (blue clear!)
    for d_sc, col_sc in ((sh_d_inner, PALETTE["amber_ink"]), (sh_d_outer, PALETTE["glazing_blue"])):
        y_sc = tr_de.y(d_sc)
        parts.append(
            f'<line x1="{tr_de.x(35.0):.2f}" y1="{y_sc:.2f}" x2="{tr_de.x(64.0):.2f}" y2="{y_sc:.2f}" '
            f'stroke="{col_sc}" stroke-width="1.5" stroke-dasharray="6,4" />'
        )
    # Flush-Back Ø12.0 mm Barrel (R = 6.0) at ROT001__SideHinge (X = 50.0, D = +3.0; flush tangent to upright & stile!)
    s_bx, s_by = tr_de.pt(sh_piv_x, sh_piv_d)
    parts.append(f'<circle cx="{s_bx:.2f}" cy="{s_by:.2f}" r="{tr_de.d(sh_bar_r):.2f}" fill="#d4cec5" stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />')
    parts.append(f'<circle cx="{s_bx:.2f}" cy="{s_by:.2f}" r="{tr_de.d(2.4):.2f}" fill="#ffffff" stroke="{PALETTE["ink"]}" stroke-width="{lw("detail"):.2f}" />')
    parts.append(svg_centreline(s_bx - 36, s_by, s_bx + 36, s_by, PALETTE["terracotta"]))
    parts.append(svg_centreline(s_bx, s_by - 36, s_bx, s_by + 36, PALETTE["terracotta"]))

    # Crisp dimensions & leaders on DETAIL E (1:2)
    parts.append(
        svg_dim_chain_h(
            [tr_de.x(0.0), tr_de.x(44.0), tr_de.x(47.0), tr_de.x(109.0)],
            tr_de.y(105.0),
            [tr_de.y(94.0), tr_de.y(94.0), tr_de.y(65.0), tr_de.y(65.0)],
            ["44.0 Upright", "", "62.0 Hanging Stile"],
            text_above=True,
            font_px=15.0,
        )
    )
    parts.append(svg_dim_v(tr_de.y(94.0), tr_de.y(0.0), tr_de.x(-20.5), tr_de.x(0.0), label="94.0 Frame", font_px=15.5))
    parts.append(svg_dim_v(tr_de.y(65.0), tr_de.y(9.0), tr_de.x(124.0), tr_de.x(109.0), label="56.0 Stile", text_left=False, font_px=15.0))
    parts.append(svg_callout_leader(tr_de.pt(44.0, 62.0), tr_de.pt(40.5, 121.0), tr_de.x(18.0), "UNCHOPPED UPRIGHT (0.0 mm)", "4.0 mm frame leaf surface-fixed", color=PALETTE["glazing_blue"], font_px=13.8))
    parts.append(svg_callout_leader(tr_de.pt(56.0, sh_leaf_back_d), tr_de.pt(56.0, 121.0), tr_de.x(75.0), "9.00 mm Double-Let (20_1014)", "Cut ONLY in Stile (53.0 timber)", color=PALETTE["terracotta"], font_px=13.6))
    parts.append(svg_callout_leader((s_bx, s_by), tr_de.pt(32.0, -21.0), tr_de.x(25.0), "SURVEYED 104x100x4 HINGE", "30_1012 (\u00d812 @ X=+6, D=+3)", color=PALETTE["terracotta"], font_px=13.8))
    parts.append(svg_callout_leader(tr_de.pt(56.0, 36.0), tr_de.pt(68.0, -21.0), tr_de.x(74.0), "46.0 Emb. | 10.0 Margin", "Bridge R5.0 groove at D=36", color=PALETTE["amber_ink"], font_px=13.6))

    # ---- PANEL 4: DETAIL F (1:2) - RIGHT OPENING STILE & PROVISIONAL INTERIOR FASTENER ZONE ----
    tr_df = ScaleTransform(1.0, 2.0, 475.0, 47.0, 2630.0, 1410.0)
    parts.extend(_draw_plan_dxf_cluster(tr_df, c2_ents, dx_mm=485.5, detail_mode=True))
    # Include all DXF entities whose right edge reaches >= 238 mm (captures both 4 mm parallel DGU glass panes!)
    c1_df = [e for e in c1_ents if (e.get("exact_bbox_mm") or [0, 0, 0, 0])[2] >= 238.0]
    parts.extend(_draw_plan_dxf_cluster(tr_df, c1_df, dx_mm=168.5, x_clip=(408.0, 486.0), detail_mode=True))
    parts.append(svg_break_line_v(tr_df.x(408.0), tr_df.y(96.0), tr_df.y(-2.0)))

    # Highlight Provisional Interior Casement Fastener Mounting Zone (D = 65..92, X = 448..496)
    fz_x0, fz_y0 = tr_df.pt(448.0, 92.0)
    fz_x1, fz_y1 = tr_df.pt(496.0, 65.0)
    parts.append(
        f'<rect x="{fz_x0:.2f}" y="{fz_y0:.2f}" width="{fz_x1 - fz_x0:.2f}" height="{fz_y1 - fz_y0:.2f}" '
        f'fill="{PALETTE["glazing_blue"]}" fill-opacity="0.14" stroke="{PALETTE["glazing_blue"]}" '
        f'stroke-width="2.0" stroke-dasharray="8,5" />'
    )

    parts.append(
        svg_dim_chain_h(
            [tr_df.x(420.5), tr_df.x(482.5), tr_df.x(485.5), tr_df.x(529.5)],
            tr_df.y(105.0),
            [tr_df.y(65.0), tr_df.y(65.0), tr_df.y(94.0), tr_df.y(94.0)],
            ["62.0 Opening Stile", "", "44.0 Upright"],
            text_above=True,
            font_px=15.0,
        )
    )
    parts.append(svg_dim_v(tr_df.y(94.0), tr_df.y(0.0), tr_df.x(550.5), tr_df.x(529.5), label="94.0 Frame", text_left=False, font_px=15.0))
    parts.append(svg_callout_leader(tr_df.pt(468.0, 92.0), tr_df.pt(472.0, 121.0), tr_df.x(460.0), "PROVISIONAL FASTENER ZONE", "1x Brass Fastener (D=65..92 int.)", color=PALETTE["glazing_blue"], font_px=13.5))
    parts.append(svg_callout_leader(tr_df.pt(478.0, 86.0), tr_df.pt(494.0, 121.0), tr_df.x(502.0), "15 x 25 Staff Bead", "Compression stop", font_px=14.0))
    parts.append(svg_callout_leader(tr_df.pt(484.0, 18.0), tr_df.pt(494.0, -16.0), tr_df.x(500.0), "3.0 mm Gap", "+1.00 swing clear", font_px=14.0))
    parts.append(svg_callout_leader(tr_df.pt(418.0, 39.0), tr_df.pt(440.0, -16.0), tr_df.x(434.0), "20 mm DGU (4-12-4)", "10 x 12 ovolo + seals", font_px=14.0))

    # ---- PANEL 5 (BOTTOM-RIGHT): COMPLETE 1:20 0 -> +85 DEG OUTWARD SWEEP KINEMATICS DIAGRAM ----
    tr_k20 = ScaleTransform(1.0, 20.0, 0.0, 0.0, 2685.0, 1986.0)  # 0.5 px/mm!
    # Left & Right 44 x 94 Uprights
    for ux0, ux1 in ((-529.5, -485.5), (485.5, 529.5)):
        parts.append(
            svg_path_from_world_pts([(ux0, 0.0), (ux1, 0.0), (ux1, 94.0), (ux0, 94.0)], tr_k20, closed=True, fill="url(#hatch-timber)", stroke=PALETTE["ink"], stroke_w=lw("object"))
        )
    # Closed casement leaf (-482.5..+482.5, Y = 9..65)
    parts.append(
        svg_path_from_world_pts([(-482.5, 9.0), (482.5, 9.0), (482.5, 65.0), (-482.5, 65.0)], tr_k20, closed=True, fill="#ffffff", stroke=PALETTE["ink"], stroke_w=lw("object"))
    )
    parts.append(
        svg_path_from_world_pts([(-420.5, 29.0), (420.5, 29.0), (420.5, 49.0), (-420.5, 49.0)], tr_k20, closed=True, fill=PALETTE["glazing_fill"], stroke=PALETTE["glazing_blue"], stroke_w=1.2)
    )
    # Full +85 deg Outward-Open Casement Leaf rotated around ROT001__SideHinge (-479.5, +3.0)!
    piv_k_w = (-485.5 + float(dl["PivotPointXRelBayMm"]), float(dl["PivotPointDepthDMm"]))  # (-479.5, +3.0)
    piv_k_s = tr_k20.pt(*piv_k_w)
    case_open_85 = rotate_pts_world([(-482.5, 9.0), (482.5, 9.0), (482.5, 65.0), (-482.5, 65.0)], piv_k_w, -85.0)
    parts.append(svg_path_from_world_pts(case_open_85, tr_k20, closed=True, fill=PALETTE["terracotta"], stroke=PALETTE["terracotta"], stroke_w=1.8, dasharray="10,5", opacity=0.14))
    parts.append(svg_path_from_world_pts(case_open_85, tr_k20, closed=True, fill="none", stroke=PALETTE["terracotta"], stroke_w=1.8, dasharray="10,5"))
    # Unbroken 965 mm sweep arc from closed right-front corner (+482.5, 9.0) to +85 deg open corner!
    r_sweep_w = math.hypot(482.5 - piv_k_w[0], 9.0 - piv_k_w[1])
    p_close_s = tr_k20.pt(482.5, 9.0)
    p_open_w = rotate_pts_world([(482.5, 9.0)], piv_k_w, -85.0)[0]
    p_open_s = tr_k20.pt(*p_open_w)
    ang0_k = math.degrees(math.atan2(p_close_s[1] - piv_k_s[1], p_close_s[0] - piv_k_s[0]))
    ang1_k = math.degrees(math.atan2(p_open_s[1] - piv_k_s[1], p_open_s[0] - piv_k_s[0]))
    parts.append(
        svg_dim_angle(
            piv_k_s[0],
            piv_k_s[1],
            tr_k20.d(r_sweep_w),
            ang0_k,
            ang1_k,
            "",
            sweep_cw=True,
            color=PALETTE["terracotta"],
            dashed=True,
            font_px=15.0,
        )
    )
    parts.append(f'<circle cx="{piv_k_s[0]:.2f}" cy="{piv_k_s[1]:.2f}" r="6.0" fill="#d4cec5" stroke="{PALETTE["ink"]}" stroke-width="1.8" />')
    # Place 4-line kinematics summary cleanly centred in widest open white quadrant clear of BOTH leaf & arc!
    parts.append(
        f'<text x="2685" y="1932" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="300" font-size="13.5" letter-spacing="1.0" fill="{PALETTE["muted"]}">BACK / INTERIOR (+Y)</text>'
        f'<text x="2688" y="2136" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="600" font-size="16.5" fill="{PALETTE["terracotta"]}">0\u00b0 -> +85\u00b0 OUTWARD</text>'
        f'<text x="2688" y="2162" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="400" font-size="14.5" fill="{PALETTE["body"]}">965 mm Leaf Sweep (-Y Front)</text>'
        f'<text x="2688" y="2188" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="600" font-size="14.0" fill="{PALETTE["sage_ink"]}">Clears Left +3.00 / Right +1.00 mm</text>'
        f'<text x="2688" y="2214" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="300" font-size="13.8" fill="{PALETTE["muted"]}">Axis: [0, 0, -1] | Pivot (X=+6.0, D=+3.0)</text>'
    )

    main_svg = (
        f'<svg viewBox="0 0 {canvas_w} {svg_h}" width="{canvas_w}" height="{svg_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{canvas_w}px; height:{svg_h}px; display:block; flex:0 0 auto; '
        f'border:1.5px solid {PALETTE["grid"]}; background:#ffffff;">\n'
        + "\n".join(parts)
        + "\n</svg>"
    )

    # 4 Vertically Stacked True-Scale Metric Scale Bars SVG (880 x 478 px) inside flush 940 px Right NOTES column!
    sb_s5_w = 880
    sb_s5_h = 478
    sb_s5_svg = (
        f'<svg viewBox="0 0 {sb_s5_w} {sb_s5_h}" width="{sb_s5_w}" height="{sb_s5_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{sb_s5_w}px; height:{sb_s5_h}px; display:block; flex:0 0 auto; margin-top:14px; '
        f'border-top:1.5px solid {PALETTE["grid"]}; padding-top:6px; background:#ffffff;">\n'
        + svg_scale_bar(6, 10, 1, 10, [0, 100, 200, 300, 500], title="ELEVATION SCALE", unit_mode="mm")
        + "\n"
        + svg_scale_bar(6, 128, 1, 5, [0, 50, 100, 150, 250], title="PLAN SECTION C-C SCALE", unit_mode="mm")
        + "\n"
        + svg_scale_bar(6, 246, 1, 2, [0, 20, 40, 60, 100], title="DETAILS E & F SCALE", unit_mode="mm")
        + "\n"
        + svg_scale_bar(6, 364, 1, 20, [0, 200, 400, 600, 1000], title="OUTWARD SWEEP DIAGRAM SCALE", unit_mode="mm")
        + "\n</svg>"
    )

    notes_html = f"""
<aside class="notes-col s5-notes">
  <div class="notes-main-title">NOTES</div>
  <div class="notes-group-head">SIDE-HUNG MAQUETTE &amp; DOUBLE-LET RULE</div>
  <div class="note-item note-item-first">
    <div class="note-title">TD01 | Side-Hung Casement Maquette (21_1001)</div>
    <div class="note-body">Identical 2,030 mm symmetric framework (485.5 stub | 44 upright | 971 bay | 44 upright | 485.5 stub; NO column; 3 equal 263 x 903.1 mm panes) configured as a Left-Hung outward-opening casement.</div>
  </div>
  <div class="note-item">
    <div class="note-title">TD02 | Surveyed Casement Hinge (Double-Let 20_1014)</div>
    <div class="note-body">Uses Adam's surveyed 104 x 100 x 4 mm, dia 12.0 mm flush-back hinge (30_1012, full spec Sheet 06). A 9.00 mm double-let pocket is cut ONLY into Left Hanging Stile 20_1014 (X = 3..12 mm; 53.0 mm solid timber left). Left 44 x 94 upright stays 100% flat and unchopped (0.00 mm chop; 4.0 mm frame leaf surface-fixed).</div>
  </div>
  <div class="note-item">
    <div class="note-title">TD03 | Flush-Back Zero-Clash &amp; Vertical Set-Out</div>
    <div class="note-body">Casement height 1,063.24 mm (&lt; 1,299 mm ValeSpec rule) uses 2x vertical hinges at 150 mm inset (Z = 1,432.17 &amp; 668.93 mm; 763.24 mm CL-to-CL). Flush-back barrel at (X = +6.0, D = +3.0) sits dead tangent to upright &amp; casement front (0.0 mm3 clash; 46.0 mm embed, 10.0 mm rear margin).</div>
  </div>
  <div class="note-item">
    <div class="note-title">TD04 | Opening Clearance &amp; Hardware Zones</div>
    <div class="note-body">Right Opening Stile closes against 15 x 25 staff bead with 3.0 mm clearance (+1.00 mm clear across 0..85 deg swing). Provisional interior hardware zones: 1x Traditional Brass Fastener at Z = 1,050.5 mm (&lt; 1,200 mm rule) + 1x 250 mm Stay on Bottom Rail (Z = 545 mm).</div>
  </div>
  <div class="note-item">
    <div class="note-title">TD05 | Shared 20_xxxx Reuse (Lesson L003)</div>
    <div class="note-body">Reuses all 13 unpocketed framework, cill, glazing, bead, and low-wall parts (20_1001..20_1013) directly from Top-Hung 21_1002 (Sheets 03 &amp; 04), adding only Pocketed Left Stile 20_1014 and vertical hinge 30_1012.</div>
  </div>
  <div class="note-item">
    <div class="note-title">TD06 | Workshop Groove Bridge (D = 36 mm)</div>
    <div class="note-body">Outer screw col (D = 45.0 mm) clears R5.0 upright groove (D = 30..40) by +5.0 mm; inner screw col (D = 36.0 mm) sits in groove band -> locally stop/bridge R5.0 groove across the two 100 mm hinge zones.</div>
  </div>
  <div class="s5-kin-card">
    <div class="s5-kin-head">KINEMATICS - ROT001__SideHinge (SURVEYED 30_1012)</div>
    <div class="s5-kin-row"><span class="s5-lbl">Target Node:</span> GRP-CASEMENT-SIDE (965 x 1,063.24 mm | Stile 20_1014)</div>
    <div class="s5-kin-row"><span class="s5-lbl">Axis (SU RHR):</span> [0.0, 0.0, -1.0] (Left Hanging Stile)</div>
    <div class="s5-kin-row"><span class="s5-lbl">Pivot:</span> X = +6.0 rel bay (535.5 maq.), D = +3.0 mm (0.0 mm3 clash)</div>
    <div class="s5-kin-row"><span class="s5-lbl">Range:</span> 0.0\u00b0 -> +85.0\u00b0 Outward (-Y Front) | Left +3.0 / Right +1.0</div>
  </div>
  <div class="s5-reuse-card">
    <div class="s5-reuse-head">OBJECT LIBRARY 2.1 PARTS (21_1001 &amp; SHARED 21_1002)</div>
    <div class="s5-reuse-body">Shared: 20_1001..20_1013 (13 parts) | Pocketed Stile: 20_1014 (Side-Hung) / Pocketed Head Rail: 20_1015 (Top-Hung) | Surveyed Hinges: 30_1012 (Side-Hung) &amp; 30_1002 (Top-Hung, Sheet 06)</div>
  </div>
  {sb_s5_svg}
</aside>
"""

    wrapped_main = (
        '<div class="s3-frame-row">'
        f'<div class="s3-left-pad">{main_svg}</div>'
        f"{notes_html}"
        "</div>"
    )
    extra_css_s5 = """
.na-main-canvas { padding: 0; gap: 0; }
.s3-frame-row { display: flex; flex: 1 1 auto; min-height: 0; width: 4090px; }
.s3-left-pad { flex: 1 1 auto; padding: 22px 44px 18px 44px; display: flex; flex-direction: column; }
.s5-notes { padding: 20px 28px 16px 28px; }
.s5-notes .notes-main-title { font-size: 25px; padding-bottom: 8px; margin-bottom: 8px; }
.s5-notes .note-title { font-size: 16.5px; margin-bottom: 2px; }
.s5-notes .note-body { font-size: 14.8px; line-height: 1.32; }
.s5-notes .note-item { padding: 7px 0; }
.s5-kin-card { margin-top: 12px; padding: 12px 14px; background: #fdf6f2; border: 1.8px solid #a85038; }
.s5-kin-head { font-weight: 600; font-size: 15.5px; color: #a85038; margin-bottom: 6px; }
.s5-kin-row { font-weight: 400; font-size: 14.5px; color: #2c3842; line-height: 1.35; }
.s5-kin-row .s5-lbl { font-weight: 600; color: #172b3a; }
.s5-reuse-card { margin-top: 10px; padding: 10px 14px; background: #eef5fa; border: 1.5px solid #2e6f96; }
.s5-reuse-head { font-weight: 600; font-size: 14.5px; color: #172b3a; margin-bottom: 4px; }
.s5-reuse-body { font-weight: 400; font-size: 13.8px; color: #2c3842; line-height: 1.35; }
"""

    return write_and_render_sheet(
        html_path=OUT_SHEETS_DIR / "VG03_TD_05__SideHung_Window_Maquette.html",
        png_path=OUT_SHEETS_DIR / "VG03_TD_05__SideHung_Window_Maquette.png",
        header=HeaderSpec(
            eyebrow="NOBLE ARCHITECTURE \u00b7 VALE DETAIL LIBRARY (VG03) \u00b7 SIDE-HUNG CASEMENT MAQUETTE",
            title="SIDE-HUNG WINDOW CASEMENT MAQUETTE - ELEVATION, PLAN & HINGE DETAILS (21_1001)",
            sheet_counter="Sheet 05 of 06",
            right_subtitle="Scale 1:10 / 1:5 / 1:2 / 1:20 @ ISO A3",
            right_meta="Surveyed 104 x 100 x 4 mm Flush-Back Double-Let Hinge (30_1012) | 0\u00b0..+85\u00b0 Outward | NO Column",
        ),
        title_block=TitleBlockSpec(
            **TITLE_BLOCK_DEFAULTS,
            drawing_title="Side-Hung Window Casement Maquette - Elevation, Plan & Hinge Details (21_1001)",
            document_id="VG03_TD_05",
            scale="1:10 / 1:5 / 1:2 / 1:20 @ ISO A3",
        ),
        main_html=wrapped_main,
        notes_groups=None,
        extra_css=extra_css_s5,
    )


# ---------------------------------------------------------------------------
# 8. SHEET 06 - VALE SURVEYED CASEMENT WINDOW HINGE (104 x 100 x 4 mm | 30_1002 & 30_1012)
# ---------------------------------------------------------------------------

def draw_casement_barrel_svg(
    tr: ScaleTransform,
    include_dimple: bool = True,
    knuckle_ownership_labels: bool = False,
) -> str:
    """
    Draw the surveyed 100.0 x 12.0 mm flush-ended 5-knuckle bronze casement hinge barrel.
    Upright Front view ownership: Right leaf owns K1, K3, K5 (3 knuckles, pin dimple on K1
    at Z = 16.5 mm); Left leaf owns K2, K4 (2 knuckles). ZERO proud pin caps!
    """
    r = 6.0  # Ø12.0 mm nominal
    knuckles = [
        (81.0, 100.0, "K5 (R)"),
        (61.0, 79.0, "K4 (L)"),
        (41.0, 59.0, "K3 (R)"),
        (21.0, 39.0, "K2 (L)"),
        (0.0, 19.0, "K1 (R)"),
    ]
    washers = [(79.0, 81.0), (59.0, 61.0), (39.0, 41.0), (19.0, 21.0)]
    out = ['<g class="casement-barrel">']
    for z0, z1, lbl in knuckles:
        x0, y1 = tr.pt(-r, z0)
        x1, y0 = tr.pt(r, z1)
        w = x1 - x0
        h = y1 - y0
        out.append(
            f'<rect x="{x0:.2f}" y="{y0:.2f}" width="{w:.2f}" height="{h:.2f}" '
            f'fill="#d6d0c7" stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />'
        )
        out.append(
            f'<rect x="{x0 + w * 0.22:.2f}" y="{y0 + 1.5:.2f}" width="{w * 0.16:.2f}" height="{max(1.0, h - 3.0):.2f}" '
            f'fill="#ffffff" fill-opacity="0.45" />'
        )
        if knuckle_ownership_labels:
            out.append(
                f'<text x="{0.5 * (x0 + x1):.2f}" y="{0.5 * (y0 + y1) + 5.5:.2f}" text-anchor="middle" '
                f'font-family="Open Sans, sans-serif" font-weight="600" font-size="13.5" '
                f'fill="{PALETTE["ink"]}">{esc(lbl)}</text>'
            )
    for z0, z1 in washers:
        x0, y1 = tr.pt(-r, z0)
        x1, y0 = tr.pt(r, z1)
        out.append(
            f'<rect x="{x0:.2f}" y="{y0:.2f}" width="{x1 - x0:.2f}" height="{y1 - y0:.2f}" '
            f'fill="#9d9589" stroke="{PALETTE["ink"]}" stroke-width="{lw("detail"):.2f}" />'
        )
    if include_dimple:
        dx, dy = tr.pt(2.4, 16.5)
        out.append(
            f'<circle cx="{dx:.2f}" cy="{dy:.2f}" r="{tr.d(0.85):.2f}" '
            f'fill="#4a443d" stroke="{PALETTE["ink"]}" stroke-width="1.2" />'
        )
    out.append("</g>")
    return "\n".join(out)


def draw_casement_folded_leaves_svg(
    tr: ScaleTransform,
    holes_spec: Sequence[dict],
    half_width_mm: float = 52.0,
    bore_dia_mm: float = 6.0,
    csk_dia_mm: float = 12.0,
) -> str:
    """
    Draw the 180 deg folded-out Left (2-knuckle: K2, K4) & Right (3-knuckle: K1, K3, K5)
    leaves of the surveyed 104.0 x 100.0 x 4.0 mm casement window hinge with 0.5 mm slots
    at X = +/-6.5 mm and 8 staggered CSK screw holes.
    """
    r_bar = 6.0
    x_slot = 6.5
    leaf_fill = "#ece8e2"
    out = ['<g class="casement-leaves">']

    # Left leaf (2-knuckle: bridges into K2 21..39 & K4 61..79)
    left_pts = [
        (-half_width_mm, 0.0),
        (-x_slot, 0.0),
        (-x_slot, 21.0),
        (-r_bar, 21.0),
        (-r_bar, 39.0),
        (-x_slot, 39.0),
        (-x_slot, 61.0),
        (-r_bar, 61.0),
        (-r_bar, 79.0),
        (-x_slot, 79.0),
        (-x_slot, 100.0),
        (-half_width_mm, 100.0),
    ]
    # Right leaf (3-knuckle: bridges into K1 0..19, K3 41..59, K5 81..100)
    right_pts = [
        (half_width_mm, 0.0),
        (r_bar, 0.0),
        (r_bar, 19.0),
        (x_slot, 19.0),
        (x_slot, 41.0),
        (r_bar, 41.0),
        (r_bar, 59.0),
        (x_slot, 59.0),
        (x_slot, 81.0),
        (r_bar, 81.0),
        (r_bar, 100.0),
        (half_width_mm, 100.0),
    ]
    out.append(svg_path_from_world_pts(left_pts, tr, closed=True, fill=leaf_fill, stroke=PALETTE["ink"], stroke_w=lw("object")))
    out.append(svg_path_from_world_pts(right_pts, tr, closed=True, fill=leaf_fill, stroke=PALETTE["ink"], stroke_w=lw("object")))

    # Dashed leaf-to-knuckle parting lines at X = +/-6.5 mm across bridges
    for z0, z1 in ((21.0, 39.0), (61.0, 79.0)):
        ax, ay = tr.pt(-x_slot, z0)
        bx, by = tr.pt(-x_slot, z1)
        out.append(f'<line x1="{ax:.2f}" y1="{ay:.2f}" x2="{bx:.2f}" y2="{by:.2f}" stroke="{PALETTE["ink"]}" stroke-width="{lw("hatch"):.2f}" stroke-dasharray="6,5" />')
    for z0, z1 in ((0.0, 19.0), (41.0, 59.0), (81.0, 100.0)):
        ax, ay = tr.pt(x_slot, z0)
        bx, by = tr.pt(x_slot, z1)
        out.append(f'<line x1="{ax:.2f}" y1="{ay:.2f}" x2="{bx:.2f}" y2="{by:.2f}" stroke="{PALETTE["ink"]}" stroke-width="{lw("hatch"):.2f}" stroke-dasharray="6,5" />')

    # 8 staggered CSK holes (Ø12.0 rim / Ø6.0 bore)
    r_csk = tr.d(csk_dia_mm * 0.5)
    r_bore = tr.d(bore_dia_mm * 0.5)
    ch = r_csk + mm(1.2)
    for h in holes_spec:
        hx, hz = float(h["xz_mm"][0]), float(h["xz_mm"][1])
        cx, cy = tr.pt(hx, hz)
        hid = h["id"]
        out.append(f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r_csk:.2f}" fill="#dcd6cd" stroke="{PALETTE["ink"]}" stroke-width="{lw("detail"):.2f}" />')
        out.append(f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r_bore:.2f}" fill="#ffffff" stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />')
        out.append(
            f'<line x1="{cx - ch:.2f}" y1="{cy:.2f}" x2="{cx + ch:.2f}" y2="{cy:.2f}" stroke="{PALETTE["muted"]}" stroke-width="{lw("hatch"):.2f}" />'
            f'<line x1="{cx:.2f}" y1="{cy - ch:.2f}" x2="{cx:.2f}" y2="{cy + ch:.2f}" stroke="{PALETTE["muted"]}" stroke-width="{lw("hatch"):.2f}" />'
        )
        inboard_dx = r_csk + mm(1.4) if hx < 0 else -(r_csk + mm(1.4))
        anchor = "start" if hx < 0 else "end"
        out.append(
            f'<text x="{cx + inboard_dx:.2f}" y="{cy + 5.5:.2f}" text-anchor="{anchor}" '
            f'font-family="Open Sans, sans-serif" font-weight="600" font-size="15.5" '
            f'fill="{PALETTE["ink"]}">{esc(hid)}</text>'
        )
    out.append("</g>")
    return "\n".join(out)


def render_sheet_06(data: dict) -> dict:
    master = data["master"]
    cas_cal = data["casement_cal"]
    ch = master["SurveyedCasementWindowHinge"]
    sc = ch["ScrewHoleSpec"]

    # Build exact 8-hole 1 mm grid centres from SurveyedCasementWindowHinge
    x_out = float(sc["OuterColumnAbsXFromPinClMm"])  # 42.0
    x_inn = float(sc["InnerColumnAbsXFromPinClMm"])  # 33.0
    rz = [float(z) for z in sc["RowsZMm_1mmGrid"]]   # [88.0, 62.0, 37.0, 12.0]
    holes_8 = [
        {"id": "L1", "xz_mm": [-x_inn, rz[0]]},
        {"id": "L2", "xz_mm": [-x_out, rz[1]]},
        {"id": "L3", "xz_mm": [-x_inn, rz[2]]},
        {"id": "L4", "xz_mm": [-x_out, rz[3]]},
        {"id": "R1", "xz_mm": [x_out, rz[0]]},
        {"id": "R2", "xz_mm": [x_inn, rz[1]]},
        {"id": "R3", "xz_mm": [x_out, rz[2]]},
        {"id": "R4", "xz_mm": [x_inn, rz[3]]},
    ]

    full_w = main_canvas_inner_width_px(has_notes=False)  # 4002 px exact

    # --- TOP BAND SVG (4002 x 1615 px): THREE TRUE 1:1 ALIGNED VIEWS ---
    top_h = 1615
    y_mid_px = 805.0  # Z = 50 -> y = 805; Z = 100 -> y = 305; Z = 0 -> y = 1305; Z = -14 -> y = 1445!
    tr_el = ScaleTransform(1.0, 1.0, 0.0, 50.0, 290.0, y_mid_px)
    tr_pl = ScaleTransform(1.0, 1.0, 0.0, 50.0, 1545.0, y_mid_px)
    tr_ph = ScaleTransform(1.0, 1.0, 0.0, 50.0, 3236.0, y_mid_px)

    top_parts = [
        svg_cad_defs(),
        f'<line x1="690" y1="22" x2="690" y2="{top_h - 18}" stroke="{PALETTE["grid"]}" stroke-width="1.5" />',
        f'<line x1="2470" y1="22" x2="2470" y2="{top_h - 18}" stroke="{PALETTE["grid"]}" stroke-width="1.5" />',
        svg_view_banner(24, 34, "1. CLOSED FRONT ELEVATION", "1:1 | FLUSH BARREL"),
        svg_view_banner(720, 34, "2. FOLDED-OUT PLAN (180\u00b0 FLAT | 104.0 x 100.0 mm)", "1:1 @ ISO A3"),
        svg_view_banner(2500, 34, "3. SURVEYED PHOTO-TO-CAD PROOF (image_flatten)", "1:1 @ ISO A3 | 1:1 mm Ruler"),
    ]

    # Shared datum hairlines linking flush Z = 100 & Z = 0 across views 1 & 2
    for zd in (100.0, 0.0):
        yd = tr_el.y(zd)
        top_parts.append(
            f'<line x1="25" y1="{yd:.2f}" x2="2455" y2="{yd:.2f}" '
            f'stroke="{PALETTE["grid"]}" stroke-width="1.0" stroke-dasharray="10,8" />'
        )

    # View 1: 1:1 Closed Front Elevation (flush 100.0 x 12.0 mm barrel, ZERO proud pin caps!)
    top_parts.append(svg_centreline(tr_el.x(0), tr_el.y(108), tr_el.x(0), tr_el.y(-10)))
    top_parts.append(draw_casement_barrel_svg(tr_el, include_dimple=True, knuckle_ownership_labels=False))
    top_parts.append(svg_dim_v(tr_el.y(100.0), tr_el.y(0.0), tr_el.x(-15.5), tr_el.x(-6.0), label="100.0 mm Flush", font_px=17.5))
    z_kc = [100.0, 81.0, 79.0, 61.0, 59.0, 41.0, 39.0, 21.0, 19.0, 0.0]
    top_parts.append(
        svg_dim_chain_v(
            [tr_el.y(z) for z in z_kc],
            tr_el.x(14.5),
            [tr_el.x(6.0)] * len(z_kc),
            ["19", "", "18", "", "18", "", "18", "", "19"],
            text_left=False,
            font_px=16.0,
        )
    )
    top_parts.append(svg_dim_h(tr_el.x(-6.0), tr_el.x(6.0), tr_el.y(109.5), tr_el.y(100.0), label="\u00d812.0", font_px=17.0))
    top_parts.append(svg_callout_leader(tr_el.pt(6.0, 100.0), tr_el.pt(16.0, 106.5), tr_el.x(22.0), "Flush Barrel Ends", "ZERO proud pin caps", font_px=15.0))
    top_parts.append(svg_callout_leader(tr_el.pt(6.0, 80.0), tr_el.pt(17.0, 84.0), tr_el.x(22.0), "4x Washers (2.0 nom.)", "1.45 mm meas. avg.", font_px=15.0))
    top_parts.append(svg_callout_leader(tr_el.pt(2.4, 16.5), tr_el.pt(17.0, 12.0), tr_el.x(22.0), "Pin Dimple on K1", "Right 3-knuckle (Z=16.5)", font_px=15.0))

    # View 2: 1:1 Folded-Out Plan (104.0 x 100.0 mm, L: 2-knuckle K2/K4, R: 3-knuckle K1/K3/K5!)
    top_parts.append(svg_centreline(tr_pl.x(0), tr_pl.y(112), tr_pl.x(0), tr_pl.y(-14)))
    top_parts.append(svg_centreline(tr_pl.x(-58), tr_pl.y(50), tr_pl.x(58), tr_pl.y(50)))
    top_parts.append(draw_casement_folded_leaves_svg(tr_pl, holes_8, half_width_mm=52.0, bore_dia_mm=6.0, csk_dia_mm=12.0))
    top_parts.append(draw_casement_barrel_svg(tr_pl, include_dimple=True, knuckle_ownership_labels=True))

    # Clean dims around View 2
    top_parts.append(svg_dim_h(tr_pl.x(-52.0), tr_pl.x(52.0), tr_pl.y(117.0), tr_pl.y(100.0), label="104.0 mm Surveyed Open Width (NOT 100 mm square)", font_px=18.0))
    top_parts.append(svg_dim_h(tr_pl.x(-52.0), tr_pl.x(-6.5), tr_pl.y(107.5), tr_pl.y(100.0), label="45.5 Net Leaf", font_px=16.5))
    top_parts.append(svg_dim_h(tr_pl.x(6.5), tr_pl.x(52.0), tr_pl.y(107.5), tr_pl.y(100.0), label="45.5 Net Leaf", font_px=16.5))
    top_parts.append(svg_dim_h(tr_pl.x(-52.0), tr_pl.x(-42.0), tr_pl.y(-8.0), tr_pl.y(0.0), tr_pl.y(4.8), label="10.0", text_above=False, font_px=16.0))
    top_parts.append(svg_dim_h(tr_pl.x(-52.0), tr_pl.x(-33.0), tr_pl.y(-18.0), tr_pl.y(0.0), tr_pl.y(29.8), label="19.0 Inner Col", text_above=False, font_px=16.0))
    # Extend right stagger dim cleanly up to R3 hole crosshair (Z=37 -> bottom crosshair Z=29.8) with crisp label (V2R2A-W1!)
    top_parts.append(svg_dim_h(tr_pl.x(33.0), tr_pl.x(42.0), tr_pl.y(-8.0), tr_pl.y(4.8), tr_pl.y(29.8), label="9.0 Stagger", text_above=False, font_px=14.5))
    top_parts.append(svg_dim_h(tr_pl.x(0.0), tr_pl.x(52.0), tr_pl.y(-18.0), tr_pl.y(0.0), label="52.0 Half-Width (Pin CL)", text_above=False, font_px=16.5))
    z_rows_c = [100.0, 88.0, 62.0, 37.0, 12.0, 0.0]
    top_parts.append(
        svg_dim_chain_v(
            [tr_pl.y(z) for z in z_rows_c],
            tr_pl.x(60.5),
            [tr_pl.x(52.0)] * len(z_rows_c),
            ["12.0", "26.0", "25.0", "25.0", "12.0"],
            text_left=False,
            font_px=16.5,
        )
    )
    top_parts.append(svg_dim_v(tr_pl.y(100.0), tr_pl.y(0.0), tr_pl.x(70.0), tr_pl.x(52.0), label="100.0 mm Height", text_left=False, font_px=17.5))
    top_parts.append(
        f'<text x="{tr_pl.x(-29.0):.2f}" y="{tr_pl.y(102.5):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="300" font-size="13.5" fill="{PALETTE["muted"]}">LEFT LEAF (2 KNUCKLES: K2, K4)</text>'
        f'<text x="{tr_pl.x(29.0):.2f}" y="{tr_pl.y(102.5):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="300" font-size="13.5" fill="{PALETTE["muted"]}">RIGHT LEAF (3 KNUCKLES: K1, K3, K5)</text>'
    )

    # View 3: 1:1 Embedded Surveyed Photo Proof + Crisp Vector Overlays (Adam's 1:1 mm ruler visible at bottom!)
    crop_x = (-60.0, 60.0)
    crop_z = (-14.0, 108.0)
    photo_uri, _ = crop_flattened_photo_b64(PATH_CASEMENT_PHOTO_PNG, cas_cal, crop_x, crop_z)
    px0, py0 = tr_ph.pt(crop_x[0], crop_z[1])
    pw = tr_ph.d(crop_x[1] - crop_x[0])  # 1200.0 px exact
    ph = tr_ph.d(crop_z[1] - crop_z[0])  # 1220.0 px exact

    # Verification banner cleanly ABOVE photo
    top_parts.append(
        f'<rect x="{px0:.2f}" y="{py0 - 62:.2f}" width="{pw:.2f}" height="48" rx="4" fill="#edf5ef" stroke="{PALETTE["sage_ink"]}" stroke-width="1.6" />'
        f'<text x="{px0 + pw * 0.5:.2f}" y="{py0 - 32:.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="600" font-size="15.5" fill="{PALETTE["sage_ink"]}">'
        f'DUAL-RULER VERIFIED: 104.0 x 100.0 mm (0.025 mm RMS | Persp. 100.4 mm | 0.0 px image_flatten fit)</text>'
    )
    top_parts.append(
        f'<image x="{px0:.2f}" y="{py0:.2f}" width="{pw:.2f}" height="{ph:.2f}" '
        f'href="{photo_uri}" preserveAspectRatio="none" />'
    )
    top_parts.append(
        f'<rect x="{px0:.2f}" y="{py0:.2f}" width="{pw:.2f}" height="{ph:.2f}" '
        f'fill="none" stroke="{PALETTE["ink"]}" stroke-width="2.0" />'
    )
    # Vector Overlay: 104.0 x 100.0 mm outer rect (green)
    ox0, oy0 = tr_ph.pt(-52.0, 100.0)
    ox1, oy1 = tr_ph.pt(52.0, 0.0)
    top_parts.append(f'<rect x="{ox0:.2f}" y="{oy0:.2f}" width="{ox1 - ox0:.2f}" height="{oy1 - oy0:.2f}" fill="none" stroke="#22c55e" stroke-width="2.4" />')
    # Vector Overlay: Ø12.0 mm flush barrel & 4x washers (cyan)
    bx0, by0 = tr_ph.pt(-6.0, 100.0)
    bx1, by1 = tr_ph.pt(6.0, 0.0)
    top_parts.append(f'<rect x="{bx0:.2f}" y="{by0:.2f}" width="{bx1 - bx0:.2f}" height="{by1 - by0:.2f}" fill="none" stroke="#00e5ff" stroke-width="2.2" />')
    for zw in (20.0, 40.0, 60.0, 80.0):
        yw = tr_ph.y(zw)
        top_parts.append(f'<line x1="{bx0:.2f}" y1="{yw:.2f}" x2="{bx1:.2f}" y2="{yw:.2f}" stroke="#00e5ff" stroke-width="1.6" stroke-dasharray="6,4" />')
    # Vector Overlay: 8x Ø12.0 CSK (red) & Ø6.0 bore (cyan dashed) circles on 1 mm grid (0.502 mm RMS!)
    for h in holes_8:
        cx, cy = tr_ph.pt(float(h["xz_mm"][0]), float(h["xz_mm"][1]))
        top_parts.append(
            f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{tr_ph.d(6.0):.2f}" fill="none" stroke="#ff4d6d" stroke-width="2.2" />'
            f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{tr_ph.d(3.0):.2f}" fill="none" stroke="#00e5ff" stroke-width="1.8" stroke-dasharray="5,4" />'
            f'<line x1="{cx - 10:.2f}" y1="{cy:.2f}" x2="{cx + 10:.2f}" y2="{cy:.2f}" stroke="#ff4d6d" stroke-width="1.6" />'
            f'<line x1="{cx:.2f}" y1="{cy - 10:.2f}" x2="{cx:.2f}" y2="{cy + 10:.2f}" stroke="#ff4d6d" stroke-width="1.6" />'
        )
    # Dark legend strip cleanly BELOW photo so Adam's real 0..104 mm 1:1 ruler stays 100% unobstructed!
    top_parts.append(
        f'<rect x="{px0:.2f}" y="{py0 + ph + 18:.2f}" width="{pw:.2f}" height="52" rx="4" fill="#172b3a" fill-opacity="0.92" />'
        f'<text x="{px0 + pw * 0.5:.2f}" y="{py0 + ph + 50:.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="400" font-size="14.8" fill="#ffffff">'
        f'<tspan fill="#4ade80" font-weight="600">GREEN:</tspan> 104.0 x 100.0 mm Outer   '
        f'<tspan fill="#38e8ff" font-weight="600">CYAN:</tspan> \u00d812.0 Flush Barrel   '
        f'<tspan fill="#ff758f" font-weight="600">RED:</tspan> 8x \u00d812.0 CSK / \u00d86.0 Bore (0.502 mm RMS)'
        f'</text>'
    )

    top_svg = (
        f'<svg viewBox="0 0 {full_w} {top_h}" width="{full_w}" height="{top_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{full_w}px; height:{top_h}px; display:block; flex:0 0 auto; '
        f'border:1.5px solid {PALETTE["grid"]}; background:#ffffff;">\n'
        + "\n".join(top_parts)
        + "\n</svg>"
    )

    # --- BOTTOM-LEFT SVG (2080 x 895 px): TWO 3:1 ENGINEERING VIEWS (END VIEW + CLOSED 0 DEG STACK) ---
    bot_w = 2080
    bot_h = 895
    tr_ev = ScaleTransform(3.0, 1.0, 0.0, 0.0, 815.0, 505.0)   # 3:1 End View (Y=0 flat back at y=505!)
    tr_cf = ScaleTransform(3.0, 1.0, 0.0, 6.0, 1445.0, 475.0)  # 3:1 Closed 0 deg Stack (Y=6 pin CL at y=475!)

    bot_parts = [
        svg_cad_defs(),
        f'<line x1="1230" y1="22" x2="1230" y2="{bot_h - 18}" stroke="{PALETTE["grid"]}" stroke-width="1.5" />',
        svg_view_banner(24, 34, "4. END VIEW & 90\u00b0 CSK SECTION (MATCHES REF 03 PHOTO)", "3:1 @ ISO A3 | 0.0 mm Swage"),
        svg_view_banner(1258, 34, "5. CLOSED 0\u00b0 PARALLEL FOLD & DOUBLE-LET STACK", "3:1 @ ISO A3 | 12.0 mm"),
    ]

    # --- PANEL 4 (3:1 END VIEW): 100% FLUSH COPLANAR BACK + 65 DEG BEVEL ROOT + 90 DEG CSK HOLE ---
    # Flush flat back datum line (Y = 0.0) highlighted in blue across entire End View!
    bot_parts.append(
        f'<line x1="{tr_ev.x(-25.0):.2f}" y1="{tr_ev.y(0.0):.2f}" x2="{tr_ev.x(13.5):.2f}" y2="{tr_ev.y(0.0):.2f}" '
        f'stroke="{PALETTE["glazing_blue"]}" stroke-width="2.6" stroke-dasharray="12,5" />'
    )
    # Ø12.0 mm (R = 6.0) Barrel centred at (0.0, 6.0) dead tangent to Y = 0.0 flat back!
    ev_bx, ev_by = tr_ev.pt(0.0, 6.0)
    bot_parts.append(f'<circle cx="{ev_bx:.2f}" cy="{ev_by:.2f}" r="{tr_ev.d(6.0):.2f}" fill="url(#hatch-brass)" stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />')
    bot_parts.append(f'<circle cx="{ev_bx:.2f}" cy="{ev_by:.2f}" r="{tr_ev.d(2.5):.2f}" fill="#cfc8be" stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />')
    bot_parts.append(svg_centreline(ev_bx - 210, ev_by, ev_bx + 210, ev_by))
    bot_parts.append(svg_centreline(ev_bx, ev_by - 210, ev_bx, ev_by + 210))

    # Left (3-knuckle) leaf integral root stub bridging cleanly into barrel tangent (-7.4..0.0, Y = 0..4.0)
    l_root_pts = [(-7.4, 0.0), (0.0, 0.0), (0.0, 4.0), (-7.4, 4.0)]
    bot_parts.append(svg_path_from_world_pts(l_root_pts, tr_ev, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    # Re-draw barrel crisp over bridge junction so circular cylinder reads clean!
    bot_parts.append(f'<circle cx="{ev_bx:.2f}" cy="{ev_by:.2f}" r="{tr_ev.d(6.0):.2f}" fill="url(#hatch-brass)" stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />')
    bot_parts.append(f'<circle cx="{ev_bx:.2f}" cy="{ev_by:.2f}" r="{tr_ev.d(2.5):.2f}" fill="#cfc8be" stroke="{PALETTE["ink"]}" stroke-width="{lw("object"):.2f}" />')
    bot_parts.append(svg_break_line_v(tr_ev.x(-7.4), tr_ev.y(5.5), tr_ev.y(-1.5)))

    # Left outer CSK section centred at X = -16.2 mm (Ø12.0 CSK = 3.0 mm cone + 1.0 mm land, Ø6.0 bore!)
    xc = -16.2
    csk_l = [(xc - 7.0, 0.0), (xc - 3.0, 0.0), (xc - 3.0, 1.0), (xc - 6.0, 4.0), (xc - 7.0, 4.0)]
    csk_r = [(xc + 3.0, 0.0), (xc + 7.0, 0.0), (xc + 7.0, 4.0), (xc + 6.0, 4.0), (xc + 3.0, 1.0)]
    bot_parts.append(svg_path_from_world_pts(csk_l, tr_ev, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    bot_parts.append(svg_path_from_world_pts(csk_r, tr_ev, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    bot_parts.append(svg_break_line_v(tr_ev.x(xc + 7.0), tr_ev.y(5.5), tr_ev.y(-1.5)))
    bot_parts.append(
        f'<line x1="{tr_ev.x(xc - 6.0):.2f}" y1="{tr_ev.y(4.0):.2f}" x2="{tr_ev.x(xc + 6.0):.2f}" y2="{tr_ev.y(4.0):.2f}" stroke="{PALETTE["ink"]}" stroke-width="{lw("hatch"):.2f}" stroke-dasharray="6,5" />'
        f'<line x1="{tr_ev.x(xc - 3.0):.2f}" y1="{tr_ev.y(1.0):.2f}" x2="{tr_ev.x(xc + 3.0):.2f}" y2="{tr_ev.y(1.0):.2f}" stroke="{PALETTE["ink"]}" stroke-width="{lw("detail"):.2f}" />'
    )
    bot_parts.append(svg_centreline(tr_ev.x(xc), tr_ev.y(8.5), tr_ev.x(xc), tr_ev.y(-4.0)))
    # 90 deg CSK angle arc
    ax_c, ay_c = tr_ev.pt(xc, -2.0)
    bot_parts.append(svg_dim_angle(ax_c, ay_c, tr_ev.d(4.1), -135, -45, "90\u00b0", sweep_cw=True, font_px=15.5, label_r_offset_mm=1.1))

    # Right (2-knuckle) leaf with exact 65 deg bevelled clearance root (X = 4.4..6.27 across Y = 0..4.0!)
    r_bevel_pts = [(4.4, 0.0), (12.5, 0.0), (12.5, 4.0), (6.27, 4.0)]
    bot_parts.append(svg_path_from_world_pts(r_bevel_pts, tr_ev, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    bot_parts.append(svg_break_line_v(tr_ev.x(12.5), tr_ev.y(5.5), tr_ev.y(-1.5)))

    # Crisp 3:1 dims & callouts on Panel 4 (End View)
    bot_parts.append(svg_dim_v(tr_ev.y(4.0), tr_ev.y(0.0), tr_ev.x(xc - 8.3), tr_ev.x(xc - 7.0), label="4.0 Leaf", font_px=16.0))
    bot_parts.append(svg_dim_h(tr_ev.x(xc - 6.0), tr_ev.x(xc + 6.0), tr_ev.y(7.4), tr_ev.y(4.0), label="\u00d812.0 CSK (12.1 meas.)", font_px=16.0))
    bot_parts.append(svg_dim_h(tr_ev.x(xc - 3.0), tr_ev.x(xc + 3.0), tr_ev.y(-4.0), tr_ev.y(0.0), label="\u00d86.0 Bore", text_above=False, font_px=16.0))
    bot_parts.append(svg_dim_h(tr_ev.x(-6.0), tr_ev.x(6.0), tr_ev.y(14.5), tr_ev.y(6.0), label="\u00d812.0 Barrel", font_px=16.5))
    bot_parts.append(svg_callout_leader(tr_ev.pt(xc + 3.0, 0.5), tr_ev.pt(-12.5, -7.8), tr_ev.x(-11.8), "3.0 mm Cone + 1.0 mm Land", "= 4.0 mm exact leaf thickness", font_px=14.8))
    bot_parts.append(svg_callout_leader(tr_ev.pt(5.3, 2.0), tr_ev.pt(9.2, -7.8), tr_ev.x(8.4), "65\u00b0 Bevelled Root (2-Knuckle)", "Rotational clearance without swage", font_px=14.8))
    bot_parts.append(
        f'<rect x="34" y="796" width="1165" height="68" fill="#eef5fa" stroke="{PALETTE["glazing_blue"]}" stroke-width="1.6" />'
        f'<text x="52" y="826" font-family="Open Sans, sans-serif" font-weight="600" font-size="15.5" fill="{PALETTE["ink"]}">FLUSH FLAT-BACK PROOF (0.0 mm SWAGE | 0.005 mm MEASURED COPLANARITY)</text>'
        f'<text x="52" y="852" font-family="Open Sans, sans-serif" font-weight="400" font-size="14.5" fill="{PALETTE["body"]}">Both 4.0 mm leaves &amp; \u00d812.0 barrel bottom tangent lie dead coplanar -> enables 0.00 mm unchopped orangery frame fixing!</text>'
    )

    # --- PANEL 5 (3:1 CLOSED 0 DEG PARALLEL FOLD & DOUBLE-LET STACK DIAGRAM) ---
    # Top timber: UNCHOPPED ORANGERY FRAME (Y = 12.0..17.2, X = -3.0..14.0 -> 0.00 mm chop!)
    bot_parts.append(svg_path_from_world_pts([(-3.0, 12.0), (14.0, 12.0), (14.0, 17.2), (-3.0, 17.2)], tr_cf, closed=True, fill="url(#hatch-timber)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    bot_parts.append(f'<line x1="{tr_cf.x(-3.0):.2f}" y1="{tr_cf.y(12.0):.2f}" x2="{tr_cf.x(14.0):.2f}" y2="{tr_cf.y(12.0):.2f}" stroke="{PALETTE["glazing_blue"]}" stroke-width="2.6" />')
    # Bottom timber: DOUBLE-LET CASEMENT TIMBER (pocketed at Y = 0.0, front face at X = +6.0 tangent to barrel back!)
    bot_parts.append(svg_path_from_world_pts([(6.0, -5.2), (14.0, -5.2), (14.0, 0.0), (6.0, 0.0)], tr_cf, closed=True, fill="url(#hatch-timber)", stroke=PALETTE["ink"], stroke_w=lw("cut_heavy")))
    # Dashed line showing unpocketed casement top surface (Y = +9.0 -> 3.0 mm perimeter clearance from Y = 12.0 frame!)
    bot_parts.append(
        f'<line x1="{tr_cf.x(6.0):.2f}" y1="{tr_cf.y(9.0):.2f}" x2="{tr_cf.x(14.0):.2f}" y2="{tr_cf.y(9.0):.2f}" '
        f'stroke="{PALETTE["terracotta"]}" stroke-width="1.6" stroke-dasharray="8,5" />'
    )
    # 4.0 mm Surface-Fixed Frame Leaf (Y = 8.0..12.0, X = 0.0..14.0)
    bot_parts.append(svg_path_from_world_pts([(0.0, 8.0), (14.0, 8.0), (14.0, 12.0), (0.0, 12.0)], tr_cf, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("object")))
    # 4.0 mm Double-Let Casement Leaf (Y = 0.0..4.0, X = 0.0..14.0; 4.0 mm parallel inner gap 4.0..8.0!)
    bot_parts.append(svg_path_from_world_pts([(0.0, 0.0), (14.0, 0.0), (14.0, 4.0), (0.0, 4.0)], tr_cf, closed=True, fill="url(#hatch-brass)", stroke=PALETTE["ink"], stroke_w=lw("object")))
    bot_parts.append(svg_break_line_v(tr_cf.x(14.0), tr_cf.y(18.0), tr_cf.y(-6.0)))
    # Ø12.0 mm Flush-Back Barrel centred at (0.0, 6.0) -> dead tangent to Y=12.0 frame & Y=0.0 casement leaf!
    cf_bx, cf_by = tr_cf.pt(0.0, 6.0)
    bot_parts.append(f'<circle cx="{cf_bx:.2f}" cy="{cf_by:.2f}" r="{tr_cf.d(6.0):.2f}" fill="#d4cec5" stroke="{PALETTE["ink"]}" stroke-width="{lw("cut_heavy"):.2f}" />')
    bot_parts.append(f'<circle cx="{cf_bx:.2f}" cy="{cf_by:.2f}" r="{tr_cf.d(2.4):.2f}" fill="#ffffff" stroke="{PALETTE["ink"]}" stroke-width="{lw("detail"):.2f}" />')
    bot_parts.append(svg_centreline(cf_bx - 195, cf_by, cf_bx + 430, cf_by, PALETTE["terracotta"]))
    bot_parts.append(svg_centreline(cf_bx, cf_by - 195, cf_bx, cf_by + 195, PALETTE["terracotta"]))

    # Vertical stack chain on Right of closed fold (4.0 / 4.0 Gap / 4.0 = 12.0 mm exact!)
    y_st_chain = [12.0, 8.0, 4.0, 0.0]
    bot_parts.append(
        svg_dim_chain_v(
            [tr_cf.y(y) for y in y_st_chain],
            tr_cf.x(15.6),
            [tr_cf.x(14.0)] * len(y_st_chain),
            ["4.0", "4.0 Gap", "4.0"],
            text_left=False,
            font_px=15.0,
        )
    )
    bot_parts.append(svg_dim_v(tr_cf.y(12.0), tr_cf.y(0.0), tr_cf.x(18.4), tr_cf.x(14.0), label="12.0 Stack", text_left=False, font_px=16.0))
    # Clear labels inside Panel 5
    bot_parts.append(
        f'<text x="{tr_cf.x(5.5):.2f}" y="{tr_cf.y(14.3):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="600" font-size="15.0" fill="{PALETTE["glazing_blue"]}">UNCHOPPED FRAME (0.0 mm)</text>'
        f'<text x="{tr_cf.x(10.0):.2f}" y="{tr_cf.y(-2.8):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="600" font-size="14.5" fill="{PALETTE["ink"]}">CASEMENT POCKET</text>'
        f'<text x="{tr_cf.x(10.0):.2f}" y="{tr_cf.y(-4.4):.2f}" text-anchor="middle" font-family="Open Sans, sans-serif" font-weight="400" font-size="13.5" fill="{PALETTE["terracotta"]}">9.00 Side / 9.17 Top</text>'
    )
    bot_parts.append(
        f'<rect x="1256" y="796" width="796" height="68" fill="#fdf6f2" stroke="{PALETTE["terracotta"]}" stroke-width="1.6" />'
        f'<text x="1274" y="826" font-family="Open Sans, sans-serif" font-weight="600" font-size="15.0" fill="{PALETTE["terracotta"]}">WHY ZERO CLASH: BARREL TANGENT TO FLAT BACK</text>'
        f'<text x="1274" y="852" font-family="Open Sans, sans-serif" font-weight="400" font-size="14.0" fill="{PALETTE["body"]}">Pin CL at +6.0 mm -> 4.0 + 4.0 gap + 4.0 = 12.0 mm (0.0 mm3 frame chop).</text>'
    )

    bot_svg = (
        f'<svg viewBox="0 0 {bot_w} {bot_h}" width="{bot_w}" height="{bot_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{bot_w}px; height:{bot_h}px; display:block; flex:0 0 auto; '
        f'border:1.5px solid {PALETTE["grid"]}; background:#ffffff;">\n'
        + "\n".join(bot_parts)
        + "\n</svg>"
    )

    # --- BOTTOM-RIGHT: 4-CARD SURVEY TELEMETRY STRIP + 2-COLUMN NOTES + 1:1 & 3:1 SCALE BARS ---
    telemetry_html = """
<div class="kpi-strip s6-kpi">
  <div class="kpi-card kpi-sage">
    <div class="kpi-label">IMAGE_FLATTEN FIT</div>
    <div class="kpi-value">0.0 px RMS</div>
    <div class="kpi-sub">4-corner fit (0.0467 mm/px)</div>
  </div>
  <div class="kpi-card kpi-blue">
    <div class="kpi-label">DUAL-RULER VERIFIED</div>
    <div class="kpi-value">104 x 100 mm</div>
    <div class="kpi-sub">0.025 mm RMS | Persp. 100.4 mm</div>
  </div>
  <div class="kpi-card kpi-sage">
    <div class="kpi-label">FLUSH-BACK SWAGE</div>
    <div class="kpi-value">0.005 mm</div>
    <div class="kpi-sub">Coplanarity | 0.0 mm3 clash</div>
  </div>
  <div class="kpi-card">
    <div class="kpi-label">8-HOLE 1 mm GRID FIT</div>
    <div class="kpi-value">0.502 mm RMS</div>
    <div class="kpi-sub">Max 0.695 mm | \u00d86.0 / \u00d812.0 CSK</div>
  </div>
</div>
"""

    s6_notes_left = [
        CodedNote("TD01", "Physical Survey Authority (RGN_1375a5e4)", "Dual 1:1 mm ruler photos (0.025 mm RMS) and IMG_7d740e66 End View prove exact 104.0 x 100.0 x 4.0 mm leaves (NOT 100 mm square) and dia 12.0 mm (11.1 mm optical) flush-ended 5-knuckle barrel (19/18/18/18/19 mm, 4x washers, ZERO proud pin caps)."),
        CodedNote("TD02", "Flush Coplanar Back (0.0 mm Swage)", "End View confirms 0.005 mm back coplanarity and a 65 deg bevelled clearance root on the 2-knuckle leaf. Folding shut (0 deg) yields a 12.0 mm parallel stack (4.0 leaf + 4.0 inner fold space + 4.0 leaf) with 0.0 mm3 frame barrel clash."),
        CodedNote("TD03", "Double-Let Casement Application", "Frame leaf surface screw-fixes onto the flat unchopped orangery frame (0.00 mm chop); casement leaf seats in a 9.17 mm pocket in Pocketed Head Rail 20_1015 (Sheet 04) or 9.00 mm pocket in Pocketed Left Stile 20_1014 (Sheet 05)."),
    ]
    s6_notes_right = [
        CodedNote("TD04", "8-Hole Staggered CSK Pattern", "180-deg point-symmetric holes (10.0 / 19.0 mm edge insets = +/-42 / +/-33 mm, 9.0 mm stagger; Z = 88/62/37/12 mm; 0.502 mm RMS @ 1 mm grid). Dia 6.0 mm through-bore & dia 12.0 mm 90 deg CSK (3.0 mm cone + 1.0 mm cylindrical land = 4.0 mm)."),
        CodedNote("TD05", "Knuckle Ownership & Pin Dimple", "Upright Front view: Right leaf owns K1, K3, K5 (3 knuckles, with machined pin-retaining dimple on K1 at Z = 16.5 mm); Left leaf owns K2, K4 (2 knuckles, 65 deg bevelled clearance root)."),
        CodedNote("TD06", "Catalogue Codes & ValeSpec Finishes", "Allocated 30_1002 (Horizontal Top-Hung, 21_1002) and 30_1012 (Vertical Side-Hung, 21_1001). Photographed sample is Bronze (MAT613); available across all ValeSpec finishes (MAT612 Brass, MAT614 Satin Nickel, MAT613 Bronze)."),
    ]

    def render_s6_col(items: Sequence[CodedNote]) -> str:
        return "".join(
            f'<div class="s6-note-item{" s6-note-first" if i == 0 else ""}">'
            f'<div class="s6-note-title">{esc(n.code)} | {esc(n.title)}</div>'
            f'<div class="s6-note-body">{esc(n.body)}</div>'
            "</div>"
            for i, n in enumerate(items)
        )

    notes_2col_html = (
        '<div class="s6-notes-wrap">'
        + html_section_heading("NOTES - SURVEYED CASEMENT HINGE GEOMETRY, FLUSH-BACK STACK & FINISHES", "VG03_TD_06 | 30_1002 & 30_1012")
        + '<div class="s6-notes-grid">'
        + f'<div class="s6-notes-col">{render_s6_col(s6_notes_left)}</div>'
        + f'<div class="s6-notes-col">{render_s6_col(s6_notes_right)}</div>'
        + "</div></div>"
    )

    sb_s6_w = full_w - bot_w - 24  # 1898 px exact
    sb_s6_h = 108
    sb_s6_svg = (
        f'<svg viewBox="0 0 {sb_s6_w} {sb_s6_h}" width="{sb_s6_w}" height="{sb_s6_h}" '
        f'xmlns="http://www.w3.org/2000/svg" '
        f'style="width:{sb_s6_w}px; height:{sb_s6_h}px; display:block; flex:0 0 auto; '
        f'border-top:1.5px solid {PALETTE["grid"]}; padding-top:4px; background:#ffffff;">\n'
        + svg_scale_bar(10, 8, 1, 1, [0, 10, 20, 30, 40, 50, 80], title="SCALE BAR - VIEWS 1 TO 3 (1:1)", unit_mode="mm")
        + "\n"
        + svg_scale_bar(1040, 8, 3, 1, [0, 5, 10, 15, 20], title="SCALE BAR - VIEWS 4 & 5 (3:1)", unit_mode="mm")
        + "\n</svg>"
    )

    main_html = (
        top_svg
        + '<div class="s6-bottom-row">'
        + f'<div class="s6-left-col">{bot_svg}</div>'
        + f'<div class="s6-right-col">{telemetry_html}{notes_2col_html}{sb_s6_svg}</div>'
        + "</div>"
    )

    extra_css = """
.na-main-canvas { gap: 18px; padding: 24px 44px 20px 44px; }
.s6-bottom-row { display: flex; gap: 24px; align-items: stretch; }
.s6-left-col { flex: 0 0 2080px; width: 2080px; }
.s6-right-col { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.s6-kpi { gap: 12px; }
.s6-kpi .kpi-card { padding: 12px 14px; }
.s6-kpi .kpi-label { font-size: 13.0px; margin-bottom: 4px; }
.s6-kpi .kpi-value { font-size: 25.5px; }
.s6-kpi .kpi-sub { font-size: 13.5px; margin-top: 4px; }
.s6-notes-wrap { flex: 1 1 auto; border-top: 2px solid #172b3a; padding-top: 10px; }
.s6-notes-wrap .sec-head { margin-bottom: 8px; padding-bottom: 5px; border-bottom: 1.5px solid #cfd4d8; }
.s6-notes-grid { display: flex; gap: 24px; }
.s6-notes-col { flex: 1 1 0; }
.s6-note-item { padding: 8px 0; border-top: 1.5px solid #cfd4d8; }
.s6-note-first { border-top: none; padding-top: 2px; }
.s6-note-title { font-weight: 600; font-size: 16.5px; color: #172b3a; margin-bottom: 3px; }
.s6-note-body { font-weight: 400; font-size: 14.8px; color: #2c3842; line-height: 1.35; }
"""

    return write_and_render_sheet(
        html_path=OUT_SHEETS_DIR / "VG03_TD_06__Vale_Casement_Window_Hinge.html",
        png_path=OUT_SHEETS_DIR / "VG03_TD_06__Vale_Casement_Window_Hinge.png",
        header=HeaderSpec(
            eyebrow="NOBLE ARCHITECTURE \u00b7 VALE DETAIL LIBRARY (VG03) \u00b7 SURVEYED WINDOW IRONMONGERY",
            title="VALE SURVEYED CASEMENT WINDOW HINGE (104 x 100 x 4 mm | 30_1002 & 30_1012)",
            sheet_counter="Sheet 06 of 06",
            right_subtitle="Scale 1:1 / 3:1 @ ISO A3",
            right_meta="Physically Surveyed Flush-Back 5-Knuckle Butt Hinge (0.0 mm Swage) | Dual-Ruler & End-View Calibrated",
        ),
        title_block=TitleBlockSpec(
            **TITLE_BLOCK_DEFAULTS,
            drawing_title="Vale Surveyed Casement Window Hinge (104 x 100 x 4 mm | 30_1002 & 30_1012)",
            document_id="VG03_TD_06",
            scale="1:1 / 3:1 @ ISO A3",
        ),
        main_html=main_html,
        notes_groups=None,
        extra_css=extra_css,
    )


# ---------------------------------------------------------------------------
# 9. CLI Entrypoint
# ---------------------------------------------------------------------------

def main() -> int:
    ap = argparse.ArgumentParser(description="Render all 6 VG03 Revision B Noble Architecture ISO A3 Technical CAD sheets.")
    ap.add_argument(
        "--sheet",
        type=int,
        action="append",
        choices=[1, 2, 3, 4, 5, 6],
        help="Render specific sheet number(s) 1..6 (default: all 6).",
    )
    args = ap.parse_args()
    targets = sorted(set(args.sheet)) if args.sheet else [1, 2, 3, 4, 5, 6]

    data = load_all_inputs()
    runners = {
        1: render_sheet_01,
        2: render_sheet_02,
        3: render_sheet_03,
        4: render_sheet_04,
        5: render_sheet_05,
        6: render_sheet_06,
    }
    for num in targets:
        res = runners[num](data)
        print(f"Sheet 0{num} rendered: {Path(res['png']).name} ({res['pixels'][0]}x{res['pixels'][1]}, {res['dpi']} DPI, fonts={res['loadedOpenSansWeights']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
