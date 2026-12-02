# WORKER__CasementStays__3dModeller - Engineering Notes

- **Agent:** `WORKER__CasementStays__3dModeller`
- **Job Folder:** `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__CasementStaysAndFasteners`
- **Target Model (Phase 2 only):** `Vale__DetailLibrary__FirstTestAsset__.skp` (pid `57064`, port `8385`)

---

## 1. Milestone M1 - Offline Prep & Architecture (01-Dec-2026)

- **SketchUp Writes:** `0` (strictly offline prep; awaiting `VG03__MasterSetOut__v1.0__.json` freeze and MANAGER GO).
- **References Studied:**
  1. Previous VG03 generators: `vg03_su_common.rb`, `vg03_casement_hinge_gen.rb`, `vg03_door_hinges_gen.rb`.
  2. DataLib v1.15.0 `MAT612..MAT617` ironmongery swatches and `MTE102__LineColour__SoftBlack__L20`.
  3. `DXF__Overview__.png`, `Image01__UserUpload__CadPreview.jpg`, `Photos__ContactSheet__.jpg`, and full-resolution close-up crops of `IMG_6d6c45c8`, `IMG_34fe0391`, `IMG_f0c760e2`, `IMG_6d439dd9`.
  4. Offline read-only entity inspection of `CAD__CasementStaysAndFasterners.dxf` (Cluster 1: 33 entities; Cluster 2: 17 entities).
- **Key Geometric Findings:**
  1. Family A Left End View (`[18]`, `[20]`, `[44]`..`[48]`) aligns the vertical pivot axis, stay bar, and stay pins cleanly on `Y_cl = 13.00 mm` from the flat casement mounting face (`13.0 + 7.0 = 20.00 mm` exact ear nose match).
  2. The four `9.00 mm` wide x `1.00 mm` deep top dips on Family A's Front Elevation (`[38]` vertices 35..42, `33.00 mm` pitch) are concave scallops caused by `dia 9.00 mm` vertical peg through-holes intersecting a `15.00 mm` wide crowned bar (`R_crown = 10.625 mm` yields an exact `1.000 mm` dip).
  3. The tapered stay pins (`dia 8.91 mm` base to `7.00 mm` top) naturally sit inside the `dia 9.00 mm` holes with `0.215 mm` (Hole 1) to `0.405 mm` (Tip Eye) radial clearance, yielding `0.0 mm3` collisions.
  4. Family A's Left End View `[18]` specifies a `16.56 mm` wide flared spoon with a `1.88 mm` deep concave top thumb dish (`bulge = +0.278`), matching `IMG_6d6c45c8` and `IMG_34fe0391`; offline mathematical verification against `[38]` confirms `2.11 mm` minimum solid centre brass thickness across the crest (zero self-intersection).
  5. Family B's sliding bar (`254.00 mm` exact 10", `7.00 mm` tall) fits inside the `7.19 mm` vertical ear gap (`0.095 mm` top/bottom clearance) and passes through a real rectangular through-tunnel (`7.40 x (bar_w + 0.40) mm`) in the saddle housing (`0.20 mm` clearance on all four sides, `0.0 mm3` collision).
- **Deliverables Produced:**
  1. `08__Generators\VG03__CasementStays__BuildPlan__.md` - complete 3D solid decomposition, zero-collision clearance budget, hard-geometry algorithms (O-grid holed crowned bar, 3D swan-neck concave-dished spoon loft, hollow saddle tunnel), shared helper spec, and 7 concrete questions for MasterSetOut v1.0.
  2. `08__Generators\vg03_hw_common.rb` - reusable SketchUp 2027 Ruby 3.2 hardware helper module (`Na__Vg03Hw::Common`) extending `vg03_su_common.rb` with `add_holed_plate_solid`, `add_chamfered_extruded_solid`, axis-flexible `add_revolved_solid`, `add_revolved_threaded_stem`, `add_lofted_solid`, `MeshBuilder` (in-memory half-edge manifold validator + `PolygonMesh` 10x emitter), and `find_bbox_overlaps`. Offline static lint passed cleanly (`0` non-ASCII chars, `0` bracket errors, `162/162` keyword balance).
- **Status:** Standing by offline for MANAGER's `VG03__MasterSetOut__v1.0__.json` freeze and GO.

---

## 2. Milestone M2 - Offline Generator & Pure-Ruby Manifold Verification (01-Dec-2026)

