// =============================================================================
// VALEVISION DETAIL LIBRARY - UI TIP
// =============================================================================
//
// FILE       : Na__DetailLibrary__UiTip__.js
// NAMESPACE  : Na__DlTip
// MODULE     : AppUtils - Hover Tips and the (i)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The one small hover tip of the Detail Library's icon buttons
//              (name, key, instructions) and the (i) that holds a section's
//              standing notes
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - WHY. Adam, 02-Dec-2026: "let create a bunch of good graphical icons and ui
//   elements for this app and upgrade it"; and his design principle of
//   26-Nov-2026: "no overwhelming notes in the UI, info is tghere if you need it
//   by hoveer over intuitivie tooltips".
// - PORTED, not imported, from ValeVision 3D's
//   51__System__LayoutEditor/40__Ui__Panels/Na__LayoutEditor__ToolTip__.js
//   (0.0.2), the look and rests IdeaSpace's (v0.0.44): one navy tip, shown when
//   the pointer RESTS on a button, gone when it moves on or presses.
// - TWO STEPS. The name and its key after a short rest (NAME_DELAY_MS), the
//   instructions after 650 ms more (HELP_DELAY_MS); moving straight from one
//   button to the next shows the next tip at once (WARM_MS). A keyboard focus
//   shows it whole; Escape, a scroll and the window losing focus hide it.
// - NO BUTTON SHOWS TWO TIPS: Attach removes the element's title attribute;
//   aria-label keeps the name for screen readers and anything that finds a
//   button by its name.
// - Na__DlTip__FromTitle splits a title written as "Name (Key): what it does".
// - THE (i). Na__DlTip__Info builds the small (i) a section heading carries;
//   its tip is this same tip, kept inside the window, so the right dock's
//   scrolling never clips it.
// - ANY WINDOW. A button that lives in a pop-out window (the Assembly
//   Outliner's) shows its tip in that window: the tip is made in the
//   button's own document, placed by that window's size, and that window's
//   Escape, scroll and blur hide it.
//
// INTEGRATION:
// - Used by every module that builds a viewer control, and by the gallery.
//   Looks in Na__DetailLibrary__Styles__UiIcons__.css, linked on first use by
//   Na__DetailLibrary__UiIcons__.js (a pop-out window copies the page's
//   stylesheets when it opens).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Version 0.0.2 (Detail Library v0.7.12)
// - Tips work in a pop-out window: made in the button's own document, kept
//   inside that window, hidden by that window's Escape, scroll and blur.
//
// 02-Dec-2026 - Version 0.0.1 (Detail Library v0.5.1)
// - Initial port: Attach, Set, Hide, FromTitle, Info and SetInfo.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Icons (the (i) and the Stylesheet)
    // ------------------------------------------------------------
    import { Na__DlIcon__Make, Na__DlIcon__AddStyles } from './Na__DetailLibrary__UiIcons__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Rests, in Milliseconds
    // ------------------------------------------------------------
    const Na__DlTip__NAME_DELAY_MS = 350;                                        // <-- The rest before the name and key show: never while passing over
    const Na__DlTip__HELP_DELAY_MS = 650;                                        // <-- Then the instructions: IdeaSpace's TIP_DELAY_MS
    const Na__DlTip__WARM_MS       = 450;                                        // <-- A tip shown this recently: the next button's shows at once
    const Na__DlTip__GAP_PX        = 8;                                          // <-- Between the element and its tip
    const Na__DlTip__EDGE_PX       = 8;                                          // <-- Kept from the window's edges
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | What Each Element Says, and the One Tip on Screen
    // ------------------------------------------------------------
    const Na__DlTip__Content  = new WeakMap();                                   // <-- element -> { Title, Key, Help } or a function returning one
    let Na__DlTip__Element    = null;                                            // <-- The tip's element, while one is up
    let Na__DlTip__Owner      = null;                                            // <-- The element it belongs to
    let Na__DlTip__NameTimer  = 0;
    let Na__DlTip__HelpTimer  = 0;
    let Na__DlTip__LastHideMs = -Infinity;
    const Na__DlTip__Wired    = new WeakSet();                                   // <-- Windows whose Escape, scroll and blur already hide the tip
    let Na__DlTip__InfoCount  = 0;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | What an Element Says Now
    // ------------------------------------------------------------
    function Na__DlTip__Read(element) {
        const held = Na__DlTip__Content.get(element);
        const what = (typeof held === 'function') ? held() : held;
        if (!what || !what.Title) return null;
        return { Title : String(what.Title), Key : what.Key ? String(what.Key) : '', Help : what.Help ? String(what.Help) : '' };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clear Both Timers
    // ------------------------------------------------------------
    function Na__DlTip__ClearTimers() {
        window.clearTimeout(Na__DlTip__NameTimer);
        window.clearTimeout(Na__DlTip__HelpTimer);
        Na__DlTip__NameTimer = Na__DlTip__HelpTimer = 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Window an Element Lives In (This Page's, or a Pop-Out's)
    // ------------------------------------------------------------
    function Na__DlTip__ViewOf(element) {
        const doc = element && element.ownerDocument;
        return (doc && doc.defaultView) || window;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Place the Tip Beside Its Element, Inside the Window
    // ------------------------------------------------------------
    // Below the element, above it when there is no room below; centred on it,
    // kept off the edges of the window the element is in.
    // ------------------------------------------------------------
    function Na__DlTip__Place() {
        const tip = Na__DlTip__Element;
        if (!tip || !Na__DlTip__Owner) return;
        const view  = Na__DlTip__ViewOf(Na__DlTip__Owner);
        const box   = Na__DlTip__Owner.getBoundingClientRect();
        const width = tip.offsetWidth;
        const tall  = tip.offsetHeight;
        const left  = Math.max(Na__DlTip__EDGE_PX, Math.min(view.innerWidth - width - Na__DlTip__EDGE_PX, box.left + box.width / 2 - width / 2));
        const below = box.bottom + Na__DlTip__GAP_PX;
        const top   = (below + tall <= view.innerHeight - Na__DlTip__EDGE_PX) ? below : Math.max(Na__DlTip__EDGE_PX, box.top - Na__DlTip__GAP_PX - tall);
        tip.style.left = Math.round(left) + 'px';
        tip.style.top  = Math.round(top) + 'px';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write the Tip's Words (the Help Only Once Asked For)
    // ------------------------------------------------------------
    function Na__DlTip__Fill(tip, what, withHelp) {
        const doc = tip.ownerDocument || document;
        while (tip.firstChild) tip.removeChild(tip.firstChild);
        const head = doc.createElement('div');
        head.className = 'na-dl-tip__head';
        const name = doc.createElement('span');
        name.className   = 'na-dl-tip__name';
        name.textContent = what.Title;
        head.appendChild(name);
        if (what.Key) {
            const key = doc.createElement('span');
            key.className   = 'na-dl-tip__key';
            key.textContent = what.Key;
            head.appendChild(key);
        }
        tip.appendChild(head);
        if (withHelp && what.Help) {
            const help = doc.createElement('div');
            help.className   = 'na-dl-tip__help';
            help.textContent = what.Help;
            tip.appendChild(help);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show an Element's Tip: the Name Now, the Help Now or After Its Rest
    // ------------------------------------------------------------
    function Na__DlTip__Show(element, withHelpNow) {
        Na__DlTip__ClearTimers();
        const what = Na__DlTip__Read(element);
        if (!element.isConnected || !what) { Na__DlTip__Hide(); return; }
        const doc  = element.ownerDocument || document;
        const view = Na__DlTip__ViewOf(element);
        if (Na__DlTip__Element && Na__DlTip__Element.ownerDocument !== doc) {     // <-- The last tip was in the other window: start again in this one
            if (Na__DlTip__Element.parentNode) Na__DlTip__Element.parentNode.removeChild(Na__DlTip__Element);
            Na__DlTip__Element = null;
        }
        if (!Na__DlTip__Element) {
            Na__DlIcon__AddStyles();
            const tip = doc.createElement('div');
            tip.className = 'na-dl-tip';
            tip.setAttribute('role', 'tooltip');
            tip.setAttribute('data-na-dl-tip', '');
            doc.body.appendChild(tip);
            Na__DlTip__Element = tip;
        }
        Na__DlTip__WireWindow(view);
        Na__DlTip__Owner = element;
        const showHelp = withHelpNow === true;
        Na__DlTip__Fill(Na__DlTip__Element, what, showHelp);
        Na__DlTip__Element.classList.toggle('na-dl-tip--help', showHelp && !!what.Help);
        Na__DlTip__Place();
        const tip = Na__DlTip__Element;
        view.requestAnimationFrame(() => { if (tip === Na__DlTip__Element) tip.classList.add('na-dl-tip--shown'); });   // <-- A short fade in, never a jump
        if (!showHelp && what.Help) {
            Na__DlTip__HelpTimer = window.setTimeout(() => {
                if (Na__DlTip__Owner !== element || !Na__DlTip__Element) return;
                const now = Na__DlTip__Read(element);
                if (!now) return;
                Na__DlTip__Fill(Na__DlTip__Element, now, true);
                Na__DlTip__Element.classList.add('na-dl-tip--help');
                Na__DlTip__Place();
            }, Na__DlTip__HELP_DELAY_MS);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Listeners That Hide Any Tip (Escape, Scroll, the Window Losing Focus)
    // ------------------------------------------------------------
    // Once per window: this page's on the first Attach, a pop-out's the first
    // time one of its buttons shows a tip.
    // ------------------------------------------------------------
    function Na__DlTip__WireWindow(view) {
        const win = view || window;
        if (Na__DlTip__Wired.has(win)) return;
        Na__DlTip__Wired.add(win);
        win.addEventListener('keydown', (event) => { if (event.key === 'Escape') Na__DlTip__Hide(); }, true);
        win.addEventListener('scroll', () => Na__DlTip__Hide(), true);           // <-- Capture: a scrolling dock moves the button out from under its tip
        win.addEventListener('blur', () => Na__DlTip__Hide());
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Tip
// -----------------------------------------------------------------------------

    // FUNCTION | Give an Element Its Tip
    // ------------------------------------------------------------
    // content : { Title, Key, Help }, or a function returning one, read each
    // time the tip shows. The element's own title is removed so no button
    // shows two tips; its aria-label is set to the Title when it has none.
    // ------------------------------------------------------------
    function Na__DlTip__Attach(element, content) {
        if (!element) return element;
        Na__DlTip__WireWindow(window);
        const first = !Na__DlTip__Content.has(element);
        Na__DlTip__Content.set(element, content);
        element.removeAttribute('title');
        const what = Na__DlTip__Read(element);
        if (what && !element.getAttribute('aria-label')) element.setAttribute('aria-label', what.Title);
        if (!first) return element;
        element.addEventListener('pointerenter', (event) => {
            if (event.pointerType === 'touch') return;
            Na__DlTip__ClearTimers();
            const warm = Na__DlTip__Element || (performance.now() - Na__DlTip__LastHideMs < Na__DlTip__WARM_MS);
            if (warm) { Na__DlTip__Show(element, false); return; }
            Na__DlTip__NameTimer = window.setTimeout(() => Na__DlTip__Show(element, false), Na__DlTip__NAME_DELAY_MS);
        });
        element.addEventListener('pointerleave', () => { if (Na__DlTip__Owner === element || Na__DlTip__NameTimer) Na__DlTip__Hide(); });
        element.addEventListener('pointerdown', () => Na__DlTip__Hide());
        element.addEventListener('focus', () => { if (element.matches(':focus-visible')) Na__DlTip__Show(element, true); });
        element.addEventListener('blur', () => { if (Na__DlTip__Owner === element) Na__DlTip__Hide(); });
        return element;
    }
    // ------------------------------------------------------------


    // FUNCTION | Change What an Element's Tip Says
    // ------------------------------------------------------------
    function Na__DlTip__Set(element, content) {
        if (!element) return;
        if (!Na__DlTip__Content.has(element)) { Na__DlTip__Attach(element, content); return; }
        Na__DlTip__Content.set(element, content);
        if (element.hasAttribute('title')) element.removeAttribute('title');
        const what = Na__DlTip__Read(element);
        if (what && element.getAttribute('aria-label') !== what.Title) element.setAttribute('aria-label', what.Title);
        if (Na__DlTip__Owner === element && Na__DlTip__Element && what) {
            Na__DlTip__Fill(Na__DlTip__Element, what, Na__DlTip__Element.classList.contains('na-dl-tip--help'));
            Na__DlTip__Place();
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide the Tip
    // ------------------------------------------------------------
    function Na__DlTip__Hide() {
        Na__DlTip__ClearTimers();
        if (Na__DlTip__Element) {
            if (Na__DlTip__Element.parentNode) Na__DlTip__Element.parentNode.removeChild(Na__DlTip__Element);
            Na__DlTip__LastHideMs = performance.now();
        }
        Na__DlTip__Element = Na__DlTip__Owner = null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Split a Title Into Name, Key and Help
    // ------------------------------------------------------------
    // "Fit View (F): frame the whole detail"  -> Key "F", Help "Frame the whole detail"
    // "Toggle casement stays on or off (Shortcut: S)" -> Key "Shortcut: S" ... pass the key yourself instead
    // "Close casement onto parking pins"     -> all Help
    // A lead that is just the name is dropped; a bracket longer than a key
    // chip holds becomes the help's first sentence.
    // ------------------------------------------------------------
    function Na__DlTip__FromTitle(name, title, key) {
        const words = String(title || '').trim();
        const out   = { Title : name, Key : key || '', Help : words };
        const inner = words.match(/^(.+?)\s*\(([^()]+)\)\s*:\s*([\s\S]*)$/);
        const last  = inner ? null : words.match(/^([\s\S]*?)\s*\(([^()]{1,24})\)\s*\.?$/);
        if (inner) {
            const lead    = inner[1].trim();
            const bracket = inner[2].trim();
            const rest    = inner[3].trim();
            const isName  = lead.toLowerCase().indexOf(String(name).toLowerCase()) === 0;
            if (bracket.length <= 24) {
                out.Key  = key || bracket;
                out.Help = isName ? rest : lead + ': ' + rest;
            }
            else if (isName) {
                out.Help = bracket + '. ' + rest.charAt(0).toUpperCase() + rest.slice(1);
            }
        }
        else if (last && !key) {
            out.Key  = last[2].trim();
            out.Help = last[1].trim();
        }
        if (out.Help.toLowerCase().indexOf(String(name).toLowerCase() + ':') === 0) out.Help = out.Help.slice(String(name).length + 1).trim();   // <-- "Grid: show the grid" -> "Show the grid"
        if (out.Help.toLowerCase() === String(name).toLowerCase()) out.Help = '';
        if (out.Help) out.Help = out.Help.charAt(0).toUpperCase() + out.Help.slice(1);
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The (i)
// -----------------------------------------------------------------------------

    // FUNCTION | An (i) Holding Standing Notes in Its Tip
    // ------------------------------------------------------------
    // text  : the notes, shown whole as soon as the tip shows.
    // label : what the tip's head and a screen reader call it.
    // ------------------------------------------------------------
    function Na__DlTip__Info(text, label) {
        Na__DlTip__InfoCount += 1;
        const button = document.createElement('button');
        button.type      = 'button';
        button.className = 'na-dl-info';
        button.setAttribute('data-na-dl-info', String(Na__DlTip__InfoCount));
        button.appendChild(Na__DlIcon__Make('Info', 'i'));
        button.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); Na__DlTip__Show(button, true); });   // <-- A click shows it too, and never reaches a heading it sits on
        Na__DlTip__Attach(button, () => ({ Title : label || 'About this', Help : button.getAttribute('data-na-dl-info-text') || '' }));
        Na__DlTip__SetInfo(button, text, label);
        return button;
    }
    // ------------------------------------------------------------


    // FUNCTION | Change What an (i) Says
    // ------------------------------------------------------------
    function Na__DlTip__SetInfo(button, text, label) {
        if (!button) return;
        const words = String(text || '');
        if (button.getAttribute('data-na-dl-info-text') !== words) button.setAttribute('data-na-dl-info-text', words);
        if (label && button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
        button.hidden = !words;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Detail Library UI Tip API
    // ------------------------------------------------------------
    export {
        Na__DlTip__Attach,
        Na__DlTip__Set,
        Na__DlTip__Hide,
        Na__DlTip__FromTitle,
        Na__DlTip__Info,
        Na__DlTip__SetInfo
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
