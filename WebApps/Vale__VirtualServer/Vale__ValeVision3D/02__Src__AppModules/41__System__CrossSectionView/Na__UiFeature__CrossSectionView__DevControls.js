// =============================================================================
// VALEVISION3D - CROSS SECTION VIEW DEV CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__CrossSectionView__DevControls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : Cross Section View - Dev Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Dev-menu section for enabling and saving the per-project cross section tool
// CREATED    : 14-Jul-2026
//
// DESCRIPTION:
// - Localhost-only dev menu section (mirrors the Render Engine dev controls).
// - "Enable For This Project" checkbox toggles the feature LIVE so the
//   developer can preview the Tools menu section and section cuts before
//   committing anything.
// - "Save Cross Section Config" merges the CrossSection__Config block into
//   project.json via the R2-first two-phase save (Worker SSOT, then Flask
//   mirror). The saved block captures the enabled flag plus the current
//   Advanced style values so projects load with the chosen appearance.
//
// INTEGRATION:
// - Call Na__UiFeature__InitializeCrossSectionDevControls(options) from
//   index.html after the UI controls are initialised.
// - options: { showToast }
// - The dev checkbox is synced from project.json by the index.html listener
//   for 'na-crosssection-config-loaded'.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.1.0 (ValeVision3D v2.99.58)
// - Hosted container support ({ container, getHostDocument }) for the combined
//   Cross Sections pop-out window: caches the enable checkbox directly so
//   SyncCrossSectionDevCheckbox works after popup adoption, and routes the
//   Save confirmation dialog into the popped-out window.
//
// 02-Oct-2026 - Version 1.0.1 (Cross Sections placeholder, v2.71.4)
// - The gate's DOM ids are naCrossSectionToolDev*. TrueVision's Cross
//   Sections placeholder panel (48) uses naCrossSectionDev*, and this app's
//   own ids give way so that file ports unchanged (K2 S4, DR-26).
//
// 14-Jul-2026 - Version 1.0.0
// - Initial implementation as part of the cross section tool.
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

    // MODULE IMPORTS | Cross Section System Logic
    // ------------------------------------------------------------
    import {
        Na__CrossSection__SetFeatureEnabled,
        Na__CrossSection__IsFeatureEnabled,
        Na__CrossSection__GetAppearance
    } from './Na__CrossSectionView__SystemLogic.js';
    // ------------------------------------------------------------

    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Element IDs
    // ------------------------------------------------------------
    // The ids are naCrossSectionToolDev*: naCrossSectionDev* belongs to the
    // Cross Sections drawing panel (48), whose ids are TrueVision's (K2 S4).
    const Na__SectDevMenu__ItemId      = 'naCrossSectionToolDevItem';        // <-- Dev menu list item container
    const Na__SectDevMenu__ToggleId    = 'naCrossSectionToolDevToggle';      // <-- Submenu open/close button
    const Na__SectDevMenu__PanelId     = 'naCrossSectionToolDevPanel';       // <-- Collapsible submenu panel
    const Na__SectDevMenu__EnableId    = 'naCrossSectionToolDevEnableCheck'; // <-- Enable-for-project checkbox
    const Na__SectDevMenu__SaveBtnId   = 'naCrossSectionToolDevSave';        // <-- Save Cross Section Config button
    // ------------------------------------------------------------

    // MODULE VARIABLES | Cached Controls (Safe Across Docked and Popped-Out Windows)
    // ------------------------------------------------------------
    let Na__SectDevMenu__EnableCheck = null;
    let Na__SectDevMenu__HostDocFn   = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Save Logic
