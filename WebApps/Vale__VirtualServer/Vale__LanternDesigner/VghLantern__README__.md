# Lantern Designer

Vale Garden Houses' parametric roof lantern configurator and specification workspace, at
<https://app.valegardenhouses.com/lantern-designer/>. Sign in with your Vale account: the same email and password as
ValeVision and ValeVision 3D.

## How It Works

| Part | Where |
|---|---|
| The app (no build step: classic scripts sharing one global scope, plus two ES module bootstraps for the 3D pipeline) | this folder; the entry page is `index.html` |
| Designs | the Vale Projects Master Library, one per library project: `Vale__Projects__MasterLibrary\ValeProjects__<year>\<project>\LanternDesigner\UserData__LanternDesign\VghLantern__ProjectFile__<project>__.json` |
| The API (designs and their history, library search, per-user settings, the library indexes) | `Server__Api\Api__LanternDesigner\wsgi.py` (`vale@LanternDesigner`, port 8003), reached at `api/...` relative to this page |
| Sign-in | the shared Vale sign-in: `Server__Api\Api__Shared` and `AppAssets__CommonApplicationAssets\Shared__UserLogin` |
| Per-user settings | `Server__UserAccountData\UserData__UserAppConfigs\LanternDesigner\UserConfig__<USR code>__LanternDesigner__.json` |
| Component and profile libraries | `05__Data__LanternComponentLibrary`, `06__Data__LanternProfileLibrary`, `VghLantern__AssetRegistry__.json` (rebuilt with the utilities in `60__Dev__WebBuildUtils`) |
| Install, updates, activity | Its own installed app (11-Dec-2026): `VghLantern__Pwa__Manifest__.webmanifest` (id, start and scope `/lantern-designer/`, launches `focus-existing`), `VghLantern__Pwa__ServiceWorker__.js` (its own caches only) and `01__AppCore/VghLantern__AppCore__InstalledApp__.js` (launches into the open window, Install App in the avatar menu; v0.10.25: an installed ValeVision whose old scope still covers this page is opened to bring it up to date, then a reload is offered; v0.10.26: when ValeVision's live manifest covers this page by design, as it does again, Install App says the browser will not install Lantern Designer on its own); the shared `Shared__AppInstall` (with `data-app-manifest`), `Shared__AppUpdate` and `Shared__ActivityLog` scripts in `index.html` |

- **The Master Library is the single source of truth** (Adam, 15-Oct-2026). A project may have a ValeVision model and
  no lanterns, lanterns and no model, or both. A design's key is its library project id (`Metadata__LibraryId`, e.g.
  `57079__Mordaunt`); `Metadata__ProjectCode` stays the job number printed on drawings and letters, because schemes of
  one job share it.
- **A design names the client and their address**, so it lives in a `UserData__` bucket: nginx never serves it, only
  the API does, to signed-in people. The Server Manager collects designs to the PC and never pushes them. They are
  git-ignored.
- **New design:** type the Vale job number. The job's projects in the library are offered; pick one that has no design
  yet, or add the job to the library as a new project (`<job number>__<Name>`, every folder of the schema project,
  `ProjectType: "LanternDesign"`, which the Gallery leaves out until it has 3D work). The client's details come from the
  Vale database placeholder (`12__System__ValeDatabaseApi`) when it has the job. "Not in the Database? Click Here"
  takes the job number, name and client by hand.
- **Who can do what:** everyone signed in opens designs; Employee and up create and save; a design is deleted by the
  person who started it, or by Management and up (the library project and its other work stay); Affiliates view only;
  AppAdmins get Developer Tools (SketchUp and CAD export) in the avatar menu.
- **Saves:** autosave sends the whole design with the version it was loaded at. If someone saved it in the meantime,
  the app asks whose version wins. Revisions are kept in the project's `ProjectData__Revisions` (one per 10 minutes of
  editing, the last 20).
- **Ownership and edits (v0.7.0):** the project list shows who created each design (its owner) and who last modified
  it; **History** on each row shows everyone who has worked on it, each person's editing sessions (saves less than 30
  minutes apart are one session) and every change of status, project, document or client name, newest first. The API
  records all of it in the design's server stamp (`api/projects/<id>/history`); the app can never write it. The 20
  prototype designs show *Prototype* as their creator: they predate sign-in.
