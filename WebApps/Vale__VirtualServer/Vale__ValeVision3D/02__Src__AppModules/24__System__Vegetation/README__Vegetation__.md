# 24__System__Vegetation

Linework plants for ValeVision 3D: clean CAD shrubs drawn from rules and a seed, at the whitecard's own line weight. ValeVision only, with no TrueVision twin. Plan of record: `ValeVision__PLAN__VegetationSystem__.md` at the app's root. Live state: `ValeVision__WORKING_MEMORY__VegetationSystem__.md`.

Adam, 04-Nov-2026: "Use a similar proxy / rendered asset system as to keep assets lightweight for working with and have the renderer doo the work when it loads a view to draw the randomness, there should be rules for shape etc but then radnomisation to create convincing vegetation effect thats not repetative."

## Where It Stands

**All nine stages are built (v2.85.0), and plants size and scale, and have the walls' brightness (v2.86.0).** One switch per project in Dev Tools > Vegetation. Switched on, Tools & Settings has a Vegetation section: Show Vegetation and Transparency for everyone, client links and phones included, and for an author the Asset Browser, the Linear Placement Tool, the Bush Tool, the Linework panel and Save. Since v2.91.0 staff's placing and editing is one panel on the left, the Vegetation panel, which opens when that section is unfolded and shuts when it is folded: Line Tool, Brush Tool, Assets, In This Project and Change Log as dropdown sections, all folded when it opens and one open at a time (`../22__System__SceneAssets/Na__SceneAssets__Hub__.js`), with Undo, Redo and Save Vegetation under them (v2.94.2); the section itself keeps Show, Transparency and an admin's rows. While a path is drawn, the Line Tool shows the plants the next click adds as proxies (v2.94.2). Plants draw in the live view, stills, thumbnails, video and a sheet's 3D pictures on both engines; on a plan or elevation only when asked, by a viewport's Vegetation tick or a project's Show on Live Drawings. Cloud Sync's Sync Vegetation tab keeps SketchUp proxies and the planting in lockstep. Everything below `Na__Vegetation__.js` loads only on a project with `Vegetation__SceneData__Enabled` true, apart from the Dev section and what it needs, for an author alone.

## Files

