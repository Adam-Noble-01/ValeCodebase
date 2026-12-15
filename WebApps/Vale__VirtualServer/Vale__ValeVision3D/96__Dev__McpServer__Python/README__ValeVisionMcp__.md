# 96__Dev__McpServer__Python

An MCP server that lets an agent work ValeVision 3D through named tools: open a project in the real app, look at it, measure it, change its planting, and publish it. Adam, 04-Nov-2026: "Create MCP tools to orchestrate and control ValeVision 3D if the tools don't already exist, to allow you to access it."

PC only: `9?__Dev__*/` and `*.py` never sync, so nothing here reaches the server, and a change here needs no app version or service worker bump.

## Starting It

Registered in `~/.claude.json` as `valevision3d`, beside `sketchup`, so a new Claude Code session has its tools as `mcp__valevision3d__*`. Antigravity has it in `~/.gemini/config/mcp_config.json` under the same name (since 01-Dec-2026). A session that was already open when it was registered does not: it runs the same tools from a shell with the skill's `scripts/vv3d_mcp_run.py`, one server for a whole list of calls.

```bash
python Na__ValeVisionMcp__Server__Main__.py --check
```

```bash
python Na__ValeVisionMcp__Selftest__.py
```

`--check` lists the tools and what it can see. The self-test runs the protocol and the refusals, and touches no real data and no server.

Python 3.9+ and nothing else for the protocol. Playwright with Edge (`msedge`) to open the app. Node 22 for the plant sums.

## Two Places a Record Can Be

| | What | Who may write |
|---|---|---|
| **sandbox** | This server's own testing server: port 8042, `%LOCALAPPDATA%\ValeVision__TestServer\Agents\port_8042\Sandbox`, fake users, a copy of the record, models falling through to the mirror | Anything, any time |
| **real** | The PC's mirror, which a push sends to the live server | Only with `confirm_real_data`, when the person has asked. Refused if the server's copy is newer |

Agents never sign in on real data. The real record is written with the API's own `Na__Library__WriteJson`: the same lock, the same kept revision (named `__ValeVisionMcp`), the same `_rev`.

## The Tools

