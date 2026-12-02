// =============================================================================
// VALEVISION DETAIL LIBRARY - CUSTOM CONFIGURATOR MODE (RIGHT PANEL TAB)
// =============================================================================
//
// FILE       : Na__DetailLibrary__CustomConfigurator__.js
// NAMESPACE  : Na__DlConfigurator
// MODULE     : Feature - CustomConfigurator
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Interactive 3D Custom Configurator tab in the Right Full-Height
//              Side Panel allowing Vale staff to adjust glaze bar presets and
//              divisions, swap joinery and MAT612..MAT617 ironmongery finishes,
//              configure stays & fasteners, resize window proportions with
//              precision numeric inputs, and save Client Demonstrations
// CREATED    : 01-Dec-2026
//
// DESCRIPTION:
// - NEST COMPLEXITY UNTIL NEEDED (v0.6.0, 02-Dec-2026):
//   Every section starts folded on init and detail load. Opening one section in
//   the Configure tab automatically folds any previously open section.
// - Long prose descriptions are replaced by Lantern-Designer-style (i) info
//   bubbles and floating tooltip cards.
// - Every slider is paired with a synchronised typable numeric input box.
//
// =============================================================================

import { Na__DlApi__RequestJson, Na__DlApi__ShowToast } from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import { Na__DlIcon__Put, Na__DlIcon__Lead } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';
import {
    Na__DlUi__InfoBubble,
    Na__DlUi__CreateAccordionSection,
    Na__DlUi__CreateSliderRow
} from '../05__UiComponents/Na__DetailLibrary__UiPrimitives__.js';
import { Na__DlEngine__CaptureCardThumbnailWebp } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';
import {
    Na__DlParametric__HasConfigurator,
    Na__DlParametric__DefaultParams,
    Na__DlParametric__NormaliseParams,
    Na__DlParametric__SummarizeParams
} from './Na__DetailLibrary__ParametricBuilder__.js';


