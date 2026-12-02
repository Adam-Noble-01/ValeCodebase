# VG03 Rainwater Goods — Quality Control Report (02-Dec-2026)

## 1. Scope & Target Model

- **CAD Source:** `CAD Files Dump dxf.dxf` (green-bordered rainwater panel, `X = [-9056.0, -822.7]`, `Y = [3572.0, 4963.7]`, 1:1 mm)
- **Target Model:** `Vale__DetailLibrary__AssetsZoo__1.2.0__.skp` (open and unsaved in SketchUp 2027, `pid 117288`)
- **Definitions Authored:** **23** (`18` modular parts `52_1001..52_1018` + `5` complete showcase assemblies `53_1001..53_1005`)
- **Showcase Groups Placed:**
  1. `VG03__Showcase__RainwaterHoppers` (`X = 1800..3350`, `Y = -2200`, `Z = 0`)
  2. `VG03__Showcase__RainwaterBrackets` (`X = 1800..3760`, `Y = -3000`, `Z = 100`)
  3. `VG03__Showcase__RainwaterFittings` (`X = 1800..3760`, `Y = -3800`, `Z = 0`)
  4. `VG03__Showcase__RainwaterAssemblies` (`X = 4400..6450`, `Y = -2200`, `Z = 0`)
- **DataLib Materials Applied:**
  - `MAT310__Paint__ValeCard__ValeWhite` (`rgb(244, 242, 236)`) on all cast aluminium rainwater bodies
  - `MAT616__Metal__Ironmongery__BrushedSteel` (`rgb(198, 202, 206)`) on all M8 fixing bolts (upgraded to smooth 24-segment cylinders)
  - **SSOT Edge Colour Hierarchy (`ssot-tags-and-edge-colours.md`):**
    - `MTE103__LineColour__MediumDarkGrey__L45` (`#737373`, `70,687` edges) on all main cast rainwater bodies (hoppers, brackets, collars, pipes, S-bends, shoes)
    - `MTE104__LineColour__MidGrey__L60` (`#999999`, `3,168` edges) on fine secondary details (M8 bolt heads, recessed front cartouche plaques, Gothic Quatrefoil relief motif)

## 2. Full Catalogue Summary (23 Definitions)

| Code | Definition Name | System | True Solid W x D x H (mm) | Notes |
|---|---|---|---:|---|
| `52_1001` | `52_1001__Hopper__StandardRectangular__3in` | 3" (76.2 mm) | `326.1 x 189.0 x 377.0` | Hollow rectangular stepped cornice, recessed front plaque, double-astragal collar + spigot |
| `52_1002` | `52_1002__Hopper__ValeSerpentine__3in__Std220` | 3" (76.2 mm) | `228.9 x 220.0 x 345.5` | Exact 4-bulge DXF serpentine front, curved flush cartouche plaque, ogee funnel, outlet `Y = -89.0` |
| `52_1003` | `52_1003__Hopper__ValeSerpentine__3in__Deep275` | 3" (76.2 mm) | `228.9 x 275.0 x 345.5` | Deep `+55 mm` Vale serpentine hopper, outlet `Y = -144.0` |
| `52_1004` | `52_1004__Hopper__ValeCorner45__3in` | 3" (76.2 mm) | `248.4 x 248.3 x 331.0` | 45 deg external corner L-wall back (`X = 0`, `Y = 0`), curved 61x40 plaque, outlet `(-88.9, -88.9)` |
| `52_1005` | `52_1005__Bracket__StandOff90__3in` | 3" (76.2 mm) | `122.0 x 187.3 x 65.5` | 90 mm backplate, stand-off neck, double-astragal clamp collar (`CL Y = -139.0`), M8 bolts |
| `52_1006` | `52_1006__Bracket__StandOff146__3in` | 3" (76.2 mm) | `146.0 x 187.3 x 65.5` | 146 mm masonry backplate, stand-off neck, double-astragal clamp collar (`CL Y = -139.0`) |
| `52_1007` | `52_1007__Bracket__CornerV90__3in` | 3" (76.2 mm) | `158.0 x 123.5 x 65.5` | 90 deg V-wing wall bracket (`CL Y = -75.0`), `Ø97 mm` heavy cast collar |
| `52_1008` | `52_1008__Collar__EaredAstragal__3in` | 3" (76.2 mm) | `122.0 x 96.5 x 65.5` | Flush wall-mounted eared double-astragal pipe collar |
| `52_1009` | `52_1009__Bracket__StandOff90__2p5in` | 2.5" (67.0 mm) | `123.0 x 166.5 x 67.0` | 90 mm backplate, stand-off neck (`CL Y = -125.04`), 2.5" double-astragal collar |
| `52_1010` | `52_1010__Bracket__StandOff146__2p5in` | 2.5" (67.0 mm) | `146.0 x 166.5 x 67.0` | 146 mm backplate, stand-off neck (`CL Y = -125.04`), 2.5" double-astragal collar |
| `52_1011` | `52_1011__Collar__SquareQuatrefoil__76mm` | 76 mm Sq | `103.0 x 98.0 x 79.0` | U-wrap cast collar with classical bullnose/scotia cornices & Gothic Quatrefoil relief |
| `52_1012` | `52_1012__Downpipe__StraightSocketed__3in` | 3" (76.2 mm) | `96.5 x 96.5 x 1000.0` | Hollow straight downpipe (`OD 76.2 / ID 72.8`) with top double-astragal socket |
| `52_1013` | `52_1013__Downpipe__OffsetSingleSBend__3in` | 3" (76.2 mm) | `96.5 x 176.5 x 234.1` | 112.5 deg single S-bend (`80.0 mm` throw, `R_cl = 80 mm`) + bottom socket |
| `52_1014` | `52_1014__Downpipe__OffsetDoubleSBend__3in` | 3" (76.2 mm) | `96.5 x 226.7 x 256.3` | 112.5 deg double S-bend (`130.2 mm` throw, midpoint coupling collar) + bottom socket |
| `52_1015` | `52_1015__Downpipe__Shoe__3in` | 3" (76.2 mm) | `140.0 x 138.5 x 177.0` | Eared top socket + curved 68 deg discharge spout cleanly sliced vertical at `Y = -138.5` |
| `52_1016` | `52_1016__Downpipe__StraightSocketed__2p5in` | 2.5" (67.0 mm) | `83.0 x 83.0 x 1000.0` | Hollow 2.5" downpipe (`OD 67.0 / ID 63.0`) with top socket & heritage domed cap |
| `52_1017` | `52_1017__Downpipe__OffsetSingleSBend__2p5in` | 2.5" (67.0 mm) | `83.0 x 145.0 x 204.4` | 112.5 deg single S-bend (`62.0 mm` throw, `R_cl = 62 mm`) + bottom socket |
| `52_1018` | `52_1018__Downpipe__OffsetDoubleSBend__2p5in` | 2.5" (67.0 mm) | `83.0 x 188.2 x 223.4` | 112.5 deg double S-bend (`105.2 mm` throw, midpoint coupling collar) + bottom socket |
| `53_1001` | `53_1001__RainwaterAssembly__ValeHopper__Straight3in` | 3" Assembly | `228.9 x 275.0 x 1522.5` | Deep275 Hopper + straight 3" run + 2x 90 mm brackets + shoe |
| `53_1002` | `53_1002__RainwaterAssembly__ValeHopper__SingleSBend3in` | 3" Assembly | `228.9 x 287.5 x 1464.6` | Deep275 Hopper + 80 mm single S-bend run + 2x 90 mm brackets + shoe |
| `53_1003` | `53_1003__RainwaterAssembly__ValeHopper__DoubleSBend3in` | 3" Assembly | `228.9 x 337.7 x 1426.8` | Deep275 Hopper + 130.2 mm double S-bend run + 2x 146 mm brackets + shoe |
| `53_1004` | `53_1004__RainwaterAssembly__CornerHopper__Offset3in` | 3" Assembly | `266.9 x 266.9 x 1508.0` | 45 deg Corner Hopper + coaxial 3" run + 2x Corner-V brackets + 45 deg shoe |
| `53_1005` | `53_1005__RainwaterAssembly__Downpipe__2p5in__SingleSBend` | 2.5" Assembly | `123.0 x 228.5 x 1629.4` | Domed-top 2.5" straight run + 62 mm single S-bend + 2x 90 mm brackets |