| Tool | What |
|---|---|
| `vv3d_status` | Start here: app version, last deploy, testing server, browser, gateway |
| `vv3d_project_list`, `vv3d_project_get` | The library, and a record's keys, sizes and scenes; a value only when named |
| `vv3d_vegetation_library` | Every plant that can be planted, with what it measures |
| `vv3d_vegetation_get` | The planting as the app will draw it: Brush Tool settings (radius, diameter, falloff, core radius, density, expected plants per stamp), per path counts and measurements. `include_plants` for each plant |
| `vv3d_vegetation_edit` | Transparency, palettes, Brush Tool settings (`brush`), paths, new paths, the Linear Tool's defaults. `dry_run` writes nothing. Sandbox by default |
| `vv3d_entourage_library` | Every figure that can be placed, with what it measures and the SketchUp component it came from |
| `vv3d_entourage_import_skp` | Read flat figure components through the running SketchUp into `54__Entourage__AssetLibrary`, then index and validate. The open model is left as it was |
| `vv3d_entourage_get`, `vv3d_entourage_edit` | A project's people as the app will draw them; switch on, place, move, scale, swap, remove, line rules. `dry_run` writes nothing. Sandbox by default |
| `vv3d_entourage_preview` | Show or Transparency for people on the page, saving nothing |
| `vv3d_furnishings_library` | Every furnishings asset: Id (the core library code), card name, category, size in mm, every version and its files. `sources: true` adds every core library `.skp` the library can take, ported or not |
| `vv3d_furnishings_get`, `vv3d_furnishings_edit` | A project's furniture as the app will draw it (sums by the app's own modules, in Node); switch on, place, move, turn, replace, remove, Update to Latest. `dry_run` writes nothing. Sandbox by default; real needs `confirm_real_data` |
| `vv3d_furnishings_preview` | Show or Transparency for furniture on the page, saving nothing |
| `vv3d_annotations_get`, `vv3d_annotations_edit` | A project's annotations (MCP 1.3.3): notes pinned to a point of the model, and drawn volumes (boxes square to the world, in mm). Add, change and remove notes; add volumes by two corners or a corner and a size; push or pull a face by name (`Top`, `Left`...) and distance; style a volume (`preset: "Red Dotted"`, or edge colour, `Solid`/`Dashed`/`Dotted`, width, face colour and opacity); say which a client is sent. Sums by the app's own modules, in Node. `dry_run` writes nothing. Sandbox by default; real needs `confirm_real_data` |
| `vv3d_annotations_live` | What the open page shows: volumes and notes drawn, each note card's place on screen, each box in mm, unsaved changes. `open_section` opens the staff panel (`notes`, `modelling`, `project`, `changes`); then it says where Draw Volume and Push/Pull stand (click reached, live size, typed text), what the measurements box says and the sizes written on the volume. Try the tools themselves with `vv3d_click`, `vv3d_mouse` and `vv3d_key` |
| `vv3d_furnishings_import_skp` | SketchUp Asset -> ValeVision Asset: port core library components by code (`18_1001`) or file name. The GLB Builder's own engines export each in an EMPTY SketchUp 2027 window inside an aborted operation, then the build util names and versions the pair into `55__Furnishings__AssetLibrary` (the same drawing adds nothing, a changed one +0.0.1), the card picture is drawn by the app's own PureEngine, and the index is written and validated. `library` points it at a scratch root |
| `vv3d_promote_to_real` | Copy named keys from the sandbox record to the real one |
| `vv3d_sandbox_start`, `_stop`, `_load_project` | The testing server, and a copy of a project in it |
| `vv3d_open`, `vv3d_close` | The real app in headless Edge, as AppAdmin, Management, Employee, Affiliate, Client or Nobody. `gpu: true` opens in seconds; software rendering takes about a minute. `phone: true` for a phone |
| `vv3d_view` | A saved scene by name, or a camera in integer mm |
| `vv3d_screenshot` | A picture, the app's panels hidden unless `hide_ui` is false. `selector` or `clip` takes just that part |
| `vv3d_page_state` | The plants on the page; what is open: Tools & Settings sections unfolded, the Vegetation and Entourage panels with their open section, and the tool on the model; the overlay's lists, script errors and failed requests |
| `vv3d_vegetation_preview` | Show, Transparency or live Brush Tool parameters (`brush_radius_mm`, `brush_falloff_percent`, etc.) on the page, saving nothing |
| `vv3d_probe_surface` | The real surface at plan spots: height and object. How a bed's edges are found |
| `vv3d_eval` | JavaScript in the sandbox page, for anything else |
| `vv3d_mouse`, `vv3d_key` | A real pointer and keyboard. Aim by client pixels or a spot in the model. Move, click, right-click, press, release, drag (with `button`: `left`, `middle`, `right` and `held_keys`), wheel, each saying what the pointer ended up over |
| `vv3d_touch` | A real finger, through the browser's own touch input: `tap`, `double_tap`, `long_press`, `drag`, `two_finger_drag`, `pinch`, saying which pointer types the canvas met. Open with `phone: true` for the touch controls; a page that already has touch keeps it (MCP 1.2.5) |
| `vv3d_click` | Clicks like a person: refuses, naming what is on top, when something covers it |
| `vv3d_ui_read` | What is really on screen: its words and state, what is clipped or runs past its panel, and any panel scrolling sideways |
| `vv3d_world_to_screen` | A spot in the model as client pixels, and what would really be pressed there |
| `vv3d_run_module` | A scratch `.js` served among the app's modules, so its relative imports reach the app's own instances. No CORS server |
| `vv3d_level_walk` | A project opened afresh at every level: the sections and rows each gets, files fetched, failures. `phone: true` for a phone |
| `vv3d_api_call` | One request to the sandbox's API as any level, a client link or signed out |
| `vv3d_shot_compare`, `vv3d_contact_sheet` | Two pictures with what differs in red and how many pixels, or several on one labelled sheet. No page needed |
| `vv3d_shot_series` | The same views shot one after another (saved scenes or cameras in mm), with a module run before each, for before-and-after sets |
| `vv3d_linework_survey` | With no browser: which line segments of one project, or of the whole library, the ornament fade draws lightly, where they are and which GLB nodes hold them |
| `vv3d_drawings` | The drawing set the open page holds, saved or not: Layout Mode, the pack's fields, sheets with their viewports and markup counts, plans, elevations, the drawing scenes. `self_check` for the helpers' imports (MCP 1.2.2) |
| `vv3d_layout_mode` | Switch a project's Layout Mode on or off and save: the Drawings tab is offered only while it is on and a sheet exists |
| `vv3d_sheet_create` | A Layout Editor sheet as the Sheet panel makes it: paper A4 to A1, the Vale strip (`modern`) or the office scan (`classic`), title block fields, margin notes; `like` copies another project's sheet |
| `vv3d_viewport_add` | A plan, elevation or scene (SketchUp's `su_scene_N` included) on a sheet as the Viewport panel's Add makes it, then the scale, frame, pan (drawing mm), styles, frame and scale tab, and a 3D picture's zoom and offset |
| `vv3d_sheet_markup` | Text, leaders, dimensions (attached to a viewport, measured at its scale) and vectors in paper mm, as the editor's tools write them; `circle`, and `mask` for a round detail over a viewport; a shape's `gradient` (MCP 1.2.4); `clear` replaces |
| `vv3d_plan_create`, `vv3d_elevation_create` | Floor plans, elevations and sections with their scenes, framed from the loaded model as the Dev menu frames them; new scenes are Layout editor only, out of the carousel. `ground_cut` and `plane_in_front` make a new elevation a ground cut (MCP 1.2.3) |
| `vv3d_elevation_edit` | An elevation already there: `mode`, `ground_cut` (cut at its plane, white with a ground line, still an elevation) and `plane` (`front_of_building`, `clearance_mm` in front of the building's front-most point, as the Dev menu's In front of building puts it; or `{x, z}`) (MCP 1.2.3) |
| `vv3d_sheet_edit` | What is already on a sheet, by id: leaders (`tip`, `anchor`, `fill_colour: null` takes the backing off), dimensions (extension lengths, offset), texts, viewports' pans and frames, title block `fields`, `delete` and draw `order`; one save (MCP 1.2.3) |
| `vv3d_cut_fills` | The cut walls a plan viewport leaves unfilled (the true cut against the Cross Sections engine's fill), listed; `draw` makes each a filled vector inset from its cut faces, behind the other vectors; `map` shows grey, red and green over the page (MCP 1.2.3); `all` fills every cut wall in one grey (MCP 1.2.4) |
| `vv3d_elevation_finish` | Adam's elevation finish (skill note 15d) over an elevation viewport, read off its own picture: the whiteout below the ground, the 1 pt `#333333` ground line above it, and white gradient fades at the ends the frame cuts the building off, the fades last; `fades` auto (the ends an earlier finish faded, else where the picture meets the frame's side), `replace` takes an earlier finish away first, `dry_run` says what it would draw and take away (MCP 1.2.4) |
| `vv3d_sheet_show` | Open a sheet in the editor as a drawing tab's press does, for `vv3d_screenshot` with `selector: ".na-le-paper"`; `leave` goes back to the model |
| `vv3d_scene_changes` | Who placed what and what waits for an admin. Reads sandbox or real. Approve and revert on the sandbox only |
| `vv3d_scenes_get` | The carousel: every group, on or off, with its scenes in order, each navigation mode (`orbit`, `fly`, `walk`), `manual_doors_only`, camera and orbit target, card picture and bound cut, and `openingSceneId`: the scene ticked to open the model (null: it opens on `defaultSceneId` or the first scene). No browser (MCP 1.3.2) |
| `vv3d_scenes_edit` | Sort scenes into groups (make, rename, switch on, reorder; Order restarts at 1 per group), add a 3D scene by camera position and target, set per-scene options via `scene_options` (`navigation_mode`: `orbit`/`fly`/`walk`, `manual_doors_only`, `show_annotations` (false shows the scene without the notes and drawn volumes), `layout_editor_only` on one `scene` or a batch `scenes`; `opening_scene: true` on one `scene` makes the model open on it, one per project, taking it off any other), and bind a section cut to a scene: `plan_height_mm` for a 3D plan, `point_mm` with `normal` for a 3D section. `frame: "sketchup"` takes SketchUp mm as `vv3d_glb_region.py` measures. `dry_run`; sandbox by default; real needs `confirm_real_data` (MCP 1.3.2) |
| `vv3d_scene_thumbnails` | Card pictures by the app's own thumbnail renderer on the open page, filed as `ValeVision3D/Content__AnimationScenes__Thumbnails/<scene id>.webp` with the scene's `ThumbnailUrl` and `ThumbnailVersion`. Real refuses a scene whose camera differs from the one drawn (MCP 1.3.0) |
| `vv3d_consumers` | Every file naming a key, function or event: the app, API, developer tools, Gallery, Server Manager, Cloud Sync, GLB Builder |
| `vv3d_patch_file` | Anchored edits keeping each file's line endings, every anchor checked before anything is written. Refuses client data |
| `vv3d_check` | The skill's static checks and the libraries' validators, in one call |
| `vv3d_reload_tools` | Reads the tool files again, new ones too, and tells the client, so a tool written in a session can be used in it |
| `vv3d_server_compare` | What would move, for a project, the app or its API |
| `vv3d_server_collect_project` | Bring a project's newer files down |
| `vv3d_server_push_project`, `vv3d_server_push_app` | `dry_run` by default. Refuse a delete, and a server copy newer than the PC's |
| `vv3d_live_check` | The public site, signed out, no ssh |
| `vv3d_presence` | Live collaboration (MCP 1.3.5): a note on the agent's chip in every other window on the project, and where the work is (`focus {sheet, scene, view, step, steps, title}`), so a window with Follow on goes there. The drawing tools write their own notes |
| `vv3d_live_events` | Who changed what on the project since a point, and who is at work on it now |
| `vv3d_watcher_open`, `vv3d_watcher_close` | A second sandbox window, as another fake user, with Follow on: it goes to each scene and sheet the agent works on and takes in every save without a reload. `headed: true` is a real Edge window for people to watch |
| `vv3d_live_signin` | The agent's way onto the live server as a Vale account of its own. `start` opens a real window where a PERSON signs in; `finish` keeps that session on this PC, protected by Windows for this user; `status`, `forget`. The agent never types or reads a password |
| `vv3d_open` with `target: "live"` | Opens the live site as the agent's own account, once `vv3d_live_signin` holds a session. Every save there is real, at once, and shows in every other open window with the agent's chip |
| `vv3d_draft_survey` | The Vale Draftsman (MCP 1.3.6), step 1: measures the model in the front's own frame (the front and why, the building, the house, the base, doors, roofs, which sides can be drawn) and says the paper, scale and place of every view. Writes nothing |
| `vv3d_draft_views` | Step 2: Layout Mode on, then the front and side elevations (ground cut, a plane just in front of the building), the floor plan and the roof plan, each scene Layout editor only |
| `vv3d_draft_sheet` | Step 3: the sheet to Vale's layout (front elevation top left, the plan under it, the roof plan at half scale in its circle, the other elevations on the right), every viewport placed, the elevations finished (note 15d), the plan's cut walls filled, the title block's `fields`. Run again, it brings the sheet back to the rule |
| `vv3d_draft_dimension` | Step 4: the two base dimensions on the plan, measured from the model: `4,622MM (BASE)`. `base_frame_mm` gives the base where a whitecard's cut takes in a terrace |
| `vv3d_draft_annotate` | Step 5: notes in capitals, each with a leader to a model category (`part`) or a point, laid clear of the building, the dimensions and each other. Answers each note's `clashMm2` |
| `vv3d_draft_visual` | Step 6: an A3 page with one 3D view, centred with clear paper round it: the picture is measured, zoomed and shifted, with a fade where the house runs off a side |
| `vv3d_sheet_picture` | A picture of a sheet's paper alone, or a `region_mm` of it, large enough to check: the whole window is captured and the paper cut out (a clipped capture splits a large viewport picture in two) |

## The Usual Jobs

**A Vale standard drawing from any model, and its A3 visual:** the six `vv3d_draft_*` tools in the order above, a `vv3d_sheet_picture` after each. The method, the layout standard, how to dimension and how to annotate are the `vgh-valevision3d` skill's Vale Draftsman notes (22a to 22f): read 22a first. `Na__ValeVisionMcp__Demo__ValeDraftsman__.py` runs the whole job at a watchable pace in a second window (note 22f).

**Work where people can watch** (sandbox): `vv3d_status` with `agent_name`, `vv3d_open`, `vv3d_watcher_open`. On the live server the watcher is anyone's own browser with `&vvFollow=1` on the address.

**Change a project's planting, and publish it** (only when the person has asked for it):

1. `vv3d_sandbox_start`, `vv3d_sandbox_load_project`.
2. `vv3d_vegetation_get`, and `vv3d_probe_surface` across a bed if its size matters.
3. `vv3d_vegetation_edit` on the sandbox, `vv3d_open`, `vv3d_view`, `vv3d_screenshot`. Look at the plan from above: a stretched plant runs straight, so one across a corner of a path pokes past the wall. A path's seed decides what lands where.
4. `vv3d_server_collect_project`, then the same edit with `target: real` and `confirm_real_data: true`.
5. `vv3d_server_push_project`: read the list, then `dry_run: false`.

**Port furniture from Adam's core component library** (plan of record: `ValeVision__PLAN__FurnishingsSystem__.md`):

1. `vv3d_furnishings_library` with `sources: true`: is it ported yet, and what is its code.
2. An empty SketchUp 2027 window: a new window on a copy of SketchUp's own Simple template (`sketchup_open_window` with `copy_to`), its scale figure erased in one undo step. Never a saved model: the exporter refuses a window holding anything.
3. `vv3d_furnishings_import_skp` with the codes and that window's `pid`, into a scratch `library` first if the piece is new to you, then the real one.
4. Look at the card pictures, then close the window (it holds only your own erase: discard it).

**Make a drawing sheet** (first done on 64481 Telfer-Smith, 26-Nov-2026: SK001 recreated from a sketch sheet on IdeaSpace):

1. `vv3d_server_collect_project`, `vv3d_sandbox_start`, `vv3d_sandbox_load_project`, `vv3d_open` with `gpu: true`, then `vv3d_drawings` with `self_check`.
2. `vv3d_plan_create` (datum the floor level, three.js Y) and `vv3d_elevation_create` (azimuth 180 looks from +Z, 90 from +X): each scene is Layout editor only. The app switches the Floor Plans or Elevations group on as it adds the first; with only layout-only scenes in it the carousel then shows an empty group, so switch it back off as the record had it.
3. `vv3d_sheet_create`, `vv3d_layout_mode {enabled: true}`, then `vv3d_viewport_add` per view. Adam's 2D viewports draw projected and profile linework. To put a drawing where a reference sheet has it: paper = frame centre + (drawing mm - pan) / scale; a plan's drawing mm are three.js (X, Z), an elevation's are (its run along the right axis, minus the height).
4. `vv3d_sheet_markup`, `vv3d_sheet_show`, `vv3d_screenshot {selector: ".na-le-paper"}` (a `clip` needs `hide_ui: false`). Look at every 3D frame: the first picture of a fresh page can hold the planting and people alone. While a sheet is still rendering the paper is never stable: read its rectangle with `vv3d_eval` and take a `clip` with `hide_ui: false`.
5. Adam's sheet checks (26-Nov-2026): every elevation a ground cut just in front of the building (`vv3d_elevation_edit {ground_cut: true, plane: "front_of_building"}`), so the ground in front stops hiding the building; every plan's walls filled (`vv3d_cut_fills`, then `draw: true` in a lighter grey where the engine left them empty); leaders with no backing and a swoop, never a straight drop (`vv3d_sheet_edit`); a round detail centred on its subject. Then every elevation's finish (27-Nov-2026, Adam's house standard): `vv3d_elevation_finish` with `dry_run: true`, check its ground ends and fade sides, then without; a fade only where the building carries on past the frame.
6. Only on the person's word: `vv3d_promote_to_real` with `LayoutEditor__DrawingsData` and `PresentationMode__SavedCameraScenes`, then `vv3d_server_push_project`. A 3D frame's stored picture is user data and never pushes: live renders it again from the model.

