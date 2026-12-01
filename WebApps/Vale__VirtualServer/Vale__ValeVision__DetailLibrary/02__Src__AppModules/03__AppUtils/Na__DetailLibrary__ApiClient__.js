// =============================================================================
// VALEVISION DETAIL LIBRARY - API CLIENT & TOAST NOTIFICATIONS
// =============================================================================
//
// FILE       : Na__DetailLibrary__ApiClient__.js
// NAMESPACE  : Na__DlApi
// MODULE     : AppUtils - Relative API Transport & Toast UI
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Single relative fetch client ("api/...") supporting both Vale
//              staff sessions (window.ValeUserLogin.Fetch) and external Client
//              Share Links (X-ValeDetail-Share header)
// CREATED    : 01-Dec-2026
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | State
// -----------------------------------------------------------------------------

    let Na__DlApi__ShareToken = '';
    let Na__DlApi__ToastTimer = 0;

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Toast Helper
// -----------------------------------------------------------------------------

    // FUNCTION | Show Brief Status Toast
    // ------------------------------------------------------------
    function Na__DlApi__ShowToast(message, isError) {
        let el = document.getElementById('naDlToast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'naDlToast';
            document.body.appendChild(el);
        }
        el.className = 'na-dl-toast' + (isError ? ' na-dl-toast--error' : '');
        el.textContent = String(message || '');
        el.hidden = false;

        if (Na__DlApi__ToastTimer) clearTimeout(Na__DlApi__ToastTimer);
        Na__DlApi__ToastTimer = setTimeout(() => {
            el.hidden = true;
        }, isError ? 5200 : 2800);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | API Requests
// -----------------------------------------------------------------------------

    // FUNCTION | Configure Active Client Share Token (When on Client Link)
    // ------------------------------------------------------------
    function Na__DlApi__SetShareToken(token) {
        Na__DlApi__ShareToken = String(token || '').trim();
    }
    // ------------------------------------------------------------


    // FUNCTION | Perform JSON Request Against Detail Library API
    // ------------------------------------------------------------
    async function Na__DlApi__RequestJson(relPath, options) {
        const opts    = Object.assign({ method : 'GET', credentials : 'same-origin', cache : 'no-store' }, options || {});
        const headers = Object.assign({}, opts.headers || {});

        if (Na__DlApi__ShareToken) {
            headers['X-ValeDetail-Share'] = Na__DlApi__ShareToken;
        }
        if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
            headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(opts.body);
        }
        opts.headers = headers;

        const url = 'api/' + String(relPath || '').replace(/^\/+/, '');
        let response;

        if (!Na__DlApi__ShareToken && window.ValeUserLogin && typeof window.ValeUserLogin.Fetch === 'function') {
            response = await window.ValeUserLogin.Fetch(url, opts);
        } else {
            response = await fetch(url, opts);
        }

        let payload = null;
        try {
            payload = await response.json();
        } catch (error) {
            payload = { ok : false, error : 'Invalid JSON response (' + response.status + ')' };
        }

        if (!response.ok || (payload && payload.ok === false)) {
            const err = new Error((payload && (payload.message || payload.error)) || ('HTTP ' + response.status));
            err.status  = response.status;
            err.payload = payload;
            throw err;
        }
        return payload;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlApi__ShowToast,
        Na__DlApi__SetShareToken,
        Na__DlApi__RequestJson
    };

// endregion -------------------------------------------------------------------
