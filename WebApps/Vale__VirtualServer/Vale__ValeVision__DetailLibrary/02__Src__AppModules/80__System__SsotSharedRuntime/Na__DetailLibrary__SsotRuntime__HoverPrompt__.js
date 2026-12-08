// =============================================================================
// VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: HOVER PROMPT
// =============================================================================
//
// FILE       : Na__DetailLibrary__SsotRuntime__HoverPrompt__.js
// NAMESPACE  : Na__DlSsot (exports)
// MODULE     : SsotSharedRuntime - The Click-to-Operate Hover Chip (R12)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The Detail Library's own hover chip ("Click ETR chain actuator
//              to open or close roof vent"), for any host: a navy pill with a
//              sky-blue dot that follows the pointer. Styled by
//              Na__DetailLibrary__SsotRuntime__Styles__.css, which the host
//              links (or Na__DlSsot__EnsureStyles links for it).
// CREATED    : 08-Dec-2026
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.16 (the SSOT shared runtime)
// - Moved here from the Detail Library viewer's kinematics module.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Public Hover Prompt API
// -----------------------------------------------------------------------------

    // FUNCTION | Link the Runtime's Stylesheet Once per Document
    // ------------------------------------------------------------
    function Na__DlSsot__EnsureStyles(doc) {
        const d = doc || (typeof document !== 'undefined' ? document : null);
        if (!d || !d.head) return null;
        const href = new URL('./Na__DetailLibrary__SsotRuntime__Styles__.css', import.meta.url).href;
        const existing = d.querySelector('link[data-na-dl-ssot-styles]');
        if (existing) return existing;
        const link = d.createElement('link');
        link.rel  = 'stylesheet';
        link.href = href;
        link.setAttribute('data-na-dl-ssot-styles', '1');
        d.head.appendChild(link);
        return link;
    }
    // ------------------------------------------------------------


    // FUNCTION | Create the Hover Chip in a Container (document.body by Default)
    // ------------------------------------------------------------
    // opts : { id (reuse an element with this id when present), role (an ARIA
    //          role such as 'status', none by default: a live region would read
    //          every hover aloud) }
    // Returns { Element, Show(clientX, clientY, text), Hide(), IsShown(), Dispose() }.
    // The chip is position: fixed, so Show takes viewport (client) coordinates.
    // ------------------------------------------------------------
    function Na__DlSsot__CreateHoverPrompt(containerEl, opts) {
        const o   = opts || {};
        const doc = (containerEl && containerEl.ownerDocument) || document;
        const box = containerEl || doc.body;

        let el      = o.id ? doc.getElementById(o.id) : null;
        const owned = !el;
        if (!el) {
            el = doc.createElement('div');
            if (o.id) el.id = o.id;
            box.appendChild(el);
        }
        el.className = 'na-dl-hover-prompt';
        el.hidden    = true;
        if (o.role) el.setAttribute('role', String(o.role));

        const api = {
            Element : el,
            Show    : (x, y, text) => {
                el.innerHTML = '';
                const dot = doc.createElement('span');
                dot.className = 'na-dl-hover-prompt__dot';
                const label = doc.createElement('span');
                label.textContent = text || 'Click casement to open or close';
                el.append(dot, label);
                el.style.left = x + 'px';
                el.style.top  = y + 'px';
                el.hidden     = false;
            },
            Hide    : () => { el.hidden = true; },
            IsShown : () => !el.hidden,
            Dispose : () => {
                el.hidden = true;
                if (owned && el.parentNode) el.parentNode.removeChild(el);
            }
        };
        return api;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlSsot__EnsureStyles,
        Na__DlSsot__CreateHoverPrompt
    };

// endregion -------------------------------------------------------------------
