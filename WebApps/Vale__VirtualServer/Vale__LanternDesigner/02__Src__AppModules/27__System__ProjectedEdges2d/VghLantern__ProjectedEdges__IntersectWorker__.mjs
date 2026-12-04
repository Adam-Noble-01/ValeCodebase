/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | INTERSECT WORKER
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__IntersectWorker__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - IntersectWorker
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Find the cut lines for a shard of mesh pairs, off the main thread
   CREATED    : 04-Dec-2026

   DESCRIPTION:
   - The worker entry point for the cut line pass (EdgeExtractor's intersection
     edges). It is handed the geometries it needs, builds each one's tree once,
     and answers shards of pairs with the lines where they cut through one
     another, in the frame of each pair's first mesh.
   - Deliberately thin, like the clip worker beside it. Everything it knows how to
     do lives in the intersect kernel, which is a line for line port of the
     vendored pass; the main thread plans the pairs and places the lines.

   ---------------------------------------------------------------------------

   WHAT IT IMPORTS, AND WHY THAT LIST MUST STAY THIS SHORT

   Two modules by relative path: the intersect kernel and the flat BVH. Neither
   imports anything at all. Import maps are scoped to the document, so a module
   worker cannot resolve the bare 'three' and 'three-mesh-bvh' the vendored pass
   uses; anything here that reached three.js would stop this worker loading on
   every browser, and the pass would quietly fall back to the main thread.

   ---------------------------------------------------------------------------

   PROTOCOL

   One message in per shard, one out. The first shard a worker gets in a run
   carries the geometries it needs; a later shard carries only those it has not
   been sent yet, so each geometry crosses to each worker at most once per
   staged model.

       IN   { Type : 'Shard', Generation, JobId, Geometries : [ { Id, Source } ],
              ItemA : Uint32Array, ItemB : Uint32Array, Matrices : Float64Array }
       OUT  { Type : 'Done', Generation, JobId, Lines, Counts, Ms, PrepareMs }
       OUT  { Type : 'Failed', Generation, JobId, Message }

       IN   { Type : 'Release' }                       forget every geometry

   An item is two geometry ids and the 16 numbers of inverse(A) * B, as
   Matrix4.elements holds them. A geometry against itself is the same id twice
   and the identity. Lines are six doubles each, start then end, in A's frame;
   Counts says how many belong to each item, in item order, so the main thread
   can place them exactly where the vendored pass placed its own.

   Generation is the pool's run counter. A shard from a run this worker has
   already moved past is answered empty, so the pool's bookkeeping stays one
   reply per request, and a new generation drops the previous run's trees.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.7 - Created (Build 2 of the progressive renderer:
                 the cut lines in the workers).

   ============================================================================= */

import {
    VghLantern__ProjectedEdges__IntersectKernel__PrepareGeometry,
    VghLantern__ProjectedEdges__IntersectKernel__CreateSink,
    VghLantern__ProjectedEdges__IntersectKernel__Intersect
} from './VghLantern__ProjectedEdges__IntersectKernel__.mjs';

import { VghLantern__ProjectedEdges__FlatBvh__BuildCentreSplit } from './VghLantern__ProjectedEdges__FlatBvh__.mjs';

