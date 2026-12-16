/* =============================================================================
   VGHLANTERN - QUANTITY TAKEOFF
   =============================================================================

   FILE       : VghLantern__Geometry__QuantityTakeoff__.js
   NAMESPACE  : VghLantern
   MODULE     : Geometry - QuantityTakeoff
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Derive the specification schedule from solved lantern geometry
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - Converts a SolvedSkeleton plus its GlazeBarSet into the quantities the
     specification document lists: linear metres of each section, glazing areas,
     and discrete component counts.
   - The specification is ALWAYS derived, never hand-entered. This module is the
     only place those numbers come from, so a drawing and its schedule can never
     disagree.
   - Pure data in, pure data out. No DOM, no formatting decisions beyond unit
     conversion - presentation belongs to 35__System__SpecificationMode.

   ---------------------------------------------------------------------------

   OUTPUT CONTRACT - TakeoffResult:

   TWO LINEAR TABLES, ANSWERING DIFFERENT QUESTIONS:
   Linear is a purchasing figure - the total run of each section per lantern, which
   is what stock is ordered against. CuttingList is a workshop figure - the distinct
   lengths that run is broken into and how many of each. They are not the same
   number seen twice: fifty-two glaze bars on a hipped lantern are one common
   rafter length plus a progression of shorter bars wrapping each hip, and a run
   total cannot express that. The cut runs always sum back to the section run.

   Only sections whose individual members are solved carry cuts. The builders
   upstand and the base frame are continuous perimeter runs mitred on site, so they
   appear in Linear and are deliberately absent from CuttingList.

   {
       Meta : {
           LanternId, LanternTitle, Quantity,
           RoofForm, WidthMm, DepthMm, PitchDegrees,
           IsDerivedFromValidGeometry, RoofVentsText
       },
       Linear     : [ { Key, Label, ProfileId, RunMmEach, LengthMEach,
                        LengthMTotal, MemberCount, CutTypes?,
                        SectionWidthMm?, SectionHeightMm? } ],
       CuttingList: [ { Key, SectionKey, Label, ProfileId, TypeRef,
                        CutLengthMm, CountEach, CountTotal,
                        LengthMEach, LengthMTotal } ],
       Areas      : [ { Key, Label, AreaSqMmEach, AreaSqMEach, AreaSqMTotal } ],
       Components : [ { Key, Label, ComponentId, CountEach, CountTotal,
                        VentId?, VentSide?, DetailLibraryValeId?,
                        DetailLibraryStatus?, DetailLibraryContentSha256? } ],
       Totals     : { LinearMEach, LinearMTotal,
                      GlazingAreaSqMEach, GlazingAreaSqMTotal,
                      ComponentCountTotal },
       Warnings   : [ string ]
   }

   "Each" values describe one lantern. "Total" values multiply by the lantern
   quantity from the identity block, which is what a works order needs.

   ============================================================================= */

// =============================================================================
// REGION | Quantity Takeoff Module
// =============================================================================

