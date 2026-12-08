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

   THE RIDGE BLOCKS (D26, A SWITCH: OFF UNTIL ADAM RULES)

   An octagonal ridge block sits on each ridge end, its flats facing along the
   ridge FacetInsetMm from the ridge end point (the ridge system index). With the
   Lantern's Placement__RidgeEndStopsAtRidgeBlock true, a ridge end is a station
   only at the block's face: the end station E is placed where the vent's
   outermost own part, which stops OutermostPartInsetMm inside the outer bar
   centre (the 44_3001 record, then required), meets that face.

       E  =  RidgeLength / 2  -  FacetInsetMm  +  OutermostPartInsetMm

   A common past E cannot carry a vent's edge either, so the commons are the bar
   stations strictly inside E. With no block relationship to read, the vents are
   off with VentRulesUnavailable, naming the reason. With the switch false (the
   shipped value, POST 36) E is the ridge end itself, the placement is exactly
   as before D26, and nothing here is read: the kerb then runs into the blocks.

       no common inside the ridge     1 bay, ridge end to ridge end    OnePaneRidge
       one common, on the centre      2 bays, ridge end to ridge end   CentralBarOnly
       two or more                    the requested bays if they centre and pass the
                                      width limits, else the nearest count that does
                                      (tie: the larger)                Centring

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

    var WARN_PITCH_BELOW         =  'VentPitchBelow15';
    var WARN_RULES_UNAVAILABLE   =  'VentRulesUnavailable';
    var WARN_SIDE_REMAPPED       =  'VentSideRemapped';

    var FORCED_ONE_PANE          =  'OnePaneRidge';
    var FORCED_CENTRAL_BAR       =  'CentralBarOnly';
    var FORCED_CENTRING          =  'Centring';

    var CHANGE_STOP              =  'Stop';
    var CHANGE_REMOVE            =  'Remove';                                  // <-- Into eaves: the bar under the vent has nothing left below the kerb
    var CHANGE_TRIM              =  'TrimOverride';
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
    // VentBaysExceedRidgePanes.
    function VghLantern__RoofVentPlacement__WidthCode(widthMm, bays, opener, rules) {
        var minEntry  =  rules.MinOverallWidthMmByBays[String(bays)];
        if (!minEntry || typeof minEntry[opener] !== 'number') return ERR_BAYS_EXCEED;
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

        var order  =  VghLantern__RoofVentPlacement__BayOrder(ctx.Rules.BaysAllowed, ctx.RequestedBays);
        var k, j;
        for (k = 0; k < order.length; k++) {
            for (j = 0; j < candidates.length; j++) {
                if (candidates[j].Bays === order[k] && !candidates[j].Code) {
                    return {
                        Windows : [ candidates[j] ],
                        Bays    : candidates[j].Bays,
                        Reason  : candidates[j].Bays === ctx.RequestedBays ? '' : FORCED_CENTRING,
                        Code    : '',
                        Tried   : candidates
                    };
                }
            }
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

            return {
                Windows : [ mirror, best ],                                   // <-- Lower long-axis coordinate first (IndexOnSide 1)
                Bays    : b,
                Reason  : b === ctx.RequestedBays ? '' : FORCED_CENTRING,
                Code    : '',
                Tried   : tried
            };
        }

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
        var flankingIds  =  [ barIds[0], barIds[barIds.length - 1] ].filter(function(s) { return s !== ''; });
        var underIds     =  barIds.slice(1, barIds.length - 1).filter(function(s) { return s !== ''; });

        var changes      =  [];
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
                DetailParams                 : {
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
                },
                HostFinishes                 : ctx.HostFinishes,              // <-- R11: the vent host recolours its aluminium and timber slots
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
        if (rules.OpenerTypes.indexOf(opener) < 0) {
            result.Errors.push(VghLantern__RoofVentPlacement__Msg(ERR_BAYS_EXCEED,
                'The vent opener "' + opener + '" is not one the Detail Library offers.', { OpenerType : opener }));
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
        var ridgeS       =  [ -endStation ].concat(commons, [ endStation ]);
        var barOnEnds    =  VghLantern__RoofVentPlacement__BarIndexAt(barStations, ridgeHalf, tol) >= 0;
        var generalS     =  (barOnEnds || placement.RidgeEndsAreStationsInMode02) ? ridgeS : commons.slice();
        result.RidgeStationsMm  =  ridgeS;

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
            EndStationMm     : endStation,                                   // <-- The ridge end, or with D26 on the station whose outermost part meets the block face
            RidgeStations    : ridgeS,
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
            HostFinishes     : VghLantern__RoofVentPlacement__HostFinishes(lantern)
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

        // -- Build the vents: first side first, lower long coordinate first -----------------
        var s, w, built, first = true;
        for (s = 0; s < sides.length; s++) {
            for (w = 0; w < choice.Windows.length; w++) {
                built  =  VghLantern__RoofVentPlacement__BuildVent(ctx, sides[s], choice.Windows[w], w + 1, first);
                first  =  false;
                if (result.RidgeEndStopsAtRidgeBlock) {
                    built.Vent.OutermostPartLongAxisMm  =  [ built.Vent.LongAxisStartMm + rules.OutermostPartInsetMm,
                                                             built.Vent.LongAxisEndMm - rules.OutermostPartInsetMm ];   // <-- D26 on: the outermost own part, never past a ridge block face
                }
                result.Vents.push(built.Vent);
                result.BarChanges  =  result.BarChanges.concat(built.Changes);
            }
        }
        result.Enabled  =  result.Vents.length > 0;
        return result;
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
        if (choice.Code === ERR_PER_SIDE_NO_FIT) {
            return VghLantern__RoofVentPlacement__Msg(ERR_PER_SIDE_NO_FIT,
                'Two vents will not fit on each side of this lantern. Choose 1 Per Side or make the lantern longer.', detail);
        }
        return VghLantern__RoofVentPlacement__Msg(ERR_BAYS_EXCEED,
            'No vent of ' + VghLantern__RoofVentPlacement__BaysText(ctx.RequestedBays) + ' can sit centred on this ridge. Choose another bay count.', detail);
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
// REGION | Public API
// -----------------------------------------------------------------------------

    return {
        VghLantern__RoofVentPlacement__Solve           : VghLantern__RoofVentPlacement__Solve,
        VghLantern__RoofVentPlacement__IsVentRequested : VghLantern__RoofVentPlacement__IsVentRequested,
        VghLantern__RoofVentPlacement__S0              : VghLantern__RoofVentPlacement__S0,
        VghLantern__RoofVentPlacement__ApplyMatrix     : VghLantern__RoofVentPlacement__ApplyMatrix,
        VghLantern__RoofVentPlacement__Determinant     : VghLantern__RoofVentPlacement__Determinant,

        VGHLANTERN__ROOFVENT__ERR_WIDTH_BELOW_MIN      : ERR_WIDTH_BELOW_MIN,
        VGHLANTERN__ROOFVENT__ERR_WIDTH_ABOVE_MAX      : ERR_WIDTH_ABOVE_MAX,
        VGHLANTERN__ROOFVENT__ERR_BAYS_EXCEED          : ERR_BAYS_EXCEED,
        VGHLANTERN__ROOFVENT__ERR_PER_SIDE_NO_FIT      : ERR_PER_SIDE_NO_FIT,
        VGHLANTERN__ROOFVENT__ERR_SLOPE_TOO_SHORT      : ERR_SLOPE_TOO_SHORT,
        VGHLANTERN__ROOFVENT__ERR_OVER_TRANSOM         : ERR_OVER_TRANSOM,
        VGHLANTERN__ROOFVENT__WARN_PITCH_BELOW         : WARN_PITCH_BELOW,
        VGHLANTERN__ROOFVENT__WARN_RULES_UNAVAILABLE   : WARN_RULES_UNAVAILABLE,
        VGHLANTERN__ROOFVENT__WARN_SIDE_REMAPPED       : WARN_SIDE_REMAPPED,
        VGHLANTERN__ROOFVENT__FORCED_ONE_PANE          : FORCED_ONE_PANE,
        VGHLANTERN__ROOFVENT__FORCED_CENTRAL_BAR       : FORCED_CENTRAL_BAR,
        VGHLANTERN__ROOFVENT__FORCED_CENTRING          : FORCED_CENTRING,
        VGHLANTERN__ROOFVENT__CHANGE_STOP              : CHANGE_STOP,
        VGHLANTERN__ROOFVENT__CHANGE_REMOVE            : CHANGE_REMOVE,
        VGHLANTERN__ROOFVENT__CHANGE_TRIM              : CHANGE_TRIM
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Geometry__RoofVentPlacement  =  VghLantern__Geometry__RoofVentPlacement;
