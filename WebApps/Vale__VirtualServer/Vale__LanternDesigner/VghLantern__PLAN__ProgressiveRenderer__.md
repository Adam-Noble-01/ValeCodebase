# Vale Lantern Designer - Three-Stage Progressive Drawing Renderer

Plan for Adam's review, 26-Nov-2026. Nothing has been built yet. It follows the render scheduling report
(`VghLantern__REPORT__RenderScheduling__.md`), which has the trace and the measurements behind every number here.

Adam, 26-Nov-2026: "a 2 or even 3 stage prohgressivce renderer might be preferable and a clear "Drawing" and loading
bar overlay over them or something and capping max resrouce allocation per stage rendering the critical items first,
then 2 gives more resources back and 3 finishes none critical items almost passibely". Then, choosing from the
report's options: "Plan option C".

---

## 1. What I Found

### 1.1 Where the time goes today

v0.10.4, measured 26-Nov-2026 in headless Edge on the agent testing server, the Kitchen Lantern 6000 x 3000 at 22.5
degrees:

| Work | Where it runs | Cost |
|---|---|---|
| One slider step: the solve, both Env2d panes, the editor's 3D panel rebuilt | Main thread, on every input event | About 146 ms, of which the 3D rebuild is 103 to 179 ms |
| The projection after a run of edits | Starts 160 ms after the last change | 10.8 s, of which 10.25 s is main-thread long tasks, the longest 1.29 s |
| Within it, the intersection pass (146,549 cut lines from 245 mesh pairs) | Main thread | 9.2 s |
| Within it, the clip of each view | Eight workers | 326 to 371 ms a view |

The office PC reports 32 hardware threads, and the projection keeps one of them busy for nine seconds.

### 1.2 The seams this plan builds on

1. **The cut lines are already a separate step.** `CpuBackend__PrepareSample` reads the model in a few tens of
   milliseconds. `CpuBackend__PrepareIntersections` finds the cut lines once per lantern and caches them with the staged
   model, because they are the same in every view (the EdgeExtractor header sets out why).
2. **The preview already skips them.** `PreviewPass` calls `Pipeline__GetLantern(..., wantIntersections)` with
   `false`, which is how the faint picture appears in about 0.1 s.
3. **Clipping works edge by edge.** `CpuBackend__ProjectView` joins the hard edges and silhouettes to the cut lines
   (`Concat`) and clips them in one call. The WorkerPool header records why that is a choice, not a need: "No edge
   consults another". So clipping the cut lines on their own later, and adding them, gives the same drawing.
   `DiffHarness` already compares two drawings as multisets at 0.001 mm, with the total drawn length alongside, which
   is how that is proved.
4. **The workers already exist and stay alive** between renders (`WorkerPool`, up to `MaxWorkers` 8, one core left
   free). The clip chain (`ClipWorker` then `ClipKernel`) imports nothing that reaches three.js.
