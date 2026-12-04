/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | IDLE WATCH
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__IdleWatch__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - IdleWatch
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Notice when the user's hands are still, and set the pace of the
                staged render around it
   CREATED    : 04-Dec-2026

   DESCRIPTION:
   - The drawings arrive in stages (v0.10.8). Stage 2 draws every view without its
     cut lines as soon as an edit settles. Stage 3 finds the cut lines and adds
     them, and it waits until the user has stopped moving the mouse, pressing keys
     and turning the wheel, so the heaviest work never competes with their hands.
   - This module is the one place that knows about the user's input. Passive
     listeners note the time of the last pointer, key or wheel event; nothing here
     ever stops an event or slows it.
   - It also owns the pace: one small object per render that every slicer, wait and
     worker pool reads at each step. Turning a passive render into an explicit one
     (a PDF joining it) is then one call, Promote, and everything already under way
     picks up the explicit numbers at its next step.

   ---------------------------------------------------------------------------

   THE PACE OBJECT

   Made by CreatePace and changed only through SetStage and Promote:

       IsExplicit     true for a render someone asked for (a button, a PDF)
       Stage          2 or 3
       SliceMs        how long the main thread works before it lets a frame through
       IsIdle         true when the slices come from requestIdleCallback
       IdleAfterMs    how long input must have been still before a passive stage 3
                      starts, and before it paints each view
       ClipWorkers    the ceiling on the clip pool's workers now
       SearchWorkers  the ceiling on the cut line search's workers now
       Settings       the Config__Stages numbers this render was started with
       Listeners      a Set of functions called when the render is promoted

   The worker pool reads SearchWorkers and adds itself to Listeners, so a search
   under way takes the explicit number of workers the moment a PDF joins it.

   ---------------------------------------------------------------------------

   WHY THE QUIET IS MEASURED FROM THE LAST INPUT, NOT FROM THE END OF STAGE 2

   Stage 3 starts once stage 2 has finished AND the last input is at least
   IdleAfterMs old. A user who let go of the slider two seconds ago, while stage 2
   was still drawing, has been still long enough already: making them wait another
   second would be a pause nobody asked for. A user still orbiting the 3D view holds
   stage 3 back for exactly as long as they keep moving.

   ---------------------------------------------------------------------------

   PUBLIC API:
       Start()                              -> installs the input listeners, once
       LastInputAt()                        -> performance.now() of the last input, -Infinity before any
       CreatePace(settings, isExplicit)     -> a new pace at stage 2
       SetStage(pace, stage)                -> moves the pace to stage 2 or 3
       Promote(pace)                        -> makes the pace explicit and tells its listeners
       OnPromote(pace, callback)            -> adds a promote listener, returns its remover
       WaitForQuiet(pace, abortSignal)      -> Promise, resolves once input has been still
                                               long enough or the render is promoted
       NextSlice(pace, abortSignal)         -> Promise, the next chance to work
       CreateSlicer(pace, abortSignal)      -> { Tick() }, as the Scheduler's, on the pace's budget

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
       04-Dec-2026 - Version 0.10.8
       - Created for the staged pipeline: the input watch, the pace, the quiet wait
         and the idle slices.
       04-Dec-2026 - Version 0.10.11
       - A pointer move counts only with a button held: hovering over a drawing no
         longer holds the cut lines back. Keys, the wheel and pointerdown still count.

   ============================================================================= */

// =============================================================================
// REGION | Projected Edges Idle Watch Module
// =============================================================================

