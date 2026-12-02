import json
import math
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection

ROOT = Path(r"D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\93__AgentJob__VG03__RainwaterGoods")
RAW = json.loads((ROOT / "02__Research" / "rainwater_panel_raw.json").read_text(encoding="utf-8"))
ZONES = json.loads((ROOT / "02__Research" / "rainwater_zones_summary.json").read_text(encoding="utf-8"))
M3D = json.loads((ROOT / "05__AB__Checks" / "model_3d_edges_mm.json").read_text(encoding="utf-8"))


def expand_bulge_pts(pts, closed=True, arc_segs=16):
    out = []
    n = len(pts)
    cnt = n if closed else n - 1
    for i in range(cnt):
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        x1, y1 = float(p1[0]), float(p1[1])
        b = float(p1[2]) if len(p1) > 2 else 0.0
        x2, y2 = float(p2[0]), float(p2[1])
        dx, dy = x2 - x1, y2 - y1
        chord = math.hypot(dx, dy)
        if chord < 1e-5:
            continue
        if abs(b) > 1e-5:
            theta = 4.0 * math.atan(b)
            rad = chord / (2.0 * math.sin(abs(theta) * 0.5))
            mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
            h = math.sqrt(max(0.0, rad * rad - (chord * 0.5) ** 2))
            nx, ny = -dy / chord, dx / chord
            sign = 1.0 if ((b > 0 and abs(theta) < math.pi) or (b < 0 and abs(theta) > math.pi)) else -1.0
            cx, cy = mx + sign * h * nx, my + sign * h * ny
            a1 = math.atan2(y1 - cy, x1 - cx)
            steps = max(4, int(math.ceil(arc_segs * abs(theta) / (math.pi * 0.5))))
            prev = (x1, y1)
            for k in range(1, steps + 1):
                ang = a1 + theta * (k / steps)
                cur = (cx + rad * math.cos(ang), cy + rad * math.sin(ang))
                out.append((prev, cur))
                prev = cur
        else:
            out.append(((x1, y1), (x2, y2)))
    return out


def extract_dxf_segments_in_zone(zone_name, pad=5.0):
    z = ZONES[zone_name]
    x0, x1 = z["xmin"] - pad, z["xmax"] + pad
    y0, y1 = z["ymin"] - pad, z["ymax"] + pad

    def inside(x, y):
        return (x0 <= x <= x1) and (y0 <= y <= y1)

    segs = []
    for ln in RAW.get("lines", []):
        ax, ay, bx, by = ln[0], ln[1], ln[2], ln[3]
        if inside(ax, ay) and inside(bx, by):
            segs.append(((ax, ay), (bx, by)))
    for pl in RAW.get("polys", []):
        pts = pl["pts"] if isinstance(pl, dict) else pl[0]
        closed = pl.get("closed", False) if isinstance(pl, dict) else bool(pl[1])
        if pts and all(inside(p[0], p[1]) for p in pts):
            segs.extend(expand_bulge_pts(pts, closed=closed))
    for ar in RAW.get("arcs", []):
        if isinstance(ar, dict):
            cx, cy, r, a1, a2 = ar["cx"], ar["cy"], ar["r"], ar["a1"], ar["a2"]
        else:
            cx, cy, r, a1, a2 = ar[0], ar[1], ar[2], ar[3], ar[4]
        if not inside(cx, cy):
            # check midpoint
            ang_m = math.radians(a1)
            if not inside(cx + r * math.cos(ang_m), cy + r * math.sin(ang_m)):
                continue
        da = (a2 - a1) % 360.0
        if da <= 1e-4:
            da = 360.0
        steps = max(8, int(math.ceil(da / 10.0)))
        prev = None
        for k in range(steps + 1):
            ang = math.radians(a1 + da * k / steps)
            cur = (cx + r * math.cos(ang), cy + r * math.sin(ang))
            if prev is not None and inside(prev[0], prev[1]) and inside(cur[0], cur[1]):
                segs.append((prev, cur))
            prev = cur
    for ci in RAW.get("circles", []):
        if isinstance(ci, dict):
            cx, cy, r = ci["cx"], ci["cy"], ci["r"]
        else:
            cx, cy, r = ci[0], ci[1], ci[2]
        if not inside(cx, cy):
            continue
        steps = 36
        prev = (cx + r, cy)
        for k in range(1, steps + 1):
            ang = 2.0 * math.pi * k / steps
            cur = (cx + r * math.cos(ang), cy + r * math.sin(ang))
            segs.append((prev, cur))
            prev = cur
    return segs


def bbox_of_segs(segs):
    xs = [p[0] for s in segs for p in s]
    ys = [p[1] for s in segs for p in s]
    return min(xs), max(xs), min(ys), max(ys)


