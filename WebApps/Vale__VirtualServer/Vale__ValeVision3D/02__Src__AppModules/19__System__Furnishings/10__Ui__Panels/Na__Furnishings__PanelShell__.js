// =============================================================================
// VALEVISION3D - FURNISHINGS - PANEL SHELL
// =============================================================================
//
// FILE       : Na__Furnishings__PanelShell__.js
// NAMESPACE  : Na__FurnShell
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The Furnishings panel's frame: Save, Undo and Redo, one panel a side, and the
//              question before leaving with unsaved work
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - PEOPLE'S PANELS (Na__Entourage__PanelShell__.js), with the plants' classes, so the three systems
//   read as one family. Staff's only: nothing here loads for a client.
// - SAVE IS A BUTTON: red when changed, syncing, green. Every panel shows the same state.
// - CLOSING WITH UNSAVED CHANGES ASKS FIRST, with the browser's own question.
// - ONE PANEL A SIDE, WHOEVER OPENED IT. Every system's shell says when it opens a panel, so plants',
//   people's and furniture's panels never sit on top of each other.
//
// INTEGRATION:
// - Styles: the plants' stylesheet, for the shared classes, people's, for the right-click menu, and
//   ./Na__Furnishings__Styles__Panels__.css, all added to the page on first use.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.24)
// - Undo and redo are the 3D Model tab file's Undo and Redo tool keys
//   (Na__AppUtils__ModelTabKeys__), not letters written here. Same keys.
//
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__PanelShell__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Furnishings' Data and Keyboard Scope
    // ------------------------------------------------------------
    import {
        Na__FurnData__DIRTY_EVENT,
        Na__FurnData__IsDirty,
        Na__FurnData__SetDirty,
        Na__FurnData__Save,
        Na__FurnData__LoadConfig
    } from '../02__Core__Data/Na__Furnishings__SceneData__.js';
    import {
        Na__FurnHist__EVENT,
        Na__FurnHist__Reset,
        Na__FurnHist__Push,
        Na__FurnHist__Undo,
        Na__FurnHist__Redo,
        Na__FurnHist__CanUndo,
        Na__FurnHist__CanRedo
    } from '../02__Core__Data/Na__Furnishings__History__.js';
    import { Na__FurnRun__SyncItems, Na__FurnRun__GetSceneData } from '../03__System__SceneLayer/Na__Furnishings__Runtime__.js';
    import { Na__KeyScope__Is, Na__KeyScope__MODEL, Na__KeyScope__IsTypingTarget } from '../../03__AppUtils/Na__AppUtils__KeyScope__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Stylesheets, and How Long Saved Stays Green
    // ------------------------------------------------------------
    const Na__FurnShell__STYLE_URLS = [
        new URL('../../24__System__Vegetation/10__Ui__Panels/Na__Vegetation__Styles__Panels__.css', import.meta.url),
        new URL('../../23__System__Entourage/10__Ui__Panels/Na__Entourage__Styles__Panels__.css', import.meta.url),   // <-- The right-click menu is people's
        new URL('./Na__Furnishings__Styles__Panels__.css', import.meta.url)
    ];
    const Na__FurnShell__SAVED_MS       = 2000;
    const Na__FurnShell__OPENING_EVENT  = 'na-asset-panel-opening';            // <-- Every system's shell says and hears this: one panel a side
    const Na__FurnShell__CLOSED_EVENT   = 'na-furnishings-panel-closed';       // <-- detail { id, side }: the menu section folds when the panel on the left goes
    const Na__FurnShell__REPLACED_EVENT = 'na-furnishings-object-replaced';    // <-- An undo, a save's merge or a put back: a panel reads the object again
    const Na__FurnShell__OWNER          = 'furnishings';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Open Panels and the Buttons Showing Save State
    // ------------------------------------------------------------
    const Na__FurnShell__State = {
        context     : null,
        config      : null,
        prepared    : false,
        sceneData   : null,                                                    // <-- The object the undo steps belong to
        panels      : new Map(),                                               // <-- id -> { root, side, onClose, parts }
        saveButtons : new Set(),
        undoButtons : new Set(),
        redoButtons : new Set(),
        saving      : false,
        savedUntil  : 0,
        savedTimer  : 0
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Elements
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Make an Element
    // ------------------------------------------------------------
    function Na__FurnShell__El(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make a Small Button
    // ------------------------------------------------------------
    function Na__FurnShell__Button(text, className, onClick, title) {
        const button = Na__FurnShell__El('button', 'na-veg-btn' + (className ? ' ' + className : ''), text);
        button.type = 'button';
        if (title) button.title = title;
        if (onClick) button.addEventListener('click', onClick);
        return button;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Saving
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Say What the Save Buttons Should Say
    // ------------------------------------------------------------
    function Na__FurnShell__PaintSave() {
        const state = Na__FurnShell__State;
        const dirty = Na__FurnData__IsDirty();
        const saved = !dirty && Date.now() < state.savedUntil;
        state.saveButtons.forEach((button) => {
            button.classList.toggle('na-veg-save--dirty', dirty && !state.saving);
            button.classList.toggle('na-veg-save--saving', state.saving);
            button.classList.toggle('na-veg-save--saved', saved && !state.saving);
            button.disabled = state.saving || (!dirty && !saved);
            button.textContent = state.saving ? 'Saving...' : (saved ? 'Saved' : 'Save Furnishings');
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Save the Project's Furnishings
    // ------------------------------------------------------------
    async function Na__FurnShell__Save() {
        const state = Na__FurnShell__State;
        if (state.saving) return false;
        state.saving = true;
        Na__FurnShell__PaintSave();
        const result = await Na__FurnData__Save();
        state.saving = false;
        const saved = !!(result && result.ok);
        if (saved) {
            state.savedUntil = Date.now() + Na__FurnShell__SAVED_MS;
            window.clearTimeout(state.savedTimer);
            state.savedTimer = window.setTimeout(Na__FurnShell__PaintSave, Na__FurnShell__SAVED_MS + 20);
            if (result.merged) await Na__FurnShell__AfterReplaced();
            const counts = result.counts || {};
            if (!result.approvedNow && (counts.added || counts.changed || counts.removed)) {
                Na__FurnShell__Toast('Saved. An admin will approve it before clients see it.', false);   // <-- Only with the API's NA_STAFF_SAVES_GO_STRAIGHT_IN off
            }
        } else {
            Na__FurnShell__Toast('Furnishings not saved: ' + ((result && result.error) || 'the server did not answer') + '.', true);
        }
        Na__FurnShell__PaintSave();
        return saved;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Object Has Been Replaced from the Server: Bring Everything into Line
    // ------------------------------------------------------------
    // Somebody else's work came back with a save, or a put back has landed. The undo steps are of
    // something that is no longer so, and an undo would quietly undo somebody else.
    // ------------------------------------------------------------
    async function Na__FurnShell__AfterReplaced() {
        const state = Na__FurnShell__State;
        if (state.config) Na__FurnHist__Reset(Na__FurnRun__GetSceneData(), state.config.Furnishings__DevTools__Config.Furnishings__DevTools__UndoDepth);
        await Na__FurnRun__SyncItems();
        window.dispatchEvent(new CustomEvent(Na__FurnShell__REPLACED_EVENT));
    }
    // ------------------------------------------------------------


    // FUNCTION | A Save Furnishings Button
    // ------------------------------------------------------------
    function Na__FurnShell__MakeSaveButton() {
        const button = Na__FurnShell__Button('Save Furnishings', 'na-veg-save', Na__FurnShell__Save, 'Saves your changes in this project, for everyone, clients included, with Show Furnishings and Transparency as everyone will open it. Your name and the time are kept on each piece you add');
        Na__FurnShell__State.saveButtons.add(button);
        Na__FurnShell__PaintSave();
        return button;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Object Changed: Say So Everywhere
    // ------------------------------------------------------------
    function Na__FurnShell__MarkChanged() {
        Na__FurnData__SetDirty(true);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Undo and Redo
// -----------------------------------------------------------------------------

    // FUNCTION | One Step Back or Forward, and Bring the Picture into Line
    // ------------------------------------------------------------
    async function Na__FurnShell__StepHistory(forward) {
        const moved = forward ? Na__FurnHist__Redo() : Na__FurnHist__Undo();
        if (!moved) return false;
        Na__FurnShell__MarkChanged();
        await Na__FurnRun__SyncItems();
        window.dispatchEvent(new CustomEvent(Na__FurnShell__REPLACED_EVENT));
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Grey the Buttons When There Is Nothing to Do
    // ------------------------------------------------------------
    function Na__FurnShell__PaintHistory() {
        Na__FurnShell__State.undoButtons.forEach((button) => { button.disabled = !Na__FurnHist__CanUndo(); });
        Na__FurnShell__State.redoButtons.forEach((button) => { button.disabled = !Na__FurnHist__CanRedo(); });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Undo and Redo Keys, While a Panel Is Open on the 3D Model Tab
    // ------------------------------------------------------------
    function Na__FurnShell__OnKeyDown(event) {
        if (Na__FurnShell__State.panels.size === 0 || event.defaultPrevented) return;
        if (!Na__KeyScope__Is(Na__KeyScope__MODEL)) return;
        if (Na__KeyScope__IsTypingTarget(event.target)) return;
        const redo = Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Redo);                  // <-- The 3D Model tab file's Redo keys
        const undo = !redo && Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Undo);         // <-- and its Undo key
        if (!undo && !redo) return;
        event.preventDefault();
        event.stopPropagation();
        Na__FurnShell__StepHistory(redo);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Panel
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Panel on the Right Means Work on the Model: Shut Tools & Settings
    // ------------------------------------------------------------
    function Na__FurnShell__ShutToolsMenu() {
        const menu = document.getElementById('naToolsMenu');
        if (menu && menu.open) menu.open = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Panel Open?
    // ------------------------------------------------------------
    function Na__FurnShell__IsOpen(id) {
        return Na__FurnShell__State.panels.has(id);
    }
    // ------------------------------------------------------------


    // FUNCTION | Close a Panel
    // ------------------------------------------------------------
    function Na__FurnShell__Close(id) {
        const entry = Na__FurnShell__State.panels.get(id);
        if (!entry) return;
        Na__FurnShell__State.panels.delete(id);
        entry.root.querySelectorAll('.na-veg-save').forEach((button) => Na__FurnShell__State.saveButtons.delete(button));
        entry.root.querySelectorAll('.na-veg-undo').forEach((button) => Na__FurnShell__State.undoButtons.delete(button));
        entry.root.querySelectorAll('.na-veg-redo').forEach((button) => Na__FurnShell__State.redoButtons.delete(button));
        entry.root.remove();
        if (entry.onClose) entry.onClose();
        window.dispatchEvent(new CustomEvent(Na__FurnShell__CLOSED_EVENT, { detail : { id, side : entry.side } }));
    }
    // ------------------------------------------------------------


    // FUNCTION | Close Every Panel
    // ------------------------------------------------------------
    function Na__FurnShell__CloseAll() {
        Array.from(Na__FurnShell__State.panels.keys()).forEach(Na__FurnShell__Close);
    }
    // ------------------------------------------------------------


    // HANDLER | Another System Is Opening a Panel on a Side
    // ------------------------------------------------------------
    function Na__FurnShell__OnOtherOpening(event) {
        const detail = event.detail || {};
        if (detail.owner === Na__FurnShell__OWNER) return;
        Na__FurnShell__State.panels.forEach((entry, id) => {
            if (entry.side === detail.side) Na__FurnShell__Close(id);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Open a Panel
    // ------------------------------------------------------------
    // options: { id, title, side : 'left' | 'right', width, onClose, icon, hub }
    // Returns { root, head, body, foot }, or the open one's if it is already up.
    // ------------------------------------------------------------
    function Na__FurnShell__Open(options) {
        const state = Na__FurnShell__State;
        if (state.panels.has(options.id)) return state.panels.get(options.id).parts;

        // ONE PANEL A SIDE | They would sit on top of each other
        state.panels.forEach((entry, id) => {
            if (entry.side === options.side) Na__FurnShell__Close(id);
        });
        window.dispatchEvent(new CustomEvent(Na__FurnShell__OPENING_EVENT, { detail : { side : options.side, owner : Na__FurnShell__OWNER } }));

        const root = Na__FurnShell__El('aside', 'na-veg-panel na-veg-panel--' + options.side + (options.hub ? ' na-veg-panel--hub' : ''));
        root.id = options.id;
        if (options.width) root.style.width = options.width + 'px';

        const head  = Na__FurnShell__El('div', 'na-veg-panel__head');
        const title = Na__FurnShell__El('button', 'na-veg-panel__title');
        if (options.icon) title.appendChild(options.icon);
        title.appendChild(Na__FurnShell__El('span', '', options.title));
        title.type  = 'button';
        title.title = 'Fold this panel away';
        title.addEventListener('click', () => root.classList.toggle('na-veg-panel--folded'));
        head.appendChild(title);
        head.appendChild(Na__FurnShell__Button('Close', 'na-veg-btn--plain', () => Na__FurnShell__Close(options.id)));
        root.appendChild(head);

        const body = Na__FurnShell__El('div', 'na-veg-panel__scroll');
        root.appendChild(body);

        const foot = Na__FurnShell__El('div', 'na-veg-panel__foot');
        const undo = Na__FurnShell__Button('Undo', 'na-veg-undo', () => Na__FurnShell__StepHistory(false), 'Ctrl+Z');
        const redo = Na__FurnShell__Button('Redo', 'na-veg-redo', () => Na__FurnShell__StepHistory(true), 'Ctrl+Y');
        state.undoButtons.add(undo);
        state.redoButtons.add(redo);
        foot.appendChild(undo);
        foot.appendChild(redo);
        foot.appendChild(Na__FurnShell__MakeSaveButton());
        root.appendChild(foot);

        document.body.appendChild(root);
        const parts = { root, head, body, foot };
        state.panels.set(options.id, { root, side : options.side, onClose : options.onClose, parts });
        if (options.side === 'right') Na__FurnShell__ShutToolsMenu();            // <-- The left one came from the menu, which stays as it is
        Na__FurnShell__PaintHistory();
        return parts;
    }
    // ------------------------------------------------------------


    // FUNCTION | Say Something to Whoever Is Working
    // ------------------------------------------------------------
    function Na__FurnShell__Toast(message, isError) {
        const context = Na__FurnShell__State.context;
        if (context && typeof context.showToast === 'function') context.showToast(message, isError === true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Remember How Things Stand, Just Before a Change
    // ------------------------------------------------------------
    function Na__FurnShell__BeforeChange(label) {
        Na__FurnHist__Push(label);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Config, Once Prepared
    // ------------------------------------------------------------
    function Na__FurnShell__Config() {
        return Na__FurnShell__State.config;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Everything Ready, Once
    // ------------------------------------------------------------
    async function Na__FurnShell__Prepare(context) {
        const state = Na__FurnShell__State;
        state.context = context;
        if (!state.config) state.config = await Na__FurnData__LoadConfig();

        // A NEW OBJECT, A NEW HISTORY | After Remove All and Switch On, the old steps belong to nothing
        const sceneData = Na__FurnRun__GetSceneData();
        if (state.prepared && sceneData !== state.sceneData) {
            state.sceneData = sceneData;
            Na__FurnHist__Reset(sceneData, state.config.Furnishings__DevTools__Config.Furnishings__DevTools__UndoDepth);
        }
        if (state.prepared) return;
        state.prepared  = true;
        state.sceneData = sceneData;

        Na__FurnShell__STYLE_URLS.forEach((url) => {
            if (document.querySelector('link[href="' + url.href + '"]')) return;
            const link = document.createElement('link');
            link.rel  = 'stylesheet';
            link.href = url.href;
            document.head.appendChild(link);
        });

        Na__FurnHist__Reset(sceneData, state.config.Furnishings__DevTools__Config.Furnishings__DevTools__UndoDepth);

        window.addEventListener(Na__FurnData__DIRTY_EVENT, Na__FurnShell__PaintSave);
        window.addEventListener(Na__FurnHist__EVENT, Na__FurnShell__PaintHistory);
        window.addEventListener(Na__FurnShell__OPENING_EVENT, Na__FurnShell__OnOtherOpening);
        window.addEventListener('keydown', Na__FurnShell__OnKeyDown, true);    // <-- Capture: before the 3D tab's own keys
        window.addEventListener('beforeunload', (event) => {
            if (!Na__FurnData__IsDirty()) return;
            event.preventDefault();
            event.returnValue = '';                                            // <-- The browser's own leave-site question
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Panel Shell API
    // ------------------------------------------------------------
    export {
        Na__FurnShell__OPENING_EVENT,
        Na__FurnShell__CLOSED_EVENT,
        Na__FurnShell__REPLACED_EVENT,
        Na__FurnShell__El,
        Na__FurnShell__Button,
        Na__FurnShell__MakeSaveButton,
        Na__FurnShell__Save,
        Na__FurnShell__AfterReplaced,
        Na__FurnShell__MarkChanged,
        Na__FurnShell__StepHistory,
        Na__FurnShell__IsOpen,
        Na__FurnShell__Close,
        Na__FurnShell__CloseAll,
        Na__FurnShell__Open,
        Na__FurnShell__Toast,
        Na__FurnShell__BeforeChange,
        Na__FurnShell__Config,
        Na__FurnShell__Prepare
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
