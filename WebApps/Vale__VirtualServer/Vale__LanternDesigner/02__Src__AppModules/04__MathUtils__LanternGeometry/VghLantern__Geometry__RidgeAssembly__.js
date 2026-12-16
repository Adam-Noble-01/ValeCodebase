/* =============================================================================
   VGHLANTERN - RIDGE ASSEMBLY GEOMETRY
   =============================================================================

   FILE       : VghLantern__Geometry__RidgeAssembly__.js
   NAMESPACE  : VghLantern
   MODULE     : Geometry - RidgeAssembly
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Pure geometry for the Vale ridge and the octagonal block it dies into
   CREATED    : 12-Aug-2026

   DESCRIPTION:
   - The one place the ridge construction is reasoned about. Both render
     environments and the takeoff consume this module's answers; none re-derives
     them.
   - THE DATUM: the ridge datum is the ridge centreline the skeleton solver
     publishes, running between the two ridge end points at RidgeLevelMm. Every
     ridge section is authored about it: section 0,0 sits on the datum, section
     -y hangs into the room and +y stacks out through the roof.
   - THE STACK, from the datum outwards:
         beam          -241 .. -11    Sapele, seen from the room
         core           -53.5 .. 63   mill aluminium spine
         blocking        23.9 .. 75   timber, substrate for the lead
         flashing         2.8 .. 77   lead, the weathering projection
         cappingBlock      77 .. 97   timber upstand, capped type only
         capping           56 .. 100  powder coated aluminium, capped type only
   - THE END CAP: a cast aluminium cap closes each end of that capping, placed on
     the ridge end point over the block. It occupies the same 56..100 band and
     presents a socket face 95mm in from the end whose section is the capping's
     own outline, so the capping is cut back to that plane and the finial seats on
     the cap's 100 top face rather than on thin air.
   - PITCH: the beam depth comes from the shared timber depth table and is
     reached by STRETCHING the authored section below its moulding, never by
     scaling it. The blocking's seating faces and the flashing's wings follow the
     roof pitch and keep their declared heights over the glaze bar datum (seat
     37, lead 37 to 39) at every pitch (0.10.21).
   - LEAD RUNS (0.10.21, the D28 addendum): the ridge lead is swept in runs
     along the ridge. Over each roof vent the vent-side wing ends where the
     vent's own host lead ends, the vent record's gap before its head apron,
     following the vent down or up the slope with the pitch; the standard lead
     beside it stops at the vent's outermost own parts. PartRuns answers the
     runs for every part, so the 3D builder and the SketchUp encoder sweep the
     same breaks.
   - THE BLOCK: an octagonal turned block sits at each ridge end point with its
     origin on that point. The ridge beam and all four hip beams are plumb cut
     against its facets, 67.5mm from its centre. Its straight prism stretches in
     step with the ridge beam depth so the beam undersides keep their clearance
     above the turning.
   - Contains no DOM access and no fetches. Faces passed in are never mutated;
     transformed copies are returned.

   ---------------------------------------------------------------------------

   WHY THE BEAM IS CUT AND THE REST IS NOT

   The beam dies into the block: it is the member you see from inside the room
   and its moulded end has to finish clean on a flat facet, so it is plumb cut
   67.5mm short of the block centre at each end.

   The core, the blocking and the flashing do not. They are a welded spine and the
   weathering above it, they run the full ridge datum length and they carry on over
   the block. The overhang past the block centre is declared as zero in the system
   index rather than assumed here, so the day a real overhang is dimensioned it is
   one number in a data file and no code at all.

   The capping is the third case and is cut for a different reason again: not to
   die into the block below it, but to die into the end cap in front of it. That
   cut is a plumb plane like the beam's, taken at the end cap inset rather than the
   block facet inset, which is why EndPlanesForPart answers per part rather than
   the call site deciding.

   ============================================================================= */

// =============================================================================
// REGION | Ridge Assembly Geometry Module
// =============================================================================