5. **The vendored cut-line routine is small, but it cannot go into a worker as it stands.** three-edge-projection's
   `generateIntersectionEdges` is 83 lines: three-mesh-bvh's `bvhcast` between two trees, two filters (triangles that
   share an edge, faces that are near parallel) and `ExtendedTriangle.intersectsTriangle`. It imports `three` and
   three-mesh-bvh by bare name, and import maps do not reach module workers (rule 4 of the skill's codebase note).
6. **The three-mesh-bvh trees exist only for the cut lines.** `ModelStage__PrimeBoundsTrees` builds one per geometry
   at leaf size 1. Its header records that nothing else reads them apart from the legacy generator.
7. **Progress is already reported, but only to buttons.** `RenderAll(onProgress)` reports
   `{ Index, Total, ViewKey, ViewLabel, Phase }`, but the automatic renders pass no callback. v0.10.4 added the working
   event (`vghlantern-projectededges-working`) that the pause chip listens to.
8. **Every main-thread slice uses one number:** `YieldEveryMs` 64, so four frames are lost per slice while you orbit.
9. **The hosts redraw on every solve.** These three hosts redraw on every `geometrySolved`, with no frame coalescing,
   no visibility check and no in-flight guard:
   - the Lantern Editor's 2D host (`ViewportHost2d__Redraw`);
   - its 3D panel (`ViewportHost3d__Redraw`);
   - the 3D View (`Viewport3d__Layout__Redraw`).

   The Drawing Editor (`SheetManager__QueueRedraw`), the Specification and Preview and Send already skip their work
   when hidden.
10. **The explicit route is one function.** The toolbar, Alt+Shift+R, the two callers in `Init` and the PDF exporter
    all go through `ForceRender` to `Pipeline__EnsureRendered`. Storage reads only the result cache
    (`Pipeline__ExportForProject`), and the store refuses a block over its caps rather than cutting it short.

### 1.3 Constraints I will respect

- **One geometry brain.** The drawings stay projected from the one staged model, and nothing draws a second
  interpretation of the lantern.
- **The finished drawing does not change.** Stage 2 plus stage 3 must equal today's single pass in `DiffHarness`, in
  all three views of every test lantern: no differences at 0.001 mm, and the total length matching to nine figures.
- **Nothing leaves the app half drawn.**
  - `EnsureRendered` always finishes all three stages, and so does everything that goes through it: the PDF pack,
    Preview and Send and every button.
  - Only complete linework is ever stored on a lantern or saved.
- **The v0.10.2 rules stand:**
  - a request queues behind the render in progress and is never dropped;
  - a render is cancelled only when nothing wants it;
  - the abort reaches the cut-line pass;
  - ForceRender joins a render that is already under way.
- **The v0.10.4 pause stands.** While paused, stages 2 and 3 are held and stage 1 (the 3D) stays live.
- **Rule 4.** The worker chain stays free of three.js, and the vendored files are not edited. The main-thread vendored
  path stays, both as the fallback and as the reference the new path is checked against. The legacy and WebGPU
  backends keep the single pass.
- **House rules:**
  - JSON trumps JS: every budget, threshold, worker count and word goes in config, with a note;
  - colours as tokens, and the house style throughout;
  - no new dependency and no localStorage;
  - the dormant full-screen overlay, and `Realtime` false, still work.
- **Versions in 0.0.1 steps,** one release per build (section 6). The staged geometry does not change, so
  `MODEL_BUILD_TOKEN` stays as it is.
- **Testing** runs on the agent testing server and in headless Edge, never on your 8031.

---

## 2. Decisions

1. **Option C, the full three-stage renderer** (Adam, 26-Nov-2026: "Plan option C"), built in stages that each leave
   the app running. Option B (the cut lines off the main thread) is inside it as Build 2.
2. **Still open, with my recommendations (section 9):**
   - when stages 2 and 3 start;
   - when linework is stored;
   - whether the sheet shows linework before its cut lines arrive.

---

## 3. The Three Stages

| Stage | Draws | Starts | Main thread | Workers | Stopped by |
|---|---|---|---|---|---|
| 1. Critical | The solve, the 3D on screen, the Env2d drawing (skeleton, bars, dimensions), the warnings | The next frame after an edit, latest shape only | What one redraw needs, but at most one per surface per frame and never two in flight | None | A newer edit replaces a redraw that has not started |
| 2. Soon | The faint preview (as today), then the exact linework without cut lines: the view on screen first, then the other two | 250 ms after the last edit (today 160) | Slices of 10 ms, with a frame given back between each | The clip pool, up to 8 | Any edit, at the next slice |
| 3. Passive | The cut lines; each view's cut lines clipped and added; then the linework stored | When stage 2 has finished and there has been no input for 1 s | Idle time only, a few ms at a go (handing work out and painting) | Their own pool, up to 4 | An edit cancels it; other input (orbit, pan, hover) only delays its painting |

Explicit renders (every button, the PDF, Preview and Send) run stages 2 and 3 back to back, with no idle wait, all
eight workers and today's 64 ms slices.

What you see after an edit:
1. The 3D and the editor's drawing (bars and dimensions) follow the slider, one redraw per frame.
2. About a quarter of a second after you stop, the faint preview appears. The exact lines of the view on screen follow
   about half a second later (target), then the other two views.
3. About a second after you stop touching anything, the cut lines arrive view by view (target: 2 to 3 s for all of
   them on the office PC), and the linework is stored.
4. Throughout, a slim strip across the top of each 2D pane says what is happening.

The targets are today's numbers divided across the workers. Each build measures them, and its DEVLOG entry reports
what it actually achieved.

---

## 4. Feature Design

### 4.1 Stage 1: one redraw per frame, only where it shows (Build 1)

- **A small frame coalescer,** `03__AppUtils\VghLantern__AppUtils__FrameCoalescer__.js` (a classic script). However
  many times a surface asks to redraw within a frame, it redraws once, on the next animation frame, with the latest
  shape. A request made while an async redraw is running gets one more redraw when it finishes. The three hosts in
  1.2 item 9 use it, in the same pattern as the coalescing the control panel and the sheet already do.
- **Hidden surfaces skip.** A host whose mode is not current (`ModeManager__GetCurrentMode`), or whose panel has no
  size, marks itself dirty and redraws once when shown. The 3D View stays alive between visits (`DisposeOnModeExit`
  false), but it no longer rebuilds while hidden.
- **The pause keeps working:** a coalesced redraw while paused still draws the snapshot.
- **The toolbar button** works out `Pipeline__Status()` once per update, not twice per button.
- **No drawing or 3D output changes:** the same redraws happen, just fewer of them.

### 4.2 The cut lines in the workers (Build 2, option B)

- **A new import-free kernel,** `VghLantern__ProjectedEdges__IntersectKernel__.mjs`. It is a line-for-line port of what
  the vendored pass calls, in the same arithmetic order: the same Float32 positions and double-precision transforms,
  and the same filters. The port covers:
  - the dual-tree descent of `bvhcast`, over this module's own `FlatBvh`;
  - `ExtendedTriangle.intersectsTriangle` from three-mesh-bvh 0.9.9;
  - `isLineTriangleEdge` and the two filters.

  Its header records that it is a port, of which versions, and why.
- **A new worker,** `VghLantern__ProjectedEdges__IntersectWorker__.mjs`, which imports only the kernel and `FlatBvh`.
  `WorkerPool` gets a second kind of job:
  - the pairs are grouped so that each worker needs only the geometries its pairs touch;
  - each geometry goes to a worker once per staged model;
  - the shards are dealt out as the clip's already are;
  - the results are stitched back together in pair order.

  The copying cost is measured and reported.
- **`EdgeExtractor__ExtractIntersectionEdges` keeps its job and its signature.** It still tests the boxes, still reuses
  the self-intersections per geometry, and still places the lines with the mesh transforms; only the triangle work
  moves. When the workers cannot start, or `Performance.IntersectionsInWorkers` is false, it runs the vendored routine
  on the main thread exactly as it does now.
- **`ModelStage__PrimeBoundsTrees` is skipped** for the CPU backend when the worker path is on, since nothing would
  read the trees. The legacy and WebGPU backends keep it.
- **The gate before it ships:** the worker path is compared with the vendored path in `DiffHarness`, both the cut
  lines and the finished drawings, with no differences allowed.
- **Expected result:** the 9.2 s pass leaves the main thread. Spread over eight workers, its elapsed time falls towards
  that of the longest single pair (about 1.3 s). The drawing still arrives in one go until Build 3.

### 4.3 The pipeline in three stages (Build 3)

- **`Pipeline__RenderAll` becomes the stage driver:**
  1. the preview pass;
  2. stage 2 for every view (`ProjectView` without the cut lines);
  3. stage 3: the cut lines, then each view's cut lines clipped against the same occluders and added.
- **Two caches.** The result cache holds only complete linework, as it does now: it is all that `Status()`, the
  exports and storage ever read. A new partial cache holds stage-2 linework, which is painted while the strip says the
  cut lines are still to come. Each view's occluders are kept from stage 2 to stage 3, so the cut lines are clipped
  against exactly the same data as the rest of the view's lines. They are released when the view is complete.
- **A small idle watcher,** `VghLantern__ProjectedEdges__IdleWatch__.mjs`. Passive listeners note the time of the last
  pointer, key and wheel input. Stage 3's main-thread steps run in `requestIdleCallback`, once input has been quiet for
  `Stage3.IdleAfterMs`, with a timer as the fallback where that callback is missing.
- **Cancellation keeps the v0.10.2 rules, stage by stage.** An edit cancels a stage 2 or 3 that is working on an older
  shape, at its next slice. A request for the same shape joins the render under way.
- **The working event's detail gains** `Stage`, `Index`, `Total`, `ViewKey`, `ViewLabel` and `Phase`, plus `PairsDone`
  and `PairsTotal` in stage 3, so the chip and the strip listen to the same event. `onProgress` callbacks keep working.
- **Per-stage budgets** go in a new `VghLantern__ProjectedEdges__Config__Stages` block, each with a note.
  `RealtimeDebounceMs` keeps its key and becomes stage 2's start time.

  | Key | Starting value |
  |---|---|
  | `Stage2.SliceMs` | 10 |
  | `Stage2.MaxWorkers` | 8 |
  | `Stage3.IdleAfterMs` | 1000 |
  | `Stage3.IdleSliceMs` | 4 |
  | `Stage3.MaxWorkers` | 4 |
  | `Explicit.SliceMs` | 64 |
  | `Explicit.MaxWorkers` | 8 |
- **The lantern's cache key is worked out once per edit.** `StateManager__UpdateCurrentLantern` bumps a revision
  counter, and a debug check compares the remembered key with a fresh one.
- **`RestoreStored` offers a project's stored block once per shape,** which ends the console line on every slider step.

### 4.4 The Drawing strip (Build 4)

- **A slim strip across the top of each 2D pane** (the Lantern Editor's two panes and the sheet's frames), not the old
  full-screen overlay. It is a 2 px bar with a few words, such as "Drawing front elevation, 1 of 3" or "Adding cut
  lines, 120 of 245". It fades out once everything is up to date, and it never blocks a click.
- **A new module,** `VghLantern__ProjectedEdges__ProgressStrip__.mjs`, with its rules in the module's stylesheet, its
  words in `Config__Progress` beside the overlay's, and its colours as tokens.
- **The chip stays as it is.** The strip gives the detail behind its Busy sweep.
- **The mock-up comes to you for an OK** while Builds 2 and 3 are being made, so that Build 4 starts from a look you
  have approved.

### 4.5 Storing and timing (Build 5, the only build that changes an existing output)

- **Linework is stored on the lantern only when it is complete.** If you agree (section 9), it is stored only when you
  leave the Lantern Editor, save or export, not after every automatic render. Autosaves of slider edits then stop
  carrying up to 900 KB a lantern.
- **The start times for stages 2 and 3** that you choose (section 9).
- **The stale Persistence note** in the projection config is corrected: it still says autosave goes through
  localStorage.

---

## 5. Work List

New files, all in `02__Src__AppModules`:

| Build | File |
|---|---|
| 1 | `03__AppUtils\VghLantern__AppUtils__FrameCoalescer__.js` |
| 2 | `27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__IntersectKernel__.mjs` |
| 2 | `27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__IntersectWorker__.mjs` |
| 3 | `27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__IdleWatch__.mjs` |
| 4 | `27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__ProgressStrip__.mjs` |

Modified files, by build:

| Build | Files |
|---|---|
| 1 | `LanternEditor__ViewportHost__2d__.js`, `LanternEditor__ViewportHost__3d__.js`, `Viewport3d__Layout__.js`, `ProjectedEdges__ToolbarButton__.mjs`, `index.html` (one script tag) |
| 2 | `EdgeExtractor`, `CpuBackend`, `WorkerPool`, `FlatBvh` (leaf-size-1 trees over local triangles), `DiffHarness` (a cut-line comparison), `Bootstrap` (the debug entry), the projection config |
| 3 | `Pipeline`, `Projector`, `CpuBackend`, `Bootstrap`, `AppCore__StateManager` (the revision counter), the projection config, and the chip's listener in `ViewportHost__2d__.js` (it reads the new detail; its behaviour does not change) |
| 4 | The 2D hosts and the sheet's frames (the strip's mount point), the projection stylesheet, the projection config |
| 5 | `Pipeline` (when linework is stored), the Lantern Editor layout (the hook for leaving the editor), the projection config |
| Every build | The main config's `AppVersion`, `VGHLANTERN_SW_VERSION`, the DEVLOG, the touched files' DEVELOPMENT LOG lines, and the README where behaviour changes |

