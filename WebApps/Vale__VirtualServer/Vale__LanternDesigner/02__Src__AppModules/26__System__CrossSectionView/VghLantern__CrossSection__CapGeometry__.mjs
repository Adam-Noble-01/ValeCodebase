/* =============================================================================
   VGHLANTERN - CROSS SECTION VIEW | CAP GEOMETRY ENGINE
   =============================================================================

   FILE       : VghLantern__CrossSection__CapGeometry__.mjs
   NAMESPACE  : VghLantern
   MODULE     : CrossSection - CapGeometry
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Compute boolean-style cap fills and clean profile loops for a plane
   CREATED    : 05-Aug-2026

   DESCRIPTION:
   - Ported from ValeVision3D Na__CrossSectionView__CapGeometry.js (v1.0.1 /
     v2.99.17, itself aligned with TrueVision3D v2.190.3): iterate every visible
     model triangle, intersect it with the section plane, collect oriented
     contour segments (accounting for mirrored negative-determinant transforms),
     weld and chain them into strictly simple closed loops, run Clipper2 2D
     boolean union (via VghLantern__CrossSection__CapPolygonOps__.mjs) to merge
     touching and overlapping pieces cleanly, then earcut-triangulate each clean
     outer ring with its strictly interior holes through THREE.ShapeUtils.
   - Interior clutter removal WITHIN a part: mitred and butt-jointed pieces of
     one merged member mesh (the head beam round its four sides, the bars of
     one role) union into clean outer boundaries with zero phantom bridge
     triangles. Between parts the line stays (v0.10.12): a glaze bar cap on its
     core, or a trim on its beam, is drawn as two members, as on a detail.
   - All 3D triangle slicing runs in each mesh's LOCAL space (plane pulled back
     through the inverse world matrix) so vertices are never transformed unless
     their triangle actually crosses the plane. That is what keeps a full
     lantern recompute inside a single frame without needing a BVH.

   ---------------------------------------------------------------------------

   DIFFERENCES FROM THE VALEVISION ORIGINAL

   - Takes an ARRAY of scene-graph roots rather than one model root, because this
     application keeps its solid geometry in three sibling groups (frame, glazing,
     components) and must never cut the helpers, the setting-out linework or the
     hover highlight.
   - The linework-GLB exclusion is gone; the equivalent here is the fat-line test,
     because LineSegments2 extends Mesh and would otherwise be sliced as though it
     were solid.
   - Returns plain typed arrays. This module creates no meshes and owns no
     materials - CapFactory does that.
   - Cuts each PART on its own (v0.10.12): every eligible mesh is welded,
     chained, unioned and triangulated by itself, and the parts are joined
     only at the end. ValeVision unions the whole model at once, which suits a
     building; at a lantern's detail scale it merged touching members into one
     blob with no line between them, and a hollow in one member cancelled the
     fill of another sitting inside it (the glaze bars came out unfilled). This
     is the Detail Library's way (v0.7.9), each member reading as itself.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   08-Dec-2026 - Version 1.1.1 (v0.10.12)
   - Each part (each eligible mesh) is cut and unioned on its own, then joined:
     every member keeps its own outline and fill, as in the Detail Library.
   - The segment ceiling is shared across the parts; PartCount and
     SegmentCount are returned for the diagnostics.

   01-Dec-2026 - Version 1.1.0 (v0.10.5)
   - Upgraded to the ValeVision3D v2.99.17 / TrueVision3D v2.190.3 cap pipeline:
     extracted 2D welding (preserving forward multiplicity), dead-end pruning,
     sharpest-right simple-loop chaining, Clipper2 boolean union and strict-
     interior hole assignment into VghLantern__CrossSection__CapPolygonOps__.mjs.
   - Added negative-determinant normal flip and singular-transform guard in
     ExtractMeshSegments for mirrored components, plus degenerate-triangle and
     centroid-inside guards on earcut output in TriangulatePolygons.

   05-Aug-2026 - Version 1.0.0
   - Initial port from ValeVision3D 41__System__CrossSectionView.

   ============================================================================= */

