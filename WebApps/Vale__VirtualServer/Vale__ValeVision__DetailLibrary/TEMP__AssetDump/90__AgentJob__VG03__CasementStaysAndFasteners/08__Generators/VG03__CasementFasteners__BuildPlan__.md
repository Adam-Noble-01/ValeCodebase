# VG03 Casement Fasteners: 3D Solid Modelling Architecture & Build Plan

- **Document**: `VG03__CasementFasteners__BuildPlan__.md`
- **Author**: `WORKER__CasementFasteners__3dModeller`
- **Date**: `01-Dec-2026`
- **Phase**: Wave 1 (M1 Offline Prep - Zero Live SketchUp Writes)
- **Scope Ownership**: Casement Fastener `30_NNNN` definitions (exact IDs to be assigned by MANAGER in MasterSetOut v1.0) and showcase group `VG03__Showcase__CasementFasteners` (`Y = -4300..-4600`, `X = 0..1500`, `Z = 100` datum).
- **Reference Sources Reviewed**:
  - `CAD__CasementStaysAndFasterners.dxf` (Top cluster, entities `#2..#16`, verified 1:1 mm scale via 10" = 254.00 mm stay dimension)
  - `01__ReferenceFiles/DXF__Overview__.png`
  - `01__ReferenceFiles/IdeaSpace_Photos/IMG_63e85be1__Image__.png` (Photo 4, closed fastener engaged with keep)
  - `01__ReferenceFiles/IdeaSpace_Photos/IMG_bc6def51__Image__.png` (Photo 8, open fastener showing pivot boss, dual slots, front locking bore, and perpendicular jamb-mounted hook/wedge keep plate)
  - `01__ReferenceFiles/IdeaSpace_Photos/IMG_93c12aa5__Image__.png` (Photo 3) and `IMG_f0c760e2__Image__.png` (Photo 6)
  - `90__AgentJob__VG03__HingesAndWindow/08__Generators/vg03_su_common.rb` and `vg03_casement_hinge_gen.rb`
  - `90__AgentJob__VG03__HingesAndWindow/03__Specs/VG03__MasterSetOut__v3.0__.json` (for Vale casement window frame/stile depth step and existing `30_1003` placeholder bounds)

---

## 1. Key Findings: CAD DXF vs Reference Photos 4 & 8

Inspecting the CAD DXF top cluster (`04__Captures/M1__DXF__FastenerCluster__Annotated__.png`) side by side with zoomed crops of Photo 4 and Photo 8 (`04__Captures/M1__Zoom__Photo4__PivotAndKeepEngaged__.png`, `04__Captures/M1__Zoom__Photo8__PivotAndSlots__.png`, `04__Captures/M1__Crop__Photo8__HookKeepDetail__.png`) revealed four critical engineering details that MasterSetOut v1.0 must freeze before Phase 2 generation:

1. **Symmetrical Three-Zone Stepped Backplate (100% Match Between CAD & Photos)**:
   - DXF overall backplate envelope (`#3`, `#4`): `17.54 mm` wide (`X = 551.353..568.897`) x `53.00 mm` tall (`Y = 517.034..570.034`).
   - Exact vertical symmetry across three bands:
     - Top flat screw tab (`Y = 554.207..570.034`): `15.83 mm` tall, containing top countersunk screw hole `#6` at centre `(560.125, 562.911)`, diameter `7.00 mm` (`7.12 mm` down from top edge).
     - Central raised pivot saddle surround (`Y = 532.861..554.207`): `21.35 mm` tall, bounded cleanly by horizontal step line `#5` at top and step lines `#14/#15` at bottom.
     - Bottom flat screw tab (`Y = 517.034..532.861`): `15.83 mm` tall (matching top tab to `0.000 mm`), carrying the symmetrical lower countersunk screw (`7.12 mm` up from bottom edge, concealed behind the closed handle shank in Front view and visible tucked behind the handle in Photo 4).

2. **Handedness (Strictly Handed, Non-Reversible Curve)**:
   - Because the curved spoon/pear-drop handle sweeps asymmetrically to one side (away from the frame jamb, over the sash glass) and the catch detail faces the opposite side (toward the frame jamb), the fastener is **strictly handed (LH vs RH)**, whereas the separate Hook/Wedge Keep Plate is **vertically symmetrical and non-handed**.
   - **CAD DXF hand**: Handle sweeps **Right** (`+62.27 mm` from knuckle left edge, `+55.21 mm` from backplate centreline); flared latch tongue (`#12/#13`) projects **Left** (`-10.13 mm` from knuckle left edge, `-8.42 mm` past backplate left edge). Fits a **Left opening stile** (jamb on Left, glass on Right when viewed facing the fastener).
   - **Photos 4 & 8 hand**: Exact mirror opposite. Mounted on the **Right opening stile** of a Left-hung casement (viewed from inside the room: glass on Left, frame jamb on Right); handle sweeps **Left**; Hook/Wedge Keep Plate sits on the **Right jamb**.
   - **Generator readiness**: Our generator will parameterise `hand: :right_sweep | :left_sweep` (mirroring cleanly via mathematical X sign inversion with outward face winding preserved, never negative SketchUp scale transforms!) so both LH and RH variants can be built natively with identical precision.

3. **CAD Traditional Spoon Pattern vs Showroom Photo 4 & 8 Locking Night-Vent Variant**:
   - **CAD DXF top cluster** depicts a **Traditional Pear-Drop / Curved Spoon Casement Fastener**:
     - Rectangular clevis/knuckle pivot head (`#7`: `14.18 mm` W x `18.08 mm` H) housing a symmetric central clevis lug (`#8, #9, #10, #16`: `6.49 mm` wide, `3.85 mm` cheek on each side).
     - Integral sideways flared latch tongue / wedge spur (`#12, #13`: projecting `10.13 mm` Left from `#7`, `11.31 mm` tall at outer tip, pinched to `8.1 mm` waist).
     - Lush pear-drop curved spoon handle (`#11 SPLINE`: dropping `72.47 mm` below knuckle, sweeping `62.27 mm` sideways, waist `8.36 mm`, flaring to `17.41 mm` wide rounded teardrop tip).
     - Overall envelope in DXF: `72.40 mm` W x `109.64 mm` H.
     - No separate keep plate is drawn in the DXF.
   - **Photos 4 & 8** show a **Vale Showroom Polished Chrome Locking Night-Vent Wedge Fastener**:
     - Same three-zone stepped backplate with top visible slotted CSK screw and concealed lower screw.
     - Cylindrical front-to-back swivel spindle/boss at top of handle with a front circular countersunk Allen grub-screw locking bore.
     - Upper handle neck features **two vertical through-mortise slots** (rear = fully closed tight-pull, front = night-vent ajar) that receive the projecting wedge tongue of the keep plate.
     - Slimmer curved spoon/lever grip curving ergonomically forward into the room for finger clearance.
     - **Separate Hook / Wedge Keep Plate** mounted perpendicularly on the **inner reveal face of the frame jamb / internal staff bead** (confirming `VG03__MasterSetOut__v3.0__.json`: casement interior face is at `D = 65.0 mm`, internal staff bead projects `25 mm` inward across `D = 67..92 mm`, frame back face at `D = 94.0 mm`). Keep plate (`~15 mm` W x `~52 mm` H x `3.5 mm` thick, 2 CSK slotted screw holes) carries a central tapered wedge tongue projecting horizontally across the `3.0 mm` stile gap straight into the fastener handle slot.

4. **Local Coordinate System & Depth Sign Convention**:
   - Existing Detail Library placeholder `30_1003` (`Handle__BrassCasementFastener`) uses `Y = 0..+32 mm` (projecting toward `+Y`, matching interior room side of `21_1001` where exterior = `-Y` Front and interior = `+Y` Back).
   - Surveyed hinges (`30_1002`, `30_1012`) use front CSK faces facing `-Y` (Front) and flat back mounting faces at `+Y`.
   - **Generator strategy**: Build using a clean local datum `(0, 0, 0)` at the **backplate centreline (`X = 0`), flat timber mounting plane (`Y = 0`), and pivot axis height (`Z = 0`, mid-height of backplate)**, with a single spec-driven `projection_axis_sign` (`-1.0` for Front `-Y` showcase/standard product orientation, or `+1.0` for `+Y` interior-mounted `30_1003` compatibility) so MasterSetOut v1.0 can freeze the exact datum with zero code rework.

---

## 2. Manifold Solid Sub-Group Decomposition (Zero-Collision Architecture)

Every `30_NNNN` Casement Fastener ComponentDefinition will consist of 100% manifold solid sub-groups (plus hidden `00__OriginPoint` at `(0,0,0)` and optional `ROT001__HandlePivot` axis guide if kinematics are included in MasterSetOut v1.0). Every moving mechanical interface incorporates a real `0.15 mm` clearance so volumetric inter-part collision is strictly `0.0 mm3`.

### 2.1 Fastener Body Assembly (Mounted on Casement Opening Stile)

| Order | Sub-Group Name | Geometry & Engineering Detail | Clearance / Mating Contract |
| :--- | :--- | :--- | :--- |
| 1 | `00__OriginPoint` | Hidden 3-axis 5 mm crosshair helper group at `(0, 0, 0)` | Standard VG03 datum |
| 2 | `SUB__Backplate` | Symmetrical 3-zone stepped plate (`17.54 x 53.00 mm`), `3.5 mm` base tab thickness with `0.5 mm` front perimeter chamfer, `6.0 mm` raised central pivot saddle (`21.35 mm` tall), and **2 true 90-deg analytical CSK screw holes** (`D = 7.0 mm` CSK cone, `D = 3.6 mm` through-bore, top visible + bottom symmetrical concealed). Built at 10x scale using the proven `vg03_casement_hinge_gen.rb` analytical CSK method. | Flat timber back sits flush at `Y = 0.0 mm`. Central raised saddle front face at `|Y| = 6.0 mm`. |
| 3 | `SUB__PivotBossAndPin` | Turned cylindrical pivot collar/spindle + washer ring (`add_revolved_solid` at 10x scale, 24 radial segments = 15 deg < 22.5 deg), plus central clevis lug (`6.49 mm` wide matching DXF `#8..#16`) when built in CAD Clevis mode. | Seated flush against `SUB__Backplate` at `|Y| = 6.0 mm`; `0.15 mm` axial & radial running clearance to handle head (`0.0 mm3` overlap). |
| 4 | `SUB__HandleHead` | Upper pivot head (`14.18 x 18.08 mm` matching DXF `#7`), rounded top shoulder (`R = 7.09 mm` or softly chamfered top block matching DXF/Photo), clean mating base at `Z = -10.673 mm`. Supports two spec-driven modes via MasterSetOut v1.0: **(a) CAD Traditional Clevis/Knuckle Head** (forked cheeks `3.85 mm` each clearing central lug by `0.15 mm`), or **(b) Photo 4/8 Locking Night-Vent Block** (front countersunk `D = 5.5 mm` locking grub-screw bore + dual vertical mortise wedge slots cut analytically with clean through-walls). | Runs proud of `SUB__PivotBossAndPin` by `0.15 mm`. Zero overlap with backplate or pin. |
| 5 | `SUB__HandleSpoonGrip` | Sculpted 3D curved pear-drop / spoon lever matching DXF `#11 SPLINE` in Front elevation to `< 0.05 mm`, arching forward into the room to ergonomic finger clearance (`~32-36 mm` peak projection), tapering smoothly into an ellipsoidal spoon dome tip. | Planar top cap mates cleanly at `Z = -10.673 mm` against `SUB__HandleHead` (`0.0 mm3` intersection) with matched width/depth cross-section. |
| 6 | `SUB__LatchTongue` *(CAD Traditional mode)* | Flared sideways catch tongue matching DXF splines `#12` & `#13` (`10.13 mm` sideways projection, `11.31 mm` outer flare height, pinched waist `8.1 mm`), lofted with smooth rounded-bar cross-sections (`4.5-5.5 mm` depth). | Mates cleanly at `|X| = 7.065 mm` against the jamb-facing flank of `SUB__HandleHead` (`0.0 mm3` overlap). |

*(Optional if MasterSetOut includes visible slotted wood screws or keeps holes open like the VG03 hinges: by default we leave CSK holes cleanly open to match `30_1002` / `30_1012` VG03 hinge standard, with an optional boolean flag if screws are requested.)*

### 2.2 Separate Hook / Wedge Keep Plate (Jamb-Mounted Companion)

Can be emitted both as an **independent `30_NNNN` product definition** (if assigned its own ID in MasterSetOut v1.0) AND positioned in **engaged closed alignment** (with `0.20 mm` mechanical clearance) inside the fastener assembly / showcase display:

| Order | Sub-Group Name | Geometry & Engineering Detail | Clearance / Mating Contract |
| :--- | :--- | :--- | :--- |
| 1 | `SUB__KeepBackplate` | Symmetrical vertical rectangular plate (nominal `15.0 x 52.0 x 3.5 mm`, exact dims from MasterSetOut v1.0), `0.5 mm` front perimeter chamfer, **2 true 90-deg analytical CSK screw holes** (`D = 7.0 mm` CSK, `D = 3.6 mm` bore) symmetric top and bottom. | Flat mounting back flush against jamb timber plane (perpendicular inner jamb reveal for Photo 8 wedge keep, or parallel front jamb face for traditional surface hook plate - driven by MasterSetOut `keep_mount_mode`). |
| 2 | `SUB__KeepWedgeHook` | Integral cast tapered wedge/hook lug projecting cleanly from the centre of `SUB__KeepBackplate`: **(a) Photo 8 Jamb-Reveal Wedge Lug** (tapered rounded-trapezoid fin projecting `15-17 mm` perpendicular to keep plate, tapering from `12.5 mm` root height to `9.0 mm` rounded nose, `4.5 mm` thick), or **(b) Traditional Surface-Mounted Ramp Hook Catch** (L-profile ramped hook pocket clearing the `#12/#13` latch tongue by `0.20 mm`). | Mates cleanly on `SUB__KeepBackplate` front plane (`0.0 mm3` overlap); maintains `>= 0.20 mm` clearance inside fastener mortise slot / behind latch tongue in closed pose. |

---

## 3. Sculptural 3D Handle Lofting Strategy (Offline Math-Verified)

To guarantee both **sub-millimetre CAD DXF silhouette fidelity** and **true-to-photo 3D ergonomic sculptural smoothness** with **0 hard curved edges** and **100% manifoldness**, `vg03_casement_fasteners_gen.rb` will implement a dedicated analytical loft builder (`add_sculpted_spoon_handle_loft`):

1. **Exact DXF Spine & Silhouette Pairing**:
   - Load flattened boundary points of DXF `#11 SPLINE` from the MasterSetOut/DXF extract JSON (zero hardcoded magic vertices).
   - Split cleanly at the geometric nose apex (`max |X|` tangent tip, `(+55.208, -76.383)` in local coordinates) into matched outer edge `L(u)` and inner edge `R(u)`.
   - Sample `29` stations along `u in [0.00, 1.00]`: uniform `0.04` spacing along the shank (`0.00..0.92`) plus smooth cosine-spaced dome stations (`0.94, 0.96, 0.976, 0.988, 1.00`) closing cleanly to a single pole apex vertex.
   - At each station `u`, exact silhouette midpoint `C(u) = 0.5 * (L(u) + R(u))`, half-width `a(u) = 0.5 * |R(u) - L(u)|`, and unit in-plane lateral axis `e_u(u) = (R(u) - L(u)) / |R(u) - L(u)|`.

2. **Uniform-Normal-Angle Elliptical Cross-Sections (Zero Hard Curved Edges)**:
   - Standard uniform-angle sampling on an oval cross-section (`a/b ~ 2.0` at the spoon belly) concentrates dihedral angles up to `33 deg` along the flanks, triggering unwanted hard edges under the `22.5 deg` smoothing rule.
   - Instead, we sample each cross-section ring (`n_ring = 20`) by **uniform outward normal angle** `phi_k = 2*pi*k / n_ring`:
     `theta_k = atan2(b(u) * sin(phi_k), a(u) * cos(phi_k))`
     `P(u, k) = C(u) + a(u)*cos(theta_k)*e_u(u) + (Y_mid(u) + b(u)*sin(theta_k))*y_hat`
   - **Guaranteed silhouette accuracy**: At `k = 0` (`phi = 0`) and `k = n_ring / 2` (`phi = pi`), `P(u, k)` hits `R(u)` and `L(u)` **exactly (`0.00 mm` X-Z projection error)**, and never protrudes outside `[L(u), R(u)]`.
   - **Ergonomic 3D Y-depth arch**: `Y_mid(u)` emerges smoothly from the pivot centre depth (`~15.5 mm`), arches gently outward into the room to peak finger clearance (`~33-36 mm` around `u = 0.65`, matching Photos 4 & 8), and eases gently by `2-3 mm` toward the rounded tip.
   - **Ellipsoidal dome closure**: Past the spoon belly peak (`u = 0.84`, full width `15.76-17.41 mm`), thickness `b(u)` tapers proportionally with `a(u) / a_peak` down to `0` at the single nose pole.
   - **Offline Python topology verification result**:
     - `V = 562, E = 1680, F = 1120`, Euler characteristic `V - E + F = 2` (100% closed manifold).
     - `0` non-manifold edges, `0` flipped faces, positive outward volume `~6,680 mm3`.
     - **Edges > 22.5 deg across entire curved handle surface: `0` (ZERO)!**

3. **SketchUp 2027 Construction Safeguards**:
   - **Triangulated loft bands**: Every curved ring-to-ring quad is split consistently into two planar triangles so SketchUp `entities.add_face` never drops a non-planar curved quad.
   - **10x Build-and-Scale**: Entire solid constructed at `10.0x` scale and scaled down `0.1x` around `(0, 0, 0)` before `cleanup_and_smooth_edges!` and `verify_solid_group!`, preventing `0.0254 mm` vertex collapse near the nose dome.
   - **Minimum segment clamp**: Last pre-pole ring chosen so chord lengths respect the `0.2 mm` minimum curve segment rule at 1x scale.

---

## 4. Shared Helper Boundary (Zero Conflict With Stays Worker)

`WORKER__CasementStays__3dModeller` owns drafting `08__Generators/vg03_hw_common.rb`. To ensure **zero file-edit conflicts**:

1. **Expected from `vg03_hw_common.rb`** (inherited directly from `vg03_su_common.rb` pattern):
   - `mm`, `to_mm`, `pt_mm`, `vec_mm`, `load_json`
   - `ensure_definition`, `run_atomic`
   - `ensure_material`, `ensure_default_edge_mat` (DataLib v1.15.0 `MAT###` / `MTE102__LineColour__SoftBlack__L20`)
   - `add_origin_marker`, `add_rot_axis_group`, `stamp_detail_attributes`
   - `paint_face`, `add_oriented_face`, `cleanup_and_smooth_edges!`, `verify_solid_group!`, `audit_definition`
   - `add_extruded_solid`, `add_box_solid`, `add_revolved_solid`
2. **Kept self-contained inside `08__Generators/vg03_casement_fasteners_gen.rb`**:
   - `build_stepped_csk_plate_solid` (analytical chamfered 3-zone stepped plate with true 90-deg CSK holes, 10x scaled)
   - `build_slotted_handle_head_solid` (analytical locking/night-vent dual-mortise head or traditional clevis head)
   - `build_sculpted_spoon_handle_loft` (uniform-normal-angle elliptical multi-station loft + dome cap)
   - `build_flared_latch_tongue_loft` (exact `#12/#13` spline lofted catch spur)
   - `build_hook_keep_assembly` (analytical jamb-reveal wedge keep and/or traditional surface hook keep)
   - Showcase builder `build_casement_fasteners_showcase` placing all generated definitions cleanly inside `VG03__Showcase__CasementFasteners` at `Y = -4300..-4600, X = 0..1500, Z = 100`.

---

## 5. Quality Verification & Showcase Plan (Phase 2 After GO)

1. **Bridge Lock Discipline**: Every live SketchUp write wrapped in `bridge_claim(action='acquire', mode='write', owner='fasteners-3d', wait_s=300)` and released immediately after each atomic batch; `active_path` left empty; `0` root leaks.
2. **Automated Pre-Handover Audit**:
   - `audit_definition` returns `ok: true` (`has_origin_marker: true`, `non_manifold_groups: []`, `unpainted_faces: 0`, `unpainted_edges: 0`, `coplanar_splits: 0`, `hard_curved_edges: 0`).
   - Pairwise solid intersection check across every sibling sub-group inside each definition confirms `0.0 mm3` collision.
   - `edge_colour_audit` and `topology_audit` confirm 100% `MTE102__LineColour__SoftBlack__L20` edges and 100% DataLib `MAT###` front + back faces.
   - Multi-angle captures (Front, Back, Left, Right, Top, Close-up Isometric) saved to `04__Captures/` and visually checked against both `DXF__Overview__.png` and Photos 4 & 8.
3. **Showcase Layout (`VG03__Showcase__CasementFasteners`, `Y = -4300..-4600`, `X = 0..1500`, `Z = 100`)**:
   - Display assigned `30_NNNN` fastener definitions (plus LH/RH pairs, engaged closed + open poses, and Vale finishes such as Brass `MAT612`, Bronze `MAT613`, Satin Nickel `MAT614`, Polished Chrome `MAT615`) neatly spaced along `X = 100..1400` at `Z = 100` datum.

---

## 6. Open Dimensions & Decisions Needed From MasterSetOut v1.0 Before GO

Before starting Phase 2 live generation, we need MasterSetOut v1.0 to freeze:

1. **Assigned `30_NNNN` Vale IDs, Slugs (`<= 24 chars` rule check), and Finish Matrix**: Exact list of definitions to build (e.g., upgrading `30_1003` + any new `30_NNNN` IDs for LH/RH variants, Locking Night-Vent vs Traditional Spoon, and standalone Hook/Wedge Keep Plate).
2. **Primary Mechanical Style Resolution (CAD Traditional vs Photo 4/8 Locking Night-Vent vs Both)**:
   - Should the primary fastener follow the **exact CAD DXF silhouette** (wider pear-drop spoon + clevis knuckle `#7..#16` + integral left catch tongue `#12/#13`) paired with a matching Hook Keep Plate?
   - Or should it incorporate the **Photo 4/8 locking features** (front circular grub-screw bore + dual vertical night-vent mortise slots + perpendicular jamb-reveal tapered wedge keep plate), OR produce both?
3. **Out-of-Plane Depth Dimensions (`Y` Projection, Not Shown in 2D DXF)**:
   - Backplate base tab thickness (`3.5 mm` proposed) and central raised pivot saddle depth (`6.0 mm` proposed).
   - Pivot boss/collar projection and handle head overall depth (`~20-24 mm` proposed from timber face).
   - Handle grip ergonomic peak projection into room (`~33-36 mm` proposed) and handle grip front-back thickness (`~8.0-10.5 mm` proposed).
4. **Hook / Wedge Keep Plate Dimensions & Mounting Plane**:
   - Exact keep backplate W x H x T (e.g. `15.0 x 52.0 x 3.5 mm`, 2x `D = 7.0 mm` CSK holes, hole vertical pitch e.g. `36-38 mm`).
   - Exact wedge/hook lug projection (`~15-17 mm`), root height (`~12.5 mm`), nose height (`~9.0 mm`), and thickness (`~4.5 mm`).
   - Mounting orientation relative to fastener (perpendicular jamb reveal at `90 deg` matching Photo 8 & `21_1001` staff bead, vs coplanar surface-mounted hook plate).
5. **Local Datum Orientation**:
   - Confirm whether `00__OriginPoint (0, 0, 0)` sits at backplate centreline & pivot mid-height (`Z = 0`), and whether local handle projection points along **`-Y` (Front)** or **`+Y` (Interior room side, matching existing `30_1003` / `21_1001`)**.
6. **Handedness Naming Convention**:
   - Confirm Vale's official LH vs RH label mapping (e.g. whether DXF right-sweeping handle = `LH` or `RH`, and Photo 4/8 left-sweeping handle = opposite).