// =============================================================================
// REGION | Projected Edges Intersect Worker
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Worker State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Sizing the Output
    // ------------------------------------------------------------
    const MATRIX_STRIDE        =  16;
    const LINE_STRIDE          =  6;
    const INITIAL_SINK_LINES   =  4096;                                      // <-- Grown by the kernel as needed
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Run This Worker Is Serving
    // ------------------------------------------------------------
    // Sources as they arrived, and the prepared form (positions, index and trees)
    // built from each the first time an item needs it. Both are dropped when a new
    // generation arrives or the pool says Release, so trees never outlive the
    // staged model they were built for.
    let VghLantern__ProjectedEdges__IntersectWorker__Generation  =  -1;
    let VghLantern__ProjectedEdges__IntersectWorker__Sources     =  new Map();
    let VghLantern__ProjectedEdges__IntersectWorker__Prepared    =  new Map();
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Geometry Handling
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Forget Everything From the Previous Run
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__IntersectWorker__Reset(generation) {
        VghLantern__ProjectedEdges__IntersectWorker__Generation  =  generation;
        VghLantern__ProjectedEdges__IntersectWorker__Sources     =  new Map();
        VghLantern__ProjectedEdges__IntersectWorker__Prepared    =  new Map();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | A Geometry's Prepared Form, Built on First Use
    // ------------------------------------------------------------
    // The tree is the same tree three-mesh-bvh would build (see the kernel's
    // header), so building it here rather than on the main thread changes nothing
    // the pass finds. That is what lets the main thread skip building it at all.
    function VghLantern__ProjectedEdges__IntersectWorker__Geometry(id) {
        const prepared  =  VghLantern__ProjectedEdges__IntersectWorker__Prepared.get(id);
        if (prepared) return prepared;

        const source  =  VghLantern__ProjectedEdges__IntersectWorker__Sources.get(id);
        if (!source) {
            throw new Error('IntersectWorker: geometry ' + id + ' was never sent to this worker.');
        }

        const built  =  VghLantern__ProjectedEdges__IntersectKernel__PrepareGeometry(
            source, VghLantern__ProjectedEdges__FlatBvh__BuildCentreSplit
        );
        VghLantern__ProjectedEdges__IntersectWorker__Prepared.set(id, built);
        return built;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Shard Work
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Run Every Item of One Shard, In Order
    // ------------------------------------------------------------
    // Returns the lines of the whole shard in one buffer and how many belong to
    // each item. Tree builds are timed apart from the descent, so a slow shard can
    // be read for which of the two it was.
    function VghLantern__ProjectedEdges__IntersectWorker__RunShard(message) {
        const itemA     =  message.ItemA;
        const itemB     =  message.ItemB;
        const matrices  =  message.Matrices;
        const count     =  itemA.length;

        const counts    =  new Uint32Array(count);
        const sink      =  VghLantern__ProjectedEdges__IntersectKernel__CreateSink(INITIAL_SINK_LINES);
        const matrix    =  new Float64Array(MATRIX_STRIDE);

        let prepareMs  =  0;

        for (let k = 0; k < count; k++) {
            const preparedAt  =  performance.now();
            const geometryA   =  VghLantern__ProjectedEdges__IntersectWorker__Geometry(itemA[k]);
            const geometryB   =  (itemB[k] === itemA[k])
                ? geometryA
                : VghLantern__ProjectedEdges__IntersectWorker__Geometry(itemB[k]);
            prepareMs  +=  performance.now() - preparedAt;

            for (let e = 0; e < MATRIX_STRIDE; e++) matrix[e]  =  matrices[(k * MATRIX_STRIDE) + e];

            counts[k]  =  VghLantern__ProjectedEdges__IntersectKernel__Intersect(geometryA, geometryB, matrix, sink);
        }

        return {
            Lines     : sink.Lines.slice(0, sink.Count * LINE_STRIDE),            // <-- Exactly the lines found, so the transfer carries no slack
            Counts    : counts,
            PrepareMs : prepareMs
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Message Handling
// -----------------------------------------------------------------------------

    // FUNCTION | Answer One Message From the Pool
    // ------------------------------------------------------------
    self.onmessage  =  function(event) {
        const message  =  event.data;
        if (!message) return;

        if (message.Type === 'Release') {
            VghLantern__ProjectedEdges__IntersectWorker__Reset(-1);
            return;
        }

        if (message.Type !== 'Shard') return;

        // A shard from a run already left behind. Answered, empty, so every
        // request the pool made still gets exactly one reply.
        if (message.Generation < VghLantern__ProjectedEdges__IntersectWorker__Generation) {
            const spentLines   =  new Float64Array(0);
            const spentCounts  =  new Uint32Array(0);
            self.postMessage(
                {
                    Type       : 'Done',
                    Generation : message.Generation,
                    JobId      : message.JobId,
                    Lines      : spentLines,
                    Counts     : spentCounts,
                    Ms         : 0,
                    PrepareMs  : 0
                },
                [ spentLines.buffer, spentCounts.buffer ]
            );
            return;
        }

        if (message.Generation !== VghLantern__ProjectedEdges__IntersectWorker__Generation) {
            VghLantern__ProjectedEdges__IntersectWorker__Reset(message.Generation);
        }

        try {
            const startedAt   =  performance.now();
            const geometries  =  message.Geometries || [];

            for (let g = 0; g < geometries.length; g++) {
                VghLantern__ProjectedEdges__IntersectWorker__Sources.set(geometries[g].Id, geometries[g].Source);
            }

            const result  =  VghLantern__ProjectedEdges__IntersectWorker__RunShard(message);

            self.postMessage(
                {
                    Type       : 'Done',
                    Generation : message.Generation,
                    JobId      : message.JobId,
                    Lines      : result.Lines,
                    Counts     : result.Counts,
                    Ms         : performance.now() - startedAt,
                    PrepareMs  : result.PrepareMs
                },
                [ result.Lines.buffer, result.Counts.buffer ]                  // <-- Handed over rather than copied; this worker will not touch them again
            );
        } catch (shardError) {
            self.postMessage({
                Type       : 'Failed',
                Generation : message.Generation,
                JobId      : message.JobId,
                Message    : (shardError && shardError.message) ? shardError.message : String(shardError)
            });
        }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
