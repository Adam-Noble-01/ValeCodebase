// =============================================================================
// VALEVISION DETAIL LIBRARY - 2D PROFILE MANIFOLD SWEEP ENGINE
// =============================================================================
//
// FILE       : Na__DetailLibrary__ProfileSweep__.js
// NAMESPACE  : Na__DlProfileSweep
// MODULE     : MathUtils - 2D Cross-Section Profile Extruder & Cut-Plane Solver
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Extrude any 06__Profiles ProfileData__.json cross-section along
//              an arbitrary 3D SketchUp-mm datum line clipped against start and
//              end mitre/plumb planes, emitting split-arris vs smooth-moulding
//              PBR normals and authored LineSegments2 fat-line edge tables
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Pure deterministic geometry construction in SketchUp millimetres (+X Right,
//   +Y Back/Depth, +Z Up) with zero DOM or engine side effects.
// - Explicit Sweep__UpSuVector frame resolves vertical and horizontal roof
//   transom roll cleanly:
//     Along   = normalize(EndSuMm - StartSuMm)
//     Across0 = normalize(UpRef x Along)
//     Outward = normalize(Along x Across0)
//     Across  = FlipAcrossX ? -Across0 : Across0
// - Start/End cut planes slide every section vertex along Along onto the plane
//   with |dot(Along, PlaneNormal)| >= 0.05 guard against near-parallel cuts.
// - Optional Sweep__StartClampPlane and Sweep__EndClampPlane intersect a second
//   half-space shoulder plane at each end (max slide at StartCap, min slide at
//   EndCap), subdividing 2D perimeter rings and clipping cap triangles along
//   the exact planar crease line so both facets carry crisp split normals,
//   watertight manifold edges, and zero protrusion past outer trim shoulders.
// - PBR Normal Discipline: start caps, end caps, clamp shoulders, and crisp
//   joinery arrises use split vertices with exact face normals; adjacent
//   longitudinal wall quads average normals ONLY across profile vertices marked
//   smooth.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    const Na__DlProfileSweep__MIN_LENGTH_MM        = 0.5;
    const Na__DlProfileSweep__VERTICAL_DOT_LIMIT   = 0.999;
    const Na__DlProfileSweep__PLANE_DENOM_MIN      = 0.05;
    const Na__DlProfileSweep__MM_TO_M              = 0.001;
    const Na__DlProfileSweep__DEFAULT_FACE_MAT     = 'MAT310__Paint__ValeCard__ValeWhite';
    const Na__DlProfileSweep__DEFAULT_EDGE_MAT     = 'MTE102__LineColour__SoftBlack__L20';
    const Na__DlProfileSweep__DEFAULT_EDGE_HEX     = '#333333';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pure 3D & 2D Vector Helpers
// -----------------------------------------------------------------------------

    function Na__DlProfileSweep__VecSub(a, b) {
        return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    }

    function Na__DlProfileSweep__VecAdd(a, b) {
        return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    }

    function Na__DlProfileSweep__VecDot(a, b) {
        return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    }

    function Na__DlProfileSweep__VecCross(a, b) {
        return [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0]
        ];
    }

    function Na__DlProfileSweep__VecLen(v) {
        return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    }

    function Na__DlProfileSweep__VecNorm(v, fallback) {
        const len = Na__DlProfileSweep__VecLen(v);
        if (len < 1e-9) return fallback ? fallback.slice() : [0, 0, 1];
        return [v[0] / len, v[1] / len, v[2] / len];
    }

    function Na__DlProfileSweep__Round5(n) {
        return Math.round(n * 100000) / 100000;
    }

    function Na__DlProfileSweep__Round6(n) {
        return Math.round(n * 1000000) / 1000000;
    }

    function Na__DlProfileSweep__SignedArea2d(ring) {
        if (!Array.isArray(ring) || ring.length < 3) return 0;
        let sum = 0;
        for (let i = 0; i < ring.length; i++) {
            const p0 = ring[i];
            const p1 = ring[(i + 1) % ring.length];
            sum += p0[0] * p1[1] - p1[0] * p0[1];
        }
        return sum * 0.5;
    }

    function Na__DlProfileSweep__CleanRing2d(rawRing, wantCcw, dedupTolMm) {
        if (!Array.isArray(rawRing)) return [];
        const tol = (typeof dedupTolMm === 'number' && dedupTolMm >= 0) ? dedupTolMm : 0.005;
        const pts = [];
        for (let i = 0; i < rawRing.length; i++) {
            const p = rawRing[i];
            if (!Array.isArray(p) || p.length < 2) continue;
            const x = Number(p[0]) || 0;
            const y = Number(p[1]) || 0;
            if (pts.length > 0) {
                const prev = pts[pts.length - 1];
                if (Math.hypot(x - prev[0], y - prev[1]) <= tol) continue;
            }
            pts.push([x, y]);
        }
        if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) <= tol) {
            pts.pop();
        }
        if (pts.length < 3) return [];
        const area = Na__DlProfileSweep__SignedArea2d(pts);
        if ((wantCcw && area < 0) || (!wantCcw && area > 0)) {
            pts.reverse();
        }
        return pts;
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Fallback 2D Ear-Clipping Triangulator (Outer CCW + Optional CW Holes)
// -----------------------------------------------------------------------------

    function Na__DlProfileSweep__PointInTri2d(px, py, ax, ay, bx, by, cx, cy) {
        const c1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
        const c2 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
        const c3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
        return c1 >= -1e-8 && c2 >= -1e-8 && c3 >= -1e-8;
    }

    function Na__DlProfileSweep__SegsProperlyIntersect2d(a, b, c, d) {
        const orient = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        const o1 = orient(a, b, c);
        const o2 = orient(a, b, d);
        const o3 = orient(c, d, a);
        const o4 = orient(c, d, b);
        return (o1 * o2 < -1e-9) && (o3 * o4 < -1e-9);
    }

    // FUNCTION | Triangulate a CCW Outer Ring + CW Hole Rings Into Flat Vertices & Indices
    // ------------------------------------------------------------
    function Na__DlProfileSweep__TriangulateRingWithHoles(outerRingMm, holeRingsMm, dedupTolMm) {
        const outer = Na__DlProfileSweep__CleanRing2d(outerRingMm, true, dedupTolMm);
        if (outer.length < 3) return { verticesMm : [], triangles : [] };

        const verticesMm = outer.map((p) => [p[0], p[1]]);
        let polyIndices  = outer.map((_, idx) => idx);

        const holes = [];
        const rawHoles = Array.isArray(holeRingsMm) ? holeRingsMm : [];
        for (let h = 0; h < rawHoles.length; h++) {
            const cleanH = Na__DlProfileSweep__CleanRing2d(rawHoles[h], false, dedupTolMm);
            if (cleanH.length < 3) continue;
            const startIdx = verticesMm.length;
            let maxX = -Infinity;
            let rightmostLocal = 0;
            for (let k = 0; k < cleanH.length; k++) {
                verticesMm.push([cleanH[k][0], cleanH[k][1]]);
                if (cleanH[k][0] > maxX) {
                    maxX = cleanH[k][0];
                    rightmostLocal = k;
                }
            }
            holes.push({ startIdx : startIdx, count : cleanH.length, maxX : maxX, rightmostLocal : rightmostLocal });
        }

        // Splice holes rightmost-first using visible horizontal/vertex bridge
        holes.sort((a, b) => b.maxX - a.maxX);
        for (let h = 0; h < holes.length; h++) {
            const hole    = holes[h];
            const hVertIx = hole.startIdx + hole.rightmostLocal;
            const hp      = verticesMm[hVertIx];

            let bestPolyPos = 0;
            let bestDist    = Infinity;
            for (let i = 0; i < polyIndices.length; i++) {
                const candIx = polyIndices[i];
                const cp     = verticesMm[candIx];
                const dist   = Math.hypot(cp[0] - hp[0], cp[1] - hp[1]);
                let blocked  = false;
                for (let j = 0; j < polyIndices.length; j++) {
                    const e0 = polyIndices[j];
                    const e1 = polyIndices[(j + 1) % polyIndices.length];
                    if (e0 === candIx || e1 === candIx) continue;
                    if (Na__DlProfileSweep__SegsProperlyIntersect2d(hp, cp, verticesMm[e0], verticesMm[e1])) {
                        blocked = true;
                        break;
                    }
                }
                if (!blocked && dist < bestDist) {
                    bestDist    = dist;
                    bestPolyPos = i;
                }
            }

            const bridged = [];
            for (let i = 0; i <= bestPolyPos; i++) bridged.push(polyIndices[i]);
            for (let k = 0; k <= hole.count; k++) {
                bridged.push(hole.startIdx + ((hole.rightmostLocal + k) % hole.count));
            }
            bridged.push(polyIndices[bestPolyPos]);
            for (let i = bestPolyPos + 1; i < polyIndices.length; i++) bridged.push(polyIndices[i]);
            polyIndices = bridged;
        }

        // Ear-clipping loop
        const triangles = [];
        const work      = polyIndices.slice();
        let guard       = work.length * work.length + 32;

        while (work.length >= 3 && guard-- > 0) {
            if (work.length === 3) {
                const a = verticesMm[work[0]];
                const b = verticesMm[work[1]];
                const c = verticesMm[work[2]];
                if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1e-7) {
                    triangles.push(work[0], work[1], work[2]);
                }
                break;
            }

            let clipped = false;
            for (let i = 0; i < work.length; i++) {
                const iPrev = (i - 1 + work.length) % work.length;
                const iNext = (i + 1) % work.length;
                const ia    = work[iPrev];
                const ib    = work[i];
                const ic    = work[iNext];
                const a     = verticesMm[ia];
                const b     = verticesMm[ib];
                const c     = verticesMm[ic];

                const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
                if (cross <= 1e-7) continue;

                let hasInside = false;
                for (let j = 0; j < work.length; j++) {
                    const ij = work[j];
                    if (ij === ia || ij === ib || ij === ic) continue;
                    const p = verticesMm[ij];
                    if (Math.hypot(p[0] - a[0], p[1] - a[1]) < 1e-5 ||
                        Math.hypot(p[0] - b[0], p[1] - b[1]) < 1e-5 ||
                        Math.hypot(p[0] - c[0], p[1] - c[1]) < 1e-5) {
                        continue;
                    }
                    if (Na__DlProfileSweep__PointInTri2d(p[0], p[1], a[0], a[1], b[0], b[1], c[0], c[1])) {
                        hasInside = true;
                        break;
                    }
                }
                if (!hasInside) {
                    triangles.push(ia, ib, ic);
                    work.splice(i, 1);
                    clipped = true;
                    break;
                }
            }

            if (!clipped) {
                // Drop degenerate zero-turn bridge vertex if encountered
                let dropped = false;
                for (let i = 0; i < work.length; i++) {
                    const a = verticesMm[work[(i - 1 + work.length) % work.length]];
                    const b = verticesMm[work[i]];
                    const c = verticesMm[work[(i + 1) % work.length]];
                    if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) <= 1e-7) {
                        work.splice(i, 1);
                        dropped = true;
                        break;
                    }
                }
                if (!dropped) break;
            }
        }

        return { verticesMm : verticesMm, triangles : triangles };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Member Frame & Cut-Plane Basis
