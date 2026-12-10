// =============================================================================
// VALEVISION DETAIL LIBRARY - ROOF VENT ROUND 2 UNIT TESTS (DATUM D26, D29, D30, D31)
// =============================================================================
//
// Run with: node --test 81__Testing__NodeUnitTests/Na__DetailLibrary__RoofVentRound2__Test__.mjs
//
// PURPOSE : The roof vent builder fixes of 09-Dec-2026 (Detail Library v0.7.17,
//           44_3001 record 0.0.11), proved on the real Object Library:
//           1. Per-bay widths (D26 final): a host's BayWidthsMm sets out the
//              mullions, hinges, panes and opener at 1, 2 and 3 bays, symmetric
//              and one-sided; with no list, and with an equal list, the vent is
//              built exactly as before; the limits are checked across the
//              stations (StationWidthMm), a list is never clamped, and every
//              refusal names its numbers.
//           2. The sash seat (D30): the shut sash clears the host glass by
//              SetOut__SashGlassClearMm (the record's own 35.5, and a host's
//              HostGlassTopMm such as the Lantern's 36.0) at 10, 22.5 and 45
//              degrees, turned about its own hinge, with the kerb and the hinge
//              axis left where they are; no turn into the eaves.
//           3. Both openers open and shut with clevis drift 0.000 mm at 10, 12,
//              22.5, 40 and 45 degrees, on the record's glass and the Lantern's;
//              the seat is not a joint angle: shut reads 0, the travel is the
//              record's, and the drift stays 0.000 at every opening preset.
//           4. The kerb hinge leaf (D31) clears the ridge capping 47_2201 by
//              SetOut__Hinges.LeafClearMm at every pitch from 10 to 45 in 0.5
//              degree steps; below about 11 degrees through the capping's own
//              hinge bays, which are sound profiles; no pitch is refused.
//           5. The hinge stations, the hinge-bay lengths and the clearances
//              (D29) are read from SetOut__Hinges, and the builder holds no copy.
//           6. The kerb leaf in SetOut__Hinges (D29 v1.47 and v1.49, Detail
//              Library 0.7.19, record 0.0.12), which hosts such as the Lantern
//              read instead of the leaf's mesh: its envelope, its section seen
//              along the ridge and its two ends are the builder's own measure
//              within 0.01 mm at every width, bay count, opener and option; the
//              builder warns at build time when they are not, or when the leaf
//              is no longer one section along the ridge; posed rigidly with the
//              vent (a + ds, h unchanged) they are the leaf as built at every
//              pitch from 10 to 45; and a leaf rebuilt from the record alone
//              gives the ridge capping exactly the hinge bays the real one does.
//
// =============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import './Na__DetailLibrary__ThreeResolveHook__.mjs';
import {
    Na__DlRoofVent__ReadSetOutRules,
    Na__DlRoofVent__NormaliseParams,
    Na__DlRoofVent__ApplyToBundle,
    Na__DlRoofVent__VentStations,
    Na__DlRoofVent__HingeLeafInVentFrame,
    Na__DlRoofVent__HingeLeafSectionInVentFrame,
    Na__DlRoofVent__HingeLeafRecordDiffs,
    Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm
} from '../02__Src__AppModules/72__Feature__CustomConfigurator/Na__DetailLibrary__RoofVentBuilder__.js';
import { Na__DlTest__BundleFromDisk } from './Na__DetailLibrary__BundleFromDisk__.mjs';

const RT = await import('../02__Src__AppModules/80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__Index__.js');

const VENT_ID      = '44_3001';
const VENT_EXCLUDE = { RefPrefixes : ['45_', '47_'], ValeIds : ['44_1004', '30_2003'] };
const SASH_GROUP   = 'GRP-03-VENTSASHLEAF';
const DRIFT_TOL_MM = 0.0005;
const BUILDER_URL  = new URL('../02__Src__AppModules/72__Feature__CustomConfigurator/Na__DetailLibrary__RoofVentBuilder__.js', import.meta.url);


// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function freshBundle() {
    return Na__DlTest__BundleFromDisk(VENT_ID);
}

function cloneDoc(doc) {
    return JSON.parse(JSON.stringify(doc));
}

function rulesOf(doc) {
    return doc.DetailAssembly__Record__Configurator.Configurator__SetOutRules;
}

function build(params, bundle) {
    return Na__DlRoofVent__ApplyToBundle(bundle || freshBundle(), params);
}

function nodesOf(out) {
    return out.record.DetailAssembly__Record__Nodes;
}

function byUid(out) {
    return new Map(nodesOf(out).map((n) => [n.Node__Uid, n]));
}

function idOf(n) {
    return String((n && n.Node__RefValeId) || '').split('__')[0];
}

const R0 = Na__DlRoofVent__ReadSetOutRules(freshBundle().record);

const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nz = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// A sweep's basis as Na__DetailLibrary__ProfileSweep__ builds it: across = norm(up x along), flipped when asked
function sweepBasis(sw) {
    const s   = sw.Sweep__StartSuMm.map(Number);
    const e   = sw.Sweep__EndSuMm.map(Number);
    const al  = nz([e[0] - s[0], e[1] - s[1], e[2] - s[2]]);
    const up  = Array.isArray(sw.Sweep__UpSuVector) ? sw.Sweep__UpSuVector.map(Number) : [0, 0, 1];
    const ac0 = nz(cr(up, al));
    const ou  = nz(cr(al, ac0));
    const ac  = sw.Sweep__FlipAcrossX ? ac0.map((c) => -c) : ac0;
    const off = Array.isArray(sw.Sweep__DatumOffsetMm) ? sw.Sweep__DatumOffsetMm.map(Number) : [0, Number(sw.Sweep__DatumOffsetMm) || 0];
    return { s : s, e : e, al : al, ac : ac, ou : ou, off : off };
}

function at(B, origin, u, v) {
    const uu = u + (B.off[0] || 0);
    const vv = v + (B.off[1] || 0);
    return [0, 1, 2].map((k) => origin[k] + uu * B.ac[k] + vv * B.ou[k]);
}

// T * Rz * Ry * Rx * S, the Detail Library's component transform (degrees)
function worldOf(n, v) {
    const r = (n.Node__RotationSuDeg || [0, 0, 0]).map((c) => (Number(c) * Math.PI) / 180);
    const S = n.Node__Scale || [1, 1, 1];
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(r[0]), Math.sin(r[0]), Math.cos(r[1]), Math.sin(r[1]), Math.cos(r[2]), Math.sin(r[2])];
    const M = [[cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx], [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx], [-sy, cy * sx, cy * cx]];
    const l = [Number(v[0]) * S[0], Number(v[1]) * S[1], Number(v[2]) * S[2]];
    return [0, 1, 2].map((k) => M[k][0] * l[0] + M[k][1] * l[1] + M[k][2] * l[2] + Number(n.Node__PositionSuMm[k]));
}

function subtree(out, root) {
    const ns  = nodesOf(out);
    const set = new Set([root]);
    let grew  = true;
    while (grew) {
        grew = false;
        ns.forEach((n) => { if (set.has(n.Node__ParentUid) && !set.has(n.Node__Uid)) { set.add(n.Node__Uid); grew = true; } });
    }
    return set;
}

// The vent frame at any pitch: the top rail back is the datum, the roof normal from the pitch itself (the stored up
// vector is rounded to 6 places, a tilt of 0.0003 mm over the 600 mm down to the pane head)
function ventFrame(out) {
    const top = byUid(out).get('SWP-KERB-TOP-RAIL').Node__Sweep;
    const O   = top.Sweep__StartSuMm.map(Number);
    const th  = (Number(out.appliedParams.PitchDeg) * Math.PI) / 180;
    const N   = [0, -Math.sin(th), Math.cos(th)];
    const U   = [0, Math.cos(th), Math.sin(th)];
    return {
        ds : (p) => -((p[1] - O[1]) * U[1] + (p[2] - O[2]) * U[2]),
        v  : (p) => (p[1] - O[1]) * N[1] + (p[2] - O[2]) * N[2]
    };
}

// The host panes as built (44_1004): each pane's X and ds extent and its top over the 03 - Datum
function hostPanes(out) {
    const F = ventFrame(out);
    return nodesOf(out).filter((n) => idOf(n) === '44_1004').map((n) => {
        const g = out.assets[n.Node__RefValeId].DetailAsset__Record__Geometry3d;   // <-- each bay's own sized pane
        const w = g.Geometry__VerticesMm.map((v) => worldOf(n, v));
        return {
            x0  : Math.min(...w.map((p) => p[0])), x1  : Math.max(...w.map((p) => p[0])),
            ds0 : Math.min(...w.map(F.ds)),        ds1 : Math.max(...w.map(F.ds)),
            top : Math.max(...w.map(F.v)),         bottom : Math.min(...w.map(F.v))
        };
    });
}

