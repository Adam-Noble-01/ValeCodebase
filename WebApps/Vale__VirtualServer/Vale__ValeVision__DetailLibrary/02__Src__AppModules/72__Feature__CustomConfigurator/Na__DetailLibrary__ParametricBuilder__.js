// =============================================================================
// VALEVISION DETAIL LIBRARY - PARAMETRIC GLAZE BAR, SIZING & FINISH ENGINE
// =============================================================================
//
// FILE       : Na__DetailLibrary__ParametricBuilder__.js
// NAMESPACE  : Na__DlParametric
// MODULE     : Feature - CustomConfigurator (Modular 9-Slice Parametric Engine)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Derive a non-destructive custom 3D Detail Bundle from an
//              Approved SSOT Casement Window Assembly (21_1001 Side-Hung and
//              21_1002 Top-Hung) by composing modular un-notched frame rails,
//              6mm structural glazebar spines (20_1017 & 20_1010), and 9-sliced
//              45-degree mitred per-pane exterior ovolos (20_1018), interior
//              beads (20_1006), 20mm DGUs (20_1007), and seals (20_1008)
// CREATED    : 01-Dec-2026
//
// DESCRIPTION:
// - Never mutates the canonical SSOT bundle in memory or on disk.
// - At default SSOT parameters (VerticalBars = 2, HorizontalBars = 0,
//   OverallWidthMm = 971, OverallHeightMm = 1055, Vale White, Bronze), returns
//   the exact untouched SketchUp 2027 modular export (0.00 mm modification).
// - Uses 9-slice CAD vertex stretching so 45-degree corner mitres, 10mm ovolo
//   profiles, 5mm warm-edge DGU spacers, and 100mm double-let hinge pockets
//   stay 100% distortion-free across every glaze bar count and window size,
//   with coplanar spine/rail seams suppressed cleanly.
//
// =============================================================================


import {
    Na__DlRainwater__IsRainwaterAssembly,
    Na__DlRainwater__IsRainwaterParams,
    Na__DlRainwater__NormaliseParams,
    Na__DlRainwater__SummarizeParams,
    Na__DlRainwater__ApplyToBundle
} from './Na__DetailLibrary__RainwaterBuilder__.js';
import {
    Na__DlRoofVent__IsRoofVentAssembly,
    Na__DlRoofVent__IsRoofVentParams,
    Na__DlRoofVent__DefaultParams,
    Na__DlRoofVent__NormaliseParams,
    Na__DlRoofVent__SummarizeParams,
    Na__DlRoofVent__ApplyToBundle
} from './Na__DetailLibrary__RoofVentBuilder__.js';


