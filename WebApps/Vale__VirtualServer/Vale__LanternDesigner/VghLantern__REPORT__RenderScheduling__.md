# Vale Lantern Designer - How the Drawings and the 3D Get Made (Loading and Render Scheduling)

Report for Adam's review, 26-Nov-2026, written alongside v0.10.4 (the drawing pause toggle). It is not a plan yet:
it is what the code does on every edit, what each part costs, and the options for a staged renderer, so that a plan
can be written once you have chosen.

Adam: "Redrawing can be painfull when using the configurator so add a toggle to pause the drawings regernation ...
even with the debounce the drawings are slow to process and hold up the viewing and inspecting and additional
parameter tweaks uncessarily ... a 2 or even 3 stage prohgressivce renderer might be preferable and a clear "Drawing"
and loading bar overlay over them or something and capping max resrouce allocation per stage rendering the critical
items first, then 2 gives more resources back and 3 finishes none critical items almost passibely, this is more a
idea though not an instruction take a deep look first and implement the pause play button first".

---

## 1. The Short Version

1. **One edit does a lot of work at once, on the main thread, before anything is debounced.** Every slider step
   (`LiveUpdateWhileDragging` is on) solves the lantern, then the Lantern Editor redraws both 2D panes from scratch
   and rebuilds the whole 3D model. Neither host waits for the next frame or checks whether a rebuild is already
   running, so a drag queues rebuilds as fast as the pointer moves. Measured today: about 146 ms of main-thread work
   per slider step live and 91 ms paused; the 3D rebuild alone is 100 to 180 ms of it.
2. **The 3D model is built up to three times for one edit:** the editor's 3D panel, the full-screen 3D View (kept
   alive after the first visit, and rebuilt even while hidden), and the projection's own off-screen copy.
3. **The projection then runs 160 ms after the last change** and is the long stall. Measured today in Edge, about
   90 % of it is the intersection pass (the lines where solids cut each other): 9.2 s of a 10.8 s projection, on the
   main thread, in pieces that cannot be interrupted (the longest 1.29 s). It has nearly doubled since October (4.9 s
   for about 100,000 cut lines; 146,549 from 245 mesh pairs today), as v0.10.3 added the hip end treatments and the
   apex cowls, while the clip in the workers takes only about 0.35 s a view. The 160 ms debounce means any pause in
   editing longer than a sixth of a second starts it, and the next tweak lands in the middle of it.
4. **The drawings are already rendered in two passes,** a quick raster preview of every view and then the exact
   linework, the view on screen first. What is missing is a stage that puts the cheap exact lines up first and leaves
   the expensive cut lines for idle time, plus per-stage limits on how much of the main thread each may take.
5. **v0.10.4's pause** removes the 2D share of the per-edit work and stops every automatic projection while it is on;
   the 3D keeps updating. It is the stop-gap. The biggest permanent wins are listed in section 6: coalescing the
   2D and 3D redraws to one per frame, skipping hidden surfaces, and taking the intersection pass off the main thread.

---

## 2. What Happens on One Edit (the Trace)

### 2.1 The single solve

- A slider `input` event goes to `ControlPanel__CommitValue`, which writes the value INTO the live lantern object
  (`ControlDescriptors__WriteValue`) and calls `StateManager__UpdateCurrentLantern(lantern)` with that same object.
  A typed dimension on a drawing does the same through `Env2d__DimensionEditor__Commit` and the `ConstraintResolver`.
- `lanternUpdated` reaches `Init`, the only place the solver runs: `SkeletonSolver__Solve` then
  `GlazeBarLayout__Layout`, both synchronous, published with `SetSolvedGeometry` as one `geometrySolved` event.
- `lanternUpdated` also schedules the autosave (`AutosaveDebounceMs` 1200, the whole project to the API) and refreshes
  the slider values in place.

### 2.2 The fan-out: seven listeners on one event

| Listener | What it does on every solve | Skips when hidden? | Debounced? |
|---|---|---|---|
| Lantern Editor layout | Re-renders the lantern tab bar and the warnings strip | No | No |
| Lantern Editor 2D host | `Env2d__RenderPipeline__Render` for each pane: the whole SVG rebuilt (skeleton, bars, dimensions, overlay, view label, dimension bindings) | No | No |
| ProjectedEdges (wraps every Env2d render) | Per pane: records the lantern, tries stored linework, repaints from cache, schedules the realtime projection; then the toolbar button re-reads `Status()` | No | Its projection is (160 ms) |
| Lantern Editor 3D panel | `Env3d__RenderPipeline__Render`: clears and rebuilds every mesh (glazing panels, base frame, joinery, skeleton, glaze bars, ridge, hips, apex cowls, blocks, end caps, GLB components, setting out) | No | No |
| 3D View (full screen) | The same rebuild on its own surface, kept alive between visits (`DisposeOnModeExit: false`) | No | No |
| Drawing Editor sheet | Queues a sheet rebuild | Yes | Yes (180 ms) |
| Specification, Preview and Send | Re-render | Yes | No |

