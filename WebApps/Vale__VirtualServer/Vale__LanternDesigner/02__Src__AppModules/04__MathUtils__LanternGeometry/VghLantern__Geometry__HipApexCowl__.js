/* =============================================================================
   VGHLANTERN - HIP APEX LEAD COWL GEOMETRY
   =============================================================================

   FILE       : VghLantern__Geometry__HipApexCowl__.js
   NAMESPACE  : VghLantern
   MODULE     : Geometry - HipApexCowl
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Procedural 2D-to-3D plan blank drape and beaten 2mm lead
                weathering cowl at every hip apex junction
   CREATED    : 26-Nov-2026

   DESCRIPTION:
   - At every junction where the hips converge at the top of the roof - the two
     ridge ends on a hipped ridge lantern, or the single central apex on a
     pyramid - a beaten sheet-lead cowl flashes out from beneath the ridge end
     cap over the converging hip lead flashings, any intersecting glaze bar
     caps, the ridge flashing, and the roof glass between them.
   - Rather than maintaining fragile per-pitch and per-bar analytic cases, this
     module solves the cowl the way a leadworker cuts and beats a flat Code 5
     lead blank on the bench:
         1. Define the flat 2D plan blank in local (u, v) millimetre space:
            on a ridge end, a rounded-corner horseshoe / D-blank with a straight
            vertical back cut aligned to the RidgeEndCap socket joint (u = -94.5mm),
            parallel return sides past the +/-90 deg side glaze bars, and a
            rounded front skirt around both hips; on a pyramid apex, a full 360
            degree circular blank.
         2. Apply physical rib foreshortening along the skirt: wherever the
            sheet climbs up and over a raised glaze bar cap or hip roll, that
            vertical climb pulls the plan edge slightly inward in a smooth
            upward arch while the flat glass bays hang down in rounded tongues.
         3. Drape vertical rays onto every underlying solved roof element
            (glazing outer planes, pitch-adapted hip flashings, ridge flashing,
            every nearby glaze bar cap, and the octagonal boss seat under the
            ridge end cap), dress tightly down vertical cheeks (slope tan 3.8,
            ~75 degrees) with a two-bound beaten-lead fillet pass, and verify
            sub-triangle chord clearance so zero metal pokes through.
         4. Offset outward along the smooth surface normal by the 2mm lead gauge
            and stitch top, underside, and continuous 360 degree outer hem into
            a closed watertight manifold solid (V - E + F = 2).
   - Pure classic JavaScript in millimetre space: zero DOM access, zero Three.js
     imports, and zero network fetches. Consumed identically by Env3d,
     ProjectedEdges, QuantityTakeoff, and SketchUpExport.
   - Every section table (ridge lead, hip lead, glaze bar cap) is centred on its
     member's centreline, so the two ridge-end cowls are one calculation and
     identical (D39, 09-Dec-2026; before it they differed by up to 1.5mm).

   ============================================================================= */

// =============================================================================
// REGION | Hip Apex Lead Cowl Geometry Module
// =============================================================================

