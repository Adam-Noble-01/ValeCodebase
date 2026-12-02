// =============================================================================
// VALEVISION DETAIL LIBRARY - AUTHORING STUDIO & SAVE THUMBNAIL
// =============================================================================
//
// FILE       : Na__DetailLibrary__AuthoringStudio__.js
// NAMESPACE  : Na__DlAuthor
// MODULE     : Feature - AuthoringStudio & SaveThumbnail (Management/AppAdmin)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Enable Vale Managers and AppAdmins (and MCP tools) to capture
//              4:3 WebP Gallery card thumbnails, manage SSOT Approval Status,
//              save camera scenes with joint poses, and place 3D callout pins
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Detail Library v0.5.1 (the UI upgrade)
// - The authoring heading has its icon; the status list has the Approved
//   seal in front; Save Thumbnail, Save View and Place Callout are icon
//   buttons with tips (their words are their aria-labels); Save Standard
//   keeps its words, with its icon, larger and on the right. Adam,
//   02-Dec-2026: "this app is visually absoltely poor, let create a bunch of
//   good graphical icons and ui elements for this app and upgrade it".
// 02-Dec-2026 - Detail Library v0.7.4 (Interactive Annotations)
// - Place Callout (key N) arms the interactive annotation editor
//   (42__Feature__InteractiveAnnotations) instead of two window.prompts; a
//   save through PersistRecord (Save Standard, Save View) tells the editor
//   which annotations it wrote, so its unsaved state clears. Adam,
//   02-Dec-2026: "make a more interactive annotation adding and editing
//   system".
//
// =============================================================================

import { Na__DlApi__RequestJson, Na__DlApi__ShowToast } from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import { Na__DlCoords__MetresToThreeMm } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import {
    Na__DlEngine__State,
    Na__DlEngine__CaptureCardThumbnailWebp,
    Na__DlEngine__CaptureSceneThumbnailWebp
} from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';
import { Na__DlKinematics__GetSnapshot } from '../25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js';
import { Na__DlTools3d__State, Na__DlTools3d__RebuildCalloutDom } from '../41__System__CrossSectionCut/Na__DetailLibrary__SectionMeasureCallouts__.js';
import { Na__DlIcon__Put, Na__DlIcon__Lead, Na__DlIcon__Make } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';
import { Na__DlAnno__ArmAdd, Na__DlAnno__NoteRecordSaved } from '../42__Feature__InteractiveAnnotations/Na__DetailLibrary__AnnotationEditor__.js';


