# Researcher Session Notes: Wave 1, Task 1

- **Date**: 01-Dec-2026
- **Agent**: `ASSISTANT__ValeSpecAndCad__Researcher`
- **Manager**: `MANAGER__ValeDetailLibrary__HingesAndWindow`
- **Job Folder (`J`)**: `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__HingesAndWindow`

## 1. Deliverables Produced and Verified

All 7 research files inside `J\02__Research\` plus this notes log in `J\06__Reports\` were written and verified:

1. `J\02__Research\ValeSpec__HingesAndIronmongery__Audit__.json` (valid JSON)
2. `J\02__Research\ValeSpec__HingesAndIronmongery__Audit__.md`
3. `J\02__Research\ObjectLibrary21__ExistingCatalogue__Audit__.json` (valid JSON)
4. `J\02__Research\DxfExtract__CadFilesDump__.json` (valid JSON, `577,809 bytes`, bulge-expanded arc geometry)
5. `J\02__Research\DxfExtract__Summary__.md`
6. `J\02__Research\DxfExtract__GreenHouseExample__.json` (valid JSON, `16,214 bytes`)
7. `J\02__Research\Ref04__ProjectionAnalysis__.md`
8. `J\06__Reports\ASSISTANT__ValeSpecAndCad__Researcher__Notes__.md`

## 2. Method Summary

1. **ValeSpec Audit**: Discovered `Vale__VirtualServer\Vale__ValeSpec` is an empty folder; located live ValeSpec at `D:\10_CoreLib__ValeCodebase\WebApps\ValeSpec`. Read hardware JSONs (`VG_IRN0101`, `VG_IRN0102`), `ValeSpec__AppConfig__Main__.json`, `HingeCalculator__.js`, `DoorConfigurator__Hinges__.js`, `GlobalSettings__.js`, `Na__AssemblyEditor__Config.json`, `WarningSystem__ConfigAndConditions__.json`, all 6 local project JSONs, `ValeSpec__EarlyStagePlan__1.1.0__.md`, and high-res PIL crops of `ironmongery spreadsheet design-(Provisional 06-02-26)_-_Converted_From_PDF.png`.
2. **CoreSuEntityStandards Cross-Map**: Read `Na__DataLib__CoreIndex__Materials__.json` (v1.15.0) and `Na__DataLib__CoreIndex__EdgeMaterials__.json` (v2.4.0) directly from SketchUp 2027 Plugins folder.
3. **Object Library 2.1 Audit**: Read `ObjectLibrary__MasterIndex__.json`, `ObjectLibrary__Register__SeriesAndShelves__.json`, `ObjectLibrary__Resources__CoreCatalogue__.json`, both schemas, and every existing JSON in `02__Components` (`20_1001..20_1008`), `03__Products` (`30_1001..30_1004`), `04__Assemblies` (`21_1001..21_1002`), and `05__Families` (`22_1001`).
4. **Raw DXF Extraction (`ezdxf` 1.4.3)**: Parsed every entity in `CAD Files Dump dxf.dxf` and `Example__Project__GreenHouse__.dxf`. Expanded all LWPOLYLINE bulges via `virtual_entities()` so bullnose and anti-capillary arcs produced exact bounding boxes (`15.00 x 25.00` staff bead, `194.00 x 30.00` windowboard, `44.00 x 94.00` upright with twin `R5.00` grooves). Isolated excluded column entities cleanly.
5. **Visual & Pixel Forensics**: Visually inspected all 5 reference PNGs (`Ref 01` to `Ref 05`). Generated 10 px / 20 px zoomed visual grids for Ref 04 (`ref04_corners_grid.png`, `ref04_barrel_grid.png`) in the scratch directory to measure leaf edges, barrel shoulders, and finial tips without specular glare error. Calibrated Ref 05 pixel-to-DXF scale to `0.09%` X/Y isotropy after masking the top-right AutoCAD viewport toolbar.

## 3. Critical Discrepancies Flagged for Manager Decision

1. **ValeSpec Live Path**: `Vale__VirtualServer\Vale__ValeSpec` is empty; live app is `D:\10_CoreLib__ValeCodebase\WebApps\ValeSpec`.
2. **ValeSpec Spelling Bug**: `ValeSpec__AppConfig__Main__.json` L20 writes `MAT614__Metal__Ironmongery__SatinNickle` whereas CoreSuEntityStandards v1.15.0 SSOT uses `SatinNickel`.
3. **Missing Masonry PBR Materials**: CoreSuEntityStandards v1.15.0 has no non-exempt PBR brick/block/plasterboard codes (`MAT202__Npr__Brick` is an exempt PainterlyNPR swatch warned to stay out of ValeVision3D/TrueVision models).
4. **Object Library `30_1002` Code Collision**: Existing `30_1002` uses `ProductCode: VG-IRN-0102` for a horizontal top-hung butt hinge, colliding with ValeSpec `VG_IRN0102` (Urn Finial Hinge).
5. **Top-Hung Window Hinge Transcription Error**: `ValeSpec__EarlyStagePlan__1.1.0__.md` L581 wrote `2 x 2 1/2"` whereas the original spreadsheet clearly reads `2 x 2 5/8"`.
6. **Raw DXF `+100.00 mm` Cill Offset**: In `CAD Files Dump dxf.dxf` Region B2, the upper cill/window block is drafted `100.00 mm` above the `10 mm` aluminium packers (`Y = 1094` vs `994`). Assembled coordinates in our JSON correct this by `-100.00 mm`.
7. **Low Wall Height Context**: GreenHouse Front Elevation shows `650.00 mm` from external ground line to cill underside, whereas Ref 02 technical section shows `460.00 mm` from internal CFFL (`450 mm` wall + `10 mm` packer), a standard `~190 mm` external ground drop.
8. **Ref 04 Physical Urn Finial Height vs CAD**: Ref 04 confirms **6-inch projection (`4" x 6"`)** to `-0.93%`, but the physical sample's urn finial measures `~32.0 to 32.5 mm` per end (`~164 to 167 mm` overall) vs `27.25 mm` per end (`154.51 mm` overall) in CAD/ValeSpec.
9. **Ref 03 Upright Outer Mouldings**: Confirmed these are integral **`15 x 25` Staff Beads** for adjacent window bays, NOT excluded column trims.
10. **No Other Hinge Views in CAD Dump**: Confirmed zero plan/side/leaf/parliament hinge views exist anywhere in `CAD Files Dump dxf.dxf` outside the Ref 01 yellow box.