- **SketchUp Writes:** `0` (offline generator + pure-Ruby verification only; standing by for MANAGER LIVE BUILD GO).
- **Authoritative Spec Consumed:** `03__Specs\VG03__CasementHardware__MasterSetOut__v1.1__.json` + `02__Research\DxfExtract__CasementStaysAndFasteners__.json` (100% data-driven, zero hardcoded magic numbers).
- **Shared Helper Compatibility:** `08__Generators\vg03_hw_common.rb` kept completely untouched and backward-compatible for `WORKER__CasementFasteners__3dModeller`.
- **Generator Authored:** `08__Generators\vg03_casement_stays_gen.rb` (`Na__Vg03Hw::CasementStays`), implementing:
  1. `30_1004__Stay__PegSpoon__10in` (12 manifold solids, monolithic genus-7 `SUB__StayArm__CastBrass` with forked clevis, hourglass side waist, `Z = 4.05 mm` rest lug, 4 crowned O-grid `dia 9.0 mm` peg holes, 3D swan-neck concave-dished spoon loft, `dia 14.106 / 9.0 mm` terminal tip ring eye, plus 2 tapered sill pins on bevelled CSK plates).
  2. `30_1013__Stay__PegSpoon__12in` (12 manifold solids, monolithic genus-8 `SUB__StayArm__CastBrass` with Hole 1 and Inner Sill Pin anchored at `X = 72.5 mm` per V1-F4 so the rest lug sits cleanly over the Inner Pin Plate, 5 straight-bar peg holes at `33.0 mm` pitch + terminal tip eye = 6 holes total).
  3. `30_1014__Stay__Sliding__10in` (15 manifold solids on `Y_cl = -16.0 mm` per V1-F1, `253.995 mm` bar, hollow rectangular through-tunnel saddle housing with `+0.20 mm/side` clearance, exact `46.309 mm` vertical stack per V1-W2, thumbwheel clearing `Y = 0` timber by `+2.384 mm`).
  4. `30_1015__Stay__Sliding__12in` (15 manifold solids, `304.795 mm` bar stretched `+50.8 mm` Left, rest pin kept `36.0 mm` from free tip with `+0.05 mm` underside clearance).
  5. `build_all_stays(model, place_showcase: true, dry: false)` with `ensure_definition`, single-undo `run_atomic`, `dry: true` zero-trace rollback, `audit_definition`, `find_bbox_overlaps`, and exact showcase placement inside `VG03__Showcase__CasementStays`.
- **Offline Gate Results (55/55 Passed, 0 Failures):**
  1. `su_lint.py` (`vg03_hw_common.rb` + `vg03_casement_stays_gen.rb`): `0 errors, 0 warnings, 0 info`.
  2. `su_ruby.py syntax`: `2/2 Ruby files compile under Ruby 3.2.2`.
  3. Pure-Ruby `MeshBuilder` manifold & Euler proof:
     - `30_1004` arm: `V=1896, E=5724, F=3816`, `V-E+F=-12` (exact genus 7), `0` open edges, `0` duplicate edges, `0` degenerate triangles (`min_area=0.125 mm2`), `vol=20,103.85 mm3`.
     - `30_1013` arm: `V=2050, E=6192, F=4128`, `V-E+F=-14` (exact genus 8), `0` open edges, `0` duplicate edges, `0` degenerate triangles (`min_area=0.125 mm2`), `vol=25,298.93 mm3`.
  4. Full mock `build_all_stays` + DXF 3D bounding-box parity (`<= 0.10 mm`):
     - `30_1004`: `X[-22.500..265.447], Y[-21.298..0.000], Z[0.000..35.469]` (`max_err = 0.0204 mm`, `12` solids, `vol = 33,212.02 mm3`, `audit ok = true`).
     - `30_1013`: `X[-22.500..316.247], Y[-21.298..0.000], Z[0.000..35.469]` (`max_err = 0.0204 mm`, `12` solids, `vol = 38,407.09 mm3`, `audit ok = true`).
     - `30_1014`: `X[-247.502..23.501], Y[-29.616..0.000], Z[0.000..46.309]` (`max_err = 0.0000 mm`, `15` solids, `vol = 42,039.33 mm3`, `audit ok = true`).
     - `30_1015`: `X[-298.302..23.501], Y[-29.616..0.000], Z[0.000..46.309]` (`max_err = 0.0000 mm`, `15` solids, `vol = 46,310.19 mm3`, `audit ok = true`).
  5. Analytical inter-part clearances verified (`0.0 mm3` collisions across all 54 sub-groups): vertical/horizontal pin radial `+0.10 mm`, fork slot `+0.15 mm/side`, rest lug `+0.05 mm`, tapered sill pins `+0.213 mm` (Hole 1) & `+0.403 mm` (Tip Eye), sliding ear gap `+0.097 mm/side`, hollow saddle tunnel `+0.20 mm/side`, rest pin `+0.05 mm`.
- **Status:** Ready for live dry-run + atomic SketchUp build on pid `57064` once MANAGER sends LIVE BUILD GO.

---

## 3. Milestone M3 - Live SketchUp 2027 Pro Build & Self-Audit (01-Dec-2026)

