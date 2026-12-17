/* =============================================================================
   VGHLANTERN - SPECIFICATION | FACTORY DEPARTMENT SHEETS RENDERER
   =============================================================================

   FILE       : VghLantern__Specification__FactorySheets__.js
   NAMESPACE  : VghLantern
   MODULE     : System - Specification - FactorySheets
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Build and cache per-lantern manufacturing data and render the
                modernised Vale factory department cutting sheets on demand
   CREATED    : 16-Dec-2026

   DESCRIPTION:
   - Lazily computes VghLantern__Geometry__ManufacturingTakeoff ONLY when a
     factory department view opens (never at boot or during slider drags), and
     caches the result per lantern geometry fingerprint so switching tabs is
     instant.
   - Renders each Vale factory sub-department's cutting sheets using the condensed
     table + diagram table pattern requested by Adam (16-Dec-2026):
       1. Timber Shop -> Saw Mill (Rough-Sawn Timber: Table 1 + Diagram Table 2)
       2. Timber Shop -> Wood Machine Shop (Finished Timber: Table 1 + Mitre
          Diagram Table 2, AND Timber Sheet Material: Table 1 + Cut Diagram Table 2)
       3. Metal Shop -> Aluminium Metalwork (Aluminium Fabrication Sheet: Table 1
          + Mitre Diagram Table 2)
       4. Metal Shop -> Leadwork (Lead Manufacture Sheet: Table 1 + Flat Unpunched
          Diagram Table 2)
       5. Paint Shop (Joinery Paint Area #.## m2 + Tins Required + Powder-Coat note)
       6. Pre-Assembly (Hardware, Turnings & Workshop Fixings Kit)
       7. Shipping (Future Expansion preview with indicative weights & counts)
   - Every cutting-sheet row renders a user-typable Description input bound via
     data-vghlantern-row-desc-key so SectionManager persists edits cleanly to
     Lantern__Notes__Config__SpecRowDescriptions.

   ============================================================================= */

// =============================================================================
// REGION | Factory Sheets Module
// =============================================================================

