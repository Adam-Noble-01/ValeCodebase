// =============================================================================
// VALEVISION3D - FURNISHINGS - THE PLACE TOOL
// =============================================================================
//
// FILE       : Na__Furnishings__PlaceTool__.js
// NAMESPACE  : Na__FurnTool
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Drop pieces from the cards, move and turn them, copy, replace and delete them,
//              with the footprint ring and turn handle, the keys and the right-click menu
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - PEOPLE'S TOOL (Na__Entourage__FigureTool__.js), with what furniture adds: it turns about the
//   vertical, by a handle on its ring (15 degrees a step, Alt for free) or R and Shift+R (90), and it
//   keeps its real size (D01, D02). Plan section 5.4 is the gesture table.
// - ONLY WHILE THE FURNISHINGS PANEL IS OPEN, as people (E02): the plants' tool host has the clicks
//   (24__System__Vegetation/20__System__Tools, D11), one tool at a time, doors held, a drag that
//   travels still orbits. Closed, the model behaves as normal.
// - IT LANDS ON WHAT FACES UP (D03): the model's surface pick, and the other placed pieces through
//   the layer's own pick (a vase on a table), never the piece being carried.
// - A MOVE KEEPS THE GRAB: the piece does not jump to put its centre under the pointer.
// - THE RING AND THE HANDLE ARE AIDS on the tools' 2D canvas, so they print nowhere. The piece
//   itself moves while it is carried, and a card being dragged shows the real piece as soon as it
//   has loaded.
// - THE RIGHT-CLICK MENU IS PEOPLE'S (Na__Entourage__FigureMenu__.js), as the plants' is: who added
//   it and when, Turn, Move, Copy, Replace (pictures from the same category; resting on one shows it
//   there) and Delete.
//
// FRAMES:
// - The pointer's spots are world metres. A piece's saved position is its asset's insertion point,
//   integer mm in three.js axes, worked out from where its footprint's centre should be
//   (Na__FurnLayer__InsertionForCentre), so a turn is about the footprint's centre.
//
// INTEGRATION:
// - Started and stopped by ../10__Ui__Panels/Na__Furnishings__AssetBrowser__.js.
// - hooks: { onChanged(), onPicked(), rowOf(assetId), categoryOf(assetId), rowsInCategory(key), imageOf(assetId) }.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Version 0.0.3 (ValeVision3D v2.99.67)
// - Contextual 3D floating control bar (.na-furn-gizmo) projected beside the selected
//   piece with Visibility Eye (freeze-off ghost while open, hidden when closed), Move
//   (click to carry or drag directly) and Rotate (90 degrees, Shift+Click back), plus
//   Na__FurnTool__ToggleHidden, right-click Hide/Unhide Piece, dashed frozen footprint
//   rings, and frozen-ghost pass-through when landing carried pieces.
//
// 02-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.24)
// - Escape, Delete / Backspace, R and Shift + R (turn), M and Ctrl + D are
//   the 3D Model tab file's Cancel, Delete, Turn, TurnBack, Move and Duplicate
//   tool keys (Na__AppUtils__ModelTabKeys__). Turn and TurnBack are ValeVision's
//   own, in its file alone. Same keys; Shift + M no longer picks a piece up.
//
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__FigureTool__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Plants' Tool Host, Pick and Overlay (D11: they stay in 24)
    // ------------------------------------------------------------
    import {
        Na__VegTools__Prepare,
        Na__VegTools__Arm,
        Na__VegTools__Current,
        Na__VegTools__Repaint,
        Na__VegTools__SetFallback
    } from '../../24__System__Vegetation/20__System__Tools/Na__Vegetation__ToolHost__.js';
    import {
        Na__VegPick__AtPointer,
        Na__VegPick__RayAt,
        Na__VegPick__OnLevel
    } from '../../24__System__Vegetation/20__System__Tools/Na__Vegetation__SurfacePick__.js';
    import { Na__VegOverlay__ToScreen } from '../../24__System__Vegetation/20__System__Tools/Na__Vegetation__ToolOverlay__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The App, Furnishings' Data, Layer and Shell, and People's Menu
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    import { Na__DrawView__GetCamera } from '../../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js';
    import { Na__KeyScope__Is, Na__KeyScope__MODEL } from '../../03__AppUtils/Na__AppUtils__KeyScope__.js';
    import { Na__SceneChanges__OwnerLines } from '../../22__System__SceneAssets/Na__SceneAssets__ChangesPanel__.js';
    import {
        Na__FurnData__NextUid,
        Na__FurnData__FindItem,
        Na__FurnData__SetTurn,
        Na__FurnData__TidyTurn,
        Na__FurnData__IsHidden,
        Na__FurnData__SetHidden,
        Na__FurnData__Work,
        Na__FurnData__IsOnServer
    } from '../02__Core__Data/Na__Furnishings__SceneData__.js';
    import { Na__FurnLib__PinAsset, Na__FurnLib__ResolvePin, Na__FurnLib__PinFromRow } from '../02__Core__Data/Na__Furnishings__Library__.js';
    import { Na__FurnRun__GetLayer, Na__FurnRun__GetSceneData, Na__FurnRun__SyncItems, Na__FurnRun__SetEditing } from '../03__System__SceneLayer/Na__Furnishings__Runtime__.js';
    import { Na__FurnLayer__InsertionForCentre, Na__FurnLayer__CentreWorld, Na__FurnLayer__FootprintFor } from '../03__System__SceneLayer/Na__Furnishings__SceneLayer__.js';
    import {
        Na__FurnShell__BeforeChange,
        Na__FurnShell__MarkChanged,
        Na__FurnShell__Config,
        Na__FurnShell__Toast
    } from '../10__Ui__Panels/Na__Furnishings__PanelShell__.js';
    import { Na__EntPopup__Open, Na__EntPopup__Close, Na__EntPopup__IsOpen } from '../../23__System__Entourage/10__Ui__Panels/Na__Entourage__FigureMenu__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Menu, and What a Spot That Does Not Face Up Says
    // ------------------------------------------------------------
    const Na__FurnTool__MENU_GAP_PX = 14;
    const Na__FurnTool__NOT_UP      = 'That spot does not face up. Try a floor, a terrace or a table top.';
    const Na__FurnTool__THUMB       = { w : 64, h : 48 };                     // <-- A Replace picture in the menu, 4:3 as the cards
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Contextual 3D Gizmo Button SVGs
    // ------------------------------------------------------------
    const Na__FurnTool__SVG_EYE_ON  = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const Na__FurnTool__SVG_EYE_OFF = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.6 10.6 0 0 1 12 18.5C5.6 18.5 2 12 2 12a18.8 18.8 0 0 1 5.06-5.94"/><path d="M9.9 5.74A9.8 9.8 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a18.9 18.9 0 0 1-2.67 3.68"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="2.5" y1="2.5" x2="21.5" y2="21.5"/></svg>';
    const Na__FurnTool__SVG_MOVE    = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>';
    const Na__FurnTool__SVG_ROTATE  = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><polyline points="21 3 21 8 16 8"/></svg>';
    // ------------------------------------------------------------

    // MODULE VARIABLES | What Is Going On
    // ------------------------------------------------------------
    const Na__FurnTool__State = {
        context     : null,
        running     : false,
        hooks       : {},
        hoverUid    : '',
        hoverPoint  : null,                                                    // <-- Where an armed card would land: world metres [x, y, z]
        selectedUid : '',
        armedId     : '',                                                      // <-- A card clicked: the next click on the model drops one
        carry       : null,                                                    // <-- { mode : 'drag'|'key'|'card', uid, assetId, pin, rotationDeg, centre : Vector3, grab : {x, z}, lastY, over }
        turn        : null,                                                    // <-- { uid, pin, centre : Vector3, rotationDeg }: the handle in hand
        press       : null,                                                    // <-- A press on a piece not yet travelled far enough to be a move
        hoverAt     : 0,
        hoverTimer  : 0,
        rightAt     : null,
        ghost       : null,
        previewing  : '',                                                      // <-- A Replace picture rested on: its asset
        gizmo       : null                                                     // <-- { el, eyeBtn, moveBtn, rotateBtn, lastHidden }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTIONS | The Config's Blocks
    // ------------------------------------------------------------
    function Na__FurnTool__Dev() {
        return Na__FurnShell__Config().Furnishings__DevTools__Config;
    }
    function Na__FurnTool__Ring() {
        return Na__FurnShell__Config().Furnishings__Ring__Config;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell the Panel Something Changed, and Draw the Aids Again
    // ------------------------------------------------------------
    function Na__FurnTool__Say() {
        if (Na__FurnTool__State.hooks.onChanged) Na__FurnTool__State.hooks.onChanged();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the 3D View What Is on Screen, and Is This Tool on the Model?
    // ------------------------------------------------------------
    function Na__FurnTool__HasTheClicks() {
        return Na__FurnTool__State.running
            && Na__VegTools__Current() === Na__FurnTool__Tool
            && !Na__DrawView__GetCamera()
            && Na__KeyScope__Is(Na__KeyScope__MODEL);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Cursor for What a Press Would Do
    // ------------------------------------------------------------
    function Na__FurnTool__SetCursor() {
        const state = Na__FurnTool__State;
        const canvas = state.context.renderer.domElement;
        if (state.turn) canvas.style.cursor = 'ew-resize';
        else if (state.carry && state.carry.mode !== 'card') canvas.style.cursor = 'grabbing';
        else if (state.armedId || (state.carry && state.carry.mode === 'card')) canvas.style.cursor = 'crosshair';
        else canvas.style.cursor = state.hoverUid ? 'grab' : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A World Point in Integer Mm
    // ------------------------------------------------------------
    function Na__FurnTool__ToMm(point) {
        return [Math.round(point.x * 1000), Math.round(point.y * 1000), Math.round(point.z * 1000)];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Piece Under the Pointer, or an Empty Uid
    // ------------------------------------------------------------
    // Nothing behind the model counts: a piece out of sight through a wall is not there to take.
    // ------------------------------------------------------------
    function Na__FurnTool__PieceAt(event) {
        const ray = Na__VegPick__RayAt(event.clientX, event.clientY);
        const layer = Na__FurnRun__GetLayer();
        if (!ray || !layer) return '';
        const hit = layer.pick(ray, '');
        if (!hit) return '';
        const surface = Na__VegPick__AtPointer(event.clientX, event.clientY);
        if (surface && surface.point.distanceTo(ray.origin) < hit.distance - 0.02) return '';
        return hit.uid;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Where a Piece Would Stand Under the Pointer: a World Point, or Null
    // ------------------------------------------------------------
    // The nearer of the model and the other pieces, if it faces up; past the model's edge, the level
    // plane through lastY. A wall gives null, and the caller keeps the last good spot.
    // ------------------------------------------------------------
    function Na__FurnTool__SpotAt(event, lastY, excludeUid) {
        const ray = Na__VegPick__RayAt(event.clientX, event.clientY);
        if (!ray) return null;
        const model = Na__VegPick__AtPointer(event.clientX, event.clientY);
        const layer = Na__FurnRun__GetLayer();
        const piece = layer ? layer.pick(ray, excludeUid || '', false) : null;
        let best = model ? { point : model.point, normal : model.normal, distance : model.point.distanceTo(ray.origin) } : null;
        if (piece && (!best || piece.distance < best.distance)) best = piece;
        if (best) {
            const needs = Math.cos((Na__FurnTool__Dev().Furnishings__DevTools__MaxPlaceSlopeDeg * Math.PI) / 180);
            return best.normal.y >= needs ? best.point.clone() : null;
        }
        if (!Number.isFinite(lastY)) return null;
        return Na__VegPick__OnLevel(event.clientX, event.clientY, lastY);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Asset's Pin: the Project's Own, or the Library's Latest
    // ------------------------------------------------------------
    function Na__FurnTool__PinOf(assetId) {
        const sceneData = Na__FurnRun__GetSceneData();
        const pinned = sceneData && sceneData.Furnishings__SceneData__Assets[assetId];
        if (pinned && pinned.Furnishings__Pin__MeshFile) return pinned;
        const row = Na__FurnTool__State.hooks.rowOf ? Na__FurnTool__State.hooks.rowOf(assetId) : null;
        return Na__FurnLib__PinFromRow(row);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Changing What Is in the Project
// -----------------------------------------------------------------------------

    // FUNCTION | The Selected Piece's Saved Record, or Null
    // ------------------------------------------------------------
    function Na__FurnTool__SelectedItem() {
        const uid = Na__FurnTool__State.selectedUid;
        const sceneData = Na__FurnRun__GetSceneData();
        return uid && sceneData ? Na__FurnData__FindItem(sceneData, uid) : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Select a Piece, or Nothing
    // ------------------------------------------------------------
    function Na__FurnTool__Select(uid) {
        Na__FurnTool__State.selectedUid = uid || '';
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A New Piece in the Object, Standing with Its Footprint's Centre at a Point
    // ------------------------------------------------------------
    async function Na__FurnTool__AddItem(assetId, centreWorld, rotationDeg) {
        const sceneData = Na__FurnRun__GetSceneData();
        Na__FurnShell__BeforeChange('');
        try {
            await Na__FurnLib__PinAsset(sceneData, assetId);
        } catch (error) {
            Na__FurnShell__Toast('That piece could not be placed: ' + (error && error.message) + '.', true);
            return null;
        }
        const pin = sceneData.Furnishings__SceneData__Assets[assetId];
        const item = {
            Furnishings__Item__Uid        : Na__FurnData__NextUid(sceneData.Furnishings__SceneData__Items),
            Furnishings__Item__AssetId    : assetId,
            Furnishings__Item__PositionMm : Na__FurnLayer__InsertionForCentre(pin, centreWorld, rotationDeg)
        };
        Na__FurnData__SetTurn(item, rotationDeg);
        sceneData.Furnishings__SceneData__Items.push(item);
        Na__FurnShell__MarkChanged();
        Na__FurnTool__State.selectedUid = item.Furnishings__Item__Uid;
        await Na__FurnRun__SyncItems();
        Na__FurnTool__Say();
        return item;
    }
    // ------------------------------------------------------------


    // FUNCTION | Delete the Selected Piece
    // ------------------------------------------------------------
    async function Na__FurnTool__RemoveSelected() {
        const item = Na__FurnTool__SelectedItem();
        if (!item) return;
        const sceneData = Na__FurnRun__GetSceneData();
        Na__FurnShell__BeforeChange('');
        sceneData.Furnishings__SceneData__Items = sceneData.Furnishings__SceneData__Items.filter((row) => row !== item);
        Na__FurnTool__State.selectedUid = '';
        Na__FurnTool__State.hoverUid = '';
        Na__FurnShell__MarkChanged();
        await Na__FurnRun__SyncItems();
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------


    // FUNCTION | Copy the Selected Piece Beside Itself
    // ------------------------------------------------------------
    // To its own right as it faces, clear of its footprint by CopyGapMm, the same way round.
    // ------------------------------------------------------------
    async function Na__FurnTool__CopySelected() {
        const item = Na__FurnTool__SelectedItem();
        if (!item) return;
        const pin = await Na__FurnLib__ResolvePin(Na__FurnRun__GetSceneData(), item.Furnishings__Item__AssetId);
        const turn = Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg);
        const centre = Na__FurnLayer__CentreWorld(pin, item.Furnishings__Item__PositionMm, turn);
        const widthM = (pin.Furnishings__Pin__SizeMm[0] + Na__FurnTool__Dev().Furnishings__DevTools__CopyGapMm) / 1000;
        const yaw = (turn * Math.PI) / 180;
        centre.x += Math.cos(yaw) * widthM;                                    // <-- The piece's own +x, turned
        centre.z += -Math.sin(yaw) * widthM;
        await Na__FurnTool__AddItem(item.Furnishings__Item__AssetId, centre, turn);
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn the Selected Piece About Its Footprint's Centre
    // ------------------------------------------------------------
    async function Na__FurnTool__TurnSelected(byDeg) {
        const item = Na__FurnTool__SelectedItem();
        if (!item) return;
        const pin = await Na__FurnLib__ResolvePin(Na__FurnRun__GetSceneData(), item.Furnishings__Item__AssetId);
        const was = Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg);
        const now = Na__FurnData__TidyTurn(was + byDeg);
        const centre = Na__FurnLayer__CentreWorld(pin, item.Furnishings__Item__PositionMm, was);
        Na__FurnShell__BeforeChange('');
        item.Furnishings__Item__PositionMm = Na__FurnLayer__InsertionForCentre(pin, centre, now);
        Na__FurnData__SetTurn(item, now);
        Na__FurnShell__MarkChanged();
        await Na__FurnRun__SyncItems();
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------


    // FUNCTION | Replace the Selected Piece with Another Asset
    // ------------------------------------------------------------
    // It keeps its Uid, its footprint's centre and its turn. Only what it is changes.
    // ------------------------------------------------------------
    async function Na__FurnTool__SwapSelected(assetId) {
        const item = Na__FurnTool__SelectedItem();
        if (!item || item.Furnishings__Item__AssetId === assetId) return;
        const sceneData = Na__FurnRun__GetSceneData();
        const oldPin = await Na__FurnLib__ResolvePin(sceneData, item.Furnishings__Item__AssetId);
        const turn = Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg);
        const centre = Na__FurnLayer__CentreWorld(oldPin, item.Furnishings__Item__PositionMm, turn);
        Na__FurnShell__BeforeChange('');
        try {
            await Na__FurnLib__PinAsset(sceneData, assetId);
        } catch (error) {
            Na__FurnShell__Toast('That piece could not be swapped in: ' + (error && error.message) + '.', true);
            return;
        }
        item.Furnishings__Item__AssetId = assetId;
        item.Furnishings__Item__PositionMm = Na__FurnLayer__InsertionForCentre(sceneData.Furnishings__SceneData__Assets[assetId], centre, turn);
        Na__FurnShell__MarkChanged();
        await Na__FurnRun__SyncItems();
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------


    // FUNCTION | Freeze or Unfreeze a Piece (Faded Ghost While Open, Hidden When Closed)
    // ------------------------------------------------------------
    async function Na__FurnTool__ToggleHidden(targetUid) {
        const sceneData = Na__FurnRun__GetSceneData();
        const uid = targetUid || Na__FurnTool__State.selectedUid;
        const item = uid && sceneData ? Na__FurnData__FindItem(sceneData, uid) : null;
        if (!item) return;
        const nextHidden = !Na__FurnData__IsHidden(item);
        Na__FurnShell__BeforeChange('');
        Na__FurnData__SetHidden(item, nextHidden);
        Na__FurnShell__MarkChanged();
        await Na__FurnRun__SyncItems();
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Carrying and Turning
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Stop Carrying
    // ------------------------------------------------------------
    function Na__FurnTool__EndCarry() {
        const state = Na__FurnTool__State;
        state.carry = null;
        const layer = Na__FurnRun__GetLayer();
        if (layer) layer.clearPreview();
        Na__FurnTool__SetCursor();
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Start Carrying a Piece Already Placed
    // ------------------------------------------------------------
    // grabAt: the world point that was pressed, so the piece keeps its place under the pointer.
    // ------------------------------------------------------------
    async function Na__FurnTool__CarryItem(item, mode, grabAt) {
        const state = Na__FurnTool__State;
        const pin = await Na__FurnLib__ResolvePin(Na__FurnRun__GetSceneData(), item.Furnishings__Item__AssetId);
        const turn = Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg);
        const centre = Na__FurnLayer__CentreWorld(pin, item.Furnishings__Item__PositionMm, turn);
        state.carry = {
            mode,
            uid         : item.Furnishings__Item__Uid,
            assetId     : item.Furnishings__Item__AssetId,
            pin,
            rotationDeg : turn,
            centre,
            grab        : grabAt ? { x : grabAt.x - centre.x, z : grabAt.z - centre.z } : { x : 0, z : 0 },
            lastY       : centre.y
        };
        Na__FurnTool__SetCursor();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Follow the Pointer with What Is Being Carried
    // ------------------------------------------------------------
    function Na__FurnTool__FollowPointer(event) {
        const carry = Na__FurnTool__State.carry;
        if (!carry) return;
        const spot = Na__FurnTool__SpotAt(event, carry.lastY, carry.uid);
        if (!spot) return;
        carry.centre = new THREE.Vector3(spot.x - carry.grab.x, spot.y, spot.z - carry.grab.z);
        carry.lastY = spot.y;
        const layer = Na__FurnRun__GetLayer();
        if (!layer || !carry.pin) return;
        const insertion = Na__FurnLayer__InsertionForCentre(carry.pin, carry.centre, carry.rotationDeg);
        if (carry.uid) layer.previewTransform(carry.uid, insertion, carry.rotationDeg);
        else layer.setPreview(carry.pin, insertion, carry.rotationDeg);       // <-- A card: the real piece, as soon as it has loaded
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Land What Is Being Carried
    // ------------------------------------------------------------
    async function Na__FurnTool__LandCarry() {
        const state = Na__FurnTool__State;
        const carry = state.carry;
        if (!carry) return;
        const item = carry.uid ? Na__FurnData__FindItem(Na__FurnRun__GetSceneData(), carry.uid) : null;
        Na__FurnTool__EndCarry();
        if (item && carry.centre) {
            Na__FurnShell__BeforeChange('');
            item.Furnishings__Item__PositionMm = Na__FurnLayer__InsertionForCentre(carry.pin, carry.centre, carry.rotationDeg);
            Na__FurnShell__MarkChanged();
        }
        await Na__FurnRun__SyncItems();
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Let Go of What Is Carried, Changing Nothing
    // ------------------------------------------------------------
    async function Na__FurnTool__CancelCarry() {
        const state = Na__FurnTool__State;
        if (state.ghost) { state.ghost.remove(); state.ghost = null; }
        Na__FurnTool__EndCarry();
        await Na__FurnRun__SyncItems();                                         // <-- A piece moved in hand goes back where its row says
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------


    // FUNCTION | Carry the Selected Piece, With No Press: M
    // ------------------------------------------------------------
    function Na__FurnTool__CarrySelected() {
        const item = Na__FurnTool__SelectedItem();
        if (item) Na__FurnTool__CarryItem(item, 'key', null);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Where the Turn Handle Is: a World Point, or Null
    // ------------------------------------------------------------
    function Na__FurnTool__HandleOf(item, pin) {
        if (!item || !pin) return null;
        const dev = Na__FurnTool__Dev();
        const foot = Na__FurnLayer__FootprintFor(pin, item.Furnishings__Item__PositionMm, Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg), dev.Furnishings__DevTools__RingPaddingMm / 1000);
        const reach = foot.halfDepth + dev.Furnishings__DevTools__HandleOffsetMm / 1000;
        return { foot, point : foot.centre.clone().addScaledVector(foot.front, reach) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is a Press on the Selected Piece's Turn Handle?
    // ------------------------------------------------------------
    function Na__FurnTool__OnHandle(event) {
        const item = Na__FurnTool__SelectedItem();
        const pin = item ? Na__FurnTool__PinOf(item.Furnishings__Item__AssetId) : null;
        const handle = Na__FurnTool__HandleOf(item, pin);
        if (!handle) return false;
        const screen = Na__VegOverlay__ToScreen(handle.point.x, handle.point.y, handle.point.z);
        if (!screen) return false;
        const rect = Na__FurnTool__State.context.renderer.domElement.getBoundingClientRect();
        const reach = Na__FurnTool__Dev().Furnishings__DevTools__HandleRadiusPx + 4;
        return Math.hypot(event.clientX - rect.left - screen.x, event.clientY - rect.top - screen.y) <= reach;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Turn With the Handle in Hand: the Front Points at the Pointer
    // ------------------------------------------------------------
    function Na__FurnTool__FollowTurn(event) {
        const turn = Na__FurnTool__State.turn;
        if (!turn) return;
        const onLevel = Na__VegPick__OnLevel(event.clientX, event.clientY, turn.centre.y);
        if (!onLevel) return;
        let degrees = (Math.atan2(onLevel.x - turn.centre.x, onLevel.z - turn.centre.z) * 180) / Math.PI;   // <-- The front, three +z before the turn
        if (!event.altKey) {
            const snap = Na__FurnTool__Dev().Furnishings__DevTools__TurnSnapDeg;
            degrees = Math.round(degrees / snap) * snap;
        }
        turn.rotationDeg = Na__FurnData__TidyTurn(degrees);
        const layer = Na__FurnRun__GetLayer();
        if (layer) layer.previewTransform(turn.uid, Na__FurnLayer__InsertionForCentre(turn.pin, turn.centre, turn.rotationDeg), turn.rotationDeg);
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Let Go of the Handle: the Turn Is Kept
    // ------------------------------------------------------------
    async function Na__FurnTool__EndTurn() {
        const state = Na__FurnTool__State;
        const turn = state.turn;
        state.turn = null;
        if (!turn) return;
        const item = Na__FurnData__FindItem(Na__FurnRun__GetSceneData(), turn.uid);
        if (item && Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg) !== turn.rotationDeg) {
            Na__FurnShell__BeforeChange('');
            item.Furnishings__Item__PositionMm = Na__FurnLayer__InsertionForCentre(turn.pin, turn.centre, turn.rotationDeg);
            Na__FurnData__SetTurn(item, turn.rotationDeg);
            Na__FurnShell__MarkChanged();
        }
        Na__FurnTool__SetCursor();
        await Na__FurnRun__SyncItems();
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cards
// -----------------------------------------------------------------------------

    // FUNCTION | Arm a Card, or Disarm It If It Is Armed
    // ------------------------------------------------------------
    function Na__FurnTool__ArmCard(assetId) {
        const state = Na__FurnTool__State;
        state.armedId = state.armedId === assetId ? '' : assetId;
        state.hoverPoint = null;
        Na__FurnTool__SetCursor();
        Na__FurnTool__Say();
    }
    function Na__FurnTool__ArmedId() {
        return Na__FurnTool__State.armedId;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Card Has Been Dragged Far Enough to Be a Drag
    // ------------------------------------------------------------
    // picture: an element to follow the pointer until it is over the model.
    // ------------------------------------------------------------
    function Na__FurnTool__BeginCardDrag(assetId, event, picture) {
        const state = Na__FurnTool__State;
        state.armedId = '';
        state.carry = {
            mode        : 'card',
            uid         : '',
            assetId,
            pin         : Na__FurnTool__PinOf(assetId),
            rotationDeg : 0,
            centre      : null,
            grab        : { x : 0, z : 0 },
            lastY       : null,
            over        : false
        };
        const ghost = document.createElement('div');
        ghost.className = 'na-furn-ghost';
        if (picture) ghost.appendChild(picture);
        document.body.appendChild(ghost);
        state.ghost = ghost;
        Na__FurnTool__MoveCardDrag(event);
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------


    // FUNCTION | A Card Being Dragged Has Moved
    // ------------------------------------------------------------
    function Na__FurnTool__MoveCardDrag(event) {
        const state = Na__FurnTool__State;
        const carry = state.carry;
        if (!carry || carry.mode !== 'card') return;
        const canvas = state.context.renderer.domElement;
        const under = document.elementFromPoint(event.clientX, event.clientY);
        carry.over = under === canvas && !Na__DrawView__GetCamera();
        if (state.ghost) {
            state.ghost.style.display = carry.over ? 'none' : '';             // <-- Over the model the piece itself takes over
            state.ghost.style.left = event.clientX + 'px';
            state.ghost.style.top  = event.clientY + 'px';
        }
        if (!carry.over) {
            carry.centre = null;
            const layer = Na__FurnRun__GetLayer();
            if (layer) layer.clearPreview();
            Na__VegTools__Repaint();
            return;
        }
        const now = performance.now();
        if (now - state.hoverAt < Na__FurnTool__Dev().Furnishings__DevTools__HoverMs) return;
        state.hoverAt = now;
        Na__FurnTool__FollowPointer(event);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Card Being Dragged Has Been Let Go
    // ------------------------------------------------------------
    async function Na__FurnTool__EndCardDrag(event) {
        const state = Na__FurnTool__State;
        const carry = state.carry;
        if (!carry || carry.mode !== 'card') return;
        if (carry.over) Na__FurnTool__FollowPointer(event);
        const centre = carry.over ? carry.centre : null;
        const assetId = carry.assetId, over = carry.over;
        if (state.ghost) { state.ghost.remove(); state.ghost = null; }
        Na__FurnTool__EndCarry();
        if (centre) await Na__FurnTool__AddItem(assetId, centre, 0);
        else if (over) Na__FurnShell__Toast(Na__FurnTool__NOT_UP, true);
        Na__FurnTool__Say();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Right-Click Menu
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Draw a Card's Picture onto a Canvas, Fitted, for the Menu's Grid
    // ------------------------------------------------------------
    function Na__FurnTool__DrawPicture(canvas, url, size) {
        canvas.width = size.w;
        canvas.height = size.h;
        if (!url) return;
        const image = new Image();
        image.onload = () => {
            const ctx = canvas.getContext('2d');
            const scale = Math.min(size.w / image.naturalWidth, size.h / image.naturalHeight);
            const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
            ctx.drawImage(image, (size.w - w) / 2, (size.h - h) / 2, w, h);
        };
        image.src = url;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open the Menu on the Selected Piece
    // ------------------------------------------------------------
    function Na__FurnTool__OpenMenu(x, y) {
        const state = Na__FurnTool__State;
        const item = Na__FurnTool__SelectedItem();
        if (!item) return;
        const hooks = state.hooks;
        const row = hooks.rowOf ? hooks.rowOf(item.Furnishings__Item__AssetId) : null;
        const pin = Na__FurnTool__PinOf(item.Furnishings__Item__AssetId);
        const category = hooks.categoryOf ? hooks.categoryOf(item.Furnishings__Item__AssetId) : '';
        const swaps = (hooks.rowsInCategory ? hooks.rowsInCategory(category) : [])
            .filter((other) => other.Asset__Id !== item.Furnishings__Item__AssetId)
            .map((other) => ({ assetId : other.Asset__Id, name : other.Asset__Name }));

        // BESIDE THE PIECE, NOT OVER IT | Resting on a picture shows that piece there
        let besideX = x;
        if (pin) {
            const foot = Na__FurnLayer__FootprintFor(pin, item.Furnishings__Item__PositionMm, Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg), 0);
            const rect = state.context.renderer.domElement.getBoundingClientRect();
            const xs = foot.corners.map((corner) => Na__VegOverlay__ToScreen(corner.x, corner.y, corner.z)).filter(Boolean).map((screen) => screen.x);
            if (xs.length) besideX = Math.max(x, rect.left + Math.max(...xs) + Na__FurnTool__MENU_GAP_PX);
        }
        const work = Na__FurnData__Work();                                     // <-- Who added it and when
        const uid  = item.Furnishings__Item__Uid;
        const isHidden = Na__FurnData__IsHidden(item);
        const turnKey = Na__FurnTool__Dev().Furnishings__DevTools__TurnKeyDeg;
        Na__EntPopup__Open({
            title : row ? row.Asset__Name : (pin ? pin.Furnishings__Pin__Name : item.Furnishings__Item__AssetId),
            owner : Na__SceneChanges__OwnerLines(work.summary, 'piece:' + uid, work.me && work.me.code, Na__FurnData__IsOnServer(uid)),
            x : besideX, y,
            rows : [
                { id : 'naFurnishingsMenuHide', label : isHidden ? 'Unhide Piece' : 'Hide Piece', action : () => Na__FurnTool__ToggleHidden(uid) },
                { id : 'naFurnishingsMenuTurn', label : 'Turn ' + turnKey, hint : 'R', action : () => Na__FurnTool__TurnSelected(turnKey) },
                { id : 'naFurnishingsMenuTurnBack', label : 'Turn back ' + turnKey, hint : 'Shift+R', action : () => Na__FurnTool__TurnSelected(-turnKey) },
                { id : 'naFurnishingsMenuMove', label : 'Move', hint : 'M', action : Na__FurnTool__CarrySelected },
                { id : 'naFurnishingsMenuCopy', label : 'Copy Beside It', hint : 'Ctrl+D', action : Na__FurnTool__CopySelected }
            ],
            swaps,
            columns   : 3,
            thumb     : Na__FurnTool__THUMB,
            drawSwap  : (canvas, swap, size) => Na__FurnTool__DrawPicture(canvas, hooks.imageOf ? hooks.imageOf(swap.assetId) : '', size),
            onSwap    : Na__FurnTool__SwapSelected,
            onPreview : (assetId) => Na__FurnTool__PreviewSwap(item, assetId),
            lastRows  : [
                { id : 'naFurnishingsMenuDelete', label : 'Delete', hint : 'Del', danger : true, action : Na__FurnTool__RemoveSelected }
            ],
            onClose   : () => Na__FurnTool__PreviewSwap(item, '')
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show Another Asset Standing Where the Piece Is, or Stop
    // ------------------------------------------------------------
    function Na__FurnTool__PreviewSwap(item, assetId) {
        const state = Na__FurnTool__State;
        const layer = Na__FurnRun__GetLayer();
        if (!layer) return;
        state.previewing = assetId || '';
        if (!assetId) {
            layer.clearPreview();
            layer.setHiddenUid('');
            return;
        }
        const oldPin = Na__FurnTool__PinOf(item.Furnishings__Item__AssetId);
        const newPin = Na__FurnTool__PinOf(assetId);
        if (!oldPin || !newPin) return;
        const turn = Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg);
        const centre = Na__FurnLayer__CentreWorld(oldPin, item.Furnishings__Item__PositionMm, turn);
        layer.setHiddenUid(item.Furnishings__Item__Uid);
        layer.setPreview(newPin, Na__FurnLayer__InsertionForCentre(newPin, centre, turn), turn);
    }
    // ------------------------------------------------------------


    // HANDLERS | A Right Press, and What It Becomes
    // ------------------------------------------------------------
    // A right press that travelled was a pan, so it opens nothing. On nothing, nothing opens either.
    // ------------------------------------------------------------
    function Na__FurnTool__OnRightDown(event) {
        if (event.button === 2) Na__FurnTool__State.rightAt = { x : event.clientX, y : event.clientY };
    }
    function Na__FurnTool__OnContextMenu(event) {
        const state = Na__FurnTool__State;
        const from = state.rightAt;
        state.rightAt = null;
        if (!Na__FurnTool__HasTheClicks() || state.carry || state.turn) return;
        const slop = Na__FurnTool__Dev().Furnishings__DevTools__RightClickSlopPx;
        if (from && (Math.abs(event.clientX - from.x) > slop || Math.abs(event.clientY - from.y) > slop)) return;
        const uid = Na__FurnTool__PieceAt(event);
        if (!uid) return;
        event.preventDefault();
        state.selectedUid = uid;
        if (state.hooks.onPicked) state.hooks.onPicked();
        Na__FurnTool__Say();
        Na__FurnTool__OpenMenu(event.clientX, event.clientY);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | What the Tool Draws
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Footprint, Padded, as a Closed Shape on the 2D Canvas
    // ------------------------------------------------------------
    function Na__FurnTool__PaintFoot(pen, pin, positionMm, rotationDeg, look) {
        const foot = Na__FurnLayer__FootprintFor(pin, positionMm, rotationDeg, Na__FurnTool__Dev().Furnishings__DevTools__RingPaddingMm / 1000);
        pen.polygon(foot.corners.map((corner) => [corner.x, corner.y, corner.z]), look);
        return foot;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Floating Contextual 3D Controls Near the Selected Piece
    // ------------------------------------------------------------
    function Na__FurnTool__EnsureGizmo() {
        const state = Na__FurnTool__State;
        if (state.gizmo) return state.gizmo;

        const el = document.createElement('div');
        el.id = 'naFurnishingsContextGizmo';
        el.className = 'na-furn-gizmo';
        el.hidden = true;

        const makeBtn = (id, svg, titleText) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.id = id;
            btn.className = 'na-furn-gizmo__btn';
            btn.innerHTML = svg;
            btn.title = titleText;
            btn.setAttribute('aria-label', titleText);
            btn.addEventListener('pointerdown', (event) => { event.stopPropagation(); });
            btn.addEventListener('click', (event) => { event.stopPropagation(); });
            return btn;
        };

        const eyeBtn    = makeBtn('naFurnishingsGizmoEye', Na__FurnTool__SVG_EYE_ON, 'Hide this piece (fades while editing, hidden when Furnishings closes)');
        const moveBtn   = makeBtn('naFurnishingsGizmoMove', Na__FurnTool__SVG_MOVE, 'Move piece (click to pick up and click to place, or drag directly; M does the same)');
        const rotateBtn = makeBtn('naFurnishingsGizmoRotate', Na__FurnTool__SVG_ROTATE, 'Turn piece (click for 90 degrees, Shift+Click for -90, or drag to spin freely; R does the same)');

        eyeBtn.addEventListener('click', () => {
            Na__FurnTool__ToggleHidden();
        });

        moveBtn.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            const item = Na__FurnTool__SelectedItem();
            if (!item) return;
            const threshold = Na__FurnTool__Dev().Furnishings__DevTools__DragThresholdPx;
            const startX = event.clientX, startY = event.clientY;
            let dragged = false;
            const onMove = (moved) => {
                if (!dragged && Math.hypot(moved.clientX - startX, moved.clientY - startY) >= threshold) {
                    dragged = true;
                    Na__FurnTool__CarryItem(item, 'drag', null).then(() => Na__FurnTool__FollowPointer(moved));
                } else if (dragged) {
                    Na__FurnTool__FollowPointer(moved);
                }
            };
            const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                if (dragged) {
                    Na__FurnTool__LandCarry();
                } else {
                    Na__FurnTool__CarrySelected();
                }
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
        });

        rotateBtn.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            const item = Na__FurnTool__SelectedItem();
            const pin  = item ? Na__FurnTool__PinOf(item.Furnishings__Item__AssetId) : null;
            if (!item || !pin) return;
            const threshold = Na__FurnTool__Dev().Furnishings__DevTools__DragThresholdPx;
            const startX = event.clientX, startY = event.clientY;
            let dragged = false;
            const onMove = (moved) => {
                if (!dragged && Math.hypot(moved.clientX - startX, moved.clientY - startY) >= threshold) {
                    dragged = true;
                    const rot = Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg);
                    state.turn = { uid : item.Furnishings__Item__Uid, pin, centre : Na__FurnLayer__CentreWorld(pin, item.Furnishings__Item__PositionMm, rot), rotationDeg : rot };
                    Na__FurnTool__SetCursor();
                    Na__FurnTool__FollowTurn(moved);
                } else if (dragged) {
                    Na__FurnTool__FollowTurn(moved);
                }
            };
            const onUp = (upEvent) => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                if (dragged) {
                    Na__FurnTool__EndTurn();
                } else {
                    const step = Na__FurnTool__Dev().Furnishings__DevTools__TurnKeyDeg;
                    Na__FurnTool__TurnSelected(upEvent.shiftKey ? -step : step);
                }
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
        });

        el.appendChild(eyeBtn);
        el.appendChild(moveBtn);
        el.appendChild(rotateBtn);
        document.body.appendChild(el);

        state.gizmo = { el, eyeBtn, moveBtn, rotateBtn, lastHidden : null };
        return state.gizmo;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remove the Floating Contextual 3D Controls
    // ------------------------------------------------------------
    function Na__FurnTool__RemoveGizmo() {
        const state = Na__FurnTool__State;
        if (!state.gizmo) return;
        state.gizmo.el.remove();
        state.gizmo = null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Position and Sync the Floating Contextual 3D Controls Over the Selected Piece
    // ------------------------------------------------------------
    function Na__FurnTool__SyncGizmo(selected, pin, positionMm, rotationDeg) {
        const gizmo = Na__FurnTool__State.gizmo;
        if (!gizmo) return;
        const state = Na__FurnTool__State;
        if (!state.running || !Na__FurnTool__HasTheClicks() || !selected || !pin || state.carry || state.turn || state.previewing || Na__EntPopup__IsOpen()) {
            gizmo.el.hidden = true;
            return;
        }
        const foot = Na__FurnLayer__FootprintFor(pin, positionMm, rotationDeg, 0);
        const samplePoints = [
            [foot.centre.x, foot.centre.y + foot.height, foot.centre.z],
            [foot.centre.x, foot.centre.y, foot.centre.z]
        ];
        foot.corners.forEach((corner) => {
            samplePoints.push([corner.x, corner.y, corner.z]);
            samplePoints.push([corner.x, corner.y + foot.height, corner.z]);
        });
        const projected = samplePoints.map((pt) => Na__VegOverlay__ToScreen(pt[0], pt[1], pt[2])).filter(Boolean);
        if (projected.length === 0) {
            gizmo.el.hidden = true;
            return;
        }

        const canvas = state.context.renderer.domElement;
        const rect   = canvas.getBoundingClientRect();
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        projected.forEach((p) => {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        });
        if (maxX < 0 || minX > rect.width || maxY < 0 || minY > rect.height) {
            gizmo.el.hidden = true;
            return;
        }

        const isHidden = Na__FurnData__IsHidden(selected);
        if (gizmo.lastHidden !== isHidden) {
            gizmo.lastHidden = isHidden;
            gizmo.eyeBtn.innerHTML = isHidden ? Na__FurnTool__SVG_EYE_OFF : Na__FurnTool__SVG_EYE_ON;
            gizmo.eyeBtn.classList.toggle('na-furn-gizmo__btn--off', isHidden);
            const tip = isHidden
                ? 'Unhide this piece (currently frozen off)'
                : 'Hide this piece (fades while editing, hidden when Furnishings closes)';
            gizmo.eyeBtn.title = tip;
            gizmo.eyeBtn.setAttribute('aria-label', tip);
            gizmo.eyeBtn.setAttribute('aria-pressed', String(!isHidden));
        }

        const leftPanel = document.getElementById('naFurnishingsAssetsPanel');
        let minClientX  = rect.left + 12;
        if (leftPanel && !leftPanel.classList.contains('na-veg-panel--folded')) {
            const pRect = leftPanel.getBoundingClientRect();
            if (pRect.width > 0) minClientX = Math.max(minClientX, pRect.right + 12);
        }
        const halfW   = 58;
        const maxCliX = Math.max(minClientX + halfW, rect.right - 12 - halfW);
        const centreX = Math.min(maxCliX, Math.max(minClientX + halfW, rect.left + (minX + maxX) * 0.5));

        let topCliY = rect.top + minY - 42;
        if (topCliY < rect.top + 68) {
            const belowFoot = rect.top + maxY + 12;
            topCliY = belowFoot <= rect.bottom - 108
                ? belowFoot
                : Math.min(rect.bottom - 108, Math.max(rect.top + 68, rect.top + (minY + maxY) * 0.5 - 18));
        }
        topCliY = Math.min(rect.bottom - 96, Math.max(rect.top + 64, topCliY));

        gizmo.el.style.left = Math.round(centreX) + 'px';
        gizmo.el.style.top  = Math.round(topCliY) + 'px';
        gizmo.el.hidden     = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Aids
    // ------------------------------------------------------------
    function Na__FurnTool__Paint(pen) {
        const state = Na__FurnTool__State;
        const sceneData = Na__FurnRun__GetSceneData();
        if (!sceneData) {
            Na__FurnTool__SyncGizmo(null, null, null, 0);
            return;
        }
        const ring = Na__FurnTool__Ring();
        const strong     = { colour : ring.Furnishings__Ring__Stroke, fill : ring.Furnishings__Ring__Fill, width : ring.Furnishings__Ring__StrokePx };
        const soft       = { colour : ring.Furnishings__Ring__HoverStroke, fill : ring.Furnishings__Ring__HoverFill, width : ring.Furnishings__Ring__StrokePx };
        const dashed     = Object.assign({}, strong, { dash : ring.Furnishings__Ring__DashPx });
        const frozenDash = ring.Furnishings__Ring__FrozenDashPx || [5, 4];
        const frozenSoft = { colour : ring.Furnishings__Ring__FrozenStroke || ring.Furnishings__Ring__HoverStroke, fill : ring.Furnishings__Ring__HoverFill, width : ring.Furnishings__Ring__StrokePx, dash : frozenDash };
        const frozenSel  = Object.assign({}, strong, { dash : frozenDash });
        const carrying = state.carry ? state.carry.uid : '';

        // THE HOVERED PIECE
        if (state.hoverUid && state.hoverUid !== state.selectedUid && state.hoverUid !== carrying) {
            const item = Na__FurnData__FindItem(sceneData, state.hoverUid);
            const pin = item ? Na__FurnTool__PinOf(item.Furnishings__Item__AssetId) : null;
            if (pin) {
                const hoverLook = Na__FurnData__IsHidden(item) ? frozenSoft : soft;
                Na__FurnTool__PaintFoot(pen, pin, item.Furnishings__Item__PositionMm, Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg), hoverLook);
            }
        }

        // THE SELECTED PIECE | Its ring, a tick to the front, the turn handle beyond it, and the contextual 3D bar
        const selected = Na__FurnTool__SelectedItem();
        let selectedPin = null, selectedPos = null, selectedRot = 0;
        if (selected && selected.Furnishings__Item__Uid !== carrying && !state.previewing) {
            const pin = Na__FurnTool__PinOf(selected.Furnishings__Item__AssetId);
            if (pin) {
                const turning = state.turn && state.turn.uid === selected.Furnishings__Item__Uid;
                const rotation = turning ? state.turn.rotationDeg : Na__FurnData__TidyTurn(selected.Furnishings__Item__RotationDeg);
                const position = turning ? Na__FurnLayer__InsertionForCentre(pin, state.turn.centre, rotation) : selected.Furnishings__Item__PositionMm;
                selectedPin = pin;
                selectedPos = position;
                selectedRot = rotation;
                Na__FurnTool__PaintFoot(pen, pin, position, rotation, Na__FurnData__IsHidden(selected) ? frozenSel : strong);
                const handle = Na__FurnTool__HandleOf({ Furnishings__Item__PositionMm : position, Furnishings__Item__RotationDeg : rotation }, pin);
                if (handle) {
                    const edge = handle.foot.centre.clone().addScaledVector(handle.foot.front, handle.foot.halfDepth);
                    pen.polyline([[edge.x, edge.y, edge.z], [handle.point.x, handle.point.y, handle.point.z]], { colour : ring.Furnishings__Ring__Stroke, width : 1.5 });
                    pen.dot([handle.point.x, handle.point.y, handle.point.z], Na__FurnTool__Dev().Furnishings__DevTools__HandleRadiusPx, ring.Furnishings__Ring__Stroke);
                    pen.dot([handle.point.x, handle.point.y, handle.point.z], Math.max(2, Na__FurnTool__Dev().Furnishings__DevTools__HandleRadiusPx - 4), '#ffffff');
                }
            }
        }
        Na__FurnTool__SyncGizmo(selected, selectedPin, selectedPos, selectedRot);

        // WHAT IS BEING CARRIED | Its footprint, dashed, and a dot at its centre
        const carry = state.carry;
        if (carry && carry.centre && carry.pin) {
            const insertion = Na__FurnLayer__InsertionForCentre(carry.pin, carry.centre, carry.rotationDeg);
            Na__FurnTool__PaintFoot(pen, carry.pin, insertion, carry.rotationDeg, dashed);
            pen.dot([carry.centre.x, carry.centre.y, carry.centre.z], ring.Furnishings__Ring__FootDotPx, ring.Furnishings__Ring__Stroke);
        }

        // A CARD ARMED, UNDER THE POINTER
        if (state.armedId && state.hoverPoint) {
            const pin = Na__FurnTool__PinOf(state.armedId);
            if (pin) {
                Na__FurnTool__PaintFoot(pen, pin, Na__FurnLayer__InsertionForCentre(pin, state.hoverPoint, 0), 0, dashed);
                pen.dot([state.hoverPoint.x, state.hoverPoint.y, state.hoverPoint.z], ring.Furnishings__Ring__FootDotPx, ring.Furnishings__Ring__Stroke);
            }
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Tool on the Model
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | What the Tool Host Is Handed
    // ------------------------------------------------------------
    const Na__FurnTool__Tool = {
        name : 'furnishings',

        // A PRESS | On the turn handle or a piece it is ours, and the orbit stands down. Anywhere else it orbits.
        onPress(event) {
            const state = Na__FurnTool__State;
            if (Na__EntPopup__IsOpen()) return false;
            if (state.armedId || state.carry) return false;
            if (state.selectedUid && Na__FurnTool__OnHandle(event)) {
                const item = Na__FurnTool__SelectedItem();
                const pin = Na__FurnTool__PinOf(item.Furnishings__Item__AssetId);
                const turn = Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg);
                state.turn = { uid : item.Furnishings__Item__Uid, pin, rotationDeg : turn, centre : Na__FurnLayer__CentreWorld(pin, item.Furnishings__Item__PositionMm, turn) };
                Na__FurnTool__SetCursor();
                return true;
            }
            const uid = Na__FurnTool__PieceAt(event);
            if (!uid) return false;
            const ray = Na__VegPick__RayAt(event.clientX, event.clientY);
            const layer = Na__FurnRun__GetLayer();
            const hit = ray && layer ? layer.pick(ray, '') : null;
            state.press = { uid, x : event.clientX, y : event.clientY, at : hit ? hit.point : null };
            state.selectedUid = uid;
            if (state.hooks.onPicked) state.hooks.onPicked();
            Na__FurnTool__Say();
            return true;
        },

        onDrag(event) {
            const state = Na__FurnTool__State;
            if (state.turn) {
                Na__FurnTool__FollowTurn(event);
                return;
            }
            if (state.press && !state.carry) {
                if (state.press.started) return;                               // <-- The carry is being set up: its first follow comes with it
                const away = Math.hypot(event.clientX - state.press.x, event.clientY - state.press.y);
                if (away < Na__FurnTool__Dev().Furnishings__DevTools__DragThresholdPx) return;
                const item = Na__FurnData__FindItem(Na__FurnRun__GetSceneData(), state.press.uid);
                const at = state.press.at;
                state.press.started = true;
                if (item) Na__FurnTool__CarryItem(item, 'drag', at).then(() => Na__FurnTool__FollowPointer(event));
                return;
            }
            if (state.carry) Na__FurnTool__FollowPointer(event);
        },

        onRelease() {
            const state = Na__FurnTool__State;
            state.press = null;
            if (state.turn) {
                Na__FurnTool__EndTurn();
                return;
            }
            if (state.carry) Na__FurnTool__LandCarry();
        },

        // A CLICK THAT TOOK NO PIECE | It lands what is carried, drops what is armed, or lets go
        onClick(event) {
            const state = Na__FurnTool__State;
            if (state.carry && state.carry.mode === 'key') {
                Na__FurnTool__FollowPointer(event);
                Na__FurnTool__LandCarry();
                return;
            }
            if (state.armedId) {
                const spot = Na__FurnTool__SpotAt(event, null, '');
                if (!spot) {
                    Na__FurnShell__Toast(Na__FurnTool__NOT_UP, true);
                    return;
                }
                Na__FurnTool__AddItem(state.armedId, spot, 0);
                return;
            }
            if (state.selectedUid) Na__FurnTool__Select('');
        },

        // THE POINTER MOVING | At most once per HoverMs, and always for where it came to rest
        onHover(event) {
            const state = Na__FurnTool__State;
            const wait = Na__FurnTool__Dev().Furnishings__DevTools__HoverMs - (performance.now() - state.hoverAt);
            window.clearTimeout(state.hoverTimer);
            if (wait > 0) {
                const held = { clientX : event.clientX, clientY : event.clientY, altKey : event.altKey };
                state.hoverTimer = window.setTimeout(() => {
                    if (state.running && Na__FurnTool__HasTheClicks()) Na__FurnTool__Tool.onHover(held);
                }, wait);
                return;
            }
            state.hoverAt = performance.now();
            if (state.carry && state.carry.mode === 'key') {
                Na__FurnTool__FollowPointer(event);
                return;
            }
            if (state.armedId) {
                state.hoverPoint = Na__FurnTool__SpotAt(event, null, '');
                Na__VegTools__Repaint();
                return;
            }
            const uid = Na__FurnTool__PieceAt(event);
            if (uid !== state.hoverUid) {
                state.hoverUid = uid;
                Na__FurnTool__SetCursor();
                Na__VegTools__Repaint();
            }
        },

        onKey(event) {
            const state = Na__FurnTool__State;
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Cancel)) {
                if (state.carry) { Na__FurnTool__CancelCarry(); return true; }
                if (state.armedId) { Na__FurnTool__ArmCard(state.armedId); return true; }
                if (state.selectedUid) { Na__FurnTool__Select(''); return true; }
                return false;
            }
            if (!state.selectedUid || state.carry || state.turn) return false;
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Delete)) {
                Na__FurnTool__RemoveSelected();
                return true;
            }
            const turnBack = Na__ModelKeys__Matches(event, 'TurnBack');                     // <-- Shift + R, ValeVision's own tool key
            if (turnBack || Na__ModelKeys__Matches(event, 'Turn')) {                       // <-- R
                const step = Na__FurnTool__Dev().Furnishings__DevTools__TurnKeyDeg;
                Na__FurnTool__TurnSelected(turnBack ? -step : step);
                return true;
            }
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Move)) {
                Na__FurnTool__CarrySelected();
                return true;
            }
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Duplicate)) {
                Na__FurnTool__CopySelected();
                return true;
            }
            return false;
        },

        paint(pen) {
            Na__FurnTool__Paint(pen);
        },

        onDisarm() {
            const state = Na__FurnTool__State;
            if (state.carry) Na__FurnTool__CancelCarry();
            if (state.turn) { state.turn = null; Na__FurnRun__SyncItems(); }
            state.hoverUid = '';
            Na__FurnTool__SetCursor();
        }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Starting and Stopping
// -----------------------------------------------------------------------------

    // FUNCTION | The Panel Has Opened: the Tool Goes on the Model
    // ------------------------------------------------------------
    async function Na__FurnTool__Start(context, hooks) {
        const state = Na__FurnTool__State;
        await Na__VegTools__Prepare(context);
        state.context = context;
        state.hooks   = hooks || {};
        state.running = true;
        Na__FurnRun__SetEditing(true);                                         // <-- Frozen pieces appear as faded ghosts while the panel is open
        Na__FurnTool__EnsureGizmo();
        Na__VegTools__SetFallback(Na__FurnTool__Tool);
        if (!Na__VegTools__Current()) Na__VegTools__Arm(Na__FurnTool__Tool);
        const canvas = context.renderer.domElement;
        canvas.addEventListener('pointerdown', Na__FurnTool__OnRightDown);
        canvas.addEventListener('contextmenu', Na__FurnTool__OnContextMenu);
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // FUNCTION | The Panel Has Closed: the Model Behaves as Normal Again
    // ------------------------------------------------------------
    function Na__FurnTool__Stop() {
        const state = Na__FurnTool__State;
        if (!state.running) return;
        state.running = false;
        window.clearTimeout(state.hoverTimer);
        Na__EntPopup__Close();
        Na__FurnTool__RemoveGizmo();
        Na__FurnRun__SetEditing(false);                                        // <-- Frozen pieces disappear completely once the panel closes
        const canvas = state.context.renderer.domElement;
        canvas.removeEventListener('pointerdown', Na__FurnTool__OnRightDown);
        canvas.removeEventListener('contextmenu', Na__FurnTool__OnContextMenu);
        Na__VegTools__SetFallback(null);
        const layer = Na__FurnRun__GetLayer();
        if (layer) { layer.clearPreview(); layer.setHiddenUid(''); }
        state.armedId = '';
        state.selectedUid = '';
        state.hoverUid = '';
        state.hoverPoint = null;
        state.turn = null;
        state.hooks = {};
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Place Tool API
    // ------------------------------------------------------------
    export {
        Na__FurnTool__Start,
        Na__FurnTool__Stop,
        Na__FurnTool__Select,
        Na__FurnTool__SelectedItem,
        Na__FurnTool__ArmCard,
        Na__FurnTool__ArmedId,
        Na__FurnTool__BeginCardDrag,
        Na__FurnTool__MoveCardDrag,
        Na__FurnTool__EndCardDrag,
        Na__FurnTool__CarrySelected,
        Na__FurnTool__CopySelected,
        Na__FurnTool__TurnSelected,
        Na__FurnTool__RemoveSelected,
        Na__FurnTool__SwapSelected,
        Na__FurnTool__ToggleHidden
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
