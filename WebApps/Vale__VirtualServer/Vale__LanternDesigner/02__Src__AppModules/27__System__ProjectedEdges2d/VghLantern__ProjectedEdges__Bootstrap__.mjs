/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | BOOTSTRAP
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__Bootstrap__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - Bootstrap
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Attach the experiment to the 2D pipeline without editing it
   CREATED    : 06-Aug-2026

   DESCRIPTION:
   - The only file in this folder that touches anything outside it, and it does so
     by wrapping rather than by editing.
   - Env2d__RenderPipeline publishes its API as an object on window. This module
     replaces three of its function properties with wrappers that call the
     originals unchanged: Render and Dispose notify this module, and ToSvgMarkup
     (v0.10.8) serialises without this module's transient groups. Nothing in the
     2D environment knows this feature exists.

   ---------------------------------------------------------------------------

   WHY WRAPPING RATHER THAN A CALL SITE

   Zero coupling in both directions. Deleting this folder and the two include lines
   that reference it - the script tag in index.html and the stylesheet
   import in the CoreUi index - returns the application to exactly its previous
   behaviour, with no orphan calls left in Env2d, no unused layer in the viewport
   stack, and nothing to unpick.

   Every consumer reaches the pipeline through the published object
   (window.VghLantern__Env2d__RenderPipeline.Render), and the pipeline never calls
   Render or Dispose internally, so replacing the properties reaches every caller
   and misses none.

   THE ALTERNATIVE, should tighter coupling ever be wanted: an explicit call at the
   end of Env2d__RenderPipeline__Render, and the layer added to the Env2d
   LAYER_ORDER stack. That buys a clearer call graph at the cost of Env2d, the
   Drawing Editor toolbar and the CoreUi stylesheet each holding a reference to a
   feature none of them need to know about.

   ---------------------------------------------------------------------------

   KNOWN LIMIT OF THE FIRST COMPOSE ON A DRAWING SHEET

   The Drawing Editor serialises its sheet frames to markup immediately after
   PlaceAll returns, and the projection is still computing at that moment. The blue
   linework therefore appears on screen straight away but reaches an exported PDF
   only from the second compose onward, once the result is cached and paints
   synchronously. Left as is on purpose: making the sheet wait would put the most
   expensive operation in the application on the critical path of every redraw,
   which is the opposite of what this experiment is testing.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   26-Nov-2026 - Version 0.10.4 - Public handle gains SetAutoRenderHeld,
                 IsAutoRenderHeld, IsWorking and WorkingEventName, for the
                 Lantern Editor's pause toggle (a classic script).
   04-Dec-2026 - Version 0.10.7 - Console helper CutLines(quantumMm): the cut
                 lines of the lantern last drawn, found in the workers and by the
                 vendored pass on the main thread, compared bit for bit.
   04-Dec-2026 - Version 0.10.8 - The staged render: ToSvgMarkup is wrapped so no
                 document carries stage 2's partial lines or the raster preview
                 (trap 2); ForceRender(reason) names who asked; the public handle
                 gains WorkingDetail(); the input watch starts at boot. Debug
                 gains KeyCheck through the Pipeline's helpers.
   04-Dec-2026 - Version 0.10.9 - One side-effect import: the Drawing strip
                 (ProgressStrip) publishes its Mount, Unmount and Refresh.
   04-Dec-2026 - Version 0.10.10 - Public handle gains FlushStore(reason,
                 options), for leaving the Lantern Editor and saving; a
                 lanternUpdated listener drops a stored block made for another
                 shape (Pipeline StripStaleBlock), so autosaves stop carrying it.

   ============================================================================= */

import {
    VghLantern__ProjectedEdges__ConfigAccess__Ready,
    VghLantern__ProjectedEdges__ConfigAccess__IsEnabled,
    VghLantern__ProjectedEdges__ConfigAccess__Section
} from './VghLantern__ProjectedEdges__ConfigAccess__.mjs';

import {
    VghLantern__ProjectedEdges__ModelStage__Build,
    VghLantern__ProjectedEdges__ModelStage__PrimeBoundsTrees
} from './VghLantern__ProjectedEdges__ModelStage__.mjs';

import { VghLantern__ProjectedEdges__StageSampler__Sample } from './VghLantern__ProjectedEdges__StageSampler__.mjs';
import { VghLantern__ProjectedEdges__Projector__BuildOptions } from './VghLantern__ProjectedEdges__Projector__.mjs';

