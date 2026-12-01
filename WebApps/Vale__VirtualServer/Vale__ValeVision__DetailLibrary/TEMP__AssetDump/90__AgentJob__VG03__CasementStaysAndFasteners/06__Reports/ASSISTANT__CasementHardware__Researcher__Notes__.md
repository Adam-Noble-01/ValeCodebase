# ASSISTANT__CasementHardware__Researcher Milestone Notes

- **Date:** 01-Dec-2026
- **Wave / Milestone:** Wave 1, M1 (Research, Exact DXF Extraction, Photo Crop Inspection, ValeSpec & Object Library Audit)
- **Status:** COMPLETE (all 4 deliverables written and verified; zero SketchUp model writes; zero skill/LESSONS edits)

## 1. Deliverables Written

1. **Exact DXF Extraction JSON:**
   `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__CasementStaysAndFasteners\02__Research\DxfExtract__CasementStaysAndFasteners__.json`
   - All 67 of 67 modelspace entities parsed across Clusters A (15), B (18), C1 (20), and C2 (14).
   - Unit scale mathematically proved as `1.0 DXF unit = 1.0 mm` despite header `$INSUNITS=1`.
   - All splines and arc bulges sampled to `<= 0.15 mm` max chord.
2. **Zoomed High-Resolution DXF Verification Plots (7 PNGs):**
   - `02__Research\DXF_Zoom_A_CasementFastener.png`
   - `02__Research\DXF_Zoom_A2_FastenerHeadDetail.png`
   - `02__Research\DXF_Zoom_B_SlidingStay.png`
   - `02__Research\DXF_Zoom_C1_PegStay_Elevation.png`
   - `02__Research\DXF_Zoom_C2_PegStay_EndView.png`
   - `02__Research\DXF_Zoom_C3_PegStay_LeftDetail.png`
   - `02__Research\DXF_Zoom_C4_PegStay_RightDetail.png`
3. **High-Resolution Showroom Photo Crops (19 JPGs across all 8 4080 x 3072 IdeaSpace photos, all visually inspected):**
   - `02__Research\PhotoCrops\P1_01..P8_04*.jpg`
4. **ValeSpec & Object Library 2.1 Audit JSON:**
   `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__CasementStaysAndFasteners\02__Research\ValeSpec__IronmongeryAudit__.json`
5. **Summary Technical Research Report:**
   `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__CasementStaysAndFasteners\02__Research\VG03__CasementHardware__Research__.md`

## 2. Key Technical Breakthroughs

1. **Cluster C End View (`C2`) Resolves Complete 3D Peg Stay Geometry:** Every single depth dimension is CAD-exact: `4.0 mm` sash bracket plate, `16.0 mm` clevis jaw projection (`20.0 mm` from sash face), `15.0 mm` forked bar width (`5.0 + 5.0 + 5.0 mm` exact stack around the `5.0 mm` swivel tongue), `16.0 mm` wide x `4.0 mm` thick sill pin plates (`52.0 mm` long), `13.0 mm` pin CL from sash face (fitting dead centre on Vale's `25.0 mm` bullnose staff bead `D = 67..92 mm` in `21_1001`/`21_1002`), and `16.596 mm` wide concave spoon cup (`2.025 mm` scoop depth).
2. **Photo Inspection Resolved 5-Hole Peg Stay Layout:** Photos 1, 5, and 7 confirmed that the 4 crown scallops along the stay bar (`1.000 mm` dip at `33.000 mm` pitch) are `Ø9.0 mm` bores cutting the domed bar top, plus a 5th circular ring eye beyond the spoon hump that drops onto the right sill pin in the DXF, plus symmetric hourglass waist recesses and an underside rest foot touching the sill plate at `Y = 224.000 mm`.
3. **Critical Fastener Pattern Divergence Caught Early:** DXF Cluster A is a **Traditional Non-Locking Spoon-End Casement Fastener** (Croft 1798 pattern, `+55.2 mm` sideways-sweeping spoon paddle and `10.13 mm` lateral latch tongue, Right-Hand / Left-Stile orientation), whereas Showroom Photos 4 & 8 show a **Polished Chrome Locking Double-Night-Vent Fastener** (Croft 1797L pattern with dual night-vent slots, Allen grub lock, jamb-mounted projecting wedge keep, and slender forward-curving handle). Flagged cleanly for MANAGER decision.
4. **Historically Reserved Slots Confirmed:** `30_1003` and `30_1004` are FREE in MasterIndex v0.2.0 and on disk, having been historically reserved in v0.0.1 for the Casement Fastener and 250 mm Casement Stay; `30_1013+` are all free sequentially.