import * as THREE from 'three';

// @delegate: ./VghLantern__CrossSection__CapPolygonOps__.mjs
import {
    VghLantern__CrossSection__CapPolygonOps__PointInLoopWhere,
    VghLantern__CrossSection__CapPolygonOps__WeldAndCancel,
    VghLantern__CrossSection__CapPolygonOps__ChainSimpleLoops,
    VghLantern__CrossSection__CapPolygonOps__ClassifyAndUnionLoops
} from './VghLantern__CrossSection__CapPolygonOps__.mjs';

// =============================================================================
// REGION | Cross Section Cap Geometry Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Numeric Tolerances
    // ------------------------------------------------------------
    // Only mathematical epsilons live here. Weld tolerance, minimum loop area
    // and the segment ceiling are config values and arrive through options.
    const DIST_EPSILON  =  1e-9;                                             // <-- Signed distances snapped off exact zero, avoiding degenerate on-plane cases
    const MIN_TRI_AREA  =  1e-10;                                            // <-- Skip zero-area degenerate triangles after earcut
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Plane Basis Helpers
// -----------------------------------------------------------------------------

    // FUNCTION | Build an Orthonormal 2D Basis on a Plane
    // ------------------------------------------------------------
    // u and v span the plane, origin is the plane point closest to world zero.
    // Exported so anything that needs to reason in the plane's own coordinates
    // uses the same axes the caps were built in.
    export function VghLantern__CrossSection__CapGeometry__PlaneBasis(plane) {
        const n       =  plane.normal;                                       // <-- Unit normal, pointing at the KEPT half space
        const helper  =  (Math.abs(n.y) < 0.9)
            ? new THREE.Vector3(0, 1, 0)                                     // <-- World up for an upright section plane
            : new THREE.Vector3(1, 0, 0);                                    // <-- Fallback for a horizontal (plan) cut

        const u       =  new THREE.Vector3().crossVectors(helper, n).normalize();  // <-- In-plane "right" axis
        const v       =  new THREE.Vector3().crossVectors(n, u);                   // <-- In-plane "up" axis, orthonormal by construction
        const origin  =  n.clone().multiplyScalar(-plane.constant);                // <-- Point on the plane closest to the world origin

        return { u : u, v : v, n : n.clone(), origin : origin };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mesh Eligibility Filtering
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Whether an Object Is One of This System's Own Helpers
    // ------------------------------------------------------------
    // Walks the parent chain so a cap or outline nested under the section group
    // is excluded whether it is tested directly or reached by descent.
    function VghLantern__CrossSection__CapGeometry__IsHelper(object3d) {
        let node  =  object3d;

        while (node) {
            if (node.userData && node.userData.VghLantern__CrossSection__Helper === true) return true;
            node  =  node.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Collect Cut-Eligible Meshes, Respecting Visibility
    // ------------------------------------------------------------
    // Recursive descent carrying the ancestor visibility flag, so a member hidden
    // by a display mode never contributes a cut face to the section.
    //
    // LineSegments2 and Line2 are excluded explicitly because both extend Mesh.
    // Without that test the setting-out linework would be sliced as though it were
    // solid and would emit contour segments from its camera-facing quads.
    function VghLantern__CrossSection__CapGeometry__CollectMeshes(roots) {
        const meshes  =  [];

        function visit(object3d) {
            if (!object3d.visible) return;                                   // <-- Hidden branch, skip the whole subtree
            if (VghLantern__CrossSection__CapGeometry__IsHelper(object3d)) return;

            if (object3d.isMesh && !object3d.isLine2 && !object3d.isLineSegments2) {
                meshes.push(object3d);
            }

            const children  =  object3d.children;
            for (let i = 0; i < children.length; i++) visit(children[i]);
        }

        for (let r = 0; r < roots.length; r++) {
            if (roots[r]) visit(roots[r]);
        }
        return meshes;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Triangle to Plane Segment Extraction
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Scratch Objects for the Allocation-Free Hot Loop
    // ------------------------------------------------------------
    const SCRATCH_PLANE    =  new THREE.Plane();
    const SCRATCH_MATRIX   =  new THREE.Matrix4();
    const SCRATCH_SPHERE   =  new THREE.Sphere();
    const SCRATCH_VEC_A    =  new THREE.Vector3();
    const SCRATCH_VEC_B    =  new THREE.Vector3();
    const SCRATCH_VEC_C    =  new THREE.Vector3();
    const SCRATCH_EDGE_1   =  new THREE.Vector3();
    const SCRATCH_EDGE_2   =  new THREE.Vector3();
    const SCRATCH_NORMAL   =  new THREE.Vector3();
    const SCRATCH_TANGENT  =  new THREE.Vector3();
    const SCRATCH_HIT_1    =  new THREE.Vector3();
    const SCRATCH_HIT_2    =  new THREE.Vector3();
    const SCRATCH_DELTA    =  new THREE.Vector3();
    // ------------------------------------------------------------


    // SUB FUNCTION | Extract Oriented Intersection Segments From One Mesh
    // ------------------------------------------------------------
    // Signed distances are computed against the plane pulled back into the mesh's
    // local space, which is sign-exact under any affine transform, and only the few
    // crossing triangles are then lifted to world space. Each segment is oriented
    // by cross(outwardTriangleNormal, planeNormal) in WORLD space, flipping the
    // triangle cross product whenever matrixWorld has a negative determinant
    // (mirrored components) so outward normals stay consistent.
    //
    // Segments are appended to outSegments as four floats - x1, y1, x2, y2 - in the
    // plane's own 2D coordinates. Returns false when the segment ceiling is hit.
    function VghLantern__CrossSection__CapGeometry__ExtractMeshSegments(mesh, plane, basis, outSegments, maxSegments) {
        const geometry  =  mesh.geometry;
        if (!geometry || !geometry.attributes || !geometry.attributes.position) return true;

        // BROAD PHASE | World bounding sphere against the plane distance
        if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
        if (geometry.boundingSphere !== null) {
            SCRATCH_SPHERE.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
            if (Math.abs(plane.distanceToPoint(SCRATCH_SPHERE.center)) > SCRATCH_SPHERE.radius) {
                return true;                                                 // <-- Mesh sits entirely on one side, so it has no cut face
            }
        }

        const worldMatrix  =  mesh.matrixWorld;
        const det          =  worldMatrix.determinant();
        if (Math.abs(det) < 1e-12) return true;                              // <-- Singular or collapsed transform, skip safely
        const flipNormal   =  det < 0;                                       // <-- Mirrored instance inverts world-space cross(e1, e2)

        // LOCAL SPACE PLANE | Pull the world plane back through the inverse world matrix
        SCRATCH_MATRIX.copy(worldMatrix).invert();
        SCRATCH_PLANE.copy(plane).applyMatrix4(SCRATCH_MATRIX);
        const localNormal    =  SCRATCH_PLANE.normal;
        const localConstant  =  SCRATCH_PLANE.constant;

        const positionAttr  =  geometry.attributes.position;
        const indexAttr     =  geometry.index;
        const vertexCount   =  positionAttr.count;

        // SIGNED DISTANCES | One per unique vertex, snapped off exact zero
        const distances  =  new Float32Array(vertexCount);
        for (let i = 0; i < vertexCount; i++) {
            let d  =  localNormal.x * positionAttr.getX(i)
                    + localNormal.y * positionAttr.getY(i)
                    + localNormal.z * positionAttr.getZ(i)
                    + localConstant;
            if (d > -DIST_EPSILON && d < DIST_EPSILON) d  =  DIST_EPSILON;   // <-- On-plane vertices are treated as kept side
            distances[i]  =  d;
        }

        const triangleCount  =  indexAttr ? (indexAttr.count / 3) : (vertexCount / 3);
        const u              =  basis.u;
        const v              =  basis.v;
        const origin         =  basis.origin;
        const planeNormal    =  basis.n;

        for (let t = 0; t < triangleCount; t++) {
            const ia  =  indexAttr ? indexAttr.getX(t * 3)     : t * 3;
            const ib  =  indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
            const ic  =  indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

            const da  =  distances[ia];
            const db  =  distances[ib];
            const dc  =  distances[ic];

            const sa  =  da > 0;
            const sb  =  db > 0;
            const sc  =  dc > 0;
            if (sa === sb && sb === sc) continue;                            // <-- All three vertices one side, no crossing

            // CROSSING TRIANGLE | Gather the world space vertices
            SCRATCH_VEC_A.fromBufferAttribute(positionAttr, ia).applyMatrix4(worldMatrix);
            SCRATCH_VEC_B.fromBufferAttribute(positionAttr, ib).applyMatrix4(worldMatrix);
            SCRATCH_VEC_C.fromBufferAttribute(positionAttr, ic).applyMatrix4(worldMatrix);

            // EDGE INTERSECTIONS | Exactly two edges cross the plane
            let hitCount  =  0;
            const edges   =  [
                [SCRATCH_VEC_A, SCRATCH_VEC_B, da, db],
                [SCRATCH_VEC_B, SCRATCH_VEC_C, db, dc],
                [SCRATCH_VEC_C, SCRATCH_VEC_A, dc, da]
            ];
            for (let e = 0; e < 3 && hitCount < 2; e++) {
                const p1  =  edges[e][0];
                const p2  =  edges[e][1];
                const d1  =  edges[e][2];
                const d2  =  edges[e][3];
                if ((d1 > 0) === (d2 > 0)) continue;                         // <-- This edge does not cross

                const fraction  =  d1 / (d1 - d2);                           // <-- Zero-crossing parameter along the edge
                const target    =  (hitCount === 0) ? SCRATCH_HIT_1 : SCRATCH_HIT_2;
                target.copy(p1).lerp(p2, fraction);
                hitCount++;
            }
            if (hitCount !== 2) continue;                                    // <-- Defensive: degenerate triangle

            // ORIENTATION | Segment direction follows cross(outwardTriangleNormal, planeNormal)
            SCRATCH_EDGE_1.subVectors(SCRATCH_VEC_B, SCRATCH_VEC_A);
            SCRATCH_EDGE_2.subVectors(SCRATCH_VEC_C, SCRATCH_VEC_A);
            SCRATCH_NORMAL.crossVectors(SCRATCH_EDGE_1, SCRATCH_EDGE_2);
            if (flipNormal) SCRATCH_NORMAL.negate();                         // <-- Restore outward normal on mirrored instances
            SCRATCH_TANGENT.crossVectors(SCRATCH_NORMAL, planeNormal);
            SCRATCH_DELTA.subVectors(SCRATCH_HIT_2, SCRATCH_HIT_1);

            let h1  =  SCRATCH_HIT_1;
            let h2  =  SCRATCH_HIT_2;
            if (SCRATCH_DELTA.dot(SCRATCH_TANGENT) < 0) {
                h1  =  SCRATCH_HIT_2;                                        // <-- Swapped to enforce consistent winding
                h2  =  SCRATCH_HIT_1;
            }

            // PROJECT INTO PLANE 2D | (point - origin) dotted with u and v
            const r1x  =  h1.x - origin.x, r1y = h1.y - origin.y, r1z = h1.z - origin.z;
            const r2x  =  h2.x - origin.x, r2y = h2.y - origin.y, r2z = h2.z - origin.z;
            outSegments.push(
                r1x * u.x + r1y * u.y + r1z * u.z,
                r1x * v.x + r1y * v.y + r1z * v.z,
                r2x * u.x + r2y * u.y + r2z * u.z,
                r2x * v.x + r2y * v.y + r2z * v.z
            );

            if (outSegments.length / 4 > maxSegments) return false;          // <-- Safety abort, model exceeds the live budget
        }

        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Safe Polygon Triangulation
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Earcut-Triangulate Clean Outer Polygons With Centroid Guard
    // ------------------------------------------------------------
    // Clipper2 guarantees every outer ring and its holes are simple and
    // pairwise non-crossing. As a belt-and-braces safeguard against numerical
    // edge cases, each emitted triangle is checked to ensure its centroid does
    // not fall outside its outer contour or inside any of its holes.
    function VghLantern__CrossSection__CapGeometry__TriangulatePolygons(polygons) {
        const capTriangles2d  =  [];                                         // <-- Flat list of 2D triangle vertices (x, y)

        for (let i = 0; i < polygons.length; i++) {
            const poly       =  polygons[i];
            const outerPts   =  poly.Points;
            const holes      =  poly.Holes || [];
            const contour    =  outerPts.map(function(p) { return new THREE.Vector2(p.x, p.y); });
            const holeLoops  =  holes.map(function(hole) {
                return hole.map(function(p) { return new THREE.Vector2(p.x, p.y); });
            });

            try {
                const faces      =  THREE.ShapeUtils.triangulateShape(contour, holeLoops);
                const allPoints  =  contour.concat.apply(contour, holeLoops);

                for (let f = 0; f < faces.length; f++) {
                    const face  =  faces[f];
                    const a     =  allPoints[face[0]];
                    const b     =  allPoints[face[1]];
                    const c     =  allPoints[face[2]];

                    const triArea  =  Math.abs(((b.x - a.x) * (c.y - a.y)) - ((c.x - a.x) * (b.y - a.y))) * 0.5;
                    if (triArea < MIN_TRI_AREA) continue;                    // <-- Skip degenerate sliver triangle

                    const cx  =  (a.x + b.x + c.x) / 3;
                    const cy  =  (a.y + b.y + c.y) / 3;
                    if (VghLantern__CrossSection__CapPolygonOps__PointInLoopWhere(cx, cy, outerPts) === -1) {
                        continue;                                            // <-- Reject any exterior bridge triangle
                    }

                    let inHole  =  false;
                    for (let h = 0; h < holes.length; h++) {
                        if (VghLantern__CrossSection__CapPolygonOps__PointInLoopWhere(cx, cy, holes[h]) === 1) {
                            inHole  =  true;
                            break;
                        }
                    }
                    if (inHole) continue;

                    capTriangles2d.push(a.x, a.y, b.x, b.y, c.x, c.y);
                }
            } catch (triangulationError) {
                console.warn('[VghLantern CrossSection] Cap triangulation failed for one loop - the profile line is kept and the fill is skipped.', triangulationError);
            }
        }

        return capTriangles2d;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Compute Cap Fill and Profile Outline Geometry for a Section Plane
    // ------------------------------------------------------------
    // roots   - array of Object3D to cut, normally the solid model groups
    // plane   - THREE.Plane whose normal points toward the KEPT half space
    // options - { WeldToleranceWorld, MinLoopAreaWorld, MaxSegments }
    //
    // Every eligible mesh is one PART: it is welded, chained, unioned and
    // triangulated on its own, so two members that touch keep the line between
    // them and one member's hollow never cancels another member's fill. The parts
    // are joined only here, into one fill and one outline.
    //
    // Returns world-space typed arrays plus diagnostics:
    //   { FillPositions, OutlinePositions, LoopCount, OpenChainCount,
    //     PartCount, SegmentCount, Aborted }
    export function VghLantern__CrossSection__CapGeometry__Compute(roots, plane, options) {
        const settings     =  options || {};
        const weldTol      =  settings.WeldToleranceWorld;
        const minLoopArea  =  settings.MinLoopAreaWorld;
        const maxSegments  =  settings.MaxSegments;

        const basis   =  VghLantern__CrossSection__CapGeometry__PlaneBasis(plane);
        const meshes  =  VghLantern__CrossSection__CapGeometry__CollectMeshes(Array.isArray(roots) ? roots : [roots]);

        // PER PART | Extract, weld, chain, union and triangulate one mesh at a time
        const triangleChunks  =  [];                                         // <-- Each part's flat 2D triangle list
        const outlineRings    =  [];                                         // <-- Every part's kept outer rings and holes
        let triangleFloats    =  0;
        let edgeCount         =  0;
        let openChainCount    =  0;
        let partCount         =  0;
        let segmentCount      =  0;

        for (let m = 0; m < meshes.length; m++) {
            const segments  =  [];
            const budget    =  maxSegments - segmentCount;                   // <-- One ceiling shared by every part
            if (!VghLantern__CrossSection__CapGeometry__ExtractMeshSegments(meshes[m], plane, basis, segments, budget)) {
                return { FillPositions : null, OutlinePositions : null, LoopCount : 0, OpenChainCount : 0,
                         PartCount : partCount, SegmentCount : segmentCount + segments.length / 4, Aborted : true };
            }
            if (segments.length === 0) continue;                             // <-- This part does not reach the plane

            partCount     +=  1;
            segmentCount  +=  segments.length / 4;

            const welded          =  VghLantern__CrossSection__CapPolygonOps__WeldAndCancel(segments, weldTol);
            const chained         =  VghLantern__CrossSection__CapPolygonOps__ChainSimpleLoops(welded.PointsX, welded.PointsY, welded.SegmentCounts);
            const polygons        =  VghLantern__CrossSection__CapPolygonOps__ClassifyAndUnionLoops(chained.Loops, minLoopArea, weldTol);
            const capTriangles2d  =  VghLantern__CrossSection__CapGeometry__TriangulatePolygons(polygons);

            openChainCount  +=  chained.OpenChainCount;
            if (capTriangles2d.length > 0) {
                triangleChunks.push(capTriangles2d);
                triangleFloats  +=  capTriangles2d.length;
            }

            for (let i = 0; i < polygons.length; i++) {
                const poly  =  polygons[i];
                outlineRings.push(poly.Points);
                edgeCount   +=  poly.Points.length;

                const holes  =  poly.Holes || [];
                for (let h = 0; h < holes.length; h++) {
                    outlineRings.push(holes[h]);
                    edgeCount  +=  holes[h].length;
                }
            }
        }

        // WORLD SPACE OUTPUT | Plane 2D coordinates lifted back through the basis
        const u       =  basis.u;
        const v       =  basis.v;
        const origin  =  basis.origin;

        function lift(x, y, out, offset) {
            out[offset]      =  origin.x + u.x * x + v.x * y;
            out[offset + 1]  =  origin.y + u.y * x + v.y * y;
            out[offset + 2]  =  origin.z + u.z * x + v.z * y;
        }

        // CAP FILL TRIANGLES
        let fillPositions  =  null;
        if (triangleFloats > 0) {
            fillPositions  =  new Float32Array((triangleFloats / 2) * 3);
            let o  =  0;
            for (let c = 0; c < triangleChunks.length; c++) {
                const chunk  =  triangleChunks[c];
                for (let i = 0; i < chunk.length; i += 2, o += 3) {
                    lift(chunk[i], chunk[i + 1], fillPositions, o);
                }
            }
        }

        // PROFILE OUTLINE SEGMENTS | Every part's kept outer rings and hole rings
        let outlinePositions  =  null;
        if (edgeCount > 0) {
            outlinePositions  =  new Float32Array(edgeCount * 6);
            let o  =  0;

            for (let i = 0; i < outlineRings.length; i++) {
                const points  =  outlineRings[i];
                for (let p = 0, len = points.length; p < len; p++) {
                    const p1  =  points[p];
                    const p2  =  points[(p + 1) % len];
                    lift(p1.x, p1.y, outlinePositions, o);
                    lift(p2.x, p2.y, outlinePositions, o + 3);
                    o  +=  6;
                }
            }
        }

        return {
            FillPositions    : fillPositions,
            OutlinePositions : outlinePositions,
            LoopCount        : outlineRings.length,
            OpenChainCount   : openChainCount,
            PartCount        : partCount,
            SegmentCount     : segmentCount,
            Aborted          : false
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
