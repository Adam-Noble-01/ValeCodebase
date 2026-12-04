/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | EDGE EXTRACTOR
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__EdgeExtractor__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - EdgeExtractor
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Find the lines worth drawing before anything decides what hides them
   CREATED    : 07-Aug-2026

   DESCRIPTION:
   - Produces the candidate linework of a lantern: the hard creases, the silhouette
     against the view, and the lines where two solids cut through one another.
   - Everything the clip kernel later trims comes from here. If a line is not found
     in this file it cannot appear on the drawing, however good the occlusion pass.

   ---------------------------------------------------------------------------

   THE THREE KINDS OF LINE, AND WHAT EACH COSTS

     HARD EDGE       Two faces meet at more than the threshold angle. A property of
                     the model alone: true from every direction. Found once per
                     geometry and reused for every view and every instance.

                     WHERE THE AUTHOR SAID OTHERWISE, THE AUTHOR WINS. A library
                     component carries the soften, smooth and hide state set on it
                     in SketchUp, and the component loader attaches that to
                     geometry.userData. The threshold is a guess at what somebody
                     meant; the authored flag is what they actually did, and it
                     can express things an angle never can - a shallow edge
                     deliberately left hard, a steep one deliberately softened,
                     and a hidden edge, which no threshold can represent at all.

                     Mapping: hidden drops the edge from every view; soft demotes
                     it to silhouette only, so a softened lathe keeps its profile
                     without drawing its tessellation; anything still visible is a
                     crease. Smooth alone does NOT demote it, because a smooth
                     edge stays visible in SketchUp - it is only mistaken for a
                     hidden one because the Soften/Smooth slider sets both flags
                     at once.

                     Geometry with no authored data - every swept section and
                     prism, and any asset older than schema 1.2.0 - falls back to
                     the threshold untouched.

     SILHOUETTE      Two faces meet gently, but one turns towards the viewer and the
                     other away, so the model's outline breaks there. This is the
                     only part that depends on which view is being drawn, and it is
                     a sign comparison over data already in hand.

     INTERSECTION    Two separate solids pass through one another, and the line of
                     the cut is not an edge of either. This is what draws a finial
                     spike against the ridge behind it. It was 13 percent of every
                     render and it is now computed ONCE per lantern.

   ---------------------------------------------------------------------------

   WHY THE INTERSECTION PASS IS VIEW INVARIANT

   Worth stating plainly, because it is what removes the 13 percent. The pass works
   pair by pair, and it expresses each pair in the frame of the first mesh:

       BtoA  =  inverse(meshA.matrixWorld) * meshB.matrixWorld

   Turning the lantern to face a different view multiplies BOTH matrices by the same
   rotation, and the inverse cancels it. So the cut lines, expressed in stage space,
   are identical for the plan, the front and the side. Only the final placement into
   view space differs, and that is a permutation of three numbers.

   A note on the word "stage space" throughout this file. It means the space the
   staged model is built in: Env3d world units, metres, +Y up. It is NOT the
   application's model space, which is millimetres and +Z up. Nothing here ever
   sees model space; the meshes arrive already placed.

   The vendored library recomputes this for every view. It has no way not to: its
   generator takes a scene and hands back finished lines, with nowhere to put a
   result that outlives one call.

   ---------------------------------------------------------------------------

   ON THE VERTEX HASHING

   Pairing the two triangles that share an edge is done by rounding each corner to
   four decimal places and matching the resulting strings, which is the approach the
   vendored library uses and is kept deliberately: it is the definition of "the same
   corner" that produced the linework currently on screen, and a tighter or looser
   rule would change which edges are found.

   It is also the slowest part of extraction, which is why its result is cached per
   GEOMETRY. Lanterns repeat: every finial of a given design shares one geometry
   through the component cache, so the hashing happens once no matter how many are
   fitted, and once no matter how many views are drawn.

   ---------------------------------------------------------------------------

   ---------------------------------------------------------------------------

   THE CUT LINES IN THE WORKERS (04-Dec-2026, Build 2 of the progressive renderer)

   The intersection pass was most of a render and all of it ran on the main
   thread. With Performance.IntersectionsInWorkers on, this file still walks the
   meshes exactly as before (boxes, skip test, self cache, counters), but each
   call into the vendored routine becomes an item handed to the intersect
   workers, which run a port of that routine (IntersectKernel) on trees they
   build themselves. The lines come back in order and are placed exactly as the
   vendored pass placed its own, so the result is the same bits in the same
   order. Two checks hold it to that: the Node dev check
   VghLantern__DevCheck__CutLinesInWorkers__ over every sandbox lantern, and
   CutLines() on the console helpers for the lantern on screen.

   The vendored pass is kept as it was (ExtractOnMainThread) and runs whenever
   the switch is off, the workers cannot be made, or they fail.

   ---------------------------------------------------------------------------

   PUBLIC API:
       ExtractStageEdges(meshes, upAxis, upSign, thresholdAngle) -> Float64Array
       ExtractIntersectionEdges(meshes, slicer, report, run)  -> Promise<Float64Array>
           run is optional: { Pace, OnShardDone } for the staged render, passed
           to the intersect pool on the worker path. The main thread pass, the
           fallback, takes neither and reports no pair progress.
       ToViewSpace(stageEdges, axisMap, yOffset)         -> { Count, Verts }

       WorkerPathActive()                                -> boolean, the switch and the pool
           Throws on a switch that is not true or false, and, with it on, on an
           IntersectShardsPerWorker that is not a whole number of 1 or more.
       ExtractOnMainThread(meshes, slicer, report, selfCache) -> Promise<Float64Array>
       ExtractInWorkers(meshes, slicer, report, selfCache, run) -> Promise<Float64Array>
           The two paths, for the debug comparison; selfCache a WeakMap
           (new WeakMap() for a fresh run), run as above and optional.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.7 - The cut lines in the workers: ExtractIntersectionEdges
                 keeps its job and signature and dispatches to ExtractInWorkers
                 when the switch is on, else (and on any failure) to the vendored
                 pass, moved unchanged into ExtractOnMainThread. Report gains
                 IntersectionPath and, on the worker path, workers, shards and
                 copy cost; a separate LogTimings line carries those. The worker
                 path then builds on the main thread any tree the vendored pass
                 would have built (the odd multi material geometry), because the
                 build reorders the index the drawing reads afterwards. The
                 shards a worker is dealt come from
                 Performance.IntersectShardsPerWorker, required with the switch on.
   04-Dec-2026 - Version 0.10.8 - ExtractIntersectionEdges and ExtractInWorkers
                 take an optional run ({ Pace, OnShardDone }) and hand it to the
                 intersect pool, so the staged render's cut line search runs on
                 its own worker ceiling, grows when a PDF joins it, and reports
                 its pairs. Without a run, nothing changes.

   ============================================================================= */

