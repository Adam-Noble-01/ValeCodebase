/* =============================================================================
   VGHLANTERN - DEV CHECK | INTERSECT KERNEL
   =============================================================================

   FILE       : VghLantern__DevCheck__IntersectKernel__.mjs
   NAMESPACE  : VghLantern
   MODULE     : DevCheck - IntersectKernel
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Prove the import free cut line kernel gives the vendored pass's lines
   CREATED    : 04-Dec-2026

   DESCRIPTION:
   - Stages real lanterns headless in Node, exactly as the projection pipeline
     stages them (ModelStage__Build, PrimeBoundsTrees, StageSampler__Sample), then
     finds the cut lines twice on the very same meshes:

       VENDORED   EdgeExtractor__ExtractOnMainThread, the shipped pass (what
                  ExtractIntersectionEdges runs whenever the workers do not), which
                  hands each pair to three-edge-projection's
                  generateIntersectionEdges over three-mesh-bvh trees.

       KERNEL     the same pair loop (the same world boxes, the same skips, the
                  same self cache per geometry, the same transforms) with each pair
                  answered by IntersectKernel over FlatBvh__BuildCentreSplit trees.

   - Each geometry's positions and index are copied the FIRST time the check sees
     it, before anything primes a bounds tree: three-mesh-bvh reorders the index it
     is built over, and a shared component geometry (a finial) is reused by later
     lanterns, so a later copy would start from an already sorted order.

   ---------------------------------------------------------------------------

   WHAT IS ASSERTED, PER LANTERN

     SAME LINES     The two outputs are the same multiset of lines with every
                    coordinate rounded to 0.001 mm (each line's ends put in a fixed
                    order first). Any difference fails; the tolerance is never
                    loosened to make a difference go away.

     SAME LENGTH    The total length of all lines agrees to within 0.001 mm.

     SAME BITS      The two Float64Arrays are bit for bit identical, in the same
                    order. This is the port's real claim (same trees, same visits,
                    same arithmetic), so it is checked as well.

   THE LANTERN SET

     Every lantern of every job in the sandbox Master Library (the testing
     server's copies of the demo jobs), which includes the Kitchen Lantern and
     every three lantern job, then three variants made in memory from the
     Kitchen Lantern and never saved:

       PYRAMID     Roof form Pyramid, 3000 x 3000, a finial at the apex.
       HEAVY       Spire finials and the fleur cresting switched on.
       ALTERNATE   The glaze bar hip and the leaded only ridge.

     Every hipped lantern also carries the hip system's eaves corner closures and
     apex cowls, which the hip system index switches on for all of them.

     THE CRESTING ADDS NOTHING YET (04-Dec-2026). The component loader places a
     cresting run only at a 'cresting' anchor, and the solver publishes none:
     today cresting is a takeoff line, not a 3D part, so HEAVY stages the same
     meshes as the Kitchen Lantern with spire finials in place of ball ones. It is
     switched on anyway, so this check covers it the day the solver places it.

   ---------------------------------------------------------------------------

   HOW TO RUN (from the app folder; no npm, nothing installed)

       node 60__Dev__WebBuildUtils\VghLantern__DevCheck__IntersectKernel__.mjs
       node 60__Dev__WebBuildUtils\VghLantern__DevCheck__IntersectKernel__.mjs --scan
       node 60__Dev__WebBuildUtils\VghLantern__DevCheck__IntersectKernel__.mjs --job 3010 --lantern Kitchen

       --library <dir>   The Master Library root holding ValeProjects__<yyyy>. Default:
                         %LOCALAPPDATA%\VghLantern__TestServer\Sandbox\Vale__Projects__MasterLibrary
       --job <text>      Only jobs whose folder name contains this.
       --lantern <text>  Only lanterns whose title contains this (variants included).
       --no-variants     Skip the three variants.
       --scan            Stage each lantern and list what it holds; no cut lines.

   It reads design files and writes nothing. The headless route is lesson L105,
   in VghLantern__DevCheck__NodeHarness__.mjs (shared with the cut lines in the
   workers check): a node:module resolve hook maps the import map's bare
   specifiers to the vendored files, the classic scripts run with
   vm.runInThisContext onto the global, and fetch is answered from the app folder.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.7 - Created (Build 2 of the progressive renderer:
                 the cut lines in the workers, milestone 1). Milestone 2: the
                 harness half moved to VghLantern__DevCheck__NodeHarness__.mjs,
                 the capture is the kernel's own SourceFromGeometry, and the
                 vendored side calls ExtractOnMainThread with its own self cache.

   ============================================================================= */

