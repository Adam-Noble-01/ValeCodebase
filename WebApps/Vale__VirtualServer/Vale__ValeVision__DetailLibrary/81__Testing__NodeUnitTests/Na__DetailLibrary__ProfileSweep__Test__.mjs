// =============================================================================
// VALEVISION DETAIL LIBRARY - PROFILE SWEEP 3D ENGINE UNIT TESTS
// =============================================================================
//
// Run with: node --test 81__Testing__NodeUnitTests/Na__DetailLibrary__ProfileSweep__Test__.mjs
//
// =============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    Na__DlProfileSweep__ComputeMemberBasis,
    Na__DlProfileSweep__TriangulateRingWithHoles,
    Na__DlProfileSweep__BuildGeometry3dFromSweep
} from '../02__Src__AppModules/04__MathUtils/Na__DetailLibrary__ProfileSweep__.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
const PROFILES_44_DIR = path.resolve(
    __dirname,
    '../10__ObjectLibrary__ValeStandards/06__Profiles/44_2000__RoofVentProfiles'
);

function signedVolumeMm3(geom) {
    const verts = geom.Geometry__VerticesMm;
    let vol6 = 0;
    for (const face of geom.Geometry__Faces) {
        const idx = face.Face__Indices;
        for (let i = 0; i + 2 < idx.length; i += 3) {
            const p0 = verts[idx[i]];
            const p1 = verts[idx[i + 1]];
            const p2 = verts[idx[i + 2]];
            const cx = p1[1] * p2[2] - p1[2] * p2[1];
            const cy = p1[2] * p2[0] - p1[0] * p2[2];
            const cz = p1[0] * p2[1] - p1[1] * p2[0];
            vol6 += p0[0] * cx + p0[1] * cy + p0[2] * cz;
        }
    }
    return vol6 / 6.0;
}

function buildHollowBoxProfileDoc() {
    const outer = [[-30, -40], [30, -40], [30, 20], [-30, 20]];
    const hole  = [[-20, -30], [-20, 10], [20, 10], [20, -30]];
    const tri   = Na__DlProfileSweep__TriangulateRingWithHoles(outer, [hole]);

    return {
        DetailAsset__Record__Identity : {
            Identity__ValeId : '44_2001',
            Identity__Tier   : 'profile',
            Identity__Name   : 'Hollow Extrusion Test Profile'
        },
        DetailAsset__Record__Specification : {
            Spec__DefaultFaceMat : 'MAT622__Metal__Extrusion__MillAluminium',
            Spec__DefaultEdgeMat : 'MTE103__LineColour__MediumDarkGrey__L45'
        },
        DetailAsset__Record__Profile2d : {
            Profile__SectionFrame          : 'AcrossX_OutwardY_DatumOrigin',
            Profile__Units                 : 'mm',
            Profile__OriginPointMm         : [0, 0],
            Profile__ReferenceStubLengthMm : 300,
            Profile__Regions               : [
                {
                    Region__Id          : 'REG-CORE',
                    Region__Material    : 'MAT310__Paint__ValeCard__ValeWhite',
                    Region__SlotTag     : 'ExternalCapFinish',
                    Region__OuterRingMm : outer,
                    Region__HoleRingsMm : [hole],
                    Region__VerticesMm  : tri.verticesMm,
                    Region__Triangles   : tri.triangles
                }
            ],
            Profile__PerimeterEdges : [
                { Edge__StartMm : [-30, -40], Edge__EndMm : [30, -40],  Edge__IsSmooth : false, Edge__IsSoft : false, Edge__IsDisplayed : true, Edge__ColourHex : '#333333' },
                { Edge__StartMm : [30, -40],  Edge__EndMm : [30, 20],   Edge__IsSmooth : false, Edge__IsSoft : false, Edge__IsDisplayed : true, Edge__ColourHex : '#333333' },
                { Edge__StartMm : [30, 20],   Edge__EndMm : [-30, 20],  Edge__IsSmooth : false, Edge__IsSoft : false, Edge__IsDisplayed : true, Edge__ColourHex : '#333333' },
                { Edge__StartMm : [-30, 20],  Edge__EndMm : [-30, -40], Edge__IsSmooth : false, Edge__IsSoft : false, Edge__IsDisplayed : true, Edge__ColourHex : '#333333' }
            ]
        }
    };
}

test('Vertical +Z 300mm reference stub has exact hollow volume and split cap/wall normals', () => {
    const doc  = buildHollowBoxProfileDoc();
    const geom = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc, {
        Sweep__StartSuMm : [0, 0, 0],
        Sweep__EndSuMm   : [0, 0, 300]
    });

    // Expected cross-section area = (60 * 60) - (40 * 40) = 3600 - 1600 = 2000 mm2; * 300 mm = 600,000 mm3
    const vol = signedVolumeMm3(geom);
    assert.ok(Math.abs(vol - 600000) < 5.0, `Expected +600000 mm3 outward volume, got ${vol}`);

    // Verify start/end cap normals are strictly [0, 0, -1] or [0, 0, +1] and wall normals have nz === 0 (never averaged!)
    for (const n of geom.Geometry__Normals) {
        const isCap  = Math.abs(Math.abs(n[2]) - 1.0) < 1e-5 && Math.abs(n[0]) < 1e-5 && Math.abs(n[1]) < 1e-5;
        const isWall = Math.abs(n[2]) < 1e-5 && Math.abs(Math.hypot(n[0], n[1]) - 1.0) < 1e-5;
        assert.ok(isCap || isWall, `Unexpected blended cap+wall normal: ${JSON.stringify(n)}`);
    }
});

