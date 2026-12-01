# VG03 Casement Stays - 3D Solid Modelling Architecture & Shared Helper Plan

- **Document:** `VG03__CasementStays__BuildPlan__.md`
- **Author:** `WORKER__CasementStays__3dModeller`
- **Date:** `01-Dec-2026`
- **Status:** M1 Offline Architecture Plan (Zero live SketchUp writes; awaiting `VG03__MasterSetOut__v1.0__.json` freeze and MANAGER GO)
- **Owned Scope:** Casement Stay `30_NNNN` definitions (Family A Traditional Curved/Spoon-End Peg Stay 10" & 12", Family B Sliding/Screw-Down Stay 10" & 12") and showcase container `VG03__Showcase__CasementStays` (`Y = -3500..-3900`, `X = 0..1500`, `Z = 100` datum).

---

## 1. Reference Reconciliation (CAD DXF & IdeaSpace Photography)

Offline inspection of `CAD__CasementStaysAndFasterners.dxf` alongside the full-resolution IdeaSpace showroom photographs (`IMG_6d6c45c8`, `IMG_34fe0391`, `IMG_f0c760e2`, `IMG_6d439dd9`) resolved every geometric relationship across both stay families.

### 1.1 Family A - Traditional Curved/Spoon-End Peg Casement Stay (DXF Cluster 1, `Y_dxf = 220.00..255.49`)

Cluster 1 provides **two orthogonal CAD views** on the same horizontal sill datum (`Y_dxf = 220.00 mm` -> local `Z = 0.00 mm`):

1. **Left End View (`X_dxf = 459.87..480.87 mm`):** Locks all Front-to-Back (`Y`) depths relative to the flat mounting backplate face (`X_dxf = 459.87` -> `Y_back = 0.00 mm`):
   - Mounting backplate (`[47]`): `4.00 mm` thick (`Y = 0.00..4.00 mm`), `13.00 mm` tall (`Z = 6.50..19.50 mm`), with `1.00 mm` front edge fillets.
   - Upper and lower vertical-pivot clevis ears (`[45]`, `[46]`): `3.00 mm` thick each (`Z_top = 16.50..19.50`, `Z_bot = 6.50..9.50`, vertical gap `7.00 mm`), projecting forward to `Y = 20.00 mm`.
   - Exact alignment proof: the stay bar, stay pins, and vertical pivot pin all share the exact centreline **`Y_cl = 13.00 mm`** (`472.87 - 459.87 = 13.00 mm`). With ear width `14.00 mm` (radius `7.00 mm`), `13.00 + 7.00 = 20.00 mm` matches `[45]`/`[46]` to `0.00 mm`.
   - Swivel knuckle core (`[48]`): `12.00 mm` deep (`Y = 8.00..20.00`), `5.00 mm` tall (`Z = 10.50..15.50`), leaving `1.00 mm` vertical clearance inside the `7.00 mm` ear gap.
   - Stay bar envelope (`[44]`): `15.00 mm` wide (`Y = 5.00..20.00`, centred near `Y = 12.50..13.00`).
   - Stay pin & baseplate (`[20]`): baseplate `16.00 mm` wide x `4.00 mm` thick (`Z = 0.00..4.00`) with `1.00 mm` top perimeter fillet; pin rises from `dia 10.91 mm` base fillet seat (`Z = 4.00`) through `R = 1.00 mm` concave cove (`dia 8.91 mm` at `Z = 4.95`) tapering linearly to `dia 7.00 mm` at `Z = 25.00 mm`.
   - Flared concave spoon handle (`[18]`): tapers from `11.32 mm` wide at `Z = 20.50` up to **`16.56 mm` wide** at `Z = 34.33..35.37`, with rounded outer lips (`bulge = -0.648`) and a **`1.88 mm` deep concave top thumb dish** (`bulge = +0.278` across the `13.56 mm` inner chord). This reconciles 100% with the specular concave dish visible in `IMG_6d6c45c8` and `IMG_34fe0391`.
   - Underside stop lug (`[39]`): `6.00 mm` wide centred beneath the bar (`Z = 4.00..6.50` in Left End View; `Z = 5.25..8.50` in Front Elevation `[38]`).

