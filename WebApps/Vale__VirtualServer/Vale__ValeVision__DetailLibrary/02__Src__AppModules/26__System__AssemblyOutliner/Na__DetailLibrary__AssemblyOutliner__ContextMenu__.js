// =============================================================================
// VALEVISION DETAIL LIBRARY - ASSEMBLY OUTLINER - RIGHT-CLICK MENU AND CLIPBOARD
// =============================================================================
//
// FILE       : Na__DetailLibrary__AssemblyOutliner__ContextMenu__.js
// NAMESPACE  : Na__DlAotMenu
// MODULE     : AssemblyOutliner - Context Menu, Copy to Clipboard, Toast
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The custom right-click menu of the outliner's rows and of the
//              parts on the 3D stage, the copy to the clipboard it runs, and
//              the small note that says what was copied
// CREATED    : 08-Dec-2026
//
// DESCRIPTION:
// - Adam, 08-Dec-2026: "add a copy feature allowing a user to copy the details
//   of that element to clipboard for easy pasting for bug identification and
//   fixing, create a custom right click menu for this feature".
// - ANY WINDOW. The menu is built in the document the click happened in (the
//   outliner's pop-out window or this page), kept inside that window, and
//   closed by a press outside it, Escape, a scroll or the window losing focus.
// - THE CLIPBOARD OF THAT WINDOW. A browser lets only the focused document
//   write the clipboard, so the copy uses the clicked window's own
//   navigator.clipboard, then a hidden text box and execCommand('copy') when
//   that is refused.
// - Keys in the menu: Up and Down move, Home and End jump, Enter or Space
//   runs, Escape or Tab closes. It opens with its first item lit, so a
//   right-click then Enter copies the details.
//
// INTEGRATION:
// - Used by Na__DetailLibrary__AssemblyOutliner__.js. Looks in
//   Na__DetailLibrary__Styles__AssemblyOutliner__.css.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Version 0.0.1 (Detail Library v0.7.12)
// - First version: Open, Close, IsOpen, CopyText and Toast.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | The One Menu on Screen and Its Listeners
    // ------------------------------------------------------------
    const Na__DlAotMenu__State = {
        el        : null,                                                        // <-- The menu element, while one is up
        doc       : null,
        items     : [],                                                          // <-- The runnable items, in order
        buttons   : [],
        active    : -1,
        onClose   : null,
        unhook    : null,                                                        // <-- Removes the outside-press, blur and scroll listeners
        returnTo  : null                                                         // <-- The element focused before the menu opened
    };
    let Na__DlAotMenu__ToastTimer = 0;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Menu
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Light One Item (Keyboard and Hover Share It)
    // ------------------------------------------------------------
    function Na__DlAotMenu__SetActive(index) {
        const st = Na__DlAotMenu__State;
        st.active = index;
        st.buttons.forEach((b, i) => b.classList.toggle('is-active', i === index));
        if (index >= 0 && st.buttons[index]) st.buttons[index].focus({ preventScroll : true });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Step the Lit Item, Skipping Disabled Ones
    // ------------------------------------------------------------
    function Na__DlAotMenu__Step(delta) {
        const st = Na__DlAotMenu__State;
        const n  = st.items.length;
        if (n === 0) return;
        let i = st.active;
        for (let k = 0; k < n; k++) {
            i = (i + delta + n) % n;
            if (!st.items[i].disabled) { Na__DlAotMenu__SetActive(i); return; }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Run an Item, Then Close (the Item's Work May Open Something Else)
    // ------------------------------------------------------------
    function Na__DlAotMenu__Run(index) {
        const st   = Na__DlAotMenu__State;
        const item = st.items[index];
        if (!item || item.disabled) return;
        Na__DlAotMenu__Close(false);
        try {
            if (typeof item.run === 'function') item.run();
        } catch (error) {
            console.error('[ValeVision Detail Library] Outliner menu item failed:', error);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Open a Menu at a Point of a Window
    // ------------------------------------------------------------
    // options : { doc, x, y, title, items : [{ label, icon (svg string or
    //             element), key, bold, disabled, run } or { separator : true }],
    //             onClose }
    // x and y are the click's clientX and clientY in that window.
    // ------------------------------------------------------------
    function Na__DlAotMenu__Open(options) {
        const opts = options || {};
        const doc  = opts.doc || document;
        const view = doc.defaultView || window;
        Na__DlAotMenu__Close(false);

        const st = Na__DlAotMenu__State;
        const menu = doc.createElement('div');
        menu.className = 'na-dl-aot-menu';
        menu.setAttribute('role', 'menu');
        menu.setAttribute('aria-label', opts.title || 'Part actions');
        menu.tabIndex = -1;

        if (opts.title) {
            const head = doc.createElement('div');
            head.className   = 'na-dl-aot-menu__title';
            head.textContent = opts.title;
            menu.appendChild(head);
        }

        st.items   = [];
        st.buttons = [];
        (opts.items || []).forEach((item) => {
            if (!item) return;
            if (item.separator) {
                const rule = doc.createElement('div');
                rule.className = 'na-dl-aot-menu__rule';
                rule.setAttribute('role', 'separator');
                menu.appendChild(rule);
                return;
            }
            const index  = st.items.length;
            const button = doc.createElement('button');
            button.type      = 'button';
            button.className = 'na-dl-aot-menu__item' + (item.bold ? ' is-bold' : '');
            button.setAttribute('role', 'menuitem');
            button.tabIndex  = -1;
            button.disabled  = Boolean(item.disabled);

            const icon = doc.createElement('span');
            icon.className = 'na-dl-aot-menu__icon';
            if (typeof item.icon === 'string') icon.innerHTML = item.icon;        // <-- An SVG string (the Scene Inspector's icons)
            else if (item.icon && item.icon.nodeType === 1) icon.appendChild(item.icon);   // <-- An element (the Detail Library's own icons)
            const words = doc.createElement('span');
            words.className   = 'na-dl-aot-menu__words';
            words.textContent = item.label;
            const key = doc.createElement('span');
            key.className   = 'na-dl-aot-menu__key';
            key.textContent = item.key || '';
            button.append(icon, words, key);

            button.addEventListener('pointerenter', () => { if (!item.disabled) Na__DlAotMenu__SetActive(index); });
            button.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); Na__DlAotMenu__Run(index); });
            menu.appendChild(button);
            st.items.push(item);
            st.buttons.push(button);
        });

        menu.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowDown')      { event.preventDefault(); Na__DlAotMenu__Step(1); }
            else if (event.key === 'ArrowUp')   { event.preventDefault(); Na__DlAotMenu__Step(-1); }
            else if (event.key === 'Home')      { event.preventDefault(); Na__DlAotMenu__SetActive(-1); Na__DlAotMenu__Step(1); }
            else if (event.key === 'End')       { event.preventDefault(); Na__DlAotMenu__SetActive(0); Na__DlAotMenu__Step(-1); }
            else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (st.active >= 0) Na__DlAotMenu__Run(st.active); }
            else if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); Na__DlAotMenu__Close(true); }
            event.stopPropagation();                                            // <-- The tree and the stage never see the menu's keys
        });
        menu.addEventListener('contextmenu', (event) => event.preventDefault());

        // PLACE IT | At the point, kept inside the window
        menu.style.left = '0px';
        menu.style.top  = '0px';
        menu.style.visibility = 'hidden';
        doc.body.appendChild(menu);
        const w    = menu.offsetWidth;
        const h    = menu.offsetHeight;
        const left = Math.max(6, Math.min(view.innerWidth - w - 6, Number(opts.x) || 0));
        const top  = (Number(opts.y) || 0) + h + 6 <= view.innerHeight ? (Number(opts.y) || 0) : Math.max(6, (Number(opts.y) || 0) - h);
        menu.style.left = Math.round(left) + 'px';
        menu.style.top  = Math.round(top) + 'px';
        menu.style.visibility = '';

        st.el       = menu;
        st.doc      = doc;
        st.onClose  = opts.onClose || null;
        st.returnTo = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;

        // CLOSE IT | A press outside, the window losing focus, a scroll or a resize
        const onDown   = (event) => { if (!menu.contains(event.target)) Na__DlAotMenu__Close(false); };
        const onBlur   = () => Na__DlAotMenu__Close(false);
        const onScroll = (event) => { if (!menu.contains(event.target)) Na__DlAotMenu__Close(false); };
        doc.addEventListener('pointerdown', onDown, true);
        view.addEventListener('blur', onBlur);
        view.addEventListener('resize', onBlur);
        doc.addEventListener('scroll', onScroll, true);
        st.unhook = () => {
            doc.removeEventListener('pointerdown', onDown, true);
            view.removeEventListener('blur', onBlur);
            view.removeEventListener('resize', onBlur);
            doc.removeEventListener('scroll', onScroll, true);
        };

        menu.focus({ preventScroll : true });
        Na__DlAotMenu__Step(1);                                                  // <-- The first item lit: Enter runs it (Copy Details)
        return menu;
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Menu (Focus Back Where It Was When Asked)
    // ------------------------------------------------------------
    function Na__DlAotMenu__Close(returnFocus) {
        const st = Na__DlAotMenu__State;
        if (!st.el) return;
        if (st.unhook) st.unhook();
        if (st.el.parentNode) st.el.parentNode.removeChild(st.el);
        const back    = st.returnTo;
        const onClose = st.onClose;
        st.el = st.doc = st.onClose = st.unhook = st.returnTo = null;
        st.items   = [];
        st.buttons = [];
        st.active  = -1;
        if (returnFocus && back && back.isConnected) {
            try { back.focus({ preventScroll : true }); } catch (error) { /* focus is a courtesy */ }
        }
        if (typeof onClose === 'function') onClose();
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Menu Up?
    // ------------------------------------------------------------
    function Na__DlAotMenu__IsOpen() {
        return Boolean(Na__DlAotMenu__State.el);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Clipboard and the Toast
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Old Way: a Hidden Text Box and execCommand('copy')
    // ------------------------------------------------------------
    function Na__DlAotMenu__CopyByTextBox(text, doc) {
        try {
            const box = doc.createElement('textarea');
            box.value = text;
            box.setAttribute('readonly', '');
            box.style.position = 'fixed';
            box.style.left     = '-9999px';
            box.style.top      = '0';
            box.style.opacity  = '0';
            doc.body.appendChild(box);
            const before = doc.activeElement;
            box.select();
            const ok = doc.execCommand('copy');
            box.remove();
            if (before && before.focus) { try { before.focus({ preventScroll : true }); } catch (error) { /* courtesy */ } }
            return Boolean(ok);
        } catch (error) {
            return false;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Put Text on the Clipboard From a Window (Resolves True When It Went)
    // ------------------------------------------------------------
    // win : the window the click happened in (its document has the focus).
    // ------------------------------------------------------------
    function Na__DlAotMenu__CopyText(text, win) {
        const view = win || window;
        const doc  = view.document;
        const body = String(text || '');
        if (!body) return Promise.resolve(false);
        const clip = view.navigator && view.navigator.clipboard;
        if (clip && typeof clip.writeText === 'function') {
            return clip.writeText(body).then(() => true, () => Na__DlAotMenu__CopyByTextBox(body, doc));
        }
        return Promise.resolve(Na__DlAotMenu__CopyByTextBox(body, doc));
    }
    // ------------------------------------------------------------


    // FUNCTION | A Short Note at the Foot of a Window ("Copied: details of PRT-44_2016-01")
    // ------------------------------------------------------------
    function Na__DlAotMenu__Toast(doc, text, isError) {
        const d = doc || document;
        let el = d.querySelector('.na-dl-aot-toast');
        if (!el) {
            el = d.createElement('div');
            el.className = 'na-dl-aot-toast';
            el.setAttribute('role', 'status');
            el.setAttribute('aria-live', 'polite');
            d.body.appendChild(el);
        }
        el.textContent = String(text || '');
        el.classList.toggle('is-error', Boolean(isError));
        el.classList.add('is-shown');
        window.clearTimeout(Na__DlAotMenu__ToastTimer);
        Na__DlAotMenu__ToastTimer = window.setTimeout(() => { el.classList.remove('is-shown'); }, isError ? 3200 : 1800);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Menu, Clipboard and Toast
    // ------------------------------------------------------------
    export {
        Na__DlAotMenu__Open,
        Na__DlAotMenu__Close,
        Na__DlAotMenu__IsOpen,
        Na__DlAotMenu__CopyText,
        Na__DlAotMenu__Toast
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
