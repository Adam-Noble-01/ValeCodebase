/* =============================================================================
   VGHLANTERN - PROJECT SCHEMA VALIDATOR
   =============================================================================

   FILE       : VghLantern__AppUtils__ProjectSchemaValidator__.js
   NAMESPACE  : VghLantern
   MODULE     : AppUtils - ProjectSchemaValidator
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Normalise loaded project JSON into a stable VghLantern schema
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - Normalises project metadata / global settings keys and supplies defaults.
   - Normalises the drawing layout block so a reopened project comes back on the
     sheet size, orientation, scale, grid split and 3D viewpoint it was left on.
   - Normalises every lantern block to the current Lantern Editor expectations.
   - Canonicalises roof form strings.
   - Migrates lanterns saved under the retired ridge rise drive onto the pitch
     angle that reproduces their height, then strips the two retired fields.
   - Strips the retired glazing bar division mode and bar count fields, leaving
     target spacing as the only bar set-out driver.
   - Normalises the plan size basis (20-Oct-2026): the chosen basis (SizeBasis)
     and the eaves datum and internal upstand sizes, brought into step with the
     exterior by VghLantern__Geometry__PlanSizeBasis.
     A design saved before them gains them worked out from its exterior, so it
     loads exactly the size it was.
   - Repairs missing objects so UI hydration never falls back to placeholders.
   - Returns a result payload with ProjectData, DidMutate and Notes.
   - IMPORTANT: single source of truth for project schema compatibility.
   - IMPORTANT: intended call paths are ProjectFileManager create/load/save/sync.

   - ALL dimensional values in the project file are millimetres. No exceptions.
     Conversion to SVG or Three.js space happens only in AppUtils__UnitConverter.

   ============================================================================= */

// =============================================================================
// REGION | Project Schema Validator Module
// =============================================================================

