/* =============================================================================
   VGHLANTERN - SPECIFICATION | DIAGRAM PRIMITIVES & WORKSHOP DRAWINGS
   =============================================================================

   FILE       : VghLantern__Specification__DiagramPrimitives__.js
   NAMESPACE  : VghLantern
   MODULE     : System - Specification - DiagramPrimitives
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Shared paper-millimetre vector primitives and workshop cut-diagram
                builders for Rough-Sawn Timber, Finished Timber, Timber Sheet
                Material, Aluminium Fabrication and Lead Manufacture sheets
   CREATED    : 16-Dec-2026

   DESCRIPTION:
   - Uses the exact same paper-millimetre primitive model as GlazingSchedule
     (Polygon, Polyline, Circle, Text) so every workshop diagram renders crisply
     as inline SVG on screen today and directly to native jsPDF vectors in Stage 2.
   - Provides:
       1. ToSvg(diagram, ariaLabel, fontFamily) - serialise primitives to SVG.
       2. BuildDrumSandingIcon(sandFaces) - modernised 4-face cross-section tick
          symbol showing which faces take a 0.5 mm drum sander pass.
       3. BuildRoughBoardDiagram(item, style) - rough-sawn envelope over finished
          section ghost plus rough cut length bar.
       4. BuildCutBarDiagram(item, style, fillColour) - elevation or plan mitre
          cut drawing with explicit red Long Edge, Short Edge and cut angle dims.
       5. BuildSheetCutDiagram(item, style) - flat 2D sheet panel diagram (45 deg
          mitred strips and contoured hip end cap board).
       6. BuildLeadBlankDiagram(item, style) - flat unpunched / unfolded lead
          strip with dashed fold lines and leg widths, or exact flat Hip Apex
          Cowl contour sampled directly from Geometry__HipApexCowl.

   ============================================================================= */

// =============================================================================
// REGION | Diagram Primitives Module
// =============================================================================