const VghLantern__Geometry__QuantityTakeoff = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Unit Factors and Config Block Keys
    // ------------------------------------------------------------
    const MM_PER_METRE        =  1000;                                       // <-- Linear conversion factor
    const SQMM_PER_SQMETRE    =  1000000;                                    // <-- Area conversion factor
    const LINEAR_DP           =  2;                                          // <-- Linear metres reported to 2 dp
    const AREA_DP             =  3;                                          // <-- Areas reported to 3 dp

    const BLOCK_IDENTITY      =  'Lantern__Identity__Config';
    const BLOCK_FORM          =  'Lantern__Form__Config';
    const BLOCK_DIMENSIONS    =  'Lantern__Dimensions__Config';
    const BLOCK_GLAZING_BARS  =  'Lantern__GlazingBars__Config';
    const BLOCK_RIDGE_HIPS    =  'Lantern__RidgeAndHips__Config';
    const BLOCK_FINIALS       =  'Lantern__Finials__Config';
    const BLOCK_UPSTAND          =  'Lantern__BuildersUpstandAndBase__Config';
    const BLOCK_VENTILATION   =  'Lantern__Ventilation__Config';
    const PART_TRIM           =  'trim';                                     // <-- The glaze bar system's trim part key
    // The roof vent's code is never typed here: it is the Detail Library's own
    // (the stored version stamp, else the vent rules), v0.10.18.
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Rounding and Read Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Round a Number to a Given Decimal Place Count
    // ------------------------------------------------------------
    function VghLantern__QuantityTakeoff__Round(value, decimalPlaces) {
        var factor  =  Math.pow(10, decimalPlaces);
        return Math.round((Number(value) || 0) * factor) / factor;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a Config Field with a Fallback
    // ------------------------------------------------------------
    function VghLantern__QuantityTakeoff__Read(lantern, blockKey, fieldKey, fallbackValue) {
        var block  =  lantern[blockKey];
        if (!block) return fallbackValue;
        var value  =  block[fieldKey];
        return (value === undefined || value === null || value === '') ? fallbackValue : value;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Row Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Group a Member List Into Distinct Cut Lengths
    // ------------------------------------------------------------
    // A run total is not a cutting list. Fifty-two glaze bars on a hipped lantern
    // are not fifty-two different bars: the commons are all one length, and the
    // bars wrapping each hip step down in a regular progression, so the whole set
    // resolves to a handful of distinct cuts repeated many times. That handful is
    // what a saw is set to and what a workshop counts, and totalling the run threw
    // it away.
    //
    // Lengths are grouped on the nearest whole millimetre. Two bars whose solved
    // lengths differ in the third decimal are the same cut - nobody sets a saw to
    // a micron - and rounding first is what stops floating point noise splitting
    // one real type into two near-identical rows.
    //
    // Types are numbered longest first, which is the order a cutting list is
    // written in and the order stock is broken down in.
    function VghLantern__QuantityTakeoff__CutTypes(memberList, quantity) {
        if (!Array.isArray(memberList) || memberList.length === 0) return [];

        var buckets  =  {};
        var i, lengthMm, key;

        for (i = 0; i < memberList.length; i++) {
            lengthMm  =  Number(memberList[i] && memberList[i].LengthMm) || 0;
            if (lengthMm <= 0) continue;

            key  =  String(Math.round(lengthMm));
            if (!buckets[key]) buckets[key]  =  { LengthMm : Math.round(lengthMm), CountEach : 0 };
            buckets[key].CountEach++;
        }

        var types  =  Object.keys(buckets).map(function(k) { return buckets[k]; });
        types.sort(function(a, b) { return b.LengthMm - a.LengthMm; });

        var out  =  [];
        for (i = 0; i < types.length; i++) {
            var runMEach  =  (types[i].LengthMm * types[i].CountEach) / MM_PER_METRE;

            out.push({
                TypeRef      : 'T' + String(i + 1).padStart(2, '0'),
                LengthMm     : types[i].LengthMm,
                CountEach    : types[i].CountEach,
                CountTotal   : types[i].CountEach * quantity,
                LengthMEach  : VghLantern__QuantityTakeoff__Round(runMEach, LINEAR_DP),
                LengthMTotal : VghLantern__QuantityTakeoff__Round(runMEach * quantity, LINEAR_DP)
            });
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push a Linear Section Row
    // ------------------------------------------------------------
    // lengthMm is the TOTAL run for one lantern, not the length of one member.
    // sectionSizeOpts may carry SectionWidthMm / SectionHeightMm for prism
    // members (base frame) where pricing needs the ring beam cross-section, and
    // MemberList for the sections whose individual members are known, which is
    // what lets the cutting list below report real cut lengths.
    function VghLantern__QuantityTakeoff__PushLinear(rows, key, label, profileId, lengthMm, memberCount, quantity, sectionSizeOpts) {
        if (lengthMm <= 0) return;

        var lengthMEach  =  lengthMm / MM_PER_METRE;

        var row  =  {
            Key          : key,
            Label        : label,
            ProfileId    : profileId || '',
            RunMmEach    : Math.round(lengthMm),
            LengthMEach  : VghLantern__QuantityTakeoff__Round(lengthMEach, LINEAR_DP),
            LengthMTotal : VghLantern__QuantityTakeoff__Round(lengthMEach * quantity, LINEAR_DP),
            MemberCount  : memberCount
        };

        if (sectionSizeOpts && Array.isArray(sectionSizeOpts.MemberList)) {
            row.CutTypes  =  VghLantern__QuantityTakeoff__CutTypes(sectionSizeOpts.MemberList, quantity);
        }

        if (sectionSizeOpts) {
            if (sectionSizeOpts.SectionWidthMm  != null) row.SectionWidthMm  =  Math.round(Number(sectionSizeOpts.SectionWidthMm)  || 0);
            if (sectionSizeOpts.SectionHeightMm != null) row.SectionHeightMm =  Math.round(Number(sectionSizeOpts.SectionHeightMm) || 0);

            // Carried for the parts that know their own section: area times run
            // gives a volume, and volume times density gives a weight, which is
            // what a materials schedule is costed from.
            if (sectionSizeOpts.SectionAreaSqMm != null) row.SectionAreaSqMm =  VghLantern__QuantityTakeoff__Round(Number(sectionSizeOpts.SectionAreaSqMm) || 0, 2);
            if (sectionSizeOpts.ElementType)             row.ElementType     =  sectionSizeOpts.ElementType;
            if (sectionSizeOpts.SpecMaterial)            row.SpecMaterial    =  sectionSizeOpts.SpecMaterial;
        }

        rows.push(row);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push One Row per Ridge Part and per Hip Part
    // ------------------------------------------------------------
    // Read from the two system indexes so the names, product codes, element types
    // and specification materials come from data rather than being restated here,
    // and so a leaded only ridge simply produces four rows instead of six without
    // this function knowing what a ridge type is.
    //
    // Falls back to nothing when a system index has not loaded, which drops the
    // rows rather than inventing them. A takeoff that is silently short is
    // recoverable; one carrying a guessed section is not.
    function VghLantern__QuantityTakeoff__PushRidgeAndHipRows(rows, lantern, skeleton, quantity,
                                                              ridgeTotalMm, ridgeCount, ridgeMembers,
                                                              hipTotalMm,   hipCount,   hipMembers) {

        var RidgeLoader    =  window.VghLantern__AppData__RidgeSystemLoader;
        var HipLoader      =  window.VghLantern__AppData__HipSystemLoader;
        var HipGeometry    =  window.VghLantern__Geometry__HipAssembly;
        var RidgeGeometry  =  window.VghLantern__Geometry__RidgeAssembly;

        // THE RIDGE
        if (RidgeLoader && RidgeGeometry && ridgeTotalMm > 0) {
            var facetInset  =  Number(RidgeGeometry.VghLantern__RidgeAssembly__BlockGeometry().FacetInsetMm) || 0;
            var ridgeParts  =  RidgeLoader.VghLantern__RidgeSystemLoader__DescribeParts(lantern) || [];
            var r, ridgePart, ridgeRunMm;

            for (r = 0; r < ridgeParts.length; r++) {
                ridgePart   =  ridgeParts[r];
                ridgeRunMm  =  ridgePart.PartKey === 'beam'
                    ? Math.max(0, ridgeTotalMm - (facetInset * 2))
                    : ridgeTotalMm;

                VghLantern__QuantityTakeoff__PushLinear(rows, 'ridge__' + ridgePart.PartKey, ridgePart.PartName,
                    ridgePart.AssetId, ridgeRunMm, ridgeCount, quantity, {
                        SectionWidthMm  : Math.abs((Number(ridgePart.SectionMaxXMm) || 0) - (Number(ridgePart.SectionMinXMm) || 0)),
                        SectionHeightMm : Math.abs((Number(ridgePart.SectionMaxYMm) || 0) - (Number(ridgePart.SectionMinYMm) || 0)),
                        ElementType     : ridgePart.ElementType,
                        SpecMaterial    : ridgePart.SpecMaterial,
                        MemberList      : ridgeMembers
                    });
            }
        }

        // THE HIPS
        if (HipLoader && HipGeometry && hipTotalMm > 0 && hipCount > 0) {
            var ends      =  HipGeometry.VghLantern__HipAssembly__EndTreatments();
            var beamLoss  =  (Number(ends.BlockFacetInsetMm) || 0) + (Number(ends.EavesPlumbCutInsetMm) || 0);
            var coreGain  =  Number(ends.CoreExtensionAlongPitchMm) || 0;
            var hipParts  =  HipLoader.VghLantern__HipSystemLoader__DescribeParts(lantern) || [];

            // The covering oversail is measured off a real hip rather than
            // recomputed here, so the length ordered is the length built. Zero
            // when there is no hip to measure, which the guard above already
            // rules out for a roof that has any.
            var pitchDeg   =  RidgeGeometry ? RidgeGeometry.VghLantern__RidgeAssembly__PitchDegrees(skeleton) : 0;
            var coverGain  =  (Array.isArray(hipMembers) && hipMembers.length > 0)
                ? HipGeometry.VghLantern__HipAssembly__OversailLengthMm(hipMembers[0], pitchDeg)
                : 0;

            var h, hipPart, hipRunMm;

            for (h = 0; h < hipParts.length; h++) {
                hipPart  =  hipParts[h];

                // Per-hip adjustment times the hip count, because the total is the
                // sum over four members and each one takes the treatment once.
                if (hipPart.PartKey === 'beam') {
                    hipRunMm  =  Math.max(0, hipTotalMm - (beamLoss * hipCount));
                } else if (hipPart.PartKey === 'core') {
                    var coreHeadGain  =  0;
                    if (typeof HipGeometry.VghLantern__HipAssembly__CoreHeadPlumbLengthDeltaMm === 'function'
                        && Array.isArray(hipMembers)) {
                        for (var hc = 0; hc < hipMembers.length; hc++) {
                            coreHeadGain  +=  HipGeometry.VghLantern__HipAssembly__CoreHeadPlumbLengthDeltaMm(hipMembers[hc]);
                        }
                    }
                    hipRunMm  =  hipTotalMm + (coreGain * hipCount) + coreHeadGain;
                } else {
                    hipRunMm  =  hipTotalMm + (coverGain * hipCount);          // <-- Blocking and flashing oversail to the glass edge
                }

                VghLantern__QuantityTakeoff__PushLinear(rows, 'hip__' + hipPart.PartKey, hipPart.PartName,
                    hipPart.AssetId, hipRunMm, hipCount, quantity, {
                        SectionWidthMm  : Math.abs((Number(hipPart.SectionMaxXMm) || 0) - (Number(hipPart.SectionMinXMm) || 0)),
                        SectionHeightMm : Math.abs((Number(hipPart.SectionMaxYMm) || 0) - (Number(hipPart.SectionMinYMm) || 0)),
                        ElementType     : hipPart.ElementType,
                        SpecMaterial    : hipPart.SpecMaterial,
                        MemberList      : hipMembers
                    });
            }
        }

        // THE OCTAGONAL BLOCK - a counted item rather than a linear one, so it
        // rides the same row shape with its overall height as the run. One per
        // ridge end, or one at the apex of a pyramid.
        if (RidgeLoader && RidgeGeometry && skeleton) {
            var placements  =  RidgeGeometry.VghLantern__RidgeAssembly__BlockPlacements(skeleton);
            var block       =  RidgeLoader.VghLantern__RidgeSystemLoader__BlockRelationship();

            if (placements.length > 0 && block) {
                var depths     =  RidgeGeometry.VghLantern__RidgeAssembly__DepthResolution(lantern, skeleton);
                var authored   =  Math.abs(Number(block.TurningBaseZMm) - Number(block.PrismTopZMm)) || 0;
                var heightMm   =  authored + Math.abs(Number(depths.Ridge.DeltaFromAuthoredMm) || 0);

                VghLantern__QuantityTakeoff__PushLinear(rows, 'ridge__block', 'Ridge Block',
                    block.BlockAssetId, heightMm * placements.length, placements.length, quantity, {
                        SectionWidthMm  : Number(block.AcrossFlatsMm) || 0,
                        SectionHeightMm : Number(block.AcrossFlatsMm) || 0,
                        ElementType     : 'Trim',
                        SpecMaterial    : 'Sapele Hardwood'
                    });
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Describe the Three Parts of This Lantern's Glaze Bar
    // ------------------------------------------------------------
    // Falls back to an empty list when the glaze bar system has not loaded, which
    // drops the bar rows from the takeoff rather than inventing them. A takeoff
    // that is silently short is recoverable; one carrying a guessed section area
    // that gets costed is not.
    function VghLantern__QuantityTakeoff__GlazeBarParts(lantern) {
        var Loader  =  window.VghLantern__AppData__GlazeBarSystemLoader;
        if (!Loader) return [];

        return Loader.VghLantern__GlazeBarSystemLoader__DescribeParts(lantern) || [];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Per-Part Eaves and Ridge End Adjustments to Bar Lengths
    // ------------------------------------------------------------
    // Returns { Members, TotalMm }: the same bar records where no adjustment
    // applies, shallow copies with an adjusted LengthMm where one does. The
    // eaves delta comes from BaseFrameAssembly (core and cap extensions along
    // the pitch, trim plumb cut to the long point) and the ridge plumb cut long
    // point delta for the aluminium core comes from GlazeBarAssembly, so this
    // cutting list, the 3D solids and the SketchUp prisms share one set of maths.
    function VghLantern__QuantityTakeoff__AdjustedBarMembers(partKey, members, eavesLevelMm, trimDepthMm) {
        var Assembly     =  window.VghLantern__Geometry__BaseFrameAssembly;
        var BarAssembly  =  window.VghLantern__Geometry__GlazeBarAssembly;
        var out          =  [];
        var totalMm      =  0;
        var i, bar, eavesDeltaMm, ridgeDeltaMm, deltaMm;

        for (i = 0; i < members.length; i++) {
            bar           =  members[i];
            eavesDeltaMm  =  Assembly
                ? Assembly.VghLantern__BaseFrameAssembly__PartLengthDeltaMm(partKey, bar, eavesLevelMm, trimDepthMm)
                : 0;
            ridgeDeltaMm  =  (BarAssembly && typeof BarAssembly.VghLantern__GlazeBarAssembly__RidgePlumbLengthDeltaMm === 'function')
                ? BarAssembly.VghLantern__GlazeBarAssembly__RidgePlumbLengthDeltaMm(partKey, bar)
                : 0;
            deltaMm       =  eavesDeltaMm + ridgeDeltaMm;

            if (deltaMm === 0) {
                out.push(bar);
            } else {
                out.push({
                    Id           : bar.Id,
                    Role         : bar.Role,
                    SlopeKey     : bar.SlopeKey,
                    Start        : bar.Start,
                    End          : bar.End,
                    EavesEnd     : bar.EavesEnd,
                    UpperEnd     : bar.UpperEnd,
                    UpperEndKind : bar.UpperEndKind,
                    LengthMm     : bar.LengthMm + deltaMm
                });
            }
            totalMm  +=  out[out.length - 1].LengthMm;
        }

        return { Members: out, TotalMm: totalMm };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Trim Option as a Part, from the Loaded Index
    // ------------------------------------------------------------
    // Named as ResolveTrimPartForAsset names it ('<part> - <option label>'), with
    // the index's own area and depth (VentPlacement, 17:05: "the same numbers are
    // in GetPart('trim').Options"). Null when the index holds no such asset.
    function VghLantern__QuantityTakeoff__TrimOptionPart(trimPart, assetId) {
        var options  =  (trimPart && Array.isArray(trimPart.Options)) ? trimPart.Options : [];
        var i;
        for (i = 0; i < options.length; i++) {
            if (options[i].AssetId !== assetId) continue;
            return {
                PartName        : trimPart.PartName + ' - ' + options[i].Label,
                ElementType     : options[i].ElementType,
                SpecMaterial    : options[i].SpecMaterial,
                SectionAreaSqMm : options[i].SectionAreaSqMm,
                DepthMm         : options[i].DepthMm
            };
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Split Off the Bars That Carry Their Own Trim
    // ------------------------------------------------------------
    // Returns { Members, Groups }: Members keep the lantern's trim, each Group is
    // { Part, Members } for one other trim asset. The trim part comes from the
    // glaze bar system's own loader, never a second loader and never a guessed
    // trim: its trim Options in the loaded index, so every build lists it the
    // same way whatever has loaded, else the resolved part when cached
    // (GetTrimPartForAssetSync, placement contract v1.4). A trim neither holds
    // leaves its bars on the lantern's trim and says so in the warnings.
    function VghLantern__QuantityTakeoff__SplitTrimOverrides(barPart, barMembers, warnings) {
        var Loader   =  window.VghLantern__AppData__GlazeBarSystemLoader;
        var getPart  =  Loader && Loader.VghLantern__GlazeBarSystemLoader__GetTrimPartForAssetSync;
        var trimPart =  Loader ? Loader.VghLantern__GlazeBarSystemLoader__GetPart(PART_TRIM) : null;
        var keep     =  [];
        var groups   =  [];
        var byAsset  =  {};
        var missing  =  {};
        var i, bar, assetId, part;

        for (i = 0; i < barMembers.length; i++) {
            bar      =  barMembers[i];
            assetId  =  bar && bar.TrimProfileId ? String(bar.TrimProfileId) : '';

            if (!assetId || assetId === barPart.AssetId) { keep.push(bar); continue; }

            if (!byAsset[assetId] && !missing[assetId]) {
                // The index first, in every build: the resolved part's area is measured
                // from its loop and differs in the last digit (2216.83 against 2216.84),
                // so reading the cache first would change the printed area with load timing.
                part  =  VghLantern__QuantityTakeoff__TrimOptionPart(trimPart, assetId);
                if (!part && typeof getPart === 'function') part  =  getPart(assetId);
                if (part && Number(part.DepthMm) > 0) {
                    byAsset[assetId]  =  {
                        Part : {
                            AssetId         : assetId,
                            PartName        : part.PartName || ('Glazing Bar Trim ' + assetId),
                            ElementType     : part.ElementType,
                            SpecMaterial    : part.SpecMaterial,
                            SectionAreaSqMm : part.SectionAreaSqMm,
                            DepthMm         : Number(part.DepthMm)
                        },
                        Members : []
                    };
                    groups.push(byAsset[assetId]);
                } else {
                    missing[assetId]  =  true;
                    if (warnings) warnings.push('Trim ' + assetId + ' (roof vent bars) is not in the glaze bar system, so those bars are listed with the lantern\'s trim.');
                }
            }

            if (byAsset[assetId]) byAsset[assetId].Members.push(bar);
            else keep.push(bar);
        }

        return { Members : keep, Groups : groups };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push an Area Row
    // ------------------------------------------------------------
    function VghLantern__QuantityTakeoff__PushArea(rows, key, label, areaSqMm, quantity) {
        if (areaSqMm <= 0) return;

        var areaSqMEach  =  areaSqMm / SQMM_PER_SQMETRE;

        rows.push({
            Key          : key,
            Label        : label,
            AreaSqMmEach : Math.round(areaSqMm),
            AreaSqMEach  : VghLantern__QuantityTakeoff__Round(areaSqMEach, AREA_DP),
            AreaSqMTotal : VghLantern__QuantityTakeoff__Round(areaSqMEach * quantity, AREA_DP)
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push a Discrete Component Row
    // ------------------------------------------------------------
    // componentName is given only for a part that is not in the component index
    // (the roof vent, a Detail Library assembly); otherwise the index names it.
    function VghLantern__QuantityTakeoff__PushComponent(rows, key, label, componentId, countEach, quantity, componentName) {
        if (countEach <= 0) return;

        rows.push({
            Key           : key,
            Label         : label,
            ComponentId   : componentId || '',
            ComponentName : componentName || VghLantern__QuantityTakeoff__ComponentName(componentId),
            CountEach     : countEach,
            CountTotal    : countEach * quantity
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Opener's Name, as Its Card Names It
    // ------------------------------------------------------------
    // Read from the module that draws the Ventilation cards; a headless solve
    // without that module still gets the opener's key.
    function VghLantern__QuantityTakeoff__OpenerName(opener) {
        var openerName  =  opener;
        var Diagrams    =  window.VghLantern__AppData__RoofVentOpenerDiagrams;
        if (Diagrams) {
            var options  =  Diagrams.VghLantern__RoofVentOpenerDiagrams__ListOpenerOptions();
            for (var i = 0; i < options.length; i++) {
                if (options[i].Value === opener) openerName  =  options[i].Label;
            }
        }
        return openerName;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Vent Rules, or null When Not Loaded
    // ------------------------------------------------------------
    function VghLantern__QuantityTakeoff__VentRules() {
        var RulesLoader  =  window.VghLantern__AppData__RoofVentRulesLoader;
        return RulesLoader ? (RulesLoader.VghLantern__RoofVentRulesLoader__GetRules() || null) : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Detail Library Version a Lantern's Vents Use
    // ------------------------------------------------------------
    // The stamp stored on the lantern wins: it is rewritten only when the vent's
    // content hash changes (R16), so an issued schedule never changes its text on
    // a re-fetch. A lantern not yet stamped shows the rules' own stamp.
    function VghLantern__QuantityTakeoff__VentVersion(lantern, solve) {
        var stored  =  VghLantern__QuantityTakeoff__Read(lantern, BLOCK_VENTILATION, 'Lantern__Ventilation__Config__DetailLibraryVersion', null);
        if (stored && typeof stored === 'object' && stored.ValeId) return stored;
        return (solve && solve.DetailLibraryVersion) || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Version Stamp as Schedule Text
    // ------------------------------------------------------------
    function VghLantern__QuantityTakeoff__VersionText(stamp) {
        if (!stamp) return '';

        var parts  =  ['Detail Library ' + String(stamp.ValeId || '')];
        if (stamp.Status) parts.push(String(stamp.Status));
        if (stamp.ContentSha256) parts.push(String(stamp.ContentSha256).replace(/^sha256:/i, '').slice(0, 8));
        return parts.join(', ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Printed Note for a Detail That Is Not Approved
    // ------------------------------------------------------------
    // ', Detail Library Under Review' (its own status), or '' when Approved, so a
    // document built on an unapproved detail says so (MANAGER, POST 18).
    function VghLantern__QuantityTakeoff__UnapprovedText(stamp) {
        var status  =  stamp && stamp.Status ? String(stamp.Status) : '';
        if (!status || status.toLowerCase() === 'approved') return '';
        return ', Detail Library ' + status;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Why a Requested Vent Is Not Listed
    // ------------------------------------------------------------
    // A vent the user asked for never drops off the schedule silently.
    function VghLantern__QuantityTakeoff__VentNotListedWarning(solve) {
        var prefix  =  'Roof vents not listed: ';
        var i;

        if (!solve) return prefix + 'the vent placement could not be solved.';
        if (solve.IsPyramid) return prefix + 'a pyramid lantern has no ridge to take a vent.';
        if (Array.isArray(solve.Errors) && solve.Errors.length > 0) {
            return prefix + String(solve.Errors[0].Message || solve.Errors[0].Code || 'the vent does not fit.');
        }
        for (i = 0; Array.isArray(solve.Warnings) && i < solve.Warnings.length; i++) {
            if (solve.Warnings[i] && solve.Warnings[i].Code === 'VentRulesUnavailable') {
                return prefix + 'the Detail Library vent rules could not be loaded.';
            }
        }
        return prefix + 'no vent could be placed.';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Lantern Schedule's Short Vent Line
    // ------------------------------------------------------------
    // '2 x ETR Vent', or '-' for none: counted from the vent rows themselves, so
    // the schedule and the component table can never disagree.
    function VghLantern__QuantityTakeoff__RoofVentsText(componentRows) {
        var counts  =  {};
        var order   =  [];
        var i, name;

        for (i = 0; i < componentRows.length; i++) {
            name  =  componentRows[i].VentOpenerName;
            if (!name) continue;
            if (!counts[name]) { counts[name]  =  0; order.push(name); }
            counts[name]  +=  componentRows[i].CountEach;
        }
        if (order.length === 0) return '-';

        return order.map(function(n) { return counts[n] + ' x ' + n; }).join(', ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push the Roof Vent Rows for One Lantern
    // ------------------------------------------------------------
    // One row per vent the placement solve returns (contract placement v1.1 to
    // v1.5: this module reads Vents only and never re-derives a position). The
    // row names the side the solve used, so a remapped side reads true. The
    // sash glass is the vent's own Detail Library part and is listed with it,
    // never as a roof glazing unit (D11). The rain sensor and thermostat are one
    // each per lantern, from the one vent that carries them (D10).
    function VghLantern__QuantityTakeoff__PushRoofVentRows(rows, warnings, skeleton, barSet, lantern, quantity) {
        var Placement  =  window.VghLantern__Geometry__RoofVentPlacement;
        if (!Placement) {
            var opener  =  String(VghLantern__QuantityTakeoff__Read(lantern, BLOCK_VENTILATION, 'Lantern__Ventilation__Config__OpenerType', '') || '');
            if (opener === 'etr' || opener === 'manual') warnings.push('Roof vents not listed: the vent placement module is not loaded.');
            return;
        }
        if (!Placement.VghLantern__RoofVentPlacement__IsVentRequested(lantern)) return;

        var solve  =  Placement.VghLantern__RoofVentPlacement__Solve(lantern, skeleton, barSet);
        if (!solve || solve.Enabled !== true || !Array.isArray(solve.Vents) || solve.Vents.length === 0) {
            warnings.push(VghLantern__QuantityTakeoff__VentNotListedWarning(solve));
            return;
        }

        var rules        =  VghLantern__QuantityTakeoff__VentRules();
        var stamp        =  VghLantern__QuantityTakeoff__VentVersion(lantern, solve);
        var versionText  =  VghLantern__QuantityTakeoff__VersionText(stamp);
        var valeId       =  (stamp && stamp.ValeId) || (rules && rules.ValeId) || '';
        var sensorVent   =  null;
        var i, vent, params, opener, bays, widthMm, spec, side, row;

        for (i = 0; i < solve.Vents.length; i++) {
            vent     =  solve.Vents[i];
            params   =  vent.DetailParams || {};
            opener   =  String(params.OpenerType || solve.OpenerType || '');
            bays     =  Number(vent.Bays) || 0;
            // The vent's BUILT width (D26 final, agreed with VentPlacement 09-Dec-2026):
            // the bays the builder makes, the outer one stopped at the ridge block's face
            // (870 on the default lantern), never the width between the lantern's own
            // stations (StationWidthMm, 1000 there).
            widthMm  =  Math.round(Number(params.OverallVentWidthMm) || 0);
            side     =  String(vent.Side || '');
            side     =  side ? side.charAt(0).toUpperCase() + side.slice(1) : '';

            spec  =  VghLantern__QuantityTakeoff__OpenerName(opener) + ', ' + bays + (bays === 1 ? ' Bay' : ' Bays') +
                     ', ' + widthMm + ' mm' + (vent.IntoEaves ? ', Into Eaves' : '') + ', with Sash Glazing';

            // The printed name stays short (MANAGER, POST 18): the code is in its own
            // column and the stamp rides on the row's data, so only a detail that is
            // not Approved says so. The key keeps the whole stamp, so two versions
            // never merge in the project roll-up.
            VghLantern__QuantityTakeoff__PushComponent(rows,
                'roofVent__' + vent.Id + '__' + spec + '__' + versionText,
                'Roof Vent ' + vent.Id + (side ? ', ' + side : ''),
                valeId, 1, quantity,
                spec + VghLantern__QuantityTakeoff__UnapprovedText(stamp));

            row  =  rows[rows.length - 1];
            row.VentId                      =  vent.Id;
            row.VentSide                    =  vent.Side || '';
            row.VentOpenerName              =  VghLantern__QuantityTakeoff__OpenerName(opener);
            row.DetailLibraryValeId         =  valeId;
            row.DetailLibraryStatus         =  (stamp && stamp.Status) || '';
            row.DetailLibraryContentSha256  =  (stamp && stamp.ContentSha256) || '';

            if (!sensorVent && params.ShowSensorsAndControl === 'on') sensorVent  =  vent;
        }

        if (!sensorVent) return;

        // The codes come from the Detail Library through the vent rules, never
        // typed here; until the rules carry them the row has no code and says so.
        var refs  =  rules && rules.SensorAndControl;
        if (refs && refs.RainSensor && refs.RainSensor.ValeId && refs.Thermostat && refs.Thermostat.ValeId) {
            VghLantern__QuantityTakeoff__PushComponent(rows, 'roofVentRainSensor__' + refs.RainSensor.ValeId,
                'Roof Vent Rain Sensor', refs.RainSensor.ValeId, 1, quantity, String(refs.RainSensor.Name || ''));
            VghLantern__QuantityTakeoff__PushComponent(rows, 'roofVentThermostat__' + refs.Thermostat.ValeId,
                'Roof Vent Thermostat', refs.Thermostat.ValeId, 1, quantity, String(refs.Thermostat.Name || ''));
        } else {
            VghLantern__QuantityTakeoff__PushComponent(rows, 'roofVentSensorAndControl',
                'Roof Vent Rain Sensor & Thermostat', '', 1, quantity, 'Fitted with ' + sensorVent.Id);
            warnings.push('The roof vent rain sensor and thermostat are listed without codes: the Detail Library vent rules do not name them yet.');
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve a Component Id to Its Product Name
    // ------------------------------------------------------------
    // Label says what the component IS on the lantern ('Finial'); this says
    // WHICH one was specified ('Ball Finial'). The name is read from the
    // component index, which resolves it in priority order: the asset's own
    // Na__Asset__ValeSpec__ProductName once the Vale spec audit fills it in,
    // then a hand-authored metadata name, then a label derived from the file
    // naming standard. Nothing is fetched - the index is already resident.
    function VghLantern__QuantityTakeoff__ComponentName(componentId) {
        if (!componentId) return '';

        var ComponentLoader  =  window.VghLantern__AppData__ComponentIndexLoader;
        if (!ComponentLoader) return '';

        var entry  =  ComponentLoader.VghLantern__ComponentIndexLoader__GetEntry(componentId);
        return (entry && entry.Name) ? entry.Name : '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Takeoff Sections
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Build Linear Section Rows from Skeleton and Bar Set
    // ------------------------------------------------------------
    function VghLantern__QuantityTakeoff__BuildLinearRows(skeleton, barSet, lantern, quantity, warnings) {
        var Solver  =  window.VghLantern__Geometry__SkeletonSolver;
        var rows    =  [];

        function membersFor(roleKey) {
            return Solver.VghLantern__SkeletonSolver__MembersByRole(skeleton, roleKey) || [];
        }
        function totalFor(roleKey) {
            return Solver.VghLantern__SkeletonSolver__TotalLengthForRole(skeleton, roleKey);
        }
        function countFor(roleKey) {
            return membersFor(roleKey).length;
        }

        // THE RIDGE AND THE HIPS - one row per PART, not one row each. A Vale
        // ridge is a stack of up to six sections and a hip is four, every one of
        // them a separate item with its own material and its own length, and the
        // two generic rows this replaces quoted a single placeholder profile id
        // against the datum length for both.
        //
        // The lengths are the CUT lengths, not the datum lengths:
        //
        //   ridge beam   loses the block facet inset at each end, 67.5mm twice
        //   hip beam     loses the block facet inset at its head and the 18mm
        //                plumb cut inset at its foot
        //   hip core     gains the 42.5mm it runs past the eaves datum to the
        //                extrusion it welds to
        //
        // No long point correction is needed on either beam even though both ends
        // are plumb cut. The two cut planes on a member are PARALLEL - same
        // horizontal normal, one at each end - so the bottom arris is displaced by
        // the same distance along the member at both ends and the piece comes out
        // a parallelogram in elevation. Long point to long point equals datum to
        // datum less the two insets, which is not true of the glaze bar trim,
        // where only one end is plumb cut and the correction is real.
        VghLantern__QuantityTakeoff__PushRidgeAndHipRows(rows, lantern, skeleton, quantity,
            totalFor('ridge'), countFor('ridge'), membersFor('ridge'),
            totalFor('hip'),   countFor('hip'),   membersFor('hip'));

        // THE BASE FRAME SYSTEM - three continuous rings around the lantern,
        // read from the base frame system index so the names, product codes and
        // specification materials come from data rather than being restated:
        //   headBeam        46_1001  Sapele, 125 x 96, runs the outer envelope
        //   eavesExtrusion  46_1002  mill aluminium ring on the eaves datum
        //   leadFlashing    46_1003  patination oiled lead, over the envelope
        // The old generic 'frame' prism row this replaces carried no profile id
        // and upstand-derived section sizes.
        var base  =  skeleton.Base || {};
        var meta  =  skeleton.Meta || {};

        var outerPerimeterMm  =  Number(base.OuterPerimeterMm) || 0;
        var datumPerimeterMm  =  ((Number(meta.EavesHalfWidthMm) || 0) + (Number(meta.EavesHalfDepthMm) || 0)) * 4;

        var BaseFrameLoader  =  window.VghLantern__AppData__BaseFrameSystemLoader;
        var basePartList     =  BaseFrameLoader ? (BaseFrameLoader.VghLantern__BaseFrameSystemLoader__DescribeParts() || []) : [];
        var basePartRuns     =  { headBeam: outerPerimeterMm, eavesExtrusion: datumPerimeterMm, leadFlashing: outerPerimeterMm };
        var basePartIndex, basePart, basePartRun;

        for (basePartIndex = 0; basePartIndex < basePartList.length; basePartIndex++) {
            basePart     =  basePartList[basePartIndex];
            basePartRun  =  Number(basePartRuns[basePart.PartKey]) || 0;

            VghLantern__QuantityTakeoff__PushLinear(rows, 'baseFrame__' + basePart.PartKey, basePart.PartName,
                basePart.AssetId, basePartRun, 4, quantity, {
                    SectionWidthMm  : Math.abs((Number(basePart.SectionMaxXMm) || 0) - (Number(basePart.SectionMinXMm) || 0)),
                    SectionHeightMm : Math.abs((Number(basePart.SectionMaxYMm) || 0) - (Number(basePart.SectionMinYMm) || 0)),
                    ElementType     : basePart.ElementType,
                    SpecMaterial    : basePart.SpecMaterial
                });
        }

        // Before the system index has loaded the base frame rows would vanish
        // entirely, so a single fallback row keeps the timber visible using the
        // solver's own head beam numbers.
        if (basePartList.length === 0) {
            VghLantern__QuantityTakeoff__PushLinear(rows, 'baseFrame__headBeam', 'Head Beam',
                '46_1001', outerPerimeterMm, 4, quantity, {
                    SectionWidthMm  : Number(meta.HeadBeamWidthMm)  || 0,
                    SectionHeightMm : Number(meta.HeadBeamHeightMm) || 0,
                    ElementType     : 'Structural',
                    SpecMaterial    : 'Sapele Hardwood'
                });
        }

        // Interior joinery - continuous rings on the eaves datum perimeter,
        // read from the interior joinery system index.
        var InteriorJoineryLoader  =  window.VghLantern__AppData__InteriorJoinerySystemLoader;
        var joineryPartList        =  InteriorJoineryLoader
            ? (InteriorJoineryLoader.VghLantern__InteriorJoinerySystemLoader__DescribeParts(lantern) || [])
            : [];
        var joineryPartIndex, joineryPart;

        for (joineryPartIndex = 0; joineryPartIndex < joineryPartList.length; joineryPartIndex++) {
            joineryPart  =  joineryPartList[joineryPartIndex];

            VghLantern__QuantityTakeoff__PushLinear(rows, 'interiorJoinery__' + joineryPart.PartKey, joineryPart.PartName,
                joineryPart.AssetId, datumPerimeterMm, 4, quantity, {
                    SectionWidthMm  : Math.abs((Number(joineryPart.SectionMaxXMm) || 0) - (Number(joineryPart.SectionMinXMm) || 0)),
                    SectionHeightMm : Math.abs((Number(joineryPart.SectionMaxYMm) || 0) - (Number(joineryPart.SectionMinYMm) || 0)),
                    ElementType     : joineryPart.ElementType,
                    SpecMaterial    : joineryPart.SpecMaterial
                });
        }

        // Site-built hollow box sized by height and thickness - not a swept
        // Vale section, so there is no profile id to quote on the row.
        VghLantern__QuantityTakeoff__PushLinear(rows, 'buildersUpstand', 'Builders Upstand',
            '',
            (Number(base.UpstandHeightMm) > 0 ? outerPerimeterMm : 0), 4, quantity);

        // A glaze bar is three parts, so it is three rows - and the three parts
        // no longer share one length. At the eaves end of every glazing bar the
        // core extends 42.5mm along the pitch past the eaves datum, the cap
        // extends 170mm, and the trim stops short of the datum at a vertical
        // plumb cut whose reported length is to the LONG POINT (the bottom
        // arris - the ordering length of the sawn piece). The adjustments come
        // from VghLantern__Geometry__BaseFrameAssembly, the same maths the 3D
        // solids are cut with, so a length here is the length of a solid that
        // exists in the model. Transoms never touch the eaves and pass through
        // unadjusted.
        //
        // The parts are read from the glaze bar system rather than named here, so
        // a change of trim depth reaches the takeoff without an edit and the
        // section areas quoted are the ones actually extruded.
        if (barSet && barSet.Meta) {
            var barParts  =  VghLantern__QuantityTakeoff__GlazeBarParts(lantern);
            var allBars   =  Array.isArray(barSet.Bars) ? barSet.Bars : [];
            var partIndex, barPart, adjusted;

            var barMembers      =  allBars.filter(function(bar) { return bar && bar.Role !== 'transom'; });
            var transomMembers  =  allBars.filter(function(bar) { return bar && bar.Role === 'transom'; });

            for (partIndex = 0; partIndex < barParts.length; partIndex++) {
                barPart   =  barParts[partIndex];

                // A bar beside or under a roof vent may carry its own trim
                // (Bar.TrimProfileId, placement contract v1.4): those bars get a
                // trim row and cuts of their own, with that trim's name, area
                // and depth (the plumb cut follows the depth). Every other bar
                // takes the lantern's trim, as before.
                var split  =  (barPart.PartKey === PART_TRIM)
                    ? VghLantern__QuantityTakeoff__SplitTrimOverrides(barPart, barMembers, warnings)
                    : { Members : barMembers, Groups : [] };

                adjusted  =  VghLantern__QuantityTakeoff__AdjustedBarMembers(
                    barPart.PartKey, split.Members, meta.EavesLevelMm, barPart.DepthMm);

                VghLantern__QuantityTakeoff__PushLinear(rows, 'glazeBar__' + barPart.PartKey, barPart.PartName,
                    barPart.AssetId, adjusted.TotalMm, split.Members.length, quantity,
                    { SectionAreaSqMm : barPart.SectionAreaSqMm, ElementType : barPart.ElementType,
                      SpecMaterial : barPart.SpecMaterial, MemberList : adjusted.Members });

                for (var groupIndex = 0; groupIndex < split.Groups.length; groupIndex++) {
                    var group          =  split.Groups[groupIndex];
                    var groupAdjusted  =  VghLantern__QuantityTakeoff__AdjustedBarMembers(
                        barPart.PartKey, group.Members, meta.EavesLevelMm, group.Part.DepthMm);

                    VghLantern__QuantityTakeoff__PushLinear(rows, 'glazeBar__' + barPart.PartKey + '__' + group.Part.AssetId,
                        group.Part.PartName, group.Part.AssetId, groupAdjusted.TotalMm, group.Members.length, quantity,
                        { SectionAreaSqMm : group.Part.SectionAreaSqMm, ElementType : group.Part.ElementType,
                          SpecMaterial : group.Part.SpecMaterial, MemberList : groupAdjusted.Members });
                }

                VghLantern__QuantityTakeoff__PushLinear(rows, 'transom__' + barPart.PartKey, barPart.PartName + ' - Transom',
                    barPart.AssetId, barSet.Meta.TotalTransomLengthMm, transomMembers.length, quantity,
                    { SectionAreaSqMm : barPart.SectionAreaSqMm, ElementType : barPart.ElementType,
                      SpecMaterial : barPart.SpecMaterial, MemberList : transomMembers });
            }
        }

        var crestingEnabled  =  VghLantern__QuantityTakeoff__Read(lantern, BLOCK_RIDGE_HIPS, 'Lantern__RidgeAndHips__Config__CrestingEnabled', false) === true;
        if (crestingEnabled) {
            VghLantern__QuantityTakeoff__PushLinear(rows, 'cresting', 'Ridge Cresting',
                VghLantern__QuantityTakeoff__Read(lantern, BLOCK_RIDGE_HIPS, 'Lantern__RidgeAndHips__Config__CrestingComponentId', ''),
                totalFor('ridge'), countFor('ridge'), quantity);
        }

        return rows;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Flatten Every Section's Cut Types Into One Cutting List
    // ------------------------------------------------------------
    // One row per section per distinct cut length, in section order and longest
    // cut first within each section. This is the table a workshop sets a saw
    // from, so it deliberately leads with the cut length and the number off
    // rather than with a run total, which is a purchasing figure and not a
    // cutting one.
    //
    // Sections whose members are not individually known contribute nothing: the
    // builders upstand and the base frame are continuous perimeter runs mitred on
    // site, and inventing four equal "cuts" for them would read as instruction.
    function VghLantern__QuantityTakeoff__BuildCuttingListRows(linearRows) {
        var rows  =  [];
        var i, j, section, cut;

        for (i = 0; i < linearRows.length; i++) {
            section  =  linearRows[i];
            if (!Array.isArray(section.CutTypes) || section.CutTypes.length === 0) continue;

            for (j = 0; j < section.CutTypes.length; j++) {
                cut  =  section.CutTypes[j];

                rows.push({
                    Key           : section.Key + '__' + cut.TypeRef,
                    SectionKey    : section.Key,
                    Label         : section.Label,
                    ProfileId     : section.ProfileId,
                    TypeRef       : cut.TypeRef,
                    CutLengthMm   : cut.LengthMm,
                    CountEach     : cut.CountEach,
                    CountTotal    : cut.CountTotal,
                    LengthMEach   : cut.LengthMEach,
                    LengthMTotal  : cut.LengthMTotal,
                    ElementType   : section.ElementType  || '',
                    SpecMaterial  : section.SpecMaterial || ''
                });
            }
        }
        return rows;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build Glazing Area Rows from Solved Faces
    // ------------------------------------------------------------
    // Reported gross to the glazing line, because the bar count and therefore the
    // net pane area changes constantly during design; the gross slope area is the
    // stable figure the glazing supplier quotes against.
    function VghLantern__QuantityTakeoff__BuildAreaRows(skeleton, quantity) {
        var rows       =  [];
        var longArea   =  0;
        var endArea    =  0;
        var i, face;

        for (i = 0; i < skeleton.Faces.length; i++) {
            face  =  skeleton.Faces[i];
            if (face.SlopeKey === 'short-' || face.SlopeKey === 'short+') {
                longArea  +=  face.AreaSqMm;
            } else {
                endArea   +=  face.AreaSqMm;
            }
        }

        VghLantern__QuantityTakeoff__PushArea(rows, 'glazingLongSlopes', 'Glazing - Long Slopes', longArea, quantity);
        VghLantern__QuantityTakeoff__PushArea(rows, 'glazingHipEnds',    'Glazing - Hip Ends',    endArea,  quantity);
        VghLantern__QuantityTakeoff__PushArea(rows, 'glazingTotal',      'Glazing - Total Gross', longArea + endArea, quantity);

        return rows;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build Discrete Component Rows
    // ------------------------------------------------------------
    function VghLantern__QuantityTakeoff__BuildComponentRows(skeleton, barSet, lantern, quantity, warnings) {
        var rows  =  [];

        var finialsEnabled  =  VghLantern__QuantityTakeoff__Read(lantern, BLOCK_FINIALS, 'Lantern__Finials__Config__Enabled', false) === true;
        if (finialsEnabled) {
            var anchorCount  =  (skeleton.FinialAnchors || []).length;

            VghLantern__QuantityTakeoff__PushComponent(rows, 'finial', 'Finial',
                VghLantern__QuantityTakeoff__Read(lantern, BLOCK_FINIALS, 'Lantern__Finials__Config__FinialComponentId', ''),
                anchorCount, quantity);
        }

        // ROOF VENTS | One row per placed vent, from the placement solve
        // (v0.10.18; v0.10.14 listed one vent per lantern from the stored
        // choice). The key carries the vent id, its spec and its Detail Library
        // version, so a project's works order keeps unlike vents apart.
        VghLantern__QuantityTakeoff__PushRoofVentRows(rows, warnings, skeleton, barSet, lantern, quantity);

        // One 12mm plywood hip end cap board per hip corner, closing the open
        // contoured hip assembly profile directly behind the sealed lead envelope.
        var HipGeometry  =  window.VghLantern__Geometry__HipAssembly;
        if (HipGeometry && typeof HipGeometry.VghLantern__HipAssembly__CornerClosureConfig === 'function') {
            var closureCfg  =  HipGeometry.VghLantern__HipAssembly__CornerClosureConfig();
            var hips        =  HipGeometry.VghLantern__HipAssembly__HipMembers(skeleton);
            if (closureCfg && closureCfg.Enabled && hips.length > 0) {
                var capSpec  =  closureCfg.EndCapBoardSpec || {};
                VghLantern__QuantityTakeoff__PushComponent(rows, 'hipEndCapBoard',
                    capSpec.PartName    || 'Hip End Cap Board (12mm Plywood)',
                    capSpec.ProductCode || '48_2111',
                    hips.length, quantity);
            }
        }

        // HIP APEX LEAD COWL | Dressed 2mm lead weathering cowl at each hip apex
        // (two on a hipped ridge, one on a pyramid).
        var CowlGeometry  =  window.VghLantern__Geometry__HipApexCowl;
        if (CowlGeometry && typeof CowlGeometry.VghLantern__HipApexCowl__Placements === 'function') {
            var cowlCfg         =  CowlGeometry.VghLantern__HipApexCowl__Config();
            var cowlPlacements  =  CowlGeometry.VghLantern__HipApexCowl__Placements(skeleton, lantern);
            if (cowlCfg && cowlCfg.Enabled && cowlPlacements.length > 0) {
                var cowlSpec  =  cowlCfg.Spec || {};
                VghLantern__QuantityTakeoff__PushComponent(rows, 'hipApexCowl',
                    cowlSpec.PartName    || 'Hip Apex Lead Cowl',
                    cowlSpec.ProductCode || '48_2131',
                    cowlPlacements.length, quantity);
            }
        }

        return rows;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Takeoff Entry Points
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Takeoff for One Lantern
    // ------------------------------------------------------------
    function VghLantern__QuantityTakeoff__BuildForLantern(skeleton, barSet, lantern) {
        if (!skeleton || !skeleton.Meta || !lantern) return null;

        var warnings  =  [];
        var quantity  =  Math.max(1, Number(VghLantern__QuantityTakeoff__Read(lantern, BLOCK_IDENTITY, 'Lantern__Identity__Config__Quantity', 1)) || 1);

        if (!skeleton.Meta.IsValid) {
            warnings.push('Geometry is invalid - quantities are indicative only.');
        }

        var linearRows     =  VghLantern__QuantityTakeoff__BuildLinearRows(skeleton, barSet, lantern, quantity, warnings);
        var areaRows       =  VghLantern__QuantityTakeoff__BuildAreaRows(skeleton, quantity);
        var componentRows  =  VghLantern__QuantityTakeoff__BuildComponentRows(skeleton, barSet, lantern, quantity, warnings);

        var linearMEach       =  0;
        var componentTotal    =  0;
        var glazingSqMEach    =  0;
        var i;

        for (i = 0; i < linearRows.length; i++)    linearMEach     +=  linearRows[i].LengthMEach;
        for (i = 0; i < componentRows.length; i++) componentTotal  +=  componentRows[i].CountTotal;
        for (i = 0; i < areaRows.length; i++) {
            if (areaRows[i].Key === 'glazingTotal') glazingSqMEach  =  areaRows[i].AreaSqMEach;
        }

        return {
            Meta : {
                LanternId                   : VghLantern__QuantityTakeoff__Read(lantern, BLOCK_IDENTITY, 'Lantern__Identity__Config__Id', ''),
                LanternTitle                : VghLantern__QuantityTakeoff__Read(lantern, BLOCK_IDENTITY, 'Lantern__Identity__Config__Title', ''),
                Quantity                    : quantity,
                RoofForm                    : VghLantern__QuantityTakeoff__Read(lantern, BLOCK_FORM, 'Lantern__Form__Config__RoofForm', ''),
                WidthMm                     : VghLantern__QuantityTakeoff__Read(lantern, BLOCK_DIMENSIONS, 'Lantern__Dimensions__Config__WidthMm', 0),
                DepthMm                     : VghLantern__QuantityTakeoff__Read(lantern, BLOCK_DIMENSIONS, 'Lantern__Dimensions__Config__DepthMm', 0),
                PitchDegrees                : VghLantern__QuantityTakeoff__Round(skeleton.Meta.PitchDegrees, 1),
                IsDerivedFromValidGeometry  : skeleton.Meta.IsValid === true,
                RoofVentsText               : VghLantern__QuantityTakeoff__RoofVentsText(componentRows)
            },
            Linear      : linearRows,
            CuttingList : VghLantern__QuantityTakeoff__BuildCuttingListRows(linearRows),
            Areas       : areaRows,
            Components  : componentRows,
            Totals : {
                LinearMEach          : VghLantern__QuantityTakeoff__Round(linearMEach, LINEAR_DP),
                LinearMTotal         : VghLantern__QuantityTakeoff__Round(linearMEach * quantity, LINEAR_DP),
                GlazingAreaSqMEach   : glazingSqMEach,
                GlazingAreaSqMTotal  : VghLantern__QuantityTakeoff__Round(glazingSqMEach * quantity, AREA_DP),
                ComponentCountTotal  : componentTotal
            },
            Warnings : warnings
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Aggregate Several Lantern Takeoffs into a Project Summary
    // ------------------------------------------------------------
    // Used by the specification document when a project contains more than one
    // lantern. Rows are merged on Key + ProfileId so a shared section appears
    // once with a combined length.
    function VghLantern__QuantityTakeoff__AggregateProject(takeoffList) {
        var linearMap     =  {};
        var cutMap        =  {};
        var componentMap  =  {};
        var totalLinearM  =  0;
        var totalGlazing  =  0;
        var totalCount    =  0;
        var i, j, row, mapKey;

        for (i = 0; i < takeoffList.length; i++) {
            if (!takeoffList[i]) continue;

            for (j = 0; j < takeoffList[i].Linear.length; j++) {
                row     =  takeoffList[i].Linear[j];
                mapKey  =  row.Key + '::' + row.ProfileId;
                if (!linearMap[mapKey]) {
                    linearMap[mapKey]  =  {
                        Key          : row.Key,
                        Label        : row.Label,
                        ProfileId    : row.ProfileId,
                        ElementType  : row.ElementType,
                        SpecMaterial : row.SpecMaterial,
                        LengthMTotal : 0
                    };
                }
                linearMap[mapKey].LengthMTotal  +=  row.LengthMTotal;
            }

            // Cuts merge on section AND length, never on the type reference. Two
            // lanterns of different sizes both have a longest common rafter called
            // T01 and they are not the same cut, so merging on the label would
            // silently add unlike pieces together. The merged list is renumbered
            // afterwards so the project sheet reads T01 down again.
            for (j = 0; j < (takeoffList[i].CuttingList || []).length; j++) {
                row     =  takeoffList[i].CuttingList[j];
                mapKey  =  row.SectionKey + '::' + row.ProfileId + '::' + row.CutLengthMm;
                if (!cutMap[mapKey]) {
                    cutMap[mapKey]  =  {
                        SectionKey    : row.SectionKey,
                        Label         : row.Label,
                        ProfileId     : row.ProfileId,
                        CutLengthMm   : row.CutLengthMm,
                        CountTotal    : 0,
                        LengthMTotal  : 0,
                        ElementType   : row.ElementType,
                        SpecMaterial  : row.SpecMaterial
                    };
                }
                cutMap[mapKey].CountTotal    +=  row.CountTotal;
                cutMap[mapKey].LengthMTotal  +=  row.LengthMTotal;
            }

            for (j = 0; j < takeoffList[i].Components.length; j++) {
                row     =  takeoffList[i].Components[j];
                mapKey  =  row.Key + '::' + row.ComponentId;
                if (!componentMap[mapKey]) {
                    componentMap[mapKey]  =  {
                        Key           : row.Key,
                        Label         : row.Label,
                        ComponentId   : row.ComponentId,
                        ComponentName : row.ComponentName,
                        CountTotal    : 0
                    };
                }
                componentMap[mapKey].CountTotal  +=  row.CountTotal;
            }

            totalLinearM  +=  takeoffList[i].Totals.LinearMTotal;
            totalGlazing  +=  takeoffList[i].Totals.GlazingAreaSqMTotal;
            totalCount    +=  takeoffList[i].Totals.ComponentCountTotal;
        }

        function flatten(sourceMap, roundDp, roundField) {
            var out  =  [];
            var key;
            for (key in sourceMap) {
                if (!Object.prototype.hasOwnProperty.call(sourceMap, key)) continue;
                if (roundField) sourceMap[key][roundField]  =  VghLantern__QuantityTakeoff__Round(sourceMap[key][roundField], roundDp);
                out.push(sourceMap[key]);
            }
            return out;
        }

        // Renumber the merged cuts: grouped by section in the order the sections
        // were first met, longest cut first inside each, so the project sheet
        // reads T01 down exactly as a single-lantern sheet does.
        var sectionOrder  =  [];
        var mergedCuts    =  flatten(cutMap, LINEAR_DP, 'LengthMTotal');

        for (i = 0; i < mergedCuts.length; i++) {
            if (sectionOrder.indexOf(mergedCuts[i].SectionKey) === -1) sectionOrder.push(mergedCuts[i].SectionKey);
        }
        mergedCuts.sort(function(a, b) {
            var bySection  =  sectionOrder.indexOf(a.SectionKey) - sectionOrder.indexOf(b.SectionKey);
            return bySection !== 0 ? bySection : (b.CutLengthMm - a.CutLengthMm);
        });

        var runningSection  =  '';
        var runningIndex    =  0;
        for (i = 0; i < mergedCuts.length; i++) {
            if (mergedCuts[i].SectionKey !== runningSection) {
                runningSection  =  mergedCuts[i].SectionKey;
                runningIndex    =  0;
            }
            runningIndex++;
            mergedCuts[i].TypeRef  =  'T' + String(runningIndex).padStart(2, '0');
            mergedCuts[i].Key      =  mergedCuts[i].SectionKey + '__' + mergedCuts[i].TypeRef;
        }

        return {
            Linear      : flatten(linearMap, LINEAR_DP, 'LengthMTotal'),
            CuttingList : mergedCuts,
            Components  : flatten(componentMap, 0, null),
            Totals : {
                LinearMTotal         : VghLantern__QuantityTakeoff__Round(totalLinearM, LINEAR_DP),
                GlazingAreaSqMTotal  : VghLantern__QuantityTakeoff__Round(totalGlazing, AREA_DP),
                ComponentCountTotal  : totalCount
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__QuantityTakeoff__BuildForLantern    : VghLantern__QuantityTakeoff__BuildForLantern,
        VghLantern__QuantityTakeoff__AggregateProject   : VghLantern__QuantityTakeoff__AggregateProject
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Geometry__QuantityTakeoff  =  VghLantern__Geometry__QuantityTakeoff;
