// =============================================================================
// VALEVISION DETAIL LIBRARY - PARAMETRIC CAST RAINWATER SYSTEM ENGINE
// =============================================================================
//
// FILE       : Na__DetailLibrary__RainwaterBuilder__.js
// NAMESPACE  : Na__DlRainwater
// MODULE     : Feature - CustomConfigurator (Rainwater Pipe & Hopper Engine)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Derive a non-destructive custom 3D Detail Bundle for the
//              Configurable Cast Aluminium Rainwater Pipe & Hopper System
//              (53_1001) by composing approved SketchUp CAD components
//              (52_1001..52_1020) coaxially for any drop height, bore size,
//              hopper head, cill/plinth offset elbow, cill elevation, bracket
//              pattern and spacing, bottom discharge termination, and paint or
//              bolt finish
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - Never mutates the canonical SSOT bundle in memory or on disk.
// - All 3D geometry comes directly from the approved 52_1001..52_1020 SketchUp
//   component meshes; bracket stand-off necks and top socketed pipes stretch
//   purely along their straight uniform shank so cast collars, astragal rings,
//   domed caps, and bolts stay 100% distortion-free.
// - Supports both straight-wall elevations (Hopper 52_1001..52_1003 or Domed
//   Cap) and 45-degree external corner runs (Hopper 52_1004 + Corner V-Bracket
//   52_1007) via a unified outward-normal vector formulation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Engineering Constants & Component Geometry Tables (SketchUp mm)
// -----------------------------------------------------------------------------

    const Na__DlRainwater__SQRT1_2 = Math.SQRT1_2;

    const Na__DlRainwater__FINISH_LABELS = Object.freeze({
        'MAT310__Paint__ValeCard__ValeWhite'       : 'Vale White',
        'MAT311__Paint__ValeCard__Lichen'          : 'Vale Lichen',
        'MAT312__Paint__ValeCard__Anthracite'      : 'Vale Anthracite',
        'MAT301__Paint__Farrow&Ball__Ammonite'     : 'F&B Ammonite',
        'MAT303__Paint__Farrow&Ball__Mizzle'       : 'F&B Mizzle',
        'MAT304__Paint__Farrow&Ball__Down Pipe'    : 'F&B Down Pipe',
        'MAT301__Paint__FarrowAndBall__Ammonite'   : 'F&B Ammonite',
        'MAT303__Paint__FarrowAndBall__Mizzle'     : 'F&B Mizzle',
        'MAT304__Paint__FarrowAndBall__DownPipe'   : 'F&B Down Pipe',
        'MAT616__Metal__Ironmongery__BrushedSteel' : 'Brushed Steel',
        'MAT613__Metal__Ironmongery__Bronze'       : 'Aged Bronze',
        'MAT612__Metal__Ironmongery__Brass'        : 'Unlacquered Brass',
        'MAT614__Metal__Ironmongery__SatinNickel'  : 'Satin Nickel',
        'MAT615__Metal__Ironmongery__Chrome'       : 'Polished Chrome',
        'MAT617__Metal__Ironmongery__SatinChrome'  : 'Satin Chrome'
    });

    const Na__DlRainwater__HOPPER_SPECS = Object.freeze({
        '52_1001' : {
            valeId       : '52_1001',
            label        : '3" Standard Rectangular Cast Hopper Head',
            shortLabel   : 'Rect Hopper',
            heightMm     : 377.0,
            pipeClDistMm : 75.0,
            isCorner     : false
        },
        '52_1002' : {
            valeId       : '52_1002',
            label        : '3" Vale Serpentine Cast Hopper Head (220mm Standard)',
            shortLabel   : 'Serpentine 220',
            heightMm     : 345.5,
            pipeClDistMm : 89.0,
            isCorner     : false
        },
        '52_1003' : {
            valeId       : '52_1003',
            label        : '3" Vale Serpentine Cast Hopper Head (275mm Deep)',
            shortLabel   : 'Serpentine Deep',
            heightMm     : 345.5,
            pipeClDistMm : 144.0,
            isCorner     : false
        },
        '52_1004' : {
            valeId       : '52_1004',
            label        : '3" Vale 45-Degree External Corner Cast Hopper Head',
            shortLabel   : '45° Corner Hopper',
            heightMm     : 331.0,
            pipeClDistMm : 125.71,                                              // <-- sqrt(88.89^2 + 88.89^2) along -45 deg bisector
            outletXyMm   : [-88.89, -88.89],
            isCorner     : true
        },
        'none' : {
            valeId       : null,
            label        : 'Domed Top Cap (No Hopper)',
            shortLabel   : 'Domed Cap',
            heightMm     : 0.0,
            pipeClDistMm : null,                                                // <-- Uses pipe bore's natural stand-off (139mm 3" / 125.04mm 2.5")
            isCorner     : false
        }
    });

    const Na__DlRainwater__BORE_SPECS = Object.freeze({
        '3in' : {
            label            : '3"',
            barrelRef        : '52_1019',
            topCapPipeRef    : '52_1012',
            topCapLocalCl    : 48.25,
            defaultStandOff  : 139.0,
            singleBendRef    : '52_1013',
            singleBendH      : 234.06,
            singleBendThrow  : 80.0,
            doubleBendRef    : '52_1014',
            doubleBendH      : 256.34,
            doubleBendThrow  : 130.2,
            bendTopLocalCl   : 48.25,
            bracket90Ref     : '52_1005',
            bracket146Ref    : '52_1006',
            bracketBaseCl    : 139.0,
            bracketSplitY    : -50.0,
            bracketMinCl     : 68.0,
            bracketH         : 65.5,
            flushCollarRef   : '52_1008',
            flushCollarCl    : 48.25,
            cornerBracketRef : '52_1007',
            cornerBracketCl  : 75.0,
            shoeRef          : '52_1015',
            shoeH            : 177.0,
            shoeLocalCl      : 75.0,
            shoeScaleXy      : 1.0
        },
        '2p5in' : {
            label            : '2.5"',
            barrelRef        : '52_1020',
            topCapPipeRef    : '52_1016',
            topCapLocalCl    : 41.5,
            defaultStandOff  : 125.04,
            singleBendRef    : '52_1017',
            singleBendH      : 204.39,
            singleBendThrow  : 62.0,
            doubleBendRef    : '52_1018',
            doubleBendH      : 223.43,
            doubleBendThrow  : 105.2,
            bendTopLocalCl   : 41.5,
            bracket90Ref     : '52_1009',
            bracket146Ref    : '52_1010',
            bracketBaseCl    : 125.04,
            bracketSplitY    : -45.0,
            bracketMinCl     : 60.0,
            bracketH         : 67.0,
            flushCollarRef   : '52_1008',
            flushCollarCl    : 48.25,
            cornerBracketRef : '52_1007',
            cornerBracketCl  : 75.0,
            shoeRef          : '52_1015',
            shoeH            : 177.0,
            shoeLocalCl      : 75.0,
            shoeScaleXy      : 0.8793                                           // <-- 67.0 / 76.2 proportional fit for 2.5" bore
        }
    });

    const Na__DlRainwater__OFFSET_LABELS = Object.freeze({
        straight     : 'Straight',
        single_sbend : 'Single S-Bend',
        double_sbend : 'Double S-Bend',
        cill_bypass  : 'Cill Bypass'
    });

    const Na__DlRainwater__PAINT_SOURCE_MATS = new Set([
        'MAT310__Paint__ValeCard__ValeWhite',
        'MAT311__Paint__ValeCard__Lichen',
        'MAT312__Paint__ValeCard__Anthracite',
        'MAT301__Paint__Farrow&Ball__Ammonite',
        'MAT303__Paint__Farrow&Ball__Mizzle',
        'MAT304__Paint__Farrow&Ball__Down Pipe',
        'MAT301__Paint__FarrowAndBall__Ammonite',
        'MAT303__Paint__FarrowAndBall__Mizzle',
        'MAT304__Paint__FarrowAndBall__DownPipe'
    ]);

    const Na__DlRainwater__BOLT_SOURCE_MATS = new Set([
        'MAT616__Metal__Ironmongery__BrushedSteel',
        'MAT613__Metal__Ironmongery__Bronze',
        'MAT612__Metal__Ironmongery__Brass',
        'MAT614__Metal__Ironmongery__SatinNickel',
        'MAT615__Metal__Ironmongery__Chrome',
        'MAT617__Metal__Ironmongery__SatinChrome'
    ]);

    const Na__DlRainwater__CILL_BAND_CLEAR_MM = 150.0;                          // <-- Clear vertical pass past a projecting stone cill band

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Parameter Detection, Normalisation & Concise Summary
// -----------------------------------------------------------------------------

    // FUNCTION | Detect Whether an Assembly Uses the Rainwater Parametric Engine
    // ------------------------------------------------------------
    function Na__DlRainwater__IsRainwaterAssembly(assemblyDoc) {
        const cfg = assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator;
        return Boolean(cfg && cfg.Configurator__Enabled === true && cfg.Configurator__EngineType === 'RainwaterSystemParametric');
    }
    // ------------------------------------------------------------


    // FUNCTION | Detect Whether a Raw Parameter Object Belongs to Rainwater
    // ------------------------------------------------------------
    function Na__DlRainwater__IsRainwaterParams(rawParams) {
        if (!rawParams || typeof rawParams !== 'object') return false;
        return ('HopperStyle' in rawParams)
            || ('PipeSize' in rawParams)
            || ('OffsetStyle' in rawParams)
            || ('CillHeightMm' in rawParams)
            || ('BracketSpacingMm' in rawParams);
    }
    // ------------------------------------------------------------


    // FUNCTION | Clamp and Normalise Rainwater Parameters Against Schema Rules
    // ------------------------------------------------------------
    function Na__DlRainwater__NormaliseParams(assemblyDoc, rawParams) {
        const cfg  = (assemblyDoc && assemblyDoc.DetailAssembly__Record__Configurator) || {};
        const defs = cfg.Configurator__Parameters || [];

        const baseDefaults = {
            OverallHeightMm   : 2400,
            PipeSize          : '3in',
            HopperStyle       : '52_1003',
            OffsetStyle       : 'single_sbend',
            CillHeightMm      : 750,
            BracketStyle      : 'standoff_90',
            BracketSpacingMm  : 750,
            BottomTermination : 'shoe',
            PaintFinishMat    : 'MAT310__Paint__ValeCard__ValeWhite',
            BoltFinishMat     : 'MAT616__Metal__Ironmongery__BrushedSteel'
        };
        for (let i = 0; i < defs.length; i++) {
            const p = defs[i];
            if (p && p.Param__Key) baseDefaults[p.Param__Key] = p.Param__Default;
        }

        const merged = Object.assign({}, baseDefaults, rawParams || {});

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

        // Enforce physically coherent bounds for CillHeightMm relative to OverallHeightMm
        const hopper = Na__DlRainwater__HOPPER_SPECS[merged.HopperStyle] || Na__DlRainwater__HOPPER_SPECS['52_1003'];
        const bore   = Na__DlRainwater__BORE_SPECS[merged.PipeSize] || Na__DlRainwater__BORE_SPECS['3in'];
        const shoeH  = merged.BottomTermination === 'shoe' ? bore.shoeH : 0.0;
        const maxTop = merged.OverallHeightMm - hopper.heightMm - 320;
        const minBot = Math.max(300, Math.round(shoeH + (merged.OffsetStyle === 'cill_bypass' ? 460 : 120)));
        if (merged.CillHeightMm > maxTop) merged.CillHeightMm = Math.max(minBot, Math.round(maxTop));
        if (merged.CillHeightMm < minBot) merged.CillHeightMm = minBot;

        return merged;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Concise Human Summary of a Rainwater Parameter Set
    // ------------------------------------------------------------
    function Na__DlRainwater__SummarizeParams(rawParams) {
        const p      = rawParams || {};
        const bore   = Na__DlRainwater__BORE_SPECS[p.PipeSize] || Na__DlRainwater__BORE_SPECS['3in'];
        const hopper = Na__DlRainwater__HOPPER_SPECS[p.HopperStyle] || Na__DlRainwater__HOPPER_SPECS['52_1003'];
        const hMm    = Number(p.OverallHeightMm) || 2400;
        const offKey = String(p.OffsetStyle || 'single_sbend');
        const offLbl = Na__DlRainwater__OFFSET_LABELS[offKey] || 'Straight';
        const offTxt = offKey === 'straight'
            ? 'Straight'
            : (offLbl + ' (' + (Number(p.CillHeightMm) || 750) + 'mm Cill)');
        const finLbl = Na__DlRainwater__FINISH_LABELS[p.PaintFinishMat] || 'Vale White';

        return bore.label + ' ' + hopper.shortLabel + ' · ' + hMm + 'mm · ' + offTxt + ' · ' + finLbl;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Geometry Helpers (Neck Stretch, Top-Cap Trim, Finish Swap)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Swap Paint & Bolt Face Materials on a Cloned Asset Record
    // ------------------------------------------------------------
    function Na__DlRainwater__ApplyFinishesToAsset(assetDoc, paintMat, boltMat) {
        if (!assetDoc) return;
        const geom = assetDoc.DetailAsset__Record__Geometry3d;
        if (!geom || !Array.isArray(geom.Geometry__Faces)) return;

        for (let i = 0; i < geom.Geometry__Faces.length; i++) {
            const face = geom.Geometry__Faces[i];
            if (!face || !face.Face__Material) continue;
            if (paintMat && Na__DlRainwater__PAINT_SOURCE_MATS.has(face.Face__Material)) {
                face.Face__Material = paintMat;
            } else if (boltMat && Na__DlRainwater__BOLT_SOURCE_MATS.has(face.Face__Material)) {
                face.Face__Material = boltMat;
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | 1-Axis Stretch Stand-Off Bracket Neck (Flush Backplate)
    // ------------------------------------------------------------
    // Keeps backplate & wall bolts anchored at Y = 0 and shifts collar + boss +
    // clamping ears rigidly so the collar wraps targetStandOffMm cleanly.
    // ------------------------------------------------------------
    function Na__DlRainwater__BuildFittedBracketAsset(baseAssetDoc, baseStandOffMm, targetStandOffMm, splitYMm) {
        if (!baseAssetDoc) return null;
        const deltaY = -(targetStandOffMm - baseStandOffMm);
        if (Math.abs(deltaY) < 0.05) return baseAssetDoc;

        const cloned = JSON.parse(JSON.stringify(baseAssetDoc));
        const geom   = cloned.DetailAsset__Record__Geometry3d;
        if (!geom) return cloned;

        const shiftY = (yVal) => (yVal < splitYMm ? Number((yVal + deltaY).toFixed(3)) : yVal);

        const verts = geom.Geometry__VerticesMm || [];
        for (let i = 0; i < verts.length; i++) {
            verts[i][1] = shiftY(verts[i][1]);
        }

        const edges = geom.Geometry__Edges || [];
        for (let i = 0; i < edges.length; i++) {
            const ed = edges[i];
            if (!ed) continue;
            if (ed.Edge__StartMm) ed.Edge__StartMm[1] = shiftY(ed.Edge__StartMm[1]);
            if (ed.Edge__EndMm)   ed.Edge__EndMm[1]   = shiftY(ed.Edge__EndMm[1]);
        }
        return cloned;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | 1-Axis Stretch Socketed Top-Cap Pipe (Distortion-Free Cap)
    // ------------------------------------------------------------
    // Preserves the top collar and domed cap (Z >= 820mm) at exact 1:1 while
    // mapping the lower plain vertical barrel [0..820mm] to [0..targetLen - 180].
    // ------------------------------------------------------------
    function Na__DlRainwater__BuildSizedTopCapPipeAsset(baseAssetDoc, targetLenMm) {
        if (!baseAssetDoc) return null;
        const safeLen = Math.max(220.0, Number(targetLenMm) || 1000.0);
        if (Math.abs(safeLen - 1000.0) < 0.25) return baseAssetDoc;

        const cloned   = JSON.parse(JSON.stringify(baseAssetDoc));
        const geom     = cloned.DetailAsset__Record__Geometry3d;
        if (!geom) return cloned;

        const capZoneH = 180.0;
        const splitZ   = 1000.0 - capZoneH;                                     // <-- 820.0 mm
        const newBodyH = safeLen - capZoneH;
        const dZ       = safeLen - 1000.0;

        const mapZ = (zVal) => {
            if (zVal >= splitZ) return Number((zVal + dZ).toFixed(3));
            return Number(((zVal / splitZ) * newBodyH).toFixed(3));
        };

        const verts = geom.Geometry__VerticesMm || [];
        for (let i = 0; i < verts.length; i++) {
            verts[i][2] = mapZ(verts[i][2]);
        }

        const edges = geom.Geometry__Edges || [];
        for (let i = 0; i < edges.length; i++) {
            const ed = edges[i];
            if (!ed) continue;
            if (ed.Edge__StartMm) ed.Edge__StartMm[2] = mapZ(ed.Edge__StartMm[2]);
            if (ed.Edge__EndMm)   ed.Edge__EndMm[2]   = mapZ(ed.Edge__EndMm[2]);
        }
        return cloned;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Distribute Wall Brackets Evenly Along a Vertical Pipe Span
    // ------------------------------------------------------------
    function Na__DlRainwater__SolveBracketZPositions(zBot, zTop, bracketH, maxSpacingMm, marginBotMm, marginTopMm) {
        const spanLen = zTop - zBot;
        if (spanLen < 190.0) return [];

        const zMin = zBot + marginBotMm;
        const zMax = zTop - marginTopMm - bracketH;
        if (zMax < zMin - 15.0) {
            // Very tight span: fit one centred bracket if there is at least 110mm clear
            const midZ = zBot + (spanLen - bracketH) * 0.5;
            return (midZ >= zBot + 35.0 && (midZ + bracketH) <= zTop - 35.0) ? [Number(midZ.toFixed(2))] : [];
        }
        if (zMax <= zMin) {
            return [Number(((zMin + zMax) * 0.5).toFixed(2))];
        }

        const usable    = zMax - zMin;
        const rawCount  = Math.max(1, Math.ceil(spanLen / Math.max(450, maxSpacingMm)));
        const maxNoClsh = Math.max(1, Math.floor(usable / (bracketH + 75.0)) + 1);
        const count     = Math.min(rawCount, maxNoClsh);

        if (count === 1) {
            return [Number(((zMin + zMax) * 0.5).toFixed(2))];
        }

        const out = [];
        for (let i = 0; i < count; i++) {
            const frac = i / (count - 1);
            out.push(Number((zMin + usable * frac).toFixed(2)));
        }
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Non-Destructive Rainwater Bundle Builder
// -----------------------------------------------------------------------------

    // FUNCTION | Derive Complete Parametric Rainwater Detail Bundle
    // ------------------------------------------------------------
    function Na__DlRainwater__ApplyToBundle(rawBundle, rawParams) {
        const params      = Na__DlRainwater__NormaliseParams(rawBundle.record, rawParams);
        const derivedDoc  = JSON.parse(JSON.stringify(rawBundle.record));
        const derivedAsst = JSON.parse(JSON.stringify(rawBundle.assets || {}));

        const bore   = Na__DlRainwater__BORE_SPECS[params.PipeSize] || Na__DlRainwater__BORE_SPECS['3in'];
        const hopper = Na__DlRainwater__HOPPER_SPECS[params.HopperStyle] || Na__DlRainwater__HOPPER_SPECS['52_1003'];

        const totalH   = params.OverallHeightMm;
        const isCorner = Boolean(hopper.isCorner);
        const rotZDeg  = isCorner ? -45.0 : 0.0;
        const dirX     = isCorner ? -Na__DlRainwater__SQRT1_2 : 0.0;
        const dirY     = isCorner ? -Na__DlRainwater__SQRT1_2 : -1.0;

        // Helper: compute instance XY so its local pipe CL (0, -localClDist) lands on (px, py)
        const placeAtCl = (px, py, localClDist, useFlip180) => {
            const sign = useFlip180 ? -1.0 : 1.0;
            return [
                Number((px - dirX * sign * localClDist).toFixed(2)),
                Number((py - dirY * sign * localClDist).toFixed(2))
            ];
        };

        // 1. Upper pipe centreline (driven by Hopper outlet or natural bore stand-off)
        const upperStandOff = hopper.pipeClDistMm !== null ? hopper.pipeClDistMm : bore.defaultStandOff;
        const upperPipeX    = isCorner ? hopper.outletXyMm[0] : 0.0;
        const upperPipeY    = isCorner ? hopper.outletXyMm[1] : -upperStandOff;

        // 2. Resolve vertical elevation zones (Z = 0 ground up to Z = totalH)
        const hasShoe       = params.BottomTermination === 'shoe';
        const pipeBaseZ     = hasShoe ? bore.shoeH : 0.0;
        const hopperBotZ    = hopper.valeId ? Number((totalH - hopper.heightMm).toFixed(2)) : totalH;

        const offStyle      = params.OffsetStyle;
        const hasOffset     = offStyle !== 'straight';
        const isDouble      = offStyle === 'double_sbend';
        const isBypass      = offStyle === 'cill_bypass';

        const bendRef       = isDouble ? bore.doubleBendRef : bore.singleBendRef;
        const bendH         = isDouble ? bore.doubleBendH : bore.singleBendH;
        const bendThrow     = isDouble ? bore.doubleBendThrow : bore.singleBendThrow;
        const bendLabel     = bore.label + (isDouble ? ' Double Offset S-Bend' : ' Single Offset S-Bend');

        const lowerPipeX    = (hasOffset && !isBypass) ? Number((upperPipeX + dirX * bendThrow).toFixed(2)) : upperPipeX;
        const lowerPipeY    = (hasOffset && !isBypass) ? Number((upperPipeY + dirY * bendThrow).toFixed(2)) : upperPipeY;
        const bypassPipeX   = Number((upperPipeX + dirX * bendThrow).toFixed(2));
        const bypassPipeY   = Number((upperPipeY + dirY * bendThrow).toFixed(2));

        // 3. Apply chosen Paint & Bolt finishes across all pre-hydrated rainwater assets
        Object.keys(derivedAsst).forEach((id) => {
            if (id.startsWith('52_')) {
                Na__DlRainwater__ApplyFinishesToAsset(derivedAsst[id], params.PaintFinishMat, params.BoltFinishMat);
            }
        });

        // 4. Resolve bracket asset (and 1-axis neck-fit stand-off brackets so backplates sit flush)
        let effBracketStyle = isCorner ? 'corner_v' : params.BracketStyle;
        if (!isCorner && effBracketStyle === 'corner_v') effBracketStyle = 'standoff_90';

        let bracketAssetRef = bore.bracket90Ref;
        let bracketLocalCl  = bore.bracketBaseCl;
        let bracketLabel    = bore.label + ' Stand-Off Wall Bracket (90mm)';
        let bracketScaleXy  = 1.0;

        if (effBracketStyle === 'corner_v') {
            bracketAssetRef = bore.cornerBracketRef;
            bracketLocalCl  = bore.cornerBracketCl;
            bracketLabel    = '3" 90-Degree External Corner V-Bracket';
            bracketScaleXy  = params.PipeSize === '2p5in' ? bore.shoeScaleXy : 1.0;
        } else if (effBracketStyle === 'eared_flush') {
            bracketAssetRef = bore.flushCollarRef;
            bracketLocalCl  = bore.flushCollarCl;
            bracketLabel    = 'Flush Eared Double-Astragal Pipe Collar';
            bracketScaleXy  = params.PipeSize === '2p5in' ? bore.shoeScaleXy : 1.0;
        } else {
            const isWide    = effBracketStyle === 'standoff_146';
            const rawBrkRef = isWide ? bore.bracket146Ref : bore.bracket90Ref;
            bracketLabel    = bore.label + (isWide ? ' Stand-Off Masonry Bracket (146mm)' : ' Stand-Off Wall Bracket (90mm)');
            const fittedCl  = Math.max(bore.bracketMinCl, upperStandOff);
            if (Math.abs(fittedCl - bore.bracketBaseCl) >= 0.5 && derivedAsst[rawBrkRef]) {
                const dynId = rawBrkRef + '__FIT_' + Math.round(fittedCl);
                derivedAsst[dynId] = Na__DlRainwater__BuildFittedBracketAsset(
                    derivedAsst[rawBrkRef],
                    bore.bracketBaseCl,
                    fittedCl,
                    bore.bracketSplitY
                );
                bracketAssetRef = dynId;
                bracketLocalCl  = fittedCl;
            } else {
                bracketAssetRef = rawBrkRef;
                bracketLocalCl  = bore.bracketBaseCl;
            }
        }

        // 5. Build dynamic scene node graph cleanly from bottom to top
        const nodes = [];
        const addNode = (uid, refValeId, label, pos, rotDeg, scale, explode) => {
            nodes.push({
                Node__Uid             : uid,
                Node__ParentUid       : null,
                Node__Kind            : 'ComponentInstance',
                Node__RefValeId       : refValeId,
                Node__Label           : label,
                Node__Quantity        : 1,
                Node__PositionSuMm    : pos,
                Node__RotationSuDeg   : rotDeg,
                Node__Scale           : scale,
                Node__ExplodeOffsetMm : explode
            });
        };

        // 5A. Bottom Discharge Shoe (when fitted)
        if (hasShoe && derivedAsst[bore.shoeRef]) {
            const shoeClEff = bore.shoeLocalCl * bore.shoeScaleXy;
            const shoeXy    = placeAtCl(lowerPipeX, lowerPipeY, shoeClEff, false);
            addNode(
                'RWP-SHOE-01',
                bore.shoeRef,
                bore.label + ' Eared Cast Rainwater Discharge Shoe',
                [shoeXy[0], shoeXy[1], 0.0],
                [0.0, 0.0, rotZDeg],
                [bore.shoeScaleXy, bore.shoeScaleXy, 1.0],
                [Number((dirX * 85.0).toFixed(1)), Number((dirY * 85.0).toFixed(1)), -120.0]
            );
        }

        // 5B. Vertical Pipe Runs & S-Bend Elbows
        const bracketSpans = [];                                                // <-- { z0, z1, px, py, tag, mBot, mTop }
        let bendMidZ       = null;
        let bendAnchorXy   = [upperPipeX, upperPipeY];

        if (!hasOffset) {
            // Single uninterrupted vertical pipe span from shoe/ground to hopper/domed cap
            const pipeLen = Math.max(220.0, hopperBotZ - pipeBaseZ);
            if (!hopper.valeId && derivedAsst[bore.topCapPipeRef]) {
                const capId = bore.topCapPipeRef + '__LEN_' + Math.round(pipeLen);
                derivedAsst[capId] = Na__DlRainwater__BuildSizedTopCapPipeAsset(derivedAsst[bore.topCapPipeRef], pipeLen);
                const capXy = placeAtCl(upperPipeX, upperPipeY, bore.topCapLocalCl, false);
                addNode(
                    'RWP-PIPE-MAIN',
                    capId,
                    bore.label + ' Socketed Top Downpipe (' + Math.round(pipeLen) + 'mm)',
                    [capXy[0], capXy[1], Number(pipeBaseZ.toFixed(2))],
                    [0.0, 0.0, rotZDeg],
                    [1.0, 1.0, 1.0],
                    [0.0, 0.0, 0.0]
                );
            } else {
                addNode(
                    'RWP-PIPE-MAIN',
                    bore.barrelRef,
                    bore.label + ' Cast Downpipe Barrel (' + Math.round(pipeLen) + 'mm)',
                    [upperPipeX, upperPipeY, Number(pipeBaseZ.toFixed(2))],
                    [0.0, 0.0, rotZDeg],
                    [1.0, 1.0, Number((pipeLen / 1000.0).toFixed(4))],
                    [0.0, 0.0, 0.0]
                );
            }
            bracketSpans.push({
                z0   : pipeBaseZ,
                z1   : hopperBotZ,
                px   : upperPipeX,
                py   : upperPipeY,
                tag  : 'MAIN',
                mBot : hasShoe ? 95.0 : 140.0,
                mTop : hopper.valeId ? 95.0 : 190.0
            });
        } else if (!isBypass) {
            // Single or Double S-Bend kicking outward cleanly right above CillHeightMm
            const minBendBot = pipeBaseZ + 90.0;
            const maxBendBot = hopperBotZ - bendH - (hopper.valeId ? 90.0 : 230.0);
            const rawBendBot = params.CillHeightMm - 50.0;                      // <-- Angled neck clears CillHeightMm by +15mm
            const zBendBot   = Number(Math.max(minBendBot, Math.min(maxBendBot, rawBendBot)).toFixed(2));
            const zBendTop   = Number((zBendBot + bendH).toFixed(2));
            bendMidZ         = zBendBot + bendH * 0.5;
            bendAnchorXy     = [lowerPipeX, lowerPipeY];

            // Lower vertical barrel (below S-bend down to shoe / drain)
            const lowerLen = Math.max(40.0, zBendBot - pipeBaseZ);
            addNode(
                'RWP-PIPE-LOWER',
                bore.barrelRef,
                bore.label + ' Lower Cast Downpipe Barrel (' + Math.round(lowerLen) + 'mm)',
                [lowerPipeX, lowerPipeY, Number(pipeBaseZ.toFixed(2))],
                [0.0, 0.0, rotZDeg],
                [1.0, 1.0, Number((lowerLen / 1000.0).toFixed(4))],
                [Number((dirX * 65.0).toFixed(1)), Number((dirY * 65.0).toFixed(1)), -55.0]
            );
            bracketSpans.push({
                z0   : pipeBaseZ,
                z1   : zBendBot,
                px   : lowerPipeX,
                py   : lowerPipeY,
                tag  : 'LOW',
                mBot : hasShoe ? 75.0 : 110.0,
                mTop : 75.0
            });

            // S-Bend elbow fitting
            const bendXy = placeAtCl(upperPipeX, upperPipeY, bore.bendTopLocalCl, false);
            addNode(
                'RWP-ELBOW-CILL',
                bendRef,
                bendLabel + ' (' + Math.round(bendThrow) + 'mm Throw)',
                [bendXy[0], bendXy[1], zBendBot],
                [0.0, 0.0, rotZDeg],
                [1.0, 1.0, 1.0],
                [Number((dirX * 140.0).toFixed(1)), Number((dirY * 140.0).toFixed(1)), 0.0]
            );

            // Upper vertical barrel (or domed-cap top pipe) from S-bend top up to hopper
            const upperLen = Math.max(80.0, hopperBotZ - zBendTop);
            if (!hopper.valeId && derivedAsst[bore.topCapPipeRef]) {
                const capId = bore.topCapPipeRef + '__LEN_' + Math.round(upperLen);
                derivedAsst[capId] = Na__DlRainwater__BuildSizedTopCapPipeAsset(derivedAsst[bore.topCapPipeRef], upperLen);
                const capXy = placeAtCl(upperPipeX, upperPipeY, bore.topCapLocalCl, false);
                addNode(
                    'RWP-PIPE-UPPER',
                    capId,
                    bore.label + ' Upper Socketed Top Downpipe (' + Math.round(upperLen) + 'mm)',
                    [capXy[0], capXy[1], zBendTop],
                    [0.0, 0.0, rotZDeg],
                    [1.0, 1.0, 1.0],
                    [0.0, 0.0, 55.0]
                );
            } else {
                addNode(
                    'RWP-PIPE-UPPER',
                    bore.barrelRef,
                    bore.label + ' Upper Cast Downpipe Barrel (' + Math.round(upperLen) + 'mm)',
                    [upperPipeX, upperPipeY, zBendTop],
                    [0.0, 0.0, rotZDeg],
                    [1.0, 1.0, Number((upperLen / 1000.0).toFixed(4))],
                    [0.0, 0.0, 55.0]
                );
            }
            bracketSpans.push({
                z0   : zBendTop,
                z1   : hopperBotZ,
                px   : upperPipeX,
                py   : upperPipeY,
                tag  : 'UPP',
                mBot : 85.0,
                mTop : hopper.valeId ? 85.0 : 190.0
            });
        } else {
            // Double Swan-Neck Cill Band Bypass (kicks OUT above CillHeightMm, clears stone cill band, returns IN)
            const bandH         = Na__DlRainwater__CILL_BAND_CLEAR_MM;
            const minLowBendBot = pipeBaseZ + 80.0;
            const maxUppBendBot = hopperBotZ - bendH - (hopper.valeId ? 80.0 : 220.0);
            const rawUppBendBot = params.CillHeightMm - 40.0;
            const zUppBendBot   = Number(Math.max(minLowBendBot + bendH + bandH, Math.min(maxUppBendBot, rawUppBendBot)).toFixed(2));
            const zUppBendTop   = Number((zUppBendBot + bendH).toFixed(2));
            const zLowBendTop   = Number((zUppBendBot - bandH).toFixed(2));
            const zLowBendBot   = Number((zLowBendTop - bendH).toFixed(2));
            bendMidZ            = zLowBendTop + bandH * 0.5;
            bendAnchorXy        = [bypassPipeX, bypassPipeY];

            // Lower pipe back on wall line
            const lowerLen = Math.max(40.0, zLowBendBot - pipeBaseZ);
            addNode(
                'RWP-PIPE-LOWER',
                bore.barrelRef,
                bore.label + ' Lower Wall Downpipe (' + Math.round(lowerLen) + 'mm)',
                [lowerPipeX, lowerPipeY, Number(pipeBaseZ.toFixed(2))],
                [0.0, 0.0, rotZDeg],
                [1.0, 1.0, Number((lowerLen / 1000.0).toFixed(4))],
                [0.0, 0.0, -70.0]
            );
            bracketSpans.push({
                z0   : pipeBaseZ,
                z1   : zLowBendBot,
                px   : lowerPipeX,
                py   : lowerPipeY,
                tag  : 'LOW',
                mBot : hasShoe ? 75.0 : 110.0,
                mTop : 75.0
            });

            // Lower Return S-Bend (rotated +180 deg around Z: socket stays at bottom, returns inward to wall line)
            const retBendXy = placeAtCl(bypassPipeX, bypassPipeY, bore.bendTopLocalCl, true);
            addNode(
                'RWP-ELBOW-RETURN',
                bendRef,
                bore.label + ' Return Swan-Neck S-Bend',
                [retBendXy[0], retBendXy[1], zLowBendBot],
                [0.0, 0.0, rotZDeg + 180.0],
                [1.0, 1.0, 1.0],
                [Number((dirX * 145.0).toFixed(1)), Number((dirY * 145.0).toFixed(1)), -25.0]
            );

            // Short vertical bypass barrel passing in front of the projecting cill band
            addNode(
                'RWP-PIPE-BYPASS',
                bore.barrelRef,
                bore.label + ' Cill Bypass Barrel (' + Math.round(bandH) + 'mm)',
                [bypassPipeX, bypassPipeY, zLowBendTop],
                [0.0, 0.0, rotZDeg],
                [1.0, 1.0, Number((bandH / 1000.0).toFixed(4))],
                [Number((dirX * 185.0).toFixed(1)), Number((dirY * 185.0).toFixed(1)), 0.0]
            );

            // Upper Outward S-Bend above CillHeightMm
            const outBendXy = placeAtCl(upperPipeX, upperPipeY, bore.bendTopLocalCl, false);
            addNode(
                'RWP-ELBOW-CILL',
                bendRef,
                bore.label + ' Outward Cill S-Bend',
                [outBendXy[0], outBendXy[1], zUppBendBot],
                [0.0, 0.0, rotZDeg],
                [1.0, 1.0, 1.0],
                [Number((dirX * 145.0).toFixed(1)), Number((dirY * 145.0).toFixed(1)), 25.0]
            );

            // Upper vertical pipe up to hopper / domed cap
            const upperLen = Math.max(80.0, hopperBotZ - zUppBendTop);
            if (!hopper.valeId && derivedAsst[bore.topCapPipeRef]) {
                const capId = bore.topCapPipeRef + '__LEN_' + Math.round(upperLen);
                derivedAsst[capId] = Na__DlRainwater__BuildSizedTopCapPipeAsset(derivedAsst[bore.topCapPipeRef], upperLen);
                const capXy = placeAtCl(upperPipeX, upperPipeY, bore.topCapLocalCl, false);
                addNode(
                    'RWP-PIPE-UPPER',
                    capId,
                    bore.label + ' Upper Socketed Top Downpipe (' + Math.round(upperLen) + 'mm)',
                    [capXy[0], capXy[1], zUppBendTop],
                    [0.0, 0.0, rotZDeg],
                    [1.0, 1.0, 1.0],
                    [0.0, 0.0, 70.0]
                );
            } else {
                addNode(
                    'RWP-PIPE-UPPER',
                    bore.barrelRef,
                    bore.label + ' Upper Wall Downpipe (' + Math.round(upperLen) + 'mm)',
                    [upperPipeX, upperPipeY, zUppBendTop],
                    [0.0, 0.0, rotZDeg],
                    [1.0, 1.0, Number((upperLen / 1000.0).toFixed(4))],
                    [0.0, 0.0, 70.0]
                );
            }
            bracketSpans.push({
                z0   : zUppBendTop,
                z1   : hopperBotZ,
                px   : upperPipeX,
                py   : upperPipeY,
                tag  : 'UPP',
                mBot : 85.0,
                mTop : hopper.valeId ? 85.0 : 190.0
            });
        }

        // 5C. Evenly Spaced Wall Brackets Along Every Vertical Span
        let brkIdx = 0;
        for (let s = 0; s < bracketSpans.length; s++) {
            const sp     = bracketSpans[s];
            const zSpots = Na__DlRainwater__SolveBracketZPositions(
                sp.z0, sp.z1, bore.bracketH, params.BracketSpacingMm, sp.mBot, sp.mTop
            );
            const effCl  = bracketLocalCl * bracketScaleXy;
            const brkXy  = placeAtCl(sp.px, sp.py, effCl, false);

            for (let b = 0; b < zSpots.length; b++) {
                brkIdx++;
                const idxPad = String(brkIdx).padStart(2, '0');
                addNode(
                    'RWP-BRK-' + sp.tag + '-' + idxPad,
                    bracketAssetRef,
                    bracketLabel + ' #' + brkIdx,
                    [brkXy[0], brkXy[1], zSpots[b]],
                    [0.0, 0.0, rotZDeg],
                    [bracketScaleXy, bracketScaleXy, 1.0],
                    [Number((-dirX * 145.0).toFixed(1)), Number((-dirY * 145.0).toFixed(1)), 0.0]
                );
            }
        }

        // 5D. Top Cast Hopper Head (when fitted)
        if (hopper.valeId && derivedAsst[hopper.valeId]) {
            addNode(
                'RWP-HOPPER-01',
                hopper.valeId,
                hopper.label,
                [0.0, 0.0, hopperBotZ],
                [0.0, 0.0, 0.0],
                [1.0, 1.0, 1.0],
                [0.0, 0.0, 165.0]
            );
        }

        derivedDoc.DetailAssembly__Record__Nodes = nodes;

        // 6. Keep Camera Presets Proportionally Framed for Any Configured Height (Un-Exploded)
        const midY    = Math.round(totalH * 0.50);
        const tgtY    = Math.round(totalH * 0.45);
        const baseThumbUrl = '04__Assemblies/53_1000__RainwaterAssemblies/53_1001__RwpAsm__Configurable/Content__Thumbnails/53_1001__Scene__';

        if (isCorner) {
            derivedDoc.DetailAssembly__Record__Scenes = [
                {
                    Scene__Id           : 'SCN-EXT-34',
                    Scene__Label        : 'Exterior 3/4 View',
                    Scene__PositionMm   : [-Math.round(totalH * 1.65), Math.round(totalH * 0.52), Math.round(totalH * 1.68)],
                    Scene__TargetMm     : [-95, tgtY, 95],
                    Scene__FovDeg       : 32.0,
                    Scene__JointPoses   : {},
                    Scene__Explode      : 0.0,
                    Scene__ThumbnailUrl : baseThumbUrl + 'SCN-EXT-34__.webp'
                },
                {
                    Scene__Id           : 'SCN-HOPPER-DETAIL',
                    Scene__Label        : 'Hopper & Plaque',
                    Scene__PositionMm   : [-680, Math.round(totalH - 110), 720],
                    Scene__TargetMm     : [-110, Math.round(totalH - 180), 110],
                    Scene__FovDeg       : 28.0,
                    Scene__JointPoses   : {},
                    Scene__Explode      : 0.0,
                    Scene__ThumbnailUrl : baseThumbUrl + 'SCN-HOPPER-DETAIL__.webp'
                },
                {
                    Scene__Id           : 'SCN-CILL-OFFSET',
                    Scene__Label        : 'Cill Elbow & Pipe',
                    Scene__PositionMm   : [-1050, Math.round((bendMidZ || midY) + 100), 1080],
                    Scene__TargetMm     : [Math.round(bendAnchorXy[0]), Math.round(bendMidZ || midY), Math.round(-bendAnchorXy[1])],
                    Scene__FovDeg       : 28.0,
                    Scene__JointPoses   : {},
                    Scene__Explode      : 0.0,
                    Scene__ThumbnailUrl : baseThumbUrl + 'SCN-CILL-OFFSET__.webp'
                },
                {
                    Scene__Id           : 'SCN-BRACKET-SHOE',
                    Scene__Label        : 'Brackets & Shoe',
                    Scene__PositionMm   : [-680, 320, 740],
                    Scene__TargetMm     : [Math.round(lowerPipeX), 185, Math.round(-lowerPipeY)],
                    Scene__FovDeg       : 28.0,
                    Scene__JointPoses   : {},
                    Scene__Explode      : 0.0,
                    Scene__ThumbnailUrl : baseThumbUrl + 'SCN-BRACKET-SHOE__.webp'
                }
            ];
        } else {
            const sideZ = Math.round(Math.max(180, -lowerPipeY));
            derivedDoc.DetailAssembly__Record__Scenes = [
                {
                    Scene__Id           : 'SCN-EXT-34',
                    Scene__Label        : 'Exterior 3/4 View',
                    Scene__PositionMm   : [Math.round(totalH * 1.18), Math.round(totalH * 0.52), Math.round(totalH * 2.04)],
                    Scene__TargetMm     : [0, tgtY, Math.round(sideZ * 0.72)],
                    Scene__FovDeg       : 32.0,
                    Scene__JointPoses   : {},
                    Scene__Explode      : 0.0,
                    Scene__ThumbnailUrl : baseThumbUrl + 'SCN-EXT-34__.webp'
                },
                {
                    Scene__Id           : 'SCN-HOPPER-DETAIL',
                    Scene__Label        : 'Hopper & Plaque',
                    Scene__PositionMm   : [420, Math.round(totalH - 120), 960],
                    Scene__TargetMm     : [0, Math.round(totalH - 180), Math.round(upperStandOff)],
                    Scene__FovDeg       : 28.0,
                    Scene__JointPoses   : {},
                    Scene__Explode      : 0.0,
                    Scene__ThumbnailUrl : baseThumbUrl + 'SCN-HOPPER-DETAIL__.webp'
                },
                {
                    Scene__Id           : 'SCN-CILL-OFFSET',
                    Scene__Label        : 'Side Cill Offset',
                    Scene__PositionMm   : [1650, Math.round(bendMidZ || midY), Math.round(sideZ + 380)],
                    Scene__TargetMm     : [0, Math.round(bendMidZ || midY), Math.round(sideZ * 0.85)],
                    Scene__FovDeg       : 30.0,
                    Scene__JointPoses   : {},
                    Scene__Explode      : 0.0,
                    Scene__ThumbnailUrl : baseThumbUrl + 'SCN-CILL-OFFSET__.webp'
                },
                {
                    Scene__Id           : 'SCN-BRACKET-SHOE',
                    Scene__Label        : 'Brackets & Shoe',
                    Scene__PositionMm   : [680, 320, Math.round(sideZ + 820)],
                    Scene__TargetMm     : [0, 185, sideZ],
                    Scene__FovDeg       : 28.0,
                    Scene__JointPoses   : {},
                    Scene__Explode      : 0.0,
                    Scene__ThumbnailUrl : baseThumbUrl + 'SCN-BRACKET-SHOE__.webp'
                }
            ];
        }

        // 7. Recompute Callout Anchors Dynamically So Pins Never Float When Height Changes
        const origCallouts = derivedDoc.DetailAssembly__Record__Callouts || [];
        if (origCallouts.length > 0) {
            derivedDoc.DetailAssembly__Record__Callouts = origCallouts.map((c) => {
                const copy = Object.assign({}, c);
                if (copy.Callout__Id === 'CAL-01-HOPPER') {
                    copy.Callout__AnchorSuMm    = isCorner ? [-165, -165, Math.round(totalH - 140)] : [0, -Math.round(upperStandOff + 90), Math.round(totalH - 140)];
                    copy.Callout__TargetNodeUid = hopper.valeId ? 'RWP-HOPPER-01' : 'RWP-PIPE-UPPER';
                } else if (copy.Callout__Id === 'CAL-02-CILL-ELBOW' && bendMidZ !== null) {
                    copy.Callout__AnchorSuMm    = [Math.round(bendAnchorXy[0]), Math.round(bendAnchorXy[1]), Math.round(bendMidZ)];
                    copy.Callout__TargetNodeUid = 'RWP-ELBOW-CILL';
                } else if (copy.Callout__Id === 'CAL-03-SHOE' && hasShoe) {
                    copy.Callout__AnchorSuMm    = [Math.round(lowerPipeX), Math.round(lowerPipeY - 45), 90];
                    copy.Callout__TargetNodeUid = 'RWP-SHOE-01';
                }
                return copy;
            }).filter((c) => {
                if (c.Callout__Id === 'CAL-02-CILL-ELBOW' && !hasOffset) return false;
                if (c.Callout__Id === 'CAL-03-SHOE' && !hasShoe) return false;
                return true;
            });
        }

        return Object.assign({}, rawBundle, {
            record        : derivedDoc,
            assets        : derivedAsst,
            appliedParams : params
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlRainwater__IsRainwaterAssembly,
        Na__DlRainwater__IsRainwaterParams,
        Na__DlRainwater__NormaliseParams,
        Na__DlRainwater__SummarizeParams,
        Na__DlRainwater__ApplyToBundle
    };

// endregion -------------------------------------------------------------------