import {
    VghLantern__DevCheck__NodeHarness__ReadCommonArguments,
    VghLantern__DevCheck__NodeHarness__Boot,
    VghLantern__DevCheck__NodeHarness__CollectLanterns,
    VghLantern__DevCheck__NodeHarness__Solve,
    VghLantern__DevCheck__NodeHarness__ImportProjectedEdges,
    VghLantern__DevCheck__NodeHarness__ImportAppModule
} from './VghLantern__DevCheck__NodeHarness__.mjs';

// =============================================================================
// REGION | Intersect Kernel Dev Check
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Arguments
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Comparison
    // ------------------------------------------------------------
    const COMPARE_TOLERANCE_MM  =  0.001;                                     // <-- The brief's tolerance. Never loosened.
    // ------------------------------------------------------------


    // FUNCTION | Read the Command Line
    // ------------------------------------------------------------
    // The harness reads --library, --job, --lantern and --no-variants; this check
    // adds --scan.
    function VghLantern__DevCheck__IntersectKernel__ReadArguments(argv) {
        const settings  =  VghLantern__DevCheck__NodeHarness__ReadCommonArguments(argv, {
            '--scan' : function(target) { target.Scan  =  true; return false; }
        });
        if (settings.Scan !== true) settings.Scan  =  false;
        return settings;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Kernel Sources and the Kernel Pass
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Per Geometry Caches, Kept Across Lanterns as the App Keeps Them
    // ------------------------------------------------------------
    const _sources   =  new WeakMap();                                       // <-- geometry -> source copied at first sight
    const _prepared  =  new WeakMap();                                       // <-- geometry -> prepared kernel geometry
    const _selfLines =  new WeakMap();                                       // <-- geometry -> self cut lines, local frame (kernel side)
    const _vendoredSelf  =  new WeakMap();                                   // <-- the same for the vendored side, which used to share the module's
    // ------------------------------------------------------------


    // FUNCTION | Copy a Geometry's Positions and Index the First Time It Is Seen
    // ------------------------------------------------------------
    // Through IntersectKernel__SourceFromGeometry with copies, the capture the app's
    // worker path uses: positions as BufferAttribute.getX/getY/getZ return them,
    // the index, the draw range and the groups.
    function VghLantern__DevCheck__IntersectKernel__CaptureSource(geometry, Kernel) {
        if (_sources.has(geometry)) return;
        _sources.set(geometry, Kernel.VghLantern__ProjectedEdges__IntersectKernel__SourceFromGeometry(geometry, true));
    }
    // ------------------------------------------------------------


    // FUNCTION | The Extractor's Pair Loop, Each Pair Answered by the Kernel
    // ------------------------------------------------------------
    // Line for line the loop of EdgeExtractor__ExtractIntersectionEdges: the same
    // world boxes, the same skip, the self pass from a per geometry cache, B into
    // A's frame by three.js's own matrices, and every line put into the stage by
    // the same arithmetic as the extractor's PushWorld.
    function VghLantern__DevCheck__IntersectKernel__KernelPass(meshes, THREE, Kernel, FlatBvh, counts) {
        const collected  =  [];
        const boxes      =  [];
        const bToA       =  new THREE.Matrix4();
        const identity   =  new THREE.Matrix4().identity();
        const sink       =  Kernel.VghLantern__ProjectedEdges__IntersectKernel__CreateSink(1024);

        for (let i = 0; i < meshes.length; i++) {
            const geometry  =  meshes[i].geometry;
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            boxes.push(new THREE.Box3().copy(geometry.boundingBox).applyMatrix4(meshes[i].matrixWorld));
        }

        const prepare  =  function(geometry) {
            let prepared  =  _prepared.get(geometry);
            if (!prepared) {
                const source  =  _sources.get(geometry);
                if (!source) throw new Error('A sampled geometry was never captured before priming.');
                prepared  =  Kernel.VghLantern__ProjectedEdges__IntersectKernel__PrepareGeometry(
                    source, FlatBvh.VghLantern__ProjectedEdges__FlatBvh__BuildCentreSplit
                );
                _prepared.set(geometry, prepared);
            }
            return prepared;
        };

        for (let i = 0; i < meshes.length; i++) {
            const meshA      =  meshes[i];
            const preparedA  =  prepare(meshA.geometry);
            const eA         =  meshA.matrixWorld.elements;

            let selfLocal  =  _selfLines.get(meshA.geometry);
            if (selfLocal) {
                counts.SelfReused++;
            } else {
                sink.Count  =  0;
                Kernel.VghLantern__ProjectedEdges__IntersectKernel__Intersect(preparedA, preparedA, identity.elements, sink);
                selfLocal  =  sink.Lines.slice(0, sink.Count * 6);
                _selfLines.set(meshA.geometry, selfLocal);
                counts.PairsTested++;
            }

            for (let s = 0; s < selfLocal.length; s += 6) {
                VghLantern__DevCheck__IntersectKernel__PushWorld(collected, eA, selfLocal, s);
            }

            for (let j = i + 1; j < meshes.length; j++) {
                const a  =  boxes[i];
                const b  =  boxes[j];
                if (a.max.x < b.min.x || a.min.x > b.max.x ||
                    a.max.y < b.min.y || a.min.y > b.max.y ||
                    a.max.z < b.min.z || a.min.z > b.max.z) {
                    counts.PairsSkipped++;
                    continue;
                }

                counts.PairsTested++;
                const meshB  =  meshes[j];
                const preparedB  =  prepare(meshB.geometry);

                bToA.copy(meshA.matrixWorld).invert().multiply(meshB.matrixWorld);

                sink.Count  =  0;
                Kernel.VghLantern__ProjectedEdges__IntersectKernel__Intersect(preparedA, preparedB, bToA.elements, sink);

                for (let k = 0; k < sink.Count; k++) {
                    VghLantern__DevCheck__IntersectKernel__PushWorld(collected, eA, sink.Lines, k * 6);
                }
            }
        }

        return new Float64Array(collected);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | EdgeExtractor's PushWorld, Restated
    // ------------------------------------------------------------
    function VghLantern__DevCheck__IntersectKernel__PushWorld(target, e, source, offset) {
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
// REGION | Comparison
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One Line as a Key, Ends in a Fixed Order, Rounded
    // ------------------------------------------------------------
    function VghLantern__DevCheck__IntersectKernel__LineKey(lines, at, step) {
        const r  =  [];
        for (let k = 0; k < 6; k++) {
            const value  =  Math.round(lines[at + k] / step);
            r.push(value === 0 ? 0 : value);                                  // <-- -0 and 0 are one key
        }

        let swap  =  false;
        for (let k = 0; k < 3; k++) {
            if (r[k] < r[k + 3]) break;
            if (r[k] > r[k + 3]) { swap  =  true; break; }
        }

        return swap
            ? (r[3] + ',' + r[4] + ',' + r[5] + ',' + r[0] + ',' + r[1] + ',' + r[2])
            : (r[0] + ',' + r[1] + ',' + r[2] + ',' + r[3] + ',' + r[4] + ',' + r[5]);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Total Length of a Line Array
    // ------------------------------------------------------------
    function VghLantern__DevCheck__IntersectKernel__TotalLength(lines) {
        let total  =  0;
        for (let i = 0; i < lines.length; i += 6) {
            const dx  =  lines[i + 3] - lines[i];
            const dy  =  lines[i + 4] - lines[i + 1];
            const dz  =  lines[i + 5] - lines[i + 2];
            total  +=  Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));
        }
        return total;
    }
    // ------------------------------------------------------------


    // FUNCTION | Compare the Two Outputs Three Ways
    // ------------------------------------------------------------
    function VghLantern__DevCheck__IntersectKernel__Compare(vendored, kernel, step) {
        const result  =  {
            BitIdentical  : false,
            MultisetEqual : true,
            LengthDelta   : 0,
            OnlyVendored  : [],
            OnlyKernel    : []
        };

        if (vendored.length === kernel.length) {
            const a  =  new Uint32Array(vendored.buffer, vendored.byteOffset, vendored.length * 2);
            const b  =  new Uint32Array(kernel.buffer, kernel.byteOffset, kernel.length * 2);
            result.BitIdentical  =  true;
            for (let k = 0; k < a.length; k++) {
                if (a[k] !== b[k]) { result.BitIdentical  =  false; break; }
            }
        }

        const tally  =  new Map();
        for (let i = 0; i < vendored.length; i += 6) {
            const key  =  VghLantern__DevCheck__IntersectKernel__LineKey(vendored, i, step);
            tally.set(key, (tally.get(key) || 0) + 1);
        }
        for (let i = 0; i < kernel.length; i += 6) {
            const key  =  VghLantern__DevCheck__IntersectKernel__LineKey(kernel, i, step);
            tally.set(key, (tally.get(key) || 0) - 1);
        }
        tally.forEach(function(count, key) {
            if (count === 0) return;
            result.MultisetEqual  =  false;
            if (count > 0 && result.OnlyVendored.length < 5) result.OnlyVendored.push(key + ' x' + count);
            if (count < 0 && result.OnlyKernel.length < 5)   result.OnlyKernel.push(key + ' x' + (-count));
        });

        result.LengthDelta  =  Math.abs(
            VghLantern__DevCheck__IntersectKernel__TotalLength(vendored) - VghLantern__DevCheck__IntersectKernel__TotalLength(kernel)
        );

        return result;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Main
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | What a Stage Holds, for the Scan
    // ------------------------------------------------------------
    function VghLantern__DevCheck__IntersectKernel__Describe(meshes) {
        const tally  =  {};
        let   multiRoot  =  0;
        let   triangles  =  0;
        const geometries =  new Set();

        for (let i = 0; i < meshes.length; i++) {
            const mesh  =  meshes[i];
            const kind  =  mesh.userData.VghLantern__ElementType || (mesh.userData.VghLantern__IsPlaceholder ? 'Placeholder' : String(mesh.name || 'Unnamed').split('__').slice(-1)[0]);
            tally[kind]  =  (tally[kind] || 0) + 1;

            if (!geometries.has(mesh.geometry)) {
                geometries.add(mesh.geometry);
                if (mesh.geometry.groups.length > 1) multiRoot++;
                triangles  +=  (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count) / 3;
            }
        }

        const kinds  =  Object.keys(tally).sort().map(function(key) { return key + ' ' + tally[key]; }).join(', ');
        return { Kinds : kinds, Geometries : geometries.size, MultiRoot : multiRoot, Triangles : triangles };
    }
    // ------------------------------------------------------------


    // FUNCTION | Run the Check
    // ------------------------------------------------------------
    async function VghLantern__DevCheck__IntersectKernel__Main() {
        const settings  =  VghLantern__DevCheck__IntersectKernel__ReadArguments(process.argv);

        const booted  =  await VghLantern__DevCheck__NodeHarness__Boot();
        const state   =  booted.State;

        const THREE          =  await import('three');
        const ConfigAccess   =  await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__ConfigAccess__.mjs');
        const ModelStage     =  await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__ModelStage__.mjs');
        const StageSampler   =  await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__StageSampler__.mjs');
        const EdgeExtractor  =  await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__EdgeExtractor__.mjs');
        const Kernel         =  await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__IntersectKernel__.mjs');
        const FlatBvh        =  await VghLantern__DevCheck__NodeHarness__ImportProjectedEdges('VghLantern__ProjectedEdges__FlatBvh__.mjs');
        const Env3dConfig    =  await VghLantern__DevCheck__NodeHarness__ImportAppModule('06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__ConfigAccess__.mjs');

        await ConfigAccess.VghLantern__ProjectedEdges__ConfigAccess__Ready();
        const performanceCfg  =  ConfigAccess.VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        if (performanceCfg.CacheBoundsTrees !== true) {
            console.log('NOTE  Performance.CacheBoundsTrees is not true: nothing is primed, both passes build their own trees.');
        }

        const worldPerMm  =  Env3dConfig.VghLantern__Env3d__ConfigAccess__MmToWorld(1);
        const step        =  COMPARE_TOLERANCE_MM * worldPerMm;

        const lanterns  =  VghLantern__DevCheck__NodeHarness__CollectLanterns(settings);
        console.log('');
        console.log('Intersect kernel dev check: ' + lanterns.length + ' lantern(s) from ' + settings.Library);
        console.log('World units per mm ' + worldPerMm + ', comparing at ' + COMPARE_TOLERANCE_MM + ' mm (' + step + ' world)');
        console.log('');

        let failures   =  0;
        let staged     =  0;
        let identical  =  0;
        let totalVendoredMs  =  0;
        let totalKernelMs    =  0;
        const notStaged  =  [];
        const differing  =  [];

        for (let n = 0; n < lanterns.length; n++) {
            const entry  =  lanterns[n];

            let meshes;
            try {
                const solved  =  VghLantern__DevCheck__NodeHarness__Solve(entry, state, 'IntersectKernelDevCheck');
                const stage   =  await ModelStage.VghLantern__ProjectedEdges__ModelStage__Build(solved.Skeleton, solved.BarSet, solved.Lantern);

                // First sight of every geometry, before anything sorts its index.
                stage.traverse(function(object) {
                    if (object.isMesh && object.geometry && object.geometry.attributes.position) {
                        VghLantern__DevCheck__IntersectKernel__CaptureSource(object.geometry, Kernel);
                    }
                });

                await ModelStage.VghLantern__ProjectedEdges__ModelStage__PrimeBoundsTrees(stage, performanceCfg.YieldEveryMs);
                meshes  =  StageSampler.VghLantern__ProjectedEdges__StageSampler__Sample(stage).Meshes;
            } catch (stageError) {
                notStaged.push(entry.Label + ': ' + (stageError && stageError.message ? stageError.message : String(stageError)));
                console.log('  NOT STAGED  ' + entry.Label + '  ' + (stageError && stageError.stack ? stageError.stack.split('\n').slice(0, 3).join(' / ') : stageError));
                continue;
            }
            staged++;

            const described  =  VghLantern__DevCheck__IntersectKernel__Describe(meshes);
            if (settings.Scan) {
                console.log('  ' + entry.Label);
                console.log('      meshes ' + meshes.length + ', geometries ' + described.Geometries + ' (' + described.MultiRoot + ' with groups), triangles ' + described.Triangles);
                console.log('      ' + described.Kinds);
                continue;
            }

            const vendoredReport  =  {};
            const vendoredAt      =  performance.now();
            const vendored        =  await EdgeExtractor.VghLantern__ProjectedEdges__EdgeExtractor__ExtractOnMainThread(meshes, null, vendoredReport, _vendoredSelf);
            const vendoredMs      =  performance.now() - vendoredAt;

            const kernelCounts  =  { PairsTested : 0, PairsSkipped : 0, SelfReused : 0 };
            const kernelAt      =  performance.now();
            const kernel        =  VghLantern__DevCheck__IntersectKernel__KernelPass(meshes, THREE, Kernel, FlatBvh, kernelCounts);
            const kernelMs      =  performance.now() - kernelAt;

            totalVendoredMs  +=  vendoredMs;
            totalKernelMs    +=  kernelMs;

            const compared  =  VghLantern__DevCheck__IntersectKernel__Compare(vendored, kernel, step);
            const same      =  compared.MultisetEqual && compared.LengthDelta <= step;
            const samePairs =  (vendoredReport.PairsTested === kernelCounts.PairsTested) && (vendoredReport.PairsSkipped === kernelCounts.PairsSkipped);
            if (compared.BitIdentical) identical++;

            console.log((same && compared.BitIdentical && samePairs ? '  ok    ' : '  DIFF  ') + entry.Label);
            console.log('        meshes ' + meshes.length + ', geometries ' + described.Geometries + ' (' + described.MultiRoot + ' with groups), triangles ' + described.Triangles
                + ' | pairs ' + vendoredReport.PairsTested + ' tested, ' + vendoredReport.PairsSkipped + ' skipped, self reused ' + vendoredReport.SelfReused
                + ' | lines ' + (vendored.length / 6) + ' vendored, ' + (kernel.length / 6) + ' kernel'
                + ' | ' + Math.round(vendoredMs) + ' ms vendored, ' + Math.round(kernelMs) + ' ms kernel'
                + ' | bits ' + (compared.BitIdentical ? 'identical' : 'DIFFER'));

            if (!same || !compared.BitIdentical || !samePairs) {
                differing.push(entry.Label);
                if (!samePairs) console.log('        pair counts differ: kernel ' + kernelCounts.PairsTested + ' tested, ' + kernelCounts.PairsSkipped + ' skipped');
                if (!compared.MultisetEqual) {
                    console.log('        only in vendored: ' + compared.OnlyVendored.join('; '));
                    console.log('        only in kernel:   ' + compared.OnlyKernel.join('; '));
                }
                console.log('        total length delta ' + compared.LengthDelta);
            }
        }

        const check  =  function(label, ok, detail) {
            console.log((ok ? 'PASS ' : 'FAIL ') + ' ' + label + (detail ? '  ' + detail : ''));
            if (!ok) failures++;
        };

        console.log('');
        check('every lantern in the set was staged', notStaged.length === 0 && staged > 0,
            '(' + staged + ' of ' + lanterns.length + ')' + (notStaged.length ? ' NOT STAGED: ' + notStaged.join(' | ') : ''));

        if (!settings.Scan) {
            check('the kernel gives the vendored cut lines, as a multiset at ' + COMPARE_TOLERANCE_MM + ' mm with the same total length, on every lantern',
                differing.length === 0, differing.length ? 'differ: ' + differing.join(' | ') : '');
            check('and bit for bit, in the same order', identical === staged, '(' + identical + ' of ' + staged + ')');
            console.log('INFO   whole set on one thread: ' + Math.round(totalVendoredMs) + ' ms vendored, ' + Math.round(totalKernelMs) + ' ms kernel (kernel includes building its trees)');
        }

        console.log('');
        console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED');
        process.exitCode  =  failures === 0 ? 0 : 1;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

await VghLantern__DevCheck__IntersectKernel__Main();

// endregion -------------------------------------------------------------------
