/* =============================================================================
   VGHLANTERN - ROOF VENT PLACEMENT
   =============================================================================

   FILE       : VghLantern__Geometry__RoofVentPlacement__.js
   NAMESPACE  : VghLantern
   MODULE     : Geometry - RoofVentPlacement
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Decide where the Detail Library roof vents sit on a lantern
   CREATED    : 08-Dec-2026

   DESCRIPTION:
   - The one place a vent position is decided (placement contract v1.2). Every
     consumer calls this solve: the controls before they commit a change, the
     bar layout and the glazing builder, 3D, the takeoff, drawings and export.
     None of them re-derives a position.
   - Pure and Node-safe: lantern config, solved skeleton, bar set and the rules
     in; a plain object out. No DOM, no three.js, no state.
   - The vent itself is the Detail Library's assembly 44_3001. Its numbers come
     only from the rules (VghLantern__AppData__RoofVentRulesLoader), never typed
     here.

   ---------------------------------------------------------------------------

   THE RIDGE STATIONS (contract 6.2, D5)

   A vent's side edges sit on glaze bars that reach the ridge, it is centred on
   the ridge centre, and its bays are equal. The stations are the long slope bar
   stations strictly inside the ridge ends (the commons) plus the two ridge ends.
   RidgePaneCount is never used: in Mode02 it counts panes the ridge does not
   have.

   THE RIDGE BLOCKS (D26 FINAL, DATUM v1.22: THE STOP IS ON)

   An octagonal ridge block sits on each ridge end, its flats facing along the
   ridge FacetInsetMm from the ridge end point (the ridge system index). With the
   Lantern's Placement__RidgeEndStopsAtRidgeBlock true (the shipped value since
   D26 final), the windows are chosen exactly as before D26, on the ridge ends
   and the commons, and the record's width limits are judged on that station
   width (a ridge end counts, D5, Q14). Then a window edge on a ridge end stops
   at the end station E, where the vent's outermost own part, which stops
   OutermostPartInsetMm inside the outer bar centre (the 44_3001 record, then
   required), meets the block's face:

       E  =  RidgeLength / 2  -  FacetInsetMm  +  OutermostPartInsetMm

   Only that outer bay is narrower: every other bay keeps the lantern's own bar
   centres, so the vent's sash bars and kerb stay on the commons. The vent gives
   the builder its bays (BayWidthsMm, from its Left) and its built width
   (OverallVentWidthMm). The built width must reach the opener's single-bay
   minimum (the record's), else VentTooNarrowAtRidgeBlocks. A common past E
   cannot carry a vent's edge, so the commons are the bar stations strictly
   inside E. With no block relationship to read, the vents are off with
   VentRulesUnavailable, naming the reason. With the switch false E is the ridge
   end itself and the placement is exactly as before D26.

       no common inside the ridge     1 bay, ridge end to ridge end    OnePaneRidge
       one common, on the centre      2 bays, ridge end to ridge end   CentralBarOnly
       two or more                    the requested bays if they centre and pass the
                                      width limits, else the nearest count that does
                                      (tie: the larger)                Centring

   EVERY VENT EDGE ON A BAR (D37, DATUM v1.29)

   A vent's kerb is carried on a lantern bar at each of its edges, ridge to
   eaves, so no glass joint is left without a bar. A vent edge with no bar under
   it (an edge stopped at E in Mode01; any ridge-end edge in Mode02) gets one, on
   that vent's own face only; every other face keeps its standard set-out:

       Mode01   that face's block bar moves to the vent's edge      MoveToVentEdge
       Mode02   a bar is added at the vent's edge                   AddAtVentEdge

   The jack bars stay where they are, so the first jack pane takes the extra
   width and a short ridge edge under the block. Each pane either side of a moved
   or added bar must be at least the bar layout's own minimum pane width
   (GlazeBarLayout's MIN_PANE_WIDTH_MM, read from its API), bar centre to bar
   centre along the eaves (to the eaves corner for an end pane), else the vents
   are refused with VentEdgePaneTooNarrow. With the record's width minimums no
   lantern reaches that refusal: the end bay under a vent is at least 255 mm wide
   and the pane beyond its edge at least 64.8 mm plus a whole pane. It is the
   guard, proved with a fixture record.

   ---------------------------------------------------------------------------

   THE FRAMES

   Detail Library vent frame: SketchUp mm, +X to the right seen from outside, +Y
   back and up the slope, +Z up, the vent drawn on the FRONT slope of its ridge.
   RidgeDatumPointSuMm P is where its 03 - Datum meets the ridge centre plane, and
   is the point the vent turns about when its pitch changes.

   Lantern model frame: mm, Z up, origin the footprint centre at the upstand base,
   Front = -Y, Back = +Y, Left = -X, Right = +X (Lantern note 03).

   MatrixDetailToModel = translate(Q) * R * translate(-P), column-major, det +1:
   Q is the lantern's ridge point at the vent centre on the eaves datum plane;
   R has columns [ r, -o, Z ] where o is the slope's outward horizontal unit
   vector and r = (-o) x Z. Front gives the identity, Back a half turn about Z,
   never a mirror. Pane order and handedness come from real points, because the
   skeleton's 'y' mapper swaps x and y, which is a reflection.

   THE CUT FRAME (contract 6.4)

   Ds stations are measured UP the slope from the eaves datum line (y = 0 in
   GlazingPanelLayout's CutFace frame). The ridge is at L = HalfShort / cos(pitch).
   s values from the rules are measured DOWN the slope from the ridge datum, so a
   station s becomes Ds = L - s.

   ============================================================================= */

// =============================================================================
// REGION | Roof Vent Placement Module
// =============================================================================

