# CAD Files Dump DXF Vector Extraction Summary

- **Date**: 01-Dec-2026
- **Author**: `ASSISTANT__ValeSpecAndCad__Researcher`
- **Source DXF**: `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\CAD Files Dump dxf.dxf`
- **Companion Full Vector JSON**: `DxfExtract__CadFilesDump__.json` (`577,809 bytes`; every extracted entity includes bulge-expanded arc segments and exact bounding boxes to `0.01 mm`)

## 1. File Metadata and Exhaustive Hinge Search

- **DXF Version**: `AC1032` (AutoCAD 2018+)
- **Verified Model Scale**: `1 drawing unit = 1.00 mm` (despite header `$INSUNITS = 1`; confirmed across all explicit dimensions: `100 mm` hinge barrel, `94 x 70` headbeam, `44 x 94` upright, `194 x 30` windowboard, `302 mm` cavity wall).
- **Modelspace Entity Totals**: `24,009` LINE, `12,730` LWPOLYLINE, `4,276` ARC, `1,202` CIRCLE, `243` ELLIPSE, `49` SPLINE, `17` TEXT, `1,732` MTEXT, `1,943` DIMENSION, `582` LEADER, `2,033` HATCH, `40` INSERT across 22 layers and 9 named blocks.
- **Exhaustive Search for Other Hinge Views**: **No other hinge views exist anywhere in `CAD Files Dump dxf.dxf`.**
  - The yellow Hinges box at `X = [2007.50..2462.00]`, `Y = [834.50..1275.00]` is the ONLY hinge geometry in the entire drawing. No plan view, side view, folded-out leaf view, or parliament projection drawing exists in this DXF.
  - Layer `09 - Ironmongery` (448 entities at `X = 38800..46240`, `Y = 9794..11646`) holds door lever handles, Winkhaus multi-point locks, and Banham hook locks only.
  - Region `X = 11200..14400`, `Y = 1950..2950` holds Cabin Hook Stock Sizes (`4"`, `6"`, `10"`, `12"`, `350 mm`, `400 mm`, `18"`), noting `350 mm NOT AVAILABLE FROM SIMONSWERKS, POSSIBLY AVAILABLE FROM ALLART 11-11-20`.
  - One text callout at `(14850.7, 13165.5)` explicitly names the Vale finial hinge specification: `DOUBLE DOOR IRONMONGERY: MULTI-POINT LOCKING SYSTEM | 4" x 6" FINIAL HINGES | 4" CABIN HOOKS WITH ADDITIONAL EYES`.

---

## 2. Unified Frame Depth Datum (0.00 mm to 94.00 mm)

Across ALL THREE window technical regions (Region B1 Head Section, Region B2 Cill & Low Wall Section, and Region C1/C2 Plan View), every joinery and glazing layer locks to the exact same `0.00 to 94.00 mm` depth datum to `0.00 mm` error (`D = 0.00 mm` = Exterior Front Face of outer frame; `D = 94.00 mm` = Interior Back Face of outer frame):

