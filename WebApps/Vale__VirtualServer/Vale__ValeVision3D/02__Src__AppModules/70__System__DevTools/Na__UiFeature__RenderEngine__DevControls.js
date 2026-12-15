// =============================================================================
// VALEVISION3D - RENDER ENGINE DEV CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__RenderEngine__DevControls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : RenderEngine Dev Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Dev-menu section for selecting and saving the per-model render engine
// CREATED    : 10-Jun-2026
//
// DESCRIPTION:
// - Localhost-only dev menu section.  Lets the developer choose which render
//   engine the current model uses: PureEngine (default) or MaxEngine.
// - Radio-style selection: exactly one engine is selected at a time.
// - Selecting an engine immediately switches the live preview (dispatches
//   na-render-engine-switch) so the developer can see the result before saving.
// - On "Save Render Engine", merges the RenderEngine__Config block into
//   project.json via the R2-first two-phase save (Worker SSOT, then Flask
//   mirror).
// - After saving, calls the provided onSaved callback so the caller can show
//   a toast and update the user-facing Tools menu visibility in real time.
//
// INTEGRATION:
// - Call Na__UiFeature__InitializeRenderEngineDevControls(options) after the
//   loading sequence has started (project code available in the URL).
// - options: { onSaved, showToast }
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.2.0 (ValeVision3D v2.99.56)
// - Hosted container support ({ container, getHostDocument }) for the Visual &
//   Experience Settings pop-out window: caches radio inputs directly so
//   GetSelectedEngine and SyncRenderEngineDevRadios work after popup adoption,
//   and routes Save confirmation dialogs into the popped-out window.
//
// 10-Jun-2026 - Version 1.0.0
// - Initial implementation as part of the dual render engine port.
//
// 26-Jun-2026 - Version 1.1.0
// - Replaced GET-merge-POST-to-Flask with R2-first two-phase save via
//   Na__AppUtils__R2SaveProjectJson (R2 SSOT write, then Flask mirror).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Project Loader Utilities
    // ------------------------------------------------------------
    import {
        Na__AppUtils__GetProjectCodeFromUrl } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Save Utility
    // @delegate: ../03__AppUtils/Na__AppUtils__SaveProjectJson__.js
    // ------------------------------------------------------------
    import { Na__AppUtils__SaveProjectJson, Na__AppUtils__ProjectRecordUrl } from '../03__AppUtils/Na__AppUtils__SaveProjectJson__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Confirm Dialog
    // ------------------------------------------------------------
    import { Na__AppUtils__ConfirmDialog__Show } from '../03__AppUtils/Na__AppUtils__ConfirmDialog.js';
    import { Na__PresentationMode__DevMenu__Confirm } from '../21__System__PresentationMode/Na__PresentationMode__DevMenu__Modal__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Engine State
    // ------------------------------------------------------------
    import {
        Na__RenderEngine__PURE,
        Na__RenderEngine__MAX,
        Na__RenderEngine__GetActiveEngine
    } from '../05__RenderPipeline/Na__RenderEngine__State.js';
    // ------------------------------------------------------------

    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Element IDs
    // ------------------------------------------------------------
    const Na__EngineDevMenu__ItemId      = 'naRenderEngineDevItem';      // <-- Dev menu list item container
    const Na__EngineDevMenu__ToggleId    = 'naRenderEngineDevToggle';    // <-- Submenu open/close button
    const Na__EngineDevMenu__PanelId     = 'naRenderEngineDevPanel';     // <-- Collapsible submenu panel
    const Na__EngineDevMenu__PureRadioId = 'naRenderEngineDevPureRadio'; // <-- PureEngine radio input
    const Na__EngineDevMenu__MaxRadioId  = 'naRenderEngineDevMaxRadio';  // <-- MaxEngine radio input
    const Na__EngineDevMenu__SaveBtnId   = 'naRenderEngineDevSave';      // <-- Save Render Engine button
    // ------------------------------------------------------------

    // MODULE VARIABLES | Cached Controls (Safe Across Docked and Popped-Out Windows)
    // ------------------------------------------------------------
    let Na__EngineDevMenu__PureRadio = null;
    let Na__EngineDevMenu__MaxRadio  = null;
    let Na__EngineDevMenu__HostDocFn = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Save Logic
