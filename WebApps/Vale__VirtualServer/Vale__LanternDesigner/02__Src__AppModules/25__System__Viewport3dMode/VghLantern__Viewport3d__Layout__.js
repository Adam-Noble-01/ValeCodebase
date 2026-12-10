/* =============================================================================
   VGHLANTERN - DEDICATED 3D VIEWPORT MODE | LAYOUT
   =============================================================================

   FILE       : VghLantern__Viewport3d__Layout__.js
   NAMESPACE  : VghLantern
   MODULE     : System - Viewport3d - Layout
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Own the full-screen 3D View mode: surface lifecycle and overlay
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - Mounts one Env3d surface into the full-bleed 3D View mode panel and holds the
     surface handle for the life of the session.
   - Renders the control overlay through Viewport3d__Controls and services its
     intents: camera presets, zoom-extents, display mode, cross section and
     lantern selection.
   - Attaches the Env3d hover inspector and feeds its payloads to
     Viewport3d__InspectorPanel, so hovering a member names it, counts its
     siblings and shades the rest of the model back.
   - Attaches the 3D measure tool (28__System__MeasureTool3d) and feeds its
     reports to the menu's Measure section and to Viewport3d__MeasureBar.
   - Roof vents (v0.10.17): services the menu's Open All Vents button, keeps the
     Roof Vents group in step from the pipeline's vents-changed window event,
     and shows the Detail Library's own hover chip over a vent's moving part.
   - The vent opening control (D33, v0.10.24): the vent chosen, the angle (a
     slider drag moves the sash at most once a frame, through its own frame
     coalescer), the typed angle, the runtime's presets and Open / Shut.
   - Rebuilds the model whenever geometry is re-solved, and resizes the drawing
     buffer whenever the mode is entered or the window changes size.
   - Classic script; it waits for the ESM bootstrap to publish the pipeline rather
     than importing Three.js itself.

   -----------------------------------------------------------------------------

   RELATIONSHIP TO THE EDITOR'S 3D PANEL:
   Two separate surfaces, deliberately. The editor panel is a small check-as-you-go
   view sharing screen space with the controls; this mode is the full-screen review
   view. Sharing one surface between them would mean tearing down and re-mounting a
   GL context on every mode switch, which is both slower and visibly janky.

   WHY THE SURFACE IS KEPT ALIVE:
   Config decides via DisposeOnModeExit. Default is to keep it, so returning to the
   3D View is instant; machines short of GPU memory can flip it to dispose.

   KEPT ALIVE, BUT NOT REBUILT WHILE HIDDEN (v0.10.6):
   Until v0.10.5 the kept surface rebuilt the whole model on every solve made in
   another mode (every slider step in the Lantern Editor). Solves now reach it
   through the frame coalescer: at most once a frame, never two in flight, and
   none while another mode is current. Nothing is lost, because Init redraws the
   surface on every entry to this mode.

   -----------------------------------------------------------------------------

   DEVELOPMENT LOG:
   09-Dec-2026 - Version 0.10.24 - The vent opening control (D33): the chosen vent,
                 the angle slider coalesced to one move a frame, the typed angle,
                 the presets and Open / Shut.
   08-Dec-2026 - Version 0.10.17 - Roof vents: the Open All Vents button, the Roof
                 Vents group kept in step by the vents-changed event, and the
                 Detail Library's hover chip, made on first need.
   08-Dec-2026 - Version 0.10.12 - The Cut Position slider: a drag is coalesced to
                 one cut a frame through its own frame coalescer, and the slider is
                 kept in step whenever the cut or the model changes.
   04-Dec-2026 - Version 0.10.6 - Solves rebuild through the frame coalescer, and
                 not at all while this mode is hidden.

   ============================================================================= */

// =============================================================================
// REGION | Dedicated 3D Viewport Layout Module
// =============================================================================