// -----------------------------------------------------------------------------

    // FUNCTION | Save Cross Section Config to project.json — R2-First
    // ------------------------------------------------------------
    async function Na__SectDevMenu__SaveToProject(showToast) {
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

            // MERGE CROSS SECTION CONFIG | Enabled flag + current Advanced style
            const enabled    = Na__CrossSection__IsFeatureEnabled();
            const appearance = Na__CrossSection__GetAppearance();
            projectData.CrossSection__Config = {
                "CrossSection__Enabled"     : enabled,
                "CrossSection__FillColor"   : appearance.fillColor,
                "CrossSection__LineColor"   : appearance.lineColor,
                "CrossSection__LineWidthPx" : appearance.lineWidthPx
            };

            // SAVE | The whole record to the server (one write, a revision kept)
            await Na__AppUtils__SaveProjectJson(projectData, projectCode, showToast);

            console.log(`[CrossSectionDevMenu] Cross section config saved (enabled: ${enabled})`);
            if (showToast) showToast(`Cross section tool ${enabled ? 'enabled' : 'disabled'} for this project.`);
        } catch (error) {
            console.error('[CrossSectionDevMenu] Save failed:', error);
            if (showToast) showToast(`Save failed — ${error.message}`, true);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Sync the Dev Checkbox to an Enabled State
    // ------------------------------------------------------------
    function Na__UiFeature__SyncCrossSectionDevCheckbox(enabled) {
        const enableCheck = Na__SectDevMenu__EnableCheck || document.getElementById(Na__SectDevMenu__EnableId);
        if (enableCheck) enableCheck.checked = (enabled === true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Cross Section Dev Controls
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeCrossSectionDevControls({ container, getHostDocument, showToast } = {}) {
        if (!Na__DevGate__IsAuthoringEnabled()) return null;                 // <-- Dev menu only for app admins

        const hosted      = Boolean(container);
        const find        = (id) => (hosted ? container.querySelector('#' + id) : document.getElementById(id));
        const menuItem    = hosted ? null : document.getElementById(Na__SectDevMenu__ItemId);
        const toggleBtn   = hosted ? null : document.getElementById(Na__SectDevMenu__ToggleId);
        const panel       = hosted ? container : document.getElementById(Na__SectDevMenu__PanelId);
        const enableCheck = find(Na__SectDevMenu__EnableId);
        const saveBtn     = find(Na__SectDevMenu__SaveBtnId);

        if ((!hosted && !menuItem) || !enableCheck || !saveBtn) return null; // <-- Guard: DOM not ready

        Na__SectDevMenu__EnableCheck = enableCheck;
        Na__SectDevMenu__HostDocFn   = typeof getHostDocument === 'function' ? getHostDocument : null;

        if (!hosted) {
            menuItem.style.display = '';                                     // <-- Reveal the dev section
        }

        // SET INITIAL CHECKBOX STATE
        enableCheck.checked = Na__CrossSection__IsFeatureEnabled();

        // WIRE SUBMENU OPEN/CLOSE TOGGLE
        if (!hosted && toggleBtn && panel) {
            toggleBtn.addEventListener('click', () => {
                const isOpen = panel.classList.contains('is-open');
                panel.classList.toggle('is-open', !isOpen);
                toggleBtn.setAttribute('aria-expanded', String(!isOpen));
            });
        }

        // WIRE ENABLE CHECKBOX | Live preview toggle (no save)
        enableCheck.addEventListener('change', () => {
            Na__CrossSection__SetFeatureEnabled(enableCheck.checked);        // <-- State event reveals/hides the Tools section
        });

        // WIRE SAVE BUTTON
        saveBtn.addEventListener('click', async () => {
            const enabled = Na__CrossSection__IsFeatureEnabled();
            const dialog  = {
                title         : 'Save Cross Section Config?',
                message       : `This will ${enabled ? 'ENABLE' : 'DISABLE'} the cross section tool for this model in project.json (including the current section style).`,
                confirmLabel  : 'Save',
                isDestructive : false
            };
            const hostDoc   = (typeof Na__SectDevMenu__HostDocFn === 'function' ? Na__SectDevMenu__HostDocFn() : null)
                || (panel && panel.ownerDocument) || document;
            const confirmed = (hostDoc && hostDoc !== document)
                ? await Na__PresentationMode__DevMenu__Confirm(Object.assign({ hostDocument : hostDoc }, dialog))
                : await Na__AppUtils__ConfirmDialog__Show(dialog);
            if (!confirmed) return;

            await Na__SectDevMenu__SaveToProject(showToast);
        });

        return { sync : Na__UiFeature__SyncCrossSectionDevCheckbox };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Cross Section Dev Controls API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeCrossSectionDevControls,
        Na__UiFeature__SyncCrossSectionDevCheckbox
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
