// =============================================================================
// VALEVISION3D - FURNISHINGS - THE TOOLS & SETTINGS SECTION
// =============================================================================
//
// FILE       : Na__Furnishings__MenuSection__.js
// NAMESPACE  : Na__FurnMenu
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Tools & Settings > Furnishings: Show Furnishings and Transparency for everyone,
//              and for staff the Furnishings panel, which opens and shuts with the section
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - PEOPLE'S SECTION (Na__Entourage__MenuSection__.js), with the same access controls (D05).
// - TWO ROWS FOR EVERYONE, clients and phones included. The <li> carries data-na-client-menu.
// - THE FURNISHINGS PANEL OPENS AND SHUTS WITH THIS SECTION, FOR STAFF ON A COMPUTER OR TABLET, as
//   people's does (Adam, 06-Nov-2026, of the two panels before it: "Make it so the ... assets panels
//   always open when the menu section is unfolded ... ensure when the section in the menu is folded
//   the browser dissapears"). Closing Tools & Settings itself leaves the panel open.
// - EVERY VIEWER OPENS THE PROJECT AS IT WAS SAVED: the project's ShowByDefault and
//   DefaultTransparencyPercent. Moving the two rows changes this visit's view at once; for anyone
//   with the panel it is held in the project's object and lights Save Furnishings.
//
// INTEGRATION:
// - Loaded by ../Na__Furnishings__.js, and by nothing else.
// - Markup: #naFurnishingsMenuItem and its children in index.html.
// - @delegate: ../03__System__SceneLayer/Na__Furnishings__Runtime__.js
// - @delegate: ./Na__Furnishings__AssetBrowser__.js
// - @delegate: ./Na__Furnishings__PanelShell__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__MenuSection__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup Ids
    // ------------------------------------------------------------
    const Na__FurnMenu__ITEM_ID     = 'naFurnishingsMenuItem';
    const Na__FurnMenu__TOGGLE_ID   = 'naFurnishingsToggle';
    const Na__FurnMenu__PANEL_ID    = 'naFurnishingsPanel';
    const Na__FurnMenu__SHOW_ID     = 'naFurnishingsShowToggle';
    const Na__FurnMenu__SLIDER_ID   = 'naFurnishingsTransparencySlider';
    const Na__FurnMenu__VALUE_ID    = 'naFurnishingsTransparencyValue';
    const Na__FurnMenu__HUB_ID      = 'naFurnishingsAssetsPanel';              // <-- The Furnishings panel on the left (Na__Furnishings__AssetBrowser__.js)
    // ------------------------------------------------------------

    // MODULE VARIABLES | What Has Been Wired
    // ------------------------------------------------------------
    const Na__FurnMenu__State = {
        context : null,
        wired   : false,
        devDone : false,
        shell   : null,                                                        // <-- The panel's shell, once this person may place pieces: the panel follows the fold
        data    : null
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Where Every Viewer Starts, and Holding It for the Next Save
// -----------------------------------------------------------------------------

    // FUNCTION | Where Every Viewer Starts on This Project: as It Was Saved
    // ------------------------------------------------------------
    function Na__FurnMenu__StartingState(sceneData) {
        return {
            shown               : sceneData.Furnishings__SceneData__ShowByDefault !== false,
            transparencyPercent : sceneData.Furnishings__SceneData__DefaultTransparencyPercent || 0
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hold the Two Rows in the Project's Object, for the Next Save
    // ------------------------------------------------------------
    function Na__FurnMenu__HoldForSave(shown, transparencyPercent) {
        const data = Na__FurnMenu__State.data;
        const sceneData = data ? data.Na__FurnData__Current() : null;
        if (!sceneData) return;
        const percent = Math.round(transparencyPercent);
        if (sceneData.Furnishings__SceneData__ShowByDefault === shown && sceneData.Furnishings__SceneData__DefaultTransparencyPercent === percent) return;
        sceneData.Furnishings__SceneData__ShowByDefault              = shown;
        sceneData.Furnishings__SceneData__DefaultTransparencyPercent = percent;
        data.Na__FurnData__SetDirty(true);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Two Rows Everyone Gets
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Runtime, Started If Something Is Placed
    // ------------------------------------------------------------
    async function Na__FurnMenu__Runtime() {
        const door = await import('../Na__Furnishings__.js');
        await door.Na__Furnishings__EnsureStarted();
        return import('../03__System__SceneLayer/Na__Furnishings__Runtime__.js');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write the Slider's Words
    // ------------------------------------------------------------
    function Na__FurnMenu__WriteValue(percent) {
        const value = document.getElementById(Na__FurnMenu__VALUE_ID);
        if (value) value.textContent = Math.round(percent) + '%';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Wire the Section Once
    // ------------------------------------------------------------
    function Na__FurnMenu__Wire() {
        if (Na__FurnMenu__State.wired) return;
        const toggle = document.getElementById(Na__FurnMenu__TOGGLE_ID);
        const panel  = document.getElementById(Na__FurnMenu__PANEL_ID);
        const show   = document.getElementById(Na__FurnMenu__SHOW_ID);
        const slider = document.getElementById(Na__FurnMenu__SLIDER_ID);
        if (!toggle || !panel || !show || !slider) return;
        Na__FurnMenu__State.wired = true;

        toggle.addEventListener('click', () => {
            panel.classList.toggle('is-open');
            Na__FurnMenu__FollowFold();
        });

        show.addEventListener('change', async () => {
            const runtime = await Na__FurnMenu__Runtime();
            runtime.Na__FurnRun__SetShown(show.checked);
            Na__FurnMenu__HoldForSave(show.checked, Number(slider.value));
        });

        slider.addEventListener('input', async () => {
            const percent = Number(slider.value);
            Na__FurnMenu__WriteValue(percent);
            const runtime = await Na__FurnMenu__Runtime();
            runtime.Na__FurnRun__SetTransparency(percent);
        });
        slider.addEventListener('change', () => {
            Na__FurnMenu__HoldForSave(show.checked, Number(slider.value));
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Staff's Part: the Panel Follows the Fold
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get the Panel Ready for Staff Who May Place Pieces
    // ------------------------------------------------------------
    // The gate only decides what the page offers: the server decides what each save does.
    // ------------------------------------------------------------
    async function Na__FurnMenu__PrepareStaff() {
        if (Na__FurnMenu__State.devDone) return;
        const gate = await import('../../03__AppUtils/Na__AppUtils__DevGate__.js');
        if (!gate.Na__DevGate__CanCreateAssets()) return;
        if (Na__FurnMenu__State.devDone) return;
        Na__FurnMenu__State.devDone = true;

        const context = Na__FurnMenu__State.context;
        const data    = await import('../02__Core__Data/Na__Furnishings__SceneData__.js');
        const door    = await import('../Na__Furnishings__.js');
        await door.Na__Furnishings__EnsureStarted();                          // <-- The panel and the leave-site guard need the layer
        const shell = await import('./Na__Furnishings__PanelShell__.js');
        await shell.Na__FurnShell__Prepare(context);
        Na__FurnMenu__State.shell = shell;
        Na__FurnMenu__State.data  = data;
        window.addEventListener(shell.Na__FurnShell__CLOSED_EVENT, Na__FurnMenu__OnPanelClosed);
        window.addEventListener(shell.Na__FurnShell__OPENING_EVENT, Na__FurnMenu__OnPanelOpening);
        if (Na__FurnMenu__IsUnfolded()) Na__FurnMenu__OpenPanel();            // <-- Unfolded before this was ready
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Section Unfolded?
    // ------------------------------------------------------------
    function Na__FurnMenu__IsUnfolded() {
        const panel = document.getElementById(Na__FurnMenu__PANEL_ID);
        return !!(panel && panel.classList.contains('is-open'));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open the Panel on Assets
    // ------------------------------------------------------------
    async function Na__FurnMenu__OpenPanel() {
        const context = Na__FurnMenu__State.context;
        try {
            const door = await import('../Na__Furnishings__.js');
            await door.Na__Furnishings__EnsureStarted();
            const browser = await import('./Na__Furnishings__AssetBrowser__.js');
            await browser.Na__FurnCards__Open(context);
            if (!Na__FurnMenu__IsUnfolded()) browser.Na__FurnCards__Close();   // <-- Folded again while the library loaded
        } catch (error) {
            console.warn('[ValeVision3D Furnishings] The Furnishings panel could not open:', error);
            if (context && context.showToast) context.showToast('The Furnishings panel could not open: ' + (error && error.message), true);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Section Was Unfolded or Folded: the Panel Follows
    // ------------------------------------------------------------
    function Na__FurnMenu__FollowFold() {
        const shell = Na__FurnMenu__State.shell;
        if (!shell) return;
        if (Na__FurnMenu__IsUnfolded()) Na__FurnMenu__OpenPanel();
        else shell.Na__FurnShell__Close(Na__FurnMenu__HUB_ID);
    }
    // ------------------------------------------------------------


    // HANDLER | The Panel Closed: Its Section Folds
    // ------------------------------------------------------------
    function Na__FurnMenu__OnPanelClosed(event) {
        const detail = event.detail || {};
        if (detail.id !== Na__FurnMenu__HUB_ID) return;
        const panel = document.getElementById(Na__FurnMenu__PANEL_ID);
        if (panel) panel.classList.remove('is-open');
        const data = Na__FurnMenu__State.data;
        const context = Na__FurnMenu__State.context;
        if (data && data.Na__FurnData__IsDirty() && context && context.showToast) {
            context.showToast('Furnishings has unsaved changes. Unfold Furnishings in Tools & Settings to save them.', false);
        }
    }
    // ------------------------------------------------------------


    // HANDLER | The Panel Is Opening from Somewhere Else: Its Section Unfolds
    // ------------------------------------------------------------
    function Na__FurnMenu__OnPanelOpening(event) {
        const detail = event.detail || {};
        if (detail.owner !== 'furnishings' || detail.side !== 'left') return;
        const panel = document.getElementById(Na__FurnMenu__PANEL_ID);
        if (panel) panel.classList.add('is-open');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Show the Section, Set to Where This Project Starts
    // ------------------------------------------------------------
    function Na__FurnMenu__Show(context, starting) {
        Na__FurnMenu__State.context = context;
        const item = document.getElementById(Na__FurnMenu__ITEM_ID);
        if (!item) return false;                                               // <-- Markup absent: pieces still draw

        Na__FurnMenu__Wire();
        const show   = document.getElementById(Na__FurnMenu__SHOW_ID);
        const slider = document.getElementById(Na__FurnMenu__SLIDER_ID);
        if (show) show.checked = starting.shown;
        if (slider) slider.value = String(starting.transparencyPercent);
        Na__FurnMenu__WriteValue(starting.transparencyPercent);

        item.style.display = '';
        Na__FurnMenu__PrepareStaff().catch((error) => {
            console.warn('[ValeVision3D Furnishings] The staff panel could not be prepared:', error && error.message);
        });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide the Section, and Close Anything Opened from It
    // ------------------------------------------------------------
    function Na__FurnMenu__Hide() {
        const item = document.getElementById(Na__FurnMenu__ITEM_ID);
        if (item) item.style.display = 'none';
        const panel = document.getElementById(Na__FurnMenu__PANEL_ID);
        if (panel) panel.classList.remove('is-open');
        if (Na__FurnMenu__State.devDone) {
            import('./Na__Furnishings__PanelShell__.js').then((shell) => shell.Na__FurnShell__CloseAll()).catch(() => {});
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Menu Section API
    // ------------------------------------------------------------
    export {
        Na__FurnMenu__StartingState,
        Na__FurnMenu__Show,
        Na__FurnMenu__Hide
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