test('22.5-deg pitched stile with compound 45-deg mitre cut planes and FlipAcrossX keeps positive outward volume', () => {
    const doc   = buildHollowBoxProfileDoc();
    const pitch = 22.5 * Math.PI / 180.0;
    const upVec = [0, -Math.sin(pitch), Math.cos(pitch)];
    const start = [-475, -520 * Math.cos(pitch), -520 * Math.sin(pitch)];
    const end   = [-475,  520 * Math.cos(pitch),  520 * Math.sin(pitch)];

    const baseSweep = {
        Sweep__StartSuMm      : start,
        Sweep__EndSuMm        : end,
        Sweep__UpSuVector     : upVec,
        Sweep__StartCutPlane  : { PointSuMm : start, NormalSuVector : [0.707107, -0.653281, -0.270598] },
        Sweep__EndCutPlane    : { PointSuMm : end,   NormalSuVector : [0.707107,  0.653281,  0.270598] },
        Sweep__SlotMaterials  : { ExternalCapFinish : 'MAT312__Paint__ValeCard__Anthracite' }
    };

    const gNormal  = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc, baseSweep);
    const gFlipped = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc, Object.assign({}, baseSweep, { Sweep__FlipAcrossX : true }));

    assert.ok(signedVolumeMm3(gNormal) > 1500000, 'Unflipped pitched mitred sweep must have positive outward volume');
    assert.ok(signedVolumeMm3(gFlipped) > 1500000, 'FlipAcrossX pitched mitred sweep must preserve positive outward volume');
    assert.equal(gNormal.Geometry__Faces[0].Face__Material, 'MAT312__Paint__ValeCard__Anthracite');

    // Near-parallel cut plane (|denom| < 0.05) must safely fall back without NaN/Infinity
    const gNearParallel = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc, {
        Sweep__StartSuMm     : [0, 0, 0],
        Sweep__EndSuMm       : [0, 0, 300],
        Sweep__StartCutPlane : { PointSuMm : [0, 0, 0], NormalSuVector : [1, 0, 0.01] }
    });
    assert.ok(gNearParallel.Geometry__VerticesMm.every((v) => v.every(Number.isFinite)));
    assert.ok(Math.abs(signedVolumeMm3(gNearParallel) - 600000) < 5.0);
});

test('Smooth moulding vertices average longitudinal wall normals and suppress longitudinal fat-line arrises', () => {
    const N = 12;
    const ring = [];
    const perim = [];
    for (let i = 0; i < N; i++) {
        const a0 = (2 * Math.PI * i) / N;
        const a1 = (2 * Math.PI * ((i + 1) % N)) / N;
        const p0 = [Math.cos(a0) * 20, Math.sin(a0) * 20];
        const p1 = [Math.cos(a1) * 20, Math.sin(a1) * 20];
        ring.push(p0);
        perim.push({
            Edge__StartMm     : p0,
            Edge__EndMm       : p1,
            Edge__IsSmooth    : true,
            Edge__IsSoft      : true,
            Edge__IsDisplayed : false
        });
    }

    const cylDoc = {
        DetailAsset__Record__Profile2d : {
            Profile__Regions : [{ Region__Id : 'CYL', Region__Material : 'MAT612__Metal__Ironmongery__Brass', Region__OuterRingMm : ring }],
            Profile__PerimeterEdges : perim
        }
    };

    const geom = Na__DlProfileSweep__BuildGeometry3dFromSweep(cylDoc, {
        Sweep__StartSuMm         : [0, 0, 0],
        Sweep__EndSuMm           : [0, 0, 200],
        Sweep__ShowStartCapEdges : true,
        Sweep__ShowEndCapEdges   : true
    });

    // Longitudinal edges should all be marked soft / non-displayed, while start & end cap rings (2 * 12 = 24) stay displayed
    const displayedEdges = geom.Geometry__Edges.filter((e) => e.Edge__IsDisplayed);
    assert.equal(displayedEdges.length, 24, 'Only start and end circular cut-ring edges should be displayed on a smooth cylinder');

    // Wall normals at radial vertices should point radially outward along normalize([x, y, 0])
    const wallVertsChecked = geom.Geometry__VerticesMm.filter((v, idx) => Math.abs(geom.Geometry__Normals[idx][2]) < 1e-5);
    assert.equal(wallVertsChecked.length, N * 4);
    geom.Geometry__VerticesMm.forEach((v, idx) => {
        const n = geom.Geometry__Normals[idx];
        if (Math.abs(n[2]) < 1e-5) {
            const radLen = Math.hypot(v[0], v[1]);
            const dotRad = (v[0] / radLen) * n[0] + (v[1] / radLen) * n[1];
            assert.ok(dotRad > 0.999, `Smooth radial normal mismatch: dot=${dotRad}`);
        }
    });
});


// -----------------------------------------------------------------------------
// Rev02 Item 3: Two-Plane Clamped 45-Deg Joiner's Mitre Tests (44_2001 / 44_2002 / 44_2003)
// -----------------------------------------------------------------------------

