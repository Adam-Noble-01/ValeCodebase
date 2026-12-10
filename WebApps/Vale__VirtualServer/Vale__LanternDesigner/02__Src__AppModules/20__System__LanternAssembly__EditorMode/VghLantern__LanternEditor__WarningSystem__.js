/* =============================================================================
   VGHLANTERN - LANTERN EDITOR | WARNING SYSTEM
   =============================================================================

   FILE       : VghLantern__LanternEditor__WarningSystem__.js
   NAMESPACE  : VghLantern
   MODULE     : System - LanternEditor - WarningSystem
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Evaluate manufacturability rules and surface them in the editor
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - Evaluates the declarative rule table in Na__LanternEditor__Warnings__.json
     against the current lantern and its solved geometry.
   - Measures a small fixed set of METRICS; every threshold lives in config, so a
     manufacturing limit change never means a code change.
   - Also republishes the warnings the SkeletonSolver and GlazeBarLayout produced,
     so the user sees one list rather than hunting the console.
   - The ridge and hip systems contribute too, but by DERIVATION rather than
     republication. Their builders raise the same notes during a 3D build, and
     reading them from a render surface would be wrong twice over: the notes are
     just as true on a lantern nobody has opened in 3D, and two surfaces can be
     alive at once with no reason to agree about which one this panel speaks for.
     So they are re-derived here from the lantern and its skeleton, which is what
     keeps this module a pure function of the configuration.
   - The roof vents (v0.10.16) contribute by the placement solve itself: its
     Errors (a vent that no longer fits after a size or pitch change: R6) and
     its Warnings (pitch below 15 degrees, a remapped side, the Detail Library
     out of reach). The Ventilation panel refuses such a change when it is
     made there; anywhere else this list is where it shows, and an error
     blocks issue.
   - Renders that list into the editor and answers one question the downstream
     modes need: is this configuration safe to issue.

   -----------------------------------------------------------------------------

   WHY A DECLARATIVE TABLE RATHER THAN CODED CHECKS:
   Vale's manufacturing limits change with supplier and glazing spec. Encoding
   them as thirteen `if` statements would mean a code review every time the shop
   floor revises a span. A metric plus an operator plus a config-sourced limit
   moves that revision into JSON where a technician can make it.

   SEVERITY AND ISSUE GATING:
   Severities carry a BlocksIssue flag. The drawing editor and specification mode
   call HasBlockingWarnings() before allowing an issue, which is the single place
   that decision is made.

   ============================================================================= */

// =============================================================================
// REGION | Warning System Module
// =============================================================================