- **Target Model:** `Vale__DetailLibrary__FirstTestAsset__.skp` (pid `57064`, port `8385`, SketchUp `27.0.267`, Ruby `3.4.9`). Never saved; pid `20288` untouched; `active_path == []`.
- **Write Lock:** Acquired `bridge_claim(mode="write", owner="stays-3d")`, executed dry-run + live atomic commit + read-only verification, released immediately (`released: true`), and logged handoff note `READY FOR GATE V3-A: 30_1004, 30_1013, 30_1014, 30_1015 + VG03__Showcase__CasementStays`.
- **Live Dry-Run Refinements (2 tiny SketchUp strict-API fixes in `vg03_casement_stays_gen.rb`; `vg03_hw_common.rb` remained untouched):**
  1. Made `SUB__MountPlate__Backplate` top inset loop strictly concentric with outer arc centres (`r_in = r_arc - bevel_f`) so every bevel quad is 100% mathematically planar for SketchUp `add_face`.
  2. Replaced `rounded_rect_loop_2d` on sill pin stadium plates with an exact 2-semicircle `stadium_loop` eliminating the `0.002 mm` equator duplicate vertex merge at `10x` scale.
  3. Re-ran live dry-run (`dry: true`): `root_before = 5 -> root_after = 5`, `root_unchanged = true`, `rolled_back = true`, `audit ok = true` on all 4 stays.
- **Live Atomic Commit (`"VG03 Build Casement Stays 30_1004..30_1015"`):**
  - `build_ok = true`, `root_count = 6` (`VG03__Showcase__CasementStays` added; zero loose root leaks), `active_path = []`.
  - Showcase container `VG03__Showcase__CasementStays` (`persistent_id = 5872443`), world bbox `min[-22.500, -3879.616, 95.000] .. max[773.501, -3545.000, 146.309]` (note `+/-5.0 mm` margin on `Z_min` and `Y_max` is from the hidden `5.0 mm` `00__OriginPoint` helper triad at `(0,0,0)`).
  - Live Definitions & Showcase Instances:
    1. `30_1004__Stay__PegSpoon__10in` (guid `ace82a13-4091-4af6-af7e-43a02d751b48`, instance `SHOWCASE__30_1004__PegStay__10in` pid `5872444` at `[0.0, -3550.0, 100.0]`): `12` manifold solids, `vol = 32,768.25 mm3`, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges, hidden `00__OriginPoint`, `audit ok = true`, world bbox `[-22.500, -3571.298, 95.000] .. [265.447, -3545.000, 135.469]`.
    2. `30_1013__Stay__PegSpoon__12in` (guid `c2af9348-978b-41e9-a0f6-d01c2828ad71`, instance `SHOWCASE__30_1013__PegStay__12in` pid `5872445` at `[450.0, -3550.0, 100.0]`): `12` manifold solids, `vol = 37,963.33 mm3`, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges, hidden `00__OriginPoint`, `audit ok = true`, world bbox `[427.500, -3571.298, 95.000] .. [766.247, -3545.000, 135.469]`.
    3. `30_1014__Stay__Sliding__10in` (guid `805cedff-e5ab-45f9-8f68-c8d0a911cda8`, instance `SHOWCASE__30_1014__SlidingStay__10in` pid `5872446` at `[250.0, -3850.0, 100.0]`): `15` manifold solids, `vol = 40,879.77 mm3`, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges, hidden `00__OriginPoint`, `audit ok = true`, world bbox `[2.498, -3879.616, 95.000] .. [273.501, -3845.000, 146.309]`.
    4. `30_1015__Stay__Sliding__12in` (guid `501078a9-848a-496b-a56f-bf5ae4611d5f`, instance `SHOWCASE__30_1015__SlidingStay__12in` pid `5872447` at `[750.0, -3850.0, 100.0]`): `15` manifold solids, `vol = 45,150.63 mm3`, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges, hidden `00__OriginPoint`, `audit ok = true`, world bbox `[451.698, -3879.616, 95.000] .. [773.501, -3845.000, 146.309]`.
- **Status:** Ready for Validator Gate V3-A.

---

## 4. Surgical Fix V3A-F1 & BugSplat Incident Report (01-Dec-2026)

