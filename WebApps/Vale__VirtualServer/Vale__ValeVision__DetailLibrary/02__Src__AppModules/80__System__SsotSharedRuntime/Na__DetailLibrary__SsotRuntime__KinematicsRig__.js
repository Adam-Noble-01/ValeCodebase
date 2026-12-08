// =============================================================================
// VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: KINEMATICS RIG
// =============================================================================
//
// FILE       : Na__DetailLibrary__SsotRuntime__KinematicsRig__.js
// NAMESPACE  : Na__DlSsot (exports), Na__DlSsotRig (internal)
// MODULE     : SsotSharedRuntime - One Kinematics Rig per Placed Detail
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Drive one built detail's moving parts: casement and roof vent
//              hinges, the roof vent ETR chain actuator and Manual brass
//              screwjack closed-loop linkages, peg stays, sliding stays,
//              fastener latches and night vents, choreographed cues and the
//              exploded view. Each rig keeps its OWN state, so a host can
//              place many details (the Lantern Designer's vents) and open
//              each one on its own.
// CREATED    : 08-Dec-2026
//
// -----------------------------------------------------------------------------
//
// THE RIG FRAME (read this before changing any solver):
// - Every point, axis and pose here is in the built detail's ROOT frame
//   (built.Root's local space: three.js metres, Y up, the detail's own
//   00__OriginPoint at the origin), never in world space.
// - A host may place built.Root with any rotation and translation (the
//   Lantern turns the Back vent 180 degrees about the vertical). The rig
//   converts through Na__DlSsotRig__RigMatrix (Root inverse x matrixWorld),
//   so the solvers give the same answer wherever the Root sits.
// - Never a reflection: the ETR trunnions are not symmetric (X -132 and
//   +146 mm), so a mirrored Root would put the motor on the wrong side.
// - In the Detail Library's own viewer the Root sits at the identity under
//   the model root, so the rig frame IS world space there and every number
//   is the same as before the move.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.16 (the SSOT shared runtime)
// - Moved here from 25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js,
//   which is now the Detail Library viewer's host adapter over this rig
//   (canvas pointer events, raycasting, the hover chip, pick only, client
//   mode). The solvers and choreography are unchanged; module state became
//   per-rig state and world-space maths became Root-frame maths.
// - The contract API (Toggle, Open, Shut, IsOpen, SetOpenFraction, Update,
//   ResolvePick, HandleClick, StopAnimations, Dispose) sits on top of the
//   same calls the Detail Library has always made.
//
// =============================================================================

import * as THREE from 'three';
import {
    Na__DlCoords__SuMmToThreeMetres,
    Na__DlCoords__SuAxisToThreeUnit
} from '../04__MathUtils/Na__DetailLibrary__Coords__.js';