The Drawing Editor, the Specification and Preview and Send already do the right thing: they skip the work when not on
screen. The Lantern Editor's hosts and the 3D View do not, so an edit made on the drawing sheet also redraws the
editor's two hidden 2D panes, its hidden 3D panel and the hidden 3D View.

### 2.3 The projection, 160 ms later

`ProjectedEdges__Pipeline__ScheduleAuto` waits until the shape has been still for `RealtimeDebounceMs` (160), then
`RenderAll`:

1. **Stage the model:** `ModelStage__Build` calls the same Env3d builders again into an off-screen group (the second
   or third build of this edit), then primes three-mesh-bvh trees.
2. **Pass one, the preview:** a GPU raster of every view (about 0.1 s in all), shown faint.
3. **Pass two, the exact linework,** view by view with the view on screen first: the lantern-level preparation
   (flattened vertices, candidate edges, and the intersection pass) and then each view's clip in the worker pool.
   Each view is painted as it lands.
4. **Store:** the linework is written onto the lantern (`Lantern__ProjectedLinework__Data`, capped at 25,000 segments
   a view and 900 KB) and the project is marked dirty, so the next autosave sends it.

Every new request queues behind the render in progress, an edit cancels a render that is no longer wanted, and the
cancel is seen at the next slice (`YieldEveryMs` 64) or between two mesh pairs of the intersection pass (the v0.10.2
"never lose a request" rules).

### 2.4 Where the time goes

Measured 28-Oct-2026 (office PC, headless Edge, three-lantern demo job; note 12 of the skill):

| Step | Time |
|---|---|
| Intersection pass (about 270 mesh pairs, about 100,000 cut lines) | About 4.9 s per lantern, two thirds of a render |
| The single worst pair (the 22,848-triangle trim mesh against the structural members and the lead, finding no cut line) | 0.8 s, uninterruptible |
| Clip pass and three views | About 0.5 s |
| Preview pass | About 0.1 s |
| The same render at four times slower CPU | About 30 s, longest single task about 5 s |

