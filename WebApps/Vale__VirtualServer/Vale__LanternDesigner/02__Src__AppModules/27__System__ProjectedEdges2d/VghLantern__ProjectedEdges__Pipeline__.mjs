/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | PIPELINE
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__Pipeline__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - Pipeline
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Project on request, share the result, and paint it in
   CREATED    : 06-Aug-2026

   DESCRIPTION:
   - The single public entry point of the module.
   - NOTHING is projected until RenderAll is called, which happens when the user
     presses the toolbar button. A 2D render only ever repaints a result that has
     already been computed.

   ---------------------------------------------------------------------------

   WHY THIS IS ON DEMAND RATHER THAN AUTOMATIC

   It began as a necessity. The vendored library cost 7 to 11 seconds per view, with
   86 percent of that inside an edge clipping pass there was no way to reach, and
   several attempts to bring it down - caching bounds trees, driving the generator on
   our own time slice, welding the input to drawing resolution - between them bought
   little and one of them cost accuracy.

   That pass has since been rewritten, and the cost is a different order of
   magnitude. On-demand stays anyway, for a better reason than it started with: a
   projection is still real work on a real model, and a redraw that quietly started
   it would make panning a drawing expensive. The user settles the sheet layout,
   then asks for the linework once. Everything else in this file exists to make sure
   they only ever have to ask once.

   What DID change is what happens after they ask. A provisional picture of each
   view appears almost immediately - see RasterPreview - so the wait is spent
   looking at the right shape rather than at nothing.

   ---------------------------------------------------------------------------

   THE FOUR THINGS THIS FILE EXISTS TO GET RIGHT

     SHARING      Several surfaces can want the same view of the same lantern -
                  a sheet frame and the editor viewport. Results are cached by
                  lantern and view, so one render serves all of them.

     REUSE        The staged model is cached by lantern ALONE, separately from the
                  projected results, and so is everything derived from it that does
                  not depend on the view: the flattened vertex arrays, the per
                  geometry edge analysis, and the lines where solids cut through one
                  another. Rendering three views therefore reads the model once and
                  pays only for the three projections.

     SERIALISING  All projection work runs through one queue. The first reason is
                  a correctness bug rather than a preference: orienting a staged
                  model re-parents it, so two projections sharing a cached stage
                  would steal it from one another mid-run and silently project one
                  view through the other's basis. The second is that this work is
                  CPU bound on one thread. A render asked for while another runs
                  waits its turn; it is never refused (refusing it was the Drawing
                  Editor "hang" of 28-Oct-2026, see RenderAll).

     STALENESS    A projection that outlives its geometry is worse than none, because
                  it looks authoritative and is wrong. A render is keyed to the
                  lantern that produced it; change the lantern and the layer clears
                  itself and the button returns to offering a fresh render.
                  Since v0.10.7 the key, the skeleton, the bar set and the lantern
                  a render stages all come from ONE moment, captured at Sync (see
                  CaptureText). Reading the key from the live lantern drew the
                  previous shape under the new shape's key, and stored it.

   ---------------------------------------------------------------------------

   THE STAGED RENDER (v0.10.8)

   The plan's three stages (PLAN section 3), so an edit shows its new shape at once
   and the heaviest work waits until the user's hands are still. Stage 1 is not
   this module's: the solve, the 3D and the Env2d drawing, redrawn once a frame,
   which the pause never holds. For the cpu backend this module's render is the
   other two:

     STAGE 2   The raster preview of every view, as before (PreviewPass), then every
               view without its cut lines, the view on screen first, on the
               Config__Stages Stage2 numbers. Painted at once from the PARTIAL
               cache, and each view's occluders are kept for stage 3. A view whose
               cut lines are already known (a reused stage) completes here. The
               bounds tree prime stays where it was, in GetLantern before the sample.
     STAGE 3   The cut lines, found once per lantern through the worker search, then
               each view's cut lines clipped against its kept occluders and added to
               stage 2's segments. A passive render starts it only once input has
               been still for Stage3.IdleAfterMs, and waits for quiet again before
               each view's clip and before each view's paint; its main-thread steps
               run in idle callbacks. Other input only delays it; an edit cancels it.

   stage 2 followed by stage 3 is the single pass's array: in the same order when
   the clip runs inline, the same bits in another order when it runs in the pool
   (see CpuBackend). The legacy and webgpu backends keep the single pass.

   Two caches, and only one of them is the drawing:
     RESULT CACHE   complete linework only. Everything that reads the drawing -
                    Status, the toolbar, the exports, storage, restore - reads this.
     PARTIAL CACHE  stage 2's linework, read by PaintOne alone, and only for a view
                    with nothing in the result cache. It is painted in its own group
                    (SvgLayer PaintPartial), which Bootstrap lifts out of every
                    ToSvgMarkup, and a render's finally drops whatever it left.

   An explicit render (a button, the hotkey, the PDF, Preview and Send) runs stages
   2 and 3 back to back on the Explicit numbers, with no wait. A request from a
   person that finds a passive render already producing what it wants PROMOTES it
   (trap 1): the pace turns explicit, every wait ends, and the request waits for
   that render instead of for the user's hands. EnsureRendered never returns while
   any wanted view is partial.

   THE WORKING EVENT carries a detail (see Emit): IsWorking, IsAutomatic, Stage,
   IsWaiting, Phase, Index, Total, ViewKey, ViewLabel, PairsDone, PairsTotal,
   Reason, IsHeld and Outcome. The start and the end are sent at once, progress at
   most once a frame. A listener counting renders counts IsWorking turning true.

   ---------------------------------------------------------------------------

   PUBLIC API:
       Sync(surface, skeleton, barSet, lantern, didRender)   repaint from cache only
       RenderAll(onProgress, isAutomatic, reason)            the expensive step
       EnsureRendered(onProgress, reason)                    every wanted view complete
       Show() / Hide() / IsShown()                           visibility, no recompute
       Status()                                              what the button should say
       Detach(surface)                                       drop a disposed surface
       SetAutoRenderHeld(reasonKey, isHeld)                  hold the realtime loop (26-Nov-2026)
       IsAutoRenderHeld()                                    whether any reason holds it
       Cancel()                                              a person's stop, counted (v0.10.8);
                                                             an edit's is the private Supersede
       WorkingDetail()                                       a copy of the last WORKING detail
       IsExplicitRenderWorking()                             a render somebody asked for, or
                                                             one promoted, is running (v0.10.8)
       FlushStore(reason, options)                           store complete linework on the
                                                             project's lanterns (v0.10.10)
       StripStaleBlock(lantern)                              drop a stored block another shape
                                                             made, after an edit (v0.10.10)
       Debug                                                 console helpers, including
                                                             Diff(a, b) to hold one
                                                             backend against another,
                                                             KeyCheck(on) and Digest()

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   26-Nov-2026 - Version 0.10.4 - Per-reason hold on automatic renders
                 (SetAutoRenderHeld), the WORKING start/end event, the cheap
                 IsRenderWorking flag, and StoreOnLantern writing only into the
                 open project's own lanterns. For the Lantern Editor's pause
                 toggle; the four v0.10.2 queue guarantees are unchanged.
   04-Dec-2026 - Version 0.10.7 - The stage key and a snapshot of the lantern are
                 captured at Sync beside the skeleton and bar set (CaptureText),
                 and KeyFor, CollectJobs, WantedKey, IsWantedInFlight and LastSeen
                 use only those. ModelStage stages the snapshot. StoreOnLantern
                 stores only when the live lantern's key still equals the job's.
                 Fixes the previous shape drawn and stored under the new shape's
                 key, which v0.10.6's coalesced redraw exposed. The v0.10.2 queue
                 guarantees and the paused snapshot path are unchanged.
   04-Dec-2026 - Version 0.10.8 - The staged render (see THE STAGED RENDER): the
                 stage driver, the partial cache and the kept occluders, the pace
                 and the quiet waits (IdleWatch), promote on join, the WORKING
                 detail with WorkingDetail(), IsExplicitRenderWorking() for the
                 toolbar button, EnsureRendered repeating until every wanted view
                 is complete (an edit's cancel renders the new shape, a person's
                 Cancel is passed on, and Rendered counts a joined render's
                 views), the capture kept per StateManager revision with Debug
                 KeyCheck, Debug Digest (each view's bits, to hold two renders
                 against each other), and RestoreStored skipping a block made for
                 another shape without deserialising it. The v0.10.2 queue
                 guarantees, the v0.10.4 holds and the v0.10.7 capture are kept.
   04-Dec-2026 - Version 0.10.10 - Linework is stored when it is asked for, not
                 after every render (see STORING): an automatic render only fills
                 the cache; FlushStore writes the blocks on leaving the Lantern
                 Editor, on Ctrl+S, on a metadata save and at the end of every
                 explicit render. StripStaleBlock removes, after an edit, a block
                 made for another shape, so slider autosaves stop carrying it.
                 StoreOnLantern takes markDirty. Never stores while paused.
   08-Dec-2026 - Version 0.10.19 - The roof vents are staged (ModelStage). A stage
                 that lost a vent the design asks for (ModelStage IncompleteReason)
                 is refused in GetLantern: never cached, so the next render builds
                 it again, and the render fails with the reason, so nothing of it
                 is drawn as finished or stored on the lantern. An explicit render
                 (EnsureRendered) passes the error to its caller.

   ============================================================================= */

import {
    VghLantern__ProjectedEdges__ConfigAccess__Ready,
    VghLantern__ProjectedEdges__ConfigAccess__Section,
    VghLantern__ProjectedEdges__ConfigAccess__IsEnabled,
    VghLantern__ProjectedEdges__ConfigAccess__IsViewEnabled,
    VghLantern__ProjectedEdges__ConfigAccess__ViewLabel,
    VghLantern__ProjectedEdges__ConfigAccess__LogTimings,
    VghLantern__ProjectedEdges__ConfigAccess__RequireNumber,
    VghLantern__ProjectedEdges__ConfigAccess__RequireWholeNumber
} from './VghLantern__ProjectedEdges__ConfigAccess__.mjs';

import {
    VghLantern__ProjectedEdges__ModelStage__Build,
    VghLantern__ProjectedEdges__ModelStage__PrimeBoundsTrees,
    VghLantern__ProjectedEdges__ModelStage__CountTriangles,
    VghLantern__ProjectedEdges__ModelStage__IncompleteReason
} from './VghLantern__ProjectedEdges__ModelStage__.mjs';

import {
    VghLantern__ProjectedEdges__Projector__Project,
    VghLantern__ProjectedEdges__Projector__PrepareSample,
    VghLantern__ProjectedEdges__Projector__PrepareIntersections,
    VghLantern__ProjectedEdges__Projector__Preview,
    VghLantern__ProjectedEdges__Projector__BuildOptions,
    VghLantern__ProjectedEdges__Projector__IsViewSupported,
    VghLantern__ProjectedEdges__Projector__IsStaged,
    VghLantern__ProjectedEdges__Projector__ProjectStage2,
    VghLantern__ProjectedEdges__Projector__ProjectCutLines,
    VghLantern__ProjectedEdges__Projector__OccluderBytes
} from './VghLantern__ProjectedEdges__Projector__.mjs';

import {
    VghLantern__ProjectedEdges__SvgLayer__Paint,
    VghLantern__ProjectedEdges__SvgLayer__PaintPreview,
    VghLantern__ProjectedEdges__SvgLayer__ClearPreview,
    VghLantern__ProjectedEdges__SvgLayer__Clear,
    VghLantern__ProjectedEdges__SvgLayer__Remove,
    VghLantern__ProjectedEdges__SvgLayer__PaintPartial,
    VghLantern__ProjectedEdges__SvgLayer__ClearPartial
} from './VghLantern__ProjectedEdges__SvgLayer__.mjs';

import {
    VghLantern__ProjectedEdges__Scheduler__CreateSlicer,
    VghLantern__ProjectedEdges__Scheduler__NextFrame
} from './VghLantern__ProjectedEdges__Scheduler__.mjs';

import {
    VghLantern__ProjectedEdges__IdleWatch__Start,
    VghLantern__ProjectedEdges__IdleWatch__CreatePace,
    VghLantern__ProjectedEdges__IdleWatch__SetStage,
    VghLantern__ProjectedEdges__IdleWatch__Promote,
    VghLantern__ProjectedEdges__IdleWatch__WaitForQuiet,
    VghLantern__ProjectedEdges__IdleWatch__CreateSlicer
} from './VghLantern__ProjectedEdges__IdleWatch__.mjs';

import {
    VghLantern__ProjectedEdges__DiffHarness__Compare,
    VghLantern__ProjectedEdges__DiffHarness__LogReport
} from './VghLantern__ProjectedEdges__DiffHarness__.mjs';

import {
    VghLantern__ProjectedEdges__LineworkStore__BlockName,
    VghLantern__ProjectedEdges__LineworkStore__Fingerprint,
    VghLantern__ProjectedEdges__LineworkStore__Serialise,
    VghLantern__ProjectedEdges__LineworkStore__Deserialise,
    VghLantern__ProjectedEdges__LineworkStore__DescribeBlock
} from './VghLantern__ProjectedEdges__LineworkStore__.mjs';