function loadProfileJson(folderName, fileName) {
    const fullPath = path.join(PROFILES_44_DIR, folderName, fileName);
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

// Canonical 900 mm 2-Bay Kerb Sweeps from Rev02__AmendmentContract__.json (Item 3)
const REV02_CANONICAL_KERB_SWEEPS = {
    'SWP-KERB-TOP-RAIL' : {
        Node__Uid             : 'SWP-KERB-TOP-RAIL',
        Node__RefValeId       : '44_2002',
        Sweep__StartSuMm      : [-450.0, 582.968, 241.4732],
        Sweep__EndSuMm        : [450.0, 582.968, 241.4732],
        Sweep__UpSuVector     : [0.0, -0.382683, 0.92388],
        Sweep__DatumOffsetMm  : [0.0, 0.0],
        Sweep__FlipAcrossX    : false,
        Sweep__StartCutPlane  : { PointSuMm : [-368.47, 509.9815, 211.2413], NormalSuVector : [-0.707107, -0.653282, -0.270598] },
        Sweep__StartClampPlane: { PointSuMm : [-430.45, 582.968, 241.4732],  NormalSuVector : [-1.0, 0.0, 0.0] },
        Sweep__EndCutPlane    : { PointSuMm : [368.47, 509.9815, 211.2413],  NormalSuVector : [0.707107, -0.653282, -0.270598] },
        Sweep__EndClampPlane  : { PointSuMm : [430.45, 582.968, 241.4732],   NormalSuVector : [1.0, 0.0, 0.0] }
    },
    'SWP-KERB-BOTTOM-RAIL' : {
        Node__Uid             : 'SWP-KERB-BOTTOM-RAIL',
        Node__RefValeId       : '44_2003',
        Sweep__StartSuMm      : [-450.0, 65.5954, 27.1705],
        Sweep__EndSuMm        : [450.0, 65.5954, 27.1705],
        Sweep__UpSuVector     : [0.0, -0.382683, 0.92388],
        Sweep__DatumOffsetMm  : [0.0, 0.0],
        Sweep__FlipAcrossX    : false,
        Sweep__StartCutPlane  : { PointSuMm : [-368.47, 65.5954, 27.1705], NormalSuVector : [-0.707107, 0.653282, 0.270598] },
        Sweep__StartClampPlane: { PointSuMm : [-430.45, 65.5954, 27.1705], NormalSuVector : [-1.0, 0.0, 0.0] },
        Sweep__EndCutPlane    : { PointSuMm : [368.47, 65.5954, 27.1705],  NormalSuVector : [0.707107, 0.653282, 0.270598] },
        Sweep__EndClampPlane  : { PointSuMm : [430.45, 65.5954, 27.1705],  NormalSuVector : [1.0, 0.0, 0.0] }
    },
    'SWP-KERB-STILE-LEFT' : {
        Node__Uid             : 'SWP-KERB-STILE-LEFT',
        Node__RefValeId       : '44_2001',
        Sweep__StartSuMm      : [-450.0, 582.968, 241.4732],
        Sweep__EndSuMm        : [-450.0, 0.0, 0.0],
        Sweep__UpSuVector     : [0.0, -0.382683, 0.92388],
        Sweep__DatumOffsetMm  : [0.0, 0.0],
        Sweep__FlipAcrossX    : false,
        Sweep__StartCutPlane  : { PointSuMm : [-368.5, 509.9538, 211.2298], NormalSuVector : [0.707107, 0.653282, 0.270598] },
        Sweep__StartClampPlane: { PointSuMm : [-450.0, 567.1696, 234.9294], NormalSuVector : [0.0, 0.92388, 0.382683] },
        Sweep__EndCutPlane    : { PointSuMm : [-368.5, 65.6232, 27.182],    NormalSuVector : [0.707107, -0.653282, -0.270598] },
        Sweep__EndClampPlane  : { PointSuMm : [-450.0, 8.4073, 3.4824],     NormalSuVector : [0.0, -0.92388, -0.382683] }
    },
    'SWP-KERB-STILE-RIGHT' : {
        Node__Uid             : 'SWP-KERB-STILE-RIGHT',
        Node__RefValeId       : '44_2001',
        Sweep__StartSuMm      : [450.0, 0.0, 0.0],
        Sweep__EndSuMm        : [450.0, 582.968, 241.4732],
        Sweep__UpSuVector     : [0.0, -0.382683, 0.92388],
        Sweep__DatumOffsetMm  : [0.0, 0.0],
        Sweep__FlipAcrossX    : false,
        Sweep__StartCutPlane  : { PointSuMm : [368.5, 65.6232, 27.182],     NormalSuVector : [-0.707107, -0.653282, -0.270598] },
        Sweep__StartClampPlane: { PointSuMm : [450.0, 8.4073, 3.4824],      NormalSuVector : [0.0, -0.92388, -0.382683] },
        Sweep__EndCutPlane    : { PointSuMm : [368.5, 509.9538, 211.2298],  NormalSuVector : [-0.707107, 0.653282, 0.270598] },
        Sweep__EndClampPlane  : { PointSuMm : [450.0, 567.1696, 234.9294],  NormalSuVector : [0.0, 0.92388, 0.382683] }
    }
};

function assertWatertightClosed2Manifold(geom, label) {
    const verts     = geom.Geometry__VerticesMm;
    const normals   = geom.Geometry__Normals;
    const halfEdges = new Map();
    const posKey    = (p) => `${Math.round(p[0] * 2000)},${Math.round(p[1] * 2000)},${Math.round(p[2] * 2000)}`;

    assert.equal(verts.length, normals.length, `${label}: vertex/normal count mismatch`);
    for (let i = 0; i < normals.length; i++) {
        const n = normals[i];
        assert.ok(n.every(Number.isFinite), `${label}: non-finite normal at ${i}`);
        const len = Math.hypot(n[0], n[1], n[2]);
        assert.ok(Math.abs(len - 1.0) < 1e-4, `${label}: non-unit normal len=${len} at ${i}`);
    }

    let triCount = 0;
    for (const face of geom.Geometry__Faces) {
        const idx = face.Face__Indices;
        for (let i = 0; i + 2 < idx.length; i += 3) {
            const k0 = posKey(verts[idx[i]]);
            const k1 = posKey(verts[idx[i + 1]]);
            const k2 = posKey(verts[idx[i + 2]]);
            if (k0 === k1 || k1 === k2 || k2 === k0) continue;
            triCount++;
            for (const [u, v] of [[k0, k1], [k1, k2], [k2, k0]]) {
                const dirKey = `${u}->${v}`;
                halfEdges.set(dirKey, (halfEdges.get(dirKey) || 0) + 1);
            }
        }
    }
    assert.ok(triCount > 10, `${label}: expected non-empty mesh`);

    let unpaired = 0;
    let nonManifold = 0;
    for (const [dirKey, cnt] of halfEdges.entries()) {
        if (cnt !== 1) nonManifold += cnt;
        const [u, v] = dirKey.split('->');
        if ((halfEdges.get(`${v}->${u}`) || 0) !== cnt) unpaired++;
    }
    assert.equal(nonManifold, 0, `${label}: found ${nonManifold} duplicate/non-manifold directed half-edges`);
    assert.equal(unpaired, 0, `${label}: found ${unpaired} unpaired boundary/T-junction half-edges (not watertight)`);
}

function closestVertexDistMm(geom, targetPt) {
    let best = Infinity;
    for (const v of geom.Geometry__VerticesMm) {
        const d = Math.hypot(v[0] - targetPt[0], v[1] - targetPt[1], v[2] - targetPt[2]);
        if (d < best) best = d;
    }
    return best;
}

function analyticClampedPoint(swp, sx, sy, isEndCap) {
    const origin = isEndCap ? swp.Sweep__EndSuMm : swp.Sweep__StartSuMm;
    const basis  = Na__DlProfileSweep__ComputeMemberBasis(
        swp.Sweep__StartSuMm,
        swp.Sweep__EndSuMm,
        swp.Sweep__UpSuVector,
        swp.Sweep__FlipAcrossX
    );
    const pBase = [
        origin[0] + basis.Across[0] * sx + basis.Outward[0] * sy,
        origin[1] + basis.Across[1] * sx + basis.Outward[1] * sy,
        origin[2] + basis.Across[2] * sx + basis.Outward[2] * sy
    ];
    const slidePlane = (pl) => {
        const nLen = Math.hypot(pl.NormalSuVector[0], pl.NormalSuVector[1], pl.NormalSuVector[2]);
        const un   = [pl.NormalSuVector[0] / nLen, pl.NormalSuVector[1] / nLen, pl.NormalSuVector[2] / nLen];
        const num  = (pl.PointSuMm[0] - pBase[0]) * un[0]
                   + (pl.PointSuMm[1] - pBase[1]) * un[1]
                   + (pl.PointSuMm[2] - pBase[2]) * un[2];
        const den  = basis.Along[0] * un[0] + basis.Along[1] * un[1] + basis.Along[2] * un[2];
        return num / den;
    };
    const cutPl   = isEndCap ? swp.Sweep__EndCutPlane   : swp.Sweep__StartCutPlane;
    const clampPl = isEndCap ? swp.Sweep__EndClampPlane : swp.Sweep__StartClampPlane;
    const sCut    = slidePlane(cutPl);
    const sClamp  = slidePlane(clampPl);
    const slide   = isEndCap ? Math.min(sCut, sClamp) : Math.max(sCut, sClamp);
    return [
        pBase[0] + basis.Along[0] * slide,
        pBase[1] + basis.Along[1] * slide,
        pBase[2] + basis.Along[2] * slide
    ];
}

function analyticCreaseSxAtSy(swp, sy, isEndCap) {
    const origin  = isEndCap ? swp.Sweep__EndSuMm : swp.Sweep__StartSuMm;
    const basis   = Na__DlProfileSweep__ComputeMemberBasis(
        swp.Sweep__StartSuMm,
        swp.Sweep__EndSuMm,
        swp.Sweep__UpSuVector,
        swp.Sweep__FlipAcrossX
    );
    const cutPl   = isEndCap ? swp.Sweep__EndCutPlane   : swp.Sweep__StartCutPlane;
    const clampPl = isEndCap ? swp.Sweep__EndClampPlane : swp.Sweep__StartClampPlane;

    const evalDiff = (sx) => {
        const pBase = [
            origin[0] + basis.Across[0] * sx + basis.Outward[0] * sy,
            origin[1] + basis.Across[1] * sx + basis.Outward[1] * sy,
            origin[2] + basis.Across[2] * sx + basis.Outward[2] * sy
        ];
        const slideOn = (pl) => {
            const nLen = Math.hypot(pl.NormalSuVector[0], pl.NormalSuVector[1], pl.NormalSuVector[2]);
            const un   = [pl.NormalSuVector[0] / nLen, pl.NormalSuVector[1] / nLen, pl.NormalSuVector[2] / nLen];
            const num  = (pl.PointSuMm[0] - pBase[0]) * un[0]
                       + (pl.PointSuMm[1] - pBase[1]) * un[1]
                       + (pl.PointSuMm[2] - pBase[2]) * un[2];
            const den  = basis.Along[0] * un[0] + basis.Along[1] * un[1] + basis.Along[2] * un[2];
            return num / den;
        };
        return slideOn(cutPl) - slideOn(clampPl);
    };

    const d0 = evalDiff(0.0);
    const d1 = evalDiff(1.0);
    return -d0 / (d1 - d0);
}

// Slice a closed 3D mesh by roof-parallel plane v = vTargetMm into 2D (x_sym, ds) CCW triangles
const PITCH_RAD = (22.5 * Math.PI) / 180.0;
const COS_P     = Math.cos(PITCH_RAD);
const SIN_P     = Math.sin(PITCH_RAD);

function suToXdsv(p) {
    const x  = p[0];
    const ds = 631.0 - (p[1] * COS_P + p[2] * SIN_P);
    const v  = -p[1] * SIN_P + p[2] * COS_P;
    return [x, ds, v];
}

function sliceMeshAtRoofHeightV(geom, vTargetMm) {
    const vertsXdsv = geom.Geometry__VerticesMm.map(suToXdsv);
    const segs      = [];

    for (const face of geom.Geometry__Faces) {
        const idx = face.Face__Indices;
        for (let i = 0; i + 2 < idx.length; i += 3) {
            const p0 = vertsXdsv[idx[i]];
            const p1 = vertsXdsv[idx[i + 1]];
            const p2 = vertsXdsv[idx[i + 2]];
            const d0 = p0[2] - vTargetMm;
            const d1 = p1[2] - vTargetMm;
            const d2 = p2[2] - vTargetMm;

            // Skip triangles that do not strictly straddle vTargetMm
            const minD = Math.min(d0, d1, d2);
            const maxD = Math.max(d0, d1, d2);
            if (minD >= 0 || maxD <= 0) continue;

            // Extract directed intersection segment so solid interior lies on the left in (x, ds)
            // Note: (Ex, Es_DownSlope, Ev_Outward) has det([1,0,0; 0,-cos,-sin; 0,-sin,cos]) = -cos^2 - sin^2 = -1 (left-handed!),
            // so we orient each loop to CCW (signedArea2d > 0) after chaining!
            const pts = [p0, p1, p2];
            const dsArr = [d0, d1, d2];
            const hits = [];
            for (let e = 0; e < 3; e++) {
                const f  = (e + 1) % 3;
                const da = dsArr[e];
                const db = dsArr[f];
                if ((da < 0 && db >= 0) || (da >= 0 && db < 0)) {
                    const t = da / (da - db);
                    hits.push([
                        pts[e][0] + (pts[f][0] - pts[e][0]) * t,
                        pts[e][1] + (pts[f][1] - pts[e][1]) * t,
                        da < 0 ? 'up' : 'dn'
                    ]);
                }
            }
            if (hits.length === 2) {
                const a = hits[0][2] === 'up' ? hits[0] : hits[1];
                const b = hits[0][2] === 'up' ? hits[1] : hits[0];
                if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) {
                    segs.push([[a[0], a[1]], [b[0], b[1]]]);
                }
            }
        }
    }

    if (segs.length === 0) return [];

    // Chain segments into closed 2D loops
    const key2 = (pt) => `${Math.round(pt[0] * 1000)}:${Math.round(pt[1] * 1000)}`;
    const nextByStart = new Map();
    segs.forEach((sg, idx) => {
        const k = key2(sg[0]);
        if (!nextByStart.has(k)) nextByStart.set(k, []);
        nextByStart.get(k).push(idx);
    });

    const used  = new Array(segs.length).fill(false);
    const tris2 = [];

    for (let i = 0; i < segs.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        const loop = [segs[i][0]];
        let currEnd = segs[i][1];
        let guard = segs.length + 4;
        while (guard-- > 0 && Math.hypot(currEnd[0] - loop[0][0], currEnd[1] - loop[0][1]) > 2e-3) {
            loop.push(currEnd);
            const cands = nextByStart.get(key2(currEnd)) || [];
            let picked = -1;
            for (const cIdx of cands) {
                if (!used[cIdx]) { picked = cIdx; break; }
            }
            if (picked < 0) break;
            used[picked] = true;
            currEnd = segs[picked][1];
        }
        if (loop.length >= 3) {
            const triData = Na__DlProfileSweep__TriangulateRingWithHoles(loop, []);
            for (let t = 0; t + 2 < triData.triangles.length; t += 3) {
                tris2.push([
                    triData.verticesMm[triData.triangles[t]],
                    triData.verticesMm[triData.triangles[t + 1]],
                    triData.verticesMm[triData.triangles[t + 2]]
                ]);
            }
        }
    }
    return tris2;
}