Measured today, 26-Nov-2026, on v0.10.4: the agent testing server (port 8041, sandbox job `3010__WalkersPalace`,
Kitchen Lantern 6000 x 3000 at 22.5 degrees, both 2D panes and the editor's 3D panel open), in the built-in browser
pane (Chromium); the Edge figures below agree closely. A slider run was ten `input` events on Width, +10 mm
each, 60 ms apart (the path a drag takes); main-thread time is the total of long tasks (over 50 ms) from a
`PerformanceObserver`.

| Step | Live | Paused |
|---|---|---|
| Main thread per slider step | About 146 ms | About 91 ms |
| Env2d redraws per step | 2 (one per pane), about 3.5 ms each | 0 |
| The editor 3D panel's rebuild per step (timed directly) | 103 to 179 ms | The same: the pause leaves the 3D alone |
| Projection after the run | One run of 10.65 s: 51 long tasks totalling 10.5 s, the largest 1.21 s | None |
| Play after a paused run | | One run of 10.8 s, the largest task 1.39 s |

What the numbers say:
1. **The 3D rebuild is the largest cost of each step** (about 100 to 180 ms), and it runs on every input event.
   With the pause on, it is most of what is left.
2. **The 2D share of a step is about 55 ms**, of which the two Env2d renders account for only about 7 ms. The rest is
   most likely the work around them (the projection hook, the toolbar button's status checks with their forced
   layouts, the dimension bindings); a profile would confirm the split.
3. **The projection is the long stall:** about 10.5 s of main-thread work after a short run of edits, in tasks of up
   to 1.2 to 1.4 s. In the built-in pane the clip workers failed to load ("An unknown error occurred when fetching the
   script"), which is a quirk of the pane, not of the app: real Edge loads all eight. The Edge run below shows the
   time is the intersection pass anyway.

The same ten-step run in headless Edge (Playwright, `channel: msedge`, port 8041, live; the PC reports 32 hardware
threads):

| Step | Time |
|---|---|
| Main thread during the 1.21 s of slider edits | 1.15 s blocked (95 %) |
| The projection after the run, start to end | 10.80 s |
| Main-thread long tasks after the run | 46 tasks, 10.25 s in all, the largest 1.29 s |
| The intersection pass (main thread, once per lantern) | 9.2 s: 146,549 cut lines from 245 mesh pairs |
| The clip per view in the eight workers | Front 344 ms, Plan 326 ms, Side 371 ms |

So about 90 % of a projection is one main-thread step, and its cost has nearly doubled since October (4.9 s for
about 100,000 cut lines then) as the hip end treatments and the apex cowls have added triangles.

### 2.5 One edit as a diagram

```mermaid
flowchart TD
    A[Slider input event] --> B[CommitValue writes into the live lantern]
    B --> C[lanternUpdated]
    C --> D[Init: SkeletonSolver + GlazeBarLayout, synchronous]
    C --> E[Autosave, 1200 ms debounce]
    D --> F[geometrySolved]
    F --> G[Editor tab bar and warnings]
    F --> H[Editor 2D host: Env2d render x 2 panes]
    F --> I[Editor 3D panel: full model rebuild]
    F --> J[3D View: full model rebuild, even hidden]
    F --> K[Sheet, Spec, Preview: only if on screen]
    H --> L[ProjectedEdges Sync per pane]
    L --> M{Linework in cache?}
    M -- yes --> N[Paint from cache]
    M -- no --> O[ScheduleAuto, 160 ms]
    O --> P[RenderAll]
    P --> Q[ModelStage: another full model build + BVH]
    Q --> R[Pass 1: raster preview of each view]
    R --> S[Pass 2: intersection pass on the main thread, then clip per view in workers]
    S --> T[Store linework on the lantern, mark dirty]
```

---

## 3. Why It Feels Sticky

1. **Per-input rebuilds with no frame coalescing.** A drag fires an input event per pointer move. Each one solves and
   starts two SVG rebuilds and one or two full 3D rebuilds. Nothing collapses them to "the latest shape, once per
   frame", and `Env3d__RenderPipeline__Render` has no in-flight guard (note 11 says "do not fire overlapping renders on
   one surface", and both 3D hosts do exactly that on fast edits).
2. **Hidden work.** The Lantern Editor's hosts and the kept-alive 3D View redraw on every solve wherever you are.
3. **The model is built up to three times per edit** (2.2 and 2.3). Placed components already share their geometry
   through the session cache; the swept members, the glass panels and the lead are rebuilt each time.
4. **The projection lands in the middle of the next tweak.** 160 ms of stillness starts it: the stage build and the
   BVH priming first, then the intersection pass holds the thread for about 9 s in pieces of up to about 1.3 s. The
   3D orbit, the sliders and the next edit wait for each piece.
5. **Smaller costs on every 2D redraw:** the toolbar button computes `Pipeline__Status()` twice per button (once in
   `ApplyState`, again in `ResolveState`), and each `Status()` serialises the lantern for every pane and measures every
   pane's bounding box, which forces a layout straight after an SVG rebuild. The lantern's whole JSON is serialised
   several more times per edit for cache keys. Each is small; together they are the likely bulk of the 48 ms or so
   of 2D work per step that the Env2d renders themselves do not account for (section 2.4).
6. **The autosave carries the linework.** After every automatic render the linework block (up to 900 KB a lantern) is
   written onto the lantern and the project marked dirty, so the next autosave after an edit-pause cycle sends it with
   the whole project.

---

## 4. What v0.10.4 Does About It (the Pause Toggle)

### 4.1 The control

A small chip at the right-hand end of the upper 2D view-tab strip (where you ringed it), drawn as an animated SVG
(`01__AppAssets__VghLantern\07__UiIcons__ViewportControls\Icon__DrawingRegen__PausePlay__.svg`) in three states:

| State | Means | Looks |
|---|---|---|
| Live | Drawings regenerate as you edit | Vale blue pause bars on a faint grey chip |
| Busy | Live, and the drawings are regenerating now | The same, with a slow arc sweeping round (1.4 s a turn) |
| Paused | Regeneration paused, drawings frozen | The bars morph into a white play triangle (0.32 s) on a muted red chip (`#ad5a5a`, white on it 4.79:1) |

### 4.2 The rules it follows

1. **Paused freezes the editor's 2D panes on a snapshot** of the lantern as it was when you paused (a deep copy,
   because edits write into the live lantern). Both panes keep showing that snapshot, so view tabs, Split 2D and a
   remount still draw, and the two panes always agree.
2. **Automatic projection is held** by a per-reason hold in ProjectedEdges. Explicit renders still work (Render Lines,
   the Drawing Editor button, Alt+Shift+R, the Preview and Send gate). A render in progress that the realtime loop
   started is cancelled the moment you pause.
3. **The 3D, the controls and the warnings stay live.** Only the 2D share of each edit is removed.
4. **Play** redraws both panes from the live lantern and runs one projection; the chip shows Busy until it lands.
5. **Another lantern tab, a Duplicate or another project** draws that lantern once and stays paused: a drawing of one
   lantern under another's tab would be wrong, not merely stale.
6. **Leaving for a drawing mode resumes on its own.** The Drawing Editor, Specification, Client Doc and Preview and
   Send never see paused drawings; the 3D View keeps the pause, because it is for inspecting.
7. **Clicking a dimension on a paused drawing** shows a toast instead of opening the input: the drawing shows frozen
   numbers, and typing into it would change values you cannot see change.
8. **The pause is never saved.** Every page load starts live, so nobody opens a project to frozen drawings.

### 4.3 What it does not do

It does not make the 3D faster, and it does not shorten a projection once you press Play. Those are sections 5 and 6.

### 4.4 How it was checked

On the agent testing server (port 8041, sandbox data), never on your 8031:
1. `node --check` on every changed script, every changed JSON parsed (ASCII), and the testing server smoke clean
   (608 requests, no load failures, nothing that would not work on the server, all four sign-ins).
2. One scripted pass with the 2D renders counted, the new working event timed and long tasks recorded:
   - paused, ten width steps: no 2D render, no projection, the hold on, the 3D panel current with the last solve;
   - a view tab and Split 2D while paused: four redraws, all from the snapshot, no projection; the frozen front
     elevation read 6100 while the live lantern was 6200;
   - a real click on the depth dimension while paused: no input opened, the toast shown;
   - Play: one redraw per pane from the live lantern, exactly one projection, the chip live, then busy, then live; the
     front elevation then read 6200;
   - paused, then the Drawing Editor: resumed at once; paused, then the 3D View: still paused; back in the editor the
     rebuilt strip showed the chip paused; a lantern tab switch while paused drew the new lantern once and stayed
     paused.
3. The VALIDATOR's checks: the SVG contract, the house style, the 0.0.1 version steps, the untouched v0.10.3 lines,
   and the four v0.10.2 queue guarantees, read back in the code.

Not checked: the text label shown if the icon cannot be fetched (it says Pause or Play but does not turn red), and
Firefox or Safari (the SVG swaps to a plain triangle where CSS `d` is missing).

The clip worker in real Edge: the built-in pane could not load the eight clip worker scripts, so a headless Edge run
on the same server settled it. All eight loaded (200), the clipping ran in the workers, and the numbers are in
section 2.4.

---

## 5. Options for a Staged (Progressive) Renderer

### 5.1 What exists already

The projection is already two-pass (2.3): a raster preview of every view in about 0.1 s, then the exact linework with
the visible view first. The dormant `ProgressOverlay` (full screen, kept for a rollback) still works but blocks the
page. `RenderAll(onProgress)` already reports `{ Index, Total, ViewKey, Phase }`, but the automatic renders pass no
callback, so nothing on screen hears it.

### 5.2 Three stages mapped onto the code

| Stage | What | When it starts | Budget | Stopped by |
|---|---|---|---|---|
| 1. Critical | The solve, the 3D model on screen, the Env2d SVG (skeleton, bars, dimensions) | The next animation frame after an edit, once per frame, latest shape only | Owns the main thread, aims under 16 ms a frame | A newer edit replaces it before it starts |
| 2. Soon | The view on screen: exact linework from hard edges and silhouettes only (no cut lines); then the other two views | After a short settle (the 160 ms debounce, or 250 ms) | At most one short slice per frame on the main thread (about 8 to 12 ms); the clip in workers | Any edit, at the next slice |
| 3. Passive | The intersection lines (the expensive pass), added to each view as they finish; then storing the linework | Only when the user is idle (no input for about 1 s), in `requestIdleCallback` slices of a few ms, or in a worker | Idle time only, one or two workers | Any input, at once |

The enabler is splitting the intersection lines out of the exact pass. The preview pass already asks `GetLantern` for
a lantern without them, so the prepared data can exist without the cut lines; what is new is projecting and painting
that set as a finished stage, then projecting the cut lines alone (they still need hidden-line clipping against the
occluders) and adding them.

### 5.3 The "Drawing" indicator

A slim strip across the top of each 2D pane, not the old full-screen overlay: a thin progress bar and a few words
("Drawing plan, 1 of 3, cut lines"), fed by the same progress the pipeline already reports, published through the new
working event v0.10.4 added for the chip. The chip's Busy sweep is the first, smallest piece of it.

### 5.4 Resource caps per stage

Today one number, `YieldEveryMs` 64, sets every main-thread slice: four frames lost per slice while the 3D is being
orbited. Per-stage budgets (Stage 1 unlimited but once per frame; Stage 2 about 10 ms a frame; Stage 3 idle time
only) and a per-stage worker count (`MaxWorkers` today takes up to 8) are your "capping max resource allocation per
stage". All of it is config, beside the existing Performance block.

### 5.5 Options, with their consequences

| Option | What | Effort | Consequence |
|---|---|---|---|
| A. Quick wins only | Section 6 items 1, 2 and 6 | Small (a day) | Dragging becomes smooth; the projection stall after an edit stays |
| B. Quick wins plus the intersection pass off the main thread | A, plus section 6 item 3 | Medium | The stall moves off the main thread: the 3D and the sliders stay responsive while the cut lines are found. The drawings take as long as now to complete |
| C. The full three-stage renderer | B, plus 5.2 and 5.3 | Large, in stages that each leave the app running | Exact linework without cut lines in well under a second, the cut lines arriving quietly while you work, an honest progress strip |

My recommendation is **B, then C's stages one at a time**: B removes the stickiness at its root and every later stage
builds on it.

---

## 6. Quick Wins Outside the Staged Renderer (Ranked)

1. **Coalesce the 2D and 3D host redraws to one per animation frame, latest shape wins, with an in-flight guard per
   surface** (the 2D host, the 3D panel host and the 3D View layout). The control panel's own redraw and the sheet
   already do this kind of coalescing.
2. **Skip hidden surfaces:** the Lantern Editor's hosts and the kept-alive 3D View mark themselves dirty when not on
   screen and redraw once when shown, as the sheet, the Specification and Preview and Send already do.
3. **Cheaper or off-thread intersection pass (the biggest single cost: 9.2 s of a 10.8 s projection today):** a
   broad-phase box test per mesh pair before the exact cast (in October the worst pair, 0.8 s, found no cut line at
   all), tighter boxes per part, or the pass moved into the existing worker pool on the typed-array `FlatBvh` the
   clip kernel already uses (three-mesh-bvh cannot be imported in a module worker; rule 4 of note 04). With 32
   hardware threads on the office PC and the clip already taking only about 0.35 s a view in workers, splitting the
   245 pairs across the pool is the obvious home for it. Verify any change with
   `VghLantern__ProjectedEdges__Debug.Diff('cpu', 'legacy')`.
4. **Build the model once per solve** and let the projection stage reuse the 3D panel's geometry instead of building
   its own copy.
5. **Store the linework when leaving the Lantern Editor or on an explicit save,** not after every automatic render, so
   autosaves of slider edits stop re-sending up to 900 KB a lantern.
6. **Compute `Status()` once per sync** and memoise the lantern's cache key per edit (a revision counter bumped by
   `UpdateCurrentLantern` makes it free).
