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
