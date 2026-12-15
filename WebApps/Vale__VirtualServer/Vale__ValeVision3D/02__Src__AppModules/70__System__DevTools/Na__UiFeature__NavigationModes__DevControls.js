// =============================================================================
// VALEVISION3D - NAVIGATION MODES DEV CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__NavigationModes__DevControls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : NavigationModes Dev Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Dev-menu section for toggling and saving per-model navigation modes
// CREATED    : 09-Jun-2026
//
// DESCRIPTION:
// - Localhost-only dev menu section.  Allows the developer to enable or disable
//   Walk and Fly navigation modes for the current model.
// - On "Save Navigation Modes", merges the new Navmode__EnabledModes block into
//   project.json via the R2-first two-phase save: R2 SSOT (Worker) first, then
//   local disk mirror (Flask).
// - Orbit mode is always enabled (displayed read-only) — only Walk and Fly are
//   configurable toggles.
// - After saving, calls the provided onSaved callback so the caller can show a
//   toast and update the user-facing Tools menu visibility in real time.
//
// INTEGRATION:
// - Call Na__UiFeature__InitializeNavigationModesDevControls(options) after the
//   loading sequence has run (so the project code is available in the URL).
// - options: { isWalkEnabled, isFlyEnabled, onSaved, showToast }
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.2.0 (ValeVision3D v2.99.56)
// - Hosted container support ({ container, getHostDocument }) for the Visual &
//   Experience Settings pop-out window: caches checkboxes directly, exports
//   Na__UiFeature__SyncNavigationModesDevCheckboxes for cross-window syncing,
//   and routes Save confirmation dialogs into the popped-out window.
//
// 09-Jun-2026 - Version 1.0.0
// - Initial implementation as part of navigation modes port.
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

    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Element IDs
    // ------------------------------------------------------------
    const Na__NavModesDevMenu__ItemId        = 'naNavModesDevItem';        // <-- Dev menu list item container
    const Na__NavModesDevMenu__ToggleId      = 'naNavModesDevToggle';      // <-- Submenu open/close button
    const Na__NavModesDevMenu__PanelId       = 'naNavModesDevPanel';       // <-- Collapsible submenu panel
    const Na__NavModesDevMenu__WalkCheckId   = 'naNavModesDevWalkCheck';   // <-- Walk mode checkbox
    const Na__NavModesDevMenu__FlyCheckId    = 'naNavModesDevFlyCheck';    // <-- Fly mode checkbox
    const Na__NavModesDevMenu__SaveBtnId     = 'naNavModesDevSave';        // <-- Save Navigation Modes button
    // ------------------------------------------------------------

    // MODULE VARIABLES | Cached Controls (Safe Across Docked and Popped-Out Windows)
    // ------------------------------------------------------------
    let Na__NavModesDevMenu__WalkCheck = null;
    let Na__NavModesDevMenu__FlyCheck  = null;
    let Na__NavModesDevMenu__HostDocFn = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Save Logic