## 3. Four-Gate Verification Results

1. **Gate 1 (Manifold, Normals, Painting, Origin Datums & Parallel Inner Cavities):** **PASS**
   - `23 / 23` definitions checked (`105` unique solid sub-groups, `256` expanded assembly solids)
   - `0` non-manifold shells, `0` inverted volumes, `0` unpainted faces, `0` unpainted edges
   - `edge_colour_audit` clean: `73,855` edges across `105` groups (`70,687` `L45`, `3,168` `L60`, `0` unpainted, `0` red)
   - Inner hopper funnels mirror the exact outer concave ogee / pyramid profiles offset strictly inward by `6.0 mm` (XY) and `+6.5 mm` (Z), eliminating all self-intersection bulges and radial interior creases
   - `23 / 23` definitions carry hidden `00__OriginPoint` at `[0, 0, 0]` (`Y = 0` wall datum projecting to `-Y` Front)
2. **Gate 2 (Pairwise Boolean Solid Collision Audit):** **PASS**
   - `124` AABB overlapping candidate pairs tested via SketchUp native `Solid#intersect` inside an aborted audit transaction across all `23` definitions (parts + assemblies)
   - `0` collisions (`0.0 mm3` intersection volume everywhere)
3. **Gate 3 (1:1 mm Red-over-Blue CAD Fidelity Overlays):** **PASS**
   - Verified visually on `05__AB__Checks/AB_01__Hoppers__RedOverBlue__.png` and `05__AB__Checks/AB_02__BracketsAndShoe__RedOverBlue__.png`
   - Exact sub-millimetre matches across all 4 hoppers, all bracket plans, Gothic Quatrefoil collar (`103.0 x 98.0 x 79.0 mm`), and 3" discharge shoe (`140.0 x 138.5 x 177.01 mm`)
4. **Gate 4 (`vvdl_sketchup_audit` + Multi-Angle Visual Inspection):** **PASS**
   - `vvdl_sketchup_audit` returned `ok: true`, `ready_for_export: true`, `issues: []`, `mirrored_instances: []`, `unpainted_faces: 0`, `unpainted_edges: 0` on `52_1003`, `52_1005`, `52_1011`, `52_1015`, and `53_1002` (`5` coded child parts detected cleanly)
   - `8` multi-angle `1600x900` SketchUp captures inspected (`04__Captures/Rainwater__v2__01..08*.png`): zero coplanar wall stripes, crisp cornice corners, flush curved plaques, clean hollow hopper bores, and accurate coaxial downpipe assemblies.
