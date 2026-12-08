// =============================================================================
// VALEVISION DETAIL LIBRARY - NODE TEST FIXTURE: ROOF VENT SECTION CLASH CHECK
// =============================================================================
//
// FILE    : Na__DetailLibrary__RoofVentSectionClash__.mjs
// PURPOSE : Cuts a built roof vent bundle with the plane X = x0 and measures the
//           overlap between every pair of parts in the ridge junction, in mm2,
//           so a test can prove the vent and the ridge do not run into each
//           other at a given roof pitch (PitchDeg).
//           - A sweep along X: its profile rings through the sweep basis, then
//             its cut and clamp planes as half-planes, oriented as ProfileSweep
//             orients them (out-normal away from the member).
//           - A sweep down the slope: the strip of its profile at u0, out to its
//             cut and clamp planes.
//           - A component or product mesh: its triangles cut by the plane.
//           Overlap is measured on scanlines every dz mm (exact in sx), even-odd
//           per part; a pair counts when its overlap is over areaTolMm2.
//           Section frame: sx = Y - ridge datum Y (Front negative), sy = Z -
//           ridge datum Z.
// CREATED : 08-Dec-2026 (Detail Library v0.7.14, the roof vent at any pitch)
//
// =============================================================================


// FUNCTION | Make a Section Clash Checker
// ------------------------------------------------------------
// readRules : the builder's Na__DlRoofVent__ReadSetOutRules (gives the ridge datum point)
// opts      : { dzMm = 0.05, areaTolMm2 = 0.05, zone = { sxMin, sxMax, syMin, syMax } around the ridge }
// Returns   : { clashes(out, x0) -> { res : Map('uidA x uidB' -> { area, maxRun, height }), n : parts cut } }
export function Na__DlTest__MakeSectionClash(readRules, opts) {
    const o        = opts || {};
    const DZ       = Number(o.dzMm || 0.05);
    const AREA_TOL = Number(o.areaTolMm2 || 0.05);
    const ZONE     = o.zone || { sxMin : -260, sxMax : 160, syMin : -140, syMax : 120 };

    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nz = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

    function basis(sw) {
        const s = sw.Sweep__StartSuMm, e = sw.Sweep__EndSuMm;
        const along = nz([e[0] - s[0], e[1] - s[1], e[2] - s[2]]);
        let up = sw.Sweep__UpSuVector || [0, 0, 1];
        if (Math.abs(dot(along, nz(up))) > 0.999) up = Math.abs(along[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
        let across = nz(cr(up, along));
        const outward = nz(cr(along, across));
        if (sw.Sweep__FlipAcrossX) across = across.map((c) => -c);
        return { along, across, outward };
    }

    function rot(rx, ry, rz) {
        const d = Math.PI / 180;
        const cx = Math.cos(rx * d), sx = Math.sin(rx * d), cy = Math.cos(ry * d), sy = Math.sin(ry * d), cz = Math.cos(rz * d), sz = Math.sin(rz * d);
        const mul = (A, Bm) => A.map((row) => [0, 1, 2].map((j) => row[0] * Bm[0][j] + row[1] * Bm[1][j] + row[2] * Bm[2][j]));
        return mul([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], mul([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], [[1, 0, 0], [0, cx, -sx], [0, sx, cx]]));
    }

    // A part's section: { segs: [[sx1, sy1, sx2, sy2]...], halfPlanes: [[a, b, c]] keep a*sx + b*sy + c <= 0 }
    function sweepSection(node, asset, x0, O) {
        const sw = node.Node__Sweep;
        const prof = asset && asset.DetailAsset__Record__Profile2d;
        if (!prof) return null;
        const { along, across, outward } = basis(sw);
        const s = sw.Sweep__StartSuMm, e = sw.Sweep__EndSuMm;
        const off = sw.Sweep__DatumOffsetMm || [0, 0];
        const planes = [];
        const addPlane = (P, n0, isEnd) => {
            // As ProfileSweep: the out-normal points away from the member (along at the end, against it at the start);
            // a plane nearly parallel to the member is ignored (|along . n| < 0.05)
            const n = nz(n0);
            const den = dot(along, n);
            if (Math.abs(den) < 0.05) return true;
            const nn = ((den > 0) === isEnd) ? n : n.map((c) => -c);
            // nn . ((x0, y, z) - P) <= 0  ->  nn1 * sx + nn2 * sy + (nn0 (x0 - P0) + nn1 (O1 - P1) + nn2 (O2 - P2)) <= 0
            if (Math.abs(nn[1]) < 1e-12 && Math.abs(nn[2]) < 1e-12) {
                return nn[0] * (x0 - P[0]) <= 1e-9;                                   // a plane parallel to the cut: all or nothing
            }
            planes.push([nn[1], nn[2], nn[0] * (x0 - P[0]) + nn[1] * (O[1] - P[1]) + nn[2] * (O[2] - P[2])]);
            return true;
        };
        const ends = [['Sweep__StartCutPlane', s, along.map((c) => -c), false], ['Sweep__EndCutPlane', e, along, true]];
        for (const [k, P, n, isEnd] of ends) {
            const pl = sw[k];
            const ok = pl ? addPlane(pl.PointSuMm, pl.NormalSuVector, isEnd) : addPlane(P, n, isEnd);
            if (!ok) return null;
        }
        for (const [k, isEnd] of [['Sweep__StartClampPlane', false], ['Sweep__EndClampPlane', true]]) {
            if (sw[k] && !addPlane(sw[k].PointSuMm, sw[k].NormalSuVector, isEnd)) return null;
        }
        const segs = [];
        const rings = [];
        for (const reg of prof.Profile__Regions || []) {
            rings.push(reg.Region__OuterRingMm);
            for (const h of reg.Region__HoleRingsMm || []) rings.push(h);
        }
        if (Math.abs(along[0]) > 0.99) {
            // along X: the profile itself
            for (const ring of rings) {
                const pts = ring.map(([u, v]) => {
                    const uu = u + Number(off[0] || 0), vv = v + Number(off[1] || 0);
                    return [s[1] + uu * across[1] + vv * outward[1] - O[1], s[2] + uu * across[2] + vv * outward[2] - O[2]];
                });
                for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; segs.push([p[0], p[1], q[0], q[1]]); }
            }
        } else if (Math.abs(along[0]) < 1e-6 && Math.abs(Math.abs(across[0]) - 1) < 1e-6) {
            // down the slope: the strip at u0
            const u0 = (x0 - s[0]) / across[0] - Number(off[0] || 0);
            const vs = [];
            for (const ring of rings) {
                for (let i = 0; i < ring.length; i++) {
                    const p = ring[i], q = ring[(i + 1) % ring.length];
                    if ((p[0] <= u0 && q[0] > u0) || (q[0] <= u0 && p[0] > u0)) vs.push(p[1] + (u0 - p[0]) * (q[1] - p[1]) / (q[0] - p[0]));
                }
            }
            vs.sort((a, b) => a - b);
            const L = 3000;
            for (let i = 0; i + 1 < vs.length; i += 2) {
                const corner = (v, t) => [s[1] + (v + Number(off[1] || 0)) * outward[1] + t * along[1] - O[1], s[2] + (v + Number(off[1] || 0)) * outward[2] + t * along[2] - O[2]];
                const a = corner(vs[i], -L), b = corner(vs[i], L), c = corner(vs[i + 1], L), d = corner(vs[i + 1], -L);
                [[a, b], [b, c], [c, d], [d, a]].forEach(([p, q]) => segs.push([p[0], p[1], q[0], q[1]]));
            }
            if (!segs.length) return null;
        } else {
            return null;
        }
        return { segs, planes };
    }

    function meshSection(node, asset, x0, O) {
        const g = asset && asset.DetailAsset__Record__Geometry3d;
        if (!g || !Array.isArray(g.Geometry__VerticesMm) || !Array.isArray(g.Geometry__Faces)) return null;
        const M = rot(...(node.Node__RotationSuDeg || [0, 0, 0]).map(Number));
        const S = node.Node__Scale || [1, 1, 1];
        const T = node.Node__PositionSuMm || [0, 0, 0];
        const W = g.Geometry__VerticesMm.map((v) => {
            const l = [v[0] * S[0], v[1] * S[1], v[2] * S[2]];
            return [0, 1, 2].map((i) => M[i][0] * l[0] + M[i][1] * l[1] + M[i][2] * l[2] + T[i]);
        });
        const segs = [];
        for (const f of g.Geometry__Faces) {
            const idx = f.Face__Indices || [];
            for (let i = 0; i + 2 < idx.length; i += 3) {
                const tri = [W[idx[i]], W[idx[i + 1]], W[idx[i + 2]]];
                const pts = [];
                for (let k = 0; k < 3; k++) {
                    const p = tri[k], q = tri[(k + 1) % 3];
                    const dp = p[0] - x0, dq = q[0] - x0;
                    if ((dp < 0 && dq >= 0) || (dq < 0 && dp >= 0)) {
                        const t = dp / (dp - dq);
                        pts.push([p[1] + t * (q[1] - p[1]) - O[1], p[2] + t * (q[2] - p[2]) - O[2]]);
                    }
                }
                if (pts.length === 2) segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
            }
        }
        return segs.length ? { segs, planes: [] } : null;
    }

    // Rows of even-odd intervals, clipped by the half-planes
    function rowsOf(sec, z0, nRows) {
        const rows = new Map();
        for (const [x1, y1, x2, y2] of sec.segs) {
            const lo = Math.min(y1, y2), hi = Math.max(y1, y2);
            const r0 = Math.max(0, Math.ceil((lo - z0) / DZ)), r1 = Math.min(nRows - 1, Math.floor((hi - z0) / DZ));
            for (let r = r0; r <= r1; r++) {
                const z = z0 + r * DZ;
                if (!((y1 <= z && y2 > z) || (y2 <= z && y1 > z))) continue;
                const x = x1 + (z - y1) * (x2 - x1) / (y2 - y1);
                if (!rows.has(r)) rows.set(r, []);
                rows.get(r).push(x);
            }
        }
        const out = new Map();
        for (const [r, xs] of rows) {
            xs.sort((a, b) => a - b);
            const z = z0 + r * DZ;
            let iv = [];
            for (let i = 0; i + 1 < xs.length; i += 2) iv.push([xs[i], xs[i + 1]]);
            for (const [a, b, c] of sec.planes) {
                // a sx + b sy + c <= 0 on this row: a sx <= -(b z + c)
                const rhs = -(b * z + c);
                if (Math.abs(a) < 1e-12) { if (rhs < 0) iv = []; continue; }
                const lim = rhs / a;
                iv = iv.map(([p, q]) => (a > 0 ? [p, Math.min(q, lim)] : [Math.max(p, lim), q])).filter(([p, q]) => q > p);
            }
            if (iv.length) out.set(r, iv);
        }
        return out;
    }

    function overlap(ra, rb) {
        let area = 0, maxRun = 0, rowsHit = 0;
        for (const [r, ia] of ra) {
            const ib = rb.get(r);
            if (!ib) continue;
            let len = 0;
            for (const [a1, a2] of ia) for (const [b1, b2] of ib) { const l = Math.min(a2, b2) - Math.max(a1, b1); if (l > 0) len += l; }
            if (len > 0) { area += len * DZ; maxRun = Math.max(maxRun, len); rowsHit++; }
        }
        return { area, maxRun, height: rowsHit * DZ };
    }

    function sectionParts(out, x0) {
        const O = readRules(out.record).ridgeDatumPointSuMm;
        const parts = [];
        for (const n of out.record.DetailAssembly__Record__Nodes) {
            if (!n.Node__RefValeId) continue;
            const a = out.assets[n.Node__RefValeId];
            const sec = n.Node__Sweep ? sweepSection(n, a, x0, O) : meshSection(n, a, x0, O);
            if (!sec) continue;
            // keep only parts that reach the ridge zone
            let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
            for (const [x1, y1, x2, y2] of sec.segs) { lo = [Math.min(lo[0], x1, x2), Math.min(lo[1], y1, y2)]; hi = [Math.max(hi[0], x1, x2), Math.max(hi[1], y1, y2)]; }
            if (hi[0] < ZONE.sxMin || lo[0] > ZONE.sxMax || hi[1] < ZONE.syMin || lo[1] > ZONE.syMax) continue;
            parts.push({ uid: n.Node__Uid, ref: n.Node__RefValeId.split('__')[0], sec });
        }
        const nRows = Math.ceil((ZONE.syMax - ZONE.syMin) / DZ) + 1;
        for (const p of parts) p.rows = rowsOf(p.sec, ZONE.syMin, nRows);
        return parts;
    }

    function clashes(out, x0) {
        const parts = sectionParts(out, x0).filter((p) => p.rows.size > 0);
        const res = new Map();
        for (let i = 0; i < parts.length; i++) {
            for (let j = i + 1; j < parts.length; j++) {
                const o = overlap(parts[i].rows, parts[j].rows);
                if (o.area > AREA_TOL) {
                    const key = [parts[i].uid, parts[j].uid].sort().join(' x ');
                    res.set(key, { a: parts[i], b: parts[j], ...o });
                }
            }
        }
        return { res, n: parts.length };
    }

    return { clashes : clashes };
}
// ------------------------------------------------------------
