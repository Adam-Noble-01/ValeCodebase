/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | INTERSECT KERNEL
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__IntersectKernel__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - IntersectKernel
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Find where two triangle meshes cut through one another, importing nothing
   CREATED    : 04-Dec-2026

   DESCRIPTION:
   - The triangle work of the cut line pass (EdgeExtractor__ExtractIntersectionEdges),
     written so that a module worker can load it. It imports nothing at all: import
     maps are document scoped, so a worker cannot resolve the bare 'three' and
     'three-mesh-bvh' that the vendored routine imports (rule 4 of the codebase
     note).
   - Every input and output is a typed array or a plain object of them, so it all
     survives postMessage with no reconstruction step.

   ---------------------------------------------------------------------------

   THIS IS A PORT, NOT A REIMPLEMENTATION

   The cut lines are part of the drawing, and the drawing must not change when this
   work moves into the workers. So nothing here is new mathematics. It is a line for
   line port of exactly what the vendored pass runs, in the same order of floating
   point operations, so that the same inputs give the same bits:

     three-edge-projection 0.0.10
         utils/generateIntersectionEdges.js   the per pair callback and its two
                                              filters (triangles sharing an edge,
                                              faces near parallel)
         utils/triangleLineUtils.js           isLineTriangleEdge

     three-mesh-bvh 0.9.9
         core/cast/bvhcast.js                 the dual tree descent (_traverse)
         core/MeshBVH.js                      bvhcast's triangle loop and
                                              computePrimitiveBounds
         core/build/geometryUtils.js          getRootPrimitiveRanges
         math/ExtendedTriangle.js             update, intersectsTriangle and every
                                              degenerate and coplanar case
         math/SeparatingAxisBounds.js         setFromPoints, isSeparated

     three.js r184
         Vector3, Triangle, Plane, Line3, Box3 and Matrix4.invert, inlined in the
         same operation order

   Positions are read exactly as BufferAttribute.getX/getY/getZ return them (the
   Float32 values of the geometry), transforms are doubles, and every tolerance is
   the vendored one. Where the vendored code has a quirk it is kept, and marked.

   ---------------------------------------------------------------------------

   THE TREES ARE THE SAME TREES

   The pass descends two bounding volume hierarchies at once, and which triangle
   pairs it ever looks at depends on the shape of those trees: at a contact (a part
   resting exactly on another) a pair can pass the box test in one frame and fail
   it in the other. A different tree could therefore find a contact line the
   vendored pass does not, or miss one it does.

   So the trees are not merely similar. FlatBvh__BuildCentreSplit builds what
   three-mesh-bvh 0.9.9 builds for these meshes: the CENTER strategy, leaf size 1,
   depth 40, the same Float32 primitive bounds, the same Hoare partition. Same
   nodes, same boxes, same left and right, same order inside a leaf. The descent
   below then visits the same pairs in the same order, and the lines come out in
   the same order as well as being the same lines.

   The tree builder is passed in to PrepareGeometry rather than imported, which is
   what keeps this file free of imports.

   ---------------------------------------------------------------------------

   WHAT IS LEFT OUT, AND WHY IT CHANGES NOTHING

     EARLY EXIT     bvhcast stops when a callback returns true. The cut line
                    callback never does (it returns false or nothing), so every
                    branch of the descent is always taken. The plumbing for it is
                    omitted rather than carried as dead code.

     NODE NUMBERS   The depth and node index arguments bvhcast passes to its
                    callbacks are identifiers for callers that want them. The cut
                    line callback ignores them.

     OBJECT POOLS   Box3 and ExtendedTriangle objects are replaced by plain
                    numbers and a box stack. The arithmetic is unchanged.

   ---------------------------------------------------------------------------

   PUBLIC API:
       RootRanges(vertexCount, drawStart, drawCount, groups) -> [{ offset, count }]
       PrimitiveBounds(positions, index, offset, count)      -> Float32Array
       PrepareGeometry(source, buildCentreSplit)             -> prepared geometry
       SourceFromGeometry(geometry, copyArrays)              -> source
       CreateSink(initialLines)                              -> { Lines, Count }
       Intersect(geometryA, geometryB, matrixBToA, sink)     -> lines appended

       A source is { Positions, Index, VertexCount, DrawStart, DrawCount, Groups }:
       Positions as getX/getY/getZ give them, three per vertex (Float32Array or
       Float64Array); Index the index array or null; VertexCount the index count,
       or the position count when there is no index; DrawStart and DrawCount the
       geometry's drawRange; Groups its groups as [{ start, count }].

       Lines are six doubles each, start then end, in the frame of geometry A:
       exactly what EdgeExtractor reads out of the vendored ProjectionEdges.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.7 - Created (Build 2 of the progressive renderer:
                 the cut lines in the workers).

   ============================================================================= */

