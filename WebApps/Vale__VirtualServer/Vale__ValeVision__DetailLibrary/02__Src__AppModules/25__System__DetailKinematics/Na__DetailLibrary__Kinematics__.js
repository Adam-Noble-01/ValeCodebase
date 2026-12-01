// =============================================================================
// VALEVISION DETAIL LIBRARY - MULTI-AXIS KINEMATICS, HOVER PROMPT & EXPLODE
// =============================================================================
//
// FILE       : Na__DetailLibrary__Kinematics__.js
// NAMESPACE  : Na__DlKinematics
// MODULE     : DetailKinematics - Hinge Pivots, Linear Slides & Exploded View
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Drive Side-Hung, Top-Hung, Pitched-Vent, and Sliding detail
//              animations via both 3D click-to-toggle (with ValeVision 3D's
//              hover prompt chip) and precision degree/percentage UI sliders,
//              plus smooth Exploded Assembly separation
// CREATED    : 01-Dec-2026
//
// =============================================================================

import * as THREE from 'three';
import {
    Na__DlCoords__SuMmToThreeMetres,
    Na__DlCoords__SuAxisToThreeUnit
} from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import { Na__DlEngine__State, Na__DlEngine__RequestRender } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    const Na__DlKinematics__Raycaster = new THREE.Raycaster();
    const Na__DlKinematics__Pointer   = new THREE.Vector2();

    const Na__DlKinematics__State = {
        sceneCtx        : null,
        joints          : new Map(),                                            // <-- jointId -> runtime joint state
        explodeFactor   : 0.0,
        explodeEnabled  : false,
        hoverPromptsOn  : true,
        suspended       : false,                                                // <-- Suspended while Measure tool is active
        hoveredJointId  : null,
        pointerDownPos  : null,
        promptEl        : null,
        onPoseChange    : null,
        onPartClick     : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Joint & Explode Pose Application
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Cubic Ease-In-Out (0..1)
    // ------------------------------------------------------------
    function Na__DlKinematics__EaseInOut(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Recompute All Node Transforms From Current Joint Angles + Explode
    // ------------------------------------------------------------
    function Na__DlKinematics__ApplyAllTransforms() {
        const ctx = Na__DlKinematics__State.sceneCtx;
        if (!ctx || !ctx.nodeMap) return;

        const explode = Na__DlKinematics__State.explodeFactor;

        // 1. Reset every node to its base position + explode offset and base quaternion
        for (const entry of ctx.nodeMap.values()) {
            entry.object3d.position.copy(entry.basePos).addScaledVector(entry.explodeVecM, explode);
            entry.object3d.quaternion.copy(entry.baseQuat);
        }

        // 2. Apply active HingePivot or LinearSlide joints around exact world/parent pivot point
        for (const j of Na__DlKinematics__State.joints.values()) {
            const targetEntry = ctx.nodeMap.get(j.targetUid);
            if (!targetEntry) continue;

            if (j.type === 'LinearSlide') {
                const distM = (j.currentValue / 1000.0);
                targetEntry.object3d.position.addScaledVector(j.axisThree, distM);
            } else {
                // HingePivot: rotate targetEntry.object3d about j.pivotThree along j.axisThree by currentValue deg
                const rad = THREE.MathUtils.degToRad(j.currentValue);
                if (Math.abs(rad) > 1e-6) {
                    const qRot   = new THREE.Quaternion().setFromAxisAngle(j.axisThree, rad);
                    const offset = targetEntry.object3d.position.clone().sub(j.pivotThree);
                    offset.applyQuaternion(qRot);
                    targetEntry.object3d.position.copy(j.pivotThree).add(offset);
                    targetEntry.object3d.quaternion.premultiply(qRot);
                }
            }
        }

        if (Na__DlEngine__State.pipeline && Na__DlEngine__State.pipeline.invalidateProfileLinesCache) {
            Na__DlEngine__State.pipeline.invalidateProfileLinesCache();
        }
        Na__DlEngine__RequestRender();

        if (typeof Na__DlKinematics__State.onPoseChange === 'function') {
            Na__DlKinematics__State.onPoseChange(Na__DlKinematics__GetSnapshot());
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Binding, Sliders & Click-to-Open Interaction
// -----------------------------------------------------------------------------

    // FUNCTION | Bind Kinematics System Once to Engine Loop & Canvas Pointer Events
    // ------------------------------------------------------------
    function Na__DlKinematics__Initialize(canvasEl, options) {
        const opts = options || {};
        Na__DlKinematics__State.onPoseChange = opts.onPoseChange || null;
        Na__DlKinematics__State.onPartClick  = opts.onPartClick || null;

        let promptEl = document.getElementById('naDlHoverPrompt');
        if (!promptEl) {
            promptEl = document.createElement('div');
            promptEl.id        = 'naDlHoverPrompt';
            promptEl.className = 'na-dl-hover-prompt';
            promptEl.hidden    = true;
            document.body.appendChild(promptEl);
        }
        Na__DlKinematics__State.promptEl = promptEl;

        Na__DlEngine__State.frameCallbacks.add((dtMs) => {
            let moving = false;
            for (const j of Na__DlKinematics__State.joints.values()) {
                if (!j.animating) continue;
                j.elapsedMs += Math.min(dtMs, 24);                              // <-- Cap wake-up step like ValeVision 3D v1.11.0
                const t = Math.min(1.0, j.elapsedMs / Math.max(120, j.durationMs));
                const k = Na__DlKinematics__EaseInOut(t);
                j.currentValue = j.startValue + (j.targetValue - j.startValue) * k;
                if (t >= 1.0) {
                    j.currentValue = j.targetValue;
                    j.animating    = false;
                }
                moving = true;
            }
            if (moving) Na__DlKinematics__ApplyAllTransforms();
            return moving;
        });

        canvasEl.addEventListener('pointermove', (ev) => {
            if (Na__DlKinematics__State.suspended || !Na__DlKinematics__State.sceneCtx) {
                Na__DlKinematics__HidePrompt();
                return;
            }
            const hit = Na__DlKinematics__PickAtClient(ev.clientX, ev.clientY);
            const joint = hit ? Na__DlKinematics__FindAncestorJoint(hit.nodeEntry) : null;

            if (joint && Na__DlKinematics__State.hoverPromptsOn) {
                Na__DlKinematics__State.hoveredJointId = joint.id;
                canvasEl.style.cursor = 'pointer';
                Na__DlKinematics__ShowPrompt(ev.clientX, ev.clientY, joint.promptLabel);
            } else {
                Na__DlKinematics__State.hoveredJointId = null;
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

            const joint = Na__DlKinematics__FindAncestorJoint(hit.nodeEntry);
            const isClientMode = document.documentElement.classList.contains('na-client-mode');

            if (joint && (!isClientMode || joint.clientInteractive !== false)) {
                Na__DlKinematics__ToggleJoint(joint.id);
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
        if (!ctx || !canvas || !ctx.meshNodes.length) return null;

        const rect = canvas.getBoundingClientRect();
        Na__DlKinematics__Pointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        Na__DlKinematics__Pointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

        Na__DlKinematics__Raycaster.setFromCamera(Na__DlKinematics__Pointer, Na__DlEngine__State.camera);
        Na__DlKinematics__Raycaster.layers.enable(0);
        Na__DlKinematics__Raycaster.layers.enable(1);

        const hits = Na__DlKinematics__Raycaster.intersectObjects(ctx.meshNodes, false);
        const clipPlanes = Na__DlEngine__State.renderer ? Na__DlEngine__State.renderer.clippingPlanes : [];

        for (let i = 0; i < hits.length; i++) {
            const h = hits[i];
            if (!h.object.visible) continue;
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


    // HELPER FUNCTION | Walk Parent Chain to Find Any Owning Kinematic Joint
    // ------------------------------------------------------------
    function Na__DlKinematics__FindAncestorJoint(nodeEntry) {
        const ctx = Na__DlKinematics__State.sceneCtx;
        if (!ctx || !nodeEntry) return null;

        let cur = nodeEntry;
        while (cur) {
            for (const j of Na__DlKinematics__State.joints.values()) {
                if (j.targetUid === cur.uid) return j;
            }
            cur = cur.parentUid ? ctx.nodeMap.get(cur.parentUid) : null;
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show / Hide Floating Hover Prompt Chip
    // ------------------------------------------------------------
    function Na__DlKinematics__ShowPrompt(x, y, text) {
        const el = Na__DlKinematics__State.promptEl;
        if (!el) return;
        el.innerHTML = '';
        const dot = document.createElement('span');
        dot.className = 'na-dl-hover-prompt__dot';
        const label = document.createElement('span');
        label.textContent = text || 'Click casement to open or close';
        el.append(dot, label);
        el.style.left = x + 'px';
        el.style.top  = y + 'px';
        el.hidden     = false;
    }

    function Na__DlKinematics__HidePrompt() {
        if (Na__DlKinematics__State.promptEl) {
            Na__DlKinematics__State.promptEl.hidden = true;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Bind New Hydrated Detail Scene Context
    // ------------------------------------------------------------
    function Na__DlKinematics__BindScene(sceneCtx) {
        Na__DlKinematics__State.sceneCtx      = sceneCtx;
        Na__DlKinematics__State.joints.clear();
        Na__DlKinematics__State.explodeFactor = 0.0;

        const asmDoc = sceneCtx ? sceneCtx.assemblyDoc : null;
        const kinBlk = (asmDoc && asmDoc.DetailAssembly__Record__Kinematics) || {};

        Na__DlKinematics__State.hoverPromptsOn = kinBlk.Kinematics__HoverPromptsEnabled !== false;
        Na__DlKinematics__State.explodeEnabled = Boolean(kinBlk.Kinematics__ExplodeEnabled);

        const jointList = kinBlk.Kinematics__Joints || [];
        for (let i = 0; i < jointList.length; i++) {
            const jRec = jointList[i];
            const minV = Number.isFinite(jRec.Joint__MinAngleDeg) ? jRec.Joint__MinAngleDeg : 0;
            const maxV = Number.isFinite(jRec.Joint__MaxAngleDeg) ? jRec.Joint__MaxAngleDeg : 85;
            const defV = Number.isFinite(jRec.Joint__DefaultAngleDeg) ? jRec.Joint__DefaultAngleDeg : 0;

            Na__DlKinematics__State.joints.set(jRec.Joint__Id, {
                id                : jRec.Joint__Id,
                label             : jRec.Joint__Label || jRec.Joint__Id,
                promptLabel       : jRec.Joint__PromptLabel || 'Click to open or close',
                type              : jRec.Joint__Type || 'HingePivot',
                targetUid         : jRec.Joint__TargetNodeUid,
                pivotThree        : Na__DlCoords__SuMmToThreeMetres(jRec.Joint__PivotPointSuMm || [0, 0, 0]),
                axisThree         : Na__DlCoords__SuAxisToThreeUnit(jRec.Joint__AxisSuVector || [0, 0, -1]),
                minValue          : minV,
                maxValue          : maxV,
                currentValue      : defV,
                startValue        : defV,
                targetValue       : defV,
                durationMs        : jRec.Joint__DurationMs || 650,
                elapsedMs         : 0,
                animating         : false,
                clientInteractive : jRec.Joint__ClientInteractive !== false,
                rawRecord         : jRec
            });
        }

        Na__DlKinematics__ApplyAllTransforms();
    }
    // ------------------------------------------------------------


    // FUNCTION | Smoothly Toggle Joint Open / Shut (On Click)
    // ------------------------------------------------------------
    function Na__DlKinematics__ToggleJoint(jointId) {
        const j = Na__DlKinematics__State.joints.get(jointId);
        if (!j) return;
        const midPoint = (j.minValue + j.maxValue) * 0.5;
        j.startValue   = j.currentValue;
        j.targetValue  = (j.currentValue > midPoint * 0.35) ? j.minValue : j.maxValue;
        j.elapsedMs    = 0;
        j.animating    = true;
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Exact Joint Angle/Position Immediately (Slider or Scene Pose)
    // ------------------------------------------------------------
    function Na__DlKinematics__SetJointValue(jointId, valueDeg) {
        const j = Na__DlKinematics__State.joints.get(jointId);
        if (!j) return;
        j.animating    = false;
        j.currentValue = Math.max(j.minValue, Math.min(j.maxValue, Number(valueDeg) || 0));
        j.targetValue  = j.currentValue;
        Na__DlKinematics__ApplyAllTransforms();
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Exploded View Factor (0.0 .. 1.0)
    // ------------------------------------------------------------
    function Na__DlKinematics__SetExplodeFactor(factor) {
        Na__DlKinematics__State.explodeFactor = Math.max(0.0, Math.min(1.0, Number(factor) || 0));
        Na__DlKinematics__ApplyAllTransforms();
    }
    // ------------------------------------------------------------


    // FUNCTION | Suspend Pointer Picking While Another Tool (e.g. 3D Measure) Owns Clicks
    // ------------------------------------------------------------
    function Na__DlKinematics__SetSuspended(isSuspended) {
        Na__DlKinematics__State.suspended = Boolean(isSuspended);
        if (isSuspended) Na__DlKinematics__HidePrompt();
    }
    // ------------------------------------------------------------


    // FUNCTION | Snapshot Current Joint Angles & Explode Factor
    // ------------------------------------------------------------
    function Na__DlKinematics__GetSnapshot() {
        const joints = [];
        for (const j of Na__DlKinematics__State.joints.values()) {
            joints.push({
                id           : j.id,
                label        : j.label,
                minValue     : j.minValue,
                maxValue     : j.maxValue,
                currentValue : Math.round(j.currentValue * 10) / 10
            });
        }
        return {
            joints         : joints,
            explodeEnabled : Na__DlKinematics__State.explodeEnabled,
            explodeFactor  : Math.round(Na__DlKinematics__State.explodeFactor * 100) / 100
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlKinematics__Initialize,
        Na__DlKinematics__BindScene,
        Na__DlKinematics__ToggleJoint,
        Na__DlKinematics__SetJointValue,
        Na__DlKinematics__SetExplodeFactor,
        Na__DlKinematics__SetSuspended,
        Na__DlKinematics__GetSnapshot
    };

// endregion -------------------------------------------------------------------
