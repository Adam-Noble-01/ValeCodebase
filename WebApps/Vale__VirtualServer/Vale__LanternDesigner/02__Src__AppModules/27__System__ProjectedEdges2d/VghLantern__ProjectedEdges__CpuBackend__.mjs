/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | CPU BACKEND
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__CpuBackend__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - CpuBackend
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Drive the whole projection through this module's own kernel
   CREATED    : 07-Aug-2026

   DESCRIPTION:
   - The default backend, and the only one guaranteed to be available. It runs on
     every browser, needs no GPU features, and produces the linework the drawing is
     judged against.
   - Nothing here does geometry. It decides the ORDER of the work, what is worth
     keeping between views, and what can be handed to a worker.

   ---------------------------------------------------------------------------

   THE SPLIT THAT MAKES THREE VIEWS CHEAPER THAN ONE AND A HALF

   Work divides cleanly into what belongs to a LANTERN and what belongs to a VIEW,
   and the expensive half turns out to be the first:

       PER LANTERN, done once, cached with the staged model
         Reading every mesh and transforming every vertex to stage space
         Analysing every geometry for hard and candidate silhouette edges
         Finding every line where two solids cut through one another

       PER VIEW, done three times
         Permuting the triangles to face the view, and culling the back faces
         Building the tree over what survives
         Deciding which candidate silhouettes the view actually breaks
         Clipping

   The vendored library had no way to make that split: its entry point takes a scene
   and returns finished linework, so every view repeated all of it. Recovering the
   intersection pass alone takes about thirteen percent off the second and third
   views, and it is a bigger share of a re-render, where the staged model is already
   in hand and nothing else needs doing at all.

   ---------------------------------------------------------------------------

   ---------------------------------------------------------------------------

   WHY STAGE 2 FOLLOWED BY STAGE 3 IS TODAY'S DRAWING, BIT FOR BIT (v0.10.8)

   The staged render draws a view twice over: first its own edges without the cut
   lines (ProjectView with WithoutCutLines), then the cut lines alone against the
   very same occluders (ProjectCutLines). Joined, they are what one ProjectView
   with the cut lines gives, because every step between the edges and the
   segments works on one edge at a time:

       ToViewSpace   permutes, lifts and drops each edge on its own, in order
       the clip      answers each edge from the occluders alone (WorkerPool's
                     header: no edge consults another)

   So the stage edges' segments followed by the cut lines' segments are today's
   array in today's order when the clip runs inline, and the same bits in another
   order when it runs in the pool, exactly as the pool's own output always is.
   The occluders are kept from stage 2 (KeepOccluders) so stage 3 does not build
   them again; they come from the sampled model, which the cut line search never
   touches.

   ---------------------------------------------------------------------------

   PUBLIC API:
       PrepareSample(stage, onPhase)                    -> prepared
       PrepareIntersections(prepared, slicer, onPhase, run) -> Promise<prepared>
       ProjectView(prepared, basis, options, run)       -> Promise<{ Segments, Phases, ..., Soup }>
       ProjectCutLines(prepared, soup, basis, options, run) -> Promise<{ Segments, Phases, EdgeCount }>
       OccluderBytes(soup)                              -> bytes a kept soup holds

       run for ProjectView: { AbortSignal, OnPhase, MaxWorkers, Slicer,
       WithoutCutLines, KeepOccluders }, every field optional. ProjectCutLines
       takes the same, less the last two.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
       04-Dec-2026 - Version 0.10.8
       - The staged render: ProjectView can leave the cut lines out and hand back
         its occluders; ProjectCutLines clips the cut lines alone against them.
         run.MaxWorkers and run.Slicer carry the stage's worker ceiling and pace
         to the clip. PrepareIntersections passes an optional run (the pace and a
         pair counter) to the cut line search. Without these fields every call
         behaves as before.

   ============================================================================= */

import { VghLantern__ProjectedEdges__StageSampler__Sample } from './VghLantern__ProjectedEdges__StageSampler__.mjs';