**Scene groups, a 3D plan, a 3D section and their cards** (first done by hand on 64481 Telfer-Smith, 01-Dec-2026, Adam: "You nailed it"; these tools replay it exactly):

1. `vv3d_server_collect_project`, then `vv3d_scenes_get`: the groups, the scenes and their cameras.
2. Measure before placing a camera or a cut: the skill's `vv3d_glb_region.py <id> --roofs` and `--nodes` give lanterns, columns, walls and floor levels in SketchUp mm. A sketch's section line is read with the user's words first ("through the middle lantern"); the arrows say which side is looked at, which is the side the cut keeps.
3. `vv3d_sandbox_start`, `vv3d_sandbox_load_project`, `vv3d_scenes_edit` on the sandbox with `frame: "sketchup"`: `groups`, `assign`, and `new_scenes` with a `section` each. A 3D plan: `plan_height_mm` about 1.2 m above the floor, camera well above and a little in front, looking down at the room's middle, FOV 40. A 3D section: `point_mm` on the measured feature, `normal` towards the kept side, camera on the cut-away side about 11 m back, a little in front of the section's middle and above eye height, FOV 45.
4. `vv3d_open` with `gpu: true`, `vv3d_view` each new scene, `vv3d_screenshot`: look, move the camera with the same `vv3d_scenes_edit` (a name already there is updated in place) until the room fills the frame.
5. `vv3d_scene_thumbnails` with the group on the sandbox, and look at each picture.
6. Only on the person's word: `vv3d_scenes_edit` again with `target: real` and `confirm_real_data`, `vv3d_sandbox_load_project` and `vv3d_open` again (so the page shows the real record's cameras), `vv3d_scene_thumbnails` with `target: real`, then `vv3d_server_push_project` (record and pictures).

