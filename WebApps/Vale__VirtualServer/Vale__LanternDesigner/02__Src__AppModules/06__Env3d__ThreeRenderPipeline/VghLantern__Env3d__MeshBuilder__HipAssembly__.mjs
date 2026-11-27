/* =============================================================================
   VGHLANTERN - 3D ENVIRONMENT | MESH BUILDER - HIP ASSEMBLY
   =============================================================================

   FILE       : VghLantern__Env3d__MeshBuilder__HipAssembly__.mjs
   NAMESPACE  : VghLantern
   MODULE     : Env3d - MeshBuilder HipAssembly
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Extrude the real Vale multi part hip along every hip datum
   CREATED    : 12-Aug-2026

   DESCRIPTION:
   - A Vale hip is four sections sharing one datum, the same way the ridge is six
     and a glaze bar is three:

         Hip Core       48_2001   mill aluminium, welded to the eaves extrusion
                                  at its foot and the ridge core at its head
         Hip Beam       48_2021   Sapele, the decorative internal beam seen from
                                  the room, plumb cut at both ends
         Hip Blocking   48_2101   Sapele fillet, substrate for the lead
         Hip Flashing   48_2121   lead, the weathering projection

   - Each part is extruded along all four hip datums and lands in ONE merged mesh
     per part rather than one per hip: four hips times four parts would otherwise
     be sixteen draw calls for geometry sharing four materials.
   - This module PLACES and SWEEPS. The section angle solve, the depth stretch
     and the end cut planes are all done upstream in millimetre space by
     VghLantern__Geometry__HipAssembly.

   ---------------------------------------------------------------------------

   THE THREE END TREATMENTS AT THE EAVES, AND WHY THEY DIFFER

       beam   plumb cut at BOTH ends: 18mm inboard of the eaves datum corner at
              its foot, and flush on the octagonal block facet at its head. Both
              cuts are vertical planes with the same horizontal normal - the
              hip's own plan direction, which on a square corner is the 45 degree
              bisector and is also the outward normal of the facet it dies into.

       core   extended 42.5mm along its own pitch past the eaves datum, square
              cut, landing on the eaves extrusion it is welded to. The same
              extension a glaze bar core takes, read from the base frame system
              so the two cannot drift apart.

       blocking / flashing
              OVERSAIL past the eaves datum to the outer edge of the glass, level
              with the glaze bar cap ends. The weathering over a hip has to see
              water off the roof; stopping it on the datum would deliver it into
              the corner of the frame, which is the one place on a lantern water
              must never be put. The distance is not authored - it falls out of
              the roof and lengthens as the pitch flattens - and it lands exactly
              on the glass corner because the glazing builder extends that corner
              by the same construction. See Geometry HipAssembly OversailFoot.

   All four run up to the ridge end point at their head; only the beam is cut back
   there.

   THE GLAZE BAR HIP

   A lantern specified with a Glaze Bar Hip is drawn with hip beams and the
   substitution is reported. The type is offered before its geometry exists so a
   specification can carry the intent; drawing nothing at all would be worse than
   drawing the wrong hip, and drawing the wrong hip silently would be worse than
   both.

   ============================================================================= */

import * as THREE from 'three';

import {
    VghLantern__Env3d__ConfigAccess__MmToWorld,
    VghLantern__Env3d__ConfigAccess__PointToWorld
} from './VghLantern__Env3d__ConfigAccess__.mjs';

import {
    VghLantern__Env3d__MaterialLibrary__MillAluminium,
    VghLantern__Env3d__MaterialLibrary__LeadFlashing,
    VghLantern__Env3d__MaterialLibrary__SapeleHardwood,
    VghLantern__Env3d__MaterialLibrary__Plywood,
    VghLantern__Env3d__MaterialLibrary__GlazeBarTrim
} from './VghLantern__Env3d__MaterialLibrary__.mjs';

import {
    VghLantern__Env3d__SectionSolid__BuildRunSetMesh
} from './VghLantern__Env3d__MeshBuilder__SectionSolid__.mjs';

import {
    VghLantern__Env3d__PickIndex__Register,
    VghLantern__Env3d__PickIndex__ModeTriangle
} from './VghLantern__Env3d__PickIndex__.mjs';