// -----------------------------------------------------------------------------
// REGION | Save 4:3 Gallery Card Thumbnail (Decision D09)
// -----------------------------------------------------------------------------

    // FUNCTION | Capture Current 3D View as 4:3 WebP Card Thumbnail & Persist via API
    // ------------------------------------------------------------
    async function Na__DlAuthor__SaveCurrentThumbnail(valeId, onThumbnailSaved, widthPx) {
        const outW    = Number.isFinite(widthPx) ? widthPx : 1200;
        const dataUrl = Na__DlEngine__CaptureCardThumbnailWebp(outW);
        if (!dataUrl) {
            Na__DlApi__ShowToast('3D viewport not ready for thumbnail capture.', true);
            return null;
        }

        const res = await Na__DlApi__RequestJson('library/' + encodeURIComponent(valeId) + '/thumbnail', {
            method : 'POST',
            body   : { dataUrl : dataUrl }
        });

        Na__DlApi__ShowToast('Saved 4:3 Gallery thumbnail for ' + valeId + '.');
        if (typeof onThumbnailSaved === 'function') {
            onThumbnailSaved(res.thumbnailUrl);
        }
        return res.thumbnailUrl;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Authoring Panel Section Renderer (Management / AppAdmin Only)
// -----------------------------------------------------------------------------

    // FUNCTION | Render Authoring Controls Into Accordion Body (or Legacy Section)
    // ------------------------------------------------------------
    function Na__DlAuthor__RenderPanelBody(hostEl, sceneCtx, callbacks) {
        if (!hostEl || !sceneCtx || !sceneCtx.bundle) return;
        hostEl.innerHTML = '';

        const bundle  = sceneCtx.bundle;
        const valeId  = bundle.detailId;
        const record  = bundle.record;
        const cbs     = callbacks || {};

        const identKey = record.DetailAssembly__Record__Identity
            ? 'DetailAssembly__Record__Identity'
            : (record.DetailAsset__Record__Identity ? 'DetailAsset__Record__Identity' : 'DetailFamily__Record__Identity');
        const ident = record[identKey] || {};

        // 1. SSOT Approval Status Selector
        const statusLabel = document.createElement('label');
        statusLabel.className = 'na-dl-field';
        statusLabel.innerHTML = '<span>Governance Status</span>';

        const statusSel = document.createElement('select');
        statusSel.className = 'na-dl-select';
        ['Draft', 'Under Review', 'Approved Standard', 'Superseded'].forEach((st) => {
            const o = document.createElement('option');
            o.value       = st;
            o.textContent = st;
            if (ident.Identity__Status === st) o.selected = true;
            statusSel.appendChild(o);
        });
        const statusField = document.createElement('div');
        statusField.className = 'na-dl-icon-field';
        const seal = Na__DlIcon__Make('Approved', '');
        seal.classList.add('na-dl-icon--lead');
        statusField.append(seal, statusSel);
        statusLabel.appendChild(statusField);
        hostEl.appendChild(statusLabel);

        // 2. Action Buttons: Save Thumbnail, Add Current View Scene, Place Callout Pin, Save Record
        const btnGrid = document.createElement('div');
        btnGrid.className = 'na-dl-icon-row na-dl-author-actions';

        const iconBtn = (btn, icon, word, help) => {
            Na__DlIcon__Put(btn, icon, word);
            btn.setAttribute('aria-label', word);
            Na__DlTip__Attach(btn, { Title : word, Help : help });
            return btn;
        };

        const thumbBtn = document.createElement('button');
        thumbBtn.type      = 'button';
        thumbBtn.className = 'na-dl-btn';
        iconBtn(thumbBtn, 'SaveThumbnail', 'Save Thumbnail', 'Capture the current 3D view as the 4:3 Gallery card WebP image.');
        thumbBtn.addEventListener('click', async () => {
            try {
                await Na__DlAuthor__SaveCurrentThumbnail(valeId, cbs.onIndexChanged);
            } catch (err) {
                Na__DlApi__ShowToast(err.message, true);
            }
        });

        const addSceneBtn = document.createElement('button');
        addSceneBtn.type      = 'button';
        addSceneBtn.className = 'na-dl-btn';
        iconBtn(addSceneBtn, 'SaveView', 'Save View', 'Save the camera, casement pose and explode factor as a new view preset.');
        addSceneBtn.addEventListener('click', async () => {
            if (!record.DetailAssembly__Record__Scenes) {
                Na__DlApi__ShowToast('Camera scenes apply to Assembly Detail Maquettes.', true);
                return;
            }
            const label = window.prompt('Name for this saved 3D camera & casement pose:', 'Detail View ' + (record.DetailAssembly__Record__Scenes.length + 1));
            if (!label) return;

            const snap       = Na__DlKinematics__GetSnapshot();
            const poses      = {};
            snap.joints.forEach((j) => { poses[j.id] = j.currentValue; });
            const newSceneId = 'SCN-' + Date.now().toString(36).toUpperCase();
            const sceneThumb = Na__DlEngine__CaptureSceneThumbnailWebp(420);

            const newSceneRec = {
                Scene__Id         : newSceneId,
                Scene__Label      : label.trim(),
                Scene__PositionMm : Na__DlCoords__MetresToThreeMm(Na__DlEngine__State.camera.position),
                Scene__TargetMm   : Na__DlCoords__MetresToThreeMm(Na__DlEngine__State.controls.target),
                Scene__FovDeg     : Math.round(Na__DlEngine__State.camera.fov * 10) / 10,
                Scene__JointPoses : poses,
                Scene__Explode    : snap.explodeFactor
            };
            record.DetailAssembly__Record__Scenes.push(newSceneRec);

            await Na__DlAuthor__PersistRecord(valeId, record, statusSel.value, null);
            if (sceneThumb) {
                try {
                    const tRes = await Na__DlApi__RequestJson(
                        'library/' + encodeURIComponent(valeId) + '/scene-thumbnail/' + encodeURIComponent(newSceneId),
                        { method : 'POST', body : { dataUrl : sceneThumb } }
                    );
                    if (tRes && tRes.thumbnailUrl) newSceneRec.Scene__ThumbnailUrl = tRes.thumbnailUrl;
                } catch (e) { /* keep live render fallback */ }
            }
            if (cbs && typeof cbs.onRecordSaved === 'function') {
                cbs.onRecordSaved();
            }
        });

        const addPinBtn = document.createElement('button');
        addPinBtn.type      = 'button';
        addPinBtn.className = 'na-dl-btn';
        iconBtn(addPinBtn, 'PlaceCallout', 'Place Callout', 'Click a part to drop a numbered leader, then type its title.');
        Na__DlTip__Attach(addPinBtn, { Title : 'Place Callout', Key : 'N', Help : 'Click a part to drop a numbered leader, then type its title.' });
        addPinBtn.addEventListener('click', () => {
            Na__DlAnno__ArmAdd();                                               // <-- The interactive annotation editor (42) places, edits and saves
        });

        const saveRecBtn = document.createElement('button');
        saveRecBtn.type        = 'button';
        saveRecBtn.className   = 'na-dl-btn na-dl-btn--primary na-dl-btn--main';
        saveRecBtn.textContent = 'Save Standard';
        Na__DlIcon__Lead(saveRecBtn, 'SaveStandard');
        Na__DlTip__Attach(saveRecBtn, { Title : 'Save Standard', Help : 'Save this standard with its governance status, views and callouts.' });
        saveRecBtn.addEventListener('click', async () => {
            await Na__DlAuthor__PersistRecord(valeId, record, statusSel.value, cbs);
        });

        btnGrid.append(thumbBtn, addSceneBtn, addPinBtn, saveRecBtn);
        hostEl.appendChild(btnGrid);
    }

    function Na__DlAuthor__RenderPanelSection(hostEl, sceneCtx, callbacks) {
        if (!hostEl || !sceneCtx || !sceneCtx.bundle) return;
        hostEl.innerHTML = '';
        const h = document.createElement('h4');
        h.className = 'na-dl-panel-heading na-dl-panel-heading--icon';
        const hWords = document.createElement('span');
        hWords.className   = 'na-dl-panel-heading__words';
        hWords.textContent = 'Admin & Standards Authoring';
        h.appendChild(hWords);
        Na__DlIcon__Lead(h, 'AdminAuthoring');
        hostEl.appendChild(h);
        const body = document.createElement('div');
        Na__DlAuthor__RenderPanelBody(body, sceneCtx, callbacks);
        hostEl.appendChild(body);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Persist Edited Record Through API
    // ------------------------------------------------------------
    async function Na__DlAuthor__PersistRecord(valeId, record, newStatus, callbacks) {
        for (const k of ['DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity', 'DetailFamily__Record__Identity']) {
            if (record[k]) record[k].Identity__Status = newStatus;
        }
        const postedCallouts = record.DetailAssembly__Record__Callouts;           // <-- The annotations this save writes
        try {
            await Na__DlApi__RequestJson('library/item/' + encodeURIComponent(valeId), {
                method : 'POST',
                body   : { record : record }
            });
            if (Array.isArray(postedCallouts)) Na__DlAnno__NoteRecordSaved(valeId, postedCallouts);
            Na__DlApi__ShowToast('Saved ' + valeId + ' (' + newStatus + ').');
            if (callbacks && typeof callbacks.onRecordSaved === 'function') {
                callbacks.onRecordSaved();
            }
        } catch (err) {
            Na__DlApi__ShowToast(err.message, true);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlAuthor__SaveCurrentThumbnail,
        Na__DlAuthor__RenderPanelBody,
        Na__DlAuthor__RenderPanelSection
    };

// endregion -------------------------------------------------------------------
