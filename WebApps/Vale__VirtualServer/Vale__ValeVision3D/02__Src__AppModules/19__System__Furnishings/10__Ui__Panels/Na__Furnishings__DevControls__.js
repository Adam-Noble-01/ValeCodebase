// =============================================================================
// VALEVISION3D - FURNISHINGS - DEV TOOLS > ASSETS > FURNISHINGS
// =============================================================================
//
// FILE       : Na__Furnishings__DevControls__.js
// NAMESPACE  : Na__FurnDev
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The admin's part of Dev Tools > Assets: the project's switch, where viewers start,
//              and Remove All
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - THE GREYED ROW GOES LIVE. Adam, 05-Nov-2026: "have entourage, vegetation and furnishings as sub
//   sections (funiture assets to come) then each has a toggle". The armchair icon stays (F04).
// - PEOPLE'S DEV SECTION (Na__Entourage__DevControls__.js): the switch is the admin's off switch
//   (F08: on for every project unless saved off), the two start rows save at once, and Remove All asks
//   for the word first, because it is final.
// - AN AUTHOR'S ONLY: the door offers it to nobody else, so a client or an Employee never fetches it.
//
// INTEGRATION:
// - Markup: #naFurnishingsDevItem, #naFurnishingsDevToggle, #naFurnishingsDevEnable and
//   #naFurnishingsDevPanel in index.html, inside Dev Tools > Assets.
// - Started by ../Na__Furnishings__.js (Na__Furnishings__OfferDevSection).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__DevControls__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Furnishings' Data and Door, and the Assets Row
    // ------------------------------------------------------------
    import {
        Na__FurnData__LoadConfig,
        Na__FurnData__Current,
        Na__FurnData__SetDirty,
        Na__FurnData__Save
    } from '../02__Core__Data/Na__Furnishings__SceneData__.js';
    import { Na__Furnishings__IsActive, Na__Furnishings__SetEnabled, Na__Furnishings__RemoveAll } from '../Na__Furnishings__.js';
    import { Na__DevAssets__Initialize, Na__DevAssets__OPENED_EVENT } from '../../70__System__DevTools/Na__UiFeature__AssetsSection__DevControls__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup Ids, the Readout's Pace and the Word Remove All Asks For
    // ------------------------------------------------------------
    const Na__FurnDev__ITEM_ID     = 'naFurnishingsDevItem';
    const Na__FurnDev__TOGGLE_ID   = 'naFurnishingsDevToggle';
    const Na__FurnDev__ENABLE_ID   = 'naFurnishingsDevEnable';
    const Na__FurnDev__PANEL_ID    = 'naFurnishingsDevPanel';
    const Na__FurnDev__READOUT_MS  = 500;
    const Na__FurnDev__REMOVE_WORD = 'delete';
    // ------------------------------------------------------------

    // MODULE VARIABLES | Injected References and What Is Going On
    // ------------------------------------------------------------
    const Na__FurnDev__State = {
        context  : null,
        panel    : null,
        toggle   : null,
        enable   : null,
        config   : null,
        busy     : false,
        removing : false,
        readout  : 0
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Element, a Button and the Toast
    // ------------------------------------------------------------
    function Na__FurnDev__El(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    function Na__FurnDev__Button(text, modifierClass, onClick) {
        const button = Na__FurnDev__El('button', 'na-pm-dev__btn' + (modifierClass ? ' ' + modifierClass : ''), text);
        button.type = 'button';
        button.addEventListener('click', onClick);
        return button;
    }
    function Na__FurnDev__Toast(message, isError) {
        const context = Na__FurnDev__State.context;
        if (context && typeof context.showToast === 'function') context.showToast(message, isError === true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Save the Object, and Say What Happened
    // ------------------------------------------------------------
    async function Na__FurnDev__SaveAndSay(whatChanged) {
        Na__FurnData__SetDirty(true);
        const result = await Na__FurnData__Save();
        if (result && result.ok) {
            Na__FurnDev__Toast(whatChanged + ' Saved.', false);
        } else {
            Na__FurnDev__Toast(whatChanged + ' Not saved: ' + ((result && result.error) || 'the server did not answer') + '.', true);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Panel
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Words for the Live Numbers
    // ------------------------------------------------------------
    async function Na__FurnDev__WriteReadout() {
        const line = Na__FurnDev__State.panel ? Na__FurnDev__State.panel.querySelector('[data-na-furnishings="readout"]') : null;
        if (!line || !Na__Furnishings__IsActive()) return;
        const runtime = await import('../03__System__SceneLayer/Na__Furnishings__Runtime__.js');
        const layer = runtime.Na__FurnRun__GetLayer();
        if (!layer) return;
        const stats = layer.stats();
        line.textContent = stats.pieces + ' pieces (' + stats.drawn + ' drawn, ' + stats.loading + ' loading), ' + stats.templates + ' asset versions loaded.';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Switch on the Section's Row Says How Things Stand
    // ------------------------------------------------------------
    function Na__FurnDev__SyncSwitch() {
        const enable = Na__FurnDev__State.enable;
        if (!enable) return;
        if (!Na__FurnDev__State.busy) enable.checked = Na__Furnishings__IsActive();   // <-- While it is switching, the tick stays where the hand put it
        enable.disabled = Na__FurnDev__State.busy;
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch the Project On or Off
    // ------------------------------------------------------------
    async function Na__FurnDev__ToggleEnabled() {
        const turningOn = Na__FurnDev__State.enable.checked;
        Na__FurnDev__State.busy = true;
        Na__FurnDev__Render();
        try {
            const result = await Na__Furnishings__SetEnabled(turningOn);
            const words = turningOn ? 'Furnishings on: its menu is in Tools & Settings.' : 'Furnishings off for this project.';
            if (result && result.ok) {
                Na__FurnDev__Toast(words + ' Saved.', false);
            } else {
                Na__FurnDev__Toast(words + ' Not saved: ' + ((result && result.error) || 'the server did not answer') + '.', true);
            }
        } catch (error) {
            Na__FurnDev__Toast('Furnishings could not be switched: ' + (error && error.message), true);
        }
        Na__FurnDev__State.busy = false;
        Na__FurnDev__Render();
    }
    // ------------------------------------------------------------


    // FUNCTION | Delete Everything This Project Holds for Furnishings
    // ------------------------------------------------------------
    async function Na__FurnDev__RemoveAll() {
        Na__FurnDev__State.busy = true;
        Na__FurnDev__Render();
        try {
            const result = await Na__Furnishings__RemoveAll();
            if (result && result.ok) {
                Na__FurnDev__Toast('All furnishings removed from this project.', false);
                Na__FurnDev__State.removing = false;
            } else {
                Na__FurnDev__Toast('Nothing was removed: ' + ((result && result.error) || 'the server did not answer') + '.', true);
            }
        } catch (error) {
            Na__FurnDev__Toast('Nothing was removed: ' + (error && error.message), true);
        }
        Na__FurnDev__State.busy = false;
        Na__FurnDev__Render();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Where Viewers Start: the Two Rows
    // ------------------------------------------------------------
    function Na__FurnDev__AppendStartRows(panel, sceneData, busy) {
        panel.appendChild(Na__FurnDev__El('hr', 'na-dropdown-menu__panel-divider'));
        const showRow = Na__FurnDev__El('div', 'na-dropdown-menu__panel-row na-dropdown-menu__panel-row--toggle');
        showRow.appendChild(Na__FurnDev__El('span', 'na-dropdown-menu__panel-title', 'Start with furnishings showing'));
        const show = Na__FurnDev__El('input', 'na-dropdown-menu__checkbox');
        show.type = 'checkbox';
        show.id = 'naFurnishingsDevShowByDefault';
        show.checked = sceneData.Furnishings__SceneData__ShowByDefault !== false;
        show.disabled = busy;
        show.addEventListener('change', () => {
            sceneData.Furnishings__SceneData__ShowByDefault = show.checked;
            Na__FurnDev__SaveAndSay(show.checked ? 'Viewers start with furnishings showing.' : 'Viewers start with furnishings hidden.');
        });
        showRow.appendChild(show);
        panel.appendChild(showRow);

        const max = Na__FurnDev__State.config.Furnishings__Transparency__Config.Furnishings__Transparency__MaxPercent;
        panel.appendChild(Na__FurnDev__El('div', 'na-dropdown-menu__panel-title', 'Starting transparency'));
        const fadeRow = Na__FurnDev__El('div', 'na-dropdown-menu__panel-row');
        const fade = Na__FurnDev__El('input', 'na-dropdown-menu__slider');
        fade.type = 'range';
        fade.id = 'naFurnishingsDevDefaultTransparency';
        fade.min = '0';
        fade.max = String(max);
        fade.step = '1';
        fade.value = String(sceneData.Furnishings__SceneData__DefaultTransparencyPercent || 0);
        fade.disabled = busy;
        const fadeValue = Na__FurnDev__El('span', 'na-dropdown-menu__value', fade.value + '%');
        fade.addEventListener('input', () => { fadeValue.textContent = fade.value + '%'; });
        fade.addEventListener('change', () => {
            sceneData.Furnishings__SceneData__DefaultTransparencyPercent = Number(fade.value);
            Na__FurnDev__SaveAndSay('Viewers start at ' + fade.value + '% transparency.');
        });
        fadeRow.appendChild(fade);
        fadeRow.appendChild(fadeValue);
        panel.appendChild(fadeRow);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remove All: Asks for the Word First
    // ------------------------------------------------------------
    function Na__FurnDev__AppendRemoveRows(panel, busy) {
        panel.appendChild(Na__FurnDev__El('hr', 'na-dropdown-menu__panel-divider'));
        if (!Na__FurnDev__State.removing) {
            const row = Na__FurnDev__El('div', 'na-pm-dev__actions');
            const start = Na__FurnDev__Button('Remove All Furnishings...', '', () => {
                Na__FurnDev__State.removing = true;
                Na__FurnDev__Render();
            });
            start.id = 'naFurnishingsDevRemoveAll';
            start.disabled = busy;
            row.appendChild(start);
            panel.appendChild(row);
            return;
        }
        panel.appendChild(Na__FurnDev__El('p', 'na-fp-dev__empty', 'Every piece and setting goes from this project\'s file. Type ' + Na__FurnDev__REMOVE_WORD + ' to confirm.'));
        const word = Na__FurnDev__El('input', 'na-dropdown-menu__value-input');
        word.type = 'text';
        word.id = 'naFurnishingsDevRemoveWord';
        word.style.width = '100%';
        word.style.textAlign = 'left';
        panel.appendChild(word);
        const row = Na__FurnDev__El('div', 'na-pm-dev__actions');
        const confirm = Na__FurnDev__Button('Remove All', 'na-pm-dev__btn--primary', Na__FurnDev__RemoveAll);
        confirm.id = 'naFurnishingsDevRemoveConfirm';
        confirm.disabled = true;
        word.addEventListener('input', () => { confirm.disabled = busy || word.value.trim().toLowerCase() !== Na__FurnDev__REMOVE_WORD; });
        row.appendChild(confirm);
        row.appendChild(Na__FurnDev__Button('Cancel', '', () => {
            Na__FurnDev__State.removing = false;
            Na__FurnDev__Render();
        }));
        panel.appendChild(row);
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Panel
    // ------------------------------------------------------------
    function Na__FurnDev__Render() {
        const panel = Na__FurnDev__State.panel;
        if (!panel) return;
        Na__FurnDev__SyncSwitch();
        const isOn = Na__Furnishings__IsActive();
        const busy = Na__FurnDev__State.busy;
        const sceneData = Na__FurnData__Current();
        panel.innerHTML = '';
        panel.appendChild(Na__FurnDev__El('p', 'na-fp-dev__empty', isOn
            ? 'On for this project. Its menu is in Tools & Settings. Staff can place pieces, and clients see them once saved.'
            : 'Off for this project, for everyone. Nothing loads and nothing draws. Tick it to switch on.'));
        if (isOn && sceneData) {
            const readout = Na__FurnDev__El('p', 'na-fp-dev__empty');
            readout.setAttribute('data-na-furnishings', 'readout');
            panel.appendChild(readout);
            Na__FurnDev__WriteReadout();
            const limit = Na__FurnDev__State.config.Furnishings__DevTools__Config.Furnishings__DevTools__WarnAboveItems;
            if (sceneData.Furnishings__SceneData__Items.length > limit) {
                panel.appendChild(Na__FurnDev__El('p', 'na-fp-dev__empty', 'Over ' + limit + ' pieces are saved in this project\'s file, and other apps read that file.'));
            }
            Na__FurnDev__AppendStartRows(panel, sceneData, busy);
        }
        if (sceneData) Na__FurnDev__AppendRemoveRows(panel, busy);
    }
    // ------------------------------------------------------------


    // FUNCTION | Mount the Section
    // ------------------------------------------------------------
    async function Na__FurnDev__Initialize(context) {
        const menuItem = document.getElementById(Na__FurnDev__ITEM_ID);
        const toggle   = document.getElementById(Na__FurnDev__TOGGLE_ID);
        const enable   = document.getElementById(Na__FurnDev__ENABLE_ID);
        const panel    = document.getElementById(Na__FurnDev__PANEL_ID);
        if (!menuItem || !toggle || !enable || !panel) return false;           // <-- Markup absent: nothing to mount into
        Na__FurnDev__State.context = context;
        Na__FurnDev__State.panel   = panel;
        Na__FurnDev__State.toggle  = toggle;
        Na__FurnDev__State.enable  = enable;
        Na__FurnDev__State.config  = await Na__FurnData__LoadConfig();
        Na__DevAssets__Initialize();
        menuItem.style.display = '';                                           // <-- Reveal alongside the other assets
        toggle.addEventListener('click', () => {
            const isOpen = panel.classList.contains('is-open');
            panel.classList.toggle('is-open', !isOpen);
            toggle.setAttribute('aria-expanded', String(!isOpen));
            if (!isOpen) {
                Na__FurnDev__Render();                                         // <-- Rebuild on each open so the state is fresh
                Na__FurnDev__State.readout = window.setInterval(Na__FurnDev__WriteReadout, Na__FurnDev__READOUT_MS);
            } else {
                window.clearInterval(Na__FurnDev__State.readout);
            }
        });
        enable.addEventListener('change', Na__FurnDev__ToggleEnabled);
        window.addEventListener(Na__DevAssets__OPENED_EVENT, Na__FurnDev__SyncSwitch);
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Dev Controls API
    // ------------------------------------------------------------
    export {
        Na__FurnDev__Initialize
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
