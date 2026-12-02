// =============================================================================
// VALEVISION DETAIL LIBRARY - UI ICONS
// =============================================================================
//
// FILE       : Na__DetailLibrary__UiIcons__.js
// NAMESPACE  : Na__DlIcon
// MODULE     : AppUtils - Tool and Section Icons
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : One door to the Detail Library's icons: the file for a name, and
//              the element that draws it in the button's own colour
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - WHY. Adam, 02-Dec-2026: "this app is visually absoltely poor, let create a
//   bunch of good graphical icons and ui elements for this app and upgrade it".
//   The look is the one he called "Good work" in ValeVision's Layout Editor
//   (v2.99.7): icon tool buttons with hover tips, icon and words on headers.
// - PORTED, not imported, from ValeVision 3D's
//   51__System__LayoutEditor/40__Ui__Panels/Na__LayoutEditor__ToolIcons__.js
//   (0.0.5): the same API shape (Url, Make, Put, AddStyles), so the two apps
//   read alike; the apps never import across each other.
// - ONE LITERAL PATH PER ICON (Na__DlIcon__FILES), never a folder joined to a
//   name, so every file a module names can be found by reading the source.
// - DRAWN AS A CSS MASK over currentColor, never an <img>: the button's colour
//   paints the icon, so one file serves idle, hover, lit and disabled.
// - AN ICON NOT YET ON DISK SHOWS THE FIRST LETTERS OF ITS WORD (a one-off
//   probe per name), so a missing file never leaves a blank button.
// - ITS STYLESHEET (03__Style__AppStylesheets/Na__DetailLibrary__Styles__UiIcons__.css)
//   is linked on first use: nothing else needs to load it.
//
// INTEGRATION:
// - Used by the viewer (Main, the outliner, the inspector, the section tools,
//   the configurator, the demo manager, the share modal) and by the gallery.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 0.0.4 (Detail Library v0.6.1)
// - Undo and Redo for the annotation bar on the 3D stage (80 in all).
//
// 02-Dec-2026 - Version 0.0.3 (Detail Library v0.5.1)
// - Delete and Restore for the demo manager's cards (78 in all).
//
// 02-Dec-2026 - Version 0.0.2 (Detail Library v0.5.1)
// - Five more names for the viewer: ClearMeasure, Flip, FocusGhost,
//   FocusIsolate and NightVent (76 in all).
// - Na__DlIcon__Lead: a 16 px icon in front of words, showing nothing while
//   its file is missing (the gallery's ShellHeader imports it).
//
// 02-Dec-2026 - Version 0.0.1 (Detail Library v0.5.1)
// - Initial port: Url, Make, Put, AddStyles; 71 icon names from the
//   designer's mapping (Icon__DetailLibrary__Mapping__.md).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Where the Icons Are: One Literal Path per Icon
    // ------------------------------------------------------------
    // The folder is the app's own, two folders up from this file
    // (02__Src__AppModules / 03__AppUtils). A name not in this table shows
    // its fallback word.
    // ------------------------------------------------------------
    const Na__DlIcon__ASSET_FOLDER = '01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/';
    const Na__DlIcon__FILES        = {
        AdminAuthoring    : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__AdminAuthoring__.svg', import.meta.url),
        Animated          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Animated__.svg', import.meta.url),
        Approved          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Approved__.svg', import.meta.url),
        Archived          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Archived__.svg', import.meta.url),
        Back              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Back__.svg', import.meta.url),
        CadMasters        : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__CadMasters__.svg', import.meta.url),
        Callouts          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Callouts__.svg', import.meta.url),
        ClearMeasure      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ClearMeasure__.svg', import.meta.url),
        ClientDemos       : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ClientDemos__.svg', import.meta.url),
        ClientLink        : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ClientLink__.svg', import.meta.url),
        Close             : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Close__.svg', import.meta.url),
        CloseLatch        : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__CloseLatch__.svg', import.meta.url),
        Configurator      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Configurator__.svg', import.meta.url),
        CopyLink          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__CopyLink__.svg', import.meta.url),
        CreateLink        : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__CreateLink__.svg', import.meta.url),
        Decrease          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Decrease__.svg', import.meta.url),
        Delete            : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Delete__.svg', import.meta.url),
        DownloadDxf       : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__DownloadDxf__.svg', import.meta.url),
        DownloadSkp       : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__DownloadSkp__.svg', import.meta.url),
        Duplicate         : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Duplicate__.svg', import.meta.url),
        EmptyState        : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__EmptyState__.svg', import.meta.url),
        Envelope          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Envelope__.svg', import.meta.url),
        Expiry            : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Expiry__.svg', import.meta.url),
        FanlightOpening   : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__FanlightOpening__.svg', import.meta.url),
        Fastener          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Fastener__.svg', import.meta.url),
        FitView           : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__FitView__.svg', import.meta.url),
        Flip              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Flip__.svg', import.meta.url),
        FocusGhost        : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__FocusGhost__.svg', import.meta.url),
        FocusIsolate      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__FocusIsolate__.svg', import.meta.url),
        GlazeBars         : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__GlazeBars__.svg', import.meta.url),
        Grid              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Grid__.svg', import.meta.url),
        Hide              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Hide__.svg', import.meta.url),
        Increase          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Increase__.svg', import.meta.url),
        Info              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Info__.svg', import.meta.url),
        Inspector         : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Inspector__.svg', import.meta.url),
        Measure           : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Measure__.svg', import.meta.url),
        NightVent         : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__NightVent__.svg', import.meta.url),
        Open3d            : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Open3d__.svg', import.meta.url),
        Outliner          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Outliner__.svg', import.meta.url),
        Parts             : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Parts__.svg', import.meta.url),
        Peg1              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Peg1__.svg', import.meta.url),
        Peg2              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Peg2__.svg', import.meta.url),
        Peg3              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Peg3__.svg', import.meta.url),
        PegFull           : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__PegFull__.svg', import.meta.url),
        PegShut           : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__PegShut__.svg', import.meta.url),
        PlaceCallout      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__PlaceCallout__.svg', import.meta.url),
        Proportions       : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Proportions__.svg', import.meta.url),
        Redo              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Redo__.svg', import.meta.url),
        RenderMode        : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__RenderMode__.svg', import.meta.url),
        Reset             : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Reset__.svg', import.meta.url),
        Restore           : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Restore__.svg', import.meta.url),
        Revoke            : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Revoke__.svg', import.meta.url),
        SaveStandard      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__SaveStandard__.svg', import.meta.url),
        SaveThumbnail     : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__SaveThumbnail__.svg', import.meta.url),
        SaveView          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__SaveView__.svg', import.meta.url),
        Search            : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Search__.svg', import.meta.url),
        SectionCut        : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__SectionCut__.svg', import.meta.url),
        Share             : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Share__.svg', import.meta.url),
        ShelfAll          : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ShelfAll__.svg', import.meta.url),
        ShelfColumns      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ShelfColumns__.svg', import.meta.url),
        ShelfDoorsWindows : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ShelfDoorsWindows__.svg', import.meta.url),
        ShelfFramework    : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ShelfFramework__.svg', import.meta.url),
        ShelfRoofLanterns : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ShelfRoofLanterns__.svg', import.meta.url),
        Show              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Show__.svg', import.meta.url),
        StaffLink         : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__StaffLink__.svg', import.meta.url),
        StageDisplay      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__StageDisplay__.svg', import.meta.url),
        Stays             : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Stays__.svg', import.meta.url),
        StaysFasteners    : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__StaysFasteners__.svg', import.meta.url),
        TierAttribute     : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__TierAttribute__.svg', import.meta.url),
        TierComponents    : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__TierComponents__.svg', import.meta.url),
        TierDetails       : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__TierDetails__.svg', import.meta.url),
        TierFamily        : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__TierFamily__.svg', import.meta.url),
        TierProducts      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__TierProducts__.svg', import.meta.url),
        TierResources     : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__TierResources__.svg', import.meta.url),
        Undo              : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Undo__.svg', import.meta.url),
        ViewExploded      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ViewExploded__.svg', import.meta.url),
        ViewExterior      : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ViewExterior__.svg', import.meta.url),
        ViewHinge         : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ViewHinge__.svg', import.meta.url),
        ViewInteriorTrim  : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__ViewInteriorTrim__.svg', import.meta.url),
        Views2d           : new URL('../../01__AppAssets__DetailLibrary/UiIcons__MenuIcons__DetailLibrary/Icon__DetailLibrary__Views2d__.svg', import.meta.url)
    };
    const Na__DlIcon__STYLES_URL   = new URL('../../03__Style__AppStylesheets/Na__DetailLibrary__Styles__UiIcons__.css', import.meta.url);
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | The Stylesheet Link and the Probe of Each File
    // ------------------------------------------------------------
    let Na__DlIcon__StylesAdded = false;
    const Na__DlIcon__Probes    = new Map();                                     // <-- name -> 'loading' | 'ok' | 'missing'
    const Na__DlIcon__Waiting   = new Map();                                     // <-- name -> Set of icon elements to mark when the probe ends
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Link the Stylesheet Once
    // ------------------------------------------------------------
    function Na__DlIcon__AddStyles() {
        if (Na__DlIcon__StylesAdded) return;
        Na__DlIcon__StylesAdded = true;
        const link = document.createElement('link');
        link.rel  = 'stylesheet';
        link.href = Na__DlIcon__STYLES_URL.href;
        link.setAttribute('data-na-dl-styles', 'ui-icons');
        document.head.appendChild(link);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mark an Icon Element Drawn or Missing
    // ------------------------------------------------------------
    function Na__DlIcon__Mark(icon, state) {
        icon.classList.toggle('na-dl-icon--missing', state === 'missing');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Probe a File Once, Then Mark Every Icon Waiting on It
    // ------------------------------------------------------------
    // An Image loads an SVG without drawing it anywhere; its error is the only
    // reliable sign a mask's file is absent, because a mask that fails to load
    // simply hides the element.
    // ------------------------------------------------------------
    function Na__DlIcon__Probe(name, icon) {
        const known = Na__DlIcon__Probes.get(name);
        if (known === 'ok' || known === 'missing') { Na__DlIcon__Mark(icon, known); return; }
        if (!Na__DlIcon__Waiting.has(name)) Na__DlIcon__Waiting.set(name, new Set());
        Na__DlIcon__Waiting.get(name).add(icon);
        if (known === 'loading') return;
        Na__DlIcon__Probes.set(name, 'loading');
        const url   = Na__DlIcon__Url(name);
        const image = new Image();
        const done  = (state) => {
            Na__DlIcon__Probes.set(name, state);
            const waiting = Na__DlIcon__Waiting.get(name);
            Na__DlIcon__Waiting.delete(name);
            if (waiting) waiting.forEach((one) => Na__DlIcon__Mark(one, state));
        };
        image.onload  = () => done('ok');
        image.onerror = () => done('missing');
        if (!url) { done('missing'); return; }
        image.src = url;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Icons
// -----------------------------------------------------------------------------

    // FUNCTION | The File for an Icon Name
    // ------------------------------------------------------------
    function Na__DlIcon__Url(name) {
        const file = Object.prototype.hasOwnProperty.call(Na__DlIcon__FILES, name) ? Na__DlIcon__FILES[name] : null;
        return file ? file.href : '';                                            // <-- '' for a name the table lacks: Make shows the word
    }
    // ------------------------------------------------------------


    // FUNCTION | An Icon Element: Drawn in currentColor, or Its Short Word Until the File Exists
    // ------------------------------------------------------------
    // fallback : the word shown while the file is missing (the button's old
    // word); only its first few letters are used, so the button keeps its
    // size. Pass '' for nothing at all (a header, where the words follow).
    // ------------------------------------------------------------
    function Na__DlIcon__Make(name, fallback) {
        Na__DlIcon__AddStyles();
        const icon = document.createElement('span');
        icon.className = 'na-dl-icon';
        icon.setAttribute('data-na-dl-icon', name);
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('data-na-dl-icon-fallback', String(fallback === undefined ? name : fallback).slice(0, 4));
        icon.style.setProperty('--na-dl-icon-url', 'url("' + Na__DlIcon__Url(name) + '")');
        Na__DlIcon__Probe(name, icon);
        return icon;
    }
    // ------------------------------------------------------------


    // FUNCTION | Put an Icon in a Button in Place of Its Words
    // ------------------------------------------------------------
    // The button's text is cleared and the icon put in, with the icon-button
    // class that squares it up. Called again with the same name it does
    // nothing, so a re-render that runs often costs nothing.
    // ------------------------------------------------------------
    function Na__DlIcon__Put(button, name, fallback) {
        if (!button) return null;
        const current = button.querySelector(':scope > .na-dl-icon');
        if (current && current.getAttribute('data-na-dl-icon') === name && button.childNodes.length === 1) return current;
        while (button.firstChild) button.removeChild(button.firstChild);
        const icon = Na__DlIcon__Make(name, fallback);
        button.appendChild(icon);
        button.classList.add('na-dl-icon-button');
        return icon;
    }
    // ------------------------------------------------------------


    // FUNCTION | Put an Icon in Front of an Element's Words (Headers, Lists, Main Actions)
    // ------------------------------------------------------------
    // The words stay: a header, a tab, a dialog's main action. The icon is
    // decorative (aria-hidden), so the element is still named by its words.
    // ------------------------------------------------------------
    function Na__DlIcon__Lead(element, name, extraClass) {
        if (!element) return null;
        const current = element.querySelector(':scope > .na-dl-icon--lead');
        if (current) {
            if (current.getAttribute('data-na-dl-icon') === name) return current;
            current.remove();
        }
        const icon = Na__DlIcon__Make(name, '');
        icon.classList.add('na-dl-icon--lead');
        if (extraClass) icon.classList.add(extraClass);
        element.insertBefore(icon, element.firstChild);
        return icon;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Detail Library UI Icons API
    // ------------------------------------------------------------
    export {
        Na__DlIcon__ASSET_FOLDER,
        Na__DlIcon__Url,
        Na__DlIcon__Make,
        Na__DlIcon__Put,
        Na__DlIcon__Lead,
        Na__DlIcon__AddStyles
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
