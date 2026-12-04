/* =============================================================================
   VGHLANTERN - DEV CHECK | STAGED PIPELINE
   =============================================================================

   FILE       : VghLantern__DevCheck__StagedPipeline__.mjs
   NAMESPACE  : VghLantern
   MODULE     : DevCheck - StagedPipeline
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Prove stage 2 followed by stage 3 draws what the single pass drew
   CREATED    : 04-Dec-2026

   DESCRIPTION:
   - Build 3 of the progressive renderer draws each view in two goes: stage 2
     clips the view's own edges without the cut lines and keeps its occluders,
     and stage 3 clips the cut lines alone against those occluders and adds
     them. The clip works edge by edge, so the two together must be the single
     pass's drawing. This check holds them to it, in two separate processes:

       --record <folder>   Every lantern drawn the single pass way, in the
                           shipping order (stage, prime, sample, the preview's
                           edge analysis, the cut lines, the three views), and
                           the cut lines and the three drawings saved.
       --compare <folder>  The same lanterns again in a fresh process, the
                           staged way (stage, prime, sample, the preview's edge
                           analysis, stage 2 for every view keeping its
                           occluders, the cut lines, stage 3 for every view),
                           each view's stage 2 and stage 3 joined, and held to
                           the record.

   - Each view is checked four ways: no difference at 0.001 mm through the
     DiffHarness; the same bits in any order; the total length to nine figures;
     and byte for byte, in the same order, wherever every clip involved ran
     inline. A pooled clip joins its slices in the order the workers finish, so
     its order is not compared, only its bits (L163).
   - Record and compare must be separate processes: the cut line pass builds
     trees that sort geometry indexes in place, and a second pass in the same
     process would start from the first one's order, which the app never does.
   - Also logs the occluders stage 2 keeps for stage 3 (the memory the staged
     render adds) and checks the cut line search's shard progress.
   - Reads design files; writes only the record folder.

   ---------------------------------------------------------------------------

   USAGE (from the app folder)

       node 60__Dev__WebBuildUtils/VghLantern__DevCheck__StagedPipeline__.mjs --record  <folder>
       node 60__Dev__WebBuildUtils/VghLantern__DevCheck__StagedPipeline__.mjs --compare <folder>

       --preview on|off    Preview.Enabled for this run (default: the config's
                           own). Record and compare with the same value; with
                           it off the staged route analyses the edges before
                           the cut lines and the single pass after, which the
                           M1 note says moves some lines by under a micron.
       --pace passive|explicit
                           the staged route's pace (default passive: stage 2's
                           numbers, then stage 3's idle numbers)
       --first N           only the first N lanterns of the set
       --workers MODE      shim (the default) or none: see the NodeHarness
       --promote-at N      compare only, with the passive pace and the shim
                           workers: promote the pace, as a person's request
                           joining the render would, in a task of its own after
                           the cut line search's Nth progress report. The pool
                           grows mid-run from stage 3's workers to the Explicit
                           ones; the check holds the drawings to the record all
                           the same, and fails if the pool did not grow.
       --library, --job, --lantern, --no-variants   as in the other checks

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.8 - Created (Build 3 of the progressive renderer,
                 milestone 2: the staged route against the single pass).
                 Milestone 3 added --promote-at N: a person's request arriving
                 part way through the worker search, which must grow and stay
                 bit for bit.

   ============================================================================= */

import fs      from 'fs';
import path    from 'path';
import crypto  from 'crypto';

import {
    VghLantern__DevCheck__NodeHarness__ReadCommonArguments,
    VghLantern__DevCheck__NodeHarness__Boot,
    VghLantern__DevCheck__NodeHarness__CollectLanterns,
    VghLantern__DevCheck__NodeHarness__Solve,
    VghLantern__DevCheck__NodeHarness__ImportProjectedEdges,
    VghLantern__DevCheck__NodeHarness__InstallWorker
} from './VghLantern__DevCheck__NodeHarness__.mjs';