Not changed: the geometry, `MODEL_BUILD_TOKEN`, the takeoff, the PDF layout, the SketchUp payload and the vendored
libraries.

---

## 6. Build Order (Each Build Leaves the App Running)

| Build | Version | What | Size, and who builds it | Proof |
|---|---|---|---|---|
| 1 | v0.10.5 | Stage 1: coalesced redraws, hidden surfaces skip, `Status()` once | Small: a code WORKER at `high` | The timing run before and after; the v0.10.4 pause checks again |
| 2 | v0.10.6 | The cut lines in the workers (option B) | Large and exacting: a code WORKER at `max` | `DiffHarness`, worker path against vendored path, on every test lantern; the timing run before and after |
| 3 | v0.10.7 | The three stages: partial cache, idle watcher, per-stage budgets, events | Large: a code WORKER at `max` | Stage 2 plus stage 3 against today's single pass; the four v0.10.2 guarantees and the pause checks re-run; `EnsureRendered` never returns half a drawing |
| 4 | v0.10.8 | The Drawing strip | Medium: a mock-up, then the build, by a code WORKER at `high` | Your OK on the mock-up; the strip watched through a full edit and an explicit render |
| 5 | v0.10.9 | Storing and timing | Small: a code WORKER at `high` | Autosave sizes before and after; a project reopened, with its drawings restored |

