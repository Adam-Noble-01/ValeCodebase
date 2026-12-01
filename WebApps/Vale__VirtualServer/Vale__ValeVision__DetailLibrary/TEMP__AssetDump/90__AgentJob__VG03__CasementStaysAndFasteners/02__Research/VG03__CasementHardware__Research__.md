# VG03 Casement Stays and Fasteners: Technical Research Report

- **Date:** 01-Dec-2026
- **Author:** ASSISTANT__CasementHardware__Researcher (Wave 1, M1)
- **Job Folder:** `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__CasementStaysAndFasteners`
- **Primary Sources:**
  1. Vale CAD DXF: `CAD__CasementStaysAndFasterners.dxf` (67 entities across layers `0`, `40 - Detail Outline`, `44 - Detail Text`)
  2. IdeaSpace High-Resolution Showroom Photographs (8 photos at 4080 x 3072 px, cropped into 19 detail views in `02__Research\PhotoCrops\`)
  3. Live ValeSpec Codebase: `D:\10_CoreLib__ValeCodebase\WebApps\ValeSpec` (never the empty `Vale__VirtualServer\Vale__ValeSpec` folder)
  4. Object Library 2.1 Standards: `10__ObjectLibrary__ValeStandards` (MasterIndex v0.2.0) and DataLib v1.15.0 Materials SSOT
  5. Previous VG03 Window Datum: `90__AgentJob__VG03__HingesAndWindow\03__Specs\VG03__MasterSetOut__v3.0__.json`

---

## 1. Evidence Provenance Legend

Every dimension in this report is explicitly tagged by source authority:

1. **CAD-EXACT:** Extracted directly to 0.001 mm precision from `CAD__CasementStaysAndFasterners.dxf` via `ezdxf` (see `02__Research\DxfExtract__CasementStaysAndFasteners__.json` and zoomed verification plots `02__Research\DXF_Zoom_*.png`).
2. **PHOTO-INFERRED:** Determined directly from visual inspection and cross-feature proportion checks on the 19 full-resolution photo crops in `02__Research\PhotoCrops\`.
3. **CATALOGUE-STANDARD:** Standard UK solid brass architectural ironmongery dimensions (Croft Architectural Hardware patterns 1759, 1884, 1798, 1797L and UK equivalents) used only for out-of-plane 3D depths not drawn in a single 2D CAD view or visible in photos.

---

## 2. DXF Scale Verification and Entity Inventory

### 2.1 Unit Scale Proof (1.0 DXF Unit = 1.0 mm)

Although the DXF header records `$ACADVER = AC1032`, `$INSUNITS = 1` (Inches), and `$MEASUREMENT = 0`, all geometry is unequivocally drafted **1:1 in millimetres** (`1.0 DXF unit = 1.0 mm`):

1. Dimension `10E` on the Sliding Casement Stay carries text override `"10\" & 12\" AVAILABLE"` and measures **`253.9951` units** (= exact `10.000 inches = 254.0 mm`).
2. Dimension `10F` on the Traditional Peg Casement Stay carries text override `"10\" & 12\" AVAILABLE"` and measures **`252.4250` units** (10-inch nominal architectural stay).
3. Hardware screw bores measure `4.000 mm` diameter with `8.000 mm` countersinks (`129`/`12B`, `14E`/`14F`) and `7.001 mm` countersink (`114`), stay bar heights are `7.006 mm` (sliding) and `8.500 mm` (peg), sill pin baseplates measure `52.000 x 16.000 x 4.000 mm`, and the fastener backplate measures `17.545 x 53.000 mm` (overall fastener height `109.644 mm`).

### 2.2 Complete Entity Clustering (67 of 67 Modelspace Entities)

| Cluster | Hardware Assembly & View | Layer(s) | Entity Count | Entity Types | Zoomed Verification Plot |
|---|---|---|---:|---|---|
| **A** | Traditional Spoon-End Casement Fastener (Front Elevation) | `0` | 15 | 1 HATCH, 3 LWPOLYLINE, 7 LINE, 1 CIRCLE, 3 SPLINE | `DXF_Zoom_A_CasementFastener.png`, `DXF_Zoom_A2_FastenerHeadDetail.png` |
| **B** | Screw-Down Sliding Casement Stay (Front Elevation) | `40 - Detail Outline`, `44 - Detail Text` | 18 | 1 DIMENSION (`*D1`), 13 LWPOLYLINE, 2 ARC, 2 CIRCLE | `DXF_Zoom_B_SlidingStay.png` |
| **C1** | Traditional Spoon-End Peg Casement Stay (Main Elevation) | `0`, `44 - Detail Text` | 20 | 1 DIMENSION (`*D2`), 4 HATCH, 12 LWPOLYLINE, 3 CIRCLE | `DXF_Zoom_C1_PegStay_Elevation.png`, `DXF_Zoom_C3_PegStay_LeftDetail.png`, `DXF_Zoom_C4_PegStay_RightDetail.png` |
| **C2** | Traditional Spoon-End Peg Casement Stay (Left End View) | `0` | 14 | 3 HATCH, 11 LWPOLYLINE | `DXF_Zoom_C2_PegStay_EndView.png` |
| **Total** | **All 3 Hardware Assemblies (4 Views)** | **3 layers** | **67** | **100% parsed and verified** | **7 zoomed plots written** |

All `SPLINE` curves and bulged `LWPOLYLINE` arcs have been sampled to a maximum chord length of **<= 0.15 mm** (strictly within the <= 0.20 mm requirement) inside `DxfExtract__CasementStaysAndFasteners__.json`.

---

## 3. Hardware Asset 1: Traditional Spoon-End Peg Casement Stay (Cluster C + Photos 1, 5, 7)

### 3.1 Identification and CAD-to-Photo Verification

Cluster C (`C1` Main Elevation + `C2` Left End View) is a **100% geometric match** to the solid brass casement stays photographed in showroom Photos 1, 3, 5, 6, and 7 (`P1_01..03`, `P5_01..03`, `P7_01..03`), corresponding to the traditional UK **Croft 1759 Spoon-End Peg Casement Stay** pattern.

Crucially, the DXF **Left End View (`C2`)** resolves the complete 3D depth and cross-section directly in CAD (leaving virtually zero guesswork for 3D modelling), while the showroom photos confirm every 3D cast contour, screw-head placement, domed bar top, and mounting position on Vale joinery:

1. **Five Holes Total (4 Bar Holes + 1 Terminal Ring Eye):** Photos `P1_01`, `P1_02`, `P5_02`, and `P7_01` confirm the stay bar has **4 round peg holes** along the straight domed-top bar (`Ø9.000 mm` at exact `33.000 mm` pitch) PLUS a **5th circular ring eye** at the extreme tip beyond the concave spoon hump. In the DXF elevation (`C1`), the four `1.000 mm` deep crown scallops (`segs 35, 37, 39, 41` on `135`) are the side-view intersections of the `Ø9.0 mm` vertical bores cutting through the domed top of the stay bar, and the right sill pin (`X = 759.615 mm`) passes directly through the 5th terminal ring eye!
2. **Two-Axis Universal Hinge Joint:** Photos `P1_03`, `P5_02`, and `P7_02` confirm the exact mechanical assembly drawn in `C1` and `C2`:
   - Fixed sash mounting bracket (`45.0 x 13.0 x 4.0 mm` rounded-end baseplate with 2 slotted CSK screws at `32.0 mm` pitch) with upper and lower horizontal clevis jaws (`14.0 mm` wide x `3.0 mm` thick, projecting `16.0 mm` proud of the plate, `20.0 mm` from the sash face).
   - Vertical pivot pin passing through the jaws into a horizontal T-swivel knuckle (`5.0 mm` tall x `12.0 mm` deep, `13F`) that turns into a `5.0 mm` thick central vertical tongue (`138`/`139` in End View `C2`).
   - Forked stay bar end (`15.0 mm` wide = `5.0 mm` back cheek + `5.0 mm` central tongue + `5.0 mm` front cheek, `13B`), pinned horizontally by a `Ø4.0 mm` flush brass lift pin (`140`) allowing the bar to lift off the sill pins.
3. **Hourglass Pinched Waist and Underside Rest Lug:** Photos `P1_03`, `P5_02`, and `P7_02` show symmetric semi-circular side recesses cut into both Front and Back flanks of the bar (`128` in `C1`, centred `36.0 mm` from pivot pin `140`), paired directly beneath with an integral cast rest foot (`135` segs 46 to 50 and `136` in `C2`, `6.0 mm` wide, `2.65 mm` flat base at `Y = 224.000 mm`) that sits cleanly on the `4.0 mm` sill pin plate (`Y = 220.0..224.0 mm`).
4. **Concave Spoon Thumb-Scoop:** End View `121` and Photos `P1_02`, `P5_02`, `P7_03` confirm the swan-neck arch flares from `11.33 mm` at `Y = 240.5` to **`16.60 mm` wide** at the crest (`Y = 255.5`), hollowed on top by a **`2.03 mm` deep** concave spoon cup (`R13.16 mm` flanked by `R1.0 mm` rolled rims) with a `4.00 mm` crown wall thickness.
5. **Reversible / Non-Handed Casting:** Photo 3 (`P3_02`) and Photo 5 (`P5_01`, `P5_02`) show two identical stays mounted Left and Right on the same window, confirming the casting is completely symmetric Front-to-Back and non-handed.
6. **Showroom Pin Plate Note:** In Photo 5 (`P5_01`, `P5_03`), three of the four sill pin plates are rounded-end (stadium) plates matching the DXF (`52.0 x 16.0 x 4.0 mm`, `R1.0` top edge fillet, 2 slotted CSK screws flanking the central tapered pin), while one plate on the left stay is a square-cornered replacement plate and one pin has a threaded locking tip (Croft `1759L` locking pin). The Vale CAD DXF (`131`, `133`, `123`) defines the standard smooth tapered pin on two identical `52.0 x 16.0 x 4.0 mm` rounded-end plates.

### 3.2 Complete Dimension Table (Traditional Spoon-End Peg Stay)

| Feature | Dimension (mm) | Provenance | Notes / DXF Handle |
|---|---:|---|---|
| Measured 10-inch stay length (Dim `10F`) | **252.425** | `CAD-EXACT` | Swivel block left edge `514.244` to tip `766.669` (`"10\" & 12\" AVAILABLE"`) |
| Overall 10-inch length (bracket left to tip) | **269.000** | `CAD-EXACT` | `497.668` to `766.669` (`287.947` including right pin plate right edge) |
| Pivot pin (`140`) to extreme tip | **228.000** | `CAD-EXACT` | `538.668` to `766.669` |
| Overall height above sill plate underside | **35.512** | `CAD-EXACT` | `Y = 220.000` (plate base) to `Y = 255.512` (spoon rim peak `121`) |
| Overall depth from casement interior face | **21.000** | `CAD-EXACT` | `X = 459.872` (bracket back) to `480.872` (pin plate front edge `123`) |
| Hinge bracket baseplate (L x H x T) | **45.000 x 13.000 x 4.000** | `CAD-EXACT` | `12A` (`R8.541` rounded ends), `13E` (`R1.0` front edge fillet); sits `+6.5 mm` above sill datum |
| Hinge bracket screw holes (2x CSK) | **Ø4.000 bore / Ø8.000 CSK, pitch 32.000** | `CAD-EXACT` | Left hole `129`/`12B` at `-16.0 mm` from clevis CL; right hole symmetric `+16.0 mm` (verified `P5_02`) |
| Bracket clevis jaws (2x: W x T x Projection) | **14.000 x 3.000 x 16.000** | `CAD-EXACT` | `12C`/`12D`, `13C`/`13D`; `7.000 mm` clear gap; projects `20.000 mm` from sash face (`R1.0` tips) |
| Vertical pivot pin axis from sash face | **13.000** | `CAD-EXACT` | Centred in clevis jaw & aligned with sill pin centreline `472.872` (`459.872 + 13.0`) |
| Vertical pivot pin diameter (flush top) | **5.0 to 6.0** | `PHOTO-INFERRED` | Flush brass pin visible in top clevis jaw (`P1_03`, `P7_02`) |
| Swivel knuckle block (`13F`, depth x H) | **12.000 x 5.000** | `CAD-EXACT` | `R1.0` corner radii; vertical central tongue thickness = **5.000** (`138`/`139`) |
| Horizontal lift pivot pin (`140`) & eye | **Ø4.000 pin / R6.000 eye (12.0 H)** | `CAD-EXACT` | Centre `(538.668, 234.500)`; forked bar width = **15.000** (`5.0 + 5.0 + 5.0`, `13B`) |
| Straight stay bar height (vertical) | **8.500** | `CAD-EXACT` | `Y = 228.500..237.000` (`135`); flat bottom, domed/half-oval top |
| Straight stay bar width (front-to-back) | **14.0 to 15.0** | `PHOTO-INFERRED` | Matches `15.0 mm` forked end (`13B`); `Ø9.0 mm` holes leave `~2.5 to 3.0 mm` solid rim per side (`P1_01`, `P5_02`) |
| Hourglass waist & rest lug (`128`, `136`) | **X = +36.0 from pivot; foot 6.0 W x 4.5 drop** | `CAD-EXACT` | Side scallop `12.511 mm` long (`128`); rest lug `135`/`136` drops to `Y = 224.000` (flush on pin plate) |
| Bar peg holes (4x on 10" stay) | **Ø9.000 at 33.000 pitch** | `CAD-EXACT` | Centres `+54.0, +87.0, +120.0, +153.0 mm` from pivot `140`; `1.000 mm` crown dip (`R10.625`) |
| Swan-neck spoon arch | **Peak H 35.512, wall 3.994, W 16.596** | `CAD-EXACT` | Concave scoop depth `2.025 mm` (`R13.157`), rim fillet `R1.000` (`121`, `135`) |
| Terminal ring eye (Hole 5) | **Thickness 6.000, OD ~15.0, ID Ø9.0** | `CAD-EXACT` / `PHOTO-INFERRED` | `X = 754.17..766.67`, `Y = 232.5..238.5`, `R1.5` edge fillets (`135`); pin engaged at `+220.95 mm` from pivot |
| Sill pin baseplates (2x: L x W x T) | **52.000 x 16.000 x 4.000** | `CAD-EXACT` | `131`, `133`, `123`; `R1.0` top perimeter edge fillet; rounded stadium plan ends (`P5_03`) |
| Sill pin plate screw holes (2x per plate) | **Ø3.5 to 4.0 bore / Ø7.0 CSK, pitch ~36.0** | `PHOTO-INFERRED` | Centred symmetrically on the `19.5 mm` wings either side of pin (`P5_03`) |
| Tapered sill pins (2x) | **H 21.000 (25.0 total), Ø7.0 top -> Ø8.909 base** | `CAD-EXACT` | `R1.0` base fillet (`Ø10.907` root); taper half-angle `2.725 deg`; CL `13.0 mm` from sash face |
| Pin-to-pin spacing (closed, DXF C1) | **166.947** | `CAD-EXACT` | Left pin in Hole 1 (`592.668`), Right pin in Tip Eye Hole 5 (`759.615`) |
| **12-inch variant stretch delta** | **+50.800 (measured 303.225, overall 319.800)** | `CATALOGUE-STANDARD` | Adds `+2.0 inches` to straight bar run; accommodates **5 bar holes + 1 tip eye = 6 holes total** (confirm hole pitch rule with MANAGER) |

### 3.3 Exact Fit Verification on Vale Window Assemblies (`21_1001` & `21_1002`)

Cross-checking End View `C2` directly against `VG03__MasterSetOut__v3.0__.json`:
- Casement interior face = `D = 65.0 mm`.
- Internal bullnose staff bead (`20_1011`) = `D = 67.0 .. 92.0 mm` (`25.0 mm` wide flat top ledge at `Z = 545.0 mm`).
- Mounting the Peg Stay hinge bracket on the casement bottom rail interior face (`D = 65.0 mm`, bracket underside at `Z = 545.0 + 6.5 = 551.5 mm`, centreline at `Z = 558.0 mm`) places the `16.0 mm` wide sill pin baseplates at **`D = 70.0 .. 86.0 mm`** (pin centreline at `D = 78.0 mm`). This sits **dead centre on the `25.0 mm` staff bead** with **`+3.0 mm` clearance from the front edge and `+6.0 mm` clearance from the rear bullnose edge**, matching Photos `P1_01`, `P5_03`, and `P7_01` exactly.

---

## 4. Hardware Asset 2: Screw-Down Sliding Casement Stay (Cluster B)

### 4.1 Identification and Mechanical Structure

Cluster B (`DXF_Zoom_B_SlidingStay.png`) is a classic UK solid brass **Screw-Down Sliding Casement Stay** (matching ValeSpec's `"Sliding Stay"` option and the **Croft 1884** `254 x 46 mm` / `305 x 46 mm` pattern). Because the showroom photos only show Peg Stays, all 2D elevation dimensions below are **CAD-EXACT**, while out-of-plane 3D widths/depths are **CATALOGUE-STANDARD**.

1. **Mechanism:** A solid rectangular brass bar slides through a swivelling sill-mounted saddle block and is locked at any infinitely variable opening angle by screwing down a chamfered/knurled circular thumbwheel knob on top of the saddle. A hemispherical end-stop dome near the free end prevents the bar from sliding out of the saddle; a short sill-mounted rest pin supports the free end when the window is closed.
2. **10-inch vs 12-inch Stretch:** Dimension `10E` spans exact `253.995 mm` (`10.000 inches`). Stretching the long straight bar run `141` by **`+50.800 mm`** (`159.293 -> 210.093 mm`) produces the exact `12.000-inch` (`304.80 mm` bar / `321.80 mm` overall) stay, while preserving the `36.0 mm` rest-pin inset from the free tip and all bracket/saddle geometry.
3. **Handing:** Completely symmetric and **non-handed / reversible**.

### 4.2 Complete Dimension Table (Screw-Down Sliding Stay)

| Feature | Dimension (mm) | Provenance | Notes / DXF Handle |
|---|---:|---|---|
| Measured 10-inch bar length (Dim `10E`) | **253.995** | `CAD-EXACT` | Left tip `504.378` to bar right end `758.373` (`10.000 inches` exact) |
| Overall 10-inch assembly length | **271.003** | `CAD-EXACT` | `504.378` to right bracket edge `775.380` |
| Overall height above sill plate underside | **46.309** | `CAD-EXACT` | `Y = 366.498` to thumbwheel dome top `412.807` (matches Croft 1884 `46 mm` spec) |
| Sliding bar height (vertical) | **7.006** | `CAD-EXACT` | `141`, `147`; `Y = 377.833..384.839`, CL `+14.838 mm` above sill datum |
| Sliding bar width (front-to-back) | **12.0 to 13.0** | `CATALOGUE-STANDARD` | Solid rectangular brass bar (flat top for thumbscrew clamping; UK standard 12-14 mm) |
| Left end-stop dome (`14D`) | **Ø7.461 x 3.730 high** | `CAD-EXACT` | Centre `6.545 mm` from bar left tip (`R3.731`) |
| Left resting pin (`14B`) & plate (`14C`) | **Pin Ø5.006 x 8.340 H; Plate 30.004 L x 2.995 T** | `CAD-EXACT` | Centred `36.000 mm` from bar left tip; top touches bar underside (`Y = 377.833`) |
| Left resting plate width (front-to-back) | **14.0 to 16.0** | `CATALOGUE-STANDARD` | Matches standard sill plate width (`2x Ø3.5 mm` CSK screw holes flanking pin) |
| Central saddle baseplate (`151`, L x T x H) | **59.998 L x 3.493 flange x 7.503 boss H** | `CAD-EXACT` | Centred at `X = 675.821` (`171.44 mm` from left tip); `R4.035` fillets to `20.0 mm` neck |
| Central saddle baseplate width (front-to-back) | **16.0 to 18.0** | `CATALOGUE-STANDARD` | Fits cleanly on `25.0 mm` Vale internal bullnose staff bead (`2x Ø4.0 mm` CSK holes on `16.0 mm` wings) |
| Swivel collar (`143`) | **Ø14.605 x 1.905 H** | `CAD-EXACT` | Cylindrical swivel neck between baseplate and saddle housing |
| Saddle housing block (`142`, L x H) | **24.300 x 15.008** | `CAD-EXACT` | `Y = 375.896..390.904`; `1.94 mm` floor below bar, `6.07 mm` roof above bar |
| Saddle housing depth (front-to-back) | **18.0 to 20.0** | `CATALOGUE-STANDARD` | Wraps `12-13 mm` sliding bar with `3.0-3.5 mm` wall thickness front and back |
| Tapered gland boss (`144`) | **Ø11.007 base -> Ø8.954 top, 6.530 H** | `CAD-EXACT` | Threaded guide boss atop saddle housing |
| Threaded clamping stem (`145`) | **Ø4.794 x 7.768 exposed H** | `CAD-EXACT` | ~M5 / 3/16-inch BSW brass clamping screw |
| Knurled thumbwheel knob (`146` + `150`) | **Ø27.232 x 5.811 rim H (+ 1.787 dome cap)** | `CAD-EXACT` | `1.00 mm` top/bottom chamfers, `3.81 mm` straight knurled rim; dome `Ø8.035`, `R5.409` |
| Right hinged bracket (`148`, L x H) | **47.002 x 14.002** | `CAD-EXACT` | Sits `+7.832 mm` above sill datum; clevis jaws `149`/`14A` are `14.034 W x 3.40 T`, `7.20 mm` gap |
| Right hinged bracket thickness & projection | **Plate 4.0 T; clevis 20.0 total depth** | `CATALOGUE-STANDARD` | Same wall-plate and clevis projection family as Peg Stay End View `C2` |
| Right bracket screw holes (2x CSK) | **Ø3.990 bore / Ø7.991 CSK, pitch 34.416** | `CAD-EXACT` | Right hole `14E`/`14F` at `+17.208 mm` from clevis CL; left hole symmetric `-17.208 mm` behind bar |
| **12-inch variant stretch delta** | **+50.800 (bar 304.795, overall 321.803)** | `CATALOGUE-STANDARD` | Added to left straight bar run `141` (`159.293 -> 210.093 mm`) |

---

## 5. Hardware Asset 3: Casement Fastener (Cluster A vs Showroom Photos 4 & 8)

### 5.1 Critical Finding: DXF Pattern vs Showroom Photo Pattern

High-resolution inspection of Photos 3, 4, 6, and 8 (`P3_01`, `P4_01..02`, `P6_01`, `P8_01..04`) side-by-side with DXF Cluster A (`DXF_Zoom_A_CasementFastener.png`, `DXF_Zoom_A2_FastenerHeadDetail.png`) reveals a **critical distinction that MANAGER must decide before Phase 2 modelling**:

1. **DXF Cluster A = Traditional Non-Locking Spoon-End Casement Fastener (Croft 1798 pattern):**
   - Matches the Traditional Spoon-End Peg Stay (Cluster C) as a cohesive brass suite.
   - **Front Elevation (`CAD-EXACT`):** `17.545 x 53.000 mm` rectangular backplate (`111`/`112`) with symmetric top and bottom `15.83 mm` flanges (`Ø7.001 mm` CSK screw hole `114` at top, symmetric hidden screw behind handle neck at bottom, `38.754 mm` pitch), crisp horizontal shoulder step (`113`), `14.178 x 18.079 mm` central knuckle box (`115`), internal `6.486 x 13.491 mm` vertical hinge lug (`116`/`117`/`118`/`11E`), **side-projecting waisted latch tongue** (`11A`/`11B`, protruding `10.130 mm` Left of the pivot box, `8.08 mm` waist flaring to `11.312 mm` flat tip), and a broad **sweeping spoon/pear-drop handle** (`119`) sweeping **`+55.208 mm` sideways to the Right** (total height `109.644 mm`, narrow neck `8.36 mm`, flared rounded spoon paddle `15.65 mm` wide).
   - **Geometric Proof of Latch Tongue (`11A`/`11B`):** The backplate left edge (`111`/`112`) breaks cleanly between `Y = 539.021` and `Y = 548.034` precisely where splines `11A` and `11B` cross `X = 551.353`, proving the tongue sits in front of the backplate plane and swings with the pivoting handle head to engage a frame-mounted mortice plate or hook keep on the adjacent jamb.
   - **Handing:** **Strictly handed.** As drawn in DXF Cluster A, the tongue points **Left** and handle sweeps **Right** (Right-Hand / Left-Stile mounted, for a casement hinged on the Right). For Vale's Side-Hung Casement Assembly `21_1001` (hinged on the **Left**, opening stile on the **Right**), the **mirror-image Left-Hand / Right-Stile variant** is required (tongue pointing **Right** into the Right jamb keep, spoon handle sweeping **Left** away from the Right jamb toward the glass).

2. **Showroom Photos 4 & 8 = Locking Double-Night-Vent Casement Fastener (Croft 1797L pattern, Polished Chrome):**
   - Fitted on the same showroom demonstration window alongside Aged Brass Peg Stays (clearly a showroom multi-sample display window).
   - Shares the **exact same rectangular backplate architecture** (`~17-18 mm` W x `~53-55 mm` H x `~4 mm` thick, crisp top shoulder step below a single exposed top slotted CSK screw, hidden bottom screw, `P4_02`).
   - Differs in **mechanism and handle silhouette**:
     - Features a chunky **double-slotted night-vent catch head** (2 vertical rectangular slots recessed into the inner jamb-facing side of the body, `P8_02`) plus a **front-facing recessed Allen-key locking grub screw** (`P4_02`, `P8_02`).
     - Engages a **separate jamb-mounted wedge keep plate** (`P8_01`, `P8_04`): slim rectangular vertical plate (`~55-58 mm` H x `~15-16 mm` W x `~3 mm` thick, 2 slotted CSK screws top & bottom) screwed onto the side reveal of the Right frame jamb, with a horizontally projecting tapered wedge spur (`~18-20 mm` projection, `~12-14 mm` root height tapering to `~8 mm` rounded nose) that enters Slot 1 (closed tight) or Slot 2 (night-vent ajar).
     - Its handle (`P4_01`, `P8_01`, `P8_03`) is a **slender rounded/oval stem** (`~9-10 mm` section, blunt hemispherical tip) curving primarily **forward into the room (`~48-55 mm` projection)** with only a mild lateral curve toward the glass, rather than the wide `+55 mm` sideways spoon paddle drawn in DXF `119`.

### 5.2 Complete Dimension Table (Casement Fastener: DXF Cluster A + Photo 3D & Keep Details)

| Feature | Dimension (mm) | Provenance | Notes / Source |
|---|---:|---|---|
| Overall DXF fastener height | **109.644** | `CAD-EXACT` | Top of backplate `570.034` to bottom of spoon tip `460.390` |
| Overall DXF fastener width (incl. tongue) | **72.404** | `CAD-EXACT` | Tongue tip `542.930` to spoon right edge `615.333` |
| Backplate width x height | **17.545 x 53.000** | `CAD-EXACT` | `111`/`112`; upper flange `15.827`, central pivot zone `21.346`, lower flange `15.827` |
| Backplate thickness & edge bevel | **4.0 thick, ~0.8 edge bevel** | `PHOTO-INFERRED` | Clear plate depth and slight cast bevel visible in `P4_02`, `P8_02` |
| Backplate CSK screw holes (2x) | **Ø7.001 CSK (Ø3.5-4.0 bore), pitch 38.754** | `CAD-EXACT` | Top hole `114` at `7.123 mm` from top edge; bottom hole symmetric behind handle neck |
| Central pivot housing (`115`, W x H) | **14.178 x 18.079** | `CAD-EXACT` | `Y = 532.861..550.940`; inner vertical hinge lug `6.486 W x 13.491 H` (`116`/`11E`) |
| Pivot housing projection from backplate | **~14.0 to 16.0** | `PHOTO-INFERRED` | Measured proportionally on `P4_02` and `P8_02` |
| Lateral latch tongue (`11A`/`11B`) | **10.130 projection x 8.08 waist -> 11.31 tip H** | `CAD-EXACT` | Protrudes `8.423 mm` past backplate edge; thickness `~4.0-5.0 mm` (`CATALOGUE-STANDARD`) |
| Spoon handle sweep & width (`119`) | **+55.208 sideways, 8.36 neck -> 15.65 bulb** | `CAD-EXACT` | Drops `72.471 mm` below pivot box (`90.550 mm` below pivot top) |
| Spoon handle 3D projection into room | **~40.0 to 42.0 (DXF 1798) / ~50.0-56.0 (Photo 1797L)** | `CATALOGUE-STANDARD` / `PHOTO-INFERRED` | Traditional Croft 1798/1760 wedge/spoon projects `~40-42 mm`; showroom locking night-vent 1797L projects `~50-56 mm` (`P3_01`, `P8_01`) |
| Spoon handle cross-section thickness | **~7.0-8.0 stem tapering to ~5.0-6.0 spoon tip** | `CATALOGUE-STANDARD` | D-section / oval cast brass profile, slightly domed front, flatter rear |
| Frame Keep Plate (Mortice / Hook / Wedge) | **55.0-58.0 H x 15.0-16.0 W x 3.0 T** | `PHOTO-INFERRED` / `CATALOGUE-STANDARD` | Matches `P8_04` showroom keep (`2x Ø7.0 mm` CSK slotted screws at `~40-42 mm` pitch) and Croft 1798 Mortice Plate (`58 x 16 mm`) / Hook Plate (`50 x 15 mm`) |
| Wedge Keep projecting spur (if Wedge/NV) | **~18.0-20.0 projection x 12.0->8.0 tapered H x 6.0-7.0 thick** | `PHOTO-INFERRED` | Visible in sharp close-up in `P8_01` and `P8_04` |

---

## 6. ValeSpec, Object Library 2.1, and DataLib v1.15.0 Audit

Full machine-readable audit is saved in `02__Research\ValeSpec__IronmongeryAudit__.json`. Key findings:

### 6.1 Live ValeSpec Rules (`D:\10_CoreLib__ValeCodebase\WebApps\ValeSpec`)

1. **Product Codes (`VG_IRNxxxx`):** Live ValeSpec currently holds `VG_IRN0001..0003` (Croft door levers), `VG_IRN0101..0102` (Simonswerk door hinges), and `VG_IRN999_` (test item). **No `VG_IRN02xx` window hardware JSONs exist yet** (Windows Configurator is earmarked for ValeSpec v0.3.0; `Window Panel` is presently in `DisabledDoorTypes`).
2. **Mounting and Count Rules on Casement Windows:**
   - **Side-Hung Casement (`21_1001`, 971 x 1063 mm):** `1x` Casement Stay on bottom rail (Peg or Sliding) + `1x` Traditional Casement Fastener on Right opening stile at mid-height (`Z = 1,050.5 mm`, since leaf height `1,063 mm <= 1,200 mm`; `> 1,200 mm` triggers `2x` fasteners via `WARN_SIDE_HUNG_TALL_DOUBLE_FASTENER`).
   - **Top-Hung Casement (`21_1002`, 971 x 1063 mm):** `2x` Casement Stays on bottom rail (since clear width `971 mm > 650 mm`) + `0x` Fasteners (fasteners only apply to Top-Hung windows `> 1,800 mm` tall, or narrow-tall `< 650 mm` W and `> 850 mm` H).
   - **Overrides:** Motorised removes stays & fasteners (`WARN_WINDOW_MOTORISED_OVERRIDE`); Isolated removes fasteners (`WARN_WINDOW_ISOLATED_OVERRIDE`).

### 6.2 Object Library 2.1 `30_1000__IronmongeryHardware` Code Allocation

Audit of `ObjectLibrary__MasterIndex__.json` (v0.2.0) and `03__Products\30_1000__IronmongeryHardware\`:
- **Taken codes (10 products):** `30_1001` (4x4 door hinge), `30_1002` (Top-Hung casement hinge), `30_1005`..`30_1011` (door butt & urn hinges), `30_1012` (Side-Hung casement hinge).
- **FREE and Historically Reserved:** **`30_1003`** and **`30_1004`** do NOT currently exist on disk or in MasterIndex v0.2.0, because their early v0.0.1 placeholders (`30_1003__Handle__BrassCasementFastener` and `30_1004__Stay__BrassCasementStay250mm`) were retired prior to v0.2.0. Reclaiming `30_1003` and `30_1004` preserves historical continuity!
- **Next sequential free codes:** `30_1013` onwards.

#### Proposed Product Codes and Short Slugs (All Slugs Strictly <= 24 Characters)

| Vale ID | Proposed Slug | Len | Product Name | Primary Source |
|---|---|---:|---|---|
| **30_1003** | `Fastener__Spoon__LH` | 19 | Vale Traditional Spoon-End Casement Fastener (Left-Hand / Right Stile) | DXF Cluster A mirrored for `21_1001` Right stile (+ Keep Plate) |
| **30_1004** | `Stay__PegSpoon__10in` | 20 | Vale Traditional Spoon-End Peg Casement Stay 10" (254mm) | DXF Cluster C1 + C2, Photos 1, 5, 7 |
| **30_1013** | `Stay__PegSpoon__12in` | 20 | Vale Traditional Spoon-End Peg Casement Stay 12" (305mm) | DXF Cluster C stretched `+50.8 mm` |
| **30_1014** | `Stay__Sliding__10in` | 19 | Vale Screw-Down Sliding Casement Stay 10" (254mm) | DXF Cluster B (`253.995 mm` bar) |
| **30_1015** | `Stay__Sliding__12in` | 19 | Vale Screw-Down Sliding Casement Stay 12" (305mm) | DXF Cluster B stretched `+50.8 mm` |
| **30_1016** | `Fastener__Spoon__RH` | 19 | Vale Traditional Spoon-End Casement Fastener (Right-Hand / Left Stile) | DXF Cluster A native orientation (+ Keep Plate) |
| *30_1017* | `Keep__Casement__Wedge` | 21 | *Optional:* Standalone Casement Keep Plate (frame-mounted for `21_1001` opening animation) | Photo 8 (`P8_04`) / Croft 1798 Keep |
| *30_1018* | `Fastener__NightVent__LH` | 23 | *Optional:* Locking Double-Night-Vent Casement Fastener (Showroom pattern) | Showroom Photos 4 & 8 (Croft 1797L) |

### 6.3 DataLib v1.15.0 Materials & Finish Alignment

| DataLib v1.15.0 Material | RGB | Roughness / Metallic | Status & Context |
|---|---|---|---|
| `MAT612__Metal__Ironmongery__Brass` | `rgb(192, 174, 138)` | `0.35 / 0.85` | ValeSpec Primary 1; default on `30_1001`, `30_1005`..`30_1011` door hinges; **matches Showroom Photos 1, 5, 7 Peg Stays** |
| `MAT613__Metal__Ironmongery__Bronze` | `rgb(67, 61, 55)` | `0.50 / 0.70` | ValeSpec Primary 3; default on `30_1002`, `30_1012` surveyed casement hinges & `21_1001`/`21_1002` configurator default |
| `MAT614__Metal__Ironmongery__SatinNickel` | `rgb(170, 172, 176)` | `0.45 / 0.85` | ValeSpec Primary 2 (fixes ValeSpec AppConfig typo `SatinNickle`) |
| `MAT615__Metal__Ironmongery__Chrome` | `rgb(205, 210, 214)` | `0.10 / 1.00` | Optional finish; **matches Showroom Photos 4 & 8 Polished Chrome Fastener** |
| `MAT616__Metal__Ironmongery__BrushedSteel` | `rgb(176, 181, 186)` | `0.60 / 0.85` | Optional finish |
| `MAT617__Metal__Ironmongery__SatinChrome` | `rgb(214, 218, 222)` | `0.35 / 0.50` | Optional finish (soft sheen for PureEngine / whitecard models) |
| `MTE102__LineColour__SoftBlack__L20` | `#333333` | Edge linework | Standard edge material across all `30_1001`..`30_1012` hardware |

---

## 7. Open Decisions Flagged for MANAGER

1. **Casement Fastener Pattern (`30_1003` / `30_1016`):** Should we model **Option A (Recommended):** the CAD-exact **Traditional Spoon-End Casement Fastener** from DXF Cluster A (Croft 1798 style, matching the Spoon-End Peg Stays) paired with a traditional mortice/hook keep plate; OR **Option B:** the **Showroom Photo Locking Double-Night-Vent Fastener** (Croft 1797L style from Photos 4 & 8 with dual slots, Allen lock, and projecting wedge keep); OR **Option C:** both patterns?
2. **Default Finish for New Casement Hardware:** Should the exported `.skp` / `ProductData__.json` default face material be **`MAT612__Metal__Ironmongery__Brass`** (matching the Showroom Peg Stay photos, ValeSpec Primary 1, and `30_1001`/`30_1005`..`30_1011`), OR **`MAT613__Metal__Ironmongery__Bronze`** (matching `30_1002`/`30_1012` surveyed casement hinges and the current `HardwareFinishMat` default on `21_1001`/`21_1002`)?
3. **12-Inch Peg Stay (`30_1013`) Hole Layout:** Stretching the 10-inch Peg Stay straight bar by `+50.8 mm` allows **5 bar holes + 1 tip eye (6 holes total)**. Confirm whether to keep exact `33.0 mm` pitch (with `+17.8 mm` extra straight bar lead-in) or evenly re-pitch the 5 bar holes (`~37.5 mm` pitch).
4. **Assembly Kinematics Split (Keep Plate & Sill Pins):** When placed into animated window assemblies `21_1001` and `21_1002`, the **Fastener body** moves with the opening casement leaf (`GRP-02`) while the **Keep Plate** stays fixed on the outer frame jamb (`GRP-01`); similarly, a **Stay's hinge bracket** moves with the casement bottom rail while the **Sill Pins / Sliding Saddle** remain fixed on the outer frame staff bead. Confirm whether standalone products (`30_1003`..`30_1016`) should include the complete mounted kit in closed position, with a clean internal sub-group split (`FrameMounted_PinsOrKeep` vs `CasementMounted_BarOrHandle`) or separate `30_1017` Keep product.
5. **Fastener Handing Scope:** Confirm whether to publish both `30_1003` (`Fastener__Spoon__LH` for `21_1001` Right opening stile) and `30_1016` (`Fastener__Spoon__RH` matching DXF native Left opening stile), or LH only for this wave.
