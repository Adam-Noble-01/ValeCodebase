// =============================================================================
// VALEVISION3D - ROOF VENT MECHANISM FOLLOWER
// =============================================================================
//
// FILE       : Na__RoofVent__MechanismFollower__.js
// NAMESPACE  : Na__RoofVentMech
// MODULE     : 3D Object Interactions - Coupled Roof Vent Opener Kinematics
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Drive coupled ETR chain actuator and Manual telescopic brass
//              screwjack winder followers inside ADR roof vent assemblies
// CREATED    : 10-Dec-2026
//
// DESCRIPTION:
// - Reads PIV001__Mechanism__TrunnionBasis and PIV002__Mechanism__ClevisClosed
//   datum nodes plus MCH__ETR__* or MCH__MAN__* direct children exported by
//   Vale Lantern Importer and GLB Builder on both Mesh and Linework ADR twins.
// - Implements the exact frame-free, unit-free analytical march from the Detail
//   Library SSOT runtime (Na__DetailLibrary__SsotRuntime__VentMechanism__.js,
//   U = { ToMm: 1000.0, FromMm: 0.001 } in Three.js metres):
//     1. ETR Chain Actuator (MCH__ETR__Casing, LeadNose, ChainLink__01..NN):
//        solves motor pitch swivel accounting for the -11.5 mm throat offset
//        so the chain line-of-action aims straight into the moving sash clevis
//        with 0.000 mm drift, marching rigid chain links and revealing stowed
//        links one by one as the sash opens.
//     2. Manual Brass Screwjack Winder (MCH__MAN__Barrel, OuterSpindle,
//        InnerSpindle, SwivelHead): aims the cill barrel and non-spinning upper
//        clevis swivel head along the trunnion-to-clevis line while telescoping
//        and strictly counter-spinning the outer and inner threaded spindles.
// - Graceful fallback: if an ADR roof vent omits PIV001, PIV002, or MCH__*
//   children, Create returns null and the sash still hinges cleanly on MOD001.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 10-Dec-2026 - Version 1.0.0 (ValeVision3D v2.99.32)
// - Initial implementation for animated Lantern Designer roof vents in
//   ValeVision 3D (coupled ETR chain actuator and Manual telescopic winder).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Core
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Constants and Scratch Objects
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Naming Prefixes and Unit Conversions
    // ------------------------------------------------------------
    const Na__RoofVentMech__PREFIX_PIV1      = 'PIV001';
    const Na__RoofVentMech__PREFIX_PIV2      = 'PIV002';
    const Na__RoofVentMech__PREFIX_ETR       = 'MCH__ETR__';
    const Na__RoofVentMech__PREFIX_ETR_CASE  = 'MCH__ETR__Casing';
    const Na__RoofVentMech__PREFIX_ETR_LEAD  = 'MCH__ETR__LeadNose';
    const Na__RoofVentMech__PREFIX_ETR_LINK  = 'MCH__ETR__ChainLink__';
    const Na__RoofVentMech__PREFIX_MAN       = 'MCH__MAN__';
    const Na__RoofVentMech__PREFIX_MAN_BAR   = 'MCH__MAN__Barrel';
    const Na__RoofVentMech__PREFIX_MAN_OUTER = 'MCH__MAN__OuterSpindle';
    const Na__RoofVentMech__PREFIX_MAN_INNER = 'MCH__MAN__InnerSpindle';
    const Na__RoofVentMech__PREFIX_MAN_HEAD  = 'MCH__MAN__SwivelHead';
    const Na__RoofVentMech__RAD2DEG          = 180 / Math.PI;
    const Na__RoofVentMech__U_METRES         = { ToMm : 1000.0, FromMm : 0.001 };
    const Na__RoofVentMech__MAX_CHAIN_LINKS  = 64;
    // ------------------------------------------------------------


    // MODULE VARIABLES | Reusable Three.js Scratch Math (Zero Per-Frame Allocation)
    // ------------------------------------------------------------
    const Na__RoofVentMech__HingeQuat   = new THREE.Quaternion();
    const Na__RoofVentMech__ClevisVec   = new THREE.Vector3();
    const Na__RoofVentMech__PivotVec    = new THREE.Vector3();
    const Na__RoofVentMech__AxisVec     = new THREE.Vector3();
    const Na__RoofVentMech__BasisX      = new THREE.Vector3();
    const Na__RoofVentMech__BasisY      = new THREE.Vector3();
    const Na__RoofVentMech__BasisZ      = new THREE.Vector3();
    const Na__RoofVentMech__BasisMat    = new THREE.Matrix4();
    const Na__RoofVentMech__BasisQuat   = new THREE.Quaternion();
    const Na__RoofVentMech__SpinAxisVec = new THREE.Vector3();
    const Na__RoofVentMech__SpinQuat    = new THREE.Quaternion();
    const Na__RoofVentMech__SpindleQuat = new THREE.Quaternion();
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Vector Helpers (Exact Detail Library SSOT r184 Arithmetic)
// -----------------------------------------------------------------------------

    function Na__RoofVentMech__Sub(a, b) {
        return { x : a.x - b.x, y : a.y - b.y, z : a.z - b.z };
    }

    function Na__RoofVentMech__Copy(a) {
        return { x : a.x, y : a.y, z : a.z };
    }

    function Na__RoofVentMech__AddScaled(a, v, s) {
        return { x : a.x + v.x * s, y : a.y + v.y * s, z : a.z + v.z * s };
    }

    function Na__RoofVentMech__Scale(a, s) {
        return { x : a.x * s, y : a.y * s, z : a.z * s };
    }

    function Na__RoofVentMech__Negate(a) {
        return { x : -a.x, y : -a.y, z : -a.z };
    }

    function Na__RoofVentMech__Dot(a, b) {
        return a.x * b.x + a.y * b.y + a.z * b.z;
    }

    function Na__RoofVentMech__LengthSq(a) {
        return a.x * a.x + a.y * a.y + a.z * a.z;
    }

    function Na__RoofVentMech__Length(a) {
        return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
    }

    function Na__RoofVentMech__Normalize(a) {
        return Na__RoofVentMech__Scale(a, 1 / (Na__RoofVentMech__Length(a) || 1));
    }

    function Na__RoofVentMech__Distance(a, b) {
        const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    function Na__RoofVentMech__Cross(a, b) {
        const ax = a.x, ay = a.y, az = a.z;
        const bx = b.x, by = b.y, bz = b.z;
        return { x : ay * bz - az * by, y : az * bx - ax * bz, z : ax * by - ay * bx };
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Analytical March Core (Detail Library SSOT VentMechanism Parity)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Normalize Mechanism Configuration With SSOT Defaults
    // ------------------------------------------------------------
    function Na__RoofVentMech__ReadConfig(mechConfig) {
        const src    = (mechConfig && typeof mechConfig === 'object') ? mechConfig : {};
        const etrSrc = (src.Etr && typeof src.Etr === 'object') ? src.Etr : src;
        const manSrc = (src.Manual && typeof src.Manual === 'object') ? src.Manual : src;

        const readFinite = (obj, key, fallback) => {
            const val = Number(obj[key]);
            return Number.isFinite(val) ? val : fallback;
        };

        const threadLead = readFinite(manSrc, 'ThreadLeadMm', 2.0);
        const stage1Frac = readFinite(manSrc, 'Stage1Fraction', 0.50);
        const stage2Raw  = Number(manSrc.Stage2Fraction);
        const stage2Frac = Number.isFinite(stage2Raw) ? stage2Raw : (1.0 - stage1Frac);

        return {
            PerpEccentricityMm : readFinite(etrSrc, 'PerpEccentricityMm', -11.5),
            ChainPitchMm       : readFinite(etrSrc, 'ChainPitchMm', 11.5),
            LeadNoseLengthMm   : readFinite(etrSrc, 'LeadNoseLengthMm', 16.5),
            ThroatDistMm       : readFinite(etrSrc, 'ThroatDistMm', 41.5),
            CasingRearLimitMm  : readFinite(etrSrc, 'CasingRearLimitMm', 33.0),
            ThreadLeadMm       : threadLead > 0 ? threadLead : 2.0,
            Stage1Fraction     : stage1Frac,
            Stage2Fraction     : stage2Frac
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Orthonormal Sagittal Basis of a Vent Mechanism
    // ------------------------------------------------------------
    function Na__RoofVentMech__SagittalBasis(axisT, rawU, fallbackU) {
        let basisU = Na__RoofVentMech__AddScaled(rawU, axisT, -Na__RoofVentMech__Dot(rawU, axisT));
        if (Na__RoofVentMech__LengthSq(basisU) < 1e-9) basisU = Na__RoofVentMech__Copy(fallbackU);
        basisU = Na__RoofVentMech__Normalize(basisU);
        const basisV = Na__RoofVentMech__Normalize(Na__RoofVentMech__Cross(axisT, basisU));
        return { axisT : Na__RoofVentMech__Copy(axisT), basisU : basisU, basisV : basisV };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Part Rest Offset Along the Trunnion Axis
    // ------------------------------------------------------------
    function Na__RoofVentMech__LateralOffset(restPos, trunnion, axisT) {
        return Na__RoofVentMech__Dot(Na__RoofVentMech__Sub(restPos, trunnion), axisT);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Closed Baseline for ETR Chain Actuator
    // ------------------------------------------------------------
    function Na__RoofVentMech__SetupEtr(trunnion, clevisClosed, basis, perpEccMm, U) {
        const d0      = Na__RoofVentMech__Sub(clevisClosed, trunnion);
        const du0Mm   = Na__RoofVentMech__Dot(d0, basis.basisU) * U.ToMm;
        const dv0Mm   = Na__RoofVentMech__Dot(d0, basis.basisV) * U.ToMm;
        const dist0Mm = Math.hypot(du0Mm, dv0Mm);
        const psi0Rad = Math.atan2(dv0Mm, du0Mm) + Math.asin(Math.max(-1.0, Math.min(1.0, (-perpEccMm) / Math.max(1e-6, dist0Mm))));
        const along0  = Math.sqrt(Math.max(0.0, dist0Mm * dist0Mm - perpEccMm * perpEccMm));
        return { Psi0Rad : psi0Rad, Along0Mm : along0 };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Closed Baseline for Manual Telescopic Screwjack
    // ------------------------------------------------------------
    function Na__RoofVentMech__SetupManual(trunnion, clevisClosed, basis, U) {
        const v0        = Na__RoofVentMech__Sub(clevisClosed, trunnion);
        const closedLen = Math.max(1e-6, Na__RoofVentMech__Length(v0) * U.ToMm);
        const du0Mm     = Na__RoofVentMech__Dot(v0, basis.basisU) * U.ToMm;
        const dv0Mm     = Na__RoofVentMech__Dot(v0, basis.basisV) * U.ToMm;
        return { ClosedLengthMm : closedLen, Psi0Rad : Math.atan2(dv0Mm, du0Mm) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | March ETR Chain Actuator for One Clevis Position
    // ------------------------------------------------------------
    function Na__RoofVentMech__MarchEtr(m, pClevis, U) {
        const pTrunnion = m.trunnion;
        const deltaM    = Na__RoofVentMech__Sub(pClevis, pTrunnion);
        const duMm      = Na__RoofVentMech__Dot(deltaM, m.basisU) * U.ToMm;
        const dvMm      = Na__RoofVentMech__Dot(deltaM, m.basisV) * U.ToMm;
        const distMm    = Math.hypot(duMm, dvMm);
        const eccMm     = m.perpEccentricityMm;
        const sinArg    = Math.max(-1.0, Math.min(1.0, (-eccMm) / Math.max(1e-6, distMm)));
        const psiRad    = Math.atan2(dvMm, duMm) + Math.asin(sinArg);
        const deltaPsi  = psiRad - m.psi0Rad;
        const alongMm   = Math.sqrt(Math.max(0.0, distMm * distMm - eccMm * eccMm));

        const dChain  = Na__RoofVentMech__Normalize(
            Na__RoofVentMech__AddScaled(Na__RoofVentMech__Scale(m.basisU, Math.cos(psiRad)), m.basisV, Math.sin(psiRad))
        );
        const nPerp   = Na__RoofVentMech__Normalize(Na__RoofVentMech__Cross(m.axisT, dChain));
        const yThroat = Na__RoofVentMech__Negate(nPerp);

        const latM      = Na__RoofVentMech__Dot(deltaM, m.axisT);
        const pFoot     = Na__RoofVentMech__AddScaled(Na__RoofVentMech__AddScaled(pTrunnion, m.axisT, latM), nPerp, eccMm * U.FromMm);
        const pTipCheck = Na__RoofVentMech__AddScaled(pFoot, dChain, alongMm * U.FromMm);
        const driftMm   = Na__RoofVentMech__Distance(pTipCheck, pClevis) * U.ToMm;

        const pitchMm     = m.chainPitchMm;
        const leadLenMm   = m.leadNoseLengthMm;
        const exposedMm   = alongMm - m.throatDistMm;
        const rearLimitMm = m.casingRearLimitMm;
        const present     = m.linkPresent || [];
        const links       = [];
        let visibleLinks  = 0;

        for (let k = 0; k < present.length; k++) {
            if (!present[k]) {
                links.push({ Present : false, Show : false, Pos : null });
                continue;
            }

            const distRearBehindClevisMm  = leadLenMm + (k + 1) * pitchMm;
            const distFrontBehindClevisMm = leadLenMm + k * pitchMm;
            const sFrontOutwardFromThroat = exposedMm - distFrontBehindClevisMm;
            const uRearFromTrunnionMm     = alongMm - distRearBehindClevisMm;
            const shouldShow              = (sFrontOutwardFromThroat >= -pitchMm) && (uRearFromTrunnionMm >= -rearLimitMm);

            if (shouldShow) {
                links.push({ Present : true, Show : true, Pos : Na__RoofVentMech__AddScaled(pClevis, dChain, -(distRearBehindClevisMm * U.FromMm)) });
                visibleLinks++;
            } else {
                links.push({ Present : true, Show : false, Pos : null });
            }
        }

        return {
            Basis  : { X : Na__RoofVentMech__Copy(m.axisT), Y : yThroat, Z : dChain },
            Casing : { Pos : Na__RoofVentMech__AddScaled(pTrunnion, m.axisT, m.motorLateralOffset || 0.0) },
            Lead   : { Pos : Na__RoofVentMech__Copy(pClevis) },
            Links  : links,
            Stats  : {
                strokeMm           : Math.round((alongMm - m.along0Mm) * 1000) / 1000,
                exposedStrokeMm    : Math.round(exposedMm * 1000) / 1000,
                motorPitchDeltaDeg : Math.round((deltaPsi * Na__RoofVentMech__RAD2DEG) * 1000) / 1000,
                visibleLinkCount   : visibleLinks,
                clevisDriftMm      : Math.round(driftMm * 1000000) / 1000000
            }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | March Manual Telescopic Screwjack for One Clevis Position
    // ------------------------------------------------------------
    function Na__RoofVentMech__MarchManual(m, pClevis, U) {
        const pTrunnion = m.trunnion;
        const vecM      = Na__RoofVentMech__Sub(pClevis, pTrunnion);
        const lenM      = Math.max(1e-6, Na__RoofVentMech__Length(vecM));
        const lenMm     = lenM * U.ToMm;
        const uHat      = Na__RoofVentMech__Scale(vecM, 1 / lenM);
        const downAxis  = Na__RoofVentMech__Negate(uHat);

        const duMm      = Na__RoofVentMech__Dot(vecM, m.basisU) * U.ToMm;
        const dvMm      = Na__RoofVentMech__Dot(vecM, m.basisV) * U.ToMm;
        const psiRad    = Math.atan2(dvMm, duMm);
        const deltaPsi  = psiRad - m.psi0Rad;

        const zBarrel   = Na__RoofVentMech__Normalize(Na__RoofVentMech__Cross(m.axisT, uHat));
        const barrelBas = { X : Na__RoofVentMech__Copy(m.axisT), Y : Na__RoofVentMech__Copy(uHat), Z : zBarrel };

        const totalExtMm     = lenMm - m.closedLengthMm;
        const hasInnerStage  = Boolean(m.hasInnerStage);
        const stage1Frac     = hasInnerStage ? m.stage1Fraction : 1.0;
        const stage2Frac     = hasInnerStage ? m.stage2Fraction : 0.0;
        const stage1TravelMm = stage1Frac * totalExtMm;
        const stage2TravelMm = stage2Frac * totalExtMm;

        const outerSpinRad   = +(stage1TravelMm / m.threadLeadMm) * Math.PI * 2.0;
        const innerSpinRad   = hasInnerStage ? -(stage2TravelMm / m.threadLeadMm) * Math.PI * 2.0 : 0.0;

        const pOuter = hasInnerStage
            ? Na__RoofVentMech__AddScaled(pTrunnion, uHat, (m.closedLengthMm + stage1TravelMm) * U.FromMm)
            : pClevis;

        const pOnShaftAtTrunnion = Na__RoofVentMech__AddScaled(pClevis, downAxis, lenM);
        const pClevisFromStages  = Na__RoofVentMech__AddScaled(pOuter, uHat, stage2TravelMm * U.FromMm);
        const driftMm            = Math.max(
            Na__RoofVentMech__Distance(pOnShaftAtTrunnion, pTrunnion) * U.ToMm,
            Na__RoofVentMech__Distance(pClevisFromStages, pClevis) * U.ToMm
        );

        return {
            Barrel : { Pos : Na__RoofVentMech__AddScaled(pTrunnion, m.axisT, m.barrelLateralOffset || 0.0), Basis : barrelBas },
            Clevis : { Pos : Na__RoofVentMech__Copy(pClevis), Basis : barrelBas },
            Outer  : { Pos : Na__RoofVentMech__Copy(pOuter), Basis : barrelBas, SpinAxis : Na__RoofVentMech__Copy(uHat), SpinRad : outerSpinRad },
            Inner  : { Pos : Na__RoofVentMech__Copy(pClevis), Basis : barrelBas, SpinAxis : Na__RoofVentMech__Copy(uHat), SpinRad : innerSpinRad },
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
                barrelPitchDeltaDeg : Math.round((deltaPsi * Na__RoofVentMech__RAD2DEG) * 1000) / 1000,
                clevisDriftMm       : Math.round(driftMm * 1000000) / 1000000
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene Graph Node Discovery and Twin Pairing
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read Raw Authored glTF Node Name Before Sanitization
    // ------------------------------------------------------------
    function Na__RoofVentMech__NodeName(object3d) {
        if (!object3d) return '';
        if (object3d.userData && typeof object3d.userData.name === 'string' && object3d.userData.name.length > 0) {
            return object3d.userData.name;
        }
        return object3d.name || '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Parse 1-Based Chain Link Index From MCH__ETR__ChainLink__NN
    // ------------------------------------------------------------
    function Na__RoofVentMech__ParseChainLinkSlot(nodeName) {
        const suffix = nodeName.slice(Na__RoofVentMech__PREFIX_ETR_LINK.length);
        const match  = /^(\d+)/.exec(suffix);
        if (!match) return -1;
        const oneBased = parseInt(match[1], 10);
        if (!Number.isInteger(oneBased) || oneBased < 1 || oneBased > Na__RoofVentMech__MAX_CHAIN_LINKS) return -1;
        return oneBased - 1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Scan Direct Children of an ADR Object for PIV and MCH Nodes
    // ------------------------------------------------------------
    function Na__RoofVentMech__ScanDirectChildren(adrObject) {
        const found = {
            piv1         : null,
            piv2         : null,
            hasEtr       : false,
            hasManual    : false,
            etrCasing    : null,
            etrLeadNose  : null,
            etrLinks     : [],
            manBarrel    : null,
            manOuter     : null,
            manInner     : null,
            manHead      : null
        };
        if (!adrObject || !Array.isArray(adrObject.children)) return found;

        for (let i = 0; i < adrObject.children.length; i++) {
            const child = adrObject.children[i];
            const name  = Na__RoofVentMech__NodeName(child);
            if (!name) continue;

            if (!found.piv1 && name.indexOf(Na__RoofVentMech__PREFIX_PIV1) === 0) {
                found.piv1 = child;
                continue;
            }
            if (!found.piv2 && name.indexOf(Na__RoofVentMech__PREFIX_PIV2) === 0) {
                found.piv2 = child;
                continue;
            }
            if (name.indexOf(Na__RoofVentMech__PREFIX_ETR) === 0) {
                if (name.indexOf(Na__RoofVentMech__PREFIX_ETR_CASE) === 0) {
                    found.etrCasing = child;
                    found.hasEtr    = true;
                } else if (name.indexOf(Na__RoofVentMech__PREFIX_ETR_LEAD) === 0) {
                    found.etrLeadNose = child;
                    found.hasEtr      = true;
                } else if (name.indexOf(Na__RoofVentMech__PREFIX_ETR_LINK) === 0) {
                    const slot = Na__RoofVentMech__ParseChainLinkSlot(name);
                    if (slot >= 0) {
                        found.etrLinks[slot] = child;
                        found.hasEtr         = true;
                    }
                }
                continue;
            }
            if (name.indexOf(Na__RoofVentMech__PREFIX_MAN) === 0) {
                if (name.indexOf(Na__RoofVentMech__PREFIX_MAN_BAR) === 0) {
                    found.manBarrel = child;
                    found.hasManual = true;
                } else if (name.indexOf(Na__RoofVentMech__PREFIX_MAN_OUTER) === 0) {
                    found.manOuter  = child;
                    found.hasManual = true;
                } else if (name.indexOf(Na__RoofVentMech__PREFIX_MAN_INNER) === 0) {
                    found.manInner  = child;
                    found.hasManual = true;
                } else if (name.indexOf(Na__RoofVentMech__PREFIX_MAN_HEAD) === 0) {
                    found.manHead   = child;
                    found.hasManual = true;
                }
            }
        }
        return found;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write Position, Quaternion and Optional Visibility to a Mesh/Linework Twin Pair
    // ------------------------------------------------------------
    function Na__RoofVentMech__SetTwinPose(pair, pos, quat, visible) {
        if (!pair) return;
        const applyOne = (node) => {
            if (!node) return;
            if (typeof visible === 'boolean') node.visible = visible;
            if (pos)  node.position.set(pos.x, pos.y, pos.z);
            if (quat) node.quaternion.copy(quat);
        };
        applyOne(pair.mesh);
        applyOne(pair.linework);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Convert { X, Y, Z } Basis Vectors to a Three.js Quaternion
    // ------------------------------------------------------------
    function Na__RoofVentMech__QuaternionFromBasis(basis, outQuat) {
        Na__RoofVentMech__BasisX.set(basis.X.x, basis.X.y, basis.X.z);
        Na__RoofVentMech__BasisY.set(basis.Y.x, basis.Y.y, basis.Y.z);
        Na__RoofVentMech__BasisZ.set(basis.Z.x, basis.Z.y, basis.Z.z);
        Na__RoofVentMech__BasisMat.makeBasis(Na__RoofVentMech__BasisX, Na__RoofVentMech__BasisY, Na__RoofVentMech__BasisZ);
        return outQuat.setFromRotationMatrix(Na__RoofVentMech__BasisMat);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Build Coupled Mechanism Follower State for One Roof Vent ADR
    // ------------------------------------------------------------
    // Returns null gracefully when PIV001, PIV002 or MCH__* nodes are absent.
    // ------------------------------------------------------------
    function Na__RoofVentMech__Create(meshAdr, lineworkAdr, mechConfig) {
        const meshScan = Na__RoofVentMech__ScanDirectChildren(meshAdr);
        if (!meshScan.piv1 || !meshScan.piv2) return null;
        if (!meshScan.hasEtr && !meshScan.hasManual) return null;

        const cfg          = Na__RoofVentMech__ReadConfig(mechConfig);
        const piv1         = meshScan.piv1;
        const piv2         = meshScan.piv2;
        const trunnion     = { x : piv1.position.x, y : piv1.position.y, z : piv1.position.z };
        const clevisClosed = { x : piv2.position.x, y : piv2.position.y, z : piv2.position.z };

        const vAxisT = new THREE.Vector3(1, 0, 0).applyQuaternion(piv1.quaternion).normalize();
        const vRawU  = new THREE.Vector3(0, 0, -1).applyQuaternion(piv1.quaternion).normalize();
        const basis  = Na__RoofVentMech__SagittalBasis(
            { x : vAxisT.x, y : vAxisT.y, z : vAxisT.z },
            { x : vRawU.x,  y : vRawU.y,  z : vRawU.z  },
            { x : vRawU.x,  y : vRawU.y,  z : vRawU.z  }
        );

        let mechState = null;

        if (meshScan.hasEtr) {
            const linkPairs   = [];
            const linkPresent = [];
            const meshObjects = [];

            if (meshScan.etrCasing)   meshObjects.push(meshScan.etrCasing);
            if (meshScan.etrLeadNose) meshObjects.push(meshScan.etrLeadNose);

            for (let k = 0; k < meshScan.etrLinks.length; k++) {
                const linkMesh = meshScan.etrLinks[k] || null;
                linkPairs.push({ mesh : linkMesh, linework : null });
                linkPresent.push(Boolean(linkMesh));
                if (linkMesh) meshObjects.push(linkMesh);
            }

            const setup  = Na__RoofVentMech__SetupEtr(trunnion, clevisClosed, basis, cfg.PerpEccentricityMm, Na__RoofVentMech__U_METRES);
            const latOff = meshScan.etrCasing
                ? Na__RoofVentMech__LateralOffset(meshScan.etrCasing.position, trunnion, basis.axisT)
                : 0.0;

            mechState = {
                kind         : 'etr',
                trunnion     : trunnion,
                clevisClosed : clevisClosed,
                basis        : basis,
                solver       : {
                    axisT              : basis.axisT,
                    basisU             : basis.basisU,
                    basisV             : basis.basisV,
                    trunnion           : trunnion,
                    perpEccentricityMm : cfg.PerpEccentricityMm,
                    psi0Rad            : setup.Psi0Rad,
                    along0Mm           : setup.Along0Mm,
                    chainPitchMm       : cfg.ChainPitchMm,
                    leadNoseLengthMm   : meshScan.etrLeadNose ? cfg.LeadNoseLengthMm : 0.0,
                    throatDistMm       : cfg.ThroatDistMm,
                    casingRearLimitMm  : cfg.CasingRearLimitMm,
                    motorLateralOffset : latOff,
                    linkPresent        : linkPresent
                },
                nodes        : {
                    casing   : { mesh : meshScan.etrCasing,   linework : null },
                    leadNose : { mesh : meshScan.etrLeadNose, linework : null },
                    links    : linkPairs
                },
                meshObjects  : meshObjects,
                lastStats    : null
            };
        } else {
            const meshObjects = [];
            if (meshScan.manBarrel) meshObjects.push(meshScan.manBarrel);
            if (meshScan.manOuter)  meshObjects.push(meshScan.manOuter);
            if (meshScan.manInner)  meshObjects.push(meshScan.manInner);
            if (meshScan.manHead)   meshObjects.push(meshScan.manHead);

            const setup  = Na__RoofVentMech__SetupManual(trunnion, clevisClosed, basis, Na__RoofVentMech__U_METRES);
            const latOff = meshScan.manBarrel
                ? Na__RoofVentMech__LateralOffset(meshScan.manBarrel.position, trunnion, basis.axisT)
                : 0.0;

            mechState = {
                kind         : 'manual',
                trunnion     : trunnion,
                clevisClosed : clevisClosed,
                basis        : basis,
                solver       : {
                    axisT               : basis.axisT,
                    basisU              : basis.basisU,
                    basisV              : basis.basisV,
                    trunnion            : trunnion,
                    psi0Rad             : setup.Psi0Rad,
                    closedLengthMm      : setup.ClosedLengthMm,
                    threadLeadMm        : cfg.ThreadLeadMm,
                    stage1Fraction      : cfg.Stage1Fraction,
                    stage2Fraction      : cfg.Stage2Fraction,
                    barrelLateralOffset : latOff,
                    hasInnerStage       : Boolean(meshScan.manInner)
                },
                nodes        : {
                    barrel       : { mesh : meshScan.manBarrel, linework : null },
                    outerSpindle : { mesh : meshScan.manOuter,  linework : null },
                    innerSpindle : { mesh : meshScan.manInner,  linework : null },
                    swivelHead   : { mesh : meshScan.manHead,   linework : null }
                },
                meshObjects  : meshObjects,
                lastStats    : null
            };
        }

        if (lineworkAdr) {
            Na__RoofVentMech__LinkLinework(mechState, lineworkAdr);
        }
        return mechState;
    }
    // ------------------------------------------------------------


    // FUNCTION | Link Linework ADR Twin MCH Nodes Into an Existing Mechanism State
    // ------------------------------------------------------------
    function Na__RoofVentMech__LinkLinework(mechState, lineworkAdr) {
        if (!mechState || !lineworkAdr) return false;
        const lwScan = Na__RoofVentMech__ScanDirectChildren(lineworkAdr);

        if (mechState.kind === 'etr') {
            mechState.nodes.casing.linework   = lwScan.etrCasing   || null;
            mechState.nodes.leadNose.linework = lwScan.etrLeadNose || null;
            const maxLen = Math.max(mechState.nodes.links.length, lwScan.etrLinks.length);
            for (let k = 0; k < maxLen; k++) {
                if (!mechState.nodes.links[k]) {
                    mechState.nodes.links[k]      = { mesh : null, linework : null };
                    mechState.solver.linkPresent[k] = Boolean(lwScan.etrLinks[k]);
                }
                mechState.nodes.links[k].linework = lwScan.etrLinks[k] || null;
            }
            return Boolean(lwScan.hasEtr);
        }

        if (mechState.kind === 'manual') {
            mechState.nodes.barrel.linework       = lwScan.manBarrel || null;
            mechState.nodes.outerSpindle.linework = lwScan.manOuter  || null;
            mechState.nodes.innerSpindle.linework = lwScan.manInner  || null;
            mechState.nodes.swivelHead.linework   = lwScan.manHead   || null;
            return Boolean(lwScan.hasManual);
        }

        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Pose All Coupled Mechanism Twins for a Sash Hinge Angle (Radians)
    // ------------------------------------------------------------
    function Na__RoofVentMech__Apply(mechState, angleRad, hingePivot, hingeAxis) {
        if (!mechState || !hingePivot || !hingeAxis) return null;

        Na__RoofVentMech__PivotVec.set(hingePivot.x, hingePivot.y, hingePivot.z);
        Na__RoofVentMech__AxisVec.set(hingeAxis.x, hingeAxis.y, hingeAxis.z).normalize();
        Na__RoofVentMech__HingeQuat.setFromAxisAngle(Na__RoofVentMech__AxisVec, Number.isFinite(angleRad) ? angleRad : 0);

        Na__RoofVentMech__ClevisVec
            .set(mechState.clevisClosed.x, mechState.clevisClosed.y, mechState.clevisClosed.z)
            .sub(Na__RoofVentMech__PivotVec)
            .applyQuaternion(Na__RoofVentMech__HingeQuat)
            .add(Na__RoofVentMech__PivotVec);

        const pClevis = {
            x : Na__RoofVentMech__ClevisVec.x,
            y : Na__RoofVentMech__ClevisVec.y,
            z : Na__RoofVentMech__ClevisVec.z
        };

        if (mechState.kind === 'etr') {
            const res = Na__RoofVentMech__MarchEtr(mechState.solver, pClevis, Na__RoofVentMech__U_METRES);
            Na__RoofVentMech__QuaternionFromBasis(res.Basis, Na__RoofVentMech__BasisQuat);

            Na__RoofVentMech__SetTwinPose(mechState.nodes.casing,   res.Casing.Pos, Na__RoofVentMech__BasisQuat, true);
            Na__RoofVentMech__SetTwinPose(mechState.nodes.leadNose, res.Lead.Pos,   Na__RoofVentMech__BasisQuat, true);

            for (let k = 0; k < mechState.nodes.links.length; k++) {
                const pair = mechState.nodes.links[k];
                const lk   = res.Links[k];
                const show = Boolean(lk && lk.Show && lk.Pos);
                Na__RoofVentMech__SetTwinPose(pair, show ? lk.Pos : null, show ? Na__RoofVentMech__BasisQuat : null, show);
            }

            mechState.lastStats = res.Stats;
            return res.Stats;
        }

        if (mechState.kind === 'manual') {
            const res = Na__RoofVentMech__MarchManual(mechState.solver, pClevis, Na__RoofVentMech__U_METRES);
            Na__RoofVentMech__QuaternionFromBasis(res.Barrel.Basis, Na__RoofVentMech__BasisQuat);

            Na__RoofVentMech__SetTwinPose(mechState.nodes.barrel,     res.Barrel.Pos, Na__RoofVentMech__BasisQuat, true);
            Na__RoofVentMech__SetTwinPose(mechState.nodes.swivelHead, res.Clevis.Pos, Na__RoofVentMech__BasisQuat, true);

            Na__RoofVentMech__SpinAxisVec.set(res.Outer.SpinAxis.x, res.Outer.SpinAxis.y, res.Outer.SpinAxis.z).normalize();
            Na__RoofVentMech__SpinQuat.setFromAxisAngle(Na__RoofVentMech__SpinAxisVec, res.Outer.SpinRad);
            Na__RoofVentMech__SpindleQuat.multiplyQuaternions(Na__RoofVentMech__SpinQuat, Na__RoofVentMech__BasisQuat);
            Na__RoofVentMech__SetTwinPose(mechState.nodes.outerSpindle, res.Outer.Pos, Na__RoofVentMech__SpindleQuat, true);

            if (mechState.nodes.innerSpindle && (mechState.nodes.innerSpindle.mesh || mechState.nodes.innerSpindle.linework)) {
                Na__RoofVentMech__SpinQuat.setFromAxisAngle(Na__RoofVentMech__SpinAxisVec, res.Inner.SpinRad);
                Na__RoofVentMech__SpindleQuat.multiplyQuaternions(Na__RoofVentMech__SpinQuat, Na__RoofVentMech__BasisQuat);
                Na__RoofVentMech__SetTwinPose(mechState.nodes.innerSpindle, res.Inner.Pos, Na__RoofVentMech__SpindleQuat, true);
            }

            mechState.lastStats = res.Stats;
            return res.Stats;
        }

        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Save Live Mechanism Node Transforms Into a 2D DoorPose Snapshot
    // ------------------------------------------------------------
    // Used by Na__ProjectedLinework__DoorPose__.js before temporarily snapping an
    // open roof vent shut for 2D plan/elevation/section projection.
    // ------------------------------------------------------------
    function Na__RoofVentMech__SnapshotTransforms(mechState, outStood, outMeshMods) {
        if (!mechState) return;
        const pushPair = (pair) => {
            if (!pair) return;
            if (pair.mesh) {
                if (Array.isArray(outStood)) {
                    outStood.push({
                        Object     : pair.mesh,
                        Position   : pair.mesh.position.clone(),
                        Quaternion : pair.mesh.quaternion.clone(),
                        Visible    : pair.mesh.visible
                    });
                }
                if (outMeshMods && typeof outMeshMods.add === 'function') {
                    outMeshMods.add(pair.mesh);
                }
            }
            if (pair.linework && Array.isArray(outStood)) {
                outStood.push({
                    Object     : pair.linework,
                    Position   : pair.linework.position.clone(),
                    Quaternion : pair.linework.quaternion.clone(),
                    Visible    : pair.linework.visible
                });
            }
        };

        if (mechState.kind === 'etr') {
            pushPair(mechState.nodes.casing);
            pushPair(mechState.nodes.leadNose);
            for (let k = 0; k < mechState.nodes.links.length; k++) {
                pushPair(mechState.nodes.links[k]);
            }
        } else if (mechState.kind === 'manual') {
            pushPair(mechState.nodes.barrel);
            pushPair(mechState.nodes.outerSpindle);
            pushPair(mechState.nodes.innerSpindle);
            pushPair(mechState.nodes.swivelHead);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Roof Vent Mechanism Follower API
    // ------------------------------------------------------------
    export {
        Na__RoofVentMech__Create,
        Na__RoofVentMech__LinkLinework,
        Na__RoofVentMech__Apply,
        Na__RoofVentMech__SnapshotTransforms
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