- Builds 1 and 2 touch different files, so they can run side by side. Builds 3, 4 and 5 follow in order, because
  Build 3 rebuilds the pipeline that Build 2 feeds.
- If Builds 1 and 2 land out of order, the version numbers go to whichever lands first.
- A VALIDATOR (Sonnet, medium) runs from the first build. It checks:
  - the Diff gate;
  - the house style;
  - the version steps;
  - the v0.10.2 and v0.10.4 rules, read back in the code.

---

## 7. How Each Build Is Checked

1. `node --check` on every changed script, every changed JSON parsed, and the testing server smoke clean.
2. **The same timing run every time,** in headless Edge on the agent testing server, on the Kitchen Lantern:
   - ten Width steps of 10 mm, 60 ms apart, with the long tasks recorded;
   - then the projection, timed to the end.

   It is a small script beside the skill's testing server script, so every build reports the same table as section
   2.4 of the report.
3. **The drawing stays the same.** `DiffHarness` is run on all three views of each of these:
   - the demo job's three lanterns;
   - the Kitchen Lantern;
   - a pyramid;
   - the lantern with the most finials, hip end treatments and apex cowls.
4. Only headless numeric checks: no browser self-testing loops beyond the timing run. You then try each build on your
   8031 from a short "try this" list.

---

