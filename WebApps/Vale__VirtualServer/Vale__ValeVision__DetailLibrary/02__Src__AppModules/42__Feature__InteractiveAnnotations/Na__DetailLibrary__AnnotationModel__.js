// =============================================================================
// VALEVISION DETAIL LIBRARY - INTERACTIVE ANNOTATIONS - DATA MODEL
// =============================================================================
//
// FILE       : Na__DetailLibrary__AnnotationModel__.js
// NAMESPACE  : Na__DlAnnoModel
// MODULE     : Feature - Interactive Annotations (pure model, no three, no DOM)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Hold one assembly's DetailAssembly__Record__Callouts as an
//              ordered list with clean 1..n numbering, unique CAL-<n> ids,
//              validation, live previews (drags) and session undo and redo,
//              so the editor, the MCP tools and Node tests share one set of
//              rules
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - Every value stays in SketchUp Z-up millimetres (+X Right, +Y Back, +Z Up),
//   the stored frame of the Object Library; the editor converts once at the
//   three.js boundary through Na__DetailLibrary__Coords__.js.
// - Keys are the existing Callout__* keys; no new key. Unknown extra keys on a
//   record are carried through untouched, after the known keys.
// - A committed change is one undo step. A drag is a preview (Begin, Preview,
//   End): it moves live with no history, and End commits it as one step, or
//   puts it back when cancelled.
// - Adam, 02-Dec-2026: "make a more interactive annotation adding and editing
//   system ... making it easy for people to add annotatrion leaders and to
//   edit exiting".
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - 0.0.1
// - First version: list, add, update, reorder, remove, replace-all (a
//   recovered draft), previews, undo and redo, revision counter for the
//   unsaved state, validation, leader-end and default bubble placement maths.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Constants
// -----------------------------------------------------------------------------

    const Na__DlAnnoModel__KEYS = [
        'Callout__Id',
        'Callout__Number',
        'Callout__Title',
        'Callout__Body',
        'Callout__AnchorSuMm',
        'Callout__OffsetSuMm',
        'Callout__TargetNodeUid',
        'Callout__ClientVisible'
    ];

    const Na__DlAnnoModel__DEFAULT_OFFSET = [0, -140, 110];                    // <-- Up and to the front, as the old Place Callout did
    const Na__DlAnnoModel__TITLE_MAX      = 120;
    const Na__DlAnnoModel__BODY_MAX       = 2000;
    const Na__DlAnnoModel__HISTORY_MAX    = 200;
    const Na__DlAnnoModel__DEFAULT_TITLE  = 'Detail Note';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Value Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Round a Millimetre Value to 0.1 mm
    // ------------------------------------------------------------
    function Na__DlAnnoModel__RoundMm(v) {
        const n = Math.round(Number(v) * 10) / 10;
        return Object.is(n, -0) ? 0 : n;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a 3-Number Millimetre Tuple (or null When Not Valid)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__ReadTuple(raw) {
        if (!Array.isArray(raw) || raw.length !== 3) return null;
        const out = [];
        for (let i = 0; i < 3; i++) {
            const n = Number(raw[i]);
            if (!Number.isFinite(n)) return null;
            out.push(Na__DlAnnoModel__RoundMm(n));
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clean a Title or Body String
    // ------------------------------------------------------------
    function Na__DlAnnoModel__CleanText(raw, maxLen, singleLine) {
        let s = (raw === null || raw === undefined) ? '' : String(raw);
        if (singleLine) s = s.replace(/[\r\n\t]+/g, ' ');
        s = s.replace(/\r\n/g, '\n').trim();
        if (s.length > maxLen) s = s.slice(0, maxLen).trim();
        return s;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Deep Copy a Plain JSON Value
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Copy(v) {
        return JSON.parse(JSON.stringify(v));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Numeric Suffix of a CAL-<n> Id (0 When None)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__IdNumber(id) {
        const m = /^CAL-(\d+)$/.exec(String(id || ''));
        return m ? parseInt(m[1], 10) : 0;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Normalise One Callout Record
// -----------------------------------------------------------------------------

    // FUNCTION | Normalise a Raw Callout Into Canonical Key Order (Extras Kept)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Normalise(raw) {
        const src = (raw && typeof raw === 'object') ? raw : {};
        const out = {
            Callout__Id            : String(src.Callout__Id || ''),
            Callout__Number        : Number(src.Callout__Number) || 0,
            Callout__Title         : Na__DlAnnoModel__CleanText(src.Callout__Title, Na__DlAnnoModel__TITLE_MAX, true) || Na__DlAnnoModel__DEFAULT_TITLE,
            Callout__Body          : Na__DlAnnoModel__CleanText(src.Callout__Body, Na__DlAnnoModel__BODY_MAX, false),
            Callout__AnchorSuMm    : Na__DlAnnoModel__ReadTuple(src.Callout__AnchorSuMm) || [0, 0, 0],
            Callout__OffsetSuMm    : Na__DlAnnoModel__ReadTuple(src.Callout__OffsetSuMm) || Na__DlAnnoModel__DEFAULT_OFFSET.slice(),
            Callout__TargetNodeUid : src.Callout__TargetNodeUid ? String(src.Callout__TargetNodeUid) : null,
            Callout__ClientVisible : src.Callout__ClientVisible !== false
        };
        Object.keys(src).forEach((k) => {
            if (!Na__DlAnnoModel__KEYS.includes(k)) out[k] = Na__DlAnnoModel__Copy(src[k]);
        });
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | List Problems With a Raw Callouts Array (Empty When Clean)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Validate(rawList, nodeUids) {
        const problems = [];
        if (!Array.isArray(rawList)) return ['DetailAssembly__Record__Callouts is not a list.'];
        const ids  = new Set();
        const uids = nodeUids ? new Set(nodeUids) : null;
        rawList.forEach((c, i) => {
            const at = 'Callout ' + (i + 1);
            if (!c || typeof c !== 'object') { problems.push(at + ' is not an object.'); return; }
            if (!c.Callout__Id) problems.push(at + ' has no Callout__Id.');
            else if (ids.has(c.Callout__Id)) problems.push(at + ' repeats id ' + c.Callout__Id + '.');
            ids.add(c.Callout__Id);
            if (c.Callout__Number !== i + 1) problems.push(at + ' is numbered ' + c.Callout__Number + ', expected ' + (i + 1) + '.');
            if (!Na__DlAnnoModel__CleanText(c.Callout__Title, Na__DlAnnoModel__TITLE_MAX, true)) problems.push(at + ' has no title.');
            if (!Na__DlAnnoModel__ReadTuple(c.Callout__AnchorSuMm)) problems.push(at + ' anchor is not three numbers in mm.');
            if (!Na__DlAnnoModel__ReadTuple(c.Callout__OffsetSuMm)) problems.push(at + ' offset is not three numbers in mm.');
            if (typeof c.Callout__ClientVisible !== 'boolean') problems.push(at + ' Callout__ClientVisible is not true or false.');
            if (uids && c.Callout__TargetNodeUid && !uids.has(c.Callout__TargetNodeUid)) {
                problems.push(at + ' targets ' + c.Callout__TargetNodeUid + ', which is not a node of this assembly.');
            }
        });
        return problems;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Model State, History and Change Notification
// -----------------------------------------------------------------------------

    // FUNCTION | Create a Model From a Record's Callouts Array
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Create(rawList, options) {
        const opts  = options || {};
        const items = (Array.isArray(rawList) ? rawList : [])
            .map((c, i) => ({ c : Na__DlAnnoModel__Normalise(c), i : i }))
            .sort((a, b) => (a.c.Callout__Number || 1e9) - (b.c.Callout__Number || 1e9) || a.i - b.i)
            .map((x) => x.c);

        const model = {
            items         : items,
            undoStack     : [],
            redoStack     : [],
            historyMax    : opts.historyMax || Na__DlAnnoModel__HISTORY_MAX,
            nextIdNum     : 1,
            revision      : 0,
            savedRevision : 0,
            preview       : null,                                               // <-- { snapshot, label } while a drag is live
            listeners     : new Set()
        };

        // Fill any missing or repeated id, then number 1..n
        const seen = new Set();
        items.forEach((c) => { model.nextIdNum = Math.max(model.nextIdNum, Na__DlAnnoModel__IdNumber(c.Callout__Id) + 1); });
        items.forEach((c) => {
            if (!c.Callout__Id || seen.has(c.Callout__Id)) c.Callout__Id = 'CAL-' + (model.nextIdNum++);
            seen.add(c.Callout__Id);
        });
        Na__DlAnnoModel__Renumber(model);
        return model;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Number Every Callout 1..n in List Order
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Renumber(model) {
        model.items.forEach((c, i) => { c.Callout__Number = i + 1; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push an Undo Step Holding the Items Before a Change
    // ------------------------------------------------------------
    function Na__DlAnnoModel__PushHistory(model, snapshot, label) {
        model.undoStack.push({ items : snapshot, label : label || 'Edit' });
        if (model.undoStack.length > model.historyMax) model.undoStack.shift();
        model.redoStack.length = 0;
        model.revision += 1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell Every Listener What Changed
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Emit(model, kind, id) {
        model.listeners.forEach((fn) => {
            try { fn({ kind : kind, id : id || null, revision : model.revision }); } catch (err) { /* a listener's own fault */ }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Subscribe to Changes (Returns the Unsubscribe Function)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Subscribe(model, fn) {
        model.listeners.add(fn);
        return () => model.listeners.delete(fn);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reads
// -----------------------------------------------------------------------------

    function Na__DlAnnoModel__List(model) {
        return Na__DlAnnoModel__Copy(model.items);
    }

    function Na__DlAnnoModel__Get(model, id) {
        const c = model.items.find((x) => x.Callout__Id === id);
        return c ? Na__DlAnnoModel__Copy(c) : null;
    }

    function Na__DlAnnoModel__FindByNumber(model, num) {
        const c = model.items[Number(num) - 1];
        return c ? c.Callout__Id : null;
    }

    function Na__DlAnnoModel__Count(model) {
        return model.items.length;
    }

    function Na__DlAnnoModel__CanUndo(model) {
        return model.undoStack.length > 0 && !model.preview;
    }

    function Na__DlAnnoModel__CanRedo(model) {
        return model.redoStack.length > 0 && !model.preview;
    }

    function Na__DlAnnoModel__IsDirty(model) {
        return model.revision !== model.savedRevision;
    }

    function Na__DlAnnoModel__MarkSaved(model, revision) {
        model.savedRevision = Number.isFinite(revision) ? revision : model.revision;
        Na__DlAnnoModel__Emit(model, 'saved', null);
    }

    // FUNCTION | The Callouts Array as It Is Stored (Canonical Keys First)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__ToRecord(model) {
        return model.items.map((c) => {
            const out = {};
            Na__DlAnnoModel__KEYS.forEach((k) => { out[k] = Na__DlAnnoModel__Copy(c[k]); });
            Object.keys(c).forEach((k) => { if (!(k in out)) out[k] = Na__DlAnnoModel__Copy(c[k]); });
            return out;
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Committed Changes (Each One Undo Step)
// -----------------------------------------------------------------------------

    // FUNCTION | Add a Callout (Returns Its New Id)
    // ------------------------------------------------------------
    // spec: { title, body, anchorSuMm, offsetSuMm, targetNodeUid, clientVisible, number }
    function Na__DlAnnoModel__Add(model, spec) {
        const s      = spec || {};
        const anchor = Na__DlAnnoModel__ReadTuple(s.anchorSuMm);
        if (!anchor) throw new Error('An annotation needs an anchor of three numbers in mm.');
        Na__DlAnnoModel__CancelPreview(model);

        const snapshot = Na__DlAnnoModel__Copy(model.items);
        const rec = Na__DlAnnoModel__Normalise({
            Callout__Id            : 'CAL-' + (model.nextIdNum++),
            Callout__Title         : s.title,
            Callout__Body          : s.body,
            Callout__AnchorSuMm    : anchor,
            Callout__OffsetSuMm    : Na__DlAnnoModel__ReadTuple(s.offsetSuMm) || Na__DlAnnoModel__DEFAULT_OFFSET.slice(),
            Callout__TargetNodeUid : s.targetNodeUid || null,
            Callout__ClientVisible : s.clientVisible !== false
        });

        const n   = Number(s.number);
        const pos = (Number.isFinite(n) && n >= 1 && n <= model.items.length) ? (Math.round(n) - 1) : model.items.length;
        model.items.splice(pos, 0, rec);
        Na__DlAnnoModel__Renumber(model);
        Na__DlAnnoModel__PushHistory(model, snapshot, 'Add annotation ' + rec.Callout__Number);
        Na__DlAnnoModel__Emit(model, 'add', rec.Callout__Id);
        return rec.Callout__Id;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply a Patch to One Item In Place (Returns true When Anything Changed)
    // ------------------------------------------------------------
    // patch: { title, body, anchorSuMm, offsetSuMm, targetNodeUid, clientVisible }
    function Na__DlAnnoModel__ApplyPatch(item, patch) {
        const before = JSON.stringify(item);
        const p = patch || {};
        if ('title' in p) {
            item.Callout__Title = Na__DlAnnoModel__CleanText(p.title, Na__DlAnnoModel__TITLE_MAX, true) || item.Callout__Title;
        }
        if ('body' in p) item.Callout__Body = Na__DlAnnoModel__CleanText(p.body, Na__DlAnnoModel__BODY_MAX, false);
        if ('anchorSuMm' in p) {
            const a = Na__DlAnnoModel__ReadTuple(p.anchorSuMm);
            if (!a) throw new Error('The anchor must be three numbers in mm.');
            item.Callout__AnchorSuMm = a;
        }
        if ('offsetSuMm' in p) {
            const o = Na__DlAnnoModel__ReadTuple(p.offsetSuMm);
            if (!o) throw new Error('The offset must be three numbers in mm.');
            item.Callout__OffsetSuMm = o;
        }
        if ('targetNodeUid' in p) item.Callout__TargetNodeUid = p.targetNodeUid ? String(p.targetNodeUid) : null;
        if ('clientVisible' in p) item.Callout__ClientVisible = Boolean(p.clientVisible);
        return JSON.stringify(item) !== before;
    }
    // ------------------------------------------------------------


    // FUNCTION | Update One Callout (One Undo Step; No Step When Nothing Changed)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Update(model, id, patch, label) {
        Na__DlAnnoModel__CancelPreview(model);
        const item = model.items.find((x) => x.Callout__Id === id);
        if (!item) throw new Error('No annotation ' + id + '.');
        const snapshot = Na__DlAnnoModel__Copy(model.items);
        if (!Na__DlAnnoModel__ApplyPatch(item, patch)) return false;
        Na__DlAnnoModel__PushHistory(model, snapshot, label || ('Edit annotation ' + item.Callout__Number));
        Na__DlAnnoModel__Emit(model, 'update', id);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Move One Callout to a New Number (Everything Renumbers)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__MoveTo(model, id, newNumber) {
        Na__DlAnnoModel__CancelPreview(model);
        const from = model.items.findIndex((x) => x.Callout__Id === id);
        if (from < 0) throw new Error('No annotation ' + id + '.');
        const to = Math.max(0, Math.min(model.items.length - 1, Math.round(Number(newNumber) || 1) - 1));
        if (to === from) return false;
        const snapshot = Na__DlAnnoModel__Copy(model.items);
        const [item] = model.items.splice(from, 1);
        model.items.splice(to, 0, item);
        Na__DlAnnoModel__Renumber(model);
        Na__DlAnnoModel__PushHistory(model, snapshot, 'Renumber annotation to ' + (to + 1));
        Na__DlAnnoModel__Emit(model, 'reorder', id);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Remove One Callout (Everything Renumbers)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Remove(model, id) {
        Na__DlAnnoModel__CancelPreview(model);
        const at = model.items.findIndex((x) => x.Callout__Id === id);
        if (at < 0) return false;
        const snapshot = Na__DlAnnoModel__Copy(model.items);
        const num = model.items[at].Callout__Number;
        model.items.splice(at, 1);
        Na__DlAnnoModel__Renumber(model);
        Na__DlAnnoModel__PushHistory(model, snapshot, 'Delete annotation ' + num);
        Na__DlAnnoModel__Emit(model, 'remove', id);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Undo the Last Committed Change (Returns Its Label, or null)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Undo(model) {
        Na__DlAnnoModel__CancelPreview(model);
        const step = model.undoStack.pop();
        if (!step) return null;
        model.redoStack.push({ items : Na__DlAnnoModel__Copy(model.items), label : step.label });
        model.items = step.items;
        model.revision += 1;
        Na__DlAnnoModel__Emit(model, 'undo', null);
        return step.label;
    }
    // ------------------------------------------------------------


    // FUNCTION | Redo the Last Undone Change (Returns Its Label, or null)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Redo(model) {
        Na__DlAnnoModel__CancelPreview(model);
        const step = model.redoStack.pop();
        if (!step) return null;
        model.undoStack.push({ items : Na__DlAnnoModel__Copy(model.items), label : step.label });
        model.items = step.items;
        model.revision += 1;
        Na__DlAnnoModel__Emit(model, 'redo', null);
        return step.label;
    }
    // ------------------------------------------------------------


    // FUNCTION | Replace the Whole List as One Undo Step (a Recovered Draft)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__ReplaceAll(model, rawList, label) {
        Na__DlAnnoModel__CancelPreview(model);
        const fresh = Na__DlAnnoModel__Create(rawList);
        if (JSON.stringify(fresh.items) === JSON.stringify(model.items)) return false;
        const snapshot = Na__DlAnnoModel__Copy(model.items);
        model.items     = fresh.items;
        model.nextIdNum = Math.max(model.nextIdNum, fresh.nextIdNum);
        Na__DlAnnoModel__PushHistory(model, snapshot, label || 'Restore annotations');
        Na__DlAnnoModel__Emit(model, 'replace', null);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Fold a Patch Into the Last Step (the Words Typed Into a New Annotation)
    // ------------------------------------------------------------
    // An add followed by its first title is one undo step, not two.
    function Na__DlAnnoModel__AmendLast(model, id, patch) {
        Na__DlAnnoModel__CancelPreview(model);
        const item = model.items.find((x) => x.Callout__Id === id);
        if (!item) throw new Error('No annotation ' + id + '.');
        if (!model.undoStack.length) return Na__DlAnnoModel__Update(model, id, patch);
        if (!Na__DlAnnoModel__ApplyPatch(item, patch)) return false;
        model.redoStack.length = 0;
        model.revision += 1;
        Na__DlAnnoModel__Emit(model, 'update', id);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Throw Away the Last Step With No Redo (a Cancelled Add)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__DiscardLast(model) {
        Na__DlAnnoModel__CancelPreview(model);
        const step = model.undoStack.pop();
        if (!step) return false;
        model.items = step.items;
        model.revision += 1;
        Na__DlAnnoModel__Emit(model, 'discard', null);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Label of the Step Undo or Redo Would Take
    // ------------------------------------------------------------
    function Na__DlAnnoModel__UndoLabel(model) {
        const s = model.undoStack[model.undoStack.length - 1];
        return s ? s.label : '';
    }

    function Na__DlAnnoModel__RedoLabel(model) {
        const s = model.redoStack[model.redoStack.length - 1];
        return s ? s.label : '';
    }
    // ------------------------------------------------------------


    // FUNCTION | Replace Everything (After a Fresh Load; Clears History)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__Reset(model, rawList) {
        const fresh = Na__DlAnnoModel__Create(rawList, { historyMax : model.historyMax });
        model.items         = fresh.items;
        model.nextIdNum     = Math.max(model.nextIdNum, fresh.nextIdNum);
        model.undoStack     = [];
        model.redoStack     = [];
        model.preview       = null;
        model.revision     += 1;
        model.savedRevision = model.revision;
        Na__DlAnnoModel__Emit(model, 'reset', null);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Live Previews (Drags): Begin, Preview, End or Cancel
// -----------------------------------------------------------------------------

    function Na__DlAnnoModel__BeginPreview(model, label) {
        Na__DlAnnoModel__CancelPreview(model);
        model.preview = { snapshot : Na__DlAnnoModel__Copy(model.items), label : label || 'Move annotation' };
    }

    function Na__DlAnnoModel__Preview(model, id, patch) {
        if (!model.preview) Na__DlAnnoModel__BeginPreview(model);
        const item = model.items.find((x) => x.Callout__Id === id);
        if (!item) return false;
        const changed = Na__DlAnnoModel__ApplyPatch(item, patch);
        if (changed) Na__DlAnnoModel__Emit(model, 'preview', id);
        return changed;
    }

    // FUNCTION | End a Preview: Commit as One Undo Step (true) or Put It Back (false)
    // ------------------------------------------------------------
    function Na__DlAnnoModel__EndPreview(model, commit, label) {
        const pv = model.preview;
        if (!pv) return false;
        model.preview = null;
        const changed = JSON.stringify(pv.snapshot) !== JSON.stringify(model.items);
        if (!commit || !changed) {
            model.items = pv.snapshot;
            if (changed) Na__DlAnnoModel__Emit(model, 'cancel', null);
            return false;
        }
        Na__DlAnnoModel__PushHistory(model, pv.snapshot, label || pv.label);
        Na__DlAnnoModel__Emit(model, 'update', null);
        return true;
    }
    // ------------------------------------------------------------

    function Na__DlAnnoModel__CancelPreview(model) {
        if (model.preview) Na__DlAnnoModel__EndPreview(model, false);
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Screen Maths (Pure, Pixel Space)
// -----------------------------------------------------------------------------

    // FUNCTION | Where a Leader From the Anchor Meets the Bubble's Border
    // ------------------------------------------------------------
    // rect: { x, y, w, h, r } with x,y the top-left corner; r the corner radius.
    // Returns the border point on the line from the rect centre towards the
    // anchor, or null when the anchor sits inside the bubble (no leader).
    function Na__DlAnnoModel__LeaderEnd(anchor, rect) {
        const cx = rect.x + rect.w * 0.5;
        const cy = rect.y + rect.h * 0.5;
        const dx = anchor.x - cx;
        const dy = anchor.y - cy;
        const hw = rect.w * 0.5;
        const hh = rect.h * 0.5;
        if (Math.abs(dx) <= hw && Math.abs(dy) <= hh) return null;

        // Hit on the plain rectangle first
        const tx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
        const ty = dy !== 0 ? hh / Math.abs(dy) : Infinity;
        let t = Math.min(tx, ty);
        let px = dx * t;
        let py = dy * t;

        // Inside a rounded corner: march onto the corner's circle instead
        const r = Math.max(0, Math.min(rect.r || 0, hw, hh));
        if (r > 0 && Math.abs(px) > hw - r && Math.abs(py) > hh - r) {
            const ccx = Math.sign(px) * (hw - r);
            const ccy = Math.sign(py) * (hh - r);
            // Solve |t*d - c| = r for the larger root
            const a  = dx * dx + dy * dy;
            const b  = -2 * (dx * ccx + dy * ccy);
            const c  = ccx * ccx + ccy * ccy - r * r;
            const disc = b * b - 4 * a * c;
            if (disc >= 0) {
                t  = (-b + Math.sqrt(disc)) / (2 * a);
                px = dx * t;
                py = dy * t;
            }
        }
        return { x : cx + px, y : cy + py };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Good First Screen Spot for a New Bubble
    // ------------------------------------------------------------
    // Up and outward on a 40 degree diagonal: to the side of the anchor away
    // from the detail's screen centre, always above it (a bubble never starts
    // in the bottom band, where the view carousel sits), by distPx, inside the
    // canvas with a margin.
    function Na__DlAnnoModel__DefaultBubbleScreen(anchor, centre, width, height, distPx, margin) {
        const d  = distPx || 120;
        const mg = margin || 60;
        const side = (anchor.x - centre.x) < -4 ? -1 : 1;
        const dx = side * 0.766;
        const dy = -0.643;
        return {
            x : Math.max(mg, Math.min(width - mg, anchor.x + dx * d)),
            y : Math.max(mg * 0.5, Math.min(height - mg * 0.5, anchor.y + dy * d))
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Candidate Screen Spots for a New Bubble, Best First
    // ------------------------------------------------------------
    // Around the anchor at each distance: up and outward (away from the
    // detail's centre), straight up, up and inward, outward, inward, down and
    // outward, down and inward. The editor takes the first one that fits the
    // free stage clear of the panels; DefaultBubbleScreen is the fallback.
    function Na__DlAnnoModel__BubbleCandidates(anchor, centre, distances) {
        const s  = (anchor.x - centre.x) < -4 ? -1 : 1;
        const cs = Math.cos(40 * Math.PI / 180);
        const sn = Math.sin(40 * Math.PI / 180);
        const dirs = [
            [s * cs, -sn], [0, -1], [-s * cs, -sn],
            [s, 0], [-s, 0],
            [s * cs, sn], [-s * cs, sn]
        ];
        const out = [];
        (distances && distances.length ? distances : [130, 200]).forEach((d) => {
            dirs.forEach(([dx, dy]) => out.push({ x : anchor.x + dx * d, y : anchor.y + dy * d }));
        });
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlAnnoModel__KEYS,
        Na__DlAnnoModel__DEFAULT_OFFSET,
        Na__DlAnnoModel__TITLE_MAX,
        Na__DlAnnoModel__BODY_MAX,
        Na__DlAnnoModel__RoundMm,
        Na__DlAnnoModel__Normalise,
        Na__DlAnnoModel__Validate,
        Na__DlAnnoModel__Create,
        Na__DlAnnoModel__Subscribe,
        Na__DlAnnoModel__List,
        Na__DlAnnoModel__Get,
        Na__DlAnnoModel__FindByNumber,
        Na__DlAnnoModel__Count,
        Na__DlAnnoModel__CanUndo,
        Na__DlAnnoModel__CanRedo,
        Na__DlAnnoModel__IsDirty,
        Na__DlAnnoModel__MarkSaved,
        Na__DlAnnoModel__ToRecord,
        Na__DlAnnoModel__Add,
        Na__DlAnnoModel__Update,
        Na__DlAnnoModel__MoveTo,
        Na__DlAnnoModel__Remove,
        Na__DlAnnoModel__Undo,
        Na__DlAnnoModel__Redo,
        Na__DlAnnoModel__ReplaceAll,
        Na__DlAnnoModel__AmendLast,
        Na__DlAnnoModel__DiscardLast,
        Na__DlAnnoModel__UndoLabel,
        Na__DlAnnoModel__RedoLabel,
        Na__DlAnnoModel__Reset,
        Na__DlAnnoModel__BeginPreview,
        Na__DlAnnoModel__Preview,
        Na__DlAnnoModel__EndPreview,
        Na__DlAnnoModel__CancelPreview,
        Na__DlAnnoModel__LeaderEnd,
        Na__DlAnnoModel__DefaultBubbleScreen,
        Na__DlAnnoModel__BubbleCandidates
    };

// endregion -------------------------------------------------------------------
