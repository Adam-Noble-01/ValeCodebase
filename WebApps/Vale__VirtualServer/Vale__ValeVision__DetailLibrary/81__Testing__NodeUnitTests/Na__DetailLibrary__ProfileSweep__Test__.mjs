// =============================================================================
// VALEVISION DETAIL LIBRARY - PROFILE SWEEP 3D ENGINE UNIT TESTS
// =============================================================================
//
// Run with: node --test 81__Testing__NodeUnitTests/Na__DetailLibrary__ProfileSweep__Test__.mjs
//
// =============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import {
    Na__DlProfileSweep__ComputeMemberBasis,
    Na__DlProfileSweep__TriangulateRingWithHoles,
    Na__DlProfileSweep__BuildGeometry3dFromSweep
} from '../02__Src__AppModules/04__MathUtils/Na__DetailLibrary__ProfileSweep__.js';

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
