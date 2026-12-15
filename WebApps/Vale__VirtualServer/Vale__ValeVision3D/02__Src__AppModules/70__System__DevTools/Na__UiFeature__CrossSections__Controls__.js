// =============================================================================
// VALEVISION3D - DEV TOOLS - CROSS SECTIONS WINDOW
// =============================================================================
//
// FILE       : Na__UiFeature__CrossSections__Controls__.js
// NAMESPACE  : Na__XSecWinDev
// MODULE     : System - Dev Tools
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Dev Tools > Cross Sections: dedicated pop-out window uniting
//              the 3D Cross Section Tool per-project gate and the Cross Section
//              Drawings panel (currently placeholder listing section elevations)
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - CONSOLIDATES BOTH CROSS SECTION ITEMS. Brings the live 3D Cross Section
//   Tool toggle/save (41__System__CrossSectionView) and the Cross Section
//   Drawings placeholder panel (48__System__CrossSectionViews) into one clean
//   pop-out window in the shared Dev Tool Window Shell style (stacked by
//   default, two-column grid when stretched wide).
// - POPPED OUT BY DEFAULT. Built on Na__DevTools__WindowShell__.js, so it opens
//   in its own movable window on first use and remembers its screen position
//   and size across reloads.
// - Authoring only (Na__DevGate__IsAuthoringEnabled); clients read the saved
//   CrossSection__Config flag without loading this window.
//
// INTEGRATION:
// - Initialised from index.html in place of separate Cross Section Tool and
//   Cross Sections Dev Tools dropdown items.
// - Markup: #naCrossSectionsDevItem and #naCrossSectionsDevToggle in Dev Tools.
// @delegate: ./Na__DevTools__WindowShell__.js
// @delegate: ../41__System__CrossSectionView/Na__UiFeature__CrossSectionView__DevControls.js
// @delegate: ../48__System__CrossSectionViews/Na__CrossSection__DevMenu__Editor__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.58)
// - Initial build: dedicated Cross Sections pop-out window combining the 3D
//   Cross Section Tool feature gate and Cross Section Drawings placeholder.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Authoring Gate, Project Code and Shared Window Shell
    // ------------------------------------------------------------
    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';
    import { Na__AppUtils__GetProjectCodeFromUrl } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    import { Na__DevShell__Create } from './Na__DevTools__WindowShell__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Consolidated Cross Section Sub-Editors
    // ------------------------------------------------------------
    import { Na__UiFeature__InitializeCrossSectionDevControls } from '../41__System__CrossSectionView/Na__UiFeature__CrossSectionView__DevControls.js';
    import { Na__CrossSection__DevMenu__Initialize } from '../48__System__CrossSectionViews/Na__CrossSection__DevMenu__Editor__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup Ids and Window Geometry
    // ------------------------------------------------------------
    const Na__XSecWinDev__ITEM_ID     = 'naCrossSectionsDevItem';
    const Na__XSecWinDev__TOGGLE_ID   = 'naCrossSectionsDevToggle';
    const Na__XSecWinDev__ROOT_ID     = 'naCrossSectionsWindow';
    const Na__XSecWinDev__WINDOW_KEY  = 'CrossSections';
    const Na__XSecWinDev__TITLE       = 'Cross Sections';
    const Na__XSecWinDev__DOCKED_W_PX = 440;
    const Na__XSecWinDev__WINDOW_W_PX = 480;
    const Na__XSecWinDev__WINDOW_H_PX = 680;
    const Na__XSecWinDev__INFO_TEXT   =
        'Controls the interactive 3D Cross Section Tool for this project and holds the Cross Section Drawings section '
        + '(listing any sections drawn in Elevations until the dedicated drawings editor is built). Stretch the window '
        + 'wider for a two-column layout. Window position is remembered automatically.';
    // ------------------------------------------------------------

    // MODULE VARIABLES | Singleton Guard and Handles
    // ------------------------------------------------------------
    let Na__XSecWinDev__Initialized = false;
    let Na__XSecWinDev__Shell       = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Card DOM Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build a Standard White Card With Uppercase Heading
    // ------------------------------------------------------------
    function Na__XSecWinDev__MakeCard(sectionKey, title) {
        const card = document.createElement('section');
        card.className = 'na-dev-win__section';
        card.setAttribute('data-na-cross-sections', sectionKey);

        const head = document.createElement('h3');
        head.className   = 'na-dev-win__section-head';
        head.textContent = title;
        card.appendChild(head);
        return card;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Checkbox Toggle Row
    // ------------------------------------------------------------
    function Na__XSecWinDev__MakeCheckboxRow(id, label, hint) {
        const row = document.createElement('label');
        row.className = 'na-dev-win__toggle-row';
        row.setAttribute('for', id);

        const copy = document.createElement('span');
        copy.className = 'na-dev-win__toggle-copy';

        const titleEl = document.createElement('span');
        titleEl.className   = 'na-dev-win__toggle-label';
        titleEl.textContent = label;
        copy.appendChild(titleEl);

        if (hint) {
            const hintEl = document.createElement('span');
            hintEl.className   = 'na-dev-win__toggle-hint';
            hintEl.textContent = hint;
            copy.appendChild(hintEl);
        }

        const input = document.createElement('input');
        input.type      = 'checkbox';
        input.id        = id;
        input.className = 'na-dev-win__toggle-input';

        row.appendChild(copy);
        row.appendChild(input);
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Primary/Standard Action Button
    // ------------------------------------------------------------
    function Na__XSecWinDev__MakeButton(id, label, variantClass) {
        const btn = document.createElement('button');
        btn.type        = 'button';
        btn.id          = id;
        btn.className   = 'na-pm-dev__btn' + (variantClass ? ' ' + variantClass : '');
        btn.textContent = label;
        return btn;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize the Authoring-Only Cross Sections Window
    // ------------------------------------------------------------
    // context: { showToast }
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeCrossSections(context) {
        if (Na__XSecWinDev__Initialized) return true;
        if (!Na__DevGate__IsAuthoringEnabled()) return false;

        const menuItem = document.getElementById(Na__XSecWinDev__ITEM_ID);
        const toggle   = document.getElementById(Na__XSecWinDev__TOGGLE_ID);
        if (!menuItem || !toggle) return false;

        const opts         = context || {};
        const appShowToast = typeof opts.showToast === 'function' ? opts.showToast : null;
        let drawingsHandle = null;

        // MIRRORED TOAST | Show on main 3D view and in this window's footer when popped out
        const showToast = (message, isError) => {
            if (appShowToast) appShowToast(message, isError === true);
            if (Na__XSecWinDev__Shell && Na__XSecWinDev__Shell.isOpen()) {
                Na__XSecWinDev__Shell.say(message, isError === true);
            }
        };

        const sections = document.createElement('div');
        sections.className = 'na-dev-win__sections';

        // CARD 1 | 3D Cross Section Tool (Per-Project Feature Gate)
        const toolCard = Na__XSecWinDev__MakeCard('tool', '3D Cross Section Tool');
        const toolNote = document.createElement('p');
        toolNote.className   = 'na-dev-win__note';
        toolNote.textContent = 'Toggles the live 3D section-cut tool in Tools & Settings for preview. Save keeps the enabled state and current section style in this project.';
        toolCard.appendChild(toolNote);

        const toolList = document.createElement('div');
        toolList.className = 'na-dev-win__toggle-list';
        toolList.appendChild(Na__XSecWinDev__MakeCheckboxRow(
            'naCrossSectionToolDevEnableCheck',
            'Enable For This Project',
            'Reveals the interactive Cross Section Tool in Tools & Settings.'
        ));
        toolCard.appendChild(toolList);

        const toolActions = document.createElement('div');
        toolActions.className = 'na-dev-win__actions';
        toolActions.appendChild(Na__XSecWinDev__MakeButton('naCrossSectionToolDevSave', 'Save Cross Section Config', 'na-pm-dev__btn--primary'));
        toolCard.appendChild(toolActions);

        // CARD 2 | Cross Section Drawings (Placeholder)
        const drawingsCard = Na__XSecWinDev__MakeCard('drawings', 'Cross Section Drawings');
        const drawingsBody = document.createElement('div');
        drawingsBody.id        = 'naCrossSectionDevPanel';
        drawingsBody.className = 'na-pm-dev__panel is-open';
        drawingsCard.appendChild(drawingsBody);

        sections.appendChild(toolCard);
        sections.appendChild(drawingsCard);

        const shell = Na__DevShell__Create({
            id               : Na__XSecWinDev__ROOT_ID,
            windowKey        : Na__XSecWinDev__WINDOW_KEY,
            title            : Na__XSecWinDev__TITLE,
            side             : 'right',
            dockedWidthPx    : Na__XSecWinDev__DOCKED_W_PX,
            windowWidthPx    : Na__XSecWinDev__WINDOW_W_PX,
            windowHeightPx   : Na__XSecWinDev__WINDOW_H_PX,
            defaultPoppedOut : true,
            wideGrid         : true,
            infoText         : Na__XSecWinDev__INFO_TEXT,
            toggleButton     : toggle,
            showToast        : appShowToast,
            getSubtitle      : () => Na__AppUtils__GetProjectCodeFromUrl() || '',
            onOpen           : () => {
                if (drawingsHandle && typeof drawingsHandle.render === 'function') drawingsHandle.render();
            }
        });
        shell.body.appendChild(sections);

        Na__XSecWinDev__Shell       = shell;
        Na__XSecWinDev__Initialized = true;
        menuItem.style.display      = '';

        toggle.addEventListener('click', () => shell.toggle());

        const isOpen          = () => shell.isOpen();
        const getHostDocument = () => shell.getDocument();

        Na__UiFeature__InitializeCrossSectionDevControls({
            container       : toolCard,
            getHostDocument : getHostDocument,
            showToast       : showToast
        });

        drawingsHandle = Na__CrossSection__DevMenu__Initialize({
            container : drawingsBody,
            isOpen    : isOpen
        });

        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Cross Sections Window API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeCrossSections
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
