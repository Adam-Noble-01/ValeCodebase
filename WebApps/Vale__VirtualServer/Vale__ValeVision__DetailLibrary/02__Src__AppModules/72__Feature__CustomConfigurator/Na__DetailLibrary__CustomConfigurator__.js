// =============================================================================
// VALEVISION DETAIL LIBRARY - CUSTOM CONFIGURATOR MODE (3D STAGE DRAWER)
// =============================================================================
//
// FILE       : Na__DetailLibrary__CustomConfigurator__.js
// NAMESPACE  : Na__DlConfigurator
// MODULE     : Feature - CustomConfigurator
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Interactive 3D Custom Configurator panel allowing Vale staff to
//              add or remove astragal glaze bars, pick Georgian/Regency presets,
//              adjust overall window dimensions and finishes, and save project
//              specific Client Demonstrations with baked 4:3 WebP thumbnails
// CREATED    : 01-Dec-2026
//
// =============================================================================

import { Na__DlApi__RequestJson, Na__DlApi__ShowToast } from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import { Na__DlEngine__CaptureCardThumbnailWebp } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';
import {
    Na__DlParametric__HasConfigurator,
    Na__DlParametric__DefaultParams,
    Na__DlParametric__NormaliseParams,
    Na__DlParametric__SummarizeParams
} from './Na__DetailLibrary__ParametricBuilder__.js';


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    const Na__DlConfigurator__State = {
        hostEl          : null,
        baseValeId      : null,
        baseAssemblyDoc : null,
        activeDemo      : null,                                                 // <-- Summary object when editing/viewing a saved DMO-*
        currentParams   : {},
        isDirty         : false,
        isSaving        : false,
        formDraft       : {
            projectCode : '',
            clientName  : '',
            title       : '',
            notes       : ''
        },
        onParamsChange  : null,                                                 // <-- async (newParams) => rebuilds 3D scene preserving pose
        onDemoSaved     : null,                                                 // <-- (savedDemo, openShareAfter) => updates route & share modal
        onClose         : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialisation & Binding
// -----------------------------------------------------------------------------

    // FUNCTION | Initialise Custom Configurator Drawer
    // ------------------------------------------------------------
    function Na__DlConfigurator__Initialize(hostEl, callbacks) {
        const cb = callbacks || {};
        Na__DlConfigurator__State.hostEl         = hostEl;
        Na__DlConfigurator__State.onParamsChange = cb.onParamsChange || null;
        Na__DlConfigurator__State.onDemoSaved    = cb.onDemoSaved || null;
        Na__DlConfigurator__State.onClose        = cb.onClose || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Bind Loaded Detail Bundle & Optional Custom Demo Context
    // ------------------------------------------------------------
    function Na__DlConfigurator__BindDetail(valeId, rawAssemblyDoc, customDemo, overrideParams) {
        Na__DlConfigurator__State.baseValeId      = valeId;
        Na__DlConfigurator__State.baseAssemblyDoc = rawAssemblyDoc || null;
        Na__DlConfigurator__State.activeDemo      = customDemo || null;
        Na__DlConfigurator__State.isDirty         = false;

        if (!Na__DlParametric__HasConfigurator(rawAssemblyDoc)) {
            Na__DlConfigurator__State.currentParams = {};
            if (Na__DlConfigurator__State.hostEl) {
                Na__DlConfigurator__State.hostEl.hidden = true;
                Na__DlConfigurator__State.hostEl.innerHTML = '';
            }
            return;
        }

        const seedParams = overrideParams || (customDemo && customDemo.parameters) || Na__DlParametric__DefaultParams(rawAssemblyDoc);
        Na__DlConfigurator__State.currentParams = Na__DlParametric__NormaliseParams(rawAssemblyDoc, seedParams);

        Na__DlConfigurator__State.formDraft = {
            projectCode : (customDemo && customDemo.projectCode) || '',
            clientName  : (customDemo && customDemo.clientName) || '',
            title       : (customDemo && customDemo.title) || '',
            notes       : (customDemo && customDemo.notes) || ''
        };

        Na__DlConfigurator__Render();
    }
    // ------------------------------------------------------------


    // FUNCTION | Read Current Parameter Snapshot (Used by Share & MCP Bridge)
    // ------------------------------------------------------------
    function Na__DlConfigurator__GetSnapshot() {
        const st = Na__DlConfigurator__State;
        return {
            supported        : Na__DlParametric__HasConfigurator(st.baseAssemblyDoc),
            isOpen           : Boolean(st.hostEl && !st.hostEl.hidden),
            isDirty          : st.isDirty,
            activeDemo       : st.activeDemo ? Object.assign({}, st.activeDemo) : null,
            parameters       : Object.assign({}, st.currentParams),
            parameterSummary : Na__DlParametric__SummarizeParams(st.currentParams)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Parameter Patch Programmatically (Presets, UI, or MCP)
    // ------------------------------------------------------------
    async function Na__DlConfigurator__ApplyPatch(patchObj, markDirty) {
        const st = Na__DlConfigurator__State;
        if (!Na__DlParametric__HasConfigurator(st.baseAssemblyDoc)) return null;

        const merged = Object.assign({}, st.currentParams, patchObj || {});
        st.currentParams = Na__DlParametric__NormaliseParams(st.baseAssemblyDoc, merged);
        if (markDirty !== false) st.isDirty = true;

        Na__DlConfigurator__Render();

        if (typeof st.onParamsChange === 'function') {
            await st.onParamsChange(Object.assign({}, st.currentParams));
        }
        return Na__DlConfigurator__GetSnapshot();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Save Demonstration Workflow
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Save Current Custom Arrangement as New or Updated Demo
    // ------------------------------------------------------------
    async function Na__DlConfigurator__SaveDemo(saveAsNew, openShareModalAfter) {
        const st = Na__DlConfigurator__State;
        if (st.isSaving || !st.baseValeId) return null;

        st.isSaving = true;
        Na__DlConfigurator__Render();

        try {
            const thumbDataUrl = Na__DlEngine__CaptureCardThumbnailWebp(960);
            const ident        = (st.baseAssemblyDoc && st.baseAssemblyDoc.DetailAssembly__Record__Identity) || {};
            const summaryTxt   = Na__DlParametric__SummarizeParams(st.currentParams);
            const autoTitle    = st.formDraft.title.trim()
                || ((st.formDraft.clientName.trim() || st.formDraft.projectCode.trim() || 'Custom') + ' - ' + summaryTxt.split(' · ')[0]);

            const payload = {
                demoId       : (!saveAsNew && st.activeDemo && st.activeDemo.demoId) ? st.activeDemo.demoId : '',
                baseValeId   : st.baseValeId,
                projectCode  : st.formDraft.projectCode.trim(),
                clientName   : st.formDraft.clientName.trim(),
                title        : autoTitle,
                notes        : st.formDraft.notes.trim(),
                parameters   : Object.assign({}, st.currentParams),
                imageDataUrl : thumbDataUrl || ''
            };

            const res = await Na__DlApi__RequestJson('demos', {
                method : 'POST',
                body   : payload
            });

            st.activeDemo = res.demo;
            st.isDirty    = false;
            st.formDraft.title = res.demo.title || autoTitle;

            Na__DlApi__ShowToast('Saved demonstration ' + res.demo.demoId + '.');

            if (typeof st.onDemoSaved === 'function') {
                await st.onDemoSaved(res.demo, Boolean(openShareModalAfter));
            }
            return res.demo;
        } catch (err) {
            Na__DlApi__ShowToast(err.message || 'Failed to save custom demonstration.', true);
            return null;
        } finally {
            st.isSaving = false;
            Na__DlConfigurator__Render();
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Drawer UI Rendering
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build +/- Integer Stepper + Slider Control Row
    // ------------------------------------------------------------
    function Na__DlConfigurator__BuildIntegerControl(paramDef, currentVal) {
        const wrap = document.createElement('div');
        wrap.className = 'na-dl-cfg-field';

        const top = document.createElement('div');
        top.className = 'na-dl-cfg-field__top';

        const lbl = document.createElement('span');
        lbl.className   = 'na-dl-cfg-field__label';
        lbl.textContent = paramDef.Param__Label || paramDef.Param__Key;

        const min  = Number.isFinite(paramDef.Param__Min) ? paramDef.Param__Min : 0;
        const max  = Number.isFinite(paramDef.Param__Max) ? paramDef.Param__Max : 10;
        const step = Number.isFinite(paramDef.Param__Step) ? paramDef.Param__Step : 1;
        const unit = paramDef.Param__Key.endsWith('Mm') ? ' mm' : '';

        const stepper = document.createElement('div');
        stepper.className = 'na-dl-cfg-stepper';

        const minusBtn = document.createElement('button');
        minusBtn.type        = 'button';
        minusBtn.className   = 'na-dl-cfg-step-btn';
        minusBtn.textContent = '-';
        minusBtn.disabled    = currentVal <= min;
        minusBtn.title       = 'Decrease ' + (paramDef.Param__Label || '');
        minusBtn.addEventListener('click', () => {
            const next = Math.max(min, currentVal - step);
            Na__DlConfigurator__ApplyPatch({ [paramDef.Param__Key] : next }, true);
        });

        const valBadge = document.createElement('span');
        valBadge.className   = 'na-dl-cfg-step-val';
        valBadge.textContent = String(currentVal) + unit;

        const plusBtn = document.createElement('button');
        plusBtn.type        = 'button';
        plusBtn.className   = 'na-dl-cfg-step-btn';
        plusBtn.textContent = '+';
        plusBtn.disabled    = currentVal >= max;
        plusBtn.title       = 'Increase ' + (paramDef.Param__Label || '');
        plusBtn.addEventListener('click', () => {
            const next = Math.min(max, currentVal + step);
            Na__DlConfigurator__ApplyPatch({ [paramDef.Param__Key] : next }, true);
        });

        stepper.append(minusBtn, valBadge, plusBtn);
        top.append(lbl, stepper);

        const rng = document.createElement('input');
        rng.type      = 'range';
        rng.className = 'na-dl-cfg-range';
        rng.min       = String(min);
        rng.max       = String(max);
        rng.step      = String(step);
        rng.value     = String(currentVal);
        rng.dataset.cfgParamKey = paramDef.Param__Key;
        rng.addEventListener('change', (ev) => {
            Na__DlConfigurator__ApplyPatch({ [paramDef.Param__Key] : Number(ev.target.value) }, true);
        });
        rng.addEventListener('input', (ev) => {
            valBadge.textContent = String(ev.target.value) + unit;
        });

        wrap.append(top, rng);
        return wrap;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Select Dropdown Control Row
    // ------------------------------------------------------------
    function Na__DlConfigurator__BuildSelectControl(paramDef, currentVal) {
        const wrap = document.createElement('label');
        wrap.className = 'na-dl-cfg-field';

        const lbl = document.createElement('span');
        lbl.className   = 'na-dl-cfg-field__label';
        lbl.textContent = paramDef.Param__Label || paramDef.Param__Key;

        const sel = document.createElement('select');
        sel.className = 'na-dl-select';
        sel.dataset.cfgParamKey = paramDef.Param__Key;

        (paramDef.Param__Options || []).forEach((opt) => {
            const o = document.createElement('option');
            o.value       = String(opt.Value);
            o.textContent = opt.Label || String(opt.Value);
            if (String(opt.Value) === String(currentVal)) o.selected = true;
            sel.appendChild(o);
        });

        sel.addEventListener('change', (ev) => {
            const raw = ev.target.value;
            const val = paramDef.Param__Kind === 'select_number' ? Number(raw) : raw;
            Na__DlConfigurator__ApplyPatch({ [paramDef.Param__Key] : val }, true);
        });

        wrap.append(lbl, sel);
        return wrap;
    }
    // ------------------------------------------------------------


    // FUNCTION | Render Complete Custom Configurator Drawer DOM
    // ------------------------------------------------------------
    function Na__DlConfigurator__Render() {
        const st   = Na__DlConfigurator__State;
        const host = st.hostEl;
        if (!host) return;
        host.innerHTML = '';

        if (!Na__DlParametric__HasConfigurator(st.baseAssemblyDoc)) return;

        const cfg     = st.baseAssemblyDoc.DetailAssembly__Record__Configurator || {};
        const presets = cfg.Configurator__Presets || [];
        const pDefs   = cfg.Configurator__Parameters || [];
        const params  = st.currentParams;

        // 1. Drawer Header Bar
        const bar = document.createElement('div');
        bar.className = 'na-dl-outliner__bar';

        const titleWrap = document.createElement('div');
        titleWrap.style.display       = 'flex';
        titleWrap.style.flexDirection = 'column';
        titleWrap.style.gap           = '2px';

        const title = document.createElement('span');
        title.className   = 'na-dl-outliner__title';
        title.textContent = 'Custom Configurator Mode';

        const sub = document.createElement('span');
        sub.style.fontSize = '11px';
        sub.style.color    = '#64748b';
        sub.textContent    = st.activeDemo
            ? ('Editing ' + st.activeDemo.demoId + (st.isDirty ? ' (Unsaved edits)' : ''))
            : ('Deriving custom arrangement from SSOT ' + st.baseValeId);

        titleWrap.append(title, sub);

        const hdrActions = document.createElement('div');
        hdrActions.style.display = 'flex';
        hdrActions.style.gap     = '6px';

        const resetBtn = document.createElement('button');
        resetBtn.type          = 'button';
        resetBtn.className     = 'na-dl-btn';
        resetBtn.style.height  = '28px';
        resetBtn.style.fontSize = '11.5px';
        resetBtn.textContent   = 'Reset SSOT';
        resetBtn.title         = 'Restore unmodified standard parameters';
        resetBtn.addEventListener('click', () => {
            const defs = Na__DlParametric__DefaultParams(st.baseAssemblyDoc);
            Na__DlConfigurator__ApplyPatch(defs, Boolean(st.activeDemo));
        });

        const closeBtn = document.createElement('button');
        closeBtn.type          = 'button';
        closeBtn.className     = 'na-dl-btn';
        closeBtn.style.height  = '28px';
        closeBtn.style.fontSize = '11.5px';
        closeBtn.textContent   = 'Hide';
        closeBtn.addEventListener('click', () => {
            host.hidden = true;
            if (typeof st.onClose === 'function') st.onClose();
        });

        hdrActions.append(resetBtn, closeBtn);
        bar.append(titleWrap, hdrActions);
        host.appendChild(bar);

        // Scrollable Body
        const body = document.createElement('div');
        body.className = 'na-dl-cfg-body';

        // Summary Banner
        const summaryBanner = document.createElement('div');
        summaryBanner.className   = 'na-dl-cfg-summary';
        summaryBanner.textContent = Na__DlParametric__SummarizeParams(params);
        body.appendChild(summaryBanner);

        // 2. Quick Glaze Bar Presets
        if (presets.length > 0) {
            const preSec = document.createElement('div');
            preSec.className = 'na-dl-panel-section';
            preSec.innerHTML = '<h4 class="na-dl-panel-heading">Quick Glaze Bar Presets</h4>';

            const preGrid = document.createElement('div');
            preGrid.className = 'na-dl-cfg-presets';

            presets.forEach((pr) => {
                const prParams = pr.Preset__Params || {};
                const isMatch  = Object.keys(prParams).every((k) => String(params[k]) === String(prParams[k]));

                const b = document.createElement('button');
                b.type          = 'button';
                b.className     = 'na-dl-cfg-preset-btn' + (isMatch ? ' is-active' : '');
                b.dataset.presetId = pr.Preset__Id;
                b.textContent   = pr.Preset__Label || pr.Preset__Id;
                b.addEventListener('click', () => {
                    Na__DlConfigurator__ApplyPatch(prParams, true);
                });
                preGrid.appendChild(b);
            });

            preSec.appendChild(preGrid);
            body.appendChild(preSec);
        }

        // 3. Glaze Bar Divisions & Sightlines
        const glazeKeys = new Set(['GlazeBarPattern', 'VerticalBars', 'HorizontalBars', 'MarginalOffsetMm', 'GlazeBarWidthMm']);
        const glazeSec  = document.createElement('div');
        glazeSec.className = 'na-dl-panel-section';
        glazeSec.innerHTML = '<h4 class="na-dl-panel-heading">Glaze Bars & Divisions</h4>';

        const glazeStack = document.createElement('div');
        glazeStack.className = 'na-dl-cfg-stack';

        pDefs.filter((d) => glazeKeys.has(d.Param__Key)).forEach((d) => {
            if (d.Param__Key === 'MarginalOffsetMm' && params.GlazeBarPattern !== 'marginal') {
                return;
            }
            const cur = params[d.Param__Key];
            if (d.Param__Kind === 'integer') {
                glazeStack.appendChild(Na__DlConfigurator__BuildIntegerControl(d, cur));
            } else {
                glazeStack.appendChild(Na__DlConfigurator__BuildSelectControl(d, cur));
            }
        });
        glazeSec.appendChild(glazeStack);
        body.appendChild(glazeSec);

        // 4. Window Proportions & Finishes
        const propSec = document.createElement('div');
        propSec.className = 'na-dl-panel-section';
        propSec.innerHTML = '<h4 class="na-dl-panel-heading">Proportions & Finishes</h4>';

        const propStack = document.createElement('div');
        propStack.className = 'na-dl-cfg-stack';

        pDefs.filter((d) => !glazeKeys.has(d.Param__Key)).forEach((d) => {
            const cur = params[d.Param__Key];
            if (d.Param__Kind === 'integer') {
                propStack.appendChild(Na__DlConfigurator__BuildIntegerControl(d, cur));
            } else {
                propStack.appendChild(Na__DlConfigurator__BuildSelectControl(d, cur));
            }
        });
        propSec.appendChild(propStack);
        body.appendChild(propSec);

        // 5. Save Project Demonstration & Client Link Generation
        const saveSec = document.createElement('div');
        saveSec.className = 'na-dl-panel-section';
        saveSec.innerHTML = '<h4 class="na-dl-panel-heading">Save Client Demonstration</h4>';

        const formStack = document.createElement('div');
        formStack.className = 'na-dl-cfg-stack';

        const row2Col = document.createElement('div');
        row2Col.style.display             = 'grid';
        row2Col.style.gridTemplateColumns = '110px 1fr';
        row2Col.style.gap                 = '8px';

        const projLbl = document.createElement('label');
        projLbl.className = 'na-dl-field';
        projLbl.innerHTML = '<span>Project Code</span>';
        const projInp = document.createElement('input');
        projInp.type        = 'text';
        projInp.id          = 'naDlCfgProjectCode';
        projInp.className   = 'na-dl-input';
        projInp.placeholder = 'e.g. 64616';
        projInp.value       = st.formDraft.projectCode;
        projInp.addEventListener('input', (ev) => { st.formDraft.projectCode = ev.target.value; });
        projLbl.appendChild(projInp);

        const cliLbl = document.createElement('label');
        cliLbl.className = 'na-dl-field';
        cliLbl.innerHTML = '<span>Client / Practice</span>';
        const cliInp = document.createElement('input');
        cliInp.type        = 'text';
        cliInp.id          = 'naDlCfgClientName';
        cliInp.className   = 'na-dl-input';
        cliInp.placeholder = 'e.g. Mr & Mrs Garnett';
        cliInp.value       = st.formDraft.clientName;
        cliInp.addEventListener('input', (ev) => { st.formDraft.clientName = ev.target.value; });
        cliLbl.appendChild(cliInp);

        row2Col.append(projLbl, cliLbl);

        const ttlLbl = document.createElement('label');
        ttlLbl.className = 'na-dl-field';
        ttlLbl.innerHTML = '<span>Demonstration Title</span>';
        const ttlInp = document.createElement('input');
        ttlInp.type        = 'text';
        ttlInp.id          = 'naDlCfgTitle';
        ttlInp.className   = 'na-dl-input';
        ttlInp.placeholder = 'e.g. Front Orangery 6-Pane Casement Arrangement';
        ttlInp.value       = st.formDraft.title;
        ttlInp.addEventListener('input', (ev) => { st.formDraft.title = ev.target.value; });
        ttlLbl.appendChild(ttlInp);

        const ntsLbl = document.createElement('label');
        ntsLbl.className = 'na-dl-field';
        ntsLbl.innerHTML = '<span>Notes (Internal)</span>';
        const ntsInp = document.createElement('input');
        ntsInp.type        = 'text';
        ntsInp.id          = 'naDlCfgNotes';
        ntsInp.className   = 'na-dl-input';
        ntsInp.placeholder = 'Optional note on glazing division or ironmongery choice';
        ntsInp.value       = st.formDraft.notes;
        ntsInp.addEventListener('input', (ev) => { st.formDraft.notes = ev.target.value; });
        ntsLbl.appendChild(ntsInp);

        const btnRow = document.createElement('div');
        btnRow.style.display  = 'flex';
        btnRow.style.flexWrap = 'wrap';
        btnRow.style.gap      = '6px';
        btnRow.style.marginTop = '4px';

        const canUpdateExisting = Boolean(st.activeDemo && st.activeDemo.demoId && st.activeDemo.canEdit !== false);

        if (canUpdateExisting) {
            const updBtn = document.createElement('button');
            updBtn.type        = 'button';
            updBtn.id          = 'naDlCfgUpdateDemoBtn';
            updBtn.className   = 'na-dl-btn';
            updBtn.style.flex  = '1';
            updBtn.disabled    = st.isSaving;
            updBtn.textContent = st.isSaving ? 'Saving...' : 'Update Demo';
            updBtn.addEventListener('click', () => Na__DlConfigurator__SaveDemo(false, false));
            btnRow.appendChild(updBtn);
        }

        const saveNewBtn = document.createElement('button');
        saveNewBtn.type        = 'button';
        saveNewBtn.id          = 'naDlCfgSaveNewDemoBtn';
        saveNewBtn.className   = 'na-dl-btn';
        saveNewBtn.style.flex  = '1';
        saveNewBtn.disabled    = st.isSaving;
        saveNewBtn.textContent = canUpdateExisting ? 'Save as New' : (st.isSaving ? 'Saving...' : 'Save Demo');
        saveNewBtn.addEventListener('click', () => Na__DlConfigurator__SaveDemo(true, false));
        btnRow.appendChild(saveNewBtn);

        const saveShareBtn = document.createElement('button');
        saveShareBtn.type        = 'button';
        saveShareBtn.id          = 'naDlCfgSaveAndShareBtn';
        saveShareBtn.className   = 'na-dl-btn na-dl-btn--primary';
        saveShareBtn.style.width = '100%';
        saveShareBtn.disabled    = st.isSaving;
        saveShareBtn.textContent = st.isSaving
            ? 'Capturing 3D & Saving...'
            : (canUpdateExisting ? 'Update & Share Client Link' : 'Save & Share Client Link');
        saveShareBtn.addEventListener('click', () => Na__DlConfigurator__SaveDemo(!canUpdateExisting, true));

        formStack.append(row2Col, ttlLbl, ntsLbl, btnRow, saveShareBtn);
        saveSec.appendChild(formStack);
        body.appendChild(saveSec);

        host.appendChild(body);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlConfigurator__State,
        Na__DlConfigurator__Initialize,
        Na__DlConfigurator__BindDetail,
        Na__DlConfigurator__GetSnapshot,
        Na__DlConfigurator__ApplyPatch,
        Na__DlConfigurator__Render
    };

// endregion -------------------------------------------------------------------