def proj_3d(def_name, proj_fn, hard_only=False):
    out = []
    for x1, y1, z1, x2, y2, z2, soft in M3D[def_name]:
        if hard_only and soft:
            continue
        u1, v1 = proj_fn(x1, y1, z1)
        u2, v2 = proj_fn(x2, y2, z2)
        if math.hypot(u2 - u1, v2 - v1) > 0.05:
            out.append(((u1, v1), (u2, v2)))
    return out


def align_and_plot(ax, title, zone_name, def_name, proj_fn, dxf_xf=None, align_mode="center_top", hard_only=True):
    dxf = extract_dxf_segments_in_zone(zone_name)
    if dxf_xf is not None:
        dxf = [(dxf_xf(*p1), dxf_xf(*p2)) for p1, p2 in dxf]
    mod_all = proj_3d(def_name, proj_fn, hard_only=False)
    mod = proj_3d(def_name, proj_fn, hard_only=hard_only)

    dx0, dx1, dy0, dy1 = bbox_of_segs(dxf)
    mx0, mx1, my0, my1 = bbox_of_segs(mod_all)

    # Shift DXF to match 3D local datum according to align_mode
    if align_mode == "center_top":
        sx = (mx0 + mx1) * 0.5 - (dx0 + dx1) * 0.5
        sy = my1 - dy1
    elif align_mode == "center_bot":
        sx = (mx0 + mx1) * 0.5 - (dx0 + dx1) * 0.5
        sy = my0 - dy0
    elif align_mode == "right_top":
        sx = mx1 - dx1
        sy = my1 - dy1
    elif align_mode == "right_bot":
        sx = mx1 - dx1
        sy = my0 - dy0
    elif align_mode == "center_center":
        sx = (mx0 + mx1) * 0.5 - (dx0 + dx1) * 0.5
        sy = (my0 + my1) * 0.5 - (dy0 + dy1) * 0.5
    else:
        sx, sy = 0.0, 0.0

    dxf_shifted = [((p1[0] + sx, p1[1] + sy), (p2[0] + sx, p2[1] + sy)) for p1, p2 in dxf]

    # Compute exact dimension comparison
    dw, dh = dx1 - dx0, dy1 - dy0
    mw, mh = mx1 - mx0, my1 - my0

    ax.add_collection(LineCollection(dxf_shifted, colors="#1e64dc", linewidths=1.8, alpha=0.85, label="DXF CAD (Blue)"))
    ax.add_collection(LineCollection(mod, colors="#e62828", linewidths=0.95, alpha=0.90, label="3D Model (Red)"))
    ax.set_aspect("equal", adjustable="box")
    pad = max(mw, mh, dw, dh) * 0.08
    ax.set_xlim(min(mx0, dx0 + sx) - pad, max(mx1, dx1 + sx) + pad)
    ax.set_ylim(min(my0, dy0 + sy) - pad, max(my1, dy1 + sy) + pad)
    ax.grid(True, linestyle=":", linewidth=0.5, alpha=0.5)
    ax.set_title(f"{title}\nCAD {dw:.1f}x{dh:.1f} mm | 3D {mw:.1f}x{mh:.1f} mm", fontsize=9.5, fontweight="bold")
    ax.tick_params(labelsize=7)
    return {"title": title, "cad_w": round(dw, 2), "cad_h": round(dh, 2), "mod_w": round(mw, 2), "mod_h": round(mh, 2)}


stats = []

# =============================================================================
# SHEET 1: HOPPERS (52_1001, 52_1002, 52_1003, 52_1004)
# =============================================================================
fig, axes = plt.subplots(2, 4, figsize=(22, 11), dpi=160)
fig.suptitle("VG03 Rainwater Goods — QC Gate 3: 1:1 mm Red (3D Model) over Blue (DXF CAD) — Hoppers", fontsize=14, fontweight="bold")

stats.append(align_and_plot(axes[0, 0], "52_1001 StandardRect Front (XZ)", "H1_SmallHopper_Front", "52_1001__Hopper__StandardRectangular__3in", lambda x, y, z: (x, z), align_mode="center_top"))
stats.append(align_and_plot(axes[0, 1], "52_1001 StandardRect Side (YZ)",  "H1_SmallHopper_Side",  "52_1001__Hopper__StandardRectangular__3in", lambda x, y, z: (y, z), align_mode="right_top"))
stats.append(align_and_plot(axes[0, 2], "52_1002 ValeSerp Std220 Plan (XY)", "H2_ValeHopper_PlanSingle", "52_1002__Hopper__ValeSerpentine__3in__Std220", lambda x, y, z: (x, y), align_mode="center_top"))
stats.append(align_and_plot(axes[0, 3], "52_1002 ValeSerp Front (XZ)",     "H2_ValeHopper_Front",  "52_1002__Hopper__ValeSerpentine__3in__Std220", lambda x, y, z: (x, z), align_mode="center_top"))