// -----------------------------------------------------------------------------
// REGION | Module Constants & Pure Helpers (No State)
// -----------------------------------------------------------------------------

    const Na__DlSsotRig__AxisY            = new THREE.Vector3(0, 1, 0);
    const Na__DlSsotRig__AxisZ            = new THREE.Vector3(0, 0, 1);
    const Na__DlSsot__ANIM_SPEED_SCALE    = 0.75;                               // <-- Rev 04 Item 8: global 75% animation speed (1.3333x duration & cues)
    const Na__DlSsotRig__STEP_CAP_MS      = 24;                                 // <-- Cap wake-up step like ValeVision 3D v1.11.0


    // HELPER FUNCTION | Cubic Ease-In-Out (0..1)
    // ------------------------------------------------------------
    function Na__DlSsotRig__EaseInOut(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Smoothstep Clamped to [0..1]
    // ------------------------------------------------------------
    function Na__DlSsotRig__Smoothstep(edge0, edge1, x) {
        if (Math.abs(edge1 - edge0) < 1e-9) return x >= edge1 ? 1.0 : 0.0;
        const t = Math.max(0.0, Math.min(1.0, (x - edge0) / (edge1 - edge0)));
        return t * t * (3.0 - 2.0 * t);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Shortest Angular Lerp in Radians
    // ------------------------------------------------------------
    function Na__DlSsotRig__LerpAngleRad(a, b, t) {
        let diff = b - a;
        while (diff > Math.PI) diff -= Math.PI * 2.0;
        while (diff < -Math.PI) diff += Math.PI * 2.0;
        return a + diff * t;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Scale Raw Duration or Delay Milliseconds by Global Speed Scale (0.75x)
    // ------------------------------------------------------------
    function Na__DlSsot__ScaleAnimMs(rawMs) {
        return Math.round((Number(rawMs) || 0) / Na__DlSsot__ANIM_SPEED_SCALE);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compute Exact Casement Angles For Peg Stay Hole Radii
    // ------------------------------------------------------------
    // Pure: works in the record's own frame (the rig frame), so it needs no
    // scene. The pivot, axis and pins all come from the record.
    // ------------------------------------------------------------
    function Na__DlSsotRig__ComputePegStopAngles(casementJoint, clevisClosedSuMm, pinSuMm, radiiMm) {
        if (!casementJoint || !Array.isArray(radiiMm) || !radiiMm.length) return [];

        const pivSu  = (casementJoint.rawRecord && casementJoint.rawRecord.Joint__PivotPointSuMm) || [535.5, 3.0, 1140.55];
        const axSu   = (casementJoint.rawRecord && casementJoint.rawRecord.Joint__AxisSuVector) || [0, 0, -1];
        const pThree = Na__DlCoords__SuMmToThreeMetres(pivSu);
        const aThree = Na__DlCoords__SuAxisToThreeUnit(axSu);
        const c0     = Na__DlCoords__SuMmToThreeMetres(clevisClosedSuMm);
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

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Rig Frame (Root Local Space)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Refresh the Root's World Matrices and Its Inverse
    // ------------------------------------------------------------
    // Called at the start of every pose so a host that moved the Root (or
    // any parent of it) since the last frame is read afresh.
    // ------------------------------------------------------------
    function Na__DlSsotRig__RefreshFrame(rig) {
        rig.root.updateWorldMatrix(true, true);
        rig.rootInv.copy(rig.root.matrixWorld).invert();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Object's Matrix in the Rig Frame (Root Inverse x matrixWorld)
    // ------------------------------------------------------------
    function Na__DlSsotRig__RigMatrix(rig, obj) {
        obj.updateWorldMatrix(true, false);
        return new THREE.Matrix4().multiplyMatrices(rig.rootInv, obj.matrixWorld);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Point in an Object's Local Space, Expressed in the Rig Frame
    // ------------------------------------------------------------
    function Na__DlSsotRig__RigPointFromLocal(rig, obj, localP) {
        return localP.clone().applyMatrix4(Na__DlSsotRig__RigMatrix(rig, obj));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Rig-Frame Point, Expressed in an Object's Local Space
    // ------------------------------------------------------------
    function Na__DlSsotRig__RigPointToLocal(rig, obj, rigP) {
        return rigP.clone().applyMatrix4(Na__DlSsotRig__RigMatrix(rig, obj).invert());
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Object's Origin in the Rig Frame
    // ------------------------------------------------------------
    function Na__DlSsotRig__RigPosition(rig, obj) {
        return new THREE.Vector3().setFromMatrixPosition(Na__DlSsotRig__RigMatrix(rig, obj));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Place a Node at a Rig-Frame Position and Quaternion (Parent-Invariant)
    // ------------------------------------------------------------
    function Na__DlSsotRig__SetNodeRigPose(rig, entry, rigPosM, rigQuat) {
        if (!entry || !entry.object3d) return;
        const obj    = entry.object3d;
        const parent = obj.parent;
        if (parent && parent !== rig.root) {
            const parentRig = Na__DlSsotRig__RigMatrix(rig, parent);
            if (rigPosM) {
                obj.position.copy(rigPosM).applyMatrix4(parentRig.clone().invert());
            }
            if (rigQuat) {
                const pQuat = new THREE.Quaternion();
                parentRig.decompose(new THREE.Vector3(), pQuat, new THREE.Vector3());
                obj.quaternion.copy(pQuat.invert()).multiply(rigQuat);
            }
        } else {
            if (rigPosM) obj.position.copy(rigPosM);                           // <-- The Root's own children: the rig frame IS their parent frame
            if (rigQuat) obj.quaternion.copy(rigQuat);
        }
        obj.updateMatrix();
        obj.updateWorldMatrix(false, true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Evaluate the Moving Sash Clevis Point (Rig Frame) for Roof Vent Mechanisms
    // ------------------------------------------------------------
    function Na__DlSsotRig__ResolveSashPinRigM(rig, sashEntry, localPinM, fallbackClosedRigM, casJointId) {
        if (sashEntry && sashEntry.object3d) {
            return Na__DlSsotRig__RigPointFromLocal(rig, sashEntry.object3d, localPinM);
        }
        const casJ = casJointId ? rig.joints.get(casJointId) : null;
        if (casJ && fallbackClosedRigM) {
            const rad = THREE.MathUtils.degToRad(casJ.currentValue || 0.0);
            const q   = new THREE.Quaternion().setFromAxisAngle(casJ.axisThree, rad);
            return fallbackClosedRigM.clone().sub(casJ.pivotThree).applyQuaternion(q).add(casJ.pivotThree);
        }
        return fallbackClosedRigM ? fallbackClosedRigM.clone() : new THREE.Vector3();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Closed-Loop Linkage Solvers (Rig Frame)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Solve One Peg Stay Closed-Loop 3D Linkage
    // ------------------------------------------------------------
    function Na__DlSsotRig__SolvePegStay(rig, mech) {
        const nodeMap   = rig.nodeMap;
        const brktEntry = nodeMap.get(mech.bracketUid);
        const knklEntry = nodeMap.get(mech.knuckleUid);
        const armEntry  = nodeMap.get(mech.armUid);
        const pinAEntry = nodeMap.get(mech.pinAUid);
        if (!brktEntry || !knklEntry || !armEntry || !pinAEntry) return;

        const casJoint    = rig.joints.get(mech.casementJointId);
        const casDeg      = casJoint ? casJoint.currentValue : 0.0;
        const parkedYaw   = mech.parkedDirX > 0 ? Math.PI : 0.0;

        if (casDeg <= 0.04) {
            knklEntry.object3d.quaternion.setFromAxisAngle(Na__DlSsotRig__AxisY, parkedYaw);
            armEntry.object3d.quaternion.identity();
            mech.stayEngaged     = true;
            mech.activePegNumber = 1;
            return;
        }

        // Sill Pin A seat centre sits +14.5 mm (+0.0145 m along Three.js +Y) above plate underside
        const pSeatRig   = Na__DlSsotRig__RigPointFromLocal(rig, pinAEntry.object3d, new THREE.Vector3(0, 0.0145, 0));
        const pSeatBrkt  = Na__DlSsotRig__RigPointToLocal(rig, brktEntry.object3d, pSeatRig);
        const rel        = pSeatBrkt.sub(knklEntry.basePos);                    // <-- Vector from vertical clevis pin to Pin A seat

        const horizDistM  = Math.hypot(rel.x, rel.z);
        const totalDistMm = Math.hypot(horizDistM, rel.y) * 1000.0;
        const engagedYaw  = Math.atan2(-rel.z, rel.x);

        const dxArmM    = Math.max(0.012, horizDistM - 0.0185);                 // <-- 18.5 mm from clevis vertical pin to 4 mm lift pin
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

        const liftFrac     = Na__DlSsotRig__Smoothstep(1.2, 7.5, nearestDiffMm);
        const liftPitchRad = THREE.MathUtils.degToRad(6.2 * liftFrac);
        const engagedPitch = basePitch + liftPitchRad;

        if (totalDistMm <= maxRadMm + 2.5) {
            knklEntry.object3d.quaternion.setFromAxisAngle(Na__DlSsotRig__AxisY, engagedYaw);
            armEntry.object3d.quaternion.setFromAxisAngle(Na__DlSsotRig__AxisZ, engagedPitch);
            mech.stayEngaged     = true;
            mech.activePegNumber = (nearestDiffMm <= 3.0) ? (nearestIdx + 1) : 0;
        } else {
            // Beyond terminal eye (unpegged cleaning release): fold stay neatly back onto casement bottom rail
            const releaseBlend = Na__DlSsotRig__Smoothstep(maxRadMm + 2.5, maxRadMm + 28.0, totalDistMm);
            const yaw          = Na__DlSsotRig__LerpAngleRad(engagedYaw, parkedYaw, releaseBlend);
            const pitch        = engagedPitch * (1.0 - releaseBlend);
            knklEntry.object3d.quaternion.setFromAxisAngle(Na__DlSsotRig__AxisY, yaw);
            armEntry.object3d.quaternion.setFromAxisAngle(Na__DlSsotRig__AxisZ, pitch);
            mech.stayEngaged     = false;
            mech.activePegNumber = 0;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Solve One Screw-Down Sliding Stay Closed-Loop 3D Linkage
    // ------------------------------------------------------------
    function Na__DlSsotRig__SolveSlidingStay(rig, mech) {
        const nodeMap     = rig.nodeMap;
        const brktEntry   = nodeMap.get(mech.bracketUid);
        const barEntry    = nodeMap.get(mech.barUid);
        const sadBase     = nodeMap.get(mech.saddleBaseUid);
        const sadSwivel   = nodeMap.get(mech.saddleSwivelUid);
        const thumbEntry  = nodeMap.get(mech.thumbwheelUid);
        if (!brktEntry || !barEntry || !sadBase || !sadSwivel) return;

        const casJoint   = rig.joints.get(mech.casementJointId);
        const clampJoint = rig.joints.get(mech.clampJointId);
        const casDeg     = casJoint ? casJoint.currentValue : 0.0;
        const parkedYaw  = mech.parkedDirX > 0 ? Math.PI : 0.0;

        // Tunnel centre sits +14.838 mm (+0.014838 m) above saddle baseplate underside
        const pTunnelRig = Na__DlSsotRig__RigPointFromLocal(rig, sadBase.object3d, new THREE.Vector3(0, 0.014838, 0));
        const pClevisRig = Na__DlSsotRig__RigPointFromLocal(
            rig,
            brktEntry.object3d,
            barEntry.basePos.clone().add(new THREE.Vector3(0, 0.014838, 0))
        );

        const relInBrkt   = Na__DlSsotRig__RigPointToLocal(rig, brktEntry.object3d, pTunnelRig).sub(barEntry.basePos);
        const horizBrkt   = Math.hypot(relInBrkt.x, relInBrkt.z);
        const totalDistMm = Math.hypot(horizBrkt, relInBrkt.y - 0.014838) * 1000.0;
        const barYaw      = (casDeg <= 0.03) ? parkedYaw : Math.atan2(-relInBrkt.z, relInBrkt.x);
        const barPitch    = (casDeg <= 0.03) ? 0.0 : Math.atan2(relInBrkt.y - 0.014838, Math.max(0.015, horizBrkt));

        // Swivel saddle tunnel on stationary cill baseplate so tunnel axis points straight at moving clevis
        const clevInSad = Na__DlSsotRig__RigPointToLocal(rig, sadBase.object3d, pClevisRig);
        const sadYaw    = (casDeg <= 0.03) ? (mech.parkedDirX > 0 ? 0.0 : Math.PI) : Math.atan2(-clevInSad.z, clevInSad.x);
        const sadPitch  = (casDeg <= 0.03) ? 0.0 : -barPitch;

        const maxSlideMm = mech.maxSlideMm || 235.0;
        if (totalDistMm <= maxSlideMm + 4.0) {
            const qBar = new THREE.Quaternion().setFromAxisAngle(Na__DlSsotRig__AxisY, barYaw);
            qBar.multiply(new THREE.Quaternion().setFromAxisAngle(Na__DlSsotRig__AxisZ, barPitch));
            barEntry.object3d.quaternion.copy(qBar);

            const qSad = new THREE.Quaternion().setFromAxisAngle(Na__DlSsotRig__AxisY, sadYaw);
            qSad.multiply(new THREE.Quaternion().setFromAxisAngle(Na__DlSsotRig__AxisZ, sadPitch));
            sadSwivel.object3d.quaternion.copy(qSad);
            mech.stayEngaged = true;
        } else {
            const releaseBlend = Na__DlSsotRig__Smoothstep(maxSlideMm + 4.0, maxSlideMm + 28.0, totalDistMm);
            const yaw          = Na__DlSsotRig__LerpAngleRad(barYaw, parkedYaw, releaseBlend);
            barEntry.object3d.quaternion.setFromAxisAngle(Na__DlSsotRig__AxisY, yaw);
            sadSwivel.object3d.quaternion.setFromAxisAngle(Na__DlSsotRig__AxisY, mech.parkedDirX > 0 ? 0.0 : Math.PI);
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
                Na__DlSsotRig__AxisY,
                THREE.MathUtils.degToRad(openFrac * 720.0)                      // <-- Two full clamping turns
            );
            mech.clamped = openFrac < 0.15;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Solve One Casement Fastener Handle & Night-Vent Interlock
    // ------------------------------------------------------------
    function Na__DlSsotRig__SolveFastener(rig, mech) {
        const hndlEntry = rig.nodeMap.get(mech.handleUid);
        if (!hndlEntry) return;

        const casJoint   = rig.joints.get(mech.casementJointId);
        const latchJoint = rig.joints.get(mech.latchJointId);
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
            Na__DlSsotRig__AxisZ,
            THREE.MathUtils.degToRad(effectiveDeg)
        );

        mech.effectiveLatchDeg = Math.round(effectiveDeg * 10) / 10;
        mech.latched           = effectiveDeg < 8.0 && casDeg <= 0.12;
        mech.nightVentActive   = inNightVentSlot && effectiveDeg < 8.0;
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
    // Every point and axis is in the rig frame.
    // ------------------------------------------------------------
    function Na__DlSsotRig__SolveEtrChainActuator(rig, mech) {
        const nodeMap       = rig.nodeMap;
        const motorEntry    = mech.motorBodyUid ? nodeMap.get(mech.motorBodyUid) : null;
        const sashBrktEntry = mech.sashBracketUid ? nodeMap.get(mech.sashBracketUid) : null;
        const leadEntry     = mech.chainLeadUid ? nodeMap.get(mech.chainLeadUid) : null;
        if (!motorEntry && !sashBrktEntry && (!mech.chainLinkUids || !mech.chainLinkUids.length)) return;

        const pTrunnion = mech.trunnionRigM;
        const pClevis   = Na__DlSsotRig__ResolveSashPinRigM(
            rig,
            sashBrktEntry,
            mech.sashPinLocalM,
            mech.clevisClosedRigM,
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
            const mPosRig = pTrunnion.clone().addScaledVector(mech.axisT, mech.motorLateralOffsetM || 0.0);
            Na__DlSsotRig__SetNodeRigPose(rig, motorEntry, mPosRig, qEtrPose);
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
            Na__DlSsotRig__SetNodeRigPose(rig, leadEntry, pClevis, qEtrPose);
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
            const lnkEntry = nodeMap.get(linkUids[k]);
            if (!lnkEntry) continue;

            const distRearBehindClevisMm  = leadLenMm + (k + 1) * pitchMm;      // <-- 16.50 + (k + 1) * 11.50 = 28.00 + k * 11.50 mm
            const distFrontBehindClevisMm = leadLenMm + k * pitchMm;            // <-- Front coupling bore at Y_local_SU = -11.50 mm
            const sFrontOutwardFromThroat = exposedMm - distFrontBehindClevisMm;
            const uRearFromTrunnionMm     = alongMm - distRearBehindClevisMm;
            const shouldShow              = (sFrontOutwardFromThroat >= -pitchMm) && (uRearFromTrunnionMm >= -rearLimitMm);

            if (shouldShow) {
                const pLinkRig = pClevis.clone().addScaledVector(dChain, -(distRearBehindClevisMm * 0.001));
                Na__DlSsotRig__SetNodeRigPose(rig, lnkEntry, pLinkRig, qEtrPose);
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
    // Every point and axis is in the rig frame.
    // ------------------------------------------------------------
    function Na__DlSsotRig__SolveManualScrewjack(rig, mech) {
        const nodeMap           = rig.nodeMap;
        const barrelEntry       = mech.outerBarrelUid ? nodeMap.get(mech.outerBarrelUid) : null;
        const spindleEntry      = mech.threadedSpindleUid ? nodeMap.get(mech.threadedSpindleUid) : null;
        const innerSpindleEntry = mech.innerSpindleUid ? nodeMap.get(mech.innerSpindleUid) : null;
        const swivelHeadEntry   = mech.swivelHeadUid ? nodeMap.get(mech.swivelHeadUid) : null;
        const sashClevisEntry   = mech.sashClevisUid ? nodeMap.get(mech.sashClevisUid) : null;
        if (!barrelEntry && !spindleEntry && !innerSpindleEntry && !swivelHeadEntry && !sashClevisEntry) return;

        const pTrunnion = mech.trunnionRigM;
        const pClevis   = Na__DlSsotRig__ResolveSashPinRigM(
            rig,
            sashClevisEntry,
            mech.sashPivotLocalM,
            mech.clevisClosedRigM,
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
            const bPosRig = pTrunnion.clone().addScaledVector(mech.axisT, mech.barrelLateralOffsetM || 0.0);
            Na__DlSsotRig__SetNodeRigPose(rig, barrelEntry, bPosRig, qBarrel);
        }

        // 2. Optional rig-frame pitching clevis link (default false: 30_2064 L-angle stays flush on VentSashLeaf)
        if (sashClevisEntry && mech.pitchSashBracket) {
            Na__DlSsotRig__SetNodeRigPose(rig, sashClevisEntry, pClevis, qBarrel);
        }

        // 2B. Rev 04 Item 3: Non-spinning upper clevis swivel head (30_2066) pinned at P_clevis(theta) (spinRad === 0.0 ALWAYS)
        if (swivelHeadEntry) {
            Na__DlSsotRig__SetNodeRigPose(rig, swivelHeadEntry, pClevis, qBarrel);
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

        const pOuterRig      = hasInnerStage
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
            Na__DlSsotRig__SetNodeRigPose(rig, spindleEntry, pOuterRig, qOuter);
        }

        if (innerSpindleEntry) {
            const yInner     = mech.innerPointsPositiveZ ? downAxis : uHat;
            const zInner     = new THREE.Vector3().crossVectors(mech.axisT, yInner).normalize();
            const qAimedIn   = new THREE.Quaternion().setFromRotationMatrix(
                new THREE.Matrix4().makeBasis(mech.axisT, yInner, zInner)
            );
            const qInnerSpin = new THREE.Quaternion().setFromAxisAngle(uHat, innerSpinRad);
            const qInner     = qInnerSpin.multiply(qAimedIn);
            Na__DlSsotRig__SetNodeRigPose(rig, innerSpindleEntry, pClevis, qInner);
        }

        // Analytical coaxiality & clevis convergence check (0.000 mm drift)
        const pOnShaftAtTrunnion = pClevis.clone().addScaledVector(downAxis, lenM);
        const pClevisFromStages  = pOuterRig.clone().addScaledVector(uHat, stage2TravelMm * 0.001);
        const driftMm            = Math.max(
            pOnShaftAtTrunnion.distanceTo(pTrunnion) * 1000.0,
            pClevisFromStages.distanceTo(pClevis) * 1000.0
        );

        const boundCasJoint       = mech.casementJointId ? rig.joints.get(mech.casementJointId) : null;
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


    // HELPER FUNCTION | Solve Any One Mechanism by Its Type
    // ------------------------------------------------------------
    function Na__DlSsotRig__SolveMechanism(rig, mech) {
        if (!mech) return;
        if (mech.type === 'PegStayLinkage') {
            Na__DlSsotRig__SolvePegStay(rig, mech);
        } else if (mech.type === 'SlidingStayLinkage') {
            Na__DlSsotRig__SolveSlidingStay(rig, mech);
        } else if (mech.type === 'FastenerLatch') {
            Na__DlSsotRig__SolveFastener(rig, mech);
        } else if (mech.type === 'EtrChainActuatorLinkage') {
            Na__DlSsotRig__SolveEtrChainActuator(rig, mech);
        } else if (mech.type === 'ManualScrewjackLinkage') {
            Na__DlSsotRig__SolveManualScrewjack(rig, mech);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Joint, Linkage & Explode Pose Application
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Recompute All Node Transforms From Current Joint Angles + Linkages + Explode
    // ------------------------------------------------------------
    function Na__DlSsotRig__ApplyAllTransforms(rig) {
        if (rig.disposed || !rig.nodeMap) return;

        const explode = rig.explodeFactor;

        // 1. Reset every node to its base position + explode offset, base quaternion & base visibility
        for (const entry of rig.nodeMap.values()) {
            entry.object3d.position.copy(entry.basePos).addScaledVector(entry.explodeVecM, explode);
            entry.object3d.quaternion.copy(entry.baseQuat);
            if (entry.hiddenByMechanism) {
                entry.object3d.visible  = true;
                entry.hiddenByMechanism = false;
            }
        }

        // 2. Apply primary HingePivot or LinearSlide joints around exact parent-frame pivot point
        for (const j of rig.joints.values()) {
            if (j.isVirtual) continue;
            const targetEntry = rig.nodeMap.get(j.targetUid);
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

        Na__DlSsotRig__RefreshFrame(rig);                                       // <-- Matrices of the whole detail, and the Root inverse, read afresh

        // 3. Solve closed-loop Roof Vent, Stays & Fastener mechanisms when assembled (explode == 0)
        if (explode <= 0.01 && rig.mechanisms.length > 0) {
            for (let m = 0; m < rig.mechanisms.length; m++) {
                Na__DlSsotRig__SolveMechanism(rig, rig.mechanisms[m]);
            }
        }

        const host = rig.host;
        if (typeof host.OnPoseApplied === 'function') host.OnPoseApplied();
        if (typeof host.RequestRender === 'function') host.RequestRender();
        if (typeof host.OnPoseChange === 'function') {
            host.OnPoseChange(Na__DlSsotRig__GetSnapshot(rig));
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Start a Single Smooth Joint Tween After Optional Delay
    // ------------------------------------------------------------
    function Na__DlSsotRig__AnimateJointTo(rig, jointId, targetVal, durationMs, delayMs, preScaled) {
        const j = rig.joints.get(jointId);
        if (!j) return;
        const clamped = Math.max(j.minValue, Math.min(j.maxValue, Number(targetVal) || 0));
        const rawDur  = Math.max(120, Number(durationMs) || j.baseDurationMs || 520);
        const rawDly  = Math.max(0, Number(delayMs) || 0);
        const dur     = preScaled ? rawDur : Math.max(160, Na__DlSsot__ScaleAnimMs(rawDur));
        const dly     = preScaled ? rawDly : Na__DlSsot__ScaleAnimMs(rawDly);

        if (dly <= 1) {
            j.startValue  = j.currentValue;
            j.targetValue = clamped;
            j.durationMs  = dur;
            j.elapsedMs   = 0;
            j.animating   = Math.abs(clamped - j.currentValue) > 0.02;
            if (!j.animating) j.currentValue = clamped;
            Na__DlSsotRig__ApplyAllTransforms(rig);
        } else {
            rig.activeTimelines.push({
                jointId    : jointId,
                targetVal  : clamped,
                durationMs : dur,
                waitMs     : dly
            });
            if (typeof rig.host.RequestRender === 'function') rig.host.RequestRender();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cancel Pending Multi-Stage Cues
    // ------------------------------------------------------------
    function Na__DlSsotRig__ClearTimelines(rig) {
        rig.activeTimelines.length = 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Choreograph Casement Move With Real Fastener & Stay Sequence
    // ------------------------------------------------------------
    function Na__DlSsotRig__ChoreographCasementTo(rig, casJointId, targetDeg, durationMs) {
        const casJoint = rig.joints.get(casJointId);
        if (!casJoint) return;
        Na__DlSsotRig__ClearTimelines(rig);

        const fastMech  = rig.mechanisms.find((m) => m.type === 'FastenerLatch' && m.casementJointId === casJointId);
        const slideMech = rig.mechanisms.find((m) => m.type === 'SlidingStayLinkage' && m.casementJointId === casJointId);
        const clampedT  = Math.max(casJoint.minValue, Math.min(casJoint.maxValue, Number(targetDeg) || 0));
        const casDur    = Math.max(260, Number(durationMs) || 640);
        const fromDeg   = casJoint.currentValue;

        if (clampedT > 0.15) {
            // Opening sequence: 1) Unlatch fastener & loosen sliding thumbwheel -> 2) Swing casement -> 3) Clamp thumbwheel
            let delayCas = 0;
            if (fastMech && fastMech.latchJointId) {
                const lj = rig.joints.get(fastMech.latchJointId);
                if (lj && lj.currentValue < 75.0) {
                    Na__DlSsotRig__AnimateJointTo(rig, fastMech.latchJointId, 90.0, 260, 0);
                    delayCas = 190;
                }
            }
            if (slideMech && slideMech.clampJointId) {
                Na__DlSsotRig__AnimateJointTo(rig, slideMech.clampJointId, 90.0, 220, 0);
                delayCas = Math.max(delayCas, 160);
                Na__DlSsotRig__AnimateJointTo(rig, slideMech.clampJointId, 0.0, 240, delayCas + casDur - 40);
            }
            Na__DlSsotRig__AnimateJointTo(rig, casJointId, clampedT, casDur, delayCas);
        } else {
            // Closing sequence: 1) Loosen thumbwheel if sliding -> 2) Swing casement shut -> 3) Drop fastener latch into keep
            let delayCas = 0;
            if (fastMech && fastMech.latchJointId && fromDeg > 0.2) {
                Na__DlSsotRig__AnimateJointTo(rig, fastMech.latchJointId, 90.0, 160, 0);
            }
            if (slideMech && slideMech.clampJointId && fromDeg > 0.2) {
                Na__DlSsotRig__AnimateJointTo(rig, slideMech.clampJointId, 90.0, 180, 0);
                delayCas = 120;
                Na__DlSsotRig__AnimateJointTo(rig, slideMech.clampJointId, 0.0, 240, delayCas + casDur);
            }
            Na__DlSsotRig__AnimateJointTo(rig, casJointId, 0.0, casDur, delayCas);
            if (fastMech && fastMech.latchJointId) {
                Na__DlSsotRig__AnimateJointTo(rig, fastMech.latchJointId, 0.0, 280, delayCas + casDur - 30);
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Preferred Realistic Open Target Angle Considering Active Stays
    // ------------------------------------------------------------
    function Na__DlSsotRig__PreferredOpenAngle(rig, casJoint) {
        if (!casJoint) return 35.0;
        const pegMech = rig.mechanisms.find((m) => m.type === 'PegStayLinkage' && m.casementJointId === casJoint.id);
        if (pegMech && Array.isArray(pegMech.pegStops) && pegMech.pegStops.length > 0) {
            // Open to comfortable standard stay peg (Hole 4 on Side-Hung ~35 deg; Tip Eye on Top-Hung ~13 deg)
            const idx = pegMech.pegStops.length >= 3 ? (pegMech.pegStops.length - 2) : (pegMech.pegStops.length - 1);
            const isTop = Math.abs((casJoint.rawRecord && casJoint.rawRecord.Joint__AxisSuVector ? casJoint.rawRecord.Joint__AxisSuVector[0] : 0)) > 0.7;
            return isTop ? pegMech.pegStops[pegMech.pegStops.length - 1].angleDeg : pegMech.pegStops[idx].angleDeg;
        }
        const slideMech = rig.mechanisms.find((m) => m.type === 'SlidingStayLinkage' && m.casementJointId === casJoint.id);
        if (slideMech && Number.isFinite(slideMech.recommendedOpenDeg)) {
            return slideMech.recommendedOpenDeg;
        }
        const rvMech = rig.mechanisms.find(
            (m) => (m.type === 'EtrChainActuatorLinkage' || m.type === 'ManualScrewjackLinkage') && m.casementJointId === casJoint.id
        );
        if (rvMech) {
            return casJoint.maxValue;
        }
        return Math.min(casJoint.maxValue, casJoint.maxValue > 50 ? 40.0 : 28.0);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Advance Cues, Joint Tweens and the Explode Tween by One Step
    // ------------------------------------------------------------
    // Returns true while anything moves. dtMs is capped at 24 ms, so a host
    // that wakes after a long idle never jumps a part.
    // ------------------------------------------------------------
    function Na__DlSsotRig__Step(rig, dtMs) {
        if (rig.disposed) return false;
        const stepMs = Math.min(Math.max(0, Number(dtMs) || 0), Na__DlSsotRig__STEP_CAP_MS);
        let moving   = false;

        // Advance delayed multi-stage choreography cues
        const cues = rig.activeTimelines;
        for (let c = cues.length - 1; c >= 0; c--) {
            cues[c].waitMs -= stepMs;
            moving = true;
            if (cues[c].waitMs <= 0) {
                const cue = cues.splice(c, 1)[0];
                Na__DlSsotRig__AnimateJointTo(rig, cue.jointId, cue.targetVal, cue.durationMs, 0, true);
            }
        }

        // Advance active joint tweens
        for (const j of rig.joints.values()) {
            if (!j.animating) continue;
            j.elapsedMs += stepMs;
            const t = Math.min(1.0, j.elapsedMs / Math.max(120, j.durationMs));
            const k = Na__DlSsotRig__EaseInOut(t);
            j.currentValue = j.startValue + (j.targetValue - j.startValue) * k;
            if (t >= 1.0) {
                j.currentValue = j.targetValue;
                j.animating    = false;
            }
            moving = true;
        }

        // Advance smooth explode factor tween (used by View Carousel scene transitions)
        const exTw = rig.explodeTween;
        if (exTw) {
            exTw.elapsedMs += stepMs;
            const t = Math.min(1.0, exTw.elapsedMs / Math.max(120, exTw.durationMs));
            const k = Na__DlSsotRig__EaseInOut(t);
            rig.explodeFactor = exTw.start + (exTw.target - exTw.start) * k;
            if (t >= 1.0) {
                rig.explodeFactor = exTw.target;
                rig.explodeTween  = null;
            }
            moving = true;
        }

        if (moving) Na__DlSsotRig__ApplyAllTransforms(rig);
        return moving;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Binding the Record's Joints and Mechanisms
// -----------------------------------------------------------------------------

    // FUNCTION | Bind One Built Detail's Kinematics Block Into a Rig
    // ------------------------------------------------------------
    function Na__DlSsotRig__Bind(rig) {
        Na__DlSsotRig__ClearTimelines(rig);
        rig.joints.clear();
        rig.mechanisms    = [];
        rig.nodePickMap.clear();
        rig.explodeFactor = 0.0;

        const asmDoc = rig.assemblyDoc;
        const kinBlk = (asmDoc && asmDoc.DetailAssembly__Record__Kinematics) || {};

        rig.hoverPromptsOn = kinBlk.Kinematics__HoverPromptsEnabled !== false;
        rig.explodeEnabled = Boolean(kinBlk.Kinematics__ExplodeEnabled);

        const jointList = kinBlk.Kinematics__Joints || [];
        for (let i = 0; i < jointList.length; i++) {
            const jRec = jointList[i];
            const minV = Number.isFinite(jRec.Joint__MinAngleDeg) ? jRec.Joint__MinAngleDeg : 0;
            const maxV = Number.isFinite(jRec.Joint__MaxAngleDeg) ? jRec.Joint__MaxAngleDeg : 85;
            const defV = Number.isFinite(jRec.Joint__DefaultAngleDeg) ? jRec.Joint__DefaultAngleDeg : 0;

            rig.joints.set(jRec.Joint__Id, {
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
                durationMs        : Na__DlSsot__ScaleAnimMs(jRec.Joint__DurationMs || 650),
                elapsedMs         : 0,
                animating         : false,
                clientInteractive : jRec.Joint__ClientInteractive !== false,
                rawRecord         : jRec
            });
        }

        // Guarantee closed 0 deg rest matrices before capturing closed-loop linkage baselines
        for (const entry of rig.nodeMap.values()) {
            entry.object3d.position.copy(entry.basePos);
            entry.object3d.quaternion.copy(entry.baseQuat);
            entry.object3d.updateMatrix();
        }
        Na__DlSsotRig__RefreshFrame(rig);

        const primaryJointIds = Array.from(rig.joints.values())
            .filter((j) => !j.isVirtual)
            .map((j) => j.id);
        const defaultPrimaryJointId = primaryJointIds[0] || null;

        const buildSagittalBasis = (trunnionSu, upSlopeSu) => {
            const pitchRad = THREE.MathUtils.degToRad(22.5);                    // <-- Only when the record gives no up-slope vector (the vent builder writes one)
            const axisT    = Na__DlCoords__SuAxisToThreeUnit(trunnionSu || [1.0, 0.0, 0.0]);
            const rawU     = Na__DlCoords__SuAxisToThreeUnit(upSlopeSu || [0.0, Math.cos(pitchRad), Math.sin(pitchRad)]);
            const basisU   = rawU.clone().addScaledVector(axisT, -rawU.dot(axisT));
            if (basisU.lengthSq() < 1e-9) basisU.set(0, Math.sin(pitchRad), -Math.cos(pitchRad));
            basisU.normalize();
            const basisV   = new THREE.Vector3().crossVectors(axisT, basisU).normalize();
            return { axisT : axisT, basisU : basisU, basisV : basisV };
        };

        const suPointToRigM = (suMmTuple) => Na__DlCoords__SuMmToThreeMetres(suMmTuple);   // <-- The record's frame IS the rig frame

        // Bind closed-loop hardware mechanisms (Peg Stays, Sliding Stays, Fastener Latches, Roof Vent Linkages)
        const nodeMap  = rig.nodeMap;
        const mechList = kinBlk.Kinematics__Mechanisms || [];
        for (let m = 0; m < mechList.length; m++) {
            const mRec = mechList[m];
            if (!mRec || !mRec.Mech__Type) continue;

            if (mRec.Mech__Type === 'PegStayLinkage') {
                const casJ     = rig.joints.get(mRec.Mech__CasementJointId);
                const pegStops = Na__DlSsotRig__ComputePegStopAngles(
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
                rig.mechanisms.push(mechObj);
                [mechObj.bracketUid, mechObj.knuckleUid, mechObj.armUid, mechObj.pinAUid, mechObj.pinBUid].forEach((uid) => {
                    if (uid) rig.nodePickMap.set(uid, { kind : 'peg_stay', mech : mechObj, casementJointId : mechObj.casementJointId });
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
                rig.mechanisms.push(mechObj);
                [mechObj.bracketUid, mechObj.barUid, mechObj.saddleBaseUid, mechObj.saddleSwivelUid, mechObj.thumbwheelUid, mechObj.restPinUid].forEach((uid) => {
                    if (uid) rig.nodePickMap.set(uid, { kind : 'sliding_stay', mech : mechObj, casementJointId : mechObj.casementJointId });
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
                rig.mechanisms.push(mechObj);
                [mechObj.baseUid, mechObj.handleUid, mechObj.keepUid].forEach((uid) => {
                    if (uid) rig.nodePickMap.set(uid, { kind : 'fastener', mech : mechObj, casementJointId : mechObj.casementJointId });
                });
            } else if (mRec.Mech__Type === 'EtrChainActuatorLinkage') {
                const casJointId    = mRec.Mech__CasementJointId || defaultPrimaryJointId;
                const motorUid      = mRec.Mech__MotorBodyNodeUid || null;
                const sashBrktUid   = mRec.Mech__SashBracketNodeUid || null;
                const leadUid       = mRec.Mech__ChainLeadNodeUid || null;
                const linkUids      = Array.isArray(mRec.Mech__ChainLinkNodeUids) ? mRec.Mech__ChainLinkNodeUids.slice() : [];
                const motorEntry    = motorUid ? nodeMap.get(motorUid) : null;
                const sashBrktEntry = sashBrktUid ? nodeMap.get(sashBrktUid) : null;

                const basis         = buildSagittalBasis(mRec.Mech__TrunnionAxisSuVector, mRec.Mech__UpSlopeSuVector);
                const sashPinLocalM = Na__DlCoords__SuMmToThreeMetres(mRec.Mech__SashPinLocalSuMm || [0.0, 0.0, 0.0]);

                let trunnionRigM = new THREE.Vector3();
                if (Array.isArray(mRec.Mech__TrunnionPivotSuMm)) {
                    trunnionRigM = suPointToRigM(mRec.Mech__TrunnionPivotSuMm);
                } else if (motorEntry && motorEntry.object3d) {
                    trunnionRigM = Na__DlSsotRig__RigPosition(rig, motorEntry.object3d);
                }

                let clevisClosedRigM = new THREE.Vector3();
                if (sashBrktEntry && sashBrktEntry.object3d) {
                    clevisClosedRigM = Na__DlSsotRig__RigPointFromLocal(rig, sashBrktEntry.object3d, sashPinLocalM);
                } else if (Array.isArray(mRec.Mech__SashClevisClosedSuMm)) {
                    clevisClosedRigM = suPointToRigM(mRec.Mech__SashClevisClosedSuMm);
                }

                const perpEccMm   = Number.isFinite(Number(mRec.Mech__PerpEccentricityMm)) ? Number(mRec.Mech__PerpEccentricityMm) : -11.5;
                const pitchMm     = Number.isFinite(Number(mRec.Mech__ChainPitchMm)) ? Number(mRec.Mech__ChainPitchMm) : 11.5;
                const leadLenMm   = Number.isFinite(Number(mRec.Mech__LeadNoseLengthMm))
                    ? Number(mRec.Mech__LeadNoseLengthMm)
                    : (leadUid ? 16.5 : 0.0);
                const throatMm    = Number.isFinite(Number(mRec.Mech__ThroatDistMm)) ? Number(mRec.Mech__ThroatDistMm) : 41.5;
                const rearLimitMm = Number.isFinite(Number(mRec.Mech__CasingRearLimitMm)) ? Number(mRec.Mech__CasingRearLimitMm) : 33.0;

                const d0M     = clevisClosedRigM.clone().sub(trunnionRigM);
                const du0Mm   = d0M.dot(basis.basisU) * 1000.0;
                const dv0Mm   = d0M.dot(basis.basisV) * 1000.0;
                const dist0Mm = Math.hypot(du0Mm, dv0Mm);
                const psi0Rad = Math.atan2(dv0Mm, du0Mm) + Math.asin(Math.max(-1.0, Math.min(1.0, (-perpEccMm) / Math.max(1e-6, dist0Mm))));
                const along0  = Math.sqrt(Math.max(0.0, dist0Mm * dist0Mm - perpEccMm * perpEccMm));

                let motorLateralOffsetM = 0.0;
                if (motorEntry && motorEntry.object3d) {
                    const mRestPos = Na__DlSsotRig__RigPosition(rig, motorEntry.object3d);
                    motorLateralOffsetM = mRestPos.sub(trunnionRigM).dot(basis.axisT);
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
                    trunnionRigM        : trunnionRigM,
                    sashPinLocalM       : sashPinLocalM,
                    clevisClosedRigM    : clevisClosedRigM,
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
                rig.mechanisms.push(mechObj);
                [motorUid, sashBrktUid, leadUid].concat(linkUids).forEach((uid) => {
                    if (uid) rig.nodePickMap.set(uid, { kind : 'etr_actuator', mech : mechObj, casementJointId : casJointId });
                });
            } else if (mRec.Mech__Type === 'ManualScrewjackLinkage') {
                const casJointId        = mRec.Mech__CasementJointId || defaultPrimaryJointId;
                const baseUid           = mRec.Mech__BaseGimbalNodeUid || null;
                const barrelUid         = mRec.Mech__OuterBarrelNodeUid || mRec.Mech__SwivelBarrelNodeUid || null;
                const spindleUid        = mRec.Mech__ThreadedSpindleNodeUid || mRec.Mech__ThreadedRodNodeUid || null;
                const innerSpindleUid   = mRec.Mech__InnerSpindleNodeUid || mRec.Mech__InnerRodNodeUid || null;
                const swivelHeadUid     = mRec.Mech__SwivelHeadNodeUid || mRec.Mech__UpperSwivelHeadNodeUid || null;
                const sashClevisUid     = mRec.Mech__SashClevisNodeUid || mRec.Mech__SashBracketNodeUid || null;

                const baseEntry         = baseUid ? nodeMap.get(baseUid) : null;
                const barrelEntry       = barrelUid ? nodeMap.get(barrelUid) : null;
                const spindleEntry      = spindleUid ? nodeMap.get(spindleUid) : null;
                const innerSpindleEntry = innerSpindleUid ? nodeMap.get(innerSpindleUid) : null;
                const swivelHeadEntry   = swivelHeadUid ? nodeMap.get(swivelHeadUid) : null;
                const sashClevisEntry   = sashClevisUid ? nodeMap.get(sashClevisUid) : null;

                const basis           = buildSagittalBasis(mRec.Mech__TrunnionAxisSuVector, mRec.Mech__UpSlopeSuVector);
                const sashPivotLocalM = Na__DlCoords__SuMmToThreeMetres(mRec.Mech__SashPivotLocalSuMm || mRec.Mech__SashPinLocalSuMm || [0.0, 0.0, 0.0]);

                let trunnionRigM   = new THREE.Vector3();
                const rawTrunSu    = mRec.Mech__BasePivotSuMm || mRec.Mech__TrunnionPivotSuMm;
                if (Array.isArray(rawTrunSu)) {
                    trunnionRigM = suPointToRigM(rawTrunSu);
                } else if (barrelEntry && barrelEntry.object3d) {
                    trunnionRigM = Na__DlSsotRig__RigPosition(rig, barrelEntry.object3d);
                } else if (baseEntry && baseEntry.object3d) {
                    trunnionRigM = Na__DlSsotRig__RigPosition(rig, baseEntry.object3d);
                }

                let clevisClosedRigM = new THREE.Vector3();
                if (sashClevisEntry && sashClevisEntry.object3d) {
                    clevisClosedRigM = Na__DlSsotRig__RigPointFromLocal(rig, sashClevisEntry.object3d, sashPivotLocalM);
                } else if (Array.isArray(mRec.Mech__SashClevisClosedSuMm)) {
                    clevisClosedRigM = suPointToRigM(mRec.Mech__SashClevisClosedSuMm);
                }

                const v0M        = clevisClosedRigM.clone().sub(trunnionRigM);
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
                    const bRestPos = Na__DlSsotRig__RigPosition(rig, barrelEntry.object3d);
                    barrelLateralOffsetM = bRestPos.sub(trunnionRigM).dot(basis.axisT);
                }

                // Detect if a custom spindle asset extends along +Z_SU instead of Modeller 6's canonical -Z_SU
                const detectPositiveZ = (entry) => {
                    if (!entry || !entry.assetDoc || !entry.assetDoc.DetailAsset__Record__Geometry3d) return false;
                    const g3d = entry.assetDoc.DetailAsset__Record__Geometry3d;
                    const vts = g3d.Geometry__VerticesMm || [];
                    if (vts.length === 0) {
                        const mean = g3d.Geometry__VertexMeanMm;                // <-- A lean bundle sends the mean, not the arrays (SsotApiAndPayload)
                        return Array.isArray(mean) ? (Number(mean[2]) || 0) > 10.0 : false;
                    }
                    let sumZ = 0.0;
                    for (let vi = 0; vi < vts.length; vi++) sumZ += Number(vts[vi][2]) || 0.0;
                    return (sumZ / vts.length) > 10.0;
                };

                const boundCasJoint = casJointId ? rig.joints.get(casJointId) : null;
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
                    trunnionRigM            : trunnionRigM,
                    sashPivotLocalM         : sashPivotLocalM,
                    clevisClosedRigM        : clevisClosedRigM,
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
                rig.mechanisms.push(mechObj);
                [baseUid, barrelUid, spindleUid, innerSpindleUid, swivelHeadUid, sashClevisUid].forEach((uid) => {
                    if (uid) rig.nodePickMap.set(uid, { kind : 'manual_screwjack', mech : mechObj, casementJointId : casJointId });
                });
            }
        }

        // The casement joints a person opens: real (not virtual) joints that no mechanism drives as a latch or clamp
        const driverJointIds = new Set();
        rig.mechanisms.forEach((m) => {
            if (m.latchJointId) driverJointIds.add(m.latchJointId);
            if (m.clampJointId) driverJointIds.add(m.clampJointId);
        });
        rig.primaryJointIds = primaryJointIds.filter((id) => !driverJointIds.has(id));

        Na__DlSsotRig__ApplyAllTransforms(rig);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Click-to-Operate Targets and Actions
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve Specific Hardware Mechanism or Ancestor Casement Joint
    // ------------------------------------------------------------
    function Na__DlSsotRig__ResolveTargetForNode(rig, nodeEntry) {
        if (rig.disposed || !nodeEntry) return null;

        // 1. Check direct hardware mechanism pick (Fastener handle, Peg Stay arm/pins, Sliding Stay thumbwheel/bar)
        let cur = nodeEntry;
        while (cur) {
            const pick = rig.nodePickMap.get(cur.uid);
            if (pick) {
                if (pick.kind === 'fastener') {
                    const casJ = rig.joints.get(pick.casementJointId);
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
            cur = cur.parentUid ? rig.nodeMap.get(cur.parentUid) : null;
        }

        // 2. Otherwise walk ancestor chain for primary Casement Hinge Joint
        cur = nodeEntry;
        while (cur) {
            for (const j of rig.joints.values()) {
                if (!j.isVirtual && j.targetUid === cur.uid) {
                    const hasFast = rig.mechanisms.some((m) => m.type === 'FastenerLatch' && m.casementJointId === j.id && m.latched);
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
            cur = cur.parentUid ? rig.nodeMap.get(cur.parentUid) : null;
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Node Entry Behind a Picked Object (This Rig's Own Parts Only)
    // ------------------------------------------------------------
    function Na__DlSsotRig__FindNodeEntry(rig, object3d) {
        let cur = object3d;
        while (cur) {
            const entry = cur.userData ? cur.userData.na_detailNode : null;
            if (entry && entry.uid && rig.nodeMap.get(entry.uid) === entry) return entry;
            if (cur === rig.root) return null;
            cur = cur.parent;
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle Fastener Handle (Unlatch 90 deg <-> Latch 0 deg, Closing Window First If Open)
    // ------------------------------------------------------------
    function Na__DlSsotRig__ToggleFastenerLatch(rig, mechId) {
        const mech = mechId
            ? rig.mechanisms.find((m) => m.id === mechId)
            : rig.mechanisms.find((m) => m.type === 'FastenerLatch');
        if (!mech || !mech.latchJointId) return;

        const casJ   = rig.joints.get(mech.casementJointId);
        const latchJ = rig.joints.get(mech.latchJointId);
        if (!latchJ) return;

        Na__DlSsotRig__ClearTimelines(rig);
        if (casJ && casJ.currentValue > 0.25) {
            // Close casement first, then drop handle into keep
            Na__DlSsotRig__ChoreographCasementTo(rig, casJ.id, 0.0, 580);
            return;
        }

        const nextDeg = (latchJ.currentValue > 35.0) ? 0.0 : 90.0;
        Na__DlSsotRig__AnimateJointTo(rig, latchJ.id, nextDeg, 320, 0);
    }
    // ------------------------------------------------------------


    // FUNCTION | Cycle to the Next Peg Stay Notch (Shut After the Last)
    // ------------------------------------------------------------
    function Na__DlSsotRig__CyclePegStayStop(rig, mechId) {
        const mech = mechId
            ? rig.mechanisms.find((m) => m.id === mechId)
            : rig.mechanisms.find((m) => m.type === 'PegStayLinkage');
        if (!mech) return;

        const casJ  = rig.joints.get(mech.casementJointId);
        const stops = mech.pegStops || [];
        if (!casJ || !stops.length) return;

        const curDeg = casJ.currentValue;
        for (let i = 0; i < stops.length; i++) {
            if (stops[i].angleDeg > curDeg + 1.5) {
                Na__DlSsotRig__ChoreographCasementTo(rig, casJ.id, stops[i].angleDeg, 480);
                return;
            }
        }
        Na__DlSsotRig__ChoreographCasementTo(rig, casJ.id, 0.0, 580);
    }
    // ------------------------------------------------------------


    // FUNCTION | Smoothly Toggle Casement or Virtual Joint Open / Shut
    // ------------------------------------------------------------
    function Na__DlSsotRig__ToggleJoint(rig, jointId) {
        const j = rig.joints.get(jointId);
        if (!j) return;

        if (!j.isVirtual) {
            const openDeg = Na__DlSsotRig__PreferredOpenAngle(rig, j);
            const target  = (j.currentValue > 2.0) ? j.minValue : openDeg;
            Na__DlSsotRig__ChoreographCasementTo(rig, jointId, target, j.baseDurationMs || 640);
            return;
        }

        const midPoint = (j.minValue + j.maxValue) * 0.5;
        const nextVal  = (j.currentValue > midPoint * 0.35) ? j.minValue : j.maxValue;
        Na__DlSsotRig__AnimateJointTo(rig, jointId, nextVal, j.baseDurationMs || 340, 0);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Execute Clicked Hardware or Casement Interaction
    // ------------------------------------------------------------
    function Na__DlSsotRig__ExecuteAction(rig, action) {
        if (!action || rig.disposed) return;
        if (action.kind === 'fastener') {
            Na__DlSsotRig__ToggleFastenerLatch(rig, action.mech.id);
        } else if (action.kind === 'peg_stay') {
            Na__DlSsotRig__CyclePegStayStop(rig, action.mech.id);
        } else if (action.kind === 'sliding_stay' || action.kind === 'etr_actuator' || action.kind === 'manual_screwjack') {
            Na__DlSsotRig__ToggleJoint(rig, action.mech.casementJointId);
        } else if (action.kind === 'casement' && action.joint) {
            Na__DlSsotRig__ToggleJoint(rig, action.joint.id);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Engage or Release Night-Vent Trickle Position (Slot 2 on Wedge Keep)
    // ------------------------------------------------------------
    function Na__DlSsotRig__TriggerNightVent(rig) {
        const mech = rig.mechanisms.find((m) => m.type === 'FastenerLatch' && m.style === 'night_vent');
        if (!mech) return false;

        const casJ = rig.joints.get(mech.casementJointId);
        if (!casJ) return false;

        Na__DlSsotRig__ClearTimelines(rig);
        if (mech.nightVentActive) {
            Na__DlSsotRig__AnimateJointTo(rig, mech.latchJointId, 90.0, 220, 0);
            Na__DlSsotRig__AnimateJointTo(rig, casJ.id, 0.0, 320, 180);
            Na__DlSsotRig__AnimateJointTo(rig, mech.latchJointId, 0.0, 240, 480);
            return false;
        }

        // Lift handle clear -> crack casement to exact Slot 2 angle -> drop Slot 2 over Wedge Keep spur
        Na__DlSsotRig__AnimateJointTo(rig, mech.latchJointId, 90.0, 240, 0);
        Na__DlSsotRig__AnimateJointTo(rig, casJ.id, mech.nightVentAngleDeg, 380, 190);
        Na__DlSsotRig__AnimateJointTo(rig, mech.latchJointId, 0.0, 260, 560);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Jump Directly to a Peg Stay Notch (0 Shuts)
    // ------------------------------------------------------------
    function Na__DlSsotRig__StepPegHole(rig, pegStopIndex, mechId) {
        const mech = mechId
            ? rig.mechanisms.find((m) => m.id === mechId)
            : rig.mechanisms.find((m) => m.type === 'PegStayLinkage');
        if (!mech) return;

        const stops = mech.pegStops || [];
        if (pegStopIndex <= 0 || !stops.length) {
            Na__DlSsotRig__ChoreographCasementTo(rig, mech.casementJointId, 0.0, 560);
            return;
        }
        const clampedIdx = Math.min(stops.length, Math.max(1, Math.round(pegStopIndex))) - 1;
        Na__DlSsotRig__ChoreographCasementTo(rig, mech.casementJointId, stops[clampedIdx].angleDeg, 560);
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Exact Joint Angle/Position Immediately (Slider, Scene Pose, or MCP)
    // ------------------------------------------------------------
    function Na__DlSsotRig__SetJointValue(rig, jointId, valueDeg) {
        Na__DlSsotRig__ClearTimelines(rig);
        const j = rig.joints.get(jointId);
        if (!j) return;
        j.animating    = false;
        j.currentValue = Math.max(j.minValue, Math.min(j.maxValue, Number(valueDeg) || 0));
        j.targetValue  = j.currentValue;
        Na__DlSsotRig__ApplyAllTransforms(rig);
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Exploded View Factor Immediately (0.0 .. 1.0)
    // ------------------------------------------------------------
    function Na__DlSsotRig__SetExplodeFactor(rig, factor) {
        rig.explodeTween  = null;
        rig.explodeFactor = Math.max(0.0, Math.min(1.0, Number(factor) || 0));
        Na__DlSsotRig__ApplyAllTransforms(rig);
    }
    // ------------------------------------------------------------


    // FUNCTION | Smoothly Animate Joints & Explode Factor Toward a Saved Scene Pose
    // ------------------------------------------------------------
    function Na__DlSsotRig__TransitionToScenePose(rig, jointPoses, targetExplode, durationMs) {
        const rawDur    = Math.max(220, Number(durationMs) || 920);
        const scaledDur = Math.max(293, Na__DlSsot__ScaleAnimMs(rawDur));
        const poses     = jointPoses || {};
        Na__DlSsotRig__ClearTimelines(rig);

        Object.keys(poses).forEach((jid) => {
            Na__DlSsotRig__AnimateJointTo(rig, jid, poses[jid], scaledDur, 0, true);
        });

        if (Number.isFinite(targetExplode)) {
            const clampedEx = Math.max(0.0, Math.min(1.0, Number(targetExplode)));
            if (Math.abs(clampedEx - rig.explodeFactor) > 0.005) {
                rig.explodeTween = {
                    start      : rig.explodeFactor,
                    target     : clampedEx,
                    durationMs : scaledDur,
                    elapsedMs  : 0
                };
                if (typeof rig.host.RequestRender === 'function') rig.host.RequestRender();
            } else {
                rig.explodeTween  = null;
                rig.explodeFactor = clampedEx;
                Na__DlSsotRig__ApplyAllTransforms(rig);
            }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Stop Every Moving Part Where It Stands
    // ------------------------------------------------------------
    // Pending cues are dropped, each tweening joint is held at its present
    // angle and the explode tween at its present factor, so nothing moves
    // under a pointer that is trying to pick a part.
    // ------------------------------------------------------------
    function Na__DlSsotRig__StopAnimations(rig) {
        Na__DlSsotRig__ClearTimelines(rig);
        let changed = false;
        for (const j of rig.joints.values()) {
            if (!j.animating) continue;
            j.animating   = false;
            j.targetValue = j.currentValue;
            changed       = true;
        }
        if (rig.explodeTween) {
            rig.explodeTween = null;
            changed = true;
        }
        if (changed) Na__DlSsotRig__ApplyAllTransforms(rig);
        return changed;
    }
    // ------------------------------------------------------------


    // FUNCTION | Snapshot Current Joint Angles, Hardware Mechanisms & Explode Factor
    // ------------------------------------------------------------
    function Na__DlSsotRig__GetSnapshot(rig) {
        const joints = [];
        for (const j of rig.joints.values()) {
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

        const mechs = rig.mechanisms.map((m) => ({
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
            explodeEnabled : rig.explodeEnabled,
            explodeFactor  : Math.round(rig.explodeFactor * 100) / 100
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Public Rig (Contract API)
// -----------------------------------------------------------------------------

    // FUNCTION | Create One Kinematics Rig for One Built Detail
    // ------------------------------------------------------------
    // built : the result of Na__DlSsot__BuildDetailObject3d (Root, NodesByUid,
    //         AssemblyDoc). The rig reads the record's Kinematics block.
    // host  : {
    //   RequestRender()          ask the host to draw a frame (on-demand loops)
    //   AddFrameCallback(fn)     optional: the rig registers fn(dtMs) -> moving
    //   RemoveFrameCallback(fn)  optional: undone on Dispose
    //   OnPoseApplied()          optional: after every pose (the Detail Library
    //                            invalidates its profile-lines cache here)
    //   OnPoseChange(snapshot)   optional: after every pose, with GetSnapshot()
    // }
    // Without AddFrameCallback the host calls rig.Update(nowMs) each frame it
    // draws and keeps drawing while it returns true.
    // ------------------------------------------------------------
    function Na__DlSsot__CreateKinematicsRig(built, host) {
        if (!built || !built.Root || !built.NodesByUid) {
            throw new Error('[DlSsot] CreateKinematicsRig needs a built detail (Root and NodesByUid)');
        }

        const rig = {
            built           : built,
            host            : host || {},
            root            : built.Root,
            nodeMap         : built.NodesByUid,
            assemblyDoc     : built.AssemblyDoc || null,
            joints          : new Map(),                                        // <-- jointId -> runtime joint state
            mechanisms      : [],                                               // <-- Solved closed-loop stay, fastener and vent linkages
            nodePickMap     : new Map(),                                        // <-- nodeUid -> { kind, mech, casementJointId }
            activeTimelines : [],                                               // <-- Scheduled multi-stage choreography cues
            primaryJointIds : [],
            explodeFactor   : 0.0,
            explodeEnabled  : false,
            explodeTween    : null,
            hoverPromptsOn  : true,
            rootInv         : new THREE.Matrix4(),
            lastNowMs       : null,
            frameFn         : null,
            disposed        : false
        };

        Na__DlSsotRig__Bind(rig);

        const primaryJoints = () => rig.primaryJointIds.map((id) => rig.joints.get(id)).filter(Boolean);

        const isOpen = () => primaryJoints().some((j) => {
            const v = j.animating ? j.targetValue : j.currentValue;
            return v > j.minValue + 0.5;
        }) || rig.activeTimelines.some((c) => {
            const j = rig.joints.get(c.jointId);
            return j && rig.primaryJointIds.indexOf(c.jointId) >= 0 && c.targetVal > j.minValue + 0.5;
        });

        const api = {
            // --- Contract API ---------------------------------------------
            Toggle          : () => { if (isOpen()) api.Shut(); else api.Open(); },
            Open            : () => {
                primaryJoints().forEach((j) => {
                    Na__DlSsotRig__ChoreographCasementTo(rig, j.id, Na__DlSsotRig__PreferredOpenAngle(rig, j), j.baseDurationMs || 640);
                });
            },
            Shut            : () => {
                primaryJoints().forEach((j) => {
                    Na__DlSsotRig__ChoreographCasementTo(rig, j.id, j.minValue, j.baseDurationMs || 640);
                });
            },
            IsOpen          : isOpen,
            IsMoving        : () => rig.activeTimelines.length > 0
                                 || Boolean(rig.explodeTween)
                                 || Array.from(rig.joints.values()).some((j) => j.animating),
            SetOpenFraction : (f) => {
                const frac = Math.max(0.0, Math.min(1.0, Number(f) || 0));
                Na__DlSsotRig__ClearTimelines(rig);
                primaryJoints().forEach((j) => {
                    j.animating    = false;
                    j.currentValue = j.minValue + (j.maxValue - j.minValue) * frac;
                    j.targetValue  = j.currentValue;
                });
                Na__DlSsotRig__ApplyAllTransforms(rig);
            },
            Update          : (nowMs) => {
                const now  = Number(nowMs);
                const last = rig.lastNowMs;
                rig.lastNowMs = Number.isFinite(now) ? now : null;
                const dt = (Number.isFinite(now) && Number.isFinite(last)) ? Math.max(0, now - last) : 16;
                return Na__DlSsotRig__Step(rig, dt);
            },
            ResolvePick     : (object3d) => {
                const entry  = Na__DlSsotRig__FindNodeEntry(rig, object3d);
                const action = entry ? Na__DlSsotRig__ResolveTargetForNode(rig, entry) : null;
                if (!action) return null;
                return {
                    Action            : action,
                    PromptText        : rig.hoverPromptsOn ? action.prompt : '',
                    NodeEntry         : entry,
                    ClientInteractive : action.clientInteractive !== false
                };
            },
            HandleClick     : (object3d) => {
                const pick = api.ResolvePick(object3d);
                if (!pick) return false;
                Na__DlSsotRig__ExecuteAction(rig, pick.Action);
                return true;
            },
            StopAnimations  : () => Na__DlSsotRig__StopAnimations(rig),
            Dispose         : () => {
                if (rig.disposed) return;
                Na__DlSsotRig__ClearTimelines(rig);
                if (rig.frameFn && typeof rig.host.RemoveFrameCallback === 'function') {
                    rig.host.RemoveFrameCallback(rig.frameFn);
                }
                rig.frameFn  = null;
                rig.disposed = true;
            },

            // --- Helpers (the Detail Library viewer's adapter uses these) -
            Step                  : (dtMs) => Na__DlSsotRig__Step(rig, dtMs),
            Owns                  : (object3d) => Boolean(Na__DlSsotRig__FindNodeEntry(rig, object3d)),
            FindNodeEntry         : (object3d) => Na__DlSsotRig__FindNodeEntry(rig, object3d),
            ResolveTargetForNode  : (nodeEntry) => Na__DlSsotRig__ResolveTargetForNode(rig, nodeEntry),
            ExecuteAction         : (action) => Na__DlSsotRig__ExecuteAction(rig, action),
            AnimateJointTo        : (jointId, targetVal, durationMs, delayMs, preScaled) => Na__DlSsotRig__AnimateJointTo(rig, jointId, targetVal, durationMs, delayMs, preScaled),
            ToggleJoint           : (jointId) => Na__DlSsotRig__ToggleJoint(rig, jointId),
            ChoreographCasementTo : (jointId, targetDeg, durationMs) => Na__DlSsotRig__ChoreographCasementTo(rig, jointId, targetDeg, durationMs),
            ToggleFastenerLatch   : (mechId) => Na__DlSsotRig__ToggleFastenerLatch(rig, mechId),
            TriggerNightVent      : () => Na__DlSsotRig__TriggerNightVent(rig),
            StepPegHole           : (pegStopIndex, mechId) => Na__DlSsotRig__StepPegHole(rig, pegStopIndex, mechId),
            CyclePegStayStop      : (mechId) => Na__DlSsotRig__CyclePegStayStop(rig, mechId),
            SetJointValue         : (jointId, valueDeg) => Na__DlSsotRig__SetJointValue(rig, jointId, valueDeg),
            SetExplodeFactor      : (factor) => Na__DlSsotRig__SetExplodeFactor(rig, factor),
            TransitionToScenePose : (jointPoses, targetExplode, durationMs) => Na__DlSsotRig__TransitionToScenePose(rig, jointPoses, targetExplode, durationMs),
            ApplyPose             : () => Na__DlSsotRig__ApplyAllTransforms(rig),
            SolveMechanism        : (mech) => Na__DlSsotRig__SolveMechanism(rig, mech),
            GetSnapshot           : () => Na__DlSsotRig__GetSnapshot(rig),
            HoverPromptsEnabled   : () => rig.hoverPromptsOn,
            PrimaryJointIds       : () => rig.primaryJointIds.slice(),
            Mechanisms            : () => rig.mechanisms,
            Joints                : () => rig.joints,
            Built                 : built,
            Root                  : built.Root
        };

        if (typeof rig.host.AddFrameCallback === 'function') {
            rig.frameFn = (dtMs) => Na__DlSsotRig__Step(rig, dtMs);
            rig.host.AddFrameCallback(rig.frameFn);
        }

        return api;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlSsot__ANIM_SPEED_SCALE,
        Na__DlSsot__ScaleAnimMs,
        Na__DlSsot__CreateKinematicsRig
    };

// endregion -------------------------------------------------------------------
