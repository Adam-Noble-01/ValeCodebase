/* =============================================================================
   VGHLANTERN - LANTERN EDITOR | SECTION - VENTILATION
   =============================================================================

   FILE       : VghLantern__LanternEditor__Section__Ventilation__.js
   NAMESPACE  : VghLantern
   MODULE     : System - LanternEditor - Section - Ventilation
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Declare the roof vent choice (the vent, its bays, how many per
                side and which sides) and gate every change on the placement
                solve, so a vent that will not fit is never stored
   CREATED    : 30-Jul-2026
   UPDATED    : 08-Dec-2026 (v0.10.16, the roof vents built in from the Detail
                Library)

   DESCRIPTION:
   - Emits the descriptor list for the Ventilation accordion section.
   - One choice, three cards: No Vent, ETR Vent, Manual Winder (v0.10.14,
     Adam, 08-Dec-2026: "3 cards (Name like this too) No Vent | ETR Vent |
     Manual Winder ... This removes the need for thge opening vents toggle
     which looks super week"). The cards are drawn by
     VghLantern__AppData__RoofVentOpenerDiagrams and store the Detail
     Library's own OpenerType keys ('etr', 'manual'), or 'none'.
   - Under a vent, in this order: the ETR's Rain Sensor & Thermostat pill
     (the Detail Library's ShowSensorsAndControl), Vent Bays (1, 2 or 3),
     Vents Per Side (1 or 2) and, LAST, Vent Sides: Both Sides plus the two
     long slopes the lantern has, Front Only and Back Only when the ridge runs
     Left to Right, Left Only and Right Only when a deep lantern turns it
     (placement contract v1.1, D9). Adam, 08-Dec-2026: "an option last in the section to have
     vents just one side of the lantern", and "each side of the roof may
     have 2x 2bays sometimes ... default is a single vent each side".
   - A new lantern is No Vent. Picking a vent on a lantern that had none
     applies the Vale standard set from config (two vents, one each side of
     the ridge, each two bays: R1).
   - THE GATE (R6): every Ventilation control carries a CommitCheck. The
     control panel writes the change into a copy of the lantern first and
     asks the placement solve about the copy; any Error opens a clear modal
     and the change is never stored. A size or pitch change made elsewhere
     cannot be refused this way, so the warning system shows the same errors
     (VghLantern__LanternEditor__WarningSystem).
   - Bays forced by a small lantern (R4) show under Vent Bays with their
     reason. On a pyramid (no ridge, R8) the ETR and Manual cards grey, the
     controls under them are hidden and ONE short note sits under the
     cards; No Vent stays pressable, so a vent stored before the lantern
     became a pyramid can be cleared (VALIDATOR's presses, 08-Dec-2026:
     the note had repeated under every control and No Vent was greyed
     too). The stored choice is kept, never overwritten: the solve decides
     what is built. The one exception is a single side the shape no longer
     has (Front Only on a lantern turned deep): the pill shows the side
     actually used, and the next Ventilation change stores it.
   - Never a number of the vent's own here: width limits, kerb and set-out
     are the Detail Library's (44_3001 Configurator__SetOutRules), read by
     the placement solve (VghLantern__Geometry__RoofVentPlacement). Until
     that module is loaded a stub answers: no errors, no forcing.

   ============================================================================= */

// =============================================================================
// REGION | Ventilation Section Module
// =============================================================================

