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

    const CSS_SVG        =  'VghLantern__Spec__FactorySvg';
    const CSS_SAND_SVG   =  'VghLantern__Spec__DrumSandSvg';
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
            LeadCellWidthMm       : Number(s.LeadCellWidthMm)  || 74,
            LeadCellHeightMm      : Number(s.LeadCellHeightMm) || 42,
            SheetCellWidthMm      : Number(s.SheetCellWidthMm) || 74,
            SheetCellHeightMm     : Number(s.SheetCellHeightMm)|| 40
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
                                 '<title>' + Esc(titleTxt) + ' (Click for details, double-click to locate in schedule)</title>' +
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

        var svg  =  '<svg xmlns="http://www.w3.org/2000/svg" class="' + CSS_SAND_SVG + '" viewBox="0 0 42 42" width="38" height="38" role="img" aria-label="' +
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

        // Rough sawn outer rectangle
        prims.push({
            Kind     : 'Polygon',
            Points   : [[rx0, ry0], [rx0 + drawRW, ry0], [rx0 + drawRW, ry0 + drawRH], [rx0, ry0 + drawRH]],
            Fill     : st.TimberFillColour,
            Stroke   : st.TimberRawOutlineColour,
            StrokeMm : 0.32,
            Dash     : [1.1, 0.7]
        });

        // Finished timber inner core rectangle
        prims.push({
            Kind     : 'Polygon',
            Points   : [[fx0, fy0], [fx0 + drawFW, fy0], [fx0 + drawFW, fy0 + drawFH], [fx0, fy0 + drawFH]],
            Fill     : '#ffffff',
            Stroke   : st.InkColour,
            StrokeMm : 0.28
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
            Fill     : st.TimberFillColour,
            Stroke   : st.InkColour,
            StrokeMm : 0.34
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
// REGION | Finished Timber & Aluminium Mitre Cut Diagram
// -----------------------------------------------------------------------------

    // FUNCTION | Build Elevation or Plan Mitre Cut Diagram (Long & Short Edges)
    // ------------------------------------------------------------
    // Used by BOTH Finished Timber (Timber Shop) and Aluminium Fabrication (Metal
    // Shop). Shows mitred / plumb cut ends, explicit red Long Edge and Short Edge
    // dimensions, cut angles, and a broken middle for long slender members.
    function VghLantern__Specification__DiagramPrimitives__BuildCutBarDiagram(item, style, fillColour) {
        var st      =  VghLantern__DiagPrim__Style(style);
        var W       =  st.CellWidthMm;
        var H       =  st.CellHeightMm;
        var prims   =  [];
        var fill    =  fillColour || st.TimberFillColour;
        var ink     =  st.InkColour;
        var dim     =  st.DimensionColour;

        // Octagonal ridge block special diagram
        if (item.CutKind === 'octBlock') {
            var cx  =  17;
            var cy  =  18;
            var r   =  8.2;
            var oct =  [];
            var k, a;
            for (k = 0; k < 8; k++) {
                a  =  ((k * 45) + 22.5) * (Math.PI / 180);
                oct.push([cx + (r * Math.cos(a)), cy + (r * Math.sin(a))]);
            }
            prims.push({ Kind: 'Polygon', Points: oct, Fill: fill, Stroke: ink, StrokeMm: 0.34 });
            prims.push({ Kind: 'Text', X: cx, BaselineY: cy + 0.8, Text: item.FinalThicknessMm + ' A/F', FontMm: 1.9, Weight: 'bold', Colour: ink, Align: 'center' });

            // Side elevation of turned block
            var ex0  =  35;
            var ex1  =  64;
            var ey0  =  11;
            var ey1  =  24;
            prims.push({
                Kind     : 'Polygon',
                Points   : [[ex0, ey0], [ex1 - 7, ey0], [ex1 - 5, ey0 + 2.5], [ex1, ey0 + 4], [ex1, ey1 - 4], [ex1 - 5, ey1 - 2.5], [ex1 - 7, ey1], [ex0, ey1]],
                Fill     : fill,
                Stroke   : ink,
                StrokeMm : 0.34
            });
            VghLantern__DiagPrim__PushHorizDim(prims, ex0, ex1, ey1, ey1 + 4.8, 'L ' + item.LongEdgeMm + ' mm', dim, false);
            prims.push({ Kind: 'Text', X: (ex0 + ex1) * 0.5, BaselineY: ey0 - 2.0, Text: 'Turned Octagonal Block', FontMm: 1.9, Weight: 'normal', Colour: '#5a6872', Align: 'center' });
            return { WidthMm: W, HeightMm: H, Primitives: prims };
        }

        var xLeft   =  10;
        var xRight  =  W - 10;
        var yTop    =  13;
        var yBot    =  23;
        var bevelDx =  8.0;                                                    // <-- Exaggerated schematic mitre slope so cuts read unmistakably
        var pts;

        var longEdge   =  item.LongEdgeMm;
        var shortEdge  =  item.ShortEdgeMm;
        var hasDiff    =  Math.abs(longEdge - shortEdge) >= 1;

        if (item.CutKind === 'mitre45Ext' || item.CutKind === 'mitre45Int') {
            // Trapezoid: top edge = long outer, bottom edge = short inner
            pts  =  [
                [xLeft,           yTop],
                [xRight,          yTop],
                [xRight - bevelDx,yBot],
                [xLeft + bevelDx, yBot]
            ];
            prims.push({ Kind: 'Polygon', Points: pts, Fill: fill, Stroke: ink, StrokeMm: 0.36 });
            VghLantern__DiagPrim__PushBreakZigzag(prims, W * 0.5, yTop, yBot, ink);

            // Long edge above, Short edge below
            VghLantern__DiagPrim__PushHorizDim(prims, xLeft, xRight, yTop, yTop - 4.8, 'LONG ' + longEdge + ' mm', dim, true);
            VghLantern__DiagPrim__PushHorizDim(prims, xLeft + bevelDx, xRight - bevelDx, yBot, yBot + 4.8, 'SHORT ' + shortEdge + ' mm', dim, false);

            // 45 deg angle callouts
            prims.push({ Kind: 'Text', X: xLeft - 1.2,  BaselineY: yBot - 1.5, Text: '45\u00B0', FontMm: 2.0, Weight: 'bold', Colour: ink, Align: 'right' });
            prims.push({ Kind: 'Text', X: xRight + 1.2, BaselineY: yBot - 1.5, Text: '45\u00B0', FontMm: 2.0, Weight: 'bold', Colour: ink, Align: 'left' });

        } else if (item.CutKind === 'plumbBothParallel') {
            // Parallelogram (Hip Beam): parallel plumb cuts both ends
            var shift  =  7.5;
            pts  =  [
                [xLeft + shift, yTop],
                [xRight,        yTop],
                [xRight - shift,yBot],
                [xLeft,         yBot]
            ];
            prims.push({ Kind: 'Polygon', Points: pts, Fill: fill, Stroke: ink, StrokeMm: 0.36 });
            VghLantern__DiagPrim__PushBreakZigzag(prims, W * 0.5, yTop, yBot, ink);

            // Overall long point above, clear short inside below, plus face side callout
            VghLantern__DiagPrim__PushHorizDim(prims, xLeft, xRight, yTop, yTop - 4.8, 'LONG PT ' + longEdge + ' mm', dim, true);
            VghLantern__DiagPrim__PushHorizDim(prims, xLeft + shift, xRight - shift, yBot, yBot + 4.8, 'SHORT ' + shortEdge + ' mm', dim, false);

            var pAngle  =  String(item.LeftCutDeg) + '\u00B0';
            prims.push({ Kind: 'Text', X: xLeft - 1.2,  BaselineY: yBot - 1.2, Text: pAngle, FontMm: 1.9, Weight: 'bold', Colour: ink, Align: 'right' });
            prims.push({ Kind: 'Text', X: xRight + 1.2, BaselineY: yTop + 2.6, Text: pAngle, FontMm: 1.9, Weight: 'bold', Colour: ink, Align: 'left' });

        } else if (item.CutKind === 'plumbOneEnd' && hasDiff) {
            // One end square, one end plumb cut (Glaze Bar Trim eaves cut OR Glaze Bar Core / Hip Core ridge cut)
            var cutOnLeft  =  item.LeftCutDeg < 89.9;
            if (cutOnLeft) {
                pts  =  [
                    [xLeft + bevelDx, yTop],
                    [xRight,          yTop],
                    [xRight,          yBot],
                    [xLeft,           yBot]
                ];
                prims.push({ Kind: 'Polygon', Points: pts, Fill: fill, Stroke: ink, StrokeMm: 0.36 });
                VghLantern__DiagPrim__PushBreakZigzag(prims, W * 0.5, yTop, yBot, ink);
                VghLantern__DiagPrim__PushHorizDim(prims, xLeft + bevelDx, xRight, yTop, yTop - 4.8, 'SHORT ' + shortEdge + ' mm', dim, true);
                VghLantern__DiagPrim__PushHorizDim(prims, xLeft, xRight, yBot, yBot + 4.8, 'LONG ' + longEdge + ' mm', dim, false);
                prims.push({ Kind: 'Text', X: xLeft - 1.0,  BaselineY: yBot - 1.2, Text: item.LeftCutDeg + '\u00B0', FontMm: 1.9, Weight: 'bold', Colour: ink, Align: 'right' });
                prims.push({ Kind: 'Text', X: xRight + 1.2, BaselineY: (yTop + yBot) * 0.5 + 0.8, Text: '90\u00B0', FontMm: 1.9, Weight: 'normal', Colour: '#5a6872', Align: 'left' });
            } else {
                pts  =  [
                    [xLeft,           yTop],
                    [xRight,          yTop],
                    [xRight - bevelDx,yBot],
                    [xLeft,           yBot]
                ];
                prims.push({ Kind: 'Polygon', Points: pts, Fill: fill, Stroke: ink, StrokeMm: 0.36 });
                VghLantern__DiagPrim__PushBreakZigzag(prims, W * 0.5, yTop, yBot, ink);
                VghLantern__DiagPrim__PushHorizDim(prims, xLeft, xRight, yTop, yTop - 4.8, 'LONG ' + longEdge + ' mm', dim, true);
                VghLantern__DiagPrim__PushHorizDim(prims, xLeft, xRight - bevelDx, yBot, yBot + 4.8, 'SHORT ' + shortEdge + ' mm', dim, false);
                prims.push({ Kind: 'Text', X: xLeft - 1.2,  BaselineY: (yTop + yBot) * 0.5 + 0.8, Text: '90\u00B0', FontMm: 1.9, Weight: 'normal', Colour: '#5a6872', Align: 'right' });
                prims.push({ Kind: 'Text', X: xRight + 1.0, BaselineY: yTop + 2.6, Text: item.RightCutDeg + '\u00B0', FontMm: 1.9, Weight: 'bold', Colour: ink, Align: 'left' });
            }
        } else {
            // Square cut both ends
            pts  =  [[xLeft, yTop], [xRight, yTop], [xRight, yBot], [xLeft, yBot]];
            prims.push({ Kind: 'Polygon', Points: pts, Fill: fill, Stroke: ink, StrokeMm: 0.36 });
            if (longEdge > 450) {
                VghLantern__DiagPrim__PushBreakZigzag(prims, W * 0.5, yTop, yBot, ink);
            }
            VghLantern__DiagPrim__PushHorizDim(prims, xLeft, xRight, yTop, yTop - 4.8, 'LONG / SHORT ' + longEdge + ' mm', dim, true);
            prims.push({ Kind: 'Text', X: xLeft - 1.2,  BaselineY: (yTop + yBot) * 0.5 + 0.8, Text: '90\u00B0', FontMm: 1.9, Weight: 'normal', Colour: '#5a6872', Align: 'right' });
            prims.push({ Kind: 'Text', X: xRight + 1.2, BaselineY: (yTop + yBot) * 0.5 + 0.8, Text: '90\u00B0', FontMm: 1.9, Weight: 'normal', Colour: '#5a6872', Align: 'left' });
            prims.push({ Kind: 'Text', X: W * 0.5, BaselineY: yBot + 4.8, Text: 'Square cut both ends', FontMm: 1.9, Weight: 'normal', Colour: '#5a6872', Align: 'center' });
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
