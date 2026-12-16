/* =============================================================================
   VGHLANTERN - HIP ASSEMBLY GEOMETRY
   =============================================================================

   FILE       : VghLantern__Geometry__HipAssembly__.js
   NAMESPACE  : VghLantern
   MODULE     : Geometry - HipAssembly
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Pure geometry for the Vale hip, its end cuts and its pitch adaptation
   CREATED    : 12-Aug-2026

   DESCRIPTION:
   - The one place the hip construction is reasoned about, and deliberately the
     mirror of VghLantern__Geometry__RidgeAssembly in shape.
   - THE DATUM: the hip datum is the hip construction triangle line the skeleton
     solver publishes, running from the eaves datum corner up to the ridge end
     point. Every hip section is authored about it, in the plane NORMAL to that
     line: section 0,0 sits on the datum, -y hangs into the room, +y stacks out
     through the roof.
   - THE STACK, from the datum outwards:
         beam          -213 .. -8    Sapele, seen from the room
         core           -55.5 .. 61  mill aluminium spine
         blocking          32 .. 70.8 timber fillet, substrate for the lead
         flashing        21.8 .. 72.8 lead, the weathering projection
   - END CUTS AT THE HEAD: only the beam is cut back, plumb against the octagonal
     block facet. Everything else runs to the ridge end point and over the block.
   - END CUTS AT THE FOOT: the four parts all stop somewhere different, and the
     differences are the whole eaves detail.

         beam       stops SHORT of the eaves datum corner, 18mm inboard on the
                    corner bisector with a vertical plumb cut - the real joinery
                    cut, so a cutting list length is a length somebody can order
         core       runs 42.5mm PAST the datum along the pitch, square cut,
                    landing on the eaves extrusion it is welded to, exactly as a
                    glaze bar core does
         blocking   OVERSAIL past the datum to the outer edge of the glass, level
         flashing   with the glaze bar cap ends. See OversailFoot: the timber
                    fillet and the lead over it have to see water off the roof
                    rather than deliver it into the corner of the frame, so they
                    run out to the edge of the roof and stop there.

   ---------------------------------------------------------------------------

   THE HIP SECTION ANGLE, AND WHY IT IS APPLIED AS A DELTA

   The hip blocking and hip flashing seat on the roof planes, so their seating
   faces are cut to the angle those planes make in the hip's NORMAL section. For
   a hipped roof of equal pitch the hips run at 45 degrees in plan whatever the
   rectangle's proportions, and that angle works out as

       atan( t / sqrt( (1 + t*t)^2 + 1 ) )      where t = tan(roof pitch)

   At 22.5 degrees that returns 15.045. The CAD standard is drawn at 15.709 -
   the workshop cuts the fillet a little flatter than pure geometry so the lead
   dresses over it without stretching.

   So the formula is never used as an absolute. It is used as a DELTA from the
   authored standard:

       applied  =  15.709  +  ( formula(pitch) - formula(22.5) )

   At 22.5 degrees nothing moves and the drawing office's number survives
   untouched; at any other pitch the section moves by the correct geometric
   increment. Same reference-and-delta discipline the base frame head beam
   re-slope already works to, and for the same reason: the exported asset is the
   authority on itself, and this module's job is to say how far it should travel.

   ============================================================================= */

// =============================================================================
// REGION | Hip Assembly Geometry Module
// =============================================================================