const VghLantern__LanternEditor__Section__Ventilation = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Ventilation Block and Fields
    // ------------------------------------------------------------
    const VENT_BLOCK         =  'Lantern__Ventilation__Config';
    const FIELD_OPENER       =  'Lantern__Ventilation__Config__OpenerType';
    const FIELD_BAYS         =  'Lantern__Ventilation__Config__VentBays';
    const FIELD_SENSOR       =  'Lantern__Ventilation__Config__RainSensorAndThermostat';
    const FIELD_PER_SIDE     =  'Lantern__Ventilation__Config__VentsPerSide';
    const FIELD_SIDES        =  'Lantern__Ventilation__Config__VentSides';
    const FIELD_DL_VERSION   =  'Lantern__Ventilation__Config__DetailLibraryVersion';
    const BARS_BLOCK         =  'Lantern__GlazingBars__Config';
    const FIELD_SETOUT_MODE  =  'Lantern__GlazingBars__Config__SetOutMode';
    const OPENER_NONE        =  'none';
    const OPENER_ETR         =  'etr';                                      // <-- VghLantern__AppData__RoofVentOpenerDiagrams' keys
    const OPENER_MANUAL      =  'manual';
    const SIDE_BOTH          =  'both';
    const LONG_AXIS_X        =  'x';                                        // <-- Ridge runs Left to Right: the long slopes face Front and Back
    const BAY_PILL_VALUES    =  [ 1, 2, 3 ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Fields Whose Changes Re-Sync an Active Roof Vent
    // ------------------------------------------------------------
    // Size and target spacing edits can change ridge pane count or pane width
    // so an active vent needs the opposite glaze bar set-out mode to stay even.
    // SetOutMode itself is deliberately absent: clicking Bar Central or Panel
    // Central in Glaze Bars is always a manual choice and is never overridden.
    const GEOMETRY_SYNC_FIELDS  =  [
        'Lantern__Form__Config__RoofForm',
        'Lantern__Dimensions__Config__WidthMm',
        'Lantern__Dimensions__Config__DepthMm',
        'Lantern__Dimensions__Config__EavesDatumWidthMm',
        'Lantern__Dimensions__Config__EavesDatumDepthMm',
        'Lantern__Dimensions__Config__InternalUpstandWidthMm',
        'Lantern__Dimensions__Config__InternalUpstandDepthMm',
        'Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm',
        'Lantern__GlazingBars__Config__TargetSpacingMm'
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Single Sides on Each Long Axis
    // ------------------------------------------------------------
    // Front = model -Y, Back = +Y, Left = -X, Right = +X (Lantern note 03).
    // A side stored for the other axis maps to its partner here, the same
    // remap the placement solve makes (VentSideRemapped).
    const SIDES_FOR_AXIS     =  {
        'x' : [ { Value : 'front', Label : 'Front Only' }, { Value : 'back',  Label : 'Back Only'  } ],
        'y' : [ { Value : 'left',  Label : 'Left Only'  }, { Value : 'right', Label : 'Right Only' } ]
    };
    const SIDE_PARTNER       =  { 'front' : 'left', 'back' : 'right', 'left' : 'front', 'right' : 'back' };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Collaborators Found on Window
    // ------------------------------------------------------------
    // The placement solve and its rules loader belong to the geometry brain
    // and 02__AppData. Names as VentPlacement published them (08-Dec-2026);
    // the contract's longer solve name is kept as a second lookup.
    const PLACEMENT_GLOBAL        =  'VghLantern__Geometry__RoofVentPlacement';
    const PLACEMENT_SOLVE_NAMES   =  ['VghLantern__RoofVentPlacement__Solve', 'VghLantern__Geometry__RoofVentPlacement__Solve'];
    const PLACEMENT_ARRANGE_NAME  =  'VghLantern__RoofVentPlacement__ChooseArrangement';
    const RULES_GLOBAL            =  'VghLantern__AppData__RoofVentRulesLoader';
    const RULES_GET_NAME          =  'VghLantern__RoofVentRulesLoader__GetRules';     // <-- null until loaded; the solve then reports VentRulesUnavailable
    const CONFIG_KEY              =  'VghLantern__LanternEditor__Config__Ventilation';
    const CONFIG_LABEL            =  'LanternEditor -> ' + CONFIG_KEY;           // <-- Names the block in a missing-key line
    // ------------------------------------------------------------


    // MODULE STATE | Last Solve and Arrangement Inspect for the Panel
    // ------------------------------------------------------------
    // One panel render asks several controls about the same lantern; the
    // answer is kept against the solved objects, the vent block's own text and
    // the loaded rules reference, so it is reused until any of them changes.
    var VghLantern__Section__Ventilation__LastSolve        =  null;
    var VghLantern__Section__Ventilation__LastArrangement  =  null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config and Lantern Readers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get the Ventilation Words and Standard Values
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__Config() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        var editorCfg     =  ConfigLoader ? (ConfigLoader.VghLantern__ConfigLoader__GetSection('LanternEditor') || {}) : {};
        return editorCfg[CONFIG_KEY] || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Required Word String from the Ventilation Config
    // ------------------------------------------------------------
    // The house Require pattern: '' and a loud console error when the key is
    // missing, never a default typed here.
    function VghLantern__Section__Ventilation__ConfigText(cfg, key) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader || typeof ConfigLoader.VghLantern__ConfigLoader__RequireString !== 'function') {
            return (cfg && typeof cfg[key] === 'string') ? cfg[key] : '';
        }
        return ConfigLoader.VghLantern__ConfigLoader__RequireString(cfg, key, CONFIG_LABEL);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read the Chosen Roof Vent
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__Opener(lantern) {
        var block  =  lantern ? lantern[VENT_BLOCK] : null;
        return block ? String(block[FIELD_OPENER] || '') : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Test Whether a Vent Is Fitted
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__HasVent(lantern) {
        var opener  =  VghLantern__Section__Ventilation__Opener(lantern);
        return opener === OPENER_ETR || opener === OPENER_MANUAL;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Bay Count as Its Pill Words
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__BaysWords(bays) {
        return bays === 1 ? '1 Bay' : String(bays) + ' Bays';
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Which Way the Ridge Runs, 'x' or 'y'
    // ------------------------------------------------------------
    // From the solved skeleton (Meta.LongAxis); 'x' when nothing is solved
    // yet, the Front and Back case every square-ish lantern starts as.
    function VghLantern__Section__Ventilation__LongAxis(lantern) {
        var skeleton  =  VghLantern__Section__Ventilation__Geometry(lantern).Skeleton;
        var axis      =  skeleton && skeleton.Meta ? skeleton.Meta.LongAxis : '';
        return axis === 'y' ? 'y' : LONG_AXIS_X;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Side Actually Used for a Stored Side
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__SideUsed(storedSide, longAxis) {
        var side     =  String(storedSide || SIDE_BOTH);
        var options  =  SIDES_FOR_AXIS[longAxis] || SIDES_FOR_AXIS[LONG_AXIS_X];
        if (side === SIDE_BOTH) return SIDE_BOTH;
        for (var i = 0; i < options.length; i++) {
            if (options[i].Value === side) return side;
        }
        return SIDE_PARTNER[side] || SIDE_BOTH;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Vent Sides Pill Value Shown
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__DisplaySide(lantern) {
        var block  =  (lantern && lantern[VENT_BLOCK]) || {};
        return VghLantern__Section__Ventilation__SideUsed(block[FIELD_SIDES], VghLantern__Section__Ventilation__LongAxis(lantern));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Placement Solve
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Solve One Lantern's Skeleton and Glaze Bars
    // ------------------------------------------------------------
    // The same two calls the sheet baker makes: the solvers are pure, so a
    // candidate lantern gets the answer the editor would publish for it.
    function VghLantern__Section__Ventilation__SolveGeometry(lantern) {
        var SkeletonSolver  =  window.VghLantern__Geometry__SkeletonSolver;
        var GlazeBarLayout  =  window.VghLantern__Geometry__GlazeBarLayout;
        if (!SkeletonSolver || !lantern) return { Skeleton : null, BarSet : null };

        var skeleton  =  SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
        var barSet    =  (skeleton && GlazeBarLayout) ? GlazeBarLayout.VghLantern__GlazeBarLayout__Layout(skeleton, lantern) : null;
        return { Skeleton : skeleton, BarSet : barSet };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Geometry for a Lantern, Reusing the Live Solve
    // ------------------------------------------------------------
    // The active lantern's solve is already published by the StateManager;
    // any other lantern (a candidate copy, another tab) is solved here.
    function VghLantern__Section__Ventilation__Geometry(lantern) {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        if (StateManager && typeof StateManager.VghLantern__StateManager__GetCurrentLantern === 'function'
                && StateManager.VghLantern__StateManager__GetCurrentLantern() === lantern) {
            var skeleton  =  StateManager.VghLantern__StateManager__GetSolvedSkeleton();
            var barSet    =  StateManager.VghLantern__StateManager__GetSolvedBarSet();
            if (skeleton) return { Skeleton : skeleton, BarSet : barSet };
        }
        return VghLantern__Section__Ventilation__SolveGeometry(lantern);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find the Placement Solve Function
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__PlacementSolveFn() {
        var Placement  =  window[PLACEMENT_GLOBAL];
        if (!Placement) return null;
        for (var i = 0; i < PLACEMENT_SOLVE_NAMES.length; i++) {
            if (typeof Placement[PLACEMENT_SOLVE_NAMES[i]] === 'function') return Placement[PLACEMENT_SOLVE_NAMES[i]];
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find the Placement Arrangement Planner
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__ArrangementFn() {
        var Placement  =  window[PLACEMENT_GLOBAL];
        if (!Placement || typeof Placement[PLACEMENT_ARRANGE_NAME] !== 'function') return null;
        return Placement[PLACEMENT_ARRANGE_NAME];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read the Detail Library Set-Out Rules
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__Rules() {
        var Rules  =  window[RULES_GLOBAL];
        return (Rules && typeof Rules[RULES_GET_NAME] === 'function') ? Rules[RULES_GET_NAME]() : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stub Answer While the Placement Solve Is Absent
    // ------------------------------------------------------------
    // Shaped exactly like the contract's result, with no errors and no
    // forcing, so the panel works before the solve lands and nothing is ever
    // blocked on a guess. A pyramid is still known: its bar layout reports no
    // panes along the ridge.
    function VghLantern__Section__Ventilation__StubResult(lantern, barSet) {
        var block       =  (lantern && lantern[VENT_BLOCK]) || {};
        var ridgePanes  =  Number(((barSet && barSet.SetOut) || {}).RidgePaneCount) || 0;
        var isPyramid   =  !!barSet && ridgePanes === 0;
        var bays        =  Number(block[FIELD_BAYS]) || 0;

        return {
            Enabled          : VghLantern__Section__Ventilation__HasVent(lantern) && !isPyramid,
            IsPyramid        : isPyramid,
            OpenerType       : VghLantern__Section__Ventilation__Opener(lantern),
            PitchDeg         : 0,
            RequestedBays    : bays,
            EffectiveBays    : bays,
            BaysForcedReason : '',
            VentSides        : String(block[FIELD_SIDES] || ''),
            VentsPerSide     : Number(block[FIELD_PER_SIDE]) || 0,
            Vents            : [],
            Errors           : [],
            Warnings         : [],
            IsStub           : true
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Solve the Vent Placement for a Lantern
    // ------------------------------------------------------------
    // Skeleton and bar set are optional: given, they are used as they are
    // (the warning system passes the live solve); missing, they are solved.
    // A solve that throws is reported as a warning, never as a block: a fault
    // in the geometry must not stop anybody editing.
    function VghLantern__Section__Ventilation__SolvePlacement(lantern, skeleton, barSet) {
        if (!lantern) return null;

        if (!skeleton) {
            var geometry  =  VghLantern__Section__Ventilation__Geometry(lantern);
            skeleton  =  geometry.Skeleton;
            barSet    =  geometry.BarSet;
        }

        var solveFn  =  VghLantern__Section__Ventilation__PlacementSolveFn();
        if (!solveFn || !skeleton) return VghLantern__Section__Ventilation__StubResult(lantern, barSet);

        try {
            return solveFn(lantern, skeleton, barSet, VghLantern__Section__Ventilation__Rules())
                || VghLantern__Section__Ventilation__StubResult(lantern, barSet);
        } catch (e) {
            console.warn('[VghLantern__Section__Ventilation] Roof vent placement solve threw:', e);
            var failed  =  VghLantern__Section__Ventilation__StubResult(lantern, barSet);
            failed.Warnings.push({ Code : 'VentSolveFailed', Message : 'The roof vent could not be placed: ' + (e && e.message ? e.message : e), Detail : null });
            return failed;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Solve for the Panel, Reusing the Last Answer
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__PanelSolve(lantern) {
        if (!lantern) return null;

        var geometry   =  VghLantern__Section__Ventilation__Geometry(lantern);
        var rules      =  VghLantern__Section__Ventilation__Rules();
        var signature  =  JSON.stringify(lantern[VENT_BLOCK] || {});
        var last       =  VghLantern__Section__Ventilation__LastSolve;

        if (last && last.Lantern === lantern && last.Skeleton === geometry.Skeleton
                && last.BarSet === geometry.BarSet && last.Rules === rules && last.Signature === signature) {
            return last.Result;
        }

        var result  =  VghLantern__Section__Ventilation__SolvePlacement(lantern, geometry.Skeleton, geometry.BarSet);
        VghLantern__Section__Ventilation__LastSolve  =  {
            Lantern   : lantern,
            Skeleton  : geometry.Skeleton,
            BarSet    : geometry.BarSet,
            Rules     : rules,
            Signature : signature,
            Result    : result
        };
        return result;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Inspect Available and Clean Bay Options Across Modes
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__PanelArrangement(lantern) {
        if (!lantern) return null;

        var arrangeFn  =  VghLantern__Section__Ventilation__ArrangementFn();
        if (!arrangeFn) return null;

        var geometry   =  VghLantern__Section__Ventilation__Geometry(lantern);
        var rules      =  VghLantern__Section__Ventilation__Rules();
        var signature  =  JSON.stringify(lantern[VENT_BLOCK] || {});
        var last       =  VghLantern__Section__Ventilation__LastArrangement;

        if (last && last.Lantern === lantern && last.Skeleton === geometry.Skeleton
                && last.BarSet === geometry.BarSet && last.Rules === rules && last.Signature === signature) {
            return last.Plan;
        }

        var plan  =  null;
        try {
            plan  =  arrangeFn(lantern, geometry.Skeleton, { Intent : 'inspect' }, rules);
        } catch (e) {
            console.warn('[VghLantern__Section__Ventilation] Roof vent arrangement inspect threw:', e);
        }

        VghLantern__Section__Ventilation__LastArrangement  =  {
            Lantern   : lantern,
            Skeleton  : geometry.Skeleton,
            BarSet    : geometry.BarSet,
            Rules     : rules,
            Signature : signature,
            Plan      : plan
        };
        return plan;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Gate, Notes and Standard Set
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Words for One Placement Note
    // ------------------------------------------------------------
    // JSON trumps JS, words too: a code listed in the config's RefusalWords
    // is shown in those words, filled from the note's own Detail; any other
    // keeps the solve's message. The R6 modal and the warning strip both read
    // it, so they can never word one refusal two ways. A placeholder is a
    // Detail key in braces ({BuiltWidthMm}): a number is rounded to the mm as
    // the solve's own words are, Opener goes through RefusalOpenerWords, so a
    // new refusal needs only its words in the config. A Detail value the
    // template needs but the note lacks falls back to the solve's message,
    // never to a number guessed here.
    function VghLantern__Section__Ventilation__NoteText(note) {
        var n          =  note || {};
        var own        =  String(n.Message || n.Code || '');
        var cfg        =  VghLantern__Section__Ventilation__Config();
        var words      =  cfg.RefusalWords || {};
        var template   =  (typeof words[n.Code] === 'string') ? words[n.Code] : '';
        if (template === '') return own;

        var detail     =  n.Detail || {};
        var openers    =  cfg.RefusalOpenerWords || {};
        var missing    =  false;
        var text       =  template.replace(/\{([A-Za-z]+)\}/g, function(all, key) {
            var value  =  detail[key];
            if (key === 'Opener') value = openers[value];
            if (typeof value === 'number' && isFinite(value)) return String(Math.round(value));
            if (typeof value === 'string' && value !== '') return value;
            missing  =  true;
            return all;
        });
        return missing ? own : text;
    }
    // ------------------------------------------------------------


    // FUNCTION | Check a Candidate Lantern Before a Change Is Stored
    // ------------------------------------------------------------
    // Returns null to let the change through, or the words of the blocking
    // one-button notice: { Title, Intro, Messages[], ConfirmLabel }.
    function VghLantern__Section__Ventilation__CheckCandidate(candidateLantern) {
        var result  =  VghLantern__Section__Ventilation__SolvePlacement(candidateLantern, null, null);
        var errors  =  (result && result.Errors) || [];
        if (errors.length === 0) return null;

        var cfg       =  VghLantern__Section__Ventilation__Config();
        var messages  =  [];
        for (var i = 0; i < errors.length; i++) {
            messages.push(VghLantern__Section__Ventilation__NoteText(errors[i]));
        }

        return {
            Title        : cfg.BlockTitle || '',
            Intro        : cfg.BlockIntro || '',
            Messages     : messages,
            ConfirmLabel : cfg.BlockConfirmLabel || ''
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Pyramid Note, or '' When the Lantern Has a Ridge
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__PyramidNote(lantern) {
        var result  =  VghLantern__Section__Ventilation__PanelSolve(lantern);
        if (!result || result.IsPyramid !== true) return '';
        return VghLantern__Section__Ventilation__Config().PyramidNote || '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Vent Cards Greyed on a Pyramid, or None
    // ------------------------------------------------------------
    // Only the two vents grey: No Vent always answers, whatever the shape.
    function VghLantern__Section__Ventilation__PyramidVentValues(lantern) {
        return VghLantern__Section__Ventilation__PyramidNote(lantern) !== '' ? [OPENER_ETR, OPENER_MANUAL] : [];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Vent Chosen on a Lantern With a Ridge
    // ------------------------------------------------------------
    // The controls under the cards show only then: on a pyramid the one note
    // under the cards says it all, never once per control.
    function VghLantern__Section__Ventilation__ShowsVentControls(lantern) {
        return VghLantern__Section__Ventilation__HasVent(lantern)
            && VghLantern__Section__Ventilation__PyramidNote(lantern) === '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Vent Bays Pill Value Shown
    // ------------------------------------------------------------
    // Always highlights the bay count actually on the roof when vents are active,
    // so the pill never disagrees with a forced bay count on an older saved design.
    function VghLantern__Section__Ventilation__DisplayBays(lantern) {
        var result  =  VghLantern__Section__Ventilation__PanelSolve(lantern);
        if (result && result.Enabled === true && typeof result.EffectiveBays === 'number') {
            return result.EffectiveBays;
        }
        var block  =  (lantern && lantern[VENT_BLOCK]) || {};
        return block[FIELD_BAYS];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Bay Pills Unavailable in Both Set-Out Modes
    // ------------------------------------------------------------
    // Greys out only bay counts that cannot fit in either Bar Central or Panel
    // Central (for example 1 Bay ETR when one pane is under the ETR minimum).
    function VghLantern__Section__Ventilation__UnavailableBayValues(lantern) {
        var plan  =  VghLantern__Section__Ventilation__PanelArrangement(lantern);
        if (!plan || !Array.isArray(plan.AvailableBays) || plan.AvailableBays.length === 0) return [];

        var disabled  =  [];
        for (var i = 0; i < BAY_PILL_VALUES.length; i++) {
            if (plan.AvailableBays.indexOf(BAY_PILL_VALUES[i]) < 0) disabled.push(BAY_PILL_VALUES[i]);
        }
        return disabled;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Forced or Dis-Spaced Bays Line Under Vent Bays, or ''
    // ------------------------------------------------------------
    // JSON trumps JS, words too: the line's templates live only in the
    // Ventilation config. A typed fallback here had already drifted from it
    // (RELEASE 6, MANAGER 08-Dec-2026). A missing key is logged by the
    // ConfigLoader and the line names the key, so it reads as visibly wrong
    // rather than quietly reworded.
    function VghLantern__Section__Ventilation__ForcedBaysStatus(lantern) {
        var result  =  VghLantern__Section__Ventilation__PanelSolve(lantern);
        if (!result || result.Enabled !== true) return '';

        var cfg  =  VghLantern__Section__Ventilation__Config();

        if (result.BaysForcedReason && result.EffectiveBays !== result.RequestedBays) {
            var reasons   =  cfg.ForcedBaysReasons || {};
            var reason    =  reasons[result.BaysForcedReason] || result.BaysForcedReason;   // <-- An unknown reason shows its own code, never invented words
            var template  =  VghLantern__Section__Ventilation__ConfigText(cfg, 'ForcedBaysTemplate');
            if (template === '') return '[' + CONFIG_LABEL + ' -> ForcedBaysTemplate is missing]';

            return template.replace('{bays}', VghLantern__Section__Ventilation__BaysWords(Number(result.EffectiveBays)))
                           .replace('{reason}', reason);
        }

        if (result.DisSpacedBars === true) {
            var plan  =  VghLantern__Section__Ventilation__PanelArrangement(lantern);
            if (plan && typeof plan.BestCleanBays === 'number') {
                var altTemplate  =  VghLantern__Section__Ventilation__ConfigText(cfg, 'DisSpacedWithCleanAltTemplate');
                if (altTemplate === '') return '[' + CONFIG_LABEL + ' -> DisSpacedWithCleanAltTemplate is missing]';
                return altTemplate.replace('{cleanBays}', VghLantern__Section__Ventilation__BaysWords(plan.BestCleanBays));
            }
            var onlyTemplate  =  VghLantern__Section__Ventilation__ConfigText(cfg, 'DisSpacedOnlyTemplate');
            if (onlyTemplate === '') return '[' + CONFIG_LABEL + ' -> DisSpacedOnlyTemplate is missing]';
            return onlyTemplate;
        }

        return '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply the Arrangement Planner's Set-Out Mode and Bays
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__ApplyArrangement(lantern, options) {
        if (!lantern || !VghLantern__Section__Ventilation__HasVent(lantern)) return;

        var arrangeFn  =  VghLantern__Section__Ventilation__ArrangementFn();
        if (!arrangeFn) return;

        var plan  =  null;
        try {
            plan  =  arrangeFn(lantern, null, options || {}, VghLantern__Section__Ventilation__Rules());
        } catch (e) {
            console.warn('[VghLantern__Section__Ventilation] Roof vent arrangement planner threw:', e);
            return;
        }
        if (!plan || !plan.Matched) return;

        var barsBlock  =  lantern[BARS_BLOCK];
        if (barsBlock && plan.SetOutMode && barsBlock[FIELD_SETOUT_MODE] !== plan.SetOutMode) {
            barsBlock[FIELD_SETOUT_MODE]  =  plan.SetOutMode;
        }

        var ventBlock  =  lantern[VENT_BLOCK];
        if (ventBlock && typeof plan.VentBays === 'number' && ventBlock[FIELD_BAYS] !== plan.VentBays) {
            ventBlock[FIELD_BAYS]  =  plan.VentBays;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | After Any Ventilation Control Is Written
    // ------------------------------------------------------------
    // Stores the side actually used, so a single side the lantern's shape no
    // longer has is put right at the next Ventilation change (contract v1.1).
    function VghLantern__Section__Ventilation__AfterVentWrite(lantern) {
        var block  =  lantern ? lantern[VENT_BLOCK] : null;
        if (!block || !(FIELD_SIDES in block)) return;

        var used  =  VghLantern__Section__Ventilation__SideUsed(block[FIELD_SIDES], VghLantern__Section__Ventilation__LongAxis(lantern));
        if (block[FIELD_SIDES] !== used) block[FIELD_SIDES]  =  used;
    }
    // ------------------------------------------------------------


    // FUNCTION | After the Roof Vent Card Is Written
    // ------------------------------------------------------------
    // From No Vent (or a legacy unchosen '') to a vent: the Vale standard set
    // from config (R1), then aligned to the cleanest set-out mode and bay count
    // (preferring even-spaced 2 Bays over awkward dis-spaced triples).
    // Back to No Vent: the Detail Library version recorded for the vent goes
    // with it. Between the two vents: keeps the user's bays when still valid,
    // or aligns cleanly if the new opener's minimum width requires it.
    function VghLantern__Section__Ventilation__AfterOpenerWrite(lantern, previousValue, nextValue) {
        var block  =  lantern ? lantern[VENT_BLOCK] : null;
        if (!block) return;

        var wasVent  =  previousValue === OPENER_ETR || previousValue === OPENER_MANUAL;
        var isVent   =  nextValue === OPENER_ETR || nextValue === OPENER_MANUAL;

        if (!wasVent && isVent) {
            var standard  =  VghLantern__Section__Ventilation__Config().StandardSet || {};
            if (typeof standard.VentBays === 'number')     block[FIELD_BAYS]      =  standard.VentBays;
            if (typeof standard.VentsPerSide === 'number') block[FIELD_PER_SIDE]  =  standard.VentsPerSide;
            if (typeof standard.VentSides === 'string')    block[FIELD_SIDES]     =  standard.VentSides;
            VghLantern__Section__Ventilation__ApplyArrangement(lantern, { Intent : 'auto' });
        } else if (wasVent && isVent) {
            var prevCopy   =  Object.assign({}, lantern);
            var prevBlock  =  Object.assign({}, block);
            prevBlock[FIELD_OPENER]  =  previousValue;
            prevCopy[VENT_BLOCK]     =  prevBlock;
            var prevSolved  =  VghLantern__Section__Ventilation__SolvePlacement(prevCopy, null, null);
            var prevDisSpaced  =  !!(prevSolved && prevSolved.Enabled === true && prevSolved.DisSpacedBars === true);
            VghLantern__Section__Ventilation__ApplyArrangement(lantern, { Intent : 'opener', PreviousDisSpaced : prevDisSpaced });
        }

        if (nextValue === OPENER_NONE && FIELD_DL_VERSION in block) {
            delete block[FIELD_DL_VERSION];
        }

        VghLantern__Section__Ventilation__AfterVentWrite(lantern);
    }
    // ------------------------------------------------------------


    // FUNCTION | After the Vent Bays Pill Is Written
    // ------------------------------------------------------------
    // Aligns Bar Central / Panel Central so 1 Bay, 2 Bays and 3 Bays can each
    // cycle onto their matching ridge-centre parity, preferring even glaze bars
    // and allowing explicit override onto a dis-spaced arrangement when asked.
    function VghLantern__Section__Ventilation__AfterBaysWrite(lantern, previousValue, nextValue) {
        VghLantern__Section__Ventilation__ApplyArrangement(lantern, {
            Intent        : 'bays',
            RequestedBays : Number(nextValue)
        });
        VghLantern__Section__Ventilation__AfterVentWrite(lantern);
    }
    // ------------------------------------------------------------


    // FUNCTION | After the Vents Per Side Pill Is Written
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__AfterPerSideWrite(lantern) {
        VghLantern__Section__Ventilation__ApplyArrangement(lantern, { Intent : 'perSide' });
        VghLantern__Section__Ventilation__AfterVentWrite(lantern);
    }
    // ------------------------------------------------------------


    // FUNCTION | Does This Field Change Ridge Length or Glaze Bar Pitch?
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__IsGeometrySyncField(fieldName) {
        return GEOMETRY_SYNC_FIELDS.indexOf(fieldName) >= 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Active Vent Currently Dis-Spacing Any Glaze Bars?
    // ------------------------------------------------------------
    function VghLantern__Section__Ventilation__IsCurrentlyDisSpaced(lantern) {
        if (!lantern || !VghLantern__Section__Ventilation__HasVent(lantern)) return false;
        var solved  =  VghLantern__Section__Ventilation__SolvePlacement(lantern, null, null);
        return !!(solved && solved.Enabled === true && solved.DisSpacedBars === true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Re-Sync an Active Vent After a Size or Target Spacing Write
    // ------------------------------------------------------------
    // Keeps glaze bars even across ridge-pane parity transitions while resizing,
    // while preserving an explicit dis-spaced override the user already chose.
    function VghLantern__Section__Ventilation__AfterGeometryFieldWrite(lantern, previousDisSpaced) {
        if (!lantern || !VghLantern__Section__Ventilation__HasVent(lantern)) return;
        VghLantern__Section__Ventilation__ApplyArrangement(lantern, {
            Intent            : 'resize',
            PreviousDisSpaced : previousDisSpaced === true
        });
        VghLantern__Section__Ventilation__AfterVentWrite(lantern);
    }
    // ------------------------------------------------------------


    // FUNCTION | Record the Detail Library Version a Lantern's Vents Use
    // ------------------------------------------------------------
    // R16: each saved lantern records the vent version it was built from. The
    // caller passes the stamp the shared runtime read from the bundle
    // (Na__DlSsot__ReadVersionStamp); FetchedOn is added here. Returns true
    // when the stored record changed, so the caller saves only then. A lantern
    // without a vent records nothing.
    function VghLantern__Section__Ventilation__RecordDetailLibraryVersion(lantern, stamp, fetchedOnIso) {
        var block  =  lantern ? lantern[VENT_BLOCK] : null;
        if (!block || !stamp || !VghLantern__Section__Ventilation__HasVent(lantern)) return false;

        var stored  =  block[FIELD_DL_VERSION];
        if (stored && stored.ValeId === String(stamp.ValeId || '') && stored.ContentSha256 === String(stamp.ContentSha256 || '')) {
            return false;
        }

        block[FIELD_DL_VERSION]  =  {
            ValeId        : String(stamp.ValeId || ''),
            ContentSha256 : String(stamp.ContentSha256 || ''),
            ApprovedOn    : String(stamp.ApprovedOn || ''),
            Status        : String(stamp.Status || ''),
            FetchedOn     : String(fetchedOnIso || new Date().toISOString())
        };
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Descriptor Builder
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Ventilation Control Descriptors
    // ------------------------------------------------------------
    // Every control is gated by the same CommitCheck. On a pyramid the vent
    // cards grey, the controls under them hide (DisabledWhen stays on them as
    // the second line) and the note shows once, under the cards. The
    // descriptors only name the hooks: the control panel
    // runs them (VghLantern__LanternEditor__ControlPanel CommitValue).
    function VghLantern__Section__Ventilation__Build(lantern) {
        var sideOptions  =  [ { Value : SIDE_BOTH, Label : 'Both Sides', Disabled : false } ];
        var singles      =  SIDES_FOR_AXIS[VghLantern__Section__Ventilation__LongAxis(lantern)];
        for (var i = 0; i < singles.length; i++) {
            sideOptions.push({ Value : singles[i].Value, Label : singles[i].Label, Disabled : false });
        }

        return [
            {
                Key           : 'ventOpener',
                Type          : 'cards',
                Label         : 'Roof Vent',
                Block         : VENT_BLOCK,
                Field         : FIELD_OPENER,
                OptionsSource : 'roofVentOpeners',
                AllowEmpty    : false,                               // <-- No Vent is a card of its own, never a blank one
                CardLayout    : 'diagram',
                SelectedTick  : true,
                DisabledValuesWhen : VghLantern__Section__Ventilation__PyramidVentValues,   // <-- No Vent always pressable (R8)
                StatusWhen    : VghLantern__Section__Ventilation__PyramidNote,         // <-- The section's one pyramid note
                CommitCheck   : VghLantern__Section__Ventilation__CheckCandidate,
                AfterWrite    : VghLantern__Section__Ventilation__AfterOpenerWrite
            },
            {
                Key           : 'ventRainSensor',
                Type          : 'segmented',
                Label         : 'Rain Sensor & Thermostat',
                Block         : VENT_BLOCK,
                Field         : FIELD_SENSOR,
                Options       : [
                    { Value : 'on',  Label : 'Fitted',        Disabled : false },
                    { Value : 'off', Label : 'Actuator Only', Disabled : false }
                ],
                VisibleWhen   : function(lantern) {
                    return VghLantern__Section__Ventilation__Opener(lantern) === OPENER_ETR
                        && VghLantern__Section__Ventilation__PyramidNote(lantern) === '';
                },
                DisabledWhen  : VghLantern__Section__Ventilation__PyramidNote,
                CommitCheck   : VghLantern__Section__Ventilation__CheckCandidate,
                AfterWrite    : VghLantern__Section__Ventilation__AfterVentWrite
            },
            {
                Key           : 'ventBays',
                Type          : 'segmented',
                Label         : 'Vent Bays',
                InfoTip       : 'roofVentBays',
                Block         : VENT_BLOCK,
                Field         : FIELD_BAYS,
                Options       : [
                    { Value : 1, Label : '1 Bay',  Disabled : false },
                    { Value : 2, Label : '2 Bays', Disabled : false },
                    { Value : 3, Label : '3 Bays', Disabled : false }
                ],
                VisibleWhen        : VghLantern__Section__Ventilation__ShowsVentControls,
                DisabledWhen       : VghLantern__Section__Ventilation__PyramidNote,
                DisabledValuesWhen : VghLantern__Section__Ventilation__UnavailableBayValues,
                DisplayValue       : VghLantern__Section__Ventilation__DisplayBays,
                AllowSameValueWrite: true,
                StatusWhen         : VghLantern__Section__Ventilation__ForcedBaysStatus,
                CommitCheck        : VghLantern__Section__Ventilation__CheckCandidate,
                AfterWrite         : VghLantern__Section__Ventilation__AfterBaysWrite
            },
            {
                Key           : 'ventsPerSide',
                Type          : 'segmented',
                Label         : 'Vents Per Side',
                InfoTip       : 'roofVentsPerSide',
                Block         : VENT_BLOCK,
                Field         : FIELD_PER_SIDE,
                Options       : [
                    { Value : 1, Label : '1 Per Side', Disabled : false },
                    { Value : 2, Label : '2 Per Side', Disabled : false }
                ],
                VisibleWhen   : VghLantern__Section__Ventilation__ShowsVentControls,
                DisabledWhen  : VghLantern__Section__Ventilation__PyramidNote,
                CommitCheck   : VghLantern__Section__Ventilation__CheckCandidate,
                AfterWrite    : VghLantern__Section__Ventilation__AfterPerSideWrite
            },
            {
                Key           : 'ventSides',                         // <-- LAST in the section (R3)
                Type          : 'segmented',
                Label         : 'Vent Sides',
                InfoTip       : 'roofVentSides',
                Block         : VENT_BLOCK,
                Field         : FIELD_SIDES,
                Options       : sideOptions,
                VisibleWhen   : VghLantern__Section__Ventilation__ShowsVentControls,
                DisabledWhen  : VghLantern__Section__Ventilation__PyramidNote,
                DisplayValue  : VghLantern__Section__Ventilation__DisplaySide,
                CommitCheck   : VghLantern__Section__Ventilation__CheckCandidate,
                AfterWrite    : VghLantern__Section__Ventilation__AfterVentWrite
            }
        ];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__Section__Ventilation__Build                       : VghLantern__Section__Ventilation__Build,
        VghLantern__Section__Ventilation__SolvePlacement              : VghLantern__Section__Ventilation__SolvePlacement,
        VghLantern__Section__Ventilation__CheckCandidate              : VghLantern__Section__Ventilation__CheckCandidate,
        VghLantern__Section__Ventilation__NoteText                    : VghLantern__Section__Ventilation__NoteText,
        VghLantern__Section__Ventilation__SideUsed                    : VghLantern__Section__Ventilation__SideUsed,
        VghLantern__Section__Ventilation__IsGeometrySyncField         : VghLantern__Section__Ventilation__IsGeometrySyncField,
        VghLantern__Section__Ventilation__IsCurrentlyDisSpaced        : VghLantern__Section__Ventilation__IsCurrentlyDisSpaced,
        VghLantern__Section__Ventilation__AfterGeometryFieldWrite     : VghLantern__Section__Ventilation__AfterGeometryFieldWrite,
        VghLantern__Section__Ventilation__RecordDetailLibraryVersion  : VghLantern__Section__Ventilation__RecordDetailLibraryVersion
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__LanternEditor__Section__Ventilation  =  VghLantern__LanternEditor__Section__Ventilation;
