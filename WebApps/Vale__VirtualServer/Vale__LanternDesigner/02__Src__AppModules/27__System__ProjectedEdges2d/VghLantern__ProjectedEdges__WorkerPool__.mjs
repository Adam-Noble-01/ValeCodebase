/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | WORKER POOL
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__WorkerPool__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - WorkerPool
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Spread the clip pass across every core the machine will lend us
   CREATED    : 07-Aug-2026

   DESCRIPTION:
   - Owns a small pool of clip workers, keeps them alive between renders, and hands
     out slices of the edge list until a view is finished.
   - Falls back to running the identical kernel on the main thread whenever workers
     cannot be created, so nothing here is load bearing for correctness.

   ---------------------------------------------------------------------------

   WHY SLICING BY EDGE IS EXACT AND NOT AN APPROXIMATION

   The clip pass asks one question per edge: which parts of it does something pass
   over. Answering it reads the occluders, which never change, and writes only that
   edge's own answer. No edge consults another, and the covered ranges are merged as
   a union, which does not care what order they arrived in.

   So an edge computed in a worker gets the same answer it would have got on the
   main thread, and the union of the slices is the whole. This is not a tolerance to
   be checked, it is a property of the algorithm - but the DiffHarness checks it
   anyway, because a claim like that is exactly the kind that quietly stops being
   true.

   ---------------------------------------------------------------------------

   HOW THE WORK IS HANDED OUT

   The occluders go out ONCE per view, to every worker. The slices that follow are
   four numbers each, so the pool can cut the edge list far finer than the number of
   workers and hand out the next slice whenever one falls idle.

   That matters more here than the usual load balancing argument. Edges are grouped
   by the mesh they came from, and meshes are wildly uneven: a slice covering the
   roof panels saturates almost immediately through the coverage early out, while a
   slice covering the glazing bars grinds through every occluder above it. Cutting
   into equal counts and dealing them out one at a time turns that into a queue
   rather than a straggler.

   ---------------------------------------------------------------------------

   THE SECOND JOB: THE CUT LINES (04-Dec-2026)

   The cut line pass (EdgeExtractor's intersection edges) runs on its own set of
   workers, the intersect workers, kept apart from the clip workers so a failure
   of one never switches the other off. The main thread plans the work as the
   vendored pass would walk it: each geometry against itself once, then each pair
   of meshes whose boxes meet, in order. Each of those is an ITEM.

   The items are cut into contiguous shards of roughly equal estimated cost,
   Performance.IntersectShardsPerWorker per worker (32; an item's real cost is
   lumpy and cannot be read from its triangles, see The Intersect Job below),
   and dealt out as the clip's slices are: the next shard to whichever worker
   falls idle, the heaviest first. A shard carries the
   geometries its items touch that its worker has not been sent yet, so each
   geometry crosses to each worker at most once per staged model, and a worker
   only ever holds what its own shards need. Each worker builds its own trees.

   Results come back in completion order and are stitched back into item order,
   because unlike the clip's segments the cut lines are placed in order: the
   placement must be the vendored pass's, line for line. The bytes copied to the
   workers, and the main thread's time spent copying them, are measured.

   One run at a time: a run waits for the one before it to settle, so two runs
   can never share a worker's geometry table.

   ---------------------------------------------------------------------------

   PUBLIC API:
       IsSupported()                                        -> boolean
       Run(soup, edges, options, settings)                  -> Promise<Float32Array>
       Dispose()                                            release the workers

       IsIntersectSupported()                               -> boolean
       RunIntersect(job, settings)                          -> Promise<{ Lines, Counts, Report }>
       DisposeIntersect()                                   release the intersect workers

       job is { Sources, ItemA, ItemB, Matrices, Costs }: Sources the geometry
       sources by id (IntersectKernel__SourceFromGeometry), then per item the two
       geometry ids (Uint32Array), the 16 numbers of inverse(A) * B (Float64Array)
       and an estimated cost (Float64Array). Lines comes back in item order, six
       doubles each in each item's A frame, and Counts says how many per item.
       settings is { MaxWorkers, ShardsPerWorker, AbortSignal, OnShardDone, Pace };
       ShardsPerWorker (Performance.IntersectShardsPerWorker) is required.
       OnShardDone(itemsDone, itemsTotal) is optional, called at the start and as
       each shard comes back. Pace is optional (IdleWatch's pace object): its
       SearchWorkers is the ceiling, read when the run starts and again whenever
       the render is promoted, so a search under way takes extra workers at once.

       Run's settings may also carry Slicer, a { Tick() } that replaces the one the
       main thread fallback would make, so the staged render's pace and abort reach
       the inline clip.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.7 - Second job type: the cut lines on their own
                 intersect workers (IsIntersectSupported, RunIntersect,
                 DisposeIntersect), cut into settings.ShardsPerWorker shards a
                 worker (Performance.IntersectShardsPerWorker, 32 after
                 measuring item costs; required, no default here). The clip job
                 is unchanged.
   04-Dec-2026 - Version 0.10.8 - For the staged render: Run takes an optional
                 settings.Slicer for its main thread path. RunIntersect takes an
                 optional OnShardDone callback (the cut line search's progress)
                 and an optional Pace, whose SearchWorkers it follows: a promoted
                 search adds workers mid-run, and they take the next shards in the
                 queue. The shards are cut once, at the start, so the lines and
                 their order do not depend on how many workers took part.

   ============================================================================= */

import { VghLantern__ProjectedEdges__ClipKernel__Clip }        from './VghLantern__ProjectedEdges__ClipKernel__.mjs';
import { VghLantern__ProjectedEdges__Scheduler__CreateSlicer } from './VghLantern__ProjectedEdges__Scheduler__.mjs';

// =============================================================================
// REGION | Projected Edges Worker Pool Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Pool Sizing
    // ------------------------------------------------------------
    // One core is left alone. The main thread still has a progress overlay to turn,
    // a viewport to paint and, on the parallel view path, two other views to
    // marshal - taking every core makes the whole application feel worse while
    // saving a fraction of one worker's time.
    const RESERVED_CORES        =  1;
    const DEFAULT_MAX_WORKERS   =  8;
    const SHARDS_PER_WORKER     =  4;                                         // <-- Oversubscription, so an unlucky slice cannot strand a core
    const MINIMUM_SHARD_EDGES   =  256;                                       // <-- Below this the messaging costs more than the work saved
    // ------------------------------------------------------------


    // MODULE CONSTANTS | When the Pool Is Not Worth Waking
    // ------------------------------------------------------------
    // Every worker needs its OWN readable copy of the occluders, so a fan out costs
    // one structured clone of several megabytes per worker before any clipping
    // starts. On a large lantern that is easily repaid. On a small one, or on a view
    // where the coverage early out does most of the work anyway, it is not: the
    // copying can cost more than the clipping it was meant to divide.
    //
    // So below this many edges the kernel simply runs here. Same code, same answer,
    // no copies.
    const MINIMUM_EDGES_FOR_POOL  =  8000;
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Live Pool
    // ------------------------------------------------------------
    let   VghLantern__ProjectedEdges__WorkerPool__Workers     =  [];
    let   VghLantern__ProjectedEdges__WorkerPool__Generation  =  0;
    let   VghLantern__ProjectedEdges__WorkerPool__Disabled    =  false;       // <-- Latched on if the workers prove unusable in this environment
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Intersect Job
    // ------------------------------------------------------------
    // The shards per worker are not here: they come in as settings.ShardsPerWorker,
    // from Performance.IntersectShardsPerWorker (32). They are cut far finer than
    // the clip's slices, because an item's cost cannot be told from its triangles:
    // measured on 3010's Kitchen Lantern (04-Dec-2026), the eaves against the
    // glaze bar caps took 953 ms and found nothing, while the caps against the
    // apex cowl, with three times the triangles, took 95 ms. With four shards a
    // worker, the shard holding that 953 ms item carried 630 ms of others and the
    // longest shard took 1,586 ms; at 32 the heavy items sit nearly alone and it
    // took 1,121 ms. The extra shards cost a message each and a few more geometry
    // copies.
    const MATRIX_STRIDE                =  16;
    const LINE_STRIDE                  =  6;
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Live Intersect Pool
    // ------------------------------------------------------------
    // Its own workers, run counter and latch: nothing here is shared with the clip
    // pool above, so either can fail without taking the other with it.
    let   VghLantern__ProjectedEdges__WorkerPool__IntersectWorkers     =  [];
    let   VghLantern__ProjectedEdges__WorkerPool__IntersectGeneration  =  0;
    let   VghLantern__ProjectedEdges__WorkerPool__IntersectDisabled    =  false;
    let   VghLantern__ProjectedEdges__WorkerPool__IntersectQueue       =  Promise.resolve();   // <-- Each run waits on this, so runs never overlap
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pool Lifecycle
// -----------------------------------------------------------------------------

    // FUNCTION | Whether Workers Can Be Used At All Here
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__WorkerPool__IsSupported() {
        return !VghLantern__ProjectedEdges__WorkerPool__Disabled &&
               (typeof Worker === 'function') &&
               (typeof URL === 'function');
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | How Many Workers This Machine Should Run
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__WorkerPool__Size(requested) {
        const cores  =  (typeof navigator !== 'undefined' && navigator.hardwareConcurrency)
            ? navigator.hardwareConcurrency
            : 4;

        const ceiling  =  (typeof requested === 'number' && requested > 0)
            ? requested
            : DEFAULT_MAX_WORKERS;

        return Math.max(1, Math.min(ceiling, cores - RESERVED_CORES));
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Create the Pool if It Is Not Already Running
    // ------------------------------------------------------------
    // Workers are kept alive between renders. Starting one costs a module fetch and
    // a fresh JavaScript context, which is small but happens per worker per view if
    // they are torn down, and the projection is asked for repeatedly.
    //
    // Any failure here latches the pool off for the rest of the session rather than
    // being retried per view. A browser that cannot make a module worker will not
    // start being able to.
    function VghLantern__ProjectedEdges__WorkerPool__Ensure(requested) {
        const wanted  =  VghLantern__ProjectedEdges__WorkerPool__Size(requested);

        if (VghLantern__ProjectedEdges__WorkerPool__Workers.length >= wanted) {
            return VghLantern__ProjectedEdges__WorkerPool__Workers.slice(0, wanted);
        }

        try {
            const workerUrl  =  new URL('./VghLantern__ProjectedEdges__ClipWorker__.mjs', import.meta.url);

            while (VghLantern__ProjectedEdges__WorkerPool__Workers.length < wanted) {
                const worker  =  new Worker(workerUrl, { type : 'module' });

                worker.onerror  =  function(errorEvent) {
                    console.error('[VghLantern ProjectedEdges] Clip worker failed, falling back to the main thread:', errorEvent.message || errorEvent);
                    VghLantern__ProjectedEdges__WorkerPool__Disabled  =  true;
                };

                VghLantern__ProjectedEdges__WorkerPool__Workers.push(worker);
            }
        } catch (createError) {
            console.warn('[VghLantern ProjectedEdges] Clip workers unavailable, using the main thread:', createError);
            VghLantern__ProjectedEdges__WorkerPool__Disabled  =  true;
            VghLantern__ProjectedEdges__WorkerPool__Dispose();
            return [];
        }

        return VghLantern__ProjectedEdges__WorkerPool__Workers.slice(0, wanted);
    }
    // ------------------------------------------------------------


    // FUNCTION | Shut the Pool Down
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__WorkerPool__Dispose() {
        VghLantern__ProjectedEdges__WorkerPool__Workers.forEach(function(worker) {
            try { worker.terminate(); } catch (terminateError) { /* already gone */ }
        });

        VghLantern__ProjectedEdges__WorkerPool__Workers  =  [];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Slicing and Collection
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Cut the Edge List Into Slices
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__WorkerPool__Slices(edgeCount, workerCount) {
        const wanted     =  Math.max(1, workerCount * SHARDS_PER_WORKER);
        const perSlice   =  Math.max(MINIMUM_SHARD_EDGES, Math.ceil(edgeCount / wanted));
        const slices     =  [];

        for (let start = 0; start < edgeCount; start += perSlice) {
            slices.push({ Start : start, End : Math.min(start + perSlice, edgeCount) });
        }

        return slices;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Join Every Slice's Segments Into One Buffer
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__WorkerPool__Join(parts) {
        let total  =  0;
        for (let i = 0; i < parts.length; i++) total  +=  parts[i].length;

        const joined  =  new Float32Array(total);
        let   at      =  0;

        for (let i = 0; i < parts.length; i++) {
            joined.set(parts[i], at);
            at  +=  parts[i].length;
        }

        return joined;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Running
// -----------------------------------------------------------------------------

    // FUNCTION | Clip a Whole View, Across Workers Where Possible
    // ------------------------------------------------------------
    // settings carries MaxWorkers, the AbortSignal, an OnProgress callback taking a
    // fraction, and YieldEveryMs for the main thread fallback.
    //
    // Returns the visible segments for the view, already in drawing millimetres.
    export async function VghLantern__ProjectedEdges__WorkerPool__Run(soup, edges, options, settings) {
        const config  =  settings || {};

        if (edges.Count === 0 || soup.TriCount === 0) return new Float32Array(0);

        const threshold  =  (typeof config.MinimumEdgesForWorkers === 'number')
            ? config.MinimumEdgesForWorkers
            : MINIMUM_EDGES_FOR_POOL;

        const workers  =  (edges.Count >= threshold && VghLantern__ProjectedEdges__WorkerPool__IsSupported())
            ? VghLantern__ProjectedEdges__WorkerPool__Ensure(config.MaxWorkers)
            : [];

        if (workers.length === 0) {
            return VghLantern__ProjectedEdges__WorkerPool__RunInline(soup, edges, options, config);
        }

        try {
            return await VghLantern__ProjectedEdges__WorkerPool__RunPooled(workers, soup, edges, options, config);
        } catch (poolError) {
            if (poolError && poolError.name === 'AbortError') throw poolError;

            console.warn('[VghLantern ProjectedEdges] Pooled clip failed, retrying on the main thread:', poolError);
            VghLantern__ProjectedEdges__WorkerPool__Disabled  =  true;
            VghLantern__ProjectedEdges__WorkerPool__Dispose();

            return VghLantern__ProjectedEdges__WorkerPool__RunInline(soup, edges, options, config);
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Clip a View Using the Pool
    // ------------------------------------------------------------
    // The occluders are sent to every worker, then slices are dealt out as workers
    // report back. Bumping the generation before loading means any reply still in
    // flight from a previous view is recognisable and discarded.
    function VghLantern__ProjectedEdges__WorkerPool__RunPooled(workers, soup, edges, options, config) {
        const generation  =  ++VghLantern__ProjectedEdges__WorkerPool__Generation;
        const slices      =  VghLantern__ProjectedEdges__WorkerPool__Slices(edges.Count, workers.length);
        const collected   =  [];

        return new Promise(function(resolve, reject) {
            let nextSlice  =  0;
            let completed  =  0;
            let finished   =  false;

            const settle  =  function(handler, value) {
                if (finished) return;
                finished  =  true;

                workers.forEach(function(worker) {
                    worker.onmessage  =  null;
                    worker.removeEventListener('error', onWorkerError);
                });
                if (config.AbortSignal) config.AbortSignal.removeEventListener('abort', onAbort);

                handler(value);
            };

            function onAbort() {
                settle(reject, new DOMException('Projection aborted', 'AbortError'));
            }

            // A worker that fails to load, or dies mid view, never answers, and this
            // promise used to wait for it for ever: the render stayed in progress for
            // the rest of the session and no later render could start (28-Oct-2026,
            // found reading the code, not seen in use). Rejecting hands the view to
            // Run's catch, which retries it on the main thread. Added beside the
            // pool's own onerror, which still latches the pool off.
            function onWorkerError(errorEvent) {
                settle(reject, new Error('Clip worker: ' + ((errorEvent && errorEvent.message) || 'failed to load or stopped')));
            }

            if (config.AbortSignal) {
                if (config.AbortSignal.aborted) {
                    settle(reject, new DOMException('Projection aborted', 'AbortError'));
                    return;
                }
                config.AbortSignal.addEventListener('abort', onAbort);
            }

            const dispatch  =  function(worker) {
                if (nextSlice >= slices.length) return;

                const jobId  =  nextSlice++;
                const slice  =  slices[jobId];

                worker.postMessage({
                    Type       : 'Clip',
                    Generation : generation,
                    JobId      : jobId,
                    EdgeStart  : slice.Start,
                    EdgeEnd    : slice.End
                });
            };

            workers.forEach(function(worker) {
                worker.addEventListener('error', onWorkerError);

                worker.onmessage  =  function(event) {
                    const message  =  event.data;
                    if (!message || message.Generation !== generation) return;

                    if (message.Type === 'Ready') {
                        dispatch(worker);
                        return;
                    }

                    if (message.Type === 'Failed') {
                        settle(reject, new Error('Clip worker: ' + message.Message));
                        return;
                    }

                    if (message.Type !== 'Done') return;

                    collected.push(message.Segments);
                    completed++;

                    if (typeof config.OnProgress === 'function') {
                        config.OnProgress(completed / slices.length);
                    }

                    if (completed >= slices.length) {
                        settle(resolve, VghLantern__ProjectedEdges__WorkerPool__Join(collected));
                        return;
                    }

                    dispatch(worker);
                };

                // Structured clone rather than transfer: every worker needs its own
                // readable copy, and a transfer would detach the arrays after the
                // first one and leave the rest with nothing to read.
                worker.postMessage({
                    Type       : 'Load',
                    Generation : generation,
                    Soup       : soup,
                    Edges      : edges,
                    Options    : options
                });
            });
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Clip a View on the Main Thread, in Slices
    // ------------------------------------------------------------
    // The universal path: no workers, no transfers, the same kernel. Slices exist
    // here purely so the interface gets a frame between them, and they are cut to
    // the same size the pool would have used so that the two paths stay comparable
    // when the DiffHarness runs one against the other.
    async function VghLantern__ProjectedEdges__WorkerPool__RunInline(soup, edges, options, config) {
        const slices  =  VghLantern__ProjectedEdges__WorkerPool__Slices(edges.Count, 1);
        const parts   =  [];

        // The staged render hands in its own slicer, on its own pace and signal
        // (v0.10.8); everything else gets the slicer this path always made.
        const slicer  =  (config.Slicer && typeof config.Slicer.Tick === 'function')
            ? config.Slicer
            : VghLantern__ProjectedEdges__Scheduler__CreateSlicer(config.YieldEveryMs);

        for (let i = 0; i < slices.length; i++) {
            await slicer.Tick();

            if (config.AbortSignal && config.AbortSignal.aborted) {
                throw new DOMException('Projection aborted', 'AbortError');
            }

            const result  =  VghLantern__ProjectedEdges__ClipKernel__Clip(
                soup, edges, slices[i].Start, slices[i].End, options
            );
            parts.push(result.Segments);

            if (typeof config.OnProgress === 'function') {
                config.OnProgress((i + 1) / slices.length);
            }
        }

        return VghLantern__ProjectedEdges__WorkerPool__Join(parts);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Intersect Pool Lifecycle
// -----------------------------------------------------------------------------

    // FUNCTION | Whether the Cut Lines Can Go to Workers Here
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__WorkerPool__IsIntersectSupported() {
        return !VghLantern__ProjectedEdges__WorkerPool__IntersectDisabled &&
               (typeof Worker === 'function') &&
               (typeof URL === 'function');
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Create the Intersect Pool if It Is Not Already Running
    // ------------------------------------------------------------
    // The clip pool's rules: sized the same way, kept alive between renders, and
    // latched off for the session by any failure to create one, because a browser
    // that cannot make a module worker will not start being able to.
    function VghLantern__ProjectedEdges__WorkerPool__EnsureIntersect(requested) {
        const wanted  =  VghLantern__ProjectedEdges__WorkerPool__Size(requested);

        if (VghLantern__ProjectedEdges__WorkerPool__IntersectWorkers.length >= wanted) {
            return VghLantern__ProjectedEdges__WorkerPool__IntersectWorkers.slice(0, wanted);
        }

        try {
            VghLantern__ProjectedEdges__WorkerPool__AddIntersectWorkers(wanted);
        } catch (createError) {
            console.warn('[VghLantern ProjectedEdges] Intersect workers unavailable, the cut lines stay on the main thread:', createError);
            VghLantern__ProjectedEdges__WorkerPool__IntersectDisabled  =  true;
            VghLantern__ProjectedEdges__WorkerPool__DisposeIntersect();
            return [];
        }

        return VghLantern__ProjectedEdges__WorkerPool__IntersectWorkers.slice(0, wanted);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Start Intersect Workers Until the Pool Holds Enough
    // ------------------------------------------------------------
    // Throws if a worker cannot be made; the caller decides what that means.
    function VghLantern__ProjectedEdges__WorkerPool__AddIntersectWorkers(wanted) {
        const workerUrl  =  new URL('./VghLantern__ProjectedEdges__IntersectWorker__.mjs', import.meta.url);

        while (VghLantern__ProjectedEdges__WorkerPool__IntersectWorkers.length < wanted) {
            const worker  =  new Worker(workerUrl, { type : 'module' });

            worker.onerror  =  function(errorEvent) {
                console.error('[VghLantern ProjectedEdges] Intersect worker failed, the cut lines go back to the main thread:', errorEvent.message || errorEvent);
                VghLantern__ProjectedEdges__WorkerPool__IntersectDisabled  =  true;
            };

            VghLantern__ProjectedEdges__WorkerPool__IntersectWorkers.push(worker);
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | More Intersect Workers for a Run Already Under Way
    // ------------------------------------------------------------
    // For a promoted search (v0.10.8). Unlike EnsureIntersect, a failure here
    // never disposes the pool: that would terminate the workers the run in hand is
    // waiting on, and it would wait for ever. The run carries on with what it has;
    // the next run's EnsureIntersect decides whether the pool is any use.
    function VghLantern__ProjectedEdges__WorkerPool__GrowIntersect(requested) {
        const wanted  =  VghLantern__ProjectedEdges__WorkerPool__Size(requested);

        try {
            VghLantern__ProjectedEdges__WorkerPool__AddIntersectWorkers(wanted);
        } catch (createError) {
            console.warn('[VghLantern ProjectedEdges] Could not add intersect workers to the search under way; it carries on with those it has:', createError);
        }

        return VghLantern__ProjectedEdges__WorkerPool__IntersectWorkers.slice(0, wanted);
    }
    // ------------------------------------------------------------


    // FUNCTION | Shut the Intersect Pool Down
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__WorkerPool__DisposeIntersect() {
        VghLantern__ProjectedEdges__WorkerPool__IntersectWorkers.forEach(function(worker) {
            try { worker.terminate(); } catch (terminateError) { /* already gone */ }
        });

        VghLantern__ProjectedEdges__WorkerPool__IntersectWorkers  =  [];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Intersect Sharding and Stitching
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Cut the Items Into Contiguous Shards of Similar Cost
    // ------------------------------------------------------------
    // Contiguous, so each shard's lines come back as one run of the item order and
    // stitching is laying shards end to end. An item heavier than the target ends
    // its shard; it cannot be split, so the heaviest shards are dealt first.
    function VghLantern__ProjectedEdges__WorkerPool__IntersectShards(costs, workerCount, shardsPerWorker) {
        const itemCount  =  costs.length;
        const wanted     =  Math.max(1, workerCount * shardsPerWorker);

        let total  =  0;
        for (let k = 0; k < itemCount; k++) total  +=  costs[k];

        const target  =  (total > 0) ? (total / wanted) : Infinity;          // <-- No estimate at all: one shard
        const shards  =  [];
        let   start   =  0;
        let   cost    =  0;

        for (let k = 0; k < itemCount; k++) {
            cost  +=  costs[k];

            if (cost >= target || k === itemCount - 1) {
                shards.push({ Start : start, End : k + 1, Cost : cost });
                start  =  k + 1;
                cost   =  0;
            }
        }

        return shards;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Bytes One Geometry Source Costs to Send
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__WorkerPool__SourceBytes(source) {
        return source.Positions.byteLength + (source.Index ? source.Index.byteLength : 0);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Lay Every Shard's Lines Back in Item Order
    // ------------------------------------------------------------
    // Shards are contiguous and numbered in item order, so the whole is the shards
    // end to end. Each is checked against its own counts first: a reply that does
    // not add up is refused rather than placed.
    function VghLantern__ProjectedEdges__WorkerPool__StitchIntersect(shards, results, itemCount, report) {
        let total  =  0;
        for (let s = 0; s < shards.length; s++) total  +=  results[s].Lines.length;

        const lines   =  new Float64Array(total);
        const counts  =  new Uint32Array(itemCount);
        let   at      =  0;

        for (let s = 0; s < shards.length; s++) {
            const part   =  results[s];
            let   found  =  0;
            for (let k = 0; k < part.Counts.length; k++) found  +=  part.Counts[k];

            if (found * LINE_STRIDE !== part.Lines.length) {
                throw new Error('Intersect worker: the lines of a shard do not add up to its counts.');
            }

            lines.set(part.Lines, at);
            counts.set(part.Counts, shards[s].Start);
            at  +=  part.Lines.length;
        }

        return { Lines : lines, Counts : counts, Report : report };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Intersect Running
// -----------------------------------------------------------------------------

    // FUNCTION | Find the Cut Lines for a Planned Set of Items, Across Workers
    // ------------------------------------------------------------
    // settings carries MaxWorkers, ShardsPerWorker (required, from
    // Performance.IntersectShardsPerWorker) and the AbortSignal. Rejects rather
    // than falling back when the workers cannot be used: the fallback is the
    // vendored pass, and that lives with the caller (EdgeExtractor), not here.
    export function VghLantern__ProjectedEdges__WorkerPool__RunIntersect(job, settings) {
        const config  =  settings || {};

        const run  =  VghLantern__ProjectedEdges__WorkerPool__IntersectQueue.then(function() {
            return VghLantern__ProjectedEdges__WorkerPool__RunIntersectNow(job, config);
        });

        // The next run waits for this one to settle, whichever way it settles
        VghLantern__ProjectedEdges__WorkerPool__IntersectQueue  =  run.then(function() {}, function() {});

        return run;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | One Run, Once Its Turn Has Come
    // ------------------------------------------------------------
    async function VghLantern__ProjectedEdges__WorkerPool__RunIntersectNow(job, config) {
        if (config.AbortSignal && config.AbortSignal.aborted) {
            throw new DOMException('Projection aborted', 'AbortError');
        }

        // Required, with no default here (JSON trumps JS). Refused before the pool
        // is touched, so a bad setting never latches the workers off.
        if (!Number.isInteger(config.ShardsPerWorker) || config.ShardsPerWorker < 1) {
            throw new Error('Intersect workers: settings.ShardsPerWorker must be a whole number of 1 or more (Performance.IntersectShardsPerWorker).');
        }

        const itemCount  =  job.ItemA.length;
        if (itemCount === 0) {
            return {
                Lines  : new Float64Array(0),
                Counts : new Uint32Array(0),
                Report : { Workers : 0, Shards : 0, Items : 0, CopyBytes : 0, CopyMs : 0, WorkerMs : 0, PrepareMs : 0, LongestShardMs : 0 }
            };
        }

        // A pace, when given, is the ceiling: read now rather than when the run was
        // queued, so a render promoted while this run waited its turn starts wide.
        const requested  =  (config.Pace && typeof config.Pace.SearchWorkers === 'number')
            ? config.Pace.SearchWorkers
            : config.MaxWorkers;

        const workers  =  VghLantern__ProjectedEdges__WorkerPool__IsIntersectSupported()
            ? VghLantern__ProjectedEdges__WorkerPool__EnsureIntersect(requested)
            : [];

        if (workers.length === 0) throw new Error('Intersect workers are not available here.');

        try {
            return await VghLantern__ProjectedEdges__WorkerPool__RunIntersectPooled(workers, job, config);
        } catch (poolError) {
            if (poolError && poolError.name === 'AbortError') throw poolError;

            // A worker that will not load, or has died, is the environment: latched
            // off for the session, like the clip pool. A shard the kernel refused is
            // the data: this lantern falls back, and the next tries the workers.
            if (!(poolError && poolError.VghLantern__IsShardRefusal === true)) {
                VghLantern__ProjectedEdges__WorkerPool__IntersectDisabled  =  true;
                VghLantern__ProjectedEdges__WorkerPool__DisposeIntersect();
            }

            throw poolError;
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Deal the Shards Out and Collect Them
    // ------------------------------------------------------------
    // As the clip pool deals its slices: one shard in flight per worker, the next
    // to whichever replies first, a new generation per run so a reply from an
    // abandoned run is recognisable and dropped. A shard carries only the
    // geometries its worker has not been sent this run.
    //
    // v0.10.8: workers may join part way through, when the render is promoted.
    // The shards were cut at the start and are stitched by item, so a late worker
    // only changes who finds which shard, never the lines or their order. A late
    // worker has been sent nothing, so its first shard carries every geometry it
    // touches, exactly as a first shard always does.
    function VghLantern__ProjectedEdges__WorkerPool__RunIntersectPooled(workers, job, config) {
        const generation  =  ++VghLantern__ProjectedEdges__WorkerPool__IntersectGeneration;
        const shards      =  VghLantern__ProjectedEdges__WorkerPool__IntersectShards(job.Costs, workers.length, config.ShardsPerWorker);
        const results     =  new Array(shards.length);
        const itemCount   =  job.ItemA.length;

        const order  =  [];
        for (let s = 0; s < shards.length; s++) order.push(s);
        order.sort(function(a, b) {
            return (shards[b].Cost - shards[a].Cost) || (a - b);
        });

        const sent  =  workers.map(function() { return new Set(); });

        const report  =  {
            Workers        : workers.length,
            Shards         : shards.length,
            Items          : itemCount,
            CopyBytes      : 0,
            CopyMs         : 0,
            WorkerMs       : 0,
            PrepareMs      : 0,
            LongestShardMs : 0
        };

        // The progress callback must never be able to fail the run it reports on
        const tellProgress  =  function(itemsDone) {
            if (typeof config.OnShardDone !== 'function') return;
            try { config.OnShardDone(itemsDone, itemCount); }
            catch (progressError) { console.error('[VghLantern ProjectedEdges] A cut line progress listener failed:', progressError); }
        };

        return new Promise(function(resolve, reject) {
            let nextInOrder  =  0;
            let completed    =  0;
            let itemsDone    =  0;
            let finished     =  false;

            const settle  =  function(handler, value) {
                if (finished) return;
                finished  =  true;

                workers.forEach(function(worker) {
                    worker.onmessage  =  null;
                    worker.removeEventListener('error', onWorkerError);

                    // Let go of this run's trees. It queues behind any shard still
                    // running, so it lands after that shard's ignored reply.
                    try { worker.postMessage({ Type : 'Release' }); } catch (postError) { /* already gone */ }
                });
                if (config.AbortSignal) config.AbortSignal.removeEventListener('abort', onAbort);
                if (config.Pace && config.Pace.Listeners) config.Pace.Listeners.delete(onPromote);

                handler(value);
            };

            function onAbort() {
                settle(reject, new DOMException('Projection aborted', 'AbortError'));
            }

            function onWorkerError(errorEvent) {
                settle(reject, new Error('Intersect worker: ' + ((errorEvent && errorEvent.message) || 'failed to load or stopped')));
            }

            if (config.AbortSignal) {
                if (config.AbortSignal.aborted) {
                    settle(reject, new DOMException('Projection aborted', 'AbortError'));
                    return;
                }
                config.AbortSignal.addEventListener('abort', onAbort);
            }

            const dispatch  =  function(worker, workerIndex) {
                if (nextInOrder >= order.length) return;

                const jobId       =  order[nextInOrder++];
                const shard       =  shards[jobId];
                const known       =  sent[workerIndex];
                const geometries  =  [];

                for (let k = shard.Start; k < shard.End; k++) {
                    const idA  =  job.ItemA[k];
                    const idB  =  job.ItemB[k];

                    if (!known.has(idA)) {
                        known.add(idA);
                        geometries.push({ Id : idA, Source : job.Sources[idA] });
                        report.CopyBytes  +=  VghLantern__ProjectedEdges__WorkerPool__SourceBytes(job.Sources[idA]);
                    }
                    if (!known.has(idB)) {
                        known.add(idB);
                        geometries.push({ Id : idB, Source : job.Sources[idB] });
                        report.CopyBytes  +=  VghLantern__ProjectedEdges__WorkerPool__SourceBytes(job.Sources[idB]);
                    }
                }

                const itemA     =  job.ItemA.slice(shard.Start, shard.End);         // <-- slice, not subarray: a view would clone its whole buffer
                const itemB     =  job.ItemB.slice(shard.Start, shard.End);
                const matrices  =  job.Matrices.slice(shard.Start * MATRIX_STRIDE, shard.End * MATRIX_STRIDE);
                report.CopyBytes  +=  itemA.byteLength + itemB.byteLength + matrices.byteLength;

                // Structured clone, not transfer: several workers may need the same
                // geometry, and the clone is the main thread's cost, so it is timed.
                const postedAt  =  performance.now();
                worker.postMessage({
                    Type       : 'Shard',
                    Generation : generation,
                    JobId      : jobId,
                    Geometries : geometries,
                    ItemA      : itemA,
                    ItemB      : itemB,
                    Matrices   : matrices
                });
                report.CopyMs  +=  performance.now() - postedAt;
            };

            const attach  =  function(worker, workerIndex) {
                worker.addEventListener('error', onWorkerError);

                worker.onmessage  =  function(event) {
                    const message  =  event.data;
                    if (!message || message.Generation !== generation) return;

                    if (message.Type === 'Failed') {
                        const refusal  =  new Error('Intersect worker: ' + message.Message);
                        refusal.VghLantern__IsShardRefusal  =  true;
                        settle(reject, refusal);
                        return;
                    }

                    if (message.Type !== 'Done') return;

                    const shard  =  shards[message.JobId];
                    if (!shard || results[message.JobId] || !message.Counts || message.Counts.length !== (shard.End - shard.Start)) {
                        settle(reject, new Error('Intersect worker: a reply did not match the shard it answers.'));
                        return;
                    }

                    results[message.JobId]  =  message;
                    completed++;
                    itemsDone  +=  shard.End - shard.Start;

                    report.WorkerMs        +=  message.Ms;
                    report.PrepareMs       +=  message.PrepareMs;
                    report.LongestShardMs   =  Math.max(report.LongestShardMs, message.Ms);

                    if (completed >= shards.length) {
                        let stitched;
                        try {
                            stitched  =  VghLantern__ProjectedEdges__WorkerPool__StitchIntersect(shards, results, itemCount, report);
                        } catch (stitchError) {
                            settle(reject, stitchError);
                            return;
                        }
                        tellProgress(itemsDone);
                        settle(resolve, stitched);
                        return;
                    }

                    tellProgress(itemsDone);
                    dispatch(worker, workerIndex);
                    grow();                                                   // <-- Also catches a promote that came before this run's listener
                };
            };

            // ------------------------------------------------------
            // A promoted render lifts the pace's SearchWorkers. Workers beyond
            // the ones this run started with join here and take the next shards
            // in the queue; with nothing left to hand out, none are added.
            // ------------------------------------------------------
            const grow  =  function() {
                if (finished || !config.Pace) return;
                if (nextInOrder >= order.length) return;

                const wanted  =  config.Pace.SearchWorkers;
                if (!(typeof wanted === 'number' && wanted > workers.length)) return;

                const available  =  VghLantern__ProjectedEdges__WorkerPool__GrowIntersect(wanted);

                for (let w = workers.length; w < available.length && nextInOrder < order.length; w++) {
                    const worker       =  available[w];
                    const workerIndex  =  workers.length;

                    workers.push(worker);
                    sent.push(new Set());
                    report.Workers  =  workers.length;

                    attach(worker, workerIndex);
                    dispatch(worker, workerIndex);
                }
            };

            function onPromote() {
                grow();
            }

            if (config.Pace && config.Pace.Listeners) config.Pace.Listeners.add(onPromote);

            tellProgress(0);

            workers.forEach(function(worker, workerIndex) {
                attach(worker, workerIndex);
                dispatch(worker, workerIndex);
            });
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
