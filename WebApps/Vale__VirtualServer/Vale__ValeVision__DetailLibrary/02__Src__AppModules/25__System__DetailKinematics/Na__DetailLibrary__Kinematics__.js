// =============================================================================
// VALEVISION DETAIL LIBRARY - MULTI-AXIS KINEMATICS, STAYS & FASTENER LINKAGES
// =============================================================================
//
// FILE       : Na__DetailLibrary__Kinematics__.js
// NAMESPACE  : Na__DlKinematics
// MODULE     : DetailKinematics - Hinges, Analytical Stays, Fasteners & Explode
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Drive Side-Hung and Top-Hung casement openings, closed-loop 3D
//              Peg Stay & Screw-Down Sliding Stay linkages, sequenced Casement
//              Fastener unlatch/latch & Night-Vent animations, ValeVision-style
//              hover prompt chips, and Exploded Assembly separation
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
// REGION | Module State & Reusable Math Scratch Objects
// -----------------------------------------------------------------------------

    const Na__DlKinematics__Raycaster = new THREE.Raycaster();
    const Na__DlKinematics__Pointer   = new THREE.Vector2();
    const Na__DlKinematics__AxisY     = new THREE.Vector3(0, 1, 0);
    const Na__DlKinematics__AxisZ     = new THREE.Vector3(0, 0, 1);

    const Na__DlKinematics__State = {
        sceneCtx        : null,
        joints          : new Map(),                                            // <-- jointId -> runtime joint state
        mechanisms      : [],                                                   // <-- Solved closed-loop stay & fastener linkages
        nodePickMap     : new Map(),                                            // <-- nodeUid -> { kind, mechId, jointId, prompt }
        activeTimelines : [],                                                   // <-- Scheduled multi-stage choreography cues
        explodeFactor   : 0.0,
        explodeEnabled  : false,
        explodeTween    : null,
        hoverPromptsOn  : true,
        suspended       : false,                                                // <-- Suspended while Measure tool is active
        pointerDownPos  : null,
        promptEl        : null,
        onPoseChange    : null,
        onPartClick     : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Interpolation & Analytical Linkage Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Cubic Ease-In-Out (0..1)
    // ------------------------------------------------------------
    function Na__DlKinematics__EaseInOut(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Smoothstep Clamped to [0..1]
    // ------------------------------------------------------------
    function Na__DlKinematics__Smoothstep(edge0, edge1, x) {
        if (Math.abs(edge1 - edge0) < 1e-9) return x >= edge1 ? 1.0 : 0.0;
        const t = Math.max(0.0, Math.min(1.0, (x - edge0) / (edge1 - edge0)));
        return t * t * (3.0 - 2.0 * t);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Shortest Angular Lerp in Radians
    // ------------------------------------------------------------
    function Na__DlKinematics__LerpAngleRad(a, b, t) {
        let diff = b - a;
        while (diff > Math.PI) diff -= Math.PI * 2.0;
        while (diff < -Math.PI) diff += Math.PI * 2.0;
        return a + diff * t;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compute Exact Casement Angles For Peg Stay Hole Radii
    // ------------------------------------------------------------
    function Na__DlKinematics__ComputePegStopAngles(casementJoint, clevisWorldClosedSuMm, pinSuMm, radiiMm) {
        if (!casementJoint || !Array.isArray(radiiMm) || !radiiMm.length) return [];

        const pivSu  = (casementJoint.rawRecord && casementJoint.rawRecord.Joint__PivotPointSuMm) || [535.5, 3.0, 1140.55];
        const axSu   = (casementJoint.rawRecord && casementJoint.rawRecord.Joint__AxisSuVector) || [0, 0, -1];
        const pThree = Na__DlCoords__SuMmToThreeMetres(pivSu);
        const aThree = Na__DlCoords__SuAxisToThreeUnit(axSu);
        const c0     = Na__DlCoords__SuMmToThreeMetres(clevisWorldClosedSuMm);
        const pinPos = Na__DlCoords__SuMmToThreeMetres([pinSuMm[0], pinSuMm[1], pinSuMm[2] + 14.5]);
        const maxDeg = casementJoint.maxValue || 85.0;

        const distAtDeg = (deg) => {
            const q   = new THREE.Quaternion().setFromAxisAngle(aThree, THREE.MathUtils.degToRad(deg));
            const off = c0.clone().sub(pThree).applyQuaternion(q).add(pThree);
            return off.distanceTo(pinPos) * 1000.0;
        };

        const d0    = distAtDeg(0.0);
        const stops = [];

        for (let idx = 0; idx < radiiMm.length; idx++) {
            const targetR = radiiMm[idx];
            if (targetR <= d0 + 1.5) continue;                                  // <-- Hole 1 is already engaged at 0 deg closed

            const dMax = distAtDeg(maxDeg);
            if (targetR > dMax + 0.5) continue;

            let lo = 0.0;
            let hi = maxDeg;
            for (let it = 0; it < 32; it++) {
                const mid = 0.5 * (lo + hi);
                if (distAtDeg(mid) < targetR) lo = mid;
                else hi = mid;
            }
            const solved = Math.round(((lo + hi) * 0.5) * 10) / 10;
            if (!stops.length || (solved - stops[stops.length - 1].angleDeg) >= 1.5) {
                stops.push({
                    pegNumber : idx + 1,
                    label     : (idx === radiiMm.length - 1) ? 'Full Peg' : ('Peg ' + idx),
                    radiusMm  : targetR,
                    angleDeg  : solved
                });
            }
        }
        return stops;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Solve One Peg Stay Closed-Loop 3D Linkage
    // ------------------------------------------------------------
    function Na__DlKinematics__SolvePegStay(mech, ctx) {
        const brktEntry = ctx.nodeMap.get(mech.bracketUid);
        const knklEntry = ctx.nodeMap.get(mech.knuckleUid);
        const armEntry  = ctx.nodeMap.get(mech.armUid);
        const pinAEntry = ctx.nodeMap.get(mech.pinAUid);
        if (!brktEntry || !knklEntry || !armEntry || !pinAEntry) return;

        const casJoint    = Na__DlKinematics__State.joints.get(mech.casementJointId);
        const casDeg      = casJoint ? casJoint.currentValue : 0.0;
        const parkedYaw   = mech.parkedDirX > 0 ? Math.PI : 0.0;

        if (casDeg <= 0.04) {
            knklEntry.object3d.quaternion.setFromAxisAngle(Na__DlKinematics__AxisY, parkedYaw);
            armEntry.object3d.quaternion.identity();
            mech.stayEngaged     = true;
            mech.activePegNumber = 1;
            return;
        }

        brktEntry.object3d.updateWorldMatrix(true, false);
        pinAEntry.object3d.updateWorldMatrix(true, false);

        // Sill Pin A seat centre sits +14.5 mm (+0.0145 m along Three.js +Y) above plate underside
        const pSeatWorld = new THREE.Vector3(0, 0.0145, 0).applyMatrix4(pinAEntry.object3d.matrixWorld);
        const pSeatBrkt  = brktEntry.object3d.worldToLocal(pSeatWorld);
        const rel        = pSeatBrkt.sub(knklEntry.basePos);                    // <-- Vector from vertical clevis pin to Pin A seat

        const horizDistM  = Math.hypot(rel.x, rel.z);
        const totalDistMm = Math.hypot(horizDistM, rel.y) * 1000.0;
        const engagedYaw  = Math.atan2(-rel.z, rel.x);

        const dxArmM    = Math.max(0.012, horizDistM - 0.0185);                 // <-- 18.5 mm from clevis vertical pin to Ø4mm lift pin
        const dyArmM    = rel.y - 0.0015;                                       // <-- Lift pin sits +1.5 mm above knuckle datum
        const basePitch = Math.atan2(dyArmM, dxArmM);

        const radii     = mech.pegRadiiMm || [72.5, 105.5, 138.5, 171.5, 239.447];
        const maxRadMm  = radii[radii.length - 1];

        // Nearest peg hole distance determines whether the bar drops flush onto Pin A or lifts smoothly over the pin tip
        let nearestDiffMm = 9999.0;
        let nearestIdx    = 0;
        for (let i = 0; i < radii.length; i++) {
            const d = Math.abs(totalDistMm - radii[i]);
            if (d < nearestDiffMm) {
                nearestDiffMm = d;
                nearestIdx    = i;
            }
        }

        const liftFrac     = Na__DlKinematics__Smoothstep(1.2, 7.5, nearestDiffMm);
        const liftPitchRad = THREE.MathUtils.degToRad(6.2 * liftFrac);
        const engagedPitch = basePitch + liftPitchRad;

        if (totalDistMm <= maxRadMm + 2.5) {
            knklEntry.object3d.quaternion.setFromAxisAngle(Na__DlKinematics__AxisY, engagedYaw);
            armEntry.object3d.quaternion.setFromAxisAngle(Na__DlKinematics__AxisZ, engagedPitch);
            mech.stayEngaged     = true;
            mech.activePegNumber = (nearestDiffMm <= 3.0) ? (nearestIdx + 1) : 0;
        } else {
            // Beyond terminal eye (unpegged cleaning release): fold stay neatly back onto casement bottom rail
            const releaseBlend = Na__DlKinematics__Smoothstep(maxRadMm + 2.5, maxRadMm + 28.0, totalDistMm);
            const yaw          = Na__DlKinematics__LerpAngleRad(engagedYaw, parkedYaw, releaseBlend);
            const pitch        = engagedPitch * (1.0 - releaseBlend);
            knklEntry.object3d.quaternion.setFromAxisAngle(Na__DlKinematics__AxisY, yaw);
            armEntry.object3d.quaternion.setFromAxisAngle(Na__DlKinematics__AxisZ, pitch);
            mech.stayEngaged     = false;
            mech.activePegNumber = 0;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Solve One Screw-Down Sliding Stay Closed-Loop 3D Linkage
    // ------------------------------------------------------------
    function Na__DlKinematics__SolveSlidingStay(mech, ctx) {
        const brktEntry   = ctx.nodeMap.get(mech.bracketUid);
        const barEntry    = ctx.nodeMap.get(mech.barUid);
        const sadBase     = ctx.nodeMap.get(mech.saddleBaseUid);
        const sadSwivel   = ctx.nodeMap.get(mech.saddleSwivelUid);
        const thumbEntry  = ctx.nodeMap.get(mech.thumbwheelUid);
        if (!brktEntry || !barEntry || !sadBase || !sadSwivel) return;

        const casJoint   = Na__DlKinematics__State.joints.get(mech.casementJointId);
        const clampJoint = Na__DlKinematics__State.joints.get(mech.clampJointId);
        const casDeg     = casJoint ? casJoint.currentValue : 0.0;
        const parkedYaw  = mech.parkedDirX > 0 ? Math.PI : 0.0;

        sadBase.object3d.updateWorldMatrix(true, false);
        brktEntry.object3d.updateWorldMatrix(true, false);

        // Tunnel centre sits +14.838 mm (+0.014838 m) above saddle baseplate underside
        const pTunnelWorld = new THREE.Vector3(0, 0.014838, 0).applyMatrix4(sadBase.object3d.matrixWorld);
        const pClevisWorld = barEntry.basePos.clone()
            .add(new THREE.Vector3(0, 0.014838, 0))
            .applyMatrix4(brktEntry.object3d.matrixWorld);

        const relInBrkt   = brktEntry.object3d.worldToLocal(pTunnelWorld.clone()).sub(barEntry.basePos);
        const horizBrkt   = Math.hypot(relInBrkt.x, relInBrkt.z);
        const totalDistMm = Math.hypot(horizBrkt, relInBrkt.y - 0.014838) * 1000.0;
        const barYaw      = (casDeg <= 0.03) ? parkedYaw : Math.atan2(-relInBrkt.z, relInBrkt.x);
        const barPitch    = (casDeg <= 0.03) ? 0.0 : Math.atan2(relInBrkt.y - 0.014838, Math.max(0.015, horizBrkt));

        // Swivel saddle tunnel on stationary cill baseplate so tunnel axis points straight at moving clevis
        const clevInSad = sadBase.object3d.worldToLocal(pClevisWorld.clone());
        const sadYaw    = (casDeg <= 0.03) ? (mech.parkedDirX > 0 ? 0.0 : Math.PI) : Math.atan2(-clevInSad.z, clevInSad.x);
        const sadPitch  = (casDeg <= 0.03) ? 0.0 : -barPitch;

        const maxSlideMm = mech.maxSlideMm || 235.0;
        if (totalDistMm <= maxSlideMm + 4.0) {
            const qBar = new THREE.Quaternion().setFromAxisAngle(Na__DlKinematics__AxisY, barYaw);
            qBar.multiply(new THREE.Quaternion().setFromAxisAngle(Na__DlKinematics__AxisZ, barPitch));
            barEntry.object3d.quaternion.copy(qBar);

            const qSad = new THREE.Quaternion().setFromAxisAngle(Na__DlKinematics__AxisY, sadYaw);
            qSad.multiply(new THREE.Quaternion().setFromAxisAngle(Na__DlKinematics__AxisZ, sadPitch));
            sadSwivel.object3d.quaternion.copy(qSad);
            mech.stayEngaged = true;
        } else {
            const releaseBlend = Na__DlKinematics__Smoothstep(maxSlideMm + 4.0, maxSlideMm + 28.0, totalDistMm);
            const yaw          = Na__DlKinematics__LerpAngleRad(barYaw, parkedYaw, releaseBlend);
            barEntry.object3d.quaternion.setFromAxisAngle(Na__DlKinematics__AxisY, yaw);
            sadSwivel.object3d.quaternion.setFromAxisAngle(Na__DlKinematics__AxisY, mech.parkedDirX > 0 ? 0.0 : Math.PI);
            mech.stayEngaged = false;
        }

        // Spin & lift knurled brass thumbwheel while unclamped or actively moving
        if (thumbEntry) {
            const manualUnclamp = clampJoint ? (clampJoint.currentValue / 90.0) : 0.0;
            const autoMoving    = (casJoint && casJoint.animating) ? 1.0 : 0.0;
            const openFrac      = Math.max(0.0, Math.min(1.0, Math.max(manualUnclamp, autoMoving)));
            thumbEntry.object3d.position.copy(thumbEntry.basePos);
            thumbEntry.object3d.position.y += openFrac * 0.0022;                // <-- +2.2 mm M5 screw rise
            thumbEntry.object3d.quaternion.setFromAxisAngle(
                Na__DlKinematics__AxisY,
                THREE.MathUtils.degToRad(openFrac * 720.0)                      // <-- Two full clamping turns
            );
            mech.clamped = openFrac < 0.15;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Solve One Casement Fastener Handle & Night-Vent Interlock
    // ------------------------------------------------------------
    function Na__DlKinematics__SolveFastener(mech, ctx) {
        const hndlEntry = ctx.nodeMap.get(mech.handleUid);
        if (!hndlEntry) return;

        const casJoint   = Na__DlKinematics__State.joints.get(mech.casementJointId);
        const latchJoint = Na__DlKinematics__State.joints.get(mech.latchJointId);
        const casDeg     = casJoint ? casJoint.currentValue : 0.0;
        const rawLatch   = latchJoint ? latchJoint.currentValue : 0.0;
        const nvDeg      = Number(mech.nightVentAngleDeg) || 0.62;

        const inNightVentSlot = (mech.style === 'night_vent')
            && (Math.abs(casDeg - nvDeg) <= 0.18)
            && (!casJoint || !casJoint.animating);

        let effectiveDeg = rawLatch;
        if (!inNightVentSlot && casDeg > 0.12) {
            // Guarantee zero tongue/slot clash with jamb keep whenever casement swings past closed/night-vent plane
            const clearanceLift = Math.min(90.0, 32.0 + casDeg * 16.0);
            effectiveDeg = Math.max(rawLatch, clearanceLift);
        }

        hndlEntry.object3d.quaternion.setFromAxisAngle(
            Na__DlKinematics__AxisZ,
            THREE.MathUtils.degToRad(effectiveDeg)
        );

        mech.effectiveLatchDeg = Math.round(effectiveDeg * 10) / 10;
        mech.latched           = effectiveDeg < 8.0 && casDeg <= 0.12;
        mech.nightVentActive   = inNightVentSlot && effectiveDeg < 8.0;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Joint, Linkage & Explode Pose Application
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Recompute All Node Transforms From Current Joint Angles + Linkages + Explode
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

        // 2. Apply primary HingePivot or LinearSlide joints around exact world/parent pivot point
        for (const j of Na__DlKinematics__State.joints.values()) {
            if (j.isVirtual) continue;
            const targetEntry = ctx.nodeMap.get(j.targetUid);
            if (!targetEntry) continue;

            if (j.type === 'LinearSlide') {
                const distM = (j.currentValue / 1000.0);
                targetEntry.object3d.position.addScaledVector(j.axisThree, distM);
            } else {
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

        // 3. Solve closed-loop Stays & Fastener mechanisms when assembled (explode == 0)
        if (explode <= 0.01 && Na__DlKinematics__State.mechanisms.length > 0) {
            for (let m = 0; m < Na__DlKinematics__State.mechanisms.length; m++) {
                const mech = Na__DlKinematics__State.mechanisms[m];
                if (mech.type === 'PegStayLinkage') {
                    Na__DlKinematics__SolvePegStay(mech, ctx);
                } else if (mech.type === 'SlidingStayLinkage') {
                    Na__DlKinematics__SolveSlidingStay(mech, ctx);
                } else if (mech.type === 'FastenerLatch') {
                    Na__DlKinematics__SolveFastener(mech, ctx);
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


    // HELPER FUNCTION | Start a Single Smooth Joint Tween After Optional Delay
    // ------------------------------------------------------------
    function Na__DlKinematics__AnimateJointTo(jointId, targetVal, durationMs, delayMs) {
        const j = Na__DlKinematics__State.joints.get(jointId);
        if (!j) return;
        const clamped = Math.max(j.minValue, Math.min(j.maxValue, Number(targetVal) || 0));
        const dur     = Math.max(120, Number(durationMs) || j.durationMs || 520);
        const dly     = Math.max(0, Number(delayMs) || 0);

        if (dly <= 1) {
            j.startValue  = j.currentValue;
            j.targetValue = clamped;
            j.durationMs  = dur;
            j.elapsedMs   = 0;
            j.animating   = Math.abs(clamped - j.currentValue) > 0.02;
            if (!j.animating) j.currentValue = clamped;
            Na__DlKinematics__ApplyAllTransforms();
        } else {
            Na__DlKinematics__State.activeTimelines.push({
                jointId    : jointId,
                targetVal  : clamped,
                durationMs : dur,
                waitMs     : dly
            });
            Na__DlEngine__RequestRender();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cancel Pending Multi-Stage Cues
    // ------------------------------------------------------------
    function Na__DlKinematics__ClearTimelines() {
        Na__DlKinematics__State.activeTimelines.length = 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Choreograph Casement Move With Real Fastener & Stay Sequence
    // ------------------------------------------------------------
    function Na__DlKinematics__ChoreographCasementTo(casJointId, targetDeg, durationMs) {
        const casJoint = Na__DlKinematics__State.joints.get(casJointId);
        if (!casJoint) return;
        Na__DlKinematics__ClearTimelines();

        const fastMech  = Na__DlKinematics__State.mechanisms.find((m) => m.type === 'FastenerLatch' && m.casementJointId === casJointId);
        const slideMech = Na__DlKinematics__State.mechanisms.find((m) => m.type === 'SlidingStayLinkage' && m.casementJointId === casJointId);
        const clampedT  = Math.max(casJoint.minValue, Math.min(casJoint.maxValue, Number(targetDeg) || 0));
        const casDur    = Math.max(260, Number(durationMs) || 640);
        const fromDeg   = casJoint.currentValue;

        if (clampedT > 0.15) {
            // Opening sequence: 1) Unlatch fastener & loosen sliding thumbwheel -> 2) Swing casement -> 3) Clamp thumbwheel
            let delayCas = 0;
            if (fastMech && fastMech.latchJointId) {
                const lj = Na__DlKinematics__State.joints.get(fastMech.latchJointId);
                if (lj && lj.currentValue < 75.0) {
                    Na__DlKinematics__AnimateJointTo(fastMech.latchJointId, 90.0, 260, 0);
                    delayCas = 190;
                }
            }
            if (slideMech && slideMech.clampJointId) {
                Na__DlKinematics__AnimateJointTo(slideMech.clampJointId, 90.0, 220, 0);
                delayCas = Math.max(delayCas, 160);
                Na__DlKinematics__AnimateJointTo(slideMech.clampJointId, 0.0, 240, delayCas + casDur - 40);
            }
            Na__DlKinematics__AnimateJointTo(casJointId, clampedT, casDur, delayCas);
        } else {
            // Closing sequence: 1) Loosen thumbwheel if sliding -> 2) Swing casement shut -> 3) Drop fastener latch into keep
            let delayCas = 0;
            if (fastMech && fastMech.latchJointId && fromDeg > 0.2) {
                Na__DlKinematics__AnimateJointTo(fastMech.latchJointId, 90.0, 160, 0);
            }
            if (slideMech && slideMech.clampJointId && fromDeg > 0.2) {
                Na__DlKinematics__AnimateJointTo(slideMech.clampJointId, 90.0, 180, 0);
                delayCas = 120;
                Na__DlKinematics__AnimateJointTo(slideMech.clampJointId, 0.0, 240, delayCas + casDur);
            }
            Na__DlKinematics__AnimateJointTo(casJointId, 0.0, casDur, delayCas);
            if (fastMech && fastMech.latchJointId) {
                Na__DlKinematics__AnimateJointTo(fastMech.latchJointId, 0.0, 280, delayCas + casDur - 30);
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Preferred Realistic Open Target Angle Considering Active Stays
    // ------------------------------------------------------------
    function Na__DlKinematics__PreferredOpenAngle(casJoint) {
        if (!casJoint) return 35.0;
        const pegMech = Na__DlKinematics__State.mechanisms.find((m) => m.type === 'PegStayLinkage' && m.casementJointId === casJoint.id);
        if (pegMech && Array.isArray(pegMech.pegStops) && pegMech.pegStops.length > 0) {
            // Open to comfortable standard stay peg (Hole 4 on Side-Hung ~35 deg; Tip Eye on Top-Hung ~13 deg)
            const idx = pegMech.pegStops.length >= 3 ? (pegMech.pegStops.length - 2) : (pegMech.pegStops.length - 1);
            const isTop = Math.abs((casJoint.rawRecord && casJoint.rawRecord.Joint__AxisSuVector ? casJoint.rawRecord.Joint__AxisSuVector[0] : 0)) > 0.7;
            return isTop ? pegMech.pegStops[pegMech.pegStops.length - 1].angleDeg : pegMech.pegStops[idx].angleDeg;
        }
        const slideMech = Na__DlKinematics__State.mechanisms.find((m) => m.type === 'SlidingStayLinkage' && m.casementJointId === casJoint.id);
        if (slideMech && Number.isFinite(slideMech.recommendedOpenDeg)) {
            return slideMech.recommendedOpenDeg;
        }
        return Math.min(casJoint.maxValue, casJoint.maxValue > 50 ? 40.0 : 28.0);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Binding, Sliders & Click-to-Operate Hardware Interactions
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
            const stepMs = Math.min(dtMs, 24);                                  // <-- Cap wake-up step like ValeVision 3D v1.11.0
            let moving   = false;

            // Advance delayed multi-stage choreography cues
            const cues = Na__DlKinematics__State.activeTimelines;
            for (let c = cues.length - 1; c >= 0; c--) {
                cues[c].waitMs -= stepMs;
                moving = true;
                if (cues[c].waitMs <= 0) {
                    const cue = cues.splice(c, 1)[0];
                    Na__DlKinematics__AnimateJointTo(cue.jointId, cue.targetVal, cue.durationMs, 0);
                }
            }

            // Advance active joint tweens
            for (const j of Na__DlKinematics__State.joints.values()) {
                if (!j.animating) continue;
                j.elapsedMs += stepMs;
                const t = Math.min(1.0, j.elapsedMs / Math.max(120, j.durationMs));
                const k = Na__DlKinematics__EaseInOut(t);
                j.currentValue = j.startValue + (j.targetValue - j.startValue) * k;
                if (t >= 1.0) {
                    j.currentValue = j.targetValue;
                    j.animating    = false;
                }
                moving = true;
            }

            // Advance smooth explode factor tween (used by View Carousel scene transitions)
            const exTw = Na__DlKinematics__State.explodeTween;
            if (exTw) {
                exTw.elapsedMs += stepMs;
                const t = Math.min(1.0, exTw.elapsedMs / Math.max(120, exTw.durationMs));
                const k = Na__DlKinematics__EaseInOut(t);
                Na__DlKinematics__State.explodeFactor = exTw.start + (exTw.target - exTw.start) * k;
                if (t >= 1.0) {
                    Na__DlKinematics__State.explodeFactor = exTw.target;
                    Na__DlKinematics__State.explodeTween  = null;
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
            const hit    = Na__DlKinematics__PickAtClient(ev.clientX, ev.clientY);
            const action = hit ? Na__DlKinematics__ResolveInteractiveTarget(hit.nodeEntry) : null;

            if (action && Na__DlKinematics__State.hoverPromptsOn) {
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

            const action       = Na__DlKinematics__ResolveInteractiveTarget(hit.nodeEntry);
            const isClientMode = document.documentElement.classList.contains('na-client-mode');

            if (action && (!isClientMode || action.clientInteractive !== false)) {
                Na__DlKinematics__ExecuteAction(action);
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

        const hits       = Na__DlKinematics__Raycaster.intersectObjects(ctx.meshNodes, false);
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


    // HELPER FUNCTION | Resolve Specific Hardware Mechanism or Ancestor Casement Joint
    // ------------------------------------------------------------
    function Na__DlKinematics__ResolveInteractiveTarget(nodeEntry) {
        const ctx = Na__DlKinematics__State.sceneCtx;
        if (!ctx || !nodeEntry) return null;

        // 1. Check direct hardware mechanism pick (Fastener handle, Peg Stay arm/pins, Sliding Stay thumbwheel/bar)
        let cur = nodeEntry;
        while (cur) {
            const pick = Na__DlKinematics__State.nodePickMap.get(cur.uid);
            if (pick) {
                if (pick.kind === 'fastener') {
                    const casJ = Na__DlKinematics__State.joints.get(pick.casementJointId);
                    const isOpen = casJ && casJ.currentValue > 0.5;
                    const isLatched = pick.mech.latched;
                    const prompt = isOpen
                        ? 'Click fastener to close & latch casement'
                        : (isLatched ? 'Click fastener handle to unlatch (90°)' : 'Click fastener handle to latch shut');
                    return { kind : 'fastener', mech : pick.mech, prompt : prompt, clientInteractive : true };
                }
                if (pick.kind === 'peg_stay') {
                    return {
                        kind              : 'peg_stay',
                        mech              : pick.mech,
                        prompt            : 'Click peg stay to step through peg notches',
                        clientInteractive : true
                    };
                }
                if (pick.kind === 'sliding_stay') {
                    return {
                        kind              : 'sliding_stay',
                        mech              : pick.mech,
                        prompt            : 'Click sliding stay thumbwheel to unclamp & operate',
                        clientInteractive : true
                    };
                }
            }
            cur = cur.parentUid ? ctx.nodeMap.get(cur.parentUid) : null;
        }

        // 2. Otherwise walk ancestor chain for primary Casement Hinge Joint
        cur = nodeEntry;
        while (cur) {
            for (const j of Na__DlKinematics__State.joints.values()) {
                if (!j.isVirtual && j.targetUid === cur.uid) {
                    const hasFast = Na__DlKinematics__State.mechanisms.some((m) => m.type === 'FastenerLatch' && m.casementJointId === j.id && m.latched);
                    const prompt  = (j.currentValue <= 0.5 && hasFast)
                        ? 'Click casement to unlatch & swing open'
                        : j.promptLabel;
                    return {
                        kind              : 'casement',
                        joint             : j,
                        prompt            : prompt,
                        clientInteractive : j.clientInteractive
                    };
                }
            }
            cur = cur.parentUid ? ctx.nodeMap.get(cur.parentUid) : null;
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Execute Clicked Hardware or Casement Interaction
    // ------------------------------------------------------------
    function Na__DlKinematics__ExecuteAction(action) {
        if (!action) return;
        if (action.kind === 'fastener') {
            Na__DlKinematics__ToggleFastenerLatch(action.mech.id);
        } else if (action.kind === 'peg_stay') {
            Na__DlKinematics__CyclePegStayStop(action.mech.id);
        } else if (action.kind === 'sliding_stay') {
            Na__DlKinematics__ToggleJoint(action.mech.casementJointId);
        } else if (action.kind === 'casement' && action.joint) {
            Na__DlKinematics__ToggleJoint(action.joint.id);
        }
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
        Na__DlKinematics__ClearTimelines();
        Na__DlKinematics__State.sceneCtx      = sceneCtx;
        Na__DlKinematics__State.joints.clear();
        Na__DlKinematics__State.mechanisms    = [];
        Na__DlKinematics__State.nodePickMap.clear();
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
                targetUid         : jRec.Joint__TargetNodeUid || null,
                isVirtual         : Boolean(jRec.Joint__IsVirtual),
                hideFromBottomBar : Boolean(jRec.Joint__HideFromBottomBar),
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

        // Bind closed-loop hardware mechanisms (Peg Stays, Sliding Stays, Fastener Latches)
        const mechList = kinBlk.Kinematics__Mechanisms || [];
        for (let m = 0; m < mechList.length; m++) {
            const mRec = mechList[m];
            if (!mRec || !mRec.Mech__Type) continue;

            if (mRec.Mech__Type === 'PegStayLinkage') {
                const casJ     = Na__DlKinematics__State.joints.get(mRec.Mech__CasementJointId);
                const pegStops = Na__DlKinematics__ComputePegStopAngles(
                    casJ,
                    mRec.Mech__ClevisClosedSuMm || [780, 78, 558],
                    mRec.Mech__PinASuMm || [852.5, 78, 545],
                    mRec.Mech__PegRadiiMm || [72.5, 105.5, 138.5, 171.5, 239.447]
                );
                const mechObj = {
                    id              : mRec.Mech__Id,
                    type            : 'PegStayLinkage',
                    casementJointId : mRec.Mech__CasementJointId,
                    bracketUid      : mRec.Mech__BracketNodeUid,
                    knuckleUid      : mRec.Mech__KnuckleNodeUid,
                    armUid          : mRec.Mech__ArmNodeUid,
                    pinAUid         : mRec.Mech__PinANodeUid,
                    pinBUid         : mRec.Mech__PinBNodeUid,
                    parkedDirX      : Number(mRec.Mech__ParkedDirX) || 1,
                    pegRadiiMm      : mRec.Mech__PegRadiiMm || [72.5, 105.5, 138.5, 171.5, 239.447],
                    pegStops        : pegStops,
                    stayEngaged     : true,
                    activePegNumber : 1
                };
                Na__DlKinematics__State.mechanisms.push(mechObj);
                [mechObj.bracketUid, mechObj.knuckleUid, mechObj.armUid, mechObj.pinAUid, mechObj.pinBUid].forEach((uid) => {
                    if (uid) Na__DlKinematics__State.nodePickMap.set(uid, { kind : 'peg_stay', mech : mechObj, casementJointId : mechObj.casementJointId });
                });
            } else if (mRec.Mech__Type === 'SlidingStayLinkage') {
                const mechObj = {
                    id                 : mRec.Mech__Id,
                    type               : 'SlidingStayLinkage',
                    casementJointId    : mRec.Mech__CasementJointId,
                    clampJointId       : mRec.Mech__ClampJointId,
                    bracketUid         : mRec.Mech__BracketNodeUid,
                    barUid             : mRec.Mech__BarNodeUid,
                    saddleBaseUid      : mRec.Mech__SaddleBaseNodeUid,
                    saddleSwivelUid    : mRec.Mech__SaddleSwivelNodeUid,
                    thumbwheelUid      : mRec.Mech__ThumbwheelNodeUid,
                    restPinUid         : mRec.Mech__RestPinNodeUid,
                    parkedDirX         : Number(mRec.Mech__ParkedDirX) || 1,
                    maxSlideMm         : Number(mRec.Mech__MaxSlideMm) || 235.0,
                    recommendedOpenDeg : Number(mRec.Mech__RecommendedOpenDeg) || 32.0,
                    stayEngaged        : true,
                    clamped            : true
                };
                Na__DlKinematics__State.mechanisms.push(mechObj);
                [mechObj.bracketUid, mechObj.barUid, mechObj.saddleBaseUid, mechObj.saddleSwivelUid, mechObj.thumbwheelUid, mechObj.restPinUid].forEach((uid) => {
                    if (uid) Na__DlKinematics__State.nodePickMap.set(uid, { kind : 'sliding_stay', mech : mechObj, casementJointId : mechObj.casementJointId });
                });
            } else if (mRec.Mech__Type === 'FastenerLatch') {
                const mechObj = {
                    id                : mRec.Mech__Id,
                    type              : 'FastenerLatch',
                    style             : mRec.Mech__Style || 'spoon',
                    casementJointId   : mRec.Mech__CasementJointId,
                    latchJointId      : mRec.Mech__LatchJointId,
                    baseUid           : mRec.Mech__BaseNodeUid,
                    handleUid         : mRec.Mech__HandleNodeUid,
                    keepUid           : mRec.Mech__KeepNodeUid,
                    nightVentAngleDeg : Number(mRec.Mech__NightVentAngleDeg) || 0.62,
                    effectiveLatchDeg : 0.0,
                    latched           : true,
                    nightVentActive   : false
                };
                Na__DlKinematics__State.mechanisms.push(mechObj);
                [mechObj.baseUid, mechObj.handleUid, mechObj.keepUid].forEach((uid) => {
                    if (uid) Na__DlKinematics__State.nodePickMap.set(uid, { kind : 'fastener', mech : mechObj, casementJointId : mechObj.casementJointId });
                });
            }
        }

        Na__DlKinematics__ApplyAllTransforms();
    }
    // ------------------------------------------------------------


    // FUNCTION | Smoothly Toggle Casement or Virtual Joint Open / Shut
    // ------------------------------------------------------------
    function Na__DlKinematics__ToggleJoint(jointId) {
        const j = Na__DlKinematics__State.joints.get(jointId);
        if (!j) return;

        if (!j.isVirtual) {
            const openDeg = Na__DlKinematics__PreferredOpenAngle(j);
            const target  = (j.currentValue > 2.0) ? j.minValue : openDeg;
            Na__DlKinematics__ChoreographCasementTo(jointId, target, j.durationMs || 640);
            return;
        }

        const midPoint = (j.minValue + j.maxValue) * 0.5;
        const nextVal  = (j.currentValue > midPoint * 0.35) ? j.minValue : j.maxValue;
        Na__DlKinematics__AnimateJointTo(jointId, nextVal, j.durationMs || 340, 0);
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle Fastener Handle (Unlatch 90 deg <-> Latch 0 deg, Closing Window First If Open)
    // ------------------------------------------------------------
    function Na__DlKinematics__ToggleFastenerLatch(mechId) {
        const mech = mechId
            ? Na__DlKinematics__State.mechanisms.find((m) => m.id === mechId)
            : Na__DlKinematics__State.mechanisms.find((m) => m.type === 'FastenerLatch');
        if (!mech || !mech.latchJointId) return;

        const casJ   = Na__DlKinematics__State.joints.get(mech.casementJointId);
        const latchJ = Na__DlKinematics__State.joints.get(mech.latchJointId);
        if (!latchJ) return;

        Na__DlKinematics__ClearTimelines();
        if (casJ && casJ.currentValue > 0.25) {
            // Close casement first, then drop handle into keep
            Na__DlKinematics__ChoreographCasementTo(casJ.id, 0.0, 580);
            return;
        }

        const nextDeg = (latchJ.currentValue > 35.0) ? 0.0 : 90.0;
        Na__DlKinematics__AnimateJointTo(latchJ.id, nextDeg, 320, 0);
    }
    // ------------------------------------------------------------


    // FUNCTION | Engage or Release Night-Vent Trickle Position (Slot 2 on Wedge Keep)
    // ------------------------------------------------------------
    function Na__DlKinematics__TriggerNightVent() {
        const mech = Na__DlKinematics__State.mechanisms.find((m) => m.type === 'FastenerLatch' && m.style === 'night_vent');
        if (!mech) return false;

        const casJ = Na__DlKinematics__State.joints.get(mech.casementJointId);
        if (!casJ) return false;

        Na__DlKinematics__ClearTimelines();
        if (mech.nightVentActive) {
            Na__DlKinematics__AnimateJointTo(mech.latchJointId, 90.0, 220, 0);
            Na__DlKinematics__AnimateJointTo(casJ.id, 0.0, 320, 180);
            Na__DlKinematics__AnimateJointTo(mech.latchJointId, 0.0, 240, 480);
            return false;
        }

        // Lift handle clear -> crack casement to exact Slot 2 angle -> drop Slot 2 over Wedge Keep spur
        Na__DlKinematics__AnimateJointTo(mech.latchJointId, 90.0, 240, 0);
        Na__DlKinematics__AnimateJointTo(casJ.id, mech.nightVentAngleDeg, 380, 190);
        Na__DlKinematics__AnimateJointTo(mech.latchJointId, 0.0, 260, 560);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Cycle or Jump Directly to a Peg Stay Notch
    // ------------------------------------------------------------
    function Na__DlKinematics__StepPegHole(pegStopIndex, mechId) {
        const mech = mechId
            ? Na__DlKinematics__State.mechanisms.find((m) => m.id === mechId)
            : Na__DlKinematics__State.mechanisms.find((m) => m.type === 'PegStayLinkage');
        if (!mech) return;

        const stops = mech.pegStops || [];
        if (pegStopIndex <= 0 || !stops.length) {
            Na__DlKinematics__ChoreographCasementTo(mech.casementJointId, 0.0, 560);
            return;
        }
        const clampedIdx = Math.min(stops.length, Math.max(1, Math.round(pegStopIndex))) - 1;
        Na__DlKinematics__ChoreographCasementTo(mech.casementJointId, stops[clampedIdx].angleDeg, 560);
    }

    function Na__DlKinematics__CyclePegStayStop(mechId) {
        const mech = mechId
            ? Na__DlKinematics__State.mechanisms.find((m) => m.id === mechId)
            : Na__DlKinematics__State.mechanisms.find((m) => m.type === 'PegStayLinkage');
        if (!mech) return;

        const casJ  = Na__DlKinematics__State.joints.get(mech.casementJointId);
        const stops = mech.pegStops || [];
        if (!casJ || !stops.length) return;

        const curDeg = casJ.currentValue;
        for (let i = 0; i < stops.length; i++) {
            if (stops[i].angleDeg > curDeg + 1.5) {
                Na__DlKinematics__ChoreographCasementTo(casJ.id, stops[i].angleDeg, 480);
                return;
            }
        }
        Na__DlKinematics__ChoreographCasementTo(casJ.id, 0.0, 580);
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Exact Joint Angle/Position Immediately (Slider, Scene Pose, or MCP)
    // ------------------------------------------------------------
    function Na__DlKinematics__SetJointValue(jointId, valueDeg) {
        Na__DlKinematics__ClearTimelines();
        const j = Na__DlKinematics__State.joints.get(jointId);
        if (!j) return;
        j.animating    = false;
        j.currentValue = Math.max(j.minValue, Math.min(j.maxValue, Number(valueDeg) || 0));
        j.targetValue  = j.currentValue;
        Na__DlKinematics__ApplyAllTransforms();
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Exploded View Factor Immediately (0.0 .. 1.0)
    // ------------------------------------------------------------
    function Na__DlKinematics__SetExplodeFactor(factor) {
        Na__DlKinematics__State.explodeTween  = null;
        Na__DlKinematics__State.explodeFactor = Math.max(0.0, Math.min(1.0, Number(factor) || 0));
        Na__DlKinematics__ApplyAllTransforms();
    }
    // ------------------------------------------------------------


    // FUNCTION | Smoothly Animate Joints & Explode Factor Toward a Saved Scene Pose
    // ------------------------------------------------------------
    function Na__DlKinematics__TransitionToScenePose(jointPoses, targetExplode, durationMs) {
        const dur   = Math.max(220, Number(durationMs) || 920);
        const poses = jointPoses || {};
        Na__DlKinematics__ClearTimelines();

        Object.keys(poses).forEach((jid) => {
            Na__DlKinematics__AnimateJointTo(jid, poses[jid], dur, 0);
        });

        if (Number.isFinite(targetExplode)) {
            const clampedEx = Math.max(0.0, Math.min(1.0, Number(targetExplode)));
            if (Math.abs(clampedEx - Na__DlKinematics__State.explodeFactor) > 0.005) {
                Na__DlKinematics__State.explodeTween = {
                    start      : Na__DlKinematics__State.explodeFactor,
                    target     : clampedEx,
                    durationMs : dur,
                    elapsedMs  : 0
                };
                Na__DlEngine__RequestRender();
            } else {
                Na__DlKinematics__State.explodeTween  = null;
                Na__DlKinematics__State.explodeFactor = clampedEx;
                Na__DlKinematics__ApplyAllTransforms();
            }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Suspend Pointer Picking While Another Tool (e.g. 3D Measure) Owns Clicks
    // ------------------------------------------------------------
    function Na__DlKinematics__SetSuspended(isSuspended) {
        Na__DlKinematics__State.suspended = Boolean(isSuspended);
        if (isSuspended) Na__DlKinematics__HidePrompt();
    }
    // ------------------------------------------------------------


    // FUNCTION | Snapshot Current Joint Angles, Hardware Mechanisms & Explode Factor
    // ------------------------------------------------------------
    function Na__DlKinematics__GetSnapshot() {
        const joints = [];
        for (const j of Na__DlKinematics__State.joints.values()) {
            joints.push({
                id                : j.id,
                label             : j.label,
                isVirtual         : j.isVirtual,
                hideFromBottomBar : j.hideFromBottomBar,
                minValue          : j.minValue,
                maxValue          : j.maxValue,
                currentValue      : Math.round(j.currentValue * 10) / 10
            });
        }

        const mechs = Na__DlKinematics__State.mechanisms.map((m) => ({
            id                : m.id,
            type              : m.type,
            style             : m.style || null,
            casementJointId   : m.casementJointId,
            latchJointId      : m.latchJointId || null,
            clampJointId      : m.clampJointId || null,
            stayEngaged       : m.stayEngaged !== false,
            activePegNumber   : m.activePegNumber || 0,
            pegStops          : m.pegStops || [],
            latched           : Boolean(m.latched),
            nightVentActive   : Boolean(m.nightVentActive),
            effectiveLatchDeg : m.effectiveLatchDeg || 0,
            clamped           : m.clamped !== false
        }));

        return {
            joints         : joints,
            mechanisms     : mechs,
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
        Na__DlKinematics__ChoreographCasementTo,
        Na__DlKinematics__ToggleFastenerLatch,
        Na__DlKinematics__TriggerNightVent,
        Na__DlKinematics__StepPegHole,
        Na__DlKinematics__SetJointValue,
        Na__DlKinematics__SetExplodeFactor,
        Na__DlKinematics__TransitionToScenePose,
        Na__DlKinematics__SetSuspended,
        Na__DlKinematics__GetSnapshot
    };

// endregion -------------------------------------------------------------------