| Component | Depth Range `D` (`mm`, Front -> Back) | Depth Thickness (`mm`) | Verification Across Regions |
|---|---|---|---|
| Painted Hardwood Cill Front Weathered Nose | `-122.00 .. +5.00` (`-82.00` brickwork face; `40.00 mm` projection) | `127.00` (overall cill `216.00`) | B2 Cill Section |
| Outer Frame Body (`94x70` Headbeam, `94x70` Cill Rear Body, `44x94` Upright) | `0.00 .. 94.00` | `94.00` | B1, B2, C2 (`0.00 mm` match) |
| Anti-Capillary Semi-Circular Groove (`R = 5.00 mm`) | `30.00 .. 40.00` (centre `D = 35.00`) | `10.00` wide x `5.00` deep | B1 Headbeam underside & C2 Upright twin sides |
| Casement Leaf (`95x56` Head Rail, `70x56` Bottom Rail, `65x56` Stile, `26x56` Glazebar) | `9.00 .. 65.00` | `56.00` | B1, B2, C1 (`0.00 mm` match) |
| External Glazing Seal (`9 x 3 mm` Reddiseal / Delchem Sealant) | `27.00 .. 29.00` (drawn `27.00..28.36` / `29.00`) | `~2.00` compressed | B1, B2, C1, D |
| DGU Outer Glass Pane (`4 mm` Float) | `29.00 .. 33.00` | `4.00` | B1, B2, C1, D |
| DGU Argon Cavity & `12 x 5 mm` Edgetech Warm-Edge Spacer | `33.00 .. 45.00` | `12.00` | B1, B2, C1, D |
| DGU Inner Glass Pane (`4 mm` Float with Soft Coat Low-E) | `45.00 .. 49.00` | `4.00` | B1, B2, C1, D |
| Internal Glazing Tape (`10 x 2 mm` Technibond compressed to `1.50 mm`) | `49.00 .. 50.50` | `1.50` | B1, B2, C1, D |
| `10 x 12` Internal Ovolo Glazing Bead | `50.50 .. 62.50` | `12.00` deep x `10.00` sightline | B1, B2, C1, D |
| Compression Weather-Seal Gap (behind casement leaf) | `65.00 .. 67.00` | `2.00` | B1, B2, C1 |
| `15 x 25` Internal Staff Bead (bullnose `R = 6.50 mm`) | `67.00 .. 92.00` (`2.00 mm` reveal to `94.00`) | `25.00` deep x `15.00` wide | B1, B2, C1, C2 (`0.00 mm` match) |
| `194 x 30` MDF Bullnose Windowboard (`R = 12.50 mm`) | `82.00 .. 276.00` (`12.00 mm` tongue into cill) | `194.00` deep x `30.00` thick | B2 Cill Section |

---

## 3. Region A: Hinges Front Elevation (Ref 01)

World bounding box of yellow box: `X = [2007.50..2462.00]`, `Y = [834.50..1275.00]`, label `Hinges`.

### 3.1 Summary Dimensions (Relative to Each Hinge Centreline & Barrel Base `Z = 0.00 mm`)

| Feature | Green Urn Hinge (`VG_IRN0102`) | Magenta Regular Hinge (`VG_IRN0101`) |
|---|---|---|
| **World Barrel Centreline X** | `2164.277 mm` | `2285.777 mm` |
| **World Barrel Base Y (`Z = 0.00`)** | `962.753 mm` | `962.753 mm` |
| **Entity Count** | 23 LWPOLYLINEs (layer `0`, colour 3 green) | 7 LWPOLYLINEs (layer `0`, colour 6 magenta) |
| **Barrel Height & Diameter** | `100.00 mm` high x `12.60 mm` dia (`R = 6.30 mm`) | `100.00 mm` high x `12.60 mm` dia (`R = 6.30 mm`) |
| **Knuckle 1 (Bottom)** | `Z = 0.00 .. 19.00 mm` (`19.00 mm`) | `Z = 0.00 .. 19.00 mm` (`19.00 mm`) |
| **Washer Ring 1** | `Z = 19.00 .. 21.00 mm` (`2.00 mm`, dia `12.60`) | `Z = 19.00 .. 21.00 mm` (`2.00 mm`, dia `12.60`) |
| **Knuckle 2** | `Z = 21.00 .. 39.00 mm` (`18.00 mm`) | `Z = 21.00 .. 39.00 mm` (`18.00 mm`) |
| **Washer Ring 2** | `Z = 39.00 .. 41.00 mm` (`2.00 mm`, dia `12.60`) | `Z = 39.00 .. 41.00 mm` (`2.00 mm`, dia `12.60`) |
| **Knuckle 3 (Centre)** | `Z = 41.00 .. 59.00 mm` (`18.00 mm`) | `Z = 41.00 .. 59.00 mm` (`18.00 mm`) |
| **Washer Ring 3** | `Z = 59.00 .. 61.00 mm` (`2.00 mm`, dia `12.60`) | `Z = 59.00 .. 61.00 mm` (`2.00 mm`, dia `12.60`) |
| **Knuckle 4** | `Z = 61.00 .. 79.00 mm` (`18.00 mm`) | `Z = 61.00 .. 79.00 mm` (`18.00 mm`) |
| **Washer Ring 4** | `Z = 79.00 .. 81.00 mm` (`2.00 mm`, dia `12.60`) | `Z = 79.00 .. 81.00 mm` (`2.00 mm`, dia `12.60`) |
| **Knuckle 5 (Top)** | `Z = 81.00 .. 100.00 mm` (`19.00 mm`) | `Z = 81.00 .. 100.00 mm` (`19.00 mm`) |
| **Top & Bottom Pin Caps** | `10.69 mm` dia x `2.10 mm` high (`-2.10..0.00`, `100.00..102.10`) | `10.69 mm` dia x `2.10 mm` high (`-2.10..0.00`, `100.00..102.10`) |
| **Turned Urn Finials** | `27.25 mm` above each barrel shoulder (max dia `13.44 mm`) | None |
| **Overall Z Range (Rel Barrel Base)** | `-27.25 .. +127.25 mm` | `-2.10 .. +102.10 mm` |
| **Overall Height** | **`154.51 mm`** (exact `154.506 mm`) | **`104.20 mm`** (exact `104.196 mm`) |

