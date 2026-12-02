# WORKER__CasementHinges__3dModeller - Milestone & Completion Report

- **Date:** `01-Dec-2026`
- **Role:** `WORKER__CasementHinges__3dModeller`
- **Target SketchUp Window:** `pid 57064` (`port 8385`, `Vale__DetailLibrary__FirstTestAsset__`; `pid 20288` untouched; active `.skp` left unsaved for Adam)
- **Generator Updated:** `D:/10_CoreLib__ValeCodebase/WebApps/Vale__VirtualServer/Vale__ValeVision__DetailLibrary/TEMP__AssetDump/90__AgentJob__VG03__HingesAndWindow/08__Generators/vg03_casement_hinge_gen.rb` (`su_lint.py`: `0` errors, `0` warnings)
- **Export Target:** `D:/10_CoreLib__ValeCodebase/WebApps/Vale__VirtualServer/Vale__ValeVision__DetailLibrary/TEMP__AssetDump/91__AgentJob__VG03_Rev2__ModularAndHinges/StagingLibrary` (`10__ObjectLibrary__ValeStandards` untouched)

## 1. Articulated Casement Hinge Sub-Products Built

Extended `Na__Vg03Generators::CasementHinge` (`vg03_casement_hinge_gen.rb`) with `LEAF_SUBPRODUCT_IDS`, `leaf_subproduct_meta`, `build_casement_hinge_leaf_in_op`, `build_casement_hinge_leaf_definition`, `build_all_articulated_leaves_in_op`, `build_all_articulated_leaves`, and `verify_articulated_clearance` while preserving `30_1002` and `30_1012` intact in `pid 57064`.

All 4 sub-products use `MAT613__Metal__Ironmongery__Bronze` on all faces (front and back), `MTE102__LineColour__SoftBlack__L20` on all displayed edges, `22.5 deg` curved smoothing, `0` coplanar splits, and `00__OriginPoint` on the exact pin axis `[0.0, 0.0, 0.0]`:

1. **`30_1013__Hinge__CasementVertical__FrameLeaf`** (Side-Hung Frame Leaf, stationary in `OuterFrame` of `21_1001`)
   - **Sub-groups (8 manifold solids + `00__OriginPoint`):** `SUB__FrameLeaf__Right3Knuckle`, `SUB__Knuckle__K1__Frame`, `SUB__Knuckle__K3__Frame`, `SUB__Knuckle__K5__Frame`, `SUB__ThrustWasher__W1`..`W4`.
   - **Leaf bounds (mm):** `[-6.0, 6.5, 0.0]` to `[-2.0, 52.0, 100.0]` (flat back at Left `X = -6.0 mm`, CSK front at `X = -2.0 mm`).
   - **Overall bounds (mm):** `[-6.0, -6.0, 0.0]` to `[6.0, 52.0, 100.0]`.
   - **Volume / Mesh:** `25,018.40 mm3`, `310` faces, `816` exported edges (`537` displayed hard edges), `0` audit issues.
2. **`30_1014__Hinge__CasementVertical__CasementLeaf`** (Side-Hung Casement Leaf, rotates with `SideHungCasementLeaf` in `21_1001`)
   - **Sub-groups (3 manifold solids + `00__OriginPoint`):** `SUB__CasementLeaf__Left2Knuckle` (`65-deg` bevelled inner root), `SUB__Knuckle__K2__Casement`, `SUB__Knuckle__K4__Casement`.
   - **Leaf bounds (mm):** `[2.0, 4.635, 0.0]` to `[6.0, 52.0, 100.0]` (CSK front at `X = +2.0 mm` spans `Y = 6.5..52.0 mm`; flat back at Right `X = +6.0 mm` spans `Y = 4.635..52.0 mm`).
   - **Overall bounds (mm):** `[-5.993, -5.998, 0.0]` to `[6.0, 52.0, 100.0]`.
   - **Volume / Mesh:** `21,932.09 mm3`, `182` faces, `464` exported edges (`298` displayed hard edges), `0` audit issues.
