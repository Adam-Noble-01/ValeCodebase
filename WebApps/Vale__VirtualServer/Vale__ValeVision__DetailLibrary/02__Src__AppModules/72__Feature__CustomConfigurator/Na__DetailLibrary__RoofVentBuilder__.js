// =============================================================================
// VALEVISION DETAIL LIBRARY - PARAMETRIC ROOF VENT SYSTEM ENGINE
// =============================================================================
//
// FILE       : Na__DetailLibrary__RoofVentBuilder__.js
// NAMESPACE  : Na__DlRoofVent
// MODULE     : Feature - CustomConfigurator (Vale Roof System Opening Vents)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Derive a non-destructive custom 3D Detail Bundle for the
//              Configurable Vale Roof System Opening Vent (44_3001) across
//              1/2/3 bays, 79 vs 82 mm Top Rail options, ETR Chain Actuator vs
//              Manual Brass Wind-Up Screwjack, optional rain sensor & brass
//              thermostat controls, and DataLib v1.15.0 finishes
// RULES      : Every set-out rule (width limits, the 79 + 481 + 71 kerb, the
//              maximum opening angles, the bracket per bay count, the s0(theta)
//              coefficients, the host pane stations) and the opener part lists
//              are read from the 44_3001 record: Configurator__SetOutRules and
//              Configurator__OpenerAssetRefs (08-Dec-2026). Never retype one here.
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Never mutates the canonical SSOT bundle in memory or on disk.
// - Updates horizontal & flanking ProfileSweepInstance (Node__Sweep) paths and
//   45-degree mitre cut planes directly along the shared 22.5-degree Vale
//   03 - Datum plane without vertex-stretching discrete 30_20xx hardware.
// - Enforces the Vale CAD width rules held in the record (SetOut__WidthSourceNote:
//   Dave Cheney 12-Jan-2018 note, across the outer glaze bar centres).
// - Dynamically swaps CAD R8 sash cross-member bracket between 44_1002
//   (15 x 14.4 mm notched 2-bay bracket) and 44_1003 (gusseted 3-bay / 1-bay
//   bracket) and wires EtrChainActuatorLinkage or ManualScrewjackLinkage.
// - Builds at any roof pitch the record allows (PitchDeg, SetOut__PitchMinDeg
//   to SetOut__PitchMaxDeg): the vent turns about the ridge datum line and
//   slides to s0(theta); the ridge stays; the head ply and head apron keep
//   their plumb faces on the ridge core web; the ridge lead and flashing
//   block bend to the new slope. The canonical pitch runs none of it.
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Two-step notched mill-aluminium end extensions on 44_2006 kerb
//               cill weather bar: outer shoulder (v <= 33.5) runs from
//               +/-(halfW - 41.55) to +/-(halfW - 19.55) clear of the flanking
//               glaze bar wing and timber trim; inner upright tongue
//               (5.05 <= v <= 33.5) continues across the glazing wing to
//               +/-(halfW - 2.75) against the flanking 45_2011 core web.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Engineering Constants, CAD Set-Out & DataLib v1.15.0 Finish Tables
// -----------------------------------------------------------------------------

    const Na__DlRoofVent__PITCH_DEG = 22.5;
    const Na__DlRoofVent__PITCH_RAD = (Na__DlRoofVent__PITCH_DEG * Math.PI) / 180.0;
    const Na__DlRoofVent__COS_PITCH = Math.cos(Na__DlRoofVent__PITCH_RAD);      // <-- 0.9238795325
    const Na__DlRoofVent__SIN_PITCH = Math.sin(Na__DlRoofVent__PITCH_RAD);      // <-- 0.3826834324

    // SketchUp mm unit vectors (+X Right, +Y Back/Up-Slope, -Y Front/Down-Slope, +Z Up)
    const Na__DlRoofVent__UP_SLOPE_SU    = Object.freeze([0.0, Na__DlRoofVent__COS_PITCH, Na__DlRoofVent__SIN_PITCH]);
    const Na__DlRoofVent__DOWN_SLOPE_SU  = Object.freeze([0.0, -Na__DlRoofVent__COS_PITCH, -Na__DlRoofVent__SIN_PITCH]);
    const Na__DlRoofVent__ROOF_NORMAL_SU = Object.freeze([0.0, -Na__DlRoofVent__SIN_PITCH, Na__DlRoofVent__COS_PITCH]);

    // Part geometry constants only (mm). The set-out rules live in the 44_3001 record: Na__DlRoofVent__ReadSetOutRules
    const Na__DlRoofVent__CAD = Object.freeze({
        hingeUvMm               : [-25.0, 90.0],                                // <-- ROT001__VentTopHinge in Top-Rail-Back (u, v) frame
        etrTrunnionUvMm         : [-538.7297, -21.8366],                        // <-- ROT_ETR_MOTOR
        etrClevisClosedUvMm     : [-513.2982, 23.9731],                         // <-- ROT_ETR_CLEVIS
        etrTrunnionLeftXMm      : -132.0,                                       // <-- Modeller 5 30_2051 exact X on ROT_ETR_MOTOR
        etrTrunnionRightXMm     : 146.0,                                        // <-- Modeller 5 30_2052 exact X on ROT_ETR_MOTOR
        etrPerpEccentricityMm   : -11.5,                                        // <-- Z_throat = +11.500 mm on 30_2053
        etrChainPitchMm         : 11.5,                                         // <-- 11.50 mm pitch along -Y_local_SU on 30_2054
        etrLeadNoseLengthMm     : 16.5,                                         // <-- Rear fork pin at Y_local_SU = +16.50 mm on 30_2055
        etrThroatDistMm         : 41.5,                                         // <-- Chain exit spigot face at Y_local_SU = -41.50 mm on 30_2053
        etrCasingRearLimitMm    : 33.0,                                         // <-- Rear interior wall limit inside 83.0 mm motor casing
        etrChainLinkCount       : 16,                                           // <-- 28.00 + 15 * 11.50 = 200.5 mm covers full 17.5 deg stroke into throat
        r8BracketMountUvMm      : [-559.95, 28.9731],                           // <-- 0.05 mm clear of PRF-12 & 30_2056 (+4.95 mm top face)
        manTrunnionUvMm         : [-552.0, -50.4281],                           // <-- ROT_MAN_TRUNNION (+4.48 mm room-side stand-off)
        manClevisClosedUvMm     : [-542.0, 18.0096],                            // <-- ROT_MAN_CLEVIS
        manThreadLeadMm         : 2.0,
        outerDguOffsetFromBarMm : 70.5,                                         // <-- Vent DGU outer glass edge inboard of flanking bar CL (67.5 web + 3.0 gap)
        mullionDguHalfGapMm     : 3.5,                                          // <-- Vent DGU glass edge offset from intermediate mullion CL (1.5 stem + 2.0 gap)
        hostDguHalfGapMm        : 4.5,                                          // <-- Fixed lower 28.4 mm DGU edge offset from roof bar CL (2.5 web + 2.0 gap)
        hostDguSeatVMm          : 7.1,                                          // <-- Fixed lower 28.4 mm DGU soffit elevation above 03 - Datum (+7.10..+35.50 mm)
        sashDguHeadDsMm         : 69.0,                                         // <-- Stepped 20.4 mm sash DGU head edge station
        sashDguInnerStepDsMm    : 582.0,                                        // <-- Stepped 20.4 mm sash DGU inner laminate cill step station
        sashDguSeatVMm          : 55.9731,                                      // <-- Stepped 20.4 mm sash DGU soffit elevation above 03 - Datum
        ridgeCoreWebHalfWidthMm : 6.0,                                          // <-- Half-width of 12 mm central vertical web on 47_2001 RidgeCore
        headPlyRidgeClearMm     : 0.05,                                         // <-- 44_2005 Head Ply plumb face clear of the 47_2001 core web
        headApronRidgeClearMm   : 0.06,                                         // <-- 44_2009 Head Apron plumb face clear of the 47_2001 core web
        ridgeLeadLegOuterSxMm   : -41.0,                                        // <-- Outer face of the Front lead leg (44_2021/2022/2023) from the ridge line
        ridgeSkirtFollowFromMm  : 8.0,                                          // <-- The Front lead skirt starts to follow the vent this far out from the leg
        ridgeSkirtFollowFullMm  : 30.0,                                         // <-- ...and follows it fully from this far out (onto the 44_2009 head apron)
        ridgeLeadBendBandMm     : [52.0, 72.0],                                 // <-- Ridge lead: fully bent below this height above the ridge datum, untouched above
        ridgeBlockBendBandMm    : [38.0, 59.0],                                 // <-- 47_2101 flashing block: fully bent below, untouched above (core slot at 60)
        ridgeCoreFlangeUndersideMm : 60.0,                                      // <-- 47_2001 core top flange underside above the ridge datum (u -20 to -6)
        ridgeTimberShoulderTopMm   : -11.0,                                     // <-- 47_2021 timber shoulder top above the ridge datum (u -28 to -18)
        tenonSeatClearMm        : 0.05,                                         // <-- 44_2024 seat cuts held this far clear of the flange and the shoulder
        hingeLeafLeadRampMm     : 6.0,                                          // <-- Hinge-bay lead 44_2023 rises over this run up the slope from the leaf tip (clearance: SetOut__Hinges.LeafClearMm)
        hingeLeafLeadFadeMm     : 12.0,                                         // <-- ...and fades out up the lead leg over this height
        bottomRailStretchSplitUMm : -50.0,                                      // <-- 44_2003 has no vertex between u -40 and -61: the eaves-end block moves into the eaves
        minPaneWidthMm          : 60.0,                                         // <-- The narrowest pane a bay may hold (sash and host); a per-bay list below it is refused
        sashSeatMaxTurnDeg      : 1.0,                                          // <-- Guard: a host glass top needing a bigger seat turn is not under this sash (refused)
        cappingCutStepMm        : 0.25,                                         // <-- Hinge-bay capping: the Front roll cut height is searched in these steps...
        cappingCutRoundMm       : 0.1,                                          // <-- ...and rounded up to this, so its derived asset id is stable
        hingeLeafRecordTolMm    : 0.01,                                         // <-- SetOut__Hinges' kerb leaf (envelope, section, extent) must be this builder's own measure within this, or the build warns (DATUM D29)
        cillBarFullHalfInsetMm  : 41.55,                                        // <-- 44_2006 full-height centre run stops 0.05 mm inside the 41.5 mm cheek flashing / kerb upstand
        cillBarWingClearMm      : 19.55,                                        // <-- 44_2006 outer notched shoulder (with front glazing lip) stops 0.05 mm outside the flanking 45_2011 wing and 45_2032 trim (19.5 mm)
        cillBarFlankClearMm     : 2.75,                                         // <-- 44_2006 inner upright tongue runs to 0.25 mm weld clearance off the flanking 45_2011 core web (2.5 mm) and stays 0.05 mm inside SetOut__OutermostPartInsetMm (2.7 mm, 44_2008)
        cillBarTongueBottomVMm  : 5.05,                                         // <-- Inner tongue soffit sits 0.05 mm above the flanking 45_2011 glazing wing (v = 0..5.0) and clear of 45_2032 timber trim below
        cillBarNotchTopVMm      : 33.5                                          // <-- Notched end top height: 0.5 mm below 44_2008 lead pan (34.0), 1.79 mm below 44_2010 sash (35.29), 3.41 mm below 45_2021 cap (36.91)
    });

    const Na__DlRoofVent__FINISH_LABELS = Object.freeze({
        'MAT310__Paint__ValeCard__ValeWhite'       : 'Vale White',
        'MAT311__Paint__ValeCard__Lichen'          : 'Vale Lichen',
        'MAT312__Paint__ValeCard__Anthracite'      : 'Vale Anthracite',
        'MAT301__Paint__Farrow&Ball__Ammonite'     : 'F&B Ammonite',
        'MAT303__Paint__Farrow&Ball__Mizzle'       : 'F&B Mizzle',
        'MAT304__Paint__Farrow&Ball__Down Pipe'    : 'F&B Down Pipe',
        'MAT541__Timber__Sapele'                   : 'Stained Sapele',
        'MAT542__Timber__Accoya'                   : 'Natural Accoya',
        'MAT612__Metal__Ironmongery__Brass'        : 'Unlacquered Brass',
        'MAT613__Metal__Ironmongery__Bronze'       : 'Architectural Bronze',
        'MAT616__Metal__Ironmongery__BrushedSteel' : 'Brushed Steel'
    });

    const Na__DlRoofVent__EXTERNAL_CAP_IDS = new Set([
        '44_1005',
        '44_2007',
        '44_2010',
        '44_2013',
        '45_1001',
        '45_2021',
        '47_1011',
        '47_1012',
        '47_2201'
    ]);

    const Na__DlRoofVent__INTERNAL_JOINERY_IDS = new Set([
        '44_2001',
        '44_2002',
        '44_2003',
        '44_2004',
        '44_2011',
        '44_2012',
        '44_2014',
        '44_2016',
        '45_2031',
        '45_2032',
        '45_2033',
        '47_2021',
        '49_1001',
        '49_1002',
        '49_1011'
    ]);

    const Na__DlRoofVent__SWAPPABLE_PAINT_TIMBER_MATS = new Set([
        'MAT310__Paint__ValeCard__ValeWhite',
        'MAT311__Paint__ValeCard__Lichen',
        'MAT312__Paint__ValeCard__Anthracite',
        'MAT301__Paint__Farrow&Ball__Ammonite',
        'MAT303__Paint__Farrow&Ball__Mizzle',
        'MAT304__Paint__Farrow&Ball__Down Pipe',
        'MAT541__Timber__Sapele',
        'MAT542__Timber__Accoya'
    ]);

    const Na__DlRoofVent__SWAPPABLE_METAL_MATS = new Set([
        'MAT612__Metal__Ironmongery__Brass',
        'MAT613__Metal__Ironmongery__Bronze',
        'MAT616__Metal__Ironmongery__BrushedSteel'
    ]);

    // The ridge parts at another roof pitch (PitchDeg): the ridge itself stays, the lead and block bend to the new slope
    const Na__DlRoofVent__RIDGE_FIXED_IDS = Object.freeze(['47_2021', '47_2001', '47_2202', '47_2201']);
    const Na__DlRoofVent__RIDGE_LEAD_IDS  = Object.freeze(['44_2021', '44_2022', '44_2023', '44_1006']);
    const Na__DlRoofVent__RIDGE_BLOCK_IDS = Object.freeze(['47_2101']);
    const Na__DlRoofVent__TENON_SEAT_IDS  = Object.freeze(['44_2024']);                 // <-- seat-cut under the core flange and on the timber shoulder
    const Na__DlRoofVent__HINGE_BAY_LEAD  = '44_2023';                                  // <-- dressed over the hinge kerb leaf when the vent nests up to it
    const Na__DlRoofVent__HINGE_KERB_LEAF = '30_2071';


// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Parameter Detection, Width Constraints & Normalisation
// -----------------------------------------------------------------------------

    // FUNCTION | Read the Set-Out Rules From the 44_3001 Record (the One Home of the Numbers)
    // ------------------------------------------------------------
    // Configurator__SetOutRules holds every set-out number this builder uses: the width
    // limits, the kerb lengths, the opening angles, the bracket per bay count, the
    // s0(theta) coefficients and the host pane stations. A record without them is
    // refused: there is no second copy of the numbers in this file. Read once per
    // rules object (WeakMap, so a new record is always read afresh).
    // ------------------------------------------------------------
    const Na__DlRoofVent__RULES_CACHE  = new WeakMap();
    const Na__DlRoofVent__OPENER_CACHE = new WeakMap();

    function Na__DlRoofVent__RulesNumber(obj, key, where) {
        const v = (obj && typeof obj === 'object') ? Number(obj[key]) : NaN;
        if (!Number.isFinite(v)) {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.' + where + key + ' is missing or not a number');
        }
        return v;
    }

    function Na__DlRoofVent__ReadSetOutRules(assemblyDoc) {
        const cfg = assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator;
        const raw = cfg && cfg.Configurator__SetOutRules;
        if (!raw || typeof raw !== 'object') {
            throw new Error('RoofVentBuilder: the assembly record has no Configurator__SetOutRules (44_3001 record 0.0.5 or later)');
        }
        const hit = Na__DlRoofVent__RULES_CACHE.get(raw);
        if (hit) return hit;

        const num   = Na__DlRoofVent__RulesNumber;
        const kerb  = raw.SetOut__KerbUpSlopeMm;
        const eaves = raw.SetOut__IntoEaves;
        const s0    = raw.SetOut__RidgeDatumS0;
        const host  = raw.SetOut__HostPaneUnderVentMm;
        const ang   = raw.SetOut__MaxOpeningAngleDeg;
        const minBy = raw.SetOut__MinOverallWidthMmByBays || {};
        const brk   = raw.SetOut__EtrBracketByBays || {};
        const bays  = Array.isArray(raw.SetOut__BaysAllowed) ? raw.SetOut__BaysAllowed.map(Number) : [];
        if (bays.length === 0 || bays.some((b) => !Number.isInteger(b) || b < 1)) {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__BaysAllowed must list whole bay counts');
        }

        const minOverall = {};
        const bracket    = {};
        let smallestEtr  = Infinity;
        for (let i = 0; i < bays.length; i++) {
            const key = String(bays[i]);
            minOverall[bays[i]] = Object.freeze({
                etr    : num(minBy[key], 'etr', 'SetOut__MinOverallWidthMmByBays.' + key + '.'),
                manual : num(minBy[key], 'manual', 'SetOut__MinOverallWidthMmByBays.' + key + '.')
            });
            smallestEtr = Math.min(smallestEtr, minOverall[bays[i]].etr);
            if (!brk[key]) throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__EtrBracketByBays.' + key + ' is missing');
            bracket[bays[i]] = String(brk[key]);
        }

        const sensCtl = raw.SetOut__SensorAndControl;
        if (!sensCtl || typeof sensCtl !== 'object') {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__SensorAndControl is missing');
        }
        const sensCode = (key) => {
            const v = sensCtl[key];
            if (typeof v !== 'string' || !/^\d{2}_\d{4}$/.test(v)) {
                throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__SensorAndControl.' + key + ' must be a Vale Id such as 30_2002');
            }
            return v;
        };

        const point = raw.SetOut__RidgeDatumPointSuMm;
        if (!Array.isArray(point) || point.length !== 3 || point.some((c) => !Number.isFinite(Number(c)))) {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__RidgeDatumPointSuMm must be [x, y, z] mm');
        }

        // Hinge stations and bays (DATUM D29, D31): SetOut__Hinges
        const hg = raw.SetOut__Hinges;
        if (!hg || typeof hg !== 'object') {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__Hinges is missing (44_3001 record 0.0.11 or later)');
        }
        if (hg.KerbLeafValeId !== Na__DlRoofVent__HINGE_KERB_LEAF) {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__Hinges.KerbLeafValeId is ' + hg.KerbLeafValeId
                + ', but this builder places the ' + Na__DlRoofVent__HINGE_KERB_LEAF + ' kerb leaf');
        }
        const midBays = Array.isArray(hg.MiddleHingeBays) ? hg.MiddleHingeBays.map(Number) : null;
        if (!midBays || midBays.some((b) => !Number.isInteger(b) || b < 1)) {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__Hinges.MiddleHingeBays must list whole bay counts');
        }
        const leafSection = Array.isArray(hg.LeafSectionMm) ? hg.LeafSectionMm.map((p) => (Array.isArray(p) ? p.map(Number) : [])) : null;
        if (!leafSection || leafSection.length < 3 || leafSection.some((p) => p.length !== 2 || !p.every(Number.isFinite))) {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__Hinges.LeafSectionMm must list 3 or more [a, h] pairs, mm');
        }
        const leafAlong = Array.isArray(hg.LeafAlongRidgeFromStationMm) ? hg.LeafAlongRidgeFromStationMm.map(Number) : [];
        if (!(leafAlong.length === 2 && leafAlong.every(Number.isFinite) && leafAlong[0] < leafAlong[1])) {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__Hinges.LeafAlongRidgeFromStationMm must be [start, end], mm, the start below the end');
        }
        const hinges = Object.freeze({
            kerbLeafValeId        : hg.KerbLeafValeId,
            cornerInsetMm         : num(hg, 'CornerInsetMm', 'SetOut__Hinges.'),
            cornerEndClearMm      : num(hg, 'CornerEndClearMm', 'SetOut__Hinges.'),
            middleHingeBays       : Object.freeze(midBays),
            leafLengthMm          : num(hg, 'LeafLengthMm', 'SetOut__Hinges.'),
            bayEndClearMm         : num(hg, 'BayEndClearMm', 'SetOut__Hinges.'),
            leafClearMm           : num(hg, 'LeafClearMm', 'SetOut__Hinges.'),
            leafTipDownSlopeMm    : num(hg, 'LeafTipDownSlopeMm', 'SetOut__Hinges.'),      // <-- For hosts (the Lantern's solve, DATUM D29 v1.47); this builder measures the leaf itself
            leafTopOverDatumMm    : num(hg, 'LeafTopOverDatumMm', 'SetOut__Hinges.'),
            leafBottomOverDatumMm : num(hg, 'LeafBottomOverDatumMm', 'SetOut__Hinges.'),
            leafSectionMm         : Object.freeze(leafSection.map((p) => Object.freeze(p))),
            leafAlongMm           : Object.freeze(leafAlong)
        });
        if (!(hinges.cornerInsetMm > 0.0 && hinges.cornerEndClearMm >= 0.0 && hinges.leafLengthMm > 0.0
            && hinges.bayEndClearMm >= 0.0 && hinges.leafClearMm >= 0.0)) {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__Hinges: the inset and leaf length must be above 0, the clearances 0 or more');
        }
        if (!(hinges.leafTopOverDatumMm > hinges.leafBottomOverDatumMm)) {
            throw new Error('RoofVentBuilder: Configurator__SetOutRules.SetOut__Hinges.LeafTopOverDatumMm must be above LeafBottomOverDatumMm');
        }

        const rules = {
            canonicalPitchDeg     : num(raw, 'SetOut__CanonicalPitchDeg', ''),
            pitchMinDeg           : num(raw, 'SetOut__PitchMinDeg', ''),
            pitchMaxDeg           : num(raw, 'SetOut__PitchMaxDeg', ''),
            baysAllowed           : Object.freeze(bays.slice().sort((p, q) => p - q)),
            minOverallWidthMm     : Object.freeze(minOverall),
            smallestEtrWidthMm    : smallestEtr,
            maxOverallWidthMm     : num(raw, 'SetOut__MaxOverallWidthMm', ''),
            defaultOverallWidthMm : num(raw, 'SetOut__DefaultOverallWidthMm', ''),
            defaultBarCentresMm   : num(raw, 'SetOut__DefaultBarCentresMm', ''),
            kerbTopRailMm         : num(kerb, 'TopRail', 'SetOut__KerbUpSlopeMm.'),
            kerbClearMm           : num(kerb, 'Clear', 'SetOut__KerbUpSlopeMm.'),
            kerbBottomRailMm      : num(kerb, 'BottomRail', 'SetOut__KerbUpSlopeMm.'),
            kerbTotalMm           : num(kerb, 'Total', 'SetOut__KerbUpSlopeMm.'),
            upSlopeMinMm          : num(kerb, 'Min', 'SetOut__KerbUpSlopeMm.'),
            upSlopeMaxMm          : num(kerb, 'Max', 'SetOut__KerbUpSlopeMm.'),
            intoEavesTriggerMm    : num(eaves, 'TriggerWithinMm', 'SetOut__IntoEaves.'),
            intoEavesBottomRailMm : num(eaves, 'BottomRailMm', 'SetOut__IntoEaves.'),
            intoEavesKerbTotalMm  : num(eaves, 'KerbTotalMm', 'SetOut__IntoEaves.'),
            intoEavesMaxOverrunMm : num(eaves, 'MaxOverrunPastEavesMm', 'SetOut__IntoEaves.'),
            maxAngleDeg           : Object.freeze({
                etr    : num(ang, 'etr', 'SetOut__MaxOpeningAngleDeg.'),
                manual : num(ang, 'manual', 'SetOut__MaxOpeningAngleDeg.')
            }),
            etrBracketByBays      : Object.freeze(bracket),
            rainSensorValeId      : sensCode('RainSensorValeId'),
            thermostatValeId      : sensCode('ThermostatValeId'),
            ridgeDTimberMm        : num(s0, 'DTimberMm', 'SetOut__RidgeDatumS0.'),
            ridgeSoffitDepthMm    : num(s0, 'SoffitDepthMm', 'SetOut__RidgeDatumS0.'),
            ridgeDatumPointSuMm   : Object.freeze(point.map(Number)),
            hostPaneHeadDsMm      : num(host, 'HeadDs', 'SetOut__HostPaneUnderVentMm.'),
            hostPaneSlopeLengthMm : num(host, 'SlopeLength', 'SetOut__HostPaneUnderVentMm.'),
            hostGlassTopMm        : num(raw, 'SetOut__HostGlassTopMm', ''),
            sashGlassClearMm      : num(raw, 'SetOut__SashGlassClearMm', ''),
            bayWidthsSumTolMm     : num(raw, 'SetOut__BayWidthsSumToleranceMm', ''),
            hinges                : hinges,
            trimOverrideMap       : Object.freeze(Object.assign({}, raw.SetOut__TrimOverrideMap || {}))
        };
        if (!(rules.sashGlassClearMm >= 0.0 && rules.bayWidthsSumTolMm > 0.0)) {
            throw new Error('RoofVentBuilder: SetOut__SashGlassClearMm must be 0 or more and SetOut__BayWidthsSumToleranceMm above 0');
        }
        // The kerb parts must add up, both ways round, or the record is wrong
        if (Math.abs(rules.kerbTopRailMm + rules.kerbClearMm + rules.kerbBottomRailMm - rules.kerbTotalMm) > 1e-6) {
            throw new Error('RoofVentBuilder: SetOut__KerbUpSlopeMm TopRail + Clear + BottomRail does not equal Total');
        }
        if (Math.abs(rules.kerbTopRailMm + rules.kerbClearMm + rules.intoEavesBottomRailMm - rules.intoEavesKerbTotalMm) > 1e-6) {
            throw new Error('RoofVentBuilder: SetOut__IntoEaves TopRail + Clear + BottomRailMm does not equal KerbTotalMm');
        }
        // The pitch range must hold the canonical pitch, inside a buildable 0 to 90 degrees
        if (!(rules.pitchMinDeg > 0.0 && rules.pitchMinDeg <= rules.canonicalPitchDeg
            && rules.canonicalPitchDeg <= rules.pitchMaxDeg && rules.pitchMaxDeg < 90.0)) {
            throw new Error('RoofVentBuilder: SetOut__PitchMinDeg ' + rules.pitchMinDeg + ' to SetOut__PitchMaxDeg ' + rules.pitchMaxDeg
                + ' must hold SetOut__CanonicalPitchDeg ' + rules.canonicalPitchDeg + ' inside 0 to 90 degrees');
        }
        // The stored nodes are drawn at the record's canonical pitch; this file's slope frame is built for it
        if (Math.abs(rules.canonicalPitchDeg - Na__DlRoofVent__PITCH_DEG) > 1e-9) {
            throw new Error('RoofVentBuilder: SetOut__CanonicalPitchDeg ' + rules.canonicalPitchDeg + ' does not match the builder slope frame ' + Na__DlRoofVent__PITCH_DEG);
        }
        const frozen = Object.freeze(rules);
        Na__DlRoofVent__RULES_CACHE.set(raw, frozen);
        return frozen;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Opener Part Lists (Assets Plus Catalogue Products) From the Record
    // ------------------------------------------------------------
    function Na__DlRoofVent__ReadOpenerSets(assemblyDoc) {
        const cfg    = assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator;
        const assets = cfg && cfg.Configurator__OpenerAssetRefs;
        if (!assets || !Array.isArray(assets.etr) || !Array.isArray(assets.manual)) {
            throw new Error('RoofVentBuilder: the assembly record has no Configurator__OpenerAssetRefs { common, etr, manual }');
        }
        const hit = Na__DlRoofVent__OPENER_CACHE.get(assets);
        if (hit) return hit;
        const prods  = (cfg.Configurator__OpenerProductRefs && typeof cfg.Configurator__OpenerProductRefs === 'object') ? cfg.Configurator__OpenerProductRefs : {};
        const etr    = new Set(assets.etr.concat(Array.isArray(prods.etr) ? prods.etr : []).map(String));
        const manual = new Set(assets.manual.concat(Array.isArray(prods.manual) ? prods.manual : []).map(String));
        etr.forEach((id) => {
            if (manual.has(id)) throw new Error('RoofVentBuilder: ' + id + ' is listed under both openers in Configurator__OpenerAssetRefs');
        });
        const sets = Object.freeze({ etr : etr, manual : manual });
        Na__DlRoofVent__OPENER_CACHE.set(assets, sets);
        return sets;
    }
    // ------------------------------------------------------------


    // FUNCTION | Clamp a Bay Count to the Record's Allowed Counts
    // ------------------------------------------------------------
    function Na__DlRoofVent__ClampBays(value, R, fallbackBays) {
        const lo = R.baysAllowed[0];
        const hi = R.baysAllowed[R.baysAllowed.length - 1];
        let b = Math.round(Number(value));
        if (!Number.isFinite(b)) b = Math.round(Number(fallbackBays));
        if (!Number.isFinite(b)) b = lo;
        return Math.max(lo, Math.min(hi, b));
    }
    // ------------------------------------------------------------


    // FUNCTION | Find a Record Parameter Definition by Key
    // ------------------------------------------------------------
    function Na__DlRoofVent__RecordParamDef(assemblyDoc, key) {
        const cfg  = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator) || {};
        const defs = Array.isArray(cfg.Configurator__Parameters) ? cfg.Configurator__Parameters : [];
        for (let i = 0; i < defs.length; i++) {
            if (defs[i] && defs[i].Param__Key === key) return defs[i];
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Detect Whether an Assembly Uses the Roof Vent Parametric Engine
    // ------------------------------------------------------------
    function Na__DlRoofVent__IsRoofVentAssembly(assemblyDoc) {
        const cfg = assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator;
        if (!cfg || cfg.Configurator__Enabled !== true) return false;
        const eng = String(cfg.Configurator__EngineType || '');
        return eng === 'RoofVentParametric' || eng === 'RoofVentSystemParametric';
    }
    // ------------------------------------------------------------


    // FUNCTION | Detect Whether a Raw Parameter Object Belongs to a Roof Vent
    // ------------------------------------------------------------
    function Na__DlRoofVent__IsRoofVentParams(rawParams) {
        if (!rawParams || typeof rawParams !== 'object') return false;
        return ('VentBays' in rawParams)
            || ('OpenerType' in rawParams)
            || ('OverallVentWidthMm' in rawParams)
            || ('BarCentresMm' in rawParams)
            || ('VentUpSlopeMm' in rawParams)
            || ('TopRailWidthMm' in rawParams)
            || ('IntoEaves' in rawParams)
            || ('PitchDeg' in rawParams)
            || ('ExternalFinishMat' in rawParams);
    }
    // ------------------------------------------------------------


    // FUNCTION | Compute Allowed Width Bounds From the Record (SetOut__MinOverallWidthMmByBays, SetOut__MaxOverallWidthMm)
    // ------------------------------------------------------------
    function Na__DlRoofVent__ComputeWidthBoundsMm(ventBays, openerType, assemblyDoc) {
        const R        = Na__DlRoofVent__ReadSetOutRules(assemblyDoc);
        const bayDef   = Na__DlRoofVent__RecordParamDef(assemblyDoc, 'VentBays');
        const bays     = Na__DlRoofVent__ClampBays(ventBays, R, bayDef ? bayDef.Param__Default : NaN);
        const isMan    = String(openerType || 'etr').toLowerCase() === 'manual';
        const row      = R.minOverallWidthMm[bays];
        const minWidth = isMan ? row.manual : row.etr;

        return {
            bays            : bays,
            minOverallMm    : minWidth,
            maxOverallMm    : R.maxOverallWidthMm,
            minBarCentresMm : Math.ceil(minWidth / bays),
            maxBarCentresMm : Math.floor(R.maxOverallWidthMm / bays)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Return the Record's Parameter Definitions (Width and Kerb Bounds Follow SetOutRules)
    // ------------------------------------------------------------
    function Na__DlRoofVent__ParameterDefs(assemblyDoc) {
        const cfg     = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator) || {};
        const rawDefs = Array.isArray(cfg.Configurator__Parameters) ? cfg.Configurator__Parameters : [];
        if (rawDefs.length === 0) {
            throw new Error('RoofVentBuilder: the assembly record has no Configurator__Parameters');
        }
        const R   = Na__DlRoofVent__ReadSetOutRules(assemblyDoc);
        let minAnyWidth   = Infinity;
        let minAnyCentres = Infinity;
        for (let b = 0; b < R.baysAllowed.length; b++) {
            const bays = R.baysAllowed[b];
            const row  = R.minOverallWidthMm[bays];
            const lo   = Math.min(row.etr, row.manual);
            minAnyWidth   = Math.min(minAnyWidth, lo);
            minAnyCentres = Math.min(minAnyCentres, Math.ceil(lo / bays));
        }
        const out = [];
        for (let i = 0; i < rawDefs.length; i++) {
            const d = rawDefs[i];
            if (!d || !d.Param__Key) continue;
            const copy = Object.assign({}, d);
            if (copy.Param__Key === 'OverallVentWidthMm') {
                copy.Param__Min = minAnyWidth;                                   // <-- a Manual single is 380, an ETR single 475 (POST 08 item 4)
                copy.Param__Max = R.maxOverallWidthMm;
            } else if (copy.Param__Key === 'BarCentresMm') {
                copy.Param__Min = minAnyCentres;
                copy.Param__Max = Math.floor(R.maxOverallWidthMm / R.baysAllowed[0]);
            } else if (copy.Param__Key === 'VentUpSlopeMm') {
                copy.Param__Min = R.upSlopeMinMm;
                copy.Param__Max = R.upSlopeMaxMm;
            } else if (copy.Param__Key === 'PitchDeg') {
                copy.Param__Min = R.pitchMinDeg;                                 // <-- SetOut__PitchMinDeg and SetOut__PitchMaxDeg
                copy.Param__Max = R.pitchMaxDeg;
            }
            out.push(copy);
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | Return the Record's Presets List
    // ------------------------------------------------------------
    function Na__DlRoofVent__Presets(assemblyDoc) {
        const cfg = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator) || {};
        return Array.isArray(cfg.Configurator__Presets) ? cfg.Configurator__Presets : [];
    }
    // ------------------------------------------------------------


    // FUNCTION | Extract Synchronised Default Parameter Set For Roof Vent Assembly
    // ------------------------------------------------------------
    function Na__DlRoofVent__DefaultParams(assemblyDoc) {
        const R    = Na__DlRoofVent__ReadSetOutRules(assemblyDoc);
        const defs = Na__DlRoofVent__ParameterDefs(assemblyDoc);
        const out  = {};

        let schemaHasOverall = false;
        let schemaHasCentres = false;

        for (let i = 0; i < defs.length; i++) {
            const p = defs[i];
            if (!p || !p.Param__Key || p.Param__Default === undefined) continue;
            out[p.Param__Key] = p.Param__Default;
            if (p.Param__Key === 'OverallVentWidthMm') schemaHasOverall = true;
            if (p.Param__Key === 'BarCentresMm')       schemaHasCentres = true;
        }

        const required = ['VentBays', 'VentUpSlopeMm', 'TopRailWidthMm', 'OpenerType', 'ShowSensorsAndControl',
            'ExternalFinishMat', 'InternalFinishMat', 'HardwareFinishMat'];
        for (let i = 0; i < required.length; i++) {
            if (out[required[i]] === undefined) {
                throw new Error('RoofVentBuilder: Configurator__Parameters has no default for ' + required[i]);
            }
        }

        if (out.IntoEaves === undefined) out.IntoEaves = 'off';                 // <-- the record has no switch: a standard kerb
        if (out.PitchDeg === undefined) out.PitchDeg = R.canonicalPitchDeg;     // <-- the record has no pitch control: its drawn pitch

        const bays = Na__DlRoofVent__ClampBays(out.VentBays, R, R.baysAllowed[0]);
        out.VentBays = bays;

        if (!schemaHasOverall && !schemaHasCentres) {
            out.OverallVentWidthMm = R.defaultOverallWidthMm;
            out.BarCentresMm       = R.defaultBarCentresMm;
        } else if (schemaHasCentres && !schemaHasOverall) {
            out.OverallVentWidthMm = Math.round((Number(out.BarCentresMm) || R.defaultBarCentresMm) * bays);
        } else if (schemaHasOverall && !schemaHasCentres) {
            out.BarCentresMm = Math.round((Number(out.OverallVentWidthMm) || R.defaultOverallWidthMm) / bays);
        }

        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check a Host's Per-Bay Widths (DATUM D26 Final): Never Clamped, Refused With Their Numbers
    // ------------------------------------------------------------
    // BayWidthsMm: one width per bay from the vent frame's -X end, each above 0, adding up to OverallVentWidthMm (when
    // given) within SetOut__BayWidthsSumToleranceMm. The limits for the bay count and opener are checked across the
    // vent's stations, StationWidthMm (a ridge end counts; default the built width), so a vent stopped at a ridge block
    // is never pushed back out to the bay-count minimum. The built width (the sum) must still reach the single-bay
    // minimum for the opener and stay within the maximum, and every bay must hold a pane of C.minPaneWidthMm.
    // Writes the clean list, StationWidthMm, OverallVentWidthMm (the sum, to 4 places) and BarCentresMm into merged.
    function Na__DlRoofVent__CheckBayWidths(R, merged, raw, bayList, bounds, hasStation) {
        const C    = Na__DlRoofVent__CAD;
        const bays = merged.VentBays;
        const fail = (why) => { throw new Error('RoofVentBuilder: BayWidthsMm ' + JSON.stringify(bayList) + ' refused: ' + why); };
        if (!Array.isArray(bayList) || bayList.length === 0) fail('it must be a list of bay widths, mm');
        if (bayList.length !== bays) fail('it has ' + bayList.length + ' widths for ' + bays + ' bays (VentBays)');
        const list = bayList.map(Number);
        if (list.some((w) => !Number.isFinite(w) || w <= 0.0)) fail('every width must be a number above 0');
        const sum   = list.reduce((acc, w) => acc + w, 0.0);
        const built = Na__DlRoofVent__Round4(sum);
        const tol   = R.bayWidthsSumTolMm;
        if (raw.OverallVentWidthMm !== undefined && raw.OverallVentWidthMm !== null && String(raw.OverallVentWidthMm).trim() !== '') {
            const overall = Number(raw.OverallVentWidthMm);
            if (!Number.isFinite(overall) || Math.abs(overall - sum) > tol) {
                fail('they add up to ' + built + ', not OverallVentWidthMm ' + raw.OverallVentWidthMm + ' (within ' + tol + ' mm)');
            }
        }
        const opener   = merged.OpenerType;
        const oneBay   = R.minOverallWidthMm[1] || R.minOverallWidthMm[R.baysAllowed[0]];
        const singleMn = opener === 'manual' ? oneBay.manual : oneBay.etr;
        if (built < singleMn - 1e-9) fail('the built width ' + built + ' is below the single-bay ' + opener + ' minimum ' + singleMn);
        if (built > R.maxOverallWidthMm + 1e-9) fail('the built width ' + built + ' is above SetOut__MaxOverallWidthMm ' + R.maxOverallWidthMm);
        const station = hasStation ? Number(raw.StationWidthMm) : built;
        if (!Number.isFinite(station)) fail('StationWidthMm ' + raw.StationWidthMm + ' is not a number');
        if (station < built - tol) fail('StationWidthMm ' + station + ' is narrower than the built width ' + built);
        if (station < bounds.minOverallMm - 1e-9 || station > R.maxOverallWidthMm + 1e-9) {
            fail('StationWidthMm ' + station + ' is outside ' + bounds.minOverallMm + ' to ' + R.maxOverallWidthMm
                + ' (SetOut__MinOverallWidthMmByBays ' + bays + ' ' + opener + ' to SetOut__MaxOverallWidthMm)');
        }
        // Every bay holds a sash pane and a host pane of at least C.minPaneWidthMm (the builder's narrowest pane)
        for (let b = 0; b < bays; b++) {
            const sashW = list[b] - (b === 0 ? C.outerDguOffsetFromBarMm : C.mullionDguHalfGapMm)
                - (b === bays - 1 ? C.outerDguOffsetFromBarMm : C.mullionDguHalfGapMm);
            const hostW = list[b] - 2.0 * C.hostDguHalfGapMm;
            if (Math.min(sashW, hostW) < C.minPaneWidthMm - 1e-9) {
                fail('bay ' + (b + 1) + ' (' + list[b] + ' mm) holds a ' + Na__DlRoofVent__Round4(Math.min(sashW, hostW)) + ' mm pane, below ' + C.minPaneWidthMm);
            }
        }
        merged.BayWidthsMm        = list;
        merged.StationWidthMm     = Na__DlRoofVent__Round4(station);
        merged.OverallVentWidthMm = built;
        merged.BarCentresMm       = Math.round(built / bays);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Vent's Stations Along the Ridge: Bars, Mullions, the Middle Station and the Hinges (D26, D29)
    // ------------------------------------------------------------
    // From normalised parameters. With no BayWidthsMm the bays are equal, exactly as before; with a list the stations
    // follow it from -W/2. midX is the opener's station: the middle mullion for an even bay count, the middle bay's
    // centre for an odd one (0 with equal bays). Hinges per SetOut__Hinges (SetOut__HingesNote); hingeBays are the
    // ridge lead's hinge bays along X. Exported so a host sets out from the one formula, never a copy.
    function Na__DlRoofVent__VentStations(assemblyDoc, params) {
        const R      = Na__DlRoofVent__ReadSetOutRules(assemblyDoc);
        const R4     = Na__DlRoofVent__Round4;
        const bays   = params.VentBays;
        const width  = params.OverallVentWidthMm;
        const halfW  = width * 0.5;
        const list   = Array.isArray(params.BayWidthsMm) ? params.BayWidthsMm : null;
        const mullionXs = [];
        if (list) {
            let cum = 0.0;
            for (let k = 1; k < bays; k++) {
                cum += Number(list[k - 1]);
                mullionXs.push(R4(-halfW + cum));
            }
        } else {
            for (let k = 1; k < bays; k++) {
                mullionXs.push(R4(-halfW + k * (width / bays)));
            }
        }
        const barStations = [-halfW].concat(mullionXs).concat([halfW]);
        let midX = 0.0;
        if (list) {
            midX = (bays % 2 === 0) ? mullionXs[bays / 2 - 1] : R4(0.5 * (barStations[(bays - 1) / 2] + barStations[(bays + 1) / 2]));
            if (Math.abs(midX) < 5e-5) midX = 0.0;
        }
        const H     = R.hinges;
        const inset = Math.min(H.cornerInsetMm, halfW - H.cornerEndClearMm);
        const hingeXs = H.middleHingeBays.includes(bays)
            ? [R4(-halfW + inset), midX, R4(halfW - inset)]
            : [R4(-halfW + inset), R4(halfW - inset)];
        const halfBay = H.leafLengthMm * 0.5 + H.bayEndClearMm;
        return {
            bays        : bays,
            widthMm     : width,
            halfW       : halfW,
            mullionXs   : mullionXs,
            barStations : barStations,
            midX        : midX,
            hingeXs     : hingeXs,
            hingeBayHalfMm : halfBay,
            hingeBays   : hingeXs.map((x) => [R4(x - halfBay), R4(x + halfBay)])
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Clamp and Normalise Roof Vent Parameters (Synchronising Width & Centres)
    // ------------------------------------------------------------
    function Na__DlRoofVent__NormaliseParams(assemblyDoc, rawParams, patchHints) {
        const R        = Na__DlRoofVent__ReadSetOutRules(assemblyDoc);
        const defaults = Na__DlRoofVent__DefaultParams(assemblyDoc);
        const raw      = (rawParams && typeof rawParams === 'object') ? rawParams : {};
        const hints    = (patchHints && typeof patchHints === 'object') ? patchHints : raw;
        const merged   = Object.assign({}, defaults, raw);
        const has      = (k) => Object.prototype.hasOwnProperty.call(raw, k) && raw[k] !== null && raw[k] !== undefined && String(raw[k]).trim() !== '';
        const bayList  = (raw.BayWidthsMm !== undefined && raw.BayWidthsMm !== null) ? raw.BayWidthsMm : null;   // <-- an empty list is refused, not ignored

        // 1. Bay count (SetOut__BaysAllowed); a per-bay list with no VentBays gives it, and a list is never clamped
        if (bayList && !has('VentBays') && Array.isArray(bayList)) merged.VentBays = bayList.length;
        let bays = Math.round(Number(merged.VentBays));
        if (!R.baysAllowed.includes(bays)) {
            if (bayList) throw new Error('RoofVentBuilder: VentBays ' + merged.VentBays + ' is not one of SetOut__BaysAllowed ' + R.baysAllowed.join(', ') + ' (with BayWidthsMm)');
            bays = defaults.VentBays;
        }
        merged.VentBays = bays;

        // 2. Opener mechanism ('etr' vs 'manual') & ancillary sensor toggle
        const openerRaw = String(merged.OpenerType || 'etr').toLowerCase();
        merged.OpenerType            = openerRaw === 'manual' ? 'manual' : 'etr';
        merged.ShowSensorsAndControl = String(merged.ShowSensorsAndControl || 'on') === 'off' ? 'off' : 'on';

        // 3. Top Rail section: one of the record's options, else the record's default
        const trDef  = Na__DlRoofVent__RecordParamDef(assemblyDoc, 'TopRailWidthMm');
        const trOpts = (trDef && Array.isArray(trDef.Param__Options)) ? trDef.Param__Options.map((o) => String(o.Value)) : [];
        merged.TopRailWidthMm = trOpts.includes(String(merged.TopRailWidthMm)) ? String(merged.TopRailWidthMm) : String(defaults.TopRailWidthMm);

        // 3B. Into eaves (SetOut__IntoEaves): 'on' builds the deep bottom rail; anything else is 'off'
        merged.IntoEaves = (merged.IntoEaves === true || String(merged.IntoEaves).toLowerCase() === 'on') ? 'on' : 'off';

        // 4. Coupled OverallVentWidthMm <-> BarCentresMm within Vale CAD min/max bounds
        const bounds         = Na__DlRoofVent__ComputeWidthBoundsMm(bays, merged.OpenerType, assemblyDoc);
        const hintHasOverall = Object.prototype.hasOwnProperty.call(hints, 'OverallVentWidthMm');
        const hintHasCentres = Object.prototype.hasOwnProperty.call(hints, 'BarCentresMm');
        const hintHasBays    = Object.prototype.hasOwnProperty.call(hints, 'VentBays');

        if (bayList) {
            // 4A. Per-bay widths (DATUM D26 final, SetOut__BayWidthsNote): checked across the stations, never clamped
            Na__DlRoofVent__CheckBayWidths(R, merged, raw, bayList, bounds, has('StationWidthMm'));
        } else {
            let overallW = Number(merged.OverallVentWidthMm);
            if (hintHasCentres && !hintHasOverall) {
                overallW = Math.round((Number(hints.BarCentresMm) || defaults.BarCentresMm) * bays);
            } else if (hintHasOverall && !hintHasCentres) {
                overallW = Math.round(Number(hints.OverallVentWidthMm) || defaults.OverallVentWidthMm);
            } else if (hintHasBays && !hintHasOverall && !hintHasCentres) {
                const prevCentres = Number(merged.BarCentresMm) || defaults.BarCentresMm;
                overallW = Math.round(prevCentres * bays);
            } else if (!Number.isFinite(overallW) || overallW <= 0) {
                overallW = Math.round((Number(merged.BarCentresMm) || defaults.BarCentresMm) * bays);
            }

            overallW = Math.max(bounds.minOverallMm, Math.min(bounds.maxOverallMm, Math.round(overallW)));
            merged.OverallVentWidthMm = overallW;
            merged.BarCentresMm       = Math.round(overallW / bays);
        }

        // 4B. The host's glass top over its bar datum (DATUM D30): a number when given, else the record's own (not stored)
        if (has('HostGlassTopMm')) {
            const top = Number(raw.HostGlassTopMm);
            if (!Number.isFinite(top)) throw new Error('RoofVentBuilder: HostGlassTopMm ' + raw.HostGlassTopMm + ' is not a number (mm above the 03 - Datum)');
            merged.HostGlassTopMm = top;
        }

        // 5. Up-slope kerb length (SetOut__KerbUpSlopeMm Min and Max)
        let upSlope = Math.round(Number(merged.VentUpSlopeMm));
        if (!Number.isFinite(upSlope)) upSlope = Number(defaults.VentUpSlopeMm);
        merged.VentUpSlopeMm = Math.max(R.upSlopeMinMm, Math.min(R.upSlopeMaxMm, upSlope));

        // 5B. Roof pitch (SetOut__PitchMinDeg and Max), held to 2 decimal places; an empty value takes the default
        const pitchRaw = merged.PitchDeg;
        let   pitchDeg = (pitchRaw === null || pitchRaw === undefined || String(pitchRaw).trim() === '') ? NaN : Number(pitchRaw);
        if (!Number.isFinite(pitchDeg)) pitchDeg = Number(defaults.PitchDeg);
        merged.PitchDeg = Math.round(Math.max(R.pitchMinDeg, Math.min(R.pitchMaxDeg, pitchDeg)) * 100) / 100;

        // 6. Finish keys: any DataLib key passes through unchanged (DATUM D15, 08-Dec-2026: a host maps the finish
        //    SLOT to its own colours, so a key this record does not list is reported by ApplyToBundle, never swapped).
        //    Only an empty or non-string value takes the record's default.
        const finishKeys = ['ExternalFinishMat', 'InternalFinishMat', 'HardwareFinishMat'];
        for (let i = 0; i < finishKeys.length; i++) {
            const k = finishKeys[i];
            if (typeof merged[k] !== 'string' || merged[k].trim() === '') merged[k] = defaults[k];
        }

        return merged;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Concise Human Summary of a Roof Vent Parameter Set
    // ------------------------------------------------------------
    // The opening angle is shown only when the record is passed (it is the home of that number).
    function Na__DlRoofVent__SummarizeParams(rawParams, assemblyDoc) {
        const p       = rawParams || {};
        const R       = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator && assemblyDoc.DetailAssembly__Record__Configurator.Configurator__SetOutRules)
            ? Na__DlRoofVent__ReadSetOutRules(assemblyDoc)
            : null;
        const bays    = Math.max(1, Math.round(Number(p.VentBays) || 1));
        const widthMm = Math.round(Number(p.OverallVentWidthMm) || (bays * (Number(p.BarCentresMm) || 0)));
        const ctrsMm  = Math.round(widthMm / bays);
        const isMan   = String(p.OpenerType || 'etr') === 'manual';
        const angLbl  = R ? (' (' + (isMan ? R.maxAngleDeg.manual : R.maxAngleDeg.etr) + '°)') : '';
        const opLbl   = (isMan ? 'Manual Brass' : 'ETR Chain') + angLbl;
        const canonD  = R ? R.canonicalPitchDeg : Na__DlRoofVent__PITCH_DEG;
        const pitchN  = Number(p.PitchDeg);
        const pitchLb = (Number.isFinite(pitchN) && Math.abs(pitchN - canonD) > 1e-9) ? (' · ' + pitchN + '° Pitch') : '';
        const trLbl   = (String(p.TopRailWidthMm || '') === '82' ? ' · 82mm Top Rail' : '') + (String(p.IntoEaves || '') === 'on' ? ' · Into Eaves' : '') + pitchLb;
        const extLbl  = Na__DlRoofVent__FINISH_LABELS[p.ExternalFinishMat] || String(p.ExternalFinishMat || '');
        const intLbl  = Na__DlRoofVent__FINISH_LABELS[p.InternalFinishMat] || String(p.InternalFinishMat || '');

        return bays + '-Bay ' + opLbl + ' · ' + widthMm + 'mm (' + ctrsMm + ' c/c)' + trLbl + ' · ' + extLbl + ' / ' + intLbl;
    }
    // ------------------------------------------------------------


    // FUNCTION | List Finish Keys the Record's Parameter Options Do Not Name (Reported, Never Swapped: D15)
    // ------------------------------------------------------------
    function Na__DlRoofVent__UnknownFinishKeys(assemblyDoc, params) {
        const out  = [];
        const keys = ['ExternalFinishMat', 'InternalFinishMat', 'HardwareFinishMat'];
        for (let i = 0; i < keys.length; i++) {
            const def  = Na__DlRoofVent__RecordParamDef(assemblyDoc, keys[i]);
            const opts = (def && Array.isArray(def.Param__Options)) ? def.Param__Options.map((o) => o.Value) : [];
            if (params && typeof params[keys[i]] === 'string' && !opts.includes(params[keys[i]])) {
                out.push({ Param : keys[i], Key : params[keys[i]] });
            }
        }
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Geometry, Sweep & Finish Transformation Helpers
// -----------------------------------------------------------------------------

    function Na__DlRoofVent__Round3(n) {
        return Math.round(n * 1000) / 1000;
    }

    function Na__DlRoofVent__Round4(n) {
        return Math.round(n * 10000) / 10000;
    }

    function Na__DlRoofVent__Round6(n) {
        return Math.round(n * 1000000) / 1000000;
    }

    function Na__DlRoofVent__PointAtXuv(datumOriginSu, xMm, uMm, vMm) {
        const U = Na__DlRoofVent__UP_SLOPE_SU;
        const V = Na__DlRoofVent__ROOF_NORMAL_SU;
        return [
            Na__DlRoofVent__Round4(xMm),
            Na__DlRoofVent__Round4(datumOriginSu[1] + uMm * U[1] + vMm * V[1]),
            Na__DlRoofVent__Round4(datumOriginSu[2] + uMm * U[2] + vMm * V[2])
        ];
    }

    function Na__DlRoofVent__AddSlopeDelta(ptSuMm, deltaSlopeMm) {
        if (!Array.isArray(ptSuMm) || Math.abs(deltaSlopeMm) < 0.005) return ptSuMm;
        const D = Na__DlRoofVent__DOWN_SLOPE_SU;
        return [
            Na__DlRoofVent__Round4(ptSuMm[0]),
            Na__DlRoofVent__Round4(ptSuMm[1] + deltaSlopeMm * D[1]),
            Na__DlRoofVent__Round4(ptSuMm[2] + deltaSlopeMm * D[2])
        ];
    }

    // FUNCTION | Pitch-General Top Rail Back Datum Station s0(theta) From Ridge Centreline (Rev 03 Item 1)
    // ------------------------------------------------------------
    // s0(theta) = (d_timber + soffitDepth * sin(theta)) / cos(theta), coefficients from SetOut__RidgeDatumS0
    // (48.946592 mm at 22.5 deg with the record's 28 and 45)
    // ------------------------------------------------------------
    function Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(pitchDeg, assemblyDoc) {
        const R     = Na__DlRoofVent__ReadSetOutRules(assemblyDoc);
        const deg   = Number.isFinite(Number(pitchDeg)) ? Number(pitchDeg) : R.canonicalPitchDeg;
        const theta = (deg * Math.PI) / 180.0;
        return (R.ridgeDTimberMm + R.ridgeSoffitDepthMm * Math.sin(theta)) / Math.cos(theta);
    }
    // ------------------------------------------------------------


    // FUNCTION | Pitch-General Plumb-Cut Profile Coordinate u_plumb(theta, v) Against 47_2001 Ridge Core Web
    // ------------------------------------------------------------
    // u_plumb(theta, v) = s0(theta) - (d_web + c_clear) / cos(theta) + v * tan(theta)
    //                   = (d_timber - (d_web + c_clear)) / cos(theta) + (soffitDepth + v) * tan(theta)
    // At theta = 22.5 deg:
    //   44_2005 (c_clear = 0.05 mm): v = 22.0 -> 51.5108 mm, v = 34.0 -> 56.4814 mm
    //   44_2009 (c_clear = 0.06 mm): v = 34.0 -> 56.4706 mm, v = 35.8 -> 57.2161 mm
    // ------------------------------------------------------------
    function Na__DlRoofVent__ComputeRidgePlumbCutUMm(pitchDeg, vMm, cClearMm, assemblyDoc) {
        const R     = Na__DlRoofVent__ReadSetOutRules(assemblyDoc);
        const deg   = Number.isFinite(Number(pitchDeg)) ? Number(pitchDeg) : R.canonicalPitchDeg;
        const theta = (deg * Math.PI) / 180.0;
        const dWeb  = Na__DlRoofVent__CAD.ridgeCoreWebHalfWidthMm;
        const uRaw  = (R.ridgeDTimberMm - (dWeb + Number(cClearMm))) / Math.cos(theta)
            + (R.ridgeSoffitDepthMm + Number(vMm)) * Math.tan(theta);
        return Na__DlRoofVent__Round4(uRaw);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Rev 03 Fallback Glazing Seal & Foam Profile2d Docs (44_2017..2020) When Absent
    // ------------------------------------------------------------
    function Na__DlRoofVent__EnsureRev03GlazingSealProfiles(derivedAsst) {
        if (!derivedAsst || typeof derivedAsst !== 'object' || Object.keys(derivedAsst).length === 0) return;
        const SEAL_MAT = 'MAT180__Seal__EpdmGasket__Black';

        const makeProfileDoc = (valeId, ring) => {
            let minU = Infinity;
            let maxU = -Infinity;
            let minV = Infinity;
            let maxV = -Infinity;
            for (let i = 0; i < ring.length; i++) {
                if (ring[i][0] < minU) minU = ring[i][0];
                if (ring[i][0] > maxU) maxU = ring[i][0];
                if (ring[i][1] < minV) minV = ring[i][1];
                if (ring[i][1] > maxV) maxV = ring[i][1];
            }
            const perim = [];
            for (let i = 0; i < ring.length; i++) {
                perim.push({
                    Edge__StartMm     : ring[i].slice(),
                    Edge__EndMm       : ring[(i + 1) % ring.length].slice(),
                    Edge__ColourHex   : '#404040',
                    Edge__IsDisplayed : true
                });
            }
            return {
                DetailAsset__Record__Schema   : 'ObjectLibrary__Schema__UnifiedAsset__0.0.2',
                DetailAsset__Record__Identity : {
                    Identity__ValeId : valeId,
                    Identity__Tier   : 'profile',
                    Identity__Status : 'Under Review'
                },
                DetailAsset__Record__Profile2d : {
                    Profile__SectionFrame          : 'AcrossX_OutwardY_DatumOrigin',
                    Profile__Units                 : 'mm',
                    Profile__OriginPointMm         : [0.0, 0.0],
                    Profile__ReferenceStubLengthMm : 300.0,
                    Profile__BoundsMm              : {
                        MinMm          : [Na__DlRoofVent__Round4(minU), Na__DlRoofVent__Round4(minV)],
                        MaxMm          : [Na__DlRoofVent__Round4(maxU), Na__DlRoofVent__Round4(maxV)],
                        WidthAcrossMm  : Na__DlRoofVent__Round4(maxU - minU),
                        DepthOutwardMm : Na__DlRoofVent__Round4(maxV - minV)
                    },
                    Profile__Regions : [
                        {
                            Region__Id          : 'REG-01',
                            Region__Material    : SEAL_MAT,
                            Region__SlotTag     : null,
                            Region__OuterRingMm : ring,
                            Region__HoleRingsMm : []
                        }
                    ],
                    Profile__PerimeterEdges : perim
                },
                DetailAsset__Record__Geometry3d : {
                    Geometry__Mode       : 'InlineMesh3d',
                    Geometry__VerticesMm : [],
                    Geometry__Normals    : [],
                    Geometry__Uvs        : [],
                    Geometry__Faces      : [],
                    Geometry__Edges      : []
                }
            };
        };

        if (!derivedAsst['44_2017']) {
            derivedAsst['44_2017'] = makeProfileDoc('44_2017', [
                [-6.96, -7.96], [0.0, -7.96], [-0.4502, -6.6798], [-0.8208, -5.3744], [-1.1106, -4.0487],
                [-1.3183, -2.7076], [-1.4433, -1.3564], [-1.485, 0.0], [-1.4433, 1.3564], [-1.3183, 2.7076],
                [-1.1106, 4.0487], [-0.8208, 5.3744], [-0.4502, 6.6798], [0.0, 7.96], [-6.96, 7.96]
            ]);
        }
        if (!derivedAsst['44_2018']) {
            derivedAsst['44_2018'] = makeProfileDoc('44_2018', [
                [-2.96, -4.96], [0.0, -4.96], [-0.1768, -3.9773], [-0.3145, -2.9885], [-0.4131, -1.9949],
                [-0.4723, -0.9982], [-0.492, 0.0], [-0.4723, 0.9982], [-0.4131, 1.9949], [-0.3145, 2.9885],
                [-0.1768, 3.9773], [0.0, 4.96], [-2.96, 4.96]
            ]);
        }
        if (!derivedAsst['44_2019']) {
            derivedAsst['44_2019'] = makeProfileDoc('44_2019', [
                [-4.75, 0.0], [4.75, 0.0], [4.75, 2.9], [-4.75, 2.9]
            ]);
        }
        if (!derivedAsst['44_2020']) {
            const rWave = 9.0 / 14.0;
            const yMid  = 1.9 - rWave;
            const ring  = [[-4.5, 0.0], [4.5, 0.0]];
            for (let j = 0; j < 7; j++) {
                const xc     = 4.5 - (2 * j + 1) * rWave;
                const isPeak = (j % 2) === 0;
                const kStart = (j === 0) ? 0 : 1;
                for (let k = kStart; k <= 6; k++) {
                    const phi = isPeak ? ((k * Math.PI) / 6.0) : (-(k * Math.PI) / 6.0);
                    ring.push([
                        Na__DlRoofVent__Round4(xc + rWave * Math.cos(phi)),
                        Na__DlRoofVent__Round4(yMid + rWave * Math.sin(phi))
                    ]);
                }
            }
            derivedAsst['44_2020'] = makeProfileDoc('44_2020', ring);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Rev 04 Fallback Ridge Flashing, Tenon, Saddle & Swivel-Head Assets When Absent
    // ------------------------------------------------------------
    function Na__DlRoofVent__EnsureRev04RidgeFlashingAssets(derivedAsst) {
        if (!derivedAsst || typeof derivedAsst !== 'object' || Object.keys(derivedAsst).length === 0) return;
        const LEAD_MAT  = 'MAT621__Metal__Sheet__WeatheredLead';
        const MILL_MAT  = 'MAT622__Metal__Extrusion__MillAluminium';
        const ACCOY_MAT = 'MAT542__Timber__Accoya';
        const BRASS_MAT = 'MAT612__Metal__Ironmongery__Brass';

        const makeProfileDoc = (valeId, faceMat, ring) => {
            let minU = Infinity;
            let maxU = -Infinity;
            let minV = Infinity;
            let maxV = -Infinity;
            for (let i = 0; i < ring.length; i++) {
                if (ring[i][0] < minU) minU = ring[i][0];
                if (ring[i][0] > maxU) maxU = ring[i][0];
                if (ring[i][1] < minV) minV = ring[i][1];
                if (ring[i][1] > maxV) maxV = ring[i][1];
            }
            const perim = [];
            for (let i = 0; i < ring.length; i++) {
                perim.push({
                    Edge__StartMm     : ring[i].slice(),
                    Edge__EndMm       : ring[(i + 1) % ring.length].slice(),
                    Edge__ColourHex   : '#666666',
                    Edge__IsDisplayed : true
                });
            }
            return {
                DetailAsset__Record__Schema   : 'ObjectLibrary__Schema__UnifiedAsset__0.0.2',
                DetailAsset__Record__Identity : {
                    Identity__ValeId : valeId,
                    Identity__Tier   : 'profile',
                    Identity__Status : 'Under Review'
                },
                DetailAsset__Record__Profile2d : {
                    Profile__SectionFrame          : 'AcrossX_OutwardY_DatumOrigin',
                    Profile__Units                 : 'mm',
                    Profile__OriginPointMm         : [0.0, 0.0],
                    Profile__ReferenceStubLengthMm : 300.0,
                    Profile__BoundsMm              : {
                        MinMm          : [Na__DlRoofVent__Round4(minU), Na__DlRoofVent__Round4(minV)],
                        MaxMm          : [Na__DlRoofVent__Round4(maxU), Na__DlRoofVent__Round4(maxV)],
                        WidthAcrossMm  : Na__DlRoofVent__Round4(maxU - minU),
                        DepthOutwardMm : Na__DlRoofVent__Round4(maxV - minV)
                    },
                    Profile__Regions : [
                        {
                            Region__Id          : 'REG-01',
                            Region__Material    : faceMat,
                            Region__SlotTag     : null,
                            Region__OuterRingMm : ring,
                            Region__HoleRingsMm : []
                        }
                    ],
                    Profile__PerimeterEdges : perim
                },
                DetailAsset__Record__Geometry3d : {
                    Geometry__Mode       : 'InlineMesh3d',
                    Geometry__VerticesMm : [],
                    Geometry__Normals    : [],
                    Geometry__Uvs        : [],
                    Geometry__Faces      : [],
                    Geometry__Edges      : []
                }
            };
        };

        const makeBoxMeshDoc = (valeId, tier, xRange, yRange, zRange, faceMat) => {
            const [x0, x1] = xRange;
            const [y0, y1] = yRange;
            const [z0, z1] = zRange;
            const verts = [
                [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
                [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
            ];
            return {
                DetailAsset__Record__Schema   : 'ObjectLibrary__Schema__UnifiedAsset__0.0.2',
                DetailAsset__Record__Identity : {
                    Identity__ValeId : valeId,
                    Identity__Tier   : tier,
                    Identity__Status : 'Under Review'
                },
                DetailAsset__Record__Geometry3d : {
                    Geometry__Mode       : 'InlineMesh3d',
                    Geometry__VerticesMm : verts,
                    Geometry__Normals    : verts.map(() => [0, 0, 1]),
                    Geometry__Uvs        : verts.map(() => [0, 0]),
                    Geometry__Faces      : [
                        { Face__Material : faceMat, Face__Indices : [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7] }
                    ],
                    Geometry__Edges      : [
                        { Edge__StartMm : [x0, y0, z0], Edge__EndMm : [x1, y0, z0], Edge__IsDisplayed : true },
                        { Edge__StartMm : [x1, y0, z0], Edge__EndMm : [x1, y1, z0], Edge__IsDisplayed : true },
                        { Edge__StartMm : [x1, y1, z0], Edge__EndMm : [x0, y1, z0], Edge__IsDisplayed : true },
                        { Edge__StartMm : [x0, y1, z0], Edge__EndMm : [x0, y0, z0], Edge__IsDisplayed : true }
                    ]
                }
            };
        };

        if (!derivedAsst['44_2021']) {
            derivedAsst['44_2021'] = makeProfileDoc('44_2021', LEAD_MAT, [
                [41.0, 74.98], [40.8478, 75.7454], [40.4142, 76.3942], [39.7654, 76.8278], [39.0, 76.98],
                [-39.0, 76.98], [-39.7654, 76.8278], [-40.4142, 76.3942], [-40.8478, 75.7454], [-41.0, 74.98],
                [-41.0, 56.5], [-39.02, 56.5], [-39.02, 75.02], [39.02, 75.02], [39.02, 27.15],
                [39.093, 26.271], [39.352, 25.323], [39.809, 24.441], [40.448, 23.682], [41.225, 23.08],
                [42.027, 22.668], [89.813, 2.845], [90.578, 4.692], [42.848, 24.465], [42.283, 24.755],
                [41.821, 25.113], [41.462, 25.539], [41.205, 26.034], [41.051, 26.598], [41.0, 27.231]
            ]);
        }
        if (!derivedAsst['44_2022']) {
            derivedAsst['44_2022'] = makeProfileDoc('44_2022', LEAD_MAT, [
                [-39.02, 56.45], [-41.0, 56.45], [-41.0, 27.231], [-41.051, 26.598], [-41.205, 26.034],
                [-41.462, 25.539], [-41.821, 25.113], [-42.283, 24.755], [-42.848, 24.465], [-90.578, 4.692],
                [-89.813, 2.845], [-42.027, 22.668], [-41.225, 23.08], [-40.448, 23.682], [-39.809, 24.441],
                [-39.352, 25.323], [-39.093, 26.271], [-39.02, 27.15]
            ]);
        }
        if (!derivedAsst['44_2023']) {
            derivedAsst['44_2023'] = makeProfileDoc('44_2023', LEAD_MAT, [
                [-39.02, 56.45], [-41.0, 56.45], [-41.0, 27.231], [-41.051, 26.598], [-41.205, 26.034],
                [-41.462, 25.539], [-41.821, 25.113], [-42.283, 24.755], [-42.848, 24.465], [-55.9, 19.058],
                [-55.135, 17.2304], [-42.027, 22.668], [-41.225, 23.08], [-40.448, 23.682], [-39.809, 24.441],
                [-39.352, 25.323], [-39.093, 26.271], [-39.02, 27.15]
            ]);
        }
        if (!derivedAsst['44_2024']) {
            derivedAsst['44_2024'] = makeProfileDoc('44_2024', MILL_MAT, [
                [-0.5, 53.0], [-5.0, 53.0], [-5.0, 45.7], [-2.5, 45.7], [-2.5, 5.0],
                [-19.5, 5.0], [-19.5, 0.65], [19.5, 0.65], [19.5, 5.0], [2.5, 5.0],
                [2.5, 45.7], [5.0, 45.7], [5.0, 53.0], [0.5, 53.0], [0.0, 52.5]
            ]);
        }
        if (!derivedAsst['47_2101']) {
            derivedAsst['47_2101'] = makeProfileDoc('47_2101', ACCOY_MAT, [
                [39.0, 75.0], [-39.0, 75.0], [-39.0, 23.894], [-6.0, 37.565], [-6.0, 60.0],
                [-20.0, 60.0], [-20.0, 63.0], [20.0, 63.0], [20.0, 60.0], [6.0, 60.0],
                [6.0, 37.565], [39.0, 23.894]
            ]);
        }
        if (!derivedAsst['44_1006']) {
            derivedAsst['44_1006'] = makeBoxMeshDoc('44_1006', 'component', [-24.5, 24.5], [-93.028, -39.02], [2.845, 56.45], LEAD_MAT);
        }
        if (derivedAsst['30_2065'] && !derivedAsst['30_2066']) {
            derivedAsst['30_2066'] = makeBoxMeshDoc('30_2066', 'product', [-4.5, 4.5], [-4.7, 4.7], [-14.3, 4.7], BRASS_MAT);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Rev 04 Unbroken Full-Width Sash Cill Drip Angle Sweep (44_2007, Item 4)
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildRev04UnbrokenSashCillDripNode(datumOriginSu, halfW, deltaSlopeMm, sashUid, R) {
        const xDrip  = Na__DlRoofVent__Round4(halfW - 67.55);
        const dsDrip = R.kerbTopRailMm + R.kerbClearMm + 0.05 + deltaSlopeMm;
        const upVec  = [0.0, Na__DlRoofVent__Round6(-Na__DlRoofVent__SIN_PITCH), Na__DlRoofVent__Round6(Na__DlRoofVent__COS_PITCH)];
        const pStart = Na__DlRoofVent__PointAtXuv(datumOriginSu, -xDrip, -dsDrip, 0.0);
        const pEnd   = Na__DlRoofVent__PointAtXuv(datumOriginSu, xDrip, -dsDrip, 0.0);

        return {
            Node__Uid             : 'SWP-SASH-CILL-DRIP',
            Node__ParentUid       : sashUid,
            Node__Kind            : 'ProfileSweepInstance',
            Node__RefValeId       : '44_2007',
            Node__Label           : 'Vent Sash Continuous Cill Drip Angle (25.4x32 Ali)',
            Node__Quantity        : 1,
            Node__PositionSuMm    : [0.0, 0.0, 0.0],
            Node__RotationSuDeg   : [0.0, 0.0, 0.0],
            Node__Scale           : [1.0, 1.0, 1.0],
            Node__ExplodeOffsetMm : [0.0, -75.0, 125.0],
            Node__Sweep           : {
                Sweep__StartSuMm         : pStart,
                Sweep__EndSuMm           : pEnd,
                Sweep__UpSuVector        : upVec,
                Sweep__DatumOffsetMm     : [0.0, 0.0],
                Sweep__FlipAcrossX       : false,
                Sweep__StartCutPlane     : {
                    PointSuMm      : pStart.slice(),
                    NormalSuVector : [-1.0, 0.0, 0.0]
                },
                Sweep__EndCutPlane       : {
                    PointSuMm      : pEnd.slice(),
                    NormalSuVector : [1.0, 0.0, 0.0]
                },
                Sweep__ShowStartCapEdges : true,
                Sweep__ShowEndCapEdges   : true
            }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Rev 04 Watertight Ridge Lead, Saddles, Flashing Block & Flanking Glaze Bars (Items 5, 6, 7, 9 & 10)
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildRev04RidgeAndFlankingNodes(datumOriginSu, ridgeDatumSu, halfW, deltaSlopeMm, hingeXs, eavesEndPt, hostUid, derivedAsst, R) {
        const out      = [];
        const hasAsset = (refId) => (!derivedAsst || Object.keys(derivedAsst).length === 0 || Boolean(derivedAsst[refId]));
        const yRdg     = Na__DlRoofVent__Round4(ridgeDatumSu[1]);
        const zRdg     = Na__DlRoofVent__Round4(ridgeDatumSu[2]);
        const tanP     = Math.tan(Na__DlRoofVent__PITCH_RAD);
        const cosP     = Na__DlRoofVent__COS_PITCH;
        const sinP     = Na__DlRoofVent__SIN_PITCH;
        const slopeUp  = [0.0, Na__DlRoofVent__Round6(-sinP), Na__DlRoofVent__Round6(cosP)];
        const xRdgEnd  = Na__DlRoofVent__Round4(halfW + 110.0);

        const pushRidgeSweep = (uid, refId, label, xStart, xEnd, explodeMm) => {
            if (!hasAsset(refId)) return;
            const pS = [Na__DlRoofVent__Round4(xStart), yRdg, zRdg];
            const pE = [Na__DlRoofVent__Round4(xEnd), yRdg, zRdg];
            out.push({
                Node__Uid             : uid,
                Node__ParentUid       : hostUid,
                Node__Kind            : 'ProfileSweepInstance',
                Node__RefValeId       : refId,
                Node__Label           : label,
                Node__Quantity        : 1,
                Node__PositionSuMm    : [0.0, 0.0, 0.0],
                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                Node__Scale           : [1.0, 1.0, 1.0],
                Node__ExplodeOffsetMm : explodeMm,
                Node__Sweep           : {
                    Sweep__StartSuMm         : pS,
                    Sweep__EndSuMm           : pE,
                    Sweep__UpSuVector        : [0.0, 0.0, 1.0],
                    Sweep__DatumOffsetMm     : [0.0, 0.0],
                    Sweep__FlipAcrossX       : false,
                    Sweep__StartCutPlane     : { PointSuMm : pS.slice(), NormalSuVector : [-1.0, 0.0, 0.0] },
                    Sweep__EndCutPlane       : { PointSuMm : pE.slice(), NormalSuVector : [1.0, 0.0, 0.0] },
                    Sweep__ShowStartCapEdges : true,
                    Sweep__ShowEndCapEdges   : true
                }
            });
        };

        // 1. Concealed 47_2101 Ridge Flashing Block Split +-5.05 mm Around Flanking Glaze Bar Tenons (Item 6)
        pushRidgeSweep('SWP-HOST-RDG-BLK-L', '47_2101', 'Timber Ridge Flashing Block - Left Outboard (47_2101)',  -xRdgEnd, -(halfW + 5.05), [-140.0, 154.8, 78.0]);
        pushRidgeSweep('SWP-HOST-RDG-BLK-C', '47_2101', 'Timber Ridge Flashing Block - Vent Span (47_2101)',       -(halfW - 5.05), halfW - 5.05, [0.0, 154.8, 78.0]);
        pushRidgeSweep('SWP-HOST-RDG-BLK-R', '47_2101', 'Timber Ridge Flashing Block - Right Outboard (47_2101)', halfW + 5.05, xRdgEnd, [140.0, 154.8, 78.0]);

        // 2. Unbroken Full-Ridge Back Apron + Top Bridge + Upper Front Lead Flashing (44_2021, Item 10 - ZERO Back Notches)
        pushRidgeSweep('SWP-HOST-RDG-LEAD-BODY', '44_2021', 'Continuous Un-Notched Back & Upper Ridge Code 4 Lead Flashing (44_2021)', -xRdgEnd, xRdgEnd, [0.0, 165.0, 82.0]);

        // 3. Dynamic Front Lower Apron (44_2022) & Hinge-Bay (44_2023) Partitions (Item 5 - Zero Exposed 47_2101 Timber)
        pushRidgeSweep('SWP-HOST-RDG-FRONT-OUT-L', '44_2022', 'Code 4 Lead Ridge Front Apron - Left Outboard (44_2022)', -xRdgEnd, -(halfW + 24.55), [-180.0, 130.0, 74.7]);

        const inL = Na__DlRoofVent__Round4(-(halfW - 24.55));
        const inR = Na__DlRoofVent__Round4(halfW - 24.55);
        const halfBay = R.hinges.leafLengthMm * 0.5 + R.hinges.bayEndClearMm;     // <-- SetOut__Hinges: 30 + 0.2 (DATUM D29)
        if (inR - inL >= 1.0) {
            const rawHinges = [];
            for (let h = 0; h < hingeXs.length; h++) {
                const hL = Math.max(inL, hingeXs[h] - halfBay);
                const hR = Math.min(inR, hingeXs[h] + halfBay);
                if (hR - hL >= 1.0) rawHinges.push([hL, hR]);
            }
            rawHinges.sort((a, b) => a[0] - b[0]);

            const mergedHinges = [];
            for (let h = 0; h < rawHinges.length; h++) {
                const cur = rawHinges[h];
                if (mergedHinges.length > 0 && cur[0] <= mergedHinges[mergedHinges.length - 1][1] + 0.20) {
                    mergedHinges[mergedHinges.length - 1][1] = Math.max(mergedHinges[mergedHinges.length - 1][1], cur[1]);
                } else {
                    mergedHinges.push([cur[0], cur[1]]);
                }
            }

            if (mergedHinges.length === 0) {
                pushRidgeSweep('SWP-HOST-RDG-FRONT-IN-C', '44_2022', 'Code 4 Lead Ridge Front Apron - Vent Span (44_2022)', inL, inR, [0.0, 130.0, 74.7]);
            } else {
                const nonHingeSpans = [];
                if ((mergedHinges[0][0] - 0.05) - inL >= 1.0) {
                    nonHingeSpans.push([inL, Na__DlRoofVent__Round4(mergedHinges[0][0] - 0.05)]);
                }
                for (let k = 0; k < mergedHinges.length - 1; k++) {
                    const segL = Na__DlRoofVent__Round4(mergedHinges[k][1] + 0.05);
                    const segR = Na__DlRoofVent__Round4(mergedHinges[k + 1][0] - 0.05);
                    if (segR - segL >= 1.0) nonHingeSpans.push([segL, segR]);
                }
                const lastEnd = Na__DlRoofVent__Round4(mergedHinges[mergedHinges.length - 1][1] + 0.05);
                if (inR - lastEnd >= 1.0) {
                    nonHingeSpans.push([lastEnd, inR]);
                }

                const nonHingeUids = nonHingeSpans.length === 3
                    ? ['SWP-HOST-RDG-FRONT-IN-L', 'SWP-HOST-RDG-FRONT-IN-C', 'SWP-HOST-RDG-FRONT-IN-R']
                    : (nonHingeSpans.length === 4
                        ? ['SWP-HOST-RDG-FRONT-IN-L', 'SWP-HOST-RDG-FRONT-IN-CL', 'SWP-HOST-RDG-FRONT-IN-CR', 'SWP-HOST-RDG-FRONT-IN-R']
                        : nonHingeSpans.map((_, idx) => 'SWP-HOST-RDG-FRONT-IN-' + String(idx + 1).padStart(2, '0')));

                const orderedInboard = [];
                for (let nIdx = 0; nIdx < nonHingeSpans.length; nIdx++) {
                    orderedInboard.push({
                        uid   : nonHingeUids[nIdx],
                        refId : '44_2022',
                        label : 'Code 4 Lead Ridge Front Apron (' + nonHingeUids[nIdx].replace('SWP-HOST-RDG-FRONT-', '') + ', 44_2022)',
                        xS    : nonHingeSpans[nIdx][0],
                        xE    : nonHingeSpans[nIdx][1]
                    });
                }
                for (let hIdx = 0; hIdx < mergedHinges.length; hIdx++) {
                    const hNum = String(hIdx + 1).padStart(2, '0');
                    orderedInboard.push({
                        uid   : 'SWP-HOST-RDG-FRONT-HNG-' + hNum,
                        refId : '44_2023',
                        label : 'Code 4 Lead Ridge Front Hinge-Bay Flashing #' + (hIdx + 1) + ' (44_2023)',
                        xS    : Na__DlRoofVent__Round4(mergedHinges[hIdx][0] + 0.05),
                        xE    : Na__DlRoofVent__Round4(mergedHinges[hIdx][1] - 0.05)
                    });
                }
                orderedInboard.sort((a, b) => a.xS - b.xS);

                for (let o = 0; o < orderedInboard.length; o++) {
                    const seg = orderedInboard[o];
                    const xMid = 0.5 * (seg.xS + seg.xE);
                    pushRidgeSweep(seg.uid, seg.refId, seg.label, seg.xS, seg.xE, [Na__DlRoofVent__Round3(xMid * 0.25), 130.0, 74.7]);
                }
            }
        }

        pushRidgeSweep('SWP-HOST-RDG-FRONT-OUT-R', '44_2022', 'Code 4 Lead Ridge Front Apron - Right Outboard (44_2022)', halfW + 24.55, xRdgEnd, [180.0, 130.0, 74.7]);

        // 4. Two Symmetric Dressed Code 4 Weathered Lead Glaze-Bar Saddles (PRT-44_1006-01 & PRT-44_1006-02, Item 9)
        if (hasAsset('44_1006')) {
            out.push({
                Node__Uid             : 'PRT-44_1006-01',
                Node__ParentUid       : hostUid,
                Node__Kind            : 'ComponentInstance',
                Node__RefValeId       : '44_1006',
                Node__Label           : 'Left Flanking Glaze Bar Dressed Code 4 Lead Ridge Saddle (44_1006)',
                Node__Quantity        : 1,
                Node__PositionSuMm    : [Na__DlRoofVent__Round4(-halfW), yRdg, zRdg],
                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                Node__Scale           : [1.0, 1.0, 1.0],
                Node__ExplodeOffsetMm : [-90.0, 35.0, 75.0]
            });
            out.push({
                Node__Uid             : 'PRT-44_1006-02',
                Node__ParentUid       : hostUid,
                Node__Kind            : 'ComponentInstance',
                Node__RefValeId       : '44_1006',
                Node__Label           : 'Right Flanking Glaze Bar Dressed Code 4 Lead Ridge Saddle (44_1006)',
                Node__Quantity        : 1,
                Node__PositionSuMm    : [Na__DlRoofVent__Round4(halfW), yRdg, zRdg],
                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                Node__Scale           : [1.0, 1.0, 1.0],
                Node__ExplodeOffsetMm : [90.0, 35.0, 75.0]
            });
        }

        // 5. Flanking Glaze Bar Cores (45_2011), Workshop Ridge Tenons (44_2024), 70mm Trims (45_2032) & Decorative Caps (45_2021) (Items 6 & 7)
        const eavesBaseYz = eavesEndPt
            ? Na__DlRoofVent__AddSlopeDelta([0.0, eavesEndPt[1], eavesEndPt[2]], deltaSlopeMm)
            : Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, -(R.hostPaneHeadDsMm + R.hostPaneSlopeLengthMm) - deltaSlopeMm, 0.0);
        const eavesNormal = [0.0, Na__DlRoofVent__Round6(-cosP), Na__DlRoofVent__Round6(-sinP)];

        const xTimberFace = R.ridgeDTimberMm + 0.05;
        const plumbPt = (xBar, xPlumbMm) => [
            Na__DlRoofVent__Round4(xBar),
            Na__DlRoofVent__Round4(yRdg - xPlumbMm),
            Na__DlRoofVent__Round4(zRdg - xPlumbMm * tanP)
        ];
        const plumbCut = (xBar, xPlumbMm, normalY) => ({
            PointSuMm      : [Na__DlRoofVent__Round4(xBar), Na__DlRoofVent__Round4(yRdg - xPlumbMm), zRdg],
            NormalSuVector : [0.0, normalY, 0.0]
        });
        const eavesPt  = (xBar) => [Na__DlRoofVent__Round4(xBar), eavesBaseYz[1], eavesBaseYz[2]];
        const eavesCut = (xBar) => ({ PointSuMm : eavesPt(xBar), NormalSuVector : eavesNormal.slice() });

        const pushSlopeSweep = (uid, refId, label, startPt, endPt, startCut, endCut, explodeMm) => {
            if (!hasAsset(refId)) return;
            out.push({
                Node__Uid             : uid,
                Node__ParentUid       : hostUid,
                Node__Kind            : 'ProfileSweepInstance',
                Node__RefValeId       : refId,
                Node__Label           : label,
                Node__Quantity        : 1,
                Node__PositionSuMm    : [0.0, 0.0, 0.0],
                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                Node__Scale           : [1.0, 1.0, 1.0],
                Node__ExplodeOffsetMm : explodeMm,
                Node__Sweep           : {
                    Sweep__StartSuMm         : startPt,
                    Sweep__EndSuMm           : endPt,
                    Sweep__UpSuVector        : slopeUp.slice(),
                    Sweep__DatumOffsetMm     : [0.0, 0.0],
                    Sweep__FlipAcrossX       : false,
                    Sweep__StartCutPlane     : startCut,
                    Sweep__EndCutPlane       : endCut,
                    Sweep__ShowStartCapEdges : true,
                    Sweep__ShowEndCapEdges   : true
                }
            });
        };

        [-halfW, halfW].forEach((xBar, idx) => {
            const tag  = idx === 0 ? 'L' : 'R';
            const sLbl = idx === 0 ? 'Left' : 'Right';
            const xExp = idx === 0 ? -157.5 : 157.5;

            pushSlopeSweep(
                'SWP-HOST-GB-CORE-' + tag,
                '45_2011',
                sLbl + ' Flanking Glaze Bar Core Extrusion (45_2011)',
                plumbPt(xBar, 28.10),
                eavesPt(xBar),
                plumbCut(xBar, 28.10, 1.0),
                eavesCut(xBar),
                [xExp, -17.4, -2.3]
            );
            pushSlopeSweep(
                'SWP-HOST-GB-TENON-' + tag,
                '44_2024',
                sLbl + ' Flanking Glaze Bar Ridge Tenon Extension (44_2024)',
                plumbPt(xBar, 6.05),
                plumbPt(xBar, xTimberFace),
                plumbCut(xBar, 6.05, 1.0),
                plumbCut(xBar, xTimberFace, -1.0),
                [xExp, 12.0, 10.0]
            );
            pushSlopeSweep(
                'SWP-HOST-GB-TRIM70-' + tag,
                '45_2032',
                sLbl + ' Flanking Glaze Bar 70mm Internal Trim (45_2032)',
                plumbPt(xBar, xTimberFace),
                eavesPt(xBar),
                plumbCut(xBar, xTimberFace, 1.0),
                eavesCut(xBar),
                [xExp, -11.6, -19.5]
            );
            pushSlopeSweep(
                'SWP-HOST-GB-CAP-' + tag,
                '45_2021',
                sLbl + ' Flanking Glaze Bar Decorative Cap (45_2021)',
                plumbPt(xBar, 39.05),
                eavesPt(xBar),
                plumbCut(xBar, 39.05, 1.0),
                eavesCut(xBar),
                [xExp, -26.8, 3.6]
            );
        });

        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Clockwise 45-Deg Mitred 4-Edge DGU Secondary Edge Seal Frame (Rev 03 Item 2)
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildClockwiseMitredSealFrameNodes(datumOriginSu, uidPrefix, parentUid, refValeId, labelPrefix, xLeft, xRight, dsTop, dsBot, vMid, explodeMm) {
        const pt   = (x, ds) => Na__DlRoofVent__PointAtXuv(datumOriginSu, x, -ds, vMid);
        const gap  = 0.03;
        const inv2 = Math.SQRT1_2;
        const cosP = Na__DlRoofVent__COS_PITCH;
        const sinP = Na__DlRoofVent__SIN_PITCH;

        const upVec      = [0.0, Na__DlRoofVent__Round6(-sinP), Na__DlRoofVent__Round6(cosP)];
        const nNegXPosEs = [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)];
        const nPosXPosEs = [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)];
        const nNegXNegEs = [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)];
        const nPosXNegEs = [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)];

        const makeEdge = (edgeTag, edgeLbl, startPt, endPt, startCut, endCut) => ({
            Node__Uid             : uidPrefix + '-' + edgeTag,
            Node__ParentUid       : parentUid,
            Node__Kind            : 'ProfileSweepInstance',
            Node__RefValeId       : refValeId,
            Node__Label           : labelPrefix + ' ' + edgeLbl + ')',
            Node__Quantity        : 1,
            Node__PositionSuMm    : [0.0, 0.0, 0.0],
            Node__RotationSuDeg   : [0.0, 0.0, 0.0],
            Node__Scale           : [1.0, 1.0, 1.0],
            Node__ExplodeOffsetMm : explodeMm.slice(),
            Node__Sweep           : {
                Sweep__StartSuMm         : startPt,
                Sweep__EndSuMm           : endPt,
                Sweep__UpSuVector        : upVec.slice(),
                Sweep__DatumOffsetMm     : [0.0, 0.0],
                Sweep__FlipAcrossX       : false,
                Sweep__StartCutPlane     : startCut,
                Sweep__EndCutPlane       : endCut,
                Sweep__ShowStartCapEdges : true,
                Sweep__ShowEndCapEdges   : true
            }
        });

        return [
            makeEdge(
                'TOP', 'Top',
                pt(xLeft, dsTop),
                pt(xRight, dsTop),
                { PointSuMm : pt(xLeft + gap, dsTop),  NormalSuVector : nNegXPosEs.slice() },
                { PointSuMm : pt(xRight - gap, dsTop), NormalSuVector : nPosXPosEs.slice() }
            ),
            makeEdge(
                'RIGHT', 'Right',
                pt(xRight, dsTop),
                pt(xRight, dsBot),
                { PointSuMm : pt(xRight, dsTop + gap), NormalSuVector : nNegXNegEs.slice() },
                { PointSuMm : pt(xRight, dsBot - gap), NormalSuVector : nNegXPosEs.slice() }
            ),
            makeEdge(
                'BOT', 'Bot',
                pt(xRight, dsBot),
                pt(xLeft, dsBot),
                { PointSuMm : pt(xRight - gap, dsBot), NormalSuVector : nPosXNegEs.slice() },
                { PointSuMm : pt(xLeft + gap, dsBot),  NormalSuVector : nNegXNegEs.slice() }
            ),
            makeEdge(
                'LEFT', 'Left',
                pt(xLeft, dsBot),
                pt(xLeft, dsTop),
                { PointSuMm : pt(xLeft, dsBot - gap), NormalSuVector : nPosXPosEs.slice() },
                { PointSuMm : pt(xLeft, dsTop + gap), NormalSuVector : nPosXNegEs.slice() }
            )
        ];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build All Rev 03 Upper Foam Tape (44_2019) & Lower Ribbed Foam (44_2020) Sweeps (Item 4)
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildRev03GlazingFoamNodes(datumOriginSu, halfW, deltaSlopeMm, mullionXs, baySashSpans, hostUid, sashUid, R, intoEaves) {
        const pt   = (x, ds, v) => Na__DlRoofVent__PointAtXuv(datumOriginSu, x, -ds, v);
        const gap  = 0.03;
        const inv2 = Math.SQRT1_2;
        const cosP = Na__DlRoofVent__COS_PITCH;
        const sinP = Na__DlRoofVent__SIN_PITCH;

        const upVec      = [0.0, Na__DlRoofVent__Round6(-sinP), Na__DlRoofVent__Round6(cosP)];
        const nNegXPosEs = [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)];
        const nPosXPosEs = [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)];
        const nNegXNegEs = [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)];
        const nPosXNegEs = [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)];

        const out = [];
        const pushFoam = (uid, parentUid, refValeId, label, startPt, endPt, startCut, endCut, explodeMm) => {
            const swp = {
                Sweep__StartSuMm         : startPt,
                Sweep__EndSuMm           : endPt,
                Sweep__UpSuVector        : upVec.slice(),
                Sweep__DatumOffsetMm     : [0.0, 0.0],
                Sweep__FlipAcrossX       : false,
                Sweep__ShowStartCapEdges : true,
                Sweep__ShowEndCapEdges   : true
            };
            if (startCut) swp.Sweep__StartCutPlane = startCut;
            if (endCut)   swp.Sweep__EndCutPlane   = endCut;
            out.push({
                Node__Uid             : uid,
                Node__ParentUid       : parentUid,
                Node__Kind            : 'ProfileSweepInstance',
                Node__RefValeId       : refValeId,
                Node__Label           : label,
                Node__Quantity        : 1,
                Node__PositionSuMm    : [0.0, 0.0, 0.0],
                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                Node__Scale           : [1.0, 1.0, 1.0],
                Node__ExplodeOffsetMm : explodeMm,
                Node__Sweep           : swp
            });
        };

        // 1. Host Main Roof Glaze Bars (GRP-01-HOSTLANTERNCONTEXT): they hold the lower pane, which an into-eaves vent has not
        const hostFoams      = !intoEaves;
        const dsHostFlankTop = R.hostPaneHeadDsMm + 0.05 + deltaSlopeMm;
        const dsHostUgbTop   = R.kerbTotalMm + 0.10 + deltaSlopeMm;
        const dsHostBot      = R.hostPaneHeadDsMm + R.hostPaneSlopeLengthMm - 0.05 + deltaSlopeMm;
        const vHostUpper     = 35.65;
        const vHostLower     = 5.05;

        if (hostFoams) pushFoam('SWP-HOST-UFOAM-FLANK-L', hostUid, '44_2019', 'Left Flanking Glaze Bar Upper Foam Tape',  pt(-halfW + 13.45, dsHostFlankTop, vHostUpper), pt(-halfW + 13.45, dsHostBot, vHostUpper), null, null, [-85.0, -95.0, 15.0]);
        if (hostFoams) pushFoam('SWP-HOST-UFOAM-FLANK-R', hostUid, '44_2019', 'Right Flanking Glaze Bar Upper Foam Tape', pt(halfW - 13.45, dsHostFlankTop, vHostUpper),  pt(halfW - 13.45, dsHostBot, vHostUpper),  null, null, [85.0, -95.0, 15.0]);
        for (let m = 0; hostFoams && m < mullionXs.length; m++) {
            const xMul   = mullionXs[m];
            const idxStr = String(m + 1).padStart(2, '0');
            pushFoam('SWP-HOST-UFOAM-UGB-' + idxStr + '-L', hostUid, '44_2019', 'Under-Vent Glaze Bar #' + (m + 1) + ' Left Upper Foam Tape',  pt(xMul - 13.45, dsHostUgbTop, vHostUpper), pt(xMul - 13.45, dsHostBot, vHostUpper), null, null, [0.0, -95.0, 15.0]);
            pushFoam('SWP-HOST-UFOAM-UGB-' + idxStr + '-R', hostUid, '44_2019', 'Under-Vent Glaze Bar #' + (m + 1) + ' Right Upper Foam Tape', pt(xMul + 13.45, dsHostUgbTop, vHostUpper), pt(xMul + 13.45, dsHostBot, vHostUpper), null, null, [0.0, -95.0, 15.0]);
        }

        if (hostFoams) pushFoam('SWP-HOST-LFOAM-FLANK-L', hostUid, '44_2020', 'Left Flanking Glaze Bar Lower Ribbed Foam Strip',  pt(-halfW + 13.80, dsHostFlankTop, vHostLower), pt(-halfW + 13.80, dsHostBot, vHostLower), null, null, [-85.0, -95.0, -35.0]);
        if (hostFoams) pushFoam('SWP-HOST-LFOAM-FLANK-R', hostUid, '44_2020', 'Right Flanking Glaze Bar Lower Ribbed Foam Strip', pt(halfW - 13.80, dsHostFlankTop, vHostLower),  pt(halfW - 13.80, dsHostBot, vHostLower),  null, null, [85.0, -95.0, -35.0]);
        for (let m = 0; hostFoams && m < mullionXs.length; m++) {
            const xMul   = mullionXs[m];
            const idxStr = String(m + 1).padStart(2, '0');
            pushFoam('SWP-HOST-LFOAM-UGB-' + idxStr + '-L', hostUid, '44_2020', 'Under-Vent Glaze Bar #' + (m + 1) + ' Left Lower Ribbed Foam',  pt(xMul - 13.80, dsHostUgbTop, vHostLower), pt(xMul - 13.80, dsHostBot, vHostLower), null, null, [0.0, -95.0, -35.0]);
            pushFoam('SWP-HOST-LFOAM-UGB-' + idxStr + '-R', hostUid, '44_2020', 'Under-Vent Glaze Bar #' + (m + 1) + ' Right Lower Ribbed Foam', pt(xMul + 13.80, dsHostUgbTop, vHostLower), pt(xMul + 13.80, dsHostBot, vHostLower), null, null, [0.0, -95.0, -35.0]);
        }

        // 2. Vent Sash Upper Foam Tape U-Frame + Mullions (44_2019 in GRP-03-VENTSASHLEAF)
        const xSashU     = halfW - 76.25;
        const dsSashUTop = 74.75;
        const dsSashUBot = 674.20 + deltaSlopeMm;
        const vSashUpper = 76.4231;

        pushFoam(
            'SWP-SASH-UFOAM-HEAD', sashUid, '44_2019', 'Vent Sash Head Upper Glazing Foam Tape',
            pt(-xSashU, dsSashUTop, vSashUpper),
            pt(xSashU, dsSashUTop, vSashUpper),
            { PointSuMm : pt(-(xSashU - gap), dsSashUTop, vSashUpper), NormalSuVector : nNegXPosEs.slice() },
            { PointSuMm : pt(xSashU - gap, dsSashUTop, vSashUpper),    NormalSuVector : nPosXPosEs.slice() },
            [0.0, 20.0, 230.0]
        );
        pushFoam(
            'SWP-SASH-UFOAM-RIGHT', sashUid, '44_2019', 'Vent Sash Right Upper Glazing Foam Tape',
            pt(xSashU, dsSashUTop, vSashUpper),
            pt(xSashU, dsSashUBot, vSashUpper),
            { PointSuMm : pt(xSashU, dsSashUTop + gap, vSashUpper), NormalSuVector : nNegXNegEs.slice() },
            null,
            [70.0, 0.0, 230.0]
        );
        pushFoam(
            'SWP-SASH-UFOAM-LEFT', sashUid, '44_2019', 'Vent Sash Left Upper Glazing Foam Tape',
            pt(-xSashU, dsSashUBot, vSashUpper),
            pt(-xSashU, dsSashUTop, vSashUpper),
            null,
            { PointSuMm : pt(-xSashU, dsSashUTop + gap, vSashUpper), NormalSuVector : nPosXNegEs.slice() },
            [-70.0, 0.0, 230.0]
        );
        for (let m = 0; m < mullionXs.length; m++) {
            const xMul   = mullionXs[m];
            const idxStr = String(m + 1).padStart(2, '0');
            pushFoam('SWP-SASH-UFOAM-MUL-' + idxStr + '-L', sashUid, '44_2019', 'Vent Sash Mullion #' + (m + 1) + ' Left Upper Glazing Foam Tape',  pt(xMul - 7.75, 80.10, vSashUpper), pt(xMul - 7.75, dsSashUBot, vSashUpper), null, null, [0.0, 0.0, 230.0]);
            pushFoam('SWP-SASH-UFOAM-MUL-' + idxStr + '-R', sashUid, '44_2019', 'Vent Sash Mullion #' + (m + 1) + ' Right Upper Glazing Foam Tape', pt(xMul + 7.75, 80.10, vSashUpper), pt(xMul + 7.75, dsSashUBot, vSashUpper), null, null, [0.0, 0.0, 230.0]);
        }

        // 3. Vent Sash Lower 4-Ribbed Soft Glazing Foam U-Frame + Per-Bay Bottom Rail + Mullions (44_2020 in GRP-03-VENTSASHLEAF)
        const xSashL     = halfW - 77.00;
        const dsSashLTop = 75.50;
        const dsSashLBot = 559.95 + deltaSlopeMm;
        const dsSashLRl  = 577.50 + deltaSlopeMm;
        const vSashLower = 54.0231;

        pushFoam(
            'SWP-SASH-LFOAM-HEAD', sashUid, '44_2020', 'Vent Sash Head Lower Ribbed Glazing Foam Strip',
            pt(-xSashL, dsSashLTop, vSashLower),
            pt(xSashL, dsSashLTop, vSashLower),
            { PointSuMm : pt(-(xSashL - gap), dsSashLTop, vSashLower), NormalSuVector : nNegXPosEs.slice() },
            { PointSuMm : pt(xSashL - gap, dsSashLTop, vSashLower),    NormalSuVector : nPosXPosEs.slice() },
            [0.0, 20.0, 175.0]
        );
        pushFoam(
            'SWP-SASH-LFOAM-RIGHT', sashUid, '44_2020', 'Vent Sash Right Lower Ribbed Glazing Foam Strip',
            pt(xSashL, dsSashLTop, vSashLower),
            pt(xSashL, dsSashLBot, vSashLower),
            { PointSuMm : pt(xSashL, dsSashLTop + gap, vSashLower), NormalSuVector : nNegXNegEs.slice() },
            null,
            [70.0, 0.0, 175.0]
        );
        pushFoam(
            'SWP-SASH-LFOAM-LEFT', sashUid, '44_2020', 'Vent Sash Left Lower Ribbed Glazing Foam Strip',
            pt(-xSashL, dsSashLBot, vSashLower),
            pt(-xSashL, dsSashLTop, vSashLower),
            null,
            { PointSuMm : pt(-xSashL, dsSashLTop + gap, vSashLower), NormalSuVector : nPosXNegEs.slice() },
            [-70.0, 0.0, 175.0]
        );
        for (let b = 0; b < baySashSpans.length; b++) {
            const span = baySashSpans[b];
            pushFoam(
                'SWP-SASH-LFOAM-BOT-B' + (b + 1),
                sashUid,
                '44_2020',
                'Vent Sash Bottom Rail Bay ' + (b + 1) + ' Lower Ribbed Glazing Foam Strip',
                pt(span.sashGlassL + 0.05, dsSashLRl, vSashLower),
                pt(span.sashGlassR - 0.05, dsSashLRl, vSashLower),
                null,
                null,
                [0.0, -35.0, 175.0]
            );
        }
        for (let m = 0; m < mullionXs.length; m++) {
            const xMul       = mullionXs[m];
            const idxStr     = String(m + 1).padStart(2, '0');
            const dsMulEndMm = (Math.abs(xMul) < 1.0 ? 556.45 : 559.90) + deltaSlopeMm;
            pushFoam('SWP-SASH-LFOAM-MUL-' + idxStr + '-L', sashUid, '44_2020', 'Vent Sash Mullion #' + (m + 1) + ' Left Lower Ribbed Glazing Foam Strip',  pt(xMul - 8.50, 80.10, vSashLower), pt(xMul - 8.50, dsMulEndMm, vSashLower), null, null, [0.0, 0.0, 175.0]);
            pushFoam('SWP-SASH-LFOAM-MUL-' + idxStr + '-R', sashUid, '44_2020', 'Vent Sash Mullion #' + (m + 1) + ' Right Lower Ribbed Glazing Foam Strip', pt(xMul + 8.50, 80.10, vSashLower), pt(xMul + 8.50, dsMulEndMm, vSashLower), null, null, [0.0, 0.0, 175.0]);
        }

        return out;
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Build Rev 02 45-Deg Mitred & Outer-Clamped Kerb Rail Sweeps (Item 3)
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildRev02KerbRailSweeps(datumOriginSu, halfW, deltaSlopeMm, R, kerbEndMm) {
        const pt              = (x, u, v) => Na__DlRoofVent__PointAtXuv(datumOriginSu, x, u, v);
        const xIn             = halfW - 81.50;
        const xRail           = halfW - 19.55;
        const gap             = 0.03;
        const dsTopIn         = R.kerbTopRailMm;
        const dsBotIn         = R.kerbTopRailMm + R.kerbClearMm + deltaSlopeMm;
        const dsKerbEnd       = (Number.isFinite(kerbEndMm) ? kerbEndMm : R.kerbTotalMm) + deltaSlopeMm;
        const dsStileTopClamp = 17.10;
        const dsStileBotClamp = R.hostPaneHeadDsMm - 0.10 + deltaSlopeMm;

        const inv2  = Math.SQRT1_2;
        const cosP  = Na__DlRoofVent__COS_PITCH;
        const sinP  = Na__DlRoofVent__SIN_PITCH;
        const upVec = [0.0, Na__DlRoofVent__Round6(-sinP), Na__DlRoofVent__Round6(cosP)];
        const Es    = [0.0, Na__DlRoofVent__Round6(-cosP), Na__DlRoofVent__Round6(-sinP)];
        const NegEs = [0.0, Na__DlRoofVent__Round6(cosP),  Na__DlRoofVent__Round6(sinP)];

        const nNegXPosEs = [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)];
        const nPosXPosEs = [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)];
        const nNegXNegEs = [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)];
        const nPosXNegEs = [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)];

        return {
            topRail : {
                Sweep__StartSuMm         : pt(-halfW, 0.0, 0.0),
                Sweep__EndSuMm           : pt(halfW, 0.0, 0.0),
                Sweep__UpSuVector        : upVec.slice(),
                Sweep__DatumOffsetMm     : [0.0, 0.0],
                Sweep__FlipAcrossX       : false,
                Sweep__StartCutPlane     : {
                    PointSuMm      : pt(-(xIn - gap), -dsTopIn, 0.0),
                    NormalSuVector : nNegXPosEs.slice()
                },
                Sweep__StartClampPlane   : {
                    PointSuMm      : pt(-xRail, 0.0, 0.0),
                    NormalSuVector : [-1.0, 0.0, 0.0]
                },
                Sweep__EndCutPlane       : {
                    PointSuMm      : pt(xIn - gap, -dsTopIn, 0.0),
                    NormalSuVector : nPosXPosEs.slice()
                },
                Sweep__EndClampPlane     : {
                    PointSuMm      : pt(xRail, 0.0, 0.0),
                    NormalSuVector : [1.0, 0.0, 0.0]
                },
                Sweep__ShowStartCapEdges : true,
                Sweep__ShowEndCapEdges   : true
            },
            bottomRail : {
                Sweep__StartSuMm         : pt(-halfW, -dsBotIn, 0.0),
                Sweep__EndSuMm           : pt(halfW, -dsBotIn, 0.0),
                Sweep__UpSuVector        : upVec.slice(),
                Sweep__DatumOffsetMm     : [0.0, 0.0],
                Sweep__FlipAcrossX       : false,
                Sweep__StartCutPlane     : {
                    PointSuMm      : pt(-(xIn - gap), -dsBotIn, 0.0),
                    NormalSuVector : nNegXNegEs.slice()
                },
                Sweep__StartClampPlane   : {
                    PointSuMm      : pt(-xRail, -dsBotIn, 0.0),
                    NormalSuVector : [-1.0, 0.0, 0.0]
                },
                Sweep__EndCutPlane       : {
                    PointSuMm      : pt(xIn - gap, -dsBotIn, 0.0),
                    NormalSuVector : nPosXNegEs.slice()
                },
                Sweep__EndClampPlane     : {
                    PointSuMm      : pt(xRail, -dsBotIn, 0.0),
                    NormalSuVector : [1.0, 0.0, 0.0]
                },
                Sweep__ShowStartCapEdges : true,
                Sweep__ShowEndCapEdges   : true
            },
            stileLeft : {
                Sweep__StartSuMm         : pt(-halfW, 0.0, 0.0),
                Sweep__EndSuMm           : pt(-halfW, -dsKerbEnd, 0.0),
                Sweep__UpSuVector        : upVec.slice(),
                Sweep__DatumOffsetMm     : [0.0, 0.0],
                Sweep__FlipAcrossX       : false,
                Sweep__StartCutPlane     : {
                    PointSuMm      : pt(-xIn, -(dsTopIn + gap), 0.0),
                    NormalSuVector : nPosXNegEs.slice()
                },
                Sweep__StartClampPlane   : {
                    PointSuMm      : pt(-halfW, -dsStileTopClamp, 0.0),
                    NormalSuVector : NegEs.slice()
                },
                Sweep__EndCutPlane       : {
                    PointSuMm      : pt(-xIn, -(dsBotIn - gap), 0.0),
                    NormalSuVector : nPosXPosEs.slice()
                },
                Sweep__EndClampPlane     : {
                    PointSuMm      : pt(-halfW, -dsStileBotClamp, 0.0),
                    NormalSuVector : Es.slice()
                },
                Sweep__ShowStartCapEdges : true,
                Sweep__ShowEndCapEdges   : true
            },
            stileRight : {
                Sweep__StartSuMm         : pt(halfW, -dsKerbEnd, 0.0),
                Sweep__EndSuMm           : pt(halfW, 0.0, 0.0),
                Sweep__UpSuVector        : upVec.slice(),
                Sweep__DatumOffsetMm     : [0.0, 0.0],
                Sweep__FlipAcrossX       : false,
                Sweep__StartCutPlane     : {
                    PointSuMm      : pt(xIn, -(dsBotIn - gap), 0.0),
                    NormalSuVector : nNegXPosEs.slice()
                },
                Sweep__StartClampPlane   : {
                    PointSuMm      : pt(halfW, -dsStileBotClamp, 0.0),
                    NormalSuVector : Es.slice()
                },
                Sweep__EndCutPlane       : {
                    PointSuMm      : pt(xIn, -(dsTopIn + gap), 0.0),
                    NormalSuVector : nNegXNegEs.slice()
                },
                Sweep__EndClampPlane     : {
                    PointSuMm      : pt(halfW, -dsStileTopClamp, 0.0),
                    NormalSuVector : NegEs.slice()
                },
                Sweep__ShowStartCapEdges : true,
                Sweep__ShowEndCapEdges   : true
            }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Rev 02 Seated Twin-Reed Cable Channel Cover Bead Sweeps (44_2016, Item 4)
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildRev02CableBeadNodes(datumOriginSu, halfW, deltaSlopeMm, isManual, kerbUid, R) {
        const pt      = (x, u, v) => Na__DlRoofVent__PointAtXuv(datumOriginSu, x, u, v);
        const xIn     = halfW - 81.50;
        const gap     = 0.03;
        const dsTopIn = R.kerbTopRailMm;
        const dsBotIn = R.kerbTopRailMm + R.kerbClearMm + deltaSlopeMm;

        const inv2  = Math.SQRT1_2;
        const cosP  = Na__DlRoofVent__COS_PITCH;
        const sinP  = Na__DlRoofVent__SIN_PITCH;
        const upVec = [0.0, Na__DlRoofVent__Round6(-sinP), Na__DlRoofVent__Round6(cosP)];

        const nNegXPosEs = [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)];
        const nPosXPosEs = [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)];
        const nNegXNegEs = [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)];
        const nPosXNegEs = [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)];

        const makeBeadNode = (uid, label, explodeMm, startPt, endPt, startCut, endCut) => ({
            Node__Uid             : uid,
            Node__ParentUid       : kerbUid,
            Node__Kind            : 'ProfileSweepInstance',
            Node__RefValeId       : '44_2016',
            Node__Label           : label,
            Node__Quantity        : 1,
            Node__PositionSuMm    : [0.0, 0.0, 0.0],
            Node__RotationSuDeg   : [0.0, 0.0, 0.0],
            Node__Scale           : [1.0, 1.0, 1.0],
            Node__ExplodeOffsetMm : explodeMm,
            Node__Sweep           : {
                Sweep__StartSuMm         : startPt,
                Sweep__EndSuMm           : endPt,
                Sweep__UpSuVector        : upVec.slice(),
                Sweep__DatumOffsetMm     : [0.0, 0.0],
                Sweep__FlipAcrossX       : false,
                Sweep__StartCutPlane     : startCut,
                Sweep__EndCutPlane       : endCut,
                Sweep__ShowStartCapEdges : true,
                Sweep__ShowEndCapEdges   : true
            }
        });

        const nodes = [
            makeBeadNode(
                'SWP-KERB-BEAD-HEAD',
                'Head Kerb Twin-Reed Cable Channel Cover Bead (44_2016)',
                [0.0, 95.0, 10.0],
                pt(xIn + 30.0, -dsTopIn, 0.0),
                pt(-(xIn + 30.0), -dsTopIn, 0.0),
                { PointSuMm : pt(xIn - gap, -dsTopIn, 0.0),    NormalSuVector : nPosXPosEs.slice() },
                { PointSuMm : pt(-(xIn - gap), -dsTopIn, 0.0), NormalSuVector : nNegXPosEs.slice() }
            ),
            makeBeadNode(
                'SWP-KERB-BEAD-LEFT',
                'Left Stile Twin-Reed Cable Channel Cover Bead (44_2016)',
                [-105.0, 36.4, -18.0],
                pt(-xIn, -(dsTopIn - 30.0), 0.0),
                pt(-xIn, -(dsBotIn + 30.0), 0.0),
                { PointSuMm : pt(-xIn, -(dsTopIn + gap), 0.0), NormalSuVector : nPosXNegEs.slice() },
                { PointSuMm : pt(-xIn, -(dsBotIn - gap), 0.0), NormalSuVector : nPosXPosEs.slice() }
            ),
            makeBeadNode(
                'SWP-KERB-BEAD-RIGHT',
                'Right Stile Twin-Reed Cable Channel Cover Bead (44_2016)',
                [105.0, 36.4, -18.0],
                pt(xIn, -(dsBotIn + 30.0), 0.0),
                pt(xIn, -(dsTopIn - 30.0), 0.0),
                { PointSuMm : pt(xIn, -(dsBotIn - gap), 0.0),  NormalSuVector : nNegXPosEs.slice() },
                { PointSuMm : pt(xIn, -(dsTopIn + gap), 0.0),  NormalSuVector : nNegXNegEs.slice() }
            )
        ];

        if (!isManual) {
            // ETR mode: 3-segment bottom rail clearing 30_2051 [-150..-126] & 30_2052 [+140..+164] by 0.50 mm
            if ((-150.5) - (-xIn) >= 15.0) {
                nodes.push(makeBeadNode(
                    'SWP-KERB-BEAD-BOT-L',
                    'Bottom Rail Left Twin-Reed Cable Channel Cover Bead (44_2016)',
                    [-75.0, -35.0, -45.0],
                    pt(-(xIn + 30.0), -dsBotIn, 0.0),
                    pt(-150.5, -dsBotIn, 0.0),
                    { PointSuMm : pt(-(xIn - gap), -dsBotIn, 0.0), NormalSuVector : nNegXNegEs.slice() },
                    { PointSuMm : pt(-150.5, -dsBotIn, 0.0),       NormalSuVector : [1.0, 0.0, 0.0] }
                ));
            }
            const midL = Math.max(-(xIn - 2.0), -125.5);
            const midR = Math.min(xIn - 2.0, 139.5);
            if (midR - midL >= 15.0) {
                nodes.push(makeBeadNode(
                    'SWP-KERB-BEAD-BOT-M',
                    'Bottom Rail Centre Twin-Reed Cable Channel Cover Bead (44_2016)',
                    [0.0, -35.0, -45.0],
                    pt(midL, -dsBotIn, 0.0),
                    pt(midR, -dsBotIn, 0.0),
                    { PointSuMm : pt(midL, -dsBotIn, 0.0), NormalSuVector : [-1.0, 0.0, 0.0] },
                    { PointSuMm : pt(midR, -dsBotIn, 0.0), NormalSuVector : [1.0, 0.0, 0.0] }
                ));
            }
            if (xIn - 164.5 >= 15.0) {
                nodes.push(makeBeadNode(
                    'SWP-KERB-BEAD-BOT-R',
                    'Bottom Rail Right Twin-Reed Cable Channel Cover Bead (44_2016)',
                    [75.0, -35.0, -45.0],
                    pt(164.5, -dsBotIn, 0.0),
                    pt(xIn + 30.0, -dsBotIn, 0.0),
                    { PointSuMm : pt(164.5, -dsBotIn, 0.0),   NormalSuVector : [-1.0, 0.0, 0.0] },
                    { PointSuMm : pt(xIn - gap, -dsBotIn, 0.0), NormalSuVector : nPosXNegEs.slice() }
                ));
            }
        } else {
            // Manual mode: continuous mitred bottom cover bead clearing 30_2061 gimbal baseplate by +2.62 mm
            nodes.push(makeBeadNode(
                'SWP-KERB-BEAD-BOT-FULL',
                'Bottom Rail Continuous Twin-Reed Cable Channel Cover Bead (44_2016)',
                [0.0, -35.0, -45.0],
                pt(-(xIn + 30.0), -dsBotIn, 0.0),
                pt(xIn + 30.0, -dsBotIn, 0.0),
                { PointSuMm : pt(-(xIn - gap), -dsBotIn, 0.0), NormalSuVector : nNegXNegEs.slice() },
                { PointSuMm : pt(xIn - gap, -dsBotIn, 0.0),    NormalSuVector : nPosXNegEs.slice() }
            ));
        }

        return nodes;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build 82 x 71 mm Rev A Top Rail Profile From 79 x 71 mm Master
    // ------------------------------------------------------------
    function Na__DlRoofVent__Build82mmTopRailProfile(baseProfileDoc) {
        if (!baseProfileDoc) return null;
        const cloned = JSON.parse(JSON.stringify(baseProfileDoc));
        const extraU = 3.0;                                                     // <-- Rev A: 79 mm -> 82 mm (+3.0 mm at back face)

        const shiftU = (uVal) => (uVal >= -15.0 ? Na__DlRoofVent__Round3(uVal + extraU) : uVal);

        const prof = cloned.DetailAsset__Record__Profile2d;
        if (prof) {
            if (prof.Profile__BoundsMm) {
                if (Array.isArray(prof.Profile__BoundsMm.MaxMm)) {
                    prof.Profile__BoundsMm.MaxMm[0] = Na__DlRoofVent__Round3((Number(prof.Profile__BoundsMm.MaxMm[0]) || 0) + extraU);
                }
                if (Number.isFinite(prof.Profile__BoundsMm.WidthAcrossMm)) {
                    prof.Profile__BoundsMm.WidthAcrossMm = Na__DlRoofVent__Round3(prof.Profile__BoundsMm.WidthAcrossMm + extraU);
                }
            }
            const regions = prof.Profile__Regions || [];
            for (let r = 0; r < regions.length; r++) {
                const reg = regions[r];
                if (!reg) continue;
                if (Array.isArray(reg.Region__OuterRingMm)) {
                    reg.Region__OuterRingMm.forEach((pt) => { if (Array.isArray(pt)) pt[0] = shiftU(pt[0]); });
                }
                if (Array.isArray(reg.Region__VerticesMm)) {
                    reg.Region__VerticesMm.forEach((pt) => { if (Array.isArray(pt)) pt[0] = shiftU(pt[0]); });
                }
            }
            const perim = prof.Profile__PerimeterEdges || [];
            for (let e = 0; e < perim.length; e++) {
                const ed = perim[e];
                if (!ed) continue;
                if (Array.isArray(ed.Edge__StartMm)) ed.Edge__StartMm[0] = shiftU(ed.Edge__StartMm[0]);
                if (Array.isArray(ed.Edge__EndMm))   ed.Edge__EndMm[0]   = shiftU(ed.Edge__EndMm[0]);
            }
        }

        const geom = cloned.DetailAsset__Record__Geometry3d;
        if (geom && Array.isArray(geom.Geometry__VerticesMm)) {
            geom.Geometry__VerticesMm.forEach((v) => { if (Array.isArray(v)) v[0] = shiftU(v[0]); });
            (geom.Geometry__Edges || []).forEach((ed) => {
                if (ed && Array.isArray(ed.Edge__StartMm)) ed.Edge__StartMm[0] = shiftU(ed.Edge__StartMm[0]);
                if (ed && Array.isArray(ed.Edge__EndMm))   ed.Edge__EndMm[0]   = shiftU(ed.Edge__EndMm[0]);
            });
        }
        return cloned;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Into-Eaves Bottom Rail Profile From the 44_2003 Master (SetOut__IntoEaves.BottomRailMm)
    // ------------------------------------------------------------
    // u runs up the slope with 0 at the rail's inner face, so the eaves end is MinMm[0]. The points past
    // C.bottomRailStretchSplitUMm (the eaves-end block) move down the slope; the inner rebates stay where they are.
    function Na__DlRoofVent__BuildIntoEavesBottomRailProfile(baseProfileDoc, R) {
        if (!baseProfileDoc) return null;
        const cloned = JSON.parse(JSON.stringify(baseProfileDoc));
        const prof   = cloned.DetailAsset__Record__Profile2d;
        if (!prof || !prof.Profile__BoundsMm || !Array.isArray(prof.Profile__BoundsMm.MinMm)) {
            throw new Error('RoofVentBuilder: 44_2003 has no Profile__BoundsMm to stretch into the eaves');
        }
        const baseW = -Number(prof.Profile__BoundsMm.MinMm[0]);
        if (Math.abs(baseW - R.kerbBottomRailMm) > 0.05) {
            throw new Error('RoofVentBuilder: 44_2003 is ' + baseW + ' mm, SetOut__KerbUpSlopeMm.BottomRail is ' + R.kerbBottomRailMm);
        }
        const extraU = R.intoEavesBottomRailMm - R.kerbBottomRailMm;
        const split  = Na__DlRoofVent__CAD.bottomRailStretchSplitUMm;
        const moveU  = (u) => (u <= split ? Na__DlRoofVent__Round3(u - extraU) : u);
        const moveXY = (pt) => { if (Array.isArray(pt)) pt[0] = moveU(Number(pt[0])); };

        const regions = prof.Profile__Regions || [];
        for (let r = 0; r < regions.length; r++) {
            const reg = regions[r];
            if (!reg) continue;
            const rings = [reg.Region__OuterRingMm, reg.Region__VerticesMm].concat(Array.isArray(reg.Region__HoleRingsMm) ? reg.Region__HoleRingsMm : []);
            rings.forEach((ring) => {
                if (!Array.isArray(ring)) return;
                ring.forEach((pt) => {
                    if (Array.isArray(pt) && Math.abs(Number(pt[0]) - split) < 2.0) {
                        throw new Error('RoofVentBuilder: 44_2003 has a vertex at u ' + pt[0] + ', on the into-eaves stretch line');
                    }
                });
                ring.forEach(moveXY);
            });
            if (Number.isFinite(reg.Region__AreaSqMm) && Array.isArray(reg.Region__OuterRingMm)) {
                const shoelace = (ring) => {
                    let a2 = 0.0;
                    for (let i = 0; i < ring.length; i++) {
                        const p = ring[i];
                        const q = ring[(i + 1) % ring.length];
                        a2 += p[0] * q[1] - q[0] * p[1];
                    }
                    return Math.abs(a2) * 0.5;
                };
                let area = shoelace(reg.Region__OuterRingMm);
                (Array.isArray(reg.Region__HoleRingsMm) ? reg.Region__HoleRingsMm : []).forEach((h) => { if (Array.isArray(h)) area -= shoelace(h); });
                reg.Region__AreaSqMm = Na__DlRoofVent__Round3(area);
            }
        }
        (prof.Profile__PerimeterEdges || []).forEach((ed) => { if (ed) { moveXY(ed.Edge__StartMm); moveXY(ed.Edge__EndMm); } });
        (Array.isArray(prof.LanternCompat__Plan2dPaths) ? prof.LanternCompat__Plan2dPaths : []).forEach((path) => {
            ['Start_mm', 'End_mm', 'Mid_mm', 'Centre_mm'].forEach((k) => {
                if (path && path[k] && Number.isFinite(path[k].X)) path[k].X = moveU(path[k].X);
            });
        });
        prof.Profile__BoundsMm.MinMm[0] = Na__DlRoofVent__Round3(-R.intoEavesBottomRailMm);
        if (Number.isFinite(prof.Profile__BoundsMm.WidthAcrossMm)) prof.Profile__BoundsMm.WidthAcrossMm = R.intoEavesBottomRailMm;

        const geom = cloned.DetailAsset__Record__Geometry3d;
        if (geom && Array.isArray(geom.Geometry__VerticesMm)) {
            geom.Geometry__VerticesMm.forEach(moveXY);
            (geom.Geometry__Edges || []).forEach((ed) => { if (ed) { moveXY(ed.Edge__StartMm); moveXY(ed.Edge__EndMm); } });
        }
        const views = cloned.DetailAsset__Record__Views2d || {};
        Object.keys(views).forEach((k) => {
            const view = views[k];
            if (!view || !/^Screen X = \+X/.test(String(view.View__AxesNote || ''))) return;
            if (Array.isArray(view.View__BoundsMinMm)) view.View__BoundsMinMm[0] = moveU(Number(view.View__BoundsMinMm[0]));
            (Array.isArray(view.View__SegmentsMm) ? view.View__SegmentsMm : []).forEach((seg) => { if (Array.isArray(seg)) seg.forEach(moveXY); });
        });
        const spec = cloned.DetailAsset__Record__Specification;
        if (spec && Number.isFinite(spec.Spec__WidthMm)) {
            spec.Spec__WidthMm = R.intoEavesBottomRailMm;
            if (Number.isFinite(spec.Spec__DepthMm)) spec.Spec__SectionProfileMm = R.intoEavesBottomRailMm.toFixed(1) + ' x ' + Number(spec.Spec__DepthMm).toFixed(1);
        }
        const ob = cloned.DetailAsset__Record__OriginAndBounds;
        if (ob && Array.isArray(ob.Bounds__MinMm)) ob.Bounds__MinMm[0] = Na__DlRoofVent__Round3(-R.intoEavesBottomRailMm);
        return cloned;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | 9-Slice Stretch Stepped or Fixed Roof DGU Pane Without Distorting Spacers
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildSizedDguAsset(baseDguDoc, targetWidthMm, deltaSlopeMm, targetSlopeDepthMm = null) {
        if (!baseDguDoc) return null;
        const cloned = JSON.parse(JSON.stringify(baseDguDoc));
        const geom   = cloned.DetailAsset__Record__Geometry3d;
        if (!geom || !Array.isArray(geom.Geometry__VerticesMm) || geom.Geometry__VerticesMm.length === 0) {
            return cloned;
        }

        const verts = geom.Geometry__VerticesMm;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        let minS = Infinity;
        let maxS = -Infinity;
        const D  = Na__DlRoofVent__DOWN_SLOPE_SU;

        for (let i = 0; i < verts.length; i++) {
            const v = verts[i];
            if (v[0] < minX) minX = v[0];
            if (v[0] > maxX) maxX = v[0];
            if (v[1] < minY) minY = v[1];
            if (v[1] > maxY) maxY = v[1];
            if (v[2] < minZ) minZ = v[2];
            if (v[2] > maxZ) maxZ = v[2];
            const sProj = v[1] * D[1] + v[2] * D[2];
            if (sProj < minS) minS = sProj;
            if (sProj > maxS) maxS = sProj;
        }

        const midX       = 0.5 * (minX + maxX);
        const midY       = 0.5 * (minY + maxY);
        const midS       = 0.5 * (minS + maxS);
        const isFlatInXy = (maxZ - minZ) < 45.0;
        const halfTgtW   = Math.max(40.0, targetWidthMm) * 0.5;
        const depthDelta = (isFlatInXy && Number.isFinite(targetSlopeDepthMm))
            ? (targetSlopeDepthMm - (maxY - minY))
            : deltaSlopeMm;

        // Centre X around [-halfTgtW, +halfTgtW] while preserving exact warm-edge spacer borders
        const mapPoint = (pt) => {
            if (!Array.isArray(pt)) return;
            const vx = pt[0];
            pt[0] = vx <= midX
                ? Na__DlRoofVent__Round4(-halfTgtW + (vx - minX))
                : Na__DlRoofVent__Round4(halfTgtW - (maxX - vx));

            if (Math.abs(depthDelta) >= 0.05) {
                if (isFlatInXy) {
                    if (maxY > 100.0) {
                        // Stepped sash DGU 44_1001 (origin at inner cill step Y = 0, head at Y = +513): shift head half along +Y
                        if (pt[1] > midY) {
                            pt[1] = Na__DlRoofVent__Round4(pt[1] + depthDelta);
                        }
                    } else if (pt[1] < midY) {
                        // Fixed lower DGU 44_1004 (origin at top edge Y = 0, eaves at Y = -328): shift bottom half along -Y
                        pt[1] = Na__DlRoofVent__Round4(pt[1] - depthDelta);
                    }
                } else {
                    const sProj = pt[1] * D[1] + pt[2] * D[2];
                    if (sProj > midS) {
                        pt[1] = Na__DlRoofVent__Round4(pt[1] + depthDelta * D[1]);
                        pt[2] = Na__DlRoofVent__Round4(pt[2] + depthDelta * D[2]);
                    }
                }
            }
        };

        for (let i = 0; i < verts.length; i++) mapPoint(verts[i]);
        const edges = geom.Geometry__Edges || [];
        for (let e = 0; e < edges.length; e++) {
            if (!edges[e]) continue;
            mapPoint(edges[e].Edge__StartMm);
            mapPoint(edges[e].Edge__EndMm);
        }
        return cloned;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compute X-Axis Rotation to Align an Injected Sub-Part Shaft in YZ Plane
    // ------------------------------------------------------------
    function Na__DlRoofVent__SolveLocalShaftRotXDeg(assetDoc, targetDirSu) {
        const geom  = assetDoc && assetDoc.DetailAsset__Record__Geometry3d;
        const verts = (geom && Array.isArray(geom.Geometry__VerticesMm)) ? geom.Geometry__VerticesMm : [];
        if (verts.length === 0) return 0.0;

        let sumY = 0.0;
        let sumZ = 0.0;
        for (let i = 0; i < verts.length; i++) {
            sumY += Number(verts[i][1]) || 0.0;
            sumZ += Number(verts[i][2]) || 0.0;
        }
        const cy = sumY / verts.length;
        const cz = sumZ / verts.length;
        if (Math.hypot(cy, cz) < 1.0) return 0.0;

        const localAng  = Math.atan2(cz, cy);
        const targetAng = Math.atan2(targetDirSu[2], targetDirSu[1]);
        let diffDeg     = ((targetAng - localAng) * 180.0) / Math.PI;
        while (diffDeg > 180.0)  diffDeg -= 360.0;
        while (diffDeg < -180.0) diffDeg += 360.0;
        return Na__DlRoofVent__Round3(diffDeg);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply DataLib v1.15.0 Finishes Across Cloned Profile & 3D Assets
    // ------------------------------------------------------------
    function Na__DlRoofVent__ApplyFinishes(derivedAsst, nodes, params) {
        const extMat = params.ExternalFinishMat;
        const intMat = params.InternalFinishMat;
        const hdwMat = params.HardwareFinishMat;

        const rewriteAssetMat = (assetDoc, sourceSet, nextMat, slotFilter) => {
            if (!assetDoc || !nextMat) return;
            const prof = assetDoc.DetailAsset__Record__Profile2d;
            if (prof && Array.isArray(prof.Profile__Regions)) {
                for (let r = 0; r < prof.Profile__Regions.length; r++) {
                    const reg = prof.Profile__Regions[r];
                    if (!reg) continue;
                    if (slotFilter && reg.Region__SlotTag && reg.Region__SlotTag !== slotFilter) continue;
                    if (!reg.Region__Material || sourceSet.has(reg.Region__Material)) {
                        reg.Region__Material = nextMat;
                    }
                }
            }
            const geom = assetDoc.DetailAsset__Record__Geometry3d;
            if (geom && Array.isArray(geom.Geometry__Faces)) {
                for (let f = 0; f < geom.Geometry__Faces.length; f++) {
                    const fc = geom.Geometry__Faces[f];
                    if (fc && fc.Face__Material && sourceSet.has(fc.Face__Material)) {
                        fc.Face__Material = nextMat;
                    }
                }
            }
            // A lean bundle (?lean=1) has no faces: the GLB primitives' DataLib keys are rewritten the same way
            if (geom && Array.isArray(geom.Geometry__GlbMaterials)) {
                geom.Geometry__GlbMaterials = geom.Geometry__GlbMaterials.map((m) => ((m && sourceSet.has(m)) ? nextMat : m));
            }
        };

        Object.keys(derivedAsst).forEach((aid) => {
            const baseId = aid.split('__')[0];
            const doc    = derivedAsst[aid];
            if (!doc) return;

            if (Na__DlRoofVent__EXTERNAL_CAP_IDS.has(baseId)) {
                rewriteAssetMat(doc, Na__DlRoofVent__SWAPPABLE_PAINT_TIMBER_MATS, extMat, null);
            } else if (Na__DlRoofVent__INTERNAL_JOINERY_IDS.has(baseId)) {
                rewriteAssetMat(doc, Na__DlRoofVent__SWAPPABLE_PAINT_TIMBER_MATS, intMat, null);
            } else if (
                baseId === '30_2011' || baseId === '30_2021' ||
                baseId === '30_2061' || baseId === '30_2062' ||
                baseId === '30_2063' || baseId === '30_2064' ||
                baseId === '30_2065' || baseId === '30_2066' ||
                baseId === '30_2071' || baseId === '30_2072'
            ) {
                rewriteAssetMat(doc, Na__DlRoofVent__SWAPPABLE_METAL_MATS, hdwMat, null);
            }
        });

        const slotOverrides = {
            ExternalCapFinish     : extMat,
            InternalJoineryFinish : intMat
        };
        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            if (n && n.Node__Kind === 'ProfileSweepInstance') {
                n.Node__SlotMaterials = Object.assign({}, n.Node__SlotMaterials || {}, slotOverrides);
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Detect Baseline Glaze-Bar-Centre Width From SSOT Assembly Nodes
    // ------------------------------------------------------------
    function Na__DlRoofVent__DetectBaselineWidthMm(nodes, fallbackWidthMm) {
        if (!Array.isArray(nodes)) return fallbackWidthMm;

        // 1. Prefer flanking 45_2011 / 45_2032 / 45_2021 roof glaze bars at ±W0/2
        let maxFlankAbsX = 0.0;
        for (let i = 0; i < nodes.length; i++) {
            const n   = nodes[i];
            const ref = String((n && n.Node__RefValeId) || '');
            if (ref === '45_2011' || ref === '45_2032' || ref === '45_2021') {
                const swp = n.Node__Sweep;
                const xCandidate = (swp && Array.isArray(swp.Sweep__StartSuMm))
                    ? Math.abs(Number(swp.Sweep__StartSuMm[0]) || 0)
                    : Math.abs(Number((n.Node__PositionSuMm || [])[0]) || 0);
                if (xCandidate > maxFlankAbsX) maxFlankAbsX = xCandidate;
            }
        }
        if (maxFlankAbsX >= 180.0) {
            return Na__DlRoofVent__Round3(maxFlankAbsX * 2.0);
        }

        // 2. Fallback: Top Rail 44_2002 span + 23.0 mm (2 x 11.5 mm stile notch offset)
        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            if (n && n.Node__RefValeId === '44_2002' && n.Node__Sweep) {
                const sx = Number((n.Node__Sweep.Sweep__StartSuMm || [])[0]) || 0;
                const ex = Number((n.Node__Sweep.Sweep__EndSuMm || [])[0]) || 0;
                if (Math.abs(ex - sx) > 200.0) {
                    return Na__DlRoofVent__Round3(Math.abs(ex - sx) + 23.0);
                }
            }
        }
        return fallbackWidthMm;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Canonical Fallback Sweeps When Assembly Has Zero Sweep Nodes
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildCanonicalSweeps(datumOriginSu, halfW, upSlopeMm, topRailRefId, hostUid, kerbUid, sashUid, derivedAsst, R, bottomRailRefId, kerbEndMm) {
        const out   = [];
        const upVec = Na__DlRoofVent__ROOF_NORMAL_SU.slice();
        const dSlp  = upSlopeMm - R.kerbTotalMm;
        const uBot  = -(R.kerbTopRailMm + R.kerbClearMm) - dSlp;
        const uKerbEnd = -R.kerbTotalMm - dSlp;
        const uEaves   = -980.0 - dSlp;
        const pt    = (x, u, v) => Na__DlRoofVent__PointAtXuv(datumOriginSu, x, u, v);

        const pushSweep = (uid, parentUid, refId, label, startPt, endPt, flipX, startCut, endCut, explodeMm) => {
            if (derivedAsst && Object.keys(derivedAsst).length > 0 && !derivedAsst[refId]) return;
            const swp = {
                Sweep__StartSuMm         : startPt,
                Sweep__EndSuMm           : endPt,
                Sweep__UpSuVector        : upVec,
                Sweep__DatumOffsetMm     : [0.0, 0.0],
                Sweep__FlipAcrossX       : Boolean(flipX),
                Sweep__ShowStartCapEdges : true,
                Sweep__ShowEndCapEdges   : true
            };
            if (startCut) swp.Sweep__StartCutPlane = startCut;
            if (endCut)   swp.Sweep__EndCutPlane   = endCut;
            out.push({
                Node__Uid             : uid,
                Node__ParentUid       : parentUid,
                Node__Kind            : 'ProfileSweepInstance',
                Node__RefValeId       : refId,
                Node__Label           : label,
                Node__Quantity        : 1,
                Node__PositionSuMm    : [0.0, 0.0, 0.0],
                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                Node__Scale           : [1.0, 1.0, 1.0],
                Node__ExplodeOffsetMm : explodeMm || [0.0, 0.0, 0.0],
                Node__Sweep           : swp
            });
        };

        // Stationary Kerb Rails & Stiles (Rev 02 45-deg mitred + outer glaze-bar-trim clamped), Upstands, Plywood, Cill Bar & Flashings
        const rev02Kerb = Na__DlRoofVent__BuildRev02KerbRailSweeps(datumOriginSu, halfW, dSlp, R, kerbEndMm);
        const pushCustomSweep = (uid, parentUid, refId, label, sweepObj, explodeMm) => {
            if (derivedAsst && Object.keys(derivedAsst).length > 0 && !derivedAsst[refId]) return;
            out.push({
                Node__Uid             : uid,
                Node__ParentUid       : parentUid,
                Node__Kind            : 'ProfileSweepInstance',
                Node__RefValeId       : refId,
                Node__Label           : label,
                Node__Quantity        : 1,
                Node__PositionSuMm    : [0.0, 0.0, 0.0],
                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                Node__Scale           : [1.0, 1.0, 1.0],
                Node__ExplodeOffsetMm : explodeMm || [0.0, 0.0, 0.0],
                Node__Sweep           : sweepObj
            });
        };

        pushCustomSweep('SWP-KERB-TOP-RAIL',    kerbUid, topRailRefId, '79x71mm Kerb Top Rail (44_2002)',    rev02Kerb.topRail,    [0, 127.5, 47.0]);
        pushCustomSweep('SWP-KERB-BOTTOM-RAIL', kerbUid, bottomRailRefId || '44_2003', '71x71mm Kerb Bottom Rail (44_2003)', rev02Kerb.bottomRail, [0, -54.4, -28.7]);
        pushCustomSweep('SWP-KERB-STILE-LEFT',  kerbUid, '44_2001',    'Left 70x79mm Kerb Stile Rail (44_2001)',  rev02Kerb.stileLeft,  [-141.2, 36.4, 9.6]);
        pushCustomSweep('SWP-KERB-STILE-RIGHT', kerbUid, '44_2001',    'Right 70x79mm Kerb Stile Rail (44_2001)', rev02Kerb.stileRight, [141.2, 36.4, 9.6]);

        pushSweep('CFG-RV-UPST-L',          kerbUid, '44_2004', 'Kerb Left Weather Upstand (68x20)', pt(-halfW, -39.0, 0.0), pt(-halfW, uBot, 0.0), false, null, null, [-55, 0, 45]);
        pushSweep('CFG-RV-UPST-R',          kerbUid, '44_2004', 'Kerb Right Weather Upstand (68x20)', pt(halfW, uBot, 0.0), pt(halfW, -39.0, 0.0), false, null, null, [55, 0, 45]);
        pushSweep('CFG-RV-UPST-HEAD',       kerbUid, '44_2004', 'Kerb Head Weather Upstand (68x20)', pt(halfW - 41.5, 2.5, 0.0), pt(-halfW + 41.5, 2.5, 0.0), false, null, null, [0, 45, 55]);
        pushSweep('SWP-KERB-HEAD-PLY',      kerbUid, '44_2005', '12mm Kerb Head Flashing Deck Plywood (44_2005)', pt(-halfW + 41.55, 0.0, 0.05), pt(halfW - 41.55, 0.0, 0.05), false, null, null, [0, 55, 70]);
        pushSweep('SWP-KERB-CILL-WBAR',     kerbUid, '44_2006', '25x63mm Aluminium Kerb Cill Weather Bar (44_2006)', pt(-halfW + Na__DlRoofVent__CAD.cillBarFullHalfInsetMm, uBot, 0.0), pt(halfW - Na__DlRoofVent__CAD.cillBarFullHalfInsetMm, uBot, 0.0), false, null, null, [0, -95, 35]);
        pushSweep('CFG-RV-FLASH-L',         kerbUid, '44_2008', 'Left Cheek Code 4 Lead Flashing', pt(-halfW, -39.05, 0.0), pt(-halfW, uKerbEnd + 11.0, 0.0), false, null, null, [-110, 0, 75]);
        pushSweep('CFG-RV-FLASH-R',         kerbUid, '44_2008', 'Right Cheek Code 4 Lead Flashing', pt(halfW, uKerbEnd + 11.0, 0.0), pt(halfW, -39.05, 0.0), false, null, null, [110, 0, 75]);
        pushSweep('SWP-FLASH-HEAD-APRON',   kerbUid, '44_2009', 'Head Code 4 Lead Apron Flashing (44_2009)', pt(-halfW + 41.60, 0.05, 0.10), pt(halfW - 41.60, 0.05, 0.10), false, null, null, [0, 85, 95]);
        pushSweep('CFG-RV-SEAL-L',     kerbUid, '44_2015', 'Left Upstand EPDM Flipper Seal', pt(-halfW, -39.0, 0.0), pt(-halfW, uBot, 0.0), false, null, null, [-40, 0, 65]);
        pushSweep('CFG-RV-SEAL-R',     kerbUid, '44_2015', 'Right Upstand EPDM Flipper Seal', pt(halfW, uBot, 0.0), pt(halfW, -39.0, 0.0), false, null, null, [40, 0, 65]);

        // Opening Vent Sash Perimeter Extrusions, Beads, Bottom Rail & Cill Drip Angle (FlipAcrossX = false on all)
        const inv2      = Math.SQRT1_2;
        const cosP      = Na__DlRoofVent__COS_PITCH;
        const sinP      = Na__DlRoofVent__SIN_PITCH;
        const xSashIn   = halfW - 81.50;
        const uSashTip  = -674.301 - dSlp;
        const mitreHdR  = { PointSuMm : pt(xSashIn - 0.03, -80.0, 0.0),    NormalSuVector : [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)] };
        const mitreHdL  = { PointSuMm : pt(-(xSashIn - 0.03), -80.0, 0.0), NormalSuVector : [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(-cosP * inv2), Na__DlRoofVent__Round6(-sinP * inv2)] };
        const mitreStL  = { PointSuMm : pt(-xSashIn, -80.03, 0.0),         NormalSuVector : [Na__DlRoofVent__Round6(inv2),  Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)] };
        const mitreStR  = { PointSuMm : pt(xSashIn, -80.03, 0.0),          NormalSuVector : [Na__DlRoofVent__Round6(-inv2), Na__DlRoofVent__Round6(cosP * inv2),  Na__DlRoofVent__Round6(sinP * inv2)] };

        pushSweep('SWP-SASH-EXTRUSION-HEAD',  sashUid, '44_2010', 'Vent Sash Head Extrusion (55x60 Ali)', pt(halfW - 20.0, 1.5, 0.0), pt(-halfW + 20.0, 1.5, 0.0), false, mitreHdR, mitreHdL, [0, 35, 140]);
        pushSweep('SWP-SASH-EXTRUSION-LEFT',  sashUid, '44_2010', 'Vent Sash Left Stile Extrusion (55x60 Ali)', pt(-halfW, -60.0, 0.0), pt(-halfW, uSashTip, 0.0), false, mitreStL, null, [-85, 0, 140]);
        pushSweep('SWP-SASH-EXTRUSION-RIGHT', sashUid, '44_2010', 'Vent Sash Right Stile Extrusion (55x60 Ali)', pt(halfW, uSashTip, 0.0), pt(halfW, -60.0, 0.0), false, null, mitreStR, [85, 0, 140]);
        pushSweep('SWP-SASH-BEAD-HEAD',       sashUid, '44_2011', 'Vent Sash Head Glazing Bead (14x26)', pt(halfW - 20.0, 1.5, 0.0), pt(-halfW + 20.0, 1.5, 0.0), false, mitreHdR, mitreHdL, [0, 25, 110]);
        pushSweep('SWP-SASH-BEAD-LEFT',       sashUid, '44_2011', 'Vent Sash Left Glazing Bead (14x26)', pt(-halfW, -60.0, 0.0), pt(-halfW, uBot, 0.0), false, mitreStL, null, [-65, 0, 110]);
        pushSweep('SWP-SASH-BEAD-RIGHT',      sashUid, '44_2011', 'Vent Sash Right Glazing Bead (14x26)', pt(halfW, uBot, 0.0), pt(halfW, -60.0, 0.0), false, null, mitreStR, [65, 0, 110]);
        pushSweep('SWP-SASH-BOTTOM-RAIL',     sashUid, '44_2012', 'Vent Sash Bottom Timber Rail (25x26)', pt(-halfW + 67.55, uBot, 0.0), pt(halfW - 67.55, uBot, 0.0), false, null, null, [0, -45, 110]);

        return out;
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Clip a 2D Profile Ring to a Vertical Band [minV, maxV]
    // ------------------------------------------------------------
    function Na__DlRoofVent__ClipRingHalfPlaneV(ring, limitV, keepBelow) {
        const out = [];
        for (let i = 0; i < ring.length; i++) {
            const p   = ring[i];
            const q   = ring[(i + 1) % ring.length];
            const pv  = Number(p[1]);
            const qv  = Number(q[1]);
            const pIn = keepBelow ? (pv <= limitV + 1e-6) : (pv >= limitV - 1e-6);
            const qIn = keepBelow ? (qv <= limitV + 1e-6) : (qv >= limitV - 1e-6);
            if (pIn) {
                const clampedV = keepBelow ? Math.min(pv, limitV) : Math.max(pv, limitV);
                out.push([Na__DlRoofVent__Round3(Number(p[0])), Na__DlRoofVent__Round3(clampedV)]);
            }
            if (pIn !== qIn) {
                const t  = (limitV - pv) / (qv - pv);
                const ix = Number(p[0]) + t * (Number(q[0]) - Number(p[0]));
                out.push([Na__DlRoofVent__Round3(ix), Na__DlRoofVent__Round3(limitV)]);
            }
        }
        const dedup = [];
        for (let i = 0; i < out.length; i++) {
            const pt   = out[i];
            const prev = dedup.length ? dedup[dedup.length - 1] : null;
            if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 1e-3) dedup.push(pt);
        }
        if (dedup.length > 1 && Math.hypot(dedup[0][0] - dedup[dedup.length - 1][0], dedup[0][1] - dedup[dedup.length - 1][1]) <= 1e-3) {
            dedup.pop();
        }
        return dedup;
    }

    // HELPER FUNCTION | Derive Notched-End Profile for 44_2006 Kerb Cill Bar
    // ------------------------------------------------------------
    // Clips the 25 x 63 mm mill-aluminium kerb cill weather bar (44_2006)
    // horizontally to [minVMm, maxVMm]. Used twice per vent:
    //   - 44_2006__CFG_ENDNOTCH  (v <= 33.5)       outer shoulder with front lip
    //   - 44_2006__CFG_ENDTONGUE (5.05 <= v <= 33.5) upright web tongue over
    //     the flanking 45_2011 glazing wing (v = 0..5.0) to its 2.5 mm web.
    function Na__DlRoofVent__BuildNotchedCillBarProfile(baseDoc, minVMm, maxVMm, noteSuffix) {
        const doc   = JSON.parse(JSON.stringify(baseDoc));
        const prof  = doc.DetailAsset__Record__Profile2d;
        const reg   = prof && Array.isArray(prof.Profile__Regions) ? prof.Profile__Regions[0] : null;
        if (!reg || !Array.isArray(reg.Region__OuterRingMm) || reg.Region__OuterRingMm.length < 3) return doc;

        let dedup = reg.Region__OuterRingMm.map((p) => [Number(p[0]), Number(p[1])]);
        if (Number.isFinite(maxVMm)) dedup = Na__DlRoofVent__ClipRingHalfPlaneV(dedup, maxVMm, true);
        if (Number.isFinite(minVMm)) dedup = Na__DlRoofVent__ClipRingHalfPlaneV(dedup, minVMm, false);
        if (dedup.length < 3) return doc;

        reg.Region__OuterRingMm = dedup;
        reg.Region__Material    = 'MAT622__Metal__Extrusion__MillAluminium';
        reg.Region__SlotTag     = null;
        delete reg.Region__VerticesMm;
        delete reg.Region__Triangles;

        let area2 = 0.0;
        const blo = [Infinity, Infinity];
        const bhi = [-Infinity, -Infinity];
        const edges = [];
        for (let i = 0; i < dedup.length; i++) {
            const p = dedup[i];
            const q = dedup[(i + 1) % dedup.length];
            area2  += p[0] * q[1] - q[0] * p[1];
            blo[0]  = Math.min(blo[0], p[0]); blo[1] = Math.min(blo[1], p[1]);
            bhi[0]  = Math.max(bhi[0], p[0]); bhi[1] = Math.max(bhi[1], p[1]);
            edges.push({
                Edge__StartMm             : [p[0], p[1]],
                Edge__EndMm               : [q[0], q[1]],
                Edge__Material            : 'MTE103__LineColour__DarkGrey__L40',
                Edge__ColourHex           : '#666666',
                Edge__IsDisplayed         : true,
                Edge__IsSoft              : false,
                Edge__IsSmooth            : false,
                Edge__IsHidden            : false,
                Edge__StartVertexIsSoft   : false,
                Edge__StartVertexIsSmooth : false,
                Edge__StartVertexIsHidden : false,
                Edge__StartVertexMaterial : 'MTE103__LineColour__DarkGrey__L40',
                Edge__StartVertexColourHex: '#666666'
            });
        }
        reg.Region__AreaSqMm         = Na__DlRoofVent__Round3(Math.abs(area2) * 0.5);
        prof.Profile__PerimeterEdges = edges;
        if (prof.Profile__BoundsMm) {
            prof.Profile__BoundsMm.MinMm          = blo.map(Na__DlRoofVent__Round3);
            prof.Profile__BoundsMm.MaxMm          = bhi.map(Na__DlRoofVent__Round3);
            prof.Profile__BoundsMm.WidthAcrossMm  = Na__DlRoofVent__Round3(bhi[0] - blo[0]);
            prof.Profile__BoundsMm.DepthOutwardMm = Na__DlRoofVent__Round3(bhi[1] - blo[1]);
        }
        delete prof.LanternCompat__Plan2dPaths;
        delete doc.Na__Asset__Plan2D__Top;
        delete doc.DetailAsset__Record__Views2d;
        doc.DetailAsset__Record__Geometry3d = {
            Geometry__Mode : 'InlineMesh3d', Geometry__VerticesMm : [], Geometry__Normals : [], Geometry__Uvs : [], Geometry__Faces : [], Geometry__Edges : []
        };
        if (doc.DetailAsset__Record__Specification) {
            doc.DetailAsset__Record__Specification.Spec__DefaultFaceMat = 'MAT622__Metal__Extrusion__MillAluminium';
            doc.DetailAsset__Record__Specification.Spec__ResourceIds    = ['RES-MAT-MILL-ALUMINIUM'];
            doc.DetailAsset__Record__Specification.Spec__GeometryNote   = 'Notched end extension of 44_2006 ' + (noteSuffix || '');
        }
        return doc;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Emit Two-Step Notched End Extensions on 44_2006
    // ------------------------------------------------------------
    // Extends the kerb cill weather bar from +/-(halfW - 41.55) out to
    // +/-(halfW - 2.75) in two clash-free steps:
    //   1. Outer shoulder (+/-(halfW - 41.55) to +/-(halfW - 19.55), v <= 33.5):
    //      carries both the front glazing lip and upright web right up to the
    //      flanking glaze bar glazing wing and 45_2032 timber trim.
    //   2. Inner tongue (+/-(halfW - 19.55) to +/-(halfW - 2.75), 5.05 <= v <= 33.5):
    //      carries only the 5 mm upright web cleanly over the flanking 45_2011
    //      glazing wing (v = 0..5.0) to weld against its 2.5 mm upright web.
    function Na__DlRoofVent__BuildCillBarEndExtensionNodes(nextNodes, halfW, kerbUid, derivedAsst) {
        const C = Na__DlRoofVent__CAD;
        if (!derivedAsst || !derivedAsst['44_2006']) return [];

        let cillNode = null;
        for (let i = 0; i < nextNodes.length; i++) {
            const n = nextNodes[i];
            if (n && n.Node__RefValeId === '44_2006' && n.Node__Sweep && Array.isArray(n.Node__Sweep.Sweep__StartSuMm)) {
                cillNode = n;
                break;
            }
        }
        if (!cillNode) return [];

        const xInner = Na__DlRoofVent__Round4(halfW - C.cillBarFullHalfInsetMm);
        const xMid   = Na__DlRoofVent__Round4(halfW - C.cillBarWingClearMm);
        const xOuter = Na__DlRoofVent__Round4(halfW - C.cillBarFlankClearMm);
        if (!(xMid - xInner > 1.0) || !(xOuter - xMid > 1.0)) return [];

        const notchId  = '44_2006__CFG_ENDNOTCH';
        const tongueId = '44_2006__CFG_ENDTONGUE';
        if (!derivedAsst[notchId]) {
            derivedAsst[notchId] = Na__DlRoofVent__BuildNotchedCillBarProfile(
                derivedAsst['44_2006'], null, C.cillBarNotchTopVMm,
                'trimmed at v <= ' + C.cillBarNotchTopVMm + ' mm clear of 44_2008 lead flashing and stopping at the flanking 45_2011 glazing wing.'
            );
        }
        if (!derivedAsst[tongueId]) {
            derivedAsst[tongueId] = Na__DlRoofVent__BuildNotchedCillBarProfile(
                derivedAsst['44_2006'], C.cillBarTongueBottomVMm, C.cillBarNotchTopVMm,
                'upright web tongue (' + C.cillBarTongueBottomVMm + ' <= v <= ' + C.cillBarNotchTopVMm + ' mm) passing over the flanking 45_2011 glazing wing to meet its 2.5 mm core web.'
            );
        }

        const sw  = cillNode.Node__Sweep;
        const y0  = Number(sw.Sweep__StartSuMm[1]) || 0.0;
        const z0  = Number(sw.Sweep__StartSuMm[2]) || 0.0;
        const up  = Array.isArray(sw.Sweep__UpSuVector) ? sw.Sweep__UpSuVector.slice() : Na__DlRoofVent__ROOF_NORMAL_SU.slice();
        const off = Array.isArray(sw.Sweep__DatumOffsetMm) ? sw.Sweep__DatumOffsetMm.slice() : [0.0, 0.0];
        const flp = Boolean(sw.Sweep__FlipAcrossX);
        const exp = Array.isArray(cillNode.Node__ExplodeOffsetMm) ? cillNode.Node__ExplodeOffsetMm.slice() : [0.0, -95.0, 35.0];

        const makeEndNode = (uid, refId, label, xStart, xEnd, showStartCap, showEndCap) => ({
            Node__Uid             : uid,
            Node__ParentUid       : cillNode.Node__ParentUid || kerbUid,
            Node__Kind            : 'ProfileSweepInstance',
            Node__RefValeId       : refId,
            Node__Label           : label,
            Node__Quantity        : 1,
            Node__PositionSuMm    : [0.0, 0.0, 0.0],
            Node__RotationSuDeg   : [0.0, 0.0, 0.0],
            Node__Scale           : [1.0, 1.0, 1.0],
            Node__ExplodeOffsetMm : exp.slice(),
            Node__Sweep           : {
                Sweep__StartSuMm         : [xStart, y0, z0],
                Sweep__EndSuMm           : [xEnd,   y0, z0],
                Sweep__UpSuVector        : up.slice(),
                Sweep__DatumOffsetMm     : off.slice(),
                Sweep__FlipAcrossX       : flp,
                Sweep__StartCutPlane     : { PointSuMm : [xStart, y0, z0], NormalSuVector : [-1.0, 0.0, 0.0] },
                Sweep__EndCutPlane       : { PointSuMm : [xEnd,   y0, z0], NormalSuVector : [ 1.0, 0.0, 0.0] },
                Sweep__ShowStartCapEdges : showStartCap,
                Sweep__ShowEndCapEdges   : showEndCap
            }
        });

        return [
            makeEndNode('SWP-KERB-CILL-WBAR-END-L',    notchId,  'Left Notched End Shoulder - Kerb Cill Weather Bar (44_2006)',  -xMid,   -xInner, true,  false),
            makeEndNode('SWP-KERB-CILL-WBAR-END-R',    notchId,  'Right Notched End Shoulder - Kerb Cill Weather Bar (44_2006)',  xInner,  xMid,   false, true),
            makeEndNode('SWP-KERB-CILL-WBAR-TONGUE-L', tongueId, 'Left Upright Web Tongue - Kerb Cill Weather Bar (44_2006)',    -xOuter, -xMid,   true,  false),
            makeEndNode('SWP-KERB-CILL-WBAR-TONGUE-R', tongueId, 'Right Upright Web Tongue - Kerb Cill Weather Bar (44_2006)',    xMid,    xOuter, false, true)
        ];
    }
    // ------------------------------------------------------------


// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Roof Pitch (PitchDeg): Turn the Vent About the Ridge, Bend the Ridge Lead
// -----------------------------------------------------------------------------
//
// The stored nodes are drawn at the record's canonical pitch (SetOut__CanonicalPitchDeg). At another pitch theta:
// - The vent and the host glazing turn rigidly about the ridge datum line (+X through SetOut__RidgeDatumPointSuMm)
//   by delta = theta - canonical, then slide down the new slope by ds = s0(theta) - s0(canonical), so the Top Rail
//   back datum lands at s0(theta) (SetOut__RidgeDatumS0): p' = R + RotX(delta)(p - R) + ds * D(theta).
// - The ridge itself (timber, core, capping block, capping) stays. A sweep cut plane whose normal is exactly +-Y is
//   the ridge timber's plumb face: it stays where it is and the member runs to it.
// - The head ply (44_2005) and head apron (44_2009) keep their plumb faces on the core web: u = u_plumb(theta, v).
// - The ridge lead (44_2021, 44_2022, 44_2023, saddle 44_1006) and the flashing block (47_2101) bend. Below their
//   band each point keeps its distance from the ridge line and its height above the 03 datum on its own side;
//   above it, it stays; between, it blends. The Front skirt ends follow the vent, so the lead stays dressed on the
//   head apron. Derived ids: '<id>__CFG_P' + round(theta * 100).
// - Below the canonical pitch the vent nests up the slope towards the ridge. Once the hinge-bay lead (44_2023)
//   would run onto the hinge kerb leaf (30_2071), it is dressed over the leaf: lifted clear of the leaf top and
//   eased back to the head apron up the slope from the leaf tip, as a leadworker dresses it on site.
// - Above the canonical pitch the gable bar tenons (44_2024) rise into the ridge: they are seat-cut level under the
//   47_2001 core flange and on the 47_2021 timber shoulder (two level clamp planes; they cut nothing below).
// - Groups, explode offsets and scenes do not change. An upright node (no rotation) stays upright.
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Pitch Frame: the Turn About the Ridge, the Slide Down the Slope, the Bend Coefficients
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildPitchFrame(R, pitchDeg, assemblyDoc) {
        const toRad = Math.PI / 180.0;
        const theta = pitchDeg * toRad;
        const phiC  = R.canonicalPitchDeg * toRad;
        const delta = (pitchDeg - R.canonicalPitchDeg) * toRad;
        const k     = Math.cos(phiC) / Math.cos(theta);
        return {
            pitchDeg : pitchDeg,
            deltaDeg : pitchDeg - R.canonicalPitchDeg,
            cosD     : Math.cos(delta),
            sinD     : Math.sin(delta),
            cosT     : Math.cos(theta),
            sinT     : Math.sin(theta),
            ds       : Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(pitchDeg, assemblyDoc)
                - Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(R.canonicalPitchDeg, assemblyDoc),
            ridge    : R.ridgeDatumPointSuMm,
            k        : k,                                                        // <-- keep v: sy' = k sy +- mF sx
            mF       : Math.tan(theta) - k * Math.tan(phiC),
            suffix   : '__CFG_P' + Math.round(pitchDeg * 100)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn a Vector About +X by the Pitch Change (Right-Handed)
    // ------------------------------------------------------------
    function Na__DlRoofVent__PitchMapVector(F, v) {
        const y = Number(v[1]);
        const z = Number(v[2]);
        return [Number(v[0]), y * F.cosD - z * F.sinD, y * F.sinD + z * F.cosD];
    }
    // ------------------------------------------------------------


    // FUNCTION | Move a Point With the Vent: Turn About the Ridge Datum Line, Then Slide ds Down the New Slope
    // ------------------------------------------------------------
    function Na__DlRoofVent__PitchMapPoint(F, p) {
        const rel = [Number(p[0]) - F.ridge[0], Number(p[1]) - F.ridge[1], Number(p[2]) - F.ridge[2]];
        const r   = Na__DlRoofVent__PitchMapVector(F, rel);
        return [
            Na__DlRoofVent__Round4(F.ridge[0] + r[0]),
            Na__DlRoofVent__Round4(F.ridge[1] + r[1] - F.ds * F.cosT),
            Na__DlRoofVent__Round4(F.ridge[2] + r[2] - F.ds * F.sinT)
        ];
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn a Node Rotation [rx, ry, rz] About +X by the Pitch Change (R = Rz * Ry * Rx, Contract v1.2 Section 9)
    // ------------------------------------------------------------
    function Na__DlRoofVent__PitchMapRotation(F, rotDeg) {
        const r = rotDeg.map(Number);
        if (Math.abs(r[0]) < 1e-12 && Math.abs(r[1]) < 1e-12 && Math.abs(r[2]) < 1e-12) return rotDeg.slice();  // <-- upright stays upright
        if (Math.abs(r[1]) < 1e-12 && Math.abs(r[2]) < 1e-12) return [Na__DlRoofVent__Round6(r[0] + F.deltaDeg), 0.0, 0.0];
        const d2r = Math.PI / 180.0;
        const cx  = Math.cos(r[0] * d2r), sx = Math.sin(r[0] * d2r);
        const cy  = Math.cos(r[1] * d2r), sy = Math.sin(r[1] * d2r);
        const cz  = Math.cos(r[2] * d2r), sz = Math.sin(r[2] * d2r);
        const mul = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
        const Rx  = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
        const Ry  = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
        const Rz  = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
        const Rd  = [[1, 0, 0], [0, F.cosD, -F.sinD], [0, F.sinD, F.cosD]];
        const M   = mul(Rd, mul(Rz, mul(Ry, Rx)));
        const ry  = Math.asin(Math.max(-1.0, Math.min(1.0, -M[2][0])));
        const rx  = Math.atan2(M[2][1], M[2][2]);
        const rz  = Math.atan2(M[1][0], M[0][0]);
        return [Na__DlRoofVent__Round6(rx / d2r), Na__DlRoofVent__Round6(ry / d2r), Na__DlRoofVent__Round6(rz / d2r)];
    }
    // ------------------------------------------------------------


    // FUNCTION | Bend a Ridge Point (sx From the Ridge Line, Front Negative; sy Above the Ridge Datum) to the New Slope
    // ------------------------------------------------------------
    function Na__DlRoofVent__RidgeBendPoint(F, band, sx, sy) {
        const C = Na__DlRoofVent__CAD;
        const w = sy <= band[0] ? 1.0 : (sy >= band[1] ? 0.0 : (band[1] - sy) / (band[1] - band[0]));
        if (w <= 0.0) return [sx, sy];
        const syA = sx < 0.0 ? (F.k * sy + F.mF * sx) : (F.k * sy - F.mF * sx);  // <-- keep sx, keep v on its own side
        let tx = sx;
        let ty = syA;
        if (sx < 0.0) {
            const e    = C.ridgeLeadLegOuterSxMm - sx;                           // <-- out from the Front leg's outer face
            const beta = Math.max(0.0, Math.min(1.0, (e - C.ridgeSkirtFollowFromMm) / (C.ridgeSkirtFollowFullMm - C.ridgeSkirtFollowFromMm)));
            if (beta > 0.0) {
                const vx = sx * F.cosD - sy * F.sinD - F.ds * F.cosT;            // <-- where the vent took this point
                const vy = sx * F.sinD + sy * F.cosD - F.ds * F.sinT;
                tx = (1.0 - beta) * sx + beta * vx;
                ty = (1.0 - beta) * syA + beta * vy;
            }
        }
        return [sx + w * (tx - sx), sy + w * (ty - sy)];
    }
    // ------------------------------------------------------------


    // FUNCTION | Measure the Hinge Kerb Leaf in the Canonical Vent Frame (a Down the Slope, h Off the Slope, From the Ridge Datum)
    // ------------------------------------------------------------
    // The leaf turns and slides rigidly with the vent, so at any pitch theta its tip sits at a = aTip + ds and its
    // faces keep their h. Returns null when the bundle has no hinge kerb leaf.
    function Na__DlRoofVent__HingeLeafInVentFrame(R, derivedDoc, derivedAsst) {
        const posed = Na__DlRoofVent__HingeLeafPosed(R, derivedDoc, derivedAsst);
        if (!posed) return null;
        const pts  = posed.pts.map((p) => [p[1], p[2]]);
        const aTip = Math.min.apply(null, pts.map((p) => p[0]));
        const flat = pts.filter((p) => p[0] < aTip + 2.0);                      // <-- the leaf's flat leg at its tip
        return { aTipMm : aTip, hTopMm : Math.max.apply(null, flat.map((p) => p[1])), hBottomMm : Math.min.apply(null, flat.map((p) => p[1])) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Pose the Hinge Kerb Leaf's Points in the Canonical Vent Frame: [x Along the Ridge From Its Station, a, h]
    // ------------------------------------------------------------
    // The first leaf node's pose (T * Rz * Ry * Rx * S); x is measured from the node's own X, its hinge station.
    // Returns null when the bundle has no hinge kerb leaf.
    function Na__DlRoofVent__HingeLeafPosed(R, derivedDoc, derivedAsst) {
        const asset = derivedAsst[Na__DlRoofVent__HINGE_KERB_LEAF];
        const geom  = asset && asset.DetailAsset__Record__Geometry3d;
        const nodes = (derivedDoc.DetailAssembly__Record__Nodes || []).filter((n) => String(n.Node__RefValeId || '').split('__')[0] === Na__DlRoofVent__HINGE_KERB_LEAF);
        if (!geom || !Array.isArray(geom.Geometry__VerticesMm) || !nodes.length) return null;
        const d2r = Math.PI / 180.0;
        const phi = R.canonicalPitchDeg * d2r;
        const O   = R.ridgeDatumPointSuMm;
        const n   = nodes[0];
        const r   = (n.Node__RotationSuDeg || [0, 0, 0]).map((c) => Number(c) * d2r);
        const S   = n.Node__Scale || [1, 1, 1];
        const T   = n.Node__PositionSuMm || [0, 0, 0];
        const cx  = Math.cos(r[0]), sx = Math.sin(r[0]), cy = Math.cos(r[1]), sy = Math.sin(r[1]), cz = Math.cos(r[2]), sz = Math.sin(r[2]);
        const mul = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
        const M   = mul([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], mul([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], [[1, 0, 0], [0, cx, -sx], [0, sx, cx]]));  // <-- T * Rz * Ry * Rx * S
        const pts = geom.Geometry__VerticesMm.map((v) => {
            const l = [Number(v[0]) * S[0], Number(v[1]) * S[1], Number(v[2]) * S[2]];
            const x = M[0][0] * l[0] + M[0][1] * l[1] + M[0][2] * l[2];
            const y = M[1][0] * l[0] + M[1][1] * l[1] + M[1][2] * l[2] + Number(T[1]) - O[1];
            const z = M[2][0] * l[0] + M[2][1] * l[1] + M[2][2] * l[2] + Number(T[2]) - O[2];
            return [x, -y * Math.cos(phi) - z * Math.sin(phi), -y * Math.sin(phi) + z * Math.cos(phi)];
        });
        return { nodes : nodes, geom : geom, pts : pts };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Hinge Kerb Leaf Seen Along the Ridge: Its Section and Its Ends, in the Canonical Vent Frame (DATUM D29 v1.49)
    // ------------------------------------------------------------
    // The capping's hinge-bay cut (D31) measures the leaf as it looks along the ridge, so a host makes the same cut from
    // this outline swept over the leaf's two ends. Returns null when the bundle has no hinge kerb leaf, else
    // { sectionMm, alongMm, problems }: sectionMm the outline of the leaf's end faces, [a, h] pairs, anticlockwise with
    // a to the right and h up, from the tip's underside (least a, then least h), the first point not repeated; alongMm
    // [start, end] along +X from the hinge station; problems, one line for each way the leaf is not that outline swept
    // over those ends (an end face that is not one outline, ends that differ, a point outside, leaves posed unlike).
    function Na__DlRoofVent__HingeLeafSectionInVentFrame(R, derivedDoc, derivedAsst) {
        const posed = Na__DlRoofVent__HingeLeafPosed(R, derivedDoc, derivedAsst);
        if (!posed) return null;
        const pts      = posed.pts;
        const tol      = Na__DlRoofVent__CAD.hingeLeafRecordTolMm;
        const problems = [];
        const x0       = Math.min.apply(null, pts.map((p) => p[0]));
        const x1       = Math.max.apply(null, pts.map((p) => p[0]));
        const keyOf    = (p) => p[1].toFixed(4) + ',' + p[2].toFixed(4);
        const tris     = [];
        (posed.geom.Geometry__Faces || []).forEach((f) => {
            const I = Array.isArray(f && f.Face__Indices) ? f.Face__Indices : [];
            for (let k = 0; k + 2 < I.length; k += 3) tris.push([I[k], I[k + 1], I[k + 2]]);
        });

        // 1. Each end face's outline: the edges used once by the triangles lying in that end's plane, chained (null: not one ring)
        const outlineAt = (xe) => {
            const uses  = new Map();
            const point = new Map();
            tris.filter((t) => t.every((i) => Math.abs(pts[i][0] - xe) <= 1e-4)).forEach((t) => {
                [[0, 1], [1, 2], [2, 0]].forEach((e) => {
                    const p = keyOf(pts[t[e[0]]]);
                    const q = keyOf(pts[t[e[1]]]);
                    if (!point.has(p)) point.set(p, pts[t[e[0]]]);
                    if (!point.has(q)) point.set(q, pts[t[e[1]]]);
                    if (p !== q) uses.set(p < q ? p + '|' + q : q + '|' + p, (uses.get(p < q ? p + '|' + q : q + '|' + p) || 0) + 1);
                });
            });
            const links = new Map();
            uses.forEach((n, k) => {
                if (n !== 1) return;                                            // <-- an inner edge, shared by two triangles
                const pq = k.split('|');
                if (!links.has(pq[0])) links.set(pq[0], []);
                if (!links.has(pq[1])) links.set(pq[1], []);
                links.get(pq[0]).push(pq[1]);
                links.get(pq[1]).push(pq[0]);
            });
            if (!links.size || Array.from(links.values()).some((l) => l.length !== 2)) return null;
            const start = links.keys().next().value;
            const ring  = [start];
            let prev    = null;
            let cur     = start;
            for (;;) {
                const nx = links.get(cur).find((k) => k !== prev);
                if (nx === start || ring.length > links.size) break;
                ring.push(nx);
                prev = cur;
                cur  = nx;
            }
            if (ring.length !== links.size) return null;                        // <-- a hole or a second piece: more than one ring
            return ring.map((k) => [point.get(k)[1], point.get(k)[2]]);
        };
        const ring0 = outlineAt(x0);
        const ring1 = outlineAt(x1);
        if (!ring0 || !ring1) {
            return { sectionMm : ring0 || ring1 || [], alongMm : [x0, x1], problems : ['an end face of the leaf is not one outline'] };
        }
        const setOf = (ring) => ring.map((p) => p[0].toFixed(4) + ',' + p[1].toFixed(4)).sort().join(';');
        if (setOf(ring0) !== setOf(ring1)) problems.push('the leaf\'s two end faces are not the same outline');

        // 2. Anticlockwise with a to the right and h up, starting at the tip's underside
        let area = 0.0;
        ring0.forEach((p, i) => { const q = ring0[(i + 1) % ring0.length]; area += p[0] * q[1] - q[0] * p[1]; });
        const ring = area < 0.0 ? ring0.slice().reverse() : ring0.slice();
        let s = 0;
        ring.forEach((p, i) => { if (p[0] < ring[s][0] - 1e-6 || (Math.abs(p[0] - ring[s][0]) <= 1e-6 && p[1] < ring[s][1])) s = i; });
        const section = ring.slice(s).concat(ring.slice(0, s));

        // 3. Seen along the ridge the whole leaf is that outline: no point of it lies outside, beyond the tolerance
        const inOrOn = (p) => {
            let inside = false;
            let near   = Infinity;
            for (let i = 0, j = section.length - 1; i < section.length; j = i++) {
                const a  = section[i];
                const c  = section[j];
                if ((a[1] > p[1]) !== (c[1] > p[1]) && p[0] < (c[0] - a[0]) * (p[1] - a[1]) / (c[1] - a[1]) + a[0]) inside = !inside;
                const ex = c[0] - a[0];
                const ey = c[1] - a[1];
                const L2 = ex * ex + ey * ey;
                const t  = L2 > 0.0 ? Math.max(0.0, Math.min(1.0, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / L2)) : 0.0;
                near = Math.min(near, Math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ey));
            }
            return inside || near <= tol;
        };
        const outside = pts.filter((p) => !inOrOn([p[1], p[2]]));
        if (outside.length) {
            problems.push(outside.length + ' of the leaf\'s points lie outside its end faces\' outline seen along the ridge, one at x '
                + outside[0][0].toFixed(3) + ', a ' + outside[0][1].toFixed(3) + ', h ' + outside[0][2].toFixed(3));
        }

        // 4. One section serves every station only if every leaf is posed alike apart from its X
        const poseOf = (n) => {
            const T = n.Node__PositionSuMm || [0, 0, 0];
            return [T[1], T[2]].concat(n.Node__RotationSuDeg || [0, 0, 0]).concat(n.Node__Scale || [1, 1, 1]).map((c) => Number(c).toFixed(6)).join(',');
        };
        if (posed.nodes.some((n) => poseOf(n) !== poseOf(posed.nodes[0]))) {
            problems.push('the hinge leaves are not all posed alike apart from their X, so one section cannot serve every station');
        }
        return { sectionMm : section, alongMm : [x0, x1], problems : problems };
    }
    // ------------------------------------------------------------


    // FUNCTION | Compare the Record's Kerb Leaf With This Builder's Own Measure (DATUM D29 v1.47 and v1.49)
    // ------------------------------------------------------------
    // Hosts that never see the leaf's mesh (the Lantern's solve) read the leaf from SetOut__Hinges, so it must stay
    // this builder's measure at the canonical pitch: the envelope (HingeLeafInVentFrame) and, when given, the section
    // and extent (HingeLeafSectionInVentFrame). Returns one line per key that differs by more than
    // C.hingeLeafRecordTolMm, and one per way the leaf has stopped being one section along the ridge: empty when they
    // agree, or when the bundle has no hinge kerb leaf.
    function Na__DlRoofVent__HingeLeafRecordDiffs(R, leaf, section) {
        if (!leaf) return [];
        const H     = R.hinges;
        const tol   = Na__DlRoofVent__CAD.hingeLeafRecordTolMm;
        const off   = (p, q) => !(Math.abs(p - q) <= tol);                     // <-- a NaN counts as a difference
        const lines = [
            ['LeafTipDownSlopeMm',    H.leafTipDownSlopeMm,    leaf.aTipMm],
            ['LeafTopOverDatumMm',    H.leafTopOverDatumMm,    leaf.hTopMm],
            ['LeafBottomOverDatumMm', H.leafBottomOverDatumMm, leaf.hBottomMm]
        ].filter((t) => off(t[1], t[2]))
            .map((t) => 'SetOut__Hinges.' + t[0] + ' is ' + t[1] + ' in the record, ' + t[2].toFixed(4) + ' measured');
        if (!section) return lines;
        section.problems.forEach((p) => lines.push('the kerb leaf is no longer one section along the ridge: ' + p));
        const rec = H.leafSectionMm;
        const got = section.sectionMm;
        if (rec.length !== got.length) {
            lines.push('SetOut__Hinges.LeafSectionMm has ' + rec.length + ' points in the record, ' + got.length + ' measured');
        } else {
            const bad = rec.findIndex((p, i) => off(p[0], got[i][0]) || off(p[1], got[i][1]));
            if (bad >= 0) {
                lines.push('SetOut__Hinges.LeafSectionMm point ' + (bad + 1) + ' is [' + rec[bad].join(', ') + '] in the record, ['
                    + got[bad].map((c) => c.toFixed(4)).join(', ') + '] measured');
            }
        }
        if (off(H.leafAlongMm[0], section.alongMm[0]) || off(H.leafAlongMm[1], section.alongMm[1])) {
            lines.push('SetOut__Hinges.LeafAlongRidgeFromStationMm is [' + H.leafAlongMm.join(', ') + '] in the record, ['
                + section.alongMm.map((c) => c.toFixed(4)).join(', ') + '] measured');
        }
        return lines;
    }
    // ------------------------------------------------------------


    // FUNCTION | Dress the Hinge-Bay Lead Over the Kerb Leaf: Wrap a Bend Map With a Lift Off the Slope (null: Not Needed)
    // ------------------------------------------------------------
    function Na__DlRoofVent__HingeLeadDressOver(F, leaf, bend, ring, clearMm) {
        if (!leaf || !Array.isArray(ring)) return null;
        const C     = Na__DlRoofVent__CAD;
        const toA   = (p) => -p[0] * F.cosT - p[1] * F.sinT;                     // <-- down the new slope from the ridge datum
        const toH   = (p) => -p[0] * F.sinT + p[1] * F.cosT;                     // <-- off the new slope
        const aEnd  = leaf.aTipMm + F.ds - clearMm;                             // <-- the lead may come this far down the slope (SetOut__Hinges.LeafClearMm)
        const bent  = ring.map((pt) => bend(Number(pt[0]), Number(pt[1])));
        const over  = bent.filter((p) => toH(p) < leaf.hTopMm + clearMm && toA(p) > aEnd);
        if (!over.length) return null;                                          // <-- the lead stops short of the leaf: as drawn
        const hLead = Math.min.apply(null, over.map(toH));
        const lift  = leaf.hTopMm + clearMm - hLead;
        const hFull = leaf.hTopMm + 2.0;
        const ease  = (x) => { const c = Math.max(0.0, Math.min(1.0, x)); return c * c * (3.0 - 2.0 * c); };
        const map   = (a, b) => {
            const p = bend(a, b);
            const s = ease((toA(p) - (aEnd - C.hingeLeafLeadRampMm)) / C.hingeLeafLeadRampMm);
            const w = 1.0 - ease((toH(p) - hFull) / C.hingeLeafLeadFadeMm);
            const L = lift * s * w;
            return [p[0] - L * F.sinT, p[1] + L * F.cosT];
        };
        return { pos : map, field : map, liftMm : lift };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Split the Long Edges of a One-Region Profile so a Curved Map Can Bend Them (Ring, Triangles, Edges, Paths)
    // ------------------------------------------------------------
    // A point put on a ring edge splits the one triangle on that edge into two, so the triangulation stays exact.
    // Only edges whose ends both pass takeEdge(p, q) are split, into pieces no longer than stepMm.
    // A ring-only region (no vertices, no triangles: the sweep triangulates its ring, as it does the Rev 04 stand-ins
    // EnsureRev04RidgeFlashingAssets makes when a host leaves the real part out, the Lantern's ?exclude=) has only its
    // ring and edges split (08-Dec-2026: the Lantern built no vent below 21 degrees without this).
    function Na__DlRoofVent__SplitLongProfileEdges(baseDoc, takeEdge, stepMm) {
        const doc  = JSON.parse(JSON.stringify(baseDoc));
        const prof = doc.DetailAsset__Record__Profile2d;
        const regs = prof && prof.Profile__Regions;
        const reg  = Array.isArray(regs) && regs.length === 1 ? regs[0] : null;
        const ring = reg && reg.Region__OuterRingMm;
        const vtx  = reg && reg.Region__VerticesMm;
        const tri  = reg && reg.Region__Triangles;
        const same = (a, b) => Math.abs(Number(a[0]) - Number(b[0])) < 1e-9 && Math.abs(Number(a[1]) - Number(b[1])) < 1e-9;
        const holes    = reg && Array.isArray(reg.Region__HoleRingsMm) && reg.Region__HoleRingsMm.length > 0;
        const ringOnly = Array.isArray(ring) && ring.length >= 3 && vtx == null && tri == null;
        const plain    = Array.isArray(ring) && Array.isArray(vtx) && Array.isArray(tri) && vtx.length === ring.length
            && ring.every((p, i) => same(p, vtx[i])) && tri.every((v) => Number.isInteger(v));
        if (holes || (!plain && !ringOnly)) {
            throw new Error('RoofVentBuilder: ' + doc.DetailAsset__Record__Identity.Identity__ValeId + ' is not one plain region (ring = vertices, flat triangles, no holes; or a ring alone), so its edges cannot be split');
        }
        const R4    = Na__DlRoofVent__Round4;
        const out   = [];
        const added = [];                                                       // <-- [old i, old j, [new ids]]
        for (let i = 0; i < ring.length; i++) {
            const p = ring[i];
            const q = ring[(i + 1) % ring.length];
            out.push([Number(p[0]), Number(p[1])]);
            const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
            if (!takeEdge(p, q) || len <= stepMm) continue;
            const k   = Math.ceil(len / stepMm);
            const ids = [];
            for (let s = 1; s < k; s++) ids.push(ring.length + added.reduce((acc, e) => acc + e[2].length, 0) + ids.length);
            added.push([i, (i + 1) % ring.length, ids, p, q, k]);
        }
        if (!added.length) return doc;
        // Vertices: the old ones keep their indices, the new ones follow; the ring takes them in order
        const verts   = ring.map((p) => [Number(p[0]), Number(p[1])]);
        const newRing = [];
        const byEdge  = new Map(added.map((e) => [e[0], e]));
        for (let i = 0; i < ring.length; i++) {
            newRing.push(verts[i]);
            const e = byEdge.get(i);
            if (!e) continue;
            for (let s = 1; s < e[5]; s++) {
                const f  = s / e[5];
                const pt = [R4(e[3][0] + f * (e[4][0] - e[3][0])), R4(e[3][1] + f * (e[4][1] - e[3][1]))];
                verts[e[2][s - 1]] = pt;
                newRing.push(pt);
            }
        }
        // Triangles: the one triangle on each split edge becomes a fan from its third corner (none for a ring alone)
        let tris = [];
        if (plain) for (let k = 0; k < tri.length; k += 3) tris.push([tri[k], tri[k + 1], tri[k + 2]]);
        if (plain) added.forEach((e) => {
            const a = e[0];
            const b = e[1];
            let hit = -1;
            let fwd = true;
            let c   = -1;
            tris.forEach((tr, ti) => {
                for (let r = 0; r < 3; r++) {
                    if (tr[r] === a && tr[(r + 1) % 3] === b) { hit = ti; fwd = true; c = tr[(r + 2) % 3]; }
                    else if (tr[r] === b && tr[(r + 1) % 3] === a) { hit = ti; fwd = false; c = tr[(r + 2) % 3]; }
                }
            });
            if (hit < 0) throw new Error('RoofVentBuilder: no triangle on the profile edge ' + a + '-' + b + ', so it cannot be split');
            const chain = [a].concat(e[2], [b]);
            const fan   = [];
            for (let s = 0; s + 1 < chain.length; s++) fan.push(fwd ? [chain[s], chain[s + 1], c] : [chain[s + 1], chain[s], c]);
            tris = tris.slice(0, hit).concat(fan, tris.slice(hit + 1));
        });
        reg.Region__OuterRingMm = newRing.map((p) => p.slice());
        if (plain) {
            reg.Region__VerticesMm = verts.map((p) => p.slice());
            reg.Region__Triangles  = [].concat.apply([], tris);
        }
        // Shown edges and plan lines on a split edge are split the same way
        const piecesOf = (p0, p1) => {
            const e = added.find((x) => (same(x[3], p0) && same(x[4], p1)) || (same(x[3], p1) && same(x[4], p0)));
            if (!e) return null;
            const pts = [p0.slice()];
            const rev = !same(e[3], p0);
            const mid = e[2].map((id) => verts[id]);
            (rev ? mid.slice().reverse() : mid).forEach((m) => pts.push(m.slice()));
            pts.push(p1.slice());
            return pts;
        };
        if (Array.isArray(prof.Profile__PerimeterEdges)) {
            const edges = [];
            prof.Profile__PerimeterEdges.forEach((ed) => {
                const pts = ed && Array.isArray(ed.Edge__StartMm) && Array.isArray(ed.Edge__EndMm) ? piecesOf(ed.Edge__StartMm, ed.Edge__EndMm) : null;
                if (!pts) { edges.push(ed); return; }
                for (let s = 0; s + 1 < pts.length; s++) edges.push(Object.assign({}, ed, { Edge__StartMm : pts[s], Edge__EndMm : pts[s + 1] }));
            });
            prof.Profile__PerimeterEdges = edges;
        }
        if (Array.isArray(prof.LanternCompat__Plan2dPaths)) {
            const paths = [];
            prof.LanternCompat__Plan2dPaths.forEach((path) => {
                const s0 = path && path.Start_mm;
                const e0 = path && path.End_mm;
                const pts = path && path.PathType === 'Line' && s0 && e0 ? piecesOf([s0.X, s0.Y], [e0.X, e0.Y]) : null;
                if (!pts) { paths.push(path); return; }
                for (let s = 0; s + 1 < pts.length; s++) {
                    paths.push(Object.assign({}, path, { Start_mm : { X : pts[s][0], Y : pts[s][1] }, End_mm : { X : pts[s + 1][0], Y : pts[s + 1][1] } }));
                }
            });
            prof.LanternCompat__Plan2dPaths = paths;
        }
        return doc;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Plumb-Face Map of a Head Profile (44_2005, 44_2009): u_plumb(canonical, v) -> u_plumb(theta, v)
    // ------------------------------------------------------------
    function Na__DlRoofVent__BuildPlumbProfileMap(F, R, profileDoc, cClearMm, valeId) {
        const prof  = profileDoc && profileDoc.DetailAsset__Record__Profile2d;
        const ring  = prof && prof.Profile__Regions && prof.Profile__Regions[0] && prof.Profile__Regions[0].Region__OuterRingMm;
        if (!Array.isArray(ring)) throw new Error('RoofVentBuilder: ' + valeId + ' has no profile ring to keep plumb');
        const dWeb  = Na__DlRoofVent__CAD.ridgeCoreWebHalfWidthMm;
        const uAt   = (deg, v) => {
            const th = (deg * Math.PI) / 180.0;
            return (R.ridgeDTimberMm - (dWeb + cClearMm)) / Math.cos(th) + (R.ridgeSoffitDepthMm + v) * Math.tan(th);
        };
        const onFace = (u, v) => Math.abs(u - uAt(R.canonicalPitchDeg, v)) < 0.002;
        let uA     = -Infinity;
        let nPlumb = 0;
        ring.forEach((pt) => {
            if (onFace(Number(pt[0]), Number(pt[1]))) nPlumb++;
            else uA = Math.max(uA, Number(pt[0]));
        });
        if (nPlumb < 2 || !Number.isFinite(uA)) {
            throw new Error('RoofVentBuilder: ' + valeId + ' has no plumb face on the ridge core web at u_plumb(' + R.canonicalPitchDeg + ', v)');
        }
        // A linear field from the last non-plumb vertex (unchanged) to the plumb face (moved), for the normals
        const field = (u, v) => {
            const u0 = uAt(R.canonicalPitchDeg, v);
            const s  = Math.max(0.0, (u - uA) / (u0 - uA));
            return [u + s * (uAt(F.pitchDeg, v) - u0), v];
        };
        const pos = (u, v) => (onFace(u, v) ? [uAt(F.pitchDeg, v), v] : field(u, v));
        return { pos : pos, field : field };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Carry a Normal Through a Plane Map: n' = J^-T n (Numeric Jacobian)
    // ------------------------------------------------------------
    function Na__DlRoofVent__MapNormal2d(field, a, b, na, nb) {
        const h  = 1e-4;
        const pa = field(a + h, b);
        const ma = field(a - h, b);
        const pb = field(a, b + h);
        const mb = field(a, b - h);
        const j00 = (pa[0] - ma[0]) / (2.0 * h);
        const j10 = (pa[1] - ma[1]) / (2.0 * h);
        const j01 = (pb[0] - mb[0]) / (2.0 * h);
        const j11 = (pb[1] - mb[1]) / (2.0 * h);
        const det = j00 * j11 - j01 * j10;
        if (Math.abs(det) < 1e-12) return [na, nb];
        return [(j11 * na - j10 * nb) / det, (-j01 * na + j00 * nb) / det];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Re-shape an Inline Mesh by a Map of Two of Its Axes (Vertices, Normals, Edges)
    // ------------------------------------------------------------
    function Na__DlRoofVent__MapMesh3d(geom, ia, ib, map) {
        if (!geom || !Array.isArray(geom.Geometry__VerticesMm)) return;
        const R4 = Na__DlRoofVent__Round4;
        const verts = geom.Geometry__VerticesMm;
        const norms = Array.isArray(geom.Geometry__Normals) ? geom.Geometry__Normals : [];
        for (let i = 0; i < verts.length; i++) {
            const v  = verts[i];
            const a  = Number(v[ia]);
            const b  = Number(v[ib]);
            const n  = norms[i];
            if (Array.isArray(n) && (Math.abs(Number(n[ia])) > 1e-12 || Math.abs(Number(n[ib])) > 1e-12)) {
                const m2  = Na__DlRoofVent__MapNormal2d(map.field, a, b, Number(n[ia]), Number(n[ib]));
                const out = n.map(Number);
                out[ia] = m2[0];
                out[ib] = m2[1];
                const len = Math.hypot(out[0], out[1], out[2]) || 1.0;
                norms[i]  = out.map((c) => Na__DlRoofVent__Round6(c / len));
            }
            const p = map.pos(a, b);
            v[ia] = R4(p[0]);
            v[ib] = R4(p[1]);
        }
        (geom.Geometry__Edges || []).forEach((ed) => {
            ['Edge__StartMm', 'Edge__EndMm'].forEach((key) => {
                const pt = ed && ed[key];
                if (!Array.isArray(pt)) return;
                const p = map.pos(Number(pt[ia]), Number(pt[ib]));
                pt[ia] = R4(p[0]);
                pt[ib] = R4(p[1]);
            });
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Redraw an Asset's 2D Views From Its Displayed Mesh Edges, and Its Bounds From Its Vertices
    // ------------------------------------------------------------
    function Na__DlRoofVent__RedrawViewsAndBounds(doc) {
        const geom  = doc.DetailAsset__Record__Geometry3d;
        const verts = (geom && Array.isArray(geom.Geometry__VerticesMm)) ? geom.Geometry__VerticesMm : [];
        const R3    = Na__DlRoofVent__Round3;
        if (verts.length > 0) {
            const lo = [Infinity, Infinity, Infinity];
            const hi = [-Infinity, -Infinity, -Infinity];
            verts.forEach((v) => { for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], Number(v[a])); hi[a] = Math.max(hi[a], Number(v[a])); } });
            const ob = doc.DetailAsset__Record__OriginAndBounds;
            if (ob && Array.isArray(ob.Bounds__MinMm)) {
                ob.Bounds__MinMm = lo.map(R3);
                ob.Bounds__MaxMm = hi.map(R3);
            }
        }
        const views = doc.DetailAsset__Record__Views2d;
        if (!views || !geom) return;
        const edges = (geom.Geometry__Edges || []).filter((e) => e && e.Edge__IsDisplayed !== false && e.Edge__IsHidden !== true);
        const AX    = { X : 0, Y : 1, Z : 2 };
        Object.keys(views).forEach((key) => {
            const view = views[key];
            const m    = /Screen X = ([+-])([XYZ])[\s\S]*Screen Y = ([+-])([XYZ])/.exec(String((view && view.View__AxesNote) || ''));
            if (!m) throw new Error('RoofVentBuilder: cannot read the axes of view ' + key + ' to redraw it at the new pitch');
            const sx = m[1] === '-' ? -1.0 : 1.0;
            const ix = AX[m[2]];
            const sy = m[3] === '-' ? -1.0 : 1.0;
            const iy = AX[m[4]];
            const seen = new Set();
            const segs = [];
            const lo   = [Infinity, Infinity];
            const hi   = [-Infinity, -Infinity];
            edges.forEach((e) => {
                const p = [R3(sx * Number(e.Edge__StartMm[ix])), R3(sy * Number(e.Edge__StartMm[iy]))];
                const q = [R3(sx * Number(e.Edge__EndMm[ix])), R3(sy * Number(e.Edge__EndMm[iy]))];
                if (p[0] === q[0] && p[1] === q[1]) return;                        // <-- an edge seen end-on
                const k1 = p.join(',') + '|' + q.join(',');
                const k2 = q.join(',') + '|' + p.join(',');
                if (seen.has(k1) || seen.has(k2)) return;
                seen.add(k1);
                segs.push([p, q]);
                [p, q].forEach((pt) => { lo[0] = Math.min(lo[0], pt[0]); lo[1] = Math.min(lo[1], pt[1]); hi[0] = Math.max(hi[0], pt[0]); hi[1] = Math.max(hi[1], pt[1]); });
            });
            view.View__SegmentsMm = segs;
            view.View__ArcsMm     = [];
            if (segs.length > 0) {
                view.View__BoundsMinMm = lo;
                view.View__BoundsMaxMm = hi;
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Re-shape a Profile2d Asset by a Map of Its (u, v) Plane: Rings, Edges, Paths, Mesh Stub, Views
    // ------------------------------------------------------------
    function Na__DlRoofVent__DeriveProfileByMap(baseDoc, map, note) {
        const cloned = JSON.parse(JSON.stringify(baseDoc));
        const prof   = cloned.DetailAsset__Record__Profile2d;
        const R3     = Na__DlRoofVent__Round3;
        const R4     = Na__DlRoofVent__Round4;
        const mapPt  = (pt) => { if (!Array.isArray(pt)) return; const p = map.pos(Number(pt[0]), Number(pt[1])); pt[0] = R4(p[0]); pt[1] = R4(p[1]); };
        const mapXY  = (o) => { if (!o || !Number.isFinite(o.X)) return; const p = map.pos(Number(o.X), Number(o.Y)); o.X = R4(p[0]); o.Y = R4(p[1]); };
        const shoe   = (ring) => {
            let a2 = 0.0;
            for (let i = 0; i < ring.length; i++) {
                const p = ring[i];
                const q = ring[(i + 1) % ring.length];
                a2 += p[0] * q[1] - q[0] * p[1];
            }
            return Math.abs(a2) * 0.5;
        };
        const lo = [Infinity, Infinity];
        const hi = [-Infinity, -Infinity];
        (prof.Profile__Regions || []).forEach((reg) => {
            const rings = [reg.Region__OuterRingMm, reg.Region__VerticesMm].concat(Array.isArray(reg.Region__HoleRingsMm) ? reg.Region__HoleRingsMm : []);
            rings.forEach((ring) => { if (Array.isArray(ring)) ring.forEach(mapPt); });
            if (Array.isArray(reg.Region__OuterRingMm)) {
                reg.Region__OuterRingMm.forEach((pt) => { lo[0] = Math.min(lo[0], pt[0]); lo[1] = Math.min(lo[1], pt[1]); hi[0] = Math.max(hi[0], pt[0]); hi[1] = Math.max(hi[1], pt[1]); });
                if (Number.isFinite(reg.Region__AreaSqMm)) {
                    let area = shoe(reg.Region__OuterRingMm);
                    (Array.isArray(reg.Region__HoleRingsMm) ? reg.Region__HoleRingsMm : []).forEach((h) => { if (Array.isArray(h)) area -= shoe(h); });
                    reg.Region__AreaSqMm = R3(area);
                }
            }
        });
        (prof.Profile__PerimeterEdges || []).forEach((ed) => { if (ed) { mapPt(ed.Edge__StartMm); mapPt(ed.Edge__EndMm); } });
        const mapPaths = (paths) => (Array.isArray(paths) ? paths : []).forEach((path) => {
            if (path && path.PathType && path.PathType !== 'Line') {
                throw new Error('RoofVentBuilder: a ' + path.PathType + ' path cannot be re-shaped for the roof pitch; only lines');
            }
            ['Start_mm', 'End_mm', 'Mid_mm', 'Centre_mm'].forEach((k) => mapXY(path && path[k]));
        });
        mapPaths(prof.LanternCompat__Plan2dPaths);
        if (prof.Profile__BoundsMm && Number.isFinite(lo[0])) {
            prof.Profile__BoundsMm.MinMm = [R3(lo[0]), R3(lo[1])];
            prof.Profile__BoundsMm.MaxMm = [R3(hi[0]), R3(hi[1])];
            if (Number.isFinite(prof.Profile__BoundsMm.WidthAcrossMm))  prof.Profile__BoundsMm.WidthAcrossMm  = R3(hi[0] - lo[0]);
            if (Number.isFinite(prof.Profile__BoundsMm.DepthOutwardMm)) prof.Profile__BoundsMm.DepthOutwardMm = R3(hi[1] - lo[1]);
        }
        const top = cloned.Na__Asset__Plan2D__Top;
        if (top) {
            mapPaths(top.Na__Geometry__Paths);
            const bb = top.Na__Geometry__BoundingBox;
            if (bb && Number.isFinite(lo[0])) {
                bb.Na__Geometry__MinX_mm   = R3(lo[0]);
                bb.Na__Geometry__MaxX_mm   = R3(hi[0]);
                bb.Na__Geometry__MinY_mm   = R3(lo[1]);
                bb.Na__Geometry__MaxY_mm   = R3(hi[1]);
                bb.Na__Geometry__Width_mm  = R3(hi[0] - lo[0]);
                bb.Na__Geometry__Height_mm = R3(hi[1] - lo[1]);
            }
        }
        Na__DlRoofVent__MapMesh3d(cloned.DetailAsset__Record__Geometry3d, 0, 1, map);
        Na__DlRoofVent__RedrawViewsAndBounds(cloned);
        const spec = cloned.DetailAsset__Record__Specification;
        if (spec && Number.isFinite(lo[0])) {
            if (Number.isFinite(spec.Spec__WidthMm)) spec.Spec__WidthMm = Math.round((hi[0] - lo[0]) * 100) / 100;
            if (Number.isFinite(spec.Spec__DepthMm)) spec.Spec__DepthMm = Math.round((hi[1] - lo[1]) * 100) / 100;
            if (typeof spec.Spec__SectionProfileMm === 'string' && Number.isFinite(spec.Spec__WidthMm) && Number.isFinite(spec.Spec__DepthMm)) {
                spec.Spec__SectionProfileMm = spec.Spec__WidthMm.toFixed(1) + ' x ' + spec.Spec__DepthMm.toFixed(1);
            }
            spec.Spec__GeometryNote = String(spec.Spec__GeometryNote || '') + ' ' + note;
        }
        return cloned;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Re-shape an Inline Mesh Asset (the 44_1006 Saddle) by a Map of Its (y, z) Plane
    // ------------------------------------------------------------
    function Na__DlRoofVent__DeriveMeshByMap(baseDoc, map, note) {
        const cloned = JSON.parse(JSON.stringify(baseDoc));
        const geom   = cloned.DetailAsset__Record__Geometry3d;
        if (!geom || !Array.isArray(geom.Geometry__VerticesMm)) {
            throw new Error('RoofVentBuilder: ' + ((cloned.DetailAsset__Record__Identity || {}).Identity__ValeId || 'a ridge part') + ' has no inline mesh to bend to the roof pitch');
        }
        Na__DlRoofVent__MapMesh3d(geom, 1, 2, map);
        Na__DlRoofVent__RedrawViewsAndBounds(cloned);
        const spec = cloned.DetailAsset__Record__Specification;
        if (spec) spec.Spec__GeometryNote = String(spec.Spec__GeometryNote || '') + ' ' + note;
        return cloned;
    }
    // ------------------------------------------------------------


    // FUNCTION | Re-pitch a Built Canonical Vent Bundle to theta (Nodes, Sweeps, Kinematics, Derived Ridge Parts)
    // ------------------------------------------------------------
    function Na__DlRoofVent__RepitchBundle(derivedDoc, derivedAsst, R, pitchDeg, assemblyDoc) {
        const C    = Na__DlRoofVent__CAD;
        const F    = Na__DlRoofVent__BuildPitchFrame(R, pitchDeg, assemblyDoc);
        const note = 'Re-shaped by the roof vent builder for a ' + pitchDeg + '-degree roof pitch (PitchDeg).';
        const isV3 = (v) => Array.isArray(v) && v.length === 3 && v.every((c) => Number.isFinite(Number(c)));

        // 1. Derived ridge and head assets
        const swap = new Map();
        const derive = (baseId, build) => {
            if (!derivedAsst[baseId]) return;
            const id = baseId + F.suffix;
            derivedAsst[id] = build(derivedAsst[baseId]);
            swap.set(baseId, id);
        };
        const bendWith = (band) => (doc) => {
            const map = {
                pos   : (a, b) => Na__DlRoofVent__RidgeBendPoint(F, band, a, b),
                field : (a, b) => Na__DlRoofVent__RidgeBendPoint(F, band, a, b)
            };
            return doc.DetailAsset__Record__Profile2d
                ? Na__DlRoofVent__DeriveProfileByMap(doc, map, note)
                : Na__DlRoofVent__DeriveMeshByMap(doc, map, note);
        };
        const leaf = Na__DlRoofVent__HingeLeafInVentFrame(R, derivedDoc, derivedAsst);
        Na__DlRoofVent__RIDGE_LEAD_IDS.forEach((id) => derive(id, (doc) => {
            const prof    = doc.DetailAsset__Record__Profile2d;
            const ring    = prof && prof.Profile__Regions && prof.Profile__Regions[0] && prof.Profile__Regions[0].Region__OuterRingMm;
            const bend    = (a, b) => Na__DlRoofVent__RidgeBendPoint(F, C.ridgeLeadBendBandMm, a, b);
            const dressed = id === Na__DlRoofVent__HINGE_BAY_LEAD ? Na__DlRoofVent__HingeLeadDressOver(F, leaf, bend, ring, R.hinges.leafClearMm) : null;
            if (!dressed) return bendWith(C.ridgeLeadBendBandMm)(doc);
            const legSx   = C.ridgeLeadLegOuterSxMm - 0.5;                       // <-- split the skirt's long edges only, 1 mm pieces
            const split   = Na__DlRoofVent__SplitLongProfileEdges(doc, (p, q) => Number(p[0]) < legSx && Number(q[0]) < legSx, 1.0);
            return Na__DlRoofVent__DeriveProfileByMap(split, dressed, note + ' Dressed ' + Na__DlRoofVent__Round3(dressed.liftMm) + ' mm up over the hinge kerb leaf (30_2071).');
        }));
        Na__DlRoofVent__RIDGE_BLOCK_IDS.forEach((id) => derive(id, bendWith(C.ridgeBlockBendBandMm)));
        [['44_2005', C.headPlyRidgeClearMm], ['44_2009', C.headApronRidgeClearMm]].forEach((pair) => {
            derive(pair[0], (doc) => Na__DlRoofVent__DeriveProfileByMap(doc, Na__DlRoofVent__BuildPlumbProfileMap(F, R, doc, pair[1], pair[0]), note));
        });
        const ridgeIds = new Set([].concat(Na__DlRoofVent__RIDGE_FIXED_IDS, Na__DlRoofVent__RIDGE_LEAD_IDS, Na__DlRoofVent__RIDGE_BLOCK_IDS));

        // 2. Nodes: the ridge stays (its bending parts take their derived ids); everything else moves with the vent
        const mapPlane = (pl) => {
            if (!pl || !isV3(pl.PointSuMm) || !isV3(pl.NormalSuVector)) return;
            const n = pl.NormalSuVector.map(Number);
            if (Math.abs(n[0]) < 1e-9 && Math.abs(n[2]) < 1e-9 && Math.abs(n[1]) > 1e-9) return;   // <-- the ridge timber's plumb face stays
            pl.PointSuMm      = Na__DlRoofVent__PitchMapPoint(F, pl.PointSuMm);
            pl.NormalSuVector = Na__DlRoofVent__PitchMapVector(F, n).map(Na__DlRoofVent__Round6);
        };
        const nodes = Array.isArray(derivedDoc.DetailAssembly__Record__Nodes) ? derivedDoc.DetailAssembly__Record__Nodes : [];
        const ridgeUids = new Set();
        for (let i = 0; i < nodes.length; i++) {
            const n    = nodes[i];
            const ref  = String(n.Node__RefValeId || '');
            const base = ref.split('__')[0];
            if (swap.has(ref)) n.Node__RefValeId = swap.get(ref);
            if (ref && ridgeIds.has(base)) {
                ridgeUids.add(n.Node__Uid);
                const sw = n.Node__Sweep;
                if (sw && Na__DlRoofVent__RIDGE_FIXED_IDS.indexOf(base) < 0) {
                    const s0 = sw.Sweep__StartSuMm;
                    const s1 = sw.Sweep__EndSuMm;
                    const up = sw.Sweep__UpSuVector || [0, 0, 1];
                    const off = sw.Sweep__DatumOffsetMm || [0, 0];
                    const onRidge = Math.abs(s0[1] - F.ridge[1]) < 1e-3 && Math.abs(s0[2] - F.ridge[2]) < 1e-3
                        && Math.abs(s1[1] - F.ridge[1]) < 1e-3 && Math.abs(s1[2] - F.ridge[2]) < 1e-3 && s1[0] > s0[0];
                    if (!onRidge || Math.abs(up[2] - 1.0) > 1e-9 || Math.abs(off[0]) > 1e-9 || Math.abs(off[1]) > 1e-9 || sw.Sweep__FlipAcrossX) {
                        throw new Error('RoofVentBuilder: ' + n.Node__Uid + ' (' + ref + ') is not swept along +X on the ridge datum line, so its profile cannot bend to the roof pitch');
                    }
                }
                continue;
            }
            const sw = n.Node__Sweep;
            if (sw) {
                // An end drawn on a plumb (ridge timber) plane stays on that plane: re-seat it along the turned member
                const onPlumb = (pt, pl) => (pl && isV3(pl.NormalSuVector) && isV3(pt)
                    && Math.abs(Number(pl.NormalSuVector[0])) < 1e-9 && Math.abs(Number(pl.NormalSuVector[2])) < 1e-9
                    && Math.abs(Number(pt[1]) - Number(pl.PointSuMm[1])) < 1e-3) ? Number(pl.PointSuMm[1]) : null;
                const seatStartY = onPlumb(sw.Sweep__StartSuMm, sw.Sweep__StartCutPlane);
                const seatEndY   = onPlumb(sw.Sweep__EndSuMm, sw.Sweep__EndCutPlane);
                Object.keys(sw).forEach((key) => {
                    const v = sw[key];
                    if (isV3(v) && /SuMm$/.test(key))     sw[key] = Na__DlRoofVent__PitchMapPoint(F, v);
                    else if (isV3(v) && /SuVector$/.test(key)) sw[key] = Na__DlRoofVent__PitchMapVector(F, v).map(Na__DlRoofVent__Round6);
                    else if (v && typeof v === 'object' && !Array.isArray(v)) mapPlane(v);
                });
                const a0 = sw.Sweep__StartSuMm;
                const a1 = sw.Sweep__EndSuMm;
                const dy = a1[1] - a0[1];
                if (Math.abs(dy) > 1e-6 && (seatStartY !== null || seatEndY !== null)) {
                    const at = (y) => {
                        const k = (y - a0[1]) / dy;
                        return [Na__DlRoofVent__Round4(a0[0] + k * (a1[0] - a0[0])), Na__DlRoofVent__Round4(y), Na__DlRoofVent__Round4(a0[2] + k * (a1[2] - a0[2]))];
                    };
                    const s1 = seatStartY !== null ? at(seatStartY) : a0;
                    const e1 = seatEndY !== null ? at(seatEndY) : a1;
                    sw.Sweep__StartSuMm = s1;
                    sw.Sweep__EndSuMm   = e1;
                }
                if (Na__DlRoofVent__TENON_SEAT_IDS.includes(base)) {
                    // Seat-cut level: under the core flange at the ridge end, on the timber shoulder at the bar end
                    if (sw.Sweep__StartClampPlane || sw.Sweep__EndClampPlane) {
                        throw new Error('RoofVentBuilder: ' + n.Node__Uid + ' (' + ref + ') already has a clamp plane, so it cannot take the ridge seat cuts');
                    }
                    const startNearer = Math.abs(sw.Sweep__StartSuMm[1] - F.ridge[1]) < Math.abs(sw.Sweep__EndSuMm[1] - F.ridge[1]);
                    const level = (dz, x) => ({ PointSuMm : [x, F.ridge[1], Na__DlRoofVent__Round4(F.ridge[2] + dz)], NormalSuVector : [0, 0, 1] });
                    const top   = level(C.ridgeCoreFlangeUndersideMm - C.tenonSeatClearMm, sw.Sweep__StartSuMm[0]);
                    const seat  = level(C.ridgeTimberShoulderTopMm + C.tenonSeatClearMm, sw.Sweep__StartSuMm[0]);
                    sw.Sweep__StartClampPlane = startNearer ? top : seat;
                    sw.Sweep__EndClampPlane   = startNearer ? seat : top;
                }
                continue;
            }
            if (!ref) continue;                                                  // <-- groups do not move
            if (isV3(n.Node__PositionSuMm)) n.Node__PositionSuMm = Na__DlRoofVent__PitchMapPoint(F, n.Node__PositionSuMm);
            if (isV3(n.Node__RotationSuDeg)) n.Node__RotationSuDeg = Na__DlRoofVent__PitchMapRotation(F, n.Node__RotationSuDeg);
        }

        // 3. Kinematics: hinge pivot and axis; opener pivots and vectors (pin offsets local to their node stay)
        const kin = derivedDoc.DetailAssembly__Record__Kinematics || {};
        (Array.isArray(kin.Kinematics__Joints) ? kin.Kinematics__Joints : []).forEach((j) => {
            if (isV3(j.Joint__PivotPointSuMm)) j.Joint__PivotPointSuMm = Na__DlRoofVent__PitchMapPoint(F, j.Joint__PivotPointSuMm);
            if (isV3(j.Joint__AxisSuVector))   j.Joint__AxisSuVector   = Na__DlRoofVent__PitchMapVector(F, j.Joint__AxisSuVector);
        });
        (Array.isArray(kin.Kinematics__Mechanisms) ? kin.Kinematics__Mechanisms : []).forEach((m) => {
            Object.keys(m).forEach((key) => {
                const v = m[key];
                if (!isV3(v) || /LocalSuMm$/.test(key)) return;
                if (/SuMm$/.test(key))          m[key] = Na__DlRoofVent__PitchMapPoint(F, v);
                else if (/SuVector$/.test(key)) m[key] = Na__DlRoofVent__PitchMapVector(F, v);
            });
        });

        // 4. Callout anchors move with their part (a ridge part's anchor stays)
        (Array.isArray(derivedDoc.DetailAssembly__Record__Callouts) ? derivedDoc.DetailAssembly__Record__Callouts : []).forEach((cal) => {
            if (cal && isV3(cal.Callout__AnchorSuMm) && !ridgeUids.has(cal.Callout__TargetNodeUid)) {
                cal.Callout__AnchorSuMm = Na__DlRoofVent__PitchMapPoint(F, cal.Callout__AnchorSuMm);
            }
        });
        return F;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Sash Seat Over the Host Glass (DATUM D30) and the Capping's Hinge Bays (DATUM D31)
// -----------------------------------------------------------------------------
// - D30: the shut sash is turned about its own hinge axis (the joint's -X axis through its pivot: the opening sense)
//   just enough that its lowest point over the host glass clears the glass top by SetOut__SashGlassClearMm. The glass
//   is the record's own (SetOut__HostGlassTopMm) or the host's (HostGlassTopMm in the DetailParams). The kerb and the
//   hinge axis stay; every node of the sash group turns, and the opener is aimed at the seated clevis. No turn into
//   the eaves (no glass below the vent), and none when the sash already clears.
// - D31: where the hinge kerb leaf would come within SetOut__Hinges.LeafClearMm of the ridge capping 47_2201 (low
//   pitches), the capping gets a hinge bay at each hinge: a piece station +/- (LeafLengthMm / 2 + LeafClearMm) long
//   whose roll on the leaf's side is cut away level, at the lowest height that clears the leaf by LeafClearMm.
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Uids of a Node and Every Node Under It
    // ------------------------------------------------------------
    function Na__DlRoofVent__SubtreeUids(nodes, rootUid) {
        const out = new Set([rootUid]);
        let grew  = true;
        while (grew) {
            grew = false;
            for (let i = 0; i < nodes.length; i++) {
                const n = nodes[i];
                if (n && n.Node__ParentUid && out.has(n.Node__ParentUid) && !out.has(n.Node__Uid)) {
                    out.add(n.Node__Uid);
                    grew = true;
                }
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Profile Sweep's Frame, as Na__DetailLibrary__ProfileSweep__ Builds It
    // ------------------------------------------------------------
    // Profile (u, v) sits at Start + (u + DatumOffset[0]) Across + (v + DatumOffset[1]) Outward, with
    // Across = norm(Up x Along) (negated when FlipAcrossX) and Outward = norm(Along x Across0). null for a sweep that
    // runs along its own up vector (the sweep then picks another up; no part here does).
    function Na__DlRoofVent__SweepFrame(sw) {
        const s0 = sw.Sweep__StartSuMm.map(Number);
        const s1 = sw.Sweep__EndSuMm.map(Number);
        const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const norm  = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
        const along = norm([s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]]);
        const up    = norm(Array.isArray(sw.Sweep__UpSuVector) ? sw.Sweep__UpSuVector.map(Number) : [0, 0, 1]) || [0, 0, 1];
        if (!along || Math.abs(along[0] * up[0] + along[1] * up[1] + along[2] * up[2]) > 0.98) return null;
        const a0  = norm(cross(up, along));
        const out = norm(cross(along, a0));
        const off = Array.isArray(sw.Sweep__DatumOffsetMm)
            ? [Number(sw.Sweep__DatumOffsetMm[0]) || 0.0, Number(sw.Sweep__DatumOffsetMm[1]) || 0.0]
            : [0.0, Number(sw.Sweep__DatumOffsetMm) || 0.0];
        return { s0 : s0, s1 : s1, along : along, across : sw.Sweep__FlipAcrossX ? a0.map((c) => -c) : a0, out : out, off : off };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Seat Turn the Shut Sash Needs to Clear the Host Glass (DATUM D30; null: None Needed)
    // ------------------------------------------------------------
    // Every ring point of every sweep in the sash group traces a line; where that line runs over a host pane (inside a
    // bay's glass edges along X, between the pane's head and foot down the slope) it must end SetOut__SashGlassClearMm
    // above glassTopMm. With a = ds - ds(hinge) and b = v - v(hinge), a turn t lifts a point to b cos t + a sin t; a line
    // along the slope is lowest over the glass where it crosses the pane head after the turn: b / cos t + A tan t,
    // A = head - ds(hinge). The turn is the largest any point needs, found by bisection.
    function Na__DlRoofVent__SashSeatTurn(R, nodes, assets, sashUid, datumOriginSu, pivotSu, barStations, deltaSlopeMm, glassTopMm) {
        const C    = Na__DlRoofVent__CAD;
        const U    = Na__DlRoofVent__UP_SLOPE_SU;
        const N    = Na__DlRoofVent__ROOF_NORMAL_SU;
        const dsOf = (p) => -((p[1] - datumOriginSu[1]) * U[1] + (p[2] - datumOriginSu[2]) * U[2]);
        const vOf  = (p) => (p[1] - datumOriginSu[1]) * N[1] + (p[2] - datumOriginSu[2]) * N[2];
        const piv  = pivotSu.map(Number);
        const hDs  = dsOf(piv);
        const hV   = vOf(piv);
        const head = R.hostPaneHeadDsMm + deltaSlopeMm;
        const foot = head + R.hostPaneSlopeLengthMm;
        const goal = glassTopMm + R.sashGlassClearMm - hV;                      // <-- the lift above the hinge every point must reach
        const tMax = C.sashSeatMaxTurnDeg * Math.PI / 180.0;
        const spans = [];
        for (let b = 0; b + 1 < barStations.length; b++) {
            spans.push([barStations[b] + C.hostDguHalfGapMm, barStations[b + 1] - C.hostDguHalfGapMm]);
        }
        // t in [0, 1] where lo <= a0 + t (a1 - a0) <= hi (open at the glass edges along X)
        const window = (a0, a1, lo, hi, open) => {
            const e = open ? 1e-6 : 0.0;
            if (Math.abs(a1 - a0) < 1e-12) return (a0 > lo + e - 1e-12 && a0 < hi - e + 1e-12) ? [0.0, 1.0] : null;
            let t0 = (lo + e - a0) / (a1 - a0);
            let t1 = (hi - e - a0) / (a1 - a0);
            if (t0 > t1) { const s = t0; t0 = t1; t1 = s; }
            t0 = Math.max(0.0, t0);
            t1 = Math.min(1.0, t1);
            return t1 >= t0 ? [t0, t1] : null;
        };
        const solve = (lift) => {
            if (lift(0.0) >= goal) return 0.0;
            if (lift(tMax) < goal) return Infinity;
            let lo = 0.0;
            let hi = tMax;
            for (let k = 0; k < 80; k++) {
                const mid = 0.5 * (lo + hi);
                if (lift(mid) >= goal) hi = mid; else lo = mid;
            }
            return hi;
        };
        const inSash = Na__DlRoofVent__SubtreeUids(nodes, sashUid);
        let need = 0.0;
        let what = null;
        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            if (!n || !n.Node__Sweep || !inSash.has(n.Node__Uid)) continue;
            const asset = assets[n.Node__RefValeId];
            const prof  = asset && asset.DetailAsset__Record__Profile2d;
            const fr    = prof && Array.isArray(prof.Profile__Regions) ? Na__DlRoofVent__SweepFrame(n.Node__Sweep) : null;
            if (!fr) continue;
            prof.Profile__Regions.forEach((reg) => (Array.isArray(reg.Region__OuterRingMm) ? reg.Region__OuterRingMm : []).forEach((pt) => {
                const du = Number(pt[0]) + fr.off[0];
                const dv = Number(pt[1]) + fr.off[1];
                const pA = [0, 1, 2].map((k) => fr.s0[k] + du * fr.across[k] + dv * fr.out[k]);
                const pB = [0, 1, 2].map((k) => fr.s1[k] + du * fr.across[k] + dv * fr.out[k]);
                const wDs = window(dsOf(pA), dsOf(pB), head, foot, false);
                if (!wDs) return;
                for (let s = 0; s < spans.length; s++) {
                    const wX = window(pA[0], pB[0], spans[s][0], spans[s][1], true);
                    if (!wX) continue;
                    const t0 = Math.max(wDs[0], wX[0]);
                    const t1 = Math.min(wDs[1], wX[1]);
                    if (t1 < t0) continue;
                    [t0, t1].forEach((t) => {
                        const p = [0, 1, 2].map((k) => pA[k] + t * (pB[k] - pA[k]));
                        const a = dsOf(p) - hDs;
                        const b = vOf(p) - hV;
                        let tt = solve((x) => b * Math.cos(x) + a * Math.sin(x));
                        if (Math.abs(dsOf(p) - head) < 1e-6 && Math.abs(pB[0] - pA[0]) < 1e-6) {
                            const A = head - hDs;                                   // <-- a line along the slope over the pane head
                            tt = Math.max(tt, solve((x) => b / Math.cos(x) + A * Math.tan(x)));
                        }
                        if (tt > need) {
                            need = tt;
                            what = n.Node__Uid + ' (' + n.Node__RefValeId + ')';
                        }
                    });
                }
            }));
        }
        if (!Number.isFinite(need)) {
            throw new Error('RoofVentBuilder: a host glass top of ' + glassTopMm + ' mm needs the sash (' + what + ') turned more than '
                + C.sashSeatMaxTurnDeg + ' degree off its seat: that glass is not under this sash (HostGlassTopMm)');
        }
        if (need <= 0.0) return null;
        return {
            pivot     : piv,
            turnDeg   : need * 180.0 / Math.PI,
            cos       : Math.cos(need),
            sin       : Math.sin(need),
            governing : what,
            glassTopMm: glassTopMm
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Turn a Point, a Vector or a Rotation by the Sash Seat (About the Joint's -X Axis Through Its Pivot)
    // ------------------------------------------------------------
    function Na__DlRoofVent__SeatPoint(S, p) {
        const y = Number(p[1]) - S.pivot[1];
        const z = Number(p[2]) - S.pivot[2];
        return [
            Na__DlRoofVent__Round4(Number(p[0])),
            Na__DlRoofVent__Round4(S.pivot[1] + y * S.cos + z * S.sin),
            Na__DlRoofVent__Round4(S.pivot[2] - y * S.sin + z * S.cos)
        ];
    }

    function Na__DlRoofVent__SeatVector(S, v) {
        const y = Number(v[1]);
        const z = Number(v[2]);
        return [Number(v[0]), Na__DlRoofVent__Round6(y * S.cos + z * S.sin), Na__DlRoofVent__Round6(-y * S.sin + z * S.cos)];
    }

    // R' = Rx(-turn) * R (R = Rz * Ry * Rx). No upright exception: an upright sash part turns with its sash.
    function Na__DlRoofVent__SeatRotation(S, rotDeg) {
        const r = rotDeg.map(Number);
        if (Math.abs(r[1]) < 1e-12 && Math.abs(r[2]) < 1e-12) return [Na__DlRoofVent__Round6(r[0] - S.turnDeg), 0.0, 0.0];
        const d2r = Math.PI / 180.0;
        const cx  = Math.cos(r[0] * d2r), sx = Math.sin(r[0] * d2r);
        const cy  = Math.cos(r[1] * d2r), sy = Math.sin(r[1] * d2r);
        const cz  = Math.cos(r[2] * d2r), sz = Math.sin(r[2] * d2r);
        const mul = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
        const Rs  = [[1, 0, 0], [0, S.cos, S.sin], [0, -S.sin, S.cos]];
        const M   = mul(Rs, mul([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], mul([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], [[1, 0, 0], [0, cx, -sx], [0, sx, cx]])));
        const ry  = Math.asin(Math.max(-1.0, Math.min(1.0, -M[2][0])));
        return [Na__DlRoofVent__Round6(Math.atan2(M[2][1], M[2][2]) / d2r), Na__DlRoofVent__Round6(ry / d2r), Na__DlRoofVent__Round6(Math.atan2(M[1][0], M[0][0]) / d2r)];
    }
    // ------------------------------------------------------------


    // FUNCTION | Seat Every Node of the Sash Group (Positions, Rotations, Sweep Points, Vectors and Planes)
    // ------------------------------------------------------------
    function Na__DlRoofVent__SeatSashNodes(S, nodes, sashUid) {
        const inSash = Na__DlRoofVent__SubtreeUids(nodes, sashUid);
        const isV3   = (v) => Array.isArray(v) && v.length === 3 && v.every((c) => Number.isFinite(Number(c)));
        const plane  = (pl) => {
            if (!pl || !isV3(pl.PointSuMm) || !isV3(pl.NormalSuVector)) return;
            pl.PointSuMm      = Na__DlRoofVent__SeatPoint(S, pl.PointSuMm);
            pl.NormalSuVector = Na__DlRoofVent__SeatVector(S, pl.NormalSuVector);
        };
        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            if (!n || !inSash.has(n.Node__Uid) || !n.Node__RefValeId) continue;        // <-- groups do not move
            const sw = n.Node__Sweep;
            if (sw) {
                Object.keys(sw).forEach((key) => {
                    const v = sw[key];
                    if (isV3(v) && /SuMm$/.test(key))          sw[key] = Na__DlRoofVent__SeatPoint(S, v);
                    else if (isV3(v) && /SuVector$/.test(key)) sw[key] = Na__DlRoofVent__SeatVector(S, v);
                    else if (v && typeof v === 'object' && !Array.isArray(v)) plane(v);
                });
                continue;
            }
            if (isV3(n.Node__PositionSuMm)) n.Node__PositionSuMm = Na__DlRoofVent__SeatPoint(S, n.Node__PositionSuMm);
            if (isV3(n.Node__RotationSuDeg)) n.Node__RotationSuDeg = Na__DlRoofVent__SeatRotation(S, n.Node__RotationSuDeg);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | 2D Clearance Between a Ring and a Set of Triangles (Negative: They Overlap)
    // ------------------------------------------------------------
    function Na__DlRoofVent__Clear2dMm(ring, tris) {
        const segD = (p, a, b) => {
            const dx = b[0] - a[0];
            const dy = b[1] - a[1];
            const L  = dx * dx + dy * dy;
            const t  = L > 0.0 ? Math.max(0.0, Math.min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0.0;
            return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
        };
        const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        const cross  = (p1, p2, p3, p4) => {
            const d1 = orient(p3, p4, p1);
            const d2 = orient(p3, p4, p2);
            const d3 = orient(p1, p2, p3);
            const d4 = orient(p1, p2, p4);
            return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
        };
        const inRing = (p, R) => {
            let c = false;
            for (let i = 0, j = R.length - 1; i < R.length; j = i++) {
                const a = R[i];
                const b = R[j];
                if (((a[1] > p[1]) !== (b[1] > p[1])) && (p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0])) c = !c;
            }
            return c;
        };
        let best = Infinity;
        for (let t = 0; t < tris.length; t++) {
            const T = tris[t];
            if (inRing(T[0], ring) || inRing(ring[0], T)) return -1.0;
            for (let i = 0; i < ring.length; i++) {
                const a = ring[i];
                const b = ring[(i + 1) % ring.length];
                for (let k = 0; k < 3; k++) {
                    const p = T[k];
                    const q = T[(k + 1) % 3];
                    if (cross(a, b, p, q)) return -1.0;
                    best = Math.min(best, segD(p, a, b), segD(a, p, q));
                }
            }
        }
        return best;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cut a Ring's Roll on One Side Away Below a Level (null: Not One Clean Cut There)
    // ------------------------------------------------------------
    // side is -1 (Front, u < 0) or +1. The ring points on that side below h must be one run, entered and left across
    // the level h; they are replaced by the two crossing points, joined by the level cut.
    function Na__DlRoofVent__CutRollBelow(ring, side, h) {
        const n     = ring.length;
        const below = ring.map((p) => p[0] * side > 0.0 && p[1] < h);
        const count = below.filter(Boolean).length;
        if (count === 0 || count === n) return null;
        let s = -1;
        for (let i = 0; i < n; i++) {
            if (below[i] && !below[(i - 1 + n) % n]) {
                if (s >= 0) return null;                                        // <-- two runs: not one clean cut
                s = i;
            }
        }
        const e    = (s + count - 1) % n;
        const prev = (s - 1 + n) % n;
        const next = (e + 1) % n;
        const ok   = (i) => ring[i][0] * side > 0.0 && ring[i][1] >= h;
        if (!ok(prev) || !ok(next)) return null;                                // <-- the run must leave across the level
        const at = (p, q) => {
            const t = (h - p[1]) / (q[1] - p[1]);
            return [Na__DlRoofVent__Round4(p[0] + t * (q[0] - p[0])), Na__DlRoofVent__Round4(h)];
        };
        const A   = at(ring[prev], ring[s]);
        const B   = at(ring[e], ring[next]);
        const out = [];
        const src = [];                                                         // <-- old index of each kept point; -1 / -2 for A / B
        for (let k = 0; k < n - count; k++) {
            const i = (next + k) % n;
            out.push([Number(ring[i][0]), Number(ring[i][1])]);
            src.push(i);
        }
        out.push(A);
        src.push(-1);
        out.push(B);
        src.push(-2);
        return { ring : out, src : src, prev : prev, s : s, e : e, next : next };
    }
    // ------------------------------------------------------------


    // FUNCTION | Give the Ridge Capping a Hinge Bay at Each Hinge Where the Kerb Leaf Comes Too Close (DATUM D31)
    // ------------------------------------------------------------
    // Runs on the built (and re-pitched) bundle. Nothing changes when the leaf clears the whole capping by
    // SetOut__Hinges.LeafClearMm (every pitch from about 11 degrees up), or when the bundle has no capping or no leaf
    // (the Lantern leaves every 47_ part out). Otherwise the capping is split along the ridge: full pieces, and a
    // hinge-bay piece station +/- (LeafLengthMm / 2 + LeafClearMm) whose roll on the leaf's side is cut away level at
    // the lowest height (rounded up to C.cappingCutRoundMm) that clears the leaf by LeafClearMm. Returns what it did.
    function Na__DlRoofVent__CappingHingeBays(derivedDoc, derivedAsst, R, hingeXs) {
        const C      = Na__DlRoofVent__CAD;
        const H      = R.hinges;
        const CAP_ID = '47_2201';
        const nodes  = Array.isArray(derivedDoc.DetailAssembly__Record__Nodes) ? derivedDoc.DetailAssembly__Record__Nodes : [];
        const baseOf = (n) => String((n && n.Node__RefValeId) || '').split('__')[0];
        const capIdx = nodes.findIndex((n) => baseOf(n) === CAP_ID && n.Node__Sweep && n.Node__RefValeId === CAP_ID);
        const leaves = nodes.filter((n) => baseOf(n) === H.kerbLeafValeId && !n.Node__Sweep);
        const capDoc = derivedAsst[CAP_ID];
        const geom   = derivedAsst[H.kerbLeafValeId] && derivedAsst[H.kerbLeafValeId].DetailAsset__Record__Geometry3d;
        const regs   = capDoc && capDoc.DetailAsset__Record__Profile2d && capDoc.DetailAsset__Record__Profile2d.Profile__Regions;
        if (capIdx < 0 || !leaves.length || !geom || !Array.isArray(geom.Geometry__VerticesMm) || !Array.isArray(regs) || regs.length !== 1
            || !Array.isArray(regs[0].Region__OuterRingMm)) {
            return { applied : false, reason : 'no capping or no hinge leaf in this bundle' };
        }
        const capNode = nodes[capIdx];
        const fr      = Na__DlRoofVent__SweepFrame(capNode.Node__Sweep);
        if (!fr || Math.abs(Math.abs(fr.along[0]) - 1.0) > 1e-9) {
            throw new Error('RoofVentBuilder: ' + capNode.Node__Uid + ' (47_2201) is not swept along X, so it cannot take hinge bays');
        }
        const ring = regs[0].Region__OuterRingMm.map((p) => [Number(p[0]), Number(p[1])]);

        // 1. The leaf's section in the capping's (u, v): every leaf with its own placement across the slope
        const d2r  = Math.PI / 180.0;
        const tris = [];
        const seen = new Set();
        leaves.forEach((n) => {
            const r   = (n.Node__RotationSuDeg || [0, 0, 0]).map((c) => Number(c) * d2r);
            const S   = n.Node__Scale || [1, 1, 1];
            const T   = (n.Node__PositionSuMm || [0, 0, 0]).map(Number);
            const key = [T[1], T[2]].concat(r).concat(S).map((c) => Number(c).toFixed(6)).join(',');
            if (seen.has(key)) return;
            seen.add(key);
            const cx  = Math.cos(r[0]), sx = Math.sin(r[0]), cy = Math.cos(r[1]), sy = Math.sin(r[1]), cz = Math.cos(r[2]), sz = Math.sin(r[2]);
            const mul = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
            const M   = mul([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], mul([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], [[1, 0, 0], [0, cx, -sx], [0, sx, cx]]));
            const uv  = geom.Geometry__VerticesMm.map((v) => {
                const l = [Number(v[0]) * S[0], Number(v[1]) * S[1], Number(v[2]) * S[2]];
                const w = [0, 1, 2].map((k) => M[k][0] * l[0] + M[k][1] * l[1] + M[k][2] * l[2] + T[k] - fr.s0[k]);
                return [
                    w[0] * fr.across[0] + w[1] * fr.across[1] + w[2] * fr.across[2] - fr.off[0],
                    w[0] * fr.out[0] + w[1] * fr.out[1] + w[2] * fr.out[2] - fr.off[1]
                ];
            });
            (geom.Geometry__Faces || []).forEach((f) => {
                const I = Array.isArray(f && f.Face__Indices) ? f.Face__Indices : [];
                for (let k = 0; k + 2 < I.length; k += 3) tris.push([uv[I[k]], uv[I[k + 1]], uv[I[k + 2]]]);
            });
        });
        // Only the triangles near the capping count (a bounding box test, the clearance plus a margin)
        const lo = [Infinity, Infinity];
        const hi = [-Infinity, -Infinity];
        ring.forEach((p) => { lo[0] = Math.min(lo[0], p[0]); lo[1] = Math.min(lo[1], p[1]); hi[0] = Math.max(hi[0], p[0]); hi[1] = Math.max(hi[1], p[1]); });
        const m    = H.leafClearMm + 2.0;
        const near = tris.filter((t) => t.some((p) => p[0] > lo[0] - m && p[0] < hi[0] + m && p[1] > lo[1] - m && p[1] < hi[1] + m));
        const full = near.length ? Na__DlRoofVent__Clear2dMm(ring, near) : Infinity;
        if (full >= H.leafClearMm) return { applied : false, clearMm : full };

        // 2. The lowest level cut of the roll on the leaf's side that clears the leaf by LeafClearMm
        const side = near.reduce((acc, t) => acc + t[0][0] + t[1][0] + t[2][0], 0.0) < 0.0 ? -1.0 : 1.0;
        const vs   = ring.filter((p) => p[0] * side > 0.0).map((p) => p[1]);
        const vLo  = Math.min.apply(null, vs);
        const vHi  = Math.max.apply(null, vs);
        const passes = (h) => {
            const cut = Na__DlRoofVent__CutRollBelow(ring, side, h);
            return cut && Na__DlRoofVent__Clear2dMm(cut.ring, near) >= H.leafClearMm ? cut : null;
        };
        let hFail = vLo;
        let hPass = null;
        for (let h = vLo + C.cappingCutStepMm; h < vHi; h += C.cappingCutStepMm) {
            if (passes(h)) { hPass = h; break; }
            hFail = h;
        }
        if (hPass === null) {
            throw new Error('RoofVentBuilder: no level cut of the 47_2201 capping roll clears the ' + H.kerbLeafValeId + ' kerb leaf by ' + H.leafClearMm + ' mm');
        }
        for (let k = 0; k < 30; k++) {
            const mid = 0.5 * (hFail + hPass);
            if (passes(mid)) hPass = mid; else hFail = mid;
        }
        let hCut = Math.ceil(hPass / C.cappingCutRoundMm - 1e-9) * C.cappingCutRoundMm;
        let cut  = passes(hCut);
        while (!cut && hCut < vHi) {
            hCut += C.cappingCutRoundMm;
            cut   = passes(hCut);
        }
        if (!cut) throw new Error('RoofVentBuilder: the 47_2201 capping hinge-bay cut did not settle');
        hCut = Na__DlRoofVent__Round4(hCut);

        // 3. The hinge-bay capping asset: the cut ring alone (the sweep triangulates it), its edges kept or split
        const newId = CAP_ID + '__CFG_HB' + Math.round(hCut * 10);
        if (!derivedAsst[newId]) {
            const doc   = JSON.parse(JSON.stringify(capDoc));
            const prof  = doc.DetailAsset__Record__Profile2d;
            const reg   = prof.Profile__Regions[0];
            const perim = Array.isArray(prof.Profile__PerimeterEdges) ? prof.Profile__PerimeterEdges : [];
            const key   = (p) => Math.round(Number(p[0]) * 50) + ':' + Math.round(Number(p[1]) * 50);
            const byStart = new Map();
            perim.forEach((ed) => { if (ed && Array.isArray(ed.Edge__StartMm)) byStart.set(key(ed.Edge__StartMm), ed); });
            const hard = (ed) => Object.assign(ed, { Edge__IsSoft : false, Edge__IsSmooth : false, Edge__IsHidden : false,
                Edge__StartVertexIsSoft : false, Edge__StartVertexIsSmooth : false, Edge__StartVertexIsHidden : false, Edge__IsDisplayed : true });
            const edgeOf = (i) => byStart.get(key(ring[i])) || perim[0] || { Edge__ColourHex : '#666666' };
            const edges = [];
            for (let k = 0; k < cut.ring.length; k++) {
                const p   = cut.ring[k];
                const q   = cut.ring[(k + 1) % cut.ring.length];
                const sp  = cut.src[k];
                let ed;
                if (sp === -1)                ed = hard(JSON.parse(JSON.stringify(edgeOf(cut.prev))));   // <-- the level cut, A to B
                else if (sp === -2)           ed = hard(JSON.parse(JSON.stringify(edgeOf(cut.e))));      // <-- B on to the kept roll
                else                          ed = JSON.parse(JSON.stringify(edgeOf(sp)));                // <-- a kept edge (or prev to A)
                ed.Edge__StartMm = [p[0], p[1]];
                ed.Edge__EndMm   = [q[0], q[1]];
                edges.push(ed);
            }
            reg.Region__OuterRingMm = cut.ring;
            delete reg.Region__VerticesMm;
            delete reg.Region__Triangles;
            let a2 = 0.0;
            const blo = [Infinity, Infinity];
            const bhi = [-Infinity, -Infinity];
            cut.ring.forEach((p, i) => {
                const q = cut.ring[(i + 1) % cut.ring.length];
                a2 += p[0] * q[1] - q[0] * p[1];
                blo[0] = Math.min(blo[0], p[0]); blo[1] = Math.min(blo[1], p[1]);
                bhi[0] = Math.max(bhi[0], p[0]); bhi[1] = Math.max(bhi[1], p[1]);
            });
            if (Number.isFinite(reg.Region__AreaSqMm)) reg.Region__AreaSqMm = Na__DlRoofVent__Round3(Math.abs(a2) * 0.5);
            prof.Profile__PerimeterEdges = edges;
            if (prof.Profile__BoundsMm) {
                prof.Profile__BoundsMm.MinMm = blo.map(Na__DlRoofVent__Round3);
                prof.Profile__BoundsMm.MaxMm = bhi.map(Na__DlRoofVent__Round3);
                if (Number.isFinite(prof.Profile__BoundsMm.WidthAcrossMm))  prof.Profile__BoundsMm.WidthAcrossMm  = Na__DlRoofVent__Round3(bhi[0] - blo[0]);
                if (Number.isFinite(prof.Profile__BoundsMm.DepthOutwardMm)) prof.Profile__BoundsMm.DepthOutwardMm = Na__DlRoofVent__Round3(bhi[1] - blo[1]);
            }
            delete prof.LanternCompat__Plan2dPaths;                              // <-- the Lantern leaves every 47_ part out; no stale outline
            delete doc.Na__Asset__Plan2D__Top;
            delete doc.DetailAsset__Record__Views2d;
            doc.DetailAsset__Record__Geometry3d = {
                Geometry__Mode : 'InlineMesh3d', Geometry__VerticesMm : [], Geometry__Normals : [], Geometry__Uvs : [], Geometry__Faces : [], Geometry__Edges : []
            };
            const spec = doc.DetailAsset__Record__Specification;
            if (spec) {
                spec.Spec__GeometryNote = String(spec.Spec__GeometryNote || '') + ' Hinge-bay piece made by the roof vent builder (DATUM D31): the '
                    + (side < 0 ? 'Front' : 'Back') + ' roll cut away level ' + hCut + ' mm above the ridge datum, clear of the ' + H.kerbLeafValeId + ' kerb leaf.';
            }
            derivedAsst[newId] = doc;
        }

        // 4. Split the capping along the ridge: full pieces, and a hinge-bay piece over each hinge (0.05 mm apart)
        const sw   = capNode.Node__Sweep;
        const x0   = Math.min(fr.s0[0], fr.s1[0]);
        const x1   = Math.max(fr.s0[0], fr.s1[0]);
        const half = H.leafLengthMm * 0.5 + H.leafClearMm;
        const gap  = 0.05;
        const bays = hingeXs.slice().sort((a, b) => a - b)
            .map((x) => [Math.max(x0, x - half), Math.min(x1, x + half)])
            .filter((b) => b[1] - b[0] >= 1.0);
        const merged = [];
        bays.forEach((b) => {
            if (merged.length && b[0] <= merged[merged.length - 1][1] + 2.0 * gap) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b[1]);
            else merged.push(b.slice());
        });
        const pieces = [];
        let cursor = x0;
        merged.forEach((b) => {
            if (b[0] - gap - cursor >= 1.0) pieces.push({ xs : cursor, xe : b[0] - gap, hinge : false });
            pieces.push({ xs : b[0], xe : b[1], hinge : true });
            cursor = b[1] + gap;
        });
        if (x1 - cursor >= 1.0) pieces.push({ xs : cursor, xe : x1, hinge : false });
        let nFull = 0;
        let nHinge = 0;
        const made = pieces.map((pc) => {
            const node = JSON.parse(JSON.stringify(capNode));
            const s    = node.Node__Sweep;
            const xs   = Na__DlRoofVent__Round4(pc.xs);
            const xe   = Na__DlRoofVent__Round4(pc.xe);
            const startIsLow = Number(sw.Sweep__StartSuMm[0]) <= Number(sw.Sweep__EndSuMm[0]);
            s.Sweep__StartSuMm[0] = startIsLow ? xs : xe;
            s.Sweep__EndSuMm[0]   = startIsLow ? xe : xs;
            if (s.Sweep__StartCutPlane && Array.isArray(s.Sweep__StartCutPlane.PointSuMm)) s.Sweep__StartCutPlane.PointSuMm[0] = s.Sweep__StartSuMm[0];
            if (s.Sweep__EndCutPlane && Array.isArray(s.Sweep__EndCutPlane.PointSuMm))     s.Sweep__EndCutPlane.PointSuMm[0]   = s.Sweep__EndSuMm[0];
            if (pc.hinge) {
                nHinge++;
                node.Node__Uid       = capNode.Node__Uid + '-HNG-' + String(nHinge).padStart(2, '0');
                node.Node__RefValeId = newId;
                node.Node__Label     = String(capNode.Node__Label || 'Ridge Top Capping (47_2201)') + ', Hinge Bay #' + nHinge;
            } else {
                nFull++;
                node.Node__Uid   = nFull === 1 ? capNode.Node__Uid : (capNode.Node__Uid + '-' + String(nFull).padStart(2, '0'));
                node.Node__Label = String(capNode.Node__Label || 'Ridge Top Capping (47_2201)') + ', Piece #' + nFull;
            }
            return node;
        });
        nodes.splice.apply(nodes, [capIdx, 1].concat(made));
        return { applied : true, clearMm : full, cutHeightMm : hCut, side : side, assetId : newId, hingeBays : merged };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Non-Destructive Roof Vent Bundle Builder
// -----------------------------------------------------------------------------

    // FUNCTION | Derive Complete Parametric Roof Vent Detail Bundle
    // ------------------------------------------------------------
    function Na__DlRoofVent__ApplyToBundle(rawBundle, rawParams) {
        const R           = Na__DlRoofVent__ReadSetOutRules(rawBundle.record);
        const openerSets  = Na__DlRoofVent__ReadOpenerSets(rawBundle.record);
        const params      = Na__DlRoofVent__NormaliseParams(rawBundle.record, rawParams);
        const defaults    = Na__DlRoofVent__DefaultParams(rawBundle.record);
        const derivedDoc  = JSON.parse(JSON.stringify(rawBundle.record));
        const derivedAsst = JSON.parse(JSON.stringify(rawBundle.assets || {}));
        Na__DlRoofVent__EnsureRev03GlazingSealProfiles(derivedAsst);
        Na__DlRoofVent__EnsureRev04RidgeFlashingAssets(derivedAsst);
        const cfg         = derivedDoc.DetailAssembly__Record__Configurator || {};
        const C           = Na__DlRoofVent__CAD;

        const bays         = params.VentBays;
        const widthMm      = params.OverallVentWidthMm;
        const halfW        = widthMm * 0.5;
        const upSlopeMm    = params.VentUpSlopeMm;
        const baseUpSlope  = R.kerbTotalMm;                                    // <-- the stored nodes are drawn on the record's kerb
        const deltaSlopeMm = upSlopeMm - baseUpSlope;
        const isManual     = params.OpenerType === 'manual';
        const showSensors  = !isManual && params.ShowSensorsAndControl !== 'off';

        // 1. Resolve Primary Joint ROT001__VentTopHinge & Sagittal Datum Origin (u = 0, v = 0)
        const kinBlk = derivedDoc.DetailAssembly__Record__Kinematics || (derivedDoc.DetailAssembly__Record__Kinematics = {});
        if (!Array.isArray(kinBlk.Kinematics__Joints)) kinBlk.Kinematics__Joints = [];

        const sashUid = cfg.Configurator__CasementNodeUid || 'GRP-VENT-SASH';
        let casJoint  = kinBlk.Kinematics__Joints.find((j) => j && !j.Joint__IsVirtual) || null;
        if (!casJoint) {
            // Ridge-referenced ROT001 at s = s0 + 25 (73.9466 mm at 22.5 deg), v = +90.0 mm
            const sHinge = Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(R.canonicalPitchDeg, rawBundle.record) - C.hingeUvMm[0];
            casJoint = {
                Joint__Id                : 'ROT001__VentTopHinge',
                Joint__Label             : 'Roof Vent Sash Opening',
                Joint__Type              : 'HingePivot',
                Joint__TargetNodeUid     : sashUid,
                Joint__PivotPointSuMm    : [
                    0.0,
                    Na__DlRoofVent__Round3(-sHinge * Na__DlRoofVent__COS_PITCH - 90.0 * Na__DlRoofVent__SIN_PITCH),
                    Na__DlRoofVent__Round3(-sHinge * Na__DlRoofVent__SIN_PITCH + 90.0 * Na__DlRoofVent__COS_PITCH)
                ],
                Joint__AxisSuVector      : [-1.0, 0.0, 0.0],
                Joint__MinAngleDeg       : 0.0,
                Joint__MaxAngleDeg       : R.maxAngleDeg.etr,
                Joint__DefaultAngleDeg   : 0.0,
                Joint__DurationMs        : 650,
                Joint__ClientInteractive : true
            };
            kinBlk.Kinematics__Joints.unshift(casJoint);
        }

        const maxDeg = isManual ? R.maxAngleDeg.manual : R.maxAngleDeg.etr;
        casJoint.Joint__MaxAngleDeg     = maxDeg;
        casJoint.Joint__DefaultAngleDeg = Math.max(0.0, Math.min(maxDeg, Number(casJoint.Joint__DefaultAngleDeg) || 0.0));
        casJoint.Joint__PromptLabel     = isManual
            ? ('Click roof vent sash to wind open or shut (0° to ' + maxDeg + '°)')
            : ('Click roof vent sash to operate ETR chain actuator (0° to ' + maxDeg + '°)');

        const pivSu   = casJoint.Joint__PivotPointSuMm || [0.0, -102.759, 54.851];
        const rawList = Array.isArray(derivedDoc.DetailAssembly__Record__Nodes) ? derivedDoc.DetailAssembly__Record__Nodes : [];
        let topRailDatumNode = null;
        let ridgeDatumNode   = null;
        for (let i = 0; i < rawList.length; i++) {
            const rn = rawList[i];
            if (!rn || !rn.Node__Sweep || !Array.isArray(rn.Node__Sweep.Sweep__StartSuMm)) continue;
            if (!topRailDatumNode && (rn.Node__Uid === 'SWP-KERB-TOP-RAIL' || rn.Node__RefValeId === '44_2002')) {
                topRailDatumNode = rn;
            }
            if (!ridgeDatumNode && (rn.Node__Uid === 'SWP-HOST-RDG-CORE' || rn.Node__Uid === 'SWP-HOST-RDG-TIMBER' || rn.Node__RefValeId === '47_2001')) {
                ridgeDatumNode = rn;
            }
        }
        const datumOriginSu = topRailDatumNode
            ? [0.0, Na__DlRoofVent__Round4(topRailDatumNode.Node__Sweep.Sweep__StartSuMm[1]), Na__DlRoofVent__Round4(topRailDatumNode.Node__Sweep.Sweep__StartSuMm[2])]
            : [
                0.0,
                Na__DlRoofVent__Round4(pivSu[1] - C.hingeUvMm[0] * Na__DlRoofVent__UP_SLOPE_SU[1] - C.hingeUvMm[1] * Na__DlRoofVent__ROOF_NORMAL_SU[1]),
                Na__DlRoofVent__Round4(pivSu[2] - C.hingeUvMm[0] * Na__DlRoofVent__UP_SLOPE_SU[2] - C.hingeUvMm[1] * Na__DlRoofVent__ROOF_NORMAL_SU[2])
            ];
        const ridgeDatumSu = ridgeDatumNode
            ? [0.0, Na__DlRoofVent__Round4(ridgeDatumNode.Node__Sweep.Sweep__StartSuMm[1]), Na__DlRoofVent__Round4(ridgeDatumNode.Node__Sweep.Sweep__StartSuMm[2])]
            : Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(R.canonicalPitchDeg, rawBundle.record), 0.0);
        const midSlopePt   = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, -280.0, 0.0);
        const midSlopeProj = midSlopePt[1] * Na__DlRoofVent__DOWN_SLOPE_SU[1] + midSlopePt[2] * Na__DlRoofVent__DOWN_SLOPE_SU[2];

        // 2. Top Rail 79 mm vs 82 mm Rev A Profile Selection
        let topRailRefId = '44_2002';
        if (params.TopRailWidthMm === '82' && derivedAsst['44_2002']) {
            topRailRefId = '44_2002__CFG_TR82';
            derivedAsst[topRailRefId] = Na__DlRoofVent__Build82mmTopRailProfile(derivedAsst['44_2002']);
        }

        // 2B. Into eaves (SetOut__IntoEaves): the deep bottom rail and the stiles to its kerb end; the opening, sash and
        //     opener stay where they are, and there is no stopped bar, lower pane, pane seal or pane foam below the vent
        const intoEaves       = params.IntoEaves === 'on';
        const kerbEndMm       = intoEaves ? R.intoEavesKerbTotalMm : R.kerbTotalMm;
        let   bottomRailRefId = '44_2003';
        if (intoEaves && derivedAsst['44_2003']) {
            bottomRailRefId = '44_2003__CFG_IE' + Math.round(R.intoEavesBottomRailMm);
            derivedAsst[bottomRailRefId] = Na__DlRoofVent__BuildIntoEavesBottomRailProfile(derivedAsst['44_2003'], R);
        }

        // 3. Inspect Existing Nodes & Harvest Templates
        const rawNodes   = Array.isArray(derivedDoc.DetailAssembly__Record__Nodes) ? derivedDoc.DetailAssembly__Record__Nodes : [];
        const baseWidth0 = Na__DlRoofVent__DetectBaselineWidthMm(rawNodes, Number(defaults.OverallVentWidthMm) || R.defaultOverallWidthMm);
        const halfW0     = baseWidth0 * 0.5;
        const dHalfW     = halfW - halfW0;

        let hostUid = 'GRP-HOST-CONTEXT';
        let kerbUid = 'GRP-OUTER-KERB';
        for (let i = 0; i < rawNodes.length; i++) {
            const n = rawNodes[i];
            if (!n) continue;
            if (n.Node__Kind === 'SubAssemblyGroup') {
                const u = String(n.Node__Uid || '');
                if (/HOST|CONTEXT/i.test(u)) hostUid = u;
                else if (/KERB|FRAME/i.test(u)) kerbUid = u;
            }
        }

        const templates = {
            mullionCap    : null,
            mullionBead   : null,
            cableBead     : null,
            sashEndCap    : null,
            underGbSweeps : [],
            underGbEndCap : null,
            flankGbEndCap : null,
            sashDguNode   : null,
            hostDguNode   : null,
            hingeKerb     : null,
            hingeSash     : null,
            etrNodesByRef : new Map(),
            etrLinks      : [],
            manNodesByRef : new Map(),
            eavesEndPt    : null
        };

        let existingSweepCount = 0;
        for (let i = 0; i < rawNodes.length; i++) {
            const n   = rawNodes[i];
            if (!n) continue;
            const ref = String(n.Node__RefValeId || '');
            if (n.Node__Kind === 'ProfileSweepInstance' && n.Node__Sweep) {
                existingSweepCount++;
                const sx = Number((n.Node__Sweep.Sweep__StartSuMm || [])[0]) || 0;
                const ex = Number((n.Node__Sweep.Sweep__EndSuMm || [])[0]) || 0;
                const isAlongSlope = Math.abs(ex - sx) < 5.0;

                if (ref === '44_2013' && !templates.mullionCap)  templates.mullionCap  = JSON.parse(JSON.stringify(n));
                if (ref === '44_2014' && !templates.mullionBead) templates.mullionBead = JSON.parse(JSON.stringify(n));
                if (ref === '44_2016' && !templates.cableBead)   templates.cableBead   = JSON.parse(JSON.stringify(n));

                if (isAlongSlope && (ref === '45_2011' || ref === '45_2031' || ref === '45_2032' || ref === '45_2033' || ref === '45_2021')) {
                    if (Math.abs(sx) < halfW0 * 0.80) {
                        // Capture one template per refId for stopped Under RL GB
                        if (!templates.underGbSweeps.some((t) => t.Node__RefValeId === ref)) {
                            templates.underGbSweeps.push(JSON.parse(JSON.stringify(n)));
                        }
                    } else if (!templates.eavesEndPt && Array.isArray(n.Node__Sweep.Sweep__EndSuMm)) {
                        const pA = n.Node__Sweep.Sweep__StartSuMm;
                        const pB = n.Node__Sweep.Sweep__EndSuMm;
                        const sA = pA[1] * Na__DlRoofVent__DOWN_SLOPE_SU[1] + pA[2] * Na__DlRoofVent__DOWN_SLOPE_SU[2];
                        const sB = pB[1] * Na__DlRoofVent__DOWN_SLOPE_SU[1] + pB[2] * Na__DlRoofVent__DOWN_SLOPE_SU[2];
                        templates.eavesEndPt = (sB >= sA ? pB : pA).slice();
                    }
                }
            } else {
                const posX = Math.abs(Number((n.Node__PositionSuMm || [])[0]) || 0);
                if (ref === '45_1001' && posX < halfW0 * 0.80 && !templates.underGbEndCap) {
                    templates.underGbEndCap = JSON.parse(JSON.stringify(n));
                } else if (ref === '45_1001' && !templates.flankGbEndCap) {
                    templates.flankGbEndCap = JSON.parse(JSON.stringify(n));
                } else if (ref === '44_1005' && !templates.sashEndCap) {
                    templates.sashEndCap = JSON.parse(JSON.stringify(n));
                } else if (ref === '44_1001' && !templates.sashDguNode) {
                    templates.sashDguNode = JSON.parse(JSON.stringify(n));
                } else if (ref === '44_1004' && !templates.hostDguNode) {
                    templates.hostDguNode = JSON.parse(JSON.stringify(n));
                } else if (ref === '30_2071' && !templates.hingeKerb) {
                    templates.hingeKerb = JSON.parse(JSON.stringify(n));
                } else if (ref === '30_2072' && !templates.hingeSash) {
                    templates.hingeSash = JSON.parse(JSON.stringify(n));
                } else if (ref === '30_2054') {
                    templates.etrLinks.push(JSON.parse(JSON.stringify(n)));
                } else if (openerSets.etr.has(ref) && !templates.etrNodesByRef.has(ref)) {
                    templates.etrNodesByRef.set(ref, JSON.parse(JSON.stringify(n)));
                } else if (openerSets.manual.has(ref) && !templates.manNodesByRef.has(ref)) {
                    templates.manNodesByRef.set(ref, JSON.parse(JSON.stringify(n)));
                }
            }
        }

        // 4. Build Output Node Graph (Container Groups + Perimeter Sweeps + Dynamic Bay & Opener Nodes)
        const nextNodes = [];
        const hasGroup  = new Set();

        for (let i = 0; i < rawNodes.length; i++) {
            const n = rawNodes[i];
            if (n && (n.Node__Kind === 'SubAssemblyGroup' || n.Node__Kind === 'AnimatedSubAssembly')) {
                hasGroup.add(n.Node__Uid);
                nextNodes.push(n);
            }
        }
        [
            { uid : hostUid, kind : 'SubAssemblyGroup',    label : 'Host Lantern Roof Context' },
            { uid : kerbUid, kind : 'SubAssemblyGroup',    label : 'Stationary Roof Vent Kerb' },
            { uid : sashUid, kind : 'AnimatedSubAssembly', label : 'Opening Roof Vent Sash Leaf' }
        ].forEach((g) => {
            if (!hasGroup.has(g.uid)) {
                nextNodes.push({
                    Node__Uid             : g.uid,
                    Node__ParentUid       : null,
                    Node__Kind            : g.kind,
                    Node__RefValeId       : null,
                    Node__Label           : g.label,
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : [0.0, 0.0, 0.0],
                    Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, 0.0]
                });
            }
        });

        const shiftTransverseX = (xVal) => {
            if (xVal < -2.0) return Na__DlRoofVent__Round4(xVal - dHalfW);
            if (xVal > 2.0)  return Na__DlRoofVent__Round4(xVal + dHalfW);
            return xVal;
        };

        const adjustPointForSize = (pt) => {
            if (!Array.isArray(pt) || pt.length < 3) return pt;
            let out = [shiftTransverseX(Number(pt[0]) || 0), Number(pt[1]) || 0, Number(pt[2]) || 0];
            if (Math.abs(deltaSlopeMm) >= 0.05) {
                const sProj = out[1] * Na__DlRoofVent__DOWN_SLOPE_SU[1] + out[2] * Na__DlRoofVent__DOWN_SLOPE_SU[2];
                if (sProj > midSlopeProj) {
                    out = Na__DlRoofVent__AddSlopeDelta(out, deltaSlopeMm);
                }
            }
            return out;
        };

        const rev02KerbSweeps = Na__DlRoofVent__BuildRev02KerbRailSweeps(datumOriginSu, halfW, deltaSlopeMm, R, kerbEndMm);

        if (existingSweepCount > 0) {
            for (let i = 0; i < rawNodes.length; i++) {
                const n = rawNodes[i];
                if (!n || n.Node__Kind === 'SubAssemblyGroup' || n.Node__Kind === 'AnimatedSubAssembly') continue;
                const uid = String(n.Node__Uid || '');
                const ref = String(n.Node__RefValeId || '');
                if (
                    uid.startsWith('CFG-RV-') ||
                    uid.startsWith('SWP-KERB-BEAD-') ||
                    uid.startsWith('SWP-HOST-SEAL28-') ||
                    uid.startsWith('SWP-SASH-SEAL20-') ||
                    uid.startsWith('SWP-HOST-DGU-SEAL-') ||
                    uid.startsWith('SWP-SASH-DGU-SEAL-') ||
                    uid.startsWith('SWP-HOST-UFOAM-') ||
                    uid.startsWith('SWP-HOST-LFOAM-') ||
                    uid.startsWith('SWP-SASH-UFOAM-') ||
                    uid.startsWith('SWP-SASH-LFOAM-') ||
                    uid.startsWith('SWP-HOST-FOAM-') ||
                    uid.startsWith('SWP-SASH-FOAM-') ||
                    uid.startsWith('SWP-HOST-RDG-LEAD-') ||
                    uid.startsWith('SWP-HOST-RDG-FRONT-') ||
                    uid.startsWith('SWP-HOST-RDG-BLK') ||
                    uid.startsWith('SWP-HOST-GB-CORE-') ||
                    uid.startsWith('SWP-HOST-GB-TENON-') ||
                    uid.startsWith('SWP-HOST-GB-TRIM') ||
                    uid.startsWith('SWP-HOST-GB-CAP-') ||
                    uid.startsWith('SWP-SASH-CILL-DRIP') ||
                    uid.startsWith('PRT-44_1004-') ||
                    uid.startsWith('PRT-44_1006-')
                ) {
                    continue;
                }

                // Skip intermediate mullions, cable beads, secondary seals, glazing foams, ridge flashings/saddles/tenons, unbroken sash cill drip, sash end caps, DGUs, hinges, and opener sub-parts
                if (
                    ref === '44_2007' ||
                    ref === '44_2013' || ref === '44_2014' || ref === '44_2016' ||
                    ref === '44_2017' || ref === '44_2018' || ref === '44_2019' || ref === '44_2020' ||
                    ref === '44_2021' || ref === '44_2022' || ref === '44_2023' || ref === '44_2024' ||
                    ref === '47_2101' || ref === '47_2121' ||
                    ref === '44_1001' || ref === '44_1004' || ref === '44_1005' || ref === '44_1006'
                ) {
                    continue;
                }
                if (ref === '30_2071' || ref === '30_2072') continue;
                if (openerSets.etr.has(ref) || openerSets.manual.has(ref)) continue;

                if (n.Node__Kind === 'ProfileSweepInstance' && n.Node__Sweep) {
                    const swp = n.Node__Sweep;
                    // Rev 03 Item 1: Plumb-cut is baked into 44_2005 & 44_2009 2D contours; strip deprecated Sweep__SectionClipUMaxMm
                    delete swp.Sweep__SectionClipUMaxMm;
                    const sx  = Number((swp.Sweep__StartSuMm || [])[0]) || 0;
                    const ex  = Number((swp.Sweep__EndSuMm || [])[0]) || 0;
                    const isSlopeGlazeBar = Math.abs(ex - sx) < 5.0
                        && (ref === '45_2011' || ref === '45_2031' || ref === '45_2032' || ref === '45_2033' || ref === '45_2021');
                    if (isSlopeGlazeBar) continue;

                    // Rev 02 Item 3: Upgrade all 4 kerb frame sweeps to 45-deg mitre + outer glaze-bar-trim clamp shoulders
                    if (uid === 'SWP-KERB-TOP-RAIL' || ref === '44_2002') {
                        n.Node__RefValeId = topRailRefId;
                        n.Node__Sweep     = rev02KerbSweeps.topRail;
                        nextNodes.push(n);
                        continue;
                    }
                    if (uid === 'SWP-KERB-BOTTOM-RAIL' || ref === '44_2003') {
                        n.Node__Sweep = rev02KerbSweeps.bottomRail;
                        if (intoEaves) {
                            n.Node__RefValeId = bottomRailRefId;
                            n.Node__Label     = 'Kerb Bottom Rail, Into Eaves (' + R.intoEavesBottomRailMm + ' mm, 44_2003)';
                        }
                        nextNodes.push(n);
                        continue;
                    }
                    if (uid === 'SWP-KERB-STILE-LEFT' || (ref === '44_2001' && sx < 0)) {
                        n.Node__Sweep = rev02KerbSweeps.stileLeft;
                        nextNodes.push(n);
                        continue;
                    }
                    if (uid === 'SWP-KERB-STILE-RIGHT' || (ref === '44_2001' && sx > 0)) {
                        n.Node__Sweep = rev02KerbSweeps.stileRight;
                        nextNodes.push(n);
                        continue;
                    }

                    swp.Sweep__StartSuMm = adjustPointForSize(swp.Sweep__StartSuMm);
                    swp.Sweep__EndSuMm   = adjustPointForSize(swp.Sweep__EndSuMm);
                    if (swp.Sweep__StartCutPlane && Array.isArray(swp.Sweep__StartCutPlane.PointSuMm)) {
                        swp.Sweep__StartCutPlane.PointSuMm = adjustPointForSize(swp.Sweep__StartCutPlane.PointSuMm);
                    }
                    if (swp.Sweep__EndCutPlane && Array.isArray(swp.Sweep__EndCutPlane.PointSuMm)) {
                        swp.Sweep__EndCutPlane.PointSuMm = adjustPointForSize(swp.Sweep__EndCutPlane.PointSuMm);
                    }
                    if (swp.Sweep__StartClampPlane && Array.isArray(swp.Sweep__StartClampPlane.PointSuMm)) {
                        swp.Sweep__StartClampPlane.PointSuMm = adjustPointForSize(swp.Sweep__StartClampPlane.PointSuMm);
                    }
                    if (swp.Sweep__EndClampPlane && Array.isArray(swp.Sweep__EndClampPlane.PointSuMm)) {
                        swp.Sweep__EndClampPlane.PointSuMm = adjustPointForSize(swp.Sweep__EndClampPlane.PointSuMm);
                    }
                    nextNodes.push(n);
                } else {
                    // Discrete context components (e.g. outer flanking 45_1001 end caps or 47_10xx ridge blocks)
                    const posX = Math.abs(Number((n.Node__PositionSuMm || [])[0]) || 0);
                    if (ref === '45_1001' && posX < halfW0 * 0.80) continue;
                    if (Array.isArray(n.Node__PositionSuMm)) {
                        n.Node__PositionSuMm = adjustPointForSize(n.Node__PositionSuMm);
                    }
                    nextNodes.push(n);
                }
            }
        } else {
            const builtSweeps = Na__DlRoofVent__BuildCanonicalSweeps(
                datumOriginSu, halfW, upSlopeMm, topRailRefId, hostUid, kerbUid, sashUid, derivedAsst, R, bottomRailRefId, kerbEndMm
            );
            for (let s = 0; s < builtSweeps.length; s++) nextNodes.push(builtSweeps[s]);
        }

        // 4A-2. Emit Left and Right Notched End Extensions on 44_2006 Kerb Cill Weather Bar to Meet Flanking Rafter Webs
        const cillEndNodes = Na__DlRoofVent__BuildCillBarEndExtensionNodes(nextNodes, halfW, kerbUid, derivedAsst);
        for (let ce = 0; ce < cillEndNodes.length; ce++) nextNodes.push(cillEndNodes[ce]);

        // 4B. Rev 02 Item 4: Emit Seated Twin-Reed Cable Channel Cover Bead (44_2016) Across All 4 Kerb Rails
        if (derivedAsst['44_2016'] || templates.cableBead) {
            const beadNodes = Na__DlRoofVent__BuildRev02CableBeadNodes(datumOriginSu, halfW, deltaSlopeMm, isManual, kerbUid, R);
            for (let bn = 0; bn < beadNodes.length; bn++) nextNodes.push(beadNodes[bn]);
        }

        // 4C. Rev 02 Item 2: Emit Sash Perimeter Extrusion Rolled End Caps (PRT-44_1005-01 & PRT-44_1005-02)
        if (derivedAsst['44_1005'] || templates.sashEndCap) {
            const xCapPos  = Na__DlRoofVent__Round4(halfW - 54.0);
            const dsCapPos = 674.351 + deltaSlopeMm;
            nextNodes.push({
                Node__Uid             : 'PRT-44_1005-01',
                Node__ParentUid       : sashUid,
                Node__Kind            : 'ComponentInstance',
                Node__RefValeId       : '44_1005',
                Node__Label           : 'Left Sash Extrusion Rolled End Cap (44_1005)',
                Node__Quantity        : 1,
                Node__PositionSuMm    : Na__DlRoofVent__PointAtXuv(datumOriginSu, -xCapPos, -dsCapPos, 67.3731),
                Node__RotationSuDeg   : [Na__DlRoofVent__PITCH_DEG, 0.0, 0.0],
                Node__Scale           : [1.0, 1.0, 1.0],
                Node__ExplodeOffsetMm : [-138.6, -95.0, 35.0]
            });
            nextNodes.push({
                Node__Uid             : 'PRT-44_1005-02',
                Node__ParentUid       : sashUid,
                Node__Kind            : 'ComponentInstance',
                Node__RefValeId       : '44_1005',
                Node__Label           : 'Right Sash Extrusion Rolled End Cap (44_1005)',
                Node__Quantity        : 1,
                Node__PositionSuMm    : Na__DlRoofVent__PointAtXuv(datumOriginSu, xCapPos, -dsCapPos, 67.3731),
                Node__RotationSuDeg   : [Na__DlRoofVent__PITCH_DEG, 0.0, 0.0],
                Node__Scale           : [1.0, 1.0, 1.0],
                Node__ExplodeOffsetMm : [138.6, -95.0, 35.0]
            });
        }

        // 5. Generate (N - 1) Intermediate Sash Mullions (44_2013 + 44_2014) & Stopped Under RL GBs, on the vent's
        //    stations (equal bays, or a host's BayWidthsMm: DATUM D26 final)
        const stations  = Na__DlRoofVent__VentStations(rawBundle.record, params);
        const mullionXs = stations.mullionXs;
        const openerX   = stations.midX;                                         // <-- the opener and the middle hinge sit on the middle station
        const atOpenerX = (p) => (openerX === 0.0 ? p : [Na__DlRoofVent__Round4(Number(p[0]) + openerX), p[1], p[2]]);

        const setSweepAtX = (tmplSweep, xTarget, applyBotDelta, applyBothDelta) => {
            const swp = JSON.parse(JSON.stringify(tmplSweep));
            const upd = (pt, forceDelta) => {
                if (!Array.isArray(pt)) return pt;
                let p = [xTarget, Number(pt[1]) || 0, Number(pt[2]) || 0];
                if (Math.abs(deltaSlopeMm) >= 0.05) {
                    const sProj = p[1] * Na__DlRoofVent__DOWN_SLOPE_SU[1] + p[2] * Na__DlRoofVent__DOWN_SLOPE_SU[2];
                    if (forceDelta || (applyBotDelta && sProj > midSlopeProj)) {
                        p = Na__DlRoofVent__AddSlopeDelta(p, deltaSlopeMm);
                    }
                }
                return p;
            };
            swp.Sweep__StartSuMm = upd(swp.Sweep__StartSuMm, applyBothDelta);
            swp.Sweep__EndSuMm   = upd(swp.Sweep__EndSuMm, applyBothDelta);
            if (swp.Sweep__StartCutPlane && swp.Sweep__StartCutPlane.PointSuMm) {
                swp.Sweep__StartCutPlane.PointSuMm = upd(swp.Sweep__StartCutPlane.PointSuMm, applyBothDelta);
            }
            if (swp.Sweep__EndCutPlane && swp.Sweep__EndCutPlane.PointSuMm) {
                swp.Sweep__EndCutPlane.PointSuMm = upd(swp.Sweep__EndCutPlane.PointSuMm, applyBothDelta);
            }
            if (swp.Sweep__StartClampPlane && swp.Sweep__StartClampPlane.PointSuMm) {
                swp.Sweep__StartClampPlane.PointSuMm = upd(swp.Sweep__StartClampPlane.PointSuMm, applyBothDelta);
            }
            if (swp.Sweep__EndClampPlane && swp.Sweep__EndClampPlane.PointSuMm) {
                swp.Sweep__EndClampPlane.PointSuMm = upd(swp.Sweep__EndClampPlane.PointSuMm, applyBothDelta);
            }
            return swp;
        };

        for (let m = 0; m < mullionXs.length; m++) {
            const xMul   = mullionXs[m];
            const idxStr = String(m + 1).padStart(2, '0');

            // 5A. Sash Mullion Exterior Aluminium Cap (44_2013)
            if (derivedAsst['44_2013'] || templates.mullionCap) {
                const swpCap = templates.mullionCap && templates.mullionCap.Node__Sweep
                    ? setSweepAtX(templates.mullionCap.Node__Sweep, xMul, true, false)
                    : {
                        Sweep__StartSuMm         : Na__DlRoofVent__PointAtXuv(datumOriginSu, xMul, -56.0, 0.0),
                        Sweep__EndSuMm           : Na__DlRoofVent__PointAtXuv(datumOriginSu, xMul, -674.301 - deltaSlopeMm, 0.0),
                        Sweep__UpSuVector        : Na__DlRoofVent__ROOF_NORMAL_SU.slice(),
                        Sweep__DatumOffsetMm     : [0.0, 0.0],
                        Sweep__FlipAcrossX       : false,
                        Sweep__ShowStartCapEdges : true,
                        Sweep__ShowEndCapEdges   : true
                    };
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-MULLION-CAP-' + idxStr,
                    Node__ParentUid       : sashUid,
                    Node__Kind            : 'ProfileSweepInstance',
                    Node__RefValeId       : '44_2013',
                    Node__Label           : 'Vent Sash Intermediate Mullion Cap #' + (m + 1) + ' (26x35 Ali)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : [0.0, 0.0, 0.0],
                    Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, 155.0],
                    Node__Sweep           : swpCap
                });
            }

            // 5B. Sash Mullion Dry-Fit Timber Glazing Bead (44_2014)
            if (derivedAsst['44_2014'] || templates.mullionBead) {
                const swpBead = templates.mullionBead && templates.mullionBead.Node__Sweep
                    ? setSweepAtX(templates.mullionBead.Node__Sweep, xMul, true, false)
                    : {
                        Sweep__StartSuMm         : Na__DlRoofVent__PointAtXuv(datumOriginSu, xMul, -80.0, 0.0),
                        Sweep__EndSuMm           : Na__DlRoofVent__PointAtXuv(datumOriginSu, xMul, -(R.kerbTopRailMm + R.kerbClearMm) - deltaSlopeMm, 0.0),
                        Sweep__UpSuVector        : Na__DlRoofVent__ROOF_NORMAL_SU.slice(),
                        Sweep__DatumOffsetMm     : [0.0, 0.0],
                        Sweep__FlipAcrossX       : false,
                        Sweep__ShowStartCapEdges : true,
                        Sweep__ShowEndCapEdges   : true
                    };
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-MULLION-BEAD-' + idxStr,
                    Node__ParentUid       : sashUid,
                    Node__Kind            : 'ProfileSweepInstance',
                    Node__RefValeId       : '44_2014',
                    Node__Label           : 'Vent Sash Intermediate Mullion Bead #' + (m + 1) + ' (26x18 Timber)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : [0.0, 0.0, 0.0],
                    Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, 95.0],
                    Node__Sweep           : swpBead
                });
            }

            // 5C. Stopped Under-Vent Roof Glaze Bar ("Under RL GB": Core + Trim + Cap); none below an into-eaves vent
            if (intoEaves) {
                // nothing below the vent
            } else if (templates.underGbSweeps.length > 0) {
                for (let g = 0; g < templates.underGbSweeps.length; g++) {
                    const tGb = templates.underGbSweeps[g];
                    const ref = tGb.Node__RefValeId;
                    nextNodes.push({
                        Node__Uid             : 'CFG-RV-UNDER-GB-' + ref + '-' + idxStr,
                        Node__ParentUid       : tGb.Node__ParentUid || hostUid,
                        Node__Kind            : 'ProfileSweepInstance',
                        Node__RefValeId       : ref,
                        Node__Label           : 'Stopped Under-Vent Glaze Bar #' + (m + 1) + ' (' + ref + ')',
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [0.0, 0.0, 0.0],
                        Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : tGb.Node__ExplodeOffsetMm || [0.0, -90.0, -45.0],
                        Node__Sweep           : setSweepAtX(tGb.Node__Sweep, xMul, true, true)
                    });
                }
            } else {
                const startUnder = Na__DlRoofVent__PointAtXuv(datumOriginSu, xMul, -R.kerbTotalMm - deltaSlopeMm, 0.0);
                const endUnder   = templates.eavesEndPt
                    ? Na__DlRoofVent__AddSlopeDelta([xMul, templates.eavesEndPt[1], templates.eavesEndPt[2]], deltaSlopeMm)
                    : Na__DlRoofVent__PointAtXuv(datumOriginSu, xMul, -980.0 - deltaSlopeMm, 0.0);
                const trimRef    = derivedAsst['45_2031'] ? '45_2031' : '45_2032';

                [
                    ['45_2011', 'Core', [0.0, -85.0, -35.0]],
                    [trimRef,   'Trim', [0.0, -85.0, -75.0]],
                    ['45_2021', 'Cap',  [0.0, -85.0, 35.0]]
                ].forEach(([refId, partRole, expOff]) => {
                    if (Object.keys(derivedAsst).length > 0 && !derivedAsst[refId]) return;
                    nextNodes.push({
                        Node__Uid             : 'CFG-RV-UNDER-GB-' + partRole.toUpperCase() + '-' + idxStr,
                        Node__ParentUid       : hostUid,
                        Node__Kind            : 'ProfileSweepInstance',
                        Node__RefValeId       : refId,
                        Node__Label           : 'Stopped Under-Vent Glaze Bar #' + (m + 1) + ' ' + partRole,
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [0.0, 0.0, 0.0],
                        Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : expOff,
                        Node__Sweep           : {
                            Sweep__StartSuMm         : startUnder.slice(),
                            Sweep__EndSuMm           : endUnder.slice(),
                            Sweep__UpSuVector        : Na__DlRoofVent__ROOF_NORMAL_SU.slice(),
                            Sweep__DatumOffsetMm     : [0.0, 0.0],
                            Sweep__FlipAcrossX       : false,
                            Sweep__ShowStartCapEdges : true,
                            Sweep__ShowEndCapEdges   : true
                        }
                    });
                });
            }

            const gbCapTmpl = templates.underGbEndCap || templates.flankGbEndCap;
            if (gbCapTmpl && !intoEaves) {
                const ecPos = adjustPointForSize([xMul, gbCapTmpl.Node__PositionSuMm[1], gbCapTmpl.Node__PositionSuMm[2]]);
                ecPos[0] = xMul;
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-UNDER-GB-ENDCAP-' + idxStr,
                    Node__ParentUid       : gbCapTmpl.Node__ParentUid || hostUid,
                    Node__Kind            : gbCapTmpl.Node__Kind || 'ComponentInstance',
                    Node__RefValeId       : '45_1001',
                    Node__Label           : 'Stopped Under-Vent Glaze Bar End Cap #' + (m + 1),
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : ecPos,
                    Node__RotationSuDeg   : gbCapTmpl.Node__RotationSuDeg || [0.0, -22.5, 90.0],
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, -178.7, -56.8]
                });
            }
        }

        // 6. Generate N Stepped Vent Sash DGUs (44_1001), Fixed Host Lower DGUs (44_1004, Item 3),
        //    DGU Concave Secondary Edge Seals (44_2017 & 44_2018, Item 2), and Glazing Foam Strips (44_2019 & 44_2020, Item 4)
        const barStations   = stations.barStations;
        const baySashSpans  = [];
        const dguSealNodes  = [];
        const hasSeal28Prof = Boolean(derivedAsst['44_2017'] || Object.keys(derivedAsst).length === 0);
        const hasSeal20Prof = Boolean(derivedAsst['44_2018'] || Object.keys(derivedAsst).length === 0);
        const hasFoamProfs  = Boolean((derivedAsst['44_2019'] && derivedAsst['44_2020']) || Object.keys(derivedAsst).length === 0);

        for (let b = 0; b < bays; b++) {
            const idxStr    = String(b + 1).padStart(2, '0');
            const bayNum    = b + 1;
            const xLeftBar  = barStations[b];
            const xRightBar = barStations[b + 1];

            // 6A. Stepped 20.4 mm Sash DGU (44_1001): 70.5 mm outer offset, 3.5 mm mullion half-gap (2.0 mm rebate gap)
            const sashGlassL = Na__DlRoofVent__Round4((b === 0) ? (xLeftBar + C.outerDguOffsetFromBarMm) : (xLeftBar + C.mullionDguHalfGapMm));
            const sashGlassR = Na__DlRoofVent__Round4((b === bays - 1) ? (xRightBar - C.outerDguOffsetFromBarMm) : (xRightBar - C.mullionDguHalfGapMm));
            const sashPaneW  = Na__DlRoofVent__Round4(Math.max(60.0, sashGlassR - sashGlassL));
            const sashMidX   = Na__DlRoofVent__Round4(0.5 * (sashGlassL + sashGlassR));
            baySashSpans.push({ sashGlassL : sashGlassL, sashGlassR : sashGlassR });

            if (derivedAsst['44_1001'] || templates.sashDguNode) {
                let dguRef       = '44_1001';
                let dguFlatLocal = true;
                if (derivedAsst['44_1001']) {
                    const g0 = derivedAsst['44_1001'].DetailAsset__Record__Geometry3d;
                    const v0 = (g0 && Array.isArray(g0.Geometry__VerticesMm)) ? g0.Geometry__VerticesMm : [];
                    if (v0.length > 0) {
                        let xMin = Infinity;
                        let xMax = -Infinity;
                        let zMin = Infinity;
                        let zMax = -Infinity;
                        for (let vi = 0; vi < v0.length; vi++) {
                            if (v0[vi][0] < xMin) xMin = v0[vi][0];
                            if (v0[vi][0] > xMax) xMax = v0[vi][0];
                            if (v0[vi][2] < zMin) zMin = v0[vi][2];
                            if (v0[vi][2] > zMax) zMax = v0[vi][2];
                        }
                        dguFlatLocal = (zMax - zMin) < 45.0 && Math.abs(zMin) < 10.0;
                        if (Math.abs((xMax - xMin) - sashPaneW) > 0.05 || Math.abs(deltaSlopeMm) > 0.05) {
                            dguRef = '44_1001__CFG_W' + Math.round(sashPaneW * 10) + '_S' + Math.round(deltaSlopeMm);
                            if (!derivedAsst[dguRef]) {
                                derivedAsst[dguRef] = Na__DlRoofVent__BuildSizedDguAsset(derivedAsst['44_1001'], sashPaneW, deltaSlopeMm);
                            }
                        }
                    }
                }
                const basePos = dguFlatLocal
                    ? Na__DlRoofVent__PointAtXuv(datumOriginSu, sashMidX, -(C.sashDguInnerStepDsMm + deltaSlopeMm), C.sashDguSeatVMm)
                    : ((templates.sashDguNode && Array.isArray(templates.sashDguNode.Node__PositionSuMm))
                        ? Na__DlRoofVent__AddSlopeDelta([sashMidX, templates.sashDguNode.Node__PositionSuMm[1], templates.sashDguNode.Node__PositionSuMm[2]], deltaSlopeMm)
                        : [sashMidX, 0.0, 0.0]);
                const baseRot = dguFlatLocal
                    ? [Na__DlRoofVent__PITCH_DEG, 0.0, 0.0]
                    : ((templates.sashDguNode && Array.isArray(templates.sashDguNode.Node__RotationSuDeg))
                        ? templates.sashDguNode.Node__RotationSuDeg
                        : [0.0, 0.0, 0.0]);
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-SASH-DGU-' + idxStr,
                    Node__ParentUid       : sashUid,
                    Node__Kind            : 'ComponentInstance',
                    Node__RefValeId       : dguRef,
                    Node__Label           : '20.4mm Stepped Roof Vent DGU (Bay ' + bayNum + ' - ' + Math.round(sashPaneW) + 'mm)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : basePos,
                    Node__RotationSuDeg   : baseRot,
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [Na__DlRoofVent__Round3(sashMidX * 0.12), 0.0, 210.0]
                });
            }

            // 6B. Fixed Lower 28.4 mm Host Roof DGU (44_1004, Rev 03 Item 3): 4.5 mm bar half-gap (2.5 mm web + 2.0 mm gap), v = +7.10 mm, Scale = [1, 1, 1]
            const hostGlassL = Na__DlRoofVent__Round4(xLeftBar + C.hostDguHalfGapMm);
            const hostGlassR = Na__DlRoofVent__Round4(xRightBar - C.hostDguHalfGapMm);
            const hostPaneW  = Na__DlRoofVent__Round4(Math.max(60.0, hostGlassR - hostGlassL));
            const hostMidX   = Na__DlRoofVent__Round4(0.5 * (hostGlassL + hostGlassR));

            if (!intoEaves && (derivedAsst['44_1004'] || templates.hostDguNode)) {
                let hDguRef    = '44_1004';
                let hFlatLocal = true;
                if (derivedAsst['44_1004']) {
                    const g0 = derivedAsst['44_1004'].DetailAsset__Record__Geometry3d;
                    const v0 = (g0 && Array.isArray(g0.Geometry__VerticesMm)) ? g0.Geometry__VerticesMm : [];
                    if (v0.length > 0) {
                        let xMin = Infinity;
                        let xMax = -Infinity;
                        let yMin = Infinity;
                        let yMax = -Infinity;
                        let zMin = Infinity;
                        let zMax = -Infinity;
                        for (let vi = 0; vi < v0.length; vi++) {
                            if (v0[vi][0] < xMin) xMin = v0[vi][0];
                            if (v0[vi][0] > xMax) xMax = v0[vi][0];
                            if (v0[vi][1] < yMin) yMin = v0[vi][1];
                            if (v0[vi][1] > yMax) yMax = v0[vi][1];
                            if (v0[vi][2] < zMin) zMin = v0[vi][2];
                            if (v0[vi][2] > zMax) zMax = v0[vi][2];
                        }
                        hFlatLocal = (zMax - zMin) < 45.0 && Math.abs(zMin) < 5.0;
                        if (Math.abs((xMax - xMin) - hostPaneW) > 0.05 || (hFlatLocal && Math.abs((yMax - yMin) - R.hostPaneSlopeLengthMm) > 0.05)) {
                            hDguRef = '44_1004__CFG_W' + Math.round(hostPaneW * 10);
                            if (!derivedAsst[hDguRef]) {
                                derivedAsst[hDguRef] = Na__DlRoofVent__BuildSizedDguAsset(derivedAsst['44_1004'], hostPaneW, 0.0, R.hostPaneSlopeLengthMm);
                            }
                        }
                    }
                }
                const hBasePos = hFlatLocal
                    ? Na__DlRoofVent__PointAtXuv(datumOriginSu, hostMidX, -(R.hostPaneHeadDsMm + deltaSlopeMm), C.hostDguSeatVMm)
                    : Na__DlRoofVent__AddSlopeDelta([hostMidX, 0.0, 0.0], deltaSlopeMm);
                const hBaseRot = hFlatLocal ? [Na__DlRoofVent__PITCH_DEG, 0.0, 0.0] : [0.0, 0.0, 0.0];
                nextNodes.push({
                    Node__Uid             : 'PRT-44_1004-' + idxStr,
                    Node__ParentUid       : hostUid,
                    Node__Kind            : 'ComponentInstance',
                    Node__RefValeId       : hDguRef,
                    Node__Label           : '28.4mm Fixed Lower Roof DGU (Bay ' + bayNum + ' - ' + Math.round(hostPaneW) + 'mm)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : hBasePos,
                    Node__RotationSuDeg   : hBaseRot,
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [Na__DlRoofVent__Round3(hostMidX * 0.35), -116.9, -44.4]
                });
            }

            // 6C. Rev 03 Item 2: Clockwise 45-Deg Mitred DGU Concave Secondary Edge Seals (44_2017 & 44_2018)
            if (hasSeal28Prof && !intoEaves) {
                const hostSealFrame = Na__DlRoofVent__BuildClockwiseMitredSealFrameNodes(
                    datumOriginSu,
                    'SWP-HOST-SEAL28-B' + bayNum,
                    hostUid,
                    '44_2017',
                    '28.4mm Fixed Roof DGU Secondary Edge Seal (Bay ' + bayNum,
                    hostGlassL,
                    hostGlassR,
                    R.hostPaneHeadDsMm + deltaSlopeMm,
                    R.hostPaneHeadDsMm + R.hostPaneSlopeLengthMm + deltaSlopeMm,
                    21.5,
                    [Na__DlRoofVent__Round3(hostMidX * 0.35), -116.9, -44.4]
                );
                for (let sf = 0; sf < hostSealFrame.length; sf++) dguSealNodes.push(hostSealFrame[sf]);
            }
            if (hasSeal20Prof) {
                const sashSealFrame = Na__DlRoofVent__BuildClockwiseMitredSealFrameNodes(
                    datumOriginSu,
                    'SWP-SASH-SEAL20-B' + bayNum,
                    sashUid,
                    '44_2018',
                    '20.4mm Stepped Sash DGU Secondary Edge Seal (Bay ' + bayNum,
                    sashGlassL,
                    sashGlassR,
                    C.sashDguHeadDsMm,
                    C.sashDguInnerStepDsMm + deltaSlopeMm,
                    67.3731,
                    [Na__DlRoofVent__Round3(sashMidX * 0.12), 0.0, 200.0]
                );
                for (let sf = 0; sf < sashSealFrame.length; sf++) dguSealNodes.push(sashSealFrame[sf]);
            }
        }

        for (let dsIdx = 0; dsIdx < dguSealNodes.length; dsIdx++) {
            nextNodes.push(dguSealNodes[dsIdx]);
        }

        // 6D. Rev 03 Item 4: Upper Foam Tape (44_2019) & Lower 4-Ribbed Soft Glazing Foam Strip (44_2020) Sweeps
        if (hasFoamProfs) {
            const foamNodes = Na__DlRoofVent__BuildRev03GlazingFoamNodes(
                datumOriginSu, halfW, deltaSlopeMm, mullionXs, baySashSpans, hostUid, sashUid, R, intoEaves
            );
            for (let fn = 0; fn < foamNodes.length; fn++) nextNodes.push(foamNodes[fn]);
        }

        // 7. Mount Top-Hung Concealed Hinges (30_2071 Kerb Leaf + 30_2072 Sash Leaf) on the SetOut__Hinges stations
        //    (DATUM D29: 2 pairs, plus the middle station for a count in MiddleHingeBays)
        //    plus Rev 04 Item 4 Unbroken Sash Cill Drip (44_2007) & Items 5/6/7/9/10 Watertight Ridge Flashing, Saddles & Tenons
        const slopeFrameRot = [Na__DlRoofVent__PITCH_DEG, 0.0, 0.0];
        const hingeXs       = stations.hingeXs;

        if (derivedAsst['44_2007'] || Object.keys(derivedAsst).length === 0) {
            nextNodes.push(Na__DlRoofVent__BuildRev04UnbrokenSashCillDripNode(datumOriginSu, halfW, deltaSlopeMm, sashUid, R));
        }

        const rev04RidgeNodes = Na__DlRoofVent__BuildRev04RidgeAndFlankingNodes(
            datumOriginSu, ridgeDatumSu, halfW, deltaSlopeMm, hingeXs, templates.eavesEndPt, hostUid, derivedAsst, R
        );
        for (let rnIdx = 0; rnIdx < rev04RidgeNodes.length; rnIdx++) {
            nextNodes.push(rev04RidgeNodes[rnIdx]);
        }

        for (let h = 0; h < hingeXs.length; h++) {
            const xH     = hingeXs[h];
            const idxStr = String(h + 1).padStart(2, '0');
            const hPos   = [xH, pivSu[1], pivSu[2]];

            if (derivedAsst['30_2071'] || templates.hingeKerb) {
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-HINGE-KERB-' + idxStr,
                    Node__ParentUid       : kerbUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2071',
                    Node__Label           : 'Top-Hung Roof Vent Hinge Kerb Leaf #' + (h + 1),
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : templates.hingeKerb ? [xH, templates.hingeKerb.Node__PositionSuMm[1], templates.hingeKerb.Node__PositionSuMm[2]] : hPos.slice(),
                    Node__RotationSuDeg   : (templates.hingeKerb && templates.hingeKerb.Node__RotationSuDeg) || slopeFrameRot.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 40.0, -30.0]
                });
            }
            if (derivedAsst['30_2072'] || templates.hingeSash) {
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-HINGE-SASH-' + idxStr,
                    Node__ParentUid       : sashUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2072',
                    Node__Label           : 'Top-Hung Roof Vent Hinge Sash Leaf #' + (h + 1),
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : templates.hingeSash ? [xH, templates.hingeSash.Node__PositionSuMm[1], templates.hingeSash.Node__PositionSuMm[2]] : hPos.slice(),
                    Node__RotationSuDeg   : (templates.hingeSash && templates.hingeSash.Node__RotationSuDeg) || slopeFrameRot.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 20.0, 55.0]
                });
            }
        }

        // 8. Mount Active Opener Mechanism (ETR Chain Actuator vs Manual Brass Screwjack) & Closed-Loop Solver Block
        const mechanisms = [];
        let activeOpenerCalloutUid    = null;
        let activeOpenerCalloutAnchor = null;

        // 8-1. The sash seat over the host glass (DATUM D30): the turn comes from the sash as built so far; the opener
        //      is set out on the middle station and aimed at the seated clevis; every sash node turns after this section
        const seatGlassTopMm = Number.isFinite(params.HostGlassTopMm) ? params.HostGlassTopMm : R.hostGlassTopMm;
        const seat   = intoEaves ? null : Na__DlRoofVent__SashSeatTurn(R, nextNodes, derivedAsst, sashUid, datumOriginSu, pivSu, barStations, deltaSlopeMm, seatGlassTopMm);
        const seated = (p) => (seat ? Na__DlRoofVent__SeatPoint(seat, p) : p);

        if (!isManual) {
            const pTrunnionEtr = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.etrTrunnionUvMm[0] - deltaSlopeMm, C.etrTrunnionUvMm[1]);
            const pClevisEtr   = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.etrClevisClosedUvMm[0] - deltaSlopeMm, C.etrClevisClosedUvMm[1]);

            // 8A. CAD R8 Sash Cross-Member Bracket per bay count (SetOut__EtrBracketByBays: 44_1002 notched, 44_1003 gusseted)
            let r8Ref         = R.etrBracketByBays[bays];
            if (Object.keys(derivedAsst).length > 0 && !derivedAsst[r8Ref]) {
                r8Ref = derivedAsst['44_1002'] ? '44_1002' : (derivedAsst['44_1003'] ? '44_1003' : r8Ref);
            }
            const r8Tmpl = templates.etrNodesByRef.get(r8Ref) || templates.etrNodesByRef.get('44_1002') || templates.etrNodesByRef.get('44_1003') || null;
            if (derivedAsst[r8Ref] || r8Tmpl) {
                const r8Pos = atOpenerX(r8Tmpl && Array.isArray(r8Tmpl.Node__PositionSuMm)
                    ? Na__DlRoofVent__AddSlopeDelta([0.0, r8Tmpl.Node__PositionSuMm[1], r8Tmpl.Node__PositionSuMm[2]], deltaSlopeMm)
                    : Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.r8BracketMountUvMm[0] - deltaSlopeMm, C.r8BracketMountUvMm[1]));
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-SASH-R8-BRKT',
                    Node__ParentUid       : sashUid,
                    Node__Kind            : 'ComponentInstance',
                    Node__RefValeId       : r8Ref,
                    Node__Label           : r8Ref === '44_1002'
                        ? 'CAD R8 Notched 2-Bay Sash Actuator Bracket (150mm Ali)'
                        : 'CAD R8 Gusseted Sash Actuator Bracket (150mm Ali)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : r8Pos,
                    Node__RotationSuDeg   : (r8Tmpl && r8Tmpl.Node__RotationSuDeg) || slopeFrameRot.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, 65.0]
                });
            }

            // 8B. Left (-132.0 mm) & Right (+146.0 mm) Kerb Trunnion Brackets (30_2051 & 30_2052) in [22.5, 0, 0] slope frame
            [
                ['30_2051', 'CFG-RV-ETR-TRUN-L', 'ETR Left Kerb Trunnion Bracket',  C.etrTrunnionLeftXMm],
                ['30_2052', 'CFG-RV-ETR-TRUN-R', 'ETR Right Kerb Trunnion Bracket', C.etrTrunnionRightXMm]
            ].forEach(([refId, uid, lbl, defaultX]) => {
                const tmpl = templates.etrNodesByRef.get(refId);
                if (!derivedAsst[refId] && !tmpl) return;
                const basePos = atOpenerX(tmpl && Array.isArray(tmpl.Node__PositionSuMm)
                    ? Na__DlRoofVent__AddSlopeDelta(tmpl.Node__PositionSuMm.slice(), deltaSlopeMm)
                    : [defaultX, pTrunnionEtr[1], pTrunnionEtr[2]]);
                nextNodes.push({
                    Node__Uid             : uid,
                    Node__ParentUid       : kerbUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : refId,
                    Node__Label           : lbl,
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : basePos,
                    Node__RotationSuDeg   : slopeFrameRot.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [defaultX < 0 ? -45.0 : 45.0, 0.0, -75.0]
                });
            });

            // 8C. Pivoting ETR Motor Body (30_2053) & Sash Clevis Bracket (30_2056) Positions
            const motorUid   = 'CFG-RV-ETR-MOTOR';
            const motorTmpl  = templates.etrNodesByRef.get('30_2053');
            const motorPos   = atOpenerX(motorTmpl && Array.isArray(motorTmpl.Node__PositionSuMm)
                ? Na__DlRoofVent__AddSlopeDelta(motorTmpl.Node__PositionSuMm.slice(), deltaSlopeMm)
                : pTrunnionEtr.slice());

            const clevisUid  = 'CFG-RV-ETR-CLEVIS';
            const clevisTmpl = templates.etrNodesByRef.get('30_2056');
            const clevisRaw  = atOpenerX(clevisTmpl && Array.isArray(clevisTmpl.Node__PositionSuMm)
                ? Na__DlRoofVent__AddSlopeDelta(clevisTmpl.Node__PositionSuMm.slice(), deltaSlopeMm)
                : pClevisEtr.slice());                                          // <-- as drawn on the sash (the seat turns the node)
            const clevisPos  = seated(clevisRaw);                               // <-- where the seated sash holds it

            // Exact closed-pose ETR motor/chain X-rotation matching Modeller 5's -Y_local_SU chain & +Z_throat = +11.500 mm:
            //   R_x(psi_0 + 22.5 - 180.0 deg)  (= -83.8584 deg at standard set-out)
            const dEtrY0         = clevisPos[1] - motorPos[1];
            const dEtrZ0         = clevisPos[2] - motorPos[2];
            const duEtr0         = dEtrY0 * Na__DlRoofVent__UP_SLOPE_SU[1] + dEtrZ0 * Na__DlRoofVent__UP_SLOPE_SU[2];
            const dvEtr0         = dEtrY0 * Na__DlRoofVent__ROOF_NORMAL_SU[1] + dEtrZ0 * Na__DlRoofVent__ROOF_NORMAL_SU[2];
            const distEtr0       = Math.hypot(duEtr0, dvEtr0);
            const psi0Rad        = Math.atan2(dvEtr0, duEtr0) + Math.asin(
                Math.max(-1.0, Math.min(1.0, (-C.etrPerpEccentricityMm) / Math.max(1e-6, distEtr0)))
            );
            const etrClosedRotX  = Math.round((((psi0Rad * 180.0) / Math.PI) + Na__DlRoofVent__PITCH_DEG - 180.0) * 10000) / 10000;
            const etrChainFrameR = [etrClosedRotX, 0.0, 0.0];
            const dChain0Su      = [
                0.0,
                Math.cos(psi0Rad) * Na__DlRoofVent__UP_SLOPE_SU[1] + Math.sin(psi0Rad) * Na__DlRoofVent__ROOF_NORMAL_SU[1],
                Math.cos(psi0Rad) * Na__DlRoofVent__UP_SLOPE_SU[2] + Math.sin(psi0Rad) * Na__DlRoofVent__ROOF_NORMAL_SU[2]
            ];

            if (derivedAsst['30_2053'] || motorTmpl) {
                nextNodes.push({
                    Node__Uid             : motorUid,
                    Node__ParentUid       : kerbUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2053',
                    Node__Label           : 'ETR Chain Actuator Motor Casing (278mm)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : motorPos,
                    Node__RotationSuDeg   : etrChainFrameR.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 25.0, -135.0]
                });
            }

            // 8D. Sash Clevis Bracket (30_2056) inside VentSashLeaf at ROT_ETR_CLEVIS with [22.5, 0, 0] slope rotation
            if (derivedAsst['30_2056'] || clevisTmpl) {
                nextNodes.push({
                    Node__Uid             : clevisUid,
                    Node__ParentUid       : sashUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2056',
                    Node__Label           : 'ETR Sash Slotted Clevis Bracket',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : clevisRaw.slice(),
                    Node__RotationSuDeg   : slopeFrameRot.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, 35.0]
                });
            }

            // 8E. Chain Lead Nose Connector (30_2055) at ROT_ETR_CLEVIS (rear coupling pin at Y_local_SU = +16.50 mm)
            let leadUid    = null;
            const leadTmpl = templates.etrNodesByRef.get('30_2055');
            if (derivedAsst['30_2055'] || leadTmpl) {
                leadUid = 'CFG-RV-ETR-NOSE';
                nextNodes.push({
                    Node__Uid             : leadUid,
                    Node__ParentUid       : kerbUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2055',
                    Node__Label           : 'ETR Stainless Chain Lead Nose Connector',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : clevisPos.slice(),
                    Node__RotationSuDeg   : etrChainFrameR.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 10.0, -55.0]
                });
            }

            // 8F. Rigid Duplex Push-Chain Links (30_2054, 16 instances at 28.00 + k * 11.50 mm behind ROT_ETR_CLEVIS)
            const chainLinkUids = [];
            const baseLinkTmpl  = templates.etrLinks[0] || null;
            if (derivedAsst['30_2054'] || baseLinkTmpl) {
                const leadLen = leadUid ? C.etrLeadNoseLengthMm : 0.0;

                for (let k = 0; k < C.etrChainLinkCount; k++) {
                    const lUid   = 'CFG-RV-ETR-LINK-' + String(k + 1).padStart(2, '0');
                    const distBk = leadLen + (k + 1) * C.etrChainPitchMm;
                    const lPos   = [
                        clevisPos[0],
                        Na__DlRoofVent__Round3(clevisPos[1] - distBk * dChain0Su[1]),
                        Na__DlRoofVent__Round3(clevisPos[2] - distBk * dChain0Su[2])
                    ];
                    nextNodes.push({
                        Node__Uid             : lUid,
                        Node__ParentUid       : kerbUid,
                        Node__Kind            : 'ProductInstance',
                        Node__RefValeId       : '30_2054',
                        Node__Label           : 'ETR Rigid Stainless Push-Chain Link #' + (k + 1),
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : lPos,
                        Node__RotationSuDeg   : etrChainFrameR.slice(),
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : [0.0, 15.0, Na__DlRoofVent__Round3(-65.0 - k * 4.0)]
                    });
                    chainLinkUids.push(lUid);
                }
            }

            // 8G. Optional Exterior Rain Sensor & Vale 100-T Brass Thermostat (codes from SetOut__SensorAndControl)
            if (showSensors) {
                const sensRef  = R.rainSensorValeId;
                const ctrlRef  = R.thermostatValeId;
                const sensTmpl = templates.etrNodesByRef.get(sensRef);
                if (derivedAsst[sensRef] || sensTmpl) {
                    const sPos = sensTmpl && Array.isArray(sensTmpl.Node__PositionSuMm)
                        ? adjustPointForSize(sensTmpl.Node__PositionSuMm)
                        : Na__DlRoofVent__PointAtXuv(datumOriginSu, halfW - 54.0, -52.0, 95.45);
                    nextNodes.push({
                        Node__Uid             : 'CFG-RV-ETR-SENSOR',
                        Node__ParentUid       : sashUid,
                        Node__Kind            : 'ProductInstance',
                        Node__RefValeId       : sensRef,
                        Node__Label           : 'ETR Exterior Sash Rain Sensor',
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : sPos,
                        Node__RotationSuDeg   : (sensTmpl && sensTmpl.Node__RotationSuDeg) || slopeFrameRot.slice(),
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : [45.0, 0.0, 195.0]
                    });
                }

                const ctrlTmpl = templates.etrNodesByRef.get(ctrlRef);
                if (derivedAsst[ctrlRef] || ctrlTmpl) {
                    const cPos = ctrlTmpl && Array.isArray(ctrlTmpl.Node__PositionSuMm)
                        ? adjustPointForSize(ctrlTmpl.Node__PositionSuMm)
                        : Na__DlRoofVent__PointAtXuv(datumOriginSu, halfW + 115.0, -320.0, -140.0);
                    nextNodes.push({
                        Node__Uid             : 'CFG-RV-ETR-THERMOSTAT',
                        Node__ParentUid       : ctrlTmpl ? (ctrlTmpl.Node__ParentUid || kerbUid) : kerbUid,
                        Node__Kind            : 'ProductInstance',
                        Node__RefValeId       : ctrlRef,
                        Node__Label           : 'Vale 100-T Brass Digital Thermostat & Rain Controller',
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : cPos,
                        Node__RotationSuDeg   : (ctrlTmpl && ctrlTmpl.Node__RotationSuDeg) || [0.0, 0.0, 0.0],
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : [135.0, 0.0, -90.0]
                    });
                }
            }

            mechanisms.push({
                Mech__Id                   : 'MECH-RV-ETR',
                Mech__Type                 : 'EtrChainActuatorLinkage',
                Mech__CasementJointId      : casJoint.Joint__Id,
                Mech__MotorBodyNodeUid     : motorUid,
                Mech__SashBracketNodeUid   : clevisUid,
                Mech__ChainLeadNodeUid     : leadUid,
                Mech__ChainLinkNodeUids    : chainLinkUids,
                Mech__TrunnionPivotSuMm    : motorPos.slice(),
                Mech__SashClevisClosedSuMm : clevisPos.slice(),
                Mech__SashPinLocalSuMm     : [0.0, 0.0, 0.0],
                Mech__TrunnionAxisSuVector : [1.0, 0.0, 0.0],
                Mech__UpSlopeSuVector      : Na__DlRoofVent__UP_SLOPE_SU.slice(),
                Mech__PerpEccentricityMm   : C.etrPerpEccentricityMm,
                Mech__ChainPitchMm         : C.etrChainPitchMm,
                Mech__LeadNoseLengthMm     : leadUid ? C.etrLeadNoseLengthMm : 0.0,
                Mech__ThroatDistMm         : C.etrThroatDistMm,
                Mech__CasingRearLimitMm    : C.etrCasingRearLimitMm
            });
            activeOpenerCalloutUid    = motorUid;
            activeOpenerCalloutAnchor = motorPos.slice();
        } else {
            // Rev 04 Items 1 & 3: Dual-Stage Counter-Rotating Telescopic Manual Brass Winder (17.5 deg max) + Non-Spinning Upper Clevis Swivel Head (30_2061..2066)
            const pTrunnionMan = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.manTrunnionUvMm[0] - deltaSlopeMm, C.manTrunnionUvMm[1]);
            const pClevisMan   = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.manClevisClosedUvMm[0] - deltaSlopeMm, C.manClevisClosedUvMm[1]);

            const baseUid       = 'PRT-30_2061-01';
            const barrelUid     = 'PRT-30_2062-01';
            const rodUid        = 'PRT-30_2063-01';
            const innerRodUid   = 'PRT-30_2065-01';
            const swivelHeadUid = 'PRT-30_2066-01';
            const sashBrUid     = 'PRT-30_2064-01';

            const tBase       = templates.manNodesByRef.get('30_2061');
            const tBarrel     = templates.manNodesByRef.get('30_2062');
            const tRod        = templates.manNodesByRef.get('30_2063');
            const tInnerRod   = templates.manNodesByRef.get('30_2065');
            const tSwivelHead = templates.manNodesByRef.get('30_2066');
            const tSashBr     = templates.manNodesByRef.get('30_2064');

            const trunPos = atOpenerX(tBarrel && Array.isArray(tBarrel.Node__PositionSuMm)
                ? Na__DlRoofVent__AddSlopeDelta(tBarrel.Node__PositionSuMm.slice(), deltaSlopeMm)
                : pTrunnionMan.slice());
            const clevRaw = atOpenerX(tSashBr && Array.isArray(tSashBr.Node__PositionSuMm)
                ? Na__DlRoofVent__AddSlopeDelta(tSashBr.Node__PositionSuMm.slice(), deltaSlopeMm)
                : pClevisMan.slice());                                          // <-- as drawn on the sash (the seat turns the node)
            const clevPos = seated(clevRaw);                                    // <-- where the seated sash holds it

            const dManY0        = clevPos[1] - trunPos[1];
            const dManZ0        = clevPos[2] - trunPos[2];
            const duMan0        = dManY0 * Na__DlRoofVent__UP_SLOPE_SU[1] + dManZ0 * Na__DlRoofVent__UP_SLOPE_SU[2];
            const dvMan0        = dManY0 * Na__DlRoofVent__ROOF_NORMAL_SU[1] + dManZ0 * Na__DlRoofVent__ROOF_NORMAL_SU[2];
            const manPsi0Rad    = Math.atan2(dvMan0, duMan0);
            const manClosedRotX = Math.round((((manPsi0Rad * 180.0) / Math.PI) + Na__DlRoofVent__PITCH_DEG - 90.0) * 10000) / 10000;
            const manRodFrameR  = [manClosedRotX, 0.0, 0.0];

            if (derivedAsst['30_2061'] || tBase) {
                nextNodes.push({
                    Node__Uid             : baseUid,
                    Node__ParentUid       : kerbUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2061',
                    Node__Label           : 'Manual Brass Winder Kerb Gimbal Baseplate (30_2061)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : tBase && Array.isArray(tBase.Node__PositionSuMm)
                        ? atOpenerX(Na__DlRoofVent__AddSlopeDelta(tBase.Node__PositionSuMm.slice(), deltaSlopeMm))
                        : trunPos.slice(),
                    Node__RotationSuDeg   : slopeFrameRot.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, -35.0, -75.0]
                });
            }

            if (derivedAsst['30_2062'] || tBarrel) {
                nextNodes.push({
                    Node__Uid             : barrelUid,
                    Node__ParentUid       : kerbUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2062',
                    Node__Label           : 'Manual Brass Winder Trunnion Swivel Barrel (30_2062)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : trunPos.slice(),
                    Node__RotationSuDeg   : manRodFrameR.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, -15.0, -105.0]
                });
            }

            if (derivedAsst['30_2063'] || tRod) {
                nextNodes.push({
                    Node__Uid             : rodUid,
                    Node__ParentUid       : kerbUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2063',
                    Node__Label           : 'Manual 16mm Outer Brass Telescopic Threaded Tube & Winding Eye (30_2063)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : clevPos.slice(),
                    Node__RotationSuDeg   : manRodFrameR.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, -165.0]
                });
            }

            const hasInnerRod   = Boolean(derivedAsst['30_2065'] || tInnerRod);
            const hasSwivelHead = Boolean(derivedAsst['30_2066'] || tSwivelHead);
            if (hasInnerRod) {
                nextNodes.push({
                    Node__Uid             : innerRodUid,
                    Node__ParentUid       : kerbUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2065',
                    Node__Label           : 'Manual 10mm Inner Counter-Rotating Telescopic Brass Spindle (30_2065)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : clevPos.slice(),
                    Node__RotationSuDeg   : manRodFrameR.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, -95.0]
                });
            }

            if (hasSwivelHead) {
                nextNodes.push({
                    Node__Uid             : swivelHeadUid,
                    Node__ParentUid       : kerbUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2066',
                    Node__Label           : 'Manual Brass Winder Non-Spinning Upper Clevis Swivel Head (30_2066)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : clevPos.slice(),
                    Node__RotationSuDeg   : manRodFrameR.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, -35.0]
                });
            }

            if (derivedAsst['30_2064'] || tSashBr) {
                nextNodes.push({
                    Node__Uid             : sashBrUid,
                    Node__ParentUid       : sashUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2064',
                    Node__Label           : 'Manual Brass Winder Sash Pivot Bracket (30_2064)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : clevRaw.slice(),
                    Node__RotationSuDeg   : slopeFrameRot.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, 45.0]
                });
            }

            mechanisms.push({
                Mech__Id                     : 'MECH-RV-MANUAL',
                Mech__Type                   : 'ManualScrewjackLinkage',
                Mech__CasementJointId        : casJoint.Joint__Id,
                Mech__BaseGimbalNodeUid      : baseUid,
                Mech__OuterBarrelNodeUid     : barrelUid,
                Mech__ThreadedSpindleNodeUid : rodUid,
                Mech__InnerSpindleNodeUid    : hasInnerRod ? innerRodUid : null,
                Mech__SwivelHeadNodeUid      : hasSwivelHead ? swivelHeadUid : null,
                Mech__UpperSwivelHeadNodeUid : hasSwivelHead ? swivelHeadUid : null,
                Mech__SashClevisNodeUid      : sashBrUid,
                Mech__BasePivotSuMm          : trunPos.slice(),
                Mech__SashClevisClosedSuMm   : clevPos.slice(),
                Mech__SashPivotLocalSuMm     : [0.0, 0.0, 0.0],
                Mech__TrunnionAxisSuVector   : [1.0, 0.0, 0.0],
                Mech__UpSlopeSuVector        : Na__DlRoofVent__UP_SLOPE_SU.slice(),
                Mech__ThreadLeadMm           : C.manThreadLeadMm,
                Mech__Stage1Fraction         : 0.50,
                Mech__Stage2Fraction         : 0.50
            });
            activeOpenerCalloutUid    = rodUid;
            activeOpenerCalloutAnchor = trunPos.slice();
        }

        // 8-2. Seat every node of the sash group (DATUM D30; nothing when the sash already clears the host glass)
        if (seat) Na__DlRoofVent__SeatSashNodes(seat, nextNodes, sashUid);

        // 9. Apply DataLib v1.15.0 Finishes Across Derived Assets & Sweep Slot Maps
        Na__DlRoofVent__ApplyFinishes(derivedAsst, nextNodes, params);

        derivedDoc.DetailAssembly__Record__Nodes = nextNodes;
        kinBlk.Kinematics__Mechanisms            = mechanisms;

        // 10. Clamp Saved Scene Joint Poses to the Active Max Opening Angle (SetOut__MaxOpeningAngleDeg)
        const scenes = derivedDoc.DetailAssembly__Record__Scenes || [];
        const widthScale = Math.max(0.85, widthMm / Math.max(R.smallestEtrWidthMm, baseWidth0));
        for (let s = 0; s < scenes.length; s++) {
            const sc = scenes[s];
            if (!sc) continue;
            if (sc.Scene__JointPoses && typeof sc.Scene__JointPoses === 'object') {
                Object.keys(sc.Scene__JointPoses).forEach((jid) => {
                    const v = Number(sc.Scene__JointPoses[jid]);
                    if (Number.isFinite(v) && v > maxDeg) sc.Scene__JointPoses[jid] = maxDeg;
                });
            }
            if (widthScale > 1.08 && Array.isArray(sc.Scene__PositionMm) && Array.isArray(sc.Scene__TargetMm)) {
                sc.Scene__PositionMm = [
                    Math.round(sc.Scene__TargetMm[0] + (sc.Scene__PositionMm[0] - sc.Scene__TargetMm[0]) * widthScale),
                    Math.round(sc.Scene__TargetMm[1] + (sc.Scene__PositionMm[1] - sc.Scene__TargetMm[1]) * widthScale),
                    Math.round(sc.Scene__TargetMm[2] + (sc.Scene__PositionMm[2] - sc.Scene__TargetMm[2]) * widthScale)
                ];
            }
        }

        // 11. Keep Callout Target Node UIDs Valid Across Bay & Opener Switches
        const validUids    = new Set(nextNodes.map((n) => n.Node__Uid));
        const rawCallouts  = derivedDoc.DetailAssembly__Record__Callouts || [];
        const keptCallouts = [];
        for (let c = 0; c < rawCallouts.length; c++) {
            const cal = Object.assign({}, rawCallouts[c]);
            if (cal.Callout__TargetNodeUid && !validUids.has(cal.Callout__TargetNodeUid)) {
                if (/ACTUATOR|MOTOR|OPENER|WINDER|ETR|MANUAL/i.test(String(cal.Callout__Id || '') + ' ' + String(cal.Callout__Title || '')) && activeOpenerCalloutUid) {
                    cal.Callout__TargetNodeUid = activeOpenerCalloutUid;
                    cal.Callout__AnchorSuMm    = activeOpenerCalloutAnchor || cal.Callout__AnchorSuMm;
                    cal.Callout__Title         = isManual ? 'Manual Brass Screwjack Winder' : 'ETR Motorised Chain Actuator';
                } else {
                    cal.Callout__TargetNodeUid = sashUid;
                }
            }
            keptCallouts.push(cal);
        }
        if (seat) {
            const inSash = Na__DlRoofVent__SubtreeUids(nextNodes, sashUid);
            keptCallouts.forEach((cal) => {
                if (cal.Callout__TargetNodeUid && inSash.has(cal.Callout__TargetNodeUid) && Array.isArray(cal.Callout__AnchorSuMm) && cal.Callout__AnchorSuMm.length === 3) {
                    cal.Callout__AnchorSuMm = Na__DlRoofVent__SeatPoint(seat, cal.Callout__AnchorSuMm);
                }
            });
        }
        derivedDoc.DetailAssembly__Record__Callouts = keptCallouts;

        // 11-2. The record's kerb leaf must still be this builder's own measure: hosts read it there (DATUM D29 v1.47, v1.49)
        const leafDiffs = Na__DlRoofVent__HingeLeafRecordDiffs(R, Na__DlRoofVent__HingeLeafInVentFrame(R, derivedDoc, derivedAsst),
            Na__DlRoofVent__HingeLeafSectionInVentFrame(R, derivedDoc, derivedAsst));
        if (leafDiffs.length) {
            console.warn('RoofVentBuilder: the 44_3001 record\'s kerb leaf (SetOut__Hinges) no longer matches the leaf within ' + C.hingeLeafRecordTolMm
                + ' mm (DATUM D29), so a host reading it cuts its hinge bays in the wrong place: ' + leafDiffs.join('; '));
        }

        // 12. Roof pitch (PitchDeg): turn the vent about the ridge and bend the ridge lead (nothing at the canonical pitch)
        if (Math.abs(Number(params.PitchDeg) - R.canonicalPitchDeg) > 1e-9) {
            Na__DlRoofVent__RepitchBundle(derivedDoc, derivedAsst, R, Number(params.PitchDeg), rawBundle.record);
        }

        // 13. The ridge capping's hinge bays where the kerb leaf comes too close (DATUM D31: low pitches only)
        Na__DlRoofVent__CappingHingeBays(derivedDoc, derivedAsst, R, hingeXs);

        return Object.assign({}, rawBundle, {
            record           : derivedDoc,
            assets           : derivedAsst,
            appliedParams     : params,
            parameterSummary  : Na__DlRoofVent__SummarizeParams(params, rawBundle.record),
            unknownFinishKeys : Na__DlRoofVent__UnknownFinishKeys(rawBundle.record, params)
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlRoofVent__IsRoofVentAssembly,
        Na__DlRoofVent__IsRoofVentParams,
        Na__DlRoofVent__ReadSetOutRules,
        Na__DlRoofVent__ReadOpenerSets,
        Na__DlRoofVent__UnknownFinishKeys,
        Na__DlRoofVent__ComputeWidthBoundsMm,
        Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm,
        Na__DlRoofVent__ComputeRidgePlumbCutUMm,
        Na__DlRoofVent__BuildPitchFrame,
        Na__DlRoofVent__PitchMapPoint,
        Na__DlRoofVent__ParameterDefs,
        Na__DlRoofVent__Presets,
        Na__DlRoofVent__DefaultParams,
        Na__DlRoofVent__NormaliseParams,
        Na__DlRoofVent__VentStations,
        Na__DlRoofVent__HingeLeafInVentFrame,
        Na__DlRoofVent__HingeLeafSectionInVentFrame,
        Na__DlRoofVent__HingeLeafRecordDiffs,
        Na__DlRoofVent__SummarizeParams,
        Na__DlRoofVent__ApplyToBundle
    };

// endregion -------------------------------------------------------------------
