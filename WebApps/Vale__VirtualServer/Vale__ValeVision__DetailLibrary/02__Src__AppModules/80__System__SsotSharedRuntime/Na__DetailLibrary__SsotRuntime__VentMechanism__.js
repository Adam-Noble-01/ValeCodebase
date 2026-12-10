// =============================================================================
// VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: THE VENT MECHANISM MARCH
// =============================================================================
//
// FILE       : Na__DetailLibrary__SsotRuntime__VentMechanism__.js
// NAMESPACE  : Na__DlSsot (exports), Na__DlSsotVm (internal)
// MODULE     : SsotSharedRuntime - One March for Every Output (D42)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The ONE place a roof vent's mechanism is posed: the ETR chain
//              actuator (casing, lead nose, every stored chain link shown or
//              hidden) and the Manual brass screwjack winder (barrel, outer
//              and inner spindles, swivel head, sash clevis), for an opening
//              angle. No three.js and no DOM, so Node imports it.
//              1. Na__DlSsot__PoseVentSuMm(resolved, angleDeg, opts): the whole
//                 vent posed in SketchUp mm, from what ResolveDetailSuMm
//                 returns. The Lantern's SketchUp export calls it.
//              2. The march core (setup and march for each mechanism), frame
//                 and unit free: the kinematics rig calls it with its own
//                 three.js metre vectors, the SketchUp-mm pose with SketchUp
//                 mm vectors. Nothing else copies the march.
// CREATED    : 09-Dec-2026
//
// -----------------------------------------------------------------------------
//
// THE ARITHMETIC (read this before changing any line here):
// - The vector helpers below repeat three.js r184's Vector3 maths operation
//   for operation (dot x, y, z in that order; normalize multiplies by
//   1 / (length || 1); addScaledVector adds v * s). The rig feeds its own
//   Vector3s through them, so its poses stay the same to the last bit as
//   before the march moved here. Never "tidy" an expression: a reordered sum
//   changes the bits, and the rig's bit-for-bit proof fails.
// - Units: U.ToMm turns a caller length into mm (the rig: 1000.0, metres),
//   U.FromMm turns mm into a caller length (the rig: 0.001). SketchUp mm uses
//   1 and 1, which multiply exactly.
// - Frames: the core never assumes an axis. The rig works in its Root frame
//   (three.js, Y up), the SketchUp pose in the detail's SketchUp frame (Z up).
//   Both are proper rotations of each other, so every cross product agrees.
// - A part's rotation comes back as the images of the asset's three.js local
//   axes (X, Y = SketchUp local +Z, Z = SketchUp local -Y), the rig's
//   makeBasis order. The SketchUp pose turns them into SketchUp columns
//   (X, -Z, Y) at the boundary, in one named function.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 09-Dec-2026 - (D42, DATUM v1.36)
// - Created. The ETR and Manual solvers' setup and march moved here from
//   Na__DetailLibrary__SsotRuntime__KinematicsRig__.js, which now calls them
//   (its poses proved bit for bit the same, every 0.5 degree, ETR and
//   Manual, 1, 2 and 3 bays). Na__DlSsot__PoseVentSuMm added for outputs
//   that make no rig (the Lantern's SketchUp export and drawings).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Vector Helpers (three.js r184 Vector3 Arithmetic, Plain Objects)
// -----------------------------------------------------------------------------

    const Na__DlSsotVm__RAD2DEG = 180 / Math.PI;                                // <-- three.js MathUtils RAD2DEG
    const Na__DlSsotVm__DEG2RAD = Math.PI / 180;                                // <-- three.js MathUtils DEG2RAD

    function Na__DlSsotVm__V(x, y, z) { return { x : x, y : y, z : z }; }
    function Na__DlSsotVm__Copy(a) { return { x : a.x, y : a.y, z : a.z }; }
    function Na__DlSsotVm__Sub(a, b) { return { x : a.x - b.x, y : a.y - b.y, z : a.z - b.z }; }
    function Na__DlSsotVm__AddScaled(a, v, s) { return { x : a.x + v.x * s, y : a.y + v.y * s, z : a.z + v.z * s }; }
    function Na__DlSsotVm__Scale(a, s) { return { x : a.x * s, y : a.y * s, z : a.z * s }; }
    function Na__DlSsotVm__Negate(a) { return { x : -a.x, y : -a.y, z : -a.z }; }
    function Na__DlSsotVm__Dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
    function Na__DlSsotVm__LengthSq(a) { return a.x * a.x + a.y * a.y + a.z * a.z; }
    function Na__DlSsotVm__Length(a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
    function Na__DlSsotVm__Normalize(a) { return Na__DlSsotVm__Scale(a, 1 / (Na__DlSsotVm__Length(a) || 1)); }
    function Na__DlSsotVm__Distance(a, b) {
        const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    function Na__DlSsotVm__Cross(a, b) {
        const ax = a.x, ay = a.y, az = a.z;
        const bx = b.x, by = b.y, bz = b.z;
        return { x : ay * bz - az * by, y : az * bx - ax * bz, z : ax * by - ay * bx };
    }
    function Na__DlSsotVm__ToArray(a) { return [a.x, a.y, a.z]; }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The March Core: Record Numbers, Setup and March (Frame and Unit Free)
// -----------------------------------------------------------------------------

    // FUNCTION | The ETR Record's Numbers, With the Rig's Defaults
    // ------------------------------------------------------------
    function Na__DlSsot__VentReadEtrRecord(mRec) {
        const leadUid = mRec.Mech__ChainLeadNodeUid || null;
        return {
            PerpEccentricityMm : Number.isFinite(Number(mRec.Mech__PerpEccentricityMm)) ? Number(mRec.Mech__PerpEccentricityMm) : -11.5,
            ChainPitchMm       : Number.isFinite(Number(mRec.Mech__ChainPitchMm)) ? Number(mRec.Mech__ChainPitchMm) : 11.5,
            LeadNoseLengthMm   : Number.isFinite(Number(mRec.Mech__LeadNoseLengthMm))
                ? Number(mRec.Mech__LeadNoseLengthMm)
                : (leadUid ? 16.5 : 0.0),
            ThroatDistMm       : Number.isFinite(Number(mRec.Mech__ThroatDistMm)) ? Number(mRec.Mech__ThroatDistMm) : 41.5,
            CasingRearLimitMm  : Number.isFinite(Number(mRec.Mech__CasingRearLimitMm)) ? Number(mRec.Mech__CasingRearLimitMm) : 33.0
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Manual Record's Numbers, With the Rig's Defaults
    // ------------------------------------------------------------
    function Na__DlSsot__VentReadManualRecord(mRec) {
        const threadLead = Number.isFinite(Number(mRec.Mech__ThreadLeadMm)) && Number(mRec.Mech__ThreadLeadMm) > 0
            ? Number(mRec.Mech__ThreadLeadMm)
            : 2.0;
        const stage1Frac = Number.isFinite(Number(mRec.Mech__Stage1Fraction))
            ? Number(mRec.Mech__Stage1Fraction)
            : 0.50;
        const stage2Frac = Number.isFinite(Number(mRec.Mech__Stage2Fraction))
            ? Number(mRec.Mech__Stage2Fraction)
            : (1.0 - stage1Frac);
        return {
            ThreadLeadMm     : threadLead,
            Stage1Fraction   : stage1Frac,
            Stage2Fraction   : stage2Frac,
            PitchSashBracket : Boolean(mRec.Mech__PitchSashBracket)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Does a Spindle Asset Extend Along +Z (SketchUp Local) Rather Than -Z
    // ------------------------------------------------------------
    // assetDoc : the part's asset document. A lean bundle sends the vertex
    //            mean, not the arrays (SsotApiAndPayload).
    // ------------------------------------------------------------
    function Na__DlSsot__VentSpindlePointsPositiveZ(assetDoc) {
        if (!assetDoc || !assetDoc.DetailAsset__Record__Geometry3d) return false;
        const g3d = assetDoc.DetailAsset__Record__Geometry3d;
        const vts = g3d.Geometry__VerticesMm || [];
        if (vts.length === 0) {
            const mean = g3d.Geometry__VertexMeanMm;
            return Array.isArray(mean) ? (Number(mean[2]) || 0) > 10.0 : false;
        }
        let sumZ = 0.0;
        for (let vi = 0; vi < vts.length; vi++) sumZ += Number(vts[vi][2]) || 0.0;
        return (sumZ / vts.length) > 10.0;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Sagittal Basis of a Vent Mechanism (Caller's Frame)
    // ------------------------------------------------------------
    // axisT     : the trunnion axis, already a unit vector in the caller's frame
    // rawU      : the up-slope direction, already a unit vector
    // fallbackU : the caller's up-slope when rawU lies along axisT
    // Returns { axisT, basisU, basisV } (plain { x, y, z }).
    // ------------------------------------------------------------
    function Na__DlSsot__VentSagittalBasis(axisT, rawU, fallbackU) {
        let basisU = Na__DlSsotVm__AddScaled(rawU, axisT, -Na__DlSsotVm__Dot(rawU, axisT));
        if (Na__DlSsotVm__LengthSq(basisU) < 1e-9) basisU = Na__DlSsotVm__Copy(fallbackU);
        basisU = Na__DlSsotVm__Normalize(basisU);
        const basisV = Na__DlSsotVm__Normalize(Na__DlSsotVm__Cross(axisT, basisU));
        return { axisT : Na__DlSsotVm__Copy(axisT), basisU : basisU, basisV : basisV };
    }
    // ------------------------------------------------------------


    // FUNCTION | The ETR Linkage's Closed Baseline (psi0 and along0)
    // ------------------------------------------------------------
    function Na__DlSsot__VentSetupEtr(trunnion, clevisClosed, basis, perpEccMm, U) {
        const d0      = Na__DlSsotVm__Sub(clevisClosed, trunnion);
        const du0Mm   = Na__DlSsotVm__Dot(d0, basis.basisU) * U.ToMm;
        const dv0Mm   = Na__DlSsotVm__Dot(d0, basis.basisV) * U.ToMm;
        const dist0Mm = Math.hypot(du0Mm, dv0Mm);
        const psi0Rad = Math.atan2(dv0Mm, du0Mm) + Math.asin(Math.max(-1.0, Math.min(1.0, (-perpEccMm) / Math.max(1e-6, dist0Mm))));
        const along0  = Math.sqrt(Math.max(0.0, dist0Mm * dist0Mm - perpEccMm * perpEccMm));
        return { Psi0Rad : psi0Rad, Along0Mm : along0 };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Manual Linkage's Closed Baseline (Closed Length and psi0)
    // ------------------------------------------------------------
    function Na__DlSsot__VentSetupManual(trunnion, clevisClosed, basis, U) {
        const v0        = Na__DlSsotVm__Sub(clevisClosed, trunnion);
        const closedLen = Math.max(1e-6, Na__DlSsotVm__Length(v0) * U.ToMm);
        const du0Mm     = Na__DlSsotVm__Dot(v0, basis.basisU) * U.ToMm;
        const dv0Mm     = Na__DlSsotVm__Dot(v0, basis.basisV) * U.ToMm;
        return { ClosedLengthMm : closedLen, Psi0Rad : Math.atan2(dv0Mm, du0Mm) };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Part's Rest Offset Along the Trunnion Axis (Caller's Units)
    // ------------------------------------------------------------
    function Na__DlSsot__VentLateralOffset(restPos, trunnion, axisT) {
        return Na__DlSsotVm__Dot(Na__DlSsotVm__Sub(restPos, trunnion), axisT);
    }
    // ------------------------------------------------------------


    // FUNCTION | March the ETR Chain Actuator for One Clevis Position
    // ------------------------------------------------------------
    // m : { axisT, basisU, basisV, trunnion, perpEccentricityMm, psi0Rad,
    //       along0Mm, chainPitchMm, leadNoseLengthMm, throatDistMm,
    //       casingRearLimitMm, motorLateralOffset (caller's units),
    //       linkPresent [bool, one per record link] }
    // pClevis : the sash clevis pin now, in the caller's frame
    // Returns {
    //   Basis   : { X, Y, Z } images of the parts' three.js local axes,
    //   Casing  : { Pos }, Lead : { Pos },
    //   Links   : [ { Present, Show, Pos (when shown) } ],
    //   Stats   : { strokeMm, exposedStrokeMm, motorPitchDeltaDeg,
    //               visibleLinkCount, clevisDriftMm }
    // }
    // ------------------------------------------------------------
    function Na__DlSsot__VentMarchEtr(m, pClevis, U) {
        const pTrunnion = m.trunnion;
        const deltaM    = Na__DlSsotVm__Sub(pClevis, pTrunnion);
        const duMm      = Na__DlSsotVm__Dot(deltaM, m.basisU) * U.ToMm;
        const dvMm      = Na__DlSsotVm__Dot(deltaM, m.basisV) * U.ToMm;
        const distMm    = Math.hypot(duMm, dvMm);
        const eccMm     = m.perpEccentricityMm;                                 // <-- -11.500 mm CAD R3 eccentricity
        const sinArg    = Math.max(-1.0, Math.min(1.0, (-eccMm) / Math.max(1e-6, distMm)));
        const psiRad    = Math.atan2(dvMm, duMm) + Math.asin(sinArg);
        const deltaPsi  = psiRad - m.psi0Rad;
        const alongMm   = Math.sqrt(Math.max(0.0, distMm * distMm - eccMm * eccMm));

        // Unit chain line-of-action vector pointing from motor throat straight into P_clevis(theta)
        const dChain    = Na__DlSsotVm__Normalize(
            Na__DlSsotVm__AddScaled(Na__DlSsotVm__Scale(m.basisU, Math.cos(psiRad)), m.basisV, Math.sin(psiRad))
        );
        const nPerp     = Na__DlSsotVm__Normalize(Na__DlSsotVm__Cross(m.axisT, dChain));
        const yThroat   = Na__DlSsotVm__Negate(nPerp);                          // <-- Local +Y (three.js) = SketchUp local +Z (+11.500 mm throat offset)

        // Exact analytical verification of throat-to-clevis convergence (0.000 mm drift)
        const latM      = Na__DlSsotVm__Dot(deltaM, m.axisT);
        const pFoot     = Na__DlSsotVm__AddScaled(Na__DlSsotVm__AddScaled(pTrunnion, m.axisT, latM), nPerp, eccMm * U.FromMm);
        const pTipCheck = Na__DlSsotVm__AddScaled(pFoot, dChain, alongMm * U.FromMm);
        const driftMm   = Na__DlSsotVm__Distance(pTipCheck, pClevis) * U.ToMm;

        // The rigid push-chain links (30_2054, 11.50 mm pitch) at 28.00 + k * 11.50 mm behind P_clevis(theta)
        const pitchMm     = m.chainPitchMm;
        const leadLenMm   = m.leadNoseLengthMm;
        const exposedMm   = alongMm - m.throatDistMm;
        const rearLimitMm = m.casingRearLimitMm;
        const present     = m.linkPresent || [];
        const links       = [];
        let visibleLinks  = 0;

        for (let k = 0; k < present.length; k++) {
            if (!present[k]) { links.push({ Present : false, Show : false, Pos : null }); continue; }

            const distRearBehindClevisMm  = leadLenMm + (k + 1) * pitchMm;      // <-- 16.50 + (k + 1) * 11.50 = 28.00 + k * 11.50 mm
            const distFrontBehindClevisMm = leadLenMm + k * pitchMm;            // <-- Front coupling bore at Y_local_SU = -11.50 mm
            const sFrontOutwardFromThroat = exposedMm - distFrontBehindClevisMm;
            const uRearFromTrunnionMm     = alongMm - distRearBehindClevisMm;
            const shouldShow              = (sFrontOutwardFromThroat >= -pitchMm) && (uRearFromTrunnionMm >= -rearLimitMm);

            if (shouldShow) {
                links.push({ Present : true, Show : true, Pos : Na__DlSsotVm__AddScaled(pClevis, dChain, -(distRearBehindClevisMm * U.FromMm)) });
                visibleLinks++;
            } else {
                links.push({ Present : true, Show : false, Pos : null });
            }
        }

        return {
            Basis  : { X : Na__DlSsotVm__Copy(m.axisT), Y : yThroat, Z : dChain },
            Casing : { Pos : Na__DlSsotVm__AddScaled(pTrunnion, m.axisT, m.motorLateralOffset || 0.0) },
            Lead   : { Pos : Na__DlSsotVm__Copy(pClevis) },
            Links  : links,
            Stats  : {
                strokeMm           : Math.round((alongMm - m.along0Mm) * 1000) / 1000,
                exposedStrokeMm    : Math.round(exposedMm * 1000) / 1000,
                motorPitchDeltaDeg : Math.round((deltaPsi * Na__DlSsotVm__RAD2DEG) * 1000) / 1000,
                visibleLinkCount   : visibleLinks,
                clevisDriftMm      : Math.round(driftMm * 1000000) / 1000000
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | March the Manual Brass Screwjack Winder for One Clevis Position
    // ------------------------------------------------------------
    // Rev 02 dual-stage counter-rotating telescopic winder (30_2061..2066).
    // m : { axisT, basisU, basisV, trunnion, psi0Rad, closedLengthMm,
    //       threadLeadMm, stage1Fraction, stage2Fraction, barrelLateralOffset,
    //       spindlePointsPositiveZ, innerPointsPositiveZ, hasInnerStage,
    //       maxAngleManualDeg }
    // Returns {
    //   Barrel    : { Pos, Basis { X, Y, Z } },
    //   Clevis    : { Pos, Basis }  (pitched sash clevis and swivel head),
    //   Outer     : { Pos, Basis, SpinAxis, SpinRad },
    //   Inner     : { Pos, Basis, SpinAxis, SpinRad },
    //   Stats     : the rig's Manual snapshot fields
    // }
    // A spindle's pose is its aimed Basis turned SpinRad about SpinAxis.
    // ------------------------------------------------------------
    function Na__DlSsot__VentMarchManual(m, pClevis, U) {
        const pTrunnion = m.trunnion;
        const vecM      = Na__DlSsotVm__Sub(pClevis, pTrunnion);
        const lenM      = Math.max(1e-6, Na__DlSsotVm__Length(vecM));
        const lenMm     = lenM * U.ToMm;
        const uHat      = Na__DlSsotVm__Scale(vecM, 1 / lenM);                  // <-- Unit vector from the trunnion up to P_clevis(theta)
        const downAxis  = Na__DlSsotVm__Negate(uHat);                           // <-- Down the rod shaft from P_clevis(theta) through the trunnion

        const duMm      = Na__DlSsotVm__Dot(vecM, m.basisU) * U.ToMm;
        const dvMm      = Na__DlSsotVm__Dot(vecM, m.basisV) * U.ToMm;
        const psiRad    = Math.atan2(dvMm, duMm);
        const deltaPsi  = psiRad - m.psi0Rad;

        // Basis: local X = axisT, local Y (SketchUp +Z) = uHat, local Z (SketchUp -Y) = axisT x uHat
        const zBarrel    = Na__DlSsotVm__Normalize(Na__DlSsotVm__Cross(m.axisT, uHat));
        const barrelBas  = { X : Na__DlSsotVm__Copy(m.axisT), Y : Na__DlSsotVm__Copy(uHat), Z : zBarrel };

        const totalExtMm     = lenMm - m.closedLengthMm;
        const hasInnerStage  = Boolean(m.hasInnerStage);
        const stage1Frac     = hasInnerStage ? m.stage1Fraction : 1.0;
        const stage2Frac     = hasInnerStage ? m.stage2Fraction : 0.0;
        const stage1TravelMm = stage1Frac * totalExtMm;
        const stage2TravelMm = stage2Frac * totalExtMm;

        const outerSpinRad   = +(stage1TravelMm / m.threadLeadMm) * Math.PI * 2.0;
        const innerSpinRad   = hasInnerStage ? -(stage2TravelMm / m.threadLeadMm) * Math.PI * 2.0 : 0.0;

        const pOuter         = hasInnerStage
            ? Na__DlSsotVm__AddScaled(pTrunnion, uHat, (m.closedLengthMm + stage1TravelMm) * U.FromMm)
            : pClevis;

        const ySpindle = m.spindlePointsPositiveZ ? downAxis : uHat;
        const yInner   = m.innerPointsPositiveZ ? downAxis : uHat;
        const outerBas = { X : Na__DlSsotVm__Copy(m.axisT), Y : Na__DlSsotVm__Copy(ySpindle), Z : Na__DlSsotVm__Normalize(Na__DlSsotVm__Cross(m.axisT, ySpindle)) };
        const innerBas = { X : Na__DlSsotVm__Copy(m.axisT), Y : Na__DlSsotVm__Copy(yInner), Z : Na__DlSsotVm__Normalize(Na__DlSsotVm__Cross(m.axisT, yInner)) };

        // Analytical coaxiality & clevis convergence check (0.000 mm drift)
        const pOnShaftAtTrunnion = Na__DlSsotVm__AddScaled(pClevis, downAxis, lenM);
        const pClevisFromStages  = Na__DlSsotVm__AddScaled(pOuter, uHat, stage2TravelMm * U.FromMm);
        const driftMm            = Math.max(
            Na__DlSsotVm__Distance(pOnShaftAtTrunnion, pTrunnion) * U.ToMm,
            Na__DlSsotVm__Distance(pClevisFromStages, pClevis) * U.ToMm
        );

        return {
            Barrel : { Pos : Na__DlSsotVm__AddScaled(pTrunnion, m.axisT, m.barrelLateralOffset || 0.0), Basis : barrelBas },
            Clevis : { Pos : Na__DlSsotVm__Copy(pClevis), Basis : barrelBas },
            Outer  : { Pos : Na__DlSsotVm__Copy(pOuter), Basis : outerBas, SpinAxis : Na__DlSsotVm__Copy(uHat), SpinRad : outerSpinRad },
            Inner  : { Pos : Na__DlSsotVm__Copy(pClevis), Basis : innerBas, SpinAxis : Na__DlSsotVm__Copy(uHat), SpinRad : innerSpinRad },
            Stats  : {
                rodLengthMm         : Math.round(lenMm * 10000) / 10000,
                rodExtensionMm      : Math.round(totalExtMm * 10000) / 10000,
                stage1TravelMm      : Math.round(stage1TravelMm * 10000) / 10000,
                stage2TravelMm      : Math.round(stage2TravelMm * 10000) / 10000,
                outerSpinRad        : outerSpinRad,
                innerSpinRad        : innerSpinRad,
                outerSpinTurns      : Math.round((outerSpinRad / (Math.PI * 2.0)) * 10000) / 10000,
                innerSpinTurns      : Math.round((innerSpinRad / (Math.PI * 2.0)) * 10000) / 10000,
                swivelHeadSpinRad   : 0.0,
                swivelHeadSpins     : false,
                counterRotating     : hasInnerStage,
                maxAngleManualDeg   : m.maxAngleManualDeg,
                barrelPitchDeltaDeg : Math.round((deltaPsi * Na__DlSsotVm__RAD2DEG) * 1000) / 1000,
                spinTurns           : Math.round((totalExtMm / m.threadLeadMm) * 1000) / 1000,
                clevisDriftMm       : Math.round(driftMm * 1000000) / 1000000
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | SketchUp mm Matrices (Column-Major 16, the Resolve's Layout)
// -----------------------------------------------------------------------------

    const Na__DlSsotVm__U_SU = { ToMm : 1, FromMm : 1 };                        // <-- SketchUp mm: both conversions are exact

    function Na__DlSsotVm__MatMul(a, b) {
        const out = new Array(16);
        for (let c = 0; c < 4; c++) {
            for (let r = 0; r < 4; r++) {
                out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
            }
        }
        return out;
    }

    function Na__DlSsotVm__MatPoint(m, p) {
        return {
            x : m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
            y : m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
            z : m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
        };
    }

    function Na__DlSsotVm__MatPosition(m) { return { x : m[12], y : m[13], z : m[14] }; }

    // HELPER FUNCTION | Rotation About a Unit Axis Through a Point (Rodrigues), as a Matrix
    // ------------------------------------------------------------
    function Na__DlSsotVm__RotAboutAxis(axis, pivot, rad) {
        const c = Math.cos(rad), s = Math.sin(rad), t = 1 - c;
        const x = axis.x, y = axis.y, z = axis.z;
        const r = [
            t * x * x + c,     t * x * y + s * z, t * x * z - s * y, 0,
            t * x * y - s * z, t * y * y + c,     t * y * z + s * x, 0,
            t * x * z + s * y, t * y * z - s * x, t * z * z + c,     0,
            0,                 0,                 0,                 1
        ];
        const px = pivot.x, py = pivot.y, pz = pivot.z;
        r[12] = px - (r[0] * px + r[4] * py + r[8] * pz);
        r[13] = py - (r[1] * px + r[5] * py + r[9] * pz);
        r[14] = pz - (r[2] * px + r[6] * py + r[10] * pz);
        return r;
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Rotate a Vector About a Unit Axis (Rodrigues)
    // ------------------------------------------------------------
    function Na__DlSsotVm__RotateVector(v, axis, rad) {
        const c = Math.cos(rad), s = Math.sin(rad);
        const k = Na__DlSsotVm__Cross(axis, v);
        const d = Na__DlSsotVm__Dot(axis, v) * (1 - c);
        return { x : v.x * c + k.x * s + axis.x * d, y : v.y * c + k.y * s + axis.y * d, z : v.z * c + k.z * s + axis.z * d };
    }
    // ------------------------------------------------------------

    // FUNCTION | A Part's SketchUp Matrix From the March's Three.js-Order Basis
    // ------------------------------------------------------------
    // The basis gives the images of the asset's three.js local axes (X, Y, Z);
    // SketchUp local X = three.js X, SketchUp local Y = three.js -Z, SketchUp
    // local Z = three.js Y. scale : the node's own [sx, sy, sz].
    // localInv : optional SketchUp-local rotation (column-major 16) applied on
    // the right, the ETR's custom chain and throat axes.
    // ------------------------------------------------------------
    function Na__DlSsotVm__PartMatrixSu(basis, pos, scale, localInv) {
        const cx = basis.X, cy = Na__DlSsotVm__Negate(basis.Z), cz = basis.Y;
        let m = [
            cx.x, cx.y, cx.z, 0,
            cy.x, cy.y, cy.z, 0,
            cz.x, cz.y, cz.z, 0,
            0,    0,    0,    1
        ];
        if (localInv) m = Na__DlSsotVm__MatMul(m, localInv);
        const s = scale || [1, 1, 1];
        for (let i = 0; i < 3; i++) {
            const k = Number.isFinite(Number(s[i])) && Number(s[i]) !== 0 ? Number(s[i]) : 1;
            m[i * 4] *= k; m[i * 4 + 1] *= k; m[i * 4 + 2] *= k;
        }
        m[12] = pos.x; m[13] = pos.y; m[14] = pos.z;
        return m;
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | A Unit Direction From a Record Vector (SketchUp Frame)
    // ------------------------------------------------------------
    // The SketchUp-frame twin of Na__DlCoords__SuAxisToThreeUnit: the same
    // defaults (Z when missing), the same "too short" fallback (up).
    // ------------------------------------------------------------
    function Na__DlSsotVm__SuUnit(suDir) {
        const dx = (suDir && Number.isFinite(suDir[0])) ? suDir[0] : 0;
        const dy = (suDir && Number.isFinite(suDir[1])) ? suDir[1] : 0;
        const dz = (suDir && Number.isFinite(suDir[2])) ? suDir[2] : 1;
        const v  = Na__DlSsotVm__V(dx, dy, dz);
        if (Na__DlSsotVm__LengthSq(v) < 1e-9) return Na__DlSsotVm__V(0, 0, 1);
        return Na__DlSsotVm__Normalize(v);
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | A Record Point in SketchUp mm (Missing Values 0)
    // ------------------------------------------------------------
    function Na__DlSsotVm__SuPoint(t) {
        return Na__DlSsotVm__V(
            (t && Number.isFinite(t[0])) ? t[0] : 0,
            (t && Number.isFinite(t[1])) ? t[1] : 0,
            (t && Number.isFinite(t[2])) ? t[2] : 0
        );
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | The Sagittal Basis From the Record, SketchUp Frame
    // ------------------------------------------------------------
    function Na__DlSsotVm__SuBasis(mRec) {
        const pitchRad = 22.5 * Na__DlSsotVm__DEG2RAD;                          // <-- Only when the record gives no up-slope vector (the vent builder writes one)
        const axisT    = Na__DlSsotVm__SuUnit(mRec.Mech__TrunnionAxisSuVector || [1.0, 0.0, 0.0]);
        const rawU     = Na__DlSsotVm__SuUnit(mRec.Mech__UpSlopeSuVector || [0.0, Math.cos(pitchRad), Math.sin(pitchRad)]);
        return Na__DlSsot__VentSagittalBasis(axisT, rawU, Na__DlSsotVm__V(0, Math.cos(pitchRad), Math.sin(pitchRad)));
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | The ETR's Custom Local Axes as a SketchUp-Local Inverse Rotation
    // ------------------------------------------------------------
    function Na__DlSsotVm__EtrLocalInvSu(mRec) {
        if (!Array.isArray(mRec.Mech__ChainLocalSuVector) && !Array.isArray(mRec.Mech__ThroatUpLocalSuVector)) return null;
        const lChain  = Na__DlSsotVm__SuUnit(mRec.Mech__ChainLocalSuVector || [0.0, -1.0, 0.0]);
        const lThroat = Na__DlSsotVm__SuUnit(mRec.Mech__ThroatUpLocalSuVector || [0.0, 0.0, 1.0]);
        const lAxisX  = Na__DlSsotVm__Normalize(Na__DlSsotVm__Cross(lThroat, lChain));
        const lThrtOr = Na__DlSsotVm__Normalize(Na__DlSsotVm__Cross(lChain, lAxisX));
        const fwd     = Na__DlSsotVm__PartMatrixSu({ X : lAxisX, Y : lThrtOr, Z : lChain }, Na__DlSsotVm__V(0, 0, 0), null, null);
        return [                                                                // <-- Orthonormal: the inverse is the transpose
            fwd[0], fwd[4], fwd[8],  0,
            fwd[1], fwd[5], fwd[9],  0,
            fwd[2], fwd[6], fwd[10], 0,
            0,      0,      0,       1
        ];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Whole Vent Posed in SketchUp mm (Outputs That Make No Rig)
// -----------------------------------------------------------------------------

    // FUNCTION | Pose a Resolved Vent at an Opening Angle, in SketchUp mm
    // ------------------------------------------------------------
    // resolved : what Na__DlSsot__ResolveDetailSuMm(bundle, params) returns,
    //            with the params and Exclude the caller builds with.
    // angleDeg : the opening of the vent's joint, clamped to its Min..Max
    //            (0 = shut).
    // opts     : { JointId } (default: the first real joint no mechanism
    //            drives as a latch or clamp, as the rig chooses).
    // Returns {
    //   JointId, AngleDeg (as clamped),
    //   Parts : [ { Uid, MechId, MechType, Role, Index, Visible, MatrixSuMm } ],
    //           Role 'Casing' | 'LeadNose' | 'ChainLink' (Index k from 0) |
    //           'Barrel' | 'OuterSpindle' | 'InnerSpindle' | 'SwivelHead' |
    //           'SashClevis'; a hidden part keeps its unmarched placement
    //   Nodes : { uid : { MatrixSuMm, Visible } } for every kept node at that
    //           pose: the joint's subtree turned, the mechanism parts marched,
    //           a hidden part's whole subtree Visible false. Use it in place of
    //           the resolve's MatrixSuMm.
    //   Mechanisms : [ { Id, Type, JointId, Stats } ] (Stats as the rig's
    //           snapshot names them: visibleLinkCount, clevisDriftMm, ...)
    // }
    // The same rules as the rig at explode 0: no output shows a part the rig
    // hides at that pose. Pure and synchronous: it never changes resolved, and
    // a node neither a joint nor the march moves gets the resolve's own
    // MatrixSuMm, copied (scale left in, as the resolve has it).
    // ------------------------------------------------------------
    function Na__DlSsot__PoseVentSuMm(resolved, angleDeg, opts) {
        if (!resolved || !Array.isArray(resolved.Nodes)) {
            throw new Error('[DlSsot] PoseVentSuMm needs what ResolveDetailSuMm returns');
        }
        const o       = opts || {};
        const asmDoc  = resolved.AssemblyDoc || {};
        const kinBlk  = asmDoc.DetailAssembly__Record__Kinematics || {};
        const nodes   = resolved.Nodes;
        const byUid   = new Map(nodes.map((n) => [n.Uid, n]));
        const kids    = new Map();
        nodes.forEach((n) => {
            if (n.ParentUid && byUid.has(n.ParentUid)) {
                if (!kids.has(n.ParentUid)) kids.set(n.ParentUid, []);
                kids.get(n.ParentUid).push(n.Uid);
            }
        });

        // 1. The joints, with the rig's defaults; the vent's joint at the clamped angle
        const joints   = (kinBlk.Kinematics__Joints || []).map((jRec) => ({
            Id        : jRec.Joint__Id,
            Type      : jRec.Joint__Type || 'HingePivot',
            TargetUid : jRec.Joint__TargetNodeUid || null,
            IsVirtual : Boolean(jRec.Joint__IsVirtual),
            Pivot     : Na__DlSsotVm__SuPoint(jRec.Joint__PivotPointSuMm || [0, 0, 0]),
            Axis      : Na__DlSsotVm__SuUnit(jRec.Joint__AxisSuVector || [0, 0, -1]),
            Min       : Number.isFinite(jRec.Joint__MinAngleDeg) ? jRec.Joint__MinAngleDeg : 0,
            Max       : Number.isFinite(jRec.Joint__MaxAngleDeg) ? jRec.Joint__MaxAngleDeg : 85,
            Value     : Number.isFinite(jRec.Joint__DefaultAngleDeg) ? jRec.Joint__DefaultAngleDeg : 0
        }));
        const mechRecs = (kinBlk.Kinematics__Mechanisms || []).filter((m) => m && m.Mech__Type);
        const drivers  = new Set();
        mechRecs.forEach((m) => {
            if (m.Mech__LatchJointId) drivers.add(m.Mech__LatchJointId);
            if (m.Mech__ClampJointId) drivers.add(m.Mech__ClampJointId);
        });
        const realIds  = joints.filter((j) => !j.IsVirtual).map((j) => j.Id);
        const primary  = realIds.filter((id) => !drivers.has(id));
        const jointId  = o.JointId || primary[0] || null;
        const joint    = joints.find((j) => j.Id === jointId) || null;
        let clamped    = 0;
        if (joint) {
            clamped     = Math.max(joint.Min, Math.min(joint.Max, Number(angleDeg) || 0));
            joint.Value = clamped;
        }

        // 2. Local matrices with the joints applied (in the target's parent frame), then world matrices
        //    A node no joint moves keeps the resolve's own numbers, copied, never recomputed
        const local  = new Map(nodes.map((n) => [n.Uid, n.LocalMatrixSuMm.slice()]));
        const turned = new Set();
        joints.forEach((j) => {
            if (j.IsVirtual || !j.TargetUid || !local.has(j.TargetUid)) return;
            if (j.Type === 'LinearSlide') {
                if (j.Value === 0) return;
                const L = local.get(j.TargetUid);
                L[12] += j.Axis.x * j.Value; L[13] += j.Axis.y * j.Value; L[14] += j.Axis.z * j.Value;
                turned.add(j.TargetUid);
            } else {
                const rad = j.Value * Na__DlSsotVm__DEG2RAD;
                if (Math.abs(rad) > 1e-6) {
                    local.set(j.TargetUid, Na__DlSsotVm__MatMul(Na__DlSsotVm__RotAboutAxis(j.Axis, j.Pivot, rad), local.get(j.TargetUid)));
                    turned.add(j.TargetUid);
                }
            }
        });
        const world   = new Map();
        const changed = new Map();
        const worldOf = (uid) => {
            if (world.has(uid)) return world.get(uid);
            const n      = byUid.get(uid);
            const parent = (n.ParentUid && byUid.has(n.ParentUid)) ? n.ParentUid : null;
            if (parent) worldOf(parent);
            const moved  = turned.has(uid) || (parent ? changed.get(parent) : false);
            let w;
            if (!moved) w = n.MatrixSuMm.slice();
            else if (parent) w = Na__DlSsotVm__MatMul(world.get(parent), local.get(uid));
            else w = local.get(uid).slice();
            world.set(uid, w);
            changed.set(uid, moved);
            return w;
        };
        nodes.forEach((n) => worldOf(n.Uid));
        const visible = new Map(nodes.map((n) => [n.Uid, true]));

        const restWorld = (uid) => byUid.get(uid).MatrixSuMm;
        const setWorld  = (uid, m) => {
            world.set(uid, m);
            const walk = (pUid) => (kids.get(pUid) || []).forEach((cUid) => {
                world.set(cUid, Na__DlSsotVm__MatMul(world.get(pUid), local.get(cUid)));
                walk(cUid);
            });
            walk(uid);
        };
        const hide = (uid) => {
            visible.set(uid, false);
            (kids.get(uid) || []).forEach(hide);
        };
        const clevisNow = (sashUid, pinLocal, closed, casJointId) => {
            if (sashUid && byUid.has(sashUid)) return Na__DlSsotVm__MatPoint(world.get(sashUid), Na__DlSsotVm__ToArray(pinLocal));
            const cj = joints.find((j) => j.Id === casJointId);
            if (cj && closed) {
                const rad = (cj.Value || 0.0) * Na__DlSsotVm__DEG2RAD;
                return Na__DlSsotVm__AddScaled(Na__DlSsotVm__RotateVector(Na__DlSsotVm__Sub(closed, cj.Pivot), cj.Axis, rad), cj.Pivot, 1);
            }
            return closed ? Na__DlSsotVm__Copy(closed) : Na__DlSsotVm__V(0, 0, 0);
        };

        // 3. The mechanisms, in record order, from their closed baselines (read at the rest pose)
        const parts      = [];
        const mechOut    = [];
        const addPart    = (uid, mechId, mechType, role, index) => {
            if (!uid || !byUid.has(uid)) return null;
            const part = { Uid : uid, MechId : mechId, MechType : mechType, Role : role, Index : index, Visible : true, MatrixSuMm : null };
            parts.push(part);
            return part;
        };

        mechRecs.forEach((mRec) => {
            const casJointId = mRec.Mech__CasementJointId || realIds[0] || null;

            if (mRec.Mech__Type === 'EtrChainActuatorLinkage') {
                const motorUid = mRec.Mech__MotorBodyNodeUid || null;
                const sashUid  = mRec.Mech__SashBracketNodeUid || null;
                const leadUid  = mRec.Mech__ChainLeadNodeUid || null;
                const linkUids = Array.isArray(mRec.Mech__ChainLinkNodeUids) ? mRec.Mech__ChainLinkNodeUids.slice() : [];
                const hasMotor = Boolean(motorUid && byUid.has(motorUid));
                const hasSash  = Boolean(sashUid && byUid.has(sashUid));
                const nums     = Na__DlSsot__VentReadEtrRecord(mRec);
                const basis    = Na__DlSsotVm__SuBasis(mRec);
                const pinLocal = Na__DlSsotVm__SuPoint(mRec.Mech__SashPinLocalSuMm || [0.0, 0.0, 0.0]);

                let trunnion = Na__DlSsotVm__V(0, 0, 0);
                if (Array.isArray(mRec.Mech__TrunnionPivotSuMm)) trunnion = Na__DlSsotVm__SuPoint(mRec.Mech__TrunnionPivotSuMm);
                else if (hasMotor) trunnion = Na__DlSsotVm__MatPosition(restWorld(motorUid));

                let closed = Na__DlSsotVm__V(0, 0, 0);
                if (hasSash) closed = Na__DlSsotVm__MatPoint(restWorld(sashUid), Na__DlSsotVm__ToArray(pinLocal));
                else if (Array.isArray(mRec.Mech__SashClevisClosedSuMm)) closed = Na__DlSsotVm__SuPoint(mRec.Mech__SashClevisClosedSuMm);

                const setup = Na__DlSsot__VentSetupEtr(trunnion, closed, basis, nums.PerpEccentricityMm, Na__DlSsotVm__U_SU);
                const mech  = {
                    axisT              : basis.axisT,
                    basisU             : basis.basisU,
                    basisV             : basis.basisV,
                    trunnion           : trunnion,
                    perpEccentricityMm : nums.PerpEccentricityMm,
                    psi0Rad            : setup.Psi0Rad,
                    along0Mm           : setup.Along0Mm,
                    chainPitchMm       : nums.ChainPitchMm,
                    leadNoseLengthMm   : nums.LeadNoseLengthMm,
                    throatDistMm       : nums.ThroatDistMm,
                    casingRearLimitMm  : nums.CasingRearLimitMm,
                    motorLateralOffset : hasMotor ? Na__DlSsot__VentLateralOffset(Na__DlSsotVm__MatPosition(restWorld(motorUid)), trunnion, basis.axisT) : 0.0,
                    linkPresent        : linkUids.map((u) => byUid.has(u))
                };
                const anyLink = mech.linkPresent.some(Boolean);
                if (!hasMotor && !hasSash && !anyLink) return;                  // <-- The rig's own guard: nothing to move

                const res      = Na__DlSsot__VentMarchEtr(mech, clevisNow(hasSash ? sashUid : null, pinLocal, closed, casJointId), Na__DlSsotVm__U_SU);
                const localInv = Na__DlSsotVm__EtrLocalInvSu(mRec);
                const mechId   = mRec.Mech__Id || 'MECH-RV-ETR';
                const type     = 'EtrChainActuatorLinkage';

                if (hasMotor) {
                    const p = addPart(motorUid, mechId, type, 'Casing', null);
                    setWorld(motorUid, Na__DlSsotVm__PartMatrixSu(res.Basis, res.Casing.Pos, byUid.get(motorUid).Scale, localInv));
                    p.MatrixSuMm = world.get(motorUid);
                }
                if (leadUid && byUid.has(leadUid)) {
                    const p = addPart(leadUid, mechId, type, 'LeadNose', null);
                    setWorld(leadUid, Na__DlSsotVm__PartMatrixSu(res.Basis, res.Lead.Pos, byUid.get(leadUid).Scale, localInv));
                    p.MatrixSuMm = world.get(leadUid);
                }
                linkUids.forEach((uid, k) => {
                    const lk = res.Links[k];
                    if (!lk || !lk.Present) return;
                    const p = addPart(uid, mechId, type, 'ChainLink', k);
                    if (lk.Show) {
                        setWorld(uid, Na__DlSsotVm__PartMatrixSu(res.Basis, lk.Pos, byUid.get(uid).Scale, localInv));
                    } else {
                        hide(uid);
                        p.Visible = false;
                    }
                    p.MatrixSuMm = world.get(uid);
                });
                mechOut.push({ Id : mechId, Type : type, JointId : casJointId, Stats : res.Stats });

            } else if (mRec.Mech__Type === 'ManualScrewjackLinkage') {
                const baseUid    = mRec.Mech__BaseGimbalNodeUid || null;
                const barrelUid  = mRec.Mech__OuterBarrelNodeUid || mRec.Mech__SwivelBarrelNodeUid || null;
                const spindleUid = mRec.Mech__ThreadedSpindleNodeUid || mRec.Mech__ThreadedRodNodeUid || null;
                const innerUid   = mRec.Mech__InnerSpindleNodeUid || mRec.Mech__InnerRodNodeUid || null;
                const headUid    = mRec.Mech__SwivelHeadNodeUid || mRec.Mech__UpperSwivelHeadNodeUid || null;
                const clevisUid  = mRec.Mech__SashClevisNodeUid || mRec.Mech__SashBracketNodeUid || null;
                const has        = (uid) => Boolean(uid && byUid.has(uid));
                if (!has(barrelUid) && !has(spindleUid) && !has(innerUid) && !has(headUid) && !has(clevisUid)) return;

                const nums     = Na__DlSsot__VentReadManualRecord(mRec);
                const basis    = Na__DlSsotVm__SuBasis(mRec);
                const pinLocal = Na__DlSsotVm__SuPoint(mRec.Mech__SashPivotLocalSuMm || mRec.Mech__SashPinLocalSuMm || [0.0, 0.0, 0.0]);

                let trunnion  = Na__DlSsotVm__V(0, 0, 0);
                const rawTrun = mRec.Mech__BasePivotSuMm || mRec.Mech__TrunnionPivotSuMm;
                if (Array.isArray(rawTrun)) trunnion = Na__DlSsotVm__SuPoint(rawTrun);
                else if (has(barrelUid)) trunnion = Na__DlSsotVm__MatPosition(restWorld(barrelUid));
                else if (has(baseUid)) trunnion = Na__DlSsotVm__MatPosition(restWorld(baseUid));

                let closed = Na__DlSsotVm__V(0, 0, 0);
                if (has(clevisUid)) closed = Na__DlSsotVm__MatPoint(restWorld(clevisUid), Na__DlSsotVm__ToArray(pinLocal));
                else if (Array.isArray(mRec.Mech__SashClevisClosedSuMm)) closed = Na__DlSsotVm__SuPoint(mRec.Mech__SashClevisClosedSuMm);

                const setup = Na__DlSsot__VentSetupManual(trunnion, closed, basis, Na__DlSsotVm__U_SU);
                const cj    = joints.find((j) => j.Id === casJointId);
                const mech  = {
                    axisT                  : basis.axisT,
                    basisU                 : basis.basisU,
                    basisV                 : basis.basisV,
                    trunnion               : trunnion,
                    psi0Rad                : setup.Psi0Rad,
                    closedLengthMm         : setup.ClosedLengthMm,
                    threadLeadMm           : nums.ThreadLeadMm,
                    stage1Fraction         : nums.Stage1Fraction,
                    stage2Fraction         : nums.Stage2Fraction,
                    barrelLateralOffset    : has(barrelUid) ? Na__DlSsot__VentLateralOffset(Na__DlSsotVm__MatPosition(restWorld(barrelUid)), trunnion, basis.axisT) : 0.0,
                    spindlePointsPositiveZ : has(spindleUid) ? Na__DlSsot__VentSpindlePointsPositiveZ(byUid.get(spindleUid).AssetDoc) : false,
                    innerPointsPositiveZ   : has(innerUid) ? Na__DlSsot__VentSpindlePointsPositiveZ(byUid.get(innerUid).AssetDoc) : false,
                    hasInnerStage          : has(innerUid),
                    maxAngleManualDeg      : cj ? cj.Max : 17.5
                };
                const res    = Na__DlSsot__VentMarchManual(mech, clevisNow(has(clevisUid) ? clevisUid : null, pinLocal, closed, casJointId), Na__DlSsotVm__U_SU);
                const mechId = mRec.Mech__Id || 'MECH-RV-MANUAL';
                const type   = 'ManualScrewjackLinkage';
                const spun   = (pose) => ({
                    X : Na__DlSsotVm__RotateVector(pose.Basis.X, pose.SpinAxis, pose.SpinRad),
                    Y : Na__DlSsotVm__RotateVector(pose.Basis.Y, pose.SpinAxis, pose.SpinRad),
                    Z : Na__DlSsotVm__RotateVector(pose.Basis.Z, pose.SpinAxis, pose.SpinRad)
                });
                const place  = (uid, role, basisNow, pos) => {
                    const p = addPart(uid, mechId, type, role, null);
                    setWorld(uid, Na__DlSsotVm__PartMatrixSu(basisNow, pos, byUid.get(uid).Scale, null));
                    p.MatrixSuMm = world.get(uid);
                };

                if (has(barrelUid)) place(barrelUid, 'Barrel', res.Barrel.Basis, res.Barrel.Pos);
                if (has(clevisUid) && nums.PitchSashBracket) place(clevisUid, 'SashClevis', res.Clevis.Basis, res.Clevis.Pos);
                if (has(headUid)) place(headUid, 'SwivelHead', res.Clevis.Basis, res.Clevis.Pos);
                if (has(spindleUid)) place(spindleUid, 'OuterSpindle', spun(res.Outer), res.Outer.Pos);
                if (has(innerUid)) place(innerUid, 'InnerSpindle', spun(res.Inner), res.Inner.Pos);
                if (has(clevisUid) && !nums.PitchSashBracket) {
                    const p = addPart(clevisUid, mechId, type, 'SashClevis', null);   // <-- Rides flush on the sash: placed by the joint, not the march
                    p.MatrixSuMm = world.get(clevisUid);
                }
                const stats = Object.assign({}, res.Stats, { hasSwivelHead : has(headUid) });
                mechOut.push({ Id : mechId, Type : type, JointId : casJointId, Stats : stats });
            }
        });

        // A part placed by an earlier step and moved again later carries its last placement
        parts.forEach((p) => { p.MatrixSuMm = world.get(p.Uid); p.Visible = visible.get(p.Uid); });

        const nodesOut = {};
        nodes.forEach((n) => { nodesOut[n.Uid] = { MatrixSuMm : world.get(n.Uid), Visible : visible.get(n.Uid) }; });

        return {
            JointId    : jointId,
            AngleDeg   : clamped,
            Parts      : parts,
            Nodes      : nodesOut,
            Mechanisms : mechOut
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlSsot__PoseVentSuMm,
        Na__DlSsot__VentReadEtrRecord,
        Na__DlSsot__VentReadManualRecord,
        Na__DlSsot__VentSpindlePointsPositiveZ,
        Na__DlSsot__VentSagittalBasis,
        Na__DlSsot__VentSetupEtr,
        Na__DlSsot__VentSetupManual,
        Na__DlSsot__VentLateralOffset,
        Na__DlSsot__VentMarchEtr,
        Na__DlSsot__VentMarchManual
    };

// endregion -------------------------------------------------------------------
