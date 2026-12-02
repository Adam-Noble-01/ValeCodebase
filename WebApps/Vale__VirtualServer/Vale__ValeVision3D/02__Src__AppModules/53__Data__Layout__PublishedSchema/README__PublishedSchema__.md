# Published Schema — the shared contract

**Created 23-Sep-2026. Adam Noble — Noble Architecture.**
**Status: the folder exists, the code does not.** This README and the parity link are
Phase 1 of `TrueVision__PLAN__PublishingSystem__.md`; the three modules below are written
when Phase 1 starts.

> **In ValeVision** the three modules are here, ported from TrueVision3D (read at b2aa9151) by parity
> package W4-01, and the readable schema is this app's own example folder in the test folder - seeded
> from TrueVision's AA00 example with Vale identity values (document ids `{project}_{drawing}`, DR-11).
> It is provisional: a real ValeVision publish of `2026/3047__Doous` replaces it once publishing works.

---

## ⚠ PARITY: THE READABLE SCHEMA LIVES IN THE TEST FOLDER, NOT HERE

**Read this before changing any published data structure.**

```
WebApps/ValeVision3D/80__Testing__PrototypeEnvironment/TestEnv__ExampleProjects/
    2026/0000__ExampleProjectStructure/06__Layout__PublishedDocuments/
```

That folder is a complete worked published project — index, three documents, every
element file, the viewport SVGs, the four raster tiers, a revision archive zip. **It is
the schema in its readable form**, and it is the template Adam looks at to see the shape
of a published drawing for every job.

It is deliberately in the test folder, beside `Na__Test__PublishedSchema__` which walks it, and
not in this module folder, because it is a *document* about documents rather than code. That is also the danger: **nobody working in here will
trip over it.** Hence this note, and hence the `SCHEMA REF` line in the header of every
file in all three publishing modules.

### The rule

**A change to any published key, file name, folder name or raster tier is not finished
until the example folder matches it.**

- Add a key to an element file in code → add it in the example.
- Rename a folder → rename it in the example.
- Change the tier ladder → change `PublishedDocuments__Index__.json` in the example.
- Delete a key → delete it there, and say why in the example's ReadMe.

### The check

`Publish__SchemaVersion` is carried in both places:

| | File | Key |
|---|---|---|
| here | `Na__PublishedSchema__.json` | `PublishedSchema__Version` |
| there | `PublishedDocuments__Index__.json` | `PublishedDocuments__Publish.Publish__SchemaVersion` |

**If the two numbers differ, the example is stale and the schema is undocumented.**
Bumping the version is a deliberate act: a reader that understands schema 2 has no
obligation to understand schema 1, so every published document on the server must be
re-published.

The example folder's own `PublishedDocuments__ReadMe__.md` carries the matching note
pointing back here. A note at only one end is a note somebody will not read.

---

## What this module is for

The vocabulary both halves of the publishing system share, and the only module either of
them imports from the other's side:

- `51__System__LayoutEditor/65__Feature__DocumentPublishing` — the baker, authoring only
- `52__System__Layout__PublishedDocuments` — the reader, loaded by everyone

Neither imports the other. Both import this. **If a key exists in both the publisher and
the reader and not here, that is the bug** — it is how the two drift, and drift between a
writer and a reader of the same file shows up as a blank drawing on a client's phone.

```
53__Data__Layout__PublishedSchema/
    Na__PublishedSchema__.json          Schema version, file names, folder names, the tier table
    Na__PublishedSchema__Paths__.js     Folder and file name builders; both sides use these
    Na__PublishedSchema__Version__.js   The version gate: what a reader will and will not read
    README__PublishedSchema__.md        This file
```

Namespace `Na__PubSchema__`.

## Why 52 and 53 at root

`51` is the editor, `52` the published documents, `53` their schema — one run, read in
that order. Freeing the two numbers on 23-Sep-2026 moved `52__System__SitePlanData` to
`51__System__LayoutEditor/21__System__SitePlanData` and `53__System__ProjectQrCode` to
`51__System__LayoutEditor/53__Feature__ProjectQrCode`, both being layout-editor-only.
`54__Feature__ColourPalette` was left at root deliberately: it is imported by
`43__System__PlanAnnotations` as well as by the editor, so it is a shared UI utility and
does not belong inside either.

## The share link record (v2.166.0)

`Files__ShareLinks` / `Na__PubSchema__ShareLinksPath()` name
`PublishedDocuments__ShareLinks__.json`, beside the index: every document of the project a
person can be sent, with its Share link and what the link opens. It is written by
`51__System__LayoutEditor/66__Feature__DocumentSharing` (not the publisher's own code), and
the reader in `52` never asks for it. The example folder holds one, and
`Na__Test__PublishedSchema__` region 6A checks it. Adding the name did NOT bump
`Version__Schema`: no reader of schema 1 reads it, and nothing a reader of schema 1 reads
changed.

## The point cloud picture (v2.176.0)

`RasterTiers__PointCloudSuffix` / `Na__PubSchema__PointCloudPath()` name a point cloud
viewport's second picture, `<viewport>__PointCloud__<tier>__<name>__<hash>.webp`, at each
SCREEN tier, beside the rasters (no Print tier: the PDF is baked at publish). It is the
viewport's picture with its SketchUp point cloud laid in at full strength, where the PDF
lays it; the element's `Viewport__PointCloud` block says the opacity the reader shows it
at. The example folder's ReadMe documents the block, and `Na__Test__PublishedSchema__`
region 7 checks the name. Adding it did NOT bump `Version__Schema`: a reader of schema 1
that does not know the key shows the drawing without its point cloud, as it always did.

---

Ported from TrueVision3D's `README__PublishedSchema__.md` (as of TrueVision3D v2.166.0, read at HEAD
b2aa9151) by parity package W4-01, 02-Oct-2026, after ValeVision3D v2.71.5 (first carried by v2.72.0), and
brought level with TrueVision3D at HEAD c25c01f3 (the point cloud section above) on 02-Dec-2026 for
ValeVision3D v2.99.25, when ValeVision took the publisher and the reader. This app's own text: the schema
reference (this folder: the example folder left the live tree with 80__Testing__PrototypeEnvironment), the
parity heading, and "the Vale server" for TrueVision's R2 bucket. In ValeVision the published folder is
`<project>/ValeVision3D/UserData__UserGeneratedContent__Drawings/06__Layout__PublishedDocuments`, written and
read only through `Server__Api/Api__ValeVision3D/ValeVision3D__Api__Published__.py`. A share link opens the app
itself (`?project=<folder>&open=<Sheet__Id>`, 66__Feature__DocumentSharing), so this app writes no share link
record, and no point cloud viewport exists here: the point cloud names are carried so a document either app
publishes stays one the other can read.
