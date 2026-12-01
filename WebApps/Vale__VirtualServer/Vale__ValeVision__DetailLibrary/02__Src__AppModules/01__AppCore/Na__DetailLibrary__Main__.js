// =============================================================================
// VALEVISION DETAIL LIBRARY - APPLICATION COMPOSITION ROOT
// =============================================================================
//
// FILE       : Na__DetailLibrary__Main__.js
// NAMESPACE  : Na__DlMain
// MODULE     : AppCore - Main Controller, Routing, Dock UI & MCP Page Bridge
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Coordinate sign-in / client-link gate, Gallery <-> Client Demos
//              <-> 3D Viewer routing, MaxEngine Studio Stage, Custom
//              Configurator Mode, Left-to-Right Assembly Outliner, Kinematics
//              & Exploded sliders, Section/Measure tools, Save Thumbnail,
//              Authoring Studio, and the Playwright MCP bridge
// CREATED    : 01-Dec-2026
//
// =============================================================================

import {
    Na__DlApi__ShowToast,
    Na__DlApi__SetShareToken,
    Na__DlApi__RequestJson
} from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import {
    Na__DlEngine__State,
    Na__DlEngine__Initialize,
    Na__DlEngine__SetGridVisible,
    Na__DlEngine__SetWhitecardMode,
    Na__DlEngine__ZoomExtents,
    Na__DlEngine__ApplyCameraScene,
    Na__DlEngine__RequestRender
} from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';
import {
    Na__DlBuilder__MountDetailBundle,
    Na__DlBuilder__ApplyFocusState
} from '../15__System__ObjectLibraryLoader/Na__DetailLibrary__SceneBuilder__.js';
import {
    Na__DlGallery__Initialize,
    Na__DlGallery__SetData,
    Na__DlGallery__SetActiveTab,
    Na__DlGallery__FocusSearch
} from '../20__Feature__DetailGallery/Na__DetailLibrary__GalleryView__.js';
import {
    Na__DlKinematics__Initialize,
    Na__DlKinematics__BindScene,
    Na__DlKinematics__SetJointValue,
    Na__DlKinematics__SetExplodeFactor,
    Na__DlKinematics__SetSuspended,
    Na__DlKinematics__GetSnapshot
} from '../25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js';
import {
    Na__DlOutliner__Initialize,
    Na__DlOutliner__BindScene,
    Na__DlOutliner__RevealNode
} from '../26__System__AssemblyOutliner/Na__DetailLibrary__AssemblyOutliner__.js';
import { Na__DlInspector__RenderPartSection } from '../30__System__ViewerTools/Na__DetailLibrary__InspectorAndViews2d__.js';
import {
    Na__DlTools3d__State,
    Na__DlTools3d__Initialize,
    Na__DlTools3d__BindScene,
    Na__DlTools3d__UpdateSection,
    Na__DlTools3d__RebuildCalloutDom
} from '../41__System__CrossSectionCut/Na__DetailLibrary__SectionMeasureCallouts__.js';
import {
    Na__DlAuthor__SaveCurrentThumbnail,
    Na__DlAuthor__RenderPanelSection
} from '../70__Feature__AuthoringStudio/Na__DetailLibrary__AuthoringStudio__.js';
import {
    Na__DlParametric__HasConfigurator,
    Na__DlParametric__SummarizeParams
} from '../72__Feature__CustomConfigurator/Na__DetailLibrary__ParametricBuilder__.js';
import {
    Na__DlConfigurator__Initialize,
    Na__DlConfigurator__BindDetail,
    Na__DlConfigurator__GetSnapshot,
    Na__DlConfigurator__ApplyPatch
} from '../72__Feature__CustomConfigurator/Na__DetailLibrary__CustomConfigurator__.js';
import { Na__DlShares__OpenModal } from '../93__Feature__ClientLinks/Na__DetailLibrary__ClientLinks__.js';


