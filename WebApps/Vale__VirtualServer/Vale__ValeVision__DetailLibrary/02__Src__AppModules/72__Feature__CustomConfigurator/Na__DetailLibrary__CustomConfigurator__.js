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
// DEVELOPMENT LOG:
// 02-Dec-2026 - Detail Library, the finishing pass
// - The Save Client Demonstration buttons get back their lead icons, lost in
//   v0.6.0: Save Changes and Commit as Demo (SaveStandard), Duplicate as New
//   (Duplicate). Words, ids and handlers unchanged.
//
// =============================================================================

import { Na__DlApi__RequestJson, Na__DlApi__ShowToast } from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import { Na__DlIcon__Put, Na__DlIcon__Lead } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';
import {
    Na__DlUi__InfoBubble,
    Na__DlUi__SetOpenSection,
    Na__DlUi__CreateAccordionSection,
    Na__DlUi__CreateSliderRow
} from '../05__UiComponents/Na__DetailLibrary__UiPrimitives__.js';
import { Na__DlEngine__CaptureCardThumbnailWebp } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';
import {
    Na__DlParametric__HasConfigurator,
    Na__DlParametric__DefaultParams,
    Na__DlParametric__NormaliseParams,
    Na__DlParametric__IsBaselineParams,
    Na__DlParametric__SummarizeParams
} from './Na__DetailLibrary__ParametricBuilder__.js';
import {
    Na__DlRoofVent__IsRoofVentAssembly,
    Na__DlRoofVent__ReadSetOutRules,
    Na__DlRoofVent__ComputeWidthBoundsMm,
    Na__DlRoofVent__ParameterDefs,
    Na__DlRoofVent__Presets
} from './Na__DetailLibrary__RoofVentBuilder__.js';
import { Na__DlVentGraphics__SVG } from './Na__DetailLibrary__RoofVentOpenerGraphics__.js';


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
        'MAT301__Paint__Farrow&Ball__Ammonite'     : 'Ammonite',
        'MAT303__Paint__Farrow&Ball__Mizzle'       : 'Mizzle',
        'MAT304__Paint__Farrow&Ball__Down Pipe'    : 'Down Pipe',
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

    const Na__DlConfigurator__PAINT_SWATCHES = Object.freeze([
        { id : 'MAT310__Paint__ValeCard__ValeWhite',    label : 'Vale White', colour : 'rgb(241, 240, 234)' },
        { id : 'MAT311__Paint__ValeCard__Lichen',       label : 'Lichen',     colour : 'rgb(168, 173, 152)' },
        { id : 'MAT312__Paint__ValeCard__Anthracite',   label : 'Anthracite', colour : 'rgb(54, 57, 61)' },
        { id : 'MAT301__Paint__Farrow&Ball__Ammonite',  label : 'Ammonite',   colour : 'rgb(222, 219, 210)' },
        { id : 'MAT303__Paint__Farrow&Ball__Mizzle',    label : 'Mizzle',     colour : 'rgb(165, 174, 165)' },
        { id : 'MAT304__Paint__Farrow&Ball__Down Pipe', label : 'Down Pipe',  colour : 'rgb(88, 93, 94)' }
    ]);

    const Na__DlConfigurator__PARAM_TIPS = Object.freeze({
        GlazeBarPattern   : 'Selects Equal Georgian grid divisions, Regency marginal border bars, or a 70% upper transom split.',
        VerticalBars      : 'Number of vertical 26mm Standard Vale Ovolo Accoya astragal glaze bars across the casement sightline.',
        HorizontalBars    : 'Number of horizontal 26mm Standard Vale Ovolo Accoya astragal glaze bars dividing the casement height.',
        MarginalOffsetMm  : 'Sightline border width in millimetres from outer glass edge to Regency marginal bar centre.',
        OverallWidthMm    : 'Structural bay width between outer frame jambs (650 to 1350 mm). Type any exact millimetre value.',
        OverallHeightMm   : 'Total vertical elevation in millimetres (ground datum to top of hopper or bay height). Type any exact figure.',
        FrameFinishMat    : 'Vale Paint Card or natural hardwood stain applied across frame, sash, glazing beads, and staff bead.',
        HardwareFinishMat : 'DataLib MAT612..MAT617 metallic PBR finish applied to surveyed double-let casement hinges.',
        StaysFinishMat    : 'Finish applied to interior casement stays, wedge keep, and fastener. Choose Match Hinge Finish or an independent interior metal.',
        ShowStays         : 'Fit or omit interior casement stay hardware on the sash bottom rail and staff bead.',
        StayStyle         : 'Switch between 10" or 12" Traditional Spoon-End Peg Stays and Screw-Down Sliding Stays.',
        ShowFasteners     : 'Fit or omit the closing-stile casement fastener handle and jamb wedge keep.',
        FastenerStyle     : 'Switch between the Traditional Spoon Fastener and the Locking Double-Night-Vent Fastener.',
        PipeSize          : 'Select standard 3" (76.2mm OD) cast aluminium downpipe system or slimline 2.5" (67.0mm OD) rainwater pipe.',
        HopperStyle       : 'Switch between Vale Serpentine (275mm Deep or 220mm Standard), Standard Rectangular, 45-degree External Corner hopper, or Domed Top Cap.',
        OffsetStyle       : 'Choose a straight vertical drop, a Single or Double S-Bend clearing a projecting lower plinth/cill, or a Double Swan-Neck bypassing a mid-wall stone cill band.',
        CillHeightMm      : 'Top elevation of the projecting stone cill or dwarf-wall plinth that the S-bend elbow must clear (300 to 1800 mm).',
        BracketStyle      : 'Select 90mm or 146mm Stand-Off cast wall brackets (neck auto-fits to the wall plane) or flush eared collars. Corner hoppers automatically use 90-degree Corner V-Brackets.',
        BracketSpacingMm  : 'Maximum vertical spacing between cast wall brackets along the upper and lower pipe runs (450 to 1200 mm). Brackets auto-space clear of sockets and elbows.',
        BottomTermination : 'Fit a traditional 3" eared cast discharge shoe at ground level or run the plain downpipe straight into a recessed drain gully.',
        PaintFinishMat        : 'Vale Paint Card powder-coat PBR finish applied across cast hoppers, downpipes, elbows, brackets, and shoe.',
        BoltFinishMat         : 'DataLib MAT612..MAT617 metallic PBR finish applied to M8 coach bolts and collar clamping fasteners.',
        VentBays              : 'Select 2 Bays (standard double vent with notched R8 bracket), 3 Bays (Option 2 triple vent with 2 mullions and gusseted R8 bracket), or 1 Bay (single vent).',
        OverallVentWidthMm    : 'Total roof vent span across outer flanking glaze bar centrelines. Enforces Vale CAD limits: {RvMinSingleEtrMm} mm min for a 1-bay ETR vent up to {RvMaxWidthMm} mm max overall (Dave Cheney 12-Jan-2018 note).',
        BarCentresMm          : 'Roof glaze bar spacing per bay in millimetres (OverallVentWidthMm divided by VentBays). Default {RvDefaultCentresMm} mm centres gives {RvDefaultWidthMm} mm on a 2-bay double vent.',
        VentUpSlopeMm         : 'External stationary kerb framework length measured along the roof slope datum ({RvKerbTotalMm} mm standard CAD section = {RvKerbTopRailMm} + {RvKerbClearMm} + {RvKerbBottomRailMm} mm).',
        PitchDeg              : 'The roof pitch the vent sits on, {RvPitchMinDeg} to {RvPitchMaxDeg} degrees. The vent is drawn on the {RvPitchDeg}-degree CAD standard and turns about the ridge to any other pitch; the ridge lead is re-dressed to suit.',
        IntoEaves             : 'Switch on when the vent runs into the eaves: the kerb bottom rail grows from {RvKerbBottomRailMm} to {RvIntoEavesBottomRailMm} mm (CAD PRF-03) and the kerb to {RvIntoEavesKerbTotalMm} mm, with no stopped bar or lower pane below. The opening, sash and opener do not move.',
        TopRailWidthMm        : 'Switch between the 79 x 71 mm ModelSpace CAD standard Top Rail and the 82 x 71 mm Rev A title-block option.',
        OpenerType            : 'Switch between the motorised ETR Chain Actuator ({RvEtrMaxDeg} deg max collision-free travel) and the Manual Brass Wind-Up Screwjack ({RvManualMaxDeg} deg max travel, 2.0 mm thread lead).',
        ShowSensorsAndControl : 'Include or omit the exterior sash-mounted ETR rain sensor (30_2002) and interior Vale 100-T solid brass digital thermostat controller (30_2003).',
        ExternalFinishMat     : 'DataLib v1.15.0 polyester powder-coat colour applied to exterior aluminium sash extrusions, mullion caps, cill weather bar, drip angle, and glaze bar cappings.',
        InternalFinishMat     : 'DataLib v1.15.0 interior paint or natural hardwood finish applied to stationary kerb rails, dry-fit glazing beads, and internal rafter trims.'
    });

    const Na__DlConfigurator__State = {
        hostEl          : null,
        baseValeId      : null,
        baseAssemblyDoc : null,
        activeDemo      : null,
        currentParams   : {},
        isDirty         : false,
        isSaving        : false,
        formDraft        : {
            projectCode : '',
            clientName  : '',
            title       : '',
            notes       : ''
        },
        onParamsChange   : null,
        onDemoSaved      : null,
        onClose          : null,
        captureThumbnail : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialisation & Binding
// -----------------------------------------------------------------------------

    function Na__DlConfigurator__RecomputeDirty() {
        const st = Na__DlConfigurator__State;
        if (!Na__DlParametric__HasConfigurator(st.baseAssemblyDoc)) {
            st.isDirty = false;
            return false;
        }
        if (!st.activeDemo) {
            st.isDirty = !Na__DlParametric__IsBaselineParams(st.baseAssemblyDoc, st.currentParams);
            return st.isDirty;
        }
        const savedNorm = Na__DlParametric__NormaliseParams(st.baseAssemblyDoc, st.activeDemo.parameters || {});
        const paramDiff = Object.keys(savedNorm).some((k) => String(st.currentParams[k]) !== String(savedNorm[k]));
        const metaDiff  = (st.formDraft.projectCode.trim() !== String(st.activeDemo.projectCode || '').trim())
            || (st.formDraft.clientName.trim() !== String(st.activeDemo.clientName || '').trim())
            || (st.formDraft.title.trim() !== String(st.activeDemo.title || '').trim())
            || (st.formDraft.notes.trim() !== String(st.activeDemo.notes || '').trim());
        st.isDirty = Boolean(paramDiff || metaDiff);
        return st.isDirty;
    }

    function Na__DlConfigurator__SyncDirtyIndicatorsInPlace() {
        const st      = Na__DlConfigurator__State;
        const isDirty = Na__DlConfigurator__RecomputeDirty();
        const host    = st.hostEl;
        if (!host) return;
        const saveBadgeEl = host.querySelector('.na-dl-acc-section[data-acc-id="cfg_save_demo"] .na-dl-acc__badge');
        if (saveBadgeEl) {
            saveBadgeEl.textContent = st.activeDemo
                ? (isDirty ? 'Unsaved' : 'Saved')
                : (isDirty ? 'Preview' : 'Catalogue');
        }
        const quickUpd = host.querySelector('#naDlCfgQuickUpdateBtn');
        if (quickUpd) quickUpd.disabled = st.isSaving || !isDirty;
        const quickRev = host.querySelector('#naDlCfgRevertDemoBtn');
        if (quickRev) quickRev.hidden = !isDirty;
    }

    function Na__DlConfigurator__Initialize(hostEl, callbacks) {
        const cb = callbacks || {};
        Na__DlConfigurator__State.hostEl           = hostEl;
        Na__DlConfigurator__State.onParamsChange   = cb.onParamsChange || null;
        Na__DlConfigurator__State.onDemoSaved      = cb.onDemoSaved || null;
        Na__DlConfigurator__State.onClose          = cb.onClose || null;
        Na__DlConfigurator__State.captureThumbnail = cb.captureThumbnail || null;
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

        // CRITICAL (Adam, 02-Dec-2026): Main catalogue details ALWAYS boot cleanly from SSOT defaults
        // (zero browser-persisted parameter permanence); saved Client Demos boot from their own record.
        const seedParams = overrideParams || (customDemo && customDemo.parameters) || Na__DlParametric__DefaultParams(rawAssemblyDoc);
        Na__DlConfigurator__State.currentParams = Na__DlParametric__NormaliseParams(rawAssemblyDoc, seedParams);

        Na__DlConfigurator__State.formDraft = {
            projectCode : (customDemo && customDemo.projectCode) || '',
            clientName  : (customDemo && customDemo.clientName) || '',
            title       : (customDemo && customDemo.title) || '',
            notes       : (customDemo && customDemo.notes) || ''
        };

        Na__DlConfigurator__RecomputeDirty();
        Na__DlConfigurator__Render();
    }

    function Na__DlConfigurator__GetSnapshot() {
        const st = Na__DlConfigurator__State;
        Na__DlConfigurator__RecomputeDirty();
        return {
            supported        : Na__DlParametric__HasConfigurator(st.baseAssemblyDoc),
            isOpen           : Boolean(st.hostEl && !st.hostEl.hidden),
            isDirty          : st.isDirty,
            isCatalogueMode  : !st.activeDemo,
            isBaselineSsot   : Na__DlParametric__HasConfigurator(st.baseAssemblyDoc)
                ? Na__DlParametric__IsBaselineParams(st.baseAssemblyDoc, st.currentParams)
                : true,
            activeDemo       : st.activeDemo ? Object.assign({}, st.activeDemo) : null,
            parameters       : Object.assign({}, st.currentParams),
            parameterSummary : Na__DlParametric__SummarizeParams(st.currentParams)
        };
    }

    async function Na__DlConfigurator__ApplyPatch(patchObj, _markDirty) {
        const st = Na__DlConfigurator__State;
        if (!Na__DlParametric__HasConfigurator(st.baseAssemblyDoc)) return null;

        const merged     = Object.assign({}, st.currentParams, patchObj || {});
        st.currentParams = Na__DlParametric__NormaliseParams(st.baseAssemblyDoc, merged, patchObj || {});
        Na__DlConfigurator__RecomputeDirty();

        Na__DlConfigurator__Render();

        if (typeof st.onParamsChange === 'function') {
            await st.onParamsChange(Object.assign({}, st.currentParams));
        }
        return Na__DlConfigurator__GetSnapshot();
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Save Demonstration Workflow (Isolated in 50__UserData__DetailLibrary)
// -----------------------------------------------------------------------------

    async function Na__DlConfigurator__SaveDemo(saveAsNew, openShareModalAfter) {
        const st = Na__DlConfigurator__State;
        if (st.isSaving || !st.baseValeId) return null;

        st.isSaving = true;
        Na__DlConfigurator__Render();

        try {
            const thumbDataUrl = typeof st.captureThumbnail === 'function'
                ? await st.captureThumbnail(1200)
                : Na__DlEngine__CaptureCardThumbnailWebp(1200);
            const summaryTxt   = Na__DlParametric__SummarizeParams(st.currentParams);
            const autoTitle    = st.formDraft.title.trim()
                || ((st.formDraft.clientName.trim() || st.formDraft.projectCode.trim() || 'Custom') + ' - ' + summaryTxt.split(' · ')[0]);

            const isUpdatingExisting = Boolean(!saveAsNew && st.activeDemo && st.activeDemo.demoId);
            const payload = {
                demoId       : isUpdatingExisting ? st.activeDemo.demoId : '',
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
            st.formDraft  = {
                projectCode : res.demo.projectCode || '',
                clientName  : res.demo.clientName || '',
                title       : res.demo.title || autoTitle,
                notes       : res.demo.notes || ''
            };
            st.isDirty = false;

            Na__DlApi__ShowToast((isUpdatingExisting ? 'Updated Client Demo ' : 'Committed Client Demo ') + res.demo.demoId + '.');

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

    async function Na__DlConfigurator__SaveFromBridge(opts) {
        const st  = Na__DlConfigurator__State;
        const cfg = opts || {};
        if (cfg.parameters && typeof cfg.parameters === 'object') {
            await Na__DlConfigurator__ApplyPatch(cfg.parameters, true);
        }
        if (cfg.projectCode !== undefined) st.formDraft.projectCode = String(cfg.projectCode || '');
        if (cfg.clientName !== undefined)  st.formDraft.clientName  = String(cfg.clientName || '');
        if (cfg.title !== undefined)       st.formDraft.title       = String(cfg.title || '');
        if (cfg.notes !== undefined)       st.formDraft.notes       = String(cfg.notes || '');
        const saveAsNew = cfg.saveAsNew !== undefined ? Boolean(cfg.saveAsNew) : !Boolean(st.activeDemo && st.activeDemo.demoId);
        return Na__DlConfigurator__SaveDemo(saveAsNew, Boolean(cfg.openShareAfter));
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
            infoText   : Na__DlConfigurator__FillRuleTokens(Na__DlConfigurator__PARAM_TIPS[key] || ''),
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

    // FUNCTION | Build the Roof Pitch Control (Degrees: the Slider in the Record's Param__Step, Typable to 0.1)
    // ------------------------------------------------------------
    // The builder keeps PitchDeg to 2 decimal places; the integer control would round it to whole degrees.
    function Na__DlConfigurator__BuildPitchControl(paramDef, currentVal) {
        const key = paramDef.Param__Key;
        const row = Na__DlUi__CreateSliderRow({
            label      : (paramDef.Param__Label || key).replace(/\s*\(°\)\s*/, ''),
            infoText   : Na__DlConfigurator__FillRuleTokens(Na__DlConfigurator__PARAM_TIPS[key] || ''),
            min        : Number(paramDef.Param__Min),
            max        : Number(paramDef.Param__Max),
            rangeStep  : Number(paramDef.Param__Step),
            numberStep : 0.1,
            value      : currentVal,
            unit       : '°',
            dataAttrs  : { cfgParamKey : key },
            onCommit   : (nextVal) => {
                Na__DlConfigurator__ApplyPatch({ [key] : Math.round(nextVal * 100) / 100 }, true);
            }
        });
        return row.wrap;
    }
    // ------------------------------------------------------------

    // CONSTANT | Opener Mechanism Picture Cards (Adam, 08-Dec-2026)
    // ------------------------------------------------------------
    // "The lantern designer uses csg graphics to explain items in the menu
    // rather than these hideous dropdowns". Each card is a simplified 2D
    // section baked from the real 3D vent (Na__DetailLibrary__RoofVentOpenerGraphics__).
    const Na__DlConfigurator__OPENER_CARDS = [
        {
            Value : 'etr',
            Name  : 'ETR Chain Actuator',
            Sub   : 'Motorised · {RvEtrMaxDeg}°',
            Svg   : Na__DlVentGraphics__SVG.etr,
            Tip   : 'A motorised chain actuator on the kerb pushes the sash open up to {RvEtrMaxDeg} degrees. It can carry a rain sensor and the Vale 100-T brass thermostat, so the vent closes itself when it rains.'
        },
        {
            Value : 'manual',
            Name  : 'Manual Brass Winder',
            Sub   : 'Wind-up pole · {RvManualMaxDeg}°',
            Svg   : Na__DlVentGraphics__SVG.manual,
            Tip   : 'A telescopic brass screwjack opened by hand with a winding pole hooked into its eye, up to {RvManualMaxDeg} degrees. No power, no sensors.'
        }
    ];
    // ------------------------------------------------------------


    // FUNCTION | Fill Roof Vent Rule Tokens ({RvEtrMaxDeg} and the Rest) From the Record's SetOutRules
    // ------------------------------------------------------------
    // The roof vent numbers live only in the 44_3001 record (08-Dec-2026): text here names them by token.
    function Na__DlConfigurator__FillRuleTokens(text) {
        const s = String(text || '');
        if (s.indexOf('{Rv') < 0) return s;
        const doc = Na__DlConfigurator__State.baseAssemblyDoc;
        if (!Na__DlRoofVent__IsRoofVentAssembly(doc)) return s;
        const R         = Na__DlRoofVent__ReadSetOutRules(doc);
        const minSingle = R.minOverallWidthMm[R.baysAllowed[0]];
        const map = {
            RvEtrMaxDeg        : R.maxAngleDeg.etr,
            RvManualMaxDeg     : R.maxAngleDeg.manual,
            RvMinSingleEtrMm   : minSingle ? minSingle.etr : '',
            RvMaxWidthMm       : R.maxOverallWidthMm,
            RvKerbTotalMm      : R.kerbTotalMm,
            RvKerbTopRailMm    : R.kerbTopRailMm,
            RvKerbClearMm      : R.kerbClearMm,
            RvKerbBottomRailMm : R.kerbBottomRailMm,
            RvIntoEavesBottomRailMm : R.intoEavesBottomRailMm,
            RvIntoEavesKerbTotalMm  : R.intoEavesKerbTotalMm,
            RvDefaultCentresMm : R.defaultBarCentresMm,
            RvDefaultWidthMm   : R.defaultOverallWidthMm,
            RvPitchDeg         : R.canonicalPitchDeg,
            RvPitchMinDeg      : R.pitchMinDeg,
            RvPitchMaxDeg      : R.pitchMaxDeg
        };
        return s.replace(/\{(Rv\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(map, k) ? String(map[k]) : m));
    }
    // ------------------------------------------------------------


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

        const tipTxt = Na__DlConfigurator__FillRuleTokens(Na__DlConfigurator__PARAM_TIPS[key] || '');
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


    // HELPER FUNCTION | Picture Card Strip for One Select Parameter
    // ------------------------------------------------------------
    // The Lantern Designer's Set Out To pattern: one row of landscape cards, the
    // chosen one ticked and the others faded back, an (i) in each card's top
    // left corner for the words. A tap on a card applies the value at once.
    function Na__DlConfigurator__BuildGraphicCards(paramDef, currentVal, cards) {
        const key  = paramDef.Param__Key;
        const wrap = document.createElement('div');
        wrap.className = 'na-dl-cfg-field';

        const head = document.createElement('div');
        head.className = 'na-dl-field-head';
        const lbl = document.createElement('span');
        lbl.className   = 'na-dl-slider-field__label';
        lbl.textContent = paramDef.Param__Label || key;
        head.appendChild(lbl);

        const grid = document.createElement('div');
        grid.className = 'na-dl-pick-cards';
        grid.setAttribute('role', 'radiogroup');
        grid.setAttribute('aria-label', paramDef.Param__Label || key);

        cards.forEach((card) => {
            const isOn = String(card.Value) === String(currentVal);
            const cell = document.createElement('div');
            cell.className = 'na-dl-pick-card__wrap';

            const btn = document.createElement('button');
            btn.type                = 'button';
            btn.className           = 'na-dl-pick-card' + (isOn ? ' is-selected' : '');
            btn.dataset.cfgParamKey = key;
            btn.dataset.cfgValue    = String(card.Value);
            btn.setAttribute('role', 'radio');
            btn.setAttribute('aria-checked', isOn ? 'true' : 'false');
            btn.title = card.Name;
            btn.innerHTML =
                '<span class="na-dl-pick-card__art">' + card.Svg + '</span>' +
                '<span class="na-dl-pick-card__name">' + card.Name + '</span>' +
                '<span class="na-dl-pick-card__sub">' + Na__DlConfigurator__FillRuleTokens(card.Sub) + '</span>' +
                '<span class="na-dl-pick-card__tick" aria-hidden="true">' +
                    '<svg viewBox="0 0 22 22"><circle cx="11" cy="11" r="9.5"/><path d="M6.5 11.3l3 3 6-6.4"/></svg>' +
                '</span>';
            btn.addEventListener('click', () => {
                if (String(card.Value) === String(currentVal)) return;
                Na__DlConfigurator__ApplyPatch({ [key] : card.Value }, true);
            });
            cell.appendChild(btn);

            if (card.Tip) {
                const ib = Na__DlUi__InfoBubble(card.Name, Na__DlConfigurator__FillRuleTokens(card.Tip));
                if (ib) {
                    ib.classList.add('na-dl-pick-card__info');
                    cell.appendChild(ib);
                }
            }
            grid.appendChild(cell);
        });

        wrap.append(head, grid);
        return wrap;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Two or Three Way Segmented Choice for a Select Parameter
    // ------------------------------------------------------------
    // For short either-or choices that need no picture (rain sensor fitted or
    // not): the options side by side as one pill, the chosen one filled.
    function Na__DlConfigurator__BuildSegmentedControl(paramDef, currentVal, shortLabels) {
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
        const tipTxt = Na__DlConfigurator__FillRuleTokens(Na__DlConfigurator__PARAM_TIPS[key] || '');
        if (tipTxt) {
            const ib = Na__DlUi__InfoBubble(paramDef.Param__Label || key, tipTxt);
            if (ib) lblWrap.appendChild(ib);
        }
        head.appendChild(lblWrap);

        const seg = document.createElement('div');
        seg.className = 'na-dl-segmented';
        seg.setAttribute('role', 'radiogroup');
        seg.setAttribute('aria-label', paramDef.Param__Label || key);

        (paramDef.Param__Options || []).forEach((opt) => {
            const isOn = String(opt.Value) === String(currentVal);
            const b = document.createElement('button');
            b.type                = 'button';
            b.className           = 'na-dl-segmented__btn' + (isOn ? ' is-selected' : '');
            b.dataset.cfgParamKey = key;
            b.dataset.cfgValue    = String(opt.Value);
            b.setAttribute('role', 'radio');
            b.setAttribute('aria-checked', isOn ? 'true' : 'false');
            b.textContent = (shortLabels && shortLabels[opt.Value]) || opt.Label || String(opt.Value);
            b.title       = opt.Label || String(opt.Value);
            b.addEventListener('click', () => {
                if (isOn) return;
                Na__DlConfigurator__ApplyPatch({ [key] : opt.Value }, true);
            });
            seg.appendChild(b);
        });

        wrap.append(head, seg);
        return wrap;
    }
    // ------------------------------------------------------------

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

        Na__DlConfigurator__RecomputeDirty();
        const canUpdateExisting = Boolean(st.activeDemo && st.activeDemo.demoId && st.activeDemo.canEdit !== false);

        // 1. Mode-Aware Top Bar: Ephemeral Catalogue Preview vs Editable Client Configuration Model
        const topBar = document.createElement('div');
        topBar.className = 'na-dl-compact-bar';

        const sumChip = document.createElement('div');
        sumChip.className   = 'na-dl-compact-bar__summary';
        sumChip.textContent = (st.activeDemo ? (st.activeDemo.demoId + ' · ') : 'Catalogue · ') + Na__DlParametric__SummarizeParams(params);
        sumChip.title       = st.activeDemo
            ? ('Editing Client Demo ' + st.activeDemo.demoId + ': save updates directly to this project arrangement.')
            : ('Interactive Catalogue Preview: changes stay in memory only and never modify ' + (st.baseValeId || 'the standard') + ' until committed to a Client Demo.');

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
            Na__DlConfigurator__ApplyPatch(defs, false);
        });

        topBar.append(sumChip, resetBtn);
        host.appendChild(topBar);

        // 1B. Contextual Mode Banner: Catalogue Ephemeral Preview Guard vs Client Demo Quick-Save Bar
        const modeBanner = document.createElement('div');
        modeBanner.style.padding       = '9px 12px';
        modeBanner.style.margin        = '0 12px 6px 12px';
        modeBanner.style.borderRadius  = '8px';
        modeBanner.style.fontSize      = '12px';
        modeBanner.style.lineHeight    = '1.42';
        modeBanner.style.display       = 'flex';
        modeBanner.style.flexDirection = 'column';
        modeBanner.style.gap           = '7px';

        if (st.activeDemo && st.activeDemo.demoId) {
            modeBanner.style.background = st.isDirty ? '#fef8eb' : '#eef5fc';
            modeBanner.style.border     = st.isDirty ? '1px solid #f3d28c' : '1px solid #c5daf0';
            modeBanner.style.color      = st.isDirty ? '#92400e' : '#172b3a';

            const mTxt = document.createElement('span');
            mTxt.textContent = st.isDirty
                ? ('Client Demo ' + st.activeDemo.demoId + ' has unsaved edits. Save to update this project configuration and its client links.')
                : ('Client Demo ' + st.activeDemo.demoId + (st.activeDemo.clientName ? (' · ' + st.activeDemo.clientName) : '') + ' · Saved');
            modeBanner.appendChild(mTxt);

            if (canUpdateExisting) {
                const qRow = document.createElement('div');
                qRow.style.display = 'flex';
                qRow.style.gap     = '6px';

                const qUpd = document.createElement('button');
                qUpd.type        = 'button';
                qUpd.id          = 'naDlCfgQuickUpdateBtn';
                qUpd.className   = 'na-dl-btn na-dl-btn--primary';
                qUpd.style.flex  = '1';
                qUpd.disabled    = st.isSaving || !st.isDirty;
                qUpd.textContent = st.isSaving ? 'Saving...' : 'Save Changes';
                Na__DlIcon__Lead(qUpd, 'SaveStandard');
                qUpd.addEventListener('click', () => Na__DlConfigurator__SaveDemo(false, false));
                qRow.appendChild(qUpd);

                const qRev = document.createElement('button');
                qRev.type        = 'button';
                qRev.id          = 'naDlCfgRevertDemoBtn';
                qRev.className   = 'na-dl-btn';
                qRev.hidden      = !st.isDirty;
                qRev.textContent = 'Revert';
                qRev.addEventListener('click', () => {
                    st.formDraft = {
                        projectCode : st.activeDemo.projectCode || '',
                        clientName  : st.activeDemo.clientName || '',
                        title       : st.activeDemo.title || '',
                        notes       : st.activeDemo.notes || ''
                    };
                    Na__DlConfigurator__ApplyPatch(st.activeDemo.parameters || {}, false);
                });
                qRow.appendChild(qRev);
                modeBanner.appendChild(qRow);
            }
        } else {
            modeBanner.style.background = st.isDirty ? '#fef8eb' : '#f8fafc';
            modeBanner.style.border     = st.isDirty ? '1px solid #f3d28c' : '1px solid #e2e8f0';
            modeBanner.style.color      = st.isDirty ? '#92400e' : '#475569';

            const mTxt = document.createElement('span');
            mTxt.textContent = st.isDirty
                ? ('Preview Only: standard ' + (st.baseValeId || '') + ' is never modified. Commit to a Client Demo to save or share this arrangement.')
                : ('Interactive Catalogue: adjust any setting freely for live demonstration. Nothing saves until committed to a Client Demo.');
            modeBanner.appendChild(mTxt);

            if (st.isDirty) {
                const cBtn = document.createElement('button');
                cBtn.type        = 'button';
                cBtn.id          = 'naDlCfgQuickCommitBtn';
                cBtn.className   = 'na-dl-btn na-dl-btn--primary';
                cBtn.textContent = 'Commit to Client Demo...';
                Na__DlIcon__Lead(cBtn, 'ClientDemos');
                cBtn.addEventListener('click', () => {
                    Na__DlUi__SetOpenSection('right_configure', 'cfg_save_demo', host);
                    const cliInp = host.querySelector('#naDlCfgClientName');
                    if (cliInp) cliInp.focus();
                });
                modeBanner.appendChild(cBtn);
            }
        }
        host.appendChild(modeBanner);

        const isRainwater = cfg.Configurator__EngineType === 'RainwaterSystemParametric';
        const isRoofVent  = Na__DlRoofVent__IsRoofVentAssembly(st.baseAssemblyDoc);

        if (isRoofVent) {
            const rvPresets = Na__DlRoofVent__Presets(st.baseAssemblyDoc);
            const rvDefs    = Na__DlRoofVent__ParameterDefs(st.baseAssemblyDoc);
            const rvByKey   = new Map(rvDefs.map((d) => [d.Param__Key, d]));
            const rvRules   = Na__DlRoofVent__ReadSetOutRules(st.baseAssemblyDoc);
            const rvBounds  = Na__DlRoofVent__ComputeWidthBoundsMm(params.VentBays, params.OpenerType, st.baseAssemblyDoc);

            // Section 1: Roof Vent Presets
            if (rvPresets.length > 0) {
                let matchedLabel = 'Custom';
                rvPresets.forEach((pr) => {
                    const prP = pr.Preset__Params || {};
                    if (Object.keys(prP).every((k) => String(params[k]) === String(prP[k]))) {
                        matchedLabel = (pr.Preset__Label || pr.Preset__Id).split(' (')[0];
                    }
                });

                const preAcc = Na__DlUi__CreateAccordionSection({
                    groupKey  : 'right_configure',
                    sectionId : 'cfg_rv_presets',
                    icon      : 'ShelfRoofLanterns',
                    title     : 'Roof Vent Presets',
                    badgeText : matchedLabel,
                    infoText  : [
                        Na__DlConfigurator__FillRuleTokens('One-click Vale Roof System Opening Vent arrangements: 2-Bay Default Double ETR, 3-Bay Option 2 Triple ETR, 2-Bay Manual Brass Screwjack, {RvMaxWidthMm} mm Max Span, and {RvMinSingleEtrMm} mm Min Single Vent.')
                    ],
                    scopeEl   : host
                });

                const preGrid = document.createElement('div');
                preGrid.className = 'na-dl-cfg-presets';

                rvPresets.forEach((pr) => {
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

            // Section 2: Bays & Vent Sizing (Coupled Overall Width & Bar Centres + Top Rail Section)
            const baysNum  = Number(params.VentBays) || 2;
            const widthNum = Number(params.OverallVentWidthMm) || 900;
            const ctrsNum  = Number(params.BarCentresMm) || Math.round(widthNum / baysNum);
            const pitchNum  = Number(params.PitchDeg);
            const sizeBadge = baysNum + (baysNum === 1 ? ' Bay · ' : ' Bays · ') + widthNum + 'mm (' + ctrsNum + ' c/c)'
                + (Number.isFinite(pitchNum) && Math.abs(pitchNum - rvRules.canonicalPitchDeg) > 1e-9 ? ' · ' + pitchNum + '°' : '');

            const sizeAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_rv_bays',
                icon      : 'Proportions',
                title     : 'Bays & Vent Sizing',
                badgeText : sizeBadge,
                infoText  : [
                    Na__DlConfigurator__FillRuleTokens('Set bay count (1, 2, or 3 bays), overall glaze-bar-centre span ({RvMinSingleEtrMm} mm min single ETR to {RvMaxWidthMm} mm max per Vale CAD), per-bay rafter centres, the Kerb Top Rail section and the roof pitch ({RvPitchMinDeg} to {RvPitchMaxDeg} degrees).')
                ],
                scopeEl   : host
            });

            if (rvByKey.has('VentBays')) {
                sizeAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(rvByKey.get('VentBays'), params.VentBays));
            }
            if (rvByKey.has('OverallVentWidthMm')) {
                const wDef = Object.assign({}, rvByKey.get('OverallVentWidthMm'), {
                    Param__Min : rvBounds.minOverallMm,
                    Param__Max : rvBounds.maxOverallMm
                });
                sizeAcc.bodyEl.appendChild(Na__DlConfigurator__BuildIntegerControl(wDef, widthNum));
            }
            if (rvByKey.has('BarCentresMm')) {
                const cDef = Object.assign({}, rvByKey.get('BarCentresMm'), {
                    Param__Min : rvBounds.minBarCentresMm,
                    Param__Max : rvBounds.maxBarCentresMm
                });
                sizeAcc.bodyEl.appendChild(Na__DlConfigurator__BuildIntegerControl(cDef, ctrsNum));
            }
            if (rvByKey.has('TopRailWidthMm')) {
                sizeAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(rvByKey.get('TopRailWidthMm'), params.TopRailWidthMm));
            }
            if (rvByKey.has('VentUpSlopeMm')) {
                sizeAcc.bodyEl.appendChild(Na__DlConfigurator__BuildIntegerControl(rvByKey.get('VentUpSlopeMm'), params.VentUpSlopeMm));
            }
            if (rvByKey.has('IntoEaves')) {
                sizeAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSegmentedControl(rvByKey.get('IntoEaves'), params.IntoEaves, { off : 'Standard', on : 'Into Eaves' }));
            }
            if (rvByKey.has('PitchDeg')) {
                sizeAcc.bodyEl.appendChild(Na__DlConfigurator__BuildPitchControl(rvByKey.get('PitchDeg'), params.PitchDeg));
            }
            host.appendChild(sizeAcc.sectionEl);

            // Section 3: Opener Mechanism & Controls (maximum angles from SetOutRules)
            const isManualOp = params.OpenerType === 'manual';
            const etrDegTxt  = ' (' + rvRules.maxAngleDeg.etr + '°)';
            const opBadge    = isManualOp
                ? ('Manual Brass (' + rvRules.maxAngleDeg.manual + '°)')
                : (params.ShowSensorsAndControl === 'off' ? ('ETR Motor' + etrDegTxt) : ('ETR + Sensors' + etrDegTxt));

            const opAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_rv_opener',
                icon      : 'Animated',
                title     : 'Opener & Controls',
                badgeText : opBadge,
                infoText  : [
                    Na__DlConfigurator__FillRuleTokens('Choose between the motorised ETR Chain Actuator (0 to {RvEtrMaxDeg} degrees with rain sensor & Vale 100-T brass thermostat) and the Manual Brass Wind-Up Screwjack (0 to {RvManualMaxDeg} degrees, 2.0 mm thread lead).')
                ],
                scopeEl   : host
            });

            if (rvByKey.has('OpenerType')) {
                opAcc.bodyEl.appendChild(Na__DlConfigurator__BuildGraphicCards(rvByKey.get('OpenerType'), params.OpenerType, Na__DlConfigurator__OPENER_CARDS));
            }
            if (!isManualOp && rvByKey.has('ShowSensorsAndControl')) {
                opAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSegmentedControl(rvByKey.get('ShowSensorsAndControl'), params.ShowSensorsAndControl, { on : 'Fitted', off : 'Actuator Only' }));
            }
            host.appendChild(opAcc.sectionEl);

            // Section 4: Roof & Hardware Finishes (Verified DataLib v1.15.0 SketchUpName Keys)
            const extShort = Na__DlConfigurator__SHORT_FINISH[params.ExternalFinishMat] || 'Anthracite';
            const intShort = Na__DlConfigurator__SHORT_FINISH[params.InternalFinishMat] || 'Vale White';

            const rvFinAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_rv_finishes',
                icon      : 'Approved',
                title     : 'Roof & Hardware Finishes',
                badgeText : extShort + ' / ' + intShort,
                infoText  : [
                    'Select exterior powder-coated aluminium capping colours, interior painted or stained joinery finishes, and solid brass, bronze, or brushed steel hardware.'
                ],
                scopeEl   : host
            });

            const extSwWrap = document.createElement('div');
            extSwWrap.className = 'na-dl-cfg-field';

            const extSwHead = document.createElement('div');
            extSwHead.className = 'na-dl-field-head';
            const extSwLblWrap  = document.createElement('div');
            extSwLblWrap.className = 'na-dl-slider-field__label-wrap';
            const extSwLbl = document.createElement('span');
            extSwLbl.className   = 'na-dl-slider-field__label';
            extSwLbl.textContent = 'Exterior Capping Swatch';
            extSwLblWrap.appendChild(extSwLbl);
            const extSwTip = Na__DlUi__InfoBubble(
                'Exterior Capping Swatch',
                'Applies a Vale Paint Card or Farrow & Ball powder-coat colour across exterior sash extrusions, mullion caps, cill weatherings, and glaze bar caps.'
            );
            if (extSwTip) extSwLblWrap.appendChild(extSwTip);
            extSwHead.appendChild(extSwLblWrap);

            const extSwGrid = document.createElement('div');
            extSwGrid.className = 'na-dl-swatch-grid';

            Na__DlConfigurator__PAINT_SWATCHES.forEach((sw) => {
                const sb = document.createElement('button');
                sb.type                  = 'button';
                sb.className             = 'na-dl-swatch-btn' + (params.ExternalFinishMat === sw.id ? ' is-active' : '');
                sb.dataset.paintSwatchId = sw.id;

                const chip = document.createElement('span');
                chip.className        = 'na-dl-swatch-chip';
                chip.style.background = sw.colour;

                const txt = document.createElement('span');
                txt.className   = 'na-dl-swatch-label';
                txt.textContent = sw.label;

                sb.append(chip, txt);
                sb.addEventListener('click', () => {
                    Na__DlConfigurator__ApplyPatch({ ExternalFinishMat : sw.id }, true);
                });
                extSwGrid.appendChild(sb);
            });

            extSwWrap.append(extSwHead, extSwGrid);
            rvFinAcc.bodyEl.appendChild(extSwWrap);

            ['ExternalFinishMat', 'InternalFinishMat', 'HardwareFinishMat'].forEach((k) => {
                if (rvByKey.has(k)) {
                    rvFinAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(rvByKey.get(k), params[k]));
                }
            });
            host.appendChild(rvFinAcc.sectionEl);
        } else if (isRainwater) {
            // Section 1: Rainwater System Presets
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
                    sectionId : 'cfg_rwp_presets',
                    icon      : 'ShelfRoofLanterns',
                    title     : 'Rainwater Presets',
                    badgeText : matchedLabel,
                    infoText  : [
                        'One-click standard Vale cast rainwater configurations: straight drop, cill/plinth S-bends, cill band bypass, 45-degree corner, and 2.5" slimline.'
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

            // Section 2: Height & Cill Offset Elbow
            const offBadge = params.OffsetStyle === 'straight'
                ? ((params.OverallHeightMm || 2400) + 'mm · Straight')
                : ((params.OverallHeightMm || 2400) + 'mm · Cill ' + (params.CillHeightMm || 750) + 'mm');

            const geomAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_rwp_height_cill',
                icon      : 'Proportions',
                title     : 'Height & Cill Offset',
                badgeText : offBadge,
                infoText  : [
                    'Set overall drop height from ground datum to hopper rim, choose whether an S-bend elbow clears a projecting masonry cill or plinth, and set the cill elevation.'
                ],
                scopeEl   : host
            });

            ['OverallHeightMm', 'OffsetStyle', 'CillHeightMm'].forEach((k) => {
                const d = byKey.get(k);
                if (!d) return;
                if (k === 'CillHeightMm' && params.OffsetStyle === 'straight') return;
                geomAcc.bodyEl.appendChild(
                    d.Param__Kind === 'integer'
                        ? Na__DlConfigurator__BuildIntegerControl(d, params[k])
                        : Na__DlConfigurator__BuildSelectControl(d, params[k])
                );
            });
            host.appendChild(geomAcc.sectionEl);

            // Section 3: Hopper Head & Pipe Bore
            const hopShort = ({
                '52_1001' : 'Rect',
                '52_1002' : 'Serp 220',
                '52_1003' : 'Serp Deep',
                '52_1004' : 'Corner 45°',
                'none'    : 'Domed Cap'
            })[params.HopperStyle] || 'Hopper';
            const boreShort = params.PipeSize === '2p5in' ? '2.5"' : '3"';

            const hopAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_rwp_hopper_bore',
                icon      : 'TierComponents',
                title     : 'Hopper & Pipe Bore',
                badgeText : boreShort + ' · ' + hopShort,
                infoText  : [
                    'Switch between Vale Serpentine, Standard Rectangular, and 45-degree External Corner cast hoppers or a Domed Top Cap, in 3" (76.2mm) or 2.5" (67mm) bore.'
                ],
                scopeEl   : host
            });

            ['PipeSize', 'HopperStyle'].forEach((k) => {
                const d = byKey.get(k);
                if (d) hopAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(d, params[k]));
            });
            host.appendChild(hopAcc.sectionEl);

            // Section 4: Wall Brackets & Discharge Shoe
            const brkBadge = (params.HopperStyle === '52_1004' ? 'Corner V' : (params.BracketSpacingMm || 750) + 'mm')
                + ' · ' + (params.BottomTermination === 'shoe' ? 'Shoe' : 'Drain');

            const brkAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_rwp_brackets',
                icon      : 'Parts',
                title     : 'Brackets & Discharge',
                badgeText : brkBadge,
                infoText  : [
                    'Configure wall bracket style and maximum vertical spacing along the downpipe runs, plus ground-level discharge shoe or direct drain gully termination.'
                ],
                scopeEl   : host
            });

            ['BracketStyle', 'BracketSpacingMm', 'BottomTermination'].forEach((k) => {
                const d = byKey.get(k);
                if (!d) return;
                if (k === 'BracketStyle' && params.HopperStyle === '52_1004') {
                    const noteEl = document.createElement('div');
                    noteEl.style.fontSize     = '12px';
                    noteEl.style.color        = '#475569';
                    noteEl.style.padding      = '6px 9px';
                    noteEl.style.background   = '#f8fafc';
                    noteEl.style.border       = '1px solid #e2e8f0';
                    noteEl.style.borderRadius = '6px';
                    noteEl.textContent        = 'Bracket Style: 90° External Corner V-Bracket (52_1007) auto-selected for Corner Hopper.';
                    brkAcc.bodyEl.appendChild(noteEl);
                    return;
                }
                brkAcc.bodyEl.appendChild(
                    d.Param__Kind === 'integer'
                        ? Na__DlConfigurator__BuildIntegerControl(d, params[k])
                        : Na__DlConfigurator__BuildSelectControl(d, params[k])
                );
            });
            host.appendChild(brkAcc.sectionEl);

            // Section 5: Cast Paint & Fixing Finishes
            const pShort = Na__DlConfigurator__SHORT_FINISH[params.PaintFinishMat] || 'Vale White';
            const bShort = Na__DlConfigurator__SHORT_FINISH[params.BoltFinishMat] || 'Brushed Steel';

            const rwpFinAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_configure',
                sectionId : 'cfg_rwp_finishes',
                icon      : 'Approved',
                title     : 'Paint & Finishes',
                badgeText : pShort,
                infoText  : [
                    'Apply Vale Paint Card or Farrow & Ball powder-coat colours across the cast aluminium rainwater system and choose M8 fixing bolt finishes.'
                ],
                scopeEl   : host
            });

            const paintWrap = document.createElement('div');
            paintWrap.className = 'na-dl-cfg-field';

            const paintHead = document.createElement('div');
            paintHead.className = 'na-dl-field-head';
            const paintLblWrap  = document.createElement('div');
            paintLblWrap.className = 'na-dl-slider-field__label-wrap';
            const paintLbl = document.createElement('span');
            paintLbl.className   = 'na-dl-slider-field__label';
            paintLbl.textContent = 'Cast Paint Swatch';
            paintLblWrap.appendChild(paintLbl);
            paintHead.appendChild(paintLblWrap);

            const paintGrid = document.createElement('div');
            paintGrid.className = 'na-dl-swatch-grid';

            Na__DlConfigurator__PAINT_SWATCHES.forEach((sw) => {
                const sb = document.createElement('button');
                sb.type                 = 'button';
                sb.className            = 'na-dl-swatch-btn' + (params.PaintFinishMat === sw.id ? ' is-active' : '');
                sb.dataset.paintSwatchId = sw.id;

                const chip = document.createElement('span');
                chip.className        = 'na-dl-swatch-chip';
                chip.style.background = sw.colour;

                const txt = document.createElement('span');
                txt.className   = 'na-dl-swatch-label';
                txt.textContent = sw.label;

                sb.append(chip, txt);
                sb.addEventListener('click', () => {
                    Na__DlConfigurator__ApplyPatch({ PaintFinishMat : sw.id }, true);
                });
                paintGrid.appendChild(sb);
            });

            paintWrap.append(paintHead, paintGrid);
            rwpFinAcc.bodyEl.appendChild(paintWrap);

            if (byKey.has('PaintFinishMat')) {
                rwpFinAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(byKey.get('PaintFinishMat'), params.PaintFinishMat));
            }
            if (byKey.has('BoltFinishMat')) {
                rwpFinAcc.bodyEl.appendChild(Na__DlConfigurator__BuildSelectControl(byKey.get('BoltFinishMat'), params.BoltFinishMat));
            }
            host.appendChild(rwpFinAcc.sectionEl);
        } else {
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
        }

        // Section 6: Commit to Client Demo (Catalogue Mode) vs Edit & Save Client Demo (Demo Mode)
        const saveBadge = st.activeDemo
            ? (st.isDirty ? 'Unsaved' : 'Saved')
            : (st.isDirty ? 'Preview' : 'Catalogue');
        const saveAcc   = Na__DlUi__CreateAccordionSection({
            groupKey  : 'right_configure',
            sectionId : 'cfg_save_demo',
            icon      : 'ClientDemos',
            title     : st.activeDemo ? 'Edit & Save Client Demo' : 'Commit to Client Demo',
            badgeText : saveBadge,
            infoText  : [
                st.activeDemo
                    ? 'Update this saved project configuration in place (keeping existing client share links live) or duplicate it as a new demonstration.'
                    : 'Commits your live preview into a dedicated project Client Demonstration (DMO-*) with an un-exploded 4:3 WebP thumbnail, leaving the base catalogue standard untouched.'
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
            inp.addEventListener('input', (ev) => {
                onInput(ev.target.value);
                Na__DlConfigurator__SyncDirtyIndicatorsInPlace();
            });
            lbl.append(sp, inp);
            return lbl;
        };

        row2Col.append(
            mkTextInput('Project Code', 'naDlCfgProjectCode', 'e.g. 64616', st.formDraft.projectCode, (v) => { st.formDraft.projectCode = v; }),
            mkTextInput('Client / Practice', 'naDlCfgClientName', 'e.g. Mr & Mrs Garnett', st.formDraft.clientName, (v) => { st.formDraft.clientName = v; })
        );

        const ttlPlaceholder = isRoofVent
            ? 'e.g. Plot 4 Orangery - 2-Bay ETR Roof Vent'
            : (isRainwater ? 'e.g. Orangery Front 3" Serpentine Downpipe' : 'e.g. Front Orangery 6-Pane Casement');
        const ttlField = mkTextInput('Title', 'naDlCfgTitle', ttlPlaceholder, st.formDraft.title, (v) => { st.formDraft.title = v; });
        const ntsField = mkTextInput('Internal Note', 'naDlCfgNotes', 'Optional note for Vale team', st.formDraft.notes, (v) => { st.formDraft.notes = v; });

        const btnRow = document.createElement('div');
        btnRow.style.display = 'flex';
        btnRow.style.gap     = '6px';

        if (canUpdateExisting) {
            const updBtn = document.createElement('button');
            updBtn.type        = 'button';
            updBtn.id          = 'naDlCfgUpdateDemoBtn';
            updBtn.className   = 'na-dl-btn na-dl-btn--primary';
            updBtn.style.flex  = '1';
            updBtn.disabled    = st.isSaving;
            updBtn.textContent = st.isSaving ? 'Saving...' : 'Save Changes';
            Na__DlIcon__Lead(updBtn, 'SaveStandard');
            updBtn.addEventListener('click', () => Na__DlConfigurator__SaveDemo(false, false));
            btnRow.appendChild(updBtn);
        }

        const saveNewBtn = document.createElement('button');
        saveNewBtn.type        = 'button';
        saveNewBtn.id          = 'naDlCfgSaveNewDemoBtn';
        saveNewBtn.className   = 'na-dl-btn';
        saveNewBtn.style.flex  = '1';
        saveNewBtn.disabled    = st.isSaving;
        saveNewBtn.textContent = canUpdateExisting ? 'Duplicate as New' : (st.isSaving ? 'Saving...' : 'Commit as Demo');
        Na__DlIcon__Lead(saveNewBtn, canUpdateExisting ? 'Duplicate' : 'SaveStandard');
        saveNewBtn.addEventListener('click', () => Na__DlConfigurator__SaveDemo(true, false));
        btnRow.appendChild(saveNewBtn);

        const saveShareBtn = document.createElement('button');
        saveShareBtn.type        = 'button';
        saveShareBtn.id          = 'naDlCfgSaveAndShareBtn';
        saveShareBtn.className   = canUpdateExisting ? 'na-dl-btn' : 'na-dl-btn na-dl-btn--primary';
        saveShareBtn.style.width = '100%';
        saveShareBtn.disabled    = st.isSaving;
        saveShareBtn.textContent = st.isSaving
            ? 'Capturing 3D & Saving...'
            : (canUpdateExisting ? 'Save & Open Share Links' : 'Commit & Share Client Link');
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
        Na__DlConfigurator__SaveFromBridge,
        Na__DlConfigurator__Render
    };

// endregion -------------------------------------------------------------------
