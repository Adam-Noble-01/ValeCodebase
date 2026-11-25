# 19__System__Furnishings

Adam's furniture library in ValeVision 3D: real 3D pieces from his SketchUp core component library, converted to GLB pairs, dropped onto a project by dragging a card, moved, turned, swapped and saved per project, and synced both ways with SketchUp. ValeVision only. Plan of record and interface contract: `ValeVision__PLAN__FurnishingsSystem__.md` at the app's root. Live state: `ValeVision__WORKING_MEMORY__FurnishingsSystem__.md`.

Adam, 25-Nov-2026: "Update ValeVision 3D so as it has a Furnishings Assets library. It should feature a drag and drop system similar to the entourage system."

## Where It Stands

**Built, v2.99.1 (25-Nov-2026), uncommitted until Adam says.** Staff drag a library piece onto a project, move, turn, copy, replace, delete and save it, and every viewer sees it as saved. The pattern is `23__System__Entourage`, file for file where the job is the same. What differs: a piece is a real mesh and its linework, not a flat figure; it keeps its real size (no scale, D01); it turns about the vertical (D02); and a project pins the version of each asset it uses, as GLB files in the library rather than a copy in its record (F06).

## Note 11's Eleven Questions

| # | Question | Answer |
|---|---|---|
| 1 | Picture or aid? | **A placed piece is a picture element:** its mesh and its fat lines are in the scene, so every 3D export prints it. The ring, the turn handle and a card being dragged before its piece has loaded are aids, drawn on the plants' 2D tool overlay over the WebGL canvas, so they print nowhere |
| 2 | Which render paths? | Everything that renders the scene through a perspective camera draws it with no code of its own: the live loop, stills (tiled), thumbnails, video frames and timeline thumbnails, and a sheet's 3D pictures. A sheet keeps a picture until its fingerprint changes, so the door's content stamp joins `Na__LeSnap__GetModelFingerprint`, as people's and plants' do. **Drawings are off (F07):** the render hook empties the root for any orthographic camera, which only plans, elevations, projected linework and a sheet's 2D viewports use. Export Render Layers' structural passes draw only what they classify, and they do not classify these, as they do not plants |
| 3 | Does it move on its own? | No. Every change calls `Na__RenderLoop__RequestRender`; nothing animates |
| 4 | Both engines? | Yes, dressed exactly as the model is: the loader's own material rule (`Na__ModelLoader__LoadSingleMesh`: indexed `MAT###__` kept for the swap, `MAT000E__` glazing kept see-through, the rest the shared whitecard) and fat lines (`Na__ModelLoader__UpgradeLineworkRoot`, each edge its SketchUp grey), then the active engine's swap through the loading sequence, which dresses a registered group again on every engine switch. PureEngine's look is untouched: nothing here changes a model material |
| 5 | Frames? | Saved: integer mm in three.js axes, the asset's SketchUp insertion point, and `RotationDeg` about +Y (counter-clockwise from above, the same turn as about SketchUp +Z). GLB: metres, Y up, origin at the insertion point. An asset's size, bounds and footprint centre are SketchUp-axis mm, converted once in the layer: three = (x, z, -y) |
| 6 | Depth or a shader? | No shader of its own. The loader's materials carry its polygon offset and its log-depth bias on the lines, as the model's do |
| 7 | Settings and data? | Tunables in `Na__Furnishings__AppConfig__.json`, units in the keys. The record key `Furnishings__SceneData` (plan section 5.2) joins `ProjectData__EditorOwnedKeys__Keys`, and is saved through the placed-assets routes item by item, never the whole key and never a whole-record POST |
| 8 | Data from SketchUp? | Through Cloud Sync's Sync Furnishings (`12__FurnishingsSync`, the converter WORKER's): proxies are the real library components on tag `05__ValeVision__FurnishingsProxies`. The app needs no GLB extras |
| 9 | Who may see it? | On for every project unless an admin saves `Enabled` false (F08). Staff on a computer or tablet get the menu on any project and place pieces; clients and Affiliates get Show and Transparency only where something is placed; phones look. The server decides again: the scene-assets routes take Employee and up, and only an AppAdmin changes Enabled and the settings |
| 10 | A drawing feature? | Not in this release (F07): plans and elevations are a later stage |
| 11 | What else hears the click? | The plants' tool host has the clicks (`24__System__Vegetation/20__System__Tools`, D11): one tool at a time, doors held while it is armed, a drag that travels still orbits. Pieces answer the mouse only while the Furnishings panel is open, as people do (E02) |

