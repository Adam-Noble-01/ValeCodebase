/* =============================================================================
   VGHLANTERN - 3D ENVIRONMENT | MESH BUILDER - HIP APEX LEAD COWL
   =============================================================================

   FILE       : VghLantern__Env3d__MeshBuilder__HipApexCowl__.mjs
   NAMESPACE  : VghLantern
   MODULE     : Env3d - MeshBuilder HipApexCowl
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Build the dressed 2mm lead weathering cowl at every hip apex
   CREATED    : 26-Nov-2026

   DESCRIPTION:
   - Consumes the closed manifold cowl solids produced by
     VghLantern__Geometry__HipApexCowl (one polar plan drape per hip apex,
     flashed over the converging hip flashings, glaze bar caps, ridge flashing,
     and roof glass beneath the ridge end cap) and merges them into one Three.js
     mesh in the frame group.
   - Uses a smooth-shaded clone of the shared patinated lead material with
     crease-split normals (smooth across the bossed sheet, crisp on the 2mm cut
     hem and side edges) so curved leadwork renders without polygon faceting
     while ProjectedEdges still extracts only the true silhouette and hem lines.

   ============================================================================= */

import * as THREE from 'three';

import {
    VghLantern__Env3d__ConfigAccess__MmToWorld,
    VghLantern__Env3d__ConfigAccess__PointToWorld
} from './VghLantern__Env3d__ConfigAccess__.mjs';

import {
    VghLantern__Env3d__MaterialLibrary__LeadFlashing
} from './VghLantern__Env3d__MaterialLibrary__.mjs';

import {
    VghLantern__Env3d__PickIndex__Register,
    VghLantern__Env3d__PickIndex__ModeTriangle
} from './VghLantern__Env3d__PickIndex__.mjs';

