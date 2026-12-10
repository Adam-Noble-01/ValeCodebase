// =============================================================================
// VALEVISION3D - WALK MODE PROXIMITY DOOR ANIMATION TRIGGER
// =============================================================================
//
// FILE       : 3dObjectInteraction__Animation__WalkMode__ProximityToOpenDoors__.js
// NAMESPACE  : ValeVision3D
// MODULE     : 3D Object Interactions - Door Animation (Proximity Trigger)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Trigger door open/close animations based on walk mode capsule proximity
// CREATED    : 23-Feb-2026
//
// DESCRIPTION:
// - When walk mode is active, doors automatically open as the player approaches.
// - Uses the same door registry and animation system as the click-to-open doors.
// - Checks distance between the Walk/Fly position and each door assembly.
// - Opens doors within ValeVision's configured proximity threshold.
// - Closes doors when the player moves beyond the proximity threshold.
// - ExteriorDoubleDoor pairs with no FIXED leaf open/close both leaves together.
// - Orbit-mode clicks remain independently coupled in ClickToOpenDoors.
// - A door a person has opened or shut in Walk or Fly (doorRecord.isManual, a
//   double-click or double-tap) is left exactly as they set it; every other door
//   keeps opening as you approach and shutting behind you.
// - Fixtures (cupboard doors and drawers, doorRecord.isFixture) are never
//   touched here: they open on a press only.
// - Per-scene ManualDoorsOnly mode (Na__DoorProximity__SetManualOnly) pauses
//   automatic proximity opening and closing in Walk and Fly for tight spaces
//   such as conservatories, while leaving manual double-click / double-tap
//   door control and Video Studio's HoldClosed state untouched.
// - Designed for fluid architectural walkthroughs with naturally opening doors.
//
// INTEGRATION:
// - Requires the click-to-open door system to be initialized first (door registry).
// - Call Na__DoorProximity__Initialize() after walk mode and door systems are ready.
// - Call Na__DoorProximity__Update() every frame in the render loop.
// - Enable/disable with Na__DoorProximity__SetEnabled() tied to walk mode state.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 10-Dec-2026 - Version 1.5.1 (ValeVision3D v2.99.32)
// - Roof vents (doorRecord.isRoofVent === true) are skipped alongside fixtures
//   in Update, CloseAutoOpenedDoors and CloseAllDoors so walking or flying
//   underneath a lantern roof or running Video Studio proximity never opens or
//   closes roof vents automatically.
//
// 09-Dec-2026 - Version 1.5.0 (ValeVision3D v2.99.31)
// - Added per-scene manual-doors-only state (Na__DoorProximity__SetManualOnly,
//   Na__DoorProximity__IsManualOnly, Na__DoorProximity__CloseAutoOpenedDoors),
//   separate from Video Studio's HoldClosed state. When active, Update returns
//   immediately so doors never auto-open or auto-close by proximity in Fly or
//   Walk mode, while manual double-click / double-tap presses continue to work.
//
// 01-Dec-2026 - Version 1.4.0 (ValeVision3D v2.99.23; from TrueVision3D 1.4.0, v2.190.11)
// - A fixture (doorRecord.isFixture: a cupboard door or a drawer, from
//   Element Assembly Studio Pro's Openable Fronts) is never opened or shut by
//   proximity: Adam, "Fixtures, however, have to be opened. Otherwise, if you
//   went into a room, all the doors would be flapping all over the place."
//   Only a press moves one.
//
// 30-Nov-2026 - Version 1.3.1 (ValeVision3D v2.99.19; from TrueVision3D 1.3.0, v2.190.6)
// - A door set by hand (doorRecord.isManual, from a double-click or double-tap in
//   Walk or Fly) is skipped: "I want this door open or closed" stays true as you
//   walk past it. Every toggle this module asks for names its source
//   ('proximity'), so the hint module can tell a door that opened by itself.
// - ValeVision: CloseAllDoors (the Video Studio landing) hands every door back
//   first (Na__DoorAnim__ClearAllManual) and names its source, 'video-studio'.
//
// 11-Sep-2026 - Version 1.3.0
// - Hold-closed state for Video Studio keyframes. SetHoldClosed makes every
//   door read as out of range, so open doors swing shut through the ordinary
//   close path and none open; HoldClosedAt does the same until the tracked
//   position moves away from a spot. CloseAllDoors swings every open door shut
//   now, whether or not proximity is enabled. Walk and Fly are unaffected
//   unless something asks for a hold.
//
// 10-Jul-2026 - Version 1.2.0
// - Added ExteriorDoubleDoor proximity handling. Distance is measured to each
//   panel's paired ROT marker. Unfixed two-leaf pairs open together; assemblies
//   containing a FIXED leaf retain nearest-eligible-leaf behaviour.
//
// 23-Feb-2026 - Version 1.0.0
// - Initial implementation of proximity-based door animation trigger.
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
    import {
        Na__DoorAnim__DoorRegistry,
        Na__DoorAnim__ToggleDoor,
        Na__DoorAnim__TogglePanel,
        Na__DoorAnim__ClearAllManual
    } from './3dObjectIInteraction__Animation__ClickToOpenDoors__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Configuration
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Door State References (Must Match Click-to-Open Module)
    // ------------------------------------------------------------
    const Na__DoorProximity__STATE_CLOSED                  = 'CLOSED';   // <-- Door is fully closed
    const Na__DoorProximity__STATE_OPEN                    = 'OPEN';     // <-- Door is fully open
    const Na__DoorProximity__STATE_OPENING                 = 'OPENING';  // <-- Door is animating open
    const Na__DoorProximity__STATE_CLOSING                 = 'CLOSING';  // <-- Door is animating closed
    const Na__DoorProximity__MOD_TYPE_FIXED                = 'FIXED';    // <-- Static panel
    const Na__DoorProximity__SOURCE                        = 'proximity'; // <-- Named on every toggle this module asks for
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State Variables
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Proximity System State
    // ------------------------------------------------------------
    let Na__DoorProximity__Enabled                         = false;      // <-- Proximity trigger enabled (tied to walk mode)
    let Na__DoorProximity__Initialized                     = false;      // <-- Module initialization flag
    let Na__DoorProximity__ThresholdUnits                  = 3.0;        // <-- Proximity threshold in Three.js units (default 3000mm)
    // ------------------------------------------------------------


    // MODULE VARIABLES | Hold-Closed State (Video Studio Keyframes)
    // ------------------------------------------------------------
    // While held, every door counts as out of range, so open doors swing shut
    // and none open however close the camera comes. An anchored hold lets go
    // by itself once the tracked position moves away from where it was placed.
    // ------------------------------------------------------------
    let Na__DoorProximity__HoldClosed                      = false;      // <-- Every door treated as out of range
    let Na__DoorProximity__HoldAnchor                      = null;       // <-- Vector3 an anchored hold was placed at, else null
    let Na__DoorProximity__HoldReleaseUnits                = 0;          // <-- Planar distance from the anchor that ends the hold
    // ------------------------------------------------------------


    // MODULE VARIABLES | Manual-Doors-Only State (Per-Scene Override)
    // ------------------------------------------------------------
    // Separate from Video Studio's HoldClosed so playback and export never
    // collide with interactive scene transitions. While true, proximity never
    // auto-opens or auto-closes doors in Walk or Fly; manual double-click and
    // double-tap presses still open and close doors normally.
    // ------------------------------------------------------------
    let Na__DoorProximity__ManualOnly                      = false;      // <-- Scene requires manual door presses in Walk / Fly
    // ------------------------------------------------------------


    // MODULE VARIABLES | Reusable Vectors (Avoid Per-Frame Allocation)
    // ------------------------------------------------------------
    const Na__DoorProximity__TempDoorWorldPos              = new THREE.Vector3();  // <-- Reusable door world position
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Proximity Door Trigger System
    // ------------------------------------------------------------
    function Na__DoorProximity__Initialize(proximityThresholdMm) {
        if (Number.isFinite(proximityThresholdMm) && proximityThresholdMm > 0) {
            Na__DoorProximity__ThresholdUnits = Na__Math__ConvertMmToUnits(proximityThresholdMm);
        }

        Na__DoorProximity__Initialized = true;
        console.log(`[DoorProximity] Proximity door trigger initialized (threshold: ${proximityThresholdMm}mm / ${Na__DoorProximity__ThresholdUnits.toFixed(3)} units)`);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Enable / Disable
// -----------------------------------------------------------------------------

    // FUNCTION | Set Proximity Trigger Enabled State
    // ------------------------------------------------------------
    function Na__DoorProximity__SetEnabled(enabled) {
        Na__DoorProximity__Enabled = enabled;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Per-Scene Manual-Doors-Only State
    // ------------------------------------------------------------
    // true: proximity skips every door so Walk and Fly require a manual press.
    // false: automatic proximity opening and closing resumes as normal.
    // ------------------------------------------------------------
    function Na__DoorProximity__SetManualOnly(manualOnly) {
        Na__DoorProximity__ManualOnly = (manualOnly === true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Read Per-Scene Manual-Doors-Only State
    // ------------------------------------------------------------
    function Na__DoorProximity__IsManualOnly() {
        return Na__DoorProximity__ManualOnly === true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Swing Shut Any Proximity-Opened Doors (Leave Manual Doors Alone)
    // ------------------------------------------------------------
    // Used when arriving at or switching on a manual-doors-only scene: doors
    // that were opened automatically by proximity on the previous scene swing
    // shut cleanly, while fixtures and doors a person pressed by hand stay
    // exactly as set. Never clears manual flags or touches Video Studio holds.
    // ------------------------------------------------------------
    function Na__DoorProximity__CloseAutoOpenedDoors() {
        if (!Na__DoorAnim__DoorRegistry || Na__DoorAnim__DoorRegistry.size === 0) return;

        Na__DoorAnim__DoorRegistry.forEach((doorRecord) => {
            if (doorRecord.isFixture === true || doorRecord.isRoofVent === true) return;   // <-- Press-only: fixtures and roof vents
            if (doorRecord.isManual === true) return;                            // <-- Manually pressed doors stay as set

            if (doorRecord.isIndependentPanels === true) {
                doorRecord.panels.forEach((panel) => {
                    if (panel.type === Na__DoorProximity__MOD_TYPE_FIXED) return;
                    Na__DoorProximity__ApplyPanelNearState(doorRecord, panel, false);
                });
                return;
            }

            if (doorRecord.state === Na__DoorProximity__STATE_OPEN
                || doorRecord.state === Na__DoorProximity__STATE_OPENING) {
                Na__DoorAnim__ToggleDoor(doorRecord, Na__DoorProximity__SOURCE);
            }
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Hold Doors Closed
// -----------------------------------------------------------------------------

    // FUNCTION | Hold Every Door Shut, or Hand Them Back to Proximity
    // ------------------------------------------------------------
    // true: from the next update, open doors swing shut and none open,
    // whatever the distance. false: proximity decides again. Replaces any
    // anchored hold. Video Studio sets this every frame from the keyframe the
    // clip is passing through.
    // ------------------------------------------------------------
    function Na__DoorProximity__SetHoldClosed(holdClosed) {
        Na__DoorProximity__HoldClosed = (holdClosed === true);
        Na__DoorProximity__HoldAnchor = null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hold Every Door Shut Until the Viewer Moves Away From a Spot
    // ------------------------------------------------------------
    // For landing on a Video Studio keyframe whose doors stay shut: walk and
    // fly keep their own proximity on, and this stops it opening the doors
    // round the keyframe until the tracked position (the fly camera or the
    // walk capsule) is more than releaseDistanceUnits away across the floor.
    // ------------------------------------------------------------
    function Na__DoorProximity__HoldClosedAt(anchorPositionUnits, releaseDistanceUnits) {
        if (!anchorPositionUnits) return;

        Na__DoorProximity__HoldClosed       = true;
        Na__DoorProximity__HoldAnchor       = anchorPositionUnits.clone();
        Na__DoorProximity__HoldReleaseUnits = (Number.isFinite(releaseDistanceUnits) && releaseDistanceUnits > 0)
            ? releaseDistanceUnits
            : 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | Swing Every Open Door Shut Now
    // ------------------------------------------------------------
    // Animated, and independent of the enabled flag, so it also works in orbit
    // where proximity is off and nothing else would ever close them.
    // ------------------------------------------------------------
    function Na__DoorProximity__CloseAllDoors() {
        if (!Na__DoorAnim__DoorRegistry || Na__DoorAnim__DoorRegistry.size === 0) return;
        Na__DoorAnim__ClearAllManual();                                          // <-- The keyframe decides: a door set by hand is handed back first

        Na__DoorAnim__DoorRegistry.forEach((doorRecord) => {
            if (doorRecord.isFixture === true || doorRecord.isRoofVent === true) return;   // <-- Press-only: fixtures and roof vents
            if (doorRecord.isIndependentPanels === true) {
                doorRecord.panels.forEach((panel) => {
                    if (panel.type === Na__DoorProximity__MOD_TYPE_FIXED) return;
                    Na__DoorProximity__ApplyPanelNearState(doorRecord, panel, false);   // <-- Closes an open or opening leaf
                });
                return;
            }

            if (doorRecord.state === Na__DoorProximity__STATE_OPEN
                || doorRecord.state === Na__DoorProximity__STATE_OPENING) {
                Na__DoorAnim__ToggleDoor(doorRecord, 'video-studio');
            }
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Per-Frame Proximity Check
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get Door Assembly World Position
    // ------------------------------------------------------------
    function Na__DoorProximity__GetDoorWorldPosition(doorRecord) {
        if (doorRecord.rotObjectMesh) {
            doorRecord.rotObjectMesh.getWorldPosition(Na__DoorProximity__TempDoorWorldPos);
            return Na__DoorProximity__TempDoorWorldPos;
        }

        if (doorRecord.adrObjectMesh) {
            doorRecord.adrObjectMesh.getWorldPosition(Na__DoorProximity__TempDoorWorldPos);
            return Na__DoorProximity__TempDoorWorldPos;
        }

        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve a Panel's ROT Marker World Position
    // ------------------------------------------------------------
    function Na__DoorProximity__GetPanelRotWorldPosition(panel) {
        const rotObject = panel && (panel.rotObjectMesh || panel.rotObjectLinework);
        if (!rotObject) return null;

        rotObject.getWorldPosition(Na__DoorProximity__TempDoorWorldPos);
        return Na__DoorProximity__TempDoorWorldPos;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Calculate Horizontal Distance in Scene Units
    // ------------------------------------------------------------
    function Na__DoorProximity__CalculatePlanarDistance(positionA, positionB) {
        const dx = positionA.x - positionB.x;
        const dz = positionA.z - positionB.z;
        return Math.sqrt(dx * dx + dz * dz);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Panel Can Use ROT Proximity
    // ------------------------------------------------------------
    function Na__DoorProximity__IsPanelEligible(panel) {
        if (!panel || panel.type === Na__DoorProximity__MOD_TYPE_FIXED) return false;
        return Boolean(panel.rotObjectMesh || panel.rotObjectLinework);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find Nearest Eligible Panel by ROT Position
    // ------------------------------------------------------------
    function Na__DoorProximity__FindNearestPanel(doorRecord, capsulePositionUnits) {
        let nearestPanel = null;
        let nearestDistance = Infinity;

        doorRecord.panels.forEach((panel) => {
            if (!Na__DoorProximity__IsPanelEligible(panel)) return;

            const panelWorldPos = Na__DoorProximity__GetPanelRotWorldPosition(panel);
            if (!panelWorldPos) return;

            const distance = Na__DoorProximity__CalculatePlanarDistance(
                capsulePositionUnits,
                panelWorldPos
            );
            if (distance < nearestDistance) {
                nearestPanel = panel;
                nearestDistance = distance;
            }
        });

        return { panel: nearestPanel, distance: nearestDistance };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Desired Independent Panel Proximity State
    // ------------------------------------------------------------
    function Na__DoorProximity__ApplyPanelNearState(doorRecord, panel, shouldBeNear) {
        panel.proximityIsNear = shouldBeNear;

        if (shouldBeNear) {
            if (panel.state === Na__DoorProximity__STATE_CLOSED
                || panel.state === Na__DoorProximity__STATE_CLOSING) {
                Na__DoorAnim__TogglePanel(doorRecord, panel, Na__DoorProximity__SOURCE);
            }
            return;
        }

        if (panel.state === Na__DoorProximity__STATE_OPEN
            || panel.state === Na__DoorProximity__STATE_OPENING) {
            Na__DoorAnim__TogglePanel(doorRecord, panel, Na__DoorProximity__SOURCE);
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Update Nearest-Leaf Proximity for an Independent Door
    // ------------------------------------------------------------
    function Na__DoorProximity__UpdateIndependentDoor(doorRecord, capsulePositionUnits, threshold) {
        const nearest = Na__DoorProximity__FindNearestPanel(doorRecord, capsulePositionUnits);
        const nearestIsInsideThreshold = nearest.panel && nearest.distance < threshold;

        doorRecord.panels.forEach((panel) => {
            if (!Na__DoorProximity__IsPanelEligible(panel)) return;
            const shouldBeNear = nearestIsInsideThreshold && panel === nearest.panel;
            Na__DoorProximity__ApplyPanelNearState(doorRecord, panel, shouldBeNear);
        });
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Check for an Unfixed Two-Leaf Door Pair
    // ------------------------------------------------------------
    function Na__DoorProximity__IsUnfixedPair(doorRecord) {
        return Array.isArray(doorRecord.panels)
            && doorRecord.panels.length === 2
            && doorRecord.panels.every((panel) => panel.type !== Na__DoorProximity__MOD_TYPE_FIXED);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Update Coupled Sensor State for an Unfixed Pair
    // ------------------------------------------------------------
    // Click/orbit interaction stays independent. Only Walk/Fly proximity sends
    // the same desired near-state to both leaves.
    function Na__DoorProximity__UpdateUnfixedPair(doorRecord, capsulePositionUnits, threshold) {
        const nearest = Na__DoorProximity__FindNearestPanel(doorRecord, capsulePositionUnits);
        const pairShouldBeNear = Boolean(nearest.panel && nearest.distance < threshold);

        doorRecord.panels.forEach((panel) => {
            Na__DoorProximity__ApplyPanelNearState(doorRecord, panel, pairShouldBeNear);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Update Proximity Check for All Doors (Called Every Frame)
    // ------------------------------------------------------------
    function Na__DoorProximity__Update(capsulePositionUnits) {
        if (!Na__DoorProximity__Initialized) return;
        if (!Na__DoorProximity__Enabled) return;
        if (Na__DoorProximity__ManualOnly) return;
        if (!capsulePositionUnits) return;
        if (!Na__DoorAnim__DoorRegistry || Na__DoorAnim__DoorRegistry.size === 0) return;

        // ANCHORED HOLD | Lets go once the tracked position leaves its spot
        if (Na__DoorProximity__HoldClosed && Na__DoorProximity__HoldAnchor
            && Na__DoorProximity__CalculatePlanarDistance(capsulePositionUnits, Na__DoorProximity__HoldAnchor)
               > Na__DoorProximity__HoldReleaseUnits) {
            Na__DoorProximity__HoldClosed = false;
            Na__DoorProximity__HoldAnchor = null;
        }

        // HELD | No distance is below -1, so every door reads as out of range:
        // open ones swing shut through the ordinary close path and none open
        const threshold = Na__DoorProximity__HoldClosed ? -1 : Na__DoorProximity__ThresholdUnits;

        Na__DoorAnim__DoorRegistry.forEach((doorRecord) => {
            if (doorRecord.isFixture === true || doorRecord.isRoofVent === true) return;   // <-- Press-only: fixtures and roof vents never open by proximity
            if (doorRecord.isManual === true) return;                         // <-- Set by hand in Walk or Fly: left exactly as it was set

            if (doorRecord.isIndependentPanels === true) {
                if (Na__DoorProximity__IsUnfixedPair(doorRecord)) {
                    Na__DoorProximity__UpdateUnfixedPair(
                        doorRecord,
                        capsulePositionUnits,
                        threshold
                    );
                } else {
                    Na__DoorProximity__UpdateIndependentDoor(
                        doorRecord,
                        capsulePositionUnits,
                        threshold
                    );
                }
                return;
            }

            const doorWorldPos = Na__DoorProximity__GetDoorWorldPosition(doorRecord);
            if (!doorWorldPos) return;

            const distance = Na__DoorProximity__CalculatePlanarDistance(
                capsulePositionUnits,
                doorWorldPos
            );

            if (distance < threshold) {
                if (doorRecord.state === Na__DoorProximity__STATE_CLOSED) {
                    Na__DoorAnim__ToggleDoor(doorRecord, Na__DoorProximity__SOURCE);
                } else if (doorRecord.state === Na__DoorProximity__STATE_CLOSING) {
                    Na__DoorAnim__ToggleDoor(doorRecord, Na__DoorProximity__SOURCE);
                }
            } else {
                if (doorRecord.state === Na__DoorProximity__STATE_OPEN) {
                    Na__DoorAnim__ToggleDoor(doorRecord, Na__DoorProximity__SOURCE);
                } else if (doorRecord.state === Na__DoorProximity__STATE_OPENING) {
                    Na__DoorAnim__ToggleDoor(doorRecord, Na__DoorProximity__SOURCE);
                }
            }
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Proximity Door Trigger Public API
    // ------------------------------------------------------------
    export {
        Na__DoorProximity__Initialize,
        Na__DoorProximity__SetEnabled,
        Na__DoorProximity__SetManualOnly,
        Na__DoorProximity__IsManualOnly,
        Na__DoorProximity__CloseAutoOpenedDoors,
        Na__DoorProximity__SetHoldClosed,
        Na__DoorProximity__HoldClosedAt,
        Na__DoorProximity__CloseAllDoors,
        Na__DoorProximity__Update
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
