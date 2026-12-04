/* =============================================================================
   VGHLANTERN - DEV CHECK | CUT LINES IN WORKERS
   =============================================================================

   FILE       : VghLantern__DevCheck__CutLinesInWorkers__.mjs
   NAMESPACE  : VghLantern
   MODULE     : DevCheck - CutLinesInWorkers
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Prove the cut lines found in the workers give the same drawings
   CREATED    : 04-Dec-2026

   DESCRIPTION:
   - Build 2 of the progressive renderer moved the cut lines between solids
     (the intersection pass) off the main thread. This check holds the new path
     to the pass it replaced, three ways:

       --cutlines          In one process, on the same staged meshes: the worker
                           path against the main thread pass, bit for bit and in
                           the same order, with the same pair counts. A cancel
                           part way through a worker run is staged first.
       --record <folder>   Every lantern drawn the way the app draws it (stage,
                           prime, sample, cut lines, the three views), and the
                           cut lines and the three drawings saved to a folder.
       --compare <folder>  The same again in a fresh process, held to the
                           folder: the cut lines bit for bit, and each drawing
                           through the DiffHarness at 0.001 mm with no
                           difference allowed, and also exactly (the same bits,
                           in any order).

   - Record with the switch off and compare with it on, and the drawings the
     worker path makes are proved against the ones the vendored pass made.
     Compare again with the workers taken away, refused, or dying part way
     through, and the fallback is proved the same way.
   - Record and compare must be separate processes. The vendored pass sorts the
     index of every geometry it builds a tree for, in place, and that order
     reaches the drawing's occluders; a second pass in the same process would
     start from the first one's order, which the app never does.
   - Reads design files; writes only the record folder.

   ---------------------------------------------------------------------------

   USAGE (from the app folder)

       node 60__Dev__WebBuildUtils/VghLantern__DevCheck__CutLinesInWorkers__.mjs --cutlines --switch on
       node ...CutLinesInWorkers__.mjs --record  <folder> --switch off
       node ...CutLinesInWorkers__.mjs --compare <folder> --switch on
       node ...CutLinesInWorkers__.mjs --compare <folder> --switch on --workers none
       node ...CutLinesInWorkers__.mjs --compare <folder> --switch on --workers refuse
       node ...CutLinesInWorkers__.mjs --compare <folder> --switch on --workers fail --fail-at 2

       --switch on|off     Performance.IntersectionsInWorkers for this run; the
                           config file's own value when left out
       --workers MODE      shim (the default), none, refuse or fail: see
                           VghLantern__DevCheck__NodeHarness__.mjs
       --fail-at N         with fail, the message each worker thread dies on
       --library, --job, --lantern, --no-variants   as in the other checks

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.7 - Created (Build 2 of the progressive renderer:
                 the cut lines in the workers, milestones 2 and 3).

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
// REGION | Cut Lines in Workers Dev Check
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Arguments and Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Comparison and the Record Folder
    // ------------------------------------------------------------
    const COMPARE_QUANTUM_MM  =  0.001;                                       // <-- The brief's tolerance. Never loosened.
    const VIEW_KEYS           =  [ 'frontElevation', 'sideElevation', 'plan' ];
    const MANIFEST_NAME       =  'VghLantern__CutLinesRecord__Manifest__.json';
    const RECORD_KIND         =  'VghLantern cut lines in workers record';
    const CANCEL_AFTER_MS     =  25;                                          // <-- Well inside the worker run of any lantern worth staging
    const FORCED_EXIT_MS      =  3000;                                        // <-- Only if a thread is still holding the process open
    const PATH_WORKERS        =  'workers';
    const PATH_MAIN           =  'main thread';
    // ------------------------------------------------------------


    // FUNCTION | Read the Command Line
    // ------------------------------------------------------------
    function VghLantern__DevCheck__CutLinesInWorkers__ReadArguments(argv) {
        const setMode  =  function(target, mode, bundle) {
            if (target.Mode && target.Mode !== mode) throw new Error('Give only one of --cutlines, --record and --compare.');
            target.Mode    =  mode;
            target.Bundle  =  bundle || '';
        };

        const settings  =  VghLantern__DevCheck__NodeHarness__ReadCommonArguments(argv, {
            '--cutlines' : function(target)        { setMode(target, 'cutlines', ''); return false; },
            '--record'   : function(target, value) { setMode(target, 'record', value); return true; },
            '--compare'  : function(target, value) { setMode(target, 'compare', value); return true; },
            '--switch'   : function(target, value) { target.Switch   =  value; return true; },
            '--workers'  : function(target, value) { target.Workers  =  value; return true; },
            '--fail-at'  : function(target, value) { target.FailAt   =  Number(value); return true; }
        });

        if (!settings.Mode) throw new Error('Give one of --cutlines, --record <folder> or --compare <folder>.');
        if (settings.Mode !== 'cutlines' && !settings.Bundle) throw new Error('--' + settings.Mode + ' needs a folder.');

        if (settings.Switch === undefined) settings.Switch  =  '';
        if (settings.Switch !== '' && settings.Switch !== 'on' && settings.Switch !== 'off') {
            throw new Error('--switch takes on or off.');
        }

        if (settings.Workers === undefined) settings.Workers  =  'shim';
        if ([ 'shim', 'none', 'refuse', 'fail' ].indexOf(settings.Workers) < 0) {
            throw new Error('--workers takes shim, none, refuse or fail.');
        }

        if (settings.FailAt === undefined) settings.FailAt  =  2;
        if (!(settings.FailAt >= 1)) throw new Error('--fail-at takes a message number from 1.');

        return settings;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Record One Check's Verdict
    // ------------------------------------------------------------
    function VghLantern__DevCheck__CutLinesInWorkers__Check(run, label, ok, detail) {
        console.log((ok ? 'PASS ' : 'FAIL ') + ' ' + label + (detail ? '  ' + detail : ''));
        if (!ok) run.Failures++;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Error's First Lines, for a Report Line
    // ------------------------------------------------------------
    function VghLantern__DevCheck__CutLinesInWorkers__Describe(error) {
        if (error && error.stack) return error.stack.split('\n').slice(0, 3).join(' / ');
        return String(error);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Buffers, Digests and the Exact Comparison
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Typed Array's Bytes, as a Buffer Over the Same Memory
    // ------------------------------------------------------------
    function VghLantern__DevCheck__CutLinesInWorkers__Bytes(typed) {
        return Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The SHA-256 of a Typed Array's Bytes
    // ------------------------------------------------------------
    function VghLantern__DevCheck__CutLinesInWorkers__Digest(typed) {
        return crypto.createHash('sha256').update(VghLantern__DevCheck__CutLinesInWorkers__Bytes(typed)).digest('hex');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write a Typed Array to a File, Byte for Byte
    // ------------------------------------------------------------
    function VghLantern__DevCheck__CutLinesInWorkers__WriteTyped(file, typed) {
        fs.writeFileSync(file, VghLantern__DevCheck__CutLinesInWorkers__Bytes(typed));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a File Back as a Typed Array
    // ------------------------------------------------------------
    // Copied into an ArrayBuffer of its own: a Buffer may sit at any offset in a
    // shared pool, and a Float64Array cannot start at an odd one.
    function VghLantern__DevCheck__CutLinesInWorkers__ReadTyped(file, TypedKind) {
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
    // fixed order first so a line drawn either way round is the same line. The
    // clip pool collects its slices in the order the workers finish, so a
    // drawing's segment ORDER differs from run to run by design; its contents do
    // not. Stricter than the DiffHarness quantum, and reported beside it.
    function VghLantern__DevCheck__CutLinesInWorkers__ExactCompare(segmentsA, segmentsB) {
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

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Drawing a Lantern the Way the App Does
// -----------------------------------------------------------------------------

    // FUNCTION | Stage, Prime, Sample, Cut Lines and the Three Views
    // ------------------------------------------------------------
    // The Pipeline's order (GetLantern, then RenderOne for each view) without its
    // caches or its interface: ModelStage Build, PrimeBoundsTrees, then the
    // Projector's PrepareSample, PrepareIntersections with a slicer, and Project
    // for each view. The cut lines go through ExtractIntersectionEdges, so the
    // switch, the workers and the fallback all decide exactly as they do in use.
    async function VghLantern__DevCheck__CutLinesInWorkers__DrawLantern(entry, modules, state, performanceCfg) {
        const solved  =  VghLantern__DevCheck__NodeHarness__Solve(entry, state, 'CutLinesInWorkersDevCheck');
        const stage   =  await modules.ModelStage.VghLantern__ProjectedEdges__ModelStage__Build(solved.Skeleton, solved.BarSet, solved.Lantern);

        const primedAt  =  performance.now();
        const bvhCount  =  await modules.ModelStage.VghLantern__ProjectedEdges__ModelStage__PrimeBoundsTrees(stage, performanceCfg.YieldEveryMs);
        const primeMs   =  performance.now() - primedAt;

        const options     =  modules.Projector.VghLantern__ProjectedEdges__Projector__BuildOptions();
        const controller  =  new AbortController();
        const prepared    =  modules.Projector.VghLantern__ProjectedEdges__Projector__PrepareSample(stage, null);

        await modules.Projector.VghLantern__ProjectedEdges__Projector__PrepareIntersections(
            prepared, options, modules.Scheduler.VghLantern__ProjectedEdges__Scheduler__CreateSlicer(options.YieldEveryMs, controller.signal), null
        );

        const views    =  {};
        let   viewsMs  =  0;

        for (let v = 0; v < VIEW_KEYS.length; v++) {
            const viewAt      =  performance.now();
            const projection  =  await modules.Projector.VghLantern__ProjectedEdges__Projector__Project(
                prepared, stage, VIEW_KEYS[v], options, { AbortSignal : controller.signal, OnPhase : null }
            );
            viewsMs  +=  performance.now() - viewAt;
            views[VIEW_KEYS[v]]  =  projection.Segments;
        }

        return {
            CutLines  : prepared.IntersectionEdges,
            Report    : prepared.Report,
            BvhCount  : bvhCount,
            PrimeMs   : primeMs,
            ViewsMs   : viewsMs,
            Views     : views
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Count Which Path a Lantern's Cut Lines Took
    // ------------------------------------------------------------
    function VghLantern__DevCheck__CutLinesInWorkers__NotePath(run, label, report) {
        const taken  =  report.IntersectionPath || '(not reported)';
        run.Paths[taken]  =  (run.Paths[taken] || 0) + 1;

        if (report.IntersectionFallback) run.Fallbacks.push(label + ': ' + report.IntersectionFallback);
        return taken;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Report Line About the Worker Run, When There Was One
    // ------------------------------------------------------------
    function VghLantern__DevCheck__CutLinesInWorkers__WorkerLine(report) {
        if (report.IntersectionPath !== PATH_WORKERS) return '';

        return ' | ' + report.IntersectionWorkers + ' workers, ' + report.IntersectionShards + ' shards'
            + ', copied ' + (report.IntersectionCopyBytes / 1048576).toFixed(1) + ' MB in ' + report.IntersectionCopyMs + ' ms'
            + ', plan ' + report.IntersectionPlanMs + ' ms, find ' + report.IntersectionFindMs + ' ms'
            + ' (longest shard ' + report.IntersectionLongestMs + ' ms, busy ' + report.IntersectionBusyMs + ' ms, trees ' + report.IntersectionTreesMs + ' ms)'
            + ', place ' + report.IntersectionPlaceMs + ' ms';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Three Modes
// -----------------------------------------------------------------------------

    // FUNCTION | Record: Draw Every Lantern and Save the Cut Lines and Drawings
    // ------------------------------------------------------------
    async function VghLantern__DevCheck__CutLinesInWorkers__Record(settings, lanterns, modules, state, performanceCfg, run) {
        fs.mkdirSync(settings.Bundle, { recursive : true });
        if (fs.existsSync(path.join(settings.Bundle, MANIFEST_NAME))) {
            throw new Error('There is a record in ' + settings.Bundle + ' already: give an empty folder.');
        }

        const manifest  =  {
            Kind      : RECORD_KIND,
            Created   : new Date().toISOString(),
            Switch    : performanceCfg.IntersectionsInWorkers,
            Workers   : settings.Workers,
            QuantumMm : COMPARE_QUANTUM_MM,
            Lanterns  : []
        };

        for (let n = 0; n < lanterns.length; n++) {
            const entry  =  lanterns[n];
            const id     =  'L' + String(n + 1).padStart(3, '0');

            let drawn;
            try {
                drawn  =  await VghLantern__DevCheck__CutLinesInWorkers__DrawLantern(entry, modules, state, performanceCfg);
            } catch (drawError) {
                run.NotDrawn.push(entry.Label + ': ' + VghLantern__DevCheck__CutLinesInWorkers__Describe(drawError));
                console.log('  NOT DRAWN  ' + entry.Label + '  ' + VghLantern__DevCheck__CutLinesInWorkers__Describe(drawError));
                continue;
            }
            run.Drawn++;

            const taken  =  VghLantern__DevCheck__CutLinesInWorkers__NotePath(run, entry.Label, drawn.Report);

            VghLantern__DevCheck__CutLinesInWorkers__WriteTyped(path.join(settings.Bundle, id + '__CutLines__.f64'), drawn.CutLines);

            const views  =  {};
            for (let v = 0; v < VIEW_KEYS.length; v++) {
                const segments  =  drawn.Views[VIEW_KEYS[v]];
                VghLantern__DevCheck__CutLinesInWorkers__WriteTyped(path.join(settings.Bundle, id + '__' + VIEW_KEYS[v] + '__.f32'), segments);
                views[VIEW_KEYS[v]]  =  { Segments : segments.length / 4, Sha256 : VghLantern__DevCheck__CutLinesInWorkers__Digest(segments) };
            }

            manifest.Lanterns.push({
                Id             : id,
                Label          : entry.Label,
                Path           : taken,
                Fallback       : drawn.Report.IntersectionFallback || '',
                CutLines       : { Lines : drawn.CutLines.length / 6, Sha256 : VghLantern__DevCheck__CutLinesInWorkers__Digest(drawn.CutLines) },
                Pairs          : { Tested : drawn.Report.PairsTested, Skipped : drawn.Report.PairsSkipped, SelfReused : drawn.Report.SelfReused },
                BvhCount       : drawn.BvhCount,
                PrimeMs        : Math.round(drawn.PrimeMs),
                IntersectionMs : drawn.Report.IntersectionMs,
                ViewsMs        : Math.round(drawn.ViewsMs),
                Views          : views
            });

            run.PrimeMs         +=  drawn.PrimeMs;
            run.IntersectionMs  +=  drawn.Report.IntersectionMs;
            run.ViewsMs         +=  drawn.ViewsMs;

            console.log('  saved ' + id + '  ' + entry.Label);
            console.log('        ' + taken + ' | pairs ' + drawn.Report.PairsTested + ' tested, ' + drawn.Report.PairsSkipped + ' skipped, self reused ' + drawn.Report.SelfReused
                + ' | ' + (drawn.CutLines.length / 6) + ' cut lines in ' + drawn.Report.IntersectionMs + ' ms (prime ' + Math.round(drawn.PrimeMs) + ' ms, ' + drawn.BvhCount + ' trees)'
                + ' | views ' + VIEW_KEYS.map(function(key) { return views[key].Segments; }).join(' / ') + ' segments in ' + Math.round(drawn.ViewsMs) + ' ms'
                + VghLantern__DevCheck__CutLinesInWorkers__WorkerLine(drawn.Report)
                + (drawn.Report.IntersectionFallback ? ' | FELL BACK: ' + drawn.Report.IntersectionFallback : ''));
        }

        fs.writeFileSync(path.join(settings.Bundle, MANIFEST_NAME), JSON.stringify(manifest, null, 2) + '\n');
        console.log('');
        console.log('Record written: ' + path.join(settings.Bundle, MANIFEST_NAME));
    }
    // ------------------------------------------------------------


    // FUNCTION | Compare: Draw Every Lantern Again and Hold It to the Record
    // ------------------------------------------------------------
    async function VghLantern__DevCheck__CutLinesInWorkers__Compare(settings, lanterns, modules, state, performanceCfg, run, worldPerMm) {
        const manifest  =  JSON.parse(fs.readFileSync(path.join(settings.Bundle, MANIFEST_NAME), 'utf8'));
        if (manifest.Kind !== RECORD_KIND) throw new Error(settings.Bundle + ' does not hold a cut lines record.');

        console.log('Held to the record of ' + manifest.Created + ' (switch ' + (manifest.Switch ? 'on' : 'off') + ', workers ' + manifest.Workers + ')');
        console.log('');

        VghLantern__DevCheck__CutLinesInWorkers__Check(run, 'the record holds the same lanterns, in the same order',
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
                drawn  =  await VghLantern__DevCheck__CutLinesInWorkers__DrawLantern(entry, modules, state, performanceCfg);
            } catch (drawError) {
                run.NotDrawn.push(entry.Label + ': ' + VghLantern__DevCheck__CutLinesInWorkers__Describe(drawError));
                console.log('  NOT DRAWN  ' + entry.Label + '  ' + VghLantern__DevCheck__CutLinesInWorkers__Describe(drawError));
                continue;
            }
            run.Drawn++;

            const taken  =  VghLantern__DevCheck__CutLinesInWorkers__NotePath(run, entry.Label, drawn.Report);

            // The cut lines: bit for bit, in the same order, and the same pairs walked
            const before  =  VghLantern__DevCheck__CutLinesInWorkers__ReadTyped(path.join(settings.Bundle, recorded.Id + '__CutLines__.f64'), Float64Array);
            const lines   =  modules.DiffHarness.VghLantern__ProjectedEdges__DiffHarness__CompareLines(
                'record', before, 'this run', drawn.CutLines, { QuantumMm : COMPARE_QUANTUM_MM, WorldUnitsPerMm : worldPerMm }
            );
            const samePairs  =  recorded.Pairs.Tested === drawn.Report.PairsTested &&
                                recorded.Pairs.Skipped === drawn.Report.PairsSkipped &&
                                recorded.Pairs.SelfReused === drawn.Report.SelfReused;

            // The drawings: no difference at the quantum, and exactly the same bits
            const viewNotes  =  [];
            let   viewsMatch =  true;
            let   viewsExact =  true;

            for (let v = 0; v < VIEW_KEYS.length; v++) {
                const key        =  VIEW_KEYS[v];
                const recordedV  =  VghLantern__DevCheck__CutLinesInWorkers__ReadTyped(path.join(settings.Bundle, recorded.Id + '__' + key + '__.f32'), Float32Array);
                const segments   =  drawn.Views[key];

                const diff   =  modules.DiffHarness.VghLantern__ProjectedEdges__DiffHarness__Compare('record', recordedV, 'this run', segments, { QuantumMm : COMPARE_QUANTUM_MM });
                const exact  =  VghLantern__DevCheck__CutLinesInWorkers__ExactCompare(recordedV, segments);

                if (!diff.IsMatch) viewsMatch  =  false;
                if (!exact.Equal) viewsExact  =  false;
                if (diff.IsMatch) run.ViewsIdentical++;
                if (exact.Equal) run.ViewsExact++;
                run.ViewsCompared++;

                viewNotes.push(key + ' ' + diff.SegmentsB + (diff.IsMatch ? ' IDENTICAL' : (' ' + diff.MissingFromB + ' LOST, ' + diff.ExtraInB + ' GAINED')) + (exact.Equal ? ', exact' : (', NOT EXACT (' + exact.OnlyA + ' / ' + exact.OnlyB + ')')));

                if (!diff.IsMatch) {
                    viewNotes.push('    ' + key + ' length drift ' + (diff.LengthDrift * 100).toFixed(6) + ' percent; only in the record: ' + diff.ExamplesOnlyA.join('; ') + '; only in this run: ' + diff.ExamplesOnlyB.join('; '));
                }
            }

            run.PrimeMs         +=  drawn.PrimeMs;
            run.IntersectionMs  +=  drawn.Report.IntersectionMs;
            run.ViewsMs         +=  drawn.ViewsMs;
            run.RecordPrimeMs         +=  recorded.PrimeMs;
            run.RecordIntersectionMs  +=  recorded.IntersectionMs;
            run.RecordViewsMs         +=  recorded.ViewsMs;
            if (lines.IsBitIdentical) run.LinesIdentical++;

            const good  =  lines.IsMatch && lines.IsBitIdentical && samePairs && viewsMatch && viewsExact;
            if (!good) run.Differing.push(entry.Label);

            console.log((good ? '  ok    ' : '  DIFF  ') + entry.Label);
            console.log('        ' + taken + ' | pairs ' + drawn.Report.PairsTested + ' tested, ' + drawn.Report.PairsSkipped + ' skipped, self reused ' + drawn.Report.SelfReused
                + (samePairs ? '' : ' (RECORD ' + recorded.Pairs.Tested + ' / ' + recorded.Pairs.Skipped + ' / ' + recorded.Pairs.SelfReused + ')')
                + ' | ' + lines.LinesB + ' cut lines, ' + (lines.IsBitIdentical ? 'bit for bit' : (lines.IsMatch ? 'SAME LINES, NOT THE SAME BITS OR ORDER' : (lines.MissingFromB + ' LOST, ' + lines.ExtraInB + ' GAINED')))
                + ' | ' + drawn.Report.IntersectionMs + ' ms (record ' + recorded.IntersectionMs + ' ms), prime ' + Math.round(drawn.PrimeMs) + ' ms (record ' + recorded.PrimeMs + ' ms)'
                + VghLantern__DevCheck__CutLinesInWorkers__WorkerLine(drawn.Report)
                + (drawn.Report.IntersectionFallback ? ' | FELL BACK: ' + drawn.Report.IntersectionFallback : ''));
            console.log('        ' + viewNotes.join(' | '));

            if (!lines.IsMatch) {
                console.log('        cut lines only in the record: ' + lines.ExamplesOnlyA.join('; '));
                console.log('        cut lines only in this run:   ' + lines.ExamplesOnlyB.join('; '));
            }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Stage a Cancel Part Way Through a Worker Run
    // ------------------------------------------------------------
    // The slicer's signal is aborted a few milliseconds in, as an edit abandons a
    // render. The run must reject with an AbortError, write nothing to the self
    // cache it was given, and leave the intersect pool switched on for the next.
    async function VghLantern__DevCheck__CutLinesInWorkers__StageCancel(meshes, modules) {
        const cache       =  new WeakMap();
        const controller  =  new AbortController();
        const slicer      =  modules.Scheduler.VghLantern__ProjectedEdges__Scheduler__CreateSlicer(1, controller.signal);
        const timer       =  setTimeout(function() { controller.abort(); }, CANCEL_AFTER_MS);

        let   outcome    =  'ran to the end before the cancel';
        const startedAt  =  performance.now();

        try {
            await modules.EdgeExtractor.VghLantern__ProjectedEdges__EdgeExtractor__ExtractInWorkers(meshes, slicer, {}, cache);
        } catch (cancelError) {
            outcome  =  (cancelError && cancelError.name === 'AbortError')
                ? 'cancelled'
                : ('failed: ' + VghLantern__DevCheck__CutLinesInWorkers__Describe(cancelError));
        }

        const stoppedMs  =  performance.now() - startedAt;
        clearTimeout(timer);

        let untouched  =  true;
        for (let i = 0; i < meshes.length; i++) {
            if (cache.get(meshes[i].geometry) !== undefined) untouched  =  false;
        }

        return {
            Outcome        : outcome,
            StoppedMs      : stoppedMs,
            CacheUntouched : untouched,
            PoolStillOn    : modules.WorkerPool.VghLantern__ProjectedEdges__WorkerPool__IsIntersectSupported()
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Cut Lines: the Worker Path Against the Main Thread, In Process
    // ------------------------------------------------------------
    // Both on the same sampled meshes, each with a fresh self cache, the workers
    // first: they copy the geometry before the main thread pass sorts any index.
    async function VghLantern__DevCheck__CutLinesInWorkers__CutLines(settings, lanterns, modules, state, performanceCfg, run, worldPerMm) {
        let cancel  =  null;

        for (let n = 0; n < lanterns.length; n++) {
            const entry  =  lanterns[n];

            let meshes;
            try {
                const solved  =  VghLantern__DevCheck__NodeHarness__Solve(entry, state, 'CutLinesInWorkersDevCheck');
                const stage   =  await modules.ModelStage.VghLantern__ProjectedEdges__ModelStage__Build(solved.Skeleton, solved.BarSet, solved.Lantern);
                await modules.ModelStage.VghLantern__ProjectedEdges__ModelStage__PrimeBoundsTrees(stage, performanceCfg.YieldEveryMs);
                meshes  =  modules.StageSampler.VghLantern__ProjectedEdges__StageSampler__Sample(stage).Meshes;
            } catch (stageError) {
                run.NotDrawn.push(entry.Label + ': ' + VghLantern__DevCheck__CutLinesInWorkers__Describe(stageError));
                console.log('  NOT STAGED  ' + entry.Label + '  ' + VghLantern__DevCheck__CutLinesInWorkers__Describe(stageError));
                continue;
            }
            run.Drawn++;

            const slicer  =  function() {
                return modules.Scheduler.VghLantern__ProjectedEdges__Scheduler__CreateSlicer(performanceCfg.YieldEveryMs);
            };

            try {
                // The cancel, once, on the first lantern; then a run that must still be right
                if (!cancel) {
                    cancel  =  await VghLantern__DevCheck__CutLinesInWorkers__StageCancel(meshes, modules);

                    const afterCancel  =  await modules.EdgeExtractor.VghLantern__ProjectedEdges__EdgeExtractor__ExtractInWorkers(meshes, slicer(), {}, new WeakMap());
                    const reference    =  await modules.EdgeExtractor.VghLantern__ProjectedEdges__EdgeExtractor__ExtractOnMainThread(meshes, slicer(), {}, new WeakMap());
                    const recheck      =  modules.DiffHarness.VghLantern__ProjectedEdges__DiffHarness__CompareLines(
                        'after the cancel', afterCancel, 'main thread', reference, { QuantumMm : COMPARE_QUANTUM_MM, WorldUnitsPerMm : worldPerMm }
                    );
                    cancel.NextRunIdentical  =  recheck.IsBitIdentical;

                    console.log('  cancel  ' + entry.Label + ': ' + cancel.Outcome + ' after ' + Math.round(cancel.StoppedMs) + ' ms (asked at ' + CANCEL_AFTER_MS + ' ms)'
                        + ', self cache ' + (cancel.CacheUntouched ? 'untouched' : 'WRITTEN')
                        + ', pool ' + (cancel.PoolStillOn ? 'still on' : 'SWITCHED OFF')
                        + ', the next run ' + (recheck.IsBitIdentical ? 'bit for bit' : 'DIFFERENT'));
                }

                const workersReport  =  {};
                const workersAt      =  performance.now();
                const workerLines    =  await modules.EdgeExtractor.VghLantern__ProjectedEdges__EdgeExtractor__ExtractInWorkers(meshes, slicer(), workersReport, new WeakMap());
                const workersMs      =  performance.now() - workersAt;

                const mainReport  =  {};
                const mainAt      =  performance.now();
                const mainLines   =  await modules.EdgeExtractor.VghLantern__ProjectedEdges__EdgeExtractor__ExtractOnMainThread(meshes, slicer(), mainReport, new WeakMap());
                const mainMs      =  performance.now() - mainAt;

                const compared  =  modules.DiffHarness.VghLantern__ProjectedEdges__DiffHarness__CompareLines(
                    'workers', workerLines, 'main thread', mainLines, { QuantumMm : COMPARE_QUANTUM_MM, WorldUnitsPerMm : worldPerMm }
                );
                const samePairs  =  workersReport.PairsTested === mainReport.PairsTested &&
                                    workersReport.PairsSkipped === mainReport.PairsSkipped &&
                                    workersReport.SelfReused === mainReport.SelfReused;

                run.WorkersMs     +=  workersMs;
                run.MainMs        +=  mainMs;
                run.CopyBytes     +=  workersReport.IntersectionCopyBytes;
                run.CopyMs        +=  workersReport.IntersectionCopyMs;
                run.LongestShard   =  Math.max(run.LongestShard, workersReport.IntersectionLongestMs);
                if (compared.IsBitIdentical) run.LinesIdentical++;

                const good  =  compared.IsMatch && compared.IsBitIdentical && samePairs;
                if (!good) run.Differing.push(entry.Label);

                console.log((good ? '  ok    ' : '  DIFF  ') + entry.Label);
                console.log('        meshes ' + meshes.length + ' | pairs ' + workersReport.PairsTested + ' tested, ' + workersReport.PairsSkipped + ' skipped, self reused ' + workersReport.SelfReused
                    + (samePairs ? '' : ' (MAIN THREAD ' + mainReport.PairsTested + ' / ' + mainReport.PairsSkipped + ' / ' + mainReport.SelfReused + ')')
                    + ' | ' + compared.LinesA + ' cut lines, ' + (compared.IsBitIdentical ? 'bit for bit' : (compared.IsMatch ? 'SAME LINES, NOT THE SAME BITS OR ORDER' : (compared.MissingFromB + ' LOST, ' + compared.ExtraInB + ' GAINED')))
                    + ' | ' + Math.round(workersMs) + ' ms workers, ' + Math.round(mainMs) + ' ms main thread'
                    + VghLantern__DevCheck__CutLinesInWorkers__WorkerLine(workersReport));

                if (!compared.IsMatch) {
                    console.log('        only in the workers:     ' + compared.ExamplesOnlyA.join('; '));
                    console.log('        only in the main thread: ' + compared.ExamplesOnlyB.join('; '));
                }
            } catch (passError) {
                run.Differing.push(entry.Label + ': ' + VghLantern__DevCheck__CutLinesInWorkers__Describe(passError));
                console.log('  FAILED  ' + entry.Label + '  ' + VghLantern__DevCheck__CutLinesInWorkers__Describe(passError));
            }
        }

        return cancel;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Verdicts and Main
// -----------------------------------------------------------------------------

    // FUNCTION | Which Path Every Lantern Should Have Taken, Checked
    // ------------------------------------------------------------
    // A compare that never ran the worker path proves nothing about it, and a
    // fallback test in which nothing fell back has not tested the fallback.
    function VghLantern__DevCheck__CutLinesInWorkers__CheckPaths(settings, switchOn, run) {
        const workers   =  run.Paths[PATH_WORKERS] || 0;
        const main      =  run.Paths[PATH_MAIN] || 0;
        const detail    =  '(workers ' + workers + ', main thread ' + main + ', fallbacks ' + run.Fallbacks.length + ')';

        if (!switchOn) {
            VghLantern__DevCheck__CutLinesInWorkers__Check(run, 'switch off: every lantern took the main thread pass, nothing fell back',
                main === run.Drawn && run.Fallbacks.length === 0, detail);
            return;
        }

        if (settings.Workers === 'shim') {
            VghLantern__DevCheck__CutLinesInWorkers__Check(run, 'switch on: every lantern took the worker path, nothing fell back',
                workers === run.Drawn && run.Fallbacks.length === 0, detail);
            return;
        }

        if (settings.Workers === 'none') {
            VghLantern__DevCheck__CutLinesInWorkers__Check(run, 'switch on, no Worker here: every lantern took the main thread pass without trying the workers',
                main === run.Drawn && run.Fallbacks.length === 0, detail);
            return;
        }

        VghLantern__DevCheck__CutLinesInWorkers__Check(run, 'switch on, workers ' + (settings.Workers === 'refuse' ? 'refused' : 'dying on message ' + settings.FailAt) + ': the cut lines fell back to the main thread',
            run.Fallbacks.length > 0 && (workers + main) === run.Drawn, detail);

        if (settings.Workers === 'refuse') {
            VghLantern__DevCheck__CutLinesInWorkers__Check(run, 'and once refused, the workers were not tried again (every lantern on the main thread, one fallback)',
                main === run.Drawn && run.Fallbacks.length === 1, detail);
        }

        for (let i = 0; i < run.Fallbacks.length && i < 3; i++) console.log('       fell back: ' + run.Fallbacks[i]);
    }
    // ------------------------------------------------------------


    // FUNCTION | Run the Check
    // ------------------------------------------------------------
    async function VghLantern__DevCheck__CutLinesInWorkers__Main() {
        const settings  =  VghLantern__DevCheck__CutLinesInWorkers__ReadArguments(process.argv);
        VghLantern__DevCheck__NodeHarness__InstallWorker(settings.Workers, settings.FailAt);

        const booted  =  await VghLantern__DevCheck__NodeHarness__Boot();
        const state   =  booted.State;

        const modules  =  {
            ConfigAccess  : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__ConfigAccess__.mjs'),
            ModelStage    : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__ModelStage__.mjs'),
            StageSampler  : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__StageSampler__.mjs'),
            EdgeExtractor : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__EdgeExtractor__.mjs'),
            Projector     : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__Projector__.mjs'),
            Scheduler     : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__Scheduler__.mjs'),
            WorkerPool    : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__WorkerPool__.mjs'),
            DiffHarness   : await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__DiffHarness__.mjs')
        };

        await modules.ConfigAccess.VghLantern__ProjectedEdges__ConfigAccess__Ready();

        // The switch is set on the live section, as the debug console's Set does
        const performanceCfg  =  modules.ConfigAccess.VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        if (settings.Switch) performanceCfg.IntersectionsInWorkers  =  (settings.Switch === 'on');

        if (typeof performanceCfg.IntersectionsInWorkers !== 'boolean') {
            throw new Error('Performance.IntersectionsInWorkers is not true or false in Na__ProjectedEdges__Config.json.');
        }

        const options  =  modules.Projector.VghLantern__ProjectedEdges__Projector__BuildOptions();
        if (!options.NeedsIntersectionEdges) {
            throw new Error('This check needs the cpu backend and Projection.IncludeIntersectionEdges true.');
        }

        const switchOn    =  performanceCfg.IntersectionsInWorkers === true;
        const worldPerMm  =  options.ScaleDivisor;
        const lanterns    =  VghLantern__DevCheck__NodeHarness__CollectLanterns(settings);

        console.log('');
        console.log('Cut lines in workers dev check: ' + settings.Mode + (settings.Bundle ? ' ' + settings.Bundle : '')
            + ' | switch ' + (switchOn ? 'on' : 'off') + ' | workers ' + settings.Workers + (settings.Workers === 'fail' ? ' (die on message ' + settings.FailAt + ')' : '')
            + ' | ' + lanterns.length + ' lantern(s)');
        console.log('Library ' + settings.Library + ' | world units per mm ' + worldPerMm + ' | comparing at ' + COMPARE_QUANTUM_MM + ' mm'
            + ' | hardware threads ' + ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : '?') + ', MaxWorkers ' + performanceCfg.MaxWorkers
            + ', IntersectShardsPerWorker ' + performanceCfg.IntersectShardsPerWorker);
        console.log('');

        const run  =  {
            Failures : 0, Drawn : 0, NotDrawn : [], Differing : [], Paths : {}, Fallbacks : [],
            PrimeMs : 0, IntersectionMs : 0, ViewsMs : 0,
            RecordPrimeMs : 0, RecordIntersectionMs : 0, RecordViewsMs : 0,
            LinesIdentical : 0, ViewsIdentical : 0, ViewsExact : 0, ViewsCompared : 0,
            WorkersMs : 0, MainMs : 0, CopyBytes : 0, CopyMs : 0, LongestShard : 0
        };

        const check  =  function(label, ok, detail) {
            VghLantern__DevCheck__CutLinesInWorkers__Check(run, label, ok, detail);
        };

        let cancel  =  null;

        try {
            if (settings.Mode === 'cutlines') {
                cancel  =  await VghLantern__DevCheck__CutLinesInWorkers__CutLines(settings, lanterns, modules, state, performanceCfg, run, worldPerMm);
            } else if (settings.Mode === 'record') {
                await VghLantern__DevCheck__CutLinesInWorkers__Record(settings, lanterns, modules, state, performanceCfg, run);
            } else {
                await VghLantern__DevCheck__CutLinesInWorkers__Compare(settings, lanterns, modules, state, performanceCfg, run, worldPerMm);
            }
        } finally {
            modules.WorkerPool.VghLantern__ProjectedEdges__WorkerPool__Dispose();
            modules.WorkerPool.VghLantern__ProjectedEdges__WorkerPool__DisposeIntersect();
        }

        console.log('');
        check('every lantern in the set was drawn', run.NotDrawn.length === 0 && run.Drawn > 0,
            '(' + run.Drawn + ' of ' + lanterns.length + ')' + (run.NotDrawn.length ? ' NOT DRAWN: ' + run.NotDrawn.join(' | ') : ''));

        if (settings.Mode === 'cutlines') {
            check('a cancel part way through stops the worker run, writes nothing to the self cache and leaves the pool on',
                !!cancel && cancel.Outcome === 'cancelled' && cancel.CacheUntouched && cancel.PoolStillOn,
                cancel ? '(' + cancel.Outcome + ' after ' + Math.round(cancel.StoppedMs) + ' ms)' : '(no lantern to stage it on)');
            check('and the run after the cancel gives the main thread pass\'s cut lines bit for bit',
                !!cancel && cancel.NextRunIdentical === true);
            check('the worker path gives the main thread pass\'s cut lines bit for bit, in the same order, with the same pairs, on every lantern',
                run.Differing.length === 0 && run.LinesIdentical === run.Drawn,
                '(' + run.LinesIdentical + ' of ' + run.Drawn + ')' + (run.Differing.length ? ' DIFFER: ' + run.Differing.join(' | ') : ''));
            console.log('INFO   whole set: ' + Math.round(run.WorkersMs) + ' ms in the workers against ' + Math.round(run.MainMs) + ' ms on the main thread'
                + ' (both on the primed index; the workers build their own trees)'
                + '; copied ' + (run.CopyBytes / 1048576).toFixed(1) + ' MB in ' + Math.round(run.CopyMs) + ' ms; longest shard ' + Math.round(run.LongestShard) + ' ms');
        } else {
            VghLantern__DevCheck__CutLinesInWorkers__CheckPaths(settings, switchOn, run);
        }

        if (settings.Mode === 'compare') {
            check('the cut lines match the record bit for bit, in the same order, with the same pairs, and every drawing has no difference at ' + COMPARE_QUANTUM_MM + ' mm and the same bits',
                run.Differing.length === 0, run.Differing.length ? 'DIFFER: ' + run.Differing.join(' | ') : '');
            check('cut lines bit for bit on every lantern', run.LinesIdentical === run.Drawn, '(' + run.LinesIdentical + ' of ' + run.Drawn + ')');
            check('drawings with no difference at ' + COMPARE_QUANTUM_MM + ' mm, all three views of every lantern', run.ViewsIdentical === run.ViewsCompared && run.ViewsCompared === run.Drawn * VIEW_KEYS.length,
                '(' + run.ViewsIdentical + ' of ' + run.ViewsCompared + ')');
            check('drawings exactly the same bits (in any order), all three views of every lantern', run.ViewsExact === run.ViewsCompared && run.ViewsCompared === run.Drawn * VIEW_KEYS.length,
                '(' + run.ViewsExact + ' of ' + run.ViewsCompared + ')');
            console.log('INFO   whole set: cut lines ' + Math.round(run.IntersectionMs) + ' ms (record ' + Math.round(run.RecordIntersectionMs) + ' ms)'
                + ', prime ' + Math.round(run.PrimeMs) + ' ms (record ' + Math.round(run.RecordPrimeMs) + ' ms)'
                + ', views ' + Math.round(run.ViewsMs) + ' ms (record ' + Math.round(run.RecordViewsMs) + ' ms)');
        }

        if (settings.Mode === 'record') {
            console.log('INFO   whole set: cut lines ' + Math.round(run.IntersectionMs) + ' ms, prime ' + Math.round(run.PrimeMs) + ' ms, views ' + Math.round(run.ViewsMs) + ' ms');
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

await VghLantern__DevCheck__CutLinesInWorkers__Main();

// endregion -------------------------------------------------------------------
