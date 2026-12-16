/* =============================================================================
   VGHLANTERN - GLAZE BAR ASSEMBLY GEOMETRY
   =============================================================================

   FILE       : VghLantern__Geometry__GlazeBarAssembly__.js
   NAMESPACE  : VghLantern
   MODULE     : Geometry - GlazeBarAssembly
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Where the decorative cap on the end of a glaze bar sits
   CREATED    : 21-Aug-2026

   DESCRIPTION:
   - The glaze bar layout says WHERE THE BARS RUN. This module says where the
     things fixed to the end of one go, in millimetre space, so the 3D viewport,
     the projected drawings and the SketchUp exporter all place them from one
     answer rather than three.
   - Contains no DOM access and no fetches, and nothing it is handed is mutated.

   ---------------------------------------------------------------------------

   THE END CAP

   45_1001 closes the cut end of the glaze bar CAP at the eaves - the bare
   extrusion section that is otherwise left on show at the bottom of every bar -
   and is welded to 45_2021. One per bar that HAS an eaves end; a bar running
   ridge to hip has none and takes none, which the layout already answers by
   publishing EavesEnd as null.

   THE ANCHOR is the station the cap extrusion itself ends at, which is the bar's
   eaves point run on along the pitch by the cap's own eaves extension. That is
   the same number the composite builder extends the cap by, read from the same
   place, so the two cannot end up in different spots.

   THE SEATING is section y 36.908 - the BASE of the cap section, which 45_2021
   declares as its own SectionMinYMm. The asset is authored from that plane
   upwards: its 26.5mm shield covers the cap's 20.792mm height and its return lip
   passes just clear of the cap apex at 57.7.

   THE FRAME is published as three unit vectors rather than as angles, because a
   glaze bar is turned in plan AND tilted to its slope, and two angles applied in
   an order nobody wrote down is how a part ends up mirrored:

       Along    runs down the bar towards the eaves
       Across   runs across the bar
       Up       runs out through the roof

   They are built exactly as the section sweep builds its own basis, so the cap
   lands in the frame the extrusion it caps was swept in.

   HOW THE ASSET IS TURNED WITHIN THAT FRAME IS DECLARED IN THE INDEX, as three
   angles in degrees: RotationDegrees.LocalX, LocalY and LocalZ, applied in that
   order and named for the asset's OWN axes rather than for the bar's, because the
   part is what somebody is looking at when they reach for the number. An asset's authored orientation is a fact about the SketchUp file
   it came out of, and a mesh builder cannot work it out - it can only be told.
   Told in data, correcting it is a number in a JSON file; told in code, it is a
   round trip through three modules.

   ANGLES RATHER THAN AN AXIS MAPPING, deliberately. A mapping is exact but it is
   not something anybody can nudge: reading a render and deciding whether the fix
   is '-Across' or 'Up' is a puzzle, where reading one and deciding to try another
   ninety degrees is not. Angles also cannot express a mirror, so a whole class of
   inverted-normal fault is simply unreachable.

   At 0, 0, 0 the asset sits exactly as authored: its own X down the bar, its Y
   across it, its Z out through the roof. Each angle turns it about one of those
   REST axes rather than about wherever the previous turn left it, so one number
   always means the same thing however the other two are set - which is the whole
   reason these are adjustable by eye. The placement publishes the resulting
   AxisX, AxisY and AxisZ for a renderer to drop straight into a rotation matrix.

   ============================================================================= */

// =============================================================================
// REGION | Glaze Bar Assembly Geometry Module
// =============================================================================