// -----------------------------------------------------------------------------

    // FUNCTION | Build Orthonormal Sweep Basis in SketchUp mm (+X Right, +Y Back, +Z Up)
    // ------------------------------------------------------------
    // When Along = [0, 0, +1] (vertical +Z reference stub) and UpRef = [0, 0, +1],
    // UpRef falls back to [0, +1, 0] (+Y Back) so Across0 = [+1, 0, 0] (+X) and
    // Outward = [0, +1, 0] (+Y), matching SketchUp Top Plan 1:1.
    // ------------------------------------------------------------
    function Na__DlProfileSweep__ComputeMemberBasis(startSuMm, endSuMm, upSuVec, flipAcrossX) {
        const delta  = Na__DlProfileSweep__VecSub(endSuMm, startSuMm);
        const lenMm  = Na__DlProfileSweep__VecLen(delta);
        if (lenMm < Na__DlProfileSweep__MIN_LENGTH_MM) return null;

        const along  = [delta[0] / lenMm, delta[1] / lenMm, delta[2] / lenMm];
        const rawUp  = (Array.isArray(upSuVec) && upSuVec.length === 3 && Na__DlProfileSweep__VecLen(upSuVec) > 1e-6)
            ? Na__DlProfileSweep__VecNorm(upSuVec, [0, 0, 1])
            : [0, 0, 1];

        const upRef  = Math.abs(Na__DlProfileSweep__VecDot(along, rawUp)) > Na__DlProfileSweep__VERTICAL_DOT_LIMIT
            ? (Math.abs(along[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])
            : rawUp;

        const across0 = Na__DlProfileSweep__VecNorm(Na__DlProfileSweep__VecCross(upRef, along), [1, 0, 0]);
        const outward = Na__DlProfileSweep__VecNorm(Na__DlProfileSweep__VecCross(along, across0), [0, 1, 0]);
        const flip    = Boolean(flipAcrossX);
        const across  = flip ? [-across0[0], -across0[1], -across0[2]] : across0;

        return {
            Along   : along,
            Across  : across,
            Outward : outward,
            LengthMm: lenMm,
            Flipped : flip
        };
    }
    // ------------------------------------------------------------


    function Na__DlProfileSweep__ParseCutPlane(rawPlane, along, isEndCap) {
        if (!rawPlane || typeof rawPlane !== 'object') return null;
        const pt = rawPlane.PointSuMm || rawPlane.Point;
        const nv = rawPlane.NormalSuVector || rawPlane.Normal;
        if (!Array.isArray(pt) || pt.length < 3 || !Array.isArray(nv) || nv.length < 3) return null;
        if (Na__DlProfileSweep__VecLen(nv) < 1e-6) return null;

        const unitN = Na__DlProfileSweep__VecNorm(nv, along);
        const denom = Na__DlProfileSweep__VecDot(along, unitN);
        if (Math.abs(denom) < Na__DlProfileSweep__PLANE_DENOM_MIN) return null;

        // Orient outward cap normal strictly away from the interior of the bar
        const wantPosDot = Boolean(isEndCap);
        const outNormal  = ((denom > 0) === wantPosDot) ? unitN : [-unitN[0], -unitN[1], -unitN[2]];

        return {
            PointSuMm  : [Number(pt[0]) || 0, Number(pt[1]) || 0, Number(pt[2]) || 0],
            UnitNormal : unitN,
            Denom      : denom,
            OutNormal  : outNormal
        };
    }


    function Na__DlProfileSweep__ComputePlaneSlide(originSuMm, basis, sx, sy, cutPlane) {
        if (!cutPlane) return 0.0;
        const px  = originSuMm[0] + basis.Across[0] * sx + basis.Outward[0] * sy;
        const py  = originSuMm[1] + basis.Across[1] * sx + basis.Outward[1] * sy;
        const pz  = originSuMm[2] + basis.Across[2] * sx + basis.Outward[2] * sy;
        const num = (cutPlane.PointSuMm[0] - px) * cutPlane.UnitNormal[0]
                  + (cutPlane.PointSuMm[1] - py) * cutPlane.UnitNormal[1]
                  + (cutPlane.PointSuMm[2] - pz) * cutPlane.UnitNormal[2];
        return num / cutPlane.Denom;
    }


    function Na__DlProfileSweep__ProjectSectionPoint(originSuMm, basis, sx, sy, cutPlane) {
        const slide = Na__DlProfileSweep__ComputePlaneSlide(originSuMm, basis, sx, sy, cutPlane);
        return [
            originSuMm[0] + basis.Across[0] * sx + basis.Outward[0] * sy + basis.Along[0] * slide,
            originSuMm[1] + basis.Across[1] * sx + basis.Outward[1] * sy + basis.Along[1] * slide,
            originSuMm[2] + basis.Across[2] * sx + basis.Outward[2] * sy + basis.Along[2] * slide
        ];
    }


    // HELPER FUNCTION | Build Single-Plane or Two-Plane Clamped End Cap Evaluator
    // ------------------------------------------------------------
    // At StartCap (isEndCap === false), active slide is max(slidePrimary, slideClamp).
    // At EndCap   (isEndCap === true),  active slide is min(slidePrimary, slideClamp).
    // diffAt(px, py) <= 0 selects primaryPlane; diffAt(px, py) >= 0 selects clampPlane;
    // diffAt(px, py) == 0 is the exact straight 2D crease line where both planes meet.
    // ------------------------------------------------------------
    function Na__DlProfileSweep__BuildEndSpec(originSuMm, basis, offsetX, offsetY, rawCutPlane, rawClampPlane, isEndCap) {
        const primaryPlane = Na__DlProfileSweep__ParseCutPlane(rawCutPlane, basis.Along, isEndCap);
        const clampPlane   = Na__DlProfileSweep__ParseCutPlane(rawClampPlane, basis.Along, isEndCap);
        const squareNormal = isEndCap
            ? [basis.Along[0], basis.Along[1], basis.Along[2]]
            : [-basis.Along[0], -basis.Along[1], -basis.Along[2]];

        const primaryNormal = primaryPlane ? primaryPlane.OutNormal : squareNormal;
        const clampNormal   = clampPlane   ? clampPlane.OutNormal   : primaryNormal;
        const hasSplit      = Boolean(clampPlane);
        const hasCreaseEdge = hasSplit && (Na__DlProfileSweep__VecLen(Na__DlProfileSweep__VecSub(primaryNormal, clampNormal)) > 1e-3);

        const slidePrimaryAt = (px, py) => {
            return primaryPlane
                ? Na__DlProfileSweep__ComputePlaneSlide(originSuMm, basis, px + offsetX, py + offsetY, primaryPlane)
                : 0.0;
        };

        const slideClampAt = (px, py) => {
            return clampPlane
                ? Na__DlProfileSweep__ComputePlaneSlide(originSuMm, basis, px + offsetX, py + offsetY, clampPlane)
                : slidePrimaryAt(px, py);
        };

        const slideAt = (px, py) => {
            const sPrim = slidePrimaryAt(px, py);
            if (!hasSplit) return sPrim;
            const sClmp = slideClampAt(px, py);
            return isEndCap ? Math.min(sPrim, sClmp) : Math.max(sPrim, sClmp);
        };

        const diffAt = (px, py) => {
            if (!hasSplit) return -1.0;
            const sPrim = slidePrimaryAt(px, py);
            const sClmp = slideClampAt(px, py);
            return isEndCap ? (sPrim - sClmp) : (sClmp - sPrim);
        };

        const projectAt = (px, py) => {
            const sx    = px + offsetX;
            const sy    = py + offsetY;
            const slide = slideAt(px, py);
            return [
                originSuMm[0] + basis.Across[0] * sx + basis.Outward[0] * sy + basis.Along[0] * slide,
                originSuMm[1] + basis.Across[1] * sx + basis.Outward[1] * sy + basis.Along[1] * slide,
                originSuMm[2] + basis.Across[2] * sx + basis.Outward[2] * sy + basis.Along[2] * slide
            ];
        };

        return {
            hasSplit      : hasSplit,
            hasCreaseEdge : hasCreaseEdge,
            primaryNormal : primaryNormal,
            clampNormal   : clampNormal,
            slideAt       : slideAt,
            diffAt        : diffAt,
            projectAt     : projectAt
        };
    }


    // HELPER FUNCTION | Canonical Zero-Crossing Point Along 2D Segment (Order-Invariant)
    // ------------------------------------------------------------
    function Na__DlProfileSweep__IntersectZero2d(p0, d0, p1, d1) {
        let a = p0, da = d0, b = p1, db = d1;
        if (da > db) {
            a = p1; da = d1; b = p0; db = d0;
        }
        const span = db - da;
        const t    = span > 1e-12 ? Math.max(0.0, Math.min(1.0, -da / span)) : 0.5;
        return [
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t
        ];
    }


    // HELPER FUNCTION | Subdivide Tagged 2D Perimeter Ring Where Crease Line Crosses Chords
    // ------------------------------------------------------------
    function Na__DlProfileSweep__SubdivideTaggedRing(taggedItems, diffFn) {
        const EPS = 5e-5;
        const out = [];
        const n   = taggedItems.length;
        for (let i = 0; i < n; i++) {
            const curr = taggedItems[i];
            const next = taggedItems[(i + 1) % n];
            out.push(curr);
            const d0 = diffFn(curr.pt[0], curr.pt[1]);
            const d1 = diffFn(next.pt[0], next.pt[1]);
            if ((d0 < -EPS && d1 > EPS) || (d0 > EPS && d1 < -EPS)) {
                const midPt = Na__DlProfileSweep__IntersectZero2d(curr.pt, d0, next.pt, d1);
                if (Math.hypot(midPt[0] - curr.pt[0], midPt[1] - curr.pt[1]) > 5e-5 &&
                    Math.hypot(midPt[0] - next.pt[0], midPt[1] - next.pt[1]) > 5e-5) {
                    out.push({
                        pt        : midPt,
                        isSplit   : true,
                        origPt    : null,
                        chordEdge : curr.chordEdge
                    });
                }
            }
        }
        return out;
    }


    // HELPER FUNCTION | Fan-Triangulate Clipped Convex 2D Polygon (CCW Positive Area)
    // ------------------------------------------------------------
    function Na__DlProfileSweep__FanConvexPoly2d(poly) {
        const clean = [];
        for (let i = 0; i < poly.length; i++) {
            const p = poly[i];
            if (clean.length === 0 || Math.hypot(p[0] - clean[clean.length - 1][0], p[1] - clean[clean.length - 1][1]) > 1e-6) {
                clean.push(p);
            }
        }
        if (clean.length > 2 && Math.hypot(clean[0][0] - clean[clean.length - 1][0], clean[0][1] - clean[clean.length - 1][1]) <= 1e-6) {
            clean.pop();
        }
        const tris = [];
        for (let i = 1; i + 1 < clean.length; i++) {
            const a = clean[0];
            const b = clean[i];
            const c = clean[i + 1];
            const area2 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
            if (area2 > 1e-7) {
                tris.push([a, b, c]);
            }
        }
        return tris;
    }


    // HELPER FUNCTION | Split One CCW 2D Cap Triangle Across Primary (d <= 0) and Clamp (d >= 0) Half-Planes
    // ------------------------------------------------------------
    function Na__DlProfileSweep__ClipCapTriangle2d(pA, pB, pC, diffFn) {
        const EPS   = 5e-5;
        const pts   = [pA, pB, pC];
        const dVals = [diffFn(pA[0], pA[1]), diffFn(pB[0], pB[1]), diffFn(pC[0], pC[1])];

        const onLinePts = [];
        for (let i = 0; i < 3; i++) {
            if (Math.abs(dVals[i]) <= EPS) onLinePts.push(pts[i]);
        }
        const boundaryCrease = onLinePts.length >= 2 ? [onLinePts[0], onLinePts[1]] : null;

        if (dVals[0] <= EPS && dVals[1] <= EPS && dVals[2] <= EPS) {
            return { negTris : [[pA, pB, pC]], posTris : [], creaseSeg : boundaryCrease };
        }
        if (dVals[0] >= -EPS && dVals[1] >= -EPS && dVals[2] >= -EPS) {
            return { negTris : [], posTris : [[pA, pB, pC]], creaseSeg : boundaryCrease };
        }

        const negPoly   = [];
        const posPoly   = [];
        const creasePts = [];

        for (let i = 0; i < 3; i++) {
            const j  = (i + 1) % 3;
            const u  = pts[i];
            const v  = pts[j];
            const du = dVals[i];
            const dv = dVals[j];

            if (du <= EPS)  negPoly.push(u);
            if (du >= -EPS) posPoly.push(u);
            if (Math.abs(du) <= EPS) creasePts.push(u);

            if ((du < -EPS && dv > EPS) || (du > EPS && dv < -EPS)) {
                const hit = Na__DlProfileSweep__IntersectZero2d(u, du, v, dv);
                negPoly.push(hit);
                posPoly.push(hit);
                creasePts.push(hit);
            }
        }

        let creaseSeg = null;
        if (creasePts.length >= 2) {
            for (let i = 1; i < creasePts.length; i++) {
                if (Math.hypot(creasePts[i][0] - creasePts[0][0], creasePts[i][1] - creasePts[0][1]) > 1e-5) {
                    creaseSeg = [creasePts[0], creasePts[i]];
                    break;
                }
            }
        }

        return {
            negTris   : Na__DlProfileSweep__FanConvexPoly2d(negPoly),
            posTris   : Na__DlProfileSweep__FanConvexPoly2d(posPoly),
            creaseSeg : creaseSeg
        };
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Manifold 3D Sweep Builder (Split Arrises vs Smooth Mouldings)
// -----------------------------------------------------------------------------

    function Na__DlProfileSweep__Pt2Key(pt) {
        return Math.round(pt[0] * 50) + ':' + Math.round(pt[1] * 50);
    }

    function Na__DlProfileSweep__Seg2Key(a, b) {
        const ka = Na__DlProfileSweep__Pt2Key(a);
        const kb = Na__DlProfileSweep__Pt2Key(b);
        return ka < kb ? (ka + '|' + kb) : (kb + '|' + ka);
    }

    function Na__DlProfileSweep__Seg3Key(a, b) {
        const ka = Math.round(a[0] * 20) + ',' + Math.round(a[1] * 20) + ',' + Math.round(a[2] * 20);
        const kb = Math.round(b[0] * 20) + ',' + Math.round(b[1] * 20) + ',' + Math.round(b[2] * 20);
        return ka < kb ? (ka + '|' + kb) : (kb + '|' + ka);
    }


    // FUNCTION | Build DetailAsset__Record__Geometry3d From Profile2d + SweepSpec
    // ------------------------------------------------------------
    function Na__DlProfileSweep__BuildGeometry3dFromSweep(profileDoc, sweepSpec, slotOverrides) {
        const emptyGeom = {
            Geometry__Mode        : 'InlineMesh3d',
            Geometry__GlbMeshUrl  : null,
            Geometry__GlbLinesUrl : null,
            Geometry__VerticesMm  : [],
            Geometry__Normals     : [],
            Geometry__Uvs         : [],
            Geometry__Faces       : [],
            Geometry__Edges       : []
        };

        const prof = profileDoc ? profileDoc.DetailAsset__Record__Profile2d : null;
        if (!prof || !Array.isArray(prof.Profile__Regions) || prof.Profile__Regions.length === 0) {
            return emptyGeom;
        }

        const spec      = (profileDoc && profileDoc.DetailAsset__Record__Specification) || {};
        const stubLen   = Number(prof.Profile__ReferenceStubLengthMm) || 300.0;
        const swp       = sweepSpec || {};
        const startSuMm = (Array.isArray(swp.Sweep__StartSuMm) && swp.Sweep__StartSuMm.length === 3)
            ? [Number(swp.Sweep__StartSuMm[0]) || 0, Number(swp.Sweep__StartSuMm[1]) || 0, Number(swp.Sweep__StartSuMm[2]) || 0]
            : [0, 0, 0];
        const endSuMm   = (Array.isArray(swp.Sweep__EndSuMm) && swp.Sweep__EndSuMm.length === 3)
            ? [Number(swp.Sweep__EndSuMm[0]) || 0, Number(swp.Sweep__EndSuMm[1]) || 0, Number(swp.Sweep__EndSuMm[2]) || 0]
            : [0, 0, stubLen];

        const basis = Na__DlProfileSweep__ComputeMemberBasis(
            startSuMm,
            endSuMm,
            swp.Sweep__UpSuVector,
            swp.Sweep__FlipAcrossX
        );
        if (!basis) return emptyGeom;

        let offsetX = 0;
        let offsetY = 0;
        if (Array.isArray(swp.Sweep__DatumOffsetMm)) {
            offsetX = Number(swp.Sweep__DatumOffsetMm[0]) || 0;
            offsetY = Number(swp.Sweep__DatumOffsetMm[1]) || 0;
        } else if (Number.isFinite(swp.Sweep__DatumOffsetMm)) {
            offsetY = Number(swp.Sweep__DatumOffsetMm);
        }

        const startSpec = Na__DlProfileSweep__BuildEndSpec(
            startSuMm,
            basis,
            offsetX,
            offsetY,
            swp.Sweep__StartCutPlane,
            swp.Sweep__StartClampPlane,
            false
        );
        const endSpec = Na__DlProfileSweep__BuildEndSpec(
            endSuMm,
            basis,
            offsetX,
            offsetY,
            swp.Sweep__EndCutPlane,
            swp.Sweep__EndClampPlane,
            true
        );
        const hasAnyClampSplit = startSpec.hasSplit || endSpec.hasSplit;

        const showStartEdges = swp.Sweep__ShowStartCapEdges !== false;
        const showEndEdges   = swp.Sweep__ShowEndCapEdges   !== false;

        const slotMap = Object.assign({}, swp.Sweep__SlotMaterials || {}, slotOverrides || {});
        const defaultFaceMat = spec.Spec__DefaultFaceMat || Na__DlProfileSweep__DEFAULT_FACE_MAT;
        const defaultEdgeMat = spec.Spec__DefaultEdgeMat || Na__DlProfileSweep__DEFAULT_EDGE_MAT;

        // Index authored 2D perimeter edges by undirected 2D chord & start vertex
        const perimByChord = new Map();
        const perimByStart = new Map();
        const perimList    = Array.isArray(prof.Profile__PerimeterEdges) ? prof.Profile__PerimeterEdges : [];
        for (let i = 0; i < perimList.length; i++) {
            const pe = perimList[i];
            if (!pe || !Array.isArray(pe.Edge__StartMm) || !Array.isArray(pe.Edge__EndMm)) continue;
            perimByChord.set(Na__DlProfileSweep__Seg2Key(pe.Edge__StartMm, pe.Edge__EndMm), pe);
            perimByStart.set(Na__DlProfileSweep__Pt2Key(pe.Edge__StartMm), pe);
        }

        const verticesMm = [];
        const normalsOut = [];
        const uvsOut     = [];
        const facesByMat = new Map();
        const edgesOut   = [];
        const seenEdges3 = new Set();

        const pushVertex = (pt3, nrm3, u, v) => {
            const idx = verticesMm.length;
            verticesMm.push([
                Na__DlProfileSweep__Round5(pt3[0]),
                Na__DlProfileSweep__Round5(pt3[1]),
                Na__DlProfileSweep__Round5(pt3[2])
            ]);
            normalsOut.push([
                Na__DlProfileSweep__Round6(nrm3[0]),
                Na__DlProfileSweep__Round6(nrm3[1]),
                Na__DlProfileSweep__Round6(nrm3[2])
            ]);
            uvsOut.push([
                Math.round(u * 10000) / 10000,
                Math.round(v * 10000) / 10000
            ]);
            return idx;
        };

        const pushTriForMat = (matName, i0, i1, i2) => {
            if (!facesByMat.has(matName)) facesByMat.set(matName, []);
            facesByMat.get(matName).push(i0, i1, i2);
        };

        const pushEdge3 = (pStart, pEnd, matName, hex, isSoft, isSmooth, isHidden, isDisplayed) => {
            if (Math.hypot(pEnd[0] - pStart[0], pEnd[1] - pStart[1], pEnd[2] - pStart[2]) < 0.05) return;
            const k3 = Na__DlProfileSweep__Seg3Key(pStart, pEnd);
            if (seenEdges3.has(k3)) return;
            seenEdges3.add(k3);
            edgesOut.push({
                Edge__StartMm     : [Na__DlProfileSweep__Round5(pStart[0]), Na__DlProfileSweep__Round5(pStart[1]), Na__DlProfileSweep__Round5(pStart[2])],
                Edge__EndMm       : [Na__DlProfileSweep__Round5(pEnd[0]),   Na__DlProfileSweep__Round5(pEnd[1]),   Na__DlProfileSweep__Round5(pEnd[2])],
                Edge__Material    : matName || defaultEdgeMat,
                Edge__ColourHex   : hex || Na__DlProfileSweep__DEFAULT_EDGE_HEX,
                Edge__IsSoft      : Boolean(isSoft),
                Edge__IsSmooth    : Boolean(isSmooth),
                Edge__IsHidden    : Boolean(isHidden),
                Edge__IsDisplayed : Boolean(isDisplayed)
            });
        };

        const axialMetres = (pt3) => {
            return Na__DlProfileSweep__VecDot(Na__DlProfileSweep__VecSub(pt3, startSuMm), basis.Along) * Na__DlProfileSweep__MM_TO_M;
        };

        const buildTaggedRing = (rawRing) => {
            let tagged = rawRing.map((pt, idx) => ({
                pt        : [pt[0], pt[1]],
                isSplit   : false,
                origPt    : pt,
                chordEdge : perimByChord.get(Na__DlProfileSweep__Seg2Key(pt, rawRing[(idx + 1) % rawRing.length])) || null
            }));
            if (startSpec.hasSplit) {
                tagged = Na__DlProfileSweep__SubdivideTaggedRing(tagged, startSpec.diffAt);
            }
            if (endSpec.hasSplit) {
                tagged = Na__DlProfileSweep__SubdivideTaggedRing(tagged, endSpec.diffAt);
            }
            return tagged;
        };

        const emitEndCapFromBaseTris = (capVerts2d, capTris, endSpecObj, isEndCap, matName, showCapEdges) => {
            if (!endSpecObj.hasSplit) {
                const capIdx = new Array(capVerts2d.length);
                for (let v = 0; v < capVerts2d.length; v++) {
                    const px   = Number(capVerts2d[v][0]) || 0;
                    const py   = Number(capVerts2d[v][1]) || 0;
                    const pt3  = endSpecObj.projectAt(px, py);
                    const uCap = (px + offsetX) * Na__DlProfileSweep__MM_TO_M;
                    const vCap = (py + offsetY) * Na__DlProfileSweep__MM_TO_M;
                    capIdx[v]  = pushVertex(pt3, endSpecObj.primaryNormal, uCap, vCap);
                }
                for (let t = 0; t + 2 < capTris.length; t += 3) {
                    const a = capTris[t];
                    const b = capTris[t + 1];
                    const c = capTris[t + 2];
                    if (a >= capVerts2d.length || b >= capVerts2d.length || c >= capVerts2d.length) continue;
                    const reverseWinding = isEndCap ? basis.Flipped : !basis.Flipped;
                    if (reverseWinding) {
                        pushTriForMat(matName, capIdx[c], capIdx[b], capIdx[a]);
                    } else {
                        pushTriForMat(matName, capIdx[a], capIdx[b], capIdx[c]);
                    }
                }
                return;
            }

            // Piecewise two-plane clamped cap: split each base triangle into primary (d <= 0) and clamp (d >= 0) facets
            const primVertMap  = new Map();
            const clampVertMap = new Map();
            const reverseWinding = isEndCap ? basis.Flipped : !basis.Flipped;

            const getFacetVertIdx = (p2, nrm3, facetMap) => {
                const key = Math.round(p2[0] * 100000) + ':' + Math.round(p2[1] * 100000);
                if (facetMap.has(key)) return facetMap.get(key);
                const pt3  = endSpecObj.projectAt(p2[0], p2[1]);
                const uCap = (p2[0] + offsetX) * Na__DlProfileSweep__MM_TO_M;
                const vCap = (p2[1] + offsetY) * Na__DlProfileSweep__MM_TO_M;
                const idx  = pushVertex(pt3, nrm3, uCap, vCap);
                facetMap.set(key, idx);
                return idx;
            };

            const emitSubTris = (triList, nrm3, facetMap) => {
                for (let s = 0; s < triList.length; s++) {
                    const tri = triList[s];
                    const ia  = getFacetVertIdx(tri[0], nrm3, facetMap);
                    const ib  = getFacetVertIdx(tri[1], nrm3, facetMap);
                    const ic  = getFacetVertIdx(tri[2], nrm3, facetMap);
                    if (ia === ib || ib === ic || ia === ic) continue;
                    if (reverseWinding) {
                        pushTriForMat(matName, ic, ib, ia);
                    } else {
                        pushTriForMat(matName, ia, ib, ic);
                    }
                }
            };

            for (let t = 0; t + 2 < capTris.length; t += 3) {
                const a = capTris[t];
                const b = capTris[t + 1];
                const c = capTris[t + 2];
                if (a >= capVerts2d.length || b >= capVerts2d.length || c >= capVerts2d.length) continue;

                const pA = [Number(capVerts2d[a][0]) || 0, Number(capVerts2d[a][1]) || 0];
                const pB = [Number(capVerts2d[b][0]) || 0, Number(capVerts2d[b][1]) || 0];
                const pC = [Number(capVerts2d[c][0]) || 0, Number(capVerts2d[c][1]) || 0];

                const clipped = Na__DlProfileSweep__ClipCapTriangle2d(pA, pB, pC, endSpecObj.diffAt);
                emitSubTris(clipped.negTris, endSpecObj.primaryNormal, primVertMap);
                emitSubTris(clipped.posTris, endSpecObj.clampNormal,   clampVertMap);

                if (showCapEdges && endSpecObj.hasCreaseEdge && clipped.creaseSeg) {
                    const c0 = endSpecObj.projectAt(clipped.creaseSeg[0][0], clipped.creaseSeg[0][1]);
                    const c1 = endSpecObj.projectAt(clipped.creaseSeg[1][0], clipped.creaseSeg[1][1]);
                    pushEdge3(c0, c1, defaultEdgeMat, Na__DlProfileSweep__DEFAULT_EDGE_HEX, false, false, false, true);
                }
            }
        };

        for (let rIdx = 0; rIdx < prof.Profile__Regions.length; rIdx++) {
            const reg = prof.Profile__Regions[rIdx];
            if (!reg || typeof reg !== 'object') continue;

            const matName = (reg.Region__SlotTag && slotMap[reg.Region__SlotTag])
                || reg.Region__Material
                || defaultFaceMat;

            const outerRing = Na__DlProfileSweep__CleanRing2d(reg.Region__OuterRingMm, true);
            if (outerRing.length < 3) continue;

            const holeRings = [];
            const rawHoles  = Array.isArray(reg.Region__HoleRingsMm) ? reg.Region__HoleRingsMm : [];
            for (let h = 0; h < rawHoles.length; h++) {
                const ch = Na__DlProfileSweep__CleanRing2d(rawHoles[h], false);
                if (ch.length >= 3) holeRings.push(ch);
            }

            const taggedOuter = buildTaggedRing(outerRing);
            const taggedHoles = holeRings.map((hr) => buildTaggedRing(hr));

            // 1. Cap vertices & triangles (re-triangulate subdivided rings when a clamp plane is active so zero T-junctions occur)
            let capVerts2d = (!hasAnyClampSplit && Array.isArray(reg.Region__VerticesMm)) ? reg.Region__VerticesMm : null;
            let capTris    = (!hasAnyClampSplit && Array.isArray(reg.Region__Triangles))  ? reg.Region__Triangles  : null;
            if (!capVerts2d || !capTris || capVerts2d.length < 3 || capTris.length < 3 || capTris.length % 3 !== 0) {
                const builtCap = Na__DlProfileSweep__TriangulateRingWithHoles(
                    taggedOuter.map((it) => it.pt),
                    taggedHoles.map((th) => th.map((it) => it.pt)),
                    hasAnyClampSplit ? 1e-6 : 0.005
                );
                capVerts2d = builtCap.verticesMm;
                capTris    = builtCap.triangles;
            }

            // Emit split Start Cap & End Cap triangles (exact planar cap normals, never averaged into walls or across clamp creases)
            if (capVerts2d.length >= 3 && capTris.length >= 3) {
                emitEndCapFromBaseTris(capVerts2d, capTris, startSpec, false, matName, showStartEdges);
                emitEndCapFromBaseTris(capVerts2d, capTris, endSpec,   true,  matName, showEndEdges);
            }

            // 2. Longitudinal Side Walls (Outer CCW ring + CW hole rings, subdivided at any clamp crease crossings)
            const allTaggedRings = [taggedOuter].concat(taggedHoles);
            for (let ringIdx = 0; ringIdx < allTaggedRings.length; ringIdx++) {
                const taggedRing = allTaggedRings[ringIdx];
                const m          = taggedRing.length;
                if (m < 3) continue;

                const nearPts    = new Array(m);
                const farPts     = new Array(m);
                const perimU     = new Array(m + 1);
                const chordEdges = new Array(m);
                perimU[0] = 0;

                for (let k = 0; k < m; k++) {
                    const p2    = taggedRing[k].pt;
                    const pNext = taggedRing[(k + 1) % m].pt;
                    nearPts[k]   = startSpec.projectAt(p2[0], p2[1]);
                    farPts[k]    = endSpec.projectAt(p2[0], p2[1]);
                    perimU[k + 1] = perimU[k] + Math.hypot(pNext[0] - p2[0], pNext[1] - p2[1]) * Na__DlProfileSweep__MM_TO_M;
                    chordEdges[k] = taggedRing[k].chordEdge;
                }

                // Exact outward face normal for each longitudinal quad k directly from 2D chord & sweep basis
                const quadNormals = new Array(m);
                for (let k = 0; k < m; k++) {
                    const p2    = taggedRing[k].pt;
                    const pNext = taggedRing[(k + 1) % m].pt;
                    const dx    = pNext[0] - p2[0];
                    const dy    = pNext[1] - p2[1];
                    const rawN  = [
                        basis.Across[0] * dy - basis.Outward[0] * dx,
                        basis.Across[1] * dy - basis.Outward[1] * dx,
                        basis.Across[2] * dy - basis.Outward[2] * dx
                    ];
                    quadNormals[k] = Na__DlProfileSweep__VecNorm(rawN, basis.Outward);
                }

                // Smooth vs sharp arris classification at each profile vertex k
                const vertSmooth = new Array(m);
                const vertMeta   = new Array(m);
                for (let k = 0; k < m; k++) {
                    const kPrev   = (k - 1 + m) % m;
                    const ePrev   = chordEdges[kPrev];
                    const eCurr   = chordEdges[k];
                    const item    = taggedRing[k];
                    if (item.isSplit) {
                        vertMeta[k]   = eCurr || ePrev;
                        vertSmooth[k] = true;
                        continue;
                    }
                    const byStart = (item.origPt && perimByStart.get(Na__DlProfileSweep__Pt2Key(item.origPt))) || eCurr || ePrev;
                    vertMeta[k]   = byStart;

                    if (byStart && typeof byStart.Edge__StartVertexIsSmooth === 'boolean') {
                        vertSmooth[k] = byStart.Edge__StartVertexIsSmooth;
                    } else {
                        vertSmooth[k] = Boolean(
                            ePrev && ePrev.Edge__IsSmooth === true &&
                            eCurr && eCurr.Edge__IsSmooth === true
                        );
                    }
                }

                // Emit longitudinal quads with averaged normals ONLY on smooth vertices
                for (let k = 0; k < m; k++) {
                    const kPrev = (k - 1 + m) % m;
                    const kNext = (k + 1) % m;

                    const nLeft = vertSmooth[k]
                        ? Na__DlProfileSweep__VecNorm(Na__DlProfileSweep__VecAdd(quadNormals[kPrev], quadNormals[k]), quadNormals[k])
                        : quadNormals[k];
                    const nRight = vertSmooth[kNext]
                        ? Na__DlProfileSweep__VecNorm(Na__DlProfileSweep__VecAdd(quadNormals[k], quadNormals[kNext]), quadNormals[k])
                        : quadNormals[k];

                    const u0 = perimU[k];
                    const u1 = perimU[k + 1];
                    const iNear0 = pushVertex(nearPts[k],     nLeft,  u0, axialMetres(nearPts[k]));
                    const iNear1 = pushVertex(nearPts[kNext], nRight, u1, axialMetres(nearPts[kNext]));
                    const iFar1  = pushVertex(farPts[kNext],  nRight, u1, axialMetres(farPts[kNext]));
                    const iFar0  = pushVertex(farPts[k],      nLeft,  u0, axialMetres(farPts[k]));

                    if (basis.Flipped) {
                        pushTriForMat(matName, iNear0, iFar1, iNear1);
                        pushTriForMat(matName, iNear0, iFar0, iFar1);
                    } else {
                        pushTriForMat(matName, iNear0, iNear1, iFar1);
                        pushTriForMat(matName, iNear0, iFar1,  iFar0);
                    }

                    // Longitudinal arris edge at vertex k (suppressed on flat-wall internal clamp-crease subdivisions)
                    if (!taggedRing[k].isSplit) {
                        const vm       = vertMeta[k];
                        const ePrev    = chordEdges[kPrev];
                        const bothSoft = Boolean(ePrev && ePrev.Edge__IsSoft === true && vm && vm.Edge__IsSoft === true);
                        const longSoft = (vm && typeof vm.Edge__StartVertexIsSoft === 'boolean')
                            ? vm.Edge__StartVertexIsSoft
                            : (vertSmooth[k] || bothSoft);
                        const longHidden = (vm && typeof vm.Edge__StartVertexIsHidden === 'boolean')
                            ? vm.Edge__StartVertexIsHidden
                            : Boolean(vm && vm.Edge__IsHidden === true);
                        const longDisp = (!longSoft && !longHidden && (!vm || vm.Edge__IsDisplayed !== false));
                        const eMat     = (vm && (vm.Edge__StartVertexMaterial || vm.Edge__Material)) || defaultEdgeMat;
                        const eHex     = (vm && (vm.Edge__StartVertexColourHex || vm.Edge__ColourHex)) || Na__DlProfileSweep__DEFAULT_EDGE_HEX;

                        pushEdge3(nearPts[k], farPts[k], eMat, eHex, longSoft, vertSmooth[k], longHidden, longDisp);
                    }

                    // Optional Start / End cut-ring perimeter edges along chord k -> kNext
                    const ce        = chordEdges[k];
                    const capHidden = Boolean(ce && ce.Edge__IsHidden === true);
                    const capMat    = (ce && ce.Edge__Material)  || defaultEdgeMat;
                    const capHex    = (ce && ce.Edge__ColourHex) || Na__DlProfileSweep__DEFAULT_EDGE_HEX;
                    if (showStartEdges && !capHidden) {
                        pushEdge3(nearPts[k], nearPts[kNext], capMat, capHex, false, false, false, true);
                    }
                    if (showEndEdges && !capHidden) {
                        pushEdge3(farPts[k], farPts[kNext], capMat, capHex, false, false, false, true);
                    }
                }
            }
        }

        const facesOut = [];
        facesByMat.forEach((indices, matName) => {
            if (indices.length >= 3) {
                facesOut.push({
                    Face__Indices  : indices,
                    Face__Material : matName,
                    Face__IsHidden : false
                });
            }
        });

        return {
            Geometry__Mode        : 'InlineMesh3d',
            Geometry__GlbMeshUrl  : null,
            Geometry__GlbLinesUrl : null,
            Geometry__VerticesMm  : verticesMm,
            Geometry__Normals     : normalsOut,
            Geometry__Uvs         : uvsOut,
            Geometry__Faces       : facesOut,
            Geometry__Edges       : edgesOut
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlProfileSweep__ComputeMemberBasis,
        Na__DlProfileSweep__TriangulateRingWithHoles,
        Na__DlProfileSweep__BuildGeometry3dFromSweep
    };

// endregion -------------------------------------------------------------------