const VghLantern__Geometry__HipApexCowl = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants and Fallbacks
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Numeric Guards and Index Fallbacks
    // ------------------------------------------------------------
    const DEG_TO_RAD                         =  Math.PI / 180;
    const TWO_PI                             =  Math.PI * 2;
    const SQRT_HALF                          =  Math.SQRT1_2;
    const DIRECTION_EPSILON                  =  1e-9;
    const VERTICAL_DOT_LIMIT                 =  0.999;
    const FACE_ROLE_GLAZING                  =  'glazingFace';
    const ANCHOR_ROLE_RIDGE_END              =  'ridgeEnd';
    const ANCHOR_ROLE_APEX                   =  'apex';

    const FALLBACK_LEAD_THICKNESS_MM         =  2.0;
    const FALLBACK_SURFACE_CLEARANCE_MM      =  0.7;
    const FALLBACK_PROFILE_MIN_PAD_MM        =  1.1;
    const FALLBACK_PROFILE_PAD_MM            =  2.2;
    const FALLBACK_PROFILE_RAMP_MM           =  2.5;
    const FALLBACK_OUTER_RADIUS_MM           =  198.0;
    const FALLBACK_SIDE_RADIUS_MM            =  175.0;
    const FALLBACK_CORNER_FILLET_MM          =  42.0;
    const FALLBACK_BOSS_COLLAR_RADIUS_MM     =  64.0;
    const FALLBACK_BOSS_SEAT_HEIGHT_MM       =  56.8;
    const FALLBACK_BOSS_MAX_CAP_HEIGHT_MM    =  74.0;
    const FALLBACK_RIB_PULLBACK_FACTOR       =  0.58;
    const FALLBACK_MAX_RIB_PULLBACK_MM       =  20.0;
    const FALLBACK_RIDGE_SOCKET_INSET_MM     =  70.0;
    const FALLBACK_RIDGE_GLASS_INSET_MM      =  62.0;
    const FALLBACK_RIDGE_LEAD_HALF_WIDTH_MM  =  91.0;
    const FALLBACK_RADIAL_RINGS              =  34;
    const FALLBACK_ANGULAR_STEPS_FULL        =  264;
    const FALLBACK_MAX_BOSSING_SLOPE_TAN     =  2.75;
    const FALLBACK_PROFILE_FILLET_MM         =  4.2;
    const FALLBACK_RELAXATION_ITERATIONS     =  7;
    const FALLBACK_RELAXATION_BLEND          =  0.40;
    const FALLBACK_GLAZING_OUTER_OFFSET_MM   =  36.0;
    const FALLBACK_SOFT_EDGE_MAX_DEG         =  75.0;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Configuration and System Loader Access
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | System Loaders and Companion Geometry Modules
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__HipLoader()      { return window.VghLantern__AppData__HipSystemLoader      || null; }
    function VghLantern__HipApexCowl__RidgeLoader()    { return window.VghLantern__AppData__RidgeSystemLoader    || null; }
    function VghLantern__HipApexCowl__GlazeBarLoader() { return window.VghLantern__AppData__GlazeBarSystemLoader || null; }
    function VghLantern__HipApexCowl__RidgeGeometry()  { return window.VghLantern__Geometry__RidgeAssembly       || null; }
    function VghLantern__HipApexCowl__HipGeometry()    { return window.VghLantern__Geometry__HipAssembly         || null; }
    // ------------------------------------------------------------


    // FUNCTION | Resolved Cowl Configuration From Hip System Index (synchronous)
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__Config() {
        var hipLoader  =  VghLantern__HipApexCowl__HipLoader();
        var raw        =  (hipLoader && typeof hipLoader.VghLantern__HipSystemLoader__ApexCowl === 'function')
                            ? hipLoader.VghLantern__HipSystemLoader__ApexCowl()
                            : null;

        var barLoader  =  VghLantern__HipApexCowl__GlazeBarLoader();
        var glazingIf  =  (barLoader && typeof barLoader.VghLantern__GlazeBarSystemLoader__GlazingInterface === 'function')
                            ? barLoader.VghLantern__GlazeBarSystemLoader__GlazingInterface()
                            : null;

        var glazingOuterOffset  =  FALLBACK_GLAZING_OUTER_OFFSET_MM;
        if (glazingIf && isFinite(Number(glazingIf.BeddingOffsetMm)) && isFinite(Number(glazingIf.UnitThicknessMm))) {
            glazingOuterOffset  =  Number(glazingIf.BeddingOffsetMm) + Number(glazingIf.UnitThicknessMm);
        } else if (raw && isFinite(Number(raw.FallbackGlazingOuterFaceOffsetMm))) {
            glazingOuterOffset  =  Number(raw.FallbackGlazingOuterFaceOffsetMm);
        }

        function Num(val, fallback) {
            var n  =  Number(val);
            return isFinite(n) ? n : fallback;
        }

        var spec     =  (raw && raw.ApexCowlSpec) ? raw.ApexCowlSpec : {};
        var outerR   =  Math.max(105, Num(raw && raw.OuterRadiusMm, FALLBACK_OUTER_RADIUS_MM));
        var sideR    =  Math.max(98,  Num(raw && raw.SideRadiusMm,  FALLBACK_SIDE_RADIUS_MM));
        var shPad    =  Math.max(0.5, Num(raw && raw.ProfileShoulderPadMm, FALLBACK_PROFILE_PAD_MM));
        var minPad   =  Math.min(shPad, Math.max(0.3, Num(raw && raw.ProfileMinClearPadMm, FALLBACK_PROFILE_MIN_PAD_MM)));

        return {
            Enabled                   : raw ? (raw.Enabled !== false) : true,
            LeadThicknessMm           : Math.max(0.5, Num(raw && raw.LeadThicknessMm,            FALLBACK_LEAD_THICKNESS_MM)),
            SurfaceClearanceMm        : Math.max(0.2, Num(raw && raw.SurfaceClearanceMm,         FALLBACK_SURFACE_CLEARANCE_MM)),
            ProfileMinClearPadMm      : minPad,
            ProfileShoulderPadMm      : shPad,
            ProfileShoulderRampMm     : Math.max(0.0, Num(raw && raw.ProfileShoulderRampMm,      FALLBACK_PROFILE_RAMP_MM)),
            OuterRadiusMm             : outerR,
            SideRadiusMm              : sideR,
            CornerFilletRadiusMm      : Math.min(60,  Math.max(6, Num(raw && raw.CornerFilletRadiusMm, FALLBACK_CORNER_FILLET_MM))),
            BossCollarRadiusMm        : Math.max(36,  Num(raw && raw.BossCollarRadiusMm,         FALLBACK_BOSS_COLLAR_RADIUS_MM)),
            BossSeatHeightMm          : Num(raw && raw.BossSeatHeightMm,                         FALLBACK_BOSS_SEAT_HEIGHT_MM),
            BossMaxCapHeightMm        : Num(raw && raw.BossMaxCapHeightMm,                       FALLBACK_BOSS_MAX_CAP_HEIGHT_MM),
            RibPullbackFactor         : Math.max(0.0, Num(raw && raw.RibPullbackFactor,          FALLBACK_RIB_PULLBACK_FACTOR)),
            MaxRibPullbackMm          : Math.max(0.0, Num(raw && raw.MaxRibPullbackMm,           FALLBACK_MAX_RIB_PULLBACK_MM)),
            RidgeSocketInsetMm        : Math.max(50,  Num(raw && raw.RidgeSocketInsetMm,         FALLBACK_RIDGE_SOCKET_INSET_MM)),
            RidgeGlassInsetMm         : Math.max(40,  Num(raw && raw.RidgeGlassInsetMm,          FALLBACK_RIDGE_GLASS_INSET_MM)),
            RidgeLeadApronHalfWidthMm : Math.max(60,  Num(raw && raw.RidgeLeadApronHalfWidthMm,  FALLBACK_RIDGE_LEAD_HALF_WIDTH_MM)),
            RadialRings               : Math.max(10,  Math.round(Num(raw && raw.RadialRings,     FALLBACK_RADIAL_RINGS))),
            AngularStepsFullCircle    : Math.max(64,  Math.round(Num(raw && raw.AngularStepsFullCircle, FALLBACK_ANGULAR_STEPS_FULL))),
            MaxBossingSlopeTan        : Math.max(0.5, Num(raw && raw.MaxBossingSlopeTan,         FALLBACK_MAX_BOSSING_SLOPE_TAN)),
            ProfileFilletRadiusMm     : Math.max(1.0, Num(raw && raw.ProfileFilletRadiusMm,      FALLBACK_PROFILE_FILLET_MM)),
            RelaxationIterations      : Math.max(0,   Math.round(Num(raw && raw.RelaxationIterations, FALLBACK_RELAXATION_ITERATIONS))),
            RelaxationBlend           : Math.min(0.8, Math.max(0.05, Num(raw && raw.RelaxationBlend,  FALLBACK_RELAXATION_BLEND))),
            GlazingOuterFaceOffsetMm  : glazingOuterOffset,
            SoftEdgeMaxAngleDegrees   : Math.max(5.0, Num(raw && raw.SoftEdgeMaxAngleDegrees,    FALLBACK_SOFT_EDGE_MAX_DEG)),
            Spec : {
                PartKey      : spec.PartKey      || 'apexCowl',
                PartName     : spec.PartName     || 'Hip Apex Lead Cowl',
                ProductCode  : spec.ProductCode  || '48_2131',
                ElementType  : spec.ElementType  || 'Flashing',
                ElementRole  : spec.ElementRole  || 'Flashing',
                SpecMaterial : spec.SpecMaterial || 'Lead'
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | 3D Vector and Section Ray Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Basic 3D Vector Operations
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__Sub(a, b)   { return { x : a.x - b.x, y : a.y - b.y, z : a.z - b.z }; }
    function VghLantern__HipApexCowl__Dot(a, b)   { return (a.x * b.x) + (a.y * b.y) + (a.z * b.z); }

    function VghLantern__HipApexCowl__Cross(a, b) {
        return {
            x : (a.y * b.z) - (a.z * b.y),
            y : (a.z * b.x) - (a.x * b.z),
            z : (a.x * b.y) - (a.y * b.x)
        };
    }

    function VghLantern__HipApexCowl__Normalise(v) {
        var len  =  Math.sqrt((v.x * v.x) + (v.y * v.y) + (v.z * v.z));
        if (!(len > DIRECTION_EPSILON)) return null;
        return { x : v.x / len, y : v.y / len, z : v.z / len };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Right-Handed Sweep Basis Matching Env3d and SketchUpExport
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__MemberBasis(startPt, endPt) {
        var d    =  VghLantern__HipApexCowl__Sub(endPt, startPt);
        var len  =  Math.sqrt((d.x * d.x) + (d.y * d.y) + (d.z * d.z));
        if (!(len > 0.5)) return null;

        var along  =  { x : d.x / len, y : d.y / len, z : d.z / len };
        var refUp  =  Math.abs(along.z) > VERTICAL_DOT_LIMIT
            ? { x : 0, y : -1, z : 0 }
            : { x : 0, y :  0, z : 1 };

        var across  =  VghLantern__HipApexCowl__Normalise(VghLantern__HipApexCowl__Cross(refUp, along));
        if (!across) return null;

        var up  =  VghLantern__HipApexCowl__Normalise(VghLantern__HipApexCowl__Cross(along, across));
        if (!up || !(up.z > 0.05)) return null;

        return {
            Origin   : { x : Number(startPt.x), y : Number(startPt.y), z : Number(startPt.z) },
            Along    : along,
            Across   : across,
            Up       : up,
            LengthMm : len
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Pre-Filleted 1D C2 Beaten-Lead Section Envelope Table
    // ------------------------------------------------------------
    // Discretises the member's 2D profile at 0.25mm resolution in its exact
    // perpendicular coordinate sx, applies the tight beaten-lead cheek slope and
    // a 3-pass box blur (cubic B-spline kernel) clamped above minClearTable so
    // oblique polar grid rays sample an alias-free, smooth dressed cross-section
    // with zero diagonal staircase ripples.
    function VghLantern__HipApexCowl__PrepareSectionEnvelope(points, minPadMm, padXMm, slopeTan, filletMm, baseFloorYMm, outerSlopeTan, capYMm) {
        if (!Array.isArray(points) || points.length < 3) return null;

        var minX  =  Infinity;
        var maxX  = -Infinity;
        var minY  =  Infinity;
        var maxY  = -Infinity;
        var segs  =  [];
        var i, a, b;

        for (i = 0; i < points.length; i++) {
            a  =  points[i];
            b  =  points[(i + 1) % points.length];
            if (a.x < minX) minX = a.x;
            if (a.x > maxX) maxX = a.x;
            if (a.y < minY) minY = a.y;
            if (a.y > maxY) maxY = a.y;
            if (Math.abs(b.x - a.x) > 1e-6) {
                segs.push({
                    x1  : a.x,
                    y1  : a.y,
                    x2  : b.x,
                    y2  : b.y,
                    loX : a.x < b.x ? a.x : b.x,
                    hiX : a.x < b.x ? b.x : a.x
                });
            }
        }
        if (!(maxX > minX) || segs.length === 0) return null;

        var minPad     =  Math.max(0.2, Number(minPadMm) || 1.0);
        var pad        =  Math.max(minPad, Number(padXMm) || 2.0);
        var sTan       =  Math.max(0.8, Number(slopeTan) || 2.75);
        var filR       =  Math.max(1.0, Number(filletMm) || 4.2);
        var floorY     =  isFinite(Number(baseFloorYMm)) ? Number(baseFloorYMm) : minY;
        var outTan     =  Math.max(0.0, Number(outerSlopeTan) || 0.0);
        var yCap       =  isFinite(Number(capYMm)) ? Number(capYMm) : Infinity;

        var stepMm     =  0.25;
        var marginMm   =  pad + Math.ceil(((maxY - floorY) / sTan) + (filR * 2.5) + 8.0);
        // The table is centred on the member's centreline (x = 0) and spans a whole number of steps each way, so
        // its samples sit mirror-symmetric about it (D39, 09-Dec-2026). Started at minX - marginMm instead, a
        // section whose width is not a whole number of steps (181.156mm for the ridge lead at 22.5) sat on a
        // lopsided grid; the two ridge-end cowls read the ridge table at -v and +v (RayPrismZ, along the ridge's
        // one Across axis), interpolated its steep cheeks differently, and came out up to 1.5mm apart. Centred,
        // they are the one calculation, identical to 0.000mm at every pitch.
        var halfW      =  Math.ceil((Math.max(Math.abs(minX), Math.abs(maxX)) + marginMm) / stepMm) * stepMm;
        var tableMinX  = -halfW;
        var tableMaxX  =  halfW;
        var count      =  Math.max(8, Math.ceil((tableMaxX - tableMinX) / stepMm) + 1);

        function sampleWindowRaw(qx, winHalf) {
            var wLo   =  qx - winHalf;
            var wHi   =  qx + winHalf;
            var best  = -Infinity;
            var k, s, qLo, qHi, tLo, tHi, yLo, yHi;
            if (wHi >= minX && wLo <= maxX) {
                for (k = 0; k < segs.length; k++) {
                    s  =  segs[k];
                    if (s.hiX < wLo - 1e-7 || s.loX > wHi + 1e-7) continue;
                    qLo  =  wLo > s.loX ? wLo : s.loX;
                    qHi  =  wHi < s.hiX ? wHi : s.hiX;
                    if (qLo > qHi + 1e-7) continue;
                    tLo  =  (qLo - s.x1) / (s.x2 - s.x1);
                    tHi  =  (qHi - s.x1) / (s.x2 - s.x1);
                    if (tLo < 0) tLo = 0; else if (tLo > 1) tLo = 1;
                    if (tHi < 0) tHi = 0; else if (tHi > 1) tHi = 1;
                    yLo  =  s.y1 + tLo * (s.y2 - s.y1);
                    yHi  =  s.y1 + tHi * (s.y2 - s.y1);
                    if (yLo > best) best = yLo;
                    if (yHi > best) best = yHi;
                }
            }
            if (best > yCap) best = yCap;
            return best;
        }

        var exactTbl    =  new Array(count);
        var minTbl      =  new Array(count);
        var dressedTbl  =  new Array(count);
        var floorTbl    =  new Array(count);
        var qx, dOut, fVal, eVal, mVal, pVal;

        for (i = 0; i < count; i++) {
            qx    =  tableMinX + (i * stepMm);
            dOut  =  qx < minX ? (minX - qx) : (qx > maxX ? (qx - maxX) : 0.0);
            fVal  =  floorY - (dOut * outTan) - 1.5;
            floorTbl[i]    =  fVal;

            eVal  =  sampleWindowRaw(qx, 0.15);
            mVal  =  sampleWindowRaw(qx, minPad);
            pVal  =  sampleWindowRaw(qx, pad);

            exactTbl[i]    =  eVal;
            minTbl[i]      =  mVal > fVal ? mVal : fVal;
            dressedTbl[i]  =  pVal > fVal ? pVal : fVal;
        }

        // Apply 1D beaten-lead cheek slope cone to dressedTbl and steeper safety cone to minTbl
        var dropDressed  =  sTan * stepMm;
        var dropMin      =  (sTan * 1.8) * stepMm;
        for (i = 1; i < count; i++) {
            if (dressedTbl[i - 1] - dropDressed > dressedTbl[i]) dressedTbl[i] = dressedTbl[i - 1] - dropDressed;
            if (minTbl[i - 1]     - dropMin     > minTbl[i])     minTbl[i]     = minTbl[i - 1]     - dropMin;
        }
        for (i = count - 2; i >= 0; i--) {
            if (dressedTbl[i + 1] - dropDressed > dressedTbl[i]) dressedTbl[i] = dressedTbl[i + 1] - dropDressed;
            if (minTbl[i + 1]     - dropMin     > minTbl[i])     minTbl[i]     = minTbl[i + 1]     - dropMin;
        }

        // 3-pass box blur (exact C2 cubic B-spline fillet) of radius filR, clamped >= minTbl
        var halfBins  =  Math.max(2, Math.round((filR * 0.58) / stepMm));
        var pass, tmp, loB, hiB, sum, bIdx;
        for (pass = 0; pass < 3; pass++) {
            tmp  =  new Array(count);
            for (i = 0; i < count; i++) {
                loB  =  i - halfBins < 0 ? 0 : (i - halfBins);
                hiB  =  i + halfBins >= count ? (count - 1) : (i + halfBins);
                sum  =  0;
                for (bIdx = loB; bIdx <= hiB; bIdx++) sum += dressedTbl[bIdx];
                tmp[i]  =  sum / (hiB - loB + 1);
                if (tmp[i] < minTbl[i]) tmp[i] = minTbl[i];
            }
            dressedTbl  =  tmp;
        }

        // Return -Infinity once dressedTbl has settled back onto floorTbl so
        // SampleObstacleLocalW hands off cleanly to the true 3D glass plane.
        for (i = 0; i < count; i++) {
            if (dressedTbl[i] <= floorTbl[i] + 0.05) dressedTbl[i] = -Infinity;
            if (minTbl[i]     <= floorTbl[i] + 0.05) minTbl[i]     = -Infinity;
        }

        return {
            TableMinX  : tableMinX,
            TableMaxX  : tableMaxX,
            StepMm     : stepMm,
            Count      : count,
            DressedTbl : dressedTbl,
            MinTbl     : minTbl,
            ExactTbl   : exactTbl
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | O(1) Linearly Interpolated Lookup in Pre-Filleted Table
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__SampleSectionModeY(env, sx, mode) {
        if (!env || sx <= env.TableMinX || sx >= env.TableMaxX) return -Infinity;

        var tbl   =  mode === 2 ? env.ExactTbl : (mode === 1 ? env.MinTbl : env.DressedTbl);
        var fIdx  =  (sx - env.TableMinX) / env.StepMm;
        var i0    =  Math.floor(fIdx);
        if (i0 < 0 || i0 >= env.Count - 1) return -Infinity;

        var y0  =  tbl[i0];
        var y1  =  tbl[i0 + 1];
        if (!(y0 > -1e8) && !(y1 > -1e8)) return -Infinity;
        if (!(y0 > -1e8)) return y1;
        if (!(y1 > -1e8)) return y0;

        var t  =  fIdx - i0;
        return y0 + (t * (y1 - y0));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Vertical Ray Height Against One Swept Member Prism
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__RayPrismZ(px, py, prism, mode) {
        var dx  =  px - prism.Basis.Origin.x;
        var dy  =  py - prism.Basis.Origin.y;
        var sx  =  (dx * prism.Basis.Across.x) + (dy * prism.Basis.Across.y);

        var sy  =  VghLantern__HipApexCowl__SampleSectionModeY(prism.Envelope, sx, mode);
        if (!(sy > -1e8)) return -Infinity;

        var U    =  prism.Basis.Up;
        var sy0  =  (dx * U.x) + (dy * U.y) - (prism.Basis.Origin.z * U.z);
        var z    =  (sy - sy0) / U.z;

        var L       =  prism.Basis.Along;
        var sAlong  =  (dx * L.x) + (dy * L.y) + ((z - prism.Basis.Origin.z) * L.z);
        if (sAlong < prism.MinAlongMm || sAlong > prism.MaxAlongMm) return -Infinity;

        if (isFinite(prism.CapZ) && z > prism.CapZ) z = prism.CapZ;
        return z;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Placements and Underlying Roof Substrate
// -----------------------------------------------------------------------------

    // FUNCTION | Where Every Hip Apex Cowl Sits
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__Placements(skeleton, lantern) {
        var cfg  =  VghLantern__HipApexCowl__Config();
        if (!cfg.Enabled || !skeleton) return [];

        var HipGeom  =  VghLantern__HipApexCowl__HipGeometry();
        var hips     =  HipGeom ? HipGeom.VghLantern__HipAssembly__HipMembers(skeleton) : [];
        if (!hips || hips.length === 0) return [];

        var RidgeGeom    =  VghLantern__HipApexCowl__RidgeGeometry();
        var RidgeLoader  =  VghLantern__HipApexCowl__RidgeLoader();
        if (!RidgeGeom) return [];

        var hasCapping  =  true;
        if (RidgeLoader && typeof RidgeLoader.VghLantern__RidgeSystemLoader__HasCapping === 'function') {
            hasCapping  =  RidgeLoader.VghLantern__RidgeSystemLoader__HasCapping(lantern);
        } else if (RidgeLoader && typeof RidgeLoader.VghLantern__RidgeSystemLoader__ResolvedType === 'function') {
            var rType  =  RidgeLoader.VghLantern__RidgeSystemLoader__ResolvedType(lantern);
            if (rType && Array.isArray(rType.PartKeys)) {
                hasCapping  =  rType.PartKeys.indexOf('capping') >= 0;
            }
        }

        var ridgeMember  =  RidgeGeom.VghLantern__RidgeAssembly__RidgeMember(skeleton);
        if (ridgeMember) {
            var dir       =  RidgeGeom.VghLantern__RidgeAssembly__PlanDirection(ridgeMember);
            var startOut  =  { x : -dir.x, y : -dir.y, z : 0 };
            var endOut    =  { x :  dir.x, y :  dir.y, z : 0 };

            return [
                {
                    Id         : 'hipApexCowl__start',
                    Role       : ANCHOR_ROLE_RIDGE_END,
                    HasEndCap  : hasCapping,
                    Origin     : { x : Number(ridgeMember.Start.x), y : Number(ridgeMember.Start.y), z : Number(ridgeMember.Start.z) },
                    XAxis      : startOut,
                    YAxis      : { x : -startOut.y, y : startOut.x, z : 0 },
                    ZAxis      : { x : 0, y : 0, z : 1 }
                },
                {
                    Id         : 'hipApexCowl__end',
                    Role       : ANCHOR_ROLE_RIDGE_END,
                    HasEndCap  : hasCapping,
                    Origin     : { x : Number(ridgeMember.End.x), y : Number(ridgeMember.End.y), z : Number(ridgeMember.End.z) },
                    XAxis      : endOut,
                    YAxis      : { x : -endOut.y, y : endOut.x, z : 0 },
                    ZAxis      : { x : 0, y : 0, z : 1 }
                }
            ];
        }

        var endCaps  =  RidgeGeom.VghLantern__RidgeAssembly__EndCapPlacements(skeleton);
        if (!endCaps || endCaps.length === 0) return [];

        var apexPt  =  endCaps[0].Point;
        return [{
            Id         : 'hipApexCowl__apex',
            Role       : ANCHOR_ROLE_APEX,
            HasEndCap  : hasCapping,
            Origin     : { x : Number(apexPt.x), y : Number(apexPt.y), z : Number(apexPt.z) },
            XAxis      : { x : 1, y : 0, z : 0 },
            YAxis      : { x : 0, y : 1, z : 0 },
            ZAxis      : { x : 0, y : 0, z : 1 }
        }];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Gather Glazing Planes and Swept Member Prisms Near an Apex
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__BuildSubstrate(skeleton, barSet, placement, cfg, sectionInputs) {
        var slopes  =  [];
        var prisms  =  [];
        var faces   =  (skeleton && Array.isArray(skeleton.Faces)) ? skeleton.Faces : [];
        var i, f, pts, e1, e2, n;

        // 1. Roof glazing outer top planes (convex envelope: z_glass = min over slopes)
        for (i = 0; i < faces.length; i++) {
            f  =  faces[i];
            if (!f || f.Role !== FACE_ROLE_GLAZING || !Array.isArray(f.Points) || f.Points.length < 3) continue;
            pts  =  f.Points;
            e1   =  VghLantern__HipApexCowl__Sub(pts[1], pts[0]);
            e2   =  VghLantern__HipApexCowl__Sub(pts[2], pts[0]);
            n    =  VghLantern__HipApexCowl__Normalise(VghLantern__HipApexCowl__Cross(e1, e2));
            if (!n) continue;
            if (n.z < 0) n  =  { x : -n.x, y : -n.y, z : -n.z };
            if (n.z < 0.1) continue;
            slopes.push({ P0 : pts[0], Normal : n, OffsetMm : cfg.GlazingOuterFaceOffsetMm });
        }

        var searchR  =  Math.max(cfg.OuterRadiusMm, cfg.SideRadiusMm) + 150;
        var ax       =  placement.Origin.x;
        var ay       =  placement.Origin.y;

        var RidgeGeom  =  VghLantern__HipApexCowl__RidgeGeometry();
        var pitchVal   =  RidgeGeom ? RidgeGeom.VghLantern__RidgeAssembly__PitchDegrees(skeleton) : 22.5;
        var roofTan    =  Math.tan((Number(pitchVal) || 22.5) * DEG_TO_RAD);

        // 2. Hip lead flashings converging near this apex
        var hipEnv   =  sectionInputs && sectionInputs.HipFlashingPoints
            ? VghLantern__HipApexCowl__PrepareSectionEnvelope(
                sectionInputs.HipFlashingPoints,
                cfg.ProfileMinClearPadMm,
                cfg.ProfileShoulderPadMm,
                cfg.MaxBossingSlopeTan,
                cfg.ProfileFilletRadiusMm,
                undefined,
                roofTan * 0.68,
                Infinity)
            : null;
        var HipGeom  =  VghLantern__HipApexCowl__HipGeometry();
        var hips     =  HipGeom ? HipGeom.VghLantern__HipAssembly__HipMembers(skeleton) : [];

        if (hipEnv && hips) {
            for (i = 0; i < hips.length; i++) {
                var hip     =  hips[i];
                var dEndSq  =  ((hip.End.x - ax) * (hip.End.x - ax)) + ((hip.End.y - ay) * (hip.End.y - ay));
                var dStSq   =  ((hip.Start.x - ax) * (hip.Start.x - ax)) + ((hip.Start.y - ay) * (hip.Start.y - ay));
                if (Math.min(dEndSq, dStSq) > (searchR * searchR)) continue;

                var hBasis  =  VghLantern__HipApexCowl__MemberBasis(hip.Start, hip.End);
                if (!hBasis) continue;
                prisms.push({
                    Kind       : 'hipFlashing',
                    Basis      : hBasis,
                    Envelope   : hipEnv,
                    MinAlongMm : -50,
                    MaxAlongMm : hBasis.LengthMm + 5,
                    CapZ       : Infinity
                });
            }
        }

        // 3. Ridge lead flashing (when a ridge arrives at this anchor). On a capped
        // ridge, anything above BossSeatHeightMm sits inside the cast RidgeEndCap /
        // RidgeCapping housing, so the cowl dresses tightly up the vertical cheek
        // and tucks cleanly under the Z = 56mm cap rim.
        var ridgeEnv   =  sectionInputs && sectionInputs.RidgeFlashingPoints
            ? VghLantern__HipApexCowl__PrepareSectionEnvelope(
                sectionInputs.RidgeFlashingPoints,
                cfg.ProfileMinClearPadMm * 0.9,
                cfg.ProfileShoulderPadMm * 0.9,
                cfg.MaxBossingSlopeTan,
                cfg.ProfileFilletRadiusMm,
                undefined,
                roofTan,
                placement.HasEndCap ? cfg.BossSeatHeightMm : Infinity)
            : null;
        var ridgeMem   =  RidgeGeom ? RidgeGeom.VghLantern__RidgeAssembly__RidgeMember(skeleton) : null;

        if (ridgeEnv && ridgeMem) {
            var rBasis  =  VghLantern__HipApexCowl__MemberBasis(ridgeMem.Start, ridgeMem.End);
            if (rBasis) {
                prisms.push({
                    Kind       : 'ridgeFlashing',
                    Basis      : rBasis,
                    Envelope   : ridgeEnv,
                    MinAlongMm : -5,
                    MaxAlongMm : rBasis.LengthMm + 5,
                    CapZ       : placement.HasEndCap ? (placement.Origin.z + cfg.BossSeatHeightMm) : Infinity
                });
            }
        }

        // 4. Glaze bar caps whose line passes within searchR of this apex
        var barEnv  =  sectionInputs && sectionInputs.GlazeBarCapPoints
            ? VghLantern__HipApexCowl__PrepareSectionEnvelope(
                sectionInputs.GlazeBarCapPoints,
                cfg.ProfileMinClearPadMm,
                cfg.ProfileShoulderPadMm,
                cfg.MaxBossingSlopeTan,
                cfg.ProfileFilletRadiusMm,
                cfg.GlazingOuterFaceOffsetMm,
                0.02,
                Infinity)
            : null;
        var bars    =  (barSet && Array.isArray(barSet.Bars)) ? barSet.Bars : [];

        if (barEnv && bars.length > 0) {
            for (i = 0; i < bars.length; i++) {
                var bar  =  bars[i];
                if (!bar || !bar.Start || !bar.End) continue;

                var pFrom  =  bar.End.z >= bar.Start.z ? bar.End   : bar.Start;
                var pTo    =  bar.End.z >= bar.Start.z ? bar.Start : bar.End;

                var vx      =  pTo.x - pFrom.x;
                var vy      =  pTo.y - pFrom.y;
                var vLenSq  =  (vx * vx) + (vy * vy);
                var tProj   =  vLenSq > 1e-6 ? (((ax - pFrom.x) * vx) + ((ay - pFrom.y) * vy)) / vLenSq : 0;
                if (tProj < 0) tProj = 0;
                if (tProj > 1) tProj = 1;
                var cx      =  pFrom.x + tProj * vx;
                var cy      =  pFrom.y + tProj * vy;
                var distSq  =  ((ax - cx) * (ax - cx)) + ((ay - cy) * (ay - cy));
                if (distSq > (searchR * searchR)) continue;

                var bBasis  =  VghLantern__HipApexCowl__MemberBasis(pFrom, pTo);
                if (!bBasis) continue;

                prisms.push({
                    Kind       : 'glazeBarCap',
                    Basis      : bBasis,
                    Envelope   : barEnv,
                    MinAlongMm : -cfg.ProfileShoulderPadMm,
                    MaxAlongMm : bBasis.LengthMm + 50,
                    CapZ       : Infinity
                });
            }
        }

        return { Slopes : slopes, Prisms : prisms };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sample Glazing Height and Two-Bound Obstacle Heights at (u, v)
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__SampleGlassZ(px, py, substrate, fallbackApexZ, pitchDeg) {
        var slopes  =  substrate.Slopes;
        var bestZ   =  Infinity;
        var i, s, n, z;

        for (i = 0; i < slopes.length; i++) {
            s  =  slopes[i];
            n  =  s.Normal;
            z  =  s.P0.z + ((s.OffsetMm - (n.x * (px - s.P0.x)) - (n.y * (py - s.P0.y))) / n.z);
            if (z < bestZ) bestZ = z;
        }
        if (bestZ < 1e8) return bestZ;

        var r  =  Math.sqrt((px * px) + (py * py));
        var p  =  (Number(pitchDeg) || 22.5) * DEG_TO_RAD;
        return fallbackApexZ + (FALLBACK_GLAZING_OUTER_OFFSET_MM / Math.cos(p)) - (r * Math.tan(p));
    }


    function VghLantern__HipApexCowl__ApplyCollarSeat(wVal, u, v, r, placement, cfg) {
        if (placement.HasEndCap) {
            var absU     =  Math.abs(u);
            var absV     =  Math.abs(v);
            var octDist  =  Math.max(absU, absV, (absU + absV) * SQRT_HALF);
            if (octDist <= cfg.BossCollarRadiusMm) {
                if (wVal < cfg.BossSeatHeightMm) wVal = cfg.BossSeatHeightMm;
                if (wVal > cfg.BossMaxCapHeightMm) wVal = cfg.BossMaxCapHeightMm;
            }
        } else if (r <= 24.0) {
            if (wVal < 68.0) wVal = 68.0;
        }
        return wVal;
    }


    function VghLantern__HipApexCowl__SampleObstacleLocalW(u, v, r, placement, substrate, cfg, pitchDeg, exactOnly) {
        var ox  =  placement.Origin.x + (u * placement.XAxis.x) + (v * placement.YAxis.x);
        var oy  =  placement.Origin.y + (u * placement.XAxis.y) + (v * placement.YAxis.y);
        var oz  =  placement.Origin.z;

        var glassZ     =  VghLantern__HipApexCowl__SampleGlassZ(ox, oy, substrate, oz, pitchDeg);
        var glassLocW  =  (glassZ - oz) + cfg.SurfaceClearanceMm;
        var i, pz0, pz1;

        if (exactOnly) {
            var maxExact  =  glassZ;
            for (i = 0; i < substrate.Prisms.length; i++) {
                pz0  =  VghLantern__HipApexCowl__RayPrismZ(ox, oy, substrate.Prisms[i], 2);
                if (pz0 > maxExact) maxExact = pz0;
            }
            var exactW  =  VghLantern__HipApexCowl__ApplyCollarSeat((maxExact - oz) + cfg.SurfaceClearanceMm, u, v, r, placement, cfg);
            return { W : exactW, MinW : exactW, GlassW : glassLocW };
        }

        var maxDressed  =  glassZ;
        var maxMinPad   =  glassZ;
        for (i = 0; i < substrate.Prisms.length; i++) {
            pz0  =  VghLantern__HipApexCowl__RayPrismZ(ox, oy, substrate.Prisms[i], 0);
            if (pz0 > maxDressed) maxDressed = pz0;
            pz1  =  VghLantern__HipApexCowl__RayPrismZ(ox, oy, substrate.Prisms[i], 1);
            if (pz1 > maxMinPad) maxMinPad = pz1;
        }

        var dressedW  =  VghLantern__HipApexCowl__ApplyCollarSeat((maxDressed - oz) + cfg.SurfaceClearanceMm, u, v, r, placement, cfg);
        var minW      =  VghLantern__HipApexCowl__ApplyCollarSeat((maxMinPad  - oz) + cfg.SurfaceClearanceMm, u, v, r, placement, cfg);

        return { W : dressedW, MinW : minW, GlassW : glassLocW };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | 2D Plan Blank Contour, Tight Beaten-Lead Drape, and Clearance Proof
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Exact Ray Radius to the Flat 2D Lead Blank in (u, v)
    // ------------------------------------------------------------
    // On a pyramid apex, the blank is a full circle of radius OuterRadiusMm.
    // On a hipped ridge end, the blank is a C1-continuous rounded-corner
    // horseshoe / D-shape:
    //   - Straight vertical back cut along u = -RidgeSocketInsetMm (-94.5mm),
    //     aligned flush with the joint between RidgeCapping and RidgeEndCap;
    //   - Circular back corner fillets of radius CornerFilletRadiusMm (22mm);
    //   - Parallel return sides |v| = SideRadiusMm (140mm) past the +/-90 deg
    //     side glaze bars;
    //   - Superellipse front skirt (u >= 0) reaching OuterRadiusMm (158mm)
    //     around both +/-45 deg hips and across the end slope.
    function VghLantern__HipApexCowl__BlankRayRadius(theta, isApex, cfg) {
        if (isApex) return cfg.OuterRadiusMm;

        var ct        =  Math.cos(theta);
        var st        =  Math.sin(theta);
        var glassBack =  cfg.RidgeGlassInsetMm;
        var leadBack  =  Math.max(glassBack, cfg.RidgeSocketInsetMm);
        var apronHalf =  cfg.RidgeLeadApronHalfWidthMm;
        var sideV     =  cfg.SideRadiusMm;
        var frontU    =  cfg.OuterRadiusMm;
        var filletR   =  Math.min(cfg.CornerFilletRadiusMm, glassBack - 16, sideV - 24);

        var bCore     =  glassBack - filletR;
        var sCore     =  sideV     - filletR;
        var fCore     =  frontU    - filletR;

        function outsideCoreDist(r) {
            var u   =  r * ct;
            var av  =  Math.abs(r * st);
            var dx, dy;
            if (u < 0) {
                dx  =  Math.max(0, -u - bCore);
                dy  =  Math.max(0, av - sCore);
                return Math.sqrt((dx * dx) + (dy * dy));
            }
            var nu  =  u  / Math.max(10, fCore);
            var nv  =  av / Math.max(10, sCore);
            var p   =  2.35;
            var rho =  Math.pow(Math.pow(nu, p) + Math.pow(nv, p), 1 / p);
            if (rho <= 1.0) return 0.0;
            var avgScale  =  0.5 * (fCore + sCore);
            return (rho - 1.0) * avgScale;
        }

        var lo  =  35.0;
        var hi  =  Math.max(frontU, sideV) + leadBack;
        var step, mid;
        for (step = 0; step < 20; step++) {
            mid  =  0.5 * (lo + hi);
            if (outsideCoreDist(mid) <= filletR) lo = mid;
            else hi = mid;
        }
        var rGlassTongue  =  0.5 * (lo + hi);

        // On the ridge side (ct < 0), step outward from u = -RidgeGlassInsetMm
        // (-62mm on the glass) to u = -RidgeSocketInsetMm (-70mm over the ridge
        // lead flashing) right as |v| crosses the ridge flashing apron edge (91mm).
        if (ct < -0.05) {
            var rRidgeLead  =  leadBack / (-ct);
            var midBack     =  0.5 * (glassBack + leadBack);
            var stepDeg     =  Math.atan2(apronHalf, -midBack) / DEG_TO_RAD;
            var absDeg      =  Math.abs(theta) / DEG_TO_RAD;
            var halfBand    =  2.2;
            if (absDeg >= stepDeg + halfBand) {
                return rRidgeLead;
            }
            if (absDeg > stepDeg - halfBand) {
                var tStep     =  (absDeg - (stepDeg - halfBand)) / (2 * halfBand);
                var cosBlend  =  0.5 * (1 - Math.cos(Math.PI * tStep));
                return rGlassTongue + ((rRidgeLead - rGlassTongue) * cosBlend);
            }
        }

        return rGlassTongue;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tight Beaten-Lead Heightfield Relaxation (Two-Bound)
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__RelaxHeightfield(uGrid, vGrid, obsGrid, minGrid, cfg) {
        var nr      =  uGrid.length - 1;
        var nCols   =  uGrid[0].length;
        var maxTan  =  cfg.MaxBossingSlopeTan;
        var w       =  [];
        var i, j;

        for (i = 0; i <= nr; i++) {
            w.push(obsGrid[i].slice());
        }

        function relaxEdge(iA, jA, iB, jB) {
            var du    =  uGrid[iA][jA] - uGrid[iB][jB];
            var dv    =  vGrid[iA][jA] - vGrid[iB][jB];
            var dist  =  Math.sqrt((du * du) + (dv * dv));
            var drop  =  maxTan * dist;
            if (w[iA][jA] - drop > w[iB][jB]) w[iB][jB]  =  w[iA][jA] - drop;
            if (w[iB][jB] - drop > w[iA][jA]) w[iA][jA]  =  w[iB][jB] - drop;
        }

        var sweep, jNext;
        for (sweep = 0; sweep < 6; sweep++) {
            for (i = 0; i <= nr; i++) {
                for (j = 0; j < nCols; j++) {
                    jNext  =  (j + 1) % nCols;
                    if (i < nr) {
                        relaxEdge(i, j, i + 1, j);
                        relaxEdge(i, j, i + 1, jNext);
                        relaxEdge(i + 1, j, i, jNext);
                    }
                    relaxEdge(i, j, i, jNext);
                }
            }
            var maxCenter  =  w[0][0];
            for (j = 1; j < nCols; j++) {
                if (w[0][j] > maxCenter) maxCenter = w[0][j];
            }
            for (j = 0; j < nCols; j++) w[0][j] = maxCenter;
        }

        // Compact beaten-lead fillet pass: rounds top arrises down toward minGrid
        // and rounds concave valley roots across 2-3 fine quads without soap-film
        // tenting across the flat glass bays or vertical cheeks.
        var iter, nextW, sumW, weightSum, nbList, k, ni, nj, du2, dv2, wt;
        var blend  =  cfg.RelaxationBlend;

        for (iter = 0; iter < cfg.RelaxationIterations; iter++) {
            nextW  =  [];
            for (i = 0; i <= nr; i++) nextW.push(w[i].slice());

            for (i = 1; i <= nr; i++) {
                for (j = 0; j < nCols; j++) {
                    sumW       =  0;
                    weightSum  =  0;
                    nbList     =  [
                        [i - 1, j],
                        [i, (j + nCols - 1) % nCols],
                        [i, (j + 1) % nCols]
                    ];
                    if (i < nr) nbList.push([i + 1, j]);

                    for (k = 0; k < nbList.length; k++) {
                        ni   =  nbList[k][0];
                        nj   =  nbList[k][1];
                        du2  =  uGrid[i][j] - uGrid[ni][nj];
                        dv2  =  vGrid[i][j] - vGrid[ni][nj];
                        wt   =  1 / (Math.sqrt((du2 * du2) + (dv2 * dv2)) + 1.5);
                        sumW       +=  w[ni][nj] * wt;
                        weightSum  +=  wt;
                    }

                    if (weightSum > 0) {
                        var cand  =  ((1 - blend) * w[i][j]) + (blend * (sumW / weightSum));
                        if (cand < minGrid[i][j]) cand = minGrid[i][j];
                        nextW[i][j]  =  cand;
                    }
                }
            }

            var avg1  =  0;
            for (j = 0; j < nCols; j++) avg1 += nextW[1][j];
            avg1  =  Math.max(minGrid[0][0], avg1 / nCols);
            for (j = 0; j < nCols; j++) nextW[0][j] = avg1;

            w  =  nextW;
        }

        return w;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Verify and Lift Any Sub-Triangle Chord Grazing Underlying Metal
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__EnforceTriangleClearance(uGrid, vGrid, wGrid, placement, substrate, cfg, pitchDeg) {
        var nr       =  uGrid.length - 1;
        var nCols    =  uGrid[0].length;
        var lift     =  [];
        var touched  =  [];
        var i, j, j1;

        for (i = 0; i <= nr; i++) {
            var zRow  =  [];
            var tRow  =  [];
            for (j = 0; j < nCols; j++) {
                zRow.push(0);
                tRow.push(false);
            }
            lift.push(zRow);
            touched.push(tRow);
        }

        function checkBarycentric(iA, jA, iB, jB, iC, jC, bA, bB, bC) {
            var uP    =  bA * uGrid[iA][jA] + bB * uGrid[iB][jB] + bC * uGrid[iC][jC];
            var vP    =  bA * vGrid[iA][jA] + bB * vGrid[iB][jB] + bC * vGrid[iC][jC];
            var wTri  =  bA * wGrid[iA][jA] + bB * wGrid[iB][jB] + bC * wGrid[iC][jC];
            var rP    =  Math.sqrt((uP * uP) + (vP * vP));
            var reqW  =  VghLantern__HipApexCowl__SampleObstacleLocalW(uP, vP, rP, placement, substrate, cfg, pitchDeg, true).W;
            var def   =  (reqW + 0.25) - wTri;
            if (def > 0) {
                if (def > lift[iA][jA]) { lift[iA][jA] = def; touched[iA][jA] = true; }
                if (def > lift[iB][jB]) { lift[iB][jB] = def; touched[iB][jB] = true; }
                if (def > lift[iC][jC]) { lift[iC][jC] = def; touched[iC][jC] = true; }
            }
        }

        for (i = 1; i < nr; i++) {
            for (j = 0; j < nCols; j++) {
                j1  =  (j + 1) % nCols;
                checkBarycentric(i, j, i + 1, j, i + 1, j1, 0.5, 0.5, 0.0);
                checkBarycentric(i, j, i + 1, j, i + 1, j1, 0.0, 0.5, 0.5);
                checkBarycentric(i, j, i + 1, j, i + 1, j1, 0.5, 0.0, 0.5);
                checkBarycentric(i, j, i + 1, j, i + 1, j1, 1 / 3, 1 / 3, 1 / 3);
                checkBarycentric(i, j, i + 1, j1, i, j1,    0.5, 0.0, 0.5);
                checkBarycentric(i, j, i + 1, j1, i, j1,    1 / 3, 1 / 3, 1 / 3);
                checkBarycentric(i + 1, j, i, j1, i, j,     0.5, 0.5, 0.0);
            }
        }

        for (i = 0; i <= nr; i++) {
            for (j = 0; j < nCols; j++) {
                wGrid[i][j] += lift[i][j];
            }
        }

        // Single local feather pass restricted to immediate neighbours of lifted vertices
        var nextW  =  [];
        for (i = 0; i <= nr; i++) nextW.push(wGrid[i].slice());
        for (i = 1; i <= nr; i++) {
            var iUp  =  i < nr ? (i + 1) : nr;
            for (j = 0; j < nCols; j++) {
                var prevJ  =  (j + nCols - 1) % nCols;
                var nextJ  =  (j + 1) % nCols;
                if (!touched[i][j] && !touched[i - 1][j] && !touched[iUp][j] && !touched[i][prevJ] && !touched[i][nextJ]) {
                    continue;
                }
                var avgNb  =  0.25 * (wGrid[i - 1][j] + wGrid[iUp][j] + wGrid[i][prevJ] + wGrid[i][nextJ]);
                if (avgNb > nextW[i][j]) {
                    nextW[i][j]  =  0.65 * nextW[i][j] + 0.35 * avgNb;
                }
            }
        }

        return nextW;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compute Outward Unit Normals Over the 360-Degree Surface
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__ComputeGridNormals(uGrid, vGrid, wGrid) {
        var nr       =  uGrid.length - 1;
        var nCols    =  uGrid[0].length;
        var normals  =  [];
        var i, j, iPrev, iNext, jPrev, jNext, drVec, dtVec, n;

        var cx = 0, cy = 0, cz = 0;
        for (j = 0; j < nCols; j++) {
            jNext   =  (j + 1) % nCols;
            var a   =  { x : uGrid[1][j]     - uGrid[0][0], y : vGrid[1][j]     - vGrid[0][0], z : wGrid[1][j]     - wGrid[0][0] };
            var b   =  { x : uGrid[1][jNext] - uGrid[0][0], y : vGrid[1][jNext] - vGrid[0][0], z : wGrid[1][jNext] - wGrid[0][0] };
            var fn  =  VghLantern__HipApexCowl__Cross(a, b);
            cx += fn.x; cy += fn.y; cz += fn.z;
        }
        var cNorm  =  VghLantern__HipApexCowl__Normalise({ x : cx, y : cy, z : cz }) || { x : 0, y : 0, z : 1 };
        if (cNorm.z < 0.2) cNorm  =  { x : 0, y : 0, z : 1 };

        var row0  =  [];
        for (j = 0; j < nCols; j++) row0.push(cNorm);
        normals.push(row0);

        for (i = 1; i <= nr; i++) {
            var row  =  [];
            iPrev    =  i - 1;
            iNext    =  i < nr ? (i + 1) : i;

            for (j = 0; j < nCols; j++) {
                jPrev  =  (j + nCols - 1) % nCols;
                jNext  =  (j + 1) % nCols;

                drVec  =  {
                    x : uGrid[iNext][j] - uGrid[iPrev][j],
                    y : vGrid[iNext][j] - vGrid[iPrev][j],
                    z : wGrid[iNext][j] - wGrid[iPrev][j]
                };
                dtVec  =  {
                    x : uGrid[i][jNext] - uGrid[i][jPrev],
                    y : vGrid[i][jNext] - vGrid[i][jPrev],
                    z : wGrid[i][jNext] - wGrid[i][jPrev]
                };

                n  =  VghLantern__HipApexCowl__Normalise(VghLantern__HipApexCowl__Cross(drVec, dtVec));
                if (!n || n.z < 0.1) n  =  { x : 0, y : 0, z : 1 };
                row.push(n);
            }
            normals.push(row);
        }

        return normals;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Face Normal and Soft / Smooth Edge Flags for SketchUp Export
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__FaceNormal(vertices, loop) {
        var a  =  vertices[loop[0]];
        var b  =  vertices[loop[1]];
        var c  =  vertices[loop[2]];
        return VghLantern__HipApexCowl__Normalise(VghLantern__HipApexCowl__Cross(
            VghLantern__HipApexCowl__Sub(b, a),
            VghLantern__HipApexCowl__Sub(c, a)
        ));
    }

    function VghLantern__HipApexCowl__ComputeEdgeStyles(vertices, faces, faceGroups, softMaxDeg) {
        var normals    =  [];
        var edgeMap    =  {};
        var edgeOrder  =  [];
        var f, loop, k, iA, iB, lo, hi, key, entry;

        for (f = 0; f < faces.length; f++) {
            normals.push(VghLantern__HipApexCowl__FaceNormal(vertices, faces[f]));
        }

        for (f = 0; f < faces.length; f++) {
            loop  =  faces[f];
            for (k = 0; k < loop.length; k++) {
                iA  =  loop[k];
                iB  =  loop[(k + 1) % loop.length];
                if (iA === iB) continue;
                lo   =  iA < iB ? iA : iB;
                hi   =  iA < iB ? iB : iA;
                key  =  lo + '|' + hi;
                if (!edgeMap[key]) {
                    edgeMap[key]  =  { A : lo, B : hi, Faces : [f] };
                    edgeOrder.push(key);
                } else {
                    edgeMap[key].Faces.push(f);
                }
            }
        }

        var cosSoft  =  Math.cos((Number(softMaxDeg) || FALLBACK_SOFT_EDGE_MAX_DEG) * DEG_TO_RAD);
        var edges    =  [];
        var f0, f1, g0, g1, n1, n2, isSoft;

        for (k = 0; k < edgeOrder.length; k++) {
            entry   =  edgeMap[edgeOrder[k]];
            isSoft  =  false;
            if (entry.Faces.length === 2) {
                f0  =  entry.Faces[0];
                f1  =  entry.Faces[1];
                g0  =  faceGroups[f0];
                g1  =  faceGroups[f1];
                if (g0 === g1) {
                    if (g0 === 0 || g0 === 1) {
                        isSoft  =  true;
                    } else {
                        n1  =  normals[f0];
                        n2  =  normals[f1];
                        if (n1 && n2 && VghLantern__HipApexCowl__Dot(n1, n2) >= cosSoft) {
                            isSoft  =  true;
                        }
                    }
                }
            }
            edges.push({
                A            : entry.A,
                B            : entry.B,
                Soft         : isSoft,
                Smooth       : isSoft,
                Hidden       : false,
                CastsShadows : !isSoft
            });
        }

        return edges;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Closed Manifold Cowl Solid in Placement-Local Space
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__BuildSingleCowlSolid(placement, substrate, cfg, pitchDeg) {
        var isApex  =  placement.Role === ANCHOR_ROLE_APEX;
        var nr      =  cfg.RadialRings;
        var nCols   =  cfg.AngularStepsFullCircle;
        if (nCols % 4 !== 0) nCols += (4 - (nCols % 4));

        var thetas  =  [];
        var blankR  =  [];
        var j, i;

        for (j = 0; j < nCols; j++) {
            var th  =  -Math.PI + (TWO_PI * (j / nCols));
            thetas.push(th);
            blankR.push(VghLantern__HipApexCowl__BlankRayRadius(th, isApex, cfg));
        }

        // Pass 1: Measure rib height along the flat blank perimeter so climbing
        // over glaze bars and hip rolls pulls the skirt edge inward into smooth
        // arches while flat glass bays hang down in rounded tongues.
        var rawPullback  =  [];
        for (j = 0; j < nCols; j++) {
            var rB    =  blankR[j];
            var uB    =  rB * Math.cos(thetas[j]);
            var vB    =  rB * Math.sin(thetas[j]);
            var smpB  =  VghLantern__HipApexCowl__SampleObstacleLocalW(uB, vB, rB, placement, substrate, cfg, pitchDeg, false);
            var lift  =  Math.max(0, smpB.W - smpB.GlassW);
            var pb    =  Math.min(cfg.MaxRibPullbackMm, cfg.RibPullbackFactor * lift);

            // Keep the ridge-lead step and straight back cut untouched on a ridge end.
            if (!isApex) {
                var absDeg  =  Math.abs(thetas[j]) / DEG_TO_RAD;
                if (absDeg >= 114.0) {
                    pb  =  0.0;
                } else if (absDeg > 98.0) {
                    var tMask  =  (absDeg - 98.0) / 16.0;
                    pb        *=  0.5 * (1 + Math.cos(Math.PI * tMask));
                }
            }
            rawPullback.push(pb);
        }

        var smoothPb  =  rawPullback.slice();
        var smPass, nextPb;
        for (smPass = 0; smPass < 8; smPass++) {
            nextPb  =  smoothPb.slice();
            for (j = 0; j < nCols; j++) {
                if (!isApex && (Math.abs(thetas[j]) / DEG_TO_RAD) >= 114.0) {
                    nextPb[j]  =  0.0;
                    continue;
                }
                nextPb[j]  =  0.25 * smoothPb[(j + nCols - 1) % nCols] +
                              0.50 * smoothPb[j] +
                              0.25 * smoothPb[(j + 1) % nCols];
            }
            smoothPb  =  nextPb;
        }

        var hemR  =  [];
        for (j = 0; j < nCols; j++) {
            hemR.push(Math.max(60.0, blankR[j] - smoothPb[j]));
        }

        // Pass 2: Drape vertical rays on the dressed 360-degree plan blank,
        // apply tight beaten-lead relaxation, and prove sub-triangle clearance.
        var uGrid    =  [];
        var vGrid    =  [];
        var obsGrid  =  [];
        var minGrid  =  [];

        for (i = 0; i <= nr; i++) {
            var uRow    =  [];
            var vRow    =  [];
            var oRow    =  [];
            var mRow    =  [];
            var frac    =  i / nr;
            for (j = 0; j < nCols; j++) {
                var rCur  =  hemR[j] * frac;
                var u     =  rCur * Math.cos(thetas[j]);
                var v     =  rCur * Math.sin(thetas[j]);
                var smp   =  VghLantern__HipApexCowl__SampleObstacleLocalW(u, v, rCur, placement, substrate, cfg, pitchDeg, false);
                uRow.push(u);
                vRow.push(v);
                oRow.push(smp.W);
                mRow.push(smp.MinW);
            }
            uGrid.push(uRow);
            vGrid.push(vRow);
            obsGrid.push(oRow);
            minGrid.push(mRow);
        }

        var wGrid    =  VghLantern__HipApexCowl__RelaxHeightfield(uGrid, vGrid, obsGrid, minGrid, cfg);
        wGrid        =  VghLantern__HipApexCowl__EnforceTriangleClearance(uGrid, vGrid, wGrid, placement, substrate, cfg, pitchDeg);
        var normals  =  VghLantern__HipApexCowl__ComputeGridNormals(uGrid, vGrid, wGrid);
        var thick    =  cfg.LeadThicknessMm;

        // Build deduplicated bottom + top vertex array (single shared center vertex at i = 0)
        var vertices    =  [];
        var botIndices  =  [];
        var topIndices  =  [];

        var botCenter  =  0;
        vertices.push({ x : 0, y : 0, z : wGrid[0][0] });
        var cNorm      =  normals[0][0];
        var topCenter  =  1;
        vertices.push({
            x : cNorm.x * thick,
            y : cNorm.y * thick,
            z : wGrid[0][0] + (cNorm.z * thick)
        });

        var rowBot0  =  [];
        var rowTop0  =  [];
        for (j = 0; j < nCols; j++) {
            rowBot0.push(botCenter);
            rowTop0.push(topCenter);
        }
        botIndices.push(rowBot0);
        topIndices.push(rowTop0);

        for (i = 1; i <= nr; i++) {
            var rBot  =  [];
            var rTop  =  [];
            for (j = 0; j < nCols; j++) {
                var nrm  =  normals[i][j];
                var uBot =  uGrid[i][j];
                var vBot =  vGrid[i][j];
                var wBot =  wGrid[i][j];
                var uTop =  uBot + (nrm.x * thick);
                if (!isApex && uTop < -cfg.RidgeSocketInsetMm - 0.3) {
                    uTop  =  -cfg.RidgeSocketInsetMm - 0.3;
                }

                rBot.push(vertices.length);
                vertices.push({ x : uBot, y : vBot, z : wBot });

                rTop.push(vertices.length);
                vertices.push({
                    x : uTop,
                    y : vBot + (nrm.y * thick),
                    z : wBot + (nrm.z * thick)
                });
            }
            botIndices.push(rBot);
            topIndices.push(rTop);
        }

        // Stitch watertight 360-degree manifold solid (V - E + F = 2) with
        // surface group IDs (0 = top sheet, 1 = underside, 2 = 2mm cut hem)
        var faces       =  [];
        var faceGroups  =  [];
        var j1, midTheta, t00, t10, t11, t01, b00, b10, b11, b01;

        function pushFace(tri, grp) {
            faces.push(tri);
            faceGroups.push(grp);
        }

        // 1. Center apex fan (i = 0 to i = 1)
        for (j = 0; j < nCols; j++) {
            j1  =  (j + 1) % nCols;
            pushFace([topCenter, topIndices[1][j], topIndices[1][j1]], 0);
            pushFace([botCenter, botIndices[1][j1], botIndices[1][j]], 1);
        }

        // 2. Radial quad bands (i = 1 .. nr - 1), split mirror-symmetrically across theta = 0
        for (i = 1; i < nr; i++) {
            for (j = 0; j < nCols; j++) {
                j1        =  (j + 1) % nCols;
                midTheta  =  0.5 * (thetas[j] + (j1 === 0 ? Math.PI : thetas[j1]));

                t00  =  topIndices[i][j];
                t10  =  topIndices[i + 1][j];
                t11  =  topIndices[i + 1][j1];
                t01  =  topIndices[i][j1];

                b00  =  botIndices[i][j];
                b10  =  botIndices[i + 1][j];
                b11  =  botIndices[i + 1][j1];
                b01  =  botIndices[i][j1];

                if (midTheta >= 0) {
                    pushFace([t00, t10, t11], 0);
                    pushFace([t00, t11, t01], 0);
                    pushFace([b00, b11, b10], 1);
                    pushFace([b00, b01, b11], 1);
                } else {
                    pushFace([t00, t10, t01], 0);
                    pushFace([t10, t11, t01], 0);
                    pushFace([b00, b01, b10], 1);
                    pushFace([b10, b01, b11], 1);
                }
            }
        }

        // 3. Continuous 360-degree 2mm outer cut hem (i = nr)
        for (j = 0; j < nCols; j++) {
            j1  =  (j + 1) % nCols;
            pushFace([botIndices[nr][j], botIndices[nr][j1], topIndices[nr][j1]], 2);
            pushFace([botIndices[nr][j], topIndices[nr][j1], topIndices[nr][j]],  2);
        }

        var edges  =  VghLantern__HipApexCowl__ComputeEdgeStyles(vertices, faces, faceGroups, cfg.SoftEdgeMaxAngleDegrees);

        var sigParts  =  [placement.Role, vertices.length, faces.length];
        var stepIdx   =  Math.max(1, Math.floor(vertices.length / 24));
        for (i = 0; i < vertices.length; i += stepIdx) {
            sigParts.push(
                Math.round(vertices[i].x * 10) + ',' +
                Math.round(vertices[i].y * 10) + ',' +
                Math.round(vertices[i].z * 10)
            );
        }

        return {
            Vertices   : vertices,
            Faces      : faces,
            FaceGroups : faceGroups,
            Edges      : edges,
            Signature  : sigParts.join(';')
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Transform a Placement-Local Solid Into Model Millimetre Space
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__TransformSolidToModel(localSolid, placement) {
        if (!localSolid || !placement) return null;

        var ox  =  placement.Origin.x;
        var oy  =  placement.Origin.y;
        var oz  =  placement.Origin.z;
        var X   =  placement.XAxis;
        var Y   =  placement.YAxis;
        var Z   =  placement.ZAxis;

        var outVerts  =  [];
        var i, p;

        for (i = 0; i < localSolid.Vertices.length; i++) {
            p  =  localSolid.Vertices[i];
            outVerts.push({
                x : ox + (p.x * X.x) + (p.y * Y.x) + (p.z * Z.x),
                y : oy + (p.x * X.y) + (p.y * Y.y) + (p.z * Z.y),
                z : oz + (p.x * X.z) + (p.y * Y.z) + (p.z * Z.z)
            });
        }

        return {
            Vertices   : outVerts,
            Faces      : localSolid.Faces,
            FaceGroups : localSolid.FaceGroups,
            Edges      : localSolid.Edges
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Sample the Flat 2D Unpunched Lead Blank Contour (Model mm)
    // ------------------------------------------------------------
    // Pure read-only wrapper around BlankRayRadius so the Lead Manufacture Sheet
    // draws the exact flat blank the 3D cowl drapes from, without duplicating a
    // single formula. Returns { Points: [[u,v]...], MinU, MaxU, MinV, MaxV,
    // WidthMm, LengthMm, AreaSqMm, CollarRadiusMm, IsApex }.
    function VghLantern__HipApexCowl__FlatBlankOutline(isApex, stepCount) {
        var cfg    =  VghLantern__HipApexCowl__Config();
        var steps  =  Math.max(24, Math.round(Number(stepCount) || 96));
        var pts    =  [];
        var minU   =  Infinity;
        var maxU   = -Infinity;
        var minV   =  Infinity;
        var maxV   = -Infinity;
        var i, theta, r, u, v;

        for (i = 0; i < steps; i++) {
            theta  =  -Math.PI + ((i / steps) * TWO_PI);
            r      =  VghLantern__HipApexCowl__BlankRayRadius(theta, isApex === true, cfg);
            u      =  r * Math.cos(theta);
            v      =  r * Math.sin(theta);
            pts.push([u, v]);
            if (u < minU) minU = u;
            if (u > maxU) maxU = u;
            if (v < minV) minV = v;
            if (v > maxV) maxV = v;
        }

        // Shoelace area in mm2
        var area2  =  0;
        var a, b;
        for (i = 0; i < pts.length; i++) {
            a       =  pts[i];
            b       =  pts[(i + 1) % pts.length];
            area2  +=  (a[0] * b[1]) - (b[0] * a[1]);
        }

        return {
            Points         : pts,
            MinU           : minU,
            MaxU           : maxU,
            MinV           : minV,
            MaxV           : maxV,
            LengthMm       : maxU - minU,
            WidthMm        : maxV - minV,
            AreaSqMm       : Math.abs(area2) * 0.5,
            CollarRadiusMm : cfg.BossCollarRadiusMm,
            IsApex         : isApex === true
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Every Hip Apex Cowl Solid for a Solved Lantern
    // ------------------------------------------------------------
    function VghLantern__HipApexCowl__BuildCowls(skeleton, barSet, lantern, sectionInputs) {
        var cfg         =  VghLantern__HipApexCowl__Config();
        var placements  =  VghLantern__HipApexCowl__Placements(skeleton, lantern);
        var result      =  {
            Config     : cfg,
            Spec       : cfg.Spec,
            Placements : placements,
            Cowls      : []
        };
        if (!cfg.Enabled || placements.length === 0) return result;

        var RidgeGeom  =  VghLantern__HipApexCowl__RidgeGeometry();
        var pitchDeg   =  RidgeGeom ? RidgeGeom.VghLantern__RidgeAssembly__PitchDegrees(skeleton) : 22.5;
        var i, placement, substrate, localSolid, modelSolid;

        for (i = 0; i < placements.length; i++) {
            placement   =  placements[i];
            substrate   =  VghLantern__HipApexCowl__BuildSubstrate(skeleton, barSet, placement, cfg, sectionInputs || {});
            localSolid  =  VghLantern__HipApexCowl__BuildSingleCowlSolid(placement, substrate, cfg, pitchDeg);
            modelSolid  =  VghLantern__HipApexCowl__TransformSolidToModel(localSolid, placement);
            if (!localSolid || !modelSolid) continue;

            result.Cowls.push({
                Placement  : placement,
                LocalSolid : localSolid,
                ModelSolid : modelSolid,
                Signature  : localSolid.Signature
            });
        }

        return result;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__HipApexCowl__Config                 : VghLantern__HipApexCowl__Config,
        VghLantern__HipApexCowl__Placements             : VghLantern__HipApexCowl__Placements,
        VghLantern__HipApexCowl__FlatBlankOutline       : VghLantern__HipApexCowl__FlatBlankOutline,
        VghLantern__HipApexCowl__BuildCowls             : VghLantern__HipApexCowl__BuildCowls,
        VghLantern__HipApexCowl__TransformSolidToModel  : VghLantern__HipApexCowl__TransformSolidToModel
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Geometry__HipApexCowl  =  VghLantern__Geometry__HipApexCowl;
