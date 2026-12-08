// =============================================================================
// VALEVISION DETAIL LIBRARY - MULTI-AXIS KINEMATICS, STAYS & FASTENER LINKAGES
// =============================================================================
//
// FILE       : Na__DetailLibrary__Kinematics__.js
// NAMESPACE  : Na__DlKinematics
// MODULE     : DetailKinematics - The Viewer's Host Adapter Over the SSOT Rig
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Bind the mounted detail to a kinematics rig from the SSOT shared
//              runtime (casement hinges, Roof Vent ETR Chain Actuator & Manual
//              Brass Screwjack linkages, Peg & Sliding Stays, Fasteners and
//              Night-Vent, Exploded Assembly), and own what is the viewer's:
//              the canvas pointer events, the raycast pick (clipping and the
//              outliner's eye), the hover prompt chip, pick only, suspended
//              and client mode, and the engine's frame loop
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.16 (the SSOT shared runtime)
// - The joints, mechanisms, solvers, choreography and explode moved to the
//   SSOT shared runtime (Na__DetailLibrary__SsotRuntime__KinematicsRig__.js),
//   which the Lantern Designer and any other host now share. Each mounted
//   detail gets its own rig (Na__DlSsot__CreateKinematicsRig), built from the
//   scene context's built result; BindScene disposes the last one.
// - The rig solves in the detail's Root frame, so it works under any parent
//   transform. The viewer's one engine frame callback steps the current rig;
//   after each pose the rig calls back to invalidate the profile-lines cache,
//   ask for a frame and report the snapshot (onPoseChange), in the old order.
// - Every export keeps its name and arguments. The hover chip is the
//   runtime's (Na__DlSsot__CreateHoverPrompt on #naDlHoverPrompt), styled by
//   the viewer's own stylesheet as before.
//
// 08-Dec-2026 - Detail Library v0.7.12 (the Assembly Outliner window)
// - Pick only: while the Assembly Outliner is open a click on a part selects
//   it and never runs its open or shut action, and the hover chip names the
//   part instead of offering the action. Adam, 08-Dec-2026: "when menu is
//   open animations stop otherwise yiy cant selkect items".
// - Na__DlKinematics__StopAnimations freezes every joint, cue and explode
//   tween where it stands; Na__DlKinematics__SetPickOnly calls it on opening.
// - A pick skips a part hidden by a hidden parent (the outliner hides a part
//   by its unit group), and Na__DlKinematics__PickNodeAtClient lends the pick
//   to the outliner's right-click menu on the 3D stage.
// - Na__DlKinematics__HidePrompt is exported so that menu can clear the hover
//   chip, which otherwise showed behind the menu's title.
//
// =============================================================================

import * as THREE from 'three';
import {
    Na__DlSsot__ANIM_SPEED_SCALE,
    Na__DlSsot__CreateKinematicsRig
} from '../80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__KinematicsRig__.js';
import { Na__DlSsot__CreateHoverPrompt } from '../80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__HoverPrompt__.js';
import { Na__DlEngine__State, Na__DlEngine__RequestRender } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';