- **Lantern sizes (v0.8.0):** Length (the long axis, `WidthMm`) and Width (`DepthMm`) are measured to the finished
  exterior of the builders upstand, including the roof covering the builder dresses over it (GRP, EPDM, felt). In
  Form and Size, three **Set Out To** cards can set them out to the **eaves datum** (where the glaze bar datum meets
  the eaves plate, the factory's measure) or the **internal upstand** (the solid kerb, no plasterboard) instead. The
  exterior is then worked out (plus two 125mm head beams, or two upstand thicknesses) and stays the one number every
  output reads; switching never moves the lantern. Set out either way, the drawing's length, width and ridge length
  cannot be typed: a click explains why and opens Form and Size at the cards. The rules live in
  `02__Src__AppModules\04__MathUtils__LanternGeometry\VghLantern__Geometry__PlanSizeBasis__.js`.
- **Duplicating a lantern (v0.8.1):** **Duplicate** in the editor bar (beside + Lantern) copies the lantern being
  edited; **Duplicate Lantern** in a tab's right click menu copies that tab. The copy is added at the end with its own
  id, the next drawing number and its name numbered on ("Kitchen (2)"). It replaced the Quantity slider: each lantern
  is its own named, numbered lantern for the cut sheets. A lantern saved with a Quantity above 1 keeps it (and its
  takeoff) and shows the retired slider until it is set back to 1.
- **Glazing panels (v0.9.0):** the glass is cut into panels between the glaze bars, hips, ridge and eaves (and any
  transom), each edge 3mm off the upright web of the member's aluminium core, rather than one slab per slope. At the
  eaves the unit stops 3mm short of the eaves extrusion upstand and its top pane runs on to the glaze bar cap ends
  (a provisional 6mm). Identical panels share a code, GZ01 the largest; a pane and its mirror image are two codes. The
  cut lives in `02__Src__AppModules\04__MathUtils__LanternGeometry\VghLantern__Geometry__GlazingPanelLayout__.js`; the
  3D view, the projected drawings and the SketchUp export (payload 1.2.0) all build from it, and hovering a pane in the
  3D View names its code and sizes. Its numbers live in the system indexes: the glass build-up and the 3mm in the glaze
  bar index's `GlazingInterface`, each core's web on its own index entry, the eaves glass stop in the base frame's
  `EavesInterface`. `60__Dev__WebBuildUtils\VghLantern__DevCheck__GlazingPanels__.cjs` re-measures those from the
  assets and proves the cut.
- **Roof Glazing Panel Units (v0.10.0):** the glazing department's sheet for each lantern: a top-down plan with an
  RU bubble on every unit (each slope's bubbles on one line just inside its eaves), and a table with one row per unit
  type - its straight-on cut drawing (overall width and length, the oversail, every other cut edge, every corner that
  is not square; a long narrow pane is drawn broken through its plain middle), code, quantity, length and width
  rounded DOWN to the millimetre (the sealed unit's beneath when it differs), area in m2, glass type, thickness and
  cavity - closed by the total glass of every unit. It shows in the Specification tab's **Roof Glazing Panel Units**
  section and on a page of the same name per lantern in Preview and Send (its own switch, after the cutting list); the
  old per-slope Glazing Areas section is off, on the tab and in the pack. **RU** (Roof glazing Unit) is Vale's standard
  code for these (GZ in v0.9.0). Nothing is built until one of those draws it: the tab when the section is on screen,
  the pack as its pages are drawn, each cached per lantern state. Built by
  `35__System__SpecificationMode\VghLantern__Specification__GlazingSchedule__.js` (what is drawn, as paper millimetre
  primitives) and drawn by `...GlazingScheduleRenderer__.js` (SVG on screen, native jsPDF in the file, and the pack page
  layout both follow, so the preview and the PDF break at the same rows). Thickness and cavity come from
  `VghLantern__Glazing__Options__Config__BuildUps` in the main config, provisional typical values marked * until Vale's
  glazing panel design confirms them. `60__Dev__WebBuildUtils\VghLantern__DevCheck__GlazingSchedule__.cjs` proves it.
- **Factory Department Specification Sheets (v0.10.28):** the Specification tab opens on a Factory Department landing page
  with bespoke Vale SVG buttons for **Project Overview** plus the six factory sub-departments: **Timber Shop** (Saw Mill
  and Wood Machine Shop), **Glass Shop**, **Metal Shop** (Aluminium Metalwork and Leadwork), **Paint Shop**, **Pre-Assembly**,
  and **Shipping** (future expansion). Pure millimetre derivation lives in
  `04__MathUtils__LanternGeometry\VghLantern__Geometry__ManufacturingTakeoff__.js`, using approved material-class part
  codes (`ST`, `DT`, `PT`, `SM`, `AL`, `LD`, `HW`, alongside `RU`); diagrammatic cutting sheets render lazily on demand via
  `35__System__SpecificationMode\VghLantern__Specification__DiagramPrimitives__.js` and `...FactorySheets__.js`, with
  editable per-row `Description` comments saved in `Lantern__Notes__Config__SpecRowDescriptions`.
  `60__Dev__WebBuildUtils\VghLantern__DevCheck__ManufacturingSpecs__.cjs` proves it.
- **Measuring in the 3D View (v0.10.1):** the **Measure** section of the 3D View Tools menu audits the built model.
  **Vertex to Vertex** boxes the corner nearest the cursor (AutoCAD's endpoint square); **Face to Face** puts a ring on
  the face under it (Polycam's reticle). From the first point the red, green and blue axes (SketchUp's colours: model
  X, Y, Z, which three.js draws as X, Z and Y) run dashed and the free line is purple; within 6 degrees of an axis, or
  square to the first face (magenta), it snaps and the dimension is dead straight, and a snapped face to face measures
  to the second face's plane, so a gap between parallel faces is exact wherever you click. Arrow keys lock as in
  SketchUp, Shift holds the nearest axis, Alt measures free. Whole millimetres by default, 0.01 mm for forensic work.
  Dimensions are drawn over the canvas, never into the scene, so none can reach a sheet, and are never saved; they go
  when the lantern changes. The system is `02__Src__AppModules\28__System__MeasureTool3d` (settings in
  `Na__Measure3d__Config.json`); the icons are TrueVision's, in `01__AppAssets__VghLantern\06__UiIcons__MenuIcons__MeasureTools`.
- **Info tips (v0.8.0):** the small Vale blue "i" opens a Vale tooltip (hover, or a click or tap to pin it) saying what
  a control means, so the panel itself can stay short. Any element with `data-vgh-tip="<key>"` opens one;
  `VghLantern__AppCore__InfoTooltip.VghLantern__InfoTooltip__IconMarkup(key, label)` writes the "i"; the words live in
  `02__Src__AppModules\01__AppCore\Na__InfoTooltip__Config.json` (`Title` and short `Paragraphs` per key). First used on
  the three Set Out To cards.
- **Drawing updates (v0.10.4, v0.10.6):** the small square at the right of the upper Plan / Front Elevation / Side
  Elevation strip pauses the 2D drawings: both panes hold the drawing as it stood and the 3D linework projection waits,
  while the sliders and the 3D carry on. It turns muted red with a play triangle; press it to bring the drawings up to
  date (one projection). It lives in memory only, and leaving for the Drawing Editor or any issued output resumes it
  first. The 2D panes, the editor's 3D panel and the 3D View redraw at most once a frame, and not at all while hidden;
  they catch up when shown (`02__Src__AppModules\03__AppUtils\VghLantern__AppUtils__FrameCoalescer__.js`).
- **Stored drawings (v0.10.7):** each 2D drawing is cached, and stored with the project, under the shape it was drawn
  from. `Pipeline__Sync` captures the lantern beside the skeleton it belongs to, every render stages that capture, and
  a drawing is stored only while the live lantern still has the same shape. Changing `MODEL_BUILD_TOKEN`
  (`02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__LineworkStore__.mjs`) makes every
  stored drawing render once more, the next time its project is opened.
- **Cut lines in the workers (v0.10.7):** the cut lines between solids, most of a drawing's time, are found by up to
  eight intersect workers
  (`02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__IntersectWorker__.mjs`) instead of on
  the main thread.
  - The workers run `VghLantern__ProjectedEdges__IntersectKernel__.mjs`, a port of the vendored routine that gives its
    lines bit for bit. The main thread plans the pairs and places the lines. It still builds the three-mesh-bvh trees
    the vendored pass would have, because building one reorders the index the drawing reads: the drawings stay the
    same bits.
  - In `Na__ProjectedEdges__Config.json`, `Performance.IntersectionsInWorkers` switches it, and
    `Performance.IntersectShardsPerWorker` sets how finely the work is cut for each worker.
  - The main thread pass is the fallback whenever the workers cannot run.
  - `VghLantern__ProjectedEdges__Debug.CutLines()` compares the two on the lantern last drawn.
  - `60__Dev__WebBuildUtils\VghLantern__DevCheck__CutLinesInWorkers__.mjs` proves it on every test lantern.
- **The drawings in three stages (v0.10.8):** after an edit the 2D drawings fill in twice, driven by
  `VghLantern__ProjectedEdges__Pipeline__.mjs`.
  - Stage 1 is the editor's own redraw. Stage 2 draws every line but the cut lines, the view on screen first, in short
    slices. Stage 3 finds the cut lines once a held mouse button, the keys and the wheel have been still for a second
    (`VghLantern__ProjectedEdges__IdleWatch__.mjs`), in fewer workers and idle slices, and completes each view.
    Orbiting or panning only delays it; only an edit cancels it.
  - Stage 2's lines are painted on screen only. The exports, the stored linework and every document get complete
    linework or none: Bootstrap lifts the partial lines and the raster preview out of every `ToSvgMarkup`.
  - A render someone asks for (Render Lines, Alt+Shift+R, Download PDF, Preview and Send) runs both stages back to
    back at full pace, and lifts an automatic render of the same shape already under way to that pace. Download PDF
    now includes the projected linework even after Hide Lines, as Preview and Send already did.
  - In `Na__ProjectedEdges__Config.json`, `Stages` sets each stage's slices and workers and the quiet time, and
    `Render.RealtimeDebounceMs` is when stage 2 starts.
  - The working event (`vghlantern-projectededges-working`) carries the stage, the view, the search's progress, the
    reason and the outcome.
  - `60__Dev__WebBuildUtils\VghLantern__DevCheck__StagedPipeline__.mjs` holds the staged drawings to the single pass
    on every test lantern, and `VghLantern__ProjectedEdges__Debug.Digest()` hashes each view in the browser.
- **The Drawing strip (v0.10.9):** a 2 px bar along the top of every 2D drawing (both Lantern Editor panes and the
  Drawing Editor's three orthographic frames) says what the drawings are doing, its words in a small white pill under
  its left end: the lines being drawn, the cut lines waiting or being added, then "Drawings up to date", which fades.
  - A render someone asks for splits the bar and leads with who asked ("Full render", "For Preview", "For the PDF").
    Paused, it turns red, "Drawings paused", adding "changes will draw when you press play" once an edit waits.
  - It never takes a click and never reaches a document: it sits beside the Env2d drawing, never inside it, and the
    PDF bake stage gets none.
  - The module is `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__ProgressStrip__.mjs`,
    fed by the working event; the 2D host and the sheet's ViewPlacement mount it. Its words, timings,
    `Stage3SearchShare` and `ShowStrip` are in `Config__Progress` of `Na__ProjectedEdges__Config.json`.
- **When drawings are saved (v0.10.10):** a 2D drawing is stored with the project when you leave the Lantern Editor,
  press Ctrl+S, or ask for a render (Render Lines, Alt+Shift+R, Download PDF, Preview and Send), never after an
  automatic redraw and never while the drawing is paused. Closing the tab in the middle of editing saves no drawing,
  so it renders once when the project is next opened.
  - After an edit, a stored drawing made for the shape before is dropped from the lantern, so slider autosaves stop
    carrying it (`Persistence.StripStaleOnEdit`). The drawing stays in memory: editing back to that shape and leaving
    stores it again.
  - `VghLantern__ProjectedEdges__Pipeline__.mjs` holds `FlushStore` and `StripStaleBlock`;
    `VghLantern__AppCore__Init__.js` calls the flush on leaving the editor and on Ctrl+S.
  - Stage 2 starts 250 ms after the last edit (`Render.RealtimeDebounceMs`, was 160), so a slider drag starts one
    render.
- **The Drawing Editor asks for its lines (v0.10.11):** a mouse only moving over a drawing no longer holds the cut
  lines back; only a drag, the keys or the wheel do (`VghLantern__ProjectedEdges__IdleWatch__.mjs`). A sheet built
  on screen in the Drawing Editor asks for its linework at once, `ForceRender('Sheet')` from
  `VghLantern__DrawingEditor__SheetManager__.js`, not awaited, and the strip leads with "For the sheet"
  (`Config__Progress.ExplicitLead.Sheet`).
- **The 3D View's clean cut face (v0.10.12):** the Detail Library's section fill. Each part is cut on its own
  (`VghLantern__CrossSection__CapGeometry__.mjs`), so every member keeps its own outline and fill; detail-scale
  tolerances (0.05 mm weld, 0.05 mm2 minimum loop); the fill and line sit 0.02 and 0.01 mm behind the cut, the line
  drawn nearer the camera (`Na__CrossSection__Config.json`). The Cross Section section has a **Cut Position** slider
  and typed box (mm from the lantern's centre) that moves the cut live, one cut a frame.
- **Roof vent cards (v0.10.14):** the Ventilation section is one question with three section cards, No Vent, ETR Vent
  or Manual Winder (`VghLantern__AppData__RoofVentOpenerDiagrams__.js`), stored as
  `Lantern__Ventilation__Config__OpenerType`: `none`, or the Detail Library's `etr` / `manual`. Under a vent, a Vent
  Bays pill (1, 2 or 3 bays, 2 by default, the Detail Library's `VentBays`); under ETR, a Fitted / Actuator Only pill
  for the rain sensor and thermostat (control type `segmented`). The takeoff lists one Roof Vent (`44_3001`) named for
  the choice, and a vent spanning more bays than there are panes along the ridge is an error. Old designs are carried
  across by the validator.
- **Roof vents from the Detail Library (v0.10.15 to v0.10.20):** ETR and Manual Winder vents are the Detail
  Library's own `44_3001`, never copied. One solve places them
  (`04__MathUtils__LanternGeometry\VghLantern__Geometry__RoofVentPlacement__.js`) from the record's set-out rules,
  read through the Detail Library API after sign-in (`02__AppData\VghLantern__AppData__RoofVentRulesLoader__.js`):
  centred on the ridge, edges on glaze bars, 1 or 2 per side, Both Sides or one side, the Vale standard two ETR vents
  of 2 bays. A change the vent cannot take is refused with a notice; below 15 degrees is a warning. The bars and
  glass under a vent follow it. In 3D each vent is built by the Detail Library's shared runtime
  (`80__System__SsotSharedRuntime`) and opens and shuts on a click; the drawings, the takeoff, the specification
  and the SketchUp export all read the same solve.
- **Printed drawing QR codes** still open the General Drawing Terms page at `/t/` on GitHub Pages
  (`Na__Terms__Config.json`, `TermsQrBaseUrl`); it moves when GitHub Pages is retired.

## Run It on This PC

**Check a change before it ships:** double-click `Start__VghLantern__TestServer__8031__.bat`. The testing server opens
<http://localhost:8031/lantern-designer/> in the default browser under a "Testing Server" overlay (amber: sandbox data;
red: real data). It is the 8030 dev server below, wrapped, plus:

- **Sandbox data by default:** test accounts, one per permission level, and copies of the 20 demo jobs, in
  `%LOCALAPPDATA%\VghLantern__TestServer\Sandbox`. **Your own Vale account does not exist there:** sign in with the box
  beside the sign-in card (one click per account; the password is also in the server window). Sign-ins, saves and New
  design never touch the real mirror. `--real` gives your own account and the real designs (saves change the PC
  mirror); `--reset-sandbox` rebuilds the sandbox.
- **The deploy check:** a file the Server Manager would not push, or nginx would not serve, answers 404 as it would on
  the server, and the overlay lists it with the rule that excludes it.
- **Problem lists** in the overlay's badge: missing files, API errors (tracebacks in the server window), and script
  errors, failed loads and `console.error` in the browser.
- Saving a `.py` file restarts it by itself. Settings: `80__Testing__LocalTestServer\Na__TestServer__Config.json`.
  None of it syncs to the server.

The plain dev server, every Vale app at once:

```bat
python ..\Server__DeveloperTools\ValeDev__LocalServer__.py
```

Then open <http://127.0.0.1:8030/lantern-designer/>. It serves the mirror exactly as the server does, API included,
and it **writes the real mirror**: test sign-ins and saves on the testing server above, or against a sandbox
`VALE_ROOT` (see the `vgh-app-server` skill, operations section 15).

The dev checks in `60__Dev__WebBuildUtils` need `npm ci` once (lockfile committed), and read the library's copy of
`3010__WalkersPalace`.

## History

The prototype lived in `WebApps\Vale__LanternDesigner` (localhost server on port 8006, GitHub Pages demo). It was moved
here on 15-Oct-2026 and that folder retired; see its `MigrationDetails__README__.md` and `VghLantern__DEVLOG__.md`
(v0.6.0).