**Test a change as each person would** (Adam tests too, but this finds what a synthetic event hides):

1. `vv3d_check`, and `vv3d_consumers` for any key or function that changed.
2. `vv3d_open` with `gpu: true` and `as_level`, `vv3d_click` to the panel, `vv3d_mouse` on the model, `vv3d_ui_read` for what shows.
3. `vv3d_level_walk`: who gets what, and did a client fetch anything they should not.
4. `vv3d_screenshot` before and after, then `vv3d_shot_compare`.

## Rules That Bite

- **Staff's changes wait; the record is what is approved.** `vv3d_vegetation_edit` and `vv3d_entourage_edit` write the record directly, as a SketchUp sync does, and are noted in the changes file under this server's name. They do not wait for an admin, so on a real project they are only for when the person has asked.
- **Tools run one at a time, on one thread.** Playwright's sync API belongs to the thread that started it, and only one job may ever talk to the server.
- **The server is reached only through the Server Manager's engine,** never ssh. A gateway refusal is final for now: say so, do not retry.
- **Nothing here deletes on the server or forces a push.** Those take the person's own word, through the `vgh-app-server` skill. An API push is not here: it needs a service restart.
- **Every viewer opens a project at its saved Show and Transparency** (v2.98.4). `transparency_percent` and `show_by_default` on `vv3d_vegetation_edit` and `vv3d_entourage_edit` set them, as a staff member does by moving the slider or tick and saving. Devices no longer remember a choice.
- **The plant sums are the app's own modules, in Node.** `Na__ValeVisionMcp__VegetationSums__.mjs` imports them. There is no copy to keep in step.
- **`Na__ValeVisionMcp__PageHelpers__.js` goes on an agent's page only.** Nothing in the app loads it. It reaches the app by importing the same module URLs, which gives the same instances. `Na__ValeVisionMcp__PageDrawings__.js` is the same kind of file.
- **A tool added by `vv3d_reload_tools` can be on the server and still missing from the session's own list** (26-Nov-2026: the eight drawing tools). Until the next session, run a page script through `vv3d_run_module`: a copy of it with `export default async (a) => window.Na__VvMcpDraw[a.fn](a.spec)` appended runs the very same code.
- **The 404 for `/ValeApps__DeployStamp__.json` on the testing server is expected:** only the live server has that file.
- **A child process of this server gets `stdin=subprocess.DEVNULL`.** One that inherits the server's stdin, the MCP pipe, is killed (exit 143, no output) on this PC, though the same call runs from a shell.
- **A furnishings piece may have no linework.** When every edge is soft, smooth or hidden the GLB Builder writes no linework file and returns false, as for a failure; the exporter counts the hard edges itself to tell the two apart, and the version's `Version__LineworkFile` is null.
- **The GLB Builder names nodes `<name>_ID<persistent id>`,** new on every export from a fresh window, so the build util leaves those numbers out when it asks whether a re-export is the same drawing.
- **A window the app opens is reached with `window`** (04-Dec-2026). `vv3d_screenshot`, `vv3d_eval`, `vv3d_click`, `vv3d_key`, `vv3d_mouse` and `vv3d_ui_read` take `window`: `"popup"` for the newest window the page opened (a popped-out panel), or words from its title ("Presentation Mode Scenes"); left out, the main page as before. `vv3d_page_state` lists the open windows by title. A window that closes (Dock) is dropped and the press answers `windowClosed: true`; asking for one that is not open is refused, naming those that are. A window shows no model, so `at_mm`, `hide_ui` and the camera mean nothing there, and its keys reach only it. A window's picture waits for its stylesheets and names any that had not loaded.
- **Never add a Playwright route to the page while a window is wanted.** Chromium reports an `about:blank` window's requests on its opener's session, and a Playwright route there (any pattern) pauses them and never lets them go: the window stays unstyled and every request from it hangs (proved in the TrueVision MCP, whose write guard moved to CDP Fetch for it). This server has no route on the page; `vv3d_run_module` routes only while its module loads, then unroutes.

