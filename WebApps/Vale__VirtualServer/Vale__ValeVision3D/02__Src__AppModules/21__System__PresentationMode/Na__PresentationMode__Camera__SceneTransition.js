// =============================================================================
// VALEVISION3D - PRESENTATION MODE - CAMERA SCENE TRANSITION
// =============================================================================
//
// FILE       : Na__PresentationMode__Camera__SceneTransition.js
// NAMESPACE  : Na__PresentationMode
// MODULE     : PresentationMode - Camera Scene Transition
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Capture, build, apply and animate the camera between saved
//              Presentation Mode scenes using the existing project.json format
// CREATED    : 11-Jun-2026
//
// DESCRIPTION:
// - Reuses the existing Na__UiFeature__ApplyCameraConfig format and unit
//   conversion helpers (mm ÷ 1000) to stay in sync with all other camera
//   systems.
// - CaptureCurrentSceneState reads the live camera/controls into a scene-
//   compatible JSON structure (integer mm positions, 4dp rotation/FOV).
// - ApplySceneCameraState performs an instant snap to the saved values —
//   identical approach to Reset View. Its orbit-target snap is optional
//   (options.applyOrbitTarget) so single-scene SketchUp boot framing can keep
//   an externally-resolved orbit target instead of the scene's camera.target.
// - AnimateToScene interpolates position (lerp), orbit target (lerp), FOV
//   (lerp) and orientation (quaternion slerp) per-frame using requestAnima-
//   tionFrame, driven by Na__RenderLoop__RequestActiveRender so the render
//   loop is active only while transitioning.
// - Easing functions: linear, easeInOutQuad, easeInOutCubic (default).
// - Any new AnimateToScene call cancels an in-flight transition before
//   starting the new one.
// - FOV is the authoritative runtime projection value; LensMm in scene data
//   is metadata only and is not applied to the camera.
// - A scene may carry PresentationMode__Scene__NavigationMode ('walk' or
//   'fly'; absent means orbit). AnimateToScene releases walk or fly in place
//   before the move and enters the scene's mode on arrival, through
//   Na__NavigationModes__Switcher. The instant snap frames such a scene
//   correctly but never changes the mode.
// - A scene may carry PresentationMode__Scene__ManualDoorsOnly (true; absent
//   means false). Both ApplySceneCameraState and AnimateToScene sync the door
//   proximity manual-only flag and swing shut any auto-opened doors when true
//   so tight spaces do not auto-fly doors open on arrival.
// - A scene may carry PresentationMode__Scene__Lighting, its own sun and fill
//   light (Na__Scene__PerSceneLighting__). The instant snap applies it at once;
//   AnimateToScene eases the lights from where they stand to it over the
//   flight, with the camera's eased t. A scene without one is lit by the
//   default, so a custom light never carries over into the next scene.
//
// INTEGRATION:
// - Imported by Na__PresentationMode__UI__SceneCarousel.js (clicks, play).
// - Camera and controls references are passed in at call time from index.html
//   (same pattern as Na__UiFeature__ApplyCameraConfig and Reset View).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 09-Dec-2026 - Version 1.6.0 (v2.99.31)
// - Applies per-scene PresentationMode__Scene__ManualDoorsOnly in both
//   ApplySceneCameraState and AnimateToScene (at transition start and on
//   arrival around EnterModeAtPose), calling Na__DoorProximity__SetManualOnly
//   and swinging shut auto-opened doors when enabled.
//
// 30-Nov-2026 - Version 1.5.2 (v2.99.18)
// - AnimateToScene releases Walk or Fly silently before flight and announces
//   the mode confirmation pill once on arrival when the scene's arrival mode
//   differs from the pre-flight mode. ApplySceneCameraState stays mode-neutral.
//
// 06-Nov-2026 - Version 1.5.1 (v2.91.1)
// - A scene target beyond controls.maxDistance is moved along its own view
//   line, level with the OrbitHelperCube or at the reach (ReachableTarget),
//   in the instant snap and the flight. Thorpe's IMG03 to IMG05 kept SketchUp
//   targets 21.5 km away and the carousel flew the camera off the model.
//
// 28-Sep-2026 - Version 1.5.0 (per-scene lighting, v2.71.0)
// - ApplySceneCameraState lights the model the way the scene asks, before the
//   scene-activated announcement, so its listeners see the new light.
// - AnimateToScene eases the lighting over the flight, or cuts at the start
//   (as the model layers do) when Scene__PerSceneLighting__BlendDuringFlight
//   is false in the app config.
//
// 09-Sep-2026 - Drawing approach flag (port Phase 2)
// - na-pm-scene-activated now carries isDrawingApproach so per-scene bindings
// - can ignore the synthetic pose a floor plan or elevation flies to.
//
// 11-Jun-2026 - Version 1.0.0
// - Initial implementation for Presentation Mode system.
//
// 01-Jul-2026 - Version 1.1.0
// - ApplySceneCameraState and AnimateToScene now call
//   Na__ModelToggle__ApplySceneLayerVisibility with the scene's
//   PresentationMode__Scene__ModelLayerVisibility, so tag-driven model part
//   toggles (Existing Building / Design Proposal / Site Boundaries /
//   Landscape) switch automatically per tour scene. Applied instantly (not
//   animated) at the start of a transition.
//
// 09-Jul-2026 - Version 1.2.0
// - ApplySceneCameraState gains an optional options.applyOrbitTarget flag
//   (default true, all existing callers unaffected). When false, camera
//   position/rotation/FOV still snap but controls.target is left as-is;
//   controls.update() still runs to resync internal state against the new
//   camera position. Enables Na__AppFlow__LoadingSequence to keep the
//   OrbitHelperCube-resolved orbit target for single/zero-scene projects.
//
// 10-Jul-2026 - Version 1.3.0
// - Reverted a short-lived AnimateToScene options.applyOrbitTarget flag. That
//   approach (leave controls.target on the cube during scene switches) framed
//   the CUBE instead of the shot, because OrbitControls.update() runs
//   camera.lookAt(target) every frame — so the camera aimed at the cube and
//   the SketchUp look direction was discarded. Scene switches now ALWAYS
//   animate to the scene's own camera.target (exact SketchUp framing); the
//   cube only becomes the orbit pivot on the first rotation afterwards, via
//   Na__Navmode__OrbitPivot__InteractionSwap.
//
// 11-Sep-2026 - Version 1.4.0
// - Per-scene navigation mode (PresentationMode__Scene__NavigationMode, the
//   TrueVision key). Arriving at a scene enters its saved walk or fly mode
//   exactly at the shot; scenes without one land in orbit.
// - AnimateToScene releases walk or fly in place before moving. Before this
//   a flight started in walk went nowhere (walk rebuilt the camera from its
//   capsule every frame) and one started in fly arrived facing the wrong way.
// - Walk and fly scenes are framed along their own look axis, in the flight,
//   the instant snap and the capture. A fly capture used to store orbit's
//   leftover target, so showing the scene in orbit swung the view to face it.
// - options.applyNavigationMode (default true) lets a caller land in orbit.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Unit Conversion Helpers
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits, Na__Math__ConvertUnitsToMm } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop Invalidation
    // ------------------------------------------------------------
    import {
        Na__RenderLoop__RequestActiveRender,
        Na__RenderLoop__StopActiveRender,
        Na__RenderLoop__RequestRender
    } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Model Toggle Controls (Per-Scene Layer Visibility)
    // @delegate: ../26__System__ToggleModelElements/Na__UiFeature__ModelToggle__Controls.js
    // ------------------------------------------------------------
    import { Na__ModelToggle__ApplySceneLayerVisibility } from '../26__System__ToggleModelElements/Na__UiFeature__ModelToggle__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Navigation Mode Switching (per-scene modes)
    // @delegate: ../10__NavigationAndCameras/Na__NavigationModes__Switcher.js
    // ------------------------------------------------------------
    import {
        Na__NavigationModes__ResolveMode,
        Na__NavigationModes__IsFreeLookMode,
        Na__NavigationModes__GetActiveMode,
        Na__NavigationModes__PlaceLookAheadTarget,
        Na__NavigationModes__ReleaseToOrbit,
        Na__NavigationModes__EnterModeAtPose
    } from '../10__NavigationAndCameras/Na__NavigationModes__Switcher.js';
    import { Na__NavToolbar__SetActiveMode } from '../10__NavigationAndCameras/Na__UiFeature__NavigationToolbar__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Per-Scene Lighting (PresentationMode__Scene__Lighting)
    // @delegate: ../06__Scene__LightingEffects/Na__Scene__PerSceneLighting__.js
    // ------------------------------------------------------------
    import {
        Na__SceneLighting__ApplyScene,
        Na__SceneLighting__ResolveScene,
        Na__SceneLighting__GetLive,
        Na__SceneLighting__IsSame,
        Na__SceneLighting__Blend,
        Na__SceneLighting__Apply,
        Na__SceneLighting__IsBlendDuringFlight
    } from '../06__Scene__LightingEffects/Na__Scene__PerSceneLighting__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Orbit Pivot (the OrbitHelperCube centre, read only)
    // @delegate: ../10__NavigationAndCameras/Na__Navmode__OrbitPivot__InteractionSwap.js
    // ------------------------------------------------------------
    import { Na__OrbitPivot__GetPivot } from '../10__NavigationAndCameras/Na__Navmode__OrbitPivot__InteractionSwap.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Scene Data and Door Proximity (Per-Scene Manual Doors Only)
    // @delegate: ./Na__PresentationMode__ProjectJson__SceneData.js
    // @delegate: ../25__System__3dObject__InteractionSystem/3dObjectInteraction__Animation__WalkMode__ProximityToOpenDoors__.js
    // ------------------------------------------------------------
    import { Na__PresentationMode__ProjectJson__IsManualDoorsOnlyScene } from './Na__PresentationMode__ProjectJson__SceneData.js';
    import {
        Na__DoorProximity__SetManualOnly,
        Na__DoorProximity__CloseAutoOpenedDoors
    } from '../25__System__3dObject__InteractionSystem/3dObjectInteraction__Animation__WalkMode__ProximityToOpenDoors__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Render Active Reason Tag
    // ------------------------------------------------------------
    const Na__PresentationMode__RENDER_REASON    = 'presentation-transition';  // <-- Reason tag for active render loop
    const Na__PresentationMode__DEFAULT_DURATION = 1800;                       // <-- Default transition duration ms
    const Na__PresentationMode__DEFAULT_EASING   = 'easeInOutCubic';          // <-- Default easing function name
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Per-Scene Navigation Mode Key
    // ------------------------------------------------------------
    // 'walk' or 'fly'. Absent means orbit, so every scene saved before this
    // key existed reads as orbit with no migration. Same key as TrueVision.
    // ------------------------------------------------------------
    const Na__PresentationMode__KEY__NAVIGATION_MODE = 'PresentationMode__Scene__NavigationMode';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | In-Flight Transition State
    // ------------------------------------------------------------
    let Na__PresentationMode__TransitionId        = 0;      // <-- Incremented per transition; used to cancel stale ones
    let Na__PresentationMode__IsTransitioning     = false;  // <-- Guards against overlapping transitions
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Easing Functions
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Linear Easing
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__EaseLinear(t) {
        return t; // <-- No easing, constant velocity
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ease In-Out Quadratic
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__EaseInOutQuad(t) {
        return t < 0.5
            ? 2 * t * t                                     // <-- Ease in (accelerate)
            : 1 - Math.pow(-2 * t + 2, 2) / 2;             // <-- Ease out (decelerate)
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ease In-Out Cubic
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__EaseInOutCubic(t) {
        return t < 0.5
            ? 4 * t * t * t                                 // <-- Ease in (accelerate)
            : 1 - Math.pow(-2 * t + 2, 3) / 2;             // <-- Ease out (decelerate)
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Easing Function by Name String
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ResolveEasing(easingName) {
        switch (easingName) {
            case 'linear':          return Na__PresentationMode__Camera__EaseLinear;
            case 'easeInOutQuad':   return Na__PresentationMode__Camera__EaseInOutQuad;
            case 'easeInOutCubic':
            default:                return Na__PresentationMode__Camera__EaseInOutCubic; // <-- Default fallback
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene State Capture and Build
// -----------------------------------------------------------------------------

    // FUNCTION | Capture Current Camera State as a Scene-Compatible Object
    // ------------------------------------------------------------
    // Returns an object matching the PresentationMode__Scene__CameraPosition
    // and PresentationMode__Scene__OrbitHelperCubePosition JSON format so it
    // can be written directly into project.json by the scene editor.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__CaptureCurrentSceneState(camera, controls) {
        if (!camera) return null;

        const posX = Math.round(Na__Math__ConvertUnitsToMm(camera.position.x));  // <-- Convert to integer mm
        const posY = Math.round(Na__Math__ConvertUnitsToMm(camera.position.y));
        const posZ = Math.round(Na__Math__ConvertUnitsToMm(camera.position.z));

        const rotX = parseFloat(camera.rotation.x.toFixed(4));                   // <-- 4dp radians
        const rotY = parseFloat(camera.rotation.y.toFixed(4));
        const rotZ = parseFloat(camera.rotation.z.toFixed(4));

        const fov  = parseFloat(camera.fov.toFixed(4));                          // <-- 4dp degrees

        const targetX = controls ? Math.round(Na__Math__ConvertUnitsToMm(controls.target.x)) : 0;
        const targetY = controls ? Math.round(Na__Math__ConvertUnitsToMm(controls.target.y)) : 0;
        const targetZ = controls ? Math.round(Na__Math__ConvertUnitsToMm(controls.target.z)) : 0;

        return {
            Camera__DefaultPos      : {
                Camera__DefaultPos__PosX : posX,
                Camera__DefaultPos__PosY : posY,
                Camera__DefaultPos__PosZ : posZ
            },
            Camera__DefaultRotation : {
                Camera__DefaultRotation__RotX : rotX,
                Camera__DefaultRotation__RotY : rotY,
                Camera__DefaultRotation__RotZ : rotZ
            },
            Camera__DefaultMisc     : {
                Camera__DefaultMisc__Fov : fov
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Full Scene Camera JSON Blocks (for project.json insertion)
    // ------------------------------------------------------------
    // Returns { cameraPosition: {...}, orbitHelperCubePosition: {...} }
    // matching the PresentationMode scene schema exactly.
    //
    // Captured in walk or fly, controls.target is wherever orbit last left it,
    // not where the camera is looking. Stored as the scene's target it would
    // swing the view round to face that point whenever the scene is shown in
    // orbit, so the target is taken along the camera's own axis instead.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__BuildSceneCameraJson(camera, controls) {
        const cameraPosition = Na__PresentationMode__Camera__CaptureCurrentSceneState(camera, controls);
        if (!cameraPosition) return null;

        const target = Na__NavigationModes__IsFreeLookMode(Na__NavigationModes__GetActiveMode())
            ? Na__NavigationModes__PlaceLookAheadTarget(camera.position, camera.quaternion, new THREE.Vector3())
            : (controls ? controls.target : null);

        const targetX = target ? Math.round(Na__Math__ConvertUnitsToMm(target.x)) : 0;
        const targetY = target ? Math.round(Na__Math__ConvertUnitsToMm(target.y)) : 0;
        const targetZ = target ? Math.round(Na__Math__ConvertUnitsToMm(target.z)) : 0;

        const orbitHelperCubePosition = {
            OrbitHelperCube__Position__Description : 'Scene orbit target position. Values are integer millimetres; convert to 3D units in code.',
            OrbitHelperCube__Position__PosX        : targetX,
            OrbitHelperCube__Position__PosY        : targetY,
            OrbitHelperCube__Position__PosZ        : targetZ
        };

        return { cameraPosition, orbitHelperCubePosition };  // <-- Two-block return ready for scene JSON
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene State Application (Instant)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Extract Runtime Camera Values from Scene CameraPosition Block
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ParseSceneToRuntimeValues(scene) {
        const cam    = scene.PresentationMode__Scene__CameraPosition;
        const orbit  = scene.PresentationMode__Scene__OrbitHelperCubePosition;

        if (!cam) return null;

        const pos = cam.Camera__DefaultPos        || {};
        const rot = cam.Camera__DefaultRotation   || {};
        const misc = cam.Camera__DefaultMisc      || {};

        return {
            position : {
                x : Na__Math__ConvertMmToUnits(pos.Camera__DefaultPos__PosX  || 0),
                y : Na__Math__ConvertMmToUnits(pos.Camera__DefaultPos__PosY  || 0),
                z : Na__Math__ConvertMmToUnits(pos.Camera__DefaultPos__PosZ  || 0)
            },
            rotation : {
                x : Number.isFinite(rot.Camera__DefaultRotation__RotX) ? rot.Camera__DefaultRotation__RotX : 0,
                y : Number.isFinite(rot.Camera__DefaultRotation__RotY) ? rot.Camera__DefaultRotation__RotY : 0,
                z : Number.isFinite(rot.Camera__DefaultRotation__RotZ) ? rot.Camera__DefaultRotation__RotZ : 0
            },
            fov : Number.isFinite(misc.Camera__DefaultMisc__Fov) ? misc.Camera__DefaultMisc__Fov : null,
            target : orbit ? {
                x : Na__Math__ConvertMmToUnits(orbit.OrbitHelperCube__Position__PosX || 0),
                y : Na__Math__ConvertMmToUnits(orbit.OrbitHelperCube__Position__PosY || 0),
                z : Na__Math__ConvertMmToUnits(orbit.OrbitHelperCube__Position__PosZ || 0)
            } : null
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep a Scene's Orbit Target Within the Orbit's Reach
    // ------------------------------------------------------------
    // OrbitControls.update() holds the camera within controls.maxDistance of
    // controls.target. SketchUp uses a camera's target only for its direction,
    // so a synced scene can carry one kilometres down its view line (Thorpe's
    // IMG03 to IMG05, 21.5 km): the flight slid the target out to it and
    // update() dragged the camera off the model. A target beyond reach is
    // moved along the same line, so the framing is unchanged: level with the
    // orbit pivot (the OrbitHelperCube) when that lies ahead within reach,
    // else at the reach itself. A target within reach is returned as it is.
    //
    // position, target {x,y,z} in scene units. Returns a new THREE.Vector3.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ReachableTarget(position, target, controls) {
        const result = new THREE.Vector3(target.x, target.y, target.z);
        const reach  = controls ? controls.maxDistance : Infinity;
        if (!Number.isFinite(reach) || reach <= 0) return result;            // <-- No cap, nothing to reach

        const eye      = new THREE.Vector3(position.x, position.y, position.z);
        const look     = result.clone().sub(eye);
        const distance = look.length();
        if (distance <= reach || distance === 0) return result;              // <-- Within reach: the scene's own target
        look.divideScalar(distance);                                         // <-- Unit view direction

        let depth   = reach;
        const pivot = Na__OrbitPivot__GetPivot();
        if (pivot) {
            const pivotDepth = new THREE.Vector3(pivot.x, pivot.y, pivot.z).sub(eye).dot(look);
            const nearest    = Number.isFinite(controls.minDistance) ? controls.minDistance : 0;
            if (pivotDepth > nearest && pivotDepth <= reach) depth = pivotDepth;  // <-- Level with the cube
        }

        return result.copy(eye).addScaledVector(look, depth);
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve the Navigation Mode a Scene Is Viewed In
    // ------------------------------------------------------------
    // 'orbit' | 'walk' | 'fly'. An absent or unknown value, or a mode the
    // model has switched off, is orbit. So is anything that belongs to a 2D
    // drawing: the synthetic pose a floor plan or elevation flies to, and a
    // drawing's own card, whose camera the drawing sets.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ResolveSceneNavigationMode(scene) {
        if (!scene) return 'orbit';
        if (scene.PresentationMode__Scene__IsDrawingApproach === true) return 'orbit';
        if (scene.PresentationMode__Scene__FloorPlanId || scene.PresentationMode__Scene__ElevationId) return 'orbit';
        return Na__NavigationModes__ResolveMode(scene[Na__PresentationMode__KEY__NAVIGATION_MODE]);
    }
    // ------------------------------------------------------------


    // FUNCTION | Instantly Apply Scene Camera State (no animation)
    // ------------------------------------------------------------
    // Snaps position, rotation, FOV AND the scene's own camera.target, so the
    // view frames the exact SketchUp shot (OrbitControls runs lookAt(target)
    // every update, so the target must be the shot's look-at point for the
    // framing to be correct). Re-pivoting the orbit onto the OrbitHelperCube is
    // handled on the first rotation afterwards by Na__Navmode__OrbitPivot__
    // InteractionSwap — the caller arms it after this returns.
    //
    // options.applyOrbitTarget {boolean} - default true; leaving it true is
    // correct for all current callers. (Retained for the rare caller that wants
    // to snap pose only and keep the live controls.target as-is.)
    //
    // A walk or fly scene is framed along its own look direction rather than
    // at its stored target, which in older fly captures is a leftover orbit
    // point the camera was never looking at. The snap never changes the
    // navigation mode: page load opens in orbit by design, and the Layout
    // Editor poses the camera here only long enough to take a picture.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ApplySceneCameraState(camera, controls, scene, options = {}) {
        if (!camera || !scene) return;

        const applyOrbitTarget = options.applyOrbitTarget !== false;         // <-- Default true; all existing call sites unaffected

        const values = Na__PresentationMode__Camera__ParseSceneToRuntimeValues(scene);
        if (!values) return;

        const isFreeLookScene = Na__NavigationModes__IsFreeLookMode(
            Na__PresentationMode__Camera__ResolveSceneNavigationMode(scene)
        );

        camera.position.set(values.position.x, values.position.y, values.position.z);  // <-- Snap position
        camera.rotation.set(values.rotation.x, values.rotation.y, values.rotation.z);  // <-- Snap rotation

        if (values.fov !== null) {
            camera.fov = values.fov;
            camera.updateProjectionMatrix();                                             // <-- Rebuild projection after FOV change
            window.dispatchEvent(new CustomEvent('na-camera-fov-changed'));              // <-- Keep the lens readout honest
        }

        if (controls) {
            if (applyOrbitTarget && isFreeLookScene) {
                Na__NavigationModes__PlaceLookAheadTarget(camera.position, camera.quaternion, controls.target); // <-- The scene's own look direction
            } else if (applyOrbitTarget && values.target) {
                controls.target.copy(Na__PresentationMode__Camera__ReachableTarget(values.position, values.target, controls));  // <-- Snap orbit target, within reach
            }
            controls.update();                                                           // <-- Resync controls against new camera position either way
        }

        Na__ModelToggle__ApplySceneLayerVisibility(scene.PresentationMode__Scene__ModelLayerVisibility);  // <-- Sync tag-driven model toggles (no-op before groups load)

        Na__SceneLighting__ApplyScene(scene, { requestRender : false });                 // <-- The scene's own lighting, or the default when it has none (the render request below paints it)

        const manualDoorsOnly = Na__PresentationMode__ProjectJson__IsManualDoorsOnlyScene(scene);
        Na__DoorProximity__SetManualOnly(manualDoorsOnly);                               // <-- Sync per-scene manual-doors-only override
        if (manualDoorsOnly) Na__DoorProximity__CloseAutoOpenedDoors();                  // <-- Swing shut any proximity-opened doors

        Na__PresentationMode__Camera__DispatchSceneActivated(scene);                     // <-- Per-scene bindings (e.g. cross sections) follow the scene

        Na__RenderLoop__RequestRender();                                                 // <-- Single frame redraw
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Announce That a Saved Scene Is Being Applied
    // ------------------------------------------------------------
    // Fired by BOTH the instant snap and the animated transition (the
    // animated path never routes through the snap except on parse failure,
    // so each activation dispatches exactly once). Listeners restore
    // per-scene state — e.g. the cross-section system's scene bindings —
    // without this module importing them.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__DispatchSceneActivated(scene) {
        window.dispatchEvent(new CustomEvent('na-pm-scene-activated', {
            detail: {
                sceneName         : scene.PresentationMode__Scene__Name || null,
                sceneId           : scene.PresentationMode__Scene__Id   || null,
                isDrawingApproach : scene.PresentationMode__Scene__IsDrawingApproach === true   // <-- Synthetic pose of a 2D drawing flight (port Phase 2)
            }
        }));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene Camera Animation
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Cancel Any Currently Running Transition
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__CancelCurrentTransition() {
        Na__PresentationMode__TransitionId++;                                // <-- Invalidates any running rAF loop
        if (Na__PresentationMode__IsTransitioning) {
            Na__RenderLoop__StopActiveRender(Na__PresentationMode__RENDER_REASON);
            Na__PresentationMode__IsTransitioning = false;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Animate Camera to a Saved Scene
    // ------------------------------------------------------------
    // Interpolates camera position, orientation (quaternion slerp), FOV and
    // orbit target from the current live values to the saved scene values.
    // durationMs and easing are taken from the scene's JSON fields unless
    // overridden explicitly via the options object.
    //
    // options {object}:
    //   durationMs          {number}  - override transition duration
    //   easing              {string}  - override easing function name
    //   onComplete          {function}- callback invoked when transition finishes
    //   applyNavigationMode {boolean} - default true; false lands in orbit
    //                                   whatever mode the scene was saved in
    // ------------------------------------------------------------
    // The scene's own orbit target is always animated to (exact SketchUp
    // framing at rest). Re-pivoting the orbit onto the OrbitHelperCube is
    // handled separately, on the first rotation after the transition, by
    // Na__Navmode__OrbitPivot__InteractionSwap — NOT by suppressing the target
    // here (suppressing it would leave OrbitControls' per-frame lookAt aimed at
    // the previous target and mis-frame the shot).
    //
    // NAVIGATION MODE:
    // - Walk and fly are let go in place before the move starts. They own the
    //   camera while active, and a flight run underneath them lost every
    //   frame: walk rebuilt the camera from its capsule, fly re-aimed it from
    //   its own look angles.
    // - A walk or fly scene flies with the orbit target riding along its own
    //   look axis, because its stored target is not what it looks at, and
    //   OrbitControls re-aims the camera at the target on every update.
    // - On arrival the scene's saved mode is entered exactly at the shot.
    //   Scenes without one land in orbit, so a viewer is never left in walk
    //   because the previous scene happened to be walked.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__AnimateToScene(camera, controls, scene, options) {
        if (!camera || !scene) return;

        const values = Na__PresentationMode__Camera__ParseSceneToRuntimeValues(scene);
        if (!values) {
            Na__PresentationMode__Camera__ApplySceneCameraState(camera, controls, scene); // <-- Instant fallback if parse fails
            return;
        }

        // RESOLVE TRANSITION PARAMETERS
        const opts        = options || {};
        const rawDuration = opts.durationMs
            ?? scene.PresentationMode__Scene__TransitionTimeToNextSceneMs
            ?? Na__PresentationMode__DEFAULT_DURATION;
        const durationMs  = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : Na__PresentationMode__DEFAULT_DURATION;
        const easingName  = opts.easing ?? scene.PresentationMode__Scene__TransitionEasing ?? Na__PresentationMode__DEFAULT_EASING;
        const easeFn      = Na__PresentationMode__Camera__ResolveEasing(easingName);
        const onComplete  = typeof opts.onComplete === 'function' ? opts.onComplete : null;

        // RESOLVE THE ARRIVAL MODE AND PER-SCENE DOOR BEHAVIOUR
        const sceneMode       = Na__PresentationMode__Camera__ResolveSceneNavigationMode(scene);
        const arrivalMode     = (opts.applyNavigationMode === false) ? 'orbit' : sceneMode;
        const isFreeLookScene = Na__NavigationModes__IsFreeLookMode(sceneMode);  // <-- Framing follows the shot even when arriving in orbit
        const manualDoorsOnly = Na__PresentationMode__ProjectJson__IsManualDoorsOnlyScene(scene);

        // CANCEL ANY IN-FLIGHT TRANSITION FIRST
        Na__PresentationMode__Camera__CancelCurrentTransition();
        const myTransitionId = Na__PresentationMode__TransitionId;            // <-- Snapshot id for this transition

        // RELEASE WALK OR FLY IN PLACE SILENTLY | Confirm final mode on arrival instead
        const preFlightMode = Na__NavigationModes__GetActiveMode();
        Na__NavigationModes__ReleaseToOrbit(camera, controls, { silent: true });

        // APPLY PER-SCENE MANUAL-DOORS-ONLY AT FLIGHT START (after ReleaseToOrbit clears old mode)
        Na__DoorProximity__SetManualOnly(manualDoorsOnly);
        if (manualDoorsOnly) Na__DoorProximity__CloseAutoOpenedDoors();          // <-- Swing shut auto-opened doors during flight

        // SYNC TAG-DRIVEN MODEL TOGGLES IMMEDIATELY (not animated — an instant cut reads better than a mid-flight pop-out)
        Na__ModelToggle__ApplySceneLayerVisibility(scene.PresentationMode__Scene__ModelLayerVisibility);

        // PER-SCENE LIGHTING | Eased with the camera, unlike the model layers
        // ------------------------------------------------------------
        // A sun that jumps while the old view is still on screen reads as a
        // flicker; turned in step with the flight it reads as the light moving.
        // It runs from wherever the lights stand now (an interrupted flight
        // carries on from mid-turn) to the scene's own lighting, or to the
        // default when the scene has none - which is also what a drawing's
        // approach pose resolves to. With blending off in the app config it
        // cuts here instead, at the start of the flight.
        // @delegate: ../06__Scene__LightingEffects/Na__Scene__PerSceneLighting__.js
        // ------------------------------------------------------------
        const lightFrom  = Na__SceneLighting__GetLive();
        const lightTo    = Na__SceneLighting__ResolveScene(scene);
        const blendLight = Boolean(lightFrom && lightTo)
            && Na__SceneLighting__IsBlendDuringFlight()
            && !Na__SceneLighting__IsSame(lightFrom, lightTo);               // <-- Same light both ends: nothing to ease
        if (!blendLight) Na__SceneLighting__Apply(lightTo, { requestRender : false });  // <-- Cut now (a no-op when already there)

        // PER-SCENE BINDINGS | Cross sections etc. swap instantly, like model toggles
        Na__PresentationMode__Camera__DispatchSceneActivated(scene);

        // CAPTURE START STATE FROM LIVE CAMERA
        const startPos     = camera.position.clone();
        const startTarget  = controls ? controls.target.clone() : new THREE.Vector3();
        const startFov     = camera.fov;

        // BUILD START QUATERNION from current rotation for slerp
        const startQuat    = new THREE.Quaternion().setFromEuler(camera.rotation);

        // BUILD END QUATERNION from target rotation
        const endRotation  = new THREE.Euler(values.rotation.x, values.rotation.y, values.rotation.z, camera.rotation.order);
        const endQuat      = new THREE.Quaternion().setFromEuler(endRotation);

        const endPos       = new THREE.Vector3(values.position.x, values.position.y, values.position.z);
        const endTarget    = isFreeLookScene
            ? Na__NavigationModes__PlaceLookAheadTarget(endPos, endQuat, new THREE.Vector3())   // <-- Where a walk or fly shot actually looks
            : (values.target ? Na__PresentationMode__Camera__ReachableTarget(endPos, values.target, controls) : startTarget.clone());  // <-- Within the orbit's reach
        const endFov       = values.fov !== null ? values.fov : startFov;

        const tempQuat     = new THREE.Quaternion();                          // <-- Reused scratch quaternion

        // BEGIN ACTIVE RENDERING
        Na__PresentationMode__IsTransitioning = true;
        Na__RenderLoop__RequestActiveRender(Na__PresentationMode__RENDER_REASON);

        const startTime    = performance.now();

        // PER-FRAME INTERPOLATION LOOP
        function Na__PresentationMode__Camera__AnimationTick() {
            if (Na__PresentationMode__TransitionId !== myTransitionId) return; // <-- Cancelled — exit silently

            const elapsed  = performance.now() - startTime;
            const rawT     = Math.min(elapsed / durationMs, 1);               // <-- Clamp 0–1
            const t        = easeFn(rawT);                                    // <-- Apply easing

            // INTERPOLATE POSITION
            camera.position.lerpVectors(startPos, endPos, t);

            // INTERPOLATE QUATERNION (slerp for smooth rotation)
            tempQuat.slerpQuaternions(startQuat, endQuat, t);
            camera.setRotationFromQuaternion(tempQuat);                       // <-- Apply slerped rotation

            // INTERPOLATE FOV
            const interpFov = startFov + (endFov - startFov) * t;
            camera.fov = interpFov;
            camera.updateProjectionMatrix();                                  // <-- Rebuild projection each frame

            // INTERPOLATE LIGHTING | The same eased t, so the light lands with the camera
            if (blendLight) {
                Na__SceneLighting__Apply(Na__SceneLighting__Blend(lightFrom, lightTo, t), { requestRender : false });  // <-- The flight is already drawing every frame
            }

            // INTERPOLATE ORBIT TARGET | A walk or fly shot keeps it on the
            // slerped look axis, so update() agrees with the rotation above
            if (controls) {
                if (isFreeLookScene) {
                    Na__NavigationModes__PlaceLookAheadTarget(camera.position, tempQuat, controls.target);
                } else {
                    controls.target.lerpVectors(startTarget, endTarget, t);
                }
                controls.update();
            }

            if (rawT < 1) {
                requestAnimationFrame(Na__PresentationMode__Camera__AnimationTick); // <-- Continue loop
            } else {
                // SNAP TO EXACT END VALUES to avoid float drift
                camera.position.copy(endPos);
                camera.setRotationFromQuaternion(endQuat);
                camera.fov = endFov;
                camera.updateProjectionMatrix();
                window.dispatchEvent(new CustomEvent('na-camera-fov-changed'));  // <-- Keep the lens readout honest (once, on arrival)
                if (blendLight) Na__SceneLighting__Apply(lightTo, { requestRender : false });  // <-- Exactly the scene's lighting

                if (controls) {
                    controls.target.copy(endTarget);
                    controls.update();
                }

                Na__RenderLoop__StopActiveRender(Na__PresentationMode__RENDER_REASON); // <-- Stop continuous rendering
                Na__PresentationMode__IsTransitioning = false;

                // ARRIVE IN THE SCENE'S MODE | A mode switched on mid-flight is
                // let go first and orbit takes the scene's own target back from
                // the release, so arrival is always the scene as it was saved
                if (Na__NavigationModes__GetActiveMode() !== arrivalMode
                    && Na__NavigationModes__ReleaseToOrbit(camera, controls, { silent: true })
                    && controls) {
                    controls.target.copy(endTarget);
                    controls.update();
                }

                const isDrawingApproach = scene.PresentationMode__Scene__IsDrawingApproach === true;
                Na__DoorProximity__SetManualOnly(manualDoorsOnly);               // <-- Hold flag before Fly/Walk activation enables proximity
                if (arrivalMode === 'orbit') {
                    if (preFlightMode !== 'orbit' && !isDrawingApproach) {
                        Na__NavToolbar__SetActiveMode('orbit', { forceToast: true });
                    }
                } else {
                    Na__NavigationModes__EnterModeAtPose(arrivalMode, camera, controls, {
                        silent : (arrivalMode === preFlightMode) || isDrawingApproach
                    });
                }
                Na__DoorProximity__SetManualOnly(manualDoorsOnly);               // <-- Guarantee manual-only state right after mode entry
                if (manualDoorsOnly) Na__DoorProximity__CloseAutoOpenedDoors();  // <-- Keep proximity-opened doors shut on arrival

                Na__RenderLoop__RequestRender();                              // <-- One final clean frame

                if (onComplete) onComplete();                                 // <-- Notify caller
            }
        }

        requestAnimationFrame(Na__PresentationMode__Camera__AnimationTick);  // <-- Kick off animation
    }
    // ------------------------------------------------------------


    // FUNCTION | Check Whether a Transition Is Currently Running
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__IsTransitioning() {
        return Na__PresentationMode__IsTransitioning; // <-- Public read-only state check
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Camera Scene Transition API
    // ------------------------------------------------------------
    export {
        Na__PresentationMode__KEY__NAVIGATION_MODE,
        Na__PresentationMode__Camera__CaptureCurrentSceneState,
        Na__PresentationMode__Camera__BuildSceneCameraJson,
        Na__PresentationMode__Camera__ResolveSceneNavigationMode,
        Na__PresentationMode__Camera__ApplySceneCameraState,
        Na__PresentationMode__Camera__AnimateToScene,
        Na__PresentationMode__Camera__CancelCurrentTransition,
        Na__PresentationMode__Camera__IsTransitioning
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
