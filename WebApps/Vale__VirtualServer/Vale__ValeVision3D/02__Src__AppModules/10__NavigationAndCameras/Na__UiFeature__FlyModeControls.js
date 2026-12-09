// =============================================================================
// VALEVISION3D - FLY MODE UI CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__FlyModeControls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : FlyModeControls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Fly mode system initialisation and toggle orchestration
// CREATED    : 09-Jun-2026
//
// DESCRIPTION:
// - Initialises the fly mode camera engine and re-uses the existing door
//   proximity system so doors automatically open as the user flies past them
//   (matching walk mode behaviour).
// - Stores controls, renderer, and device type in module-level state so
//   callers only supply these references once at initialisation time.
// - Provides a single ToggleFlyMode function that activates / deactivates
//   fly mode and fires optional caller-supplied UI callbacks so the index
//   shell can update its own status indicators without this module knowing
//   anything about them.
// - Routes mode transitions through Na__Navmode__ModeTransition for seamless
//   3D raycast dolly-zoom spatial continuity when switching between modes.
//
// INTEGRATION:
// - Call Na__UiFeature__InitializeFlyModeSystem() after scene, camera,
//   renderer, and orbit controls are ready.
// - Call Na__UiFeature__ToggleFlyMode() to switch between orbit and fly.
//   Pass onActivate / onDeactivate callbacks and optional transitionOptions.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/10__NavigationAndCameras/Na__UiFeature__FlyModeControls.js
// - Source version: TrueVision 1.0.2 (v2.190.2, 30-Nov-2026)
// - Ported on     : 30-Nov-2026 for ValeVision3D v2.99.18
// - Parity        : adapted (keeps 7-argument InitializeFlyModeSystem with fovCompensationConfig)
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 09-Dec-2026 - Version 1.1.3 (v2.99.31)
// - Clears per-scene manual-doors-only mode (Na__DoorProximity__SetManualOnly)
//   when leaving Fly mode and on manual toolbar entry (non-preservePose), while
//   preserving the flag on pose-preserving scene transitions.
//
// 30-Nov-2026 - Version 1.1.2 (v2.99.18)
// - Forwarded transitionOptions to ModeTransition for Walk/Fly handoffs,
//   in-place releases, and pose-preserving scene arrivals. Ported in lockstep
//   from TrueVision3D v2.190.2.
//
// 02-Oct-2026 - Version 1.1.1 (v2.71.3)
// - Leaving Fly now stops the 'fly-mode' active render it asked for on the
//   way in. From TrueVision3D 1.0.1 (v2.112.0).
//
// 09-Jun-2026 - Version 1.1.0
// - Added FOV compensation config wiring to ModeTransition.
//
// 09-Jun-2026 - Version 1.0.0
// - Ported from TrueVision3D Na__UiFeature__FlyModeControls.js.
// - Re-headered for ValeVision3D namespace.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Fly Mode System Logic
    // ------------------------------------------------------------
    import {
        Na__FlyMode__Initialize,
        Na__FlyMode__IsActive,
        Na__FlyMode__GetConfig
    } from './Na__Navmode__FlyMode__SystemLogic.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Mode Transition Logic
    // ------------------------------------------------------------
    import {
        Na__ModeTransition__OrbitToFly,
        Na__ModeTransition__FlyToOrbit
    } from './Na__Navmode__ModeTransition.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Fly Mode Desktop Controls
    // ------------------------------------------------------------
    import { Na__FlyModeDesktop__Activate, Na__FlyModeDesktop__Deactivate } from './Na__Navmode__FlyMode__DesktopControls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Fly Mode Touch Screen Controls
    // ------------------------------------------------------------
    import { Na__FlyModeTouch__Activate, Na__FlyModeTouch__Deactivate } from './Na__Navmode__FlyMode__TouchScreenControls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Door Proximity System (Shared With Walk Mode)
    // ------------------------------------------------------------
    import {
        Na__DoorProximity__Initialize,
        Na__DoorProximity__SetEnabled,
        Na__DoorProximity__SetManualOnly
    } from '../25__System__3dObject__InteractionSystem/3dObjectInteraction__Animation__WalkMode__ProximityToOpenDoors__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop Invalidation
    // ------------------------------------------------------------
    import {
        Na__RenderLoop__RequestActiveRender,
        Na__RenderLoop__StopActiveRender,
        Na__RenderLoop__RequestRender
    } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Fly Mode Runtime References
    // ------------------------------------------------------------
    let Na__UiFeature__FlyMode__Camera               = null;   // <-- Camera instance (for transition module)
    let Na__UiFeature__FlyMode__Controls             = null;   // <-- Orbit controls instance
    let Na__UiFeature__FlyMode__Renderer             = null;   // <-- Renderer instance
    let Na__UiFeature__FlyMode__UseTouch             = false;  // <-- Device uses touch controls
    let Na__UiFeature__FlyMode__DoorProximityEnabled = true;   // <-- Allow proximity door opening
    let Na__UiFeature__FlyMode__FovCompEnabled       = true;   // <-- FOV compensation enabled flag
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | System Initialisation
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Fly Mode System
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeFlyModeSystem(scene, camera, renderer, controls, flyConfig, useTouchControls, fovCompensationConfig) {
        Na__FlyMode__Initialize(scene, camera, renderer.domElement, flyConfig);  // <-- Init fly camera engine

        if (flyConfig && Number.isFinite(flyConfig.Navmode__FlyMode__DoorProximityThresholdMm)) {
            Na__DoorProximity__Initialize(flyConfig.Navmode__FlyMode__DoorProximityThresholdMm);
        }

        Na__UiFeature__FlyMode__Camera   = camera;                               // <-- Store camera ref (for transition module)
        Na__UiFeature__FlyMode__Controls = controls;                             // <-- Store orbit controls ref
        Na__UiFeature__FlyMode__Renderer = renderer;                             // <-- Store renderer ref
        Na__UiFeature__FlyMode__UseTouch = useTouchControls;                     // <-- Store device type flag

        if (flyConfig && typeof flyConfig.Navmode__FlyMode__DoorProximityEnabled === 'boolean') {
            Na__UiFeature__FlyMode__DoorProximityEnabled = flyConfig.Navmode__FlyMode__DoorProximityEnabled;
        }

        if (fovCompensationConfig && typeof fovCompensationConfig.Navmode__FovCompensation__Enabled === 'boolean') {
            Na__UiFeature__FlyMode__FovCompEnabled = fovCompensationConfig.Navmode__FovCompensation__Enabled;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Fly Mode Toggle
// -----------------------------------------------------------------------------

    // FUNCTION | Toggle Fly Mode On/Off
    // ------------------------------------------------------------
    function Na__UiFeature__ToggleFlyMode(onActivate, onDeactivate, transitionOptions) {
        const mergedOptions = {
            ...(transitionOptions || {}),
            disableFovCompensation : !Na__UiFeature__FlyMode__FovCompEnabled
        };

        if (Na__FlyMode__IsActive()) {
            // DEACTIVATE FLY MODE
            if (Na__UiFeature__FlyMode__UseTouch) {
                Na__FlyModeTouch__Deactivate();                                  // <-- Remove touch input listeners
            } else {
                Na__FlyModeDesktop__Deactivate();                                // <-- Remove keyboard/mouse listeners
            }
            Na__DoorProximity__SetEnabled(false);                                // <-- Disable door proximity triggers
            Na__DoorProximity__SetManualOnly(false);                             // <-- Leaving Fly clears any per-scene manual-doors-only lock

            Na__ModeTransition__FlyToOrbit(                                      // <-- Dolly-zoom back to Orbit or handoff in place
                Na__UiFeature__FlyMode__Camera,
                Na__UiFeature__FlyMode__Controls,
                mergedOptions
            );

            Na__RenderLoop__StopActiveRender('fly-mode');                        // <-- Let go of the continuous frames asked for on the way in
            Na__RenderLoop__RequestRender();                                     // <-- Redraw once after returning to orbit mode
            if (onDeactivate) onDeactivate();                                    // <-- Fire caller UI callback
        } else {
            // ACTIVATE FLY MODE
            const flyConfig = Na__FlyMode__GetConfig();                          // <-- Read fly config
            const activated = Na__ModeTransition__OrbitToFly(
                Na__UiFeature__FlyMode__Controls,
                mergedOptions
            );
            if (activated) {
                if (Na__UiFeature__FlyMode__UseTouch) {
                    Na__FlyModeTouch__Activate(Na__UiFeature__FlyMode__Renderer.domElement, flyConfig);
                } else {
                    Na__FlyModeDesktop__Activate(Na__UiFeature__FlyMode__Renderer.domElement, flyConfig);
                }

                if (mergedOptions.preservePose !== true) {
                    Na__DoorProximity__SetManualOnly(false);                     // <-- Manual toolbar entry uses normal proximity auto-opening
                }
                if (Na__UiFeature__FlyMode__DoorProximityEnabled) {
                    Na__DoorProximity__SetEnabled(true);                         // <-- Enable door proximity triggers
                }

                Na__RenderLoop__RequestActiveRender('fly-mode');                 // <-- Fly mode requires continuous frames while active
                if (onActivate) onActivate();                                    // <-- Fire caller UI callback
            }
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Fly Mode Controls API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeFlyModeSystem,
        Na__UiFeature__ToggleFlyMode
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
