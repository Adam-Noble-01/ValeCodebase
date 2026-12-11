# ValeVision | Detail Library - Development Log

---

## ValeVision Detail Library v0.7.17 - 11-Dec-2026

### The Install Card Knows When the App Is Installed
**Asked by Adam:** Adam, 11-Dec-2026, after Lantern Designer v0.10.24 gave its own manifest entry the id: "Yes, fix them" (the other Vale apps, whose install cards could not tell they were already installed).

- **The manifest names the installed app by its id:** the `related_applications` entry for the Detail Library now carries `"id": "https://app.valegardenhouses.com/detail-library/"`. Chrome and Edge on a computer answer `getInstalledRelatedApps` only for `related_applications` entries that carry the app's absolute manifest id, and only on a page inside that app's scope. Without the id the answer was always empty, so the shared install card kept offering Install to people who already had the app.
- **Files:** `DetailLibrary__Pwa__Manifest__.webmanifest`; the service worker's `NA__DL_SW__VERSION` to v0.7.17 (it keeps the manifest for offline use).
- **Checked:** the manifest parses, and the entry's id equals the manifest's own id resolved against the site. An installed copy picks the manifest up at a later launch.

---

## ValeVision Detail Library v0.7.16 - 08-Dec-2026

### The SSOT Shared Runtime: Other Apps Show a Detail, Open and Shut It, Without Copying a Line
Adam, 08-Dec-2026: "we will port all current made profiles and items to the main Vale Detail library as that now is the new SSOT eveything should be pulling from, so for this roof light feature build out the systems to enable that i.e a api if one does not exist already ... ensure ytou pull from the SSOT and do not duplicate code".

1. **New `02__Src__AppModules/80__System__SsotSharedRuntime/`:** one runtime that fetches a detail (`FetchBundle`, with
   opener, lean and exclude), resolves it in SketchUp mm (no three.js, Node-safe), builds it as a three.js `Object3D`
   with the host's own materials, and drives its kinematics (`CreateKinematicsRig`: open, shut, toggle, pick, click,
   `IsMoving`), with the Detail Library's own hover chip. Files: Loader, Resolve, SceneBuild, KinematicsRig,
   HoverPrompt, Styles and the one Index every host imports. The Lantern Designer's roof vents use it; nothing is
   copied.
2. **The viewer runs on it, with no visible change:** `15__System__ObjectLibraryLoader/Na__DetailLibrary__SceneBuilder__.js`
   (527 to 283 lines) and `25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js` (1,827 to 465 lines) are now
   host adapters over the runtime; every name the viewer's other modules import is still exported. The same numbers in
   every state (`44_3001` ETR and Manual, `21_1001` pegs), the same prompts and clicks.
3. **Node rotations compose T*Rz*Ry*Rx*S,** the order the SketchUp exporter writes; the old Euler order differed only
   for a node turned about X together with Y or Z, and no library assembly has one.
4. **The detail's node groups sit under one Root group** in `modelRoot`.
5. **The GLB copies wait for the runtime** (Adam's ruling R18): made at this publish for the 18 heavy parts the
   roof vent record names, re-proved, and taken out again before the push. On the copies the Lantern Designer's
   drawings drew those parts without their authored edges (the lean path loads the lines GLB for the 3D View's edge
   lines only), and the plan lost 48 to 84 segments inside each vent. Every bundle goes with its parts inline until
   the lean path carries the authored edges. The payload test strips the `Geometry__Glb*` fields from its
   throwaway copy, so it runs on a library with or without copies.
6. **Checked:** `vvdl_check` OK (42 ES modules, 166 JSON, 4 assemblies); the Node tests 68 of 68 (AnnotationModel 29,
   ProfileSweep 5, RoofVentRules 20, SsotRuntime 14), re-run by the MANAGER; the bare runtime page and the viewer's
   clicks in headless Edge; before and after shots the same but for edge speckle and the carousel's fade.

---

## ValeVision Detail Library v0.7.15 - 08-Dec-2026

### API: Other Apps Can Pull a Detail From the Library, Stamped, Lean and Only the Parts They Need
Adam, 08-Dec-2026: "we will port all current made profiles and items to the main Vale Detail library as that now is the new SSOT eveything should be pulling from, so for this roof light feature build out the systems to enable that i.e a api if one does not exist already ... ensure ytou pull from the SSOT and do not duplicate code".

1. **A version stamp on everything:** every manifest item and bundle carries `versionStamp` { ValeId, ContentSha256,
   ApprovedOn, Status, SchemaVersion }. `ContentSha256` covers the record and every part file it hydrates, so a saved
   design can record exactly which version it used, and it is the same however the bundle is asked for.
2. **Bundle options:** `?opener=etr|manual` sends the common parts plus that opener's (from the record's
   `Configurator__OpenerAssetRefs`); `?lean=1` sends heavy parts as GLB copies instead of inline arrays
   (`Geometry__Mode` `GlbLean`); `?include_under_review=0` asks for Approved Standard only; `?parts=record` sends the
   record and its stamp only, for an app that needs only the set-out rules; `?exclude=45_,47_,44_1004` leaves out parts
   by Vale ID or prefix (the record is never trimmed, the stamp unchanged). Without options a bundle is as before.
   Client links still open only Approved Standard details.
3. **GLB copies, made on the PC at publish time:** new `60__Dev__WebBuildUtils/DetailLibrary__BuildUtil__GlbCopies__.py`
   (the JSON stays the master): mesh and lines GLBs in three.js metres, one primitive per DataLib material, with hashes;
   a stale copy is never served. The lines GLB keeps every edge with its authored flags. Each copy carries
   `Geometry__GlbMaterials` and `Geometry__VertexMeanMm`; writing the fields changes only the `Geometry3d` key lines of
   the asset JSON.
4. **Sizes:** `44_3001` is 16.1 MB full, 3.0 MB lean for the ETR vent plus 1.0 MB of GLBs, and 1.7 MB as the Lantern
   asks for it (ETR, its own parts excluded).
5. **Files:** new `Server__Api/Api__ValeVision__DetailLibrary/DetailLibrary__Api__SsotPayload__.py`. **Restart the API
   after the push** (Server Manager 0.17.4 does it).
6. **Checked:** `60__Dev__WebBuildUtils/DetailLibrary__BuildUtil__SsotPayload__Test__.py`, 74 checks on a throwaway copy.

---

## ValeVision Detail Library v0.7.14 - 08-Dec-2026

### Roof Vent `44_3001`: Its Set-Out Rules in the Record, Into Eaves, the Sensor Codes and Any Pitch
Adam, 08-Dec-2026, on the roof vent details: "There should only be one? check for outdated details from the early protoype and discard them using only the latest details", and on pitch: "any pitch, warning below 15 degres".

1. **The record holds the rules** (`44_3001` Meta__Version 0.0.4 to 0.0.10): `Configurator__SetOutRules` (schema 1: the
   pitch range, bays, minimum widths by bays and opener, the kerb up the slope, into eaves, the stopped bar formula,
   the trim override map, the opening angles, the ETR bracket by bays, the ridge datum, the host pane under the vent,
   and `SetOut__SensorAndControl`: rain sensor `30_2002`, thermostat `30_2003`), `Configurator__OpenerAssetRefs`
   (common 40, ETR 10, Manual 6) and `Configurator__OpenerProductRefs`. Callouts CAL-1 to CAL-6 are out again.
   `SetOut__IntoEaves.MaxOverrunPastEavesMm` 40 is provisional (its note says so).
2. **The builder reads them:** `72__Feature__CustomConfigurator/Na__DetailLibrary__RoofVentBuilder__.js` and the vent
   menu take every set-out number from the record (no typed 17.5, 475, 380, 1700, 631, 79, 481, 71, 28, 622, 328,
   30_2002 or 30_2003 left), and the width slider's minimum follows the opener. A record without
   `SetOut__SensorAndControl` is refused, so **the record and the builder ship together.**
3. **Into Eaves** (`IntoEaves`, off or on, default off): an 85 mm bottom rail (the derived profile `44_2003__CFG_IE85`,
   drawn from its ring, never from its GLB), stiles to 645 mm, and nothing below the vent. Off is bit-identical to
   before.
4. **Finishes pass through:** a finish key the record does not list is kept and reported (`unknownFinishKeys`), no
   longer reset to Anthracite; `ApplyFinishes` also rewrites `Geometry__GlbMaterials` on a lean bundle.
5. **Opener Mechanism cards:** `Na__DetailLibrary__RoofVentOpenerGraphics__.js` regenerated, the Manual re-baked at the
   record's 17.5 degrees (Rev 04 Item 1) and both cards baked from the same record state. The generator (vector skill,
   `Graphic__DetailLibrary__RoofVentOpeners.generator`) reads the angles and the hinge from the record and refuses a
   bake taken at any other angle.
