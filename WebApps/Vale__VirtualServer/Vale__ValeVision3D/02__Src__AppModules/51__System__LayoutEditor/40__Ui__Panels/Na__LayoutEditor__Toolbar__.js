// =============================================================================
// VALEVISION3D - LAYOUT EDITOR - TOOLBAR
// =============================================================================
//
// FILE       : Na__LayoutEditor__Toolbar__.js
// NAMESPACE  : Na__LeToolbar
// MODULE     : Layout Editor - Toolbar
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The strip above the stage: tools, raster, save, Download PDF and Share
// CREATED    : 09-Sep-2026
//
// DESCRIPTION:
// - Tool buttons (Select, Text, Dimension) and Save exist only when the
//   session can edit; the Raster list, Download PDF and Share are for
//   everyone, so a web viewer can read a sheet, take the PDF away and send a
//   colleague the link.
// - Undo, Redo, Zoom to Fit and the zoom readout have no buttons here: they
//   are keys (Ctrl+Z, Ctrl+Y, and the key map's zoom bindings), and Zoom to
//   fit is on the right-click menu as well.
//
// INTEGRATION:
// - Mounted by the mode controller into the centre column.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Authored in   : ValeVision3D first (v2.21.0, 09-Sep-2026, after the sheet toolbar of
//                   Lantern Designer's 30__System__DrawingEditorMode). TrueVision3D took it
//                   whole on 10-Sep-2026 for its re-alignment and has led it since; this file
//                   has taken TrueVision's changes as hunks, one log entry each.
// - Twin          : TrueVision3D 02__Src__AppModules/51__System__LayoutEditor/40__Ui__Panels/Na__LayoutEditor__Toolbar__.js
// - Source version: hunks up to TrueVision's Toolbar 1.12.0 (TrueVision3D v2.70.0, 19-Sep-2026),
//                   then its 1.17.0 (the Notes toggle; 21-Sep-2026, named in no TrueVision3D
//                   release entry), 1.19.0 (Undo, Redo, Fit and the zoom readout; TrueVision3D
//                   v2.124.0, 21-Sep-2026), and 1.13.0, 1.15.0, 1.16.0 and 1.22.0 (Draft, Ortho,
//                   Grid and Grid Snap, Axes; TrueVision3D v2.107.0, v2.113.0, v2.114.0 and
//                   v2.131.0, 21-Sep-2026); TrueVision's file is 1.24.0 (read at b2aa9151)
// - Ported on     : hunk by hunk, 13-Sep-2026 to 19-Sep-2026, then 02-Oct-2026 for
//                   ValeVision3D v2.71.2, then 04-Nov-2026 for v2.83.4 (see the log below)
// - Parity        : adapted
// - Divergences   :
//   - Snap is a plain toggle over 28__System__ObjectSnap's controller
//     (Na__LayoutEditor__ObjectSnap__.js) with this app's words. TrueVision's is a split
//     button whose arrow opens Na__LayoutEditor__ObjectSnap__Menu__, worded by the
//     controller's Label (its 1.20.0); the menu is on disk with nothing opening it.
//   - The Select and Move hover texts keep this app's words, in the code and in the
//     config: TrueVision's describe its automatic Move (TrueVision3D v2.78.0), which
//     this app holds back (DR-40 item 7; Adam, 04-Nov-2026: keep it held).
//   - Not here: Floor Area, Image, Circle, Arc, the vector quality list, and the
//     Save Sheets note for a specification held back by its lockstep (the rest of
//     TrueVision's 1.13.0 to 1.24.0). The parity programme that was to take TrueVision's
//     file whole (W5-01) was retired on 04-Nov-2026: any of these comes by hunk, if asked.
//   - Share sits where TrueVision's does, after Download PDF, but it is this app's own
//     (66__Feature__DocumentSharing, v2.99.9): a staff link that needs a Vale sign-in,
//     where TrueVision's hands out a public read-only link through its resolver.
//   - Banner reads ValeVision3D.
// - Back-port     : none - TrueVision has the file and leads it.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 27-Nov-2026 - Version 1.9.9 (whole-panel folds, v2.99.13)
// - LEFT PANEL AND RIGHT PANEL ARE THE STRIP'S TWO ENDS: the first button
//   folds the left column away and the last the right one, each beside the
//   column it folds, so the drawing can have the whole width (both away for
//   a review or a mark-up). Lit while its column is on show, whoever folded
//   it (Na__LePanels__COLUMN_EVENT); its icon is the set's PanelLeft or
//   PanelRight and its tip the PanelLeftToggleTitle or PanelRightToggleTitle
//   label. For everyone who has the columns, as Download PDF is. Adam,
//   27-Nov-2026: "Add the ability to be able to fold the enire left or right
//   menus out so users can if make the drawing workspace the full size if
//   required as only 1 menu is used sometimes or during revierw and markup
//   sessions none may be used sometimes."
//
// 26-Nov-2026 - Version 1.9.8 (Share, v2.99.9)
// - SHARE IS ON THE STRIP, after Download PDF, the last of the right-hand
//   group as on TrueVision's strip. Adam, 26-Nov-2026: "add a share button
//   here ... generates a sharable link for sending internally to Vale
//   Colleagues for the current drawing open". It opens the Share box
//   (66__Feature__DocumentSharing) with the staff link to the drawing on
//   screen, already copied. For everyone who sees the sheet, as Download PDF
//   is, and off while no sheet is open. Its icon is the set's Share and its
//   tip the ShareDrawingTitle label.
//
// 26-Nov-2026 - Version 1.9.7 (icons and hover tips, v2.99.7)
// - EVERY BUTTON ON THE STRIP IS AN ICON. Adam, 26-Nov-2026: "removing text
//   based tooling replacing with svg icons and hover over tooltips ... Aim
//   reduce overwheling cluttler of Layout Editor". Each button shows its
//   icon (Na__LayoutEditor__ToolIcons__.js, the house line set, IdeaSpace's
//   where it had one) and, when the pointer rests on it, one small tip: its
//   name, its key and its instructions (Na__LayoutEditor__ToolTip__.js,
//   IdeaSpace's look and rests). The browser's own title tooltip is gone
//   from them, so none shows two; aria-label keeps the old word, so anything
//   that finds a button by its name still does.
// - The words still come from the same config labels, re-read on every sync
//   for a config that lands late; the sync now rewrites the tip and the
//   aria-label rather than the button's text.
// - Raster's word is its icon, its list unchanged. Rules part the strip into
//   TrueVision's groups, the same in both apps: [Select, Move] | [Text,
//   Leader, Dimension] | [Draw, Rectangle] | [Eyedropper] | the drafting
//   toggles. Raster, Save Sheets and Download PDF sit at the right-hand end.
//   Save keeps its unsaved colour; its tip names Ctrl+S.
// - Every data-na-toolbar and data-na-tool hook, class and key is unchanged.
//
// 04-Nov-2026 - Version 1.9.6 (the five drafting toggles, v2.83.4)
// - DRAFT, GRID, GRID SNAP, ORTHO AND AXES ARE ON THE STRIP, after Snap, in
//   TrueVision's order and in its code: the hunks of its 1.13.0, 1.15.0, 1.16.0
//   and 1.22.0, read at b2aa9151. Each button is the same call as its key (K,
//   F6, F7, F8, F9) and is lit while on, whoever switched it. The words come
//   from each feature's own config and are re-read on every sync, because a
//   config can land after the toolbar is built. Sessions that can edit only,
//   like the tool buttons. Adam, 04-Nov-2026: "Add the five toggles".
// - Nothing new loads: the sheet tools' keyboard imports all four controllers.
//
// 02-Oct-2026 - Version 1.9.5 (object snap's own folder, v2.71.4)
// - THE SNAP BUTTON SWITCHES THROUGH 28__System__ObjectSnap. CHANGED_EVENT,
//   IsEnabled and Toggle come from its controller,
//   Na__LayoutEditor__ObjectSnap__.js, so a click echoes "<Osnap on>" /
//   "<Osnap off>" as F3 does, and the button follows the same event and
//   the same remembered switch. One import line. The arrow and the snap
//   options menu are TrueVision's 1.20.0 and come with W5-01.
//
// 02-Oct-2026 - Version 1.9.4 (the strip slimmed as TrueVision's, v2.71.2)
// - THE NOTES TOGGLE IS GONE, as in TrueVision's 1.17.0: Show notes margin in
//   the Margin Notes panel is the one switch for a sheet's notes margin, so
//   the strip no longer spends a button on a setting that already had a
//   home. Its sync went with it, and the SheetModel UpdateMarginNotes and
//   SheetRecords MarginNotes imports; the config lost the button's two
//   labels, and its Margin Notes description is TrueVision's.
// - UNDO, REDO, FIT AND THE 100% BUTTON ARE GONE, as in TrueVision's 1.19.0
//   (TrueVision3D v2.124.0), with the two separators that fenced them: the
//   tools close with one separator and Raster with another, so neither
//   strip shows two side by side. The keys stay - Ctrl+Z, Ctrl+Y and
//   Ctrl+Shift+Z, and the key map's Nav__ZoomFit and Nav__ZoomActualSize -
//   and Zoom to fit, Undo and Redo stay on the right-click menu. Nothing
//   left reads the undo depth or the zoom, so the toolbar no longer listens
//   for Na__LeHist__CHANGED_EVENT or Na__LeSurface__ZOOM_EVENT and the
//   History, Navigation and SheetSurface imports are gone; an undo still
//   re-syncs it through the model change it announces
//   (Na__LeModel__AnnounceRestore). PURPOSE and DESCRIPTION are TrueVision's.
// - TrueVision's 1.14.0 (a zoom step updating the readout alone) leaves
//   nothing to take: its 1.19.0 removed the readout.
// - The Select and Move hover texts stay this app's (PORT NOTE).
//
// 01-Oct-2026 - Version 1.9.3 (records hygiene, v2.71.1)
// - Comments only. The PORT NOTE says where this file came from and what
//   TrueVision's has that it lacks, in the house fields; it had read
//   "Parity : new" since 09-Sep.
// - Two entries below carried numbers already used further down: 17-Sep's
//   1.8.0 (the Move button) is now 1.9.1 and 19-Sep's 1.9.0 (the tab's name) is
//   now 1.9.2, so the log reads newest first with no number twice. The parity
//   ledger and the devlog of those days name them by their old numbers.
//
// 19-Sep-2026 - Version 1.9.2 (written as 1.9.0; renumbered 01-Oct-2026)
// - The sheet's name on the toolbar is what its tab reads
//   (Na__LeModel__GetTabLabel, "D03 - Elevations"). Ported from TrueVision3D
//   v2.70.0.
//
// 17-Sep-2026 - Version 1.9.1 (written as 1.8.0; renumbered 01-Oct-2026)
// - The Move button (M), beside Select, and a tooltip on Select that says a
//   drag no longer moves anything.
// - The state hint: which container is open and how to leave it. It is
//   invisible otherwise, and a faded sheet reads as a broken editor.
//
// 14-Sep-2026 - Version 1.9.0
// - Leader tool button (E), after Text; its tooltip comes from ToolLeaderTitle.
// - Ported from TrueVision3D v2.35.0.
//
// 13-Sep-2026 - Version 1.8.0
// - The Dimension button's tooltip comes from the ToolDimensionTitle label and
//   says that Shift makes the dimension horizontal or vertical.
// - Ported from TrueVision3D v2.31.0.
//
// 13-Sep-2026 - Version 1.7.0
// - Shift+click on the Eyedropper button arms the palette, as Shift+B does.
// - Ported from TrueVision3D v2.30.0.
//
// 13-Sep-2026 - Version 1.6.0
// - Rectangle tool button (R), beside Draw, ported from TrueVision.
//
// 13-Sep-2026 - Version 1.5.0
// - Eyedropper button and its hint line, ported from TrueVision. The button arms
//   the dropper exactly as the B key does, loaded from the selection if any.
//
// 10-Sep-2026 - Version 1.4.0
// - Raster select: the working resolution of the viewport pictures (Low, Medium, High).
//
// 10-Sep-2026 - Version 1.3.0
// - Draw tool button; the dimension tool is three clicks.
//
// 10-Sep-2026 - Version 1.2.0
// - Undo and Redo buttons, enabled by the history depth.
//
// 10-Sep-2026 - Version 1.1.0
// - Snap toggle button.
//
// 09-Sep-2026 - Version 1.0.0
// - Initial implementation for port Phase 5.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Config, Model, Tools, PDF
    // ------------------------------------------------------------
    import { Na__LeCfg__GetLabel, Na__LeCfg__FormatLabel } from '../03__Core__Config/Na__LayoutEditor__ConfigState__.js';
    import { Na__LeModel__CHANGED_EVENT, Na__LeModel__GetActiveSheet, Na__LeModel__GetTabLabel, Na__LeModel__IsDirty, Na__LeModel__Save } from '../07__Core__SheetData/Na__LayoutEditor__SheetModel__.js';
    import { Na__LeSpec__CHANGED_EVENT, Na__LeSpec__IsDirty, Na__LeSpec__GetState, Na__LeSpec__Sync } from '../50__Feature__Specification/Na__LayoutEditor__SpecData__.js';
    import {
        Na__LeTools__TOOL_SELECT,
        Na__LeTools__TOOL_MOVE,
        Na__LeTools__TOOL_TEXT,
        Na__LeTools__TOOL_DIMENSION,
        Na__LeTools__TOOL_DRAW,
        Na__LeTools__TOOL_RECT,
        Na__LeTools__TOOL_EYEDROP,
        Na__LeTools__TOOL_LEADER,
        Na__LeTools__CHANGED_EVENT,
        Na__LeTools__SetTool,
        Na__LeTools__GetTool,
        Na__LeTools__ArmEyedropper,
        Na__LeTools__ArmPalette
    } from '../30__System__SheetTools/Na__LayoutEditor__SheetTools__.js';
    import { Na__LeDrop__CHANGED_EVENT, Na__LeDrop__GetHint } from '../30__System__SheetTools/Na__LayoutEditor__Eyedropper__.js';
    import { Na__LeScope__CHANGED_EVENT, Na__LeScope__Get, Na__LeScope__GetVectorId, Na__LeScope__GetDimensionId } from '../30__System__SheetTools/Na__LayoutEditor__EditScope__.js';
    import { Na__LeOsnap__CHANGED_EVENT, Na__LeOsnap__IsEnabled, Na__LeOsnap__Toggle } from '../28__System__ObjectSnap/Na__LayoutEditor__ObjectSnap__.js';
    import { Na__LeOrtho__CHANGED_EVENT, Na__LeOrtho__IsOn, Na__LeOrtho__Toggle, Na__LeOrtho__Label } from '../32__System__OrthoMode/Na__LayoutEditor__OrthoMode__.js';
    import { Na__LeDraft__CHANGED_EVENT, Na__LeDraft__IsOn, Na__LeDraft__Toggle, Na__LeDraft__Label } from '../26__System__DraftMode/Na__LayoutEditor__DraftMode__.js';
    import { Na__LeGrid__CHANGED_EVENT, Na__LeGrid__IsShowing, Na__LeGrid__IsSnapping, Na__LeGrid__ToggleShow, Na__LeGrid__ToggleSnap, Na__LeGrid__Label } from '../27__System__DrawingGrid/Na__LayoutEditor__DrawingGrid__.js';
    import { Na__LeAxes__CHANGED_EVENT, Na__LeAxes__IsOn, Na__LeAxes__Toggle, Na__LeAxes__Label } from '../33__System__DrawingAxes/Na__LayoutEditor__DrawingAxes__.js';
    import { Na__LePdf__ExportSheet } from '../60__Feature__PdfExport/Na__LayoutEditor__PdfExporter__.js';
    import { Na__LeRaster__LEVELS, Na__LeRaster__CHANGED_EVENT, Na__LeRaster__Get, Na__LeRaster__Set } from '../20__System__Viewports/Na__LayoutEditor__RasterQuality__.js';
    import { Na__LeIcon__Put } from './Na__LayoutEditor__ToolIcons__.js';
    import { Na__LeTip__Attach, Na__LeTip__Set, Na__LeTip__FromTitle } from './Na__LayoutEditor__ToolTip__.js';
    import { Na__LeShareUi__Open } from '../66__Feature__DocumentSharing/Na__LayoutEditor__Share__Button__.js';   // <-- Share, after Download PDF: the staff link to the drawing on screen
    import { Na__LePanels__COLUMN_EVENT, Na__LePanels__IsColumnFolded, Na__LePanels__ToggleColumn } from './Na__LayoutEditor__PanelHost__.js';   // <-- The two end toggles: a whole column folded away
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Root and Handlers
    // ------------------------------------------------------------
    let Na__LeToolbar__Root      = null;
    let Na__LeToolbar__Editable  = false;
    let Na__LeToolbar__ShowToast = null;
    let Na__LeToolbar__Listeners = null;
    let Na__LeToolbar__Busy      = false;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Toolbar Button: Its Icon, and Its Words in the Tip
    // ------------------------------------------------------------
    // text : the old word, now the aria-label and the tip's name (and, until
    // the icon's file exists, the letters shown in its place). title : the
    // config's instructions, split into key and help by the tip. icon : the
    // icon's name (Na__LayoutEditor__ToolIcons__.js). key : a key the title
    // does not name (Save's Ctrl+S).
    // ------------------------------------------------------------
    function Na__LeToolbar__Button(text, name, title, onClick, icon, key) {
        const button = document.createElement('button');
        button.type      = 'button';
        button.className = 'na-le-toolbar__btn';
        button.setAttribute('data-na-toolbar', name);
        button.addEventListener('click', onClick);
        if (icon) Na__LeIcon__Put(button, icon, text);
        else button.textContent = text;
        Na__LeToolbar__Words(button, text, title || text, key);
        return button;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write a Button's Name and Instructions Into Its Tip
    // ------------------------------------------------------------
    // Called on every sync (a config can land after the toolbar is built), so
    // it writes only when the words changed. The source title is kept on the
    // button, because the browser's title attribute is gone from it.
    // ------------------------------------------------------------
    function Na__LeToolbar__Words(button, text, title, key) {
        const source = text + '\n' + (title || '') + '\n' + (key || '');
        if (button.getAttribute('data-na-tip-source') === source) return;
        button.setAttribute('data-na-tip-source', source);
        button.setAttribute('data-na-tip-title', title || '');
        button.setAttribute('aria-label', text);
        Na__LeTip__Set(button, Na__LeTip__FromTitle(text, title, key));
    }
    function Na__LeToolbar__TitleOf(button) {
        return button.getAttribute('data-na-tip-title') || '';
    }
    function Na__LeToolbar__Gap() {
        const gap = document.createElement('span');
        gap.className = 'na-le-toolbar__gap';
        return gap;
    }
    function Na__LeToolbar__Spacer() {
        const spacer = document.createElement('span');
        spacer.className = 'na-le-toolbar__spacer';                             // <-- Takes the free width, so Raster, Save and PDF sit at the right-hand end
        return spacer;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Reflect Tool, Sheet Name and Dirty State
    // ------------------------------------------------------------
    function Na__LeToolbar__Sync() {
        if (!Na__LeToolbar__Root) return;
        const tool = Na__LeTools__GetTool();
        Na__LeToolbar__Root.querySelectorAll('[data-na-tool]').forEach((button) => {
            const active = button.getAttribute('data-na-tool') === tool;
            button.classList.toggle('na-le-toolbar__btn--active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        const snap = Na__LeToolbar__Root.querySelector('[data-na-toolbar="snap"]');
        if (snap) { snap.classList.toggle('na-le-toolbar__btn--active', Na__LeOsnap__IsEnabled()); snap.setAttribute('aria-pressed', String(Na__LeOsnap__IsEnabled())); }
        const ortho = Na__LeToolbar__Root.querySelector('[data-na-toolbar="ortho"]');
        if (ortho) {
            ortho.classList.toggle('na-le-toolbar__btn--active', Na__LeOrtho__IsOn());
            ortho.setAttribute('aria-pressed', String(Na__LeOrtho__IsOn()));
            // Re-read for the same reason as Draft's words below: the ortho
            // config can land after the toolbar is built. Written only when
            // they differ, because this sync runs often.
            const orthoText  = Na__LeOrtho__Label('Toggle', 'Ortho');
            const orthoTitle = Na__LeOrtho__Label('ToggleTitle', 'Ortho Mode (F8): restricts the cursor to horizontal and vertical from the last point. Hold Shift to draw one at an angle.');
            Na__LeToolbar__Words(ortho, orthoText, orthoTitle);
        }
        const draft = Na__LeToolbar__Root.querySelector('[data-na-toolbar="draft"]');
        if (draft) {
            draft.classList.toggle('na-le-toolbar__btn--active', Na__LeDraft__IsOn());
            draft.setAttribute('aria-pressed', String(Na__LeDraft__IsOn()));
            // THE WORDS ARE RE-READ because the draft config may land after the
            // toolbar is built - and written only when they differ, because this
            // sync runs often.
            const text  = Na__LeDraft__Label('Toggle', 'Draft');
            const title = Na__LeDraft__Label('ToggleTitle', 'Draft mode (K): only the vector linework, every line a hairline, no fills and no raster pictures.');
            Na__LeToolbar__Words(draft, text, title);
        }
        // GRID AND GRID SNAP | Lit while on; the words re-read, because the grid
        // config can land after the toolbar is built, and written only when
        // they differ.
        [ [ 'grid', Na__LeGrid__IsShowing(), 'ToolbarGrid', 'Grid', 'ToolbarGridTitle' ],
          [ 'grid-snap', Na__LeGrid__IsSnapping(), 'ToolbarSnap', 'Grid Snap', 'ToolbarSnapTitle' ] ].forEach((entry) => {
            const button = Na__LeToolbar__Root.querySelector('[data-na-toolbar="' + entry[0] + '"]');
            if (!button) return;
            button.classList.toggle('na-le-toolbar__btn--active', entry[1]);
            button.setAttribute('aria-pressed', String(entry[1]));
            const words = Na__LeGrid__Label(entry[2], entry[3]);
            const title = Na__LeGrid__Label(entry[4], Na__LeToolbar__TitleOf(button));
            Na__LeToolbar__Words(button, words, title);
        });
        // DRAWING AXES OVERLAY | Lit while on; the words re-read, because the
        // axes config can land after the toolbar is built, and written only
        // when they differ.
        const axes = Na__LeToolbar__Root.querySelector('[data-na-toolbar="axes"]');
        if (axes) {
            axes.classList.toggle('na-le-toolbar__btn--active', Na__LeAxes__IsOn());
            axes.setAttribute('aria-pressed', String(Na__LeAxes__IsOn()));
            const axesText  = Na__LeAxes__Label('Toggle', 'Axes');
            const axesTitle = Na__LeAxes__Label('ToggleTitle', Na__LeToolbar__TitleOf(axes));
            Na__LeToolbar__Words(axes, axesText, axesTitle);
        }
        const raster = Na__LeToolbar__Root.querySelector('[data-na-toolbar="raster"]');
        if (raster && raster.value !== Na__LeRaster__Get()) raster.value = Na__LeRaster__Get();
        const hint = Na__LeToolbar__Root.querySelector('[data-na-toolbar="dropper-hint"]');
        if (hint) {
            const armed = tool === Na__LeTools__TOOL_EYEDROP;
            hint.hidden = !armed;
            if (armed) { hint.textContent = Na__LeDrop__GetHint(); hint.title = hint.textContent; }
        }
        // WHICH CONTAINER IS OPEN, IN WORDS. It is invisible otherwise, and
        // "the sheet has faded and only this one thing answers a press" reads as
        // the editor being broken unless something says so.
        // ------------------------------------
        const scope = Na__LeToolbar__Root.querySelector('[data-na-toolbar="scope-hint"]');
        if (scope) {
            const open  = Na__LeScope__Get();
            const where = Na__LeScope__GetVectorId() ? Na__LeCfg__GetLabel('ScopeVector', 'Editing vector')
                        : (Na__LeScope__GetDimensionId() ? Na__LeCfg__GetLabel('ScopeDimension', 'Editing dimension')
                        : Na__LeCfg__GetLabel('ScopeGroup', 'Inside group'));
            const text  = open ? Na__LeCfg__FormatLabel('ScopeHint', '{where} - click outside to close, Esc to stop', { where : where }) : '';
            scope.hidden      = !text;
            scope.textContent = text;
            scope.title       = text;
            scope.classList.toggle('na-le-toolbar__hint--scope', !!open);
        }
        const sheet = Na__LeModel__GetActiveSheet();
        const name  = Na__LeToolbar__Root.querySelector('.na-le-toolbar__name');
        if (name) name.textContent = sheet ? Na__LeModel__GetTabLabel(sheet) : '';   // <-- What the tab reads: the short code, then the short name
        const save = Na__LeToolbar__Root.querySelector('[data-na-toolbar="save"]');
        if (save) { save.classList.toggle('na-le-toolbar__btn--attention', Na__LeModel__IsDirty() || Na__LeSpec__IsDirty()); save.disabled = Na__LeToolbar__Busy; }
        const pdf = Na__LeToolbar__Root.querySelector('[data-na-toolbar="pdf"]');
        if (pdf) pdf.disabled = Na__LeToolbar__Busy || !sheet;
        const share = Na__LeToolbar__Root.querySelector('[data-na-toolbar="share"]');
        if (share) share.disabled = !sheet;                                     // <-- A PDF being written does not stop a link being copied
        // THE TWO END TOGGLES | Lit while their column is on show, whoever
        // folded it; the words re-read, as the other toggles' are.
        // ------------------------------------
        [ [ 'panel-left',  'left',  'PanelLeftToggle',  'Left Panel',  'PanelLeftToggleTitle',  'Show or hide the left panel: Document Preferences and the Specification. Hidden, the drawing has its width.' ],
          [ 'panel-right', 'right', 'PanelRightToggle', 'Right Panel', 'PanelRightToggleTitle', 'Show or hide the right panel: the Properties of what is selected, and the Scrapbook. Hidden, the drawing has its width.' ] ].forEach((entry) => {
            const button = Na__LeToolbar__Root.querySelector('[data-na-toolbar="' + entry[0] + '"]');
            if (!button) return;
            const shown = !Na__LePanels__IsColumnFolded(entry[1]);
            button.classList.toggle('na-le-toolbar__btn--active', shown);
            button.setAttribute('aria-pressed', String(shown));
            Na__LeToolbar__Words(button, Na__LeCfg__GetLabel(entry[2], entry[3]), Na__LeCfg__GetLabel(entry[4], entry[5]));
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Save and Export Actions
    // ------------------------------------------------------------
    // Save is exported as well as wired to its button, so Ctrl+S is the SAME
    // action rather than a second one that drifts from it: the busy guard, the
    // specification sync and the one combined toast all come with it.
    // ------------------------------------------------------------
    async function Na__LeToolbar__Save() {
        if (Na__LeToolbar__Busy) return;
        Na__LeToolbar__Busy = true; Na__LeToolbar__Sync();
        const notes = [];
        let failed  = false;
        const note  = (message, isError) => {
            if (message) notes.push(/[.!?]$/.test(message) ? message : message + '.');
            if (isError) failed = true;
        };
        try {
            await Na__LeModel__Save(note);
            const spec = Na__LeSpec__GetState();
            if (spec.dirty && spec.canSync) await Na__LeSpec__Sync({ showToast : note });   // <-- The notes the sheets' codes come from go up with them
        }
        finally {
            Na__LeToolbar__Busy = false; Na__LeToolbar__Sync();
            if (notes.length > 0 && typeof Na__LeToolbar__ShowToast === 'function') Na__LeToolbar__ShowToast(notes.join(' '), failed);
        }
    }
    async function Na__LeToolbar__Pdf() {
        const sheet = Na__LeModel__GetActiveSheet();
        if (Na__LeToolbar__Busy || !sheet) return;
        Na__LeToolbar__Busy = true; Na__LeToolbar__Sync();
        try { await Na__LePdf__ExportSheet(sheet, Na__LeToolbar__ShowToast); }
        finally { Na__LeToolbar__Busy = false; Na__LeToolbar__Sync(); }
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Toolbar Into a Container
    // ------------------------------------------------------------
    function Na__LeToolbar__Mount(container, options) {
        if (!container) return false;
        Na__LeToolbar__Unmount();
        Na__LeToolbar__Editable  = !!(options && options.editable);
        Na__LeToolbar__ShowToast = (options && options.showToast) || null;
        const root = document.createElement('div');
        root.className = 'na-le-toolbar na-le-toolbar--icons';

        // LEFT PANEL | The first thing on the strip, beside the column it
        // folds, for everyone who has the columns: lit while the column is on
        // show, and pressed it folds the column away so the drawing has its
        // width. Its twin is the strip's last button. Adam, 27-Nov-2026: "Add
        // the ability to be able to fold the enire left or right menus out".
        // ------------------------------------
        root.appendChild(Na__LeToolbar__Button(Na__LeCfg__GetLabel('PanelLeftToggle', 'Left Panel'), 'panel-left', Na__LeCfg__GetLabel('PanelLeftToggleTitle', 'Show or hide the left panel: Document Preferences and the Specification. Hidden, the drawing has its width.'), () => Na__LePanels__ToggleColumn('left'), 'PanelLeft'));
        root.appendChild(Na__LeToolbar__Gap());

        const name = document.createElement('span');
        name.className = 'na-le-toolbar__name';
        root.appendChild(name);
        root.appendChild(Na__LeToolbar__Gap());

        if (Na__LeToolbar__Editable) {
            // THE FOURTH FIELD IS THE ICON (Na__LayoutEditor__ToolIcons__.js);
            // the word and the title are the tip's name and instructions.
            // ------------------------------------
            [ [ Na__LeTools__TOOL_SELECT, Na__LeCfg__GetLabel('ToolSelect', 'Select'),
                  Na__LeCfg__GetLabel('ToolSelectTitle', 'Select (V or space): click to pick, drag from bare paper to box-select. Double-click a group, a vector or a dimension to edit inside it. Press M to move things.'), 'Select' ],
              [ Na__LeTools__TOOL_MOVE, Na__LeCfg__GetLabel('ToolMove', 'Move'),
                  Na__LeCfg__GetLabel('ToolMoveTitle', 'Move tool (M): drag to move whatever is under the pointer. With the Select tool a drag moves nothing, so nothing is shifted by accident; Escape puts every tool down.'), 'Move' ],
              [ Na__LeTools__TOOL_TEXT, Na__LeCfg__GetLabel('ToolText', 'Text'), 'Place text (T)', 'Text' ],
              [ Na__LeTools__TOOL_LEADER, Na__LeCfg__GetLabel('ToolLeader', 'Leader'), Na__LeCfg__GetLabel('ToolLeaderTitle', 'Place a leader (E): click the point it marks, then where its note or bubble goes - or drag from one to the other.'), 'Leader' ],
              [ Na__LeTools__TOOL_DIMENSION, Na__LeCfg__GetLabel('ToolDimension', 'Dimension'), Na__LeCfg__GetLabel('ToolDimensionTitle', 'Place a dimension in three clicks (D): start, end, then where the line sits. Hold Shift while placing the line for a horizontal or vertical dimension.'), 'Dimension' ],
              [ Na__LeTools__TOOL_DRAW, Na__LeCfg__GetLabel('ToolDraw', 'Draw'), 'Draw lines and polygons: click points, click the first point to close, Enter to finish (L)', 'Draw' ],
              [ Na__LeTools__TOOL_RECT, Na__LeCfg__GetLabel('ToolRectangle', 'Rectangle'), Na__LeCfg__GetLabel('ToolRectangleTitle', 'Draw a rectangle (R): click one corner then the opposite corner, or drag from one to the other. Shift keeps it square, Esc abandons it.'), 'Rectangle' ],
              [ Na__LeTools__TOOL_EYEDROP, Na__LeCfg__GetLabel('ToolEyedropper', 'Eyedropper'), Na__LeCfg__GetLabel('ToolEyedropperTitle', 'Match properties (B): click the object to copy FROM, then each object to copy ONTO. Alt+click picks a new source, Esc finishes.'), 'Eyedropper' ] ].forEach((entry) => {
                // The eyedropper arms through its own call so the button behaves
                // exactly as the B key does: with something selected it comes up
                // already loaded from that selection. Shift+click is Shift+B, the
                // palette.
                // ------------------------------------
                const pick   = (event) => (entry[0] !== Na__LeTools__TOOL_EYEDROP ? Na__LeTools__SetTool(entry[0]) : ((event && event.shiftKey) ? Na__LeTools__ArmPalette() : Na__LeTools__ArmEyedropper()));
                const button = Na__LeToolbar__Button(entry[1], 'tool-' + entry[0], entry[2], pick, entry[3]);
                button.setAttribute('data-na-tool', entry[0]);
                // ONE STRIP IN BOTH APPS (contract v0.0.5): TrueVision's groups,
                // [Select, Move] | [Text, Leader, Dimension] | [Draw, Rectangle]
                // | [Eyedropper], each started by a rule.
                // ------------------------------------
                if (entry[0] === Na__LeTools__TOOL_TEXT || entry[0] === Na__LeTools__TOOL_DRAW || entry[0] === Na__LeTools__TOOL_EYEDROP) root.appendChild(Na__LeToolbar__Gap());
                root.appendChild(button);
            });
            // THE DRAFTING TOGGLES are a group of their own, after a rule: they
            // change how points land or what the sheet shows, not what is drawn.
            // ------------------------------------
            root.appendChild(Na__LeToolbar__Gap());
            root.appendChild(Na__LeToolbar__Button(Na__LeCfg__GetLabel('SnapToggle', 'Snap'), 'snap', Na__LeCfg__GetLabel('SnapToggleTitle', 'Snap dimensions to the linework endpoints and midpoints (F3)'), () => Na__LeOsnap__Toggle(), 'Snap'));
            // DRAFT | K, as in LayOut: a view of the sheet, not a setting of it,
            // so it sits with the other toggles and is lit while it is on.
            // ------------------------------------
            root.appendChild(Na__LeToolbar__Button(Na__LeDraft__Label('Toggle', 'Draft'), 'draft', Na__LeDraft__Label('ToggleTitle', 'Draft mode (K): only the vector linework, every line a hairline, no fills and no raster pictures.'), () => Na__LeDraft__Toggle(), 'Draft'));
            // GRID AND GRID SNAP | F6 and F7, SketchUp LayOut's Show Grid and
            // Grid Snap: two switches, as there, each lit while it is on.
            // ------------------------------------
            root.appendChild(Na__LeToolbar__Button(Na__LeGrid__Label('ToolbarGrid', 'Grid'), 'grid', Na__LeGrid__Label('ToolbarGridTitle', 'Show grid (F6): points every millimetre across the whole sheet, heavier every 10 mm. Never printed.'), () => Na__LeGrid__ToggleShow(), 'Grid'));
            root.appendChild(Na__LeToolbar__Button(Na__LeGrid__Label('ToolbarSnap', 'Grid Snap'), 'grid-snap', Na__LeGrid__Label('ToolbarSnapTitle', 'Grid snap (F7): every point placed or dragged lands on the nearest grid point.'), () => Na__LeGrid__ToggleSnap(), 'GridSnap'));
            // ORTHO | F8, as in AutoCAD: a way of drawing, lit while it is on,
            // like AutoCAD's Ortho Mode button on its status bar.
            // ------------------------------------
            root.appendChild(Na__LeToolbar__Button(Na__LeOrtho__Label('Toggle', 'Ortho'), 'ortho', Na__LeOrtho__Label('ToggleTitle', 'Ortho Mode (F8): restricts the cursor to horizontal and vertical from the last point. Hold Shift to draw one at an angle.'), () => Na__LeOrtho__Toggle(), 'Ortho'));
            // AXES | F9, the key after Ortho's: the Drawing Axes Overlay,
            // SketchUp's red and green axes carried by the cursor out to the
            // edges of the sheet, lit while it is on, like the grid and Ortho
            // beside it. One short word on the strip; the full name opens its
            // hover text.
            // ------------------------------------
            root.appendChild(Na__LeToolbar__Button(Na__LeAxes__Label('Toggle', 'Axes'), 'axes', Na__LeAxes__Label('ToggleTitle', 'Drawing Axes Overlay (F9): a red horizontal and a green vertical line through the cursor, run out to the edges of the sheet, as SketchUp draws its red and green axes. Never printed.'), () => Na__LeAxes__Toggle(), 'Axes'));

            // EYEDROPPER HINT | What the dropper is holding and what to do next.
            // It lives beside the tool buttons because that is where the eye
            // already is when the tool is picked up, and it shrinks rather than
            // pushing the rest of the toolbar off the end.
            // ------------------------------------
            const hint = document.createElement('span');
            hint.className = 'na-le-toolbar__hint';
            hint.setAttribute('data-na-toolbar', 'dropper-hint');
            hint.hidden = true;
            root.appendChild(hint);

            // THE CONTAINER AND NO-TOOL HINT | Beside the dropper's, for the
            // same reason: it belongs where the tool buttons are.
            // ------------------------------------
            const scopeHint = document.createElement('span');
            scopeHint.className = 'na-le-toolbar__hint';
            scopeHint.setAttribute('data-na-toolbar', 'scope-hint');
            scopeHint.hidden = true;
            root.appendChild(scopeHint);
        }
        root.appendChild(Na__LeToolbar__Spacer());
        root.appendChild(Na__LeToolbar__Gap());

        // RASTER | The working resolution of the viewport pictures; the PDF
        // ignores it. Its word is its icon now; the list and its levels are
        // unchanged, and both carry the same tip.
        // ------------------------------------
        const rasterWord  = Na__LeCfg__GetLabel('RasterLabel', 'Raster');
        const rasterTip   = Na__LeTip__FromTitle(rasterWord, Na__LeCfg__GetLabel('RasterTitle', 'Working resolution of the viewport pictures on screen. The PDF always exports at High.'));
        const rasterLabel = document.createElement('span');
        rasterLabel.className = 'na-le-toolbar__label';
        Na__LeIcon__Put(rasterLabel, 'Raster', rasterWord);
        rasterLabel.classList.add('na-le-icon-label');
        Na__LeTip__Attach(rasterLabel, rasterTip);
        root.appendChild(rasterLabel);
        const raster = document.createElement('select');
        raster.className = 'na-le-toolbar__select';
        raster.setAttribute('data-na-toolbar', 'raster');
        raster.setAttribute('aria-label', rasterWord);
        Na__LeTip__Attach(raster, rasterTip);
        Na__LeRaster__LEVELS.forEach((level) => {
            const option = document.createElement('option');
            option.value       = level;
            option.textContent = Na__LeCfg__GetLabel('Raster' + level.charAt(0).toUpperCase() + level.slice(1), level.charAt(0).toUpperCase() + level.slice(1));
            raster.appendChild(option);
        });
        raster.value = Na__LeRaster__Get();
        raster.addEventListener('change', () => Na__LeRaster__Set(raster.value));
        root.appendChild(raster);
        root.appendChild(Na__LeToolbar__Gap());

        if (Na__LeToolbar__Editable) {
            root.appendChild(Na__LeToolbar__Button(Na__LeCfg__GetLabel('SaveSheets', 'Save Sheets'), 'save', Na__LeCfg__GetLabel('SaveSheetsTitle', 'Save every sheet to the project, and sync the project specification when it has changes'), () => { void Na__LeToolbar__Save(); }, 'SaveSheets', 'Ctrl+S'));
        } else {
            const note = document.createElement('span');
            note.className   = 'na-le-toolbar__note';
            note.textContent = Na__LeCfg__GetLabel('ReadOnlyNote', 'Read-only on the web build.');
            root.appendChild(note);
        }
        root.appendChild(Na__LeToolbar__Button(Na__LeCfg__GetLabel('DownloadPdf', 'Download PDF'), 'pdf', 'Export this sheet as a PDF at paper size', () => { void Na__LeToolbar__Pdf(); }, 'DownloadPdf'));

        // SHARE | After Download PDF, the last of the right-hand group, as on
        // TrueVision's strip: the staff link to the drawing on screen, for Vale
        // colleagues, already copied (66__Feature__DocumentSharing). For
        // everyone who sees the sheet, as Download PDF is.
        // ------------------------------------
        const share = Na__LeToolbar__Button(Na__LeCfg__GetLabel('ShareDrawing', 'Share'), 'share', Na__LeCfg__GetLabel('ShareDrawingTitle', 'Share: copy a link to this drawing for Vale colleagues. It opens the drawing once they sign in.'), () => {
            const sheet = Na__LeModel__GetActiveSheet();
            if (sheet) Na__LeShareUi__Open(share, { sheetId : sheet.Sheet__Id });
        }, 'Share');
        root.appendChild(share);

        // RIGHT PANEL | The last thing on the strip, beside the column it
        // folds: the Left Panel toggle's twin.
        // ------------------------------------
        root.appendChild(Na__LeToolbar__Gap());
        root.appendChild(Na__LeToolbar__Button(Na__LeCfg__GetLabel('PanelRightToggle', 'Right Panel'), 'panel-right', Na__LeCfg__GetLabel('PanelRightToggleTitle', 'Show or hide the right panel: the Properties of what is selected, and the Scrapbook. Hidden, the drawing has its width.'), () => Na__LePanels__ToggleColumn('right'), 'PanelRight'));

        container.appendChild(root);
        Na__LeToolbar__Root = root;
        Na__LeToolbar__Listeners = () => Na__LeToolbar__Sync();
        [ Na__LeTools__CHANGED_EVENT, Na__LeModel__CHANGED_EVENT, Na__LeOsnap__CHANGED_EVENT, Na__LeRaster__CHANGED_EVENT, Na__LeDrop__CHANGED_EVENT, Na__LeScope__CHANGED_EVENT, Na__LeSpec__CHANGED_EVENT, Na__LeDraft__CHANGED_EVENT, Na__LeGrid__CHANGED_EVENT ].forEach((name) => window.addEventListener(name, Na__LeToolbar__Listeners));
        window.addEventListener(Na__LeOrtho__CHANGED_EVENT, Na__LeToolbar__Listeners);     // <-- F8 lights the Ortho button, whoever switched it
        window.addEventListener(Na__LeAxes__CHANGED_EVENT, Na__LeToolbar__Listeners);      // <-- F9 lights the Axes button, whoever switched it
        window.addEventListener(Na__LePanels__COLUMN_EVENT, Na__LeToolbar__Listeners);     // <-- A column folded or back: its end toggle follows
        Na__LeToolbar__Sync();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Remove the Toolbar
    // ------------------------------------------------------------
    function Na__LeToolbar__Unmount() {
        if (Na__LeToolbar__Listeners) {
            [ Na__LeTools__CHANGED_EVENT, Na__LeModel__CHANGED_EVENT, Na__LeOsnap__CHANGED_EVENT, Na__LeRaster__CHANGED_EVENT, Na__LeDrop__CHANGED_EVENT, Na__LeScope__CHANGED_EVENT, Na__LeSpec__CHANGED_EVENT, Na__LeDraft__CHANGED_EVENT, Na__LeGrid__CHANGED_EVENT ].forEach((name) => window.removeEventListener(name, Na__LeToolbar__Listeners));
        }
        if (Na__LeToolbar__Listeners) window.removeEventListener(Na__LeOrtho__CHANGED_EVENT, Na__LeToolbar__Listeners);
        if (Na__LeToolbar__Listeners) window.removeEventListener(Na__LeAxes__CHANGED_EVENT, Na__LeToolbar__Listeners);
        if (Na__LeToolbar__Listeners) window.removeEventListener(Na__LePanels__COLUMN_EVENT, Na__LeToolbar__Listeners);
        if (Na__LeToolbar__Root && Na__LeToolbar__Root.parentNode) Na__LeToolbar__Root.parentNode.removeChild(Na__LeToolbar__Root);
        Na__LeToolbar__Root = Na__LeToolbar__Listeners = null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Layout Editor Toolbar API
    // ------------------------------------------------------------
    export {
        Na__LeToolbar__Mount,
        Na__LeToolbar__Unmount,
        Na__LeToolbar__Save
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