7. **A longer or adaptive realtime debounce** (160 ms is shorter than most people's pause between two slider nudges).
   The pause toggle covers the worst of it today.

---

## 7. Stale Notes and Small Defects Found on the Way

1. `Na__ProjectedEdges__Config.json`, Persistence note: "Autosave puts the whole project through localStorage" is out
   of date; autosave posts to the API. The 900 KB cap still matters, because every autosave sends it.
2. The Viewport host header says the Drawing Editor serialises the editor's primary surface for the sheet
   (`ViewportHost2d__GetSurface`); nothing calls it now. Harmless, but it misleads.
3. Note 11's rule "there is no in-flight guard on async Render, so do not fire overlapping renders on one surface" is
   broken by both 3D hosts on fast edits (section 3, item 1). Worth a guard rather than a rule.
4. Every slider step logs "Stored linework belongs to an earlier shape of this lantern. Ignoring it." once: each
   edited shape is a new cache key, so `RestoreStored` offers the project's stored block again and it is refused
   again. Harmless, but a console line per step.
5. The built-in browser pane in Claude cannot load module workers from the testing server, so any projection timing
   taken there runs on the fallback path; measure in Edge (the skill's testing note now says so).

---

## 8. Decisions Needed

1. Which option in 5.5 to plan: A, B or C (my recommendation: B, then C in stages)?
2. Should the realtime debounce stay at 160 ms while the pause exists, or move to about 400 ms now?
3. Should the linework stay stored after every automatic render, or only on leaving the editor and on explicit saves?