import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import { generateIntersectionEdges }
    from '../../04__Src__Dependencies__VersionLocked/04__Vendor__ThreeEdgeProjection__v0.0.10/src/utils/generateIntersectionEdges.js';

import {
    VghLantern__ProjectedEdges__ConfigAccess__Section,
    VghLantern__ProjectedEdges__ConfigAccess__LogTimings
} from './VghLantern__ProjectedEdges__ConfigAccess__.mjs';

import { VghLantern__ProjectedEdges__Scheduler__NextFrame } from './VghLantern__ProjectedEdges__Scheduler__.mjs';

import {
    VghLantern__ProjectedEdges__WorkerPool__IsIntersectSupported,
    VghLantern__ProjectedEdges__WorkerPool__RunIntersect
} from './VghLantern__ProjectedEdges__WorkerPool__.mjs';

import { VghLantern__ProjectedEdges__IntersectKernel__SourceFromGeometry } from './VghLantern__ProjectedEdges__IntersectKernel__.mjs';

// =============================================================================
// REGION | Projected Edges Edge Extractor Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tolerances Carried From the Vendored Implementation
    // ------------------------------------------------------------
    const HASH_DECIMALS        =  4;
    const HASH_PRECISION       =  Math.pow(10, HASH_DECIMALS);
    const FACING_EPSILON       =  1e-10;                                      // <-- Below this a face counts as edge on to the view
    const DEGENERATE_EPSILON   =  1e-16;                                      // <-- An edge this close to vertical projects to a point
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Authored Edge Classification
    // ------------------------------------------------------------
    // Written by the component loader onto geometry.userData. Values must match
    // VghLantern__Env3d__MeshJson__EDGE_*; they are restated rather than
    // imported so this module keeps no dependency on the 3D pipeline.
    const AUTHORED_USERDATA_KEY  =  'VghLantern__AuthoredEdges';
    const AUTHORED_ALWAYS        =  0;
    const AUTHORED_SILHOUETTE    =  1;
    const AUTHORED_NEVER         =  2;
    // ------------------------------------------------------------


    // MODULE VARIABLES | Per Geometry Candidate Cache
    // ------------------------------------------------------------
    // Keyed by geometry so that repeated instances share one analysis, and held
    // weakly so a geometry dropped by the component cache takes its candidates with
    // it rather than pinning them for the life of the session.
    const VghLantern__ProjectedEdges__EdgeExtractor__Candidates  =  new WeakMap();
    // ------------------------------------------------------------


    // MODULE VARIABLES | Per Geometry Authored Edge Hash Cache
    // ------------------------------------------------------------
    // Hashing the authored list is the same string work as hashing the mesh, so
    // it is held for the life of the geometry alongside the candidates. Weak
    // for the same reason: a dropped geometry takes its map with it.
    const VghLantern__ProjectedEdges__EdgeExtractor__AuthoredCache  =  new WeakMap();
    // ------------------------------------------------------------


    // MODULE VARIABLES | Per Geometry Self Intersection Cache
    // ------------------------------------------------------------
    // A mesh checked against ITSELF uses an identity transform, so the cut lines it
    // finds belong to the geometry and not to the instance. Held in geometry-local
    // space and placed per instance, which is what makes a lantern carrying eight
    // identical finials pay for one of them.
    const VghLantern__ProjectedEdges__EdgeExtractor__SelfIntersections  =  new WeakMap();
    // ------------------------------------------------------------


    // MODULE VARIABLES | Reusable Scratch
    // ------------------------------------------------------------
    const _inverseMatrix   =  new THREE.Matrix4();
    const _localDirection  =  new THREE.Vector3();
    const _bToA            =  new THREE.Matrix4();
    const _identity        =  new THREE.Matrix4();
    const _pair            =  new Float64Array(6);
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Per Geometry Candidate Analysis
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Hash the Authored Edge List Under This Module's Own Rule
    // ------------------------------------------------------------
    // The component loader attaches the author's soft / hidden decisions as raw
    // stage-space coordinate pairs rather than as hashes, so the definition of
    // "the same corner" stays in this file next to the rule that produced the
    // linework already on screen. Both directions are stored, because a shared
    // edge is walked one way by one triangle and the other way by its partner.
    //
    // Returns null when the geometry carries no authored data, which is the
    // signal to fall back to the angle threshold. That covers every swept
    // section and prism in a lantern, and every library asset exported before
    // schema 1.2.0.
    function VghLantern__ProjectedEdges__EdgeExtractor__AuthoredMap(geometry) {
        const attached  =  geometry.userData ? geometry.userData[AUTHORED_USERDATA_KEY] : null;
        if (!attached || !attached.Coords || !attached.Modes) return null;

        const cached  =  VghLantern__ProjectedEdges__EdgeExtractor__AuthoredCache.get(geometry);
        if (cached) return cached;

        const coords  =  attached.Coords;
        const modes   =  attached.Modes;
        const map     =  new Map();

        for (let i = 0, m = 0; i + 5 < coords.length; i += 6, m++) {
            const startHash  =
                Math.round(coords[i]     * HASH_PRECISION) + ',' +
                Math.round(coords[i + 1] * HASH_PRECISION) + ',' +
                Math.round(coords[i + 2] * HASH_PRECISION);

            const endHash  =
                Math.round(coords[i + 3] * HASH_PRECISION) + ',' +
                Math.round(coords[i + 4] * HASH_PRECISION) + ',' +
                Math.round(coords[i + 5] * HASH_PRECISION);

            if (startHash === endHash) continue;

            map.set(startHash + '_' + endHash, modes[m]);
            map.set(endHash + '_' + startHash, modes[m]);
        }

        VghLantern__ProjectedEdges__EdgeExtractor__AuthoredCache.set(geometry, map);
        return map;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Analyse One Geometry Into Always and Conditional Edges
    // ------------------------------------------------------------
    // Splitting the result in two is what makes the per view pass cheap. An edge
    // whose faces already meet sharply enough is an edge from every direction, so
    // it is settled here and never reconsidered. Only the gentle joins, where the
    // question is whether the view happens to break the outline, carry their two
    // face normals forward to be tested per view.
    //
    // A boundary edge - one with no second face - is always drawn, matching the
    // vendored behaviour of flushing every unmatched entry at the end of the pass.
    function VghLantern__ProjectedEdges__EdgeExtractor__Analyse(geometry, thresholdAngle) {
        const cached  =  VghLantern__ProjectedEdges__EdgeExtractor__Candidates.get(geometry);
        if (cached && cached.ThresholdAngle === thresholdAngle) return cached;

        const positionAttr  =  geometry.attributes.position;
        const indexAttr     =  geometry.index;
        const indexCount    =  indexAttr ? indexAttr.count : positionAttr.count;
        const thresholdDot  =  Math.cos(THREE.MathUtils.DEG2RAD * thresholdAngle);
        const authored      =  VghLantern__ProjectedEdges__EdgeExtractor__AuthoredMap(geometry);

        const always       =  [];
        const conditional  =  [];
        const edgeData     =  {};

        const ax = [ 0, 0, 0 ], ay = [ 0, 0, 0 ], az = [ 0, 0, 0 ];
        const hashes  =  [ '', '', '' ];
        const slots   =  [ 0, 0, 0 ];

        for (let i = 0; i < indexCount; i += 3) {

            for (let corner = 0; corner < 3; corner++) {
                const vertex  =  indexAttr ? indexAttr.getX(i + corner) : (i + corner);
                slots[corner]  =  vertex;

                ax[corner]  =  positionAttr.getX(vertex);
                ay[corner]  =  positionAttr.getY(vertex);
                az[corner]  =  positionAttr.getZ(vertex);

                hashes[corner]  =
                    Math.round(ax[corner] * HASH_PRECISION) + ',' +
                    Math.round(ay[corner] * HASH_PRECISION) + ',' +
                    Math.round(az[corner] * HASH_PRECISION);
            }

            if (hashes[0] === hashes[1] || hashes[1] === hashes[2] || hashes[2] === hashes[0]) continue;

            // Normal as three.js derives it: (c - b) crossed with (a - b).
            const ux  =  ax[2] - ax[1], uy  =  ay[2] - ay[1], uz  =  az[2] - az[1];
            const vx  =  ax[0] - ax[1], vy  =  ay[0] - ay[1], vz  =  az[0] - az[1];

            let nx  =  (uy * vz) - (uz * vy);
            let ny  =  (uz * vx) - (ux * vz);
            let nz  =  (ux * vy) - (uy * vx);

            const lengthSq  =  (nx * nx) + (ny * ny) + (nz * nz);
            if (lengthSq > 0) {
                const inverseLength  =  1 / Math.sqrt(lengthSq);
                nx  *=  inverseLength;
                ny  *=  inverseLength;
                nz  *=  inverseLength;
            } else {
                nx  =  0; ny  =  0; nz  =  0;
            }

            for (let j = 0; j < 3; j++) {
                const jNext  =  (j + 1) % 3;
                const hash         =  hashes[j] + '_' + hashes[jNext];
                const reverseHash  =  hashes[jNext] + '_' + hashes[j];

                const partner  =  edgeData[reverseHash];

                if (partner) {
                    const dot  =  (nx * partner.Nx) + (ny * partner.Ny) + (nz * partner.Nz);

                    // The author's own classification wins where the asset
                    // carries one. The angle threshold is a guess at what they
                    // meant; this is what they actually did.
                    const authoredMode  =  authored ? authored.get(hash) : undefined;

                    if (authoredMode === AUTHORED_NEVER) {
                        // Hidden by hand. Draws in no view, silhouette included.
                    } else if (authoredMode === AUTHORED_ALWAYS) {
                        always.push(
                            ax[j], ay[j], az[j],
                            ax[jNext], ay[jNext], az[jNext]
                        );
                    } else if (authoredMode === AUTHORED_SILHOUETTE) {
                        conditional.push(
                            ax[j], ay[j], az[j],
                            ax[jNext], ay[jNext], az[jNext],
                            nx, ny, nz,
                            partner.Nx, partner.Ny, partner.Nz
                        );
                    } else if (dot <= thresholdDot) {
                        always.push(
                            ax[j], ay[j], az[j],
                            ax[jNext], ay[jNext], az[jNext]
                        );
                    } else {
                        conditional.push(
                            ax[j], ay[j], az[j],
                            ax[jNext], ay[jNext], az[jNext],
                            nx, ny, nz,
                            partner.Nx, partner.Ny, partner.Nz
                        );
                    }

                    edgeData[reverseHash]  =  null;
                } else if (!(hash in edgeData)) {
                    edgeData[hash]  =  {
                        Slot0 : slots[j],
                        Slot1 : slots[jNext],
                        Nx : nx, Ny : ny, Nz : nz
                    };
                }
            }
        }

        // Anything still unmatched is a boundary edge and is always drawn -
        // unless the author hid it by hand, which is an instruction rather than
        // a hint and outranks the fact that it happens to bound a face.
        for (const key in edgeData) {
            const entry  =  edgeData[key];
            if (!entry) continue;
            if (authored && authored.get(key) === AUTHORED_NEVER) continue;

            always.push(
                positionAttr.getX(entry.Slot0), positionAttr.getY(entry.Slot0), positionAttr.getZ(entry.Slot0),
                positionAttr.getX(entry.Slot1), positionAttr.getY(entry.Slot1), positionAttr.getZ(entry.Slot1)
            );
        }

        const result  =  {
            ThresholdAngle : thresholdAngle,
            Always         : new Float64Array(always),
            Conditional    : new Float64Array(conditional)
        };

        VghLantern__ProjectedEdges__EdgeExtractor__Candidates.set(geometry, result);
        return result;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Hard and Silhouette Extraction
// -----------------------------------------------------------------------------

    // FUNCTION | Extract Hard and Silhouette Edges in Stage Space
    // ------------------------------------------------------------
    // upAxis and upSign describe where the viewer stands, in stage space: the view
    // looks down the axis numbered upAxis, in the direction given by the sign. The
    // direction is turned into each mesh's own frame once per mesh, exactly as the
    // vendored code does, so the silhouette test can be answered against normals
    // that were never transformed.
    export function VghLantern__ProjectedEdges__EdgeExtractor__ExtractStageEdges(meshes, upAxis, upSign, thresholdAngle) {
        const collected  =  [];

        for (let m = 0; m < meshes.length; m++) {
            const mesh        =  meshes[m];
            const candidates  =  VghLantern__ProjectedEdges__EdgeExtractor__Analyse(mesh.geometry, thresholdAngle);
            const e           =  mesh.matrixWorld.elements;

            _localDirection.set(0, 0, 0);
            _localDirection.setComponent(upAxis, upSign);

            _inverseMatrix.copy(mesh.matrixWorld).invert();
            _localDirection.transformDirection(_inverseMatrix);

            const px  =  _localDirection.x;
            const py  =  _localDirection.y;
            const pz  =  _localDirection.z;

            const always  =  candidates.Always;
            for (let i = 0; i < always.length; i += 6) {
                VghLantern__ProjectedEdges__EdgeExtractor__PushWorld(collected, e, always, i);
            }

            const conditional  =  candidates.Conditional;
            for (let i = 0; i < conditional.length; i += 12) {
                let thisDot   =  (px * conditional[i + 6])  + (py * conditional[i + 7])  + (pz * conditional[i + 8]);
                let otherDot  =  (px * conditional[i + 9])  + (py * conditional[i + 10]) + (pz * conditional[i + 11]);

                if (Math.abs(thisDot)  < FACING_EPSILON) thisDot   =  0;
                if (Math.abs(otherDot) < FACING_EPSILON) otherDot  =  0;

                // One face turned towards the viewer and the other away means the
                // outline of the solid breaks along this edge, so it is drawn even
                // though the two faces meet gently.
                if (Math.sign(thisDot) === Math.sign(otherDot)) continue;

                VghLantern__ProjectedEdges__EdgeExtractor__PushWorld(collected, e, conditional, i);
            }
        }

        return new Float64Array(collected);
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Transform One Candidate Edge Into Stage Space
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__EdgeExtractor__PushWorld(target, e, source, offset) {
        for (let end = 0; end < 2; end++) {
            const at  =  offset + (end * 3);
            const x   =  source[at];
            const y   =  source[at + 1];
            const z   =  source[at + 2];

            const w  =  1 / ((e[3] * x) + (e[7] * y) + (e[11] * z) + e[15]);

            target.push(
                ((e[0] * x) + (e[4] * y) + (e[8]  * z) + e[12]) * w,
                ((e[1] * x) + (e[5] * y) + (e[9]  * z) + e[13]) * w,
                ((e[2] * x) + (e[6] * y) + (e[10] * z) + e[14]) * w
            );
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Intersection Extraction
// -----------------------------------------------------------------------------

    // FUNCTION | Extract the Lines Where Solids Cut Through One Another
    // ------------------------------------------------------------
    // Computed once per lantern and reused by every view - see the note at the head
    // of this file for why that is sound. The tri-tri intersection itself is left to
    // the vendored routine: it is correct, and reimplementing robust triangle
    // intersection would be trading real risk for no certain gain.
    //
    // What IS done here is refusing to call it more often than the geometry
    // requires. Two refusals, and on a real lantern they carry most of the cost:
    //
    //   SELF INTERSECTIONS ARE A PROPERTY OF THE GEOMETRY
    //     A mesh checked against itself uses an identity transform, so the answer
    //     depends on the geometry and nothing else. Every finial of a given design
    //     shares one geometry through the component cache, so the answer is found
    //     once and placed as many times as the lantern has finials. The vendored
    //     library has this as a TODO in its own source and never got to it.
    //
    //   SEPARATED SOLIDS CANNOT INTERSECT
    //     Two meshes whose world bounding boxes miss each other have no cut line
    //     between them, and most pairs on a lantern are exactly that: a finial at
    //     one corner against a finial at the other. Six comparisons settles it
    //     where a dual tree descent would have had to start walking.
    //
    // slicer, when supplied, is awaited between pairs so a large lantern does not
    // hold the interface for the whole pass.
    //
    // 04-Dec-2026: with Performance.IntersectionsInWorkers on and the intersect
    // workers available, the pass runs in the workers (ExtractInWorkers below), and
    // any failure there other than a cancel comes straight back here to the
    // vendored pass, so the drawing never goes without its cut lines.
    export async function VghLantern__ProjectedEdges__EdgeExtractor__ExtractIntersectionEdges(meshes, slicer, report, run) {
        if (VghLantern__ProjectedEdges__EdgeExtractor__WorkerPathActive()) {
            try {
                return await VghLantern__ProjectedEdges__EdgeExtractor__ExtractInWorkers(
                    meshes, slicer, report, VghLantern__ProjectedEdges__EdgeExtractor__SelfIntersections, run
                );
            } catch (workerError) {
                if (workerError && workerError.name === 'AbortError') throw workerError;

                console.warn('[VghLantern ProjectedEdges] Cut lines in the workers failed, finding them on the main thread instead:', workerError);
                if (report) report.IntersectionFallback  =  (workerError && workerError.message) ? workerError.message : String(workerError);
            }
        }

        return VghLantern__ProjectedEdges__EdgeExtractor__ExtractOnMainThread(
            meshes, slicer, report, VghLantern__ProjectedEdges__EdgeExtractor__SelfIntersections
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether the Cut Lines Will Be Found in the Workers
    // ------------------------------------------------------------
    // The switch, read as required (JSON trumps JS: there is no default here), and
    // the pool able to run. With the switch on, IntersectShardsPerWorker is read
    // as required here too: this runs outside the fallback, so a bad setting fails
    // the render loudly instead of quietly sending every lantern to the main thread.
    export function VghLantern__ProjectedEdges__EdgeExtractor__WorkerPathActive() {
        const performanceCfg  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        const wanted          =  performanceCfg.IntersectionsInWorkers;

        if (typeof wanted !== 'boolean') {
            throw new Error('[VghLantern ProjectedEdges] Performance.IntersectionsInWorkers must be true or false in Na__ProjectedEdges__Config.json.');
        }

        if (wanted) VghLantern__ProjectedEdges__EdgeExtractor__ShardsPerWorker(performanceCfg);

        return wanted && VghLantern__ProjectedEdges__WorkerPool__IsIntersectSupported();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Shards Each Intersect Worker Is Dealt
    // ------------------------------------------------------------
    // Read as required, like the switch: a whole number of 1 or more, or a throw.
    function VghLantern__ProjectedEdges__EdgeExtractor__ShardsPerWorker(performanceCfg) {
        const shards  =  performanceCfg.IntersectShardsPerWorker;

        if (!Number.isInteger(shards) || shards < 1) {
            throw new Error('[VghLantern ProjectedEdges] Performance.IntersectShardsPerWorker must be a whole number of 1 or more in Na__ProjectedEdges__Config.json.');
        }

        return shards;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Vendored Pass, on the Main Thread
    // ------------------------------------------------------------
    // The pass as it was before the workers, line for line; only the self cache
    // became an argument, so the debug comparison can run it fresh. It is the
    // fallback, and the reference the worker path is proved against.
    //
    // selfCache is a WeakMap of geometry to its self cut lines: pass the module's
    // own (as ExtractIntersectionEdges does), or new WeakMap() for a fresh run.
    export async function VghLantern__ProjectedEdges__EdgeExtractor__ExtractOnMainThread(meshes, slicer, report, selfCache) {
        const collected  =  [];
        const boxes      =  [];

        for (let i = 0; i < meshes.length; i++) {
            boxes.push(VghLantern__ProjectedEdges__EdgeExtractor__WorldBox(meshes[i]));
        }

        let pairsTested  =  0;
        let pairsSkipped =  0;
        let selfReused   =  0;

        for (let i = 0; i < meshes.length; i++) {
            const meshA  =  meshes[i];
            const bvhA   =  VghLantern__ProjectedEdges__EdgeExtractor__BoundsTree(meshA.geometry);

            // ------------------------------------------------------
            // This mesh against itself, from the per geometry cache.
            // ------------------------------------------------------
            if (slicer) await slicer.Tick();

            const cachedSelf  =  selfCache.get(meshA.geometry);
            let   selfLocal   =  cachedSelf;

            if (selfLocal) {
                selfReused++;
            } else {
                _identity.identity();
                const found  =  generateIntersectionEdges(bvhA, bvhA, _identity, []);

                selfLocal  =  new Float64Array(found.length * 6);
                for (let k = 0; k < found.length; k++) {
                    const line  =  found[k];
                    selfLocal[k * 6]      =  line.start.x;
                    selfLocal[k * 6 + 1]  =  line.start.y;
                    selfLocal[k * 6 + 2]  =  line.start.z;
                    selfLocal[k * 6 + 3]  =  line.end.x;
                    selfLocal[k * 6 + 4]  =  line.end.y;
                    selfLocal[k * 6 + 5]  =  line.end.z;
                }

                selfCache.set(meshA.geometry, selfLocal);
                pairsTested++;
            }

            for (let s = 0; s < selfLocal.length; s += 6) {
                VghLantern__ProjectedEdges__EdgeExtractor__PushWorld(collected, meshA.matrixWorld.elements, selfLocal, s);
            }

            // ------------------------------------------------------
            // This mesh against every later one.
            // ------------------------------------------------------
            for (let j = i + 1; j < meshes.length; j++) {
                if (!VghLantern__ProjectedEdges__EdgeExtractor__BoxesOverlap(boxes[i], boxes[j])) {
                    pairsSkipped++;
                    continue;
                }

                if (slicer) await slicer.Tick();
                pairsTested++;

                const meshB  =  meshes[j];
                const bvhB   =  VghLantern__ProjectedEdges__EdgeExtractor__BoundsTree(meshB.geometry);

                _bToA.copy(meshA.matrixWorld).invert().multiply(meshB.matrixWorld);

                const found  =  generateIntersectionEdges(bvhA, bvhB, _bToA, []);
                if (found.length === 0) continue;

                const e  =  meshA.matrixWorld.elements;
                for (let k = 0; k < found.length; k++) {
                    const line  =  found[k];

                    _pair[0]  =  line.start.x;  _pair[1]  =  line.start.y;  _pair[2]  =  line.start.z;
                    _pair[3]  =  line.end.x;    _pair[4]  =  line.end.y;    _pair[5]  =  line.end.z;

                    VghLantern__ProjectedEdges__EdgeExtractor__PushWorld(collected, e, _pair, 0);
                }
            }
        }

        if (report) {
            report.PairsTested       =  pairsTested;
            report.PairsSkipped      =  pairsSkipped;
            report.SelfReused        =  selfReused;
            report.IntersectionPath  =  'main thread';
        }

        return new Float64Array(collected);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Same Pass, With the Triangle Work in the Workers
    // ------------------------------------------------------------
    // Three steps, and only the middle one leaves the main thread:
    //
    //   PLAN     Exactly the vendored walk: the same boxes, the same skip test, the
    //            same self cache, the same counters. What would have been a call
    //            into the vendored routine becomes an ITEM: two geometries and
    //            inverse(A) * B computed by the same Matrix4 calls.
    //
    //   FIND     The pool shards the items across the intersect workers, which run
    //            the intersect kernel, a port of the vendored routine that gives the
    //            same lines bit for bit, on trees they build themselves.
    //
    //   PLACE    The lines come back in item order, in each pair's A frame, and are
    //            placed exactly where and in the order the vendored pass placed its
    //            own: a mesh's self lines, then its pairs in order.
    //
    // A cancel is noticed between frames while the workers run: the slicer's Tick
    // throws once the render is abandoned, the pool is told, and the cancel goes on
    // up. Anything else that goes wrong throws to ExtractIntersectionEdges, which
    // runs the vendored pass instead.
    //
    // selfCache as for ExtractOnMainThread. It is written only once the whole pass
    // has succeeded, so a failure leaves nothing half done behind it.
    export async function VghLantern__ProjectedEdges__EdgeExtractor__ExtractInWorkers(meshes, slicer, report, selfCache, run) {
        const stageRun   =  run || {};
        const plannedAt  =  performance.now();
        const boxes      =  [];

        for (let i = 0; i < meshes.length; i++) {
            boxes.push(VghLantern__ProjectedEdges__EdgeExtractor__WorldBox(meshes[i]));
        }

        // ------------------------------------------------------
        // PLAN: the vendored walk, recording items instead of calling.
        // ------------------------------------------------------
        const geometryIds  =  new Map();
        const sources      =  [];
        const triangles    =  [];

        const idOf  =  function(geometry) {
            let id  =  geometryIds.get(geometry);
            if (id !== undefined) return id;

            id  =  sources.length;
            geometryIds.set(geometry, id);

            const source  =  VghLantern__ProjectedEdges__IntersectKernel__SourceFromGeometry(geometry, true);
            sources.push(source);
            triangles.push(Math.floor(source.VertexCount / 3));
            return id;
        };

        const itemA      =  [];
        const itemB      =  [];
        const matrices   =  [];
        const costs      =  [];
        const selfItem   =  new Map();                                        // <-- Geometry to the item finding its self lines, this pass
        const pairStart  =  new Uint32Array(meshes.length);
        const pairEnd    =  new Uint32Array(meshes.length);

        let pairsTested   =  0;
        let pairsSkipped  =  0;
        let selfReused    =  0;

        for (let i = 0; i < meshes.length; i++) {
            const meshA  =  meshes[i];
            const idA    =  idOf(meshA.geometry);

            if (selfCache.get(meshA.geometry) || selfItem.has(meshA.geometry)) {
                selfReused++;
            } else {
                _identity.identity();
                selfItem.set(meshA.geometry, itemA.length);

                itemA.push(idA);
                itemB.push(idA);
                for (let e = 0; e < 16; e++) matrices.push(_identity.elements[e]);
                costs.push(triangles[idA] * 2);
                pairsTested++;
            }

            pairStart[i]  =  itemA.length;

            for (let j = i + 1; j < meshes.length; j++) {
                if (!VghLantern__ProjectedEdges__EdgeExtractor__BoxesOverlap(boxes[i], boxes[j])) {
                    pairsSkipped++;
                    continue;
                }

                pairsTested++;

                const meshB  =  meshes[j];
                const idB    =  idOf(meshB.geometry);

                _bToA.copy(meshA.matrixWorld).invert().multiply(meshB.matrixWorld);

                itemA.push(idA);
                itemB.push(idB);
                for (let e = 0; e < 16; e++) matrices.push(_bToA.elements[e]);
                costs.push(triangles[idA] + triangles[idB]);
            }

            pairEnd[i]  =  itemA.length;
        }

        const job  =  {
            Sources  : sources,
            ItemA    : Uint32Array.from(itemA),
            ItemB    : Uint32Array.from(itemB),
            Matrices : Float64Array.from(matrices),
            Costs    : Float64Array.from(costs)
        };

        const planMs  =  performance.now() - plannedAt;

        // ------------------------------------------------------
        // FIND: in the workers, watching for a cancel between frames.
        // ------------------------------------------------------
        const performanceCfg  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        const controller      =  new AbortController();
        const foundAt         =  performance.now();

        let settled  =  false;
        let outcome  =  null;
        let failure  =  null;

        // MaxWorkers stays the ceiling for every caller without a pace; with one
        // (the staged render, v0.10.8) the pace's SearchWorkers takes over.
        const running  =  VghLantern__ProjectedEdges__WorkerPool__RunIntersect(job, {
            MaxWorkers      : performanceCfg.MaxWorkers,
            ShardsPerWorker : VghLantern__ProjectedEdges__EdgeExtractor__ShardsPerWorker(performanceCfg),
            AbortSignal     : controller.signal,
            Pace            : stageRun.Pace || null,
            OnShardDone     : (typeof stageRun.OnShardDone === 'function') ? stageRun.OnShardDone : null
        }).then(function(result) {
            settled  =  true;
            outcome  =  result;
        }, function(error) {
            settled  =  true;
            failure  =  error;
        });

        while (!settled) {
            await Promise.race([ running, VghLantern__ProjectedEdges__Scheduler__NextFrame() ]);
            if (settled || !slicer) continue;

            try {
                await slicer.Tick();                                         // <-- Throws AbortError once the render is abandoned
            } catch (tickError) {
                controller.abort();
                await running;
                throw tickError;
            }
        }

        if (failure) throw failure;

        const findMs  =  performance.now() - foundAt;

        // ------------------------------------------------------
        // The trees the vendored pass would have built on its way round,
        // for the drawing's sake (see BuildLeftBehindTrees).
        // ------------------------------------------------------
        const treesAt     =  performance.now();
        const treesBuilt  =  await VghLantern__ProjectedEdges__EdgeExtractor__BuildLeftBehindTrees(meshes, slicer);
        const treesMs     =  performance.now() - treesAt;

        // ------------------------------------------------------
        // PLACE: the vendored order, line for line.
        // ------------------------------------------------------
        const placedAt  =  performance.now();
        const lines     =  outcome.Lines;
        const counts    =  outcome.Counts;

        const offsets  =  new Float64Array(counts.length + 1);
        for (let k = 0; k < counts.length; k++) offsets[k + 1]  =  offsets[k] + (counts[k] * 6);

        const found  =  new Map();                                           // <-- Geometry to its self lines found this pass
        selfItem.forEach(function(k, geometry) {
            found.set(geometry, lines.slice(offsets[k], offsets[k + 1]));
        });

        // This pass's own answer first: another pass may have cached the same
        // geometry meanwhile, and these are the lines this pass planned to place.
        const selfLinesOf  =  function(geometry) {
            return found.get(geometry) || selfCache.get(geometry);
        };

        let total  =  0;
        for (let i = 0; i < meshes.length; i++) {
            total  +=  selfLinesOf(meshes[i].geometry).length + (offsets[pairEnd[i]] - offsets[pairStart[i]]);
        }

        const placed  =  new Float64Array(total);
        let   at      =  0;

        for (let i = 0; i < meshes.length; i++) {
            const e          =  meshes[i].matrixWorld.elements;
            const selfLocal  =  selfLinesOf(meshes[i].geometry);

            for (let s = 0; s < selfLocal.length; s += 6) {
                at  =  VghLantern__ProjectedEdges__EdgeExtractor__PlaceWorld(placed, at, e, selfLocal, s);
            }

            for (let s = offsets[pairStart[i]]; s < offsets[pairEnd[i]]; s += 6) {
                at  =  VghLantern__ProjectedEdges__EdgeExtractor__PlaceWorld(placed, at, e, lines, s);
            }
        }

        found.forEach(function(selfLocal, geometry) {
            selfCache.set(geometry, selfLocal);
        });

        const placeMs  =  performance.now() - placedAt;

        if (report) {
            report.PairsTested            =  pairsTested;
            report.PairsSkipped           =  pairsSkipped;
            report.SelfReused             =  selfReused;
            report.IntersectionPath       =  'workers';
            report.IntersectionWorkers    =  outcome.Report.Workers;
            report.IntersectionShards     =  outcome.Report.Shards;
            report.IntersectionCopyBytes  =  outcome.Report.CopyBytes;
            report.IntersectionCopyMs     =  Math.round(outcome.Report.CopyMs);
            report.IntersectionPlanMs     =  Math.round(planMs);
            report.IntersectionFindMs     =  Math.round(findMs);
            report.IntersectionPlaceMs    =  Math.round(placeMs);
            report.IntersectionBusyMs     =  Math.round(outcome.Report.WorkerMs);
            report.IntersectionLongestMs  =  Math.round(outcome.Report.LongestShardMs);
            report.IntersectionTreesMs    =  Math.round(outcome.Report.PrepareMs);
            report.IntersectionMainTrees    =  treesBuilt;
            report.IntersectionMainTreesMs  =  Math.round(treesMs);
        }

        // A line of its own, so the Pipeline's per view line keeps its wording
        if (VghLantern__ProjectedEdges__ConfigAccess__LogTimings()) {
            console.log(
                '[VghLantern ProjectedEdges] cut lines in ' + outcome.Report.Workers + ' workers' +
                ' | ' + outcome.Report.Items + ' items in ' + outcome.Report.Shards + ' shards' +
                ' | planned in ' + Math.round(planMs) + ' ms' +
                ', copied ' + (outcome.Report.CopyBytes / 1048576).toFixed(1) + ' MB in ' + Math.round(outcome.Report.CopyMs) + ' ms' +
                ', found in ' + Math.round(findMs) + ' ms' +
                ' (longest shard ' + Math.round(outcome.Report.LongestShardMs) + ' ms, trees ' + Math.round(outcome.Report.PrepareMs) + ' ms across workers)' +
                ', placed in ' + Math.round(placeMs) + ' ms' +
                ', main thread trees ' + treesBuilt + ' in ' + Math.round(treesMs) + ' ms'
            );
        }

        return placed;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Build the Trees the Vendored Pass Would Have Left Behind
    // ------------------------------------------------------------
    // The vendored pass calls BoundsTree for every mesh it walks, and building a
    // tree REORDERS the geometry's index in place. The drawing reads that index
    // after this pass (Analyse, on the first view), so a geometry left in its old
    // order draws a few segments a hair differently: under a micron, but not bit
    // for bit. Building the same trees here, at the same leaf size, leaves every
    // geometry exactly as the vendored pass would have left it.
    //
    // The prime has already built nearly all of them. In practice this is the odd
    // multi material geometry, which the prime leaves to the library (and the
    // library reorders only within each draw group). The workers copied their
    // sources during the plan, before any of this. Returns the count built.
    async function VghLantern__ProjectedEdges__EdgeExtractor__BuildLeftBehindTrees(meshes, slicer) {
        let built  =  0;

        for (let i = 0; i < meshes.length; i++) {
            if (meshes[i].geometry.boundsTree) continue;
            if (slicer) await slicer.Tick();                                  // <-- Throws AbortError once the render is abandoned

            VghLantern__ProjectedEdges__EdgeExtractor__BoundsTree(meshes[i].geometry);
            built++;
        }

        return built;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Place One Line Into a Typed Buffer, as PushWorld Does
    // ------------------------------------------------------------
    // PushWorld's arithmetic, character for character, written into a buffer
    // sized in advance rather than pushed onto an array. Returns the next free
    // slot. The two must stay the same expression: the worker path is proved bit
    // for bit against the vendored one, and the placement is part of that.
    function VghLantern__ProjectedEdges__EdgeExtractor__PlaceWorld(target, at, e, source, offset) {
        let out  =  at;

        for (let end = 0; end < 2; end++) {
            const from  =  offset + (end * 3);
            const x     =  source[from];
            const y     =  source[from + 1];
            const z     =  source[from + 2];

            const w  =  1 / ((e[3] * x) + (e[7] * y) + (e[11] * z) + e[15]);

            target[out]      =  ((e[0] * x) + (e[4] * y) + (e[8]  * z) + e[12]) * w;
            target[out + 1]  =  ((e[1] * x) + (e[5] * y) + (e[9]  * z) + e[13]) * w;
            target[out + 2]  =  ((e[2] * x) + (e[6] * y) + (e[10] * z) + e[14]) * w;
            out  +=  3;
        }

        return out;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | A Mesh's Bounding Box in Stage Space
    // ------------------------------------------------------------
    // Taken from the geometry's own box put through the mesh's transform, which for
    // a rotated part gives a box slightly larger than the part needs. That is the
    // safe direction to be wrong in: an over-large box costs a pair test that finds
    // nothing, where an under-large one would lose a real cut line.
    function VghLantern__ProjectedEdges__EdgeExtractor__WorldBox(mesh) {
        const geometry  =  mesh.geometry;
        if (!geometry.boundingBox) geometry.computeBoundingBox();

        return new THREE.Box3().copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Whether Two Stage Space Boxes Touch At All
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__EdgeExtractor__BoxesOverlap(a, b) {
        return !(a.max.x < b.min.x || a.min.x > b.max.x ||
                 a.max.y < b.min.y || a.min.y > b.max.y ||
                 a.max.z < b.min.z || a.min.z > b.max.z);
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | The Bounds Tree a Geometry Already Has, or a New One
    // ------------------------------------------------------------
    // ModelStage primes these for the whole stage before anything asks. The fallback
    // matters only for a geometry that arrived by some other route, and it matches
    // the leaf size the vendored intersection pass would have chosen for itself.
    function VghLantern__ProjectedEdges__EdgeExtractor__BoundsTree(geometry) {
        if (geometry.boundsTree) return geometry.boundsTree;

        geometry.boundsTree  =  new MeshBVH(geometry, { maxLeafSize : 1 });
        return geometry.boundsTree;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | View Placement
// -----------------------------------------------------------------------------

    // FUNCTION | Turn Stage Space Edges to Face One View
    // ------------------------------------------------------------
    // Three things happen in one sweep, because each is a couple of instructions and
    // the array is long:
    //
    //   PERMUTE     Move the three components about to face the view. Exact.
    //
    //   LIFT        Nudge every edge a hair towards the viewer. Without this an
    //               edge lying exactly in the surface it belongs to is judged to be
    //               occluded by that surface and the model comes out blank. The
    //               vendored library applies the same lift for the same reason.
    //
    //   DROP        Discard edges that point straight at the viewer. They project
    //               to a point, so there is nothing to draw and the clip pass would
    //               divide by their zero length.
    export function VghLantern__ProjectedEdges__EdgeExtractor__ToViewSpace(stageEdges, axisMap, yOffset) {
        const s0  =  axisMap.Source[0], g0  =  axisMap.Sign[0];
        const s1  =  axisMap.Source[1], g1  =  axisMap.Sign[1];
        const s2  =  axisMap.Source[2], g2  =  axisMap.Sign[2];

        const sourceCount  =  Math.floor(stageEdges.length / 6);
        const verts        =  new Float64Array(sourceCount * 6);
        const lift         =  (typeof yOffset === 'number') ? yOffset : 0;

        let kept  =  0;

        for (let i = 0; i < sourceCount; i++) {
            const at  =  i * 6;

            const x0  =  g0 * stageEdges[at     + s0];
            const y0  =  g1 * stageEdges[at     + s1] + lift;
            const z0  =  g2 * stageEdges[at     + s2];
            const x1  =  g0 * stageEdges[at + 3 + s0];
            const y1  =  g1 * stageEdges[at + 3 + s1] + lift;
            const z1  =  g2 * stageEdges[at + 3 + s2];

            const dx  =  x1 - x0;
            const dy  =  y1 - y0;
            const dz  =  z1 - z0;

            const lengthSq  =  (dx * dx) + (dy * dy) + (dz * dz);
            if (!(lengthSq > 0)) continue;

            // Vertical in view space means the whole edge lands on one point.
            const vertical  =  Math.abs(dy) / Math.sqrt(lengthSq);
            if (vertical >= 1 - DEGENERATE_EPSILON) continue;

            const out  =  kept * 6;
            verts[out]      =  x0;
            verts[out + 1]  =  y0;
            verts[out + 2]  =  z0;
            verts[out + 3]  =  x1;
            verts[out + 4]  =  y1;
            verts[out + 5]  =  z1;
            kept++;
        }

        return {
            Count : kept,
            Verts : verts.slice(0, kept * 6)
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