// Exact Sutherland-Hodgman 2D intersection area between two CCW 2D triangles
function convexTriIntersectionArea2d(triA, triB) {
    let poly = triA.slice();
    for (let e = 0; e < 3; e++) {
        const c0 = triB[e];
        const c1 = triB[(e + 1) % 3];
        const ex = c1[0] - c0[0];
        const ey = c1[1] - c0[1];
        const inside = (p) => ex * (p[1] - c0[1]) - ey * (p[0] - c0[0]);

        const next = [];
        for (let i = 0; i < poly.length; i++) {
            const cur = poly[i];
            const prv = poly[(i - 1 + poly.length) % poly.length];
            const dc  = inside(cur);
            const dp  = inside(prv);
            if (dc >= -1e-9) {
                if (dp < -1e-9) {
                    const t = dp / (dp - dc);
                    next.push([prv[0] + (cur[0] - prv[0]) * t, prv[1] + (cur[1] - prv[1]) * t]);
                }
                next.push(cur);
            } else if (dp >= -1e-9) {
                const t = dp / (dp - dc);
                next.push([prv[0] + (cur[0] - prv[0]) * t, prv[1] + (cur[1] - prv[1]) * t]);
            }
        }
        poly = next;
        if (poly.length < 3) return 0.0;
    }
    let area2 = 0.0;
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        area2 += a[0] * b[1] - b[0] * a[1];
    }
    return Math.max(0.0, area2 * 0.5);
}

