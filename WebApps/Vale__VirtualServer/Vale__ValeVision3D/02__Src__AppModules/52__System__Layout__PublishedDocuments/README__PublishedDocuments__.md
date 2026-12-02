# Published Documents: the Reader

**Created 02-Dec-2026 (ValeVision3D v2.99.25), ported from TrueVision3D's reader (read at HEAD
c25c01f3), where it has been live since TrueVision v2.155.0. Adam Noble, Noble Architecture.**

---

## SCHEMA REF

```
02__Src__AppModules/53__Data__Layout__PublishedSchema
```

The names, folders, tiers and the version gate the publisher and this reader share. Change a
key there and both halves must agree with it: `README__PublishedSchema__.md` says how.

---

## What this module is

The reader that shows a **published** drawing to a reader: a Vale colleague without the Layout
Editor's tools, anyone on a tablet or a phone, and a client on a client link. It reads baked
files and paints them. **It contains no renderer, and that is the whole point.**

Nothing in this folder may import, directly or transitively:

- `50__System__ProjectedLinework`: no projection, no workers, no styling rules
- `51__System__LayoutEditor`: no sheet surface, no tools, no panels
- `30__System__ImageExport`: no tiled renderer, no supersampler, no sharpener
- `05__RenderPipeline`, `15__ModelLoader`: no model, no Three.js

A drawing tab must not be able to start a render on a reader's device even by accident. The
guarantee is structural: if the code is not in the module graph, no branch can reach it. A
fingerprint check that falls back to computing the drawing is what crashed iPads, and there is no
fingerprint check here: a document is either published, or the reader draws the sheet and a grey
mask saying it is not.

## Why this is top-level and not inside the editor

Because it must be loadable **without** the editor. It is mounted by
`51__System__LayoutEditor/80__Feature__WebViewer`, which owns the dock and the tab strip, and that
one file is the only bridge between the two halves. The dependency runs one way: the editor's
viewer shell may reach in here; nothing here reaches back.

## Where the files come from

One place: the project's
`ValeVision3D/UserData__UserGeneratedContent__Drawings/06__Layout__PublishedDocuments` folder on
the Vale server, written by the Layout Editor's Publish Drawings
(`51__System__LayoutEditor/65__Feature__DocumentPublishing`) through
`Server__Api/Api__ValeVision3D/ValeVision3D__Api__Published__.py`, and read back through that
API's `GET valevision/published/asset?project=<library id>&path=<path under the root>`. The folder
is user data, so nginx never serves it by URL: the route asks for a Vale sign-in, or a live client
link for that very project (the client links guard's `CLIENT_READ_ENDPOINTS`), and nginx streams
the file. TrueVision reads the same files from R2 through its CDN; `Na__PubDoc__Urls__.js` is the
one file that differs for it.

## The files

| File | What it does |
|---|---|
| `Na__PubDoc__Document__.js` | Loads the index, a drawing's manifest, sheet and element files; builds the sheet as one SVG string. Reports each file's progress to a listener. |
| `Na__PubDoc__Urls__.js` | Where a published file is: the Vale server's published read route for this page's project (ValeVision's own). |
| `Na__PubDoc__Viewports__.js` | A viewport: its picture at the tier the screen needs, its linework, its fog mask (which also stops the lines behind plants and people), and a point cloud's second picture where one was published (never by ValeVision today). |
| `Na__PubDoc__PointCloud__.js` | The point cloud slider's level, without its controls. No ValeVision viewport has a point cloud: carried so a document either app publishes stays one the other can read. |
| `Na__PubDoc__Sheet__.js`, `Na__PubDoc__Paint__.js`, `Na__PubDoc__Elements__.js` | The paper, SVG helpers, and the painters for a sheet with no paint plan. |
| `Na__PubDoc__Unpublished__.js` | The grey panel: "Drawing has not yet been published officially". |
| `Na__PubDoc__LoadingScreen__.js` | The cover over a drawing while it arrives ("SK001 - Elevations is now loading"), lifted when every file, picture and font is on the page. Imports nothing. |
| `Na__PubDoc__Config__.json` | Every setting the reader may decide: fetch, tiers, sheet, grey panel, loading screen, labels. |
| `Na__PubDoc__Styles__Main__.css` | Host-only styles. Nothing on a published sheet depends on it. |
| `Na__PubDoc__Measure__.js`, `__Measure__Linework__`, `__Measure__Snap__`, `__Measure__Maths__` | The measuring tools' data, without the tools: which 2D drawings on a sheet can be measured and at what scale, their published linework read the first time the tools open, the snaps and the maths. Never saved, shared or printed. The tools are `51__System__LayoutEditor/80__Feature__WebViewer/Na__LayoutEditor__WebViewer__Measure__*.js`, offered on a computer only: a tablet or phone reader navigates and nothing more (Adam, 02-Dec-2026). |

Namespaces `Na__PubDoc__` (and `Na__PubLoad__` for the loading screen, `Na__PubPc__` for the point
cloud level, `Na__PubMs__` for measuring, with `Na__PubMsLw__`, `Na__PubMsSnap__` and
`Na__PubMsMath__`). The measuring modules import only from this folder and
`53__Data__Layout__PublishedSchema`; the rule above holds for them too.

## Porting

Every file but `Na__PubDoc__Urls__.js` is TrueVision's, with only the banner, the console prefix,
the schema reference and a PORT NOTE changed. A change to the reader in either app is a lockstep
change (note 16 of the `vgh-valevision3d` skill): port it across, and keep the transport this
app's own.