// =============================================================================
// REGION | Hip Assembly Mesh Builder Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Lantern Config Locations
    // ------------------------------------------------------------
    const FINISH_BLOCK            =  'Lantern__FinishAndGlazing__Config';
    const FIELD_JOINERY_FINISH    =  'Lantern__FinishAndGlazing__Config__JoineryPaintFinish';
    const DEFAULT_JOINERY_FINISH  =  'Farrow and Ball Ammonite';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Part Keys
    // ------------------------------------------------------------
    const PART_CORE           =  'core';
    const PART_BEAM           =  'beam';
    const PART_BLOCKING       =  'blocking';
    const PART_END_CAP_BOARD  =  'endCapBoard';
    const PART_FLASHING       =  'flashing';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Part Materials and Finishes
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The One Finish the Hip Is Specified With
    // ------------------------------------------------------------
    // Only the beam is finished, and it is interior painted joinery following the
    // master joinery finish - the same decision, made once, that the ridge beam
    // and the interior cornice follow. Nothing else in a hip is ever seen: the
    // core is buried, the fillet is under lead, and the lead is lead.
    function VghLantern__Env3d__HipAssembly__JoineryFinish(lantern) {
        const block  =  lantern ? lantern[FINISH_BLOCK] : null;
        const value  =  block ? block[FIELD_JOINERY_FINISH] : null;
        return (value === null || value === undefined || value === '') ? DEFAULT_JOINERY_FINISH : value;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve the Material a Part Is Made In
    // ------------------------------------------------------------
    function VghLantern__Env3d__HipAssembly__MaterialForPart(partKey, joineryFinish) {
        if (partKey === PART_CORE)          return VghLantern__Env3d__MaterialLibrary__MillAluminium();
        if (partKey === PART_BEAM)          return VghLantern__Env3d__MaterialLibrary__GlazeBarTrim(joineryFinish);
        if (partKey === PART_END_CAP_BOARD) return VghLantern__Env3d__MaterialLibrary__Plywood();
        if (partKey === PART_FLASHING)      return VghLantern__Env3d__MaterialLibrary__LeadFlashing();
        if (partKey === PART_BLOCKING)      return VghLantern__Env3d__MaterialLibrary__SapeleHardwood();
        return VghLantern__Env3d__MaterialLibrary__SapeleHardwood();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Triangulate a Set of Closed Manifold Polyhedra Into One Mesh
    // ------------------------------------------------------------
    // Consumes the exact hip-local vertices and planar n-gon face loops from
    // VghLantern__Geometry__HipAssembly__BuildCornerClosureSolids so Env3d,
    // ProjectedEdges 2D drawings and SketchUpExport share one vertex-for-vertex
    // solid definition. Vertices stay welded per solid so every edge is shared
    // by exactly two triangles and ProjectedEdges BVH clipping sees a watertight
    // closed shell.
    function VghLantern__Env3d__HipAssembly__BuildPolyhedronSetMesh(entries, material, meshName, memberSpansOut) {
        if (!Array.isArray(entries) || entries.length === 0) return null;

        const positions  =  [];
        const indices    =  [];
        const uvs        =  [];
        let triangleCursor  =  0;

        for (let e = 0; e < entries.length; e++) {
            const entry  =  entries[e];
            if (!entry || !entry.ModelSolid || !entry.LocalSolid) continue;

            const modelVerts  =  entry.ModelSolid.Vertices;
            const localVerts  =  entry.LocalSolid.Vertices;
            const faces       =  entry.ModelSolid.Faces;
            if (!Array.isArray(modelVerts) || !Array.isArray(faces) || modelVerts.length < 4) continue;

            const baseIx     =  positions.length / 3;
            const worldVecs  =  new Array(modelVerts.length);

            for (let v = 0; v < modelVerts.length; v++) {
                const pw  =  VghLantern__Env3d__ConfigAccess__PointToWorld(modelVerts[v]);
                positions.push(pw.x, pw.y, pw.z);
                worldVecs[v]  =  new THREE.Vector3(pw.x, pw.y, pw.z);

                const lv  =  localVerts[v];
                uvs.push(
                    VghLantern__Env3d__ConfigAccess__MmToWorld((lv.x || 0) + (lv.y || 0)),
                    VghLantern__Env3d__ConfigAccess__MmToWorld(lv.z || 0)
                );
            }

            let solidTris  =  0;
            const edge1    =  new THREE.Vector3();
            const edge2    =  new THREE.Vector3();
            const triNorm  =  new THREE.Vector3();

            for (let f = 0; f < faces.length; f++) {
                const loop  =  faces[f];
                if (!Array.isArray(loop) || loop.length < 3) continue;

                // Newell normal in Three.js world space
                let nx = 0, ny = 0, nz = 0;
                for (let k = 0; k < loop.length; k++) {
                    const a  =  worldVecs[loop[k]];
                    const b  =  worldVecs[loop[(k + 1) % loop.length]];
                    nx  += (a.y - b.y) * (a.z + b.z);
                    ny  += (a.z - b.z) * (a.x + b.x);
                    nz  += (a.x - b.x) * (a.y + b.y);
                }
                const nLen  =  Math.hypot(nx, ny, nz);
                if (nLen < 1e-12) continue;

                const faceNormal  =  new THREE.Vector3(nx / nLen, ny / nLen, nz / nLen);

                if (loop.length === 3) {
                    const i0 = loop[0], i1 = loop[1], i2 = loop[2];
                    edge1.subVectors(worldVecs[i1], worldVecs[i0]);
                    edge2.subVectors(worldVecs[i2], worldVecs[i0]);
                    triNorm.crossVectors(edge1, edge2);
                    if (triNorm.dot(faceNormal) >= 0) {
                        indices.push(baseIx + i0, baseIx + i1, baseIx + i2);
                    } else {
                        indices.push(baseIx + i0, baseIx + i2, baseIx + i1);
                    }
                    solidTris++;
                    continue;
                }

                // Orthonormal 2D basis (uAxis, vAxis) in the face plane with uAxis x vAxis = faceNormal
                const refAxis  =  Math.abs(faceNormal.y) < 0.9
                    ? new THREE.Vector3(0, 1, 0)
                    : new THREE.Vector3(1, 0, 0);
                const uAxis    =  new THREE.Vector3().crossVectors(refAxis, faceNormal).normalize();
                const vAxis    =  new THREE.Vector3().crossVectors(faceNormal, uAxis).normalize();
                const origin   =  worldVecs[loop[0]];
                const contour  =  new Array(loop.length);

                for (let k = 0; k < loop.length; k++) {
                    const delta  =  worldVecs[loop[k]].clone().sub(origin);
                    contour[k]   =  new THREE.Vector2(delta.dot(uAxis), delta.dot(vAxis));
                }

                const tris  =  THREE.ShapeUtils.triangulateShape(contour, []);
                for (let t = 0; t < tris.length; t++) {
                    const i0  =  loop[tris[t][0]];
                    const i1  =  loop[tris[t][1]];
                    const i2  =  loop[tris[t][2]];
                    edge1.subVectors(worldVecs[i1], worldVecs[i0]);
                    edge2.subVectors(worldVecs[i2], worldVecs[i0]);
                    triNorm.crossVectors(edge1, edge2);
                    if (triNorm.dot(faceNormal) >= 0) {
                        indices.push(baseIx + i0, baseIx + i1, baseIx + i2);
                    } else {
                        indices.push(baseIx + i0, baseIx + i2, baseIx + i1);
                    }
                    solidTris++;
                }
            }

            if (solidTris > 0) {
                if (Array.isArray(memberSpansOut)) {
                    memberSpansOut.push({ Record : entry.Record, SpanStart : triangleCursor, SpanCount : solidTris });
                }
                triangleCursor  +=  solidTris;
            }
        }

        if (indices.length === 0) return null;

        const geometry  =  new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('uv',       new THREE.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();

        const mesh  =  new THREE.Mesh(geometry, material);
        mesh.name   =  meshName || 'VghLantern__Env3d__HipClosureSet';
        return mesh;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stamp a Mesh With Its Specification Identity
    // ------------------------------------------------------------
    function VghLantern__Env3d__HipAssembly__StampUserData(mesh, part, finishName) {
        mesh.userData.VghLantern__PartKey         =  part.PartKey;
        mesh.userData.VghLantern__PartName        =  part.PartName;
        mesh.userData.VghLantern__AssetId         =  part.AssetId;
        mesh.userData.VghLantern__ElementType     =  part.ElementType;
        mesh.userData.VghLantern__ElementRole     =  part.ElementRole;
        mesh.userData.VghLantern__SpecMaterial    =  part.SpecMaterial;
        mesh.userData.VghLantern__SectionAreaSqMm =  part.SectionAreaSqMm;
        mesh.userData.VghLantern__PartFinish      =  finishName || '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Build Entry Point
// -----------------------------------------------------------------------------

    // FUNCTION | Build Every Hip in the Roof as a Multi Part Assembly
    // ------------------------------------------------------------
    // Returns a summary the takeoff and the warning system can read without
    // touching the scene graph. A missing system index is reported and yields an
    // empty summary rather than throwing.
    export async function VghLantern__Env3d__MeshBuilder__HipAssembly__Build(targetGroup, skeleton, lantern) {
        const summary  =  { Parts : [], HipCount : 0, Warnings : [], DepthResolution : null, TypeKey : '' };
        if (!targetGroup || !skeleton) return summary;

        const Geometry       =  window.VghLantern__Geometry__HipAssembly;
        const RidgeGeometry  =  window.VghLantern__Geometry__RidgeAssembly;
        const Loader         =  window.VghLantern__AppData__HipSystemLoader;

        if (!Geometry || !RidgeGeometry || !Loader) {
            summary.Warnings.push('Hip system is not available - no hips built.');
            return summary;
        }

        const hips  =  Geometry.VghLantern__HipAssembly__HipMembers(skeleton);
        if (hips.length === 0) return summary;                                 // <-- A roof form with no hips, which is not a failure

        let resolved;
        try {
            resolved  =  await Loader.VghLantern__HipSystemLoader__ResolveParts(lantern);
        } catch (error) {
            summary.Warnings.push('Hip parts could not be resolved: ' + error.message);
            return summary;
        }

        const parts  =  resolved ? resolved.Parts : [];
        if (!parts || parts.length === 0) {
            summary.Warnings.push('Hip system resolved no parts.');
            return summary;
        }

        // THE TYPE ACTUALLY BUILT | A substitution is surfaced rather than
        // absorbed. What is on screen is not what was specified, and the person
        // reading the specification has to be told so by something other than
        // their own memory.
        summary.TypeKey  =  Loader.VghLantern__HipSystemLoader__TypeKey(lantern);
        if (resolved.BuildType && resolved.BuildType.WasSubstituted) {
            summary.Warnings.push(resolved.BuildType.Message);
        }

        // PITCH AND DEPTH | The ridge geometry module owns the depth resolution
        // because the two depths are one decision. Asking it here rather than
        // holding a second copy is what stops the pair drifting apart.
        const depths   =  RidgeGeometry.VghLantern__RidgeAssembly__DepthResolution(lantern, skeleton);
        const pitch    =  RidgeGeometry.VghLantern__RidgeAssembly__PitchDegrees(skeleton);
        const adapted  =  Geometry.VghLantern__HipAssembly__SectionsForPitch(parts, {
            PitchDegrees : pitch,
            BeamDeltaMm  : depths.Hip.DeltaFromAuthoredMm
        });

        const joineryFinish  =  VghLantern__Env3d__HipAssembly__JoineryFinish(lantern);

        summary.DepthResolution  =  depths;
        summary.HipCount         =  hips.length;

        if (depths.Hip.WasClamped) {
            summary.Warnings.push('Hip beam depth override was limited to '
                + depths.Hip.AdjustmentMm + 'mm; ' + depths.Hip.RequestedAdjustmentMm + 'mm was requested.');
        }

        // PRE-SOLVE EAVES CORNER CLOSURE SOLIDS | Extended & V-mitred blocking,
        // 12mm plywood end cap board and sealed 2mm lead flashing envelope, all
        // computed once per hip by VghLantern__Geometry__HipAssembly.
        const closurePerHip  =  [];
        let hasCornerClosure =  typeof Geometry.VghLantern__HipAssembly__BuildCornerClosureSolids === 'function';
        if (hasCornerClosure) {
            for (let ch = 0; ch < hips.length; ch++) {
                const built  =  Geometry.VghLantern__HipAssembly__BuildCornerClosureSolids(hips[ch], adapted, pitch);
                if (!built) { hasCornerClosure = false; break; }
                closurePerHip.push(built);
            }
        }

        let p, part, h, run, runs, material, spans, mesh;

        for (p = 0; p < adapted.length; p++) {
            part  =  adapted[p];
            if (!part.Faces || part.Faces.length === 0) continue;

            material  =  VghLantern__Env3d__HipAssembly__MaterialForPart(part.PartKey, joineryFinish);
            spans     =  [];

            if (hasCornerClosure && (part.PartKey === PART_BLOCKING || part.PartKey === PART_FLASHING)) {
                const entries  =  [];
                for (h = 0; h < hips.length; h++) {
                    const localSolid  =  closurePerHip[h].Solids[part.PartKey];
                    const modelSolid  =  Geometry.VghLantern__HipAssembly__TransformSolidToModel(localSolid, closurePerHip[h].Transform);
                    if (localSolid && modelSolid) {
                        entries.push({ Record : hips[h], LocalSolid : localSolid, ModelSolid : modelSolid });
                    }
                }
                mesh  =  VghLantern__Env3d__HipAssembly__BuildPolyhedronSetMesh(
                    entries, material, 'VghLantern__Env3d__Hip__' + part.PartKey, spans);
            } else {
                // ONE RUN PER HIP | Core (welded to eaves extrusion) and beam
                // (plumb cut at both ends) sweep directly through SectionSolid.
                runs  =  [];
                for (h = 0; h < hips.length; h++) {
                    run  =  Geometry.VghLantern__HipAssembly__RunForPart(part.PartKey, hips[h], pitch);
                    runs.push({
                        Record  : hips[h],
                        StartMm : run.StartMm,
                        EndMm   : run.EndMm,
                        Planes  : run.Planes
                    });
                }

                mesh  =  VghLantern__Env3d__SectionSolid__BuildRunSetMesh(
                    part.Faces, runs, material,
                    'VghLantern__Env3d__Hip__' + part.PartKey,
                    spans, 0);
            }

            if (!mesh) continue;

            VghLantern__Env3d__HipAssembly__StampUserData(mesh, part,
                part.PartKey === PART_BEAM ? joineryFinish : '');
            VghLantern__Env3d__PickIndex__Register(mesh, 'member', 'hip__' + part.PartKey, spans, VghLantern__Env3d__PickIndex__ModeTriangle);
            targetGroup.add(mesh);

            summary.Parts.push({
                PartKey          : part.PartKey,
                PartName         : part.PartName,
                AssetId          : part.AssetId,
                ElementType      : part.ElementType,
                ElementRole      : part.ElementRole,
                SpecMaterial     : part.SpecMaterial,
                SectionAreaSqMm  : part.SectionAreaSqMm,
                PartFinish       : part.PartKey === PART_BEAM ? joineryFinish : '',
                BuiltHipCount    : spans.length
            });
        }

        // 12MM PLYWOOD END CAP BOARD | Closes the open contoured hip blocking
        // cavity directly behind the 2mm sealed lead envelope at every hip foot.
        if (hasCornerClosure && closurePerHip.length > 0) {
            const capSpec     =  closurePerHip[0].Solids.endCapBoard.Spec || {};
            const capEntries  =  [];
            for (h = 0; h < hips.length; h++) {
                const localCap  =  closurePerHip[h].Solids.endCapBoard;
                const modelCap  =  Geometry.VghLantern__HipAssembly__TransformSolidToModel(localCap, closurePerHip[h].Transform);
                if (localCap && modelCap) {
                    capEntries.push({ Record : hips[h], LocalSolid : localCap, ModelSolid : modelCap });
                }
            }
            const capSpans     =  [];
            const capMaterial  =  VghLantern__Env3d__HipAssembly__MaterialForPart(PART_END_CAP_BOARD, joineryFinish);
            const capMesh      =  VghLantern__Env3d__HipAssembly__BuildPolyhedronSetMesh(
                capEntries, capMaterial, 'VghLantern__Env3d__Hip__' + PART_END_CAP_BOARD, capSpans);

            if (capMesh) {
                const capMeta  =  {
                    PartKey         : capSpec.PartKey      || PART_END_CAP_BOARD,
                    PartName        : capSpec.PartName     || 'Hip End Cap Board (12mm Plywood)',
                    AssetId         : capSpec.ProductCode  || '48_2111',
                    ElementType     : capSpec.ElementType  || 'Trim',
                    ElementRole     : capSpec.ElementRole  || 'End Cap Substrate',
                    SpecMaterial    : capSpec.SpecMaterial || '12mm Marine Plywood',
                    SectionAreaSqMm : 0
                };
                VghLantern__Env3d__HipAssembly__StampUserData(capMesh, capMeta, '');
                VghLantern__Env3d__PickIndex__Register(capMesh, 'member', 'hip__' + PART_END_CAP_BOARD, capSpans, VghLantern__Env3d__PickIndex__ModeTriangle);
                targetGroup.add(capMesh);

                summary.Parts.push({
                    PartKey          : capMeta.PartKey,
                    PartName         : capMeta.PartName,
                    AssetId          : capMeta.AssetId,
                    ElementType      : capMeta.ElementType,
                    ElementRole      : capMeta.ElementRole,
                    SpecMaterial     : capMeta.SpecMaterial,
                    SectionAreaSqMm  : capMeta.SectionAreaSqMm,
                    PartFinish       : '',
                    BuiltHipCount    : capSpans.length
                });
            }
        }

        if (summary.Parts.length === 0) summary.Warnings.push('No hip part produced geometry.');
        return summary;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