function sliceSetArea2d(tris) {
    let sum = 0.0;
    for (const [a, b, c] of tris) {
        sum += 0.5 * Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    }
    return sum;
}

function pairwiseSliceOverlapArea2d(trisA, trisB) {
    let overlap = 0.0;
    for (const ta of trisA) {
        for (const tb of trisB) {
            overlap += convexTriIntersectionArea2d(ta, tb);
        }
    }
    return overlap;
}

test('Rev02 Item 3: Sweep__StartClampPlane & Sweep__EndClampPlane produce exact clamped-mitre vertices (<= 1e-4 mm), watertight split-normal caps, and 0.0 mm3 pairwise kerb overlap across all v heights', () => {
    const doc44_2001 = loadProfileJson('44_2001__RoofVentProfile__Kerb__StileRail70x79',  '44_2001__RoofVentProfile__Kerb__StileRail70x79__ProfileData__.json');
    const doc44_2002 = loadProfileJson('44_2002__RoofVentProfile__Kerb__TopRail79x71',    '44_2002__RoofVentProfile__Kerb__TopRail79x71__ProfileData__.json');
    const doc44_2003 = loadProfileJson('44_2003__RoofVentProfile__Kerb__BottomRail71x71', '44_2003__RoofVentProfile__Kerb__BottomRail71x71__ProfileData__.json');

    const swpTop   = REV02_CANONICAL_KERB_SWEEPS['SWP-KERB-TOP-RAIL'];
    const swpBot   = REV02_CANONICAL_KERB_SWEEPS['SWP-KERB-BOTTOM-RAIL'];
    const swpLeft  = REV02_CANONICAL_KERB_SWEEPS['SWP-KERB-STILE-LEFT'];
    const swpRight = REV02_CANONICAL_KERB_SWEEPS['SWP-KERB-STILE-RIGHT'];

    const gTop   = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc44_2002, swpTop);
    const gBot   = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc44_2003, swpBot);
    const gLeft  = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc44_2001, swpLeft);
    const gRight = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc44_2001, swpRight);

    // 1. Watertight closed 2-manifold & positive volume verification (< unclamped volume)
    for (const [label, geom, doc, swp] of [
        ['SWP-KERB-TOP-RAIL (44_2002)',    gTop,   doc44_2002, swpTop],
        ['SWP-KERB-BOTTOM-RAIL (44_2003)', gBot,   doc44_2003, swpBot],
        ['SWP-KERB-STILE-LEFT (44_2001)',  gLeft,  doc44_2001, swpLeft],
        ['SWP-KERB-STILE-RIGHT (44_2001)', gRight, doc44_2001, swpRight]
    ]) {
        assertWatertightClosed2Manifold(geom, label);
        const clampedVol = signedVolumeMm3(geom);
        const unclamped  = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc, Object.assign({}, swp, {
            Sweep__StartClampPlane : null,
            Sweep__EndClampPlane   : null
        }));
        const unclampedVol = signedVolumeMm3(unclamped);
        assert.ok(clampedVol > 1000000, `${label}: expected positive outward volume > 1e6 mm3, got ${clampedVol}`);
        assert.ok(clampedVol < unclampedVol - 1000, `${label}: clamped volume (${clampedVol}) must be smaller than unclamped mitre (${unclampedVol})`);
    }

    // 2. Verify distinct split cap normals (both 45-deg mitre normal AND square clamp shoulder normal present unblended)
    const hasNormalNear = (geom, targetN) => geom.Geometry__Normals.some(
        (n) => Math.hypot(n[0] - targetN[0], n[1] - targetN[1], n[2] - targetN[2]) < 1e-4
    );
    assert.ok(hasNormalNear(gTop, [-1.0, 0.0, 0.0]), '44_2002 StartCap must carry exact [-1, 0, 0] clamp shoulder normal');
    assert.ok(hasNormalNear(gTop, [1.0, 0.0, 0.0]),  '44_2002 EndCap must carry exact [+1, 0, 0] clamp shoulder normal');
    assert.ok(hasNormalNear(gTop, [-0.707107, -0.653282, -0.270598]), '44_2002 StartCap must carry exact 45-deg mitre normal');
    assert.ok(hasNormalNear(gTop, [0.707107, -0.653282, -0.270598]),  '44_2002 EndCap must carry exact 45-deg mitre normal');

    assert.ok(hasNormalNear(gLeft, [0.0, 0.92388, 0.382683]),  '44_2001 Left StartCap must carry exact up-slope clamp shoulder normal');
    assert.ok(hasNormalNear(gLeft, [0.0, -0.92388, -0.382683]), '44_2001 Left EndCap must carry exact down-slope clamp shoulder normal');
    assert.ok(hasNormalNear(gLeft, [0.707107, 0.653282, 0.270598]),  '44_2001 Left StartCap must carry exact 45-deg mitre normal');
    assert.ok(hasNormalNear(gLeft, [0.707107, -0.653282, -0.270598]), '44_2001 Left EndCap must carry exact 45-deg mitre normal');

    // 3. Exact clamped-mitre & crease-intersection vertex coordinates (<= 1e-4 mm against contract analytic planes)
    // 44_2002 Top Rail: inner mitre corner (-79, 26), soffit crease, top crease, clamped outer corners (0, -45) & (0, 22)
    for (const isEnd of [false, true]) {
        const crSoffitTop = analyticCreaseSxAtSy(swpTop, -45.0, isEnd);
        const crDeckTop   = analyticCreaseSxAtSy(swpTop, 22.0,  isEnd);
        assert.ok(Math.abs(crSoffitTop - (-17.02)) < 5e-3, `44_2002 crease sx expected ~-17.02, got ${crSoffitTop}`);
        for (const [sx, sy, desc] of [
            [-79.0,       26.0,  'inner opening upstand mitre corner'],
            [-51.954,     -45.0, 'soffit chamfer mitre arris'],
            [crSoffitTop, -45.0, 'soffit mitre-to-clamp crease intersection'],
            [crDeckTop,   22.0,  'top deck mitre-to-clamp crease intersection'],
            [0.0,         -45.0, 'outer clamped back-soffit shoulder corner'],
            [0.0,         22.0,  'outer clamped back-top shoulder corner']
        ]) {
            const expected = analyticClampedPoint(swpTop, sx, sy, isEnd);
            const errMm    = closestVertexDistMm(gTop, expected);
            assert.ok(errMm <= 1e-4, `44_2002 (${isEnd ? 'End' : 'Start'} ${desc}): vertex error ${errMm} mm > 1e-4 mm`);
        }
    }
    assert.ok(gTop.Geometry__VerticesMm.every((v) => Math.abs(v[0]) <= 430.45 + 1e-4), '44_2002 must never protrude past |X| = 430.45 mm');

    // 44_2003 Bottom Rail: inner mitre corner (0, 26), soffit crease, rebate crease, clamped outer corners (-71, -45) & (-71, 0)
    for (const isEnd of [false, true]) {
        const crSoffitBot = analyticCreaseSxAtSy(swpBot, -45.0, isEnd);
        const crRebateBot = analyticCreaseSxAtSy(swpBot, 0.0,   isEnd);
        assert.ok(Math.abs(crSoffitBot - (-61.98)) < 5e-3, `44_2003 crease sx expected ~-61.98, got ${crSoffitBot}`);
        for (const [sx, sy, desc] of [
            [0.0,         26.0,  'inner opening mitre corner'],
            [-27.046,     -45.0, 'soffit chamfer mitre arris'],
            [crSoffitBot, -45.0, 'soffit mitre-to-clamp crease intersection'],
            [crRebateBot, 0.0,   'front rebate mitre-to-clamp crease intersection'],
            [-71.0,       -45.0, 'outer clamped front-soffit shoulder corner'],
            [-71.0,       0.0,   'outer clamped front-datum shoulder corner']
        ]) {
            const expected = analyticClampedPoint(swpBot, sx, sy, isEnd);
            const errMm    = closestVertexDistMm(gBot, expected);
            assert.ok(errMm <= 1e-4, `44_2003 (${isEnd ? 'End' : 'Start'} ${desc}): vertex error ${errMm} mm > 1e-4 mm`);
        }
    }
    assert.ok(gBot.Geometry__VerticesMm.every((v) => Math.abs(v[0]) <= 430.45 + 1e-4), '44_2003 must never protrude past |X| = 430.45 mm');

    // 44_2001 Left & Right Stiles: inner mitre corner (81.5, 26), soffit chamfer (54.454, -45), exact crease intersections, and clamped outer corners
    for (const [label, gStile, swpStile] of [['Left', gLeft, swpLeft], ['Right', gRight, swpRight]]) {
        for (const isEnd of [false, true]) {
            const crCheek  = analyticCreaseSxAtSy(swpStile, 34.0,  isEnd);
            const crSoffit = analyticCreaseSxAtSy(swpStile, -45.0, isEnd);
            assert.ok(Math.abs(crCheek - 19.57) < 5e-3, `44_2001 ${label} crease sx expected ~19.57, got ${crCheek}`);
            for (const [sx, sy, desc] of [
                [81.5,     26.0,  'inner opening mitre corner'],
                [54.454,   -45.0, 'soffit chamfer mitre arris'],
                [crCheek,  34.0,  'cheek top mitre-to-clamp crease intersection'],
                [crSoffit, -45.0, 'soffit mitre-to-clamp crease intersection'],
                [19.5,     5.0,   'clamped weatherstep re-entrant corner'],
                [19.5,     -45.0, 'clamped outer soffit corner'],
                [11.5,     34.0,  'clamped outer cheek top corner'],
                [11.5,     5.0,   'clamped outer cheek step corner']
            ]) {
                const expected = analyticClampedPoint(swpStile, sx, sy, isEnd);
                const errMm    = closestVertexDistMm(gStile, expected);
                assert.ok(errMm <= 1e-4, `44_2001 ${label} (${isEnd ? 'End' : 'Start'} ${desc}): vertex error ${errMm} mm > 1e-4 mm`);
            }
        }
        for (const v of gStile.Geometry__VerticesMm) {
            const [, ds] = suToXdsv(v);
            assert.ok(ds >= 17.10 - 1e-3 && ds <= 621.90 + 1e-3, `44_2001 ${label}: ds=${ds} outside clamped [17.10..621.90] range`);
        }
    }

    // 4. Exact 0.0 mm3 pairwise 3D overlap between clamped-mitred 44_2001 stiles & 44_2002 / 44_2003 rails across all v heights [-45..+34 mm]
    const dvMm = 0.5;
    let totalOverlapVolMm3 = 0.0;
    let checkedNonEmptySlices = 0;

    for (let v = -44.75; v <= 33.75; v += dvMm) {
        const sTop   = sliceMeshAtRoofHeightV(gTop,   v);
        const sBot   = sliceMeshAtRoofHeightV(gBot,   v);
        const sLeft  = sliceMeshAtRoofHeightV(gLeft,  v);
        const sRight = sliceMeshAtRoofHeightV(gRight, v);

        if (v >= -44.5 && v <= 21.5) {
            assert.ok(sliceSetArea2d(sTop)   > 500, `Expected non-empty 44_2002 slice at v=${v}`);
            assert.ok(sliceSetArea2d(sLeft)  > 500, `Expected non-empty 44_2001 Left slice at v=${v}`);
            assert.ok(sliceSetArea2d(sRight) > 500, `Expected non-empty 44_2001 Right slice at v=${v}`);
            checkedNonEmptySlices++;
        }

        const ovLT = pairwiseSliceOverlapArea2d(sLeft,  sTop);
        const ovLB = pairwiseSliceOverlapArea2d(sLeft,  sBot);
        const ovRT = pairwiseSliceOverlapArea2d(sRight, sTop);
        const ovRB = pairwiseSliceOverlapArea2d(sRight, sBot);
        const sliceOv = ovLT + ovLB + ovRT + ovRB;

        assert.ok(sliceOv <= 1e-6, `Non-zero 2D overlap ${sliceOv} mm2 at roof height v=${v} mm (LT=${ovLT}, LB=${ovLB}, RT=${ovRT}, RB=${ovRB})`);
        totalOverlapVolMm3 += sliceOv * dvMm;
    }

    assert.ok(checkedNonEmptySlices >= 120, `Expected >= 120 active v-slices, checked ${checkedNonEmptySlices}`);
    assert.equal(totalOverlapVolMm3, 0.0, `Expected 0.0 mm3 3D kerb overlap, got ${totalOverlapVolMm3}`);
});