const VghLantern__Specification__FactorySheets = (function() {

// -----------------------------------------------------------------------------
// REGION | Constants, Cache and Config Helpers
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Config Keys and Cache Limits
    // ------------------------------------------------------------
    const FACTORY_CONFIG_KEY  =  'VghLantern__Specification__Config__FactoryDepartments';
    const NOTES_BLOCK         =  'Lantern__Notes__Config';
    const ROW_DESC_FIELD      =  'Lantern__Notes__Config__SpecRowDescriptions';
    const CACHE_LIMIT         =  24;

    const KEY_BLOCKS          =  [
        'Lantern__Form__Config',
        'Lantern__Dimensions__Config',
        'Lantern__RoofPitch__Config',
        'Lantern__GlazingBars__Config',
        'Lantern__RidgeAndHips__Config',
        'Lantern__Finials__Config',
        'Lantern__BuildersUpstandAndBase__Config',
        'Lantern__InteriorJoinery__Config',
        'Lantern__Ventilation__Config',
        'Lantern__FinishAndGlazing__Config'
    ];
    // ------------------------------------------------------------


    // MODULE VARIABLES | Per-Lantern Manufacturing Cache
    // ------------------------------------------------------------
    let VghLantern__FactorySheets__Cache       =  [];
    let VghLantern__FactorySheets__BuildCount  =  0;
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read Factory Department Config Block
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__Config() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader) return {};
        var spec  =  ConfigLoader.VghLantern__ConfigLoader__GetSection('Specification') || {};
        return spec[FACTORY_CONFIG_KEY] || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Escape Text for Safe HTML Markup
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__Escape(value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a Number to Fixed Decimal Places
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__Fixed(value, dp) {
        var num  =  Number(value);
        if (!isFinite(num)) return '-';
        return num.toFixed(dp);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Stable Cache Key for One Lantern
    // ------------------------------------------------------------
    // Deliberately ignores Lantern__Notes__Config so typing a row description
    // never invalidates or rebuilds the geometry takeoff cache.
    function VghLantern__FactorySheets__CacheKey(lantern) {
        var slice  =  {};
        var i, bk;
        for (i = 0; i < KEY_BLOCKS.length; i++) {
            bk         =  KEY_BLOCKS[i];
            slice[bk]  =  lantern ? lantern[bk] : null;
        }
        return JSON.stringify(slice);
    }
    // ------------------------------------------------------------


    // FUNCTION | Build or Retrieve Cached Manufacturing Takeoff for One Lantern
    // ------------------------------------------------------------
    function VghLantern__Specification__FactorySheets__ForLantern(lantern) {
        if (!lantern) return null;

        var key  =  VghLantern__FactorySheets__CacheKey(lantern);
        var i;
        for (i = 0; i < VghLantern__FactorySheets__Cache.length; i++) {
            if (VghLantern__FactorySheets__Cache[i].Key === key) {
                return VghLantern__FactorySheets__Cache[i].Data;
            }
        }

        var SkeletonSolver  =  window.VghLantern__Geometry__SkeletonSolver;
        var GlazeBarLayout  =  window.VghLantern__Geometry__GlazeBarLayout;
        var MfgTakeoff      =  window.VghLantern__Geometry__ManufacturingTakeoff;
        if (!SkeletonSolver || !MfgTakeoff) return null;

        var skeleton  =  SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
        if (!skeleton) return null;

        var barSet  =  GlazeBarLayout ? GlazeBarLayout.VghLantern__GlazeBarLayout__Layout(skeleton, lantern) : null;
        var cfg     =  VghLantern__FactorySheets__Config();
        var data    =  MfgTakeoff.VghLantern__ManufacturingTakeoff__BuildForLantern(skeleton, barSet, lantern, cfg);
        if (!data) return null;

        VghLantern__FactorySheets__BuildCount++;
        VghLantern__FactorySheets__Cache.push({ Key: key, Data: data });
        if (VghLantern__FactorySheets__Cache.length > CACHE_LIMIT) {
            VghLantern__FactorySheets__Cache.shift();
        }
        return data;
    }
    // ------------------------------------------------------------


    // FUNCTION | Inspect Build Count (For On-Demand Regression Checks)
    // ------------------------------------------------------------
    function VghLantern__Specification__FactorySheets__BuildCount() {
        return VghLantern__FactorySheets__BuildCount;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Shared UI Snippets (Badges, Banners, Editable Description Input)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read Saved User Description for One Row
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__ReadRowDesc(lantern, rowKey) {
        var notes  =  lantern ? lantern[NOTES_BLOCK] : null;
        var map    =  (notes && notes[ROW_DESC_FIELD] && typeof notes[ROW_DESC_FIELD] === 'object') ? notes[ROW_DESC_FIELD] : {};
        return typeof map[rowKey] === 'string' ? map[rowKey] : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Editable Row Description Input Cell
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__DescInputHtml(lantern, lanternIndex, rowKey, defaultHint) {
        var cfg          =  VghLantern__FactorySheets__Config();
        var descCfg      =  cfg.RowDescriptions || {};
        var maxChars     =  Number(descCfg.MaxCharacters) || 300;
        var placeholder  =  descCfg.PlaceholderText || 'Add workshop note...';
        var currentVal   =  VghLantern__FactorySheets__ReadRowDesc(lantern, rowKey);
        var esc          =  VghLantern__FactorySheets__Escape;

        return '<div class="VghLantern__Spec__RowDescWrap">' +
               (defaultHint ? '<span class="VghLantern__Spec__RowDescHint">' + esc(defaultHint) + '</span>' : '') +
               '<input type="text" class="VghLantern__Spec__RowDescInput" ' +
               'data-vghlantern-lantern-index="' + String(lanternIndex) + '" ' +
               'data-vghlantern-row-desc-key="' + esc(rowKey) + '" ' +
               'maxlength="' + maxChars + '" ' +
               'placeholder="' + esc(placeholder) + '" ' +
               'value="' + esc(currentVal) + '" />' +
               '</div>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Seen / Not Seen Timber Grading Pill
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__GradePill(seen) {
        return seen
            ? '<span class="VghLantern__Spec__Pill VghLantern__Spec__Pill--seen">SEEN</span>'
            : '<span class="VghLantern__Spec__Pill VghLantern__Spec__Pill--unseen">NOT SEEN</span>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Provisional Information Banner
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__ProvisionalBanner(noteText) {
        if (!noteText) return '';
        return '<div class="VghLantern__Spec__ProvisionalBanner">' +
               '<span class="VghLantern__Spec__ProvisionalTag">PROVISIONAL</span>' +
               '<span>' + VghLantern__FactorySheets__Escape(noteText) + '</span>' +
               '</div>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Condensed Section Masthead Strip
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__SheetHeader(title, subtitle, metaPills) {
        var esc    =  VghLantern__FactorySheets__Escape;
        var pills  =  '';
        var i;
        if (Array.isArray(metaPills)) {
            for (i = 0; i < metaPills.length; i++) {
                pills += '<span class="VghLantern__Spec__MetaChip">' + esc(metaPills[i]) + '</span>';
            }
        }
        return '<div class="VghLantern__Spec__SheetHead">' +
               '<div class="VghLantern__Spec__SheetHeadText">' +
               '<h3 class="VghLantern__Spec__SheetTitle">' + esc(title) + '</h3>' +
               (subtitle ? '<p class="VghLantern__Spec__SheetSubtitle">' + esc(subtitle) + '</p>' : '') +
               '</div>' +
               (pills ? '<div class="VghLantern__Spec__SheetMetaChips">' + pills + '</div>' : '') +
               '</div>';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Timber Shop Renderers (Saw Mill, Finished Timber, Sheet Material)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build Confirmed Vale Yard Stock Reference Strip
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__TimberStockReference(tRules) {
        var stock  =  tRules && tRules.CurrentTimberStock;
        if (!stock || typeof stock !== 'object') return '';
        var esc      =  VghLantern__FactorySheets__Escape;
        var species  =  Object.keys(stock);
        if (!species.length) return '';

        var cardsHtml  =  '';
        var i, j, sp, list, items;
        for (i = 0; i < species.length; i++) {
            sp     =  species[i];
            list   =  Array.isArray(stock[sp]) ? stock[sp] : [];
            items  =  '';
            for (j = 0; j < list.length; j++) {
                items += '<li><strong>' + esc(list[j].Imperial) + ' (' + esc(list[j].ThicknessMm) + ' mm)</strong> \u2013 ' +
                         esc((Number(list[j].MaxLengthMm) / 1000).toFixed(1)) + ' m</li>';
            }
            cardsHtml += '<div class="VghLantern__Spec__StockCard">' +
                         '<div class="VghLantern__Spec__StockSpecies">' + esc(sp) + '</div>' +
                         '<ul class="VghLantern__Spec__StockList">' + items + '</ul>' +
                         '</div>';
        }

        var dateTag  =  tRules.StockConfirmedDate ? (' (' + tRules.StockConfirmedDate + ')') : '';
        return '<details class="VghLantern__Spec__StockRef">' +
               '<summary class="VghLantern__Spec__StockRefSummary">' +
               '<span class="VghLantern__Spec__StockRefTag">YARD STOCK</span>' +
               '<span>Vale Timber Shop current stock lengths' + esc(dateTag) + ': click to inspect board sizes</span>' +
               '</summary>' +
               '<div class="VghLantern__Spec__StockRefBody">' +
               '<div class="VghLantern__Spec__StockGrid">' + cardsHtml + '</div>' +
               (tRules.StockReferenceNote ? '<p class="VghLantern__Spec__StockFootnote">' + esc(tRules.StockReferenceNote) + '</p>' : '') +
               '</div></details>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Saw Mill - Rough-Sawn Timber Sheet
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__RenderRoughSawnTimber(mfg, lantern, lanternIndex) {
        var cfg       =  VghLantern__FactorySheets__Config();
        var tRules    =  cfg.TimberRules || {};
        var diagCfg   =  cfg.Diagrams || {};
        var Prim      =  window.VghLantern__Specification__DiagramPrimitives;
        var esc       =  VghLantern__FactorySheets__Escape;
        var rows      =  mfg.TimberRoughSawn || [];

        var totalRawPcs  =  0;
        var i;
        for (i = 0; i < rows.length; i++) totalRawPcs += rows[i].RawQty;

        var metaPills  =  [rows.length + ' stock lines', totalRawPcs + ' rough blanks', 'Min +5 mm H / +10 mm W & L'];
        if (tRules.StockConfirmedDate) metaPills.push('Stock ' + tRules.StockConfirmedDate);

        var html  =  '<div class="VghLantern__Spec__FactorySheet">';
        html     +=  VghLantern__FactorySheets__SheetHeader(
            'Rough-Sawn Timber Cutting List (Saw Mill)',
            'Sorted by rough board thickness, width, then length (descending). Split lengths follow Vale Timber Shop stock boards. All sizes in millimetres.',
            metaPills
        );
        if (tRules.Provisional) html += VghLantern__FactorySheets__ProvisionalBanner(tRules.ProvisionalNote);
        else                    html += VghLantern__FactorySheets__TimberStockReference(tRules);

        // TABLE 1 | Condensed Rough-Sawn Table
        html += '<h4 class="VghLantern__Spec__TableGroupTitle">1. Rough-Sawn Board Schedule (Saw Mill)</h4>';
        html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__FactoryTable"><thead><tr>' +
                '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Component</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Raw Size H x W x L mm</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Species & Stock</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Grade</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Description</th>' +
                '</tr></thead><tbody>';

        var r, rawSizeStr, hint, stockSubClass;
        for (i = 0; i < rows.length; i++) {
            r              =  rows[i];
            rawSizeStr     =  r.RawThicknessMm + ' x ' + r.RawWidthMm + ' x ' + r.RawLengthMm;
            hint           =  'Fin ' + r.FinalThicknessMm + 'x' + r.FinalWidthMm + (r.SplitNote ? (' | ' + r.SplitNote) : '') + (r.MachineRoute ? (' | ' + r.MachineRoute) : '');
            stockSubClass  =  r.StockInYard ? 'VghLantern__Spec__CellSub' : 'VghLantern__Spec__CellSub VghLantern__Spec__CellSub--buyin';
            html += '<tr data-vghlantern-spec-row-code="' + esc(r.Code) + '">' +
                    '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--' + esc(r.CodeClass) + '">' + esc(r.Code) + '</span></td>' +
                    '<td class="VghLantern__Spec__TableCell"><strong>' + esc(r.PartName) + '</strong>' + (r.SideLabel ? '<div class="VghLantern__Spec__CellSub">' + esc(r.SideLabel) + (r.ProfileId ? (' · ' + esc(r.ProfileId)) : '') + '</div>' : '') + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(rawSizeStr) + '</strong></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(r.RawQty) + (r.SplitNote ? '<div class="VghLantern__Spec__CellSub">' + esc(r.SplitNote) + '</div>' : '') + '</td>' +
                    '<td class="VghLantern__Spec__TableCell">' + esc(r.Species) + (r.StockNote ? '<div class="' + stockSubClass + '">' + esc(r.StockNote) + '</div>' : '') + '</td>' +
                    '<td class="VghLantern__Spec__TableCell">' + VghLantern__FactorySheets__GradePill(r.Seen) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__DescCell">' + VghLantern__FactorySheets__DescInputHtml(lantern, lanternIndex, 'raw__' + r.RowKey, hint) + '</td>' +
                    '</tr>';
        }
        html += '</tbody></table></div>';

        // TABLE 2 | Diagrammatic Rough-Sawn Board Graphics Table
        if (Prim) {
            html += '<h4 class="VghLantern__Spec__TableGroupTitle">2. Rough-Sawn Section & Blank Graphics</h4>';
            html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__DiagramTable"><thead><tr>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Board Graphic</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Item & Grade</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Raw Stock mm</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Final Section mm</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                    '</tr></thead><tbody>';

            for (i = 0; i < rows.length; i++) {
                r  =  rows[i];
                var diag  =  Prim.VghLantern__Specification__DiagramPrimitives__BuildRoughBoardDiagram(r, diagCfg);
                var svg   =  Prim.VghLantern__Specification__DiagramPrimitives__ToSvg(diag, r.Code + ' ' + r.PartName + ' rough sawn', diagCfg.FontFamily);
                html += '<tr>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__GraphicCell">' + svg + '</td>' +
                        '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--' + esc(r.CodeClass) + '">' + esc(r.Code) + '</span></td>' +
                        '<td class="VghLantern__Spec__TableCell"><strong>' + esc(r.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(r.Species) + ' · ' + VghLantern__FactorySheets__GradePill(r.Seen) + '</div></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(r.RawThicknessMm + ' x ' + r.RawWidthMm + ' x ' + r.RawLengthMm) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(r.FinalThicknessMm + ' x ' + r.FinalWidthMm) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.RawQty) + '</strong></td>' +
                        '</tr>';
            }
            html += '</tbody></table></div>';
        }

        return html + '</div>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Render One Factory Code-Mapping Location Plan Card
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__LocationPlanHtml(diagram, ariaLabel, caption, legendItems, fontFamily, planTitle, bubbleMeta) {
        var Prim  =  window.VghLantern__Specification__DiagramPrimitives;
        var esc   =  VghLantern__FactorySheets__Escape;
        if (!Prim || !diagram) return '';

        var svg  =  Prim.VghLantern__Specification__DiagramPrimitives__ToSvg(
            diagram, ariaLabel, fontFamily, 'VghLantern__Spec__LocationPlanSvg', bubbleMeta || null
        );
        if (!svg) return '';

        var titleHtml  =  planTitle
            ? '<div class="VghLantern__Spec__LocationPlanHeader">' +
              '<span class="VghLantern__Spec__LocationPlanTitle">' + esc(planTitle) + '</span>' +
              '<span class="VghLantern__Spec__LocationPlanMeta">' +
              (bubbleMeta ? '<span class="VghLantern__Spec__LocationPlanHint">Click bubble for profile · Double-click to locate row</span>' : '') +
              (diagram.Placed ? '<span class="VghLantern__Spec__LocationPlanCount">' + esc(diagram.Placed.length) + ' members coded</span>' : '') +
              '</span></div>'
            : '';

        var legendHtml  =  '';
        if (Array.isArray(legendItems) && legendItems.length) {
            var i, li;
            legendHtml += '<div class="VghLantern__Spec__PlanLegend">';
            for (i = 0; i < legendItems.length; i++) {
                li  =  legendItems[i];
                legendHtml += '<span class="VghLantern__Spec__LegendItem">' +
                              '<span class="VghLantern__Spec__LegendDot VghLantern__Spec__LegendDot--' + esc(li.Variant) + '"></span>' +
                              esc(li.Label) + '</span>';
            }
            legendHtml += '</div>';
        }

        return '<div class="VghLantern__Spec__GlazingPlan VghLantern__Spec__LocationPlan">' +
               titleHtml +
               svg +
               '<p class="VghLantern__Spec__GlazingPlanCaption">' + esc(caption) + '</p>' +
               legendHtml +
               '</div>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Wood Machine Shop - Finished Timber & Sheet Material
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__RenderWoodMachineShop(mfg, lantern, lanternIndex) {
        var cfg       =  VghLantern__FactorySheets__Config();
        var tRules    =  cfg.TimberRules || {};
        var diagCfg   =  cfg.Diagrams || {};
        var Prim      =  window.VghLantern__Specification__DiagramPrimitives;
        var esc       =  VghLantern__FactorySheets__Escape;
        var rows      =  mfg.TimberFinished || [];
        var sheets    =  mfg.TimberSheetMaterial || { Items: [], TotalAreaSqM: 0, EstSheetCount: 0 };

        var html  =  '<div class="VghLantern__Spec__FactorySheet">';
        html     +=  VghLantern__FactorySheets__SheetHeader(
            'Finished Timber Machining Schedule (Wood Machine Shop)',
            'Exact finished sections, pre-sanding moulder sizes (+0.5 mm per drum-sanded face), and long/short edge mitre dimensions.',
            [rows.length + ' finished profiles', 'Drum Sander: -0.5 mm / pass', 'Pitch ' + mfg.Meta.PitchDegrees + '\u00B0']
        );

        // LOCATION MAPS | Two Dedicated Every-Member Top-Down Plans (Structural/Sheet + Decorative Joinery)
        if (Prim && typeof Prim.VghLantern__Specification__DiagramPrimitives__BuildTimberStructuralLocationPlan === 'function') {
            var timberBubbleMeta  =  {};
            var mi, mr, ms;
            for (mi = 0; mi < rows.length; mi++) {
                mr  =  rows[mi];
                timberBubbleMeta[mr.Code]  =  {
                    Name   : mr.PartName + (mr.SideLabel ? (' (' + mr.SideLabel + ')') : ''),
                    Detail : 'Qty ' + mr.Qty + ' · ' + mr.FinalThicknessMm + ' x ' + mr.FinalWidthMm + ' mm · ' +
                             (mr.LongEdgeMm === mr.ShortEdgeMm ? ('L ' + mr.LongEdgeMm + ' mm') : ('L ' + mr.LongEdgeMm + ' / S ' + mr.ShortEdgeMm + ' mm')) +
                             ' · ' + mr.Species + ' · ' + mr.GradeLabel
                };
            }
            for (mi = 0; mi < sheets.Items.length; mi++) {
                ms  =  sheets.Items[mi];
                timberBubbleMeta[ms.Code]  =  {
                    Name   : ms.PartName + (ms.SideLabel ? (' (' + ms.SideLabel + ')') : ''),
                    Detail : 'Qty ' + ms.Qty + ' · ' + ms.CutWidthMm + ' x ' + ms.CutLengthMm + ' mm · ' + ms.Material + ' · ' + (ms.Seen ? 'SEEN' : 'NOT SEEN')
                };
            }
            var tStructPlan   =  Prim.VghLantern__Specification__DiagramPrimitives__BuildTimberStructuralLocationPlan(mfg, diagCfg);
            var tJoineryPlan  =  Prim.VghLantern__Specification__DiagramPrimitives__BuildTimberJoineryLocationPlan(mfg, diagCfg);
            html += '<div class="VghLantern__Spec__LocationPlanStack">';
            html += VghLantern__FactorySheets__LocationPlanHtml(
                tStructPlan,
                'Wood Machine Shop structural timber, packers and sheet material location plan',
                'Top-down structural carcass and concealed timber/sheet location map, not to scale. Front at the bottom; every head beam, hip, ridge, packer and sheet cap is individually coded.',
                [
                    { Variant: 'ST', Label: 'ST Structural Timber' },
                    { Variant: 'PT', Label: 'PT Packer & Blocking Timber (Not Seen)' },
                    { Variant: 'SM', Label: 'SM Sheet Material (Plywood Packers & Hip Caps)' }
                ],
                diagCfg.FontFamily,
                'Location Map A: Structural Timber, Packers & Sheet Material (ST, PT, SM)',
                timberBubbleMeta
            );
            html += VghLantern__FactorySheets__LocationPlanHtml(
                tJoineryPlan,
                'Wood Machine Shop decorative visible joinery and glaze bar trim location plan',
                'Top-down visible interior joinery location map, not to scale. Front at the bottom; every cornice, eaves trim, turned ridge block and individual glaze bar trim is coded.',
                [
                    { Variant: 'DT', Label: 'DT Decorative Visible Timber (Cornice, Eaves Trim, Ridge Blocks & Glaze Bar Trims)' }
                ],
                diagCfg.FontFamily,
                'Location Map B: Decorative Visible Interior Joinery & Glaze Bar Trims (DT)',
                timberBubbleMeta
            );
            html += '</div>';
        }

        // PART A | FINISHED TIMBER - TABLE 1
        html += '<h4 class="VghLantern__Spec__TableGroupTitle">1. Finished Timber Schedule</h4>';
        html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__FactoryTable"><thead><tr>' +
                '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Component</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Final H x W mm</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Pre-Sand mm</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Drum Sand</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Long / Short mm</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Grade & S/O</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Description</th>' +
                '</tr></thead><tbody>';

        var i, r, sandIcon, preSandTxt, lenTxt;
        for (i = 0; i < rows.length; i++) {
            r           =  rows[i];
            sandIcon    =  Prim ? Prim.VghLantern__Specification__DiagramPrimitives__BuildDrumSandingIcon(r.SandFaces) : '-';
            preSandTxt  =  r.SandPassCount > 0
                ? (r.PreSandThicknessMm + ' x ' + r.PreSandWidthMm)
                : '-';
            lenTxt      =  r.LongEdgeMm === r.ShortEdgeMm
                ? ('<strong>' + r.LongEdgeMm + '</strong><div class="VghLantern__Spec__CellSub">Square ends</div>')
                : ('<strong>L ' + r.LongEdgeMm + '</strong><div class="VghLantern__Spec__CellSub">S ' + r.ShortEdgeMm + '</div>');

            html += '<tr data-vghlantern-spec-row-code="' + esc(r.Code) + '">' +
                    '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--' + esc(r.CodeClass) + '">' + esc(r.Code) + '</span></td>' +
                    '<td class="VghLantern__Spec__TableCell"><strong>' + esc(r.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(r.Species) + (r.SideLabel ? (' · ' + esc(r.SideLabel)) : '') + (r.ProfileId ? (' · ' + esc(r.ProfileId)) : '') + '</div></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.Qty) + '</strong></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(r.FinalThicknessMm + ' x ' + r.FinalWidthMm) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(preSandTxt) + (r.SandPassCount > 0 ? '<div class="VghLantern__Spec__CellSub">+' + (r.SandPassCount * (Number(tRules.DrumSandingPassMm) || 0.5)).toFixed(1) + ' mm</div>' : '') + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__CenterCell">' + sandIcon + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + lenTxt + '</td>' +
                    '<td class="VghLantern__Spec__TableCell">' + VghLantern__FactorySheets__GradePill(r.Seen) + '<div class="VghLantern__Spec__CellSub">S/O: ' + esc(r.SpecialOps) + '</div></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__DescCell">' + VghLantern__FactorySheets__DescInputHtml(lantern, lanternIndex, 'fin__' + r.RowKey, r.BevelNote) + '</td>' +
                    '</tr>';
        }
        html += '</tbody></table></div>';

        // PART A | FINISHED TIMBER - TABLE 2 (End Profile + Mini Isometric Cut & Mitre Graphics)
        if (Prim) {
            html += '<h4 class="VghLantern__Spec__TableGroupTitle">2. Finished Timber Mitre & End-Cut Diagrams</h4>';
            html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__DiagramTable"><thead><tr>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__CenterCell">Profile</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Cut & Mitre Diagram</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Component</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Long Edge mm</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Short Edge mm</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Cut Angles</th>' +
                    '</tr></thead><tbody>';

            for (i = 0; i < rows.length; i++) {
                r  =  rows[i];
                var pDiag  =  Prim.VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram(r, diagCfg, diagCfg.TimberFillColour);
                var pSvg   =  Prim.VghLantern__Specification__DiagramPrimitives__ToSvg(pDiag, r.Code + ' ' + r.PartName + ' end profile', diagCfg.FontFamily, 'VghLantern__Spec__ProfileSvg');
                var cDiag  =  Prim.VghLantern__Specification__DiagramPrimitives__BuildCutBarDiagram(r, diagCfg, diagCfg.TimberFillColour);
                var cSvg   =  Prim.VghLantern__Specification__DiagramPrimitives__ToSvg(cDiag, r.Code + ' ' + r.PartName + ' isometric cut diagram', diagCfg.FontFamily);
                var angleSummary  =  r.CutKind === 'octBlock'
                    ? 'Turned octagon'
                    : (r.LeftCutDeg + '\u00B0 / ' + r.RightCutDeg + '\u00B0 (' + (r.MitrePlane === 'plan' ? 'Plan' : 'Elev') + ')');

                html += '<tr>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__ProfileCell">' + pSvg + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__GraphicCell">' + cSvg + '</td>' +
                        '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--' + esc(r.CodeClass) + '">' + esc(r.Code) + '</span></td>' +
                        '<td class="VghLantern__Spec__TableCell"><strong>' + esc(r.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(r.FinalThicknessMm + ' x ' + r.FinalWidthMm + ' mm · ' + r.Species) + '</div></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.Qty) + '</strong></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.LongEdgeMm) + '</strong></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(r.ShortEdgeMm) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell">' + esc(angleSummary) + '</td>' +
                        '</tr>';
            }
            html += '</tbody></table></div>';
        }

        // PART B | TIMBER SHEET MATERIAL (SM01..)
        html += '<div class="VghLantern__Spec__SheetDivider"></div>';
        html += VghLantern__FactorySheets__SheetHeader(
            'Timber Sheet Material Schedule (Wood Machine Shop)',
            'Plywood packers and contoured marine-ply hip end cap boards cut from flat sheet stock.',
            [sheets.Items.length + ' sheet cuts', 'Net ' + VghLantern__FactorySheets__Fixed(sheets.TotalAreaSqM, 2) + ' m\u00B2', 'Est. ' + sheets.EstSheetCount + ' x (' + (sheets.StockSizeLabel || '2440 x 1220 mm') + ')']
        );

        if (!sheets.Items.length) {
            html += '<p class="VghLantern__Spec__TableEmpty">No timber sheet material panels scheduled on this lantern configuration.</p>';
        } else {
            // TABLE 1 | Condensed Sheet Material Table
            html += '<h4 class="VghLantern__Spec__TableGroupTitle">1. Timber Sheet Material Table</h4>';
            html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__FactoryTable"><thead><tr>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Panel</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Sheet Material</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Cut Size W x L mm</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Area m\u00B2</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Grade</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Description</th>' +
                    '</tr></thead><tbody>';

            var s;
            for (i = 0; i < sheets.Items.length; i++) {
                s  =  sheets.Items[i];
                html += '<tr data-vghlantern-spec-row-code="' + esc(s.Code) + '">' +
                        '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--SM">' + esc(s.Code) + '</span></td>' +
                        '<td class="VghLantern__Spec__TableCell"><strong>' + esc(s.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(s.SideLabel) + (s.ProfileId ? (' · ' + esc(s.ProfileId)) : '') + '</div></td>' +
                        '<td class="VghLantern__Spec__TableCell">' + esc(s.Material) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(s.Qty) + '</strong></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(s.CutWidthMm + ' x ' + s.CutLengthMm) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(VghLantern__FactorySheets__Fixed(s.AreaTotalSqM, 2)) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell">' + VghLantern__FactorySheets__GradePill(s.Seen) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__DescCell">' + VghLantern__FactorySheets__DescInputHtml(lantern, lanternIndex, 'sheet__' + s.RowKey, s.BevelNote) + '</td>' +
                        '</tr>';
            }
            html += '</tbody></table></div>';

            // TABLE 2 | Sheet Material Diagrams
            if (Prim) {
                html += '<h4 class="VghLantern__Spec__TableGroupTitle">2. Sheet Material Cut Diagrams</h4>';
                html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__DiagramTable"><thead><tr>' +
                        '<th class="VghLantern__Spec__TableHeadCell">Flat Panel Diagram</th>' +
                        '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                        '<th class="VghLantern__Spec__TableHeadCell">Panel</th>' +
                        '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                        '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Long / Short mm</th>' +
                        '<th class="VghLantern__Spec__TableHeadCell">Thickness</th>' +
                        '</tr></thead><tbody>';

                for (i = 0; i < sheets.Items.length; i++) {
                    s  =  sheets.Items[i];
                    var sDiag  =  Prim.VghLantern__Specification__DiagramPrimitives__BuildSheetCutDiagram(s, diagCfg);
                    var sSvg   =  Prim.VghLantern__Specification__DiagramPrimitives__ToSvg(sDiag, s.Code + ' ' + s.PartName, diagCfg.FontFamily);
                    html += '<tr>' +
                            '<td class="VghLantern__Spec__TableCell VghLantern__Spec__GraphicCell">' + sSvg + '</td>' +
                            '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--SM">' + esc(s.Code) + '</span></td>' +
                            '<td class="VghLantern__Spec__TableCell"><strong>' + esc(s.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(s.Material) + '</div></td>' +
                            '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(s.Qty) + '</strong></td>' +
                            '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(s.CutLengthMm === s.ShortEdgeMm ? String(s.CutLengthMm) : ('L ' + s.CutLengthMm + ' / S ' + s.ShortEdgeMm)) + '</td>' +
                            '<td class="VghLantern__Spec__TableCell">' + esc(s.ThicknessMm + ' mm') + '</td>' +
                            '</tr>';
                }
                html += '</tbody></table></div>';
            }
        }

        return html + '</div>';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Metal Shop Renderers (Aluminium Metalwork & Leadwork)
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Render Aluminium Metalwork - Aluminium Fabrication Sheet
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__RenderAluminiumFabrication(mfg, lantern, lanternIndex) {
        var cfg       =  VghLantern__FactorySheets__Config();
        var diagCfg   =  cfg.Diagrams || {};
        var Prim      =  window.VghLantern__Specification__DiagramPrimitives;
        var esc       =  VghLantern__FactorySheets__Escape;
        var rows      =  mfg.AluminiumFabrication || [];

        var totalPcs  =  0;
        var i;
        for (i = 0; i < rows.length; i++) totalPcs += rows[i].Qty;

        var html  =  '<div class="VghLantern__Spec__FactorySheet">';
        html     +=  VghLantern__FactorySheets__SheetHeader(
            'Aluminium Fabrication Sheet (Metal Shop - Aluminium Metalwork)',
            'Cut lengths, plumb and mitre angles, long-edge and short-edge dimensions for structural welded cores and powder-coated capping.',
            [rows.length + ' cut types', totalPcs + ' extrusions', 'Pitch ' + mfg.Meta.PitchDegrees + '\u00B0']
        );

        // LOCATION MAPS | Two Dedicated Every-Member Aluminium Plans (Welded Structural Mill + Exterior Capping)
        if (Prim && typeof Prim.VghLantern__Specification__DiagramPrimitives__BuildAluminiumStructuralLocationPlan === 'function') {
            var aluBubbleMeta  =  {};
            var ai, ar;
            for (ai = 0; ai < rows.length; ai++) {
                ar  =  rows[ai];
                aluBubbleMeta[ar.Code]  =  {
                    Name   : ar.PartName + (ar.SideLabel ? (' (' + ar.SideLabel + ')') : ''),
                    Detail : 'Qty ' + ar.Qty + ' · ' +
                             (ar.LongEdgeMm === ar.ShortEdgeMm ? ('L ' + ar.LongEdgeMm + ' mm') : ('L ' + ar.LongEdgeMm + ' / S ' + ar.ShortEdgeMm + ' mm')) +
                             ' · ' + (ar.IsPowderCoated ? ar.FinishLabel : 'Mill Structural')
                };
            }
            var aStructPlan  =  Prim.VghLantern__Specification__DiagramPrimitives__BuildAluminiumStructuralLocationPlan(mfg, diagCfg);
            var aCapPlan     =  Prim.VghLantern__Specification__DiagramPrimitives__BuildAluminiumCappingLocationPlan(mfg, diagCfg);
            html += '<div class="VghLantern__Spec__LocationPlanStack">';
            html += VghLantern__FactorySheets__LocationPlanHtml(
                aStructPlan,
                'Aluminium Metalwork structural welded mill framework location plan',
                'Top-down welded mill-finish aluminium framework map, not to scale. Front at the bottom; every eaves extrusion, ridge core, hip core and individual glaze bar core is coded.',
                [
                    { Variant: 'ALMill', Label: 'Mill Finish Structural Aluminium (Welded Framework)' }
                ],
                diagCfg.FontFamily,
                'Location Map A: Structural Welded Mill Aluminium Framework',
                aluBubbleMeta
            );
            html += VghLantern__FactorySheets__LocationPlanHtml(
                aCapPlan,
                'Aluminium Metalwork powder-coated exterior capping location plan',
                'Top-down powder-coated exterior capping map, not to scale. Front at the bottom; every exterior glaze bar cap and ridge capping extrusion is individually coded.',
                [
                    { Variant: 'ALCoat', Label: 'Powder-Coated Exterior Capping (' + (mfg.Meta.CapFinish || mfg.Meta.ExteriorFinish) + ')' }
                ],
                diagCfg.FontFamily,
                'Location Map B: Powder-Coated Exterior Capping',
                aluBubbleMeta
            );
            html += '</div>';
        }

        // TABLE 1 | Condensed Aluminium Schedule
        html += '<h4 class="VghLantern__Spec__TableGroupTitle">1. Aluminium Extrusion Cutting Schedule</h4>';
        html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__FactoryTable"><thead><tr>' +
                '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Extrusion & Profile Ref</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Finish</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Long Edge mm</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Short Edge mm</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Cut Angles</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Description</th>' +
                '</tr></thead><tbody>';

        var r, finPill, aluAngleTxt, planeTxt;
        for (i = 0; i < rows.length; i++) {
            r        =  rows[i];
            finPill  =  r.IsPowderCoated
                ? '<span class="VghLantern__Spec__Pill VghLantern__Spec__Pill--powder">' + esc(r.FinishLabel) + '</span>'
                : '<span class="VghLantern__Spec__Pill VghLantern__Spec__Pill--mill">Mill Structural</span>';
            aluAngleTxt = r.CutKind === 'compoundHip'
                ? (r.LeftCutDeg + '\u00B0 / ' + r.RightCutDeg + '\u00B0P + ' + (r.RightPlanMitreDeg || 45) + '\u00B0M')
                : (r.CutKind === 'vMitrePlanBoth'
                    ? ('45\u00B0V / 45\u00B0V')
                    : (r.LeftCutDeg + '\u00B0 / ' + r.RightCutDeg + '\u00B0'));
            html += '<tr data-vghlantern-spec-row-code="' + esc(r.Code) + '">' +
                    '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--AL">' + esc(r.Code) + '</span></td>' +
                    '<td class="VghLantern__Spec__TableCell"><strong>' + esc(r.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(r.ProfileId) + (r.SideLabel ? (' · ' + esc(r.SideLabel)) : '') + '</div></td>' +
                    '<td class="VghLantern__Spec__TableCell">' + finPill + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.Qty) + '</strong></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.LongEdgeMm) + '</strong></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(r.ShortEdgeMm) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell">' + esc(aluAngleTxt) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__DescCell">' + VghLantern__FactorySheets__DescInputHtml(lantern, lanternIndex, 'alu__' + r.RowKey, r.WeldNote) + '</td>' +
                    '</tr>';
        }
        html += '</tbody></table></div>';

        // TABLE 2 | Aluminium End Profile & Mini-Isometric Cut Diagrams
        if (Prim) {
            html += '<h4 class="VghLantern__Spec__TableGroupTitle">2. Aluminium Cut & Mitre Diagrams</h4>';
            html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__DiagramTable"><thead><tr>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__CenterCell">Profile</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Cut & Mitre Diagram</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Extrusion</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Long Edge mm</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Short Edge mm</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Mitre Plane</th>' +
                    '</tr></thead><tbody>';

            for (i = 0; i < rows.length; i++) {
                r  =  rows[i];
                var aProfDiag = Prim.VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram(r, diagCfg, diagCfg.AluminiumFillColour);
                var aProfSvg  = Prim.VghLantern__Specification__DiagramPrimitives__ToSvg(aProfDiag, r.Code + ' ' + r.PartName + ' end profile', diagCfg.FontFamily, 'VghLantern__Spec__ProfileSvg');
                var aDiag     = Prim.VghLantern__Specification__DiagramPrimitives__BuildCutBarDiagram(r, diagCfg, diagCfg.AluminiumFillColour);
                var aSvg      = Prim.VghLantern__Specification__DiagramPrimitives__ToSvg(aDiag, r.Code + ' ' + r.PartName + ' isometric fabrication diagram', diagCfg.FontFamily);
                planeTxt      = r.MitrePlane === 'plan'
                    ? 'Plan (45\u00B0 corners)'
                    : (r.MitrePlane === 'compound'
                        ? ('Compound (plumb + ' + (r.RightPlanMitreDeg || 45) + '\u00B0 hip)')
                        : (r.MitrePlane === 'planV'
                            ? 'Plan V-mitre (45\u00B0 both sides)'
                            : 'Side elevation'));
                html += '<tr>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__ProfileCell">' + aProfSvg + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__GraphicCell">' + aSvg + '</td>' +
                        '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--AL">' + esc(r.Code) + '</span></td>' +
                        '<td class="VghLantern__Spec__TableCell"><strong>' + esc(r.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(r.ProfileId + ' · ' + r.FinishLabel) + '</div></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.Qty) + '</strong></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.LongEdgeMm) + '</strong></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(r.ShortEdgeMm) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell">' + esc(planeTxt) + '</td>' +
                        '</tr>';
            }
            html += '</tbody></table></div>';
        }

        return html + '</div>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Leadwork - Lead Manufacture Sheet (Flat Unpunched)
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__RenderLeadManufacture(mfg, lantern, lanternIndex) {
        var cfg       =  VghLantern__FactorySheets__Config();
        var diagCfg   =  cfg.Diagrams || {};
        var Prim      =  window.VghLantern__Specification__DiagramPrimitives;
        var esc       =  VghLantern__FactorySheets__Escape;
        var rows      =  mfg.LeadManufacture || [];

        var totalArea =  0;
        var totalKg   =  0;
        var i;
        for (i = 0; i < rows.length; i++) {
            totalArea += Number(rows[i].FlatAreaSqM) || 0;
            totalKg   += Number(rows[i].EstWeightKg) || 0;
        }

        var html  =  '<div class="VghLantern__Spec__FactorySheet">';
        html     +=  VghLantern__FactorySheets__SheetHeader(
            'Lead Manufacture Sheet (Metal Shop - Leadwork)',
            'All flashings and hip apex cowls shown in their flat unpunched (unfolded) cutting form with bend lines and leg widths.',
            [rows.length + ' lead patterns', 'Flat Area ' + VghLantern__FactorySheets__Fixed(totalArea, 2) + ' m\u00B2', 'Est. ' + VghLantern__FactorySheets__Fixed(totalKg, 1) + ' kg']
        );

        // LOCATION MAP | Top-Down Lead Flashing & Cowl Code Map (LD01..)
        if (Prim && typeof Prim.VghLantern__Specification__DiagramPrimitives__BuildLeadLocationPlan === 'function') {
            var leadBubbleMeta  =  {};
            var li2, lr;
            for (li2 = 0; li2 < rows.length; li2++) {
                lr  =  rows[li2];
                leadBubbleMeta[lr.Code]  =  {
                    Name   : lr.PartName + (lr.SideLabel ? (' (' + lr.SideLabel + ')') : ''),
                    Detail : 'Qty ' + lr.Qty + ' · Flat ' + lr.FlatWidthMm + ' x ' + lr.FlatLengthMm + ' mm · ' + lr.LeadCode + ' (' + lr.ThicknessMm + ' mm)'
                };
            }
            var lPlan  =  Prim.VghLantern__Specification__DiagramPrimitives__BuildLeadLocationPlan(mfg, diagCfg);
            html += VghLantern__FactorySheets__LocationPlanHtml(
                lPlan,
                'Leadwork flashing and apex cowl code location plan',
                'Top-down leadwork location map, not to scale. Front at the bottom; every base cover flashing, hip flashing, ridge flashing and hip apex cowl is individually coded.',
                [
                    { Variant: 'LD5', Label: 'Solid ring: Code 5 Lead (2.24 mm) Ridge, Hips & Cowls' },
                    { Variant: 'LD4', Label: 'Dashed ring: Code 4 Lead (1.80 mm) Base Cover Flashings' }
                ],
                diagCfg.FontFamily,
                'Location Map: Lead Flashings & Hip Apex Cowls (LD)',
                leadBubbleMeta
            );
        }

        // TABLE 1 | Condensed Lead Manufacture Table
        html += '<h4 class="VghLantern__Spec__TableGroupTitle">1. Flat Sheet Lead Cutting Schedule</h4>';
        html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__FactoryTable"><thead><tr>' +
                '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Lead Element</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Gauge</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Flat Blank W x L mm</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Area m\u00B2</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Est. kg</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Description</th>' +
                '</tr></thead><tbody>';

        var r;
        for (i = 0; i < rows.length; i++) {
            r  =  rows[i];
            html += '<tr data-vghlantern-spec-row-code="' + esc(r.Code) + '">' +
                    '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--LD">' + esc(r.Code) + '</span></td>' +
                    '<td class="VghLantern__Spec__TableCell"><strong>' + esc(r.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(r.ProfileId) + (r.SideLabel ? (' · ' + esc(r.SideLabel)) : '') + '</div></td>' +
                    '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__Pill VghLantern__Spec__Pill--lead">' + esc(r.LeadCode) + '</span></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.Qty) + '</strong></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.FlatWidthMm + ' x ' + r.FlatLengthMm) + '</strong></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(VghLantern__FactorySheets__Fixed(r.FlatAreaSqM, 2)) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(VghLantern__FactorySheets__Fixed(r.EstWeightKg, 1)) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__DescCell">' + VghLantern__FactorySheets__DescInputHtml(lantern, lanternIndex, 'lead__' + r.RowKey, r.FabricationNote) + '</td>' +
                    '</tr>';
        }
        html += '</tbody></table></div>';

        // TABLE 2 | Flat Unpunched Lead Pattern Diagrams
        if (Prim) {
            html += '<h4 class="VghLantern__Spec__TableGroupTitle">2. Flat Unpunched Lead Blank & Fold Diagrams</h4>';
            html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__DiagramTable"><thead><tr>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Flat Unpunched Blank Diagram</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Element & Gauge</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Girth / Width mm</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Length mm</th>' +
                    '</tr></thead><tbody>';

            for (i = 0; i < rows.length; i++) {
                r  =  rows[i];
                var lDiag  =  Prim.VghLantern__Specification__DiagramPrimitives__BuildLeadBlankDiagram(r, diagCfg);
                var lSvg   =  Prim.VghLantern__Specification__DiagramPrimitives__ToSvg(lDiag, r.Code + ' ' + r.PartName + ' flat blank', diagCfg.FontFamily);
                html += '<tr>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__GraphicCell">' + lSvg + '</td>' +
                        '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--LD">' + esc(r.Code) + '</span></td>' +
                        '<td class="VghLantern__Spec__TableCell"><strong>' + esc(r.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(r.LeadCode + ' (' + r.ThicknessMm + ' mm)') + '</div></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.Qty) + '</strong></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.FlatWidthMm) + '</strong></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.FlatLengthMm) + '</strong></td>' +
                        '</tr>';
            }
            html += '</tbody></table></div>';
        }

        return html + '</div>';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Paint Shop, Pre-Assembly and Shipping Renderers
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Render Paint Shop Schedule (Area #.## m2 & Paint Tins)
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__RenderPaintShop(mfg, lantern, lanternIndex) {
        var cfg      =  VghLantern__FactorySheets__Config();
        var pRules   =  cfg.PaintRules || {};
        var paint    =  mfg.PaintSchedule || { Items: [], GroupsByFinish: [], PowderCoatItems: [], TotalAreaSqM: 0, EstimatedLitres: 0, EstimatedTins: 0 };
        var esc      =  VghLantern__FactorySheets__Escape;

        var html  =  '<div class="VghLantern__Spec__FactorySheet">';
        html     +=  VghLantern__FactorySheets__SheetHeader(
            'Paint Shop Schedule & Coating Quantities',
            'Decorated timber joinery surface areas (m\u00B2) and estimated paint tins required, grouped by finish colour.',
            ['Total ' + VghLantern__FactorySheets__Fixed(paint.TotalAreaSqM, 2) + ' m\u00B2', paint.EstimatedTins + ' x ' + (pRules.TinLabel || '2.5 L tin')]
        );

        if (pRules.Provisional) html += VghLantern__FactorySheets__ProvisionalBanner(pRules.ProvisionalNote);

        // Summary KPI cards
        html += '<div class="VghLantern__Spec__KpiStrip">' +
                '<div class="VghLantern__Spec__KpiCard"><span class="VghLantern__Spec__KpiLabel">Total Painted Area</span><strong class="VghLantern__Spec__KpiValue">' + esc(VghLantern__FactorySheets__Fixed(paint.TotalAreaSqM, 2)) + ' m\u00B2</strong></div>' +
                '<div class="VghLantern__Spec__KpiCard"><span class="VghLantern__Spec__KpiLabel">Est. Paint Volume *</span><strong class="VghLantern__Spec__KpiValue">' + esc(VghLantern__FactorySheets__Fixed(paint.EstimatedLitres, 2)) + ' L</strong><span class="VghLantern__Spec__KpiSub">' + esc(pRules.CoatSummary || '3 coats') + '</span></div>' +
                '<div class="VghLantern__Spec__KpiCard"><span class="VghLantern__Spec__KpiLabel">Tins Required *</span><strong class="VghLantern__Spec__KpiValue">' + esc(paint.EstimatedTins) + '</strong><span class="VghLantern__Spec__KpiSub">' + esc(pRules.TinLabel || '2.5 L tin') + ' (' + esc(pRules.CoverageSqMPerLitre || 12) + ' m\u00B2/L)</span></div>' +
                '</div>';

        // Per-Finish Tins Summary
        var i, g, item;
        if (paint.GroupsByFinish.length > 0) {
            html += '<h4 class="VghLantern__Spec__TableGroupTitle">1. Paint Order Summary by Colour</h4>';
            html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table"><thead><tr>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Joinery Paint Finish</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Painted Lines</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Paint Area m\u00B2</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Est. Litres *</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Tins Required *</th>' +
                    '</tr></thead><tbody>';
            for (i = 0; i < paint.GroupsByFinish.length; i++) {
                g  =  paint.GroupsByFinish[i];
                html += '<tr>' +
                        '<td class="VghLantern__Spec__TableCell"><strong>' + esc(g.Finish) + '</strong></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(g.ItemCount) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(VghLantern__FactorySheets__Fixed(g.AreaSqM, 2)) + ' m\u00B2</strong></td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(VghLantern__FactorySheets__Fixed(g.EstimatedLitres, 2)) + ' L</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(g.EstimatedTins) + ' x ' + esc(g.TinLabel) + '</strong></td>' +
                        '</tr>';
            }
            html += '</tbody></table></div>';
        }

        // Painted Joinery Element Breakdown
        html += '<h4 class="VghLantern__Spec__TableGroupTitle">2. Painted Joinery Elements (Visible Faces)</h4>';
        html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__FactoryTable"><thead><tr>' +
                '<th class="VghLantern__Spec__TableHeadCell">Part Code</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Element</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Finish</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Total Run m</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Paint Area m\u00B2</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Description</th>' +
                '</tr></thead><tbody>';

        for (i = 0; i < paint.Items.length; i++) {
            item  =  paint.Items[i];
            var clsPrefix  =  item.SourceCode.slice(0, 2);
            html += '<tr>' +
                    '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--' + esc(clsPrefix) + '">' + esc(item.SourceCode) + '</span></td>' +
                    '<td class="VghLantern__Spec__TableCell"><strong>' + esc(item.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(item.Species) + (item.ProfileId ? (' · ' + esc(item.ProfileId)) : '') + '</div></td>' +
                    '<td class="VghLantern__Spec__TableCell">' + esc(item.Finish) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(item.Qty) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(VghLantern__FactorySheets__Fixed(item.RunMetres, 2)) + ' m</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(VghLantern__FactorySheets__Fixed(item.AreaSqM, 2)) + ' m\u00B2</strong></td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__DescCell">' + VghLantern__FactorySheets__DescInputHtml(lantern, lanternIndex, item.RowKey, '') + '</td>' +
                    '</tr>';
        }
        html += '<tr class="VghLantern__Spec__TableTotalsRow">' +
                '<td class="VghLantern__Spec__TableCell" colspan="5">Total Joinery Paint Area</td>' +
                '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(VghLantern__FactorySheets__Fixed(paint.TotalAreaSqM, 2)) + ' m\u00B2</td>' +
                '<td class="VghLantern__Spec__TableCell">' + esc(paint.EstimatedTins + ' x ' + (pRules.TinLabel || '2.5 L tin') + ' (Provisional)') + '</td>' +
                '</tr>';
        html += '</tbody></table></div>';

        // Separate reference list for Outsourced Powder-Coated Aluminium
        if (paint.PowderCoatItems.length > 0) {
            html += '<h4 class="VghLantern__Spec__TableGroupTitle">3. Powder-Coated Exterior Aluminium (Reference Only - Excluded from Tin Count)</h4>';
            html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table"><thead><tr>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Extrusion</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell">Powder Coat Finish</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Total Run m</th>' +
                    '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Surface m\u00B2</th>' +
                    '</tr></thead><tbody>';
            for (i = 0; i < paint.PowderCoatItems.length; i++) {
                item  =  paint.PowderCoatItems[i];
                html += '<tr>' +
                        '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--AL">' + esc(item.SourceCode) + '</span></td>' +
                        '<td class="VghLantern__Spec__TableCell"><strong>' + esc(item.PartName) + '</strong> · ' + esc(item.ProfileId) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell">' + esc(item.Finish) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(item.Qty) + '</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(VghLantern__FactorySheets__Fixed(item.RunMetres, 2)) + ' m</td>' +
                        '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right">' + esc(VghLantern__FactorySheets__Fixed(item.AreaSqM, 2)) + ' m\u00B2</td>' +
                        '</tr>';
            }
            html += '</tbody></table></div>';
        }

        return html + '</div>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Pre-Assembly Hardware & Workshop Kit
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__RenderPreAssembly(mfg, lantern, lanternIndex) {
        var cfg      =  VghLantern__FactorySheets__Config();
        var fRules   =  cfg.PreAssemblyFixings || {};
        var rows     =  mfg.PreAssembly || [];
        var esc      =  VghLantern__FactorySheets__Escape;

        var html  =  '<div class="VghLantern__Spec__FactorySheet">';
        html     +=  VghLantern__FactorySheets__SheetHeader(
            'Pre-Assembly Hardware, Components & Workshop Kit',
            'Discrete assemblies, cast end caps, finials, roof vents, controls and trial-assembly fixings issued prior to shipping.',
            [rows.length + ' kit lines']
        );

        if (fRules.Provisional) html += VghLantern__FactorySheets__ProvisionalBanner(fRules.ProvisionalNote);

        html += '<div class="VghLantern__Spec__TableScroll"><table class="VghLantern__Spec__Table VghLantern__Spec__FactoryTable"><thead><tr>' +
                '<th class="VghLantern__Spec__TableHeadCell">Code</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Category</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Hardware / Assembly Item</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Ref</th>' +
                '<th class="VghLantern__Spec__TableHeadCell VghLantern__Spec__TableCell--right">Qty</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Finish / Spec</th>' +
                '<th class="VghLantern__Spec__TableHeadCell">Description</th>' +
                '</tr></thead><tbody>';

        var i, r;
        for (i = 0; i < rows.length; i++) {
            r  =  rows[i];
            html += '<tr>' +
                    '<td class="VghLantern__Spec__TableCell"><span class="VghLantern__Spec__CodeBadge VghLantern__Spec__CodeBadge--HW">' + esc(r.Code) + '</span></td>' +
                    '<td class="VghLantern__Spec__TableCell">' + esc(r.Category) + (r.IsProvisional ? ' <span class="VghLantern__Spec__ProvisionalMini">*</span>' : '') + '</td>' +
                    '<td class="VghLantern__Spec__TableCell"><strong>' + esc(r.PartName) + '</strong><div class="VghLantern__Spec__CellSub">' + esc(r.DetailSpec) + '</div></td>' +
                    '<td class="VghLantern__Spec__TableCell">' + esc(r.AssetId || '-') + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__TableCell--right"><strong>' + esc(r.Qty) + '</strong> ' + esc(r.Unit) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell">' + esc(r.FinishNote) + '</td>' +
                    '<td class="VghLantern__Spec__TableCell VghLantern__Spec__DescCell">' + VghLantern__FactorySheets__DescInputHtml(lantern, lanternIndex, r.RowKey, '') + '</td>' +
                    '</tr>';
        }
        html += '</tbody></table></div></div>';
        return html;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Shipping (Future Expansion Area)
    // ------------------------------------------------------------
    function VghLantern__FactorySheets__RenderShipping(mfg) {
        var cfg      =  VghLantern__FactorySheets__Config();
        var sRules   =  cfg.ShippingRules || {};
        var ship     =  mfg.ShippingPreview || {};
        var esc      =  VghLantern__FactorySheets__Escape;

        var html  =  '<div class="VghLantern__Spec__FactorySheet">';
        html     +=  VghLantern__FactorySheets__SheetHeader(
            'Shipping & Dispatch (Future Expansion)',
            'Indicative geometric weight and panel breakdown preview. Crate sizing and protective wrapping calculators will be added here.',
            ['Future Expansion', 'Est. ' + VghLantern__FactorySheets__Fixed(ship.TotalEstWeightKg, 1) + ' kg total']
        );

        if (sRules.Provisional) html += VghLantern__FactorySheets__ProvisionalBanner(sRules.ProvisionalNote);

        html += '<div class="VghLantern__Spec__KpiStrip">' +
                '<div class="VghLantern__Spec__KpiCard"><span class="VghLantern__Spec__KpiLabel">Est. Total Weight *</span><strong class="VghLantern__Spec__KpiValue">' + esc(VghLantern__FactorySheets__Fixed(ship.TotalEstWeightKg, 1)) + ' kg</strong><span class="VghLantern__Spec__KpiSub">All materials combined</span></div>' +
                '<div class="VghLantern__Spec__KpiCard"><span class="VghLantern__Spec__KpiLabel">Glazing (Stillage) *</span><strong class="VghLantern__Spec__KpiValue">' + esc(VghLantern__FactorySheets__Fixed(ship.GlassWeightKg, 1)) + ' kg</strong><span class="VghLantern__Spec__KpiSub">' + esc(ship.GlazingUnitCount || 0) + ' units (' + esc(ship.GlazingPaneCount || 0) + ' glass panes)</span></div>' +
                '<div class="VghLantern__Spec__KpiCard"><span class="VghLantern__Spec__KpiLabel">Timber & Sheet *</span><strong class="VghLantern__Spec__KpiValue">' + esc(VghLantern__FactorySheets__Fixed(ship.TimberWeightKg, 1)) + ' kg</strong><span class="VghLantern__Spec__KpiSub">' + esc(ship.TimberPieceCount || 0) + ' timber pieces</span></div>' +
                '<div class="VghLantern__Spec__KpiCard"><span class="VghLantern__Spec__KpiLabel">Aluminium & Lead *</span><strong class="VghLantern__Spec__KpiValue">' + esc(VghLantern__FactorySheets__Fixed((Number(ship.AluminiumWeightKg) || 0) + (Number(ship.LeadWeightKg) || 0), 1)) + ' kg</strong><span class="VghLantern__Spec__KpiSub">' + esc(ship.AluminiumPieceCount || 0) + ' ali + ' + esc(ship.LeadPieceCount || 0) + ' lead items</span></div>' +
                '</div>';

        html += '<div class="VghLantern__Spec__FutureGrid">' +
                '<div class="VghLantern__Spec__FutureCard"><h4>Panel Breakdown & Stillage Allocation</h4><p>Planned: automatic grouping of sealed roof glazing units and fragile frames onto Vale delivery stillages with handling weight warnings.</p></div>' +
                '<div class="VghLantern__Spec__FutureCard"><h4>Protective Wrapping & Crate Estimator</h4><p>Planned: bubble wrap, corner guard, foam edge strip and timber export crate sizing derived directly from maximum beam lengths and glass footprints.</p></div>' +
                '</div></div>';

        return html;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Department Dispatch
// -----------------------------------------------------------------------------

    // FUNCTION | Render One Factory Department / Sub-Department for a Lantern
    // ------------------------------------------------------------
    function VghLantern__Specification__FactorySheets__RenderDepartment(departmentKey, subDepartmentKey, lantern, lanternIndex) {
        var mfg  =  VghLantern__Specification__FactorySheets__ForLantern(lantern);
        if (!mfg) {
            return '<p class="VghLantern__Spec__TableEmpty">Could not derive manufacturing schedules for this lantern.</p>';
        }

        if (departmentKey === 'timberShop') {
            if (subDepartmentKey === 'woodMachineShop') {
                return VghLantern__FactorySheets__RenderWoodMachineShop(mfg, lantern, lanternIndex);
            }
            return VghLantern__FactorySheets__RenderRoughSawnTimber(mfg, lantern, lanternIndex);
        }

        if (departmentKey === 'metalShop') {
            if (subDepartmentKey === 'leadwork') {
                return VghLantern__FactorySheets__RenderLeadManufacture(mfg, lantern, lanternIndex);
            }
            return VghLantern__FactorySheets__RenderAluminiumFabrication(mfg, lantern, lanternIndex);
        }

        if (departmentKey === 'paintShop')   return VghLantern__FactorySheets__RenderPaintShop(mfg, lantern, lanternIndex);
        if (departmentKey === 'preAssembly') return VghLantern__FactorySheets__RenderPreAssembly(mfg, lantern, lanternIndex);
        if (departmentKey === 'shipping')    return VghLantern__FactorySheets__RenderShipping(mfg);

        return '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__Specification__FactorySheets__ForLantern       : VghLantern__Specification__FactorySheets__ForLantern,
        VghLantern__Specification__FactorySheets__BuildCount       : VghLantern__Specification__FactorySheets__BuildCount,
        VghLantern__Specification__FactorySheets__RenderDepartment : VghLantern__Specification__FactorySheets__RenderDepartment
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Specification__FactorySheets  =  VghLantern__Specification__FactorySheets;