*Drafting note*: In the raw DXF, the green urn finial polylines sit `0.056 mm` Left of the barrel centreline (`X = 2164.221` vs `2164.277`). The lathe half-profile below is cleanly centred on the true barrel axis for 3D Follow-Me revolution in SketchUp.

### 3.2 Turned Urn Finial Centred 32-Point Lathe Half-Profile (Top Finial; Mirror Negatively Below `Z = 0.00` for Bottom Finial)

| Point | Height Above Barrel Top (`mm`) | Radius (`mm`) | Diameter (`mm`) | Feature Description |
|---|---|---|---|---|
| 1 | `0.00` | `6.30` | `12.60` | Barrel outer top shoulder |
| 2 | `0.00` | `5.34` | `10.69` | Pin cap step-in |
| 3 | `2.10` | `5.34` | `10.69` | Pin cap top |
| 4 | `2.10` | `3.98` | `7.97` | Urn neck plinth 1 bottom |
| 5 | `2.85` | `3.98` | `7.97` | Urn neck plinth 1 top |
| 6 | `2.85` | `3.55` | `7.11` | Urn neck plinth 2 bottom |
| 7 | `4.27` | `3.55` | `7.11` | Urn neck plinth 2 top |
| 8 | `4.27` | `3.05` | `6.10` | Urn neck collar bottom |
| 9 | `5.25` | `3.05` | `6.10` | Urn neck collar top / start of urn vase |
| 10 | `5.50` | `2.88` | `5.76` | Urn waist narrowest neck |
| 11 | `6.25` | `3.02` | `6.04` | Urn lower vase flare |
| 12 | `7.25` | `3.42` | `6.84` | Urn vase lower curve |
| 13 | `8.50` | `4.10` | `8.20` | Urn vase mid-lower curve |
| 14 | `10.00` | `4.85` | `9.70` | Urn vase mid swell |
| 15 | `11.75` | `5.42` | `10.84` | Urn vase upper swell |
| 16 | `13.50` | `5.81` | `11.62` | Urn vase upper shoulder |
| 17 | `15.50` | `6.08` | `12.16` | Urn vase near rim |
| 18 | `17.50` | `6.18` | `12.36` | Urn vase under-rim |
| 19 | `18.26` | `6.51` | `13.02` | Urn rim collar underside |
| 20 | `18.75` | `6.72` | `13.44` | Urn rim collar bead outer |
| 21 | `19.12` | `6.72` | `13.44` | Urn rim collar widest point |
| 22 | `19.76` | `6.48` | `12.96` | Urn rim collar top |
| 23 | `20.50` | `5.49` | `10.98` | Urn lid cove slope |
| 24 | `21.50` | `4.46` | `8.92` | Urn lid mid slope |
| 25 | `22.50` | `3.31` | `6.62` | Urn lid upper slope |
| 26 | `23.50` | `2.02` | `4.04` | Urn knob neck base |
| 27 | `24.28` | `1.76` | `3.52` | Urn knob neck narrowest |
| 28 | `24.71` | `1.86` | `3.72` | Urn knob collar ring |
| 29 | `25.50` | `1.89` | `3.78` | Urn top pip widest |
| 30 | `26.30` | `1.74` | `3.48` | Urn top pip dome |
| 31 | `26.90` | `1.36` | `2.72` | Urn top pip crown |
| 32 | `27.25` | `0.00` | `0.00` | Urn top tip (apex) |