// =============================================================================
// REGION | Hip Apex Lead Cowl Mesh Builder Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants and Smooth Lead Material Cache
// -----------------------------------------------------------------------------

    const DEG_TO_RAD  =  Math.PI / 180;
    const MESH_NAME   =  'VghLantern__Env3d__Hip__apexCowl';

    let VghLantern__Env3d__HipApexCowl__CachedBaseLead    =  null;
    let VghLantern__Env3d__HipApexCowl__CachedSmoothLead  =  null;

    // HELPER FUNCTION | Smooth-Shaded Variant of the Shared Patinated Lead Material
    // ------------------------------------------------------------
    function VghLantern__Env3d__HipApexCowl__SmoothLeadMaterial() {
        const base  =  VghLantern__Env3d__MaterialLibrary__LeadFlashing();
        if (!base) return null;

        if (base === VghLantern__Env3d__HipApexCowl__CachedBaseLead && VghLantern__Env3d__HipApexCowl__CachedSmoothLead) {
            return VghLantern__Env3d__HipApexCowl__CachedSmoothLead;
        }

        const smooth  =  base.clone();
        smooth.flatShading  =  false;
        smooth.needsUpdate  =  true;
        smooth.userData     =  Object.assign({}, base.userData || {}, { VghLantern__Shared : true });

        VghLantern__Env3d__HipApexCowl__CachedBaseLead    =  base;
        VghLantern__Env3d__HipApexCowl__CachedSmoothLead  =  smooth;
        return smooth;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Crease-Aware Polyhedron Buffer Builder
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build One Merged Mesh With Crease-Split Smooth Normals
    // ------------------------------------------------------------
    function VghLantern__Env3d__HipApexCowl__BuildCowlSetMesh(cowls, material, softMaxDeg, spansOut) {
        if (!Array.isArray(cowls) || cowls.length === 0 || !material) return null;

        const positions    =  [];
        const normals      =  [];
        const uvs          =  [];
        const indices      =  [];
        const cosSoft      =  Math.cos((Number(softMaxDeg) || 45.0) * DEG_TO_RAD);
        let triangleCursor =  0;

        for (let c = 0; c < cowls.length; c++) {
            const cowl  =  cowls[c];
            if (!cowl || !cowl.ModelSolid || !cowl.LocalSolid) continue;

            const modelVerts  =  cowl.ModelSolid.Vertices;
            const localVerts  =  cowl.LocalSolid.Vertices;
            const faces       =  cowl.ModelSolid.Faces;
            const faceGroups  =  cowl.ModelSolid.FaceGroups || [];
            if (!Array.isArray(modelVerts) || !Array.isArray(faces) || faces.length === 0) continue;

            const worldPts  =  new Array(modelVerts.length);
            const vertTris  =  new Array(modelVerts.length);
            for (let v = 0; v < modelVerts.length; v++) {
                const pw     =  VghLantern__Env3d__ConfigAccess__PointToWorld(modelVerts[v]);
                worldPts[v]  =  new THREE.Vector3(pw.x, pw.y, pw.z);
                vertTris[v]  =  [];
            }

            // Collect valid triangles and their area-weighted outward face normals
            const tris  =  [];
            const e1    =  new THREE.Vector3();
            const e2    =  new THREE.Vector3();

            for (let f = 0; f < faces.length; f++) {
                const loop  =  faces[f];
                if (!Array.isArray(loop) || loop.length < 3) continue;

                const i0   =  loop[0];
                const i1   =  loop[1];
                const i2   =  loop[2];
                e1.subVectors(worldPts[i1], worldPts[i0]);
                e2.subVectors(worldPts[i2], worldPts[i0]);
                const rawN =  new THREE.Vector3().crossVectors(e1, e2);
                const len  =  rawN.length();
                if (len < 1e-12) continue;
                const unitN =  rawN.clone().multiplyScalar(1 / len);
                const grp   =  faceGroups[f] !== undefined ? faceGroups[f] : -1;

                const tIdx  =  tris.length;
                tris.push({ V : [i0, i1, i2], Normal : unitN, WeightedNormal : rawN, Group : grp });
                vertTris[i0].push(tIdx);
                vertTris[i1].push(tIdx);
                vertTris[i2].push(tIdx);
            }

            if (tris.length === 0) continue;

            // Emit indexed vertices grouped by surface group (0 = top lead face,
            // 1 = underside, 2/3/4 = 2mm cut hem and side walls). Within group 0
            // and group 1 every shared vertex averages all incident triangles
            // unconditionally so the bossed lead surface has zero sharp normal
            // splits anywhere, while the 2mm cut hem stays razor-sharp.
            let solidTris       =  0;
            const clusterCache  =  new Array(modelVerts.length);
            for (let v = 0; v < modelVerts.length; v++) clusterCache[v] = [];

            for (let t = 0; t < tris.length; t++) {
                const tri     =  tris[t];
                const outTri  =  [0, 0, 0];
                const isSheet =  (tri.Group === 0 || tri.Group === 1);

                for (let k = 0; k < 3; k++) {
                    const vOrig     =  tri.V[k];
                    const clusters  =  clusterCache[vOrig];
                    let foundSlot   = -1;

                    for (let cl = 0; cl < clusters.length; cl++) {
                        if (clusters[cl].Group === tri.Group) {
                            if (isSheet || clusters[cl].RefNormal.dot(tri.Normal) >= cosSoft) {
                                foundSlot  =  clusters[cl].BufferIndex;
                                break;
                            }
                        }
                    }

                    if (foundSlot < 0) {
                        const sumN  =  new THREE.Vector3();
                        const inc   =  vertTris[vOrig];
                        for (let m = 0; m < inc.length; m++) {
                            const other  =  tris[inc[m]];
                            if (other.Group !== tri.Group) continue;
                            if (isSheet || other.Normal.dot(tri.Normal) >= cosSoft) {
                                sumN.add(other.WeightedNormal);
                            }
                        }
                        if (sumN.lengthSq() > 1e-18) sumN.normalize();
                        else sumN.copy(tri.Normal);

                        foundSlot  =  positions.length / 3;
                        const wp   =  worldPts[vOrig];
                        const lp   =  localVerts[vOrig];
                        positions.push(wp.x, wp.y, wp.z);
                        normals.push(sumN.x, sumN.y, sumN.z);
                        uvs.push(
                            VghLantern__Env3d__ConfigAccess__MmToWorld(lp.x || 0),
                            VghLantern__Env3d__ConfigAccess__MmToWorld(lp.y || 0)
                        );
                        clusters.push({ Group : tri.Group, RefNormal : tri.Normal, BufferIndex : foundSlot });
                    }

                    outTri[k]  =  foundSlot;
                }

                indices.push(outTri[0], outTri[1], outTri[2]);
                solidTris++;
            }

            if (solidTris > 0 && Array.isArray(spansOut)) {
                spansOut.push({
                    Record    : { Id : cowl.Placement.Id, Role : 'hipApexCowl' },
                    SpanStart : triangleCursor,
                    SpanCount : solidTris
                });
                triangleCursor += solidTris;
            }
        }

        if (indices.length === 0) return null;

        const geometry  =  new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('normal',   new THREE.Float32BufferAttribute(normals, 3));
        geometry.setAttribute('uv',       new THREE.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(indices);
        geometry.computeBoundingSphere();

        const mesh  =  new THREE.Mesh(geometry, material);
        mesh.name   =  MESH_NAME;
        return mesh;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find Outer Loop Points for a Part Key in a Parts Array
    // ------------------------------------------------------------
    function VghLantern__Env3d__HipApexCowl__PartPoints(parts, partKey) {
        if (!Array.isArray(parts)) return null;
        for (let i = 0; i < parts.length; i++) {
            const p  =  parts[i];
            if (p && p.PartKey === partKey && Array.isArray(p.Faces) && p.Faces.length > 0 && Array.isArray(p.Faces[0].Points)) {
                return p.Faces[0].Points;
            }
        }
        return null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Build Entry Point
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Hip Apex Lead Cowls Into the Target Group
    // ------------------------------------------------------------
    export async function VghLantern__Env3d__MeshBuilder__HipApexCowl__Build(targetGroup, skeleton, barSet, lantern) {
        const summary  =  { Parts : [], CowlCount : 0, Warnings : [] };
        if (!targetGroup || !skeleton) return summary;

        const CowlGeom     =  window.VghLantern__Geometry__HipApexCowl;
        const HipGeom      =  window.VghLantern__Geometry__HipAssembly;
        const RidgeGeom    =  window.VghLantern__Geometry__RidgeAssembly;
        const HipLoader    =  window.VghLantern__AppData__HipSystemLoader;
        const RidgeLoader  =  window.VghLantern__AppData__RidgeSystemLoader;
        const BarLoader    =  window.VghLantern__AppData__GlazeBarSystemLoader;

        if (!CowlGeom || !HipGeom || !RidgeGeom || !HipLoader) return summary;

        const placements  =  CowlGeom.VghLantern__HipApexCowl__Placements(skeleton, lantern);
        if (!placements || placements.length === 0) return summary;

        let hipFlashingPts    =  null;
        let ridgeFlashingPts  =  null;
        let glazeBarCapPts    =  null;

        try {
            const pitch   =  RidgeGeom.VghLantern__RidgeAssembly__PitchDegrees(skeleton);
            const depths  =  RidgeGeom.VghLantern__RidgeAssembly__DepthResolution(lantern, skeleton);

            const hipRes  =  await HipLoader.VghLantern__HipSystemLoader__ResolveParts(lantern);
            if (hipRes && Array.isArray(hipRes.Parts) && hipRes.Parts.length > 0) {
                const hipAdapted  =  HipGeom.VghLantern__HipAssembly__SectionsForPitch(hipRes.Parts, {
                    PitchDegrees : pitch,
                    BeamDeltaMm  : depths.Hip.DeltaFromAuthoredMm
                });
                hipFlashingPts  =  VghLantern__Env3d__HipApexCowl__PartPoints(hipAdapted, 'flashing');
            }

            if (RidgeLoader) {
                const ridgeRes    =  await RidgeLoader.VghLantern__RidgeSystemLoader__ResolveParts(lantern);
                const ridgeParts  =  Array.isArray(ridgeRes) ? ridgeRes : (ridgeRes && ridgeRes.Parts);
                if (Array.isArray(ridgeParts) && ridgeParts.length > 0) {
                    const ridgeAdapted  =  RidgeGeom.VghLantern__RidgeAssembly__SectionsForPitch(ridgeParts, {
                        PitchDegrees : pitch,
                        BeamDeltaMm  : depths.Ridge.DeltaFromAuthoredMm
                    });
                    ridgeFlashingPts  =  VghLantern__Env3d__HipApexCowl__PartPoints(ridgeAdapted, 'flashing');
                }
            }

            if (BarLoader) {
                const barRes    =  await BarLoader.VghLantern__GlazeBarSystemLoader__ResolveParts(lantern);
                const barParts  =  Array.isArray(barRes) ? barRes : (barRes && barRes.Parts);
                glazeBarCapPts  =  VghLantern__Env3d__HipApexCowl__PartPoints(barParts, 'cap');
            }
        } catch (error) {
            summary.Warnings.push('Hip apex cowl sections could not be resolved: ' + error.message);
            return summary;
        }

        const built  =  CowlGeom.VghLantern__HipApexCowl__BuildCowls(skeleton, barSet, lantern, {
            HipFlashingPoints   : hipFlashingPts,
            RidgeFlashingPoints : ridgeFlashingPts,
            GlazeBarCapPoints   : glazeBarCapPts
        });

        if (!built || !Array.isArray(built.Cowls) || built.Cowls.length === 0) return summary;

        const material  =  VghLantern__Env3d__HipApexCowl__SmoothLeadMaterial();
        const spans     =  [];
        const mesh      =  VghLantern__Env3d__HipApexCowl__BuildCowlSetMesh(
            built.Cowls, material, built.Config.SoftEdgeMaxAngleDegrees, spans);

        if (!mesh) return summary;

        const spec  =  built.Spec || {};
        mesh.userData.VghLantern__ElementType   =  spec.ElementType  || 'Flashing';
        mesh.userData.VghLantern__ElementRole   =  spec.ElementRole  || 'Flashing';
        mesh.userData.VghLantern__SpecMaterial  =  spec.SpecMaterial || 'Lead';
        mesh.userData.VghLantern__AssetId       =  spec.ProductCode  || '48_2131';
        mesh.userData.VghLantern__PartName      =  spec.PartName     || 'Hip Apex Lead Cowl';
        mesh.userData.VghLantern__PartFinish    =  '';

        VghLantern__Env3d__PickIndex__Register(mesh, 'member', 'hip__apexCowl', spans, VghLantern__Env3d__PickIndex__ModeTriangle);
        targetGroup.add(mesh);

        summary.CowlCount  =  spans.length;
        summary.Parts.push({
            PartKey          : spec.PartKey      || 'apexCowl',
            PartName         : spec.PartName     || 'Hip Apex Lead Cowl',
            AssetId          : spec.ProductCode  || '48_2131',
            ElementType      : spec.ElementType  || 'Flashing',
            ElementRole      : spec.ElementRole  || 'Flashing',
            SpecMaterial     : spec.SpecMaterial || 'Lead',
            SectionAreaSqMm  : 0,
            PartFinish       : '',
            BuiltCowlCount   : spans.length
        });

        return summary;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