test('Clamp planes across hollow box profiles, FlipAcrossX, and standalone clamp-without-mitre remain watertight manifold with zero flat-wall longitudinal seam artifacts', () => {
    const doc = buildHollowBoxProfileDoc();

    // Crease crosses straight through the hollow cavity [-20..+20] at x = 0 on both Start and End, with FlipAcrossX tested too
    for (const flip of [false, true]) {
        const gHollowClamped = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc, {
            Sweep__StartSuMm       : [0, 0, 0],
            Sweep__EndSuMm         : [0, 0, 300],
            Sweep__FlipAcrossX     : flip,
            Sweep__StartCutPlane   : { PointSuMm : [0, 0, 20],  NormalSuVector : [-0.707107, 0, -0.707107] },
            Sweep__StartClampPlane : { PointSuMm : [0, 0, 20],  NormalSuVector : [0, 0, -1] },
            Sweep__EndCutPlane     : { PointSuMm : [0, 0, 280], NormalSuVector : [0.707107, 0, 0.707107] },
            Sweep__EndClampPlane   : { PointSuMm : [0, 0, 280], NormalSuVector : [0, 0, 1] }
        });

        assertWatertightClosed2Manifold(gHollowClamped, `HollowBox clamped (flip=${flip})`);
        assert.ok(signedVolumeMm3(gHollowClamped) > 400000, `HollowBox clamped (flip=${flip}) must keep positive outward volume`);

        // Verify no spurious displayed longitudinal edge was emitted along the flat outer/inner walls at x = 0
        const spuriousMidWallLongEdges = gHollowClamped.Geometry__Edges.filter((e) => {
            if (!e.Edge__IsDisplayed) return false;
            const dz = Math.abs(e.Edge__EndMm[2] - e.Edge__StartMm[2]);
            const midWallX = Math.abs(e.Edge__StartMm[0]) < 1e-2 && Math.abs(e.Edge__EndMm[0]) < 1e-2;
            return dz > 100.0 && midWallX;
        });
        assert.equal(spuriousMidWallLongEdges.length, 0, 'Crease subdivision on a flat wall must not emit a longitudinal fat-line seam');
    }

    // Clamp plane without primary CutPlane (clamps against implicit square end face at z = 0 / z = 300)
    const gClampOnly = Na__DlProfileSweep__BuildGeometry3dFromSweep(doc, {
        Sweep__StartSuMm       : [0, 0, 0],
        Sweep__EndSuMm         : [0, 0, 300],
        Sweep__StartClampPlane : { PointSuMm : [0, 0, 10], NormalSuVector : [-0.707107, 0, -0.707107] }
    });
    assertWatertightClosed2Manifold(gClampOnly, 'ClampOnly without StartCutPlane');
    assert.ok(signedVolumeMm3(gClampOnly) > 450000 && signedVolumeMm3(gClampOnly) < 600000);
});