// The lowest point of the shut sash over the host panes (each ring line of each sash sweep, inside a pane's X and ds
// extent; a line's height is linear along it, so its ends inside the window are its extremes)
function sashLowOverPanes(out, panes) {
    const F   = ventFrame(out);
    const ids = subtree(out, SASH_GROUP);
    let low   = Infinity;
    let who   = null;
    const win = (a0, a1, lo, hi) => {
        if (Math.abs(a1 - a0) < 1e-12) return (a0 > lo && a0 < hi) ? [0, 1] : null;
        let t0 = (lo - a0) / (a1 - a0), t1 = (hi - a0) / (a1 - a0);
        if (t0 > t1) [t0, t1] = [t1, t0];
        t0 = Math.max(0, t0); t1 = Math.min(1, t1);
        return t1 > t0 ? [t0, t1] : (t1 === t0 && t0 >= 0 && t0 <= 1 ? [t0, t1] : null);
    };
    for (const n of nodesOf(out)) {
        if (!ids.has(n.Node__Uid) || !n.Node__Sweep) continue;
        const prof = out.assets[n.Node__RefValeId] && out.assets[n.Node__RefValeId].DetailAsset__Record__Profile2d;
        if (!prof) continue;
        const B = sweepBasis(n.Node__Sweep);
        for (const reg of prof.Profile__Regions) {
            for (const [u, v] of reg.Region__OuterRingMm) {
                const pA = at(B, B.s, Number(u), Number(v));
                const pB = at(B, B.e, Number(u), Number(v));
                for (const P of panes) {
                    const wd = win(F.ds(pA), F.ds(pB), P.ds0, P.ds1);
                    const wx = win(pA[0], pB[0], P.x0 + 1e-6, P.x1 - 1e-6);
                    if (!wd || !wx) continue;
                    const t0 = Math.max(wd[0], wx[0]), t1 = Math.min(wd[1], wx[1]);
                    if (t1 < t0) continue;
                    for (const t of [t0, t1]) {
                        const p = [0, 1, 2].map((k) => pA[k] + t * (pB[k] - pA[k]));
                        if (F.v(p) < low) { low = F.v(p); who = n.Node__Uid; }
                    }
                }
            }
        }
    }
    return { low : low, who : who };
}

function runRig(rig, ms, onFrame) {
    let now = runRig.clock || 0;
    for (let t = 0; t < ms; t += 16) {
        now += 16;
        rig.Update(now);
        if (onFrame) onFrame();
    }
    runRig.clock = now;
}

function maxDriftOf(rig) {
    let m = 0;
    rig.Mechanisms().forEach((mech) => {
        if (Number.isFinite(mech.clevisDriftMm)) m = Math.max(m, mech.clevisDriftMm);
    });
    return m;
}

// 2D clearance between a ring and triangles (negative when they overlap)
function clear2d(ring, tris) {
    const segD = (p, a, b) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
        const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
        return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
    };
    const o  = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const x  = (p1, p2, p3, p4) => { const d1 = o(p3, p4, p1), d2 = o(p3, p4, p2), d3 = o(p1, p2, p3), d4 = o(p1, p2, p4); return d1 * d2 < 0 && d3 * d4 < 0; };
    const inside = (p, Rg) => {
        let c = false;
        for (let i = 0, j = Rg.length - 1; i < Rg.length; j = i++) {
            const a = Rg[i], b = Rg[j];
            if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
        }
        return c;
    };
    let best = Infinity;
    for (const T of tris) {
        if (inside(T[0], ring) || inside(ring[0], T)) return -1;
        for (let i = 0; i < ring.length; i++) {
            const a = ring[i], b = ring[(i + 1) % ring.length];
            for (let k = 0; k < 3; k++) {
                const p = T[k], q = T[(k + 1) % 3];
                if (x(a, b, p, q)) return -1;
                best = Math.min(best, segD(p, a, b), segD(a, p, q));
            }
        }
    }
    return best;
}

// Every kerb leaf against every capping piece it shares X with: the smallest 2D clearance, and each leaf's X extent
function leafCappingClear(out) {
    const leafGeom = out.assets['30_2071'].DetailAsset__Record__Geometry3d;
    const pieces   = nodesOf(out).filter((n) => idOf(n) === '47_2201' && n.Node__Sweep);
    const leaves   = nodesOf(out).filter((n) => idOf(n) === '30_2071' && !n.Node__Sweep);
    let worst = Infinity;
    const spans = [];
    for (const leaf of leaves) {
        const w   = leafGeom.Geometry__VerticesMm.map((v) => worldOf(leaf, v));
        const lx0 = Math.min(...w.map((p) => p[0]));
        const lx1 = Math.max(...w.map((p) => p[0]));
        spans.push([lx0, lx1]);
        for (const pc of pieces) {
            const sw  = pc.Node__Sweep;
            const px0 = Math.min(sw.Sweep__StartSuMm[0], sw.Sweep__EndSuMm[0]);
            const px1 = Math.max(sw.Sweep__StartSuMm[0], sw.Sweep__EndSuMm[0]);
            if (px1 < lx0 || px0 > lx1) continue;                             // <-- not along the same stretch of ridge
            const B    = sweepBasis(sw);
            const uv   = w.map((p) => { const d = [p[0] - B.s[0], p[1] - B.s[1], p[2] - B.s[2]]; return [dot(d, B.ac) - B.off[0], dot(d, B.ou) - B.off[1]]; });
            const ring = out.assets[pc.Node__RefValeId].DetailAsset__Record__Profile2d.Profile__Regions[0].Region__OuterRingMm.map((p) => [Number(p[0]), Number(p[1])]);
            const lo   = [Math.min(...ring.map((p) => p[0])) - 3, Math.min(...ring.map((p) => p[1])) - 3];
            const hi   = [Math.max(...ring.map((p) => p[0])) + 3, Math.max(...ring.map((p) => p[1])) + 3];
            const tris = [];
            for (const f of leafGeom.Geometry__Faces) {
                const I = f.Face__Indices;
                for (let k = 0; k + 2 < I.length; k += 3) {
                    const T = [uv[I[k]], uv[I[k + 1]], uv[I[k + 2]]];
                    if (T.some((p) => p[0] > lo[0] && p[0] < hi[0] && p[1] > lo[1] && p[1] < hi[1])) tris.push(T);
                }
            }
            if (tris.length) worst = Math.min(worst, clear2d(ring, tris));
        }
    }
    return { clearMm : worst, leafSpans : spans, pieces : pieces };
}

function signedArea(ring) {
    let a = 0;
    for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return a / 2;
}

function selfCrossings(ring) {
    const o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let n = 0;
    for (let i = 0; i < ring.length; i++) {
        for (let j = i + 2; j < ring.length; j++) {
            if (i === 0 && j === ring.length - 1) continue;
            const a = ring[i], b = ring[(i + 1) % ring.length], c = ring[j], d = ring[(j + 1) % ring.length];
            if (o(c, d, a) * o(c, d, b) < 0 && o(a, b, c) * o(a, b, d) < 0) n++;
        }
    }
    return n;
}

function stationsOf(list) {
    const W = list.reduce((a, b) => a + b, 0);
    const s = [-W / 2];
    list.forEach((w) => s.push(s[s.length - 1] + w));
    return s;
}


// REGION | 1. Per-Bay Widths (DATUM D26 Final)
// -----------------------------------------------------------------------------

for (const opener of ['etr', 'manual']) {
    for (const [bays, W] of [[1, 900], [2, 900], [3, 1350]]) {
        test(opener + ', ' + bays + ' bay(s) at ' + W + ': no list builds as before, and an equal list builds the same vent bit for bit', () => {
            const plain = build({ OpenerType : opener, VentBays : bays, OverallVentWidthMm : W });
            const equal = build({ OpenerType : opener, VentBays : bays, OverallVentWidthMm : W, BayWidthsMm : new Array(bays).fill(W / bays) });
            assert.deepEqual(equal.record, plain.record);
            assert.deepEqual(equal.assets, plain.assets);
            assert.equal(equal.parameterSummary, plain.parameterSummary);
            for (const k of ['BayWidthsMm', 'StationWidthMm', 'HostGlassTopMm']) assert.ok(!(k in plain.appliedParams), k + ' is not added when not passed');
        });
    }
}