// =============================================================================
// REGION | Projected Edges Intersect Kernel Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tolerances Carried From the Vendored Implementation
    // ------------------------------------------------------------
    // Each is the vendored value under the vendored name's meaning. None of them is
    // a setting: changing one would change the drawing.
    const FLOAT32_EPSILON          =  Math.pow(2, -24);                       // <-- three-mesh-bvh core/Constants.js
    const ZERO_EPSILON             =  1e-15;                                  // <-- ExtendedTriangle.js
    const ZERO_EPSILON_SQR         =  ZERO_EPSILON * ZERO_EPSILON;            // <-- ExtendedTriangle.js
    const SHARED_CORNER_DISTANCE   =  1e-10;                                  // <-- generateIntersectionEdges.js areVectorsEqual
    const LINE_EDGE_EPSILON        =  1e-16;                                  // <-- triangleLineUtils.js EPSILON, compared with a SQUARED distance
    const LINE_STRIDE              =  6;                                      // <-- Start xyz, end xyz
    const BOX_STACK_LEVELS         =  128;                                    // <-- Grown if ever exceeded: two trees of depth 40 need 81
    const MAX_LEAF_COUNT           =  65535;                                  // <-- three-mesh-bvh stores a leaf's count in a uint16
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Tree Every Geometry Gets
    // ------------------------------------------------------------
    // What the vendored pass asks three-mesh-bvh for: EdgeExtractor's own fallback
    // builds at maxLeafSize 1, ModelStage primes at the config's BvhMaxLeafSize
    // (also 1), and both take the library's default CENTER strategy and depth 40.
    const TREE_OPTIONS  =  { MaxLeafSize : 1, MaxDepth : 40 };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | One Intersect Call's Working State
    // ------------------------------------------------------------
    // The descent recurses, so the two trees, the two matrices and the sink are
    // held here for the duration of one call rather than threaded through every
    // frame. A worker runs one call at a time, so nothing is ever shared.
    let   _geometryA  =  null;
    let   _geometryB  =  null;
    let   _treeA      =  null;
    let   _treeB      =  null;
    let   _sink       =  null;

    const _matrixBToA =  new Float64Array(16);
    const _matrixAToB =  new Float64Array(16);

    let   _boxStack   =  new Float64Array(BOX_STACK_LEVELS * 6);              // <-- Level 0 holds the root box; a frame at level L writes only slot L
    // ------------------------------------------------------------


    // MODULE VARIABLES | Scratch Values for the Triangle Test
    // ------------------------------------------------------------
    // The vendored code keeps these as module level Vector3, Vector2 and Line3
    // objects shared by every call (tmpVec, dir1, dir2, bounds1, edge1 and so on).
    // They are plain numbers here, written before they are read on every path.
    let _px = 0, _py = 0, _pz = 0;                                            // <-- The point ApplyMatrix just transformed
    let _satMin = 0, _satMax = 0;                                             // <-- The bounds SatBounds just measured

    let _bounds1x = 0, _bounds1y = 0, _bounds2x = 0, _bounds2y = 0;
    let _edgeSx = 0, _edgeSy = 0, _edgeSz = 0, _edgeEx = 0, _edgeEy = 0, _edgeEz = 0;
    let _edge1Sx = 0, _edge1Sy = 0, _edge1Sz = 0, _edge1Ex = 0, _edge1Ey = 0, _edge1Ez = 0;
    let _edge2Sx = 0, _edge2Sy = 0, _edge2Sz = 0, _edge2Ex = 0, _edge2Ey = 0, _edge2Ez = 0;

    // generateIntersectionEdges' module level _line: the target every triangle test
    // writes. Every path that returns true writes both ends first, so its value
    // never leaks from one pair into the next.
    let _lineSx = 0, _lineSy = 0, _lineSz = 0, _lineEx = 0, _lineEy = 0, _lineEz = 0;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Geometry Preparation
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Draw Range as a Primitive Range
    // ------------------------------------------------------------
    // Port of geometryUtils.js getFullPrimitiveRange with no user range, which is
    // how GeometryBVH calls it.
    function VghLantern__ProjectedEdges__IntersectKernel__FullPrimitiveRange(vertexCount, drawStart, drawCount, stride) {
        const primitiveCount  =  vertexCount / stride;
        const start           =  drawStart / stride;
        const end             =  (drawStart + drawCount) / stride;

        const offset  =  Math.max(0, start);
        const count   =  Math.min(primitiveCount, end) - offset;
        return {
            offset : Math.floor(offset),
            count  : Math.floor(count)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Ranges That Each Need Their Own Tree Root
    // ------------------------------------------------------------
    // Port of geometryUtils.js getRootPrimitiveRanges at stride 3 (triangles). One
    // range per span of the index that a distinct set of draw groups covers, so a
    // geometry with groups gets one root per group, exactly as the vendored tree.
    //
    // QUIRK KEPT: the sort compares a.type, which the events never carry, so ties
    // always answer 1. Kept verbatim so the same engine sorts the same events into
    // the same order.
    export function VghLantern__ProjectedEdges__IntersectKernel__RootRanges(vertexCount, drawStart, drawCount, groups) {
        const stride     =  3;
        const drawRange  =  VghLantern__ProjectedEdges__IntersectKernel__FullPrimitiveRange(vertexCount, drawStart, drawCount, stride);

        const primitiveRanges  =  [];
        const groupList        =  groups || [];
        for (let g = 0; g < groupList.length; g++) {
            primitiveRanges.push({
                offset : groupList[g].start / stride,
                count  : groupList[g].count / stride
            });
        }

        if (!primitiveRanges.length) {
            return [ drawRange ];
        }

        const ranges          =  [];
        const drawRangeStart  =  drawRange.offset;
        const drawRangeEnd    =  drawRange.offset + drawRange.count;

        const primitiveCount  =  vertexCount / stride;
        const events          =  [];
        for (let g = 0; g < primitiveRanges.length; g++) {
            const offset      =  primitiveRanges[g].offset;
            const count       =  primitiveRanges[g].count;
            const groupStart  =  offset;
            const groupCount  =  isFinite(count) ? count : (primitiveCount - offset);
            const groupEnd    =  (offset + groupCount);

            if (groupStart < drawRangeEnd && groupEnd > drawRangeStart) {
                events.push({ pos : Math.max(drawRangeStart, groupStart), isStart : true });
                events.push({ pos : Math.min(drawRangeEnd, groupEnd),     isStart : false });
            }
        }

        events.sort(function(a, b) {
            if (a.pos !== b.pos) {
                return a.pos - b.pos;
            } else {
                return a.type === 'end' ? -1 : 1;                             // <-- The vendored quirk: see above
            }
        });

        let activeGroups  =  0;
        let lastPos       =  null;
        for (let e = 0; e < events.length; e++) {
            const newPos  =  events[e].pos;
            if (activeGroups !== 0 && newPos !== lastPos) {
                ranges.push({
                    offset : lastPos,
                    count  : newPos - lastPos
                });
            }

            activeGroups  +=  events[e].isStart ? 1 : -1;
            lastPos        =  newPos;
        }

        return ranges;
    }
    // ------------------------------------------------------------


    // FUNCTION | Each Triangle's Bounds, as the Tree Builder Sorts Them
    // ------------------------------------------------------------
    // Port of MeshBVH.computePrimitiveBounds: centre and half extent per axis,
    // widened by FLOAT32_EPSILON scaled to the size of the numbers, and stored as
    // FLOAT32. The rounding is part of the tree: the vendored builder keeps these in
    // a Float32Array, and the node boxes and split planes are taken from the
    // rounded values.
    //
    // Triangle i is index[3i], index[3i+1], index[3i+2], or 3i, 3i+1, 3i+2 when
    // there is no index (three-mesh-bvh adds an identity index, which is the same).
    export function VghLantern__ProjectedEdges__IntersectKernel__PrimitiveBounds(positions, index, offset, count) {
        const target  =  new Float32Array(6 * count);

        for (let i = offset, l = offset + count; i < l; i++) {
            const tri3               =  i * 3;
            const boundsIndexOffset  =  (i - offset) * 6;

            let ai  =  tri3 + 0;
            let bi  =  tri3 + 1;
            let ci  =  tri3 + 2;

            if (index) {
                ai  =  index[ai];
                bi  =  index[bi];
                ci  =  index[ci];
            }

            for (let el = 0; el < 3; el++) {
                const a  =  positions[(ai * 3) + el];
                const b  =  positions[(bi * 3) + el];
                const c  =  positions[(ci * 3) + el];

                let min  =  a;
                if (b < min) min  =  b;
                if (c < min) min  =  c;

                let max  =  a;
                if (b > max) max  =  b;
                if (c > max) max  =  c;

                const halfExtents  =  (max - min) / 2;
                const el2          =  el * 2;
                target[boundsIndexOffset + el2 + 0]  =  min + halfExtents;
                target[boundsIndexOffset + el2 + 1]  =  halfExtents + (Math.abs(min) + halfExtents) * FLOAT32_EPSILON;
            }
        }

        return target;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Geometry's Trees and Hold It Ready for Intersect
    // ------------------------------------------------------------
    // buildCentreSplit is FlatBvh__BuildCentreSplit, passed in so that this file
    // imports nothing. One tree per root range, over one bounds array covering the
    // full span, as buildPackedTree does.
    //
    // A geometry the vendored builder cannot build (no ranges at all) throws here as
    // it throws there, so a caller falls back to the vendored path and fails the
    // same way rather than quietly drawing something different.
    export function VghLantern__ProjectedEdges__IntersectKernel__PrepareGeometry(source, buildCentreSplit) {
        const ranges  =  VghLantern__ProjectedEdges__IntersectKernel__RootRanges(
            source.VertexCount, source.DrawStart, source.DrawCount, source.Groups
        );
        if (!ranges.length) {
            throw new Error('IntersectKernel: the geometry has no primitive ranges to build a tree over.');
        }

        // A draw group that starts or ends part way through a triangle gives the
        // vendored builder fractional ranges, which it walks with fractional
        // counters. Nothing the app builds does that; refusing it here sends such a
        // geometry back to the vendored pass rather than through a different walk.
        for (let r = 0; r < ranges.length; r++) {
            if (Math.floor(ranges[r].offset) !== ranges[r].offset || Math.floor(ranges[r].count) !== ranges[r].count) {
                throw new Error('IntersectKernel: a draw group does not fall on whole triangles.');
            }
        }

        const firstRange  =  ranges[0];
        const lastRange   =  ranges[ranges.length - 1];
        const fullOffset  =  firstRange.offset;
        const fullCount   =  lastRange.offset + lastRange.count - firstRange.offset;

        const bounds  =  VghLantern__ProjectedEdges__IntersectKernel__PrimitiveBounds(
            source.Positions, source.Index, fullOffset, fullCount
        );

        const roots  =  [];
        let   triangleCount  =  0;
        for (let r = 0; r < ranges.length; r++) {
            const tree  =  buildCentreSplit(bounds, fullOffset, ranges[r].offset, ranges[r].count, TREE_OPTIONS);
            if (tree.MaxLeafCount > MAX_LEAF_COUNT) {
                throw new Error('IntersectKernel: a leaf holds more triangles than three-mesh-bvh can count.');
            }
            roots.push(tree);
            triangleCount  +=  tree.PrimCount;
        }

        return {
            Positions     : source.Positions,
            Index         : source.Index,
            Roots         : roots,
            TriangleCount : triangleCount
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Read a Geometry Into a Source, Without Importing three.js
    // ------------------------------------------------------------
    // Duck typed, so this file still imports nothing: anything with the shape of a
    // BufferGeometry will do. Positions are read exactly as getX, getY and getZ
    // return them, which for the usual Float32, non normalised, non interleaved
    // attribute is the array itself.
    //
    // copyArrays true copies everything: the source is a snapshot, immune to
    // anything that changes the geometry afterwards (a three-mesh-bvh build
    // reorders the index in place), which is what a source bound for a worker
    // needs while its shards are still being dealt. false shares the geometry's
    // own arrays, for a reader that is finished before it returns.
    //
    // Capture a geometry BEFORE anything reorders its index. A shared component
    // geometry may already have been reordered by an earlier lantern. Either order
    // gives the same cut lines (the CENTER tree does not depend on it), but only if
    // the kernel and whatever it is compared with start from the same one.
    export function VghLantern__ProjectedEdges__IntersectKernel__SourceFromGeometry(geometry, copyArrays) {
        if (typeof copyArrays !== 'boolean') {
            throw new Error('IntersectKernel: SourceFromGeometry needs copyArrays as true or false.');
        }

        const position  =  geometry.attributes.position;
        let   positions;

        if (position.array instanceof Float32Array &&
            position.normalized !== true &&
            position.isInterleavedBufferAttribute !== true &&
            position.itemSize === 3) {

            positions  =  copyArrays ? position.array.slice(0, position.count * 3) : position.array;
        } else {
            positions  =  new Float64Array(position.count * 3);
            for (let v = 0; v < position.count; v++) {
                positions[v * 3]      =  position.getX(v);
                positions[v * 3 + 1]  =  position.getY(v);
                positions[v * 3 + 2]  =  position.getZ(v);
            }
        }

        const groups  =  [];
        const source  =  geometry.groups || [];
        for (let g = 0; g < source.length; g++) {
            groups.push({ start : source[g].start, count : source[g].count });
        }

        let index  =  null;
        if (geometry.index) index  =  copyArrays ? geometry.index.array.slice() : geometry.index.array;

        return {
            Positions   : positions,
            Index       : index,
            VertexCount : geometry.index ? geometry.index.count : position.count,
            DrawStart   : geometry.drawRange.start,
            DrawCount   : geometry.drawRange.count,
            Groups      : groups
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Output Sink
// -----------------------------------------------------------------------------

    // FUNCTION | A Growable Buffer of Lines
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__IntersectKernel__CreateSink(initialLines) {
        const capacity  =  (typeof initialLines === 'number' && initialLines > 0) ? initialLines : 256;
        return {
            Lines : new Float64Array(capacity * LINE_STRIDE),
            Count : 0
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Append One Line, Doubling the Buffer When Full
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__IntersectKernel__SinkPush(sink, sx, sy, sz, ex, ey, ez) {
        let at  =  sink.Count * LINE_STRIDE;
        if (at + LINE_STRIDE > sink.Lines.length) {
            const grown  =  new Float64Array(Math.max(sink.Lines.length * 2, LINE_STRIDE * 64));
            grown.set(sink.Lines);
            sink.Lines  =  grown;
        }

        const lines  =  sink.Lines;
        lines[at]      =  sx;
        lines[at + 1]  =  sy;
        lines[at + 2]  =  sz;
        lines[at + 3]  =  ex;
        lines[at + 4]  =  ey;
        lines[at + 5]  =  ez;
        sink.Count++;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Matrix and Box Arithmetic (three.js r184)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Matrix4.invert, Into a Separate Array
    // ------------------------------------------------------------
    // Port of three.js r184 Matrix4.invert, which bvhcast applies to a copy of the
    // matrix it is given. Every n is read before anything is written, as there.
    function VghLantern__ProjectedEdges__IntersectKernel__InvertMatrix(te, out) {
        const n11 = te[ 0 ], n21 = te[ 1 ], n31 = te[ 2 ], n41 = te[ 3 ],
              n12 = te[ 4 ], n22 = te[ 5 ], n32 = te[ 6 ], n42 = te[ 7 ],
              n13 = te[ 8 ], n23 = te[ 9 ], n33 = te[ 10 ], n43 = te[ 11 ],
              n14 = te[ 12 ], n24 = te[ 13 ], n34 = te[ 14 ], n44 = te[ 15 ],

              t1 = n11 * n22 - n21 * n12,
              t2 = n11 * n32 - n31 * n12,
              t3 = n11 * n42 - n41 * n12,
              t4 = n21 * n32 - n31 * n22,
              t5 = n21 * n42 - n41 * n22,
              t6 = n31 * n42 - n41 * n32,
              t7 = n13 * n24 - n23 * n14,
              t8 = n13 * n34 - n33 * n14,
              t9 = n13 * n44 - n43 * n14,
              t10 = n23 * n34 - n33 * n24,
              t11 = n23 * n44 - n43 * n24,
              t12 = n33 * n44 - n43 * n34;

        const det = t1 * t12 - t2 * t11 + t3 * t10 + t4 * t9 - t5 * t8 + t6 * t7;

        if ( det === 0 ) {
            for (let k = 0; k < 16; k++) out[k]  =  0;
            return;
        }

        const detInv = 1 / det;

        out[ 0 ] = ( n22 * t12 - n32 * t11 + n42 * t10 ) * detInv;
        out[ 1 ] = ( n31 * t11 - n21 * t12 - n41 * t10 ) * detInv;
        out[ 2 ] = ( n24 * t6 - n34 * t5 + n44 * t4 ) * detInv;
        out[ 3 ] = ( n33 * t5 - n23 * t6 - n43 * t4 ) * detInv;

        out[ 4 ] = ( n32 * t9 - n12 * t12 - n42 * t8 ) * detInv;
        out[ 5 ] = ( n11 * t12 - n31 * t9 + n41 * t8 ) * detInv;
        out[ 6 ] = ( n34 * t3 - n14 * t6 - n44 * t2 ) * detInv;
        out[ 7 ] = ( n13 * t6 - n33 * t3 + n43 * t2 ) * detInv;

        out[ 8 ] = ( n12 * t11 - n22 * t9 + n42 * t7 ) * detInv;
        out[ 9 ] = ( n21 * t9 - n11 * t11 - n41 * t7 ) * detInv;
        out[ 10 ] = ( n14 * t5 - n24 * t3 + n44 * t1 ) * detInv;
        out[ 11 ] = ( n23 * t3 - n13 * t5 - n43 * t1 ) * detInv;

        out[ 12 ] = ( n22 * t8 - n12 * t10 - n32 * t7 ) * detInv;
        out[ 13 ] = ( n11 * t10 - n21 * t8 + n31 * t7 ) * detInv;
        out[ 14 ] = ( n24 * t2 - n14 * t4 - n34 * t1 ) * detInv;
        out[ 15 ] = ( n13 * t4 - n23 * t2 + n33 * t1 ) * detInv;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Vector3.applyMatrix4, Into _px, _py, _pz
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__IntersectKernel__ApplyMatrix(e, x, y, z) {
        const w = 1 / ( e[ 3 ] * x + e[ 7 ] * y + e[ 11 ] * z + e[ 15 ] );

        _px = ( e[ 0 ] * x + e[ 4 ] * y + e[ 8 ] * z + e[ 12 ] ) * w;
        _py = ( e[ 1 ] * x + e[ 5 ] * y + e[ 9 ] * z + e[ 13 ] ) * w;
        _pz = ( e[ 2 ] * x + e[ 6 ] * y + e[ 10 ] * z + e[ 14 ] ) * w;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Box3.applyMatrix4, From One Six Number Box Into Another
    // ------------------------------------------------------------
    // The eight corners in Box3's own binary order, each through applyMatrix4, then
    // setFromPoints: makeEmpty and expandByPoint with Math.min and Math.max. An
    // empty box is returned unchanged, as there.
    function VghLantern__ProjectedEdges__IntersectKernel__TransformBox(source, sourceAt, e, target, targetAt) {
        const minX  =  source[sourceAt];
        const minY  =  source[sourceAt + 1];
        const minZ  =  source[sourceAt + 2];
        const maxX  =  source[sourceAt + 3];
        const maxY  =  source[sourceAt + 4];
        const maxZ  =  source[sourceAt + 5];

        if ((maxX < minX) || (maxY < minY) || (maxZ < minZ)) {
            target[targetAt]      =  minX;
            target[targetAt + 1]  =  minY;
            target[targetAt + 2]  =  minZ;
            target[targetAt + 3]  =  maxX;
            target[targetAt + 4]  =  maxY;
            target[targetAt + 5]  =  maxZ;
            return;
        }

        let loX  =   Infinity, loY  =   Infinity, loZ  =   Infinity;
        let hiX  =  -Infinity, hiY  =  -Infinity, hiZ  =  -Infinity;

        for (let corner = 0; corner < 8; corner++) {
            const x  =  (corner & 4) ? maxX : minX;                           // <-- 000, 001, 010 ... 111 as Box3 lists them
            const y  =  (corner & 2) ? maxY : minY;
            const z  =  (corner & 1) ? maxZ : minZ;

            VghLantern__ProjectedEdges__IntersectKernel__ApplyMatrix(e, x, y, z);

            loX  =  Math.min(loX, _px);
            loY  =  Math.min(loY, _py);
            loZ  =  Math.min(loZ, _pz);
            hiX  =  Math.max(hiX, _px);
            hiY  =  Math.max(hiY, _py);
            hiZ  =  Math.max(hiZ, _pz);
        }

        target[targetAt]      =  loX;
        target[targetAt + 1]  =  loY;
        target[targetAt + 2]  =  loZ;
        target[targetAt + 3]  =  hiX;
        target[targetAt + 4]  =  hiY;
        target[targetAt + 5]  =  hiZ;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Box3.intersectsBox, This Box P Against Box Q
    // ------------------------------------------------------------
    // Inclusive, and written in Box3's own form: a NaN anywhere answers false.
    function VghLantern__ProjectedEdges__IntersectKernel__BoxesIntersect(p, pAt, q, qAt) {
        return q[qAt + 3] >= p[pAt]     && q[qAt]     <= p[pAt + 3] &&
               q[qAt + 4] >= p[pAt + 1] && q[qAt + 1] <= p[pAt + 4] &&
               q[qAt + 5] >= p[pAt + 2] && q[qAt + 2] <= p[pAt + 5];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Extended Triangle (three-mesh-bvh 0.9.9)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Fresh Triangle Record
    // ------------------------------------------------------------
    // The fields of an ExtendedTriangle as plain numbers. The four separating axes
    // are satAxes[0..3]: the normal, a - b, b - c and c - a. The plane normal is a
    // copy of axis 0, as setFromNormalAndCoplanarPoint makes it.
    function VghLantern__ProjectedEdges__IntersectKernel__NewTriangle() {
        return {
            ax : 0, ay : 0, az : 0,
            bx : 0, by : 0, bz : 0,
            cx : 0, cy : 0, cz : 0,

            Axis     : new Float64Array(12),
            BoundMin : new Float64Array(4),
            BoundMax : new Float64Array(4),

            nx : 0, ny : 0, nz : 0, constant : 0,

            IsDegenerateIntoSegment : false,
            IsDegenerateIntoPoint   : false,
            dsx : 0, dsy : 0, dsz : 0,
            dex : 0, dey : 0, dez : 0,

            NeedsUpdate : true
        };
    }

    const _tri1  =  VghLantern__ProjectedEdges__IntersectKernel__NewTriangle();
    const _tri2  =  VghLantern__ProjectedEdges__IntersectKernel__NewTriangle();
    // ------------------------------------------------------------


    // HELPER FUNCTION | TriangleUtilities.setTriangle
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__IntersectKernel__SetTriangle(tri, positions, index, triangleNumber) {
        const i  =  triangleNumber * 3;

        let i0  =  i;
        let i1  =  i + 1;
        let i2  =  i + 2;
        if (index) {
            i0  =  index[i0];
            i1  =  index[i1];
            i2  =  index[i2];
        }

        tri.ax  =  positions[i0 * 3];
        tri.ay  =  positions[(i0 * 3) + 1];
        tri.az  =  positions[(i0 * 3) + 2];

        tri.bx  =  positions[i1 * 3];
        tri.by  =  positions[(i1 * 3) + 1];
        tri.bz  =  positions[(i1 * 3) + 2];

        tri.cx  =  positions[i2 * 3];
        tri.cy  =  positions[(i2 * 3) + 1];
        tri.cz  =  positions[(i2 * 3) + 2];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Each Corner Through applyMatrix4
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__IntersectKernel__TransformTriangle(tri, e) {
        VghLantern__ProjectedEdges__IntersectKernel__ApplyMatrix(e, tri.ax, tri.ay, tri.az);
        tri.ax  =  _px;  tri.ay  =  _py;  tri.az  =  _pz;

        VghLantern__ProjectedEdges__IntersectKernel__ApplyMatrix(e, tri.bx, tri.by, tri.bz);
        tri.bx  =  _px;  tri.by  =  _py;  tri.bz  =  _pz;

        VghLantern__ProjectedEdges__IntersectKernel__ApplyMatrix(e, tri.cx, tri.cy, tri.cz);
        tri.cx  =  _px;  tri.cy  =  _py;  tri.cz  =  _pz;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | SeparatingAxisBounds.setFromPoints Over One Triangle
    // ------------------------------------------------------------
    // The points in the order a, b, c, as ExtendedTriangle.points lists them. The
    // result lands in _satMin and _satMax.
    function VghLantern__ProjectedEdges__IntersectKernel__SatBounds(axisX, axisY, axisZ, tri) {
        let min  =   Infinity;
        let max  =  -Infinity;
        let val;

        val  =  axisX * tri.ax + axisY * tri.ay + axisZ * tri.az;
        min  =  val < min ? val : min;
        max  =  val > max ? val : max;

        val  =  axisX * tri.bx + axisY * tri.by + axisZ * tri.bz;
        min  =  val < min ? val : min;
        max  =  val > max ? val : max;

        val  =  axisX * tri.cx + axisY * tri.cy + axisZ * tri.cz;
        min  =  val < min ? val : min;
        max  =  val > max ? val : max;

        _satMin  =  min;
        _satMax  =  max;
    }
    // ------------------------------------------------------------


    // FUNCTION | ExtendedTriangle.update
    // ------------------------------------------------------------
    // The normal is Triangle.getNormal: (c - b) cross (a - b), scaled by one over its
    // length, or zero for a degenerate triangle. Degeneracy is judged on the three
    // edge lengths against ZERO_EPSILON, and the degenerate segment's ends are the
    // vendored choice in each case (a to c, b to a, c to b).
    function VghLantern__ProjectedEdges__IntersectKernel__Update(tri) {
        const axis      =  tri.Axis;
        const boundMin  =  tri.BoundMin;
        const boundMax  =  tri.BoundMax;

        // AXIS 0 | Triangle.getNormal
        const tx   =  tri.cx - tri.bx;
        const ty   =  tri.cy - tri.by;
        const tz   =  tri.cz - tri.bz;
        const v0x  =  tri.ax - tri.bx;
        const v0y  =  tri.ay - tri.by;
        const v0z  =  tri.az - tri.bz;

        let nx  =  ty * v0z - tz * v0y;
        let ny  =  tz * v0x - tx * v0z;
        let nz  =  tx * v0y - ty * v0x;

        const targetLengthSq  =  nx * nx + ny * ny + nz * nz;
        if (targetLengthSq > 0) {
            const scalar  =  1 / Math.sqrt(targetLengthSq);
            nx  *=  scalar;
            ny  *=  scalar;
            nz  *=  scalar;
        } else {
            nx  =  0;
            ny  =  0;
            nz  =  0;
        }

        axis[0]  =  nx;  axis[1]  =  ny;  axis[2]  =  nz;
        VghLantern__ProjectedEdges__IntersectKernel__SatBounds(nx, ny, nz, tri);
        boundMin[0]  =  _satMin;  boundMax[0]  =  _satMax;

        // AXIS 1 | a - b
        axis[3]  =  tri.ax - tri.bx;  axis[4]  =  tri.ay - tri.by;  axis[5]  =  tri.az - tri.bz;
        VghLantern__ProjectedEdges__IntersectKernel__SatBounds(axis[3], axis[4], axis[5], tri);
        boundMin[1]  =  _satMin;  boundMax[1]  =  _satMax;

        // AXIS 2 | b - c
        axis[6]  =  tri.bx - tri.cx;  axis[7]  =  tri.by - tri.cy;  axis[8]  =  tri.bz - tri.cz;
        VghLantern__ProjectedEdges__IntersectKernel__SatBounds(axis[6], axis[7], axis[8], tri);
        boundMin[2]  =  _satMin;  boundMax[2]  =  _satMax;

        // AXIS 3 | c - a
        axis[9]  =  tri.cx - tri.ax;  axis[10]  =  tri.cy - tri.ay;  axis[11]  =  tri.cz - tri.az;
        VghLantern__ProjectedEdges__IntersectKernel__SatBounds(axis[9], axis[10], axis[11], tri);
        boundMin[3]  =  _satMin;  boundMax[3]  =  _satMax;

        const lengthAB  =  Math.sqrt(axis[3] * axis[3] + axis[4] * axis[4] + axis[5] * axis[5]);
        const lengthBC  =  Math.sqrt(axis[6] * axis[6] + axis[7] * axis[7] + axis[8] * axis[8]);
        const lengthCA  =  Math.sqrt(axis[9] * axis[9] + axis[10] * axis[10] + axis[11] * axis[11]);

        tri.IsDegenerateIntoPoint    =  false;
        tri.IsDegenerateIntoSegment  =  false;

        if (lengthAB < ZERO_EPSILON) {
            if (lengthBC < ZERO_EPSILON || lengthCA < ZERO_EPSILON) {
                tri.IsDegenerateIntoPoint  =  true;
            } else {
                tri.IsDegenerateIntoSegment  =  true;
                tri.dsx  =  tri.ax;  tri.dsy  =  tri.ay;  tri.dsz  =  tri.az;
                tri.dex  =  tri.cx;  tri.dey  =  tri.cy;  tri.dez  =  tri.cz;
            }
        } else if (lengthBC < ZERO_EPSILON) {
            if (lengthCA < ZERO_EPSILON) {
                tri.IsDegenerateIntoPoint  =  true;
            } else {
                tri.IsDegenerateIntoSegment  =  true;
                tri.dsx  =  tri.bx;  tri.dsy  =  tri.by;  tri.dsz  =  tri.bz;
                tri.dex  =  tri.ax;  tri.dey  =  tri.ay;  tri.dez  =  tri.az;
            }
        } else if (lengthCA < ZERO_EPSILON) {
            tri.IsDegenerateIntoSegment  =  true;
            tri.dsx  =  tri.cx;  tri.dsy  =  tri.cy;  tri.dsz  =  tri.cz;
            tri.dex  =  tri.bx;  tri.dey  =  tri.by;  tri.dez  =  tri.bz;
        }

        // Plane.setFromNormalAndCoplanarPoint(axis0, a)
        tri.nx        =  nx;
        tri.ny        =  ny;
        tri.nz        =  nz;
        tri.constant  =  -(tri.ax * nx + tri.ay * ny + tri.az * nz);

        tri.NeedsUpdate  =  false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Plane.distanceToPoint
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(tri, x, y, z) {
        return tri.nx * x + tri.ny * y + tri.nz * z + tri.constant;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Triangle.containsPoint, Through getBarycoord
    // ------------------------------------------------------------
    // A degenerate triangle (denominator exactly zero) contains nothing. The test is
    // on the barycentric (1 - u - v, v, u) exactly as three.js forms it.
    function VghLantern__ProjectedEdges__IntersectKernel__ContainsPoint(tri, x, y, z) {
        const v0x  =  tri.cx - tri.ax,  v0y  =  tri.cy - tri.ay,  v0z  =  tri.cz - tri.az;
        const v1x  =  tri.bx - tri.ax,  v1y  =  tri.by - tri.ay,  v1z  =  tri.bz - tri.az;
        const v2x  =  x - tri.ax,       v2y  =  y - tri.ay,       v2z  =  z - tri.az;

        const dot00  =  v0x * v0x + v0y * v0y + v0z * v0z;
        const dot01  =  v0x * v1x + v0y * v1y + v0z * v1z;
        const dot02  =  v0x * v2x + v0y * v2y + v0z * v2z;
        const dot11  =  v1x * v1x + v1y * v1y + v1z * v1z;
        const dot12  =  v1x * v2x + v1y * v2y + v1z * v2z;

        const denom  =  ( dot00 * dot11 - dot01 * dot01 );
        if (denom === 0) return false;

        const invDenom  =  1 / denom;
        const u  =  ( dot11 * dot02 - dot01 * dot12 ) * invDenom;
        const v  =  ( dot00 * dot12 - dot01 * dot02 ) * invDenom;

        const baryX  =  1 - u - v;
        const baryY  =  v;
        return ( baryX >= 0 ) && ( baryY >= 0 ) && ( ( baryX + baryY ) <= 1 );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Triangle Against Triangle (ExtendedTriangle.intersectsTriangle)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Write Both Ends of the Shared Line Target
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__IntersectKernel__SetLine(sx, sy, sz, ex, ey, ez) {
        _lineSx  =  sx;  _lineSy  =  sy;  _lineSz  =  sz;
        _lineEx  =  ex;  _lineEy  =  ey;  _lineEz  =  ez;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | coplanarIntersectsTriangle
    // ------------------------------------------------------------
    // Separating axis tests in the shared plane. QUIRK KEPT: an overlap answers true
    // with the target set to (0,0,0)-(0,0,0), which the cut line filters then test
    // as a line like any other.
    function VghLantern__ProjectedEdges__IntersectKernel__CoplanarIntersects(self, other) {
        let pnx, pny, pnz;
        if (!self.IsDegenerateIntoPoint && !self.IsDegenerateIntoSegment) {
            pnx  =  self.nx;   pny  =  self.ny;   pnz  =  self.nz;
        } else {
            pnx  =  other.nx;  pny  =  other.ny;  pnz  =  other.nz;
        }

        for (let i = 1; i < 4; i++) {
            const sax  =  self.Axis[i * 3];
            const say  =  self.Axis[(i * 3) + 1];
            const saz  =  self.Axis[(i * 3) + 2];

            VghLantern__ProjectedEdges__IntersectKernel__SatBounds(sax, say, saz, other);
            if (self.BoundMin[i] > _satMax || _satMin > self.BoundMax[i]) return false;

            // tempDir.copy(planeNormal).cross(sa)
            const tdx  =  pny * saz - pnz * say;
            const tdy  =  pnz * sax - pnx * saz;
            const tdz  =  pnx * say - pny * sax;

            VghLantern__ProjectedEdges__IntersectKernel__SatBounds(tdx, tdy, tdz, self);
            const selfMin  =  _satMin;
            const selfMax  =  _satMax;
            VghLantern__ProjectedEdges__IntersectKernel__SatBounds(tdx, tdy, tdz, other);
            if (selfMin > _satMax || _satMin > selfMax) return false;
        }

        for (let i = 1; i < 4; i++) {
            const sax  =  other.Axis[i * 3];
            const say  =  other.Axis[(i * 3) + 1];
            const saz  =  other.Axis[(i * 3) + 2];

            VghLantern__ProjectedEdges__IntersectKernel__SatBounds(sax, say, saz, self);
            if (other.BoundMin[i] > _satMax || _satMin > other.BoundMax[i]) return false;

            // tempDir.crossVectors(planeNormal, sa)
            const tdx  =  pny * saz - pnz * say;
            const tdy  =  pnz * sax - pnx * saz;
            const tdz  =  pnx * say - pny * sax;

            VghLantern__ProjectedEdges__IntersectKernel__SatBounds(tdx, tdy, tdz, self);
            const selfMin  =  _satMin;
            const selfMax  =  _satMax;
            VghLantern__ProjectedEdges__IntersectKernel__SatBounds(tdx, tdy, tdz, other);
            if (selfMin > _satMax || _satMin > selfMax) return false;
        }

        VghLantern__ProjectedEdges__IntersectKernel__SetLine(0, 0, 0, 0, 0, 0);
        return true;
    }
    // ------------------------------------------------------------


    // SUB HELPER FUNCTION | findSingleBounds, Into _edge and the Returned Bounds
    // ------------------------------------------------------------
    // The caller passes the corners already in the rotated order findIntersectionLine
    // Bounds chose. The two bound values are returned through _boundsTempX and
    // _boundsTempY by way of the caller copying them, see FindLineBounds.
    let _boundsTempX = 0, _boundsTempY = 0;
    function VghLantern__ProjectedEdges__IntersectKernel__FindSingleBounds(
        ax, ay, az, bx, by, bz, cx, cy, cz, aProj, bProj, cProj, aDist, bDist, cDist
    ) {
        let t  =  aDist / ( aDist - bDist );
        _boundsTempX  =  aProj + ( bProj - aProj ) * t;
        _edgeSx  =  ( bx - ax ) * t + ax;
        _edgeSy  =  ( by - ay ) * t + ay;
        _edgeSz  =  ( bz - az ) * t + az;

        t  =  aDist / ( aDist - cDist );
        _boundsTempY  =  aProj + ( cProj - aProj ) * t;
        _edgeEx  =  ( cx - ax ) * t + ax;
        _edgeEy  =  ( cy - ay ) * t + ay;
        _edgeEz  =  ( cz - az ) * t + az;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | findIntersectionLineBounds
    // ------------------------------------------------------------
    // Returns true for the coplanar case (all three distances zero), as there. The
    // corner order passed on in each branch is the vendored one, character for
    // character: c a b, b a c, a b c, b a c, c a b.
    function VghLantern__ProjectedEdges__IntersectKernel__FindLineBounds(self, aProj, bProj, cProj, abDist, acDist, aDist, bDist, cDist) {
        if (abDist > 0) {
            VghLantern__ProjectedEdges__IntersectKernel__FindSingleBounds(
                self.cx, self.cy, self.cz, self.ax, self.ay, self.az, self.bx, self.by, self.bz,
                cProj, aProj, bProj, cDist, aDist, bDist
            );
        } else if (acDist > 0) {
            VghLantern__ProjectedEdges__IntersectKernel__FindSingleBounds(
                self.bx, self.by, self.bz, self.ax, self.ay, self.az, self.cx, self.cy, self.cz,
                bProj, aProj, cProj, bDist, aDist, cDist
            );
        } else if (bDist * cDist > 0 || aDist != 0) {                         // eslint-disable-line eqeqeq
            VghLantern__ProjectedEdges__IntersectKernel__FindSingleBounds(
                self.ax, self.ay, self.az, self.bx, self.by, self.bz, self.cx, self.cy, self.cz,
                aProj, bProj, cProj, aDist, bDist, cDist
            );
        } else if (bDist != 0) {                                              // eslint-disable-line eqeqeq
            VghLantern__ProjectedEdges__IntersectKernel__FindSingleBounds(
                self.bx, self.by, self.bz, self.ax, self.ay, self.az, self.cx, self.cy, self.cz,
                bProj, aProj, cProj, bDist, aDist, cDist
            );
        } else if (cDist != 0) {                                              // eslint-disable-line eqeqeq
            VghLantern__ProjectedEdges__IntersectKernel__FindSingleBounds(
                self.cx, self.cy, self.cz, self.ax, self.ay, self.az, self.bx, self.by, self.bz,
                cProj, aProj, bProj, cDist, aDist, bDist
            );
        } else {
            return true;
        }

        return false;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | intersectTriangleSegment
    // ------------------------------------------------------------
    // A triangle against a triangle that has collapsed to a segment. The target is
    // written before containsPoint is asked, even when the answer is no, as there.
    function VghLantern__ProjectedEdges__IntersectKernel__TriangleSegment(triangle, degenerateTriangle) {
        const sx  =  degenerateTriangle.dsx, sy  =  degenerateTriangle.dsy, sz  =  degenerateTriangle.dsz;
        const ex  =  degenerateTriangle.dex, ey  =  degenerateTriangle.dey, ez  =  degenerateTriangle.dez;

        const startDist  =  VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(triangle, sx, sy, sz);
        const endDist    =  VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(triangle, ex, ey, ez);

        if (Math.abs(startDist) < ZERO_EPSILON) {
            if (Math.abs(endDist) < ZERO_EPSILON) {
                return VghLantern__ProjectedEdges__IntersectKernel__CoplanarIntersects(triangle, degenerateTriangle);
            } else {
                VghLantern__ProjectedEdges__IntersectKernel__SetLine(sx, sy, sz, sx, sy, sz);
                return VghLantern__ProjectedEdges__IntersectKernel__ContainsPoint(triangle, sx, sy, sz);
            }
        } else if (Math.abs(endDist) < ZERO_EPSILON) {
            VghLantern__ProjectedEdges__IntersectKernel__SetLine(ex, ey, ez, ex, ey, ez);
            return VghLantern__ProjectedEdges__IntersectKernel__ContainsPoint(triangle, ex, ey, ez);
        } else {
            // Plane.intersectLine(segment, tmpVec), clamped to the segment
            const dx  =  ex - sx;
            const dy  =  ey - sy;
            const dz  =  ez - sz;

            const denominator  =  triangle.nx * dx + triangle.ny * dy + triangle.nz * dz;

            let hit  =  false;
            let hx = 0, hy = 0, hz = 0;
            if (denominator === 0) {
                if (VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(triangle, sx, sy, sz) === 0) {
                    hit  =  true;
                    hx  =  sx;  hy  =  sy;  hz  =  sz;
                }
            } else {
                const t  =  - ( sx * triangle.nx + sy * triangle.ny + sz * triangle.nz + triangle.constant ) / denominator;
                if (!( t < 0 || t > 1 )) {
                    hit  =  true;
                    hx  =  sx + dx * t;
                    hy  =  sy + dy * t;
                    hz  =  sz + dz * t;
                }
            }

            if (hit) {
                VghLantern__ProjectedEdges__IntersectKernel__SetLine(hx, hy, hz, hx, hy, hz);
                return VghLantern__ProjectedEdges__IntersectKernel__ContainsPoint(triangle, hx, hy, hz);
            } else {
                return false;
            }
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | intersectTrianglePoint
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__IntersectKernel__TrianglePoint(triangle, degenerateTriangle) {
        const x  =  degenerateTriangle.ax, y  =  degenerateTriangle.ay, z  =  degenerateTriangle.az;

        if (Math.abs(VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(triangle, x, y, z)) < ZERO_EPSILON &&
            VghLantern__ProjectedEdges__IntersectKernel__ContainsPoint(triangle, x, y, z)) {
            VghLantern__ProjectedEdges__IntersectKernel__SetLine(x, y, z, x, y, z);
            return true;
        } else {
            return false;
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | intersectSegmentPoint
    // ------------------------------------------------------------
    // Line3.closestPointToPoint, clamped, then a squared distance against
    // ZERO_EPSILON_SQR. The clamp is MathUtils.clamp: max(0, min(1, t)).
    function VghLantern__ProjectedEdges__IntersectKernel__SegmentPoint(segmentTri, pointTri) {
        const sx  =  segmentTri.dsx, sy  =  segmentTri.dsy, sz  =  segmentTri.dsz;
        const ex  =  segmentTri.dex, ey  =  segmentTri.dey, ez  =  segmentTri.dez;
        const px  =  pointTri.ax,    py  =  pointTri.ay,    pz  =  pointTri.az;

        // closestPointToPointParameter(point, true)
        const startPx    =  px - sx, startPy    =  py - sy, startPz    =  pz - sz;
        const startEndX  =  ex - sx, startEndY  =  ey - sy, startEndZ  =  ez - sz;
        const startEnd2  =  startEndX * startEndX + startEndY * startEndY + startEndZ * startEndZ;

        let t;
        if (startEnd2 === 0) {
            t  =  0;
        } else {
            const startEnd_startP  =  startEndX * startPx + startEndY * startPy + startEndZ * startPz;
            t  =  startEnd_startP / startEnd2;
            t  =  Math.max(0, Math.min(1, t));
        }

        // delta(target).multiplyScalar(t).add(start)
        const cx  =  ( ex - sx ) * t + sx;
        const cy  =  ( ey - sy ) * t + sy;
        const cz  =  ( ez - sz ) * t + sz;

        const dx  =  px - cx, dy  =  py - cy, dz  =  pz - cz;
        if ((dx * dx + dy * dy + dz * dz) < ZERO_EPSILON_SQR) {
            VghLantern__ProjectedEdges__IntersectKernel__SetLine(px, py, pz, px, py, pz);
            return true;
        } else {
            return false;
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | handleDegenerateCases
    // ------------------------------------------------------------
    // Returns 1 or 0 for a decided case, or -1 for the general case (the vendored
    // function returns undefined there). The segment against segment test works in
    // x and y with a check on z, as the vendored one does.
    const DEGENERATE_UNDECIDED  =  -1;
    function VghLantern__ProjectedEdges__IntersectKernel__Degenerate(self, other) {
        if (self.IsDegenerateIntoSegment) {
            if (other.IsDegenerateIntoSegment) {
                const delta1x  =  self.dex - self.dsx,   delta1y  =  self.dey - self.dsy,   delta1z  =  self.dez - self.dsz;
                const delta2x  =  other.dex - other.dsx, delta2y  =  other.dey - other.dsy, delta2z  =  other.dez - other.dsz;
                const startDeltaX  =  other.dsx - self.dsx;
                const startDeltaY  =  other.dsy - self.dsy;

                const denom  =  delta1x * delta2y - delta1y * delta2x;
                if (Math.abs(denom) < ZERO_EPSILON) {
                    return 0;
                }

                const t  =  ( startDeltaX * delta2y - startDeltaY * delta2x ) / denom;
                const u  =  - ( delta1x * startDeltaY - delta1y * startDeltaX ) / denom;

                if (t < 0 || t > 1 || u < 0 || u > 1) {
                    return 0;
                }

                const z1  =  self.dsz + delta1z * t;
                const z2  =  other.dsz + delta2z * u;

                if (Math.abs(z1 - z2) < ZERO_EPSILON) {
                    const hx  =  self.dsx + delta1x * t;
                    const hy  =  self.dsy + delta1y * t;
                    const hz  =  self.dsz + delta1z * t;
                    VghLantern__ProjectedEdges__IntersectKernel__SetLine(hx, hy, hz, hx, hy, hz);
                    return 1;
                } else {
                    return 0;
                }
            } else if (other.IsDegenerateIntoPoint) {
                return VghLantern__ProjectedEdges__IntersectKernel__SegmentPoint(self, other) ? 1 : 0;
            } else {
                return VghLantern__ProjectedEdges__IntersectKernel__TriangleSegment(other, self) ? 1 : 0;
            }
        } else if (self.IsDegenerateIntoPoint) {
            if (other.IsDegenerateIntoPoint) {
                const dx  =  other.ax - self.ax, dy  =  other.ay - self.ay, dz  =  other.az - self.az;
                if ((dx * dx + dy * dy + dz * dz) < ZERO_EPSILON_SQR) {
                    VghLantern__ProjectedEdges__IntersectKernel__SetLine(self.ax, self.ay, self.az, self.ax, self.ay, self.az);
                    return 1;
                } else {
                    return 0;
                }
            } else if (other.IsDegenerateIntoSegment) {
                return VghLantern__ProjectedEdges__IntersectKernel__SegmentPoint(other, self) ? 1 : 0;
            } else {
                return VghLantern__ProjectedEdges__IntersectKernel__TrianglePoint(other, self) ? 1 : 0;
            }
        } else {
            if (other.IsDegenerateIntoPoint) {
                return VghLantern__ProjectedEdges__IntersectKernel__TrianglePoint(self, other) ? 1 : 0;
            } else if (other.IsDegenerateIntoSegment) {
                return VghLantern__ProjectedEdges__IntersectKernel__TriangleSegment(self, other) ? 1 : 0;
            }
        }

        return DEGENERATE_UNDECIDED;
    }
    // ------------------------------------------------------------


    // FUNCTION | ExtendedTriangle.intersectsTriangle(other, _line, true)
    // ------------------------------------------------------------
    // Moller's interval test after the degenerate cases, with the coplanar case
    // handed to the separating axis test. Both triangles are already updated by the
    // caller, as the vendored callback guarantees before it asks.
    function VghLantern__ProjectedEdges__IntersectKernel__IntersectsTriangle(self, other) {
        const res  =  VghLantern__ProjectedEdges__IntersectKernel__Degenerate(self, other);
        if (res !== DEGENERATE_UNDECIDED) {
            return res === 1;
        }

        let a1Dist  =  VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(other, self.ax, self.ay, self.az);
        let b1Dist  =  VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(other, self.bx, self.by, self.bz);
        let c1Dist  =  VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(other, self.cx, self.cy, self.cz);

        if (Math.abs(a1Dist) < ZERO_EPSILON) a1Dist  =  0;
        if (Math.abs(b1Dist) < ZERO_EPSILON) b1Dist  =  0;
        if (Math.abs(c1Dist) < ZERO_EPSILON) c1Dist  =  0;

        const a1b1Dist  =  a1Dist * b1Dist;
        const a1c1Dist  =  a1Dist * c1Dist;
        if (a1b1Dist > 0 && a1c1Dist > 0) {
            return false;
        }

        let a2Dist  =  VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(self, other.ax, other.ay, other.az);
        let b2Dist  =  VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(self, other.bx, other.by, other.bz);
        let c2Dist  =  VghLantern__ProjectedEdges__IntersectKernel__PlaneDistance(self, other.cx, other.cy, other.cz);

        if (Math.abs(a2Dist) < ZERO_EPSILON) a2Dist  =  0;
        if (Math.abs(b2Dist) < ZERO_EPSILON) b2Dist  =  0;
        if (Math.abs(c2Dist) < ZERO_EPSILON) c2Dist  =  0;

        const a2b2Dist  =  a2Dist * b2Dist;
        const a2c2Dist  =  a2Dist * c2Dist;
        if (a2b2Dist > 0 && a2c2Dist > 0) {
            return false;
        }

        // dir1.copy(plane1.normal).cross(dir2): the direction of the line
        const lineX  =  self.ny * other.nz - self.nz * other.ny;
        const lineY  =  self.nz * other.nx - self.nx * other.nz;
        const lineZ  =  self.nx * other.ny - self.ny * other.nx;

        let componentIndex  =  0;
        let maxComponent    =  Math.abs(lineX);
        const comp1         =  Math.abs(lineY);
        if (comp1 > maxComponent) {
            maxComponent    =  comp1;
            componentIndex  =  1;
        }

        const comp2  =  Math.abs(lineZ);
        if (comp2 > maxComponent) {
            componentIndex  =  2;
        }

        let a1Proj, b1Proj, c1Proj, a2Proj, b2Proj, c2Proj;
        if (componentIndex === 0) {
            a1Proj  =  self.ax;   b1Proj  =  self.bx;   c1Proj  =  self.cx;
            a2Proj  =  other.ax;  b2Proj  =  other.bx;  c2Proj  =  other.cx;
        } else if (componentIndex === 1) {
            a1Proj  =  self.ay;   b1Proj  =  self.by;   c1Proj  =  self.cy;
            a2Proj  =  other.ay;  b2Proj  =  other.by;  c2Proj  =  other.cy;
        } else {
            a1Proj  =  self.az;   b1Proj  =  self.bz;   c1Proj  =  self.cz;
            a2Proj  =  other.az;  b2Proj  =  other.bz;  c2Proj  =  other.cz;
        }

        if (VghLantern__ProjectedEdges__IntersectKernel__FindLineBounds(self, a1Proj, b1Proj, c1Proj, a1b1Dist, a1c1Dist, a1Dist, b1Dist, c1Dist)) {
            return VghLantern__ProjectedEdges__IntersectKernel__CoplanarIntersects(self, other);
        }
        _bounds1x  =  _boundsTempX;
        _bounds1y  =  _boundsTempY;
        _edge1Sx  =  _edgeSx;  _edge1Sy  =  _edgeSy;  _edge1Sz  =  _edgeSz;
        _edge1Ex  =  _edgeEx;  _edge1Ey  =  _edgeEy;  _edge1Ez  =  _edgeEz;

        if (VghLantern__ProjectedEdges__IntersectKernel__FindLineBounds(other, a2Proj, b2Proj, c2Proj, a2b2Dist, a2c2Dist, a2Dist, b2Dist, c2Dist)) {
            return VghLantern__ProjectedEdges__IntersectKernel__CoplanarIntersects(self, other);
        }
        _bounds2x  =  _boundsTempX;
        _bounds2y  =  _boundsTempY;
        _edge2Sx  =  _edgeSx;  _edge2Sy  =  _edgeSy;  _edge2Sz  =  _edgeSz;
        _edge2Ex  =  _edgeEx;  _edge2Ey  =  _edgeEy;  _edge2Ez  =  _edgeEz;

        if (_bounds1y < _bounds1x) {
            const tmp  =  _bounds1y;
            _bounds1y  =  _bounds1x;
            _bounds1x  =  tmp;

            let swap;
            swap  =  _edge1Sx;  _edge1Sx  =  _edge1Ex;  _edge1Ex  =  swap;
            swap  =  _edge1Sy;  _edge1Sy  =  _edge1Ey;  _edge1Ey  =  swap;
            swap  =  _edge1Sz;  _edge1Sz  =  _edge1Ez;  _edge1Ez  =  swap;
        }

        if (_bounds2y < _bounds2x) {
            const tmp  =  _bounds2y;
            _bounds2y  =  _bounds2x;
            _bounds2x  =  tmp;

            let swap;
            swap  =  _edge2Sx;  _edge2Sx  =  _edge2Ex;  _edge2Ex  =  swap;
            swap  =  _edge2Sy;  _edge2Sy  =  _edge2Ey;  _edge2Ey  =  swap;
            swap  =  _edge2Sz;  _edge2Sz  =  _edge2Ez;  _edge2Ez  =  swap;
        }

        if (_bounds1y < _bounds2x || _bounds2y < _bounds1x) {
            return false;
        }

        if (_bounds2x > _bounds1x) {
            _lineSx  =  _edge2Sx;  _lineSy  =  _edge2Sy;  _lineSz  =  _edge2Sz;
        } else {
            _lineSx  =  _edge1Sx;  _lineSy  =  _edge1Sy;  _lineSz  =  _edge1Sz;
        }

        if (_bounds2y < _bounds1y) {
            _lineEx  =  _edge2Ex;  _lineEy  =  _edge2Ey;  _lineEz  =  _edge2Ez;
        } else {
            _lineEx  =  _edge1Ex;  _lineEy  =  _edge1Ey;  _lineEz  =  _edge1Ez;
        }

        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Per Pair Callback (generateIntersectionEdges)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | areTrianglesOnEdge
    // ------------------------------------------------------------
    // Two or more of the nine corner pairings within 1e-10: the triangles share an
    // edge (or are the same triangle), and their meeting is not a cut line.
    function VghLantern__ProjectedEdges__IntersectKernel__AreOnEdge(t1, t2) {
        let tot  =  0;
        for (let i = 0; i < 3; i++) {
            const x0  =  i === 0 ? t1.ax : (i === 1 ? t1.bx : t1.cx);
            const y0  =  i === 0 ? t1.ay : (i === 1 ? t1.by : t1.cy);
            const z0  =  i === 0 ? t1.az : (i === 1 ? t1.bz : t1.cz);

            for (let j = 0; j < 3; j++) {
                const x1  =  j === 0 ? t2.ax : (j === 1 ? t2.bx : t2.cx);
                const y1  =  j === 0 ? t2.ay : (j === 1 ? t2.by : t2.cy);
                const z1  =  j === 0 ? t2.az : (j === 1 ? t2.bz : t2.cz);

                const dx  =  x0 - x1, dy  =  y0 - y1, dz  =  z0 - z1;
                if (Math.sqrt(dx * dx + dy * dy + dz * dz) < SHARED_CORNER_DISTANCE) {
                    tot++;
                }
            }
        }

        return tot >= 2;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | isLineTriangleEdge, Against the Shared Line Target
    // ------------------------------------------------------------
    // Both ends of the line on corners of the triangle (squared distance within
    // 1e-16): the line is an edge the triangle already has, not a cut.
    function VghLantern__ProjectedEdges__IntersectKernel__IsLineTriangleEdge(tri) {
        let startMatches  =  false;
        let endMatches    =  false;
        for (let i = 0; i < 3; i++) {
            const tx  =  i === 0 ? tri.ax : (i === 1 ? tri.bx : tri.cx);
            const ty  =  i === 0 ? tri.ay : (i === 1 ? tri.by : tri.cy);
            const tz  =  i === 0 ? tri.az : (i === 1 ? tri.bz : tri.cz);

            if (!startMatches) {
                const dx  =  _lineSx - tx, dy  =  _lineSy - ty, dz  =  _lineSz - tz;
                if ((dx * dx + dy * dy + dz * dz) <= LINE_EDGE_EPSILON) startMatches  =  true;
            }

            if (!endMatches) {
                const dx  =  _lineEx - tx, dy  =  _lineEy - ty, dz  =  _lineEz - tz;
                if ((dx * dx + dy * dy + dz * dz) <= LINE_EDGE_EPSILON) endMatches  =  true;
            }

            if (startMatches && endMatches) {
                return true;
            }
        }

        return startMatches && endMatches;
    }
    // ------------------------------------------------------------


    // FUNCTION | The intersectsTriangles Callback, One Pair of Triangles
    // ------------------------------------------------------------
    // The three tests in the vendored order: shared edge first (before either
    // triangle is updated), near parallel faces next (|n1 . n2| above 1 - 1e-6),
    // then the triangle test itself, keeping a line only when it is an edge of
    // neither triangle.
    function VghLantern__ProjectedEdges__IntersectKernel__TestPair(tri1, tri2) {
        if (VghLantern__ProjectedEdges__IntersectKernel__AreOnEdge(tri1, tri2)) {
            return;
        }

        if (tri1.NeedsUpdate) VghLantern__ProjectedEdges__IntersectKernel__Update(tri1);
        if (tri2.NeedsUpdate) VghLantern__ProjectedEdges__IntersectKernel__Update(tri2);

        if (Math.abs(tri1.nx * tri2.nx + tri1.ny * tri2.ny + tri1.nz * tri2.nz) > 1 - 1e-6) {
            return;
        }

        if (VghLantern__ProjectedEdges__IntersectKernel__IntersectsTriangle(tri1, tri2) &&
            !VghLantern__ProjectedEdges__IntersectKernel__IsLineTriangleEdge(tri1) &&
            !VghLantern__ProjectedEdges__IntersectKernel__IsLineTriangleEdge(tri2)) {
            VghLantern__ProjectedEdges__IntersectKernel__SinkPush(
                _sink, _lineSx, _lineSy, _lineSz, _lineEx, _lineEy, _lineEz
            );
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Dual Tree Descent (bvhcast)
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Two Leaves Met: Every Triangle of One Against the Other
    // ------------------------------------------------------------
    // MeshBVH.bvhcast's iterateOverDoubleTriangles. B's triangle is the outer loop
    // and is put into A's frame once per B triangle; A's is the inner loop. Both
    // are marked for update on every assignment, as there.
    function VghLantern__ProjectedEdges__IntersectKernel__LeafPair(offsetA, countA, offsetB, countB) {
        const primA      =  _treeA.PrimIndex;
        const primB      =  _treeB.PrimIndex;
        const positionsA =  _geometryA.Positions;
        const positionsB =  _geometryB.Positions;
        const indexA     =  _geometryA.Index;
        const indexB     =  _geometryB.Index;

        for (let i2 = offsetB, l2 = offsetB + countB; i2 < l2; i2++) {
            VghLantern__ProjectedEdges__IntersectKernel__SetTriangle(_tri2, positionsB, indexB, primB[i2]);
            VghLantern__ProjectedEdges__IntersectKernel__TransformTriangle(_tri2, _matrixBToA);
            _tri2.NeedsUpdate  =  true;

            for (let i1 = offsetA, l1 = offsetA + countA; i1 < l1; i1++) {
                VghLantern__ProjectedEdges__IntersectKernel__SetTriangle(_tri1, positionsA, indexA, primA[i1]);
                _tri1.NeedsUpdate  =  true;

                VghLantern__ProjectedEdges__IntersectKernel__TestPair(_tri1, _tri2);
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make Sure the Box Stack Has a Slot at This Level
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__IntersectKernel__EnsureLevel(level) {
        if ((level + 1) * 6 <= _boxStack.length) return;

        const grown  =  new Float64Array(_boxStack.length * 2);
        grown.set(_boxStack);
        _boxStack  =  grown;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | bvhcast's _traverse
    // ------------------------------------------------------------
    // node1 belongs to tree 1 and node2 to tree 2; reversed says tree 1 is B. The
    // box at currAt is node1's box in tree 2's frame. Three cases, as there:
    //
    //   BOTH LEAVES   hand the two ranges over, always as (A, B).
    //
    //   NODE2 A LEAF  swap: node2's box goes into tree 1's frame and is tested
    //                 against node1's children, which are then descended with the
    //                 roles reversed.
    //
    //   OTHERWISE     test node1's box against node2's children. Both hit: descend
    //                 both. One hit: descend it if node1 is a leaf, otherwise swap
    //                 as above using that child's box.
    //
    // Both child tests are made before either is descended, as the vendored code
    // insists ("otherwise the global boxes will be modified"). The box made by a
    // frame lives in that frame's own stack slot, which no deeper frame writes.
    function VghLantern__ProjectedEdges__IntersectKernel__Traverse(node1, node2, currAt, reversed, level) {
        const tree1   =  reversed ? _treeB : _treeA;
        const tree2   =  reversed ? _treeA : _treeB;
        const data1   =  tree1.NodeData;
        const data2   =  tree2.NodeData;

        const isLeaf1  =  data1[(node1 * 2) + 1] > 0;
        const isLeaf2  =  data2[(node2 * 2) + 1] > 0;

        if (isLeaf2 && isLeaf1) {
            if (reversed) {
                VghLantern__ProjectedEdges__IntersectKernel__LeafPair(
                    data2[node2 * 2], data2[(node2 * 2) + 1],
                    data1[node1 * 2], data1[(node1 * 2) + 1]
                );
            } else {
                VghLantern__ProjectedEdges__IntersectKernel__LeafPair(
                    data1[node1 * 2], data1[(node1 * 2) + 1],
                    data2[node2 * 2], data2[(node2 * 2) + 1]
                );
            }
            return;
        }

        const matrix2to1  =  reversed ? _matrixAToB : _matrixBToA;
        const bounds1     =  tree1.NodeBounds;
        const bounds2     =  tree2.NodeBounds;

        if (isLeaf2) {
            // SWAP: node2's box into tree 1's frame
            VghLantern__ProjectedEdges__IntersectKernel__EnsureLevel(level);
            const newAt  =  level * 6;
            VghLantern__ProjectedEdges__IntersectKernel__TransformBox(bounds2, node2 * 6, matrix2to1, _boxStack, newAt);

            const cl1  =  data1[node1 * 2];
            const cr1  =  cl1 + 1;

            const intersectCl1  =  VghLantern__ProjectedEdges__IntersectKernel__BoxesIntersect(_boxStack, newAt, bounds1, cl1 * 6);
            const intersectCr1  =  VghLantern__ProjectedEdges__IntersectKernel__BoxesIntersect(_boxStack, newAt, bounds1, cr1 * 6);

            if (intersectCl1) VghLantern__ProjectedEdges__IntersectKernel__Traverse(node2, cl1, newAt, !reversed, level + 1);
            if (intersectCr1) VghLantern__ProjectedEdges__IntersectKernel__Traverse(node2, cr1, newAt, !reversed, level + 1);
            return;
        }

        const cl2  =  data2[node2 * 2];
        const cr2  =  cl2 + 1;

        const leftIntersects   =  VghLantern__ProjectedEdges__IntersectKernel__BoxesIntersect(_boxStack, currAt, bounds2, cl2 * 6);
        const rightIntersects  =  VghLantern__ProjectedEdges__IntersectKernel__BoxesIntersect(_boxStack, currAt, bounds2, cr2 * 6);

        if (leftIntersects && rightIntersects) {
            VghLantern__ProjectedEdges__IntersectKernel__Traverse(node1, cl2, currAt, reversed, level + 1);
            VghLantern__ProjectedEdges__IntersectKernel__Traverse(node1, cr2, currAt, reversed, level + 1);
            return;
        }

        if (!leftIntersects && !rightIntersects) return;

        const child2  =  leftIntersects ? cl2 : cr2;

        if (isLeaf1) {
            VghLantern__ProjectedEdges__IntersectKernel__Traverse(node1, child2, currAt, reversed, level + 1);
            return;
        }

        // SWAP: the one child that hit goes into tree 1's frame
        VghLantern__ProjectedEdges__IntersectKernel__EnsureLevel(level);
        const newAt  =  level * 6;
        VghLantern__ProjectedEdges__IntersectKernel__TransformBox(bounds2, child2 * 6, matrix2to1, _boxStack, newAt);

        const cl1  =  data1[node1 * 2];
        const cr1  =  cl1 + 1;

        const intersectCl1  =  VghLantern__ProjectedEdges__IntersectKernel__BoxesIntersect(_boxStack, newAt, bounds1, cl1 * 6);
        const intersectCr1  =  VghLantern__ProjectedEdges__IntersectKernel__BoxesIntersect(_boxStack, newAt, bounds1, cr1 * 6);

        if (intersectCl1) VghLantern__ProjectedEdges__IntersectKernel__Traverse(child2, cl1, newAt, !reversed, level + 1);
        if (intersectCr1) VghLantern__ProjectedEdges__IntersectKernel__Traverse(child2, cr1, newAt, !reversed, level + 1);
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Cut Line Between Two Prepared Geometries
    // ------------------------------------------------------------
    // bvhcast(otherBvh, matrixToLocal) with the cut line callback: every root of A
    // against every root of B, A's root box put into B's frame once per A root.
    // matrixBToA is the 16 doubles of inverse(meshA.matrixWorld) * meshB.matrixWorld
    // as Matrix4.elements holds them; for a geometry against itself pass the same
    // prepared geometry twice and the identity.
    //
    // An empty root (a draw range of nothing) is skipped: its box is empty, so the
    // vendored descent can never get past its first box test either.
    //
    // Returns the number of lines appended to sink.
    export function VghLantern__ProjectedEdges__IntersectKernel__Intersect(geometryA, geometryB, matrixBToA, sink) {
        const before  =  sink.Count;

        for (let k = 0; k < 16; k++) _matrixBToA[k]  =  matrixBToA[k];
        VghLantern__ProjectedEdges__IntersectKernel__InvertMatrix(_matrixBToA, _matrixAToB);

        _geometryA  =  geometryA;
        _geometryB  =  geometryB;
        _sink       =  sink;

        try {
            const rootsA  =  geometryA.Roots;
            const rootsB  =  geometryB.Roots;

            for (let i = 0; i < rootsA.length; i++) {
                const treeA  =  rootsA[i];
                if (treeA.PrimCount === 0) continue;

                // The root box of A, into B's frame (bvhcast's localBox)
                VghLantern__ProjectedEdges__IntersectKernel__TransformBox(treeA.NodeBounds, 0, _matrixAToB, _boxStack, 0);

                for (let j = 0; j < rootsB.length; j++) {
                    const treeB  =  rootsB[j];
                    if (treeB.PrimCount === 0) continue;

                    _treeA  =  treeA;
                    _treeB  =  treeB;
                    VghLantern__ProjectedEdges__IntersectKernel__Traverse(0, 0, 0, false, 1);
                }
            }
        } finally {
            _geometryA  =  null;
            _geometryB  =  null;
            _treeA      =  null;
            _treeB      =  null;
            _sink       =  null;
        }

        return sink.Count - before;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
