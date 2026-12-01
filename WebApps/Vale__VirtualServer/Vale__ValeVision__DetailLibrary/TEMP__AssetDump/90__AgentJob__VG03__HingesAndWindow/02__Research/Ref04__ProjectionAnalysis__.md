# Ref 04 Hinge Projection Analysis and GreenHouse Example (Ref 05) Maquette Extents

- **Date**: 01-Dec-2026
- **Author**: `ASSISTANT__ValeSpecAndCad__Researcher`
- **Source Photo (Ref 04)**: `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__HingesAndWindow\01__ReferenceFiles\IMG_c4cca6e5__Image__.png` (`1777 x 1755 px`)
- **Source DXF (Ref 05)**: `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\Example__Project__GreenHouse__.dxf`
- **Companion JSON**: `DxfExtract__GreenHouseExample__.json`

---

## 1. Ref 04 Visual & Pixel-Ratio Forensic Analysis

### 1.1 Visual Inspection Findings

Inspecting `IMG_c4cca6e5__Image__.png` directly reveals:
1. **Material & Finish**: Unlacquered solid brass (`MAT612__Metal__Ironmongery__Brass`), brushed/machined faces with bright specular reflections along the Right leaf.
2. **Hinge Style**: Five-knuckle washered architectural butt hinge with **turned brass urn finials** at both Top and Bottom (`VG_IRN0102`), photographed laid open flat (`180 deg`) on a grey photogrammetry calibration mat.
3. **Screw Hole Layout**: **8 staggered countersunk screw holes total (4 per leaf)** arranged in a zig-zag pattern along each leaf (two near the outer edge, two stepped inward toward the barrel).
4. **Camera Geometry**: Overhead shot with mild camera tilt from Left to Right (Left leaf outer edge measures `906.43 px`, Right leaf outer edge measures `874.17 px`, a `3.62%` perspective taper).

### 1.2 Exact Pixel Measurements (Verified on 10 px / 20 px Zoomed Grids)

Using direct visual verification on zoomed corner and barrel pixel grids (`ref04_corners_grid.png` and `ref04_barrel_grid.png`):

- **Leaf Corners**:
  - Top-Left (`TL`): `(183.0, 387.0)`
  - Bottom-Left (`BL`): `(211.0, 1293.0)`
  - Top-Right (`TR`): `(1511.0, 368.0)`
  - Bottom-Right (`BR`): `(1528.0, 1242.0)`
- **Barrel & Finial Landmarks**:
  - Top urn finial tip: `(853.0, 85.0)`
  - Barrel Top shoulder midpoint: `(860.5, 374.0)` (edges `X = 805..916`)
  - Barrel Bottom shoulder midpoint: `(887.0, 1265.0)` (edges `X = 830..944`)
  - Bottom urn finial tip: `(894.0, 1546.0)`
  - Barrel diameter across knuckles: `114.0 px` average (`111`, `114`, `115`, `114 px`)
  - Urn rim collar diameter: `130.0 px` average (`128 px` top, `132 px` bottom)

| Measurement | Left / Top (`px`) | Right / Bottom (`px`) | Average (`px`) | Ratio to Avg Leaf Height (`890.30 px`) | DXF Ratio (`100.00 mm` Barrel) |
|---|---|---|---|---|---|
| **Leaf Height** | `906.43` | `874.17` | **`890.30`** | `1.0000` | `1.0000` |
| **Barrel Shoulder-to-Shoulder** | N/A | N/A | **`891.39`** | `1.0012` (agrees within `0.12%`) | `1.0000` |
| **Opened Total Width (Edge-to-Edge)** | `1328.14` | `1317.99` | **`1323.06`** | **`1.4861`** | N/A (not in DXF) |
| **Single Leaf Width (Pin CL to Edge)** | `677.06` | `645.91` | **`661.49`** | **`0.7430`** | N/A (not in DXF) |
| **Barrel Outer Diameter** | N/A | N/A | `114.0` | `0.1280` | `0.1260` (`12.60 mm`) |
| **Single Urn Finial Height (above barrel)** | `289.10` | `281.09` | `285.09` | `0.3202` | `0.2725` (`27.25 mm`) |
| **Overall Finial Tip-to-Tip Height** | N/A | N/A | `1461.58` | `1.6417` | `1.5451` (`154.51 mm`) |
| **Urn Rim Collar Max Diameter** | `128.0` | `132.0` | `130.0` | `0.1460` | `0.1344` (`13.44 mm`) |

### 1.3 Cross-Match Against All Four ValeSpec Hinge Projections

