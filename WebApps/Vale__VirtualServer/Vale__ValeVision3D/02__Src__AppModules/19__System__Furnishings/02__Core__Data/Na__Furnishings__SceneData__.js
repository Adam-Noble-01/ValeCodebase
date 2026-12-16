// =============================================================================
// VALEVISION3D - FURNISHINGS - THE PROJECT'S SCENE DATA
// =============================================================================
//
// FILE       : Na__Furnishings__SceneData__.js
// NAMESPACE  : Na__FurnData
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The one object a project holds for its placed furniture: what a new one
//              contains, reading one safely, and saving it back
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - PEOPLE'S WAY (Na__Entourage__SceneData__.js), line for line where the job is the same. One
//   key, Furnishings__SceneData, in the project's ProjectData__<id>__.json, Record dialect: lists
//   take the singular (Furnishings__SceneData__Items holds Furnishings__Item__Uid).
// - EVERY PARAMETER IS WRITTEN, not only what differs from a default, so a later change of default
//   never alters a finished project. A key this version does not know is kept.
// - THE RECORD IS ALL A CLIENT EVER READS. Staff work on it with what is waiting laid over it,
//   read from the server when a project opens.
// - A SAVE SAYS WHAT CHANGED, not the whole key: what this window read and what it holds now, and
//   the server works out the difference piece by piece (22__System__SceneAssets, and the API's
//   Logic file), so a SketchUp sync or somebody else's work since is never overwritten.
// - A PIECE HAS NO SCALE (D01): furniture keeps its real size. It turns about the vertical only.
//
// FRAMES:
// - A piece's position is integer mm in three.js axes: the asset's SketchUp insertion point.
//   RotationDeg turns it about +Y, counter-clockwise seen from above, one decimal, absent at 0.
//
// INTEGRATION:
// - Opened by ../Na__Furnishings__.js when a project is enabled, or switched on.
// - Defaults from ../Na__Furnishings__AppConfig__.json, whose keys are the same keys.
// - No static imports, so it costs nothing until needed and runs in Node for checks.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.67)
// - Per-piece freeze-off visibility (Furnishings__Item__Hidden, omitted when false):
//   Na__FurnData__IsHidden and Na__FurnData__SetHidden, carried through ItemToBuild
//   and ItemKey.
//
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__SceneData__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Record's Key, the Config, the Events
    // ------------------------------------------------------------
    const Na__FurnData__K_ROOT      = 'Furnishings__SceneData';                // <-- Joins ProjectData__EditorOwnedKeys__Keys, so a SketchUp sync keeps it
    const Na__FurnData__CONFIG_URL  = new URL('../Na__Furnishings__AppConfig__.json', import.meta.url);
    const Na__FurnData__DIRTY_EVENT = 'na-furnishings-dirty-changed';
    const Na__FurnData__WORK_EVENT  = 'na-furnishings-work-changed';           // <-- Who did what has changed: a menu row or a panel reads it again
    const Na__FurnData__SYSTEM      = 'Furnishings';                           // <-- What the placed-assets routes call this system
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Variables
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | The Open Project's Object
    // ------------------------------------------------------------
    const Na__FurnData__State = {
        configPromise : null,
        current       : null,
        dirty         : false,
        base          : 'null',                                                // <-- The object as this window last read it, as one string: what a save is measured against
        summary       : null,                                                  // <-- Who did what, as the server last said
        me            : null,                                                  // <-- { code, name }
        isAdmin       : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pure Functions (no page needed)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is This a Plain Object? (Not a List, Not Null)
    // ------------------------------------------------------------
    function Na__FurnData__IsPlain(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Object as One String, Whatever Order Its Keys Came In
    // ------------------------------------------------------------
    function Na__FurnData__Canon(value) {
        const tidy = (item) => {
            if (Array.isArray(item)) return item.map(tidy);
            if (!Na__FurnData__IsPlain(item)) return item;
            const sorted = {};
            Object.keys(item).sort().forEach((key) => { sorted[key] = tidy(item[key]); });
            return sorted;
        };
        return JSON.stringify(value === undefined ? null : tidy(value));
    }
    // ------------------------------------------------------------


    // FUNCTION | A Whole New Object from the App's Config, Every Parameter Present
    // ------------------------------------------------------------
    function Na__FurnData__DefaultsFromConfig(config) {
        const scene = config.Furnishings__SceneData__Config;
        return {
            Furnishings__SceneData__SchemaVersion              : scene.Furnishings__SceneData__SchemaVersion,
            Furnishings__SceneData__Enabled                    : scene.Furnishings__SceneData__EnabledByDefault !== false,
            Furnishings__SceneData__ShowByDefault              : scene.Furnishings__SceneData__ShowByDefault,
            Furnishings__SceneData__DefaultTransparencyPercent : scene.Furnishings__SceneData__DefaultTransparencyPercent,
            Furnishings__SceneData__Assets                     : {},
            Furnishings__SceneData__Items                      : []
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Saved Object Laid Over the Defaults
    // ------------------------------------------------------------
    // Returns a new object. A saved value always wins, false and 0 included. A saved list or map is
    // taken whole. A nested block merges key by key, and an unknown key is kept.
    // ------------------------------------------------------------
    function Na__FurnData__Normalise(raw, config) {
        const lay = (saved, defaults) => {
            const merged = {};
            Object.keys(defaults).forEach((key) => {
                const hasSaved = Na__FurnData__IsPlain(saved) && saved[key] !== undefined;
                if (Na__FurnData__IsPlain(defaults[key]) && Object.keys(defaults[key]).length > 0) {
                    merged[key] = lay(hasSaved ? saved[key] : null, defaults[key]);
                } else {
                    merged[key] = hasSaved ? saved[key] : defaults[key];
                }
            });
            if (Na__FurnData__IsPlain(saved)) {
                Object.keys(saved).forEach((key) => {
                    if (merged[key] === undefined) merged[key] = saved[key];   // <-- From a later version: never stripped
                });
            }
            return merged;
        };
        return JSON.parse(JSON.stringify(lay(raw, Na__FurnData__DefaultsFromConfig(config))));
    }
    // ------------------------------------------------------------


    // FUNCTION | A Turn as the Record Keeps It: One Decimal in 0 to 360, Absent at 0
    // ------------------------------------------------------------
    function Na__FurnData__TidyTurn(degrees) {
        if (!Number.isFinite(degrees)) return 0;
        let turned = ((degrees % 360) + 360) % 360;
        turned = Math.round(turned * 10) / 10;
        return turned >= 360 ? 0 : turned;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set a Piece's Turn, Leaving the Key Out at 0
    // ------------------------------------------------------------
    function Na__FurnData__SetTurn(item, degrees) {
        const turned = Na__FurnData__TidyTurn(degrees);
        if (turned === 0) delete item.Furnishings__Item__RotationDeg;
        else item.Furnishings__Item__RotationDeg = turned;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Piece Frozen Off (Hidden When the Furnishings Panel Is Closed)?
    // ------------------------------------------------------------
    function Na__FurnData__IsHidden(item) {
        return !!(item && item.Furnishings__Item__Hidden === true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Freeze or Unfreeze a Piece, Leaving the Key Out When Visible
    // ------------------------------------------------------------
    function Na__FurnData__SetHidden(item, hidden) {
        if (!item) return;
        if (hidden === true) item.Furnishings__Item__Hidden = true;
        else delete item.Furnishings__Item__Hidden;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Saved Piece, as the Layer Wants It
    // ------------------------------------------------------------
    function Na__FurnData__ItemToBuild(item) {
        return {
            uid         : item.Furnishings__Item__Uid || '',
            assetId     : item.Furnishings__Item__AssetId,
            positionMm  : item.Furnishings__Item__PositionMm,
            rotationDeg : Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg),
            hidden      : Na__FurnData__IsHidden(item),
            key         : Na__FurnData__ItemKey(item)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Where and How a Piece Stands, as One String
    // ------------------------------------------------------------
    function Na__FurnData__ItemKey(item) {
        return [
            item.Furnishings__Item__AssetId,
            item.Furnishings__Item__PositionMm,
            Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg),
            Na__FurnData__IsHidden(item) ? '1' : '0'
        ].join('|');
    }
    // ------------------------------------------------------------


    // FUNCTION | The Next Free Uid, Such as F0007
    // ------------------------------------------------------------
    function Na__FurnData__NextUid(items) {
        let highest = 0;
        (items || []).forEach((item) => {
            const text = String(item.Furnishings__Item__Uid || '');
            if (!text.startsWith('F')) return;
            const number = parseInt(text.slice(1), 10);
            if (number > highest) highest = number;
        });
        return 'F' + String(highest + 1).padStart(4, '0');
    }
    // ------------------------------------------------------------


    // FUNCTION | A Piece by Its Uid, or Null
    // ------------------------------------------------------------
    function Na__FurnData__FindItem(sceneData, uid) {
        return (sceneData.Furnishings__SceneData__Items || []).find((item) => item.Furnishings__Item__Uid === uid) || null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Open Project
// -----------------------------------------------------------------------------

    // FUNCTION | Read the App's Config, Once
    // ------------------------------------------------------------
    function Na__FurnData__LoadConfig() {
        if (!Na__FurnData__State.configPromise) {
            Na__FurnData__State.configPromise = fetch(Na__FurnData__CONFIG_URL)
                .then((response) => {
                    if (!response.ok) throw new Error('the furnishings config answered ' + response.status);
                    return response.json();
                })
                .catch((error) => {
                    Na__FurnData__State.configPromise = null;                  // <-- A later call may retry
                    throw error;
                });
        }
        return Na__FurnData__State.configPromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Open a Project's Object
    // ------------------------------------------------------------
    // raw: the record's own object, or null with no key. Staff read what they work on from the
    // server, and if that cannot be asked they work from the record.
    // ------------------------------------------------------------
    async function Na__FurnData__Open(raw) {
        const state  = Na__FurnData__State;
        const config = await Na__FurnData__LoadConfig();
        let source = raw;
        const gate = await import('../../03__AppUtils/Na__AppUtils__DevGate__.js');
        if (gate.Na__DevGate__IsStaff()) {
            const api = await import('../../22__System__SceneAssets/Na__SceneAssets__Api__.js');
            const answer = await api.Na__SceneApi__ReadWorking(Na__FurnData__SYSTEM);
            if (answer.ok) {
                if (answer.object) source = answer.object;
                Na__FurnData__KeepWork(answer);
            } else {
                console.warn('[ValeVision3D Furnishings] What staff are working on could not be read, so this shows what is approved:', answer.error);
            }
        }
        state.current = Na__FurnData__Normalise(source, config);
        state.dirty   = false;
        state.base    = Na__FurnData__Canon(state.current);
        return state.current;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep What the Server Says About Who Did What
    // ------------------------------------------------------------
    function Na__FurnData__KeepWork(answer) {
        const state = Na__FurnData__State;
        state.summary = answer.summary || null;
        state.me      = answer.me || null;
        state.isAdmin = answer.isAdmin === true;
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(Na__FurnData__WORK_EVENT));
    }
    // ------------------------------------------------------------


    // FUNCTION | Who Did What, as the Server Last Said: { summary, me, isAdmin }
    // ------------------------------------------------------------
    function Na__FurnData__Work() {
        const state = Na__FurnData__State;
        return { summary : state.summary, me : state.me, isAdmin : state.isAdmin };
    }
    // ------------------------------------------------------------


    // FUNCTION | Has the Server Got This Piece? (It Is in What This Window Last Read)
    // ------------------------------------------------------------
    function Na__FurnData__IsOnServer(uid) {
        let read = null;
        try { read = JSON.parse(Na__FurnData__State.base || 'null'); } catch (error) { return false; }
        return !!read && (read.Furnishings__SceneData__Items || []).some((row) => row && row.Furnishings__Item__Uid === uid);
    }
    // ------------------------------------------------------------


    // FUNCTION | Take What the Server Now Says Is True
    // ------------------------------------------------------------
    // answer: from any of the placed-assets routes. sent: what a save sent, as one string, or
    // nothing after an approval or a put back. True if the object changed, so the caller can bring
    // the picture and the panels into line. It stays the one object: everything holds it.
    // ------------------------------------------------------------
    async function Na__FurnData__TakeAnswer(answer, sent) {
        const state  = Na__FurnData__State;
        const config = await Na__FurnData__LoadConfig();
        Na__FurnData__KeepWork(answer);
        if (!state.current) return false;

        // CHANGED DURING THE SAVE | What was sent is what the server knows, and the rest stays unsaved
        if (sent !== undefined && Na__FurnData__Canon(state.current) !== sent) {
            state.base = sent;
            return false;
        }

        const fresh     = Na__FurnData__Normalise(answer.object, config);
        const freshText = Na__FurnData__Canon(fresh);
        const differs   = freshText !== Na__FurnData__Canon(state.current);
        if (differs) {
            Object.keys(state.current).forEach((key) => { delete state.current[key]; });
            Object.assign(state.current, fresh);
        }
        state.base = freshText;
        Na__FurnData__SetDirty(false);
        return differs;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Open Project's Object, or Null
    // ------------------------------------------------------------
    function Na__FurnData__Current() {
        return Na__FurnData__State.current;
    }
    // ------------------------------------------------------------


    // FUNCTION | Has It Changed Since It Was Last Saved?
    // ------------------------------------------------------------
    function Na__FurnData__IsDirty() {
        return Na__FurnData__State.dirty;
    }
    // ------------------------------------------------------------


    // FUNCTION | Say Whether It Has Changed Since It Was Last Saved
    // ------------------------------------------------------------
    function Na__FurnData__SetDirty(dirty) {
        const state = Na__FurnData__State;
        if (dirty && state.current && state.base && Na__FurnData__Canon(state.current) === state.base) dirty = false;   // <-- Undone back to what was saved: nothing to save
        if (Na__FurnData__State.dirty === !!dirty) return;
        Na__FurnData__State.dirty = !!dirty;
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(Na__FurnData__DIRTY_EVENT, { detail : { dirty : Na__FurnData__State.dirty } }));
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Take the Object Out of the Project's File: Final
    // ------------------------------------------------------------
    // The one way anything here is deleted (Adam, v2.76.2: "Delete should mean delete").
    // ------------------------------------------------------------
    async function Na__FurnData__RemoveAll() {
        try {
            const gate = await import('../../03__AppUtils/Na__AppUtils__DevGate__.js');
            if (!gate.Na__DevGate__IsAuthoringEnabled()) return { ok : false, error : 'removing furnishings is for app admins' };

            const mirror = await import('../../03__AppUtils/Na__AppUtils__LocalProjectMirror__.js');
            const result = await mirror.Na__LocalMirror__MergeKeys({ _unset : [Na__FurnData__K_ROOT] });
            if (result && result.ok) {
                Na__FurnData__State.current = null;
                Na__FurnData__State.base    = 'null';
                Na__FurnData__SetDirty(false);
            }
            return result;
        } catch (error) {
            return { ok : false, error : (error && error.message) || 'the furnishings were not removed' };
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Save the Object into the Project's File
    // ------------------------------------------------------------
    // Resolves to { ok, error, merged, approvedNow, counts }, and never rejects. merged: the object
    // changed, because somebody else's work came back with it. The gate only decides what the page
    // offers: the server's own check protects the file.
    // ------------------------------------------------------------
    async function Na__FurnData__Save() {
        const state = Na__FurnData__State;
        if (!state.current) return { ok : false, error : 'this project has no furnishings to save' };
        try {
            const gate = await import('../../03__AppUtils/Na__AppUtils__DevGate__.js');
            if (!gate.Na__DevGate__IsStaff()) return { ok : false, error : 'saving furnishings is for staff' };

            const api    = await import('../../22__System__SceneAssets/Na__SceneAssets__Api__.js');
            const sent   = Na__FurnData__Canon(state.current);
            const answer = await api.Na__SceneApi__Save(Na__FurnData__SYSTEM, JSON.parse(state.base), state.current);
            if (!answer.ok) return answer;
            const merged = await Na__FurnData__TakeAnswer(answer, sent);
            return { ok : true, error : null, merged, approvedNow : answer.approvedNow === true, counts : answer.counts || null };
        } catch (error) {
            return { ok : false, error : (error && error.message) || 'the furnishings were not saved' };
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Data API
    // ------------------------------------------------------------
    export {
        Na__FurnData__K_ROOT,
        Na__FurnData__DIRTY_EVENT,
        Na__FurnData__WORK_EVENT,
        Na__FurnData__SYSTEM,
        Na__FurnData__Canon,
        Na__FurnData__DefaultsFromConfig,
        Na__FurnData__Normalise,
        Na__FurnData__TidyTurn,
        Na__FurnData__SetTurn,
        Na__FurnData__IsHidden,
        Na__FurnData__SetHidden,
        Na__FurnData__ItemToBuild,
        Na__FurnData__ItemKey,
        Na__FurnData__NextUid,
        Na__FurnData__FindItem,
        Na__FurnData__LoadConfig,
        Na__FurnData__Open,
        Na__FurnData__Current,
        Na__FurnData__IsDirty,
        Na__FurnData__SetDirty,
        Na__FurnData__Work,
        Na__FurnData__IsOnServer,
        Na__FurnData__TakeAnswer,
        Na__FurnData__RemoveAll,
        Na__FurnData__Save
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