// -----------------------------------------------------------------------------

    // FUNCTION | Save Navigation Mode Flags to project.json (R2-First)
    // ------------------------------------------------------------
    async function Na__NavModesDevMenu__SaveToProject(walkEnabled, flyEnabled, showToast) {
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

            // MERGE NAVIGATION MODE FLAGS
            projectData.Navmode__EnabledModes = {
                "Navmode__EnabledModes__Walk" : walkEnabled,                 // <-- Walk mode enabled for this model
                "Navmode__EnabledModes__Fly"  : flyEnabled                   // <-- Fly mode enabled for this model
            };

            // SAVE | The whole record to the server (one write, a revision kept)
            await Na__AppUtils__SaveProjectJson(projectData, projectCode, showToast);

            console.log(`[NavModesDevMenu] Navigation modes saved — Walk: ${walkEnabled}, Fly: ${flyEnabled}`);
            if (showToast) showToast('Navigation modes saved.');
        } catch (error) {
            console.error('[NavModesDevMenu] Save failed:', error);
            if (showToast) showToast(`Save failed — ${error.message}`, true);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Sync Walk/Fly Checkboxes (Safe Across Docked and Popped-Out Windows)
    // ------------------------------------------------------------
    function Na__UiFeature__SyncNavigationModesDevCheckboxes(walkEnabled, flyEnabled) {
        const walkCheck = Na__NavModesDevMenu__WalkCheck || document.getElementById(Na__NavModesDevMenu__WalkCheckId);
        const flyCheck  = Na__NavModesDevMenu__FlyCheck  || document.getElementById(Na__NavModesDevMenu__FlyCheckId);
        if (walkCheck) walkCheck.checked = Boolean(walkEnabled);
        if (flyCheck)  flyCheck.checked  = Boolean(flyEnabled);
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Navigation Modes Dev Controls
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeNavigationModesDevControls({ container, getHostDocument, isWalkEnabled, isFlyEnabled, onSaved, showToast } = {}) {
        if (!Na__DevGate__IsAuthoringEnabled()) return null;                 // <-- Dev menu only for app admins

        const hosted    = Boolean(container);
        const find      = (id) => (hosted ? container.querySelector('#' + id) : document.getElementById(id));
        const menuItem  = hosted ? null : document.getElementById(Na__NavModesDevMenu__ItemId);
        const toggleBtn = hosted ? null : document.getElementById(Na__NavModesDevMenu__ToggleId);
        const panel     = hosted ? container : document.getElementById(Na__NavModesDevMenu__PanelId);
        const walkCheck = find(Na__NavModesDevMenu__WalkCheckId);
        const flyCheck  = find(Na__NavModesDevMenu__FlyCheckId);
        const saveBtn   = find(Na__NavModesDevMenu__SaveBtnId);

        if ((!hosted && !menuItem) || !walkCheck || !flyCheck || !saveBtn) return null; // <-- Guard: DOM not ready

        Na__NavModesDevMenu__WalkCheck = walkCheck;
        Na__NavModesDevMenu__FlyCheck  = flyCheck;
        Na__NavModesDevMenu__HostDocFn = typeof getHostDocument === 'function' ? getHostDocument : null;

        if (!hosted) {
            menuItem.style.display = '';                                     // <-- Reveal the dev section
        }

        // SET INITIAL CHECKBOX STATE FROM PROJECT DATA
        Na__UiFeature__SyncNavigationModesDevCheckboxes(isWalkEnabled, isFlyEnabled);

        // WIRE SUBMENU OPEN/CLOSE TOGGLE
        if (!hosted && toggleBtn && panel) {
            toggleBtn.addEventListener('click', () => {
                const isOpen = panel.classList.contains('is-open');
                panel.classList.toggle('is-open', !isOpen);
                toggleBtn.setAttribute('aria-expanded', String(!isOpen));
            });
        }

        // WIRE SAVE BUTTON
        saveBtn.addEventListener('click', async () => {
            const dialog = {
                title         : 'Save Navigation Modes?',
                message       : 'This will update project.json with the selected navigation mode settings.',
                confirmLabel  : 'Save',
                isDestructive : false
            };
            const hostDoc   = (typeof Na__NavModesDevMenu__HostDocFn === 'function' ? Na__NavModesDevMenu__HostDocFn() : null)
                || (panel && panel.ownerDocument) || document;
            const confirmed = (hostDoc && hostDoc !== document)
                ? await Na__PresentationMode__DevMenu__Confirm(Object.assign({ hostDocument : hostDoc }, dialog))
                : await Na__AppUtils__ConfirmDialog__Show(dialog);
            if (!confirmed) return;

            const walkEnabled = walkCheck.checked;
            const flyEnabled  = flyCheck.checked;

            await Na__NavModesDevMenu__SaveToProject(walkEnabled, flyEnabled, showToast);

            if (onSaved) onSaved({ walkEnabled, flyEnabled });               // <-- Notify caller (e.g. update Tools menu)
        });

        return { sync : Na__UiFeature__SyncNavigationModesDevCheckboxes };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Navigation Modes Dev Controls API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeNavigationModesDevControls,
        Na__UiFeature__SyncNavigationModesDevCheckboxes
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