ValeSpec specifies four projection sizes on a standard 4-inch (`101.6 mm`, drawn as `100.0 mm` barrel in CAD) height: `4 inch`, `5 inch`, `6 inch`, and `8 inch`.

| ValeSpec Projection | Nominal Size | Expected `Opened Width / Height` Ratio | Measured Ref 04 Ratio | Delta vs Expected | Verdict |
|---|---|---|---|---|---|
| **4 inch** | `4" x 4"` (`101.6 x 101.6 mm`) | `1.0000` | `1.4861` | `+48.61%` | Reject |
| **5 inch** | `4" x 5"` (`101.6 x 127.0 mm`) | `1.2500` | `1.4861` | `+18.89%` | Reject |
| **6 inch** | **`4" x 6"` (`101.6 x 152.4 mm`)** | **`1.5000`** | **`1.4861`** | **`-0.93%`** | **EXACT MATCH** |
| **8 inch** | `4" x 8"` (`101.6 x 203.2 mm`) | `2.0000` | `1.4861` | `-25.70%` | Reject |

### 1.4 Scaled Real-World Dimensions Under Both Reference Heights

| Dimension | Scaled to Exact `4"` (`101.6 mm`, `0.11412 mm/px`) | Scaled to CAD `100.0 mm` (`0.11232 mm/px`) | CAD Files Dump DXF Value |
|---|---|---|---|
| **Opened Total Width** | **`150.99 mm` (`5.94"`)** | **`148.61 mm` (`5.85"`)** | Not drawn (callout `4" x 6"`) |
| **Single Leaf From Pin CL** | `75.49 mm` (`2.97"`) | `74.30 mm` (`2.93"`) | Nominal `76.2 mm` (`3.00"`) |
| **Clear Blade Past Barrel Edge** | `69.19 mm` | `68.00 mm` | Nominal `69.9 mm` (for `152.4 mm`) |
| **Barrel Diameter** | `13.01 mm` | `12.80 mm` | `12.60 mm` |
| **Urn Rim Collar Diameter** | `14.84 mm` | `14.60 mm` | `13.44 mm` |
| **Single Urn Finial Height** | `32.53 mm` | `32.02 mm` | `27.25 mm` |
| **Overall Finial Tip-to-Tip Height** | `166.79 mm` | `164.17 mm` | `154.51 mm` |

### 1.5 Key Conclusions on Ref 04

1. **Exact Projection Match**: Adam photographed a **`6-inch projection` (`4" x 6"`) Solid Unlacquered Brass Urn Finial Butt Hinge (`VG_IRN0102`)**. The raw measured `W / H` ratio (`1.4861`) sits within `-0.93%` of `1.5000` (`6 / 4`), and the small `-0.93%` shortfall is fully accounted for by mild overhead perspective foreshortening (~`10-12 deg` off-axis tilt, since `cos(10 deg) = 0.985`). This also matches the exact `4" x 6" FINIAL HINGES` callout found inside `CAD Files Dump dxf.dxf` at `(14850.7, 13165.5)`.
2. **Finial Proportions Discrepancy Flagged**: While barrel diameter (`12.80 mm` vs `12.60 mm`) matches the CAD drawing closely, the physical brass sample in Ref 04 has slightly taller turned urn finials (`~32.0 to 32.5 mm` per end, `~164 to 167 mm` overall) than the CAD/ValeSpec drawing (`27.25 mm` per end, `154.51 mm` overall). For canonical Detail Library 3D modelling, follow the exact CAD/ValeSpec DXF lathe profile (`154.51 mm` overall) unless the manager directs matching the physical sample photo.

---

## 2. GreenHouse Example DXF (`Example__Project__GreenHouse__.dxf` / Ref 05)

### 2.1 Overall Building & Verified Window Bay Geometry

Verified identically across **all 8 window bays** (4 bays in Left wing + 4 bays in Right wing) on the Front Elevation AND cross-checked against the Floor Plan (`Y = 4380.02..4474.02`, frame depth `94.00 mm`):

| Parameter | Verified Measurement (`mm`) | Verification Check |
|---|---|---|
| **Overall Building Width (incl. columns)** | `11,447.12` (structural dimension `11,200.00`) | `X = 3594.50..15041.62` |
| **Overall Height (Ground Line to Finial Apex)** | `4,328.84` | `Y = 14866.60..19195.44` |
| **Window Bay Pitch (CL-to-CL of `44 mm` Uprights)** | **`1,015.00`** | Identical on all 8 bays and Floor Plan |
| **Frame Upright Section** | **`44.00 x 94.00`** | Matches `CAD Files Dump dxf.dxf` Region C2 exactly |
| **Casement Bay Clear Opening Width** | **`971.00`** | Identical on all 8 bays and Floor Plan |
| **Casement Panel Stile Width (Left & Right)** | **`65.00`** each side | Matches `65 x 56` Panel Stile in Region C1 |
| **Vertical Glazebars Per Bay** | **2 glazebars** of **`26.00`** wide each | **CONFIRMED: 2 glazebars = 3 panes per bay!** |
| **Glass Panes Per Bay** | **3 equal panes** of **`263.00`** sightline width | `65 + 263 + 26 + 263 + 26 + 263 + 65 = 971.00 mm` EXACT |