2. **Front Elevation (`X_dxf = 500.67..785.62 mm`):** Locks all Left-to-Right (`X`) spans and vertical (`Z`) profiles:
   - Dimension callout: `10" & 12" AVAILABLE` (measured CAD span `252.44 mm` from left knuckle `[31]` at `514.24` to stay tip `[38]` at `766.67`).
   - Mounting backplate (`[27]`): `39.00 mm` straight length + `3.00 mm` convex arc ends (`bulge = -0.462`) = `45.00 mm` overall length x `13.00 mm` height, centred at `X_piv = 520.17`. Left screw hole (`[26]`/`[28]`) at `X = 504.17` (`-16.00 mm` from `X_piv`, `dia 4.00 mm` bore / `dia 8.00 mm` CSK); symmetrical right screw hole at `+16.00 mm` (`32.00 mm` screw pitch), confirmed in open-window photo `IMG_34fe0391`.
   - Double-axis pivot (`[29]`..`[33]`, `[49]`): vertical pivot centred at `X_piv = 520.17`; intermediate swivel link extends Right to horizontal lift pin (`[49]`) at `X_hpiv = 538.67`, `Z = 14.50 mm` (`dia 4.00 mm`). Close-up photo `IMG_6d6c45c8` confirms the stay bar carries a **forked clevis** straddling the swivel link's central vertical tongue.
   - **Key geometric discovery - crowned stay bar & `1.00 mm` CAD scallops:** Vertices 35..42 of `[38]` show four concave `9.00 mm` wide x `1.00 mm` deep dips along the top edge (`Z = 17.00 mm`) at exact **`33.00 mm` pitch** (`X = 592.67, 625.67, 658.67, 691.67`). Drilling a vertical **`dia 9.00 mm` through-hole** through a `15.00 mm` wide bar whose top is crowned with **`R_crown = 10.625 mm`** analytically produces an exact **`1.000 mm` dip** (`10.625 - sqrt(10.625^2 - 4.5^2) = 1.000 mm`) and matches the domed D-profile bar seen in `IMG_6d439dd9` and `IMG_34fe0391`.
   - **Natural pin-to-hole mechanical clearance:** At the bar underside (`Z = 8.50 mm`), the tapered stay pin has `dia 8.57 mm`, giving **`0.215 mm` radial clearance** inside the `dia 9.00 mm` peg hole. At the tip ring eye (`Z = 12.50 mm`), the pin has `dia 8.19 mm`, giving **`0.405 mm` radial clearance** inside the `dia 9.00 mm` tip eye. Result: `0.0 mm3` collision with true working clearance.
   - **Swan-neck spoon profile (`[38]` vertices 1..34):** Rises from straight bar (`Z = 8.50..17.00`) over a crest at `X = 731.3` (`Z_bot = 31.49`, `Z_top = 35.49`, gross `4.00 mm` height). Subtracting the `1.88 mm` concave top dish from `[18]` leaves **`2.12 mm` solid centre brass thickness** (verified minimum `2.11 mm` across the entire arch in offline Python proof), eliminating any self-intersection risk.
   - **Tip ring eye (`[38]` vertices 16..21):** Centred on Pin 2 (`X = 759.62`), outer diameter `14.10 mm`, inner through-hole `dia 9.00 mm`, height `6.00 mm` (`Z = 12.50..18.50`) with `1.50 mm` upper and lower edge radii.
   - **Two stay pins (`[34]`, `[36]`):** Identical `52.00 x 16.00 x 4.00 mm` stadium/pill baseplates with `1.00 mm` top edge bevel and 2 CSK screw holes each, positioned at `X = 592.67` (Pin 1) and `X = 759.62` (Pin 2) (`166.95 mm` centre-to-centre pitch in closed 10" pose).

### 1.2 Family B - Sliding / Screw-Down Casement Stay (DXF Cluster 2, `Y_dxf = 366.50..412.81`)

Cluster 2 provides a Front Elevation on sill datum `Y_dxf = 366.50 mm` (`Z = 0.00 mm`) with dimension callout `10" & 12" AVAILABLE` (exact measured CAD span **`254.00 mm`** = `10.00"` from free tip `X = 504.38` to hinge end `X = 758.37`):

1. **Mounting Bracket (`[57]`..`[59]`, `[63]`, `[64]`):** `47.00 mm` long x `14.00 mm` tall (`Z = 7.83..21.83`), 2 CSK screw holes (`dia 4.00` bore / `dia 8.00` CSK, `+/-17.21 mm` from pivot CL `X_piv = 751.88`). Upper and lower vertical-pivot ears (`14.03 mm` wide, `3.40 mm` thick each) enclose a `7.19 mm` vertical gap (`Z = 11.24..18.43`).
2. **Straight Sliding Bar (`[50]`, `[56]`, `[62]`):** `254.00 mm` (10") or `304.80 mm` (12") long x **`7.00 mm` tall** (`Z = 11.33..18.33`), fitting cleanly inside the `7.19 mm` ear gap with `0.095 mm` top and bottom clearance. End stop dome (`[62]`) of `r = 3.73 mm` (`dia 7.46 mm`) sits atop the bar `6.54 mm` from the free end (`Z = 18.33..22.06`).
3. **Left Resting Post (`[60]`, `[61]`):** `30.00 mm` long x `3.00 mm` thick baseplate (`Z = 0.00..3.00`) with 2 CSK screw holes, supporting a `dia 5.00 mm` vertical rest post rising to `Z = 11.23 mm` (`0.10 mm` clearance below bar underside, or flush at `11.33 mm`).
4. **Central Sliding Saddle & Thumbwheel (`[66]`, `[52]`, `[51]`, `[53]`, `[54]`, `[55]`, `[65]`):** All symmetrically aligned on `X_saddle = 675.83`:
   - Stepped baseplate (`[66]`): `60.00 mm` long, `3.50 mm` outer flanges (`Z = 0.00..3.50`) with 2 CSK screw holes, curving via `R = 4.00 mm` concave fillets to a `20.00 mm` wide central pedestal at `Z = 7.50 mm`.
   - Swivel neck (`[52]`): turned cylinder `dia 14.60 mm`, `Z = 7.50..9.40 mm` (allows horizontal rotation in plan).
   - Hollow saddle guide housing (`[51]`): `24.30 mm` long x `15.00 mm` tall (`Z = 9.40..24.40`), extruded with a **real rectangular through-tunnel** (`7.40 mm` tall x `bar_w + 0.40 mm` wide -> **`0.20 mm` clearance on all four sides** around the sliding bar!).
   - Tapered threaded boss (`[53]`): revolved frustum `dia 11.00 mm` at `Z = 24.40` to `dia 8.96 mm` at `Z = 30.93`.
   - Threaded clamping screw stem (`[54]`): revolved M5 brass rod (`dia 4.80 mm` crest / `4.10 mm` root, `0.80 mm` pitch, `Z = 30.93..38.70`).
   - Bevelled thumbwheel & domed cap (`[55]`, `[65]`): `dia 27.24 mm` x `5.81 mm` wheel (`Z = 38.70..44.51`) with `1.00 mm x 45 deg` top and bottom bevels, topped seamlessly by the `r = 5.41 mm` spherical cap (`Z = 44.51..46.31`).

---

## 2. Sub-Group Solid Decomposition & Zero-Collision Clearance Budget

Every Casement Stay `30_NNNN` definition contains a hidden `00__OriginPoint` marker at `(0,0,0)` plus strictly **100% manifold, positive-volume sub-groups** engineered for **`0.0 mm3` inter-part collisions**.

### 2.1 Family A - Traditional Curved/Spoon-End Peg Casement Stay (10" & 12")

| # | Sub-Group Name | Construction Method (10x Scale) | Mating Clearance / Contact Contract (`0.0 mm3` Overlap) |
|---|---|---|---|
| 1 | `SUB__MountPlate__Backplate` | `add_holed_plate_solid` (arc-ended plate, `1.0 mm` front bevel, 2x 90-deg CSK holes) | Flat back at `Y = 0.00`; ears seat flush at `Y = 4.00` (zero penetration) |
| 2 | `SUB__MountEar__Top` | `add_holed_plate_solid` (`14.0 x 16.0 x 3.0 mm`, `R = 7.0` nose, `dia 4.20` bore) | Flush seat at `Y = 4.00`; `+0.10 mm` radial clearance to vertical pin |
| 3 | `SUB__MountEar__Bottom` | `add_holed_plate_solid` (mirror of top ear at `Z = 6.50..9.50`) | Flush seat at `Y = 4.00`; `+0.10 mm` radial clearance to vertical pin |
| 4 | `SUB__PivotPin__Vertical` | `add_revolved_solid` (`axis: :z`, `dia 4.00`, `Z = 6.50..19.50`, `0.25 mm` end chamfers) | `+0.10 mm` radial gap inside ears and swivel link bores |
| 5 | `SUB__SwivelKnuckle__Link` | `add_holed_plate_solid` / `MeshBuilder` (vertical bore `dia 4.20` + horizontal tongue `4.80 mm` thick with `dia 4.20` bore) | `1.00 mm` vertical clearance to ears; `0.20 mm` cheek clearance per side inside stay clevis; `+0.10 mm` radial clearance to both pins |
| 6 | `SUB__PivotPin__Horizontal` | `add_revolved_solid` (`axis: :y`, `dia 4.00`, transverse width `14.6 mm`, chamfered flush ends) | `+0.10 mm` radial clearance inside swivel tongue and clevis cheeks |
| 7 | `SUB__StayArm__CastBrass` | **Single monolithic `MeshBuilder` solid:** forked clevis (`5.20 mm` slot, `dia 4.20` bores) + crowned bar (`R = 10.625`) with underside lug & 4x `dia 9.00` O-grid through-holes + 3D swan-neck concave-dished spoon loft + `dia 9.00` tip ring eye | `0.20 mm` slot clearance per side around swivel tongue; `0.215..0.405 mm` radial clearance around both tapered stay pins; `1.25 mm` vertical clearance from underside lug to Pin 1 baseplate |
| 8 | `SUB__StayPin__InnerBase` | `add_holed_plate_solid` (`52.0 x 16.0 x 4.0 mm` stadium plate, `1.0 mm` top bevel, 2x 90-deg CSK holes) | Flat bottom on sill `Z = 0.00`; pin seats flush at `Z = 4.00` |
| 9 | `SUB__StayPin__InnerPost` | `add_revolved_solid` (`axis: :z`, `Z = 4.00..25.00`, `R = 1.0` base cove + taper `dia 8.91 -> 7.00` + `0.3` top chamfer) | Flush seat at `Z = 4.00`; `+0.215 mm` radial clearance inside Stay Arm Hole 1 |
| 10 | `SUB__StayPin__OuterBase` | Identical to InnerBase, placed under Tip Eye (Pin 2) | Flat bottom on sill `Z = 0.00`; pin seats flush at `Z = 4.00` |
| 11 | `SUB__StayPin__OuterPost` | Identical to InnerPost, placed under Tip Eye (Pin 2) | Flush seat at `Z = 4.00`; `+0.405 mm` radial clearance inside Tip Ring Eye |

*(Note: Alternatively, `SUB__MountPlate__Backplate` + top/bottom ears can be stitched into a single monolithic bracket, and each pin base + post can be stitched into a single solid via `MeshBuilder`, reducing sub-group count while preserving `0.0 mm3` collisions and clean edges. Flush-plane separation at `Y = 4.00` and `Z = 4.00` already yields exact `0.000 mm3` boolean overlap and simplifies parametric size scaling.)*

### 2.2 Family B - Sliding / Screw-Down Casement Stay (10" & 12")

| # | Sub-Group Name | Construction Method (10x Scale) | Mating Clearance / Contact Contract (`0.0 mm3` Overlap) |
|---|---|---|---|
| 1 | `SUB__MountPlate__Backplate` | `add_holed_plate_solid` (`47.0 x 14.0 x 4.0 mm`, subtle front bevel, 2x 90-deg CSK holes) | Flat back at `Y = 0.00`; ears seat flush at `Y = 4.00` |
| 2 | `SUB__MountEar__Top` | `add_holed_plate_solid` (`14.03 x 16.0 x 3.40 mm`, `R = 7.0` nose, `dia 4.20` bore) | Flush seat at `Y = 4.00`; `+0.095 mm` vertical clearance above stay bar |
| 3 | `SUB__MountEar__Bottom` | `add_holed_plate_solid` (`14.03 x 16.0 x 3.41 mm`, `R = 7.0` nose, `dia 4.20` bore) | Flush seat at `Y = 4.00`; `+0.095 mm` vertical clearance below stay bar |
| 4 | `SUB__PivotPin__Vertical` | `add_revolved_solid` (`axis: :z`, `dia 4.00`, `Z = 7.83..21.83`, chamfered flush ends) | `+0.10 mm` radial clearance inside ears and stay bar end bore |
| 5 | `SUB__StayBar__Sliding` | `add_holed_plate_solid` (length `254.0` or `304.8 mm`, height `7.00 mm`, rounded hinge eye with `dia 4.20` vertical bore, eased longitudinal edges) | `+0.095 mm` top/bottom gap inside ears; `+0.20 mm` clearance on all four sides inside saddle housing tunnel; `+0.10 mm` radial clearance to vertical pin |
| 6 | `SUB__EndStop__Dome` | `add_revolved_solid` (`axis: :z`, `r = 3.73 mm` hemispherical cap, `Z = 18.33..22.06`) | Flush seated on stay bar top face at `Z = 18.33` (`0.0 mm3` overlap) |
| 7 | `SUB__RestPin__Baseplate` | `add_holed_plate_solid` (`30.0 x W x 3.0 mm`, top chamfer, 2x CSK holes) | Flat bottom on sill `Z = 0.00`; post seats flush at `Z = 3.00` |
| 8 | `SUB__RestPin__Post` | `add_revolved_solid` (`axis: :z`, `dia 5.00`, `Z = 3.00..11.23`, `0.25 mm` top chamfer) | `+0.10 mm` vertical gap below bar underside at `Z = 11.33` |
| 9 | `SUB__Saddle__Baseplate` | `add_holed_plate_solid` (`60.0 x W x 3.5 mm` flanges with 2x CSK holes) + revolved/extruded `R = 4.0` cove pedestal (`Z = 3.50..7.50`) | Flat bottom on sill `Z = 0.00`; swivel neck seats flush at `Z = 7.50` |
| 10 | `SUB__Saddle__SwivelNeck` | `add_revolved_solid` (`axis: :z`, `dia 14.60`, `Z = 7.50..9.40`) | Flush between pedestal `Z = 7.50` and housing bottom `Z = 9.40` |
| 11 | `SUB__Saddle__Housing` | `add_holed_plate_solid` extruded along `X` (`24.30 mm` long x `15.00 mm` tall, outer edge chamfer, **real rectangular through-cutout** `7.40 x (bar_w + 0.40) mm`) | `+0.20 mm` clearance on all 4 sides around sliding stay bar passing through it |
| 12 | `SUB__Saddle__ThreadBoss` | `add_revolved_solid` (`axis: :z`, frustum `dia 11.00 -> 8.96`, `Z = 24.40..30.93`) | Flush seated on housing top at `Z = 24.40` |
| 13 | `SUB__Saddle__ScrewStem` | `add_revolved_threaded_stem` (`axis: :z`, `r_root = 2.05`, `r_crest = 2.40`, `pitch = 0.80 mm`, `Z = 30.93..38.70`) | Flush between boss top `Z = 30.93` and thumbwheel underside `Z = 38.70` |
| 14 | `SUB__Saddle__Thumbwheel` | `add_revolved_solid` (`axis: :z`, `dia 27.24`, `1.00 mm` bevels at `Z = 38.70..44.51`, integral `r = 5.41` dome cap to `Z = 46.31`, 32 radial segments) | Flush seated on screw stem top at `Z = 38.70` |

---

## 3. Hard-Geometry Algorithms (Zero Booleans, 100% Manifold at 10x Scale)

### 3.1 Analytical O-Grid Curved-Surface Through-Holes (Crowned Stay Bar)

SketchUp solid booleans (`Solid#subtract`) frequently generate microscopic sliver triangles or non-manifold edges when subtracting vertical cylinders from curved crowned surfaces. Instead, each of the 4 peg-hole bays on `SUB__StayArm__CastBrass` is generated directly in `MeshBuilder` using an **O-grid radial-to-rectangular topology**:

1. Divide each hole bay (`x in [x_c - bx, x_c + bx]`, `y in [-W/2, +W/2]`) with a 24-segment circular hole ring (`r = 4.50 mm`, 15-deg angular steps -> smooth under 22.5 deg) and a matching 24-vertex rectangular bay boundary (6 evenly spaced vertices per edge so adjacent bays share identical `y` cross-section vertices across the seam!).
2. Insert one intermediate concentric ring halfway between the hole rim and the bay perimeter to capture the transverse crown curvature (`R_crown = 10.625 mm`) with every surface dihedral `< 12 deg`.
3. Evaluate every top-surface vertex `(x, y)` analytically at `z_top(y) = z_peak - (R_crown - sqrt(R_crown^2 - y^2))`, and every bottom-surface vertex at `z_bot = 8.50 mm`.
4. Stitch the 24 vertical hole-bore quads directly from top hole rim to bottom hole rim.
5. Concatenate all 4 hole bays + the hinge-root bay (with smoothly displaced underside stop lug `z_bot(x, y)` matching `[38]` vertices 46..51 and `[39]`) into the same `MeshBuilder` shell with zero internal cap faces.

### 3.2 Sculpted 3D Swan-Neck Concave-Dished Spoon Loft

To match **both** the Front Elevation swan-neck arch (`[38]` vertices 1..34) and the Left End View flared concave cup (`[18]`):

1. Tessellate the exact DXF `[38]` lower curve (`z_bot(x)`) and upper curve (`z_top(x)`) using `tessellate_dxf_bulge_loop` and evaluate at `K = 32` longitudinal stations from `X = 700.41` to `X = 753.50` (segment spacing `~1.7 mm >> 0.2 mm`, longitudinal curvature change `< 12 deg`).
2. At each station `s in [0, 1]`, generate a 20-vertex symmetric cross-section loop (`N_sec = 20`, matching the straight bar end section at `s = 0` vertex-for-vertex):
   - Half-width `hw(s)` transitions from `7.50 mm` (bar) -> `~4.6 mm` pinch (swan neck) -> exact **`8.28 mm` (`16.56 mm` full width)** at spoon crest (`X = 731.3`) -> `~4.2 mm` pinch (tip neck).
   - Top profile morphs via `bowl(s)` from convex crown (`s = 0`) into the exact **`1.88 mm` concave thumb dish** (`[18]` `bulge = +0.278`) framed by smooth rounded outer rims (`R ~ 1.0 mm`), while the underside curves smoothly convexly to match `[18]`'s tapered flanks.
   - Offline Python proof confirms minimum centre brass thickness across the crest is **`2.11 mm`** (zero self-intersection).
3. Stitch directly into the same `MeshBuilder` at `s = 0` (bar exit) and smoothly into the `dia 14.10 mm` / `dia 9.00 mm` circular tip ring eye at `s = 1.0`, validate 2-manifoldness (`0` open edges, `0` duplicate half-edges, positive volume) in pure Ruby, then emit via `Geom::PolygonMesh` at `10x` scale and scale down `0.1x`.

### 3.3 Countersunk Plates & Hollow Tunnel Blocks (`add_holed_plate_solid`)

All mounting plates, stay-pin baseplates, saddle baseplates, and the hollow sliding saddle guide housing use the unified `add_holed_plate_solid` primitive in `vg03_hw_common.rb`:

1. Accepts matched `(outer_base_2d_mm, outer_top_2d_mm)` CCW loops for exact planar perimeter bevels (`rounded_rect_loop_2d` or `arc_end_plate_loop_2d`).
2. Punches 0..N circular holes natively into the planar caps (`add_face` -> `erase!`) and stitches analytical 90-deg countersink frustums + cylindrical bore lands at `10x` scale (zero coplanar splits on the outer plate faces).
3. Punches 0..N arbitrary polygonal through-cutouts (`cutout_loops_2d`) for the rectangular sliding bar tunnel through `SUB__Saddle__Housing`.

---

## 4. Shared Helper Module Proposal (`vg03_hw_common.rb`)

Created and offline-linted at `08__Generators\vg03_hw_common.rb` (`module Na__Vg03Hw::Common`), ready for shared reuse by both `WORKER__CasementStays__3dModeller` and `WORKER__CasementFasteners__3dModeller`:

1. **VG03 Infrastructure (inherited from `vg03_su_common.rb`):** `mm`, `pt_mm`, `load_master_and_dxf`, `resolve_finish_mat_name`, `ensure_definition`, `ensure_showcase_group`, `run_atomic` (with `active_path` guard), DataLib v1.15.0 `MAT###`/`MTE###` loader, `add_origin_marker`, `add_rot_axis_group`, `validate_slug!` (`<= 24` chars), `stamp_detail_attributes`, `cleanup_and_smooth_edges!` (`22.5 deg`), `verify_solid_group!`, `audit_definition`, `find_bbox_overlaps`.
2. **2D Profile Generators:** `tessellate_dxf_bulge_loop` (`0.2 mm` rule), `eval_y_on_monotone_curve`, `resample_polyline_2d`, `circle_loop_2d`, `rounded_rect_loop_2d`, `arc_end_plate_loop_2d`, `smoothstep`.
3. **10x Analytical Manifold Solid Builders:** `add_extruded_solid`, `add_box_solid`, `add_chamfered_extruded_solid`, `add_holed_plate_solid`, `add_revolved_solid` (`:x`, `:y`, `:z` + `origin_mm`), `add_revolved_threaded_stem`, `add_lofted_solid`, and `MeshBuilder` (in-memory half-edge manifold validator + `PolygonMesh` emitter).

Offline static check results (`01-Dec-2026`): `0` non-ASCII characters, `0` bracket mismatches, exact `162 / 162` Ruby keyword/end balance.

---

## 5. Specific Dimensions & Decisions Needed from Researcher / MasterSetOut v1.0

Before Phase 2 coding (`vg03_casement_stays_gen.rb`) and live SketchUp builds, please freeze the following in `VG03__MasterSetOut__v1.0__.json`:

1. **Catalogue IDs & Slugs (`<= 24` chars):** Exact `30_NNNN` ValeIds, definition slugs, and showcase arrangement inside `VG03__Showcase__CasementStays` (`Y = -3500..-3900`, `X = 0..1500`, `Z = 100`) for all stay variants (Traditional 10", Traditional 12", Sliding 10", Sliding 12", plus any open-pose showcase instances or finishes).
2. **Canonical 3D Coordinate Axes & `00__OriginPoint` Datum:**
   - Confirm local `(0,0,0)` placement (recommended: `X = 0` on vertical pivot axis, `Y = 0` on mounting plate flat back face against casement rail, `Z = 0` on sill datum under pin/saddle baseplates).
   - Confirm Front/Back projection sign (does the stay project from `Y = 0` towards `-Y` Front or `+Y` Back?) and whether Family B (drawn right-hinged in CAD) should be oriented left-hinged to match Family A or kept right-hinged.
3. **12" Traditional Stay Hole Layout:** Adding `+50.8 mm` to the straight bar for the 12" variant - confirm whether it adds a **5th straight-bar peg hole** (5 bar holes + 1 tip eye = 6 holes total, e.g., at `33.0 mm` or `~36.0 mm` pitch) or retains **4 bar holes** at wider pitch.
4. **Family B (Sliding Stay) Front-to-Back (`Y`) Depths:** Cluster 2 has no End View. Please confirm nominal Y-depths:
   - Recommended consistent values matching Family A's `Y_cl = 13.0 mm` pivot datum: mounting plate thickness `4.0 mm`, sliding bar width `10.0 mm` (or `8.0 mm`), saddle housing depth `18.0 mm` (`bar_w + 8.0 mm`), saddle baseplate width `18.0 mm`, rest-pin baseplate width `16.0 mm`.
5. **Baseplate Screw-Hole Pitches & CSK Sizes:** Confirm screw pitches and bore/CSK diameters (`dia 4.0` / `dia 8.0` assumed from `[26]`/`[28]` and `[63]`/`[64]`) on:
   - Family A stay pin plates (`52.0 x 16.0 mm` - proposed pitch `36.0 mm`).
   - Family B saddle baseplate (`60.0 mm` - proposed pitch `46.0 mm`) and rest-pin plate (`30.0 mm` - proposed pitch `20.0 mm`).
6. **Material Swatch & `ROT###` Helpers:** Confirm default DataLib finish (`MAT613__Metal__Ironmongery__Bronze` matching the antique brass/bronze showroom photos, or `MAT612__Metal__Ironmongery__Brass`), and whether `ROT###` joint helper groups (`ROT001__VerticalSwivel`, `ROT002__HorizontalLift`) are required inside the stay definitions.
7. **Family A Underside Lug & Side Scallop Detail (`[25]` / `[39]`):** Confirm underside stop lug bottom height (`Z = 5.25 mm` per elevation `[38]` giving `1.25 mm` clearance to Pin 1 plate, vs `Z = 4.00 mm` flush per end view `[39]`) and whether `[25]` represents a subtle sculpted side recess on the bar near Hole 1.

---

## 6. Phase 2 Execution Plan (After MasterSetOut v1.0 GO)

1. Implement `08__Generators\vg03_casement_stays_gen.rb` reading 100% of dimensions, IDs, finishes, and showcase positions from `VG03__MasterSetOut__v1.0__.json` and DXF extract JSON (zero hardcoded geometry magic numbers).
2. Run dry-run atomic build (`dry: true`) via `bridge_claim(action='acquire', mode='write', owner='stays-3d', wait_s=300)` against pid `57064` to verify `audit_definition` (`ok == true`, `0` non-manifold, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges) and `find_bbox_overlaps` (`0.0 mm3` collisions) before committing.
3. Commit all Casement Stay `30_NNNN` definitions and populate `VG03__Showcase__CasementStays` in one atomic batch, immediately release `bridge_claim`, capture orthographic + isometric QA views, and hand off to MANAGER for A/B visual review.
