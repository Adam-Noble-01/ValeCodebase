// =============================================================================
// VALEVISION3D - WALK MODE NAVIGATION SYSTEM LOGIC
// =============================================================================
//
// FILE       : Na__Navmode__WalkMode__SystemLogic.js
// NAMESPACE  : ValeVision3D
// MODULE     : Walk Mode Navigation - System Logic
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : First-person walk mode with capsule collision, gravity, and stair stepping
// CREATED    : 23-Feb-2026
//
// DESCRIPTION:
// - Provides a first-person walking navigation mode for architectural model viewing.
// - Uses an invisible capsule (pill-shaped) constraint for realistic collision.
// - Implements gravity with ground detection via downward raycasting against
//   walkable floor/ground meshes (excluding furniture, foliage, people, and
//   fat linework).
// - Supports stair ascending up to a configurable step height threshold.
// - All config values are integer millimetres, converted to Three.js units on init.
// - Completely separate from the orbit mode system with its own state management.
// - Delegates input handling to DesktopControls and TouchScreenControls modules.
//
// INTEGRATION:
// - Call Na__WalkMode__Initialize() after scene and camera are ready.
// - Call Na__WalkMode__SetCollisionMeshes() after GLB models are loaded.
// - Call Na__WalkMode__Update(deltaMs) every frame in the render loop.
// - Toggle with Na__WalkMode__Activate() / Na__WalkMode__Deactivate().
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.1.1 (v2.99.18)
// - Separated walkable GroundMeshes from CollisionMeshes (excluding Furniture,
//   Furnishings, Decor, Fixtures, Vegetation, Entourage, Planting, People, and
//   Vehicles) and rejected fat linework (isLine2 / isLineSegments2 / linework
//   groups) from collision meshes.
// - Added centre-only stationary ground probing, peripheral step-height cap,
//   and origin fallback ground height so walkers never climb onto sofas or
//   free-fall outside finite site plinths.
// - Added DeactivateInPlace, SetSavedOrbitState, GetFallbackGroundY, extended
//   Deactivate(orbitControls, overridePos, overrideFov, overrideTarget) and
//   SyncFromCamera(options), and wall-clamped NudgeCapsuleForward. Ported in
//   lockstep from TrueVision3D v2.190.2.
//
// 11-Sep-2026 - Version 1.1.0
// - Added Na__WalkMode__SyncFromCamera: moves the capsule under a camera pose
//   placed from outside (saved scenes and video keyframes viewed in walk) and
//   takes the look angles from it, so walk carries on from that view instead
//   of rebuilding the camera from the old capsule on the next frame.
//
// 23-Feb-2026 - Version 1.0.1
// - Added Na__WalkMode__CollisionExemptNames and Na__WalkMode__IsCollisionExempt.
// - Dev__DefaultCube and OrbitHelperCube are permanently ghostable in walk mode.
//
// 23-Feb-2026 - Version 1.0.0
// - Initial implementation of walk mode navigation system.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Three.js Core Imports
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE VARIABLES | ValeVision3D Engine Imports
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Configuration (Defaults - Overridden by AppConfig)
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Walk Mode Default Configuration (Millimetres)
    // ------------------------------------------------------------
    let Na__WalkMode__Config__EyeHeightMm                  = 1620;       // <-- Eye height above ground (mm)
    let Na__WalkMode__Config__CapsuleHeightMm              = 1800;       // <-- Full capsule height (mm)
    let Na__WalkMode__Config__CapsuleRadiusMm              = 280;        // <-- Capsule radius (mm)
    let Na__WalkMode__Config__HorizontalFovDeg             = 50;         // <-- Walk mode camera vertical FOV (degrees)
    let Na__WalkMode__Config__MovementSpeedMmPerSec        = 3500;       // <-- Walk speed (mm per second)
    let Na__WalkMode__Config__SprintMultiplier             = 1.8;        // <-- Sprint speed multiplier
    let Na__WalkMode__Config__GravityMmPerSecSq            = 9810;       // <-- Gravity acceleration (mm/s^2)
    let Na__WalkMode__Config__MaxStepHeightMm              = 350;        // <-- Max climbable step height (mm)
    let Na__WalkMode__Config__MouseSensitivity             = 0.002;      // <-- Mouse look sensitivity
    let Na__WalkMode__Config__DoorProximityThresholdMm     = 3000;       // <-- Door proximity trigger distance (mm)
    let Na__WalkMode__Config__EntryForwardNudgeMm          = 0;          // <-- Optional forward step after entry (0 = stay at dolly-zoom spot)
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Converted Units (Populated on Initialize)
    // ------------------------------------------------------------
    let Na__WalkMode__Units__EyeHeight                     = 0;          // <-- Eye height in Three.js units
    let Na__WalkMode__Units__CapsuleHeight                 = 0;          // <-- Capsule height in Three.js units
    let Na__WalkMode__Units__CapsuleRadius                 = 0;          // <-- Capsule radius in Three.js units
    let Na__WalkMode__Units__MovementSpeedPerSec           = 0;          // <-- Walk speed in units/sec
    let Na__WalkMode__Units__GravityPerSecSq               = 0;          // <-- Gravity in units/s^2
    let Na__WalkMode__Units__MaxStepHeight                 = 0;          // <-- Step height in Three.js units
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Raycaster Configuration
    // ------------------------------------------------------------
    const Na__WalkMode__RAYCAST_DOWN_OFFSET                = 0.05;       // <-- Small offset above capsule bottom for downward ray
    const Na__WalkMode__PITCH_CLAMP_RAD                    = 1.483;      // <-- ~85 degrees pitch clamp (radians)
    const Na__WalkMode__TERMINAL_VELOCITY                  = 50;         // <-- Max fall speed in units/sec
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State Variables
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Core References
    // ------------------------------------------------------------
    let Na__WalkMode__Scene                                = null;       // <-- Three.js scene reference
    let Na__WalkMode__Camera                               = null;       // <-- Three.js camera reference
    let Na__WalkMode__RendererDomElement                   = null;       // <-- Canvas DOM element
    let Na__WalkMode__Initialized                          = false;      // <-- Module initialization flag
    let Na__WalkMode__Active                               = false;      // <-- Walk mode currently active
    // ------------------------------------------------------------

    // MODULE VARIABLES | Capsule Physics State
    // ------------------------------------------------------------
    const Na__WalkMode__CapsulePosition                    = new THREE.Vector3(0, 0, 0);  // <-- Capsule base position (feet)
    let Na__WalkMode__VelocityY                            = 0;          // <-- Vertical velocity (units/sec)
    let Na__WalkMode__IsGrounded                           = false;      // <-- Currently touching ground
    let Na__WalkMode__CameraYaw                            = 0;          // <-- Horizontal rotation (radians)
    let Na__WalkMode__CameraPitch                          = 0;          // <-- Vertical rotation (radians)
    let Na__WalkMode__FallbackGroundY                      = 0;          // <-- Origin ground datum for outside finite site plinths
    // ------------------------------------------------------------

    // MODULE VARIABLES | Saved Orbit State (Restored on Deactivate)
    // ------------------------------------------------------------
    const Na__WalkMode__SavedOrbitState                    = {
        cameraPosition   : new THREE.Vector3(),                          // <-- Camera position before walk mode
        cameraQuaternion : new THREE.Quaternion(),                       // <-- Camera quaternion before walk mode
        cameraFov        : 45,                                           // <-- Camera FOV before walk mode
        orbitTarget      : new THREE.Vector3(),                          // <-- Orbit target before walk mode
        focalPoint       : null                                          // <-- Optional 3D focal point used on entry
    };
    // ------------------------------------------------------------

    // MODULE VARIABLES | Collision Data
    // ------------------------------------------------------------
    let Na__WalkMode__CollisionMeshes                      = [];         // <-- Solid meshes for horizontal collision
    let Na__WalkMode__GroundMeshes                         = [];         // <-- Architectural floor/ground meshes for downward snap
    let Na__WalkMode__GroundProbeOffsetsX                  = null;       // <-- Cached cross-probe X offsets
    let Na__WalkMode__GroundProbeOffsetsZ                  = null;       // <-- Cached cross-probe Z offsets
    const Na__WalkMode__Raycaster                          = new THREE.Raycaster();
    const Na__WalkMode__RayDirection__Down                 = new THREE.Vector3(0, -1, 0);
    // ------------------------------------------------------------

    // MODULE VARIABLES | Input State (Set by Desktop/Touch Controls)
    // ------------------------------------------------------------
    let Na__WalkMode__InputForward                         = 0;          // <-- Forward/backward input [-1, 1]
    let Na__WalkMode__InputStrafe                          = 0;          // <-- Left/right strafe input [-1, 1]
    let Na__WalkMode__InputSprint                          = false;      // <-- Sprint modifier active
    let Na__WalkMode__InputYawDelta                        = 0;          // <-- Mouse/touch yaw delta (accumulated per frame)
    let Na__WalkMode__InputPitchDelta                      = 0;          // <-- Mouse/touch pitch delta (accumulated per frame)
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Configuration and Initialization
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Notify Camera Lens UI Readouts of FOV Change
    // ------------------------------------------------------------
    function Na__WalkMode__NotifyFovChanged() {
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('na-camera-fov-changed'));
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Config Values from AppConfig JSON
    // ------------------------------------------------------------
    function Na__WalkMode__ApplyConfig(walkModeConfig) {
        if (!walkModeConfig) return;

        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__EyeHeightMm)) {
            Na__WalkMode__Config__EyeHeightMm = walkModeConfig.Navmode__WalkMode__EyeHeightMm;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__CapsuleHeightMm)) {
            Na__WalkMode__Config__CapsuleHeightMm = walkModeConfig.Navmode__WalkMode__CapsuleHeightMm;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__CapsuleRadiusMm)) {
            Na__WalkMode__Config__CapsuleRadiusMm = walkModeConfig.Navmode__WalkMode__CapsuleRadiusMm;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__HorizontalFovDeg)) {
            Na__WalkMode__Config__HorizontalFovDeg = walkModeConfig.Navmode__WalkMode__HorizontalFovDeg;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__MovementSpeedMmPerSec)) {
            Na__WalkMode__Config__MovementSpeedMmPerSec = walkModeConfig.Navmode__WalkMode__MovementSpeedMmPerSec;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__SprintMultiplier)) {
            Na__WalkMode__Config__SprintMultiplier = walkModeConfig.Navmode__WalkMode__SprintMultiplier;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__GravityMmPerSecSq)) {
            Na__WalkMode__Config__GravityMmPerSecSq = walkModeConfig.Navmode__WalkMode__GravityMmPerSecSq;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__MaxStepHeightMm)) {
            Na__WalkMode__Config__MaxStepHeightMm = walkModeConfig.Navmode__WalkMode__MaxStepHeightMm;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__MouseSensitivity)) {
            Na__WalkMode__Config__MouseSensitivity = walkModeConfig.Navmode__WalkMode__MouseSensitivity;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__DoorProximityThresholdMm)) {
            Na__WalkMode__Config__DoorProximityThresholdMm = walkModeConfig.Navmode__WalkMode__DoorProximityThresholdMm;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__EntryForwardNudgeMm)) {
            Na__WalkMode__Config__EntryForwardNudgeMm = walkModeConfig.Navmode__WalkMode__EntryForwardNudgeMm;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Convert All Config MM Values to Three.js Units
    // ------------------------------------------------------------
    function Na__WalkMode__ConvertConfigToUnits() {
        Na__WalkMode__Units__EyeHeight           = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__EyeHeightMm);
        Na__WalkMode__Units__CapsuleHeight       = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__CapsuleHeightMm);
        Na__WalkMode__Units__CapsuleRadius       = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__CapsuleRadiusMm);
        Na__WalkMode__Units__MovementSpeedPerSec = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__MovementSpeedMmPerSec);
        Na__WalkMode__Units__GravityPerSecSq     = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__GravityMmPerSecSq);
        Na__WalkMode__Units__MaxStepHeight       = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__MaxStepHeightMm);
        Na__WalkMode__GroundProbeOffsetsX        = null;
        Na__WalkMode__GroundProbeOffsetsZ        = null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Walk Mode System
    // ------------------------------------------------------------
    function Na__WalkMode__Initialize(scene, camera, rendererDomElement, walkModeConfig) {
        Na__WalkMode__Scene              = scene;
        Na__WalkMode__Camera             = camera;
        Na__WalkMode__RendererDomElement = rendererDomElement;
        Na__WalkMode__Raycaster.camera   = camera;

        Na__WalkMode__ApplyConfig(walkModeConfig);
        Na__WalkMode__ConvertConfigToUnits();

        Na__WalkMode__Initialized = true;
        console.log('[WalkMode] Walk mode system initialized');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Collision Mesh Management
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Keyword Substrings for Collision-Exempt and Non-Floor Meshes
    // ------------------------------------------------------------
    const Na__WalkMode__CollisionExemptKeywords = [
        'Dev__DefaultCube',    // <-- Programmatic dev/pivot reference cube
        'OrbitHelperCube',     // <-- GLB orbit helper cube (handles project-prefixed names)
        'Linetype__'           // <-- Linetype linework: 2D drawing annotation
    ];

    const Na__WalkMode__NonFloorSurfaceKeywords = [
        'Furniture',           // <-- Sofas, chairs, tables, beds (block horizontal walk, never stand on top)
        'Furnishings',         // <-- Placed ValeVision furnishings library items
        'Decor',               // <-- Rugs, cushions, ornaments
        'Fixtures',            // <-- Sanitaryware, appliances, kitchen units, light fittings
        'Vegetation',          // <-- Plant pots, shrubs, trees
        'Planting',            // <-- Landscape planting groups
        'Entourage',           // <-- Scale figures
        'People',              // <-- Scale figures
        'Vehicles'             // <-- Cars and site vehicles
    ];
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Mesh Belongs to Non-Floor Props/Furniture
    // ------------------------------------------------------------
    function Na__WalkMode__IsNonFloorProp(object) {
        let current = object;
        while (current) {
            if (typeof current.name === 'string' && current.name.length > 0) {
                for (const keyword of Na__WalkMode__NonFloorSurfaceKeywords) {
                    if (current.name.includes(keyword)) return true;
                }
            }
            current = current.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Mesh Is Exempt from Collision
    // ------------------------------------------------------------
    function Na__WalkMode__IsCollisionExempt(object) {
        let current = object;
        while (current) {
            if (typeof current.name === 'string' && current.name.length > 0) {
                for (const keyword of Na__WalkMode__CollisionExemptKeywords) {
                    if (current.name.includes(keyword)) return true;
                }
            }
            current = current.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Walk Parent Chain to Detect Linework Group Membership
    // ------------------------------------------------------------
    function Na__WalkMode__IsInsideLineworkGroup(object) {
        let node = object;
        while (node) {
            if (node.userData && node.userData.Na__ModelType === 'linework') return true;
            node = node.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Collision Meshes from Loaded Model Groups
    // ------------------------------------------------------------
    function Na__WalkMode__SetCollisionMeshes(modelGroupRoot) {
        Na__WalkMode__CollisionMeshes = [];
        Na__WalkMode__GroundMeshes    = [];

        if (!modelGroupRoot) return;

        let rejectedFatLine     = 0;
        let rejectedLineworkGrp = 0;
        let rejectedExempt      = 0;

        modelGroupRoot.traverse((child) => {
            if (!child.isMesh) return;
            if (child.isLine2 || child.isLineSegments2) { rejectedFatLine++; return; }
            if (Na__WalkMode__IsInsideLineworkGroup(child)) { rejectedLineworkGrp++; return; }
            if (Na__WalkMode__IsCollisionExempt(child)) { rejectedExempt++; return; }

            Na__WalkMode__CollisionMeshes.push(child);
            if (!Na__WalkMode__IsNonFloorProp(child)) {
                Na__WalkMode__GroundMeshes.push(child);
            }
        });

        if (Na__WalkMode__GroundMeshes.length === 0 && Na__WalkMode__CollisionMeshes.length > 0) {
            Na__WalkMode__GroundMeshes = Na__WalkMode__CollisionMeshes;
        }

        // Probe ground near model origin for safe fallback outside finite site plinths
        const originGroundY = Na__WalkMode__RaycastGround(0, 0, 2.2);
        Na__WalkMode__FallbackGroundY = (originGroundY !== null && originGroundY >= -3 && originGroundY <= 3)
            ? originGroundY
            : 0;

        console.log(
            `[WalkMode] Collision meshes set: ${Na__WalkMode__CollisionMeshes.length} meshes `
            + `(rejected: ${rejectedFatLine} fat-lines, ${rejectedLineworkGrp} linework-grouped, ${rejectedExempt} exempt)`
        );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Ground Detection and Gravity
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Raycast Downward to Find Ground Height
    // ------------------------------------------------------------
    function Na__WalkMode__RaycastGround(positionX, positionZ, startHeight) {
        const groundTargets = Na__WalkMode__GroundMeshes.length > 0
            ? Na__WalkMode__GroundMeshes
            : Na__WalkMode__CollisionMeshes;
        if (groundTargets.length === 0) return null;

        const rayOrigin = new THREE.Vector3(positionX, startHeight, positionZ);
        Na__WalkMode__Raycaster.set(rayOrigin, Na__WalkMode__RayDirection__Down);
        Na__WalkMode__Raycaster.far = Math.max(50, Math.abs(startHeight) + 50);

        const intersections = Na__WalkMode__Raycaster.intersectObjects(groundTargets, false);

        if (intersections.length > 0) {
            return intersections[0].point.y;
        }

        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Multi-Ray Ground Detection (Cross Pattern for Stability)
    // ------------------------------------------------------------
    function Na__WalkMode__DetectGroundHeight(capsuleX, capsuleZ, currentFootY, centerOnly = false) {
        if (Na__WalkMode__GroundProbeOffsetsX === null) {
            const r = Na__WalkMode__Units__CapsuleRadius * 0.5;
            Na__WalkMode__GroundProbeOffsetsX = [ 0,  r, -r,  0,  0 ];
            Na__WalkMode__GroundProbeOffsetsZ = [ 0,  0,  0,  r, -r ];
        }

        const rayStartY = currentFootY + Na__WalkMode__Units__CapsuleHeight + Na__WalkMode__RAYCAST_DOWN_OFFSET;
        const centerY   = Na__WalkMode__RaycastGround(capsuleX, capsuleZ, rayStartY);

        if (centerOnly && centerY !== null) {
            return centerY;
        }

        const offsetsX       = Na__WalkMode__GroundProbeOffsetsX;
        const offsetsZ       = Na__WalkMode__GroundProbeOffsetsZ;
        const maxPeripheralY = (centerY !== null)
            ? centerY + Na__WalkMode__Units__MaxStepHeight
            : Infinity;
        let bestGroundY      = centerY;

        for (let i = 1; i < 5; i++) {
            const groundY = Na__WalkMode__RaycastGround(capsuleX + offsetsX[i], capsuleZ + offsetsZ[i], rayStartY);
            if (groundY !== null && groundY <= maxPeripheralY && (bestGroundY === null || groundY > bestGroundY)) {
                bestGroundY = groundY;
            }
        }

        if (bestGroundY === null && Na__WalkMode__CollisionMeshes.length > 0) {
            return Na__WalkMode__FallbackGroundY;                            // <-- Prevent void free-fall outside site plinth
        }

        return bestGroundY;
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Gravity and Ground Snapping
    // ------------------------------------------------------------
    function Na__WalkMode__ApplyGravity(deltaSec) {
        if (Na__WalkMode__CollisionMeshes.length === 0) {
            Na__WalkMode__IsGrounded = true;
            return;
        }

        // Skip 5-ray ground checks when standing completely still on solid ground
        if (Na__WalkMode__IsGrounded
            && Na__WalkMode__VelocityY === 0
            && Na__WalkMode__InputForward === 0
            && Na__WalkMode__InputStrafe === 0) {
            return;
        }

        const groundY = Na__WalkMode__DetectGroundHeight(
            Na__WalkMode__CapsulePosition.x,
            Na__WalkMode__CapsulePosition.z,
            Na__WalkMode__CapsulePosition.y,
            false
        );

        if (groundY !== null) {
            const feetAboveGround = Na__WalkMode__CapsulePosition.y - groundY;

            if (feetAboveGround <= Na__WalkMode__RAYCAST_DOWN_OFFSET && Na__WalkMode__VelocityY <= 0) {
                Na__WalkMode__CapsulePosition.y = groundY;
                Na__WalkMode__VelocityY = 0;
                Na__WalkMode__IsGrounded = true;
                return;
            }
        }

        Na__WalkMode__VelocityY -= Na__WalkMode__Units__GravityPerSecSq * deltaSec;
        Na__WalkMode__VelocityY = Math.max(Na__WalkMode__VelocityY, -Na__WalkMode__TERMINAL_VELOCITY);
        Na__WalkMode__CapsulePosition.y += Na__WalkMode__VelocityY * deltaSec;

        if (groundY !== null && Na__WalkMode__CapsulePosition.y < groundY) {
            Na__WalkMode__CapsulePosition.y = groundY;
            Na__WalkMode__VelocityY = 0;
            Na__WalkMode__IsGrounded = true;
        } else {
            Na__WalkMode__IsGrounded = false;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Horizontal Collision Detection (Wall + Stair Stepping)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Raycast Horizontal Collision at Given Height
    // ------------------------------------------------------------
    function Na__WalkMode__RaycastHorizontal(origin, direction, maxDistance) {
        if (Na__WalkMode__CollisionMeshes.length === 0) return null;

        Na__WalkMode__Raycaster.set(origin, direction);
        Na__WalkMode__Raycaster.far = maxDistance;

        const intersections = Na__WalkMode__Raycaster.intersectObjects(Na__WalkMode__CollisionMeshes, false);

        if (intersections.length > 0) {
            return intersections[0];
        }

        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve Horizontal Collisions with Stair Stepping
    // ------------------------------------------------------------
    function Na__WalkMode__ResolveHorizontalCollisions(proposedPosition, previousPosition) {
        const moveDelta    = new THREE.Vector3().subVectors(proposedPosition, previousPosition);
        moveDelta.y = 0;
        const moveDistance = moveDelta.length();

        if (moveDistance < 0.0001) return proposedPosition;

        const moveDirection = moveDelta.clone().normalize();
        const capsuleRadius = Na__WalkMode__Units__CapsuleRadius;
        const rayDistance   = moveDistance + capsuleRadius;

        const ankleHeight = Na__WalkMode__CapsulePosition.y + 0.05;
        const waistHeight = Na__WalkMode__CapsulePosition.y + Na__WalkMode__Units__CapsuleHeight * 0.5;
        const headHeight  = Na__WalkMode__CapsulePosition.y + Na__WalkMode__Units__CapsuleHeight * 0.9;

        const rayHeights = [ankleHeight, waistHeight, headHeight];
        let blocked = false;
        let lowestHitHeight = Infinity;
        let hitNormal = null;

        for (const rayHeight of rayHeights) {
            const rayOrigin = new THREE.Vector3(previousPosition.x, rayHeight, previousPosition.z);
            const hit = Na__WalkMode__RaycastHorizontal(rayOrigin, moveDirection, rayDistance);

            if (hit && hit.distance < rayDistance) {
                blocked = true;
                if (rayHeight < lowestHitHeight) {
                    lowestHitHeight = rayHeight;
                    hitNormal = hit.face ? hit.face.normal.clone() : null;
                }
            }
        }

        if (!blocked) return proposedPosition;

        const ankleOrigin = new THREE.Vector3(previousPosition.x, ankleHeight, previousPosition.z);
        const ankleHit    = Na__WalkMode__RaycastHorizontal(ankleOrigin, moveDirection, rayDistance);

        if (ankleHit && ankleHit.distance < rayDistance) {
            const obstacleY  = ankleHit.point.y;
            const stepHeight = obstacleY - Na__WalkMode__CapsulePosition.y;

            if (stepHeight > 0 && stepHeight <= Na__WalkMode__Units__MaxStepHeight) {
                const stepCheckOrigin = new THREE.Vector3(
                    proposedPosition.x,
                    Na__WalkMode__CapsulePosition.y + Na__WalkMode__Units__MaxStepHeight + Na__WalkMode__Units__CapsuleHeight,
                    proposedPosition.z
                );
                const stepGroundY = Na__WalkMode__RaycastGround(
                    proposedPosition.x,
                    proposedPosition.z,
                    stepCheckOrigin.y
                );

                if (stepGroundY !== null && (stepGroundY - Na__WalkMode__CapsulePosition.y) <= Na__WalkMode__Units__MaxStepHeight) {
                    const headCheckOrigin = new THREE.Vector3(
                        proposedPosition.x,
                        stepGroundY + Na__WalkMode__Units__CapsuleHeight * 0.9,
                        proposedPosition.z
                    );
                    const headHit = Na__WalkMode__RaycastHorizontal(headCheckOrigin, moveDirection, capsuleRadius);

                    if (!headHit) {
                        proposedPosition.y = stepGroundY;
                        Na__WalkMode__CapsulePosition.y = stepGroundY;
                        return proposedPosition;
                    }
                }
            }
        }

        if (hitNormal) {
            const worldNormal = hitNormal.normalize();
            worldNormal.y = 0;
            worldNormal.normalize();

            const slideVelocity = moveDelta.clone().sub(
                worldNormal.multiplyScalar(moveDelta.dot(worldNormal))
            );

            return new THREE.Vector3(
                previousPosition.x + slideVelocity.x,
                proposedPosition.y,
                previousPosition.z + slideVelocity.z
            );
        }

        return new THREE.Vector3(previousPosition.x, proposedPosition.y, previousPosition.z);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Camera Look (Yaw / Pitch)
// -----------------------------------------------------------------------------

    // FUNCTION | Apply Camera Look Rotation from Input Deltas
    // ------------------------------------------------------------
    function Na__WalkMode__ApplyCameraLook() {
        Na__WalkMode__CameraYaw   -= Na__WalkMode__InputYawDelta;
        Na__WalkMode__CameraPitch -= Na__WalkMode__InputPitchDelta;

        Na__WalkMode__CameraPitch = Math.max(
            -Na__WalkMode__PITCH_CLAMP_RAD,
            Math.min(Na__WalkMode__PITCH_CLAMP_RAD, Na__WalkMode__CameraPitch)
        );

        Na__WalkMode__InputYawDelta   = 0;
        Na__WalkMode__InputPitchDelta = 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | Update Camera Position and Rotation from Capsule State
    // ------------------------------------------------------------
    function Na__WalkMode__UpdateCameraFromCapsule() {
        if (!Na__WalkMode__Camera) return;

        Na__WalkMode__Camera.position.set(
            Na__WalkMode__CapsulePosition.x,
            Na__WalkMode__CapsulePosition.y + Na__WalkMode__Units__EyeHeight,
            Na__WalkMode__CapsulePosition.z
        );

        const euler = new THREE.Euler(Na__WalkMode__CameraPitch, Na__WalkMode__CameraYaw, 0, 'YXZ');
        Na__WalkMode__Camera.quaternion.setFromEuler(euler);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Movement Processing
// -----------------------------------------------------------------------------

    // FUNCTION | Process Movement Input and Apply Physics
    // ------------------------------------------------------------
    function Na__WalkMode__ProcessMovement(deltaSec) {
        if (Na__WalkMode__InputForward === 0 && Na__WalkMode__InputStrafe === 0) return;

        const forward = new THREE.Vector3(0, 0, -1);
        forward.applyAxisAngle(new THREE.Vector3(0, 1, 0), Na__WalkMode__CameraYaw);

        const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

        let speed = Na__WalkMode__Units__MovementSpeedPerSec;
        if (Na__WalkMode__InputSprint) {
            speed *= Na__WalkMode__Config__SprintMultiplier;
        }

        const moveVector = new THREE.Vector3();
        moveVector.add(forward.clone().multiplyScalar(Na__WalkMode__InputForward * speed * deltaSec));
        moveVector.add(right.clone().multiplyScalar(Na__WalkMode__InputStrafe * speed * deltaSec));

        if (moveVector.length() > 0) {
            const previousPosition = Na__WalkMode__CapsulePosition.clone();

            const proposedPosition = new THREE.Vector3(
                Na__WalkMode__CapsulePosition.x + moveVector.x,
                Na__WalkMode__CapsulePosition.y,
                Na__WalkMode__CapsulePosition.z + moveVector.z
            );

            const resolvedPosition = Na__WalkMode__ResolveHorizontalCollisions(proposedPosition, previousPosition);

            Na__WalkMode__CapsulePosition.x = resolvedPosition.x;
            Na__WalkMode__CapsulePosition.y = resolvedPosition.y;
            Na__WalkMode__CapsulePosition.z = resolvedPosition.z;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Activate / Deactivate Walk Mode
// -----------------------------------------------------------------------------

    // FUNCTION | Activate Walk Mode (Switch from Orbit to Walk)
    // ------------------------------------------------------------
    function Na__WalkMode__Activate(orbitControls) {
        if (!Na__WalkMode__Initialized) {
            console.warn('[WalkMode] Cannot activate: system not initialized');
            return false;
        }
        if (Na__WalkMode__Active) {
            console.warn('[WalkMode] Already active');
            return false;
        }

        Na__WalkMode__SavedOrbitState.cameraPosition.copy(Na__WalkMode__Camera.position);
        Na__WalkMode__SavedOrbitState.cameraQuaternion.copy(Na__WalkMode__Camera.quaternion);
        Na__WalkMode__SavedOrbitState.cameraFov = Na__WalkMode__Camera.fov;
        if (orbitControls && orbitControls.target) {
            Na__WalkMode__SavedOrbitState.orbitTarget.copy(orbitControls.target);
        }

        if (orbitControls) {
            orbitControls.enabled = false;
        }

        Na__WalkMode__Camera.fov = Na__WalkMode__Config__HorizontalFovDeg;
        Na__WalkMode__Camera.updateProjectionMatrix();
        Na__WalkMode__NotifyFovChanged();

        Na__WalkMode__CapsulePosition.set(
            Na__WalkMode__Camera.position.x,
            Na__WalkMode__Camera.position.y - Na__WalkMode__Units__EyeHeight,
            Na__WalkMode__Camera.position.z
        );

        const groundY = Na__WalkMode__DetectGroundHeight(
            Na__WalkMode__CapsulePosition.x,
            Na__WalkMode__CapsulePosition.z,
            Na__WalkMode__CapsulePosition.y,
            true
        );

        if (groundY !== null) {
            Na__WalkMode__CapsulePosition.y = groundY;
        }

        const euler = new THREE.Euler().setFromQuaternion(Na__WalkMode__Camera.quaternion, 'YXZ');
        Na__WalkMode__CameraYaw   = euler.y;
        Na__WalkMode__CameraPitch = Math.max(
            -Na__WalkMode__PITCH_CLAMP_RAD,
            Math.min(Na__WalkMode__PITCH_CLAMP_RAD, euler.x)
        );

        Na__WalkMode__VelocityY  = 0;
        Na__WalkMode__IsGrounded = (groundY !== null);

        Na__WalkMode__InputForward    = 0;
        Na__WalkMode__InputStrafe     = 0;
        Na__WalkMode__InputSprint     = false;
        Na__WalkMode__InputYawDelta   = 0;
        Na__WalkMode__InputPitchDelta = 0;

        Na__WalkMode__UpdateCameraFromCapsule();

        Na__WalkMode__Active = true;
        console.log('[WalkMode] Walk mode activated');
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Deactivate Walk Mode (Switch Back to Orbit)
    // ------------------------------------------------------------
    function Na__WalkMode__Deactivate(orbitControls, overrideCameraPosition, overrideFovDeg, overrideTarget) {
        if (!Na__WalkMode__Active) return false;

        const restorePos = (overrideCameraPosition && overrideCameraPosition.isVector3)
            ? overrideCameraPosition
            : Na__WalkMode__SavedOrbitState.cameraPosition;

        const restoreFov = (Number.isFinite(overrideFovDeg) && overrideFovDeg > 0)
            ? overrideFovDeg
            : Na__WalkMode__SavedOrbitState.cameraFov;

        const restoreTarget = (overrideTarget && overrideTarget.isVector3)
            ? overrideTarget
            : Na__WalkMode__SavedOrbitState.orbitTarget;

        Na__WalkMode__Camera.position.copy(restorePos);
        if (!orbitControls && !overrideTarget) {
            Na__WalkMode__Camera.quaternion.copy(Na__WalkMode__SavedOrbitState.cameraQuaternion);
        }
        Na__WalkMode__Camera.fov = restoreFov;
        Na__WalkMode__Camera.updateProjectionMatrix();
        Na__WalkMode__NotifyFovChanged();

        if (orbitControls) {
            if (orbitControls.target) {
                orbitControls.target.copy(restoreTarget);
            }
            orbitControls.enabled = true;
            orbitControls.update();
        }

        Na__WalkMode__InputForward    = 0;
        Na__WalkMode__InputStrafe     = 0;
        Na__WalkMode__InputSprint     = false;
        Na__WalkMode__InputYawDelta   = 0;
        Na__WalkMode__InputPitchDelta = 0;
        Na__WalkMode__VelocityY       = 0;

        Na__WalkMode__Active = false;
        console.log('[WalkMode] Walk mode deactivated, orbit restored');
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Deactivate Walk Mode In Place (For Walk-to-Fly Handoff)
    // ------------------------------------------------------------
    function Na__WalkMode__DeactivateInPlace() {
        if (!Na__WalkMode__Active) return null;

        const savedCopy = Na__WalkMode__GetSavedOrbitState();

        Na__WalkMode__InputForward    = 0;
        Na__WalkMode__InputStrafe     = 0;
        Na__WalkMode__InputSprint     = false;
        Na__WalkMode__InputYawDelta   = 0;
        Na__WalkMode__InputPitchDelta = 0;
        Na__WalkMode__VelocityY       = 0;

        Na__WalkMode__Active = false;
        return savedCopy;
    }
    // ------------------------------------------------------------


    // FUNCTION | Override Saved Orbit State (Inherited Across Walk/Fly Handoffs)
    // ------------------------------------------------------------
    function Na__WalkMode__SetSavedOrbitState(savedState) {
        if (!savedState) return;
        if (savedState.cameraPosition && savedState.cameraPosition.isVector3) {
            Na__WalkMode__SavedOrbitState.cameraPosition.copy(savedState.cameraPosition);
        }
        if (savedState.cameraQuaternion && savedState.cameraQuaternion.isQuaternion) {
            Na__WalkMode__SavedOrbitState.cameraQuaternion.copy(savedState.cameraQuaternion);
        }
        if (Number.isFinite(savedState.cameraFov) && savedState.cameraFov > 0) {
            Na__WalkMode__SavedOrbitState.cameraFov = savedState.cameraFov;
        }
        if (savedState.orbitTarget && savedState.orbitTarget.isVector3) {
            Na__WalkMode__SavedOrbitState.orbitTarget.copy(savedState.orbitTarget);
        }
        Na__WalkMode__SavedOrbitState.focalPoint = (savedState.focalPoint && savedState.focalPoint.isVector3)
            ? savedState.focalPoint.clone()
            : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Re-Seat Walk Mode on Wherever the Camera Now Is
    // ------------------------------------------------------------
    function Na__WalkMode__SyncFromCamera(options = {}) {
        if (!Na__WalkMode__Active || !Na__WalkMode__Camera) return false;

        if (Number.isFinite(options.fovDeg) && options.fovDeg > 0) {
            Na__WalkMode__Camera.fov = options.fovDeg;
            Na__WalkMode__Camera.updateProjectionMatrix();
            Na__WalkMode__NotifyFovChanged();
        }

        Na__WalkMode__CapsulePosition.set(
            Na__WalkMode__Camera.position.x,
            Na__WalkMode__Camera.position.y - Na__WalkMode__Units__EyeHeight,
            Na__WalkMode__Camera.position.z
        );

        if (options.keepEyeHeight !== true) {
            const probeFootY = Number.isFinite(options.probeFootY)
                ? options.probeFootY
                : Na__WalkMode__CapsulePosition.y;
            const groundY = Na__WalkMode__DetectGroundHeight(
                Na__WalkMode__CapsulePosition.x,
                Na__WalkMode__CapsulePosition.z,
                probeFootY,
                true
            );

            if (groundY !== null) {
                Na__WalkMode__CapsulePosition.y = groundY;
                Na__WalkMode__IsGrounded = true;
            }
        }

        const euler = new THREE.Euler().setFromQuaternion(Na__WalkMode__Camera.quaternion, 'YXZ');
        Na__WalkMode__CameraYaw   = euler.y;
        Na__WalkMode__CameraPitch = Math.max(
            -Na__WalkMode__PITCH_CLAMP_RAD,
            Math.min(Na__WalkMode__PITCH_CLAMP_RAD, euler.x)
        );

        Na__WalkMode__VelocityY       = 0;
        Na__WalkMode__InputYawDelta   = 0;
        Na__WalkMode__InputPitchDelta = 0;

        Na__WalkMode__UpdateCameraFromCapsule();
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Per-Frame Update
// -----------------------------------------------------------------------------

    // FUNCTION | Update Walk Mode System (Called Every Frame)
    // ------------------------------------------------------------
    function Na__WalkMode__Update(deltaMs) {
        if (!Na__WalkMode__Initialized || !Na__WalkMode__Active) return;

        const deltaSec = Math.min(deltaMs / 1000, 0.1);

        Na__WalkMode__ApplyCameraLook();
        Na__WalkMode__ProcessMovement(deltaSec);
        Na__WalkMode__ApplyGravity(deltaSec);
        Na__WalkMode__UpdateCameraFromCapsule();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Input Setters (Called by Desktop/Touch Control Modules)
// -----------------------------------------------------------------------------

    // FUNCTION | Set Movement Input Values
    // ------------------------------------------------------------
    function Na__WalkMode__SetMovementInput(forward, strafe, sprint) {
        Na__WalkMode__InputForward = forward;
        Na__WalkMode__InputStrafe  = strafe;
        Na__WalkMode__InputSprint  = sprint;
    }
    // ------------------------------------------------------------


    // FUNCTION | Accumulate Look Input Deltas
    // ------------------------------------------------------------
    function Na__WalkMode__AccumulateLookInput(yawDelta, pitchDelta) {
        Na__WalkMode__InputYawDelta   += yawDelta;
        Na__WalkMode__InputPitchDelta += pitchDelta;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Getters
// -----------------------------------------------------------------------------

    // FUNCTION | Check If Walk Mode Is Active
    // ------------------------------------------------------------
    function Na__WalkMode__IsActive() {
        return Na__WalkMode__Active;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Current Capsule World Position
    // ------------------------------------------------------------
    function Na__WalkMode__GetCapsulePosition() {
        return Na__WalkMode__CapsulePosition.clone();
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Fallback Origin Ground Datum (Three.js Units)
    // ------------------------------------------------------------
    function Na__WalkMode__GetFallbackGroundY() {
        return Na__WalkMode__FallbackGroundY;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Walk Mode Config Values (for downstream modules)
    // ------------------------------------------------------------
    function Na__WalkMode__GetConfig() {
        return {
            eyeHeightMm              : Na__WalkMode__Config__EyeHeightMm,
            capsuleHeightMm          : Na__WalkMode__Config__CapsuleHeightMm,
            capsuleRadiusMm          : Na__WalkMode__Config__CapsuleRadiusMm,
            horizontalFovDeg         : Na__WalkMode__Config__HorizontalFovDeg,
            movementSpeedMmPerSec    : Na__WalkMode__Config__MovementSpeedMmPerSec,
            sprintMultiplier         : Na__WalkMode__Config__SprintMultiplier,
            maxStepHeightMm          : Na__WalkMode__Config__MaxStepHeightMm,
            mouseSensitivity         : Na__WalkMode__Config__MouseSensitivity,
            doorProximityThresholdMm : Na__WalkMode__Config__DoorProximityThresholdMm,
            entryForwardNudgeMm      : Na__WalkMode__Config__EntryForwardNudgeMm
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Saved Pre-Walk Orbit State (Read-Only Copy)
    // ------------------------------------------------------------
    function Na__WalkMode__GetSavedOrbitState() {
        if (!Na__WalkMode__Active && !Na__WalkMode__SavedOrbitState.orbitTarget) return null;
        return {
            cameraPosition   : Na__WalkMode__SavedOrbitState.cameraPosition.clone(),
            cameraQuaternion : Na__WalkMode__SavedOrbitState.cameraQuaternion.clone(),
            cameraFov        : Na__WalkMode__SavedOrbitState.cameraFov,
            orbitTarget      : Na__WalkMode__SavedOrbitState.orbitTarget.clone(),
            focalPoint       : Na__WalkMode__SavedOrbitState.focalPoint ? Na__WalkMode__SavedOrbitState.focalPoint.clone() : null
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Clamp Entry Pitch After Orbit-to-Walk Transition
    // ------------------------------------------------------------
    function Na__WalkMode__ClampEntryPitch(maxPitchRad) {
        if (!Number.isFinite(maxPitchRad)) return;
        Na__WalkMode__CameraPitch = Math.max(
            -Math.abs(maxPitchRad),
            Math.min(Math.abs(maxPitchRad), Na__WalkMode__CameraPitch)
        );
        Na__WalkMode__UpdateCameraFromCapsule();
    }
    // ------------------------------------------------------------


    // FUNCTION | Nudge Capsule Forward After Entry (Wall-Clamped)
    // ------------------------------------------------------------
    function Na__WalkMode__NudgeCapsuleForward(distanceUnits) {
        if (!Number.isFinite(distanceUnits) || distanceUnits <= 0) return;

        const forwardX = -Math.sin(Na__WalkMode__CameraYaw);
        const forwardZ = -Math.cos(Na__WalkMode__CameraYaw);

        const prevPos = Na__WalkMode__CapsulePosition.clone();
        const proposedPos = new THREE.Vector3(
            prevPos.x + (forwardX * distanceUnits),
            prevPos.y,
            prevPos.z + (forwardZ * distanceUnits)
        );

        const resolvedPos = Na__WalkMode__ResolveHorizontalCollisions(proposedPos, prevPos);
        Na__WalkMode__CapsulePosition.copy(resolvedPos);

        const groundY = Na__WalkMode__DetectGroundHeight(
            Na__WalkMode__CapsulePosition.x,
            Na__WalkMode__CapsulePosition.z,
            Na__WalkMode__CapsulePosition.y,
            true
        );
        if (groundY !== null) {
            Na__WalkMode__CapsulePosition.y = groundY;
            Na__WalkMode__IsGrounded = true;
        }

        Na__WalkMode__UpdateCameraFromCapsule();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Walk Mode System Public API
    // ------------------------------------------------------------
    export {
        Na__WalkMode__Initialize,
        Na__WalkMode__SetCollisionMeshes,
        Na__WalkMode__Activate,
        Na__WalkMode__Deactivate,
        Na__WalkMode__DeactivateInPlace,
        Na__WalkMode__SetSavedOrbitState,
        Na__WalkMode__SyncFromCamera,
        Na__WalkMode__Update,
        Na__WalkMode__IsActive,
        Na__WalkMode__GetCapsulePosition,
        Na__WalkMode__GetFallbackGroundY,
        Na__WalkMode__GetSavedOrbitState,
        Na__WalkMode__ClampEntryPitch,
        Na__WalkMode__NudgeCapsuleForward,
        Na__WalkMode__GetConfig,
        Na__WalkMode__SetMovementInput,
        Na__WalkMode__AccumulateLookInput
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