**Also decided:**
- **Outside the model root**, as people and plants are, so walk collision, layer toggles, bounds, the phase library and Projected Linework never see a piece. Walk mode passes through it.
- **Section planes cut it**: its materials take the section system's clip list on every render. A cut piece shows no cap: the caps are the model's.
- **The surface pick stays the model's**: a piece lands on the model, or on another placed piece through this system's own pick (a vase on a table), never on itself.
- **A client's boot stays lean**: only the door is on the start-up path, and with nothing placed a client fetches nothing else.

## Files

| File | Token | What |
|---|---|---|
| `Na__Furnishings__.js` | `Na__Furnishings` | The one door in, and the only module on the start-up path |
| `Na__Furnishings__AppConfig__.json` | | Defaults, whose keys are the keys a project saves; the library's place; the tools' tunables; the ring's colours; the category tab style (`Furnishings__Panel__Config`) |
| `02__Core__Data/Na__Furnishings__SceneData__.js` | `Na__FurnData` | The project's object: laid over the defaults, the turn rule, the next uid, opened (staff read the working copy), saved through the placed-assets routes, dirty against the saved copy. No page needed for its pure functions |
| `02__Core__Data/Na__Furnishings__Library__.js` | `Na__FurnLib` | The library's index, a version's pin, a project's pins, the newer version and Update to Latest. Paths from the app's root |
| `02__Core__Data/Na__Furnishings__History__.js` | `Na__FurnHist` | Undo and Redo of the items and pins |
| `03__System__SceneLayer/Na__Furnishings__SceneLayer__.js` | `Na__FurnLayer` | The pure footprint sums (SketchUp-axis size and centre to three, a centre to the insertion point) and the layer: one cached template per version, a clone per piece, the render hook (no orthographic camera, the section planes), the pick, transparency, the carried preview |
| `03__System__SceneLayer/Na__Furnishings__Runtime__.js` | `Na__FurnRun` | Makes the layer, loads each pair through `Na__ModelLoader__LoadPlacedPair`, has the engine dress it, keeps it in step with the object, and the content stamp a sheet's picture key reads |
| `10__Ui__Panels/Na__Furnishings__PanelShell__.js` | `Na__FurnShell` | The panel: styles, Save Furnishings, Undo and Redo keys, toasts, one placing panel at a time, the guard against leaving with unsaved pieces |
| `10__Ui__Panels/Na__Furnishings__AssetBrowser__.js` | `Na__FurnCards` | Assets (category tabs, search, picture cards, drag or click), In This Project (each piece, Focus, Move, Turn 90, Copy, Delete, versions, Update to Latest), Changes |
| `10__Ui__Panels/Na__Furnishings__MenuSection__.js` | `Na__FurnMenu` | Tools & Settings > Furnishings: Show and Transparency for everyone, the panel for staff |
| `10__Ui__Panels/Na__Furnishings__DevControls__.js` | `Na__FurnDev` | Dev Tools > Assets > Furnishings: the one switch, a readout, where viewers start, Remove All |
| `10__Ui__Panels/Na__Furnishings__Styles__Panels__.css` | | What the panel has that people's and plants' do not: category chips (Labelled or IconsOnly), picture cards, the dragged card, the Replace pictures |
| `20__System__Tools/Na__Furnishings__PlaceTool__.js` | `Na__FurnTool` | The model's clicks while the panel is open, through the plants' tool host: drop, hover ring, carry, the turn handle, keys, the right-click menu with Replace |

Outside this folder, for this system only: `55__Furnishings__AssetLibrary/` (the library and its build util); `96__Dev__McpServer__Python/Na__ValeVisionMcp__Tools__Furnishings__.py` and `Na__ValeVisionMcp__FurnishingsSums__.mjs` (an agent's get, edit and preview); the API's `NA_SYSTEMS['Furnishings']`.

## Rules That Bite

- **No app module outside this folder imports anything but `Na__Furnishings__.js`.** The one exception is the MCP's Node sums, which import the three pure modules (SceneData, Library, SceneLayer) so an agent's sums are the page's.
- **The tool host stays in 24 (D11).** TrueVision has the same three files at the same paths; never move or rename them from here.
- **A pinned version is never changed under a project.** Update to Latest moves the pin; the library keeps every version's files.
- **Saved values are integer mm, Y up.** The layer converts to metres once, on the way in.