const VghLantern__Specification__DiagramPrimitives = (function() {

// -----------------------------------------------------------------------------
// REGION | Constants and Helpers
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Styling Defaults and Primitive Kinds
    // ------------------------------------------------------------
    const DEFAULT_FONT   =  'Helvetica, Arial, \'Liberation Sans\', sans-serif';
    const DEFAULT_INK    =  '#172b3a';
    const DEFAULT_DIM    =  '#cc3333';
    const DEFAULT_FOLD   =  '#4a6a82';
    const DEFAULT_TIMBER =  '#f4ede2';
    const DEFAULT_RAW    =  '#8c6d46';
    const DEFAULT_SHEET  =  '#efe8d8';
    const DEFAULT_ALU    =  '#e6eef2';
    const DEFAULT_LEAD   =  '#dce2e6';

    const CSS_SVG         =  'VghLantern__Spec__FactorySvg';
    const CSS_PROFILE_SVG =  'VghLantern__Spec__ProfileSvg';
    const CSS_SAND_SVG    =  'VghLantern__Spec__DrumSandSvg';
    // ------------------------------------------------------------


    // HELPER FUNCTION | Escape Text for Safe SVG Insertion
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__Escape(value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a Paper Millimetre Coordinate to 2 Decimals
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__N(value) {
        return String(Math.round((Number(value) || 0) * 100) / 100);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Style Colours Safely
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__Style(style) {
        var s  =  style || {};
        return {
            FontFamily            : s.FontFamily            || DEFAULT_FONT,
            InkColour             : s.InkColour             || DEFAULT_INK,
            DimensionColour       : s.DimensionColour       || DEFAULT_DIM,
            FoldLineColour        : s.FoldLineColour        || DEFAULT_FOLD,
            TimberFillColour      : s.TimberFillColour      || DEFAULT_TIMBER,
            TimberRawOutlineColour: s.TimberRawOutlineColour|| DEFAULT_RAW,
            SheetFillColour       : s.SheetFillColour       || DEFAULT_SHEET,
            AluminiumFillColour   : s.AluminiumFillColour   || DEFAULT_ALU,
            LeadFillColour        : s.LeadFillColour        || DEFAULT_LEAD,
            CellWidthMm           : Number(s.CellWidthMm)   || 74,
            CellHeightMm          : Number(s.CellHeightMm)  || 36,
            ProfileCellWidthMm    : Number(s.ProfileCellWidthMm)  || 30,
            ProfileCellHeightMm   : Number(s.ProfileCellHeightMm) || 34,
            IsoCellWidthMm        : Number(s.IsoCellWidthMm)      || 78,
            IsoCellHeightMm       : Number(s.IsoCellHeightMm)     || 38,
            LeadCellWidthMm       : Number(s.LeadCellWidthMm)  || 74,
            LeadCellHeightMm      : Number(s.LeadCellHeightMm) || 42,
            SheetCellWidthMm      : Number(s.SheetCellWidthMm) || 74,
            SheetCellHeightMm     : Number(s.SheetCellHeightMm)|| 40,
            TimberSpeciesPalettes : (s.TimberSpeciesPalettes && typeof s.TimberSpeciesPalettes === 'object') ? s.TimberSpeciesPalettes : {},
            ProfileOutlines       : (s.ProfileOutlines && typeof s.ProfileOutlines === 'object') ? s.ProfileOutlines : {}
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push a Horizontal Red Architectural Dimension Line
    // ------------------------------------------------------------
    // Draws extension lines from extY to dimY, the horizontal dimension line,
    // architectural slash ticks at both ends, and the centred label.
    function VghLantern__DiagPrim__PushHorizDim(prims, x1, x2, extY, dimY, label, dimColour, labelAbove) {
        var tick  =  1.0;
        // Extension lines
        prims.push({ Kind: 'Polyline', Points: [[x1, extY], [x1, dimY + (dimY > extY ? 1.1 : -1.1)]], Stroke: dimColour, StrokeMm: 0.16 });
        prims.push({ Kind: 'Polyline', Points: [[x2, extY], [x2, dimY + (dimY > extY ? 1.1 : -1.1)]], Stroke: dimColour, StrokeMm: 0.16 });
        // Main dimension line
        prims.push({ Kind: 'Polyline', Points: [[x1, dimY], [x2, dimY]], Stroke: dimColour, StrokeMm: 0.22 });
        // Architectural diagonal ticks
        prims.push({ Kind: 'Polyline', Points: [[x1 - tick, dimY + tick], [x1 + tick, dimY - tick]], Stroke: dimColour, StrokeMm: 0.24 });
        prims.push({ Kind: 'Polyline', Points: [[x2 - tick, dimY + tick], [x2 + tick, dimY - tick]], Stroke: dimColour, StrokeMm: 0.24 });
        // Centred text label
        prims.push({
            Kind      : 'Text',
            X         : (x1 + x2) * 0.5,
            BaselineY : labelAbove ? (dimY - 1.1) : (dimY + 2.6),
            Text      : label,
            FontMm    : 2.35,
            Weight    : 'bold',
            Colour    : dimColour,
            Align     : 'center'
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push a Vertical Red Architectural Dimension Line (Left Side)
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__PushVertDimLeft(prims, dimX, extX, y1, y2, label, dimColour) {
        var tick  =  0.9;
        prims.push({ Kind: 'Polyline', Points: [[extX, y1], [dimX - 1.0, y1]], Stroke: dimColour, StrokeMm: 0.16 });
        prims.push({ Kind: 'Polyline', Points: [[extX, y2], [dimX - 1.0, y2]], Stroke: dimColour, StrokeMm: 0.16 });
        prims.push({ Kind: 'Polyline', Points: [[dimX, y1], [dimX, y2]], Stroke: dimColour, StrokeMm: 0.22 });
        prims.push({ Kind: 'Polyline', Points: [[dimX - tick, y1 + tick], [dimX + tick, y1 - tick]], Stroke: dimColour, StrokeMm: 0.24 });
        prims.push({ Kind: 'Polyline', Points: [[dimX - tick, y2 + tick], [dimX + tick, y2 - tick]], Stroke: dimColour, StrokeMm: 0.24 });
        prims.push({
            Kind      : 'Text',
            X         : dimX - 1.2,
            BaselineY : ((y1 + y2) * 0.5) + 0.85,
            Text      : label,
            FontMm    : 2.2,
            Weight    : 'bold',
            Colour    : dimColour,
            Align     : 'right'
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push a Broken-Middle Zigzag Symbol Across a Long Bar
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__PushBreakZigzag(prims, cx, yTop, yBot, inkColour) {
        var gap   =  1.4;
        var zig   =  1.2;
        var midY  =  (yTop + yBot) * 0.5;
        var over  =  1.1;

        // White mask band behind the zigzag so the bar visibly breaks
        prims.push({
            Kind     : 'Polygon',
            Points   : [
                [cx - gap, yTop - 0.3],
                [cx + gap, yTop - 0.3],
                [cx + gap, yBot + 0.3],
                [cx - gap, yBot + 0.3]
            ],
            Fill     : '#ffffff',
            Stroke   : null,
            StrokeMm : 0
        });

        function zigzagLine(xBase) {
            return [
                [xBase, yTop - over],
                [xBase, midY - 1.5],
                [xBase - zig, midY - 0.6],
                [xBase + zig, midY + 0.6],
                [xBase, midY + 1.5],
                [xBase, yBot + over]
            ];
        }

        prims.push({ Kind: 'Polyline', Points: zigzagLine(cx - gap), Stroke: inkColour, StrokeMm: 0.22 });
        prims.push({ Kind: 'Polyline', Points: zigzagLine(cx + gap), Stroke: inkColour, StrokeMm: 0.22 });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | SVG Serialiser & 4-Face Drum Sanding Indicator
// -----------------------------------------------------------------------------

    // FUNCTION | Render One Primitive List Into an Inline SVG String
    // ------------------------------------------------------------
    // When bubbleMeta (code -> { Name, Detail }) is supplied, each code bubble
    // Circle + its paired Text primitive is wrapped in a single interactive
    // <g class="VghLantern__Spec__MapBubble"> element so single-click shows the
    // component name and double-click jumps to and highlights the schedule row.
    function VghLantern__Specification__DiagramPrimitives__ToSvg(diagram, ariaLabel, fontFamily, svgClass, bubbleMeta) {
        if (!diagram || !Array.isArray(diagram.Primitives)) return '';
        var N     =  VghLantern__DiagPrim__N;
        var Esc   =  VghLantern__DiagPrim__Escape;
        var font  =  fontFamily || DEFAULT_FONT;
        var cls   =  svgClass || CSS_SVG;
        var body  =  '';
        var i, p, next, pts, dash, anchor, meta, titleTxt, cMarkup, tMarkup;

        for (i = 0; i < diagram.Primitives.length; i++) {
            p     =  diagram.Primitives[i];
            pts   =  p.Points ? p.Points.map(function(pt) { return N(pt[0]) + ',' + N(pt[1]); }).join(' ') : '';
            dash  =  (Array.isArray(p.Dash) && p.Dash.length) ? ' stroke-dasharray="' + p.Dash.map(N).join(' ') + '"' : '';

            if (p.Kind === 'Polygon') {
                body += '<polygon points="' + pts + '" fill="' + (p.Fill || 'none') + '" ' +
                        'stroke="' + (p.Stroke || 'none') + '" stroke-width="' + N(p.StrokeMm || 0) + '" ' +
                        'stroke-linejoin="round"' + dash + '/>';
            } else if (p.Kind === 'Polyline') {
                body += '<polyline points="' + pts + '" fill="none" stroke="' + (p.Stroke || DEFAULT_INK) + '" ' +
                        'stroke-width="' + N(p.StrokeMm || 0.25) + '" stroke-linecap="round" stroke-linejoin="round"' + dash + '/>';
            } else if (p.Kind === 'Path') {
                body += '<path d="' + p.D + '" fill="' + (p.Fill || 'none') + '" ' +
                        'stroke="' + (p.Stroke || DEFAULT_INK) + '" stroke-width="' + N(p.StrokeMm || 0.22) + '" ' +
                        'stroke-linecap="round" stroke-linejoin="round"' + dash + '/>';
            } else if (p.Kind === 'Circle') {
                cMarkup  =  '<circle cx="' + N(p.Cx) + '" cy="' + N(p.Cy) + '" r="' + N(p.R) + '" ' +
                            'fill="' + (p.Fill || 'none') + '" stroke="' + (p.Stroke || 'none') + '" ' +
                            'stroke-width="' + N(p.StrokeMm || 0) + '"' + dash + '/>';
                next     =  diagram.Primitives[i + 1];

                if (bubbleMeta && p.Ref && next && next.Kind === 'Text' && next.Text === p.Ref) {
                    meta      =  bubbleMeta[p.Ref] || { Name: p.Ref, Detail: '' };
                    titleTxt  =  p.Ref + ': ' + (meta.Name || p.Ref);
                    anchor    =  next.Align === 'right' ? 'end' : (next.Align === 'center' ? 'middle' : 'start');
                    tMarkup   =  '<text x="' + N(next.X) + '" y="' + N(next.BaselineY) + '" ' +
                                 'font-family="' + Esc(font) + '" ' +
                                 'font-size="' + N(next.FontMm || 2.2) + '" font-weight="' + (next.Weight === 'bold' ? '700' : '400') + '" ' +
                                 'fill="' + (next.Colour || DEFAULT_INK) + '" text-anchor="' + anchor + '">' +
                                 Esc(next.Text) + '</text>';
                    body     +=  '<g class="VghLantern__Spec__MapBubble" ' +
                                 'data-vghlantern-bubble-code="' + Esc(p.Ref) + '" ' +
                                 'data-vghlantern-bubble-name="' + Esc(meta.Name || p.Ref) + '" ' +
                                 'data-vghlantern-bubble-detail="' + Esc(meta.Detail || '') + '" ' +
                                 'tabindex="0" role="button" aria-label="' + Esc(titleTxt) + '">' +
                                 '<title>' + Esc(titleTxt) + ' (Click to view profile, double-click to locate in schedule)</title>' +
                                 cMarkup + tMarkup + '</g>';
                    i++;
                } else {
                    body += cMarkup;
                }
            } else if (p.Kind === 'Text') {
                anchor  =  p.Align === 'right' ? 'end' : (p.Align === 'center' ? 'middle' : 'start');
                body += '<text x="' + N(p.X) + '" y="' + N(p.BaselineY) + '" ' +
                        'font-family="' + Esc(font) + '" ' +
                        'font-size="' + N(p.FontMm || 2.2) + '" font-weight="' + (p.Weight === 'bold' ? '700' : '400') + '" ' +
                        'fill="' + (p.Colour || DEFAULT_INK) + '" text-anchor="' + anchor + '">' +
                        Esc(p.Text) + '</text>';
            }
        }

        return '<svg xmlns="http://www.w3.org/2000/svg" class="' + Esc(cls) + '" ' +
               'viewBox="0 0 ' + N(diagram.WidthMm) + ' ' + N(diagram.HeightMm) + '" ' +
               'role="img" aria-label="' + Esc(ariaLabel || '') + '">' +
               body + '</svg>';
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Modernised 4-Face Drum Sanding Cross-Section SVG
    // ------------------------------------------------------------
    // Modern equivalent of Vale's legacy "Plain" 4-box cross symbol: centre timber
    // block with Top, Bottom, Left and Right face indicators. Each ticked face adds
    // +0.5 mm prior to drum sanding.
    function VghLantern__Specification__DiagramPrimitives__BuildDrumSandingIcon(sandFaces) {
        var f     =  sandFaces || {};
        var count =  (f.Top ? 1 : 0) + (f.Bottom ? 1 : 0) + (f.Left ? 1 : 0) + (f.Right ? 1 : 0);
        var title =  count === 0
            ? 'No drum sanding passes (0 mm)'
            : (count + ' face(s) drum sanded (+' + (count * 0.5).toFixed(1) + ' mm pre-sand)');

        function faceBox(x, y, active) {
            var fill   =  active ? '#172b3a' : '#f8f9fa';
            var stroke =  active ? '#172b3a' : '#b7c2cc';
            var out    =  '<rect x="' + x + '" y="' + y + '" width="12" height="12" rx="2" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.4"/>';
            if (active) {
                out += '<polyline points="' + (x + 2.8) + ',' + (y + 6.2) + ' ' + (x + 5.1) + ',' + (y + 8.6) + ' ' + (x + 9.4) + ',' + (y + 3.6) +
                       '" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
            }
            return out;
        }

        var svg  =  '<svg xmlns="http://www.w3.org/2000/svg" class="' + CSS_SAND_SVG + '" viewBox="0 0 42 42" width="44" height="44" role="img" aria-label="' +
                    VghLantern__DiagPrim__Escape(title) + '">' +
                    '<title>' + VghLantern__DiagPrim__Escape(title) + '</title>' +
                    '<rect x="15" y="15" width="12" height="12" rx="1.5" fill="#f4ede2" stroke="#172b3a" stroke-width="1.5"/>' +
                    faceBox(15, 1.5,  f.Top    === true) +
                    faceBox(15, 28.5, f.Bottom === true) +
                    faceBox(1.5, 15,  f.Left   === true) +
                    faceBox(28.5, 15, f.Right  === true) +
                    '</svg>';

        return svg;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Rough-Sawn Timber Diagram (Saw Mill)
// -----------------------------------------------------------------------------

    // FUNCTION | Build Rough-Sawn Board Cross-Section & Length Graphic
    // ------------------------------------------------------------
    // Left side: rough sawn outer section (dashed wood margin) enclosing finished
    // core box. Right side: rough cut length bar with red RawLength dimension and
    // IN 2 split badge where applicable.
    function VghLantern__Specification__DiagramPrimitives__BuildRoughBoardDiagram(item, style) {
        var st     =  VghLantern__DiagPrim__Style(style);
        var W      =  st.CellWidthMm;
        var H      =  st.CellHeightMm;
        var prims  =  [];

        // Left cross-section zone: x 4..26, y 6..28
        var secMaxW  =  17;
        var secMaxH  =  16;
        var rawW     =  Math.max(10, Number(item.RawWidthMm) || 50);
        var rawH     =  Math.max(10, Number(item.RawThicknessMm) || 25);
        var finW     =  Math.min(rawW, Math.max(5, Number(item.FinalWidthMm) || rawW - 10));
        var finH     =  Math.min(rawH, Math.max(5, Number(item.FinalThicknessMm) || rawH - 5));

        var scale    =  Math.min(secMaxW / rawW, secMaxH / rawH);
        var drawRW   =  Math.max(7, rawW * scale);
        var drawRH   =  Math.max(5, rawH * scale);
        var drawFW   =  Math.max(3.5, finW * scale);
        var drawFH   =  Math.max(2.5, finH * scale);

        var secCx    =  16;
        var secCy    =  16.5;
        var rx0      =  secCx - (drawRW * 0.5);
        var ry0      =  secCy - (drawRH * 0.5);
        var fx0      =  secCx - (drawFW * 0.5);
        var fy0      =  secCy - (drawFH * 0.5);

        var spRough   =  VghLantern__DiagPrim__ResolveTimberSpecies(item, st);
        var roughFill =  spRough ? spRough.Fill : st.TimberFillColour;

        // Rough sawn outer rectangle
        prims.push({
            Kind     : 'Polygon',
            Points   : [[rx0, ry0], [rx0 + drawRW, ry0], [rx0 + drawRW, ry0 + drawRH], [rx0, ry0 + drawRH]],
            Fill     : VghLantern__DiagPrim__ShadeHex(roughFill, 1.06),
            Stroke   : st.TimberRawOutlineColour,
            StrokeMm : 0.24,
            Dash     : [1.1, 0.7]
        });

        // Finished timber inner core rectangle with species fill & light end-grain
        var finRect = [[fx0, fy0], [fx0 + drawFW, fy0], [fx0 + drawFW, fy0 + drawFH], [fx0, fy0 + drawFH]];
        prims.push({
            Kind     : 'Polygon',
            Points   : finRect,
            Fill     : roughFill,
            Stroke   : 'none',
            StrokeMm : 0
        });
        if (spRough) {
            VghLantern__DiagPrim__PushTimberEndGrain(prims, finRect, [], spRough, item.Code || item.ProfileId || '');
        }
        prims.push({
            Kind     : 'Polygon',
            Points   : finRect,
            Fill     : 'none',
            Stroke   : st.InkColour,
            StrokeMm : 0.22
        });

        // Section raw dimensions in red
        prims.push({
            Kind: 'Text', X: secCx, BaselineY: ry0 - 1.2,
            Text: item.RawWidthMm + ' W', FontMm: 2.0, Weight: 'bold', Colour: st.DimensionColour, Align: 'center'
        });
        prims.push({
            Kind: 'Text', X: rx0 - 1.1, BaselineY: secCy + 0.7,
            Text: String(item.RawThicknessMm), FontMm: 2.0, Weight: 'bold', Colour: st.DimensionColour, Align: 'right'
        });
        prims.push({
            Kind: 'Text', X: secCx, BaselineY: ry0 + drawRH + 3.0,
            Text: 'Fin ' + item.FinalThicknessMm + 'x' + item.FinalWidthMm,
            FontMm: 1.8, Weight: 'normal', Colour: '#5a6872', Align: 'center'
        });

        // Right rough-length bar zone: x 31..70, y 12..21
        var bx0   =  32;
        var bx1   =  70;
        var by0   =  12.5;
        var by1   =  20.5;

        prims.push({
            Kind     : 'Polygon',
            Points   : [[bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1]],
            Fill     : roughFill,
            Stroke   : st.InkColour,
            StrokeMm : 0.22
        });

        if (item.RawLengthMm > 600) {
            VghLantern__DiagPrim__PushBreakZigzag(prims, (bx0 + bx1) * 0.5, by0, by1, st.InkColour);
        }

        // Raw length dimension below bar
        VghLantern__DiagPrim__PushHorizDim(prims, bx0, bx1, by1, by1 + 4.8, 'RAW ' + item.RawLengthMm + ' mm', st.DimensionColour, false);

        // Top tag (Qty + Split note)
        var topNote  =  item.RawQty + ' off' + (item.SplitNote ? (' (' + item.SplitNote + ')') : '');
        prims.push({
            Kind: 'Text', X: (bx0 + bx1) * 0.5, BaselineY: by0 - 2.0,
            Text: topNote, FontMm: 2.1, Weight: 'bold', Colour: st.InkColour, Align: 'center'
        });

        return { WidthMm: W, HeightMm: H, Primitives: prims };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Profile Resolution, End-Profile Cell & 3D Mini-Isometric Cut Diagrams
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Shade or Tint a Hex Colour (#rrggbb)
    // ------------------------------------------------------------
    // factor > 1 blends gently toward white; factor < 1 darkens cleanly.
    function VghLantern__DiagPrim__ShadeHex(hex, factor) {
        var clean  =  String(hex || '#e6eef2').replace('#', '');
        if (clean.length !== 6) return hex || '#e6eef2';
        var r  =  parseInt(clean.substring(0, 2), 16);
        var g  =  parseInt(clean.substring(2, 4), 16);
        var b  =  parseInt(clean.substring(4, 6), 16);
        if (isNaN(r) || isNaN(g) || isNaN(b)) return hex;

        if (factor > 1) {
            var t  =  Math.min(0.65, factor - 1);
            r  =  Math.round(r + ((255 - r) * t));
            g  =  Math.round(g + ((255 - g) * t));
            b  =  Math.round(b + ((255 - b) * t));
        } else {
            var f  =  Math.max(0.25, factor);
            r  =  Math.round(r * f);
            g  =  Math.round(g * f);
            b  =  Math.round(b * f);
        }
        function toHex(c) {
            var s  =  Math.max(0, Math.min(255, c)).toString(16);
            return s.length < 2 ? ('0' + s) : s;
        }
        return '#' + toHex(r) + toHex(g) + toHex(b);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Blend Two Hex Colours (#rrggbb) by Factor t in [0..1]
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__BlendHex(hexA, hexB, t) {
        var a = String(hexA || '#e6eef2').replace('#', '');
        var b = String(hexB || '#172b3a').replace('#', '');
        if (a.length !== 6 || b.length !== 6) return hexB || '#172b3a';
        var ra = parseInt(a.substring(0, 2), 16), ga = parseInt(a.substring(2, 4), 16), ba = parseInt(a.substring(4, 6), 16);
        var rb = parseInt(b.substring(0, 2), 16), gb = parseInt(b.substring(2, 4), 16), bb = parseInt(b.substring(4, 6), 16);
        var k  = Math.max(0, Math.min(1, Number(t) || 0));
        function hx(v) {
            var s = Math.max(0, Math.min(255, Math.round(v))).toString(16);
            return s.length < 2 ? ('0' + s) : s;
        }
        return '#' + hx(ra + ((rb - ra) * k)) + hx(ga + ((gb - ga) * k)) + hx(ba + ((bb - ba) * k));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Botanical Timber Species Palette (Or Null for Non-Timber)
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__ResolveTimberSpecies(item, st) {
        if (!item) return null;
        var raw  =  String(item.Species || item.Material || '').trim();
        if (!raw) return null;

        var pals =  (st && st.TimberSpeciesPalettes) ? st.TimberSpeciesPalettes : {};
        var key  =  '';
        if (/tulip/i.test(raw))               key = 'Tulipwood';
        else if (/douglas|d\/f/i.test(raw))   key = 'Douglas Fir';
        else if (/accoya/i.test(raw))         key = 'Accoya';
        else if (/oak/i.test(raw))            key = 'Oak';
        else if (/marine\s*ply/i.test(raw))   key = 'Marine Plywood';
        else if (/plywood|\bply\b/i.test(raw))key = 'Plywood';
        else if (/sapele/i.test(raw))         key = 'Sapele';
        if (!key) return null;

        var defaults = {
            'Sapele'         : { Fill: '#d9b09a', RingColour: '#b27c63', RayColour: '#c3927a', RingPitchMm: 1.85, RayStepDeg: 9,  GrainStyle: 'diffuseHardwood' },
            'Douglas Fir'    : { Fill: '#edd2a2', RingColour: '#be904c', RayColour: '#d7b377', RingPitchMm: 2.35, RayStepDeg: 17, GrainStyle: 'coniferSoftwood' },
            'Tulipwood'      : { Fill: '#e7e5cc', RingColour: '#b3b08c', RayColour: '#c4c19e', RingPitchMm: 2.00, RayStepDeg: 11, GrainStyle: 'diffuseHardwood' },
            'Accoya'         : { Fill: '#f1e6ca', RingColour: '#c4ad7e', RayColour: '#d7c49b', RingPitchMm: 2.85, RayStepDeg: 18, GrainStyle: 'wideSoftwood' },
            'Oak'            : { Fill: '#dfc69b', RingColour: '#a48553', RayColour: '#967644', RingPitchMm: 2.25, RayStepDeg: 9,  GrainStyle: 'ringPorousOak' },
            'Marine Plywood' : { Fill: '#debca7', RingColour: '#b2886f', RayColour: '#c59d85', PlyCount: 5, GrainStyle: 'plywood' },
            'Plywood'        : { Fill: '#eae0c8', RingColour: '#b9a37c', RayColour: '#cbb792', PlyCount: 5, GrainStyle: 'plywood' }
        };
        var cfgEntry = pals[key] || {};
        var base     = defaults[key];
        return {
            Key         : key,
            Fill        : cfgEntry.Fill        || base.Fill,
            RingColour  : cfgEntry.RingColour  || base.RingColour,
            RayColour   : cfgEntry.RayColour   || base.RayColour,
            RingPitchMm : Number(cfgEntry.RingPitchMm) || base.RingPitchMm || 2.0,
            RayStepDeg  : Number(cfgEntry.RayStepDeg)  || base.RayStepDeg  || 12,
            PlyCount    : Number(cfgEntry.PlyCount)    || base.PlyCount    || 5,
            GrainStyle  : cfgEntry.GrainStyle  || base.GrainStyle
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Even-Odd Point-in-Polygon Test for 2D Ring
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__PointInRing2d(x, y, ring) {
        var inside = false, i, j = ring.length - 1, xi, yi, xj, yj;
        for (i = 0; i < ring.length; j = i++) {
            xi = ring[i][0]; yi = ring[i][1];
            xj = ring[j][0]; yj = ring[j][1];
            if (((yi > y) !== (yj > y)) && (x < (((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12)) + xi)) {
                inside = !inside;
            }
        }
        return inside;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Analytically Clip a 2D Polyline Inside Outer Polygon (Minus Holes)
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__ClipPolylineToSection(pts, outerRing, holeRings, bbox) {
        var runs = [], activeRun = null;
        var allRings = [outerRing].concat(Array.isArray(holeRings) ? holeRings : []);
        var s, a, b, rx, ry, ts, ri, ring, ei, c, d, sx, sy, denom, t, u, ti, t0, t1, tm, mx, my, inSolid, h, pStart, pEnd;

        function flushRun() {
            if (activeRun && activeRun.length >= 2) runs.push(activeRun);
            activeRun = null;
        }

        for (s = 0; s < pts.length - 1; s++) {
            a  = pts[s];
            b  = pts[s + 1];
            if (Math.max(a[0], b[0]) < bbox.minX || Math.min(a[0], b[0]) > bbox.maxX ||
                Math.max(a[1], b[1]) < bbox.minY || Math.min(a[1], b[1]) > bbox.maxY) {
                flushRun();
                continue;
            }
            rx = b[0] - a[0];
            ry = b[1] - a[1];
            ts = [0, 1];
            for (ri = 0; ri < allRings.length; ri++) {
                ring = allRings[ri];
                for (ei = 0; ei < ring.length; ei++) {
                    c = ring[ei];
                    d = ring[(ei + 1) % ring.length];
                    sx = d[0] - c[0];
                    sy = d[1] - c[1];
                    denom = (rx * sy) - (ry * sx);
                    if (Math.abs(denom) < 1e-9) continue;
                    t = (((c[0] - a[0]) * sy) - ((c[1] - a[1]) * sx)) / denom;
                    if (t <= 1e-5 || t >= 1 - 1e-5) continue;
                    u = (((c[0] - a[0]) * ry) - ((c[1] - a[1]) * rx)) / denom;
                    if (u >= -1e-5 && u <= 1 + 1e-5) ts.push(t);
                }
            }
            ts.sort(function(x, y) { return x - y; });

            for (ti = 0; ti < ts.length - 1; ti++) {
                t0 = ts[ti];
                t1 = ts[ti + 1];
                if (t1 - t0 < 1e-4) continue;
                tm = (t0 + t1) * 0.5;
                mx = a[0] + (tm * rx);
                my = a[1] + (tm * ry);
                inSolid = VghLantern__DiagPrim__PointInRing2d(mx, my, outerRing);
                if (inSolid && Array.isArray(holeRings)) {
                    for (h = 0; h < holeRings.length; h++) {
                        if (VghLantern__DiagPrim__PointInRing2d(mx, my, holeRings[h])) { inSolid = false; break; }
                    }
                }
                if (inSolid) {
                    pStart = [a[0] + (t0 * rx), a[1] + (t0 * ry)];
                    pEnd   = [a[0] + (t1 * rx), a[1] + (t1 * ry)];
                    if (activeRun) {
                        var last = activeRun[activeRun.length - 1];
                        if (Math.hypot(last[0] - pStart[0], last[1] - pStart[1]) < 1e-3) {
                            activeRun.push(pEnd);
                        } else {
                            flushRun();
                            activeRun = [pStart, pEnd];
                        }
                    } else {
                        activeRun = [pStart, pEnd];
                    }
                } else {
                    flushRun();
                }
            }
        }
        flushRun();
        return runs;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Render Light Botanical End-Grain Growth Rings & Medullary Rays
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__PushTimberEndGrain(prims, outerPts, holeRings, spStyle, seedText) {
        if (!spStyle || !Array.isArray(outerPts) || outerPts.length < 3) return;

        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, i;
        for (i = 0; i < outerPts.length; i++) {
            if (outerPts[i][0] < minX) minX = outerPts[i][0];
            if (outerPts[i][0] > maxX) maxX = outerPts[i][0];
            if (outerPts[i][1] < minY) minY = outerPts[i][1];
            if (outerPts[i][1] > maxY) maxY = outerPts[i][1];
        }
        var bbox  =  { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
        var drawW =  Math.max(1, maxX - minX);
        var drawH =  Math.max(1, maxY - minY);

        // Laminated plywood veneers (cross-banded plies)
        if (spStyle.GrainStyle === 'plywood') {
            var plies = Math.max(3, spStyle.PlyCount || 5);
            var horizontal = drawW >= drawH;
            var pIdx, frac, coord, runs, ri2;
            for (pIdx = 1; pIdx < plies; pIdx++) {
                frac  = pIdx / plies;
                coord = horizontal ? (minY + (drawH * frac)) : (minX + (drawW * frac));
                var glueSeg = horizontal ? [[minX - 0.5, coord], [maxX + 0.5, coord]] : [[coord, minY - 0.5], [coord, maxY + 0.5]];
                runs = VghLantern__DiagPrim__ClipPolylineToSection(glueSeg, outerPts, holeRings, bbox);
                for (ri2 = 0; ri2 < runs.length; ri2++) {
                    prims.push({ Kind: 'Polyline', Points: runs[ri2], Stroke: spStyle.RingColour, StrokeMm: 0.095 });
                }
            }
            return;
        }

        // Deterministic per-profile seed so boards vary naturally without flicker across redraws
        var hash = 0, si2, str = String(seedText || spStyle.Key || '');
        for (si2 = 0; si2 < str.length; si2++) hash = ((hash * 31) + str.charCodeAt(si2)) & 0x7fff;
        var flipSide = (hash % 2 === 1) ? -1 : 1;

        var pithX, pithY;
        if (drawH > drawW * 1.35) {
            pithX = (flipSide > 0) ? (minX - (drawH * 0.52)) : (maxX + (drawH * 0.52));
            pithY = maxY + (drawH * 0.16);
        } else {
            pithX = ((minX + maxX) * 0.5) + (flipSide * drawW * 0.42);
            pithY = maxY + (drawH * 0.52);
        }

        var corners = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]];
        var rMin = Infinity, rMax = -Infinity, thMin = Infinity, thMax = -Infinity, ci, dx, dy, dist, ang;
        for (ci = 0; ci < corners.length; ci++) {
            dx   = corners[ci][0] - pithX;
            dy   = corners[ci][1] - pithY;
            dist = Math.hypot(dx, dy);
            ang  = Math.atan2(dy, dx);
            if (dist < rMin) rMin = dist;
            if (dist > rMax) rMax = dist;
            if (ang  < thMin) thMin = ang;
            if (ang  > thMax) thMax = ang;
        }
        // Guard against atan2 branch wrap-around (-PI / +PI) when pith sits to the right (pithX > maxX)
        if (thMax - thMin > Math.PI) {
            thMin = Infinity; thMax = -Infinity;
            for (ci = 0; ci < corners.length; ci++) {
                ang = Math.atan2(corners[ci][1] - pithY, corners[ci][0] - pithX);
                if (ang < 0) ang += Math.PI * 2;
                if (ang < thMin) thMin = ang;
                if (ang > thMax) thMax = ang;
            }
        }
        rMin  = Math.max(1.2, rMin - 1.5);
        rMax  = rMax + 1.5;
        thMin -= 0.14;
        thMax += 0.14;

        var ringStep  = Math.max(1.45, spStyle.RingPitchMm || 2.0);
        var isConifer = (spStyle.GrainStyle === 'coniferSoftwood' || spStyle.GrainStyle === 'wideSoftwood');
        var isOak     = (spStyle.GrainStyle === 'ringPorousOak');
        var chordCnt  = 20;
        var ringIdx   = 0, r, arcPts, sIdx, th, rWobble, clippedArcs, ca;

        // 1. Annual growth-ring arcs in light species grain colour
        for (r = rMin; r <= rMax; r += ringStep, ringIdx++) {
            arcPts = [];
            for (sIdx = 0; sIdx <= chordCnt; sIdx++) {
                th      = thMin + (((thMax - thMin) * sIdx) / chordCnt);
                rWobble = r + (ringStep * 0.085 * Math.sin((th * 3.0) + (ringIdx * 0.85)));
                arcPts.push([pithX + (rWobble * Math.cos(th)), pithY + (rWobble * Math.sin(th))]);
            }
            clippedArcs = VghLantern__DiagPrim__ClipPolylineToSection(arcPts, outerPts, holeRings, bbox);
            var ringStroke = isConifer
                ? ((ringIdx % 2 === 0) ? 0.115 : 0.075)
                : (isOak ? 0.11 : 0.09);
            var ringCol = (isConifer && ringIdx % 2 === 1) ? spStyle.RayColour : spStyle.RingColour;
            for (ca = 0; ca < clippedArcs.length; ca++) {
                prims.push({
                    Kind     : 'Polyline',
                    Points   : clippedArcs[ca],
                    Stroke   : ringCol,
                    StrokeMm : ringStroke
                });
            }
        }

        // 2. Radial medullary rays running perpendicular across the growth rings
        var rayStepRad = Math.max(6, spStyle.RayStepDeg || 12) * (Math.PI / 180);
        var thStart    = Math.floor(thMin / rayStepRad) * rayStepRad;
        var rayIdx     = 0, thRay, raySeg, clippedRays, cr;
        for (thRay = thStart; thRay <= thMax; thRay += rayStepRad, rayIdx++) {
            raySeg = [
                [pithX + (rMin * Math.cos(thRay)), pithY + (rMin * Math.sin(thRay))],
                [pithX + (rMax * Math.cos(thRay)), pithY + (rMax * Math.sin(thRay))]
            ];
            clippedRays = VghLantern__DiagPrim__ClipPolylineToSection(raySeg, outerPts, holeRings, bbox);
            var rayStroke = isOak ? ((rayIdx % 2 === 0) ? 0.125 : 0.075) : 0.075;
            var rayDash   = isOak
                ? ((rayIdx % 2 === 0) ? [2.8, 0.7] : [1.2, 1.0])
                : (isConifer ? [1.1, 1.35] : [1.45, 0.9]);
            for (cr = 0; cr < clippedRays.length; cr++) {
                prims.push({
                    Kind     : 'Polyline',
                    Points   : clippedRays[cr],
                    Stroke   : spStyle.RayColour,
                    StrokeMm : rayStroke,
                    Dash     : rayDash
                });
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Signed Area of a 2D Ring ([ [x,y], ... ])
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__SignedArea2d(ring) {
        var area  =  0;
        var i, a, b;
        for (i = 0; i < ring.length; i++) {
            a     =  ring[i];
            b     =  ring[(i + 1) % ring.length];
            area +=  (a[0] * b[1]) - (b[0] * a[1]);
        }
        return area * 0.5;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Simplify a Closed 2D Ring for Lightweight 3D Isometric Extrusion
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__DecimateRing(ring, tolMm) {
        if (!Array.isArray(ring) || ring.length <= 14) return ring;

        function rdpOpen(seq, tol) {
            if (seq.length <= 2) return seq;
            var a = seq[0], b = seq[seq.length - 1];
            var dx = b[0] - a[0], dy = b[1] - a[1];
            var L = Math.hypot(dx, dy);
            var bestI = -1, bestD = -1, i, p, d;
            for (i = 1; i < seq.length - 1; i++) {
                p = seq[i];
                d = L > 1e-6 ? (Math.abs((dy * p[0]) - (dx * p[1]) + (b[0] * a[1]) - (b[1] * a[0])) / L) : Math.hypot(p[0] - a[0], p[1] - a[1]);
                if (d > bestD) { bestD = d; bestI = i; }
            }
            if (bestD > tol) {
                var left  = rdpOpen(seq.slice(0, bestI + 1), tol);
                var right = rdpOpen(seq.slice(bestI), tol);
                return left.slice(0, -1).concat(right);
            }
            return [a, b];
        }

        var p0 = ring[0], farIdx = 1, farD = -1, k, dist;
        for (k = 1; k < ring.length; k++) {
            dist = Math.hypot(ring[k][0] - p0[0], ring[k][1] - p0[1]);
            if (dist > farD) { farD = dist; farIdx = k; }
        }
        var h1 = rdpOpen(ring.slice(0, farIdx + 1), tolMm);
        var h2 = rdpOpen(ring.slice(farIdx).concat([p0]), tolMm);
        var out = h1.slice(0, -1).concat(h2.slice(0, -1));
        return out.length >= 4 ? out : ring;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clip a Closed 2D Ring Against Half-Plane (yf >= 0 or yf <= 0)
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__ClipRingAtZeroX(ring, keepPositive) {
        var out  =  [];
        var i, p, q, px, qx, pIn, qIn, t, iy;
        for (i = 0; i < ring.length; i++) {
            p   =  ring[i];
            q   =  ring[(i + 1) % ring.length];
            px  =  p[0];
            qx  =  q[0];
            pIn =  keepPositive ? (px >= -1e-5) : (px <= 1e-5);
            qIn =  keepPositive ? (qx >= -1e-5) : (qx <= 1e-5);
            if (pIn) out.push([keepPositive ? Math.max(0, px) : Math.min(0, px), p[1]]);
            if (pIn !== qIn && Math.abs(qx - px) > 1e-7) {
                t   =  (0 - px) / (qx - px);
                iy  =  p[1] + (t * (q[1] - p[1]));
                out.push([0, iy]);
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Centred 2D Cross-Section Outline for an Item
    // ------------------------------------------------------------
    // Returns { Outer: [[sx, sy]...], Holes: [[[sx, sy]...]...], WidthMm, HeightMm }
    // centred about (0, 0) with +sx across and +sy up, Outer wound CCW.
    function VghLantern__DiagPrim__ResolveSectionOutline(item, st) {
        var k, a, i, h;

        if (item.CutKind === 'octBlock') {
            var af   =  Number(item.FinalThicknessMm) || Number(item.SectionWidthMm) || 135;
            var rad  =  (af * 0.5) / Math.cos(Math.PI / 8);
            var oct  =  [];
            for (k = 0; k < 8; k++) {
                a  =  ((k * 45) + 22.5) * (Math.PI / 180);
                oct.push([rad * Math.cos(a), rad * Math.sin(a)]);
            }
            return { Outer: oct, Holes: [], WidthMm: af, HeightMm: af, IsOctBlock: true };
        }

        var entry  =  (st.ProfileOutlines && item.ProfileId) ? st.ProfileOutlines[item.ProfileId] : null;
        var outer  =  null;
        var holes  =  [];

        if (entry && Array.isArray(entry.Outer) && entry.Outer.length >= 3) {
            outer  =  entry.Outer.map(function(pt) { return [Number(pt[0]) || 0, Number(pt[1]) || 0]; });
            if (Array.isArray(entry.Holes)) {
                for (h = 0; h < entry.Holes.length; h++) {
                    if (Array.isArray(entry.Holes[h]) && entry.Holes[h].length >= 3) {
                        holes.push(entry.Holes[h].map(function(pt) { return [Number(pt[0]) || 0, Number(pt[1]) || 0]; }));
                    }
                }
            }

            // Pitch-dependent timber beam depth stretch above the 24 mm moulded bottom nose
            if ((item.ProfileId === '47_2021' || item.ProfileId === '48_2021') && Number(item.FinalWidthMm) > 60) {
                var rawMinY  =  Infinity, rawMaxY = -Infinity;
                for (i = 0; i < outer.length; i++) {
                    if (outer[i][1] < rawMinY) rawMinY = outer[i][1];
                    if (outer[i][1] > rawMaxY) rawMaxY = outer[i][1];
                }
                var authoredH  =  rawMaxY - rawMinY;
                var deltaH     =  Number(item.FinalWidthMm) - authoredH;
                if (Math.abs(deltaH) > 0.5) {
                    var splitY  =  rawMinY + 30;
                    for (i = 0; i < outer.length; i++) {
                        if (outer[i][1] > splitY) outer[i][1] += deltaH;
                    }
                }
            }
        } else {
            var fw  =  Number(item.SectionWidthMm)  || Number(item.FinalThicknessMm) || 40;
            var fh  =  Number(item.SectionHeightMm) || Number(item.FinalWidthMm)     || 40;
            outer   =  [[-fw * 0.5, -fh * 0.5], [fw * 0.5, -fh * 0.5], [fw * 0.5, fh * 0.5], [-fw * 0.5, fh * 0.5]];
        }

        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (i = 0; i < outer.length; i++) {
            if (outer[i][0] < minX) minX = outer[i][0];
            if (outer[i][0] > maxX) maxX = outer[i][0];
            if (outer[i][1] < minY) minY = outer[i][1];
            if (outer[i][1] > maxY) maxY = outer[i][1];
        }
        var midX  =  (minX + maxX) * 0.5;
        var midY  =  (minY + maxY) * 0.5;
        var centOuter = outer.map(function(pt) { return [pt[0] - midX, pt[1] - midY]; });
        if (VghLantern__DiagPrim__SignedArea2d(centOuter) < 0) centOuter.reverse();

        var centHoles = [];
        for (h = 0; h < holes.length; h++) {
            var ch = holes[h].map(function(pt) { return [pt[0] - midX, pt[1] - midY]; });
            if (VghLantern__DiagPrim__SignedArea2d(ch) > 0) ch.reverse();
            centHoles.push(ch);
        }

        return {
            Outer    : centOuter,
            Holes    : centHoles,
            WidthMm  : Math.max(1, maxX - minX),
            HeightMm : Math.max(1, maxY - minY)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build End-Profile Cross-Section Cell Diagram ("Profile" Column)
    // ------------------------------------------------------------
    // Renders the member's true 2D cross-section proportionally centred in its
    // cell (including species-specific timber fills, light botanical end-grain
    // growth rings + medullary rays, and hollow aluminium cavities) with uniform
    // 0.22 mm architectural outline weight and W x H mm section dimensions.
    function VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram(item, style, fillColour) {
        var st       =  VghLantern__DiagPrim__Style(style);
        var W        =  st.ProfileCellWidthMm;
        var H        =  st.ProfileCellHeightMm;
        var prims    =  [];
        var spStyle  =  VghLantern__DiagPrim__ResolveTimberSpecies(item, st);
        var baseFill =  spStyle ? spStyle.Fill : (fillColour || st.AluminiumFillColour);
        if (!spStyle && item && item.IsPowderCoated) {
            baseFill = VghLantern__DiagPrim__ShadeHex(baseFill, 0.93);
        }

        var sec    =  VghLantern__DiagPrim__ResolveSectionOutline(item, st);
        var cx     =  W * 0.5;
        var cy     =  14.2;
        var boxW   =  W - 7.0;
        var boxH   =  20.5;
        var scale  =  Math.min(boxW / sec.WidthMm, boxH / sec.HeightMm);

        // Subtle centre datum crosshairs behind the section
        prims.push({ Kind: 'Polyline', Points: [[3.2, cy], [W - 3.2, cy]], Stroke: '#dce3e8', StrokeMm: 0.13, Dash: [0.9, 0.7] });
        prims.push({ Kind: 'Polyline', Points: [[cx, 2.8], [cx, 25.6]],   Stroke: '#dce3e8', StrokeMm: 0.13, Dash: [0.9, 0.7] });

        function mapRing(ring) {
            return ring.map(function(pt) {
                return [cx + (pt[0] * scale), cy - (pt[1] * scale)];
            });
        }

        var outerPts  =  mapRing(sec.Outer);
        var holeRings =  sec.Holes.map(mapRing);

        if (spStyle) {
            // 1. Solid species-accurate base timber fill
            prims.push({
                Kind     : 'Polygon',
                Points   : outerPts,
                Fill     : baseFill,
                Stroke   : 'none',
                StrokeMm : 0
            });
            // 2. Light botanical end-grain growth rings & radial medullary rays clipped inside section
            VghLantern__DiagPrim__PushTimberEndGrain(prims, outerPts, holeRings, spStyle, (item && (item.ProfileId || item.Code)) || '');
            // 3. Crisp uniform 0.22 mm outer perimeter stroke capping grain endpoints cleanly
            prims.push({
                Kind     : 'Polygon',
                Points   : outerPts,
                Fill     : 'none',
                Stroke   : st.InkColour,
                StrokeMm : 0.22
            });
        } else {
            prims.push({
                Kind     : 'Polygon',
                Points   : outerPts,
                Fill     : baseFill,
                Stroke   : st.InkColour,
                StrokeMm : 0.22
            });
        }

        var h;
        for (h = 0; h < holeRings.length; h++) {
            prims.push({
                Kind     : 'Polygon',
                Points   : holeRings[h],
                Fill     : '#ffffff',
                Stroke   : st.InkColour,
                StrokeMm : 0.17
            });
        }

        var dimLabel  =  sec.IsOctBlock
            ? (Math.round(sec.WidthMm) + ' A/F')
            : (Math.round(sec.WidthMm) + ' \u00D7 ' + Math.round(sec.HeightMm));
        prims.push({
            Kind      : 'Text',
            X         : cx,
            BaselineY : H - 2.1,
            Text      : dimLabel,
            FontMm    : 2.35,
            Weight    : 'bold',
            Colour    : '#4e5d68',
            Align     : 'center'
        });

        return { WidthMm: W, HeightMm: H, Primitives: prims };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compute 3D Outward Normal of a Polygon via Newell's Method
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__NewellNormal(pts3d, flipSign) {
        var nx = 0, ny = 0, nz = 0;
        var i, a, b;
        for (i = 0; i < pts3d.length; i++) {
            a   =  pts3d[i];
            b   =  pts3d[(i + 1) % pts3d.length];
            nx +=  (a[1] - b[1]) * (a[2] + b[2]);
            ny +=  (a[2] - b[2]) * (a[0] + b[0]);
            nz +=  (a[0] - b[0]) * (a[1] + b[1]);
        }
        var len  =  Math.hypot(nx, ny, nz);
        if (len < 1e-9) return [0, 0, 1];
        var s    =  flipSign / len;
        return [nx * s, ny * s, nz * s];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push an Architectural Oblique/Isometric Dimension Line
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__PushObliqueDim(prims, p1, p2, dirX, dirY, distMm, label, dimColour, labelSide, silhouettePts) {
        var minClear  =  distMm;
        if (Array.isArray(silhouettePts) && silhouettePts.length > 0) {
            var baseProj = Math.max((p1[0] * dirX) + (p1[1] * dirY), (p2[0] * dirX) + (p2[1] * dirY));
            var maxSil   = -Infinity, si;
            for (si = 0; si < silhouettePts.length; si++) {
                var sp = (silhouettePts[si][0] * dirX) + (silhouettePts[si][1] * dirY);
                if (sp > maxSil) maxSil = sp;
            }
            if ((maxSil - baseProj) + 3.4 > minClear) {
                minClear = (maxSil - baseProj) + 3.4;
            }
        }

        var d1x  =  (p1[0] + (dirX * minClear));
        var d1y  =  (p1[1] + (dirY * minClear));
        var d2x  =  (p2[0] + (dirX * minClear));
        var d2y  =  (p2[1] + (dirY * minClear));
        if (Array.isArray(silhouettePts) && silhouettePts.length > 0) {
            // Re-project both endpoints onto the same parallel offset line beyond the extreme anchor
            var targetLine = Math.max((p1[0] * dirX) + (p1[1] * dirY), (p2[0] * dirX) + (p2[1] * dirY)) + minClear;
            var s1 = targetLine - ((p1[0] * dirX) + (p1[1] * dirY));
            var s2 = targetLine - ((p2[0] * dirX) + (p2[1] * dirY));
            d1x = p1[0] + (dirX * s1); d1y = p1[1] + (dirY * s1);
            d2x = p2[0] + (dirX * s2); d2y = p2[1] + (dirY * s2);
        }

        var over =  0.85;
        var tick =  0.85;

        prims.push({ Kind: 'Polyline', Points: [[p1[0] + (dirX * 0.55), p1[1] + (dirY * 0.55)], [d1x + (dirX * over), d1y + (dirY * over)]], Stroke: dimColour, StrokeMm: 0.15 });
        prims.push({ Kind: 'Polyline', Points: [[p2[0] + (dirX * 0.55), p2[1] + (dirY * 0.55)], [d2x + (dirX * over), d2y + (dirY * over)]], Stroke: dimColour, StrokeMm: 0.15 });
        prims.push({ Kind: 'Polyline', Points: [[d1x - tick, d1y + tick], [d1x + tick, d1y - tick]], Stroke: dimColour, StrokeMm: 0.23 });
        prims.push({ Kind: 'Polyline', Points: [[d2x - tick, d2y + tick], [d2x + tick, d2y - tick]], Stroke: dimColour, StrokeMm: 0.23 });

        var mx       =  (d1x + d2x) * 0.5;
        var my       =  (d1y + d2y) * 0.5;
        var spanDx   =  d2x - d1x;
        var spanDy   =  d2y - d1y;
        var spanLen  =  Math.hypot(spanDx, spanDy) || 1;
        var uxSpan   =  spanDx / spanLen;
        var uySpan   =  spanDy / spanLen;
        var gapHalf  =  Math.max(4.8, (String(label || '').length * 0.69) + 1.0);

        if (labelSide === 'right') {
            prims.push({ Kind: 'Polyline', Points: [[d1x, d1y], [d2x, d2y]], Stroke: dimColour, StrokeMm: 0.21 });
            prims.push({
                Kind      : 'Text',
                X         : mx + 1.5,
                BaselineY : my + 0.80,
                Text      : label,
                FontMm    : 2.38,
                Weight    : 'bold',
                Colour    : dimColour,
                Align     : 'left'
            });
            return;
        }

        if (spanLen > (gapHalf * 2) + 4.0) {
            prims.push({ Kind: 'Polyline', Points: [[d1x, d1y], [mx - (uxSpan * gapHalf), my - (uySpan * gapHalf)]], Stroke: dimColour, StrokeMm: 0.21 });
            prims.push({ Kind: 'Polyline', Points: [[mx + (uxSpan * gapHalf), my + (uySpan * gapHalf)], [d2x, d2y]], Stroke: dimColour, StrokeMm: 0.21 });
            prims.push({
                Kind      : 'Text',
                X         : mx,
                BaselineY : my + 0.80,
                Text      : label,
                FontMm    : 2.38,
                Weight    : 'bold',
                Colour    : dimColour,
                Align     : 'center'
            });
        } else {
            prims.push({ Kind: 'Polyline', Points: [[d1x, d1y], [d2x, d2y]], Stroke: dimColour, StrokeMm: 0.21 });
            prims.push({
                Kind      : 'Text',
                X         : mx,
                BaselineY : labelSide ? (my - 1.35) : (my + 2.75),
                Text      : label,
                FontMm    : 2.38,
                Weight    : 'bold',
                Colour    : dimColour,
                Align     : 'center'
            });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Build 3D Mini-Isometric Cut & Mitre Diagram (Long & Short Edges)
    // ------------------------------------------------------------
    // Extrudes the member's actual 2D profile in true right-handed orthographic
    // axonometric projection, slices both ends by their real 3D cut planes
    // (square, elevation plumb, parallel hip plumb, 45 deg plan mitre, compound
    // hip plumb-mitre, or double-bevel V-mitre), splits long members cleanly in
    // 3D across a mid-span break gap, shades visible faces + cut end caps, draws
    // crisp silhouette/crease ink edges, and annotates Long/Short edges in red.
    function VghLantern__Specification__DiagramPrimitives__BuildCutBarDiagram(item, style, fillColour) {
        var st        =  VghLantern__DiagPrim__Style(style);
        var W         =  st.IsoCellWidthMm;
        var H         =  st.IsoCellHeightMm;
        var prims     =  [];
        var spIso     =  VghLantern__DiagPrim__ResolveTimberSpecies(item, st);
        var baseFill  =  spIso ? spIso.Fill : (fillColour || st.TimberFillColour);
        if (!spIso && item && item.IsPowderCoated) {
            baseFill = VghLantern__DiagPrim__ShadeHex(baseFill, 0.93);
        }
        var ink       =  st.InkColour;
        var arrisInk  =  VghLantern__DiagPrim__BlendHex(baseFill, ink, 0.46);
        var dim       =  st.DimensionColour;

        // SPECIAL CASE | Turned Octagonal Ridge Block (3D Isometric Standing Prism)
        if (item.CutKind === 'octBlock') {
            var secOct  =  VghLantern__DiagPrim__ResolveSectionOutline(item, st);
            var octRing =  secOct.Outer;
            var af      =  secOct.WidthMm;
            var hPrism  =  af * 1.15;
            var yawOct  =  28 * (Math.PI / 180);
            var elvOct  =  24 * (Math.PI / 180);
            var uxO = [Math.cos(yawOct), Math.sin(yawOct), 0];
            var uyO = [-Math.sin(yawOct) * Math.sin(elvOct), Math.cos(yawOct) * Math.sin(elvOct), Math.cos(elvOct)];
            var vcO = [Math.sin(yawOct) * Math.cos(elvOct), -Math.cos(yawOct) * Math.cos(elvOct), Math.sin(elvOct)];

            var octFaces = [];
            var visSides = [];
            var oi, oNext, p0, p1, q0, q1, fn, sideVis;
            for (oi = 0; oi < octRing.length; oi++) {
                oNext = (oi + 1) % octRing.length;
                p0 = [octRing[oi][0],    octRing[oi][1],    0];
                p1 = [octRing[oNext][0], octRing[oNext][1], 0];
                q1 = [octRing[oNext][0], octRing[oNext][1], hPrism];
                q0 = [octRing[oi][0],    octRing[oi][1],    hPrism];
                fn = VghLantern__DiagPrim__NewellNormal([p0, p1, q1, q0], 1);
                sideVis = ((fn[0] * vcO[0]) + (fn[1] * vcO[1]) + (fn[2] * vcO[2])) > 0.01;
                visSides.push(sideVis);
                if (sideVis) {
                    octFaces.push({ Pts: [p0, p1, q1, q0], Shade: 0.88 + (0.14 * Math.max(0, -fn[1])) });
                }
            }
            var topCap = octRing.map(function(pt) { return [pt[0], pt[1], hPrism]; });
            octFaces.push({ Pts: topCap, Shade: 1.12, IsTopCap: true });

            var minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
            octFaces.forEach(function(fc) {
                fc.Pts.forEach(function(p) {
                    var u = (p[0] * uxO[0]) + (p[1] * uxO[1]);
                    var v = -((p[0] * uyO[0]) + (p[1] * uyO[1]) + (p[2] * uyO[2]));
                    if (u < minU) minU = u; if (u > maxU) maxU = u;
                    if (v < minV) minV = v; if (v > maxV) maxV = v;
                });
            });
            var scO  =  Math.min(25 / Math.max(1, maxU - minU), 21.5 / Math.max(1, maxV - minV));
            var oxO  =  (W * 0.39) - (((minU + maxU) * 0.5) * scO);
            var oyO  =  (H * 0.49) - (((minV + maxV) * 0.5) * scO);
            function projO(p) {
                var u = (p[0] * uxO[0]) + (p[1] * uxO[1]);
                var v = -((p[0] * uyO[0]) + (p[1] * uyO[1]) + (p[2] * uyO[2]));
                return [oxO + (u * scO), oyO + (v * scO)];
            }
            var rightMostPt = octRing[0], bestOctU = -Infinity;
            octRing.forEach(function(pt) {
                var u = (pt[0] * uxO[0]) + (pt[1] * uxO[1]);
                if (u > bestOctU) { bestOctU = u; rightMostPt = pt; }
            });
            octFaces.forEach(function(fc) {
                var fcCol = VghLantern__DiagPrim__ShadeHex(baseFill, fc.Shade);
                var pts2  = fc.Pts.map(projO);
                prims.push({
                    Kind     : 'Polygon',
                    Points   : pts2,
                    Fill     : fcCol,
                    Stroke   : fcCol,
                    StrokeMm : 0.07
                });
                if (fc.IsTopCap && spIso) {
                    VghLantern__DiagPrim__PushTimberEndGrain(prims, pts2, [], spIso, 'octTop');
                }
            });
            // Two-tier edge hierarchy: 0.22 mm outer silhouette contour vs 0.11 mm interior facet arrises
            for (oi = 0; oi < octRing.length; oi++) {
                oNext = (oi + 1) % octRing.length;
                var oPrev = (oi + octRing.length - 1) % octRing.length;
                var b0 = projO([octRing[oi][0], octRing[oi][1], 0]);
                var b1 = projO([octRing[oNext][0], octRing[oNext][1], 0]);
                var t0 = projO([octRing[oi][0], octRing[oi][1], hPrism]);
                var t1 = projO([octRing[oNext][0], octRing[oNext][1], hPrism]);
                if (visSides[oi] !== visSides[oPrev]) {
                    prims.push({ Kind: 'Polyline', Points: [b0, t0], Stroke: ink, StrokeMm: 0.22 });
                } else if (visSides[oi] && visSides[oPrev]) {
                    prims.push({ Kind: 'Polyline', Points: [b0, t0], Stroke: arrisInk, StrokeMm: 0.11 });
                }
                if (visSides[oi]) {
                    prims.push({ Kind: 'Polyline', Points: [b0, b1], Stroke: ink, StrokeMm: 0.22 });
                    prims.push({ Kind: 'Polyline', Points: [t0, t1], Stroke: arrisInk, StrokeMm: 0.11 });
                } else {
                    prims.push({ Kind: 'Polyline', Points: [t0, t1], Stroke: ink, StrokeMm: 0.22 });
                }
            }
            var bTop = projO([rightMostPt[0], rightMostPt[1], hPrism]);
            var bBot = projO([rightMostPt[0], rightMostPt[1], 0]);
            VghLantern__DiagPrim__PushObliqueDim(prims, bTop, bBot, 1, 0, 3.6, item.LongEdgeMm + ' mm', dim, 'right', null);
            prims.push({ Kind: 'Text', X: W * 0.42, BaselineY: H - 2.0, Text: 'Turned Octagonal Block (' + Math.round(af) + ' A/F)', FontMm: 1.85, Weight: 'normal', Colour: '#5a6872', Align: 'center' });
            return { WidthMm: W, HeightMm: H, Primitives: prims };
        }

        // 1. RESOLVE & ORIENT 2D SECTION FOR 3D EXTRUSION
        var sec         =  VghLantern__DiagPrim__ResolveSectionOutline(item, st);
        var charS       =  Math.max(sec.WidthMm, sec.HeightMm, 24);
        var decimateTol =  Math.max(0.45, charS * 0.014);
        var ring2d      =  VghLantern__DiagPrim__DecimateRing(sec.Outer, decimateTol);
        var holes2d     =  sec.Holes.map(function(hr) { return VghLantern__DiagPrim__DecimateRing(hr, decimateTol); });
        var cutKind     =  item.CutKind || 'square';
        var longEdge    =  Number(item.LongEdgeMm) || 0;
        var shortEdge   =  Number(item.ShortEdgeMm) || longEdge;
        var hasDiff     =  Math.abs(longEdge - shortEdge) >= 1;

        if (cutKind === 'mitre45Ext') {
            ring2d = ring2d.map(function(pt) { return [-pt[0], pt[1]]; }).reverse();
            holes2d = holes2d.map(function(hr) { return hr.map(function(pt) { return [-pt[0], pt[1]]; }).reverse(); });
        }
        if (VghLantern__DiagPrim__SignedArea2d(ring2d) < 0) ring2d = ring2d.slice().reverse();

        var halfW  =  sec.WidthMm  * 0.5;
        var halfH  =  sec.HeightMm * 0.5;
        var Ldraw  =  charS * 3.55;

        // 2. END-CUT PLANE FUNCTIONS xLeft(yf, z) AND xRight(yf, z)
        var leftCutOnly  =  (cutKind === 'plumbOneEnd' && hasDiff && Number(item.LeftCutDeg) < 89.9 && Number(item.RightCutDeg) >= 89.9);
        var kLeftZ = 0, kRightZ = 0, kRightY = 0, kMitreY = 0, kVPlan = 0;

        if (cutKind === 'plumbOneEnd' && hasDiff) {
            if (leftCutOnly) {
                kLeftZ  =  Math.min(0.95, Math.max(0.30, Math.tan((90 - Number(item.LeftCutDeg)) * (Math.PI / 180))));
            } else {
                kRightZ =  Math.min(0.95, Math.max(0.30, Math.tan((90 - Number(item.RightCutDeg)) * (Math.PI / 180))));
            }
        } else if (cutKind === 'plumbBothParallel' && hasDiff) {
            kLeftZ  =  Math.min(0.85, Math.max(0.28, Math.tan((90 - Number(item.LeftCutDeg)) * (Math.PI / 180))));
            kRightZ =  kLeftZ;
        } else if (cutKind === 'compoundHip') {
            kRightZ =  Math.min(0.85, Math.max(0.25, Math.tan((90 - Number(item.RightCutDeg || 67.5)) * (Math.PI / 180))));
            var planDeg = Number(item.RightPlanMitreDeg) || 45;
            kRightY =  Math.min(1.05, Math.max(0.35, Math.tan((90 - planDeg) * (Math.PI / 180)))) * 0.88;
        } else if (cutKind === 'mitre45Ext' || cutKind === 'mitre45Int') {
            kMitreY =  Math.min((Ldraw * 0.28) / Math.max(1, sec.WidthMm), 0.78);
        } else if (cutKind === 'vMitrePlanBoth') {
            kVPlan  =  Math.min((Ldraw * 0.26) / Math.max(1, halfW), 1.05);
        }

        var compMaxOff = 0, compMinOff = 0;
        if (cutKind === 'compoundHip') {
            compMaxOff = -Infinity; compMinOff = Infinity;
            ring2d.forEach(function(pt) {
                var off = (pt[1] * kRightZ) - (pt[0] * kRightY);
                if (off > compMaxOff) compMaxOff = off;
                if (off < compMinOff) compMinOff = off;
            });
        }

        function xAtLeft(yf, z) {
            if (cutKind === 'plumbOneEnd' && leftCutOnly)   return (halfH - z) * kLeftZ;
            if (cutKind === 'plumbBothParallel' && hasDiff) return (halfH - z) * kLeftZ;
            if (cutKind === 'mitre45Ext')                   return (halfW - yf) * kMitreY;
            if (cutKind === 'mitre45Int')                   return (yf + halfW) * kMitreY;
            if (cutKind === 'vMitrePlanBoth')               return Math.abs(yf) * kVPlan;
            return 0;
        }

        function xAtRight(yf, z) {
            if (cutKind === 'plumbOneEnd' && !leftCutOnly && hasDiff) return Ldraw - ((halfH - z) * kRightZ);
            if (cutKind === 'plumbBothParallel' && hasDiff)           return (Ldraw - (sec.HeightMm * kRightZ)) + ((halfH - z) * kRightZ);
            if (cutKind === 'compoundHip')                            return Ldraw + (((z * kRightZ) - (yf * kRightY)) - compMaxOff);
            if (cutKind === 'mitre45Ext')                             return Ldraw - ((halfW - yf) * kMitreY);
            if (cutKind === 'mitre45Int')                             return Ldraw - ((yf + halfW) * kMitreY);
            if (cutKind === 'vMitrePlanBoth')                         return Ldraw - (Math.abs(yf) * kVPlan);
            return Ldraw;
        }

        // 3. RIGHT-HANDED 3D ORTHOGRAPHIC CAMERA (ANGLED UPWARDS LEFT-TO-RIGHT)
        var yawDeg  =  -26;
        var elvDeg  =  24;
        var yaw     =  yawDeg * (Math.PI / 180);
        var elv     =  elvDeg * (Math.PI / 180);
        var ux      =  [Math.cos(yaw), Math.sin(yaw), 0];
        var uy      =  [-Math.sin(yaw) * Math.sin(elv), Math.cos(yaw) * Math.sin(elv), Math.cos(elv)];
        var vCam    =  [Math.sin(yaw) * Math.cos(elv), -Math.cos(yaw) * Math.cos(elv), Math.sin(elv)];
        var vLight  =  [-0.18, -0.58, 0.79];

        function dot3(a, b) { return (a[0] * b[0]) + (a[1] * b[1]) + (a[2] * b[2]); }
        function to3d(xVal, yf, z) { return [xVal, -yf, z]; }

        // 4. BUILD ONE OR TWO 3D PRISM SEGMENTS (WITH CLEAN 3D MID-SPAN BREAK FOR LONG BARS)
        var useBreak   =  longEdge > 380;
        var xBreakA    =  Ldraw * 0.445;
        var xBreakB    =  Ldraw * 0.555;
        var spans      =  useBreak
            ? [ { LeftFn: xAtLeft, RightFn: function() { return xBreakA; }, LeftIsBreak: false, RightIsBreak: true },
                { LeftFn: function() { return xBreakB; }, RightFn: xAtRight, LeftIsBreak: true, RightIsBreak: false } ]
            : [ { LeftFn: xAtLeft, RightFn: xAtRight, LeftIsBreak: false, RightIsBreak: false } ];

        if (vCam[0] < 0 && spans.length === 2) {
            spans = [spans[1], spans[0]];
        }

        var rawDrawables       =  [];
        var spanCandidateEdges =  [];
        var spanVisibleVerts3d =  [];
        var allPts3d           =  [];
        var cosCrease          =  Math.cos(30 * (Math.PI / 180));

        function emitCapFace(ringPts2d, holesPts2d, xFn, flipSign, isBreakCap, spanBaseOffset) {
            var cap3d  =  ringPts2d.map(function(pt) { return to3d(xFn(pt[0], pt[1]), pt[0], pt[1]); });
            var nCap   =  VghLantern__DiagPrim__NewellNormal(cap3d, flipSign);
            if (dot3(nCap, vCam) <= 0.015) return;

            var depth  =  0, ci;
            for (ci = 0; ci < cap3d.length; ci++) {
                depth += dot3(cap3d[ci], vCam);
                allPts3d.push(cap3d[ci]);
            }
            depth /= cap3d.length;

            // Front-facing planar cut caps bound a half-space of their prism piece and
            // therefore lie strictly in front of every longitudinal quad of that piece.
            var capDepth  =  spanBaseOffset + 2500 + (depth * 0.01);
            var shade     =  isBreakCap ? 0.91 : 0.84;
            rawDrawables.push({
                Kind     : 'Polygon',
                Pts      : cap3d,
                Depth    : capDepth,
                Fill     : VghLantern__DiagPrim__ShadeHex(baseFill, shade),
                Stroke   : isBreakCap ? '#5a6872' : ink,
                StrokeMm : isBreakCap ? 0.15 : 0.22,
                Dash     : isBreakCap ? [0.85, 0.55] : null
            });

            if (Array.isArray(holesPts2d)) {
                holesPts2d.forEach(function(hr) {
                    var h3d = hr.map(function(pt) { return to3d(xFn(pt[0], pt[1]), pt[0], pt[1]); });
                    rawDrawables.push({
                        Kind     : 'Polygon',
                        Pts      : h3d,
                        Depth    : capDepth + 0.05,
                        Fill     : VghLantern__DiagPrim__ShadeHex(baseFill, 0.66),
                        Stroke   : ink,
                        StrokeMm : 0.16,
                        Dash     : null
                    });
                });
            }
        }

        var si, sp, nPts = ring2d.length;
        for (si = 0; si < spans.length; si++) {
            sp  =  spans[si];
            var spanBaseOffset = si * 10000;
            var segFaces = [];
            var segCands = [];
            var segVis3d = [];
            var k, kNext, pA, pB, pC, pD, nQuad, vis, centroid, shadeF;

            for (k = 0; k < nPts; k++) {
                kNext = (k + 1) % nPts;
                var a2 = ring2d[k], b2 = ring2d[kNext];
                pA = to3d(sp.LeftFn(a2[0], a2[1]),  a2[0], a2[1]);
                pB = to3d(sp.RightFn(a2[0], a2[1]), a2[0], a2[1]);
                pC = to3d(sp.RightFn(b2[0], b2[1]), b2[0], b2[1]);
                pD = to3d(sp.LeftFn(b2[0], b2[1]),  b2[0], b2[1]);
                allPts3d.push(pA, pB);

                var ex = pB[0] - pA[0], ey = pB[1] - pA[1], ez = pB[2] - pA[2];
                var rx = pD[0] - pA[0], ry = pD[1] - pA[1], rz = pD[2] - pA[2];
                var nx = (ey * rz) - (ez * ry);
                var ny = (ez * rx) - (ex * rz);
                var nz = (ex * ry) - (ey * rx);
                var nl = Math.hypot(nx, ny, nz) || 1;
                nQuad  = [nx / nl, ny / nl, nz / nl];
                vis    = dot3(nQuad, vCam) > 0.002;
                centroid = [
                    (pA[0] + pB[0] + pC[0] + pD[0]) * 0.25,
                    (pA[1] + pB[1] + pC[1] + pD[1]) * 0.25,
                    (pA[2] + pB[2] + pC[2] + pD[2]) * 0.25
                ];
                shadeF = 0.89 + (0.24 * Math.max(0, dot3(nQuad, vLight)));
                segFaces.push({
                    Pts   : [pA, pB, pC, pD],
                    EdgeA : pA,
                    EdgeB : pB,
                    Norm  : nQuad,
                    Vis   : vis,
                    Depth : dot3(centroid, vCam),
                    Fill  : VghLantern__DiagPrim__ShadeHex(baseFill, shadeF)
                });
            }

            segFaces.forEach(function(q) {
                if (!q.Vis) return;
                segVis3d.push(q.Pts[0], q.Pts[1], q.Pts[2], q.Pts[3]);
                rawDrawables.push({
                    Kind     : 'Polygon',
                    Pts      : q.Pts,
                    Depth    : spanBaseOffset + q.Depth,
                    Fill     : q.Fill,
                    Stroke   : q.Fill,
                    StrokeMm : 0.07,
                    Dash     : null
                });
            });

            // Collect candidate longitudinal edges; outer 0.22 mm contour vs 0.11 mm
            // screen-spaced interior arrises are resolved once proj3d scale is known.
            for (k = 0; k < nPts; k++) {
                var currF = segFaces[k];
                var prevF = segFaces[(k + nPts - 1) % nPts];
                if (!currF.Vis && !prevF.Vis) continue;
                var isSil    = (currF.Vis !== prevF.Vis);
                var dotN     = dot3(currF.Norm, prevF.Norm);
                var isCrease = (currF.Vis && prevF.Vis && dotN < cosCrease);
                if (isSil || isCrease) {
                    var lineDepth = Math.max(currF.Vis ? currF.Depth : -1e9, prevF.Vis ? prevF.Depth : -1e9) + 0.015;
                    segCands.push({
                        SpanOffset : spanBaseOffset,
                        LineDepth  : lineDepth,
                        A          : currF.EdgeA,
                        B          : currF.EdgeB,
                        IsSil      : isSil,
                        Priority   : (isSil ? 2.0 : 0.0) + (1.0 - dotN)
                    });
                }
            }
            spanCandidateEdges.push(segCands);
            spanVisibleVerts3d.push(segVis3d);

            if (cutKind === 'vMitrePlanBoth' && !sp.LeftIsBreak) {
                var lPos = VghLantern__DiagPrim__ClipRingAtZeroX(ring2d, true);
                var lNeg = VghLantern__DiagPrim__ClipRingAtZeroX(ring2d, false);
                if (lPos.length >= 3) emitCapFace(lPos, null, sp.LeftFn, 1, false, spanBaseOffset);
                if (lNeg.length >= 3) emitCapFace(lNeg, null, sp.LeftFn, 1, false, spanBaseOffset);
                rawDrawables.push({
                    Kind     : 'Line',
                    Depth    : spanBaseOffset + 2520,
                    A        : to3d(sp.LeftFn(0, -halfH), 0, -halfH),
                    B        : to3d(sp.LeftFn(0,  halfH), 0,  halfH),
                    Stroke   : ink,
                    StrokeMm : 0.18
                });
            } else {
                emitCapFace(ring2d, sp.LeftIsBreak ? null : holes2d, sp.LeftFn, 1, sp.LeftIsBreak, spanBaseOffset);
            }

            if (cutKind === 'vMitrePlanBoth' && !sp.RightIsBreak) {
                var rPos = VghLantern__DiagPrim__ClipRingAtZeroX(ring2d, true);
                var rNeg = VghLantern__DiagPrim__ClipRingAtZeroX(ring2d, false);
                if (rPos.length >= 3) emitCapFace(rPos, null, sp.RightFn, -1, false, spanBaseOffset);
                if (rNeg.length >= 3) emitCapFace(rNeg, null, sp.RightFn, -1, false, spanBaseOffset);
                rawDrawables.push({
                    Kind     : 'Line',
                    Depth    : spanBaseOffset + 2520,
                    A        : to3d(sp.RightFn(0, -halfH), 0, -halfH),
                    B        : to3d(sp.RightFn(0,  halfH), 0,  halfH),
                    Stroke   : ink,
                    StrokeMm : 0.18
                });
            } else {
                emitCapFace(ring2d, sp.RightIsBreak ? null : holes2d, sp.RightFn, -1, sp.RightIsBreak, spanBaseOffset);
            }
        }

        // 5. FIT PROJECTED 3D BOUNDING BOX INTO SAFE INNER CELL VIEWPORT
        var bMinU = Infinity, bMaxU = -Infinity, bMinV = Infinity, bMaxV = -Infinity;
        allPts3d.forEach(function(p) {
            var u = dot3(p, ux);
            var v = -dot3(p, uy);
            if (u < bMinU) bMinU = u; if (u > bMaxU) bMaxU = u;
            if (v < bMinV) bMinV = v; if (v > bMaxV) bMaxV = v;
        });

        var innerLeft  = 13.4, innerRight = W - 14.2;
        var innerTop   = 9.6,  innerBot   = H - 9.6;
        var scaleIso   = Math.min(
            (innerRight - innerLeft) / Math.max(1, bMaxU - bMinU),
            (innerBot   - innerTop)  / Math.max(1, bMaxV - bMinV)
        );
        var offU = ((innerLeft + innerRight) * 0.5) - (((bMinU + bMaxU) * 0.5) * scaleIso);
        var offV = ((innerTop  + innerBot)   * 0.5) - (((bMinV + bMaxV) * 0.5) * scaleIso);

        function proj3d(p) {
            return [offU + (dot3(p, ux) * scaleIso), offV - (dot3(p, uy) * scaleIso)];
        }

        var barDir2d  = [ux[0], -uy[0]];
        var barDirLen = Math.hypot(barDir2d[0], barDir2d[1]) || 1;
        var upPerpX   =  barDir2d[1] / barDirLen;
        var upPerpY   = -barDir2d[0] / barDirLen;
        if (upPerpY > 0) { upPerpX = -upPerpX; upPerpY = -upPerpY; }

        // Resolve longitudinal edges per half-prism:
        // - Topmost & bottommost outer envelope edges: uniform 0.22 mm primary ink.
        // - Interior slot/moulding arrises: delicate 0.11 mm muted arrisInk, culled whenever
        //   closer than 0.65 mm on screen to an already-kept parallel edge so deep/slotted
        //   beams (56 x 230 Ridge Beam, 56 x 200 Hip Beam) never clump into bold black bands.
        for (si = 0; si < spanCandidateEdges.length; si++) {
            var cands = spanCandidateEdges[si];
            if (!cands.length) continue;

            cands.forEach(function(ce) {
                var pa = proj3d(ce.A), pb = proj3d(ce.B);
                var mx = (pa[0] + pb[0]) * 0.5, my = (pa[1] + pb[1]) * 0.5;
                ce.Perp = (mx * upPerpX) + (my * upPerpY);
            });

            var topEdge = cands[0], botEdge = cands[0], ci2;
            for (ci2 = 1; ci2 < cands.length; ci2++) {
                if (cands[ci2].Perp > topEdge.Perp) topEdge = cands[ci2];
                if (cands[ci2].Perp < botEdge.Perp) botEdge = cands[ci2];
            }

            var keptPerps = [];
            function emitLongEdge(ce, isOuterContour) {
                keptPerps.push(ce.Perp);
                ce.Emitted = true;
                rawDrawables.push({
                    Kind     : 'Line',
                    Depth    : ce.SpanOffset + ce.LineDepth + (isOuterContour ? 0.02 : 0),
                    A        : ce.A,
                    B        : ce.B,
                    Stroke   : isOuterContour ? ink : arrisInk,
                    StrokeMm : isOuterContour ? 0.22 : 0.11
                });
            }
            emitLongEdge(topEdge, true);
            if (botEdge !== topEdge) emitLongEdge(botEdge, true);

            var remCands = cands.filter(function(ce) { return !ce.Emitted; });
            remCands.sort(function(a, b) { return b.Priority - a.Priority; });
            remCands.forEach(function(ce) {
                var tooClose = false, ki;
                for (ki = 0; ki < keptPerps.length; ki++) {
                    if (Math.abs(ce.Perp - keptPerps[ki]) < 0.65) { tooClose = true; break; }
                }
                if (!tooClose) emitLongEdge(ce, false);
            });
        }

        var projBarPts = allPts3d.map(proj3d);
        var minBarX = Infinity, maxBarX = -Infinity;
        projBarPts.forEach(function(pt2) {
            if (pt2[0] < minBarX) minBarX = pt2[0];
            if (pt2[0] > maxBarX) maxBarX = pt2[0];
        });

        // Sort unified drawables (polygons + per-face crease/silhouette lines) strictly back-to-front
        rawDrawables.sort(function(a, b) { return a.Depth - b.Depth; });
        rawDrawables.forEach(function(dr) {
            if (dr.Kind === 'Polygon') {
                prims.push({
                    Kind     : 'Polygon',
                    Points   : dr.Pts.map(proj3d),
                    Fill     : dr.Fill,
                    Stroke   : dr.Stroke,
                    StrokeMm : dr.StrokeMm,
                    Dash     : dr.Dash
                });
            } else {
                prims.push({
                    Kind     : 'Polyline',
                    Points   : [proj3d(dr.A), proj3d(dr.B)],
                    Stroke   : dr.Stroke,
                    StrokeMm : dr.StrokeMm
                });
            }
        });

        // 6. PARALLEL ISOMETRIC RED DIMENSIONS & ANGLE CALLOUTS

        var pLongA, pLongB, pShortA, pShortB;
        if (cutKind === 'mitre45Ext') {
            pLongA  = proj3d(to3d(0, halfW, -halfH));
            pLongB  = proj3d(to3d(Ldraw, halfW, -halfH));
            pShortA = proj3d(to3d(xAtLeft(-halfW, halfH), -halfW, halfH));
            pShortB = proj3d(to3d(xAtRight(-halfW, halfH), -halfW, halfH));
            VghLantern__DiagPrim__PushObliqueDim(prims, pShortA, pShortB, upPerpX, upPerpY, 3.8, 'SHORT ' + shortEdge + ' mm', dim, true, projBarPts);
            VghLantern__DiagPrim__PushObliqueDim(prims, pLongA,  pLongB, -upPerpX, -upPerpY, 3.8, 'LONG ' + longEdge + ' mm',  dim, false, projBarPts);
        } else if (cutKind === 'mitre45Int') {
            pLongA  = proj3d(to3d(0, -halfW, halfH));
            pLongB  = proj3d(to3d(Ldraw, -halfW, halfH));
            pShortA = proj3d(to3d(xAtLeft(halfW, -halfH), halfW, -halfH));
            pShortB = proj3d(to3d(xAtRight(halfW, -halfH), halfW, -halfH));
            VghLantern__DiagPrim__PushObliqueDim(prims, pLongA,  pLongB,  upPerpX,  upPerpY, 3.8, 'LONG ' + longEdge + ' mm',   dim, true, projBarPts);
            VghLantern__DiagPrim__PushObliqueDim(prims, pShortA, pShortB, -upPerpX, -upPerpY, 3.8, 'SHORT ' + shortEdge + ' mm', dim, false, projBarPts);
        } else if (cutKind === 'vMitrePlanBoth' && hasDiff) {
            pLongA  = proj3d(to3d(0, 0, halfH));
            pLongB  = proj3d(to3d(Ldraw, 0, halfH));
            pShortA = proj3d(to3d(xAtLeft(halfW, -halfH), halfW, -halfH));
            pShortB = proj3d(to3d(xAtRight(halfW, -halfH), halfW, -halfH));
            VghLantern__DiagPrim__PushObliqueDim(prims, pLongA,  pLongB,  upPerpX,  upPerpY, 3.8, 'LONG ' + longEdge + ' mm',   dim, true, projBarPts);
            VghLantern__DiagPrim__PushObliqueDim(prims, pShortA, pShortB, -upPerpX, -upPerpY, 3.8, 'SHORT ' + shortEdge + ' mm', dim, false, projBarPts);
        } else if (cutKind === 'plumbBothParallel' && hasDiff) {
            pShortA = proj3d(to3d(xAtLeft(0, -halfH), 0, -halfH));
            VghLantern__DiagPrim__PushObliqueDim(prims, proj3d(to3d(0, 0, halfH)), proj3d(to3d(Ldraw, 0, halfH)), upPerpX, upPerpY, 3.8, 'LONG PT ' + longEdge + ' mm', dim, true, projBarPts);
            VghLantern__DiagPrim__PushObliqueDim(prims, pShortA, proj3d(to3d(xAtRight(0, halfH), 0, -halfH)), -upPerpX, -upPerpY, 3.8, 'SHORT ' + shortEdge + ' mm', dim, false, projBarPts);
        } else if (hasDiff) {
            var topLeft  = proj3d(to3d(xAtLeft(0, halfH), 0, halfH));
            var topRight = proj3d(to3d(Ldraw, 0, halfH));
            var botLeft  = proj3d(to3d(xAtLeft(0, -halfH), 0, -halfH));
            var shortRightX = (cutKind === 'compoundHip') ? (Ldraw + (compMinOff - compMaxOff)) : xAtRight(0, -halfH);
            var botRight = proj3d(to3d(shortRightX, halfW * 0.5, -halfH));
            if (leftCutOnly) {
                VghLantern__DiagPrim__PushObliqueDim(prims, topLeft, topRight, upPerpX, upPerpY, 3.8, 'LONG ' + longEdge + ' mm', dim, true, projBarPts);
                VghLantern__DiagPrim__PushObliqueDim(prims, botLeft, proj3d(to3d(Ldraw, 0, -halfH)), -upPerpX, -upPerpY, 3.8, 'SHORT ' + shortEdge + ' mm', dim, false, projBarPts);
            } else {
                VghLantern__DiagPrim__PushObliqueDim(prims, proj3d(to3d(0, 0, halfH)), topRight, upPerpX, upPerpY, 3.8, 'LONG ' + longEdge + ' mm', dim, true, projBarPts);
                VghLantern__DiagPrim__PushObliqueDim(prims, proj3d(to3d(0, halfW * 0.5, -halfH)), botRight, -upPerpX, -upPerpY, 3.8, 'SHORT ' + shortEdge + ' mm', dim, false, projBarPts);
            }
        } else {
            pLongA = proj3d(to3d(0, 0, halfH));
            pLongB = proj3d(to3d(Ldraw, 0, halfH));
            VghLantern__DiagPrim__PushObliqueDim(prims, pLongA, pLongB, upPerpX, upPerpY, 3.8, longEdge + ' mm', dim, true, projBarPts);
        }

        // Left & Right cut angle callouts anchored strictly outside the projected bar silhouette
        var leftAnchor  = proj3d(to3d(0, 0, 0));
        var rightAnchor = proj3d(to3d(Ldraw, 0, 0));
        var leftTextX   = Math.max(1.2, minBarX - 1.6);
        var rightTextX  = Math.min(W - 1.2, maxBarX + 1.6);
        var leftLabel   = cutKind === 'vMitrePlanBoth' ? '45\u00B0V' : (item.LeftCutDeg + '\u00B0');
        var rightLabel  = cutKind === 'vMitrePlanBoth'
            ? '45\u00B0V'
            : (cutKind === 'compoundHip'
                ? (item.RightCutDeg + '\u00B0P')
                : (item.RightCutDeg + '\u00B0'));

        prims.push({
            Kind      : 'Text',
            X         : leftTextX,
            BaselineY : leftAnchor[1] + 0.85,
            Text      : leftLabel,
            FontMm    : 2.12,
            Weight    : Number(item.LeftCutDeg) < 89.9 || cutKind === 'vMitrePlanBoth' ? 'bold' : 'normal',
            Colour    : Number(item.LeftCutDeg) < 89.9 || cutKind === 'vMitrePlanBoth' ? ink : '#5a6872',
            Align     : 'right'
        });
        prims.push({
            Kind      : 'Text',
            X         : rightTextX,
            BaselineY : cutKind === 'compoundHip' ? (rightAnchor[1] - 0.55) : (rightAnchor[1] + 0.85),
            Text      : rightLabel,
            FontMm    : 2.12,
            Weight    : Number(item.RightCutDeg) < 89.9 || cutKind === 'compoundHip' || cutKind === 'vMitrePlanBoth' ? 'bold' : 'normal',
            Colour    : Number(item.RightCutDeg) < 89.9 || cutKind === 'compoundHip' || cutKind === 'vMitrePlanBoth' ? ink : '#5a6872',
            Align     : 'left'
        });
        if (cutKind === 'compoundHip') {
            prims.push({
                Kind      : 'Text',
                X         : rightTextX,
                BaselineY : rightAnchor[1] + 2.25,
                Text      : (item.RightPlanMitreDeg || 45) + '\u00B0M',
                FontMm    : 2.02,
                Weight    : 'bold',
                Colour    : dim,
                Align     : 'left'
            });
        }

        return { WidthMm: W, HeightMm: H, Primitives: prims };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Timber Sheet Material Cut Diagram
// -----------------------------------------------------------------------------

    // FUNCTION | Build Flat 2D Sheet Material Cut Drawing (SM01..)
    // ------------------------------------------------------------
    function VghLantern__Specification__DiagramPrimitives__BuildSheetCutDiagram(item, style) {
        var st     =  VghLantern__DiagPrim__Style(style);
        var W      =  st.SheetCellWidthMm;
        var H      =  st.SheetCellHeightMm;
        var prims  =  [];
        var ink    =  st.InkColour;
        var dim    =  st.DimensionColour;

        if (item.ShapeKind === 'hipCapContour') {
            // Contoured hip end cap board profile (flat cut out of 12 mm marine ply)
            var cx  =  W * 0.5;
            var y0  =  10;
            var y1  =  28;
            var hw  =  16;
            var pts =  [
                [cx - hw,      y1],
                [cx - hw,      y0 + 7],
                [cx - hw + 5,  y0 + 1.5],
                [cx - 4,       y0],
                [cx + 4,       y0],
                [cx + hw - 5,  y0 + 1.5],
                [cx + hw,      y0 + 7],
                [cx + hw,      y1]
            ];
            prims.push({ Kind: 'Polygon', Points: pts, Fill: st.SheetFillColour, Stroke: ink, StrokeMm: 0.36 });
            VghLantern__DiagPrim__PushHorizDim(prims, cx - hw, cx + hw, y1, y1 + 4.8, item.CutWidthMm + ' mm', dim, false);
            VghLantern__DiagPrim__PushVertDimLeft(prims, cx - hw - 4.2, cx - hw, y0, y1, item.CutLengthMm + ' mm', dim);
            prims.push({ Kind: 'Text', X: cx, BaselineY: y0 - 2.2, Text: item.ThicknessMm + ' mm Contoured Cap', FontMm: 2.0, Weight: 'bold', Colour: ink, Align: 'center' });
            return { WidthMm: W, HeightMm: H, Primitives: prims };
        }

        // 45 deg mitred plywood strip (49_1021 Cornice Packer)
        var x0     =  14;
        var x1     =  W - 9;
        var yTop   =  13;
        var yBot   =  25;
        var mitre  =  6.5;

        prims.push({
            Kind     : 'Polygon',
            Points   : [[x0, yTop], [x1, yTop], [x1 - mitre, yBot], [x0 + mitre, yBot]],
            Fill     : st.SheetFillColour,
            Stroke   : ink,
            StrokeMm : 0.36
        });
        VghLantern__DiagPrim__PushBreakZigzag(prims, (x0 + x1) * 0.5, yTop, yBot, ink);
        VghLantern__DiagPrim__PushHorizDim(prims, x0, x1, yTop, yTop - 4.6, 'LONG ' + item.CutLengthMm + ' mm', dim, true);
        VghLantern__DiagPrim__PushHorizDim(prims, x0 + mitre, x1 - mitre, yBot, yBot + 4.8, 'SHORT ' + item.ShortEdgeMm + ' mm', dim, false);
        VghLantern__DiagPrim__PushVertDimLeft(prims, x0 - 3.6, x0, yTop, yBot, item.CutWidthMm + '', dim);
        prims.push({ Kind: 'Text', X: x1 + 1.0, BaselineY: yBot - 1.5, Text: '45\u00B0', FontMm: 1.9, Weight: 'bold', Colour: ink, Align: 'left' });

        return { WidthMm: W, HeightMm: H, Primitives: prims };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Lead Manufacture Flat Unpunched Blank Diagram (LD01..)
// -----------------------------------------------------------------------------

    // FUNCTION | Build Flat Unpunched Lead Flashing or Apex Cowl Diagram
    // ------------------------------------------------------------
    function VghLantern__Specification__DiagramPrimitives__BuildLeadBlankDiagram(item, style) {
        var st     =  VghLantern__DiagPrim__Style(style);
        var W      =  st.LeadCellWidthMm;
        var H      =  st.LeadCellHeightMm;
        var prims  =  [];
        var ink    =  st.InkColour;
        var dim    =  st.DimensionColour;
        var fold   =  st.FoldLineColour;

        // 1. HIP APEX LEAD COWL (48_2131) - Exact flat unpunched contour from HipApexCowl
        if (item.ShapeKind === 'flatCowlBlank') {
            var outline  =  item.BlankOutline;
            var boxX0    =  18;
            var boxX1    =  W - 8;
            var boxY0    =  5.5;
            var boxY1    =  H - 9.5;
            var boxW     =  boxX1 - boxX0;
            var boxH     =  boxY1 - boxY0;

            if (outline && Array.isArray(outline.Points) && outline.Points.length >= 12) {
                var spanU  =  Math.max(1, outline.MaxU - outline.MinU);
                var spanV  =  Math.max(1, outline.MaxV - outline.MinV);
                var sc     =  Math.min(boxW / spanU, boxH / spanV);
                var cx     =  (boxX0 + boxX1) * 0.5;
                var cy     =  (boxY0 + boxY1) * 0.5;
                var midU   =  (outline.MinU + outline.MaxU) * 0.5;
                var midV   =  (outline.MinV + outline.MaxV) * 0.5;

                var mapped =  outline.Points.map(function(pt) {
                    return [cx + ((pt[0] - midU) * sc), cy - ((pt[1] - midV) * sc)];
                });

                prims.push({ Kind: 'Polygon', Points: mapped, Fill: st.LeadFillColour, Stroke: ink, StrokeMm: 0.36 });

                // Dashed boss collar circle centred at model (0, 0)
                var originX  =  cx + ((0 - midU) * sc);
                var originY  =  cy - ((0 - midV) * sc);
                var collarR  =  (Number(outline.CollarRadiusMm) || 64) * sc;
                prims.push({ Kind: 'Circle', Cx: originX, Cy: originY, R: collarR, Fill: null, Stroke: fold, StrokeMm: 0.24, Dash: [1.2, 0.8] });

                // Centreline crosshairs
                prims.push({ Kind: 'Polyline', Points: [[originX - collarR - 3, originY], [originX + collarR + 3, originY]], Stroke: fold, StrokeMm: 0.16, Dash: [1.6, 0.9] });
                prims.push({ Kind: 'Polyline', Points: [[originX, originY - collarR - 3], [originX, originY + collarR + 3]], Stroke: fold, StrokeMm: 0.16, Dash: [1.6, 0.9] });

                var drawX0  =  cx - (spanU * sc * 0.5);
                var drawX1  =  cx + (spanU * sc * 0.5);
                var drawY0  =  cy - (spanV * sc * 0.5);
                var drawY1  =  cy + (spanV * sc * 0.5);

                VghLantern__DiagPrim__PushHorizDim(prims, drawX0, drawX1, drawY1, drawY1 + 4.4, item.FlatLengthMm + ' mm', dim, false);
                VghLantern__DiagPrim__PushVertDimLeft(prims, drawX0 - 3.6, drawX0, drawY0, drawY1, item.FlatWidthMm + ' mm', dim);
                prims.push({ Kind: 'Text', X: cx, BaselineY: drawY0 - 1.5, Text: item.IsApex ? 'Flat Circular Blank (Unbossed)' : 'Flat D-Blank (Unbossed)', FontMm: 1.9, Weight: 'bold', Colour: ink, Align: 'center' });
                return { WidthMm: W, HeightMm: H, Primitives: prims };
            }

            // Fallback circle if outline absent
            var rFallback  =  Math.min(boxW, boxH) * 0.44;
            prims.push({ Kind: 'Circle', Cx: (boxX0 + boxX1) * 0.5, Cy: (boxY0 + boxY1) * 0.5, R: rFallback, Fill: st.LeadFillColour, Stroke: ink, StrokeMm: 0.36 });
            return { WidthMm: W, HeightMm: H, Primitives: prims };
        }

        // 2. LINEAR LEAD FLASHING (Flat unfolded sheet with dashed longitudinal fold lines)
        var x0      =  16;
        var x1      =  W - 6;
        var y0      =  7.5;
        var y1      =  H - 10;
        var sheetH  =  y1 - y0;
        var legs    =  Array.isArray(item.FoldLegs) && item.FoldLegs.length > 0
            ? item.FoldLegs
            : [{ Label: 'Flat Sheet', WidthMm: item.FlatWidthMm }];

        var totalGirth  =  0;
        var k;
        for (k = 0; k < legs.length; k++) totalGirth += Number(legs[k].WidthMm) || 0;
        if (totalGirth <= 0) totalGirth = Math.max(1, item.FlatWidthMm);

        var isMitred  =  Number(item.EndMitreDeg) === 45;
        var mDx       =  isMitred ? 5.5 : 0;

        // Flat unpunched outer sheet polygon
        prims.push({
            Kind     : 'Polygon',
            Points   : [[x0, y0], [x1, y0], [x1 - mDx, y1], [x0 + mDx, y1]],
            Fill     : st.LeadFillColour,
            Stroke   : ink,
            StrokeMm : 0.36
        });

        // Dashed fold lines & leg width callouts
        var yCursor  =  y0;
        var legH, yMid, legFrac, xStartLine, xEndLine;
        for (k = 0; k < legs.length; k++) {
            legH  =  (Number(legs[k].WidthMm) / totalGirth) * sheetH;
            yMid  =  yCursor + (legH * 0.5);

            // Fold line along bottom of every leg except the last
            if (k < legs.length - 1) {
                var yFold  =  yCursor + legH;
                legFrac    =  (yFold - y0) / sheetH;
                xStartLine =  x0 + (mDx * legFrac);
                xEndLine   =  x1 - (mDx * legFrac);
                prims.push({
                    Kind     : 'Polyline',
                    Points   : [[xStartLine, yFold], [xEndLine, yFold]],
                    Stroke   : fold,
                    StrokeMm : 0.24,
                    Dash     : [1.5, 0.9]
                });
            }

            // Print leg width cleanly inside band if band tall enough
            if (legH >= 3.2) {
                prims.push({
                    Kind      : 'Text',
                    X         : (x0 + x1) * 0.5,
                    BaselineY : yMid + 0.7,
                    Text      : legs[k].Label + ' ' + legs[k].WidthMm,
                    FontMm    : 1.75,
                    Weight    : 'normal',
                    Colour    : '#374c5e',
                    Align     : 'center'
                });
            }
            yCursor += legH;
        }

        // Dimensions: Flat girth on left, Flat length below, Lead Code above
        VghLantern__DiagPrim__PushVertDimLeft(prims, x0 - 3.6, x0, y0, y1, item.FlatWidthMm + ' mm', dim);
        VghLantern__DiagPrim__PushHorizDim(prims, x0, x1, y1, y1 + 4.6, 'FLAT L ' + item.FlatLengthMm + ' mm', dim, false);
        prims.push({
            Kind: 'Text', X: (x0 + x1) * 0.5, BaselineY: y0 - 2.0,
            Text: item.LeadCode + ' Flat Unpunched Sheet (dashed = fold)',
            FontMm: 1.85, Weight: 'bold', Colour: ink, Align: 'center'
        });

        return { WidthMm: W, HeightMm: H, Primitives: prims };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Factory Location Plan Diagrams (Every Member + TrueVision Splines)
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | TrueVision-Aligned Code Bubble Styles
    // ------------------------------------------------------------
    // Matches the TrueVision 3D annotation bubble language: opaque pale-tinted
    // circle, fine dark rim, bold optically centred code, dashed cubic S-curve
    // spline leader, and white-centred open ring tip on the exact member.
    const BUBBLE_STYLES  =  {
        ST     : { Stroke: '#172b3a', Text: '#172b3a', Fill: '#f2f4f5', Dash: null },
        DT     : { Stroke: '#2b547e', Text: '#1e4266', Fill: '#eef5fa', Dash: null },
        PT     : { Stroke: '#9a6700', Text: '#7f5300', Fill: '#fdf6e7', Dash: [1.0, 0.65] },
        SM     : { Stroke: '#4b5a67', Text: '#36424c', Fill: '#f3efe6', Dash: null },
        ALMill : { Stroke: '#172b3a', Text: '#172b3a', Fill: '#f2f4f5', Dash: null },
        ALCoat : { Stroke: '#2b547e', Text: '#1e4266', Fill: '#eef5fa', Dash: null },
        LD5    : { Stroke: '#2c3d4b', Text: '#1f2e3a', Fill: '#f2f4f5', Dash: null },
        LD4    : { Stroke: '#4c5f6e', Text: '#384856', Fill: '#f4f6f8', Dash: [1.0, 0.65] }
    };
    // ------------------------------------------------------------


    // HELPER FUNCTION | TrueVision Cubic S-Curve Spline SVG Path Data
    // ------------------------------------------------------------
    // Mirrors Na__LayoutEditor__LeaderGeometry__ (stub -> cubic S-curve -> stub)
    // along either the vertical axis (Top / Bottom sky and under rows) or the
    // horizontal axis (Left / Right columns and interior leaders).
    function VghLantern__DiagPrim__BuildSplineD(tip, bubble, tipR, bubR, axis, stubMax, tension) {
        var N      =  VghLantern__DiagPrim__N;
        var dx     =  bubble[0] - tip[0];
        var dy     =  bubble[1] - tip[1];
        var dist   =  Math.hypot(dx, dy);
        if (dist <= tipR + bubR + 0.55) return null;

        var useAxis  =  axis || (Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical');
        var minRun   =  tipR + bubR + 0.6;
        if (useAxis === 'horizontal' && Math.abs(dx) < minRun) useAxis = 'vertical';
        if (useAxis === 'vertical'   && Math.abs(dy) < minRun) useAxis = 'horizontal';

        // If still diagonally tight along both axes, draw a crisp direct chord
        if ((useAxis === 'horizontal' && Math.abs(dx) < minRun) ||
            (useAxis === 'vertical'   && Math.abs(dy) < minRun)) {
            var ux  =  dx / dist;
            var uy  =  dy / dist;
            return 'M ' + N(tip[0] + (ux * tipR)) + ' ' + N(tip[1] + (uy * tipR)) +
                   ' L ' + N(bubble[0] - (ux * bubR)) + ' ' + N(bubble[1] - (uy * bubR));
        }

        var p0, p3, run, stub, a, b, reach, c1, c2;
        if (useAxis === 'vertical') {
            var dirY  =  dy < 0 ? -1 : 1;
            p0    =  [tip[0],    tip[1]    + (dirY * tipR)];
            p3    =  [bubble[0], bubble[1] - (dirY * bubR)];
            run   =  Math.max(0, dirY * (p3[1] - p0[1]));
            stub  =  Math.min(stubMax, run * 0.22);
            a     =  [p0[0], p0[1] + (dirY * stub)];
            b     =  [p3[0], p3[1] - (dirY * stub)];
            reach =  Math.abs(b[1] - a[1]) * tension;
            c1    =  [a[0], a[1] + (dirY * reach)];
            c2    =  [b[0], b[1] - (dirY * reach)];
        } else {
            var dirX  =  dx < 0 ? -1 : 1;
            p0    =  [tip[0]    + (dirX * tipR), tip[1]];
            p3    =  [bubble[0] - (dirX * bubR), bubble[1]];
            run   =  Math.max(0, dirX * (p3[0] - p0[0]));
            stub  =  Math.min(stubMax, run * 0.22);
            a     =  [p0[0] + (dirX * stub), p0[1]];
            b     =  [p3[0] - (dirX * stub), p3[1]];
            reach =  Math.abs(b[0] - a[0]) * tension;
            c1    =  [a[0] + (dirX * reach), a[1]];
            c2    =  [b[0] - (dirX * reach), b[1]];
        }

        return 'M ' + N(p0[0]) + ' ' + N(p0[1]) +
               ' L ' + N(a[0])  + ' ' + N(a[1])  +
               ' C ' + N(c1[0]) + ' ' + N(c1[1]) + ' ' + N(c2[0]) + ' ' + N(c2[1]) + ' ' + N(b[0]) + ' ' + N(b[1]) +
               ' L ' + N(p3[0]) + ' ' + N(p3[1]);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Monotonic 1D Bubble Row Distributor (PAVA Projection)
    // ------------------------------------------------------------
    // Given sorted desired positions along one outer row or column, solves the
    // exact closest non-overlapping positions within [lo, hi] while keeping
    // strict order so zero spline leaders can ever cross.
    function VghLantern__DiagPrim__Spread1D(targets, minStep, lo, hi) {
        var n  =  targets.length;
        if (n === 0) return [];
        if (n === 1) return [Math.max(lo, Math.min(hi, targets[0]))];

        var span     =  Math.max(0, hi - lo);
        var effStep  =  minStep;
        if ((n - 1) * effStep > span) {
            effStep  =  span / (n - 1);
        }

        var blocks  =  [];
        var i, uVal, bLast, bPrev;
        for (i = 0; i < n; i++) {
            uVal  =  targets[i] - (i * effStep);
            blocks.push({ sum: uVal, count: 1 });
            while (blocks.length >= 2) {
                bLast  =  blocks[blocks.length - 1];
                bPrev  =  blocks[blocks.length - 2];
                if ((bPrev.sum / bPrev.count) > (bLast.sum / bLast.count)) {
                    bPrev.sum   += bLast.sum;
                    bPrev.count += bLast.count;
                    blocks.pop();
                } else {
                    break;
                }
            }
        }

        var maxStart  =  hi - ((n - 1) * effStep);
        var out       =  [];
        var idx       =  0;
        var bi, b, mean, clamped, k;
        for (bi = 0; bi < blocks.length; bi++) {
            b        =  blocks[bi];
            mean     =  b.sum / b.count;
            clamped  =  Math.max(lo, Math.min(maxStart, mean));
            for (k = 0; k < b.count; k++) {
                out.push(clamped + (idx * effStep));
                idx++;
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Pick a Clear Eaves Bay Midpoint Between Glaze Bars
    // ------------------------------------------------------------
    // Ensures perimeter eaves / cornice / head-beam open rings always land in an
    // unobstructed bay between glaze bars, never sitting on top of a bar shaft.
    // On plans without glaze bar callouts (Timber Structural, Leadwork), honours
    // the exact symmetrical preferred coordinate directly.
    function VghLantern__DiagPrim__PickClearBay(barCoords, minBound, maxBound, preferredCoord, usedCoords) {
        if (!Array.isArray(barCoords) || barCoords.length === 0) {
            return Math.max(minBound + 60, Math.min(maxBound - 60, preferredCoord));
        }
        var sorted  =  [minBound, maxBound];
        var i;
        for (i = 0; i < barCoords.length; i++) {
            if (barCoords[i] > minBound + 20 && barCoords[i] < maxBound - 20) {
                sorted.push(barCoords[i]);
            }
        }
        sorted.sort(function(a, b) { return a - b; });

        var bays  =  [];
        var a, b, mid, width;
        for (i = 0; i < sorted.length - 1; i++) {
            a      =  sorted[i];
            b      =  sorted[i + 1];
            width  =  b - a;
            if (width < 40) continue;
            mid    =  (a + b) * 0.5;
            bays.push({ Mid: mid, Width: width });
        }

        if (!bays.length) return preferredCoord;

        var used     =  Array.isArray(usedCoords) ? usedCoords : [];
        var bestMid  =  bays[0].Mid;
        var bestCost =  Infinity;
        var j, taken, cost;
        for (i = 0; i < bays.length; i++) {
            taken  =  false;
            for (j = 0; j < used.length; j++) {
                if (Math.abs(bays[i].Mid - used[j]) < 80) { taken = true; break; }
            }
            if (taken) continue;
            cost  =  Math.abs(bays[i].Mid - preferredCoord) - Math.min(bays[i].Width * 0.15, 60);
            if (cost < bestCost) {
                bestCost  =  cost;
                bestMid   =  bays[i].Mid;
            }
        }
        return bestMid;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Classify One Glaze Bar Into Edge, Eaves End & Inner End
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__ClassifyBar(bar) {
        var s   =  bar.Start;
        var e   =  bar.End;
        var dx  =  Math.abs(e.x - s.x);
        var dy  =  Math.abs(e.y - s.y);
        var mx  =  (s.x + e.x) * 0.5;
        var my  =  (s.y + e.y) * 0.5;
        var edge, eavesPt, innerPt;

        if (dy >= dx) {
            edge     =  my >= 0 ? 'top' : 'bot';
            eavesPt  =  edge === 'top'
                ? (s.y >= e.y ? s : e)
                : (s.y <= e.y ? s : e);
        } else {
            edge     =  mx < 0 ? 'left' : 'right';
            eavesPt  =  edge === 'left'
                ? (s.x <= e.x ? s : e)
                : (s.x >= e.x ? s : e);
        }
        innerPt  =  eavesPt === s ? e : s;
        return { Edge: edge, EavesPt: eavesPt, InnerPt: innerPt, MidPt: { x: mx, y: my } };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Order Hip Endpoints So Eaves Corner Is Always First
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__OrderHip(hip) {
        var dStart  =  Math.hypot(hip.Start.x, hip.Start.y);
        var dEnd    =  Math.hypot(hip.End.x, hip.End.y);
        return dStart >= dEnd
            ? { EavesPt: hip.Start, InnerPt: hip.End }
            : { EavesPt: hip.End,   InnerPt: hip.Start };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Small Regular Octagon Polygon (Paper mm)
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__OctagonPoly(cx, cy, radiusMm) {
        var pts  =  [];
        var i, ang;
        for (i = 0; i < 8; i++) {
            ang  =  ((i + 0.5) * Math.PI) / 4;
            pts.push([cx + (Math.cos(ang) * radiusMm), cy + (Math.sin(ang) * radiusMm)]);
        }
        return pts;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Thick Shaded Ribbon Polygon Along a Segment (Paper mm)
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__RibbonPoly(p0, p1, halfWidthMm) {
        var dx   =  p1[0] - p0[0];
        var dy   =  p1[1] - p0[1];
        var len  =  Math.hypot(dx, dy);
        if (len < 1e-6) return null;
        var nx   = (-dy / len) * halfWidthMm;
        var ny   = ( dx / len) * halfWidthMm;
        return [
            [p0[0] + nx, p0[1] + ny],
            [p1[0] + nx, p1[1] + ny],
            [p1[0] - nx, p1[1] - ny],
            [p0[0] - nx, p0[1] - ny]
        ];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | TrueVision Spline-Leader Plan Context & Band Engine
    // ------------------------------------------------------------
    // Uses strict architectural paint ordering (geometry -> dashed S-curve
    // leaders -> white-centred tip rings -> opaque bubbles + text -> FRONT tag).
    // Outer Top / Bottom / Left / Right rows use monotonic PAVA projection so
    // EVERY member gets its own bubble with ZERO overlap and ZERO crossing splines.
    function VghLantern__DiagPrim__CreatePlanContext(map, style, edgeHints) {
        var s           =  style || {};
        var hints       =  edgeHints || {};
        var maxW        =  Number(s.PlanMaxWidthMm)        || 224;
        var isTall      =  (Number(map.DepthMm) || 1400) > (Number(map.WidthMm) || 2000) * 1.15;
        var maxH        =  (Number(s.PlanMaxHeightMm)      || 146) + (isTall ? 24 : 0);
        var baseMX      =  Number(s.PlanMarginXMm)         || 24;
        var baseMTop    =  Number(s.PlanMarginTopMm)       || 20;
        var baseMBot    =  Number(s.PlanMarginBotMm)       || 23;
        var rMin        =  Number(s.PlanBubbleMinRadiusMm) || 2.6;
        var rMax        =  Number(s.PlanBubbleMaxRadiusMm) || 3.35;
        var gapMm       =  Number(s.PlanBubbleGapMm)       || 1.15;
        var stubMax     =  Number(s.PlanSplineStubMm)      || 2.2;
        var tension     =  Number(s.PlanSplineTension)     || 0.54;
        var tipRingR    =  Number(s.PlanTipRingRadiusMm)   || 0.72;
        var leaderSw    =  Number(s.PlanLeaderStrokeMm)    || 0.21;
        var leaderDash  =  Array.isArray(s.PlanLeaderDashMm) ? s.PlanLeaderDashMm : [1.05, 0.72];
        var frontLb     =  s.PlanFrontLabel                || 'FRONT';

        var halfW       =  Math.max(100, (Number(map.WidthMm) || 2000) * 0.5);
        var halfD       =  Math.max(100, (Number(map.DepthMm) || 1400) * 0.5);
        var spanX       =  halfW * 2;
        var spanY       =  halfD * 2;

        // Size bubble radius cleanly from the densest outer edge count so single
        // rows fit comfortably whenever possible and stay ultra-legible.
        var maxHorizN   =  Math.max(Number(hints.TopCount) || 0, Number(hints.BotCount) || 0);
        var maxVertN    =  Math.max(Number(hints.LeftCount) || 0, Number(hints.RightCount) || 0);
        var bubbleR     =  rMax;
        if (maxHorizN > 14) {
            bubbleR  =  Math.max(rMin, Math.min(rMax, ((maxW - 8) / Math.max(1, maxHorizN) - gapMm) * 0.5));
        } else if (maxHorizN > 8) {
            bubbleR  =  Math.max(rMin, Math.min(rMax, 3.15));
        }

        // Compact margins slightly on sparse plans (Leadwork, Timber Structural)
        // so the lantern geometry itself renders large and crisp.
        var mX          =  maxVertN  === 0 ? 14 : (maxVertN  <= 2 ? Math.min(baseMX, 20) : baseMX);
        var mTop        =  maxHorizN === 0 ? 14 : (maxHorizN <= 4 ? Math.min(baseMTop, 18) : baseMTop);
        var mBot        =  maxHorizN === 0 ? 17 : (maxHorizN <= 4 ? Math.min(baseMBot, 21) : baseMBot);

        // Detect whether extreme bar density needs 2 concentric outer ranks
        var stepMm      =  (bubbleR * 2) + gapMm;
        var twoTierH    =  maxHorizN > 1 && ((maxHorizN - 1) * stepMm) > (maxW - (bubbleR * 2) - 4);
        if (twoTierH) {
            mTop  +=  (bubbleR * 2) + 1.8;
            mBot  +=  (bubbleR * 2) + 1.8;
        }

        var innerW      =  Math.max(56, maxW - (mX * 2));
        var innerH      =  Math.max(46, maxH - mTop - mBot);
        var scale       =  Math.min(innerW / spanX, innerH / spanY);
        var drawW       =  spanX * scale;
        var drawH       =  spanY * scale;

        var twoTierV    =  maxVertN > 1 && ((maxVertN - 1) * stepMm) > (drawH + 2);
        if (twoTierV) {
            mX     +=  (bubbleR * 2) + 2.0;
            innerW  =  Math.max(56, maxW - (mX * 2));
            scale   =  Math.min(innerW / spanX, innerH / spanY);
            drawW   =  spanX * scale;
            drawH   =  spanY * scale;
        }

        // Ensure canvas width always comfortably spans a dense horizontal row
        var widthMm     =  Math.max(drawW + (mX * 2), twoTierH ? maxW : Math.min(maxW, (maxHorizN * stepMm) + 10));
        var originX     =  (widthMm - drawW) * 0.5;
        var heightMm    =  drawH + mTop + mBot;

        function toPaper(pt) {
            return [
                originX + ((Number(pt.x) + halfW) * scale),
                mTop    + ((halfD - Number(pt.y)) * scale)
            ];
        }

        function rectPoly(hw, hd) {
            return [
                toPaper({ x: -hw, y: -hd }),
                toPaper({ x:  hw, y: -hd }),
                toPaper({ x:  hw, y:  hd }),
                toPaper({ x: -hw, y:  hd })
            ];
        }

        // Strict TrueVision paint layers
        var basePrims   =  [];
        var leaderPrims =  [];
        var tipPrims    =  [];
        var bubblePrims =  [];
        var labelPrims  =  [];

        var placed      =  [];
        var placedCodes =  {};
        var splineCount =  0;

        function overlaps(cx, cy, r, extraGap) {
            var pad  =  extraGap !== undefined ? extraGap : 0.75;
            var k, o, dist, need;
            for (k = 0; k < placed.length; k++) {
                o     =  placed[k];
                dist  =  Math.hypot(cx - o.Cx, cy - o.Cy);
                need  =  r + o.R + pad;
                if (dist < need) return true;
            }
            return false;
        }

        function clampPaper(cx, cy, r) {
            return [
                Math.max(r + 1.0, Math.min(widthMm  - r - 1.0, cx)),
                Math.max(r + 1.0, Math.min(heightMm - r - 6.0, cy))
            ];
        }

        // Emit one TrueVision bubble + optional cubic S-curve spline & open ring tip
        function emitBubble(code, bubPaper, tipPaper, styleKey, splineAxis, radiusOverride) {
            var r    =  radiusOverride || bubbleR;
            var bs   =  BUBBLE_STYLES[styleKey] || BUBBLE_STYLES.ST;
            var bx   =  bubPaper[0];
            var by   =  bubPaper[1];

            if (tipPaper) {
                var dStr  =  VghLantern__DiagPrim__BuildSplineD(tipPaper, bubPaper, tipRingR, r, splineAxis, stubMax, tension);
                if (dStr) {
                    leaderPrims.push({
                        Kind     : 'Path',
                        D        : dStr,
                        Fill     : 'none',
                        Stroke   : bs.Stroke,
                        StrokeMm : leaderSw,
                        Dash     : leaderDash
                    });
                    tipPrims.push({
                        Kind     : 'Circle',
                        Cx       : tipPaper[0],
                        Cy       : tipPaper[1],
                        R        : tipRingR,
                        Fill     : '#ffffff',
                        Stroke   : bs.Stroke,
                        StrokeMm : 0.26
                    });
                    splineCount++;
                }
            }

            bubblePrims.push({
                Kind     : 'Circle',
                Cx       : bx,
                Cy       : by,
                R        : r,
                Fill     : bs.Fill,
                Stroke   : bs.Stroke,
                StrokeMm : 0.30,
                Dash     : bs.Dash || null,
                Ref      : code
            });
            var fontMm  =  code.length > 4 ? (r * 0.56) : (r * 0.64);
            bubblePrims.push({
                Kind      : 'Text',
                X         : bx,
                BaselineY : by + ((fontMm * 0.717) * 0.5),
                Text      : code,
                FontMm    : fontMm,
                Weight    : 'bold',
                Colour    : bs.Text,
                Align     : 'center'
            });

            placed.push({ Cx: bx, Cy: by, R: r });
            placedCodes[code]  =  (placedCodes[code] || 0) + 1;
            return true;
        }

        // Place an entire sorted outer edge band (Top, Bottom, Left or Right)
        // with monotonic PAVA distribution -> ZERO overlap and ZERO crossing splines.
        function placeOuterBand(edgeKind, items) {
            if (!Array.isArray(items) || !items.length) return;
            var isHoriz  =  edgeKind === 'top' || edgeKind === 'bot';
            var list     =  items.slice();
            var i, it, tipP;
            for (i = 0; i < list.length; i++) {
                it        =  list[i];
                tipP      =  toPaper(it.TipModel);
                it.TipP   =  tipP;
                it.SortK  =  isHoriz ? tipP[0] : tipP[1];
            }
            list.sort(function(a, b) { return a.SortK - b.SortK; });

            var r          =  bubbleR;
            var step       =  (r * 2) + gapMm;
            var tierOffset =  (r * 2) + 1.8;
            var useTwo     =  isHoriz ? twoTierH : twoTierV;
            var sweepGap   =  Math.max(5.5, (isHoriz ? (mTop - (useTwo ? tierOffset : 0)) : (originX - (useTwo ? tierOffset : 0))) - (r * 2) - 1.5);
            var baseDist   =  r + Math.min(8.5, Math.max(5.4, sweepGap));

            var lo, hi, fixedBase, dirSign;
            if (edgeKind === 'top') {
                lo         =  r + 1.4;
                hi         =  widthMm - r - 1.4;
                fixedBase  =  mTop - baseDist;
                dirSign    = -1;
            } else if (edgeKind === 'bot') {
                lo         =  r + 1.4;
                hi         =  widthMm - r - 1.4;
                fixedBase  =  mTop + drawH + baseDist;
                dirSign    =  1;
            } else if (edgeKind === 'left') {
                lo         =  mTop + r - 1.2;
                hi         =  mTop + drawH - r + 1.2;
                fixedBase  =  originX - baseDist;
                dirSign    = -1;
            } else {
                lo         =  mTop + r - 1.2;
                hi         =  mTop + drawH - r + 1.2;
                fixedBase  =  originX + drawW + baseDist;
                dirSign    =  1;
            }

            // Re-check single-rank fit against exact computed [lo, hi]
            var spanAvail  =  Math.max(1, hi - lo);
            if (!useTwo && list.length > 1 && ((list.length - 1) * step) > spanAvail) {
                useTwo  =  true;
            }

            function layoutRank(rankItems, fixedCoord) {
                if (!rankItems.length) return;
                var targets  =  rankItems.map(function(q) { return q.SortK; });
                var coords   =  VghLantern__DiagPrim__Spread1D(targets, step, lo, hi);
                var idx, q, bp;
                for (idx = 0; idx < rankItems.length; idx++) {
                    q   =  rankItems[idx];
                    bp  =  isHoriz ? [coords[idx], fixedCoord] : [fixedCoord, coords[idx]];
                    bp  =  clampPaper(bp[0], bp[1], r);
                    emitBubble(q.Code, bp, q.TipP, q.StyleKey, isHoriz ? 'vertical' : 'horizontal', r);
                }
            }

            if (!useTwo) {
                layoutRank(list, fixedBase);
            } else {
                var rank0  =  [];
                var rank1  =  [];
                for (i = 0; i < list.length; i++) {
                    if (i % 2 === 0) rank0.push(list[i]);
                    else             rank1.push(list[i]);
                }
                layoutRank(rank0, fixedBase);
                layoutRank(rank1, fixedBase + (dirSign * tierOffset));
            }
        }

        // Place an interior bubble (ridge, hip, ridge block, apex cowl, transom)
        // cleanly at its first collision-free candidate position with TrueVision spline.
        function placeInterior(code, tipModel, candidatePapers, styleKey, splineAxis, radiusOverride) {
            if (!code) return false;
            var r      =  radiusOverride || bubbleR;
            var tipP   =  toPaper(tipModel);
            var cands  =  Array.isArray(candidatePapers) && candidatePapers.length ? candidatePapers : [tipP];
            var best   =  null;
            var i, c, cl;

            for (i = 0; i < cands.length && !best; i++) {
                c   =  cands[i];
                cl  =  clampPaper(c[0], c[1], r);
                if (!overlaps(cl[0], cl[1], r, 0.85)) best = cl;
            }

            if (!best) {
                var origin  =  clampPaper(cands[0][0], cands[0][1], r);
                var rings   =  [1.2, 1.8, 2.5, 3.3, 4.2, 5.2, 6.5];
                var angles  =  [0, 180, 90, 270, 45, 135, 225, 315, 22.5, 157.5, 202.5, 337.5, 67.5, 112.5, 247.5, 292.5];
                var ri, ai, rad, ang, cand;
                for (ri = 0; ri < rings.length && !best; ri++) {
                    rad  =  rings[ri] * (r * 1.35);
                    for (ai = 0; ai < angles.length && !best; ai++) {
                        ang   =  angles[ai] * (Math.PI / 180);
                        cand  =  clampPaper(origin[0] + (Math.cos(ang) * rad), origin[1] + (Math.sin(ang) * rad), r);
                        if (!overlaps(cand[0], cand[1], r, 0.8)) best = cand;
                    }
                }
            }

            if (!best) return false;
            var distToTip  =  Math.hypot(best[0] - tipP[0], best[1] - tipP[1]);
            var useTip     =  distToTip > (r + 1.0) ? tipP : null;
            return emitBubble(code, best, useTip, styleKey, splineAxis || 'horizontal', r);
        }

        // Faint dashed roof vent footprints for spatial context
        function pushVentOverlays() {
            var vents  =  Array.isArray(map.Vents) ? map.Vents : [];
            if (!vents.length) return;
            var pitchRad  =  (Number(map.PitchDegrees) || 22.5) * (Math.PI / 180);
            var cosP      =  Math.cos(pitchRad);
            var eavesHw   =  Math.max(50, (Number(map.EavesWidthMm) || Number(map.WidthMm) || 2000) * 0.5);
            var eavesHd   =  Math.max(50, (Number(map.EavesDepthMm) || Number(map.DepthMm) || 1400) * 0.5);
            var v, vt, along, sign, runHoriz, corners, pts;

            for (v = 0; v < vents.length; v++) {
                vt       =  vents[v];
                along    =  vt.LongAxis === 'y' ? 'y' : 'x';
                sign     =  (vt.Side === 'front' || vt.Side === 'left') ? -1 : 1;
                runHoriz =  Math.min(along === 'x' ? eavesHd : eavesHw, (Number(vt.KerbLengthMm) || 631) * cosP + 45);
                corners  =  [
                    [vt.LongAxisStartMm, 0],
                    [vt.LongAxisEndMm,   0],
                    [vt.LongAxisEndMm,   sign * runHoriz],
                    [vt.LongAxisStartMm, sign * runHoriz]
                ];
                pts  =  corners.map(function(q) {
                    return toPaper(along === 'x' ? { x: q[0], y: q[1] } : { x: q[1], y: q[0] });
                });
                basePrims.push({
                    Kind     : 'Polygon',
                    Points   : pts,
                    Fill     : '#f7fafc',
                    Stroke   : '#96a5b2',
                    StrokeMm : 0.20,
                    Dash     : [1.5, 1.0]
                });
            }
        }

        // Finalise ordered primitive stream + crisp FRONT label below bottom row
        function finalize() {
            labelPrims.push({
                Kind      : 'Text',
                X         : widthMm * 0.5,
                BaselineY : heightMm - 2.0,
                Text      : frontLb,
                FontMm    : 2.35,
                Weight    : 'bold',
                Colour    : '#7a8a98',
                Align     : 'center'
            });
            return {
                WidthMm     : widthMm,
                HeightMm    : heightMm,
                Primitives  : basePrims.concat(leaderPrims, tipPrims, bubblePrims, labelPrims),
                Placed      : placed,
                PlacedCodes : placedCodes,
                SplineCount : splineCount
            };
        }

        return {
            WidthMm          : widthMm,
            HeightMm         : heightMm,
            OriginX          : originX,
            MTop             : mTop,
            DrawW            : drawW,
            DrawH            : drawH,
            Scale            : scale,
            BubbleR          : bubbleR,
            HalfW            : halfW,
            HalfD            : halfD,
            BasePrims        : basePrims,
            ToPaper          : toPaper,
            RectPoly         : rectPoly,
            PlaceOuterBand   : placeOuterBand,
            PlaceInterior    : placeInterior,
            PushVentOverlays : pushVentOverlays,
            Finalize         : finalize
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Collect All Glaze Bars & Transoms For One Member Layer
    // ------------------------------------------------------------
    // Separates every sloping glaze bar into its true outer edge bucket (top,
    // bot, left, right) so EVERY SINGLE BAR receives its own code bubble, and
    // returns any horizontal transoms separately for clean interior placement.
    function VghLantern__DiagPrim__CollectBarItems(map, propKey, styleKey) {
        var buckets   =  { top: [], bot: [], left: [], right: [] };
        var barCoords =  { top: [], bot: [], left: [], right: [] };
        var transoms  =  [];
        var bars      =  Array.isArray(map.Bars) ? map.Bars : [];
        var i, b, code, info, tFrac, tipM;

        for (i = 0; i < bars.length; i++) {
            b     =  bars[i];
            code  =  b[propKey];
            if (!code) continue;

            if (b.Role === 'transom') {
                transoms.push({
                    Code     : code,
                    StyleKey : styleKey,
                    Bar      : b,
                    MidModel : { x: (b.Start.x + b.End.x) * 0.5, y: (b.Start.y + b.End.y) * 0.5 }
                });
                continue;
            }

            info   =  VghLantern__DiagPrim__ClassifyBar(b);
            tFrac  =  (b.UpperEndKind === 'ventKerb' || b.UpperEndKind === 'hip') ? 0.46 : 0.30;
            tipM   =  {
                x : info.EavesPt.x + ((info.InnerPt.x - info.EavesPt.x) * tFrac),
                y : info.EavesPt.y + ((info.InnerPt.y - info.EavesPt.y) * tFrac)
            };

            buckets[info.Edge].push({ Code: code, StyleKey: styleKey, TipModel: tipM });
            barCoords[info.Edge].push((info.Edge === 'top' || info.Edge === 'bot') ? tipM.x : tipM.y);
        }

        return { Buckets: buckets, BarCoords: barCoords, Transoms: transoms };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Append All 4 Perimeter Side Callouts to Edge Buckets
    // ------------------------------------------------------------
    // Places EVERY perimeter side (Top/Back, Bottom/Front, Left, Right) using
    // clear-bay midpoints on the shaded eaves / cornice band so perimeter tips
    // never land on top of a glaze bar shaft.
    function VghLantern__DiagPrim__AddPerimeterItems(map, buckets, barCoords, entries) {
        var isLongX  =  map.LongAxis !== 'y';
        var codes    =  map.CodeByRowKey || {};
        var halfW    =  Math.max(100, (Number(map.WidthMm)      || 2000) * 0.5);
        var halfD    =  Math.max(100, (Number(map.DepthMm)      || 1400) * 0.5);
        var eavesHw  =  Math.max(50,  (Number(map.EavesWidthMm) || Number(map.WidthMm) || 2000) * 0.5);
        var eavesHd  =  Math.max(50,  (Number(map.EavesDepthMm) || Number(map.DepthMm) || 1400) * 0.5);
        var midBandX =  (halfW + eavesHw) * 0.5;
        var midBandY =  (halfD + eavesHd) * 0.5;

        var used     =  { top: [], bot: [], left: [], right: [] };
        var active   =  [];
        var i, e, allCode, longCode, shortCode, tbCode, lrCode;
        for (i = 0; i < entries.length; i++) {
            e          =  entries[i];
            allCode    =  codes[e.PrefixKey + '__all']   || '';
            longCode   =  codes[e.PrefixKey + '__long']  || allCode;
            shortCode  =  codes[e.PrefixKey + '__short'] || allCode;
            tbCode     =  isLongX ? longCode  : shortCode;
            lrCode     =  isLongX ? shortCode : longCode;
            if (tbCode || lrCode) {
                active.push({ TB: tbCode, LR: lrCode, StyleKey: e.StyleKey, BandPos: e.BandPos || 'mid' });
            }
        }

        var count  =  active.length;
        var prefFrac, txTop, txBot, tyLft, tyRgt, yBand, xBand;
        for (i = 0; i < count; i++) {
            e         =  active[i];
            prefFrac  =  count === 1 ? 0 : ((i - ((count - 1) * 0.5)) * 0.36);
            yBand     =  e.BandPos === 'inner' ? eavesHd : (e.BandPos === 'outer' ? (halfD - ((halfD - eavesHd) * 0.28)) : midBandY);
            xBand     =  e.BandPos === 'inner' ? eavesHw : (e.BandPos === 'outer' ? (halfW - ((halfW - eavesHw) * 0.28)) : midBandX);

            if (e.TB) {
                txTop  =  VghLantern__DiagPrim__PickClearBay(barCoords.top, -eavesHw, eavesHw, prefFrac * eavesHw, used.top);
                txBot  =  VghLantern__DiagPrim__PickClearBay(barCoords.bot, -eavesHw, eavesHw, prefFrac * eavesHw, used.bot);
                used.top.push(txTop);
                used.bot.push(txBot);
                buckets.top.push({ Code: e.TB, StyleKey: e.StyleKey, TipModel: { x: txTop, y:  yBand } });
                buckets.bot.push({ Code: e.TB, StyleKey: e.StyleKey, TipModel: { x: txBot, y: -yBand } });
            }
            if (e.LR) {
                tyLft  =  VghLantern__DiagPrim__PickClearBay(barCoords.left,  -eavesHd, eavesHd, -prefFrac * eavesHd, used.left);
                tyRgt  =  VghLantern__DiagPrim__PickClearBay(barCoords.right, -eavesHd, eavesHd, -prefFrac * eavesHd, used.right);
                used.left.push(tyLft);
                used.right.push(tyRgt);
                buckets.left.push({  Code: e.LR, StyleKey: e.StyleKey, TipModel: { x: -xBand, y: tyLft } });
                buckets.right.push({ Code: e.LR, StyleKey: e.StyleKey, TipModel: { x:  xBand, y: tyRgt } });
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Place Horizontal Transom Bubbles Cleanly Inside Slopes
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__PlaceTransoms(ctx, transoms) {
        var i, tr, pMid, r, cands;
        for (i = 0; i < transoms.length; i++) {
            tr     =  transoms[i];
            pMid   =  ctx.ToPaper(tr.MidModel);
            r      =  ctx.BubbleR;
            cands  =  [
                pMid,
                [pMid[0] + (r * 2.4), pMid[1] + (tr.MidModel.y >= 0 ? (r * 1.4) : -(r * 1.4))],
                [pMid[0] - (r * 2.4), pMid[1] + (tr.MidModel.y >= 0 ? (r * 1.4) : -(r * 1.4))]
            ];
            ctx.PlaceInterior(tr.Code, tr.MidModel, cands, tr.StyleKey, 'horizontal');
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Wood Machine Shop Plan 1A - Structural Timber, Packers & Sheet (ST, PT, SM)
    // ------------------------------------------------------------
    // Maps EVERY structural timber beam, concealed packer/blocking fillet, and
    // flat sheet panel: all 4 head beams, all 4 ply cornice packers, all 4 hip
    // beams, all 4 hip blocking fillets, all 4 contoured hip end cap boards, and
    // ridge beam + ridge blocking + capping block.
    function VghLantern__Specification__DiagramPrimitives__BuildTimberStructuralLocationPlan(mfg, style) {
        if (!mfg || !mfg.MapGeometry) return null;
        var map      =  mfg.MapGeometry;
        var st       =  VghLantern__DiagPrim__Style(style);
        var codes    =  map.CodeByRowKey || {};
        var eavesHw  =  Math.max(50, (Number(map.EavesWidthMm) || Number(map.WidthMm)) * 0.5);
        var eavesHd  =  Math.max(50, (Number(map.EavesDepthMm) || Number(map.DepthMm)) * 0.5);

        // 1. Collect all outer perimeter items (Head Beams ST + Ply Packers SM + 4 Hip End Cap Boards SM)
        var buckets    =  { top: [], bot: [], left: [], right: [] };
        var barCoords  =  { top: [], bot: [], left: [], right: [] };
        VghLantern__DiagPrim__AddPerimeterItems(map, buckets, barCoords, [
            { PrefixKey: 'timber__headBeam',     StyleKey: 'ST', BandPos: 'outer' },
            { PrefixKey: 'sheet__cornicePacker', StyleKey: 'SM', BandPos: 'inner' }
        ]);

        var hipCapCode  =  codes['sheet__hipEndCapBoard'] || '';
        var i, hip, ordered;
        if (hipCapCode && Array.isArray(map.Hips)) {
            for (i = 0; i < map.Hips.length; i++) {
                ordered  =  VghLantern__DiagPrim__OrderHip(map.Hips[i]);
                buckets[ordered.EavesPt.y >= 0 ? 'top' : 'bot'].push({
                    Code     : hipCapCode,
                    StyleKey : 'SM',
                    TipModel : ordered.EavesPt
                });
            }
        }

        var ctx  =  VghLantern__DiagPrim__CreatePlanContext(map, style, {
            TopCount   : buckets.top.length,
            BotCount   : buckets.bot.length,
            LeftCount  : buckets.left.length,
            RightCount : buckets.right.length
        });

        // 2. Plan geometry: timber head-beam perimeter, inner eaves line, subtle reference bars, hips & ridge
        ctx.BasePrims.push({ Kind: 'Polygon', Points: ctx.RectPoly(ctx.HalfW, ctx.HalfD), Fill: st.TimberFillColour, Stroke: st.InkColour, StrokeMm: 0.36 });
        ctx.BasePrims.push({ Kind: 'Polygon', Points: ctx.RectPoly(eavesHw, eavesHd), Fill: '#ffffff', Stroke: '#7a8a98', StrokeMm: 0.24 });

        ctx.PushVentOverlays();
        for (i = 0; i < map.Bars.length; i++) {
            ctx.BasePrims.push({
                Kind     : 'Polyline',
                Points   : [ctx.ToPaper(map.Bars[i].Start), ctx.ToPaper(map.Bars[i].End)],
                Stroke   : '#d5dde3',
                StrokeMm : 0.16
            });
        }
        for (i = 0; i < map.Hips.length; i++) {
            hip  =  map.Hips[i];
            ctx.BasePrims.push({ Kind: 'Polyline', Points: [ctx.ToPaper(hip.Start), ctx.ToPaper(hip.End)], Stroke: st.InkColour, StrokeMm: 0.56 });
        }
        if (map.RidgeLine) {
            ctx.BasePrims.push({ Kind: 'Polyline', Points: [ctx.ToPaper(map.RidgeLine.Start), ctx.ToPaper(map.RidgeLine.End)], Stroke: st.InkColour, StrokeMm: 0.72 });
        }
        // Corner hip end cap board markers at all 4 eaves hip corners
        if (hipCapCode) {
            for (i = 0; i < map.Hips.length; i++) {
                ordered  =  VghLantern__DiagPrim__OrderHip(map.Hips[i]);
                var cP   =  ctx.ToPaper(ordered.EavesPt);
                ctx.BasePrims.push({ Kind: 'Circle', Cx: cP[0], Cy: cP[1], R: 1.45, Fill: st.SheetFillColour, Stroke: '#4b5a67', StrokeMm: 0.26 });
            }
        }

        // 3. Emit outer perimeter & hip-end-cap rows with monotonic TrueVision splines
        ctx.PlaceOuterBand('top',   buckets.top);
        ctx.PlaceOuterBand('bot',   buckets.bot);
        ctx.PlaceOuterBand('left',  buckets.left);
        ctx.PlaceOuterBand('right', buckets.right);

        // 4. Central ridge stack: Ridge Beam (ST), Ridge Blocking (PT), Ridge Capping Block (PT)
        var r  =  ctx.BubbleR;
        if (map.RidgeLine) {
            var rS         =  map.RidgeLine.Start;
            var rE         =  map.RidgeLine.End;
            var rIsHoriz   =  Math.abs(rE.x - rS.x) >= Math.abs(rE.y - rS.y);
            var ridgeItems =  [];
            if (codes['timber__ridgeBeam'])         ridgeItems.push({ Code: codes['timber__ridgeBeam'],         Style: 'ST', Off:  0 });
            if (codes['timber__ridgeBlocking'])     ridgeItems.push({ Code: codes['timber__ridgeBlocking'],     Style: 'PT', Off: -1 });
            if (codes['timber__ridgeCappingBlock']) ridgeItems.push({ Code: codes['timber__ridgeCappingBlock'], Style: 'PT', Off:  1 });

            var rLenPaper  =  Math.hypot(ctx.ToPaper(rE)[0] - ctx.ToPaper(rS)[0], ctx.ToPaper(rE)[1] - ctx.ToPaper(rS)[1]);
            var rSpread    =  rLenPaper >= (r * 6.8);
            var frac, tipR, pTipR, candsR;
            for (i = 0; i < ridgeItems.length; i++) {
                frac   =  ridgeItems.length === 1 ? 0.5 : (0.24 + (0.52 * (i / (ridgeItems.length - 1))));
                tipR   =  { x: rS.x + ((rE.x - rS.x) * frac), y: rS.y + ((rE.y - rS.y) * frac) };
                pTipR  =  ctx.ToPaper(tipR);
                if (rSpread && ridgeItems[i].Off === 0) {
                    candsR  =  [pTipR];
                } else if (rIsHoriz) {
                    var sY  =  ridgeItems[i].Off === 0 ? 0 : (ridgeItems[i].Off * (r * 2.35));
                    var sX  =  ridgeItems[i].Off === 0 ? 0 : (ridgeItems[i].Off * (r * 2.65));
                    candsR  =  [[pTipR[0] + sX, pTipR[1] + sY], [pTipR[0] - sX, pTipR[1] + sY], pTipR];
                } else {
                    var sX2 =  ridgeItems[i].Off === 0 ? 0 : (ridgeItems[i].Off * (r * 2.65));
                    var sY2 =  ridgeItems[i].Off === 0 ? 0 : (ridgeItems[i].Off * (r * 2.35));
                    candsR  =  [[pTipR[0] + sX2, pTipR[1] + sY2], [pTipR[0] + sX2, pTipR[1] - sY2], pTipR];
                }
                ctx.PlaceInterior(ridgeItems[i].Code, tipR, candsR, ridgeItems[i].Style, rIsHoriz ? 'horizontal' : 'vertical');
            }
        }

        // 5. ALL 4 Hips: Hip Beam (ST) + Hip Blocking Fillet (PT) on EVERY SINGLE HIP
        var hBeamCode   =  codes['timber__hipBeam']     || '';
        var hBlockCode  =  codes['timber__hipBlocking'] || '';
        for (i = 0; i < map.Hips.length; i++) {
            ordered  =  VghLantern__DiagPrim__OrderHip(map.Hips[i]);
            var hE   =  ordered.EavesPt;
            var hI   =  ordered.InnerPt;
            var signX = hE.x < 0 ? -1 : 1;
            var signY = hE.y < 0 ?  1 : -1;                                    // <-- Paper Y sign (+down for front, -up for back)

            if (hBeamCode) {
                var hbTip  =  { x: hE.x + ((hI.x - hE.x) * 0.34), y: hE.y + ((hI.y - hE.y) * 0.34) };
                var pHb    =  ctx.ToPaper(hbTip);
                ctx.PlaceInterior(hBeamCode, hbTip, [pHb, [pHb[0] + (signX * r * 2.4), pHb[1]]], 'ST', 'horizontal');
            }
            if (hBlockCode) {
                var hkTip  =  { x: hE.x + ((hI.x - hE.x) * 0.66), y: hE.y + ((hI.y - hE.y) * 0.66) };
                var pHk    =  ctx.ToPaper(hkTip);
                var hkCands =  [
                    [pHk[0] + (signX * r * 3.0), pHk[1] - (signY * r * 0.6)],
                    [pHk[0] - (signX * r * 3.0), pHk[1] + (signY * r * 1.4)],
                    pHk
                ];
                ctx.PlaceInterior(hBlockCode, hkTip, hkCands, 'PT', 'horizontal');
            }
        }

        return ctx.Finalize();
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Wood Machine Shop Plan 1B - Decorative Visible Joinery (DT)
    // ------------------------------------------------------------
    // Maps EVERY visible decorative timber piece: all 4 interior cornices, all 4
    // eaves trims, EVERY octagonal turned ridge block, and EVERY individual
    // timber glaze bar trim and transom across the entire roof.
    function VghLantern__Specification__DiagramPrimitives__BuildTimberJoineryLocationPlan(mfg, style) {
        if (!mfg || !mfg.MapGeometry) return null;
        var map      =  mfg.MapGeometry;
        var st       =  VghLantern__DiagPrim__Style(style);
        var codes    =  map.CodeByRowKey || {};
        var eavesHw  =  Math.max(50, (Number(map.EavesWidthMm) || Number(map.WidthMm)) * 0.5);
        var eavesHd  =  Math.max(50, (Number(map.EavesDepthMm) || Number(map.DepthMm)) * 0.5);

        // 1. Collect EVERY glaze bar trim + ALL 4 sides of Cornice & Eaves Trim
        var collected  =  VghLantern__DiagPrim__CollectBarItems(map, 'TrimCode', 'DT');
        VghLantern__DiagPrim__AddPerimeterItems(map, collected.Buckets, collected.BarCoords, [
            { PrefixKey: 'timber__cornice',   StyleKey: 'DT', BandPos: 'inner' },
            { PrefixKey: 'timber__eavesTrim', StyleKey: 'DT', BandPos: 'mid'   }
        ]);

        var ctx  =  VghLantern__DiagPrim__CreatePlanContext(map, style, {
            TopCount   : collected.Buckets.top.length,
            BotCount   : collected.Buckets.bot.length,
            LeftCount  : collected.Buckets.left.length,
            RightCount : collected.Buckets.right.length
        });

        // 2. Plan geometry: subtle eaves border, crisp decorative glaze bar trims, calm reference hips/ridge, octagons
        ctx.BasePrims.push({ Kind: 'Polygon', Points: ctx.RectPoly(ctx.HalfW, ctx.HalfD), Fill: st.TimberFillColour, Stroke: '#8c9ba8', StrokeMm: 0.24 });
        ctx.BasePrims.push({ Kind: 'Polygon', Points: ctx.RectPoly(eavesHw, eavesHd), Fill: '#ffffff', Stroke: '#2b547e', StrokeMm: 0.34 });

        ctx.PushVentOverlays();
        var i, bar, hip, bp;
        for (i = 0; i < map.Bars.length; i++) {
            bar  =  map.Bars[i];
            ctx.BasePrims.push({
                Kind     : 'Polyline',
                Points   : [ctx.ToPaper(bar.Start), ctx.ToPaper(bar.End)],
                Stroke   : bar.TrimProfileId === '45_2032' ? '#1e4266' : '#3a668f',
                StrokeMm : bar.TrimProfileId === '45_2032' ? 0.44 : 0.30
            });
        }
        for (i = 0; i < map.Hips.length; i++) {
            hip  =  map.Hips[i];
            ctx.BasePrims.push({ Kind: 'Polyline', Points: [ctx.ToPaper(hip.Start), ctx.ToPaper(hip.End)], Stroke: '#9ba8b4', StrokeMm: 0.28 });
        }
        if (map.RidgeLine) {
            ctx.BasePrims.push({ Kind: 'Polyline', Points: [ctx.ToPaper(map.RidgeLine.Start), ctx.ToPaper(map.RidgeLine.End)], Stroke: '#9ba8b4', StrokeMm: 0.36 });
        }

        // Octagonal turned ridge blocks (47_1001) at EVERY block point
        var blockR  =  Math.max(2.0, Math.min(3.1, 67.5 * ctx.Scale));
        for (i = 0; i < map.BlockPoints.length; i++) {
            bp  =  ctx.ToPaper(map.BlockPoints[i]);
            ctx.BasePrims.push({ Kind: 'Polygon', Points: VghLantern__DiagPrim__OctagonPoly(bp[0], bp[1], blockR), Fill: st.TimberFillColour, Stroke: '#2b547e', StrokeMm: 0.34 });
        }

        // 3. Emit EVERY glaze bar trim + perimeter cornice & eaves trim on outer bands
        ctx.PlaceOuterBand('top',   collected.Buckets.top);
        ctx.PlaceOuterBand('bot',   collected.Buckets.bot);
        ctx.PlaceOuterBand('left',  collected.Buckets.left);
        ctx.PlaceOuterBand('right', collected.Buckets.right);

        // 4. Transom trims (if enabled)
        VghLantern__DiagPrim__PlaceTransoms(ctx, collected.Transoms);

        // 5. Octagonal Ridge Blocks (DT) at ALL block points (2 on hipped ridge, 1 on pyramid)
        var r  =  ctx.BubbleR;
        if (codes['timber__ridgeBlock'] && Array.isArray(map.BlockPoints)) {
            for (i = 0; i < map.BlockPoints.length; i++) {
                var bm       =  map.BlockPoints[i];
                var bpP      =  ctx.ToPaper(bm);
                var isApex   =  map.BlockPoints.length === 1;
                var dirX     =  isApex ? 1 : (bm.x <= 0 ? 1 : -1);
                var cands    =  isApex
                    ? [
                        [bpP[0] + (r * 1.6),  bpP[1] - (r * 3.1)],
                        [bpP[0] - (r * 1.6),  bpP[1] - (r * 3.1)],
                        [bpP[0] + (r * 3.1),  bpP[1] - (r * 2.1)],
                        bpP
                      ]
                    : [
                        [bpP[0] + (dirX * r * 3.1), bpP[1] - (r * 2.1)],
                        [bpP[0] + (dirX * r * 3.1), bpP[1] + (r * 2.1)],
                        [bpP[0] - (dirX * r * 3.1), bpP[1] - (r * 2.1)],
                        bpP
                      ];
                ctx.PlaceInterior(codes['timber__ridgeBlock'], bm, cands, 'DT', isApex ? 'vertical' : 'horizontal');
            }
        }

        return ctx.Finalize();
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Aluminium Plan 1A - Structural Welded Mill Framework (AL Mill)
    // ------------------------------------------------------------
    // Maps EVERY mill-finish structural extrusion: all 4 eaves extrusions, ridge
    // core spine, ALL 4 hip core spines, and EVERY individual glaze bar core and
    // transom core with zero powder-coat clutter.
    function VghLantern__Specification__DiagramPrimitives__BuildAluminiumStructuralLocationPlan(mfg, style) {
        if (!mfg || !mfg.MapGeometry) return null;
        var map      =  mfg.MapGeometry;
        var st       =  VghLantern__DiagPrim__Style(style);
        var codes    =  map.CodeByRowKey || {};
        var eavesHw  =  Math.max(50, (Number(map.EavesWidthMm) || Number(map.WidthMm)) * 0.5);
        var eavesHd  =  Math.max(50, (Number(map.EavesDepthMm) || Number(map.DepthMm)) * 0.5);

        // 1. Collect EVERY glaze bar core + ALL 4 eaves extrusions
        var collected  =  VghLantern__DiagPrim__CollectBarItems(map, 'CoreCode', 'ALMill');
        VghLantern__DiagPrim__AddPerimeterItems(map, collected.Buckets, collected.BarCoords, [
            { PrefixKey: 'alu__eavesExtrusion', StyleKey: 'ALMill', BandPos: 'mid' }
        ]);

        var ctx  =  VghLantern__DiagPrim__CreatePlanContext(map, style, {
            TopCount   : collected.Buckets.top.length,
            BotCount   : collected.Buckets.bot.length,
            LeftCount  : collected.Buckets.left.length,
            RightCount : collected.Buckets.right.length
        });

        // 2. Plan geometry: shaded eaves extrusion band with 45 deg mitre corners, cores, hips & ridge
        var extOuter  =  ctx.RectPoly(ctx.HalfW, ctx.HalfD);
        var extInner  =  ctx.RectPoly(eavesHw, eavesHd);
        ctx.BasePrims.push({ Kind: 'Polygon', Points: extOuter, Fill: st.AluminiumFillColour, Stroke: st.InkColour, StrokeMm: 0.36 });
        ctx.BasePrims.push({ Kind: 'Polygon', Points: extInner, Fill: '#ffffff', Stroke: '#526575', StrokeMm: 0.24 });
        var i;
        for (i = 0; i < 4; i++) {
            ctx.BasePrims.push({ Kind: 'Polyline', Points: [extOuter[i], extInner[i]], Stroke: '#526575', StrokeMm: 0.20 });
        }

        ctx.PushVentOverlays();
        for (i = 0; i < map.Bars.length; i++) {
            ctx.BasePrims.push({
                Kind     : 'Polyline',
                Points   : [ctx.ToPaper(map.Bars[i].Start), ctx.ToPaper(map.Bars[i].End)],
                Stroke   : '#3b5163',
                StrokeMm : 0.30
            });
        }
        for (i = 0; i < map.Hips.length; i++) {
            ctx.BasePrims.push({
                Kind     : 'Polyline',
                Points   : [ctx.ToPaper(map.Hips[i].Start), ctx.ToPaper(map.Hips[i].End)],
                Stroke   : st.InkColour,
                StrokeMm : 0.54
            });
        }
        if (map.RidgeLine) {
            ctx.BasePrims.push({
                Kind     : 'Polyline',
                Points   : [ctx.ToPaper(map.RidgeLine.Start), ctx.ToPaper(map.RidgeLine.End)],
                Stroke   : st.InkColour,
                StrokeMm : 0.72
            });
        }

        // 3. Emit EVERY glaze bar core + ALL 4 eaves extrusions on clean outer spline bands
        ctx.PlaceOuterBand('top',   collected.Buckets.top);
        ctx.PlaceOuterBand('bot',   collected.Buckets.bot);
        ctx.PlaceOuterBand('left',  collected.Buckets.left);
        ctx.PlaceOuterBand('right', collected.Buckets.right);

        // 4. Transom cores (if enabled)
        VghLantern__DiagPrim__PlaceTransoms(ctx, collected.Transoms);

        // 5. Ridge Core Spine (AL Mill)
        if (codes['alu__ridgeCore'] && map.RidgeLine) {
            var rMid  =  {
                x : (map.RidgeLine.Start.x + map.RidgeLine.End.x) * 0.5,
                y : (map.RidgeLine.Start.y + map.RidgeLine.End.y) * 0.5
            };
            ctx.PlaceInterior(codes['alu__ridgeCore'], rMid, [ctx.ToPaper(rMid)], 'ALMill', 'horizontal');
        }

        // 6. ALL 4 Hip Core Spines (AL Mill) - EVERY hip coded cleanly at its midpoint
        if (codes['alu__hipCore'] && Array.isArray(map.Hips)) {
            var ordered, hm;
            for (i = 0; i < map.Hips.length; i++) {
                ordered  =  VghLantern__DiagPrim__OrderHip(map.Hips[i]);
                hm       =  {
                    x : ordered.EavesPt.x + ((ordered.InnerPt.x - ordered.EavesPt.x) * 0.52),
                    y : ordered.EavesPt.y + ((ordered.InnerPt.y - ordered.EavesPt.y) * 0.52)
                };
                ctx.PlaceInterior(codes['alu__hipCore'], hm, [ctx.ToPaper(hm)], 'ALMill', 'horizontal');
            }
        }

        return ctx.Finalize();
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Aluminium Plan 1B - Powder-Coated Exterior Capping (AL Powder Coat)
    // ------------------------------------------------------------
    // Maps EVERY powder-coated exterior capping piece: ridge decorative capping
    // (when fitted) and EVERY individual glaze bar cap and transom cap.
    function VghLantern__Specification__DiagramPrimitives__BuildAluminiumCappingLocationPlan(mfg, style) {
        if (!mfg || !mfg.MapGeometry) return null;
        var map      =  mfg.MapGeometry;
        var codes    =  map.CodeByRowKey || {};
        var eavesHw  =  Math.max(50, (Number(map.EavesWidthMm) || Number(map.WidthMm)) * 0.5);
        var eavesHd  =  Math.max(50, (Number(map.EavesDepthMm) || Number(map.DepthMm)) * 0.5);

        // 1. Collect EVERY glaze bar cap on outer bands
        var collected  =  VghLantern__DiagPrim__CollectBarItems(map, 'CapCode', 'ALCoat');

        var ctx  =  VghLantern__DiagPrim__CreatePlanContext(map, style, {
            TopCount   : collected.Buckets.top.length,
            BotCount   : collected.Buckets.bot.length,
            LeftCount  : collected.Buckets.left.length,
            RightCount : collected.Buckets.right.length
        });

        // 2. Plan geometry: calm reference perimeter & hips; bold deep-blue powder-coated caps & ridge cap
        ctx.BasePrims.push({ Kind: 'Polygon', Points: ctx.RectPoly(ctx.HalfW, ctx.HalfD), Fill: '#f5f8fa', Stroke: '#9aaab7', StrokeMm: 0.24 });
        ctx.BasePrims.push({ Kind: 'Polygon', Points: ctx.RectPoly(eavesHw, eavesHd), Fill: '#ffffff', Stroke: '#b5c2cc', StrokeMm: 0.20 });

        ctx.PushVentOverlays();
        var i;
        for (i = 0; i < map.Hips.length; i++) {
            ctx.BasePrims.push({
                Kind     : 'Polyline',
                Points   : [ctx.ToPaper(map.Hips[i].Start), ctx.ToPaper(map.Hips[i].End)],
                Stroke   : '#aebbc6',
                StrokeMm : 0.28
            });
        }
        for (i = 0; i < map.Bars.length; i++) {
            ctx.BasePrims.push({
                Kind     : 'Polyline',
                Points   : [ctx.ToPaper(map.Bars[i].Start), ctx.ToPaper(map.Bars[i].End)],
                Stroke   : '#2b547e',
                StrokeMm : 0.42
            });
        }
        if (map.RidgeLine) {
            var hasRidgeCap  =  !!codes['alu__ridgeCapping'];
            ctx.BasePrims.push({
                Kind     : 'Polyline',
                Points   : [ctx.ToPaper(map.RidgeLine.Start), ctx.ToPaper(map.RidgeLine.End)],
                Stroke   : hasRidgeCap ? '#2b547e' : '#b5c2cc',
                StrokeMm : hasRidgeCap ? 0.72 : 0.30,
                Dash     : hasRidgeCap ? null : [1.4, 1.0]
            });
        }

        // 3. Emit EVERY glaze bar cap on clean outer spline bands
        ctx.PlaceOuterBand('top',   collected.Buckets.top);
        ctx.PlaceOuterBand('bot',   collected.Buckets.bot);
        ctx.PlaceOuterBand('left',  collected.Buckets.left);
        ctx.PlaceOuterBand('right', collected.Buckets.right);

        // 4. Transom caps (if enabled)
        VghLantern__DiagPrim__PlaceTransoms(ctx, collected.Transoms);

        // 5. Ridge Decorative Capping (AL Powder Coat) when present
        if (codes['alu__ridgeCapping'] && map.RidgeLine) {
            var rMid  =  {
                x : (map.RidgeLine.Start.x + map.RidgeLine.End.x) * 0.5,
                y : (map.RidgeLine.Start.y + map.RidgeLine.End.y) * 0.5
            };
            ctx.PlaceInterior(codes['alu__ridgeCapping'], rMid, [ctx.ToPaper(rMid)], 'ALCoat', 'horizontal');
        }

        return ctx.Finalize();
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Leadwork Location Plan (LD01.. Every Flashing & Cowl)
    // ------------------------------------------------------------
    // Maps EVERY lead piece: all 4 base cover flashings (Code 4), ridge flashing
    // (Code 5), ALL 4 hip flashings (Code 5), and ALL hip apex lead cowls (Code 5).
    function VghLantern__Specification__DiagramPrimitives__BuildLeadLocationPlan(mfg, style) {
        if (!mfg || !mfg.MapGeometry) return null;
        var map      =  mfg.MapGeometry;
        var st       =  VghLantern__DiagPrim__Style(style);
        var codes    =  map.CodeByRowKey || {};
        var eavesHw  =  Math.max(50, (Number(map.EavesWidthMm) || Number(map.WidthMm)) * 0.5);
        var eavesHd  =  Math.max(50, (Number(map.EavesDepthMm) || Number(map.DepthMm)) * 0.5);

        // 1. Collect ALL 4 Base Lead Cover Flashings on outer margins
        var buckets    =  { top: [], bot: [], left: [], right: [] };
        var barCoords  =  { top: [], bot: [], left: [], right: [] };
        VghLantern__DiagPrim__AddPerimeterItems(map, buckets, barCoords, [
            { PrefixKey: 'lead__baseCoverFlashing', StyleKey: 'LD4', BandPos: 'mid' }
        ]);

        var ctx  =  VghLantern__DiagPrim__CreatePlanContext(map, style, {
            TopCount   : buckets.top.length,
            BotCount   : buckets.bot.length,
            LeftCount  : buckets.left.length,
            RightCount : buckets.right.length
        });

        // 2. Plan geometry: shaded Code 4 base lead band, calm reference bars, Code 5 hip/ridge ribbons & cowls
        var outPoly  =  ctx.RectPoly(ctx.HalfW, ctx.HalfD);
        var inPoly   =  ctx.RectPoly(eavesHw, eavesHd);
        ctx.BasePrims.push({ Kind: 'Polygon', Points: outPoly, Fill: st.LeadFillColour, Stroke: '#374856', StrokeMm: 0.34 });
        ctx.BasePrims.push({ Kind: 'Polygon', Points: inPoly,  Fill: '#ffffff',         Stroke: '#6d7d8a', StrokeMm: 0.22 });
        var i;
        for (i = 0; i < 4; i++) {
            ctx.BasePrims.push({ Kind: 'Polyline', Points: [outPoly[i], inPoly[i]], Stroke: '#4a5d6c', StrokeMm: 0.22, Dash: [1.0, 0.7] });
        }

        ctx.PushVentOverlays();
        for (i = 0; i < map.Bars.length; i++) {
            ctx.BasePrims.push({
                Kind     : 'Polyline',
                Points   : [ctx.ToPaper(map.Bars[i].Start), ctx.ToPaper(map.Bars[i].End)],
                Stroke   : '#d5dde3',
                StrokeMm : 0.16
            });
        }

        var hipHalfW  =  Math.max(1.5, Math.min(2.7, 52 * ctx.Scale));
        var ribbon;
        for (i = 0; i < map.Hips.length; i++) {
            ribbon  =  VghLantern__DiagPrim__RibbonPoly(ctx.ToPaper(map.Hips[i].Start), ctx.ToPaper(map.Hips[i].End), hipHalfW);
            if (ribbon) {
                ctx.BasePrims.push({ Kind: 'Polygon', Points: ribbon, Fill: '#ccd6de', Stroke: '#374856', StrokeMm: 0.28 });
            }
        }
        if (map.RidgeLine) {
            var ridgeHalfW  =  Math.max(1.9, Math.min(3.5, 91 * ctx.Scale));
            ribbon  =  VghLantern__DiagPrim__RibbonPoly(ctx.ToPaper(map.RidgeLine.Start), ctx.ToPaper(map.RidgeLine.End), ridgeHalfW);
            if (ribbon) {
                ctx.BasePrims.push({ Kind: 'Polygon', Points: ribbon, Fill: '#ccd6de', Stroke: '#374856', StrokeMm: 0.32 });
            }
        }
        var cowlR  =  Math.max(2.7, Math.min(4.8, 175 * ctx.Scale));
        for (i = 0; i < map.BlockPoints.length; i++) {
            var cp  =  ctx.ToPaper(map.BlockPoints[i]);
            ctx.BasePrims.push({ Kind: 'Circle', Cx: cp[0], Cy: cp[1], R: cowlR, Fill: '#bac8d3', Stroke: st.InkColour, StrokeMm: 0.34 });
        }

        // 3. Emit ALL 4 Base Lead Cover Flashings (LD4) with TrueVision splines
        ctx.PlaceOuterBand('top',   buckets.top);
        ctx.PlaceOuterBand('bot',   buckets.bot);
        ctx.PlaceOuterBand('left',  buckets.left);
        ctx.PlaceOuterBand('right', buckets.right);

        // 4. Ridge Lead Flashing (LD5)
        if (codes['lead__ridgeFlashing'] && map.RidgeLine) {
            var rMid  =  {
                x : (map.RidgeLine.Start.x + map.RidgeLine.End.x) * 0.5,
                y : (map.RidgeLine.Start.y + map.RidgeLine.End.y) * 0.5
            };
            ctx.PlaceInterior(codes['lead__ridgeFlashing'], rMid, [ctx.ToPaper(rMid)], 'LD5', 'horizontal');
        }

        // 5. ALL 4 Hip Lead Flashings (LD5)
        if (codes['lead__hipFlashing'] && Array.isArray(map.Hips)) {
            var ordered, hm;
            for (i = 0; i < map.Hips.length; i++) {
                ordered  =  VghLantern__DiagPrim__OrderHip(map.Hips[i]);
                hm       =  {
                    x : ordered.EavesPt.x + ((ordered.InnerPt.x - ordered.EavesPt.x) * 0.44),
                    y : ordered.EavesPt.y + ((ordered.InnerPt.y - ordered.EavesPt.y) * 0.44)
                };
                ctx.PlaceInterior(codes['lead__hipFlashing'], hm, [ctx.ToPaper(hm)], 'LD5', 'horizontal');
            }
        }

        // 6. ALL Hip Apex Lead Cowls (LD5 - both ridge ends, or single pyramid apex)
        var r  =  ctx.BubbleR;
        if (codes['lead__hipApexCowl'] && Array.isArray(map.BlockPoints)) {
            for (i = 0; i < map.BlockPoints.length; i++) {
                var bm    =  map.BlockPoints[i];
                var cpP   =  ctx.ToPaper(bm);
                var dirX  =  map.BlockPoints.length === 1 ? 1 : (bm.x <= 0 ? 1 : -1);
                var cands =  [
                    [cpP[0] + (dirX * r * 3.3), cpP[1] - (r * 2.3)],
                    [cpP[0] + (dirX * r * 3.3), cpP[1] + (r * 2.3)],
                    [cpP[0] - (dirX * r * 3.3), cpP[1] - (r * 2.3)],
                    [cpP[0],                    cpP[1] - (r * 2.9)]
                ];
                ctx.PlaceInterior(codes['lead__hipApexCowl'], bm, cands, 'LD5', 'horizontal');
            }
        }

        return ctx.Finalize();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Combine Two Layer Location Plans Into a Summary Pair
    // ------------------------------------------------------------
    function VghLantern__DiagPrim__BundlePlanPair(planA, planB) {
        var plans  =  [];
        var merged =  {};
        var total  =  0;
        var spl    =  0;
        var list   =  [planA, planB];
        var i, pl, k;
        for (i = 0; i < list.length; i++) {
            pl  =  list[i];
            if (!pl) continue;
            plans.push(pl);
            total  +=  (pl.Placed ? pl.Placed.length : 0);
            spl    +=  (pl.SplineCount || 0);
            if (pl.PlacedCodes) {
                for (k in pl.PlacedCodes) {
                    if (Object.prototype.hasOwnProperty.call(pl.PlacedCodes, k)) {
                        merged[k]  =  (merged[k] || 0) + pl.PlacedCodes[k];
                    }
                }
            }
        }
        return {
            Plans       : plans,
            PlacedCodes : merged,
            TotalPlaced : total,
            SplineCount : spl
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Wood Machine Shop Location Plan Pair (Structural + Joinery)
    // ------------------------------------------------------------
    function VghLantern__Specification__DiagramPrimitives__BuildTimberLocationPlan(mfg, style) {
        return VghLantern__DiagPrim__BundlePlanPair(
            VghLantern__Specification__DiagramPrimitives__BuildTimberStructuralLocationPlan(mfg, style),
            VghLantern__Specification__DiagramPrimitives__BuildTimberJoineryLocationPlan(mfg, style)
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Aluminium Metalwork Location Plan Pair (Structural + Capping)
    // ------------------------------------------------------------
    function VghLantern__Specification__DiagramPrimitives__BuildAluminiumLocationPlan(mfg, style) {
        return VghLantern__DiagPrim__BundlePlanPair(
            VghLantern__Specification__DiagramPrimitives__BuildAluminiumStructuralLocationPlan(mfg, style),
            VghLantern__Specification__DiagramPrimitives__BuildAluminiumCappingLocationPlan(mfg, style)
        );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__Specification__DiagramPrimitives__ToSvg                                : VghLantern__Specification__DiagramPrimitives__ToSvg,
        VghLantern__Specification__DiagramPrimitives__BuildDrumSandingIcon                 : VghLantern__Specification__DiagramPrimitives__BuildDrumSandingIcon,
        VghLantern__Specification__DiagramPrimitives__BuildRoughBoardDiagram               : VghLantern__Specification__DiagramPrimitives__BuildRoughBoardDiagram,
        VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram               : VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram,
        VghLantern__Specification__DiagramPrimitives__BuildCutBarDiagram                   : VghLantern__Specification__DiagramPrimitives__BuildCutBarDiagram,
        VghLantern__Specification__DiagramPrimitives__BuildSheetCutDiagram                 : VghLantern__Specification__DiagramPrimitives__BuildSheetCutDiagram,
        VghLantern__Specification__DiagramPrimitives__BuildLeadBlankDiagram                : VghLantern__Specification__DiagramPrimitives__BuildLeadBlankDiagram,
        VghLantern__Specification__DiagramPrimitives__BuildTimberStructuralLocationPlan    : VghLantern__Specification__DiagramPrimitives__BuildTimberStructuralLocationPlan,
        VghLantern__Specification__DiagramPrimitives__BuildTimberJoineryLocationPlan       : VghLantern__Specification__DiagramPrimitives__BuildTimberJoineryLocationPlan,
        VghLantern__Specification__DiagramPrimitives__BuildAluminiumStructuralLocationPlan : VghLantern__Specification__DiagramPrimitives__BuildAluminiumStructuralLocationPlan,
        VghLantern__Specification__DiagramPrimitives__BuildAluminiumCappingLocationPlan    : VghLantern__Specification__DiagramPrimitives__BuildAluminiumCappingLocationPlan,
        VghLantern__Specification__DiagramPrimitives__BuildTimberLocationPlan              : VghLantern__Specification__DiagramPrimitives__BuildTimberLocationPlan,
        VghLantern__Specification__DiagramPrimitives__BuildAluminiumLocationPlan           : VghLantern__Specification__DiagramPrimitives__BuildAluminiumLocationPlan,
        VghLantern__Specification__DiagramPrimitives__BuildLeadLocationPlan                : VghLantern__Specification__DiagramPrimitives__BuildLeadLocationPlan
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Specification__DiagramPrimitives  =  VghLantern__Specification__DiagramPrimitives;