const ONE_SIDED_CASES = [
    { opener : 'etr',    list : [900],                 station : null,  midX : 0.0,   note : '1 bay' },
    { opener : 'manual', list : [380],                 station : null,  midX : 0.0,   note : '1 bay, the manual minimum' },
    { opener : 'etr',    list : [450, 450],            station : null,  midX : 0.0,   note : '2 bays, symmetric' },
    { opener : 'etr',    list : [268.5, 333.3],        station : 666.6, midX : -32.4, note : '2 bays, stopped at a ridge block on the Left' },
    { opener : 'manual', list : [333.3, 268.5],        station : 666.6, midX : 32.4,  note : '2 bays, stopped on the Right' },
    { opener : 'etr',    list : [268.5, 333.3, 268.5], station : 1000,  midX : 0.0,   note : '3 bays, stopped at both ends (3000 x 2000)' },
    { opener : 'manual', list : [268.5, 333.3, 333.3], station : 1000,  midX : -32.4, note : '3 bays, stopped on the Left' },
    { opener : 'etr',    list : [333.3, 333.3, 268.5], station : 1000,  midX : 32.4,  note : '3 bays, stopped on the Right' }
];

const OPENER_UIDS = /^(CFG-RV-SASH-R8-BRKT|CFG-RV-ETR-(TRUN-L|TRUN-R|MOTOR|CLEVIS|NOSE|LINK-\d+)|PRT-30_206[1-6]-01)$/;

for (const c of ONE_SIDED_CASES) {
    test('per-bay widths, ' + c.opener + ', ' + c.note + ': mullions, panes, hinges and the opener sit on the stations', () => {
        const W     = c.list.reduce((a, b) => a + b, 0);
        const st    = stationsOf(c.list);
        const p     = { OpenerType : c.opener, BayWidthsMm : c.list };
        if (c.station !== null) p.StationWidthMm = c.station;
        const out   = build(p);
        const ap    = out.appliedParams;
        assert.equal(ap.VentBays, c.list.length);
        assert.ok(Math.abs(ap.OverallVentWidthMm - W) < 1e-9, 'built width ' + ap.OverallVentWidthMm);
        assert.deepEqual(ap.BayWidthsMm, c.list);
        assert.equal(ap.StationWidthMm, c.station === null ? Math.round(W * 1e4) / 1e4 : c.station, 'never clamped');

        // The shared station formula, exported for hosts
        const S = Na__DlRoofVent__VentStations(freshBundle().record, ap);
        assert.ok(Math.abs(S.midX - c.midX) < 1e-9, 'middle station ' + S.midX);
        st.forEach((x, i) => assert.ok(Math.abs(S.barStations[i] - x) < 1e-4, 'bar station ' + i));

        // Sash mullions on the inner stations
        const mull = [...new Set(nodesOf(out).filter((n) => idOf(n) === '44_2013').map((n) => n.Node__Sweep.Sweep__StartSuMm[0]))].sort((a, b) => a - b);
        assert.equal(mull.length, c.list.length - 1);
        mull.forEach((x, i) => assert.ok(Math.abs(x - st[i + 1]) < 1e-4, 'mullion ' + x + ' on ' + st[i + 1]));

        // A host pane in every bay, glass 4.5 inside each bar centre
        const panes = hostPanes(out).sort((a, b) => a.x0 - b.x0);
        assert.equal(panes.length, c.list.length);
        panes.forEach((P, i) => {
            assert.ok(Math.abs(P.x0 - (st[i] + 4.5)) < 1e-3 && Math.abs(P.x1 - (st[i + 1] - 4.5)) < 1e-3, 'pane ' + i + ' ' + P.x0 + ' to ' + P.x1);
        });

        // Hinges: the corner stations, and the middle station for 3 bays
        const H     = R0.hinges;
        const inset = Math.min(H.cornerInsetMm, W / 2 - H.cornerEndClearMm);
        const want  = [-W / 2 + inset].concat(c.list.length === 3 ? [c.midX] : []).concat([W / 2 - inset]);
        const hx    = nodesOf(out).filter((n) => idOf(n) === '30_2071').map((n) => n.Node__PositionSuMm[0]).sort((a, b) => a - b);
        assert.equal(hx.length, want.length);
        hx.forEach((x, i) => assert.ok(Math.abs(x - want[i]) < 1e-4, 'hinge ' + x + ' on ' + want[i]));
        const half = H.leafLengthMm / 2 + H.bayEndClearMm;
        nodesOf(out).filter((n) => idOf(n) === '44_2023').forEach((n) => {
            const xs = [n.Node__Sweep.Sweep__StartSuMm[0], n.Node__Sweep.Sweep__EndSuMm[0]].sort((a, b) => a - b);
            const xm = want.find((x) => Math.abs((xs[0] + xs[1]) / 2 - x) < half);
            assert.ok(xm !== undefined, n.Node__Uid + ' sits over a hinge');
            assert.ok(xs[0] >= xm - half - 1e-4 && xs[1] <= xm + half + 1e-4, n.Node__Uid + ' runs the hinge bay');
        });

        // The opener on the middle station: the same parts as on equal bays of the same width, moved along X only
        const eq    = new Array(c.list.length).fill(W / c.list.length);
        const ref   = build(Object.assign({}, p, { BayWidthsMm : eq }));
        const A     = byUid(out);
        const B     = byUid(ref);
        const moved = [...A.keys()].filter((u) => OPENER_UIDS.test(u));
        assert.ok(moved.length >= (c.opener === 'etr' ? 6 : 4), 'opener parts ' + moved.length);
        for (const u of moved) {
            const a = A.get(u).Node__PositionSuMm, b = B.get(u).Node__PositionSuMm;
            assert.ok(Math.abs(a[0] - (b[0] + c.midX)) < 1e-4, u + ' X ' + a[0] + ' (equal bays ' + b[0] + ', middle station ' + c.midX + ')');
            assert.ok(Math.abs(a[1] - b[1]) < 1e-4 && Math.abs(a[2] - b[2]) < 1e-4, u + ' across the slope as on equal bays');
        }
        const mech = out.record.DetailAssembly__Record__Kinematics.Kinematics__Mechanisms[0];
        const pivot = mech.Mech__TrunnionPivotSuMm || mech.Mech__BasePivotSuMm;
        const refM  = ref.record.DetailAssembly__Record__Kinematics.Kinematics__Mechanisms[0];
        assert.ok(Math.abs(pivot[0] - ((refM.Mech__TrunnionPivotSuMm || refM.Mech__BasePivotSuMm)[0] + c.midX)) < 1e-4, 'mechanism pivot on the middle station');
        assert.ok(Math.abs(mech.Mech__SashClevisClosedSuMm[0] - (refM.Mech__SashClevisClosedSuMm[0] + c.midX)) < 1e-4, 'mechanism clevis on the middle station');
        if (c.opener === 'etr') {
            const r8 = A.get('CFG-RV-SASH-R8-BRKT');
            assert.equal(r8.Node__RefValeId, R0.etrBracketByBays[c.list.length], 'the bracket for the bay count');
        }
    });
}

test('NormaliseParams: a list is checked across the stations, never clamped, and refused with its numbers', () => {
    const doc = freshBundle().record;
    const N   = (p) => Na__DlRoofVent__NormaliseParams(doc, p);

    // The 3000 x 2000 example (D26 final): a vent stopped at both ridge blocks keeps its built width
    const ex = N({ BayWidthsMm : [268.5, 333.3, 268.5], StationWidthMm : 1000 });
    assert.equal(ex.VentBays, 3);
    assert.ok(Math.abs(ex.OverallVentWidthMm - 870.3) < 1e-9, 'built ' + ex.OverallVentWidthMm + ', not the 3-bay minimum');
    assert.equal(ex.BarCentresMm, 290);
    assert.deepEqual(N(ex), ex, 'normalising twice changes nothing');
    assert.ok(Math.abs(N({ BayWidthsMm : [268.5, 333.3, 268.5], StationWidthMm : 1000, OverallVentWidthMm : 870.305 }).OverallVentWidthMm - 870.3) < 1e-9, 'within the tolerance');

    const refused = [
        [{ BayWidthsMm : [268.5, 333.3, 268.5], StationWidthMm : 1000, OverallVentWidthMm : 900 }, /add up to 870\.3, not OverallVentWidthMm 900/],
        [{ BayWidthsMm : [450, 450], VentBays : 3 },                                         /2 widths for 3 bays/],
        [{ BayWidthsMm : [450, 450, 450, 450] },                                             /VentBays 4 is not one of/],
        [{ BayWidthsMm : [450, 0] },                                                         /above 0/],
        [{ BayWidthsMm : [450, -10] },                                                       /above 0/],
        [{ BayWidthsMm : [] },                                                               /BayWidthsMm/],
        [{ BayWidthsMm : '450,450' },                                                        /list of bay widths/],
        [{ BayWidthsMm : [200, 200], StationWidthMm : 700 },                                 /built width 400 is below the single-bay etr minimum 475/],
        [{ BayWidthsMm : [180, 180], StationWidthMm : 700, OpenerType : 'manual' },           /built width 360 is below the single-bay manual minimum 380/],
        [{ BayWidthsMm : [268.5, 333.3, 268.5], StationWidthMm : 900 },                      /StationWidthMm 900 is outside 960 to 1700/],
        [{ BayWidthsMm : [268.5, 333.3, 268.5], StationWidthMm : 800 },                      /StationWidthMm 800 is narrower than the built width 870\.3/],
        [{ BayWidthsMm : [900, 900] },                                                       /built width 1800 is above SetOut__MaxOverallWidthMm 1700/],
        [{ BayWidthsMm : [100, 800, 100], StationWidthMm : 1000 },                           /bay 1 \(100 mm\) holds a 26 mm pane, below 60/],
        [{ BayWidthsMm : [450, 450], StationWidthMm : 'wide' },                              /StationWidthMm wide is not a number/]
    ];
    for (const [p, re] of refused) assert.throws(() => N(p), re, JSON.stringify(p));

    // No list: nothing new in the parameters; StationWidthMm alone changes nothing
    const plain = N({});
    for (const k of ['BayWidthsMm', 'StationWidthMm', 'HostGlassTopMm']) assert.ok(!(k in plain), k);
    assert.equal(N({ StationWidthMm : 300 }).OverallVentWidthMm, plain.OverallVentWidthMm);

    // HostGlassTopMm: a number, or refused
    assert.equal(N({ HostGlassTopMm : '36.0' }).HostGlassTopMm, 36);
    assert.throws(() => N({ HostGlassTopMm : 'thick' }), /HostGlassTopMm thick is not a number/);
});