## Files

| File | What |
|---|---|
| `Na__ValeVisionMcp__Server__Main__.py` | The entry point, on stdio |
| `Na__ValeVisionMcp__Server__Protocol__.py` | MCP over JSON-RPC, both protocol eras, as the Na SketchUp MCP does |
| `Na__ValeVisionMcp__Server__Core__.py` | Paths, the tool registry, results, the record, the engine |
| `Na__ValeVisionMcp__Tools__Project__.py` | Status and reading records |
| `Na__ValeVisionMcp__Tools__Vegetation__.py` | Reading and changing planting |
| `Na__ValeVisionMcp__Tools__Entourage__.py` | The people's library, reading and changing a project's figures, bringing new figures in from SketchUp |
| `Na__ValeVisionMcp__EntourageSkpReader__.rb` | Run inside SketchUp: reads a folder of `.skp` components as JSON, changing nothing |
| `Na__ValeVisionMcp__Tools__FurnishingsLibrary__.py` | The furnishings library, and porting furniture into it from the core component library |
| `Na__ValeVisionMcp__Tools__Furnishings__.py` | Reading and changing a project's furniture |
| `Na__ValeVisionMcp__FurnishingsSums__.mjs` | The app's furnishings sums, in Node |
| `Na__ValeVisionMcp__Tools__Annotations__.py` | Reading and changing a project's notes and drawn volumes, and what the open page shows of them (MCP 1.3.3) |
| `Na__ValeVisionMcp__AnnotationsSums__.mjs` | The app's annotations sums, in Node |
| `Na__ValeVisionMcp__FurnishingsSkpExporter__.rb` | Run inside SketchUp, in an empty window: exports each component as the GLB Builder's own mesh and linework pair, in an aborted operation |
| `Na__ValeVisionMcp__FurnishingsCardRenderer__.py`, `...__.mjs` | Draws each version's card picture through the app's own loader, material swap and PureEngine in headless Edge, on 127.0.0.1:8044 |
| `Na__ValeVisionMcp__Tools__LiveApp__.py` | The testing server and the browser |
| `Na__ValeVisionMcp__Tools__Server__.py` | Compare, collect, push |
| `Na__ValeVisionMcp__Tools__Testing__.py` | A real mouse and keyboard, what is on screen, every level, the API as any level, comparing pictures |
| `Na__ValeVisionMcp__Tools__SceneAssets__.py` | Who placed what |
| `Na__ValeVisionMcp__Tools__Scenes__.py` | Scene groups, 3D scenes by camera, cuts bound to scenes, scene card pictures (MCP 1.3.0) |
| `Na__ValeVisionMcp__Tools__Workshop__.py` | Consumers of a name, anchored edits, the checks, reloading the tools |
| `Na__ValeVisionMcp__Tools__Series__.py` | Shot series |
| `Na__ValeVisionMcp__Tools__Linework__.py` | The linework survey tool |
| `Na__ValeVisionMcp__LineworkSurvey__.mjs` | The ornament fade's own sums (`Na__RenderEffect__OrnamentFade__Core__.js`) over linework GLBs, in Node |
| `Na__ValeVisionMcp__PageHelpers__.js` | What runs on the page |
| `Na__ValeVisionMcp__Tools__Drawings__.py` | Layout Mode, sheets, viewports, sheet markup, plans and elevations (ported from TrueVision's `Na__TrueVisionMcp__Tools__Drawings__.py`) |
| `Na__ValeVisionMcp__PageDrawings__.js` | What those tools run on the page: `window.Na__VvMcpDraw`, the app's own exports in the order its panels call them, through the loader's `Na__LeLoad__Require` |
| `Na__ValeVisionMcp__VegetationSums__.mjs` | The app's plant sums, in Node |
| `Na__ValeVisionMcp__EntourageSums__.mjs` | The app's figure sums, in Node |
| `Na__ValeVisionMcp__Selftest__.py` | The protocol and the refusals |
| `Na__ValeVisionMcp__Tools__LiveCollab__.py` | Live collaboration: the agent's presence, the project's event feed, the watching window, the agent's session on the live server (MCP 1.3.5) |
| `Na__ValeVisionMcp__Tools__ValeDraftsman__.py` | The Vale Draftsman: survey, views, sheet, base dimensions, notes, the A3 visual, sheet pictures (MCP 1.3.6) |
| `Na__ValeVisionMcp__PageDraftsman__.js` | What the Draftsman runs on the page: `window.Na__VvMcpDraft` (the model's survey, a sheet's items, a picture's ink box, the paper's place in the window). Asks the Layout Editor's loader first |
| `Na__ValeVisionMcp__Demo__ValeDraftsman__.py` | The Draftsman's tools run at a watchable pace on the testing server, with a caption for each step: the directors' demonstration. No client details in it: they come from `--spec` |

A new tool is one `@Na__Tool` function in the file for its subject, or a new `Na__ValeVisionMcp__Tools__*.py`, and then `vv3d_reload_tools`. Add a new file to the imports in `Server__Main` too, so the next start has it. Its description is what an agent reads to choose it, so say what it does and what it refuses.
