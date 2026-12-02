// =============================================================================
// VALEVISION DETAIL LIBRARY - NODE UNIT TESTS - ANNOTATION MODEL
// =============================================================================
//
// FILE       : Na__DetailLibrary__AnnotationModel__Test__.mjs
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove the interactive annotation model's rules without a
//              browser: numbering, ids, validation, previews, undo and redo,
//              the stored record shape and the leader and placement maths
// RUN        : node --test 81__Testing__NodeUnitTests/
// CREATED    : 02-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - 0.0.1
// - First version: 29 tests over Na__DetailLibrary__AnnotationModel__.js 0.0.1.
//
// =============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../02__Src__AppModules/42__Feature__InteractiveAnnotations/Na__DetailLibrary__AnnotationModel__.js';


// -----------------------------------------------------------------------------
// REGION | Fixtures
// -----------------------------------------------------------------------------

    const A1 = [120.04, -5.0, 880.26];
    const A2 = [600.0, 12.5, 400.0];
    const A3 = [1000.0, 0.0, 50.0];

    function Fresh() {
        const m = M.Na__DlAnnoModel__Create([]);
        M.Na__DlAnnoModel__Add(m, { title : 'Head rail', anchorSuMm : A1, targetNodeUid : 'NODE-A' });
        M.Na__DlAnnoModel__Add(m, { title : 'Glazing bead', body : 'Ovolo 10 x 12', anchorSuMm : A2 });
        M.Na__DlAnnoModel__Add(m, { title : 'Cill', anchorSuMm : A3, clientVisible : false });
        return m;
    }

    function Titles(m) {
        return M.Na__DlAnnoModel__List(m).map((c) => c.Callout__Number + ':' + c.Callout__Title);
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Create, Normalise and Validate
// -----------------------------------------------------------------------------

    test('an empty record makes an empty model', () => {
        const m = M.Na__DlAnnoModel__Create([]);
        assert.equal(M.Na__DlAnnoModel__Count(m), 0);
        assert.deepEqual(M.Na__DlAnnoModel__ToRecord(m), []);
        assert.equal(M.Na__DlAnnoModel__CanUndo(m), false);
        assert.equal(M.Na__DlAnnoModel__IsDirty(m), false);
    });

    test('loading sorts by number, renumbers 1..n and fills missing or repeated ids', () => {
        const m = M.Na__DlAnnoModel__Create([
            { Callout__Id : 'CAL-7', Callout__Number : 9, Callout__Title : 'Third', Callout__AnchorSuMm : A1 },
            { Callout__Id : 'CAL-2', Callout__Number : 1, Callout__Title : 'First', Callout__AnchorSuMm : A2 },
            { Callout__Id : 'CAL-2', Callout__Number : 4, Callout__Title : 'Second', Callout__AnchorSuMm : A3 }
        ]);
        assert.deepEqual(Titles(m), ['1:First', '2:Second', '3:Third']);
        const ids = M.Na__DlAnnoModel__List(m).map((c) => c.Callout__Id);
        assert.equal(new Set(ids).size, 3);
        assert.equal(ids[1], 'CAL-8');                                          // <-- The repeat gets one above the highest seen
    });

    test('normalise rounds to 0.1 mm, trims words and keeps extra keys after the known ones', () => {
        const c = M.Na__DlAnnoModel__Normalise({
            Callout__Id : 'CAL-1', Callout__Title : '  Bead\nline  ', Callout__Body : ' body ',
            Callout__AnchorSuMm : [1.04, 2.06, -0.04], Callout__OffsetSuMm : [0, 0, 120],
            Callout__ClientVisible : true, Callout__Extra : { a : 1 }
        });
        assert.equal(c.Callout__Title, 'Bead line');
        assert.equal(c.Callout__Body, 'body');
        assert.deepEqual(c.Callout__AnchorSuMm, [1, 2.1, 0]);
        assert.deepEqual(Object.keys(c).slice(-1), ['Callout__Extra']);
        assert.deepEqual(Object.keys(c).slice(0, 8), M.Na__DlAnnoModel__KEYS);
    });

    test('a missing title becomes Detail Note and a missing offset the default', () => {
        const c = M.Na__DlAnnoModel__Normalise({ Callout__AnchorSuMm : A1 });
        assert.equal(c.Callout__Title, 'Detail Note');
        assert.deepEqual(c.Callout__OffsetSuMm, M.Na__DlAnnoModel__DEFAULT_OFFSET);
        assert.equal(c.Callout__ClientVisible, true);
    });

    test('validate passes a clean list and names every problem in a dirty one', () => {
        const m = Fresh();
        assert.deepEqual(M.Na__DlAnnoModel__Validate(M.Na__DlAnnoModel__ToRecord(m), ['NODE-A']), []);
        const bad = M.Na__DlAnnoModel__ToRecord(m);
        bad[1].Callout__Number = 5;
        bad[2].Callout__Id = bad[0].Callout__Id;
        bad[0].Callout__AnchorSuMm = [1, 2];
        bad[0].Callout__TargetNodeUid = 'NODE-GONE';
        const p = M.Na__DlAnnoModel__Validate(bad, ['NODE-A']);
        assert.equal(p.length, 4, p.join(' | '));
    });

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Add, Update, Reorder, Remove
// -----------------------------------------------------------------------------

    test('add appends with the next id and number, or inserts at a number', () => {
        const m = Fresh();
        assert.deepEqual(Titles(m), ['1:Head rail', '2:Glazing bead', '3:Cill']);
        const id = M.Na__DlAnnoModel__Add(m, { title : 'Hinge', anchorSuMm : A1, number : 2 });
        assert.equal(id, 'CAL-4');
        assert.deepEqual(Titles(m), ['1:Head rail', '2:Hinge', '3:Glazing bead', '4:Cill']);
    });

    test('add refuses an anchor that is not three numbers', () => {
        const m = M.Na__DlAnnoModel__Create([]);
        assert.throws(() => M.Na__DlAnnoModel__Add(m, { title : 'X', anchorSuMm : [1, 'a', 3] }));
        assert.throws(() => M.Na__DlAnnoModel__Add(m, { title : 'X' }));
        assert.equal(M.Na__DlAnnoModel__Count(m), 0);
    });

    test('update changes words, visibility, offset and target as one undo step', () => {
        const m = Fresh();
        const id = M.Na__DlAnnoModel__FindByNumber(m, 2);
        const before = m.undoStack.length;
        assert.equal(M.Na__DlAnnoModel__Update(m, id, { title : 'Ovolo bead', clientVisible : false, offsetSuMm : [10, 20, 30], targetNodeUid : 'NODE-B' }), true);
        const c = M.Na__DlAnnoModel__Get(m, id);
        assert.equal(c.Callout__Title, 'Ovolo bead');
        assert.equal(c.Callout__ClientVisible, false);
        assert.deepEqual(c.Callout__OffsetSuMm, [10, 20, 30]);
        assert.equal(c.Callout__TargetNodeUid, 'NODE-B');
        assert.equal(m.undoStack.length, before + 1);
    });

    test('an update that changes nothing adds no undo step', () => {
        const m = Fresh();
        const id = M.Na__DlAnnoModel__FindByNumber(m, 1);
        const before = m.undoStack.length;
        assert.equal(M.Na__DlAnnoModel__Update(m, id, { title : 'Head rail' }), false);
        assert.equal(M.Na__DlAnnoModel__Update(m, id, { title : '   ' }), false);   // <-- Empty words never wipe a title
        assert.equal(m.undoStack.length, before);
    });

    test('move to a number reorders and renumbers cleanly', () => {
        const m = Fresh();
        const id = M.Na__DlAnnoModel__FindByNumber(m, 3);
        assert.equal(M.Na__DlAnnoModel__MoveTo(m, id, 1), true);
        assert.deepEqual(Titles(m), ['1:Cill', '2:Head rail', '3:Glazing bead']);
        assert.equal(M.Na__DlAnnoModel__MoveTo(m, id, 1), false);
        M.Na__DlAnnoModel__MoveTo(m, id, 99);
        assert.deepEqual(Titles(m), ['1:Head rail', '2:Glazing bead', '3:Cill']);
    });

    test('remove renumbers the rest and never reuses an id', () => {
        const m = Fresh();
        M.Na__DlAnnoModel__Remove(m, M.Na__DlAnnoModel__FindByNumber(m, 1));
        assert.deepEqual(Titles(m), ['1:Glazing bead', '2:Cill']);
        const id = M.Na__DlAnnoModel__Add(m, { title : 'New', anchorSuMm : A1 });
        assert.equal(id, 'CAL-4');
        assert.equal(M.Na__DlAnnoModel__Remove(m, 'CAL-404'), false);
    });

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Undo, Redo and Previews
// -----------------------------------------------------------------------------

    test('undo and redo walk every kind of change', () => {
        const m = Fresh();
        const id2 = M.Na__DlAnnoModel__FindByNumber(m, 2);
        M.Na__DlAnnoModel__Update(m, id2, { title : 'Changed' });
        M.Na__DlAnnoModel__Remove(m, M.Na__DlAnnoModel__FindByNumber(m, 1));
        assert.deepEqual(Titles(m), ['1:Changed', '2:Cill']);
        assert.equal(M.Na__DlAnnoModel__Undo(m), 'Delete annotation 1');
        assert.deepEqual(Titles(m), ['1:Head rail', '2:Changed', '3:Cill']);
        M.Na__DlAnnoModel__Undo(m);
        assert.deepEqual(Titles(m), ['1:Head rail', '2:Glazing bead', '3:Cill']);
        M.Na__DlAnnoModel__Redo(m);
        M.Na__DlAnnoModel__Redo(m);
        assert.deepEqual(Titles(m), ['1:Changed', '2:Cill']);
        assert.equal(M.Na__DlAnnoModel__Redo(m), null);
    });

    test('a new change after undo clears redo', () => {
        const m = Fresh();
        M.Na__DlAnnoModel__Undo(m);
        assert.equal(M.Na__DlAnnoModel__CanRedo(m), true);
        M.Na__DlAnnoModel__Add(m, { title : 'Other', anchorSuMm : A2 });
        assert.equal(M.Na__DlAnnoModel__CanRedo(m), false);
    });

    test('undo all the way back to empty, then redo all the way forward', () => {
        const m = Fresh();
        while (M.Na__DlAnnoModel__CanUndo(m)) M.Na__DlAnnoModel__Undo(m);
        assert.equal(M.Na__DlAnnoModel__Count(m), 0);
        while (M.Na__DlAnnoModel__CanRedo(m)) M.Na__DlAnnoModel__Redo(m);
        assert.deepEqual(Titles(m), ['1:Head rail', '2:Glazing bead', '3:Cill']);
    });

    test('a drag preview moves live with no history and commits as one step', () => {
        const m = Fresh();
        const id = M.Na__DlAnnoModel__FindByNumber(m, 1);
        const before = m.undoStack.length;
        M.Na__DlAnnoModel__BeginPreview(m, 'Move bubble 1');
        for (let i = 1; i <= 20; i++) M.Na__DlAnnoModel__Preview(m, id, { offsetSuMm : [i, 0, 100] });
        assert.equal(m.undoStack.length, before);
        assert.equal(M.Na__DlAnnoModel__CanUndo(m), false);                     // <-- No undo while a drag is live
        assert.equal(M.Na__DlAnnoModel__EndPreview(m, true), true);
        assert.equal(m.undoStack.length, before + 1);
        assert.deepEqual(M.Na__DlAnnoModel__Get(m, id).Callout__OffsetSuMm, [20, 0, 100]);
        assert.equal(M.Na__DlAnnoModel__Undo(m), 'Move bubble 1');
        assert.deepEqual(M.Na__DlAnnoModel__Get(m, id).Callout__OffsetSuMm, M.Na__DlAnnoModel__DEFAULT_OFFSET);
    });

    test('a cancelled preview puts everything back and adds no step', () => {
        const m = Fresh();
        const id = M.Na__DlAnnoModel__FindByNumber(m, 2);
        const before = JSON.stringify(M.Na__DlAnnoModel__List(m));
        M.Na__DlAnnoModel__BeginPreview(m);
        M.Na__DlAnnoModel__Preview(m, id, { anchorSuMm : [9, 9, 9], targetNodeUid : 'NODE-Z' });
        M.Na__DlAnnoModel__EndPreview(m, false);
        assert.equal(JSON.stringify(M.Na__DlAnnoModel__List(m)), before);
    });

    test('a preview that ends where it began adds no step', () => {
        const m = Fresh();
        const id = M.Na__DlAnnoModel__FindByNumber(m, 2);
        const before = m.undoStack.length;
        const start = M.Na__DlAnnoModel__Get(m, id).Callout__OffsetSuMm;
        M.Na__DlAnnoModel__BeginPreview(m);
        M.Na__DlAnnoModel__Preview(m, id, { offsetSuMm : [1, 2, 3] });
        M.Na__DlAnnoModel__Preview(m, id, { offsetSuMm : start });
        assert.equal(M.Na__DlAnnoModel__EndPreview(m, true), false);
        assert.equal(m.undoStack.length, before);
    });

    test('an add and its first typed title are one undo step', () => {
        const m = Fresh();
        const id = M.Na__DlAnnoModel__Add(m, { title : 'Casement Stile', anchorSuMm : A1 });
        const steps = m.undoStack.length;
        assert.equal(M.Na__DlAnnoModel__AmendLast(m, id, { title : 'Pocketed stile' }), true);
        assert.equal(m.undoStack.length, steps);
        assert.equal(M.Na__DlAnnoModel__Get(m, id).Callout__Title, 'Pocketed stile');
        assert.equal(M.Na__DlAnnoModel__UndoLabel(m), 'Add annotation 4');
        M.Na__DlAnnoModel__Undo(m);
        assert.equal(M.Na__DlAnnoModel__Get(m, id), null);
        M.Na__DlAnnoModel__Redo(m);
        assert.equal(M.Na__DlAnnoModel__Get(m, id).Callout__Title, 'Pocketed stile');
    });

    test('a cancelled add is discarded with no redo left behind', () => {
        const m = Fresh();
        M.Na__DlAnnoModel__Add(m, { title : 'Oops', anchorSuMm : A1 });
        assert.equal(M.Na__DlAnnoModel__DiscardLast(m), true);
        assert.deepEqual(Titles(m), ['1:Head rail', '2:Glazing bead', '3:Cill']);
        assert.equal(M.Na__DlAnnoModel__CanRedo(m), false);
        assert.equal(M.Na__DlAnnoModel__RedoLabel(m), '');
    });

    test('a recovered draft replaces the list as one undo step', () => {
        const m = Fresh();
        M.Na__DlAnnoModel__MarkSaved(m);
        const draft = M.Na__DlAnnoModel__ToRecord(m);
        draft[0].Callout__Title = 'From the draft';
        draft.pop();
        assert.equal(M.Na__DlAnnoModel__ReplaceAll(m, draft, 'Restore draft'), true);
        assert.deepEqual(Titles(m), ['1:From the draft', '2:Glazing bead']);
        assert.equal(M.Na__DlAnnoModel__IsDirty(m), true);
        assert.equal(M.Na__DlAnnoModel__ReplaceAll(m, draft), false);          // <-- Same again: no step
        M.Na__DlAnnoModel__Undo(m);
        assert.deepEqual(Titles(m), ['1:Head rail', '2:Glazing bead', '3:Cill']);
    });

    test('revision and saved revision drive the dirty flag', () => {
        const m = Fresh();
        assert.equal(M.Na__DlAnnoModel__IsDirty(m), true);
        M.Na__DlAnnoModel__MarkSaved(m);
        assert.equal(M.Na__DlAnnoModel__IsDirty(m), false);
        M.Na__DlAnnoModel__Undo(m);
        assert.equal(M.Na__DlAnnoModel__IsDirty(m), true);
    });

    test('listeners hear add, update, remove, undo and preview', () => {
        const m = M.Na__DlAnnoModel__Create([]);
        const heard = [];
        const off = M.Na__DlAnnoModel__Subscribe(m, (e) => heard.push(e.kind));
        const id = M.Na__DlAnnoModel__Add(m, { title : 'A', anchorSuMm : A1 });
        M.Na__DlAnnoModel__Preview(m, id, { offsetSuMm : [1, 1, 1] });
        M.Na__DlAnnoModel__EndPreview(m, true);
        M.Na__DlAnnoModel__Remove(m, id);
        M.Na__DlAnnoModel__Undo(m);
        off();
        M.Na__DlAnnoModel__Redo(m);
        assert.deepEqual(heard, ['add', 'preview', 'update', 'remove', 'undo']);
    });

    test('history is capped', () => {
        const m = M.Na__DlAnnoModel__Create([], { historyMax : 5 });
        for (let i = 0; i < 12; i++) M.Na__DlAnnoModel__Add(m, { title : 'N' + i, anchorSuMm : A1 });
        assert.equal(m.undoStack.length, 5);
    });

    test('reset loads fresh data, clears history and is not dirty', () => {
        const m = Fresh();
        M.Na__DlAnnoModel__Reset(m, [{ Callout__Id : 'CAL-2', Callout__Title : 'Only', Callout__AnchorSuMm : A1 }]);
        assert.deepEqual(Titles(m), ['1:Only']);
        assert.equal(M.Na__DlAnnoModel__CanUndo(m), false);
        assert.equal(M.Na__DlAnnoModel__IsDirty(m), false);
        assert.equal(M.Na__DlAnnoModel__Add(m, { title : 'Next', anchorSuMm : A1 }), 'CAL-4');   // <-- Ids still never reused
    });

    test('the stored record has the eight keys in order and round-trips through Create', () => {
        const m = Fresh();
        const rec = M.Na__DlAnnoModel__ToRecord(m);
        rec.forEach((c) => assert.deepEqual(Object.keys(c), M.Na__DlAnnoModel__KEYS));
        const again = M.Na__DlAnnoModel__ToRecord(M.Na__DlAnnoModel__Create(rec));
        assert.deepEqual(again, rec);
        assert.deepEqual(rec.map((c) => c.Callout__ClientVisible), [true, true, false]);
    });

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Screen Maths
// -----------------------------------------------------------------------------

    test('the leader stops on the bubble border, never inside it', () => {
        const rect = { x : 100, y : 100, w : 120, h : 30, r : 15 };
        const left = M.Na__DlAnnoModel__LeaderEnd({ x : 0, y : 115 }, rect);
        assert.deepEqual(left, { x : 100, y : 115 });
        const below = M.Na__DlAnnoModel__LeaderEnd({ x : 160, y : 400 }, rect);
        assert.deepEqual(below, { x : 160, y : 130 });
        assert.equal(M.Na__DlAnnoModel__LeaderEnd({ x : 150, y : 110 }, rect), null);
    });

    test('a diagonal leader meets the rounded corner on its arc', () => {
        const rect = { x : 0, y : 0, w : 40, h : 40, r : 20 };                 // <-- A circle of radius 20 at (20, 20)
        const p = M.Na__DlAnnoModel__LeaderEnd({ x : 120, y : 120 }, rect);
        const dist = Math.hypot(p.x - 20, p.y - 20);
        assert.ok(Math.abs(dist - 20) < 1e-6, 'on the arc: ' + dist);
    });

    test('a new bubble goes away from the centre, upward, inside the canvas', () => {
        const p = M.Na__DlAnnoModel__DefaultBubbleScreen({ x : 700, y : 400 }, { x : 500, y : 400 }, 1000, 800, 120);
        assert.ok(p.x > 700 && p.y < 400, JSON.stringify(p));
        const edge = M.Na__DlAnnoModel__DefaultBubbleScreen({ x : 990, y : 10 }, { x : 500, y : 400 }, 1000, 800, 120, 60);
        assert.ok(edge.x <= 940 && edge.y >= 30, JSON.stringify(edge));
        const centred = M.Na__DlAnnoModel__DefaultBubbleScreen({ x : 500, y : 400 }, { x : 500, y : 400 }, 1000, 800, 100);
        assert.ok(centred.x > 500 && centred.y < 400, JSON.stringify(centred));
        const lowLeft = M.Na__DlAnnoModel__DefaultBubbleScreen({ x : 300, y : 700 }, { x : 500, y : 400 }, 1000, 800, 120);
        assert.ok(lowLeft.x < 300 && lowLeft.y < 700, 'below centre still goes up: ' + JSON.stringify(lowLeft));
    });

    test('bubble candidates start up and outward, then up, and go below only last', () => {
        const right = M.Na__DlAnnoModel__BubbleCandidates({ x : 700, y : 400 }, { x : 500, y : 400 }, [100]);
        assert.equal(right.length, 7);
        assert.ok(right[0].x > 700 && right[0].y < 400, 'first: up and outward');
        assert.ok(Math.abs(right[1].x - 700) < 1e-9 && right[1].y === 300, 'second: straight up');
        assert.ok(right[2].x < 700 && right[2].y < 400, 'third: up and inward');
        assert.ok(right.slice(0, 5).every((p) => p.y <= 400), 'nothing below before the last two');
        const left = M.Na__DlAnnoModel__BubbleCandidates({ x : 300, y : 400 }, { x : 500, y : 400 }, [100, 200]);
        assert.equal(left.length, 14);
        assert.ok(left[0].x < 300, 'left of centre: outward is to the left');
        assert.ok(Math.abs(Math.hypot(left[7].x - 300, left[7].y - 400) - 200) < 1e-9, 'second ring at 200');
    });

// endregion -------------------------------------------------------------------