// REGION | 2. The Sash Seat Over the Host Glass (DATUM D30)
// -----------------------------------------------------------------------------

test('the record\'s 35.5 is its own pane\'s top (44_1004 seated 7.1 above the datum, 28.4 thick), and the clearance is 0.05', () => {
    const out   = build({ HostGlassTopMm : 0 });
    const panes = hostPanes(out);
    assert.ok(panes.length >= 1);
    panes.forEach((P) => {
        assert.ok(Math.abs(P.top - R0.hostGlassTopMm) < 1e-3, 'pane top ' + P.top);
        assert.ok(Math.abs(P.bottom - 7.1) < 1e-3, 'pane seat ' + P.bottom);
        assert.ok(Math.abs(P.ds0 - R0.hostPaneHeadDsMm) < 1e-3 && Math.abs(P.ds1 - P.ds0 - R0.hostPaneSlopeLengthMm) < 1e-3, 'pane head and length');
    });
    assert.equal(rulesOf(freshBundle().record).SetOut__HostGlassTopMm, R0.hostGlassTopMm);
    assert.equal(R0.sashGlassClearMm, 0.05);
    // As drawn, the stile legs sit 35.291 over the datum: 0.209 into the glass
    const asDrawn = sashLowOverPanes(out, panes);
    assert.ok(Math.abs(asDrawn.low - 35.291) < 2e-3, 'as drawn ' + asDrawn.low + ' (' + asDrawn.who + ')');
});

const SEAT_CASES = [
    {},
    { PitchDeg : 10 },
    { PitchDeg : 45 },
    { HostGlassTopMm : 36.0 },
    { HostGlassTopMm : 36.0, PitchDeg : 10 },
    { HostGlassTopMm : 36.0, PitchDeg : 45, OpenerType : 'manual' },
    { OpenerType : 'manual' },
    { VentBays : 3, OverallVentWidthMm : 1350 },
    { BayWidthsMm : [268.5, 333.3, 268.5], StationWidthMm : 1000, HostGlassTopMm : 36.0 },
    { TopRailWidthMm : '82', VentUpSlopeMm : 800 }
];

for (const p of SEAT_CASES) {
    test('the shut sash clears the host glass by 0.05 and no more, turned about its hinge: ' + JSON.stringify(p), () => {
        const out   = build(p);
        const flat  = build(Object.assign({}, p, { HostGlassTopMm : 0 }));     // <-- a glass the sash already clears: no seat
        const top   = Number.isFinite(p.HostGlassTopMm) ? p.HostGlassTopMm : R0.hostGlassTopMm;
        const panes = hostPanes(flat);
        const got   = sashLowOverPanes(out, panes);
        assert.ok(got.low >= top + R0.sashGlassClearMm - 2e-4, 'lowest ' + got.low.toFixed(4) + ' over glass ' + top + ' (' + got.who + ')');
        assert.ok(got.low <= top + R0.sashGlassClearMm + 2e-3, 'no higher than it needs: ' + got.low.toFixed(4));

        // One turn for the whole sash, about the hinge's -X axis (rotation [rx, 0, 0] becomes [rx - turn, 0, 0])
        const A    = byUid(out);
        const B    = byUid(flat);
        const sash = subtree(out, SASH_GROUP);
        const turns = [];
        for (const u of sash) {
            const a = A.get(u), b = B.get(u);
            if (!a.Node__RefValeId || a.Node__Sweep) continue;
            const ra = a.Node__RotationSuDeg, rb = b.Node__RotationSuDeg;
            if (Math.abs(rb[1]) < 1e-9 && Math.abs(rb[2]) < 1e-9) turns.push(rb[0] - ra[0]);
        }
        assert.ok(turns.length >= 3, 'sash parts with a plain X rotation: ' + turns.length);
        const turn = turns[0];
        turns.forEach((t) => assert.ok(Math.abs(t - turn) < 2e-6, 'one turn for every part: ' + t + ' vs ' + turn));
        assert.ok(turn > 0 && turn < 0.2, 'a small turn into the opening sense: ' + turn);

        // The kerb, the host and the hinge axis stay; outside the sash only the opener's aim changes
        const joint  = out.record.DetailAssembly__Record__Kinematics.Kinematics__Joints.find((j) => !j.Joint__IsVirtual);
        const jointF = flat.record.DetailAssembly__Record__Kinematics.Kinematics__Joints.find((j) => !j.Joint__IsVirtual);
        assert.deepEqual(joint, jointF, 'the hinge axis stays');
        const changed = [...A.keys()].filter((u) => !sash.has(u) && JSON.stringify(A.get(u)) !== JSON.stringify(B.get(u)));
        changed.forEach((u) => assert.match(u, /^(CFG-RV-ETR-(MOTOR|NOSE|LINK-\d+)|PRT-30_206[2356]-01)$/, u + ' moved but is not the opener'));

        // The clevis on the sash is where the mechanism expects it, shut
        const mech = out.record.DetailAssembly__Record__Kinematics.Kinematics__Mechanisms[0];
        const cUid = mech.Mech__SashBracketNodeUid || mech.Mech__SashClevisNodeUid;
        assert.deepEqual(A.get(cUid).Node__PositionSuMm, mech.Mech__SashClevisClosedSuMm, 'the seated clevis is the mechanism\'s closed clevis');
    });
}

test('an into-eaves vent has no pane below it, so its sash is not turned; a glass the sash cannot be under is refused', () => {
    const a = build({ IntoEaves : 'on' });
    const b = build({ IntoEaves : 'on', HostGlassTopMm : 0 });
    assert.deepEqual(a.record, b.record);
    assert.throws(() => build({ HostGlassTopMm : 60 }), /needs the sash .* turned more than 1 degree/);
});


// REGION | 3. The Opener Rigs With the Seat (Clevis Drift 0.000)
// -----------------------------------------------------------------------------

for (const theta of [10, 12, 22.5, 40, 45]) {
    for (const opener of ['etr', 'manual']) {
        for (const [label, extra, exclude] of [['the record\'s glass', {}, {}], ['the Lantern\'s glass 36.0', { HostGlassTopMm : 36.0 }, VENT_EXCLUDE]]) {
            test('at ' + theta + ' degrees, ' + opener + ', on ' + label + ': the rig opens and shuts with clevis drift 0.000 mm', async () => {
                const params = Object.assign({ OpenerType : opener, PitchDeg : theta, Exclude : exclude }, extra);
                const built  = await RT.Na__DlSsot__BuildDetailObject3d(freshBundle(), params, {});
                const rig    = RT.Na__DlSsot__CreateKinematicsRig(built, {});
                let maxDrift = 0;
                const track  = () => { maxDrift = Math.max(maxDrift, maxDriftOf(rig)); };
                track();
                rig.Open();
                runRig(rig, 3000, track);
                const joint = rig.GetSnapshot().joints.find((j) => !j.isVirtual);
                assert.equal(joint.currentValue, joint.maxValue, 'opens to the record travel');
                rig.Shut();
                runRig(rig, 3000, track);
                assert.equal(rig.GetSnapshot().joints.find((j) => !j.isVirtual).currentValue, 0, 'shuts');
                assert.ok(maxDrift < DRIFT_TOL_MM, 'clevis drift ' + maxDrift + ' mm');
                rig.Dispose();
            });
        }
    }
}

