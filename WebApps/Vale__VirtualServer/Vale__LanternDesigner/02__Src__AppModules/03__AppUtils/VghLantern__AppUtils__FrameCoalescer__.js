/* =============================================================================
   VGHLANTERN - FRAME COALESCER
   =============================================================================

   FILE       : VghLantern__AppUtils__FrameCoalescer__.js
   NAMESPACE  : VghLantern
   MODULE     : AppUtils - FrameCoalescer
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : One redraw per surface per frame, the latest shape, never two in flight
   CREATED    : 04-Dec-2026

   DESCRIPTION:
   - A surface that is asked to redraw many times within one frame redraws ONCE,
     on the next animation frame. The redraw reads the state as it is at that
     moment, so it is always the latest shape and never an intermediate one.
   - A request that arrives while an async redraw is still running is not run
     alongside it: it earns exactly one more redraw when that one finishes.
   - A surface that is not on screen (its mode is not current, or its panel has no
     size) does not redraw at all. It is marked dirty, and FlushIfDirty brings it
     up to date once, when it is shown again.

   -----------------------------------------------------------------------------

   WHY (Stage 1 of the progressive renderer, Build 1, v0.10.6)

   Adam approved the plan on 04-Dec-2026: "Approve as written". Every edit emits a
   solve, and a slider drag emits one per input event. Until v0.10.5 the Lantern
   Editor's 2D panes, its 3D panel and the full-screen 3D View each redrew on every
   one of those solves, with no frame coalescing, no visibility check and no guard
   against overlapping async renders (the Env3d note: "do not fire overlapping
   renders on one surface"). The 3D View even rebuilt its whole model while hidden.
   The Drawing Editor, the Specification and Preview and Send already skip hidden
   work; this brings the other three into line. The drawings and the 3D do not
   change: the same redraws happen, only fewer of them.

   -----------------------------------------------------------------------------

   PUBLIC API:
       Create({ Name, Redraw, IsVisible })   -> handle
           Redraw     function; may return a promise (an async redraw)
           IsVisible  function -> true when the surface is on screen
       Request(handle)                       ask for a redraw
       FlushIfDirty(handle)                  catch up once, if a request was
                                             skipped while hidden
       IsDirty(handle)                       a request is waiting for the surface
                                             to be shown

   -----------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.6 - Created (Build 1 of the progressive renderer).

   ============================================================================= */

// =============================================================================
// REGION | Frame Coalescer Module
// =============================================================================

const VghLantern__AppUtils__FrameCoalescer = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Frame Fallback
    // ------------------------------------------------------------
    // A background tab stops serving animation frames altogether, so a frame is
    // raced against a timer, exactly as ProjectedEdges__Scheduler__NextFrame does
    // (and for the same reason). Not a tunable: in a foreground tab the animation
    // frame normally wins, and the timer only keeps a hidden tab from stalling.
    const FRAME_FALLBACK_MS  =  16;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scheduling
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Run a Callback on the Next Frame, Once
    // ------------------------------------------------------------
    function VghLantern__FrameCoalescer__NextFrame(callback) {
        var hasRun       =  false;
        var frameHandle  =  null;
        var timerHandle  =  null;

        function settle() {
            if (hasRun) return;
            hasRun  =  true;
            if (frameHandle !== null) window.cancelAnimationFrame(frameHandle);
            if (timerHandle !== null) window.clearTimeout(timerHandle);
            callback();
        }

        frameHandle  =  window.requestAnimationFrame(settle);
        timerHandle  =  window.setTimeout(settle, FRAME_FALLBACK_MS);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether the Surface Is On Screen
    // ------------------------------------------------------------
    // A visibility test that throws is treated as visible: a redraw too many is
    // the old behaviour, a redraw too few would leave a drawing out of date.
    function VghLantern__FrameCoalescer__IsVisible(handle) {
        if (typeof handle.IsVisible !== 'function') return true;
        try {
            return handle.IsVisible() === true;
        } catch (visibilityError) {
            return true;
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Run the Redraw That Was Coalesced
    // ------------------------------------------------------------
    function VghLantern__FrameCoalescer__Run(handle) {
        handle.IsFrameQueued  =  false;

        if (!VghLantern__FrameCoalescer__IsVisible(handle)) {
            handle.IsDirty  =  true;                                          // <-- Caught up by FlushIfDirty when shown
            return;
        }

        handle.IsDirty     =  false;
        handle.IsInFlight  =  true;

        var outcome;
        try {
            outcome  =  handle.Redraw();
        } catch (redrawError) {
            console.error('[VghLantern__FrameCoalescer] Redraw failed (' + handle.Name + '):', redrawError);
            outcome  =  null;
        }

        Promise.resolve(outcome).catch(function(redrawError) {
            console.error('[VghLantern__FrameCoalescer] Redraw failed (' + handle.Name + '):', redrawError);
        }).then(function() {
            handle.IsInFlight  =  false;

            // Asked again while this redraw ran: one more, for the shape that is
            // current now. However many asks arrived, it is still only one.
            if (handle.IsPendingAfter) {
                handle.IsPendingAfter  =  false;
                VghLantern__FrameCoalescer__Request(handle);
            }
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API Implementation
// -----------------------------------------------------------------------------

    // FUNCTION | Make a Coalescer for One Surface
    // ------------------------------------------------------------
    function VghLantern__FrameCoalescer__Create(options) {
        var opts  =  options || {};

        return {
            Name           : String(opts.Name || 'surface'),
            Redraw         : opts.Redraw,
            IsVisible      : opts.IsVisible,
            IsFrameQueued  : false,
            IsInFlight     : false,
            IsPendingAfter : false,
            IsDirty        : false
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Ask for a Redraw
    // ------------------------------------------------------------
    function VghLantern__FrameCoalescer__Request(handle) {
        if (!handle || typeof handle.Redraw !== 'function') return;

        if (handle.IsInFlight) {
            handle.IsPendingAfter  =  true;                                  // <-- Never two in flight on one surface
            return;
        }
        if (handle.IsFrameQueued) return;                                    // <-- Already coming this frame, latest state wins

        handle.IsFrameQueued  =  true;
        VghLantern__FrameCoalescer__NextFrame(function() {
            VghLantern__FrameCoalescer__Run(handle);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Catch Up Once If a Redraw Was Skipped While Hidden
    // ------------------------------------------------------------
    function VghLantern__FrameCoalescer__FlushIfDirty(handle) {
        if (handle && handle.IsDirty) VghLantern__FrameCoalescer__Request(handle);
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether a Skipped Redraw Is Waiting
    // ------------------------------------------------------------
    function VghLantern__FrameCoalescer__IsDirty(handle) {
        return !!(handle && handle.IsDirty);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__FrameCoalescer__Create       : VghLantern__FrameCoalescer__Create,
        VghLantern__FrameCoalescer__Request      : VghLantern__FrameCoalescer__Request,
        VghLantern__FrameCoalescer__FlushIfDirty : VghLantern__FrameCoalescer__FlushIfDirty,
        VghLantern__FrameCoalescer__IsDirty      : VghLantern__FrameCoalescer__IsDirty
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__AppUtils__FrameCoalescer  =  VghLantern__AppUtils__FrameCoalescer;