---

## 4. Region B1: Window Head Section (Ref 02 Top)

- **World Bounding Box**: `X = [1000.00..1990.00]`, `Y = [2220.00..2650.00]`.
- **Local Origin**: `(0.00, 0.00)` = Front-Bottom corner of `94 x 70` Headbeam at World `(1345.50, 2344.50)`. `+X` = Inward (Front -> Back), `+Y` = Upward.
- **Included Window Head Components (17 entities)**:
  1. `94 x 70` Headbeam: `X = [0.00..94.00]`, `Y = [0.00..70.00]` with underside semi-circular anti-capillary groove `R = 5.00 mm` at `X = [30.00..40.00]`.
  2. `95 x 56` Head Rail: actual timber height `92.17 mm` (`X = [9.00..65.00]`, `Y = [-95.00..-2.83]`) plus `2.00 mm` top weatherseal clearance strip (`Y = [-2.83..-0.83]`, total nominal drop `95.00 mm` from headbeam underside).
  3. `15 x 25` Staff Bead: `X = [67.00..92.00]`, `Y = [-15.00..0.00]` (bullnose `R = 6.50 mm`, flush under headbeam).
  4. `10 x 12` Internal Ovolo Glazing Bead: `X = [50.50..62.50]`, `Y = [-95.00..-85.00]` (`12.00 mm` deep x `10.00 mm` sightline, ovolo `R = 10.50 mm`).
  5. `20 mm` (`4-12-4`) DGU Glass + `12 x 5` Edgetech spacer + external Reddiseal (`X = [27.00..29.00]`) + internal Technibond tape (`X = [49.00..50.50]`).
- **Excluded Column Entities (26 entities cleanly isolated)**: All column capital, column shaft, and projecting entablature cornice mouldings lie at **`X_local < 0.00 mm`** (Front of the headbeam exterior face) and are tagged inside `ExcludedColumnEntities` in the JSON so builders exclude them cleanly.
- **Roof / Soffit Context (97 entities)**: `102 x 51` aluminium box section (`3 mm` wall) and outriggers (`553 mm` overall length), `430 mm` ladderbeam, `450 mm` soffit depth, `140 mm` insulation, `12 mm` foil-backed plasterboard, `11 mm` Sterlingboard, `25 mm` insulation, `12 mm` Tricoya, `38 x 33` trim, DuPont AirGuard VCL, LED downlight note.

---

## 5. Region B2: Window Cill & Low Wall Section (Ref 02 Bottom)