6. **Any pitch** (`PitchDeg`, 10 to 45 degrees, default 22.5, step 0.5; the record's `SetOut__PitchMinDeg`,
   `SetOut__PitchMaxDeg` and `SetOut__CanonicalPitchDeg`, Meta__Version 0.0.9). The builder stays pure and host-free:
   at any other pitch it turns every vent node rigidly about the ridge datum line and slides it down the new slope by
   s0(theta) - s0(22.5), where s0(theta) = (28 + 45 sin theta) / cos theta. The ridge (`47_2021`, `47_2001`, `47_2202`,
   `47_2201`) stays; the ridge lead (`44_2021`, `44_2022`, `44_2023`, the saddle `44_1006`) and the block `47_2101`
   bend to the new slope as derived profiles (`__CFG_P<pitch x 100>`); plumb ends stay on their plumb planes; above
   22.5 the gable bar tenons `44_2024` take level seat cuts, and below about 21 degrees the hinge-bay lead `44_2023`
   is dressed over the kerb hinge leaf `30_2071`, 0.5 mm clear. The hinge pivot turns with the vent. The menu has a
   Roof Pitch slider and box, and the badge shows the pitch when it is not 22.5. One limit, a question for Adam: from
   10.0 to 10.8 degrees the kerb hinge leaf touches the ridge alicap curl (at most 18.74 mm2 of section, under 2 mm
   deep), because the vent rises up the slope against the fixed ridge as the pitch drops. A host that leaves the ridge
   parts out of its bundle (the Lantern's `?exclude=`) gets the builder's ring-only stand-ins, now dressed and split
   too, so the vent builds at every pitch there as well.
7. **The outermost part's inset** (`SetOut__OutermostPartInsetMm` 2.7, record 0.0.10): how far inside its outer
   glaze bar centre the vent's outermost own part, the stile side lead `44_2008`, stops along the ridge, the same at
   every width, bay count, pitch and opener. A lantern that stops a vent at a ridge block reads it. A new Node test
   (`RoofVentInset`, 8 tests) builds the vent at each bay count, at three widths and three pitches (10, 22.5 and 45),
   with both openers and run into the eaves, and proves it.
8. **Checked:** Into Eaves off, and 22.5 degrees, bit-identical to the committed builder (22 cases by the
   builder's own check, 14 re-run by the MANAGER, worst difference 0); clevis drift 0.000 mm at 12, 22.5 and 40,
   ETR and Manual, open and shut; every non-ridge node rigid from 11 to 45; a section clash scan from 11 to 45
   finds nothing the 22.5 detail does not already have; the vent built on the bundle the Lantern asks for (its own
   exclude lists, read from its config) from 10 to 45 degrees, both openers, into eaves off and on; the Node tests 98
   of 98 (AnnotationModel 29, ProfileSweep 5, RoofVentInset 8, RoofVentPitch 22, RoofVentRules 20, SsotRuntime 14),
   re-run by the MANAGER at 19:35; `vvdl_check` OK (42 ES modules, 44 Node syntax-checked, 166 JSON, 4 assemblies).
   The VALIDATOR's gates passed, but for its FAIL at 10 degrees (the touch in point 6), which is with Adam.

---

## ValeVision Detail Library v0.7.13 - 08-Dec-2026

### API: A Save Can No Longer Empty the Library Index, and the Health Check Says When the Service Needs a Restart
Adam, 08-Dec-2026: "when i deleted annotations and hit save the roof lantern has all of its timber members missing?"

1. **What happened (live only):** `vale@ValeVision__DetailLibrary` had run since 03-Dec 10:08 UTC, and the 04-Dec push of the API that scans `06__Profiles` was never followed by a restart. Every save rebuilds `ObjectLibrary__MasterIndex__.json` from scratch, so Adam's annotation save on `44_3001` at 14:58 UTC rebuilt it by the 03-Dec rules: 109 items and none of the 38 profiles. Bundles then carried no profile, and all 51 swept members of the live roof vent (timber, aluminium, lead) drew nothing while glass, brackets and other parts still drew. No record was harmed; only the index lost the tier. The fix on live is a restart and one index rebuild (lesson L072 in the skill).
2. **`DetailLibrary__Api__Library__.py`, the index never forgets a record still on disk:** `_carry_forward_unscanned` keeps an entry from the last index when the scan produced neither its id nor its file and its record file is still there, and logs what it kept (`[DetailLibrary] index rebuild kept ...` in the service log). A record deleted from disk still leaves the index. `_read_record_or_none`: a record that cannot be read is skipped, so it keeps its last entry (before, one corrupt record made the whole rebuild raise).
3. **`/api/health` reports `startedUtc`, `codeLoaded`, `codeOnDisk` and `restartNeeded`:** a short sha1 of the API's own `.py` files and `Api__Shared`'s, taken when the process starts and again on each call. `restartNeeded: true` means a push changed the code and the service still runs the old code. The skill's `vvdl_live_graph.py` reads it and exits 2.
4. **Checked:** on a copy of the live library's JSON (read only, one `vps.py` session): the live app code replayed Adam's screen exactly (91 parts, 51 of 51 swept members without a profile), and the index rebuilt by the API code on the live disk brought all 51 back, at the default size and at 600 and 1200 mm. The guards on copies: a scan blind to `06__Profiles` keeps 147 items (the committed code drops to 109), a deleted profile leaves the index (146), a corrupt profile keeps its entry (147, no empty ids), and a clean rebuild keeps nothing extra. Health on a copy of the API: `restartNeeded` false when fresh, true once a file changes. Not pushed yet: live gets this with the next API push, which must be followed by a restart.

---

## ValeVision Detail Library v0.7.12 - 08-Dec-2026

### Assembly Outliner: Its Own Window, a Proper Tree, Pick Only, Arrow Keys and a Right-Click Copy Menu
Adam, 08-Dec-2026: "In Vale Detail viewer the tree view is too small / Instead make it a pop out window like Vale Vision has with its dev menu / then work on creating a better tree menu and features , reference the TrueVision 3d scene inspector window". Then: "Make it alsso when menu is open animations stop otherwise yiy cant selkect items / make it so arrows up/down select through the menu and left/right arrows move through the nesting allowing for quick selection / add a copy feature allowing a user to copy the details of that element to clipboard for easy pasting for bug identification and fixing, create a custom right click menu for this feature".

1. **Its own window:** `26__System__AssemblyOutliner/Na__DetailLibrary__AssemblyOutliner__.js` rebuilt (`Na__DlOutliner`). It opens in ValeVision 3D's own pop-out window (its dev menu's `Na__DevWin`), loaded over a new engine seam, `10__System__EngineHost/Na__DetailLibrary__EngineHost__PopOutWindow__.js` (`Na__DlPopOutHost__*`, nothing copied). The outliner's one element is moved into the window, so every listener stays in the page, and the window opens where it was last left. Dock puts it back on the stage as a tall panel beside Settings & Tools (drag its edge, 320 to 760 px); the last choice is kept, the window by default. A blocked pop-up docks it and says so.
2. **A tree after the Scene Inspector:** 26 px rows with fold chevrons, tier glyphs in their Object Library colours, Vale ID chips, joint and mechanism flags, child counts and an eye on every row; search by name, Vale ID, UID or material; group by assembly tree, Vale ID, material or tier; Unfold All and Fold All; a Selection pane under the tree (drag the divider) with every fact of the part, its breadcrumb and 2D views; a status line. Split into `..._Model__.js`, `..._Tree__.js`, `..._Details__.js` and `..._ContextMenu__.js` beside the shell.
3. **Pick only:** while the outliner is open a click on a part in 3D selects it (its row is revealed) and never opens or shuts it, anything moving stops where it stands, and the hover chip names the part. `25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js`: `SetPickOnly`, `StopAnimations`, `PickNodeAtClient` and `HidePrompt` exported.
4. **Keys:** Up and Down select the row above or below; Right unfolds a branch and steps into its first part; Left steps out to the parent and folds it; Home, End, Page Up and Page Down; Enter or F frames; H hides and Shift+H shows all; I isolates, G ghosts; `*` unfolds the whole branch; `/` or Ctrl+F searches; Ctrl+C copies the details; Escape clears the search, then the selection; O opens and closes. The arrows also work on the 3D stage while the outliner is open, and keys the window does not use (X, the view keys) pass on to the page.
5. **Right-click menu and Copy Details:** right-click a row, or a part in 3D (outliner open or shut), for Copy Details (plain text for a bug report: the detail, the part's name, Vale ID, UID, kind, asset and status, its path and placement, materials and size, resources, the SSOT audit, and the scene state with the page address and time), Copy as JSON, Copy Vale ID, UID, Name, Path or Branch, then Frame in 3D, Isolate, Ghost Others, Hide or Show, Show All, Select Parent, Fold or Unfold Branch, 2D Views, and Show in Outliner when it is shut. Group rows offer Copy List, Frame All and Hide All in Group. A right-drag (a pan) opens nothing.
6. **Hiding and focus:** a part hides through its unit group (`unitGroup.visible`), never the meshes the kinematics own; nothing writes the Object Library. `15__System__ObjectLibraryLoader/Na__DetailLibrary__SceneBuilder__.js`: `ApplyFocusState` takes one part or a set (a group row highlights all its members), and each mesh's highlight material is made once and reused, so stepping with the arrows no longer makes a new one per step.
7. **Styles:** new `03__Style__AppStylesheets/Na__DetailLibrary__Styles__AssemblyOutliner__.css`, imported by the Index sheet; the old column rules (Decision D10) removed from `Na__DetailLibrary__Styles__ViewerAndOutliner__.css`. The docked panel runs to the foot of the stage, or stops above the View Carousel when the detail has saved views.
8. **Shared pieces:** `03__AppUtils/Na__DetailLibrary__UiTip__.js` (0.0.2) shows tips in whichever window holds the element; `30__System__ViewerTools/Na__DetailLibrary__InspectorAndViews2d__.js` exports `BuildOrthoSvg(viewBlock, ownerDoc)`; `index.html` carries the new `<aside id="naDlOutlinerDrawer" class="na-dl-aot ...">`; `01__AppCore/Na__DetailLibrary__Main__.js` wires the outliner, the header button and the left panel's section (Open or Close Assembly Outliner, Show All Parts); `DetailLibrary__Pwa__ServiceWorker__.js` steps `NA__DL_SW__VERSION` to `v0.7.12` (left at `v0.7.6` since 02-Dec), so a warm client drops its old shell cache.
9. **MCP:** the bridge's `getState().outliner` is a compact snapshot and `outliner(cmd, arg)` drives it. New tool `vvdl_outliner` in `96__Dev__McpServer__Python/Na__DetailLibraryMcp__Tools__LiveApp__.py` (state, open, close, select, step, into, out, key, search, group_by, unfold_all, fold_all, hide, show, show_all, frame, menu, close_menu, copy_text); `vvdl_ui_read` reports the outliner's state; `vvdl_select_node` opens it docked. 42 tools.
10. **Checked (sandbox 8047, headless Edge with GPU, `44_3001`, real mouse and keys):** shut, a click opens the vent (0 to 17.5 degrees); O opens the window and the moving vent freezes; 127 rows in the window; a click on the sash selects `SWP-SASH-EXTRUSION-HEAD` and moves nothing; Down, Right, Left and Up step, fold and climb as above; the row menu's Copy Details puts the report on the clipboard; X pressed in the window toggles the page's section cut; Dock; search "chain" 19 rows; group by Vale ID 46 rows; H and Shift+H; a right-click on a part in 3D, docked and with the window open, selects it and opens the menu at the pointer on the page (Copy Vale ID gave `47_2121`); shut, a right-click still opens the menu (with Show in Outliner) and moves nothing; a right-drag and a right-click on empty stage open nothing; no browser errors; `vvdl_check` OK (36 modules).

---

## ValeVision Detail Library v0.7.11 - 08-Dec-2026

### Opener Mechanism as Picture Cards, Baked From the 3D Model
Adam, 08-Dec-2026: "The lantern designer uses csg graphics to explain items in the menu rather than these hideous dropdowns ... I suggest showing a 2d section showing the two so figure out a way to bake the 3d sections to 2d for tracing in a simplified graphical 2d way that comminicates the two types of vent options, then update the UI in the detail library to have these as graphical cards to pick from".

1. **New `04__MathUtils/Na__DetailLibrary__SectionBake2d__.js` (0.0.1):** cuts every mesh of the open detail with one plane and returns the cut lines in section mm, part by part (label, Vale code), chained into closed loops. Plain arithmetic on the position buffers, no three.js import. On the MCP bridge as `bakeSection2d({axis, atM})` and `partBounds(filter)`; read only, never called by the UI.
2. **New `72__Feature__CustomConfigurator/Na__DetailLibrary__RoofVentOpenerGraphics__.js` (generated):** the ETR and manual card drawings. `44_3001` baked open at full travel (17.5 and 12.5 degrees): a cut through the glass bay for the roof, a cut on the centre line for the opener, the bay cut shut for a dashed ghost. Each family of parts unioned into one silhouette and simplified; the ridge and head flashings left out so the opener reads at card size. Generator and baked sections in the vector skill's `01__ProductionFiles/Graphic__DetailLibrary__RoofVentOpeners.generator/`; literal-colour copies in `01__AppAssets__DetailLibrary/UiGraphics__ConfiguratorCards/`.
3. **`Na__DetailLibrary__CustomConfigurator__.js`:** Opener Mechanism is now two picture cards (`Na__DlConfigurator__BuildGraphicCards`): the Lantern Designer's Set Out To pattern, the chosen card ticked, the other faded, an (i) in each card's corner. The ETR Rain Sensor and Thermostat dropdown is a two-way pill, Fitted or Actuator Only (`Na__DlConfigurator__BuildSegmentedControl`). Same parameters, same values.
4. **`Na__DetailLibrary__Styles__SidePanels__.css`:** new region for `.na-dl-pick-card`, `.na-dl-segmented` and the drawing classes `.na-dl-vent-graphic__*` (roof light grey, glass a pale tint, the opener the only navy, the travel arrow blue; non-scaling strokes).
5. **Checked (sandbox 8046, headless Edge, `44_3001`):** real mouse clicks on the Manual card switch the opener to the screwjack linkage and back; the Actuator Only pill sets the sensors off; the Opener section stays open through each rebuild; no new browser errors; `vvdl_check` OK (31 modules); both SVGs `lint_svg.py` clean.

---

## ValeVision Detail Library v0.7.10 - 08-Dec-2026

### Right Panel: One Menu, Actions Then Configuration, No Tabs
Adam, 08-Dec-2026: "the right side menu i have a problem with, i dont like it having 2x tabs, instead make it so actions and configuarations are in the same single menu actions first and configurations section both folded by default."

1. **`index.html`:** the `Actions` | `Configure` tab bar is gone. The top strip now reads `Actions & Configuration`, and one scroll area `#naDlRightScroll` holds two group sections: `#naDlGroupActions` (header button `#naDlTabActions`, body `#naDlActionsScroll`) then `#naDlGroupConfigure` (header `#naDlTabConfigure`, body `#naDlConfiguratorDrawer`, staff only, shown only on configurable details). The old ids are kept, so the activity log and the MCP keep working.
2. **`01__AppCore/Na__DetailLibrary__Main__.js`:** `activeRightTab` now means the open group: `'actions'`, `'configure'` or `null`. Every detail load starts at `null` (both folded) unless opened with `configure=1`. Clicking a group heading toggles it and folds the other (`Na__DlMain__ToggleRightGroup`); the header Configurator button and the configurator's close now fold rather than jump to Actions. The MCP bridge's `openAccordion` unfolds the parent group first.
3. **`03__Style__AppStylesheets/Na__DetailLibrary__Styles__SidePanels__.css`:** new region `.na-dl-rgroup`: 50 px group headings, 14.5 px bold with a chevron and lead icon, the same idle fade as the rest of the panel; the nested sections inside are indented 34 px so the two levels read apart.
4. **`03__AppUtils/Na__DetailLibrary__ActivityLog__.js`:** the Configure label now reads "the Configuration section".
5. **Checked (sandbox 8046, headless Edge, `21_1001`):** both groups folded on load; Actions open shows its three sections; Configuration open folds Actions and shows its six; `configure=1` opens Configuration; no browser errors; `vvdl_check` OK.

---

## ValeVision Detail Library v0.7.9 - 08-Dec-2026

### Section Cut Fill Now ValeVision 3D's Own Clean Cap
Adam, 08-Dec-2026: "Update the Vale Detail Library's 3D Viewer to use the same style of Cross section fill as ValeVision 3D so it creates a lovely clean infill on the cut, currently it dosnt fill the cuts correctly".

1. **Why it broke:** the old cap fanned triangles from each mesh's centroid, so it filled straight across hollow chambers, rebates and every concave profile (the sash extrusion, kerb upstand and flashing on `44_3001`). It also sat on layer 1, which MaxEngine's SSAO and profile-line pre-passes skip, so they saw the model's insides through the fill and smeared grey over it.
2. **New engine seam (`10__System__EngineHost/Na__DetailLibrary__EngineHost__SectionCaps__.js`, 0.0.1):** loads ValeVision 3D's `41__System__CrossSectionView/Na__CrossSectionView__CapGeometry.js` over `vv3d/` (welded loops, Clipper2 union, earcut with true holes) and reads ValeVision's `Na__CrossSectionView__Config.json` for the fill colour, line colour and width (`#f0f0f0`, `#323232`, `2 px`). Nothing copied. Detail-scale tolerances of its own: a `0.05 mm` weld and loops down to `0.05 mm2` (ValeVision's building values, `0.25 mm` and `400 mm2`, would delete beads and gaskets). A sibling file, not an edit to `Na__DetailLibrary__EngineHost__.js`, because another writer had that file open the same morning; `vvdl_check.py` treats the whole folder as the seam.
3. **`41__System__CrossSectionCut/Na__DetailLibrary__SectionMeasureCallouts__.js`:** caps each part (its asset unit group) on its own, so the frame, bead, gasket and glass keep their own outlines, then joins them into ONE persistent fill mesh and ONE `LineSegments2` fat outline, on layer 0 like ValeVision. The fill is turned to face the viewer of the cut (MaxEngine's normal pre-pass draws front faces only). Caps sit `0.02 mm` into the kept half-space (the global clip plane would cut them on the other side); the outline carries the authored edges' log-depth bias. Parts hidden through a parent node no longer cap. New `Na__DlTools3d__State.sectionStats` (parts, loops, open chains, triangles, ms).
4. **Checked (sandbox port 8049, headless Edge, GPU):** `44_3001` X 30%: 19 parts, 21 loops, 0 open chains, 22 ms; flipped the same. `21_1001` X 50%, Y 45%, Z 45%: 12, 10 and 8 parts, 0 open chains, 8 to 12 ms. Fill renders `#dedede` on every part, as ValeVision's `#f0f0f0` does through MaxEngine. No new console errors. `vvdl_check` OK.
5. **Live re-cut (Adam, 08-Dec-2026: "Yes live recut"):** `Na__DlTools3d__LiveRecutFrame` sits in the engine's `frameCallbacks`, registered after `Na__DlKinematics` (Main initialises the kinematics first), so it cuts in step with each frame whenever a part moves, shows or hides: casement and vent swings, explode, chain links. Each part's cap is cached against its world matrix, so only moving parts are cut again; the plane holds still while parts move, and a slow cut waits as long as it took before the next. Every control (axis, slider, flip, open, configure rebuild) still cuts all parts afresh. `sectionStats` adds `recutParts` and `live`. Checked: `44_3001` vent opening to 17.5 degrees, 47 live cuts at 1 to 2.6 ms (21 to 27 moving parts of 65); `21_1001` casement opening to 60 degrees, 96 live cuts at 0.7 to 3.2 ms; 0 open chains throughout, and no cuts once still.

---

## ValeVision Detail Library v0.7.8 - 03-Dec-2026

### Every Record Set to Under Review; Employees Still See Under Review
Adam, 03-Dec-2026: "Update on the server all items instead of approved to under review, nothing in there components products or details is yet approved".

1. **Object Library (`10__ObjectLibrary__ValeStandards`):** all 79 records (38 components, 38 products, 3 assemblies) moved from `Approved Standard` to `Under Review`: `Identity__Status` in each record and `Item__Status` in `ObjectLibrary__MasterIndex__.json`, written with `write_json_atomic(..., house_style=True)`; nothing else changed. `Identity__ApprovedBy` and `Identity__ApprovedOn` were left in place.
2. **API (`DetailLibrary__Api__Library__.py`):** new `_statuses_visible_to(user)`. Employee and up now see `Under Review` as well as `Approved Standard` in `/api/library/index` and `/api/library/bundle/<id>`; Affiliates see only `Approved Standard`; Draft and Superseded stay Management and up. Clients (share links) still need `Approved Standard`, so client links and new share links refuse every item until it is approved again (Adam's choice "A").
3. **Checked:** `vvdl_validate` 0 issues, `vvdl_check` OK, Flask gate test (AppAdmin, Management, Employee 79 items and bundle 200; Affiliate and signed out 0 and 403; every client 403), pushed (`detaillibrary` stamp `20261203-100831`, `server-api` `20261203-100842`), `vale@ValeVision__DetailLibrary` restarted, live master index reads 79 `Under Review`.

---

## ValeVision Detail Library v0.7.7 - 02-Dec-2026

### Cast Aluminium Rainwater Catalogue (`52_1001..52_1020`) & Smart Configurable Rainwater Assembly (`53_1001`)
Adam: "Dont use multiple assemblies, be smarter and use on Build a rainwater pipe and hopper assembly allowing users to set its height, if theres an elbow around a cill, ceill height it has to avoid, brackets spaced along virtical pipe etc."

1. **New Parametric Rainwater Engine (`72__Feature__CustomConfigurator/Na__DetailLibrary__RainwaterBuilder__.js`):**
   - Added `RainwaterSystemParametric` parallel to `CasementWindowParametric`, wired cleanly through `Na__DetailLibrary__ParametricBuilder__.js` and `Na__DetailLibrary__CustomConfigurator__.js` without touching casement window behaviour.
   - Pre-hydrates all 20 cast rainwater components (`52_1001..52_1020`) via `Configurator__ExtraAssetRefs` so users can live-configure overall drop height (`1400..4200 mm`), pipe bore (`3"` or `2.5"`), hopper head (`52_1001` Standard Rectangular, `52_1002` Vale Serpentine 220mm, `52_1003` Vale Serpentine Deep 275mm, `52_1004` 45-degree External Corner, or Domed Top Cap), cill/plinth offset elbow (`Straight`, `Single S-Bend Over Plinth / Cill`, `Double S-Bend Over Deep Plinth`, or `Double Swan-Neck Bypass Around Cill Band`), cill elevation (`300..1800 mm`), wall bracket style (1-axis neck-fitted so backplates stay flush to the wall on every hopper depth, plus auto Corner V-Brackets on `52_1004`), maximum vertical bracket spacing (`450..1200 mm`, auto-spaced clear of sockets and elbows), bottom discharge (`52_1015` eared shoe or plain drain gully), and DataLib Vale Paint Card / Farrow & Ball (`MAT301..MAT312`) + M8 fixing bolt finishes (`MAT612..MAT617`).
   - Updated `Na__DetailLibrary__Main__.js` (`RenderActionsTab`) to gate `Casement Stays` and `Casement Fastener` accordions strictly on `CasementWindowParametric`, displaying clean `Exploded Assembly` controls for rainwater systems.
2. **Real Object Library Catalogue Expansion (`10__ObjectLibrary__ValeStandards`):**
   - Registered series bands `52` (`52_1000__RainwaterComponents`) and `53` (`53_1000__RainwaterAssemblies`) in `ObjectLibrary__Register__SeriesAndShelves__.json` and added `RES-MAT-CAST-ALUMINIUM` + `RES-FIN-BRUSHED-STEEL` in `01__Resources/ObjectLibrary__Resources__CoreCatalogue__.json`.
   - Published 18 visible cast rainwater components (`52_1001..52_1018`), 2 hidden cut-to-length pipe barrel sub-parts (`52_1019`, `52_1020`), and ONE configurable rainwater assembly (`53_1001__RwpAsm__Configurable`) with 19 freshly baked `1200 x 900` studio WebP thumbnails + 4 View Carousel scene thumbnails (`79` indexed items, `vvdl_validate` `0` issues, `vvdl_check` `0` errors).
3. **SketchUp Exporter Inverted-Solid Normal Fix (`Na__ComponentEditorTools__McpOperations__DetailLibrary__.rb`):**
   - Discovered that SketchUp's `Group#volume` is always unsigned (`>= 0`) even on wholly inside-out revolved solids, causing dark inside-out PBR shading on revolved cast collars in Three.js.
   - Added `Na__ComponentEditorTools__SignedVolume` (signed tetrahedron volume) and `pm.normal_at` dot-guard in `WalkMeshEntities` to flip inverted manifold solids cleanly at export time without mutating source `.skp` files (verified `52_1003` outer outlet socket: `3,456` outward normals, `0` inward).

---

## ValeVision Detail Library v0.7.6 - 02-Dec-2026

### Main Catalogue Immutability vs Editable Client Configuration Models & Full MCP Coverage
Adam: "update the skill inline with new features and add any missing mcp supports / secondly check the configuration items, these should not materially save anything when users use the menu until they commit to a client sharing version ... the configurations are for demonstration and explanation rather than editing the actual source data on the server for the detail. this stops users destroying files and assemblies in the manner that i think i accidentally did. / by contrast on client configuration models you should be able to edit and save their configurations in case you need to go back and update anything on a particular project, the main details library is more of an interactive catalogue".

1. **Catalogue Immutability (Frontend + Server Belt-and-Braces):**
   - Fixed the root cause in `70__Feature__AuthoringStudio/Na__DetailLibrary__AuthoringStudio__.js`: it previously bound to `sceneCtx.bundle.record` (the parametrically mutated bundle containing synthetic `CFG-*` nodes and `__CFG` 9-slice asset IDs) instead of `sceneCtx.rawBundle.record`. Clicking `Save Standard` or `Save View` while `Configure` was modified previously overwrote the canonical SSOT assembly JSON on disk.
   - `AuthoringStudio.js` now binds strictly to `sceneCtx.rawBundle.record`, hides completely when a Client Configuration Model (`DMO-*`) is open (`Na__DetailLibrary__Main__.js`), and locks `Save Thumbnail` and `Save View` with a clear `Catalogue Protected` banner + `Reset to Unmodified Standard` button whenever temporary `Configure` or `Explode` preview changes are active.
   - `POST /api/library/item/<vale_id>` (`DetailLibrary__Api__Library__.py`) now enforces a hard server-side guard: rejects `400` on any `CFG-*` node or missing/__CFG `Node__RefValeId`, rejects `SCN-EXPLODED` preset thumbnails, and on browser authoring saves (`allowGraphWrite: false`) merges only `Identity__Status`, `Callouts`, and non-exploded `Scenes` while keeping canonical `Nodes`, `Kinematics`, `Configurator`, `Geometry3d`, and `SourceFiles` untouched.
   - `Na__DetailLibrary__ClientLinks__.js` blocks creating a plain standard client link while unsaved `Configure` preview edits are active, offering `Commit & Share Custom Demo` or `Reset & Share Unmodified Standard`.
2. **First-Class Editing & Saving on Client Configuration Models (`DMO-*`):**
   - `72__Feature__CustomConfigurator/Na__DetailLibrary__CustomConfigurator__.js` clearly distinguishes **Interactive Catalogue Mode** (`Preview Only: standard <id> is never modified` + `Commit to Client Demo...`) from **Client Configuration Mode** (`DMO-*` loaded: top quick-save bar with `Save Changes` and `Revert`, metadata dirty tracking, `Duplicate as New`, and automatic un-exploded `1200 x 900` `4:3` WebP thumbnail re-bakes while keeping live client share links active).
3. **Expanded `valedetaillibrary` MCP Server (`39` tools total):**
   - Added `vvdl_demo_get`, `vvdl_demo_update`, `vvdl_share_manage`, `vvdl_view_carousel`, and `vvdl_panel_control` in `Na__DetailLibraryMcp__Tools__LiveApp__.py` (plus non-clobbering `_ensure_api_session` so share/demo API calls never navigate away from an open 3D Viewer tab).
   - Fixed `vvdl_server_compare`, `vvdl_server_push`, and `vvdl_server_collect` in `Na__DetailLibraryMcp__Tools__LibraryAndSu__.py` to target the real `VirtualServerManager` mappings (`detaillibrary` and `server-api --scope Api__ValeVision__DetailLibrary`).

---

## ValeVision Detail Library v0.7.5 - 02-Dec-2026

### Updated Main Gallery Thumbnails (Regular Slightly-Open Windows, Zero Exploded Views) & MCP Batch Baker
Adam: "Excellent work now we just need to update the main gallery thumbnails as they reflect the pre change versions / using mcp do this, build additional tools as required if required to complete this task" and "the exploded views are ugly dont use that just the regular with the windows open slightly".

1. **Fixed `Item__ThumbnailUrl` alphabetical collision across all indexers (`DetailLibrary__BuildUtil__ObjectLibrary__.py`, `DetailLibrary__Api__Library__.py`, `Na__DetailLibraryMcp__Tools__LibraryAndSu__.py`):**
   - `build_master_index()` previously scanned `Content__Thumbnails/` alphabetically without excluding `*__Scene__*`, causing `21_1001__Scene__SCN-EXPLODED__.webp` (`'S' < 'T'`) to overwrite `21_1001__Thumbnail__.webp` when `ObjectLibrary__.py index` ran.
   - All indexers now strictly prefer `<ValeId>__Thumbnail__.webp` and exclude `*__Scene__*`.
   - Removed the `SCN-EXPLODED` preset from `DetailAssembly__Record__Scenes` on `21_1001` and `21_1002` and deleted legacy `*__Scene__SCN-EXPLODED__.webp` files so exploded thumbnails never appear on Gallery cards or in the View Carousel (staff retain the manual `Explode Assembly` slider in `Actions -> Opening & Explode`).
2. **Perspective `4:3` studio frustum framing (`Na__DetailLibrary__EngineHost__.js`, `Na__DetailLibrary__AuthoringStudio__.js`, `Na__DetailLibrary__Main__.js`):**
   - Added `Na__DlEngine__FrameForCardThumbnail` to fit visible 3D mesh bounds perspectively dead-centre into the exact `4:3` Gallery crop (`1200 x 900` WebP), exposed on `window.__Na__DetailLibrary__McpBridge`.
3. **Upgraded `vvdl_thumbnail_bake` and added `vvdl_thumbnail_bake_batch` (`96__Dev__McpServer__Python/Na__DetailLibraryMcp__Tools__LiveApp__.py`):**
   - `vvdl_thumbnail_bake` now enforces `explode_factor = 0.0` by default, poses window arrangements slightly open (`22 deg` Side-Hung, `14 deg` Top-Hung with `JNT-FASTENER-LATCH = 90 deg`), supports `joint_poses`, `camera_dir`, `camera_position_mm`, `camera_target_mm`, `padding`, `width_px` (`1200`), and `include_scenes`, and promotes `.webp` files + `MasterIndex` via Win32 `\\?\` extended-length paths.
   - New `vvdl_thumbnail_bake_batch` bakes all `58` Object Library items (plus `16:10` View Carousel scene thumbnails on assemblies) in a single warm headless Edge session without reloading `MaxEngine`.
   - Also updated `vvdl_open` (`view` supports `details`, `demos`, `components`, `products`, `resources`) and `vvdl_ui_read` / `vvdl_select_node` / `vvdl_demo_list` for `v0.6.0+` full-height side panels.
4. **Re-baked all `58` Gallery thumbnails (`21_1001`, `21_1002`, `20_1001..20_1018`, `30_1001..30_1076`):**
   - Verified visually in headless Edge across `Details`, `Components`, `Products`, and the `21_1001` 3D Viewer (`0` browser errors).

---

## ValeVision Detail Library v0.7.4 - 02-Dec-2026

### Interactive Annotations: Click a Part, Drag, Edit in Place, Undo, Save
Adam: "Improve the annotation system they are unforgving and ytou cant interact with them once created, so make a more
interactive annotation adding and editing system. ensure full mcp support and test and visually validate it looks good
and feels intutive too making it easy for people to add annotatrion leaders and to edit exiting".

1. **New module `02__Src__AppModules/42__Feature__InteractiveAnnotations/` (0.0.1):**
   - `Na__DetailLibrary__AnnotationModel__.js` (`Na__DlAnnoModel`): the rules, with no three.js and no DOM. Numbers
     always 1..n in list order, ids `CAL-<n>` never reused in a session, 0.1 mm rounding, validation, drags as live
     previews committed as one undo step, undo and redo, replace-all for a recovered draft, and the screen maths
     (where a leader meets the bubble's border, candidate spots for a new bubble).
   - `Na__DetailLibrary__AnnotationEditor__.js` (`Na__DlAnno`): the person's side. It draws the numbered bubbles, the
     anchor dots and the leaders over the stage, and its own panel at the stage's top-right: the annotation bar (Add,
     Undo, Redo, status, Save Annotations, Done) over the selected annotation's card.
   - `03__Style__AppStylesheets/Na__DetailLibrary__Styles__Annotations__.css` (0.0.1), loaded by the editor's own
     `<link>` from `import.meta.url`.
2. **What a person does** (Management and AppAdmin on a standard; everyone else reads):
   - **Add:** press N or Place Callout. A gold ghost dot follows the surface and a chip names the part; a click drops
     the anchor on that part and opens the title in the bubble with the part's name selected. Enter keeps it, Esc
     leaves nothing behind. An orbit drag never places, and the casement does not swing while the tool is armed.
   - **Select:** click a bubble or its anchor: the number turns gold, the anchor shows a ring handle, and the card shows
     the title, the note, the part it is on, client visibility, number down and up, and Delete. Empty space deselects.
   - **Move:** drag the bubble (it slides on a plane facing the camera). Drag the anchor onto another part: it snaps to
     the surface under the pointer, turns gold over a part and re-targets `Callout__TargetNodeUid`, while the bubble
     stays where it is. Dropped on nothing, it goes back.
   - **Words:** double-click a bubble (or Enter while selected) to edit the title in place; the card edits the note.
   - **Keys:** N, Esc, Delete or Backspace, Enter, Tab (next annotation), Ctrl+Z, Ctrl+Y (or Ctrl+Shift+Z), Ctrl+S.
3. **Feel:** leaders end on the bubble's border, never through it, with a white halo. Anchors ride their part: a leader
   follows the swinging casement, the exploded view and a configured width. New bubbles start up and outward, inside
   the free stage between the side panels, clear of the view carousel, the panel and their own anchor. Staff-only
   annotations have a dashed bubble and an eye-off mark. Tips through `Na__DlTip`, icons through `Na__DlIcon` (Undo and
   Redo icons added by the UI team).
4. **Saving is deliberate (MANAGER ruling: these are Approved standards):** Save Annotations (primary while there are
   unsaved changes, or Ctrl+S) reads the record fresh, replaces only `DetailAssembly__Record__Callouts` and posts it
   through the existing `POST api/library/item/<id>` (Management and up, house JSON). Save Standard and Save View save
   them too and clear the unsaved state. Unsaved edits are kept as a recovery draft in the browser, offered back with
   Restore or Discard when the detail reopens, and leaving the page with unsaved changes asks first.
5. **Data:** the existing `Callout__*` keys in SketchUp Z-up mm, stored in the assembly's rest pose; no new key. Client
   links still get only `Callout__ClientVisible: true` from the API.
6. **Hooks in shared files:** `Main.js` (one import, `Na__DlAnno__Initialize` after the section tools, and the key
   handler now ignores keys held with Ctrl, Cmd or Alt, so Ctrl+S no longer toggles the stays, nor Ctrl+C Configure,
   Ctrl+F Fit or Ctrl+L the fastener); `41__System__CrossSectionCut` (callout drawing hands over to the editor);
   `70__Feature__AuthoringStudio` (Place Callout arms the editor in place of two `window.prompt`s, and its saves tell
   the editor what they wrote).
7. **MCP (`96__Dev__McpServer__Python/Na__DetailLibraryMcp__Tools__Annotations__.py`, 0.0.1):**
   `vvdl_annotation_list`, `vvdl_annotation_add`, `vvdl_annotation_edit`, `vvdl_annotation_delete` (sandbox by
   default, real only with `confirm_real_data`), and `vvdl_annotation_live`, which presses the real editor with
   Playwright's mouse and keys (add, select, drags, words, visibility, renumber, delete, undo, redo, save, keys, draft,
   reload). The selftest runs an annotation round trip and the Node tests; the MCP README lists the tools.
8. **Checked:**
   - `node --test 81__Testing__NodeUnitTests/Na__DetailLibrary__AnnotationModel__Test__.mjs`: 29 pass.
   - MCP selftest passes; the data tools round-trip a record back to byte-identical.
   - On agent sandbox 8048, in headless Edge, with real pointer events and 0 browser errors: every action above.
     Save writes only the callouts (a key-by-key diff against real), the file equals the screen after Save and after a
     reload, an anchor on the casement moves with it while frame anchors stay put, Ctrl+S saves and leaves the stays
     alone, an unsaved drag comes back as a draft after a reload, an Employee reads all and edits nothing, and a
     client link shows only the client-visible annotations, read-only.
   - Shots: `D:\99_Temp__TempFiles\Na__AgentJobs\2026-12-02__DetailLibrary__UiUpgrade\04__Captures\Annotations\`.
   - `vvdl_check.py` passes. Nothing written to real (both assemblies' annotations are still empty), nothing committed
     or pushed.
9. **Try this** (signed in as Management or AppAdmin, on 21_1001 or 21_1002):
   1. Press N, hover the headbeam (the chip names it), click, type a title, press Enter.
   2. Drag that bubble somewhere clear; press Ctrl+Z and watch it go back, then Ctrl+Y.
   3. Select it and drag its anchor ring onto the cill: the leader re-points and the card says "On ... Cill".
   4. Double-click the bubble and change its words; add a note in the card.
   5. Click Client links in the card to make it Staff only (the bubble turns dashed), then open a client link: it is
      not there.
   6. Add a second annotation, use the card's number down to make it number 1, then Delete it and Ctrl+Z it back.
   7. Open the casement from Actions: a leader on the casement follows it.
   8. Make a change and reload without saving: the bar offers the draft; Restore, then Save Annotations.

---

## ValeVision Detail Library v0.7.3 - 02-Dec-2026

### What People Do in the App Reaches the Server's Activity Ledger
Adam: "Add server support for vale detail library and report users key actions when using the app."

1. **`03__AppUtils/Na__DetailLibrary__ActivityLog__.js` 0.0.1 (new):** reports the key actions through the shared
   `ValeShared__ActivityLog__.js` (`window.ValeActivity`) to `POST /detail-library/api/activity`. It only listens:
   clicks and changes in the capture phase, read a moment later so a toggle's new state shows, and the open detail
   read from Main.js's state through one getter. Every call is wrapped, so it can never fail the app.
2. **What is reported** (actions the server already takes, so no API restart for them):
   - `model.open`: a detail on screen (Project its ValeId, Target its name; Detail `LoadSeconds`, `Demo`, `ClientLink`);
   - `view.open`: a gallery tab or shelf, the Custom Configurator, the Assembly Outliner, the Share Link box, Client
     Demonstrations, the Configure tab, the 2D views;
   - `search.use`: the gallery search once typing stops (Target the words, Detail `Results`);
   - `scene.view`: a saved view picked on the carousel;
   - `tool.use`: Section Cut, 3D Measure, Flip Cut, Open / Shut, Stays, Fastener and Night-Vent, the exploded and
     casement sliders once let go (Detail `On`, `Percent`, `Value`);
   - `settings.change`: render mode, Ground Grid, Callouts, and the configurator's changes summed up 2.5 s after the last;
   - `view.reset`: Fit View; `visit.summary`: time on screen, time active, turns, zooms and slides on the model.
   The shared script already reports `app.open`, `project.open`, `link.copy` and `file.download`; the API reports the
   client links, `demo.save`, `detail.save`, `detail.thumbnail` and `source.download`.
3. **A client link is known by 8 characters only:** `index.html`'s activity script carries `data-link-prefix="8"`
   (shared script 1.2.1), so the page sends the token's first 8 characters, the same 8 the API records, and the ledger
   never holds a link's whole key. `Server__Api/Api__Shared/ValeShared__Activity__.py` 1.2.4 takes the 8 and cuts every
   Detail Library report to 8 whatever a page sends; until `vale@ValeVision__DetailLibrary` restarts, the live server
   drops the 8 (safe, just not joined).
4. **`Na__DetailLibrary__Main__.js`:** the import and one `Na__DlActivity__Initialize({ getState })` line in `Start`.
5. **The Server Manager 0.17.3** names the app in tabs 05 and 06, counts a CAD file as a Download, adds tools,
   searches, CAD files and demos to Insights, joins a link's events by its 8 characters, and has a Client journey in
   ValeVision Detail Library card; its ValeVision 3D cards count ValeVision 3D only (its DEVLOG).
6. **Checked:** `vvdl_check.py` OK; ESLint no-undef clean on the module, Main.js and the two Server Manager tabs. On an
   agent sandbox (8052), real presses in headless Edge as an Employee and then on a client link with no sign-in: every
   action above reached the sandbox ledger (model.open 1.5 s, the client's 1.1 s; visit 27 s), the client link's lines
   carry exactly 8 characters, 0 page errors. The 2D Views button was not on the panel, so it is untested.
7. **Versions:** AppConfig `Meta__Version` and the service worker's cache still read 0.7.2 (the service worker is the
   MANAGER's file); the MANAGER steps them with the release.

---

## ValeVision Detail Library v0.7.2 - 02-Dec-2026

### Its Own Installed App: Its Own Worker, Its Own Cache, Its Own Install Guide
Adam: "We need to make this app a proper PWA though with its own cache and install. as installing makes it fight with
ValeVision 3D when this needs to be its own app".

1. **Why it fought ValeVision:**
   - The install card's "Show me how" asked the guide for `?app=detaillibrary`, a key the guide did not know, so it fell
     back to ValeVision and taught installing ValeVision (which the guide also calls ValeVision 3D).
   - The manifest did not name itself in `related_applications`, so the card could not see an installed copy and kept
     offering to install it.
   - The installed ValeVision app's scope is `/`, the whole site, so `/detail-library/` sits inside it as well as being
     its own app. ValeVision's scope is unchanged (it is ValeVision's design, so ValeVision 3D opens inside its window).
2. **Manifest (`DetailLibrary__Pwa__Manifest__.webmanifest`):**
   - `id`, `scope` and `start_url` are written in full as `/detail-library/`. The `id` is unchanged, so a copy already
     installed carries on.
   - Its name and icon are unchanged, so installed copies get no "review name update" prompt.
   - The 512 px icon is added (maskable).
   - `related_applications` names this manifest, so the install card knows when it is installed.
   - `launch_handler` `navigate-existing` reuses an open window, and `handle_links` `preferred` takes its own links.
   - Four shortcuts open the tab paths: Details, Components, Products and Client Demos.
3. **Service worker (`DetailLibrary__Pwa__ServiceWorker__.js`, was network-only), with its own caches:**
   - **Caches:** `valedetaillibrary-shell-v0.7.2` holds the app's files, the shared Vale assets and the MaxEngine
     modules it loads from `/valevision/`. `valedetaillibrary-vendor-v1` holds the version-locked libraries.
   - **Pages:** network first, with the app's own page offline, so every tab path, client demo path and detail link
     opens offline.
   - **App files:** network first, with the cached copy offline.
   - **Vendor files:** cache first.
   - **Never cached:** the API (sign-in, records, saves, share links, CAD downloads), `ServerData__` CAD masters, the
     deploy stamp and anything other than a GET.
   - **Clearing:** activate deletes only its own older `valedetaillibrary-` caches, and lookups read only its own caches.
   - A `NA__DL_SW__Info` message reports its version and caches.
4. **`index.html`:** the worker registers with `updateViaCache: 'none'`, so the browser always checks it against the
   server.
5. **Install guide (`Vale__ValeVision__Help/install-app/index.html`):** `detaillibrary` is in its app list, with
   `snips: false` until its pictures are made, so "Show me how" now teaches installing the Detail Library.
6. **Versions:** AppConfig `Meta__Version` 0.7.2; the worker's `NA__DL_SW__VERSION` v0.7.2.
7. **Checked on agent sandbox 8054, in headless Edge:**
   - **Worker:** it runs at `/detail-library/` and controls the page; ValeVision 3D keeps its own at `/valevision/`.
   - **Its own caches:** 32 of the app's files, 17 engine modules and 18 vendor files, with no API, private CAD or
     stamp entries.
   - **Clearing:** a planted old `valedetaillibrary-` cache was deleted. A planted `valevision3d-` cache, another app's
     cache and ValeVision 3D's own cache all survived.
   - **Offline:** the page, `/details`, `/client-demo/DMO-TEST` and `?detail=21_1001` each returned 200 from the worker.
   - **Install:** in a normal browser profile, `Page.getInstallabilityErrors` and the manifest errors are both empty,
     and the app id is `/detail-library/`.
   - **Signed in:** detail 21_1001 opens as AppAdmin with 37 meshes, the carousel and no browser errors.
   - `vvdl_check.py` passes.

---

## ValeVision Detail Library v0.7.1 - 02-Dec-2026

### Full-Bleed 3D Canvas & True Translucent Panel Surface Fade
1. **Full-Bleed `#renderCanvas` Behind Overlay Side Panels (`Na__DetailLibrary__Styles__SidePanels__.css`):** Changed `#naDlStageCentre` (`#renderCanvas`) to run full-bleed (`inset: 0`) behind the Left (`365 px`) and Right (`408 px`) side columns so the 3D window and studio grid never clip against opaque side walls, while keeping `#naDlViewCarousel`, `#naDlOutlinerDrawer`, and `#naDlCalloutCard` centred inside the open safe area (`--Na_Dl_SafeLeft` / `--Na_Dl_SafeRight`).
2. **True Panel Surface Fade (`Na__DetailLibrary__Styles__SidePanels__.css`):** Idle panels now fade the panel container, top tab strip, and accordion headers themselves to see-through translucency (`rgba(255, 255, 255, 0.34)` at `opacity: 0.45`) over the live 3D canvas, materialising smoothly (`0.3s ease`) to frosted `rgba(255, 255, 255, 0.97)` (`backdrop-filter: blur(8px)`) on hover, focus, active `(i)` tooltip, or resize drag.

---

## ValeVision Detail Library v0.7.0 - 02-Dec-2026

### ValeVision 3D View Thumbnail Carousel, Idle 50% Menu Fade, 20% Wider Readable Panels & 26 mm Sole Standard
1. **ValeVision 3D Presentation View Thumbnail Carousel (`index.html`, `Na__DetailLibrary__ViewCarousel__.js`, `Na__DetailLibrary__EngineHost__.js`, `Na__DetailLibrary__Kinematics__.js` & `DetailLibrary__Api__Library__.py`):** Replaced the `Saved Views` / `Camera Views` accordion section in `Right -> Actions` with a bottom-centred Presentation View Thumbnail Carousel (`#naDlViewCarousel`) matching `ValeVision 3D`'s exact layout, Prev/Next wrap cycling (`‹` / `›` and `PageUp` / `PageDown`), `#1a7fc4` active ring, card-pop scale animation (`@keyframes na-dl-carousel-card-pop`), smooth `easeInOutCubic` camera + casement joint + explode transitions, and `50%` idle opacity fade (`3600 ms` initial reveal hold, `2600 ms` flight hold). Baked static `16:10` (`420 x 270`) WebP scene thumbnails (`Content__Thumbnails/<ValeId>__Scene__<SceneId>__.webp`) across all `10` saved views on `21_1001` and `21_1002` (`POST /api/library/<vale_id>/scene-thumbnail/<scene_id>`), with automatic live WebP regeneration when Custom Configurator finishes/glaze bars change and synthesized studio views on standalone Components and Products.
2. **Idle 50% Menu Fade Matching `ValeVision 3D` (`Na__DetailLibrary__Styles__SidePanels__.css` & `Na__DetailLibrary__UiPrimitives__.js`):** Left (`Settings & Tools`) and Right (`Actions` | `Configure`) full-height panels and folded edge tabs rest at `opacity: 0.5` (`transition: opacity 0.3s ease`) when not in use, waking immediately to `opacity: 1` on `:hover`, `:focus-within`, active `(i)` info card, resize drag, or keyboard hotkey pulse (`Na__DlUi__WakePanel`).
3. **20% Wider Initial Side Panels, Larger Headings & Generous Spacing (`Na__DetailLibrary__UiPrimitives__.js` & `Na__DetailLibrary__Styles__SidePanels__.css`):** Increased default side panel widths by `+20%` (`304 -> 365 px` Left, `340 -> 408 px` Right; `width-v2-*` storage keys clearing stale v1 widths), enlarged panel titles, tabs, and accordion section headings to `14..14.5 px` (`18 px` lead icons), expanded accordion headers (`50 px` tall) and section bodies (`16..20 px` padding, `16 px` vertical gaps, `1.48..1.5` line height), and scaled field labels (`13 px`), selects/inputs (`36 px`), and numeric boxes (`32 px`).
4. **`26 mm` Vale Ovolo Sole Astragal Standard (`DetailLibrary__BuildUtil__EnrichSketchUpAssemblies__.py`, `Na__DetailLibrary__ParametricBuilder__.js` & `Na__DetailLibrary__CustomConfigurator__.js`):** Removed `Astragal Bar Width` (`GlazeBarWidthMm` `18 / 22 / 26 mm`) from the Configurator UI, presets, and assembly schemas (`21_1001` and `21_1002`), locking `26 mm` Standard Vale Ovolo across all Georgian, Mullion, and Regency Marginal divisions.

---

## ValeVision Detail Library v0.6.2 - 02-Dec-2026

### Head, Cill, Windowboard and Low Wall Stop 100 mm Past the Frame
Adam, on a marked-up shot of 21_1001: "amend these frame, windowboard, cill, low-wall overshoots / the overshoots should be only 100mm past the frame upright each side / using your MCP tooling ensure the sketchup side assets are maintained too so both appside and source assets are in lock step"

1. **Components (each Meta__Version 0.0.1 to 0.0.2):** 20_1001 Headbeam, 20_1002 Hardwood Cill, 20_1012 MDF Windowboard and 20_1013 Low Wall, Packers and Floor Mass trimmed from 2030 mm to 1259 mm (971 opening + 2 x 44 uprights + 2 x 100 overshoot). All four were straight extrusions along X, so only the far-end vertices moved: vertices, edges, the Front Elevation and Top Plan 2D views, bounds, `Spec__WidthMm` and the far-end UVs (scaled to the new run; the end caps keep theirs). The master index's `Item__SizeMm` follows.
2. **Assemblies:** in 21_1001 and 21_1002 the four nodes move from X 0 to X 385.5, so each part runs 385.5 to 1644.5 against uprights at 485.5 to 1544.5. Both assemblies share these components, so the top-hung follows.
3. **Configurator (`Na__DetailLibrary__ParametricBuilder__.js`):** `stageWidth` is 1259 with a new `stageOvershoot` of 100. A new width now STRETCHES the four parts about their middle (`Na__DlParametric__StretchLinearAsset`) at scale 1, where it used to scale the whole 2030 stage (which grew the overshoot with the window).
4. **SketchUp masters (two-way parity):** `vvdl_sketchup_build_from_library` in a blank scratch window rebuilt and saved the `.skp` in `ServerData__SourceCadFiles` for all four components and both assemblies. Adam's open models were not touched.
5. **Checked:**
   - **SketchUp:** both assemblies measure 385.5 to 1644.5 for all four parts. The open-edge counts (cill 6, board 3, wall 9) are the same as the untrimmed originals rebuilt from their backups.
   - **Configurator (Node, real records):** 100.0 mm each side at widths 650, 971, 1100 and 1350 on both assemblies.
   - **App:** `vvdl_validate` 0 issues; `vvdl_check` OK; on agent sandbox 8049 both details open with no browser errors, and the width changes to 1350.
6. **Versions:** AppConfig `Meta__Version` 0.6.2; service worker cache `valedetaillibrary-shell-v0.6.2`.

---

## ValeVision Detail Library v0.6.1 - 02-Dec-2026

### A Link Straight Into a Tab, and the Sign-In Answering on the Server
Adam: "the fix web login to the Vale Details it fails currently / then secondly add url support to take you to detail-library/details, detail-library/components, detail-library/products, detail-library/client-demo/thenthedemoquery, detail-library/resources / So you can get straight into a tab"

1. **Sign-in (a server fix, no app change):** "The sign-in service is not reachable (HTTP 502)" was the API never started on the server. `vale@ValeVision__DetailLibrary` enabled on 127.0.0.1:8007 at 10:52 UTC (venv, env file, group `vale`): `/detail-library/api/health` 200, `accounts/me` 401 signed out. The server skill's changelog has it.
2. **Tab paths (`01__AppCore/Na__DetailLibrary__PathRoutes__.js` 0.0.1, new):** `/detail-library/details`, `/components`, `/products`, `/resources` and `/client-demo` (also `/client-demos`) open the gallery on that tab. `/client-demo/DMO-...` opens that demonstration in 3D (its base detail from `api/demos/<id>`); any other text after a tab's name goes into the search box (`/client-demo/holt`, `/products/hinge`). A tab click writes its path (the old `?view=demos` still opens Client Demos); opening a detail keeps the path and adds `?detail=`; Back returns to the tab in the address.
3. **`index.html`:** `Na__Boot__PathRouteBase` sets a `<base>` before the first relative address when the path is deeper than the app's folder (`/client-demo/<id>`, a trailing slash), so every file loads from the app's folder.
4. **`Na__DetailLibrary__Main__.js`:** the import, `Start`'s gallery branch (`Na__DlRoute__Start`), `ShowGallery`'s address and tab, `onTabChange` and `popstate`. Client share links are unchanged (`?detail=&demo=&share=`).
5. **Outside the app:** the routes file's `AppPaths` for this route (Server Manager 0.17.2) render one nginx rewrite to `index.html`; `ValeDev__LocalServer__.py` 1.2.1 and the testing server 1.0.1 serve the same on the PC. `nginx -t` on the server passed (body hash `d215fb2e1483`). **Not applied and not pushed:** both wait for Adam.
6. **Versions:** AppConfig `Meta__Version` 0.6.1; the service worker's cache `valedetaillibrary-shell-v0.6.1` (its fetch stays network-only, so a tab path always gets the server's page).
7. **Checked:** `vvdl_check.py` OK (21 ES modules); ESLint no-undef clean on the new module, `Main.js` and the inline script (a fresh ESLint 8.57.1: the shared temp install is missing `@eslint/eslintrc/dist/eslintrc.cjs`, so it does not run). Agent sandbox 8048, fake Management user, headless Edge: all 14 address cases (each tab, a trailing slash, two searches, a demonstration by id in either case, an unknown id, the app root, `?view=demos`, `?detail=`) and all 7 writing cases (five tab clicks, Back from a component and from a demonstration, browser back twice) pass. Raw requests: every tab path 200 `text/html`, `/components/a/b` and `/nonsense` 404.
8. **Known:** a path deeper than the app's folder makes the browser's look-ahead ask for three files against it before the `<base>` applies: three harmless 404s per such load (the testing overlay counts them). Single-level tab paths have none.

---

## ValeVision Detail Library v0.6.0 - 02-Dec-2026

### Full-Height Drag-Resizable Side Panels, Nested Single-Open Accordions, Lantern `(i)` Tooltips & Ironmongery Finishes
1. **ValeVision 3D Layout-Editor-Style Full-Height Side Panels (`index.html`, `Na__DetailLibrary__Styles__SidePanels__.css` & `Na__DetailLibrary__UiPrimitives__.js`):** Replaced the floating dock and clunky bottom bar with a 3-column CSS Grid viewer shell housing full-height drag-resizable Left (`Settings & Tools`) and Right (`Actions` | `Configure`) side panels (`col-resize` inner grips, double-click width reset, whole-column fold/reopen handles, and automatic `ResizeObserver` viewport resizing).
2. **Swapped Panel Roles & Conditional `Configure` Tab (`Na__DetailLibrary__Main__.js` & `Na__DetailLibrary__CustomConfigurator__.js`):** Moved `Stage & Display`, `Section Cut & Measure`, `Assembly Outliner`, `Element Inspector`, `CAD & SketchUp Masters`, and `Standards Authoring` to the Left panel, while the Right panel provides `Actions` (Saved Views, Opening & Explode, Casement Stays, Casement Fastener) plus a conditional `Configure` tab shown only when parametric configurations exist on the loaded assembly.
3. **Nest Complexity Until Needed (`Na__DlUi__CreateAccordionSection`):** Every menu and tab organises its controls into nested accordion sections that always start folded upon initialisation and detail load (never persisted to `localStorage`), and unfolding any section automatically folds the previously open section in that menu or tab.
4. **Full `MAT612..MAT617` Ironmongery Finishes in Configurator (`Na__DetailLibrary__ParametricBuilder__.js`, `Na__DetailLibrary__CustomConfigurator__.js` & `DetailLibrary__BuildUtil__EnrichSketchUpAssemblies__.py`):** Added a graphical Ironmongery Suite Swatch Grid (`Suite Default`, `Aged Bronze`, `Unlacquered Brass`, `Satin Nickel`, `Polished Chrome`, `Brushed Steel`, `Satin Chrome`) that updates hinges, stays, wedge keep, and fastener together, alongside independent `Hinge Finish` and `Stays & Fastener Finish` (`Match Hinge Finish` or explicit `MAT612..MAT617`) selectors. Also fixed virtual fastener-latch joint guard during parametric geometry rebuilds on `21_1001` and `21_1002`.
5. **Lantern-Designer `(i)` Tooltips & Precision Slider + Number Inputs (`Na__DlUi__InfoBubble` & `Na__DlUi__CreateSliderRow`):** Replaced verbose menu descriptions with subtle `15px` `(i)` info bubbles opening viewport-clamped Vale-branded tooltip cards, and paired every `<input type="range">` slider across `Actions`, `Configure`, and `Settings & Tools` with a synchronised typable `<input type="number">` box.

---

## ValeVision Detail Library v0.5.1 - 02-Dec-2026

### Icon Tools With Hover Tips, Icon Headings, a Crafted Gallery and Tidy Panels Across the App
Adam: "Good work. Next shift efforts to the Vale Detail Library App , this app is visually absoltely poor, let create a bunch of good graphical icons and ui elements for this app and upgrade it"

1. **Icon and tip helpers (new, `03__AppUtils`):** `Na__DetailLibrary__UiIcons__.js` (`Na__DlIcon`, one literal path per icon, 78 icons in the Vale tool-strip family in `01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/`, drawn as a CSS mask in the button's own colour, the old word's letters while a file is missing) and `Na__DetailLibrary__UiTip__.js` (`Na__DlTip`: one navy hover tip, the name and key after a short rest and the help after 650 ms more, as ValeVision's Layout Editor and IdeaSpace do; the (i) for standing notes), with `Na__DetailLibrary__Styles__UiIcons__.css`. Ported from ValeVision 3D's Layout Editor, never imported across.
2. **Right dock:** every tool and toggle is an icon button lit while on (Fit View, Render Mode, Grid, Callouts, Stays S, Fastener L, the fastener action, Night-Vent, Section Cut, Measure, Clear, Flip, Ghost Others, Isolate Part, 2D Views, Download .DXF and .SKP, Save Thumbnail, Save View, Place Callout); each section heading has its icon in front of its words and an (i) where it has standing notes; the stay, fastener and governance lists keep their words with their icon in front; the peg positions and the cut directions are segmented controls; Save Standard keeps its words, larger, on the right; the inspector's empty state is one line, the rest in its (i).
3. **Bottom bar:** the view presets are one pill group, each with its icon; each slider has its icon, words, a styled track and a reading chip; Night-Vent and the client link's Stays and Fastener are icon buttons.
4. **Assembly Outliner:** title and SSOT audit chip with their icons, Show All and Hide as icon buttons, tier badges as the Object Library glyphs in their colours, the envelope line with its icon.
5. **Custom Configurator, Client Demonstrations and the Share box:** icon steppers and bar buttons, icon headings, styled sliders; each demo card's Configure, Share (with its count), Duplicate, Archive or Restore and Delete as icon buttons, Open 3D and Confirm Delete keeping their words; the share box's Close, Copy Link and Revoke as icons, its tabs and main actions with their icons in front.
6. **Header:** Back, Custom Configurator (C), Assembly Outliner (O) and Share Link are icon buttons with hover tips (`Na__DetailLibrary__ShellHeader__.js`, new, reading what `index.html` declares on each button); Client Demos is its icon, its words and a count chip; a thin rule sets the viewer's tools apart; the Assembly Outliner toggle is now lit while its drawer is open, as the configurator's is (`Na__DlMain__SyncHeaderControls`).
7. **Gallery (`Na__DetailLibrary__GalleryView__.js` 1.0.1, `Na__DetailLibrary__Styles__ShellAndGallery__.css` 1.0.1):** the tier tabs carry the Object Library glyphs, their words and counts as chips; each shelf chip has its glyph; a results line names what is shown ("Approved Details · 3 shown"); a card reads its code, tier glyph and collection, title and a summary clamped to three lines (whole on hover), its counts as small icon chips (parts or size, Animated), Customise and Share as icon tools with tips on the left and Open 3D with icon and words on the right; the Configurable and Approved SSOT chips have their icons; the empty state is its glyph and two lines; on a wide screen the cards share the whole row (no empty columns, no card over 560 px) and the search box fills the toolbar.
8. **Service worker:** `DetailLibrary__Pwa__ServiceWorker__.js` names its cache `valedetaillibrary-shell-v0.5.1`, so a warm client drops the v0.5.0 cache on activate and never pairs the new modules (UiIcons, UiTip, ShellHeader) with old ones.
9. **Unchanged:** every key (F, C, O, S, L, /, Escape), id, data attribute, handler and MCP hook; each icon button's old word is its `aria-label`.
10. **Checked:** `vvdl_check.py` OK; ESLint no-undef clean on every changed module; headless Edge on the agent sandbox (port 8046, fake AppAdmin, 21_1002): every dock, bar, outliner, configurator, demo-card and share-box control has its icon (none missing) and no title attribute; the tips read right; S, Grid, a peg, O, C, Increase, the share box's Close and the demo list all work.
   The gallery and header on the second agent sandbox (port 8047, fake AppAdmin, 1920, 1280 and 768 px): every icon present, no console errors, `/` still focuses the search, the tabs, search and empty state work, the header's ids and handlers unchanged; the Components tab (18 cards) and 21_1001's header by eye.
11. **Not checked:** a real mouse and screen, touch, Safari's mask rendering, a client share link's view by eye, 21_1001 by eye. Found, not caused by this work: on 21_1002 any configurator change that rebuilds the casement throws in `Na__DlParametric__ApplyToBundle` (`Joint__AxisSuVector` missing on the virtual fastener-latch joint), reported to the MANAGER.

---

## ValeVision Detail Library v0.5.0 - 02-Dec-2026

### Interactive Casement Stays & Fasteners, Closed-Loop 3D Linkages & Toggles
1. **Production Casement Stays, Fasteners & Articulated Sub-Products (`30_1003..30_1018`, `30_1061..30_1076`):** Exported all `8` CAD-verified standalone Vale ironmongery products (`30_1004` / `30_1013` `10"` & `12"` Traditional Spoon-End Peg Stays, `30_1014` / `30_1015` `10"` & `12"` Screw-Down Sliding Stays, `30_1003` / `30_1016` LH & RH Traditional Spoon Fasteners, `30_1017` Jamb Wedge Keep, and `30_1018` Showroom Chrome Locking Double-Night-Vent Fastener) plus `16` articulated sub-part definitions (`30_1061..30_1076`, `Identity__IsSubPart: true`) with exact `[0, 0, 0]` mechanical pivot datums.
2. **Closed-Loop 3D Stay Linkages & Sequenced Fastener Kinematics (`Na__DetailLibrary__Kinematics__.js`):** Added analytical `atan2` 3D dual-axis tracking so Peg Stays (`MCH-PEGSTAY-*`) pivot and pitch accurately onto their stationary staff-bead pins with realistic inter-hole lift/drop arcs, Screw-Down Sliding Stays (`MCH-SLIDESTAY-*`) glide smoothly through a swivelling tunnel saddle while spinning and raising the `M5` thumbwheel screw, and Casement Fasteners (`MCH-FASTENER-*`) lift `0..90 deg` before casement swing, drop shut after closing, and lock into `Slot 2` trickle ventilation on the Night-Vent pattern.
3. **One-Click Stays & Fasteners Toggles, Pattern Selectors & Notch Controls (`Na__DetailLibrary__Main__.js`, `Na__DetailLibrary__ParametricBuilder__.js` & `Na__DetailLibrary__CustomConfigurator__.js`):** Added `Stays: On/Off (S)` and `Fastener: On/Off (L)` toggles, live `10"/12" Peg vs Sliding` and `Spoon vs Night-Vent` selectors, interactive `Shut / Peg 1..4 / Full Peg` and `Night-Vent (Slot 2)` buttons, `Stays & Fastener` interior studio camera preset (`SCN-INT-STAYS`), Client Link toggles, and extended `vvdl_animate` MCP actions (`peg_stop`, `fastener_action`, `choreographed`).

---

## ValeVision Detail Library v0.4.0 - 01-Dec-2026

### Articulated 2-Leaf Casement Hinges, Modular Window Panel & Seamless Sash Joinery
1. **Articulated 2-Leaf Surveyed Casement Hinges (`30_1051..30_1054`):** Split the physically surveyed `104 x 100 x 4 mm` flush-back bronze casement hinges (`30_1012` Vertical & `30_1002` Horizontal) into coaxial stationary Frame Leaves (`30_1051` / `30_1053`: 3-knuckle `K1, K3, K5` + `4x` thrust washers mounted in `OuterFrame`) and rotating Casement Leaves (`30_1052` / `30_1054`: 2-knuckle `K2, K4` + `65-deg` bevel root seated inside the casement's double-let mortise pocket), verified at `0.0 mm3` solid Boolean clearance across `0..85 deg` (Side-Hung) and `0..45 deg` (Top-Hung).
2. **Modular Casement Panel Decomposition (`20_1004..20_1018`):** Separated the `10 x 15 mm` DXF Exterior Ovolo Moulding into a reusable 1-pane `45-deg` mitred frame component (`20_1018`) paired with `20_1006` (Interior Bead), `20_1007` (DGU), and `20_1008` (Seals), leaving structural rails (`20_1005`, `20_1015`, `20_1016`, `861 mm`), stiles (`20_1004`, `20_1014`, `52 mm`), and glazebar spines (`20_1017`, `20_1010`, `6 mm`) completely free of baked glazebar V-notches.
3. **Seamless Painted Sash Faces (Zero Corner Join Lines):** Split `20_1004` / `20_1014` inner `X = 52 mm` edges at the top and bottom rebate shoulders (`Z = 58.0` and `981.07 mm`) and hid coplanar rail/spine mating seam edges (`Edge__IsHidden: true`) across `D = 9.0` (Front) and `D = 65.0` (Back) so painted casement corners and glazebar junctions render without ugly butt-joint lines.
4. **9-Slice Parametric Configurator & Live `8033` Auto-Sync (`Na__DetailLibrary__ParametricBuilder__.js` & `DetailLibrary__TestServer__LocalServer__.py`):** Upgraded Custom Configurator Mode to 9-slice vertex-stretch `20_1018`, `20_1006`, `20_1007`, `20_1008`, and perimeter frame parts without distorting `45-deg` corner mitres, `5 mm` DGU spacers, or `100 mm` double-let hinge pockets, kept native `FrontSide` winding via Three.js `r184`'s automatic `frontFaceCW`, and added live `8033` sandbox auto-sync.

---

## ValeVision Detail Library v0.3.0 - 01-Dec-2026

### Production VG03 SketchUp Asset Ingestion, Two-Way Parity & Studio Rendering Polish
1. **Production VG03 SketchUp Deliverables (`10__ObjectLibrary__ValeStandards/`):** Audited and ingested all `27` production SketchUp 2027 items from `Vale__DetailLibrary__FirstTestAsset__.skp` (`2` casement window assemblies `21_1001` Side-Hung & `21_1002` Top-Hung, `15` window frame, sash, mitred ovolo bead/glazebar, glazing, trim & dwarf masonry components `20_1001..20_1008` and `20_1011..20_1017`, and `10` ironmongery hinge products `30_1001`, `30_1002`, `30_1005..30_1012` spanning surveyed `104 x 100 x 4 mm` flush-back bronze casement hinges and Simonswerk `VG_IRN0101` / `VG_IRN0102` standard & decorative urn door hinges) alongside co-located `.skp` and `.dxf` CAD masters inside `ServerData__SourceCadFiles/`.
2. **Real-Bay Parametric Configurator Alignment (`Na__DetailLibrary__ParametricBuilder__.js`):** Aligned Custom Configurator Mode to the exact `VG03` `971 x 1055 mm` structural bay (`841 x 903.07 mm` sightline aperture, `20_1017` mitred vertical ovolo glazebars, `20_1010` horizontal astragals, `20_1007` divided `20 mm` 4-12-4 DGUs, `20_1006` mitred beads, `20_1008` glazing seals), returning untouched SketchUp geometry at baseline (`2V x 0H`) and rebuilding any custom Georgian/Regency division, bay size, or DataLib finish dynamically.
3. **Logarithmic Depth Edge Bias & Studio Stage Calibration (`Na__DetailLibrary__SceneBuilder__.js` & `Na__DetailLibrary__AppConfig__.json`):** Ported ValeVision 3D's `LineMaterial` `onBeforeCompile` logarithmic fragment depth bias (`gl_FragDepth -= 0.000035000`) to eliminate coplanar edge stippling without rear-rebate bleed, auto-grounded the studio grid beneath each asset's bounding box minimum, tuned macro camera `ZoomExtents` (`min 0.11 m`), and baked `1200 x 900` (`4:3`) studio WebP thumbnails across all `30` Object Library records (`21_1001`, `21_1002`, `22_1001`, `10` hinges, `17` components).
4. **Win32 Long-Path SketchUp Ruby Hardening (`Na__ComponentEditorTools__McpOperations__DetailLibrary__.rb`):** Added `IoPath` (`\\?\` extended-length path prefix on Windows paths >= 230 chars), `EnsureDir`, and `SaveSkpSafe` temp-bounce saving, plus verified `0.00 mm` two-way SketchUp round-trip reconstruction parity (`ImportDetailToSketchUp`) inside an isolated scratch SketchUp session.

---

## ValeVision Detail Library v0.2.0 - 01-Dec-2026

### Custom Configurator Mode & Client Demonstrations Management System
1. **Parametric Astragal Glaze Bar Components (`20_1009` & `20_1010`):** Added double-sided Accoya ovolo/putty vertical and horizontal astragal glaze bar components with internal warm-edge duplex DGU spacers, plus declarative `DetailAssembly__Record__Configurator` schemas on `21_1001` (Side-Hung) and `21_1002` (Top-Hung).
2. **Non-Destructive Parametric Engine (`72__Feature__CustomConfigurator/Na__DetailLibrary__ParametricBuilder__.js`):** Derives custom window arrangements in memory without mutating SSOT library standards, supporting Equal Georgian Grid, Regency Marginal Border Bars, and Upper Transom Split layouts, `18 / 22 / 26 mm` bar widths, `550` to `1800 mm` window resizing, and DataLib PBR joinery and ironmongery finish swaps. Generated bars mount under the casement leaf so hinges, exploded views, cross-sections, and the Assembly Outliner work automatically.
3. **Interactive Custom Configurator Drawer (`Na__DetailLibrary__CustomConfigurator__.js`):** Added one-click Georgian/Regency presets, `+/-` glaze bar steppers and sliders, live pose-preserving 3D updates, and project demonstration saving with baked `4:3` WebP thumbnails (`50__UserData__DetailLibrary/UserData__CustomDemos/`).
4. **Demo-Scoped Client Share Links (`DetailLibrary__Api__ClientLinks__.py` & `Na__DetailLibrary__ClientLinks__.js`):** Bound client share tokens strictly to `?detail=<Vale__Id>&demo=<Demo__Id>&share=<Token>` so a client link opens the exact custom glaze bar and colour arrangement while rejecting tampered `demo` parameters.
5. **Client Demonstrations Management System (`73__Feature__DemoManager/Na__DetailLibrary__DemoManager__.js`):** Added KPI strip, `Client Demos (N)` Gallery tab and header shortcut, project/client/status search and filters, Open 3D, Configure, Share Links, Duplicate, Archive/Restore, and Delete (with automatic revocation of linked client URLs).
6. **MCP Extensions (`valedetaillibrary`):** Added `vvdl_configure`, `vvdl_demo_save`, `vvdl_demo_list`, and `vvdl_demo_status` (`28` total `vvdl_*` tools).

---

## ValeVision Detail Library v0.1.0 - 01-Dec-2026

### Initial Platform Buildout
1. **Single-Engine Host (`10__System__EngineHost`):** Built `Na__DetailLibrary__EngineHost__.js` importing `MaxEngine` (`Na__RenderPipeline__MaxEngine__SetupComposer`), `Na__ViewportSize__Get`, and `MaterialsSystem` directly from `/valevision/02__Src__AppModules/` over the `vv3d/` import map with zero duplicated engine files, studio HDRI lighting, ground contact shadow stage, and 4:3 WebP thumbnail capture.
2. **Shared Master PBR Materials (`ValeVision3D v2.99.21` + DataLib `1.15.0`):** Added procedural canvas-synthesised timber grain, brushed/cast metal micro-anisotropy, and EPDM/putty roughness generators in `ValeVision3D`, plus new `MAT###` standards (`MAT180`, `MAT310`..`MAT312`, `MAT541`..`MAT543`, `MAT621`..`MAT622`).
3. **Vale Object Library 2.1 (`10__ObjectLibrary__ValeStandards/`):** Implemented the 5-tier schema (`Resources`, `Components`, `Products`, `Assemblies`, `Families`), validator/seeder (`DetailLibrary__BuildUtil__ObjectLibrary__.py`), and seeded shared joinery parts (`20_1001`..`20_1008`, `PRD-BUTT-HINGE-100`, `PRD-CASEMENT-FASTENER-01`, `PRD-CASEMENT-STAY-250`) and two separate window detail assemblies:
   - `21_1001`: Standard Side-Hung Flush Casement Window Arrangement
   - `21_1002`: Standard Top-Hung Fanlight Casement Window Arrangement
4. **Gallery, Outliner, Kinematics & Viewer Tools:**
   - Visual Gallery with instant search (`/`), tier tabs, category shelves, approval badges, and share button.
   - Left-to-right expandable Nested Assembly Tree Outliner (`O`) synced two-way with 3D picking and Highlight / Ghost Others / Isolate Part modes.
   - Multi-axis hinge & linear kinematics (`ROT###` markers + assembly joint overrides), hover prompt chip, smooth cubic-out click animation, degree sliders, and radial/axial Exploded View slider (`0%` to `100%`).
   - Live X/Y/Z Cross-Section plane with `#f0f0f0` cut caps and `#323232` outlines, 3D vertex/surface Measure tool (`M`), 2D SVG orthographic part elevations, 3D anchored Callout pins, Authoring Studio, and Save Thumbnail.
5. **Flask API, Private CAD Storage & Revocable Share Links:** Built `Server__Api/Api__ValeVision__DetailLibrary` (`127.0.0.1:8007`), registered `/detail-library/` in `VirtualServerManager`, gated `ServerData__SourceCadFiles/` downloads behind `Employee+` `X-Accel-Redirect`, and added ValeVision-styled revocable client share links.
6. **Testing Server, Two-Way SketchUp Authoring, MCP & Agent Skill:** Added `DetailLibrary__TestServer__LocalServer__.py` (`8033`), two-way SketchUp 2027 `Na__ComponentEditorTools` + `Na__SketchUpMcp` detail export/import, `valedetaillibrary` Python MCP server (`vvdl_*`), and `66-vgh-vale-detail-library/vgh-vale-detail-library`.
