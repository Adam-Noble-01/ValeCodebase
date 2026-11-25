# ValeVision 3D - Furnishings System - Working Memory (for agents)

> **Live hand-off file.** Read this first if you are an agent picking up the furnishings system, then the plan: `ValeVision__PLAN__FurnishingsSystem__.md`, then the system's own `02__Src__AppModules/19__System__Furnishings/README__Furnishings__.md`. Update it in the same change. **Last updated: 25-Nov-2026.**

## Where It Stands

| What | State | Version |
|---|---|---|
| Library `55__Furnishings__AssetLibrary`: register, schema, build util, 17 series folders, index | **Built** | v2.99.1, build util 0.0.1 |
| Assets: `18_1001` Tub Chair (mesh only), `18_3012` X-Frame Dining Table, 1400, `18_9002` Wrought Iron Round Table and 4 Chairs, 1100 | **Ported**, 0.0.1 each | v2.99.1 |
| Eleven category glyphs | **Drawn** | v2.99.1 |
| Door, scene data, pins, scene layer, runtime, both engines, sections, stills and video, sheet picture key | **Built** | v2.99.1 |
| Tools & Settings > Furnishings; the staff panel; the place tool; Dev Tools > Assets > Furnishings | **Built** | v2.99.1 |
| API `NA_SYSTEMS['Furnishings']`, activity "Saved furnishings" | **Built** | API logic 1.2.1, activity 1.3.2 |
| Cloud Sync, Sync Furnishings | **Built** | Cloud Sync 0.7.2 |
| MCP: `vv3d_furnishings_library`, `_import_skp`, `_get`, `_edit`, `_preview` | **Built** | server 1.2.1 |
| Plans and elevations | **Off** (F07): a later stage | - |

## Decisions in Force

Adam's answers F01 to F10 and the defaults D01 to D11 are in the plan, section 2. The ones most easily got wrong:

- **The id is the core library's code** (F02), and the files carry the SketchUp name without its size, plus the version. Never invent a code: the converter maps the core library's.
- **Projects keep the version they placed** (F06). The first piece of an asset pins that version in the project; every piece of it draws the pin. Only an admin's Update to Latest moves a pin. Pins stay when the last piece of an asset goes, as in the app.
- **A version may have no linework** (contract change, 25-Nov-2026): when every edge is soft or smooth, `Version__LineworkFile` and `Furnishings__Pin__LineworkFile` are null. The mesh is drawn alone, with the profile lines. `18_1001` is one.
- **No scale, no mirror** (D01). A turn is about +Y only, counter-clockwise from above, one decimal, absent at 0.
- **The saved position is the SketchUp insertion point** (D04), but a person sees the footprint's centre: the ring, the turn handle, Copy and Replace all work about the centre, and `Na__FurnLayer__InsertionForCentre` turns a centre back into what is saved.
- **On for every project from the first push** (F08). Only a saved `Enabled` false is off. With nothing placed, a client loads the door and nothing else.
- **Every viewer opens the project as it was saved** (Adam, 13-Nov-2026, for people and plants). Staff set where viewers start by moving Show and Transparency and saving. Devices do not remember.
- **The tool host, overlay and pick stay in `24__System__Vegetation/20__System__Tools`** (D11). TrueVision carries the same three files at the same paths.
- **Category tabs:** Labelled by default; IconsOnly behind `Furnishings__Panel__Config.Furnishings__Panel__CategoryTabStyle`, for Adam to choose. Empty categories get no tab (`ShowEmptyCategories` false).

## What Is Left

- **Adam's verdict** on the panel, the tab style and the place tool, on his testing server (port 8032).
- **Replace by hand:** untested until a category holds two pieces.
- **Update to Latest by hand:** untested until an asset has a second version.
- **A phone and a real iPad.**
- **Plans and elevations** (F07), when Adam asks.
- **A real project's Sync Furnishings run,** and Cloud Sync's dialog in a browser.
- **TrueVision,** if Adam decides ("I may also build the same drag and drop furniture tool to TrueVision in the future but not yet desiced").

## How to Prove Nothing Moved

- **A project with nothing placed is unchanged:** hash the model root's objects on one PureEngine and one MaxEngine project before and after (Washington 832 objects `29bba0195d408c56`, Allen 323 objects `b9aa4ecec3a09834` on 25-Nov-2026); the Layout Editor 3D picture key gains `|furnishings:` only when pieces exist; the boot graph is 323 modules through `vv3d_check.py`, the door the only addition.
- **A Pure -> Max -> Pure round trip changes the model hash with nothing placed:** that is the library ornaments' line materials losing `transparent`, older than this system. Do not read it as ours.

## Traps

- **Pieces live outside `Na__ModelGroup__Root`,** so walk collision, layer toggles, bounds and projected linework never see them. A render hook (`Na__SceneHooks__Add`) hides them from any orthographic camera and gives their materials the section planes each frame.
- **Clone a template before dressing it.** Each pinned version's pair is loaded once and cloned per piece; the engine's dressing goes on the clone.
- **Load one pair per call** through `Na__ModelLoader__LoadPlacedPair`, never `Na__ModelLoader__LoadAllModels`: its regex files every `__MeshModel__` under one category slot, so two assets collide.
- **The MCP sandbox's software renderer stalls** once a loader-made pair is added outside the model root (screenshots time out, a large GLB can crash the page). Open with `vv3d_open` `gpu: true`.
- **Undo through the panel or the keys.** `Na__FurnHist__Undo` called from a console changes the data but not the drawing; the panel's Undo and Ctrl+Z redraw.
- **The preview must not hold anything for a save:** the slider's `input` event only redraws, its `change` event holds the value in the object. `vv3d_furnishings_preview` fires `input` alone.
- **Agent writes reach who did what** only for keys in the MCP core's `NA_SCENE_ASSETS_KEYS` (`Na__ValeVisionMcp__Server__Core__.py`). `Furnishings__SceneData` is there; a new placed system must join it in the same change.
- **Uids come round again.** A page or an agent numbers a new piece after the highest uid left, so removing the last piece and adding one reuses its uid. The API's `na_note` (1.2.2) gives an added item a fresh owner; before that, the new piece inherited the removed one's creator. Read an old Owners or History line with that in mind.
- **Node has no `three` and no file `fetch`:** `Na__ValeVisionMcp__FurnishingsSums__.mjs` maps `three` to the vendored copy with a loader hook and answers `file:` fetches from disk, so the app's own modules run unchanged.
- **Columnify every new JSON before release** (`vv3d_json_columnify.py --write`), and check a file's line endings before patching it: some working copies are CRLF while HEAD is LF.

## Checks and How to Run Them

```bash
python 55__Furnishings__AssetLibrary/Na__Furnishings__BuildUtil__Library__.py validate
```

```bash
python 55__Furnishings__AssetLibrary/Na__Furnishings__BuildUtil__Library__.py index --check
```

```bash
python "C:\Users\adamw\.claude\skills\vgh-valevision3d\scripts\vv3d_check.py" changed
```

The real app on fake data: `Start__ValeVision__TestServer__8032__.bat`, then Tools & Settings > Furnishings as AppAdmin. For an agent, the `valevision3d` MCP tools: `vv3d_furnishings_get`, then `vv3d_furnishings_edit` on the sandbox, reopen and look.