const VghLantern__Geometry__GlazeBarAssembly = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Numeric Guards and Fallbacks
    // ------------------------------------------------------------
    const VERTICAL_DOT_LIMIT  =  0.999;                                      // <-- Above this a bar is effectively vertical
    const MIN_BAR_LENGTH_MM   =  0.5;                                        // <-- Below this a bar is degenerate

    // Mirror the glaze bar and ridge system indexes. Used only if the loaders are
    // absent, which a correctly ordered script load never allows.
    const FALLBACK_SEAT_SECTION_Y_MM      =  36.908;
    const FALLBACK_END_CAP_ASSET_ID       =  '45_1001';
    const FALLBACK_RIDGE_WEB_HALF_MM      =  6.0;                            // <-- 47_2001 Ridge Core WebHalfWidthAtGlassMm
    const FALLBACK_HIP_WEB_HALF_MM        =  6.0;                            // <-- 48_2001 Hip Core WebHalfWidthAtGlassMm
    const FALLBACK_CORE_SECTION_MAX_Y_MM  =  53.0;                           // <-- 45_2011 Glaze Bar Core SectionMaxYMm

    // Convex hull extreme vertices of 45_2011 Glaze Bar Core (section x, y mm).
    // Evaluating an oblique vertical cut plane across these eight corners gives
    // the exact saw-cut long point and short point at every pitch (10..45 deg)
    // and every hip plan angle (matches full 19-vertex section within 0.001 mm).
    const FALLBACK_CORE_EXTREME_POINTS  =  [
        { x:  19.5, y:   5.0 },
        { x: -19.5, y:   5.0 },
        { x:  19.5, y:   0.0 },
        { x: -19.5, y:   0.0 },
        { x:   5.0, y:  53.0 },
        { x:  -5.0, y:  53.0 },
        { x:  2.52, y: -20.0 },
        { x: -2.52, y: -20.0 }
    ];

    const PART_KEY_CORE  =  'core';
    const PART_KEY_CAP   =  'cap';
    const PART_KEY_TRIM  =  'trim';

    const UPPER_KIND_RIDGE_SIDE  =  'ridgeSide';                             // <-- Long slope bar meeting the vertical side web of 47_2001
    const UPPER_KIND_RIDGE_END   =  'ridgeEnd';                              // <-- Hip end centre bar meeting the vertical end face of 47_2001
    const UPPER_KIND_HIP         =  'hip';                                   // <-- Jack rafter meeting the vertical side web of 48_2001 hip core
    const UPPER_KIND_VENT_KERB   =  'ventKerb';                              // <-- Stopped bar below a roof vent meeting 44_2006 kerb cill weather bar

    // A stopped bar under a roof vent ends at the down-slope face of the 71 mm
    // kerb bottom timber rail (44_2003, ds - s0 = 631 mm), where the glaze bar
    // cap (45_2021) and internal trim (45_2032) stop. The mill-aluminium kerb
    // cill weather bar (44_2006) sits on the same kerb rail with its front
    // upright web face at ds - s0 = 605 mm and front glazing lip at 605..620 mm
    // (v = -5..0 mm). Extending the stopped glaze bar aluminium core (45_2011)
    // by 26 mm up-slope seats its glazing wings (v = 0..5 mm) across the lip
    // and butts its upright web flush against 44_2006 at every roof pitch.
    const VENT_KERB_CORE_EXTENSION_MM  =  26.0;

    const DEG_TO_RAD  =  Math.PI / 180;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Loader Access
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Modules This One Reads From, if Present
    // ------------------------------------------------------------
    function VghLantern__GlazeBarAssembly__Loader() {
        return window.VghLantern__AppData__GlazeBarSystemLoader || null;
    }
    function VghLantern__GlazeBarAssembly__BaseFrame() {
        return window.VghLantern__Geometry__BaseFrameAssembly || null;
    }
    function VghLantern__GlazeBarAssembly__RidgeLoader() {
        return window.VghLantern__AppData__RidgeSystemLoader || null;
    }
    function VghLantern__GlazeBarAssembly__HipLoader() {
        return window.VghLantern__AppData__HipSystemLoader || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Half Width of the Ridge Core Vertical Web (synchronous)
    // ------------------------------------------------------------
    // Read from VghLantern__RidgeSystem__Index__.json (47_2001 core part) so the
    // plumb cut plane lands flush against the vertical face of the ridge web
    // without hardcoding the section thickness here.
    function VghLantern__GlazeBarAssembly__RidgeCoreWebHalfWidthMm() {
        var ridgeLoader  =  VghLantern__GlazeBarAssembly__RidgeLoader();
        var corePart     =  (ridgeLoader && typeof ridgeLoader.VghLantern__RidgeSystemLoader__GetPart === 'function')
            ? ridgeLoader.VghLantern__RidgeSystemLoader__GetPart(PART_KEY_CORE)
            : null;
        var value  =  corePart ? Number(corePart.WebHalfWidthAtGlassMm) : NaN;
        return (isFinite(value) && value >= 0) ? value : FALLBACK_RIDGE_WEB_HALF_MM;
    }
    // ------------------------------------------------------------


    // FUNCTION | Half Width of the Hip Core Vertical Web (synchronous)
    // ------------------------------------------------------------
    // Read from VghLantern__HipSystem__Index__.json (48_2001 core part) so every
    // jack rafter core plumb-mitres flush against the vertical side web face of
    // the 12 mm hip core web (x = +/-6 mm, flat from section y -40.5 to +58 mm).
    function VghLantern__GlazeBarAssembly__HipCoreWebHalfWidthMm() {
        var hipLoader  =  VghLantern__GlazeBarAssembly__HipLoader();
        var corePart   =  (hipLoader && typeof hipLoader.VghLantern__HipSystemLoader__GetPart === 'function')
            ? hipLoader.VghLantern__HipSystemLoader__GetPart(PART_KEY_CORE)
            : null;
        var value  =  corePart ? Number(corePart.WebHalfWidthAtGlassMm) : NaN;
        return (isFinite(value) && value >= 0) ? value : FALLBACK_HIP_WEB_HALF_MM;
    }
    // ------------------------------------------------------------


    // FUNCTION | Top Section Height of the Glaze Bar Core (synchronous)
    // ------------------------------------------------------------
    // Read from VghLantern__GlazeBarSystem__Index__.json (45_2011 core part).
    // The top of the section is the long point of a vertical plumb cut at the
    // ridge, which sets the workshop ordering length in QuantityTakeoff.
    function VghLantern__GlazeBarAssembly__CoreSectionMaxYMm() {
        var loader    =  VghLantern__GlazeBarAssembly__Loader();
        var corePart  =  (loader && typeof loader.VghLantern__GlazeBarSystemLoader__GetPart === 'function')
            ? loader.VghLantern__GlazeBarSystemLoader__GetPart(PART_KEY_CORE)
            : null;
        var value  =  corePart ? Number(corePart.SectionMaxYMm) : NaN;
        return (isFinite(value) && value > 0) ? value : FALLBACK_CORE_SECTION_MAX_Y_MM;
    }
    // ------------------------------------------------------------


    // FUNCTION | The End Cap Relationship Numbers (synchronous)
    // ------------------------------------------------------------
    // Answered from the system index so this module stays synchronous and needs
    // no asset fetch to reason about where the cap sits, exactly as the ridge
    // assembly reads its own block and end cap relationships.
    function VghLantern__GlazeBarAssembly__EndCapGeometry() {
        var loader  =  VghLantern__GlazeBarAssembly__Loader();
        var cap     =  loader ? loader.VghLantern__GlazeBarSystemLoader__EndCapRelationship() : null;

        return {
            AssetId           : cap ? (cap.AssetId || FALLBACK_END_CAP_ASSET_ID) : FALLBACK_END_CAP_ASSET_ID,
            PartName          : cap ? (cap.PartName || 'Glaze Bar End Cap')      : 'Glaze Bar End Cap',
            SeatSectionYMm    : cap && isFinite(Number(cap.SeatSectionYMm))
                                    ? Number(cap.SeatSectionYMm) : FALLBACK_SEAT_SECTION_Y_MM,
            RotationDegrees   : VghLantern__GlazeBarAssembly__RotationOf(cap),
            AlongBarOffsetMm  : cap && isFinite(Number(cap.AlongBarOffsetMm)) ? Number(cap.AlongBarOffsetMm) : 0,
            ElementType       : cap ? (cap.ElementType  || 'Trim')       : 'Trim',
            ElementRole       : cap ? (cap.ElementRole  || 'Decoration') : 'Decoration',
            SpecMaterial      : cap ? (cap.SpecMaterial || 'Powder Coated Aluminium') : 'Powder Coated Aluminium'
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Bar Frame
// -----------------------------------------------------------------------------

    // FUNCTION | The Orientation Basis of One Bar, in Model Millimetres
    // ------------------------------------------------------------
    // The same construction Env3d's SectionSolid MemberBasis uses, written here
    // in MODEL space where +z is up rather than in world space where +y is. World
    // up projected perpendicular to the member is what makes a common rafter, a
    // hip and a level ridge all read correctly without any of them being a special
    // case: on a sloping bar that projection is the slope normal, which is exactly
    // where a cap has to point.
    //
    // fromPoint to toPoint sets which way Along runs. Callers pass the INBOARD end
    // first and the eaves end second, so Along runs down the roof.
    function VghLantern__GlazeBarAssembly__Basis(fromPoint, toPoint) {
        var dx   =  toPoint.x - fromPoint.x;
        var dy   =  toPoint.y - fromPoint.y;
        var dz   =  toPoint.z - fromPoint.z;
        var len  =  Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));
        if (len < MIN_BAR_LENGTH_MM) return null;

        var along  =  { x : dx / len, y : dy / len, z : dz / len };

        // A bar this steep has nothing useful to cross world up with, so the model
        // depth axis stands in - the same fallback the 3D basis takes.
        var reference  =  Math.abs(along.z) > VERTICAL_DOT_LIMIT
            ? { x : 0, y : -1, z : 0 }
            : { x : 0, y :  0, z : 1 };

        var across  =  VghLantern__GlazeBarAssembly__Normalise(
            VghLantern__GlazeBarAssembly__Cross(reference, along));
        if (!across) return null;

        var up  =  VghLantern__GlazeBarAssembly__Normalise(
            VghLantern__GlazeBarAssembly__Cross(along, across));
        if (!up) return null;

        return { Along : along, Across : across, Up : up };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Three Declared Angles, in Degrees
    // ------------------------------------------------------------
    // All three default to zero, which places the asset exactly as authored. A
    // missing block is therefore not an error, it is 'do not turn it'.
    function VghLantern__GlazeBarAssembly__RotationOf(cap) {
        var block  =  (cap && cap.RotationDegrees) ? cap.RotationDegrees : {};

        return {
            LocalX : Number(block.LocalX) || 0,
            LocalY : Number(block.LocalY) || 0,
            LocalZ : Number(block.LocalZ) || 0
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn the Asset Within a Bar's Frame
    // ------------------------------------------------------------
    // Starts the asset square to the bar - its own X down the bar, Y across it,
    // Z out through the roof - then applies LocalX, LocalY and LocalZ in that order.
    //
    // ABOUT THE REST AXES, NOT THE PART'S CURRENT ONES. Turning about wherever the
    // previous angle left the part means each number changes what the next one does,
    // so nudging one moves the part in a way that depends on the other two. Turning
    // about the rest frame means a number always means the same thing, which is what
    // makes these adjustable by eye at all. At rest those axes ARE the bar's, which
    // is why the basis directions appear below.
    //
    // Rotations cannot mirror, so unlike an axis mapping this cannot produce an
    // inverted part however the numbers are set. The result is always right
    // handed and there is nothing to validate.
    function VghLantern__GlazeBarAssembly__ResolveRotation(rotation, basis) {
        var axes  =  {
            AxisX : basis.Along,
            AxisY : basis.Across,
            AxisZ : basis.Up
        };

        axes  =  VghLantern__GlazeBarAssembly__TurnAbout(axes, basis.Along,  rotation.LocalX);
        axes  =  VghLantern__GlazeBarAssembly__TurnAbout(axes, basis.Across, rotation.LocalY);
        axes  =  VghLantern__GlazeBarAssembly__TurnAbout(axes, basis.Up,     rotation.LocalZ);

        return axes;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Turn All Three Axes About One Direction
    // ------------------------------------------------------------
    function VghLantern__GlazeBarAssembly__TurnAbout(axes, axis, degrees) {
        if (!degrees) return axes;

        return {
            AxisX : VghLantern__GlazeBarAssembly__Rotate(axes.AxisX, axis, degrees),
            AxisY : VghLantern__GlazeBarAssembly__Rotate(axes.AxisY, axis, degrees),
            AxisZ : VghLantern__GlazeBarAssembly__Rotate(axes.AxisZ, axis, degrees)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Rodrigues Rotation of One Vector About a Unit Axis
    // ------------------------------------------------------------
    // Positive is anticlockwise looking back down the axis towards the part, which
    // is the ordinary right hand rule. Exact multiples of a quarter turn are
    // snapped, so 90 gives a clean zero rather than 6.1e-17 and a placement that
    // should be square reads as square in a debugger.
    function VghLantern__GlazeBarAssembly__Rotate(v, axis, degrees) {
        var radians  =  degrees * DEG_TO_RAD;
        var cos      =  VghLantern__GlazeBarAssembly__Snap(Math.cos(radians));
        var sin      =  VghLantern__GlazeBarAssembly__Snap(Math.sin(radians));

        var cross  =  VghLantern__GlazeBarAssembly__Cross(axis, v);
        var dot    =  (axis.x * v.x) + (axis.y * v.y) + (axis.z * v.z);
        var blend  =  dot * (1 - cos);

        return {
            x : (v.x * cos) + (cross.x * sin) + (axis.x * blend),
            y : (v.y * cos) + (cross.y * sin) + (axis.y * blend),
            z : (v.z * cos) + (cross.z * sin) + (axis.z * blend)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Snap a Trigonometric Value That Should Be Exact
    // ------------------------------------------------------------
    function VghLantern__GlazeBarAssembly__Snap(value) {
        if (Math.abs(value)     < 1e-12) return 0;
        if (Math.abs(value - 1) < 1e-12) return 1;
        if (Math.abs(value + 1) < 1e-12) return -1;
        return value;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cross Product
    // ------------------------------------------------------------
    function VghLantern__GlazeBarAssembly__Cross(a, b) {
        return {
            x : (a.y * b.z) - (a.z * b.y),
            y : (a.z * b.x) - (a.x * b.z),
            z : (a.x * b.y) - (a.y * b.x)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Normalise, or Null on a Degenerate Vector
    // ------------------------------------------------------------
    function VghLantern__GlazeBarAssembly__Normalise(v) {
        var len  =  Math.sqrt((v.x * v.x) + (v.y * v.y) + (v.z * v.z));
        if (!(len > 0)) return null;
        return { x : v.x / len, y : v.y / len, z : v.z / len };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | End Cap Placement
// -----------------------------------------------------------------------------

    // FUNCTION | Where Every Glaze Bar End Cap Sits
    // ------------------------------------------------------------
    // One placement per bar with an eaves end. Each carries the point its origin
    // goes on and the three unit vectors its local axes map onto:
    //
    //     { Id, BarId, SlopeKey, Point, Along, Across, Up }
    //
    // A bar with no eaves end - one running ridge to hip - yields nothing, and a
    // bar whose eaves extension cannot be resolved yields nothing rather than a
    // guess, so a cap never appears at a station the extrusion does not reach.
    //
    // THE SEAT is applied along Up, not along world z. The cap sits on the base
    // plane of the cap SECTION, and that plane tilts with the bar; measuring it
    // vertically would leave every cap on a sloping bar sitting proud on one side.
    function VghLantern__GlazeBarAssembly__EndCapPlacements(barSet, lantern) {
        var bars  =  (barSet && Array.isArray(barSet.Bars)) ? barSet.Bars : [];
        if (bars.length === 0) return [];

        var BaseFrame  =  VghLantern__GlazeBarAssembly__BaseFrame();
        if (!BaseFrame) {
            console.error('[VghLantern__GlazeBarAssembly] BaseFrameAssembly is not loaded - no end cap placed.');
            return [];
        }

        var relationship  =  VghLantern__GlazeBarAssembly__EndCapGeometry();
        var extensionMm   =  VghLantern__GlazeBarAssembly__CapExtensionMm(lantern);
        if (extensionMm === null) return [];

        var placements  =  [];
        var i, bar, extended, inboard, basis, axes, seat, point;

        for (i = 0; i < bars.length; i++) {
            bar  =  bars[i];
            if (!bar || (bar.EavesEnd !== 'start' && bar.EavesEnd !== 'end')) continue;

            // THE STATION | The bar's eaves point run on by the cap's own eaves
            // extension, which is where the cap extrusion is cut. The declared
            // offset is added to the same extension so a weld gap is one number in
            // the index rather than a second call with a different distance.
            extended  =  BaseFrame.VghLantern__BaseFrameAssembly__ExtendedEavesPoint(
                bar, undefined, extensionMm + relationship.AlongBarOffsetMm);
            if (!extended) continue;

            inboard  =  extended.EndKey === 'start' ? bar.End : bar.Start;
            basis    =  VghLantern__GlazeBarAssembly__Basis(inboard, extended.Point);
            if (!basis) continue;

            seat   =  relationship.SeatSectionYMm;
            point  =  {
                x : extended.Point.x + (basis.Up.x * seat),
                y : extended.Point.y + (basis.Up.y * seat),
                z : extended.Point.z + (basis.Up.z * seat)
            };

            axes  =  VghLantern__GlazeBarAssembly__ResolveRotation(relationship.RotationDegrees, basis);

            placements.push({
                Id       : 'glazeBarEndCap__' + (bar.Id || String(i)),
                BarId    : bar.Id || '',
                Role     : bar.Role || '',
                SlopeKey : bar.SlopeKey || '',
                Point    : point,

                // The asset's own axes after the declared turn. A renderer drops
                // these three straight into a rotation matrix and is done.
                AxisX    : axes.AxisX,
                AxisY    : axes.AxisY,
                AxisZ    : axes.AxisZ,

                // The bar's frame, kept alongside so a caller reasoning about the
                // BAR rather than about the part does not have to unpick the map.
                Along    : basis.Along,
                Across   : basis.Across,
                Up       : basis.Up
            });
        }

        return placements;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | How Far the Cap Extrusion Runs Past the Eaves Datum
    // ------------------------------------------------------------
    // Read from the base frame's eaves interface, which is the same source the
    // composite builder extends the cap by. Null when the interface is not
    // available, which stops a cap being placed at a station nothing else agrees
    // with rather than placing it at the datum and letting it float.
    function VghLantern__GlazeBarAssembly__CapExtensionMm(lantern) {
        var BaseFrame  =  VghLantern__GlazeBarAssembly__BaseFrame();
        if (!BaseFrame) return null;

        var iface  =  BaseFrame.VghLantern__BaseFrameAssembly__EavesInterface(lantern);
        var value  =  iface ? Number(iface.GlazeBarCapExtensionAlongPitchMm) : NaN;

        if (!isFinite(value)) {
            console.error('[VghLantern__GlazeBarAssembly] The eaves interface declares no glaze bar cap '
                + 'extension - no end cap placed.');
            return null;
        }
        return value;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | World Space Basis
// -----------------------------------------------------------------------------

    // FUNCTION | A Placement's Basis as Three World Space Columns
    // ------------------------------------------------------------
    // The placement's AxisX, AxisY and AxisZ are MODEL space directions, which is
    // the frame the SketchUp payload is written in and the frame its importer
    // applies them in. The 3D viewport cannot use them as they stand, because the
    // mesh it rotates has already had its vertices swapped into world orientation
    // by the MeshJson loader. Rotating world oriented vertices by a model space
    // basis applies the swap a second time and rolls the part a quarter turn about
    // its own X - the axis running down the bar.
    //
    // So the basis is carried across as a CHANGE OF BASIS, S * M * S inverse,
    // rather than by swapping its three vectors. Written out as columns that is
    // (S.AxisX, S.AxisZ, -S.AxisY), which is what this returns.
    //
    // IT LIVES HERE RATHER THAN IN THE VIEWPORT so there is one written down
    // answer for the two consumers to disagree from. That is not hypothetical: the
    // exporter and the viewport composed this differently for a fortnight, the
    // viewport's error was cancelled by a 90 degree LocalX dialled into the system
    // index to make it look right, and the export shipped every cap rolled a
    // quarter turn. Both forms are proper rotations and both leave the cap facing
    // down the roof and sitting the right way up, so nothing but a direct
    // comparison of the two placements catches it.
    //
    // @param placement  One record from EndCapPlacements
    // @return           { ColumnX, ColumnY, ColumnZ } unit vectors, or null
    function VghLantern__GlazeBarAssembly__WorldBasis(placement) {
        if (!placement || !placement.AxisX || !placement.AxisY || !placement.AxisZ) return null;

        var swap  =  function(v) { return { x : v.x, y : v.z, z : -v.y }; };
        var y     =  swap(placement.AxisY);

        return {
            ColumnX : swap(placement.AxisX),                                  // <-- Model +X stays world +X
            ColumnY : swap(placement.AxisZ),                                  // <-- Model +Z is world up, so it lands in column Y
            ColumnZ : { x : -y.x, y : -y.y, z : -y.z }                        // <-- Model +Y is world -Z, so it lands negated in column Z
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Ridge Plumb Cut and Combined Bar End Treatments
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Plumb Cut Inset for a Bar's Upper End, or Null
    // ------------------------------------------------------------
    // Only the aluminium glaze bar core takes the vertical plumb cut against the
    // ridge core. Long slope commons ('ridgeSide') butt the vertical side face
    // of the 12 mm ridge core web (WebHalfWidthAtGlassMm = 6 mm off the ridge
    // centreline). Hip end centre bars ('ridgeEnd') butt the flat vertical end
    // of the ridge core at the ridge end point (0 mm inset). Bars stopping on a
    // hip, pyramid apex or roof vent kerb return null and stay square cut.
    function VghLantern__GlazeBarAssembly__RidgePlumbInsetMm(partKey, bar) {
        if (partKey !== PART_KEY_CORE || !bar) return null;
        if (bar.StoppedByVentId) return null;
        if (bar.UpperEnd !== 'start' && bar.UpperEnd !== 'end') return null;

        if (bar.UpperEndKind === UPPER_KIND_RIDGE_SIDE) {
            return VghLantern__GlazeBarAssembly__RidgeCoreWebHalfWidthMm();
        }
        if (bar.UpperEndKind === UPPER_KIND_RIDGE_END) {
            return 0;
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Vertical Plumb Cut Plane at a Bar's Ridge End (Model mm)
    // ------------------------------------------------------------
    // Returns { EndKey, InsetMm, Plane : { Point, Normal } } in model mm, or null
    // when this part/bar takes no ridge plumb cut. The plane is vertical with a
    // horizontal normal pointing down-slope away from the ridge, placed InsetMm
    // horizontally off the ridge datum endpoint.
    function VghLantern__GlazeBarAssembly__RidgePlumbPlane(partKey, bar) {
        var inset  =  VghLantern__GlazeBarAssembly__RidgePlumbInsetMm(partKey, bar);
        if (inset === null) return null;

        var upper  =  bar.UpperEnd === 'start' ? bar.Start : bar.End;
        var lower  =  bar.UpperEnd === 'start' ? bar.End   : bar.Start;
        if (!upper || !lower) return null;

        var hx    =  lower.x - upper.x;
        var hy    =  lower.y - upper.y;
        var hLen  =  Math.hypot(hx, hy);
        if (hLen <= 0) return null;

        var nx  =  hx / hLen;
        var ny  =  hy / hLen;

        return {
            EndKey  : bar.UpperEnd,
            InsetMm : inset,
            Plane   : {
                Point  : { x : upper.x + (nx * inset), y : upper.y + (ny * inset), z : upper.z },
                Normal : { x : nx, y : ny, z : 0 }
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Vertical Plumb-Mitre Plane at a Jack Rafter's Hip End (Model mm)
    // ------------------------------------------------------------
    // Returns { EndKey, InsetMm, Plane : { Point, Normal } } in model mm, or null
    // when this part/bar does not meet a hip core side web. The hip core's
    // Across axis is purely horizontal, so its side web face at section x = +/-6
    // mm (flat from section y -40.51 to +58.00 mm) is an exact vertical plane
    // parallel to the hip plan line. Every vertex of 45_2011 lands inside
    // [-26.6, +57.7 mm] on that face across 10..45 deg, so the jack rafter core
    // butts flush onto 48_2001 with zero interpenetration and zero gap.
    function VghLantern__GlazeBarAssembly__HipPlumbPlane(partKey, bar) {
        if (partKey !== PART_KEY_CORE || !bar) return null;
        if (bar.StoppedByVentId) return null;
        if (bar.UpperEndKind !== UPPER_KIND_HIP) return null;
        if (bar.UpperEnd !== 'start' && bar.UpperEnd !== 'end') return null;

        var rawNormal  =  bar.UpperCutNormal;
        if (!rawNormal) return null;

        var nLen  =  Math.hypot(Number(rawNormal.x) || 0, Number(rawNormal.y) || 0);
        if (nLen <= 0) return null;

        var upper  =  bar.UpperEnd === 'start' ? bar.Start : bar.End;
        var lower  =  bar.UpperEnd === 'start' ? bar.End   : bar.Start;
        if (!upper || !lower) return null;

        var nx  =  (Number(rawNormal.x) || 0) / nLen;
        var ny  =  (Number(rawNormal.y) || 0) / nLen;
        if ((nx * (lower.x - upper.x)) + (ny * (lower.y - upper.y)) < 0) {
            nx  =  -nx;
            ny  =  -ny;
        }

        var inset  =  VghLantern__GlazeBarAssembly__HipCoreWebHalfWidthMm();
        return {
            EndKey  : bar.UpperEnd,
            InsetMm : inset,
            Plane   : {
                Point  : { x : upper.x + (nx * inset), y : upper.y + (ny * inset), z : upper.z },
                Normal : { x : nx, y : ny, z : 0 }
            }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Exact Axial Long/Short Point Deltas for an Upper Cut Plane
    // ------------------------------------------------------------
    // Projects the outer convex corners of 45_2011 along the bar's own up-slope
    // axis onto plane, returning { LongPointDeltaMm, ShortPointDeltaMm } relative
    // to the upper datum endpoint (positive lengthens the cut bar past upper).
    // At shallow pitches (10..15 deg) the glazing wing tip (+/-19.5, 5.0) sets
    // the long point on a hip compound cut; at steeper pitches the cap-head
    // corner (+/-5.0, 53.0) sets it.
    function VghLantern__GlazeBarAssembly__PlaneCutAxialExtentMm(bar, plane) {
        if (!bar || !plane || !plane.Point || !plane.Normal) return null;
        if (bar.UpperEnd !== 'start' && bar.UpperEnd !== 'end') return null;

        var upper  =  bar.UpperEnd === 'start' ? bar.Start : bar.End;
        var lower  =  bar.UpperEnd === 'start' ? bar.End   : bar.Start;
        if (!upper || !lower) return null;

        var basis  =  VghLantern__GlazeBarAssembly__Basis(lower, upper);
        if (!basis) return null;

        var along   =  basis.Along;                                           // <-- Unit vector pointing UP-SLOPE toward upper
        var across  =  basis.Across;
        var up      =  basis.Up;
        var n       =  plane.Normal;
        var denom   =  (along.x * n.x) + (along.y * n.y) + (along.z * n.z);
        if (Math.abs(denom) < 1e-6) return null;

        var maxSlide  =  -Infinity;
        var minSlide  =   Infinity;
        var i, pt, px, py, pz, slide;

        for (i = 0; i < FALLBACK_CORE_EXTREME_POINTS.length; i++) {
            pt     =  FALLBACK_CORE_EXTREME_POINTS[i];
            px     =  upper.x + (across.x * pt.x) + (up.x * pt.y);
            py     =  upper.y + (across.y * pt.x) + (up.y * pt.y);
            pz     =  upper.z + (across.z * pt.x) + (up.z * pt.y);
            slide  =  (((plane.Point.x - px) * n.x)
                    +  ((plane.Point.y - py) * n.y)
                    +  ((plane.Point.z - pz) * n.z)) / denom;
            if (slide > maxSlide) maxSlide  =  slide;
            if (slide < minSlide) minSlide  =  slide;
        }

        return {
            LongPointDeltaMm  : maxSlide,
            ShortPointDeltaMm : minSlide
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Up-Slope Core Extension Into a Roof Vent Kerb Cill Bar
    // ------------------------------------------------------------
    // Returns 26 mm for the aluminium core (45_2011) on a bar stopped under a
    // roof vent ('ventKerb'), so the core runs past the timber kerb bottom rail
    // face (ds - s0 = 631 mm) over the 44_2006 glazing lip to butt flush against
    // the 44_2006 vertical upright web (ds - s0 = 605 mm). Cap and trim stay at
    // the timber kerb face (return 0).
    function VghLantern__GlazeBarAssembly__VentKerbCoreExtensionMm(partKey, bar) {
        if (partKey !== PART_KEY_CORE || !bar) return 0;
        if (bar.UpperEndKind !== UPPER_KIND_VENT_KERB) return 0;
        if (bar.UpperEnd !== 'start' && bar.UpperEnd !== 'end') return 0;
        return VENT_KERB_CORE_EXTENSION_MM;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Extend a Bar's Upper Endpoint Along Its Own Slope
    // ------------------------------------------------------------
    function VghLantern__GlazeBarAssembly__ExtendedUpperPoint(bar, extensionMm) {
        if (!bar || !bar.Start || !bar.End || !(extensionMm > 0)) return null;
        if (bar.UpperEnd !== 'start' && bar.UpperEnd !== 'end') return null;

        var upper  =  bar.UpperEnd === 'start' ? bar.Start : bar.End;
        var lower  =  bar.UpperEnd === 'start' ? bar.End   : bar.Start;
        var dx     =  upper.x - lower.x;
        var dy     =  upper.y - lower.y;
        var dz     =  upper.z - lower.z;
        var len    =  Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));
        if (len < MIN_BAR_LENGTH_MM) return null;

        return {
            EndKey : bar.UpperEnd,
            Point  : {
                x : upper.x + ((dx / len) * extensionMm),
                y : upper.y + ((dy / len) * extensionMm),
                z : upper.z + ((dz / len) * extensionMm)
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Per-Part Length Delta at the Upper End of a Bar (Long Point)
    // ------------------------------------------------------------
    // Positive lengthens the ordered bar beyond its upper datum point, negative
    // shortens it. Three cases apply to the aluminium core (45_2011):
    //
    //   1. Vent kerb stopped bar ('ventKerb'): square-cut +26 mm up-slope so the
    //      core runs over the 44_2006 front lip to butt its upright web face.
    //   2. Jack rafter meeting a hip ('hip'): vertical plumb-mitre cut flush
    //      against the 48_2001 hip core vertical side web (6 mm off hip line);
    //      long point is evaluated across the 45_2011 outer corners.
    //   3. Ridge vertical plumb cut ('ridgeSide' / 'ridgeEnd'): for a section of
    //      height topY above the datum cut on a vertical plane set inset
    //      horizontally back from the ridge datum:
    //
    //          delta  =  (topY * sin(pitch) - inset) / cos(pitch)
    //
    // Matching the 3D solid and SketchUp prism to floating-point precision so
    // workshop cut sheets are honest.
    function VghLantern__GlazeBarAssembly__RidgePlumbLengthDeltaMm(partKey, bar) {
        var ventExt  =  VghLantern__GlazeBarAssembly__VentKerbCoreExtensionMm(partKey, bar);
        if (ventExt > 0) return ventExt;

        var hipCut  =  VghLantern__GlazeBarAssembly__HipPlumbPlane(partKey, bar);
        if (hipCut && hipCut.Plane) {
            var hipExtent  =  VghLantern__GlazeBarAssembly__PlaneCutAxialExtentMm(bar, hipCut.Plane);
            return hipExtent ? hipExtent.LongPointDeltaMm : 0;
        }

        var inset  =  VghLantern__GlazeBarAssembly__RidgePlumbInsetMm(partKey, bar);
        if (inset === null || !bar.Start || !bar.End) return 0;

        var plan  =  Math.hypot(bar.End.x - bar.Start.x, bar.End.y - bar.Start.y);
        var dz    =  Math.abs(bar.End.z - bar.Start.z);
        if (plan <= 0) return 0;

        var pitchRad  =  Math.atan2(dz, plan);
        var cosP      =  Math.cos(pitchRad);
        if (cosP <= 0) return 0;

        var topY  =  VghLantern__GlazeBarAssembly__CoreSectionMaxYMm();
        return ((topY * Math.sin(pitchRad)) - inset) / cosP;
    }
    // ------------------------------------------------------------


    // FUNCTION | Combined Eaves and Upper End Treatments for One Bar Part
    // ------------------------------------------------------------
    // The single answer both Env3d (MeshBuilder__GlazeBarComposite) and the
    // SketchUp exporter (Encoders__GlazeBars) consume, in model millimetres:
    //
    //     { StartMm, EndMm, StartPlane, EndPlane }
    //
    // Eaves rules come from BaseFrameAssembly (core +42.5 mm along pitch, cap
    // +170 mm along pitch, trim plumb cut 18 mm inboard); upper-end rules add
    // the core's +26 mm vent-kerb extension to 44_2006 or vertical ridge plumb
    // cut against the ridge core web or ridge end.
    function VghLantern__GlazeBarAssembly__EndTreatments(partKey, bar) {
        var out  =  {
            StartMm    : bar.Start,
            EndMm      : bar.End,
            StartPlane : null,
            EndPlane   : null
        };

        var BaseFrame  =  VghLantern__GlazeBarAssembly__BaseFrame();
        if (BaseFrame && (bar.EavesEnd === 'start' || bar.EavesEnd === 'end')) {
            if (partKey === PART_KEY_CORE || partKey === PART_KEY_CAP) {
                var iface      =  BaseFrame.VghLantern__BaseFrameAssembly__EavesInterface();
                var extension  =  (partKey === PART_KEY_CORE)
                    ? iface.GlazeBarCoreExtensionAlongPitchMm
                    : iface.GlazeBarCapExtensionAlongPitchMm;
                var extended   =  BaseFrame.VghLantern__BaseFrameAssembly__ExtendedEavesPoint(bar, undefined, extension);
                if (extended) {
                    if (extended.EndKey === 'start') out.StartMm  =  extended.Point;
                    if (extended.EndKey === 'end')   out.EndMm    =  extended.Point;
                }
            } else if (partKey === PART_KEY_TRIM) {
                var eavesPlane  =  BaseFrame.VghLantern__BaseFrameAssembly__TrimPlumbPlane(bar, undefined);
                if (eavesPlane) {
                    if (bar.EavesEnd === 'start') out.StartPlane  =  eavesPlane;
                    if (bar.EavesEnd === 'end')   out.EndPlane    =  eavesPlane;
                }
            }
        }

        var ventExt  =  VghLantern__GlazeBarAssembly__VentKerbCoreExtensionMm(partKey, bar);
        if (ventExt > 0) {
            var ventUpper  =  VghLantern__GlazeBarAssembly__ExtendedUpperPoint(bar, ventExt);
            if (ventUpper) {
                if (ventUpper.EndKey === 'start') out.StartMm  =  ventUpper.Point;
                if (ventUpper.EndKey === 'end')   out.EndMm    =  ventUpper.Point;
            }
        }

        var upperCut  =  VghLantern__GlazeBarAssembly__RidgePlumbPlane(partKey, bar)
                      || VghLantern__GlazeBarAssembly__HipPlumbPlane(partKey, bar);
        if (upperCut && upperCut.Plane) {
            if (upperCut.EndKey === 'start') out.StartPlane  =  upperCut.Plane;
            if (upperCut.EndKey === 'end')   out.EndPlane    =  upperCut.Plane;
        }

        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__GlazeBarAssembly__EndCapGeometry          : VghLantern__GlazeBarAssembly__EndCapGeometry,
        VghLantern__GlazeBarAssembly__ResolveRotation         : VghLantern__GlazeBarAssembly__ResolveRotation,
        VghLantern__GlazeBarAssembly__EndCapPlacements        : VghLantern__GlazeBarAssembly__EndCapPlacements,
        VghLantern__GlazeBarAssembly__WorldBasis              : VghLantern__GlazeBarAssembly__WorldBasis,
        VghLantern__GlazeBarAssembly__Basis                   : VghLantern__GlazeBarAssembly__Basis,
        VghLantern__GlazeBarAssembly__RidgeCoreWebHalfWidthMm  : VghLantern__GlazeBarAssembly__RidgeCoreWebHalfWidthMm,
        VghLantern__GlazeBarAssembly__HipCoreWebHalfWidthMm    : VghLantern__GlazeBarAssembly__HipCoreWebHalfWidthMm,
        VghLantern__GlazeBarAssembly__CoreSectionMaxYMm        : VghLantern__GlazeBarAssembly__CoreSectionMaxYMm,
        VghLantern__GlazeBarAssembly__RidgePlumbPlane          : VghLantern__GlazeBarAssembly__RidgePlumbPlane,
        VghLantern__GlazeBarAssembly__HipPlumbPlane            : VghLantern__GlazeBarAssembly__HipPlumbPlane,
        VghLantern__GlazeBarAssembly__PlaneCutAxialExtentMm    : VghLantern__GlazeBarAssembly__PlaneCutAxialExtentMm,
        VghLantern__GlazeBarAssembly__VentKerbCoreExtensionMm  : VghLantern__GlazeBarAssembly__VentKerbCoreExtensionMm,
        VghLantern__GlazeBarAssembly__RidgePlumbLengthDeltaMm  : VghLantern__GlazeBarAssembly__RidgePlumbLengthDeltaMm,
        VghLantern__GlazeBarAssembly__EndTreatments            : VghLantern__GlazeBarAssembly__EndTreatments
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Geometry__GlazeBarAssembly  =  VghLantern__Geometry__GlazeBarAssembly;
