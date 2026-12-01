# WORKER Notes: `WORKER__ValeDetailAssets__3dModeller` (Wave 1, Task 2)

**Date:** 01-Dec-2026  
**Manager:** `MANAGER__ValeDetailLibrary__HingesAndWindow`  
**Phase Status:** Phase 2 LIVE 3D BUILD, PRE-V3 POLISH & ADAM MITRE UPGRADES COMPLETE in `Vale__DetailLibrary__FirstTestAsset__.skp` (`pid 621120`, port `8385`). All 15 window components (`20_1001..20_1008`, `20_1011..20_1017`, with `20_1009`/`20_1010` cleanly de-conflicted and removed) and BOTH interactive casement window assemblies (`21_1002` Top-Hung & `21_1001` Side-Hung, reusing `worker-hinges-3d`'s `30_1002` & `30_1012`) are built, staged, audited (`17/17 ready_for_export`, single-solid `20_1004`/`20_1014`/`20_1015`, full 45-deg mitred corners and glazebar T-junctions, `0.0 mm3` collision across all 8 angles, `0.0007 mm` worst DXF fidelity), backed up as standalone `.skp` files, saved, and visually verified across all 4 Adam-angle Mitre Proof PNGs plus 4 maquette/pocket captures and 1 DXF overlay PNG. `pid 760300` (Telfer-Smith), `Colin`, `Group 143646`, and `worker-hinges-3d`'s showcase remain untouched. `bridge_claim` is released; ready for Validator Gate V3 and sequential Detail Library sandbox export.

---

## 1. Phase 1A Findings: ValeVision Detail Library Two-Way Architecture Audit

Reviewed the full two-way SketchUp authoring stack:
- `66-vgh-vale-detail-library/references/02-naming-and-columnified-json-contracts.md`, `04-kinematics-outliner-and-viewer-tools.md`, `05-sketchup-two-way-authoring-and-mcp.md`, and `07-sketchup-ingestion-playbook.md`
- `Na__ComponentEditorTools__McpOperations__DetailLibrary__.rb` (all 1,518 lines) + `detail_library_unit.rb.test`
- `Na__DetailLibrary__Coords__.js`, `Na__DetailLibrary__Kinematics__.js`, `Na__DetailLibrary__SceneBuilder__.js`, and `Na__DetailLibrary__EngineHost__.js`
- `ObjectLibrary__MasterIndex__.json`, `30_1001`, `30_1002`, `20_1001`, `21_1001`, and `21_1002`
- `Na__DataLib__CoreIndex__Materials__.json` (v1.15.0) and `Na__DataLib__CoreIndex__EdgeMaterials__.json` (v2.4.0)

### Three Critical Pre-Build Catches Discovered in Source Code

1. **Top-Hung `ROT001__TopHinge` right-hand-rule vector must be `[-1.0, 0.0, 0.0]` (Right-to-Left edge):**
   - Verified algebraically through `Na__DetailLibrary__Coords__.js` (`det = +1` proper rotation) and `Na__DetailLibrary__Kinematics__.js`, matching existing `21_1002__AssemblyData__.json` line 230.
   - Note: `AuditForDetailLibrary` lines 92-95 and `07-sketchup-ingestion-playbook.md` line 28 have the X-axis text hint inverted (`[+1, 0, 0]` actually swings a top-hung casement inward to `+Y`). Our Phase 2 generator will draw `ROT001__TopHinge` Right-to-Left (`[-1, 0, 0]`) and prove outward `-Y` swing in headless Edge sandbox.
2. **`ExtractRotJoint` parent-transform quirk (`Na__ComponentEditorTools__McpOperations__DetailLibrary__.rb` lines 809 and 897):**
   - `WalkAssemblyChildren` calls `ExtractRotJoint(ent, origin_pt, parent_uid, ...)` using `rot_ent.transformation` alone without composing the parent `AnimatedSubAssembly` group's transformation.
   - Mitigation baked into our generator plan: construct every `AnimatedSubAssembly` group at identity origin `[0, 0, 0]` relative to the assembly `00__OriginPoint`, placing child parts at their assembly coordinates inside the group so `ROT###` pivot coordinates export with zero offset error.
3. **Canonical DataLib SSOT `SketchUpName` strings vs stale playbook text:**
   - `07-sketchup-ingestion-playbook.md` line 17 mentions placeholder names including `MAT621__Metal__PolishedBrass`, whereas `Na__DataLib__CoreIndex__Materials__.json` v1.15.0 defines `MAT621` as Weathered Lead (`MAT621__Metal__Sheet__WeatheredLead`).
   - Verified exact SSOT `SketchUpName` strings for Phase 2: `MAT612__Metal__Ironmongery__Brass`, `MAT613__Metal__Ironmongery__Bronze`, `MAT310__Paint__ValeCard__ValeWhite`, `MAT542__Timber__Accoya`, `MAT543__Timber__EuropeanOak`, `MAT101__Glass__ClearDefault`, `MAT180__Seal__EpdmGasket__Black`, and `MTE102__LineColour__SoftBlack__L20`.

Full Ruby authoring blueprint saved to:
- `J\08__Generators\VG03__3dGeneratorArchitecture__Plan__.md`

---

## 2. Phase 1B Findings: Ref 04 (`IMG_c4cca6e5__Image__.png`) Sub-Pixel Pre-Flatten Analysis

Source image: `1777 x 1755 px` (`IMG_c4cca6e5__Image__.png`, brass urn hinge folded out 180 deg flat on white calibration mat).

### 2.1 Fitted Outer Bounding Quad (`image_flatten` Corners)

Detected physical outer brass leaf boundaries across clean scanlines (avoiding corner chamfers, barrel gap, bottom-right glare notch, and the calibration card on the lower right) via RANSAC + Huber IRLS line fitting:

- **Left Outer Edge:** RMS `0.232 px` (`394/438` inliers)
- **Right Outer Edge:** upper clean RMS `0.189 px` (`356/358` inliers); full-height fit RMS `0.507 px` (`413/416` inliers, capturing ~1.7 px lens bow cleanly)
- **Top Edge (Combined across both leaves):** RMS `0.70 px` (per-leaf Top-Left RMS `0.43 px`, Top-Right RMS `0.49 px`)
- **Bottom Edge (Combined across both leaves):** RMS `0.80 px` (per-leaf Bottom-Left RMS `0.44 px`, Bottom-Right RMS `0.47 px`)

**Verified Sub-Pixel Corner Intersections `[u, v]`:**
- **TL:** `[183.63, 385.50]` (per-leaf diff `0.32 px`)
- **TR:** `[1510.63, 367.79]` (per-leaf diff `0.00 px`)
- **BR:** `[1530.62, 1243.75]` (per-leaf diff `0.59 px`)
- **BL:** `[210.25, 1294.46]` (per-leaf diff `1.13 px`)

Ready-to-pass `image_flatten` array (`[BL, BR, TR, TL]`):  
`[[210.25, 1294.46], [1530.62, 1243.75], [1510.63, 367.79], [183.63, 385.50]]`  
Raw average leaf aspect ratio before homography: **`W / H = 1.4833`** (`W_avg = 1324.2 px`, `H_avg = 892.8 px`).

### 2.2 Barrel, 5 Knuckles, 4 Double-Washer Seams and Turned Urn Finials

- **Knuckle assignment:** Classic 5-knuckle leaf interleaving: Left leaf owns **K1, K3, K5** (clearance slot on Right); Right leaf owns **K2, K4** (clearance slot on Left).
- **Inner leaf clearance gaps (homography-rectified):** Left leaf inner edge at `u = 0.4517`, Right leaf inner edge at `u = 0.5498` (leaf widths symmetric to `0.15%`, barrel spans middle `9.8%` of folded-out width; raw barrel width `106.75 px` at mid-height).
- **4 Double Phosphor-Bronze Washer Assemblies:** High-magnification crop inspection confirmed each knuckle joint carries a **pair** of recessed phosphor-bronze thrust washers (~`29-31 px` total band height) split by a razor-sharp central horizontal black parting seam:
  - `W1 (K1-K2)`: parting seam `y = 552.99 px` (rectified `v = 19.7%`, ideal `20.0%`)
  - `W2 (K2-K3)`: parting seam `y = 735.37 px` (rectified `v = 40.1%`, ideal `40.0%`)
  - `W3 (K3-K4)`: parting seam `y = 915.02 px` (rectified `v = 60.3%`, ideal `60.0%`)
  - `W4 (K4-K5)`: parting seam `y = 1095.91 px` (rectified `v = 80.6%`, ideal `80.0%`)
- **Turned Urn Finials:**
  - **Top Urn Finial tip:** `[855.26, 88.33]` (`+288.10 px` above leaf top line at barrel axis)
  - **Bottom Urn Finial tip:** `[893.87, 1547.19]` (`+278.64 px` below leaf bottom line at barrel axis)
  - **Total tip-to-tip height:** `1458.86 px` (symmetric cap flange dia `130.94 px` top vs `131.39 px` bottom, distance from tip `107.7 px` vs `106.2 px`).
  - *Photogrammetry caution:* Because the cylindrical barrel and urn finials stand proud above the top leaf surface plane, DXF elevation profiles are authoritative for finial and barrel diameters/heights, with Ref 04 serving as visual cross-check.

### 2.3 All 8 Countersunk Screw Holes and Parallax Finding

- **Critical photogrammetry observation:** Because the brass leaf has finite thickness (~4 mm) and the camera sits at finite working distance above the hinge (fitted principal point near `(656, 853) px`), the white mat seen through each **inner through-bore** is shifted radially inward by `3.5 to 11.7 px` relative to the **outer countersink bevel rim** (which lies directly on the flat top brass face plane with zero parallax relative to the 4 outer corners).
- **Always use the outer countersink rim centres** (RMS `0.73 to 0.98 px`) for planar screw hole setting-out after `image_flatten`.
- **Staggered symmetry confirmed:** 4-hole staggered pattern per leaf with 180-degree point symmetry (Left top-to-bottom: inner, outer, inner, outer; Right top-to-bottom: outer, inner, outer, inner) so screws never clash when folded closed:
  - **Inner column (`L1, L3, R2, R4`):** mean **`12.27%`** of folded-out width from outer edge, spread **`0.06%`** across all 4 holes!
  - **Outer column (`L2, L4, R1, R3`):** mean **`5.97%`** of folded-out width from outer edge, spread **`0.15%`** across all 4 holes!
  - **Vertical rows (top to bottom):** mean `v = 11.65%, 37.15%, 62.46%, 87.72%` (clean ~25.3% row pitch, symmetric top-to-bottom to `0.6%`!).
  - **Countersink outer diameter:** mean `12.5%` of leaf height (`r_csk = 55.1 to 58.5 px` Left, `52.4 to 54.5 px` Right, matching the `1.035x` perspective scale across the leaves); inner through-bore `r_bore = 24.7 to 25.3 px` Left, `23.1 to 24.3 px` Right.

### 2.4 Deliverable Verification

Both Phase 1B files were generated and visually inspected via `read_file`:
- `J\03__Specs\Ref04__PixelGeometry__PreFlatten__.json`
- `J\05__AB__Checks\Ref04__DetectedCornersAndHoles__Preview__.png` (1-px corner crops, 8-hole zoom audit, smooth urn finial contours, zero label overlap).

---

## 3. Phase 1C Findings: `image_flatten` Execution and DXF vs Photo Calibration

Executed `image_flatten` inside an isolated blank scratch SketchUp window (`pid 696044`, created via `sketchup_scratch_open` and closed cleanly via `sketchup_scratch_close` in 2.2 s without saving). Verified `sketchup_status` returned cleanly to `pid 621120`; `pid 671564` (Telfer-Smith) and `pid 621120` were never mutated.

### 3.1 `image_flatten` Run Summary
- **Target rectangle:** `origin = [-75.0, 0.0, 0.0]`, `width = 150.0 mm` (`6"` projection), `height = 100.0 mm` (DXF barrel height), `margin = 40.0 mm`.
- **Saved flattened photo:** `04__Captures/Ref04__UrnHinge__Flattened__150x100mm__.png` (`1908 x 1663 px`, `0.10821 mm/px`, world bounds `X = -99.078..+107.387 mm`, `Z = -40.0..+140.0 mm`).
- **Fit quality and independent proof:** `rms_px = 0.0`, `mapping_check_px = 0.0`, `coverage = 0.977`. Independent pinhole perspective recovery returned **`perspective_height = 100.7 mm`** for `150.0 mm` width (`perspective_focal_px = 3321 px`, ~`359 mm` camera working distance), confirming within `0.7%` that Ref 04 is the `4" x 6"` (`100 x 150 mm`) urn hinge.

### 3.2 Calibrated Screw-Hole Coordinates (150.0 x 100.0 mm Datum, `0,0` = Barrel CL at Leaf Bottom)
- **Raw measured means:** Outer column = `8.95 mm` from outer leaf edge (`spread 0.24 mm`); Inner column = `18.40 mm` from outer edge (`spread 0.07 mm`); vertical rows `Z = 88.35, 62.85, 37.55, 12.28 mm` (mean pitch `25.36 mm` = `1.000"`).
- **Recommended symmetric engineering standard (`0.5 mm` grid, RMS `0.38 mm`, max `0.53 mm` vs raw):**
  - Left leaf: `L1 (-56.5, 88.0)`, `L2 (-66.0, 62.5)`, `L3 (-56.5, 37.5)`, `L4 (-66.0, 12.0)`
  - Right leaf: `R1 (+66.0, 88.0)`, `R2 (+56.5, 62.5)`, `R3 (+66.0, 37.5)`, `R4 (+56.5, 12.0)`
  - Pure `1.0 mm` integer alternative (`X = ±57.0 / ±66.0 mm`, `Z = 88 / 63 / 37 / 12 mm`, RMS `0.45 mm`, max `0.82 mm`) and exact imperial `4" x 6"` (`152.4 x 101.6 mm`) values are also included in `UrnHinge__PhotoFlattenCalibration__.json`.
- **Hole diameters and countersink:** Parallax-corrected tangential through-bore = **`5.50 mm`** (clears UK No. 10 `4.88 mm` shank from DXF block `No.10 x 38mm Wood Screw` and No. 12 `5.5 mm` shank); outer countersink rim = **`12.41 mm`** measured (`12.0 mm` nominal at `90 deg` gives `3.25 mm` cone depth + `0.75 mm` cylindrical land on a `4.0 mm` solid brass leaf).
- **ValeSpec projection family set-out (`4"`, `5"`, `6"`, `8"` on `100.0 mm` height):** Keep outer/inner column insets fixed at `9.0 mm` and `18.5 mm` from outer leaf edge (fitting the ~`28 mm` stile/jamb mortise face) and fixed vertical Z rows (`88.0, 62.5, 37.5, 12.0 mm`), expanding the clear brass projection throat between inner leaf edge (`±7.30 mm`, `1.0 mm` radial clearance to `6.30 mm` DXF barrel) and the inner screw column.

### 3.3 DXF vs Flattened Photo Audit (`Ref04__FlattenedPhoto_vs_DxfVectorOverlay__.png`)
- **Barrel & 4 washers:** DXF `12.60 mm` barrel and `2.00 mm` washers at `Z = 20, 40, 60, 80 mm` align to `<= 0.58 mm` (`avg 0.31 mm`) against the flattened photo.
- **Urn finials finding:** The DXF 32-point lathe profile (`+27.25 mm` each end, `154.51 mm` overall) matches the pin cap, neck waist, and urn vase profile closely, while the photographed `4" x 6"` sample has a slightly taller pip/collar extending to `~31.8 mm` per end (`+4.5 mm` taller per finial; only ~`0.6 mm` is height parallax). Both are clearly overlaid in Inset 1 so Adam and the 2D Drafter can lock exact DXF `154.51 mm` height (recommended for CAD parity) on the 2D approval sheet.

### 3.4 Phase 1C Deliverables Verified
- `04__Captures/Ref04__UrnHinge__Flattened__150x100mm__.png`
- `03__Specs/UrnHinge__PhotoFlattenCalibration__.json`
- `05__AB__Checks/Ref04__FlattenedPhoto_vs_DxfVectorOverlay__.png` (visually verified via `read_file`)

---

## 4. Round 2 Offline Ruby Generator Prep (`VG03__MasterSetOut__v2.1__.json`)

Following Adam's Round 1 rulings (01-Dec-2026 14:39 UTC) and Validator Gate V1c proud-barrel clearance updates (`VG03__MasterSetOut__v2.1__.json`), wrote and verified the full zero-hardcoded, zero-root-write (`ensure_definition(model)`) offline Ruby 3D generator suite under `J\08__Generators\`, strictly without opening SketchUp or writing live 3D deliverables.

### 4.1 Generator Modules Delivered

1. **`08__Generators/vg03_su_common.rb` (`Na__Vg03Generators::Common`, 613 lines):**
   - Idempotent `ensure_definition(model, def_name)` and `run_atomic(model, op_name, dry: false)` zero-trace runner.
   - Direct loaders for `VG03__MasterSetOut__v2.1__.json`, `DxfExtract__CadFilesDump__.json`, and `Na__Common__DataLib__CoreSuEntityStandards` (indexing both parent JSON keys and canonical `SketchUpName` swatches, including `MAT101__Glass__ClearDefault` and `MTE102__LineColour__SoftBlack__L20`).
   - Exact signed DXF bulge tessellator (`tessellate_dxf_bulge_loop`, `max_angle_deg: 15.0`, `min_chord_mm: 0.2`), avoiding the CCW arc reversal found in raw DXF `ARC` segment records.
   - Analytical extruded, box, and `10x` scale-up lathe-revolved manifold solid builders (`add_extruded_solid`, `add_box_solid`, `add_revolved_solid`), `00__OriginPoint` and `ROT###` axis helpers, `cleanup_and_smooth_edges!` (`22.5 deg` smooth normals, coplanar seam removal, `0` unpainted hard edges), and `audit_definition`.
2. **`08__Generators/vg03_door_hinges_gen.rb` (`Na__Vg03Generators::DoorHinges`, 404 lines):**
   - Builds BOTH `VG_IRN0101` Basic (`30_1001`, `30_1006..30_1008`) and `VG_IRN0102` Decorative Urn (`30_1005` Hero `4"x6"`, `30_1009..30_1011`) across all four ValeSpec projections (`4"`, `5"`, `6"`, `8"` -> `101.6 / 127.0 / 152.4 / 203.2 mm`, plus `cad_grid: true` 1 mm option) and all 6 SSOT ValeSpec finishes (`MAT612..617`).
   - Exact `100.0 x Ø12.60 mm` 5-knuckle barrel (`19/18/18/18/19 mm`, `Left: K1,3,5`, `Right: K2,4`), 4x `2.0 mm` bronze thrust washers (`MAT613`), `Ø10.69 x 2.10 mm` caps (`104.20 mm` Standard), approved 32-point ValeSpec DXF revolved urn finials (`154.51 mm` overall), and analytical `10x` manifold 8-hole staggered `90 deg` CSK leaves (`Ø12.0` outer rim, `3.25 mm` cone, `0.75 mm` land, `Ø5.5` through-bore; zero booleans).
   - Native hand-preserving pose engine (`:folded_out` 180 deg matching Ref 04, `:installed_90` 90 deg, `:closed` 0 deg, or custom `open_angle_deg`) keeping Left `K1,3,5` / Right `K2,4` ownership exact at every fold angle.
3. **`08__Generators/vg03_window_components_gen.rb` (`Na__Vg03Generators::WindowSystem`, 928 lines):**
   - Builds all 13 shared DXF-extruded components (`20_1001..20_1013`), plus dedicated double-let pocketed casement variants (`20_1014` Side-Hung Left Hanging Stile and `20_1015` Top-Hung Head Rail), provisional window hinge plug-ins (`30_1098`, `30_1099`), and **both** assemblies: `21_1002` (Top-Hung, `ROT001__TopHinge` `[-1, 0, 0]` at `X = 1015.0, D = -4.75, Z = 1581.5 mm`, `0..45 deg`) and `21_1001` (Side-Hung, `ROT001__SideHinge` `[0, 0, -1]` at `X = 533.0, D = -5.50 mm`, `0..85 deg`).
   - Enforces Adam's **Double-Let-Into-Casement-Only Rule**: outer `94 x 70` headbeam (`20_1001`) and `44 x 94` uprights (`20_1003`) are never chopped (`0.0 mm` mortise); pockets cut solely into `20_1015` (`4.17 mm` deep, `D = 9.0..28.60 mm`, `+1.40 mm` clear of `R5.0` groove) and `20_1014` (`4.0 mm` deep, `D = 9.0..44.50 mm`).
   - **Pre-export bridge catch resolved (`20_1014` / `20_1015`):** Auditing `Na__McpDetailLibrary.WalkAssemblyChildren` (lines 815-831) confirmed child parts are deduplicated and referenced solely by their `NN_NNNN` prefix. Assigning dedicated codes `20_1014` (pocketed hanging stile) and `20_1015` (pocketed head rail) guarantees zero export overwrite between `21_1001` and `21_1002` and exact 1:1 round-trip reconstruction.
4. **`08__Generators/VG03__3dGeneratorArchitecture__Plan__.md`:** Updated in full to `v2.1` documenting the implemented 3-module architecture, complete `20_1001..20_1015` / `30_1001..30_1011` / `30_1098..30_1099` / `21_1001..21_1002` catalogue, all four Detail Library bridge catches, SSOT material table, offline gate results, and Phase 2 execution checklist.

### 4.2 Offline Verification Gate Results

1. **`su_lint.py`:** `3 Ruby files, 0 candidates for NA001. 0 errors, 0 warnings, 0 info.` (Exit `0`).
2. **`su_ruby.py syntax`:** `Syntax: 3/3 Ruby files compile under Ruby 3.2.2.` (Exit `0`).
3. **SketchUp 2027 Ruby 3.4 offline unit suite (`vg03_generators_offline_unit.rb.test`):** `17 of 17 PASSED` (Exit `0`) against real `VG03__MasterSetOut__v2.1__.json`, real `DxfExtract__CadFilesDump__.json`, and real DataLib JSONs (verifying zero `NN_NNNN` code collisions, exact `v2.1` proud-barrel pivots, identity `[0,0,0]` `AnimatedSubAssembly` groups, exact `ROT001` edge vectors, double-let pockets vs unchopped headbeam, and zero-trace `dry: true` rollback).

---

## 5. Round 2 `v3.0` Update: Adam's Surveyed Casement Window Hinge Integration

Following Adam's physical survey (`RGN_1375a5e4`), Researcher calibration (`CasementWindowHinge__SurveyCalibration__.json`), and frozen `VG03__MasterSetOut__v3.0__.json`, upgraded the entire offline Ruby generator suite from `v2.1` to `v3.0` (4 modules, still zero live SketchUp writes):

1. **New module `08__Generators/vg03_casement_hinge_gen.rb` (`Na__Vg03Generators::CasementHinge`, 410 lines):**
   - Reads `VG03__MasterSetOut__v3.0__.json` and `CasementWindowHinge__SurveyCalibration__.json` directly (`load_master_and_casement_survey`).
   - Builds Adam's surveyed `104.0 x 100.0 x 4.0 mm`, `Ø12.0 mm` flush-back 5-knuckle casement window hinge in BOTH orientations: `30_1002` (Horizontal Top-Hung, `X = 0..100`) and `30_1012` (Vertical Side-Hung, `Z = 0..100`), defaulting to `'Bronze'` (`MAT613`) with `'Unlacquered Brass'` (`MAT612`), `'Satin Nickel'` (`MAT614`), and all other SSOT finishes supported.
   - Exact surveyed features: flush flat barrel ends at `0.0` and `100.0 mm` (zero proud pin caps), 5 knuckles (`19/18/18/18/19 mm`, Right 3-knuckle frame leaf `K1, K3, K5`; Left 2-knuckle casement leaf `K2, K4`), 4x `2.0 mm` thrust washers, 100% coplanar flat back (`swage = 0.0 mm`, barrel CL `+6.0 mm` above flat back), `±6.5 mm` inner slots, exact `65 deg` bevelled root on the 2-knuckle leaf (`u_in_back = 4.635 mm`, clearing the `R = 6.0 mm` barrel by `+0.74 mm`), analytical `10x` manifold 8 staggered `90 deg` CSK holes (`X = ±42 / ±33 mm`, `Z = [88, 62, 37, 12] mm`, `Ø12.0` CSK, `Ø6.0` bore, `3.0 mm` cone + `1.0 mm` land = `4.0 mm` exact), and `:folded_out` (`180 deg`) / `:closed` (`0 deg`, exact `12.0 mm` stack) poses.
   - Exposes `build_casement_hinge_in_op` so assembly builders execute inside a single clean `model.start_operation` with zero nested operations.
2. **Updated `08__Generators/vg03_window_components_gen.rb` (889 lines) and `vg03_su_common.rb` (623 lines):**
   - Removed provisional `30_1098`/`30_1099` stubs completely and wired `30_1002` directly into `21_1002` (Top-Hung) and `30_1012` directly into `21_1001` (Side-Hung).
   - Updated double-let pockets and kinematic axes to `v3.0`:
     - `20_1015` (Top-Hung Pocketed Head Rail): `9.17 mm` deep (`Z = 1,573.0..1,582.17`, `D = 9.0..55.0`, `100.0 mm` wide at `150 mm` from bay edges; `20_1001` headbeam stays `0.00 mm` unchopped). `ROT001__TopHinge` at `(D = +3.0, Z = 1,579.0)`, axis `[-1, 0, 0]`.
     - `20_1014` (Side-Hung Pocketed Left Hanging Stile): `9.00 mm` deep (`X = 3.0..12.0` rel bay, `D = 9.0..55.0`, `100.0 mm` tall at `Z = 1,432.17` & `668.93`; `20_1003` Left upright stays `0.00 mm` unchopped). `ROT001__SideHinge` at `(X = 535.5 maquette, D = +3.0)`, axis `[0, 0, -1]`.
   - **Pre-live SketchUp polygon catch fixed:** Refined `notch_stile_loop_for_pocket` and `notch_head_rail_loop_for_pocket` to strip cut-away front corners (`(0.0, 9.0)` / `(9.0, 92.17)`) on open-front (`d_start = 9.0 mm`) pockets, eliminating 180-deg collinear fold-back edges before SketchUp `entities.add_face` sees them.
3. **Updated `08__Generators/VG03__3dGeneratorArchitecture__Plan__.md`:** Fully updated to `v3.0` covering all 4 Ruby modules, `30_1002`/`30_1012` specs, and all 6 bridge/geometry catches.
4. **All 3 Offline Verification Gates Passed (`v3.0`):**
   - `su_lint.py` (all 4 files): `4 Ruby files, 0 candidates for NA001. 0 errors, 0 warnings, 0 info.` (Exit `0`).
   - `su_ruby.py syntax` (all 4 files): `Syntax: 4/4 Ruby files compile under Ruby 3.2.2.` (Exit `0`).
   - SketchUp 2027 Ruby 3.4 offline unit suite (`vg03_generators_offline_unit.rb.test`): `26 of 26 PASSED` (Exit `0`), verifying exact `30_1002`/`30_1012` 3D bboxes (`104 x 100 mm`, flush back, zero pin caps, `12.0 mm` closed stack), zero fold-back open-front rebate loops, exact `v3.0` hinge placements and pivots, zero provisional stubs, zero `NN_NNNN` code collisions, and zero nested operations.

---

## 6. Phase 2 Live Build, Collision & Fidelity Audits (`pid 621120`, 01-Dec-2026)

Executed cleanly under `bridge_claim` (`owner: "worker-frame-3d"`) in `Vale__DetailLibrary__FirstTestAsset__.skp` (`pid 621120`, port `8385`) in parallel with `worker-hinges-3d`. Zero touches to `pid 760300` (Telfer-Smith), `Colin` (`pid 41159`), `Group 143646`, or `worker-hinges-3d`'s `Y = -2200..-3000` Showcase Bay.

### 6.1 Concurrency & Reused Hinges
1. Patched `vg03_window_components_gen.rb` with `build_all_window_components`, `reuse_existing_hinges: true`, and `reuse_existing_components: true` (`su_lint.py`: `0` errors, `0` warnings).
2. Batch 1 built and audited all 15 window components (`20_1001..20_1015`) atomically (`dry: true` zero-trace check passed before live build) and immediately released `bridge_claim`.
3. Once `worker-hinges-3d` posted `READY: 30_1002 and 30_1012 built and audited in pid 621120`, Batch 2 verified both surveyed hinges (`11/11` manifold solids, `46,950.49 mm3`, exact bounds `[0..100, -6..+52, -6..+6]` and `[-6..+6, -6..+52, 0..100]`) and reused them directly (`reused_existing_hinge: true`, zero overwrite) inside BOTH assemblies:
   - `21_1002__WindowCasement__TopHungArrangement` staged at `[0.0, 2600.0, 0.0]` (`pid 3912303`)
   - `21_1001__WindowCasement__SideHungArrangement` staged at `[2800.0, 2600.0, 0.0]` (`pid 3912304`)

### 6.2 Live Joinery Fix Caught by SketchUp Pro Boolean Collision Gate
1. The initial SketchUp Pro solid boolean pass caught 30 closed-state overlaps (and 2 side-hung swing overlaps) caused solely by `build_20_1004_panel_stile` having a flat rectangular bottom foot (overlapping the `Z = 530.0` rear cill step) and transitioning to unrebated tenon shoulders at the sightline instead of `10.0 mm` past the sightline at the glazing rebate floor (`Z = 576.93` / `1500.00`).
2. Upgraded `build_20_1004_panel_stile` (`20_1004` & `20_1014`) to extrude the exact DXF Bottom Rail underside contour (`Region_B2[4]` weather slope + `R2.5` throat groove + `8 mm` cill step) across the stile bottom foot (`Z = 518.93..576.93`) and extend the glazing rebate profile to `10.0 mm` past top/bottom sightlines.
3. Re-ran SketchUp Pro `solid_a.intersect(solid_b)` across **all 105 manifold solids** in BOTH assemblies across **all 8 angles**:
   - `21_1002` Top-Hung (`0.0 deg`, `15.0 deg`, `30.0 deg`, `45.0 deg`): **`0` clashes, `0.0 mm3` max volume (`pass_zero_mm3: true`)**.
   - `21_1001` Side-Hung (`0.0 deg`, `30.0 deg`, `60.0 deg`, `85.0 deg`): **`0` clashes, `0.0 mm3` max volume (`pass_zero_mm3: true`)**.
   - Confirmed `0.0 mm3` clash between `30_1002`/`30_1012` flush-back barrels and unchopped `20_1001` Headbeam / `20_1003` Uprights, and clean flush seating inside `20_1015` (`9.17 mm` pocket, exact `84,364.00 mm3` removal) and `20_1014` (`9.00 mm` pocket, exact `82,800.00 mm3` removal).

### 6.3 Detail Library & DXF CAD Fidelity Sign-Off
1. **`AuditForDetailLibrary` (`17 of 17` PASSED):** All 15 components (`20_1001..20_1015`) and both assemblies (`21_1001`, `21_1002`) returned `ready_for_export: true`, `has_origin_marker: true`, `unpainted_faces: 0`, `unpainted_edges: 0`, `non_ssot_mats: []`, `non_ssot_edge: []`, `issues: []`, and zero `NN_NNNN` part-code collisions. `ROT001__TopHinge` verified `[-1.0, 0.0, 0.0]` and `ROT001__SideHinge` verified `[0.0, 0.0, -1.0]`.
2. **Live 3D vs DXF CAD Fidelity (`11 of 11` profiles PASSED <= `0.5 mm` gate):** Comparing live SketchUp 3D Section A-A and Plan C-C profiles (`05__AB__Checks/VG03__Live3dSections__Extract__.json`) against `DxfExtract__CadFilesDump__.json` achieved **`100.0%` recall within `0.5 mm`**, **`0.0000 mm` median**, and **`0.0007 mm` worst max distance** (`05__AB__Checks/VG03__3dVsDxf__FidelityReport__.json` & `VG03__3dVsDxf__SectionAndPlan__Fidelity__.png`, visually verified).
3. **Standalone `.skp` backups, live save & 4 visually verified PNGs:**
   - `10__3dAssets/Assemblies/21_1002__WindowCasement__TopHungArrangement__.skp` (`140,557 bytes`)
   - `10__3dAssets/Assemblies/21_1001__WindowCasement__SideHungArrangement__.skp` (`144,491 bytes`)
   - Saved `Vale__DetailLibrary__FirstTestAsset__.skp` (`pid 621120`)
   - Captured & visually verified: `04__Captures/VG03__Maquettes__BothFront34__.png`, `VG03__Maquettes__BothRear34__.png`, `VG03__21_1002__TopHung__HingePocketCloseup__.png`, and `VG03__21_1001__SideHung__HingePocketCloseup__.png`.

---

## 7. Pre-V3 Single-Solid Polish, `v0.2.0` De-Confliction & Adam's Mitre Upgrades (01-Dec-2026)

Following MANAGER pre-V3 polish instructions and Adam's live inspection screenshots (`01__ReferenceFiles/03__Phase2__MitreFeedback/AdamMarkup_01..03__.jpg`), upgraded `vg03_su_common.rb` (`683 lines`) and `vg03_window_components_gen.rb` (`1,172 lines`), rebuilt all 17 definitions live in `pid 621120` under `bridge_claim`, re-audited, saved, and visually verified every close-up angle:

### 7.1 Single-Solid Seamless Timber & Detail Library `v0.2.0` Code De-Confliction
1. **Single-solid unified timber (`solid_count == 1`, zero fake saw-cut front seams):**
   - Replaced butt-joined sub-blocks on `20_1004` (Panel Stile), `20_1014` (Side-Hung Pocketed Left Stile), and `20_1015` (Top-Hung Pocketed Head Rail) with SketchUp Pro solid booleans (`.union` with `0.5 mm` internal overlap + `cutter.subtract(target)` with `2.0 mm` open-face overshoot + double-sided `MAT310` repaint + `cleanup_and_smooth_edges!`).
   - Exact single-solid verification:
     - `20_1004` Panel Stile: `1` solid, `3,252,527.22 mm3`, `coplanar_splits: 0`.
     - `20_1014` Pocketed Left Stile: `1` solid, `3,169,727.22 mm3` -> exact **`82,800.00 mm3`** removed (`2 x 100.0 x 9.00 x 46.0 mm`).
     - `20_1005` Head Rail: `1` solid, `3,960,457.42 mm3`, `coplanar_splits: 0`.
     - `20_1015` Pocketed Head Rail: `1` solid, `3,876,093.42 mm3` -> exact **`84,364.00 mm3`** removed (`2 x 100.0 x 9.17 x 46.0 mm`).
2. **Detail Library `v0.2.0` astragal bar de-confliction:**
   - Re-indexed Bottom Rail from `20_1009` -> **`20_1016__CasementLeaf__BottomRail70x56`** (`1` solid, `2,515,428.15 mm3`) and Vertical Glazebar from `20_1010` -> **`20_1017__CasementLeaf__VerticalGlazebar26x56`** (`1` solid, `511,121.88 mm3`).
   - Removed stale `20_1009` and `20_1010` definitions cleanly from `pid 621120` (`stale_left: []`), keeping both codes clear for Custom Configurator astragal bars.

### 7.2 All 4 of Adam's Mitre & Joinery Upgrades (Zero Overlap, `0.0 mm3` Clash)
1. **`20_1011` Bullnose Staff Bead (`15 x 25 mm`, `1,188,212.74 mm3`):** Verified DXF `Region_B1[13] == Region_C1[47]` exact profile symmetry and built all 4 perimeter legs using analytical `Na__Vg03Generators::Common.add_mitred_frame_leg`, producing razor-sharp 45-deg mitred picture-frame corners on all 4 corners with zero exposed semicircular end-caps.
2. **`20_1006` Ovolo Glazing Bead (`10 x 12 mm`, `184,227.14 mm3`):** Verified DXF `Region_B1[11] == Region_C1[56]` exact profile symmetry and built all 4 pane legs via analytical `add_mitred_frame_leg`, yielding exact 45-deg mitres on all 4 corners of all 3 glazed panes.
3. **`20_1017` Vertical Glazebars meeting `20_1016` Bottom Rail & `20_1005`/`20_1015` Head Rail:** Extended `20_1017` by `10.0 mm` at both ends (`Z = -10.0..glass_h + 10.0`) so the central `6.0 mm` spine (`X = 10..16, D = 9..65`) seats dead flush into the Bottom Rail and Head Rail glazing bead shoulders (eliminating the `6 x 10 mm` interior dark notch), while trimming both `10.0 mm` exterior ovolo cheeks (`D = 7..29`) at exact 45-deg V-mitres seating into matching 45-deg V-mitre pockets on `20_1016` and `20_1005`/`20_1015`.
4. **4 Outer Casement Timber Corners (`20_1004`/`20_1014` Stiles meeting `20_1005`/`20_1015` Head Rail & `20_1016` Bottom Rail):** Added exact complementary 45-deg exterior ovolo corner mitre cuts across `D = 7..29` on all 4 outer corners while keeping crisp vertical mortise-and-tenon shoulders behind the ovolo.

### 7.3 Final Post-Mitre Sign-Off & Visual Verification
1. **`AuditForDetailLibrary` + `audit_definition`: `17 of 17` PASSED (`dl_all_ready: true`):** Every component (`20_1001..20_1008`, `20_1011..20_1017`) and both assemblies (`21_1001`, `21_1002`, `97` unified manifold solids each, reusing `worker-hinges-3d`'s `30_1002` & `30_1012`) passed with `ready_for_export: true`, `self_ok: true`, `non_manifold: []`, `unpainted_faces: 0`, `unpainted_edges: 0`, `coplanar_splits: 0`, `issues: []`, and zero `NN_NNNN` collisions.
2. **SketchUp Pro 3D Solid Boolean Collision Gate (`0.0 mm3` across ALL 8 angles):**
   - `21_1002` Top-Hung: `0.0 deg` (`206` pairs), `15.0 deg` (`28`), `30.0 deg` (`28`), `45.0 deg` (`14`) -> **`0` clashes, `0.0 mm3` (`pass: true`)**.
   - `21_1001` Side-Hung: `0.0 deg` (`206` pairs), `30.0 deg` (`30`), `60.0 deg` (`16`), `85.0 deg` (`30`) -> **`0` clashes, `0.0 mm3` (`pass: true`)**.
3. **Saved `.skp` deliverables:**
   - Live master saved (`16:25:12`): `Vale__DetailLibrary__FirstTestAsset__.skp` (`pid 621120`)
   - Standalone `21_1002`: `10__3dAssets/Assemblies/21_1002__WindowCasement__TopHungArrangement__.skp` (`141,905 bytes`)
   - Standalone `21_1001`: `10__3dAssets/Assemblies/21_1001__WindowCasement__SideHungArrangement__.skp` (`145,324 bytes`)
4. **4 Adam-Angle Mitre Proof PNGs captured & visually inspected via `read_file`:**
   - `04__Captures/VG03__MitreProof_01__InteriorBottomCornerAndStaffBead__.png` (Adam Markup 01 angle: crisp 45-deg Bullnose Staff Bead corner, crisp 45-deg Ovolo Glazing Bead corner, flush `6 mm` glazebar spine with zero dark notch, zero stile saw-cut seams)
   - `04__Captures/VG03__MitreProof_02__InteriorGlazebarBottomRail__.png` (Adam Markup 02 angle: straight-on interior proof of both glazebars meeting Bottom Rail + both staff bead corners, 100% symmetric, zero dark notches)
   - `04__Captures/VG03__MitreProof_03__InteriorHeadRailCornersAndStaffBead__.png` (Adam Markup 03 angle: crisp Top-Right Staff Bead 45-deg corner, Head Rail glazing bead mitre, and flush Glazebar Head T-junction)
   - `04__Captures/VG03__MitreProof_04__ExteriorOvoloCornersAndGlazebar__.png` (Front/Exterior proof of razor-sharp 45-deg exterior ovolo corner mitre, 45-deg V-mitre exterior glazebar T-junction, and seamless routed `30_1002` Bronze hinge pocket under unchopped `20_1001` Headbeam)

---

## 8. Ready for Validator Gate V3 & Sequential Detail Library Sandbox Export

Write claim released cleanly (`bridge_claim` idle). Standing by for Validator Gate V3 inspection and MANAGER coordination on sequential `vvdl_sketchup_export_*` into Detail Library sandbox.