- **World Bounding Box**: `X = [50.00..760.00]`, `Y = [50.00..1300.00]`.
- **CRITICAL `+100.00 mm` Raw Drafting Offset Discovered**: In the raw DXF, the upper cill and casement drawing sits at raw `Y_cill_underside = 1094.00`, which is exactly **`100.00 mm` above** the top of the `10 mm` aluminium packers (`Y = 994.00`, annotated `460 CFFL (TOP OF TILES) TO U/S WINDOW CILL` above CFFL `Y = 534.00`). All assembled coordinates in `DxfExtract__CadFilesDump__.json` apply `-100.00 mm` to the upper block so the cill underside rests flush on the `10 mm` packers at `Z = +460.00 mm` above CFFL (`Z = 0.00 mm`).
- **Local Origin**: `X_local = World X - 297.51` (`0.00` = outer frame front face; `-82.00` = brickwork exterior face; `-122.00` = cill front nose). `Z_local` = height above CFFL (`0.00 mm`).
- **Included Window Cill & Low Wall Components (20 window/cill entities + 32 wall/floor entities)**:
  1. **Painted Hardwood Window Cill (`216.00 mm` deep x `70.00 mm` high)**:
     - Built from `94 x 70` rear body (`X = [0.00..94.00]`, `Z = [460.00..530.00]`) + `127.00 x 49.14` weathered front nose (`X = [-122.00..+5.00]`, `Z = [460.00..509.14]`).
     - Projects exactly **`40.00 mm`** past exterior brickwork face (`-82.00` to `-122.00`).
     - Top weathering slope: **`5.00 deg`** downward toward Front; front nose radius **`R = 5.00 mm`**.
     - Underside semi-circular drip groove: **`R = 5.00 mm`** centred at `X_local = -109.00` (`13.00 mm` back from front nose).
  2. **`194 x 30` MDF Bullnose Windowboard**: Exact `194.00 x 30.00 mm` (`X = [82.00..276.00]`, `Z = [460.00..490.00]`), `12.00 mm` tongue into rear cill rebate (`82..94`), bullnose radius **`R = 12.50 mm`**, projecting **`31.00 mm`** past the internal plasterboard skim face (`X = 245.00`).
  3. **`70 x 56` Window Bottom Rail**: Actual timber height `68.00 mm` (`X = [9.00..65.00]`, `Z = [518.93..586.93]`) plus twin underside weatherseal strips (`Z = [516.93..521.81]`).
  4. **`15 x 25` Staff Bead**: `X = [67.00..92.00]`, `Z = [530.00..545.00]` (bullnose `R = 6.50 mm`).
  5. **`10 x 12` Glazing Bead** (`X = [50.50..62.50]`, `Z = [576.93..586.93]`) and **`20 mm` (`4-12-4`) DGU** (`X = [29.00..49.00]`).
  6. **Low Wall Build-Up (`302.00 mm` masonry / `327.00 mm` with internal finish)**:
     - `102 mm` brickwork (`X = [-82.00..+20.00]`), `100 mm` PIR insulated cavity (`X = [+20.00..+120.00]`, capped by insulated cavity closer), `100 mm` blockwork (`X = [+120.00..+220.00]`), `10 mm` dot-and-dab adhesive (`+220..+230`), `12 mm` plasterboard (`+230..+242`), `3 mm` skim (`+242..+245`).
     - Wall top at `Z = +450.00 mm` above CFFL; topped by **`10 mm` aluminium packers** (`3 x 3 mm` shims, `Z = [450.00..460.00]`), giving `460.00 mm` from CFFL to cill underside.
  7. **Floor Build-Up Below CFFL (`Z = 0.00 mm`)**: Allowance for floor finish -> min `75 mm` sand & cement screed -> `500 gauge` polythene VCL -> `150 mm` insulation board (`25 mm` perimeter insulation) -> min `100 mm` concrete slab -> `1200 gauge` oversite DPM (lapped with horizontal DPC at `Z = +1.00 mm`, `225 mm` above basework marker) -> min `25 mm` sand blinding -> hardcore base (`min 150 mm, max 600 mm`).
- **Excluded Column Entities (8 entities cleanly isolated)**: The `82 mm COLUMN BASE` and `50 mm SHAFT` sitting on top of the weathered cill slope at `X_local = [-82.00..0.00]`, `Z > 501.00` are isolated in `ExcludedColumnEntities` so builders exclude them cleanly.

---

## 6. Region C1 & C2: Window Plan View (Ref 03)

