/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | DIFF HARNESS
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__DiffHarness__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - DiffHarness
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Prove that a faster projection is still the same projection
   CREATED    : 07-Aug-2026

   DESCRIPTION:
   - Compares two sets of projected segments and says plainly whether they are the
     same drawing, and if not, where they differ and by how much.
   - Written before the optimisations it exists to check, because a claim that
     output is unchanged is worth exactly as much as the test behind it.

   ---------------------------------------------------------------------------

   WHAT "THE SAME" HAS TO MEAN

   Segment buffers cannot be compared byte for byte, and not because of sloppiness:

     ORDER IS NOT MEANINGFUL   The SVG layer draws a set of segments. Sharding the
                               work across workers, or visiting occluders in a
                               different order, changes the order lines arrive in
                               and changes nothing about the drawing.

     ENDS CAN SWAP             A segment from A to B is the same line as one from
                               B to A. Nothing downstream can tell them apart.

     ARITHMETIC MOVES          Rearranging an expression, or asking a graphics card
                               instead of a processor, moves the last bits of a
                               double. The drawing rounds to a hundredth of a
                               millimetre, so a difference at the fourteenth decimal
                               place is not a difference.

   So: normalise each segment's ends into a fixed order, round both to a quantum
   well below what the drawing can show, and compare as multisets. Two drawings
   that survive that are the same drawing.

   ---------------------------------------------------------------------------

   THE AGGREGATE THAT CATCHES WHAT BUCKETS MISS

   Quantised bucketing has one blind spot: a segment sitting exactly on a bucket
   boundary can fall either side of it, showing up as one missing and one added
   line that are really the same line moved by a nanometre. Total drawn length is
   reported alongside for that reason - it is continuous, so it cannot be fooled
   that way, and a projection that has really lost detail shows it there first.

   Read them together. A handful of paired differences with the total length
   matching to nine figures is rounding. A total length that has dropped by a
   percent is lost linework, however few segments changed.

   ---------------------------------------------------------------------------

   THE CUT LINES ARE HELD TO A HARDER STANDARD

   The cut lines (EdgeExtractor's intersection edges) are compared before any
   view is drawn: 3D lines in stage space, six numbers each. They get the same
   multiset test, at the same quantum in millimetres, and one more: whether the
   two buffers are the same bits in the same order. The worker path is a port of
   the vendored pass, not a new method, so nothing less than bit for bit is
   expected of it; the multiset test is there to say how far apart they are when
   it is not.

   ---------------------------------------------------------------------------

   PUBLIC API:
       Compare(nameA, segmentsA, nameB, segmentsB, options) -> report
       LogReport(report)                                    console table
       CompareLines(nameA, linesA, nameB, linesB, options)  -> report, for 3D cut lines;
                                                               options.WorldUnitsPerMm required
       LogLinesReport(report)                               console table

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.7 - Added CompareLines and LogLinesReport, the cut
                 line comparison for the cut lines in the workers.

   ============================================================================= */

// =============================================================================
// REGION | Projected Edges Diff Harness Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Comparison Defaults
    // ------------------------------------------------------------
    // A thousandth of a millimetre. The SVG layer rounds coordinates to a
    // hundredth, so anything agreeing at this quantum is indistinguishable on the
    // drawing by an order of magnitude in hand.
    const DEFAULT_QUANTUM_MM   =  0.001;
    const EXAMPLE_LIMIT        =  8;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Canonical Form
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Reduce One Segment to a Comparable Key
    // ------------------------------------------------------------
    // The two ends are put into a fixed order first, so a line drawn one way round
    // in A and the other way round in B produces the same key.
    function VghLantern__ProjectedEdges__DiffHarness__Key(x0, y0, x1, y1, quantum) {
        const a0  =  Math.round(x0 / quantum);
        const b0  =  Math.round(y0 / quantum);
        const a1  =  Math.round(x1 / quantum);
        const b1  =  Math.round(y1 / quantum);

        const swap  =  (a1 < a0) || (a1 === a0 && b1 < b0);

        return swap
            ? (a1 + ',' + b1 + ',' + a0 + ',' + b0)
            : (a0 + ',' + b0 + ',' + a1 + ',' + b1);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Index a Segment Buffer by Canonical Key
    // ------------------------------------------------------------
    // Counted rather than collected into a set, because a projection can legitimately
    // produce the same segment twice - two coplanar meshes meeting at a shared edge,
    // for instance - and losing a duplicate is a real difference.
    function VghLantern__ProjectedEdges__DiffHarness__Index(segments, quantum) {
        const counts  =  new Map();
        let   length  =  0;

        for (let i = 0; i + 3 < segments.length; i += 4) {
            const x0  =  segments[i];
            const y0  =  segments[i + 1];
            const x1  =  segments[i + 2];
            const y1  =  segments[i + 3];

            const dx  =  x1 - x0;
            const dy  =  y1 - y0;
            length  +=  Math.sqrt((dx * dx) + (dy * dy));

            const key  =  VghLantern__ProjectedEdges__DiffHarness__Key(x0, y0, x1, y1, quantum);
            counts.set(key, (counts.get(key) || 0) + 1);
        }

        return {
            Counts      : counts,
            TotalLength : length,
            Segments    : Math.floor(segments.length / 4)
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Comparison
// -----------------------------------------------------------------------------

    // FUNCTION | Compare Two Projections of the Same View
    // ------------------------------------------------------------
    // IsMatch is the headline: true when every segment in one appears in the other,
    // at the quantum given. The rest of the report exists for when it is false.
    export function VghLantern__ProjectedEdges__DiffHarness__Compare(nameA, segmentsA, nameB, segmentsB, options) {
        const settings  =  options || {};
        const quantum   =  (typeof settings.QuantumMm === 'number' && settings.QuantumMm > 0)
            ? settings.QuantumMm
            : DEFAULT_QUANTUM_MM;

        const indexA  =  VghLantern__ProjectedEdges__DiffHarness__Index(segmentsA || new Float32Array(0), quantum);
        const indexB  =  VghLantern__ProjectedEdges__DiffHarness__Index(segmentsB || new Float32Array(0), quantum);

        const onlyInA  =  [];
        const onlyInB  =  [];
        let   missing  =  0;
        let   extra    =  0;

        indexA.Counts.forEach(function(countInA, key) {
            const countInB  =  indexB.Counts.get(key) || 0;
            if (countInA > countInB) {
                missing  +=  (countInA - countInB);
                if (onlyInA.length < EXAMPLE_LIMIT) onlyInA.push(key);
            }
        });

        indexB.Counts.forEach(function(countInB, key) {
            const countInA  =  indexA.Counts.get(key) || 0;
            if (countInB > countInA) {
                extra  +=  (countInB - countInA);
                if (onlyInB.length < EXAMPLE_LIMIT) onlyInB.push(key);
            }
        });

        const longer      =  Math.max(indexA.TotalLength, indexB.TotalLength);
        const lengthDrift =  longer > 0
            ? Math.abs(indexA.TotalLength - indexB.TotalLength) / longer
            : 0;

        return {
            NameA          : nameA,
            NameB          : nameB,
            QuantumMm      : quantum,
            SegmentsA      : indexA.Segments,
            SegmentsB      : indexB.Segments,
            TotalLengthAMm : indexA.TotalLength,
            TotalLengthBMm : indexB.TotalLength,
            LengthDrift    : lengthDrift,
            MissingFromB   : missing,
            ExtraInB       : extra,
            IsMatch        : (missing === 0 && extra === 0),
            ExamplesOnlyA  : onlyInA,
            ExamplesOnlyB  : onlyInB
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Print a Comparison Where It Can Be Read
    // ------------------------------------------------------------
    // Deliberately opinionated about what the numbers mean. The point of a harness
    // is to be trusted at a glance by someone who has just changed the kernel and
    // wants to know whether to keep going.
    export function VghLantern__ProjectedEdges__DiffHarness__LogReport(report) {
        const headline  =  report.IsMatch
            ? 'IDENTICAL to ' + report.QuantumMm + ' mm'
            : (report.MissingFromB + ' lost, ' + report.ExtraInB + ' gained');

        console.log(
            '[VghLantern ProjectedEdges] ' + report.NameA + ' vs ' + report.NameB + ': ' + headline
        );

        console.table([{
            Measure : 'Segments',
            A       : report.SegmentsA,
            B       : report.SegmentsB
        }, {
            Measure : 'Total length mm',
            A       : Math.round(report.TotalLengthAMm),
            B       : Math.round(report.TotalLengthBMm)
        }]);

        if (report.IsMatch) return;

        // Length is the honest arbiter when the buckets disagree. A drift this
        // small alongside a handful of differences is segments landing either side
        // of a rounding boundary, not linework that has gone missing.
        const driftPercent  =  (report.LengthDrift * 100).toFixed(6);
        if (report.LengthDrift < 1e-6) {
            console.log('[VghLantern ProjectedEdges] Total length agrees to ' + driftPercent +
                        ' percent - the differences are rounding, not lost detail.');
        } else {
            console.warn('[VghLantern ProjectedEdges] Total length differs by ' + driftPercent +
                         ' percent - this is a real change to the drawing.');
        }

        if (report.ExamplesOnlyA.length) console.log('  Only in ' + report.NameA + ':', report.ExamplesOnlyA);
        if (report.ExamplesOnlyB.length) console.log('  Only in ' + report.NameB + ':', report.ExamplesOnlyB);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cut Line Comparison
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Reduce One 3D Line to a Comparable Key
    // ------------------------------------------------------------
    // The segment key with a third axis: ends put into a fixed order, then rounded
    // to the quantum. String(-0) is "0", so a coordinate rounding to minus zero
    // cannot make a key of its own.
    function VghLantern__ProjectedEdges__DiffHarness__LineKey(x0, y0, z0, x1, y1, z1, quantum) {
        const a0  =  Math.round(x0 / quantum);
        const b0  =  Math.round(y0 / quantum);
        const c0  =  Math.round(z0 / quantum);
        const a1  =  Math.round(x1 / quantum);
        const b1  =  Math.round(y1 / quantum);
        const c1  =  Math.round(z1 / quantum);

        const swap  =  (a1 < a0) ||
                       (a1 === a0 && b1 < b0) ||
                       (a1 === a0 && b1 === b0 && c1 < c0);

        return swap
            ? (a1 + ',' + b1 + ',' + c1 + ',' + a0 + ',' + b0 + ',' + c0)
            : (a0 + ',' + b0 + ',' + c0 + ',' + a1 + ',' + b1 + ',' + c1);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Index a Cut Line Buffer by Canonical Key
    // ------------------------------------------------------------
    // Counted, as the segments are: two coincident solids can give the same cut
    // line twice, and losing the duplicate would be a real difference. Lengths are
    // summed in stage units and turned into millimetres by the caller.
    function VghLantern__ProjectedEdges__DiffHarness__IndexLines(lines, quantum) {
        const counts  =  new Map();
        let   length  =  0;

        for (let i = 0; i + 5 < lines.length; i += 6) {
            const dx  =  lines[i + 3] - lines[i];
            const dy  =  lines[i + 4] - lines[i + 1];
            const dz  =  lines[i + 5] - lines[i + 2];
            length  +=  Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));

            const key  =  VghLantern__ProjectedEdges__DiffHarness__LineKey(
                lines[i], lines[i + 1], lines[i + 2], lines[i + 3], lines[i + 4], lines[i + 5], quantum
            );
            counts.set(key, (counts.get(key) || 0) + 1);
        }

        return {
            Counts      : counts,
            TotalLength : length,
            Lines       : Math.floor(lines.length / 6)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether Two Buffers Hold the Same Bits in the Same Order
    // ------------------------------------------------------------
    // Read through 32 bit views, so minus zero against zero, or one NaN against
    // another, counts as a difference: the claim is identical bits, not equal values.
    function VghLantern__ProjectedEdges__DiffHarness__SameBits(a, b) {
        if (a.length !== b.length) return false;
        if (a.BYTES_PER_ELEMENT !== b.BYTES_PER_ELEMENT) return false;

        const wordsA  =  new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4);
        const wordsB  =  new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4);

        for (let i = 0; i < wordsA.length; i++) {
            if (wordsA[i] !== wordsB[i]) return false;
        }
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Compare Two Sets of Cut Lines Found for the Same Lantern
    // ------------------------------------------------------------
    // linesA and linesB are stage space lines, six numbers each, as
    // EdgeExtractor__ExtractIntersectionEdges returns them. options.WorldUnitsPerMm
    // is required (Env3d MmToWorld(1)): the quantum and the lengths are read in
    // millimetres, like the drawing comparison, and stage space is not.
    export function VghLantern__ProjectedEdges__DiffHarness__CompareLines(nameA, linesA, nameB, linesB, options) {
        const settings  =  options || {};
        const perMm     =  settings.WorldUnitsPerMm;
        if (typeof perMm !== 'number' || !(perMm > 0)) {
            throw new Error('DiffHarness: CompareLines needs options.WorldUnitsPerMm, the stage units in one millimetre.');
        }

        const quantumMm  =  (typeof settings.QuantumMm === 'number' && settings.QuantumMm > 0)
            ? settings.QuantumMm
            : DEFAULT_QUANTUM_MM;

        const bufferA  =  linesA || new Float64Array(0);
        const bufferB  =  linesB || new Float64Array(0);

        const indexA  =  VghLantern__ProjectedEdges__DiffHarness__IndexLines(bufferA, quantumMm * perMm);
        const indexB  =  VghLantern__ProjectedEdges__DiffHarness__IndexLines(bufferB, quantumMm * perMm);

        const onlyInA  =  [];
        const onlyInB  =  [];
        let   missing  =  0;
        let   extra    =  0;

        indexA.Counts.forEach(function(countInA, key) {
            const countInB  =  indexB.Counts.get(key) || 0;
            if (countInA > countInB) {
                missing  +=  (countInA - countInB);
                if (onlyInA.length < EXAMPLE_LIMIT) onlyInA.push(key);
            }
        });

        indexB.Counts.forEach(function(countInB, key) {
            const countInA  =  indexA.Counts.get(key) || 0;
            if (countInB > countInA) {
                extra  +=  (countInB - countInA);
                if (onlyInB.length < EXAMPLE_LIMIT) onlyInB.push(key);
            }
        });

        const lengthA     =  indexA.TotalLength / perMm;
        const lengthB     =  indexB.TotalLength / perMm;
        const longer      =  Math.max(lengthA, lengthB);
        const lengthDrift =  longer > 0 ? Math.abs(lengthA - lengthB) / longer : 0;

        return {
            NameA          : nameA,
            NameB          : nameB,
            QuantumMm      : quantumMm,
            LinesA         : indexA.Lines,
            LinesB         : indexB.Lines,
            TotalLengthAMm : lengthA,
            TotalLengthBMm : lengthB,
            LengthDrift    : lengthDrift,
            MissingFromB   : missing,
            ExtraInB       : extra,
            IsMatch        : (missing === 0 && extra === 0),
            IsBitIdentical : VghLantern__ProjectedEdges__DiffHarness__SameBits(bufferA, bufferB),
            ExamplesOnlyA  : onlyInA,
            ExamplesOnlyB  : onlyInB
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Print a Cut Line Comparison Where It Can Be Read
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__DiffHarness__LogLinesReport(report) {
        let headline;
        if (report.IsBitIdentical)  headline  =  'BIT FOR BIT IDENTICAL, in the same order';
        else if (report.IsMatch)    headline  =  'the same lines to ' + report.QuantumMm + ' mm, but not the same bits or order';
        else                        headline  =  report.MissingFromB + ' lost, ' + report.ExtraInB + ' gained';

        console.log(
            '[VghLantern ProjectedEdges] cut lines ' + report.NameA + ' vs ' + report.NameB + ': ' + headline
        );

        console.table([{
            Measure : 'Cut lines',
            A       : report.LinesA,
            B       : report.LinesB
        }, {
            Measure : 'Total length mm',
            A       : Math.round(report.TotalLengthAMm),
            B       : Math.round(report.TotalLengthBMm)
        }]);

        if (report.IsMatch) return;

        const driftPercent  =  (report.LengthDrift * 100).toFixed(6);
        console.warn('[VghLantern ProjectedEdges] Cut line total length differs by ' + driftPercent + ' percent.');

        if (report.ExamplesOnlyA.length) console.log('  Only in ' + report.NameA + ':', report.ExamplesOnlyA);
        if (report.ExamplesOnlyB.length) console.log('  Only in ' + report.NameB + ':', report.ExamplesOnlyB);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
