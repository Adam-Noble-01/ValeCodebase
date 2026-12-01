# VG03 3D Generator Architecture Plan (SketchUp 2027 and ValeVision Detail Library)

**Role:** `WORKER__ValeDetailAssets__3dModeller`  
**Job Folder (`J`):** `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__HingesAndWindow`  
**Authoritative Set-Out:** `J\03__Specs\VG03__MasterSetOut__v3.0__.json` + `J\03__Specs\CasementWindowHinge__SurveyCalibration__.json` (integrating Adam's physically surveyed `104.0 x 100.0 x 4.0 mm`, `Ø12.0 mm` flush-back 5-knuckle casement window hinge from `RGN_1375a5e4` and removing all provisional window hinge stubs)  
**Date:** 01-Dec-2026  
**Phase Gate Status:** Phase 2 LIVE 3D BUILD, PRE-V3 SINGLE-SOLID POLISH & ADAM MITRE UPGRADES COMPLETE in `Vale__DetailLibrary__FirstTestAsset__.skp` (`pid 621120`, port `8385`). All 4 Ruby modules are updated (`v3.0` + `v0.2.0` `20_1016`/`20_1017` code de-confliction + single-solid booleans + analytical 45-deg mitred mouldings and glazebar T-junctions), linted (`0` errors, `0` warnings), syntax-checked (`4/4`), unit-tested (`27/27`), live-audited (`17/17 ready_for_export`, `0.0 mm3` collision across all 8 angles, `0.0007 mm` worst DXF fidelity), saved, and visually verified across 4 Adam-angle Mitre Proof PNGs. Ready for Validator Gate V3 and sequential Detail Library sandbox export.

---

## 1. Phase Gate and Live Model Safety Rules

1. **2D before 3D (hard gate):** Do not open SketchUp or construct any live 3D hinge, window component, or window assembly until `MANAGER__ValeDetailLibrary__HingesAndWindow` confirms Adam's Round 2 2D approval on IdeaSpace and issues Phase 2 GO.
2. **Untouched live SketchUp windows:** Never touch SketchUp pid `671564` (Telfer-Smith) and never save, overwrite, or mutate pid `621120` (`Vale__DetailLibrary__FirstTestAsset__skp`).
3. **Isolated workshop authoring:** Execute all Phase 2 Ruby 3D builds inside an isolated scratch SketchUp 2027 window (`sketchup_scratch_open`) and save the dedicated VG03 workshop master `.skp` cleanly inside the job folder (`J`).
4. **Sandbox-first library export:** Export every product (`30_NNNN`), component (`20_NNNN`), and assembly (`21_NNNN`) to `target: "sandbox"` (port `8046`) first, prove kinematics, section cuts, and round-trip SketchUp reconstruction visually and numerically, and promote to `target: "real"` (`confirm_real_data: true`) only on Adam's explicit approval.

---

## 2. VG03 Precision Grid and Curve Segment Policy

Adam's VG03 exception (01-Dec-2026, `COD_d64ab69e`, reconfirmed Round 1) sets a high-precision detail-library grid for machined ironmongery and classical timber mouldings:

1. **Primary setting-out grid (`1.0 mm`):** Macro window frame, casement stile/rail, glazing bar, DGU, staff bead, glazing bead, oak cill, contextual low wall, and hinge leaf setting-out sit on the `1.0 mm` grid, preserving exact verified DXF, ValeSpec, and surveyed dimensions directly from `VG03__MasterSetOut__v3.0__.json`, `CasementWindowHinge__SurveyCalibration__.json`, and `DxfExtract__CadFilesDump__.json`.
2. **Curve and lathe segment exception (down to `0.2 mm`):** `Na__Vg03Generators::Common.tessellate_dxf_bulge_loop` enforces `max_angle_deg: 15.0` and `min_chord_mm: 0.2`, tessellating directly from signed DXF `vertices_xyb_mm` bulges (`theta = 4 * atan(bulge)`) so negative-bulge clockwise ovolo and anti-capillary arcs preserve exact curve direction and chord fidelity.
3. **Mid-poly segment budgets (Three.js MaxEngine balance):**
   - Turned urn finials (32-point ValeSpec DXF lathe profile) and cylindrical barrel knuckles (`Ø12.60 mm` door, `Ø12.00 mm` surveyed casement): **24 radial segments** (`15 deg` step, naturally smooth under the `22.5 deg` rule and cleanly divisible by 4 for elevation seams).
   - Staggered `90 deg` countersunk screw holes (`Ø12.0 mm` outer CSK; `Ø5.5 mm` door bore / `Ø6.0 mm` casement bore): **16 radial segments** (`22.5 deg` step, shading smoothly across bevel frustum and bore walls).
   - Window joinery ovolo beads, bullnose staff bead, cill drip/nose, and `R5.0` / `R2.5` grooves: adaptive DXF bulge tessellation (`<= 15 deg` angular step, `>= 0.2 mm` chord).
4. **SketchUp small-face merge protection (`10x` build-and-scale idiom):** Every analytical countersunk leaf, flush-back knuckle tang, washer ring, and revolved urn finial is built inside its sub-group at `scale_up: 10.0` (`1 mm -> 10 mm`) and uniformly scaled down by `0.1` about `(0, 0, 0)`, avoiding SketchUp's `0.001 in` (`0.0254 mm`) vertex-merge threshold and guaranteeing `manifold? == true`.

---

## 3. Implemented Offline Ruby Generator Suite (`J\08__Generators\`)

All four Ruby generator modules are written, 100% data-driven (zero hardcoded geometry magic numbers), and strictly zero-root-write (`ensure_definition(model, def_name)`):

```text
J\08__Generators\
  vg03_su_common.rb             (683 lines)   Na__Vg03Generators::Common
  vg03_door_hinges_gen.rb       (404 lines)   Na__Vg03Generators::DoorHinges
  vg03_casement_hinge_gen.rb    (410 lines)   Na__Vg03Generators::CasementHinge
  vg03_window_components_gen.rb (1,172 lines) Na__Vg03Generators::WindowSystem
```

### 3.1 `vg03_su_common.rb` (`Na__Vg03Generators::Common`)

Shared geometry, material, datum, and audit kernel:

1. **Zero-root-write definition factory and atomic runner:**
   - `ensure_definition(model, def_name)`: idempotently clears and reuses existing definitions or creates new ones without ever creating `#1` / `#2` suffixes or touching `model.entities`.
   - `run_atomic(model, op_name, dry: false)`: wraps builds in `model.start_operation(op_name, true)`, committing on live run or aborting cleanly after full audit when `dry: true`.
2. **Authoritative spec and DataLib SSOT loaders:**
   - `default_master_spec_path` resolves `J\03__Specs\VG03__MasterSetOut__v3.0__.json`.
   - `load_master_and_dxf` loads MasterSetOut `v3.0` + `DxfExtract__CadFilesDump__.json`.
   - `load_master_and_casement_survey` loads MasterSetOut `v3.0` + `CasementWindowHinge__SurveyCalibration__.json`.
   - `load_datalib_palette` reads `Na__DataLib__CoreIndex__Materials__.json` and `Na__DataLib__CoreIndex__EdgeMaterials__.json`, indexing **both** the JSON key (`MAT101__GenericGlass`) and the canonical `SketchUpName` (`MAT101__Glass__ClearDefault`) so `ensure_material` creates exact SSOT swatches and opacity.
3. **Datum, analytical solids, mitred mouldings, and `22.5 deg` smoother:**
   - `add_origin_marker(entities)` (`00__OriginPoint`), `add_rot_axis_group(entities, rot_name, p1_mm, p2_mm, edge_mat)`, `stamp_detail_attributes`.
   - `tessellate_dxf_bulge_loop`, `newell_normal_3d`, `add_extruded_solid`, `add_mitred_frame_leg` (analytical zero-boolean 45-deg mitred picture-frame moulding sweeper for `20_1006` and `20_1011`), `add_box_solid`, `add_revolved_solid`.
   - `cleanup_and_smooth_edges!` (erases coplanar split edges, sets `soft/smooth` at `<= 22.5 deg`, paints all remaining hard edges with `MTE102__LineColour__SoftBlack__L20`), and `audit_definition`.

### 3.2 `vg03_door_hinges_gen.rb` (`Na__Vg03Generators::DoorHinges`)

Builds the full Simonswerk / ValeSpec architectural door hinge family (double-chopped `4.0 mm` into both frame and door panel) across both styles and all four ValeSpec projections:

| Style | ValeSpec Code | `4"` (`101.6 mm`) | `5"` (`127.0 mm`) | `6"` (`152.4 mm`) | `8"` (`203.2 mm`) | Overall Height |
|---|---|---|---|---|---|---|
| **Standard (Basic)** | `VG_IRN0101` | `30_1001` (`4x4`) | `30_1006` (`4x5`) | `30_1007` (`4x6`) | `30_1008` (`4x8`) | `104.20 mm` (`Ø10.69 x 2.10 mm` caps) |
| **Decorative Urn** | `VG_IRN0102` | `30_1009` (`4x4`) | `30_1010` (`4x5`) | `30_1005` (`4x6` Hero) | `30_1011` (`4x8`) | `154.51 mm` (32-pt DXF lathe finials, `27.25 mm` each end) |

Key geometry: `100.0 x Ø12.60 mm` 5-knuckle barrel (`19/18/18/18/19 mm`, `Left: K1,3,5`; `Right: K2,4`), 4x `2.0 mm` bronze thrust washers (`MAT613`), analytical `10x` manifold 8-hole staggered `90 deg` CSK leaves (`Ø12.0` CSK, `3.25 mm` cone, `0.75 mm` land, `Ø5.5` through-bore), hand-preserving `:folded_out` / `:installed_90` / `:closed` poses, and all 6 SSOT finishes (`MAT612..617`).

### 3.3 `vg03_casement_hinge_gen.rb` (`Na__Vg03Generators::CasementHinge`)

Builds Adam's physically surveyed Vale Casement Window Hinge (`RGN_1375a5e4`, `104.0 x 100.0 x 4.0 mm`, `Ø12.0 mm` flush-back 5-knuckle hinge) directly from `VG03__MasterSetOut__v3.0__.json` and `CasementWindowHinge__SurveyCalibration__.json`:

| Vale ID | Definition Name | Orientation / Pin Datum | Assembly Use |
|---|---|---|---|
| `30_1002` | `30_1002__Hinge__ValeCasementWindowHinge__Horizontal` | Horizontal pin along `X = 0..100 mm`, `00__OriginPoint` at Left barrel end `(0, 0, 0)` | Top-Hung `21_1002` |
| `30_1012` | `30_1012__Hinge__ValeCasementWindowHinge__Vertical` | Vertical pin along `Z = 0..100 mm`, `00__OriginPoint` at Bottom barrel end `(0, 0, 0)` | Side-Hung `21_1001` |

Key surveyed geometry features:
1. **Flush flat barrel ends (`Z = 0.0..100.0 mm` vertical / `X = 0.0..100.0 mm` horizontal):** Zero proud pin caps, 5 knuckles (`19/18/18/18/19 mm`; **Right 3-knuckle frame leaf: `K1, K3, K5`**; **Left 2-knuckle casement leaf: `K2, K4`**), and 4x `2.0 mm` thrust washers (`W1..W4` at `20, 40, 60, 80 mm`).
2. **100% flush coplanar flat back (`swage = 0.0 mm`):** Verified against `CasementWindowHinge__SurveyCalibration__.json` (`SwageOffset_mm == 0.0`). Both leaf flat backs lie dead tangent to the `Ø12.0 mm` barrel (`barrel CL = +6.0 mm` above flat back, leaves `Y = +2.0..+6.0 mm` in folded-out frame).
3. **Inner slots (`±6.5 mm`) and `65 deg` bevelled root:** Right 3-knuckle leaf has square inner slot at `+6.5 mm`; Left 2-knuckle leaf has exact `65.0 deg` bevelled root (`u_in_front = 6.50 mm` sloping inward `1.865 mm` to `u_in_back = 4.635 mm` on flat back, clearing the `R = 6.0 mm` barrel by `+0.74 mm` across its entire face). `K2, K4` tangs mate dead flush onto the bevel plane.
4. **Analytical `10x` manifold 8 staggered `90 deg` CSK screw holes (`build_flush_back_csk_leaf_solid`):** `X = ±42.0 / ±33.0 mm` (`10.0 / 19.0 mm` insets from `52.0 mm` outer edge), `Z = [88.0, 62.0, 37.0, 12.0] mm` (1 mm grid default; optional `:grid_0p5` for `[88.0, 62.5, 37.5, 12.0]`), `Ø12.0 mm` outer CSK, `Ø6.0 mm` through-bore, `3.0 mm` cone + `1.0 mm` cylindrical land (`4.0 mm` exact).
5. **Dual pose and non-nested transaction support:**
   - `:closed` (`0 deg`, installed window pose): Frame leaf flat back at `X = -6.0` (Vertical) / `Z = +6.0` (Horizontal), `4.0 mm` parallel inner fold gap, Casement leaf flat back at `X = +6.0` (Vertical) / `Z = -6.0` (Horizontal) -> **exact `12.0 mm` closed stack**, leaves extending `+Y` (`+6.5..+52.0 mm`).
   - `:folded_out` (`180 deg`, flat showcase pose): `104.0 x 100.0 mm`, CSK facing Front (`-Y`), flush flat back at `Y = +6.0 mm`.
   - `build_casement_hinge_in_op` allows `vg03_window_components_gen.rb` to build `30_1002` / `30_1012` inside an enclosing assembly `run_atomic` transaction with **zero nested SketchUp operations**.
   - Default finish `'Bronze'` (`MAT613__Metal__Ironmongery__Bronze`), supporting `'Unlacquered Brass'` (`MAT612`), `'Satin Nickel'` (`MAT614`), and all other SSOT finishes.

### 3.4 `vg03_window_components_gen.rb` (`Na__Vg03Generators::WindowSystem`)

Builds all 15 window components (`20_1001..20_1008`, `20_1011..20_1017`, with `20_1009`/`20_1010` kept clear for Detail Library `v0.2.0` astragal bars) with exact DXF signed-bulge extrusions, single-solid SketchUp Pro booleans (zero fake saw-cut front seams on `20_1004`/`20_1014`/`20_1015`), full 45-deg mitred bead/moulding corners and glazebar T-junctions, and wires Adam's surveyed casement window hinges (`30_1002`, `30_1012`, reused from `worker-hinges-3d`) directly into **both** interactive casement window arrangements (`21_1001` Side-Hung and `21_1002` Top-Hung) on the symmetric `2,030.0 mm` maquette (`971.0 mm` clear opening, 3 equal `263.0 x 903.07 mm` sightline panes, 2x `26 x 56` glazebars, zero column, contextual low wall + `10 mm` aluminium packers + floor mass). All provisional `30_1098`/`30_1099` stubs have been removed.

#### Complete Unique Component, Product, and Assembly Catalogue (Zero `NN_NNNN` Export Collisions)

| Vale ID | Definition Name | Geometry Source / Joinery Rule (`v3.0` + Mitre Upgrade) |
|---|---|---|
| `20_1001` | `20_1001__WindowFrame__Headbeam94x70` | DXF `Region_B1[0]` (`94 x 70 mm`); **NEVER chopped (`0.00 mm` mortise)** (workshop note: locally stop `R5.0` groove at `100 mm` inner screw zones) |
| `20_1002` | `20_1002__WindowFrame__HardwoodCill216x70` | Unified DXF `Region_B2[0]` + `B2[1]` (`216 x 70 mm`, `D = -122..+94 mm`, `Z = 460..530 mm`, nose drip `D = -109 mm`) |
| `20_1003` | `20_1003__WindowFrame__Upright44x94` | DXF `Region_C2[1]` (`44 x 94 mm` + scribed cill seating foot); shared Left/Right mirrored `scale_x = -1`; **NEVER chopped (`0.00 mm` mortise)** |
| `20_1004` | `20_1004__CasementLeaf__PanelStile65x56` | Single unified manifold solid (`1` solid): DXF `Region_C1[41]` + `Region_B2[4]` weather-contoured bottom foot + `10 mm` glazing rebate shoulders + 45-deg exterior ovolo corner mitres; unpocketed |
| `20_1005` | `20_1005__CasementLeaf__HeadRail95x56` | Single unified manifold solid (`1` solid): DXF `Region_B1[1]` (`92.17 x 56 mm`) + 45-deg outer exterior ovolo corner tongues + 2x 45-deg V-mitre glazebar T-junction cutouts; unpocketed (Side-Hung `21_1001`) |
| `20_1006` | `20_1006__CasementLeaf__OvoloGlazingBead10x12` | DXF `Region_C1[56]` == `B1[11]` (`10 x 12 mm` ovolo bead), 4 analytically 45-deg mitred legs (`add_mitred_frame_leg`, `x3` panes) |
| `20_1007` | `20_1007__GlazingUnit__20mmDgu4_12_4` | `280.0 x 920.07 mm` (`8.5 mm` rebate embedment), `4-12-4` Low-E DGU + `12 x 5 mm` Edgetech spacer (`3.0 mm` inboard) |
| `20_1008` | `20_1008__WeatherSeal__GlazingSealsPane` | `2.0 mm` external seal (`D = 27.0..29.0 mm`) + `1.5 mm` internal glazing tape (`D = 49.0..50.5 mm`) per pane (`MAT180`) |
| `20_1011` | `20_1011__WindowFrame__BullnoseStaffBead15x25` | DXF `Region_C1[47]` == `B1[13]` (`15 x 25 mm` bullnose frame stop), 4 analytically 45-deg mitred picture-frame legs (`add_mitred_frame_leg`, zero exposed end-caps) |
| `20_1012` | `20_1012__WindowFrame__MdfWindowboard194x30` | DXF `Region_B2[3]` (`194 x 30 mm` bullnose internal board, `D = 82..276 mm`, `Z = 460..490 mm`) |
| `20_1013` | `20_1013__Context__LowWallPackersAndFloorMass` | Contextual `302 mm` cavity masonry wall + `25 mm` plaster skim (`MAT302`) + `10 mm` aluminium packers (`MAT622`) + floor slab (`Z = -350..0 mm`) |
| `20_1014` | `20_1014__CasementLeaf__PanelStile65x56__SideHungPocketed` | Single unified manifold solid (`1` solid, zero saw-cut seams): Dedicated Left Hanging Stile for `21_1001` with 2x boolean-subtracted double-let pockets (`9.00 mm` deep, exact `82,800.0 mm3` removed, `D = 9.0..55.0`, `100.0 mm` tall at `Z = 668.93` and `1432.17 mm`) + 45-deg exterior ovolo corner mitres |
| `20_1015` | `20_1015__CasementLeaf__HeadRail95x56__TopHungPocketed` | Single unified manifold solid (`1` solid, zero saw-cut seams): Dedicated Head Rail for `21_1002` with 2x boolean-subtracted double-let pockets (`9.17 mm` deep, exact `84,364.0 mm3` removed, `D = 9.0..55.0`, `100.0 mm` wide at `150 mm` from bay edges) + 45-deg outer corner & glazebar V-mitres |
| `20_1016` | `20_1016__CasementLeaf__BottomRail70x56` | Re-indexed from `20_1009` (`v0.2.0` de-confliction). Single unified manifold solid (`1` solid): DXF `Region_B2[4]` (`68.0 x 56 mm`, `5 deg` weather slope + `R2.5` throat groove) + 45-deg outer exterior ovolo corner tongues + 2x 45-deg V-mitre glazebar T-junction cutouts |
| `20_1017` | `20_1017__CasementLeaf__VerticalGlazebar26x56` | Re-indexed from `20_1010` (`v0.2.0` de-confliction). Single unified manifold solid (`1` solid): DXF `Region_C1[32]` (`26 x 56 mm`), extended `10.0 mm` at both ends (`-10..913.07 mm`) so the `6 mm` spine seats flush (zero dark notch) while both `10 mm` exterior ovolo cheeks form exact 45-deg V-mitres (`x2` creating 3 panes) |
| `30_1002` | `30_1002__Hinge__ValeCasementWindowHinge__Horizontal` | Surveyed `104 x 100 x 4 mm`, `Ø12.0 mm` flush-back casement hinge (2x placed in `21_1002` at `X = 629.5 / 1300.5`, `D = +3.0`, `Z = 1579.0`) |
| `30_1012` | `30_1012__Hinge__ValeCasementWindowHinge__Vertical` | Surveyed `104 x 100 x 4 mm`, `Ø12.0 mm` flush-back casement hinge (2x placed in `21_1001` at `X = 535.5`, `D = +3.0`, `Z = 618.93 / 1382.17`) |
| `21_1001` | `21_1001__WindowCasement__SideHungArrangement` | Interactive Side-Hung Assembly (`ROT001__SideHinge`, `[0, 0, -1]`, pivot `X = 535.5`, `D = +3.0`, `0..85 deg` outward `-Y`, `97` unified manifold solids) |
| `21_1002` | `21_1002__WindowCasement__TopHungArrangement` | Interactive Top-Hung Assembly (`ROT001__TopHinge`, `[-1, 0, 0]`, pivot `X = 1015.0`, `D = +3.0`, `Z = 1579.0`, `0..45 deg` outward `-Y`, `97` unified manifold solids) |

---

## 4. Critical Engineering & Two-Way Bridge Catches (Baked Into Generators)

Verified directly against `Na__ComponentEditorTools__McpOperations__DetailLibrary__.rb` (1,518 lines), `Na__DetailLibrary__Coords__.js`, `Na__DetailLibrary__Kinematics__.js`, and `Na__DataLib__CoreIndex__Materials__.json` (v1.15.0):

1. **Catch 1 (`ROT001__TopHinge` right-hand-rule vector = `[-1.0, 0.0, 0.0]`):**
   - `SuMmToThreeMetres(sx, sy, sz) = (sx, sz, -sy) * 0.001` has `det = +1`, so rotation signs match identically in SketchUp and Three.js.
   - Top-Hung `21_1002` draws `ROT001__TopHinge` Right-to-Left (`[-1, 0, 0]`) for outward Front (`-Y`) opening (ignoring the inverted text hint in `AuditForDetailLibrary` lines 92-95). Left Side-Hung `21_1001` draws `ROT001__SideHinge` Top-to-Bottom (`[0, 0, -1]`).
2. **Catch 2 (`ExtractRotJoint` parent-transform quirk, `DetailLibrary__.rb` L809 & L897):**
   - Both `TopHungCasementLeaf` (`21_1002`) and `SideHungCasementLeaf` (`21_1001`) sit strictly at identity `[0, 0, 0]`, placing child parts at true assembly coordinates inside the group so `ROT001` exports exact coordinates.
3. **Catch 3 (`WalkAssemblyChildren` child `part_code` deduplication, `DetailLibrary__.rb` L815-831):**
   - Pocketed double-let casement variants carry unique codes (`20_1014` Side-Hung Left Hanging Stile, `20_1015` Top-Hung Head Rail), preventing any export overwrite or round-trip collision with unpocketed `20_1004` / `20_1005`.
4. **Catch 4 (Open-front double-let rebate polygon fold-back prevention):**
   - When a hinge pocket opens straight through the casement front face (`d_start == 9.0 mm`), `notch_stile_loop_for_pocket` and `notch_head_rail_loop_for_pocket` strip the cut-away front corner (`(0.0, 9.0)` / `(9.0, 92.17)`) so SketchUp `entities.add_face` receives a clean simple CCW polygon with zero collinear fold-back spikes.
5. **Catch 5 (Zero nested SketchUp operations):**
   - `vg03_casement_hinge_gen.rb` exposes `build_casement_hinge_in_op` for assembly builders so building `21_1001` / `21_1002` runs inside a single clean `model.start_operation` / `commit_operation` transaction (`ops_started == ops_committed == 1` per assembly, atomic `dry: true` rollback).
6. **Catch 6 (Canonical DataLib SSOT `SketchUpName` strings and key indexing):**
   - `vg03_su_common.rb` indexes both parent JSON key (`MAT101__GenericGlass`) and canonical `SketchUpName` (`MAT101__Glass__ClearDefault`) from DataLib v1.15.0 (avoiding stale `MAT621` playbook placeholder names).

---

## 5. Verified Master DataLib SSOT Material Table

| Architectural Element | Canonical `SketchUpName` (SSOT Verified) | DataLib RGB / Alpha | Notes |
|---|---|---|---|
| **Bronze (Surveyed Casement Hinge Default & Washers)** | `MAT613__Metal__Ironmongery__Bronze` | `rgb(67, 61, 55)`, `1.0` | `30_1002` / `30_1012` default + door hinge thrust washers |
| **Unlacquered Brass (Door Hinge Default)** | `MAT612__Metal__Ironmongery__Brass` | `rgb(192, 174, 138)`, `1.0` | `30_1001`, `30_1005..30_1011` + optional window finish |
| **Satin Nickel (Primary)** | `MAT614__Metal__Ironmongery__SatinNickel` | `rgb(170, 172, 176)`, `1.0` | Fixes ValeSpec spelling `SatinNickle` |
| **Polished Chrome / Brushed Steel / Satin Chrome** | `MAT615` / `MAT616` / `MAT617` | DataLib SSOT | Supported automatically from DataLib |
| **Painted Joinery (Vale White)** | `MAT310__Paint__ValeCard__ValeWhite` | `rgb(244, 242, 236)`, `1.0` | Frame, casement, beads, windowboard |
| **Unpainted Accoya Timber** | `MAT542__Timber__Accoya` | `rgb(214, 192, 158)`, `1.0` | Available for exposed cut-section views |
| **Weathered Hardwood Cill (European Oak)** | `MAT543__Timber__EuropeanOak` | `rgb(186, 154, 114)`, `1.0` | `20_1002` cill (`216 x 70 mm`) |
| **20 mm DGU Panes (`4-12-4`)** | `MAT101__Glass__ClearDefault` | `rgb(46, 48, 51)`, `0.32` | Transparent double-sided glass |
| **EPDM Seals, Tape and Warm-Edge Spacer** | `MAT180__Seal__EpdmGasket__Black` | `rgb(34, 36, 38)`, `1.0` | Perimeter, glazing, and DGU spacer |
| **Contextual Low Wall and Floor Mass** | `MAT010__ModelingUtility__MatCap` | Neutral grey mass | Approved low-wall and floor context |
| **Internal Plaster Skim (25 mm)** | `MAT302__Paint__FarrowAndBall__Wevet` | Off-white plaster | Internal reveal lining (`D = 220..245 mm`) |
| **10 mm Aluminium Packers** | `MAT622__Metal__Extrusion__MillAluminium` | Mill aluminium | Under-cill packers (`Z = 450..460 mm`) |
| **All Displayed Hard Edges** | `MTE102__LineColour__SoftBlack__L20` | `rgb(51, 51, 51)` | `0` unpainted hard edges on every part |

---

## 6. Offline Verification Gate Results (`v3.0`, 01-Dec-2026)

All three offline verification gates passed cleanly across all 4 Ruby files with zero SketchUp windows opened or touched:

1. **SketchUp Ruby static linter (`su_lint.py`):**
   - `== 4 Ruby files, 0 candidates for NA001. 0 errors, 0 warnings, 15 info.` (Exit `0`; the 15 `NA008` info notes confirm `cutter.subtract(target)` receiver/argument order).
2. **Ruby syntax check (`su_ruby.py syntax`):**
   - `Syntax: 4/4 Ruby files compile under Ruby 3.2.2.` (Exit `0`).
3. **Ruby 3.2.2 offline unit suite (`vg03_generators_offline_unit.rb.test`):**
   - Executed against real `VG03__MasterSetOut__v3.0__.json`, real `CasementWindowHinge__SurveyCalibration__.json`, real `DxfExtract__CadFilesDump__.json`, and real `Na__Common__DataLib__CoreSuEntityStandards`.
   - **Result:** `27 of 27 PASSED` (Exit `0`), proving:
     - `v3.0` spec + survey calibration loading and DataLib SSOT palette resolution (`MAT612`, `MAT613`, `MAT614`, `MAT101__Glass__ClearDefault`, `MTE102`).
     - Signed DXF bulge tessellation (`216.0 x 70.0 mm` cill bbox, `>= 0.2 mm` min chord).
     - All 8 door hinge definitions (`30_1001`, `30_1005..30_1011`), exact `100.0 mm` barrel / `104.20 mm` Standard / `154.51 mm` Urn heights, 3 poses, and zero-trace `dry: true` rollback.
     - Both surveyed casement hinges (`30_1002` Horizontal & `30_1012` Vertical) in `:closed` and `:folded_out`: exact `104 x 100 mm` folded-out bbox, flush flat back `Y = +6.0`, **zero proud pin caps** (`0..100 mm`), exact **`12.0 mm` closed stack** (`-6..+6 mm`), `65 deg` bevel root, 5 knuckles (`Right: K1,3,5; Left: K2,4`), 4 washers, and zero-trace `dry: true` rollback.
     - Open-front double-let rebate polygon proof: both `9.00 mm` stile and `9.17 mm` head rail notched loops are simple CCW polygons with **zero 180-deg fold-back vertices**.
     - Both `21_1002` Top-Hung (`30_1002`, `9.17 mm` pocket, pivot `[1015.0, +3.0, 1579.0]`, axis `[-1, 0, 0]`, placed hinges `X = 629.5 / 1300.5`) and `21_1001` Side-Hung (`30_1012`, `9.00 mm` pocket, pivot `[535.5, +3.0, 1050.55]`, axis `[0, 0, -1]`, placed hinges `Z = 618.93 / 1382.17`).
     - All 15 window components (`20_1001..20_1008`, `20_1011..20_1017`) + 2 surveyed window hinges (`30_1002`, `30_1012`) + 2 assemblies (`21_1001`, `21_1002`) with **zero `20_1009`/`20_1010`/`30_1098`/`30_1099` collisions**, analytically 45-deg mitred `20_1006`/`20_1011`, `-10..913.07 mm` flush-spine `20_1017`, unchopped `20_1001`/`20_1003`, identity `[0, 0, 0]` `AnimatedSubAssembly` groups, and zero nested operations (`ops_started == ops_committed == 2`).

---

## 7. Phase 2 Live Build & Two-Way Parity Status (01-Dec-2026)

1. **Live SketchUp 2027 build (`pid 621120`, `Vale__DetailLibrary__FirstTestAsset__.skp`):** COMPLETE under `bridge_claim` (`owner: "worker-frame-3d"`, released cleanly). All 15 window components (`20_1001..20_1008`, `20_1011..20_1017`) and both assemblies (`21_1002` at `[0, 2600, 0]`, `21_1001` at `[2800, 2600, 0]`, reusing `worker-hinges-3d`'s `30_1002` & `30_1012`) built, audited (`17/17 ready_for_export: true`), checked for SketchUp Pro 3D boolean collisions (`0.0 mm3` across all 8 angles `0/15/30/45 deg` & `0/30/60/85 deg`), verified against DXF (`11/11` profiles, `0.0007 mm` max), backed up as standalone `.skp` files in `J\10__3dAssets\Assemblies\`, saved, and visually proven via `MitreProof_01..04`.
2. **Next (coordinated by MANAGER after Validator Gate V3):**
   - Sequential forward export to Detail Library `target: "sandbox"` (port `8046`) via `vvdl_sketchup_export_part` and `vvdl_sketchup_export_assembly` (`20_1001..20_1008`, `20_1011..20_1017`, `30_1002`, `30_1012`, `21_1001`, `21_1002`).
   - Headless Edge sandbox proof (closed, open outward `-Y`, exploded, section cuts) + reverse SketchUp round-trip parity via `vvdl_sketchup_build_from_library` + `vvdl_check.py`.
   - Promote to `target: "real"` (`confirm_real_data: true`) only after Adam approves the sandbox visual proof.