// -----------------------------------------------------------------------------

    // FUNCTION | Save Render Engine Selection to project.json — R2-First
    // ------------------------------------------------------------
    async function Na__EngineDevMenu__SaveToProject(engineName, showToast) {
        const projectCode = Na__AppUtils__GetProjectCodeFromUrl();
        if (!projectCode) {
            if (showToast) showToast('No project loaded — cannot save.', true);
            return;
        }

        try {
            // FETCH EXISTING PROJECT DATA FOR MERGE
            const fetchUrl        = Na__AppUtils__ProjectRecordUrl(projectCode);
            const projectResponse = await fetch(fetchUrl);
            if (!projectResponse.ok) throw new Error(`Failed to fetch project: ${projectResponse.status}`);
            const projectData = await projectResponse.json();

            // MERGE RENDER ENGINE CONFIG
            projectData.RenderEngine__Config = {
                "RenderEngine__Active" : engineName                          // <-- 'PureEngine' or 'MaxEngine'
            };

            // SAVE | The whole record to the server (one write, a revision kept)
            await Na__AppUtils__SaveProjectJson(projectData, projectCode, showToast);

            console.log(`[RenderEngineDevMenu] Render engine saved: ${engineName}`);
            if (showToast) showToast(`Render engine saved: ${engineName}.`);
        } catch (error) {
            console.error('[RenderEngineDevMenu] Save failed:', error);
            if (showToast) showToast(`Save failed — ${error.message}`, true);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read the Currently Selected Engine from the Radio Inputs
    // ------------------------------------------------------------
    function Na__EngineDevMenu__GetSelectedEngine() {
        const maxRadio = Na__EngineDevMenu__MaxRadio || document.getElementById(Na__EngineDevMenu__MaxRadioId);
        return (maxRadio && maxRadio.checked) ? Na__RenderEngine__MAX : Na__RenderEngine__PURE;
    }
    // ------------------------------------------------------------


    // FUNCTION | Sync Radio Inputs to an Engine Name
    // ------------------------------------------------------------
    function Na__UiFeature__SyncRenderEngineDevRadios(engineName) {
        const pureRadio = Na__EngineDevMenu__PureRadio || document.getElementById(Na__EngineDevMenu__PureRadioId);
        const maxRadio  = Na__EngineDevMenu__MaxRadio  || document.getElementById(Na__EngineDevMenu__MaxRadioId);
        if (pureRadio) pureRadio.checked = (engineName !== Na__RenderEngine__MAX);
        if (maxRadio)  maxRadio.checked  = (engineName === Na__RenderEngine__MAX);
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Render Engine Dev Controls
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeRenderEngineDevControls({ container, getHostDocument, onSaved, showToast } = {}) {
        if (!Na__DevGate__IsAuthoringEnabled()) return null;                 // <-- Dev menu only for app admins

        const hosted    = Boolean(container);
        const find      = (id) => (hosted ? container.querySelector('#' + id) : document.getElementById(id));
        const menuItem  = hosted ? null : document.getElementById(Na__EngineDevMenu__ItemId);
        const toggleBtn = hosted ? null : document.getElementById(Na__EngineDevMenu__ToggleId);
        const panel     = hosted ? container : document.getElementById(Na__EngineDevMenu__PanelId);
        const pureRadio = find(Na__EngineDevMenu__PureRadioId);
        const maxRadio  = find(Na__EngineDevMenu__MaxRadioId);
        const saveBtn   = find(Na__EngineDevMenu__SaveBtnId);

        if ((!hosted && !menuItem) || !pureRadio || !maxRadio || !saveBtn) return null; // <-- Guard: DOM not ready

        Na__EngineDevMenu__PureRadio = pureRadio;
        Na__EngineDevMenu__MaxRadio  = maxRadio;
        Na__EngineDevMenu__HostDocFn = typeof getHostDocument === 'function' ? getHostDocument : null;

        if (!hosted) {
            menuItem.style.display = '';                                     // <-- Reveal the dev section
        }

        // SET INITIAL RADIO STATE FROM ACTIVE ENGINE
        Na__UiFeature__SyncRenderEngineDevRadios(Na__RenderEngine__GetActiveEngine());

        // WIRE SUBMENU OPEN/CLOSE TOGGLE
        if (!hosted && toggleBtn && panel) {
            toggleBtn.addEventListener('click', () => {
                const isOpen = panel.classList.contains('is-open');
                panel.classList.toggle('is-open', !isOpen);
                toggleBtn.setAttribute('aria-expanded', String(!isOpen));
            });
        }

        // WIRE RADIO INPUTS | Live preview switch on selection
        const Na__EngineDevMenu__OnRadioChange = () => {
            const selectedEngine = Na__EngineDevMenu__GetSelectedEngine();
            window.dispatchEvent(new CustomEvent('na-render-engine-switch', {
                detail: { engine: selectedEngine }                           // <-- Loading sequence rebuilds the pipeline live
            }));
        };
        pureRadio.addEventListener('change', Na__EngineDevMenu__OnRadioChange);
        maxRadio.addEventListener('change', Na__EngineDevMenu__OnRadioChange);

        // WIRE SAVE BUTTON
        saveBtn.addEventListener('click', async () => {
            const selectedEngine = Na__EngineDevMenu__GetSelectedEngine();
            const dialog = {
                title         : 'Save Render Engine?',
                message       : `This will set ${selectedEngine} as the render engine for this model in project.json.`,
                confirmLabel  : 'Save',
                isDestructive : false
            };
            const hostDoc   = (typeof Na__EngineDevMenu__HostDocFn === 'function' ? Na__EngineDevMenu__HostDocFn() : null)
                || (panel && panel.ownerDocument) || document;
            const confirmed = (hostDoc && hostDoc !== document)
                ? await Na__PresentationMode__DevMenu__Confirm(Object.assign({ hostDocument : hostDoc }, dialog))
                : await Na__AppUtils__ConfirmDialog__Show(dialog);
            if (!confirmed) return;

            await Na__EngineDevMenu__SaveToProject(selectedEngine, showToast);

            if (onSaved) onSaved({ engine: selectedEngine });                // <-- Notify caller (e.g. update Tools menu visibility)
        });

        return { sync : Na__UiFeature__SyncRenderEngineDevRadios };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Render Engine Dev Controls API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeRenderEngineDevControls,
        Na__UiFeature__SyncRenderEngineDevRadios
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