### 6.1 Panel Section (Region C1, `X = [35595..35935]`, `Y = [10050..10185]`)

- **Profile Variant Verified**: Ref 03 displays the **ovolo / lamb's-tongue 2-glazebar detail** at `X = [35595..35935]` (an adjacent chamfered/putty variant exists at `X = [36030..36355]`, and 1-glazebar variants sit above at `Y = [10680..10810]`).
- **Schematic Break Lines**: This detail uses schematic break lines between Left Stile, Glazebar 1, Glazebar 2, and Right Stile. The true full clear opening width is **`971.00 mm`** (verified from `Example__Project__GreenHouse__.dxf`).
- **Verified Component Profiles (`Y_local = 0.00..94.00 mm` Front -> Back)**:
  1. **`65 x 56` Panel Stile (Left & Right)**: Actual timber width **`62.00 mm`** + **`3.00 mm`** outer clearance/seal = `65.00 mm` nominal sightline; depth `56.00 mm` (`Y = [9.00..65.00]`).
  2. **`26 x 56` Vertical Glazebar (x2 per bay)**: Width **`26.00 mm`**, depth `56.00 mm` (`Y = [9.00..65.00]`).
  3. **`10 x 12` Internal Ovolo Glazing Bead (x6 in plan, 2 per pane)**: Sightline **`10.00 mm`**, depth `12.00 mm` (`Y = [50.50..62.50]`).
  4. **`15 x 25` Internal Staff Bead (x2 inside the bay)**: Width **`15.00 mm`**, depth `25.00 mm` (`Y = [67.00..92.00]`, bullnose `R = 6.50 mm`).
  5. **`20 mm` (`4-12-4`) DGU Glass**: `Y = [29.00..49.00]` (`4 mm` outer + `12 mm` cavity + `4 mm` inner).

### 6.2 `44 x 94` Frame Upright (Region C2, `X = [48745..48830]`, `Y = [9120..9250]`)

- **Frame Upright Polygon**: Exact **`44.00 x 94.00 mm`** (`X = [0.00..44.00]`, `Y = [0.00..94.00]`), carrying twin semi-circular **`R = 5.00 mm`** anti-capillary grooves on both Left (`X = 0.00`) and Right (`X = 44.00`) faces, centred at `Y = 35.00 mm` (`Y = 30.00..40.00`).
- **Outer Mouldings Clarification (CRITICAL)**: The small curved mouldings visible on the outer Left and Right faces of the `44 x 94` Frame Uprights in Ref 03 are **NOT excluded column trims**. Vector extraction proves they are exact **`15 x 25` Staff Beads** (`X = [-15.00..0.00]` and `X = [44.00..59.00]`, `Y = [67.00..92.00]`, bullnose `R = 6.50 mm`) belonging to the adjacent Left and Right window bays!

---

## 7. Region D: Bonus Glazing Specification Detail (`X = [6195..6355]`, `Y = [15440..15570]`)

Extracted exact glazing make-up callouts confirming every material layer in the `20 mm` DGU rebate:
1. `4mm FLOAT` (outer glass pane, `D = 29.00..33.00`)
2. `12mm ARGON FILLED CAVITY` (`D = 33.00..45.00`)
3. `12 x 5 EDGETECH SPACER` (warm-edge black spacer bar)
4. `4mm FLOAT WITH SOFT COAT LOW E COATING` (inner glass pane, `D = 45.00..49.00`)
5. `9 x 3mm THICK REDDISEAL TAPE` + `DELCHEM SEALANT` (exterior seal, `D = 27.00..29.00`)
6. `10 x 2mm THICK TECHNIBOND TAPE` (interior glazing tape, `D = 49.00..50.50`)
7. `10 x 12 BEAD` (internal ovolo glazing bead, `D = 50.50..62.50`)
8. `15 x 25 STAFF BEAD` (`D = 67.00..92.00`) and `65 x 56 PANEL STILE` (`D = 9.00..65.00`).
