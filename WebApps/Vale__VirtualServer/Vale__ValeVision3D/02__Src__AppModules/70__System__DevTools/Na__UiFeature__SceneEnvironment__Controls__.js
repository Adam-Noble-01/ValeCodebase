// =============================================================================
// VALEVISION3D - DEV TOOLS - SCENE ENVIRONMENT WINDOW
// =============================================================================
//
// FILE       : Na__UiFeature__SceneEnvironment__Controls__.js
// NAMESPACE  : Na__SceneEnvDev
// MODULE     : System - Dev Tools
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Dev Tools > Scene Environment: dedicated pop-out window uniting
//              Project Lighting (sun, ambient and shadow controls), North
//              Direction (compass bearing, gizmo and elevation facing preview)
//              and Fog Effect (horizon fog planes, visibility and fall-off)
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - UNITES LIGHTING, NORTH AND FOG. Project Lighting reads North Direction to
//   report where the sun sits in compass words, so adjusting North beside the
//   sun sliders updates the sun readout live in one window alongside the
//   project's horizon Fog Effect controls (stacked by default, two-column grid
//   when stretched wide).
// - POPPED OUT BY DEFAULT. Built on Na__DevTools__WindowShell__.js, so it opens
//   in its own movable window on first use and remembers its screen position
//   and size across reloads and multi-screen setups.
// - Authoring only (Na__DevGate__IsAuthoringEnabled); clients see the saved
//   lighting, north direction and fog settings without loading this window.
//
// INTEGRATION:
// - Initialised from index.html in place of separate Fog Effect, Project
//   Lighting and North Direction Dev Tools dropdown sections.
// - Markup: #naSceneEnvironmentDevItem and #naSceneEnvironmentDevToggle in Dev
//   Tools.
// @delegate: ./Na__DevTools__WindowShell__.js
// @delegate: ../06__Scene__LightingEffects/Na__Scene__ProjectLighting__DevMenu__.js
// @delegate: ../46__System__NorthDirection/Na__North__DevMenu__Editor__.js
// @delegate: ../29__System__FogPlaneSystem/Na__FogPlaneSystem__UiControls.js
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/70__System__DevTools/Na__UiFeature__SceneEnvironment__Controls__.js
// - Source version: 0.0.1 (TrueVision3D v2.190.36, 15-Dec-2026)
// - Ported on     : 15-Dec-2026 for ValeVision3D v2.99.56
// - Parity        : adapted
// - Divergences   :
//   - Adds the Fog Effect card (ValeVision 3D's fog plane system) alongside
//     Project Lighting and North Direction.
// - Back-port     : none (TrueVision 3D uses global depth fog rather than fog planes).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.59)
// - Moved Fog Effect first in Scene Environment (order: Fog Effect, Project
//   Lighting, North Direction) per Adam's request.
//
// 15-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.56)
// - Initial build: dedicated Scene Environment pop-out window combining
//   Project Lighting, North Direction and Fog Effect.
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

    // MODULE IMPORTS | Project Lighting, North Direction and Fog Sub-Editors
    // ------------------------------------------------------------
    import { Na__ProjLightDev__Initialize } from '../06__Scene__LightingEffects/Na__Scene__ProjectLighting__DevMenu__.js';
    import { Na__North__DevMenu__Initialize } from '../46__System__NorthDirection/Na__North__DevMenu__Editor__.js';
    import { Na__UiFeature__InitializeFogPlaneControls } from '../29__System__FogPlaneSystem/Na__FogPlaneSystem__UiControls.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup Ids and Window Geometry
    // ------------------------------------------------------------
    const Na__SceneEnvDev__ITEM_ID     = 'naSceneEnvironmentDevItem';
    const Na__SceneEnvDev__TOGGLE_ID   = 'naSceneEnvironmentDevToggle';
    const Na__SceneEnvDev__ROOT_ID     = 'naSceneEnvironmentWindow';
    const Na__SceneEnvDev__WINDOW_KEY  = 'SceneEnvironment';
    const Na__SceneEnvDev__TITLE       = 'Scene Environment';
    const Na__SceneEnvDev__DOCKED_W_PX = 440;
    const Na__SceneEnvDev__WINDOW_W_PX = 500;
    const Na__SceneEnvDev__WINDOW_H_PX = 900;
    const Na__SceneEnvDev__INFO_TEXT   =
        'Controls this project\'s sun lighting, true north and horizon fog planes in one window. Moving North updates '
        + 'the sun\'s compass readout and elevation names live. Stretch the window wider for a two-column layout. '
        + 'Window position is remembered automatically.';
    // ------------------------------------------------------------

    // MODULE VARIABLES | Singleton Guard and Handles
    // ------------------------------------------------------------
    let Na__SceneEnvDev__Initialized = false;
    let Na__SceneEnvDev__Shell       = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Card Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build a Standard White Card With Uppercase Heading
    // ------------------------------------------------------------
    function Na__SceneEnvDev__MakeCard(sectionKey, title) {
        const card = document.createElement('section');
        card.className = 'na-dev-win__section';
        card.setAttribute('data-na-scene-env', sectionKey);

        const head = document.createElement('h3');
        head.className   = 'na-dev-win__section-head';
        head.textContent = title;
        card.appendChild(head);
        return card;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Toggle Row With Checkbox
    // ------------------------------------------------------------
    function Na__SceneEnvDev__MakeCheckboxRow(id, label, hint) {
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


    // HELPER FUNCTION | Build a Button Element
    // ------------------------------------------------------------
    function Na__SceneEnvDev__MakeButton(id, label, variantClass) {
        const btn = document.createElement('button');
        btn.type        = 'button';
        btn.id          = id;
        btn.className   = 'na-pm-dev__btn' + (variantClass ? ' ' + variantClass : '');
        btn.textContent = label;
        return btn;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Fog Effect Card Markup
    // ------------------------------------------------------------
    function Na__SceneEnvDev__BuildFogCard() {
        const card = Na__SceneEnvDev__MakeCard('fog', 'Fog Effect');

        const panel = document.createElement('div');
        panel.id        = 'naFogPlanePanel';
        panel.className = 'na-pm-dev__panel is-open';

        const note = document.createElement('p');
        note.className   = 'na-dev-win__note';
        note.textContent = 'Controls horizon fog planes and fall-off distance for this project. Press Alt+Shift+F in 3D to toggle fog quickly.';
        panel.appendChild(note);

        const toggles = document.createElement('div');
        toggles.className = 'na-dev-win__toggle-list';
        toggles.appendChild(Na__SceneEnvDev__MakeCheckboxRow(
            'naFogPlaneEnableToggle',
            'Enable Fog',
            'Applies depth fog and camera barrier behind placed planes.'
        ));
        toggles.appendChild(Na__SceneEnvDev__MakeCheckboxRow(
            'naFogPlanePlaneVisibleToggle',
            'Show Planes',
            'Displays helper planes in the 3D view while positioning.'
        ));
        panel.appendChild(toggles);

        const sliderBlock = document.createElement('div');
        sliderBlock.className = 'na-dev-win__slider-block';

        const sliderHead = document.createElement('div');
        sliderHead.className = 'na-dev-win__slider-head';

        const sliderLabel = document.createElement('label');
        sliderLabel.className   = 'na-dev-win__slider-label';
        sliderLabel.setAttribute('for', 'naFogPlaneFalloffSlider');
        sliderLabel.textContent = 'Fall-off Distance';

        const sliderVal = document.createElement('span');
        sliderVal.id          = 'naFogPlaneFalloffValue';
        sliderVal.className   = 'na-dev-win__slider-val';
        sliderVal.textContent = '1 m';

        sliderHead.appendChild(sliderLabel);
        sliderHead.appendChild(sliderVal);

        const slider = document.createElement('input');
        slider.type      = 'range';
        slider.id        = 'naFogPlaneFalloffSlider';
        slider.className = 'na-dev-win__slider';
        slider.min       = '0';
        slider.max       = '7';
        slider.step      = '1';
        slider.value     = '2';

        sliderBlock.appendChild(sliderHead);
        sliderBlock.appendChild(slider);
        panel.appendChild(sliderBlock);

        const planeActions = document.createElement('div');
        planeActions.className = 'na-dev-win__actions--split';
        planeActions.appendChild(Na__SceneEnvDev__MakeButton('naFogPlaneSelectA', 'Place Fog Plane A', ''));
        planeActions.appendChild(Na__SceneEnvDev__MakeButton('naFogPlaneSelectB', 'Place Fog Plane B', ''));

        const removeA = Na__SceneEnvDev__MakeButton('naFogPlaneRemoveA', 'Remove Plane A', 'na-pm-dev__btn--danger');
        removeA.style.display = 'none';
        const removeB = Na__SceneEnvDev__MakeButton('naFogPlaneRemoveB', 'Remove Plane B', 'na-pm-dev__btn--danger');
        removeB.style.display = 'none';
        planeActions.appendChild(removeA);
        planeActions.appendChild(removeB);
        panel.appendChild(planeActions);

        const divider = document.createElement('hr');
        divider.className = 'na-dev-win__divider';
        panel.appendChild(divider);

        const saveActions = document.createElement('div');
        saveActions.className = 'na-dev-win__actions';
        saveActions.appendChild(Na__SceneEnvDev__MakeButton('naFogPlaneSaveSettings', 'Save Fog Settings', 'na-pm-dev__btn--primary'));
        panel.appendChild(saveActions);

        card.appendChild(panel);
        return { card, panel };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize the Authoring-Only Scene Environment Window
    // ------------------------------------------------------------
    // context: { modelRoot, showToast }
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeSceneEnvironment(context) {
        if (Na__SceneEnvDev__Initialized) return true;
        if (!Na__DevGate__IsAuthoringEnabled()) return false;

        const menuItem = document.getElementById(Na__SceneEnvDev__ITEM_ID);
        const toggle   = document.getElementById(Na__SceneEnvDev__TOGGLE_ID);
        if (!menuItem || !toggle) return false;

        const opts          = context || {};
        const appShowToast  = typeof opts.showToast === 'function' ? opts.showToast : null;
        let lightingHandle  = null;
        let northHandle     = null;
        let fogHandle       = null;
        let lightingVisible = true;
        let northVisible    = true;
        const fogVisible    = true;

        // MIRRORED TOAST | Show on the main 3D view and in this window's footer when popped out
        const showToast = (message, isError) => {
            if (appShowToast) appShowToast(message, isError === true);
            if (Na__SceneEnvDev__Shell && Na__SceneEnvDev__Shell.isOpen()) {
                Na__SceneEnvDev__Shell.say(message, isError === true);
            }
        };

        // SECTIONS | Three crisp cards inside the shell body (2-column when stretched wide)
        const sections = document.createElement('div');
        sections.className = 'na-dev-win__sections';

        const lightingCard = Na__SceneEnvDev__MakeCard('lighting', 'Project Lighting');
        const lightingBody = document.createElement('div');
        lightingBody.id        = 'naProjectLightingDevPanel';
        lightingBody.className = 'na-pm-dev__panel is-open';
        lightingCard.appendChild(lightingBody);

        const northCard = Na__SceneEnvDev__MakeCard('north', 'North Direction');
        const northBody = document.createElement('div');
        northBody.id        = 'naNorthDevPanel';
        northBody.className = 'na-pm-dev__panel is-open';
        northCard.appendChild(northBody);

        const fogBuilt = Na__SceneEnvDev__BuildFogCard();

        sections.appendChild(fogBuilt.card);
        sections.appendChild(lightingCard);
        sections.appendChild(northCard);

        const updateMenuVisibility = () => {
            lightingCard.hidden  = !lightingVisible;
            northCard.hidden     = !northVisible;
            fogBuilt.card.hidden = !fogVisible;
            const anyVisible     = lightingVisible || northVisible || fogVisible;
            menuItem.style.display = anyVisible ? '' : 'none';
            if (!anyVisible && Na__SceneEnvDev__Shell && Na__SceneEnvDev__Shell.isOpen()) {
                void Na__SceneEnvDev__Shell.close();
            }
        };

        const shell = Na__DevShell__Create({
            id               : Na__SceneEnvDev__ROOT_ID,
            windowKey        : Na__SceneEnvDev__WINDOW_KEY,
            title            : Na__SceneEnvDev__TITLE,
            side             : 'right',
            dockedWidthPx    : Na__SceneEnvDev__DOCKED_W_PX,
            windowWidthPx    : Na__SceneEnvDev__WINDOW_W_PX,
            windowHeightPx   : Na__SceneEnvDev__WINDOW_H_PX,
            defaultPoppedOut : true,
            wideGrid         : true,
            infoText         : Na__SceneEnvDev__INFO_TEXT,
            toggleButton     : toggle,
            showToast        : appShowToast,
            getSubtitle      : () => Na__AppUtils__GetProjectCodeFromUrl() || '',
            onOpen           : () => {
                if (lightingHandle && typeof lightingHandle.render === 'function') lightingHandle.render();
                if (northHandle && typeof northHandle.onOpen === 'function') northHandle.onOpen();
                if (fogHandle && typeof fogHandle.sync === 'function') fogHandle.sync();
            },
            onClose          : () => {
                if (northHandle && typeof northHandle.onClose === 'function') northHandle.onClose();
            }
        });
        shell.body.appendChild(sections);

        Na__SceneEnvDev__Shell       = shell;
        Na__SceneEnvDev__Initialized = true;
        menuItem.style.display       = '';

        toggle.addEventListener('click', () => shell.toggle());

        // MOUNT SUB-EDITORS | Project Lighting (sync), North Direction (async), Fog Effect (async)
        const isOpen          = () => shell.isOpen();
        const getHostDocument = () => shell.getDocument();

        lightingHandle = Na__ProjLightDev__Initialize({
            container            : lightingBody,
            isOpen,
            getHostDocument,
            showToast,
            onAvailabilityChange : (available) => {
                lightingVisible = available !== false;
                updateMenuVisibility();
            }
        });
        if (!lightingHandle) {
            lightingVisible = false;
            updateMenuVisibility();
        }

        void Promise.resolve(Na__North__DevMenu__Initialize({
            container       : northBody,
            isOpen,
            getHostDocument,
            modelRoot       : opts.modelRoot || null,
            showToast
        })).then((handle) => {
            if (!handle) {
                northVisible = false;
                updateMenuVisibility();
                return;
            }
            northHandle = (typeof handle === 'object') ? handle : null;
            if (shell.isOpen() && northHandle && typeof northHandle.onOpen === 'function') northHandle.onOpen();
        });

        void Promise.resolve(Na__UiFeature__InitializeFogPlaneControls({
            container       : fogBuilt.panel,
            getHostDocument
        })).then((handle) => {
            fogHandle = (handle && typeof handle === 'object') ? handle : null;
            if (shell.isOpen() && fogHandle && typeof fogHandle.sync === 'function') fogHandle.sync();
        });

        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Environment Window API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeSceneEnvironment
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
