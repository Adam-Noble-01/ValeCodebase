// =============================================================================
// VALEVISION3D - DEV TOOLS - VISUAL & EXPERIENCE SETTINGS WINDOW
// =============================================================================
//
// FILE       : Na__UiFeature__VisualAndExperience__Controls__.js
// NAMESPACE  : Na__VisExpDev
// MODULE     : System - Dev Tools
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Dev Tools > Visual & Experience Settings: dedicated pop-out
//              window uniting Render Engine (PureEngine / MaxEngine), Navigation
//              Modes (Orbit / Walk / Fly) and Visual Settings (Profile Lines)
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - CONSOLIDATES VIEWER VISUAL & NAVIGATION EXPERIENCE CONTROLS. Brings Render
//   Engine, Navigation Modes and Visual Settings into one dedicated pop-out
//   window in the clean white-and-navy window shell style (stacked by default,
//   two-column grid when stretched wide).
// - POPPED OUT BY DEFAULT. Built on Na__DevTools__WindowShell__.js, so it opens
//   in its own movable window on first use and remembers its screen position
//   and size across reloads and multi-screen setups.
// - Authoring only (Na__DevGate__IsAuthoringEnabled); clients read the saved
//   render engine and navigation mode flags without loading this window.
//
// INTEGRATION:
// - Initialised from index.html in place of separate Render Engine, Navigation
//   Modes and Visual Settings Dev Tools dropdown items.
// - Markup: #naVisualExperienceDevItem and #naVisualExperienceDevToggle in Dev
//   Tools.
// @delegate: ./Na__DevTools__WindowShell__.js
// @delegate: ./Na__UiFeature__RenderEngine__DevControls.js
// @delegate: ./Na__UiFeature__NavigationModes__DevControls.js
// @delegate: ./Na__UiFeature__ProfileLines__Controls.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.56)
// - Initial build: dedicated Visual & Experience Settings pop-out window
//   combining Render Engine, Navigation Modes and Visual Settings.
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

    // MODULE IMPORTS | Consolidated Sub-Editors
    // ------------------------------------------------------------
    import { Na__UiFeature__InitializeRenderEngineDevControls } from './Na__UiFeature__RenderEngine__DevControls.js';
    import { Na__UiFeature__InitializeNavigationModesDevControls } from './Na__UiFeature__NavigationModes__DevControls.js';
    import { Na__UiFeature__InitializeProfileLinesControls } from './Na__UiFeature__ProfileLines__Controls.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup Ids and Window Geometry
    // ------------------------------------------------------------
    const Na__VisExpDev__ITEM_ID     = 'naVisualExperienceDevItem';
    const Na__VisExpDev__TOGGLE_ID   = 'naVisualExperienceDevToggle';
    const Na__VisExpDev__ROOT_ID     = 'naVisualExperienceWindow';
    const Na__VisExpDev__WINDOW_KEY  = 'VisualAndExperience';
    const Na__VisExpDev__TITLE       = 'Visual & Experience Settings';
    const Na__VisExpDev__DOCKED_W_PX = 440;
    const Na__VisExpDev__WINDOW_W_PX = 480;
    const Na__VisExpDev__WINDOW_H_PX = 840;
    const Na__VisExpDev__INFO_TEXT   =
        'Controls this project\'s render engine, available navigation modes and live visual toggles in one window. '
        + 'Stretch the window wider for a two-column layout. Window position is remembered automatically.';
    // ------------------------------------------------------------

    // MODULE VARIABLES | Singleton Guard and Handles
    // ------------------------------------------------------------
    let Na__VisExpDev__Initialized = false;
    let Na__VisExpDev__Shell       = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Card DOM Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build a Standard White Card With Uppercase Heading
    // ------------------------------------------------------------
    function Na__VisExpDev__MakeCard(sectionKey, title) {
        const card = document.createElement('section');
        card.className = 'na-dev-win__section';
        card.setAttribute('data-na-visual-exp', sectionKey);

        const head = document.createElement('h3');
        head.className   = 'na-dev-win__section-head';
        head.textContent = title;
        card.appendChild(head);
        return card;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Checkbox or Radio Toggle Row
    // ------------------------------------------------------------
    function Na__VisExpDev__MakeInputRow(options) {
        const opts = options || {};
        const row  = document.createElement('label');
        row.className = 'na-dev-win__toggle-row' + (opts.disabled ? ' na-dev-win__toggle-row--locked' : '');
        if (opts.id) row.setAttribute('for', opts.id);
        if (opts.title) row.title = opts.title;

        const copy = document.createElement('span');
        copy.className = 'na-dev-win__toggle-copy';

        const titleEl = document.createElement('span');
        titleEl.className   = 'na-dev-win__toggle-label';
        titleEl.textContent = opts.label || '';
        copy.appendChild(titleEl);

        if (opts.hint) {
            const hintEl = document.createElement('span');
            hintEl.className   = 'na-dev-win__toggle-hint';
            hintEl.textContent = opts.hint;
            copy.appendChild(hintEl);
        }

        const input = document.createElement('input');
        input.type      = opts.type || 'checkbox';
        input.className = 'na-dev-win__toggle-input';
        if (opts.id)       input.id       = opts.id;
        if (opts.name)     input.name     = opts.name;
        if (opts.checked)  input.checked  = true;
        if (opts.disabled) input.disabled = true;

        row.appendChild(copy);
        row.appendChild(input);
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Primary/Standard Action Button
    // ------------------------------------------------------------
    function Na__VisExpDev__MakeButton(id, label, variantClass) {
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

    // FUNCTION | Initialize the Authoring-Only Visual & Experience Settings Window
    // ------------------------------------------------------------
    // context: {
    //   pipelineRef, profileLinesConfig,
    //   isWalkEnabled, isFlyEnabled,
    //   onNavModesSaved, onRenderEngineSaved,
    //   showToast
    // }
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeVisualAndExperience(context) {
        if (Na__VisExpDev__Initialized) return true;
        if (!Na__DevGate__IsAuthoringEnabled()) return false;

        const menuItem = document.getElementById(Na__VisExpDev__ITEM_ID);
        const toggle   = document.getElementById(Na__VisExpDev__TOGGLE_ID);
        if (!menuItem || !toggle) return false;

        const opts         = context || {};
        const appShowToast = typeof opts.showToast === 'function' ? opts.showToast : null;

        // MIRRORED TOAST | Show on main 3D view and in this window's footer when popped out
        const showToast = (message, isError) => {
            if (appShowToast) appShowToast(message, isError === true);
            if (Na__VisExpDev__Shell && Na__VisExpDev__Shell.isOpen()) {
                Na__VisExpDev__Shell.say(message, isError === true);
            }
        };

        const sections = document.createElement('div');
        sections.className = 'na-dev-win__sections';

        // CARD 1 | Render Engine
        const engineCard = Na__VisExpDev__MakeCard('render-engine', 'Render Engine');
        const engineNote = document.createElement('p');
        engineNote.className   = 'na-dev-win__note';
        engineNote.textContent = 'Selects the active renderer for live preview. Save Render Engine keeps the choice in this project.';
        engineCard.appendChild(engineNote);

        const engineList = document.createElement('div');
        engineList.className = 'na-dev-win__toggle-list';
        engineList.appendChild(Na__VisExpDev__MakeInputRow({
            type    : 'radio',
            name    : 'naRenderEngineDevRadio',
            id      : 'naRenderEngineDevPureRadio',
            label   : 'PureEngine (Default)',
            hint    : 'Architectural whitecard renderer with crisp linework.',
            checked : true
        }));
        engineList.appendChild(Na__VisExpDev__MakeInputRow({
            type    : 'radio',
            name    : 'naRenderEngineDevRadio',
            id      : 'naRenderEngineDevMaxRadio',
            label   : 'MaxEngine (PBR + AO)',
            hint    : 'Physically based materials with ambient occlusion.'
        }));
        engineCard.appendChild(engineList);

        const engineActions = document.createElement('div');
        engineActions.className = 'na-dev-win__actions';
        engineActions.appendChild(Na__VisExpDev__MakeButton('naRenderEngineDevSave', 'Save Render Engine', 'na-pm-dev__btn--primary'));
        engineCard.appendChild(engineActions);

        // CARD 2 | Navigation Modes
        const navCard = Na__VisExpDev__MakeCard('navigation-modes', 'Navigation Modes');
        const navNote = document.createElement('p');
        navNote.className   = 'na-dev-win__note';
        navNote.textContent = 'Controls which navigation modes are offered to staff and clients in this project.';
        navCard.appendChild(navNote);

        const navList = document.createElement('div');
        navList.className = 'na-dev-win__toggle-list';
        navList.appendChild(Na__VisExpDev__MakeInputRow({
            type     : 'checkbox',
            label    : 'Orbit',
            hint     : 'Always enabled.',
            title    : 'Orbit is always enabled',
            checked  : true,
            disabled : true
        }));
        navList.appendChild(Na__VisExpDev__MakeInputRow({
            type    : 'checkbox',
            id      : 'naNavModesDevWalkCheck',
            label   : 'Walk',
            hint    : 'First-person ground-level walkthrough.',
            checked : true
        }));
        navList.appendChild(Na__VisExpDev__MakeInputRow({
            type    : 'checkbox',
            id      : 'naNavModesDevFlyCheck',
            label   : 'Fly',
            hint    : 'Free-camera flight navigation.',
            checked : true
        }));
        navCard.appendChild(navList);

        const navActions = document.createElement('div');
        navActions.className = 'na-dev-win__actions';
        navActions.appendChild(Na__VisExpDev__MakeButton('naNavModesDevSave', 'Save Navigation Modes', 'na-pm-dev__btn--primary'));
        navCard.appendChild(navActions);

        // CARD 3 | Visual Settings
        const visualCard = Na__VisExpDev__MakeCard('visual-settings', 'Visual Settings');
        const visualNote = document.createElement('p');
        visualNote.className   = 'na-dev-win__note';
        visualNote.textContent = 'Live viewport display toggles for this session (stays in step with Tools & Settings > Visual Effects).';
        visualCard.appendChild(visualNote);

        const profileBtn = document.createElement('button');
        profileBtn.type      = 'button';
        profileBtn.id        = 'naProfileLinesToggle';
        profileBtn.className = 'na-dev-toggle na-dev-toggle--active';
        profileBtn.setAttribute('aria-pressed', 'true');

        const profileLabel = document.createElement('span');
        profileLabel.className   = 'na-dev-toggle__label';
        profileLabel.textContent = 'Profile Lines';

        const profileStatus = document.createElement('span');
        profileStatus.id          = 'naProfileLinesStatus';
        profileStatus.className   = 'na-dev-toggle__status';
        profileStatus.textContent = 'ON';

        profileBtn.appendChild(profileLabel);
        profileBtn.appendChild(profileStatus);
        visualCard.appendChild(profileBtn);

        sections.appendChild(engineCard);
        sections.appendChild(navCard);
        sections.appendChild(visualCard);

        const shell = Na__DevShell__Create({
            id               : Na__VisExpDev__ROOT_ID,
            windowKey        : Na__VisExpDev__WINDOW_KEY,
            title            : Na__VisExpDev__TITLE,
            side             : 'right',
            dockedWidthPx    : Na__VisExpDev__DOCKED_W_PX,
            windowWidthPx    : Na__VisExpDev__WINDOW_W_PX,
            windowHeightPx   : Na__VisExpDev__WINDOW_H_PX,
            defaultPoppedOut : true,
            wideGrid         : true,
            infoText         : Na__VisExpDev__INFO_TEXT,
            toggleButton     : toggle,
            showToast        : appShowToast,
            getSubtitle      : () => Na__AppUtils__GetProjectCodeFromUrl() || ''
        });
        shell.body.appendChild(sections);

        Na__VisExpDev__Shell       = shell;
        Na__VisExpDev__Initialized = true;
        menuItem.style.display     = '';

        toggle.addEventListener('click', () => shell.toggle());

        const getHostDocument = () => shell.getDocument();

        // WIRE SUB-EDITORS | Each binds directly to its card so popup adoption keeps every listener live
        Na__UiFeature__InitializeRenderEngineDevControls({
            container       : engineCard,
            getHostDocument : getHostDocument,
            showToast       : showToast,
            onSaved         : opts.onRenderEngineSaved
        });

        Na__UiFeature__InitializeNavigationModesDevControls({
            container       : navCard,
            getHostDocument : getHostDocument,
            isWalkEnabled   : opts.isWalkEnabled,
            isFlyEnabled    : opts.isFlyEnabled,
            showToast       : showToast,
            onSaved         : opts.onNavModesSaved
        });

        Na__UiFeature__InitializeProfileLinesControls(
            opts.pipelineRef,
            opts.profileLinesConfig,
            { container : visualCard }
        );

        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Visual & Experience Settings Window API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeVisualAndExperience
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