// -----------------------------------------------------------------------------
// REGION | Application State
// -----------------------------------------------------------------------------

    const Na__DlMain__State = {
        appConfig     : null,
        isClientLink  : false,
        canAuthor     : false,
        canConfigure  : true,
        indexPayload  : null,
        activeValeId  : null,
        activeDemoId  : null,
        sceneCtx      : null,
        selectedEntry : null,
        focusMode     : 'highlight',                                            // <-- 'highlight' | 'ghost' | 'isolate'
        activeSceneId : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Header & Demo Counter Sync
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Keep Header Buttons Synchronised With Current State
    // ------------------------------------------------------------
    function Na__DlMain__SyncHeaderControls() {
        if (Na__DlMain__State.isClientLink) return;

        const demosBtn = document.getElementById('naDlDemosBtn');
        if (demosBtn && Na__DlMain__State.indexPayload) {
            const cnt = Number(Na__DlMain__State.indexPayload.demoCount) || 0;
            demosBtn.textContent = cnt > 0 ? ('Client Demos (' + cnt + ')') : 'Client Demos';
        }

        const cfgToggle = document.getElementById('naDlConfiguratorToggle');
        const cfgDrawer = document.getElementById('naDlConfiguratorDrawer');
        if (cfgToggle && cfgDrawer) {
            const inViewer = !document.getElementById('naDlViewerRoot').hidden;
            const rawAsm   = Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.rawBundle
                ? Na__DlMain__State.sceneCtx.rawBundle.record
                : null;
            const supported = inViewer && Na__DlMain__State.canConfigure && Na__DlParametric__HasConfigurator(rawAsm);
            cfgToggle.hidden = !supported;
            cfgToggle.classList.toggle('na-dl-btn--active', supported && !cfgDrawer.hidden);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Update Header Subtitle for Standard or Custom Demo
    // ------------------------------------------------------------
    function Na__DlMain__UpdateViewerSubtitle() {
        const subEl = document.getElementById('naDlHeaderSubtitle');
        const ctx   = Na__DlMain__State.sceneCtx;
        if (!subEl || !ctx || !ctx.assemblyDoc) return;

        const ident = ctx.assemblyDoc.DetailAssembly__Record__Identity || {};
        const demo  = (ctx.rawBundle && ctx.rawBundle.customDemo) || Na__DlConfigurator__GetSnapshot().activeDemo;

        if (demo && demo.demoId) {
            if (Na__DlMain__State.isClientLink) {
                subEl.textContent = (demo.clientName ? (demo.clientName + ' · ') : '') + (demo.title || ident.Identity__Name || 'Custom Detail');
            } else {
                subEl.textContent = demo.demoId + ' · ' + (demo.title || ident.Identity__Name || '') + ' (Base ' + (ident.Identity__ValeId || '') + ')';
            }
            return;
        }

        subEl.textContent = (ident.Identity__ValeId ? (ident.Identity__ValeId + ' · ') : '') + (ident.Identity__Name || 'Detail Viewer');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Bottom Bar & Right Dock UI Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Render Bottom Bar (Saved Camera Scenes + Joint & Explode Sliders)
    // ------------------------------------------------------------
    function Na__DlMain__RenderBottomBar() {
        const bar = document.getElementById('naDlBottomBar');
        if (!bar) return;
        bar.innerHTML = '';

        const ctx    = Na__DlMain__State.sceneCtx;
        const asmDoc = ctx ? ctx.assemblyDoc : null;
        if (!asmDoc) {
            bar.hidden = true;
            return;
        }

        const scenes   = asmDoc.DetailAssembly__Record__Scenes || [];
        const snap     = Na__DlKinematics__GetSnapshot();
        const isClient = Na__DlMain__State.isClientLink;

        if (!scenes.length && !snap.joints.length && (!snap.explodeEnabled || isClient)) {
            bar.hidden = true;
            return;
        }
        bar.hidden = false;

        // 1. Saved Camera Scenes Strip
        if (scenes.length > 0) {
            const scenesStrip = document.createElement('div');
            scenesStrip.className = 'na-dl-scenes-strip';

            scenes.forEach((sc) => {
                if (isClient && sc.Scene__Explode > 0) return;                  // <-- Keep client view focused on realistic assembled poses
                const b = document.createElement('button');
                b.type        = 'button';
                b.className   = 'na-dl-scene-btn' + (Na__DlMain__State.activeSceneId === sc.Scene__Id ? ' is-active' : '');
                b.textContent = sc.Scene__Label || sc.Scene__Id;
                b.addEventListener('click', () => {
                    Na__DlMain__ApplySavedSceneFull(sc);
                });
                scenesStrip.appendChild(b);
            });
            bar.appendChild(scenesStrip);
        }

        // 2. Interactive Hinge / Slide Sliders
        snap.joints.forEach((j) => {
            const grp = document.createElement('label');
            grp.className = 'na-dl-slider-group';

            const lbl = document.createElement('span');
            lbl.textContent = j.label + ':';

            const rng = document.createElement('input');
            rng.type  = 'range';
            rng.min   = String(j.minValue);
            rng.max   = String(j.maxValue);
            rng.step  = '1';
            rng.value = String(j.currentValue);
            rng.dataset.jointSliderId = j.id;

            const readout = document.createElement('span');
            readout.className   = 'na-dl-slider-readout';
            readout.textContent = Math.round(j.currentValue) + '°';
            readout.dataset.jointReadoutId = j.id;

            rng.addEventListener('input', (ev) => {
                const v = Number(ev.target.value);
                Na__DlKinematics__SetJointValue(j.id, v);
            });

            grp.append(lbl, rng, readout);
            bar.appendChild(grp);
        });

        // 3. Exploded Assembly Slider (Staff Mode)
        if (snap.explodeEnabled && !isClient) {
            const exGrp = document.createElement('label');
            exGrp.className = 'na-dl-slider-group';

            const exLbl = document.createElement('span');
            exLbl.textContent = 'Explode:';

            const exRng = document.createElement('input');
            exRng.type  = 'range';
            exRng.min   = '0';
            exRng.max   = '100';
            exRng.step  = '1';
            exRng.value = String(Math.round(snap.explodeFactor * 100));
            exRng.id    = 'naDlExplodeSlider';

            const exOut = document.createElement('span');
            exOut.className   = 'na-dl-slider-readout';
            exOut.id          = 'naDlExplodeReadout';
            exOut.textContent = Math.round(snap.explodeFactor * 100) + '%';

            exRng.addEventListener('input', (ev) => {
                Na__DlKinematics__SetExplodeFactor(Number(ev.target.value) / 100.0);
            });

            exGrp.append(exLbl, exRng, exOut);
            bar.appendChild(exGrp);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep Slider Positions in Step During 3D Click Animations
    // ------------------------------------------------------------
    function Na__DlMain__SyncSlidersFromPose(snap) {
        if (!snap) return;
        snap.joints.forEach((j) => {
            const rng = document.querySelector('[data-joint-slider-id="' + j.id + '"]');
            const out = document.querySelector('[data-joint-readout-id="' + j.id + '"]');
            if (rng && document.activeElement !== rng) rng.value = String(j.currentValue);
            if (out) out.textContent = Math.round(j.currentValue) + '°';
        });
        const exRng = document.getElementById('naDlExplodeSlider');
        const exOut = document.getElementById('naDlExplodeReadout');
        if (exRng && document.activeElement !== exRng) exRng.value = String(Math.round(snap.explodeFactor * 100));
        if (exOut) exOut.textContent = Math.round(snap.explodeFactor * 100) + '%';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Camera + Joint Poses + Explode From Saved Scene
    // ------------------------------------------------------------
    function Na__DlMain__ApplySavedSceneFull(sc) {
        if (!sc) return;
        Na__DlMain__State.activeSceneId = sc.Scene__Id;
        Na__DlEngine__ApplyCameraScene(sc);

        const poses = sc.Scene__JointPoses || {};
        Object.keys(poses).forEach((jid) => {
            Na__DlKinematics__SetJointValue(jid, poses[jid]);
        });
        if (Number.isFinite(sc.Scene__Explode)) {
            Na__DlKinematics__SetExplodeFactor(sc.Scene__Explode);
        }
        Na__DlMain__RenderBottomBar();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Rebuild 3D Scene Live When Custom Configurator Changes
    // ------------------------------------------------------------
    async function Na__DlMain__RebuildParametricScene(newParams) {
        const curCtx = Na__DlMain__State.sceneCtx;
        if (!curCtx || !curCtx.rawBundle) return;

        // Preserve current camera pose, hinge opening angles, and explode slider
        const prevSnap   = Na__DlKinematics__GetSnapshot();
        const savedCamP  = Na__DlEngine__State.camera ? Na__DlEngine__State.camera.position.clone() : null;
        const savedCamT  = Na__DlEngine__State.controls ? Na__DlEngine__State.controls.target.clone() : null;

        const nextCtx = await Na__DlBuilder__MountDetailBundle(curCtx.rawBundle, newParams);
        Na__DlMain__State.sceneCtx      = nextCtx;
        Na__DlMain__State.selectedEntry = null;

        Na__DlKinematics__BindScene(nextCtx);
        Na__DlOutliner__BindScene(nextCtx);
        Na__DlTools3d__BindScene(nextCtx);

        prevSnap.joints.forEach((j) => {
            Na__DlKinematics__SetJointValue(j.id, j.currentValue);
        });
        if (prevSnap.explodeEnabled && prevSnap.explodeFactor > 0) {
            Na__DlKinematics__SetExplodeFactor(prevSnap.explodeFactor);
        }

        if (savedCamP && savedCamT && Na__DlEngine__State.camera && Na__DlEngine__State.controls) {
            Na__DlEngine__State.camera.position.copy(savedCamP);
            Na__DlEngine__State.controls.target.copy(savedCamT);
            Na__DlEngine__State.orbitTarget.copy(savedCamT);
            Na__DlEngine__State.controls.update();
        }

        if (Na__DlTools3d__State.sectionEnabled) {
            Na__DlTools3d__UpdateSection();
        }

        Na__DlEngine__RequestRender();
        Na__DlMain__RenderBottomBar();
        Na__DlMain__RenderRightDock();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Render Employee / Manager Right Tools Dock
    // ------------------------------------------------------------
    function Na__DlMain__RenderRightDock() {
        const dock = document.getElementById('naDlRightDock');
        if (!dock || Na__DlMain__State.isClientLink) return;
        dock.innerHTML = '';

        const ctx = Na__DlMain__State.sceneCtx;
        if (!ctx || !ctx.bundle) return;

        // Section 1: Stage & Display Controls
        const stageSec = document.createElement('div');
        stageSec.className = 'na-dl-panel-section';
        stageSec.innerHTML = '<h4 class="na-dl-panel-heading">3D Stage & Display</h4>';

        const stageBtns = document.createElement('div');
        stageBtns.style.display  = 'flex';
        stageBtns.style.flexWrap = 'wrap';
        stageBtns.style.gap      = '6px';

        const fitBtn = document.createElement('button');
        fitBtn.type         = 'button';
        fitBtn.className    = 'na-dl-btn';
        fitBtn.style.height = '30px';
        fitBtn.textContent  = 'Fit View (F)';
        fitBtn.addEventListener('click', () => Na__DlEngine__ZoomExtents());

        const pbrBtn = document.createElement('button');
        pbrBtn.type         = 'button';
        pbrBtn.className    = 'na-dl-btn' + (Na__DlEngine__State.whitecardMode ? ' na-dl-btn--active' : '');
        pbrBtn.style.height = '30px';
        pbrBtn.textContent  = Na__DlEngine__State.whitecardMode ? 'Mode: Whitecard' : 'Mode: MaxEngine PBR';
        pbrBtn.addEventListener('click', async () => {
            await Na__DlEngine__SetWhitecardMode(!Na__DlEngine__State.whitecardMode);
            Na__DlMain__RenderRightDock();
        });

        const gridBtn = document.createElement('button');
        gridBtn.type         = 'button';
        gridBtn.className    = 'na-dl-btn' + (Na__DlEngine__State.gridVisible ? ' na-dl-btn--active' : '');
        gridBtn.style.height = '30px';
        gridBtn.textContent  = 'Grid';
        gridBtn.addEventListener('click', () => {
            Na__DlEngine__SetGridVisible(!Na__DlEngine__State.gridVisible);
            Na__DlMain__RenderRightDock();
        });

        const pinsBtn = document.createElement('button');
        pinsBtn.type         = 'button';
        pinsBtn.className    = 'na-dl-btn' + (Na__DlTools3d__State.calloutsVisible ? ' na-dl-btn--active' : '');
        pinsBtn.style.height = '30px';
        pinsBtn.textContent  = 'Callouts';
        pinsBtn.addEventListener('click', () => {
            Na__DlTools3d__State.calloutsVisible = !Na__DlTools3d__State.calloutsVisible;
            Na__DlTools3d__RebuildCalloutDom();
            Na__DlMain__RenderRightDock();
        });

        stageBtns.append(fitBtn, pbrBtn, gridBtn, pinsBtn);
        stageSec.appendChild(stageBtns);
        dock.appendChild(stageSec);

        // Section 2: Live Cross-Section Plane & 3D Measure Tool
        const toolsSec = document.createElement('div');
        toolsSec.className = 'na-dl-panel-section';
        toolsSec.innerHTML = '<h4 class="na-dl-panel-heading">Section Cut & 3D Measure</h4>';

        const toolRow = document.createElement('div');
        toolRow.style.display  = 'flex';
        toolRow.style.flexWrap = 'wrap';
        toolRow.style.gap      = '6px';

        const secToggle = document.createElement('button');
        secToggle.type         = 'button';
        secToggle.className    = 'na-dl-btn' + (Na__DlTools3d__State.sectionEnabled ? ' na-dl-btn--active' : '');
        secToggle.style.height = '30px';
        secToggle.textContent  = 'Section Cut (X)';
        secToggle.addEventListener('click', () => {
            Na__DlTools3d__State.sectionEnabled = !Na__DlTools3d__State.sectionEnabled;
            Na__DlTools3d__UpdateSection();
            Na__DlMain__RenderRightDock();
        });

        const measToggle = document.createElement('button');
        measToggle.type         = 'button';
        measToggle.className    = 'na-dl-btn' + (Na__DlTools3d__State.measureActive ? ' na-dl-btn--active' : '');
        measToggle.style.height = '30px';
        measToggle.textContent  = 'Measure (M)';
        measToggle.addEventListener('click', () => {
            Na__DlTools3d__State.measureActive    = !Na__DlTools3d__State.measureActive;
            Na__DlTools3d__State.measurePendingPt = null;
            Na__DlKinematics__SetSuspended(Na__DlTools3d__State.measureActive);
            if (Na__DlTools3d__State.measureActive) {
                Na__DlApi__ShowToast('3D Measure active: click two points on the detail.');
            }
            Na__DlMain__RenderRightDock();
        });

        if (Na__DlTools3d__State.measurements.length > 0) {
            const clrMeas = document.createElement('button');
            clrMeas.type         = 'button';
            clrMeas.className    = 'na-dl-btn';
            clrMeas.style.height = '30px';
            clrMeas.textContent  = 'Clear (' + Na__DlTools3d__State.measurements.length + ')';
            clrMeas.addEventListener('click', () => {
                Na__DlTools3d__State.measurements = [];
                Na__DlEngine__State.needsRender   = true;
                Na__DlMain__RenderRightDock();
            });
            toolRow.appendChild(clrMeas);
        }

        toolRow.prepend(secToggle, measToggle);
        toolsSec.appendChild(toolRow);

        if (Na__DlTools3d__State.sectionEnabled) {
            const secCtrls = document.createElement('div');
            secCtrls.style.marginTop     = '10px';
            secCtrls.style.display       = 'flex';
            secCtrls.style.flexDirection = 'column';
            secCtrls.style.gap           = '8px';

            const axisRow = document.createElement('div');
            axisRow.style.display = 'flex';
            axisRow.style.gap     = '5px';

            [['X', 'Vertical Cut'], ['Y', 'Plan Cut'], ['Z', 'Depth Cut']].forEach(([ax, lbl]) => {
                const ab = document.createElement('button');
                ab.type           = 'button';
                ab.className      = 'na-dl-btn' + (Na__DlTools3d__State.sectionAxis === ax ? ' na-dl-btn--active' : '');
                ab.style.height   = '26px';
                ab.style.fontSize = '11.5px';
                ab.textContent    = lbl;
                ab.addEventListener('click', () => {
                    Na__DlTools3d__State.sectionAxis = ax;
                    Na__DlTools3d__UpdateSection();
                    Na__DlMain__RenderRightDock();
                });
                axisRow.appendChild(ab);
            });

            const flipB = document.createElement('button');
            flipB.type           = 'button';
            flipB.className      = 'na-dl-btn';
            flipB.style.height   = '26px';
            flipB.style.fontSize = '11.5px';
            flipB.textContent    = 'Flip';
            flipB.addEventListener('click', () => {
                Na__DlTools3d__State.sectionFlipped = !Na__DlTools3d__State.sectionFlipped;
                Na__DlTools3d__UpdateSection();
            });
            axisRow.appendChild(flipB);

            const secRng = document.createElement('input');
            secRng.type  = 'range';
            secRng.min   = '5';
            secRng.max   = '95';
            secRng.value = String(Math.round(Na__DlTools3d__State.sectionFraction * 100));
            secRng.addEventListener('input', (ev) => {
                Na__DlTools3d__State.sectionFraction = Number(ev.target.value) / 100.0;
                Na__DlTools3d__UpdateSection();
            });

            secCtrls.append(axisRow, secRng);
            toolsSec.appendChild(secCtrls);
        }
        dock.appendChild(toolsSec);

        // Section 3: Selected Element Part Inspector + 2D Views
        const partSec = document.createElement('div');
        partSec.className = 'na-dl-panel-section';
        Na__DlInspector__RenderPartSection(
            partSec,
            ctx,
            Na__DlMain__State.selectedEntry,
            Na__DlMain__State.focusMode,
            (newMode) => {
                Na__DlMain__State.focusMode = newMode;
                Na__DlBuilder__ApplyFocusState(
                    ctx,
                    Na__DlMain__State.selectedEntry ? Na__DlMain__State.selectedEntry.uid : null,
                    newMode
                );
                Na__DlMain__RenderRightDock();
            }
        );
        dock.appendChild(partSec);

        // Section 4: Gated CAD / SketchUp Source Downloads (Employee+)
        const srcFiles = ctx.bundle.sourceFiles || [];
        if (srcFiles.length > 0) {
            const dlSec = document.createElement('div');
            dlSec.className = 'na-dl-panel-section';
            dlSec.innerHTML = '<h4 class="na-dl-panel-heading">CAD & SketchUp Masters</h4>';

            const dlList = document.createElement('div');
            dlList.style.display  = 'flex';
            dlList.style.flexWrap = 'wrap';
            dlList.style.gap      = '6px';

            srcFiles.forEach((sf) => {
                const a = document.createElement('a');
                a.className            = 'na-dl-btn';
                a.style.height         = '30px';
                a.style.textDecoration = 'none';
                a.href                 = 'api/library/' + encodeURIComponent(ctx.bundle.detailId) + '/source-download/' + encodeURIComponent(sf.fileName);
                a.textContent          = 'Download .' + sf.ext.toUpperCase();
                dlList.appendChild(a);
            });
            dlSec.appendChild(dlList);
            dock.appendChild(dlSec);
        }

        // Section 5: Admin / Manager Authoring Studio & Save Thumbnail
        if (Na__DlMain__State.canAuthor) {
            const authSec = document.createElement('div');
            authSec.className = 'na-dl-panel-section';
            Na__DlAuthor__RenderPanelSection(authSec, ctx, {
                onIndexChanged : () => Na__DlMain__RefreshLibraryIndex(),
                onRecordSaved  : async () => {
                    await Na__DlMain__RefreshLibraryIndex();
                    Na__DlMain__RenderBottomBar();
                }
            });
            dock.appendChild(authSec);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Navigation, Custom Demo Share Helper & Boot
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Refresh Master Index From API
    // ------------------------------------------------------------
    async function Na__DlMain__RefreshLibraryIndex() {
        if (Na__DlMain__State.isClientLink) return;
        const idx = await Na__DlApi__RequestJson('library/index');
        Na__DlMain__State.indexPayload = idx;
        Na__DlMain__State.canAuthor    = Boolean(idx.canAuthor);
        Na__DlMain__State.canConfigure = idx.canConfigure !== false;
        Na__DlGallery__SetData(idx);
        Na__DlMain__SyncHeaderControls();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open Share Modal Aware of Active Custom Demo or Unsaved Edits
    // ------------------------------------------------------------
    function Na__DlMain__OpenViewerShareModal() {
        if (!Na__DlMain__State.activeValeId) return;
        const ident   = (Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.assemblyDoc && Na__DlMain__State.sceneCtx.assemblyDoc.DetailAssembly__Record__Identity) || {};
        const cfgSnap = Na__DlConfigurator__GetSnapshot();

        let demoCtx = null;
        if (cfgSnap.activeDemo && cfgSnap.activeDemo.demoId && !cfgSnap.isDirty) {
            demoCtx = {
                demoId           : cfgSnap.activeDemo.demoId,
                title            : cfgSnap.activeDemo.title,
                clientName       : cfgSnap.activeDemo.clientName,
                projectCode      : cfgSnap.activeDemo.projectCode,
                parameterSummary : cfgSnap.parameterSummary
            };
        } else if (cfgSnap.supported && cfgSnap.isDirty) {
            demoCtx = {
                unsavedCustom : true,
                onSaveFirst   : () => {
                    const drw = document.getElementById('naDlConfiguratorDrawer');
                    if (drw) drw.hidden = false;
                    Na__DlMain__SyncHeaderControls();
                    const cliInp = document.getElementById('naDlCfgClientName');
                    if (cliInp) cliInp.focus();
                }
            };
        }

        Na__DlShares__OpenModal(Na__DlMain__State.activeValeId, ident.Identity__Name || '', demoCtx);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open Gallery Mode (Optionally Direct to 'demos' Tab)
    // ------------------------------------------------------------
    async function Na__DlMain__ShowGallery(pushHistory, targetTab) {
        if (Na__DlMain__State.isClientLink) return;

        Na__DlMain__State.activeValeId = null;
        Na__DlMain__State.activeDemoId = null;

        document.getElementById('naDlViewerRoot').hidden         = true;
        document.getElementById('naDlGalleryRoot').hidden        = false;
        document.getElementById('naDlBreadcrumbBack').hidden     = true;
        document.getElementById('naDlConfiguratorToggle').hidden = true;
        document.getElementById('naDlConfiguratorDrawer').hidden = true;
        document.getElementById('naDlOutlinerToggle').hidden     = true;
        document.getElementById('naDlShareBtn').hidden           = true;

        if (pushHistory !== false) {
            const url = new URL(window.location.href);
            url.searchParams.delete('detail');
            url.searchParams.delete('demo');
            url.searchParams.delete('configure');
            if (targetTab === 'demos') url.searchParams.set('view', 'demos');
            else url.searchParams.delete('view');
            window.history.pushState({}, '', url.toString());
        }

        if (!Na__DlMain__State.indexPayload) {
            await Na__DlMain__RefreshLibraryIndex();
        }
        if (targetTab) {
            Na__DlGallery__SetActiveTab(targetTab);
        }
        Na__DlMain__SyncHeaderControls();
    }
    // ------------------------------------------------------------


    // FUNCTION | Open 3D Detail Viewer Mode for a Vale__Id (and Optional Demo__Id)
    // ------------------------------------------------------------
    async function Na__DlMain__OpenDetail3d(valeId, pushHistory, options) {
        const opts   = options || {};
        const demoId = (opts.demoId || '').trim();
        const openConfigurator = Boolean(opts.openConfigurator);

        document.getElementById('naDlGalleryRoot').hidden = true;
        document.getElementById('naDlViewerRoot').hidden  = false;

        if (!Na__DlMain__State.isClientLink) {
            document.getElementById('naDlBreadcrumbBack').hidden = false;
            document.getElementById('naDlOutlinerToggle').hidden = false;
            document.getElementById('naDlShareBtn').hidden       = false;
        }

        if (pushHistory !== false && !Na__DlMain__State.isClientLink) {
            const url = new URL(window.location.href);
            url.searchParams.delete('view');
            url.searchParams.set('detail', valeId);
            if (demoId) url.searchParams.set('demo', demoId);
            else url.searchParams.delete('demo');
            if (openConfigurator) url.searchParams.set('configure', '1');
            else url.searchParams.delete('configure');
            window.history.pushState({ detail : valeId, demo : demoId }, '', url.toString());
        }

        const canvasEl = document.getElementById('renderCanvas');
        await Na__DlEngine__Initialize(canvasEl, Na__DlMain__State.appConfig);

        const bundlePath = 'library/bundle/' + encodeURIComponent(valeId)
            + (demoId ? ('?demo=' + encodeURIComponent(demoId)) : '');
        const rawBundle = await Na__DlApi__RequestJson(bundlePath);
        const sceneCtx  = await Na__DlBuilder__MountDetailBundle(rawBundle);

        Na__DlMain__State.activeValeId  = valeId;
        Na__DlMain__State.activeDemoId  = demoId || null;
        Na__DlMain__State.sceneCtx      = sceneCtx;
        Na__DlMain__State.selectedEntry = null;
        Na__DlMain__State.focusMode     = 'highlight';
        Na__DlMain__State.activeSceneId = null;

        if (!Na__DlMain__State.isClientLink) {
            Na__DlConfigurator__BindDetail(
                valeId,
                rawBundle.record,
                rawBundle.customDemo || null,
                null
            );

            const cfgDrawer = document.getElementById('naDlConfiguratorDrawer');
            const outDrawer = document.getElementById('naDlOutlinerDrawer');
            if (openConfigurator && Na__DlParametric__HasConfigurator(rawBundle.record) && Na__DlMain__State.canConfigure) {
                cfgDrawer.hidden = false;
                outDrawer.hidden = true;
            } else {
                cfgDrawer.hidden = true;
            }
        }

        Na__DlMain__UpdateViewerSubtitle();
        Na__DlMain__SyncHeaderControls();

        Na__DlKinematics__BindScene(sceneCtx);
        Na__DlOutliner__BindScene(sceneCtx);
        Na__DlTools3d__BindScene(sceneCtx);

        const scenes = (sceneCtx.assemblyDoc && sceneCtx.assemblyDoc.DetailAssembly__Record__Scenes) || [];
        if (scenes.length > 0) {
            Na__DlMain__ApplySavedSceneFull(scenes[0]);
        } else {
            Na__DlEngine__ZoomExtents();
            Na__DlMain__RenderBottomBar();
        }

        Na__DlMain__RenderRightDock();
    }
    // ------------------------------------------------------------


    // FUNCTION | Boot Application
    // ------------------------------------------------------------
    async function Na__DlMain__Start() {
        const params         = new URLSearchParams(window.location.search);
        const detailParam    = (params.get('detail') || '').trim();
        const demoParam      = (params.get('demo') || '').trim();
        const shareParam     = (params.get('share') || '').trim();
        const viewParam      = (params.get('view') || '').trim();
        const configureParam = (params.get('configure') || '').trim() === '1';

        // 1. Load AppConfig
        const cfgResp = await fetch('02__Src__AppModules/02__AppData/Na__DetailLibrary__AppConfig__.json');
        Na__DlMain__State.appConfig = await cfgResp.json();

        // 2. Client Share Link Door OR Shared Vale Staff Sign-In
        if (detailParam && shareParam) {
            Na__DlMain__State.isClientLink = true;
            document.documentElement.classList.add('na-client-mode');
            Na__DlApi__SetShareToken(shareParam);

            try {
                const doorUrl = 'client-link/' + encodeURIComponent(detailParam)
                    + '?share=' + encodeURIComponent(shareParam)
                    + (demoParam ? ('&demo=' + encodeURIComponent(demoParam)) : '')
                    + '&view=1';
                const doorInfo = await Na__DlApi__RequestJson(doorUrl);
                if (window.ValeUserLogin && typeof window.ValeUserLogin.Guest === 'function') {
                    window.ValeUserLogin.Guest({
                        mountEl : '#naDlUserSlot',
                        name    : 'Guest',
                        detail  : doorInfo.demoId ? 'Custom Arrangement' : 'Client View',
                        notes   : [
                            doorInfo.demoId
                                ? 'Project-specific construction detail demonstration shared by Vale Garden Houses.'
                                : 'Approved construction detail shared by Vale Garden Houses.'
                        ]
                    });
                }
            } catch (err) {
                document.body.innerHTML = '<div style="padding:60px 24px;max-width:520px;margin:80px auto;background:#fff;border:1px solid #dce3ec;border-radius:12px;text-align:center;">'
                    + '<h2 style="color:#172b3a;margin-top:0;">Link Unavailable</h2>'
                    + '<p style="color:#475569;line-height:1.5;">' + (err.message || 'This Vale Garden Houses detail link has expired or been revoked.') + '</p></div>';
                return;
            }
        } else if (window.ValeUserLogin && typeof window.ValeUserLogin.Init === 'function') {
            await new Promise((resolve) => {
                window.ValeUserLogin.Init({
                    appName  : 'ValeVision | Detail Library',
                    logoUrl  : '/AppAssets__CommonApplicationAssets/AppLogo__ValeHeaderImage_ValeLogo_HorizontalFormat__.png',
                    apiBase  : 'api/',
                    mountEl  : '#naDlUserSlot',
                    required : true,
                    onReady  : (user) => resolve(user)
                });
            });
        }

        // 3. Wire UI Components Once
        const canvasEl = document.getElementById('renderCanvas');

        Na__DlGallery__Initialize(document.getElementById('naDlGalleryRoot'), {
            onOpenDetail      : (id) => Na__DlMain__OpenDetail3d(id, true),
            onConfigureDetail : (id) => Na__DlMain__OpenDetail3d(id, true, { openConfigurator : true }),
            onOpenDemo3d      : (baseId, dId, openCfg) => Na__DlMain__OpenDetail3d(baseId, true, { demoId : dId, openConfigurator : Boolean(openCfg) }),
            onOpenShare       : (id, name, dCtx) => Na__DlShares__OpenModal(id, name, dCtx),
            onOpenDemoShare   : (demoSummary, onClosed) => {
                Na__DlShares__OpenModal(
                    demoSummary.baseValeId,
                    demoSummary.title,
                    {
                        demoId           : demoSummary.demoId,
                        title            : demoSummary.title,
                        clientName       : demoSummary.clientName,
                        projectCode      : demoSummary.projectCode,
                        parameterSummary : Na__DlParametric__SummarizeParams(demoSummary.parameters)
                    },
                    onClosed
                );
            },
            onDemoCountChanged : (cnt) => {
                if (Na__DlMain__State.indexPayload) {
                    Na__DlMain__State.indexPayload.demoCount = cnt;
                }
                Na__DlMain__SyncHeaderControls();
            },
            onTabChange : (tabKey) => {
                const url = new URL(window.location.href);
                if (tabKey === 'demos') url.searchParams.set('view', 'demos');
                else url.searchParams.delete('view');
                window.history.replaceState({}, '', url.toString());
            }
        });

        Na__DlConfigurator__Initialize(document.getElementById('naDlConfiguratorDrawer'), {
            onParamsChange : (newParams) => Na__DlMain__RebuildParametricScene(newParams),
            onDemoSaved    : async (savedDemo, openShareAfter) => {
                Na__DlMain__State.activeDemoId = savedDemo.demoId;
                if (Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.rawBundle) {
                    Na__DlMain__State.sceneCtx.rawBundle.customDemo = savedDemo;
                }
                const url = new URL(window.location.href);
                url.searchParams.set('detail', savedDemo.baseValeId);
                url.searchParams.set('demo', savedDemo.demoId);
                window.history.replaceState({ detail : savedDemo.baseValeId, demo : savedDemo.demoId }, '', url.toString());

                Na__DlMain__UpdateViewerSubtitle();
                await Na__DlMain__RefreshLibraryIndex();

                if (openShareAfter) {
                    Na__DlShares__OpenModal(savedDemo.baseValeId, savedDemo.title, {
                        demoId           : savedDemo.demoId,
                        title            : savedDemo.title,
                        clientName       : savedDemo.clientName,
                        projectCode      : savedDemo.projectCode,
                        parameterSummary : Na__DlParametric__SummarizeParams(savedDemo.parameters)
                    });
                }
            },
            onClose : () => Na__DlMain__SyncHeaderControls()
        });

        Na__DlOutliner__Initialize(document.getElementById('naDlOutlinerDrawer'), (entry) => {
            Na__DlMain__State.selectedEntry = entry;
            Na__DlBuilder__ApplyFocusState(Na__DlMain__State.sceneCtx, entry ? entry.uid : null, Na__DlMain__State.focusMode);
            Na__DlMain__RenderRightDock();
        });

        Na__DlKinematics__Initialize(canvasEl, {
            onPoseChange : (snap) => Na__DlMain__SyncSlidersFromPose(snap),
            onPartClick  : (entry) => {
                Na__DlMain__State.selectedEntry = entry;
                Na__DlOutliner__RevealNode(entry ? entry.uid : null);
                Na__DlBuilder__ApplyFocusState(Na__DlMain__State.sceneCtx, entry ? entry.uid : null, Na__DlMain__State.focusMode);
                Na__DlMain__RenderRightDock();
            }
        });

        Na__DlTools3d__Initialize(
            canvasEl,
            document.getElementById('naDlSvgOverlay'),
            document.getElementById('naDlCalloutsLayer'),
            document.getElementById('naDlCalloutCard'),
            () => Na__DlMain__RenderRightDock()
        );

        // Header Buttons
        document.getElementById('naDlBreadcrumbBack').addEventListener('click', () => {
            document.getElementById('naDlHeaderSubtitle').textContent = 'Approved Construction Details & Object Library 2.1';
            Na__DlMain__ShowGallery(true);
        });

        document.getElementById('naDlBrandHome').addEventListener('click', (ev) => {
            ev.preventDefault();
            if (!Na__DlMain__State.isClientLink) {
                document.getElementById('naDlHeaderSubtitle').textContent = 'Approved Construction Details & Object Library 2.1';
                Na__DlMain__ShowGallery(true, 'details');
            }
        });

        document.getElementById('naDlDemosBtn').addEventListener('click', () => {
            if (!Na__DlMain__State.isClientLink) {
                document.getElementById('naDlHeaderSubtitle').textContent = 'Client & Custom Configuration Demonstrations';
                Na__DlMain__ShowGallery(true, 'demos');
            }
        });

        document.getElementById('naDlConfiguratorToggle').addEventListener('click', () => {
            const cfgDrw = document.getElementById('naDlConfiguratorDrawer');
            const outDrw = document.getElementById('naDlOutlinerDrawer');
            cfgDrw.hidden = !cfgDrw.hidden;
            if (!cfgDrw.hidden) outDrw.hidden = true;
            Na__DlMain__SyncHeaderControls();
        });

        document.getElementById('naDlOutlinerToggle').addEventListener('click', () => {
            const outDrw = document.getElementById('naDlOutlinerDrawer');
            const cfgDrw = document.getElementById('naDlConfiguratorDrawer');
            outDrw.hidden = !outDrw.hidden;
            if (!outDrw.hidden) cfgDrw.hidden = true;
            Na__DlMain__SyncHeaderControls();
        });

        document.getElementById('naDlShareBtn').addEventListener('click', () => {
            Na__DlMain__OpenViewerShareModal();
        });

        window.addEventListener('popstate', () => {
            const sp = new URLSearchParams(window.location.search);
            const p  = (sp.get('detail') || '').trim();
            const d  = (sp.get('demo') || '').trim();
            const v  = (sp.get('view') || '').trim();
            if (p) Na__DlMain__OpenDetail3d(p, false, { demoId : d });
            else Na__DlMain__ShowGallery(false, v === 'demos' ? 'demos' : 'details');
        });

        // Keyboard Hotkeys
        window.addEventListener('keydown', (ev) => {
            const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : '';
            if (tag === 'input' || tag === 'textarea' || tag === 'select') {
                if (ev.key === 'Escape') ev.target.blur();
                return;
            }
            if (ev.key === '/' && !document.getElementById('naDlGalleryRoot').hidden) {
                ev.preventDefault();
                Na__DlGallery__FocusSearch();
            } else if ((ev.key === 'f' || ev.key === 'F') && !document.getElementById('naDlViewerRoot').hidden) {
                Na__DlEngine__ZoomExtents();
            } else if ((ev.key === 'c' || ev.key === 'C') && !Na__DlMain__State.isClientLink && !document.getElementById('naDlViewerRoot').hidden) {
                const cfgToggle = document.getElementById('naDlConfiguratorToggle');
                if (cfgToggle && !cfgToggle.hidden) cfgToggle.click();
            } else if ((ev.key === 'o' || ev.key === 'O') && !Na__DlMain__State.isClientLink && !document.getElementById('naDlViewerRoot').hidden) {
                const outToggle = document.getElementById('naDlOutlinerToggle');
                if (outToggle && !outToggle.hidden) outToggle.click();
            } else if (ev.key === 'Escape' && !document.getElementById('naDlViewerRoot').hidden) {
                Na__DlTools3d__State.measureActive    = false;
                Na__DlTools3d__State.measurePendingPt = null;
                Na__DlKinematics__SetSuspended(false);
                Na__DlMain__State.selectedEntry       = null;
                Na__DlBuilder__ApplyFocusState(Na__DlMain__State.sceneCtx, null, 'highlight');
                Na__DlOutliner__RevealNode(null);
                Na__DlMain__RenderRightDock();
            }
        });

        // 4. Expose Clean Inspection & Automation Bridge for the Detail Library MCP Server
        window.__Na__DetailLibrary__McpBridge = {
            getState          : () => ({
                activeValeId  : Na__DlMain__State.activeValeId,
                activeDemoId  : Na__DlMain__State.activeDemoId,
                isClientLink  : Na__DlMain__State.isClientLink,
                canAuthor     : Na__DlMain__State.canAuthor,
                canConfigure  : Na__DlMain__State.canConfigure,
                kinematics    : Na__DlKinematics__GetSnapshot(),
                configurator  : Na__DlConfigurator__GetSnapshot(),
                sectionEnabled: Na__DlTools3d__State.sectionEnabled,
                meshCount     : Na__DlMain__State.sceneCtx ? Na__DlMain__State.sceneCtx.meshNodes.length : 0
            }),
            openDetail        : (id, demoId, openConfig) => Na__DlMain__OpenDetail3d(id, true, {
                demoId           : demoId || '',
                openConfigurator : Boolean(openConfig)
            }),
            openDemosManager  : () => Na__DlMain__ShowGallery(true, 'demos'),
            getConfigurator   : () => Na__DlConfigurator__GetSnapshot(),
            configure         : (patchObj) => Na__DlConfigurator__ApplyPatch(patchObj, true),
            setJointValue     : (jid, deg) => Na__DlKinematics__SetJointValue(jid, deg),
            setExplode        : (f) => Na__DlKinematics__SetExplodeFactor(f),
            setSection        : (enabled, axis, fraction, flipped) => {
                Na__DlTools3d__State.sectionEnabled = Boolean(enabled);
                if (axis) Na__DlTools3d__State.sectionAxis = axis;
                if (Number.isFinite(fraction)) Na__DlTools3d__State.sectionFraction = fraction;
                if (typeof flipped === 'boolean') Na__DlTools3d__State.sectionFlipped = flipped;
                Na__DlTools3d__UpdateSection();
                Na__DlMain__RenderRightDock();
            },
            zoomExtents       : () => Na__DlEngine__ZoomExtents(),
            selectNode        : (uidOrRef, focusMode) => {
                const ctx = Na__DlMain__State.sceneCtx;
                if (!ctx || !ctx.nodeMap) return null;
                let entry = ctx.nodeMap.get(uidOrRef) || null;
                if (!entry && uidOrRef) {
                    for (const cand of ctx.nodeMap.values()) {
                        if (cand.refValeId === uidOrRef) { entry = cand; break; }
                    }
                }
                Na__DlMain__State.selectedEntry = entry;
                if (focusMode) Na__DlMain__State.focusMode = focusMode;
                Na__DlOutliner__RevealNode(entry ? entry.uid : null);
                Na__DlBuilder__ApplyFocusState(ctx, entry ? entry.uid : null, Na__DlMain__State.focusMode);
                Na__DlMain__RenderRightDock();
                return entry ? { uid: entry.uid, label: entry.label, refValeId: entry.refValeId, focusMode: Na__DlMain__State.focusMode } : null;
            },
            openShareModal    : (id) => {
                if (id && id !== Na__DlMain__State.activeValeId) {
                    Na__DlShares__OpenModal(id, '');
                    return id;
                }
                Na__DlMain__OpenViewerShareModal();
                return Na__DlMain__State.activeValeId;
            },
            bakeThumbnail     : (id) => Na__DlAuthor__SaveCurrentThumbnail(id || Na__DlMain__State.activeValeId)
        };

        // 5. Launch Initial Route
        if (detailParam) {
            if (!Na__DlMain__State.isClientLink) {
                await Na__DlMain__RefreshLibraryIndex();
            }
            await Na__DlMain__OpenDetail3d(detailParam, false, {
                demoId           : demoParam,
                openConfigurator : configureParam
            });
        } else {
            await Na__DlMain__ShowGallery(false, viewParam === 'demos' ? 'demos' : 'details');
        }
    }
    // ------------------------------------------------------------

    Na__DlMain__Start().catch((error) => {
        console.error('[ValeVision Detail Library] Boot failed:', error);
        Na__DlApi__ShowToast('Failed to start Detail Library: ' + error.message, true);
    });

// endregion -------------------------------------------------------------------