const VghLantern__Geometry__RidgeAssembly = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Numeric Guards and Fallbacks
    // ------------------------------------------------------------
    const DEG_TO_RAD              =  Math.PI / 180;
    const MIN_RIDGE_LENGTH_MM     =  1;                                      // <-- Below this the ridge has collapsed to a pyramid apex
    const ROLE_RIDGE              =  'ridge';

    // Mirror the ridge system index. Used only if the loader is absent, which a
    // correctly ordered script load never allows.
    const FALLBACK_FACET_INSET_MM      =  67.5;
    const FALLBACK_BLOCK_SPLIT_Z_MM    =  -247;
    const FALLBACK_AUTHORED_PITCH_DEG  =  22.5;
    const FALLBACK_END_CAP_INSET_MM    =  95.0;

    const PART_KEY_BEAM     =  'beam';                                       // <-- Plumb cut into the block facet
    const PART_KEY_CAPPING  =  'capping';                                    // <-- Plumb cut into the end cap socket

    const ANCHOR_ROLE_RIDGE_END  =  'ridgeEnd';                              // <-- Cap with a ridge return
    const ANCHOR_ROLE_APEX       =  'apex';                                  // <-- Cap with none, four hips and no ridge

    const QUARTER_TURN_DEG  =  90;                                           // <-- Local +Y sits a quarter turn off local +X

    const ZONE_KIND_VENT       =  'vent';                                    // <-- A lead zone over a roof vent (D29 adds its hinge bays as zones of their own)
    const STATION_MATCH_MM     =  1e-6;                                      // <-- Two run cuts closer than this are one cut
    const LONG_SLOPE_DOT_MIN   =  0.5;                                       // <-- A vent's outward direction must face across the ridge, not along it
    const STILL_PITCH_EPSILON  =  1e-9;                                      // <-- At the vent record's canonical pitch the vent has not moved: no follow at all
    const CONVERGENCE_MATCH_MM    =  1.5;                                    // <-- Hip head matching a ridge end within this tolerance
    const CORE_SOFT_EDGE_DEG      =  5.0;                                    // <-- Keep V-mitre nose crease crisp while softening flat coplanar seams
    const MIN_MITRED_RIDGE_MM     =  20.0;                                   // <-- Below this ridge length the two 8.3mm end bevels would cross each other
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Loader Access
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Modules This One Reads From, if Present
    // ------------------------------------------------------------
    function VghLantern__RidgeAssembly__Loader() {
        return window.VghLantern__AppData__RidgeSystemLoader || null;
    }
    function VghLantern__RidgeAssembly__DepthTable() {
        return window.VghLantern__AppData__RidgeHipDepthTable || null;
    }
    function VghLantern__RidgeAssembly__Stretch() {
        return window.VghLantern__Geometry__StretchTools || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Block Relationship Numbers (synchronous)
    // ------------------------------------------------------------
    function VghLantern__RidgeAssembly__BlockGeometry() {
        var loader  =  VghLantern__RidgeAssembly__Loader();
        var block   =  loader ? loader.VghLantern__RidgeSystemLoader__BlockRelationship() : null;

        return {
            FacetInsetMm     : block ? Number(block.FacetInsetMm)    : FALLBACK_FACET_INSET_MM,
            StretchSplitZMm  : block ? Number(block.StretchSplitZMm) : FALLBACK_BLOCK_SPLIT_Z_MM,
            AcrossFlatsMm    : block ? Number(block.AcrossFlatsMm)   : (FALLBACK_FACET_INSET_MM * 2),
            PrismTopZMm      : block ? Number(block.PrismTopZMm)     : -27
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The End Cap Relationship Numbers (synchronous)
    // ------------------------------------------------------------
    // The one number this module actually reasons with is the capping inset. The
    // seating band is carried alongside it because it is what makes the inset
    // legible: the cap fills the same 56..100 the capping section does, so cutting
    // the capping back to the cap's socket leaves no gap and no overlap.
    //
    // The fallback mirrors the index for a lantern whose data files have not
    // loaded, exactly as the block fallbacks do.
    function VghLantern__RidgeAssembly__EndCapGeometry() {
        var loader  =  VghLantern__RidgeAssembly__Loader();
        var cap     =  loader ? loader.VghLantern__RidgeSystemLoader__EndCapRelationship() : null;

        return {
            CappingInsetMm : cap ? Number(cap.CappingInsetMm) : FALLBACK_END_CAP_INSET_MM,
            SeatBaseZMm    : cap ? Number(cap.SeatBaseZMm)    : 56,
            SeatTopZMm     : cap ? Number(cap.SeatTopZMm)     : 100
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Depth Resolution
// -----------------------------------------------------------------------------

    // FUNCTION | Resolve the Ridge and Hip Beam Depths for a Lantern
    // ------------------------------------------------------------
    // Answers the whole pair, not just the ridge, because the pair is one
    // decision and a caller holding half of it would be holding the half that
    // does not explain itself. The hip builder asks the same question of the same
    // function and gets the same answer.
    //
    // Falls back to the authored standard when the depth table is absent, which
    // draws every section exactly as exported: a lantern that has lost its data
    // files still shows a correct 22.5 degree ridge rather than nothing.
    function VghLantern__RidgeAssembly__DepthResolution(lantern, skeleton) {
        var Table  =  VghLantern__RidgeAssembly__DepthTable();
        var pitch  =  VghLantern__RidgeAssembly__PitchDegrees(skeleton);

        var ridgeAdjust  =  0;
        var hipAdjust    =  0;

        var ridgeLoader  =  VghLantern__RidgeAssembly__Loader();
        var hipLoader    =  window.VghLantern__AppData__HipSystemLoader || null;

        if (ridgeLoader) ridgeAdjust  =  ridgeLoader.VghLantern__RidgeSystemLoader__DepthAdjustmentMm(lantern);
        if (hipLoader)   hipAdjust    =  hipLoader.VghLantern__HipSystemLoader__DepthAdjustmentMm(lantern);

        if (!Table) {
            return {
                PitchDegrees        : pitch,
                SnappedPitchDegrees : FALLBACK_AUTHORED_PITCH_DEG,
                WasSnapped          : false,
                TableLoaded         : false,
                Ridge : { StandardDepthMm : 230, AdjustmentMm : 0, RequestedAdjustmentMm : ridgeAdjust, DepthMm : 230,
                          AuthoredDepthMm : 230, DeltaFromAuthoredMm : 0, WasClamped : false },
                Hip   : { StandardDepthMm : 205, AdjustmentMm : 0, RequestedAdjustmentMm : hipAdjust,   DepthMm : 205,
                          AuthoredDepthMm : 205, DeltaFromAuthoredMm : 0, WasClamped : false }
            };
        }

        return Table.VghLantern__RidgeHipDepthTable__Resolve(pitch, ridgeAdjust, hipAdjust);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Roof Pitch a Solved Skeleton Was Built At
    // ------------------------------------------------------------
    function VghLantern__RidgeAssembly__PitchDegrees(skeleton) {
        var meta   =  (skeleton && skeleton.Meta) || {};
        var pitch  =  Number(meta.PitchDegrees);
        return isFinite(pitch) && pitch > 0 ? pitch : FALLBACK_AUTHORED_PITCH_DEG;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Section Transforms
// -----------------------------------------------------------------------------

    // FUNCTION | Transform Every Resolved Part's Section for a Roof
    // ------------------------------------------------------------
    // options:
    //     PitchDegrees   the roof pitch the seating faces and wings follow
    //     BeamDeltaMm    the beam stretch, signed along section +y and negative
    //                    for a deeper beam
    //
    // Returns a NEW part list. Faces on the incoming parts are the loader's
    // memoised stitch shared by every lantern on screen and are never written
    // through - a transform that did would leave the next lantern building from a
    // section already adapted to somebody else's roof.
    //
    // A part with nothing to do passes its faces through by reference, so a build
    // at 22.5 degrees with no override allocates nothing at all.
    function VghLantern__RidgeAssembly__SectionsForPitch(parts, options) {
        if (!Array.isArray(parts)) return [];

        var Stretch  =  VghLantern__RidgeAssembly__Stretch();
        if (!Stretch) {
            console.error('[VghLantern__RidgeAssembly] StretchTools is not loaded - sections drawn as authored.');
            return parts;
        }

        var pitch      =  Number(options && options.PitchDegrees) || FALLBACK_AUTHORED_PITCH_DEG;
        var beamDelta  =  Number(options && options.BeamDeltaMm)  || 0;

        var out  =  [];
        var i, part, faces;

        for (i = 0; i < parts.length; i++) {
            part   =  parts[i];
            faces  =  VghLantern__RidgeAssembly__AdaptFaces(Stretch, part, pitch, beamDelta, null);

            out.push({
                PartKey          : part.PartKey,
                PartName         : part.PartName,
                AssetId          : part.AssetId,
                ElementType      : part.ElementType,
                ElementRole      : part.ElementRole,
                SpecMaterial     : part.SpecMaterial,
                FinishPalette    : part.FinishPalette,
                FinishSource     : part.FinishSource,
                SectionAreaSqMm  : part.SectionAreaSqMm,
                Faces            : faces
            });
        }

        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Part's Section at This Pitch
    // ------------------------------------------------------------
    // The one path every ridge section takes to its pitch, the whole ridge's
    // and a lead run's alike. follow is null for the section the ridge is
    // drawn in, or { PositiveTipFollow, NegativeTipFollow } for a lead run over
    // a roof vent (PartRuns), whose vent-side wing tip follows the vent.
    function VghLantern__RidgeAssembly__AdaptFaces(Stretch, part, pitch, beamDelta, follow) {
        var faces       =  part.Faces;
        var adaptation  =  part.PitchAdaptation;
        var applied, moves;

        // DEPTH STRETCH | The beam only. Everything past the split line
        // travels and the flanks above it lengthen to meet it.
        if (part.DepthStretch && beamDelta !== 0) {
            faces  =  Stretch.VghLantern__StretchTools__StretchFaces2d(faces, {
                Axis       : part.DepthStretch.StretchAxis || 'y',
                SplitValue : Number(part.DepthStretch.SplitYMm),
                Side       : part.DepthStretch.StretchSide || 'below',
                DeltaMm    : beamDelta
            });
        }

        // PITCH ADAPTATION | The blocking's seating faces and the flashing's
        // wings. A ridge section follows the roof pitch directly, so the
        // applied angle IS the pitch expressed as a delta from the angle the
        // section was authored at. The glass lies at the pitch itself in this
        // upright section, so that is where the held heights are measured
        // from (0.10.21: the seat and lead keep their heights over the bar
        // datum at every pitch, not only at 22.5).
        if (adaptation && adaptation.Mode === 'glassBacking') {
            faces  =  VghLantern__RidgeAssembly__BackToGlass(Stretch, faces, adaptation, pitch);
        } else if (adaptation) {
            applied  =  VghLantern__RidgeAssembly__AppliedAngleDegrees(adaptation, pitch);
            moves    =  follow
                ? Stretch.VghLantern__StretchTools__BuildPitchMoveMapSided(adaptation, applied, pitch, follow)
                : Stretch.VghLantern__StretchTools__BuildPitchMoveMap(adaptation, applied, pitch);
            if (moves.length > 0) faces  =  Stretch.VghLantern__StretchTools__ApplyMoveMap2d(faces, moves);
        }

        return faces;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Back a Corner to the Glass Underside (D36, 0.10.21)
    // ------------------------------------------------------------
    // The beam's top outer arris rises toward the glass as the pitch steepens and
    // enters it from about 37.4 degrees. Where it would, its top is backed to the
    // pitch along the glass underside (the glaze bar system's own bedding offset
    // over the bar datum, less the declared clearance); wherever it clears today,
    // nothing changes. The glass underside is read, never assumed: without the
    // glaze bar system's interface the beam is drawn as authored and says so.
    function VghLantern__RidgeAssembly__BackToGlass(Stretch, faces, adaptation, pitch) {
        // At the pitch the beam was drawn at it is the CAD standard and clears the glass by construction: the faces
        // pass through by reference, bit for bit, without asking for the glazing interface (a check harness that
        // never loads the glaze bar system then builds the 22.5 ridge without a warning).
        if (Math.abs(Number(pitch) - Number(adaptation.AuthoredAngleDegrees)) <= 1e-9) return faces;

        var GlazeBarLoader  =  window.VghLantern__AppData__GlazeBarSystemLoader || null;
        var iface           =  (GlazeBarLoader && typeof GlazeBarLoader.VghLantern__GlazeBarSystemLoader__GlazingInterface === 'function')
            ? GlazeBarLoader.VghLantern__GlazeBarSystemLoader__GlazingInterface()
            : null;
        var underside       =  iface ? Number(iface.BeddingOffsetMm) : NaN;
        var clearance       =  Number(adaptation.BelowGlassUndersideMm);
        var Loops           =  window.VghLantern__Geometry__SectionLoopBuilder || null;

        if (!isFinite(underside) || !isFinite(clearance) || !Loops || typeof Stretch.VghLantern__StretchTools__BackCornerToHeldLine !== 'function') {
            console.error('[VghLantern__RidgeAssembly] The glass underside or the section tools are not loaded - the beam is drawn as authored.');
            return faces;
        }

        return Stretch.VghLantern__StretchTools__BackCornerToHeldLine(faces, {
            Vertex            : adaptation.Vertex,
            HeightMm          : underside - clearance,
            GlassAngleDegrees : pitch,
            MirrorInX         : adaptation.MirrorInX === true,
            Triangulate       : Loops.VghLantern__SectionLoopBuilder__Triangulate
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Angle a Ridge Section Should Now Be Cut At
    // ------------------------------------------------------------
    // Worked as a delta from the authored standard rather than as an absolute,
    // for the same reason the base frame head beam re-slope is: at the pitch the
    // asset was drawn at, nothing moves and the CAD standard survives untouched.
    // Only a ridge section reaches here, and a ridge section follows the roof
    // pitch, so the delta is simply the pitch difference.
    //
    // The reference pitch comes from the shared depth table rather than a
    // constant here, so the one statement of "what pitch was this library drawn
    // at" lives in one file. The hip module reads the same number for the same
    // reason.
    function VghLantern__RidgeAssembly__AppliedAngleDegrees(adaptation, pitchDegrees) {
        var Table     =  VghLantern__RidgeAssembly__DepthTable();
        var reference =  Table
            ? Number(Table.VghLantern__RidgeHipDepthTable__AuthoredStandard().AuthoredRoofPitchDegrees)
            : FALLBACK_AUTHORED_PITCH_DEG;

        if (!isFinite(reference)) reference  =  FALLBACK_AUTHORED_PITCH_DEG;

        var authored  =  Number(adaptation.AuthoredAngleDegrees);
        return authored + (Number(pitchDegrees) - reference);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Ridge Resolution From a Solved Skeleton
// -----------------------------------------------------------------------------

    // FUNCTION | The Ridge Member of a Solved Skeleton
    // ------------------------------------------------------------
    // Null on a pyramid, where the ridge has collapsed to a point and there is no
    // ridge to build - only a block at the apex.
    function VghLantern__RidgeAssembly__RidgeMember(skeleton) {
        var members  =  (skeleton && skeleton.Members) || [];
        var i, member, length;

        for (i = 0; i < members.length; i++) {
            member  =  members[i];
            if (!member || member.Role !== ROLE_RIDGE) continue;

            length  =  Math.hypot(member.End.x - member.Start.x,
                                  member.End.y - member.Start.y,
                                  member.End.z - member.Start.z);
            if (length < MIN_RIDGE_LENGTH_MM) return null;
            return member;
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Plan Direction the Ridge Runs In
    // ------------------------------------------------------------
    // A unit vector in plan, from Start towards End. The block is rotated to it
    // so a facet faces square down the ridge whichever way round the solver mapped
    // the long axis, and the hips then land on the diagonal facets for free.
    function VghLantern__RidgeAssembly__PlanDirection(member) {
        if (!member) return { x : 1, y : 0 };

        var dx   =  member.End.x - member.Start.x;
        var dy   =  member.End.y - member.Start.y;
        var len  =  Math.hypot(dx, dy);
        if (len <= 0) return { x : 1, y : 0 };

        return { x : dx / len, y : dy / len };
    }
    // ------------------------------------------------------------


    // FUNCTION | Where Every Octagonal Block Sits
    // ------------------------------------------------------------
    // One placement per ridge end, or a single placement at the apex on a
    // pyramid. Each carries the point its origin goes on and the plan rotation
    // that squares its facets to the roof.
    //
    // The block origin is placed DIRECTLY on the point, with no vertical offset.
    // The asset hangs from 27mm below its own origin, which is where its top face
    // belongs relative to the ridge datum, so an offset here would be correcting
    // something that is already right.
    function VghLantern__RidgeAssembly__BlockPlacements(skeleton) {
        var member  =  VghLantern__RidgeAssembly__RidgeMember(skeleton);

        if (member) {
            var direction  =  VghLantern__RidgeAssembly__PlanDirection(member);
            var rotation   =  Math.atan2(direction.y, direction.x) / DEG_TO_RAD;

            return [
                { Id : 'ridgeBlock__start', Point : VghLantern__RidgeAssembly__Copy(member.Start), PlanRotationDegrees : rotation },
                { Id : 'ridgeBlock__end',   Point : VghLantern__RidgeAssembly__Copy(member.End),   PlanRotationDegrees : rotation }
            ];
        }

        // PYRAMID | The hips converge on one apex and there is no ridge. The block
        // still belongs there: it is the junction the hips die into, which is what
        // the block is for, and a pyramid apex is a four hip junction rather than
        // the six member junction a ridge end is.
        var apex  =  VghLantern__RidgeAssembly__ApexPoint(skeleton);
        if (!apex) return [];

        return [{ Id : 'ridgeBlock__apex', Point : apex, PlanRotationDegrees : 0 }];
    }
    // ------------------------------------------------------------


    // FUNCTION | Where Every Ridge End Cap Sits
    // ------------------------------------------------------------
    // The same points the blocks go on, because it is the same junction seen from
    // above the roof rather than below it, and the cap is authored about that same
    // datum. So the origin goes straight on the point with no vertical offset, and
    // the cap's own 56..100 band puts it exactly over the capping.
    //
    // THE ROTATION, AND WHY THERE IS NO MIRRORED INSTANCE
    // The asset's local +Y points back down the ridge towards the middle, at a
    // quarter turn from its local +X. Squaring local +Y onto the inward direction
    // therefore means turning the cap to the ridge bearing LESS a quarter turn at
    // the start end, and PLUS a quarter turn at the far end. The cap is symmetric
    // across its local X, so that 180 degrees between the two IS the mirror the
    // workshop drawing calls for - there is no reflected geometry to build, and
    // both ends share one buffer.
    //
    // Each placement carries the anchor role it was solved from, because the two
    // roles take DIFFERENT cap assets: a ridge end takes the cap with the capping
    // socket, an apex takes the pyramid variant that closes as a full octagon.
    function VghLantern__RidgeAssembly__EndCapPlacements(skeleton) {
        var member  =  VghLantern__RidgeAssembly__RidgeMember(skeleton);

        if (member) {
            var direction  =  VghLantern__RidgeAssembly__PlanDirection(member);
            var bearing    =  Math.atan2(direction.y, direction.x) / DEG_TO_RAD;

            return [
                { Id : 'ridgeEndCap__start', Role : ANCHOR_ROLE_RIDGE_END,
                  Point : VghLantern__RidgeAssembly__Copy(member.Start),
                  PlanRotationDegrees : bearing - QUARTER_TURN_DEG },
                { Id : 'ridgeEndCap__end',   Role : ANCHOR_ROLE_RIDGE_END,
                  Point : VghLantern__RidgeAssembly__Copy(member.End),
                  PlanRotationDegrees : bearing + QUARTER_TURN_DEG }
            ];
        }

        // PYRAMID | No ridge, so no capping and no socket for one to open onto.
        // The apex still takes a cap: it is what the finial seats on, and without
        // one the finial stands 100mm clear of everything. The pyramid variant is
        // the same cap with the ridge return closed off, so its rotation is a free
        // choice and is left at zero to match the block below it.
        var apex  =  VghLantern__RidgeAssembly__ApexPoint(skeleton);
        if (!apex) return [];

        return [{ Id : 'ridgeEndCap__apex', Role : ANCHOR_ROLE_APEX, Point : apex, PlanRotationDegrees : 0 }];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Apex a Pyramid's Hips Converge On
    // ------------------------------------------------------------
    function VghLantern__RidgeAssembly__ApexPoint(skeleton) {
        var anchors  =  (skeleton && skeleton.FinialAnchors) || [];
        var members  =  (skeleton && skeleton.Members) || [];
        var i;

        for (i = 0; i < anchors.length; i++) {
            if (anchors[i] && anchors[i].Role === 'apex') return VghLantern__RidgeAssembly__Copy(anchors[i].Position);
        }

        for (i = 0; i < members.length; i++) {
            if (members[i] && members[i].Role === 'hip') return VghLantern__RidgeAssembly__Copy(members[i].End);
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Copy a Solver Point
    // ------------------------------------------------------------
    function VghLantern__RidgeAssembly__Copy(point) {
        return { x : Number(point.x), y : Number(point.y), z : Number(point.z) };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | End Treatments
// -----------------------------------------------------------------------------

    // FUNCTION | The Two Plumb Cut Planes the Ridge Beam Dies Into
    // ------------------------------------------------------------
    // Returns { Start, End }, each { Point:{x,y,z}, Normal:{x,y,z} } in model mm,
    // or null on a pyramid. Both planes are vertical with a horizontal normal
    // along the ridge, set the block's facet inset in from their own end.
    //
    // A ridge runs level, so a plumb cut across it is also a square cut and the
    // planes could have been expressed as shortened end points. They are planes
    // anyway, because the hip beam's identical treatment is NOT square and one
    // shared idea across the two is worth more than the arithmetic saved.
    function VghLantern__RidgeAssembly__BeamEndPlanes(skeleton) {
        return VghLantern__RidgeAssembly__PlumbEndPlanes(
            skeleton, VghLantern__RidgeAssembly__BlockGeometry().FacetInsetMm);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Two Plumb Cut Planes the Ridge Capping Dies Into
    // ------------------------------------------------------------
    // The same construction as the beam's, taken at the END CAP inset rather than
    // the block facet inset. The cap presents a flat socket face that distance in
    // from the ridge end point, and that face IS the capping's own section, so a
    // capping cut on this plane meets it with no fitting.
    //
    // Null on a pyramid. There is no ridge to run a capping along, so there is
    // nothing to cut, and the pyramid cap has no socket for one to enter.
    function VghLantern__RidgeAssembly__CappingEndPlanes(skeleton) {
        return VghLantern__RidgeAssembly__PlumbEndPlanes(
            skeleton, VghLantern__RidgeAssembly__EndCapGeometry().CappingInsetMm);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Pair of Plumb Cut Planes Set In From Both Ridge Ends
    // ------------------------------------------------------------
    // Two parts take this treatment at two different insets - the beam at the
    // block facet, the capping at the end cap socket - and they differ in nothing
    // else, so the construction is written once and the distance is the argument.
    function VghLantern__RidgeAssembly__PlumbEndPlanes(skeleton, insetMm) {
        var member  =  VghLantern__RidgeAssembly__RidgeMember(skeleton);
        if (!member) return null;

        var direction  =  VghLantern__RidgeAssembly__PlanDirection(member);
        var inset      =  Number(insetMm) || 0;

        return {
            Start : {
                Point  : { x : member.Start.x + (direction.x * inset),
                           y : member.Start.y + (direction.y * inset),
                           z : member.Start.z },
                Normal : { x : direction.x, y : direction.y, z : 0 }
            },
            End : {
                Point  : { x : member.End.x - (direction.x * inset),
                           y : member.End.y - (direction.y * inset),
                           z : member.End.z },
                Normal : { x : direction.x, y : direction.y, z : 0 }
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The End Planes One Named Part Takes
    // ------------------------------------------------------------
    // The beam dies into the block below it and the capping dies into the end cap
    // in front of it. The spine and the two concealed layers between them run the
    // full ridge datum length and pass over the block. Answered per part rather
    // than decided at the call site so the mesh builder and the SketchUp encoder
    // each hold one loop and cannot disagree about which parts get cut.
    function VghLantern__RidgeAssembly__EndPlanesForPart(partKey, skeleton) {
        if (partKey === PART_KEY_BEAM)    return VghLantern__RidgeAssembly__BeamEndPlanes(skeleton);
        if (partKey === PART_KEY_CAPPING) return VghLantern__RidgeAssembly__CappingEndPlanes(skeleton);
        return null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Lead Runs Over Roof Vents (0.10.21, the D28 Addendum)
// -----------------------------------------------------------------------------

    // FUNCTION | Where the Ridge Lead Follows a Roof Vent
    // ------------------------------------------------------------
    // options:
    //     PitchDegrees    the ridge pitch (PitchDegrees)
    //     VentPlacement   the placement solve the bars were cut for (the bar
    //                     set's VentPlacement)
    //     VentRules       the roof vent rules it was solved with
    //                     (RoofVentRulesLoader GetRules)
    //
    // Returns { Zones, Warnings }. A zone is a stretch of the ridge where one
    // side's lead wing follows one vent:
    //     FromMm, ToMm   along the ridge member from its Start: the vent's
    //                    outermost own parts (SetOut__OutermostPartInsetMm inside
    //                    its outer bar centres), so the standard lead beside a
    //                    vent never reaches over its kerb sides
    //     SectionSide    +1 or -1, the side of the ridge section the vent is on
    //     Kind           'vent' (D29 adds the hinge bays as zones of their own)
    //     VentId         the vent's id
    //     Follow         { CanonicalGlassAngleDegrees, ShiftMm } for the wing tip
    //                    (StretchTools HeldTipFollowMm), or null at the record's
    //                    canonical pitch, where the vent has not moved
    //
    // Nothing is typed. The vent turns about the ridge datum with the pitch and
    // slides down the slope by s0 at this pitch less s0 at the canonical pitch,
    // both by the placement's own S0 from the record's SetOut__RidgeDatumS0;
    // the wing tip goes with it, so the gap before the head apron stays the one
    // the record draws (4.2 today). The side and span come from the solve.
    function VghLantern__RidgeAssembly__LeadZones(skeleton, options) {
        var out        =  { Zones : [], Warnings : [] };
        var member     =  VghLantern__RidgeAssembly__RidgeMember(skeleton);
        var placement  =  options ? options.VentPlacement : null;
        var rules      =  options ? options.VentRules : null;
        var Placement  =  window.VghLantern__Geometry__RoofVentPlacement || null;

        if (!member || !placement || placement.Enabled !== true || !Array.isArray(placement.Vents) || placement.Vents.length === 0) return out;

        if (!rules || !rules.RidgeDatumS0 || !isFinite(Number(rules.CanonicalPitchDeg))
            || !Placement || typeof Placement.VghLantern__RoofVentPlacement__S0 !== 'function') {
            out.Warnings.push('The roof vent rules are not loaded - the ridge lead is drawn without its vent runs.');
            return out;
        }

        var pitch      =  Number(options.PitchDegrees);
        var canonical  =  Number(rules.CanonicalPitchDeg);
        var shift      =  Placement.VghLantern__RoofVentPlacement__S0(rules, pitch * DEG_TO_RAD)
                       -  Placement.VghLantern__RoofVentPlacement__S0(rules, canonical * DEG_TO_RAD);
        var still      =  Math.abs(pitch - canonical) <= STILL_PITCH_EPSILON;
        var follow     =  still ? null : { CanonicalGlassAngleDegrees : canonical, ShiftMm : shift };

        var direction  =  VghLantern__RidgeAssembly__PlanDirection(member);
        var length     =  Math.hypot(member.End.x - member.Start.x, member.End.y - member.Start.y);
        var acrossX    =  -direction.y;                                      // <-- Section +x in plan: world up crossed with the run (SectionSolid MemberBasis)
        var acrossY    =  direction.x;
        var longIsY    =  placement.LongAxis === 'y';
        var inset      =  (rules.OutermostPartInsetMm === null || rules.OutermostPartInsetMm === undefined) ? NaN : Number(rules.OutermostPartInsetMm);

        var i, vent, m, outward, span, q, a, b, from, to;

        for (i = 0; i < placement.Vents.length; i++) {
            vent  =  placement.Vents[i];
            m     =  vent ? vent.MatrixDetailToModel : null;
            q     =  vent ? vent.RidgePointModelMm : null;
            if (!Array.isArray(m) || m.length < 16 || !Array.isArray(q) || q.length < 2) {
                out.Warnings.push('Roof vent ' + (vent && vent.Id) + ' has no placement frame - the ridge lead is drawn standard over it.');
                continue;
            }

            outward  =  (acrossX * -m[4]) + (acrossY * -m[5]);               // <-- Detail +Y is the slope's inward horizontal (RoofVentPlacement Matrix: columns r, -o, Z)
            if (Math.abs(outward) < LONG_SLOPE_DOT_MIN) {
                out.Warnings.push('Roof vent ' + vent.Id + ' is not on a long slope of the ridge - the ridge lead is drawn standard over it.');
                continue;
            }

            span  =  (Array.isArray(vent.OutermostPartLongAxisMm) && vent.OutermostPartLongAxisMm.length === 2)
                ? vent.OutermostPartLongAxisMm
                : (isFinite(inset) ? [ Number(vent.LongAxisStartMm) + inset, Number(vent.LongAxisEndMm) - inset ] : null);
            if (!span) {
                out.Warnings.push('The roof vent record gives no SetOut__OutermostPartInsetMm - the ridge lead is drawn standard over ' + vent.Id + '.');
                continue;
            }

            a     =  VghLantern__RidgeAssembly__AlongRidge(member, direction, longIsY, q, Number(span[0]));
            b     =  VghLantern__RidgeAssembly__AlongRidge(member, direction, longIsY, q, Number(span[1]));
            from  =  Math.max(0, Math.min(a, b));
            to    =  Math.min(length, Math.max(a, b));
            if (!(to - from > STATION_MATCH_MM)) continue;

            out.Zones.push({
                FromMm      : from,
                ToMm        : to,
                SectionSide : outward > 0 ? 1 : -1,
                Kind        : ZONE_KIND_VENT,
                VentId      : vent.Id,
                Follow      : follow
            });
        }

        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | How Far Along the Ridge a Point on the Long Axis Lies
    // ------------------------------------------------------------
    // The vent's ridge point carries its centre on the long axis; a station on
    // that axis is the same point moved along it, measured from the member's
    // Start in the member's plan direction.
    function VghLantern__RidgeAssembly__AlongRidge(member, direction, longIsY, ridgePoint, longMm) {
        var x  =  longIsY ? Number(ridgePoint[0]) : longMm;
        var y  =  longIsY ? longMm : Number(ridgePoint[1]);
        return ((x - member.Start.x) * direction.x) + ((y - member.Start.y) * direction.y);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Runs One Ridge Part Is Swept In
    // ------------------------------------------------------------
    // part      the loader's part (authored faces and PitchAdaptation)
    // adapted   the same part out of SectionsForPitch (its section at this pitch)
    // zones     LeadZones(...).Zones, or null
    // options   { PitchDegrees, BeamDeltaMm }, as given to SectionsForPitch
    //
    // Returns [{ StartMm, EndMm, Planes, Faces, Zones }] in order from the
    // member's Start. A part that does not declare FollowsRoofVents (only the
    // lead does), or a ridge with no zone, is ONE run: the member's own end
    // points, EndPlanesForPart and the adapted faces by reference, the run the
    // ridge was always swept in, bit for bit.
    //
    // A lead with zones is cut at every zone end. Each run takes the section
    // its zones call for, a wing tip following each vent on its own side, and
    // runs that come out the same join back up: away from the vents the lead is
    // its standard section, and at the canonical pitch it is one run again.
    // Zones is the list of { Kind, VentId, SectionSide } over that run.
    //
    // The mesh builder and the SketchUp encoder each sweep these runs and
    // nothing else, so the two never disagree about where the lead breaks.
    function VghLantern__RidgeAssembly__PartRuns(part, adapted, skeleton, zones, options) {
        var member  =  VghLantern__RidgeAssembly__RidgeMember(skeleton);
        if (!member || !part || !adapted) return [];

        var planes  =  VghLantern__RidgeAssembly__EndPlanesForPart(part.PartKey, skeleton);
        var single  =  [{ StartMm : member.Start, EndMm : member.End, Planes : planes, Faces : adapted.Faces, Zones : [] }];

        var adaptation  =  part.PitchAdaptation;
        if (!adaptation || adaptation.FollowsRoofVents !== true || !Array.isArray(zones) || zones.length === 0) return single;

        var Stretch  =  VghLantern__RidgeAssembly__Stretch();
        if (!Stretch || typeof Stretch.VghLantern__StretchTools__BuildPitchMoveMapSided !== 'function') {
            console.error('[VghLantern__RidgeAssembly] StretchTools cannot set the lead runs - the lead is drawn as one run.');
            return single;
        }

        var length     =  Math.hypot(member.End.x - member.Start.x, member.End.y - member.Start.y);
        var pitch      =  Number(options && options.PitchDegrees) || FALLBACK_AUTHORED_PITCH_DEG;
        var beamDelta  =  Number(options && options.BeamDeltaMm)  || 0;

        // THE CUTS | Every zone end inside the ridge, in order, one of each.
        var cuts  =  [0, length];
        var i, k, z, t;
        for (i = 0; i < zones.length; i++) {
            for (k = 0; k < 2; k++) {
                t  =  k === 0 ? Number(zones[i].FromMm) : Number(zones[i].ToMm);
                if (isFinite(t) && t > 0 && t < length) cuts.push(t);
            }
        }
        cuts.sort(function(p, q) { return p - q; });
        var stations  =  [];
        for (i = 0; i < cuts.length; i++) {
            if (stations.length === 0 || cuts[i] - stations[stations.length - 1] > STATION_MATCH_MM) stations.push(cuts[i]);
        }

        // THE RUNS | One per gap between cuts, each with its section; a run
        // whose section is the one before it extends that run instead.
        var cache  =  {};
        var spans  =  [];
        var t0, t1, mid, plus, minus, here, key, faces, last;

        for (i = 0; i + 1 < stations.length; i++) {
            t0     =  stations[i];
            t1     =  stations[i + 1];
            mid    =  (t0 + t1) / 2;
            plus   =  null;
            minus  =  null;
            here   =  [];

            for (k = 0; k < zones.length; k++) {
                z  =  zones[k];
                if (!(mid > Number(z.FromMm) && mid < Number(z.ToMm))) continue;
                here.push({ Kind : z.Kind, VentId : z.VentId, SectionSide : z.SectionSide });
                if (z.SectionSide > 0 && !plus)  plus   =  z.Follow;
                if (z.SectionSide < 0 && !minus) minus  =  z.Follow;
            }

            if (!plus && !minus) {
                faces  =  adapted.Faces;                                     // <-- The standard lead, by reference
            } else {
                key    =  VghLantern__RidgeAssembly__FollowKey(plus) + '|' + VghLantern__RidgeAssembly__FollowKey(minus);
                if (!cache[key]) {
                    cache[key]  =  VghLantern__RidgeAssembly__AdaptFaces(Stretch, part, pitch, beamDelta,
                        { PositiveTipFollow : plus, NegativeTipFollow : minus });
                }
                faces  =  cache[key];
            }

            last  =  spans.length > 0 ? spans[spans.length - 1] : null;
            if (last && last.Faces === faces) {
                last.T1     =  t1;
                last.Zones  =  last.Zones.concat(here);
            } else {
                spans.push({ T0 : t0, T1 : t1, Faces : faces, Zones : here });
            }
        }

        if (spans.length <= 1) return single;

        var runs  =  [];
        for (i = 0; i < spans.length; i++) {
            runs.push({
                StartMm : i === 0                ? member.Start : VghLantern__RidgeAssembly__PointAlong(member, length, spans[i].T0),
                EndMm   : i === spans.length - 1 ? member.End   : VghLantern__RidgeAssembly__PointAlong(member, length, spans[i].T1),
                Planes  : VghLantern__RidgeAssembly__RunPlanes(planes, i === 0, i === spans.length - 1),
                Faces   : spans[i].Faces,
                Zones   : spans[i].Zones
            });
        }
        return runs;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Cache Key for a Wing Tip Follow
    // ------------------------------------------------------------
    function VghLantern__RidgeAssembly__FollowKey(follow) {
        if (!follow) return '-';
        return Number(follow.ShiftMm).toFixed(9) + '@' + Number(follow.CanonicalGlassAngleDegrees).toFixed(9);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Point a Distance Along the Ridge Member
    // ------------------------------------------------------------
    function VghLantern__RidgeAssembly__PointAlong(member, length, t) {
        var f  =  length > 0 ? t / length : 0;
        return {
            x : member.Start.x + ((member.End.x - member.Start.x) * f),
            y : member.Start.y + ((member.End.y - member.Start.y) * f),
            z : member.Start.z + ((member.End.z - member.Start.z) * f)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Run's End Planes
    // ------------------------------------------------------------
    // The part's own planes at the ridge ends; a break between two runs is a
    // square cut at the station itself, which is what a sweep with no plane
    // gives. Null when neither end has a plane, as the part's own answer is.
    function VghLantern__RidgeAssembly__RunPlanes(planes, isFirst, isLast) {
        var start  =  (isFirst && planes && planes.Start) ? planes.Start : null;
        var end    =  (isLast  && planes && planes.End)   ? planes.End   : null;
        return (start || end) ? { Start : start, End : end } : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Block Mesh Adaptation
// -----------------------------------------------------------------------------

    // FUNCTION | Stretch the Block Prism to Clear a Deeper Ridge Beam
    // ------------------------------------------------------------
    // beamDeltaMm is the ridge beam's own stretch, signed along section +y and
    // negative for a deeper beam. The block takes the identical number along its
    // own -Z, which is what holds the authored 6mm between the beam underside and
    // the top of the turning at every pitch.
    //
    // The turned base travels rigid and only the straight prism lengthens. A
    // lathe profile that got 9 percent taller would read as a different block,
    // and it is the part of this component anybody standing in the room is
    // actually looking at.
    function VghLantern__RidgeAssembly__StretchBlockMesh(meshBlock, beamDeltaMm) {
        if (!meshBlock) return null;

        var delta  =  Number(beamDeltaMm) || 0;
        if (delta === 0) return meshBlock;

        var Stretch  =  VghLantern__RidgeAssembly__Stretch();
        if (!Stretch) {
            console.error('[VghLantern__RidgeAssembly] StretchTools is not loaded - block drawn as authored.');
            return meshBlock;
        }

        return Stretch.VghLantern__StretchTools__StretchMesh3d(meshBlock, {
            Axis       : 'z',
            SplitValue : VghLantern__RidgeAssembly__BlockGeometry().StretchSplitZMm,
            Side       : 'below',
            DeltaMm    : delta
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Plumb-Mitred Ridge Core Solid (47_2001)
    // ------------------------------------------------------------
    // Cuts both ends of the ridge core onto the vertical bisector planes meeting
    // the two converging hip cores at each ridge end centreline, so the ridge
    // core and both hip cores meet face-to-face with zero gap and zero overlap.
    // The centreline long point stays on ridge.Start and ridge.End, so the
    // ordered ridge core cutting length is unchanged.
    function VghLantern__RidgeAssembly__BuildCoreSolid(parts, skeleton) {
        if (!Array.isArray(parts) || !skeleton) return null;

        var HipGeometry  =  window.VghLantern__Geometry__HipAssembly || null;
        if (!HipGeometry
            || typeof HipGeometry.VghLantern__HipAssembly__ConvergencePlanesForMember !== 'function'
            || typeof HipGeometry.VghLantern__HipAssembly__BuildHollowVMitredSolid !== 'function') {
            return null;
        }

        var ridge  =  VghLantern__RidgeAssembly__RidgeMember(skeleton);
        if (!ridge) return null;

        var lengthMm  =  Math.hypot(
            ridge.End.x - ridge.Start.x,
            ridge.End.y - ridge.Start.y,
            ridge.End.z - ridge.Start.z);
        if (!(lengthMm >= MIN_MITRED_RIDGE_MM)) return null;

        var corePart  =  null;
        var i;
        for (i = 0; i < parts.length; i++) {
            if (parts[i] && parts[i].PartKey === 'core') { corePart = parts[i]; break; }
        }
        if (!corePart || !Array.isArray(corePart.Faces) || corePart.Faces.length === 0) return null;

        var rDir    =  VghLantern__RidgeAssembly__PlanDirection(ridge);
        var along   =  { x : rDir.x, y : rDir.y, z : 0 };
        var across  =  { x : -rDir.y, y : rDir.x, z : 0 };                    // <-- cross(Z, Along): right-handed section +x
        var up      =  { x : 0, y : 0, z : 1 };

        var allHips      =  HipGeometry.VghLantern__HipAssembly__HipMembers(skeleton);
        var startNeigh   =  [];
        var endNeigh     =  [];
        var hip, hPlan;

        for (i = 0; i < allHips.length; i++) {
            hip    =  allHips[i];
            hPlan  =  HipGeometry.VghLantern__HipAssembly__PlanDirection(hip);
            if (Math.hypot(hip.End.x - ridge.Start.x, hip.End.y - ridge.Start.y) <= CONVERGENCE_MATCH_MM) {
                startNeigh.push({ x : -hPlan.x, y : -hPlan.y });
            } else if (Math.hypot(hip.End.x - ridge.End.x, hip.End.y - ridge.End.y) <= CONVERGENCE_MATCH_MM) {
                endNeigh.push({ x : -hPlan.x, y : -hPlan.y });
            }
        }

        var startPlanes  =  HipGeometry.VghLantern__HipAssembly__ConvergencePlanesForMember(
            ridge.Start, { x : rDir.x, y : rDir.y }, across, startNeigh);
        var endPlanes    =  HipGeometry.VghLantern__HipAssembly__ConvergencePlanesForMember(
            ridge.End, { x : -rDir.x, y : -rDir.y }, across, endNeigh);
        if (!startPlanes || !endPlanes) return null;

        function planeToLocal(planeMm) {
            var rx  =  planeMm.Point.x - ridge.Start.x;
            var ry  =  planeMm.Point.y - ridge.Start.y;
            var rz  =  planeMm.Point.z - ridge.Start.z;
            return {
                Point : {
                    x : (rx * across.x) + (ry * across.y) + (rz * across.z),
                    y : (rx * up.x)     + (ry * up.y)     + (rz * up.z),
                    z : (rx * along.x)  + (ry * along.y)  + (rz * along.z)
                },
                Normal : {
                    x : (planeMm.Normal.x * across.x) + (planeMm.Normal.y * across.y) + (planeMm.Normal.z * across.z),
                    y : (planeMm.Normal.x * up.x)     + (planeMm.Normal.y * up.y)     + (planeMm.Normal.z * up.z),
                    z : (planeMm.Normal.x * along.x)  + (planeMm.Normal.y * along.y)  + (planeMm.Normal.z * along.z)
                }
            };
        }

        var solid  =  HipGeometry.VghLantern__HipAssembly__BuildHollowVMitredSolid(
            corePart.Faces[0],
            planeToLocal(startPlanes.Pos),
            planeToLocal(startPlanes.Neg),
            planeToLocal(endPlanes.Pos),
            planeToLocal(endPlanes.Neg),
            CORE_SOFT_EDGE_DEG);
        if (!solid || !(solid.LocalLengthMm > MIN_RIDGE_LENGTH_MM)) return null;

        solid.PartKey        =  'core';
        solid.DefinitionTag  =  'L' + String(Math.round(lengthMm * 10));

        return {
            Transform : {
                Origin      : VghLantern__RidgeAssembly__Copy(ridge.Start),
                XAxis       : across,
                YAxis       : up,
                ZAxis       : along,
                ScaleFactor : 1.0
            },
            LengthMm      : lengthMm,
            LocalLengthMm : solid.LocalLengthMm,
            DefinitionTag : solid.DefinitionTag,
            Solid         : solid
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Cache Key for a Stretched Block
    // ------------------------------------------------------------
    // The stretch is cheap but not free - 3432 vertices - and the block is
    // rebuilt on every slider drag. Two lanterns at the same ridge depth share a
    // buffer, and the depth is the only thing that changes about the mesh.
    function VghLantern__RidgeAssembly__BlockCacheKey(beamDeltaMm) {
        return 'ridgeBlock__' + (Number(beamDeltaMm) || 0).toFixed(2);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__RidgeAssembly__DepthResolution   : VghLantern__RidgeAssembly__DepthResolution,
        VghLantern__RidgeAssembly__PitchDegrees      : VghLantern__RidgeAssembly__PitchDegrees,
        VghLantern__RidgeAssembly__SectionsForPitch  : VghLantern__RidgeAssembly__SectionsForPitch,
        VghLantern__RidgeAssembly__LeadZones         : VghLantern__RidgeAssembly__LeadZones,
        VghLantern__RidgeAssembly__PartRuns          : VghLantern__RidgeAssembly__PartRuns,
        VghLantern__RidgeAssembly__RidgeMember       : VghLantern__RidgeAssembly__RidgeMember,
        VghLantern__RidgeAssembly__PlanDirection     : VghLantern__RidgeAssembly__PlanDirection,
        VghLantern__RidgeAssembly__BlockPlacements   : VghLantern__RidgeAssembly__BlockPlacements,
        VghLantern__RidgeAssembly__BlockGeometry     : VghLantern__RidgeAssembly__BlockGeometry,
        VghLantern__RidgeAssembly__EndCapPlacements  : VghLantern__RidgeAssembly__EndCapPlacements,
        VghLantern__RidgeAssembly__EndCapGeometry    : VghLantern__RidgeAssembly__EndCapGeometry,
        VghLantern__RidgeAssembly__BeamEndPlanes     : VghLantern__RidgeAssembly__BeamEndPlanes,
        VghLantern__RidgeAssembly__CappingEndPlanes  : VghLantern__RidgeAssembly__CappingEndPlanes,
        VghLantern__RidgeAssembly__EndPlanesForPart  : VghLantern__RidgeAssembly__EndPlanesForPart,
        VghLantern__RidgeAssembly__BuildCoreSolid    : VghLantern__RidgeAssembly__BuildCoreSolid,
        VghLantern__RidgeAssembly__StretchBlockMesh  : VghLantern__RidgeAssembly__StretchBlockMesh,
        VghLantern__RidgeAssembly__BlockCacheKey     : VghLantern__RidgeAssembly__BlockCacheKey
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Geometry__RidgeAssembly  =  VghLantern__Geometry__RidgeAssembly;