import {
    VghLantern__ProjectedEdges__Scheduler__NextFrame
} from './VghLantern__ProjectedEdges__Scheduler__.mjs';

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Input That Counts as the User's Hands Moving
    // ------------------------------------------------------------
    // Pointer events cover the mouse, the pen and touch. The listeners are passive
    // and on the capture phase of the window, so they see every event first and can
    // never delay one: a passive listener cannot call preventDefault.
    const INPUT_EVENTS     =  ['pointerdown', 'pointermove', 'keydown', 'keyup', 'wheel'];
    const LISTENER_OPTIONS =  { capture : true, passive : true };
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Last Input and Whether the Listeners Are On
    // ------------------------------------------------------------
    let VghLantern__ProjectedEdges__IdleWatch__LastInput  =  -Infinity;
    let VghLantern__ProjectedEdges__IdleWatch__IsStarted  =  false;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Input Watch
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Note the Time of an Input Event
    // ------------------------------------------------------------
    // v0.10.11: a pointer move counts only with a button held (a drag, an orbit, a
    // pan, a slider). A mouse resting on or crossing the page is someone reading
    // the drawing, and it held the cut lines back for as long as it moved (Adam,
    // 04-Dec-2026: the Drawing Editor "hangs for ages and feels like its stuck").
    function VghLantern__ProjectedEdges__IdleWatch__NoteInput(ev) {
        if (ev && ev.type === 'pointermove' && !ev.buttons) return;
        VghLantern__ProjectedEdges__IdleWatch__LastInput  =  performance.now();
    }
    // ------------------------------------------------------------


    // FUNCTION | Install the Input Listeners, Once
    // ------------------------------------------------------------
    // Safe to call any number of times. Where there is no window to listen on (a
    // worker, or Node without a window), nothing is installed and the last input
    // stays -Infinity, so every wait resolves at once.
    export function VghLantern__ProjectedEdges__IdleWatch__Start() {
        if (VghLantern__ProjectedEdges__IdleWatch__IsStarted) return;
        VghLantern__ProjectedEdges__IdleWatch__IsStarted  =  true;

        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;

        for (let i = 0; i < INPUT_EVENTS.length; i++) {
            window.addEventListener(INPUT_EVENTS[i], VghLantern__ProjectedEdges__IdleWatch__NoteInput, LISTENER_OPTIONS);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | The Time of the Last Input
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__IdleWatch__LastInputAt() {
        return VghLantern__ProjectedEdges__IdleWatch__LastInput;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Pace
// -----------------------------------------------------------------------------

    // FUNCTION | A New Pace, at Stage 2
    // ------------------------------------------------------------
    // settings is the Config__Stages block as the pipeline read it, every number
    // already checked: { Stage2 : { SliceMs, MaxWorkers }, Stage3 : { IdleAfterMs,
    // IdleSliceMs, MaxWorkers }, Explicit : { SliceMs, MaxWorkers } }.
    export function VghLantern__ProjectedEdges__IdleWatch__CreatePace(settings, isExplicit) {
        const pace  =  {
            IsExplicit    : isExplicit === true,
            Stage         : 2,
            SliceMs       : 0,
            IsIdle        : false,
            IdleAfterMs   : 0,
            ClipWorkers   : 1,
            SearchWorkers : 1,
            Settings      : settings,
            Listeners     : new Set()
        };

        VghLantern__ProjectedEdges__IdleWatch__SetStage(pace, 2);
        return pace;
    }
    // ------------------------------------------------------------


    // FUNCTION | Move the Pace to Stage 2 or Stage 3
    // ------------------------------------------------------------
    // An explicit render runs both stages on the Explicit numbers, with no idle
    // slices and no wait. A passive one takes stage 2's numbers for the clip, and
    // stage 3's for the cut line search wherever it runs: the search is stage 3's
    // work even when the slices around it are still stage 2's.
    export function VghLantern__ProjectedEdges__IdleWatch__SetStage(pace, stage) {
        const settings  =  pace.Settings;
        pace.Stage  =  (stage === 3) ? 3 : 2;

        if (pace.IsExplicit) {
            pace.SliceMs        =  settings.Explicit.SliceMs;
            pace.IsIdle         =  false;
            pace.IdleAfterMs    =  0;
            pace.ClipWorkers    =  settings.Explicit.MaxWorkers;
            pace.SearchWorkers  =  settings.Explicit.MaxWorkers;
            return;
        }

        if (pace.Stage === 3) {
            pace.SliceMs        =  settings.Stage3.IdleSliceMs;
            pace.IsIdle         =  true;
            pace.IdleAfterMs    =  settings.Stage3.IdleAfterMs;
            pace.ClipWorkers    =  settings.Stage3.MaxWorkers;
            pace.SearchWorkers  =  settings.Stage3.MaxWorkers;
            return;
        }

        pace.SliceMs        =  settings.Stage2.SliceMs;
        pace.IsIdle         =  false;
        pace.IdleAfterMs    =  settings.Stage3.IdleAfterMs;
        pace.ClipWorkers    =  settings.Stage2.MaxWorkers;
        pace.SearchWorkers  =  settings.Stage3.MaxWorkers;
    }
    // ------------------------------------------------------------


    // FUNCTION | Make a Passive Render Explicit, Now
    // ------------------------------------------------------------
    // Trap 1 of the brief: a PDF that joins a passive render must not wait for the
    // user to stop moving the mouse. The numbers change first, then every listener
    // is told: a quiet wait resolves, an idle slice gives way to a frame, and a cut
    // line search takes its extra workers.
    export function VghLantern__ProjectedEdges__IdleWatch__Promote(pace) {
        if (!pace || pace.IsExplicit) return;

        pace.IsExplicit  =  true;
        VghLantern__ProjectedEdges__IdleWatch__SetStage(pace, pace.Stage);

        const listeners  =  Array.from(pace.Listeners);
        for (let i = 0; i < listeners.length; i++) {
            try { listeners[i](pace); }
            catch (listenerError) { console.error('[VghLantern ProjectedEdges] A promote listener failed:', listenerError); }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Listen for a Promote, With a Remover
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__IdleWatch__OnPromote(pace, callback) {
        pace.Listeners.add(callback);
        return function() { pace.Listeners.delete(callback); };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Waiting and Slicing
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Error a Cancelled Render Throws
    // ------------------------------------------------------------
    // The same name and message the Scheduler's slicer throws, so every catch that
    // tells a cancel from a failure keeps working.
    function VghLantern__ProjectedEdges__IdleWatch__AbortError() {
        return new DOMException('Projection aborted', 'AbortError');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Settle a Promise Once, Whatever Settles It First
    // ------------------------------------------------------------
    // A wait can end four ways (quiet, promote, abort, the callback). Whichever comes
    // first wins, and every timer and listener is taken down with it.
    function VghLantern__ProjectedEdges__IdleWatch__Waiter(pace, abortSignal, resolve, reject) {
        let settled        =  false;
        let cleanups       =  [];

        const finish  =  function(error) {
            if (settled) return;
            settled  =  true;
            for (let i = 0; i < cleanups.length; i++) cleanups[i]();
            cleanups  =  [];
            if (error) reject(error); else resolve();
        };

        if (abortSignal) {
            const onAbort  =  function() { finish(VghLantern__ProjectedEdges__IdleWatch__AbortError()); };
            abortSignal.addEventListener('abort', onAbort);
            cleanups.push(function() { abortSignal.removeEventListener('abort', onAbort); });
        }

        cleanups.push(VghLantern__ProjectedEdges__IdleWatch__OnPromote(pace, function() { finish(null); }));

        return {
            Finish    : finish,
            OnCleanup : function(cleanup) { if (settled) cleanup(); else cleanups.push(cleanup); },
            IsSettled : function() { return settled; }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Wait Until Input Has Been Still Long Enough
    // ------------------------------------------------------------
    // Resolves at once for an explicit render, and the moment a passive one is
    // promoted. Rejects with an AbortError the moment the render is cancelled, so an
    // edit never waits behind a stale stage 3. Any input during the wait moves the
    // finishing line, because the check reads the last input afresh each time.
    export function VghLantern__ProjectedEdges__IdleWatch__WaitForQuiet(pace, abortSignal) {
        VghLantern__ProjectedEdges__IdleWatch__Start();

        return new Promise(function(resolve, reject) {
            const waiter  =  VghLantern__ProjectedEdges__IdleWatch__Waiter(pace, abortSignal, resolve, reject);
            let   timer   =  null;

            waiter.OnCleanup(function() { clearTimeout(timer); });

            const check  =  function() {
                if (waiter.IsSettled()) return;
                if (abortSignal && abortSignal.aborted) { waiter.Finish(VghLantern__ProjectedEdges__IdleWatch__AbortError()); return; }
                if (pace.IsExplicit) { waiter.Finish(null); return; }

                const stillFor  =  performance.now() - VghLantern__ProjectedEdges__IdleWatch__LastInput;
                if (stillFor >= pace.IdleAfterMs) { waiter.Finish(null); return; }

                timer  =  setTimeout(check, Math.max(1, Math.ceil(pace.IdleAfterMs - stillFor)));
            };

            check();
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | The Next Chance to Work
    // ------------------------------------------------------------
    // In a passive stage 3 the work runs only when the browser says it is idle.
    // Elsewhere, and wherever requestIdleCallback is missing, it is the Scheduler's
    // next frame, which already races a timer so a background tab never hangs it.
    //
    // The idle callback carries IdleAfterMs as its timeout: a page that is never
    // idle (a 3D view kept turning) still lets one slice through that often, so
    // stage 3 creeps on rather than stalling for good. A promote or a cancel ends
    // the wait at once.
    export function VghLantern__ProjectedEdges__IdleWatch__NextSlice(pace, abortSignal) {
        if (!pace.IsIdle || typeof requestIdleCallback !== 'function') {
            return VghLantern__ProjectedEdges__Scheduler__NextFrame();
        }

        return new Promise(function(resolve, reject) {
            const waiter  =  VghLantern__ProjectedEdges__IdleWatch__Waiter(pace, abortSignal, resolve, reject);
            const handle  =  requestIdleCallback(function() { waiter.Finish(null); }, { timeout : Math.max(1, pace.IdleAfterMs) });

            waiter.OnCleanup(function() {
                if (typeof cancelIdleCallback === 'function') cancelIdleCallback(handle);
            });

            if (abortSignal && abortSignal.aborted) waiter.Finish(VghLantern__ProjectedEdges__IdleWatch__AbortError());
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | A Time Slicer on the Pace's Budget
    // ------------------------------------------------------------
    // The same { Tick() } the Scheduler's slicer gives, so every loop that takes a
    // slicer takes this one unchanged. The budget is read from the pace at every
    // tick rather than once, so a promote lifts a slicer already in use: a 4 ms idle
    // slice becomes a 64 ms explicit one at its next tick.
    export function VghLantern__ProjectedEdges__IdleWatch__CreateSlicer(pace, abortSignal) {
        let sliceStartedAt  =  performance.now();

        const throwIfAborted  =  function() {
            if (abortSignal && abortSignal.aborted) throw VghLantern__ProjectedEdges__IdleWatch__AbortError();
        };

        return {
            Tick : async function() {
                throwIfAborted();
                if ((performance.now() - sliceStartedAt) < pace.SliceMs) return;

                await VghLantern__ProjectedEdges__IdleWatch__NextSlice(pace, abortSignal);
                sliceStartedAt  =  performance.now();

                throwIfAborted();                                             // <-- The cancel arrives while the browser has the slice
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