// =============================================================================
// REGION | Projected Edges Pipeline Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Per Surface State Stamp
    // ------------------------------------------------------------
    // Stamped onto the Env2d surface object rather than held in a registry here.
    // Surfaces are created and disposed freely by the placement layer, and a
    // registry keyed by them would either leak or need a lifecycle this module has
    // no business owning. The Drawing Editor already uses the same idiom, parking
    // its camera edit arguments on a DOM node.
    const SURFACE_STATE_KEY  =  '__VghLantern__ProjectedEdges__State';

    // Fired on window whenever a render finishes, succeeds or fails. The toolbar
    // button listens; anything else that wants to know may.
    export const VGHLANTERN__PROJECTED_EDGES__CHANGED_EVENT  =  'vghlantern-projectededges-changed';

    // Fired on window when a render STARTS (detail.IsWorking true) and again when
    // it ends for any reason (false). Added 26-Nov-2026 for the Lantern Editor's
    // pause toggle, which shows a sweep while the drawings regenerate. Kept apart
    // from CHANGED on purpose: the toolbar button re-reads its state on CHANGED,
    // and firing that at the start of every automatic render would change what
    // the button says mid-render, which nobody asked for.
    export const VGHLANTERN__PROJECTED_EDGES__WORKING_EVENT  =  'vghlantern-projectededges-working';

    const DEFAULT_MAX_RESULTS  =  16;
    const DEFAULT_MAX_STAGES   =  2;
    const DEFAULT_MAX_RESTORED =  32;

    // How many renders EnsureRendered starts before it gives up (v0.10.8). Not a
    // tunable, so not in config: it only stops a loop. Each repeat follows an
    // edit that cancelled the render for a newer shape, and eight edits during one
    // export is somebody still working, whose document is better issued without
    // the linework (the callers' rule) than held for ever.
    const ENSURE_MAX_ATTEMPTS  =  8;
    // ------------------------------------------------------------


    // MODULE VARIABLES | Caches, Live Surfaces and Render State
    // ------------------------------------------------------------
    const VghLantern__ProjectedEdges__Pipeline__ResultCache   =  new Map();   // <-- 'viewKey|lantern' to Float32Array of segments
    const VghLantern__ProjectedEdges__Pipeline__StageCache    =  new Map();   // <-- 'lantern' to a staged THREE.Group with primed bounds trees
    const VghLantern__ProjectedEdges__Pipeline__LiveSurfaces  =  new Set();   // <-- Surfaces that can be repainted without a re-render
    const VghLantern__ProjectedEdges__Pipeline__RestoredKeys   =  new Set();  // <-- Lanterns already offered their stored linework, so it is tried once

    let   VghLantern__ProjectedEdges__Pipeline__IsShown       =  false;       // <-- Runtime visibility, not a config value
    let   VghLantern__ProjectedEdges__Pipeline__IsWorking     =  false;       // <-- A render is in progress
    let   VghLantern__ProjectedEdges__Pipeline__Abort         =  null;        // <-- Controller for the render in progress
    let   VghLantern__ProjectedEdges__Pipeline__CancelAsks    =  0;           // <-- Counts a person's Cancel only, never an edit's Supersede (v0.10.8, EnsureRendered)
    let   VghLantern__ProjectedEdges__Pipeline__InFlightKeys  =  new Set();   // <-- Cache keys the render in progress is producing
    const VghLantern__ProjectedEdges__Pipeline__IdleWaiters   =  [];          // <-- Renders queued behind the one in progress, released by its finally
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Last Lantern This Module Was Shown
    // ------------------------------------------------------------
    // Everything needed to project a lantern arrives stamped on an Env2d surface
    // during a 2D render, and for most of this module's life that is where it is
    // read from. But a render can now be asked for when NO 2D surface is mounted at
    // all - from the Preview and Send screen, or from the keyboard in any mode - and
    // at that moment there is nothing on screen to ask.
    //
    // So the last one seen is kept. It is a fallback and never a preference: a live
    // surface always wins, because it is current by definition where this is only
    // probably current. It holds what Sync captured (v0.10.7), never the live
    // lantern's key, for the same reason the surfaces do (see CaptureText).
    let   VghLantern__ProjectedEdges__Pipeline__LastSeen  =  null;
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Realtime Debounce
    // ------------------------------------------------------------
    let   VghLantern__ProjectedEdges__Pipeline__AutoTimer   =  null;
    let   VghLantern__ProjectedEdges__Pipeline__UserHidden  =  false;
    let   VghLantern__ProjectedEdges__Pipeline__IsAutoRender =  false;       // <-- The render in progress was started by ScheduleAuto, not by a person
    const VghLantern__ProjectedEdges__Pipeline__AutoHolds   =  new Set();     // <-- Reasons automatic renders are held; empty means realtime as normal
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Staged Render (v0.10.8)
    // ------------------------------------------------------------
    // The partial cache and the kept occluders belong to the render that wrote
    // them: its finally drops whatever is left (see THE STAGED RENDER).
    const VghLantern__ProjectedEdges__Pipeline__PartialCache   =  new Map();  // <-- 'viewKey|lantern' to stage 2's segments: painted on screen, read by nothing else
    const VghLantern__ProjectedEdges__Pipeline__KeptOccluders  =  new Map();  // <-- 'viewKey|lantern' to the occluders stage 2 built, until stage 3 has clipped that view

    let   VghLantern__ProjectedEdges__Pipeline__Pace           =  null;       // <-- The pace of the render in progress (IdleWatch), null when idle
    let   VghLantern__ProjectedEdges__Pipeline__Reason         =  null;       // <-- Who asked for the render in progress ('Pdf', 'Button', ...), for the detail
    let   VghLantern__ProjectedEdges__Pipeline__Listeners      =  [];         // <-- onProgress callbacks of the render in progress, its own and any that joined it
    let   VghLantern__ProjectedEdges__Pipeline__PeakKeptBytes  =  0;          // <-- Most occluder bytes kept at once by the render in progress, for the log
    // ------------------------------------------------------------


    // MODULE VARIABLES | The WORKING Event Detail (v0.10.8)
    // ------------------------------------------------------------
    // The detail is replaced, never changed in place, so a listener holding the last
    // one keeps what it was sent. EmitCount and SentCount let a frame callback tell
    // whether anything is still unsent, so an end sent at once is never followed by
    // a stale progress event from the same render.
    let   VghLantern__ProjectedEdges__Pipeline__Detail       =  VghLantern__ProjectedEdges__Pipeline__IdleDetail();
    let   VghLantern__ProjectedEdges__Pipeline__EmitCount    =  0;
    let   VghLantern__ProjectedEdges__Pipeline__SentCount    =  0;
    let   VghLantern__ProjectedEdges__Pipeline__IsEmitQueued =  false;
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Capture Kept Per Revision (v0.10.8)
    // ------------------------------------------------------------
    // One capture serves every Sync of one revision (see Capture). KeyCheck, from
    // the console, re-captures on every reuse and counts the keys that disagree.
    let   VghLantern__ProjectedEdges__Pipeline__KeptCapture     =  null;
    let   VghLantern__ProjectedEdges__Pipeline__IsKeyCheckOn    =  false;
    const VghLantern__ProjectedEdges__Pipeline__KeyCheckCounts  =  { Captured : 0, Reused : 0, Checked : 0, Mismatches : 0 };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Surface State and Cache Keys
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get or Create the State Stamped on a Surface
    // ------------------------------------------------------------
    // StageKey, Snapshot, Skeleton and BarSet are written together by Sync and are
    // only ever read together. Lantern is the live object, kept for one thing only:
    // storing a finished render onto the project (StoreOnLantern). It is never
    // staged and never keyed, because an edit changes it before the redraw that
    // brings the matching skeleton has run.
    function VghLantern__ProjectedEdges__Pipeline__State(surface) {
        if (!surface[SURFACE_STATE_KEY]) {
            surface[SURFACE_STATE_KEY]  =  {
                WantedKey : null,
                StageKey  : null,
                Snapshot  : null,
                Skeleton  : null,
                BarSet    : null,
                Lantern   : null,
                DidRender : false
            };
        }
        return surface[SURFACE_STATE_KEY];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Identify a Staged Model by What Actually Shapes It
    // ------------------------------------------------------------
    // NOT the whole lantern. A lantern carries its recorded sheet setup -
    // Lantern__DrawingLayout__Config, holding paper size, orientation, scale, gutter
    // shares and the sheet camera - and serialising that into the key would mean
    // adjusting the layout discarded a render the user had just waited half a minute
    // for. The ignored blocks are listed in config; everything else contributes.
    //
    // The direction of the risk decides the shape of the list. A block that shapes
    // geometry and is wrongly ignored would leave the WRONG lantern drawn, while a
    // block that does not and is wrongly included merely costs a re-render. So it is
    // a denylist of known-inert blocks, and anything new is included by default.
    //
    // Keys are sorted because a normalise pass can reinsert a block in a different
    // order and JSON.stringify follows insertion order - two identical lanterns
    // would otherwise hash differently and quietly miss the cache.
    function VghLantern__ProjectedEdges__Pipeline__StageKey(lantern) {
        if (!lantern || typeof lantern !== 'object') return null;

        const ignored  =  VghLantern__ProjectedEdges__ConfigAccess__Section('CacheKey').IgnoredLanternBlocks;
        const skip     =  Array.isArray(ignored) ? ignored : [];
        const shaping  =  {};

        Object.keys(lantern).sort().forEach(function(blockName) {
            if (skip.indexOf(blockName) !== -1) return;
            shaping[blockName]  =  lantern[blockName];
        });

        try {
            return JSON.stringify(shaping);
        } catch (serialiseError) {
            return null;                                                      // <-- Unserialisable lantern: never cache
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Capture a Lantern As It Is at This Moment
    // ------------------------------------------------------------
    // 04-Dec-2026 (v0.10.7). Sync is handed the LIVE lantern object, which an edit
    // changes at once, but the skeleton and bar set of the redraw that follows the
    // edit, which since v0.10.6 waits for the next frame. Keying a render from the
    // live object while staging the last synced skeleton drew the PREVIOUS shape
    // under the NEW shape's key, and StoreOnLantern then saved it into the project
    // under the new shape's fingerprint. Measured 04-Dec-2026: an edit from Width
    // 6300 to 6400 with a render started before the redraw gave the 6300 drawing
    // (146,549 cut lines, where 6400 has 147,384), the autosave wrote it into the
    // project file, and opening the project again restored it.
    //
    // So Sync serialises the lantern once, synchronously, as it is called, and both
    // the stage key and the snapshot the stage is built from come from that one
    // string: they cannot disagree with each other or with the skeleton beside them.
    // The stored linework block is left out (it can run to 900 KB and never shapes
    // the model); everything else is kept, the way the paused panes already build
    // the clone they stage (ViewportHost2d TakeSnapshot).
    function VghLantern__ProjectedEdges__Pipeline__CaptureText(lantern) {
        if (!lantern || typeof lantern !== 'object') return null;

        const blockName  =  VghLantern__ProjectedEdges__LineworkStore__BlockName();
        const shaping    =  {};

        Object.keys(lantern).forEach(function(name) {
            if (name !== blockName) shaping[name]  =  lantern[name];
        });

        try {
            return JSON.stringify(shaping);
        } catch (serialiseError) {
            return null;                                                      // <-- Unserialisable lantern: never cache
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The StateManager's Lantern Revision, or Null
    // ------------------------------------------------------------
    // Bumped by every write that changes the current lantern (UpdateCurrentLantern,
    // SetCurrentLanternIndex, SetCurrentProject; v0.10.8). Null where there is no
    // StateManager with the counter, which turns the reuse off rather than guessing.
    function VghLantern__ProjectedEdges__Pipeline__Revision() {
        const state  =  (typeof window !== 'undefined') ? window.VghLantern__AppCore__StateManager : null;
        if (!state || typeof state.VghLantern__StateManager__GetLanternRevision !== 'function') return null;

        const revision  =  state.VghLantern__StateManager__GetLanternRevision();
        return (typeof revision === 'number') ? revision : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Capture a Lantern Once Per Revision
    // ------------------------------------------------------------
    // 04-Dec-2026 (v0.10.8). Every 2D render calls Sync, and Sync serialised the
    // whole lantern each time: both editor panes, a tab switch, a finial that has
    // just loaded, three sheet frames, all for the same lantern. The capture is now
    // kept and reused while four things are the ones it was taken with:
    //
    //   the revision   the StateManager bumps it on every lantern-changing write
    //   the lantern    the object itself, so another lantern, or the paused panes'
    //                  clone, is captured afresh
    //   the skeleton   a new solve is a new object, so a write that ever missed the
    //   the bar set    bump is still caught at its next solve
    //
    // The text is still taken here, synchronously, as v0.10.7 requires (see
    // CaptureText). The snapshot and the key are worked out once, after the config
    // is ready, by Resolve: the key reads the config's ignored blocks.
    function VghLantern__ProjectedEdges__Pipeline__Capture(lantern, skeleton, barSet) {
        const revision  =  VghLantern__ProjectedEdges__Pipeline__Revision();
        const kept      =  VghLantern__ProjectedEdges__Pipeline__KeptCapture;
        const counts    =  VghLantern__ProjectedEdges__Pipeline__KeyCheckCounts;

        if (kept && revision !== null && kept.Revision === revision &&
            kept.Lantern === lantern && kept.Skeleton === skeleton && kept.BarSet === barSet) {
            counts.Reused++;

            // The console's KeyCheck: the text a fresh capture would have taken,
            // taken now, in the same task, and compared once the config is ready.
            return {
                Kept      : kept,
                CheckText : VghLantern__ProjectedEdges__Pipeline__IsKeyCheckOn
                    ? VghLantern__ProjectedEdges__Pipeline__CaptureText(lantern)
                    : undefined
            };
        }

        const fresh  =  {
            Revision   : revision,
            Lantern    : lantern,
            Skeleton   : skeleton,
            BarSet     : barSet,
            Text       : VghLantern__ProjectedEdges__Pipeline__CaptureText(lantern),
            IsResolved : false,
            Snapshot   : null,
            StageKey   : null
        };

        counts.Captured++;
        VghLantern__ProjectedEdges__Pipeline__KeptCapture  =  fresh;

        return { Kept : fresh, CheckText : undefined };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Snapshot and Key of a Capture, Worked Out Once
    // ------------------------------------------------------------
    // Called after the config is ready. A capture shared by several surfaces is
    // parsed and keyed by the first of them only; the rest read the same snapshot
    // and key, which is exactly what CollectJobs already did for the views of one
    // lantern.
    function VghLantern__ProjectedEdges__Pipeline__Resolve(captured) {
        const kept  =  captured.Kept;

        if (!kept.IsResolved) {
            kept.Snapshot    =  (kept.Text !== null) ? JSON.parse(kept.Text) : null;
            kept.StageKey    =  VghLantern__ProjectedEdges__Pipeline__StageKey(kept.Snapshot);
            kept.IsResolved  =  true;
        }

        if (captured.CheckText !== undefined) {
            const counts    =  VghLantern__ProjectedEdges__Pipeline__KeyCheckCounts;
            const freshKey  =  (captured.CheckText !== null)
                ? VghLantern__ProjectedEdges__Pipeline__StageKey(JSON.parse(captured.CheckText))
                : null;

            counts.Checked++;
            if (freshKey !== kept.StageKey) {
                counts.Mismatches++;
                console.warn('[VghLantern ProjectedEdges] KeyCheck: a reused key no longer matches its lantern ' +
                             '(revision ' + kept.Revision + '): something changed the lantern without bumping ' +
                             'the StateManager revision.');
            }
        }

        return kept;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Cache Key a Surface Currently Wants, or Null
    // ------------------------------------------------------------
    // From the key captured at Sync, never from the live lantern (see CaptureText).
    function VghLantern__ProjectedEdges__Pipeline__KeyFor(surface) {
        const state  =  surface[SURFACE_STATE_KEY];
        if (!state || !state.DidRender || !state.Skeleton || !state.StageKey) return null;

        const viewKey  =  surface.ViewKey;
        if (!VghLantern__ProjectedEdges__ConfigAccess__IsViewEnabled(viewKey)) return null;
        if (!VghLantern__ProjectedEdges__Projector__IsViewSupported(viewKey)) return null;

        return viewKey + '|' + state.StageKey;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Bound a Cache by Dropping Its Oldest Entry
    // ------------------------------------------------------------
    // A Map iterates in insertion order, so the first key is the oldest and dropping
    // it is a plain first in first out eviction. A Set iterates the same way, which
    // is how the restored lantern keys are bounded by this too.
    //
    // An evicted stage is dropped, never disposed. Its geometries are shared with
    // the live 3D viewport and were never rendered from here in the first place;
    // see the note at the head of ModelStage.
    function VghLantern__ProjectedEdges__Pipeline__Bound(cache, maximumEntries) {
        while (cache.size > maximumEntries) {
            cache.delete(cache.keys().next().value);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether a Surface Is Still Usable
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__Pipeline__IsLive(surface) {
        return !!(surface &&
                  surface.Instance &&
                  surface.Instance.Root &&
                  surface.Instance.Root.isConnected);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Every Live Surface, Pruning Any That Have Gone
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__Pipeline__LiveList() {
        const live  =  [];

        Array.from(VghLantern__ProjectedEdges__Pipeline__LiveSurfaces).forEach(function(surface) {
            if (VghLantern__ProjectedEdges__Pipeline__IsLive(surface)) {
                live.push(surface);
            } else {
                VghLantern__ProjectedEdges__Pipeline__LiveSurfaces.delete(surface);
            }
        });

        return live;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Painting
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Paint One Surface From Cache, or Clear It
    // ------------------------------------------------------------
    // The only place the layer is written. A surface shows linework when the module
    // is enabled, the layer is switched to shown, and a result exists for exactly
    // the lantern and view it is currently drawing. Anything else clears, which is
    // what makes stale linework impossible rather than merely unlikely.
    //
    // The staged render (v0.10.8) adds one rung below the finished drawing: where
    // the result cache has nothing for the surface's key but the partial cache does,
    // stage 2's linework is painted in its own group. Exactly one of the two is ever
    // on a surface, and the finished drawing always wins. Returns true only for the
    // finished drawing.
    function VghLantern__ProjectedEdges__Pipeline__PaintOne(surface) {
        const instance  =  surface.Instance;
        if (!instance) return false;

        if (!VghLantern__ProjectedEdges__ConfigAccess__IsEnabled()) {
            VghLantern__ProjectedEdges__SvgLayer__Remove(instance);
            return false;
        }

        const cacheKey  =  VghLantern__ProjectedEdges__Pipeline__KeyFor(surface);
        const isShown   =  !!cacheKey && VghLantern__ProjectedEdges__Pipeline__IsShown;
        const segments  =  isShown ? VghLantern__ProjectedEdges__Pipeline__ResultCache.get(cacheKey) : null;

        if (segments) {
            VghLantern__ProjectedEdges__SvgLayer__Paint(instance, segments);
            VghLantern__ProjectedEdges__SvgLayer__ClearPartial(instance);
            return true;
        }

        const partial  =  isShown ? VghLantern__ProjectedEdges__Pipeline__PartialCache.get(cacheKey) : null;

        VghLantern__ProjectedEdges__SvgLayer__Clear(instance);

        if (partial) {
            VghLantern__ProjectedEdges__SvgLayer__PaintPartial(instance, partial);
        } else {
            VghLantern__ProjectedEdges__SvgLayer__ClearPartial(instance);
        }

        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Repaint Every Live Surface From Cache
    // ------------------------------------------------------------
    // Never computes. Used by show, hide, and every helper that changes what should
    // be on screen without changing what has been projected.
    export function VghLantern__ProjectedEdges__Pipeline__Refresh() {
        VghLantern__ProjectedEdges__Pipeline__LiveList().forEach(VghLantern__ProjectedEdges__Pipeline__PaintOne);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The WORKING Event (v0.10.8)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Detail When Nothing Has Run Yet
    // ------------------------------------------------------------
    // Every field the event carries, as agreed at M1 (WORKER__StagedPipeline__M1
    // section 7). A field is never added or renamed without telling the MANAGER.
    //
    //   IsWorking     true from a render's start to its end, through its waits
    //   IsAutomatic   started by the realtime loop; false once promoted
    //   Stage         2 (the preview pass and stage 2), 3 (stage 3 and its waits),
    //                 null when idle. The single pass reports 2 throughout.
    //   IsWaiting     true while stage 3 waits for quiet input
    //   Phase         the phase label, '' while waiting
    //   Index, Total  the view in hand, from 1, of the views this render does
    //   ViewKey, ViewLabel   the view in hand, or null
    //   PairsDone, PairsTotal   the cut line search's progress, else null
    //   Reason        who asked for an explicit render, else null
    //   IsHeld        any hold on automatic renders (the pause)
    //   Outcome       'Complete', 'Cancelled' or 'Failed' on a render's last
    //                 event, null on every other
    function VghLantern__ProjectedEdges__Pipeline__IdleDetail() {
        return {
            IsWorking : false, IsAutomatic : false, Stage : null, IsWaiting : false, Phase : '',
            Index     : null,  Total : null, ViewKey : null, ViewLabel : null,
            PairsDone : null,  PairsTotal : null, Reason : null, IsHeld : false, Outcome : null
        };
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Update the Detail and Send It, at Most Once a Frame
    // ------------------------------------------------------------
    // changes names only what moved; the rest carries over. IsHeld is read afresh
    // every time. isImmediate sends now and is used for a render's start and end
    // and for a hold change, which must never be late or dropped. Anything else
    // waits for the next frame, and only the latest detail is sent then.
    function VghLantern__ProjectedEdges__Pipeline__Emit(changes, isImmediate) {
        const detail  =  Object.assign({}, VghLantern__ProjectedEdges__Pipeline__Detail, changes || {});
        detail.IsHeld  =  VghLantern__ProjectedEdges__Pipeline__AutoHolds.size > 0;

        VghLantern__ProjectedEdges__Pipeline__Detail  =  detail;
        VghLantern__ProjectedEdges__Pipeline__EmitCount++;

        if (isImmediate === true) {
            VghLantern__ProjectedEdges__Pipeline__Dispatch();
            return;
        }

        if (VghLantern__ProjectedEdges__Pipeline__IsEmitQueued) return;
        VghLantern__ProjectedEdges__Pipeline__IsEmitQueued  =  true;

        void VghLantern__ProjectedEdges__Scheduler__NextFrame().then(function() {
            VghLantern__ProjectedEdges__Pipeline__IsEmitQueued  =  false;
            VghLantern__ProjectedEdges__Pipeline__Dispatch();
        });
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Send the Latest Detail, Unless It Has Been Sent
    // ------------------------------------------------------------
    // To the window event, and to every onProgress of the render in progress when
    // the detail names a view (the toolbar's overlay words its line from the view).
    // A listener that throws is logged and never stops the render.
    function VghLantern__ProjectedEdges__Pipeline__Dispatch() {
        if (VghLantern__ProjectedEdges__Pipeline__SentCount === VghLantern__ProjectedEdges__Pipeline__EmitCount) return;
        VghLantern__ProjectedEdges__Pipeline__SentCount  =  VghLantern__ProjectedEdges__Pipeline__EmitCount;

        const detail  =  VghLantern__ProjectedEdges__Pipeline__Detail;

        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent(VGHLANTERN__PROJECTED_EDGES__WORKING_EVENT, { detail : detail }));
        }

        if (!detail.ViewKey) return;

        const listeners  =  VghLantern__ProjectedEdges__Pipeline__Listeners.slice();
        for (let i = 0; i < listeners.length; i++) {
            try {
                listeners[i](detail);
            } catch (listenerError) {
                console.error('[VghLantern ProjectedEdges] A progress listener failed:', listenerError);
            }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | A Copy of the Last WORKING Detail
    // ------------------------------------------------------------
    // For a listener that arrives mid-render, such as a progress strip mounted on a
    // sheet frame while the drawings are being made. A copy, so the caller can
    // keep it without holding the module's own.
    export function VghLantern__ProjectedEdges__Pipeline__WorkingDetail() {
        const detail  =  Object.assign({}, VghLantern__ProjectedEdges__Pipeline__Detail);
        detail.IsHeld  =  VghLantern__ProjectedEdges__Pipeline__AutoHolds.size > 0;
        return detail;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Synchronisation With a 2D Render
// -----------------------------------------------------------------------------

    // FUNCTION | Register a Surface and Repaint It From Cache
    // ------------------------------------------------------------
    // Called after every 2D render. It records what the surface just drew and paints
    // any matching result already in hand. It does NOT project: a redraw must never
    // silently start a half minute of work.
    //
    // The practical effect is that a rendered layer survives everything that does
    // not change the lantern - panning, zooming, switching modes and back, adjusting
    // the sheet layout - and disappears the moment something does.
    export function VghLantern__ProjectedEdges__Pipeline__Sync(surface, skeleton, barSet, lantern, didRender) {
        if (!surface) return;

        // Taken before the await below, in the same task as the redraw that drew this
        // skeleton, so the lantern captured is the one that skeleton was solved from.
        // Kept and reused while the revision, lantern, skeleton and bar set are the
        // same (v0.10.8, see Capture).
        const captured  =  VghLantern__ProjectedEdges__Pipeline__Capture(lantern || null, skeleton || null, barSet || null);

        void (async function() {
            await VghLantern__ProjectedEdges__ConfigAccess__Ready();

            if (!surface.Instance) {
                VghLantern__ProjectedEdges__Pipeline__LiveSurfaces.delete(surface);
                return;
            }

            // Written together and read together (State). The key is worked out from
            // the snapshot, so it is the key of exactly what will be staged.
            const resolved  =  VghLantern__ProjectedEdges__Pipeline__Resolve(captured);
            const state     =  VghLantern__ProjectedEdges__Pipeline__State(surface);
            state.Skeleton   =  skeleton  || null;
            state.BarSet     =  barSet    || null;
            state.Lantern    =  lantern   || null;
            state.Snapshot   =  resolved.Snapshot;
            state.StageKey   =  resolved.StageKey;
            state.DidRender  =  didRender === true;
            state.WantedKey  =  VghLantern__ProjectedEdges__Pipeline__KeyFor(surface);

            VghLantern__ProjectedEdges__Pipeline__LiveSurfaces.add(surface);

            if (state.Skeleton && state.StageKey) {
                VghLantern__ProjectedEdges__Pipeline__LastSeen  =  {
                    StageKey : state.StageKey,
                    Snapshot : state.Snapshot,
                    Skeleton : state.Skeleton,
                    BarSet   : state.BarSet,
                    Lantern  : state.Lantern
                };

                VghLantern__ProjectedEdges__Pipeline__RestoreStored(state.Lantern, state.Snapshot);
            }

            if (VghLantern__ProjectedEdges__ConfigAccess__Section('Render').RepaintFromCacheOnRedraw !== false) {
                VghLantern__ProjectedEdges__Pipeline__PaintOne(surface);
            }

            // The realtime step. If this surface is showing a lantern whose linework
            // is not in hand, the drawing is out of date and something should be
            // done about it without anybody having to ask.
            if (state.WantedKey && !VghLantern__ProjectedEdges__Pipeline__ResultCache.has(state.WantedKey)) {
                VghLantern__ProjectedEdges__Pipeline__ScheduleAuto();
            }
        })().catch(function(syncError) {
            console.error('[VghLantern ProjectedEdges] Overlay sync failed:', syncError);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Retire a Surface That Is Being Disposed
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__Pipeline__Detach(surface) {
        if (!surface) return;

        VghLantern__ProjectedEdges__Pipeline__LiveSurfaces.delete(surface);
        if (surface[SURFACE_STATE_KEY]) surface[SURFACE_STATE_KEY].WantedKey  =  null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Rendering
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Get a Lantern's Staged Model and Its Prepared Data
    // ------------------------------------------------------------
    // Two layers of reuse, both keyed to the lantern rather than to the view.
    //
    //   THE STAGE      Meshes built once and their three-mesh-bvh trees primed
    //                  once. Shared by every view, and by every backend.
    //
    //   THE PREPARED   Every vertex read out into flat arrays, every geometry
    //                  analysed for candidate edges, and - for the cpu backend -
    //                  every line where two solids cut through one another. That
    //                  last one was 13 percent of EVERY view before it was hoisted
    //                  up here, and it is the single largest saving on a render of
    //                  three views.
    //
    // The prepared data is rebuilt if the backend has changed underneath it in a
    // way that needs more than it currently holds. Going the other way - holding
    // intersection lines a backend does not want - costs nothing and is left alone.
    //
    // run is optional ({ Pace, OnShardDone }, v0.10.8). With a pace, the prime
    // yields on the pace's slice instead of Performance.YieldEveryMs, and the cut
    // line search takes the pace and the shard counter. Only the timing changes:
    // the prime is still where it was, before the sample (trap 8).
    async function VghLantern__ProjectedEdges__Pipeline__GetLantern(job, options, report, slicer, onPhase, wantIntersections, run) {
        const performanceCfg  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        const stageKey        =  job.StageKey;
        const reuse           =  performanceCfg.ReuseStagedModel !== false && stageKey !== null;
        const pace            =  (run && run.Pace) ? run.Pace : null;

        let entry  =  reuse ? VghLantern__ProjectedEdges__Pipeline__StageCache.get(stageKey) : null;

        if (entry) {
            report.StageReused  =  true;
        } else {
            // The snapshot captured with the skeleton, never the live lantern (CaptureText).
            const builtAtStart  =  performance.now();
            const stage         =  await VghLantern__ProjectedEdges__ModelStage__Build(job.Skeleton, job.BarSet, job.Snapshot);
            report.StageMs      =  Math.round(performance.now() - builtAtStart);

            // A stage that lost a roof vent the design asks for is refused
            // (v0.10.19). Drawn, it would look finished; cached or stored under the
            // lantern's key, it would outlive the fault. Thrown before the cache, so
            // the next render builds the stage again; not an AbortError, so an
            // explicit render passes it to its caller (EnsureRendered).
            const incomplete    =  VghLantern__ProjectedEdges__ModelStage__IncompleteReason(stage);
            if (incomplete) {
                const refusal  =  new Error('[VghLantern ProjectedEdges] The drawings were not made, because the roof vents ' +
                                            'could not be staged: ' + incomplete);
                refusal.IsIncompleteStage  =  true;
                throw refusal;
            }

            report.Triangles    =  VghLantern__ProjectedEdges__ModelStage__CountTriangles(stage);

            const primedAtStart =  performance.now();
            report.BvhCount     =  await VghLantern__ProjectedEdges__ModelStage__PrimeBoundsTrees(
                stage, pace ? pace.SliceMs : performanceCfg.YieldEveryMs
            );
            report.BvhMs        =  Math.round(performance.now() - primedAtStart);

            entry  =  { Stage : stage, Prepared : null, HasIntersections : false };

            if (reuse) {
                VghLantern__ProjectedEdges__Pipeline__StageCache.set(stageKey, entry);
                VghLantern__ProjectedEdges__Pipeline__Bound(
                    VghLantern__ProjectedEdges__Pipeline__StageCache,
                    (typeof performanceCfg.MaxCachedStages === 'number') ? performanceCfg.MaxCachedStages : DEFAULT_MAX_STAGES
                );
            }
        }

        // Reading the model is cheap and is needed by the picture as well as by the
        // linework, so it happens whenever it is missing.
        const preparedAtStart  =  performance.now();
        let   didWork          =  false;

        if (!entry.Prepared) {
            entry.Prepared  =  VghLantern__ProjectedEdges__Projector__PrepareSample(entry.Stage, onPhase);
            didWork  =  true;
        }

        // Finding the cut lines is not cheap, so it happens only when the exact
        // linework is actually being asked for. wantIntersections is false on the
        // preview pass, which is what lets a picture appear a second before the
        // linework it stands in for.
        if (wantIntersections && options.NeedsIntersectionEdges && !entry.Prepared.HasIntersections) {
            await VghLantern__ProjectedEdges__Projector__PrepareIntersections(
                entry.Prepared, options, slicer, onPhase, run
            );
            didWork  =  true;
        }

        if (didWork) {
            report.PrepareMs     =  Math.round(performance.now() - preparedAtStart);
            report.SampledCount  =  entry.Prepared.TriangleCount;
            report.CutLineCount  =  entry.Prepared.Report.IntersectionCount;
            report.PairsTested   =  entry.Prepared.Report.PairsTested;
            report.PairsSkipped  =  entry.Prepared.Report.PairsSkipped;
            report.SelfReused    =  entry.Prepared.Report.SelfReused;
        } else {
            report.PrepareReused =  true;
        }

        return entry;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Show the Provisional Picture for One View
    // ------------------------------------------------------------
    // Painted onto every live surface already showing this exact lantern and view,
    // which is the same set the finished segments will land on. A surface that has
    // moved on to a different lantern is skipped, so a preview can never appear
    // over the wrong drawing.
    function VghLantern__ProjectedEdges__Pipeline__ShowPreview(cacheKey, preview) {
        if (!preview) return;

        VghLantern__ProjectedEdges__Pipeline__LiveList().forEach(function(surface) {
            if (VghLantern__ProjectedEdges__Pipeline__KeyFor(surface) !== cacheKey) return;
            VghLantern__ProjectedEdges__SvgLayer__PaintPreview(surface.Instance, preview);
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Take Every Provisional Picture Away
    // ------------------------------------------------------------
    // Called from a finally block, so an abandoned or failed render cannot leave a
    // placeholder behind to be mistaken for linework or swept into a sheet bake.
    function VghLantern__ProjectedEdges__Pipeline__ClearPreviews() {
        VghLantern__ProjectedEdges__Pipeline__LiveList().forEach(function(surface) {
            VghLantern__ProjectedEdges__SvgLayer__ClearPreview(surface.Instance);
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Report What One View Cost
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__Pipeline__LogCost(viewKey, report, segments) {
        if (!VghLantern__ProjectedEdges__ConfigAccess__LogTimings()) return;

        const staging  =  report.StageReused
            ? 'stage reused'
            : (report.Triangles + ' triangles in ' + report.StageMs + ' ms, ' +
               report.BvhCount + ' bounds trees in ' + report.BvhMs + ' ms');

        const preparing  =  report.PrepareReused
            ? 'prep reused'
            : ('prep ' + report.PrepareMs + ' ms' +
               (report.CutLineCount ? (', ' + report.CutLineCount + ' cut lines') : '') +
               (report.PairsTested ? (' from ' + report.PairsTested + ' pairs, ' +
                                      report.PairsSkipped + ' skipped, ' +
                                      report.SelfReused + ' selves reused') : ''));

        console.log(
            '[VghLantern ProjectedEdges] ' + viewKey + ' [' + report.Backend + '] | ' + staging +
            ' | ' + preparing +
            (report.PreviewMs ? (' | preview ' + report.PreviewMs + ' ms') : '') +
            ' | ' + Math.floor(segments.length / 4) + ' segments in ' + report.ProjectMs + ' ms' +
            ' | total ' + report.TotalMs + ' ms'
        );

        if (report.Phases && report.Phases.length) console.table(report.Phases);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Project One View and Cache the Result
    // ------------------------------------------------------------
    // The order here is the whole point of the rewrite. Preparing comes first and is
    // usually free; the preview follows and is on screen within a frame or two;
    // only then does the expensive pass start, behind a drawing that already shows
    // the user roughly what they are waiting for.
    async function VghLantern__ProjectedEdges__Pipeline__RenderOne(job, options, abortSignal, onPhase) {
        const startedAt  =  performance.now();
        const report     =  {
            Backend : options.Backend, StageReused : false, StageMs : 0, Triangles : 0,
            BvhMs : 0, BvhCount : 0, PrepareMs : 0, PrepareReused : false, PreviewMs : 0
        };

        abortSignal.throwIfAborted();

        // The signal goes into the slicer because the intersection pass ticks it
        // between every pair of meshes, and that pass is most of a render: without
        // it a cancelled render ran its cut lines to the end before it noticed.
        const slicer  =  VghLantern__ProjectedEdges__Scheduler__CreateSlicer(options.YieldEveryMs, abortSignal);
        const entry   =  await VghLantern__ProjectedEdges__Pipeline__GetLantern(job, options, report, slicer, onPhase, true);

        abortSignal.throwIfAborted();

        const projectedAtStart  =  performance.now();
        const projection        =  await VghLantern__ProjectedEdges__Projector__Project(
            entry.Prepared, entry.Stage, job.ViewKey, options,
            { AbortSignal : abortSignal, OnPhase : onPhase }
        );

        report.ProjectMs  =  Math.round(performance.now() - projectedAtStart);
        report.TotalMs    =  Math.round(performance.now() - startedAt);
        report.Phases     =  projection.Phases;

        VghLantern__ProjectedEdges__Pipeline__LogCost(job.ViewKey, report, projection.Segments);

        const performanceCfg  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        VghLantern__ProjectedEdges__Pipeline__ResultCache.set(job.CacheKey, projection.Segments);
        VghLantern__ProjectedEdges__Pipeline__Bound(
            VghLantern__ProjectedEdges__Pipeline__ResultCache,
            (typeof performanceCfg.MaxCachedResults === 'number') ? performanceCfg.MaxCachedResults : DEFAULT_MAX_RESULTS
        );

        return projection.Segments.length / 4;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Put a Provisional Picture on Every View, Quickly
    // ------------------------------------------------------------
    // Runs before any exact work starts, and skips the intersection pass entirely
    // by asking GetLantern not to bother with it. On a full lantern this is the
    // difference between a picture appearing in around a tenth of a second and one
    // appearing after the second the cut lines take to find.
    //
    // A failure here is swallowed. The preview is a courtesy; the render behind it
    // is the actual job, and it must not be lost because a picture could not be
    // produced.
    //
    // pace is the render's (v0.10.8), so the prime inside GetLantern yields on its
    // slice; null keeps Performance.YieldEveryMs, as before.
    async function VghLantern__ProjectedEdges__Pipeline__PreviewPass(jobs, options, abortSignal, pace) {
        if (VghLantern__ProjectedEdges__ConfigAccess__Section('Preview').Enabled === false) return;

        for (let i = 0; i < jobs.length; i++) {
            if (abortSignal && abortSignal.aborted) return;

            const job  =  jobs[i];

            try {
                const entry  =  await VghLantern__ProjectedEdges__Pipeline__GetLantern(
                    job, options, {}, null, null, false, pace ? { Pace : pace } : null
                );

                const preview  =  VghLantern__ProjectedEdges__Projector__Preview(entry.Prepared, job.ViewKey, options);
                VghLantern__ProjectedEdges__Pipeline__ShowPreview(job.CacheKey, preview);
            } catch (previewError) {
                if (previewError && previewError.name === 'AbortError') return;
                console.warn('[VghLantern ProjectedEdges] Preview pass skipped ' + job.ViewKey + ':', previewError);
            }

            // A whole frame, unconditionally, rather than the usual budgeted yield.
            // Jobs are ordered with the view on screen first, so this is what puts
            // that view's picture in front of the user before any effort goes into
            // the ones they cannot see.
            await VghLantern__ProjectedEdges__Scheduler__NextFrame();
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Rank Views by Whether the User Is Looking at Them
    // ------------------------------------------------------------
    // Returns viewKey to rank, lowest first. Three tiers:
    //
    //   0  ON SCREEN NOW      A live surface is drawing this view and it occupies
    //                         real space in the window.
    //   1  MOUNTED, UNSEEN    A live surface is drawing it, but the panel holding
    //                         it has no size - a collapsed split, or a mode that
    //                         has been left without disposing its viewports.
    //   2  NOT MOUNTED        Rendered so that switching to it later is instant.
    //
    // The measurement is a bounding rectangle, which forces layout. That is
    // acceptable here and nowhere near the hot path: it happens once per render,
    // over a handful of elements, before any projection work starts.
    function VghLantern__ProjectedEdges__Pipeline__ViewRanks() {
        const ranks  =  new Map();

        VghLantern__ProjectedEdges__Pipeline__LiveList().forEach(function(surface) {
            const viewKey  =  surface.ViewKey;
            if (!viewKey) return;

            let rank  =  1;
            try {
                const box  =  surface.Instance.Root.getBoundingClientRect();
                if (box.width > 0 && box.height > 0) rank  =  0;
            } catch (measureError) {
                rank  =  1;                                                   // <-- Unmeasurable is treated as mounted but unseen
            }

            const existing  =  ranks.get(viewKey);
            if (existing === undefined || rank < existing) ranks.set(viewKey, rank);
        });

        return ranks;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Work Out Which Views Need Projecting
    // ------------------------------------------------------------
    // Jobs are derived from the LANTERN, not from the viewports that happen to be
    // mounted. Every view the configuration lists is rendered, whether or not
    // anything is currently showing it.
    //
    // That is a deliberate change from the original behaviour, which rendered only
    // what was on screen. Rendering from the Drawing Editor then left the Lantern
    // Editor's viewports blank, and rendering from the Lantern Editor left the sheet
    // blank, because each had computed only its own frames and the other's cache
    // keys were never filled. The result was a feature that appeared to work until
    // you changed mode.
    //
    // Rendering the full set costs almost nothing now that the expensive half of the
    // work is shared between views: a second and third view are around a tenth of a
    // second each on top of the first. Paying that once, so that the linework is
    // simply THERE wherever the user goes next, is the better trade.
    //
    // Grouped by lantern rather than assuming one. Two surfaces showing different
    // lanterns is not a state the application produces today, but keying the work
    // this way costs one Map and means it would do the right thing if it ever did.
    //
    // Every value a job carries comes from one Sync (v0.10.7, see CaptureText): the
    // key, the skeleton, the bar set and the snapshot that is staged. The live
    // lantern rides along only so that StoreOnLantern can store onto it.
    function VghLantern__ProjectedEdges__Pipeline__CollectJobs(includeCached) {
        const jobs      =  new Map();
        const lanterns  =  new Map();

        VghLantern__ProjectedEdges__Pipeline__LiveList().forEach(function(surface) {
            const state  =  surface[SURFACE_STATE_KEY];
            if (!state || !state.DidRender || !state.Skeleton || !state.StageKey) return;

            const stageKey  =  state.StageKey;
            if (lanterns.has(stageKey)) return;

            lanterns.set(stageKey, {
                StageKey : stageKey,
                Snapshot : state.Snapshot,
                Skeleton : state.Skeleton,
                BarSet   : state.BarSet,
                Lantern  : state.Lantern
            });
        });

        // Nothing on screen. This is the Preview and Send screen, or a keystroke
        // from a mode that has no 2D viewport, and the last lantern seen is the
        // only honest answer available.
        if (lanterns.size === 0 && VghLantern__ProjectedEdges__Pipeline__LastSeen) {
            const remembered  =  VghLantern__ProjectedEdges__Pipeline__LastSeen;

            lanterns.set(remembered.StageKey, {
                StageKey : remembered.StageKey,
                Snapshot : remembered.Snapshot,
                Skeleton : remembered.Skeleton,
                BarSet   : remembered.BarSet,
                Lantern  : remembered.Lantern
            });
        }

        const configured  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Meta').Views;
        const viewKeys    =  Array.isArray(configured) ? configured : [];

        lanterns.forEach(function(source, stageKey) {
            viewKeys.forEach(function(viewKey) {
                if (!VghLantern__ProjectedEdges__ConfigAccess__IsViewEnabled(viewKey)) return;
                if (!VghLantern__ProjectedEdges__Projector__IsViewSupported(viewKey)) return;

                const cacheKey  =  viewKey + '|' + stageKey;
                if (jobs.has(cacheKey)) return;
                if (!includeCached && VghLantern__ProjectedEdges__Pipeline__ResultCache.has(cacheKey)) return;

                jobs.set(cacheKey, {
                    CacheKey  : cacheKey,
                    ViewKey   : viewKey,
                    ViewLabel : VghLantern__ProjectedEdges__ConfigAccess__ViewLabel(viewKey),
                    StageKey  : source.StageKey,
                    Snapshot  : source.Snapshot,
                    Skeleton  : source.Skeleton,
                    BarSet    : source.BarSet,
                    Lantern   : source.Lantern
                });
            });
        });

        // ------------------------------------------------------
        // What the user is looking at goes first.
        //
        // Without this the order is whatever Meta.Views happens to list, and that
        // list currently ends with the plan - so editing a dimension while looking
        // at a plan meant waiting for the front and side elevations to finish
        // before the view on screen was touched. The work was never wasted, it was
        // simply being done in the least useful sequence.
        //
        // Sorted rather than filtered: the unseen views are still rendered, just
        // afterwards, so switching tabs a moment later still finds them ready.
        // ------------------------------------------------------
        const ranks   =  VghLantern__ProjectedEdges__Pipeline__ViewRanks();
        const ordered =  Array.from(jobs.values());

        ordered.sort(function(a, b) {
            const rankA  =  ranks.has(a.ViewKey) ? ranks.get(a.ViewKey) : 2;
            const rankB  =  ranks.has(b.ViewKey) ? ranks.get(b.ViewKey) : 2;
            return rankA - rankB;
        });

        return ordered;
    }
    // ------------------------------------------------------------


    // FUNCTION | Project Every View That Needs It, Reporting Progress
    // ------------------------------------------------------------
    // The expensive step, and the only one that computes anything. Runs the views
    // one after another rather than together: they share a staged model, which a
    // second concurrent projection would re-parent out from under the first.
    //
    // Each view is painted the moment it finishes rather than at the end, so the
    // front elevation appears while the plan is still being clipped.
    //
    // onProgress receives the WORKING detail (see Emit), which still carries Index,
    // Total, ViewKey, ViewLabel and Phase, whenever it names a view: on entering
    // each view and on every phase change inside it, at most once a frame.
    //
    // isAutomatic is true only from ScheduleAuto. Every other caller - the toolbar
    // buttons, ForceRender, EnsureRendered - omits it, and so is never held.
    //
    // reason (v0.10.8) names who asked for an explicit render - 'Button', 'Pdf',
    // 'Preview', 'Hotkey' - for the detail's Reason. Ignored for an automatic one.
    //
    // Returns { Rendered, Total, Keys }: Keys are the cache keys this render
    // completed, which EnsureRendered counts.
    export async function VghLantern__ProjectedEdges__Pipeline__RenderAll(onProgress, isAutomatic, reason) {
        const isAuto       =  isAutomatic === true;
        const askedReason  =  (!isAuto && typeof reason === 'string' && reason.length > 0) ? reason : null;

        await VghLantern__ProjectedEdges__ConfigAccess__Ready();

        // ------------------------------------------------------
        // A PERSON'S REQUEST JOINS A PASSIVE RENDER, OR CANCELS IT (v0.10.8).
        //
        // Trap 1. A PDF queued behind a passive render would wait for the user's
        // hands to go still before its cut lines were even started. So when the
        // automatic render in progress is already producing everything this request
        // wants, it is PROMOTED - its pace turns explicit, every wait ends at once,
        // and this request's onProgress joins it - and the request then waits for
        // it in the queue below like any other, finding nothing left to do. One
        // producing another shape is cancelled at its next slice, as an edit would.
        // A render a person asked for is never touched: this queues behind it.
        // ------------------------------------------------------
        if (!isAuto) VghLantern__ProjectedEdges__Pipeline__JoinOrCancel(onProgress, askedReason);

        // ------------------------------------------------------
        // QUEUED BEHIND A RENDER IN PROGRESS, NEVER DROPPED.
        //
        // This used to return at once, reporting itself busy, and nothing ever
        // asked again. 28-Oct-2026, the Drawing Editor "hang": an edit started a
        // render, opening the Drawing Editor a moment later cancelled it, and the
        // restart arrived while the cancelled render was still winding down - so
        // it was refused, and the sheet waited for linework that was never coming.
        // Measured: none after ninety seconds, with the status reading 0 of 3.
        //
        // So the request waits for the render in progress to finish, whatever the
        // outcome, and then collects its jobs afresh. If that render produced
        // everything, the collection is empty and this returns at once; if it was
        // cancelled for a newer shape, this is the render that draws the new one.
        // Everything from here to IsWorking being set runs without an await, so
        // two queued requests cannot both start: the second finds the first
        // working and waits again.
        // ------------------------------------------------------
        while (VghLantern__ProjectedEdges__Pipeline__IsWorking) {
            await VghLantern__ProjectedEdges__Pipeline__WhenIdle();
        }

        // ------------------------------------------------------
        // AN AUTOMATIC RENDER RE-CHECKS THE HOLD WHEN IT WAKES.
        //
        // A debounce that fired just before a hold was applied may have been
        // waiting in the queue above the whole time. Starting it now would be
        // exactly the work the hold was asked for to stop. A request from a
        // person is never held: it falls straight through.
        // ------------------------------------------------------
        if (isAuto && VghLantern__ProjectedEdges__Pipeline__AutoHolds.size > 0) {
            return { Rendered : 0, Total : 0, WasHeld : true, Keys : [] };
        }

        if (!VghLantern__ProjectedEdges__ConfigAccess__IsEnabled()) return { Rendered : 0, Total : 0, Keys : [] };

        const jobs  =  VghLantern__ProjectedEdges__Pipeline__CollectJobs(false);

        // Already in hand for every view on screen. Show them and finish, so a second
        // press of the button after a redraw is instant rather than a repeat of the
        // whole computation.
        if (jobs.length === 0) {
            VghLantern__ProjectedEdges__Pipeline__IsShown  =  true;
            VghLantern__ProjectedEdges__Pipeline__Refresh();
            // An export or a press that finds the drawing already complete still
            // stores it (v0.10.10): an automatic render no longer does.
            if (!isAuto) VghLantern__ProjectedEdges__Pipeline__FlushStore('Explicit', { MarkDirty : true });
            return { Rendered : 0, Total : 0, Keys : [] };
        }

        // Read before anything is marked as working (v0.10.8): a missing or mistyped
        // Config__Stages number throws with its key named and leaves nothing half
        // started for the queue to wait on.
        const settings  =  VghLantern__ProjectedEdges__Pipeline__ReadStageSettings();

        VghLantern__ProjectedEdges__Pipeline__IsWorking      =  true;
        VghLantern__ProjectedEdges__Pipeline__IsAutoRender   =  isAuto;
        VghLantern__ProjectedEdges__Pipeline__IsShown        =  !VghLantern__ProjectedEdges__Pipeline__UserHidden;
        VghLantern__ProjectedEdges__Pipeline__Abort          =  new AbortController();
        VghLantern__ProjectedEdges__Pipeline__Pace           =  VghLantern__ProjectedEdges__IdleWatch__CreatePace(settings, !isAuto);
        VghLantern__ProjectedEdges__Pipeline__Reason         =  askedReason;
        VghLantern__ProjectedEdges__Pipeline__Listeners      =  (typeof onProgress === 'function') ? [ onProgress ] : [];
        VghLantern__ProjectedEdges__Pipeline__PeakKeptBytes  =  0;

        VghLantern__ProjectedEdges__IdleWatch__Start();                       // <-- Idempotent; the input watch must be on before any quiet is judged

        // What this render will produce, so a surface mounted while it runs - the
        // Drawing Editor's frames, typically - can be recognised as wanting work
        // that is already under way rather than as a reason to throw it away.
        VghLantern__ProjectedEdges__Pipeline__InFlightKeys  =  new Set(jobs.map(function(job) { return job.CacheKey; }));

        // The start is sent at once, never coalesced: a listener counting renders
        // counts IsWorking turning true.
        VghLantern__ProjectedEdges__Pipeline__Emit({
            IsWorking  : true,  IsAutomatic : isAuto, Stage : 2, IsWaiting : false, Phase : '',
            Index      : null,  Total : jobs.length,  ViewKey : null, ViewLabel : null,
            PairsDone  : null,  PairsTotal : null,    Reason : askedReason, Outcome : null
        }, true);

        const signal   =  VghLantern__ProjectedEdges__Pipeline__Abort.signal;
        const done     =  { Keys : [] };
        let   outcome  =  'Failed';

        try {
            // Inside the try, so a fault here still runs the finally. A render left
            // marked as working would hold every later request in the queue.
            const options  =  VghLantern__ProjectedEdges__Projector__BuildOptions();

            // The cpu backend draws in stages; legacy and webgpu find their own cut
            // lines and keep the single pass (trap 6).
            if (VghLantern__ProjectedEdges__Projector__IsStaged(options)) {
                const timings  =  await VghLantern__ProjectedEdges__Pipeline__RunStaged(
                    jobs, options, signal, VghLantern__ProjectedEdges__Pipeline__Pace, done
                );
                VghLantern__ProjectedEdges__Pipeline__LogStagedSummary(jobs.length, timings);
            } else {
                await VghLantern__ProjectedEdges__Pipeline__RunSinglePass(jobs, options, signal, done);
            }

            // Stored once, after every view - after stage 3 in a staged render, so
            // only complete linework is ever stored (trap 3) - and since v0.10.10 only
            // by a render somebody asked for, or one a request promoted: those are
            // the exports, the hotkey and the button, which want the drawing kept.
            // An automatic render only fills the cache; FlushStore writes it when
            // the person leaves the Lantern Editor or saves (see STORING).
            if (!VghLantern__ProjectedEdges__Pipeline__IsAutoRender) {
                VghLantern__ProjectedEdges__Pipeline__FlushStore('Explicit', { MarkDirty : true });
            }

            outcome  =  'Complete';
        } catch (renderError) {
            if (renderError && renderError.name === 'AbortError') outcome  =  'Cancelled';
            throw renderError;
        } finally {
            const wasAutomatic  =  VghLantern__ProjectedEdges__Pipeline__IsAutoRender;   // <-- False once promoted
            const endedReason   =  VghLantern__ProjectedEdges__Pipeline__Reason;
            const partialKeys   =  new Set(VghLantern__ProjectedEdges__Pipeline__PartialCache.keys());

            // Nothing partial outlives its render (trap 2). A finished view is in the
            // result cache already; a cancelled shape is no longer wanted; a failed
            // one must not be left looking finished. The occluders go with them.
            VghLantern__ProjectedEdges__Pipeline__PartialCache.clear();
            VghLantern__ProjectedEdges__Pipeline__KeptOccluders.clear();

            VghLantern__ProjectedEdges__Pipeline__IsWorking     =  false;
            VghLantern__ProjectedEdges__Pipeline__IsAutoRender  =  false;
            VghLantern__ProjectedEdges__Pipeline__Abort         =  null;
            VghLantern__ProjectedEdges__Pipeline__InFlightKeys  =  new Set();
            VghLantern__ProjectedEdges__Pipeline__Pace          =  null;
            VghLantern__ProjectedEdges__Pipeline__Reason        =  null;
            VghLantern__ProjectedEdges__Pipeline__Listeners     =  [];

            // Belt and braces against a placeholder outliving its render. Refresh
            // above already replaces the previews of views that finished; this
            // catches the one that was interrupted, and every one of them if the
            // whole render was abandoned.
            VghLantern__ProjectedEdges__Pipeline__ClearPreviews();

            // Every surface that was showing stage 2's lines is repainted from the
            // result cache alone: the finished drawing, or nothing.
            VghLantern__ProjectedEdges__Pipeline__RefreshKeys(partialKeys);

            // Announced rather than called. The toolbar button needs to re-read its
            // state after every render, including the automatic ones nobody asked
            // for, but it already imports this module - so telling it directly would
            // make the two files import each other. An event costs nothing and keeps
            // the dependency pointing one way.
            window.dispatchEvent(new CustomEvent(VGHLANTERN__PROJECTED_EDGES__CHANGED_EVENT));

            // Before the queue is released, so a render waiting behind this one
            // announces its own start AFTER this end, never the other way round.
            // Sent at once, and nothing queued from this render is sent after it.
            VghLantern__ProjectedEdges__Pipeline__Emit({
                IsWorking  : false, IsAutomatic : wasAutomatic, Stage : null, IsWaiting : false, Phase : '',
                Index      : null,  ViewKey : null, ViewLabel : null, PairsDone : null, PairsTotal : null,
                Reason     : endedReason, Outcome : outcome
            }, true);

            // Last, so every request queued behind this render finds it finished.
            VghLantern__ProjectedEdges__Pipeline__IdleWaiters.splice(0).forEach(function(release) { release(); });
        }

        return { Rendered : done.Keys.length, Total : jobs.length, Keys : done.Keys.slice() };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Draw Every View in One Pass (the legacy and webgpu backends)
    // ------------------------------------------------------------
    // The render as it was before v0.10.8, unchanged: the preview pass, then each
    // view whole, painted as it lands. Reported as stage 2 throughout, since every
    // view is drawn whole and nothing waits for quiet.
    async function VghLantern__ProjectedEdges__Pipeline__RunSinglePass(jobs, options, abortSignal, done) {

        // ------------------------------------------------------
        // PASS ONE. Every view gets a provisional picture before any view
        // gets its linework. The order matters: a viewport showing the old
        // shape while a new one is computed is worse than one showing a
        // rough version of the new shape, and this pass costs around a
        // tenth of what the second one does.
        // ------------------------------------------------------
        await VghLantern__ProjectedEdges__Pipeline__PreviewPass(jobs, options, abortSignal, null);

        for (let i = 0; i < jobs.length; i++) {
            const job     =  jobs[i];
            const report  =  VghLantern__ProjectedEdges__Pipeline__PhaseReporter(job, i, 2);

            report('');
            await VghLantern__ProjectedEdges__Pipeline__RenderOne(job, options, abortSignal, report);
            done.Keys.push(job.CacheKey);

            VghLantern__ProjectedEdges__Pipeline__Refresh();                   // <-- Each view lands as soon as it is ready
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Draw Every View in Stages (the cpu backend, v0.10.8)
    // ------------------------------------------------------------
    // See THE STAGED RENDER at the head of this file. done.Keys gains each view as
    // it completes, so a render cancelled half way still reports what it finished.
    // Returns the timings for the summary line.
    //
    // ONE ENTRY PER VIEW, KEPT FROM STAGE 2. Stage 3 finds the cut lines on the
    // entry stage 2 projected from, never on a fresh GetLantern: with the stage
    // cache on, every view shares one entry and the search runs once; with it off,
    // each view has its own stage, as the single pass did, and a fresh one here
    // would clip against occluders from another stage.
    async function VghLantern__ProjectedEdges__Pipeline__RunStaged(jobs, options, abortSignal, pace, done) {
        const slicer           =  VghLantern__ProjectedEdges__IdleWatch__CreateSlicer(pace, abortSignal);
        const timings          =  { Stage2Ms : 0, WaitMs : 0, Stage3Ms : 0, FromStage3 : 0, PeakKeptBytes : 0, WasPromoted : false };
        const pending          =  [];                                          // <-- Views that still owe their cut lines
        const startedExplicit  =  pace.IsExplicit;                             // <-- For the summary: passive at the start, explicit at the end means promoted

        // ------------------------------------------------------
        // STAGE 2 FIRST. The raster preview of every view, the prime with it.
        // (Stage 1 is the editor's own redraw, not this module's.)
        // ------------------------------------------------------
        await VghLantern__ProjectedEdges__Pipeline__PreviewPass(jobs, options, abortSignal, pace);
        abortSignal.throwIfAborted();

        // ------------------------------------------------------
        // STAGE 2 THEN. Every view without its cut lines, the view on screen
        // first (CollectJobs ordered them). A view whose cut lines are already
        // known is drawn whole and completes here.
        // ------------------------------------------------------
        for (let i = 0; i < jobs.length; i++) {
            const job        =  jobs[i];
            const onPhase    =  VghLantern__ProjectedEdges__Pipeline__PhaseReporter(job, i, 2);
            const report     =  VghLantern__ProjectedEdges__Pipeline__NewReport(options);
            const startedAt  =  performance.now();

            onPhase('');

            const entry  =  await VghLantern__ProjectedEdges__Pipeline__GetLantern(
                job, options, report, slicer, onPhase, false, { Pace : pace }
            );
            abortSignal.throwIfAborted();

            const isWhole      =  !options.NeedsIntersectionEdges || entry.Prepared.HasIntersections;
            const projectedAt  =  performance.now();
            const projection   =  await VghLantern__ProjectedEdges__Projector__ProjectStage2(
                entry.Prepared, job.ViewKey, options,
                { AbortSignal : abortSignal, OnPhase : onPhase, MaxWorkers : pace.ClipWorkers, Slicer : slicer },
                isWhole
            );

            report.Stage2ProjectMs  =  performance.now() - projectedAt;
            report.Stage2Ms         =  performance.now() - startedAt;
            report.Phases           =  projection.Phases.slice();
            timings.Stage2Ms       +=  report.Stage2Ms;

            if (isWhole) {
                report.ProjectMs  =  Math.round(report.Stage2ProjectMs);
                report.TotalMs    =  Math.round(report.Stage2Ms);
                VghLantern__ProjectedEdges__Pipeline__CompleteView(job, projection.Segments, report, done);
                VghLantern__ProjectedEdges__Pipeline__RefreshKeys(new Set([ job.CacheKey ]));
                continue;
            }

            // Partial: on screen at once, and its occluders kept for stage 3.
            VghLantern__ProjectedEdges__Pipeline__PartialCache.set(job.CacheKey, projection.Segments);
            VghLantern__ProjectedEdges__Pipeline__KeptOccluders.set(job.CacheKey, projection.Soup);
            VghLantern__ProjectedEdges__Pipeline__NoteKeptBytes(timings);

            pending.push({ Job : job, Index : i, Entry : entry, Segments : projection.Segments, Report : report });
            VghLantern__ProjectedEdges__Pipeline__RefreshKeys(new Set([ job.CacheKey ]));
        }

        if (pending.length === 0) {
            timings.WasPromoted  =  !startedExplicit && pace.IsExplicit;
            return timings;
        }

        // ------------------------------------------------------
        // STAGE 3. Each view in turn: quiet, the cut lines if its entry has
        // none yet, quiet, its cut lines clipped and added, quiet, painted.
        // A passive render waits at each quiet; an explicit one passes
        // straight through, and a promote ends any wait under way.
        // ------------------------------------------------------
        VghLantern__ProjectedEdges__IdleWatch__SetStage(pace, 3);

        for (let p = 0; p < pending.length; p++) {
            const item     =  pending[p];
            const job      =  item.Job;
            const report   =  item.Report;
            const onPhase  =  VghLantern__ProjectedEdges__Pipeline__PhaseReporter(job, item.Index, 3);

            let workMs  =  0;

            onPhase('');
            await VghLantern__ProjectedEdges__Pipeline__AwaitQuiet(pace, abortSignal, timings);

            // The cut lines, found once per entry: with the stage cache on, only
            // the first view's search runs. PairsDone and PairsTotal follow the
            // worker search shard by shard; the main thread fallback has none.
            if (options.NeedsIntersectionEdges && !item.Entry.Prepared.HasIntersections) {
                const searchedAt  =  performance.now();

                await VghLantern__ProjectedEdges__Pipeline__FindCutLines(item.Entry, options, report, slicer, onPhase, {
                    Pace        : pace,
                    OnShardDone : function(pairsDone, pairsTotal) {
                        VghLantern__ProjectedEdges__Pipeline__Emit({ PairsDone : pairsDone, PairsTotal : pairsTotal });
                    }
                });

                workMs  +=  performance.now() - searchedAt;
                VghLantern__ProjectedEdges__Pipeline__Emit({ PairsDone : null, PairsTotal : null });

                await VghLantern__ProjectedEdges__Pipeline__AwaitQuiet(pace, abortSignal, timings);
            }

            // The pooled clip copies the occluders to every worker on the main
            // thread, which is why the quiet above comes before it and not after.
            const soup  =  VghLantern__ProjectedEdges__Pipeline__KeptOccluders.get(job.CacheKey);
            if (!soup && item.Entry.Prepared.IntersectionEdges && item.Entry.Prepared.IntersectionEdges.length > 0) {
                throw new Error('[VghLantern ProjectedEdges] The occluders kept for ' + job.ViewKey +
                                ' are missing, so its cut lines cannot be clipped.');
            }

            const clippedAt  =  performance.now();
            const cut        =  await VghLantern__ProjectedEdges__Projector__ProjectCutLines(
                item.Entry.Prepared, soup, job.ViewKey, options,
                { AbortSignal : abortSignal, OnPhase : onPhase, MaxWorkers : pace.ClipWorkers, Slicer : slicer }
            );
            const clipMs     =  performance.now() - clippedAt;

            workMs  +=  clipMs;
            timings.Stage3Ms    +=  workMs;
            timings.FromStage3  +=  1;

            report.ProjectMs  =  Math.round(report.Stage2ProjectMs + clipMs);
            report.TotalMs    =  Math.round(report.Stage2Ms + workMs);
            report.Phases     =  report.Phases.concat(cut.Phases);

            // Complete now, so the drawing is in the result cache even if the paint
            // below never comes (a hold, an edit): only the painting waits.
            VghLantern__ProjectedEdges__Pipeline__CompleteView(
                job, VghLantern__ProjectedEdges__Pipeline__JoinSegments(item.Segments, cut.Segments), report, done
            );

            await VghLantern__ProjectedEdges__Pipeline__AwaitQuiet(pace, abortSignal, timings);
            VghLantern__ProjectedEdges__Pipeline__RefreshKeys(new Set([ job.CacheKey ]));
        }

        timings.WasPromoted  =  !startedExplicit && pace.IsExplicit;
        return timings;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | A Fresh Per View Report, as RenderOne Starts One
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__Pipeline__NewReport(options) {
        return {
            Backend : options.Backend, StageReused : false, StageMs : 0, Triangles : 0,
            BvhMs : 0, BvhCount : 0, PrepareMs : 0, PrepareReused : false, PreviewMs : 0
        };
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Find the Cut Lines on the Entry Stage 2 Used
    // ------------------------------------------------------------
    // GetLantern's intersection step, on a given entry, filling the report the same
    // way so the view's log line reads as it always has: the search's time is added
    // to any preparing stage 2 did for this view.
    async function VghLantern__ProjectedEdges__Pipeline__FindCutLines(entry, options, report, slicer, onPhase, run) {
        const startedAt  =  performance.now();

        await VghLantern__ProjectedEdges__Projector__PrepareIntersections(entry.Prepared, options, slicer, onPhase, run);

        const searchMs  =  Math.round(performance.now() - startedAt);

        report.PrepareMs      =  (report.PrepareReused ? 0 : (report.PrepareMs || 0)) + searchMs;
        report.PrepareReused  =  false;
        report.SampledCount   =  entry.Prepared.TriangleCount;
        report.CutLineCount   =  entry.Prepared.Report.IntersectionCount;
        report.PairsTested    =  entry.Prepared.Report.PairsTested;
        report.PairsSkipped   =  entry.Prepared.Report.PairsSkipped;
        report.SelfReused     =  entry.Prepared.Report.SelfReused;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Wait for Quiet Input, in a Passive Stage 3 Only
    // ------------------------------------------------------------
    // IsWaiting is true for exactly as long as the wait lasts. When input is
    // already still the wait ends in the same task and the coalesced event never
    // shows it. Rejects with an AbortError the moment the render is cancelled.
    async function VghLantern__ProjectedEdges__Pipeline__AwaitQuiet(pace, abortSignal, timings) {
        abortSignal.throwIfAborted();
        if (pace.IsExplicit) return;

        const startedAt  =  performance.now();
        VghLantern__ProjectedEdges__Pipeline__Emit({ IsWaiting : true, Phase : '' });

        await VghLantern__ProjectedEdges__IdleWatch__WaitForQuiet(pace, abortSignal);

        timings.WaitMs  +=  performance.now() - startedAt;
        VghLantern__ProjectedEdges__Pipeline__Emit({ IsWaiting : false });
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | A View's Phase Callback, Feeding the Detail
    // ------------------------------------------------------------
    // Each call names the view in hand and its phase; the event goes out at most
    // once a frame (Emit). index counts from 0 here and from 1 in the detail.
    function VghLantern__ProjectedEdges__Pipeline__PhaseReporter(job, index, stage) {
        return function(phase) {
            VghLantern__ProjectedEdges__Pipeline__Emit({
                Stage     : stage,
                IsWaiting : false,
                Index     : index + 1,
                ViewKey   : job.ViewKey,
                ViewLabel : job.ViewLabel,
                Phase     : phase || ''
            });
        };
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Write a Complete View to the Result Cache
    // ------------------------------------------------------------
    // The one place the staged render writes the drawing. Its partial entry and
    // kept occluders go at the same moment, so a view is never both.
    function VghLantern__ProjectedEdges__Pipeline__CompleteView(job, segments, report, done) {
        VghLantern__ProjectedEdges__Pipeline__LogCost(job.ViewKey, report, segments);

        const performanceCfg  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        VghLantern__ProjectedEdges__Pipeline__ResultCache.set(job.CacheKey, segments);
        VghLantern__ProjectedEdges__Pipeline__Bound(
            VghLantern__ProjectedEdges__Pipeline__ResultCache,
            (typeof performanceCfg.MaxCachedResults === 'number') ? performanceCfg.MaxCachedResults : DEFAULT_MAX_RESULTS
        );

        VghLantern__ProjectedEdges__Pipeline__PartialCache.delete(job.CacheKey);
        VghLantern__ProjectedEdges__Pipeline__KeptOccluders.delete(job.CacheKey);

        done.Keys.push(job.CacheKey);
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Stage 2's Segments Followed by Stage 3's
    // ------------------------------------------------------------
    // Followed, in that order, because that is the single pass's order: its edges
    // are the stage edges then the cut lines, clipped one by one.
    function VghLantern__ProjectedEdges__Pipeline__JoinSegments(first, second) {
        if (!second || second.length === 0) return first;
        if (!first  || first.length  === 0) return second;

        const joined  =  new Float32Array(first.length + second.length);
        joined.set(first, 0);
        joined.set(second, first.length);

        return joined;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | The Occluder Bytes Kept Right Now
    // ------------------------------------------------------------
    // Up to one soup per view is alive between stage 2 and stage 3, and on a big
    // lantern that is real memory. Read by the summary line and by Debug.Stats.
    function VghLantern__ProjectedEdges__Pipeline__KeptBytes() {
        let bytes  =  0;

        VghLantern__ProjectedEdges__Pipeline__KeptOccluders.forEach(function(soup) {
            bytes  +=  VghLantern__ProjectedEdges__Projector__OccluderBytes(soup);
        });

        return bytes;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Note the Peak of the Occluder Bytes Kept
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__Pipeline__NoteKeptBytes(timings) {
        const bytes  =  VghLantern__ProjectedEdges__Pipeline__KeptBytes();

        if (bytes > timings.PeakKeptBytes) timings.PeakKeptBytes  =  bytes;
        if (bytes > VghLantern__ProjectedEdges__Pipeline__PeakKeptBytes) VghLantern__ProjectedEdges__Pipeline__PeakKeptBytes  =  bytes;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Repaint Only the Surfaces Showing Given Keys
    // ------------------------------------------------------------
    // Refresh repaints every live surface, which rebuilds every path. The staged
    // render paints one view at a time, so it repaints only the surfaces drawing
    // that view: the rest are already right.
    function VghLantern__ProjectedEdges__Pipeline__RefreshKeys(cacheKeys) {
        if (!cacheKeys || cacheKeys.size === 0) return;

        VghLantern__ProjectedEdges__Pipeline__LiveList().forEach(function(surface) {
            const cacheKey  =  VghLantern__ProjectedEdges__Pipeline__KeyFor(surface);
            if (cacheKey && cacheKeys.has(cacheKey)) VghLantern__ProjectedEdges__Pipeline__PaintOne(surface);
        });
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | One Line Summing Up a Staged Render
    // ------------------------------------------------------------
    // Beside the per view lines, which keep the format the timing scripts read.
    // Deliberately not shaped like one of them ('staged render', not a view key),
    // so a script matching view lines never mistakes it for a view.
    function VghLantern__ProjectedEdges__Pipeline__LogStagedSummary(viewCount, timings) {
        if (!timings || !VghLantern__ProjectedEdges__ConfigAccess__LogTimings()) return;

        console.log(
            '[VghLantern ProjectedEdges] staged render | ' + viewCount + ' views, ' +
            timings.FromStage3 + ' finished in stage 3' +
            ' | stage 2 ' + Math.round(timings.Stage2Ms) + ' ms' +
            ' | waited ' + Math.round(timings.WaitMs) + ' ms' +
            ' | stage 3 ' + Math.round(timings.Stage3Ms) + ' ms' +
            ' | kept occluders peak ' + (timings.PeakKeptBytes / 1048576).toFixed(1) + ' MB' +
            (timings.WasPromoted ? ' | promoted' : '')
        );
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Read the Config__Stages Numbers, Every One Required
    // ------------------------------------------------------------
    // JSON trumps JS: no number here has a fallback. A missing or nonsense value
    // throws with its key named, the first time a render reads it.
    function VghLantern__ProjectedEdges__Pipeline__ReadStageSettings() {
        return {
            Stage2   : {
                SliceMs     : VghLantern__ProjectedEdges__ConfigAccess__RequireNumber('Stages', 'Stage2.SliceMs', 1),
                MaxWorkers  : VghLantern__ProjectedEdges__ConfigAccess__RequireWholeNumber('Stages', 'Stage2.MaxWorkers', 1)
            },
            Stage3   : {
                IdleAfterMs : VghLantern__ProjectedEdges__ConfigAccess__RequireNumber('Stages', 'Stage3.IdleAfterMs', 0),
                IdleSliceMs : VghLantern__ProjectedEdges__ConfigAccess__RequireNumber('Stages', 'Stage3.IdleSliceMs', 1),
                MaxWorkers  : VghLantern__ProjectedEdges__ConfigAccess__RequireWholeNumber('Stages', 'Stage3.MaxWorkers', 1)
            },
            Explicit : {
                SliceMs     : VghLantern__ProjectedEdges__ConfigAccess__RequireNumber('Stages', 'Explicit.SliceMs', 1),
                MaxWorkers  : VghLantern__ProjectedEdges__ConfigAccess__RequireWholeNumber('Stages', 'Explicit.MaxWorkers', 1)
            }
        };
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Join or Cancel a Passive Render for a Person's Request
    // ------------------------------------------------------------
    // See RenderAll. Covered means every view this request is missing is among
    // the keys the render in progress is producing. Called without an await
    // between it and the queue, so the render cannot end in between.
    function VghLantern__ProjectedEdges__Pipeline__JoinOrCancel(onProgress, reason) {
        const pace  =  VghLantern__ProjectedEdges__Pipeline__Pace;

        if (!VghLantern__ProjectedEdges__Pipeline__IsWorking ||
            !VghLantern__ProjectedEdges__Pipeline__IsAutoRender ||
            !pace || pace.IsExplicit) return;

        const wanted   =  VghLantern__ProjectedEdges__Pipeline__CollectJobs(false);
        const covered  =  wanted.every(function(job) {
            return VghLantern__ProjectedEdges__Pipeline__InFlightKeys.has(job.CacheKey);
        });

        if (!covered) {
            VghLantern__ProjectedEdges__Pipeline__Supersede();
            return;
        }

        // PROMOTED. No longer automatic, so a pause will not cancel it (the
        // person waiting on it must get it); the request's progress joins it; the
        // pace turns explicit and tells every wait, slicer and search under way.
        VghLantern__ProjectedEdges__Pipeline__IsAutoRender  =  false;
        VghLantern__ProjectedEdges__Pipeline__Reason        =  reason;
        if (typeof onProgress === 'function') VghLantern__ProjectedEdges__Pipeline__Listeners.push(onProgress);

        VghLantern__ProjectedEdges__IdleWatch__Promote(pace);

        VghLantern__ProjectedEdges__Pipeline__Emit({ IsAutomatic : false, IsWaiting : false, Reason : reason }, true);
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Resolve Once No Render Is in Progress
    // ------------------------------------------------------------
    // Settles whether the render in progress succeeds, fails or is cancelled, because
    // its finally releases the queue on every path. A caller must still re-check
    // IsWorking afterwards: another queued request may have started in between.
    function VghLantern__ProjectedEdges__Pipeline__WhenIdle() {
        if (!VghLantern__ProjectedEdges__Pipeline__IsWorking) return Promise.resolve();

        return new Promise(function(resolve) {
            VghLantern__ProjectedEdges__Pipeline__IdleWaiters.push(resolve);
        });
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Whether the Render in Progress Already Covers What Is Wanted
    // ------------------------------------------------------------
    // True when every live surface's wanted linework is either in hand or among the
    // keys the render in progress is producing. A surface that has only just been
    // mounted for the SAME lantern - the Drawing Editor's three frames, opened while
    // the Lantern Editor's render is still running - is waiting on that render, not
    // a reason to cancel it. Both sides are captured keys (v0.10.7): WantedKey from
    // the surface's last Sync, InFlightKeys from the jobs, which come from the same.
    function VghLantern__ProjectedEdges__Pipeline__IsWantedInFlight() {
        const live  =  VghLantern__ProjectedEdges__Pipeline__LiveList();

        for (let i = 0; i < live.length; i++) {
            const state   =  live[i][SURFACE_STATE_KEY];
            const wanted  =  state ? state.WantedKey : null;

            if (!wanted || VghLantern__ProjectedEdges__Pipeline__ResultCache.has(wanted)) continue;
            if (!VghLantern__ProjectedEdges__Pipeline__InFlightKeys.has(wanted)) return false;
        }

        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Keep the Drawing Up To Date Without Being Asked
    // ------------------------------------------------------------
    // The realtime loop. Called after every 2D render, which is to say after every
    // change to the lantern, and it decides whether anything needs doing.
    //
    // THE DEBOUNCE IS THE WHOLE DESIGN. Dragging a dimension emits a render per
    // frame, and starting a projection on each one would be a queue of work whose
    // every entry is obsolete before it finishes. So each change pushes the start
    // back, and a projection begins only once the lantern has been still for a
    // moment. A change arriving mid-render aborts it: the result would have been
    // for a shape that no longer exists.
    //
    // The cost of being wrong in the cautious direction is one wasted render. The
    // cost of being wrong the other way is linework that disagrees with the model,
    // which is the one failure this feature must never have.
    function VghLantern__ProjectedEdges__Pipeline__ScheduleAuto() {
        const render  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Render');
        if (render.Realtime === false) return;

        const delay  =  (typeof render.RealtimeDebounceMs === 'number') ? render.RealtimeDebounceMs : 160;

        if (VghLantern__ProjectedEdges__Pipeline__AutoTimer !== null) {
            window.clearTimeout(VghLantern__ProjectedEdges__Pipeline__AutoTimer);
            VghLantern__ProjectedEdges__Pipeline__AutoTimer  =  null;
        }

        // Held: nothing starts by itself. The surfaces keep their WantedKey, so
        // releasing the last hold can tell whether a render is owed (SetAutoRenderHeld).
        // A held request is deferred, never lost - the v0.10.2 rule still stands.
        if (VghLantern__ProjectedEdges__Pipeline__AutoHolds.size > 0) return;

        // Whatever is in flight is for the wrong shape ONLY if it is not producing
        // what the surfaces now want. Stopping a stale render frees the workers
        // immediately rather than at the end of a run nobody wants. But a surface
        // mounted for the lantern already being rendered - opening the Drawing
        // Editor while the Lantern Editor's render runs - wants exactly that render,
        // and cancelling it (28-Oct-2026) threw away seconds of work only to start
        // the same work again from nothing.
        if (VghLantern__ProjectedEdges__Pipeline__IsWorking &&
            !VghLantern__ProjectedEdges__Pipeline__IsWantedInFlight()) {
            VghLantern__ProjectedEdges__Pipeline__Supersede();
        }

        // Set even when the render in progress covers everything: it queues behind
        // that render and finds nothing left to do, and if that render is cancelled
        // for a newer shape after all, this is what draws the newer shape.
        VghLantern__ProjectedEdges__Pipeline__AutoTimer  =  window.setTimeout(function() {
            VghLantern__ProjectedEdges__Pipeline__AutoTimer  =  null;

            void VghLantern__ProjectedEdges__Pipeline__RenderAll(null, true).catch(function(autoError) {
                if (autoError && autoError.name === 'AbortError') return;      // <-- Superseded by a newer change, which is normal
                console.error('[VghLantern ProjectedEdges] Automatic render failed:', autoError);
            });
        }, delay);
    }
    // ------------------------------------------------------------


    // FUNCTION | Stop a Render in Progress, Because Somebody Asked
    // ------------------------------------------------------------
    // Views already finished keep their results; the one in flight is abandoned at
    // its next yield point.
    //
    // The public Cancel is a person's (the console's Debug.Cancel, or a control
    // that offers one), and it is counted (v0.10.8): EnsureRendered passes a
    // person's cancel on to its caller, but renders again after an edit's, which
    // is Supersede below and is not counted. Before v0.10.8 the two were one call
    // and a gate could not tell "stop" from "the lantern moved on".
    export function VghLantern__ProjectedEdges__Pipeline__Cancel() {
        if (!VghLantern__ProjectedEdges__Pipeline__Abort) return;

        VghLantern__ProjectedEdges__Pipeline__CancelAsks++;
        VghLantern__ProjectedEdges__Pipeline__Abort.abort();
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Stop a Render in Progress, Because It Is Out of Date
    // ------------------------------------------------------------
    // The module's own cancels: an edit for a newer shape (ScheduleAuto), a
    // person's request another shape (JoinOrCancel) and the pause (SetAutoRenderHeld).
    // The same abort as Cancel, uncounted. No reason is passed to abort(): the
    // signal would then throw that reason instead of an AbortError, and every
    // catch in this folder tells a cancel from a fault by the AbortError's name.
    function VghLantern__ProjectedEdges__Pipeline__Supersede() {
        if (VghLantern__ProjectedEdges__Pipeline__Abort) VghLantern__ProjectedEdges__Pipeline__Abort.abort();
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Whether Any Live Surface Is Owed Linework
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__Pipeline__IsAnyWantedMissing() {
        const live  =  VghLantern__ProjectedEdges__Pipeline__LiveList();

        for (let i = 0; i < live.length; i++) {
            const state   =  live[i][SURFACE_STATE_KEY];
            const wanted  =  state ? state.WantedKey : null;
            if (wanted && !VghLantern__ProjectedEdges__Pipeline__ResultCache.has(wanted)) return true;
        }

        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hold or Release Automatic Renders, Per Reason
    // ------------------------------------------------------------
    // Added 26-Nov-2026 for the Lantern Editor's pause toggle (Adam: "add a toggle
    // to pause the drawings regernation so when someone is using it they can hit
    // pause to make the configurator feel less sticky"). This module still knows
    // nothing about the editor: a caller names its own reason, and the realtime
    // loop stays held while ANY reason does - the same per-reason idea as the 3D
    // ground grid suppression, so two callers can never release each other's hold.
    //
    // What a hold does, and what it deliberately does not:
    //   - ScheduleAuto starts nothing, and an automatic render waiting in the
    //     queue returns without rendering when it wakes (RenderAll).
    //   - The first hold cancels the render in progress ONLY if ScheduleAuto
    //     started it. A render somebody asked for - the Render Lines or Drawing
    //     Editor button, ForceRender, the Preview and Send gate - is never
    //     cancelled and never held: a person waiting on it must get it.
    //   - Releasing the last hold renders what the surfaces are owed, once,
    //     through the normal debounce, so nothing asked for during the hold is
    //     lost (the v0.10.2 rule: never refuse or lose a request).
    export function VghLantern__ProjectedEdges__Pipeline__SetAutoRenderHeld(reasonKey, isHeld) {
        if (typeof reasonKey !== 'string' || reasonKey.length === 0) return;

        const wasHeld  =  VghLantern__ProjectedEdges__Pipeline__AutoHolds.size > 0;

        if (isHeld === true) {
            VghLantern__ProjectedEdges__Pipeline__AutoHolds.add(reasonKey);
        } else {
            VghLantern__ProjectedEdges__Pipeline__AutoHolds.delete(reasonKey);
        }

        const isHeldNow  =  VghLantern__ProjectedEdges__Pipeline__AutoHolds.size > 0;

        // The detail's IsHeld follows the hold at once (v0.10.8), working or not.
        // Outcome belongs to a render's last event only, so it is cleared here.
        if (wasHeld !== isHeldNow) {
            VghLantern__ProjectedEdges__Pipeline__Emit({ Outcome : null }, true);
        }

        if (!wasHeld && isHeldNow) {
            if (VghLantern__ProjectedEdges__Pipeline__AutoTimer !== null) {
                window.clearTimeout(VghLantern__ProjectedEdges__Pipeline__AutoTimer);
                VghLantern__ProjectedEdges__Pipeline__AutoTimer  =  null;
            }

            // The abort lands at the slicer's next tick, between two mesh pairs,
            // which is what gives the interface back within a pair rather than
            // at the end of the whole intersection pass.
            if (VghLantern__ProjectedEdges__Pipeline__IsWorking &&
                VghLantern__ProjectedEdges__Pipeline__IsAutoRender) {
                VghLantern__ProjectedEdges__Pipeline__Supersede();
            }
            return;
        }

        if (wasHeld && !isHeldNow && VghLantern__ProjectedEdges__Pipeline__IsAnyWantedMissing()) {
            VghLantern__ProjectedEdges__Pipeline__ScheduleAuto();
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether Automatic Renders Are Currently Held
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__Pipeline__IsAutoRenderHeld() {
        return VghLantern__ProjectedEdges__Pipeline__AutoHolds.size > 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether a Render Is in Progress, Cheaply
    // ------------------------------------------------------------
    // Status() answers the same question but collects every job to do it, which
    // serialises the lantern; a listener that only needs the flag should not pay that.
    export function VghLantern__ProjectedEdges__Pipeline__IsRenderWorking() {
        return VghLantern__ProjectedEdges__Pipeline__IsWorking;
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether the Render in Progress Is One Somebody Asked For
    // ------------------------------------------------------------
    // v0.10.8. The toolbar button is held only by such a render: while the realtime
    // loop's own render runs it stays pressable, so a press can promote it (stage 3
    // waits for quiet input, so a passive render lasts long enough that a person
    // will want to hurry it). Read from the two flags RenderAll and the promote set
    // together, with no await between, so it is never a step behind either.
    export function VghLantern__ProjectedEdges__Pipeline__IsExplicitRenderWorking() {
        return VghLantern__ProjectedEdges__Pipeline__IsWorking && !VghLantern__ProjectedEdges__Pipeline__IsAutoRender;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Persistence
// -----------------------------------------------------------------------------

    // SUB HELPER FUNCTION | Best Effort Description of Who Rendered This, and With What
    // ------------------------------------------------------------
    // Every lookup here is optional and guarded. This information is recorded for a
    // human reading the file in a year's time, so a missing signed-in user is worth
    // an 'unknown' in the meta block and is never worth failing a save over.
    function VghLantern__ProjectedEdges__Pipeline__RenderMeta(backend, fingerprint) {
        const meta  =  {
            Backend     : backend || 'unknown',
            Fingerprint : fingerprint || null,
            RenderedBy  : 'unknown',
            AppVersion  : 'unknown'
        };

        try {
            const session  =  window.VghLantern__UserLogin__SessionManager;
            const user     =  session && typeof session.VghLantern__UserLogin__GetCurrentUser === 'function'
                ? session.VghLantern__UserLogin__GetCurrentUser()
                : null;

            if (user) meta.RenderedBy  =  user.DisplayName || user.FullName || user.Name || user.UserName || 'unknown';
        } catch (userError) { /* not signed in, or no session manager */ }

        try {
            const loader  =  window.VghLantern__AppCore__ConfigLoader;
            const section =  loader && typeof loader.VghLantern__ConfigLoader__GetSection === 'function'
                ? loader.VghLantern__ConfigLoader__GetSection('Application')
                : null;

            if (section && section['VghLantern__Application__Config__AppVersion']) {
                meta.AppVersion  =  section['VghLantern__Application__Config__AppVersion'];
            }
        } catch (configError) { /* config not resolved yet */ }

        return meta;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Project Block for a Lantern's Rendered Linework
    // ------------------------------------------------------------
    // Returns null when there is nothing worth writing, which the caller should
    // treat as "leave whatever is already in the file alone" rather than as "erase
    // it". A session that opened a project and never pressed render must not strip
    // out linework somebody else rendered last week.
    export function VghLantern__ProjectedEdges__Pipeline__ExportForProject(lantern, limits) {
        const stageKey  =  VghLantern__ProjectedEdges__Pipeline__StageKey(lantern);
        if (stageKey === null) return null;

        const fingerprint  =  VghLantern__ProjectedEdges__LineworkStore__Fingerprint(stageKey);
        const entries      =  [];

        VghLantern__ProjectedEdges__Pipeline__ResultCache.forEach(function(segments, cacheKey) {
            const divider  =  cacheKey.indexOf('|');
            if (divider < 0) return;
            if (cacheKey.slice(divider + 1) !== stageKey) return;

            entries.push({ ViewKey : cacheKey.slice(0, divider), Segments : segments });
        });

        if (entries.length === 0) return null;

        const options  =  VghLantern__ProjectedEdges__Projector__BuildOptions();

        return VghLantern__ProjectedEdges__LineworkStore__Serialise(
            entries,
            VghLantern__ProjectedEdges__Pipeline__RenderMeta(options.Backend, fingerprint),
            limits
        );
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Whether a Lantern Object Belongs to the Open Project
    // ------------------------------------------------------------
    // Added 26-Nov-2026. The Lantern Editor's paused drawings render a deep CLONE
    // of the lantern, so a render of that clone (Render Lines or Alt+Shift+R while
    // paused) must not write a block nobody will save and then mark the project
    // dirty, queueing a save of nothing. Identity, not equality: the clone is
    // equal by value to the lantern it was taken from. The same check turns away
    // any other stale reference.
    function VghLantern__ProjectedEdges__Pipeline__IsProjectLantern(lantern) {
        const state  =  window.VghLantern__AppCore__StateManager;
        if (!state || typeof state.VghLantern__StateManager__GetState !== 'function') return false;

        const project   =  state.VghLantern__StateManager__GetState().currentProject;
        const lanterns  =  project ? project['VghLantern__ProjectFile__Lanterns'] : null;

        return Array.isArray(lanterns) && lanterns.indexOf(lantern) !== -1;
    }
    // ------------------------------------------------------------


    // FUNCTION | Write Rendered Linework Onto Its Lantern and Ask for a Save
    // ------------------------------------------------------------
    // Called at the end of a render. The lantern object handed to this module during
    // a 2D render is the SAME object held in the loaded project, so writing the block
    // onto it puts it in the file; marking the state dirty is what schedules the
    // autosave that carries it to disk. A lantern the project does not hold is
    // skipped quietly (IsProjectLantern).
    //
    // Nothing here throws. Failing to store linework costs a re-render next session,
    // which is now a second or two, and is never worth interrupting a render that
    // has already succeeded and is already on screen.
    //
    // stageKey is the key the render captured at Sync (v0.10.7). The live lantern
    // may have moved on while the render ran, and the block's fingerprint is taken
    // from the live lantern, so it is stored only while the two keys still agree.
    // Otherwise the result stays cached under its own key and the file is left
    // alone: the render for the shape the lantern has now will store that one.
    //
    // markDirty (v0.10.10) is false when the caller saves straight afterwards (Ctrl+S),
    // so the write does not also queue an autosave of the same project.
    function VghLantern__ProjectedEdges__Pipeline__StoreOnLantern(lantern, stageKey, markDirty) {
        const persistence  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Persistence');
        if (persistence.Enabled === false || !lantern) return false;
        if (!VghLantern__ProjectedEdges__Pipeline__IsProjectLantern(lantern)) return false;

        if (VghLantern__ProjectedEdges__Pipeline__StageKey(lantern) !== stageKey) {
            if (VghLantern__ProjectedEdges__ConfigAccess__LogTimings()) {
                console.log('[VghLantern ProjectedEdges] Not stored with the project: the lantern changed while ' +
                            'this drawing was made. It stays on hand; the render of the new shape stores its own.');
            }
            return false;
        }

        try {
            const block  =  VghLantern__ProjectedEdges__Pipeline__ExportForProject(lantern, {
                MaxSegmentsPerView : persistence.MaxSegmentsPerView,
                MaxKilobytes       : persistence.MaxKilobytes
            });
            if (!block) return false;

            lantern[VghLantern__ProjectedEdges__LineworkStore__BlockName()]  =  block;

            const state  =  window.VghLantern__AppCore__StateManager;
            if (markDirty !== false && state && typeof state.VghLantern__StateManager__MarkDirty === 'function') {
                state.VghLantern__StateManager__MarkDirty();
            }

            console.log('[VghLantern ProjectedEdges] Stored with the project: ' +
                        VghLantern__ProjectedEdges__LineworkStore__DescribeBlock(block));
            return true;
        } catch (storeError) {
            console.warn('[VghLantern ProjectedEdges] Could not store linework with the project:', storeError);
            return false;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Store Complete Linework on the Project's Lanterns
    // ------------------------------------------------------------
    // STORING (04-Dec-2026, v0.10.10, the progressive renderer's Build 5). Until
    // v0.10.9 every complete render stored its block (up to MaxKilobytes) and marked
    // the project dirty, so every slider run ended in an autosave carrying it. Now an
    // automatic render only fills the result cache, and this writes the blocks when
    // they are wanted: on leaving the Lantern Editor, on Ctrl+S and a metadata save
    // (the callers in Init and ProjectActions), and at the end of an explicit render.
    //
    // It works from the cache, not from a list of renders, so a shape reached again
    // by editing back to it is stored too. For each lantern the open project holds:
    // its live key, every enabled view of that key complete in the result cache, and
    // a block that is missing or made for another shape. It never starts a render,
    // never waits for one, and stores nothing while any hold stands (the Lantern
    // Editor's pause): a paused pane shows a snapshot, not the lantern being edited.
    //
    // reason is for the console only ('LeaveEditor', 'Save', 'Explicit'). options:
    // { MarkDirty : false } when the caller saves straight afterwards. Returns the
    // number of lanterns stored. Nothing here throws.
    export function VghLantern__ProjectedEdges__Pipeline__FlushStore(reason, options) {
        try {
            if (VghLantern__ProjectedEdges__Pipeline__ResultCache.size === 0) return 0;
            if (VghLantern__ProjectedEdges__Pipeline__AutoHolds.size > 0) return 0;

            const persistence  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Persistence');
            if (persistence.Enabled === false) return 0;

            const state     =  window.VghLantern__AppCore__StateManager;
            if (!state || typeof state.VghLantern__StateManager__GetState !== 'function') return 0;
            const project   =  state.VghLantern__StateManager__GetState().currentProject;
            const lanterns  =  project ? project['VghLantern__ProjectFile__Lanterns'] : null;
            if (!Array.isArray(lanterns)) return 0;

            const configured  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Meta').Views;
            const viewKeys    =  (Array.isArray(configured) ? configured : []).filter(function(viewKey) {
                return VghLantern__ProjectedEdges__ConfigAccess__IsViewEnabled(viewKey) &&
                       VghLantern__ProjectedEdges__Projector__IsViewSupported(viewKey);
            });
            if (viewKeys.length === 0) return 0;

            const markDirty  =  !(options && options.MarkDirty === false);
            const blockName  =  VghLantern__ProjectedEdges__LineworkStore__BlockName();
            let   stored     =  0;

            lanterns.forEach(function(lantern) {
                if (!lantern || typeof lantern !== 'object') return;

                const stageKey  =  VghLantern__ProjectedEdges__Pipeline__StageKey(lantern);
                if (stageKey === null) return;

                const complete  =  viewKeys.every(function(viewKey) {
                    return VghLantern__ProjectedEdges__Pipeline__ResultCache.has(viewKey + '|' + stageKey);
                });
                if (!complete) return;

                const block  =  lantern[blockName];
                if (block && block.Meta &&
                    block.Meta.LanternFingerprint === VghLantern__ProjectedEdges__LineworkStore__Fingerprint(stageKey)) return;

                if (VghLantern__ProjectedEdges__Pipeline__StoreOnLantern(lantern, stageKey, markDirty)) stored++;
            });

            if (stored > 0 && VghLantern__ProjectedEdges__ConfigAccess__LogTimings()) {
                console.log('[VghLantern ProjectedEdges] FlushStore (' + reason + '): stored ' + stored + ' lantern(s).');
            }
            return stored;
        } catch (flushError) {
            console.warn('[VghLantern ProjectedEdges] FlushStore failed; nothing is lost but a stored drawing:', flushError);
            return 0;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Drop a Stored Block Made for Another Shape, After an Edit
    // ------------------------------------------------------------
    // v0.10.10. An edit changes the lantern in place, and its stored block, made for
    // the shape before, stays on it: it is ignored on load (RestoreStored compares
    // its fingerprint), yet every autosave still sent it, up to MaxKilobytes a
    // lantern on each slider step. Called on every lanternUpdated (Bootstrap), it
    // deletes the PROPERTY from the open project's lantern and never touches the
    // block object, which a paused snapshot may still hold by reference. The drawing
    // itself stays in the result cache, so editing back to the stored shape and then
    // leaving the editor stores it again (FlushStore). Config
    // Persistence.StripStaleOnEdit false keeps the old behaviour. Returns true when a
    // block was dropped. Nothing here throws.
    export function VghLantern__ProjectedEdges__Pipeline__StripStaleBlock(lantern) {
        try {
            if (!lantern || typeof lantern !== 'object') return false;

            const blockName  =  VghLantern__ProjectedEdges__LineworkStore__BlockName();
            const block      =  lantern[blockName];
            if (!block) return false;

            if (VghLantern__ProjectedEdges__ConfigAccess__Section('Persistence').StripStaleOnEdit !== true) return false;
            if (!VghLantern__ProjectedEdges__Pipeline__IsProjectLantern(lantern)) return false;

            const stageKey  =  VghLantern__ProjectedEdges__Pipeline__StageKey(lantern);
            if (stageKey === null) return false;

            const meta  =  block.Meta;
            if (meta && meta.LanternFingerprint === VghLantern__ProjectedEdges__LineworkStore__Fingerprint(stageKey)) return false;

            delete lantern[blockName];
            return true;
        } catch (stripError) {
            console.warn('[VghLantern ProjectedEdges] Could not check the stored block after an edit:', stripError);
            return false;
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Recover a Lantern's Stored Linework, Once
    // ------------------------------------------------------------
    // Runs on every 2D render, so it has to be cheap and it has to be idempotent.
    // The guard is the cache itself: if this lantern's views are already in hand,
    // whether from a render or from an earlier restore, there is nothing to do.
    //
    // The block is read from the live lantern, which is where it is stored; the
    // shape it must match is the snapshot Sync captured (v0.10.7), so a restored
    // drawing lands under the same key the surface wants.
    function VghLantern__ProjectedEdges__Pipeline__RestoreStored(lantern, snapshot) {
        const persistence  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Persistence');
        if (persistence.RestoreOnLoad === false) return;

        const block  =  lantern[VghLantern__ProjectedEdges__LineworkStore__BlockName()];
        if (!block) return;

        const stageKey  =  VghLantern__ProjectedEdges__Pipeline__StageKey(snapshot);
        if (stageKey === null) return;

        // Already known, from this session or a previous restore.
        if (VghLantern__ProjectedEdges__Pipeline__ResultCache.has('plan|' + stageKey) ||
            VghLantern__ProjectedEdges__Pipeline__RestoredKeys.has(stageKey)) return;

        VghLantern__ProjectedEdges__Pipeline__RestoredKeys.add(stageKey);

        // Bounded like the caches. Every edit to a lantern carrying a stored block
        // is a new shape and lands here, and each key is the lantern's whole JSON
        // (two to three kilobytes): unbounded, a long editing session kept every
        // shape it ever passed through. Forgetting an old key costs at most one more
        // cheap attempt to restore a block that will be refused again.
        const performanceCfg  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        VghLantern__ProjectedEdges__Pipeline__Bound(
            VghLantern__ProjectedEdges__Pipeline__RestoredKeys,
            (typeof performanceCfg.MaxRestoredLanternKeys === 'number') ? performanceCfg.MaxRestoredLanternKeys : DEFAULT_MAX_RESTORED
        );

        // A BLOCK MADE FOR ANOTHER SHAPE IS SKIPPED, SILENTLY (v0.10.8).
        //
        // Every edit to a lantern carrying a block is a new shape and arrives here,
        // and the whole block was deserialised only for LineworkStore to refuse it,
        // with a console line, on every slider step. The block names the shape it
        // was made for (Meta.LanternFingerprint), so that is compared first and the
        // block is not opened at all when it is not this shape's. Nothing is lost:
        // Sync schedules the render a missing view is owed, right after this call.
        const meta  =  block.Meta;
        if (!meta || meta.LanternFingerprint !== VghLantern__ProjectedEdges__LineworkStore__Fingerprint(stageKey)) return;

        const recovered  =  VghLantern__ProjectedEdges__Pipeline__ImportFromProject(block, snapshot);
        if (recovered > 0) return;

        // A BLOCK WAS THERE AND NONE OF IT WAS USABLE.
        //
        // Two things reject one: a lantern whose shape has changed, and a stored
        // render made before the staged MODEL last changed shape. The first case
        // needs nothing from here - whatever changed the lantern scheduled a render
        // on its way past. The second is the one that would otherwise sit there,
        // because the lantern is byte for byte what it was and nothing is going to
        // ask for a redraw on its own. That is a drawing that opens empty and stays
        // empty until somebody happens to nudge a dimension.
        //
        // So a rejected block schedules a render itself. It rides the same debounce
        // as every other trigger, so arriving alongside a real edit collapses into
        // one run rather than two, and with Realtime off it correctly does nothing.
        VghLantern__ProjectedEdges__Pipeline__ScheduleAuto();
    }
    // ------------------------------------------------------------


    // FUNCTION | Restore Linework Saved With a Project
    // ------------------------------------------------------------
    // Called when a project is opened. Anything recovered goes into the same cache a
    // fresh render would have filled, so from this point on the application cannot
    // tell the difference - the drawing simply has its linework, and the button
    // offers to hide it rather than to produce it.
    export function VghLantern__ProjectedEdges__Pipeline__ImportFromProject(block, lantern) {
        const stageKey  =  VghLantern__ProjectedEdges__Pipeline__StageKey(lantern);
        if (stageKey === null) return 0;

        const fingerprint  =  VghLantern__ProjectedEdges__LineworkStore__Fingerprint(stageKey);
        const recovered    =  VghLantern__ProjectedEdges__LineworkStore__Deserialise(block, fingerprint);
        if (recovered.length === 0) return 0;

        recovered.forEach(function(entry) {
            VghLantern__ProjectedEdges__Pipeline__ResultCache.set(entry.ViewKey + '|' + stageKey, entry.Segments);
        });

        const performanceCfg  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        VghLantern__ProjectedEdges__Pipeline__Bound(
            VghLantern__ProjectedEdges__Pipeline__ResultCache,
            (typeof performanceCfg.MaxCachedResults === 'number') ? performanceCfg.MaxCachedResults : DEFAULT_MAX_RESULTS
        );

        VghLantern__ProjectedEdges__Pipeline__IsShown  =  true;
        VghLantern__ProjectedEdges__Pipeline__Refresh();

        console.log('[VghLantern ProjectedEdges] Restored stored linework: ' +
                    VghLantern__ProjectedEdges__LineworkStore__DescribeBlock(block));

        return recovered.length;
    }
    // ------------------------------------------------------------


    // FUNCTION | Guarantee Every View Is Rendered Before Something Depends On It
    // ------------------------------------------------------------
    // The gate in front of anything that issues a drawing. If everything is already
    // in hand it returns immediately and costs nothing; otherwise it renders what is
    // missing and only then lets the caller continue.
    //
    // Deliberately resolves rather than rejects when there is nothing to render at
    // all - a project with no viewports open has no linework to be missing, and a
    // preview of it is not wrong, merely empty.
    //
    // NEVER HALF A DRAWING (v0.10.8). Its renders are explicit, so stages 2 and 3
    // run back to back and a render that finishes has finished every view. What
    // is left is the render that does not finish. An edit landing mid-render
    // cancels it for the newer shape, and before v0.10.8 that cancel came straight
    // back to the caller, who exported without linework. So this goes round again
    // until nothing wanted is missing:
    //   - an edit's cancel (Supersede) renders the shape the lantern has now;
    //   - a person's Cancel is passed on: they asked for it to stop;
    //   - a render that finishes while a view is still missing - a surface
    //     mounted for another lantern at the last moment - goes round again;
    //   - after ENSURE_MAX_ATTEMPTS renders it throws, and never returns part.
    //
    // Rendered counts every view this call's renders completed, plus the views
    // missing at the start that are in hand at the end. A request that JOINED a
    // passive render (RenderAll, trap 1) finds nothing left for itself to do and
    // used to report 0, which DocPreview reads as "the sheets baked earlier are
    // still current" - when they were baked without the views just drawn.
    //
    // reason names the caller ('Button', 'Pdf', 'Preview', 'Hotkey') for the
    // WORKING detail's Reason.
    export async function VghLantern__ProjectedEdges__Pipeline__EnsureRendered(onProgress, reason) {
        await VghLantern__ProjectedEdges__ConfigAccess__Ready();
        if (!VghLantern__ProjectedEdges__ConfigAccess__IsEnabled()) return { Rendered : 0, Total : 0, WasNeeded : false };

        const missingAtStart  =  VghLantern__ProjectedEdges__Pipeline__MissingKeys();
        if (missingAtStart.size === 0) {
            VghLantern__ProjectedEdges__Pipeline__IsShown  =  true;
            VghLantern__ProjectedEdges__Pipeline__Refresh();
            return { Rendered : 0, Total : 0, WasNeeded : false };
        }

        const made      =  new Set();
        let   attempts  =  0;

        while (true) {
            const asksBefore  =  VghLantern__ProjectedEdges__Pipeline__CancelAsks;
            attempts++;

            try {
                const result  =  await VghLantern__ProjectedEdges__Pipeline__RenderAll(onProgress, false, reason);
                result.Keys.forEach(function(cacheKey) { made.add(cacheKey); });
            } catch (renderError) {
                if (!renderError || renderError.name !== 'AbortError') throw renderError;
                if (VghLantern__ProjectedEdges__Pipeline__CancelAsks !== asksBefore) throw renderError;   // <-- A person's Cancel
            }

            if (!VghLantern__ProjectedEdges__ConfigAccess__IsEnabled()) break;
            if (VghLantern__ProjectedEdges__Pipeline__MissingKeys().size === 0) break;

            if (attempts >= ENSURE_MAX_ATTEMPTS) {
                throw new Error('[VghLantern ProjectedEdges] The drawing was still incomplete after ' + attempts +
                                ' renders: the lantern kept changing while it was being drawn.');
            }
        }

        missingAtStart.forEach(function(cacheKey) {
            if (VghLantern__ProjectedEdges__Pipeline__ResultCache.has(cacheKey)) made.add(cacheKey);
        });

        const total  =  new Set(missingAtStart);
        made.forEach(function(cacheKey) { total.add(cacheKey); });

        return { Rendered : made.size, Total : total.size, WasNeeded : true };
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | The Cache Keys Still Missing, as a Set
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__Pipeline__MissingKeys() {
        return new Set(VghLantern__ProjectedEdges__Pipeline__CollectJobs(false).map(function(job) {
            return job.CacheKey;
        }));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Visibility and Status
// -----------------------------------------------------------------------------

    // FUNCTION | Show the Rendered Linework
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__Pipeline__Show() {
        VghLantern__ProjectedEdges__Pipeline__IsShown     =  true;
        VghLantern__ProjectedEdges__Pipeline__UserHidden  =  false;
        VghLantern__ProjectedEdges__Pipeline__Refresh();
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide the Rendered Linework, Keeping It Cached
    // ------------------------------------------------------------
    // UserHidden is remembered separately from IsShown because the two answer
    // different questions. IsShown is what the layer is doing right now; UserHidden
    // is whether a person asked for that. Automatic renders may switch the layer on,
    // but they must never overrule somebody who deliberately turned it off - having
    // linework reappear because a dimension was nudged would make the control feel
    // broken.
    export function VghLantern__ProjectedEdges__Pipeline__Hide() {
        VghLantern__ProjectedEdges__Pipeline__IsShown     =  false;
        VghLantern__ProjectedEdges__Pipeline__UserHidden  =  true;
        VghLantern__ProjectedEdges__Pipeline__Refresh();
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether the Layer Is Currently Shown
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__Pipeline__IsLayerShown() {
        return VghLantern__ProjectedEdges__Pipeline__IsShown;
    }
    // ------------------------------------------------------------


    // FUNCTION | What the Toolbar Button Should Currently Offer
    // ------------------------------------------------------------
    // Reports counts rather than a label, so the wording stays in config and the
    // button stays a presentation concern.
    //
    //   Total     views on screen this module covers
    //   Rendered  how many of those already have a result for THIS lantern
    //   IsStale   something has been rendered, but not for the lantern on screen
    export function VghLantern__ProjectedEdges__Pipeline__Status() {
        const covered  =  VghLantern__ProjectedEdges__Pipeline__CollectJobs(true);
        let   rendered =  0;

        covered.forEach(function(job) {
            if (VghLantern__ProjectedEdges__Pipeline__ResultCache.has(job.CacheKey)) rendered++;
        });

        return {
            IsEnabled : VghLantern__ProjectedEdges__ConfigAccess__IsEnabled(),
            IsWorking : VghLantern__ProjectedEdges__Pipeline__IsWorking,
            IsShown   : VghLantern__ProjectedEdges__Pipeline__IsShown,
            Total     : covered.length,
            Rendered  : rendered,
            IsStale   : rendered < covered.length && VghLantern__ProjectedEdges__Pipeline__ResultCache.size > 0
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Console Debug Helpers
// -----------------------------------------------------------------------------

    // SUB HELPER FUNCTION | Fold One 32-Bit Word Into an FNV-1a Hash, Byte by Byte
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__Pipeline__Fnv(hash, word) {
        let folded  =  hash;
        for (let shift = 0; shift < 32; shift += 8) {
            folded  =  Math.imul(folded ^ ((word >>> shift) & 0xff), 0x01000193) >>> 0;
        }
        return folded;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | One View's Result Held to Numbers, for Debug Digest
    // ------------------------------------------------------------
    // v0.10.8. The hashes run over the 32-bit words of the float buffer, so equal
    // hashes mean equal bits: the painted path and the stored block are both
    // rounded, and neither can tell two renders apart that way. AnyOrder first
    // writes each segment with its ends in a fixed order, then sorts the segments
    // by their four words, because a pooled clip joins its slices in the order the
    // workers finish (L163). That is the Node dev check's ExactCompare rule, so
    // "the same bits in any order" means the same thing in the page and in Node.
    // Length is summed in doubles and given to nine figures, as Node gives it.
    function VghLantern__ProjectedEdges__Pipeline__DigestRow(viewKey, segments) {
        if (!segments) return { View : viewKey, Segments : null, Length : null, Ordered : null, AnyOrder : null };

        const floats  =  (segments instanceof Float32Array) ? segments : Float32Array.from(segments);
        const count   =  Math.floor(floats.length / 4);
        const words   =  new Uint32Array(floats.buffer, floats.byteOffset, count * 4);
        const canon   =  new Uint32Array(count * 4);
        const order   =  new Array(count);
        let   total   =  0;

        for (let i = 0; i < count; i++) {
            const at       =  4 * i;
            const dx       =  floats[at + 2] - floats[at];
            const dy       =  floats[at + 3] - floats[at + 1];
            const forward  =  (words[at] < words[at + 2]) || (words[at] === words[at + 2] && words[at + 1] <= words[at + 3]);

            total         +=  Math.sqrt(dx * dx + dy * dy);
            canon[at]      =  forward ? words[at]     : words[at + 2];
            canon[at + 1]  =  forward ? words[at + 1] : words[at + 3];
            canon[at + 2]  =  forward ? words[at + 2] : words[at];
            canon[at + 3]  =  forward ? words[at + 3] : words[at + 1];
            order[i]       =  i;
        }

        order.sort(function(a, b) {
            for (let k = 0; k < 4; k++) {
                const wordA  =  canon[4 * a + k];
                const wordB  =  canon[4 * b + k];
                if (wordA !== wordB) return wordA < wordB ? -1 : 1;
            }
            return 0;
        });

        let ordered   =  0x811c9dc5;
        let anyOrder  =  0x811c9dc5;

        for (let i = 0; i < count; i++) {
            for (let k = 0; k < 4; k++) {
                ordered   =  VghLantern__ProjectedEdges__Pipeline__Fnv(ordered,  words[4 * i + k]);
                anyOrder  =  VghLantern__ProjectedEdges__Pipeline__Fnv(anyOrder, canon[4 * order[i] + k]);
            }
        }

        return {
            View     : viewKey,
            Segments : count,
            Length   : Number(total.toPrecision(9)),
            Ordered  : ('00000000' + ordered.toString(16)).slice(-8),
            AnyOrder : ('00000000' + anyOrder.toString(16)).slice(-8)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Console Helper Object
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__Pipeline__BuildDebugApi() {
        return {

            // Run the projection from the console, logging progress
            Render : function() {
                return VghLantern__ProjectedEdges__Pipeline__RenderAll(function(progress) {
                    console.log('[VghLantern ProjectedEdges] ' + progress.ViewLabel +
                                ' (' + progress.Index + ' of ' + progress.Total + ') ' + progress.Phase);
                });
            },

            Cancel : VghLantern__ProjectedEdges__Pipeline__Cancel,
            Show   : VghLantern__ProjectedEdges__Pipeline__Show,
            Hide   : VghLantern__ProjectedEdges__Pipeline__Hide,
            Status : VghLantern__ProjectedEdges__Pipeline__Status,

            // Render the views on screen through TWO backends and report every
            // segment that moved. This is how a change to the kernel is accepted or
            // rejected: not by looking at the drawing and deciding it seems fine,
            // but by holding the new output against the old one and reading the
            // number. Defaults to the shipping backend against the untouched
            // vendored generator, which is the comparison that matters most.
            //
            // Neither result is cached. A diff must not leave the faster backend's
            // answer sitting in the cache as though the user had asked for it.
            Diff : async function(backendA, backendB, quantumMm) {
                await VghLantern__ProjectedEdges__ConfigAccess__Ready();

                const nameA  =  backendA || 'cpu';
                const nameB  =  backendB || 'legacy';
                const jobs   =  VghLantern__ProjectedEdges__Pipeline__CollectJobs(true);

                if (jobs.length === 0) {
                    console.warn('[VghLantern ProjectedEdges] Nothing on screen to compare. Render a drawing first.');
                    return [];
                }

                const controller  =  new AbortController();
                const reports     =  [];

                for (let i = 0; i < jobs.length; i++) {
                    const job  =  jobs[i];
                    const runs =  {};

                    for (const backend of [ nameA, nameB ]) {
                        const options  =  VghLantern__ProjectedEdges__Projector__BuildOptions();
                        options.Backend                 =  backend;
                        options.NeedsIntersectionEdges  =  (backend === 'cpu') && options.IncludeIntersectionEdges;

                        const report  =  { Backend : backend };
                        const slicer  =  VghLantern__ProjectedEdges__Scheduler__CreateSlicer(options.YieldEveryMs);
                        const entry   =  await VghLantern__ProjectedEdges__Pipeline__GetLantern(
                            job, options, report, slicer, null
                        );

                        const startedAt  =  performance.now();
                        const projection =  await VghLantern__ProjectedEdges__Projector__Project(
                            entry.Prepared, entry.Stage, job.ViewKey, options,
                            { AbortSignal : controller.signal, OnPhase : null }
                        );

                        runs[backend]  =  {
                            Segments : projection.Segments,
                            Ms       : Math.round(performance.now() - startedAt)
                        };
                    }

                    console.log('[VghLantern ProjectedEdges] ' + job.ViewKey +
                                ': ' + nameA + ' ' + runs[nameA].Ms + ' ms, ' +
                                nameB + ' ' + runs[nameB].Ms + ' ms');

                    const comparison  =  VghLantern__ProjectedEdges__DiffHarness__Compare(
                        nameA + ':' + job.ViewKey, runs[nameA].Segments,
                        nameB + ':' + job.ViewKey, runs[nameB].Segments,
                        { QuantumMm : quantumMm }
                    );

                    VghLantern__ProjectedEdges__DiffHarness__LogReport(comparison);
                    reports.push(comparison);
                }

                return reports;
            },

            // Change a projection or performance setting and drop what was rendered against the old one.
            // The partial cache goes too (v0.10.8): stage 2's lines were drawn with the old setting.
            Set : function(sectionName, fieldName, value) {
                VghLantern__ProjectedEdges__ConfigAccess__Section(sectionName)[fieldName]  =  value;
                VghLantern__ProjectedEdges__Pipeline__ResultCache.clear();
                VghLantern__ProjectedEdges__Pipeline__PartialCache.clear();
                VghLantern__ProjectedEdges__Pipeline__StageCache.clear();
                VghLantern__ProjectedEdges__Pipeline__Refresh();
                console.log('[VghLantern ProjectedEdges] ' + sectionName + '.' + fieldName + ' set to', value,
                            '- render again to see it.');
            },

            // Throw away every result, every partial drawing and every staged model.
            // The kept occluders stay: a render in progress still needs them for its
            // stage 3, and its finally releases them whatever happens.
            ClearCache : function() {
                VghLantern__ProjectedEdges__Pipeline__ResultCache.clear();
                VghLantern__ProjectedEdges__Pipeline__PartialCache.clear();
                VghLantern__ProjectedEdges__Pipeline__StageCache.clear();
                VghLantern__ProjectedEdges__Pipeline__Refresh();
                console.log('[VghLantern ProjectedEdges] Caches cleared.');
            },

            // What is cached and how big each result is, and (v0.10.8) what stage 2
            // has drawn that stage 3 has not yet finished, with the occluders kept for it
            Stats : function() {
                const rows  =  [];
                VghLantern__ProjectedEdges__Pipeline__ResultCache.forEach(function(segments, cacheKey) {
                    rows.push({
                        View     : cacheKey.split('|')[0],
                        Segments : Math.floor(segments.length / 4)
                    });
                });

                console.table(rows);
                console.log('[VghLantern ProjectedEdges] ' +
                            rows.length + ' results cached, ' +
                            VghLantern__ProjectedEdges__Pipeline__StageCache.size + ' stages cached, ' +
                            VghLantern__ProjectedEdges__Pipeline__LiveSurfaces.size + ' live surfaces.');
                console.log('[VghLantern ProjectedEdges] ' +
                            VghLantern__ProjectedEdges__Pipeline__PartialCache.size + ' views waiting for their cut lines, ' +
                            (VghLantern__ProjectedEdges__Pipeline__KeptBytes() / 1048576).toFixed(1) + ' MB of occluders kept for them.');
                return rows;
            },

            // The cache key once per edit (v0.10.8): on (true) compares every reused
            // key against a fresh serialisation and warns on a mismatch; off (false)
            // stops comparing. Either way, or with no argument, returns the counts
            // since the page loaded. A mismatch means a path changed the lantern
            // without bumping StateManager's revision (trap 4).
            KeyCheck : function(isOn) {
                if (typeof isOn === 'boolean') VghLantern__ProjectedEdges__Pipeline__IsKeyCheckOn  =  isOn;

                const counts  =  VghLantern__ProjectedEdges__Pipeline__KeyCheckCounts;
                return {
                    IsOn       : VghLantern__ProjectedEdges__Pipeline__IsKeyCheckOn,
                    Captured   : counts.Captured,
                    Reused     : counts.Reused,
                    Checked    : counts.Checked,
                    Mismatches : counts.Mismatches
                };
            },

            // Every view of the lantern on screen held to numbers (v0.10.8), to
            // compare two renders of one shape bit for bit: the segment count, the
            // length to nine figures, and the bits in the drawn order and in any
            // order (see DigestRow). Between two renders AnyOrder must match;
            // Ordered too where every clip ran inline. A view without a finished
            // result reads null: stage 2's partial lines are never digested.
            Digest : function() {
                return VghLantern__ProjectedEdges__Pipeline__CollectJobs(true).map(function(job) {
                    const segments  =  VghLantern__ProjectedEdges__Pipeline__ResultCache.get(job.CacheKey) || null;
                    return VghLantern__ProjectedEdges__Pipeline__DigestRow(job.ViewKey, segments);
                });
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
