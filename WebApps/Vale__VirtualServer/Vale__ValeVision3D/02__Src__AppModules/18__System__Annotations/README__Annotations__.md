# 18__System__Annotations

Notes pinned to the model and simple drawn volumes, in ValeVision 3D: a General Note or a Structural Note on a leader from a point of the building, and a box drawn on the model with three clicks, pushed and pulled to size, with red dotted edges and see-through faces. Staff add, edit and delete them; who did what is kept as it is for people, plants and furnishings. ValeVision only.

Adam, 11-Dec-2026: "Add a 3d annotations system similar to the system used in Vale Detail library so Vale Feeling Notes etc that employees, managers, devs can add, edit and delete with a simlaar user tracking system to the entourage / vegetation systems etc"

## Where It Stands

**Built, v2.99.35 and v2.99.36 (11-Dec-2026), uncommitted until Adam says.** The pattern is `19__System__Furnishings`, file for file where the job is the same: one door, a project object laid over defaults, a layer outside the model's root, a staff panel on the left, and the Scene Assets save, ownership and Changes section. What differs: nothing comes from a library, there are two lists (notes and volumes), each item has its own "clients see this" tick which the server enforces, and the tools are drawing tools with a measurements box.

## Note 11's Eleven Questions

| # | Question | Answer |
|---|---|---|
| 1 | Picture or aid? | **A volume is a picture element** in the 3D view (its faces and fat-line edges are in the scene, with edge widths scaled during tiled exports). **A note is an HTML/SVG overlay on screen** and is composited onto 3D Image Exports (Download Image, Batch Download All Images, Create Drawing) when annotations are on show in the active presentation scene (v2.99.66); never on thumbnails, videos, 2D drawings, Layout Editor sheets or AI Render Layers. The tools' previews, size chips and the measurements box are aids |
| 2 | Which render paths? | Volumes: every perspective render of the scene. Hidden for every orthographic camera, so never on a plan, section or elevation. The Layout Editor's snapshot fingerprint carries the annotations stamp, so a sheet's 3D picture redraws when a volume changes |
| 3 | Does it move on its own? | No. Every change calls the render request; note cards follow the camera through the app's render hook |
| 4 | Both engines? | Yes. Volumes are on layer 1 (recipe a): drawn by the scene render in PureEngine and MaxEngine, out of the normal, depth and profile captures, so they take no black outline. Seen in both, 11-Dec-2026 |
| 5 | Frames? | Saved: integer mm in three.js axes, Y up. A volume is two corners (min and max); a note is an anchor point and a label point. Converted to metres once, in the layers |
| 6 | Depth or a shader? | No shader of its own. A volume is drawn a hair larger than saved so it never flickers against the wall it sits on; a dash length is in mm on the model, held to so many line widths on screen close to the camera |
| 7 | Settings and data? | `Na__Annotations__AppConfig__.json`: note kinds, style presets, the 5 mm grid, snap reach, dash sizes. Record key `Annotations__SceneData` with `__Notes` and `__Volumes`; in the editor-owned keys, so a SketchUp sync never drops it |
| 8 | Data from SketchUp? | None. Nothing syncs to or from SketchUp |
| 9 | Who may see it? | Everyone sees what is ticked for clients, with Show Annotations in Tools & Settings. Employees and up get the panel on a computer or tablet. A scene may be shown clean (v2.99.36): `PresentationMode__Scene__HideAnnotations`, unticked in the scene's Advanced section, hides every note and volume while that scene is on show, except from staff with the panel open. **The server decides:** a client link's copy of the record is sent without the notes and volumes not ticked for clients (`na_client_copy`) |
| 10 | A drawing feature? | No. Not on drawings in this release |
| 11 | What else hears the click? | The plants' tool host has the clicks (`24__System__Vegetation/20__System__Tools`): one tool at a time, doors and navigation stand down while a tool is armed |

## The Modelling Tools

- **Draw Volume, three clicks:** first corner of the base, opposite corner, then the depth, as the Noble Drawing Tools box does. The base plane is the face under the first click (floor, wall or soffit); Tab cycles the plane.
- **The 5 mm world grid:** every pick and every pushed face lands on a whole 5 mm in world coordinates, unless a snap takes it.
- **Snap To (v2.99.36):** Vertex, Edge and Face, each on or off on its own, kept per browser. A vertex is tried before an edge before a face. Vertex is a real corner; Edge is the nearest point of an edge, on the grid along a level or upright one; Face keeps the pick exactly on the face under the pointer, and stops a pushed face or a depth level with a parallel face. Control held always reaches for a vertex.
- **Push/Pull:** the P key, only while the Modelling Tools section is open. Hover lights a face, a click takes hold, the pointer moves it, a second click leaves it.
- **The measurements box (VCB):** at the foot of the view while a tool is in use, always in mm. Type a size and press Enter: `600,400` for a base, `1000` for a depth or a push.
- **Sizes on the object:** width, depth and height on its edges while drawing, pushing or selected, and how far a pushed face has travelled.
- **Style, per volume:** edge colour, Solid, Dashed or Dotted, edge width, face colour and face opacity; presets in the config (Red Dotted is the default).

