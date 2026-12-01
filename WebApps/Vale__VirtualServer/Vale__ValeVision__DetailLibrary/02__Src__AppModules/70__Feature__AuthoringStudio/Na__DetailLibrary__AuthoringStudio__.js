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
// =============================================================================

import { Na__DlApi__RequestJson, Na__DlApi__ShowToast } from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import { Na__DlCoords__MetresToThreeMm } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import {
    Na__DlEngine__State,
    Na__DlEngine__CaptureCardThumbnailWebp
} from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';
import { Na__DlKinematics__GetSnapshot } from '../25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js';
import { Na__DlTools3d__State, Na__DlTools3d__RebuildCalloutDom } from '../41__System__CrossSectionCut/Na__DetailLibrary__SectionMeasureCallouts__.js';


// -----------------------------------------------------------------------------
// REGION | Save 4:3 Gallery Card Thumbnail (Decision D09)
// -----------------------------------------------------------------------------

    // FUNCTION | Capture Current 3D View as 4:3 WebP Card Thumbnail & Persist via API
    // ------------------------------------------------------------
    async function Na__DlAuthor__SaveCurrentThumbnail(valeId, onThumbnailSaved) {
        const dataUrl = Na__DlEngine__CaptureCardThumbnailWebp(960);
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

    // FUNCTION | Render Authoring Controls Into Right Dock Section
    // ------------------------------------------------------------
    function Na__DlAuthor__RenderPanelSection(hostEl, sceneCtx, callbacks) {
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

        const h = document.createElement('h4');
        h.className   = 'na-dl-panel-heading';
        h.textContent = 'Admin & Standards Authoring';
        hostEl.appendChild(h);

        // 1. SSOT Approval Status Selector
        const statusLabel = document.createElement('label');
        statusLabel.className = 'na-dl-field';
        statusLabel.style.marginBottom = '10px';
        statusLabel.innerHTML = '<span>SSOT Governance Status</span>';

        const statusSel = document.createElement('select');
        statusSel.className = 'na-dl-select';
        ['Draft', 'Under Review', 'Approved Standard', 'Superseded'].forEach((st) => {
            const o = document.createElement('option');
            o.value       = st;
            o.textContent = st;
            if (ident.Identity__Status === st) o.selected = true;
            statusSel.appendChild(o);
        });
        statusLabel.appendChild(statusSel);
        hostEl.appendChild(statusLabel);

        // 2. Action Buttons: Save Thumbnail, Add Current View Scene, Place Callout Pin, Save Record
        const btnGrid = document.createElement('div');
        btnGrid.style.display             = 'grid';
        btnGrid.style.gridTemplateColumns = '1fr 1fr';
        btnGrid.style.gap                 = '6px';

        const thumbBtn = document.createElement('button');
        thumbBtn.type        = 'button';
        thumbBtn.className   = 'na-dl-btn';
        thumbBtn.textContent = 'Save Thumbnail';
        thumbBtn.title       = 'Capture current 3D view as the 4:3 Gallery card WebP image';
        thumbBtn.addEventListener('click', async () => {
            try {
                await Na__DlAuthor__SaveCurrentThumbnail(valeId, cbs.onIndexChanged);
            } catch (err) {
                Na__DlApi__ShowToast(err.message, true);
            }
        });

        const addSceneBtn = document.createElement('button');
        addSceneBtn.type        = 'button';
        addSceneBtn.className   = 'na-dl-btn';
        addSceneBtn.textContent = '+ Save View';
        addSceneBtn.addEventListener('click', async () => {
            if (!record.DetailAssembly__Record__Scenes) {
                Na__DlApi__ShowToast('Camera scenes apply to Assembly Detail Maquettes.', true);
                return;
            }
            const label = window.prompt('Name for this saved 3D camera & casement pose:', 'Detail View ' + (record.DetailAssembly__Record__Scenes.length + 1));
            if (!label) return;

            const snap   = Na__DlKinematics__GetSnapshot();
            const poses  = {};
            snap.joints.forEach((j) => { poses[j.id] = j.currentValue; });

            record.DetailAssembly__Record__Scenes.push({
                Scene__Id         : 'SCN-' + Date.now().toString(36).toUpperCase(),
                Scene__Label      : label.trim(),
                Scene__PositionMm : Na__DlCoords__MetresToThreeMm(Na__DlEngine__State.camera.position),
                Scene__TargetMm   : Na__DlCoords__MetresToThreeMm(Na__DlEngine__State.controls.target),
                Scene__FovDeg     : Math.round(Na__DlEngine__State.camera.fov * 10) / 10,
                Scene__JointPoses : poses,
                Scene__Explode    : snap.explodeFactor
            });

            await Na__DlAuthor__PersistRecord(valeId, record, statusSel.value, cbs);
        });

        const addPinBtn = document.createElement('button');
        addPinBtn.type        = 'button';
        addPinBtn.className   = 'na-dl-btn';
        addPinBtn.textContent = '+ Place Callout';
        addPinBtn.addEventListener('click', () => {
            if (!record.DetailAssembly__Record__Callouts) {
                Na__DlApi__ShowToast('3D Callouts apply to Assembly Detail Maquettes.', true);
                return;
            }
            Na__DlApi__ShowToast('Click any point on the 3D detail to anchor the new callout...');
            Na__DlTools3d__State.pickPointCallback = async (suMmPoint, nodeEntry) => {
                const pinTitle = window.prompt('Callout Heading:', nodeEntry ? nodeEntry.label : 'Construction Note');
                if (!pinTitle) return;
                const pinBody = window.prompt('Callout Specification Note:', '') || '';
                const nextNum = record.DetailAssembly__Record__Callouts.length + 1;

                record.DetailAssembly__Record__Callouts.push({
                    Callout__Id            : 'CAL-' + nextNum,
                    Callout__Number        : nextNum,
                    Callout__Title         : pinTitle.trim(),
                    Callout__Body          : pinBody.trim(),
                    Callout__AnchorSuMm    : suMmPoint,
                    Callout__OffsetSuMm    : [0, -140, 110],
                    Callout__TargetNodeUid : nodeEntry ? nodeEntry.uid : null,
                    Callout__ClientVisible : true
                });
                Na__DlTools3d__RebuildCalloutDom();
                await Na__DlAuthor__PersistRecord(valeId, record, statusSel.value, cbs);
            };
        });

        const saveRecBtn = document.createElement('button');
        saveRecBtn.type        = 'button';
        saveRecBtn.className   = 'na-dl-btn na-dl-btn--primary';
        saveRecBtn.textContent = 'Save Standard';
        saveRecBtn.addEventListener('click', async () => {
            await Na__DlAuthor__PersistRecord(valeId, record, statusSel.value, cbs);
        });

        btnGrid.append(thumbBtn, addSceneBtn, addPinBtn, saveRecBtn);
        hostEl.appendChild(btnGrid);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Persist Edited Record Through API
    // ------------------------------------------------------------
    async function Na__DlAuthor__PersistRecord(valeId, record, newStatus, callbacks) {
        for (const k of ['DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity', 'DetailFamily__Record__Identity']) {
            if (record[k]) record[k].Identity__Status = newStatus;
        }
        try {
            await Na__DlApi__RequestJson('library/item/' + encodeURIComponent(valeId), {
                method : 'POST',
                body   : { record : record }
            });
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
        Na__DlAuthor__RenderPanelSection
    };

// endregion -------------------------------------------------------------------