for (const [opener, list] of [['etr', [268.5, 333.3]], ['manual', [268.5, 333.3, 333.3]]]) {
    test('per-bay widths ' + JSON.stringify(list) + ', ' + opener + ': the opener on the middle station opens and shuts with clevis drift 0.000 mm', async () => {
        const built = await RT.Na__DlSsot__BuildDetailObject3d(freshBundle(), { OpenerType : opener, BayWidthsMm : list, StationWidthMm : list.length === 2 ? 666.6 : 1000 }, {});
        const rig   = RT.Na__DlSsot__CreateKinematicsRig(built, {});
        let maxDrift = 0;
        const track = () => { maxDrift = Math.max(maxDrift, maxDriftOf(rig)); };
        rig.Open();
        runRig(rig, 3000, track);
        rig.Shut();
        runRig(rig, 3000, track);
        assert.ok(maxDrift < DRIFT_TOL_MM, 'clevis drift ' + maxDrift + ' mm');
        rig.Dispose();
    });
}


// REGION | 3b. The Seat Is Not a Joint Angle (MANAGER's Condition 1, 09-Dec-2026)
// -----------------------------------------------------------------------------
// Shut reads 0 in the rig, the slider and the presets; the travel is still the record's, from the new seat; both
// linkages hold clevis drift 0.000 at every opening preset (Closed 0, Trickle 5, Mid 10, Full Open), and back to 0.

for (const theta of [10, 22.5, 45]) {
    for (const opener of ['etr', 'manual']) {
        for (const [label, extra, exclude] of [['the record\'s glass', {}, {}], ['the Lantern\'s glass 36.0', { HostGlassTopMm : 36.0 }, VENT_EXCLUDE]]) {
            test('at ' + theta + ' degrees, ' + opener + ', on ' + label + ': the seated sash reads 0 shut, keeps the record\'s travel and holds drift 0.000 at every preset', async () => {
                const params = Object.assign({ OpenerType : opener, PitchDeg : theta, Exclude : exclude }, extra);
                const flat   = build(Object.assign({}, params, { HostGlassTopMm : 0 }));     // <-- no seat
                const jFlat  = flat.record.DetailAssembly__Record__Kinematics.Kinematics__Joints.find((j) => !j.Joint__IsVirtual);
                const built  = await RT.Na__DlSsot__BuildDetailObject3d(freshBundle(), params, {});
                const rig    = RT.Na__DlSsot__CreateKinematicsRig(built, {});
                const joint  = rig.GetSnapshot().joints.find((j) => !j.isVirtual);
                assert.equal(rig.GetJointAngle(joint.id), 0, 'shut reads 0 at the seat');
                assert.equal(joint.maxValue, jFlat.Joint__MaxAngleDeg, 'the travel is the record\'s, unchanged by the seat');
                const presets = rig.OpeningPresets(joint.id);
                assert.deepEqual(presets.map((p) => p.Deg), [0, 5, 10, joint.maxValue].map((d) => Math.min(d, joint.maxValue)), 'presets from the record\'s travel');
                assert.equal(presets[0].Deg, 0, 'the Closed preset is 0');
                let maxDrift = maxDriftOf(rig);
                const track  = () => { maxDrift = Math.max(maxDrift, maxDriftOf(rig)); };
                for (const p of presets.slice(1).concat([presets[0]])) {
                    rig.AnimateJointToAngle(joint.id, p.Deg, 650);
                    runRig(rig, 2000, track);
                    assert.ok(Math.abs(rig.GetJointAngle(joint.id) - p.Deg) < 1e-9, p.Key + ': ' + rig.GetJointAngle(joint.id) + ' vs ' + p.Deg);
                    track();
                }
                assert.equal(rig.GetJointAngle(joint.id), 0, 'back to 0 at the seat');
                assert.ok(maxDrift < DRIFT_TOL_MM, 'clevis drift ' + maxDrift + ' mm');
                rig.Dispose();
            });
        }
    }
}


// REGION | 4. The Kerb Hinge Leaf and the Ridge Capping (DATUM D31)
// -----------------------------------------------------------------------------

test('the hinge leaf length in the record is the kerb leaf asset\'s own (60, -30 to +30)', () => {
    const xs = freshBundle().assets['30_2071'].DetailAsset__Record__Geometry3d.Geometry__VerticesMm.map((v) => Number(v[0]));
    assert.equal(Math.max(...xs) - Math.min(...xs), R0.hinges.leafLengthMm);
    assert.equal(R0.hinges.kerbLeafValeId, '30_2071');
});

test('from 10 to 45 degrees in 0.5 degree steps the kerb hinge leaf clears the ridge capping by 0.5; no pitch is refused', () => {
    const canon = byUid(build({})).get('SWP-HOST-RDG-ALICAP');
    const clear = R0.hinges.leafClearMm;
    const half  = R0.hinges.leafLengthMm / 2 + clear;
    let cutAt   = [];
    for (let k = 0; k <= 70; k++) {
        const theta = 10 + k * 0.5;
        const out   = build({ PitchDeg : theta });
        const res   = leafCappingClear(out);
        assert.ok(res.clearMm >= clear - 1e-3, theta + ' degrees: the leaf is ' + res.clearMm.toFixed(3) + ' mm from the capping');
        if (res.pieces.length === 1) {
            assert.deepEqual(res.pieces[0], canon, theta + ' degrees: the capping is as drawn');
            continue;
        }
        cutAt.push(theta);
        // Hinge-bay pieces over each leaf, full pieces 0.05 clear of them, the whole run covered
        const hingePieces = res.pieces.filter((n) => /-HNG-\d\d$/.test(n.Node__Uid));
        assert.equal(hingePieces.length, res.leafSpans.length, theta + ': one hinge bay per hinge');
        res.leafSpans.forEach(([lx0, lx1]) => {
            const hp = hingePieces.find((n) => { const s = n.Node__Sweep; return Math.min(s.Sweep__StartSuMm[0], s.Sweep__EndSuMm[0]) <= lx0 && Math.max(s.Sweep__StartSuMm[0], s.Sweep__EndSuMm[0]) >= lx1; });
            assert.ok(hp, theta + ': a hinge bay covers the leaf at ' + lx0);
            const s = hp.Node__Sweep, x0 = Math.min(s.Sweep__StartSuMm[0], s.Sweep__EndSuMm[0]), x1 = Math.max(s.Sweep__StartSuMm[0], s.Sweep__EndSuMm[0]);
            assert.ok(Math.abs((x1 - x0) - 2 * half) < 1e-3, theta + ': hinge bay length ' + (x1 - x0));
        });
        const spans = res.pieces.map((n) => [Math.min(n.Node__Sweep.Sweep__StartSuMm[0], n.Node__Sweep.Sweep__EndSuMm[0]), Math.max(n.Node__Sweep.Sweep__StartSuMm[0], n.Node__Sweep.Sweep__EndSuMm[0])]).sort((a, b) => a[0] - b[0]);
        const cs  = canon.Node__Sweep;
        assert.ok(Math.abs(spans[0][0] - Math.min(cs.Sweep__StartSuMm[0], cs.Sweep__EndSuMm[0])) < 1e-4 && Math.abs(spans[spans.length - 1][1] - Math.max(cs.Sweep__StartSuMm[0], cs.Sweep__EndSuMm[0])) < 1e-4, theta + ': the run is covered end to end');
        for (let i = 1; i < spans.length; i++) assert.ok(Math.abs(spans[i][0] - spans[i - 1][1] - 0.05) < 1e-3, theta + ': pieces 0.05 apart');
        assert.ok(res.pieces.some((n) => n.Node__Uid === 'SWP-HOST-RDG-ALICAP'), theta + ': the first piece keeps the capping uid');
    }
    assert.ok(cutAt.includes(10) && cutAt.includes(10.5), 'the capping takes hinge bays at 10 and 10.5 degrees (cut at ' + cutAt.join(', ') + ')');
    assert.ok(cutAt.every((t) => t < 13), 'nothing changes at 13 degrees and above (cut at ' + cutAt.join(', ') + ')');
});

