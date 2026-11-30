// =============================================================================
// VALEVISION3D - ORBIT PIVOT - INTERACTION SWAP AND EXTERIOR RE-ANCHORING
// =============================================================================
//
// FILE       : Na__Navmode__OrbitPivot__InteractionSwap.js
// NAMESPACE  : Na__OrbitPivot
// MODULE     : Orbit Pivot Interaction Swap
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Keep the resting view framed on the scene target or raycasted
//              Walk/Fly surface point, then re-pivot onto OrbitHelperCube when
//              the user rotates around the building
// CREATED    : 10-Jul-2026
//
// DESCRIPTION:
// - OrbitControls conflates two ideas into a single controls.target: it is
//   BOTH the point the camera looks at (camera.lookAt(target) runs on every
//   controls.update()) AND the point the camera orbits around.
// - SketchUp scene framing (Arm): leaves the scene's own look-at target in
//   place at rest and swaps controls.target to the resolved OrbitHelperCube
//   pivot on the first real drag after a scene is applied.
// - Walk / Fly exterior return (ArmExteriorReanchor): ModeTransition places
//   controls.target directly on the raycasted 3D surface point at screen
//   centre so leaving Walk or Fly has zero rotation jump. Indoors, Disarm()
//   keeps that local room pivot. Outdoors, ArmExteriorReanchor() smoothly
//   eases controls.target towards OrbitHelperCube in proportion to angular
//   orbit travel (~85% over 60 deg), avoiding any sudden pop on first drag.
//
// INTEGRATION:
// - Na__AppFlow__LoadingSequence calls Init(controls) once, SetPivot(vec) with
//   the resolved cube / saved orbit target, and Arm() after the boot scene is
//   framed.
// - Na__PresentationMode__UI__SceneCarousel calls Arm() or Disarm() per scene.
// - Na__Navmode__ModeTransition calls ArmExteriorReanchor() when leaving Walk
//   or Fly outdoors, and Disarm() when indoors or entering Walk/Fly.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.0.2 (v2.99.18)
// - Added Na__OrbitPivot__ArmExteriorReanchor() for smooth angular convergence
//   back onto OrbitHelperCube when returning from Walk or Fly outdoors, keeping
//   all existing SketchUp scene swap exports unchanged.
//
// 06-Nov-2026 - Version 1.0.1 (v2.91.1)
// - GetPivot reads the resolved pivot, so a scene whose SketchUp target is
//   beyond the orbit's reach is pulled in level with the cube.
//
// 10-Jul-2026 - Version 1.0.0
// - Initial implementation. Replaces the earlier approach of leaving
//   controls.target on the cube at rest.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Exterior Smooth Re-Anchor Tuning
    // ------------------------------------------------------------
    const Na__OrbitPivot__CONVERGE_PER_RADIAN = 1.8;     // <-- Target blend rate per radian of camera orbit travel (~85% over 60 deg)
    const Na__OrbitPivot__SNAP_THRESHOLD_SQ   = 0.0004;  // <-- Snap cleanly once within 20 mm of OrbitHelperCube
    const Na__OrbitPivot__MIN_ANGLE_RAD       = 0.0005;  // <-- Ignore sub-pixel float noise and pure zoom/pan
    // ------------------------------------------------------------

    // MODULE VARIABLES | Swap and Re-Anchor State
    // ------------------------------------------------------------
    let Na__OrbitPivot__Controls    = null;   // <-- Live OrbitControls reference
    let Na__OrbitPivot__Pivot       = null;   // <-- { x, y, z } cube / saved orbit target (null when none resolved)
    let Na__OrbitPivot__Armed       = false;  // <-- Instant scene-framing swap armed
    let Na__OrbitPivot__SmoothArmed = false;  // <-- Smooth angular re-anchor armed (Walk/Fly exterior return)
    let Na__OrbitPivot__Interacting = false;  // <-- True between OrbitControls 'start' and 'end'
    let Na__OrbitPivot__Applying    = false;  // <-- Re-entrancy guard around controls.update()
    let Na__OrbitPivot__Initialized = false;  // <-- Guard against attaching listeners twice

    let Na__OrbitPivot__LastDirX    = 0;
    let Na__OrbitPivot__LastDirY    = 0;
    let Na__OrbitPivot__LastDirZ    = -1;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Vector Helpers (Zero External Dependency)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Capture Normalised Camera-From-Target Direction
    // ------------------------------------------------------------
    function Na__OrbitPivot__CaptureOffsetDirection(controls) {
        if (!controls || !controls.object || !controls.target) return false;
        const dx = controls.object.position.x - controls.target.x;
        const dy = controls.object.position.y - controls.target.y;
        const dz = controls.object.position.z - controls.target.z;
        const lenSq = (dx * dx) + (dy * dy) + (dz * dz);
        if (lenSq <= 1e-6) return false;
        const invLen = 1 / Math.sqrt(lenSq);
        Na__OrbitPivot__LastDirX = dx * invLen;
        Na__OrbitPivot__LastDirY = dy * invLen;
        Na__OrbitPivot__LastDirZ = dz * invLen;
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Interaction Wiring
// -----------------------------------------------------------------------------

    // FUNCTION | Attach the One-Time OrbitControls Interaction Listeners
    // ------------------------------------------------------------
    function Na__OrbitPivot__Init(controls) {
        if (Na__OrbitPivot__Initialized) return;                         // <-- Idempotent
        if (!controls) return;

        Na__OrbitPivot__Controls    = controls;
        Na__OrbitPivot__Initialized = true;

        controls.addEventListener('start',  Na__OrbitPivot__OnInteractionStart);
        controls.addEventListener('change', Na__OrbitPivot__OnInteractionChange);
        controls.addEventListener('end',    Na__OrbitPivot__OnInteractionEnd);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mark the Start of a Pointer Gesture
    // ------------------------------------------------------------
    function Na__OrbitPivot__OnInteractionStart() {
        Na__OrbitPivot__Interacting = true;
        if (Na__OrbitPivot__SmoothArmed && Na__OrbitPivot__Controls) {
            Na__OrbitPivot__CaptureOffsetDirection(Na__OrbitPivot__Controls);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Swap or Smoothly Ease Pivot During Active Gesture
    // ------------------------------------------------------------
    function Na__OrbitPivot__OnInteractionChange() {
        if (!Na__OrbitPivot__Interacting || Na__OrbitPivot__Applying) return;
        if (!Na__OrbitPivot__Pivot || !Na__OrbitPivot__Controls) return;

        // 1. Classic SketchUp scene instant handoff on first drag movement
        if (Na__OrbitPivot__Armed) {
            Na__OrbitPivot__Controls.target.set(
                Na__OrbitPivot__Pivot.x,
                Na__OrbitPivot__Pivot.y,
                Na__OrbitPivot__Pivot.z
            );
            Na__OrbitPivot__Armed = false;
            return;
        }

        // 2. Smooth exterior Walk/Fly re-anchoring proportional to angular orbit travel
        if (!Na__OrbitPivot__SmoothArmed || !Na__OrbitPivot__Controls.object) return;

        const controls = Na__OrbitPivot__Controls;
        const target   = controls.target;
        const pivot    = Na__OrbitPivot__Pivot;

        const diffX  = pivot.x - target.x;
        const diffY  = pivot.y - target.y;
        const diffZ  = pivot.z - target.z;
        const distSq = (diffX * diffX) + (diffY * diffY) + (diffZ * diffZ);

        if (distSq <= Na__OrbitPivot__SNAP_THRESHOLD_SQ) {
            target.set(pivot.x, pivot.y, pivot.z);
            Na__OrbitPivot__SmoothArmed = false;
            return;
        }

        const ox    = controls.object.position.x - target.x;
        const oy    = controls.object.position.y - target.y;
        const oz    = controls.object.position.z - target.z;
        const lenSq = (ox * ox) + (oy * oy) + (oz * oz);
        if (lenSq <= 1e-6) return;

        const invLen = 1 / Math.sqrt(lenSq);
        const currX  = ox * invLen;
        const currY  = oy * invLen;
        const currZ  = oz * invLen;

        const rawDot   = (Na__OrbitPivot__LastDirX * currX) + (Na__OrbitPivot__LastDirY * currY) + (Na__OrbitPivot__LastDirZ * currZ);
        const dot      = Math.max(-1, Math.min(1, rawDot));
        const angleRad = Math.acos(dot);

        Na__OrbitPivot__LastDirX = currX;
        Na__OrbitPivot__LastDirY = currY;
        Na__OrbitPivot__LastDirZ = currZ;

        if (angleRad < Na__OrbitPivot__MIN_ANGLE_RAD) return;            // <-- Pure zoom or pan: keep current pivot

        const blend = Math.min(1, 1 - Math.exp(-Na__OrbitPivot__CONVERGE_PER_RADIAN * angleRad));
        target.set(
            target.x + (diffX * blend),
            target.y + (diffY * blend),
            target.z + (diffZ * blend)
        );

        Na__OrbitPivot__Applying = true;
        try {
            controls.update();
            Na__OrbitPivot__CaptureOffsetDirection(controls);
        } finally {
            Na__OrbitPivot__Applying = false;
        }

        const remX = pivot.x - target.x;
        const remY = pivot.y - target.y;
        const remZ = pivot.z - target.z;
        if ((remX * remX) + (remY * remY) + (remZ * remZ) <= Na__OrbitPivot__SNAP_THRESHOLD_SQ) {
            target.set(pivot.x, pivot.y, pivot.z);
            Na__OrbitPivot__SmoothArmed = false;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mark the End of a Pointer Gesture
    // ------------------------------------------------------------
    function Na__OrbitPivot__OnInteractionEnd() {
        Na__OrbitPivot__Interacting = false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public State Setters
// -----------------------------------------------------------------------------

    // FUNCTION | Set (or Clear) the Cube / Saved Orbit Pivot
    // ------------------------------------------------------------
    function Na__OrbitPivot__SetPivot(pivot) {
        if (pivot && Number.isFinite(pivot.x) && Number.isFinite(pivot.y) && Number.isFinite(pivot.z)) {
            Na__OrbitPivot__Pivot = { x: pivot.x, y: pivot.y, z: pivot.z };
        } else {
            Na__OrbitPivot__Pivot = null;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Arm Instant Swap for SketchUp-Derived Scene Framing
    // ------------------------------------------------------------
    function Na__OrbitPivot__Arm() {
        Na__OrbitPivot__Armed       = true;
        Na__OrbitPivot__SmoothArmed = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Arm Smooth Angular Re-Anchoring After Exterior Walk/Fly Exit
    // ------------------------------------------------------------
    function Na__OrbitPivot__ArmExteriorReanchor() {
        Na__OrbitPivot__SmoothArmed = true;
        Na__OrbitPivot__Armed       = false;
        if (Na__OrbitPivot__Controls) {
            Na__OrbitPivot__CaptureOffsetDirection(Na__OrbitPivot__Controls);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Disarm Both Instant Swap and Smooth Exterior Re-Anchoring
    // ------------------------------------------------------------
    function Na__OrbitPivot__Disarm() {
        Na__OrbitPivot__Armed       = false;
        Na__OrbitPivot__SmoothArmed = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Cube / Saved Pivot Currently Resolved?
    // ------------------------------------------------------------
    function Na__OrbitPivot__HasPivot() {
        return Na__OrbitPivot__Pivot !== null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Cube / Saved Pivot
    // ------------------------------------------------------------
    function Na__OrbitPivot__GetPivot() {
        return Na__OrbitPivot__Pivot ? { ...Na__OrbitPivot__Pivot } : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Orbit Pivot Interaction Swap API
    // ------------------------------------------------------------
    export {
        Na__OrbitPivot__Init,
        Na__OrbitPivot__SetPivot,
        Na__OrbitPivot__Arm,
        Na__OrbitPivot__ArmExteriorReanchor,
        Na__OrbitPivot__Disarm,
        Na__OrbitPivot__HasPivot,
        Na__OrbitPivot__GetPivot
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
