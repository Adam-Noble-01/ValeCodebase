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
        maxAngleManualDeg       : 12.5,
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
        outerDguOffsetFromBarMm : 70.5,                                         // <-- Vent DGU outer glass edge inboard of flanking bar CL
        mullionDguHalfGapMm     : 3.5,                                          // <-- Vent DGU glass edge offset from intermediate mullion CL
        hostDguHalfGapMm        : 22.5,                                         // <-- Fixed lower 28.4 mm DGU edge offset from roof bar CL
        hingeCornerInsetMm      : 135.0                                         // <-- ~108.5 mm inboard of outer sash corner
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
        '44_2006',
        '44_2007',
        '44_2010',
        '44_2013',
        '45_2021',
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
        '30_2064'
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
        const opLbl   = isMan ? 'Manual Brass (12.5°)' : 'ETR Chain (17.5°)';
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

    function Na__DlRoofVent__PointAtXuv(datumOriginSu, xMm, uMm, vMm) {
        const U = Na__DlRoofVent__UP_SLOPE_SU;
        const V = Na__DlRoofVent__ROOF_NORMAL_SU;
        return [
            Na__DlRoofVent__Round3(xMm),
            Na__DlRoofVent__Round3(datumOriginSu[1] + uMm * U[1] + vMm * V[1]),
            Na__DlRoofVent__Round3(datumOriginSu[2] + uMm * U[2] + vMm * V[2])
        ];
    }

    function Na__DlRoofVent__AddSlopeDelta(ptSuMm, deltaSlopeMm) {
        if (!Array.isArray(ptSuMm) || Math.abs(deltaSlopeMm) < 0.005) return ptSuMm;
        const D = Na__DlRoofVent__DOWN_SLOPE_SU;
        return [
            Na__DlRoofVent__Round3(ptSuMm[0]),
            Na__DlRoofVent__Round3(ptSuMm[1] + deltaSlopeMm * D[1]),
            Na__DlRoofVent__Round3(ptSuMm[2] + deltaSlopeMm * D[2])
        ];
    }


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
    function Na__DlRoofVent__BuildSizedDguAsset(baseDguDoc, targetWidthMm, deltaSlopeMm) {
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

        // Centre X around [-halfTgtW, +halfTgtW] while preserving exact warm-edge spacer borders
        const mapPoint = (pt) => {
            if (!Array.isArray(pt)) return;
            const vx = pt[0];
            pt[0] = vx <= midX
                ? Na__DlRoofVent__Round3(-halfTgtW + (vx - minX))
                : Na__DlRoofVent__Round3(halfTgtW - (maxX - vx));

            if (Math.abs(deltaSlopeMm) >= 0.05) {
                if (isFlatInXy) {
                    // Modeller 4 flat-in-XY DGU (+Y = up-slope, -Y = down-slope): extend cill half along -Y
                    if (pt[1] < midY) {
                        pt[1] = Na__DlRoofVent__Round3(pt[1] - deltaSlopeMm);
                    }
                } else {
                    const sProj = pt[1] * D[1] + pt[2] * D[2];
                    if (sProj > midS) {
                        pt[1] = Na__DlRoofVent__Round3(pt[1] + deltaSlopeMm * D[1]);
                        pt[2] = Na__DlRoofVent__Round3(pt[2] + deltaSlopeMm * D[2]);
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

        // Host flanking rafters (Left -halfW & Right +halfW)
        [-halfW, halfW].forEach((xBar, idx) => {
            const side = idx === 0 ? 'LEFT' : 'RIGHT';
            const sLbl = idx === 0 ? 'Left' : 'Right';
            pushSweep('CFG-RV-FLANK-CORE-' + side, hostUid, '45_2011', sLbl + ' Flanking Glaze Bar Core', pt(xBar, 48.0, 0.0), pt(xBar, uEaves, 0.0), false, null, null, [idx === 0 ? -90 : 90, 0, -40]);
            pushSweep('CFG-RV-FLANK-TRIM-' + side, hostUid, '45_2032', sLbl + ' Flanking Glaze Bar 70mm Trim', pt(xBar, 48.0, 0.0), pt(xBar, uEaves, 0.0), false, null, null, [idx === 0 ? -90 : 90, 0, -85]);
            pushSweep('CFG-RV-FLANK-CAP-' + side,  hostUid, '45_2021', sLbl + ' Flanking Glaze Bar Decorative Cap', pt(xBar, 48.0, 0.0), pt(xBar, uEaves, 0.0), false, null, null, [idx === 0 ? -90 : 90, 0, 55]);
        });

        // Stationary Kerb Rails, Stiles, Upstands, Plywood, Cill Weather Bar & Lead Flashings
        pushSweep('CFG-RV-KERB-TOP',   kerbUid, topRailRefId, 'Kerb Top Rail', pt(-halfW + 11.5, 0.0, 0.0), pt(halfW - 11.5, 0.0, 0.0), false, null, null, [0, 75, 25]);
        pushSweep('CFG-RV-KERB-BOT',   kerbUid, '44_2003', 'Kerb Bottom Rail (71x71)', pt(-halfW + 19.5, uBot, 0.0), pt(halfW - 19.5, uBot, 0.0), false, null, null, [0, -75, -25]);
        pushSweep('CFG-RV-KERB-ST-L',  kerbUid, '44_2001', 'Kerb Left Vertical Stile Rail (70x79)', pt(-halfW, -79.0, 0.0), pt(-halfW, uBot, 0.0), false, null, null, [-80, 0, 0]);
        pushSweep('CFG-RV-KERB-ST-R',  kerbUid, '44_2001', 'Kerb Right Vertical Stile Rail (70x79)', pt(halfW, -79.0, 0.0), pt(halfW, uBot, 0.0), true, null, null, [80, 0, 0]);
        pushSweep('CFG-RV-UPST-L',     kerbUid, '44_2004', 'Kerb Left Weather Upstand (68x20)', pt(-halfW, -39.0, 0.0), pt(-halfW, uBot, 0.0), false, null, null, [-55, 0, 45]);
        pushSweep('CFG-RV-UPST-R',     kerbUid, '44_2004', 'Kerb Right Weather Upstand (68x20)', pt(halfW, -39.0, 0.0), pt(halfW, uBot, 0.0), true, null, null, [55, 0, 45]);
        pushSweep('CFG-RV-UPST-HEAD',  kerbUid, '44_2004', 'Kerb Head Weather Upstand (68x20)', pt(-halfW + 41.5, 2.5, 0.0), pt(halfW - 41.5, 2.5, 0.0), true, null, null, [0, 45, 55]);
        pushSweep('CFG-RV-HEAD-PLY',   kerbUid, '44_2005', 'Kerb 12mm Head Deck Plywood', pt(-halfW + 41.5, 0.0, 0.0), pt(halfW - 41.5, 0.0, 0.0), false, null, null, [0, 55, 70]);
        pushSweep('CFG-RV-CILL-WBAR',  kerbUid, '44_2006', 'Kerb Cill Weather Bar (25x63 Ali)', pt(-halfW + 21.5, uBot, 0.0), pt(halfW - 21.5, uBot, 0.0), false, null, null, [0, -95, 35]);
        pushSweep('CFG-RV-FLASH-L',    kerbUid, '44_2008', 'Left Cheek Code 4 Lead Flashing', pt(-halfW, -37.2, 0.0), pt(-halfW, uKerbEnd + 11.0, 0.0), false, null, null, [-110, 0, 75]);
        pushSweep('CFG-RV-FLASH-R',    kerbUid, '44_2008', 'Right Cheek Code 4 Lead Flashing', pt(halfW, -37.2, 0.0), pt(halfW, uKerbEnd + 11.0, 0.0), true, null, null, [110, 0, 75]);
        pushSweep('CFG-RV-FLASH-HEAD', kerbUid, '44_2009', 'Head Apron Code 4 Lead Flashing', pt(-halfW, 0.0, 0.0), pt(halfW, 0.0, 0.0), false, null, null, [0, 85, 95]);
        pushSweep('CFG-RV-SEAL-L',     kerbUid, '44_2015', 'Left Upstand EPDM Flipper Seal', pt(-halfW, -39.0, 0.0), pt(-halfW, uBot, 0.0), false, null, null, [-40, 0, 65]);
        pushSweep('CFG-RV-SEAL-R',     kerbUid, '44_2015', 'Right Upstand EPDM Flipper Seal', pt(halfW, -39.0, 0.0), pt(halfW, uBot, 0.0), true, null, null, [40, 0, 65]);

        // Opening Vent Sash Perimeter Extrusions, Beads, Bottom Rail & Cill Drip Angle
        const mitreTopL = {
            PointSuMm      : pt(-halfW + 26.5, -25.0, 0.0),
            NormalSuVector : [-Math.SQRT1_2, Na__DlRoofVent__COS_PITCH * Math.SQRT1_2, Na__DlRoofVent__SIN_PITCH * Math.SQRT1_2]
        };
        const mitreTopR = {
            PointSuMm      : pt(halfW - 26.5, -25.0, 0.0),
            NormalSuVector : [Math.SQRT1_2, Na__DlRoofVent__COS_PITCH * Math.SQRT1_2, Na__DlRoofVent__SIN_PITCH * Math.SQRT1_2]
        };
        const uSashTip = -674.301 - dSlp;

        pushSweep('CFG-RV-SASH-EXT-HEAD', sashUid, '44_2010', 'Vent Sash Head Extrusion (55x60 Ali)', pt(-halfW + 26.5, 1.5, 0.0), pt(halfW - 26.5, 1.5, 0.0), true, mitreTopL, mitreTopR, [0, 35, 140]);
        pushSweep('CFG-RV-SASH-EXT-L',    sashUid, '44_2010', 'Vent Sash Left Stile Extrusion (55x60 Ali)', pt(-halfW, -25.0, 0.0), pt(-halfW, uSashTip, 0.0), false, mitreTopL, null, [-85, 0, 140]);
        pushSweep('CFG-RV-SASH-EXT-R',    sashUid, '44_2010', 'Vent Sash Right Stile Extrusion (55x60 Ali)', pt(halfW, -25.0, 0.0), pt(halfW, uSashTip, 0.0), true, mitreTopR, null, [85, 0, 140]);
        pushSweep('CFG-RV-SASH-BEAD-HD',  sashUid, '44_2011', 'Vent Sash Head Glazing Bead (14x26)', pt(-halfW + 67.5, 1.5, 0.0), pt(halfW - 67.5, 1.5, 0.0), true, null, null, [0, 25, 110]);
        pushSweep('CFG-RV-SASH-BEAD-L',   sashUid, '44_2011', 'Vent Sash Left Glazing Bead (14x26)', pt(-halfW, -80.0, 0.0), pt(-halfW, uBot, 0.0), false, null, null, [-65, 0, 110]);
        pushSweep('CFG-RV-SASH-BEAD-R',   sashUid, '44_2011', 'Vent Sash Right Glazing Bead (14x26)', pt(halfW, -80.0, 0.0), pt(halfW, uBot, 0.0), true, null, null, [65, 0, 110]);
        pushSweep('CFG-RV-SASH-BOT-RAIL', sashUid, '44_2012', 'Vent Sash Bottom Timber Rail (25x26)', pt(-halfW + 67.5, uBot, 0.0), pt(halfW - 67.5, uBot, 0.0), false, null, null, [0, -45, 110]);
        pushSweep('CFG-RV-SASH-DRIP',     sashUid, '44_2007', 'Vent Sash Cill Drip Angle (25.4x32 Ali)', pt(-halfW + 41.5, uBot, 0.0), pt(halfW - 41.5, uBot, 0.0), false, null, null, [0, -75, 125]);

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
            ? 'Click roof vent sash to wind open or shut (0° to 12.5°)'
            : 'Click roof vent sash to operate ETR chain actuator (0° to 17.5°)';

        const pivSu = casJoint.Joint__PivotPointSuMm || [0.0, -102.759, 54.851];
        const datumOriginSu = [
            0.0,
            Na__DlRoofVent__Round3(pivSu[1] - C.hingeUvMm[0] * Na__DlRoofVent__UP_SLOPE_SU[1] - C.hingeUvMm[1] * Na__DlRoofVent__ROOF_NORMAL_SU[1]),
            Na__DlRoofVent__Round3(pivSu[2] - C.hingeUvMm[0] * Na__DlRoofVent__UP_SLOPE_SU[2] - C.hingeUvMm[1] * Na__DlRoofVent__ROOF_NORMAL_SU[2])
        ];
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
            underGbSweeps : [],
            underGbEndCap : null,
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
            if (xVal < -2.0) return Na__DlRoofVent__Round3(xVal - dHalfW);
            if (xVal > 2.0)  return Na__DlRoofVent__Round3(xVal + dHalfW);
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

        if (existingSweepCount > 0) {
            for (let i = 0; i < rawNodes.length; i++) {
                const n = rawNodes[i];
                if (!n || n.Node__Kind === 'SubAssemblyGroup' || n.Node__Kind === 'AnimatedSubAssembly') continue;
                const uid = String(n.Node__Uid || '');
                const ref = String(n.Node__RefValeId || '');
                if (uid.startsWith('CFG-RV-')) continue;

                // Skip intermediate mullions, DGUs, hinges, and opener sub-parts (regenerated cleanly below)
                if (ref === '44_2013' || ref === '44_2014' || ref === '44_1001' || ref === '44_1004') continue;
                if (ref === '30_2071' || ref === '30_2072') continue;
                if (Na__DlRoofVent__ETR_ONLY_IDS.has(ref) || Na__DlRoofVent__MANUAL_ONLY_IDS.has(ref)) continue;

                if (n.Node__Kind === 'ProfileSweepInstance' && n.Node__Sweep) {
                    const swp = n.Node__Sweep;
                    const sx  = Number((swp.Sweep__StartSuMm || [])[0]) || 0;
                    const ex  = Number((swp.Sweep__EndSuMm || [])[0]) || 0;
                    const isIntermediateGlazeBar = Math.abs(ex - sx) < 5.0
                        && (ref === '45_2011' || ref === '45_2031' || ref === '45_2032' || ref === '45_2033' || ref === '45_2021')
                        && Math.abs(sx) < halfW0 * 0.80;
                    if (isIntermediateGlazeBar) continue;

                    if (ref === '44_2002') n.Node__RefValeId = topRailRefId;
                    swp.Sweep__StartSuMm = adjustPointForSize(swp.Sweep__StartSuMm);
                    swp.Sweep__EndSuMm   = adjustPointForSize(swp.Sweep__EndSuMm);
                    if (swp.Sweep__StartCutPlane && Array.isArray(swp.Sweep__StartCutPlane.PointSuMm)) {
                        swp.Sweep__StartCutPlane.PointSuMm = adjustPointForSize(swp.Sweep__StartCutPlane.PointSuMm);
                    }
                    if (swp.Sweep__EndCutPlane && Array.isArray(swp.Sweep__EndCutPlane.PointSuMm)) {
                        swp.Sweep__EndCutPlane.PointSuMm = adjustPointForSize(swp.Sweep__EndCutPlane.PointSuMm);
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

        // 5. Generate (N - 1) Intermediate Sash Mullions (44_2013 + 44_2014) & Stopped Under RL GBs
        const mullionXs = [];
        for (let k = 1; k < bays; k++) {
            mullionXs.push(Na__DlRoofVent__Round3(-halfW + k * (widthMm / bays)));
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

            if (templates.underGbEndCap) {
                const ecPos = adjustPointForSize([xMul, templates.underGbEndCap.Node__PositionSuMm[1], templates.underGbEndCap.Node__PositionSuMm[2]]);
                ecPos[0] = xMul;
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-UNDER-GB-ENDCAP-' + idxStr,
                    Node__ParentUid       : templates.underGbEndCap.Node__ParentUid || hostUid,
                    Node__Kind            : templates.underGbEndCap.Node__Kind || 'ComponentInstance',
                    Node__RefValeId       : '45_1001',
                    Node__Label           : 'Stopped Under-Vent Glaze Bar End Cap #' + (m + 1),
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : ecPos,
                    Node__RotationSuDeg   : templates.underGbEndCap.Node__RotationSuDeg || [0.0, 0.0, 0.0],
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : templates.underGbEndCap.Node__ExplodeOffsetMm || [0.0, -135.0, 20.0]
                });
            }
        }

        // 6. Generate N Stepped Vent Sash DGUs (44_1001) & Fixed Host Lower DGUs (44_1004)
        const barStations = [-halfW].concat(mullionXs).concat([halfW]);
        for (let b = 0; b < bays; b++) {
            const idxStr = String(b + 1).padStart(2, '0');
            const xLeftBar  = barStations[b];
            const xRightBar = barStations[b + 1];

            // 6A. Stepped 20.4 mm Sash DGU (44_1001)
            const sashGlassL = (b === 0) ? (xLeftBar + C.outerDguOffsetFromBarMm) : (xLeftBar + C.mullionDguHalfGapMm);
            const sashGlassR = (b === bays - 1) ? (xRightBar - C.outerDguOffsetFromBarMm) : (xRightBar - C.mullionDguHalfGapMm);
            const sashPaneW  = Math.max(60.0, sashGlassR - sashGlassL);
            const sashMidX   = Na__DlRoofVent__Round3(0.5 * (sashGlassL + sashGlassR));

            if (derivedAsst['44_1001'] || templates.sashDguNode) {
                let dguRef = '44_1001';
                let dguFlatLocal = false;
                if (derivedAsst['44_1001']) {
                    const g0 = derivedAsst['44_1001'].DetailAsset__Record__Geometry3d;
                    const v0 = (g0 && Array.isArray(g0.Geometry__VerticesMm)) ? g0.Geometry__VerticesMm : [];
                    if (v0.length > 0) {
                        let zMin = Infinity;
                        let zMax = -Infinity;
                        for (let vi = 0; vi < v0.length; vi++) {
                            if (v0[vi][2] < zMin) zMin = v0[vi][2];
                            if (v0[vi][2] > zMax) zMax = v0[vi][2];
                        }
                        dguFlatLocal = (zMax - zMin) < 45.0 && Math.abs(zMin) < 10.0;
                    }
                    dguRef = '44_1001__CFG_W' + Math.round(sashPaneW * 10) + '_S' + Math.round(deltaSlopeMm);
                    if (!derivedAsst[dguRef]) {
                        derivedAsst[dguRef] = Na__DlRoofVent__BuildSizedDguAsset(derivedAsst['44_1001'], sashPaneW, deltaSlopeMm);
                    }
                }
                const basePos = (templates.sashDguNode && Array.isArray(templates.sashDguNode.Node__PositionSuMm))
                    ? [sashMidX, templates.sashDguNode.Node__PositionSuMm[1], templates.sashDguNode.Node__PositionSuMm[2]]
                    : (dguFlatLocal ? Na__DlRoofVent__PointAtXuv(datumOriginSu, sashMidX, -582.0, 55.9731) : [sashMidX, 0.0, 0.0]);
                const baseRot = (templates.sashDguNode && Array.isArray(templates.sashDguNode.Node__RotationSuDeg))
                    ? templates.sashDguNode.Node__RotationSuDeg
                    : (dguFlatLocal ? [Na__DlRoofVent__PITCH_DEG, 0.0, 0.0] : [0.0, 0.0, 0.0]);
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-SASH-DGU-' + idxStr,
                    Node__ParentUid       : sashUid,
                    Node__Kind            : 'ComponentInstance',
                    Node__RefValeId       : dguRef,
                    Node__Label           : '20.4mm Stepped Roof Vent DGU (Bay ' + (b + 1) + ' · ' + Math.round(sashPaneW) + 'mm)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : basePos,
                    Node__RotationSuDeg   : baseRot,
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [Na__DlRoofVent__Round3(sashMidX * 0.12), 0.0, 210.0]
                });
            }

            // 6B. Fixed Lower 28.4 mm Host Roof DGU (44_1004)
            if (derivedAsst['44_1004'] || templates.hostDguNode) {
                const hostGlassL = xLeftBar + C.hostDguHalfGapMm;
                const hostGlassR = xRightBar - C.hostDguHalfGapMm;
                const hostPaneW  = Math.max(60.0, hostGlassR - hostGlassL);
                const hostMidX   = Na__DlRoofVent__Round3(0.5 * (hostGlassL + hostGlassR));
                let hDguRef      = '44_1004';
                let hFlatLocal   = false;
                if (derivedAsst['44_1004']) {
                    const g0 = derivedAsst['44_1004'].DetailAsset__Record__Geometry3d;
                    const v0 = (g0 && Array.isArray(g0.Geometry__VerticesMm)) ? g0.Geometry__VerticesMm : [];
                    if (v0.length > 0) {
                        let zMin = Infinity;
                        let zMax = -Infinity;
                        for (let vi = 0; vi < v0.length; vi++) {
                            if (v0[vi][2] < zMin) zMin = v0[vi][2];
                            if (v0[vi][2] > zMax) zMax = v0[vi][2];
                        }
                        hFlatLocal = (zMax - zMin) < 45.0 && Math.abs(zMin) < 5.0;
                    }
                    hDguRef = '44_1004__CFG_W' + Math.round(hostPaneW * 10);
                    if (!derivedAsst[hDguRef]) {
                        derivedAsst[hDguRef] = Na__DlRoofVent__BuildSizedDguAsset(derivedAsst['44_1004'], hostPaneW, 0.0);
                    }
                }
                let hBasePos = (templates.hostDguNode && Array.isArray(templates.hostDguNode.Node__PositionSuMm))
                    ? [hostMidX, templates.hostDguNode.Node__PositionSuMm[1], templates.hostDguNode.Node__PositionSuMm[2]]
                    : (hFlatLocal ? Na__DlRoofVent__PointAtXuv(datumOriginSu, hostMidX, -612.0, 8.05) : [hostMidX, 0.0, 0.0]);
                hBasePos = Na__DlRoofVent__AddSlopeDelta(hBasePos, deltaSlopeMm);
                const hBaseRot = (templates.hostDguNode && Array.isArray(templates.hostDguNode.Node__RotationSuDeg))
                    ? templates.hostDguNode.Node__RotationSuDeg
                    : (hFlatLocal ? [Na__DlRoofVent__PITCH_DEG, 0.0, 0.0] : [0.0, 0.0, 0.0]);
                nextNodes.push({
                    Node__Uid             : 'CFG-RV-HOST-DGU-' + idxStr,
                    Node__ParentUid       : hostUid,
                    Node__Kind            : 'ComponentInstance',
                    Node__RefValeId       : hDguRef,
                    Node__Label           : '28.4mm Fixed Lower Roof DGU (Bay ' + (b + 1) + ' · ' + Math.round(hostPaneW) + 'mm)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : hBasePos,
                    Node__RotationSuDeg   : hBaseRot,
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, -110.0, 45.0]
                });
            }
        }

        // 7. Mount Top-Hung Concealed Hinges (30_2071 Kerb Leaf + 30_2072 Sash Leaf; 2 pairs for 1/2-bay, 3 pairs for 3-bay)
        const slopeFrameRot = [Na__DlRoofVent__PITCH_DEG, 0.0, 0.0];
        const hingeInset    = Math.min(C.hingeCornerInsetMm, Math.max(70.0, halfW - 65.0));
        const hingeXs       = bays === 3
            ? [Na__DlRoofVent__Round3(-halfW + hingeInset), 0.0, Na__DlRoofVent__Round3(halfW - hingeInset)]
            : [Na__DlRoofVent__Round3(-halfW + hingeInset), Na__DlRoofVent__Round3(halfW - hingeInset)];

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
            // Manual Brass Wind-Up Screwjack (Modeller 6 30_2061..30_2064, CAD R4 & R6)
            const pTrunnionMan = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.manTrunnionUvMm[0] - deltaSlopeMm, C.manTrunnionUvMm[1]);
            const pClevisMan   = Na__DlRoofVent__PointAtXuv(datumOriginSu, 0.0, C.manClevisClosedUvMm[0] - deltaSlopeMm, C.manClevisClosedUvMm[1]);

            const baseUid   = 'CFG-RV-MAN-BASE';
            const barrelUid = 'CFG-RV-MAN-BARREL';
            const rodUid    = 'CFG-RV-MAN-ROD';
            const sashBrUid = 'CFG-RV-MAN-SASH-BRKT';

            const tBase   = templates.manNodesByRef.get('30_2061');
            const tBarrel = templates.manNodesByRef.get('30_2062');
            const tRod    = templates.manNodesByRef.get('30_2063');
            const tSashBr = templates.manNodesByRef.get('30_2064');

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
                    Node__Label           : 'Manual Brass Winder Kerb Gimbal Baseplate',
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
                    Node__Label           : 'Manual Brass Winder Trunnion Swivel Barrel',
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
                    Node__Label           : 'Manual 16mm Brass Threaded Screwjack Rod & Winding Eye',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : clevPos.slice(),
                    Node__RotationSuDeg   : manRodFrameR.slice(),
                    Node__Scale           : [1.0, 1.0, 1.0],
                    Node__ExplodeOffsetMm : [0.0, 0.0, -165.0]
                });
            }

            if (derivedAsst['30_2064'] || tSashBr) {
                nextNodes.push({
                    Node__Uid             : sashBrUid,
                    Node__ParentUid       : sashUid,
                    Node__Kind            : 'ProductInstance',
                    Node__RefValeId       : '30_2064',
                    Node__Label           : 'Manual Brass Winder Sash Pivot Bracket',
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
                Mech__SashClevisNodeUid      : sashBrUid,
                Mech__BasePivotSuMm          : trunPos.slice(),
                Mech__SashClevisClosedSuMm   : clevPos.slice(),
                Mech__SashPivotLocalSuMm     : [0.0, 0.0, 0.0],
                Mech__TrunnionAxisSuVector   : [1.0, 0.0, 0.0],
                Mech__UpSlopeSuVector        : Na__DlRoofVent__UP_SLOPE_SU.slice(),
                Mech__ThreadLeadMm           : C.manThreadLeadMm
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
        Na__DlRoofVent__ParameterDefs,
        Na__DlRoofVent__Presets,
        Na__DlRoofVent__DefaultParams,
        Na__DlRoofVent__NormaliseParams,
        Na__DlRoofVent__SummarizeParams,
        Na__DlRoofVent__ApplyToBundle
    };

// endregion -------------------------------------------------------------------