const VghLantern__LanternEditor__WarningSystem = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | CSS Class Names
    // ------------------------------------------------------------
    const CSS_LIST      =  'VghLantern__Warnings__List';
    const CSS_ITEM      =  'VghLantern__Warnings__Item';
    const CSS_BADGE     =  'VghLantern__Warnings__Badge';
    const CSS_MESSAGE   =  'VghLantern__Warnings__Message';
    const CSS_EMPTY     =  'VghLantern__Warnings__Empty';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Severity Keys and Fallbacks
    // ------------------------------------------------------------
    const SEVERITY_ERROR         =  'error';
    const SEVERITY_WARNING       =  'warning';
    const SEVERITY_INFO          =  'info';
    const SEVERITY_USER_WARNING  =  'userWarning';

    const FALLBACK_SEVERITY_RANK  =  2;                                      // <-- Unknown severity sorts with warnings
    const SOLVER_SEVERITY         =  SEVERITY_WARNING;                       // <-- Solver notes are advisory, not blocking
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Lantern Block Names
    // ------------------------------------------------------------
    const BLOCK_DIMENSIONS  =  'Lantern__Dimensions__Config';
    const BLOCK_UPSTAND        =  'Lantern__BuildersUpstandAndBase__Config';
    const BLOCK_BARS        =  'Lantern__GlazingBars__Config';
    const BLOCK_FINIALS     =  'Lantern__Finials__Config';
    const BLOCK_NOTES       =  'Lantern__Notes__Config';
    // ------------------------------------------------------------


    // MODULE VARIABLES | Last Evaluation Result
    // ------------------------------------------------------------
    // Cached so HasBlockingWarnings can answer without re-measuring, and so the
    // drawing editor reads exactly what the user was shown in the editor.
    let VghLantern__WarningSystem__LastEntries  =  [];
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config Access
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get the Warnings Rule Config Block
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__RuleConfig() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader) return {};
        return ConfigLoader.VghLantern__ConfigLoader__GetSection('EditorWarnings') || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Get the Validation Limit Config Block
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__ValidationConfig() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader) return {};
        return ConfigLoader.VghLantern__ConfigLoader__GetSection('Validation') || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Look Up a Severity Definition
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__Severity(severityKey) {
        var ruleCfg     =  VghLantern__WarningSystem__RuleConfig();
        var severities  =  ruleCfg['VghLantern__LanternEditor__Warnings__Config__Severities'] || {};
        return severities[severityKey] || { Label : severityKey, Rank : FALLBACK_SEVERITY_RANK, BlocksIssue : false };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Metric Measurement
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read a Numeric Field from a Lantern Block
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__ReadNumber(lantern, blockKey, fieldKey) {
        var block  =  lantern && lantern[blockKey];
        if (!block) return 0;
        return Number(block[fieldKey]) || 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a Text Field from a Lantern Block
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__ReadText(lantern, blockKey, fieldKey) {
        var block  =  lantern && lantern[blockKey];
        if (!block) return '';
        return String(block[fieldKey] || '');
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Measure the Widest and Narrowest Pane Spacing
    // ------------------------------------------------------------
    // Both slopes are considered together because the shop floor cares about the
    // worst pane on the lantern, not the worst pane per slope.
    function VghLantern__WarningSystem__SpacingRange(barSet) {
        var meta  =  barSet && barSet.Meta;
        if (!meta) return { Min : 0, Max : 0 };

        var candidates  =  [meta.ResolvedLongSpacingMm, meta.ResolvedShortSpacingMm].filter(function(value) {
            return typeof value === 'number' && value > 0;
        });

        if (candidates.length === 0) return { Min : 0, Max : 0 };

        return {
            Min : Math.min.apply(null, candidates),
            Max : Math.max.apply(null, candidates)
        };
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Measure the Largest Single Glazing Pane Area
    // ------------------------------------------------------------
    // Pane area is approximated as the largest slope face divided by its pane
    // count. That is exact for a rectangular slope and slightly conservative on
    // a triangular hip, which is the right direction to err in.
    function VghLantern__WarningSystem__MaxPaneAreaSqM(skeleton, barSet) {
        if (!skeleton || !Array.isArray(skeleton.Faces) || skeleton.Faces.length === 0) return 0;

        var meta       =  (barSet && barSet.Meta) || {};
        var longBars   =  Number(meta.LongSlopeBarCount)  || 0;
        var shortBars  =  Number(meta.ShortSlopeBarCount) || 0;
        var largest    =  0;
        var i, face, isLongSlope, paneCount, paneArea;

        for (i = 0; i < skeleton.Faces.length; i++) {
            face         =  skeleton.Faces[i];
            isLongSlope  =  String(face.SlopeKey || '').indexOf('long') === 0;
            paneCount    =  (isLongSlope ? longBars : shortBars) + 1;
            paneArea     =  (Number(face.AreaSqMm) || 0) / paneCount / 1000000;
            if (paneArea > largest) largest  =  paneArea;
        }

        return largest;
    }
    // ------------------------------------------------------------


    // FUNCTION | Measure Every Metric the Rule Table Can Reference
    // ------------------------------------------------------------
    // One measurement pass per evaluation, so a rule table with a dozen entries
    // does not walk the face list a dozen times.
    function VghLantern__WarningSystem__MeasureMetrics(lantern, skeleton, barSet) {
        var meta     =  (skeleton && skeleton.Meta) || {};
        var spacing  =  VghLantern__WarningSystem__SpacingRange(barSet);

        var finialsOn      =  (lantern && lantern[BLOCK_FINIALS]) ? lantern[BLOCK_FINIALS]['Lantern__Finials__Config__Enabled'] === true : false;
        var finialChosen   =  VghLantern__WarningSystem__ReadText(lantern, BLOCK_FINIALS, 'Lantern__Finials__Config__FinialComponentId') !== '';


        return {
            widthMm                        : VghLantern__WarningSystem__ReadNumber(lantern, BLOCK_DIMENSIONS, 'Lantern__Dimensions__Config__WidthMm'),
            depthMm                        : VghLantern__WarningSystem__ReadNumber(lantern, BLOCK_DIMENSIONS, 'Lantern__Dimensions__Config__DepthMm'),
            upstandHeightMm                   : VghLantern__WarningSystem__ReadNumber(lantern, BLOCK_UPSTAND, 'Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm'),
            upstandThicknessMm                : VghLantern__WarningSystem__ReadNumber(lantern, BLOCK_UPSTAND, 'Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm'),
            frameHeightMm                  : VghLantern__WarningSystem__ReadNumber(lantern, BLOCK_UPSTAND, 'Lantern__BuildersUpstandAndBase__Config__FrameHeightMm'),
            revealWidthMm                  : Number(((skeleton && skeleton.Base) || {}).RevealWidthMm) || 0,
            revealDepthMm                  : Number(((skeleton && skeleton.Base) || {}).RevealDepthMm) || 0,
            pitchDegrees                   : Number(meta.PitchDegrees) || 0,
            overallHeightMm                : Number(meta.OverallHeightMm) || 0,
            minBarSpacingMm                : spacing.Min,
            maxBarSpacingMm                : spacing.Max,
            maxPaneAreaSqM                 : VghLantern__WarningSystem__MaxPaneAreaSqM(skeleton, barSet),
            finialsEnabledWithoutComponent : (finialsOn && !finialChosen) ? 1 : 0
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Rule Evaluation
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve a Rule's Limit Value
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__ResolveLimit(rule) {
        if (typeof rule.LimitValue === 'number') return rule.LimitValue;

        if (rule.LimitField) {
            var validation  =  VghLantern__WarningSystem__ValidationConfig();
            var limit       =  validation[rule.LimitField];
            if (typeof limit === 'number') return limit;
        }

        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compare a Metric Against a Limit
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__Compare(operator, value, limit) {
        if (operator === 'lt')  return value <  limit;
        if (operator === 'lte') return value <= limit;
        if (operator === 'gt')  return value >  limit;
        if (operator === 'gte') return value >= limit;
        if (operator === 'eq')  return value === limit;
        if (operator === 'neq') return value !== limit;
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a Number for a Warning Message
    // ------------------------------------------------------------
    // Areas need decimals to be meaningful; millimetres never do.
    function VghLantern__WarningSystem__FormatValue(value) {
        if (Math.abs(value) < 10 && value !== Math.round(value)) return value.toFixed(2);
        return String(Math.round(value * 10) / 10);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Interpolate the Value and Limit Tokens in a Message
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__BuildMessage(rule, value, limit) {
        var template  =  rule.Message || rule.Key;
        return template
            .replace('{value}', VghLantern__WarningSystem__FormatValue(value))
            .replace('{limit}', VghLantern__WarningSystem__FormatValue(limit));
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect the Warnings the Geometry Modules Already Raised
    // ------------------------------------------------------------
    // The solver and the bar layout both know things the rule table cannot, such
    // as an unsupported roof form. Folding their notes into the same list means
    // the editor has one place to look.
    function VghLantern__WarningSystem__CollectGeometryNotes(skeleton, barSet) {
        var entries  =  [];
        var sources  =  [
            { List : (skeleton && skeleton.Meta && skeleton.Meta.Warnings) || [], Origin : 'solver' },
            { List : (barSet && barSet.Warnings) || [],                            Origin : 'barLayout' }
        ];
        var i, j, source;

        for (i = 0; i < sources.length; i++) {
            source  =  sources[i];
            for (j = 0; j < source.List.length; j++) {
                entries.push({
                    Key      : source.Origin + ':' + j,
                    Severity : SOLVER_SEVERITY,
                    Message  : source.List[j],
                    Origin   : source.Origin
                });
            }
        }

        return entries;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect the Ridge and Hip Notes Worth Surfacing
    // ------------------------------------------------------------
    // The ridge and hip builders raise these during a 3D build, but they are not
    // facts about a BUILD - they are facts about the configuration, and they are
    // just as true on a lantern nobody has opened in 3D yet. So they are derived
    // here from the lantern and its skeleton rather than plumbed out of a render
    // surface, which keeps this module a pure function of the configuration and
    // keeps it right when two surfaces are alive at once.
    //
    // Three things qualify, and one pointedly does not:
    //
    //   HIP TYPE SUBSTITUTED   A lantern specified with a glaze bar hip is DRAWN
    //                          with hip beams, because those profiles do not exist
    //                          yet. What is on screen is not what is specified,
    //                          and nobody should have to remember that.
    //
    //   OVERRIDE CLAMPED       The user asked for a beam depth and did not get it.
    //
    //   DEPTH TABLE MISSING    Without it every beam silently falls back to the
    //                          22.5 degree standard, which looks entirely correct
    //                          and is wrong at every other pitch.
    //
    //   PITCH SNAPPED          NOT surfaced. Snapping to the nearest tabulated row
    //                          is the documented, intended behaviour and would fire
    //                          on most real pitches. It belongs on the
    //                          specification, which quotes the standard built to,
    //                          rather than in a panel whose value depends on being
    //                          worth reading.
    function VghLantern__WarningSystem__CollectRidgeAndHipNotes(lantern, skeleton) {
        var entries  =  [];

        var HipLoader      =  window.VghLantern__AppData__HipSystemLoader;
        var RidgeGeometry  =  window.VghLantern__Geometry__RidgeAssembly;

        if (HipLoader) {
            var build  =  HipLoader.VghLantern__HipSystemLoader__BuildType(lantern);
            if (build && build.WasSubstituted) {
                entries.push({
                    Key      : 'ridgeHip:hipTypeSubstituted',
                    Severity : SEVERITY_WARNING,
                    Message  : build.Message,
                    Origin   : 'ridgeHip'
                });
            }
        }

        if (!RidgeGeometry || !skeleton) return entries;

        var depths  =  RidgeGeometry.VghLantern__RidgeAssembly__DepthResolution(lantern, skeleton);

        if (depths.TableLoaded === false) {
            entries.push({
                Key      : 'ridgeHip:depthTableMissing',
                Severity : SEVERITY_WARNING,
                Message  : 'The ridge and hip timber depth standard could not be read, so both beams are '
                         + 'drawn at the 22.5 degree standard depth whatever the roof pitch.',
                Origin   : 'ridgeHip'
            });
            return entries;
        }

        var clamped  =  [
            { Key : 'ridge', Label : 'Ridge beam', Resolved : depths.Ridge },
            { Key : 'hip',   Label : 'Hip beam',   Resolved : depths.Hip }
        ];
        var i, entry;

        for (i = 0; i < clamped.length; i++) {
            entry  =  clamped[i];
            if (!entry.Resolved || !entry.Resolved.WasClamped) continue;

            entries.push({
                Key      : 'ridgeHip:' + entry.Key + 'DepthClamped',
                Severity : SEVERITY_WARNING,
                Message  : entry.Label + ' depth adjustment of ' + entry.Resolved.RequestedAdjustmentMm
                         + 'mm was limited to ' + entry.Resolved.AdjustmentMm + 'mm, giving a '
                         + entry.Resolved.DepthMm + 'mm beam.',
                Origin   : 'ridgeHip'
            });
        }

        return entries;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect the User-Authored Document Warning, If Any
    // ------------------------------------------------------------
    // Lets staff flag something the rule table cannot know about (e.g. a site
    // access constraint) straight from the Warnings and Comments section. The
    // same field is what the Specification document prints in red, so showing
    // it here too means the editor and the document can never disagree about
    // whether a warning is set.
    function VghLantern__WarningSystem__CollectUserWarning(lantern) {
        var text  =  VghLantern__WarningSystem__ReadText(lantern, BLOCK_NOTES, 'Lantern__Notes__Config__DocumentWarning').trim();
        if (text === '') return [];

        return [{
            Key      : 'userWarning',
            Severity : SEVERITY_USER_WARNING,
            Message  : text,
            Origin   : 'user'
        }];
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect Mixed Joinery Paint Warnings
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__CollectMixedJoineryFinishes(lantern) {
        var FinishSync  =  window.VghLantern__AppUtils__JoineryFinishSync;
        if (!FinishSync) return [];

        var message  =  FinishSync.VghLantern__JoineryFinishSync__MixedFinishMessage(lantern);
        if (!message) return [];

        return [{
            Key      : 'mixedJoineryFinishes',
            Severity : SEVERITY_WARNING,
            Message  : message,
            Origin   : 'finishSync'
        }];
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect Mixed Exterior Finish Warnings
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__CollectMixedExteriorFinishes(lantern) {
        var FinishSync  =  window.VghLantern__AppUtils__JoineryFinishSync;
        if (!FinishSync) return [];

        var message  =  FinishSync.VghLantern__JoineryFinishSync__MixedExteriorFinishMessage(lantern);
        if (!message) return [];

        return [{
            Key      : 'mixedExteriorFinishes',
            Severity : SEVERITY_WARNING,
            Message  : message,
            Origin   : 'finishSync'
        }];
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect the Roof Vent Placement Notes
    // ------------------------------------------------------------
    // The placement solve's own words, codes kept as keys (v0.10.16). Errors
    // are errors, so an unbuildable vent blocks issue; warnings are advisory.
    // The Ventilation section owns the one call into the solve, so the panel's
    // gate and this list can never disagree about a vent.
    function VghLantern__WarningSystem__CollectRoofVentNotes(lantern, skeleton, barSet) {
        var Ventilation  =  window.VghLantern__LanternEditor__Section__Ventilation;
        if (!Ventilation || !skeleton) return [];

        var result   =  Ventilation.VghLantern__Section__Ventilation__SolvePlacement(lantern, skeleton, barSet);
        var entries  =  [];
        var groups   =  [
            { List : (result && result.Errors) || [],   Severity : SEVERITY_ERROR },
            { List : (result && result.Warnings) || [], Severity : SEVERITY_WARNING }
        ];
        var g, i, note;

        for (g = 0; g < groups.length; g++) {
            for (i = 0; i < groups[g].List.length; i++) {
                note  =  groups[g].List[i] || {};
                entries.push({
                    Key      : 'roofVent:' + String(note.Code || 'Note') + ':' + i,
                    Severity : groups[g].Severity,
                    Message  : (typeof Ventilation.VghLantern__Section__Ventilation__NoteText === 'function')
                                 ? Ventilation.VghLantern__Section__Ventilation__NoteText(note)
                                 : String(note.Message || note.Code || ''),
                    Origin   : 'roofVent'
                });
            }
        }

        return entries;
    }
    // ------------------------------------------------------------


    // FUNCTION | Evaluate the Rule Table Against a Lantern
    // ------------------------------------------------------------
    // Returns a severity-sorted entry list and caches it for HasBlockingWarnings.
    function VghLantern__WarningSystem__Evaluate(lantern, skeleton, barSet) {
        if (!lantern) {
            VghLantern__WarningSystem__LastEntries  =  [];
            return [];
        }

        var ruleCfg  =  VghLantern__WarningSystem__RuleConfig();
        var rules    =  ruleCfg['VghLantern__LanternEditor__Warnings__Config__Rules'] || [];
        var metrics  =  VghLantern__WarningSystem__MeasureMetrics(lantern, skeleton, barSet);
        var entries  =  [];
        var i, rule, value, limit;

        for (i = 0; i < rules.length; i++) {
            rule   =  rules[i];
            value  =  metrics[rule.Metric];
            limit  =  VghLantern__WarningSystem__ResolveLimit(rule);

            if (typeof value !== 'number' || limit === null) continue;        // <-- Unknown metric or unresolvable limit: skip, never guess
            if (!VghLantern__WarningSystem__Compare(rule.Operator, value, limit)) continue;

            entries.push({
                Key      : rule.Key,
                Severity : rule.Severity || SEVERITY_WARNING,
                Message  : VghLantern__WarningSystem__BuildMessage(rule, value, limit),
                Origin   : 'rule'
            });
        }

        entries  =  entries.concat(VghLantern__WarningSystem__CollectGeometryNotes(skeleton, barSet));
        entries  =  entries.concat(VghLantern__WarningSystem__CollectRidgeAndHipNotes(lantern, skeleton));
        entries  =  entries.concat(VghLantern__WarningSystem__CollectRoofVentNotes(lantern, skeleton, barSet));
        entries  =  entries.concat(VghLantern__WarningSystem__CollectUserWarning(lantern));
        entries  =  entries.concat(VghLantern__WarningSystem__CollectMixedJoineryFinishes(lantern));
        entries  =  entries.concat(VghLantern__WarningSystem__CollectMixedExteriorFinishes(lantern));

        entries.sort(function(a, b) {
            return VghLantern__WarningSystem__Severity(b.Severity).Rank - VghLantern__WarningSystem__Severity(a.Severity).Rank;
        });

        VghLantern__WarningSystem__LastEntries  =  entries;
        return entries;
    }
    // ------------------------------------------------------------


    // FUNCTION | Report Whether Any Cached Warning Blocks Document Issue
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__HasBlockingWarnings() {
        for (var i = 0; i < VghLantern__WarningSystem__LastEntries.length; i++) {
            if (VghLantern__WarningSystem__Severity(VghLantern__WarningSystem__LastEntries[i].Severity).BlocksIssue === true) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Return the Cached Entry List
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__GetEntries() {
        return VghLantern__WarningSystem__LastEntries.slice();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Rendering
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Escape Text for Safe HTML Interpolation
    // ------------------------------------------------------------
    function VghLantern__WarningSystem__Escape(value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    // ------------------------------------------------------------


    // FUNCTION | Render the Warning List into a Host Element
    // ------------------------------------------------------------
    // Solves and evaluates nothing itself; the caller supplies the geometry it
    // already has, so the warnings can never describe a stale solve.
    function VghLantern__WarningSystem__Render(hostElement, lantern, skeleton, barSet) {
        if (!hostElement) return;

        var entries  =  VghLantern__WarningSystem__Evaluate(lantern, skeleton, barSet);

        if (entries.length === 0) {
            hostElement.innerHTML  =  '<p class="' + CSS_EMPTY + '">No issues - this configuration is manufacturable.</p>';
            return;
        }

        var html  =  '<ul class="' + CSS_LIST + '">';
        var i, entry, severity;

        for (i = 0; i < entries.length; i++) {
            entry     =  entries[i];
            severity  =  VghLantern__WarningSystem__Severity(entry.Severity);

            html  +=  '<li class="' + CSS_ITEM + ' ' + CSS_ITEM + '--' + VghLantern__WarningSystem__Escape(entry.Severity) + '">';
            html  +=      '<span class="' + CSS_BADGE + '">' + VghLantern__WarningSystem__Escape(severity.Label) + '</span>';
            html  +=      '<span class="' + CSS_MESSAGE + '">' + VghLantern__WarningSystem__Escape(entry.Message) + '</span>';
            html  +=  '</li>';
        }

        html  +=  '</ul>';
        hostElement.innerHTML  =  html;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__WarningSystem__Render               : VghLantern__WarningSystem__Render,
        VghLantern__WarningSystem__Evaluate             : VghLantern__WarningSystem__Evaluate,
        VghLantern__WarningSystem__GetEntries           : VghLantern__WarningSystem__GetEntries,
        VghLantern__WarningSystem__HasBlockingWarnings  : VghLantern__WarningSystem__HasBlockingWarnings,
        VghLantern__WarningSystem__SeverityError        : SEVERITY_ERROR,
        VghLantern__WarningSystem__SeverityWarning      : SEVERITY_WARNING,
        VghLantern__WarningSystem__SeverityInfo         : SEVERITY_INFO,
        VghLantern__WarningSystem__SeverityUserWarning  : SEVERITY_USER_WARNING
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__LanternEditor__WarningSystem  =  VghLantern__LanternEditor__WarningSystem;
