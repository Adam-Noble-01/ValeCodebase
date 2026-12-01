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