// -----------------------------------------------------------------------------
// REGION | Material & Label Lookups
// -----------------------------------------------------------------------------

    const Na__DlParametric__JOINERY_ASSET_IDS = new Set([
        '20_1001',
        '20_1002',
        '20_1003',
        '20_1004',
        '20_1005',
        '20_1006',
        '20_1009',
        '20_1010',
        '20_1011',
        '20_1012',
        '20_1014',
        '20_1015',
        '20_1016',
        '20_1017',
        '20_1018'
    ]);

    const Na__DlParametric__HINGE_ASSET_IDS = new Set([
        '30_1001',
        '30_1002',
        '30_1005',
        '30_1006',
        '30_1007',
        '30_1008',
        '30_1009',
        '30_1010',
        '30_1011',
        '30_1012',
        '30_1051',
        '30_1052',
        '30_1053',
        '30_1054'
    ]);

    const Na__DlParametric__STAYS_FASTENERS_ASSET_IDS = new Set([
        '30_1003',
        '30_1004',
        '30_1013',
        '30_1014',
        '30_1015',
        '30_1016',
        '30_1017',
        '30_1018',
        '30_1061',
        '30_1062',
        '30_1063',
        '30_1064',
        '30_1065',
        '30_1066',
        '30_1067',
        '30_1068',
        '30_1069',
        '30_1070',
        '30_1071',
        '30_1072',
        '30_1073',
        '30_1074',
        '30_1075',
        '30_1076'
    ]);

    const Na__DlParametric__FINISH_LABELS = {
        'MAT310__Paint__ValeCard__ValeWhite'       : 'Vale White',
        'MAT311__Paint__ValeCard__Lichen'          : 'Vale Lichen',
        'MAT312__Paint__ValeCard__Anthracite'      : 'Vale Anthracite',
        'MAT301__Paint__FarrowAndBall__Ammonite'   : 'F&B Ammonite',
        'MAT303__Paint__FarrowAndBall__Mizzle'     : 'F&B Mizzle',
        'MAT304__Paint__FarrowAndBall__DownPipe'   : 'F&B Down Pipe',
        'MAT542__Timber__Accoya'                   : 'Natural Accoya',
        'MAT541__Timber__Sapele'                   : 'Stained Sapele',
        'MAT613__Metal__Ironmongery__Bronze'       : 'Aged Bronze',
        'MAT612__Metal__Ironmongery__Brass'        : 'Unlacquered Brass',
        'MAT614__Metal__Ironmongery__SatinNickel'  : 'Satin Nickel',
        'MAT615__Metal__Ironmongery__Chrome'       : 'Polished Chrome',
        'MAT616__Metal__Ironmongery__BrushedSteel' : 'Brushed Steel',
        'MAT617__Metal__Ironmongery__SatinChrome'  : 'Satin Chrome',
        'match_hinges'                             : 'Match Hinges',
        'suite_default'                            : 'Suite Default'
    };

    // Baseline CAD constants from Vale__DetailLibrary__FirstTestAsset__.skp (mm)
    const Na__DlParametric__BASE = Object.freeze({
        stageCentreX  : 1015.0,
        stageWidth    : 1259.0,                                                 // <-- Head, cill, board, wall: 971 + 2 x 44 uprights + 2 x 100mm overshoot (Adam, 02-Dec-2026)
        stageOvershoot: 100.0,                                                  // <-- Fixed run past each frame upright at every window size
        openWidth     : 971.0,                                                  // <-- X = 529.5 .. 1500.5 between 44mm uprights
        openHeight    : 1055.0,                                                 // <-- Z = 530.0 .. 1585.0 between cill and headbeam
        cillTopZ      : 530.0,
        sashBottomZ   : 518.93,
        botRebateZ    : 576.93,                                                 // <-- 518.93 + 58.0mm Bottom Rail body
        stileBodyW    : 52.0,                                                   // <-- 52.0mm Stile body + 10.0mm Ovolo = 62.0mm
        headRebateOff : 85.0,                                                   // <-- Headbeam underside (1585.0) - 85.0 = 1500.0mm top rebate
        baseRailSpan  : 861.0,                                                  // <-- 1445.5 - 584.5 between stile bodies
        baseRebateH   : 923.07,                                                 // <-- 1500.0 - 576.93 between rail bodies
        basePaneW     : 263.0,                                                  // <-- Baseline 1-pane clear glass sightline width
        basePaneH     : 903.07,                                                 // <-- Baseline 1-pane clear glass sightline height
        baseOvoloW    : 10.0,
        spineW        : 6.0,
        baseStileH    : 1063.24
    });

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Schema Inspection & Parameter Normalisation
// -----------------------------------------------------------------------------

    // FUNCTION | Check Whether an Assembly Supports Custom Configurator Mode
    // ------------------------------------------------------------
    function Na__DlParametric__HasConfigurator(assemblyDoc) {
        const cfg = assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator;
        return Boolean(cfg && cfg.Configurator__Enabled === true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Extract Default Parameter Map From Assembly Configurator Schema
    // ------------------------------------------------------------
    function Na__DlParametric__DefaultParams(assemblyDoc) {
        if (Na__DlRoofVent__IsRoofVentAssembly(assemblyDoc)) {
            return Na__DlRoofVent__DefaultParams(assemblyDoc);
        }
        const out  = {};
        const cfg  = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator) || {};
        const defs = cfg.Configurator__Parameters || [];
        for (let i = 0; i < defs.length; i++) {
            const p = defs[i];
            if (p && p.Param__Key) {
                out[p.Param__Key] = p.Param__Default;
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | Clamp and Normalise User Parameters Against Schema Bounds
    // ------------------------------------------------------------
    function Na__DlParametric__NormaliseParams(assemblyDoc, rawParams, patchHints) {
        if (Na__DlRoofVent__IsRoofVentAssembly(assemblyDoc)) {
            return Na__DlRoofVent__NormaliseParams(assemblyDoc, rawParams, patchHints);
        }
        if (Na__DlRainwater__IsRainwaterAssembly(assemblyDoc)) {
            return Na__DlRainwater__NormaliseParams(assemblyDoc, rawParams);
        }
        const defaults = Na__DlParametric__DefaultParams(assemblyDoc);
        const merged   = Object.assign({}, defaults, rawParams || {});
        const cfg      = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator) || {};
        const defs     = cfg.Configurator__Parameters || [];

        for (let i = 0; i < defs.length; i++) {
            const d   = defs[i];
            const key = d.Param__Key;
            if (!key) continue;

            if (d.Param__Kind === 'integer' || d.Param__Kind === 'select_number') {
                let num = Number(merged[key]);
                if (!Number.isFinite(num)) num = Number(d.Param__Default) || 0;
                if (Number.isFinite(d.Param__Min)) num = Math.max(d.Param__Min, num);
                if (Number.isFinite(d.Param__Max)) num = Math.min(d.Param__Max, num);
                merged[key] = Math.round(num);
            } else if (d.Param__Kind === 'select' && Array.isArray(d.Param__Options) && d.Param__Options.length > 0) {
                const valid = d.Param__Options.some((o) => String(o.Value) === String(merged[key]));
                if (!valid) merged[key] = d.Param__Default;
            }
        }
        // Guarantee Stays & Fasteners keys always normalise cleanly even on pre-v0.5.0 saved demos
        delete merged.GlazeBarWidthMm;                                          // <-- 26mm Standard Vale Ovolo is the sole approved standard
        if (merged.ShowStays !== 'off') merged.ShowStays = 'on';
        if (!['peg_10in', 'peg_12in', 'sliding_10in', 'sliding_12in'].includes(String(merged.StayStyle))) {
            merged.StayStyle = 'peg_10in';
        }
        if (merged.ShowFasteners !== 'off') merged.ShowFasteners = 'on';
        if (!['spoon', 'night_vent'].includes(String(merged.FastenerStyle))) {
            merged.FastenerStyle = 'spoon';
        }
        if (!merged.StaysFinishMat) {
            merged.StaysFinishMat = 'suite_default';
        }
        return merged;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Concise Human Summary of a Custom Parameter Set
    // ------------------------------------------------------------
    function Na__DlParametric__SummarizeParams(rawParams) {
        if (Na__DlRoofVent__IsRoofVentParams(rawParams)) {
            return Na__DlRoofVent__SummarizeParams(rawParams);
        }
        if (Na__DlRainwater__IsRainwaterParams(rawParams)) {
            return Na__DlRainwater__SummarizeParams(rawParams);
        }
        const p      = rawParams || {};
        const vBars  = Number.isFinite(Number(p.VerticalBars)) ? Math.max(0, Number(p.VerticalBars)) : 2;
        const hBars  = Math.max(0, Number(p.HorizontalBars) || 0);
        const pat    = String(p.GlazeBarPattern || 'grid');
        const winW   = Number(p.OverallWidthMm) || 971;
        const winH   = Number(p.OverallHeightMm) || 1055;
        const finish = Na__DlParametric__FINISH_LABELS[p.FrameFinishMat] || 'Vale White';

        let barTxt = 'Single Clear Pane';
        if (vBars > 0 || hBars > 0) {
            const panes = (vBars + 1) * (hBars + 1);
            const patLabel = pat === 'marginal'
                ? 'Marginal'
                : (pat === 'transom' ? 'Transom' : (hBars === 0 ? 'Light' : 'Georgian'));
            barTxt = panes + '-' + patLabel + ' (' + vBars + 'V x ' + hBars + 'H, 26mm)';
        }

        const hwParts = [];
        if (p.ShowStays !== 'off') {
            hwParts.push(String(p.StayStyle || 'peg_10in').startsWith('sliding') ? 'Sliding Stay' : 'Peg Stay');
        }
        if (p.ShowFasteners !== 'off') {
            hwParts.push(p.FastenerStyle === 'night_vent' ? 'Night-Vent' : 'Spoon Fastener');
        }
        const hwFinishKey = (p.StaysFinishMat && p.StaysFinishMat !== 'suite_default')
            ? (p.StaysFinishMat === 'match_hinges' ? p.HardwareFinishMat : p.StaysFinishMat)
            : p.HardwareFinishMat;
        const hwFinishLbl = (hwFinishKey && hwFinishKey !== 'MAT613__Metal__Ironmongery__Bronze')
            ? (' · ' + (Na__DlParametric__FINISH_LABELS[hwFinishKey] || ''))
            : '';
        const hwTxt = hwParts.length ? (' · ' + hwParts.join(' + ') + hwFinishLbl) : (' · No Stays/Fastener' + hwFinishLbl);

        return barTxt + ' · ' + winW + 'x' + winH + ' mm · ' + finish + hwTxt;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Glaze Bar Division & 9-Slice Geometry Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Solve Bar Sightline Left/Bottom Edges Along One Axis
    // ------------------------------------------------------------
    function Na__DlParametric__SolveBarSightEdges(startMm, clearSpanMm, count, barW, pattern, marginalMm, isVerticalAxis) {
        const n = Math.max(0, Math.floor(count || 0));
        if (n <= 0 || clearSpanMm <= 80) return [];

        if (pattern === 'grid') {
            const paneSpan = Math.max(30.0, (clearSpanMm - n * barW) / (n + 1));
            const edges    = [];
            for (let i = 1; i <= n; i++) {
                edges.push(startMm + i * paneSpan + (i - 1) * barW);
            }
            return edges;
        }

        const endMm = startMm + clearSpanMm;

        if (pattern === 'marginal') {
            const margin = Math.min(Math.max(65, Number(marginalMm) || 110), Math.floor(clearSpanMm * 0.32));
            if (n === 1) return [startMm + (clearSpanMm - barW) * 0.5];
            const centres    = [startMm + margin, endMm - margin];
            const innerCount = n - 2;
            const innerSpan  = (endMm - margin) - (startMm + margin);
            for (let i = 1; i <= innerCount; i++) {
                centres.push((startMm + margin) + innerSpan * (i / (innerCount + 1)));
            }
            return centres.sort((a, b) => a - b).map((c) => c - barW * 0.5);
        }

        if (pattern === 'transom' && !isVerticalAxis) {
            const transomZ = startMm + clearSpanMm * 0.70;
            if (n === 1) return [transomZ - barW * 0.5];
            const centres   = [transomZ];
            const lowerBars = n - 1;
            const lowerSpan = transomZ - startMm;
            for (let i = 1; i <= lowerBars; i++) {
                centres.push(startMm + lowerSpan * (i / (lowerBars + 1)));
            }
            return centres.sort((a, b) => a - b).map((c) => c - barW * 0.5);
        }

        const fallback = [];
        for (let i = 1; i <= n; i++) {
            fallback.push(startMm + clearSpanMm * (i / (n + 1)) - barW * 0.5);
        }
        return fallback;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | 9-Slice Stretch a 1-Pane Asset (Preserving 45-Deg Mitres & Spacers)
    // ------------------------------------------------------------
    function Na__DlParametric__BuildStretchedPaneAsset(baseAssetDoc, paneW, paneH, ovoloScale) {
        if (!baseAssetDoc) return null;
        const B    = Na__DlParametric__BASE;
        const W0   = B.basePaneW;
        const H0   = B.basePaneH;
        const midX = W0 * 0.5;
        const midZ = H0 * 0.5;
        const k    = Number.isFinite(ovoloScale) && ovoloScale > 0 ? ovoloScale : 1.0;

        const mapX = (vx) => (vx <= midX ? (vx * k) : (paneW + (vx - W0) * k));
        const mapZ = (vz) => (vz <= midZ ? (vz * k) : (paneH + (vz - H0) * k));

        const cloned = JSON.parse(JSON.stringify(baseAssetDoc));
        const geom   = cloned.DetailAsset__Record__Geometry3d;
        if (!geom) return cloned;

        const verts = geom.Geometry__VerticesMm || [];
        for (let i = 0; i < verts.length; i++) {
            const v = verts[i];
            v[0] = Number(mapX(v[0]).toFixed(3));
            v[2] = Number(mapZ(v[2]).toFixed(3));
        }

        const edges = geom.Geometry__Edges || [];
        for (let e = 0; e < edges.length; e++) {
            const ed = edges[e];
            if (!ed) continue;
            if (ed.Edge__StartMm) {
                ed.Edge__StartMm[0] = Number(mapX(ed.Edge__StartMm[0]).toFixed(3));
                ed.Edge__StartMm[2] = Number(mapZ(ed.Edge__StartMm[2]).toFixed(3));
            }
            if (ed.Edge__EndMm) {
                ed.Edge__EndMm[0] = Number(mapX(ed.Edge__EndMm[0]).toFixed(3));
                ed.Edge__EndMm[2] = Number(mapZ(ed.Edge__EndMm[2]).toFixed(3));
            }
        }
        return cloned;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | 9-Slice Stretch Perimeter Frame Asset Along X and/or Z (Preserving Pockets & Mitres)
    // ------------------------------------------------------------
    function Na__DlParametric__StretchLinearAsset(baseAssetDoc, splitX, deltaX, splitZ, deltaZ) {
        if (!baseAssetDoc || (Math.abs(deltaX) < 0.005 && Math.abs(deltaZ) < 0.005)) {
            return baseAssetDoc;
        }
        const cloned = JSON.parse(JSON.stringify(baseAssetDoc));
        const geom   = cloned.DetailAsset__Record__Geometry3d;
        if (!geom) return cloned;

        const adj = (pt) => {
            if (Math.abs(deltaX) >= 0.005 && pt[0] > splitX) pt[0] = Number((pt[0] + deltaX).toFixed(3));
            if (Math.abs(deltaZ) >= 0.005 && pt[2] > splitZ) pt[2] = Number((pt[2] + deltaZ).toFixed(3));
        };

        const verts = geom.Geometry__VerticesMm || [];
        for (let i = 0; i < verts.length; i++) adj(verts[i]);

        const edges = geom.Geometry__Edges || [];
        for (let e = 0; e < edges.length; e++) {
            if (edges[e] && edges[e].Edge__StartMm) adj(edges[e].Edge__StartMm);
            if (edges[e] && edges[e].Edge__EndMm) adj(edges[e].Edge__EndMm);
        }
        return cloned;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Clean 6mm Structural Glazebar Spine Asset With Hidden Join Ends & Crossings
    // ------------------------------------------------------------
    function Na__DlParametric__BuildCleanSpineAsset(lengthMm, isVertical, crossGapsMm, matCode) {
        const S   = Na__DlParametric__BASE.spineW;                              // <-- 6.0mm structural spine
        const y0  = 9.0;
        const y1  = 65.0;
        const dx  = isVertical ? S : lengthMm;
        const dz  = isVertical ? lengthMm : S;
        const mat = matCode || 'MAT310__Paint__ValeCard__ValeWhite';

        // 24-vertex normal-split box [0..dx, y0..y1, 0..dz], omitting hidden butt end-cap faces so zero Z-fight
        const quads = [
            // Front (y = y0, normal [0, -1, 0])
            { pts: [[0, y0, 0], [dx, y0, 0], [dx, y0, dz], [0, y0, dz]], nrm: [0, -1, 0] },
            // Back (y = y1, normal [0, 1, 0])
            { pts: [[dx, y1, 0], [0, y1, 0], [0, y1, dz], [dx, y1, dz]], nrm: [0, 1, 0] }
        ];

        if (isVertical) {
            // Rebate side cheeks (x = 0 and x = dx)
            quads.push(
                { pts: [[0, y1, 0], [0, y0, 0], [0, y0, dz], [0, y1, dz]], nrm: [-1, 0, 0] },
                { pts: [[dx, y0, 0], [dx, y1, 0], [dx, y1, dz], [dx, y0, dz]], nrm: [1, 0, 0] }
            );
        } else {
            // Rebate top & bottom cheeks (z = 0 and z = dz)
            quads.push(
                { pts: [[0, y0, dz], [dx, y0, dz], [dx, y1, dz], [0, y1, dz]], nrm: [0, 0, 1] },
                { pts: [[0, y1, 0], [dx, y1, 0], [dx, y0, 0], [0, y0, 0]], nrm: [0, 0, -1] }
            );
        }

        const verts = [];
        const norms = [];
        const uvs   = [];
        const idxs  = [];

        for (let q = 0; q < quads.length; q++) {
            const base = verts.length;
            const qd   = quads[q];
            for (let k = 0; k < 4; k++) {
                verts.push(qd.pts[k]);
                norms.push(qd.nrm);
                uvs.push([k === 1 || k === 2 ? 1 : 0, k >= 2 ? 1 : 0]);
            }
            idxs.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }

        // Displayed long quirk/rebate edges ONLY (zero butt-end join edges; split around crossGapsMm on vertical spines)
        const edges = [];
        const spans = [];
        let cursor  = 0.0;
        const sortedGaps = (crossGapsMm || []).slice().sort((a, b) => a[0] - b[0]);
        for (let g = 0; g < sortedGaps.length; g++) {
            const g0 = Math.max(0.0, sortedGaps[g][0]);
            const g1 = Math.min(lengthMm, sortedGaps[g][1]);
            if (g0 - cursor > 0.2) spans.push([cursor, g0]);
            cursor = Math.max(cursor, g1);
        }
        if (lengthMm - cursor > 0.2) spans.push([cursor, lengthMm]);

        for (let s = 0; s < spans.length; s++) {
            const t0 = Number(spans[s][0].toFixed(3));
            const t1 = Number(spans[s][1].toFixed(3));
            if (isVertical) {
                edges.push(
                    { Edge__StartMm: [0, y0, t0],  Edge__EndMm: [0, y0, t1],  Edge__ColourHex: '#333333', Edge__IsDisplayed: true },
                    { Edge__StartMm: [dx, y0, t0], Edge__EndMm: [dx, y0, t1], Edge__ColourHex: '#333333', Edge__IsDisplayed: true },
                    { Edge__StartMm: [0, y1, t0],  Edge__EndMm: [0, y1, t1],  Edge__ColourHex: '#333333', Edge__IsDisplayed: true },
                    { Edge__StartMm: [dx, y1, t0], Edge__EndMm: [dx, y1, t1], Edge__ColourHex: '#333333', Edge__IsDisplayed: true }
                );
            } else {
                edges.push(
                    { Edge__StartMm: [t0, y0, 0],  Edge__EndMm: [t1, y0, 0],  Edge__ColourHex: '#333333', Edge__IsDisplayed: true },
                    { Edge__StartMm: [t0, y0, dz], Edge__EndMm: [t1, y0, dz], Edge__ColourHex: '#333333', Edge__IsDisplayed: true },
                    { Edge__StartMm: [t0, y1, 0],  Edge__EndMm: [t1, y1, 0],  Edge__ColourHex: '#333333', Edge__IsDisplayed: true },
                    { Edge__StartMm: [t0, y1, dz], Edge__EndMm: [t1, y1, dz], Edge__ColourHex: '#333333', Edge__IsDisplayed: true }
                );
            }
        }

        return {
            DetailAsset__Record__Identity: {
                Identity__ValeId : isVertical ? '20_1017' : '20_1010',
                Identity__Tier   : 'component',
                Identity__Name   : isVertical ? 'Vertical Glazebar Spine' : 'Horizontal Glazebar Spine'
            },
            DetailAsset__Record__Geometry3d: {
                Geometry__Mode       : 'InlineMesh3d',
                Geometry__VerticesMm : verts,
                Geometry__Normals    : norms,
                Geometry__Uvs        : uvs,
                Geometry__Faces      : [{ Face__Material: mat, Face__Indices: idxs }],
                Geometry__Edges      : edges
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Non-Destructive Bundle Transformation
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Swap Face Material Codes on Cloned Asset Geometry
    // ------------------------------------------------------------
    function Na__DlParametric__OverrideAssetMaterial(assetDoc, fromSet, newMatCode) {
        if (!assetDoc || !newMatCode) return;
        const geom = assetDoc.DetailAsset__Record__Geometry3d;
        if (!geom || !Array.isArray(geom.Geometry__Faces)) return;

        for (let i = 0; i < geom.Geometry__Faces.length; i++) {
            const face = geom.Geometry__Faces[i];
            if (!face || !face.Face__Material) continue;
            if (fromSet.has(face.Face__Material)) {
                face.Face__Material = newMatCode;
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check If Parameters Match Untouched SSOT Baseline
    // ------------------------------------------------------------
    function Na__DlParametric__IsBaselineGeometry(assemblyDoc, params) {
        const defs     = Na__DlParametric__DefaultParams(assemblyDoc);
        const geomKeys = ['GlazeBarPattern', 'VerticalBars', 'HorizontalBars', 'MarginalOffsetMm', 'OverallWidthMm', 'OverallHeightMm'];
        return geomKeys.every((k) => String(params[k]) === String(defs[k]));
    }
    // ------------------------------------------------------------


    // FUNCTION | Check Whether All Configurator Parameters Match Default SSOT
    // ------------------------------------------------------------
    function Na__DlParametric__IsBaselineParams(assemblyDoc, rawParams) {
        if (!Na__DlParametric__HasConfigurator(assemblyDoc)) return true;
        const defs = Na__DlParametric__DefaultParams(assemblyDoc);
        const norm = Na__DlParametric__NormaliseParams(assemblyDoc, rawParams);
        return Object.keys(defs).every((k) => String(norm[k]) === String(defs[k]));
    }
    // ------------------------------------------------------------


    // FUNCTION | Derive Parametric Detail Bundle Without Mutating SSOT Input
    // ------------------------------------------------------------
    function Na__DlParametric__ApplyToBundle(bundle, rawParams) {
        if (!bundle || bundle.tier !== 'assembly' || !Na__DlParametric__HasConfigurator(bundle.record)) {
            return bundle;
        }
        if (Na__DlRoofVent__IsRoofVentAssembly(bundle.record)) {
            return Na__DlRoofVent__ApplyToBundle(bundle, rawParams);
        }
        if (Na__DlRainwater__IsRainwaterAssembly(bundle.record)) {
            return Na__DlRainwater__ApplyToBundle(bundle, rawParams);
        }

        const params      = Na__DlParametric__NormaliseParams(bundle.record, rawParams);
        const derivedDoc  = JSON.parse(JSON.stringify(bundle.record));
        const derivedAsst = JSON.parse(JSON.stringify(bundle.assets || {}));
        const cfg         = derivedDoc.DetailAssembly__Record__Configurator || {};
        const B           = Na__DlParametric__BASE;

        const isGeomDefault = Na__DlParametric__IsBaselineGeometry(bundle.record, params);

        if (!isGeomDefault) {
            const W          = Number(params.OverallWidthMm) || B.openWidth;
            const H          = Number(params.OverallHeightMm) || B.openHeight;
            const dW         = W - B.openWidth;
            const dH         = H - B.openHeight;
            const halfW      = W * 0.5;
            const stageW     = B.stageWidth + dW;                               // <-- Overshoot stays 100mm: stretch, never scale
            const stageX0    = B.stageCentreX - stageW * 0.5;

            const sashLeftX  = B.stageCentreX - halfW + 3.0;                    // <-- 532.5 at W = 971
            const sashRightX = B.stageCentreX + halfW - 3.0;                    // <-- 1497.5 at W = 971
            const rebateX0   = sashLeftX + B.stileBodyW;                        // <-- 584.5 at W = 971
            const rebateX1   = sashRightX - B.stileBodyW;                       // <-- 1445.5 at W = 971
            const headBeamZ  = B.cillTopZ + H;                                  // <-- 1585.0 at H = 1055
            const rebateZ0   = B.botRebateZ;                                    // <-- 576.93
            const rebateZ1   = headBeamZ - B.headRebateOff;                     // <-- 1500.0 at H = 1055
            const rebateH    = Math.max(180.0, rebateZ1 - rebateZ0);            // <-- 923.07 at H = 1055

            const barW       = 26;                                              // <-- Sole approved 26mm Vale Ovolo standard
            const ovoloW     = (barW - B.spineW) * 0.5;                         // <-- 10mm mitred ovolo molding
            const ovoloScale = ovoloW / B.baseOvoloW;

            const sightX0    = rebateX0 + ovoloW;
            const sightX1    = rebateX1 - ovoloW;
            const clearW     = Math.max(140.0, sightX1 - sightX0);
            const sightZ0    = rebateZ0 + ovoloW;
            const sightZ1    = rebateZ1 - ovoloW;
            const clearH     = Math.max(140.0, sightZ1 - sightZ0);

            // 9-slice perimeter frame assets when OverallWidthMm or OverallHeightMm changes (preserving 100mm hinge pockets & 45-deg mitres)
            if (Math.abs(dW) >= 0.5 || Math.abs(dH) >= 0.5) {
                ['20_1004', '20_1014'].forEach((id) => {
                    if (derivedAsst[id]) derivedAsst[id] = Na__DlParametric__StretchLinearAsset(derivedAsst[id], 99999, 0.0, 500.0, dH);
                });
                ['20_1005', '20_1015', '20_1016'].forEach((id) => {
                    if (derivedAsst[id]) derivedAsst[id] = Na__DlParametric__StretchLinearAsset(derivedAsst[id], 430.5, dW, 99999, 0.0);
                });
                if (derivedAsst['20_1011']) {
                    derivedAsst['20_1011'] = Na__DlParametric__StretchLinearAsset(derivedAsst['20_1011'], 485.5, dW, 527.5, dH);
                }
            }
            if (Math.abs(dW) >= 0.5) {
                ['20_1001', '20_1002', '20_1012', '20_1013'].forEach((id) => {
                    if (derivedAsst[id]) derivedAsst[id] = Na__DlParametric__StretchLinearAsset(derivedAsst[id], B.stageWidth * 0.5, dW, 99999, 0.0);
                });
            }

            // 1. Reposition Outer Frame, Context, Articulated Hinges & Sash Perimeter Members
            const keptNodes = [];
            const srcNodes  = derivedDoc.DetailAssembly__Record__Nodes || [];
            const modularStripRefs = new Set(['20_1017', '20_1010', '20_1018', '20_1007', '20_1006', '20_1008']);

            for (let i = 0; i < srcNodes.length; i++) {
                const n   = srcNodes[i];
                const ref = n.Node__RefValeId;

                if (modularStripRefs.has(ref)) {
                    continue;
                }

                if (ref === '20_1001') {
                    n.Node__PositionSuMm = [Number(stageX0.toFixed(2)), 0.0, Number(headBeamZ.toFixed(2))];
                    n.Node__Scale        = [1.0, 1.0, 1.0];
                } else if (ref === '20_1002' || ref === '20_1012') {
                    n.Node__PositionSuMm = [Number(stageX0.toFixed(2)), 0.0, 460.0];
                    n.Node__Scale        = [1.0, 1.0, 1.0];
                } else if (ref === '20_1013') {
                    n.Node__PositionSuMm = [Number(stageX0.toFixed(2)), 0.0, 0.0];
                    n.Node__Scale        = [1.0, 1.0, 1.0];
                } else if (ref === '20_1003') {
                    const isMirrored = (n.Node__Scale && n.Node__Scale[0] < 0);
                    n.Node__PositionSuMm = [
                        Number((isMirrored ? (B.stageCentreX + halfW + 44.0) : (B.stageCentreX - halfW - 44.0)).toFixed(2)),
                        0.0,
                        B.cillTopZ
                    ];
                    n.Node__Scale = [isMirrored ? -1.0 : 1.0, 1.0, Number((H / B.openHeight).toFixed(5))];
                } else if (ref === '20_1011') {
                    n.Node__PositionSuMm = [Number((B.stageCentreX - halfW).toFixed(2)), 0.0, B.cillTopZ];
                    n.Node__Scale        = [1.0, 1.0, 1.0];
                } else if (ref === '30_1012' || ref === '30_1051' || ref === '30_1052') {
                    // Vertical Side-Hung hinge (or FrameLeaf 30_1051 + CasementLeaf 30_1052 coaxial pair)
                    const baseZ   = n.Node__PositionSuMm ? Number(n.Node__PositionSuMm[2]) : 618.93;
                    const isUpper = baseZ > 1000.0;
                    n.Node__PositionSuMm = [
                        Number((B.stageCentreX - halfW + 6.0).toFixed(2)),
                        3.0,
                        Number((isUpper ? (baseZ + dH) : baseZ).toFixed(2))
                    ];
                } else if (ref === '30_1002' || ref === '30_1053' || ref === '30_1054') {
                    // Horizontal Top-Hung hinge (or FrameLeaf 30_1053 + CasementLeaf 30_1054 coaxial pair)
                    const baseX   = n.Node__PositionSuMm ? Number(n.Node__PositionSuMm[0]) : 629.5;
                    const isRight = baseX > B.stageCentreX;
                    n.Node__PositionSuMm = [
                        Number((isRight ? (baseX + dW * 0.5) : (baseX - dW * 0.5)).toFixed(2)),
                        3.0,
                        Number((headBeamZ - 6.0).toFixed(2))
                    ];
                } else if (ref === '20_1014' || ref === '20_1004') {
                    const isRightStile = (n.Node__Scale && n.Node__Scale[0] < 0);
                    n.Node__PositionSuMm = [
                        Number((isRightStile ? sashRightX : sashLeftX).toFixed(2)),
                        0.0,
                        B.sashBottomZ
                    ];
                    n.Node__Scale = [isRightStile ? -1.0 : 1.0, 1.0, 1.0];
                } else if (ref === '20_1005' || ref === '20_1015') {
                    //Modular clean HeadRail body starts at rebateX0 (584.5) and rebateZ1 (1500.0)
                    const origZ = n.Node__PositionSuMm ? Number(n.Node__PositionSuMm[2]) : 1500.0;
                    const usesRebateZ = origZ >= 1495.0;
                    n.Node__PositionSuMm = [
                        Number((usesRebateZ ? rebateX0 : (rebateX0 + 10.0)).toFixed(2)),
                        0.0,
                        Number((usesRebateZ ? rebateZ1 : (rebateZ1 - 10.0)).toFixed(2))
                    ];
                    n.Node__Scale = [1.0, 1.0, 1.0];
                } else if (ref === '20_1016') {
                    const origX = n.Node__PositionSuMm ? Number(n.Node__PositionSuMm[0]) : 584.5;
                    const usesRebateX = origX <= 589.0;
                    n.Node__PositionSuMm = [
                        Number((usesRebateX ? rebateX0 : (rebateX0 + 10.0)).toFixed(2)),
                        0.0,
                        B.sashBottomZ
                    ];
                    n.Node__Scale = [1.0, 1.0, 1.0];
                }

                keptNodes.push(n);
            }

            // 2. Keep Hinge Pivot Coordinates Coaxially Locked to Resized Frame
            const joints = (derivedDoc.DetailAssembly__Record__Kinematics && derivedDoc.DetailAssembly__Record__Kinematics.Kinematics__Joints) || [];
            for (let j = 0; j < joints.length; j++) {
                const jnt = joints[j];
                if (!jnt || jnt.Joint__IsVirtual || !Array.isArray(jnt.Joint__AxisSuVector)) continue;
                if (Math.abs(jnt.Joint__AxisSuVector[2]) > 0.7) {
                    jnt.Joint__PivotPointSuMm = [Number((B.stageCentreX - halfW + 6.0).toFixed(2)), 3.0, Number((B.cillTopZ + H * 0.58).toFixed(2))];
                } else {
                    jnt.Joint__PivotPointSuMm = [B.stageCentreX, 3.0, Number((headBeamZ - 6.0).toFixed(2))];
                }
            }

            // 3. Solve 2D Pane Sightline Grid & Inject Seamless 6mm Spines + 9-Sliced Modular Pane Kits
            const casementUid = cfg.Configurator__CasementNodeUid || 'GRP-02-SIDEHUNGCASEMENTLE';
            const vCount      = Math.max(0, Number(params.VerticalBars) || 0);
            const hCount      = Math.max(0, Number(params.HorizontalBars) || 0);
            const pattern     = String(params.GlazeBarPattern || 'grid');
            const marginalMm  = Number(params.MarginalOffsetMm) || 110;

            const vSightLefts = Na__DlParametric__SolveBarSightEdges(sightX0, clearW, vCount, barW, pattern, marginalMm, true);
            const hSightBots  = Na__DlParametric__SolveBarSightEdges(sightZ0, clearH, hCount, barW, pattern, marginalMm, false);

            // Horizontal spine Z intervals in local vertical-spine coordinates (for seamless + intersection edge splitting)
            const vCrossGaps = hSightBots.map((hz) => {
                const zSp = (hz + ovoloW) - rebateZ0;
                return [zSp, zSp + B.spineW];
            });

            // Inject Vertical 6mm Structural Spines (continuous from rebateZ0 to rebateZ1, hidden ends & cross-gaps)
            if (vSightLefts.length > 0) {
                const vSpineKey = '20_1017__SPINE_' + Math.round(rebateH * 10) + '_H' + hCount + '_' + pattern;
                derivedAsst[vSpineKey] = Na__DlParametric__BuildCleanSpineAsset(rebateH, true, vCrossGaps, 'MAT310__Paint__ValeCard__ValeWhite');
                Na__DlParametric__JOINERY_ASSET_IDS.add(vSpineKey);

                for (let v = 0; v < vSightLefts.length; v++) {
                    const idxStr = String(v + 1).padStart(2, '0');
                    const xSpine = vSightLefts[v] + ovoloW;
                    keptNodes.push({
                        Node__Uid             : 'PRT-20_1017-' + idxStr,
                        Node__ParentUid       : casementUid,
                        Node__Kind            : 'ComponentInstance',
                        Node__RefValeId       : vSpineKey,
                        Node__Label           : 'Vertical Glazebar Spine ' + idxStr + ' (' + barW + 'mm)',
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [Number(xSpine.toFixed(2)), 0.0, Number(rebateZ0.toFixed(2))],
                        Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : [Number(((xSpine - B.stageCentreX) * 0.18).toFixed(1)), -370.0, 0.0]
                    });
                }
            }

            // Build Column & Row clear sightline intervals
            const colBounds = [sightX0];
            for (let v = 0; v < vSightLefts.length; v++) {
                colBounds.push(vSightLefts[v], vSightLefts[v] + barW);
            }
            colBounds.push(sightX1);

            const rowBounds = [sightZ0];
            for (let h = 0; h < hSightBots.length; h++) {
                rowBounds.push(hSightBots[h], hSightBots[h] + barW);
            }
            rowBounds.push(sightZ1);

            // Inject Horizontal 6mm Structural Spines per column bay (zero overlap with vertical spines!)
            let hSegIdx = 0;
            for (let h = 0; h < hSightBots.length; h++) {
                const zSpine = hSightBots[h] + ovoloW;
                for (let c = 0; c < colBounds.length; c += 2) {
                    const colRebX0 = colBounds[c] - ovoloW;
                    const colRebX1 = colBounds[c + 1] + ovoloW;
                    const hLen     = Math.max(20.0, colRebX1 - colRebX0);
                    hSegIdx += 1;
                    const hIdxStr  = String(hSegIdx).padStart(2, '0');
                    const hKey     = '20_1010__SPINE_' + Math.round(hLen * 100);
                    if (!derivedAsst[hKey]) {
                        derivedAsst[hKey] = Na__DlParametric__BuildCleanSpineAsset(hLen, false, [], 'MAT310__Paint__ValeCard__ValeWhite');
                        Na__DlParametric__JOINERY_ASSET_IDS.add(hKey);
                    }
                    keptNodes.push({
                        Node__Uid             : 'PRT-20_1010-' + hIdxStr,
                        Node__ParentUid       : casementUid,
                        Node__Kind            : 'ComponentInstance',
                        Node__RefValeId       : hKey,
                        Node__Label           : 'Horizontal Glazebar Spine ' + hIdxStr + ' (' + barW + 'mm)',
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [Number(colRebX0.toFixed(2)), 0.0, Number(zSpine.toFixed(2))],
                        Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : [0.0, -385.0, 0.0]
                    });
                }
            }

            // Inject 9-Sliced Modular Pane Kits (20_1018 Exterior Ovolo + 20_1007 DGU + 20_1006 Interior Bead + 20_1008 Seals)
            let paneIdx = 0;
            const has20_1018 = Boolean(derivedAsst['20_1018']);
            const rebateScale = Math.min(1.0, ovoloScale);

            for (let r = 0; r < rowBounds.length; r += 2) {
                const bz0   = rowBounds[r];
                const bz1   = rowBounds[r + 1];
                const paneH = Math.max(30.0, bz1 - bz0);

                for (let c = 0; c < colBounds.length; c += 2) {
                    const bx0   = colBounds[c];
                    const bx1   = colBounds[c + 1];
                    const paneW = Math.max(30.0, bx1 - bx0);
                    paneIdx += 1;
                    const idxStr = String(paneIdx).padStart(2, '0');
                    const sizeTag = Math.round(paneW * 100) + 'x' + Math.round(paneH * 100) + '_o' + Math.round(ovoloScale * 100);
                    const exX    = Number((((bx0 + bx1) * 0.5 - B.stageCentreX) * 0.22).toFixed(1));
                    const posMm  = [Number(bx0.toFixed(2)), 0.0, Number(bz0.toFixed(2))];

                    const pushStretchedPart = (baseId, prefixUid, labelBase, exY, scaleArg, isJoinery) => {
                        if (!derivedAsst[baseId]) return;
                        const synthId = baseId + '__' + sizeTag;
                        if (!derivedAsst[synthId]) {
                            derivedAsst[synthId] = Na__DlParametric__BuildStretchedPaneAsset(derivedAsst[baseId], paneW, paneH, scaleArg);
                            if (isJoinery) Na__DlParametric__JOINERY_ASSET_IDS.add(synthId);
                        }
                        keptNodes.push({
                            Node__Uid             : prefixUid + '-' + idxStr,
                            Node__ParentUid       : casementUid,
                            Node__Kind            : 'ComponentInstance',
                            Node__RefValeId       : synthId,
                            Node__Label           : labelBase + ' (Light ' + idxStr + ')',
                            Node__Quantity        : 1,
                            Node__PositionSuMm    : posMm,
                            Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                            Node__Scale           : [1.0, 1.0, 1.0],
                            Node__ExplodeOffsetMm : [exX, exY, 0.0]
                        });
                    };

                    if (has20_1018) {
                        pushStretchedPart('20_1018', 'PRT-20_1018', 'Mitred Exterior Ovolo Moulding', -410.0, ovoloScale, true);
                    }
                    pushStretchedPart('20_1007', 'PRT-20_1007', '20mm Double Glazed Unit', -520.0, rebateScale, false);
                    pushStretchedPart('20_1006', 'PRT-20_1006', 'Mitred Interior Ovolo Glazing Bead', 160.0, ovoloScale, true);
                    pushStretchedPart('20_1008', 'PRT-20_1008', 'Perimeter EPDM Glazing Seal', -640.0, rebateScale, false);
                }
            }

            derivedDoc.DetailAssembly__Record__Nodes = keptNodes;
        }

        // 3b. Inject / Toggle Articulated Casement Stays, Fasteners & Closed-Loop Mechanisms
        Na__DlParametric__ApplyStaysAndFasteners(derivedDoc, derivedAsst, params);

        // 4. Apply Joinery Paint/Stain & Ironmongery Finish Material Swaps on Derived Assets
        const frameMat  = params.FrameFinishMat;
        const hardMat   = params.HardwareFinishMat;
        const staysMat  = params.StaysFinishMat;
        const paintSrc  = new Set(['MAT310__Paint__ValeCard__ValeWhite']);
        const metalSrc  = new Set([
            'MAT612__Metal__Ironmongery__Brass',
            'MAT613__Metal__Ironmongery__Bronze',
            'MAT614__Metal__Ironmongery__SatinNickel',
            'MAT615__Metal__Ironmongery__Chrome',
            'MAT616__Metal__Ironmongery__BrushedSteel',
            'MAT617__Metal__Ironmongery__SatinChrome'
        ]);

        if (frameMat && frameMat !== 'MAT310__Paint__ValeCard__ValeWhite') {
            Object.keys(derivedAsst).forEach((aid) => {
                if (Na__DlParametric__JOINERY_ASSET_IDS.has(aid) || aid.startsWith('20_1018__') || aid.startsWith('20_1006__') || aid.startsWith('20_1017__') || aid.startsWith('20_1010__')) {
                    Na__DlParametric__OverrideAssetMaterial(derivedAsst[aid], paintSrc, frameMat);
                }
            });
        }

        const defaultHardMat = (Na__DlParametric__DefaultParams(bundle.record).HardwareFinishMat) || 'MAT613__Metal__Ironmongery__Bronze';
        if (hardMat && hardMat !== defaultHardMat) {
            Na__DlParametric__HINGE_ASSET_IDS.forEach((aid) => {
                if (derivedAsst[aid]) {
                    Na__DlParametric__OverrideAssetMaterial(derivedAsst[aid], metalSrc, hardMat);
                }
            });
        }

        const resolvedStaysMat = staysMat === 'match_hinges' ? (hardMat || defaultHardMat) : staysMat;
        if (resolvedStaysMat && resolvedStaysMat !== 'suite_default') {
            Na__DlParametric__STAYS_FASTENERS_ASSET_IDS.forEach((aid) => {
                if (derivedAsst[aid]) {
                    Na__DlParametric__OverrideAssetMaterial(derivedAsst[aid], metalSrc, resolvedStaysMat);
                }
            });
        }

        return Object.assign({}, bundle, {
            record           : derivedDoc,
            assets           : derivedAsst,
            appliedParams    : params,
            parameterSummary : Na__DlParametric__SummarizeParams(params)
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mount or Remove Articulated Casement Stays & Fasteners + Closed-Loop Linkages
    // ------------------------------------------------------------
    function Na__DlParametric__ApplyStaysAndFasteners(derivedDoc, derivedAsst, params) {
        if (!derivedDoc || !derivedAsst) return;

        const B        = Na__DlParametric__BASE;
        const cfg      = derivedDoc.DetailAssembly__Record__Configurator || {};
        const ident    = derivedDoc.DetailAssembly__Record__Identity || {};
        const valeId   = String(ident.Identity__ValeId || '');
        const W        = Number(params.OverallWidthMm) || B.openWidth;
        const H        = Number(params.OverallHeightMm) || B.openHeight;
        const halfW    = W * 0.5;

        const sashLeftX   = B.stageCentreX - halfW + 3.0;
        const sashRightX  = B.stageCentreX + halfW - 3.0;
        const rebateX0    = sashLeftX + B.stileBodyW;
        const rebateX1    = sashRightX - B.stileBodyW;
        const xStaffRight = B.stageCentreX + halfW - 15.0;

        const kinBlk   = derivedDoc.DetailAssembly__Record__Kinematics || (derivedDoc.DetailAssembly__Record__Kinematics = {});
        const baseJnts = (kinBlk.Kinematics__Joints || []).filter((j) => !j.Joint__IsVirtual);
        const casJoint = baseJnts[0] || null;
        if (!casJoint) return;

        const isSideHung  = valeId === '21_1001' || Math.abs((casJoint.Joint__AxisSuVector || [0, 0, -1])[2]) > 0.7;
        const casementUid = cfg.Configurator__CasementNodeUid || casJoint.Joint__TargetNodeUid || 'GRP-02-SIDEHUNGCASEMENTLE';
        let outerFrameUid = 'GRP-01-OUTERFRAME';

        const cleanNodes = [];
        const rawNodes   = derivedDoc.DetailAssembly__Record__Nodes || [];
        for (let i = 0; i < rawNodes.length; i++) {
            const n = rawNodes[i];
            if (n.Node__Kind === 'SubAssemblyGroup') outerFrameUid = n.Node__Uid;
            if (Na__DlParametric__STAYS_FASTENERS_ASSET_IDS.has(n.Node__RefValeId)) continue;
            if (String(n.Node__Uid || '').startsWith('PRT-STAY-') || String(n.Node__Uid || '').startsWith('PRT-FASTENER-')) continue;
            cleanNodes.push(n);
        }

        const mechanisms    = [];
        const virtualJoints = [];
        const showStays     = params.ShowStays !== 'off';
        const showFasteners = params.ShowFasteners !== 'off';
        const stayStyle     = String(params.StayStyle || 'peg_10in');
        const fastStyle     = String(params.FastenerStyle || 'spoon');

        let hardwareCalloutTarget = null;
        let hardwareCalloutAnchor = null;

        // 1. Mount Articulated Casement Stay(s) (1x on Side-Hung; 2x Symmetric Pair on Top-Hung >= 680mm matching Showroom Photos 1 & 6)
        if (showStays) {
            const isSliding = stayStyle.startsWith('sliding');
            const want12in  = stayStyle.endsWith('12in');
            const placements = [];

            if (isSideHung) {
                const xClev = rebateX0 + Math.min(195.5, Math.max(95.0, (rebateX1 - rebateX0) * 0.227));
                placements.push({ idx : '01', xClev : xClev, dirX : 1, sideLbl : '' });
            } else if (W >= 680.0) {
                placements.push({ idx : '01', xClev : rebateX0 + 28.0, dirX : 1,  sideLbl : 'Left ' });
                placements.push({ idx : '02', xClev : rebateX1 - 28.0, dirX : -1, sideLbl : 'Right ' });
            } else {
                placements.push({ idx : '01', xClev : rebateX0 + 28.0, dirX : 1, sideLbl : '' });
            }

            const use12in = want12in && (isSideHung || W >= 860.0);

            if (!isSliding && derivedAsst['30_1061'] && derivedAsst['30_1062'] && derivedAsst['30_1063']) {
                const armRef   = (use12in && derivedAsst['30_1065']) ? '30_1065' : '30_1064';
                const pegRadii = use12in ? [72.5, 105.5, 138.5, 171.5, 204.5, 290.247] : [72.5, 105.5, 138.5, 171.5, 239.447];
                const eyeDist  = pegRadii[pegRadii.length - 1];
                const inchLbl  = use12in ? '12"' : '10"';

                if (derivedAsst[armRef]) {
                    placements.forEach((pl) => {
                        const xPinA   = Number((pl.xClev + pl.dirX * 72.5).toFixed(2));
                        const xPinB   = Number((pl.xClev + pl.dirX * eyeDist).toFixed(2));
                        const xClevRd = Number(pl.xClev.toFixed(2));

                        const uidPinA = 'PRT-STAY-PINA-' + pl.idx;
                        const uidPinB = 'PRT-STAY-PINB-' + pl.idx;
                        const uidBrkt = 'PRT-STAY-BRKT-' + pl.idx;
                        const uidKnkl = 'PRT-STAY-KNKL-' + pl.idx;
                        const uidArm  = 'PRT-STAY-ARM-' + pl.idx;

                        cleanNodes.push(
                            {
                                Node__Uid             : uidPinA,
                                Node__ParentUid       : outerFrameUid,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : '30_1061',
                                Node__Label           : pl.sideLbl + 'Peg Stay Active Sill Pin & Plate (' + inchLbl + ')',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [xPinA, 78.0, 545.0],
                                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, 245.0, -50.0]
                            },
                            {
                                Node__Uid             : uidPinB,
                                Node__ParentUid       : outerFrameUid,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : '30_1061',
                                Node__Label           : pl.sideLbl + 'Peg Stay Parking Sill Pin & Plate (' + inchLbl + ')',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [xPinB, 78.0, 545.0],
                                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, 245.0, -50.0]
                            },
                            {
                                Node__Uid             : uidBrkt,
                                Node__ParentUid       : casementUid,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : '30_1062',
                                Node__Label           : pl.sideLbl + 'Peg Stay Sash Clevis Bracket (' + inchLbl + ')',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [xClevRd, 65.0, 545.0],
                                Node__RotationSuDeg   : [0.0, 0.0, 180.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, -180.0, -75.0]
                            },
                            {
                                Node__Uid             : uidKnkl,
                                Node__ParentUid       : uidBrkt,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : '30_1063',
                                Node__Label           : pl.sideLbl + 'Peg Stay Dual-Axis Swivel Knuckle',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [0.0, -13.0, 13.0],
                                Node__RotationSuDeg   : [0.0, 0.0, pl.dirX > 0 ? 180.0 : 0.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, -35.0, 0.0]
                            },
                            {
                                Node__Uid             : uidArm,
                                Node__ParentUid       : uidKnkl,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : armRef,
                                Node__Label           : pl.sideLbl + 'Traditional Spoon-End Peg Stay Arm (' + inchLbl + ')',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [18.5, 0.0, 1.5],
                                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, -65.0, 20.0]
                            }
                        );

                        mechanisms.push({
                            Mech__Id               : 'MCH-PEGSTAY-' + pl.idx,
                            Mech__Type             : 'PegStayLinkage',
                            Mech__CasementJointId  : casJoint.Joint__Id,
                            Mech__BracketNodeUid   : uidBrkt,
                            Mech__KnuckleNodeUid   : uidKnkl,
                            Mech__ArmNodeUid       : uidArm,
                            Mech__PinANodeUid      : uidPinA,
                            Mech__PinBNodeUid      : uidPinB,
                            Mech__ParkedDirX       : pl.dirX,
                            Mech__ClevisClosedSuMm : [xClevRd, 78.0, 558.0],
                            Mech__PinASuMm         : [xPinA, 78.0, 545.0],
                            Mech__PegRadiiMm       : pegRadii
                        });

                        if (!hardwareCalloutTarget) {
                            hardwareCalloutTarget = uidArm;
                            hardwareCalloutAnchor = [Number(((xClevRd + xPinB) * 0.5).toFixed(1)), 78.0, 560.0];
                        }
                    });
                }
            } else if (isSliding && derivedAsst['30_1066'] && derivedAsst['30_1067'] && derivedAsst['30_1068'] && derivedAsst['30_1069'] && derivedAsst['30_1070']) {
                const barRef     = (use12in && derivedAsst['30_1072']) ? '30_1072' : '30_1071';
                const restDist   = use12in ? 262.302 : 211.502;
                const maxSlideMm = use12in ? 286.0 : 235.0;
                const inchLbl    = use12in ? '12"' : '10"';

                if (derivedAsst[barRef]) {
                    virtualJoints.push({
                        Joint__Id                : 'JNT-SLIDE-CLAMP',
                        Joint__Label             : 'Sliding Stay Clamp Screw',
                        Joint__Type              : 'HingePivot',
                        Joint__IsVirtual         : true,
                        Joint__HideFromBottomBar : true,
                        Joint__MinAngleDeg       : 0.0,
                        Joint__MaxAngleDeg       : 90.0,
                        Joint__DefaultAngleDeg   : 0.0,
                        Joint__DurationMs        : 240,
                        Joint__ClientInteractive : true
                    });

                    placements.forEach((pl) => {
                        const xClevRd = Number(pl.xClev.toFixed(2));
                        const xSaddle = Number((pl.xClev + pl.dirX * 76.059).toFixed(2));
                        const xRest   = Number((pl.xClev + pl.dirX * restDist).toFixed(2));

                        const uidRest = 'PRT-STAY-REST-' + pl.idx;
                        const uidSadB = 'PRT-STAY-SADB-' + pl.idx;
                        const uidSadS = 'PRT-STAY-SADS-' + pl.idx;
                        const uidThmb = 'PRT-STAY-THMB-' + pl.idx;
                        const uidBrkt = 'PRT-STAY-SBRK-' + pl.idx;
                        const uidBar  = 'PRT-STAY-SBAR-' + pl.idx;

                        cleanNodes.push(
                            {
                                Node__Uid             : uidRest,
                                Node__ParentUid       : outerFrameUid,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : '30_1066',
                                Node__Label           : pl.sideLbl + 'Sliding Stay Sill Rest Pin (' + inchLbl + ')',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [xRest, 81.0, 545.0],
                                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, 245.0, -50.0]
                            },
                            {
                                Node__Uid             : uidSadB,
                                Node__ParentUid       : outerFrameUid,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : '30_1067',
                                Node__Label           : pl.sideLbl + 'Sliding Stay Sill Saddle Baseplate',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [xSaddle, 81.0, 545.0],
                                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, 245.0, -50.0]
                            },
                            {
                                Node__Uid             : uidSadS,
                                Node__ParentUid       : uidSadB,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : '30_1068',
                                Node__Label           : pl.sideLbl + 'Sliding Stay Swivel Tunnel Housing',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [0.0, 0.0, 0.0],
                                Node__RotationSuDeg   : [0.0, 0.0, pl.dirX > 0 ? 0.0 : 180.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, 35.0, 25.0]
                            },
                            {
                                Node__Uid             : uidThmb,
                                Node__ParentUid       : uidSadS,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : '30_1069',
                                Node__Label           : pl.sideLbl + 'Sliding Stay Clamping Thumbwheel Screw',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [0.0, 0.0, 0.0],
                                Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, 25.0, 55.0]
                            },
                            {
                                Node__Uid             : uidBrkt,
                                Node__ParentUid       : casementUid,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : '30_1070',
                                Node__Label           : pl.sideLbl + 'Sliding Stay Sash Clevis Bracket (' + inchLbl + ')',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [xClevRd, 65.0, 545.0],
                                Node__RotationSuDeg   : [0.0, 0.0, 180.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, -180.0, -75.0]
                            },
                            {
                                Node__Uid             : uidBar,
                                Node__ParentUid       : uidBrkt,
                                Node__Kind            : 'ProductInstance',
                                Node__RefValeId       : barRef,
                                Node__Label           : pl.sideLbl + 'Screw-Down Sliding Casement Stay Bar (' + inchLbl + ')',
                                Node__Quantity        : 1,
                                Node__PositionSuMm    : [0.0, -16.0, 0.0],
                                Node__RotationSuDeg   : [0.0, 0.0, pl.dirX > 0 ? 180.0 : 0.0],
                                Node__Scale           : [1.0, 1.0, 1.0],
                                Node__ExplodeOffsetMm : [0.0, -65.0, 20.0]
                            }
                        );

                        mechanisms.push({
                            Mech__Id                 : 'MCH-SLIDESTAY-' + pl.idx,
                            Mech__Type               : 'SlidingStayLinkage',
                            Mech__CasementJointId    : casJoint.Joint__Id,
                            Mech__ClampJointId       : 'JNT-SLIDE-CLAMP',
                            Mech__BracketNodeUid     : uidBrkt,
                            Mech__BarNodeUid         : uidBar,
                            Mech__SaddleBaseNodeUid  : uidSadB,
                            Mech__SaddleSwivelNodeUid: uidSadS,
                            Mech__ThumbwheelNodeUid  : uidThmb,
                            Mech__RestPinNodeUid     : uidRest,
                            Mech__ParkedDirX         : pl.dirX,
                            Mech__MaxSlideMm         : maxSlideMm,
                            Mech__RecommendedOpenDeg : isSideHung ? (use12in ? 48.0 : 35.0) : (use12in ? 14.0 : 11.5)
                        });

                        if (!hardwareCalloutTarget) {
                            hardwareCalloutTarget = uidThmb;
                            hardwareCalloutAnchor = [xSaddle, 81.0, 588.0];
                        }
                    });
                }
            }
        }

        // 2. Mount Articulated Casement Fastener + Jamb Wedge Keep on Right Closing Stile
        if (showFasteners && derivedAsst['30_1017']) {
            const isNightVent = (fastStyle === 'night_vent') && Boolean(derivedAsst['30_1075'] && derivedAsst['30_1076']);
            const hasSpoon    = Boolean(derivedAsst['30_1073'] && derivedAsst['30_1074']);

            if (isNightVent || hasSpoon) {
                const zFast = isSideHung
                    ? Number((B.sashBottomZ + (H + 8.24) * 0.5).toFixed(2))
                    : Number((B.sashBottomZ + Math.min(310.0, H * 0.30)).toFixed(2));

                const xFast     = Number((isNightVent ? (xStaffRight - 17.0) : (xStaffRight - 21.0)).toFixed(2));
                const yKeep     = isNightVent ? 79.0 : 73.5;
                const zKeep     = Number((isNightVent ? (zFast - 17.5) : (zFast - 1.63)).toFixed(2));
                const zHndlOff  = isNightVent ? 0.0 : -1.63;
                const baseRef   = isNightVent ? '30_1075' : '30_1073';
                const hndlRef   = isNightVent ? '30_1076' : '30_1074';
                const styleLbl  = isNightVent ? 'Locking Double-Night-Vent Fastener' : 'Traditional Spoon-End Casement Fastener';

                // Exact Slot 2 trickle gap angle (10.0 mm outward travel at fastener radius from hinge)
                const leverRadiusMm = isSideHung
                    ? Math.max(250.0, xFast - (B.stageCentreX - halfW + 6.0))
                    : Math.max(250.0, (B.cillTopZ + H - 6.0) - zFast);
                const nightVentDeg = Number((THREE_MathUtils_radToDegSafe(Math.asin(10.0 / leverRadiusMm))).toFixed(2));

                virtualJoints.push({
                    Joint__Id                : 'JNT-FASTENER-LATCH',
                    Joint__Label             : 'Fastener Handle Latch',
                    Joint__Type              : 'HingePivot',
                    Joint__IsVirtual         : true,
                    Joint__HideFromBottomBar : false,
                    Joint__MinAngleDeg       : 0.0,
                    Joint__MaxAngleDeg       : 90.0,
                    Joint__DefaultAngleDeg   : 0.0,
                    Joint__DurationMs        : 320,
                    Joint__ClientInteractive : true
                });

                cleanNodes.push(
                    {
                        Node__Uid             : 'PRT-FASTENER-KEEP-01',
                        Node__ParentUid       : outerFrameUid,
                        Node__Kind            : 'ProductInstance',
                        Node__RefValeId       : '30_1017',
                        Node__Label           : 'Staff-Bead Casement Wedge Keep Plate',
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [Number(xStaffRight.toFixed(2)), yKeep, zKeep],
                        Node__RotationSuDeg   : [0.0, 0.0, -90.0],
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : [95.0, 235.0, 0.0]
                    },
                    {
                        Node__Uid             : 'PRT-FASTENER-BASE-01',
                        Node__ParentUid       : casementUid,
                        Node__Kind            : 'ProductInstance',
                        Node__RefValeId       : baseRef,
                        Node__Label           : styleLbl + ' Backplate',
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [xFast, 65.0, zFast],
                        Node__RotationSuDeg   : [0.0, 0.0, 180.0],
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : [65.0, -170.0, 0.0]
                    },
                    {
                        Node__Uid             : 'PRT-FASTENER-HNDL-01',
                        Node__ParentUid       : 'PRT-FASTENER-BASE-01',
                        Node__Kind            : 'ProductInstance',
                        Node__RefValeId       : hndlRef,
                        Node__Label           : styleLbl + ' Handle',
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [0.0, 0.0, zHndlOff],
                        Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                        Node__Scale           : [1.0, 1.0, 1.0],
                        Node__ExplodeOffsetMm : [-45.0, -75.0, 0.0]
                    }
                );

                mechanisms.push({
                    Mech__Id                : 'MCH-FASTENER-01',
                    Mech__Type              : 'FastenerLatch',
                    Mech__Style             : isNightVent ? 'night_vent' : 'spoon',
                    Mech__CasementJointId   : casJoint.Joint__Id,
                    Mech__LatchJointId      : 'JNT-FASTENER-LATCH',
                    Mech__BaseNodeUid       : 'PRT-FASTENER-BASE-01',
                    Mech__HandleNodeUid     : 'PRT-FASTENER-HNDL-01',
                    Mech__KeepNodeUid       : 'PRT-FASTENER-KEEP-01',
                    Mech__NightVentAngleDeg : nightVentDeg
                });

                if (!hardwareCalloutTarget) {
                    hardwareCalloutTarget = 'PRT-FASTENER-HNDL-01';
                    hardwareCalloutAnchor = [xFast, 85.0, zFast - 25.0];
                }
            }
        }

        derivedDoc.DetailAssembly__Record__Nodes = cleanNodes;
        kinBlk.Kinematics__Joints     = baseJnts.concat(virtualJoints);
        kinBlk.Kinematics__Mechanisms = mechanisms;

        // Sync Callout #4 (Interior Stays & Fastener) dynamically only when CAL-04-HARDWARE is present on the assembly
        const origCallouts      = derivedDoc.DetailAssembly__Record__Callouts || [];
        const hadHardwarePin    = origCallouts.some((c) => c && c.Callout__Id === 'CAL-04-HARDWARE');
        const callouts          = origCallouts.filter((c) => c.Callout__Id !== 'CAL-04-HARDWARE');
        if (hadHardwarePin && hardwareCalloutTarget && hardwareCalloutAnchor) {
            const stayDesc = showStays
                ? (stayStyle.startsWith('sliding') ? 'Screw-Down Sliding Casement Stay' : 'Traditional Spoon-End Peg Casement Stay')
                : '';
            const fastDesc = showFasteners
                ? (fastStyle === 'night_vent' ? 'Locking Double-Night-Vent Fastener' : 'Spoon-End Casement Fastener & Wedge Keep')
                : '';
            const titleTxt = [stayDesc, fastDesc].filter(Boolean).join(' & ');
            callouts.push({
                Callout__Id            : 'CAL-04-HARDWARE',
                Callout__Number        : callouts.length + 1,
                Callout__Title         : titleTxt,
                Callout__Body          : 'Interactive interior ironmongery mounted on 56mm Accoya sash and 15x25mm bullnose staff bead. Click the fastener handle or stay in 3D to operate.',
                Callout__AnchorSuMm    : hardwareCalloutAnchor,
                Callout__OffsetSuMm    : [260.0, 210.0, 95.0],
                Callout__TargetNodeUid : hardwareCalloutTarget,
                Callout__ClientVisible : true
            });
        }
        derivedDoc.DetailAssembly__Record__Callouts = callouts;
    }

    function THREE_MathUtils_radToDegSafe(rad) {
        return (rad * 180.0) / Math.PI;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlParametric__HasConfigurator,
        Na__DlParametric__DefaultParams,
        Na__DlParametric__NormaliseParams,
        Na__DlParametric__SummarizeParams,
        Na__DlParametric__IsBaselineParams,
        Na__DlParametric__ApplyToBundle
    };

// endregion -------------------------------------------------------------------