// =============================================================================
// REGION | Staged Pipeline Dev Check
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Arguments and Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Comparison and the Record Folder
    // ------------------------------------------------------------
    const COMPARE_QUANTUM_MM  =  0.001;                                       // <-- The brief's tolerance. Never loosened.
    const LENGTH_FIGURES      =  9;                                           // <-- The total length must agree to nine significant figures
    const VIEW_KEYS           =  [ 'frontElevation', 'sideElevation', 'plan' ];
    const MANIFEST_NAME       =  'VghLantern__StagedPipelineRecord__Manifest__.json';
    const RECORD_KIND         =  'VghLantern staged pipeline record';
    const FORCED_EXIT_MS      =  3000;                                        // <-- Only if a thread is still holding the process open
    const CALLER_NAME         =  'StagedPipelineDevCheck';
    // ------------------------------------------------------------


    // FUNCTION | Read the Command Line
    // ------------------------------------------------------------
    function VghLantern__DevCheck__StagedPipeline__ReadArguments(argv) {
        const setMode  =  function(target, mode, bundle) {
            if (target.Mode && target.Mode !== mode) throw new Error('Give only one of --record and --compare.');
            target.Mode    =  mode;
            target.Bundle  =  bundle || '';
        };

        const settings  =  VghLantern__DevCheck__NodeHarness__ReadCommonArguments(argv, {
            '--record'  : function(target, value) { setMode(target, 'record', value); return true; },
            '--compare' : function(target, value) { setMode(target, 'compare', value); return true; },
            '--preview' : function(target, value) { target.Preview  =  value; return true; },
            '--pace'    : function(target, value) { target.Pace     =  value; return true; },
            '--first'      : function(target, value) { target.First      =  Number(value); return true; },
            '--workers'    : function(target, value) { target.Workers    =  value; return true; },
            '--promote-at' : function(target, value) { target.PromoteAt  =  Number(value); return true; }
        });

        if (!settings.Mode)   throw new Error('Give one of --record <folder> or --compare <folder>.');
        if (!settings.Bundle) throw new Error('--' + settings.Mode + ' needs a folder.');

        if (settings.Preview === undefined) settings.Preview  =  '';
        if (settings.Preview !== '' && settings.Preview !== 'on' && settings.Preview !== 'off') {
            throw new Error('--preview takes on or off.');
        }

        if (settings.Pace === undefined) settings.Pace  =  'passive';
        if (settings.Pace !== 'passive' && settings.Pace !== 'explicit') throw new Error('--pace takes passive or explicit.');

        if (settings.First === undefined) settings.First  =  0;
        if (!(settings.First >= 0) || Math.floor(settings.First) !== settings.First) throw new Error('--first takes a whole number.');

        if (settings.Workers === undefined) settings.Workers  =  'shim';
        if (settings.Workers !== 'shim' && settings.Workers !== 'none') throw new Error('--workers takes shim or none.');

        if (settings.PromoteAt === undefined) settings.PromoteAt  =  0;
        if (!(settings.PromoteAt >= 0) || Math.floor(settings.PromoteAt) !== settings.PromoteAt) {
            throw new Error('--promote-at takes a whole number: the progress report the promote follows.');
        }
        if (settings.PromoteAt > 0 && (settings.Mode !== 'compare' || settings.Pace !== 'passive' || settings.Workers !== 'shim')) {
            throw new Error('--promote-at needs --compare, the passive pace and the shim workers: only a passive worker search can be promoted.');
        }

        return settings;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Record One Check's Verdict
    // ------------------------------------------------------------
    function VghLantern__DevCheck__StagedPipeline__Check(run, label, ok, detail) {
        console.log((ok ? 'PASS ' : 'FAIL ') + ' ' + label + (detail ? '  ' + detail : ''));
        if (!ok) run.Failures++;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Error's First Lines, for a Report Line
    // ------------------------------------------------------------
    function VghLantern__DevCheck__StagedPipeline__Describe(error) {
        if (error && error.stack) return error.stack.split('\n').slice(0, 3).join(' / ');
        return String(error);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Buffers, Digests and the Comparisons
// -----------------------------------------------------------------------------
// The four buffer helpers are the CutLinesInWorkers check's, repeated: that
// check runs on import, so it cannot be imported for them.

    // HELPER FUNCTION | A Typed Array's Bytes, as a Buffer Over the Same Memory
    // ------------------------------------------------------------
    function VghLantern__DevCheck__StagedPipeline__Bytes(typed) {
        return Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The SHA-256 of a Typed Array's Bytes
    // ------------------------------------------------------------
    function VghLantern__DevCheck__StagedPipeline__Digest(typed) {
        return crypto.createHash('sha256').update(VghLantern__DevCheck__StagedPipeline__Bytes(typed)).digest('hex');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write a Typed Array to a File, Byte for Byte
    // ------------------------------------------------------------
    function VghLantern__DevCheck__StagedPipeline__WriteTyped(file, typed) {
        fs.writeFileSync(file, VghLantern__DevCheck__StagedPipeline__Bytes(typed));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a File Back as a Typed Array
    // ------------------------------------------------------------
    // Copied into an ArrayBuffer of its own: a Buffer may sit at any offset in a
    // shared pool, and a Float64Array cannot start at an odd one.
    function VghLantern__DevCheck__StagedPipeline__ReadTyped(file, TypedKind) {
        const data  =  fs.readFileSync(file);
        const own   =  data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);

        if (own.byteLength % TypedKind.BYTES_PER_ELEMENT !== 0) {
            throw new Error(file + ' does not hold a whole number of values.');
        }

        return new TypedKind(own);
    }
    // ------------------------------------------------------------


    // FUNCTION | Compare Two Drawings Exactly: the Same Bits, in Any Order
    // ------------------------------------------------------------
    // Each segment is keyed by the bit patterns of its two ends, the ends put in a
    // fixed order first so a line drawn either way round is the same line.
    function VghLantern__DevCheck__StagedPipeline__ExactCompare(segmentsA, segmentsB) {
        const counts  =  new Map();

        const tally  =  function(segments, step) {
            const bits  =  new Uint32Array(segments.buffer, segments.byteOffset, segments.length);

            for (let i = 0; i + 3 < segments.length; i += 4) {
                const forward  =  (bits[i] < bits[i + 2]) || (bits[i] === bits[i + 2] && bits[i + 1] <= bits[i + 3]);
                const key      =  forward
                    ? (bits[i] + ',' + bits[i + 1] + ',' + bits[i + 2] + ',' + bits[i + 3])
                    : (bits[i + 2] + ',' + bits[i + 3] + ',' + bits[i] + ',' + bits[i + 1]);

                counts.set(key, (counts.get(key) || 0) + step);
            }
        };

        tally(segmentsA, 1);
        tally(segmentsB, -1);

        let onlyA  =  0;
        let onlyB  =  0;
        counts.forEach(function(count) {
            if (count > 0) onlyA  +=  count;
            if (count < 0) onlyB  -=  count;
        });

        return { Equal : (onlyA === 0 && onlyB === 0), OnlyA : onlyA, OnlyB : onlyB };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Drawing's Total Line Length, in Drawing Millimetres
    // ------------------------------------------------------------
    // Summed in double precision. Order changes the last bits of the sum only, far
    // below the nine figures it is compared to.
    function VghLantern__DevCheck__StagedPipeline__TotalLength(segments) {
        let total  =  0;
        for (let i = 0; i + 3 < segments.length; i += 4) {
            total  +=  Math.hypot(segments[i + 2] - segments[i], segments[i + 3] - segments[i + 1]);
        }
        return total;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Number to Nine Significant Figures, as Text
    // ------------------------------------------------------------
    function VghLantern__DevCheck__StagedPipeline__Figures(value) {
        return Number(value).toPrecision(LENGTH_FIGURES);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stage 2's Segments Followed by Stage 3's
    // ------------------------------------------------------------
    // The Pipeline's JoinSegments, repeated here because it is not exported:
    // first, then second, which is the single pass's order of edges.
    function VghLantern__DevCheck__StagedPipeline__Join(first, second) {
        if (!second || second.length === 0) return first;
        if (!first  || first.length  === 0) return second;

        const joined  =  new Float32Array(first.length + second.length);
        joined.set(first, 0);
        joined.set(second, first.length);
        return joined;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Drawing a Lantern Both Ways
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Whether a Clip of This Many Edges Runs in the Pool
    // ------------------------------------------------------------
    // WorkerPool Run's own test: at least MinimumEdgesForWorkers edges, and a pool
    // to run in. Below it the clip runs inline and keeps the edges' order.
    function VghLantern__DevCheck__StagedPipeline__IsPooled(edgeCount, options, modules) {
        return edgeCount >= options.MinimumEdgesForWorkers &&
               modules.WorkerPool.VghLantern__ProjectedEdges__WorkerPool__IsSupported();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stage, Prime and Sample, as GetLantern Does
    // ------------------------------------------------------------
    // The prime stays before the sample (trap 8): it reorders each geometry's
    // index in place, and the clip's hidden line ties follow that order.
    async function VghLantern__DevCheck__StagedPipeline__Stage(entry, modules, state, yieldMs) {
        const solved  =  VghLantern__DevCheck__NodeHarness__Solve(entry, state, CALLER_NAME);
        const stage   =  await modules.ModelStage.VghLantern__ProjectedEdges__ModelStage__Build(solved.Skeleton, solved.BarSet, solved.Lantern);

        await modules.ModelStage.VghLantern__ProjectedEdges__ModelStage__PrimeBoundsTrees(stage, yieldMs);

        return {
            Stage    : stage,
            Prepared : modules.Projector.VghLantern__ProjectedEdges__Projector__PrepareSample(stage, null)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Preview Pass's Edge Analysis, Every View
    // ------------------------------------------------------------
    // The picture itself is thrown away (the Node canvas is a stand in); what
    // matters is that the preview analyses every geometry's edges before the cut
    // lines run, as it does in the app.
    function VghLantern__DevCheck__StagedPipeline__PreviewAll(prepared, options, modules) {
        for (let v = 0; v < VIEW_KEYS.length; v++) {
            modules.Projector.VghLantern__ProjectedEdges__Projector__Preview(prepared, VIEW_KEYS[v], options);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | The Single Pass, in the Shipping Order (the Record)
    // ------------------------------------------------------------
    // The Pipeline's RunSinglePass on one lantern without its caches: the preview
    // pass, then the cut lines, then Project for each view with them.
    async function VghLantern__DevCheck__StagedPipeline__DrawSinglePass(entry, modules, state, performanceCfg, isPreviewOn) {
        const staged      =  await VghLantern__DevCheck__StagedPipeline__Stage(entry, modules, state, performanceCfg.YieldEveryMs);
        const options     =  modules.Projector.VghLantern__ProjectedEdges__Projector__BuildOptions();
        const controller  =  new AbortController();

        if (isPreviewOn) VghLantern__DevCheck__StagedPipeline__PreviewAll(staged.Prepared, options, modules);

        await modules.Projector.VghLantern__ProjectedEdges__Projector__PrepareIntersections(
            staged.Prepared, options,
            modules.Scheduler.VghLantern__ProjectedEdges__Scheduler__CreateSlicer(options.YieldEveryMs, controller.signal),
            null
        );

        const views  =  {};
        for (let v = 0; v < VIEW_KEYS.length; v++) {
            const projection  =  await modules.Projector.VghLantern__ProjectedEdges__Projector__Project(
                staged.Prepared, staged.Stage, VIEW_KEYS[v], options, { AbortSignal : controller.signal, OnPhase : null }
            );

            views[VIEW_KEYS[v]]  =  {
                Segments  : projection.Segments,
                EdgeCount : projection.EdgeCount,
                IsPooled  : VghLantern__DevCheck__StagedPipeline__IsPooled(projection.EdgeCount, options, modules)
            };
        }

        return { CutLines : staged.Prepared.IntersectionEdges, Report : staged.Prepared.Report, Views : views };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Staged Route (the Compare)
    // ------------------------------------------------------------
    // The Pipeline's RunStaged on one lantern without its caches, waits or paint:
    // the preview pass, stage 2 for every view keeping its occluders, the cut lines
    // on stage 3's pace, then stage 3 for every view, joined to its stage 2.
    async function VghLantern__DevCheck__StagedPipeline__DrawStaged(entry, modules, state, settings, stageSettings, isPreviewOn) {
        const pace        =  modules.IdleWatch.VghLantern__ProjectedEdges__IdleWatch__CreatePace(stageSettings, settings.Pace === 'explicit');
        const staged      =  await VghLantern__DevCheck__StagedPipeline__Stage(entry, modules, state, pace.SliceMs);
        const options     =  modules.Projector.VghLantern__ProjectedEdges__Projector__BuildOptions();
        const controller  =  new AbortController();
        const slicer      =  modules.IdleWatch.VghLantern__ProjectedEdges__IdleWatch__CreateSlicer(pace, controller.signal);

        if (isPreviewOn) VghLantern__DevCheck__StagedPipeline__PreviewAll(staged.Prepared, options, modules);

        // ------------------------------------------------------
        // STAGE 2. Every view without its cut lines, its occluders kept.
        // ------------------------------------------------------
        const kept       =  {};
        let   keptBytes  =  0;

        for (let v = 0; v < VIEW_KEYS.length; v++) {
            const projection  =  await modules.Projector.VghLantern__ProjectedEdges__Projector__ProjectStage2(
                staged.Prepared, VIEW_KEYS[v], options,
                { AbortSignal : controller.signal, OnPhase : null, MaxWorkers : pace.ClipWorkers, Slicer : slicer },
                false
            );

            kept[VIEW_KEYS[v]]  =  projection;
            keptBytes          +=  modules.Projector.VghLantern__ProjectedEdges__Projector__OccluderBytes(projection.Soup);
        }

        // ------------------------------------------------------
        // STAGE 3. The cut lines on stage 3's pace, then each view's alone.
        // ------------------------------------------------------
        modules.IdleWatch.VghLantern__ProjectedEdges__IdleWatch__SetStage(pace, 3);

        const shards  =  {
            Calls : 0, LastDone : null, LastTotal : null, IsMonotonic : true,
            StartWorkers : pace.SearchWorkers, PromotedAtCall : null
        };

        await modules.Projector.VghLantern__ProjectedEdges__Projector__PrepareIntersections(
            staged.Prepared, options, slicer, null,
            {
                Pace        : pace,
                OnShardDone : function(pairsDone, pairsTotal) {
                    if (shards.LastDone !== null && pairsDone < shards.LastDone) shards.IsMonotonic  =  false;
                    shards.Calls++;
                    shards.LastDone   =  pairsDone;
                    shards.LastTotal  =  pairsTotal;

                    // --promote-at: a person's request arriving part way through the
                    // search, in a task of its own as a click would, so the pool grows
                    // mid-run from stage 3's workers to the Explicit ones.
                    if (settings.PromoteAt > 0 && shards.Calls === settings.PromoteAt && !pace.IsExplicit) {
                        setTimeout(function() {
                            if (pace.IsExplicit) return;
                            shards.PromotedAtCall  =  shards.Calls;
                            modules.IdleWatch.VghLantern__ProjectedEdges__IdleWatch__Promote(pace);
                        }, 0);
                    }
                }
            }
        );

        const views  =  {};
        for (let v = 0; v < VIEW_KEYS.length; v++) {
            const stage2  =  kept[VIEW_KEYS[v]];
            const cut     =  await modules.Projector.VghLantern__ProjectedEdges__Projector__ProjectCutLines(
                staged.Prepared, stage2.Soup, VIEW_KEYS[v], options,
                { AbortSignal : controller.signal, OnPhase : null, MaxWorkers : pace.ClipWorkers, Slicer : slicer }
            );

            views[VIEW_KEYS[v]]  =  {
                Segments        : VghLantern__DevCheck__StagedPipeline__Join(stage2.Segments, cut.Segments),
                Stage2Segments  : stage2.Segments.length / 4,
                Stage3Segments  : cut.Segments.length / 4,
                Stage2Edges     : stage2.EdgeCount,
                Stage3Edges     : cut.EdgeCount,
                IsPooled        : VghLantern__DevCheck__StagedPipeline__IsPooled(stage2.EdgeCount, options, modules) ||
                                  VghLantern__DevCheck__StagedPipeline__IsPooled(cut.EdgeCount, options, modules)
            };

            stage2.Soup  =  null;                                             // <-- Released once its view is complete, as CompleteView does
        }

        return {
            CutLines  : staged.Prepared.IntersectionEdges,
            Report    : staged.Prepared.Report,
            Views     : views,
            KeptBytes : keptBytes,
            Shards    : shards
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Two Modes
// -----------------------------------------------------------------------------

    // FUNCTION | Record: the Single Pass, Saved
    // ------------------------------------------------------------
    async function VghLantern__DevCheck__StagedPipeline__Record(settings, lanterns, modules, state, performanceCfg, isPreviewOn, run) {
        fs.mkdirSync(settings.Bundle, { recursive : true });
        if (fs.existsSync(path.join(settings.Bundle, MANIFEST_NAME))) {
            throw new Error('There is a record in ' + settings.Bundle + ' already: give an empty folder.');
        }

        const manifest  =  {
            Kind      : RECORD_KIND,
            Created   : new Date().toISOString(),
            Preview   : isPreviewOn,
            Workers   : settings.Workers,
            QuantumMm : COMPARE_QUANTUM_MM,
            Lanterns  : []
        };

        for (let n = 0; n < lanterns.length; n++) {
            const entry  =  lanterns[n];
            const id     =  'L' + String(n + 1).padStart(3, '0');

            let drawn;
            try {
                drawn  =  await VghLantern__DevCheck__StagedPipeline__DrawSinglePass(entry, modules, state, performanceCfg, isPreviewOn);
            } catch (drawError) {
                run.NotDrawn.push(entry.Label + ': ' + VghLantern__DevCheck__StagedPipeline__Describe(drawError));
                console.log('  NOT DRAWN  ' + entry.Label + '  ' + VghLantern__DevCheck__StagedPipeline__Describe(drawError));
                continue;
            }
            run.Drawn++;

            VghLantern__DevCheck__StagedPipeline__WriteTyped(path.join(settings.Bundle, id + '__CutLines__.f64'), drawn.CutLines);

            const views  =  {};
            for (let v = 0; v < VIEW_KEYS.length; v++) {
                const view  =  drawn.Views[VIEW_KEYS[v]];
                VghLantern__DevCheck__StagedPipeline__WriteTyped(path.join(settings.Bundle, id + '__' + VIEW_KEYS[v] + '__.f32'), view.Segments);

                views[VIEW_KEYS[v]]  =  {
                    Segments      : view.Segments.length / 4,
                    Sha256        : VghLantern__DevCheck__StagedPipeline__Digest(view.Segments),
                    TotalLengthMm : VghLantern__DevCheck__StagedPipeline__TotalLength(view.Segments),
                    EdgeCount     : view.EdgeCount,
                    IsPooled      : view.IsPooled
                };
            }

            manifest.Lanterns.push({
                Id       : id,
                Label    : entry.Label,
                CutLines : { Lines : drawn.CutLines.length / 6, Sha256 : VghLantern__DevCheck__StagedPipeline__Digest(drawn.CutLines) },
                Views    : views
            });

            console.log('  saved ' + id + '  ' + entry.Label);
            console.log('        ' + (drawn.CutLines.length / 6) + ' cut lines | views ' + VIEW_KEYS.map(function(key) {
                return views[key].Segments + (views[key].IsPooled ? ' (pooled)' : ' (inline)');
            }).join(' / ') + ' segments');
        }

        fs.writeFileSync(path.join(settings.Bundle, MANIFEST_NAME), JSON.stringify(manifest, null, 2) + '\n');
        console.log('');
        console.log('Record written: ' + path.join(settings.Bundle, MANIFEST_NAME));
    }
    // ------------------------------------------------------------


    // FUNCTION | Compare: the Staged Route, Held to the Record
    // ------------------------------------------------------------
    async function VghLantern__DevCheck__StagedPipeline__Compare(settings, lanterns, modules, state, stageSettings, isPreviewOn, run) {
        const manifest  =  JSON.parse(fs.readFileSync(path.join(settings.Bundle, MANIFEST_NAME), 'utf8'));
        if (manifest.Kind !== RECORD_KIND) throw new Error(settings.Bundle + ' does not hold a staged pipeline record.');

        console.log('Held to the record of ' + manifest.Created + ' (preview ' + (manifest.Preview ? 'on' : 'off') + ', workers ' + manifest.Workers + ')');
        console.log('');

        VghLantern__DevCheck__StagedPipeline__Check(run, 'the record was made with the same preview setting as this run',
            manifest.Preview === isPreviewOn, '(record ' + manifest.Preview + ', here ' + isPreviewOn + ')');
        VghLantern__DevCheck__StagedPipeline__Check(run, 'the record holds the same lanterns, in the same order',
            manifest.Lanterns.length === lanterns.length && manifest.Lanterns.every(function(recorded, n) { return recorded.Label === lanterns[n].Label; }),
            '(' + manifest.Lanterns.length + ' recorded, ' + lanterns.length + ' here)');

        for (let n = 0; n < lanterns.length; n++) {
            const entry     =  lanterns[n];
            const recorded  =  manifest.Lanterns.find(function(candidate) { return candidate.Label === entry.Label; });

            if (!recorded) {
                run.Differing.push(entry.Label + ': not in the record');
                console.log('  DIFF  ' + entry.Label + '  not in the record');
                continue;
            }

            let drawn;
            try {
                drawn  =  await VghLantern__DevCheck__StagedPipeline__DrawStaged(entry, modules, state, settings, stageSettings, isPreviewOn);
            } catch (drawError) {
                run.NotDrawn.push(entry.Label + ': ' + VghLantern__DevCheck__StagedPipeline__Describe(drawError));
                console.log('  NOT DRAWN  ' + entry.Label + '  ' + VghLantern__DevCheck__StagedPipeline__Describe(drawError));
                continue;
            }
            run.Drawn++;

            run.PeakKeptBytes  =  Math.max(run.PeakKeptBytes, drawn.KeptBytes);

            // The cut lines are not this check's subject, but a difference there
            // would explain a difference below, so it is reported first.
            const sameCutLines  =  VghLantern__DevCheck__StagedPipeline__Digest(drawn.CutLines) === recorded.CutLines.Sha256;
            if (sameCutLines) run.CutLinesSame++;

            // The search's progress: called, never going backwards, ending at its total
            const shards       =  drawn.Shards;
            const isWorkerPath =  drawn.Report.IntersectionPath === 'workers';
            const shardsGood   =  !isWorkerPath || (shards.Calls > 0 && shards.IsMonotonic && shards.LastDone === shards.LastTotal);
            if (!shardsGood) run.ShardsBad.push(entry.Label);
            if (isWorkerPath) run.WorkerSearches++;

            // --promote-at: the promote landed part way through the search, and the
            // pool grew past the workers stage 3 started it with.
            const endWorkers  =  drawn.Report.IntersectionWorkers;
            let   promote     =  '';
            if (settings.PromoteAt > 0 && isWorkerPath) {
                const promoted  =  shards.PromotedAtCall !== null && shards.PromotedAtCall < shards.Calls;
                const grew      =  typeof endWorkers === 'number' && endWorkers > shards.StartWorkers;

                run.PromotesAsked++;
                if (promoted && grew) run.PromotesGrew++;
                else run.PromotesBad.push(entry.Label);

                promote  =  ', promoted after report ' + (shards.PromotedAtCall === null ? 'NEVER' : shards.PromotedAtCall)
                         +  ', workers ' + shards.StartWorkers + ' to ' + endWorkers + (grew ? '' : ' (DID NOT GROW)');
            }

            const notes  =  [];
            let   good   =  sameCutLines;

            for (let v = 0; v < VIEW_KEYS.length; v++) {
                const key        =  VIEW_KEYS[v];
                const view       =  drawn.Views[key];
                const recordedV  =  recorded.Views[key];
                const before     =  VghLantern__DevCheck__StagedPipeline__ReadTyped(path.join(settings.Bundle, recorded.Id + '__' + key + '__.f32'), Float32Array);

                const diff        =  modules.DiffHarness.VghLantern__ProjectedEdges__DiffHarness__Compare('single pass', before, 'staged', view.Segments, { QuantumMm : COMPARE_QUANTUM_MM });
                const exact       =  VghLantern__DevCheck__StagedPipeline__ExactCompare(before, view.Segments);
                const lengthNow   =  VghLantern__DevCheck__StagedPipeline__TotalLength(view.Segments);
                const sameLength  =  VghLantern__DevCheck__StagedPipeline__Figures(lengthNow) === VghLantern__DevCheck__StagedPipeline__Figures(recordedV.TotalLengthMm);
                const allInline   =  !recordedV.IsPooled && !view.IsPooled;
                const sameBytes   =  VghLantern__DevCheck__StagedPipeline__Digest(view.Segments) === recordedV.Sha256;

                run.ViewsCompared++;
                if (diff.IsMatch) run.ViewsMatch++;
                if (exact.Equal) run.ViewsExact++;
                if (sameLength) run.ViewsLength++;
                if (allInline) {
                    run.ViewsInline++;
                    if (sameBytes) run.ViewsInlineBytes++;
                }

                const viewGood  =  diff.IsMatch && exact.Equal && sameLength && (!allInline || sameBytes);
                if (!viewGood) good  =  false;

                notes.push(key + ' ' + view.Stage2Segments + '+' + view.Stage3Segments + '=' + (view.Segments.length / 4)
                    + (diff.IsMatch ? ' no diff' : (' ' + diff.MissingFromB + ' LOST, ' + diff.ExtraInB + ' GAINED'))
                    + (exact.Equal ? ', same bits' : (', NOT THE SAME BITS (' + exact.OnlyA + ' / ' + exact.OnlyB + ')'))
                    + (sameLength ? ', length ' + VghLantern__DevCheck__StagedPipeline__Figures(lengthNow) : (', LENGTH ' + VghLantern__DevCheck__StagedPipeline__Figures(lengthNow) + ' AGAINST ' + VghLantern__DevCheck__StagedPipeline__Figures(recordedV.TotalLengthMm)))
                    + (allInline ? (sameBytes ? ', byte for byte' : ', NOT BYTE FOR BYTE') : ', pooled (order not compared)'));

                if (!diff.IsMatch) {
                    notes.push('    ' + key + ' only in the single pass: ' + diff.ExamplesOnlyA.join('; ') + '; only staged: ' + diff.ExamplesOnlyB.join('; '));
                }
            }

            if (!good) run.Differing.push(entry.Label);

            console.log((good ? '  ok    ' : '  DIFF  ') + entry.Label);
            console.log('        ' + (drawn.CutLines.length / 6) + ' cut lines ' + (sameCutLines ? 'as recorded' : 'NOT AS RECORDED')
                + ' | search ' + (drawn.Report.IntersectionPath || '?')
                + (isWorkerPath ? (' in ' + endWorkers + ' workers, ' + shards.Calls + ' progress calls, last ' + shards.LastDone + ' of ' + shards.LastTotal) : '')
                + promote
                + ' | kept occluders ' + (drawn.KeptBytes / 1048576).toFixed(1) + ' MB');
            console.log('        ' + notes.join(' | '));
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Main
// -----------------------------------------------------------------------------

    // FUNCTION | Read the Config__Stages Numbers as the Pipeline Does
    // ------------------------------------------------------------
    function VghLantern__DevCheck__StagedPipeline__StageSettings(configAccess) {
        const number  =  configAccess.VghLantern__ProjectedEdges__ConfigAccess__RequireNumber;
        const whole   =  configAccess.VghLantern__ProjectedEdges__ConfigAccess__RequireWholeNumber;

        return {
            Stage2   : { SliceMs : number('Stages', 'Stage2.SliceMs', 1), MaxWorkers : whole('Stages', 'Stage2.MaxWorkers', 1) },
            Stage3   : {
                IdleAfterMs : number('Stages', 'Stage3.IdleAfterMs', 0),
                IdleSliceMs : number('Stages', 'Stage3.IdleSliceMs', 1),
                MaxWorkers  : whole('Stages', 'Stage3.MaxWorkers', 1)
            },
            Explicit : { SliceMs : number('Stages', 'Explicit.SliceMs', 1), MaxWorkers : whole('Stages', 'Explicit.MaxWorkers', 1) }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Run the Check
    // ------------------------------------------------------------
    async function VghLantern__DevCheck__StagedPipeline__Main() {
        const settings  =  VghLantern__DevCheck__StagedPipeline__ReadArguments(process.argv);
        VghLantern__DevCheck__NodeHarness__InstallWorker(settings.Workers, 0);

        const booted  =  await VghLantern__DevCheck__NodeHarness__Boot();
        const state   =  booted.State;

        const modules  =  {
            ConfigAccess  : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__ConfigAccess__.mjs'),
            ModelStage    : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__ModelStage__.mjs'),
            Projector     : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__Projector__.mjs'),
            Scheduler     : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__Scheduler__.mjs'),
            IdleWatch     : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__IdleWatch__.mjs'),
            WorkerPool    : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__WorkerPool__.mjs'),
            DiffHarness   : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__DiffHarness__.mjs')
        };

        await modules.ConfigAccess.VghLantern__ProjectedEdges__ConfigAccess__Ready();

        // The preview switch is set on the live section, as the debug console's Set does
        const previewCfg      =  modules.ConfigAccess.VghLantern__ProjectedEdges__ConfigAccess__Section('Preview');
        const performanceCfg  =  modules.ConfigAccess.VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        if (settings.Preview) previewCfg.Enabled  =  (settings.Preview === 'on');

        const isPreviewOn    =  previewCfg.Enabled !== false;
        const stageSettings  =  VghLantern__DevCheck__StagedPipeline__StageSettings(modules.ConfigAccess);

        const options  =  modules.Projector.VghLantern__ProjectedEdges__Projector__BuildOptions();
        if (!options.NeedsIntersectionEdges || !modules.Projector.VghLantern__ProjectedEdges__Projector__IsStaged(options)) {
            throw new Error('This check needs the cpu backend and Projection.IncludeIntersectionEdges true.');
        }

        let lanterns  =  VghLantern__DevCheck__NodeHarness__CollectLanterns(settings);
        if (settings.First > 0) lanterns  =  lanterns.slice(0, settings.First);

        console.log('');
        console.log('Staged pipeline dev check: ' + settings.Mode + ' ' + settings.Bundle
            + ' | preview ' + (isPreviewOn ? 'on' : 'off') + ' | pace ' + settings.Pace + ' | workers ' + settings.Workers
            + (settings.PromoteAt > 0 ? ' | promoted after the search\'s report ' + settings.PromoteAt : '')
            + ' | ' + lanterns.length + ' lantern(s)');
        console.log('Library ' + settings.Library + ' | comparing at ' + COMPARE_QUANTUM_MM + ' mm and ' + LENGTH_FIGURES + ' figures'
            + ' | MinimumEdgesForWorkers ' + options.MinimumEdgesForWorkers + ', clip pool ' + (modules.WorkerPool.VghLantern__ProjectedEdges__WorkerPool__IsSupported() ? 'available' : 'unavailable')
            + ' | stage 2 ' + stageSettings.Stage2.MaxWorkers + ' workers, stage 3 ' + stageSettings.Stage3.MaxWorkers + ', explicit ' + stageSettings.Explicit.MaxWorkers);
        console.log('');

        const run  =  {
            Failures : 0, Drawn : 0, NotDrawn : [], Differing : [], ShardsBad : [],
            ViewsCompared : 0, ViewsMatch : 0, ViewsExact : 0, ViewsLength : 0, ViewsInline : 0, ViewsInlineBytes : 0,
            CutLinesSame : 0, WorkerSearches : 0, PeakKeptBytes : 0,
            PromotesAsked : 0, PromotesGrew : 0, PromotesBad : []
        };

        const check  =  function(label, ok, detail) {
            VghLantern__DevCheck__StagedPipeline__Check(run, label, ok, detail);
        };

        try {
            if (settings.Mode === 'record') {
                await VghLantern__DevCheck__StagedPipeline__Record(settings, lanterns, modules, state, performanceCfg, isPreviewOn, run);
            } else {
                await VghLantern__DevCheck__StagedPipeline__Compare(settings, lanterns, modules, state, stageSettings, isPreviewOn, run);
            }
        } finally {
            modules.WorkerPool.VghLantern__ProjectedEdges__WorkerPool__Dispose();
            modules.WorkerPool.VghLantern__ProjectedEdges__WorkerPool__DisposeIntersect();
        }

        console.log('');
        check('every lantern in the set was drawn', run.NotDrawn.length === 0 && run.Drawn > 0,
            '(' + run.Drawn + ' of ' + lanterns.length + ')' + (run.NotDrawn.length ? ' NOT DRAWN: ' + run.NotDrawn.join(' | ') : ''));

        if (settings.Mode === 'compare') {
            const views  =  run.Drawn * VIEW_KEYS.length;

            check('the cut lines are the recorded ones on every lantern', run.CutLinesSame === run.Drawn, '(' + run.CutLinesSame + ' of ' + run.Drawn + ')');
            check('stage 2 plus stage 3 has no difference at ' + COMPARE_QUANTUM_MM + ' mm from the single pass, all three views of every lantern',
                run.ViewsMatch === views && run.ViewsCompared === views, '(' + run.ViewsMatch + ' of ' + views + ')');
            check('and the same bits, in any order', run.ViewsExact === views, '(' + run.ViewsExact + ' of ' + views + ')');
            check('and the same total length to ' + LENGTH_FIGURES + ' figures', run.ViewsLength === views, '(' + run.ViewsLength + ' of ' + views + ')');
            check('and byte for byte, in the same order, wherever every clip ran inline', run.ViewsInlineBytes === run.ViewsInline,
                '(' + run.ViewsInlineBytes + ' of ' + run.ViewsInline + ' inline views; ' + (views - run.ViewsInline) + ' had a pooled clip, compared by bits only)');
            check('the cut line search reported its progress shard by shard, never backwards, ending at its total',
                run.ShardsBad.length === 0, '(' + run.WorkerSearches + ' worker searches)' + (run.ShardsBad.length ? ' BAD: ' + run.ShardsBad.join(' | ') : ''));
            if (settings.PromoteAt > 0) {
                check('every worker search was promoted part way through and grew past stage 3\'s workers',
                    run.PromotesAsked === run.WorkerSearches && run.PromotesAsked > 0 && run.PromotesBad.length === 0,
                    '(' + run.PromotesGrew + ' of ' + run.WorkerSearches + ' worker searches)' + (run.PromotesBad.length ? ' BAD: ' + run.PromotesBad.join(' | ') : ''));
            }
            check('no lantern differs', run.Differing.length === 0, run.Differing.length ? 'DIFFER: ' + run.Differing.join(' | ') : '');

            console.log('INFO   the occluders stage 2 keeps for stage 3: at most ' + (run.PeakKeptBytes / 1048576).toFixed(1) + ' MB for one lantern (all three views)');
        }

        console.log('');
        console.log(run.Failures === 0 ? 'ALL CHECKS PASSED' : run.Failures + ' CHECK(S) FAILED');
        process.exitCode  =  run.Failures === 0 ? 0 : 1;

        // The pools are shut, so the process should end by itself; this only
        // catches a thread that has not let go.
        setTimeout(function() { process.exit(process.exitCode); }, FORCED_EXIT_MS).unref();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

await VghLantern__DevCheck__StagedPipeline__Main();

// endregion -------------------------------------------------------------------