var VghLantern__Geometry__RoofVentPlacement = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Codes the Consumers Switch On (contract section 3)
    // ------------------------------------------------------------
    var ERR_WIDTH_BELOW_MIN      =  'VentWidthBelowMin';
    var ERR_WIDTH_ABOVE_MAX      =  'VentWidthAboveMax';
    var ERR_BAYS_EXCEED          =  'VentBaysExceedRidgePanes';
    var ERR_PER_SIDE_NO_FIT      =  'VentsPerSideDoNotFit';
    var ERR_SLOPE_TOO_SHORT      =  'VentSlopeTooShort';                       // <-- Requested of the MANAGER: the kerb would run past the eaves
    var ERR_OVER_TRANSOM         =  'VentOverTransom';                         // <-- Requested of the MANAGER: the horizontal transom crosses the vent
    var ERR_TOO_NARROW_AT_BLOCKS =  'VentTooNarrowAtRidgeBlocks';              // <-- D26 final: stopped at the ridge blocks, under the opener's single-bay minimum
    var ERR_EDGE_PANE_TOO_NARROW =  'VentEdgePaneTooNarrow';                   // <-- D37: the bar at a vent edge would leave a pane under the bar layout's minimum
    var ERR_OPENER_NOT_OFFERED   =  'VentOpenerNotOffered';                    // <-- D41: the opener itself (not in the record's options, or no minimum for it)

    var WARN_PITCH_BELOW         =  'VentPitchBelow15';
    var WARN_RULES_UNAVAILABLE   =  'VentRulesUnavailable';
    var WARN_SIDE_REMAPPED       =  'VentSideRemapped';

    var FORCED_ONE_PANE          =  'OnePaneRidge';
    var FORCED_CENTRAL_BAR       =  'CentralBarOnly';
    var FORCED_CENTRING          =  'Centring';

    var CHANGE_STOP              =  'Stop';
    var CHANGE_REMOVE            =  'Remove';                                  // <-- Into eaves: the bar under the vent has nothing left below the kerb
    var CHANGE_TRIM              =  'TrimOverride';
    var CHANGE_MOVE              =  'MoveToVentEdge';                          // <-- D37, Mode01: the face's block bar moves to the vent's edge
    var CHANGE_ADD               =  'AddAtVentEdge';                           // <-- D37, Mode02: a bar is added at the vent's edge
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Where the Bar Layout's Minimum Pane Width Is Read (D37)
    // ------------------------------------------------------------
    var BAR_LAYOUT           =  'VghLantern__Geometry__GlazeBarLayout';
    var KEY_MIN_PANE         =  'VGHLANTERN__GLAZEBAR__MIN_PANE_WIDTH_MM';
    var EDGE_BAR_ID_PART     =  '_ventedge_';                              // <-- An added bar's id: 'bar_<slopeKey>_ventedge_<n|p>', one per ridge end of a face
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Design Block Keys (contract section 1)
    // ------------------------------------------------------------
    var BLOCK            =  'Lantern__Ventilation__Config';
    var KEY_OPENER       =  BLOCK + '__OpenerType';
    var KEY_BAYS         =  BLOCK + '__VentBays';
    var KEY_SENSORS      =  BLOCK + '__RainSensorAndThermostat';
    var KEY_PER_SIDE     =  BLOCK + '__VentsPerSide';
    var KEY_SIDES        =  BLOCK + '__VentSides';
    var KEY_TRIM_OPTION  =  'Lantern__GlazingBars__Config__TrimOptionId';
    var KEY_TRANSOM      =  'Lantern__GlazingBars__Config__HorizontalTransomEnabled';
    var KEY_BARS_BLOCK   =  'Lantern__GlazingBars__Config';
    var KEY_SETOUT_MODE  =  'Lantern__GlazingBars__Config__SetOutMode';
    var SETOUT_MODES     =  [ 'Mode01', 'Mode02' ];
    var KEY_OUT_FINISH   =  'Lantern__FinishAndGlazing__Config__FrameFinish';
    var KEY_IN_FINISH    =  'Lantern__FinishAndGlazing__Config__JoineryPaintFinish';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Where the Ridge Block's Size Is Read (D26)
    // ------------------------------------------------------------
    var RIDGE_LOADER         =  'VghLantern__AppData__RidgeSystemLoader';
    var RIDGE_BLOCK_FN       =  'VghLantern__RidgeSystemLoader__BlockRelationship';
    var KEY_FACET_INSET      =  'FacetInsetMm';                            // <-- Half the block's across-flats: the flat face along the ridge
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Sides
    // ------------------------------------------------------------
    // Each side's outward horizontal unit vector in model space and its id
    // letter. 'short-' is the -v long slope: Front when the ridge runs along X,
    // Left when it runs along Y (the 'y' mapper puts v on model X).
    var SIDES  =  {
        front : { Outward : [ 0, -1, 0 ], Letter : 'F', SlopeKey : 'short-', LongAxis : 'x' },
        back  : { Outward : [ 0,  1, 0 ], Letter : 'B', SlopeKey : 'short+', LongAxis : 'x' },
        left  : { Outward : [-1,  0, 0 ], Letter : 'L', SlopeKey : 'short-', LongAxis : 'y' },
        right : { Outward : [ 1,  0, 0 ], Letter : 'R', SlopeKey : 'short+', LongAxis : 'y' }
    };
    var REMAP_SIDE  =  { front : 'left', back : 'right', left : 'front', right : 'back' };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Coded Message
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__Msg(code, message, detail) {
        return { Code : code, Message : message, Detail : detail || {} };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Round for Messages
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__Mm(value) {
        return Math.round(value);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Bay Count in Words
    // ------------------------------------------------------------
    // '1 bay', '2 bays': every message that names a count reads right (POST 09).
    function VghLantern__RoofVentPlacement__BaysText(count) {
        return count + (Number(count) === 1 ? ' bay' : ' bays');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cross Product
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__Cross(a, b) {
        return [ a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0] ];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Ventilation Block, or an Empty One
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__Block(lantern) {
        return (lantern && lantern[BLOCK] && typeof lantern[BLOCK] === 'object') ? lantern[BLOCK] : {};
    }
    // ------------------------------------------------------------


    // FUNCTION | Has the Design Asked for Vents?
    // ------------------------------------------------------------
    // Needs no rules, so the controls can grey or show the cards before the
    // Detail Library has answered.
    function VghLantern__RoofVentPlacement__IsVentRequested(lantern) {
        var opener  =  String(VghLantern__RoofVentPlacement__Block(lantern)[KEY_OPENER] || '').toLowerCase();
        return opener !== '' && opener !== 'none';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Rules: Given, or the Loader's, or Null
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__ResolveRules(rules) {
        if (rules) return rules;
        var loader  =  (typeof window !== 'undefined') ? window.VghLantern__AppData__RoofVentRulesLoader : null;
        return loader ? loader.VghLantern__RoofVentRulesLoader__GetRules() : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Why the Rules Are Missing (the Loader's Own Words)
    // ------------------------------------------------------------
    // 'not signed in', a network error, or 'The roof vent rules are incomplete:
    // <key>.' when the config or the record lacks a key. Empty when unknown.
    function VghLantern__RoofVentPlacement__RulesReason() {
        var loader  =  (typeof window !== 'undefined') ? window.VghLantern__AppData__RoofVentRulesLoader : null;
        var status  =  (loader && typeof loader.VghLantern__RoofVentRulesLoader__GetStatus === 'function')
            ? loader.VghLantern__RoofVentRulesLoader__GetStatus() : null;
        return (status && status.Reason) ? String(status.Reason) : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | s0: the Ridge Datum Down to the Top Rail Back
    // ------------------------------------------------------------
    // s0(theta) = (DTimberMm + SoffitDepthMm sin theta) / cos theta, both numbers
    // from the rules (SetOut__RidgeDatumS0). 48.9466 mm at 22.5 degrees.
    function VghLantern__RoofVentPlacement__S0(rules, pitchRad) {
        var c  =  rules.RidgeDatumS0;
        return (c.DTimberMm + c.SoffitDepthMm * Math.sin(pitchRad)) / Math.cos(pitchRad);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Lantern Finish Name to Its MAT Code (R11)
    // ------------------------------------------------------------
    // Looks the name up in the Lantern's own palette (Na__PbrMaterials__Config)
    // so the vent host can recolour aluminium and timber by slot. '' when the
    // palette is not loaded.
    function VghLantern__RoofVentPlacement__FinishMat(listKey, name) {
        var sm   =  (typeof window !== 'undefined') ? window.VghLantern__AppCore__StateManager : null;
        var cfg  =  (sm && sm.VghLantern__StateManager__GetAppConfig) ? sm.VghLantern__StateManager__GetAppConfig() : null;
        var pal  =  cfg && cfg.VghLantern__PbrMaterials__Config;
        var list =  (pal && Array.isArray(pal[listKey])) ? pal[listKey] : [];
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i] && list[i].Name === name) return list[i].MatCode || '';
        }
        return '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Ridge Stations and Windows
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Bar Set the Vents Are Placed Over
    // ------------------------------------------------------------
    // The caller's own bar set when it passes one. Otherwise the bar layout's
    // LayoutBase: the very bars GlazeBarLayout__Layout builds (transoms and the
    // trimmed end pane included) before any vent change, so Solve(lantern) and
    // Solve(lantern, skeleton, barSet) always agree (VALIDATOR V1, POST 09).
    // Never a second division of the ridge here. LayoutBase applies no vent,
    // so the bar layout never calls this solve back from it.
    function VghLantern__RoofVentPlacement__BarSet(skeleton, barSet, lantern) {
        if (barSet && barSet.SetOut && Array.isArray(barSet.SetOut.LongAxisStationsMm)) return barSet;

        var Bars  =  (typeof window !== 'undefined') ? window.VghLantern__Geometry__GlazeBarLayout : null;
        if (!Bars || !Bars.VghLantern__GlazeBarLayout__LayoutBase) return null;
        return Bars.VghLantern__GlazeBarLayout__LayoutBase(skeleton, lantern);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Index of a Station in the Bar Layout's Own Order
    // ------------------------------------------------------------
    // Bar ids are 'bar_<slopeKey>_<index>' with the index into the bar layout's
    // station array as IT ordered it; -1 when no bar sits there (a Mode02 ridge
    // end).
    function VghLantern__RoofVentPlacement__BarIndexAt(stations, value, tol) {
        var i;
        for (i = 0; i < stations.length; i++) {
            if (Math.abs(stations[i] - value) <= tol) return i;
        }
        return -1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Are the Bays of a Window Equal?
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__EqualBays(S, start, bays, tol) {
        var first  =  S[start + 1] - S[start];
        var k;
        for (k = 1; k < bays; k++) {
            if (Math.abs((S[start + k + 1] - S[start + k]) - first) > tol) return false;
        }
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Width Check Against the Rules
    // ------------------------------------------------------------
    // Returns '' or the error code. Bay counts the rules do not list fail as
    // VentBaysExceedRidgePanes; an opener with no minimum in the row fails as
    // VentOpenerNotOffered (D41: the opener's own fault, not the bays').
    function VghLantern__RoofVentPlacement__WidthCode(widthMm, bays, opener, rules) {
        var minEntry  =  rules.MinOverallWidthMmByBays[String(bays)];
        if (!minEntry) return ERR_BAYS_EXCEED;
        if (typeof minEntry[opener] !== 'number') return ERR_OPENER_NOT_OFFERED;
        if (widthMm < minEntry[opener] - 1e-6) return ERR_WIDTH_BELOW_MIN;
        if (widthMm > rules.MaxOverallWidthMm + 1e-6) return ERR_WIDTH_ABOVE_MAX;
        return '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Window Object from Station Indices
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__Window(S, start, bays, opener, rules) {
        var stations  =  S.slice(start, start + bays + 1);
        var width     =  stations[stations.length - 1] - stations[0];
        return {
            Start      : start,
            End        : start + bays,
            Bays       : bays,
            StationsMm : stations,
            WidthMm    : width,
            CentreMm   : (stations[0] + stations[stations.length - 1]) / 2,
            Code       : VghLantern__RoofVentPlacement__WidthCode(width, bays, opener, rules)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Built Window: Edges on a Ridge End Stop at the Block (D26 Final)
    // ------------------------------------------------------------
    // The window as chosen (on the ridge ends) keeps its indices, its bay count
    // and its station width; an edge on a ridge end moves to the end station
    // ctx.BuiltEndMm, so only that outer bay is narrower. With the switch off
    // BuiltEndMm is the ridge end and the window comes back unchanged.
    function VghLantern__RoofVentPlacement__BuiltWindow(window_, ctx) {
        var tol       =  ctx.Rules.Placement.StationToleranceMm;
        var half      =  ctx.RidgeHalfMm;
        var stations  =  window_.StationsMm.map(function(s) {
            if (Math.abs(s - half) <= tol) return  ctx.BuiltEndMm;
            if (Math.abs(s + half) <= tol) return -ctx.BuiltEndMm;
            return s;
        });
        var bays  =  [];
        var i;
        for (i = 0; i + 1 < stations.length; i++) bays.push(stations[i + 1] - stations[i]);
        var width  =  stations[stations.length - 1] - stations[0];
        return {
            Start          : window_.Start,
            End            : window_.End,
            Bays           : window_.Bays,
            StationsMm     : stations,
            WidthMm        : width,                                          // <-- Built: across the outer bar centres the vent is made to
            StationWidthMm : window_.WidthMm,                                // <-- As chosen: the width the record's limits were judged on
            BayWidthsMm    : bays,                                           // <-- Ascending along the long axis; BuildVent turns them to the vent's own Left to Right
            CentreMm       : (stations[0] + stations[stations.length - 1]) / 2,
            Code           : window_.Code
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Hinge Stations of One Vent (SetOut__Hinges)
    // ------------------------------------------------------------
    // The builder's own rule, from the record: with W the built width, a hinge
    // at -W/2 + i and W/2 - i, i = min(CornerInsetMm, W/2 - CornerEndClearMm),
    // and, for a bay count listed in MiddleHingeBays, one at the centre of the
    // middle bay (from the bays as built; 0 with equal bays). Each hinge's lead
    // bay along the ridge is station +/- (LeafLengthMm / 2 + BayEndClearMm).
    // Stations run from the vent's own Left (detail -X); LongAxisMm is the same
    // point in model mm along the long axis. Each station carries its kerb leaf
    // posed at this pitch (LeafEnvelopeModelMm, D29 v1.47 and v1.49), null when the record
    // has no envelope.
    function VghLantern__RoofVentPlacement__Hinges(hingeRules, window_, bayWidthsFromLeft, detailXSign, pose) {
        if (!hingeRules) return null;
        var width  =  window_.WidthMm;
        var half   =  width / 2;
        var bays   =  window_.Bays;
        var inset  =  Math.min(hingeRules.CornerInsetMm, half - hingeRules.CornerEndClearMm);
        var xs     =  [ -half + inset ];
        if (hingeRules.MiddleHingeBays.indexOf(bays) >= 0 && bays % 2 === 1) {
            var widths  =  (bayWidthsFromLeft || []).slice();
            var i, x = -half, mid = (bays - 1) / 2;
            for (i = 0; i < bays; i++) if (typeof widths[i] !== 'number') widths[i] = width / bays;   // <-- Equal bays when no list is sent
            for (i = 0; i < mid; i++) x += widths[i];
            xs.push(x + widths[mid] / 2);
        }
        xs.push(half - inset);
        var bayHalf  =  hingeRules.LeafLengthMm / 2 + hingeRules.BayEndClearMm;
        return {
            KerbLeafValeId  : hingeRules.KerbLeafValeId,
            LeafLengthMm    : hingeRules.LeafLengthMm,
            LeafClearMm     : hingeRules.LeafClearMm,                         // <-- Lead and capping stay this clear of the leaf
            BayHalfLengthMm : bayHalf,
            Stations        : xs.map(function(xd) {
                var along  =  window_.CentreMm + detailXSign * xd;
                return { DetailXMm : xd, LongAxisMm : along, LongAxisBayMm : [ along - bayHalf, along + bayHalf ],
                         LeafEnvelopeModelMm : VghLantern__RoofVentPlacement__LeafEnvelope(hingeRules.LeafEnvelope, pose, xd) };
            })
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Kerb Leaf at One Hinge Station, Posed at This Pitch (D29 v1.47 and v1.49)
    // ------------------------------------------------------------
    // The builder's own rule (HingeLeafInVentFrame): the leaf turns and slides
    // rigidly with the vent, so at pitch theta every point of it sits at
    // a + ds down the slope and keeps its height h over the 03 - Datum, where
    // ds = s0(theta) - s0(canonical) is the vent's slide down the slope. a runs
    // down the slope from the ridge datum point P, h square to the slope,
    // outward. The leaf is a straight extrusion along the ridge, so its section
    // (the record's ordered outline) is posed at both ends of its extent from
    // the station, in the Detail Library frame at this pitch, then taken to the
    // model by the vent's own matrix, so P lands on RidgePointModelMm. Every
    // number comes from the record (SetOut__Hinges.Leaf*): nothing is typed
    // here. Null without them.
    function VghLantern__RoofVentPlacement__LeafEnvelope(leaf, pose, detailXMm) {
        if (!leaf || !pose) return null;
        var c     =  Math.cos(pose.PitchRad);
        var s     =  Math.sin(pose.PitchRad);
        var ds    =  pose.DsMm;
        var P     =  pose.RidgeDatumP;
        var m     =  pose.Matrix;
        var at    =  function(x, a, h) {                                        // <-- Canonical (a, h) at detail x, posed at this pitch, in the model
            return VghLantern__RoofVentPlacement__ApplyMatrix(m, [
                P[0] + x,
                P[1] - (a + ds) * c - h * s,
                P[2] - (a + ds) * s + h * c
            ]);
        };
        var dir   =  function(v) {
            return [
                m[0] * v[0] + m[4] * v[1] + m[8]  * v[2],
                m[1] * v[0] + m[5] * v[1] + m[9]  * v[2],
                m[2] * v[0] + m[6] * v[1] + m[10] * v[2]
            ];
        };
        var along   =  dir([ 1, 0, 0 ]);
        var axis    =  Math.abs(along[0]) > Math.abs(along[1]) ? 0 : 1;         // <-- The model axis the ridge runs along
        var ends    =  [ detailXMm + leaf.AlongRidgeFromStationMm[0], detailXMm + leaf.AlongRidgeFromStationMm[1] ];
        var ringAt  =  function(x) { return leaf.SectionMm.map(function(q) { return at(x, q[0], q[1]); }); };
        var e0      =  at(ends[0], 0, 0)[axis];
        var e1      =  at(ends[1], 0, 0)[axis];
        return {
            TipDownSlopeMm       : leaf.TipDownSlopeMm + ds,                    // <-- From the vent's ridge datum line (through RidgePointModelMm), down this slope
            TopOverDatumMm       : leaf.TopOverDatumMm,                         // <-- The flat leg, square to this slope, outward; unchanged with pitch
            BottomOverDatumMm    : leaf.BottomOverDatumMm,
            SectionMm            : leaf.SectionMm.map(function(q) { return [ q[0] + ds, q[1] ]; }),   // <-- [down-slope, over-datum], the record's order, posed
            LongAxisExtentMm     : [ Math.min(e0, e1), Math.max(e0, e1) ],      // <-- Model mm along the long axis, as LongAxisBayMm
            SectionAtEndsModelMm : [ ringAt(ends[0]), ringAt(ends[1]) ],        // <-- The section at the leaf's detail -X end, then its +X end, model mm
            TipTopModelMm        : at(detailXMm, leaf.TipDownSlopeMm, leaf.TopOverDatumMm),       // <-- The flat leg's tip at the station, model mm
            TipBottomModelMm     : at(detailXMm, leaf.TipDownSlopeMm, leaf.BottomOverDatumMm),
            DownSlopeModel       : dir([ 0, -c, -s ]),                          // <-- Unit vectors in the model
            OverDatumModel       : dir([ 0, -s,  c ]),
            AlongRidgeModel      : along                                        // <-- Detail +X: from the first section to the second
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Lantern's Glass Top Over the Bar Datum (D30)
    // ------------------------------------------------------------
    // Bedding plus unit, read through the glazing panel layout so the vent clears
    // the glass the Lantern actually draws. Null when that module is not loaded:
    // the key is then left off and the builder uses the record's own glass.
    function VghLantern__RoofVentPlacement__HostGlassTopMm() {
        var Glass  =  (typeof window !== 'undefined') ? window.VghLantern__Geometry__GlazingPanelLayout : null;
        if (!Glass || typeof Glass.VghLantern__GlazingPanelLayout__Interface !== 'function') return null;
        var n  =  Glass.VghLantern__GlazingPanelLayout__Interface() || {};
        var top  =  n.BeddingOffsetMm + n.UnitThicknessMm;
        return (typeof top === 'number' && isFinite(top) && top > 0) ? top : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does This Window Move or Add an Edge Glaze Bar?
    // ------------------------------------------------------------
    // Mirrors BuildVent's D37 bar check: an outer edge whose built station has
    // no standard bar under it triggers MoveToVentEdge (Mode01) or AddAtVentEdge
    // (Mode02), pulling the glaze bars out of uniform rhythm on that face.
    function VghLantern__RoofVentPlacement__WindowDisSpacesBars(window_, ctx) {
        var tol    =  ctx.Rules.Placement.StationToleranceMm;
        var built  =  VghLantern__RoofVentPlacement__BuiltWindow(window_, ctx);
        var left   =  built.StationsMm[0];
        var right  =  built.StationsMm[built.StationsMm.length - 1];
        return VghLantern__RoofVentPlacement__BarIndexAt(ctx.BarStations, left, tol) < 0
            || VghLantern__RoofVentPlacement__BarIndexAt(ctx.BarStations, right, tol) < 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Order Bay Counts: Requested First, Then Nearest, Tie Larger
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__BayOrder(allowed, requested) {
        var list  =  allowed.slice();
        list.sort(function(a, b) {
            var da  =  Math.abs(a - requested), db = Math.abs(b - requested);
            if (da !== db) return da - db;
            return b - a;                                                     // <-- Tie: the larger first
        });
        return list;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Failure Code to Report When Nothing Passes
    // ------------------------------------------------------------
    // The requested count's own failure if it centred, else the nearest
    // centring count's, else no centring window at all.
    function VghLantern__RoofVentPlacement__FailCode(candidates, order) {
        var i, j;
        for (i = 0; i < order.length; i++) {
            for (j = 0; j < candidates.length; j++) {
                if (candidates[j].Bays === order[i] && candidates[j].Code) return candidates[j].Code;
            }
        }
        return ERR_BAYS_EXCEED;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | One Vent per Side, Centred on the Ridge (D5)
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__ChooseSingle(ctx) {
        var S        =  ctx.RidgeStations;
        var n        =  S.length;
        var tol      =  ctx.Rules.Placement.StationToleranceMm;
        var commons  =  ctx.Commons;
        var w;

        // FORCED | Small lanterns (R4): ridge end to ridge end.
        if (commons.length === 0) {
            w  =  VghLantern__RoofVentPlacement__Window(S, 0, 1, ctx.Opener, ctx.Rules);
            return { Windows : w.Code ? [] : [ w ], Bays : 1, Reason : FORCED_ONE_PANE, Code : w.Code, Tried : [ w ] };
        }
        if (commons.length === 1 && Math.abs(commons[0]) <= tol) {
            w  =  VghLantern__RoofVentPlacement__Window(S, 0, 2, ctx.Opener, ctx.Rules);
            return { Windows : w.Code ? [] : [ w ], Bays : 2, Reason : FORCED_CENTRAL_BAR, Code : w.Code, Tried : [ w ] };
        }

        // GENERAL | Every allowed count that centres with equal bays.
        var G           =  ctx.GeneralStations;
        var candidates  =  [];
        var b, i, bi;
        for (bi = 0; bi < ctx.Rules.BaysAllowed.length; bi++) {
            b  =  ctx.Rules.BaysAllowed[bi];
            for (i = 0; i + b < G.length; i++) {
                if (Math.abs(G[i] + G[i + b]) > tol) continue;
                if (!VghLantern__RoofVentPlacement__EqualBays(G, i, b, ctx.Rules.Placement.EqualBayToleranceMm)) continue;
                candidates.push(VghLantern__RoofVentPlacement__Window(G, i, b, ctx.Opener, ctx.Rules));
                break;
            }
        }

        var order          =  VghLantern__RoofVentPlacement__BayOrder(ctx.Rules.BaysAllowed, ctx.RequestedBays);
        var cleanFallback  =  null;
        var anyFallback    =  null;
        var k, j, c;
        for (k = 0; k < order.length; k++) {
            for (j = 0; j < candidates.length; j++) {
                c  =  candidates[j];
                if (c.Bays !== order[k] || c.Code) continue;
                if (c.Bays === ctx.RequestedBays) {
                    return {
                        Windows : [ c ],
                        Bays    : c.Bays,
                        Reason  : '',
                        Code    : '',
                        Tried   : candidates
                    };
                }
                if (!anyFallback) anyFallback  =  c;
                if (!cleanFallback && !VghLantern__RoofVentPlacement__WindowDisSpacesBars(c, ctx)) {
                    cleanFallback  =  c;
                }
            }
        }

        var picked  =  cleanFallback || anyFallback;
        if (picked) {
            return {
                Windows : [ picked ],
                Bays    : picked.Bays,
                Reason  : FORCED_CENTRING,
                Code    : '',
                Tried   : candidates
            };
        }

        return { Windows : [], Bays : ctx.RequestedBays, Reason : '', Code : VghLantern__RoofVentPlacement__FailCode(candidates, order), Tried : candidates };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Two Vents per Side, One in Each Half (D6)
    // ------------------------------------------------------------
    // The vent in the higher half sits on the stations nearest that half's
    // centre; its partner is the same window mirrored through the ridge centre.
    // The pair never shares a bar, because the higher window starts strictly
    // past the centre.
    function VghLantern__RoofVentPlacement__ChooseTwo(ctx) {
        var G       =  ctx.GeneralStations;
        var tol     =  ctx.Rules.Placement.StationToleranceMm;
        var target  =  ctx.EndStationMm / 2;                                  // <-- The centre of a half: the ridge end, or with D26 on the block face's end station
        var outer   =  ctx.Rules.Placement.TwoPerSideTieBreak !== 'inner';
        var order   =  VghLantern__RoofVentPlacement__BayOrder(ctx.Rules.BaysAllowed, ctx.RequestedBays);
        var tried   =  [];
        var k, b, i, w, best, dist, bestDist, mi, mj, mirror;

        if (ctx.Commons.length < 2) {
            return { Windows : [], Bays : ctx.RequestedBays, Reason : '', Code : ERR_PER_SIDE_NO_FIT, Tried : tried };
        }

        var cleanFallback  =  null;
        var anyFallback    =  null;
        var pair, pairDisSpaced;
        for (k = 0; k < order.length; k++) {
            b         =  order[k];
            best      =  null;
            bestDist  =  Infinity;
            for (i = 0; i + b < G.length; i++) {
                if (G[i] <= tol) continue;                                    // <-- Starts past the centre: never shares the centre bar
                if (!VghLantern__RoofVentPlacement__EqualBays(G, i, b, ctx.Rules.Placement.EqualBayToleranceMm)) continue;
                w  =  VghLantern__RoofVentPlacement__Window(G, i, b, ctx.Opener, ctx.Rules);
                tried.push(w);
                if (w.Code) continue;
                dist  =  Math.abs(w.CentreMm - target);
                if (dist < bestDist - tol || (Math.abs(dist - bestDist) <= tol && (outer ? w.CentreMm > best.CentreMm : w.CentreMm < best.CentreMm))) {
                    best      =  w;
                    bestDist  =  dist;
                }
            }
            if (!best) continue;

            mi  =  VghLantern__RoofVentPlacement__BarIndexAt(G, -G[best.End], tol);
            mj  =  VghLantern__RoofVentPlacement__BarIndexAt(G, -G[best.Start], tol);
            if (mi < 0 || mj < 0 || mj - mi !== b) continue;                  // <-- No exact mirror: the set-out is not symmetric
            mirror  =  VghLantern__RoofVentPlacement__Window(G, mi, b, ctx.Opener, ctx.Rules);
            pair    =  {
                Windows : [ mirror, best ],                                   // <-- Lower long-axis coordinate first (IndexOnSide 1)
                Bays    : b,
                Reason  : b === ctx.RequestedBays ? '' : FORCED_CENTRING,
                Code    : '',
                Tried   : tried
            };
            if (b === ctx.RequestedBays) return pair;

            if (!anyFallback) anyFallback  =  pair;
            pairDisSpaced  =  VghLantern__RoofVentPlacement__WindowDisSpacesBars(mirror, ctx)
                           || VghLantern__RoofVentPlacement__WindowDisSpacesBars(best, ctx);
            if (!cleanFallback && !pairDisSpaced) cleanFallback  =  pair;
        }

        if (cleanFallback || anyFallback) return cleanFallback || anyFallback;

        return { Windows : [], Bays : ctx.RequestedBays, Reason : '', Code : ERR_PER_SIDE_NO_FIT, Tried : tried };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Matrix
// -----------------------------------------------------------------------------

    // FUNCTION | Detail Library Vent Frame to Lantern Model, Column-Major
    // ------------------------------------------------------------
    // M = translate(Q) * R * translate(-P). R columns: r, -o, Z (see the header).
    function VghLantern__RoofVentPlacement__Matrix(sideKey, ridgePointQ, ridgeDatumP) {
        var o    =  SIDES[sideKey].Outward;
        var up   =  [ -o[0], -o[1], -o[2] ];                                  // <-- Detail +Y: horizontal, towards the ridge
        var z    =  [ 0, 0, 1 ];
        var r    =  VghLantern__RoofVentPlacement__Cross(up, z);              // <-- Detail +X: right, seen from outside
        var P    =  ridgeDatumP, Q = ridgePointQ;

        var t  =  [
            Q[0] - (r[0] * P[0] + up[0] * P[1] + z[0] * P[2]),
            Q[1] - (r[1] * P[0] + up[1] * P[1] + z[1] * P[2]),
            Q[2] - (r[2] * P[0] + up[2] * P[1] + z[2] * P[2])
        ];

        return [
            r[0],  r[1],  r[2],  0,
            up[0], up[1], up[2], 0,
            z[0],  z[1],  z[2],  0,
            t[0],  t[1],  t[2],  1
        ];
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply a Column-Major Matrix to a Point
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__ApplyMatrix(m, p) {
        return [
            m[0] * p[0] + m[4] * p[1] + m[8]  * p[2] + m[12],
            m[1] * p[0] + m[5] * p[1] + m[9]  * p[2] + m[13],
            m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
        ];
    }
    // ------------------------------------------------------------


    // FUNCTION | Determinant of the 3x3 Part
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__Determinant(m) {
        return m[0] * (m[5] * m[10] - m[9] * m[6])
             - m[4] * (m[1] * m[10] - m[9] * m[2])
             + m[8] * (m[1] * m[6]  - m[5] * m[2]);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | One Vent
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Build One Vent Record and Its Bar Changes
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__BuildVent(ctx, sideKey, window_, indexOnSide, isFirst) {
        var side      =  SIDES[sideKey];
        var rules     =  ctx.Rules;
        var tol       =  rules.Placement.StationToleranceMm;
        var id        =  'VNT-' + side.Letter + indexOnSide;
        var centre    =  window_.CentreMm;
        var meta      =  ctx.Skeleton.Meta;

        var ridgePointQ  =  ctx.LongAxis === 'y'
            ? [ 0, centre, meta.RidgeLevelMm ]
            : [ centre, 0, meta.RidgeLevelMm ];
        var matrix  =  VghLantern__RoofVentPlacement__Matrix(sideKey, ridgePointQ, rules.RidgeDatumPointSuMm);

        // -- Bars: flanking (the window's outer stations), under (the inner ones) --
        var barIds   =  [];
        var i, idx;
        for (i = 0; i < window_.StationsMm.length; i++) {
            idx  =  VghLantern__RoofVentPlacement__BarIndexAt(ctx.BarStations, window_.StationsMm[i], tol);
            barIds.push(idx >= 0 ? 'bar_' + side.SlopeKey + '_' + idx : '');
        }

        // -- D37: an edge with no bar under it gets one, on this face only. A bar on the
        //    ridge end of that side (Mode01's block bar) moves to the edge; with none
        //    there (Mode02) a bar is added. Both come first, so the trims find them -----
        var changes  =  [];
        [ 0, barIds.length - 1 ].forEach(function(k) {
            if (barIds[k] !== '') return;
            var edgeMm   =  window_.StationsMm[k];
            var endMm    =  edgeMm < 0 ? -ctx.RidgeHalfMm : ctx.RidgeHalfMm;
            var blockIx  =  VghLantern__RoofVentPlacement__BarIndexAt(ctx.BarStations, endMm, tol);
            barIds[k]  =  blockIx >= 0
                ? 'bar_' + side.SlopeKey + '_' + blockIx
                : 'bar_' + side.SlopeKey + EDGE_BAR_ID_PART + (edgeMm < 0 ? 'n' : 'p');
            changes.push({ BarId : barIds[k], VentId : id, Kind : blockIx >= 0 ? CHANGE_MOVE : CHANGE_ADD,
                           SlopeKey : side.SlopeKey, LongAxisMm : edgeMm, FromLongAxisMm : blockIx >= 0 ? endMm : null,
                           TopDsMm : null, TrimProfileId : null });
        });

        var flankingIds  =  [ barIds[0], barIds[barIds.length - 1] ].filter(function(s) { return s !== ''; });
        var underIds     =  barIds.slice(1, barIds.length - 1).filter(function(s) { return s !== ''; });

        var trimTo       =  rules.TrimOverrideMap[ctx.TrimOptionId] || '';
        underIds.forEach(function(barId) {
            changes.push({ BarId : barId, VentId : id, Kind : ctx.IntoEaves ? CHANGE_REMOVE : CHANGE_STOP,
                           TopDsMm : ctx.IntoEaves ? null : ctx.KerbBottomDsMm, TrimProfileId : null });
        });
        if (trimTo) {
            flankingIds.concat(ctx.IntoEaves ? [] : underIds).forEach(function(barId) {
                changes.push({ BarId : barId, VentId : id, Kind : CHANGE_TRIM, TopDsMm : null, TrimProfileId : trimTo });
            });
        }

        var sensorsOn  =  isFirst && ctx.Opener === 'etr' && ctx.SensorsRequested;

        // -- D26 final: the bays from the vent's own Left (detail -X). Detail +X runs
        //    along the long axis as the matrix's first column says: up the long axis
        //    on the Front and Right slopes, down it on the Back and Left -------------
        var params  =  {
            VentBays              : window_.Bays,
            OverallVentWidthMm    : window_.WidthMm,
            BarCentresMm          : window_.WidthMm / window_.Bays,
            VentUpSlopeMm         : ctx.VentUpSlopeMm,
            IntoEaves             : ctx.IntoEaves ? 'on' : 'off',
            OpenerType            : ctx.Opener,
            ShowSensorsAndControl : sensorsOn ? 'on' : 'off',
            PitchDeg              : ctx.PitchDeg,
            TopRailWidthMm        : rules.ParamDefaults.TopRailWidthMm,
            ExternalFinishMat     : rules.ParamDefaults.ExternalFinishMat,
            InternalFinishMat     : rules.ParamDefaults.InternalFinishMat,
            HardwareFinishMat     : rules.ParamDefaults.HardwareFinishMat
        };
        var bayWidths  =  null;
        if (ctx.RidgeEndStopsAtRidgeBlock && Array.isArray(window_.BayWidthsMm)) {
            var detailXAlong  =  ctx.LongAxis === 'y' ? matrix[1] : matrix[0];
            bayWidths  =  detailXAlong > 0 ? window_.BayWidthsMm.slice() : window_.BayWidthsMm.slice().reverse();
            params.BayWidthsMm  =  bayWidths.slice();
        }
        if (ctx.HostGlassTopMm !== null) params.HostGlassTopMm  =  ctx.HostGlassTopMm;   // <-- D30: the Lantern's own glass top over the bar datum; the builder clears the shut sash off it
        var pitchRad  =  ctx.PitchDeg * Math.PI / 180;
        var leafPose  =  (typeof rules.CanonicalPitchDeg === 'number')
            ? { PitchRad    : pitchRad,
                DsMm        : VghLantern__RoofVentPlacement__S0(rules, pitchRad)
                            - VghLantern__RoofVentPlacement__S0(rules, rules.CanonicalPitchDeg * Math.PI / 180),   // <-- The builder's slide: s0 at this pitch less s0 at the record's own
                RidgeDatumP : rules.RidgeDatumPointSuMm,
                Matrix      : matrix }
            : null;
        var hinges  =  VghLantern__RoofVentPlacement__Hinges(rules.Hinges, window_, bayWidths,
                                                             (ctx.LongAxis === 'y' ? matrix[1] : matrix[0]) > 0 ? 1 : -1, leafPose);

        return {
            Vent : {
                Id                           : id,
                Side                         : sideKey,
                SlopeKey                     : side.SlopeKey,
                IndexOnSide                  : indexOnSide,
                RidgePaneStart               : window_.Start,                 // <-- Pane m lies between RidgeStationsMm[m] and [m + 1]
                RidgePaneEnd                 : window_.End - 1,               // <-- Inclusive
                Bays                         : window_.Bays,
                BarCentresXmm                : window_.StationsMm.slice(),    // <-- Model mm along the long axis, ascending
                BarIds                       : barIds,
                FlankingBarIds               : flankingIds,
                UnderVentBarIds              : underIds,
                LongAxisStartMm              : window_.StationsMm[0],
                LongAxisEndMm                : window_.StationsMm[window_.StationsMm.length - 1],
                LongAxisCentreMm             : centre,
                WidthAcrossOuterBarCentresMm : window_.WidthMm,
                IntoEaves                    : ctx.IntoEaves,
                KerbLengthMm                 : ctx.KerbLengthMm,              // <-- Along the slope from the top rail back: 631, or 645 into eaves
                DetailParams                 : params,
                HostFinishes                 : ctx.HostFinishes,              // <-- R11: the vent host recolours its aluminium and timber slots
                Hinges                       : hinges,                        // <-- Where the builder puts the hinges, for the ridge lead (D29); null when the record has no SetOut__Hinges
                MatrixDetailToModel          : matrix,
                RidgePointModelMm            : ridgePointQ,
                GlazingCut                   : {
                    Slope            : side.SlopeKey,
                    Side             : sideKey,
                    RidgePaneStart   : window_.Start,
                    RidgePaneEnd     : window_.End - 1,
                    LongAxisStartMm  : window_.StationsMm[0],
                    LongAxisEndMm    : window_.StationsMm[window_.StationsMm.length - 1],
                    HeadDsMm         : ctx.HeadDsMm,
                    KerbBottomDsMm   : ctx.KerbBottomDsMm,
                    LowerPaneTopDsMm : ctx.LowerPaneTopDsMm,
                    NoLowerPane      : ctx.IntoEaves
                }
            },
            Changes : changes
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Solve
// -----------------------------------------------------------------------------

    // FUNCTION | Solve Where the Vents Go
    // ------------------------------------------------------------
    // rules may be omitted: the loader's rules are used. skeleton and barSet may
    // be omitted by a caller that has only the lantern: they are solved here.
    function VghLantern__RoofVentPlacement__Solve(lantern, skeleton, barSet, rules) {
        var block   =  VghLantern__RoofVentPlacement__Block(lantern);
        var result  =  {
            Enabled          : false,
            Requested        : VghLantern__RoofVentPlacement__IsVentRequested(lantern),
            RulesLoaded      : false,
            IsPyramid        : false,
            OpenerType       : String(block[KEY_OPENER] || 'none').toLowerCase(),
            PitchDeg         : null,
            LongAxis         : '',
            RidgeLengthMm    : 0,
            RidgeStationsMm  : [],
            RequestedBays    : null,
            EffectiveBays    : null,
            BaysForcedReason : '',
            VentSides        : '',
            VentSidesStored  : block[KEY_SIDES] || '',
            VentsPerSide     : null,
            IntoEaves        : false,
            DisSpacedBars    : false,
            EdgeBarShiftCount : 0,
            Vents            : [],
            BarChanges       : [],
            Errors           : [],
            Warnings         : [],
            DetailLibraryVersion : null
        };

        rules  =  VghLantern__RoofVentPlacement__ResolveRules(rules);
        result.RulesLoaded  =  !!rules;
        if (rules) result.DetailLibraryVersion = rules.VersionStamp || null;

        if (!skeleton && lantern && typeof window !== 'undefined' && window.VghLantern__Geometry__SkeletonSolver) {
            skeleton  =  window.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
        }
        if (!skeleton || !skeleton.Meta) return result;

        var meta      =  skeleton.Meta;
        var pitchDeg  =  meta.PitchDegrees;
        var pitchRad  =  pitchDeg * Math.PI / 180;
        var ridgeHalf =  meta.RidgeLengthMm / 2;
        result.PitchDeg       =  pitchDeg;
        result.LongAxis       =  meta.LongAxis;
        result.RidgeLengthMm  =  meta.RidgeLengthMm;

        // -- R8, a pyramid: the threshold is the Lantern's own config, read through
        //    the rules (POST 15: never a typed number). With no rules nothing is
        //    judged: the vents are off with VentRulesUnavailable, naming the reason.
        result.IsPyramid  =  !!rules && meta.RidgeLengthMm <= rules.Placement.PyramidRidgeLengthMm;

        if (!result.Requested) return result;
        if (!rules) {
            var whyNoRules  =  VghLantern__RoofVentPlacement__RulesReason().replace(/\.\s*$/, '');
            result.Warnings.push(VghLantern__RoofVentPlacement__Msg(WARN_RULES_UNAVAILABLE,
                'The roof vent rules could not be loaded from the Detail Library' + (whyNoRules ? ' (' + whyNoRules + ')' : '') + ', so vents are not shown.',
                { Reason : whyNoRules }));
            return result;
        }
        if (result.IsPyramid) return result;                                 // <-- R8: no ridge, no errors, the cards grey out

        var placement  =  rules.Placement;
        var tol        =  placement.StationToleranceMm;

        // -- The request ------------------------------------------------------------
        var opener  =  result.OpenerType;
        if (rules.OpenerTypes.indexOf(opener) < 0 || !VghLantern__RoofVentPlacement__HasOpenerMinimum(rules, opener)) {
            result.Errors.push(VghLantern__RoofVentPlacement__OpenerNotOffered(opener));   // <-- D41: its own code, words without the stored id
            return result;
        }
        var reqBays  =  Number(block[KEY_BAYS]);
        if (rules.BaysAllowed.indexOf(reqBays) < 0) reqBays = placement.DefaultVentBays;
        var perSide  =  Number(block[KEY_PER_SIDE]);
        if (perSide !== 1 && perSide !== 2) perSide = placement.DefaultVentsPerSide;
        var sidesReq  =  String(block[KEY_SIDES] || placement.DefaultVentSides).toLowerCase();
        if (sidesReq !== 'both' && !SIDES[sidesReq]) sidesReq = placement.DefaultVentSides;

        result.RequestedBays  =  reqBays;
        result.VentsPerSide   =  perSide;

        // -- Sides follow the long slopes (D9) ----------------------------------------
        var longAxis  =  meta.LongAxis === 'y' ? 'y' : 'x';
        var lowSide   =  longAxis === 'y' ? 'left'  : 'front';
        var highSide  =  longAxis === 'y' ? 'right' : 'back';
        var sides;
        if (sidesReq === 'both') {
            sides  =  [ lowSide, highSide ];
        } else if (SIDES[sidesReq].LongAxis === longAxis) {
            sides  =  [ sidesReq ];
        } else {
            result.Warnings.push(VghLantern__RoofVentPlacement__Msg(WARN_SIDE_REMAPPED,
                'This lantern has no ' + sidesReq + ' slope with vents; the ' + REMAP_SIDE[sidesReq] + ' slope is used.',
                { Stored : sidesReq, Used : REMAP_SIDE[sidesReq] }));
            sides  =  [ REMAP_SIDE[sidesReq] ];
        }
        result.VentSides  =  sides.length === 2 ? 'both' : sides[0];

        // -- Pitch (R7) -------------------------------------------------------------
        if (pitchDeg < placement.WarnBelowPitchDeg) {
            result.Warnings.push(VghLantern__RoofVentPlacement__Msg(WARN_PITCH_BELOW,
                'The roof pitch is ' + pitchDeg + ' degrees, below ' + placement.WarnBelowPitchDeg + ': check the vent with the drawing office.',
                { PitchDeg : pitchDeg, WarnBelowPitchDeg : placement.WarnBelowPitchDeg }));
        }

        // -- The ridge ends (D26, a switch): off, a ridge end is a station, as before;
        //    on, a ridge end is a station only at the ridge block's face ------------------
        var endStation  =  ridgeHalf;
        if (placement.RidgeEndStopsAtRidgeBlock === true) {
            var facetInset  =  VghLantern__RoofVentPlacement__RidgeBlockFacetInset();
            if (facetInset === null) {
                result.Warnings.push(VghLantern__RoofVentPlacement__Msg(WARN_RULES_UNAVAILABLE,
                    'The ridge block size could not be read from the ridge system (' + KEY_FACET_INSET + '), so vents are not shown.',
                    { Reason : 'ridge block ' + KEY_FACET_INSET + ' unavailable' }));
                return result;
            }
            var blockFace   =  ridgeHalf - facetInset;                           // <-- The block's flat face, along the ridge from the centre
            endStation      =  blockFace + rules.OutermostPartInsetMm;           // <-- The outer bar centre whose outermost part stops at that face
            result.RidgeEndStopsAtRidgeBlock  =  true;                           // <-- These three keys appear only with the switch on: off, the result is as before D26
            result.RidgeBlockFaceMm           =  blockFace;
            result.RidgeEndStationMm          =  endStation;
            if (endStation <= tol) {
                result.Errors.push(VghLantern__RoofVentPlacement__Msg(ERR_WIDTH_BELOW_MIN,
                    'The ridge is too short for a vent between its ridge blocks. Make the lantern longer or choose No Vent.',
                    { RidgeLengthMm : meta.RidgeLengthMm, RidgeBlockFaceMm : blockFace, RidgeEndStationMm : endStation }));
                return result;
            }
        }

        // -- The stations -------------------------------------------------------------
        barSet  =  VghLantern__RoofVentPlacement__BarSet(skeleton, barSet, lantern);
        if (!barSet) return result;                                          // <-- No bar layout loaded: nothing to place over, so no vents and no errors
        var barStations  =  barSet.SetOut.LongAxisStationsMm;
        var sorted       =  barStations.slice().sort(function(a, b) { return a - b; });
        var commons      =  sorted.filter(function(s) { return Math.abs(s) < endStation - tol; });   // <-- Strictly inside the end stations; with D26 on, a bar nearer the block carries no vent edge
        var choiceS      =  [ -ridgeHalf ].concat(commons, [ ridgeHalf ]);   // <-- D26 final: the windows are chosen, and their limits judged, on the ridge ends
        var barOnEnds    =  VghLantern__RoofVentPlacement__BarIndexAt(barStations, ridgeHalf, tol) >= 0;
        var generalS     =  (barOnEnds || placement.RidgeEndsAreStationsInMode02) ? choiceS : commons.slice();
        result.RidgeStationsMm  =  [ -endStation ].concat(commons, [ endStation ]);   // <-- The built stations: pane m lies between [m] and [m + 1]

        // -- The slope stations, up from the eaves datum (contract 6.4) -------------------
        var halfShort  =  Math.min(meta.EavesHalfWidthMm, meta.EavesHalfDepthMm);
        var slopeLen   =  halfShort / Math.cos(pitchRad);                       // <-- L: eaves datum line to the ridge, on the datum plane
        var s0         =  VghLantern__RoofVentPlacement__S0(rules, pitchRad);
        var kerbStd    =  rules.KerbUpSlopeMm.Total;
        var gap        =  slopeLen - s0 - kerbStd;                              // <-- Eaves datum up to the standard kerb's bottom
        var intoEaves  =  gap < rules.IntoEaves.TriggerWithinMm;
        var kerbLen    =  intoEaves ? rules.IntoEaves.KerbTotalMm : kerbStd;    // <-- Into eaves: the stiles run to 645, the opening stays put
        result.IntoEaves  =  intoEaves;

        if (gap < -rules.IntoEaves.MaxOverrunPastEavesMm) {
            result.Errors.push(VghLantern__RoofVentPlacement__Msg(ERR_SLOPE_TOO_SHORT,
                'The roof slope is too short for a vent: the vent needs ' + VghLantern__RoofVentPlacement__Mm(s0 + kerbStd)
                + ' mm down from the ridge and the slope is ' + VghLantern__RoofVentPlacement__Mm(slopeLen) + ' mm.',
                { SlopeLengthMm : slopeLen, NeededMm : s0 + kerbStd }));
        }

        var kerbBottomDs  =  slopeLen - (s0 + kerbLen);
        var headDs        =  slopeLen - s0;
        var lowerTopDs    =  slopeLen - (s0 + rules.HostPaneUnderVentMm.HeadDs);   // <-- VentUpSlopeMm is always the kerb total, so the rules' 'moves down by VentUpSlopeMm - 631' is zero

        // -- The transom must not cross the vent ------------------------------------------
        var bars  =  Array.isArray(barSet.Bars) ? barSet.Bars : [];
        var ti, transomDs;
        for (ti = 0; ti < bars.length; ti++) {
            if (bars[ti].Role !== 'transom') continue;
            transomDs  =  (bars[ti].Start.z - meta.EavesLevelMm) / Math.sin(pitchRad);   // <-- Skeleton points are { x, y, z }
            if (transomDs > kerbBottomDs - tol) {
                result.Errors.push(VghLantern__RoofVentPlacement__Msg(ERR_OVER_TRANSOM,
                    'The horizontal transom runs through the vent. Turn the transom off or choose No Vent.',
                    { TransomDsMm : transomDs, KerbBottomDsMm : kerbBottomDs }));
                break;
            }
        }

        // -- Choose the windows ------------------------------------------------------------
        var ctx  =  {
            Rules            : rules,
            Skeleton         : skeleton,
            LongAxis         : longAxis,
            Opener           : opener,
            RequestedBays    : reqBays,
            RidgeHalfMm      : ridgeHalf,
            EndStationMm     : ridgeHalf,                                    // <-- The windows are chosen on the ridge ends (D26 final); BuiltWindow stops them at the blocks
            BuiltEndMm       : endStation,                                   // <-- The ridge end, or with D26 on the station whose outermost part meets the block face
            RidgeEndStopsAtRidgeBlock : result.RidgeEndStopsAtRidgeBlock === true,
            RidgeStations    : choiceS,
            GeneralStations  : generalS,
            Commons          : commons,
            BarStations      : barStations,
            PitchDeg         : pitchDeg,
            IntoEaves        : intoEaves,
            VentUpSlopeMm    : kerbStd,
            KerbLengthMm     : kerbLen,
            HeadDsMm         : headDs,
            KerbBottomDsMm   : kerbBottomDs,
            LowerPaneTopDsMm : lowerTopDs,
            SensorsRequested : String(block[KEY_SENSORS] || '').toLowerCase() === 'on',
            TrimOptionId     : VghLantern__RoofVentPlacement__TrimOptionId(lantern),
            HostFinishes     : VghLantern__RoofVentPlacement__HostFinishes(lantern),
            HostGlassTopMm   : VghLantern__RoofVentPlacement__HostGlassTopMm()
        };

        var choice  =  perSide === 2
            ? VghLantern__RoofVentPlacement__ChooseTwo(ctx)
            : VghLantern__RoofVentPlacement__ChooseSingle(ctx);

        result.EffectiveBays     =  choice.Bays;
        result.BaysForcedReason  =  choice.Reason;

        if (choice.Code) {
            result.Errors.push(VghLantern__RoofVentPlacement__ErrorFor(choice, ctx, perSide));
        }
        if (result.Errors.length > 0) return result;                         // <-- Blocked: no vents, no bar changes, no cut

        // -- D26 final: an edge on a ridge end stops at the block; the built width must
        //    still reach the opener's single-bay minimum -------------------------------
        var windows  =  choice.Windows.map(function(w) { return VghLantern__RoofVentPlacement__BuiltWindow(w, ctx); });
        if (result.RidgeEndStopsAtRidgeBlock) {
            var singleMin  =  (rules.MinOverallWidthMmByBays['1'] || {})[opener];
            var narrow     =  windows.filter(function(w) { return !(typeof singleMin === 'number' && w.WidthMm >= singleMin - 1e-6); });
            if (narrow.length > 0) {
                result.Errors.push(VghLantern__RoofVentPlacement__Msg(ERR_TOO_NARROW_AT_BLOCKS,
                    'The vent would be too narrow once it stops at the ridge blocks (' + VghLantern__RoofVentPlacement__Mm(narrow[0].WidthMm)
                    + ' mm; the ' + (opener === 'etr' ? 'ETR' : 'Manual') + ' vent needs at least ' + VghLantern__RoofVentPlacement__Mm(singleMin)
                    + ' mm). Make the lantern longer or choose No Vent.',
                    { BuiltWidthMm : narrow[0].WidthMm, StationWidthMm : narrow[0].StationWidthMm, SingleBayMinMm : singleMin, Opener : opener }));
                return result;
            }
        }

        // -- Build the vents: first side first, lower long coordinate first -----------------
        var s, w, built, first = true, builtAll = [];
        for (s = 0; s < sides.length; s++) {
            for (w = 0; w < windows.length; w++) {
                built  =  VghLantern__RoofVentPlacement__BuildVent(ctx, sides[s], windows[w], w + 1, first);
                first  =  false;
                if (result.RidgeEndStopsAtRidgeBlock) {
                    built.Vent.OutermostPartLongAxisMm  =  [ built.Vent.LongAxisStartMm + rules.OutermostPartInsetMm,
                                                             built.Vent.LongAxisEndMm - rules.OutermostPartInsetMm ];   // <-- D26 on: the outermost own part, never past a ridge block face
                    built.Vent.StationWidthMm  =  windows[w].StationWidthMm;             // <-- The width the record's limits were judged on (a ridge end counts)
                    built.Vent.DetailParams.StationWidthMm  =  windows[w].StationWidthMm; // <-- The builder checks the record's limits on it (agreed key, 0.7.17)
                    built.Vent.BayWidthsMm     =  built.Vent.DetailParams.BayWidthsMm.slice();   // <-- From the vent's own Left, as the builder takes them
                }
                builtAll.push(built);
            }
        }

        // -- D37: every pane either side of a moved or added bar is at least the bar
        //    layout's own minimum, else no vents ---------------------------------------
        var edgePanes  =  VghLantern__RoofVentPlacement__EdgePanes(builtAll, barStations, barSet.SetOut.LongAxisHalfSpanMm, tol);
        if (edgePanes.length > 0) {
            var layout   =  (typeof window !== 'undefined') ? window[BAR_LAYOUT] : null;
            var minPane  =  layout ? layout[KEY_MIN_PANE] : null;
            if (!(typeof minPane === 'number' && minPane > 0)) {
                result.Warnings.push(VghLantern__RoofVentPlacement__Msg(WARN_RULES_UNAVAILABLE,
                    'The minimum pane width of the glaze bar layout could not be read, so vents are not shown.',
                    { Reason : 'glaze bar layout ' + KEY_MIN_PANE + ' unavailable' }));
                return result;
            }
            var tight  =  edgePanes.reduce(function(a, b) { return b.WidthMm < a.WidthMm ? b : a; });
            if (tight.WidthMm < minPane - 1e-6) {
                result.Errors.push(VghLantern__RoofVentPlacement__Msg(ERR_EDGE_PANE_TOO_NARROW,
                    'This vent needs a glaze bar at its edge by the ridge block, which would leave a pane of glass only '
                    + VghLantern__RoofVentPlacement__Mm(tight.WidthMm) + ' mm wide; a pane needs at least '
                    + VghLantern__RoofVentPlacement__Mm(minPane) + ' mm. Choose a wider glaze bar spacing or No Vent.',
                    { VentId : tight.VentId, SlopeKey : tight.SlopeKey, BarLongAxisMm : tight.BarLongAxisMm,
                      PaneWidthMm : tight.WidthMm, MinPaneWidthMm : minPane }));
                return result;
            }
        }

        builtAll.forEach(function(b) {
            result.Vents.push(b.Vent);
            result.BarChanges  =  result.BarChanges.concat(b.Changes);
        });
        var edgeBarShifts  =  result.BarChanges.filter(function(c) {
            return c.Kind === CHANGE_MOVE || c.Kind === CHANGE_ADD;
        }).length;
        result.EdgeBarShiftCount  =  edgeBarShifts;
        result.DisSpacedBars      =  edgeBarShifts > 0;
        result.Enabled            =  result.Vents.length > 0;
        return result;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Panes Either Side of Each Moved or Added Bar (D37)
    // ------------------------------------------------------------
    // Per face: the standard long slope stations, the moved block bars taken off
    // their ridge ends and every moved or added bar put at its vent edge, closed
    // out to the eaves corners. Each such bar gives two panes, bar centre to bar
    // centre along the eaves (an end pane runs to the corner).
    function VghLantern__RoofVentPlacement__EdgePanes(builtAll, stations, halfSpanMm, tol) {
        var byFace  =  {};
        builtAll.forEach(function(b) {
            b.Changes.forEach(function(c) {
                if (c.Kind !== CHANGE_MOVE && c.Kind !== CHANGE_ADD) return;
                if (!byFace[c.SlopeKey]) byFace[c.SlopeKey]  =  [];
                byFace[c.SlopeKey].push(c);
            });
        });
        var panes  =  [];
        Object.keys(byFace).forEach(function(slopeKey) {
            var edges  =  byFace[slopeKey];
            var list   =  stations.filter(function(st) {
                return !edges.some(function(c) { return c.FromLongAxisMm !== null && Math.abs(st - c.FromLongAxisMm) <= tol; });
            }).concat(edges.map(function(c) { return c.LongAxisMm; }));
            list.sort(function(a, b) { return a - b; });
            var chain  =  [ -halfSpanMm ].concat(list, [ halfSpanMm ]);
            edges.forEach(function(c) {
                var k  =  chain.indexOf(c.LongAxisMm);
                panes.push({ VentId : c.VentId, SlopeKey : slopeKey, BarLongAxisMm : c.LongAxisMm, WidthMm : chain[k] - chain[k - 1] });
                panes.push({ VentId : c.VentId, SlopeKey : slopeKey, BarLongAxisMm : c.LongAxisMm, WidthMm : chain[k + 1] - chain[k] });
            });
        });
        return panes;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Blocking Error for a Failed Choice
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__ErrorFor(choice, ctx, perSide) {
        var mm    =  VghLantern__RoofVentPlacement__Mm;
        var tried =  choice.Tried || [];
        var widths=  tried.map(function(t) { return VghLantern__RoofVentPlacement__BaysText(t.Bays) + ' ' + mm(t.WidthMm) + ' mm'; });
        var minE  =  ctx.Rules.MinOverallWidthMmByBays[String(choice.Bays)] || {};
        var detail=  { RequestedBays : ctx.RequestedBays, Opener : ctx.Opener, Tried : widths,
                       MinWidthMm : minE[ctx.Opener], MaxWidthMm : ctx.Rules.MaxOverallWidthMm };

        if (choice.Code === ERR_WIDTH_BELOW_MIN) {
            return VghLantern__RoofVentPlacement__Msg(ERR_WIDTH_BELOW_MIN,
                'The vent would be narrower than the Detail Library allows (' + (widths.join(', ') || 'no window') + '). Make the lantern longer or choose fewer vents.', detail);
        }
        if (choice.Code === ERR_WIDTH_ABOVE_MAX) {
            return VghLantern__RoofVentPlacement__Msg(ERR_WIDTH_ABOVE_MAX,
                'The vent would be wider than ' + mm(ctx.Rules.MaxOverallWidthMm) + ' mm (' + widths.join(', ') + '). Reduce the glaze bar spacing or the vent bays.', detail);
        }
        if (choice.Code === ERR_OPENER_NOT_OFFERED) {
            return VghLantern__RoofVentPlacement__OpenerNotOffered(ctx.Opener);
        }
        if (choice.Code === ERR_PER_SIDE_NO_FIT) {
            return VghLantern__RoofVentPlacement__Msg(ERR_PER_SIDE_NO_FIT,
                'Two vents will not fit on each side of this lantern. Choose 1 Per Side or make the lantern longer.', detail);
        }
        return VghLantern__RoofVentPlacement__Msg(ERR_BAYS_EXCEED,
            'No vent of ' + VghLantern__RoofVentPlacement__BaysText(ctx.RequestedBays) + ' can sit centred on this ridge. Choose another bay count.', detail);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Opener Is Not Offered (D41)
    // ------------------------------------------------------------
    // A stored opener the record does not offer (an old or hand-edited design),
    // or one it lists with no minimum width for any bay count. Worded without
    // the stored id, as the Editor's RefusalWords.VentOpenerNotOffered.
    function VghLantern__RoofVentPlacement__OpenerNotOffered(opener) {
        return VghLantern__RoofVentPlacement__Msg(ERR_OPENER_NOT_OFFERED,
            'This design\'s vent opener is not one the Detail Library offers. Choose ETR Vent, Manual Winder or No Vent.',
            { OpenerType : opener });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does the Record Give This Opener a Minimum Width?
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__HasOpenerMinimum(rules, opener) {
        var table  =  rules.MinOverallWidthMmByBays || {};
        return Object.keys(table).some(function(k) { return table[k] && typeof table[k][opener] === 'number'; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Ridge Block's Facet Inset (D26)
    // ------------------------------------------------------------
    // From the ridge system index, which boot loads before any solve (browser
    // Init, the Node harness and the MCP runner alike). Null when it is not
    // loaded or carries no number: the solve then shows no vents, never a guess.
    function VghLantern__RoofVentPlacement__RidgeBlockFacetInset() {
        var loader  =  (typeof window !== 'undefined') ? window[RIDGE_LOADER] : null;
        if (!loader || typeof loader[RIDGE_BLOCK_FN] !== 'function') return null;
        var relationship  =  loader[RIDGE_BLOCK_FN]();
        var value         =  relationship ? relationship[KEY_FACET_INSET] : null;
        return (typeof value === 'number' && isFinite(value) && value > 0) ? value : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Lantern's Trim Option
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__TrimOptionId(lantern) {
        var loader  =  (typeof window !== 'undefined') ? window.VghLantern__AppData__GlazeBarSystemLoader : null;
        if (loader && loader.VghLantern__GlazeBarSystemLoader__TrimOptionId) {
            try { return loader.VghLantern__GlazeBarSystemLoader__TrimOptionId(lantern) || ''; } catch (e) { /* not loaded yet: fall through */ }
        }
        var bars  =  (lantern && lantern.Lantern__GlazingBars__Config) || {};
        return bars[KEY_TRIM_OPTION] || '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Lantern's Outside and Inside Finishes (R11)
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__HostFinishes(lantern) {
        var finish   =  (lantern && lantern.Lantern__FinishAndGlazing__Config) || {};
        var outName  =  finish[KEY_OUT_FINISH] || '';
        var inName   =  finish[KEY_IN_FINISH] || '';
        return {
            OutsideFinishName : outName,
            OutsideFinishMat  : VghLantern__RoofVentPlacement__FinishMat('VghLantern__PbrMaterials__Config__Finishes', outName),
            InsideFinishName  : inName,
            InsideFinishMat   : VghLantern__RoofVentPlacement__FinishMat('VghLantern__PbrMaterials__Config__JoineryFinishes', inName)
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Arrangement Planner (Set-Out Mode and Bay Count)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Shallow Probe Copy With Overridden Set-Out Mode and Bays
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__ProbeLantern(lantern, setOutMode, bays) {
        var copy      =  Object.assign({}, lantern);
        var barsCfg   =  Object.assign({}, (lantern && lantern[KEY_BARS_BLOCK]) || {});
        var ventCfg   =  Object.assign({}, (lantern && lantern[BLOCK]) || {});
        barsCfg[KEY_SETOUT_MODE]  =  setOutMode;
        ventCfg[KEY_BAYS]         =  bays;
        copy[KEY_BARS_BLOCK]      =  barsCfg;
        copy[BLOCK]               =  ventCfg;
        return copy;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Preferred Bay Order: Default First, Then Remaining Ascending
    // ------------------------------------------------------------
    function VghLantern__RoofVentPlacement__AutoBayOrder(rules) {
        var allowed  =  (rules && Array.isArray(rules.BaysAllowed)) ? rules.BaysAllowed.slice() : [];
        allowed.sort(function(a, b) { return a - b; });
        var preferred  =  rules && rules.Placement ? rules.Placement.DefaultVentBays : null;
        var out        =  [];
        var i;
        if (typeof preferred === 'number' && allowed.indexOf(preferred) >= 0) out.push(preferred);
        for (i = 0; i < allowed.length; i++) {
            if (out.indexOf(allowed[i]) < 0) out.push(allowed[i]);
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | Choose the Cleanest Set-Out Mode and Bay Count Across Mode01 and Mode02
    // ------------------------------------------------------------
    // Pure and Node-safe: evaluates every allowed bay count across both glaze bar
    // set-out modes (Bar Central and Panel Central) without mutating the lantern.
    // Because Mode01 and Mode02 have opposite ridge-centre parity, pairing the
    // requested bay count with the matching set-out mode lets 1, 2 and 3 bay
    // vents cycle cleanly and keeps glaze bars evenly spaced (DisSpacedBars false)
    // wherever a clean arrangement exists, while still allowing an explicit user
    // override (Intent 'bays') onto a dis-spaced arrangement when requested.
    //
    // options:
    //   Intent            : 'auto' | 'bays' | 'perSide' | 'opener' | 'resize' | 'inspect'
    //   RequestedBays     : number (optional; defaults to lantern's stored VentBays)
    //   PreviousDisSpaced : boolean (for 'resize' and 'opener': true when the user
    //                       already held an explicit dis-spaced override)
    function VghLantern__RoofVentPlacement__ChooseArrangement(lantern, skeleton, options, rules) {
        var opts         =  options || {};
        var block        =  VghLantern__RoofVentPlacement__Block(lantern);
        var barsBlock    =  (lantern && lantern[KEY_BARS_BLOCK]) || {};
        var currentMode  =  barsBlock[KEY_SETOUT_MODE] === SETOUT_MODES[1] ? SETOUT_MODES[1] : SETOUT_MODES[0];
        var otherMode    =  currentMode === SETOUT_MODES[0] ? SETOUT_MODES[1] : SETOUT_MODES[0];
        var modeOrder    =  [ currentMode, otherMode ];

        rules  =  VghLantern__RoofVentPlacement__ResolveRules(rules);

        var storedBays  =  Number(opts.RequestedBays !== undefined ? opts.RequestedBays : block[KEY_BAYS]);
        if (!rules || !lantern || !VghLantern__RoofVentPlacement__IsVentRequested(lantern)) {
            return {
                Matched       : false,
                SetOutMode    : currentMode,
                VentBays      : isFinite(storedBays) && storedBays > 0 ? storedBays : null,
                DisSpacedBars : false,
                Result        : null,
                AvailableBays : [],
                CleanBays     : [],
                BestCleanBays : null,
                ChangedMode   : false,
                ChangedBays   : false
            };
        }

        var reqBays  =  rules.BaysAllowed.indexOf(storedBays) >= 0 ? storedBays : rules.Placement.DefaultVentBays;

        if (!skeleton && typeof window !== 'undefined' && window.VghLantern__Geometry__SkeletonSolver) {
            skeleton  =  window.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
        }
        if (!skeleton || !skeleton.Meta || skeleton.Meta.RidgeLengthMm <= rules.Placement.PyramidRidgeLengthMm) {
            return {
                Matched       : false,
                SetOutMode    : currentMode,
                VentBays      : reqBays,
                DisSpacedBars : false,
                Result        : null,
                AvailableBays : [],
                CleanBays     : [],
                BestCleanBays : null,
                ChangedMode   : false,
                ChangedBays   : false
            };
        }

        // Solve LayoutBase once per set-out mode, then evaluate each allowed bay count.
        var baseByMode  =  {};
        var candidates  =  [];
        var mi, bi, mode, bays, probe, solved;
        for (mi = 0; mi < modeOrder.length; mi++) {
            mode             =  modeOrder[mi];
            probe            =  VghLantern__RoofVentPlacement__ProbeLantern(lantern, mode, reqBays);
            baseByMode[mode] =  VghLantern__RoofVentPlacement__BarSet(skeleton, null, probe);
            if (!baseByMode[mode]) continue;
            for (bi = 0; bi < rules.BaysAllowed.length; bi++) {
                bays    =  rules.BaysAllowed[bi];
                probe   =  VghLantern__RoofVentPlacement__ProbeLantern(lantern, mode, bays);
                solved  =  VghLantern__RoofVentPlacement__Solve(probe, skeleton, baseByMode[mode], rules);
                candidates.push({
                    Mode              : mode,
                    Bays              : bays,
                    Result            : solved,
                    Enabled           : solved.Enabled === true,
                    Exact             : solved.Enabled === true && solved.EffectiveBays === bays,
                    DisSpacedBars     : solved.DisSpacedBars === true,
                    EdgeBarShiftCount : solved.EdgeBarShiftCount || 0
                });
            }
        }

        var availableBays  =  [];
        var cleanBays      =  [];
        var allowedSorted  =  rules.BaysAllowed.slice().sort(function(a, b) { return a - b; });
        var ci;
        for (bi = 0; bi < allowedSorted.length; bi++) {
            bays  =  allowedSorted[bi];
            var anyExact    =  false;
            var anyClean    =  false;
            for (ci = 0; ci < candidates.length; ci++) {
                if (candidates[ci].Bays !== bays || !candidates[ci].Exact) continue;
                anyExact  =  true;
                if (!candidates[ci].DisSpacedBars) anyClean  =  true;
            }
            if (anyExact) availableBays.push(bays);
            if (anyClean) cleanBays.push(bays);
        }

        var bayPriority   =  VghLantern__RoofVentPlacement__AutoBayOrder(rules);
        var bestCleanBays =  null;
        for (bi = 0; bi < bayPriority.length; bi++) {
            if (cleanBays.indexOf(bayPriority[bi]) >= 0) {
                bestCleanBays  =  bayPriority[bi];
                break;
            }
        }

        function findCandidate(baysList, requireClean, preferModes) {
            var bIdx, mIdx, cIdx, item;
            for (bIdx = 0; bIdx < baysList.length; bIdx++) {
                for (mIdx = 0; mIdx < preferModes.length; mIdx++) {
                    for (cIdx = 0; cIdx < candidates.length; cIdx++) {
                        item  =  candidates[cIdx];
                        if (item.Bays !== baysList[bIdx] || item.Mode !== preferModes[mIdx] || !item.Exact) continue;
                        if (requireClean && item.DisSpacedBars) continue;
                        return item;
                    }
                }
            }
            return null;
        }

        var intent        =  String(opts.Intent || 'auto');
        var prevDisSpaced =  opts.PreviousDisSpaced === true;
        var chosen        =  null;

        if (intent === 'bays') {
            chosen  =  findCandidate([ reqBays ], true, modeOrder)
                    || findCandidate([ reqBays ], false, modeOrder);
        } else if (intent === 'perSide') {
            chosen  =  findCandidate([ reqBays ], true, modeOrder)
                    || findCandidate(bayPriority, true, modeOrder)
                    || findCandidate([ reqBays ], false, modeOrder)
                    || findCandidate(bayPriority, false, modeOrder);
        } else if (intent === 'opener' || intent === 'resize') {
            if (prevDisSpaced) {
                chosen  =  findCandidate([ reqBays ], true, modeOrder)
                        || findCandidate([ reqBays ], false, modeOrder)
                        || findCandidate(bayPriority, true, modeOrder)
                        || findCandidate(bayPriority, false, modeOrder);
            } else {
                chosen  =  findCandidate([ reqBays ], true, modeOrder)
                        || findCandidate(bayPriority, true, modeOrder)
                        || findCandidate([ reqBays ], false, modeOrder)
                        || findCandidate(bayPriority, false, modeOrder);
            }
        } else if (intent !== 'inspect') {
            chosen  =  findCandidate(bayPriority, true, modeOrder)
                    || findCandidate(bayPriority, false, modeOrder);
        }

        return {
            Matched       : !!chosen,
            SetOutMode    : chosen ? chosen.Mode : currentMode,
            VentBays      : chosen ? chosen.Bays : reqBays,
            DisSpacedBars : chosen ? chosen.DisSpacedBars : false,
            Result        : chosen ? chosen.Result : null,
            AvailableBays : availableBays,
            CleanBays     : cleanBays,
            BestCleanBays : bestCleanBays,
            ChangedMode   : !!chosen && chosen.Mode !== currentMode,
            ChangedBays   : !!chosen && chosen.Bays !== reqBays
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    return {
        VghLantern__RoofVentPlacement__Solve             : VghLantern__RoofVentPlacement__Solve,
        VghLantern__RoofVentPlacement__ChooseArrangement : VghLantern__RoofVentPlacement__ChooseArrangement,
        VghLantern__RoofVentPlacement__IsVentRequested   : VghLantern__RoofVentPlacement__IsVentRequested,
        VghLantern__RoofVentPlacement__S0              : VghLantern__RoofVentPlacement__S0,
        VghLantern__RoofVentPlacement__LeafEnvelope    : VghLantern__RoofVentPlacement__LeafEnvelope,
        VghLantern__RoofVentPlacement__ApplyMatrix     : VghLantern__RoofVentPlacement__ApplyMatrix,
        VghLantern__RoofVentPlacement__Determinant     : VghLantern__RoofVentPlacement__Determinant,

        VGHLANTERN__ROOFVENT__ERR_WIDTH_BELOW_MIN      : ERR_WIDTH_BELOW_MIN,
        VGHLANTERN__ROOFVENT__ERR_WIDTH_ABOVE_MAX      : ERR_WIDTH_ABOVE_MAX,
        VGHLANTERN__ROOFVENT__ERR_BAYS_EXCEED          : ERR_BAYS_EXCEED,
        VGHLANTERN__ROOFVENT__ERR_PER_SIDE_NO_FIT      : ERR_PER_SIDE_NO_FIT,
        VGHLANTERN__ROOFVENT__ERR_SLOPE_TOO_SHORT      : ERR_SLOPE_TOO_SHORT,
        VGHLANTERN__ROOFVENT__ERR_OVER_TRANSOM         : ERR_OVER_TRANSOM,
        VGHLANTERN__ROOFVENT__ERR_TOO_NARROW_AT_BLOCKS : ERR_TOO_NARROW_AT_BLOCKS,
        VGHLANTERN__ROOFVENT__ERR_EDGE_PANE_TOO_NARROW : ERR_EDGE_PANE_TOO_NARROW,
        VGHLANTERN__ROOFVENT__ERR_OPENER_NOT_OFFERED   : ERR_OPENER_NOT_OFFERED,
        VGHLANTERN__ROOFVENT__WARN_PITCH_BELOW         : WARN_PITCH_BELOW,
        VGHLANTERN__ROOFVENT__WARN_RULES_UNAVAILABLE   : WARN_RULES_UNAVAILABLE,
        VGHLANTERN__ROOFVENT__WARN_SIDE_REMAPPED       : WARN_SIDE_REMAPPED,
        VGHLANTERN__ROOFVENT__FORCED_ONE_PANE          : FORCED_ONE_PANE,
        VGHLANTERN__ROOFVENT__FORCED_CENTRAL_BAR       : FORCED_CENTRAL_BAR,
        VGHLANTERN__ROOFVENT__FORCED_CENTRING          : FORCED_CENTRING,
        VGHLANTERN__ROOFVENT__CHANGE_STOP              : CHANGE_STOP,
        VGHLANTERN__ROOFVENT__CHANGE_REMOVE            : CHANGE_REMOVE,
        VGHLANTERN__ROOFVENT__CHANGE_TRIM              : CHANGE_TRIM,
        VGHLANTERN__ROOFVENT__CHANGE_MOVE              : CHANGE_MOVE,
        VGHLANTERN__ROOFVENT__CHANGE_ADD               : CHANGE_ADD
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Geometry__RoofVentPlacement  =  VghLantern__Geometry__RoofVentPlacement;