import {
    VghLantern__ProjectedEdges__EdgeExtractor__ExtractInWorkers,
    VghLantern__ProjectedEdges__EdgeExtractor__ExtractOnMainThread
} from './VghLantern__ProjectedEdges__EdgeExtractor__.mjs';

import {
    VghLantern__ProjectedEdges__DiffHarness__CompareLines,
    VghLantern__ProjectedEdges__DiffHarness__LogLinesReport
} from './VghLantern__ProjectedEdges__DiffHarness__.mjs';

import {
    VghLantern__ProjectedEdges__Pipeline__Sync,
    VghLantern__ProjectedEdges__Pipeline__Detach,
    VghLantern__ProjectedEdges__Pipeline__Show,
    VghLantern__ProjectedEdges__Pipeline__Hide,
    VghLantern__ProjectedEdges__Pipeline__Status,
    VghLantern__ProjectedEdges__Pipeline__BuildDebugApi,
    VghLantern__ProjectedEdges__Pipeline__SetAutoRenderHeld,
    VghLantern__ProjectedEdges__Pipeline__IsAutoRenderHeld,
    VghLantern__ProjectedEdges__Pipeline__IsRenderWorking,
    VghLantern__ProjectedEdges__Pipeline__WorkingDetail,
    VghLantern__ProjectedEdges__Pipeline__FlushStore,
    VghLantern__ProjectedEdges__Pipeline__StripStaleBlock,
    VGHLANTERN__PROJECTED_EDGES__WORKING_EVENT
} from './VghLantern__ProjectedEdges__Pipeline__.mjs';

import {
    VghLantern__ProjectedEdges__ToolbarButton__Attach,
    VghLantern__ProjectedEdges__ToolbarButton__Sync,
    VghLantern__ProjectedEdges__ToolbarButton__ForceRender
} from './VghLantern__ProjectedEdges__ToolbarButton__.mjs';

import { VghLantern__ProjectedEdges__SvgLayer__DetachTransient } from './VghLantern__ProjectedEdges__SvgLayer__.mjs';
import { VghLantern__ProjectedEdges__IdleWatch__Start } from './VghLantern__ProjectedEdges__IdleWatch__.mjs';
import './VghLantern__ProjectedEdges__ProgressStrip__.mjs';                     // <-- v0.10.9: publishes the Drawing strip for the 2D host and the sheet

