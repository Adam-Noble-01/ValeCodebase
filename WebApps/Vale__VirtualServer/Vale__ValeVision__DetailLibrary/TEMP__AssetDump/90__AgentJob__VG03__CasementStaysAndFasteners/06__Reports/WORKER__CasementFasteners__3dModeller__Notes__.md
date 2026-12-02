# WORKER__CasementFasteners__3dModeller - Work Notes

- **Agent**: `WORKER__CasementFasteners__3dModeller`
- **Target SKP (Phase 2 only)**: `Vale__DetailLibrary__FirstTestAsset__.skp` (pid `57064`, port `8385`, NEVER save)
- **Owned Showcase Space**: `VG03__Showcase__CasementFasteners` (`Y = -4300..-4600`, `X = 0..1500`, `Z = 100` datum)

---

## 1. Milestone M1: Offline Preparation & Architecture Design (`01-Dec-2026`)

- **Live SketchUp Writes Performed**: `0` (strictly offline as instructed, waiting for MasterSetOut v1.0 freeze and MANAGER GO).
- **Reference Code Studied**:
  - `vg03_su_common.rb`: Inherited zero-root-write `ensure_definition`, `run_atomic`, DataLib v1.15.0 `MAT###`/`MTE102` loader, `00__OriginPoint` & `ROT###` helpers, 10x build-and-scale solids, `cleanup_and_smooth_edges!` (22.5 deg), `verify_solid_group!`, and `audit_definition`.
  - `vg03_casement_hinge_gen.rb`: Studied analytical manifold CSK hole punching (90-deg frustum cone + cylindrical land at 10x scale) to replicate on the fastener backplate and hook keep plate.
  - `VG03__MasterSetOut__v3.0__.json` and `ObjectLibrary21__ExistingCatalogue__Audit__.json`: Checked Vale casement window timber depth step (`CasementLeafBackD = 65.0 mm`, `InternalStaffBeadDRange = 67..92 mm`, `OuterFrameBackFaceD = 94.0 mm` = 29 mm jamb reveal step explaining Photo 8's perpendicular keep plate!) and existing placeholder `30_1003` (`Handle__BrassCasementFastener`, `VG-IRN-0210`).
- **CAD DXF & Reference Photo Analysis Completed**:
  - Parsed top fastener cluster (`entities #2..#16`) in `CAD__CasementStaysAndFasterners.dxf` at exact 1:1 mm scale (confirmed by `10" = 254.00 mm` stay dimension).
  - Generated diagnostic captures in `04__Captures/`:
    - `M1__DXF__FastenerCluster__Annotated__.png`
    - `M1__Crop__Photo4__FastenerClosed__.png`
    - `M1__Zoom__Photo4__PivotAndKeepEngaged__.png`
    - `M1__Crop__Photo8__FastenerAndKeepOpen__.png`
    - `M1__Crop__Photo8__HandleDetail__.png`
    - `M1__Crop__Photo8__HookKeepDetail__.png`
    - `M1__Zoom__Photo8__PivotAndSlots__.png`
  - Confirmed 100% symmetrical 3-zone stepped backplate (`17.54 x 53.00 mm`, bands `15.83 / 21.35 / 15.83 mm`, `D = 7.00 mm` top CSK hole + concealed symmetrical bottom CSK hole) matching across BOTH the DXF and Photos 4 & 8.
  - Identified critical handedness & variant findings: DXF shows a **right-sweeping** Traditional Pear-Drop Spoon Fastener with clevis knuckle (`#7..#16`) and integral **left-projecting** flared latch tongue (`#12/#13`), whereas Photos 4 & 8 show a **left-sweeping** Polished Chrome Locking Night-Vent Wedge Fastener (front Allen grub-screw bore, dual vertical mortise slots, perpendicular jamb-reveal Hook/Wedge Keep Plate).
- **Offline Loft Mathematics Verified**:
  - Prototype-tested the exact DXF `#11 SPLINE` sculptural 3D handle loft in Python using uniform-normal-angle elliptical cross-sections (`theta = atan2(b*sin(phi), a*cos(phi))`, `n_ring = 20`, 29 stations with cosine nose dome closure).
  - Verified results: Euler `V - E + F = 2` (100% watertight manifold), `0` non-manifold edges, `0.00 mm` Front-view X-Z silhouette error, positive volume `~6,680 mm3`, and **`0` edges > 22.5 deg** across the entire curved spoon handle body.
- **Deliverable Written**:
  - `08__Generators/VG03__CasementFasteners__BuildPlan__.md`
- **Status**: M1 COMPLETE. Holding strictly offline with zero live SketchUp writes, standing by for MANAGER's MasterSetOut v1.0 freeze and GO signal.

---

## 2. Milestone M2: Offline Parametric Ruby Generator, Static Lint & Manifold Unit Tests (`01-Dec-2026`)

- **Live SketchUp Writes Performed**: `0` (strictly offline until Gate V1/V2 pass and MANAGER issues LIVE BUILD GO).
- **Authoritative Spec Consumed**: Switched cleanly to `VG03__CasementHardware__MasterSetOut__v1.1__.json` (superseding v1.0 with V1-F2 and V1-W3 updates) and `DxfExtract__CasementStaysAndFasteners__.json` (1,554 sampled points on spline `119`, 84 on `11A`, 81 on `11B`).
- **Shared Helper Boundary**: Consumed `vg03_hw_common.rb` strictly READ-ONLY (zero edits); kept all fastener-specific 3-zone O-grid CSK plate, double-slotted locking body, uniform-normal-angle elliptical spoon handle loft, latch tongue loft, tapered wedge spur, and curved rod handle builders inside our own generator.
- **Files Authored**:
  1. `08__Generators/vg03_casement_fasteners_gen.rb` (`Na__Vg03Hw::CasementFasteners`, supporting `build_meshes_for_product`, `build_product`, `build_all_fasteners(model, build_showcase: true, dry: false)` with `audit_definition` + `find_bbox_overlaps` on all 4 products and `VG03__Showcase__CasementFasteners` layout).
  2. `08__Generators/test_vg03_casement_fasteners_offline.rb` (exhaustive pure-Ruby offline manifold, Euler, CAD Cluster A silhouette, mirror parity, mechanical clearance, pairwise triangle-intersection collision, and 22.5-deg curved dihedral test suite).
- **Offline Verification Outputs**:
  1. **Static Lint (`su_lint.py`)**: `2 Ruby files, 0 candidates for NA001. 0 errors, 0 warnings, 0 info.`
  2. **Syntax Check (`su_ruby.py syntax`)**: `Syntax: 2/2 Ruby files compile under Ruby 3.2.2.` *(Note: `su_ruby.py info` confirms SketchUp 2027's embedded `x64-ucrt-ruby340.dll` fails standalone `ruby_setup` outside SketchUp, so offline compilation/unit runs execute on SketchUp 2026's bundled Ruby 3.2.2 DLL; zero deprecated or 3.4-incompatible constructs used.)*
  3. **Pure-Ruby Manifold, Silhouette, Clearance & Dihedral Unit Tests (`su_ruby.py run test_vg03_casement_fasteners_offline.rb`)**: **`ALL OFFLINE TESTS PASSED (0 FAILURES)!`**
     - `30_1003__Fastener__Spoon__LH` (`MAT612` Brass): 7 closed manifold sub-groups (`SUB__Backplate` Euler=-2, `SUB__PivotLug` +2, `SUB__HandlePivotHead` +2, `SUB__HandleSpoonGrip` +2, `SUB__LatchTongue` +2, `SUB__FrameMounted__KeepPlate` holding `SUB__KeepPlate__Base` -2 & `SUB__KeepPlate__Hook` +2), total volume `20,353.6 mm3`, 0 open/dup edges, 0 collisions (`0.0 mm3`). Pure X-mirror of `30_1016` (`Vol_LH == Vol_RH` to `0.00 mm3`, zero negative scale).
     - `30_1016__Fastener__Spoon__RH` (`MAT612` Brass): 7 closed manifold sub-groups, total volume `20,353.6 mm3`, 0 collisions (`0.0 mm3`). Isolated fastener body matches DXF Cluster A to `0.000 mm` in X (`[-17.195..+55.208]`) and `0.022 mm` in Z (`[-83.122..+26.500]` vs `-83.144..+26.500`), Peak Y `-37.90 mm`, Backplate-to-PivotHead Y clearance `0.150 mm`, Keep Hook to Latch Tongue clearance `0.805 mm` (X) and `0.833 mm` (Y) (`>= 0.30 mm` v1.1).
     - `30_1017__Keep__Casement__Wedge` (`MAT612` Brass): 2 closed manifold sub-groups (`SUB__KeepBackplate` Euler=-2 `16.0x56.0x3.5 mm`, `SUB__KeepWedgeSpur` +2 projecting `18.50 mm` proud to `Y = -22.00 mm`), total volume `3,825.3 mm3`, 0 collisions (`0.0 mm3`).
     - `30_1018__Fastener__NightVent__LH` (`MAT615` Chrome): 6 closed manifold sub-groups (`SUB__Backplate` Euler=-2 `17.545x53.0x4.0 mm`, `SUB__PivotCollar` +2, `SUB__LockingBody` monolithic genus-2 Euler=-2 `Y = -4.2..-32.0` with Dia 8.0/5.5 CSK Allen bore & 2 full-width through-slots, `SUB__SlenderCurvedHandle` +2 peaking at `Y = -52.14 mm` & tip `Z = -87.78 mm`, `SUB__FrameMounted__WedgeKeep` holding `SUB__WedgeKeep__Base` -2 & `SUB__WedgeKeep__Spur` +2 passing cleanly through Slot 1), total volume `22,426.4 mm3`, 0 collisions (`0.0 mm3`). Clearances: Backplate-Body `0.200 mm`, Collar-Body `0.050 mm`, Keep-Backplate `2.00 mm`, Slot 1 Y `0.629 mm` (`>= 0.40 mm`), Slot 1 Z `1.333 mm` (`>= 0.50 mm`).
     - **Sculptural Curved-Skin Dihedrals (`<= 22.5 deg`)**: `HandleSpoonGrip` max `21.65 deg` (`0` > 22.5), `LatchTongue` max `22.10 deg` (`0` > 22.5), `KeepWedgeSpur` max `21.48 deg` (`0` > 22.5), `SlenderCurvedHandle` max `17.79 deg` (`0` > 22.5).
- **Status**: M2 COMPLETE. Holding strictly offline with zero live SketchUp writes, standing by for MANAGER's LIVE BUILD GO on pid `57064`.

---

## 3. Milestone M3: Live SketchUp 2027 Atomic Build & Verification (`01-Dec-2026`)

- **Target Verified**: `Vale__DetailLibrary__FirstTestAsset__.skp` (pid `57064`, port `8385`, SketchUp `27.0.267`, Ruby `3.4.9`, NEVER saved, pid `20288` untouched).
- **Bridge Claim Discipline**: Acquired exclusive write lock (`owner: "fasteners-3d"`, `wait_s: 300`), completed dry-run + live build + read-only verification, released immediately (`next_in_queue: "validator"`), and posted handoff note `READY FOR GATE V3-B: 30_1003, 30_1016, 30_1017, 30_1018 + VG03__Showcase__CasementFasteners`.
- **Dry-Run Pre-Flight Discovery & Fix**:
  - First live dry-run caught `SUB__WedgeKeep__Spur` failing SketchUp's post-cleanup `manifold?` check because 6 collinear intermediate rings along the straight tapered wedge shank had micro-twist below SketchUp's `samedirection?` tolerance, causing `cleanup_and_smooth_edges!` to erase non-planar skin diagonals.
  - Replaced the 6 collinear shank rings with a single clean linear taper span in `build_wedge_keep_spur_mesh`, re-verified `su_lint.py` (`0 errors, 0 warnings, 0 info`) and offline Ruby unit tests (`ALL OFFLINE TESTS PASSED (0 FAILURES)`), and re-ran live dry-run (`dry: true`): **`ok: true`**, `rolled_back: true`, `root_before: 6 == root_after_dry: 6`, `active_path_empty: true`.
- **Atomic Live Build (`dry: false`) Results**:
  - `live_ok`: `true`, `root_before`: `6` -> `root_after`: `7` (`root_delta_ok: true`, zero root leaks), `active_path_empty`: `true`.
  - Showcase Group: `VG03__Showcase__CasementFasteners` (`persistent_id: 6191440`), world bounds `min: [24.792, -4402.143, 97.222] mm`, `max: [697.0, -4345.0, 213.0] mm`.
  - All 4 Definitions & Showcase Instances (`22/22` manifold solids, `0` non-manifold, `0` unpainted faces, `0` unpainted edges, `0` coplanar splits, `0` hard curved edges, hidden `00__OriginPoint` on all 4, `0` ROT helpers, `Na__DetailLibrary` attributes stamped):
    1. `30_1003__Fastener__Spoon__LH` (`def_pid: 6160518`, `SHOWCASE__30_1003__Fastener__Spoon__LH` `inst_pid: 6191441`): `7` solids, `20,353.64 mm3`, local bbox `[-55.208, -37.897, -83.122]..[33.0, 5.0, 27.0]`, world bbox `[24.792, -4387.897, 101.878]..[113.0, -4345.0, 212.0]`, `audit.ok: true`.
    2. `30_1016__Fastener__Spoon__RH` (`def_pid: 6168532`, `SHOWCASE__30_1016__Fastener__Spoon__RH` `inst_pid: 6191442`): `7` solids, `20,353.64 mm3`, local bbox `[-33.0, -37.897, -83.122]..[55.208, 5.0, 27.0]`, world bbox `[247.0, -4387.897, 101.878]..[335.208, -4345.0, 212.0]`, `audit.ok: true`.
    3. `30_1017__Keep__Casement__Wedge` (`def_pid: 6176546`, `SHOWCASE__30_1017__Keep__Casement__Wedge` `inst_pid: 6191443`): `2` solids, `3,826.70 mm3`, local bbox `[-8.0, -22.0, -28.0]..[8.0, 5.0, 28.0]`, world bbox `[492.0, -4372.0, 157.0]..[508.0, -4345.0, 213.0]`, `audit.ok: true`.
    4. `30_1018__Fastener__NightVent__LH` (`def_pid: 6179142`, `SHOWCASE__30_1018__Fastener__NightVent__LH` `inst_pid: 6191444`): `6` solids, `22,427.84 mm3`, local bbox `[-33.242, -52.143, -87.778]..[17.0, 5.0, 26.5]`, world bbox `[646.758, -4402.143, 97.222]..[697.0, -4345.0, 211.5]`, `audit.ok: true`.
- **Status**: M3 LIVE BUILD COMPLETE & HANDED OVER FOR GATE V3-B & V4-B. Holding ready for any Validator findings.
