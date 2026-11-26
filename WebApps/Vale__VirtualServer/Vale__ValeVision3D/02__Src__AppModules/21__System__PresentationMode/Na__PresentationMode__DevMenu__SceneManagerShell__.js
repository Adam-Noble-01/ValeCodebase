// =============================================================================
// VALEVISION3D - PRESENTATION MODE - SCENE MANAGER PANEL SHELL
// =============================================================================
//
// FILE       : Na__PresentationMode__DevMenu__SceneManagerShell__.js
// NAMESPACE  : Na__PmShell
// MODULE     : PresentationMode - Dev Menu Scene Manager Shell
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The Presentation Mode Scenes editor's own panel, docked on the
//              left: a head with the title, the scene count and Close, a bar
//              with the main action and the save state, and one scroll
// CREATED    : 26-Nov-2026
//
// DESCRIPTION:
// - Adam, 26-Nov-2026: "Take screenshots of the dev menu presentation scene
//   manager, it really sucks badly take a look, its a mess, make the UI more
//   usable". The editor lived inside the Dev Tools list: 300 px scaled by
//   1.2, between fifteen other sections, scrolling inside the list's own
//   scroll, with its Name field running 51 px past the edge.
// - THE PANEL IS THE EDITOR'S, NOT THE MENU'S. Initialize moves the static
//   #naPmDevEditorPanel out of the Dev Tools list into an aside of its own,
//   so document.getElementById still finds it and the editor's modules keep
//   working on the same element. The Dev Tools row stays as its switch.
// - ONE PANEL A SIDE. Opening says so on na-asset-panel-opening, as the
//   Vegetation, Entourage and Furnishings panels do, so theirs close; one of
//   theirs opening on the left closes this one.
// - OPENING SHUTS THE DEV TOOLS LIST, which drops over the same corner. The
//   panel stays open while the carousel and the model are used.
// - THE SAVE STATE IS A WORD IN THE BAR, never a paragraph: Saving..., All
//   changes saved, or Not saved in red. How the panel works is in the (i)
//   beside it (the design principle of 26-Nov-2026: no overwhelming notes).
// - The look is the asset panels' (white, Vale navy, 13 px Open Sans), from
//   ./Na__PresentationMode__Styles__SceneManager__.css, added on the first
//   Initialize, which only an app admin's page ever runs.
//
// INTEGRATION:
// - Driven by Na__PresentationMode__DevMenu__SceneEditor.js only.
// - The (i) is the placed assets' shared one, Na__SceneInfo__Tip.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 26-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.4)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The (i) and Its Tooltip
    // @delegate: ../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js
    // ------------------------------------------------------------
    import { Na__SceneInfo__Tip } from '../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Ids, Events and the Stylesheet
    // ------------------------------------------------------------
    const Na__PmShell__ROOT_ID       = 'naPmSceneManager';
    const Na__PmShell__DEV_MENU_ID   = 'naDevToolsMenu';                       // <-- The Dev Tools <details> in index.html
    const Na__PmShell__OPENING_EVENT = 'na-asset-panel-opening';               // <-- Every left or right panel says and hears this
    const Na__PmShell__OWNER         = 'presentation-scenes';
    const Na__PmShell__SIDE          = 'left';
    const Na__PmShell__STYLE_URL     = new URL('./Na__PresentationMode__Styles__SceneManager__.css', import.meta.url);
    const Na__PmShell__STATUS_WORDS  = {
        idle    : 'All changes saved',
        saved   : 'All changes saved',
        pending : 'Saving...',
        saving  : 'Saving...',
        failed  : 'Not saved'
    };
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Panel's Parts
    // ------------------------------------------------------------
    const Na__PmShell__State = {
        root    : null,
        panel   : null,                                                        // <-- #naPmDevEditorPanel, moved in here
        toggle  : null,                                                        // <-- The Dev Tools row that opens it
        count   : null,
        status  : null,
        barMain : null,
        onClose : null
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Elements
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Make an Element
    // ------------------------------------------------------------
    function Na__PmShell__El(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Add the Panel's Stylesheet, Once
    // ------------------------------------------------------------
    function Na__PmShell__AddStyles() {
        if (document.querySelector('link[href="' + Na__PmShell__STYLE_URL.href + '"]')) return;
        const link = document.createElement('link');
        link.rel  = 'stylesheet';
        link.href = Na__PmShell__STYLE_URL.href;
        document.head.appendChild(link);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Open and Close
// -----------------------------------------------------------------------------

    // FUNCTION | Is the Panel Open?
    // ------------------------------------------------------------
    function Na__PmShell__IsOpen() {
        const root = Na__PmShell__State.root;
        return Boolean(root && !root.hidden);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Panel
    // ------------------------------------------------------------
    // Says so first, so a placed-assets panel on the left closes before this
    // one appears over it, then shuts the Dev Tools list that opened it.
    // ------------------------------------------------------------
    function Na__PmShell__Open() {
        const state = Na__PmShell__State;
        if (!state.root || Na__PmShell__IsOpen()) return;

        window.dispatchEvent(new CustomEvent(Na__PmShell__OPENING_EVENT, {
            detail : { side : Na__PmShell__SIDE, owner : Na__PmShell__OWNER }
        }));

        state.root.hidden = false;
        state.root.classList.remove('na-pm-manager--folded');                 // <-- Always opens unfolded
        if (state.panel)  state.panel.classList.add('is-open');               // <-- The editor reads this as "rendered"
        if (state.toggle) state.toggle.setAttribute('aria-expanded', 'true');

        const devMenu = document.getElementById(Na__PmShell__DEV_MENU_ID);
        if (devMenu && devMenu.open) devMenu.open = false;                     // <-- Its list drops over this corner
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Panel
    // ------------------------------------------------------------
    function Na__PmShell__Close() {
        const state = Na__PmShell__State;
        if (!Na__PmShell__IsOpen()) return;

        state.root.hidden = true;
        if (state.panel)  state.panel.classList.remove('is-open');
        if (state.toggle) state.toggle.setAttribute('aria-expanded', 'false');
        if (typeof state.onClose === 'function') state.onClose();             // <-- The editor writes anything still waiting
    }
    // ------------------------------------------------------------


    // HANDLER | Another Panel Is Opening on a Side
    // ------------------------------------------------------------
    function Na__PmShell__OnOtherOpening(event) {
        const detail = event.detail || {};
        if (detail.owner === Na__PmShell__OWNER) return;
        if (detail.side === Na__PmShell__SIDE) Na__PmShell__Close();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | What the Head and the Bar Say
// -----------------------------------------------------------------------------

    // FUNCTION | Show How Many Scenes the Project Has
    // ------------------------------------------------------------
    function Na__PmShell__SetCount(sceneCount) {
        const count = Na__PmShell__State.count;
        if (!count) return;
        const n = Number.isFinite(sceneCount) ? sceneCount : 0;
        count.textContent = n === 0 ? 'No scenes' : (n === 1 ? '1 scene' : n + ' scenes');
    }
    // ------------------------------------------------------------


    // FUNCTION | Show the Save State
    // ------------------------------------------------------------
    // state : 'idle' | 'pending' | 'saving' | 'saved' | 'failed'
    // ------------------------------------------------------------
    function Na__PmShell__SetStatus(state) {
        const status = Na__PmShell__State.status;
        if (!status) return;
        const word = Na__PmShell__STATUS_WORDS[state] || Na__PmShell__STATUS_WORDS.idle;
        status.textContent = word;
        status.classList.toggle('is-saving', state === 'pending' || state === 'saving');
        status.classList.toggle('is-failed', state === 'failed');
        status.title = state === 'failed'
            ? 'The last change did not reach the project. The message that came up says why; make the change again to retry.'
            : '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Panel and Move the Editor Into It
    // ------------------------------------------------------------
    // options : { panel, toggleButton, title, infoText, onClose }
    // Returns { root, barMain, scroll }, or the parts already built.
    // ------------------------------------------------------------
    function Na__PmShell__Initialize(options) {
        const state = Na__PmShell__State;
        const opts  = options || {};
        if (state.root) return { root : state.root, barMain : state.barMain, scroll : state.root.querySelector('.na-pm-manager__scroll') };
        if (!opts.panel) return null;

        Na__PmShell__AddStyles();

        const root = Na__PmShell__El('aside', 'na-pm-manager');
        root.id     = Na__PmShell__ROOT_ID;
        root.hidden = true;
        root.setAttribute('aria-label', opts.title || 'Presentation Mode Scenes');

        // HEAD | The title folds the panel to its head, as the asset panels' do
        const head  = Na__PmShell__El('div', 'na-pm-manager__head');
        const title = Na__PmShell__El('button', 'na-pm-manager__title', opts.title || 'Presentation Mode Scenes');
        title.type  = 'button';
        title.title = 'Fold this panel to its title';
        title.addEventListener('click', () => root.classList.toggle('na-pm-manager--folded'));
        head.appendChild(title);

        state.count = Na__PmShell__El('span', 'na-pm-manager__count');
        head.appendChild(state.count);

        const close = Na__PmShell__El('button', 'na-pm-manager__close', 'Close');
        close.type  = 'button';
        close.title = 'Close this panel. Everything in it is already saved.';
        close.addEventListener('click', Na__PmShell__Close);
        head.appendChild(close);
        root.appendChild(head);

        // BAR | The editor's main action on the left, the save state and the (i) on the right
        const bar = Na__PmShell__El('div', 'na-pm-manager__bar');
        state.barMain = Na__PmShell__El('div', 'na-pm-manager__bar-main');
        bar.appendChild(state.barMain);

        state.status = Na__PmShell__El('span', 'na-pm-manager__status');
        state.status.setAttribute('role', 'status');
        state.status.setAttribute('aria-live', 'polite');
        bar.appendChild(state.status);

        if (opts.infoText) bar.appendChild(Na__SceneInfo__Tip(opts.infoText, 'How the Presentation Mode Scenes panel works'));
        root.appendChild(bar);

        // SCROLL | The one scroll; the editor's own element moves in here
        const scroll = Na__PmShell__El('div', 'na-pm-manager__scroll');
        scroll.appendChild(opts.panel);                                        // <-- Out of the Dev Tools list, same element
        opts.panel.classList.remove('is-open');
        root.appendChild(scroll);

        document.body.appendChild(root);

        state.root    = root;
        state.panel   = opts.panel;
        state.toggle  = opts.toggleButton || null;
        state.onClose = opts.onClose || null;

        Na__PmShell__SetStatus('idle');
        window.addEventListener(Na__PmShell__OPENING_EVENT, Na__PmShell__OnOtherOpening);

        return { root, barMain : state.barMain, scroll };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Manager Shell API
    // ------------------------------------------------------------
    export {
        Na__PmShell__Initialize,
        Na__PmShell__Open,
        Na__PmShell__Close,
        Na__PmShell__IsOpen,
        Na__PmShell__SetCount,
        Na__PmShell__SetStatus
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
