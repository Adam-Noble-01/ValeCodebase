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
//              1/2/3 bays, 475..1700 mm overall glaze-bar-centre widths, 79 vs
//              82 mm Top Rail options, ETR Chain Actuator (17.5 deg max) vs
//              Manual Brass Wind-Up Screwjack (12.5 deg max), optional rain
//              sensor & brass thermostat controls, and DataLib v1.15.0 finishes
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Never mutates the canonical SSOT bundle in memory or on disk.
// - Updates horizontal & flanking ProfileSweepInstance (Node__Sweep) paths and
//   45-degree mitre cut planes directly along the shared 22.5-degree Vale
//   03 - Datum plane without vertex-stretching discrete 30_20xx hardware.
// - Enforces Vale CAD rules verbatim (Dave Cheney 12-Jan-2018 note: 475 mm min
//   single ETR width to 1700 mm max overall width across outer glaze bar
//   centres; 900 mm = 2 x 450 mm default double vent).
// - Dynamically swaps CAD R8 sash cross-member bracket between 44_1002
//   (15 x 14.4 mm notched 2-bay bracket) and 44_1003 (gusseted 3-bay / 1-bay
//   bracket) and wires EtrChainActuatorLinkage or ManualScrewjackLinkage.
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

    // MasterSetOut__ValeRoofVent__v1_1 exact sagittal & transverse CAD constants (mm)
    const Na__DlRoofVent__CAD = Object.freeze({
        minSingleEtrWidthMm     : 475,
        minSingleManualWidthMm  : 380,
        minDoubleWidthMm        : 650,
        minTripleWidthMm        : 960,
        maxOverallWidthMm       : 1700,                                         // <-- Dave Cheney 12-Jan-2018 CAD limit across glaze bar centres
        defaultOverallWidthMm   : 900,                                          // <-- 2 x 450 mm workshop & CAD standard double vent
        defaultBarCentresMm     : 450,
        defaultUpSlopeMm        : 631,                                          // <-- 79 Top + 481 Clear + 71 Bottom = 631 mm external kerb
        minUpSlopeMm            : 550,
        maxUpSlopeMm            : 1400,
        hingeUvMm               : [-25.0, 90.0],                                // <-- ROT001__VentTopHinge in Top-Rail-Back (u, v) frame
        maxAngleEtrDeg          : 17.5,
        maxAngleManualDeg       : 17.5,                                         // <-- Rev 04 Item 1: widened Manual max opening angle matching ETR (17.5 deg)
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
        hostDguSlopeLengthMm    : 328.0,                                        // <-- Canonical 28.4 mm lower roof DGU slope depth (ds = 622.0..950.0 mm)
        hostDguHeadDsMm         : 622.0,                                        // <-- Fixed lower 28.4 mm DGU head edge station (0.10 mm clear of 44_2001 clamp)
        hostDguSeatVMm          : 7.1,                                          // <-- Fixed lower 28.4 mm DGU soffit elevation above 03 - Datum (+7.10..+35.50 mm)
        sashDguHeadDsMm         : 69.0,                                         // <-- Stepped 20.4 mm sash DGU head edge station
        sashDguInnerStepDsMm    : 582.0,                                        // <-- Stepped 20.4 mm sash DGU inner laminate cill step station
        sashDguSeatVMm          : 55.9731,                                      // <-- Stepped 20.4 mm sash DGU soffit elevation above 03 - Datum
        ridgeTimberHalfWidthMm  : 28.0,                                         // <-- Half-width of 56 mm 47_2021 RidgeTimber
        ridgeCoreWebHalfWidthMm : 6.0,                                          // <-- Half-width of 12 mm central vertical web on 47_2001 RidgeCore
        topRailSoffitDepthMm    : 45.0,                                         // <-- Top Rail soffit depth below 03 - Datum at ridge abutment
        hingeCornerInsetMm      : 140.0                                         // <-- Canonical 140.0 mm corner inset (+/-310.0 mm on 900 mm 2-bay)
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
        '44_2006',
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

    const Na__DlRoofVent__ETR_ONLY_IDS = new Set([
        '30_2001',
        '30_2002',
        '30_2003',
        '30_2051',
        '30_2052',
        '30_2053',
        '30_2054',
        '30_2055',
        '30_2056',
        '44_1002',
        '44_1003'
    ]);

    const Na__DlRoofVent__MANUAL_ONLY_IDS = new Set([
        '30_2011',
        '30_2061',
        '30_2062',
        '30_2063',
        '30_2064',
        '30_2065',
        '30_2066'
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

    const Na__DlRoofVent__FALLBACK_PRESETS = Object.freeze([
        {
            Preset__Id     : 'rv_2bay_etr_std',
            Preset__Label  : '2-Bay Standard ETR (900mm Default)',
            Preset__Params : {
                VentBays              : 2,
                OverallVentWidthMm    : 900,
                BarCentresMm          : 450,
                TopRailWidthMm        : '79',
                OpenerType            : 'etr',
                ShowSensorsAndControl : 'on',
                ExternalFinishMat     : 'MAT312__Paint__ValeCard__Anthracite',
                InternalFinishMat     : 'MAT310__Paint__ValeCard__ValeWhite',
                HardwareFinishMat     : 'MAT612__Metal__Ironmongery__Brass'
            }
        },
        {
            Preset__Id     : 'rv_3bay_etr_wide',
            Preset__Label  : '3-Bay Triple ETR (1350mm Option 2)',
            Preset__Params : {
                VentBays              : 3,
                OverallVentWidthMm    : 1350,
                BarCentresMm          : 450,
                TopRailWidthMm        : '79',
                OpenerType            : 'etr',
                ShowSensorsAndControl : 'on',
                ExternalFinishMat     : 'MAT312__Paint__ValeCard__Anthracite',
                InternalFinishMat     : 'MAT310__Paint__ValeCard__ValeWhite',
                HardwareFinishMat     : 'MAT612__Metal__Ironmongery__Brass'
            }
        },
        {
            Preset__Id     : 'rv_2bay_manual_brass',
            Preset__Label  : '2-Bay Classic Manual Brass Winder',
            Preset__Params : {
                VentBays              : 2,
                OverallVentWidthMm    : 900,
                BarCentresMm          : 450,
                TopRailWidthMm        : '79',
                OpenerType            : 'manual',
                ExternalFinishMat     : 'MAT312__Paint__ValeCard__Anthracite',
                InternalFinishMat     : 'MAT310__Paint__ValeCard__ValeWhite',
                HardwareFinishMat     : 'MAT612__Metal__Ironmongery__Brass'
            }
        },
        {
            Preset__Id     : 'rv_3bay_max_1700',
            Preset__Label  : '3-Bay Max Span ETR (1700mm Limit)',
            Preset__Params : {
                VentBays              : 3,
                OverallVentWidthMm    : 1700,
                BarCentresMm          : 567,
                TopRailWidthMm        : '79',
                OpenerType            : 'etr',
                ShowSensorsAndControl : 'on',
                ExternalFinishMat     : 'MAT311__Paint__ValeCard__Lichen',
                InternalFinishMat     : 'MAT310__Paint__ValeCard__ValeWhite',
                HardwareFinishMat     : 'MAT612__Metal__Ironmongery__Brass'
            }
        },
        {
            Preset__Id     : 'rv_1bay_single_min',
            Preset__Label  : '1-Bay Single ETR (475mm Min)',
            Preset__Params : {
                VentBays              : 1,
                OverallVentWidthMm    : 475,
                BarCentresMm          : 475,
                TopRailWidthMm        : '79',
                OpenerType            : 'etr',
                ShowSensorsAndControl : 'on',
                ExternalFinishMat     : 'MAT312__Paint__ValeCard__Anthracite',
                InternalFinishMat     : 'MAT310__Paint__ValeCard__ValeWhite',
                HardwareFinishMat     : 'MAT612__Metal__Ironmongery__Brass'
            }
        }
    ]);

    const Na__DlRoofVent__FALLBACK_PARAM_DEFS = Object.freeze([
        {
            Param__Key     : 'VentBays',
            Param__Label   : 'Roof Vent Bays',
            Param__Kind    : 'select_number',
            Param__Default : 2,
            Param__Options : [
                { Value : 2, Label : '2 Bays (Default Double)' },
                { Value : 3, Label : '3 Bays (Option 2 Triple)' },
                { Value : 1, Label : '1 Bay (Single Rare)' }
            ]
        },
        {
            Param__Key     : 'OverallVentWidthMm',
            Param__Label   : 'Overall Vent Width (mm)',
            Param__Kind    : 'integer',
            Param__Min     : 475,
            Param__Max     : 1700,
            Param__Step    : 5,
            Param__Default : 900
        },
        {
            Param__Key     : 'BarCentresMm',
            Param__Label   : 'Glaze Bar Centres (mm)',
            Param__Kind    : 'integer',
            Param__Min     : 320,
            Param__Max     : 1700,
            Param__Step    : 5,
            Param__Default : 450
        },
        {
            Param__Key     : 'VentUpSlopeMm',
            Param__Label   : 'Kerb Slope Length (mm)',
            Param__Kind    : 'integer',
            Param__Min     : 550,
            Param__Max     : 1400,
            Param__Step    : 5,
            Param__Default : 631
        },
        {
            Param__Key     : 'TopRailWidthMm',
            Param__Label   : 'Kerb Top Rail Section',
            Param__Kind    : 'select',
            Param__Default : '79',
            Param__Options : [
                { Value : '79', Label : '79 x 71 mm (ModelSpace CAD Standard)' },
                { Value : '82', Label : '82 x 71 mm (Rev A Title-Block Option)' }
            ]
        },
        {
            Param__Key     : 'OpenerType',
            Param__Label   : 'Opener Mechanism',
            Param__Kind    : 'select',
            Param__Default : 'etr',
            Param__Options : [
                { Value : 'etr',    Label : 'ETR Chain Actuator (Thermostat & Rain Sensor)' },
                { Value : 'manual', Label : 'Manual Brass Wind-Up Screwjack' }
            ]
        },
        {
            Param__Key     : 'ShowSensorsAndControl',
            Param__Label   : 'ETR Rain Sensor & Thermostat',
            Param__Kind    : 'select',
            Param__Default : 'on',
            Param__Options : [
                { Value : 'on',  Label : 'Fitted (Rain Sensor & Vale 100-T Brass Control)' },
                { Value : 'off', Label : 'Actuator Only (Omit Ancillary Controls)' }
            ]
        },
        {
            Param__Key     : 'ExternalFinishMat',
            Param__Label   : 'Exterior Capping & Extrusion Finish',
            Param__Kind    : 'select',
            Param__Default : 'MAT312__Paint__ValeCard__Anthracite',
            Param__Options : [
                { Value : 'MAT312__Paint__ValeCard__Anthracite',   Label : 'Vale Anthracite (MAT312)' },
                { Value : 'MAT310__Paint__ValeCard__ValeWhite',    Label : 'Vale White (MAT310)' },
                { Value : 'MAT311__Paint__ValeCard__Lichen',       Label : 'Vale Lichen (MAT311)' },
                { Value : 'MAT301__Paint__Farrow&Ball__Ammonite',  Label : 'F&B Ammonite (MAT301)' },
                { Value : 'MAT303__Paint__Farrow&Ball__Mizzle',    Label : 'F&B Mizzle (MAT303)' },
                { Value : 'MAT304__Paint__Farrow&Ball__Down Pipe', Label : 'F&B Down Pipe (MAT304)' }
            ]
        },
        {
            Param__Key     : 'InternalFinishMat',
            Param__Label   : 'Interior Joinery & Trim Finish',
            Param__Kind    : 'select',
            Param__Default : 'MAT310__Paint__ValeCard__ValeWhite',
            Param__Options : [
                { Value : 'MAT310__Paint__ValeCard__ValeWhite',    Label : 'Vale White (MAT310)' },
                { Value : 'MAT311__Paint__ValeCard__Lichen',       Label : 'Vale Lichen (MAT311)' },
                { Value : 'MAT312__Paint__ValeCard__Anthracite',   Label : 'Vale Anthracite (MAT312)' },
                { Value : 'MAT301__Paint__Farrow&Ball__Ammonite',  Label : 'F&B Ammonite (MAT301)' },
                { Value : 'MAT303__Paint__Farrow&Ball__Mizzle',    Label : 'F&B Mizzle (MAT303)' },
                { Value : 'MAT304__Paint__Farrow&Ball__Down Pipe', Label : 'F&B Down Pipe (MAT304)' },
                { Value : 'MAT541__Timber__Sapele',                Label : 'Stained Sapele (MAT541)' },
                { Value : 'MAT542__Timber__Accoya',                Label : 'Natural Accoya (MAT542)' }
            ]
        },
        {
            Param__Key     : 'HardwareFinishMat',
            Param__Label   : 'Winder & Hinge Metal Finish',
            Param__Kind    : 'select',
            Param__Default : 'MAT612__Metal__Ironmongery__Brass',
            Param__Options : [
                { Value : 'MAT612__Metal__Ironmongery__Brass',        Label : 'Unlacquered Brass (MAT612)' },
                { Value : 'MAT613__Metal__Ironmongery__Bronze',       Label : 'Architectural Bronze (MAT613)' },
                { Value : 'MAT616__Metal__Ironmongery__BrushedSteel', Label : 'Brushed Steel (MAT616)' }
            ]
        }
    ]);

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Parameter Detection, Width Constraints & Normalisation
// -----------------------------------------------------------------------------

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
            || ('ExternalFinishMat' in rawParams);
    }
    // ------------------------------------------------------------


    // FUNCTION | Compute Allowed Width Bounds (CAD 475 mm Min Single ETR .. 1700 mm Max)
    // ------------------------------------------------------------
    function Na__DlRoofVent__ComputeWidthBoundsMm(ventBays, openerType) {
        const C      = Na__DlRoofVent__CAD;
        const bays   = Math.max(1, Math.min(3, Math.round(Number(ventBays) || 2)));
        const isMan  = String(openerType || 'etr').toLowerCase() === 'manual';
        let minWidth = C.minDoubleWidthMm;

        if (bays === 1) {
            minWidth = isMan ? C.minSingleManualWidthMm : C.minSingleEtrWidthMm;
        } else if (bays === 3) {
            minWidth = C.minTripleWidthMm;
        }

        return {
            bays            : bays,
            minOverallMm    : minWidth,
            maxOverallMm    : C.maxOverallWidthMm,
            minBarCentresMm : Math.ceil(minWidth / bays),
            maxBarCentresMm : Math.floor(C.maxOverallWidthMm / bays)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Return Complete Parameter Definitions (Schema + Fallback Coverage)
    // ------------------------------------------------------------
    function Na__DlRoofVent__ParameterDefs(assemblyDoc) {
        const cfg      = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator) || {};
        const rawDefs  = Array.isArray(cfg.Configurator__Parameters) ? cfg.Configurator__Parameters : [];
        const byKey    = new Map();
        for (let i = 0; i < rawDefs.length; i++) {
            const d = rawDefs[i];
            if (d && d.Param__Key) byKey.set(d.Param__Key, d);
        }

        const merged = [];
        for (let i = 0; i < Na__DlRoofVent__FALLBACK_PARAM_DEFS.length; i++) {
            const fb = Na__DlRoofVent__FALLBACK_PARAM_DEFS[i];
            if (byKey.has(fb.Param__Key)) {
                const custom = Object.assign({}, fb, byKey.get(fb.Param__Key));
                // Enforce CAD 1700 mm max overall width rule even if an older draft schema wrote 1350
                if (fb.Param__Key === 'OverallVentWidthMm') {
                    custom.Param__Max = Math.max(Number(custom.Param__Max) || 0, Na__DlRoofVent__CAD.maxOverallWidthMm);
                }
                merged.push(custom);
            } else {
                merged.push(fb);
            }
        }
        return merged;
    }
    // ------------------------------------------------------------


    // FUNCTION | Return Presets List (Schema Presets or Built-In Vale CAD Presets)
    // ------------------------------------------------------------
    function Na__DlRoofVent__Presets(assemblyDoc) {
        const cfg     = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator) || {};
        const rawPres = Array.isArray(cfg.Configurator__Presets) ? cfg.Configurator__Presets : [];
        return rawPres.length > 0 ? rawPres : Na__DlRoofVent__FALLBACK_PRESETS;
    }
    // ------------------------------------------------------------


    // FUNCTION | Extract Synchronised Default Parameter Set For Roof Vent Assembly
    // ------------------------------------------------------------
    function Na__DlRoofVent__DefaultParams(assemblyDoc) {
        const C    = Na__DlRoofVent__CAD;
        const cfg  = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator) || {};
        const defs = Array.isArray(cfg.Configurator__Parameters) ? cfg.Configurator__Parameters : [];

        const out = {
            VentBays              : 2,
            OverallVentWidthMm    : C.defaultOverallWidthMm,
            BarCentresMm          : C.defaultBarCentresMm,
            VentUpSlopeMm         : C.defaultUpSlopeMm,
            TopRailWidthMm        : '79',
            OpenerType            : 'etr',
            ShowSensorsAndControl : 'on',
            ExternalFinishMat     : 'MAT312__Paint__ValeCard__Anthracite',
            InternalFinishMat     : 'MAT310__Paint__ValeCard__ValeWhite',
            HardwareFinishMat     : 'MAT612__Metal__Ironmongery__Brass'
        };

        let schemaHasOverall = false;
        let schemaHasCentres = false;

        for (let i = 0; i < defs.length; i++) {
            const p = defs[i];
            if (!p || !p.Param__Key || p.Param__Default === undefined) continue;
            out[p.Param__Key] = p.Param__Default;
            if (p.Param__Key === 'OverallVentWidthMm') schemaHasOverall = true;
            if (p.Param__Key === 'BarCentresMm')       schemaHasCentres = true;
        }

        const bays = Math.max(1, Math.min(3, Math.round(Number(out.VentBays) || 2)));
        out.VentBays = bays;

        if (schemaHasCentres && !schemaHasOverall) {
            out.OverallVentWidthMm = Math.round((Number(out.BarCentresMm) || C.defaultBarCentresMm) * bays);
        } else if (schemaHasOverall && !schemaHasCentres) {
            out.BarCentresMm = Math.round((Number(out.OverallVentWidthMm) || C.defaultOverallWidthMm) / bays);
        }

        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | Clamp and Normalise Roof Vent Parameters (Synchronising Width & Centres)
    // ------------------------------------------------------------
    function Na__DlRoofVent__NormaliseParams(assemblyDoc, rawParams, patchHints) {
        const C        = Na__DlRoofVent__CAD;
        const defaults = Na__DlRoofVent__DefaultParams(assemblyDoc);
        const raw      = (rawParams && typeof rawParams === 'object') ? rawParams : {};
        const hints    = (patchHints && typeof patchHints === 'object') ? patchHints : raw;
        const merged   = Object.assign({}, defaults, raw);

        // 1. Bay count (1, 2, or 3)
        let bays = Math.round(Number(merged.VentBays));
        if (![1, 2, 3].includes(bays)) bays = defaults.VentBays || 2;
        merged.VentBays = bays;

        // 2. Opener mechanism ('etr' vs 'manual') & ancillary sensor toggle
        const openerRaw = String(merged.OpenerType || 'etr').toLowerCase();
        merged.OpenerType            = openerRaw === 'manual' ? 'manual' : 'etr';
        merged.ShowSensorsAndControl = String(merged.ShowSensorsAndControl || 'on') === 'off' ? 'off' : 'on';

        // 3. Top Rail section ('79' vs '82')
        merged.TopRailWidthMm = String(merged.TopRailWidthMm || '79') === '82' ? '82' : '79';

        // 4. Coupled OverallVentWidthMm <-> BarCentresMm within Vale CAD min/max bounds
        const bounds         = Na__DlRoofVent__ComputeWidthBoundsMm(bays, merged.OpenerType);
        const hintHasOverall = Object.prototype.hasOwnProperty.call(hints, 'OverallVentWidthMm');
        const hintHasCentres = Object.prototype.hasOwnProperty.call(hints, 'BarCentresMm');
        const hintHasBays    = Object.prototype.hasOwnProperty.call(hints, 'VentBays');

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

        // 5. Up-slope kerb length
        let upSlope = Math.round(Number(merged.VentUpSlopeMm));
        if (!Number.isFinite(upSlope)) upSlope = defaults.VentUpSlopeMm || C.defaultUpSlopeMm;
        merged.VentUpSlopeMm = Math.max(C.minUpSlopeMm, Math.min(C.maxUpSlopeMm, upSlope));

        // 6. Validate DataLib v1.15.0 SketchUpName finish keys strictly
        const validExt = Na__DlRoofVent__FALLBACK_PARAM_DEFS.find((d) => d.Param__Key === 'ExternalFinishMat').Param__Options;
        const validInt = Na__DlRoofVent__FALLBACK_PARAM_DEFS.find((d) => d.Param__Key === 'InternalFinishMat').Param__Options;
        const validHdw = Na__DlRoofVent__FALLBACK_PARAM_DEFS.find((d) => d.Param__Key === 'HardwareFinishMat').Param__Options;

        if (!validExt.some((o) => o.Value === merged.ExternalFinishMat)) {
            merged.ExternalFinishMat = defaults.ExternalFinishMat;
        }
        if (!validInt.some((o) => o.Value === merged.InternalFinishMat)) {
            merged.InternalFinishMat = defaults.InternalFinishMat;
        }
        if (!validHdw.some((o) => o.Value === merged.HardwareFinishMat)) {
            merged.HardwareFinishMat = defaults.HardwareFinishMat;
        }

        return merged;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Concise Human Summary of a Roof Vent Parameter Set
    // ------------------------------------------------------------
    function Na__DlRoofVent__SummarizeParams(rawParams) {
        const p       = rawParams || {};
        const bays    = Math.max(1, Math.min(3, Math.round(Number(p.VentBays) || 2)));
        const widthMm = Math.round(Number(p.OverallVentWidthMm) || (bays * (Number(p.BarCentresMm) || 450)));
        const ctrsMm  = Math.round(widthMm / bays);
        const isMan   = String(p.OpenerType || 'etr') === 'manual';
        const opLbl   = isMan
            ? ('Manual Brass (' + Na__DlRoofVent__CAD.maxAngleManualDeg + '°)')
            : ('ETR Chain (' + Na__DlRoofVent__CAD.maxAngleEtrDeg + '°)');
        const trLbl   = String(p.TopRailWidthMm || '79') === '82' ? ' · 82mm Top Rail' : '';
        const extLbl  = Na__DlRoofVent__FINISH_LABELS[p.ExternalFinishMat] || 'Vale Anthracite';
        const intLbl  = Na__DlRoofVent__FINISH_LABELS[p.InternalFinishMat] || 'Vale White';

        return bays + '-Bay ' + opLbl + ' · ' + widthMm + 'mm (' + ctrsMm + ' c/c)' + trLbl + ' · ' + extLbl + ' / ' + intLbl;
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
    // s0(theta) = (d_timber + soffitDepth * sin(theta)) / cos(theta)  (= 48.946592 mm at 22.5 deg)
    // ------------------------------------------------------------
    function Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(pitchDeg = Na__DlRoofVent__PITCH_DEG, dTimberMm = 28.0, soffitDepthMm = 45.0) {
        const theta = (Number(pitchDeg) * Math.PI) / 180.0;
        return (Number(dTimberMm) + Number(soffitDepthMm) * Math.sin(theta)) / Math.cos(theta);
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
    function Na__DlRoofVent__ComputeRidgePlumbCutUMm(pitchDeg = Na__DlRoofVent__PITCH_DEG, vMm = 22.0, cClearMm = 0.05, dWebMm = 6.0, dTimberMm = 28.0, soffitDepthMm = 45.0) {
        const theta = (Number(pitchDeg) * Math.PI) / 180.0;
        const uRaw  = (Number(dTimberMm) - (Number(dWebMm) + Number(cClearMm))) / Math.cos(theta)
            + (Number(soffitDepthMm) + Number(vMm)) * Math.tan(theta);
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
    function Na__DlRoofVent__BuildRev04UnbrokenSashCillDripNode(datumOriginSu, halfW, deltaSlopeMm, sashUid) {
        const xDrip  = Na__DlRoofVent__Round4(halfW - 67.55);
        const dsDrip = 560.05 + deltaSlopeMm;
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
    function Na__DlRoofVent__BuildRev04RidgeAndFlankingNodes(datumOriginSu, ridgeDatumSu, halfW, deltaSlopeMm, hingeXs, eavesEndPt, hostUid, derivedAsst) {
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
        if (inR - inL >= 1.0) {
            const rawHinges = [];
            for (let h = 0; h < hingeXs.length; h++) {
                const hL = Math.max(inL, hingeXs[h] - 30.20);
                const hR = Math.min(inR, hingeXs[h] + 30.20);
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
            : Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, -950.0 - deltaSlopeMm, 0.0);
        const eavesNormal = [0.0, Na__DlRoofVent__Round6(-cosP), Na__DlRoofVent__Round6(-sinP)];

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
                plumbPt(xBar, 28.05),
                plumbCut(xBar, 6.05, 1.0),
                plumbCut(xBar, 28.05, -1.0),
                [xExp, 12.0, 10.0]
            );
            pushSlopeSweep(
                'SWP-HOST-GB-TRIM70-' + tag,
                '45_2032',
                sLbl + ' Flanking Glaze Bar 70mm Internal Trim (45_2032)',
                plumbPt(xBar, 28.05),
                eavesPt(xBar),
                plumbCut(xBar, 28.05, 1.0),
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
    function Na__DlRoofVent__BuildRev03GlazingFoamNodes(datumOriginSu, halfW, deltaSlopeMm, mullionXs, baySashSpans, hostUid, sashUid) {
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

        // 1. Host Main Roof Glaze Bars (GRP-01-HOSTLANTERNCONTEXT)
        const dsHostFlankTop = 622.05 + deltaSlopeMm;
        const dsHostUgbTop   = 631.10 + deltaSlopeMm;
        const dsHostBot      = 949.95 + deltaSlopeMm;
        const vHostUpper     = 35.65;
        const vHostLower     = 5.05;

        pushFoam('SWP-HOST-UFOAM-FLANK-L', hostUid, '44_2019', 'Left Flanking Glaze Bar Upper Foam Tape',  pt(-halfW + 13.45, dsHostFlankTop, vHostUpper), pt(-halfW + 13.45, dsHostBot, vHostUpper), null, null, [-85.0, -95.0, 15.0]);
        pushFoam('SWP-HOST-UFOAM-FLANK-R', hostUid, '44_2019', 'Right Flanking Glaze Bar Upper Foam Tape', pt(halfW - 13.45, dsHostFlankTop, vHostUpper),  pt(halfW - 13.45, dsHostBot, vHostUpper),  null, null, [85.0, -95.0, 15.0]);
        for (let m = 0; m < mullionXs.length; m++) {
            const xMul   = mullionXs[m];
            const idxStr = String(m + 1).padStart(2, '0');
            pushFoam('SWP-HOST-UFOAM-UGB-' + idxStr + '-L', hostUid, '44_2019', 'Under-Vent Glaze Bar #' + (m + 1) + ' Left Upper Foam Tape',  pt(xMul - 13.45, dsHostUgbTop, vHostUpper), pt(xMul - 13.45, dsHostBot, vHostUpper), null, null, [0.0, -95.0, 15.0]);
            pushFoam('SWP-HOST-UFOAM-UGB-' + idxStr + '-R', hostUid, '44_2019', 'Under-Vent Glaze Bar #' + (m + 1) + ' Right Upper Foam Tape', pt(xMul + 13.45, dsHostUgbTop, vHostUpper), pt(xMul + 13.45, dsHostBot, vHostUpper), null, null, [0.0, -95.0, 15.0]);
        }

        pushFoam('SWP-HOST-LFOAM-FLANK-L', hostUid, '44_2020', 'Left Flanking Glaze Bar Lower Ribbed Foam Strip',  pt(-halfW + 13.80, dsHostFlankTop, vHostLower), pt(-halfW + 13.80, dsHostBot, vHostLower), null, null, [-85.0, -95.0, -35.0]);
        pushFoam('SWP-HOST-LFOAM-FLANK-R', hostUid, '44_2020', 'Right Flanking Glaze Bar Lower Ribbed Foam Strip', pt(halfW - 13.80, dsHostFlankTop, vHostLower),  pt(halfW - 13.80, dsHostBot, vHostLower),  null, null, [85.0, -95.0, -35.0]);
        for (let m = 0; m < mullionXs.length; m++) {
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
    function Na__DlRoofVent__BuildRev02KerbRailSweeps(datumOriginSu, halfW, deltaSlopeMm) {
        const pt              = (x, u, v) => Na__DlRoofVent__PointAtXuv(datumOriginSu, x, u, v);
        const xIn             = halfW - 81.50;
        const xRail           = halfW - 19.55;
        const gap             = 0.03;
        const dsTopIn         = 79.0;
        const dsBotIn         = 560.0 + deltaSlopeMm;
        const dsKerbEnd       = 631.0 + deltaSlopeMm;
        const dsStileTopClamp = 17.10;
        const dsStileBotClamp = 621.90 + deltaSlopeMm;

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
    function Na__DlRoofVent__BuildRev02CableBeadNodes(datumOriginSu, halfW, deltaSlopeMm, isManual, kerbUid) {
        const pt      = (x, u, v) => Na__DlRoofVent__PointAtXuv(datumOriginSu, x, u, v);
        const xIn     = halfW - 81.50;
        const gap     = 0.03;
        const dsTopIn = 79.0;
        const dsBotIn = 560.0 + deltaSlopeMm;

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
    function Na__DlRoofVent__BuildCanonicalSweeps(datumOriginSu, halfW, upSlopeMm, topRailRefId, hostUid, kerbUid, sashUid, derivedAsst) {
        const out   = [];
        const upVec = Na__DlRoofVent__ROOF_NORMAL_SU.slice();
        const dSlp  = upSlopeMm - Na__DlRoofVent__CAD.defaultUpSlopeMm;
        const uBot  = -560.0 - dSlp;
        const uKerbEnd = -631.0 - dSlp;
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
        const rev02Kerb = Na__DlRoofVent__BuildRev02KerbRailSweeps(datumOriginSu, halfW, dSlp);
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
        pushCustomSweep('SWP-KERB-BOTTOM-RAIL', kerbUid, '44_2003',    '71x71mm Kerb Bottom Rail (44_2003)', rev02Kerb.bottomRail, [0, -54.4, -28.7]);
        pushCustomSweep('SWP-KERB-STILE-LEFT',  kerbUid, '44_2001',    'Left 70x79mm Kerb Stile Rail (44_2001)',  rev02Kerb.stileLeft,  [-141.2, 36.4, 9.6]);
        pushCustomSweep('SWP-KERB-STILE-RIGHT', kerbUid, '44_2001',    'Right 70x79mm Kerb Stile Rail (44_2001)', rev02Kerb.stileRight, [141.2, 36.4, 9.6]);

        pushSweep('CFG-RV-UPST-L',          kerbUid, '44_2004', 'Kerb Left Weather Upstand (68x20)', pt(-halfW, -39.0, 0.0), pt(-halfW, uBot, 0.0), false, null, null, [-55, 0, 45]);
        pushSweep('CFG-RV-UPST-R',          kerbUid, '44_2004', 'Kerb Right Weather Upstand (68x20)', pt(halfW, uBot, 0.0), pt(halfW, -39.0, 0.0), false, null, null, [55, 0, 45]);
        pushSweep('CFG-RV-UPST-HEAD',       kerbUid, '44_2004', 'Kerb Head Weather Upstand (68x20)', pt(halfW - 41.5, 2.5, 0.0), pt(-halfW + 41.5, 2.5, 0.0), false, null, null, [0, 45, 55]);
        pushSweep('SWP-KERB-HEAD-PLY',      kerbUid, '44_2005', '12mm Kerb Head Flashing Deck Plywood (44_2005)', pt(-halfW + 41.55, 0.0, 0.05), pt(halfW - 41.55, 0.0, 0.05), false, null, null, [0, 55, 70]);
        pushSweep('CFG-RV-CILL-WBAR',       kerbUid, '44_2006', 'Kerb Cill Weather Bar (25x63 Ali)', pt(-halfW + 21.5, uBot, 0.0), pt(halfW - 21.5, uBot, 0.0), false, null, null, [0, -95, 35]);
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

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Non-Destructive Roof Vent Bundle Builder
// -----------------------------------------------------------------------------

    // FUNCTION | Derive Complete Parametric Roof Vent Detail Bundle
    // ------------------------------------------------------------
    function Na__DlRoofVent__ApplyToBundle(rawBundle, rawParams) {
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
        const baseUpSlope  = Number(defaults.VentUpSlopeMm) || C.defaultUpSlopeMm;
        const deltaSlopeMm = upSlopeMm - baseUpSlope;
        const isManual     = params.OpenerType === 'manual';
        const showSensors  = !isManual && params.ShowSensorsAndControl !== 'off';

        // 1. Resolve Primary Joint ROT001__VentTopHinge & Sagittal Datum Origin (u = 0, v = 0)
        const kinBlk = derivedDoc.DetailAssembly__Record__Kinematics || (derivedDoc.DetailAssembly__Record__Kinematics = {});
        if (!Array.isArray(kinBlk.Kinematics__Joints)) kinBlk.Kinematics__Joints = [];

        const sashUid = cfg.Configurator__CasementNodeUid || 'GRP-VENT-SASH';
        let casJoint  = kinBlk.Kinematics__Joints.find((j) => j && !j.Joint__IsVirtual) || null;
        if (!casJoint) {
            // Default 22.5 deg Ridge-referenced ROT001 at s = 73.9466 mm, v = +90.0 mm
            const sHinge = 48.9466 + 25.0;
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
                Joint__MaxAngleDeg       : C.maxAngleEtrDeg,
                Joint__DefaultAngleDeg   : 0.0,
                Joint__DurationMs        : 650,
                Joint__ClientInteractive : true
            };
            kinBlk.Kinematics__Joints.unshift(casJoint);
        }

        const maxDeg = isManual ? C.maxAngleManualDeg : C.maxAngleEtrDeg;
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
            : Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(Na__DlRoofVent__PITCH_DEG), 0.0);
        const midSlopePt   = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, -280.0, 0.0);
        const midSlopeProj = midSlopePt[1] * Na__DlRoofVent__DOWN_SLOPE_SU[1] + midSlopePt[2] * Na__DlRoofVent__DOWN_SLOPE_SU[2];

        // 2. Top Rail 79 mm vs 82 mm Rev A Profile Selection
        let topRailRefId = '44_2002';
        if (params.TopRailWidthMm === '82' && derivedAsst['44_2002']) {
            topRailRefId = '44_2002__CFG_TR82';
            derivedAsst[topRailRefId] = Na__DlRoofVent__Build82mmTopRailProfile(derivedAsst['44_2002']);
        }

        // 3. Inspect Existing Nodes & Harvest Templates
        const rawNodes   = Array.isArray(derivedDoc.DetailAssembly__Record__Nodes) ? derivedDoc.DetailAssembly__Record__Nodes : [];
        const baseWidth0 = Na__DlRoofVent__DetectBaselineWidthMm(rawNodes, Number(defaults.OverallVentWidthMm) || C.defaultOverallWidthMm);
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
                } else if (Na__DlRoofVent__ETR_ONLY_IDS.has(ref) && !templates.etrNodesByRef.has(ref)) {
                    templates.etrNodesByRef.set(ref, JSON.parse(JSON.stringify(n)));
                } else if (Na__DlRoofVent__MANUAL_ONLY_IDS.has(ref) && !templates.manNodesByRef.has(ref)) {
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

        const rev02KerbSweeps = Na__DlRoofVent__BuildRev02KerbRailSweeps(datumOriginSu, halfW, deltaSlopeMm);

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
                if (Na__DlRoofVent__ETR_ONLY_IDS.has(ref) || Na__DlRoofVent__MANUAL_ONLY_IDS.has(ref)) continue;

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
                datumOriginSu, halfW, upSlopeMm, topRailRefId, hostUid, kerbUid, sashUid, derivedAsst
            );
            for (let s = 0; s < builtSweeps.length; s++) nextNodes.push(builtSweeps[s]);
        }

        // 4B. Rev 02 Item 4: Emit Seated Twin-Reed Cable Channel Cover Bead (44_2016) Across All 4 Kerb Rails
        if (derivedAsst['44_2016'] || templates.cableBead) {
            const beadNodes = Na__DlRoofVent__BuildRev02CableBeadNodes(datumOriginSu, halfW, deltaSlopeMm, isManual, kerbUid);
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

        // 5. Generate (N - 1) Intermediate Sash Mullions (44_2013 + 44_2014) & Stopped Under RL GBs
        const mullionXs = [];
        for (let k = 1; k < bays; k++) {
            mullionXs.push(Na__DlRoofVent__Round4(-halfW + k * (widthMm / bays)));
        }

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
                        Sweep__EndSuMm           : Na__DlRoofVent__PointAtXuv(datumOriginSu, xMul, -560.0 - deltaSlopeMm, 0.0),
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

            // 5C. Stopped Under-Vent Roof Glaze Bar ("Under RL GB": Core + Trim + Cap)
            if (templates.underGbSweeps.length > 0) {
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
                const startUnder = Na__DlRoofVent__PointAtXuv(datumOriginSu, xMul, -631.0 - deltaSlopeMm, 0.0);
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
            if (gbCapTmpl) {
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
        const barStations   = [-halfW].concat(mullionXs).concat([halfW]);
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

            if (derivedAsst['44_1004'] || templates.hostDguNode) {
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
                        if (Math.abs((xMax - xMin) - hostPaneW) > 0.05 || (hFlatLocal && Math.abs((yMax - yMin) - C.hostDguSlopeLengthMm) > 0.05)) {
                            hDguRef = '44_1004__CFG_W' + Math.round(hostPaneW * 10);
                            if (!derivedAsst[hDguRef]) {
                                derivedAsst[hDguRef] = Na__DlRoofVent__BuildSizedDguAsset(derivedAsst['44_1004'], hostPaneW, 0.0, C.hostDguSlopeLengthMm);
                            }
                        }
                    }
                }
                const hBasePos = hFlatLocal
                    ? Na__DlRoofVent__PointAtXuv(datumOriginSu, hostMidX, -(C.hostDguHeadDsMm + deltaSlopeMm), C.hostDguSeatVMm)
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
            if (hasSeal28Prof) {
                const hostSealFrame = Na__DlRoofVent__BuildClockwiseMitredSealFrameNodes(
                    datumOriginSu,
                    'SWP-HOST-SEAL28-B' + bayNum,
                    hostUid,
                    '44_2017',
                    '28.4mm Fixed Roof DGU Secondary Edge Seal (Bay ' + bayNum,
                    hostGlassL,
                    hostGlassR,
                    C.hostDguHeadDsMm + deltaSlopeMm,
                    C.hostDguHeadDsMm + C.hostDguSlopeLengthMm + deltaSlopeMm,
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
                datumOriginSu, halfW, deltaSlopeMm, mullionXs, baySashSpans, hostUid, sashUid
            );
            for (let fn = 0; fn < foamNodes.length; fn++) nextNodes.push(foamNodes[fn]);
        }

        // 7. Mount Top-Hung Concealed Hinges (30_2071 Kerb Leaf + 30_2072 Sash Leaf; 2 pairs for 1/2-bay, 3 pairs for 3-bay)
        //    plus Rev 04 Item 4 Unbroken Sash Cill Drip (44_2007) & Items 5/6/7/9/10 Watertight Ridge Flashing, Saddles & Tenons
        const slopeFrameRot = [Na__DlRoofVent__PITCH_DEG, 0.0, 0.0];
        const hingeInset    = Math.min(C.hingeCornerInsetMm, Math.max(70.0, halfW - 65.0));
        const hingeXs       = bays === 3
            ? [Na__DlRoofVent__Round4(-halfW + hingeInset), 0.0, Na__DlRoofVent__Round4(halfW - hingeInset)]
            : [Na__DlRoofVent__Round4(-halfW + hingeInset), Na__DlRoofVent__Round4(halfW - hingeInset)];

        if (derivedAsst['44_2007'] || Object.keys(derivedAsst).length === 0) {
            nextNodes.push(Na__DlRoofVent__BuildRev04UnbrokenSashCillDripNode(datumOriginSu, halfW, deltaSlopeMm, sashUid));
        }

        const rev04RidgeNodes = Na__DlRoofVent__BuildRev04RidgeAndFlankingNodes(
            datumOriginSu, ridgeDatumSu, halfW, deltaSlopeMm, hingeXs, templates.eavesEndPt, hostUid, derivedAsst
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

        if (!isManual) {
            const pTrunnionEtr = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.etrTrunnionUvMm[0] - deltaSlopeMm, C.etrTrunnionUvMm[1]);
            const pClevisEtr   = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.etrClevisClosedUvMm[0] - deltaSlopeMm, C.etrClevisClosedUvMm[1]);

            // 8A. CAD R8 Sash Cross-Member Bracket: 44_1002 (2-Bay notched) vs 44_1003 (3-Bay / 1-Bay gusseted)
            const wantNotched = bays === 2;
            let r8Ref         = wantNotched ? '44_1002' : '44_1003';
            if (Object.keys(derivedAsst).length > 0 && !derivedAsst[r8Ref]) {
                r8Ref = derivedAsst['44_1002'] ? '44_1002' : (derivedAsst['44_1003'] ? '44_1003' : r8Ref);
            }
            const r8Tmpl = templates.etrNodesByRef.get(r8Ref) || templates.etrNodesByRef.get('44_1002') || templates.etrNodesByRef.get('44_1003') || null;
            if (derivedAsst[r8Ref] || r8Tmpl) {
                const r8Pos = r8Tmpl && Array.isArray(r8Tmpl.Node__PositionSuMm)
                    ? Na__DlRoofVent__AddSlopeDelta([0.0, r8Tmpl.Node__PositionSuMm[1], r8Tmpl.Node__PositionSuMm[2]], deltaSlopeMm)
                    : Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.r8BracketMountUvMm[0] - deltaSlopeMm, C.r8BracketMountUvMm[1]);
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
                const basePos = tmpl && Array.isArray(tmpl.Node__PositionSuMm)
                    ? Na__DlRoofVent__AddSlopeDelta(tmpl.Node__PositionSuMm.slice(), deltaSlopeMm)
                    : [defaultX, pTrunnionEtr[1], pTrunnionEtr[2]];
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
            const motorPos   = motorTmpl && Array.isArray(motorTmpl.Node__PositionSuMm)
                ? Na__DlRoofVent__AddSlopeDelta(motorTmpl.Node__PositionSuMm.slice(), deltaSlopeMm)
                : pTrunnionEtr.slice();

            const clevisUid  = 'CFG-RV-ETR-CLEVIS';
            const clevisTmpl = templates.etrNodesByRef.get('30_2056');
            const clevisPos  = clevisTmpl && Array.isArray(clevisTmpl.Node__PositionSuMm)
                ? Na__DlRoofVent__AddSlopeDelta(clevisTmpl.Node__PositionSuMm.slice(), deltaSlopeMm)
                : pClevisEtr.slice();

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
                    Node__PositionSuMm    : clevisPos,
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

            // 8G. Optional Exterior Rain Sensor (30_2002) & Vale 100-T Brass Thermostat (30_2003)
            if (showSensors) {
                const sensTmpl = templates.etrNodesByRef.get('30_2002');
                if (derivedAsst['30_2002'] || sensTmpl) {
                    const sPos = sensTmpl && Array.isArray(sensTmpl.Node__PositionSuMm)
                        ? adjustPointForSize(sensTmpl.Node__PositionSuMm)
                        : Na__DlRoofVent__PointAtXuv(datumOriginSu, halfW - 54.0, -52.0, 95.45);
                    nextNodes.push({
                        Node__Uid             : 'CFG-RV-ETR-SENSOR',
                        Node__ParentUid       : sashUid,
                        Node__Kind            : 'ProductInstance',
                        Node__RefValeId       : '30_2002',
                        Node__Label           : 'ETR Exterior Sash Rain Sensor',
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : sPos,
                        Node__RotationSuDeg   : (sensTmpl && sensTmpl.Node__RotationSuDeg) || slopeFrameRot.slice(),
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : [45.0, 0.0, 195.0]
                    });
                }

                const ctrlTmpl = templates.etrNodesByRef.get('30_2003');
                if (derivedAsst['30_2003'] || ctrlTmpl) {
                    const cPos = ctrlTmpl && Array.isArray(ctrlTmpl.Node__PositionSuMm)
                        ? adjustPointForSize(ctrlTmpl.Node__PositionSuMm)
                        : Na__DlRoofVent__PointAtXuv(datumOriginSu, halfW + 115.0, -320.0, -140.0);
                    nextNodes.push({
                        Node__Uid             : 'CFG-RV-ETR-THERMOSTAT',
                        Node__ParentUid       : ctrlTmpl ? (ctrlTmpl.Node__ParentUid || kerbUid) : kerbUid,
                        Node__Kind            : 'ProductInstance',
                        Node__RefValeId       : '30_2003',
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

            const trunPos = tBarrel && Array.isArray(tBarrel.Node__PositionSuMm)
                ? Na__DlRoofVent__AddSlopeDelta(tBarrel.Node__PositionSuMm.slice(), deltaSlopeMm)
                : pTrunnionMan.slice();
            const clevPos = tSashBr && Array.isArray(tSashBr.Node__PositionSuMm)
                ? Na__DlRoofVent__AddSlopeDelta(tSashBr.Node__PositionSuMm.slice(), deltaSlopeMm)
                : pClevisMan.slice();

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
                        ? Na__DlRoofVent__AddSlopeDelta(tBase.Node__PositionSuMm.slice(), deltaSlopeMm)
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
                    Node__PositionSuMm    : clevPos.slice(),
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

        // 9. Apply DataLib v1.15.0 Finishes Across Derived Assets & Sweep Slot Maps
        Na__DlRoofVent__ApplyFinishes(derivedAsst, nextNodes, params);

        derivedDoc.DetailAssembly__Record__Nodes = nextNodes;
        kinBlk.Kinematics__Mechanisms            = mechanisms;

        // 10. Clamp Saved Scene Joint Poses to Active Max Opening Angle (17.5 deg ETR vs 12.5 deg Manual)
        const scenes = derivedDoc.DetailAssembly__Record__Scenes || [];
        const widthScale = Math.max(0.85, widthMm / Math.max(475.0, baseWidth0));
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
        derivedDoc.DetailAssembly__Record__Callouts = keptCallouts;

        return Object.assign({}, rawBundle, {
            record           : derivedDoc,
            assets           : derivedAsst,
            appliedParams    : params,
            parameterSummary : Na__DlRoofVent__SummarizeParams(params)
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
        Na__DlRoofVent__ComputeWidthBoundsMm,
        Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm,
        Na__DlRoofVent__ComputeRidgePlumbCutUMm,
        Na__DlRoofVent__ParameterDefs,
        Na__DlRoofVent__Presets,
        Na__DlRoofVent__DefaultParams,
        Na__DlRoofVent__NormaliseParams,
        Na__DlRoofVent__SummarizeParams,
        Na__DlRoofVent__ApplyToBundle
    };

// endregion -------------------------------------------------------------------