| File | Token | What |
|---|---|---|
| `Na__Vegetation__.js` | `Na__Vegetation` | The one door in, and the only module on the start-up path |
| `Na__Vegetation__AppConfig__.json` | | Defaults, whose keys are the keys a project saves; the list of generators |
| `01__Core__Engine/Na__Vegetation__Random__.js` | `Na__VegRand` | A seeded generator: one seed, one bush, on every machine |
| `01__Core__Engine/Na__Vegetation__BushBuilder__.js` | `Na__VegBuild` | Recipe + seed + size = balls in 3D, in world metres. The generators: `BallCluster`, `ClippedForm`, from v2.99.0 / TrueVision v2.189.0 `FloweringMound` (a hydrangea), `SpikedClump` (lavender), `GrassFountain` (a grass) and `MultiStem` (a multi-stem shrub), from v2.99.39 / TrueVision v2.190.24 `CanopyTree` (single-trunk fruit trees: apple, pear, plum), from 15-Dec-2026 `LandscapeTree` (Silver Birch, English Oak and European Ash across Young, Semi-Mature and Mature ages), `ConiferTree` (Scots Pine and Norway Spruce across Young, Semi-Mature and Mature ages), `WallVine` (English Ivy, Wisteria and Climbing Rose), and `CottagePerennial` (Delphinium, Coneflower and Cottage Peony) |
| `01__Core__Engine/Na__Vegetation__Contour__.js` | `Na__VegContour` | Balls + camera = outline, T-junctions, hooks and a few arcs, as vector lines. Inked balls (a flower head, a lavender whorl, orchard fruit, cottage blooms) keep their whole outline inside the plant; flower-centre eyes (`bush.eyes`, `bush.eyeStyle`) draw domed coneflower cones and ruffled peony stamen cups; tapered woody limbs (`blade.wEnd`) draw trunks and boughs with a root flare, plus subtle horizontal birch lenticels (`blade.barkStyle === 'birch'`) |
| `02__Core__Data/Na__Vegetation__SceneData__.js` | `Na__VegData` | The project's object: defaults, reading, saving |
| `01__Core__Engine/Na__Vegetation__PathModel__.js` | `Na__VegPath` | A path's rules and seed = its plants (ground beds and 3D vertical/corner wall vine paths with interpolated `PointNormals` and continuous intertwined climbing stem runs `Vegetation__Plop__StemsMm`, v2.99.55, v2.99.57). Cloud Sync has a Python port: change one, change both |
| `01__Core__Engine/Na__Vegetation__BrushModel__.js` | `Na__VegBrush` | Palette draws, keeping plants apart (2D ground or 3D wall voxel spacing), radial falloff, right-handed wall tangent basis, one brushed plant (v2.99.55) |
| `01__Core__Engine/Na__Vegetation__PatchModel__.js` | `Na__VegPatch` | Signed-disc CSG patch footprints, ground and multi-face wall Marching Squares draping with automatic window-recess cutout clipping, vertical climbing stem-network growth across brushed wall patches (`Vegetation__Plop__StemsMm`), shade indexing, legacy stroke estimation and deterministic repopulation (v2.99.46, v2.99.55, v2.99.57) |
| `02__Core__Data/Na__Vegetation__Library__.js` | `Na__VegLib` | The asset library: the catalogue, recipes, a project's pinned copies |
| `02__Core__Data/Na__Vegetation__GlobalPalettes__.js` | `Na__VegGlobalPal` | Permanent global palettes and categories client (`/api/valevision/vegetation/palettes`, static fallback when offline; v2.99.49) |
| `02__Core__Data/Na__Vegetation__History__.js` | `Na__VegHist` | Undo and redo: whole JSON pictures of what the tools change |
| `03__System__SceneLayer/Na__Vegetation__SceneLayer__.js` | `Na__VegLayer` | The objects in the scene, each plant's slot in the shared buffers, the render hook |
| `03__System__SceneLayer/Na__Vegetation__FrameBudget__.js` | `Na__VegBudget` | What may be redrawn this frame, and how: full, moving or settling. No three.js |
| `03__System__SceneLayer/Na__Vegetation__Runtime__.js` | `Na__VegRun` | Joins the layer to the app, and keeps its plants the same as the project's object |
| `10__Ui__Panels/Na__Vegetation__DevControls__.js` | `Na__VegDev` | The Dev section: the one switch, where a viewer starts, Remove All |
| `10__Ui__Panels/Na__Vegetation__MenuSection__.js` | `Na__VegMenu` | The Tools & Settings section; every viewer opens at the project's saved Show and Transparency, and staff capture them with Save (v2.98.4); unfolding it opens the Vegetation panel for staff and folding it shuts it (v2.91.0); an admin's rows for an admin (v2.89.0: on by default, `../22__System__SceneAssets` for who planted what) |
| `20__System__Tools/Na__Vegetation__PlantMenu__.js` | `Na__VegPlantMenu` | Right-click a plant while the Vegetation panel is open: move, size, copy, swap, delete. A plant of a path changes alone |
| `10__Ui__Panels/Na__Vegetation__PanelShell__.js` | `Na__VegShell` | One panel a side, the controls, persistent Saved / Saving... / Unsaved Changes header badge, Save, undo keys, guarded Close, OS pop-out close guard and Breadcrumb leave guard |
| `10__Ui__Panels/Na__Vegetation__UnsavedModal__.js` | `Na__VegModal` | Custom in-app unsaved-changes confirmation modal (Save & Close / Save & Leave / Save Changes, Close / Leave Without Saving, Cancel / Keep Editing) supporting both popped-out and main windows (v2.99.51) |
| `10__Ui__Panels/Na__Vegetation__LineworkPanel__.js` | `Na__VegLine` | The demo's Vegetation Linework panel |
| `10__Ui__Panels/Na__Vegetation__AssetBrowser__.js` | `Na__VegCards` | The Vegetation panel (v2.91.0, v2.99.61): twin-panel window with left-pane `Asset Browser` and `Palette Browser` tabs, cards drawn live, search, filters, click to place, In This Project, move, turn, remove, Changes |
| `10__Ui__Panels/Na__Vegetation__PaletteBrowser__.js` | `Na__VegPalBrowser` | Visual Palette Browser tab beside Asset Browser: cached horizontal foliage elevation cards, search across palette and plant names, category pills, All / Global / Project scope filter, + New, species chips, badges and direct Use in Brush / Use in Line activation (v2.99.61) |
| `10__Ui__Panels/Na__Vegetation__PaletteEditor__.js` | `Na__VegPalUi` | Right-pane Palette Editor: Active Palette banner with Browse Palettes jump button, horizontal foliage preview, micro-labelled Name and Category, species weights/scales and global palette saving for Managers and App Admins (v2.99.49, v2.99.61) |
| `10__Ui__Panels/Na__Vegetation__PalettePreview__.js` | `Na__VegPalPrev` | Horizontal left-to-right architectural elevation preview (`Na__VegPalPrev__Mount` and reusable `Na__VegPalPrev__PaintCanvas`) with scale-aware height ticks (`2 m`/`3 m`/`5 m` for orchard and forest canopies) and Shuffle (v2.99.49, v2.99.61) |
| `10__Ui__Panels/Na__Vegetation__BrushConfigWidget__.js` | `Na__VegBrushUi` | Graphic brush configuration card: top-down real-scale palette preview, interactive falloff curve, metrics and size/edge presets (v2.99.45) |
| `10__Ui__Panels/Na__Vegetation__Styles__Panels__.css` | | The panels |
| `20__System__Tools/Na__Vegetation__ToolHost__.js` | `Na__VegTools` | One tool armed at a time, the pointer, middle-mouse and wheel capture hooks, the door hold, orbit while painting |
| `20__System__Tools/Na__Vegetation__ToolOverlay__.js` | `Na__VegOverlay` | Tools' aids on a 2D canvas over the model (paths, grips, Photoshop-style radial falloff brush disc and HUD), so they can never print |
| `20__System__Tools/Na__Vegetation__SurfacePick__.js` | `Na__VegPick` | What is under the pointer, by BVH, as the eye sees it |
| `20__System__Tools/Na__Vegetation__LinearTool__.js` | `Na__VegLinear` | Draw and edit paths, Advanced, Bake. Its rows are the panel's Line Tool section (v2.91.0) |
| `20__System__Tools/Na__Vegetation__PatchOverlay__.js` | `Na__VegPatchOverlay` | Layer-1 interactive 3D overlay drawing each painted brush patch in its own transparent muted green shade and crisp border while the Brush Tool is open, hidden from exports, stills, video and drawings (v2.99.46) |
| `20__System__Tools/Na__Vegetation__BushTool__.js` | `Na__VegBushTool` | Paint and erase from a palette with radial falloff, graphic brush preview, Shift + middle mouse (size) / Ctrl + Shift + middle mouse (falloff) live overlays, distinct muted green painted-patch overlays, active-patch persistence across strokes until New Patch, right-click to edit previous painted areas (shape and rules), and automatic Wall surface mode for Wall Vines with window-recess clipping and optional corner wrap. Its rows are the panel's Brush Tool section, and Escape folds it (v2.91.0, v2.99.45, v2.99.46, v2.99.55) |