const VghLantern__AppUtils__ProjectSchemaValidator = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants - Canonical Value Sets and Defaults
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Canonical Roof Form Labels
    // ------------------------------------------------------------
    const SCHEMA__ROOF_FORM_HIPPED_RIDGE  =  'Hipped Ridge';                 // <-- Four slopes meeting a central ridge
    const SCHEMA__ROOF_FORM_PYRAMID       =  'Pyramid';                      // <-- Four hips converging on a single apex
    const SCHEMA__ROOF_FORM_GABLE         =  'Gable';                        // <-- Two slopes, vertical gable ends
    const SCHEMA__ROOF_FORM_MONO_PITCH    =  'Mono Pitch';                   // <-- Single slope
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Retired Glazing Bar Division Fields
    // ------------------------------------------------------------
    // Bar division used to be drivable either by an explicit bar count along the
    // long eaves or by a target spacing, selected by a division mode. Target
    // spacing is now the only driver, so both fields are stripped on load. The
    // count was never authoritative once a project was saved in spacing mode, so
    // there is nothing to migrate - the stored target spacing already describes
    // the set-out.
    // BarProfileId joined them when the single monolithic bar section was retired
    // in favour of the three part Vale glaze bar. There is nothing to migrate: the
    // profile it named described a representative 50 mm section that was never a
    // real Vale bar, and the composite that replaced it is not user-selectable.
    const SCHEMA__RETIRED_GLAZING_FIELDS  =  [
        'Lantern__GlazingBars__Config__DivisionMode',
        'Lantern__GlazingBars__Config__BarCountLongSlope',
        'Lantern__GlazingBars__Config__BarProfileId'
    ];


    // MODULE CONSTANTS | Glaze Bar Trim Default and Renumber Aliases
    // ------------------------------------------------------------
    // The 45 mm trim, matching the DefaultOptionId in the glaze bar system index.
    // Named here so a project saved before trims existed loads with the depth a
    // new lantern would be given rather than with no trim at all.
    const SCHEMA__DEFAULT_TRIM_OPTION_ID  =  '45_2031';

    // THE RENUMBER OF 21-AUG-2026. The glaze bar profiles moved from the x_1xxx
    // block to the x_2xxx block when the profile library was separated from the
    // component library, and the trim option id is a product code, so it moved
    // with them. Twenty four saved lanterns hold the old value.
    //
    // Remapped rather than defaulted, which matters: defaulting would quietly put
    // every 70mm and 90mm trim in the estate back to 45mm, and nobody would see it
    // until a cutting list came out wrong.
    const SCHEMA__TRIM_OPTION_ID_ALIASES  =  {
        '45_1031' : '45_2031',
        '45_1032' : '45_2032',
        '45_1033' : '45_2033'
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Glaze Bar Finish Defaults
    // ------------------------------------------------------------
    // Match the IsDefault entries in the CapFinishes and JoineryFinishes palettes
    // in Na__PbrMaterials__Config.json. A project saved before the bar carried its
    // own finishes has neither field, and these are written in on load.
    //
    // The trim default is a PAINT rather than bare timber. That is deliberate: it
    // is the finish most jobs are actually specified in. Natural Douglas Fir was
    // retired from the joinery palette; saved jobs that still hold that name are
    // remapped onto this default on load.
    // Cap finish follows Exterior Finish (FrameFinish). Legacy CapFinishes names
    // are remapped onto the Finishes palette names so CapFinish and FrameFinish
    // share one vocabulary.
    const SCHEMA__DEFAULT_CAP_FINISH      =  'Anthracite Grey';
    const SCHEMA__DEFAULT_TRIM_FINISH     =  'Farrow and Ball Ammonite';
    const SCHEMA__DEFAULT_CORNICE_ID      =  '49_1001';
    const SCHEMA__RETIRED_JOINERY_FINISH  =  'Natural Douglas Fir';
    const SCHEMA__CAP_FINISH_ALIASES      =  {
        'Powder Coated Aluminium' : 'Anthracite Grey',
        'White'                   : 'White Painted'
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Frame Finish Default
    // ------------------------------------------------------------
    // Matches DefaultFinishName and the IsDefault entry in the Finishes palette
    // in Na__PbrMaterials__Config.json. This is more than the frame's colour:
    // library components - finials, bases, cresting, vents - are supplied coated
    // to match the frame, so a lantern defaulted to an empty finish rendered its
    // finials in the neutral fallback grey rather than the anthracite a real
    // Vale lantern arrives in.
    const SCHEMA__DEFAULT_FRAME_FINISH    =  'Anthracite Grey';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Retired Finish Fields
    // ------------------------------------------------------------
    // FrameColourRef was a free-standing dropdown of RAL and BS references sitting
    // beside the frame finish, which meant a lantern could be saved claiming a
    // finish and a colour reference that contradicted each other. Every palette
    // entry already carries its own RalReference, so the field was asking the user
    // to restate something the chosen finish had already answered. It is stripped
    // on load with nothing to migrate: the finish name it sat next to is
    // authoritative and always was.
    const SCHEMA__RETIRED_FINISH_FIELDS   =  [
        'Lantern__FinishAndGlazing__Config__FrameColourRef'
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Retired Builders Upstand and Base Fields
    // ------------------------------------------------------------
    // The eaves section is gone. The eaves ring is the line where the roof plane
    // meets the upstand rather than a part in its own right - the metal along it
    // belongs to the upstand and the frame beneath - so it is no longer swept,
    // scheduled or offered as a choice. Nothing to migrate: the field named a
    // profile that was never authored, and every project on disk stores it empty.
    //
    // UpstandProfileId is the same story for the builders upstand itself. The
    // upstand is a site-built hollow box sized by height and thickness, not a
    // swept Vale section - MeshBuilder__BuildersUpstandBox owns it as a solid
    // prism. No buildersUpstand profile was ever authored, the dropdown always
    // showed "- none selected -", and every project stores the field empty.
    const SCHEMA__RETIRED_UPSTAND_FIELDS  =  [
        'Lantern__BuildersUpstandAndBase__Config__EavesProfileId',
        'Lantern__BuildersUpstandAndBase__Config__UpstandProfileId'
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Retired Finials Fields
    // ------------------------------------------------------------
    // FinialBaseComponentId named a moulded collar sitting between the ridge and
    // the finial. That collar is now the octagonal ridge block RidgeAssembly
    // builds at every ridge end and pyramid apex, sized off the beam depth for
    // the pitch, so choosing one as a loose component would place a second base
    // inside the first. The one asset that filled the role is retired with it.
    //
    // PlaceAtRidgeEnds was a toggle that only ever said yes. It defaulted true,
    // every project on disk stores it true, and Fit Finials already answers the
    // same question one row above it. A ridged roof now takes a finial at each
    // end whenever finials are fitted. PlaceAtApex stays: it defaults FALSE, so
    // it is the only thing that puts a finial on a pyramid.
    const SCHEMA__RETIRED_FINIAL_FIELDS   =  [
        'Lantern__Finials__Config__FinialBaseComponentId',
        'Lantern__Finials__Config__PlaceAtRidgeEnds'
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Retired Roof Pitch Fields
    // ------------------------------------------------------------
    // Roof height used to be drivable either by pitch angle or by a stored ridge
    // rise, selected by a drive mode. Pitch is now the only driver, so both
    // fields are stripped on load. They are named here rather than inline so the
    // migration reads as a list of what went, not as two magic strings.
    const SCHEMA__RETIRED_PITCH_FIELDS    =  [
        'Lantern__RoofPitch__Config__DriveMode',
        'Lantern__RoofPitch__Config__RidgeRiseMm'
    ];
    const SCHEMA__LEGACY_RISE_DRIVE_MODE  =  'rise';                         // <-- Value that meant "rise is authoritative"
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Default Lantern Dimensions
    // ------------------------------------------------------------
    const SCHEMA__DEFAULT_WIDTH_MM        =  2400;                           // <-- Default lantern width  (long axis)
    const SCHEMA__DEFAULT_DEPTH_MM        =  1400;                           // <-- Default lantern depth  (short axis)
    const SCHEMA__DEFAULT_PITCH_DEGREES   =  25;                             // <-- Default roof pitch
    const SCHEMA__DEFAULT_EAVES_PROJ_MM   =  50;                             // <-- Default eaves projection past builders upstand
    const SCHEMA__DEFAULT_BAR_SPACING_MM  =  500;                            // <-- Default target glazing bar spacing
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Base Assembly Defaults and Bounds
    // ------------------------------------------------------------
    // Width and depth are measured to the OUTER face of the builders upstand, so the builders upstand
    // thickness only ever eats into the reveal, never into the stated size.
    // Bounds mirror VghLantern__Validation__Config and the editor ControlBounds;
    // all three must move together.
    const SCHEMA__DEFAULT_UPSTAND_HEIGHT_MM     =  150;                         // <-- Standard builders upstand height (site-built)
    const SCHEMA__MIN_UPSTAND_HEIGHT_MM         =  100;
    const SCHEMA__MAX_UPSTAND_HEIGHT_MM         =  400;

    const SCHEMA__DEFAULT_UPSTAND_THICKNESS_MM  =  110;                         // <-- Standard studwork upstand wall thickness
    const SCHEMA__MIN_UPSTAND_THICKNESS_MM      =  90;
    const SCHEMA__MAX_UPSTAND_THICKNESS_MM      =  150;

    const SCHEMA__DEFAULT_FRAME_HEIGHT_MM    =  50;                          // <-- Base frame sitting on the builders upstand
    const SCHEMA__MIN_FRAME_HEIGHT_MM        =  30;
    const SCHEMA__MAX_FRAME_HEIGHT_MM        =  100;
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Roof Vent (v0.10.14)
    // ------------------------------------------------------------
    // One choice, OpenerType: 'none', or the Detail Library's own 'etr' and
    // 'manual'. VentBays is the Detail Library's too: the glazing bays the vent
    // spans, 1 to 3, the double vent the standard. Old designs are carried
    // across, never defaulted: a design with vents switched off is No Vent,
    // and the old dropdown words keep what they meant (Thermostatic Actuator
    // was an ETR with its sensor and thermostat, Electric Actuator one
    // without). Vents switched on with no opener ever chosen stay unchosen ('')
    // until someone picks a card.
    const SCHEMA__VENT_OPENER_NONE          =  'none';
    const SCHEMA__VENT_OPENERS              =  ['none', 'etr', 'manual'];
    const SCHEMA__DEFAULT_VENT_BAYS         =  2;                            // <-- Detail Library 44_3001 default: the 900 mm double vent
    const SCHEMA__MIN_VENT_BAYS             =  1;
    const SCHEMA__MAX_VENT_BAYS             =  3;
    const SCHEMA__DEFAULT_VENT_RAIN_SENSOR  =  'on';                         // <-- ETR rain sensor and Vale 100-T thermostat fitted

    // v0.10.16, the roof vents built in from the Detail Library. VentsPerSide
    // is 1 (the default: Adam, 08-Dec-2026, "default is a single vent each
    // side of the roof") or 2 on a very large lantern. VentSides is Both, or
    // one long slope: front / back when the ridge runs Left to Right, left /
    // right when a deep lantern turns it (the placement solve remaps a side
    // the shape does not have; the stored word is kept). Old designs never
    // stated either, so they take the defaults. DetailLibraryVersion is the
    // Detail Library version the vents were built from (R16): written by the
    // app, never defaulted, kept as stored when it is well formed and dropped
    // only when it is not an object.
    const SCHEMA__DEFAULT_VENTS_PER_SIDE    =  1;
    const SCHEMA__MIN_VENTS_PER_SIDE        =  1;
    const SCHEMA__MAX_VENTS_PER_SIDE        =  2;
    const SCHEMA__DEFAULT_VENT_SIDES        =  'both';
    const SCHEMA__VENT_SIDES                =  ['both', 'front', 'back', 'left', 'right'];
    const SCHEMA__VENT_DL_VERSION_FIELDS    =  ['ValeId', 'ContentSha256', 'ApprovedOn', 'Status', 'FetchedOn'];
    const SCHEMA__LEGACY_VENT_OPERATIONS    =  {
        'manual'                : { OpenerType : 'manual', RainSensorAndThermostat : '' },
        'etr'                   : { OpenerType : 'etr',    RainSensorAndThermostat : '' },
        'Manual Winder'         : { OpenerType : 'manual', RainSensorAndThermostat : '' },
        'Electric Actuator'     : { OpenerType : 'etr',    RainSensorAndThermostat : 'off' },
        'Thermostatic Actuator' : { OpenerType : 'etr',    RainSensorAndThermostat : 'on' }
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Retired Ventilation Fields (v0.10.14)
    // ------------------------------------------------------------
    // The Opening Vents tick box (Enabled), the Vent Type dropdown
    // (VentComponentId: no vent component was ever in the library), the Number
    // of Vents slider (VentCount) and the old opener word (OperationType). What
    // they said is carried into OpenerType first, then they are stripped.
    const SCHEMA__RETIRED_VENT_FIELDS       =  [
        'Lantern__Ventilation__Config__Enabled',
        'Lantern__Ventilation__Config__VentComponentId',
        'Lantern__Ventilation__Config__VentCount',
        'Lantern__Ventilation__Config__OperationType'
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Schema Version
    // ------------------------------------------------------------
    const SCHEMA__CURRENT_VERSION         =  '1.0.0';                        // <-- Bump when a migration is introduced
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Generic Normalisation Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Deep Clone Data for Safe Normalisation
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__Clone(data) {
        if (!data || typeof data !== 'object') return {};
        try {
            return JSON.parse(JSON.stringify(data));
        } catch (e) {
            return {};
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ensure a Child Object Exists on a Parent
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__EnsureObject(parentObj, key) {
        if (!parentObj[key] || typeof parentObj[key] !== 'object' || Array.isArray(parentObj[key])) {
            parentObj[key]  =  {};
            return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Parse Integer with Fallback
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__ToInt(rawValue, fallbackValue) {
        var parsed  =  parseInt(rawValue, 10);
        return isNaN(parsed) ? fallbackValue : parsed;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Parse Float with Fallback
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__ToFloat(rawValue, fallbackValue) {
        var parsed  =  parseFloat(rawValue);
        return isNaN(parsed) ? fallbackValue : parsed;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clean a String for Comparison
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__CleanToken(rawValue) {
        return String(rawValue === null || rawValue === undefined ? '' : rawValue)
            .toLowerCase()
            .replace(/[_-]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply an Integer Field with Clamping and Mutation Tracking
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__ApplyIntField(configObj, key, fallbackValue, minValue, maxValue) {
        var nextValue  =  VghLantern__SchemaValidator__ToInt(configObj[key], fallbackValue);
        if (typeof minValue === 'number') nextValue  =  Math.max(minValue, nextValue);
        if (typeof maxValue === 'number') nextValue  =  Math.min(maxValue, nextValue);
        if (configObj[key] !== nextValue) {
            configObj[key]  =  nextValue;
            return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply a Float Field with Clamping and Mutation Tracking
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__ApplyFloatField(configObj, key, fallbackValue, minValue, maxValue) {
        var nextValue  =  VghLantern__SchemaValidator__ToFloat(configObj[key], fallbackValue);
        if (typeof minValue === 'number') nextValue  =  Math.max(minValue, nextValue);
        if (typeof maxValue === 'number') nextValue  =  Math.min(maxValue, nextValue);
        if (configObj[key] !== nextValue) {
            configObj[key]  =  nextValue;
            return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remap a Retired Joinery Finish Name Onto the Default Paint
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__RemapRetiredJoineryFinish(configObj, key) {
        if (!configObj || configObj[key] !== SCHEMA__RETIRED_JOINERY_FINISH) return false;
        configObj[key]  =  SCHEMA__DEFAULT_TRIM_FINISH;
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remap Legacy Cap Finish Names Onto Exterior Finish Names
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__RemapCapFinishAlias(configObj, key) {
        if (!configObj) return false;
        var current  =  configObj[key];
        var mapped   =  (typeof current === 'string') ? SCHEMA__CAP_FINISH_ALIASES[current] : null;
        if (!mapped) return false;
        configObj[key]  =  mapped;
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remap a Renumbered Trim Option Id
    // ------------------------------------------------------------
    // Runs before the field is defaulted, so a stored 45_1032 becomes 45_2032
    // rather than falling through to the 45mm default as an unrecognised value.
    function VghLantern__SchemaValidator__RemapTrimOptionIdAlias(configObj, key) {
        if (!configObj) return false;
        var current  =  configObj[key];
        var mapped   =  (typeof current === 'string') ? SCHEMA__TRIM_OPTION_ID_ALIASES[current] : null;
        if (!mapped) return false;
        configObj[key]  =  mapped;
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply a String Field Defaulting to Empty
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__ApplyStringField(configObj, key, fallbackValue) {
        var currentValue  =  configObj[key];
        if (typeof currentValue === 'string') return false;
        configObj[key]  =  (fallbackValue === undefined ? '' : fallbackValue);
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply the Glaze Bar Set-Out Mode Field
    // ------------------------------------------------------------
    // A two-value enum, canonicalised by the geometry module that implements it:
    // anything unrecognised comes back as the default. Restating the allowed keys
    // here would be a second copy of them that could quietly fall out of step with
    // the module actually laying the bars out.
    //
    // If that module has not loaded yet, the field is left exactly as found rather
    // than being defaulted on a guess - a load-order accident must not be able to
    // silently rewrite a stored set-out.
    function VghLantern__SchemaValidator__ApplySetOutModeField(configObj, key) {
        var Layout  =  window.VghLantern__Geometry__GlazeBarLayout;
        if (!Layout) return false;

        var canonical  =  Layout.VghLantern__GlazeBarLayout__ResolveModeKey(configObj[key]);
        if (configObj[key] === canonical) return false;

        configObj[key]  =  canonical;
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply a Boolean Field with Mutation Tracking
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__ApplyBoolField(configObj, key, fallbackValue) {
        var currentValue  =  configObj[key];
        if (typeof currentValue === 'boolean') return false;
        configObj[key]  =  (currentValue === undefined || currentValue === null) ? !!fallbackValue : !!currentValue;
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Domain Value Canonicalisers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Canonicalise Roof Form Label
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseRoofForm(rawRoofForm) {
        var cleaned  =  VghLantern__SchemaValidator__CleanToken(rawRoofForm);
        if (!cleaned) return SCHEMA__ROOF_FORM_HIPPED_RIDGE;

        if (cleaned.indexOf('pyramid') !== -1) return SCHEMA__ROOF_FORM_PYRAMID;
        if (cleaned.indexOf('mono')    !== -1) return SCHEMA__ROOF_FORM_MONO_PITCH;
        if (cleaned.indexOf('gable')   !== -1) return SCHEMA__ROOF_FORM_GABLE;
        return SCHEMA__ROOF_FORM_HIPPED_RIDGE;
    }
    // ------------------------------------------------------------


// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Lantern Block Normalisation
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A New Lantern Id, Unique in the Project
    // ------------------------------------------------------------
    // The one place a lantern id is made: 'ltn_', the last six digits of the
    // clock, then the lantern's position. takenIds (optional) are the ids already
    // in the project; a clash only ever needs the last part bumped. Public so the
    // editor's Duplicate makes its copy's id by the same rule.
    function VghLantern__SchemaValidator__NewLanternId(index, takenIds) {
        var stem   =  'ltn_' + String(Date.now()).slice(-6) + '_';
        var taken  =  Array.isArray(takenIds) ? takenIds : [];
        var n      =  index;
        while (taken.indexOf(stem + n) !== -1) n++;
        return stem + n;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Identity Block
    // ------------------------------------------------------------
    // Quantity is still read and clamped although the editor no longer offers it
    // (20-Oct-2026: Duplicate replaced it): a lantern saved with a Quantity above 1
    // keeps it, and its takeoff with it, until it is set back to 1.
    function VghLantern__SchemaValidator__NormaliseIdentity(lantern, index) {
        var didMutate    =  false;
        var identityCfg  =  lantern['Lantern__Identity__Config'];

        if (!identityCfg['Lantern__Identity__Config__Id']) {
            identityCfg['Lantern__Identity__Config__Id']  =  VghLantern__SchemaValidator__NewLanternId(index);
            didMutate  =  true;
        }
        if (VghLantern__SchemaValidator__ApplyStringField(identityCfg, 'Lantern__Identity__Config__Title', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(identityCfg, 'Lantern__Identity__Config__Reference', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyIntField(identityCfg, 'Lantern__Identity__Config__SortOrder', index, 0, null)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyIntField(identityCfg, 'Lantern__Identity__Config__Quantity', 1, 1, 999)) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Form Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseForm(lantern) {
        var didMutate  =  false;
        var formCfg    =  lantern['Lantern__Form__Config'];

        var nextRoofForm  =  VghLantern__SchemaValidator__NormaliseRoofForm(formCfg['Lantern__Form__Config__RoofForm']);
        if (formCfg['Lantern__Form__Config__RoofForm'] !== nextRoofForm) {
            formCfg['Lantern__Form__Config__RoofForm']  =  nextRoofForm;
            didMutate  =  true;
        }
        if (VghLantern__SchemaValidator__ApplyIntField(formCfg, 'Lantern__Form__Config__PlanRotationDeg', 0, 0, 359)) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Dimensions Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseDimensions(lantern) {
        var didMutate  =  false;
        var dimsCfg    =  lantern['Lantern__Dimensions__Config'];

        if (VghLantern__SchemaValidator__ApplyIntField(dimsCfg, 'Lantern__Dimensions__Config__WidthMm', SCHEMA__DEFAULT_WIDTH_MM, 300, 20000)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyIntField(dimsCfg, 'Lantern__Dimensions__Config__DepthMm', SCHEMA__DEFAULT_DEPTH_MM, 300, 20000)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyIntField(dimsCfg, 'Lantern__Dimensions__Config__EavesProjectionMm', SCHEMA__DEFAULT_EAVES_PROJ_MM, 0, 600)) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Migrate a Rise Driven Lantern onto Its Pitch Angle
    // ------------------------------------------------------------
    // A lantern saved in the retired rise drive mode carries a stored pitch that
    // was never authoritative and may be nothing like the shape on screen. Left
    // alone it would silently change pitch the first time it is reopened, so the
    // rise is converted back to the angle that reproduces it before the fields
    // are dropped. The run is the EAVES DATUM half-extent of the SHORT axis -
    // half the stated dimension less one head beam width - exactly as the
    // SkeletonSolver measures it, so the roof comes back the same height.
    function VghLantern__SchemaValidator__MigrateRiseDrivenPitch(lantern) {
        var pitchCfg   =  lantern['Lantern__RoofPitch__Config'];
        var driveMode  =  VghLantern__SchemaValidator__CleanToken(pitchCfg['Lantern__RoofPitch__Config__DriveMode']);
        var riseMm     =  Number(pitchCfg['Lantern__RoofPitch__Config__RidgeRiseMm']);

        if (driveMode.indexOf(SCHEMA__LEGACY_RISE_DRIVE_MODE) === -1) return false;
        if (!isFinite(riseMm) || riseMm <= 0) return false;

        var Assembly    =  window.VghLantern__Geometry__BaseFrameAssembly;
        var headBeamMm  =  Assembly
            ? Assembly.VghLantern__BaseFrameAssembly__DatumGeometry().HeadBeamWidthMm
            : 125;

        var dimsCfg  =  lantern['Lantern__Dimensions__Config'] || {};
        var widthMm  =  Number(dimsCfg['Lantern__Dimensions__Config__WidthMm'])  || 0;
        var depthMm  =  Number(dimsCfg['Lantern__Dimensions__Config__DepthMm'])  || 0;
        var runMm    =  (Math.min(widthMm, depthMm) / 2) - headBeamMm;

        if (runMm <= 0) return false;

        var derivedPitch  =  Math.atan(riseMm / runMm) * (180 / Math.PI);
        pitchCfg['Lantern__RoofPitch__Config__PitchDegrees']  =  Math.round(derivedPitch * 10) / 10;
        return true;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Roof Pitch Block
    // ------------------------------------------------------------
    // Runs after the dimensions block so the migration can read a width and depth
    // that have already been defaulted and clamped.
    function VghLantern__SchemaValidator__NormaliseRoofPitch(lantern) {
        var didMutate  =  false;
        var pitchCfg   =  lantern['Lantern__RoofPitch__Config'];

        if (VghLantern__SchemaValidator__MigrateRiseDrivenPitch(lantern)) didMutate  =  true;

        for (var i = 0; i < SCHEMA__RETIRED_PITCH_FIELDS.length; i++) {
            if (SCHEMA__RETIRED_PITCH_FIELDS[i] in pitchCfg) {
                delete pitchCfg[SCHEMA__RETIRED_PITCH_FIELDS[i]];
                didMutate  =  true;
            }
        }

        if (VghLantern__SchemaValidator__ApplyFloatField(pitchCfg, 'Lantern__RoofPitch__Config__PitchDegrees', SCHEMA__DEFAULT_PITCH_DEGREES, 5, 70)) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Glazing Bars Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseGlazingBars(lantern) {
        var didMutate  =  false;
        var barsCfg    =  lantern['Lantern__GlazingBars__Config'];

        for (var i = 0; i < SCHEMA__RETIRED_GLAZING_FIELDS.length; i++) {
            if (SCHEMA__RETIRED_GLAZING_FIELDS[i] in barsCfg) {
                delete barsCfg[SCHEMA__RETIRED_GLAZING_FIELDS[i]];
                didMutate  =  true;
            }
        }

        // The set-out mode. Every project saved before modes existed was laid out
        // by a single method, and Mode01 is the mode that method was trying to be,
        // so seeding the default is the migration - there is nothing else to carry
        // across. The value is checked against the geometry module's own keys
        // rather than a list restated here, so the two cannot drift apart.
        if (VghLantern__SchemaValidator__ApplySetOutModeField(barsCfg, 'Lantern__GlazingBars__Config__SetOutMode')) didMutate  =  true;

        if (VghLantern__SchemaValidator__ApplyIntField(barsCfg, 'Lantern__GlazingBars__Config__TargetSpacingMm', SCHEMA__DEFAULT_BAR_SPACING_MM, 100, 3000)) didMutate  =  true;
        if (VghLantern__SchemaValidator__RemapTrimOptionIdAlias(barsCfg, 'Lantern__GlazingBars__Config__TrimOptionId')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(barsCfg, 'Lantern__GlazingBars__Config__TrimOptionId', SCHEMA__DEFAULT_TRIM_OPTION_ID)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyBoolField(barsCfg, 'Lantern__GlazingBars__Config__HorizontalTransomEnabled', false)) didMutate  =  true;

        // The two finished faces of the bar. Defaulted rather than left blank,
        // because a bar is always supplied with both of them finished somehow -
        // an empty string here would mean "no cap finish", which is not a thing a
        // Vale bar can be.
        // Cap finish follows Exterior Finish. Prefer the lantern's frame finish when
        // seeding a missing field; remap retired CapFinishes names onto that vocabulary.
        var finishCfgForBars  =  lantern['Lantern__FinishAndGlazing__Config'] || {};
        var exteriorFinish    =  finishCfgForBars['Lantern__FinishAndGlazing__Config__FrameFinish'] || SCHEMA__DEFAULT_FRAME_FINISH;
        if (VghLantern__SchemaValidator__ApplyStringField(barsCfg, 'Lantern__GlazingBars__Config__CapFinish',  exteriorFinish)) didMutate  =  true;
        if (VghLantern__SchemaValidator__RemapCapFinishAlias(barsCfg, 'Lantern__GlazingBars__Config__CapFinish')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(barsCfg, 'Lantern__GlazingBars__Config__TrimFinish', SCHEMA__DEFAULT_TRIM_FINISH)) didMutate  =  true;
        if (VghLantern__SchemaValidator__RemapRetiredJoineryFinish(barsCfg, 'Lantern__GlazingBars__Config__TrimFinish')) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Ridge and Hips Block
    // ------------------------------------------------------------
    // The two type keys default to the Vale standard assembly rather than to
    // empty, because a project saved before 12-Aug-2026 has neither field and
    // every one of those lanterns was drawn as a capped ridge with hip beams.
    // Defaulting to empty would leave the loader warning about an unknown type on
    // every historical project on the way to the same answer.
    //
    // The two depth adjustments are stored as the OVERRIDE, not the depth. Zero
    // means the standard for the pitch, so a project that predates the sliders
    // reads as one built to the standard, which is exactly what it is.
    //
    // The profile ids are retained. Nothing in the web app sweeps them any more,
    // but the SketchUp exporter still reads them and dropping the fields would
    // rewrite every saved project to remove data another tool is using.
    function VghLantern__SchemaValidator__NormaliseRidgeAndHips(lantern) {
        var didMutate  =  false;
        var ridgeCfg   =  lantern['Lantern__RidgeAndHips__Config'];

        if (VghLantern__SchemaValidator__ApplyStringField(ridgeCfg, 'Lantern__RidgeAndHips__Config__RidgeTypeKey', 'aluminiumCapped')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(ridgeCfg, 'Lantern__RidgeAndHips__Config__HipTypeKey', 'hipBeam')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyFloatField(ridgeCfg, 'Lantern__RidgeAndHips__Config__RidgeDepthAdjustmentMm', 0, -100, 100)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyFloatField(ridgeCfg, 'Lantern__RidgeAndHips__Config__HipDepthAdjustmentMm', 0, -100, 100)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(ridgeCfg, 'Lantern__RidgeAndHips__Config__CappingFinish', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(ridgeCfg, 'Lantern__RidgeAndHips__Config__RidgeProfileId', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(ridgeCfg, 'Lantern__RidgeAndHips__Config__HipProfileId', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(ridgeCfg, 'Lantern__RidgeAndHips__Config__CrestingComponentId', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyBoolField(ridgeCfg, 'Lantern__RidgeAndHips__Config__CrestingEnabled', false)) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Finials Block
    // ------------------------------------------------------------
    // The two retired fields are stripped rather than left in place. Nothing
    // reads them any more, and a stale key that still looks like a setting is
    // what sends the next person looking for the control that writes it.
    function VghLantern__SchemaValidator__NormaliseFinials(lantern) {
        var didMutate   =  false;
        var finialsCfg  =  lantern['Lantern__Finials__Config'];

        if (VghLantern__SchemaValidator__ApplyBoolField(finialsCfg, 'Lantern__Finials__Config__Enabled', true)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(finialsCfg, 'Lantern__Finials__Config__FinialComponentId', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyBoolField(finialsCfg, 'Lantern__Finials__Config__PlaceAtApex', false)) didMutate  =  true;

        for (var i = 0; i < SCHEMA__RETIRED_FINIAL_FIELDS.length; i++) {
            if (SCHEMA__RETIRED_FINIAL_FIELDS[i] in finialsCfg) {
                delete finialsCfg[SCHEMA__RETIRED_FINIAL_FIELDS[i]];
                didMutate  =  true;
            }
        }

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Migrate Legacy KerbAndBase Block to BuildersUpstandAndBase
    // ------------------------------------------------------------
    // Older projects stored the base assembly under Lantern__KerbAndBase__Config.
    // On load we rewrite that block to Lantern__BuildersUpstandAndBase__Config so
    // saves persist the new naming. ClosingProfileId is dropped (removed feature).
    function VghLantern__SchemaValidator__MigrateLegacyKerbBlock(lantern) {
        var legacy  =  lantern['Lantern__KerbAndBase__Config'];
        if (!legacy || typeof legacy !== 'object') return false;

        var target  =  lantern['Lantern__BuildersUpstandAndBase__Config'];
        if (!target || typeof target !== 'object') {
            target  =  {};
            lantern['Lantern__BuildersUpstandAndBase__Config']  =  target;
        }

        // KerbProfileId is dropped with the block - it was the legacy name of
        // UpstandProfileId, a section choice that was never authored and is now
        // retired. Height, thickness and frame height are the only fields that
        // still mean anything on the new block.
        var fieldMap  =  [
            ['Lantern__KerbAndBase__Config__KerbHeightMm',    'Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm'],
            ['Lantern__KerbAndBase__Config__KerbThicknessMm', 'Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm'],
            ['Lantern__KerbAndBase__Config__FrameHeightMm',   'Lantern__BuildersUpstandAndBase__Config__FrameHeightMm']
        ];

        for (var i = 0; i < fieldMap.length; i++) {
            var fromKey  =  fieldMap[i][0];
            var toKey    =  fieldMap[i][1];
            if (target[toKey] === undefined && legacy[fromKey] !== undefined) {
                target[toKey]  =  legacy[fromKey];
            }
        }

        delete lantern['Lantern__KerbAndBase__Config'];
        return true;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Builders Upstand and Base Block
    // ------------------------------------------------------------
    // UpstandThicknessMm and FrameHeightMm were introduced after the first release.
    // A project saved before them has neither field, and ApplyIntField writes the
    // default in on load, which is exactly the migration those projects need:
    // they were drawn against a 110 mm builders upstand and a 50 mm frame all along.
    // SCOPE: Vale supplies the lantern and base frame; the builders upstand is
    // site-prepared by others and shown here for context only.
    function VghLantern__SchemaValidator__NormaliseBuildersUpstandAndBase(lantern) {
        var didMutate  =  false;

        if (VghLantern__SchemaValidator__MigrateLegacyKerbBlock(lantern)) didMutate  =  true;

        var upstandCfg  =  lantern['Lantern__BuildersUpstandAndBase__Config'];

        if (VghLantern__SchemaValidator__ApplyIntField(upstandCfg, 'Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm',    SCHEMA__DEFAULT_UPSTAND_HEIGHT_MM,    SCHEMA__MIN_UPSTAND_HEIGHT_MM,    SCHEMA__MAX_UPSTAND_HEIGHT_MM))    didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyIntField(upstandCfg, 'Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm', SCHEMA__DEFAULT_UPSTAND_THICKNESS_MM, SCHEMA__MIN_UPSTAND_THICKNESS_MM, SCHEMA__MAX_UPSTAND_THICKNESS_MM)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyIntField(upstandCfg, 'Lantern__BuildersUpstandAndBase__Config__FrameHeightMm',   SCHEMA__DEFAULT_FRAME_HEIGHT_MM,   SCHEMA__MIN_FRAME_HEIGHT_MM,   SCHEMA__MAX_FRAME_HEIGHT_MM))   didMutate  =  true;

        for (var i = 0; i < SCHEMA__RETIRED_UPSTAND_FIELDS.length; i++) {
            if (SCHEMA__RETIRED_UPSTAND_FIELDS[i] in upstandCfg) {
                delete upstandCfg[SCHEMA__RETIRED_UPSTAND_FIELDS[i]];
                didMutate  =  true;
            }
        }

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise the Plan Size Basis (the Set Out To cards)
    // ------------------------------------------------------------
    // Runs after the builders upstand block, because the internal upstand size is
    // the exterior less two upstand thicknesses and needs a normalised thickness.
    //
    // FIRST, THE DRAFT FIELDS. The first build of this feature (20-Oct-2026, never
    // shipped) stored the choice as a switch, AdvancedSizesEnabled, plus a basis,
    // AdvancedSizesBasis. Adam replaced the switch with three cards the same day,
    // so the two fold into the one SizeBasis here and are then stripped: a design
    // saved on the testing server in between keeps the choice it was set out to,
    // rather than quietly falling back to the exterior.
    //
    // Then SizeBasis is canonicalised by the geometry module rather than against a
    // list restated here (the set-out mode's arrangement); anything unknown, and
    // every design saved before the choice existed, reads as the exterior. The
    // sync then fills or repairs the eaves datum and internal upstand sizes. A
    // file whose sizes disagree is settled in favour of the basis that governs,
    // because that is what "set out to" means; a file that agrees, which is every
    // file this app saves, comes back untouched.
    //
    // If the geometry module has not loaded, the fields are left exactly as found
    // rather than being defaulted on a guess.
    function VghLantern__SchemaValidator__NormalisePlanSizeBasis(lantern) {
        var didMutate  =  false;
        var dimsCfg    =  lantern['Lantern__Dimensions__Config'];
        var basisKey   =  'Lantern__Dimensions__Config__SizeBasis';
        var draftOn    =  'Lantern__Dimensions__Config__AdvancedSizesEnabled';
        var draftBasis =  'Lantern__Dimensions__Config__AdvancedSizesBasis';

        if (draftOn in dimsCfg || draftBasis in dimsCfg) {
            if (typeof dimsCfg[basisKey] !== 'string') {
                dimsCfg[basisKey]  =  dimsCfg[draftOn] === true ? String(dimsCfg[draftBasis] || '') : 'externalUpstand';
            }
            delete dimsCfg[draftOn];
            delete dimsCfg[draftBasis];
            didMutate  =  true;
        }

        var PlanSizeBasis  =  window.VghLantern__Geometry__PlanSizeBasis;
        if (!PlanSizeBasis) return didMutate;

        var canonical  =  PlanSizeBasis.VghLantern__PlanSizeBasis__ResolveBasisKey(dimsCfg[basisKey]);
        if (dimsCfg[basisKey] !== canonical) {
            dimsCfg[basisKey]  =  canonical;
            didMutate  =  true;
        }

        if (PlanSizeBasis.VghLantern__PlanSizeBasis__Sync(lantern).DidChange) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Ventilation Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseVentilation(lantern) {
        var didMutate  =  false;
        var ventCfg    =  lantern['Lantern__Ventilation__Config'];

        // v0.10.14: the tick box, dropdown, slider and opener word become one
        // OpenerType. Only a design saved before then lacks it.
        if (typeof ventCfg['Lantern__Ventilation__Config__OpenerType'] !== 'string') {
            var wasOn    =  ventCfg['Lantern__Ventilation__Config__Enabled'] === true;
            var opWord   =  String(ventCfg['Lantern__Ventilation__Config__OperationType'] || '');
            var legacy   =  Object.prototype.hasOwnProperty.call(SCHEMA__LEGACY_VENT_OPERATIONS, opWord)
                              ? SCHEMA__LEGACY_VENT_OPERATIONS[opWord] : null;

            ventCfg['Lantern__Ventilation__Config__OpenerType']  =  !wasOn ? SCHEMA__VENT_OPENER_NONE
                                                                 :  (legacy ? legacy.OpenerType : '');
            if (wasOn && legacy && legacy.RainSensorAndThermostat) {
                ventCfg['Lantern__Ventilation__Config__RainSensorAndThermostat']  =  legacy.RainSensorAndThermostat;
            }
            didMutate  =  true;
        }

        for (var i = 0; i < SCHEMA__RETIRED_VENT_FIELDS.length; i++) {
            if (SCHEMA__RETIRED_VENT_FIELDS[i] in ventCfg) {
                delete ventCfg[SCHEMA__RETIRED_VENT_FIELDS[i]];
                didMutate  =  true;
            }
        }

        // An opener this version does not know is left as it is, never
        // defaulted: the panel then ticks no card, and the takeoff counts none.
        // '' is the same: vents once switched on, no opener ever chosen.
        if (SCHEMA__VENT_OPENERS.indexOf(ventCfg['Lantern__Ventilation__Config__OpenerType']) === -1
                && ventCfg['Lantern__Ventilation__Config__OpenerType'] !== '') {
            console.warn('[VghLantern__SchemaValidator] Unknown roof vent opener kept as stored: '
                + ventCfg['Lantern__Ventilation__Config__OpenerType']);
        }

        if (VghLantern__SchemaValidator__ApplyIntField(ventCfg, 'Lantern__Ventilation__Config__VentBays',
                SCHEMA__DEFAULT_VENT_BAYS, SCHEMA__MIN_VENT_BAYS, SCHEMA__MAX_VENT_BAYS)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(ventCfg, 'Lantern__Ventilation__Config__RainSensorAndThermostat', SCHEMA__DEFAULT_VENT_RAIN_SENSOR)) didMutate  =  true;
        if (ventCfg['Lantern__Ventilation__Config__RainSensorAndThermostat'] !== 'on'
                && ventCfg['Lantern__Ventilation__Config__RainSensorAndThermostat'] !== 'off') {
            ventCfg['Lantern__Ventilation__Config__RainSensorAndThermostat']  =  SCHEMA__DEFAULT_VENT_RAIN_SENSOR;
            didMutate  =  true;
        }

        // v0.10.16: how many vents per side and which sides.
        if (VghLantern__SchemaValidator__ApplyIntField(ventCfg, 'Lantern__Ventilation__Config__VentsPerSide',
                SCHEMA__DEFAULT_VENTS_PER_SIDE, SCHEMA__MIN_VENTS_PER_SIDE, SCHEMA__MAX_VENTS_PER_SIDE)) didMutate  =  true;
        if (SCHEMA__VENT_SIDES.indexOf(ventCfg['Lantern__Ventilation__Config__VentSides']) === -1) {
            ventCfg['Lantern__Ventilation__Config__VentSides']  =  SCHEMA__DEFAULT_VENT_SIDES;
            didMutate  =  true;
        }

        // v0.10.16: the Detail Library version record is the app's to write.
        // Each of its fields is a string; anything else is not a record.
        var dlKey      =  'Lantern__Ventilation__Config__DetailLibraryVersion';
        if (dlKey in ventCfg) {
            var dlRecord  =  ventCfg[dlKey];
            if (!dlRecord || typeof dlRecord !== 'object' || Array.isArray(dlRecord)) {
                delete ventCfg[dlKey];
                didMutate  =  true;
            } else {
                for (var f = 0; f < SCHEMA__VENT_DL_VERSION_FIELDS.length; f++) {
                    if (VghLantern__SchemaValidator__ApplyStringField(dlRecord, SCHEMA__VENT_DL_VERSION_FIELDS[f], '')) didMutate  =  true;
                }
            }
        }

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Finish and Glazing Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseFinishAndGlazing(lantern) {
        var didMutate  =  false;
        var finishCfg  =  lantern['Lantern__FinishAndGlazing__Config'];

        for (var i = 0; i < SCHEMA__RETIRED_FINISH_FIELDS.length; i++) {
            if (SCHEMA__RETIRED_FINISH_FIELDS[i] in finishCfg) {
                delete finishCfg[SCHEMA__RETIRED_FINISH_FIELDS[i]];
                didMutate  =  true;
            }
        }

        if (VghLantern__SchemaValidator__ApplyStringField(finishCfg, 'Lantern__FinishAndGlazing__Config__FrameFinish', SCHEMA__DEFAULT_FRAME_FINISH)) didMutate  =  true;

        // Joinery Paint Finish is the job macro. Prefer an existing trim finish
        // on migration so a saved job keeps the paint it was drawn with.
        var barsCfg     =  lantern['Lantern__GlazingBars__Config'] || {};
        var trimFinish  =  barsCfg['Lantern__GlazingBars__Config__TrimFinish'] || SCHEMA__DEFAULT_TRIM_FINISH;
        if (VghLantern__SchemaValidator__ApplyStringField(finishCfg, 'Lantern__FinishAndGlazing__Config__JoineryPaintFinish', trimFinish)) didMutate  =  true;
        if (VghLantern__SchemaValidator__RemapRetiredJoineryFinish(finishCfg, 'Lantern__FinishAndGlazing__Config__JoineryPaintFinish')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyBoolField(finishCfg, 'Lantern__FinishAndGlazing__Config__AdvancedFinishesOpen', false)) didMutate  =  true;

        if (VghLantern__SchemaValidator__ApplyStringField(finishCfg, 'Lantern__FinishAndGlazing__Config__GlazingSpec', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(finishCfg, 'Lantern__FinishAndGlazing__Config__GlazingTint', '')) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Interior Joinery Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseInteriorJoinery(lantern) {
        var didMutate   =  false;
        var joineryCfg  =  lantern['Lantern__InteriorJoinery__Config'];
        var finishCfg   =  lantern['Lantern__FinishAndGlazing__Config'] || {};
        var macro       =  finishCfg['Lantern__FinishAndGlazing__Config__JoineryPaintFinish'] || SCHEMA__DEFAULT_TRIM_FINISH;

        if (VghLantern__SchemaValidator__ApplyStringField(joineryCfg, 'Lantern__InteriorJoinery__Config__CorniceOptionId', SCHEMA__DEFAULT_CORNICE_ID)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyFloatField(joineryCfg, 'Lantern__InteriorJoinery__Config__CorniceHeightOffsetMm', 0, -100, 100)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyBoolField(joineryCfg, 'Lantern__InteriorJoinery__Config__EavesTrimEnabled', true)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyBoolField(joineryCfg, 'Lantern__InteriorJoinery__Config__CornicePackerEnabled', true)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(joineryCfg, 'Lantern__InteriorJoinery__Config__CorniceFinish', macro)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(joineryCfg, 'Lantern__InteriorJoinery__Config__EavesTrimFinish', macro)) didMutate  =  true;
        if (VghLantern__SchemaValidator__RemapRetiredJoineryFinish(joineryCfg, 'Lantern__InteriorJoinery__Config__CorniceFinish')) didMutate  =  true;
        if (VghLantern__SchemaValidator__RemapRetiredJoineryFinish(joineryCfg, 'Lantern__InteriorJoinery__Config__EavesTrimFinish')) didMutate  =  true;

        // No Cornice also means no packer - keep the enable flag honest with the card.
        if (joineryCfg['Lantern__InteriorJoinery__Config__CorniceOptionId'] === '') {
            if (joineryCfg['Lantern__InteriorJoinery__Config__CornicePackerEnabled'] !== false) {
                joineryCfg['Lantern__InteriorJoinery__Config__CornicePackerEnabled']  =  false;
                didMutate  =  true;
            }
        }

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Notes Block
    // ------------------------------------------------------------
    // DocumentWarning is user-authored and surfaces as a red warning on the
    // Specification document; InternalComments is staff-only and never printed.
    // SpecRowDescriptions holds per-row editable factory workshop notes keyed by
    // stable specification row id (e.g. 'timber__ridge__beam').
    function VghLantern__SchemaValidator__NormaliseNotes(lantern) {
        var didMutate  =  false;
        var notesCfg   =  lantern['Lantern__Notes__Config'];

        if (VghLantern__SchemaValidator__ApplyStringField(notesCfg, 'Lantern__Notes__Config__DocumentWarning', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(notesCfg, 'Lantern__Notes__Config__InternalComments', '')) didMutate  =  true;

        var descKey  =  'Lantern__Notes__Config__SpecRowDescriptions';
        var rawMap   =  notesCfg[descKey];
        if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
            notesCfg[descKey]  =  {};
            didMutate          =  true;
        } else {
            var keys  =  Object.keys(rawMap);
            var k, val, clean;
            for (k = 0; k < keys.length; k++) {
                val  =  rawMap[keys[k]];
                if (typeof val !== 'string') {
                    delete rawMap[keys[k]];
                    didMutate  =  true;
                    continue;
                }
                clean  =  val.slice(0, 300);
                if (clean.trim().length === 0) {
                    delete rawMap[keys[k]];
                    didMutate  =  true;
                    continue;
                }
                if (clean !== val) {
                    rawMap[keys[k]]  =  clean;
                    didMutate        =  true;
                }
            }
        }

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Drawing Notes Block
    // ------------------------------------------------------------
    // The drawing notes printed on the Drawing Terms page that follows this lantern's
    // sheet in the issued pack. One { Id, Text } record per note, numbered at render
    // time by the terms document model - the same shape and the same numbering
    // authority as the project's critical and special terms.
    //
    // Kept apart from Lantern__Notes__Config on purpose. That block is about the
    // SPECIFICATION - a red warning banner and staff-only comments - whereas this is
    // client-facing prose about the DRAWING. Merging them would put an internal
    // comment one careless edit away from an issued document.
    function VghLantern__SchemaValidator__NormaliseDrawingNotes(lantern) {
        var didMutate  =  false;
        var notesCfg   =  lantern['Lantern__DrawingNotes__Config'];

        if (!Array.isArray(notesCfg['Lantern__DrawingNotes__Config__Notes'])) {
            notesCfg['Lantern__DrawingNotes__Config__Notes']  =  [];
            didMutate  =  true;
        }

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Normalise Lantern Drawing Layout Block
    // ------------------------------------------------------------
    // Each lantern owns its own Drawing Editor sheet setup so a multi-lantern
    // project can keep Kitchen at A4 1:50 and Dining Room at A3 1:20 without
    // overwriting each other. Null fields still mean "fall back to config".
    function VghLantern__SchemaValidator__NormaliseLanternDrawingLayout(lantern) {
        var didMutate  =  false;
        var layoutCfg  =  lantern['Lantern__DrawingLayout__Config'];

        if (!('Lantern__DrawingLayout__Config__SheetSizeKey' in layoutCfg)) {
            layoutCfg['Lantern__DrawingLayout__Config__SheetSizeKey']  =  null;
            didMutate  =  true;
        }
        if (!('Lantern__DrawingLayout__Config__Orientation' in layoutCfg)) {
            layoutCfg['Lantern__DrawingLayout__Config__Orientation']  =  null;
            didMutate  =  true;
        }
        if (!('Lantern__DrawingLayout__Config__ScaleDenominator' in layoutCfg)) {
            layoutCfg['Lantern__DrawingLayout__Config__ScaleDenominator']  =  null;
            didMutate  =  true;
        }
        if (VghLantern__SchemaValidator__ApplyBoolField(layoutCfg, 'Lantern__DrawingLayout__Config__ScaleIsManual', false)) didMutate  =  true;

        // Defaults to false on a project saved before the auto layout ladder existed,
        // which is correct: the paper such a file recorded is one the app picked, and
        // the ladder should be free to re-fit it rather than treating it as a choice.
        if (VghLantern__SchemaValidator__ApplyBoolField(layoutCfg, 'Lantern__DrawingLayout__Config__PaperIsManual', false)) didMutate  =  true;

        if (!Array.isArray(layoutCfg['Lantern__DrawingLayout__Config__ColumnSharesPct'])) {
            layoutCfg['Lantern__DrawingLayout__Config__ColumnSharesPct']  =  null;
            didMutate  =  true;
        }
        if (!Array.isArray(layoutCfg['Lantern__DrawingLayout__Config__RowSharesPct'])) {
            layoutCfg['Lantern__DrawingLayout__Config__RowSharesPct']  =  null;
            didMutate  =  true;
        }

        if (typeof layoutCfg['Lantern__DrawingLayout__Config__SheetZoomFactor'] !== 'number') {
            layoutCfg['Lantern__DrawingLayout__Config__SheetZoomFactor']  =  1;
            didMutate  =  true;
        }

        if (VghLantern__SchemaValidator__EnsureObject(layoutCfg, 'Lantern__DrawingLayout__Config__ViewCameraStates')) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Normalise a Single Lantern Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseLantern(lantern, index) {
        var didMutate  =  false;

        if (!lantern || typeof lantern !== 'object' || Array.isArray(lantern)) {
            lantern    =  {};
            didMutate  =  true;
        }

        var requiredBlocks  =  [
            'Lantern__Identity__Config',
            'Lantern__Form__Config',
            'Lantern__Dimensions__Config',
            'Lantern__RoofPitch__Config',
            'Lantern__GlazingBars__Config',
            'Lantern__RidgeAndHips__Config',
            'Lantern__Finials__Config',
            'Lantern__BuildersUpstandAndBase__Config',
            'Lantern__InteriorJoinery__Config',
            'Lantern__Ventilation__Config',
            'Lantern__FinishAndGlazing__Config',
            'Lantern__Notes__Config',
            'Lantern__DrawingNotes__Config',
            'Lantern__DrawingLayout__Config'
        ];
        for (var i = 0; i < requiredBlocks.length; i++) {
            if (VghLantern__SchemaValidator__EnsureObject(lantern, requiredBlocks[i])) didMutate  =  true;
        }

        if (VghLantern__SchemaValidator__NormaliseIdentity(lantern, index)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseForm(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseDimensions(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseRoofPitch(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseGlazingBars(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseRidgeAndHips(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseFinials(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseBuildersUpstandAndBase(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormalisePlanSizeBasis(lantern)) didMutate  =  true;   // <-- After the upstand: needs its thickness
        if (VghLantern__SchemaValidator__NormaliseVentilation(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseFinishAndGlazing(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseInteriorJoinery(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseNotes(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseDrawingNotes(lantern)) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseLanternDrawingLayout(lantern)) didMutate  =  true;

        return { LanternData: lantern, DidMutate: didMutate };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Fresh Default Lantern Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__BuildDefaultLantern(index) {
        var result  =  VghLantern__SchemaValidator__NormaliseLantern({}, index || 0);
        return result.LanternData;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Project Level Normalisation
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Normalise Project Metadata Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseMetadata(metadataCfg) {
        var didMutate  =  false;

        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__ProjectCode', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__ProjectName', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__LibraryId', '')) didMutate  =  true;   // <-- The Master Library folder; the server sets it
        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__DocumentName', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__ClientName', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__SiteAddress', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__Author', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__DateCreated', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__DateModified', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(metadataCfg, 'VghLantern__ProjectFile__Metadata__DateIssued', '')) didMutate  =  true;

        if (!metadataCfg['VghLantern__ProjectFile__Metadata__DocumentStatus']) {
            metadataCfg['VghLantern__ProjectFile__Metadata__DocumentStatus']  =  'Draft';
            didMutate  =  true;
        }
        if (!metadataCfg['VghLantern__ProjectFile__Metadata__RevisionCode']) {
            metadataCfg['VghLantern__ProjectFile__Metadata__RevisionCode']  =  'A';
            didMutate  =  true;
        }
        if (metadataCfg['VghLantern__ProjectFile__Metadata__SchemaVersion'] !== SCHEMA__CURRENT_VERSION) {
            metadataCfg['VghLantern__ProjectFile__Metadata__SchemaVersion']  =  SCHEMA__CURRENT_VERSION;
            didMutate  =  true;
        }

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Normalise Project Global Settings Block
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__NormaliseGlobalSettings(globalCfg) {
        var didMutate  =  false;

        if (VghLantern__SchemaValidator__ApplyStringField(globalCfg, 'VghLantern__ProjectFile__GlobalSettings__FrameFinish', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(globalCfg, 'VghLantern__ProjectFile__GlobalSettings__GlazingSpec', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(globalCfg, 'VghLantern__ProjectFile__GlobalSettings__JobNotes', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(globalCfg, 'VghLantern__ProjectFile__GlobalSettings__DrawingScaleRef', '')) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Normalise the Drawing Layout Block
    // ------------------------------------------------------------
    // Legacy project-level sheet setup. Kept so older files still load, and so a
    // project opened before per-lantern layouts existed can seed each lantern's
    // own DrawingLayout from this block once. New edits are written onto each
    // lantern; this block remains a fallback seed only.
    function VghLantern__SchemaValidator__NormaliseDrawingLayout(layoutCfg) {
        var didMutate  =  false;

        if (!('VghLantern__ProjectFile__DrawingLayout__SheetSizeKey' in layoutCfg)) {
            layoutCfg['VghLantern__ProjectFile__DrawingLayout__SheetSizeKey']  =  null;
            didMutate  =  true;
        }
        if (!('VghLantern__ProjectFile__DrawingLayout__Orientation' in layoutCfg)) {
            layoutCfg['VghLantern__ProjectFile__DrawingLayout__Orientation']  =  null;
            didMutate  =  true;
        }
        if (!('VghLantern__ProjectFile__DrawingLayout__ScaleDenominator' in layoutCfg)) {
            layoutCfg['VghLantern__ProjectFile__DrawingLayout__ScaleDenominator']  =  null;
            didMutate  =  true;
        }
        if (VghLantern__SchemaValidator__ApplyBoolField(layoutCfg, 'VghLantern__ProjectFile__DrawingLayout__ScaleIsManual', false)) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyBoolField(layoutCfg, 'VghLantern__ProjectFile__DrawingLayout__PaperIsManual', false)) didMutate  =  true;

        if (!Array.isArray(layoutCfg['VghLantern__ProjectFile__DrawingLayout__ColumnSharesPct'])) {
            layoutCfg['VghLantern__ProjectFile__DrawingLayout__ColumnSharesPct']  =  null;
            didMutate  =  true;
        }
        if (!Array.isArray(layoutCfg['VghLantern__ProjectFile__DrawingLayout__RowSharesPct'])) {
            layoutCfg['VghLantern__ProjectFile__DrawingLayout__RowSharesPct']  =  null;
            didMutate  =  true;
        }

        if (typeof layoutCfg['VghLantern__ProjectFile__DrawingLayout__SheetZoomFactor'] !== 'number') {
            layoutCfg['VghLantern__ProjectFile__DrawingLayout__SheetZoomFactor']  =  1;
            didMutate  =  true;
        }

        if (VghLantern__SchemaValidator__EnsureObject(layoutCfg, 'VghLantern__ProjectFile__DrawingLayout__ViewCameraStates')) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Test Whether a Lantern Drawing Layout Is Still Empty
    // ------------------------------------------------------------
    // Empty means "never composed for this lantern", so the project-level legacy
    // block can seed it without overwriting a sheet the user has already set up.
    function VghLantern__SchemaValidator__LanternDrawingLayoutIsEmpty(layoutCfg) {
        if (!layoutCfg || typeof layoutCfg !== 'object') return true;

        return layoutCfg['Lantern__DrawingLayout__Config__SheetSizeKey'] === null
            && layoutCfg['Lantern__DrawingLayout__Config__Orientation'] === null
            && layoutCfg['Lantern__DrawingLayout__Config__ScaleDenominator'] === null
            && layoutCfg['Lantern__DrawingLayout__Config__ColumnSharesPct'] === null
            && layoutCfg['Lantern__DrawingLayout__Config__RowSharesPct'] === null
            && layoutCfg['Lantern__DrawingLayout__Config__ScaleIsManual'] !== true
            && layoutCfg['Lantern__DrawingLayout__Config__PaperIsManual'] !== true;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Seed Empty Per-Lantern Layouts From the Legacy Project Block
    // ------------------------------------------------------------
    // Projects saved before DrawingLayout lived on each lantern carried one shared
    // sheet setup. Copying that setup into every empty lantern keeps Walkers Palace
    // (and every other multi-lantern job) from losing the sheet the user already
    // composed, then lets each lantern diverge independently from that starting point.
    function VghLantern__SchemaValidator__MigrateProjectDrawingLayoutIntoLanterns(projectData) {
        var projectLayout  =  projectData['VghLantern__ProjectFile__DrawingLayout'];
        var lanterns       =  projectData['VghLantern__ProjectFile__Lanterns'];
        if (!projectLayout || !Array.isArray(lanterns) || lanterns.length === 0) return false;

        var fieldMap  =  [
            ['VghLantern__ProjectFile__DrawingLayout__SheetSizeKey',     'Lantern__DrawingLayout__Config__SheetSizeKey'],
            ['VghLantern__ProjectFile__DrawingLayout__Orientation',      'Lantern__DrawingLayout__Config__Orientation'],
            ['VghLantern__ProjectFile__DrawingLayout__ScaleDenominator', 'Lantern__DrawingLayout__Config__ScaleDenominator'],
            ['VghLantern__ProjectFile__DrawingLayout__ScaleIsManual',    'Lantern__DrawingLayout__Config__ScaleIsManual'],
            ['VghLantern__ProjectFile__DrawingLayout__PaperIsManual',    'Lantern__DrawingLayout__Config__PaperIsManual'],
            ['VghLantern__ProjectFile__DrawingLayout__ColumnSharesPct',  'Lantern__DrawingLayout__Config__ColumnSharesPct'],
            ['VghLantern__ProjectFile__DrawingLayout__RowSharesPct',     'Lantern__DrawingLayout__Config__RowSharesPct'],
            ['VghLantern__ProjectFile__DrawingLayout__SheetZoomFactor',  'Lantern__DrawingLayout__Config__SheetZoomFactor'],
            ['VghLantern__ProjectFile__DrawingLayout__ViewCameraStates', 'Lantern__DrawingLayout__Config__ViewCameraStates']
        ];

        var didMutate  =  false;
        var i, j, lantern, layoutCfg, fromKey, toKey, value;

        for (i = 0; i < lanterns.length; i++) {
            lantern    =  lanterns[i];
            layoutCfg  =  lantern ? lantern['Lantern__DrawingLayout__Config'] : null;
            if (!layoutCfg || !VghLantern__SchemaValidator__LanternDrawingLayoutIsEmpty(layoutCfg)) continue;

            for (j = 0; j < fieldMap.length; j++) {
                fromKey  =  fieldMap[j][0];
                toKey    =  fieldMap[j][1];
                value    =  projectLayout[fromKey];

                if (Array.isArray(value)) {
                    layoutCfg[toKey]  =  value.slice();
                } else if (value && typeof value === 'object') {
                    layoutCfg[toKey]  =  VghLantern__SchemaValidator__Clone(value);
                } else {
                    layoutCfg[toKey]  =  value;
                }
            }

            didMutate  =  true;
        }

        return didMutate;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Normalise the Client Document Block
    // ------------------------------------------------------------
    // Holds the client-facing welcome letter and the project's own terms. Standard
    // terms are NOT stored here - they live in the markdown library and only their
    // on/off state is a project decision, which is what SectionToggles carries.
    //
    // Every list is allowed to be empty and an empty letter block list means "not
    // materialised yet", which is exactly the state a project created before this
    // block existed is in. The Client Doc tab fills it from the template on first
    // open rather than this validator inventing letter text.
    function VghLantern__SchemaValidator__NormaliseClientDocument(clientCfg) {
        var didMutate  =  false;

        if (VghLantern__SchemaValidator__ApplyStringField(clientCfg, 'VghLantern__ProjectFile__ClientDocument__LetterSalutation', '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(clientCfg, 'VghLantern__ProjectFile__ClientDocument__LetterBody',       '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(clientCfg, 'VghLantern__ProjectFile__ClientDocument__SignOffName',      '')) didMutate  =  true;
        if (VghLantern__SchemaValidator__ApplyStringField(clientCfg, 'VghLantern__ProjectFile__ClientDocument__SignOffRole',      '')) didMutate  =  true;

        // MIGRATION | Letter paragraph records to one markdown body
        // The letter used to be a list of paragraph records, one per editor card. It
        // is now a single markdown string, so an existing project's paragraphs are
        // joined with blank lines - which is the paragraph break the parser reads -
        // and the retired field is stripped. A letter already written therefore comes
        // back word for word rather than being lost or re-seeded from the template.
        var legacyBlocks  =  clientCfg['VghLantern__ProjectFile__ClientDocument__LetterBlocks'];
        if (Array.isArray(legacyBlocks)) {
            if (legacyBlocks.length && clientCfg['VghLantern__ProjectFile__ClientDocument__LetterBody'] === '') {
                clientCfg['VghLantern__ProjectFile__ClientDocument__LetterBody']  =  legacyBlocks
                    .map(function(block) { return (block && typeof block.Text === 'string') ? block.Text.trim() : ''; })
                    .filter(function(text) { return text !== ''; })
                    .join('\n\n');
            }

            delete clientCfg['VghLantern__ProjectFile__ClientDocument__LetterBlocks'];
            didMutate  =  true;
        }

        var listFields  =  [
            'VghLantern__ProjectFile__ClientDocument__CriticalTerms',
            'VghLantern__ProjectFile__ClientDocument__SpecialTerms'
        ];
        var i;

        for (i = 0; i < listFields.length; i++) {
            if (!Array.isArray(clientCfg[listFields[i]])) {
                clientCfg[listFields[i]]  =  [];
                didMutate  =  true;
            }
        }

        if (VghLantern__SchemaValidator__EnsureObject(clientCfg, 'VghLantern__ProjectFile__ClientDocument__SectionToggles')) didMutate  =  true;

        return didMutate;
    }
    // ------------------------------------------------------------


    // FUNCTION | Validate and Normalise Full Project Data
    // ------------------------------------------------------------
    function VghLantern__SchemaValidator__ValidateAndNormaliseProject(projectData, sourceLabel) {
        var clonedProject  =  VghLantern__SchemaValidator__Clone(projectData);
        var didMutate      =  false;
        var notes          =  [];

        if (VghLantern__SchemaValidator__EnsureObject(clonedProject, 'VghLantern__ProjectFile__Metadata')) {
            didMutate  =  true;
            notes.push('Created missing project metadata object.');
        }
        if (VghLantern__SchemaValidator__EnsureObject(clonedProject, 'VghLantern__ProjectFile__GlobalSettings')) {
            didMutate  =  true;
            notes.push('Created missing project global settings object.');
        }
        if (VghLantern__SchemaValidator__EnsureObject(clonedProject, 'VghLantern__ProjectFile__DrawingLayout')) {
            didMutate  =  true;
            notes.push('Created missing drawing layout object.');
        }
        if (VghLantern__SchemaValidator__EnsureObject(clonedProject, 'VghLantern__ProjectFile__ClientDocument')) {
            didMutate  =  true;
            notes.push('Created missing client document object.');
        }
        if (!Array.isArray(clonedProject['VghLantern__ProjectFile__Lanterns'])) {
            clonedProject['VghLantern__ProjectFile__Lanterns']  =  [];
            didMutate  =  true;
            notes.push('Created missing lanterns array.');
        }

        if (VghLantern__SchemaValidator__NormaliseMetadata(clonedProject['VghLantern__ProjectFile__Metadata'])) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseGlobalSettings(clonedProject['VghLantern__ProjectFile__GlobalSettings'])) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseDrawingLayout(clonedProject['VghLantern__ProjectFile__DrawingLayout'])) didMutate  =  true;
        if (VghLantern__SchemaValidator__NormaliseClientDocument(clonedProject['VghLantern__ProjectFile__ClientDocument'])) didMutate  =  true;

        var lanterns  =  clonedProject['VghLantern__ProjectFile__Lanterns'];
        for (var i = 0; i < lanterns.length; i++) {
            var normalisedLantern  =  VghLantern__SchemaValidator__NormaliseLantern(lanterns[i], i);
            lanterns[i]  =  normalisedLantern.LanternData;
            if (normalisedLantern.DidMutate) didMutate  =  true;
        }

        if (VghLantern__SchemaValidator__MigrateProjectDrawingLayoutIntoLanterns(clonedProject)) {
            didMutate  =  true;
            notes.push('Seeded per-lantern drawing layouts from the legacy project DrawingLayout block.');
        }

        if (didMutate) {
            notes.push('Project schema normalised from source: ' + (sourceLabel || 'unknown'));
        }

        return {
            ProjectData  : clonedProject,
            DidMutate    : didMutate,
            Notes        : notes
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
        VghLantern__SchemaValidator__ValidateAndNormaliseProject  : VghLantern__SchemaValidator__ValidateAndNormaliseProject,
        VghLantern__SchemaValidator__BuildDefaultLantern          : VghLantern__SchemaValidator__BuildDefaultLantern,
        VghLantern__SchemaValidator__NewLanternId                 : VghLantern__SchemaValidator__NewLanternId,
        VghLantern__SchemaValidator__SchemaVersion                : SCHEMA__CURRENT_VERSION,
        VghLantern__SchemaValidator__RoofForms                    : [
            SCHEMA__ROOF_FORM_HIPPED_RIDGE,
            SCHEMA__ROOF_FORM_PYRAMID,
            SCHEMA__ROOF_FORM_GABLE,
            SCHEMA__ROOF_FORM_MONO_PITCH
        ]
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__AppUtils__ProjectSchemaValidator  =  VghLantern__AppUtils__ProjectSchemaValidator;