- **Root Cause & Offline Fix Verified:**
  1. Curved the final spoon-neck junction ring (`x_neck_flat = x_eye - rx_eye - 0.50` -> `mid_junc_pts` -> exact circular `120..240 deg` outer rim `r = 5.553 mm` top/bottom, `7.053 mm` equator) so zero quads fold across the `dia 9.0 mm` bore or intersect `SUB__SillPin__OuterPost` (`min_clr_OuterPin = +0.3649 mm`).
  2. Tightened straight-bar peg hole bay half-width from `10.0 mm` to `8.0 mm` with 32-segment O-grid rings (`<= 14 deg` chords), eliminating a `181.50 -> 180.245 mm` backward fold after Hole 4 and raising sampled `min_clr_InnerPin` to `+0.1744 mm`.
  3. Strict offline all-pairs 3D triangle self-intersection check passed with `0` self-intersections across both `30_1004` (`4,264` tris, Euler `-12`) and `30_1013` (`4,688` tris, Euler `-14`).
  4. `su_lint.py` = `0 errors, 0 warnings, 0 info`; `su_ruby.py syntax` = `1/1 compile`; live `dry: true` on pid `57064` passed (`root_before = 7 -> root_after = 7`, `audit ok = true` on both `30_1004` & `30_1013`).
- **Live Commit BugSplat Incident (`18:46:51`):**
  - During the post-commit Pro Solid Boolean test block, calling `tmp_grp.entities.add_group(inst_a); inst_a.explode; ga.intersect(gb)` inside a non-active `Group` entities collection triggered a SketchUp 2027 C++ BugSplat (`BsSndRpt64` pid `118544`), closing pid `57064` (`Vale__DetailLibrary__FirstTestAsset__.skp`).
  - Pid `20288` (`Lebiest`) was NOT touched (`sketchup_status` had briefly defaulted to `20288`; our claim on `20288` was released immediately with zero model touches before switching to `57064`).
  - `Vale__DetailLibrary__FirstTestAsset__.skp` (`17:29:44`, 1,438,729 bytes) is intact on disk.
  - Standing by for MANAGER instructions on re-opening `Vale__DetailLibrary__FirstTestAsset__.skp` and running a clean 1-step `build_all_stays` rebuild (using safe `copy` / `solid_boolean` tool instead of `add_group(inst); inst.explode` for any boolean check).

---

## 5. V3A-F1 Live Atomic Fix Applied on Recovered Pid 117288 (01-Dec-2026)

- **Target Model:** `Vale__DetailLibrary__FirstTestAsset__Recovered__.skp` (pid `117288`, port `8385`, SketchUp `27.0.267`, Ruby `3.4.9`). Never saved; pid `20288` untouched; zero inline Boolean calls.
- **Execution:** Acquired `bridge_claim(mode="write", owner="stays-3d")` on pid `117288`, ran `Na__Vg03Hw::CasementStays.build_all_stays(model, place_showcase: true, dry: false)` cleanly in one atomic operation (`17.2 s`), verified read-only `audit_definition` on all 4 stays + `root_count == 7` + `active_path == []`, released claim immediately (`released: true`), and logged handoff note `V3A-F1 FIXED ON PID 117288: ready for Gate V3-A-R2 & V4-A-R2`.
- **Live Verification Summary (pid 117288):**
  - `root_count = 7` (all 3 prior VG03 items + Window Maquettes `21_1001/1002` + `VG03__Showcase__CasementFasteners` preserved untouched; `VG03__Showcase__CasementStays` pid `5872443`).
  1. `30_1004__Stay__PegSpoon__10in` (guid `cf904d9d-0124-43f9-bff4-e987a329697a`, instance `6506867` at `[0, -3550, 100]`): `12` manifold solids, `vol = 32,671.28 mm3`, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges, hidden `00__OriginPoint`, `audit ok = true`, world bbox `[-22.500, -3571.298, 95.000] .. [265.447, -3545.000, 135.468]`.
  2. `30_1013__Stay__PegSpoon__12in` (guid `ac1ab1b8-4a06-4c6f-9840-4770e49eae6f`, instance `6506868` at `[450, -3550, 100]`): `12` manifold solids, `vol = 37,857.55 mm3`, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges, hidden `00__OriginPoint`, `audit ok = true`, world bbox `[427.500, -3571.298, 95.000] .. [766.247, -3545.000, 135.468]`.
  3. `30_1014__Stay__Sliding__10in` (guid `950561b1-b262-4087-bdd1-c74e247d80ea`, instance `6506869` at `[250, -3850, 100]`): `15` manifold solids, `vol = 40,879.77 mm3`, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges, hidden `00__OriginPoint`, `audit ok = true`, world bbox `[2.498, -3879.616, 95.000] .. [273.501, -3845.000, 146.309]`.
  4. `30_1015__Stay__Sliding__12in` (guid `81e74dc7-d80f-4442-9767-296722aa3b79`, instance `6506870` at `[750, -3850, 100]`): `15` manifold solids, `vol = 45,150.63 mm3`, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges, hidden `00__OriginPoint`, `audit ok = true`, world bbox `[451.698, -3879.616, 95.000] .. [773.501, -3845.000, 146.309]`.
- **Status:** Ready for Validator Gate V3-A-R2 & V4-A-R2.
