/* =============================================================================
   VGHLANTERN - MANUFACTURING TAKEOFF (FACTORY CUTTING SHEETS)
   =============================================================================

   FILE       : VghLantern__Geometry__ManufacturingTakeoff__.js
   NAMESPACE  : VghLantern
   MODULE     : Geometry - ManufacturingTakeoff
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Derive department-specific factory cutting lists and manufacturing
                data (Timber, Sheet Material, Aluminium, Lead, Paint, Pre-Assembly,
                Shipping) from the single solved lantern geometry brain
   CREATED    : 16-Dec-2026

   DESCRIPTION:
   - Pure geometry and manufacturing calculation layer in millimetre space: zero
     DOM access, zero network fetches, zero Three.js imports.
   - Assigns Vale Garden Houses' approved material-class part codes (vgh-standard-codes
     register, approved 16-Dec-2026):
       ST  Structural Timber         (head beam, ridge beam, hip beams)
       DT  Decorative Timber         (glaze bar trims, cornice, eaves trim, ridge block)
       PT  Packer Timber (Not Seen)  (ridge blocking, capping block, hip blocking)
       SM  Sheet Material            (12 mm ply cornice packer, 12 mm hip end cap board)
       AL  Aluminium Fabrication     (mill cores, eaves extrusion, powder-coated caps)
       LD  Leadwork Manufacture      (Code 5 ridge/hip/cowl, Code 4 eaves cover flashing)
       HW  Hardware & Pre-Assembly   (vents, sensors, finials, end caps, fixings)
   - Implements Vale factory rules verified from three real factory reference packs:
       1. Saw Mill rough-sawn timber board ladder (RawHeight = next board >= Final + 5,
          RawWidth = Final + 10, RawLength = BlankFinal + 10; sorted H/W/L descending).
       2. Wood Machine Shop drum sanding (+0.5 mm per marked face prior to sanding).
       3. Seen vs Unseen timber grading (concealed packers/fillets marked NOT SEEN).
       4. Honest long-edge and short-edge cut lengths with mitre and plumb angles
          aligned to BaseFrameAssembly, GlazeBarAssembly (v0.10.27 ridge plumb cut),
          RidgeAssembly, HipAssembly and HipApexCowl.
       5. Paint Shop visible surface area (#.## m2) and paint tin count estimates.

   ============================================================================= */

// =============================================================================
// REGION | Manufacturing Takeoff Module
// =============================================================================