3. **`30_1015__Hinge__CasementHorizontal__FrameLeaf`** (Top-Hung Frame Leaf, stationary in `OuterFrame` of `21_1002`)
   - **Transform:** Exact `+90 deg` rotation about `+Y` of `30_1013` (`(x, y, z) -> (z, y, -x)`), matching `30_1002` line 344.
   - **Sub-groups (8 manifold solids + `00__OriginPoint`):** `SUB__FrameLeaf__Right3Knuckle`, `K1, K3, K5`, `W1..W4`.
   - **Leaf bounds (mm):** `[0.0, 6.5, 2.0]` to `[100.0, 52.0, 6.0]` (barrel `X = 0.0..100.0 mm`, flat back at Top `Z = +6.0 mm`).
   - **Overall bounds (mm):** `[0.0, -6.0, -6.0]` to `[100.0, 52.0, 6.0]`.
   - **Volume / Mesh:** `25,018.40 mm3`, `310` faces, `816` exported edges, `0` audit issues.
4. **`30_1016__Hinge__CasementHorizontal__CasementLeaf`** (Top-Hung Casement Leaf, rotates with `TopHungCasementLeaf` in `21_1002`)
   - **Transform:** Exact `+90 deg` rotation about `+Y` of `30_1014`.
   - **Sub-groups (3 manifold solids + `00__OriginPoint`):** `SUB__CasementLeaf__Left2Knuckle` (`65-deg` bevelled inner root), `K2, K4`.
   - **Leaf bounds (mm):** `[0.0, 4.635, -6.0]` to `[100.0, 52.0, -2.0]` (barrel `X = 0.0..100.0 mm`, CSK front `Z = -2.0 mm` spans `Y = 6.5..52.0 mm`, flat back at Bottom `Z = -6.0 mm` spans `Y = 4.635..52.0 mm`).
   - **Overall bounds (mm):** `[0.0, -5.998, -6.0]` to `[100.0, 52.0, 5.993]`.
   - **Volume / Mesh:** `21,932.09 mm3`, `182` faces, `464` exported edges, `0` audit issues.

**Volume & Solid Sum Parity Check:**
- `30_1013` (`8` solids, `25,018.40 mm3`) + `30_1014` (`3` solids, `21,932.09 mm3`) = `11` solids, `46,950.49 mm3` (exact match to intact `30_1012` at `11` solids, `46,950.49 mm3`).
- `30_1015` (`8` solids, `25,018.40 mm3`) + `30_1016` (`3` solids, `21,932.09 mm3`) = `11` solids, `46,950.49 mm3` (exact match to intact `30_1002` at `11` solids, `46,950.49 mm3`).

## 2. Aborted-Operation Solid Boolean Clearance Proof (`0.0 mm3`)

Executed `Na__Vg03Generators::CasementHinge.verify_articulated_clearance` inside an explicitly aborted SketchUp operation (`root_ents_before: 5`, `root_ents_after: 5`, `root_leaks: 0`, `defs_before: 295`, `defs_after: 295`, `aborted_cleanly: true`), testing all `8 x 3 = 24` solid pairs at every angle (`168` `Sketchup::Group#intersect` calls total):

| Arrangement | Stationary Frame Def | Rotating Casement Def | Pivot & Axis (SU mm) | Angle (deg) | Pairs Tested | Max Pair Intersection (`mm3`) | Total Intersection (`mm3`) | Result |
|---|---|---|---|---:|---:|---:|---:|---|
| Vertical Side-Hung (`21_1001`) | `30_1013` (8 solids) | `30_1014` (3 solids) | `[0, 0, 0]`, `[0, 0, -1]` | `0.0` | `24` | `0.0` | `0.0` | PASS |
| Vertical Side-Hung (`21_1001`) | `30_1013` (8 solids) | `30_1014` (3 solids) | `[0, 0, 0]`, `[0, 0, -1]` | `35.0` | `24` | `0.0` | `0.0` | PASS |
| Vertical Side-Hung (`21_1001`) | `30_1013` (8 solids) | `30_1014` (3 solids) | `[0, 0, 0]`, `[0, 0, -1]` | `65.0` | `24` | `0.0` | `0.0` | PASS |
| Vertical Side-Hung (`21_1001`) | `30_1013` (8 solids) | `30_1014` (3 solids) | `[0, 0, 0]`, `[0, 0, -1]` | `85.0` | `24` | `0.0` | `0.0` | PASS |
| Horizontal Top-Hung (`21_1002`) | `30_1015` (8 solids) | `30_1016` (3 solids) | `[0, 0, 0]`, `[-1, 0, 0]` | `0.0` | `24` | `0.0` | `0.0` | PASS |
| Horizontal Top-Hung (`21_1002`) | `30_1015` (8 solids) | `30_1016` (3 solids) | `[0, 0, 0]`, `[-1, 0, 0]` | `25.0` | `24` | `0.0` | `0.0` | PASS |
| Horizontal Top-Hung (`21_1002`) | `30_1015` (8 solids) | `30_1016` (3 solids) | `[0, 0, 0]`, `[-1, 0, 0]` | `45.0` | `24` | `0.0` | `0.0` | PASS |