// =============================================================================
// REGION | Projected Edges Bootstrap
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Attachment Targets and Guards
    // ------------------------------------------------------------
    const ENV2D_GLOBAL_NAME  =  'VghLantern__Env2d__RenderPipeline';
    const RENDER_FN_NAME     =  'VghLantern__Env2d__RenderPipeline__Render';
    const DISPOSE_FN_NAME    =  'VghLantern__Env2d__RenderPipeline__Dispose';
    const MARKUP_FN_NAME     =  'VghLantern__Env2d__RenderPipeline__ToSvgMarkup';

    const DEBUG_GLOBAL_NAME   =  'VghLantern__ProjectedEdges__Debug';
    const PUBLIC_GLOBAL_NAME  =  'VghLantern__ProjectedEdges';
    const INSTALLED_FLAG     =  '__VghLantern__ProjectedEdges__Installed';    // <-- Stamped on the Env2d object, so a double load cannot double wrap

    const ATTACH_RETRY_MS    =  50;                                           // <-- Module scripts are deferred and Env2d is a classic script, so it is normally already there
    const ATTACH_MAX_TRIES   =  40;                                           // <-- Two seconds of patience before giving up loudly
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Lantern Last Drawn, for the Console Helpers
    // ------------------------------------------------------------
    // Held only so CutLines() has something to compare. Overwritten by every
    // render; a reference, never a copy, so it pins nothing the page does not
    // already hold.
    let VghLantern__ProjectedEdges__Bootstrap__LastLantern  =  null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pipeline Attachment
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Wrap the 2D Render and Dispose Functions
    // ------------------------------------------------------------
    // The originals are called and their answer returned untouched. The experiment
    // is notified afterwards, inside a try, so a fault anywhere in this folder can
    // never take a drawing down with it.
    function VghLantern__ProjectedEdges__Bootstrap__Wrap(env2dPipeline) {
        const originalRender   =  env2dPipeline[RENDER_FN_NAME];
        const originalDispose  =  env2dPipeline[DISPOSE_FN_NAME];

        env2dPipeline[RENDER_FN_NAME]  =  async function(surface, skeleton, barSet, lantern) {
            const didRender  =  await originalRender(surface, skeleton, barSet, lantern);

            if (didRender && skeleton && lantern) {
                VghLantern__ProjectedEdges__Bootstrap__LastLantern  =  { Skeleton : skeleton, BarSet : barSet, Lantern : lantern };
            }

            try {
                VghLantern__ProjectedEdges__Pipeline__Sync(surface, skeleton, barSet, lantern, didRender);

                // The button has to follow the geometry. A dimension edit invalidates
                // what was rendered, and the control must stop offering to hide
                // linework that has just cleared itself off the drawing.
                VghLantern__ProjectedEdges__ToolbarButton__Sync();
            } catch (overlayError) {
                console.error('[VghLantern ProjectedEdges] Overlay hook failed:', overlayError);
            }

            return didRender;
        };

        env2dPipeline[DISPOSE_FN_NAME]  =  function(surface) {
            try {
                VghLantern__ProjectedEdges__Pipeline__Detach(surface);
            } catch (detachError) {
                console.error('[VghLantern ProjectedEdges] Overlay detach failed:', detachError);
            }

            return originalDispose(surface);
        };

        // ------------------------------------------------------
        // EVERY DOCUMENT SEES A COMPLETE DRAWING OR NONE (v0.10.8, trap 2).
        //
        // Preview and Send, both PDFs and the sheet bake all collect a sheet's
        // frames through ToSvgMarkup, which clones the surface's whole live root.
        // Stage 2's partial lines are painted in that root, on screen only (Adam:
        // "the sheet shows the exact lines before their cut lines arrive, on
        // screen only"), and so is the raster preview. Both are lifted out for
        // the serialise and put back in the finally. The original is synchronous,
        // so nothing can paint in between and the screen never shows them go.
        //
        // A fault in the lifting is logged and the markup is made anyway: the
        // rule of this file is that nothing here takes a drawing down with it.
        // ------------------------------------------------------
        const originalMarkup  =  env2dPipeline[MARKUP_FN_NAME];

        if (typeof originalMarkup === 'function') {
            env2dPipeline[MARKUP_FN_NAME]  =  function(surface) {
                let restore  =  null;

                try {
                    restore  =  VghLantern__ProjectedEdges__SvgLayer__DetachTransient(surface ? surface.Instance : null);
                } catch (liftError) {
                    console.error('[VghLantern ProjectedEdges] Could not lift the partial lines out of a serialise:', liftError);
                }

                try {
                    return originalMarkup(surface);
                } finally {
                    if (restore) {
                        try {
                            restore();
                        } catch (restoreError) {
                            console.error('[VghLantern ProjectedEdges] Could not put the partial lines back after a serialise:', restoreError);
                        }
                    }
                }
            };
        }

        env2dPipeline[INSTALLED_FLAG]  =  true;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Wait for the 2D Pipeline and Attach to It
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__Bootstrap__Attach(attempt) {
        const env2dPipeline  =  window[ENV2D_GLOBAL_NAME];

        if (env2dPipeline && typeof env2dPipeline[RENDER_FN_NAME] === 'function') {
            if (env2dPipeline[INSTALLED_FLAG] === true) return;               // <-- Already wrapped by an earlier load
            VghLantern__ProjectedEdges__Bootstrap__Wrap(env2dPipeline);
            return;
        }

        if (attempt >= ATTACH_MAX_TRIES) {
            console.warn('[VghLantern ProjectedEdges] Env2d render pipeline never appeared; the projection overlay is inactive.');
            return;
        }

        window.setTimeout(function() {
            VghLantern__ProjectedEdges__Bootstrap__Attach(attempt + 1);
        }, ATTACH_RETRY_MS);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cut Line Comparison
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Find the Last Drawn Lantern's Cut Lines Both Ways and Compare
    // ------------------------------------------------------------
    // A fresh stage, primed as a render would prime it, then the worker path and
    // the vendored pass each with a fresh self cache, so neither borrows the
    // other's answers. The worker path goes first: it reads each geometry's index
    // as it stands, and the vendored pass may build trees that reorder it (the
    // same lines either way; the kernel's header says why). Logs the comparison
    // and returns it. Nothing on screen changes.
    async function VghLantern__ProjectedEdges__Bootstrap__CompareCutLines(quantumMm) {
        await VghLantern__ProjectedEdges__ConfigAccess__Ready();

        const last  =  VghLantern__ProjectedEdges__Bootstrap__LastLantern;
        if (!last) {
            console.warn('[VghLantern ProjectedEdges] No lantern drawn yet. Open a drawing first, then call CutLines() again.');
            return null;
        }

        const performanceCfg  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        const stage           =  await VghLantern__ProjectedEdges__ModelStage__Build(last.Skeleton, last.BarSet, last.Lantern);
        await VghLantern__ProjectedEdges__ModelStage__PrimeBoundsTrees(stage, performanceCfg.YieldEveryMs);

        const meshes  =  VghLantern__ProjectedEdges__StageSampler__Sample(stage).Meshes;

        const workersReport  =  {};
        const workersAt      =  performance.now();
        const viaWorkers     =  await VghLantern__ProjectedEdges__EdgeExtractor__ExtractInWorkers(meshes, null, workersReport, new WeakMap());
        const workersMs      =  Math.round(performance.now() - workersAt);

        const mainReport  =  {};
        const mainAt      =  performance.now();
        const onMain      =  await VghLantern__ProjectedEdges__EdgeExtractor__ExtractOnMainThread(meshes, null, mainReport, new WeakMap());
        const mainMs      =  Math.round(performance.now() - mainAt);

        const comparison  =  VghLantern__ProjectedEdges__DiffHarness__CompareLines(
            'workers', viaWorkers, 'main thread', onMain,
            { QuantumMm : quantumMm, WorldUnitsPerMm : VghLantern__ProjectedEdges__Projector__BuildOptions().ScaleDivisor }
        );

        comparison.WorkersMs     =  workersMs;
        comparison.MainThreadMs  =  mainMs;
        comparison.SamePairs     =  workersReport.PairsTested  === mainReport.PairsTested &&
                                    workersReport.PairsSkipped === mainReport.PairsSkipped &&
                                    workersReport.SelfReused   === mainReport.SelfReused;

        console.log('[VghLantern ProjectedEdges] cut lines for the lantern last drawn: ' + meshes.length + ' meshes; ' +
                    'workers ' + workersMs + ' ms (' + workersReport.IntersectionWorkers + ' workers, ' + workersReport.IntersectionShards + ' shards), ' +
                    'main thread ' + mainMs + ' ms; pairs tested ' + workersReport.PairsTested + ' and ' + mainReport.PairsTested +
                    ', skipped ' + workersReport.PairsSkipped + ' and ' + mainReport.PairsSkipped + '.');

        VghLantern__ProjectedEdges__DiffHarness__LogLinesReport(comparison);
        return comparison;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Boot
// -----------------------------------------------------------------------------

    // MODULE INITIALISATION | Attach, Publish the Debug Helpers, Announce
    // ------------------------------------------------------------
    // Attachment happens immediately and does not wait on the config fetch. A render
    // that lands before the config resolves is handled inside the pipeline, which
    // awaits readiness before deciding anything, so nothing is missed and nothing is
    // done twice.
    VghLantern__ProjectedEdges__Bootstrap__Attach(0);

    // The input watch starts with the page (v0.10.8), so the first passive render
    // already knows when the mouse, keyboard and wheel last moved. RenderAll starts
    // it too; it is idempotent.
    VghLantern__ProjectedEdges__IdleWatch__Start();

    window[DEBUG_GLOBAL_NAME]  =  VghLantern__ProjectedEdges__Pipeline__BuildDebugApi();

    // The cut lines found both ways for the lantern last drawn (04-Dec-2026).
    // Here rather than in the Pipeline's helpers because it needs only the last
    // render's arguments, which pass through this file's wrapper anyway.
    window[DEBUG_GLOBAL_NAME].CutLines  =  function(quantumMm) {
        return VghLantern__ProjectedEdges__Bootstrap__CompareCutLines(quantumMm);
    };

    // ------------------------------------------------------
    // The public handle, for the parts of the application that are classic
    // scripts rather than modules and so cannot import any of this: the
    // hotkey action map, and the gate in front of Preview and Send.
    //
    // Deliberately small. Everything on it is something another module has a
    // real need to do, and nothing on it exposes the pipeline's internals -
    // the console helpers live on their own global and are a separate promise
    // to nobody.
    // ------------------------------------------------------
    window[PUBLIC_GLOBAL_NAME]  =  {

        // Render whatever is missing, show the result, and resolve only once the
        // linework exists. Safe to call when everything is already in hand: it
        // returns almost immediately having done nothing.
        //
        // reason (v0.10.8) names the caller - 'Hotkey', 'Preview', 'Pdf' - for the
        // WORKING detail's Reason, which the progress strip words ("For the PDF").
        // Optional: a caller that passes none is still an explicit render.
        VghLantern__ProjectedEdges__ForceRender : function(reason) {
            return VghLantern__ProjectedEdges__ToolbarButton__ForceRender(reason);
        },

        // What the caller would need to decide whether a drawing is ready to issue.
        VghLantern__ProjectedEdges__Status : function() {
            return VghLantern__ProjectedEdges__Pipeline__Status();
        },

        VghLantern__ProjectedEdges__Show : VghLantern__ProjectedEdges__Pipeline__Show,
        VghLantern__ProjectedEdges__Hide : VghLantern__ProjectedEdges__Pipeline__Hide,

        // Hold the realtime loop while a caller's reason stands (26-Nov-2026, the
        // Lantern Editor's pause toggle). Only automatic renders are held; a render
        // a person asks for never is. The reason key is the caller's own.
        VghLantern__ProjectedEdges__SetAutoRenderHeld : VghLantern__ProjectedEdges__Pipeline__SetAutoRenderHeld,
        VghLantern__ProjectedEdges__IsAutoRenderHeld  : VghLantern__ProjectedEdges__Pipeline__IsAutoRenderHeld,

        // The window event a render fires as it starts and ends, detail.IsWorking,
        // published so classic scripts need not spell the string.
        VghLantern__ProjectedEdges__WorkingEventName  : VGHLANTERN__PROJECTED_EDGES__WORKING_EVENT,

        // Whether a render is in progress right now, for a listener that arrives late.
        VghLantern__ProjectedEdges__IsWorking : VghLantern__ProjectedEdges__Pipeline__IsRenderWorking,

        // A copy of the last WORKING detail (v0.10.8): the stage, the view, the
        // phase, the wait and the hold, for a listener mounted mid-render.
        VghLantern__ProjectedEdges__WorkingDetail : VghLantern__ProjectedEdges__Pipeline__WorkingDetail,

        // Store the complete linework on the project's lanterns now (v0.10.10). An
        // automatic render no longer stores; Init calls this on leaving the Lantern
        // Editor and on Ctrl+S, ProjectActions before a metadata save. Options
        // { MarkDirty : false } when the caller saves straight afterwards. Returns
        // the number of lanterns stored; never renders, never waits, never throws.
        VghLantern__ProjectedEdges__FlushStore : VghLantern__ProjectedEdges__Pipeline__FlushStore
    };

    // A STORED BLOCK MADE FOR ANOTHER SHAPE LEAVES WITH THE EDIT (v0.10.10).
    //
    // An edit changes the lantern in place and its block, made for the shape before,
    // would ride every autosave until the next store although nothing can use it.
    // StateManager emits lanternUpdated in the same task as the edit, and the
    // autosave it schedules runs later, so the block is gone before the save
    // serialises the project. StateManager is a classic script, loaded before any
    // module runs; without it there is nothing to listen to and nothing to strip.
    (function() {
        const stateManager  =  window.VghLantern__AppCore__StateManager;
        if (!stateManager || typeof stateManager.VghLantern__StateManager__On !== 'function') return;
        stateManager.VghLantern__StateManager__On('lanternUpdated', function(lantern) {
            VghLantern__ProjectedEdges__Pipeline__StripStaleBlock(lantern);
        });
    })();

    // The toolbar button waits for config, because its labels and its very presence
    // are config values. The render hook above deliberately does not.
    void VghLantern__ProjectedEdges__ConfigAccess__Ready().then(function() {
        VghLantern__ProjectedEdges__ToolbarButton__Attach();

        console.log('[VghLantern ProjectedEdges] Loaded, enabled: ' +
                    VghLantern__ProjectedEdges__ConfigAccess__IsEnabled() +
                    '. Nothing is projected until the Drawing Editor render button is pressed. ' +
                    'Console helpers on window.' + DEBUG_GLOBAL_NAME + '.');
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
