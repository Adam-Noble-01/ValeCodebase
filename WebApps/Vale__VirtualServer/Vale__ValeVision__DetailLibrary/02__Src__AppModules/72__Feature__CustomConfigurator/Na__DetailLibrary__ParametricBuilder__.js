// =============================================================================
// VALEVISION DETAIL LIBRARY - PARAMETRIC GLAZE BAR, SIZING & FINISH ENGINE
// =============================================================================
//
// FILE       : Na__DetailLibrary__ParametricBuilder__.js
// NAMESPACE  : Na__DlParametric
// MODULE     : Feature - CustomConfigurator (Declarative Parametric Derivation)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Derive a non-destructive custom 3D Detail Bundle from an
//              Approved SSOT Casement Window Assembly (21_1001 Side-Hung and
//              21_1002 Top-Hung) by adjusting vertical and horizontal ovolo
//              glaze bar divisions, resizing the structural opening, and
//              swapping DataLib PBR joinery and ironmongery finishes
// CREATED    : 01-Dec-2026
//
// DESCRIPTION:
// - Never mutates the canonical SSOT bundle in memory or on disk.
// - At default SSOT parameters (VerticalBars = 2, HorizontalBars = 0,
//   OverallWidthMm = 971, OverallHeightMm = 1055, Vale White, Bronze), returns
//   the exact untouched SketchUp 2027 mitred export (0.00 mm modification).
// - When parameters change, rebuilds the casement glazing lights using real
//   exported 20_1017 vertical ovolo glaze bars, 20_1010 horizontal transom
//   astragals, 20_1007 DGUs, 20_1006 mitred beads, and 20_1008 seals under
//   the animated casement leaf so hinges, exploded views, section cuts, and
//   the Left-to-Right Outliner work automatically.
//
// =============================================================================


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
        '20_1017'
    ]);

    const Na__DlParametric__HARDWARE_ASSET_IDS = new Set([
        '30_1001',
        '30_1002',
        '30_1003',
        '30_1004',
        '30_1005',
        '30_1006',
        '30_1007',
        '30_1008',
        '30_1009',
        '30_1010',
        '30_1011',
        '30_1012'
    ]);

    const Na__DlParametric__FINISH_LABELS = {
        'MAT310__Paint__ValeCard__ValeWhite'      : 'Vale White',
        'MAT311__Paint__ValeCard__Lichen'         : 'Vale Lichen',
        'MAT312__Paint__ValeCard__Anthracite'     : 'Vale Anthracite',
        'MAT301__Paint__FarrowAndBall__Ammonite'  : 'F&B Ammonite',
        'MAT303__Paint__FarrowAndBall__Mizzle'    : 'F&B Mizzle',
        'MAT304__Paint__FarrowAndBall__DownPipe'  : 'F&B Down Pipe',
        'MAT542__Timber__Accoya'                  : 'Natural Accoya',
        'MAT541__Timber__Sapele'                  : 'Stained Sapele',
        'MAT613__Metal__Ironmongery__Bronze'      : 'Bronze',
        'MAT612__Metal__Ironmongery__Brass'       : 'Unlacquered Brass',
        'MAT614__Metal__Ironmongery__SatinNickel' : 'Satin Nickel',
        'MAT615__Metal__Ironmongery__Chrome'      : 'Polished Chrome'
    };

    // Baseline CAD constants from Vale__DetailLibrary__FirstTestAsset__.skp (mm)
    const Na__DlParametric__BASE = Object.freeze({
        stageCentreX  : 1015.0,
        stageWidth    : 2030.0,
        openWidth     : 971.0,                                                  // <-- X = 529.5 .. 1500.5 between 44mm uprights
        openHeight    : 1055.0,                                                 // <-- Z = 530.0 .. 1585.0 between cill and headbeam
        cillTopZ      : 530.0,
        sashBottomZ   : 518.93,
        sightBottomZ  : 586.93,
        baseClearW    : 841.0,                                                  // <-- 3 x 263mm lights + 2 x 26mm vertical bars
        baseClearH    : 903.07,                                                 // <-- 1490.00 - 586.93
        basePaneW     : 263.0,
        baseVBarW     : 26.0,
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
    function Na__DlParametric__NormaliseParams(assemblyDoc, rawParams) {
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
        return merged;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Concise Human Summary of a Custom Parameter Set
    // ------------------------------------------------------------
    function Na__DlParametric__SummarizeParams(rawParams) {
        const p      = rawParams || {};
        const vBars  = Number.isFinite(Number(p.VerticalBars)) ? Math.max(0, Number(p.VerticalBars)) : 2;
        const hBars  = Math.max(0, Number(p.HorizontalBars) || 0);
        const pat    = String(p.GlazeBarPattern || 'grid');
        const barW   = Number(p.GlazeBarWidthMm) || 26;
        const winW   = Number(p.OverallWidthMm) || 971;
        const winH   = Number(p.OverallHeightMm) || 1055;
        const finish = Na__DlParametric__FINISH_LABELS[p.FrameFinishMat] || 'Vale White';

        let barTxt = 'Single Clear Pane';
        if (vBars > 0 || hBars > 0) {
            const panes = (vBars + 1) * (hBars + 1);
            const patLabel = pat === 'marginal'
                ? 'Marginal'
                : (pat === 'transom' ? 'Transom' : (hBars === 0 ? 'Light' : 'Georgian'));
            barTxt = panes + '-' + patLabel + ' (' + vBars + 'V x ' + hBars + 'H, ' + barW + 'mm)';
        }

        return barTxt + ' · ' + winW + 'x' + winH + ' mm · ' + finish;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Glaze Bar Division Solver
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Compute Sightline Bar Centre Positions Along One Axis
    // ------------------------------------------------------------
    function Na__DlParametric__SolveBarCentres(startMm, clearSpanMm, count, pattern, marginalMm, isVerticalAxis) {
        const n = Math.max(0, Math.floor(count || 0));
        if (n <= 0 || clearSpanMm <= 80) return [];

        const endMm = startMm + clearSpanMm;

        if (pattern === 'marginal') {
            const margin = Math.min(Math.max(65, Number(marginalMm) || 110), Math.floor(clearSpanMm * 0.32));
            if (n === 1) return [startMm + clearSpanMm * 0.5];
            const centres    = [startMm + margin, endMm - margin];
            const innerCount = n - 2;
            const innerSpan  = (endMm - margin) - (startMm + margin);
            for (let i = 1; i <= innerCount; i++) {
                centres.push((startMm + margin) + innerSpan * (i / (innerCount + 1)));
            }
            return centres.sort((a, b) => a - b);
        }

        if (pattern === 'transom' && !isVerticalAxis) {
            const transomZ = startMm + clearSpanMm * 0.70;
            if (n === 1) return [transomZ];
            const centres   = [transomZ];
            const lowerBars = n - 1;
            const lowerSpan = transomZ - startMm;
            for (let i = 1; i <= lowerBars; i++) {
                centres.push(startMm + lowerSpan * (i / (lowerBars + 1)));
            }
            return centres.sort((a, b) => a - b);
        }

        // Equal clear-pane division (matches CAD 3-light: clearW = (n+1)*paneW + n*barW)
        const out = [];
        for (let i = 1; i <= n; i++) {
            out.push(startMm + clearSpanMm * (i / (n + 1)));
        }
        return out;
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
        const defs = Na__DlParametric__DefaultParams(assemblyDoc);
        const geomKeys = ['GlazeBarPattern', 'VerticalBars', 'HorizontalBars', 'MarginalOffsetMm', 'GlazeBarWidthMm', 'OverallWidthMm', 'OverallHeightMm'];
        return geomKeys.every((k) => String(params[k]) === String(defs[k]));
    }
    // ------------------------------------------------------------


    // FUNCTION | Derive Parametric Detail Bundle Without Mutating SSOT Input
    // ------------------------------------------------------------
    function Na__DlParametric__ApplyToBundle(bundle, rawParams) {
        if (!bundle || bundle.tier !== 'assembly' || !Na__DlParametric__HasConfigurator(bundle.record)) {
            return bundle;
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
            const halfW      = W * 0.5;
            const stageW     = B.stageWidth + (W - B.openWidth);
            const stageScale = stageW / B.stageWidth;
            const stageX0    = B.stageCentreX - stageW * 0.5;

            const sashLeftX  = B.stageCentreX - halfW + 3.0;                    // <-- 532.5 at W = 971
            const sashRightX = B.stageCentreX + halfW - 3.0;                    // <-- 1497.5 at W = 971
            const sightX0    = sashLeftX + 62.0;                                // <-- 594.5 at W = 971
            const sightX1    = sashRightX - 62.0;                               // <-- 1435.5 at W = 971
            const clearW     = Math.max(160.0, sightX1 - sightX0);              // <-- 841.0 at W = 971

            const headBeamZ  = B.cillTopZ + H;                                  // <-- 1585.0 at H = 1055
            const topRailZ   = headBeamZ - 95.0;                                // <-- 1490.0 at H = 1055
            const clearH     = Math.max(160.0, topRailZ - B.sightBottomZ);      // <-- 903.07 at H = 1055
            const stileScaleZ = (H + 8.24) / B.baseStileH;

            // 1. Resize Outer Frame, Context & Sash Perimeter Members
            const keptNodes = [];
            const srcNodes  = derivedDoc.DetailAssembly__Record__Nodes || [];

            for (let i = 0; i < srcNodes.length; i++) {
                const n   = srcNodes[i];
                const ref = n.Node__RefValeId;

                // Strip baseline glazing panes and vertical bars so we rebuild exact custom divisions below
                if (ref === '20_1017' || ref === '20_1007' || ref === '20_1006' || ref === '20_1008') {
                    continue;
                }

                if (ref === '20_1001') {
                    n.Node__PositionSuMm = [Number(stageX0.toFixed(2)), 0.0, Number(headBeamZ.toFixed(2))];
                    n.Node__Scale        = [Number(stageScale.toFixed(5)), 1.0, 1.0];
                } else if (ref === '20_1002' || ref === '20_1012') {
                    n.Node__PositionSuMm = [Number(stageX0.toFixed(2)), 0.0, 460.0];
                    n.Node__Scale        = [Number(stageScale.toFixed(5)), 1.0, 1.0];
                } else if (ref === '20_1013') {
                    n.Node__PositionSuMm = [Number(stageX0.toFixed(2)), 0.0, 0.0];
                    n.Node__Scale        = [Number(stageScale.toFixed(5)), 1.0, 1.0];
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
                    n.Node__Scale        = [Number((W / B.openWidth).toFixed(5)), 1.0, Number((H / B.openHeight).toFixed(5))];
                } else if (ref === '30_1012') {
                    const isTopHinge = n.Node__Uid.endsWith('-01');
                    n.Node__PositionSuMm = [
                        Number((B.stageCentreX - halfW + 6.0).toFixed(2)),
                        3.0,
                        Number((isTopHinge ? Math.max(740.0, headBeamZ - 202.83) : 618.93).toFixed(2))
                    ];
                } else if (ref === '30_1002') {
                    const isLeftHinge = n.Node__Uid.endsWith('-01');
                    n.Node__PositionSuMm = [
                        Number((isLeftHinge ? (B.stageCentreX - halfW + 100.0) : (B.stageCentreX + halfW - 200.0)).toFixed(2)),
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
                    n.Node__Scale = [isRightStile ? -1.0 : 1.0, 1.0, Number(stileScaleZ.toFixed(5))];
                } else if (ref === '20_1005' || ref === '20_1015') {
                    n.Node__PositionSuMm = [Number(sightX0.toFixed(2)), 0.0, Number(topRailZ.toFixed(2))];
                    n.Node__Scale        = [Number((clearW / B.baseClearW).toFixed(5)), 1.0, 1.0];
                } else if (ref === '20_1016') {
                    n.Node__PositionSuMm = [Number(sightX0.toFixed(2)), 0.0, B.sashBottomZ];
                    n.Node__Scale        = [Number((clearW / B.baseClearW).toFixed(5)), 1.0, 1.0];
                }

                keptNodes.push(n);
            }

            // 2. Keep Hinge Pivot Coordinates Locked to Resized Frame
            const joints = (derivedDoc.DetailAssembly__Record__Kinematics && derivedDoc.DetailAssembly__Record__Kinematics.Kinematics__Joints) || [];
            for (let j = 0; j < joints.length; j++) {
                const jnt = joints[j];
                if (Math.abs(jnt.Joint__AxisSuVector[2]) > 0.7) {
                    jnt.Joint__PivotPointSuMm = [Number((B.stageCentreX - halfW + 6.0).toFixed(2)), 3.0, Number((B.cillTopZ + H * 0.58).toFixed(2))];
                } else {
                    jnt.Joint__PivotPointSuMm = [B.stageCentreX, 3.0, Number((headBeamZ - 6.0).toFixed(2))];
                }
            }

            // 3. Inject Vertical Ovolo Glaze Bars (20_1017), Divided Lights (20_1007/1006/1008) & Horizontal Bars (20_1010)
            const casementUid = cfg.Configurator__CasementNodeUid || 'GRP-02-SIDEHUNGCASEMENTLE';
            const vBarRef     = cfg.Configurator__VerticalBarRefId || '20_1017';
            const hBarRef     = cfg.Configurator__HorizontalBarRefId || '20_1010';
            const barW        = Number(params.GlazeBarWidthMm) || 26;
            const vCount      = Math.max(0, Number(params.VerticalBars) || 0);
            const hCount      = Math.max(0, Number(params.HorizontalBars) || 0);
            const pattern     = String(params.GlazeBarPattern || 'grid');
            const marginalMm  = Number(params.MarginalOffsetMm) || 110;

            let vLeftEdges = [];
            if (vCount > 0 && pattern === 'grid') {
                // Exact Vale joinery division: equal clear glass widths separated by barW bars
                const paneW = (clearW - vCount * barW) / (vCount + 1);
                for (let v = 1; v <= vCount; v++) {
                    vLeftEdges.push(sightX0 + v * paneW + (v - 1) * barW);
                }
            } else {
                const vCentres = Na__DlParametric__SolveBarCentres(sightX0, clearW, vCount, pattern, marginalMm, true);
                vLeftEdges = vCentres.map((cx) => cx - barW * 0.5);
            }

            for (let v = 0; v < vLeftEdges.length; v++) {
                const idxStr = String(v + 1).padStart(2, '0');
                const xBar   = vLeftEdges[v];
                keptNodes.push({
                    Node__Uid             : 'PRT-20_1017-' + idxStr,
                    Node__ParentUid       : casementUid,
                    Node__Kind            : 'ComponentInstance',
                    Node__RefValeId       : vBarRef,
                    Node__Label           : 'Vertical Ovolo Glazebar ' + idxStr + ' (' + barW + 'mm)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : [Number(xBar.toFixed(2)), 0.0, B.sightBottomZ],
                    Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                    Node__Scale           : [Number((barW / B.baseVBarW).toFixed(5)), 1.0, Number((clearH / B.baseClearH).toFixed(5))],
                    Node__ExplodeOffsetMm : [Number(((xBar - B.stageCentreX) * 0.18).toFixed(1)), -380.0, 0.0]
                });
            }

            // Build divided glazing bay intervals [bayStart, bayEnd]
            const bayBounds = [sightX0];
            for (let v = 0; v < vLeftEdges.length; v++) {
                bayBounds.push(vLeftEdges[v], vLeftEdges[v] + barW);
            }
            bayBounds.push(sightX1);

            let lightIdx = 0;
            for (let b = 0; b < bayBounds.length; b += 2) {
                const bx0   = bayBounds[b];
                const bx1   = bayBounds[b + 1];
                const bayW  = Math.max(40.0, bx1 - bx0);
                lightIdx += 1;
                const idxStr = String(lightIdx).padStart(2, '0');
                const sx     = Number((bayW / B.basePaneW).toFixed(5));
                const sz     = Number((clearH / B.baseClearH).toFixed(5));
                const exX    = Number((((bx0 + bx1) * 0.5 - B.stageCentreX) * 0.22).toFixed(1));

                keptNodes.push(
                    {
                        Node__Uid             : 'PRT-20_1007-' + idxStr,
                        Node__ParentUid       : casementUid,
                        Node__Kind            : 'ComponentInstance',
                        Node__RefValeId       : '20_1007',
                        Node__Label           : '20mm Double Glazed Unit ' + idxStr,
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [Number(bx0.toFixed(2)), 0.0, B.sightBottomZ],
                        Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                        Node__Scale           : [sx, 1.0, sz],
                        Node__ExplodeOffsetMm : [exX, -520.0, 0.0]
                    },
                    {
                        Node__Uid             : 'PRT-20_1006-' + idxStr,
                        Node__ParentUid       : casementUid,
                        Node__Kind            : 'ComponentInstance',
                        Node__RefValeId       : '20_1006',
                        Node__Label           : 'Mitred Ovolo Glazing Bead ' + idxStr,
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [Number(bx0.toFixed(2)), 0.0, B.sightBottomZ],
                        Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                        Node__Scale           : [sx, 1.0, sz],
                        Node__ExplodeOffsetMm : [exX, 180.0, 0.0]
                    },
                    {
                        Node__Uid             : 'PRT-20_1008-' + idxStr,
                        Node__ParentUid       : casementUid,
                        Node__Kind            : 'ComponentInstance',
                        Node__RefValeId       : '20_1008',
                        Node__Label           : 'Perimeter Glazing Seal ' + idxStr,
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [Number(bx0.toFixed(2)), 0.0, B.sightBottomZ],
                        Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                        Node__Scale           : [sx, 1.0, sz],
                        Node__ExplodeOffsetMm : [exX, -640.0, 0.0]
                    }
                );
            }

            // Optional Horizontal Transom / Georgian Astragal Bars (20_1010, seated in Y = 9.1..64.9 mm sash plane)
            const hCentres = Na__DlParametric__SolveBarCentres(B.sightBottomZ, clearH, hCount, pattern, marginalMm, false);
            for (let h = 0; h < hCentres.length; h++) {
                const idxStr = String(h + 1).padStart(2, '0');
                keptNodes.push({
                    Node__Uid             : 'CMP-GLAZEBAR-H-' + idxStr,
                    Node__ParentUid       : casementUid,
                    Node__Kind            : 'ComponentInstance',
                    Node__RefValeId       : hBarRef,
                    Node__Label           : 'Horizontal Ovolo Transom Bar ' + idxStr + ' (' + barW + 'mm)',
                    Node__Quantity        : 1,
                    Node__PositionSuMm    : [Number(sightX0.toFixed(2)), 9.1, Number(hCentres[h].toFixed(2))],
                    Node__RotationSuDeg   : [0.0, 0.0, 0.0],
                    Node__Scale           : [Number((clearW / 1000.0).toFixed(5)), 0.996, Number((barW / 22.0).toFixed(5))],
                    Node__ExplodeOffsetMm : [0.0, -395.0, 0.0]
                });
            }

            derivedDoc.DetailAssembly__Record__Nodes = keptNodes;
        }

        // 4. Apply Joinery Paint/Stain & Ironmongery Finish Material Swaps on Derived Assets
        const frameMat = params.FrameFinishMat;
        const hardMat  = params.HardwareFinishMat;
        const paintSrc = new Set(['MAT310__Paint__ValeCard__ValeWhite']);
        const metalSrc = new Set(['MAT612__Metal__Ironmongery__Brass', 'MAT613__Metal__Ironmongery__Bronze']);

        if (frameMat && frameMat !== 'MAT310__Paint__ValeCard__ValeWhite') {
            Na__DlParametric__JOINERY_ASSET_IDS.forEach((aid) => {
                if (derivedAsst[aid]) {
                    Na__DlParametric__OverrideAssetMaterial(derivedAsst[aid], paintSrc, frameMat);
                }
            });
        }

        const defaultHardMat = (Na__DlParametric__DefaultParams(bundle.record).HardwareFinishMat) || 'MAT613__Metal__Ironmongery__Bronze';
        if (hardMat && hardMat !== defaultHardMat) {
            Na__DlParametric__HARDWARE_ASSET_IDS.forEach((aid) => {
                if (derivedAsst[aid]) {
                    Na__DlParametric__OverrideAssetMaterial(derivedAsst[aid], metalSrc, hardMat);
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

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlParametric__HasConfigurator,
        Na__DlParametric__DefaultParams,
        Na__DlParametric__NormaliseParams,
        Na__DlParametric__SummarizeParams,
        Na__DlParametric__ApplyToBundle
    };

// endregion -------------------------------------------------------------------