const VghLantern__Geometry__ManufacturingTakeoff = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants and Vale Standard Code Prefixes
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Vale Standard Part Code Prefixes (16-Dec-2026)
    // ------------------------------------------------------------
    // Single assignment point per code (vgh-standard-codes skill). Never re-prefix
    // downstream: every table, diagram and badge reads Code from the item record.
    const CODE_PREFIX_STRUCTURAL_TIMBER  =  'ST';
    const CODE_PREFIX_DECORATIVE_TIMBER  =  'DT';
    const CODE_PREFIX_PACKER_TIMBER      =  'PT';
    const CODE_PREFIX_SHEET_MATERIAL     =  'SM';
    const CODE_PREFIX_ALUMINIUM          =  'AL';
    const CODE_PREFIX_LEAD               =  'LD';
    const CODE_PREFIX_HARDWARE           =  'HW';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Numeric Guards and Block Keys
    // ------------------------------------------------------------
    const DEG_TO_RAD          =  Math.PI / 180;
    const RAD_TO_DEG          =  180 / Math.PI;
    const MM_PER_METRE        =  1000;
    const SQMM_PER_SQM        =  1000000;
    const CUMM_PER_CUM        =  1000000000;
    const SQUARE_TOLERANCE_MM =  0.5;

    const BLOCK_IDENTITY      =  'Lantern__Identity__Config';
    const BLOCK_FORM          =  'Lantern__Form__Config';
    const BLOCK_DIMENSIONS    =  'Lantern__Dimensions__Config';
    const BLOCK_GLAZING_BARS  =  'Lantern__GlazingBars__Config';
    const BLOCK_RIDGE_HIPS    =  'Lantern__RidgeAndHips__Config';
    const BLOCK_FINIALS       =  'Lantern__Finials__Config';
    const BLOCK_FINISH        =  'Lantern__FinishAndGlazing__Config';
    const BLOCK_JOINERY       =  'Lantern__InteriorJoinery__Config';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Default Rules (Mirror Na__Specification__Config.json)
    // ------------------------------------------------------------
    // Callers pass config rules from Na__Specification__Config.json; these mirror
    // the shipped values so headless Node checks run cleanly without a fetch.
    const DEFAULT_TIMBER_RULES  =  {
        Provisional                 : false,
        StockConfirmedDate          : '16-Dec-2026',
        StandardBoardThicknessesMm  : [25, 38, 50, 63, 75, 100, 125, 150],
        MinHeightPlaningAllowanceMm : 5,
        WidthPlaningAllowanceMm     : 10,
        LengthRawTrimAllowanceMm    : 10,
        BlankMachiningAllowanceMm   : 75,
        BlankLengthRoundStepMm      : 50,
        MaxSinglePieceLengthMm      : 4800,
        CurrentTimberStock          : {
            'Sapele': [
                { Imperial: '1"',     ThicknessMm: 25,  MaxLengthMm: 5100 },
                { Imperial: '1 1/2"', ThicknessMm: 38,  MaxLengthMm: 4800 },
                { Imperial: '2"',     ThicknessMm: 50,  MaxLengthMm: 4800 },
                { Imperial: '2 1/2"', ThicknessMm: 63,  MaxLengthMm: 5700 },
                { Imperial: '3"',     ThicknessMm: 75,  MaxLengthMm: 5100 },
                { Imperial: '4"',     ThicknessMm: 100, MaxLengthMm: 4800 }
            ],
            'Douglas Fir': [
                { Imperial: '1"',     ThicknessMm: 25,  MaxLengthMm: 3600 },
                { Imperial: '1 1/2"', ThicknessMm: 38,  MaxLengthMm: 3000 },
                { Imperial: '2"',     ThicknessMm: 50,  MaxLengthMm: 5100 },
                { Imperial: '2 1/2"', ThicknessMm: 63,  MaxLengthMm: 6000 },
                { Imperial: '3"',     ThicknessMm: 75,  MaxLengthMm: 6600 },
                { Imperial: '4"',     ThicknessMm: 100, MaxLengthMm: 7200 }
            ],
            'Tulipwood': [
                { Imperial: '1"',     ThicknessMm: 25,  MaxLengthMm: 4900 },
                { Imperial: '2"',     ThicknessMm: 50,  MaxLengthMm: 4800 },
                { Imperial: '2 1/2"', ThicknessMm: 63,  MaxLengthMm: 3600 }
            ],
            'Accoya': [
                { Imperial: '2"',     ThicknessMm: 50,  MaxLengthMm: 4800 }
            ]
        },
        DrumSandingPassMm           : 0.5,
        SheetStockWidthMm           : 1220,
        SheetStockLengthMm          : 2440,
        SheetWasteFactor            : 1.15
    };

    const DEFAULT_PAINT_RULES  =  {
        Provisional          : true,
        CoverageSqMPerLitre  : 12,
        CoatCount            : 3,
        CoatSummary          : '1 x primer + 2 x finish coats',
        WasteFactor          : 1.1,
        TinVolumeLitres      : 2.5,
        TinLabel             : '2.5 L tin'
    };

    const DEFAULT_LEAD_RULES  =  {
        Code4WeightKgPerSqM      : 20.41,
        Code5WeightKgPerSqM      : 25.4,
        Code4ThicknessMm         : 1.8,
        Code5ThicknessMm         : 2.24,
        BaseCoverGirthMm         : 188,
        RidgeFlashingGirthMm     : 290,
        HipFlashingGirthMm       : 178,
        EavesCornerFoldMarginMm  : 14
    };

    const DEFAULT_FIXING_RULES  =  {
        Provisional                  : true,
        PinSpacingMm                 : 2500,
        EavesScrewSpacingMm          : 600,
        NeopreneTapeAllowanceFactor  : 1.05
    };

    const DEFAULT_SHIPPING_RULES  =  {
        Provisional                : true,
        GlassDensityKgPerSqMPerMm  : 2.5,
        TimberDensityKgPerCuM      : 640,
        AluminiumDensityKgPerCuM   : 2700
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | General Math, Config and Rule Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Round a Value to N Decimal Places
    // ------------------------------------------------------------
    function VghLantern__Mfg__Round(value, decimals) {
        var factor  =  Math.pow(10, decimals || 0);
        return Math.round((Number(value) || 0) * factor) / factor;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Round Up to the Next Multiple of StepMm
    // ------------------------------------------------------------
    function VghLantern__Mfg__CeilStep(value, stepMm) {
        var step  =  Math.max(1, Number(stepMm) || 50);
        return Math.ceil((Math.max(0, Number(value) || 0) - 1e-6) / step) * step;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Merge a Caller Rules Block Over Defaults
    // ------------------------------------------------------------
    function VghLantern__Mfg__MergeRules(defaults, supplied) {
        var out   =  {};
        var keys  =  Object.keys(defaults);
        var i, k;
        for (i = 0; i < keys.length; i++) {
            k       =  keys[i];
            out[k]  =  (supplied && supplied[k] !== undefined && supplied[k] !== null) ? supplied[k] : defaults[k];
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a Lantern Block Field Safely
    // ------------------------------------------------------------
    function VghLantern__Mfg__Read(lantern, blockKey, fieldKey, fallback) {
        var block  =  lantern ? lantern[blockKey] : null;
        if (!block) return fallback;
        var val  =  block[fieldKey];
        return (val === undefined || val === null || val === '') ? fallback : val;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | True When the Lantern's Ridge Type Carries Aluminium Capping
    // ------------------------------------------------------------
    function VghLantern__Mfg__RidgeHasCapping(lantern) {
        var RidgeLoader  =  window.VghLantern__AppData__RidgeSystemLoader;
        if (RidgeLoader && typeof RidgeLoader.VghLantern__RidgeSystemLoader__AllowsEndCaps === 'function') {
            return RidgeLoader.VghLantern__RidgeSystemLoader__AllowsEndCaps(lantern) === true;
        }
        var typeKey  =  VghLantern__Mfg__Read(lantern, BLOCK_RIDGE_HIPS, 'Lantern__RidgeAndHips__Config__RidgeTypeKey', 'aluminiumCapped');
        return typeKey !== 'leadedOnly';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Next Standard Rough-Sawn Board Thickness
    // ------------------------------------------------------------
    // Vale Saw Mill rule (proven 40/40 rows across 3 factory packs, 16-Dec-2026):
    // smallest board thickness in StandardBoardThicknessesMm >= FinalThickness + 5 mm.
    function VghLantern__Mfg__RawBoardThicknessMm(finalThicknessMm, timberRules) {
        var target   =  Math.ceil(Number(finalThicknessMm) || 0) + Number(timberRules.MinHeightPlaningAllowanceMm);
        var ladder   =  Array.isArray(timberRules.StandardBoardThicknessesMm)
            ? timberRules.StandardBoardThicknessesMm
            : DEFAULT_TIMBER_RULES.StandardBoardThicknessesMm;
        var i;
        for (i = 0; i < ladder.length; i++) {
            if (Number(ladder[i]) >= target) return Number(ladder[i]);
        }
        return VghLantern__Mfg__CeilStep(target, 25);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Count Marked Drum-Sanding Faces Along Each Axis
    // ------------------------------------------------------------
    // Top & Bottom are the two broad faces across Thickness (H); Left & Right are
    // the two narrow edges across Width (W). Unseen timber always gets zero passes.
    function VghLantern__Mfg__SandingProfile(seen, sandFaces, passMm) {
        var faces  =  (seen === true && sandFaces)
            ? {
                Top    : sandFaces.Top    === true,
                Bottom : sandFaces.Bottom === true,
                Left   : sandFaces.Left   === true,
                Right  : sandFaces.Right  === true
            }
            : { Top: false, Bottom: false, Left: false, Right: false };

        var hPasses  =  (faces.Top ? 1 : 0) + (faces.Bottom ? 1 : 0);
        var wPasses  =  (faces.Left ? 1 : 0) + (faces.Right ? 1 : 0);
        var step     =  Number(passMm) || 0.5;

        return {
            Faces          : faces,
            TotalPasses    : hPasses + wPasses,
            DeltaThickMm   : VghLantern__Mfg__Round(hPasses * step, 2),
            DeltaWidthMm   : VghLantern__Mfg__Round(wPasses * step, 2)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Normalise Species Name for Factory Sheets
    // ------------------------------------------------------------
    function VghLantern__Mfg__CleanSpecies(specMaterial) {
        var raw  =  String(specMaterial || '').trim();
        if (!raw) return 'Hardwood';
        if (/sapele/i.test(raw))      return 'Sapele';
        if (/douglas\s*fir/i.test(raw)) return 'Douglas Fir';
        if (/accoya/i.test(raw))      return 'Accoya';
        if (/tulip/i.test(raw))       return 'Tulipwood';
        if (/marine\s*ply/i.test(raw))return '12mm Marine Ply';
        if (/plywood/i.test(raw))     return '12mm Plywood';
        if (/18mm.*timber/i.test(raw))return 'Tulipwood / Sapele';
        return raw;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Perimeter Side Pair (Collapses Square Lanterns)
    // ------------------------------------------------------------
    // Returns 1 entry of Qty 4 when long and short sides match within 0.5 mm,
    // otherwise 2 entries (Long Sides Qty 2, Short Sides Qty 2).
    function VghLantern__Mfg__PerimeterPairs(longOuterMm, shortOuterMm, edgeDeltaMm) {
        var delta  =  Math.max(0, Number(edgeDeltaMm) || 0);
        var longS  =  Math.max(0, longOuterMm - delta);
        var shortS =  Math.max(0, shortOuterMm - delta);

        if (Math.abs(longOuterMm - shortOuterMm) <= SQUARE_TOLERANCE_MM) {
            return [{
                SideSuffix   : 'all',
                SideLabel    : 'All 4 Sides',
                Qty          : 4,
                LongEdgeMm   : longOuterMm,
                ShortEdgeMm  : longS
            }];
        }

        return [
            {
                SideSuffix   : 'long',
                SideLabel    : 'Long Sides',
                Qty          : 2,
                LongEdgeMm   : longOuterMm,
                ShortEdgeMm  : longS
            },
            {
                SideSuffix   : 'short',
                SideLabel    : 'Short Sides',
                Qty          : 2,
                LongEdgeMm   : shortOuterMm,
                ShortEdgeMm  : shortS
            }
        ];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Timber Shop Derivation (Saw Mill, Finished Timber, Sheet Material)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve Yard Stock Match & Max Length for Species + Thickness
    // ------------------------------------------------------------
    // Uses Vale Timber Shop's current yard stock list (16-Dec-2026) so split lengths
    // match each species and board thickness (e.g. 63 mm Sapele up to 5.7 m, 50 mm
    // Douglas Fir up to 5.1 m, 100 mm Douglas Fir up to 7.2 m) while flagging
    // oversized or non-stock sections as buy-in / laminate per job.
    function VghLantern__Mfg__ResolveStockEntry(species, rawThicknessMm, timberRules) {
        var stockTable  =  (timberRules && timberRules.CurrentTimberStock) || DEFAULT_TIMBER_RULES.CurrentTimberStock;
        var fallbackMax =  Math.max(1000, Number(timberRules.MaxSinglePieceLengthMm) || 4800);
        var key         =  String(species || '').trim();
        var list        =  stockTable[key] || null;

        if (!list) {
            if (/sapele/i.test(key))       list = stockTable['Sapele'] || null;
            else if (/douglas|d\/f/i.test(key)) list = stockTable['Douglas Fir'] || null;
            else if (/tulip/i.test(key))   list = stockTable['Tulipwood'] || null;
            else if (/accoya/i.test(key))  list = stockTable['Accoya'] || null;
        }

        if (!Array.isArray(list) || !list.length) {
            return {
                InStock     : false,
                Imperial    : '',
                MaxLengthMm : fallbackMax,
                StockNote   : 'Buy-in per job'
            };
        }

        var i, entry;
        var thickest  =  list[0];
        for (i = 0; i < list.length; i++) {
            entry  =  list[i];
            if (Number(entry.ThicknessMm) > Number(thickest.ThicknessMm)) thickest = entry;
            if (Number(entry.ThicknessMm) === Number(rawThicknessMm)) {
                var maxM  =  (Number(entry.MaxLengthMm) / MM_PER_METRE).toFixed(1);
                return {
                    InStock     : true,
                    Imperial    : entry.Imperial || '',
                    MaxLengthMm : Number(entry.MaxLengthMm) || fallbackMax,
                    StockNote   : 'In stock (' + (entry.Imperial || (rawThicknessMm + ' mm')) + ' \u00B7 max ' + maxM + ' m)'
                };
            }
        }

        var thickestLen  =  Number(thickest.MaxLengthMm) || fallbackMax;
        if (Number(rawThicknessMm) > Number(thickest.ThicknessMm)) {
            return {
                InStock     : false,
                Imperial    : '',
                MaxLengthMm : thickestLen,
                StockNote   : 'Buy-in / laminate (> ' + (thickest.Imperial || (thickest.ThicknessMm + ' mm')) + ' stock)'
            };
        }

        return {
            InStock     : false,
            Imperial    : '',
            MaxLengthMm : thickestLen,
            StockNote   : 'Buy-in per job (not in yard stock)'
        };
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Push One Solid Timber Manufacturing Item
    // ------------------------------------------------------------
    // Orient sections the Vale Saw Mill way: FinalThicknessMm is the thinner board
    // dimension (Height on Vale sheets), FinalWidthMm is the wider rip dimension.
    function VghLantern__Mfg__BuildTimberItem(spec, timberRules) {
        var sand      =  VghLantern__Mfg__SandingProfile(spec.Seen, spec.SandFaces, timberRules.DrumSandingPassMm);
        var finalT    =  VghLantern__Mfg__Round(spec.FinalThicknessMm, 1);
        var finalW    =  VghLantern__Mfg__Round(spec.FinalWidthMm, 1);
        var preSandT  =  VghLantern__Mfg__Round(finalT + sand.DeltaThickMm, 1);
        var preSandW  =  VghLantern__Mfg__Round(finalW + sand.DeltaWidthMm, 1);
        var species   =  VghLantern__Mfg__CleanSpecies(spec.SpecMaterial);

        var longMm    =  Math.round(Math.max(0, Number(spec.LongEdgeMm) || 0));
        var shortMm   =  Math.round(Math.max(0, Number(spec.ShortEdgeMm != null ? spec.ShortEdgeMm : longMm)));
        var faceMm    =  spec.FaceLengthMm != null ? Math.round(spec.FaceLengthMm) : longMm;

        // Board thickness first so per-species, per-thickness stock max length drives splits.
        var rawT        =  VghLantern__Mfg__RawBoardThicknessMm(Math.max(finalT, preSandT), timberRules);
        var stockInfo   =  VghLantern__Mfg__ResolveStockEntry(species, rawT, timberRules);
        var trimAllowMm =  Number(timberRules.LengthRawTrimAllowanceMm) || 10;
        var roundStepMm =  Math.max(1, Number(timberRules.BlankLengthRoundStepMm) || 50);
        var stockMaxMm  =  Math.max(1000, Number(stockInfo.MaxLengthMm) || Number(timberRules.MaxSinglePieceLengthMm) || 4800);
        var maxBlankMm  =  Math.max(roundStepMm, Math.floor((stockMaxMm - trimAllowMm) / roundStepMm) * roundStepMm);

        // Rough-sawn blank length: long point + machining allowance, rounded up to
        // 50 mm step; splits IN 2 (or more) so raw length never exceeds stockMaxMm.
        var fullBlankMm   =  VghLantern__Mfg__CeilStep(longMm + Number(timberRules.BlankMachiningAllowanceMm), roundStepMm);
        var splitCount    =  fullBlankMm > maxBlankMm ? Math.ceil(fullBlankMm / maxBlankMm) : 1;
        var pieceBlankMm  =  splitCount > 1
            ? VghLantern__Mfg__CeilStep(fullBlankMm / splitCount, roundStepMm)
            : fullBlankMm;

        var rawW       =  Math.ceil(Math.max(finalW, preSandW)) + Number(timberRules.WidthPlaningAllowanceMm);
        var rawL       =  pieceBlankMm + trimAllowMm;
        var rawQty     =  (Number(spec.Qty) || 0) * splitCount;

        var volumeCuM  =  (finalT * finalW * longMm * (Number(spec.Qty) || 0)) / CUMM_PER_CUM;

        return {
            RowKey            : spec.RowKey,
            Code              : '',                                            // <-- Assigned once sorted within its ST / DT / PT class
            CodeClass         : spec.CodeClass,                                // <-- 'ST' | 'DT' | 'PT'
            PartName          : spec.PartName,
            SideLabel         : spec.SideLabel || '',
            ProfileId         : spec.ProfileId || '',
            Species           : species,
            StockInYard       : stockInfo.InStock === true,
            StockImperial     : stockInfo.Imperial || '',
            StockMaxLengthMm  : stockMaxMm,
            StockNote         : stockInfo.StockNote || '',
            Seen              : spec.Seen === true,
            GradeLabel        : spec.Seen === true ? 'SEEN' : 'NOT SEEN',
            Qty               : Number(spec.Qty) || 0,
            RawQty            : rawQty,
            SplitCount        : splitCount,
            SplitNote         : splitCount > 1 ? ('IN ' + splitCount) : '',
            FinalThicknessMm  : finalT,
            FinalWidthMm      : finalW,
            PreSandThicknessMm: preSandT,
            PreSandWidthMm    : preSandW,
            RawThicknessMm    : rawT,
            RawWidthMm        : rawW,
            BlankLengthMm     : pieceBlankMm,
            RawLengthMm       : rawL,
            LongEdgeMm        : longMm,
            ShortEdgeMm       : shortMm,
            FaceLengthMm      : faceMm,
            LeftCutDeg        : VghLantern__Mfg__Round(spec.LeftCutDeg != null ? spec.LeftCutDeg : 90, 1),
            RightCutDeg       : VghLantern__Mfg__Round(spec.RightCutDeg != null ? spec.RightCutDeg : 90, 1),
            CutKind           : spec.CutKind || 'square',                      // <-- 'square' | 'mitre45Ext' | 'mitre45Int' | 'plumbOneEnd' | 'plumbBothParallel' | 'octBlock'
            MitrePlane        : spec.MitrePlane || 'elevation',                // <-- 'plan' | 'elevation'
            BevelNote         : spec.BevelNote || '',
            SpecialOps        : spec.SpecialOps || '/',
            MachineRoute      : spec.MachineRoute || '',
            SandFaces         : sand.Faces,
            SandPassCount     : sand.TotalPasses,
            Paintable         : spec.Paintable === true,
            PaintFinish       : spec.PaintFinish || '',
            PaintablePerimMm  : Number(spec.PaintablePerimMm) || 0,
            PaintAreaSqM      : spec.Paintable === true
                ? ((Number(spec.PaintablePerimMm) || 0) * longMm * (Number(spec.Qty) || 0)) / SQMM_PER_SQM
                : 0,
            VolumeCuM         : volumeCuM
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Derive All Solid Timber and Sheet Material Items
    // ------------------------------------------------------------
    function VghLantern__Mfg__BuildTimberItems(skeleton, barSet, lantern, meta, timberRules) {
        var solidItems  =  [];
        var sheetItems  =  [];

        var BaseFrameGeom   =  window.VghLantern__Geometry__BaseFrameAssembly;
        var RidgeGeom       =  window.VghLantern__Geometry__RidgeAssembly;
        var HipGeom         =  window.VghLantern__Geometry__HipAssembly;
        var RidgeLoader     =  window.VghLantern__AppData__RidgeSystemLoader;
        var HipLoader       =  window.VghLantern__AppData__HipSystemLoader;
        var JoineryLoader   =  window.VghLantern__AppData__InteriorJoinerySystemLoader;
        var GlazeBarLoader  =  window.VghLantern__AppData__GlazeBarSystemLoader;

        var pitchRad        =  meta.PitchDegrees * DEG_TO_RAD;
        var hipPitchRad     =  meta.HipPitchDegrees * DEG_TO_RAD;
        var joineryFinish   =  meta.JoineryFinish;

        // 1. HEAD BEAM (46_1001) - Structural Timber (ST), 96 x 125 Sapele, 45 deg external mitres
        var headPairs  =  VghLantern__Mfg__PerimeterPairs(meta.WidthMm, meta.DepthMm, 250);
        var i, p;
        for (i = 0; i < headPairs.length; i++) {
            p  =  headPairs[i];
            solidItems.push(VghLantern__Mfg__BuildTimberItem({
                RowKey           : 'timber__headBeam__' + p.SideSuffix,
                CodeClass        : CODE_PREFIX_STRUCTURAL_TIMBER,
                PartName         : 'Head Beam',
                SideLabel        : p.SideLabel,
                ProfileId        : '46_1001',
                SpecMaterial     : 'Sapele Hardwood',
                Seen             : false,
                Qty              : p.Qty,
                FinalThicknessMm : 96,
                FinalWidthMm     : 125,
                LongEdgeMm       : p.LongEdgeMm,
                ShortEdgeMm      : p.ShortEdgeMm,
                LeftCutDeg       : 45,
                RightCutDeg      : 45,
                CutKind          : 'mitre45Ext',
                MitrePlane       : 'plan',
                BevelNote        : 'Weathered top @ ' + VghLantern__Mfg__Round(meta.PitchDegrees, 1) + ' deg',
                SpecialOps       : 'R',
                MachineRoute     : 'TO ROUTER',
                SandFaces        : null,
                Paintable        : false
            }, timberRules));
        }

        // 2. RIDGE TIMBER MEMBERS (Hipped Ridge only)
        if (meta.RidgeLengthMm > 1 && RidgeGeom) {
            var facetInset  =  Number(RidgeGeom.VghLantern__RidgeAssembly__BlockGeometry().FacetInsetMm) || 67.5;
            var hasCapping  =  VghLantern__Mfg__RidgeHasCapping(lantern);

            // Ridge Beam (47_2021) - Structural Timber (ST), 56 x RidgeDepthMm Sapele, SEEN, 2x drum sanded
            var ridgeBeamLen  =  Math.max(0, meta.RidgeLengthMm - (facetInset * 2));
            if (ridgeBeamLen > 0) {
                solidItems.push(VghLantern__Mfg__BuildTimberItem({
                    RowKey           : 'timber__ridgeBeam',
                    CodeClass        : CODE_PREFIX_STRUCTURAL_TIMBER,
                    PartName         : 'Ridge Beam',
                    SideLabel        : 'Centre Ridge',
                    ProfileId        : '47_2021',
                    SpecMaterial     : 'Sapele Hardwood',
                    Seen             : true,
                    Qty              : 1,
                    FinalThicknessMm : 56,
                    FinalWidthMm     : meta.RidgeDepthMm,
                    LongEdgeMm       : ridgeBeamLen,
                    ShortEdgeMm      : ridgeBeamLen,
                    LeftCutDeg       : 90,
                    RightCutDeg      : 90,
                    CutKind          : 'square',
                    MitrePlane       : 'elevation',
                    BevelNote        : '24 mm moulded nose; square plumb ends into octagonal blocks',
                    SpecialOps       : '2+R',
                    MachineRoute     : 'ON MOULDER / ROUTER',
                    SandFaces        : { Top: true, Bottom: true, Left: false, Right: false },
                    Paintable        : true,
                    PaintFinish      : joineryFinish,
                    PaintablePerimMm : (2 * meta.RidgeDepthMm) + 100
                }, timberRules));
            }

            // Ridge Blocking (47_2101) - Packer Timber (PT), 51 x 78 Sapele, NOT SEEN
            solidItems.push(VghLantern__Mfg__BuildTimberItem({
                RowKey           : 'timber__ridgeBlocking',
                CodeClass        : CODE_PREFIX_PACKER_TIMBER,
                PartName         : 'Ridge Blocking',
                SideLabel        : 'Under Lead',
                ProfileId        : '47_2101',
                SpecMaterial     : 'Sapele Hardwood',
                Seen             : false,
                Qty              : 1,
                FinalThicknessMm : 51,
                FinalWidthMm     : 78,
                LongEdgeMm       : meta.RidgeLengthMm,
                ShortEdgeMm      : meta.RidgeLengthMm,
                LeftCutDeg       : 90,
                RightCutDeg      : 90,
                CutKind          : 'square',
                MitrePlane       : 'elevation',
                BevelNote        : 'Seating faces bevelled @ ' + VghLantern__Mfg__Round(meta.PitchDegrees, 1) + ' deg',
                SpecialOps       : '2',
                MachineRoute     : 'RIP & BEVEL',
                SandFaces        : null,
                Paintable        : false
            }, timberRules));

            // Ridge Capping Block (47_2202) - Packer Timber (PT), 20 x 70 Sapele, NOT SEEN (capped ridge only)
            if (hasCapping) {
                solidItems.push(VghLantern__Mfg__BuildTimberItem({
                    RowKey           : 'timber__ridgeCappingBlock',
                    CodeClass        : CODE_PREFIX_PACKER_TIMBER,
                    PartName         : 'Ridge Capping Block',
                    SideLabel        : 'Under Ali Cap',
                    ProfileId        : '47_2202',
                    SpecMaterial     : 'Sapele Hardwood',
                    Seen             : false,
                    Qty              : 1,
                    FinalThicknessMm : 20,
                    FinalWidthMm     : 70,
                    LongEdgeMm       : meta.RidgeLengthMm,
                    ShortEdgeMm      : meta.RidgeLengthMm,
                    LeftCutDeg       : 90,
                    RightCutDeg      : 90,
                    CutKind          : 'square',
                    MitrePlane       : 'elevation',
                    BevelNote        : 'Plain rectangular upstand packer under ridge cap',
                    SpecialOps       : '/',
                    MachineRoute     : 'STRAIGHT CUT',
                    SandFaces        : null,
                    Paintable        : false
                }, timberRules));
            }
        }

        // 3. HIP TIMBER MEMBERS (4 Hips)
        if (meta.HipLengthMm > 1 && meta.HipCount > 0 && HipGeom) {
            var hipEnds       =  HipGeom.VghLantern__HipAssembly__EndTreatments();
            var cosHip        =  Math.cos(hipPitchRad);
            var tanHip        =  Math.tan(hipPitchRad);
            var horizInset    =  (Number(hipEnds.BlockFacetInsetMm) || 67.5) + (Number(hipEnds.EavesPlumbCutInsetMm) || 18);
            var hipFaceLen    =  Math.max(0, meta.HipLengthMm - (horizInset / Math.max(0.1, cosHip)));
            var hipDepth      =  meta.HipDepthMm;
            var hipBevelShift =  hipDepth * tanHip;
            var hipPlumbDeg   =  90 - meta.HipPitchDegrees;

            // Hip Beam (48_2021) - Structural Timber (ST), 56 x HipDepthMm Sapele, SEEN, 2x drum sanded
            solidItems.push(VghLantern__Mfg__BuildTimberItem({
                RowKey           : 'timber__hipBeam',
                CodeClass        : CODE_PREFIX_STRUCTURAL_TIMBER,
                PartName         : 'Hip Beam',
                SideLabel        : 'All ' + meta.HipCount + ' Hips',
                ProfileId        : '48_2021',
                SpecMaterial     : 'Sapele Hardwood',
                Seen             : true,
                Qty              : meta.HipCount,
                FinalThicknessMm : 56,
                FinalWidthMm     : hipDepth,
                LongEdgeMm       : hipFaceLen + hipBevelShift,
                ShortEdgeMm      : Math.max(0, hipFaceLen - hipBevelShift),
                FaceLengthMm     : hipFaceLen,
                LeftCutDeg       : hipPlumbDeg,
                RightCutDeg      : hipPlumbDeg,
                CutKind          : 'plumbBothParallel',
                MitrePlane       : 'elevation',
                BevelNote        : 'Parallel plumb cuts @ ' + VghLantern__Mfg__Round(meta.HipPitchDegrees, 1) + ' deg off square (' + VghLantern__Mfg__Round(hipPlumbDeg, 1) + ' deg); 24 mm moulded nose',
                SpecialOps       : '2+R',
                MachineRoute     : 'ON MOULDER / ROUTER',
                SandFaces        : { Top: true, Bottom: true, Left: false, Right: false },
                Paintable        : true,
                PaintFinish      : joineryFinish,
                PaintablePerimMm : (2 * hipDepth) + 100
            }, timberRules));

            // Hip Blocking (48_2101) - Packer Timber (PT), 39 x 51 Sapele, NOT SEEN
            var hips         =  HipGeom.VghLantern__HipAssembly__HipMembers(skeleton) || [];
            var coverGain    =  hips.length > 0
                ? Number(HipGeom.VghLantern__HipAssembly__OversailLengthMm(hips[0], meta.PitchDegrees)) || 0
                : 0;
            var closureCfg   =  typeof HipGeom.VghLantern__HipAssembly__CornerClosureConfig === 'function'
                ? HipGeom.VghLantern__HipAssembly__CornerClosureConfig()
                : null;
            var endTrimBack  =  (closureCfg && closureCfg.Enabled)
                ? (Number(closureCfg.CapBoardThicknessMm) || 12) + (Number(closureCfg.LeadEnvelopeThicknessMm) || 2)
                : 0;
            var hipBlockLen  =  Math.max(0, meta.HipLengthMm + coverGain - endTrimBack);
            var hipBlockShort=  Math.max(0, hipBlockLen - (39 * tanHip));

            solidItems.push(VghLantern__Mfg__BuildTimberItem({
                RowKey           : 'timber__hipBlocking',
                CodeClass        : CODE_PREFIX_PACKER_TIMBER,
                PartName         : 'Hip Blocking Fillet',
                SideLabel        : 'Under Hip Lead',
                ProfileId        : '48_2101',
                SpecMaterial     : 'Sapele Hardwood',
                Seen             : false,
                Qty              : meta.HipCount,
                FinalThicknessMm : 39,
                FinalWidthMm     : 51,
                LongEdgeMm       : hipBlockLen,
                ShortEdgeMm      : hipBlockShort,
                LeftCutDeg       : hipPlumbDeg,
                RightCutDeg      : 90,
                CutKind          : 'plumbOneEnd',
                MitrePlane       : 'elevation',
                BevelNote        : 'Backing bevel @ ' + VghLantern__Mfg__Round(meta.HipSectionAngleDeg, 1) + ' deg; trimmed ' + endTrimBack + ' mm back for ply cap & lead',
                SpecialOps       : '2',
                MachineRoute     : 'BEVEL RIP',
                SandFaces        : null,
                Paintable        : false
            }, timberRules));

            // Hip End Cap Board (48_2111) - Sheet Material (SM), 12 mm Marine Plywood, NOT SEEN
            if (closureCfg && closureCfg.Enabled) {
                var capW   =  51;
                var capH   =  40;
                var capAreaSqM  =  (capW * capH * meta.HipCount) / SQMM_PER_SQM;
                sheetItems.push({
                    RowKey         : 'sheet__hipEndCapBoard',
                    Code           : '',
                    PartName       : 'Hip End Cap Board (Contoured)',
                    SideLabel      : 'All ' + meta.HipCount + ' Hip Corners',
                    ProfileId      : '48_2111',
                    Material       : '12mm Marine Plywood',
                    ThicknessMm    : 12,
                    Seen           : false,
                    GradeLabel     : 'NOT SEEN',
                    Qty            : meta.HipCount,
                    CutWidthMm     : capW,
                    CutLengthMm    : capH,
                    ShortEdgeMm    : capH,
                    LeftCutDeg     : 90,
                    RightCutDeg    : 90,
                    ShapeKind      : 'hipCapContour',
                    AreaEachSqM    : VghLantern__Mfg__Round((capW * capH) / SQMM_PER_SQM, 4),
                    AreaTotalSqM   : VghLantern__Mfg__Round(capAreaSqM, 4),
                    BevelNote      : 'Contoured to pitch-adapted hip blocking (' + VghLantern__Mfg__Round(meta.HipSectionAngleDeg, 1) + ' deg backing); sits behind 2 mm sealed lead envelope',
                    VolumeCuM      : (12 * capW * capH * meta.HipCount) / CUMM_PER_CUM
                });
            }
        }

        // 4. OCTAGONAL RIDGE BLOCK (47_1001) - Decorative Timber (DT), turned solid Sapele
        if (RidgeGeom && RidgeLoader) {
            var blockPlacements  =  RidgeGeom.VghLantern__RidgeAssembly__BlockPlacements(skeleton) || [];
            var blockRel         =  RidgeLoader.VghLantern__RidgeSystemLoader__BlockRelationship();
            if (blockPlacements.length > 0 && blockRel) {
                var depths       =  RidgeGeom.VghLantern__RidgeAssembly__DepthResolution(lantern, skeleton);
                var authoredH    =  Math.abs(Number(blockRel.TurningBaseZMm) - Number(blockRel.PrismTopZMm)) || 380;
                var stretchedH   =  Math.round(authoredH + Math.abs(Number(depths.Ridge.DeltaFromAuthoredMm) || 0));
                var acrossFlats  =  Number(blockRel.AcrossFlatsMm) || 135;
                // Exposed painted surface: 8 prism sides (circumference ~ 8 * 55.9 = 447 mm) * height
                var blockPerim   =  447;

                solidItems.push(VghLantern__Mfg__BuildTimberItem({
                    RowKey           : 'timber__ridgeBlock',
                    CodeClass        : CODE_PREFIX_DECORATIVE_TIMBER,
                    PartName         : 'Octagonal Ridge Block (Turned)',
                    SideLabel        : blockPlacements.length === 1 ? 'Pyramid Apex' : 'Ridge Ends',
                    ProfileId        : blockRel.BlockAssetId || '47_1001',
                    SpecMaterial     : 'Sapele Hardwood',
                    Seen             : true,
                    Qty              : blockPlacements.length,
                    FinalThicknessMm : acrossFlats,
                    FinalWidthMm     : acrossFlats,
                    LongEdgeMm       : stretchedH,
                    ShortEdgeMm      : stretchedH,
                    LeftCutDeg       : 90,
                    RightCutDeg      : 90,
                    CutKind          : 'octBlock',
                    MitrePlane       : 'elevation',
                    BevelNote        : acrossFlats + ' mm A/F octagonal prism + lathe-turned drop finial boss',
                    SpecialOps       : 'R',
                    MachineRoute     : 'CNC / LATHE TURNING',
                    SandFaces        : null,
                    Paintable        : true,
                    PaintFinish      : joineryFinish,
                    PaintablePerimMm : blockPerim
                }, timberRules));
            }
        }

        // 5. INTERIOR JOINERY (Cornice, Eaves Trim, 12 mm Ply Cornice Packer)
        var joineryParts  =  JoineryLoader
            ? (JoineryLoader.VghLantern__InteriorJoinerySystemLoader__DescribeParts(lantern) || [])
            : [];
        var jIdx, jPart;
        for (jIdx = 0; jIdx < joineryParts.length; jIdx++) {
            jPart  =  joineryParts[jIdx];

            if (jPart.PartKey === 'cornice') {
                var cThick  =  Math.round(Math.abs((Number(jPart.SectionMaxXMm) || 68) - (Number(jPart.SectionMinXMm) || 7)));
                var cHeight =  Math.round(Math.abs((Number(jPart.SectionMaxYMm) || -73) - (Number(jPart.SectionMinYMm) || -151)));
                var cOuterW =  meta.EavesWidthMm - (2 * (Number(jPart.SectionMinXMm) || 7));
                var cOuterD =  meta.EavesDepthMm - (2 * (Number(jPart.SectionMinXMm) || 7));
                var cPairs  =  VghLantern__Mfg__PerimeterPairs(cOuterW, cOuterD, 2 * cThick);
                var cPerim  =  jPart.AssetId === '49_1002' ? 195 : 125;

                for (i = 0; i < cPairs.length; i++) {
                    p  =  cPairs[i];
                    solidItems.push(VghLantern__Mfg__BuildTimberItem({
                        RowKey           : 'timber__cornice__' + p.SideSuffix,
                        CodeClass        : CODE_PREFIX_DECORATIVE_TIMBER,
                        PartName         : jPart.PartName || 'Interior Cornice',
                        SideLabel        : p.SideLabel,
                        ProfileId        : jPart.AssetId || '',
                        SpecMaterial     : jPart.SpecMaterial || 'Sapele Hardwood',
                        Seen             : true,
                        Qty              : p.Qty,
                        FinalThicknessMm : Math.min(cThick, cHeight),
                        FinalWidthMm     : Math.max(cThick, cHeight),
                        LongEdgeMm       : p.LongEdgeMm,
                        ShortEdgeMm      : p.ShortEdgeMm,
                        LeftCutDeg       : 45,
                        RightCutDeg      : 45,
                        CutKind          : 'mitre45Int',
                        MitrePlane       : 'plan',
                        BevelNote        : '45 deg internal corner mitres both ends',
                        SpecialOps       : '2',
                        MachineRoute     : 'ON MOULDER',
                        SandFaces        : null,
                        Paintable        : true,
                        PaintFinish      : meta.CorniceFinish || joineryFinish,
                        PaintablePerimMm : cPerim
                    }, timberRules));
                }

            } else if (jPart.PartKey === 'eavesTrim') {
                var etThick   =  18;
                var etHeight  =  Math.round(100 + (18 * Math.tan(pitchRad)));
                var etPairs   =  VghLantern__Mfg__PerimeterPairs(meta.EavesWidthMm, meta.EavesDepthMm, 2 * etThick);

                for (i = 0; i < etPairs.length; i++) {
                    p  =  etPairs[i];
                    solidItems.push(VghLantern__Mfg__BuildTimberItem({
                        RowKey           : 'timber__eavesTrim__' + p.SideSuffix,
                        CodeClass        : CODE_PREFIX_DECORATIVE_TIMBER,
                        PartName         : jPart.PartName || 'Eaves Trim',
                        SideLabel        : p.SideLabel,
                        ProfileId        : jPart.AssetId || '49_1011',
                        SpecMaterial     : jPart.SpecMaterial || '18mm Painted Timber',
                        Seen             : true,
                        Qty              : p.Qty,
                        FinalThicknessMm : etThick,
                        FinalWidthMm     : etHeight,
                        LongEdgeMm       : p.LongEdgeMm,
                        ShortEdgeMm      : p.ShortEdgeMm,
                        LeftCutDeg       : 45,
                        RightCutDeg      : 45,
                        CutKind          : 'mitre45Int',
                        MitrePlane       : 'plan',
                        BevelNote        : 'Top edge bevelled @ ' + VghLantern__Mfg__Round(meta.PitchDegrees, 1) + ' deg; 45 deg internal mitres',
                        SpecialOps       : '2',
                        MachineRoute     : 'BEVEL & MITRE',
                        SandFaces        : { Top: true, Bottom: false, Left: false, Right: false },
                        Paintable        : true,
                        PaintFinish      : meta.EavesTrimFinish || joineryFinish,
                        PaintablePerimMm : etHeight
                    }, timberRules));
                }

            } else if (jPart.PartKey === 'cornicePacker') {
                var pkThick   =  12;
                var pkHeight  =  51;
                var pkOuterW  =  meta.EavesWidthMm + 10;                       // <-- SectionMinXMm = -5 each end
                var pkOuterD  =  meta.EavesDepthMm + 10;
                var pkPairs   =  VghLantern__Mfg__PerimeterPairs(pkOuterW, pkOuterD, 2 * pkThick);

                for (i = 0; i < pkPairs.length; i++) {
                    p  =  pkPairs[i];
                    var stripAreaEach  =  (pkHeight * p.LongEdgeMm) / SQMM_PER_SQM;
                    sheetItems.push({
                        RowKey         : 'sheet__cornicePacker__' + p.SideSuffix,
                        Code           : '',
                        PartName       : jPart.PartName || '12mm Ply Cornice Packer',
                        SideLabel      : p.SideLabel,
                        ProfileId      : jPart.AssetId || '49_1021',
                        Material       : '12mm Plywood',
                        ThicknessMm    : pkThick,
                        Seen           : false,
                        GradeLabel     : 'NOT SEEN',
                        Qty            : p.Qty,
                        CutWidthMm     : pkHeight,
                        CutLengthMm    : Math.round(p.LongEdgeMm),
                        ShortEdgeMm    : Math.round(p.ShortEdgeMm),
                        LeftCutDeg     : 45,
                        RightCutDeg    : 45,
                        ShapeKind      : 'mitreStrip45',
                        AreaEachSqM    : VghLantern__Mfg__Round(stripAreaEach, 4),
                        AreaTotalSqM   : VghLantern__Mfg__Round(stripAreaEach * p.Qty, 4),
                        BevelNote      : '45 deg mitred strip behind cornice',
                        VolumeCuM      : (pkThick * pkHeight * p.LongEdgeMm * p.Qty) / CUMM_PER_CUM
                    });
                }
            }
        }

        // 6. GLAZE BAR TIMBER TRIMS (45_2031 / 45_2032 / 45_2033 + roof vent trim overrides + transoms)
        var barTrimRowKeys  =  {};
        if (barSet && Array.isArray(barSet.Bars) && GlazeBarLoader) {
            var barParts      =  GlazeBarLoader.VghLantern__GlazeBarSystemLoader__DescribeParts(lantern) || [];
            var trimPart      =  null;
            for (i = 0; i < barParts.length; i++) {
                if (barParts[i].PartKey === 'trim') { trimPart = barParts[i]; break; }
            }

            if (trimPart) {
                var trimDefPart  =  GlazeBarLoader.VghLantern__GlazeBarSystemLoader__GetPart('trim');
                var trimOpts     =  (trimDefPart && Array.isArray(trimDefPart.Options)) ? trimDefPart.Options : [];

                function resolveTrimInfo(assetId) {
                    var k;
                    for (k = 0; k < trimOpts.length; k++) {
                        if (trimOpts[k].AssetId === assetId) {
                            return {
                                AssetId      : assetId,
                                PartName     : 'Glaze Bar Trim (' + trimOpts[k].Label + ')',
                                DepthMm      : Number(trimOpts[k].DepthMm) || 45,
                                SpecMaterial : trimOpts[k].SpecMaterial || 'Douglas Fir'
                            };
                        }
                    }
                    return {
                        AssetId      : trimPart.AssetId || '45_2031',
                        PartName     : trimPart.PartName || 'Glaze Bar Trim',
                        DepthMm      : Number(trimPart.DepthMm) || 45,
                        SpecMaterial : trimPart.SpecMaterial || 'Douglas Fir'
                    };
                }

                // Group sloping bars by (AssetId, rounded LongEdgeMm, hasEavesCut, upperKind)
                var trimBuckets  =  {};
                var b, bar, barAssetId, tInfo, isTransom, hasEaves, deltaMm, longLen, shortLen, bKey, leftDeg, rightDeg;

                for (b = 0; b < barSet.Bars.length; b++) {
                    bar  =  barSet.Bars[b];
                    if (!bar || !(Number(bar.LengthMm) > 0)) continue;

                    isTransom   =  bar.Role === 'transom';
                    barAssetId  =  (bar.TrimProfileId && !isTransom) ? String(bar.TrimProfileId) : trimPart.AssetId;
                    tInfo       =  resolveTrimInfo(barAssetId);
                    hasEaves    =  !isTransom && BaseFrameGeom && BaseFrameGeom.VghLantern__BaseFrameAssembly__EavesEndOf(bar, meta.EavesLevelMm) !== null;

                    deltaMm     =  hasEaves
                        ? BaseFrameGeom.VghLantern__BaseFrameAssembly__PartLengthDeltaMm('trim', bar, meta.EavesLevelMm, tInfo.DepthMm)
                        : 0;
                    longLen     =  Math.round(Number(bar.LengthMm) + deltaMm);
                    shortLen    =  hasEaves
                        ? Math.round(Math.max(0, (Number(bar.LengthMm) + deltaMm) - (tInfo.DepthMm * Math.tan(pitchRad))))
                        : longLen;

                    leftDeg     =  hasEaves ? (90 - meta.PitchDegrees) : 90;
                    rightDeg    =  90;
                    bKey        =  (isTransom ? 'transom' : 'bar') + '__' + tInfo.AssetId + '__' + longLen + '__' + (hasEaves ? 'eaves' : 'plain');

                    if (!trimBuckets[bKey]) {
                        trimBuckets[bKey]  =  {
                            Key          : bKey,
                            IsTransom    : isTransom,
                            HasEaves     : hasEaves,
                            Info         : tInfo,
                            LongEdgeMm   : longLen,
                            ShortEdgeMm  : shortLen,
                            LeftCutDeg   : leftDeg,
                            RightCutDeg  : rightDeg,
                            Qty          : 0
                        };
                    }
                    trimBuckets[bKey].Qty++;
                    barTrimRowKeys[b]  =  'timber__glazeBarTrim__' + bKey;
                }

                var tKeys  =  Object.keys(trimBuckets);
                var tb;
                for (i = 0; i < tKeys.length; i++) {
                    tb  =  trimBuckets[tKeys[i]];
                    solidItems.push(VghLantern__Mfg__BuildTimberItem({
                        RowKey           : 'timber__glazeBarTrim__' + tb.Key,
                        CodeClass        : CODE_PREFIX_DECORATIVE_TIMBER,
                        PartName         : tb.IsTransom ? (tb.Info.PartName + ' - Transom') : tb.Info.PartName,
                        SideLabel        : tb.IsTransom ? 'Transom' : (tb.HasEaves ? 'Plumb cut eaves' : 'Upper bar'),
                        ProfileId        : tb.Info.AssetId,
                        SpecMaterial     : tb.Info.SpecMaterial,
                        Seen             : true,
                        Qty              : tb.Qty,
                        FinalThicknessMm : 39,
                        FinalWidthMm     : tb.Info.DepthMm,
                        LongEdgeMm       : tb.LongEdgeMm,
                        ShortEdgeMm      : tb.ShortEdgeMm,
                        LeftCutDeg       : tb.LeftCutDeg,
                        RightCutDeg      : tb.RightCutDeg,
                        CutKind          : tb.HasEaves ? 'plumbOneEnd' : 'square',
                        MitrePlane       : 'elevation',
                        BevelNote        : tb.HasEaves
                            ? ('Eaves vertical plumb cut @ ' + VghLantern__Mfg__Round(meta.PitchDegrees, 1) + ' deg off square (' + VghLantern__Mfg__Round(tb.LeftCutDeg, 1) + ' deg)')
                            : 'Square cut both ends',
                        SpecialOps       : tb.HasEaves ? '2' : '/',
                        MachineRoute     : 'ON MOULDER',
                        SandFaces        : { Top: true, Bottom: true, Left: false, Right: false },
                        Paintable        : true,
                        PaintFinish      : meta.TrimFinish || joineryFinish,
                        PaintablePerimMm : (2 * tb.Info.DepthMm) + 39
                    }, timberRules));
                }
            }
        }

        // Assign deterministic codes per class (ST01.., DT01.., PT01..): thickest, widest, longest first
        function assignClassCodes(items, prefix) {
            var list  =  items.filter(function(item) { return item.CodeClass === prefix; });
            list.sort(function(a, b) {
                if (b.RawThicknessMm !== a.RawThicknessMm) return b.RawThicknessMm - a.RawThicknessMm;
                if (b.RawWidthMm     !== a.RawWidthMm)     return b.RawWidthMm - a.RawWidthMm;
                if (b.LongEdgeMm     !== a.LongEdgeMm)     return b.LongEdgeMm - a.LongEdgeMm;
                return a.RowKey < b.RowKey ? -1 : (a.RowKey > b.RowKey ? 1 : 0);
            });
            for (var k = 0; k < list.length; k++) {
                list[k].Code  =  prefix + String(k + 1).padStart(2, '0');
            }
        }

        assignClassCodes(solidItems, CODE_PREFIX_STRUCTURAL_TIMBER);
        assignClassCodes(solidItems, CODE_PREFIX_DECORATIVE_TIMBER);
        assignClassCodes(solidItems, CODE_PREFIX_PACKER_TIMBER);

        // Saw Mill order: ALL solid timber sorted RawThickness DESC, RawWidth DESC, RawLength DESC
        var roughSawn  =  solidItems.slice().sort(function(a, b) {
            if (b.RawThicknessMm !== a.RawThicknessMm) return b.RawThicknessMm - a.RawThicknessMm;
            if (b.RawWidthMm     !== a.RawWidthMm)     return b.RawWidthMm - a.RawWidthMm;
            if (b.RawLengthMm    !== a.RawLengthMm)    return b.RawLengthMm - a.RawLengthMm;
            return a.Code < b.Code ? -1 : 1;
        });

        // Finished Timber order: Structural (ST), Decorative (DT), Packer (PT), in code order
        var classRank  =  { ST: 1, DT: 2, PT: 3 };
        var finished   =  solidItems.slice().sort(function(a, b) {
            var ra  =  classRank[a.CodeClass] || 9;
            var rb  =  classRank[b.CodeClass] || 9;
            if (ra !== rb) return ra - rb;
            return a.Code < b.Code ? -1 : 1;
        });

        // Sheet Material codes (SM01..): largest total area first
        sheetItems.sort(function(a, b) {
            if (b.AreaTotalSqM !== a.AreaTotalSqM) return b.AreaTotalSqM - a.AreaTotalSqM;
            return a.RowKey < b.RowKey ? -1 : 1;
        });
        var totalSheetAreaSqM  =  0;
        for (i = 0; i < sheetItems.length; i++) {
            sheetItems[i].Code  =  CODE_PREFIX_SHEET_MATERIAL + String(i + 1).padStart(2, '0');
            totalSheetAreaSqM  +=  sheetItems[i].AreaTotalSqM;
        }
        var stdSheetSqM    =  (Number(timberRules.SheetStockWidthMm) * Number(timberRules.SheetStockLengthMm)) / SQMM_PER_SQM;
        var estSheetCount  =  totalSheetAreaSqM > 0
            ? Math.ceil((totalSheetAreaSqM * Number(timberRules.SheetWasteFactor)) / Math.max(0.1, stdSheetSqM))
            : 0;

        return {
            RoughSawn      : roughSawn,
            Finished       : finished,
            BarTrimRowKeys : barTrimRowKeys,
            Sheets         : {
                Items           : sheetItems,
                TotalAreaSqM    : VghLantern__Mfg__Round(totalSheetAreaSqM, 2),
                EstSheetCount   : estSheetCount,
                StockSizeLabel  : timberRules.SheetStockLengthMm + ' x ' + timberRules.SheetStockWidthMm + ' mm'
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Metal Shop Derivation (Aluminium Metalwork & Leadwork)
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Derive All Aluminium Fabrication Cut Items (AL01..)
    // ------------------------------------------------------------
    function VghLantern__Mfg__BuildAluminiumItems(skeleton, barSet, lantern, meta) {
        var items          =  [];
        var BaseFrameGeom  =  window.VghLantern__Geometry__BaseFrameAssembly;
        var GlazeBarGeom   =  window.VghLantern__Geometry__GlazeBarAssembly;
        var RidgeGeom      =  window.VghLantern__Geometry__RidgeAssembly;
        var HipGeom        =  window.VghLantern__Geometry__HipAssembly;
        var RidgeLoader    =  window.VghLantern__AppData__RidgeSystemLoader;

        var pitchRad       =  meta.PitchDegrees * DEG_TO_RAD;
        var hipPitchRad    =  meta.HipPitchDegrees * DEG_TO_RAD;
        var hipPlumbDeg    =  90 - meta.HipPitchDegrees;
        var capFinish      =  meta.CapFinish || meta.ExteriorFinish || 'Anthracite Grey';
        var extFinish      =  meta.ExteriorFinish || 'Anthracite Grey';

        function pushAlu(spec) {
            var longMm   =  Math.round(Math.max(0, Number(spec.LongEdgeMm) || 0));
            var shortMm  =  Math.round(Math.max(0, Number(spec.ShortEdgeMm != null ? spec.ShortEdgeMm : longMm)));
            if (longMm <= 0 || !(Number(spec.Qty) > 0)) return;
            var areaSqMm =  Number(spec.SectionAreaSqMm) || 400;

            items.push({
                RowKey          : spec.RowKey,
                Code            : '',
                SortGroup       : spec.SortGroup || 1,                         // <-- 1 = Mill Structural, 2 = Powder Coated
                PartName        : spec.PartName,
                SideLabel       : spec.SideLabel || '',
                ProfileId       : spec.ProfileId || '',
                MaterialGroup   : spec.IsPowderCoated ? 'Powder Coated Aluminium' : 'Mill Finish Aluminium',
                FinishLabel     : spec.IsPowderCoated ? ('Powder Coat - ' + (spec.FinishName || capFinish)) : 'Mill Finish (Welded)',
                IsPowderCoated  : spec.IsPowderCoated === true,
                Qty             : Number(spec.Qty) || 0,
                SectionWidthMm  : Math.round(Number(spec.SectionWidthMm) || 40),
                SectionHeightMm : Math.round(Number(spec.SectionHeightMm) || 40),
                LongEdgeMm        : longMm,
                ShortEdgeMm       : shortMm,
                LeftCutDeg        : VghLantern__Mfg__Round(spec.LeftCutDeg != null ? spec.LeftCutDeg : 90, 1),
                RightCutDeg       : VghLantern__Mfg__Round(spec.RightCutDeg != null ? spec.RightCutDeg : 90, 1),
                RightPlanMitreDeg : VghLantern__Mfg__Round(spec.RightPlanMitreDeg || 0, 1),
                CutKind           : spec.CutKind || 'square',
                MitrePlane        : spec.MitrePlane || 'elevation',
                WeldNote        : spec.WeldNote || '',
                SurfacePerimMm  : Number(spec.SurfacePerimMm) || 0,
                SurfaceAreaSqM  : ((Number(spec.SurfacePerimMm) || 0) * longMm * (Number(spec.Qty) || 0)) / SQMM_PER_SQM,
                VolumeCuM       : (areaSqMm * longMm * (Number(spec.Qty) || 0)) / CUMM_PER_CUM
            });
        }

        // 1. EAVES EXTRUSION (46_1002) - Mill Finish Aluminium, 45 deg mitred corner ring
        var eavesOuterW  =  meta.EavesWidthMm + (2 * 112);
        var eavesOuterD  =  meta.EavesDepthMm + (2 * 112);
        var eavesPairs   =  VghLantern__Mfg__PerimeterPairs(eavesOuterW, eavesOuterD, 2 * 112);
        var i, p;
        for (i = 0; i < eavesPairs.length; i++) {
            p  =  eavesPairs[i];
            pushAlu({
                RowKey          : 'alu__eavesExtrusion__' + p.SideSuffix,
                SortGroup       : 1,
                PartName        : 'Eaves Extrusion',
                SideLabel       : p.SideLabel,
                ProfileId       : '46_1002',
                IsPowderCoated  : false,
                Qty             : p.Qty,
                SectionWidthMm  : 112,
                SectionHeightMm : 29,
                SectionAreaSqMm : 620,
                LongEdgeMm      : p.LongEdgeMm,
                ShortEdgeMm     : p.ShortEdgeMm,
                LeftCutDeg      : 45,
                RightCutDeg     : 45,
                CutKind         : 'mitre45Ext',
                MitrePlane      : 'plan',
                WeldNote        : '45 deg mitre & full perimeter TIG weld at corners; receives hip & bar cores'
            });
        }

        // 2. RIDGE CORE (47_2001) & RIDGE CAPPING (47_2201)
        if (meta.RidgeLengthMm > 1) {
            var hasRidgeVMitre  =  meta.RidgeLengthMm > 45;
            var ridgeCoreShort  =  hasRidgeVMitre ? Math.max(1, meta.RidgeLengthMm - 40) : meta.RidgeLengthMm;
            pushAlu({
                RowKey          : 'alu__ridgeCore',
                SortGroup       : 1,
                PartName        : 'Ridge Core Spine',
                SideLabel       : 'Centre Ridge',
                ProfileId       : '47_2001',
                IsPowderCoated  : false,
                Qty             : 1,
                SectionWidthMm  : 40,
                SectionHeightMm : 117,
                SectionAreaSqMm : 1100,
                LongEdgeMm      : meta.RidgeLengthMm,
                ShortEdgeMm     : ridgeCoreShort,
                LeftCutDeg      : hasRidgeVMitre ? 45 : 90,
                RightCutDeg     : hasRidgeVMitre ? 45 : 90,
                CutKind         : hasRidgeVMitre ? 'vMitrePlanBoth' : 'square',
                MitrePlane      : hasRidgeVMitre ? 'planV' : 'elevation',
                WeldNote        : 'Double-bevel 45 deg V-mitre both ends at hip convergence centreline; welded to hip & common bar cores'
            });

            var hasCapping  =  VghLantern__Mfg__RidgeHasCapping(lantern);
            if (hasCapping && RidgeGeom) {
                var endCapInset  =  Number(RidgeGeom.VghLantern__RidgeAssembly__EndCapGeometry().CappingInsetMm) || 95;
                var capLen       =  Math.max(0, meta.RidgeLengthMm - (endCapInset * 2));
                if (capLen > 0) {
                    pushAlu({
                        RowKey          : 'alu__ridgeCapping',
                        SortGroup       : 2,
                        PartName        : 'Ridge Decorative Capping',
                        SideLabel       : 'Centre Ridge',
                        ProfileId       : '47_2201',
                        IsPowderCoated  : true,
                        FinishName      : meta.CappingFinish || extFinish,
                        Qty             : 1,
                        SectionWidthMm  : 128,
                        SectionHeightMm : 44,
                        SectionAreaSqMm : 580,
                        SurfacePerimMm  : 220,
                        LongEdgeMm      : capLen,
                        ShortEdgeMm     : capLen,
                        LeftCutDeg      : 90,
                        RightCutDeg     : 90,
                        CutKind         : 'square',
                        MitrePlane      : 'elevation',
                        WeldNote        : 'Square cut to seat into 47_1011 Ridge End Cap sockets (' + endCapInset + ' mm inset each end)'
                    });
                }
            }
        }

        // 3. HIP CORE (48_2001) - Mill Finish Aluminium (includes v0.10.27 head convergence plumb cut)
        if (meta.HipLengthMm > 1 && meta.HipCount > 0 && HipGeom) {
            var hipEnds        =  HipGeom.VghLantern__HipAssembly__EndTreatments();
            var hipCoreExt     =  Number(hipEnds.CoreExtensionAlongPitchMm) || 42.5;
            var hipMembersList =  typeof HipGeom.VghLantern__HipAssembly__HipMembers === 'function'
                ? (HipGeom.VghLantern__HipAssembly__HipMembers(skeleton) || [])
                : [];
            var hipHeadDelta   =  (typeof HipGeom.VghLantern__HipAssembly__CoreHeadPlumbLengthDeltaMm === 'function' && hipMembersList.length > 0)
                ? (Number(HipGeom.VghLantern__HipAssembly__CoreHeadPlumbLengthDeltaMm(hipMembersList[0])) || 0)
                : 0;
            var hipCoreLong    =  meta.HipLengthMm + hipCoreExt + hipHeadDelta;
            var hipCoreShort   =  Math.max(0, hipCoreLong - (116.5 * Math.tan(hipPitchRad)));

            pushAlu({
                RowKey          : 'alu__hipCore',
                SortGroup       : 1,
                PartName        : 'Hip Core Spine',
                SideLabel       : 'All ' + meta.HipCount + ' Hips',
                ProfileId       : '48_2001',
                IsPowderCoated  : false,
                Qty             : meta.HipCount,
                SectionWidthMm  : 40,
                SectionHeightMm : 117,
                SectionAreaSqMm : 1100,
                LongEdgeMm      : hipCoreLong,
                ShortEdgeMm     : hipCoreShort,
                LeftCutDeg      : 90,
                RightCutDeg     : hipPlumbDeg,
                CutKind         : 'plumbOneEnd',
                MitrePlane      : 'elevation',
                WeldNote        : 'Head convergence plumb cut @ ' + VghLantern__Mfg__Round(meta.HipPitchDegrees, 1) + ' deg off square (+' + VghLantern__Mfg__Round(hipHeadDelta, 1) + ' mm long point) to ridge/apex; foot +' + hipCoreExt + ' mm welded to eaves extrusion'
            });
        }

        // 4. GLAZE BAR CORES (45_2011) & CAPS (45_2021) + TRANSOMS
        var barCoreRowKeys  =  {};
        var barCapRowKeys   =  {};
        if (barSet && Array.isArray(barSet.Bars)) {
            var coreBuckets  =  {};
            var capBuckets   =  {};
            var b, bar, isTransom, hasEaves, coreEavesDelta, coreRidgeDelta, coreLong, coreShort, hasRidgePlumb, hasHipCompound, hipCut, hipExt, hipPlanDeg, bUpper, bLower, bHlen, bDot, cKey;
            var capEavesDelta, capLong, capShort, capKey;
            var coreHeightMm  =  73;
            var capHeightMm   =  20.8;

            for (b = 0; b < barSet.Bars.length; b++) {
                bar  =  barSet.Bars[b];
                if (!bar || !(Number(bar.LengthMm) > 0)) continue;

                isTransom       =  bar.Role === 'transom';
                hasEaves        =  !isTransom && BaseFrameGeom && BaseFrameGeom.VghLantern__BaseFrameAssembly__EavesEndOf(bar, meta.EavesLevelMm) !== null;
                coreEavesDelta  =  hasEaves ? BaseFrameGeom.VghLantern__BaseFrameAssembly__PartLengthDeltaMm('core', bar, meta.EavesLevelMm, 0) : 0;
                coreRidgeDelta  =  (!isTransom && GlazeBarGeom && typeof GlazeBarGeom.VghLantern__GlazeBarAssembly__RidgePlumbLengthDeltaMm === 'function')
                    ? GlazeBarGeom.VghLantern__GlazeBarAssembly__RidgePlumbLengthDeltaMm('core', bar)
                    : 0;
                hasRidgePlumb   =  !isTransom && (bar.UpperEndKind === 'ridgeSide' || bar.UpperEndKind === 'ridgeEnd') && !bar.StoppedByVentId;
                hasHipCompound  =  false;
                hipExt          =  null;
                hipPlanDeg      =  45;

                if (!isTransom && bar.UpperEndKind === 'hip' && !bar.StoppedByVentId &&
                    GlazeBarGeom && typeof GlazeBarGeom.VghLantern__GlazeBarAssembly__HipPlumbPlane === 'function') {
                    hipCut  =  GlazeBarGeom.VghLantern__GlazeBarAssembly__HipPlumbPlane('core', bar);
                    hipExt  =  (hipCut && hipCut.Plane && typeof GlazeBarGeom.VghLantern__GlazeBarAssembly__PlaneCutAxialExtentMm === 'function')
                        ? GlazeBarGeom.VghLantern__GlazeBarAssembly__PlaneCutAxialExtentMm(bar, hipCut.Plane)
                        : null;
                    if (hipExt) {
                        hasHipCompound  =  true;
                        bUpper  =  bar.UpperEnd === 'start' ? bar.Start : bar.End;
                        bLower  =  bar.UpperEnd === 'start' ? bar.End   : bar.Start;
                        bHlen   =  (bUpper && bLower) ? Math.hypot(bLower.x - bUpper.x, bLower.y - bUpper.y) : 0;
                        if (bHlen > 0) {
                            bDot        =  Math.abs(((bLower.x - bUpper.x) * hipCut.Plane.Normal.x + (bLower.y - bUpper.y) * hipCut.Plane.Normal.y) / bHlen);
                            hipPlanDeg  =  VghLantern__Mfg__Round(Math.asin(Math.min(1, Math.max(0, bDot))) * (180 / Math.PI), 1);
                        }
                    }
                }

                coreLong        =  Math.round(Number(bar.LengthMm) + coreEavesDelta + coreRidgeDelta);
                if (hasRidgePlumb) {
                    coreShort  =  Math.round(Math.max(1, (Number(bar.LengthMm) + coreEavesDelta + coreRidgeDelta) - (coreHeightMm * Math.tan(pitchRad))));
                } else if (hasHipCompound && hipExt) {
                    coreShort  =  Math.round(Math.max(1, Number(bar.LengthMm) + coreEavesDelta + hipExt.ShortPointDeltaMm));
                } else {
                    coreShort  =  coreLong;
                }
                if (coreShort > coreLong) coreShort  =  coreLong;

                cKey  =  (isTransom ? 'transom' : (hasRidgePlumb ? 'ridgePlumb' : (hasHipCompound ? ('hipCompound_' + hipPlanDeg) : (bar.UpperEndKind || 'bar')))) + '__' + coreLong + '__' + coreShort;
                if (!coreBuckets[cKey]) {
                    coreBuckets[cKey]  =  {
                        Key            : cKey,
                        IsTransom      : isTransom,
                        HasRidgePlumb  : hasRidgePlumb,
                        HasHipCompound : hasHipCompound,
                        HipPlanDeg     : hipPlanDeg,
                        UpperEndKind   : bar.UpperEndKind || '',
                        LongEdgeMm     : coreLong,
                        ShortEdgeMm    : coreShort,
                        Qty            : 0
                    };
                }
                coreBuckets[cKey].Qty++;
                barCoreRowKeys[b]  =  'alu__glazeBarCore__' + cKey;

                // Glaze Bar Cap (45_2021)
                capEavesDelta  =  hasEaves ? BaseFrameGeom.VghLantern__BaseFrameAssembly__PartLengthDeltaMm('cap', bar, meta.EavesLevelMm, 0) : 0;
                capLong        =  Math.round(Number(bar.LengthMm) + capEavesDelta);
                capShort       =  (!isTransom && bar.UpperEndKind === 'hip')
                    ? Math.round(Math.max(0, capLong - (capHeightMm * Math.tan(pitchRad))))
                    : capLong;
                capKey         =  (isTransom ? 'transom' : (bar.UpperEndKind || 'bar')) + '__' + capLong + '__' + capShort;
                if (!capBuckets[capKey]) {
                    capBuckets[capKey]  =  {
                        Key          : capKey,
                        IsTransom    : isTransom,
                        UpperEndKind : bar.UpperEndKind || '',
                        HasEaves     : hasEaves,
                        LongEdgeMm   : capLong,
                        ShortEdgeMm  : capShort,
                        Qty          : 0
                    };
                }
                capBuckets[capKey].Qty++;
                barCapRowKeys[b]   =  'alu__glazeBarCap__' + capKey;
            }

            var cbKeys  =  Object.keys(coreBuckets);
            var cb;
            for (i = 0; i < cbKeys.length; i++) {
                cb  =  coreBuckets[cbKeys[i]];
                pushAlu({
                    RowKey            : 'alu__glazeBarCore__' + cb.Key,
                    SortGroup         : 1,
                    PartName          : cb.IsTransom ? 'Glaze Bar Core - Transom' : 'Glaze Bar Core',
                    SideLabel         : cb.IsTransom ? 'Transom' : (cb.HasRidgePlumb ? 'Ridge plumb cut' : (cb.HasHipCompound ? 'Jack bar to hip' : (cb.UpperEndKind === 'ventKerb' ? 'Vent kerb bar' : 'Upper bar'))),
                    ProfileId         : '45_2011',
                    IsPowderCoated    : false,
                    Qty               : cb.Qty,
                    SectionWidthMm    : 39,
                    SectionHeightMm   : 73,
                    SectionAreaSqMm   : 571.65,
                    LongEdgeMm        : cb.LongEdgeMm,
                    ShortEdgeMm       : cb.ShortEdgeMm,
                    LeftCutDeg        : 90,
                    RightCutDeg       : (cb.HasRidgePlumb || cb.HasHipCompound) ? (90 - meta.PitchDegrees) : 90,
                    RightPlanMitreDeg : cb.HasHipCompound ? cb.HipPlanDeg : 0,
                    CutKind           : cb.HasRidgePlumb ? 'plumbOneEnd' : (cb.HasHipCompound ? 'compoundHip' : 'square'),
                    MitrePlane        : cb.HasHipCompound ? 'compound' : 'elevation',
                    WeldNote          : cb.HasRidgePlumb
                        ? ('Ridge end plumb cut @ ' + VghLantern__Mfg__Round(meta.PitchDegrees, 1) + ' deg off square (' + VghLantern__Mfg__Round(90 - meta.PitchDegrees, 1) + ' deg); welded to 47_2001 & 46_1002')
                        : (cb.HasHipCompound
                            ? ('Compound hip plumb-mitre (' + VghLantern__Mfg__Round(90 - meta.PitchDegrees, 1) + ' deg plumb + ' + cb.HipPlanDeg + ' deg plan) welded to 48_2001 hip core & 46_1002 eaves')
                            : 'Square cut & welded to 44_2006 cill bar & 46_1002 eaves')
                });
            }

            var cpKeys  =  Object.keys(capBuckets);
            var cp;
            for (i = 0; i < cpKeys.length; i++) {
                cp  =  capBuckets[cpKeys[i]];
                pushAlu({
                    RowKey          : 'alu__glazeBarCap__' + cp.Key,
                    SortGroup       : 2,
                    PartName        : cp.IsTransom ? 'Glaze Bar Cap - Transom' : 'Glaze Bar Cap',
                    SideLabel       : cp.IsTransom ? 'Transom' : (cp.HasEaves ? 'Oversails +170 mm eaves' : 'Upper cap'),
                    ProfileId       : '45_2021',
                    IsPowderCoated  : true,
                    FinishName      : capFinish,
                    Qty             : cp.Qty,
                    SectionWidthMm  : 41,
                    SectionHeightMm : 21,
                    SectionAreaSqMm : 147.91,
                    SurfacePerimMm  : 95,
                    LongEdgeMm      : cp.LongEdgeMm,
                    ShortEdgeMm     : cp.ShortEdgeMm,
                    LeftCutDeg      : 90,
                    RightCutDeg     : cp.ShortEdgeMm < cp.LongEdgeMm ? (90 - meta.PitchDegrees) : 90,
                    CutKind         : cp.ShortEdgeMm < cp.LongEdgeMm ? 'plumbOneEnd' : 'square',
                    MitrePlane      : 'elevation',
                    WeldNote        : cp.HasEaves ? 'Weld 45_1001 Glaze Bar End Cap at eaves foot before powder coating' : 'Trim to meet upper bar / hip'
                });
            }
        }

        // Sort: Mill Structural (1) then Powder Coated (2), longest first within each profile
        items.sort(function(a, b) {
            if (a.SortGroup !== b.SortGroup) return a.SortGroup - b.SortGroup;
            if (a.ProfileId !== b.ProfileId) return a.ProfileId < b.ProfileId ? -1 : 1;
            if (b.LongEdgeMm !== a.LongEdgeMm) return b.LongEdgeMm - a.LongEdgeMm;
            return a.RowKey < b.RowKey ? -1 : 1;
        });

        for (i = 0; i < items.length; i++) {
            items[i].Code  =  CODE_PREFIX_ALUMINIUM + String(i + 1).padStart(2, '0');
        }

        return {
            Items          : items,
            BarCoreRowKeys : barCoreRowKeys,
            BarCapRowKeys  : barCapRowKeys
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Derive All Lead Manufacture Items in Flat Unpunched Form (LD01..)
    // ------------------------------------------------------------
    function VghLantern__Mfg__BuildLeadItems(skeleton, barSet, lantern, meta, leadRules) {
        var items      =  [];
        var HipGeom    =  window.VghLantern__Geometry__HipAssembly;
        var CowlGeom   =  window.VghLantern__Geometry__HipApexCowl;
        var RidgeGeom  =  window.VghLantern__Geometry__RidgeAssembly;
        var RulesLoad  =  window.VghLantern__AppData__RoofVentRulesLoader;

        var c4KgSqM    =  Number(leadRules.Code4WeightKgPerSqM) || 20.41;
        var c5KgSqM    =  Number(leadRules.Code5WeightKgPerSqM) || 25.4;

        // 1. RIDGE LEAD FLASHING (47_2121) - Code 5 Lead, symmetric double-wing flat strip
        if (meta.RidgeLengthMm > 1) {
            var ridgeGirth  =  Number(leadRules.RidgeFlashingGirthMm) || 290;
            // Symmetric fold legs: 52 mm wing + 46 mm cheek + 94 mm crown + 46 mm cheek + 52 mm wing = 290 mm
            var wingW       =  52;
            var cheekW      =  46;
            var crownW      =  Math.max(40, ridgeGirth - (2 * wingW) - (2 * cheekW));

            var ventNote    =  '';
            if (RidgeGeom && typeof RidgeGeom.VghLantern__RidgeAssembly__LeadZones === 'function' && barSet && barSet.VentPlacement) {
                var lz  =  RidgeGeom.VghLantern__RidgeAssembly__LeadZones(skeleton, {
                    PitchDegrees  : meta.PitchDegrees,
                    VentPlacement : barSet.VentPlacement,
                    VentRules     : RulesLoad ? RulesLoad.VghLantern__RoofVentRulesLoader__GetRules() : null
                });
                if (lz && Array.isArray(lz.Zones) && lz.Zones.length > 0) {
                    ventNote  =  'Includes ' + lz.Zones.length + ' roof-vent apron zone(s); trim vent-side wing to head apron';
                }
            }

            var rAreaEach  =  (ridgeGirth * meta.RidgeLengthMm) / SQMM_PER_SQM;
            items.push({
                RowKey        : 'lead__ridgeFlashing',
                Code          : '',
                SortOrder     : 1,
                PartName      : 'Ridge Lead Flashing',
                SideLabel     : 'Centre Ridge',
                ProfileId     : '47_2121',
                LeadCode      : 'Code 5',
                ThicknessMm   : Number(leadRules.Code5ThicknessMm) || 2.24,
                Qty           : 1,
                ShapeKind     : 'flatFoldStrip',
                FlatWidthMm   : Math.round(ridgeGirth),
                FlatLengthMm  : Math.round(meta.RidgeLengthMm),
                ShortEdgeMm   : Math.round(meta.RidgeLengthMm),
                EndMitreDeg   : 90,
                FoldLegs      : [
                    { Label: 'Wing L',  WidthMm: wingW },
                    { Label: 'Cheek L', WidthMm: cheekW },
                    { Label: 'Crown',   WidthMm: crownW },
                    { Label: 'Cheek R', WidthMm: cheekW },
                    { Label: 'Wing R',  WidthMm: wingW }
                ],
                FlatAreaSqM   : VghLantern__Mfg__Round(rAreaEach, 3),
                EstWeightKg   : VghLantern__Mfg__Round(rAreaEach * c5KgSqM, 2),
                FabricationNote : ventNote || ('Flat unpunched Code 5 sheet; fold wings to ' + VghLantern__Mfg__Round(meta.PitchDegrees, 1) + ' deg roof pitch')
            });
        }

        // 2. HIP LEAD FLASHING (48_2121) - Code 5 Lead, 4 hips with oversail + eaves corner wrap
        if (meta.HipLengthMm > 1 && meta.HipCount > 0 && HipGeom) {
            var hips       =  HipGeom.VghLantern__HipAssembly__HipMembers(skeleton) || [];
            var coverGain  =  hips.length > 0
                ? Number(HipGeom.VghLantern__HipAssembly__OversailLengthMm(hips[0], meta.PitchDegrees)) || 0
                : 0;
            var foldExtra  =  Number(leadRules.EavesCornerFoldMarginMm) || 14;
            var hipLeadLen =  Math.round(meta.HipLengthMm + coverGain + foldExtra);
            var hipGirth   =  Number(leadRules.HipFlashingGirthMm) || 178;
            // Symmetric fold legs: 26 mm wing + 34 mm roll/cheek + 58 mm crown + 34 mm roll/cheek + 26 mm wing = 178 mm
            var hWingW     =  26;
            var hCheekW    =  34;
            var hCrownW    =  Math.max(30, hipGirth - (2 * hWingW) - (2 * hCheekW));
            var hAreaAll   =  (hipGirth * hipLeadLen * meta.HipCount) / SQMM_PER_SQM;

            items.push({
                RowKey        : 'lead__hipFlashing',
                Code          : '',
                SortOrder     : 2,
                PartName      : 'Hip Lead Flashing',
                SideLabel     : 'All ' + meta.HipCount + ' Hips',
                ProfileId     : '48_2121',
                LeadCode      : 'Code 5',
                ThicknessMm   : Number(leadRules.Code5ThicknessMm) || 2.24,
                Qty           : meta.HipCount,
                ShapeKind     : 'flatFoldStrip',
                FlatWidthMm   : Math.round(hipGirth),
                FlatLengthMm  : hipLeadLen,
                ShortEdgeMm   : hipLeadLen,
                EndMitreDeg   : 90,
                FoldLegs      : [
                    { Label: 'Wing L',  WidthMm: hWingW },
                    { Label: 'Cheek L', WidthMm: hCheekW },
                    { Label: 'Crown',   WidthMm: hCrownW },
                    { Label: 'Cheek R', WidthMm: hCheekW },
                    { Label: 'Wing R',  WidthMm: hWingW }
                ],
                FlatAreaSqM   : VghLantern__Mfg__Round(hAreaAll, 3),
                EstWeightKg   : VghLantern__Mfg__Round(hAreaAll * c5KgSqM, 2),
                FabricationNote : 'Flat unpunched Code 5 sheet; includes ' + Math.round(coverGain) + ' mm eaves oversail + ' + foldExtra + ' mm sealed corner return over 48_2111 ply cap; fold wings to ' + VghLantern__Mfg__Round(meta.HipSectionAngleDeg, 1) + ' deg'
            });
        }

        // 3. HIP APEX LEAD COWL (48_2131) - Code 5 Lead flat unpunched blank directly from HipApexCowl
        if (CowlGeom && typeof CowlGeom.VghLantern__HipApexCowl__Placements === 'function') {
            var cowlCfg    =  CowlGeom.VghLantern__HipApexCowl__Config();
            var placements =  CowlGeom.VghLantern__HipApexCowl__Placements(skeleton, lantern) || [];
            if (cowlCfg && cowlCfg.Enabled && placements.length > 0) {
                var isApex      =  placements[0].Role === 'apex';
                var blankData   =  typeof CowlGeom.VghLantern__HipApexCowl__FlatBlankOutline === 'function'
                    ? CowlGeom.VghLantern__HipApexCowl__FlatBlankOutline(isApex, 72)
                    : null;
                var blankW      =  blankData ? Math.round(blankData.WidthMm)  : (isApex ? 396 : 350);
                var blankL      =  blankData ? Math.round(blankData.LengthMm) : (isApex ? 396 : 268);
                var blankAreaSqM=  blankData ? (blankData.AreaSqMm / SQMM_PER_SQM) : ((blankW * blankL * 0.85) / SQMM_PER_SQM);
                var totalCowlSqM=  blankAreaSqM * placements.length;

                items.push({
                    RowKey          : 'lead__hipApexCowl',
                    Code            : '',
                    SortOrder       : 3,
                    PartName        : isApex ? 'Pyramid Apex Lead Cowl (Flat Blank)' : 'Hip Apex Lead Cowl (Flat Blank)',
                    SideLabel       : isApex ? 'Pyramid Apex' : 'Both Ridge Ends',
                    ProfileId       : (cowlCfg.Spec && cowlCfg.Spec.ProductCode) || '48_2131',
                    LeadCode        : 'Code 5',
                    ThicknessMm     : Number(cowlCfg.LeadThicknessMm) || 2.0,
                    Qty             : placements.length,
                    ShapeKind       : 'flatCowlBlank',
                    IsApex          : isApex,
                    FlatWidthMm     : blankW,
                    FlatLengthMm    : blankL,
                    BlankOutline    : blankData,
                    FlatAreaSqM     : VghLantern__Mfg__Round(totalCowlSqM, 3),
                    EstWeightKg     : VghLantern__Mfg__Round(totalCowlSqM * c5KgSqM, 2),
                    FabricationNote : isApex
                        ? ('Flat unpunched circular blank (' + blankW + ' mm dia); boss over 4 converging hips & collar seat')
                        : ('Flat unpunched horseshoe blank (' + blankL + ' x ' + blankW + ' mm); straight back cut aligns to Ridge End Cap socket; boss over hips & bar caps')
                });
            }
        }

        // 4. BASE FRAME LEAD COVER FLASHING (46_1003) - Code 4 Lead, 4 perimeter runs
        var baseGirth   =  Number(leadRules.BaseCoverGirthMm) || 188;
        // Fold legs: 46 mm weathered top lap + 58 mm chamfer return + 84 mm upstand vertical drop = 188 mm
        var lapTopW     =  46;
        var chamferW    =  58;
        var dropW       =  Math.max(50, baseGirth - lapTopW - chamferW);
        var leadOuterW  =  meta.WidthMm + 8;                                   // <-- 4 mm past outer head beam face each side
        var leadOuterD  =  meta.DepthMm + 8;
        var basePairs   =  VghLantern__Mfg__PerimeterPairs(leadOuterW, leadOuterD, 177);
        var i, p, bAreaAll;

        for (i = 0; i < basePairs.length; i++) {
            p         =  basePairs[i];
            bAreaAll  =  (baseGirth * p.LongEdgeMm * p.Qty) / SQMM_PER_SQM;
            items.push({
                RowKey        : 'lead__baseCoverFlashing__' + p.SideSuffix,
                Code          : '',
                SortOrder     : 4,
                PartName      : 'Base Lead Cover Flashing',
                SideLabel     : p.SideLabel,
                ProfileId     : '46_1003',
                LeadCode      : 'Code 4',
                ThicknessMm   : Number(leadRules.Code4ThicknessMm) || 1.8,
                Qty           : p.Qty,
                ShapeKind     : 'flatFoldStrip',
                FlatWidthMm   : Math.round(baseGirth),
                FlatLengthMm  : Math.round(p.LongEdgeMm),
                ShortEdgeMm   : Math.round(p.ShortEdgeMm),
                EndMitreDeg   : 45,
                FoldLegs      : [
                    { Label: 'Rebate Lap',   WidthMm: lapTopW },
                    { Label: 'Chamfer Face', WidthMm: chamferW },
                    { Label: 'Upstand Drop', WidthMm: dropW }
                ],
                FlatAreaSqM   : VghLantern__Mfg__Round(bAreaAll, 3),
                EstWeightKg   : VghLantern__Mfg__Round(bAreaAll * c4KgSqM, 2),
                FabricationNote : 'Flat unpunched Code 4 sheet; 45 deg corner mitres/welded returns; laps 60 mm down over builders upstand'
            });
        }

        items.sort(function(a, b) {
            if (a.SortOrder !== b.SortOrder) return a.SortOrder - b.SortOrder;
            return b.FlatLengthMm - a.FlatLengthMm;
        });

        for (i = 0; i < items.length; i++) {
            items[i].Code  =  CODE_PREFIX_LEAD + String(i + 1).padStart(2, '0');
        }

        return items;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Paint Shop, Pre-Assembly and Shipping Derivation
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Derive Paint Shop Schedule, Area (#.## m2) and Tins Required
    // ------------------------------------------------------------
    function VghLantern__Mfg__BuildPaintSchedule(timberFinished, aluminiumItems, paintRules) {
        var paintItems  =  [];
        var groupsMap   =  {};
        var groupOrder  =  [];
        var totalSqM    =  0;
        var i, item, areaSqM, finish;

        for (i = 0; i < timberFinished.length; i++) {
            item  =  timberFinished[i];
            if (!item.Paintable || !(item.PaintAreaSqM > 0)) continue;

            areaSqM  =  item.PaintAreaSqM;
            finish   =  item.PaintFinish || 'Standard Joinery Finish';
            totalSqM +=  areaSqM;

            paintItems.push({
                RowKey        : 'paint__' + item.RowKey,
                SourceCode    : item.Code,
                PartName      : item.PartName + (item.SideLabel ? (' - ' + item.SideLabel) : ''),
                ProfileId     : item.ProfileId,
                Species       : item.Species,
                Finish        : finish,
                Qty           : item.Qty,
                RunMetres     : VghLantern__Mfg__Round((item.LongEdgeMm * item.Qty) / MM_PER_METRE, 2),
                VisiblePerimMm: Math.round(item.PaintablePerimMm),
                AreaSqM       : VghLantern__Mfg__Round(areaSqM, 2),
                ExactAreaSqM  : areaSqM
            });

            if (!groupsMap[finish]) {
                groupsMap[finish]  =  { Finish: finish, ExactAreaSqM: 0, ItemCount: 0 };
                groupOrder.push(finish);
            }
            groupsMap[finish].ExactAreaSqM  +=  areaSqM;
            groupsMap[finish].ItemCount++;
        }

        var coverage    =  Math.max(1, Number(paintRules.CoverageSqMPerLitre) || 12);
        var coats       =  Math.max(1, Number(paintRules.CoatCount) || 3);
        var waste       =  Math.max(1, Number(paintRules.WasteFactor) || 1.1);
        var tinLitres   =  Math.max(0.25, Number(paintRules.TinVolumeLitres) || 2.5);

        var groups      =  [];
        var totalTins   =  0;
        var totalLitres =  0;
        var g, gLitres, gTins;

        for (i = 0; i < groupOrder.length; i++) {
            g        =  groupsMap[groupOrder[i]];
            gLitres  =  (g.ExactAreaSqM * coats * waste) / coverage;
            gTins    =  g.ExactAreaSqM > 0 ? Math.max(1, Math.ceil(gLitres / tinLitres)) : 0;
            totalLitres  +=  gLitres;
            totalTins    +=  gTins;

            groups.push({
                Finish          : g.Finish,
                ItemCount       : g.ItemCount,
                AreaSqM         : VghLantern__Mfg__Round(g.ExactAreaSqM, 2),
                EstimatedLitres : VghLantern__Mfg__Round(gLitres, 2),
                EstimatedTins   : gTins,
                TinLabel        : paintRules.TinLabel || (tinLitres + ' L tin')
            });
        }

        // Powder-coated exterior aluminium tracked separately so Paint Shop does
        // not accidentally order wet joinery tins for outsourced powder coating.
        var powderItems  =  [];
        for (i = 0; i < aluminiumItems.length; i++) {
            item  =  aluminiumItems[i];
            if (!item.IsPowderCoated) continue;
            powderItems.push({
                SourceCode  : item.Code,
                PartName    : item.PartName,
                ProfileId   : item.ProfileId,
                Finish      : item.FinishLabel,
                Qty         : item.Qty,
                RunMetres   : VghLantern__Mfg__Round((item.LongEdgeMm * item.Qty) / MM_PER_METRE, 2),
                AreaSqM     : VghLantern__Mfg__Round(item.SurfaceAreaSqM, 2)
            });
        }

        return {
            Items           : paintItems,
            GroupsByFinish  : groups,
            PowderCoatItems : powderItems,
            TotalAreaSqM    : VghLantern__Mfg__Round(totalSqM, 2),
            EstimatedLitres : VghLantern__Mfg__Round(totalLitres, 2),
            EstimatedTins   : totalTins,
            RulesUsed       : paintRules
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Derive Pre-Assembly Hardware & Workshop Kit (HW01..)
    // ------------------------------------------------------------
    function VghLantern__Mfg__BuildPreAssemblyItems(skeleton, barSet, lantern, meta, fixingRules) {
        var items          =  [];
        var RidgeGeom      =  window.VghLantern__Geometry__RidgeAssembly;
        var RidgeLoader    =  window.VghLantern__AppData__RidgeSystemLoader;
        var GlazeBarGeom   =  window.VghLantern__Geometry__GlazeBarAssembly;
        var Takeoff        =  window.VghLantern__Geometry__QuantityTakeoff;

        var existingTakeoff  =  Takeoff
            ? Takeoff.VghLantern__QuantityTakeoff__BuildForLantern(skeleton, barSet, lantern)
            : null;
        var baseComponents   =  (existingTakeoff && Array.isArray(existingTakeoff.Components)) ? existingTakeoff.Components : [];
        var i, comp;

        // 1. Existing discrete components (Finials, Roof Vents, Rain Sensor & Thermostat)
        //    Skip Hip End Cap Board (48_2111 -> Timber Sheet SM) and Apex Cowl (48_2131 -> Lead LD).
        for (i = 0; i < baseComponents.length; i++) {
            comp  =  baseComponents[i];
            if (comp.Key === 'hipEndCapBoard' || comp.Key === 'hipApexCowl') continue;
            items.push({
                RowKey      : 'hw__' + comp.Key,
                Code        : '',
                SortOrder   : comp.Key.indexOf('roofVent') === 0 ? 1 : 2,
                Category    : comp.Key.indexOf('roofVent') === 0 ? 'Ventilation Assembly' : 'Exterior Ornament',
                PartName    : comp.Label,
                DetailSpec  : comp.ComponentName || '-',
                AssetId     : comp.ComponentId || '',
                Qty         : comp.CountEach,
                Unit        : 'No.',
                FinishNote  : comp.Key === 'finial' ? ('Powder Coat - ' + meta.ExteriorFinish) : 'Per Detail Library Spec',
                IsProvisional : false
            });
        }

        // 2. Cast Aluminium Ridge End Caps (47_1011 / 47_1012) - capped ridge only
        var hasCapping  =  VghLantern__Mfg__RidgeHasCapping(lantern);
        if (hasCapping && RidgeGeom) {
            var endCaps  =  RidgeGeom.VghLantern__RidgeAssembly__EndCapPlacements(skeleton) || [];
            if (endCaps.length > 0) {
                var isApexCap  =  endCaps[0].Role === 'apex';
                items.push({
                    RowKey      : 'hw__ridgeEndCap',
                    Code        : '',
                    SortOrder   : 3,
                    Category    : 'Cast Aluminium End Cap',
                    PartName    : isApexCap ? 'Ridge End Cap (Pyramid Variant)' : 'Ridge End Cap',
                    DetailSpec  : isApexCap ? 'Full octagon apex cap' : 'Socketed ridge end cap',
                    AssetId     : isApexCap ? '47_1012' : '47_1011',
                    Qty         : endCaps.length,
                    Unit        : 'No.',
                    FinishNote  : 'Powder Coat - ' + meta.ExteriorFinish,
                    IsProvisional : false
                });
            }
        }

        // 3. Cast Glaze Bar End Caps (45_1001) - one per eaves-reaching glaze bar
        if (GlazeBarGeom && barSet) {
            var barCaps  =  GlazeBarGeom.VghLantern__GlazeBarAssembly__EndCapPlacements(barSet, lantern) || [];
            if (barCaps.length > 0) {
                items.push({
                    RowKey      : 'hw__glazeBarEndCap',
                    Code        : '',
                    SortOrder   : 4,
                    Category    : 'Cast Aluminium End Cap',
                    PartName    : 'Glaze Bar End Cap',
                    DetailSpec  : 'Welded to 45_2021 glaze bar cap at eaves',
                    AssetId     : '45_1001',
                    Qty         : barCaps.length,
                    Unit        : 'No.',
                    FinishNote  : 'Powder Coat - ' + (meta.CapFinish || meta.ExteriorFinish),
                    IsProvisional : false
                });
            }
        }

        // 4. Cresting (if enabled and permitted by ridge type)
        var crestAllowed =  RidgeLoader && typeof RidgeLoader.VghLantern__RidgeSystemLoader__AllowsCresting === 'function'
            ? RidgeLoader.VghLantern__RidgeSystemLoader__AllowsCresting(lantern) === true
            : hasCapping;
        var crestingOn  =  crestAllowed && VghLantern__Mfg__Read(lantern, BLOCK_RIDGE_HIPS, 'Lantern__RidgeAndHips__Config__CrestingEnabled', false) === true;
        if (crestingOn && meta.RidgeLengthMm > 1) {
            var crestId  =  VghLantern__Mfg__Read(lantern, BLOCK_RIDGE_HIPS, 'Lantern__RidgeAndHips__Config__CrestingComponentId', 'VGH_CRS0001');
            items.push({
                RowKey      : 'hw__cresting',
                Code        : '',
                SortOrder   : 5,
                Category    : 'Exterior Ornament',
                PartName    : 'Ridge Cresting',
                DetailSpec  : VghLantern__Mfg__Round(meta.RidgeLengthMm / MM_PER_METRE, 2) + ' m run welded to ridge capping',
                AssetId     : crestId,
                Qty         : 1,
                Unit        : 'Set',
                FinishNote  : 'Powder Coat - ' + meta.ExteriorFinish,
                IsProvisional : false
            });
        }

        // 5. Standard Workshop Fixings (from Vale A1 technical details, flagged provisional)
        var pinSpacing   =  Math.max(500, Number(fixingRules.PinSpacingMm) || 2500);
        var ridgePins    =  meta.RidgeLengthMm > 1 ? (2 + Math.floor(meta.RidgeLengthMm / pinSpacing)) : 0;
        var hipPins      =  meta.HipCount * Math.max(2, 1 + Math.ceil(meta.HipLengthMm / pinSpacing));
        var totalPins    =  ridgePins + hipPins;
        if (totalPins > 0) {
            items.push({
                RowKey      : 'hw__stainlessPins',
                Code        : '',
                SortOrder   : 6,
                Category    : 'Workshop Fixings',
                PartName    : '8 mm Stainless Steel Dowel Pins & Timber Plugs',
                DetailSpec  : 'Fixed through ridge & hip beams at ends and every ' + (pinSpacing / 1000) + ' m',
                AssetId     : 'FIX-PIN-08',
                Qty         : totalPins,
                Unit        : 'No.',
                FinishNote  : '316 Stainless + matching Sapele plugs',
                IsProvisional : true
            });
        }

        var eavesPerimMm  =  2 * (meta.WidthMm + meta.DepthMm);
        var screwSpacing  =  Math.max(200, Number(fixingRules.EavesScrewSpacingMm) || 600);
        var eavesScrews   =  Math.max(8, Math.ceil(eavesPerimMm / screwSpacing) + 4);
        items.push({
            RowKey      : 'hw__eavesTorxScrews',
            Code        : '',
            SortOrder   : 7,
            Category    : 'Workshop Fixings',
            PartName    : '10 x 35 mm Stainless Torx Flanged Button Head Screws',
            DetailSpec  : 'Eaves tray / extrusion fixing @ ' + screwSpacing + ' mm c/c max',
            AssetId     : 'FIX-TORX-1035',
            Qty         : eavesScrews,
            Unit        : 'No.',
            FinishNote  : 'A4 Stainless Steel',
            IsProvisional : true
        });

        // Adhesive solid neoprene glazing tape: 2 runs per bar + hip + ridge + eaves perimeter
        var barTotalMm    =  (barSet && barSet.Meta) ? (Number(barSet.Meta.TotalBarLengthMm) || 0) : 0;
        var tapeMetres    =  Math.ceil(((barTotalMm * 2) + (meta.HipLengthMm * meta.HipCount * 2) + (meta.RidgeLengthMm * 2) + eavesPerimMm) * (Number(fixingRules.NeopreneTapeAllowanceFactor) || 1.05) / MM_PER_METRE);
        items.push({
            RowKey      : 'hw__neopreneTape',
            Code        : '',
            SortOrder   : 8,
            Category    : 'Glazing Consumables',
            PartName    : 'Adhesive Backed Solid Neoprene Glazing Tape',
            DetailSpec  : 'Glazing leg bedding across cores, hips, ridge & eaves',
            AssetId     : 'CON-NEO-TAPE',
            Qty         : tapeMetres,
            Unit        : 'm',
            FinishNote  : 'Black EPDM / Neoprene',
            IsProvisional : true
        });

        items.sort(function(a, b) {
            if (a.SortOrder !== b.SortOrder) return a.SortOrder - b.SortOrder;
            return a.RowKey < b.RowKey ? -1 : 1;
        });

        for (i = 0; i < items.length; i++) {
            items[i].Code  =  CODE_PREFIX_HARDWARE + String(i + 1).padStart(2, '0');
        }

        return items;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Derive Indicative Shipping Preview (Future Expansion Area)
    // ------------------------------------------------------------
    function VghLantern__Mfg__BuildShippingPreview(skeleton, barSet, lantern, timberData, aluItems, leadItems, hwItems, shippingRules) {
        var i;
        var timberCuM  =  0;
        var timberPcs  =  0;
        for (i = 0; i < timberData.Finished.length; i++) {
            timberCuM  +=  timberData.Finished[i].VolumeCuM;
            timberPcs  +=  timberData.Finished[i].Qty;
        }
        for (i = 0; i < timberData.Sheets.Items.length; i++) {
            timberCuM  +=  timberData.Sheets.Items[i].VolumeCuM;
            timberPcs  +=  timberData.Sheets.Items[i].Qty;
        }

        var aluCuM  =  0;
        var aluPcs  =  0;
        for (i = 0; i < aluItems.length; i++) {
            aluCuM  +=  aluItems[i].VolumeCuM;
            aluPcs  +=  aluItems[i].Qty;
        }

        var leadKg   =  0;
        var leadPcs  =  0;
        for (i = 0; i < leadItems.length; i++) {
            leadKg   +=  leadItems[i].EstWeightKg;
            leadPcs  +=  leadItems[i].Qty;
        }

        // Glazing weight from GlazingPanelLayout if loaded (2 glass skins ~12.4 mm combined default)
        var glazingUnits  =  0;
        var glazingSqM    =  0;
        var GlazingLayout =  window.VghLantern__Geometry__GlazingPanelLayout;
        if (GlazingLayout && typeof GlazingLayout.VghLantern__GlazingPanelLayout__Layout === 'function') {
            var panelSet  =  GlazingLayout.VghLantern__GlazingPanelLayout__Layout(skeleton, barSet, lantern);
            if (panelSet && Array.isArray(panelSet.Panels)) {
                glazingUnits  =  panelSet.Panels.length;
                for (i = 0; i < panelSet.Panels.length; i++) {
                    glazingSqM  +=  (Number(panelSet.Panels[i].OuterAreaSqMm) || Number(panelSet.Panels[i].AreaSqMm) || 0) / SQMM_PER_SQM;
                }
            }
        }
        // Typical 6 mm + 6.4 mm double glazing = 12.4 mm combined glass thickness
        var glassKg    =  glazingSqM * 12.4 * (Number(shippingRules.GlassDensityKgPerSqMPerMm) || 2.5);
        var timberKg   =  timberCuM * (Number(shippingRules.TimberDensityKgPerCuM) || 640);
        var aluKg      =  aluCuM * (Number(shippingRules.AluminiumDensityKgPerCuM) || 2700);
        var totalKg    =  glassKg + leadKg + timberKg + aluKg;

        return {
            GlassWeightKg      : VghLantern__Mfg__Round(glassKg, 1),
            LeadWeightKg       : VghLantern__Mfg__Round(leadKg, 1),
            TimberWeightKg     : VghLantern__Mfg__Round(timberKg, 1),
            AluminiumWeightKg  : VghLantern__Mfg__Round(aluKg, 1),
            TotalEstWeightKg   : VghLantern__Mfg__Round(totalKg, 1),
            GlazingUnitCount   : glazingUnits,
            GlazingPaneCount   : glazingUnits * 2,
            GlazingAreaSqM     : VghLantern__Mfg__Round(glazingSqM, 2),
            TimberPieceCount   : timberPcs,
            AluminiumPieceCount: aluPcs,
            LeadPieceCount     : leadPcs,
            HardwareLineCount  : hwItems.length
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Entry Point
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Full Factory Manufacturing Takeoff for One Lantern
    // ------------------------------------------------------------
    function VghLantern__ManufacturingTakeoff__BuildForLantern(skeleton, barSet, lantern, rulesConfig) {
        if (!skeleton || !skeleton.Meta || !lantern) return null;

        var Solver      =  window.VghLantern__Geometry__SkeletonSolver;
        var RidgeGeom   =  window.VghLantern__Geometry__RidgeAssembly;
        var HipGeom     =  window.VghLantern__Geometry__HipAssembly;

        var cfg         =  rulesConfig || {};
        var timberRules =  VghLantern__Mfg__MergeRules(DEFAULT_TIMBER_RULES,  cfg.TimberRules);
        var paintRules  =  VghLantern__Mfg__MergeRules(DEFAULT_PAINT_RULES,   cfg.PaintRules);
        var leadRules   =  VghLantern__Mfg__MergeRules(DEFAULT_LEAD_RULES,    cfg.LeadRules);
        var fixingRules =  VghLantern__Mfg__MergeRules(DEFAULT_FIXING_RULES,  cfg.PreAssemblyFixings);
        var shipRules   =  VghLantern__Mfg__MergeRules(DEFAULT_SHIPPING_RULES,cfg.ShippingRules);

        var skMeta       =  skeleton.Meta;
        var widthMm      =  Number(VghLantern__Mfg__Read(lantern, BLOCK_DIMENSIONS, 'Lantern__Dimensions__Config__WidthMm', skMeta.WidthMm)) || 0;
        var depthMm      =  Number(VghLantern__Mfg__Read(lantern, BLOCK_DIMENSIONS, 'Lantern__Dimensions__Config__DepthMm', skMeta.DepthMm)) || 0;
        var eavesWidthMm =  (Number(skMeta.EavesHalfWidthMm) || 0) * 2;
        var eavesDepthMm =  (Number(skMeta.EavesHalfDepthMm) || 0) * 2;
        var pitchDeg     =  Number(skMeta.PitchDegrees) || 22.5;
        var hipPitchDeg  =  Math.atan(Math.tan(pitchDeg * DEG_TO_RAD) / Math.SQRT2) * RAD_TO_DEG;
        var hipSecDeg    =  (HipGeom && typeof HipGeom.VghLantern__HipAssembly__AppliedSectionAngleDegrees === 'function')
            ? HipGeom.VghLantern__HipAssembly__AppliedSectionAngleDegrees(pitchDeg)
            : 15.709;

        var ridgeMembers =  Solver ? (Solver.VghLantern__SkeletonSolver__MembersByRole(skeleton, 'ridge') || []) : [];
        var hipMembers   =  Solver ? (Solver.VghLantern__SkeletonSolver__MembersByRole(skeleton, 'hip') || []) : [];
        var ridgeLenMm   =  ridgeMembers.length > 0 ? (Number(ridgeMembers[0].LengthMm) || 0) : 0;
        var hipLenMm     =  hipMembers.length > 0 ? (Number(hipMembers[0].LengthMm) || 0) : 0;

        var depthRes     =  (RidgeGeom && typeof RidgeGeom.VghLantern__RidgeAssembly__DepthResolution === 'function')
            ? RidgeGeom.VghLantern__RidgeAssembly__DepthResolution(lantern, skeleton)
            : null;
        var ridgeDepthMm =  depthRes && depthRes.Ridge ? Number(depthRes.Ridge.DepthMm) : 230;
        var hipDepthMm   =  depthRes && depthRes.Hip   ? Number(depthRes.Hip.DepthMm)   : 205;

        var frameFinish  =  VghLantern__Mfg__Read(lantern, BLOCK_FINISH, 'Lantern__FinishAndGlazing__Config__FrameFinish', 'Anthracite Grey');
        var joinFinish   =  VghLantern__Mfg__Read(lantern, BLOCK_FINISH, 'Lantern__FinishAndGlazing__Config__JoineryPaintFinish',
                            VghLantern__Mfg__Read(lantern, BLOCK_GLAZING_BARS, 'Lantern__GlazingBars__Config__TrimFinish', 'Farrow and Ball Ammonite'));
        var capFinish    =  VghLantern__Mfg__Read(lantern, BLOCK_GLAZING_BARS, 'Lantern__GlazingBars__Config__CapFinish', frameFinish);
        var trimFinish   =  VghLantern__Mfg__Read(lantern, BLOCK_GLAZING_BARS, 'Lantern__GlazingBars__Config__TrimFinish', joinFinish);
        var corniceFin   =  VghLantern__Mfg__Read(lantern, BLOCK_JOINERY, 'Lantern__InteriorJoinery__Config__CorniceFinish', joinFinish);
        var eavesTrimFin =  VghLantern__Mfg__Read(lantern, BLOCK_JOINERY, 'Lantern__InteriorJoinery__Config__EavesTrimFinish', joinFinish);
        var cappingFin   =  VghLantern__Mfg__Read(lantern, BLOCK_RIDGE_HIPS, 'Lantern__RidgeAndHips__Config__CappingFinish', frameFinish);

        var meta  =  {
            LanternId          : VghLantern__Mfg__Read(lantern, BLOCK_IDENTITY, 'Lantern__Identity__Config__Id', ''),
            LanternTitle       : VghLantern__Mfg__Read(lantern, BLOCK_IDENTITY, 'Lantern__Identity__Config__Title', 'Lantern'),
            RoofForm           : VghLantern__Mfg__Read(lantern, BLOCK_FORM, 'Lantern__Form__Config__RoofForm', 'Hipped Ridge'),
            WidthMm            : Math.round(widthMm),
            DepthMm            : Math.round(depthMm),
            EavesWidthMm       : Math.round(eavesWidthMm),
            EavesDepthMm       : Math.round(eavesDepthMm),
            EavesLevelMm       : Number(skMeta.EavesLevelMm) || 0,
            PitchDegrees       : VghLantern__Mfg__Round(pitchDeg, 1),
            HipPitchDegrees    : VghLantern__Mfg__Round(hipPitchDeg, 2),
            HipSectionAngleDeg : VghLantern__Mfg__Round(hipSecDeg, 2),
            RidgeLengthMm      : Math.round(ridgeLenMm),
            HipLengthMm        : Math.round(hipLenMm),
            HipCount           : hipMembers.length,
            RidgeDepthMm       : Math.round(ridgeDepthMm),
            HipDepthMm         : Math.round(hipDepthMm),
            ExteriorFinish     : frameFinish,
            CapFinish          : capFinish,
            CappingFinish      : cappingFin,
            JoineryFinish      : joinFinish,
            TrimFinish         : trimFinish,
            CorniceFinish      : corniceFin,
            EavesTrimFinish    : eavesTrimFin
        };

        var timberData     =  VghLantern__Mfg__BuildTimberItems(skeleton, barSet, lantern, meta, timberRules);
        var aluminiumData  =  VghLantern__Mfg__BuildAluminiumItems(skeleton, barSet, lantern, meta);
        var aluminiumItems =  aluminiumData.Items;
        var leadItems      =  VghLantern__Mfg__BuildLeadItems(skeleton, barSet, lantern, meta, leadRules);
        var paintSchedule  =  VghLantern__Mfg__BuildPaintSchedule(timberData.Finished, aluminiumItems, paintRules);
        var preAssembly    =  VghLantern__Mfg__BuildPreAssemblyItems(skeleton, barSet, lantern, meta, fixingRules);
        var shipping       =  VghLantern__Mfg__BuildShippingPreview(skeleton, barSet, lantern, timberData, aluminiumItems, leadItems, preAssembly, shipRules);

        // Build code lookup & exact 2D plan geometry so Wood Machine Shop and Metal Shop
        // location plans map every ST/DT/PT/SM/AL/LD code directly to its real position.
        var codeByRowKey   =  {};
        var k;
        for (k = 0; k < timberData.Finished.length; k++)     codeByRowKey[timberData.Finished[k].RowKey]     = timberData.Finished[k].Code;
        for (k = 0; k < timberData.Sheets.Items.length; k++) codeByRowKey[timberData.Sheets.Items[k].RowKey] = timberData.Sheets.Items[k].Code;
        for (k = 0; k < aluminiumItems.length; k++)          codeByRowKey[aluminiumItems[k].RowKey]          = aluminiumItems[k].Code;
        for (k = 0; k < leadItems.length; k++)               codeByRowKey[leadItems[k].RowKey]               = leadItems[k].Code;

        var mapRidge       =  ridgeMembers.length > 0 && ridgeMembers[0].Start && ridgeMembers[0].End
            ? { Start: { x: ridgeMembers[0].Start.x, y: ridgeMembers[0].Start.y }, End: { x: ridgeMembers[0].End.x, y: ridgeMembers[0].End.y } }
            : null;
        var mapHips        =  [];
        for (k = 0; k < hipMembers.length; k++) {
            if (hipMembers[k] && hipMembers[k].Start && hipMembers[k].End) {
                mapHips.push({
                    Start : { x: hipMembers[k].Start.x, y: hipMembers[k].Start.y },
                    End   : { x: hipMembers[k].End.x,   y: hipMembers[k].End.y }
                });
            }
        }
        var mapBlockPts    =  [];
        if (RidgeGeom && typeof RidgeGeom.VghLantern__RidgeAssembly__BlockPlacements === 'function') {
            var bps  =  RidgeGeom.VghLantern__RidgeAssembly__BlockPlacements(skeleton) || [];
            for (k = 0; k < bps.length; k++) {
                var bpt  =  bps[k] && (bps[k].Point || bps[k].Position);
                if (bpt) {
                    mapBlockPts.push({ x: bpt.x, y: bpt.y, Role: bps[k].Id === 'ridgeBlock__apex' ? 'apex' : 'ridgeEnd' });
                }
            }
        }
        var mapBars        =  [];
        if (barSet && Array.isArray(barSet.Bars)) {
            for (k = 0; k < barSet.Bars.length; k++) {
                var mb  =  barSet.Bars[k];
                if (!mb || !mb.Start || !mb.End) continue;
                mapBars.push({
                    Start         : { x: mb.Start.x, y: mb.Start.y },
                    End           : { x: mb.End.x,   y: mb.End.y },
                    Role          : mb.Role || 'glazingBar',
                    SlopeKey      : mb.SlopeKey || '',
                    UpperEndKind  : mb.UpperEndKind || '',
                    TrimProfileId : mb.TrimProfileId || '',
                    TrimCode      : codeByRowKey[timberData.BarTrimRowKeys[k]] || '',
                    CoreCode      : codeByRowKey[aluminiumData.BarCoreRowKeys[k]] || '',
                    CapCode       : codeByRowKey[aluminiumData.BarCapRowKeys[k]] || ''
                });
            }
        }
        var mapVents       =  [];
        if (barSet && barSet.VentPlacement && barSet.VentPlacement.Enabled && Array.isArray(barSet.VentPlacement.Vents)) {
            var vList  =  barSet.VentPlacement.Vents;
            for (k = 0; k < vList.length; k++) {
                var mv  =  vList[k];
                mapVents.push({
                    Id              : mv.Id,
                    Side            : mv.Side,
                    SlopeKey        : mv.SlopeKey,
                    LongAxis        : barSet.VentPlacement.LongAxis || skMeta.LongAxis || 'x',
                    LongAxisStartMm : mv.LongAxisStartMm,
                    LongAxisEndMm   : mv.LongAxisEndMm,
                    Bays            : mv.Bays,
                    IntoEaves       : mv.IntoEaves === true,
                    KerbLengthMm    : mv.KerbLengthMm || 631
                });
            }
        }
        var cowlItem       =  leadItems.find(function(li) { return li.ShapeKind === 'flatCowlBlank'; }) || null;

        return {
            Meta                 : meta,
            TimberRoughSawn      : timberData.RoughSawn,
            TimberFinished       : timberData.Finished,
            TimberSheetMaterial  : timberData.Sheets,
            AluminiumFabrication : aluminiumItems,
            LeadManufacture      : leadItems,
            PaintSchedule        : paintSchedule,
            PreAssembly          : preAssembly,
            ShippingPreview      : shipping,
            MapGeometry          : {
                WidthMm       : meta.WidthMm,
                DepthMm       : meta.DepthMm,
                EavesWidthMm  : meta.EavesWidthMm,
                EavesDepthMm  : meta.EavesDepthMm,
                LongAxis      : skMeta.LongAxis || 'x',
                PitchDegrees  : meta.PitchDegrees,
                RidgeLine     : mapRidge,
                Hips          : mapHips,
                BlockPoints   : mapBlockPts,
                Bars          : mapBars,
                Vents         : mapVents,
                CodeByRowKey  : codeByRowKey,
                CowlBlank     : cowlItem ? cowlItem.BlankOutline : null
            }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Alias Helper for Glaze Bars Block Key
    // ------------------------------------------------------------
    function BLOCK_BARS_COMPAT() {
        return BLOCK_GLAZING_BARS;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        CODE_PREFIX_STRUCTURAL_TIMBER                     : CODE_PREFIX_STRUCTURAL_TIMBER,
        CODE_PREFIX_DECORATIVE_TIMBER                     : CODE_PREFIX_DECORATIVE_TIMBER,
        CODE_PREFIX_PACKER_TIMBER                         : CODE_PREFIX_PACKER_TIMBER,
        CODE_PREFIX_SHEET_MATERIAL                        : CODE_PREFIX_SHEET_MATERIAL,
        CODE_PREFIX_ALUMINIUM                             : CODE_PREFIX_ALUMINIUM,
        CODE_PREFIX_LEAD                                  : CODE_PREFIX_LEAD,
        CODE_PREFIX_HARDWARE                              : CODE_PREFIX_HARDWARE,
        VghLantern__ManufacturingTakeoff__BuildForLantern : VghLantern__ManufacturingTakeoff__BuildForLantern
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Geometry__ManufacturingTakeoff  =  VghLantern__Geometry__ManufacturingTakeoff;
