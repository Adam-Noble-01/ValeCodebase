// =============================================================================
// VALEVISION3D - LAYOUT EDITOR - DOCUMENT SHARING - THE SHARE BOX
// =============================================================================
//
// FILE       : Na__LayoutEditor__Share__Button__.js
// NAMESPACE  : Na__LeShareUi
// MODULE     : Layout Editor - Document Sharing - Share Box
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : What Share opens: the staff link to the drawing on screen, copied at
//              once, with Copy Link and the device's own share panel beside it
// CREATED    : 26-Nov-2026
//
// DESCRIPTION:
// - ONE PRESS AND THE LINK IS ON THE CLIPBOARD. Share opens a small box under
//   its button with the drawing's staff link in it, already copied, so sending
//   a drawing to a colleague is Share, then paste into Teams or an email.
//   Copy Link copies it again; Share... hands it to the device's own share
//   panel where there is one (Windows' Share, a phone's share sheet).
// - THE LINK IS WORKED OUT BEFORE ANYTHING IS AWAITED. A browser lets a page
//   write to the clipboard only in the same moment as the press, so the link is
//   built from what the page already holds, at once, and copied at once. When
//   the clipboard refuses, the link is selected in its field for Ctrl+C.
// - WHO CAN OPEN IT, IN ONE LINE under the link: Vale staff, once signed in.
//   Nothing else is said (no overwhelming notes in the UI, 26-Nov-2026).
// - NO OPEN BUTTON, unlike TrueVision's box: the link opens the drawing that is
//   already on screen, and nothing in the app opens a new browser tab (Adam,
//   09-Oct-2026: "Stop random browser tabs opening").
// - ONE BOX, TWO BUTTONS. The toolbar's Share (sessions that author) and the
//   web viewer dock's Share (sessions that read) each make their button with
//   their own button maker, so it matches the buttons beside it, and hand this
//   module the button and the sheet. This module owns the box, not a button.
// - THE BOX GOES when the reader presses anywhere else, presses Escape or the
//   close cross, presses the same Share again, or the editor moves to another
//   tab: a box naming one drawing is never left up over another.
//
// INTEGRATION:
// - Na__LeShareUi__Open(anchor, { sheetId }) from Na__LayoutEditor__Toolbar__
//   and Na__LayoutEditor__WebViewer__.
// - Styles: Na__LayoutEditor__Styles__Share__.css beside this file, linked the
//   first time a box opens, as the tool icons link theirs; the first box waits
//   for it unseen, so it never shows unstyled or out of place.
// - Words: the Layout Editor config's labels (LayoutEditor__Labels__Share*),
//   with the same words here as the fallbacks.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Authored in   : ValeVision3D (v2.99.9, 26-Nov-2026), after TrueVision3D's Share box
//                   (66__Feature__DocumentSharing/Na__LayoutEditor__Share__Button__.js 1.0.0,
//                   TrueVision3D v2.166.0, read at b2aa9151): the box, the copy at the press,
//                   the field-select fallback and the placing beside its button are its. Not
//                   here: its share link record, the published-state notes, its Open button,
//                   and its specification, register and statement targets.
// - Twin          : none
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 26-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.9)
// - Initial build: the box, Copy Link, Share..., the who-can-open line.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Words, the Sheet on Screen, the Project and the Link
    // ------------------------------------------------------------
    import { Na__LeCfg__GetLabel } from '../03__Core__Config/Na__LayoutEditor__ConfigState__.js';
    import { Na__LeModel__GetSheetById, Na__LeModel__GetTabLabel } from '../07__Core__SheetData/Na__LayoutEditor__SheetModel__.js';
    import { Na__AppUtils__GetProjectCodeFromUrl, Na__AppUtils__GetProjectFolderFromUrl } from '../../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    import { Na__LeShareLink__DrawingUrl } from './Na__LayoutEditor__Share__Links__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Stylesheet, the Editor's Tab Event, the Box's Margins
    // ------------------------------------------------------------
    const Na__LeShareUi__STYLES_URL = new URL('./Na__LayoutEditor__Styles__Share__.css', import.meta.url);
    const Na__LeShareUi__MODE_EVENT = 'na-layouteditor-mode-changed';            // <-- Na__LeMode__CHANGED_EVENT, copied as the loader copies it: importing the mode controller would close a loop through the toolbar
    const Na__LeShareUi__EDGE_PX    = 8;                                         // <-- The box keeps this far inside the window
    const Na__LeShareUi__GAP_PX     = 6;                                         // <-- Between the box and its button
    const Na__LeShareUi__MIN_PX     = 220;
    const Na__LeShareUi__MAX_PX     = 400;
    const Na__LeShareUi__APP_NAME   = 'ValeVision 3D';                           // <-- The share panel's title when the sheet has no name
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Box on Screen and the Stylesheet's Load
    // ------------------------------------------------------------
    let Na__LeShareUi__Box         = null;                                       // <-- { Root, Anchor, Input, Status, Notes, Url, Name }
    let Na__LeShareUi__Handlers    = null;
    let Na__LeShareUi__StylesReady = null;                                       // <-- Settles once the stylesheet has loaded (or failed)
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Label From the Editor's Config, or Its Fallback
    // ------------------------------------------------------------
    function Na__LeShareUi__L(key, fallback) {
        return Na__LeCfg__GetLabel(key, fallback);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Element With a Class and Optional Text
    // ------------------------------------------------------------
    function Na__LeShareUi__El(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined && text !== null) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Link the Stylesheet Once (settles when it has loaded)
    // ------------------------------------------------------------
    function Na__LeShareUi__AddStyles() {
        if (Na__LeShareUi__StylesReady) return Na__LeShareUi__StylesReady;
        Na__LeShareUi__StylesReady = new Promise((resolve) => {
            const link = document.createElement('link');
            link.rel  = 'stylesheet';
            link.href = Na__LeShareUi__STYLES_URL.href;
            link.setAttribute('data-na-le-styles', 'share');
            link.addEventListener('load', () => resolve(true), { once : true });
            link.addEventListener('error', () => resolve(false), { once : true });   // <-- Shown regardless: a plain box beats no box
            document.head.appendChild(link);
        });
        return Na__LeShareUi__StylesReady;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Project's Name in the Link: Its Library Folder
    // ------------------------------------------------------------
    // The folder ("64481__Telfer-Smith") once the server has placed the
    // project, which it has long before a drawing is open; else the address's
    // own token, without the year an old "2026/<folder>" link carried.
    // ------------------------------------------------------------
    function Na__LeShareUi__ProjectId() {
        const folder = Na__AppUtils__GetProjectFolderFromUrl();
        if (folder) return folder;
        const token = String(Na__AppUtils__GetProjectCodeFromUrl() || '').trim().replace(/^\/+|\/+$/g, '');
        return token.split('/').pop();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put the Link on the Clipboard (resolves true when it got there)
    // ------------------------------------------------------------
    // The clipboard call is made in the same turn as the press that asked for
    // it; selecting the field and copying it is for a page that is not a
    // secure context, or a browser that refuses the call.
    // ------------------------------------------------------------
    function Na__LeShareUi__Copy(text, input) {
        const viaField = () => {
            try {
                input.focus();
                input.select();
                input.setSelectionRange(0, input.value.length);
                return document.execCommand('copy') === true;
            } catch (error) { return false; }
        };
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
                return navigator.clipboard.writeText(text).then(() => true, () => viaField());
            }
        } catch (error) { /* the field below */ }
        return Promise.resolve(viaField());
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Say Where the Link Stands, Under It
    // ------------------------------------------------------------
    function Na__LeShareUi__Say(box, text, state) {
        if (!box || !box.Status) return;
        box.Status.textContent = text || '';
        box.Status.setAttribute('data-state', state || '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Copy and Say So
    // ------------------------------------------------------------
    function Na__LeShareUi__CopyAndSay(box) {
        if (!box || !box.Url) return;
        const url = box.Url;
        void Na__LeShareUi__Copy(url, box.Input).then((ok) => {
            if (Na__LeShareUi__Box !== box || box.Url !== url) return;
            Na__LeShareUi__Say(box, ok
                ? Na__LeShareUi__L('ShareCopied', 'Link copied. Paste it into Teams or an email.')
                : Na__LeShareUi__L('ShareCopyFailed', 'Select the link above and copy it.'), ok ? 'copied' : 'manual');
            if (!ok) { try { box.Input.focus(); box.Input.select(); } catch (error) { /* nothing more to do */ } }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put the Box Under Its Button, Inside the Window
    // ------------------------------------------------------------
    // Right edges together, because both Share buttons are at the right of
    // their bar. Below the button where there is room, above it where there is
    // not: the web viewer's dock is at the very bottom of the screen.
    // ------------------------------------------------------------
    function Na__LeShareUi__Place(box) {
        if (!box || !box.Root) return;
        const pad    = Na__LeShareUi__EDGE_PX;
        const width  = window.innerWidth  || document.documentElement.clientWidth;
        const height = window.innerHeight || document.documentElement.clientHeight;
        const rect   = (box.Anchor && box.Anchor.isConnected) ? box.Anchor.getBoundingClientRect() : { left : width / 2, right : width / 2, top : height / 2, bottom : height / 2 };
        box.Root.style.maxWidth = Math.max(Na__LeShareUi__MIN_PX, Math.min(Na__LeShareUi__MAX_PX, width - pad * 2)) + 'px';
        const boxWidth  = box.Root.offsetWidth;
        const boxHeight = box.Root.offsetHeight;
        let left = rect.right - boxWidth;
        left = Math.max(pad, Math.min(left, width - boxWidth - pad));
        let top = rect.bottom + Na__LeShareUi__GAP_PX;
        if (top + boxHeight > height - pad) top = rect.top - boxHeight - Na__LeShareUi__GAP_PX;
        top = Math.max(pad, Math.min(top, height - boxHeight - pad));
        box.Root.style.left = Math.round(left) + 'px';
        box.Root.style.top  = Math.round(top) + 'px';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show the Link in the Box
    // ------------------------------------------------------------
    function Na__LeShareUi__ShowUrl(box, url) {
        box.Url = url || '';
        box.Input.value = box.Url;
        box.Root.querySelectorAll('[data-na-share="copy"], [data-na-share="native"]').forEach((button) => { button.disabled = !box.Url; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Note Under the Link
    // ------------------------------------------------------------
    function Na__LeShareUi__AddNote(box, text) {
        if (!text) return;
        box.Notes.appendChild(Na__LeShareUi__El('p', 'na-le-share__note', text));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Box
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Box (unseen until its stylesheet is in)
    // ------------------------------------------------------------
    function Na__LeShareUi__Build(anchor, name) {
        const title = Na__LeShareUi__L('ShareDrawing', 'Share');
        const root  = Na__LeShareUi__El('div', 'na-le-share');
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-label', title + (name ? ' - ' + name : ''));
        root.style.position = 'fixed';                                           // <-- Out of the page's flow before its stylesheet is in
        root.style.opacity  = '0';                                               // <-- Unseen but still focusable, so the copy's fallback can select the link

        const head = Na__LeShareUi__El('div', 'na-le-share__head');
        head.appendChild(Na__LeShareUi__El('span', 'na-le-share__title', title));
        head.appendChild(Na__LeShareUi__El('span', 'na-le-share__what', name || ''));
        const close = Na__LeShareUi__El('button', 'na-le-share__close', '×');
        close.type = 'button';
        close.setAttribute('data-na-share', 'close');
        close.setAttribute('aria-label', Na__LeShareUi__L('ShareClose', 'Close'));
        head.appendChild(close);
        root.appendChild(head);

        const input = Na__LeShareUi__El('input', 'na-le-share__url');
        input.type       = 'text';
        input.readOnly   = true;
        input.spellcheck = false;
        input.setAttribute('aria-label', Na__LeShareUi__L('ShareLinkField', 'Link to this drawing'));
        root.appendChild(input);

        const actions = Na__LeShareUi__El('div', 'na-le-share__actions');
        const copy = Na__LeShareUi__El('button', 'na-le-share__action na-le-share__action--primary', Na__LeShareUi__L('ShareCopy', 'Copy Link'));
        copy.type = 'button';
        copy.setAttribute('data-na-share', 'copy');
        actions.appendChild(copy);
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            const native = Na__LeShareUi__El('button', 'na-le-share__action', Na__LeShareUi__L('ShareNative', 'Share...'));
            native.type = 'button';
            native.setAttribute('data-na-share', 'native');
            actions.appendChild(native);
        }
        root.appendChild(actions);

        const status = Na__LeShareUi__El('p', 'na-le-share__status', '');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        root.appendChild(status);
        const notes = Na__LeShareUi__El('div', 'na-le-share__notes');
        root.appendChild(notes);

        document.body.appendChild(root);
        return { Root : root, Anchor : anchor, Input : input, Status : status, Notes : notes, Url : '', Name : name || '' };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clicks, Keys, Presses Elsewhere and Tab Changes While the Box Is Up
    // ------------------------------------------------------------
    function Na__LeShareUi__Listen(box) {
        const onClick = (event) => {
            const button = (event.target && event.target.closest) ? event.target.closest('[data-na-share]') : null;
            if (!button || !box.Root.contains(button)) return;
            const action = button.getAttribute('data-na-share');
            if (action === 'close') { Na__LeShareUi__Close(); return; }
            if (action === 'copy')  { Na__LeShareUi__CopyAndSay(box); return; }
            if (action === 'native' && box.Url) {
                const offer = { title : box.Name || Na__LeShareUi__APP_NAME, url : box.Url };
                try { void navigator.share(offer).catch(() => { /* dismissed: the link is still in the box */ }); } catch (error) { /* ditto */ }
            }
        };
        const onPress = (event) => {
            const target = event.target;
            if (box.Root.contains(target) || (box.Anchor && box.Anchor.contains && box.Anchor.contains(target))) return;   // <-- Its own button toggles it through Open
            Na__LeShareUi__Close();
        };
        const onKey = (event) => {
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); Na__LeShareUi__Close(); return; }
            if (box.Root.contains(event.target)) event.stopPropagation();        // <-- Keys pressed in the box are the box's
        };
        const onResize = () => Na__LeShareUi__Place(box);
        const onMode   = () => Na__LeShareUi__Close();                           // <-- Another tab, or back to the 3D model
        box.Root.addEventListener('click', onClick);
        document.addEventListener('pointerdown', onPress, true);
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', onResize);
        window.addEventListener(Na__LeShareUi__MODE_EVENT, onMode);
        Na__LeShareUi__Handlers = () => {
            box.Root.removeEventListener('click', onClick);
            document.removeEventListener('pointerdown', onPress, true);
            document.removeEventListener('keydown', onKey, true);
            window.removeEventListener('resize', onResize);
            window.removeEventListener(Na__LeShareUi__MODE_EVENT, onMode);
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Close the Box (if one is up)
    // ------------------------------------------------------------
    function Na__LeShareUi__Close() {
        const box = Na__LeShareUi__Box;
        Na__LeShareUi__Box = null;
        if (Na__LeShareUi__Handlers) { Na__LeShareUi__Handlers(); Na__LeShareUi__Handlers = null; }
        if (box && box.Root && box.Root.parentNode) box.Root.parentNode.removeChild(box.Root);
        return !!box;
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Share Box for a Drawing, Under the Button Pressed
    // ------------------------------------------------------------
    // target: { sheetId }. Pressing the same button again closes the box.
    // Returns true when a box is up.
    // ------------------------------------------------------------
    function Na__LeShareUi__Open(anchor, target) {
        const again = !!Na__LeShareUi__Box && Na__LeShareUi__Box.Anchor === anchor;
        Na__LeShareUi__Close();
        if (again || typeof document === 'undefined') return false;

        const styles  = Na__LeShareUi__AddStyles();
        const sheetId = target && typeof target.sheetId === 'string' ? target.sheetId : '';
        const sheet   = sheetId ? Na__LeModel__GetSheetById(sheetId) : null;
        const box     = Na__LeShareUi__Build(anchor || null, sheet ? Na__LeModel__GetTabLabel(sheet) : '');
        Na__LeShareUi__Box = box;
        Na__LeShareUi__Listen(box);

        // THE LINK, NOW - before anything is awaited, so the copy keeps the press
        Na__LeShareUi__ShowUrl(box, Na__LeShareLink__DrawingUrl(Na__LeShareUi__ProjectId(), sheet ? sheet.Sheet__Id : ''));
        if (box.Url) {
            Na__LeShareUi__CopyAndSay(box);
            Na__LeShareUi__AddNote(box, Na__LeShareUi__L('ShareNote', 'Vale staff only: it asks them to sign in, then opens this drawing.'));
        } else {
            Na__LeShareUi__Say(box, Na__LeShareUi__L('ShareNoLink', 'No link can be made here: this page has no project or drawing to link to.'), 'manual');
        }

        // SHOWN ONCE STYLED. The stylesheet is there already from the second box
        // on, and then this runs before the next paint.
        void styles.then(() => {
            if (Na__LeShareUi__Box !== box) return;
            Na__LeShareUi__Place(box);
            box.Root.style.opacity = '';
        });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Share Box Up
    // ------------------------------------------------------------
    function Na__LeShareUi__IsOpen() { return !!Na__LeShareUi__Box; }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Document Sharing Box API
    // ------------------------------------------------------------
    export {
        Na__LeShareUi__Open,
        Na__LeShareUi__Close,
        Na__LeShareUi__IsOpen
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
