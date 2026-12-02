// =============================================================================
// VALEVISION3D - LAYOUT EDITOR - DOCUMENT PUBLISHING - TRANSPORT
// =============================================================================
//
// FILE       : Na__LayoutEditor__Publish__Transport__.js
// NAMESPACE  : Na__LePubNet
// MODULE     : Layout Editor - Document Publishing - Transport
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Put published files in the project's published folder on the Vale server, archive a superseded revision, and take away only what one document no longer names
// SCHEMA REF : 02__Src__AppModules/53__Data__Layout__PublishedSchema
//              ^ The shared schema. CHANGE A KEY HERE, CHANGE IT THERE TOO.
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - ONE DESTINATION: THE VALE SERVER. Every path handed in is relative to the
//   project's ValeVision3D/UserData__UserGeneratedContent__Drawings/
//   06__Layout__PublishedDocuments folder, which the publishing API
//   (Server__Api/Api__ValeVision3D/ValeVision3D__Api__Published__.py) writes, lists,
//   archives and prunes. The orchestrator never builds a key or a folder of its
//   own. What a publish files there, every reader reads at once: there is no
//   second copy to push to (TrueVision's R2), so the R2 half of this module says
//   no, and nothing asks it.
// - THE PROJECT IS THE PAGE'S: ?project= the library folder (the project loader's
//   answer once it has placed the project, else the address's own token), which
//   the API resolves as it does for every other route.
// - WHO MAY WRITE is the server's to decide: anyone with every Layout Editor tool
//   (vv_shared.require_drawings). A refusal comes back as a reason a person can
//   act on, never as "403".
// - NOTHING IS DELETED WIDELY. The prune takes ONE document id and a keep list;
//   it cannot walk the published root, so a half-failed publish leaves every
//   other drawing whole. The archive is the server's, made with Python's
//   zipfile, never in the browser.
// - FAILURES COME BACK AS VALUES with a reason, as TrueVision's do.
//
// INTEGRATION:
// - Na__LayoutEditor__Publish__ (the orchestrator) is the only caller.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/51__System__LayoutEditor/65__Feature__DocumentPublishing/Na__LayoutEditor__Publish__Transport__.js
// - Source version: 1.0.0 (TrueVision3D v2.155.0; read at HEAD c25c01f3, 02-Dec-2026)
// - Ported on     : 02-Dec-2026 for ValeVision3D v2.99.25
// - Parity        : diverged - TrueVision's ten exports and their answers; this app's transport
// - Divergences   :
//   - The local filing API is the Vale server's (<api>/valevision/published/*, by Na__AppUtils__ApiUrl,
//     signed in), named by ?project=; TrueVision's is its local server at /api/truevision/published,
//     named by ?project-folder= and ?year=.
//   - The R2 half (R2Ready, PushR2, VerifyR2, PruneR2) answers "no R2 here" and is never called: the
//     orchestrator only reaches it with ToR2, which the Panel never sets.
//   - The refusal reasons name sign-in and the Layout Editor's tools instead of restarting a local server.
// - Back-port     : none.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 1.0.0 (ValeVision3D v2.99.25)
// - Created with publishing, after TrueVision3D's 1.0.0.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    import {
        Na__AppUtils__ApiUrl, Na__AppUtils__GetProjectFolderFromUrl, Na__AppUtils__GetProjectCodeFromUrl
    } from '../../03__AppUtils/Na__AppUtils__ProjectLoader.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    const Na__LePubNet__ROUTE  = 'valevision/published';                         // <-- ValeVision3D__Api__Published__.py
    const Na__LePubNet__NO_R2  = 'this app files published drawings on the Vale server only; there is no R2 to push to';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Publishing API
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Project Token Every Route Takes (the library folder once placed)
    // ------------------------------------------------------------
    function Na__LePubNet__Project() {
        return Na__AppUtils__GetProjectFolderFromUrl() || Na__AppUtils__GetProjectCodeFromUrl() || '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Route's Url With the Project and Any Extra Query
    // ------------------------------------------------------------
    function Na__LePubNet__Url(route, extra) {
        const query = new URLSearchParams({ project : Na__LePubNet__Project() });
        Object.keys(extra || {}).forEach((key) => { if (extra[key] != null) query.set(key, extra[key]); });
        return Na__AppUtils__ApiUrl(Na__LePubNet__ROUTE + '/' + route) + '?' + query.toString();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Response Turned Into { Ok, Json, Reason }
    // ------------------------------------------------------------
    async function Na__LePubNet__Answer(response) {
        let json = null;
        try { json = await response.json(); } catch (error) { json = null; }
        if (response.ok) return { Ok : true, Json : json };
        if (response.status === 401) {
            return { Ok : false, Status : 401, Reason : 'the Vale server wants you signed in again - sign in and publish again' };
        }
        if (response.status === 403) {
            return { Ok : false, Status : 403, Reason : 'publishing needs every Layout Editor tool (Management, or a Layout Editor grant)' + ((json && json.error) ? ' (' + json.error + ')' : '') };
        }
        if (response.status === 405 || (response.status === 404 && !(json && json.error))) {
            return { Ok : false, Status : response.status,
                     Reason : 'this server does not have the publishing routes yet - its API needs the v2.99.25 files and a restart' };
        }
        return { Ok : false, Status : response.status, Reason : (json && json.error) || (response.status + ' ' + response.statusText) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Request, Never Throwing
    // ------------------------------------------------------------
    async function Na__LePubNet__Send(url, init) {
        try {
            return await Na__LePubNet__Answer(await fetch(url, Object.assign({ credentials : 'same-origin' }, init || {})));
        } catch (error) {
            return { Ok : false, Status : 0, Reason : 'the Vale server is not answering (' + error.message + ')' };
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Can This Page File Published Documents?
    // ------------------------------------------------------------
    // Asked once before a publish starts, so a server without the routes, or a
    // session without the right, says so at the start rather than after a
    // fourteen-sheet render. The list route answers anyone signed in; the
    // right to write is the server's to refuse at the first file.
    // ------------------------------------------------------------
    async function Na__LePubNet__LocalReady() {
        if (!Na__LePubNet__Project()) {
            return { Ok : false, Reason : 'the page has no ?project= in its address, so there is no project to publish into' };
        }
        return Na__LePubNet__Send(Na__LePubNet__Url('list'), { cache : 'no-store' });
    }
    // ------------------------------------------------------------


    // FUNCTION | Write One File Into the Project's Published Folder
    // ------------------------------------------------------------
    async function Na__LePubNet__WriteLocal(path, blob) {
        const answer = await Na__LePubNet__Send(Na__LePubNet__Url('file', { path : path }), {
            method  : 'POST',
            headers : { 'Content-Type' : 'application/octet-stream' },
            body    : blob
        });
        return answer.Ok ? { Ok : true, Unchanged : !!(answer.Json && answer.Json.unchanged) } : answer;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read One Published JSON File Back, Fresh (null when not published)
    // ------------------------------------------------------------
    async function Na__LePubNet__ReadLocal(path) {
        try {
            const response = await fetch(Na__LePubNet__Url('file', { path : path }), { cache : 'no-store', credentials : 'same-origin' });
            if (response.status === 404) return null;
            const answer = await Na__LePubNet__Answer(response);
            return answer.Ok && answer.Json ? answer.Json.json : null;
        } catch (error) {
            return null;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Zip a Document's Folder Into the Archive and Remove It
    // ------------------------------------------------------------
    // The superseded revision is kept whole in 00__Archive__Revisions, on the
    // server and, at the next Collect, on the PC. No reader is ever served it.
    // ------------------------------------------------------------
    async function Na__LePubNet__Archive(documentId, revision) {
        const answer = await Na__LePubNet__Send(Na__LePubNet__Url('archive', { document : documentId, revision : revision }), { method : 'POST' });
        return answer.Ok ? { Ok : true, Archived : answer.Json ? answer.Json.archived : null } : answer;
    }
    // ------------------------------------------------------------


    // FUNCTION | Take Away the Files of ONE Document That Its New Manifest Does Not Name
    // ------------------------------------------------------------
    async function Na__LePubNet__PruneLocal(documentId, keepPaths) {
        const answer = await Na__LePubNet__Send(Na__LePubNet__Url('prune'), {
            method  : 'POST',
            headers : { 'Content-Type' : 'application/json' },
            body    : JSON.stringify({ document : documentId, keep : keepPaths })
        });
        return answer.Ok ? { Ok : true, Removed : (answer.Json && answer.Json.removed) || [] } : answer;
    }
    // ------------------------------------------------------------


    // FUNCTION | Every File Published, Under the Root or One Document
    // ------------------------------------------------------------
    async function Na__LePubNet__ListLocal(documentId) {
        const answer = await Na__LePubNet__Send(Na__LePubNet__Url('list', documentId ? { document : documentId } : {}), { cache : 'no-store' });
        return answer.Ok ? { Ok : true, Files : (answer.Json && answer.Json.files) || [] } : Object.assign({ Files : [] }, answer);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | R2 (none in this app)
// -----------------------------------------------------------------------------

    // FUNCTION | Can This Page Push to R2? Never, Here
    // ------------------------------------------------------------
    function Na__LePubNet__R2Ready() { return { Ok : false, Reason : Na__LePubNet__NO_R2 }; }
    async function Na__LePubNet__PushR2() { return { Ok : false, Reason : Na__LePubNet__NO_R2 }; }
    async function Na__LePubNet__VerifyR2() { return { Ok : false, Reason : Na__LePubNet__NO_R2 }; }
    async function Na__LePubNet__PruneR2() { return { Ok : false, Removed : [], Reason : Na__LePubNet__NO_R2 }; }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__LePubNet__LocalReady,
        Na__LePubNet__WriteLocal,
        Na__LePubNet__ReadLocal,
        Na__LePubNet__ListLocal,
        Na__LePubNet__Archive,
        Na__LePubNet__PruneLocal,
        Na__LePubNet__R2Ready,
        Na__LePubNet__PushR2,
        Na__LePubNet__VerifyR2,
        Na__LePubNet__PruneR2
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
