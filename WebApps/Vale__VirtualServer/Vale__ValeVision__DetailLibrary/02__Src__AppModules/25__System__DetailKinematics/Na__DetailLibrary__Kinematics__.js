// =============================================================================
// VALEVISION DETAIL LIBRARY - MULTI-AXIS KINEMATICS, STAYS & FASTENER LINKAGES
// =============================================================================
//
// FILE       : Na__DetailLibrary__Kinematics__.js
// NAMESPACE  : Na__DlKinematics
// MODULE     : DetailKinematics - Hinges, Roof Vent Actuators, Stays & Explode
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Drive Side-Hung and Top-Hung casement openings, Roof Vent
//              coupled ETR Chain Actuator & Manual Brass Screwjack 3D closed-
//              loop linkages, Peg Stay & Screw-Down Sliding Stay linkages,
//              Casement Fastener unlatch/latch & Night-Vent animations, hover
//              prompt chips, and Exploded Assembly separation
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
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
    Na__DlCoords__SuMmToThreeMetres,
    Na__DlCoords__SuAxisToThreeUnit
} from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import { Na__DlEngine__State, Na__DlEngine__RequestRender } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';


// -----------------------------------------------------------------------------
// REGION | Module State & Reusable Math Scratch Objects
// -----------------------------------------------------------------------------

    const Na__DlKinematics__Raycaster        = new THREE.Raycaster();
    const Na__DlKinematics__Pointer          = new THREE.Vector2();
    const Na__DlKinematics__AxisY            = new THREE.Vector3(0, 1, 0);
    const Na__DlKinematics__AxisZ            = new THREE.Vector3(0, 0, 1);
    const Na__DlKinematics__ANIM_SPEED_SCALE = 0.75;                            // <-- Rev 04 Item 8: global 75% animation speed (1.3333x duration & cues)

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
        pickOnly        : false,                                                // <-- The Assembly Outliner is open: a click selects, never opens or shuts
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


    // HELPER FUNCTION | Place Node at Exact World Position & World Quaternion (Parent-Invariant)
    // ------------------------------------------------------------
    function Na__DlKinematics__SetNodeWorldPose(entry, worldPosM, worldQuat) {
        if (!entry || !entry.object3d) return;
        const obj    = entry.object3d;
        const parent = obj.parent;
        if (parent) {
            parent.updateWorldMatrix(true, false);
            if (worldPosM) {
                obj.position.copy(worldPosM);
                parent.worldToLocal(obj.position);
            }
            if (worldQuat) {
                const pQuat = new THREE.Quaternion();
                parent.getWorldQuaternion(pQuat);
                obj.quaternion.copy(pQuat.invert()).multiply(worldQuat);
            }
        } else {
            if (worldPosM) obj.position.copy(worldPosM);
            if (worldQuat) obj.quaternion.copy(worldQuat);
        }
        obj.updateMatrix();
        obj.updateWorldMatrix(false, true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Evaluate Moving Sash Clevis World Point for Roof Vent Mechanisms
    // ------------------------------------------------------------
    function Na__DlKinematics__ResolveSashPinWorldM(sashEntry, localPinM, fallbackClosedWorldM, casJointId) {
        if (sashEntry && sashEntry.object3d) {
            sashEntry.object3d.updateWorldMatrix(true, false);
            return localPinM.clone().applyMatrix4(sashEntry.object3d.matrixWorld);
        }
        const casJ = casJointId ? Na__DlKinematics__State.joints.get(casJointId) : null;
        if (casJ && fallbackClosedWorldM) {
            const rad = THREE.MathUtils.degToRad(casJ.currentValue || 0.0);
            const q   = new THREE.Quaternion().setFromAxisAngle(casJ.axisThree, rad);
            return fallbackClosedWorldM.clone().sub(casJ.pivotThree).applyQuaternion(q).add(casJ.pivotThree);
        }
        return fallbackClosedWorldM ? fallbackClosedWorldM.clone() : new THREE.Vector3();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Solve Roof Vent ETR Chain Actuator Closed-Loop 3D Linkage
    // ------------------------------------------------------------
    // Analytical sagittal closed-loop solver aligned to Modeller 5's released
    // 30_2053 / 30_2054 / 30_2055 local SketchUp axes:
    //   - Local +X_SU (+X_Three) = trunnion / clevis pin axis (+axisT)
    //   - Local -Y_SU (+Z_Three) = chain exit vector +dChain(theta)
    //   - Local +Z_SU (+Y_Three) = throat offset vector -nPerp(theta) (+11.500 mm)
    //   psi(theta) = atan2(dv, du) + asin(clamp(-perpEccMm / D, -1, 1))
    // Keeps motor throat aimed dead straight at P_clevis(theta) with 0.000 mm
    // clevis drift and marches 30_2055 (rear fork pin at +16.50 mm) + rigid
    // 30_2054 links (11.50 mm pitch at 28.00 + k * 11.50 mm) with zero twist.
    // ------------------------------------------------------------
    function Na__DlKinematics__SolveEtrChainActuator(mech, ctx) {
        const motorEntry    = mech.motorBodyUid ? ctx.nodeMap.get(mech.motorBodyUid) : null;
        const sashBrktEntry = mech.sashBracketUid ? ctx.nodeMap.get(mech.sashBracketUid) : null;
        const leadEntry     = mech.chainLeadUid ? ctx.nodeMap.get(mech.chainLeadUid) : null;
        if (!motorEntry && !sashBrktEntry && (!mech.chainLinkUids || !mech.chainLinkUids.length)) return;

        const pTrunnion = mech.trunnionWorldM;
        const pClevis   = Na__DlKinematics__ResolveSashPinWorldM(
            sashBrktEntry,
            mech.sashPinLocalM,
            mech.clevisClosedWorldM,
            mech.casementJointId
        );

        const deltaM    = pClevis.clone().sub(pTrunnion);
        const duMm      = deltaM.dot(mech.basisU) * 1000.0;
        const dvMm      = deltaM.dot(mech.basisV) * 1000.0;
        const distMm    = Math.hypot(duMm, dvMm);
        const eccMm     = mech.perpEccentricityMm;                              // <-- -11.500 mm CAD R3 eccentricity
        const sinArg    = Math.max(-1.0, Math.min(1.0, (-eccMm) / Math.max(1e-6, distMm)));
        const psiRad    = Math.atan2(dvMm, duMm) + Math.asin(sinArg);
        const deltaPsi  = psiRad - mech.psi0Rad;
        const alongMm   = Math.sqrt(Math.max(0.0, distMm * distMm - eccMm * eccMm));

        // Unit chain line-of-action vector pointing from motor throat straight into P_clevis(theta)
        const dChain    = mech.basisU.clone().multiplyScalar(Math.cos(psiRad))
            .addScaledVector(mech.basisV, Math.sin(psiRad))
            .normalize();
        const nPerp     = new THREE.Vector3().crossVectors(mech.axisT, dChain).normalize();
        const yThroat   = nPerp.clone().negate();                               // <-- Three.js +Y = SU +Z (+11.500 mm throat offset)

        const mEtrBasis = new THREE.Matrix4().makeBasis(mech.axisT, yThroat, dChain);
        if (mech.localFrameInvMat) mEtrBasis.multiply(mech.localFrameInvMat);
        const qEtrPose  = new THREE.Quaternion().setFromRotationMatrix(mEtrBasis);

        // 1. Pitch swivelling motor body (30_2053) coaxially around ROT_ETR_MOTOR X-axis
        if (motorEntry) {
            const mPosWorld = pTrunnion.clone().addScaledVector(mech.axisT, mech.motorLateralOffsetM || 0.0);
            Na__DlKinematics__SetNodeWorldPose(motorEntry, mPosWorld, qEtrPose);
        }

        // Exact analytical verification of throat-to-clevis convergence (0.000 mm drift)
        const latM      = deltaM.dot(mech.axisT);
        const pFoot     = pTrunnion.clone()
            .addScaledVector(mech.axisT, latM)
            .addScaledVector(nPerp, eccMm * 0.001);
        const pTipCheck = pFoot.clone().addScaledVector(dChain, alongMm * 0.001);
        const driftMm   = pTipCheck.distanceTo(pClevis) * 1000.0;

        // 2. Seat chain lead nose connector (30_2055) at P_clevis(theta) (front bore [0,0,0], rear pin Y_SU = +16.50 mm)
        if (leadEntry) {
            Na__DlKinematics__SetNodeWorldPose(leadEntry, pClevis, qEtrPose);
            leadEntry.object3d.visible  = true;
            leadEntry.hiddenByMechanism = false;
        }

        // 3. March rigid push-chain links (30_2054, 11.50 mm pitch) at 28.00 + k * 11.50 mm behind P_clevis(theta)
        const pitchMm      = mech.chainPitchMm;
        const leadLenMm    = mech.leadNoseLengthMm;
        const exposedMm    = alongMm - mech.throatDistMm;
        const rearLimitMm  = mech.casingRearLimitMm;
        const linkUids     = mech.chainLinkUids || [];
        let visibleLinks   = 0;

        for (let k = 0; k < linkUids.length; k++) {
            const lnkEntry = ctx.nodeMap.get(linkUids[k]);
            if (!lnkEntry) continue;

            const distRearBehindClevisMm  = leadLenMm + (k + 1) * pitchMm;      // <-- 16.50 + (k + 1) * 11.50 = 28.00 + k * 11.50 mm
            const distFrontBehindClevisMm = leadLenMm + k * pitchMm;            // <-- Front coupling bore at Y_local_SU = -11.50 mm
            const sFrontOutwardFromThroat = exposedMm - distFrontBehindClevisMm;
            const uRearFromTrunnionMm     = alongMm - distRearBehindClevisMm;
            const shouldShow              = (sFrontOutwardFromThroat >= -pitchMm) && (uRearFromTrunnionMm >= -rearLimitMm);

            if (shouldShow) {
                const pLinkWorld = pClevis.clone().addScaledVector(dChain, -(distRearBehindClevisMm * 0.001));
                Na__DlKinematics__SetNodeWorldPose(lnkEntry, pLinkWorld, qEtrPose);
                lnkEntry.object3d.visible  = true;
                lnkEntry.hiddenByMechanism = false;
                visibleLinks++;
            } else {
                lnkEntry.object3d.visible  = false;
                lnkEntry.hiddenByMechanism = true;
            }
        }

        mech.strokeMm           = Math.round((alongMm - mech.along0Mm) * 1000) / 1000;
        mech.exposedStrokeMm    = Math.round(exposedMm * 1000) / 1000;
        mech.motorPitchDeltaDeg = Math.round(THREE.MathUtils.radToDeg(deltaPsi) * 1000) / 1000;
        mech.visibleLinkCount   = visibleLinks;
        mech.clevisDriftMm      = Math.round(driftMm * 1000000) / 1000000;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Solve Roof Vent Manual Brass Screwjack Closed-Loop 3D Linkage
    // ------------------------------------------------------------
    // Aligned to Rev 02 Dual-Stage Counter-Rotating Telescopic Winder Contract
    // (Rev02__ManualWinderTelescopicSpec__.json, Modeller 6 30_2061..2065):
    // - 30_2062 (OuterSleeve__SwivelBarrel, bore along +Z_SU / +Y_Three) pitches
    //   around ROT_MAN_TRUNNION X-axis toward P_clevis(theta).
    // - 30_2064 (SashBracket__PivotMount) rides flush on VentSashLeaf at
    //   P_clevis(theta) (or pitches if Mech__PitchSashBracket is set).
    // - Dual-stage telescopic mode (when 30_2065 innerSpindleUid is present):
    //     stage1TravelMm = stage1Fraction * totalExtensionMm  (0.50 default)
    //     stage2TravelMm = stage2Fraction * totalExtensionMm  (0.50 default)
    //     pOuter30_2063  = pTrunnion + (closedLengthMm + stage1TravelMm) * uHat
    //     pInner30_2065  = pClevis(theta)                     (0.000 mm drift)
    //     outerSpinRad   = +(stage1TravelMm / lead) * 2 * PI  (RH about +uHat)
    //     innerSpinRad   = -(stage2TravelMm / lead) * 2 * PI  (LH counter-spin about +uHat)
    // - Backward-compatible 1-stage fallback when innerSpindleUid is omitted.
    // ------------------------------------------------------------
    function Na__DlKinematics__SolveManualScrewjack(mech, ctx) {
        const barrelEntry       = mech.outerBarrelUid ? ctx.nodeMap.get(mech.outerBarrelUid) : null;
        const spindleEntry      = mech.threadedSpindleUid ? ctx.nodeMap.get(mech.threadedSpindleUid) : null;
        const innerSpindleEntry = mech.innerSpindleUid ? ctx.nodeMap.get(mech.innerSpindleUid) : null;
        const swivelHeadEntry   = mech.swivelHeadUid ? ctx.nodeMap.get(mech.swivelHeadUid) : null;
        const sashClevisEntry   = mech.sashClevisUid ? ctx.nodeMap.get(mech.sashClevisUid) : null;
        if (!barrelEntry && !spindleEntry && !innerSpindleEntry && !swivelHeadEntry && !sashClevisEntry) return;

        const pTrunnion = mech.trunnionWorldM;
        const pClevis   = Na__DlKinematics__ResolveSashPinWorldM(
            sashClevisEntry,
            mech.sashPivotLocalM,
            mech.clevisClosedWorldM,
            mech.casementJointId
        );

        const vecM      = pClevis.clone().sub(pTrunnion);
        const lenM      = Math.max(1e-6, vecM.length());
        const lenMm     = lenM * 1000.0;
        const uHat      = vecM.clone().divideScalar(lenM);                      // <-- Unit vector from ROT_MAN_TRUNNION up to P_clevis(theta)
        const downAxis  = uHat.clone().negate();                                // <-- Downward rod shaft vector from P_clevis(theta) through trunnion

        const duMm      = vecM.dot(mech.basisU) * 1000.0;
        const dvMm      = vecM.dot(mech.basisV) * 1000.0;
        const psiRad    = Math.atan2(dvMm, duMm);
        const deltaPsi  = psiRad - mech.psi0Rad;

        // Exact orthonormal basis: +X_Three = +axisT, +Y_Three (+Z_SU) = +uHat, +Z_Three (-Y_SU) = axisT x uHat
        const zBarrel   = new THREE.Vector3().crossVectors(mech.axisT, uHat).normalize();
        const qBarrel   = new THREE.Quaternion().setFromRotationMatrix(
            new THREE.Matrix4().makeBasis(mech.axisT, uHat, zBarrel)
        );

        // 1. Pitch brass trunnion swivel barrel (30_2062) cleanly around ROT_MAN_TRUNNION X-axis
        if (barrelEntry) {
            const bPosWorld = pTrunnion.clone().addScaledVector(mech.axisT, mech.barrelLateralOffsetM || 0.0);
            Na__DlKinematics__SetNodeWorldPose(barrelEntry, bPosWorld, qBarrel);
        }

        // 2. Optional world-pitching clevis link (default false: 30_2064 L-angle stays flush on VentSashLeaf)
        if (sashClevisEntry && mech.pitchSashBracket) {
            Na__DlKinematics__SetNodeWorldPose(sashClevisEntry, pClevis, qBarrel);
        }

        // 2B. Rev 04 Item 3: Non-spinning upper clevis swivel head (30_2066) pinned at P_clevis(theta) (spinRad === 0.0 ALWAYS)
        if (swivelHeadEntry) {
            Na__DlKinematics__SetNodeWorldPose(swivelHeadEntry, pClevis, qBarrel);
        }

        // 3. Dual-stage counter-rotating telescopic screwjack (30_2063 outer RH tube + 30_2065 inner LH spindle)
        const totalExtMm     = lenMm - mech.closedLengthMm;
        const hasInnerStage  = Boolean(innerSpindleEntry);
        const stage1Frac     = hasInnerStage ? mech.stage1Fraction : 1.0;
        const stage2Frac     = hasInnerStage ? mech.stage2Fraction : 0.0;
        const stage1TravelMm = stage1Frac * totalExtMm;
        const stage2TravelMm = stage2Frac * totalExtMm;

        const outerSpinRad   = +(stage1TravelMm / mech.threadLeadMm) * Math.PI * 2.0;
        const innerSpinRad   = hasInnerStage ? -(stage2TravelMm / mech.threadLeadMm) * Math.PI * 2.0 : 0.0;

        const pOuterWorld    = hasInnerStage
            ? pTrunnion.clone().addScaledVector(uHat, (mech.closedLengthMm + stage1TravelMm) * 0.001)
            : pClevis;

        if (spindleEntry) {
            const ySpindle   = mech.spindlePointsPositiveZ ? downAxis : uHat;
            const zSpindle   = new THREE.Vector3().crossVectors(mech.axisT, ySpindle).normalize();
            const qAimed     = new THREE.Quaternion().setFromRotationMatrix(
                new THREE.Matrix4().makeBasis(mech.axisT, ySpindle, zSpindle)
            );
            const qOuterSpin = new THREE.Quaternion().setFromAxisAngle(uHat, outerSpinRad);
            const qOuter     = qOuterSpin.multiply(qAimed);
            Na__DlKinematics__SetNodeWorldPose(spindleEntry, pOuterWorld, qOuter);
        }

        if (innerSpindleEntry) {
            const yInner     = mech.innerPointsPositiveZ ? downAxis : uHat;
            const zInner     = new THREE.Vector3().crossVectors(mech.axisT, yInner).normalize();
            const qAimedIn   = new THREE.Quaternion().setFromRotationMatrix(
                new THREE.Matrix4().makeBasis(mech.axisT, yInner, zInner)
            );
            const qInnerSpin = new THREE.Quaternion().setFromAxisAngle(uHat, innerSpinRad);
            const qInner     = qInnerSpin.multiply(qAimedIn);
            Na__DlKinematics__SetNodeWorldPose(innerSpindleEntry, pClevis, qInner);
        }

        // Analytical coaxiality & clevis convergence check (0.000 mm drift)
        const pOnShaftAtTrunnion = pClevis.clone().addScaledVector(downAxis, lenM);
        const pClevisFromStages  = pOuterWorld.clone().addScaledVector(uHat, stage2TravelMm * 0.001);
        const driftMm            = Math.max(
            pOnShaftAtTrunnion.distanceTo(pTrunnion) * 1000.0,
            pClevisFromStages.distanceTo(pClevis) * 1000.0
        );

        const boundCasJoint       = mech.casementJointId ? Na__DlKinematics__State.joints.get(mech.casementJointId) : null;
        mech.rodLengthMm          = Math.round(lenMm * 10000) / 10000;
        mech.rodExtensionMm       = Math.round(totalExtMm * 10000) / 10000;
        mech.stage1TravelMm       = Math.round(stage1TravelMm * 10000) / 10000;
        mech.stage2TravelMm       = Math.round(stage2TravelMm * 10000) / 10000;
        mech.outerSpinRad         = outerSpinRad;
        mech.innerSpinRad         = innerSpinRad;
        mech.outerSpinTurns       = Math.round((outerSpinRad / (Math.PI * 2.0)) * 10000) / 10000;
        mech.innerSpinTurns       = Math.round((innerSpinRad / (Math.PI * 2.0)) * 10000) / 10000;
        mech.swivelHeadSpinRad    = 0.0;
        mech.swivelHeadSpins      = false;
        mech.hasSwivelHead        = Boolean(swivelHeadEntry);
        mech.counterRotating      = hasInnerStage;
        mech.maxAngleManualDeg    = boundCasJoint ? boundCasJoint.maxValue : 17.5;
        mech.barrelPitchDeltaDeg  = Math.round(THREE.MathUtils.radToDeg(deltaPsi) * 1000) / 1000;
        mech.spinTurns            = Math.round((totalExtMm / mech.threadLeadMm) * 1000) / 1000;
        mech.clevisDriftMm        = Math.round(driftMm * 1000000) / 1000000;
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

        // 1. Reset every node to its base position + explode offset, base quaternion & base visibility
        for (const entry of ctx.nodeMap.values()) {
            entry.object3d.position.copy(entry.basePos).addScaledVector(entry.explodeVecM, explode);
            entry.object3d.quaternion.copy(entry.baseQuat);
            if (entry.hiddenByMechanism) {
                entry.object3d.visible  = true;
                entry.hiddenByMechanism = false;
            }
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

        if (Na__DlEngine__State.modelRoot) {
            Na__DlEngine__State.modelRoot.updateMatrixWorld(true);
        }

        // 3. Solve closed-loop Roof Vent, Stays & Fastener mechanisms when assembled (explode == 0)
        if (explode <= 0.01 && Na__DlKinematics__State.mechanisms.length > 0) {
            for (let m = 0; m < Na__DlKinematics__State.mechanisms.length; m++) {
                const mech = Na__DlKinematics__State.mechanisms[m];
                if (mech.type === 'PegStayLinkage') {
                    Na__DlKinematics__SolvePegStay(mech, ctx);
                } else if (mech.type === 'SlidingStayLinkage') {
                    Na__DlKinematics__SolveSlidingStay(mech, ctx);
                } else if (mech.type === 'FastenerLatch') {
                    Na__DlKinematics__SolveFastener(mech, ctx);
                } else if (mech.type === 'EtrChainActuatorLinkage') {
                    Na__DlKinematics__SolveEtrChainActuator(mech, ctx);
                } else if (mech.type === 'ManualScrewjackLinkage') {
                    Na__DlKinematics__SolveManualScrewjack(mech, ctx);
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


    // HELPER FUNCTION | Scale Raw Duration or Delay Milliseconds by Global Speed Scale (0.75x)
    // ------------------------------------------------------------
    function Na__DlKinematics__ScaleAnimMs(rawMs) {
        return Math.round((Number(rawMs) || 0) / Na__DlKinematics__ANIM_SPEED_SCALE);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Start a Single Smooth Joint Tween After Optional Delay
    // ------------------------------------------------------------
    function Na__DlKinematics__AnimateJointTo(jointId, targetVal, durationMs, delayMs, preScaled) {
        const j = Na__DlKinematics__State.joints.get(jointId);
        if (!j) return;
        const clamped = Math.max(j.minValue, Math.min(j.maxValue, Number(targetVal) || 0));
        const rawDur  = Math.max(120, Number(durationMs) || j.baseDurationMs || 520);
        const rawDly  = Math.max(0, Number(delayMs) || 0);
        const dur     = preScaled ? rawDur : Math.max(160, Na__DlKinematics__ScaleAnimMs(rawDur));
        const dly     = preScaled ? rawDly : Na__DlKinematics__ScaleAnimMs(rawDly);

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
        const rvMech = Na__DlKinematics__State.mechanisms.find(
            (m) => (m.type === 'EtrChainActuatorLinkage' || m.type === 'ManualScrewjackLinkage') && m.casementJointId === casJoint.id
        );
        if (rvMech) {
            return casJoint.maxValue;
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
                    Na__DlKinematics__AnimateJointTo(cue.jointId, cue.targetVal, cue.durationMs, 0, true);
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
            if (Na__DlKinematics__State.pickOnly) {                             // <-- Outliner open: name the part, offer no action
                canvasEl.style.cursor = hit ? 'pointer' : 'grab';
                if (hit && hit.nodeEntry) Na__DlKinematics__ShowPrompt(ev.clientX, ev.clientY, hit.nodeEntry.label || hit.nodeEntry.uid);
                else Na__DlKinematics__HidePrompt();
                return;
            }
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

            const isClientMode = document.documentElement.classList.contains('na-client-mode');
            if (Na__DlKinematics__State.pickOnly && !isClientMode) {            // <-- Outliner open: select only
                if (typeof Na__DlKinematics__State.onPartClick === 'function') {
                    Na__DlKinematics__State.onPartClick(hit.nodeEntry);
                }
                return;
            }

            const action       = Na__DlKinematics__ResolveInteractiveTarget(hit.nodeEntry);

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
                if (pick.kind === 'etr_actuator') {
                    return {
                        kind              : 'etr_actuator',
                        mech              : pick.mech,
                        prompt            : 'Click ETR chain actuator to open or close roof vent',
                        clientInteractive : true
                    };
                }
                if (pick.kind === 'manual_screwjack') {
                    return {
                        kind              : 'manual_screwjack',
                        mech              : pick.mech,
                        prompt            : 'Click brass screwjack winder to open or close roof vent',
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
        } else if (action.kind === 'sliding_stay' || action.kind === 'etr_actuator' || action.kind === 'manual_screwjack') {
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
                baseDurationMs    : jRec.Joint__DurationMs || 650,
                durationMs        : Na__DlKinematics__ScaleAnimMs(jRec.Joint__DurationMs || 650),
                elapsedMs         : 0,
                animating         : false,
                clientInteractive : jRec.Joint__ClientInteractive !== false,
                rawRecord         : jRec
            });
        }

        // Guarantee closed 0 deg rest matrices before capturing closed-loop linkage baselines
        if (sceneCtx && sceneCtx.nodeMap) {
            for (const entry of sceneCtx.nodeMap.values()) {
                entry.object3d.position.copy(entry.basePos);
                entry.object3d.quaternion.copy(entry.baseQuat);
                entry.object3d.updateMatrix();
            }
            for (const entry of sceneCtx.nodeMap.values()) {
                if (!entry.parentUid) entry.object3d.updateMatrixWorld(true);
            }
        }
        if (Na__DlEngine__State.modelRoot) {
            Na__DlEngine__State.modelRoot.updateMatrixWorld(true);
        }

        const primaryJointIds = Array.from(Na__DlKinematics__State.joints.values())
            .filter((j) => !j.isVirtual)
            .map((j) => j.id);
        const defaultPrimaryJointId = primaryJointIds[0] || null;

        const buildSagittalBasis = (trunnionSu, upSlopeSu) => {
            const pitchRad = THREE.MathUtils.degToRad(22.5);
            const axisT    = Na__DlCoords__SuAxisToThreeUnit(trunnionSu || [1.0, 0.0, 0.0]);
            const rawU     = Na__DlCoords__SuAxisToThreeUnit(upSlopeSu || [0.0, Math.cos(pitchRad), Math.sin(pitchRad)]);
            const basisU   = rawU.clone().addScaledVector(axisT, -rawU.dot(axisT));
            if (basisU.lengthSq() < 1e-9) basisU.set(0, Math.sin(pitchRad), -Math.cos(pitchRad));
            basisU.normalize();
            const basisV   = new THREE.Vector3().crossVectors(axisT, basisU).normalize();
            return { axisT : axisT, basisU : basisU, basisV : basisV };
        };

        const suPointToWorldM = (suMmTuple) => {
            const localM = Na__DlCoords__SuMmToThreeMetres(suMmTuple);
            if (Na__DlEngine__State.modelRoot) {
                return localM.applyMatrix4(Na__DlEngine__State.modelRoot.matrixWorld);
            }
            return localM;
        };

        // Bind closed-loop hardware mechanisms (Peg Stays, Sliding Stays, Fastener Latches, Roof Vent Linkages)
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
            } else if (mRec.Mech__Type === 'EtrChainActuatorLinkage') {
                const casJointId    = mRec.Mech__CasementJointId || defaultPrimaryJointId;
                const motorUid      = mRec.Mech__MotorBodyNodeUid || null;
                const sashBrktUid   = mRec.Mech__SashBracketNodeUid || null;
                const leadUid       = mRec.Mech__ChainLeadNodeUid || null;
                const linkUids      = Array.isArray(mRec.Mech__ChainLinkNodeUids) ? mRec.Mech__ChainLinkNodeUids.slice() : [];
                const motorEntry    = (sceneCtx && motorUid) ? sceneCtx.nodeMap.get(motorUid) : null;
                const sashBrktEntry = (sceneCtx && sashBrktUid) ? sceneCtx.nodeMap.get(sashBrktUid) : null;
                const leadEntry     = (sceneCtx && leadUid) ? sceneCtx.nodeMap.get(leadUid) : null;

                const basis         = buildSagittalBasis(mRec.Mech__TrunnionAxisSuVector, mRec.Mech__UpSlopeSuVector);
                const sashPinLocalM = Na__DlCoords__SuMmToThreeMetres(mRec.Mech__SashPinLocalSuMm || [0.0, 0.0, 0.0]);

                let trunnionWorldM = new THREE.Vector3();
                if (Array.isArray(mRec.Mech__TrunnionPivotSuMm)) {
                    trunnionWorldM = suPointToWorldM(mRec.Mech__TrunnionPivotSuMm);
                } else if (motorEntry && motorEntry.object3d) {
                    motorEntry.object3d.getWorldPosition(trunnionWorldM);
                }

                let clevisClosedWorldM = new THREE.Vector3();
                if (sashBrktEntry && sashBrktEntry.object3d) {
                    sashBrktEntry.object3d.updateWorldMatrix(true, false);
                    clevisClosedWorldM = sashPinLocalM.clone().applyMatrix4(sashBrktEntry.object3d.matrixWorld);
                } else if (Array.isArray(mRec.Mech__SashClevisClosedSuMm)) {
                    clevisClosedWorldM = suPointToWorldM(mRec.Mech__SashClevisClosedSuMm);
                }

                const perpEccMm   = Number.isFinite(Number(mRec.Mech__PerpEccentricityMm)) ? Number(mRec.Mech__PerpEccentricityMm) : -11.5;
                const pitchMm     = Number.isFinite(Number(mRec.Mech__ChainPitchMm)) ? Number(mRec.Mech__ChainPitchMm) : 11.5;
                const leadLenMm   = Number.isFinite(Number(mRec.Mech__LeadNoseLengthMm))
                    ? Number(mRec.Mech__LeadNoseLengthMm)
                    : (leadUid ? 16.5 : 0.0);
                const throatMm    = Number.isFinite(Number(mRec.Mech__ThroatDistMm)) ? Number(mRec.Mech__ThroatDistMm) : 41.5;
                const rearLimitMm = Number.isFinite(Number(mRec.Mech__CasingRearLimitMm)) ? Number(mRec.Mech__CasingRearLimitMm) : 33.0;

                const d0M     = clevisClosedWorldM.clone().sub(trunnionWorldM);
                const du0Mm   = d0M.dot(basis.basisU) * 1000.0;
                const dv0Mm   = d0M.dot(basis.basisV) * 1000.0;
                const dist0Mm = Math.hypot(du0Mm, dv0Mm);
                const psi0Rad = Math.atan2(dv0Mm, du0Mm) + Math.asin(Math.max(-1.0, Math.min(1.0, (-perpEccMm) / Math.max(1e-6, dist0Mm))));
                const along0  = Math.sqrt(Math.max(0.0, dist0Mm * dist0Mm - perpEccMm * perpEccMm));

                let motorLateralOffsetM = 0.0;
                if (motorEntry && motorEntry.object3d) {
                    const mRestPos = new THREE.Vector3();
                    motorEntry.object3d.getWorldPosition(mRestPos);
                    motorLateralOffsetM = mRestPos.sub(trunnionWorldM).dot(basis.axisT);
                }

                // Optional custom local chain/throat axis override (defaults to Modeller 5's -Y_SU chain & +Z_SU throat = identity in Three.js)
                let localFrameInvMat = null;
                if (Array.isArray(mRec.Mech__ChainLocalSuVector) || Array.isArray(mRec.Mech__ThroatUpLocalSuVector)) {
                    const lChain  = Na__DlCoords__SuAxisToThreeUnit(mRec.Mech__ChainLocalSuVector || [0.0, -1.0, 0.0]);
                    const lThroat = Na__DlCoords__SuAxisToThreeUnit(mRec.Mech__ThroatUpLocalSuVector || [0.0, 0.0, 1.0]);
                    const lAxisX  = new THREE.Vector3().crossVectors(lThroat, lChain).normalize();
                    const lThrtOr = new THREE.Vector3().crossVectors(lChain, lAxisX).normalize();
                    localFrameInvMat = new THREE.Matrix4().makeBasis(lAxisX, lThrtOr, lChain).transpose();
                }

                const mechObj = {
                    id                  : mRec.Mech__Id || 'MECH-RV-ETR',
                    type                : 'EtrChainActuatorLinkage',
                    casementJointId     : casJointId,
                    motorBodyUid        : motorUid,
                    sashBracketUid      : sashBrktUid,
                    chainLeadUid        : leadUid,
                    chainLinkUids       : linkUids,
                    axisT               : basis.axisT,
                    basisU              : basis.basisU,
                    basisV              : basis.basisV,
                    trunnionWorldM      : trunnionWorldM,
                    sashPinLocalM       : sashPinLocalM,
                    clevisClosedWorldM  : clevisClosedWorldM,
                    perpEccentricityMm  : perpEccMm,
                    chainPitchMm        : pitchMm,
                    leadNoseLengthMm    : leadLenMm,
                    throatDistMm        : throatMm,
                    casingRearLimitMm   : rearLimitMm,
                    psi0Rad             : psi0Rad,
                    along0Mm            : along0,
                    motorLateralOffsetM : motorLateralOffsetM,
                    localFrameInvMat    : localFrameInvMat,
                    strokeMm            : 0.0,
                    exposedStrokeMm     : Math.round((along0 - throatMm) * 1000) / 1000,
                    motorPitchDeltaDeg  : 0.0,
                    visibleLinkCount    : 0,
                    clevisDriftMm       : 0.0
                };
                Na__DlKinematics__State.mechanisms.push(mechObj);
                [motorUid, sashBrktUid, leadUid].concat(linkUids).forEach((uid) => {
                    if (uid) Na__DlKinematics__State.nodePickMap.set(uid, { kind : 'etr_actuator', mech : mechObj, casementJointId : casJointId });
                });
            } else if (mRec.Mech__Type === 'ManualScrewjackLinkage') {
                const casJointId        = mRec.Mech__CasementJointId || defaultPrimaryJointId;
                const baseUid           = mRec.Mech__BaseGimbalNodeUid || null;
                const barrelUid         = mRec.Mech__OuterBarrelNodeUid || mRec.Mech__SwivelBarrelNodeUid || null;
                const spindleUid        = mRec.Mech__ThreadedSpindleNodeUid || mRec.Mech__ThreadedRodNodeUid || null;
                const innerSpindleUid   = mRec.Mech__InnerSpindleNodeUid || mRec.Mech__InnerRodNodeUid || null;
                const swivelHeadUid     = mRec.Mech__SwivelHeadNodeUid || mRec.Mech__UpperSwivelHeadNodeUid || null;
                const sashClevisUid     = mRec.Mech__SashClevisNodeUid || mRec.Mech__SashBracketNodeUid || null;

                const baseEntry         = (sceneCtx && baseUid) ? sceneCtx.nodeMap.get(baseUid) : null;
                const barrelEntry       = (sceneCtx && barrelUid) ? sceneCtx.nodeMap.get(barrelUid) : null;
                const spindleEntry      = (sceneCtx && spindleUid) ? sceneCtx.nodeMap.get(spindleUid) : null;
                const innerSpindleEntry = (sceneCtx && innerSpindleUid) ? sceneCtx.nodeMap.get(innerSpindleUid) : null;
                const swivelHeadEntry   = (sceneCtx && swivelHeadUid) ? sceneCtx.nodeMap.get(swivelHeadUid) : null;
                const sashClevisEntry   = (sceneCtx && sashClevisUid) ? sceneCtx.nodeMap.get(sashClevisUid) : null;

                const basis           = buildSagittalBasis(mRec.Mech__TrunnionAxisSuVector, mRec.Mech__UpSlopeSuVector);
                const sashPivotLocalM = Na__DlCoords__SuMmToThreeMetres(mRec.Mech__SashPivotLocalSuMm || mRec.Mech__SashPinLocalSuMm || [0.0, 0.0, 0.0]);

                let trunnionWorldM = new THREE.Vector3();
                const rawTrunSu    = mRec.Mech__BasePivotSuMm || mRec.Mech__TrunnionPivotSuMm;
                if (Array.isArray(rawTrunSu)) {
                    trunnionWorldM = suPointToWorldM(rawTrunSu);
                } else if (barrelEntry && barrelEntry.object3d) {
                    barrelEntry.object3d.getWorldPosition(trunnionWorldM);
                } else if (baseEntry && baseEntry.object3d) {
                    baseEntry.object3d.getWorldPosition(trunnionWorldM);
                }

                let clevisClosedWorldM = new THREE.Vector3();
                if (sashClevisEntry && sashClevisEntry.object3d) {
                    sashClevisEntry.object3d.updateWorldMatrix(true, false);
                    clevisClosedWorldM = sashPivotLocalM.clone().applyMatrix4(sashClevisEntry.object3d.matrixWorld);
                } else if (Array.isArray(mRec.Mech__SashClevisClosedSuMm)) {
                    clevisClosedWorldM = suPointToWorldM(mRec.Mech__SashClevisClosedSuMm);
                }

                const v0M        = clevisClosedWorldM.clone().sub(trunnionWorldM);
                const closedLen  = Math.max(1e-6, v0M.length() * 1000.0);
                const du0Mm      = v0M.dot(basis.basisU) * 1000.0;
                const dv0Mm      = v0M.dot(basis.basisV) * 1000.0;
                const psi0Rad    = Math.atan2(dv0Mm, du0Mm);
                const threadLead = Number.isFinite(Number(mRec.Mech__ThreadLeadMm)) && Number(mRec.Mech__ThreadLeadMm) > 0
                    ? Number(mRec.Mech__ThreadLeadMm)
                    : 2.0;
                const stage1Frac = Number.isFinite(Number(mRec.Mech__Stage1Fraction))
                    ? Number(mRec.Mech__Stage1Fraction)
                    : 0.50;
                const stage2Frac = Number.isFinite(Number(mRec.Mech__Stage2Fraction))
                    ? Number(mRec.Mech__Stage2Fraction)
                    : (1.0 - stage1Frac);

                let barrelLateralOffsetM = 0.0;
                if (barrelEntry && barrelEntry.object3d) {
                    const bRestPos = new THREE.Vector3();
                    barrelEntry.object3d.getWorldPosition(bRestPos);
                    barrelLateralOffsetM = bRestPos.sub(trunnionWorldM).dot(basis.axisT);
                }

                // Detect if a custom spindle asset extends along +Z_SU instead of Modeller 6's canonical -Z_SU
                const detectPositiveZ = (entry) => {
                    if (!entry || !entry.assetDoc || !entry.assetDoc.DetailAsset__Record__Geometry3d) return false;
                    const vts = entry.assetDoc.DetailAsset__Record__Geometry3d.Geometry__VerticesMm || [];
                    if (vts.length === 0) return false;
                    let sumZ = 0.0;
                    for (let vi = 0; vi < vts.length; vi++) sumZ += Number(vts[vi][2]) || 0.0;
                    return (sumZ / vts.length) > 10.0;
                };

                const boundCasJoint = casJointId ? Na__DlKinematics__State.joints.get(casJointId) : null;
                const mechObj = {
                    id                      : mRec.Mech__Id || 'MECH-RV-MANUAL',
                    type                    : 'ManualScrewjackLinkage',
                    casementJointId         : casJointId,
                    baseGimbalUid           : baseUid,
                    outerBarrelUid          : barrelUid,
                    threadedSpindleUid      : spindleUid,
                    innerSpindleUid         : innerSpindleUid,
                    swivelHeadUid           : swivelHeadUid,
                    sashClevisUid           : sashClevisUid,
                    axisT                   : basis.axisT,
                    basisU                  : basis.basisU,
                    basisV                  : basis.basisV,
                    trunnionWorldM          : trunnionWorldM,
                    sashPivotLocalM         : sashPivotLocalM,
                    clevisClosedWorldM      : clevisClosedWorldM,
                    psi0Rad                 : psi0Rad,
                    closedLengthMm          : closedLen,
                    threadLeadMm            : threadLead,
                    stage1Fraction          : stage1Frac,
                    stage2Fraction          : stage2Frac,
                    pitchSashBracket        : Boolean(mRec.Mech__PitchSashBracket),
                    barrelLateralOffsetM    : barrelLateralOffsetM,
                    spindlePointsPositiveZ  : detectPositiveZ(spindleEntry),
                    innerPointsPositiveZ    : detectPositiveZ(innerSpindleEntry),
                    rodLengthMm             : Math.round(closedLen * 10000) / 10000,
                    rodExtensionMm          : 0.0,
                    stage1TravelMm          : 0.0,
                    stage2TravelMm          : 0.0,
                    outerSpinRad            : 0.0,
                    innerSpinRad            : 0.0,
                    outerSpinTurns          : 0.0,
                    innerSpinTurns          : 0.0,
                    swivelHeadSpinRad       : 0.0,
                    swivelHeadSpins         : false,
                    hasSwivelHead           : Boolean(swivelHeadEntry),
                    counterRotating         : Boolean(innerSpindleEntry),
                    maxAngleManualDeg       : boundCasJoint ? boundCasJoint.maxValue : 17.5,
                    barrelPitchDeltaDeg     : 0.0,
                    spinTurns               : 0.0,
                    clevisDriftMm           : 0.0
                };
                Na__DlKinematics__State.mechanisms.push(mechObj);
                [baseUid, barrelUid, spindleUid, innerSpindleUid, swivelHeadUid, sashClevisUid].forEach((uid) => {
                    if (uid) Na__DlKinematics__State.nodePickMap.set(uid, { kind : 'manual_screwjack', mech : mechObj, casementJointId : casJointId });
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
            Na__DlKinematics__ChoreographCasementTo(jointId, target, j.baseDurationMs || 640);
            return;
        }

        const midPoint = (j.minValue + j.maxValue) * 0.5;
        const nextVal  = (j.currentValue > midPoint * 0.35) ? j.minValue : j.maxValue;
        Na__DlKinematics__AnimateJointTo(jointId, nextVal, j.baseDurationMs || 340, 0);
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
        const rawDur    = Math.max(220, Number(durationMs) || 920);
        const scaledDur = Math.max(293, Na__DlKinematics__ScaleAnimMs(rawDur));
        const poses     = jointPoses || {};
        Na__DlKinematics__ClearTimelines();

        Object.keys(poses).forEach((jid) => {
            Na__DlKinematics__AnimateJointTo(jid, poses[jid], scaledDur, 0, true);
        });

        if (Number.isFinite(targetExplode)) {
            const clampedEx = Math.max(0.0, Math.min(1.0, Number(targetExplode)));
            if (Math.abs(clampedEx - Na__DlKinematics__State.explodeFactor) > 0.005) {
                Na__DlKinematics__State.explodeTween = {
                    start      : Na__DlKinematics__State.explodeFactor,
                    target     : clampedEx,
                    durationMs : scaledDur,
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


    // FUNCTION | Stop Every Moving Part Where It Stands
    // ------------------------------------------------------------
    // Pending cues are dropped, each tweening joint is held at its present
    // angle and the explode tween at its present factor, so nothing moves
    // under a pointer that is trying to pick a part.
    // ------------------------------------------------------------
    function Na__DlKinematics__StopAnimations() {
        Na__DlKinematics__ClearTimelines();
        let changed = false;
        for (const j of Na__DlKinematics__State.joints.values()) {
            if (!j.animating) continue;
            j.animating   = false;
            j.targetValue = j.currentValue;
            changed       = true;
        }
        if (Na__DlKinematics__State.explodeTween) {
            Na__DlKinematics__State.explodeTween = null;
            changed = true;
        }
        if (changed) Na__DlKinematics__ApplyAllTransforms();
        return changed;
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
            id                   : m.id,
            type                 : m.type,
            style                : m.style || null,
            casementJointId      : m.casementJointId,
            latchJointId         : m.latchJointId || null,
            clampJointId         : m.clampJointId || null,
            stayEngaged          : m.stayEngaged !== false,
            activePegNumber      : m.activePegNumber || 0,
            pegStops             : m.pegStops || [],
            latched              : Boolean(m.latched),
            nightVentActive      : Boolean(m.nightVentActive),
            effectiveLatchDeg    : m.effectiveLatchDeg || 0,
            clamped              : m.clamped !== false,
            strokeMm             : Number.isFinite(m.strokeMm) ? m.strokeMm : undefined,
            exposedStrokeMm      : Number.isFinite(m.exposedStrokeMm) ? m.exposedStrokeMm : undefined,
            motorPitchDeltaDeg   : Number.isFinite(m.motorPitchDeltaDeg) ? m.motorPitchDeltaDeg : undefined,
            visibleLinkCount     : Number.isFinite(m.visibleLinkCount) ? m.visibleLinkCount : undefined,
            rodLengthMm          : Number.isFinite(m.rodLengthMm) ? m.rodLengthMm : undefined,
            rodExtensionMm       : Number.isFinite(m.rodExtensionMm) ? m.rodExtensionMm : undefined,
            stage1TravelMm       : Number.isFinite(m.stage1TravelMm) ? m.stage1TravelMm : undefined,
            stage2TravelMm       : Number.isFinite(m.stage2TravelMm) ? m.stage2TravelMm : undefined,
            outerSpinRad         : Number.isFinite(m.outerSpinRad) ? m.outerSpinRad : undefined,
            innerSpinRad         : Number.isFinite(m.innerSpinRad) ? m.innerSpinRad : undefined,
            outerSpinTurns       : Number.isFinite(m.outerSpinTurns) ? m.outerSpinTurns : undefined,
            innerSpinTurns       : Number.isFinite(m.innerSpinTurns) ? m.innerSpinTurns : undefined,
            swivelHeadSpinRad    : Number.isFinite(m.swivelHeadSpinRad) ? m.swivelHeadSpinRad : undefined,
            swivelHeadSpins      : typeof m.swivelHeadSpins === 'boolean' ? m.swivelHeadSpins : undefined,
            hasSwivelHead        : typeof m.hasSwivelHead === 'boolean' ? m.hasSwivelHead : undefined,
            counterRotating      : typeof m.counterRotating === 'boolean' ? m.counterRotating : undefined,
            maxAngleManualDeg    : Number.isFinite(m.maxAngleManualDeg) ? m.maxAngleManualDeg : undefined,
            barrelPitchDeltaDeg  : Number.isFinite(m.barrelPitchDeltaDeg) ? m.barrelPitchDeltaDeg : undefined,
            spinTurns            : Number.isFinite(m.spinTurns) ? m.spinTurns : undefined,
            clevisDriftMm        : Number.isFinite(m.clevisDriftMm) ? m.clevisDriftMm : undefined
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
