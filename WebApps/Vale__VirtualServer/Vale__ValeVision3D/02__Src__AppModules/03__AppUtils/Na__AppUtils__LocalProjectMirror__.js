// =============================================================================
// VALEVISION3D - APP UTILS - PROJECT DATA ON THE SERVER
// =============================================================================
//
// FILE       : Na__AppUtils__LocalProjectMirror__.js
// NAMESPACE  : Na__LocalMirror
// MODULE     : Local Project Data Mirror
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Write a project's saved keys, its sibling files and its statements to
//              ValeVision 3D's server - the one store of record - under TrueVision's names
// CREATED    : 01-Oct-2026
//
// DESCRIPTION:
// - THE SERVER IS THE STORE. Since 06-Oct-2026 a project lives in the Projects
//   Master Library on app.valegardenhouses.com and nowhere else: no R2, no
//   repository copy to mirror. This module keeps TrueVision's names (its
//   "local mirror" twin) because every caller and every port is written to
//   them, but what it writes to is the server API, on the PC and live alike.
// - MERGE IN ONE STEP. MergeKeys sends only the saved top-level keys
//   (PATCH api/projects/<id>); the server merges them into the record as it is
//   on disk, under its lock, so keys the Gallery, the SketchUp sync or another
//   window wrote meanwhile are never put back.
// - SIBLING FILES. ValeVision__DrawingNotes__.json and the statement index
//   ValeVision__StatementDocs__.json are written WHOLE through
//   POST api/projects/<id>/files/<fileName>.
// - STATEMENTS go through api/valevision/statements/<route>.
// - NEVER THROWS. Every outcome is { ok, skipped, error, ... }.
// - THE DRAWINGS SAVE GUARD. The server fingerprints the drawings block
//   (DrawingsFingerprint: { savedIso, digest }); a merge that says which
//   fingerprint it was built on (options.drawingsBase) is refused with a
//   conflict when the block has since become something else, so one window
//   can never put another's sheets back unseen. The server keeps a revision
//   of every file it overwrites (<project>/ProjectData__Revisions/).
// - SIGN-IN. Writes need a signed-in user at the authoring level; a 401 or 403
//   comes back as { ok:false, error } with the server's words.
// - LIVE COLLABORATION (v2.99.65). Every write says which window made it
//   (Na__AppUtils__LiveIdentity__), so a tab can tell its own saves from
//   everyone else's in the project's live events (LiveEvents); Announce says
//   what this window's driver is doing.
// - THE CHECKED SAVE (CheckedMergeKeys), TrueVision's rule: "the live version
//   should always win" (Adam, 14-Dec-2026). The drawing keys are read as the
//   server holds them (ReadDrawingKeys) and each is decided against the copy
//   this window last saw (NoteLoaded, GetSeen, AdoptKey): a key only this
//   window changed is written; a key only the server's side changed is left
//   alone; a key both changed goes to its registered merge (RegisterKeyMerge),
//   and with no merge the server's copy stays and this window's is set aside.
//   The write carries the digest of the read, so a save that lands in between
//   is found and this one reads again. A server without the route saves as
//   before, judged by the drawings save guard.
//
// INTEGRATION:
// - Na__DrawView__ProjectData__ calls MergeKeys for every drawings save, and
//   DrawingsFingerprint as a project loads and before each save.
// - The specification module calls WriteSiblingFile; the Statement Writer the
//   statement functions.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/03__AppUtils/Na__AppUtils__LocalProjectMirror__.js
//                   - its eight exported names, their parameters and result shapes
// - Parity        : diverged (DIV-4: identical names and signatures, different transport)
// - Divergences   : the transport is ValeVision 3D's own server API (Server__Api/Api__ValeVision3D), which is
//                   the store of record, not a mirror of R2; the merge happens on the server (PATCH).
//                   LIVE COLLABORATION: the checked save lives here, not in the Na__CfApi__ facade
//                   (TrueVision's is its R2 client's, 1.7.0, v2.190.23): this module is the record's one
//                   client. The live feed is asked for (LiveEvents answers the events since a number),
//                   never streamed: the API's workers are synchronous.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 2.1.1 (ValeVision3D v2.99.65)
// - Live collaboration, from TrueVision3D v2.190.23: identity headers on every write; LiveEvents,
//   Announce and ReadDrawingKeys over the API's live routes; NoteLoaded, GetSeen, AdoptKey,
//   RegisterKeyMerge, CanCheckSaves and CheckedMergeKeys (the checked save); the
//   na-localmirror-project-saved and na-localmirror-set-aside events.
//
// 04-Nov-2026 - Version 2.1.0 (ValeVision3D v2.85.0)
// - ReadKey: one key of the record as the server holds it now, for a save that replaces a
//   whole key and must first find out whether it changed meanwhile.
//
// 06-Oct-2026 - Version 2.0.0 (the move to app.valegardenhouses.com)
// - Writes to the ValeVision 3D API on every host: no localhost gate, no
//   ValeVision Gallery server, no health probe. MergeKeys is one PATCH merged on
//   the server instead of a read here and a whole-document POST.
//
// 01-Oct-2026 - Version 1.0.0 (transport facade, v2.71.1)
// - TrueVision3D's local mirror interface over the ValeVision Gallery server.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Project Identity and Environment
    // ------------------------------------------------------------
    import {
        Na__AppUtils__ApiUrl,
        Na__AppUtils__GetProjectFolderFromUrl,
        Na__AppUtils__GetYearFromUrl
    } from './Na__AppUtils__ProjectLoader.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Which Window Is Writing (live collaboration)
    // ------------------------------------------------------------
    import { Na__LiveId__Headers } from './Na__AppUtils__LiveIdentity__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Local Server, Its Routes and Its Header
    // ------------------------------------------------------------
    const Na__LocalMirror__ProjectsApi        = 'projects';                         // <-- api/projects/<id>[/drawings-fingerprint|/files/<name>]
    const Na__LocalMirror__StatementsApi      = 'valevision/statements';            // <-- The statement folder's routes
    const Na__LocalMirror__SiblingFiles       = [                                   // <-- Whole documents beside project.json
        'ValeVision__DrawingNotes__.json',
        'ValeVision__StatementDocs__.json'                                          // <-- The Statement Writer's index of the project's written documents
    ];
    const Na__LocalMirror__ServerName         = 'the ValeVision 3D server';
    const Na__LocalMirror__DrawingsBaseHeader = 'X-ValeVision-Drawings-Base';       // <-- The drawings fingerprint a save was built on (the server's DRAWINGS_BASE_HEADER)
    const Na__LocalMirror__KeysBaseHeader     = 'X-ValeVision-Drawing-Keys-Base';   // <-- The digest of the drawing keys a checked save read (the server's DRAWING_KEYS_BASE_HEADER)
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Live Collaboration: the Checked Save
    // ------------------------------------------------------------
    const Na__LocalMirror__DRAWING_KEYS       = [                                   // <-- The keys a drawings save writes (the server's DRAWINGS_RECORD_KEYS)
        'LayoutEditor__DrawingsData',
        'PresentationMode__SavedCameraScenes',
        'CrossSection__SceneData',
        'LayoutEditor__DrawingRegister'
    ];
    const Na__LocalMirror__SAVED_EVENT        = 'na-localmirror-project-saved';     // <-- detail : { keys, written, merged, keptLive, setAside, nothing }
    const Na__LocalMirror__SET_ASIDE_EVENT    = 'na-localmirror-set-aside';         // <-- detail : { entries }
    const Na__LocalMirror__ABSENT             = '#absent';                          // <-- A key the record does not have
    const Na__LocalMirror__CheckedTries       = 3;                                  // <-- A write the server found built on a moved record is read, decided and written again
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Result: { ok, skipped, error }
    // ------------------------------------------------------------
    function Na__LocalMirror__Result(ok, skipped, error) {
        return { ok : ok === true, skipped : skipped === true, error : error || null };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Encode Each Segment of a Path (a folder may hold a space)
    // ------------------------------------------------------------
    function Na__LocalMirror__EncodePath(path) {
        return String(path).split('/').map((segment) => encodeURIComponent(segment)).join('/');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Where the Repository Copy Is Read From and Written To
    // ------------------------------------------------------------
    // Null when the page has no project the server placed (no ?project=, or one
    // the library does not have). The statement routes take the folder and the
    // year as query parameters.
    // ------------------------------------------------------------
    function Na__LocalMirror__Locate() {
        const yearCode      = Na__AppUtils__GetYearFromUrl();
        const projectFolder = Na__AppUtils__GetProjectFolderFromUrl();
        if (!yearCode || !projectFolder) return null;
        const query = new URLSearchParams({ 'project-folder' : projectFolder, year : yearCode });
        return {
            origin   : Na__LocalMirror__ServerName,
            folderId : `${yearCode}/${projectFolder}`,
            dataUrl  : Na__AppUtils__ApiUrl(`${Na__LocalMirror__ProjectsApi}/${encodeURIComponent(projectFolder)}`),
            query    : query.toString()
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Send JSON to the Server; Never Throws
    // ------------------------------------------------------------
    // headers (optional): extra request headers. A save the server refused as
    // a conflict (409: the drawings on disk are not the ones the window
    // loaded) comes back with conflict true and the fingerprint on disk in
    // drawings; a save that landed carries the fingerprint written and the
    // backup the server kept, so the caller can take the file's new identity
    // without asking for it again.
    // ------------------------------------------------------------
    async function Na__LocalMirror__PostJson(url, origin, payload, headers, method) {
        try {
            const response = await fetch(url, {
                method      : method || 'POST',
                credentials : 'same-origin',                                                         // <-- The sign-in cookie: writes need the authoring level
                headers     : Object.assign({ 'Content-Type' : 'application/json' }, Na__LiveId__Headers(), headers || {}),   // <-- Which window writes, and the agent driving it if one is
                body        : JSON.stringify(payload)
            });
            const answer = await response.json().catch(() => null);                                  // <-- The API always answers in JSON
            if (response.ok) {
                const result = Na__LocalMirror__Result(true, false, null);
                if (answer && answer.drawings) result.drawings = answer.drawings;
                if (answer && typeof answer.revision === 'string') result.backup = answer.revision;    // <-- The revision the server kept
                return result;
            }
            if (response.status === 409 && answer && answer.conflict) {
                const result = Na__LocalMirror__Result(false, false, answer.error || 'the drawings on disk are not the ones this window loaded');
                result.conflict  = true;
                result.keysMoved = answer.keysMoved === true;                                        // <-- A checked save: the drawing keys moved between its read and this write
                result.drawings  = answer.drawings || null;
                return result;
            }
            if (response.status === 401) return Na__LocalMirror__Result(false, false, 'sign in to save (your session has ended)');
            if (response.status === 403) return Na__LocalMirror__Result(false, false, (answer && answer.error) || 'your account cannot save this');
            if (answer && answer.error) return Na__LocalMirror__Result(false, false, answer.error);
            return Na__LocalMirror__Result(false, false, `${Na__LocalMirror__ServerName} refused the write (HTTP ${response.status})`);
        } catch (error) {
            return Na__LocalMirror__Result(false, false, `${Na__LocalMirror__ServerName} did not answer (${(error && error.message) || 'no answer'})`);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Merge Top-Level Keys Into the Project Record on the Server
    // ------------------------------------------------------------
    // partialObject: { KeyName: value, ... } - the keys being saved.
    // options (optional): { drawingsBase } - the drawings fingerprint this
    // window loaded (DrawingsFingerprint), or null for a project that had no
    // drawings block. Given, it rides as X-ValeVision-Drawings-Base and the
    // server refuses the write when the block on disk is no longer that one:
    // the result then has conflict true. Left out, the write is not judged -
    // a save of other keys leaves the block as it found it on disk.
    // Resolves to { ok, skipped, error, conflict?, drawings?, backup? };
    // never rejects.
    // ------------------------------------------------------------
    let Na__LocalMirror__MergeQueue = Promise.resolve();
    function Na__LocalMirror__MergeKeys(partialObject, options) {
        let snapshot = null;
        try {
            snapshot = JSON.parse(JSON.stringify(partialObject || null));
        } catch (error) {
            return Promise.resolve(Na__LocalMirror__Result(false, false, 'nothing to write: the keys could not be read'));
        }
        const opts = Object.assign({}, options || {});
        const job  = Na__LocalMirror__MergeQueue
            .then(() => Na__LocalMirror__MergeKeysNow(snapshot, opts))
            .catch((error) => Na__LocalMirror__Result(false, false, (error && error.message) || 'the project was not saved'));
        Na__LocalMirror__MergeQueue = job.then(() => undefined, () => undefined);
        return job;
    }
    async function Na__LocalMirror__MergeKeysNow(partialObject, options) {
        if (!partialObject || typeof partialObject !== 'object' || Array.isArray(partialObject)) return Na__LocalMirror__Result(false, false, 'nothing to write');
        const place = Na__LocalMirror__Locate();
        if (!place) return Na__LocalMirror__Result(false, false, 'no project for this page (?project= names none the library has)');
        const headers = {};
        if (options && options.drawingsBase !== undefined) headers[Na__LocalMirror__DrawingsBaseHeader] = options.drawingsBase || 'none';   // <-- null: the project had no drawings block when it was loaded
        const result = await Na__LocalMirror__PostJson(place.dataUrl, place.origin, partialObject, headers, 'PATCH');    // <-- Merged on the server, under its lock
        if (result.ok) Na__LocalMirror__NoteWritten(partialObject);              // <-- Live collaboration: what was written is what the server holds
        return result;
    }
    // ------------------------------------------------------------
    // ------------------------------------------------------------


    // FUNCTION | One Key of the Record as It Is on the Server Right Now
    // ------------------------------------------------------------
    // Resolves to { ok, error, value }, value undefined when the record has no such
    // key. Asked just before a save that replaces a whole key, so a change made since
    // (another window, a SketchUp sync) is found before anything is written. Never rejects.
    // ------------------------------------------------------------
    async function Na__LocalMirror__ReadKey(key) {
        const place = Na__LocalMirror__Locate();
        if (!place) return { ok : false, error : 'no project for this page (?project= names none the library has)', value : undefined };
        try {
            const response = await fetch(place.dataUrl, { cache : 'no-store', credentials : 'same-origin' });
            const answer   = await response.json().catch(() => null);
            if (response.ok && answer && typeof answer === 'object') return { ok : true, error : null, value : answer[key] };
            return { ok : false, error : (answer && answer.error) || `the project could not be read (${response.status})`, value : undefined };
        } catch (error) {
            return { ok : false, error : (error && error.message) || 'the project could not be read', value : undefined };
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | What the Drawings Block on Disk Is Right Now
    // ------------------------------------------------------------
    // Resolves to { ok, skipped, unsupported, error, drawings }, where
    // drawings is { savedIso, digest } as the server computes it:
    // digest 'sha1:...' of the block's canonical JSON, null when the file has
    // no block. Asked as a project loads, so a save can say what it was built
    // on, and again just before a save, so a block changed since - by another
    // window, an agent on the file, a git checkout - is found before anything
    // is written. unsupported (any 404 or 405) is a server without this route:
    // the caller saves unjudged, as it always did, rather than refusing to
    // save at all. Never rejects.
    // ------------------------------------------------------------
    async function Na__LocalMirror__DrawingsFingerprint() {
        const none = { ok : false, skipped : false, unsupported : false, error : null, drawings : null };
        const place = Na__LocalMirror__Locate();
        if (!place) return Object.assign(none, { error : 'no project for this page (?project= names none the library has)' });
        try {
            const response = await fetch(`${place.dataUrl}/drawings-fingerprint`, { cache : 'no-store', credentials : 'same-origin' });
            const answer   = await response.json().catch(() => null);
            if (response.ok && answer && answer.drawings && typeof answer.drawings === 'object') {
                return Object.assign(none, { ok : true, drawings : { savedIso : answer.drawings.savedIso || null, digest : answer.drawings.digest || null } });
            }
            if (response.status === 404 || response.status === 405) {
                return Object.assign(none, { unsupported : true, error : (answer && answer.error) || `${Na__LocalMirror__ServerName} has no drawings fingerprint for this project` });
            }
            return Object.assign(none, { error : (answer && answer.error) || `the fingerprint could not be read (${response.status})` });
        } catch (error) {
            return Object.assign(none, { error : `${Na__LocalMirror__ServerName} did not answer (${(error && error.message) || 'no answer'})` });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Write a Whole Sibling File Into the Repository Copy
    // ------------------------------------------------------------
    // fileName: an allowed sibling (ValeVision__DrawingNotes__.json, or the
    // statement index). dataObject: the complete document. Resolves to { ok,
    // skipped, error }; never rejects. Creates the file when the folder has
    // none yet.
    // ------------------------------------------------------------
    async function Na__LocalMirror__WriteSiblingFile(fileName, dataObject) {
        if (Na__LocalMirror__SiblingFiles.indexOf(fileName) === -1) return Na__LocalMirror__Result(false, false, `refused local file "${fileName}"`);
        if (!dataObject || typeof dataObject !== 'object' || Array.isArray(dataObject)) {
            return Na__LocalMirror__Result(false, false, 'nothing to write');
        }

        const place = Na__LocalMirror__Locate();
        if (!place) return Na__LocalMirror__Result(false, false, 'no project for this page (?project= names none the library has)');

        return Na__LocalMirror__PostJson(`${place.dataUrl}/files/${encodeURIComponent(fileName)}`, place.origin, dataObject);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Live Collaboration (the feed, presence and the checked save)
// -----------------------------------------------------------------------------

    // MODULE STATE | What This Window Last Saw of Each Drawing Key on the Server
    // ------------------------------------------------------------
    const Na__LocalMirror__Seen      = new Map();                                // <-- key -> canonical JSON of the server's copy as this window last saw it
    const Na__LocalMirror__KeyMerges = new Map();                                // <-- key -> merge({ key, base, mine, theirs }) -> { value, setAside } | null
    let   Na__LocalMirror__SeenKnown = false;                                    // <-- NoteLoaded has run: a drawing key not in Seen was absent from the record
    let   Na__LocalMirror__Checkable = null;                                     // <-- { folderId, promise }: whether this server answers the checked save's read
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell the Window Something Happened
    // ------------------------------------------------------------
    function Na__LocalMirror__Tell(name, detail) {
        if (typeof window === 'undefined' || typeof CustomEvent !== 'function') return;
        try { window.dispatchEvent(new CustomEvent(name, { detail : detail })); }
        catch (error) { console.warn('[ValeVision3D] A listener of ' + name + ' failed.', error); }
    }
    // ------------------------------------------------------------


    // FUNCTION | Canonical JSON: Keys Sorted, So Two Copies of One Value Read Alike
    // ------------------------------------------------------------
    function Na__LocalMirror__Canon(value) {
        if (value === undefined) return Na__LocalMirror__ABSENT;
        const sortKeys = (node) => {
            if (Array.isArray(node)) return node.map(sortKeys);
            if (!node || typeof node !== 'object') return node;
            const out = {};
            Object.keys(node).sort().forEach((name) => { if (node[name] !== undefined) out[name] = sortKeys(node[name]); });
            return out;
        };
        return JSON.stringify(sortKeys(value));
    }
    // ------------------------------------------------------------


    // FUNCTION | The Record a Project Load Brought: What This Window Has Seen of the Drawing Keys
    // ------------------------------------------------------------
    // Called by the loading sequence with the record as fetched, before
    // anything edits it. Only the drawing keys are kept (the keys a drawings
    // save writes): the rest of the record is never judged here.
    // ------------------------------------------------------------
    function Na__LocalMirror__NoteLoaded(record) {
        Na__LocalMirror__Seen.clear();
        Na__LocalMirror__SeenKnown = false;
        Na__LocalMirror__Checkable = null;
        if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
        Na__LocalMirror__DRAWING_KEYS.forEach((key) => {
            if (record[key] !== undefined) Na__LocalMirror__Seen.set(key, Na__LocalMirror__Canon(record[key]));
        });
        Na__LocalMirror__SeenKnown = true;
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Plain Write Landed: Its Drawing Keys Are the Server's Copies Now
    // ------------------------------------------------------------
    // MergeKeys' own callers (the drawing register, a server without the
    // live routes) write a key whole, so what was sent is what the server
    // holds; a key named in _unset is gone from the record.
    // ------------------------------------------------------------
    function Na__LocalMirror__NoteWritten(partialObject) {
        if (!Na__LocalMirror__SeenKnown || !partialObject || typeof partialObject !== 'object') return;
        Na__LocalMirror__DRAWING_KEYS.forEach((key) => {
            if (partialObject[key] !== undefined) Na__LocalMirror__Seen.set(key, Na__LocalMirror__Canon(partialObject[key]));
        });
        if (Array.isArray(partialObject._unset)) {
            partialObject._unset.forEach((key) => { if (Na__LocalMirror__DRAWING_KEYS.indexOf(key) !== -1) Na__LocalMirror__Seen.delete(key); });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | A Key as This Window Last Saw It on the Server (canonical JSON)
    // ------------------------------------------------------------
    // '#absent' for a drawing key the record did not have; undefined for a
    // key this module never judged (any other key, or before a project load).
    // ------------------------------------------------------------
    function Na__LocalMirror__GetSeen(key) {
        if (Na__LocalMirror__Seen.has(key)) return Na__LocalMirror__Seen.get(key);
        return (Na__LocalMirror__SeenKnown && Na__LocalMirror__DRAWING_KEYS.indexOf(key) !== -1) ? Na__LocalMirror__ABSENT : undefined;
    }
    // ------------------------------------------------------------


    // FUNCTION | This Window Took the Server's Copy of a Key In (a live adopt)
    // ------------------------------------------------------------
    function Na__LocalMirror__AdoptKey(key, value) {
        Na__LocalMirror__Seen.set(key, Na__LocalMirror__Canon(value));
    }
    // ------------------------------------------------------------


    // FUNCTION | Give a Key Its Merge for a Save Both Sides Changed
    // ------------------------------------------------------------
    // merge({ key, base, mine, theirs }) answers { value, setAside } or null.
    // Without one, the server's copy of a key both changed stays whole and
    // this window's is set aside.
    // ------------------------------------------------------------
    function Na__LocalMirror__RegisterKeyMerge(key, merge) {
        if (typeof merge === 'function') Na__LocalMirror__KeyMerges.set(key, merge);
        else Na__LocalMirror__KeyMerges.delete(key);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Project's Live Events Since a Number, and Who Is at Work
    // ------------------------------------------------------------
    // since: the last event number this window heard (left out on a first
    // ask, which is told the number to ask from). boot: the feed's id as last
    // heard. Resolves to { ok, unsupported, denied, status, error, boot, seq,
    // events, presence, resync }: unsupported is a server without the route
    // (or a project it does not have), denied a session that may not listen
    // (signed out, or below the drawings level). Never rejects.
    // ------------------------------------------------------------
    async function Na__LocalMirror__LiveEvents(since, boot) {
        const none  = { ok : false, unsupported : false, denied : false, status : 0, error : null, boot : null, seq : 0, events : [], presence : [], resync : false };
        const place = Na__LocalMirror__Locate();
        if (!place) return Object.assign(none, { unsupported : true, error : 'no project for this page (?project= names none the library has)' });
        const query = new URLSearchParams();
        if (since !== undefined && since !== null) query.set('since', String(since));
        if (boot) query.set('boot', String(boot));
        const text = query.toString();
        try {
            const response = await fetch(`${place.dataUrl}/live${text ? '?' + text : ''}`, { cache : 'no-store', credentials : 'same-origin' });
            const answer   = await response.json().catch(() => null);
            none.status = response.status;
            if (response.ok && answer && answer.ok === true) {
                return Object.assign(none, {
                    ok       : true,
                    boot     : answer.boot || null,
                    seq      : Number(answer.seq) || 0,
                    events   : Array.isArray(answer.events) ? answer.events : [],
                    presence : Array.isArray(answer.presence) ? answer.presence : [],
                    resync   : answer.resync === true
                });
            }
            const words = (answer && answer.error) || `the live events could not be read (${response.status})`;
            if (response.status === 404 || response.status === 405) return Object.assign(none, { unsupported : true, error : words });
            if (response.status === 401 || response.status === 403) return Object.assign(none, { denied : true, error : words });
            return Object.assign(none, { error : words });
        } catch (error) {
            return Object.assign(none, { error : `${Na__LocalMirror__ServerName} did not answer (${(error && error.message) || 'no answer'})` });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Say What This Window's Driver Is Doing on the Project
    // ------------------------------------------------------------
    // payload: { note, focus : { sheet, drawing, scene, view, step, steps,
    // title }, expiresMs }. Shown on the chip of every other tab open on the
    // project while it is fresh. Resolves to { ok, skipped, error }.
    // ------------------------------------------------------------
    async function Na__LocalMirror__Announce(payload) {
        const place = Na__LocalMirror__Locate();
        if (!place) return Na__LocalMirror__Result(false, false, 'no project for this page (?project= names none the library has)');
        return Na__LocalMirror__PostJson(`${place.dataUrl}/live/presence`, place.origin, (payload && typeof payload === 'object') ? payload : {});
    }
    // ------------------------------------------------------------


    // FUNCTION | The Drawing Keys as the Server Holds Them Right Now
    // ------------------------------------------------------------
    // Resolves to { ok, unsupported, error, drawings, keysDigest, covers,
    // keys }: keys holds each drawing key the record has, covers names every
    // key the answer speaks for (present or not), drawings is the drawings
    // fingerprint and keysDigest the digest a checked save sends back with
    // its write. Never rejects.
    // ------------------------------------------------------------
    async function Na__LocalMirror__ReadDrawingKeys() {
        const none  = { ok : false, unsupported : false, error : null, drawings : null, keysDigest : null, covers : [], keys : {} };
        const place = Na__LocalMirror__Locate();
        if (!place) return Object.assign(none, { unsupported : true, error : 'no project for this page (?project= names none the library has)' });
        try {
            const response = await fetch(`${place.dataUrl}/live/drawings`, { cache : 'no-store', credentials : 'same-origin' });
            const answer   = await response.json().catch(() => null);
            if (response.ok && answer && answer.ok === true && answer.keys && typeof answer.keys === 'object' && typeof answer.keysDigest === 'string') {
                return Object.assign(none, {
                    ok         : true,
                    drawings   : (answer.drawings && typeof answer.drawings === 'object') ? answer.drawings : null,
                    keysDigest : answer.keysDigest,
                    covers     : Array.isArray(answer.covers) ? answer.covers : Object.keys(answer.keys),
                    keys       : answer.keys
                });
            }
            const words = (answer && answer.error) || `the drawings could not be read (${response.status})`;
            if (response.status === 404 || response.status === 405) return Object.assign(none, { unsupported : true, error : words });
            return Object.assign(none, { error : words });
        } catch (error) {
            return Object.assign(none, { error : `${Na__LocalMirror__ServerName} did not answer (${(error && error.message) || 'no answer'})` });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Can a Save From This Window Be Checked (asked of the server once a project)
    // ------------------------------------------------------------
    // False on a server without the live routes, and before a project load
    // has said what this window saw: the save then goes as it always did,
    // refused by the drawings save guard when the drawings have moved on.
    // ------------------------------------------------------------
    async function Na__LocalMirror__CanCheckSaves() {
        const place = Na__LocalMirror__Locate();
        if (!place || !Na__LocalMirror__SeenKnown) return false;
        if (!Na__LocalMirror__Checkable || Na__LocalMirror__Checkable.folderId !== place.folderId) {
            Na__LocalMirror__Checkable = {
                folderId : place.folderId,
                promise  : Na__LocalMirror__ReadDrawingKeys().then((read) => (read.ok ? true : (read.unsupported ? false : null)))
            };
        }
        const asked  = Na__LocalMirror__Checkable;
        const answer = await asked.promise;
        if (answer === null && Na__LocalMirror__Checkable === asked) Na__LocalMirror__Checkable = null;   // <-- No answer this time: asked again at the next save
        return answer === true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Decide One Key of a Checked Save
    // ------------------------------------------------------------
    // TrueVision's rules (its R2 client's DecideKey). Answers { verdict,
    // value, setAside }:
    //   'same'   - this window's copy is the server's: nothing to write
    //   'mine'   - only this window changed it, or it is told to overwrite,
    //              or the key was never judged: written as this window has it
    //   'theirs' - this window did not change it: never written
    //   'merged' - both changed it and the key has a merge
    //   'live'   - both changed it and nothing merges it: the server's copy
    //              stands, this window's is set aside for Put mine back
    // ------------------------------------------------------------
    function Na__LocalMirror__DecideKey(key, mine, theirs, overwrite) {
        const mineCanon   = Na__LocalMirror__Canon(mine);
        const theirsCanon = Na__LocalMirror__Canon(theirs);
        if (mineCanon === theirsCanon) return { verdict : 'same', value : mine, setAside : [] };
        const seen = Na__LocalMirror__GetSeen(key);
        if (overwrite === true || seen === undefined) return { verdict : 'mine', value : mine, setAside : [] };
        if (mineCanon === seen)   return { verdict : 'theirs', value : theirs, setAside : [] };   // <-- Never write a key this window did not change
        if (theirsCanon === seen) return { verdict : 'mine', value : mine, setAside : [] };
        const merge = Na__LocalMirror__KeyMerges.get(key);
        if (merge) {
            let merged = null;
            try {
                merged = merge({ key : key, base : (seen === Na__LocalMirror__ABSENT) ? undefined : JSON.parse(seen), mine : mine, theirs : theirs });
            } catch (error) {
                console.warn('[ValeVision3D] The merge for ' + key + ' failed: the server keeps its copy and this window\'s is set aside.', error);
                merged = null;
            }
            if (merged && merged.value !== undefined) {
                return { verdict : 'merged', value : merged.value, setAside : Array.isArray(merged.setAside) ? merged.setAside : [] };
            }
        }
        return { verdict : 'live', value : theirs, setAside : [ { key : key, kind : 'key', id : key, label : key, mine : JSON.parse(JSON.stringify(mine)) } ] };
    }
    // ------------------------------------------------------------


    // FUNCTION | Save Keys Without Putting Back What Someone Else Saved (the checked save)
    // ------------------------------------------------------------
    // partialObject: { KeyName : value } as MergeKeys takes. options:
    // { drawingsBase } for a server without the live routes (the save then
    // goes as MergeKeys, judged as before), and { overwrite : true | [keys] }
    // to write this window's copy whatever the server holds (Put mine back).
    // Resolves to MergeKeys' result plus, when the save was checked:
    //   checked  - true
    //   written  - { key : value } as the server holds each named key now
    //   merged   - { key : true } for a key that is a merge of both sides
    //   keptLive - [keys] whose server copy stood whole, this window's set aside
    //   setAside - [{ key, kind, list, id, label, mine }] for Put mine back
    //   nothing  - true when nothing needed writing
    // It then announces na-localmirror-project-saved, and
    // na-localmirror-set-aside when anything was set aside. Never rejects.
    // ------------------------------------------------------------
    function Na__LocalMirror__CheckedMergeKeys(partialObject, options) {
        let snapshot = null;
        try {
            snapshot = JSON.parse(JSON.stringify(partialObject || null));
        } catch (error) {
            return Promise.resolve(Na__LocalMirror__Result(false, false, 'nothing to write: the keys could not be read'));
        }
        const opts = Object.assign({}, options || {});
        const job  = Na__LocalMirror__MergeQueue
            .then(() => Na__LocalMirror__CheckedMergeKeysNow(snapshot, opts))
            .catch((error) => Na__LocalMirror__Result(false, false, (error && error.message) || 'the project was not saved'));
        Na__LocalMirror__MergeQueue = job.then(() => undefined, () => undefined);
        return job;
    }
    async function Na__LocalMirror__CheckedMergeKeysNow(partialObject, options) {
        if (!partialObject || typeof partialObject !== 'object' || Array.isArray(partialObject)) return Na__LocalMirror__Result(false, false, 'nothing to write');
        const place = Na__LocalMirror__Locate();
        if (!place) return Na__LocalMirror__Result(false, false, 'no project for this page (?project= names none the library has)');
        const names     = Object.keys(partialObject);
        const overwrite = (key) => options.overwrite === true || (Array.isArray(options.overwrite) && options.overwrite.indexOf(key) !== -1);
        const plain     = (options.drawingsBase !== undefined) ? { drawingsBase : options.drawingsBase } : {};
        let   result    = null;

        for (let attempt = 0; attempt < Na__LocalMirror__CheckedTries; attempt += 1) {
            const read = Na__LocalMirror__SeenKnown ? await Na__LocalMirror__ReadDrawingKeys() : { ok : false };
            if (!read.ok) return Na__LocalMirror__MergeKeysNow(partialObject, plain);   // <-- No checked read here: the save goes as it always did, judged by the drawings save guard

            const out      = {};                                                 // <-- What this save writes
            const written  = {};                                                 // <-- What the server holds for each named key afterwards
            const merged   = {};
            const keptLive = [];
            const setAside = [];
            const inStep   = [];                                                 // <-- Keys this window holds as the server does, unwritten
            names.forEach((key) => {
                const mine = partialObject[key];
                if (read.covers.indexOf(key) === -1) { out[key] = mine; written[key] = mine; return; }   // <-- Not a key the read speaks for: written as given
                const theirs  = read.keys[key];
                const decided = Na__LocalMirror__DecideKey(key, mine, theirs, overwrite(key));
                const differs = decided.verdict === 'merged' && Na__LocalMirror__Canon(decided.value) !== Na__LocalMirror__Canon(theirs);
                if (decided.verdict === 'mine' || differs) {
                    out[key]     = decided.value;
                    written[key] = decided.value;
                } else if (theirs !== undefined) {
                    written[key] = theirs;
                }
                if (decided.verdict === 'merged') merged[key] = true;
                if (decided.verdict === 'live')   keptLive.push(key);
                if (decided.verdict === 'same' || (decided.verdict === 'merged' && !differs)) inStep.push(key);
                decided.setAside.forEach((entry) => setAside.push(entry));
            });

            if (!Object.keys(out).length) {
                result          = Na__LocalMirror__Result(true, false, null);
                result.nothing  = true;
                result.drawings = read.drawings;
            } else {
                const headers = {};
                headers[Na__LocalMirror__KeysBaseHeader] = read.keysDigest;
                result = await Na__LocalMirror__PostJson(place.dataUrl, place.origin, out, headers, 'PATCH');
                if (!result.ok && result.keysMoved === true && attempt + 1 < Na__LocalMirror__CheckedTries) continue;   // <-- Someone saved between the read and the write: read, decide and write again
                if (!result.ok) return result;
            }

            Object.keys(out).forEach((key) => {                                  // <-- What was written is what the server holds
                if (read.covers.indexOf(key) !== -1) Na__LocalMirror__Seen.set(key, Na__LocalMirror__Canon(out[key]));
            });
            inStep.forEach((key) => Na__LocalMirror__Seen.set(key, Na__LocalMirror__Canon(read.keys[key])));
            Object.assign(result, { checked : true, written : written, merged : merged, keptLive : keptLive, setAside : setAside });
            Na__LocalMirror__Tell(Na__LocalMirror__SAVED_EVENT, {
                keys : Object.keys(out), written : written, merged : merged, keptLive : keptLive, setAside : setAside, nothing : result.nothing === true
            });
            if (setAside.length) Na__LocalMirror__Tell(Na__LocalMirror__SET_ASIDE_EVENT, { entries : setAside });
            return result;
        }
        return result || Na__LocalMirror__Result(false, false, 'the project was not saved');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Statement Files (a folder of markdown and pictures, not one document)
// -----------------------------------------------------------------------------

    // FUNCTION | List Everything Under the Project's Statements Folder
    // ------------------------------------------------------------
    // A static server cannot list a folder, so the API answers this
    // one. Resolves to { ok, entries, exists, error }; never rejects.
    // ------------------------------------------------------------
    async function Na__LocalMirror__StatementTree() {
        const place = Na__LocalMirror__Locate();
        if (!place) return { ok : false, skipped : false, entries : [], error : 'no project for this page (?project= names none the library has)' };

        try {
            const response = await fetch(Na__AppUtils__ApiUrl(`${Na__LocalMirror__StatementsApi}/tree?${place.query}`), { cache : 'no-store', credentials : 'same-origin' });
            if (!response.ok) {
                const answer = await response.json().catch(() => null);
                return { ok : false, skipped : false, entries : [], error : (answer && answer.error) || `no statement routes on ${Na__LocalMirror__ServerName} (HTTP ${response.status})` };
            }
            const data = await response.json();
            return { ok : true, skipped : false, exists : data.exists !== false, entries : Array.isArray(data.entries) ? data.entries : [], error : null };
        } catch (error) {
            return { ok : false, skipped : false, entries : [], error : (error && error.message) || 'no answer' };
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | POST to One of the Statement Routes
    // ------------------------------------------------------------
    async function Na__LocalMirror__StatementPost(route, payload) {
        const place = Na__LocalMirror__Locate();
        if (!place) return Na__LocalMirror__Result(false, false, 'no project for this page (?project= names none the library has)');
        return Na__LocalMirror__PostJson(
            Na__AppUtils__ApiUrl(`${Na__LocalMirror__StatementsApi}/${route}?${place.query}`),
            place.origin,
            payload
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Write One Statement Text File Into the Project Folder
    // ------------------------------------------------------------
    // path is relative to 10__StatementDocs, e.g.
    // "01__PreApp__Statement/3047_S01__Doous__PreApplicationStatement__.md".
    // ------------------------------------------------------------
    async function Na__LocalMirror__WriteStatementFile(path, text) {
        if (typeof text !== 'string') return Na__LocalMirror__Result(false, false, 'nothing to write');
        return Na__LocalMirror__StatementPost('file', { path : path, text : text });
    }
    // ------------------------------------------------------------


    // FUNCTION | Make a Folder Under the Project's Statements Folder
    // ------------------------------------------------------------
    async function Na__LocalMirror__MakeStatementFolder(path) {
        return Na__LocalMirror__StatementPost('folder', { path : path });
    }
    // ------------------------------------------------------------


    // FUNCTION | Move or Rename Something Inside the Statements Folder
    // ------------------------------------------------------------
    async function Na__LocalMirror__MoveStatement(fromPath, toPath) {
        return Na__LocalMirror__StatementPost('move', { from : fromPath, to : toPath });
    }
    // ------------------------------------------------------------


    // FUNCTION | Delete a Statement File or Folder
    // ------------------------------------------------------------
    // The server asks for the path twice - once as the instruction and once as
    // the confirmation - because this one takes a folder of writing with it.
    // ------------------------------------------------------------
    async function Na__LocalMirror__DeleteStatement(path) {
        return Na__LocalMirror__StatementPost('delete', { path : path, confirm : path });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Local Project Data Mirror API
    // ------------------------------------------------------------
    export {
        Na__LocalMirror__MergeKeys,
        Na__LocalMirror__ReadKey,
        Na__LocalMirror__DrawingsFingerprint,
        Na__LocalMirror__WriteSiblingFile,
        Na__LocalMirror__SAVED_EVENT,                                         // <-- Live collaboration (v2.99.65), from here to CheckedMergeKeys
        Na__LocalMirror__SET_ASIDE_EVENT,
        Na__LocalMirror__DRAWING_KEYS,
        Na__LocalMirror__Canon,
        Na__LocalMirror__NoteLoaded,
        Na__LocalMirror__GetSeen,
        Na__LocalMirror__AdoptKey,
        Na__LocalMirror__RegisterKeyMerge,
        Na__LocalMirror__LiveEvents,
        Na__LocalMirror__Announce,
        Na__LocalMirror__ReadDrawingKeys,
        Na__LocalMirror__CanCheckSaves,
        Na__LocalMirror__CheckedMergeKeys,
        Na__LocalMirror__StatementTree,
        Na__LocalMirror__WriteStatementFile,
        Na__LocalMirror__MakeStatementFolder,
        Na__LocalMirror__MoveStatement,
        Na__LocalMirror__DeleteStatement
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