## 8. Not in This Plan

- **A cheaper 3D rebuild.** After Build 1, the editor's 3D panel still rebuilds the whole model, at most once per frame
  window, during a drag (103 to 179 ms each). Rebuilding only what an edit changed needs a plan of its own.
- **One model build per solve,** with the projection reusing the 3D panel's meshes. The staged model is re-parented,
  and the BVH build reorders its geometry's index, so sharing it with the live viewport needs its own care.
- Staging the legacy and WebGPU backends.
- Shared memory between the workers. It needs cross-origin isolation headers on the shared Vale server, and those
  would reach every app.
- Timings in Firefox and Safari.

---

## 9. Questions

1. Do you approve this plan and the five builds in section 6?
2. Stage 2 starts 250 ms after the last edit (today 160 ms), and stage 3 after 1 s with no input. Keep those starting
   numbers? Both are in config, so you can change them at any time.
3. Should linework be stored only when it is complete, and only when you leave the Lantern Editor, save or export,
   rather than after every automatic render? Recommended: yes. The consequence: a project closed straight from the
   editor redraws its lines when it is reopened (about 2 to 3 s once Build 2 is in), instead of restoring them.
4. Should the Drawing Editor's sheet show the exact lines before their cut lines arrive, with the strip saying so?
   Recommended: yes, on screen only. Nothing is exported or stored half drawn.

Approve this and I will build it in the five builds in section 6.