## Files

| File | Token | What |
|---|---|---|
| `Na__Annotations__.js` | `Na__Annotations` | The one door in, and the only module on the start-up path |
| `Na__Annotations__AppConfig__.json` | | Defaults, note kinds, style presets, the tools' tunables |
| `02__Core__Data/Na__Annotations__SceneData__.js` | `Na__AnnData` | The project's object: defaults, safe reading, the next uid, saving back |
| `02__Core__Data/Na__Annotations__VolumeMaths__.js` | `Na__AnnBox` | Pure sums: the grid, the base plane, the three clicks, a face under a ray, push and pull |
| `02__Core__Data/Na__Annotations__VcbParse__.js` | `Na__AnnVcb` | Typed sizes to mm |
| `02__Core__Data/Na__Annotations__History__.js` | `Na__AnnHist` | Undo and Redo |
| `03__System__SceneLayer/Na__Annotations__SceneLayer__.js` | `Na__AnnLayer` | Volumes in the scene: faces, fat-line edges, the dash cap, export line-width scale |
| `03__System__SceneLayer/Na__Annotations__NoteLayer__.js` | `Na__AnnNotes` | Note cards and leaders over the canvas |
| `03__System__SceneLayer/Na__Annotations__ExportCompositor__.js` | `Na__AnnExport` | Composites visible 2D note cards, leaders and anchor dots onto 3D image exports |
| `03__System__SceneLayer/Na__Annotations__Runtime__.js` | `Na__AnnRun` | Makes both layers and keeps them in line with the project's object |
| `10__Ui__Panels/Na__Annotations__MenuSection__.js` | `Na__AnnMenu` | Tools & Settings > Annotations: Show Annotations, and the staff panel |
| `10__Ui__Panels/Na__Annotations__PanelShell__.js` | `Na__AnnShell` | The panel's frame: Save, Undo, Redo, the unsaved-work question |
| `10__Ui__Panels/Na__Annotations__Panel__.js` | `Na__AnnPanel` | Notes, Modelling Tools, In This Project, Changes |
| `10__Ui__Panels/Na__Annotations__Styles__.css` | | Cards, leaders, the measurements box, size chips |
| `20__System__Tools/Na__Annotations__SnapPick__.js` | `Na__AnnSnap` | A pointer to a point: on the grid, or on a model corner with Control |
| `20__System__Tools/Na__Annotations__VolumeTool__.js` | `Na__AnnVolTool` | Draw Volume |
| `20__System__Tools/Na__Annotations__PushPullTool__.js` | `Na__AnnPush` | Push/Pull |
| `20__System__Tools/Na__Annotations__PointTools__.js` | `Na__AnnPoint` | Pin a note; pick a volume |
| `20__System__Tools/Na__Annotations__VcbBox__.js` | `Na__AnnVcbBox` | The measurements box |
| `20__System__Tools/Na__Annotations__DimensionLabels__.js` | `Na__AnnDims` | Sizes and travel written on a volume |
| `20__System__Tools/Na__Annotations__BoxPaint__.js` | `Na__AnnPaint` | The tools' preview shapes |

Outside this folder, for this system only: `96__Dev__McpServer__Python/Na__ValeVisionMcp__Tools__Annotations__.py` and `Na__ValeVisionMcp__AnnotationsSums__.mjs` (an agent's get, edit and live); the API's `NA_SYSTEMS['Annotations']` and `na_client_copy` in `ValeVision3D__Api__SceneAssets__Logic__.py`; the Changes panel's kinds; the three tool keys in `Na__Hotkeys__3dModelTab__.json`; two icons in `UiIcons__MenuIcons__ToolsMenu`.

## Rules That Bite

- **No app module outside this folder imports anything but `Na__Annotations__.js`.** The one exception is the MCP's Node sums, which import SceneData and VolumeMaths so an agent's sums are the page's.
- **A volume is an axis-aligned box in integer mm.** No rotation in this release: a turned wall needs a decision first.
- **Push/Pull looks through the volume it holds** when it searches for a model corner. Without that the held volume is always the nearest surface and Control never finds a vertex.
- **Staff-only items never leave the server on a client link.** Hiding them in the page alone is not enough; change `na_client_copy` and the page together.
- **The tool keys live in the hotkey JSON only.** `Na__AppUtils__ModelTabKeys__.js` is shared with TrueVision and was left alone.
- **On show is three things:** the Show Annotations tick, the scene on show, and whether the staff panel is open. Ask `Na__AnnRun__IsOnShow`, never the tick alone.
- **An edge is found from triangles.** The side two triangles of one flat face share is a diagonal and is left out (`Na__AnnSnap__RealSides`); a face and its back sharing a side is still a real edge.
- **Volumes always draw in front of the model (v2.99.37):** no depth test on faces or edges, drawn last. Never give them one back: a line lying in a wall is lost in it.
- **Notes print on 3D Image Exports when on show (v2.99.66), and still show through walls.** Whether notes should occlude behind walls remains an open question for Adam.