test('at 10 degrees the hinge-bay capping profile is sound: one ring, the same winding, a level cut, its edges chained, a 3-bay vent too', () => {
    for (const p of [{ PitchDeg : 10 }, { PitchDeg : 10, VentBays : 3, OverallVentWidthMm : 1350, OpenerType : 'manual' }]) {
        const out  = build(p);
        const base = freshBundle().assets['47_2201'].DetailAsset__Record__Profile2d;
        const hp   = nodesOf(out).filter((n) => /^SWP-HOST-RDG-ALICAP-HNG-\d\d$/.test(n.Node__Uid));
        assert.equal(hp.length, p.VentBays === 3 ? 3 : 2);
        const id   = hp[0].Node__RefValeId;
        assert.match(id, /^47_2201__CFG_HB\d+$/);
        hp.forEach((n) => assert.equal(n.Node__RefValeId, id));
        const prof = out.assets[id].DetailAsset__Record__Profile2d;
        const ring = prof.Profile__Regions[0].Region__OuterRingMm;
        const r0   = base.Profile__Regions[0].Region__OuterRingMm;
        assert.equal(prof.Profile__Regions.length, 1);
        assert.equal(selfCrossings(ring), 0, 'no self-crossing');
        assert.equal(Math.sign(signedArea(ring)), Math.sign(signedArea(r0)), 'same winding');
        assert.ok(Math.abs(signedArea(ring)) < Math.abs(signedArea(r0)), 'material taken away, none added');
        assert.ok(Math.abs(prof.Profile__Regions[0].Region__AreaSqMm - Math.abs(signedArea(ring))) < 1e-2, 'area recorded');
        const h = Number(id.split('_HB')[1]) / 10;
        const level = ring.filter((q) => Math.abs(q[1] - h) < 1e-6);
        assert.equal(level.length, 2, 'the cut is one level edge at ' + h);
        const E = prof.Profile__PerimeterEdges;
        assert.equal(E.length, ring.length, 'an edge per ring side');
        E.forEach((e, i) => assert.deepEqual(e.Edge__EndMm, E[(i + 1) % E.length].Edge__StartMm, 'edges chained at ' + i));
        const cutEdge = E.find((e) => Math.abs(e.Edge__StartMm[1] - h) < 1e-6 && Math.abs(e.Edge__EndMm[1] - h) < 1e-6);
        assert.ok(cutEdge && !cutEdge.Edge__IsSoft && !cutEdge.Edge__IsSmooth && cutEdge.Edge__IsDisplayed, 'the cut edge is a hard, drawn edge');
        assert.equal(out.assets['47_2201'].DetailAsset__Record__Profile2d.Profile__Regions[0].Region__OuterRingMm.length, r0.length, 'the master capping is untouched');
        assert.ok(leafCappingClear(out).clearMm >= R0.hinges.leafClearMm - 1e-3, 'clear');
    }
});

test('on the bundle the Lantern asks for (no 47_ parts) nothing is cut and nothing is refused at 10 degrees', () => {
    const bundle = freshBundle();
    for (const k of Object.keys(bundle.assets)) if (k.startsWith('47_')) delete bundle.assets[k];
    bundle.record.DetailAssembly__Record__Nodes = bundle.record.DetailAssembly__Record__Nodes.filter((n) => !String(n.Node__RefValeId || '').startsWith('47_'));
    const out = build({ PitchDeg : 10, HostGlassTopMm : 36.0 }, bundle);
    assert.equal(nodesOf(out).filter((n) => idOf(n) === '47_2201').length, 0);
    assert.ok(!Object.keys(out.assets).some((k) => k.startsWith('47_2201__CFG_HB')));
});


// REGION | 5. The Hinge Keys Live in the Record (DATUM D29)
// -----------------------------------------------------------------------------

function buildWithHinges(change, params) {
    const bundle = freshBundle();
    Object.assign(rulesOf(bundle.record).SetOut__Hinges, change);
    return build(params || {}, bundle);
}

test('SetOut__Hinges drives the hinge stations, the hinge bays and the clearances; the builder keeps no copy', () => {
    // Corner inset
    const inset = buildWithHinges({ CornerInsetMm : 120 });
    assert.deepEqual(nodesOf(inset).filter((n) => idOf(n) === '30_2071').map((n) => n.Node__PositionSuMm[0]).sort((a, b) => a - b), [-330, 330]);
    // Corner end clearance bites on a narrow vent: 475 wide, i = min(140, 237.5 - 120) = 117.5
    const narrow = buildWithHinges({ CornerEndClearMm : 120 }, { VentBays : 1, OverallVentWidthMm : 475 });
    assert.deepEqual(nodesOf(narrow).filter((n) => idOf(n) === '30_2071').map((n) => n.Node__PositionSuMm[0]).sort((a, b) => a - b), [-120, 120]);
    // Middle hinge bay counts
    assert.equal(nodesOf(buildWithHinges({ MiddleHingeBays : [] }, { VentBays : 3, OverallVentWidthMm : 1350 })).filter((n) => idOf(n) === '30_2071').length, 2);
    const two = buildWithHinges({ MiddleHingeBays : [2, 3] }, { BayWidthsMm : [268.5, 333.3], StationWidthMm : 666.6 });
    assert.deepEqual(nodesOf(two).filter((n) => idOf(n) === '30_2071').map((n) => n.Node__PositionSuMm[0]).sort((a, b) => a - b), [-160.9, -32.4, 160.9]);
    // The ridge lead's hinge bay: station +/- (30 + 0.5), its piece drawn 0.05 inside each end
    const lead = buildWithHinges({ BayEndClearMm : 0.5 });
    nodesOf(lead).filter((n) => idOf(n) === '44_2023').forEach((n) => {
        const s = n.Node__Sweep;
        assert.ok(Math.abs(Math.abs(s.Sweep__EndSuMm[0] - s.Sweep__StartSuMm[0]) - 60.9) < 1e-4, n.Node__Uid + ' runs 60.9');
    });
    // The leaf clearance: the capping's hinge bays at 10 degrees
    const wide = buildWithHinges({ LeafClearMm : 1.0 }, { PitchDeg : 10 });
    const res  = leafCappingClear(wide);
    assert.ok(res.clearMm >= 1.0 - 1e-3, 'clear ' + res.clearMm);
    res.pieces.filter((n) => /-HNG-/.test(n.Node__Uid)).forEach((n) => {
        const s = n.Node__Sweep;
        assert.ok(Math.abs(Math.abs(s.Sweep__EndSuMm[0] - s.Sweep__StartSuMm[0]) - 62.0) < 1e-4, n.Node__Uid + ' runs 62');
    });
    // Missing or wrong
    const missing = freshBundle().record;
    delete rulesOf(missing).SetOut__Hinges;
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(missing), /SetOut__Hinges is missing/);
    const wrong = freshBundle().record;
    rulesOf(wrong).SetOut__Hinges.KerbLeafValeId = '30_9999';
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(wrong), /KerbLeafValeId is 30_9999/);
    const bad = freshBundle().record;
    rulesOf(bad).SetOut__Hinges.LeafLengthMm = 0;
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(bad), /SetOut__Hinges/);
    // No copy in the builder
    const src = readFileSync(BUILDER_URL, 'utf8');
    assert.doesNotMatch(src, /hingeCornerInsetMm|hingeLeafLeadClearMm|30\.20\b/, 'the builder holds no hinge constant');
});

test('the record holds the round 2 keys and the kerb leaf envelope, version 0.0.12 or later', () => {
    const doc = freshBundle().record;
    const r   = rulesOf(doc);
    const ver = doc.DetailAssembly__Record__Meta.Meta__Version.split('.').map(Number);
    assert.ok(ver[0] > 0 || ver[1] > 0 || ver[2] >= 12, 'version ' + ver.join('.'));
    for (const k of ['SetOut__BayWidthsSumToleranceMm', 'SetOut__BayWidthsNote', 'SetOut__HostGlassTopMm', 'SetOut__SashGlassClearMm', 'SetOut__HostGlassNote', 'SetOut__Hinges', 'SetOut__HingesNote']) {
        assert.ok(k in r, k);
    }
    assert.deepEqual(Object.keys(r.SetOut__Hinges), ['KerbLeafValeId', 'CornerInsetMm', 'CornerEndClearMm', 'MiddleHingeBays', 'LeafLengthMm', 'BayEndClearMm', 'LeafClearMm',
        'LeafTipDownSlopeMm', 'LeafTipDownSlopeNote', 'LeafTopOverDatumMm', 'LeafTopOverDatumNote', 'LeafBottomOverDatumMm', 'LeafBottomOverDatumNote',
        'LeafSectionMm', 'LeafSectionNote', 'LeafAlongRidgeFromStationMm', 'LeafAlongRidgeFromStationNote']);
});


// -----------------------------------------------------------------------------
// REGION | 6. The Kerb Leaf Envelope Lives in the Record Too (DATUM D29 v1.47)
// -----------------------------------------------------------------------------

const LEAF_TOL_MM = 0.01;
const LEAF_KEYS   = [['LeafTipDownSlopeMm', 'aTipMm'], ['LeafTopOverDatumMm', 'hTopMm'], ['LeafBottomOverDatumMm', 'hBottomMm']];
const LEAF_CASES  = [
    {}, { OpenerType : 'manual' }, { VentBays : 1, OverallVentWidthMm : 475 }, { OpenerType : 'manual', VentBays : 1, OverallVentWidthMm : 380 },
    { VentBays : 3, OverallVentWidthMm : 1350 }, { VentBays : 3, OverallVentWidthMm : 1700 },
    { BayWidthsMm : [268.5, 333.3], StationWidthMm : 666.6, OverallVentWidthMm : 601.8 },
    { VentUpSlopeMm : 550 }, { VentUpSlopeMm : 1400 }, { IntoEaves : 'on' }, { HostGlassTopMm : 36.0 }
];

