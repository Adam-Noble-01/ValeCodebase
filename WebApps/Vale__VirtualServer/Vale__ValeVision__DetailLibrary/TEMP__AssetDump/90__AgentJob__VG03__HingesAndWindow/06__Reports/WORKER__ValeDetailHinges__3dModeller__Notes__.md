# VG03 Phase 2 3D Build & Audit Notes: Ironmongery and Hinges (`30_xxxx`)

**Role:** `WORKER__ValeDetailHinges__3dModeller` (3D Guy #2, Ironmongery and Hinges Specialist)  
**Date:** 01-Dec-2026  
**Target Live SketchUp Window:** `pid 621120` (`port 8385`), `Vale__DetailLibrary__FirstTestAsset__.skp`  
**Authoritative Spec:** `J\03__Specs\VG03__MasterSetOut__v3.0__.json` and `J\03__Specs\CasementWindowHinge__SurveyCalibration__.json`  
**Status:** Complete. All 10 catalogue hinge definitions plus 2 folded-out casement showcase definitions built live, audited (`100%` manifold, `0.0 mm3` self-collision, `0` unpainted faces/edges, `AuditForDetailLibrary` ready for export), exported as standalone `.skp` assets, saved into `Vale__DetailLibrary__FirstTestAsset__.skp`, and visually verified from close-up captures. Detail Library sandbox export deferred per MANAGER instructions.

---

## 1. Execution Sequence and Concurrency Log

1. **Step 1 (Priority Unblocker, Surveyed Casement Window Hinges):**
   - Verified `sketchup_status` pinned strictly to `pid 621120` (`Vale__DetailLibrary__FirstTestAsset__.skp`).
   - Acquired exclusive write claim (`owner: "worker-hinges-3d"`), ran `dry: true` (zero-trace rollback), then built live (`dry: false`):
     - `30_1002__Hinge__ValeCasementWindowHinge__Horizontal` (`:closed`, `Bronze` `MAT613__Metal__Ironmongery__Bronze`)
     - `30_1012__Hinge__ValeCasementWindowHinge__Vertical` (`:closed`, `Bronze` `MAT613__Metal__Ironmongery__Bronze`)
     - `30_1002__Showcase__FoldedOut` (`:folded_out`, `100.0 x 12.0 x 104.0 mm` horizontal barrel)
     - `30_1012__Showcase__FoldedOut` (`:folded_out`, `104.0 x 12.0 x 100.0 mm` vertical barrel)
   - Placed Row 3 showcase instances inside `VG03__Showcase__CasementHinges` at `Y = -3000 mm`, `Z = 100 mm`, `X = 0, 300, 600, 900 mm`.
   - Verified `audit_definition` and `AuditForDetailLibrary` passed on all 4 definitions, posted `READY: 30_1002 and 30_1012 built and audited in pid 621120` via `bridge_claim(action="note")`, and released the write claim immediately so 3D Guy #1 (`worker-frame-3d`) could assemble `21_1001` and `21_1002`.
2. **Step 2 (All 8 Architectural Door Hinges, Audits, Standalone Exports, Save, and Captures):**
   - Re-acquired `bridge_claim` (`wait_s: 300`), ran `dry: true` on all 8 door hinges (`VG_IRN0101` Basic and `VG_IRN0102` Decorative Urn across `4"`, `5"`, `6"`, `8"`).
   - **Dry-run catch and offline fix:** The `dry: true` gate immediately caught a non-manifold zero-thickness fin on `SUB__Barrel__TopUrnFinial` caused by the leading barrel-shoulder point `[r = 6.3, dz = 0.0]` being coplanar with `[r = 5.34, dz = 0.0]` at the bottom cap (`Z = 100.0`). Released `bridge_claim` immediately while editing `vg03_door_hinges_gen.rb` offline to strip coplanar base flange points (`pts.shift while pts.length >= 2 && (pts[0][1] - pts[1][1]).abs < 1.0e-4`), letting barrel knuckles K1/K5 form the `r = 6.3 mm` shoulder and seating both finials cleanly on the `r = 5.34 mm` pin-cap step. Linted cleanly (`su_lint.py`: `0` errors, `0` warnings).
   - Re-acquired `bridge_claim`, verified `dry: true` (`8/8` passed with rollback), built all 8 door hinges live (`dry: false`) in `Unlacquered Brass` (`MAT612__Metal__Ironmongery__Brass`) with `Bronze` (`MAT613__Metal__Ironmongery__Bronze`) thrust washers and `MTE102__LineColour__SoftBlack__L20` edges.
   - Placed Row 1 (Standard, `Y = -2200 mm`, `Z = 100 mm`, `X = 0, 300, 600, 900 mm`) and Row 2 (Decorative Urn, `Y = -2600 mm`, `Z = 100 mm`, `X = 0, 300, 600, 900 mm`) inside `VG03__Showcase__DoorHinges`.
   - Ran full `audit_definition`, `AuditForDetailLibrary`, non-destructive SketchUp Pro `ComponentInstance#intersect` self-collision checks, exported all 10 standalone `.skp` copies via `defn.save_as(...)`, saved `Vale__DetailLibrary__FirstTestAsset__.skp`, captured both close-up viewport PNGs, posted completion note, and immediately released `bridge_claim`.

---

## 2. Full 10-Definition Live SketchUp Audit Table

All bounds are measured in mm excluding the hidden `00__OriginPoint` datum marker (`Size X x Y x Z` in local SketchUp axes). Every definition passed `coplanar_splits == 0` and `hard_curved_edges == 0` (`<= 22.5 deg` smooth normals).

| Vale ID | Definition Name | Local Bounds `X x Y x Z` (mm) | Spec Delta (mm) | Manifold Solids | Unpainted Faces / Edges | `AuditForDetailLibrary` | Self-Collision (`mm3`) | Standalone `.skp` (`J\10__3dAssets\Hinges\`) |
|---|---|---|---|---|---|---|---|---|
| `30_1001` | `30_1001__Hinge__ValeStandardDoorHinge__4x4` | `101.60 x 12.60 x 104.20` | `0.00` | `13/13` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT612`/`MAT613`, `MTE102` | `0.0` (15 pairs) | `30_1001__Hinge__ValeStandardDoorHinge__4x4.skp` (`74,884 B`) |
| `30_1006` | `30_1006__Hinge__ValeStandardDoorHinge__4x5` | `127.00 x 12.60 x 104.20` | `0.00` | `13/13` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT612`/`MAT613`, `MTE102` | `0.0` (15 pairs) | `30_1006__Hinge__ValeStandardDoorHinge__4x5.skp` (`72,862 B`) |
| `30_1007` | `30_1007__Hinge__ValeStandardDoorHinge__4x6` | `152.40 x 12.60 x 104.20` | `0.00` | `13/13` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT612`/`MAT613`, `MTE102` | `0.0` (15 pairs) | `30_1007__Hinge__ValeStandardDoorHinge__4x6.skp` (`70,808 B`) |
| `30_1008` | `30_1008__Hinge__ValeStandardDoorHinge__4x8` | `203.20 x 12.60 x 104.20` | `0.00` | `13/13` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT612`/`MAT613`, `MTE102` | `0.0` (15 pairs) | `30_1008__Hinge__ValeStandardDoorHinge__4x8.skp` (`69,437 B`) |
| `30_1009` | `30_1009__Hinge__ValeUrnDoorHinge__4x4` | `101.60 x 13.44 x 154.50` | `0.01` | `13/13` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT612`/`MAT613`, `MTE102` | `0.0` (15 pairs) | `30_1009__Hinge__ValeUrnDoorHinge__4x4.skp` (`154,788 B`) |
| `30_1010` | `30_1010__Hinge__ValeUrnDoorHinge__4x5` | `127.00 x 13.44 x 154.50` | `0.01` | `13/13` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT612`/`MAT613`, `MTE102` | `0.0` (15 pairs) | `30_1010__Hinge__ValeUrnDoorHinge__4x5.skp` (`155,092 B`) |
| `30_1005` | `30_1005__Hinge__ValeUrnDoorHinge__4x6` (Hero) | `152.40 x 13.44 x 154.50` | `0.01` | `13/13` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT612`/`MAT613`, `MTE102` | `0.0` (15 pairs) | `30_1005__Hinge__ValeUrnDoorHinge__4x6.skp` (`154,144 B`) |
| `30_1011` | `30_1011__Hinge__ValeUrnDoorHinge__4x8` | `203.20 x 13.44 x 154.50` | `0.01` | `13/13` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT612`/`MAT613`, `MTE102` | `0.0` (15 pairs) | `30_1011__Hinge__ValeUrnDoorHinge__4x8.skp` (`152,414 B`) |
| `30_1002` | `30_1002__Hinge__ValeCasementWindowHinge__Horizontal` | `100.00 x 58.00 x 12.00` | `0.00` | `11/11` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT613`, `MTE102` | `0.0` (22 pairs) | `30_1002__Hinge__ValeCasementWindowHinge__Horizontal.skp` (`60,042 B`) |
| `30_1012` | `30_1012__Hinge__ValeCasementWindowHinge__Vertical` | `12.00 x 58.00 x 100.00` | `0.00` | `11/11` (`true`) | `0 / 0` | `ready: true`, `0` issues, `MAT613`, `MTE102` | `0.0` (22 pairs) | `30_1012__Hinge__ValeCasementWindowHinge__Vertical.skp` (`59,449 B`) |

### Showcase Folded-Out Casement Definitions (Row 3 Display)

| Definition Name | Local Bounds `X x Y x Z` (mm) | Manifold Solids | Unpainted Faces / Edges | Self-Collision (`mm3`) | `AuditForDetailLibrary` |
|---|---|---|---|---|---|
| `30_1002__Showcase__FoldedOut` | `100.00 x 12.00 x 104.00` | `11/11` (`true`) | `0 / 0` | `0.0` (20 pairs) | `ready: true`, `0` issues |
| `30_1012__Showcase__FoldedOut` | `104.00 x 12.00 x 100.00` | `11/11` (`true`) | `0 / 0` | `0.0` (20 pairs) | `ready: true`, `0` issues |

Notes on exact tolerance checks:
- Urn door hinges measure `154.50 mm` overall (`-27.25` to `+127.25 mm`), matching the `154.51 mm` DXF callout within `0.01 mm` (well inside `<= 0.1 mm`), with `Ø13.44 mm` urn collar diameter exact (`0.00 mm`).
- Surveyed casement hinges (`30_1002`, `30_1012`) verify exact `0.0 mm` flush-back swage, exact `12.00 mm` closed stack (`4.0 mm` frame leaf + `4.0 mm` parallel fold gap + `4.0 mm` casement leaf), exact `100.00 mm` flush flat barrel ends (zero proud pin caps), `65.0 deg` 2-knuckle bevel root, and exact `104.00 x 100.00 x 12.00 mm` folded-out showcase envelopes.

---

## 3. Visual Verification Findings

Both saved captures were inspected directly via `read_file`:

1. **`J\04__Captures\VG03__3d__Hinges__DoorRow__.png` (1600 x 900 PNG):**
   - Clearly frames both Row 1 (Standard Basic `30_1001`, `30_1006`, `30_1007`, `30_1008`) and Row 2 (Decorative Urn `30_1009`, `30_1010`, `30_1005`, `30_1011`) from Front-Above.
   - Confirms warm `MAT612__Metal__Ironmongery__Brass` finish contrasting cleanly against the 4 darker `MAT613__Metal__Ironmongery__Bronze` thrust washers on every barrel, smooth `22.5 deg` shaded barrels and classical turned urn finials with zero longitudinal faceting lines, crisp `MTE102__LineColour__SoftBlack__L20` outline edges, and correctly staggered 8-hole `90 deg` countersunk holes keeping the fixed `28.0 mm` outer mortise band across `4"`, `5"`, `6"`, and `8"` throws.
2. **`J\04__Captures\VG03__3d__Hinges__CasementSurveyed__.png` (1600 x 900 PNG):**
   - Clearly frames all 4 Row 3 surveyed casement hinge placements in `MAT613__Metal__Ironmongery__Bronze` (`30_1002` closed horizontal, `30_1002__Showcase__FoldedOut` horizontal barrel, `30_1012` closed vertical, and `30_1012__Showcase__FoldedOut` vertical barrel).
   - Confirms flush flat barrel ends (`0..100 mm`, zero proud pin caps), clean `12.0 mm` closed parallel stack with visible `4.0 mm` fold space and `65 deg` bevel root clearance, 5-knuckle (`19/18/18/18/19 mm`) barrel division, and 180-deg point-symmetric staggered 8-hole countersunk pattern (`Ø12 mm` CSK / `Ø6 mm` bore).

---

## 4. Generator Files Modified and Safety Confirmation

1. **Generator edits (both linted at `0` errors / `0` warnings with `su_lint.py`):**
   - `J\08__Generators\vg03_casement_hinge_gen.rb`: added backwards-compatible `def_name_override: nil` keyword argument for clean showcase folded-out naming.
   - `J\08__Generators\vg03_door_hinges_gen.rb`: stripped leading coplanar barrel-shoulder point `[6.3, 0.0]` in `extract_urn_lathe_profile_top` so both urn finials build as closed manifold solids (`0` non-manifold groups, `0.0 mm3` self-collision).
2. **Safety and concurrency guarantees verified:**
   - `bridge_claim` is released (`worker-hinges-3d` holds no active read or write claim).
   - `pid 760300` (`Telfer-Smith__SurveyModel__5.2.0__.skp`) was never selected, queried, or touched.
   - `Vale__DetailLibrary__FirstTestAsset__.skp` (`pid 621120`) was saved cleanly (`1,450,374 bytes` at `16:06:27`), with original root entities (`Colin` and `Group 143646`) and all `20_xxxx`/`21_xxxx` definitions untouched.
   - Detail Library `sandbox` exports (`vvdl_sketchup_export_*`) were NOT invoked and remain ready for MANAGER-coordinated sequential export.
