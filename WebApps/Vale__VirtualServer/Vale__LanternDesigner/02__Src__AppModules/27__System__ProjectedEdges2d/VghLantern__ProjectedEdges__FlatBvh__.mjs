/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | FLAT BVH
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__FlatBvh__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - FlatBvh
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : A bounding volume hierarchy held entirely in typed arrays
   CREATED    : 07-Aug-2026

   DESCRIPTION:
   - A binned SAH bounding volume hierarchy over an arbitrary list of primitive
     bounding boxes, built into three flat typed arrays and nothing else.
   - Deliberately owns no classes, no vectors and no library types. The tree that
     comes out of Build is a plain object of typed arrays which can be handed to a
     worker with postMessage and used there with no reconstruction step.

   ---------------------------------------------------------------------------

   WHY THIS EXISTS RATHER THAN three-mesh-bvh

   three-mesh-bvh is an excellent tree and the application already uses it. It is
   not usable HERE for two specific reasons, neither of which is a criticism of it:

     BARE SPECIFIERS   Its sources import 'three' by bare specifier. Import maps
                       are document scoped, so a module worker cannot resolve that
                       without a build step. Every module in the projection hot
                       path is therefore written to import nothing at all, which
                       keeps the no-bundler rule intact and keeps the worker entry
                       a plain file the browser can load directly.

     PRIMITIVE IDENTITY  MeshBVH reorders the geometry index it is given, and the
                       clip pass needs a stable triangle number to look up hoisted
                       per triangle data (up plane, flattened area, cull flag).
                       Owning the permutation array here makes that lookup a plain
                       array read instead of a bookkeeping exercise.

   ---------------------------------------------------------------------------

   NODE LAYOUT

   Two arrays, indexed by node number:

       NodeBounds   6 doubles per node    minX minY minZ maxX maxY maxZ
       NodeData     2 uint32 per node     [0] and [1] below

                    LEAF      [0] = first primitive slot, [1] = primitive count
                    INTERNAL  [0] = left child node number, [1] = 0

   A count of zero means internal, which is unambiguous because a leaf is never
   built empty. The two children of an internal node are always allocated as an
   adjacent pair, so the right child is the left child plus one and only one index
   needs storing. Node numbers are NOT otherwise contiguous with their parent -
   the build works from a stack rather than recursing, so a node's children can be
   allocated long before the node itself is written.

   PrimIndex is the permutation: slot number to caller primitive number. The build
   sorts this array in place and never touches the caller's own data.

   ---------------------------------------------------------------------------

   ---------------------------------------------------------------------------

   THE SECOND BUILDER: THE TREE three-mesh-bvh WOULD BUILD

   BuildCentreSplit builds a different tree on purpose, for the cut line pass
   (IntersectKernel). That pass must visit exactly the triangle pairs the vendored
   pass visits, because at a contact (one part resting exactly on another) a pair
   can pass a box test in one frame and fail it in the other, and a different tree
   would then find a different set of cut lines. So it reproduces three-mesh-bvh
   0.9.9's own tree for one root range: the CENTER strategy, the same Float32
   primitive bounds (centre and half extent, as MeshBVH.computePrimitiveBounds
   writes them), Float32 node boxes, the same split position and the same Hoare
   partition. The node numbering differs (this file's layout, below); the nodes,
   their boxes, their children and the order inside every leaf do not.

   The SAH builder above stays exactly as it was: it serves the clip, where a
   better tree is worth having and nothing has to match anything else.

   ---------------------------------------------------------------------------

   PUBLIC API:
       Build(primitiveBounds, primitiveCount, options)  -> tree object
       BuildCentreSplit(primitiveBounds, boundsOffset, rangeOffset, rangeCount, options)
                                                        -> tree object, plus MaxLeafCount

   Traversal deliberately lives in the kernels rather than here. A callback
   driven traverse would put a function call in the innermost loop of the whole
   projection, and the one query the clip tree ever serves - the upward shadow
   volume of an edge - can order its descent by node height, which a general
   traversal has no way to know it should do.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.7 - Added BuildCentreSplit, the tree three-mesh-bvh
                 builds, for the cut lines in the workers (IntersectKernel). Build
                 is unchanged.

   ============================================================================= */

// =============================================================================
// REGION | Projected Edges Flat BVH Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Build Tuning
    // ------------------------------------------------------------
    // Sixteen bins is the usual place to sit on the SAH quality curve: the split
    // chosen is within a percent or so of a full sweep, at a fraction of the cost.
    //
    // DEFAULT_MAX_LEAF_SIZE is small on purpose. A node test in this tree is six
    // comparisons, while a primitive test in the clip kernel is a plane trim and a
    // projected overlap solve. Paying for more node tests to avoid triangle tests
    // is the right trade here, which is the opposite of the usual raytracing advice.
    const BIN_COUNT              =  16;
    const DEFAULT_MAX_LEAF_SIZE  =  4;
    const TRAVERSAL_COST         =  1.0;                                      // <-- Relative cost of visiting a node, for the SAH comparison
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Build
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Grow One Six Float Box to Contain Another
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__FlatBvh__Union(target, targetOffset, source, sourceOffset) {
        for (let axis = 0; axis < 3; axis++) {
            const low   =  source[sourceOffset + axis];
            const high  =  source[sourceOffset + axis + 3];

            if (low  < target[targetOffset + axis])      target[targetOffset + axis]      =  low;
            if (high > target[targetOffset + axis + 3])  target[targetOffset + axis + 3]  =  high;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Surface Area of a Six Float Box
    // ------------------------------------------------------------
    // Returns zero rather than a negative figure for an inverted box, which is the
    // state an empty bin is left in. A zero area bin contributes nothing to the SAH
    // sum, which is exactly the wanted behaviour.
    function VghLantern__ProjectedEdges__FlatBvh__SurfaceArea(box, offset) {
        const dx  =  box[offset + 3] - box[offset];
        const dy  =  box[offset + 4] - box[offset + 1];
        const dz  =  box[offset + 5] - box[offset + 2];

        if (dx <= 0 && dy <= 0 && dz <= 0) return 0;

        const w  =  dx > 0 ? dx : 0;
        const h  =  dy > 0 ? dy : 0;
        const d  =  dz > 0 ? dz : 0;

        return 2 * ((w * h) + (h * d) + (d * w));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Reset a Six Float Box to Empty
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__FlatBvh__ResetBox(box, offset) {
        box[offset]      =   Infinity;
        box[offset + 1]  =   Infinity;
        box[offset + 2]  =   Infinity;
        box[offset + 3]  =  -Infinity;
        box[offset + 4]  =  -Infinity;
        box[offset + 5]  =  -Infinity;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Tree Over a List of Primitive Bounding Boxes
    // ------------------------------------------------------------
    // primitiveBounds is six doubles per primitive in the caller's own numbering.
    // Nothing about what the primitives ARE is known here, which is what lets the
    // same builder serve the triangle soup and, if ever wanted, an edge list.
    //
    // The work stack holds ranges rather than recursing, so a degenerate model that
    // splits badly cannot blow the call stack. A binary tree over N leaves has at
    // most 2N - 1 nodes, so the arrays are allocated once at that size and sliced
    // down at the end.
    export function VghLantern__ProjectedEdges__FlatBvh__Build(primitiveBounds, primitiveCount, options) {
        const settings     =  options || {};
        const maxLeafSize  =  (typeof settings.MaxLeafSize === 'number' && settings.MaxLeafSize > 0)
            ? settings.MaxLeafSize
            : DEFAULT_MAX_LEAF_SIZE;

        const empty  =  {
            NodeBounds : new Float64Array(6),
            NodeData   : new Uint32Array(2),
            PrimIndex  : new Uint32Array(0),
            NodeCount  : 1,
            PrimCount  : 0
        };
        if (!primitiveCount) {
            VghLantern__ProjectedEdges__FlatBvh__ResetBox(empty.NodeBounds, 0);
            return empty;
        }

        const maximumNodes  =  (2 * primitiveCount);
        const nodeBounds    =  new Float64Array(maximumNodes * 6);
        const nodeData      =  new Uint32Array(maximumNodes * 2);
        const primIndex     =  new Uint32Array(primitiveCount);

        // Centroids are read once per split test, so they are computed up front
        // rather than re-derived from the bounds every time a range is considered.
        const centroids  =  new Float64Array(primitiveCount * 3);
        for (let i = 0; i < primitiveCount; i++) {
            primIndex[i]  =  i;

            const b  =  i * 6;
            const c  =  i * 3;
            centroids[c]      =  (primitiveBounds[b]     + primitiveBounds[b + 3]) * 0.5;
            centroids[c + 1]  =  (primitiveBounds[b + 1] + primitiveBounds[b + 4]) * 0.5;
            centroids[c + 2]  =  (primitiveBounds[b + 2] + primitiveBounds[b + 5]) * 0.5;
        }

        const scratch  =  {
            BinBounds  : new Float64Array(BIN_COUNT * 6),
            BinCounts  : new Uint32Array(BIN_COUNT),
            LeftBounds : new Float64Array(BIN_COUNT * 6),
            LeftCounts : new Uint32Array(BIN_COUNT),
            RunningBox : new Float64Array(6),
            CentroidBox: new Float64Array(6)
        };

        let nodeCount  =  1;
        const stack    =  [ 0, 0, primitiveCount ];                           // <-- Triples of node number, range start, range end

        while (stack.length > 0) {
            const rangeEnd    =  stack.pop();
            const rangeStart  =  stack.pop();
            const nodeNumber  =  stack.pop();

            const boundsOffset  =  nodeNumber * 6;
            const dataOffset    =  nodeNumber * 2;
            const count         =  rangeEnd - rangeStart;

            // Node bounds are the union of the range, always, leaf or not.
            VghLantern__ProjectedEdges__FlatBvh__ResetBox(nodeBounds, boundsOffset);
            for (let s = rangeStart; s < rangeEnd; s++) {
                VghLantern__ProjectedEdges__FlatBvh__Union(nodeBounds, boundsOffset, primitiveBounds, primIndex[s] * 6);
            }

            const splitSlot  =  (count <= 1)
                ? -1
                : VghLantern__ProjectedEdges__FlatBvh__ChooseSplit(
                    primitiveBounds, primIndex, centroids, rangeStart, rangeEnd,
                    nodeBounds, boundsOffset, maxLeafSize, scratch
                );

            if (splitSlot < 0) {
                nodeData[dataOffset]      =  rangeStart;                      // <-- Leaf: first slot and how many
                nodeData[dataOffset + 1]  =  count;
                continue;
            }

            const leftNode   =  nodeCount;
            const rightNode  =  nodeCount + 1;
            nodeCount  +=  2;

            nodeData[dataOffset]      =  leftNode;                            // <-- Internal: right child is leftNode + 1
            nodeData[dataOffset + 1]  =  0;

            stack.push(rightNode, splitSlot, rangeEnd);
            stack.push(leftNode, rangeStart, splitSlot);
        }

        // Sliced rather than viewed. A subarray keeps the oversized build buffer
        // alive behind it, and postMessage sends a view's WHOLE underlying buffer -
        // so a view would ship roughly twice the bytes to every worker.
        return {
            NodeBounds : nodeBounds.slice(0, nodeCount * 6),
            NodeData   : nodeData.slice(0, nodeCount * 2),
            PrimIndex  : primIndex,
            NodeCount  : nodeCount,
            PrimCount  : primitiveCount
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Choose and Apply the Best Split for One Range
    // ------------------------------------------------------------
    // Returns the slot the right hand side begins at, or -1 to say make a leaf.
    // The range in primIndex is partitioned in place before returning.
    //
    // Binning is done on the CENTROID box rather than the node box. Splitting a
    // range whose centroids all sit in a corner of a large node box would otherwise
    // put every primitive in one bin and waste the split entirely.
    function VghLantern__ProjectedEdges__FlatBvh__ChooseSplit(
        primitiveBounds, primIndex, centroids, rangeStart, rangeEnd,
        nodeBounds, boundsOffset, maxLeafSize, scratch
    ) {
        const count  =  rangeEnd - rangeStart;

        const centroidBox  =  scratch.CentroidBox;
        VghLantern__ProjectedEdges__FlatBvh__ResetBox(centroidBox, 0);
        for (let s = rangeStart; s < rangeEnd; s++) {
            const c  =  primIndex[s] * 3;
            for (let axis = 0; axis < 3; axis++) {
                const value  =  centroids[c + axis];
                if (value < centroidBox[axis])      centroidBox[axis]      =  value;
                if (value > centroidBox[axis + 3])  centroidBox[axis + 3]  =  value;
            }
        }

        let axis   =  0;
        let extent =  centroidBox[3] - centroidBox[0];
        const extentY  =  centroidBox[4] - centroidBox[1];
        const extentZ  =  centroidBox[5] - centroidBox[2];
        if (extentY > extent) { axis  =  1; extent  =  extentY; }
        if (extentZ > extent) { axis  =  2; extent  =  extentZ; }

        // Every centroid in the same place: no split can separate them, so the only
        // sane options are a leaf or an arbitrary halving. A leaf is preferred until
        // it would be oversized, at which point halving at least keeps the tree
        // shallow.
        if (!(extent > 0)) {
            if (count <= maxLeafSize) return -1;
            return rangeStart + (count >> 1);
        }

        const binBounds   =  scratch.BinBounds;
        const binCounts   =  scratch.BinCounts;
        const leftBounds  =  scratch.LeftBounds;
        const leftCounts  =  scratch.LeftCounts;

        for (let b = 0; b < BIN_COUNT; b++) {
            binCounts[b]  =  0;
            VghLantern__ProjectedEdges__FlatBvh__ResetBox(binBounds, b * 6);
        }

        const binScale  =  BIN_COUNT / extent;
        const axisLow   =  centroidBox[axis];

        for (let s = rangeStart; s < rangeEnd; s++) {
            const primitive  =  primIndex[s];
            let   bin        =  Math.floor((centroids[primitive * 3 + axis] - axisLow) * binScale);
            if (bin < 0)           bin  =  0;
            if (bin >= BIN_COUNT)  bin  =  BIN_COUNT - 1;

            binCounts[bin]++;
            VghLantern__ProjectedEdges__FlatBvh__Union(binBounds, bin * 6, primitiveBounds, primitive * 6);
        }

        // Sweep left to right accumulating what a left hand side would look like,
        // then right to left comparing against it. Two linear passes, no nesting.
        const running  =  scratch.RunningBox;
        VghLantern__ProjectedEdges__FlatBvh__ResetBox(running, 0);
        let runningCount  =  0;

        for (let b = 0; b < BIN_COUNT; b++) {
            if (binCounts[b] > 0) VghLantern__ProjectedEdges__FlatBvh__Union(running, 0, binBounds, b * 6);
            runningCount  +=  binCounts[b];

            leftCounts[b]  =  runningCount;
            for (let k = 0; k < 6; k++) leftBounds[b * 6 + k]  =  running[k];
        }

        const parentArea  =  VghLantern__ProjectedEdges__FlatBvh__SurfaceArea(nodeBounds, boundsOffset);
        const inverseArea =  parentArea > 0 ? (1 / parentArea) : 0;

        let bestCost  =  Infinity;
        let bestBin   =  -1;

        VghLantern__ProjectedEdges__FlatBvh__ResetBox(running, 0);
        let rightCount  =  0;

        for (let b = BIN_COUNT - 1; b > 0; b--) {
            if (binCounts[b] > 0) VghLantern__ProjectedEdges__FlatBvh__Union(running, 0, binBounds, b * 6);
            rightCount  +=  binCounts[b];

            const leftCount  =  leftCounts[b - 1];
            if (leftCount === 0 || rightCount === 0) continue;

            const cost  =  TRAVERSAL_COST + inverseArea * (
                (VghLantern__ProjectedEdges__FlatBvh__SurfaceArea(leftBounds, (b - 1) * 6) * leftCount) +
                (VghLantern__ProjectedEdges__FlatBvh__SurfaceArea(running, 0) * rightCount)
            );

            if (cost < bestCost) {
                bestCost  =  cost;
                bestBin   =  b;
            }
        }

        // A leaf costs one primitive test per primitive. If no split beats that, and
        // the range is small enough to be a leaf, stop here.
        if (bestBin < 0) {
            if (count <= maxLeafSize) return -1;
            return rangeStart + (count >> 1);
        }
        if (count <= maxLeafSize && bestCost >= count) return -1;

        // Partition in place. Anything that lands in a bin below the chosen boundary
        // goes left. The comparison repeats the binning arithmetic exactly so a
        // primitive cannot be binned one way here and another way above.
        let left   =  rangeStart;
        let right  =  rangeEnd - 1;

        while (left <= right) {
            const primitive  =  primIndex[left];
            let   bin        =  Math.floor((centroids[primitive * 3 + axis] - axisLow) * binScale);
            if (bin < 0)           bin  =  0;
            if (bin >= BIN_COUNT)  bin  =  BIN_COUNT - 1;

            if (bin < bestBin) {
                left++;
            } else {
                primIndex[left]   =  primIndex[right];
                primIndex[right]  =  primitive;
                right--;
            }
        }

        // A partition that put everything on one side would loop forever below.
        // Falling back to a halving keeps the build finite; it cannot happen given
        // the bin counts above, but the tree is built once and this costs nothing.
        if (left === rangeStart || left === rangeEnd) {
            if (count <= maxLeafSize) return -1;
            return rangeStart + (count >> 1);
        }

        return left;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Centre Split Build (three-mesh-bvh 0.9.9's Tree)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Require a Positive Whole Number Option
    // ------------------------------------------------------------
    // No default on purpose: the leaf size and the depth limit are part of the
    // tree, and a tree built to the wrong ones would quietly visit other pairs.
    function VghLantern__ProjectedEdges__FlatBvh__RequireCount(options, name) {
        const value  =  options ? options[name] : undefined;
        if (typeof value !== 'number' || !(value > 0) || Math.floor(value) !== value) {
            throw new Error('FlatBvh: BuildCentreSplit needs options.' + name + ' as a positive whole number.');
        }
        return value;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Hoare Partition, Through the Permutation
    // ------------------------------------------------------------
    // Port of three-mesh-bvh's sortUtils partition. The vendored one swaps the
    // index triples AND the bounds of the two primitives; here the permutation
    // array is swapped instead and the bounds are always read through it, which
    // reads the same numbers in the same order. A centre ON the split plane goes
    // right, as there. Returns the first slot of the right hand side.
    function VghLantern__ProjectedEdges__FlatBvh__PartitionCentres(primitiveBounds, boundsOffset, primIndex, start, count, axisOffset, pos) {
        let left   =  start;
        let right  =  start + count - 1;

        while (true) {
            while (left <= right && primitiveBounds[((primIndex[left] - boundsOffset) * 6) + axisOffset] < pos) {
                left++;
            }

            while (left <= right && primitiveBounds[((primIndex[right] - boundsOffset) * 6) + axisOffset] >= pos) {
                right--;
            }

            if (left < right) {
                const swap        =  primIndex[left];
                primIndex[left]   =  primIndex[right];
                primIndex[right]  =  swap;

                left++;
                right--;
            } else {
                return left;
            }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Build three-mesh-bvh's Tree Over One Root Range
    // ------------------------------------------------------------
    // primitiveBounds is the Float32 (centre, half extent) per axis that
    // IntersectKernel__PrimitiveBounds makes, for primitives boundsOffset onward.
    // The tree covers primitives rangeOffset to rangeOffset + rangeCount - 1, in
    // that starting order, exactly as buildTree covers one root range.
    //
    // Port of three-mesh-bvh 0.9.9 buildTree, getBounds and getOptimalSplit (CENTER):
    //
    //   BOUNDS    node box from centre minus and plus half extent, worked in double
    //             and stored as Float32; centroid box likewise stored as Float32.
    //   LEAF      when the count is at or under MaxLeafSize, or the depth has reached
    //             MaxDepth (the root is depth 0).
    //   AXIS      the longest edge of the centroid box, the first one on a tie.
    //   SPLIT     at the middle of the centroid box on that axis, in double.
    //   GIVE UP   a leaf when no axis is found, or the partition puts everything on
    //             one side (all the centres equal on the axis).
    //
    // A node's range is partitioned only after its ancestors' and before its
    // descendants', and sibling ranges never overlap, so working from a stack
    // reaches the same final order inside every leaf as the vendored recursion.
    //
    // MaxLeafCount is returned so the caller can refuse a tree three-mesh-bvh could
    // not store (it keeps a leaf's count in 16 bits).
    export function VghLantern__ProjectedEdges__FlatBvh__BuildCentreSplit(primitiveBounds, boundsOffset, rangeOffset, rangeCount, options) {
        const maxLeafSize  =  VghLantern__ProjectedEdges__FlatBvh__RequireCount(options, 'MaxLeafSize');
        const maxDepth     =  VghLantern__ProjectedEdges__FlatBvh__RequireCount(options, 'MaxDepth');

        const primIndex  =  new Uint32Array(rangeCount);
        for (let k = 0; k < rangeCount; k++) {
            primIndex[k]  =  rangeOffset + k;
        }

        if (!rangeCount) {
            const emptyBounds  =  new Float64Array(6);
            VghLantern__ProjectedEdges__FlatBvh__ResetBox(emptyBounds, 0);
            return {
                NodeBounds   : emptyBounds,
                NodeData     : new Uint32Array(2),
                PrimIndex    : primIndex,
                NodeCount    : 1,
                PrimCount    : 0,
                MaxLeafCount : 0
            };
        }

        const maximumNodes  =  (2 * rangeCount);
        const nodeBounds    =  new Float64Array(maximumNodes * 6);
        const nodeData      =  new Uint32Array(maximumNodes * 2);

        let nodeCount     =  1;
        let maxLeafCount  =  0;
        const stack       =  [ 0, 0, rangeCount, 0 ];                         // <-- Quadruples of node number, first slot, count, depth

        while (stack.length > 0) {
            const depth       =  stack.pop();
            const count       =  stack.pop();
            const start       =  stack.pop();
            const nodeNumber  =  stack.pop();

            // getBounds: the node box and the centroid box over the range
            let minx  =  Infinity, miny  =  Infinity, minz  =  Infinity;
            let maxx  = -Infinity, maxy  = -Infinity, maxz  = -Infinity;
            let cminx =  Infinity, cminy =  Infinity, cminz =  Infinity;
            let cmaxx = -Infinity, cmaxy = -Infinity, cmaxz = -Infinity;

            for (let s = start, end = start + count; s < end; s++) {
                const i  =  (primIndex[s] - boundsOffset) * 6;

                const cx  =  primitiveBounds[i];
                const hx  =  primitiveBounds[i + 1];
                const lx  =  cx - hx;
                const rx  =  cx + hx;
                if (lx < minx)  minx   =  lx;
                if (rx > maxx)  maxx   =  rx;
                if (cx < cminx) cminx  =  cx;
                if (cx > cmaxx) cmaxx  =  cx;

                const cy  =  primitiveBounds[i + 2];
                const hy  =  primitiveBounds[i + 3];
                const ly  =  cy - hy;
                const ry  =  cy + hy;
                if (ly < miny)  miny   =  ly;
                if (ry > maxy)  maxy   =  ry;
                if (cy < cminy) cminy  =  cy;
                if (cy > cmaxy) cmaxy  =  cy;

                const cz  =  primitiveBounds[i + 4];
                const hz  =  primitiveBounds[i + 5];
                const lz  =  cz - hz;
                const rz  =  cz + hz;
                if (lz < minz)  minz   =  lz;
                if (rz > maxz)  maxz   =  rz;
                if (cz < cminz) cminz  =  cz;
                if (cz > cmaxz) cmaxz  =  cz;
            }

            const at  =  nodeNumber * 6;
            nodeBounds[at]      =  Math.fround(minx);                         // <-- BVHNode.boundingData is a Float32Array
            nodeBounds[at + 1]  =  Math.fround(miny);
            nodeBounds[at + 2]  =  Math.fround(minz);
            nodeBounds[at + 3]  =  Math.fround(maxx);
            nodeBounds[at + 4]  =  Math.fround(maxy);
            nodeBounds[at + 5]  =  Math.fround(maxz);

            cminx  =  Math.fround(cminx);  cmaxx  =  Math.fround(cmaxx);      // <-- So is the centroid cache
            cminy  =  Math.fround(cminy);  cmaxy  =  Math.fround(cmaxy);
            cminz  =  Math.fround(cminz);  cmaxz  =  Math.fround(cmaxz);

            let splitSlot  =  -1;
            if (count > maxLeafSize && depth < maxDepth) {
                // getLongestEdgeIndex: strictly longer wins, so the first axis takes a tie
                let axis       =  -1;
                let splitDist  =  -Infinity;
                let dist       =  cmaxx - cminx;
                if (dist > splitDist) { splitDist  =  dist;  axis  =  0; }
                dist  =  cmaxy - cminy;
                if (dist > splitDist) { splitDist  =  dist;  axis  =  1; }
                dist  =  cmaxz - cminz;
                if (dist > splitDist) { splitDist  =  dist;  axis  =  2; }

                if (axis !== -1) {
                    const pos  =  (axis === 0) ? (cminx + cmaxx) / 2
                               :  (axis === 1) ? (cminy + cmaxy) / 2
                               :                 (cminz + cmaxz) / 2;

                    const splitOffset  =  VghLantern__ProjectedEdges__FlatBvh__PartitionCentres(
                        primitiveBounds, boundsOffset, primIndex, start, count, axis * 2, pos
                    );
                    if (splitOffset !== start && splitOffset !== start + count) {
                        splitSlot  =  splitOffset;
                    }
                }
            }

            const dataOffset  =  nodeNumber * 2;
            if (splitSlot < 0) {
                nodeData[dataOffset]      =  start;                           // <-- Leaf: first slot and how many
                nodeData[dataOffset + 1]  =  count;
                if (count > maxLeafCount) maxLeafCount  =  count;
                continue;
            }

            const leftNode   =  nodeCount;
            const rightNode  =  nodeCount + 1;
            nodeCount  +=  2;

            nodeData[dataOffset]      =  leftNode;                            // <-- Internal: right child is leftNode + 1
            nodeData[dataOffset + 1]  =  0;

            stack.push(rightNode, splitSlot, start + count - splitSlot, depth + 1);
            stack.push(leftNode,  start,     splitSlot - start,         depth + 1);
        }

        return {
            NodeBounds   : nodeBounds.slice(0, nodeCount * 6),
            NodeData     : nodeData.slice(0, nodeCount * 2),
            PrimIndex    : primIndex,
            NodeCount    : nodeCount,
            PrimCount    : rangeCount,
            MaxLeafCount : maxLeafCount
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