// Every console.warn a call makes, the real one put back afterwards
function warningsOf(fn) {
    const seen = [];
    const real = console.warn;
    console.warn = (...a) => { seen.push(a.join(' ')); };
    try { fn(); } finally { console.warn = real; }
    return seen;
}

// The bundle with every part whose Vale Id passes drop(id) taken out, nodes and assets, as a host leaves parts out
function bundleWithout(drop) {
    const bundle = freshBundle();
    for (const k of Object.keys(bundle.assets)) if (drop(k)) delete bundle.assets[k];
    bundle.record.DetailAssembly__Record__Nodes = bundle.record.DetailAssembly__Record__Nodes.filter((n) => !drop(String(n.Node__RefValeId || '')));
    return bundle;
}

function buildWithLeaf(change, params, bundleIn) {
    const bundle = bundleIn || freshBundle();
    Object.assign(rulesOf(bundle.record).SetOut__Hinges, change);
    let out = null;
    const warns = warningsOf(() => { out = build(params || {}, bundle); });
    return { out : out, warns : warns.filter((w) => /record's kerb leaf/.test(w)) };
}

test('the record\'s kerb leaf (envelope, section, ends) is the builder\'s own measure within 0.01 mm at every width, bay count, opener and option', () => {
    const H = R0.hinges;
    for (const p of LEAF_CASES) {
        const out  = build(p);
        const leaf = Na__DlRoofVent__HingeLeafInVentFrame(R0, out.record, out.assets);
        const sec  = Na__DlRoofVent__HingeLeafSectionInVentFrame(R0, out.record, out.assets);
        assert.ok(leaf && sec, JSON.stringify(p) + ': the vent has a kerb leaf');
        for (const [key, got] of LEAF_KEYS) {
            const rec = H[key.charAt(0).toLowerCase() + key.slice(1)];
            assert.ok(Math.abs(rec - leaf[got]) <= LEAF_TOL_MM, JSON.stringify(p) + ': ' + key + ' ' + rec + ' in the record, ' + leaf[got] + ' measured');
        }
        assert.deepEqual(sec.problems, [], JSON.stringify(p) + ': one section along the ridge');
        assert.equal(sec.sectionMm.length, H.leafSectionMm.length, JSON.stringify(p) + ': section points');
        sec.sectionMm.forEach((q, i) => {
            const r = H.leafSectionMm[i];
            assert.ok(Math.hypot(q[0] - r[0], q[1] - r[1]) <= LEAF_TOL_MM, JSON.stringify(p) + ': LeafSectionMm point ' + (i + 1) + ' [' + r + '] in the record, [' + q.map((c) => c.toFixed(4)) + '] measured');
        });
        H.leafAlongMm.forEach((r, i) => assert.ok(Math.abs(r - sec.alongMm[i]) <= LEAF_TOL_MM, JSON.stringify(p) + ': LeafAlongRidgeFromStationMm ' + r + ', measured ' + sec.alongMm[i]));
        assert.deepEqual(Na__DlRoofVent__HingeLeafRecordDiffs(R0, leaf, sec), [], JSON.stringify(p));
    }
});

test('the section is the leaf seen along the ridge: one outline, anticlockwise from the tip\'s underside, its ends the leaf\'s length, every leaf posed alike', () => {
    const H   = R0.hinges;
    const S   = H.leafSectionMm;
    const out = build({ VentBays : 3, OverallVentWidthMm : 1350 });
    assert.ok(S.length >= 3);
    assert.notDeepEqual(S[0], S[S.length - 1], 'the first point is not repeated');
    assert.ok(signedArea(S) > 0, 'anticlockwise with a to the right and h up');
    assert.ok(Math.abs(S[0][0] - H.leafTipDownSlopeMm) <= LEAF_TOL_MM && Math.abs(S[0][1] - H.leafBottomOverDatumMm) <= LEAF_TOL_MM, 'it starts at the tip\'s underside');
    assert.ok(S.every((q) => q[0] >= S[0][0] - 1e-9), 'nothing up the slope of the tip');
    assert.ok(S.some((q) => Math.abs(q[0] - H.leafTipDownSlopeMm) <= LEAF_TOL_MM && Math.abs(q[1] - H.leafTopOverDatumMm) <= LEAF_TOL_MM), 'the tip\'s top corner is on it');
    assert.equal(selfCrossings(S), 0, 'a simple outline');
    assert.deepEqual(H.leafAlongMm.slice(), [-H.leafLengthMm / 2, H.leafLengthMm / 2], 'centred on its station, LeafLengthMm long');
    // Every leaf of a three-bay vent shares one pose apart from X, so one section serves every station
    const leaves = nodesOf(out).filter((n) => idOf(n) === '30_2071');
    assert.equal(leaves.length, 3);
    leaves.forEach((n) => {
        assert.deepEqual([n.Node__PositionSuMm[1], n.Node__PositionSuMm[2]].concat(n.Node__RotationSuDeg, n.Node__Scale || [1, 1, 1]),
            [leaves[0].Node__PositionSuMm[1], leaves[0].Node__PositionSuMm[2]].concat(leaves[0].Node__RotationSuDeg, leaves[0].Node__Scale || [1, 1, 1]), n.Node__Uid);
    });
});

test('the builder warns at build time when the record\'s kerb leaf is stale by more than 0.01 mm, at any pitch, and only then', () => {
    const H = rulesOf(freshBundle().record).SetOut__Hinges;
    for (const theta of [10, 22.5, 45]) {
        assert.deepEqual(buildWithLeaf({}, { PitchDeg : theta }).warns, [], theta + ' degrees: the record as it stands');
    }
    for (const [key] of LEAF_KEYS) {
        const near = buildWithLeaf({ [key] : H[key] + 0.005 }, {});
        assert.deepEqual(near.warns, [], key + ' 0.005 out is within the tolerance');
        const far  = buildWithLeaf({ [key] : H[key] + 0.02 }, { PitchDeg : 12 });
        assert.equal(far.warns.length, 1, key + ' 0.02 out warns once');
        assert.match(far.warns[0], new RegExp('SetOut__Hinges\\.' + key + ' is '), far.warns[0]);
        assert.ok(far.out && far.out.record, key + ': the vent is still built');
    }
    // The section and the ends: one point 0.02 out, or one end, warns; 0.005 does not
    const bump = (i, d) => ({ LeafSectionMm : H.LeafSectionMm.map((q, k) => (k === i ? [q[0], q[1] + d] : q.slice())) });
    assert.deepEqual(buildWithLeaf(bump(12, 0.005), {}).warns, [], 'a section point 0.005 out is within the tolerance');
    const far = buildWithLeaf(bump(12, 0.02), { PitchDeg : 10 });
    assert.equal(far.warns.length, 1);
    assert.match(far.warns[0], /LeafSectionMm point 13 is /);
    const ends = buildWithLeaf({ LeafAlongRidgeFromStationMm : [H.LeafAlongRidgeFromStationMm[0], H.LeafAlongRidgeFromStationMm[1] + 0.02] }, {});
    assert.equal(ends.warns.length, 1);
    assert.match(ends.warns[0], /LeafAlongRidgeFromStationMm is /);
    // A leaf that stops being one section along the ridge warns, whatever the record says: a point in a knuckle gap pushed out
    const grown = freshBundle();
    const gv    = grown.assets['30_2071'].DetailAsset__Record__Geometry3d.Geometry__VerticesMm;
    const atGap = gv.map((v, i) => i).filter((i) => Math.abs(Number(gv[i][0]) + 18.2) < 1e-6);
    assert.ok(atGap.length > 0, 'the leaf has a knuckle gap face at X -18.2');
    const gi    = atGap.reduce((p, i) => (Number(gv[i][2]) > Number(gv[p][2]) ? i : p), atGap[0]);   // <-- the knuckle's top there, raised 2 mm off the slope
    gv[gi] = [Number(gv[gi][0]), Number(gv[gi][1]), Number(gv[gi][2]) + 2.0];
    const gw = buildWithLeaf({}, {}, grown).warns;
    assert.equal(gw.length, 1);
    assert.match(gw[0], /no longer one section along the ridge: 1 of the leaf's points lie outside/);
    // A bundle with no 47_ parts (as the Lantern asks) keeps the leaf, so it is checked there too; with no leaf there is nothing to check
    const stale = { LeafTipDownSlopeMm : H.LeafTipDownSlopeMm + 0.02 };
    assert.equal(buildWithLeaf(stale, { PitchDeg : 10 }, bundleWithout((k) => k.startsWith('47_'))).warns.length, 1);
    assert.deepEqual(buildWithLeaf(stale, { PitchDeg : 10 }, bundleWithout((k) => k.startsWith('30_2071'))).warns, []);
});

test('a missing kerb leaf key, or a flat leg whose top is not above its underside, is refused', () => {
    for (const [key] of LEAF_KEYS) {
        const doc = freshBundle().record;
        delete rulesOf(doc).SetOut__Hinges[key];
        assert.throws(() => Na__DlRoofVent__ReadSetOutRules(doc), new RegExp(key), key);
    }
    const flip = freshBundle().record;
    rulesOf(flip).SetOut__Hinges.LeafTopOverDatumMm = 36.0;
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(flip), /LeafTopOverDatumMm must be above LeafBottomOverDatumMm/);
    for (const [key, bad, why] of [['LeafSectionMm', undefined, /LeafSectionMm must list 3 or more/], ['LeafSectionMm', [[1, 2], [3, 4]], /LeafSectionMm must list 3 or more/],
        ['LeafSectionMm', [[1, 2], [3, 4], [5]], /LeafSectionMm must list 3 or more/], ['LeafAlongRidgeFromStationMm', undefined, /LeafAlongRidgeFromStationMm must be \[start, end\]/],
        ['LeafAlongRidgeFromStationMm', [30, -30], /LeafAlongRidgeFromStationMm must be \[start, end\]/]]) {
        const doc = freshBundle().record;
        if (bad === undefined) delete rulesOf(doc).SetOut__Hinges[key]; else rulesOf(doc).SetOut__Hinges[key] = bad;
        assert.throws(() => Na__DlRoofVent__ReadSetOutRules(doc), why, key + ' ' + JSON.stringify(bad));
    }
    // The builder keeps no copy of the numbers
    assert.doesNotMatch(readFileSync(BUILDER_URL, 'utf8'), /45\.947|39\.899|36\.399|82\.499|94\.855|73\.397/, 'the builder holds no leaf number');
});

test('posed rigidly with the vent (a + ds, h unchanged, ds = s0(theta) - s0(22.5)) the record\'s leaf is the leaf as built from 10 to 45 degrees', () => {
    const H   = R0.hinges;
    const doc = freshBundle().record;
    for (const theta of [10, 11, 17.5, 30, 45]) {
        const out  = build({ PitchDeg : theta });
        const leaf = Na__DlRoofVent__HingeLeafInVentFrame(Object.assign({}, R0, { canonicalPitchDeg : theta }), out.record, out.assets);
        const ds   = Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(theta, doc) - Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(R0.canonicalPitchDeg, doc);
        assert.ok(Math.abs(H.leafTipDownSlopeMm + ds - leaf.aTipMm) <= LEAF_TOL_MM, theta + ' degrees: tip ' + (H.leafTipDownSlopeMm + ds) + ' posed, ' + leaf.aTipMm + ' built');
        assert.ok(Math.abs(H.leafTopOverDatumMm - leaf.hTopMm) <= LEAF_TOL_MM, theta + ' degrees: top ' + leaf.hTopMm);
        assert.ok(Math.abs(H.leafBottomOverDatumMm - leaf.hBottomMm) <= LEAF_TOL_MM, theta + ' degrees: underside ' + leaf.hBottomMm);
        const sec = Na__DlRoofVent__HingeLeafSectionInVentFrame(Object.assign({}, R0, { canonicalPitchDeg : theta }), out.record, out.assets);
        assert.deepEqual(sec.problems, [], theta + ' degrees');
        assert.equal(sec.sectionMm.length, H.leafSectionMm.length);
        sec.sectionMm.forEach((q, i) => {
            const r = H.leafSectionMm[i];
            assert.ok(Math.hypot(r[0] + ds - q[0], r[1] - q[1]) <= LEAF_TOL_MM, theta + ' degrees: section point ' + (i + 1) + ' posed [' + (r[0] + ds) + ', ' + r[1] + '], built [' + q + ']');
        });
        H.leafAlongMm.forEach((r, i) => assert.ok(Math.abs(r - sec.alongMm[i]) <= LEAF_TOL_MM, theta + ' degrees: end ' + sec.alongMm[i]));
    }
});

// The leaf rebuilt from the record alone: LeafSectionMm swept over LeafAlongRidgeFromStationMm, put back into the leaf
// asset's own axes by the inverse of the built leaf's pose, its two ends closed by ear clipping
function earClip(P) {
    const cross = (o, a, b) => (P[a][0] - P[o][0]) * (P[b][1] - P[o][1]) - (P[a][1] - P[o][1]) * (P[b][0] - P[o][0]);
    const idx   = P.map((_, i) => i);
    const tris  = [];
    while (idx.length > 3) {
        const k = idx.findIndex((b, j) => {
            const a = idx[(j + idx.length - 1) % idx.length];
            const c = idx[(j + 1) % idx.length];
            return cross(a, b, c) > 1e-9 && !idx.some((q) => q !== a && q !== b && q !== c && cross(a, b, q) >= 0 && cross(b, c, q) >= 0 && cross(c, a, q) >= 0);
        });
        assert.ok(k >= 0, 'the section can be ear clipped');
        tris.push([idx[(k + idx.length - 1) % idx.length], idx[k], idx[(k + 1) % idx.length]]);
        idx.splice(k, 1);
    }
    tris.push(idx.slice());
    return tris;
}

function leafPrismBundle() {
    const bundle = freshBundle();
    const H      = rulesOf(bundle.record).SetOut__Hinges;
    const R      = Na__DlRoofVent__ReadSetOutRules(bundle.record);
    const n      = nodesOf(build({})).find((q) => idOf(q) === '30_2071');
    assert.deepEqual((n.Node__Scale || [1, 1, 1]).map(Number), [1, 1, 1]);
    const r   = n.Node__RotationSuDeg.map((c) => (Number(c) * Math.PI) / 180);
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(r[0]), Math.sin(r[0]), Math.cos(r[1]), Math.sin(r[1]), Math.cos(r[2]), Math.sin(r[2])];
    const M   = [[cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx], [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx], [-sy, cy * sx, cy * cx]];
    const phi = (R.canonicalPitchDeg * Math.PI) / 180;
    const O   = R.ridgeDatumPointSuMm;
    const T   = n.Node__PositionSuMm.map(Number);
    const toLocal = (x, a, h) => {
        const w = [x, -a * Math.cos(phi) - h * Math.sin(phi) + O[1] - T[1], -a * Math.sin(phi) + h * Math.cos(phi) + O[2] - T[2]];
        return [0, 1, 2].map((k) => M[0][k] * w[0] + M[1][k] * w[1] + M[2][k] * w[2]);
    };
    const S     = H.LeafSectionMm;
    const [x0, x1] = H.LeafAlongRidgeFromStationMm;
    const verts = S.map((q) => toLocal(x0, q[0], q[1])).concat(S.map((q) => toLocal(x1, q[0], q[1])));
    const idx   = [];
    S.forEach((_, i) => { const j = (i + 1) % S.length; idx.push(i, j, S.length + j, i, S.length + j, S.length + i); });
    earClip(S).forEach((tr) => { idx.push(tr[2], tr[1], tr[0]); idx.push(S.length + tr[0], S.length + tr[1], S.length + tr[2]); });
    const g = bundle.assets['30_2071'].DetailAsset__Record__Geometry3d;
    g.Geometry__VerticesMm = verts;
    g.Geometry__Faces      = [{ Face__Indices : idx }];
    return bundle;
}

function cappingOf(out) {
    return nodesOf(out).filter((n) => idOf(n) === '47_2201').map((n) => ({
        node : n,
        ring : out.assets[n.Node__RefValeId].DetailAsset__Record__Profile2d.Profile__Regions[0].Region__OuterRingMm
    }));
}

test('a leaf rebuilt from the record alone (section swept over its ends) gives the ridge capping exactly the hinge bays the real leaf does, 10 to 12 degrees', () => {
    for (const theta of [10, 10.5, 11, 11.5, 12]) {
        const real  = build({ PitchDeg : theta });
        let prism   = null;
        const warns = warningsOf(() => { prism = build({ PitchDeg : theta }, leafPrismBundle()); });
        assert.deepEqual(warns.filter((w) => /record's kerb leaf/.test(w)), [], theta + ' degrees: the rebuilt leaf passes the builder\'s own check');
        const a = cappingOf(real);
        const b = cappingOf(prism);
        assert.equal(a.some((c) => /-HNG-/.test(c.node.Node__Uid)), theta < 11.25, theta + ' degrees: hinge bays only at the low pitches');
        assert.deepEqual(b, a, theta + ' degrees: the same capping pieces, ends and cut profiles');
    }
});
