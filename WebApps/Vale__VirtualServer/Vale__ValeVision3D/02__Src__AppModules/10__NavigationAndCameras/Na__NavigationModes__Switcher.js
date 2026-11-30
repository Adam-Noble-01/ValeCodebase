// =============================================================================
// VALEVISION3D - NAVIGATION MODES - PROGRAMMATIC MODE SWITCHER
// =============================================================================
//
// FILE       : Na__NavigationModes__Switcher.js
// NAMESPACE  : Na__NavigationModes
// MODULE     : Navigation Modes - Programmatic Mode Switcher
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : One shared way to read, change and restore the navigation mode
//              (orbit, walk, fly) from outside the navigation toolbar, while
//              leaving the camera exactly where the caller put it
// CREATED    : 11-Sep-2026
//
// DESCRIPTION:
// - Saved Presentation Mode scenes and Video Studio keyframes each remember
//   the navigation mode they were framed in. Arriving at one has to switch
//   the app into that mode, and leaving walk or fly has to hand the camera
//   back without moving it. This module is the one place that knows how.
// - Every switch goes through the toolbar's public Set*Mode functions, which
//   drive index.html's mutual exclusivity wrappers, so a programmatic switch
//   brings up the mode's desktop or touch controls, door proximity, the render
//   loop and the button highlight exactly as a click would.
// - ReleaseToOrbit uses inPlace mode so leaving walk or fly never triggers an
//   inverse dolly-zoom jump, and supports options.silent so intermediate
//   releases (at the start of a scene flight or inside EnterModeAtPose) never
//   flash a premature "You are now in Orbit mode" confirmation pill.
// - EnterModeAtPose enters walk or fly with preservePose so the authored shot
//   and lens stay intact without entry dolly-zoom or pitch clamping.
//
// INTEGRATION:
// - Consumed by Na__PresentationMode__Camera__SceneTransition.js (arrival
//   mode), the Presentation Scenes editor (capture and the per-scene switch),
//   and the Video Studio preview controller and keyframe context menu.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/10__NavigationAndCameras/Na__NavigationModes__Switcher.js
// - Source version: TrueVision 1.0.1 (v2.190.2, 30-Nov-2026)
// - Ported on     : 11-Sep-2026 (v1.0.0), updated 30-Nov-2026 for ValeVision3D v2.99.18
// - Parity        : adapted (no registration; drives toolbar Set*Mode options directly)
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.0.1 (v2.99.18)
// - Routed ReleaseToOrbit through SetOrbitMode({ inPlace: true, silent }) and
//   EnterModeAtPose through SetWalkMode / SetFlyMode({ preservePose: true, silent })
//   so programmatic releases and scene arrivals avoid intermediate dolly-zoom
//   steps and spurious mode confirmation banners.
//
// 11-Sep-2026 - Version 1.0.0
// - Initial implementation for per-scene and per-keyframe navigation modes.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Enabled Mode Flags (per-model Navmode__EnabledModes)
    // ------------------------------------------------------------
    import {
        Na__NavigationModes__IsWalkEnabled,
        Na__NavigationModes__IsFlyEnabled
    } from './Na__NavigationModes__State.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Walk and Fly Systems (who owns the camera, and re-seating)
    // ------------------------------------------------------------
    import {
        Na__WalkMode__IsActive,
        Na__WalkMode__SyncFromCamera
    } from './Na__Navmode__WalkMode__SystemLogic.js';
    import {
        Na__FlyMode__IsActive,
        Na__FlyMode__SyncFromCamera
    } from './Na__Navmode__FlyMode__SystemLogic.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Toolbar Mode Switching (routes through index.html's wrappers)
    // @delegate: ./Na__UiFeature__NavigationToolbar__Controls.js
    // ------------------------------------------------------------
    import {
        Na__NavToolbar__SetOrbitMode,
        Na__NavToolbar__SetWalkMode,
        Na__NavToolbar__SetFlyMode
    } from './Na__UiFeature__NavigationToolbar__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop Invalidation
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Recognised Navigation Modes
    // ------------------------------------------------------------
    const Na__NavModeSwitch__VALID_MODES = ['orbit', 'walk', 'fly'];         // <-- Anything else is rejected
    const Na__NavModeSwitch__MODE_LABELS = {                                 // <-- Display form, and the Video Studio's stored form
        orbit : 'Orbit',
        walk  : 'Walk',
        fly   : 'Fly'
    };
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Look-Ahead Target and Events
    // ------------------------------------------------------------
    const Na__NavModeSwitch__LOOK_AHEAD_UNITS = 5;                           // <-- Orbit target placed 5 m along a free-look view's own axis
    const Na__NavModeSwitch__FOV_EVENT        = 'na-camera-fov-changed';     // <-- Lens readouts listen for this
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mode Names and Availability
// -----------------------------------------------------------------------------

    // FUNCTION | Normalise a Stored Mode Value to 'orbit' | 'walk' | 'fly'
    // ------------------------------------------------------------
    function Na__NavigationModes__NormaliseMode(value) {
        if (typeof value !== 'string') return null;
        const mode = value.trim().toLowerCase();
        return Na__NavModeSwitch__VALID_MODES.includes(mode) ? mode : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Mode Available on This Model?
    // ------------------------------------------------------------
    function Na__NavigationModes__IsModeAvailable(mode) {
        const normalised = Na__NavigationModes__NormaliseMode(mode);
        if (normalised === 'walk') return Na__NavigationModes__IsWalkEnabled();   // <-- Gated by project.json
        if (normalised === 'fly')  return Na__NavigationModes__IsFlyEnabled();    // <-- Gated by project.json
        return normalised === 'orbit';                                            // <-- Orbit always; a non-mode never
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve a Stored Value to the Mode It Should Be Viewed In
    // ------------------------------------------------------------
    function Na__NavigationModes__ResolveMode(value) {
        const mode = Na__NavigationModes__NormaliseMode(value);
        if (!mode || !Na__NavigationModes__IsModeAvailable(mode)) return 'orbit';
        return mode;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This a Free-Look Mode (Walk or Fly)?
    // ------------------------------------------------------------
    function Na__NavigationModes__IsFreeLookMode(mode) {
        const normalised = Na__NavigationModes__NormaliseMode(mode);
        return normalised === 'walk' || normalised === 'fly';
    }
    // ------------------------------------------------------------


    // FUNCTION | Display Label for a Mode ('Orbit' | 'Walk' | 'Fly')
    // ------------------------------------------------------------
    function Na__NavigationModes__GetModeLabel(mode) {
        return Na__NavModeSwitch__MODE_LABELS[Na__NavigationModes__NormaliseMode(mode) || 'orbit'];
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Mode That Actually Owns the Camera
    // ------------------------------------------------------------
    function Na__NavigationModes__GetActiveMode() {
        if (Na__WalkMode__IsActive()) return 'walk';
        if (Na__FlyMode__IsActive())  return 'fly';
        return 'orbit';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Camera Pose Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Snapshot the Camera Pose
    // ------------------------------------------------------------
    function Na__NavModeSwitch__CapturePose(camera) {
        return {
            position   : camera.position.clone(),
            quaternion : camera.quaternion.clone(),
            fov        : camera.fov
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put a Pose Snapshot Back on the Camera
    // ------------------------------------------------------------
    function Na__NavModeSwitch__ApplyPose(camera, pose) {
        camera.position.copy(pose.position);
        camera.quaternion.copy(pose.quaternion);

        if (Number.isFinite(pose.fov) && camera.fov !== pose.fov) {
            camera.fov = pose.fov;                                           // <-- The saved lens wins over the mode's own
            camera.updateProjectionMatrix();
        }

        camera.updateMatrixWorld(true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell the Lens Readouts and the Renderer the Camera Settled
    // ------------------------------------------------------------
    function Na__NavModeSwitch__AnnounceSettled() {
        window.dispatchEvent(new CustomEvent(Na__NavModeSwitch__FOV_EVENT));
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Place a Point Along a View's Own Forward Axis
    // ------------------------------------------------------------
    function Na__NavigationModes__PlaceLookAheadTarget(position, quaternion, outTarget, distanceUnits) {
        const distance = (Number.isFinite(distanceUnits) && distanceUnits > 0)
            ? distanceUnits
            : Na__NavModeSwitch__LOOK_AHEAD_UNITS;

        return outTarget
            .set(0, 0, -1)                                                   // <-- Camera forward in local space
            .applyQuaternion(quaternion)
            .multiplyScalar(distance)
            .add(position);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mode Switching
// -----------------------------------------------------------------------------

    // FUNCTION | Re-Seat Whichever Free-Look Mode Is Active on the Current Pose
    // ------------------------------------------------------------
    function Na__NavigationModes__ResyncActiveMode() {
        if (Na__WalkMode__IsActive()) return Na__WalkMode__SyncFromCamera();
        if (Na__FlyMode__IsActive())  return Na__FlyMode__SyncFromCamera();
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hand the Camera Back to Orbit Without Moving the View
    // ------------------------------------------------------------
    // options.targetDistanceUnits : how far ahead the orbit target goes (5 m)
    // options.silent              : skip toolbar wake flash and confirmation banner
    // ------------------------------------------------------------
    function Na__NavigationModes__ReleaseToOrbit(camera, controls, options) {
        if (Na__NavigationModes__GetActiveMode() === 'orbit') return false;  // <-- Already free

        const pose   = camera ? Na__NavModeSwitch__CapturePose(camera) : null;
        const silent = Boolean(options && options.silent === true);

        Na__NavToolbar__SetOrbitMode({ inPlace: true, silent });             // <-- Exits walk or fly in place through toolbar wrappers
        if (Na__NavigationModes__GetActiveMode() !== 'orbit') return false;  // <-- Toolbar not wired yet: nothing let go

        if (!pose) return true;

        Na__NavModeSwitch__ApplyPose(camera, pose);                          // <-- Guarantee exact pose and lens continuity
        if (controls && controls.target) {
            Na__NavigationModes__PlaceLookAheadTarget(
                pose.position, pose.quaternion, controls.target,
                options && options.targetDistanceUnits
            );
            controls.update();                                               // <-- Settles on the orientation already there
        }

        Na__NavModeSwitch__AnnounceSettled();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Enter Walk or Fly Exactly Where the Camera Is Now
    // ------------------------------------------------------------
    // options.silent : skip toolbar wake flash and confirmation banner
    // ------------------------------------------------------------
    function Na__NavigationModes__EnterModeAtPose(mode, camera, controls, options) {
        const targetMode = Na__NavigationModes__ResolveMode(mode);
        if (targetMode === 'orbit' || !camera) return false;

        const silent = Boolean(options && options.silent === true);

        // ALREADY THERE | Just take the new pose
        if (Na__NavigationModes__GetActiveMode() === targetMode) {
            const resynced = Na__NavigationModes__ResyncActiveMode();
            Na__NavModeSwitch__AnnounceSettled();
            return resynced;
        }

        const pose = Na__NavModeSwitch__CapturePose(camera);

        // THE OTHER FREE-LOOK MODE | Let go silently in place first
        Na__NavigationModes__ReleaseToOrbit(camera, controls, { silent: true });

        if (targetMode === 'walk') {
            Na__NavToolbar__SetWalkMode({ preservePose: true, silent });
        } else {
            Na__NavToolbar__SetFlyMode({ preservePose: true, silent });
        }

        if (Na__NavigationModes__GetActiveMode() !== targetMode) return false;

        Na__NavModeSwitch__ApplyPose(camera, pose);                          // <-- Keep exact saved shot and lens
        Na__NavigationModes__ResyncActiveMode();                             // <-- Walk takes capsule and look from here, fly its look

        Na__NavModeSwitch__AnnounceSettled();
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Programmatic Mode Switcher API
    // ------------------------------------------------------------
    export {
        Na__NavigationModes__NormaliseMode,
        Na__NavigationModes__IsModeAvailable,
        Na__NavigationModes__ResolveMode,
        Na__NavigationModes__IsFreeLookMode,
        Na__NavigationModes__GetModeLabel,
        Na__NavigationModes__GetActiveMode,
        Na__NavigationModes__PlaceLookAheadTarget,
        Na__NavigationModes__ResyncActiveMode,
        Na__NavigationModes__ReleaseToOrbit,
        Na__NavigationModes__EnterModeAtPose
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