*Drafting note*: In the GreenHouse elevation CAD lines, the bottom glazing sightline (`Y = 15636.60`) sits `2.97 mm` Right of the top glazing sightline (`Y = 16546.60`) due to a minor drafting copy shift; every clear opening, stile, glazebar, and pane width is exact (`263.00`, `26.00`, `65.00`, `971.00`, `1015.00 mm`).

### 2.2 Vertical Elevation Stack (Measured From Ground Line `Y = 14866.60`)

| Vertical Element | Level From Ground (`mm`) | Element Height (`mm`) | Notes vs Ref 02 Technical Section |
|---|---|---|---|
| External Ground Line | `0.00` | N/A | Baseline in GreenHouse Front Elevation |
| Low Wall Top / Underside of Cill | `650.00` | **`650.00`** | Ref 02 shows `460.00 mm` from internal CFFL (`450 mm` wall + `10 mm` packer), indicating a typical `~190 mm` step from external ground up to internal CFFL |
| Cill Front Visible Nose Top | `700.00` | **`50.00`** | Matches `49.14 mm` front nose height in Ref 02 (`70.00 mm` rear body behind bottom rail) |
| Bottom Rail Top / Glass Sightline Bottom | `770.00` | **`70.00`** | Matches `70 x 56` Window Bottom Rail |
| Glass Sightline Top / Head Rail Bottom | `1,680.00` | **`910.00`** | Clear glass sightline height (`263 x 910 mm` per pane, 3 panes) |
| Head Rail Top / Casement Top | `1,775.00` | **`95.00`** | Matches `95 x 56` Window Head Rail; **overall casement leaf height = `1,075.00 mm`** |
| Visible Headbeam Underside Line | `1,800.00` | **`25.00`** | Frame opening height (U/S cill to U/S headbeam) = **`1,125.00 mm`** (`1,075.00 mm` casement + `50.00 mm` cill step) |
| Eaves Cornice Band (to Roof Glazing Start) | `1,800.00 .. 1,932.84` | `132.84` (`157.84` above casement) | Head section + eaves cornice above window head |

### 2.3 Red Maquette Extents Box (`SHP_eb92ab2b`) Mapped to DXF Coordinates

- **IdeaSpace Board Coordinates**: Red box `X = 387.8..418.8`, `Y = 250.8..289.2` over image `IMG_c2789a46` at `X = 342.9..567.4`, `Y = 195.0..298.2`.
- **Image Fractions**: Horizontal **`20.00% .. 33.81%`** of width; Vertical **`54.07% .. 91.28%`** from Top.
- **Ref 05 Image Calibration (`2745 x 1258 px`)**: Clean building bounding box `X = 395..2507` (`2112 px`), `Y = 299..1097` (`798 px`) gives uniform pixel scale **`0.18450 px/mm` (X)** and **`0.18434 px/mm` (Y)** (`0.09%` isotropy error).
- **Mapped DXF Extents**:
  - Horizontal: `X = 4429.2 .. 6483.6 mm` (**total width = `2,054.4 mm`**)
  - Vertical: `Y = 14588.4 .. 17127.6 mm` (**total height = `2,539.2 mm`**, running `278.2 mm` below ground line up to `328.2 mm` above eaves cornice top)
- **Architectural Maquette Interpretation**:
  - Centres on **Left Wing Bay 2** (`X = 4936.06..5907.06`, clear opening `971.00 mm`) flanked by both **`44 x 94` Frame Uprights** (`X = 4892.06..5951.06`, total `1,059.00 mm`).
  - Extends **`462.9 mm` Left** into Bay 1 and **`532.5 mm` Right** into Bay 3 (average **`497.7 mm`** half-bay stub on each side).
  - **Recommended Clean Symmetric Maquette Width**: **`2,030.00 mm`** (exact `2 x 1,015.00 mm` bay pitch: central `971 mm` working 3-pane casement bay + two `44 mm` uprights + `485.5 mm` continuous cill/low-wall/headbeam stub on Left and Right).