const VghLantern__Geometry__HipAssembly = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Numeric Guards and Fallbacks
    // ------------------------------------------------------------
    const DEG_TO_RAD           =  Math.PI / 180;
    const MIN_HIP_LENGTH_MM    =  1;                                         // <-- Below this a hip is degenerate
    const ROLE_HIP             =  'hip';

    // Mirror the hip system index. Used only if the loader is absent, which a
    // correctly ordered script load never allows.
    const FALLBACK_AUTHORED_PITCH_DEG    =  22.5;
    const FALLBACK_AUTHORED_SECTION_DEG  =  15.709;
    const FALLBACK_FACET_INSET_MM        =  67.5;
    const FALLBACK_PLUMB_INSET_MM        =  18;
    const FALLBACK_CORE_EXTENSION_MM     =  42.5;
    const FALLBACK_CAP_EXTENSION_MM      =  170;
    const FALLBACK_CAP_BOARD_THICK_MM    =  12.0;
    const FALLBACK_LEAD_ENVELOPE_MM      =  2.0;
    const FALLBACK_GLAZING_OUTER_OFF_MM  =  36.0;
    const FALLBACK_BLOCKING_NOSE_X_MM    =  24.886;
    const FALLBACK_FLASHING_ROOT_X_MM    =  29.736;
    const FALLBACK_CORE_MAX_Y_MM         =  61.0;
    const FALLBACK_CORE_SOFT_DEG         =  5.0;
    const FALLBACK_SOFT_EDGE_MAX_DEG     =  20.0;
    const CONVERGENCE_MATCH_MM           =  1.5;
    const SECTION_AXIS_EPSILON           =  1e-4;
    const PLANE_PARALLEL_EPSILON         =  1e-6;
    const VECTOR_LENGTH_EPSILON          =  1e-9;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Loader Access
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Modules This One Reads From, if Present
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__Loader() {
        return window.VghLantern__AppData__HipSystemLoader || null;
    }
    function VghLantern__HipAssembly__Stretch() {
        return window.VghLantern__Geometry__StretchTools || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Section Angle Reference (synchronous)
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__AngleReference() {
        var loader     =  VghLantern__HipAssembly__Loader();
        var reference  =  loader ? loader.VghLantern__HipSystemLoader__SectionAngleReference() : null;

        return {
            AuthoredRoofPitchDegrees   : reference ? Number(reference.AuthoredRoofPitchDegrees)   : FALLBACK_AUTHORED_PITCH_DEG,
            AuthoredSectionAngleDegrees: reference ? Number(reference.AuthoredSectionAngleDegrees): FALLBACK_AUTHORED_SECTION_DEG
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The End Treatment Numbers (synchronous)
    // ------------------------------------------------------------
    // The core extension is read from the BASE FRAME system rather than from the
    // hip index, because it is the same weld to the same eaves extrusion the
    // glaze bar cores make. Restating it here would let the two drift apart the
    // first time somebody changed one of them.
    function VghLantern__HipAssembly__EndTreatments() {
        var loader  =  VghLantern__HipAssembly__Loader();
        var ends    =  loader ? loader.VghLantern__HipSystemLoader__EndTreatments() : null;

        var BaseFrame     =  window.VghLantern__Geometry__BaseFrameAssembly || null;
        var coreExtension =  FALLBACK_CORE_EXTENSION_MM;
        if (BaseFrame) {
            coreExtension  =  Number(BaseFrame.VghLantern__BaseFrameAssembly__EavesInterface().GlazeBarCoreExtensionAlongPitchMm)
                           || FALLBACK_CORE_EXTENSION_MM;
        }

        var capExtension  =  FALLBACK_CAP_EXTENSION_MM;
        if (BaseFrame) {
            capExtension  =  Number(BaseFrame.VghLantern__BaseFrameAssembly__EavesInterface().GlazeBarCapExtensionAlongPitchMm)
                          || FALLBACK_CAP_EXTENSION_MM;
        }

        return {
            BlockFacetInsetMm         : (ends && ends.RidgeEnd) ? Number(ends.RidgeEnd.BlockFacetInsetMm) : FALLBACK_FACET_INSET_MM,
            EavesPlumbCutInsetMm      : (ends && ends.EavesEnd) ? Number(ends.EavesEnd.PlumbCutInsetMm)   : FALLBACK_PLUMB_INSET_MM,
            CoreExtensionAlongPitchMm : coreExtension,
            CapExtensionAlongPitchMm  : capExtension
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Eaves Corner Closure Settings (synchronous)
    // ------------------------------------------------------------
    // Reads the 12mm plywood cap board and 2mm sealed lead envelope settings
    // from the hip system index, and resolves the glazing outer face offset
    // from the glaze bar system index so the hip corner aligns to the outer
    // top edge of the glazing panels at every roof pitch.
    function VghLantern__HipAssembly__CornerClosureConfig() {
        var loader   =  VghLantern__HipAssembly__Loader();
        var closure  =  (loader && typeof loader.VghLantern__HipSystemLoader__EavesCornerClosure === 'function')
            ? loader.VghLantern__HipSystemLoader__EavesCornerClosure()
            : null;

        var glazingOffset  =  (closure && typeof closure.FallbackGlazingOuterFaceOffsetMm === 'number')
            ? closure.FallbackGlazingOuterFaceOffsetMm
            : FALLBACK_GLAZING_OUTER_OFF_MM;

        var GlazeBarLoader  =  window.VghLantern__AppData__GlazeBarSystemLoader || null;
        if (GlazeBarLoader && typeof GlazeBarLoader.VghLantern__GlazeBarSystemLoader__GlazingInterface === 'function') {
            var iface  =  GlazeBarLoader.VghLantern__GlazeBarSystemLoader__GlazingInterface();
            if (iface) {
                var bed    =  Number(iface.BeddingOffsetMm);
                var thick  =  Number(iface.UnitThicknessMm);
                if (isFinite(bed) && isFinite(thick) && (bed + thick) > 0) {
                    glazingOffset  =  bed + thick;
                }
            }
        }

        var spec  =  (closure && closure.EndCapBoardSpec) ? closure.EndCapBoardSpec : {
            PartKey       : 'endCapBoard',
            PartName      : 'Hip End Cap Board (12mm Plywood)',
            ProductCode   : '48_2111',
            ElementType   : 'Trim',
            ElementRole   : 'End Cap Substrate',
            SpecMaterial  : '12mm Marine Plywood',
            FinishPalette : ''
        };

        return {
            Enabled                    : closure ? (closure.Enabled !== false) : true,
            CapBoardThicknessMm        : (closure && Number(closure.CapBoardThicknessMm) > 0)
                                             ? Number(closure.CapBoardThicknessMm) : FALLBACK_CAP_BOARD_THICK_MM,
            LeadEnvelopeThicknessMm    : (closure && Number(closure.LeadEnvelopeThicknessMm) > 0)
                                             ? Number(closure.LeadEnvelopeThicknessMm) : FALLBACK_LEAD_ENVELOPE_MM,
            GlazingOuterFaceOffsetMm   : glazingOffset,
            BlockingNoseSectionXMm     : (closure && Number(closure.BlockingNoseSectionXMm) > 0)
                                             ? Number(closure.BlockingNoseSectionXMm) : FALLBACK_BLOCKING_NOSE_X_MM,
            FlashingWingRootSectionXMm : (closure && Number(closure.FlashingWingRootSectionXMm) > 0)
                                             ? Number(closure.FlashingWingRootSectionXMm) : FALLBACK_FLASHING_ROOT_X_MM,
            SoftEdgeMaxAngleDegrees    : (closure && typeof closure.SoftEdgeMaxAngleDegrees === 'number')
                                             ? Number(closure.SoftEdgeMaxAngleDegrees) : FALLBACK_SOFT_EDGE_MAX_DEG,
            EndCapBoardSpec            : spec
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Hip Section Angle
// -----------------------------------------------------------------------------

    // FUNCTION | The Roof Plane's Apparent Angle in the Hip's Normal Section
    // ------------------------------------------------------------
    // Derived rather than tabulated. Take the roof plane rising at pitch p, take
    // the hip as its intersection with the neighbouring plane, and take the
    // vector lying in the roof plane and perpendicular to the hip: it rises
    // tan(p) over a horizontal run of sqrt((1 + tan(p)^2)^2 + 1). The angle
    // between them is what a section cut square across the hip actually sees.
    //
    // Used ONLY as a difference against its own value at the authored pitch. On
    // its own it would overwrite a drawing office standard with a textbook.
    //
    // RETIRED for the pitch change in 0.10.21 (D35): measured on the built roof
    // it drifts off the app's own glass (+0.60 degrees at 10, -5.25 at 45), so the
    // hip sections now change with pitch by the glass angle below. Kept, and
    // still published, so a caller that asks for it is not broken.
    function VghLantern__HipAssembly__SectionAngleDegrees(pitchDegrees) {
        var t  =  Math.tan(Number(pitchDegrees) * DEG_TO_RAD);
        if (!isFinite(t) || t <= 0) return 0;

        var horizontalRun  =  Math.sqrt(((1 + (t * t)) * (1 + (t * t))) + 1);
        return Math.atan(t / horizontalRun) / DEG_TO_RAD;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Angle the Glass Lies at in the Hip's Normal Section
    // ------------------------------------------------------------
    // The roof plane meets a section cut square across a 45 degree plan hip at
    // atan(t / sqrt(2 + t^2)), the classical backing angle: the glazing the
    // solver builds matches it to 1e-6mm, and measured on the built roof the
    // glass reads 8 to 36 off the hip datum in that frame at every pitch from 10
    // to 45. Used to find where the seat and the lead are held, and (D35) as the
    // angle the hip sections change by with pitch (0.10.21).
    function VghLantern__HipAssembly__GlassAngleDegrees(pitchDegrees) {
        var t  =  Math.tan(Number(pitchDegrees) * DEG_TO_RAD);
        if (!isFinite(t) || t <= 0) return 0;

        return Math.atan(t / Math.sqrt(2 + (t * t))) / DEG_TO_RAD;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Angle a Hip Section Should Now Be Cut At
    // ------------------------------------------------------------
    // Worked as a delta from the authored standard, as before, so at 22.5 the
    // drawing office's 15.709 comes back bit for bit. The delta is now the glass
    // angle's (D35, 0.10.21): the sections turn exactly as the glass does, so the
    // seat and the lead stay parallel to it at every pitch.
    function VghLantern__HipAssembly__AppliedSectionAngleDegrees(pitchDegrees) {
        var reference  =  VghLantern__HipAssembly__AngleReference();

        var atPitch     =  VghLantern__HipAssembly__GlassAngleDegrees(pitchDegrees);
        var atAuthored  =  VghLantern__HipAssembly__GlassAngleDegrees(reference.AuthoredRoofPitchDegrees);

        return reference.AuthoredSectionAngleDegrees + (atPitch - atAuthored);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Section Transforms
// -----------------------------------------------------------------------------

    // FUNCTION | Transform Every Resolved Part's Section for a Roof
    // ------------------------------------------------------------
    // options:
    //     PitchDegrees   the roof pitch, converted here to a hip section angle
    //     BeamDeltaMm    the hip beam stretch, signed along section +y and
    //                    negative for a deeper beam
    //
    // Returns a NEW part list; the loader's memoised faces are never written
    // through. A part with nothing to do passes its faces by reference, so a
    // build at 22.5 degrees with no override allocates nothing.
    function VghLantern__HipAssembly__SectionsForPitch(parts, options) {
        if (!Array.isArray(parts)) return [];

        var Stretch  =  VghLantern__HipAssembly__Stretch();
        if (!Stretch) {
            console.error('[VghLantern__HipAssembly] StretchTools is not loaded - sections drawn as authored.');
            return parts;
        }

        var pitch      =  Number(options && options.PitchDegrees) || FALLBACK_AUTHORED_PITCH_DEG;
        var beamDelta  =  Number(options && options.BeamDeltaMm)  || 0;
        var applied    =  VghLantern__HipAssembly__AppliedSectionAngleDegrees(pitch);
        var glass      =  VghLantern__HipAssembly__GlassAngleDegrees(pitch);

        var out  =  [];
        var i, part, faces, moves;

        for (i = 0; i < parts.length; i++) {
            part   =  parts[i];
            faces  =  part.Faces;

            if (part.DepthStretch && beamDelta !== 0) {
                faces  =  Stretch.VghLantern__StretchTools__StretchFaces2d(faces, {
                    Axis       : part.DepthStretch.StretchAxis || 'y',
                    SplitValue : Number(part.DepthStretch.SplitYMm),
                    Side       : part.DepthStretch.StretchSide || 'below',
                    DeltaMm    : beamDelta
                });
            }

            if (part.PitchAdaptation) {
                moves  =  Stretch.VghLantern__StretchTools__BuildPitchMoveMap(part.PitchAdaptation, applied, glass);
                if (moves.length > 0) faces  =  Stretch.VghLantern__StretchTools__ApplyMoveMap2d(faces, moves);
            }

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

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Hip Resolution From a Solved Skeleton
// -----------------------------------------------------------------------------

    // FUNCTION | Every Hip Member of a Solved Skeleton
    // ------------------------------------------------------------
    // Each runs from an eaves datum corner (Start) up to a ridge end point or the
    // pyramid apex (End), which is the hip construction triangle the setting out
    // view draws and the line every hip section is authored about.
    function VghLantern__HipAssembly__HipMembers(skeleton) {
        var members  =  (skeleton && skeleton.Members) || [];
        var hips     =  [];
        var i, member, length;

        for (i = 0; i < members.length; i++) {
            member  =  members[i];
            if (!member || member.Role !== ROLE_HIP) continue;

            length  =  Math.hypot(member.End.x - member.Start.x,
                                  member.End.y - member.Start.y,
                                  member.End.z - member.Start.z);
            if (length < MIN_HIP_LENGTH_MM) continue;

            hips.push(member);
        }
        return hips;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Plan Direction a Hip Runs In, Foot to Head
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__PlanDirection(hip) {
        var dx   =  hip.End.x - hip.Start.x;
        var dy   =  hip.End.y - hip.Start.y;
        var len  =  Math.hypot(dx, dy);
        if (len <= 0) return { x : 1, y : 0 };

        return { x : dx / len, y : dy / len };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | End Treatments
// -----------------------------------------------------------------------------

    // FUNCTION | The Two Plumb Cut Planes One Hip Beam Takes
    // ------------------------------------------------------------
    // Returns { Start, End }, each { Point:{x,y,z}, Normal:{x,y,z} } in model mm.
    // Both are vertical planes with a horizontal normal along the hip's plan
    // direction - which on a square corner is the 45 degree corner bisector, and
    // is also the outward normal of the block facet at the other end. One
    // direction, both cuts.
    //
    //     Start  the eaves foot, cut 18mm horizontally inboard of the datum
    //            corner. Same 18mm the glaze bar trim takes, and for the same
    //            reason: it is the real joinery cut, so the cutting list length
    //            is the length of a piece somebody can actually order.
    //     End    the head, cut on the octagonal block facet 67.5mm from the
    //            block centre.
    //
    // A hip climbs, so neither cut is square across the member. That is exactly
    // what makes them plumb cuts and why the extruder is given planes rather than
    // shortened end points.
    function VghLantern__HipAssembly__BeamEndPlanes(hip) {
        if (!hip) return null;

        var direction  =  VghLantern__HipAssembly__PlanDirection(hip);
        var ends       =  VghLantern__HipAssembly__EndTreatments();

        return {
            Start : {
                Point  : { x : hip.Start.x + (direction.x * ends.EavesPlumbCutInsetMm),
                           y : hip.Start.y + (direction.y * ends.EavesPlumbCutInsetMm),
                           z : hip.Start.z },
                Normal : { x : direction.x, y : direction.y, z : 0 }
            },
            End : {
                Point  : { x : hip.End.x - (direction.x * ends.BlockFacetInsetMm),
                           y : hip.End.y - (direction.y * ends.BlockFacetInsetMm),
                           z : hip.End.z },
                Normal : { x : direction.x, y : direction.y, z : 0 }
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Extended Foot the Hip Core Is Welded On
    // ------------------------------------------------------------
    // The core carries on past the eaves datum, down the pitch, and lands on the
    // eaves extrusion it is welded to - the same 42.5mm along the pitch the glaze
    // bar core takes, measured along the hip's OWN slope rather than the common
    // rafter's, because that is the member being extended.
    function VghLantern__HipAssembly__ExtendedCoreFoot(hip) {
        if (!hip) return null;

        var dx   =  hip.Start.x - hip.End.x;
        var dy   =  hip.Start.y - hip.End.y;
        var dz   =  hip.Start.z - hip.End.z;
        var len  =  Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));
        if (len <= 0) return null;

        var scale  =  VghLantern__HipAssembly__EndTreatments().CoreExtensionAlongPitchMm / len;

        return {
            x : hip.Start.x + (dx * scale),
            y : hip.Start.y + (dy * scale),
            z : hip.Start.z + (dz * scale)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Oversailing Foot the Hip Covering Runs Out To
    // ------------------------------------------------------------
    // The timber fillet and the lead over it do not stop on the eaves datum. They
    // carry on past it and die at the OUTER EDGE OF THE GLASS, because the
    // weathering has to see water off the roof rather than deliver it into the
    // corner of the frame.
    //
    // The construction is a slide down the hip's own axis until the level drops
    // by the glaze bar cap extension times sin(pitch) - that is, until the foot
    // reaches the level the cap ends sit at. Nothing about the distance is
    // authored: it falls out of the roof, and it LENGTHENS as the pitch flattens,
    // because the same vertical drop takes longer to reach along a shallower hip.
    // At 22.5 degrees it is 231.4mm; at 10 it is 238.6 and at 45 it is 208.2.
    //
    // WHY THIS LANDS EXACTLY ON THE GLASS
    // The glazing builder extends each pane's eaves corner along that corner's own
    // upslope boundary edge - which at a hip corner IS the hip - scaled so the
    // slide's down-slope component equals the same cap extension. Sliding to the
    // cap-end LEVEL and sliding until the down-slope component equals the
    // extension are the same construction written two ways, and they agree to the
    // last decimal at every pitch. So the covering finishes on the glass corner
    // rather than near it, which is the whole point of the oversail.
    //
    // Returns null when the hip is level or the pitch is unusable, in which case
    // the caller leaves the part on the datum rather than guessing.
    function VghLantern__HipAssembly__OversailFoot(hip, pitchDegrees) {
        if (!hip) return null;

        var pitch  =  Number(pitchDegrees);
        if (!isFinite(pitch) || pitch <= 0) return null;

        var extension  =  VghLantern__HipAssembly__EndTreatments().CapExtensionAlongPitchMm;
        if (!(extension > 0)) return null;

        var targetDropMm  =  extension * Math.sin(pitch * DEG_TO_RAD);
        var hipDropMm     =  hip.End.z - hip.Start.z;                          // <-- Start is the eaves foot, End the ridge head
        if (!(hipDropMm > 0)) return null;                                     // <-- A level hip has no axis to slide down

        var scale  =  targetDropMm / hipDropMm;                                // <-- As a fraction of the member, so the slide follows the hip exactly

        return {
            x : hip.Start.x + ((hip.Start.x - hip.End.x) * scale),
            y : hip.Start.y + ((hip.Start.y - hip.End.y) * scale),
            z : hip.Start.z + ((hip.Start.z - hip.End.z) * scale)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Run and End Planes One Named Part Takes Along One Hip
    // ------------------------------------------------------------
    // Returns { StartMm, EndMm, Planes }, in the shape the glaze bar composite
    // already answers eaves treatments in, so the mesh builder holds one loop
    // over parts and one over hips and no per-part branching at all.
    //
    //     beam        runs the datum line, plumb cut at both ends
    //     core        runs 42.5mm past the eaves datum, square cut, landing on
    //                 the eaves extrusion it is welded to
    //     blocking    OVERSAIL past the eaves datum to the outer edge of the
    //     flashing    glass, square cut, level with the glaze bar cap ends
    //
    // All four run up to the ridge end point at their head; only the beam is cut
    // back there, on the octagonal block facet.
    //
    // pitchDegrees is the roof pitch, needed only by the two oversailing parts. A
    // caller that omits it gets the datum foot, which is the pre-oversail
    // behaviour rather than a wrong one.
    function VghLantern__HipAssembly__RunForPart(partKey, hip, pitchDegrees) {
        var untouched  =  { StartMm : hip.Start, EndMm : hip.End, Planes : null };

        if (partKey === 'beam') {
            return { StartMm : hip.Start, EndMm : hip.End, Planes : VghLantern__HipAssembly__BeamEndPlanes(hip) };
        }

        if (partKey === 'core') {
            var coreFoot  =  VghLantern__HipAssembly__ExtendedCoreFoot(hip);
            if (!coreFoot) return untouched;
            return { StartMm : coreFoot, EndMm : hip.End, Planes : null };
        }

        if (partKey === 'blocking' || partKey === 'flashing') {
            var oversail  =  VghLantern__HipAssembly__OversailFoot(hip, pitchDegrees);
            if (!oversail) return untouched;
            return { StartMm : oversail, EndMm : hip.End, Planes : null };
        }

        return untouched;
    }
    // ------------------------------------------------------------


    // FUNCTION | How Far the Covering Oversails, as a Scalar
    // ------------------------------------------------------------
    // The same distance RunForPart applies, answered as a length so the takeoff
    // can add it to a cutting list without rebuilding the point. Zero when the
    // hip or the pitch cannot support the slide.
    function VghLantern__HipAssembly__OversailLengthMm(hip, pitchDegrees) {
        var foot  =  VghLantern__HipAssembly__OversailFoot(hip, pitchDegrees);
        if (!foot) return 0;

        return Math.sqrt(((foot.x - hip.Start.x) * (foot.x - hip.Start.x))
                       + ((foot.y - hip.Start.y) * (foot.y - hip.Start.y))
                       + ((foot.z - hip.Start.z) * (foot.z - hip.Start.z)));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Eaves Corner Closure - Mitred Blocking, 12mm Ply Cap and Sealed Lead
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Vector Operations in Model Millimetres
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__Dot(a, b) {
        return (a.x * b.x) + (a.y * b.y) + (a.z * b.z);
    }

    function VghLantern__HipAssembly__Cross(a, b) {
        return {
            x : (a.y * b.z) - (a.z * b.y),
            y : (a.z * b.x) - (a.x * b.z),
            z : (a.x * b.y) - (a.y * b.x)
        };
    }

    function VghLantern__HipAssembly__Normalise(v) {
        var len  =  Math.sqrt((v.x * v.x) + (v.y * v.y) + (v.z * v.z));
        if (len < VECTOR_LENGTH_EPSILON) return null;
        return { x : v.x / len, y : v.y / len, z : v.z / len };
    }
    // ------------------------------------------------------------


    // FUNCTION | Right-Handed Local Basis for One Hip Member
    // ------------------------------------------------------------
    // Matches the shared section frame across Env3d and SketchUpExport:
    //     XAxis = Across  (horizontal across the hip, section +x)
    //     YAxis = Up      (perpendicular up through the roof, section +y)
    //     ZAxis = Along   (up-slope along the hip datum from Start to End)
    // det([Across, Up, Along]) = +1 on every hip, with no reflection.
    function VghLantern__HipAssembly__MemberBasis(hip) {
        if (!hip || !hip.Start || !hip.End) return null;

        var dx   =  hip.End.x - hip.Start.x;
        var dy   =  hip.End.y - hip.Start.y;
        var dz   =  hip.End.z - hip.Start.z;
        var len  =  Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));
        if (len < MIN_HIP_LENGTH_MM) return null;

        var along   =  { x : dx / len, y : dy / len, z : dz / len };
        var across  =  VghLantern__HipAssembly__Normalise(
                           VghLantern__HipAssembly__Cross({ x : 0, y : 0, z : 1 }, along));
        if (!across) return null;

        var up  =  VghLantern__HipAssembly__Normalise(
                       VghLantern__HipAssembly__Cross(along, across));
        if (!up) return null;

        return {
            Origin   : { x : hip.Start.x, y : hip.Start.y, z : hip.Start.z },
            Along    : along,
            Across   : across,
            Up       : up,
            LengthMm : len
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Convert One Model-Space Plane to Hip-Local Coordinates
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__PlaneToLocal(planeMm, basis) {
        var rel  =  {
            x : planeMm.Point.x - basis.Origin.x,
            y : planeMm.Point.y - basis.Origin.y,
            z : planeMm.Point.z - basis.Origin.z
        };
        return {
            Point : {
                x : VghLantern__HipAssembly__Dot(rel, basis.Across),
                y : VghLantern__HipAssembly__Dot(rel, basis.Up),
                z : VghLantern__HipAssembly__Dot(rel, basis.Along)
            },
            Normal : {
                x : VghLantern__HipAssembly__Dot(planeMm.Normal, basis.Across),
                y : VghLantern__HipAssembly__Dot(planeMm.Normal, basis.Up),
                z : VghLantern__HipAssembly__Dot(planeMm.Normal, basis.Along)
            }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Slide a Hip-Local Section Point (sx, sy) Along Local +Z Onto a Local Plane
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__SlideLocalToPlane(sx, sy, localPlane) {
        var nz  =  localPlane.Normal.z;
        if (Math.abs(nz) < PLANE_PARALLEL_EPSILON) return { x : sx, y : sy, z : 0 };

        var num  =  ((localPlane.Point.x - sx) * localPlane.Normal.x)
                  + ((localPlane.Point.y - sy) * localPlane.Normal.y)
                  + (localPlane.Point.z * localPlane.Normal.z);

        return { x : sx, y : sy, z : num / nz };
    }
    // ------------------------------------------------------------


    // FUNCTION | Vertical Plumb Corner Closure Planes for One Hip
    // ------------------------------------------------------------
    // Resolves the two orthogonal vertical eaves planes (Pos for section x >= 0,
    // Neg for section x <= 0) at three stations from the outer glazing edge:
    //     Outer  flush with the outer top edge of the glazing panels (lead exterior)
    //     Inner  recessed 2mm inboard (front of 12mm ply cap board / inside lead)
    //     Back   recessed 14mm inboard (back of 12mm ply cap board / end of blocking)
    // Works automatically for all four quadrants, both orientations and pyramids.
    function VghLantern__HipAssembly__EavesCornerPlanes(hip, pitchDegrees) {
        var basis  =  VghLantern__HipAssembly__MemberBasis(hip);
        if (!basis) return null;

        var pitch  =  Number(pitchDegrees);
        if (!isFinite(pitch) || pitch <= 0) return null;

        var ends     =  VghLantern__HipAssembly__EndTreatments();
        var closure  =  VghLantern__HipAssembly__CornerClosureConfig();
        var pRad     =  pitch * DEG_TO_RAD;

        var outboardMm  =  (ends.CapExtensionAlongPitchMm * Math.cos(pRad))
                         + (closure.GlazingOuterFaceOffsetMm * Math.sin(pRad));

        var nX  =  { x : (basis.Along.x >= 0 ? -1 : 1), y : 0, z : 0 };
        var nY  =  { x : 0, y : (basis.Along.y >= 0 ? -1 : 1), z : 0 };

        var xIsPos  =  VghLantern__HipAssembly__Dot(basis.Across, nX) >= 0;
        var nPos    =  xIsPos ? nX : nY;
        var nNeg    =  xIsPos ? nY : nX;

        function makeCornerPair(recessMm) {
            var dist  =  outboardMm - recessMm;
            var pt    =  {
                x : hip.Start.x + (nX.x * dist),
                y : hip.Start.y + (nY.y * dist),
                z : hip.Start.z
            };
            return {
                Point : pt,
                Pos   : { Point : pt, Normal : nPos },
                Neg   : { Point : pt, Normal : nNeg }
            };
        }

        var leadT  =  closure.LeadEnvelopeThicknessMm;
        var plyT   =  closure.CapBoardThicknessMm;

        var outer  =  makeCornerPair(0);
        var inner  =  makeCornerPair(leadT);
        var back   =  makeCornerPair(leadT + plyT);
        var head   =  { Point : { x : hip.End.x, y : hip.End.y, z : hip.End.z }, Normal : basis.Along };

        return {
            Basis         : basis,
            OutboardMm    : outboardMm,
            OuterCornerMm : outer.Point,
            Config        : closure,
            Planes        : {
                Outer : { Pos : outer.Pos, Neg : outer.Neg },
                Inner : { Pos : inner.Pos, Neg : inner.Neg },
                Back  : { Pos : back.Pos,  Neg : back.Neg  },
                Head  : head
            }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Normalise a 2D Loop to CCW and Split Explicit x = 0 Crossings
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__PrepareSymmetricLoop(rawPoints) {
        if (!Array.isArray(rawPoints) || rawPoints.length < 3) return null;

        var copy  =  [];
        var i, area = 0, a, b;

        for (i = 0; i < rawPoints.length; i++) {
            copy.push({ x : Number(rawPoints[i].x) || 0, y : Number(rawPoints[i].y) || 0 });
        }

        for (i = 0; i < copy.length; i++) {
            a     =  copy[i];
            b     =  copy[(i + 1) % copy.length];
            area  += (a.x * b.y) - (b.x * a.y);
        }
        if (area < 0) copy.reverse();

        var out  =  [];
        var t;
        for (i = 0; i < copy.length; i++) {
            a  =  copy[i];
            b  =  copy[(i + 1) % copy.length];
            out.push({ x : (Math.abs(a.x) < SECTION_AXIS_EPSILON ? 0 : a.x), y : a.y });

            if ((a.x < -SECTION_AXIS_EPSILON && b.x > SECTION_AXIS_EPSILON)
                || (a.x > SECTION_AXIS_EPSILON && b.x < -SECTION_AXIS_EPSILON)) {
                t  =  (0 - a.x) / (b.x - a.x);
                out.push({ x : 0, y : a.y + (t * (b.y - a.y)) });
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compute Newell Normal of a Face Loop Over Local Vertices
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__FaceNormal(vertices, loop) {
        var nx = 0, ny = 0, nz = 0;
        var i, a, b;

        for (i = 0; i < loop.length; i++) {
            a   =  vertices[loop[i]];
            b   =  vertices[loop[(i + 1) % loop.length]];
            nx  += (a.y - b.y) * (a.z + b.z);
            ny  += (a.z - b.z) * (a.x + b.x);
            nz  += (a.x - b.x) * (a.y + b.y);
        }
        return VghLantern__HipAssembly__Normalise({ x : nx, y : ny, z : nz });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Derive Soft / Smooth / Hard Edge Records From Face Dihedral Angles
    // ------------------------------------------------------------
    // Edges shared by two faces meeting shallower than softMaxDeg (the rounded
    // crown arc and fillet curves) are marked Soft and Smooth so SketchUp renders
    // curved leadwork cleanly while keeping mitred prow and wing arrises crisp.
    function VghLantern__HipAssembly__ComputeEdgeStyles(vertices, faces, softMaxDeg) {
        var normals    =  [];
        var edgeMap    =  {};
        var edgeOrder  =  [];
        var f, loop, k, iA, iB, lo, hi, key, entry;

        for (f = 0; f < faces.length; f++) {
            normals.push(VghLantern__HipAssembly__FaceNormal(vertices, faces[f]));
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

        var cosLimit  =  Math.cos(softMaxDeg * DEG_TO_RAD);
        var edges     =  [];
        var n0, n1, dotVal, isSoft;

        for (k = 0; k < edgeOrder.length; k++) {
            entry   =  edgeMap[edgeOrder[k]];
            isSoft  =  false;

            if (entry.Faces.length === 2) {
                n0  =  normals[entry.Faces[0]];
                n1  =  normals[entry.Faces[1]];
                if (n0 && n1) {
                    dotVal  =  VghLantern__HipAssembly__Dot(n0, n1);
                    if (dotVal > cosLimit) isSoft  =  true;
                }
            }

            edges.push({
                A              : entry.A,
                B              : entry.B,
                Soft           : isSoft,
                Smooth         : isSoft,
                Hidden         : false,
                HasOwnMaterial : false
            });
        }

        return edges;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Closed Manifold V-Mitred Extrusion in Hip-Local Space
    // ------------------------------------------------------------
    // Used for HipBlocking (V-mitred at Back, square at Head) and HipEndCapBoard
    // (V-mitred at both Inner and Back, exact 12mm thickness perpendicular to both
    // vertical eaves faces).
    function VghLantern__HipAssembly__BuildVMitredSolid(rawLoop, startPosL, startNegL, endPosL, endNegL, softMaxDeg) {
        var pts  =  VghLantern__HipAssembly__PrepareSymmetricLoop(rawLoop);
        if (!pts) return null;

        var n      =  pts.length;
        var x0Idx  =  [];
        var i;

        for (i = 0; i < n; i++) {
            if (Math.abs(pts[i].x) < SECTION_AXIS_EPSILON) x0Idx.push(i);
        }
        if (x0Idx.length !== 2) return null;

        var iA     =  x0Idx[0];
        var iB     =  x0Idx[1];
        var half1  =  [];
        var half2  =  [];
        var k;

        k  =  iA;
        while (true) {
            half1.push(k);
            if (k === iB) break;
            k  =  (k + 1) % n;
        }
        k  =  iB;
        while (true) {
            half2.push(k);
            if (k === iA) break;
            k  =  (k + 1) % n;
        }

        var sumX1  =  0;
        for (i = 1; i < half1.length - 1; i++) sumX1 += pts[half1[i]].x;
        var posHalf  =  sumX1 > 0 ? half1 : half2;
        var negHalf  =  sumX1 > 0 ? half2 : half1;

        var vertices  =  [];
        for (i = 0; i < n; i++) {
            vertices.push(VghLantern__HipAssembly__SlideLocalToPlane(
                pts[i].x, pts[i].y, pts[i].x >= 0 ? startPosL : startNegL));
        }
        for (i = 0; i < n; i++) {
            vertices.push(VghLantern__HipAssembly__SlideLocalToPlane(
                pts[i].x, pts[i].y, pts[i].x >= 0 ? endPosL : endNegL));
        }

        var faces  =  [];
        var j;
        for (i = 0; i < n; i++) {
            j  =  (i + 1) % n;
            faces.push([i, j, n + j, n + i]);
        }

        // Start cap (normal points along -Z / outward)
        if (startPosL === startNegL) {
            var revAll  =  [];
            for (i = n - 1; i >= 0; i--) revAll.push(i);
            faces.push(revAll);
        } else {
            faces.push(posHalf.slice().reverse());
            faces.push(negHalf.slice().reverse());
        }

        // End cap (normal points along +Z / outward)
        if (endPosL === endNegL) {
            var fwdAll  =  [];
            for (i = 0; i < n; i++) fwdAll.push(n + i);
            faces.push(fwdAll);
        } else {
            faces.push(posHalf.map(function(idx) { return n + idx; }));
            faces.push(negHalf.map(function(idx) { return n + idx; }));
        }

        var minZ = vertices[0].z, maxZ = vertices[0].z;
        for (i = 1; i < vertices.length; i++) {
            if (vertices[i].z < minZ) minZ = vertices[i].z;
            if (vertices[i].z > maxZ) maxZ = vertices[i].z;
        }

        return {
            Vertices      : vertices,
            Faces         : faces,
            Edges         : VghLantern__HipAssembly__ComputeEdgeStyles(vertices, faces, softMaxDeg),
            LocalLengthMm : maxZ - minZ
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Decompose Adapted Hip Flashing and Blocking Sections
    // ------------------------------------------------------------
    // Splits 48_2121 into symmetric Outer (O) and Inner (I) chains on +x and -x,
    // locates the blocking-nose and wing-root anchors, and solves the exact
    // underside apex heights so the 12mm ply cap board and 2mm lead sole fit
    // cleanly at every roof pitch from 10 to 45 degrees.
    function VghLantern__HipAssembly__DecomposeFlashingChains(flashingPtsRaw, blockingPtsRaw, closure) {
        var fPts  =  VghLantern__HipAssembly__PrepareSymmetricLoop(flashingPtsRaw);
        if (!fPts) return null;

        var n    =  fPts.length;
        var x0s  =  [];
        var i;

        for (i = 0; i < n; i++) {
            if (Math.abs(fPts[i].x) < SECTION_AXIS_EPSILON) x0s.push(i);
        }
        if (x0s.length !== 2) return null;

        var iTopOut  =  fPts[x0s[0]].y >= fPts[x0s[1]].y ? x0s[0] : x0s[1];
        var iTopIn   =  fPts[x0s[0]].y >= fPts[x0s[1]].y ? x0s[1] : x0s[0];

        var walkA  =  [];
        var walkB  =  [];
        var k;

        k  =  iTopOut;
        while (true) {
            walkA.push(fPts[k]);
            if (k === iTopIn) break;
            k  =  (k + 1) % n;
        }
        k  =  iTopIn;
        while (true) {
            walkB.push(fPts[k]);
            if (k === iTopOut) break;
            k  =  (k + 1) % n;
        }

        var sumXB  =  0;
        for (i = 1; i < walkB.length - 1; i++) sumXB += walkB[i].x;

        var posWalk  =  sumXB > 0 ? walkB : walkA.slice().reverse();
        var negWalk  =  sumXB > 0 ? walkA.slice().reverse() : walkB;

        var maxX  =  0;
        for (i = 0; i < posWalk.length; i++) {
            if (posWalk[i].x > maxX) maxX = posWalk[i].x;
        }

        var idxWtbPos  =  -1;
        var bestYPos   =  Infinity;
        for (i = 0; i < posWalk.length; i++) {
            if (posWalk[i].x > maxX - 1.5 && posWalk[i].y < bestYPos) {
                bestYPos   =  posWalk[i].y;
                idxWtbPos  =  i;
            }
        }
        var idxWtbNeg  =  -1;
        var bestYNeg   =  Infinity;
        for (i = 0; i < negWalk.length; i++) {
            if (negWalk[i].x < -(maxX - 1.5) && negWalk[i].y < bestYNeg) {
                bestYNeg   =  negWalk[i].y;
                idxWtbNeg  =  i;
            }
        }
        if (idxWtbPos < 2 || idxWtbNeg < 2) return null;

        var iPos  =  posWalk.slice(0, idxWtbPos + 1);
        var oPos  =  posWalk.slice(idxWtbPos).reverse();
        var iNeg  =  negWalk.slice(0, idxWtbNeg + 1);
        var oNeg  =  negWalk.slice(idxWtbNeg).reverse();

        var noseTargetX  =  closure.BlockingNoseSectionXMm;
        var rootTargetX  =  closure.FlashingWingRootSectionXMm;

        var kNosePos  =  0, bestNoseD  =  Infinity;
        var kRootPos  =  0, bestRootD  =  Infinity;
        for (i = 0; i < iPos.length; i++) {
            var dn  =  Math.abs(iPos[i].x - noseTargetX);
            if (dn < bestNoseD) { bestNoseD = dn; kNosePos = i; }
            var dr  =  Math.abs(iPos[i].x - rootTargetX);
            if (dr < bestRootD) { bestRootD = dr; kRootPos = i; }
        }
        var kNoseNeg  =  0, bestNoseDN  =  Infinity;
        var kRootNeg  =  0, bestRootDN  =  Infinity;
        for (i = 0; i < iNeg.length; i++) {
            var dnn  =  Math.abs(Math.abs(iNeg[i].x) - noseTargetX);
            if (dnn < bestNoseDN) { bestNoseDN = dnn; kNoseNeg = i; }
            var drn  =  Math.abs(Math.abs(iNeg[i].x) - rootTargetX);
            if (drn < bestRootDN) { bestRootDN = drn; kRootNeg = i; }
        }
        if (kNosePos < 1 || kRootPos <= kNosePos || kNoseNeg < 1 || kRootNeg <= kNoseNeg) return null;

        // Solve blocking seating apex at x = 0 from the pitch-adapted blocking section
        var yBlockingApex  =  iPos[kNosePos].y + 4.0;
        if (Array.isArray(blockingPtsRaw) && blockingPtsRaw.length >= 3) {
            var bHinge  =  null;
            var bOuter  =  null;
            for (i = 0; i < blockingPtsRaw.length; i++) {
                var bp  =  blockingPtsRaw[i];
                if (Math.abs(bp.x - 6.0) < 0.05 && bp.y < 45.0) bHinge = bp;
                if (!bOuter || bp.x > bOuter.x) bOuter = bp;
            }
            if (bHinge && bOuter && (bOuter.x - bHinge.x) > 1.0) {
                var bSlope     =  (bHinge.y - bOuter.y) / (bOuter.x - bHinge.x);
                yBlockingApex  =  bHinge.y + (bHinge.x * bSlope);
            }
        }

        // Wing underside plane extrapolated to x = 0 (forms the flush lead sole bottom)
        var rPt     =  iPos[kRootPos];
        var tPt     =  iPos[iPos.length - 1];
        var wSlope  =  (rPt.y - tPt.y) / Math.max(1e-6, tPt.x - rPt.x);
        var yWApeX  =  rPt.y + (rPt.x * wSlope);

        // Keep ply bottom apex cleanly at least LeadEnvelopeThicknessMm above lead sole bottom
        var yPlyApex  =  Math.max(yBlockingApex, yWApeX + closure.LeadEnvelopeThicknessMm);

        // Solid 2D contour for the 12mm plywood cap board (nested inside iPos/iNeg)
        var plyLoop  =  iPos.slice(0, kNosePos + 1);
        plyLoop.push({ x : 0, y : yPlyApex });
        for (i = kNoseNeg; i >= 1; i--) {
            plyLoop.push(iNeg[i]);
        }

        return {
            OPos      : oPos,
            IPos      : iPos,
            ONeg      : oNeg,
            INeg      : iNeg,
            KNosePos  : kNosePos,
            KRootPos  : kRootPos,
            KNoseNeg  : kNoseNeg,
            KRootNeg  : kRootNeg,
            YPlyApex  : yPlyApex,
            YWingApex : yWApeX,
            PlyLoop   : plyLoop
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Unified Sealed Hip Flashing Solid in Hip-Local Space
    // ------------------------------------------------------------
    // One continuous watertight closed manifold solid (V - E + F = 2, zero
    // exterior seams, zero T-junctions, every face strictly planar):
    //   - Outer crown, flanks, fillets and wings run straight from Head to Outer
    //   - Front 2mm lead cheeks seal the entire hip contour flush at Outer
    //   - Inner crown/flanks stop at Inner (2mm inboard, flush on the 12mm ply board)
    //   - Underside 2mm lead sole wraps cleanly beneath the 12mm ply board to Back
    function VghLantern__HipAssembly__BuildSealedFlashingSolid(chains, outPosL, outNegL, inPosL, inNegL, backPosL, backNegL, headL, softMaxDeg) {
        var oPos      =  chains.OPos;
        var iPos      =  chains.IPos;
        var oNeg      =  chains.ONeg;
        var iNeg      =  chains.INeg;
        var kNosePos  =  chains.KNosePos;
        var kRootPos  =  chains.KRootPos;
        var kNoseNeg  =  chains.KNoseNeg;
        var kRootNeg  =  chains.KRootNeg;
        var yPlyApex  =  chains.YPlyApex;
        var yWApeX    =  chains.YWingApex;

        var mPos  =  oPos.length - 1;
        var mNeg  =  oNeg.length - 1;
        var kPos  =  iPos.length - 1;
        var kNeg  =  iNeg.length - 1;

        var vertices  =  [];
        function addV(sx, sy, localPlane) {
            var idx  =  vertices.length;
            vertices.push(VghLantern__HipAssembly__SlideLocalToPlane(sx, sy, localPlane));
            return idx;
        }

        var i;

        // 1. Ridge head ring (single planar cap)
        var hOTop  =  addV(oPos[0].x, oPos[0].y, headL);
        var hOPos  =  [hOTop];
        var hONeg  =  [hOTop];
        for (i = 1; i <= mPos; i++) hOPos.push(addV(oPos[i].x, oPos[i].y, headL));
        for (i = 1; i <= mNeg; i++) hONeg.push(addV(oNeg[i].x, oNeg[i].y, headL));

        var hITop  =  addV(iPos[0].x, iPos[0].y, headL);
        var hIPos  =  [hITop];
        var hINeg  =  [hITop];
        for (i = 1; i < kPos; i++) hIPos.push(addV(iPos[i].x, iPos[i].y, headL));
        hIPos.push(hOPos[mPos]);
        for (i = 1; i < kNeg; i++) hINeg.push(addV(iNeg[i].x, iNeg[i].y, headL));
        hINeg.push(hONeg[mNeg]);

        // 2. Outer eaves ring (flush with outer glass eaves lines)
        var eOTop  =  addV(oPos[0].x, oPos[0].y, outPosL);
        var eOPos  =  [eOTop];
        var eONeg  =  [eOTop];
        for (i = 1; i <= mPos; i++) eOPos.push(addV(oPos[i].x, oPos[i].y, outPosL));
        for (i = 1; i <= mNeg; i++) eONeg.push(addV(oNeg[i].x, oNeg[i].y, outNegL));

        var eWPos  =  [];
        var eWNeg  =  [];
        for (i = kRootPos; i < kPos; i++) eWPos.push(addV(iPos[i].x, iPos[i].y, outPosL));
        eWPos.push(eOPos[mPos]);
        for (i = kRootNeg; i < kNeg; i++) eWNeg.push(addV(iNeg[i].x, iNeg[i].y, outNegL));
        eWNeg.push(eONeg[mNeg]);

        var eSoleBot  =  addV(0, yWApeX, outPosL);

        // 3. Inner front ring (2mm inboard, flush on the front of the 12mm ply cap board)
        var inITop  =  addV(iPos[0].x, iPos[0].y, inPosL);
        var inIPos  =  [inITop];
        var inINeg  =  [inITop];
        for (i = 1; i <= kNosePos; i++) inIPos.push(addV(iPos[i].x, iPos[i].y, inPosL));
        for (i = 1; i <= kNoseNeg; i++) inINeg.push(addV(iNeg[i].x, iNeg[i].y, inNegL));
        var inPlyApex  =  addV(0, yPlyApex, inPosL);

        // 4. Back sole ring (14mm inboard, flush with the back of the 12mm ply cap board)
        var bkFPos  =  [];
        var bkFNeg  =  [];
        for (i = kNosePos; i <= kRootPos; i++) bkFPos.push(addV(iPos[i].x, iPos[i].y, backPosL));
        for (i = kNoseNeg; i <= kRootNeg; i++) bkFNeg.push(addV(iNeg[i].x, iNeg[i].y, backNegL));
        var bkPlyApex  =  addV(0, yPlyApex, backPosL);
        var bkSoleBot  =  addV(0, yWApeX,   backPosL);

        var faces  =  [];

        // A. Ridge head cap (outward normal = +Z)
        var headLoop  =  hONeg.slice();
        for (i = kNeg - 1; i >= 1; i--) headLoop.push(hINeg[i]);
        headLoop.push(hITop);
        for (i = 1; i < kPos; i++) headLoop.push(hIPos[i]);
        for (i = mPos; i >= 1; i--) headLoop.push(hOPos[i]);
        faces.push(headLoop);

        // B. Outer shell quads (Ridge Head to Outer)
        for (i = 0; i < mNeg; i++) {
            faces.push([eONeg[i], eONeg[i + 1], hONeg[i + 1], hONeg[i]]);
        }
        for (i = 0; i < mPos; i++) {
            faces.push([eOPos[i + 1], eOPos[i], hOPos[i], hOPos[i + 1]]);
        }

        // C. Wing underside strips (Ridge Head to Outer, carrying back-sole anchor on kRoot edge)
        var nWNeg  =  eWNeg.length - 1;
        for (i = 0; i < nWNeg; i++) {
            var idxN  =  kRootNeg + i;
            if (i === 0) {
                faces.push([eWNeg[1], eWNeg[0], bkFNeg[bkFNeg.length - 1], hINeg[idxN], hINeg[idxN + 1]]);
            } else {
                faces.push([eWNeg[i + 1], eWNeg[i], hINeg[idxN], hINeg[idxN + 1]]);
            }
        }
        var nWPos  =  eWPos.length - 1;
        for (i = 0; i < nWPos; i++) {
            var idxP  =  kRootPos + i;
            if (i === 0) {
                faces.push([eWPos[0], eWPos[1], hIPos[idxP + 1], hIPos[idxP], bkFPos[bkFPos.length - 1]]);
            } else {
                faces.push([eWPos[i], eWPos[i + 1], hIPos[idxP + 1], hIPos[idxP]]);
            }
        }

        // D. Inner fillet quads (Ridge Head to Back)
        for (i = 0; i < (kRootNeg - kNoseNeg); i++) {
            var fnIdx  =  kNoseNeg + i;
            faces.push([bkFNeg[i + 1], bkFNeg[i], hINeg[fnIdx], hINeg[fnIdx + 1]]);
        }
        for (i = 0; i < (kRootPos - kNosePos); i++) {
            var fpIdx  =  kNosePos + i;
            faces.push([bkFPos[i], bkFPos[i + 1], hIPos[fpIdx + 1], hIPos[fpIdx]]);
        }

        // E. Inner crown and flank strips (Ridge Head to Inner, carrying back-sole anchor on kNose edge)
        for (i = 0; i < kNoseNeg; i++) {
            if (i === kNoseNeg - 1) {
                faces.push([inINeg[i + 1], inINeg[i], hINeg[i], hINeg[i + 1], bkFNeg[0]]);
            } else {
                faces.push([inINeg[i + 1], inINeg[i], hINeg[i], hINeg[i + 1]]);
            }
        }
        for (i = 0; i < kNosePos; i++) {
            if (i === kNosePos - 1) {
                faces.push([inIPos[i], inIPos[i + 1], bkFPos[0], hIPos[i + 1], hIPos[i]]);
            } else {
                faces.push([inIPos[i], inIPos[i + 1], hIPos[i + 1], hIPos[i]]);
            }
        }

        // F. Underside sole TOP faces (under the 12mm ply cap board, Inner to Back)
        faces.push([inIPos[kNosePos], inPlyApex, bkPlyApex, bkFPos[0]]);
        faces.push([inPlyApex, inINeg[kNoseNeg], bkFNeg[0], bkPlyApex]);

        // G. Underside sole BOTTOM faces (exterior sealed lead bottom, Outer to Back)
        faces.push([eSoleBot, eWPos[0], bkFPos[bkFPos.length - 1], bkSoleBot]);
        faces.push([eWNeg[0], eSoleBot, bkSoleBot, bkFNeg[bkFNeg.length - 1]]);

        // H. Back rim faces of the sole at Back (facing up-hip)
        var backPosLoop  =  [bkPlyApex].concat(bkFPos).concat([bkSoleBot]).reverse();
        var backNegLoop  =  [bkSoleBot].concat(bkFNeg.slice().reverse()).concat([bkPlyApex]).reverse();
        faces.push(backPosLoop);
        faces.push(backNegLoop);

        // I. Inner front faces at Inner (facing up-hip against the 12mm ply cap board)
        faces.push(inIPos.concat([inPlyApex]).reverse());
        faces.push([inPlyApex].concat(inINeg.slice().reverse()).reverse());

        // J. Outer sealed lead end faces at Outer (facing outward at the eaves corner)
        var outPosLoop  =  eOPos.slice();
        for (i = eWPos.length - 2; i >= 0; i--) outPosLoop.push(eWPos[i]);
        outPosLoop.push(eSoleBot);
        faces.push(outPosLoop);

        var outNegLoop  =  [eSoleBot];
        for (i = 0; i < eWNeg.length - 1; i++) outNegLoop.push(eWNeg[i]);
        for (i = mNeg; i >= 0; i--) outNegLoop.push(eONeg[i]);
        faces.push(outNegLoop);

        var minZ = vertices[0].z, maxZ = vertices[0].z;
        for (i = 1; i < vertices.length; i++) {
            if (vertices[i].z < minZ) minZ = vertices[i].z;
            if (vertices[i].z > maxZ) maxZ = vertices[i].z;
        }

        return {
            Vertices      : vertices,
            Faces         : faces,
            Edges         : VghLantern__HipAssembly__ComputeEdgeStyles(vertices, faces, softMaxDeg),
            LocalLengthMm : maxZ - minZ
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Three Closed Manifold Corner-Closure Solids for One Hip
    // ------------------------------------------------------------
    // Pure mm Z-up geometry brain shared by Env3d, ProjectedEdges and SketchUpExport:
    //     blocking     HipBlocking extended and V-mitred 14mm inboard of the glass lines
    //     endCapBoard  12mm plywood cap board cut to the hip blocking profile (2..14mm)
    //     flashing     HipFlashing sealed into a watertight 2mm lead envelope flush with
    //                  both outer glazing eaves lines
    //
    // Returned in hip-local millimetres with an orthonormal placement Transform so
    // SketchUp shares one ComponentDefinition across all four identical hips while
    // Env3d transforms those exact vertices straight into world space.
    function VghLantern__HipAssembly__BuildCornerClosureSolids(hip, adaptedParts, pitchDegrees) {
        if (!hip || !Array.isArray(adaptedParts)) return null;

        var corner  =  VghLantern__HipAssembly__EavesCornerPlanes(hip, pitchDegrees);
        if (!corner || !corner.Config || !corner.Config.Enabled) return null;

        var blockingPart  =  null;
        var flashingPart  =  null;
        var i;

        for (i = 0; i < adaptedParts.length; i++) {
            if (!adaptedParts[i]) continue;
            if (adaptedParts[i].PartKey === 'blocking') blockingPart = adaptedParts[i];
            if (adaptedParts[i].PartKey === 'flashing') flashingPart = adaptedParts[i];
        }
        if (!blockingPart || !flashingPart) return null;
        if (!blockingPart.Faces || blockingPart.Faces.length === 0) return null;
        if (!flashingPart.Faces || flashingPart.Faces.length === 0) return null;

        var basis     =  corner.Basis;
        var closure   =  corner.Config;
        var softDeg   =  closure.SoftEdgeMaxAngleDegrees;

        var outPosL   =  VghLantern__HipAssembly__PlaneToLocal(corner.Planes.Outer.Pos, basis);
        var outNegL   =  VghLantern__HipAssembly__PlaneToLocal(corner.Planes.Outer.Neg, basis);
        var inPosL    =  VghLantern__HipAssembly__PlaneToLocal(corner.Planes.Inner.Pos, basis);
        var inNegL    =  VghLantern__HipAssembly__PlaneToLocal(corner.Planes.Inner.Neg, basis);
        var backPosL  =  VghLantern__HipAssembly__PlaneToLocal(corner.Planes.Back.Pos,  basis);
        var backNegL  =  VghLantern__HipAssembly__PlaneToLocal(corner.Planes.Back.Neg,  basis);
        var headL     =  VghLantern__HipAssembly__PlaneToLocal(corner.Planes.Head,      basis);

        var bPtsRaw   =  blockingPart.Faces[0].Points;
        var fPtsRaw   =  flashingPart.Faces[0].Points;

        var chains  =  VghLantern__HipAssembly__DecomposeFlashingChains(fPtsRaw, bPtsRaw, closure);
        if (!chains) return null;

        var blockingSolid  =  VghLantern__HipAssembly__BuildVMitredSolid(
            bPtsRaw, backPosL, backNegL, headL, headL, softDeg);
        var capBoardSolid  =  VghLantern__HipAssembly__BuildVMitredSolid(
            chains.PlyLoop, inPosL, inNegL, backPosL, backNegL, softDeg);
        var flashingSolid  =  VghLantern__HipAssembly__BuildSealedFlashingSolid(
            chains, outPosL, outNegL, inPosL, inNegL, backPosL, backNegL, headL, softDeg);

        if (!blockingSolid || !capBoardSolid || !flashingSolid) return null;

        // Guard against degenerate zero-length or inverted hips
        if (!(blockingSolid.LocalLengthMm > MIN_HIP_LENGTH_MM) || !(flashingSolid.LocalLengthMm > MIN_HIP_LENGTH_MM)) {
            return null;
        }

        var pitchTag  =  String(Math.round(Number(pitchDegrees) * 10)).replace('.', 'p');
        var lenTag    =  String(Math.round(basis.LengthMm));

        blockingSolid.PartKey        =  'blocking';
        blockingSolid.DefinitionTag  =  'L' + lenTag + '_P' + pitchTag;
        capBoardSolid.PartKey        =  'endCapBoard';
        capBoardSolid.DefinitionTag  =  'P' + pitchTag + '_T' + Math.round(closure.CapBoardThicknessMm);
        capBoardSolid.Spec           =  closure.EndCapBoardSpec;
        flashingSolid.PartKey        =  'flashing';
        flashingSolid.DefinitionTag  =  'L' + lenTag + '_P' + pitchTag;

        return {
            Transform : {
                Origin      : basis.Origin,
                XAxis       : basis.Across,
                YAxis       : basis.Up,
                ZAxis       : basis.Along,
                ScaleFactor : 1.0
            },
            LengthMm   : basis.LengthMm,
            PitchDeg   : Number(pitchDegrees),
            OutboardMm : corner.OutboardMm,
            Config     : closure,
            Solids     : {
                blocking    : blockingSolid,
                endCapBoard : capBoardSolid,
                flashing    : flashingSolid
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Top Section Height of the Hip Core (48_2001)
    // ------------------------------------------------------------
    // Read from the hip system index core entry so the head plumb-cut long-point
    // delta tracks the authored profile rather than hardcoding 61mm.
    function VghLantern__HipAssembly__CoreSectionMaxYMm() {
        var loader  =  VghLantern__HipAssembly__Loader();
        var parts   =  (loader && typeof loader.VghLantern__HipSystemLoader__DescribeParts === 'function')
            ? loader.VghLantern__HipSystemLoader__DescribeParts(null)
            : null;
        var i, val;

        if (Array.isArray(parts)) {
            for (i = 0; i < parts.length; i++) {
                if (parts[i] && parts[i].PartKey === 'core') {
                    val  =  Number(parts[i].SectionMaxYMm);
                    if (isFinite(val) && val > 0) return val;
                }
            }
        }
        return FALLBACK_CORE_MAX_Y_MM;
    }
    // ------------------------------------------------------------


    // FUNCTION | Long-Point Length Delta Added by the Hip Core Head Plumb Cut
    // ------------------------------------------------------------
    // Every hip core meets the convergence centreline on two vertical plumb
    // mitre planes that angle back from x = 0, so the cutting long point sits on
    // the centreline at top-of-core (sx = 0, sy = SectionMaxYMm). Sliding that
    // point along the hip slope onto the vertical line through hip.End adds
    // SectionMaxYMm * tan(hipSlope) = SectionMaxYMm * dz / horizRun.
    function VghLantern__HipAssembly__CoreHeadPlumbLengthDeltaMm(hip) {
        if (!hip || !hip.Start || !hip.End) return 0;

        var horizRun  =  Math.hypot(hip.End.x - hip.Start.x, hip.End.y - hip.Start.y);
        var rise      =  hip.End.z - hip.Start.z;
        if (!(horizRun > VECTOR_LENGTH_EPSILON) || !(rise > 0)) return 0;

        return (VghLantern__HipAssembly__CoreSectionMaxYMm() * rise) / horizRun;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Normalise a 2D Loop to Requested Winding and Split x = 0
    // ------------------------------------------------------------
    // windingSign = +1 for CCW outer rings, -1 for CW hole rings.
    function VghLantern__HipAssembly__PrepareRingAtAxis(rawPoints, windingSign) {
        if (!Array.isArray(rawPoints) || rawPoints.length < 3) return null;

        var copy  =  [];
        var i, area = 0, a, b;

        for (i = 0; i < rawPoints.length; i++) {
            copy.push({ x : Number(rawPoints[i].x) || 0, y : Number(rawPoints[i].y) || 0 });
        }

        for (i = 0; i < copy.length; i++) {
            a     =  copy[i];
            b     =  copy[(i + 1) % copy.length];
            area  += (a.x * b.y) - (b.x * a.y);
        }
        if ((windingSign >= 0 && area < 0) || (windingSign < 0 && area > 0)) copy.reverse();

        var out  =  [];
        var t;
        for (i = 0; i < copy.length; i++) {
            a  =  copy[i];
            b  =  copy[(i + 1) % copy.length];
            out.push({ x : (Math.abs(a.x) < SECTION_AXIS_EPSILON ? 0 : a.x), y : a.y });

            if ((a.x < -SECTION_AXIS_EPSILON && b.x > SECTION_AXIS_EPSILON)
                || (a.x > SECTION_AXIS_EPSILON && b.x < -SECTION_AXIS_EPSILON)) {
                t  =  (0 - a.x) / (b.x - a.x);
                out.push({ x : 0, y : a.y + (t * (b.y - a.y)) });
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Walk One Ring Between Two Indices Inclusive
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__WalkRing(startIdx, endIdx, ringLen, indexOffset) {
        var walk  =  [];
        var k     =  startIdx;
        var guard =  0;
        while (guard <= ringLen) {
            walk.push(indexOffset + k);
            if (k === endIdx) break;
            k  =  (k + 1) % ringLen;
            guard++;
        }
        return walk;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Closed Manifold V-Mitred Extrusion (Solid or Hollow)
    // ------------------------------------------------------------
    // Handles both single-loop sections (solid) and sections with one inner hole
    // crossing x = 0 (47_2001 ridge core and 48_2001 hip core). Splitting both
    // rings along x = 0 turns the Pos (x >= 0) and Neg (x <= 0) cap halves into
    // simple planar C-polygons with zero holes, guaranteeing a watertight closed
    // manifold in both Env3d and SketchUpExport.
    function VghLantern__HipAssembly__BuildHollowVMitredSolid(face, startPosL, startNegL, endPosL, endNegL, softMaxDeg) {
        if (!face || !Array.isArray(face.Points) || !Array.isArray(face.Rings) || face.Rings.length === 0) return null;

        var outerSpan  =  face.Rings[0];
        var rawOuter   =  face.Points.slice(outerSpan.Start, outerSpan.Start + outerSpan.Count);

        if (face.Rings.length === 1) {
            return VghLantern__HipAssembly__BuildVMitredSolid(
                rawOuter, startPosL, startNegL, endPosL, endNegL, softMaxDeg);
        }
        if (face.Rings.length !== 2) return null;

        var holeSpan  =  face.Rings[1];
        var rawHole   =  face.Points.slice(holeSpan.Start, holeSpan.Start + holeSpan.Count);

        var outerPts  =  VghLantern__HipAssembly__PrepareRingAtAxis(rawOuter,  1);
        var holePts   =  VghLantern__HipAssembly__PrepareRingAtAxis(rawHole,  -1);
        if (!outerPts || !holePts) return null;

        var nOut   =  outerPts.length;
        var nHole  =  holePts.length;
        var i;

        var outX0   =  [];
        var holeX0  =  [];
        for (i = 0; i < nOut;  i++) { if (Math.abs(outerPts[i].x) < SECTION_AXIS_EPSILON) outX0.push(i); }
        for (i = 0; i < nHole; i++) { if (Math.abs(holePts[i].x)  < SECTION_AXIS_EPSILON) holeX0.push(i); }
        if (outX0.length !== 2 || holeX0.length !== 2) return null;

        var oTop  =  outerPts[outX0[0]].y >= outerPts[outX0[1]].y ? outX0[0] : outX0[1];
        var oBot  =  outerPts[outX0[0]].y >= outerPts[outX0[1]].y ? outX0[1] : outX0[0];
        var hTop  =  holePts[holeX0[0]].y >= holePts[holeX0[1]].y ? holeX0[0] : holeX0[1];
        var hBot  =  holePts[holeX0[0]].y >= holePts[holeX0[1]].y ? holeX0[1] : holeX0[0];

        if (!(outerPts[oBot].y < holePts[hBot].y && holePts[hBot].y < holePts[hTop].y && holePts[hTop].y < outerPts[oTop].y)) {
            return null;
        }

        // Outer is CCW: oBot -> oTop walks +x, oTop -> oBot walks -x.
        // Hole is CW:   hTop -> hBot walks +x, hBot -> hTop walks -x.
        var outerPos  =  VghLantern__HipAssembly__WalkRing(oBot, oTop, nOut,  0);
        var outerNeg  =  VghLantern__HipAssembly__WalkRing(oTop, oBot, nOut,  0);
        var holePos   =  VghLantern__HipAssembly__WalkRing(hTop, hBot, nHole, nOut);
        var holeNeg   =  VghLantern__HipAssembly__WalkRing(hBot, hTop, nHole, nOut);

        var ringPts    =  outerPts.concat(holePts);
        var totalRing  =  ringPts.length;
        var vertices   =  [];

        for (i = 0; i < totalRing; i++) {
            vertices.push(VghLantern__HipAssembly__SlideLocalToPlane(
                ringPts[i].x, ringPts[i].y, ringPts[i].x >= 0 ? startPosL : startNegL));
        }
        for (i = 0; i < totalRing; i++) {
            vertices.push(VghLantern__HipAssembly__SlideLocalToPlane(
                ringPts[i].x, ringPts[i].y, ringPts[i].x >= 0 ? endPosL : endNegL));
        }

        var faces  =  [];
        var k, j, a, b;

        for (k = 0; k < nOut; k++) {
            j  =  (k + 1) % nOut;
            faces.push([k, j, totalRing + j, totalRing + k]);
        }
        for (k = 0; k < nHole; k++) {
            j  =  (k + 1) % nHole;
            a  =  nOut + k;
            b  =  nOut + j;
            faces.push([a, b, totalRing + b, totalRing + a]);
        }

        var posCap  =  outerPos.concat(holePos);
        var negCap  =  outerNeg.concat(holeNeg);

        // Start cap (normal points along -Z / outward)
        faces.push(posCap.slice().reverse());
        faces.push(negCap.slice().reverse());

        // End cap (normal points along +Z / outward)
        faces.push(posCap.map(function(idx) { return totalRing + idx; }));
        faces.push(negCap.map(function(idx) { return totalRing + idx; }));

        var minZ = vertices[0].z, maxZ = vertices[0].z;
        for (i = 1; i < vertices.length; i++) {
            if (vertices[i].z < minZ) minZ = vertices[i].z;
            if (vertices[i].z > maxZ) maxZ = vertices[i].z;
        }

        return {
            Vertices      : vertices,
            Faces         : faces,
            Edges         : VghLantern__HipAssembly__ComputeEdgeStyles(vertices, faces, softMaxDeg),
            LocalLengthMm : maxZ - minZ
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Vertical Plumb Bisector Planes at One Member Convergence Point
    // ------------------------------------------------------------
    // Given a convergence point, this member's outward unit plan ray leaving that
    // point, this member's horizontal Across axis (section +x), and the outward
    // unit plan rays of every other member meeting at the same point, returns
    // { Pos, Neg, PosDeg, NegDeg } in model mm. Pos cuts section x >= 0 and Neg
    // cuts section x <= 0 along the vertical bisector planes to the two angular
    // neighbours around the junction.
    function VghLantern__HipAssembly__ConvergencePlanesForMember(point, memberOutDir, memberAcross, neighbourOutDirs) {
        if (!point || !memberOutDir || !memberAcross || !Array.isArray(neighbourOutDirs) || neighbourOutDirs.length === 0) {
            return null;
        }

        var mLen  =  Math.hypot(memberOutDir.x, memberOutDir.y);
        if (mLen < VECTOR_LENGTH_EPSILON) return null;
        var ux  =  memberOutDir.x / mLen;
        var uy  =  memberOutDir.y / mLen;

        var bestCcw     =  null;
        var bestCcwAng  =  Infinity;
        var bestCw      =  null;
        var bestCwAng   =  -Infinity;
        var i, n, nLen, nx, ny, dotVal, crossVal, ang;

        for (i = 0; i < neighbourOutDirs.length; i++) {
            n     =  neighbourOutDirs[i];
            if (!n) continue;
            nLen  =  Math.hypot(n.x, n.y);
            if (nLen < VECTOR_LENGTH_EPSILON) continue;
            nx        =  n.x / nLen;
            ny        =  n.y / nLen;
            dotVal    =  (ux * nx) + (uy * ny);
            crossVal  =  (ux * ny) - (uy * nx);
            ang       =  Math.atan2(crossVal, dotVal);

            if (ang > 1e-4 && ang < (Math.PI - 1e-4) && ang < bestCcwAng) {
                bestCcwAng  =  ang;
                bestCcw     =  { x : nx, y : ny };
            }
            if (ang < -1e-4 && ang > (-Math.PI + 1e-4) && ang > bestCwAng) {
                bestCwAng   =  ang;
                bestCw      =  { x : nx, y : ny };
            }
        }

        if (!bestCcw || !bestCw) return null;

        function buildBisector(nb) {
            var bx    =  ux + nb.x;
            var by    =  uy + nb.y;
            var bLen  =  Math.hypot(bx, by);
            if (bLen < VECTOR_LENGTH_EPSILON) return null;
            bx  /=  bLen;
            by  /=  bLen;

            // Vertical plane containing bisector ray (bx, by, 0) through point
            var pnx  =  -by;
            var pny  =  bx;
            if (((pnx * ux) + (pny * uy)) > 0) {
                pnx  =  -pnx;
                pny  =  -pny;
            }

            var acrossDot  =  (memberAcross.x * bx) + (memberAcross.y * by);
            var cosHalf    =  Math.max(-1, Math.min(1, (ux * bx) + (uy * by)));
            var halfDeg    =  Math.acos(cosHalf) / DEG_TO_RAD;

            return {
                Plane     : {
                    Point  : { x : point.x, y : point.y, z : point.z },
                    Normal : { x : pnx,     y : pny,     z : 0 }
                },
                AcrossDot : acrossDot,
                HalfDeg   : halfDeg
            };
        }

        var bCcw  =  buildBisector(bestCcw);
        var bCw   =  buildBisector(bestCw);
        if (!bCcw || !bCw) return null;

        var posEntry  =  bCcw.AcrossDot >= bCw.AcrossDot ? bCcw : bCw;
        var negEntry  =  bCcw.AcrossDot >= bCw.AcrossDot ? bCw  : bCcw;

        return {
            Pos    : posEntry.Plane,
            Neg    : negEntry.Plane,
            PosDeg : posEntry.HalfDeg,
            NegDeg : negEntry.HalfDeg
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Plumb-Mitred Hip Core Solid (48_2001)
    // ------------------------------------------------------------
    // Extends the hip core 42.5mm past the eaves datum (square cut, welded to
    // the eaves extrusion) and plumb-mitres its head on the two vertical
    // bisector planes meeting the ridge core and adjacent hip core(s) at the
    // convergence centreline. Returns { Transform, LengthMm, LocalLengthMm,
    // DefinitionTag, Solid } or null if no convergence neighbours exist.
    function VghLantern__HipAssembly__BuildCoreSolid(hip, parts, skeleton, pitchDegrees) {
        if (!hip || !Array.isArray(parts) || !skeleton) return null;

        var corePart  =  null;
        var i;
        for (i = 0; i < parts.length; i++) {
            if (parts[i] && parts[i].PartKey === 'core') { corePart = parts[i]; break; }
        }
        if (!corePart || !Array.isArray(corePart.Faces) || corePart.Faces.length === 0) return null;

        var basis  =  VghLantern__HipAssembly__MemberBasis(hip);
        if (!basis) return null;

        var hipPlan     =  VghLantern__HipAssembly__PlanDirection(hip);
        var hipOutDir   =  { x : -hipPlan.x, y : -hipPlan.y };
        var neighbours  =  [];

        // Collect the ridge ray (if any ridge ends at hip.End) and every other
        // hip meeting hip.End.
        var RidgeGeometry  =  window.VghLantern__Geometry__RidgeAssembly || null;
        var ridge          =  (RidgeGeometry && typeof RidgeGeometry.VghLantern__RidgeAssembly__RidgeMember === 'function')
            ? RidgeGeometry.VghLantern__RidgeAssembly__RidgeMember(skeleton)
            : null;

        if (ridge) {
            var rDir  =  RidgeGeometry.VghLantern__RidgeAssembly__PlanDirection(ridge);
            if (Math.hypot(ridge.Start.x - hip.End.x, ridge.Start.y - hip.End.y) <= CONVERGENCE_MATCH_MM) {
                neighbours.push({ x : rDir.x, y : rDir.y });
            } else if (Math.hypot(ridge.End.x - hip.End.x, ridge.End.y - hip.End.y) <= CONVERGENCE_MATCH_MM) {
                neighbours.push({ x : -rDir.x, y : -rDir.y });
            }
        }

        var allHips  =  VghLantern__HipAssembly__HipMembers(skeleton);
        var other, oPlan;
        for (i = 0; i < allHips.length; i++) {
            other  =  allHips[i];
            if (!other || other === hip) continue;
            if (Math.hypot(other.End.x - hip.End.x, other.End.y - hip.End.y) > CONVERGENCE_MATCH_MM) continue;
            if (Math.hypot(other.Start.x - hip.Start.x, other.Start.y - hip.Start.y) <= CONVERGENCE_MATCH_MM) continue;
            oPlan  =  VghLantern__HipAssembly__PlanDirection(other);
            neighbours.push({ x : -oPlan.x, y : -oPlan.y });
        }

        var headPlanes  =  VghLantern__HipAssembly__ConvergencePlanesForMember(
            hip.End, hipOutDir, basis.Across, neighbours);
        if (!headPlanes) return null;

        var ends       =  VghLantern__HipAssembly__EndTreatments();
        var footZ      =  -(Number(ends.CoreExtensionAlongPitchMm) || FALLBACK_CORE_EXTENSION_MM);
        var footLocal  =  { Point : { x : 0, y : 0, z : footZ }, Normal : { x : 0, y : 0, z : 1 } };
        var headPosL   =  VghLantern__HipAssembly__PlaneToLocal(headPlanes.Pos, basis);
        var headNegL   =  VghLantern__HipAssembly__PlaneToLocal(headPlanes.Neg, basis);

        var solid  =  VghLantern__HipAssembly__BuildHollowVMitredSolid(
            corePart.Faces[0], footLocal, footLocal, headPosL, headNegL, FALLBACK_CORE_SOFT_DEG);
        if (!solid || !(solid.LocalLengthMm > MIN_HIP_LENGTH_MM)) return null;

        var lenTag    =  String(Math.round(basis.LengthMm * 10));
        var pitchTag  =  String(Math.round((Number(pitchDegrees) || 0) * 10));
        var posTag    =  String(Math.round(headPlanes.PosDeg * 10));
        var negTag    =  String(Math.round(headPlanes.NegDeg * 10));

        solid.PartKey        =  'core';
        solid.DefinitionTag  =  'L' + lenTag + '_P' + pitchTag + '_A' + posTag + '_' + negTag;

        return {
            Transform : {
                Origin      : basis.Origin,
                XAxis       : basis.Across,
                YAxis       : basis.Up,
                ZAxis       : basis.Along,
                ScaleFactor : 1.0
            },
            LengthMm      : basis.LengthMm,
            LocalLengthMm : solid.LocalLengthMm,
            DefinitionTag : solid.DefinitionTag,
            Solid         : solid
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Transform One Hip-Local Solid Into Model Millimetre Coordinates
    // ------------------------------------------------------------
    function VghLantern__HipAssembly__TransformSolidToModel(solid, transform) {
        if (!solid || !transform || !Array.isArray(solid.Vertices)) return null;

        var o    =  transform.Origin;
        var ax   =  transform.XAxis;
        var ay   =  transform.YAxis;
        var az   =  transform.ZAxis;
        var out  =  [];
        var i, v;

        for (i = 0; i < solid.Vertices.length; i++) {
            v  =  solid.Vertices[i];
            out.push({
                x : o.x + (ax.x * v.x) + (ay.x * v.y) + (az.x * v.z),
                y : o.y + (ax.y * v.x) + (ay.y * v.y) + (az.y * v.z),
                z : o.z + (ax.z * v.x) + (ay.z * v.y) + (az.z * v.z)
            });
        }

        return {
            PartKey       : solid.PartKey,
            Vertices      : out,
            Faces         : solid.Faces,
            Edges         : solid.Edges,
            LocalLengthMm : solid.LocalLengthMm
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
        VghLantern__HipAssembly__SectionAngleDegrees         : VghLantern__HipAssembly__SectionAngleDegrees,
        VghLantern__HipAssembly__AppliedSectionAngleDegrees  : VghLantern__HipAssembly__AppliedSectionAngleDegrees,
        VghLantern__HipAssembly__AngleReference              : VghLantern__HipAssembly__AngleReference,
        VghLantern__HipAssembly__EndTreatments               : VghLantern__HipAssembly__EndTreatments,
        VghLantern__HipAssembly__CornerClosureConfig         : VghLantern__HipAssembly__CornerClosureConfig,
        VghLantern__HipAssembly__SectionsForPitch            : VghLantern__HipAssembly__SectionsForPitch,
        VghLantern__HipAssembly__HipMembers                  : VghLantern__HipAssembly__HipMembers,
        VghLantern__HipAssembly__PlanDirection               : VghLantern__HipAssembly__PlanDirection,
        VghLantern__HipAssembly__MemberBasis                 : VghLantern__HipAssembly__MemberBasis,
        VghLantern__HipAssembly__BeamEndPlanes               : VghLantern__HipAssembly__BeamEndPlanes,
        VghLantern__HipAssembly__ExtendedCoreFoot            : VghLantern__HipAssembly__ExtendedCoreFoot,
        VghLantern__HipAssembly__OversailFoot                : VghLantern__HipAssembly__OversailFoot,
        VghLantern__HipAssembly__OversailLengthMm            : VghLantern__HipAssembly__OversailLengthMm,
        VghLantern__HipAssembly__RunForPart                  : VghLantern__HipAssembly__RunForPart,
        VghLantern__HipAssembly__EavesCornerPlanes           : VghLantern__HipAssembly__EavesCornerPlanes,
        VghLantern__HipAssembly__BuildCornerClosureSolids    : VghLantern__HipAssembly__BuildCornerClosureSolids,
        VghLantern__HipAssembly__CoreSectionMaxYMm           : VghLantern__HipAssembly__CoreSectionMaxYMm,
        VghLantern__HipAssembly__CoreHeadPlumbLengthDeltaMm  : VghLantern__HipAssembly__CoreHeadPlumbLengthDeltaMm,
        VghLantern__HipAssembly__BuildHollowVMitredSolid     : VghLantern__HipAssembly__BuildHollowVMitredSolid,
        VghLantern__HipAssembly__ConvergencePlanesForMember  : VghLantern__HipAssembly__ConvergencePlanesForMember,
        VghLantern__HipAssembly__BuildCoreSolid              : VghLantern__HipAssembly__BuildCoreSolid,
        VghLantern__HipAssembly__TransformSolidToModel       : VghLantern__HipAssembly__TransformSolidToModel
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Geometry__HipAssembly  =  VghLantern__Geometry__HipAssembly;