The library itself is `53__Vegetation__AssetLibrary` at the app's root. Its `VegetationLibrary__StandardPalettes__.json` holds the 13 static baseline palettes `VVP_0001`–`VVP_0013` across 7 categories (shrubs, mixed borders, wall vines, bedding perennials, fruit tree orchard, woodland and conifer forests; v2.97.0, v2.99.55, v2.99.57, v2.99.61), while permanent editable global palettes and categories live in `56__UserData__VegetationPalettes/VegetationPalettes__Global__.json` managed via `Server__Api/Api__ValeVision3D/ValeVision3D__Api__VegetationPalettes__.py` (Management and AppAdmin write; auto-merges newly shipped standard palettes without overwriting edits or reviving retired IDs; v2.99.49, v2.99.61). A global palette may carry the brush it was proven at (`Palette__BrushDensityPerSquareM`, `Palette__BrushMinSpacingMm`): chosen in the Brush Tool, it sets both.

## Rules That Bite

- **Nothing here imports three.js in `01__Core__Engine`,** so it can run in a worker, and in Node for checks.
- **Nothing outside this folder imports anything but `Na__Vegetation__.js`.** Two exceptions: the prototype, `85__EarlyStage__VegetationLinework`, the test bench that never ships, and `23__System__Entourage`, whose figure tool shares the tool host, overlay and pick, and whose panels share the stylesheet, because only one tool may have the clicks. They are lazily loaded on both sides.
- **A generator is never edited** once a project can hold its plants: a saved seed must draw the same bush for ever. `BallCluster` version 1 is `Na__VegBuild__Bush`. A new look is a new version beside it, listed in the config.
- **The order of random draws is part of that promise.** Adding, removing or reordering one `rng` call in a generator changes every plant it has ever made, without any error.
- **A change to what `Contour` draws changes the look of every project.** It is not versioned plant by plant, so such a change is Adam's call.
- **Scale is not size.** `Plop__Scale` is the whole plant, on top of `Plop__SizeMm`, with no draw changed. What a plant really measures is the two together: `Na__VegData__PlopSizeMm`, or `Na__VegRun__SizeOf`. Never read `SizeMm` alone as what is on the ground.
- **The fill's colour is set for each render,** from the scene's lights, in `toneFillForCamera`. A material change to the walls' sums needs the same change there. `FillTone` is the sheet's.
- **A flat shell behaves differently.** Every ball's outline lies under its neighbours, so inner arcs never show: a clipped form has marks. Gaps between its discs let lines through: a box has a core. A step beyond an outline must land on some ball, or it draws as a hole: hence the body behind the shell.
- **A clipped run's ends are behind and ahead along its path,** so it is never flipped, and `Plop__Ends` is in its key.
- **Ink is for a part the eye must see whole.** A ball carrying `ink` (a flower head, a spike's whorl) draws every inner run of its outline, at the inner weight, and so does a leaf where the first thing past its edge is an inked ball. Inking ordinary clumps brings back the bunch of grapes the thinning exists to avoid. An inked ball under `Na__VegContour__INK_MIN_PX` on screen, by its `lodR`, drops out whole, fill and all.
- **A stem that meets a ball is fitted with the balls** (`Na__VegBuild__FitAhead`), or a narrowed or stretched plant leaves its spikes and canopy beside their stems. A tuft at the foot is not, as before.
- **Fit moves centres, never radii,** so a stretched proxy never stretches a scallop. It also means a narrow bed can bury clumps inside a mass, which is why a mass never hides what grows on it (`Na__VegContour__IsHidden`).
- **Saved values are integer mm, Y up.** The builder converts to metres once, on the way in.
- **The scene layer imports nothing of the app's.** It takes a small host object from `Na__Vegetation__Runtime__.js`, so the test bench can draw through it. Without a host every draw is a full one.
- **A fat line is never hidden with `.visible`:** empty its count, or hide the root group.
- **Fine grass blades draw on `Na__Vegetation__FineLines` with no fill triangles** (`Vegetation__FineLines__Config`: `WeightShare` 0.55, `LineColour` `#727272`). Single-stroke ornamental grass blades marked `fine: true` skip fill triangles so PureEngine's Sobel depth pass never outlines them in black, and sit lightly beside shrubs and trees at any transparency (v2.99.40).
- **Alpha 0 on the fill is only ever written while MaxEngine's AO runs,** and the AO blur sets it back to 1. It must never reach the page or a still. From the see-through share up the fill is in neither of AO's passes, so it stops: the mark then only cut the wall's own shadow out behind the plant.
- **`Na__VegPath` has a twin.** Cloud Sync's `Na__ValeVisionCloudSync__VegetationSync__.py` ports it, draw for draw, so SketchUp shows a path's plants where the app draws them. Checked against each other by numbers (its DEVLOG, 0.6.0).
- **The object is written whole,** so `Na__VegData__Save` first asks whether the server still holds what this window read, and refuses if not: a SketchUp sync or another window may have changed it.
- **A sheet's plants are a layer of their own,** a twin of the depth fog, never in its base picture. Only a viewport's Vegetation tick brings them in, so no existing sheet moves.

## Checks

```bash
python 53__Vegetation__AssetLibrary/Na__Vegetation__BuildUtil__Library__.py validate
```

```bash
python 53__Vegetation__AssetLibrary/Na__Vegetation__BuildUtil__Library__.py index --check
```

The prototype draws through these modules with the real PureEngine: see its README for how to run it.