stats.append(align_and_plot(axes[1, 0], "52_1003 ValeSerp Deep275 Side (YZ)", "H2_ValeHopper_Side", "52_1003__Hopper__ValeSerpentine__3in__Deep275", lambda x, y, z: (y, z), align_mode="right_top"))
stats.append(align_and_plot(axes[1, 1], "52_1004 Corner45 Plan (XY)",      "H2_ValeHopper_CornerPlan", "52_1004__Hopper__ValeCorner45__3in", lambda x, y, z: (x, y), align_mode="right_top"))
# For Corner45 Elevation, rotate 3D by +45 deg around Z so (-174,-174) faces straight -Y (view along +Y)
c45, s45 = math.cos(math.pi * 0.25), math.sin(math.pi * 0.25)
stats.append(align_and_plot(axes[1, 2], "52_1004 Corner45 Front-45 Elev",  "H2_ValeHopper_CornerElev", "52_1004__Hopper__ValeCorner45__3in", lambda x, y, z: (x * c45 - y * s45, z), align_mode="center_top"))
# Also show 52_1001 Plan rotated 90 deg matching H1_SmallHopper_Plan orientation (wall on +X)
stats.append(align_and_plot(axes[1, 3], "52_1001 StandardRect Plan (YX)",  "H1_SmallHopper_Plan",  "52_1001__Hopper__StandardRectangular__3in", lambda x, y, z: (y, x), align_mode="right_center" if False else "center_center"))

axes[0, 0].legend(loc="lower right", fontsize=8)
plt.tight_layout(rect=[0, 0, 1, 0.95])
out1 = ROOT / "05__AB__Checks" / "AB_01__Hoppers__RedOverBlue__.png"
plt.savefig(out1)
plt.close(fig)

# =============================================================================
# SHEET 2: BRACKETS, QUATREFOIL COLLAR & SHOE (52_1005..52_1007, 52_1011, 52_1015)
# =============================================================================
fig, axes = plt.subplots(2, 4, figsize=(22, 11), dpi=160)
fig.suptitle("VG03 Rainwater Goods — QC Gate 3: 1:1 mm Red (3D Model) over Blue (DXF CAD) — Brackets, Quatrefoil & Shoe", fontsize=14, fontweight="bold")

stats.append(align_and_plot(axes[0, 0], "52_1005 StandOff90 3in Plan (XY)",  "Brk3in_90mm_Plan",  "52_1005__Bracket__StandOff90__3in",       lambda x, y, z: (x, y), align_mode="center_top", hard_only=False))
stats.append(align_and_plot(axes[0, 1], "52_1006 StandOff146 3in Plan (XY)", "Brk3in_146mm_Plan", "52_1006__Bracket__StandOff146__3in",      lambda x, y, z: (x, y), align_mode="center_top", hard_only=False))
stats.append(align_and_plot(axes[0, 2], "52_1007 CornerV90 3in Plan (XY)",   "Brk3in_CornerV_Top","52_1007__Bracket__CornerV90__3in",        lambda x, y, z: (x, y), align_mode="center_top", hard_only=False))
stats.append(align_and_plot(axes[0, 3], "52_1011 Quatrefoil Front (XZ)",     "Quatrefoil_Front",  "52_1011__Collar__SquareQuatrefoil__76mm", lambda x, y, z: (x, z), align_mode="center_bot", hard_only=True))

stats.append(align_and_plot(axes[1, 0], "52_1011 Quatrefoil Plan (XY)",      "Quatrefoil_Plan",   "52_1011__Collar__SquareQuatrefoil__76mm", lambda x, y, z: (x, y), align_mode="center_top", hard_only=True))
# Quatrefoil_Side in DXF has height along X (79mm) and depth along Y (98mm)
stats.append(align_and_plot(axes[1, 1], "52_1011 Quatrefoil Side (ZY)",      "Quatrefoil_Side",   "52_1011__Collar__SquareQuatrefoil__76mm", lambda x, y, z: (z, y), align_mode="center_top", hard_only=True))
stats.append(align_and_plot(axes[1, 2], "52_1015 Shoe 3in Side (YZ)",        "Shoe3in_Side",      "52_1015__Downpipe__Shoe__3in",            lambda x, y, z: (y, z), align_mode="right_bot",  hard_only=False))
stats.append(align_and_plot(axes[1, 3], "52_1015 Shoe 3in Front (XZ)",       "Shoe3in_Front",     "52_1015__Downpipe__Shoe__3in",            lambda x, y, z: (x, z), align_mode="center_bot", hard_only=False))

axes[0, 0].legend(loc="lower right", fontsize=8)
plt.tight_layout(rect=[0, 0, 1, 0.95])
out2 = ROOT / "05__AB__Checks" / "AB_02__BracketsAndShoe__RedOverBlue__.png"
plt.savefig(out2)
plt.close(fig)

(ROOT / "05__AB__Checks" / "cad_overlay_summary.json").write_text(json.dumps(stats, indent=2), encoding="utf-8")
print("WROTE_OVERLAYS_OK")
for s in stats:
    print(f"  {s['title']}: CAD={s['cad_w']}x{s['cad_h']} vs 3D={s['mod_w']}x{s['mod_h']}")