Analytical confirmation: the `65-deg` bevelled inner root wall on `30_1014` / `30_1016` connects `(2.0, 6.5)` to `(6.0, 4.6348)` in barrel-radial coordinates, maintaining a minimum radial distance `r_min = 6.736 mm > 6.000 mm` (`+0.736 mm` radial clearance) outside the `R = 6.0 mm` knuckles (`K1, K3, K5`) and thrust washers (`W1..W4`) at every swing angle.

## 3. StagingLibrary Exports Verified

Exported via `Na__ComponentEditorTools::Na__McpDetailLibrary.Na__ComponentEditorTools__ExportDetailAsset` (`warnings: []`, column-aligned UTF-8 without BOM, `ObjectLibrary__MasterIndex__.json` updated in `StagingLibrary`, zero writes to `10__ObjectLibrary__ValeStandards`):

1. `StagingLibrary/03__Products/30_1000__IronmongeryHardware/30_1013__Hinge__CasementVertical__FrameLeaf/30_1013__Hinge__CasementVertical__FrameLeaf__ProductData__.json` + `ServerData__SourceCadFiles/30_1013__Hinge__CasementVertical__FrameLeaf__.skp` (`41,628` bytes)
2. `StagingLibrary/03__Products/30_1000__IronmongeryHardware/30_1014__Hinge__CasementVertical__CasementLeaf/30_1014__Hinge__CasementVertical__CasementLeaf__ProductData__.json` + `ServerData__SourceCadFiles/30_1014__Hinge__CasementVertical__CasementLeaf__.skp` (`30,657` bytes)
3. `StagingLibrary/03__Products/30_1000__IronmongeryHardware/30_1015__Hinge__CasementHorizontal__FrameLeaf/30_1015__Hinge__CasementHorizontal__FrameLeaf__ProductData__.json` + `ServerData__SourceCadFiles/30_1015__Hinge__CasementHorizontal__FrameLeaf__.skp` (`42,819` bytes)
4. `StagingLibrary/03__Products/30_1000__IronmongeryHardware/30_1016__Hinge__CasementHorizontal__CasementLeaf/30_1016__Hinge__CasementHorizontal__CasementLeaf__ProductData__.json` + `ServerData__SourceCadFiles/30_1016__Hinge__CasementHorizontal__CasementLeaf__.skp` (`31,102` bytes)

## 4. Candidate Lessons for MANAGER (`skill_memory.py`)

1. **Multi-window `bridge_claim` PID pinning:** When multiple SketchUp 2027 windows are open, always call `sketchup_status(select_pid: <target_pid>)` explicitly once at session start and inspect the `"pid"` field returned by `bridge_claim(action: "acquire", ...)` before running `ruby_eval`, plus assert `raise unless model.title == "<expected>"` on line 1 of `ruby_eval`. Without an explicit `select_pid` call in that MCP client process, `bridge_claim` can bind to a different open SketchUp PID than the first entry in `sketchup_status`.
2. **`bridge_claim` handoff note parameter name:** In `sketchup` MCP `1.0.50`, `bridge_claim(action: "note", ...)` takes `message: "..."` (not `note: "..."`).
3. **Pass `transaction: false` on `ruby_eval` when calling atomic generators or aborted-op proofs:** `ruby_eval` defaults to `transaction: true`, which opens an outer `model.start_operation`; pass `transaction: false` whenever invoking `C.run_atomic` or an explicit `start_operation` / `abort_operation` Boolean proof so SketchUp operations never nest.
