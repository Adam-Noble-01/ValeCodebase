# VG03 Vale Detail Library: Casement Stays & Fasteners — Final Manager Report

- **Date:** 01-Dec-2026
- **Session:** `MANAGER__ValeDetailLibrary__CasementStaysAndFasteners`
- **Active Run Window:** `17:41` to `19:05 UTC` (~84 min wall-clock)
- **Target SketchUp Model (Open & Unsaved):** `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\Vale__DetailLibrary__FirstTestAsset__Recovered__.skp` (`pid 117288`, port `8385`, recovered zero-loss from SketchUp's `18:42:44` autosave; original `Vale__DetailLibrary__FirstTestAsset__.skp` on disk untouched; `pid 20288` Lebiest untouched)
- **IdeaSpace Visual Handover:** `VG03 / Workspace` (`BRD_d66ebdf0`), region `RGN_b855967a` (`HANDOVER |  CasementStaysAndFasteners_AsBuilt`, `0` overlaps) + yellow `@Adam` sticky `STK_e190d44f`
- **Authoritative Spec:** `03__Specs\VG03__CasementHardware__MasterSetOut__v1.1__.json`
- **Shared Error Console:** `06__Reports\VG03__CasementHardware__ErrorConsole__.md` (**ALL 5 QC GATES V0 TO V4 PASS, 0 OPEN FAILs**)

---

## 1. What Was Built (8 Detail Library Products, 76 Manifold Solids)

All 8 ironmongery products live as reusable `30_NNNN__<Slug>` ComponentDefinitions (`slug <= 23 chars`) stamped with `Na__DetailLibrary` attributes, hidden `00__OriginPoint` at `(0, 0, 0)`, DataLib v1.15.0 `MAT###` faces and `MTE102__LineColour__SoftBlack__L20` edges, staged in two clean non-overlapping showcase groups south of existing hinge rows (`root_count == 7`, `active_path == []`, `0` root leaks):

### 1.1 `VG03__Showcase__CasementStays` (`pid 5872443`, `Y = -3550 / -3850`, `Z = 100`)

| ValeId | DefinitionName | Instance ID | Finish | Solids | Volume (mm3) | Pro Booleans | CAD A/B Median |
|---|---|---:|---|---:|---:|---|---:|
| `30_1004` | `30_1004__Stay__PegSpoon__10in` | `6506867` | `MAT612` Brass | 12 | `32,671.28` | `13/13` (`0.000 mm3`) | `0.018 mm` Front / `0.009 mm` End |
| `30_1013` | `30_1013__Stay__PegSpoon__12in` | `6506868` | `MAT612` Brass | 12 | `37,857.55` | `13/13` (`0.000 mm3`) | `<= 0.019 mm` (+50.800 mm exact) |
| `30_1014` | `30_1014__Stay__Sliding__10in` | `6506869` | `MAT612` Brass | 15 | `40,879.77` | `14/14` (`0.000 mm3`) | `0.017 mm` (`dX <= 0.0002 mm`) |
| `30_1015` | `30_1015__Stay__Sliding__12in` | `6506870` | `MAT612` Brass | 15 | `45,150.63` | `14/14` (`0.000 mm3`) | `<= 0.0005 mm` (+50.800 mm exact) |

### 1.2 `VG03__Showcase__CasementFasteners` (`pid 6191440`, `Y = -4350`, `Z = 185`)

| ValeId | DefinitionName | Instance ID | Finish | Solids | Volume (mm3) | Pro Booleans | CAD A/B Median |
|---|---|---:|---|---:|---:|---|---:|
| `30_1003` | `30_1003__Fastener__Spoon__LH` | `6191441` | `MAT612` Brass | 7 | `20,353.64` | `6/6` (`0.000 mm3`) | `0.008 mm` (`dX = 0.0000 mm`) |
| `30_1016` | `30_1016__Fastener__Spoon__RH` | `6191442` | `MAT612` Brass | 7 | `20,353.64` | `6/6` (`0.000 mm3`) | `0.008 mm` (`dX = 0.0000 mm`) |
| `30_1017` | `30_1017__Keep__Casement__Wedge` | `6191443` | `MAT612` Brass | 2 | `3,826.70` | `1/1` (`0.000 mm3`) | Photo 8 (`P8_04`) verified |
| `30_1018` | `30_1018__Fastener__NightVent__LH` | `6191444` | `MAT615` Chrome | 6 | `22,427.84` | `5/5` (`0.000 mm3`) | Photos 4 & 8 verified |

---

## 2. Key Engineering Decisions & Deviations

1. **DXF Unit Scale Proven (`1.0 DXF unit = 1.0 mm`):** Despite `$INSUNITS = 1` in `CAD__CasementStaysAndFasterners.dxf`, Dimensions `10E` (`253.995 mm`) and `10F` (`252.425 mm`) proved exact 1:1 mm drafting.
2. **Both CAD Fastener & Showroom Night-Vent Modelled:** DXF Cluster A shows the Traditional Spoon-End Fastener (Croft 1798), while Showroom Photos 4 & 8 show Vale's Polished Chrome Locking Double-Night-Vent Fastener (Croft 1797L) with jamb Wedge Keep. Both were delivered (`30_1003` LH, `30_1016` RH, `30_1017` standalone Wedge Keep, `30_1018` Showroom Night-Vent LH) so Adam has complete coverage.
3. **Canonical `-Y` Projection Frame:** Flat mounting backplates sit on `Y = 0` projecting toward `-Y` (Front), giving 1:1 Front Elevations and Detail Library hero thumbnails while `+Y` interior window mounting is a rigid 180-deg Z-rotation (`det = +1`, preserving true LH/RH handedness).
4. **MasterSetOut v1.1 Mechanical Refinements (from Validator Gate V1):**
   - Shifted Sliding Stay `Y_cl` to `-16.0 mm` (`ClevisTotalProjection = 23.0 mm`) so the `Ø27.232 mm` thumbwheel clears `Y = 0` timber by `+2.384 mm` while the `18 mm` saddle plate stays inside Vale's `25 mm` bullnose staff bead.
   - Kept Peg Stay `12"` (`30_1013`) Hole 1 & Inner Sill Pin at exact `10"` DXF `X = 72.5 mm` (`5` bar holes `[54, 87, 120, 153, 186]` + tip eye) so the underside rest lug remains `8.0 mm` inside the inner pin plate.
   - Set Peg Stay `TerminalEyeOuterDia = 14.106 mm` (`0.000 mm` overshoot on exact DXF `228.000 mm` tip) and `SpoonConcaveScoopDepth = 1.950 mm` (`2.074 mm` net centreline crest wall).
   - Specified Night-Vent (`30_1018`) full-width through-slots (`X = -7.5..+7.5`, `Y = -14/-24`, `Z = -17.5`) sitting cleanly below the `Z = -4.0` Allen lock bore with `+0.629 mm` Y and `+1.333 mm` Z clearance around the Slot 1 wedge spur.

---

## 3. Verification Evidence

- **Gates V0..V4:** `5/5` PASS, `0` open FAILs (`V1-F1..V1-F4` closed in `MasterSetOut v1.1`; `V3A-F1` closed in Gate V3-A-R2).
- **Manifold & Edges:** `76/76` manifold solids, `0` unpainted faces, `0` unpainted edges, `0` coplanar split edges, `0` hard curved edges `<= 22.5 deg`, `8/8` hidden `00__OriginPoint` at `(0, 0, 0)`.
- **Pro Solid Booleans:** `72/72` AABB candidate pairs (`400` total pairs) = `0.000000 mm3` collision.
- **Detail Library Export Audit:** `8/8` `vvdl_sketchup_audit(pid: 117288)` -> `ok: true, ready_for_export: true, issues: []`.
- **CAD Fidelity Overlays & Renders:** All Red-over-Blue overlays (`05__AB__Checks\`) and multi-angle close-ups (`04__Captures\`) visually verified by both Validator and Manager, and posted to IdeaSpace `RGN_b855967a` (`0` overlaps, verified screenshot `04__Captures\IdeaSpace__HandoverRegion__Verified__.png`).
- **Offline Generators:** `08__Generators\vg03_hw_common.rb`, `vg03_casement_stays_gen.rb`, and `vg03_casement_fasteners_gen.rb` all pass `su_lint.py` (`0` errors/warnings) and SketchUp 2027 Ruby 3.4.9 syntax compile.

---

## 4. Team Performance & Debrief Highlights

| Session | Role | Complexity | Active Window | Result |
|---|---|---|---:|---|
| `MANAGER__ValeDetailLibrary__CasementStaysAndFasteners` | Orchestrator | L | `17:41-19:05` (~84 min) | GOOD: 0 open FAILs, 90 s zero-loss autosave recovery, clean IdeaSpace handover |
| `ASSISTANT__CasementHardware__Researcher` | DXF + Photos + ValeSpec | M | `17:46-18:03` (~17 min) | GOOD: 67/67 DXF entities, 7 zoom plots, 19 photo crops, Croft 1759/1884/1798/1797L match |
| `WORKER__CasementStays__3dModeller` | 4 Stays (54 solids) | L | `17:46-18:51` (~55 min active) | MIXED then GOOD: exact genus-7/8 O-grid + sliding stays spotless; fixed V3A-F1 cleanly; inline Boolean triggered pid 57064 BugSplat |
| `WORKER__CasementFasteners__3dModeller` | 4 Fasteners (22 solids) | L | `17:46-18:36` (~42 min active) | GOOD: zero-rework first-pass live Gate V3-B/V4-B PASS, 0.008 mm median CAD A/B, 0 curved edges > 22.5 deg |
| `VALIDATOR__CasementHardware__QualityControl` | Gates V0..V4 QC | L | `17:46-19:01` (~75 min span) | GOOD (MVP): caught 4 mechanical clashes in V1, V3A-F1 folded eye clash in V3-A, cross-job `30_1013..30_1016` clash, and pid 20288 switch |

---

## 5. What Went Wrong & How It Was Resolved

1. **SketchUp `pid 57064` BugSplat (`18:46:51Z`):** Triggered by an inline worker Pro Boolean check calling `non_active_group.entities.add_group(inst); inst.explode; ga.intersect(gb)` after committing `V3A-F1`. Resolved cleanly within 90 seconds by archiving SketchUp's `18:42:44` autosave to `07__RecoveryCopies\` and opening `Vale__DetailLibrary__FirstTestAsset__Recovered__.skp` (`pid 117288`) beside the original (preserving 100% of `VG03_Rev2` maquettes + all Gate-PASS Fasteners + Stays), then running `V3A-F1` atomically with zero inline Booleans.
2. **External `select_pid` Flip to `pid 20288` (`18:52Z`):** A concurrent `Lebiest` session switched the shared SketchUp MCP server to `pid 20288`. Validator halted instantaneously on read-only check with zero touches to Lebiest, and completed Gate V3-A-R2 & V4-A-R2 directly against `pid 117288` via `su_bridge.py call --pid 117288` + line-1 `model.title` Ruby guard.
3. **Cross-Job `30_1013..30_1016` Prefix Overlap:** Concurrent job `VG03_Rev2` added `30_1013..30_1016__Hinge__*` on the same SKP. All full SketchUp DefinitionNames are disjoint (zero overwrite), and renumbering before Detail Library promotion is queued as Question 1 below.

---

## 6. Lessons Recorded & Tooling Gaps

- **5 new lessons recorded via `skill_memory.py add` (uncommitted):**
  - `10-mcp-sketchup-3d-modeling-expert`: non-active `add_group + explode + intersect` BugSplat prohibition; multi-window `su_bridge.py call --pid <PID>` + `model.title` guard; pure-Ruby `MeshBuilder` uniform-normal ellipse sampling, straight-shank non-subdivision, and offline 3D triangle self-intersection checks.
  - `66-vgh-vale-detail-library`: concurrent `30_NNNN` prefix reservation & Gate V2/V3 live prefix re-check; DXF `DIMENSION` scale proof + canonical `-Y` hardware datum convention.
- **Top Tooling Gaps for Future Plugin/Kit Upgrades:**
  1. Optional explicit `pid:` parameter on SketchUp MCP tools (`ruby_eval`, `view_capture`, `outliner_tree`) to eliminate cross-session `select_pid` clashes.
  2. Built-in read-only MCP `collision_audit` tool (zero-explode pairwise Pro Solid Boolean matrix inside an aborted op) and reusable Red-over-Blue DXF-vs-3D overlay CLI.
  3. Shared `ezdxf` cluster/zoom extractor script and SketchUp 2027 Ruby 3.4 standalone boot support in `su_ruby.py`.

---

## 7. Questions for Adam

1. **Cross-Job `30_1013..30_1016` Code Numbering Before Detail Library Export:** Concurrent `VG03_Rev2` used `30_1013..30_1016` for articulated casement hinge leaves (`30_1013..30_1016__Hinge__*`). **Default:** keep `30_1003` (`Fastener__Spoon__LH`), `30_1004` (`Stay__PegSpoon__10in`), `30_1017` (`Keep__Casement__Wedge`), and `30_1018` (`Fastener__NightVent__LH`), and renumber `Stay__PegSpoon__12in`, `Stay__Sliding__10in`, `Stay__Sliding__12in`, and `Fastener__Spoon__RH` to **`30_1019..30_1022`** before exporting into `ObjectLibrary__MasterIndex__.json`?
2. **Saving `Recovered__.skp` & Next Step (Detail Library Sandbox Export):** `Vale__DetailLibrary__FirstTestAsset__Recovered__.skp` is open on `pid 117288` (unsaved, containing both `VG03_Rev2` window maquettes and all 8 gated hardware products). Would you like to save it over `Vale__DetailLibrary__FirstTestAsset__.skp`, and should we export all 8 products into the Detail Library sandbox (`port 8046`) with rebaked thumbnails next?