import {
    VghLantern__ProjectedEdges__SoupBuilder__AxisMapFromBasis,
    VghLantern__ProjectedEdges__SoupBuilder__BuildViewSoup,
    VghLantern__ProjectedEdges__SoupBuilder__Buffers
} from './VghLantern__ProjectedEdges__SoupBuilder__.mjs';

import {
    VghLantern__ProjectedEdges__EdgeExtractor__ExtractStageEdges,
    VghLantern__ProjectedEdges__EdgeExtractor__ExtractIntersectionEdges,
    VghLantern__ProjectedEdges__EdgeExtractor__ToViewSpace
} from './VghLantern__ProjectedEdges__EdgeExtractor__.mjs';

import { VghLantern__ProjectedEdges__WorkerPool__Run } from './VghLantern__ProjectedEdges__WorkerPool__.mjs';

// =============================================================================
// REGION | Projected Edges CPU Backend Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Phase Names
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Phase Labels Shown on the Progress Overlay
    // ------------------------------------------------------------
    // Written as sentence fragments because the overlay lowercases them and reads
    // them after the view name: "Front elevation - clipping edges".
    const PHASE_SAMPLING      =  'Reading the model';
    const PHASE_INTERSECTING  =  'Finding solid intersections';
    const PHASE_OCCLUDERS     =  'Sorting occluders';
    const PHASE_EDGES         =  'Finding edges';
    const PHASE_CLIPPING      =  'Clipping edges';
    const PHASE_CUT_CLIPPING  =  'Clipping cut lines';                        // <-- Stage 3 of the staged render (v0.10.8)
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Per Lantern Preparation
// -----------------------------------------------------------------------------

    // FUNCTION | Read the Model, and Nothing Else
    // ------------------------------------------------------------
    // Split away from the intersection pass on purpose, and the ordering it buys is
    // the whole reason the drawing can respond to an edit in a fraction of a second.
    //
    // Everything the provisional PICTURE of a view needs is here: the vertices, the
    // materials, the meshes. Everything the finished LINEWORK additionally needs -
    // the cut lines between solids, which cost the better part of a second - is in
    // the function below. So a change to the lantern can put a truthful picture on
    // screen while the expensive half is still running, instead of after it.
    //
    // This is deliberately fast enough to run on every edit: a few tens of
    // milliseconds on a full lantern.
    export function VghLantern__ProjectedEdges__CpuBackend__PrepareSample(stage, onPhase) {
        if (typeof onPhase === 'function') onPhase(PHASE_SAMPLING);

        const sampledAt  =  performance.now();
        const sampled    =  VghLantern__ProjectedEdges__StageSampler__Sample(stage);

        return {
            Sampled           : sampled,
            IntersectionEdges : new Float64Array(0),
            HasIntersections  : false,
            TriangleCount     : sampled.Count,
            Report            : {
                SampleMs : Math.round(performance.now() - sampledAt),
                IntersectionMs : 0, IntersectionCount : 0,
                PairsTested : 0, PairsSkipped : 0, SelfReused : 0
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Find the Cut Lines, and Add Them to Prepared Data
    // ------------------------------------------------------------
    // The expensive half, run only when the exact linework is actually wanted.
    // Mutates what PrepareSample produced rather than rebuilding it, so asking for
    // the picture first and the linework afterwards costs no more than asking for
    // the linework alone.
    //
    // run is optional ({ Pace, OnShardDone }, v0.10.8) and goes to the cut line
    // search untouched; see EdgeExtractor.
    export async function VghLantern__ProjectedEdges__CpuBackend__PrepareIntersections(prepared, slicer, onPhase, run) {
        if (prepared.HasIntersections) return prepared;

        if (typeof onPhase === 'function') onPhase(PHASE_INTERSECTING);

        const intersectedAt  =  performance.now();

        prepared.IntersectionEdges  =  await VghLantern__ProjectedEdges__EdgeExtractor__ExtractIntersectionEdges(
            prepared.Sampled.Meshes, slicer, prepared.Report, run
        );

        prepared.Report.IntersectionMs     =  Math.round(performance.now() - intersectedAt);
        prepared.Report.IntersectionCount  =  Math.floor(prepared.IntersectionEdges.length / 6);
        prepared.HasIntersections          =  true;

        return prepared;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Per View Projection
// -----------------------------------------------------------------------------

    // FUNCTION | Project One View From Prepared Lantern Data
    // ------------------------------------------------------------
    // run carries the AbortSignal, the phase callback, worker settings and the
    // scale. The returned segments are already in drawing millimetres and already
    // filtered to the minimum drawable length, so the caller paints them directly.
    //
    // For the staged render (v0.10.8), run may also carry:
    //   WithoutCutLines   leave the cut lines out, even when they are prepared:
    //                     stage 3 adds them, and adding them here too would draw
    //                     every one twice
    //   KeepOccluders     hand the occluders back as Soup, for stage 3
    //   MaxWorkers        the clip pool's ceiling for this view
    //   Slicer            the pace's slicer, for the main thread clip
    export async function VghLantern__ProjectedEdges__CpuBackend__ProjectView(prepared, basis, options, run) {
        const settings  =  run || {};
        const phases    =  [];

        const mark  =  function(name, startedAt) {
            phases.push({ Phase : name, Ms : Math.round(performance.now() - startedAt) });
        };

        const announce  =  function(name) {
            if (typeof settings.OnPhase === 'function') settings.OnPhase(name);
        };

        const axisMap  =  VghLantern__ProjectedEdges__SoupBuilder__AxisMapFromBasis(basis);

        // ------------------------------------------------------
        // Occluders. The permutation is exact, the cull is the corrected
        // one, and the tree is built over what survives rather than over
        // everything that was staged.
        // ------------------------------------------------------
        announce(PHASE_OCCLUDERS);
        let startedAt  =  performance.now();

        const soup  =  VghLantern__ProjectedEdges__SoupBuilder__BuildViewSoup(
            prepared.Sampled, axisMap, { MaxLeafSize : options.BvhMaxLeafSize }
        );
        mark(PHASE_OCCLUDERS, startedAt);

        if (settings.AbortSignal && settings.AbortSignal.aborted) {
            throw new DOMException('Projection aborted', 'AbortError');
        }

        // ------------------------------------------------------
        // Edges. The silhouette depends on where the viewer stands, so the
        // stage space direction that becomes "up" in this view is handed to
        // the extractor. The intersection lines were found once per lantern
        // and only need placing.
        // ------------------------------------------------------
        announce(PHASE_EDGES);
        startedAt  =  performance.now();

        const upAxis  =  axisMap.Source[1];
        const upSign  =  axisMap.Sign[1];

        const stageEdges  =  VghLantern__ProjectedEdges__EdgeExtractor__ExtractStageEdges(
            prepared.Sampled.Meshes, upAxis, upSign, options.AngleThresholdDegrees
        );

        const combined  =  (settings.WithoutCutLines === true)
            ? stageEdges
            : VghLantern__ProjectedEdges__CpuBackend__Concat(stageEdges, prepared.IntersectionEdges);

        const edges  =  VghLantern__ProjectedEdges__EdgeExtractor__ToViewSpace(
            combined, axisMap, options.EdgeLiftWorldUnits
        );
        mark(PHASE_EDGES, startedAt);

        if (settings.AbortSignal && settings.AbortSignal.aborted) {
            throw new DOMException('Projection aborted', 'AbortError');
        }

        // ------------------------------------------------------
        // Clipping. Everything above exists to make this call small.
        // ------------------------------------------------------
        announce(PHASE_CLIPPING);
        startedAt  =  performance.now();

        const segments  =  await VghLantern__ProjectedEdges__CpuBackend__Clip(soup, edges, options, settings);
        mark(PHASE_CLIPPING, startedAt);

        return {
            Segments      : segments,
            Phases        : phases,
            EdgeCount     : edges.Count,
            OccluderCount : soup.TriCount,
            StagedCount   : soup.SourceCount,
            Soup          : (settings.KeepOccluders === true) ? soup : null
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Clip Only the Cut Lines, Against Occluders Kept From Stage 2
    // ------------------------------------------------------------
    // Stage 3 of the staged render (v0.10.8). The cut lines go through the same
    // ToViewSpace and the same clip as ProjectView would have put them through,
    // against the same soup, so their segments are the ones the single pass gives
    // for them (see the header). prepared must already hold the cut lines.
    export async function VghLantern__ProjectedEdges__CpuBackend__ProjectCutLines(prepared, soup, basis, options, run) {
        const settings  =  run || {};
        const phases    =  [];

        if (typeof settings.OnPhase === 'function') settings.OnPhase(PHASE_CUT_CLIPPING);
        const startedAt  =  performance.now();

        const cutLines  =  prepared.IntersectionEdges;
        if (!cutLines || cutLines.length === 0 || !soup) {
            return { Segments : new Float32Array(0), Phases : phases, EdgeCount : 0 };
        }

        const axisMap  =  VghLantern__ProjectedEdges__SoupBuilder__AxisMapFromBasis(basis);
        const edges    =  VghLantern__ProjectedEdges__EdgeExtractor__ToViewSpace(
            cutLines, axisMap, options.EdgeLiftWorldUnits
        );

        if (settings.AbortSignal && settings.AbortSignal.aborted) {
            throw new DOMException('Projection aborted', 'AbortError');
        }

        const segments  =  await VghLantern__ProjectedEdges__CpuBackend__Clip(soup, edges, options, settings);
        phases.push({ Phase : PHASE_CUT_CLIPPING, Ms : Math.round(performance.now() - startedAt) });

        return {
            Segments  : segments,
            Phases    : phases,
            EdgeCount : edges.Count
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Bytes a Kept Soup Holds
    // ------------------------------------------------------------
    // For the log: the staged render keeps one soup per view from stage 2 until
    // that view's cut lines are clipped, so three can be alive at once.
    export function VghLantern__ProjectedEdges__CpuBackend__OccluderBytes(soup) {
        if (!soup) return 0;

        const buffers  =  VghLantern__ProjectedEdges__SoupBuilder__Buffers(soup);
        let   bytes    =  0;
        for (let i = 0; i < buffers.length; i++) bytes  +=  buffers[i].byteLength;
        return bytes;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | The Clip Call Both Passes Share
    // ------------------------------------------------------------
    // One place for the options and the worker settings, so stage 2 and stage 3
    // can never clip under different rules. The ceiling and the slicer come from
    // the run when the staged render gives them, else from the options as before.
    function VghLantern__ProjectedEdges__CpuBackend__Clip(soup, edges, options, settings) {
        return VghLantern__ProjectedEdges__WorkerPool__Run(
            soup,
            edges,
            {
                ScaleDivisor            : options.ScaleDivisor,
                MinimumSegmentLengthMm  : options.MinimumSegmentLengthMm,
                IncludeHiddenEdges      : false
            },
            {
                MaxWorkers              : (typeof settings.MaxWorkers === 'number') ? settings.MaxWorkers : options.MaxWorkers,
                MinimumEdgesForWorkers  : options.MinimumEdgesForWorkers,
                YieldEveryMs            : options.YieldEveryMs,
                AbortSignal             : settings.AbortSignal,
                Slicer                  : settings.Slicer || null
            }
        );
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | Join Two Stage Space Edge Buffers
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__CpuBackend__Concat(first, second) {
        if (!second || second.length === 0) return first;
        if (!first  || first.length  === 0) return second;

        const joined  =  new Float64Array(first.length + second.length);
        joined.set(first, 0);
        joined.set(second, first.length);

        return joined;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