const VghLantern__Viewport3d__Layout = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Identifiers
    // ------------------------------------------------------------
    const DOM_CONTAINER        =  'VghLantern__Viewport3d__Container';
    const DOM_CANVAS_HOST      =  'VghLantern__Viewport3d__CanvasHost';
    const DOM_CONTROLS_OVERLAY =  'VghLantern__Viewport3d__ControlsOverlay';
    const CSS_SETOUT_LEGEND    =  'VghLantern__Viewport3d__SetOutLegend';     // <-- The setting out key's own class (SetOutLegend's CSS_PANEL)
    const FREE_GAP_PX          =  8;                                          // <-- The inspector panel's own edge gap (InspectorPanel EDGE_PADDING_PX)
    // ------------------------------------------------------------


    // MODULE CONSTANTS | CSS Class Names and Copy
    // ------------------------------------------------------------
    const CSS_PENDING        =  'VghLantern__Viewport3d__Pending';
    const CSS_EMPTY_STATE    =  'VghLantern__Viewport3d__EmptyState';

    const PENDING_MESSAGE    =  'Starting the 3D view...';
    const NO_LANTERN_MESSAGE =  'Select a lantern in the Lantern Editor to view it in 3D.';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Readiness Bridge
    // ------------------------------------------------------------
    const READY_EVENT_NAME   =  'vghlantern-env3d-ready';                     // <-- Dispatched by Env3d Bootstrap
    const RESIZE_DEBOUNCE_MS =  120;                                          // <-- Coalesces window resize storms into one buffer resize
    // ------------------------------------------------------------


    // MODULE VARIABLES | Surface and Lifecycle State
    // ------------------------------------------------------------
    let VghLantern__Viewport3dLayout__Surface       =  null;                  // <-- Opaque Env3d surface handle
    let VghLantern__Viewport3dLayout__IsSubscribed  =  false;                 // <-- Guards duplicate StateManager listeners
    let VghLantern__Viewport3dLayout__IsMounting    =  false;                 // <-- Prevents a second mount while the ESM stack resolves
    let VghLantern__Viewport3dLayout__ResizeTimerId =  null;                  // <-- Pending debounced resize handle
    let VghLantern__Viewport3dLayout__Coalescer     =  null;                  // <-- v0.10.6 frame coalescer handle, made on first use
    let VghLantern__Viewport3dLayout__CutCoalescer  =  null;                  // <-- v0.10.12 one cut a frame while the Cut Position slider moves
    let VghLantern__Viewport3dLayout__CutWantedMm   =  null;                  // <-- The latest position the slider asked for
    let VghLantern__Viewport3dLayout__VentListener  =  null;                  // <-- v0.10.17 the vents-changed window listener, while mounted
    let VghLantern__Viewport3dLayout__VentChip      =  null;                  // <-- The Detail Library's hover chip, once made
    let VghLantern__Viewport3dLayout__VentChipState =  'none';                // <-- 'none' | 'loading' | 'ready' | 'failed'
    let VghLantern__Viewport3dLayout__VentPayload   =  null;                  // <-- The last inspector payload, for a chip that lands late
    let VghLantern__Viewport3dLayout__AngleCoalescer=  null;                  // <-- v0.10.24 one sash move a frame while the opening slider moves
    let VghLantern__Viewport3dLayout__AngleWanted   =  null;                  // <-- The latest angle the slider asked for
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config and State Access
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get the Dedicated Viewport Mode Config Block
    // ------------------------------------------------------------
    function VghLantern__Viewport3dLayout__ModeConfig() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader) return {};

        var env3dCfg  =  ConfigLoader.VghLantern__ConfigLoader__GetSection('Env3d') || {};
        return env3dCfg['VghLantern__Env3d__Config__DedicatedViewportMode'] || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Run a Callback Once the 3D Pipeline Is Available
    // ------------------------------------------------------------
    function VghLantern__Viewport3dLayout__WhenPipelineReady(callback) {
        if (window.VghLantern__Env3d__RenderPipeline) {
            callback(window.VghLantern__Env3d__RenderPipeline);
            return;
        }

        if (typeof window.VghLantern__Env3d__WhenReady === 'function') {
            window.VghLantern__Env3d__WhenReady(callback);
            return;
        }

        window.addEventListener(READY_EVENT_NAME, function VghLantern__Viewport3dLayout__OnReady(ev) {
            window.removeEventListener(READY_EVENT_NAME, VghLantern__Viewport3dLayout__OnReady);
            callback(ev.detail.Pipeline);
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Overlay Coordination
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Build the Intent Callback Map Handed to the Overlay
    // ------------------------------------------------------------
    // The overlay reports intent; every decision about the live surface is made
    // here, which keeps the surface handle out of the overlay entirely.
    function VghLantern__Viewport3dLayout__BuildOverlayCallbacks() {
        return {
            OnPreset: function(presetKey) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                var Controls  =  window.VghLantern__Viewport3d__Controls;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface) return;

                pipeline.VghLantern__Env3d__RenderPipeline__ApplyPreset(VghLantern__Viewport3dLayout__Surface, presetKey);
                if (Controls) Controls.VghLantern__Viewport3d__Controls__SetActivePreset(presetKey);
            },

            OnZoomExtents: function() {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface) return;
                pipeline.VghLantern__Env3d__RenderPipeline__ZoomExtents(VghLantern__Viewport3dLayout__Surface);
            },

            OnDisplayMode: function(modeKey) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface) return;

                pipeline.VghLantern__Env3d__RenderPipeline__SetDisplayMode(VghLantern__Viewport3dLayout__Surface, modeKey);
                VghLantern__Viewport3dLayout__SyncDisplayMode();
            },

            OnElementView: function(viewKey) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface) return;

                pipeline.VghLantern__Env3d__RenderPipeline__SetElementView(VghLantern__Viewport3dLayout__Surface, viewKey);
                VghLantern__Viewport3dLayout__SyncElementView();
            },

            OnSectionMode: function(modeKey) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface) return;

                pipeline.VghLantern__Env3d__RenderPipeline__SetSectionMode(VghLantern__Viewport3dLayout__Surface, modeKey);
                VghLantern__Viewport3dLayout__SyncSectionMode();
            },

            OnSectionPosition: function(positionMm) {
                VghLantern__Viewport3dLayout__CutWantedMm  =  (typeof positionMm === 'number') ? positionMm : null;
                VghLantern__Viewport3dLayout__RequestCut();
            },

            OnLanternSelected: function(lanternIndex) {
                var StateManager  =  window.VghLantern__AppCore__StateManager;
                if (!StateManager || typeof lanternIndex !== 'number' || isNaN(lanternIndex)) return;
                StateManager.VghLantern__StateManager__SetCurrentLanternIndex(lanternIndex); // <-- Solve and redraw follow from the state event
            },

            OnMeasureTool: function(toolKey) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__SetMeasureTool) return;

                var current  =  pipeline.VghLantern__Env3d__RenderPipeline__GetMeasureTool(VghLantern__Viewport3dLayout__Surface);
                pipeline.VghLantern__Env3d__RenderPipeline__SetMeasureTool(
                    VghLantern__Viewport3dLayout__Surface, current === toolKey ? '' : toolKey);   // <-- A second press switches the tool off
            },

            OnMeasurePrecision: function(precisionKey) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__SetMeasurePrecision) return;
                pipeline.VghLantern__Env3d__RenderPipeline__SetMeasurePrecision(VghLantern__Viewport3dLayout__Surface, precisionKey);
            },

            OnMeasureSelect: function(measureId) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__SelectMeasurement) return;
                pipeline.VghLantern__Env3d__RenderPipeline__SelectMeasurement(VghLantern__Viewport3dLayout__Surface, measureId);
            },

            OnMeasureDelete: function(measureId) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__DeleteMeasurement) return;
                pipeline.VghLantern__Env3d__RenderPipeline__DeleteMeasurement(VghLantern__Viewport3dLayout__Surface, measureId);
            },

            OnMeasureClear: function() {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__ClearMeasurements) return;
                pipeline.VghLantern__Env3d__RenderPipeline__ClearMeasurements(VghLantern__Viewport3dLayout__Surface);
            },

            OnRoofVents: function() {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__OpenAllVents) return;

                // One button: any vent open (or opening) shuts them all, else all open.
                if (pipeline.VghLantern__Env3d__RenderPipeline__AnyVentOpen(VghLantern__Viewport3dLayout__Surface)) {
                    pipeline.VghLantern__Env3d__RenderPipeline__ShutAllVents(VghLantern__Viewport3dLayout__Surface);
                } else {
                    pipeline.VghLantern__Env3d__RenderPipeline__OpenAllVents(VghLantern__Viewport3dLayout__Surface);
                }
                VghLantern__Viewport3dLayout__SyncRoofVents();
            },

            // THE VENT OPENING CONTROL (D33, v0.10.24). ventId '' is every vent.
            OnVentChoose: function(ventId) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__ChooseVent) return;
                pipeline.VghLantern__Env3d__RenderPipeline__ChooseVent(VghLantern__Viewport3dLayout__Surface, ventId || '');
                VghLantern__Viewport3dLayout__SyncRoofVents();
            },

            // phase 'live' (a slider step), 'commit' (the drag ends) or
            // 'typed' (a number entered: the sash animates to it).
            OnVentAngle: function(angleDeg, phase) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__SetVentAngle) return;
                if (typeof angleDeg !== 'number' || isNaN(angleDeg)) return;

                if (phase === 'live') {
                    VghLantern__Viewport3dLayout__AngleWanted  =  angleDeg;
                    VghLantern__Viewport3dLayout__RequestVentAngle();
                    return;
                }

                VghLantern__Viewport3dLayout__AngleWanted  =  null;
                if (phase === 'commit') {
                    pipeline.VghLantern__Env3d__RenderPipeline__SetVentAngle(VghLantern__Viewport3dLayout__Surface, angleDeg, true);
                    pipeline.VghLantern__Env3d__RenderPipeline__SettleVentAngle(VghLantern__Viewport3dLayout__Surface);
                } else {
                    pipeline.VghLantern__Env3d__RenderPipeline__SetVentAngle(VghLantern__Viewport3dLayout__Surface, angleDeg, false);
                }
                VghLantern__Viewport3dLayout__SyncRoofVents();
            },

            OnVentPreset: function(presetKey) {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__ApplyVentPreset) return;
                pipeline.VghLantern__Env3d__RenderPipeline__ApplyVentPreset(VghLantern__Viewport3dLayout__Surface, presetKey);
                VghLantern__Viewport3dLayout__SyncRoofVents();
            },

            OnVentToggle: function() {
                var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
                if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__ToggleVentOpening) return;
                pipeline.VghLantern__Env3d__RenderPipeline__ToggleVentOpening(VghLantern__Viewport3dLayout__Surface);
                VghLantern__Viewport3dLayout__SyncRoofVents();
            }
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render the Control Overlay
    // ------------------------------------------------------------
    function VghLantern__Viewport3dLayout__RenderOverlay() {
        var Controls     =  window.VghLantern__Viewport3d__Controls;
        var overlayHost  =  document.getElementById(DOM_CONTROLS_OVERLAY);
        if (!Controls || !overlayHost) return;

        Controls.VghLantern__Viewport3d__Controls__Render(
            overlayHost, VghLantern__Viewport3dLayout__BuildOverlayCallbacks()
        );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Model Inspection
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Attach the Hover Inspector and Its Readout Panel
    // ------------------------------------------------------------
    // Two independent gates, both honoured. The pipeline decides whether the
    // feature exists at all; this mode decides whether it wants it. The panel is
    // only built once the pipeline confirms it has something to feed it, so a
    // disabled feature leaves no empty element in the DOM.
    function VghLantern__Viewport3dLayout__AttachInspector() {
        var pipeline   =  window.VghLantern__Env3d__RenderPipeline;
        var Panel      =  window.VghLantern__Viewport3d__InspectorPanel;
        var container  =  document.getElementById(DOM_CONTAINER);

        if (!pipeline || !Panel || !container) return;
        if (!VghLantern__Viewport3dLayout__Surface) return;
        var ConfigLoaderForInspector  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoaderForInspector.VghLantern__ConfigLoader__RequireBoolean(
                VghLantern__Viewport3dLayout__ModeConfig(), 'ShowHoverInspector',
                'Na__Env3d__Config.json -> VghLantern__Env3d__Config__DedicatedViewportMode')) {
            return;
        }
        if (!pipeline.VghLantern__Env3d__RenderPipeline__AttachInspector) return;

        var attached  =  pipeline.VghLantern__Env3d__RenderPipeline__AttachInspector(
            VghLantern__Viewport3dLayout__Surface,
            function(payload) {
                Panel.VghLantern__Viewport3d__InspectorPanel__Show(payload);
                VghLantern__Viewport3dLayout__UpdateVentChip(payload);       // <-- v0.10.17 the Detail Library's prompt over a vent
            }
        );

        if (attached) Panel.VghLantern__Viewport3d__InspectorPanel__Render(container, VghLantern__Viewport3dLayout__FreeRect);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The 3D View's Free Area, Clear of Its Panels (v0.10.24)
    // ------------------------------------------------------------
    // { Left, Top, Right, Bottom } in client px: the canvas host, less the tools
    // panel and the setting out key wherever they show, each with the inspector's
    // own edge gap. Hover hints and the inspector card are kept inside it.
    function VghLantern__Viewport3dLayout__FreeRect() {
        var host  =  document.getElementById(DOM_CANVAS_HOST);
        if (!host) return null;

        var rect  =  host.getBoundingClientRect();
        var free  =  { Left : rect.left, Top : rect.top, Right : rect.right, Bottom : rect.bottom };
        var container  =  document.getElementById(DOM_CONTAINER);
        var panels     =  [document.getElementById(DOM_CONTROLS_OVERLAY),
                           container ? container.querySelector('.' + CSS_SETOUT_LEGEND) : null];

        for (var i = 0; i < panels.length; i++) {
            if (!panels[i] || panels[i].hidden) continue;
            var box  =  panels[i].getBoundingClientRect();
            if (box.width <= 0 || box.height <= 0) continue;                  // <-- Not shown
            if (box.left >= (free.Left + free.Right) / 2) free.Right  =  Math.min(free.Right, box.left - FREE_GAP_PX);
            else                                          free.Left   =  Math.max(free.Left, box.right + FREE_GAP_PX);
        }
        free.Left    +=  FREE_GAP_PX;
        free.Top     +=  FREE_GAP_PX;
        free.Bottom  -=  FREE_GAP_PX;
        if (!(free.Right - FREE_GAP_PX > free.Left)) return null;            // <-- No room: leave placement to each piece
        free.Right   -=  FREE_GAP_PX;
        return free;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Create the Setting Out Key Panel
    // ------------------------------------------------------------
    function VghLantern__Viewport3dLayout__AttachSetOutLegend() {
        var Legend     =  window.VghLantern__Viewport3d__SetOutLegend;
        var container  =  document.getElementById(DOM_CONTAINER);
        if (!Legend || !container) return;

        Legend.VghLantern__Viewport3d__SetOutLegend__Render(container);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Hand the Measure Tool's Report to the Menu and the Bar
    // ------------------------------------------------------------
    // The tool owns what is measured; the menu's highlights, its list and the bar
    // are all derived from its report, so none of them can disagree with the
    // dimensions on screen.
    function VghLantern__Viewport3dLayout__OnMeasureChanged(payload) {
        var Controls  =  window.VghLantern__Viewport3d__Controls;
        var Bar       =  window.VghLantern__Viewport3d__MeasureBar;
        if (!payload) return;

        if (Bar) Bar.VghLantern__Viewport3d__MeasureBar__Show(payload);
        if (!Controls) return;

        Controls.VghLantern__Viewport3d__Controls__SetActiveMeasureTool(payload.Tool);
        Controls.VghLantern__Viewport3d__Controls__SetActiveMeasurePrecision(payload.PrecisionKey);
        Controls.VghLantern__Viewport3d__Controls__SetMeasurements(payload.Rows, payload.ListRevision);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Attach the Measure Tool and Its Bar
    // ------------------------------------------------------------
    // Idempotent, like the inspector's: this mode renders on every entry. Two
    // gates, both honoured: the pipeline decides whether the feature exists
    // (Na__Measure3d__Config.json), this mode whether it wants it (ShowMeasureTools).
    function VghLantern__Viewport3dLayout__AttachMeasure() {
        var pipeline   =  window.VghLantern__Env3d__RenderPipeline;
        var Bar        =  window.VghLantern__Viewport3d__MeasureBar;
        var container  =  document.getElementById(DOM_CONTAINER);

        if (!pipeline || !container || !VghLantern__Viewport3dLayout__Surface) return;
        if (!pipeline.VghLantern__Env3d__RenderPipeline__AttachMeasure) return;
        if (VghLantern__Viewport3dLayout__ModeConfig().ShowMeasureTools === false) return;

        if (Bar) {
            Bar.VghLantern__Viewport3d__MeasureBar__Render(container, {
                OnUndo : function() {
                    var livePipeline  =  window.VghLantern__Env3d__RenderPipeline;
                    if (livePipeline && VghLantern__Viewport3dLayout__Surface) {
                        livePipeline.VghLantern__Env3d__RenderPipeline__UndoMeasurement(VghLantern__Viewport3dLayout__Surface);
                    }
                },
                OnDone : function() {
                    var livePipeline  =  window.VghLantern__Env3d__RenderPipeline;
                    if (livePipeline && VghLantern__Viewport3dLayout__Surface) {
                        livePipeline.VghLantern__Env3d__RenderPipeline__SetMeasureTool(VghLantern__Viewport3dLayout__Surface, '');
                    }
                }
            });
        }

        pipeline.VghLantern__Env3d__RenderPipeline__AttachMeasure(
            VghLantern__Viewport3dLayout__Surface, VghLantern__Viewport3dLayout__OnMeasureChanged);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Switch the Measure Tool Off, Keeping the Dimensions
    // ------------------------------------------------------------
    function VghLantern__Viewport3dLayout__StopMeasuring() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        var Bar       =  window.VghLantern__Viewport3d__MeasureBar;

        if (pipeline && pipeline.VghLantern__Env3d__RenderPipeline__SetMeasureTool && VghLantern__Viewport3dLayout__Surface) {
            pipeline.VghLantern__Env3d__RenderPipeline__SetMeasureTool(VghLantern__Viewport3dLayout__Surface, '');
        }
        if (Bar) Bar.VghLantern__Viewport3d__MeasureBar__Hide();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Drop Any Active Inspector Target
    // ------------------------------------------------------------
    function VghLantern__Viewport3dLayout__ClearInspector() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        var Panel     =  window.VghLantern__Viewport3d__InspectorPanel;

        if (pipeline && pipeline.VghLantern__Env3d__RenderPipeline__ClearInspector && VghLantern__Viewport3dLayout__Surface) {
            pipeline.VghLantern__Env3d__RenderPipeline__ClearInspector(VghLantern__Viewport3dLayout__Surface);
        }
        if (Panel) Panel.VghLantern__Viewport3d__InspectorPanel__Hide();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Setting Out Display
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Push the Surface's Display Mode Out to Both Panels
    // ------------------------------------------------------------
    // The surface owns the mode, not the UI. Both the button highlight and the
    // key panel's visibility are derived from it, so neither can disagree with
    // what is actually on screen.
    function VghLantern__Viewport3dLayout__SyncDisplayMode() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        var Controls  =  window.VghLantern__Viewport3d__Controls;
        var Legend    =  window.VghLantern__Viewport3d__SetOutLegend;
        if (!pipeline || !VghLantern__Viewport3dLayout__Surface) return;
        if (!pipeline.VghLantern__Env3d__RenderPipeline__GetDisplayMode) return;

        var modeKey  =  pipeline.VghLantern__Env3d__RenderPipeline__GetDisplayMode(VghLantern__Viewport3dLayout__Surface);

        if (Controls) Controls.VghLantern__Viewport3d__Controls__SetActiveDisplayMode(modeKey);
        if (Legend)   Legend.VghLantern__Viewport3d__SetOutLegend__SetDisplayMode(modeKey);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Push the Surface's Element View Out to the Overlay
    // ------------------------------------------------------------
    // The surface owns the view, not the UI, for the same reason it owns the
    // display mode and the cut.
    function VghLantern__Viewport3dLayout__SyncElementView() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        var Controls  =  window.VghLantern__Viewport3d__Controls;
        if (!pipeline || !Controls || !VghLantern__Viewport3dLayout__Surface) return;
        if (!pipeline.VghLantern__Env3d__RenderPipeline__GetElementView) return;

        Controls.VghLantern__Viewport3d__Controls__SetActiveElementView(
            pipeline.VghLantern__Env3d__RenderPipeline__GetElementView(VghLantern__Viewport3dLayout__Surface)
        );
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Push the Surface's Cut State Out to the Overlay
    // ------------------------------------------------------------
    // The surface owns the cut, not the UI, for the same reason it owns the display
    // mode: a highlight derived from what is actually on screen can never disagree
    // with it. Asked of the pipeline rather than remembered here, and re-asked
    // after every rebuild, because a cut chosen before a lantern was loaded is held
    // and applied the moment one arrives.
    function VghLantern__Viewport3dLayout__SyncSectionMode() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        var Controls  =  window.VghLantern__Viewport3d__Controls;
        if (!pipeline || !Controls || !VghLantern__Viewport3dLayout__Surface) return;
        if (!pipeline.VghLantern__Env3d__RenderPipeline__GetSectionMode) return;

        Controls.VghLantern__Viewport3d__Controls__SetActiveSectionMode(
            pipeline.VghLantern__Env3d__RenderPipeline__GetSectionMode(VghLantern__Viewport3dLayout__Surface)
        );

        if (pipeline.VghLantern__Env3d__RenderPipeline__GetSectionPosition && Controls.VghLantern__Viewport3d__Controls__SetSectionPosition) {
            Controls.VghLantern__Viewport3d__Controls__SetSectionPosition(
                pipeline.VghLantern__Env3d__RenderPipeline__GetSectionPosition(VghLantern__Viewport3dLayout__Surface)
            );
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Push the Surface's Roof Vents Out to the Overlay (v0.10.17)
    // ------------------------------------------------------------
    // Asked of the pipeline, never remembered here: how many vents are drawn,
    // whether any is open, and the notice to show ('' for none).
    function VghLantern__Viewport3dLayout__SyncRoofVents() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        var Controls  =  window.VghLantern__Viewport3d__Controls;
        if (!pipeline || !Controls || !VghLantern__Viewport3dLayout__Surface) return;
        if (!pipeline.VghLantern__Env3d__RenderPipeline__CountVents || !Controls.VghLantern__Viewport3d__Controls__SetRoofVents) return;

        var surface  =  VghLantern__Viewport3dLayout__Surface;
        Controls.VghLantern__Viewport3d__Controls__SetRoofVents({
            VentCount : pipeline.VghLantern__Env3d__RenderPipeline__CountVents(surface),
            AnyOpen   : pipeline.VghLantern__Env3d__RenderPipeline__AnyVentOpen(surface),
            Notice    : pipeline.VghLantern__Env3d__RenderPipeline__GetRoofVentNotice(surface),
            Opening   : pipeline.VghLantern__Env3d__RenderPipeline__GetVentOpening
                            ? pipeline.VghLantern__Env3d__RenderPipeline__GetVentOpening(surface) : null
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Move the Sash to the Slider's Angle, At Most Once a Frame (v0.10.24)
    // ------------------------------------------------------------
    // Reference: 02__Src__AppModules/03__AppUtils/VghLantern__AppUtils__FrameCoalescer__.js
    // Its own handle, as the cut's: a drag never waits on a rebuild's queue.
    function VghLantern__Viewport3dLayout__RequestVentAngle() {
        var Coalescer  =  window.VghLantern__AppUtils__FrameCoalescer;
        if (!Coalescer) {
            VghLantern__Viewport3dLayout__ApplyVentAngle();                   // <-- Utility missing: move it at once
            return;
        }

        if (!VghLantern__Viewport3dLayout__AngleCoalescer) {
            VghLantern__Viewport3dLayout__AngleCoalescer  =  Coalescer.VghLantern__FrameCoalescer__Create({
                Name      : 'Viewport3d vent opening angle',
                Redraw    : VghLantern__Viewport3dLayout__ApplyVentAngle,
                IsVisible : VghLantern__Viewport3dLayout__IsOnScreen
            });
        }

        Coalescer.VghLantern__FrameCoalescer__Request(VghLantern__Viewport3dLayout__AngleCoalescer);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put the Latest Slider Angle on the Sash
    // ------------------------------------------------------------
    // A drag that ended before its frame came has already been applied by the
    // commit, which clears the wanted angle, so nothing is moved twice.
    function VghLantern__Viewport3dLayout__ApplyVentAngle() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        var wanted    =  VghLantern__Viewport3dLayout__AngleWanted;
        VghLantern__Viewport3dLayout__AngleWanted  =  null;
        if (!pipeline || !VghLantern__Viewport3dLayout__Surface || typeof wanted !== 'number') return;
        pipeline.VghLantern__Env3d__RenderPipeline__SetVentAngle(VghLantern__Viewport3dLayout__Surface, wanted, true);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Listen for This Surface's Vents Changing (v0.10.17)
    // ------------------------------------------------------------
    // The pipeline fires one window event whenever a surface's vents are built,
    // cleared, opened or shut. Other surfaces (the editor's 3D panel, sheet
    // viewports) fire it too, so only this mode's surface is heeded.
    function VghLantern__Viewport3dLayout__ListenForVents(pipeline) {
        if (VghLantern__Viewport3dLayout__VentListener) return;
        if (!pipeline || !pipeline.VghLantern__Env3d__RenderPipeline__RoofVentsChangedEvent) return;

        var eventName  =  pipeline.VghLantern__Env3d__RenderPipeline__RoofVentsChangedEvent();
        var listener   =  function(ev) {
            if (!ev || !ev.detail || ev.detail.Surface !== VghLantern__Viewport3dLayout__Surface) return;
            VghLantern__Viewport3dLayout__SyncRoofVents();
            if (pipeline.VghLantern__Env3d__RenderPipeline__RefreshInspector) {
                pipeline.VghLantern__Env3d__RenderPipeline__RefreshInspector(VghLantern__Viewport3dLayout__Surface);   // <-- v0.10.24: the card follows every open and shut
            }
        };
        window.addEventListener(eventName, listener);
        VghLantern__Viewport3dLayout__VentListener  =  { EventName : eventName, Listener : listener };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Show or Hide the Vent Hover Chip for an Inspector Payload
    // ------------------------------------------------------------
    // The chip is the Detail Library runtime's own, so it is made only when a
    // vent is first hovered (a lantern with no vents never loads it). While it
    // loads the latest payload is kept, and shown once it lands.
    function VghLantern__Viewport3dLayout__UpdateVentChip(payload) {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        if (!pipeline || !pipeline.VghLantern__Env3d__RenderPipeline__UpdateVentHoverPrompt) return;

        VghLantern__Viewport3dLayout__VentPayload  =  payload || null;

        if (VghLantern__Viewport3dLayout__VentChipState === 'ready') {
            pipeline.VghLantern__Env3d__RenderPipeline__UpdateVentHoverPrompt(VghLantern__Viewport3dLayout__VentChip, payload,
                VghLantern__Viewport3dLayout__FreeRect());
            return;
        }
        if (VghLantern__Viewport3dLayout__VentChipState !== 'none') return;  // <-- Loading, or failed (no chip, no retry storm)

        var wantsChip  =  !!(payload && payload.RoofVent && payload.RoofVent.PromptText);
        if (!wantsChip) return;

        VghLantern__Viewport3dLayout__VentChipState  =  'loading';
        pipeline.VghLantern__Env3d__RenderPipeline__CreateVentHoverPrompt(document.body).then(function(chip) {
            if (!chip) {
                VghLantern__Viewport3dLayout__VentChipState  =  'failed';
                return;
            }
            if (!VghLantern__Viewport3dLayout__Surface) {                     // <-- Disposed while it loaded
                chip.Dispose();
                VghLantern__Viewport3dLayout__VentChipState  =  'none';
                return;
            }
            VghLantern__Viewport3dLayout__VentChip       =  chip;
            VghLantern__Viewport3dLayout__VentChipState  =  'ready';
            pipeline.VghLantern__Env3d__RenderPipeline__UpdateVentHoverPrompt(chip, VghLantern__Viewport3dLayout__VentPayload,
                VghLantern__Viewport3dLayout__FreeRect());
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hide the Vent Hover Chip
    // ------------------------------------------------------------
    function VghLantern__Viewport3dLayout__HideVentChip() {
        VghLantern__Viewport3dLayout__VentPayload  =  null;
        if (VghLantern__Viewport3dLayout__VentChip) VghLantern__Viewport3dLayout__VentChip.Hide();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Move the Cut to Where the Slider Last Asked (v0.10.12)
    // ------------------------------------------------------------
    // Run by the cut's own frame coalescer: however many steps a drag reports in a
    // frame, the cut is redrawn once, at the latest of them.
    function VghLantern__Viewport3dLayout__ApplyCutPosition() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        if (!pipeline || !VghLantern__Viewport3dLayout__Surface || !pipeline.VghLantern__Env3d__RenderPipeline__SetSectionPosition) return;

        pipeline.VghLantern__Env3d__RenderPipeline__SetSectionPosition(
            VghLantern__Viewport3dLayout__Surface, VghLantern__Viewport3dLayout__CutWantedMm);
        VghLantern__Viewport3dLayout__SyncSectionMode();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Ask for the Cut to Move, At Most Once a Frame (v0.10.12)
    // ------------------------------------------------------------
    // Reference: 02__Src__AppModules/03__AppUtils/VghLantern__AppUtils__FrameCoalescer__.js
    // Its own handle, apart from the model's: a cut never waits on a rebuild's
    // queue, and a rebuild re-derives the cut at the held position anyway.
    function VghLantern__Viewport3dLayout__RequestCut() {
        var Coalescer  =  window.VghLantern__AppUtils__FrameCoalescer;
        if (!Coalescer) {
            VghLantern__Viewport3dLayout__ApplyCutPosition();                 // <-- Utility missing: move it at once
            return;
        }

        if (!VghLantern__Viewport3dLayout__CutCoalescer) {
            VghLantern__Viewport3dLayout__CutCoalescer  =  Coalescer.VghLantern__FrameCoalescer__Create({
                Name      : 'Viewport3d cut position',
                Redraw    : VghLantern__Viewport3dLayout__ApplyCutPosition,
                IsVisible : VghLantern__Viewport3dLayout__IsOnScreen
            });
        }

        Coalescer.VghLantern__FrameCoalescer__Request(VghLantern__Viewport3dLayout__CutCoalescer);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Refresh the Setting Out Key and Check Results
    // ------------------------------------------------------------
    // Fed from what the pipeline actually drew and from the model it built, so a
    // line class switched off in config leaves the key by itself.
    function VghLantern__Viewport3dLayout__RefreshSetOutLegend() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        var Legend    =  window.VghLantern__Viewport3d__SetOutLegend;
        if (!pipeline || !Legend || !VghLantern__Viewport3dLayout__Surface) return;
        if (!pipeline.VghLantern__Env3d__RenderPipeline__GetSetOutLegend) return;

        Legend.VghLantern__Viewport3d__SetOutLegend__SetContent(
            pipeline.VghLantern__Env3d__RenderPipeline__GetSetOutLegend(VghLantern__Viewport3dLayout__Surface),
            pipeline.VghLantern__Env3d__RenderPipeline__GetSetOutModel(VghLantern__Viewport3dLayout__Surface)
        );
        VghLantern__Viewport3dLayout__SyncDisplayMode();
        VghLantern__Viewport3dLayout__SyncElementView();                      // <-- A rebuild re-applies the element view, so the highlight follows it
        VghLantern__Viewport3dLayout__SyncSectionMode();                      // <-- A rebuild re-derives the cut, so the highlight follows it
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mount and Redraw
// -----------------------------------------------------------------------------

    // FUNCTION | Rebuild the Model from the Currently Solved Geometry
    // ------------------------------------------------------------
    async function VghLantern__Viewport3d__Layout__Redraw() {
        var pipeline      =  window.VghLantern__Env3d__RenderPipeline;
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        if (!pipeline || !StateManager || !VghLantern__Viewport3dLayout__Surface) return;

        await pipeline.VghLantern__Env3d__RenderPipeline__Render(
            VghLantern__Viewport3dLayout__Surface,
            StateManager.VghLantern__StateManager__GetSolvedSkeleton(),
            StateManager.VghLantern__StateManager__GetSolvedBarSet(),
            StateManager.VghLantern__StateManager__GetCurrentLantern()
        );

        VghLantern__Viewport3dLayout__RefreshSetOutLegend();                  // <-- Key and checks follow every rebuild
        VghLantern__Viewport3dLayout__SyncRoofVents();                        // <-- And the Roof Vents group (the event covers changes between)
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Mount the Surface Once the Pipeline Has Resolved
    // ------------------------------------------------------------
    async function VghLantern__Viewport3dLayout__MountWithPipeline(pipeline) {
        var canvasHost  =  document.getElementById(DOM_CANVAS_HOST);
        if (!canvasHost) return;

        canvasHost.innerHTML  =  '';                                          // <-- Clear the pending message before the canvas lands

        var modeConfig  =  VghLantern__Viewport3dLayout__ModeConfig();

        // This mode is the review surface, so it is the one surface allowed under the
        // ground plane - the editor's 3D panel and the drawing sheet viewports mount
        // with no options at all and keep the clamp above the horizon.
        VghLantern__Viewport3dLayout__Surface  =  pipeline.VghLantern__Env3d__RenderPipeline__Mount(canvasHost, {
            AllowBelowGroundOrbit : modeConfig.AllowBelowGroundOrbit === true
        });
        if (!VghLantern__Viewport3dLayout__Surface) return;

        if (modeConfig.DefaultPreset) {
            pipeline.VghLantern__Env3d__RenderPipeline__ApplyPreset(
                VghLantern__Viewport3dLayout__Surface, modeConfig.DefaultPreset
            );
        }

        VghLantern__Viewport3dLayout__RenderOverlay();                        // <-- Presets only exist once the pipeline is up

        var Controls  =  window.VghLantern__Viewport3d__Controls;
        if (Controls && modeConfig.DefaultPreset) {
            Controls.VghLantern__Viewport3d__Controls__SetActivePreset(modeConfig.DefaultPreset);
        }

        VghLantern__Viewport3dLayout__AttachInspector();                      // <-- Before the first draw, so the model is pickable as soon as it lands
        VghLantern__Viewport3dLayout__AttachMeasure();
        VghLantern__Viewport3dLayout__AttachSetOutLegend();
        VghLantern__Viewport3dLayout__ListenForVents(pipeline);               // <-- v0.10.17 before the first draw, which builds the vents
        VghLantern__Viewport3dLayout__Subscribe();
        await VghLantern__Viewport3d__Layout__Redraw();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Event Binding
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Handle a Debounced Window Resize
    // ------------------------------------------------------------
    function VghLantern__Viewport3dLayout__OnWindowResize() {
        if (VghLantern__Viewport3dLayout__ResizeTimerId) {
            clearTimeout(VghLantern__Viewport3dLayout__ResizeTimerId);
        }

        VghLantern__Viewport3dLayout__ResizeTimerId  =  setTimeout(function() {
            VghLantern__Viewport3dLayout__ResizeTimerId  =  null;
            VghLantern__Viewport3d__Layout__Resize();
        }, RESIZE_DEBOUNCE_MS);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether This Mode's Surface Is On Screen
    // ------------------------------------------------------------
    // Hidden whenever another mode is current. A skipped rebuild needs no catch-up
    // here: Init redraws the kept surface on every entry to the mode.
    function VghLantern__Viewport3dLayout__IsOnScreen() {
        var ModeManager  =  window.VghLantern__AppCore__ModeManager;
        if (!VghLantern__Viewport3dLayout__Surface) return false;
        if (ModeManager && ModeManager.VghLantern__ModeManager__GetCurrentMode() !== 'Viewport3d') return false;

        var canvasHost  =  document.getElementById(DOM_CANVAS_HOST);
        return !!canvasHost && canvasHost.offsetWidth > 0 && canvasHost.offsetHeight > 0;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Ask for a Coalesced Rebuild (v0.10.6)
    // ------------------------------------------------------------
    // Reference: 02__Src__AppModules/03__AppUtils/VghLantern__AppUtils__FrameCoalescer__.js
    function VghLantern__Viewport3dLayout__RequestRedraw() {
        var Coalescer  =  window.VghLantern__AppUtils__FrameCoalescer;
        if (!Coalescer) {
            void VghLantern__Viewport3d__Layout__Redraw();                    // <-- Utility missing: the pre-v0.10.6 behaviour
            return;
        }

        if (!VghLantern__Viewport3dLayout__Coalescer) {
            VghLantern__Viewport3dLayout__Coalescer  =  Coalescer.VghLantern__FrameCoalescer__Create({
                Name      : 'Viewport3d surface',
                Redraw    : VghLantern__Viewport3d__Layout__Redraw,
                IsVisible : VghLantern__Viewport3dLayout__IsOnScreen
            });
        }

        Coalescer.VghLantern__FrameCoalescer__Request(VghLantern__Viewport3dLayout__Coalescer);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Subscribe to State and Window Events
    // ------------------------------------------------------------
    function VghLantern__Viewport3dLayout__Subscribe() {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        if (VghLantern__Viewport3dLayout__IsSubscribed) return;

        if (StateManager) {
            StateManager.VghLantern__StateManager__On('geometrySolved', VghLantern__Viewport3dLayout__RequestRedraw);

            StateManager.VghLantern__StateManager__On('projectChanged', function() {
                VghLantern__Viewport3dLayout__RenderOverlay();                // <-- Lantern selector contents follow the project
            });
        }

        window.addEventListener('resize', VghLantern__Viewport3dLayout__OnWindowResize);

        VghLantern__Viewport3dLayout__IsSubscribed  =  true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API Implementation
// -----------------------------------------------------------------------------

    // FUNCTION | Enter the 3D View Mode
    // ------------------------------------------------------------
    // Idempotent. First entry mounts the surface; later entries only resize the
    // drawing buffer and repaint the overlay, because the panel was display:none
    // while another mode was active and so had zero measurable size.
    async function VghLantern__Viewport3d__Layout__Init() {
        var canvasHost  =  document.getElementById(DOM_CANVAS_HOST);
        if (!canvasHost) return;

        if (VghLantern__Viewport3dLayout__Surface) {
            VghLantern__Viewport3d__Layout__Resize();
            VghLantern__Viewport3dLayout__RenderOverlay();
            VghLantern__Viewport3dLayout__AttachInspector();                  // <-- Idempotent, and covers a first mount that raced the config load
            VghLantern__Viewport3dLayout__AttachMeasure();
            VghLantern__Viewport3dLayout__AttachSetOutLegend();
            await VghLantern__Viewport3d__Layout__Redraw();
            return;
        }

        if (VghLantern__Viewport3dLayout__IsMounting) return;                 // <-- A mount is already waiting on the ESM stack
        VghLantern__Viewport3dLayout__IsMounting  =  true;

        var StateManager  =  window.VghLantern__AppCore__StateManager;
        var lantern       =  StateManager ? StateManager.VghLantern__StateManager__GetCurrentLantern() : null;

        canvasHost.innerHTML  =  lantern
            ? '<p class="' + CSS_PENDING + '">' + PENDING_MESSAGE + '</p>'
            : '<p class="' + CSS_EMPTY_STATE + '">' + NO_LANTERN_MESSAGE + '</p>';

        VghLantern__Viewport3dLayout__WhenPipelineReady(function(pipeline) {
            VghLantern__Viewport3dLayout__IsMounting  =  false;
            void VghLantern__Viewport3dLayout__MountWithPipeline(pipeline);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Resize the Drawing Buffer to the Host
    // ------------------------------------------------------------
    function VghLantern__Viewport3d__Layout__Resize() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        if (!pipeline || !VghLantern__Viewport3dLayout__Surface) return;
        pipeline.VghLantern__Env3d__RenderPipeline__Resize(VghLantern__Viewport3dLayout__Surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Return the Live Surface Handle
    // ------------------------------------------------------------
    // The drawing editor prefers this surface for the sheet's 3D view, because the
    // full-screen mode is where a reviewer sets the angle they actually want.
    function VghLantern__Viewport3d__Layout__GetSurface() {
        return VghLantern__Viewport3dLayout__Surface;
    }
    // ------------------------------------------------------------


    // FUNCTION | Dispose the Surface and Release the GL Context
    // ------------------------------------------------------------
    function VghLantern__Viewport3d__Layout__Dispose() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        var Panel     =  window.VghLantern__Viewport3d__InspectorPanel;

        if (pipeline && VghLantern__Viewport3dLayout__Surface) {
            pipeline.VghLantern__Env3d__RenderPipeline__Dispose(VghLantern__Viewport3dLayout__Surface);
        }
        if (Panel) Panel.VghLantern__Viewport3d__InspectorPanel__Dispose();
        if (window.VghLantern__Viewport3d__SetOutLegend) {
            window.VghLantern__Viewport3d__SetOutLegend.VghLantern__Viewport3d__SetOutLegend__Dispose();
        }
        if (window.VghLantern__Viewport3d__MeasureBar) {
            window.VghLantern__Viewport3d__MeasureBar.VghLantern__Viewport3d__MeasureBar__Dispose();
        }
        if (VghLantern__Viewport3dLayout__VentListener) {
            window.removeEventListener(VghLantern__Viewport3dLayout__VentListener.EventName,
                                       VghLantern__Viewport3dLayout__VentListener.Listener);
            VghLantern__Viewport3dLayout__VentListener  =  null;
        }
        if (VghLantern__Viewport3dLayout__VentChip) VghLantern__Viewport3dLayout__VentChip.Dispose();
        VghLantern__Viewport3dLayout__VentChip       =  null;
        VghLantern__Viewport3dLayout__VentChipState  =  'none';
        VghLantern__Viewport3dLayout__VentPayload    =  null;

        VghLantern__Viewport3dLayout__Surface  =  null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Leave the 3D View Mode
    // ------------------------------------------------------------
    // Only tears the context down when config asks for it, so the common case keeps
    // returning to this mode instant. The inspector is released either way: this
    // surface is the one the Drawing Editor prefers for its sheet 3D views, and a
    // member left pinned in accent blue must not follow the user onto a drawing.
    // The measure tool is switched off with it (its dimensions are kept for the
    // return): a crosshair and a suspended inspector belong to this tab alone.
    function VghLantern__Viewport3d__Layout__OnModeExit() {
        var modeConfig  =  VghLantern__Viewport3dLayout__ModeConfig();

        var ConfigLoaderForDispose  =  window.VghLantern__AppCore__ConfigLoader;
        VghLantern__Viewport3dLayout__StopMeasuring();                        // <-- First, so the inspector it resumes is then cleared
        VghLantern__Viewport3dLayout__ClearInspector();
        VghLantern__Viewport3dLayout__HideVentChip();                         // <-- The chip is on document.body: never left over another tab
        if (ConfigLoaderForDispose.VghLantern__ConfigLoader__RequireBoolean(
                modeConfig, 'DisposeOnModeExit',
                'Na__Env3d__Config.json -> VghLantern__Env3d__Config__DedicatedViewportMode')) {
            VghLantern__Viewport3d__Layout__Dispose();
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__Viewport3d__Layout__Init       : VghLantern__Viewport3d__Layout__Init,
        VghLantern__Viewport3d__Layout__Redraw     : VghLantern__Viewport3d__Layout__Redraw,
        VghLantern__Viewport3d__Layout__Resize     : VghLantern__Viewport3d__Layout__Resize,
        VghLantern__Viewport3d__Layout__GetSurface : VghLantern__Viewport3d__Layout__GetSurface,
        VghLantern__Viewport3d__Layout__OnModeExit : VghLantern__Viewport3d__Layout__OnModeExit,
        VghLantern__Viewport3d__Layout__Dispose    : VghLantern__Viewport3d__Layout__Dispose
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Viewport3d__Layout  =  VghLantern__Viewport3d__Layout;