// -----------------------------------------------------------------------------
// REGION | Module Constants & State
// -----------------------------------------------------------------------------

    const Na__DlConfigurator__IRONMONGERY_SWATCHES = Object.freeze([
        {
            id     : 'suite_default',
            label  : 'Suite Default',
            colour : 'linear-gradient(135deg, #433d37 0%, #433d37 50%, #c0ae8a 50%, #c0ae8a 100%)',
            patch  : { HardwareFinishMat : 'MAT613__Metal__Ironmongery__Bronze', StaysFinishMat : 'suite_default' }
        },
        {
            id     : 'MAT613__Metal__Ironmongery__Bronze',
            label  : 'Aged Bronze',
            colour : 'rgb(67, 61, 55)',
            patch  : { HardwareFinishMat : 'MAT613__Metal__Ironmongery__Bronze', StaysFinishMat : 'MAT613__Metal__Ironmongery__Bronze' }
        },
        {
            id     : 'MAT612__Metal__Ironmongery__Brass',
            label  : 'Unlacquered Brass',
            colour : 'rgb(192, 174, 138)',
            patch  : { HardwareFinishMat : 'MAT612__Metal__Ironmongery__Brass', StaysFinishMat : 'MAT612__Metal__Ironmongery__Brass' }
        },
        {
            id     : 'MAT614__Metal__Ironmongery__SatinNickel',
            label  : 'Satin Nickel',
            colour : 'rgb(170, 172, 176)',
            patch  : { HardwareFinishMat : 'MAT614__Metal__Ironmongery__SatinNickel', StaysFinishMat : 'MAT614__Metal__Ironmongery__SatinNickel' }
        },
        {
            id     : 'MAT615__Metal__Ironmongery__Chrome',
            label  : 'Polished Chrome',
            colour : 'rgb(205, 210, 214)',
            patch  : { HardwareFinishMat : 'MAT615__Metal__Ironmongery__Chrome', StaysFinishMat : 'MAT615__Metal__Ironmongery__Chrome' }
        },
        {
            id     : 'MAT616__Metal__Ironmongery__BrushedSteel',
            label  : 'Brushed Steel',
            colour : 'rgb(176, 181, 186)',
            patch  : { HardwareFinishMat : 'MAT616__Metal__Ironmongery__BrushedSteel', StaysFinishMat : 'MAT616__Metal__Ironmongery__BrushedSteel' }
        },
        {
            id     : 'MAT617__Metal__Ironmongery__SatinChrome',
            label  : 'Satin Chrome',
            colour : 'rgb(214, 218, 222)',
            patch  : { HardwareFinishMat : 'MAT617__Metal__Ironmongery__SatinChrome', StaysFinishMat : 'MAT617__Metal__Ironmongery__SatinChrome' }
        }
    ]);

    const Na__DlConfigurator__SHORT_FINISH = Object.freeze({
        'MAT310__Paint__ValeCard__ValeWhite'       : 'Vale White',
        'MAT311__Paint__ValeCard__Lichen'          : 'Lichen',
        'MAT312__Paint__ValeCard__Anthracite'      : 'Anthracite',
        'MAT301__Paint__FarrowAndBall__Ammonite'   : 'Ammonite',
        'MAT303__Paint__FarrowAndBall__Mizzle'     : 'Mizzle',
        'MAT304__Paint__FarrowAndBall__DownPipe'   : 'Down Pipe',
        'MAT542__Timber__Accoya'                   : 'Accoya',
        'MAT541__Timber__Sapele'                   : 'Sapele',
        'MAT613__Metal__Ironmongery__Bronze'       : 'Bronze',
        'MAT612__Metal__Ironmongery__Brass'        : 'Brass',
        'MAT614__Metal__Ironmongery__SatinNickel'  : 'Satin Nickel',
        'MAT615__Metal__Ironmongery__Chrome'       : 'Chrome',
        'MAT616__Metal__Ironmongery__BrushedSteel' : 'Brushed Steel',
        'MAT617__Metal__Ironmongery__SatinChrome'  : 'Satin Chrome'
    });

    const Na__DlConfigurator__PARAM_TIPS = Object.freeze({
        GlazeBarPattern   : 'Selects Equal Georgian grid divisions, Regency marginal border bars, or a 70% upper transom split.',
        VerticalBars      : 'Number of vertical 26mm Standard Vale Ovolo Accoya astragal glaze bars across the casement sightline.',
        HorizontalBars    : 'Number of horizontal 26mm Standard Vale Ovolo Accoya astragal glaze bars dividing the casement height.',
        MarginalOffsetMm  : 'Sightline border width in millimetres from outer glass edge to Regency marginal bar centre.',
        OverallWidthMm    : 'Structural bay width between outer frame jambs (650 to 1350 mm). Type any exact millimetre value.',
        OverallHeightMm   : 'Structural bay height from weathered cill to headbeam (650 to 1450 mm). Type any exact millimetre value.',
        FrameFinishMat    : 'Vale Paint Card or natural hardwood stain applied across frame, sash, glazing beads, and staff bead.',
        HardwareFinishMat : 'DataLib MAT612..MAT617 metallic PBR finish applied to surveyed double-let casement hinges.',
        StaysFinishMat    : 'Finish applied to interior casement stays, wedge keep, and fastener. Choose Match Hinge Finish or an independent interior metal.',
        ShowStays         : 'Fit or omit interior casement stay hardware on the sash bottom rail and staff bead.',
        StayStyle         : 'Switch between 10" or 12" Traditional Spoon-End Peg Stays and Screw-Down Sliding Stays.',
        ShowFasteners     : 'Fit or omit the closing-stile casement fastener handle and jamb wedge keep.',
        FastenerStyle     : 'Switch between the Traditional Spoon Fastener and the Locking Double-Night-Vent Fastener.'
    });

    const Na__DlConfigurator__State = {
        hostEl          : null,
        baseValeId      : null,
        baseAssemblyDoc : null,
        activeDemo      : null,
        currentParams   : {},
        isDirty         : false,
        isSaving        : false,
        formDraft       : {
            projectCode : '',
            clientName  : '',
            title       : '',
            notes       : ''
        },
        onParamsChange  : null,
        onDemoSaved     : null,
        onClose         : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialisation & Binding
// -----------------------------------------------------------------------------

    function Na__DlConfigurator__Initialize(hostEl, callbacks) {
        const cb = callbacks || {};
        Na__DlConfigurator__State.hostEl         = hostEl;
        Na__DlConfigurator__State.onParamsChange = cb.onParamsChange || null;
        Na__DlConfigurator__State.onDemoSaved    = cb.onDemoSaved || null;
        Na__DlConfigurator__State.onClose         = cb.onClose || null;
    }

    function Na__DlConfigurator__BindDetail(valeId, rawAssemblyDoc, customDemo, overrideParams) {
        Na__DlConfigurator__State.baseValeId      = valeId;
        Na__DlConfigurator__State.baseAssemblyDoc = rawAssemblyDoc || null;
        Na__DlConfigurator__State.activeDemo      = customDemo || null;
        Na__DlConfigurator__State.isDirty         = false;

        if (!Na__DlParametric__HasConfigurator(rawAssemblyDoc)) {
            Na__DlConfigurator__State.currentParams = {};
            if (Na__DlConfigurator__State.hostEl) {
                Na__DlConfigurator__State.hostEl.hidden    = true;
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

    async function Na__DlConfigurator__ApplyPatch(patchObj, markDirty) {
        const st = Na__DlConfigurator__State;
        if (!Na__DlParametric__HasConfigurator(st.baseAssemblyDoc)) return null;

        const merged     = Object.assign({}, st.currentParams, patchObj || {});
        st.currentParams = Na__DlParametric__NormaliseParams(st.baseAssemblyDoc, merged);
        if (markDirty !== false) st.isDirty = true;

        Na__DlConfigurator__Render();

        if (typeof st.onParamsChange === 'function') {
            await st.onParamsChange(Object.assign({}, st.currentParams));
        }
        return Na__DlConfigurator__GetSnapshot();
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Save Demonstration Workflow
// -----------------------------------------------------------------------------

    async function Na__DlConfigurator__SaveDemo(saveAsNew, openShareModalAfter) {
        const st = Na__DlConfigurator__State;
        if (st.isSaving || !st.baseValeId) return null;

        st.isSaving = true;
        Na__DlConfigurator__Render();

        try {
            const thumbDataUrl = Na__DlEngine__CaptureCardThumbnailWebp(960);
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

            st.activeDemo      = res.demo;
            st.isDirty         = false;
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

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Control Builders (Precision Slider+Number & Concise Select + (i))
// -----------------------------------------------------------------------------

    function Na__DlConfigurator__BuildIntegerControl(paramDef, currentVal) {
        const key    = paramDef.Param__Key;
        const isMm   = key.endsWith('Mm');
        const min    = Number.isFinite(paramDef.Param__Min) ? paramDef.Param__Min : 0;
        const max    = Number.isFinite(paramDef.Param__Max) ? paramDef.Param__Max : 10;
        const rStep  = isMm ? 5 : (Number.isFinite(paramDef.Param__Step) ? paramDef.Param__Step : 1);
        const label  = (paramDef.Param__Label || key).replace(/\s*\(mm\)\s*/i, '');

        const row = Na__DlUi__CreateSliderRow({
            label      : label,
            infoText   : Na__DlConfigurator__PARAM_TIPS[key] || '',
            min        : min,
            max        : max,
            rangeStep  : rStep,
            numberStep : 1,
            value      : currentVal,
            unit       : isMm ? 'mm' : '',
            wideNumber : isMm,
            dataAttrs  : { cfgParamKey : key },
            onCommit   : (nextVal) => {
                Na__DlConfigurator__ApplyPatch({ [key] : Math.round(nextVal) }, true);
            }
        });
        return row.wrap;
    }

    function Na__DlConfigurator__BuildSelectControl(paramDef, currentVal) {
        const key  = paramDef.Param__Key;
        const wrap = document.createElement('div');
        wrap.className = 'na-dl-cfg-field';

        const head = document.createElement('div');
        head.className = 'na-dl-field-head';

        const lblWrap = document.createElement('div');
        lblWrap.className = 'na-dl-slider-field__label-wrap';

        const lbl = document.createElement('span');
        lbl.className   = 'na-dl-slider-field__label';
        lbl.textContent = paramDef.Param__Label || key;
        lblWrap.appendChild(lbl);

        const tipTxt = Na__DlConfigurator__PARAM_TIPS[key];
        if (tipTxt) {
            const ib = Na__DlUi__InfoBubble(paramDef.Param__Label || key, tipTxt);
            if (ib) lblWrap.appendChild(ib);
        }
        head.appendChild(lblWrap);

        const sel = document.createElement('select');
        sel.className           = 'na-dl-select';
        sel.dataset.cfgParamKey = key;
        sel.setAttribute('aria-label', paramDef.Param__Label || key);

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
            Na__DlConfigurator__ApplyPatch({ [key] : val }, true);
        });

        wrap.append(head, sel);
        return wrap;
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Configure Tab Rendering (Nested Single-Open Accordions)
// -----------------------------------------------------------------------------

    function Na__DlConfigurator__Render() {
        const st   = Na__DlConfigurator__State;
        const host = st.hostEl;
        if (!host) return;

        const prevScroll = host.scrollTop;
        host.innerHTML   = '';

        if (!Na__DlParametric__HasConfigurator(st.baseAssemblyDoc)) return;

        const cfg     = st.baseAssemblyDoc.DetailAssembly__Record__Configurator || {};
        const presets = cfg.Configurator__Presets || [];
        const pDefs   = cfg.Configurator__Parameters || [];
        const params  = st.currentParams;
        const byKey   = new Map(pDefs.map((d) => [d.Param__Key, d]));

        // 1. Compact Active Arrangement Bar + Reset SSOT Icon Button
        const topBar = document.createElement('div');
        topBar.className = 'na-dl-compact-bar';

        const sumChip = document.createElement('div');
        sumChip.className   = 'na-dl-compact-bar__summary';
        sumChip.textContent = (st.activeDemo ? (st.activeDemo.demoId + ' · ') : '') + Na__DlParametric__SummarizeParams(params);
        sumChip.title       = sumChip.textContent;

        const resetBtn = document.createElement('button');
        resetBtn.type      = 'button';
        resetBtn.id        = 'naDlCfgResetSsotBtn';
        resetBtn.className = 'na-dl-btn';
        Na__DlIcon__Put(resetBtn, 'Reset', 'Reset SSOT');
        resetBtn.setAttribute('aria-label', 'Reset SSOT');
        Na__DlTip__Attach(resetBtn, {
            Title : 'Reset to Standard',
            Help  : 'Restore the unmodified SSOT standard parameters for ' + (st.baseValeId || 'this detail') + '.'
        });
        resetBtn.addEventListener('click', () => {
            const defs = Na__DlParametric__DefaultParams(st.baseAssemblyDoc);
            Na__DlConfigurator__ApplyPatch(defs, Boolean(st.activeDemo));
        });

        topBar.append(sumChip, resetBtn);
        host.appendChild(topBar);

        // Section 1: Glaze Bar Presets
        if (presets.length > 0) {
            let matchedLabel = 'Custom';
            presets.forEach((pr) => {
                const prP = pr.Preset__Params || {};
                if (Object.keys(prP).every((k) => String(params[k]) === String(prP[k]))) {
                    matchedLabel = (pr.Preset__Label || pr.Preset__Id).split(' (')[0];
                }
            });

            const preAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_presets',
                icon      : 'GlazeBars',
                title     : 'Glaze Bar Presets',
                badgeText : matchedLabel,
                infoText  : [
                    'One-click Vale Georgian, Mullion, and Regency marginal glazing arrangements.',
                    'Derives custom 3D sightlines non-destructively without altering the approved SSOT master.'
                ],
                scopeEl   : host
            });

            const preGrid = document.createElement('div');
            preGrid.className = 'na-dl-cfg-presets';

            presets.forEach((pr) => {
                const prParams = pr.Preset__Params || {};
                const isMatch  = Object.keys(prParams).every((k) => String(params[k]) === String(prParams[k]));

                const b = document.createElement('button');
                b.type             = 'button';
                b.className        = 'na-dl-cfg-preset-btn' + (isMatch ? ' is-active' : '');
                b.dataset.presetId = pr.Preset__Id;
                b.textContent      = pr.Preset__Label || pr.Preset__Id;
                b.addEventListener('click', () => {
                    Na__DlConfigurator__ApplyPatch(prParams, true);
                });
                preGrid.appendChild(b);
            });

            preAcc.bodyEl.appendChild(preGrid);
            host.appendChild(preAcc.sectionEl);
        }

        // Section 2: Glaze Bars & Divisions (26mm Vale Ovolo Standard)
        const divBadge = (Number(params.VerticalBars) || 0) + 'V x ' + (Number(params.HorizontalBars) || 0) + 'H · 26mm';
        const divAcc   = Na__DlUi__CreateAccordionSection({
            groupKey  : 'right_configure',
            sectionId : 'cfg_divisions',
            icon      : 'GlazeBars',
            title     : 'Glaze Bars & Divisions',
            badgeText : divBadge,
            infoText  : [
                'Fine-tune vertical and horizontal 26mm Standard Vale Ovolo astragal counts and Regency marginal border offsets.',
                'Drag any slider or type an exact figure into its number box.'
            ],
            scopeEl   : host
        });

        ['GlazeBarPattern', 'VerticalBars', 'HorizontalBars', 'MarginalOffsetMm'].forEach((k) => {
            const d = byKey.get(k);
            if (!d) return;
            if (k === 'MarginalOffsetMm' && params.GlazeBarPattern !== 'marginal') return;
            divAcc.bodyEl.appendChild(
                d.Param__Kind === 'integer'
                    ? Na__DlConfigurator__BuildIntegerControl(d, params[k])
                    : Na__DlConfigurator__BuildSelectControl(d, params[k])
            );
        });
        host.appendChild(divAcc.sectionEl);

        // Section 3: Ironmongery & Finishes (Full MAT612..MAT617 Suite + Individual Controls)
        const jShort = Na__DlConfigurator__SHORT_FINISH[params.FrameFinishMat] || 'Vale White';
        const hShort = (params.StaysFinishMat && params.StaysFinishMat !== 'suite_default' && params.StaysFinishMat !== 'match_hinges' && params.StaysFinishMat !== params.HardwareFinishMat)
            ? (Na__DlConfigurator__SHORT_FINISH[params.HardwareFinishMat] || 'Bronze') + '/' + (Na__DlConfigurator__SHORT_FINISH[params.StaysFinishMat] || 'Custom')
            : (Na__DlConfigurator__SHORT_FINISH[params.HardwareFinishMat] || 'Bronze');

        const finAcc = Na__DlUi__CreateAccordionSection({
            groupKey  : 'right_configure',
            sectionId : 'cfg_finishes',
            icon      : 'Approved',
            title     : 'Ironmongery & Finishes',
            badgeText : jShort + ' · ' + hShort,
            infoText  : [
                'Pick a unified Vale Ironmongery Suite Finish across all hinges, stays, wedge keeps, and fasteners, or mix exterior hinge and interior hardware finishes independently.',
                'All metallic finishes pull directly from DataLib SSOT (MAT612 Brass through MAT617 Satin Chrome).'
            ],
            scopeEl   : host
        });

        // Graphical Ironmongery Suite Swatches (Sets Both Hinges + Stays/Fasteners)
        const suiteWrap = document.createElement('div');
        suiteWrap.className = 'na-dl-cfg-field';

        const suiteHead = document.createElement('div');
        suiteHead.className = 'na-dl-field-head';
        const suiteLblWrap  = document.createElement('div');
        suiteLblWrap.className = 'na-dl-slider-field__label-wrap';
        const suiteLbl = document.createElement('span');
        suiteLbl.className   = 'na-dl-slider-field__label';
        suiteLbl.textContent = 'Ironmongery Suite Finish';
        suiteLblWrap.appendChild(suiteLbl);
        const suiteTip = Na__DlUi__InfoBubble(
            'Ironmongery Suite Finish',
            'Applies the chosen metal finish simultaneously to casement hinges, stays, wedge keep, and fastener.'
        );
        if (suiteTip) suiteLblWrap.appendChild(suiteTip);
        suiteHead.appendChild(suiteLblWrap);

        const swatchGrid = document.createElement('div');
        swatchGrid.className = 'na-dl-swatch-grid';

        Na__DlConfigurator__IRONMONGERY_SWATCHES.forEach((sw) => {
            const isMatched = sw.id === 'suite_default'
                ? (params.HardwareFinishMat === 'MAT613__Metal__Ironmongery__Bronze' && params.StaysFinishMat === 'suite_default')
                : (params.HardwareFinishMat === sw.id && (params.StaysFinishMat === sw.id || params.StaysFinishMat === 'match_hinges'));

            const sb = document.createElement('button');
            sb.type                 = 'button';
            sb.className            = 'na-dl-swatch-btn' + (isMatched ? ' is-active' : '');
            sb.dataset.ironSwatchId = sw.id;

            const chip = document.createElement('span');
            chip.className        = 'na-dl-swatch-chip';
            chip.style.background = sw.colour;

            const txt = document.createElement('span');
            txt.className   = 'na-dl-swatch-label';
            txt.textContent = sw.label;

            sb.append(chip, txt);
            sb.addEventListener('click', () => {
                Na__DlConfigurator__ApplyPatch(sw.patch, true);
            });
            swatchGrid.appendChild(sb);
        });

        suiteWrap.append(suiteHead, swatchGrid);
        finAcc.bodyEl.appendChild(suiteWrap);

        if (byKey.has('HardwareFinishMat')) {
            finAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(byKey.get('HardwareFinishMat'), params.HardwareFinishMat));
        }
        if (byKey.has('StaysFinishMat') && (params.ShowStays !== 'off' || params.ShowFasteners !== 'off')) {
            finAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(byKey.get('StaysFinishMat'), params.StaysFinishMat));
        }
        if (byKey.has('FrameFinishMat')) {
            finAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(byKey.get('FrameFinishMat'), params.FrameFinishMat));
        }
        host.appendChild(finAcc.sectionEl);

        // Section 4: Stays & Fasteners Setup
        if (byKey.has('ShowStays') || byKey.has('ShowFasteners')) {
            const hwSummary = (params.ShowStays === 'off' && params.ShowFasteners === 'off')
                ? 'Omitted'
                : ([
                    params.ShowStays !== 'off' ? (String(params.StayStyle || '').startsWith('sliding') ? 'Sliding' : 'Peg') : null,
                    params.ShowFasteners !== 'off' ? (params.FastenerStyle === 'night_vent' ? 'Night-Vent' : 'Spoon') : null
                ].filter(Boolean).join(' + '));

            const hwAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_hardware',
                icon      : 'StaysFasteners',
                title     : 'Stays & Fasteners Setup',
                badgeText : hwSummary,
                infoText  : [
                    'Choose whether interior casement stays and fasteners are fitted, and select between Traditional Peg, Screw-Down Sliding, Spoon, or Locking Night-Vent patterns.'
                ],
                scopeEl   : host
            });

            ['ShowStays', 'StayStyle', 'ShowFasteners', 'FastenerStyle'].forEach((k) => {
                const d = byKey.get(k);
                if (!d) return;
                if (k === 'StayStyle' && params.ShowStays === 'off') return;
                if (k === 'FastenerStyle' && params.ShowFasteners === 'off') return;
                hwAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(d, params[k]));
            });
            host.appendChild(hwAcc.sectionEl);
        }

        // Section 5: Window Proportions
        if (byKey.has('OverallWidthMm') || byKey.has('OverallHeightMm')) {
            const propBadge = (params.OverallWidthMm || 971) + ' x ' + (params.OverallHeightMm || 1055) + ' mm';
            const propAcc   = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_proportions',
                icon      : 'Proportions',
                title     : 'Window Proportions',
                badgeText : propBadge,
                infoText  : [
                    '9-slice CAD stretching resizes outer jambs, headbeam, cill, sash rails, DGUs, and ovolo mouldings while keeping 45-degree mitres and 100mm double-let hinge pockets undistorted.'
                ],
                scopeEl   : host
            });

            ['OverallWidthMm', 'OverallHeightMm'].forEach((k) => {
                const d = byKey.get(k);
                if (d) propAcc.bodyEl.appendChild(Na__DlConfigurator__BuildIntegerControl(d, params[k]));
            });
            host.appendChild(propAcc.sectionEl);
        }

        // Section 6: Save Client Demonstration
        const saveBadge = st.activeDemo ? st.activeDemo.demoId : (st.isDirty ? 'Unsaved' : 'New');
        const saveAcc   = Na__DlUi__CreateAccordionSection({
            groupKey  : 'right_configure',
            sectionId : 'cfg_save_demo',
            icon      : 'ClientDemos',
            title     : 'Save Client Demonstration',
            badgeText : saveBadge,
            infoText  : [
                'Saves this custom arrangement with a baked 4:3 WebP studio thumbnail to Client Demos and binds revocable client share links directly to the saved configuration.'
            ],
            scopeEl   : host
        });

        const row2Col = document.createElement('div');
        row2Col.style.display             = 'grid';
        row2Col.style.gridTemplateColumns = '108px 1fr';
        row2Col.style.gap                 = '10px';

        const mkTextInput = (labelText, id, placeholder, val, onInput) => {
            const lbl = document.createElement('label');
            lbl.className = 'na-dl-field';
            const sp = document.createElement('span');
            sp.textContent = labelText;
            const inp = document.createElement('input');
            inp.type        = 'text';
            inp.id          = id;
            inp.className   = 'na-dl-input';
            inp.placeholder = placeholder;
            inp.value       = val;
            inp.addEventListener('input', (ev) => onInput(ev.target.value));
            lbl.append(sp, inp);
            return lbl;
        };

        row2Col.append(
            mkTextInput('Project Code', 'naDlCfgProjectCode', 'e.g. 64616', st.formDraft.projectCode, (v) => { st.formDraft.projectCode = v; }),
            mkTextInput('Client / Practice', 'naDlCfgClientName', 'e.g. Mr & Mrs Garnett', st.formDraft.clientName, (v) => { st.formDraft.clientName = v; })
        );

        const ttlField = mkTextInput('Title', 'naDlCfgTitle', 'e.g. Front Orangery 6-Pane Casement', st.formDraft.title, (v) => { st.formDraft.title = v; });
        const ntsField = mkTextInput('Internal Note', 'naDlCfgNotes', 'Optional note for Vale team', st.formDraft.notes, (v) => { st.formDraft.notes = v; });

        const btnRow = document.createElement('div');
        btnRow.style.display = 'flex';
        btnRow.style.gap     = '6px';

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
            : (canUpdateExisting ? 'Update & Share Link' : 'Save & Share Client Link');
        Na__DlIcon__Lead(saveShareBtn, 'Share');
        saveShareBtn.addEventListener('click', () => Na__DlConfigurator__SaveDemo(!canUpdateExisting, true));

        saveAcc.bodyEl.append(row2Col, ttlField, ntsField, btnRow, saveShareBtn);
        host.appendChild(saveAcc.sectionEl);

        host.scrollTop = prevScroll;
    }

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