// -----------------------------------------------------------------------------
// REGION | Module State & Reusable Pick Objects
// -----------------------------------------------------------------------------

    const Na__DlKinematics__Raycaster        = new THREE.Raycaster();
    const Na__DlKinematics__Pointer          = new THREE.Vector2();
    const Na__DlKinematics__ANIM_SPEED_SCALE = Na__DlSsot__ANIM_SPEED_SCALE;   // <-- Rev 04 Item 8: global 75% animation speed (one value, the runtime's)

    const Na__DlKinematics__State = {
        sceneCtx       : null,
        rig            : null,                                                  // <-- The mounted detail's rig (SSOT shared runtime)
        suspended      : false,                                                 // <-- Suspended while Measure tool is active
        pickOnly       : false,                                                 // <-- The Assembly Outliner is open: a click selects, never opens or shuts
        pointerDownPos : null,
        prompt         : null,                                                  // <-- The runtime's hover chip on #naDlHoverPrompt
        onPoseChange   : null,
        onPartClick    : null
    };

    const Na__DlKinematics__EMPTY_SNAPSHOT = { joints : [], mechanisms : [], explodeEnabled : false, explodeFactor : 0 };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Viewer as a Host of the Rig
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Rig's Host Hooks (Profile Lines, Render, Pose Report)
    // ------------------------------------------------------------
    function Na__DlKinematics__RigHost() {
        return {
            OnPoseApplied : () => {
                if (Na__DlEngine__State.pipeline && Na__DlEngine__State.pipeline.invalidateProfileLinesCache) {
                    Na__DlEngine__State.pipeline.invalidateProfileLinesCache();
                }
            },
            RequestRender : () => Na__DlEngine__RequestRender(),
            OnPoseChange  : (snapshot) => {
                if (typeof Na__DlKinematics__State.onPoseChange === 'function') {
                    Na__DlKinematics__State.onPoseChange(snapshot);
                }
            }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show / Hide Floating Hover Prompt Chip
    // ------------------------------------------------------------
    function Na__DlKinematics__ShowPrompt(x, y, text) {
        if (Na__DlKinematics__State.prompt) Na__DlKinematics__State.prompt.Show(x, y, text);
    }

    function Na__DlKinematics__HidePrompt() {
        if (Na__DlKinematics__State.prompt) Na__DlKinematics__State.prompt.Hide();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Engine Loop, Pointer Events & Picking
// -----------------------------------------------------------------------------

    // FUNCTION | Bind Kinematics System Once to Engine Loop & Canvas Pointer Events
    // ------------------------------------------------------------
    function Na__DlKinematics__Initialize(canvasEl, options) {
        const opts = options || {};
        Na__DlKinematics__State.onPoseChange = opts.onPoseChange || null;
        Na__DlKinematics__State.onPartClick  = opts.onPartClick || null;
        Na__DlKinematics__State.prompt       = Na__DlSsot__CreateHoverPrompt(document.body, { id : 'naDlHoverPrompt' });

        Na__DlEngine__State.frameCallbacks.add((dtMs) => {
            const rig = Na__DlKinematics__State.rig;
            return rig ? rig.Step(dtMs) : false;                                // <-- The rig caps each step at 24 ms, like ValeVision 3D v1.11.0
        });

        canvasEl.addEventListener('pointermove', (ev) => {
            const rig = Na__DlKinematics__State.rig;
            if (Na__DlKinematics__State.suspended || !Na__DlKinematics__State.sceneCtx || !rig) {
                Na__DlKinematics__HidePrompt();
                return;
            }
            const hit    = Na__DlKinematics__PickAtClient(ev.clientX, ev.clientY);
            if (Na__DlKinematics__State.pickOnly) {                             // <-- Outliner open: name the part, offer no action
                canvasEl.style.cursor = hit ? 'pointer' : 'grab';
                if (hit && hit.nodeEntry) Na__DlKinematics__ShowPrompt(ev.clientX, ev.clientY, hit.nodeEntry.label || hit.nodeEntry.uid);
                else Na__DlKinematics__HidePrompt();
                return;
            }
            const action = hit ? rig.ResolveTargetForNode(hit.nodeEntry) : null;

            if (action && rig.HoverPromptsEnabled()) {
                canvasEl.style.cursor = 'pointer';
                Na__DlKinematics__ShowPrompt(ev.clientX, ev.clientY, action.prompt);
            } else {
                canvasEl.style.cursor = hit ? 'pointer' : 'grab';
                Na__DlKinematics__HidePrompt();
            }
        });

        canvasEl.addEventListener('pointerleave', () => {
            Na__DlKinematics__HidePrompt();
        });

        canvasEl.addEventListener('pointerdown', (ev) => {
            if (ev.button !== 0) return;
            Na__DlKinematics__State.pointerDownPos = { x : ev.clientX, y : ev.clientY, time : performance.now() };
        });

        canvasEl.addEventListener('pointerup', (ev) => {
            if (ev.button !== 0 || Na__DlKinematics__State.suspended) return;
            const down = Na__DlKinematics__State.pointerDownPos;
            Na__DlKinematics__State.pointerDownPos = null;
            if (!down) return;

            const distPx = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
            if (distPx > 5 || (performance.now() - down.time) > 650) return;    // <-- Orbit drag, not a click

            const hit = Na__DlKinematics__PickAtClient(ev.clientX, ev.clientY);
            if (!hit) {
                if (typeof Na__DlKinematics__State.onPartClick === 'function') {
                    Na__DlKinematics__State.onPartClick(null);
                }
                return;
            }

            const isClientMode = document.documentElement.classList.contains('na-client-mode');
            if (Na__DlKinematics__State.pickOnly && !isClientMode) {            // <-- Outliner open: select only
                if (typeof Na__DlKinematics__State.onPartClick === 'function') {
                    Na__DlKinematics__State.onPartClick(hit.nodeEntry);
                }
                return;
            }

            const rig    = Na__DlKinematics__State.rig;
            const action = rig ? rig.ResolveTargetForNode(hit.nodeEntry) : null;

            if (action && (!isClientMode || action.clientInteractive !== false)) {
                rig.ExecuteAction(action);
            }
            if (!isClientMode && typeof Na__DlKinematics__State.onPartClick === 'function') {
                Na__DlKinematics__State.onPartClick(hit.nodeEntry);
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Raycast Visible Mesh Nodes at Client Coordinates
    // ------------------------------------------------------------
    function Na__DlKinematics__PickAtClient(clientX, clientY) {
        const ctx    = Na__DlKinematics__State.sceneCtx;
        const canvas = Na__DlEngine__State.canvas;
        if (!ctx || !canvas || !ctx.meshNodes || !ctx.meshNodes.length) return null;

        const rect = canvas.getBoundingClientRect();
        Na__DlKinematics__Pointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        Na__DlKinematics__Pointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

        Na__DlKinematics__Raycaster.setFromCamera(Na__DlKinematics__Pointer, Na__DlEngine__State.camera);
        Na__DlKinematics__Raycaster.layers.enable(0);
        Na__DlKinematics__Raycaster.layers.enable(1);

        const hits       = Na__DlKinematics__Raycaster.intersectObjects(ctx.meshNodes, false);
        const clipPlanes = Na__DlEngine__State.renderer ? Na__DlEngine__State.renderer.clippingPlanes : [];

        for (let i = 0; i < hits.length; i++) {
            const h = hits[i];
            if (!Na__DlKinematics__IsShown(h.object)) continue;                 // <-- Its own flag, or a hidden parent (the outliner's eye)
            if (clipPlanes && clipPlanes.length > 0) {
                const clipped = clipPlanes.some((pl) => pl.distanceToPoint(h.point) < -1e-4);
                if (clipped) continue;
            }
            if (h.object.userData && h.object.userData.na_detailNode) {
                return { hit : h, nodeEntry : h.object.userData.na_detailNode };
            }
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is an Object Drawn? (It and Every Parent Visible)
    // ------------------------------------------------------------
    function Na__DlKinematics__IsShown(obj) {
        let cur = obj;
        while (cur) {
            if (cur.visible === false) return false;
            cur = cur.parent;
        }
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Part Under a Point of the Screen, or Null (the Outliner's Right-Click)
    // ------------------------------------------------------------
    function Na__DlKinematics__PickNodeAtClient(clientX, clientY) {
        const hit = Na__DlKinematics__PickAtClient(clientX, clientY);
        return hit ? hit.nodeEntry : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene Binding & the Rig's Actions (Same Names and Arguments as Before)
// -----------------------------------------------------------------------------

    // FUNCTION | Bind New Hydrated Detail Scene Context (a New Rig per Mounted Detail)
    // ------------------------------------------------------------
    function Na__DlKinematics__BindScene(sceneCtx) {
        if (Na__DlKinematics__State.rig) {
            Na__DlKinematics__State.rig.Dispose();                              // <-- Drops its cues; the engine loop stops stepping it
            Na__DlKinematics__State.rig = null;
        }
        Na__DlKinematics__State.sceneCtx = sceneCtx || null;
        if (sceneCtx && sceneCtx.built) {
            Na__DlKinematics__State.rig = Na__DlSsot__CreateKinematicsRig(sceneCtx.built, Na__DlKinematics__RigHost());
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Animate One Joint to a Value (Optionally After a Delay)
    // ------------------------------------------------------------
    function Na__DlKinematics__AnimateJointTo(jointId, targetVal, durationMs, delayMs, preScaled) {
        const rig = Na__DlKinematics__State.rig;
        if (rig) rig.AnimateJointTo(jointId, targetVal, durationMs, delayMs, preScaled);
    }
    // ------------------------------------------------------------


    // FUNCTION | Smoothly Toggle Casement or Virtual Joint Open / Shut
    // ------------------------------------------------------------
    function Na__DlKinematics__ToggleJoint(jointId) {
        const rig = Na__DlKinematics__State.rig;
        if (rig) rig.ToggleJoint(jointId);
    }
    // ------------------------------------------------------------


    // FUNCTION | Choreograph a Casement to an Angle (Fastener, Stays and Vent Openers Follow)
    // ------------------------------------------------------------
    function Na__DlKinematics__ChoreographCasementTo(jointId, targetDeg, durationMs) {
        const rig = Na__DlKinematics__State.rig;
        if (rig) rig.ChoreographCasementTo(jointId, targetDeg, durationMs);
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle Fastener Handle (Unlatch 90 deg <-> Latch 0 deg, Closing Window First If Open)
    // ------------------------------------------------------------
    function Na__DlKinematics__ToggleFastenerLatch(mechId) {
        const rig = Na__DlKinematics__State.rig;
        if (rig) rig.ToggleFastenerLatch(mechId);
    }
    // ------------------------------------------------------------


    // FUNCTION | Engage or Release Night-Vent Trickle Position (Slot 2 on Wedge Keep)
    // ------------------------------------------------------------
    function Na__DlKinematics__TriggerNightVent() {
        const rig = Na__DlKinematics__State.rig;
        return rig ? rig.TriggerNightVent() : false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Cycle or Jump Directly to a Peg Stay Notch
    // ------------------------------------------------------------
    function Na__DlKinematics__StepPegHole(pegStopIndex, mechId) {
        const rig = Na__DlKinematics__State.rig;
        if (rig) rig.StepPegHole(pegStopIndex, mechId);
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Exact Joint Angle/Position Immediately (Slider, Scene Pose, or MCP)
    // ------------------------------------------------------------
    function Na__DlKinematics__SetJointValue(jointId, valueDeg) {
        const rig = Na__DlKinematics__State.rig;
        if (rig) rig.SetJointValue(jointId, valueDeg);
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Exploded View Factor Immediately (0.0 .. 1.0)
    // ------------------------------------------------------------
    function Na__DlKinematics__SetExplodeFactor(factor) {
        const rig = Na__DlKinematics__State.rig;
        if (rig) rig.SetExplodeFactor(factor);
    }
    // ------------------------------------------------------------


    // FUNCTION | Smoothly Animate Joints & Explode Factor Toward a Saved Scene Pose
    // ------------------------------------------------------------
    function Na__DlKinematics__TransitionToScenePose(jointPoses, targetExplode, durationMs) {
        const rig = Na__DlKinematics__State.rig;
        if (rig) rig.TransitionToScenePose(jointPoses, targetExplode, durationMs);
    }
    // ------------------------------------------------------------


    // FUNCTION | Suspend Pointer Picking While Another Tool (e.g. 3D Measure) Owns Clicks
    // ------------------------------------------------------------
    function Na__DlKinematics__SetSuspended(isSuspended) {
        Na__DlKinematics__State.suspended = Boolean(isSuspended);
        if (isSuspended) Na__DlKinematics__HidePrompt();
    }
    // ------------------------------------------------------------


    // FUNCTION | Stop Every Moving Part Where It Stands
    // ------------------------------------------------------------
    // Pending cues are dropped, each tweening joint is held at its present
    // angle and the explode tween at its present factor, so nothing moves
    // under a pointer that is trying to pick a part.
    // ------------------------------------------------------------
    function Na__DlKinematics__StopAnimations() {
        const rig = Na__DlKinematics__State.rig;
        return rig ? rig.StopAnimations() : false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Pick Only: a Click Selects a Part, Never Opens or Shuts It (the Outliner Is Open)
    // ------------------------------------------------------------
    function Na__DlKinematics__SetPickOnly(isPickOnly) {
        const on = Boolean(isPickOnly);
        Na__DlKinematics__State.pickOnly = on;
        Na__DlKinematics__HidePrompt();
        if (on) Na__DlKinematics__StopAnimations();
    }
    // ------------------------------------------------------------


    // FUNCTION | Is Pick Only On?
    // ------------------------------------------------------------
    function Na__DlKinematics__IsPickOnly() {
        return Na__DlKinematics__State.pickOnly;
    }
    // ------------------------------------------------------------


    // FUNCTION | Snapshot Current Joint Angles, Hardware Mechanisms & Explode Factor
    // ------------------------------------------------------------
    function Na__DlKinematics__GetSnapshot() {
        const rig = Na__DlKinematics__State.rig;
        return rig ? rig.GetSnapshot() : JSON.parse(JSON.stringify(Na__DlKinematics__EMPTY_SNAPSHOT));
    }
    // ------------------------------------------------------------


    // FUNCTION | Solve One ETR Chain Actuator or Manual Screwjack Linkage at the Current Pose
    // ------------------------------------------------------------
    // Kept for callers of the old exports; ctx is no longer needed (the rig
    // holds its own scene). Both solve on the mounted detail's rig.
    // ------------------------------------------------------------
    function Na__DlKinematics__SolveEtrChainActuator(mech) {
        const rig = Na__DlKinematics__State.rig;
        if (rig && mech) rig.SolveMechanism(mech);
    }

    function Na__DlKinematics__SolveManualScrewjack(mech) {
        const rig = Na__DlKinematics__State.rig;
        if (rig && mech) rig.SolveMechanism(mech);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlKinematics__ANIM_SPEED_SCALE,
        Na__DlKinematics__Initialize,
        Na__DlKinematics__BindScene,
        Na__DlKinematics__AnimateJointTo,
        Na__DlKinematics__ToggleJoint,
        Na__DlKinematics__ChoreographCasementTo,
        Na__DlKinematics__ToggleFastenerLatch,
        Na__DlKinematics__TriggerNightVent,
        Na__DlKinematics__StepPegHole,
        Na__DlKinematics__SetJointValue,
        Na__DlKinematics__SetExplodeFactor,
        Na__DlKinematics__TransitionToScenePose,
        Na__DlKinematics__SetSuspended,
        Na__DlKinematics__StopAnimations,
        Na__DlKinematics__SetPickOnly,
        Na__DlKinematics__IsPickOnly,
        Na__DlKinematics__PickNodeAtClient,
        Na__DlKinematics__HidePrompt,
        Na__DlKinematics__GetSnapshot,
        Na__DlKinematics__SolveEtrChainActuator,
        Na__DlKinematics__SolveManualScrewjack
    };

// endregion -------------------------------------------------------------------
