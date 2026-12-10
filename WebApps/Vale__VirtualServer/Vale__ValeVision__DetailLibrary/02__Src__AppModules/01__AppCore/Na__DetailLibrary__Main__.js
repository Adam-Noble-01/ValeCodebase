// =============================================================================
// VALEVISION DETAIL LIBRARY - APPLICATION COMPOSITION ROOT
// =============================================================================
//
// FILE       : Na__DetailLibrary__Main__.js
// NAMESPACE  : Na__DlMain
// MODULE     : AppCore - Main Controller, Routing, Side Panels & MCP Bridge
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Coordinate sign-in / client-link gate, Gallery <-> Client Demos
//              <-> 3D Viewer routing, MaxEngine Studio Stage, ValeVision 3D
//              Layout-Editor-style Left ("Settings & Tools") and Right
//              ("Actions" | "Configure") full-height drag-resizable side
//              panels, the Assembly Outliner (its own window or docked),
//              Kinematics & Exploded precision sliders, Section/Measure tools,
//              Authoring Studio, and the Playwright MCP bridge
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 09-Dec-2026 - Detail Library v0.7.18 (the opening presets from the runtime)
// - The roof vent presets in the Kinematics section (Closed 0, Trickle 5,
//   Mid 10, Full Open) are read from the SSOT shared runtime
//   (Na__DetailLibrary__SsotRuntime__VentPresets__.js), with their words,
//   help, clamping, "on" tolerance and move time, so the Lantern Designer
//   shows the same list. No visible change.
//
// 08-Dec-2026 - Detail Library v0.7.12 (the Assembly Outliner window)
// - The outliner opens and closes through its own module (O, the header
//   button, the left panel's button): in ValeVision's pop-out window by
//   default, or docked on the stage. It stays open from detail to detail and
//   empties in the gallery (ClearScene) instead of being hidden.
// - The stage's arrow keys go to the outliner first while it is open; a
//   group row lights every part in it (ApplyFocusState takes a list); the
//   left panel redraws 90 ms after the last outliner selection, so held
//   arrows stay smooth. "Show All Parts" also shows parts hidden there.
// - The MCP bridge reads getState().outliner and drives outliner(cmd, arg).
//
// 02-Dec-2026 - Detail Library v0.7.3 (Key Actions in the Server's Activity Ledger)
// - Start initialises Na__DetailLibrary__ActivityLog__.js with a getter for
//   this module's state; it only listens (no other line here changed).
//
// 02-Dec-2026 - Detail Library v0.7.4 (Interactive Annotations)
// - Start initialises the interactive annotation editor
//   (42__Feature__InteractiveAnnotations) on the 3D stage, after the section
//   tools, with the sign-in, client-link and demo state it needs. Adam,
//   02-Dec-2026: "make a more interactive annotation adding and editing
//   system".
// - The keyboard handler ignores keys held with Ctrl, Cmd or Alt, so Ctrl+S
//   no longer toggles the stays (nor Ctrl+C Configure, Ctrl+F Fit, Ctrl+L
//   the fastener). MANAGER ruling, 02-Dec-2026.
//
// 02-Dec-2026 - Detail Library v0.7.0 (View Thumbnail Carousel, Idle Fade & 26mm Standard)
// - Replaced the "Saved Views" accordion section in Right -> Actions with a
//   ValeVision 3D Presentation View Thumbnail Carousel (#naDlViewCarousel)
//   featuring generated 16:10 WebP thumbnails, Prev/Next wrap cycling,
//   card-pop scale animation, smooth easeInOutCubic camera + casement pose
//   flights, and 50% idle opacity fade.
// - Added ValeVision 3D idle 50% menu opacity fade to Left & Right side
//   panels, widened initial panels by +20% (365px / 408px), and upgraded
//   heading typography & vertical spacing.
//
// 02-Dec-2026 - Detail Library v0.6.1 (A Link Straight Into a Tab)
// - The gallery tab lives in the address (Na__DetailLibrary__PathRoutes__.js):
//   Start opens /details, /components, /products, /resources and
//   /client-demo/<demo or search>; a tab click, ShowGallery and popstate
//   write and read the tab's path instead of ?view=demos (still read).
//
// 02-Dec-2026 - Detail Library v0.6.0 (Full-Height Side Panels & Nested UI)
// - Swapped viewer layout to ValeVision 3D Layout-Editor-style full-height
//   drag-resizable Left ("Settings & Tools") and Right ("Actions" | "Configure")
//   side panels, removing the floating bottom bar completely.
// - Right panel shows "Actions" plus a conditional "Configure" tab only when
//   parametric configurations exist on the loaded assembly.
// - Enforced the "nest complexity until needed" philosophy: every section in
//   every menu/tab starts folded on init and detail load, and unfolding one
//   section automatically folds the previously open section in that menu/tab.
// - Replaced verbose prose with Lantern-Designer-style (i) info bubbles and
//   paired every slider with a synchronised typable numeric input box.
//
// =============================================================================

import * as THREE from 'three';
import {
    Na__DlApi__ShowToast,
    Na__DlApi__SetShareToken,
    Na__DlApi__RequestJson
} from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import { Na__DlIcon__Put, Na__DlIcon__Make, Na__DlIcon__Lead } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach, Na__DlTip__Set, Na__DlTip__Hide } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';
import { Na__DlCoords__MetresToThreeMm } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import {
    Na__DlSsot__ROOF_VENT_PRESET_ANIM_MS,
    Na__DlSsot__RoofVentOpeningPresets,
    Na__DlSsot__RoofVentPresetIsOn
} from '../80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__VentPresets__.js';
import { Na__DlSectionBake__Slice, Na__DlSectionBake__PartBounds } from '../04__MathUtils/Na__DetailLibrary__SectionBake2d__.js';
import {
    Na__DlUi__InitSidePanels,
    Na__DlUi__SetColumnWidth,
    Na__DlUi__WakePanel,
    Na__DlUi__SetColumnFolded,
    Na__DlUi__ToggleColumn,
    Na__DlUi__IsColumnFolded,
    Na__DlUi__ResetAllAccordions,
    Na__DlUi__GetOpenSection,
    Na__DlUi__SetOpenSection,
    Na__DlUi__CreateAccordionSection,
    Na__DlUi__CreateSliderRow
} from '../05__UiComponents/Na__DetailLibrary__UiPrimitives__.js';
import {
    Na__DlCarousel__Initialize,
    Na__DlCarousel__BindScenes,
    Na__DlCarousel__SetActiveSceneId,
    Na__DlCarousel__Step,
    Na__DlCarousel__Hide,
    Na__DlCarousel__GetSnapshot
} from '../05__UiComponents/Na__DetailLibrary__ViewCarousel__.js';
import {
    Na__DlEngine__State,
    Na__DlEngine__Initialize,
    Na__DlEngine__SetGridVisible,
    Na__DlEngine__SetWhitecardMode,
    Na__DlEngine__ZoomExtents,
    Na__DlEngine__FrameForCardThumbnail,
    Na__DlEngine__CaptureCardThumbnailWebp,
    Na__DlEngine__ApplyCameraScene,
    Na__DlEngine__AnimateCameraToScene,
    Na__DlEngine__RenderSceneThumbnailsBatch,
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
    Na__DlRoute__Read,
    Na__DlRoute__TabUrl,
    Na__DlRoute__ReplaceTab,
    Na__DlRoute__Start
} from './Na__DetailLibrary__PathRoutes__.js';
import {
    Na__DlKinematics__Initialize,
    Na__DlKinematics__BindScene,
    Na__DlKinematics__ToggleJoint,
    Na__DlKinematics__ChoreographCasementTo,
    Na__DlKinematics__ToggleFastenerLatch,
    Na__DlKinematics__TriggerNightVent,
    Na__DlKinematics__StepPegHole,
    Na__DlKinematics__SetJointValue,
    Na__DlKinematics__SetExplodeFactor,
    Na__DlKinematics__TransitionToScenePose,
    Na__DlKinematics__SetSuspended,
    Na__DlKinematics__GetSnapshot
} from '../25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js';
import {
    Na__DlOutliner__Initialize,
    Na__DlOutliner__BindScene,
    Na__DlOutliner__ClearScene,
    Na__DlOutliner__RevealNode,
    Na__DlOutliner__Render,
    Na__DlOutliner__Toggle,
    Na__DlOutliner__IsOpen,
    Na__DlOutliner__HandleStageKey,
    Na__DlOutliner__GetSnapshot,
    Na__DlOutliner__Command
} from '../26__System__AssemblyOutliner/Na__DetailLibrary__AssemblyOutliner__.js';
import { Na__DlInspector__RenderPartBody } from '../30__System__ViewerTools/Na__DetailLibrary__InspectorAndViews2d__.js';
import {
    Na__DlTools3d__State,
    Na__DlTools3d__Initialize,
    Na__DlTools3d__BindScene,
    Na__DlTools3d__UpdateSection,
    Na__DlTools3d__RebuildCalloutDom
} from '../41__System__CrossSectionCut/Na__DetailLibrary__SectionMeasureCallouts__.js';
import {
    Na__DlAuthor__SaveCurrentThumbnail,
    Na__DlAuthor__RenderPanelBody
} from '../70__Feature__AuthoringStudio/Na__DetailLibrary__AuthoringStudio__.js';
import { Na__DlAnno__Initialize } from '../42__Feature__InteractiveAnnotations/Na__DetailLibrary__AnnotationEditor__.js';
import {
    Na__DlParametric__HasConfigurator,
    Na__DlParametric__DefaultParams,
    Na__DlParametric__IsBaselineParams,
    Na__DlParametric__SummarizeParams
} from '../72__Feature__CustomConfigurator/Na__DetailLibrary__ParametricBuilder__.js';
import {
    Na__DlConfigurator__Initialize,
    Na__DlConfigurator__BindDetail,
    Na__DlConfigurator__GetSnapshot,
    Na__DlConfigurator__ApplyPatch,
    Na__DlConfigurator__SaveFromBridge
} from '../72__Feature__CustomConfigurator/Na__DetailLibrary__CustomConfigurator__.js';
import { Na__DlShares__OpenModal } from '../93__Feature__ClientLinks/Na__DetailLibrary__ClientLinks__.js';
import { Na__DlActivity__Initialize } from '../03__AppUtils/Na__DetailLibrary__ActivityLog__.js';


// -----------------------------------------------------------------------------
// REGION | Application State
// -----------------------------------------------------------------------------

    const Na__DlMain__State = {
        appConfig            : null,
        isClientLink         : false,
        canAuthor            : false,
        canConfigure         : true,
        indexPayload         : null,
        activeValeId         : null,
        activeDemoId         : null,
        sceneCtx             : null,
        selectedEntry        : null,
        focusMode            : 'highlight',
        activeSceneId        : null,
        activeRightTab       : null,                                            // <-- Open right group: 'actions' | 'configure' | null (both folded)
        lastExplodeGuardOn   : false,
        clientParamOverrides : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Header, Right Tab Bar & Subtitle Sync
// -----------------------------------------------------------------------------

    function Na__DlMain__IsConfigureAvailable() {
        if (Na__DlMain__State.isClientLink || !Na__DlMain__State.canConfigure) return false;
        const rawAsm = Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.rawBundle
            ? Na__DlMain__State.sceneCtx.rawBundle.record
            : null;
        return Na__DlParametric__HasConfigurator(rawAsm);
    }

    // FUNCTION | Sync the Single Right Menu: Actions Group Then Configuration Group
    // ------------------------------------------------------------
    // Adam (08-Dec-2026): no tabs; Actions and Configuration sit in one menu, Actions first,
    // both folded by default. Opening one group folds the other (nest complexity until needed).
    // ------------------------------------------------------------
    function Na__DlMain__SyncRightTabsDom() {
        const grpActions = document.getElementById('naDlGroupActions');
        const grpConfig  = document.getElementById('naDlGroupConfigure');
        const tabActions = document.getElementById('naDlTabActions');
        const tabConfig  = document.getElementById('naDlTabConfigure');
        const cfgScroll  = document.getElementById('naDlConfiguratorDrawer');

        const canCfg = Na__DlMain__IsConfigureAvailable();
        if (!canCfg && Na__DlMain__State.activeRightTab === 'configure') {
            Na__DlMain__State.activeRightTab = null;
        }
        const onAct = Na__DlMain__State.activeRightTab === 'actions';
        const onCfg = canCfg && Na__DlMain__State.activeRightTab === 'configure';

        if (grpActions) grpActions.classList.toggle('is-folded', !onAct);
        if (tabActions) tabActions.setAttribute('aria-expanded', String(onAct));

        if (grpConfig) {
            grpConfig.hidden = !canCfg;
            grpConfig.classList.toggle('is-folded', !onCfg);
        }
        if (tabConfig) tabConfig.setAttribute('aria-expanded', String(onCfg));
        if (cfgScroll) cfgScroll.hidden = !onCfg;
    }
    // ------------------------------------------------------------

    // FUNCTION | Unfold One Right Group ('actions' | 'configure'), or Fold Both (null)
    // ------------------------------------------------------------
    function Na__DlMain__SetRightTab(tabId, resetTabFolds) {
        const canCfg  = Na__DlMain__IsConfigureAvailable();
        let next      = null;
        if (tabId === 'actions') next = 'actions';
        if (tabId === 'configure' && canCfg) next = 'configure';
        const changed = Na__DlMain__State.activeRightTab !== next;
        Na__DlMain__State.activeRightTab = next;

        if (next && Na__DlUi__IsColumnFolded('right')) {
            Na__DlUi__SetColumnFolded('right', false);
        }

        if (changed && next && resetTabFolds !== false) {
            const grp   = next === 'configure' ? 'right_configure' : 'right_actions';
            const scope = document.getElementById(next === 'configure' ? 'naDlConfiguratorDrawer' : 'naDlActionsScroll');
            Na__DlUi__SetOpenSection(grp, null, scope);
        }

        Na__DlMain__SyncRightTabsDom();
        Na__DlMain__SyncHeaderControls();
    }

    function Na__DlMain__ToggleRightGroup(groupId) {
        const isOpen = Na__DlMain__State.activeRightTab === groupId;
        Na__DlMain__SetRightTab(isOpen ? null : groupId, true);
    }
    // ------------------------------------------------------------

    function Na__DlMain__SyncHeaderControls() {
        if (Na__DlMain__State.isClientLink) return;

        const demosBtn = document.getElementById('naDlDemosBtn');
        if (demosBtn && Na__DlMain__State.indexPayload) {
            const cnt     = Number(Na__DlMain__State.indexPayload.demoCount) || 0;
            const countEl = demosBtn.querySelector('[data-na-dl-count]');
            if (countEl) {
                countEl.textContent = String(cnt);
                countEl.hidden      = cnt <= 0;
                demosBtn.setAttribute('aria-label', cnt > 0 ? ('Client Demos (' + cnt + ')') : 'Client Demos');
            } else {
                demosBtn.textContent = cnt > 0 ? ('Client Demos (' + cnt + ')') : 'Client Demos';
            }
        }

        const outToggle = document.getElementById('naDlOutlinerToggle');
        if (outToggle) outToggle.classList.toggle('na-dl-btn--active', Na__DlOutliner__IsOpen());   // <-- Open docked or in its own window

        const cfgToggle = document.getElementById('naDlConfiguratorToggle');
        if (cfgToggle) {
            const inViewer  = !document.getElementById('naDlViewerRoot').hidden;
            const supported = inViewer && Na__DlMain__IsConfigureAvailable();
            const active    = supported && !Na__DlUi__IsColumnFolded('right') && Na__DlMain__State.activeRightTab === 'configure';
            cfgToggle.hidden = !supported;
            cfgToggle.classList.toggle('na-dl-btn--active', active);
        }
    }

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

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Shared Helpers & Live Pose Sync
// -----------------------------------------------------------------------------

    function Na__DlMain__IconButton(spec) {
        const b = document.createElement(spec.element || 'button');
        if (!spec.element) b.type = 'button';
        b.className = 'na-dl-btn' + (spec.active ? ' na-dl-btn--active' : '');
        if (spec.id) b.id = spec.id;
        Na__DlIcon__Put(b, spec.icon, spec.word);
        b.setAttribute('aria-label', spec.word);
        if (spec.pressed !== undefined) b.setAttribute('aria-pressed', String(!!spec.pressed));
        Na__DlTip__Attach(b, { Title : spec.word, Key : spec.key || '', Help : spec.help || '' });
        if (typeof spec.onClick === 'function') b.addEventListener('click', spec.onClick);
        return b;
    }

    function Na__DlMain__IconRow() {
        const row = document.createElement('div');
        row.className = 'na-dl-icon-row';
        return row;
    }

    function Na__DlMain__IconField(iconName, control) {
        const row = document.createElement('div');
        row.className = 'na-dl-icon-field';
        const glyph = Na__DlIcon__Make(iconName, '');
        glyph.classList.add('na-dl-icon--lead');
        row.append(glyph, control);
        return row;
    }

    function Na__DlMain__SceneIconName(sceneRec) {
        const id  = String((sceneRec && sceneRec.Scene__Id) || '').toUpperCase();
        const lbl = String((sceneRec && sceneRec.Scene__Label) || '').toLowerCase();
        if (sceneRec && sceneRec.Scene__Explode > 0) return 'ViewExploded';
        if (id.includes('HINGE') || lbl.includes('hinge')) return 'ViewHinge';
        if (id.includes('STAYS') || lbl.includes('stay') || lbl.includes('fastener')) return 'StaysFasteners';
        if (id.includes('INT') || lbl.includes('interior') || lbl.includes('cill')) return 'ViewInteriorTrim';
        return 'ViewExterior';
    }

    function Na__DlMain__PegIcon(label) {
        if (/shut/i.test(label)) return 'PegShut';
        if (/full/i.test(label)) return 'PegFull';
        const m = String(label).match(/(\d+)/);
        const n = m ? Number(m[1]) : 0;
        return n >= 1 ? 'Peg' + Math.min(3, n) : 'PegFull';
    }

    function Na__DlMain__FastenerWords(fastMech, isOpen) {
        return isOpen
            ? 'Close & Latch Shut'
            : (fastMech.latched ? 'Unlatch Handle (90°)' : 'Latch Handle Shut (0°)');
    }

    function Na__DlMain__NightVentWords(active) {
        return active ? 'Night-Vent: Engaged' : 'Night-Vent (Slot 2)';
    }

    function Na__DlMain__GetActiveParams() {
        if (!Na__DlMain__State.isClientLink) {
            const snap = Na__DlConfigurator__GetSnapshot();
            if (snap && snap.supported) return snap.parameters || {};
        }
        const ctx = Na__DlMain__State.sceneCtx;
        return (ctx && ctx.bundle && ctx.bundle.appliedParams) || {};
    }

    async function Na__DlMain__PatchHardwareParams(patchObj) {
        if (!patchObj) return null;
        if (!Na__DlMain__State.isClientLink) {
            return Na__DlConfigurator__ApplyPatch(patchObj, true);
        }
        const baseP = Na__DlMain__GetActiveParams();
        const nextP = Object.assign({}, baseP, Na__DlMain__State.clientParamOverrides || {}, patchObj);
        Na__DlMain__State.clientParamOverrides = nextP;
        await Na__DlMain__RebuildParametricScene(nextP);
        return nextP;
    }

    function Na__DlMain__ApplyStandardAngleView(dx, dy, dz) {
        const eng = Na__DlEngine__State;
        if (!eng.camera || !eng.controls || !eng.modelRoot) return;
        const box = new THREE.Box3().setFromObject(eng.modelRoot);
        if (box.isEmpty()) return;
        const centre = box.getCenter(new THREE.Vector3());
        const size   = box.getSize(new THREE.Vector3());
        const radius = Math.max(0.25, size.length() * 0.85);
        const dir    = new THREE.Vector3(dx, dy, dz).normalize();
        eng.camera.position.copy(centre).addScaledVector(dir, radius);
        eng.controls.target.copy(centre);
        eng.orbitTarget.copy(centre);
        eng.controls.update();
        Na__DlEngine__RequestRender();
    }

    function Na__DlMain__ApplySavedSceneFull(sc, options) {
        if (!sc) return;
        const opts    = options || {};
        const animate = Boolean(opts.animate);

        Na__DlMain__State.activeSceneId = sc.Scene__Id;

        if (animate) {
            Na__DlEngine__AnimateCameraToScene(sc, 1050);
            Na__DlKinematics__TransitionToScenePose(sc.Scene__JointPoses || {}, sc.Scene__Explode, 950);
        } else {
            Na__DlEngine__ApplyCameraScene(sc);
            const poses = sc.Scene__JointPoses || {};
            Object.keys(poses).forEach((jid) => {
                Na__DlKinematics__SetJointValue(jid, poses[jid]);
            });
            if (Number.isFinite(sc.Scene__Explode)) {
                Na__DlKinematics__SetExplodeFactor(sc.Scene__Explode);
            }
        }

        if (!opts.fromCarousel) {
            Na__DlCarousel__SetActiveSceneId(sc.Scene__Id, false);
        }
        Na__DlMain__RenderActionsTab();
    }

    // HELPER FUNCTION | Synthesize Studio Views for Standalone Components & Products
    // ------------------------------------------------------------
    function Na__DlMain__BuildStandardPartScenes() {
        const eng = Na__DlEngine__State;
        if (!eng.modelRoot) return [];

        const box = new THREE.Box3().setFromObject(eng.modelRoot);
        if (box.isEmpty()) return [];

        const centre  = box.getCenter(new THREE.Vector3());
        const size    = box.getSize(new THREE.Vector3());
        const maxDim  = Math.max(size.x, size.y, size.z, 0.11);
        const fovDeg  = 32.0;
        const fovRad  = THREE.MathUtils.degToRad(fovDeg);
        const dist    = (maxDim / (2 * Math.tan(fovRad / 2))) * 1.38;
        const tgtMm   = Na__DlCoords__MetresToThreeMm(centre);

        const mkScene = (id, label, dx, dy, dz) => {
            const dir   = new THREE.Vector3(dx, dy, dz).normalize();
            const posM  = centre.clone().addScaledVector(dir, dist);
            return {
                Scene__Id         : id,
                Scene__Label      : label,
                Scene__PositionMm : Na__DlCoords__MetresToThreeMm(posM),
                Scene__TargetMm   : tgtMm.slice(),
                Scene__FovDeg     : fovDeg,
                Scene__JointPoses : {},
                Scene__Explode    : 0.0
            };
        };

        return [
            mkScene('SCN-STD-ISO',   '3/4 Studio',      -0.62, 0.46,  0.96),
            mkScene('SCN-STD-FRONT', 'Front View',       0.00, 0.08,  1.00),
            mkScene('SCN-STD-BACK',  'Back / Interior',  0.00, 0.10, -1.00),
            mkScene('SCN-STD-RIGHT', 'Right Profile',    1.00, 0.08,  0.00),
            mkScene('SCN-STD-TOP',   'Top Plan',         0.00, 1.00,  0.04)
        ];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sync ValeVision 3D View Thumbnail Carousel (Pre-Baked + Live Generated)
    // ------------------------------------------------------------
    function Na__DlMain__SyncViewCarousel(options) {
        const opts = options || {};
        const ctx  = Na__DlMain__State.sceneCtx;
        if (!ctx || !ctx.bundle) {
            Na__DlCarousel__Hide();
            return;
        }

        const asmDoc     = ctx.assemblyDoc || null;
        const rawAsmDoc  = (ctx.rawBundle && ctx.rawBundle.record) || null;
        const isClient   = Na__DlMain__State.isClientLink;
        const rawScenes  = (asmDoc && asmDoc.DetailAssembly__Record__Scenes) || [];
        const filtered   = rawScenes
            .filter((sc) => !(isClient && sc.Scene__Explode > 0))
            .map((sc) => Object.assign({}, sc));

        const scenes = filtered.length > 0 ? filtered : Na__DlMain__BuildStandardPartScenes();
        if (!scenes.length) {
            Na__DlCarousel__Hide();
            return;
        }

        if (!Na__DlMain__State.activeSceneId || !scenes.some((s) => s.Scene__Id === Na__DlMain__State.activeSceneId)) {
            Na__DlMain__State.activeSceneId = scenes[0].Scene__Id;
        }

        const curParams      = Na__DlMain__GetActiveParams();
        const isBaselineSsot = rawAsmDoc
            ? (Na__DlParametric__IsBaselineParams(rawAsmDoc, curParams) && !Na__DlEngine__State.whitecardMode)
            : false;

        const scenesToRender = scenes.filter((s) => !isBaselineSsot || !s.Scene__ThumbnailUrl);
        if (scenesToRender.length > 0) {
            const prevSnap = Na__DlKinematics__GetSnapshot();
            const rendered = Na__DlEngine__RenderSceneThumbnailsBatch(
                scenesToRender,
                (sc) => {
                    const poses = sc.Scene__JointPoses || {};
                    Object.keys(poses).forEach((jid) => Na__DlKinematics__SetJointValue(jid, poses[jid]));
                    Na__DlKinematics__SetExplodeFactor(Number.isFinite(sc.Scene__Explode) ? sc.Scene__Explode : 0.0);
                },
                () => {
                    prevSnap.joints.forEach((j) => Na__DlKinematics__SetJointValue(j.id, j.currentValue));
                    Na__DlKinematics__SetExplodeFactor(prevSnap.explodeEnabled ? prevSnap.explodeFactor : 0.0);
                },
                336
            );

            scenes.forEach((sc) => {
                if (rendered[sc.Scene__Id]) {
                    sc.Scene__ThumbnailUrl = rendered[sc.Scene__Id];
                }
            });
        }

        Na__DlCarousel__BindScenes(scenes, Na__DlMain__State.activeSceneId, {
            initialReveal : Boolean(opts.initialReveal),
            wake          : opts.wake !== false
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Bake & Persist Static 16:10 WebP Scene Thumbnails For Current Assembly
    // ------------------------------------------------------------
    async function Na__DlMain__BakeCurrentAssemblySceneThumbnails(targetWidthPx) {
        const ctx    = Na__DlMain__State.sceneCtx;
        const valeId = Na__DlMain__State.activeValeId;
        if (!ctx || !ctx.rawBundle || !valeId) return { ok : false, bakedCount : 0 };

        // Catalogue Immutability Guard: never overwrite standard scene thumbnails while a Client Demo or Configurator preview is active
        const rawRecord = ctx.rawBundle.record || {};
        if (Na__DlMain__State.activeDemoId || !Na__DlParametric__IsBaselineParams(rawRecord, Na__DlMain__GetActiveParams())) {
            return { ok : false, bakedCount : 0, error : 'Reset to the unmodified catalogue standard before baking scene thumbnails.' };
        }
        const scenes = rawRecord.DetailAssembly__Record__Scenes || [];
        if (!scenes.length) return { ok : true, detailId : valeId, bakedCount : 0, urls : {} };

        const prevSnap = Na__DlKinematics__GetSnapshot();
        const rendered = Na__DlEngine__RenderSceneThumbnailsBatch(
            scenes,
            (sc) => {
                const poses = sc.Scene__JointPoses || {};
                Object.keys(poses).forEach((jid) => Na__DlKinematics__SetJointValue(jid, poses[jid]));
                Na__DlKinematics__SetExplodeFactor(Number.isFinite(sc.Scene__Explode) ? sc.Scene__Explode : 0.0);
            },
            () => {
                prevSnap.joints.forEach((j) => Na__DlKinematics__SetJointValue(j.id, j.currentValue));
                Na__DlKinematics__SetExplodeFactor(prevSnap.explodeEnabled ? prevSnap.explodeFactor : 0.0);
            },
            targetWidthPx || 420
        );

        const urls = {};
        for (let i = 0; i < scenes.length; i++) {
            const sc      = scenes[i];
            const dataUrl = rendered[sc.Scene__Id];
            if (!dataUrl) continue;
            const res = await Na__DlApi__RequestJson(
                'library/' + encodeURIComponent(valeId) + '/scene-thumbnail/' + encodeURIComponent(sc.Scene__Id),
                { method : 'POST', body : { dataUrl : dataUrl } }
            );
            if (res && res.thumbnailUrl) {
                sc.Scene__ThumbnailUrl = res.thumbnailUrl;
                urls[sc.Scene__Id]     = res.thumbnailUrl;
                if (ctx.assemblyDoc && Array.isArray(ctx.assemblyDoc.DetailAssembly__Record__Scenes)) {
                    const liveSc = ctx.assemblyDoc.DetailAssembly__Record__Scenes.find((x) => x.Scene__Id === sc.Scene__Id);
                    if (liveSc) liveSc.Scene__ThumbnailUrl = res.thumbnailUrl;
                }
            }
        }

        Na__DlMain__SyncViewCarousel({ wake : true });
        return { ok : true, detailId : valeId, bakedCount : Object.keys(urls).length, urls : urls };
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Keep Range Sliders, Numeric Inputs & Section Badges in Step During 3D Animation
    // ------------------------------------------------------------
    function Na__DlMain__SyncSlidersFromPose(snap) {
        if (!snap) return;

        const primaryJoints = snap.joints.filter((j) => !j.isVirtual);
        snap.joints.forEach((j) => {
            const formatted = String(Math.round(j.currentValue * 10) / 10);
            const rng = document.querySelector('input[type="range"][data-joint-slider-id="' + j.id + '"]');
            const num = document.querySelector('input[type="number"][data-joint-slider-id-number="' + j.id + '"]');
            if (rng && document.activeElement !== rng) rng.value = formatted;
            if (num && document.activeElement !== num) num.value = formatted;
        });

        const expPct = String(Math.round(snap.explodeFactor * 100));
        const exRng  = document.getElementById('naDlExplodeSlider');
        const exNum  = document.getElementById('naDlExplodeNumber');
        if (exRng && document.activeElement !== exRng) exRng.value = expPct;
        if (exNum && document.activeElement !== exNum) exNum.value = expPct;

        const nowExploded = Boolean(snap.explodeEnabled && snap.explodeFactor > 0.005);
        if (nowExploded !== Na__DlMain__State.lastExplodeGuardOn) {
            Na__DlMain__State.lastExplodeGuardOn = nowExploded;
            if (Na__DlMain__State.canAuthor && !Na__DlMain__State.isClientLink && !Na__DlMain__State.activeDemoId) {
                Na__DlMain__RenderLeftPanel();
            }
        }

        // Update Opening & Explode header badge live (preserving 0.5 deg precision on 17.5 deg / 12.5 deg roof vents)
        const kinBadge = document.querySelector('.na-dl-acc-section[data-acc-id="act_kinematics"] .na-dl-acc__badge');
        if (kinBadge) {
            const dVal   = primaryJoints.length ? (Math.round(primaryJoints[0].currentValue * 10) / 10) : 0;
            const degTxt = primaryJoints.length ? (dVal + '°') : '';
            const expTxt = (!Na__DlMain__State.isClientLink && snap.explodeEnabled && snap.explodeFactor > 0.005)
                ? (Math.round(snap.explodeFactor * 100) + '% exp')
                : '';
            kinBadge.textContent = [degTxt, expTxt].filter(Boolean).join(' · ') || '0°';
        }

        // Sync Roof Vent quick-angle preset buttons if mounted
        document.querySelectorAll('[data-rv-preset-deg]').forEach((btn) => {
            const jid    = btn.dataset.rvJointId || '';
            const tgtDeg = Number(btn.dataset.rvPresetDeg);
            const jObj   = snap.joints.find((j) => j.id === jid) || primaryJoints[0] || null;
            const isOn   = Boolean(jObj && Na__DlSsot__RoofVentPresetIsOn(jObj.currentValue, tgtDeg));
            btn.classList.toggle('na-dl-btn--active', isOn);
            btn.setAttribute('aria-pressed', String(isOn));
        });

        const mechs    = snap.mechanisms || [];
        const fastMech = mechs.find((m) => m.type === 'FastenerLatch');
        const pegMech  = mechs.find((m) => m.type === 'PegStayLinkage');

        const opFastBtn = document.getElementById('naDlOperateFastenerBtn');
        if (opFastBtn && fastMech) {
            const casJ   = snap.joints.find((j) => j.id === fastMech.casementJointId);
            const isOpen = casJ && casJ.currentValue > 0.3;
            const words  = Na__DlMain__FastenerWords(fastMech, isOpen);
            Na__DlTip__Set(opFastBtn, { Title : words, Help : 'Operates the fastener: lifts handle before opening and drops shut after closing.' });
            opFastBtn.classList.toggle('na-dl-btn--active', !fastMech.latched);
        }

        const nvBtn = document.getElementById('naDlNightVentBtn');
        if (nvBtn && fastMech) {
            nvBtn.classList.toggle('na-dl-btn--active', Boolean(fastMech.nightVentActive));
            nvBtn.setAttribute('aria-pressed', String(Boolean(fastMech.nightVentActive)));
            Na__DlTip__Set(nvBtn, { Title : Na__DlMain__NightVentWords(fastMech.nightVentActive), Help : 'Engage Slot 2 trickle ventilation on the Wedge Keep.' });
        }

        const fastBadge = document.querySelector('.na-dl-acc-section[data-acc-id="act_fastener"] .na-dl-acc__badge');
        if (fastBadge && fastMech) {
            fastBadge.textContent = fastMech.nightVentActive ? 'Night-Vent' : (fastMech.latched ? 'Latched' : 'Unlatched');
        }

        if (pegMech) {
            const casJ   = snap.joints.find((j) => j.id === pegMech.casementJointId);
            const isShut = !casJ || casJ.currentValue <= 0.25;
            document.querySelectorAll('[data-peg-stop-idx]').forEach((btn) => {
                const idx = Number(btn.dataset.pegStopIdx);
                const on  = (idx === 0)
                    ? isShut
                    : (!isShut && pegMech.stayEngaged && pegMech.activePegNumber === (idx + 1));
                btn.classList.toggle('na-dl-btn--active', on);
                btn.setAttribute('aria-pressed', String(on));
            });

            const stayBadge = document.querySelector('.na-dl-acc-section[data-acc-id="act_stays"] .na-dl-acc__badge');
            if (stayBadge) {
                if (isShut) stayBadge.textContent = 'Shut';
                else if (pegMech.stayEngaged && pegMech.activePegNumber > 1) {
                    const st = (pegMech.pegStops || []).find((s) => s.pegNumber === pegMech.activePegNumber);
                    stayBadge.textContent = st ? st.label : ('Peg ' + (pegMech.activePegNumber - 1));
                } else {
                    stayBadge.textContent = Math.round(casJ ? casJ.currentValue : 0) + '°';
                }
            }
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Right Panel -> "Actions" Tab Builder (Replaces Floating Bottom Bar)
// -----------------------------------------------------------------------------

    function Na__DlMain__RenderActionsTab() {
        const host = document.getElementById('naDlActionsScroll');
        if (!host) return;
        Na__DlTip__Hide();

        const prevScroll = host.scrollTop;
        host.innerHTML   = '';

        const ctx = Na__DlMain__State.sceneCtx;
        if (!ctx || !ctx.bundle) return;

        const asmDoc           = ctx.assemblyDoc || null;
        const rawAsmDoc        = (ctx.rawBundle && ctx.rawBundle.record) || null;
        const isClient         = Na__DlMain__State.isClientLink;
        const hasConfig        = Na__DlParametric__HasConfigurator(rawAsmDoc);
        const cfgEngineType    = (rawAsmDoc && rawAsmDoc.DetailAssembly__Record__Configurator && rawAsmDoc.DetailAssembly__Record__Configurator.Configurator__EngineType) || 'CasementWindowParametric';
        const isCasementConfig = hasConfig && cfgEngineType === 'CasementWindowParametric';
        const snap             = Na__DlKinematics__GetSnapshot();
        const mechs            = snap.mechanisms || [];
        const isRoofVent       = (cfgEngineType === 'RoofVentParametric' || cfgEngineType === 'RoofVentSystemParametric')
            || mechs.some((m) => m.type === 'EtrChainActuatorLinkage' || m.type === 'ManualScrewjackLinkage');
        const pegMech          = mechs.find((m) => m.type === 'PegStayLinkage');
        const fastMech         = mechs.find((m) => m.type === 'FastenerLatch');
        const primaryJoints    = snap.joints.filter((j) => !j.isVirtual);
        const latchJoint       = snap.joints.find((j) => j.id === 'JNT-FASTENER-LATCH');

        // Saved Camera Views now live in the bottom-centred ValeVision 3D View Thumbnail Carousel (#naDlViewCarousel).
        // 1. Opening & Exploded View (Precision Sliders + Typable Number Inputs + Roof Vent Angle Presets)
        if (primaryJoints.length > 0 || (snap.explodeEnabled && !isClient)) {
            const firstDeg       = primaryJoints.length ? (Math.round(primaryJoints[0].currentValue * 10) / 10) : 0;
            const degBadge       = primaryJoints.length ? (firstDeg + '°') : '';
            const canShowExplode = !isClient && snap.explodeEnabled;
            const expBadge       = (canShowExplode && snap.explodeFactor > 0.005)
                ? (Math.round(snap.explodeFactor * 100) + '% exp')
                : '';

            const kinTitle = primaryJoints.length > 0
                ? (canShowExplode ? 'Opening & Explode' : (isRoofVent ? 'Roof Vent Opening' : 'Casement Opening'))
                : 'Exploded Assembly';
            const kinBadge = primaryJoints.length > 0
                ? ([degBadge, expBadge].filter(Boolean).join(' · ') || '0°')
                : (expBadge || 'Assembled');
            const kinInfo  = primaryJoints.length > 0
                ? (isRoofVent
                    ? [
                        'Operate the top-hung roof vent sash with coupled ETR chain actuator (0 to 17.5 degrees) or Manual brass screwjack winder (0 to 12.5 degrees), or separate build-up layers.',
                        'Use the quick angle presets, drag the slider, or type any exact degree value into the number box.'
                    ]
                    : [
                        'Swing casements open on their true hinge pivot axes or separate assembly layers along curated explode vectors.',
                        'Drag any slider or type an exact degree / percentage value into its number box.'
                    ])
                : [
                    'Separate cast hoppers, downpipe barrels, cill offset elbows, brackets, and discharge shoe cleanly along their assembly axes.',
                    'Drag the slider or type an exact percentage value into the number box.'
                ];

            const kinAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_actions',
                sectionId : 'act_kinematics',
                icon      : primaryJoints.length > 0 ? 'Animated' : 'ViewExploded',
                title     : kinTitle,
                badgeText : kinBadge,
                infoText  : kinInfo,
                scopeEl   : host
            });

            primaryJoints.forEach((j) => {
                const quickToggle = Na__DlMain__IconButton({
                    icon    : 'Open3d',
                    word    : 'Open / Shut',
                    help    : isRoofVent
                        ? 'Smoothly animate roof vent sash between closed (0°) and full open (' + j.maxValue + '°).'
                        : 'Smoothly choreograph casement open or shut with stay and fastener sequencing.',
                    onClick : () => Na__DlKinematics__ToggleJoint(j.id)
                });
                quickToggle.style.width     = '26px';
                quickToggle.style.minWidth  = '26px';
                quickToggle.style.height    = '26px';

                const jSlider = Na__DlUi__CreateSliderRow({
                    label           : j.label,
                    min             : j.minValue,
                    max             : j.maxValue,
                    rangeStep       : (isRoofVent || (j.maxValue % 1 !== 0)) ? 0.5 : 1,
                    numberStep      : 0.5,
                    value           : j.currentValue,
                    unit            : '°',
                    liveWhileTyping : true,
                    headerRightEl   : quickToggle,
                    dataAttrs       : { jointSliderId : j.id },
                    onLiveInput     : (deg) => Na__DlKinematics__SetJointValue(j.id, deg),
                    onCommit        : (deg) => Na__DlKinematics__SetJointValue(j.id, deg)
                });
                kinAcc.bodyEl.appendChild(jSlider.wrap);

                if (isRoofVent) {
                    const rvPresetBar = document.createElement('div');
                    rvPresetBar.className = 'na-dl-segmented na-dl-segmented--compact';
                    rvPresetBar.setAttribute('role', 'group');
                    rvPresetBar.setAttribute('aria-label', 'Roof Vent Opening Presets');

                    // The presets' words, help and clamping live in the SSOT shared runtime (D33)
                    const rvStops = Na__DlSsot__RoofVentOpeningPresets(j.maxValue);

                    rvStops.forEach((st) => {
                        const pb   = document.createElement('button');
                        const isOn = Na__DlSsot__RoofVentPresetIsOn(j.currentValue, st.Deg);
                        pb.type                  = 'button';
                        pb.className             = 'na-dl-segmented__btn' + (isOn ? ' na-dl-btn--active' : '');
                        pb.dataset.rvJointId     = j.id;
                        pb.dataset.rvPresetDeg   = String(st.Deg);
                        pb.setAttribute('aria-label', st.Label);
                        pb.setAttribute('aria-pressed', String(isOn));
                        pb.textContent           = st.Label;
                        Na__DlTip__Attach(pb, { Title : st.TipTitle, Help : st.Help });
                        pb.addEventListener('click', () => {
                            Na__DlKinematics__ChoreographCasementTo(j.id, st.Deg, Na__DlSsot__ROOF_VENT_PRESET_ANIM_MS);
                        });
                        rvPresetBar.appendChild(pb);
                    });

                    kinAcc.bodyEl.appendChild(rvPresetBar);
                }
            });

            if (snap.explodeEnabled && !isClient) {
                const exSlider = Na__DlUi__CreateSliderRow({
                    label           : 'Explode Assembly',
                    infoText        : 'Separates outer frame, casement rails, glazebars, DGUs, seals, and ironmongery along their assembly build-up axes.',
                    min             : 0,
                    max             : 100,
                    rangeStep       : 1,
                    numberStep      : 1,
                    value           : Math.round(snap.explodeFactor * 100),
                    unit            : '%',
                    rangeId         : 'naDlExplodeSlider',
                    numberId        : 'naDlExplodeNumber',
                    liveWhileTyping : true,
                    onLiveInput     : (pct) => Na__DlKinematics__SetExplodeFactor(pct / 100.0),
                    onCommit        : (pct) => Na__DlKinematics__SetExplodeFactor(pct / 100.0)
                });
                kinAcc.bodyEl.appendChild(exSlider.wrap);
            }

            host.appendChild(kinAcc.sectionEl);
        }

        // 3. Casement Stays Action Section
        if (isCasementConfig || pegMech) {
            const curParams = Na__DlMain__GetActiveParams();
            const staysOn   = isCasementConfig ? (curParams.ShowStays !== 'off') : true;
            const stayStyle = String(curParams.StayStyle || 'peg_10in');

            let stayBadgeTxt = staysOn ? (stayStyle.startsWith('sliding') ? 'Sliding' : 'Shut') : 'Off';
            if (staysOn && pegMech) {
                const casJ   = snap.joints.find((j) => j.id === pegMech.casementJointId);
                const isShut = !casJ || casJ.currentValue <= 0.25;
                if (!isShut && pegMech.stayEngaged && pegMech.activePegNumber > 1) {
                    const st = (pegMech.pegStops || []).find((s) => s.pegNumber === pegMech.activePegNumber);
                    stayBadgeTxt = st ? st.label : ('Peg ' + (pegMech.activePegNumber - 1));
                } else if (!isShut) {
                    stayBadgeTxt = Math.round(casJ.currentValue) + '°';
                }
            }

            const staysAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_actions',
                sectionId : 'act_stays',
                icon      : 'Stays',
                title     : 'Casement Stays',
                badgeText : stayBadgeTxt,
                infoText  : [
                    'Show or hide interior casement stays (Shortcut: S), switch between Peg and Sliding stay patterns, and step cleanly onto each physical peg-pin notch.'
                ],
                scopeEl   : host
            });

            if (hasConfig) {
                const topRow = Na__DlMain__IconRow();
                const staysBtn = Na__DlMain__IconButton({
                    icon    : 'Stays',
                    word    : staysOn ? 'Stays: On' : 'Stays: Off',
                    key     : 'S',
                    id      : 'naDlToggleStaysBtn',
                    help    : staysOn ? 'Casement stays shown. Click to omit.' : 'Casement stays omitted. Click to fit.',
                    active  : staysOn,
                    pressed : staysOn,
                    onClick : () => { Na__DlMain__PatchHardwareParams({ ShowStays : staysOn ? 'off' : 'on' }); }
                });
                topRow.appendChild(staysBtn);

                if (staysOn && !isClient) {
                    const staySel = document.createElement('select');
                    staySel.className       = 'na-dl-select';
                    staySel.id              = 'naDlStayStyleSelect';
                    staySel.style.flex      = '1 1 auto';
                    staySel.style.minWidth  = '0';
                    staySel.style.height    = '32px';
                    staySel.style.fontSize  = '12px';
                    staySel.setAttribute('aria-label', 'Stay Pattern');
                    [
                        ['peg_10in',     '10" Traditional Peg Stay'],
                        ['peg_12in',     '12" Traditional Peg Stay'],
                        ['sliding_10in', '10" Sliding Stay'],
                        ['sliding_12in', '12" Sliding Stay']
                    ].forEach(([val, lbl]) => {
                        const opt = document.createElement('option');
                        opt.value       = val;
                        opt.textContent = lbl;
                        if (val === stayStyle) opt.selected = true;
                        staySel.appendChild(opt);
                    });
                    staySel.addEventListener('change', (ev) => {
                        Na__DlMain__PatchHardwareParams({ StayStyle : ev.target.value });
                    });
                    topRow.appendChild(staySel);
                }
                staysAcc.bodyEl.appendChild(topRow);
            }

            if (staysOn && pegMech && Array.isArray(pegMech.pegStops) && pegMech.pegStops.length > 0) {
                const pegBar = document.createElement('div');
                pegBar.className = 'na-dl-segmented';
                pegBar.setAttribute('role', 'group');
                pegBar.setAttribute('aria-label', 'Peg position');

                const casJ   = snap.joints.find((j) => j.id === pegMech.casementJointId);
                const isShut = !casJ || casJ.currentValue <= 0.25;

                const mkPegBtn = (idx, lbl, helpTxt, isOn) => {
                    const pb = document.createElement('button');
                    pb.type               = 'button';
                    pb.className          = 'na-dl-segmented__btn' + (isOn ? ' na-dl-btn--active' : '');
                    pb.dataset.pegStopIdx = String(idx);
                    pb.setAttribute('aria-label', lbl);
                    pb.setAttribute('aria-pressed', String(!!isOn));
                    pb.appendChild(Na__DlIcon__Make(Na__DlMain__PegIcon(lbl), ''));
                    const words = document.createElement('span');
                    words.className   = 'na-dl-segmented__label';
                    words.textContent = lbl;
                    pb.appendChild(words);
                    Na__DlTip__Attach(pb, { Title : lbl, Help : helpTxt });
                    pb.addEventListener('click', () => Na__DlKinematics__StepPegHole(idx, pegMech.id));
                    return pb;
                };

                pegBar.appendChild(mkPegBtn(0, 'Shut', 'Close casement onto its parking pins.', isShut));
                pegMech.pegStops.forEach((st, idx) => {
                    const active = !isShut && pegMech.stayEngaged && pegMech.activePegNumber === st.pegNumber;
                    pegBar.appendChild(mkPegBtn(idx + 1, st.label, 'Open to ' + st.label + ' (' + st.angleDeg + '°).', active));
                });
                staysAcc.bodyEl.appendChild(pegBar);
            }

            host.appendChild(staysAcc.sectionEl);
        }

        // 4. Casement Fastener & Night-Vent Action Section
        if (isCasementConfig || fastMech) {
            const curParams = Na__DlMain__GetActiveParams();
            const fastOn    = isCasementConfig ? (curParams.ShowFasteners !== 'off') : true;
            const fastStyle = String(curParams.FastenerStyle || 'spoon');

            const fastBadge = !fastOn
                ? 'Off'
                : (fastMech
                    ? (fastMech.nightVentActive ? 'Night-Vent' : (fastMech.latched ? 'Latched' : 'Unlatched'))
                    : 'Fitted');

            const fastAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_actions',
                sectionId : 'act_fastener',
                icon      : 'Fastener',
                title     : 'Casement Fastener',
                badgeText : fastBadge,
                infoText  : [
                    'Operate the casement fastener handle (0 to 90 degrees), toggle fastener visibility (Shortcut: L), or engage Slot 2 trickle ventilation on the Night-Vent fastener.'
                ],
                scopeEl   : host
            });

            if (hasConfig) {
                const fTopRow = Na__DlMain__IconRow();
                const fastBtn = Na__DlMain__IconButton({
                    icon    : 'Fastener',
                    word    : fastOn ? 'Fastener: On' : 'Fastener: Off',
                    key     : 'L',
                    id      : 'naDlToggleFastenersBtn',
                    help    : fastOn ? 'Fastener & wedge keep shown. Click to omit.' : 'Fastener omitted. Click to fit.',
                    active  : fastOn,
                    pressed : fastOn,
                    onClick : () => { Na__DlMain__PatchHardwareParams({ ShowFasteners : fastOn ? 'off' : 'on' }); }
                });
                fTopRow.appendChild(fastBtn);

                if (fastOn && !isClient) {
                    const fastSel = document.createElement('select');
                    fastSel.className      = 'na-dl-select';
                    fastSel.id             = 'naDlFastenerStyleSelect';
                    fastSel.style.flex     = '1 1 auto';
                    fastSel.style.minWidth = '0';
                    fastSel.style.height   = '32px';
                    fastSel.style.fontSize = '12px';
                    fastSel.setAttribute('aria-label', 'Fastener Pattern');
                    [
                        ['spoon',      'Traditional Spoon Fastener'],
                        ['night_vent', 'Locking Night-Vent Fastener']
                    ].forEach(([val, lbl]) => {
                        const opt = document.createElement('option');
                        opt.value       = val;
                        opt.textContent = lbl;
                        if (val === fastStyle) opt.selected = true;
                        fastSel.appendChild(opt);
                    });
                    fastSel.addEventListener('change', (ev) => {
                        Na__DlMain__PatchHardwareParams({ FastenerStyle : ev.target.value });
                    });
                    fTopRow.appendChild(fastSel);
                }
                fastAcc.bodyEl.appendChild(fTopRow);
            }

            if (fastOn && latchJoint) {
                const lSlider = Na__DlUi__CreateSliderRow({
                    label           : 'Handle Latch Angle',
                    min             : latchJoint.minValue,
                    max             : latchJoint.maxValue,
                    rangeStep       : 1,
                    numberStep      : 1,
                    value           : latchJoint.currentValue,
                    unit            : '°',
                    liveWhileTyping : true,
                    dataAttrs       : { jointSliderId : latchJoint.id },
                    onLiveInput     : (deg) => Na__DlKinematics__SetJointValue(latchJoint.id, deg),
                    onCommit        : (deg) => Na__DlKinematics__SetJointValue(latchJoint.id, deg)
                });
                fastAcc.bodyEl.appendChild(lSlider.wrap);
            }

            if (fastOn && fastMech) {
                const actRow = Na__DlMain__IconRow();
                const casJ   = snap.joints.find((j) => j.id === fastMech.casementJointId);
                const isOpen = casJ && casJ.currentValue > 0.3;

                actRow.appendChild(Na__DlMain__IconButton({
                    icon    : 'CloseLatch',
                    word    : Na__DlMain__FastenerWords(fastMech, isOpen),
                    id      : 'naDlOperateFastenerBtn',
                    help    : 'Operates the fastener: lifts handle before opening and drops shut after closing.',
                    active  : !fastMech.latched,
                    onClick : () => Na__DlKinematics__ToggleFastenerLatch(fastMech.id)
                }));

                if (fastMech.style === 'night_vent') {
                    actRow.appendChild(Na__DlMain__IconButton({
                        icon    : 'NightVent',
                        word    : Na__DlMain__NightVentWords(fastMech.nightVentActive),
                        id      : 'naDlNightVentBtn',
                        help    : 'Engage Slot 2 trickle ventilation on the Wedge Keep.',
                        active  : Boolean(fastMech.nightVentActive),
                        pressed : Boolean(fastMech.nightVentActive),
                        onClick : () => Na__DlKinematics__TriggerNightVent()
                    }));
                }
                fastAcc.bodyEl.appendChild(actRow);
            }

            host.appendChild(fastAcc.sectionEl);
        }

        // Fallback section on standalone static parts with zero joints/hardware so Actions is never blank
        if (!host.children.length) {
            const frameAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'right_actions',
                sectionId : 'act_framing',
                icon      : 'FitView',
                title     : 'Stage Framing',
                badgeText : 'Ready',
                infoText  : [
                    'Re-centre the part in the 3D stage or cycle views using the bottom View Carousel.'
                ],
                scopeEl   : host
            });
            const fRow = Na__DlMain__IconRow();
            fRow.appendChild(Na__DlMain__IconButton({
                icon    : 'FitView',
                word    : 'Fit View',
                key     : 'F',
                help    : 'Frame the whole part cleanly in the viewport.',
                onClick : () => Na__DlEngine__ZoomExtents()
            }));
            frameAcc.bodyEl.appendChild(fRow);
            host.appendChild(frameAcc.sectionEl);
        }

        host.scrollTop = prevScroll;
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Left Panel -> "Settings & Tools" Builder (Staff Mode)
// -----------------------------------------------------------------------------

    function Na__DlMain__RenderLeftPanel() {
        const host = document.getElementById('naDlLeftScroll');
        if (!host || Na__DlMain__State.isClientLink) return;
        Na__DlTip__Hide();

        const prevScroll = host.scrollTop;
        host.innerHTML   = '';

        const ctx = Na__DlMain__State.sceneCtx;
        if (!ctx || !ctx.bundle) return;

        // Section 1: Stage & Display
        const whitecard = Na__DlEngine__State.whitecardMode;
        const stageAcc  = Na__DlUi__CreateAccordionSection({
            groupKey  : 'left',
            sectionId : 'left_stage',
            icon      : 'StageDisplay',
            title     : 'Stage & Display',
            badgeText : whitecard ? 'Whitecard' : 'PBR',
            infoText  : [
                'Control framing, MaxEngine PBR materials versus architectural whitecard clay, ground reference grid, and 3D callout pins.'
            ],
            scopeEl   : host
        });

        const stageBtns = Na__DlMain__IconRow();
        stageBtns.append(
            Na__DlMain__IconButton({
                icon    : 'FitView',
                word    : 'Fit View',
                key     : 'F',
                help    : 'Frame the whole detail cleanly in the viewport.',
                onClick : () => Na__DlEngine__ZoomExtents()
            }),
            Na__DlMain__IconButton({
                icon    : 'RenderMode',
                word    : whitecard ? 'Mode: Whitecard' : 'Mode: MaxEngine PBR',
                help    : whitecard ? 'Currently Whitecard clay. Click for MaxEngine PBR materials.' : 'Currently MaxEngine PBR. Click for Whitecard clay.',
                active  : whitecard,
                pressed : whitecard,
                onClick : async () => {
                    await Na__DlEngine__SetWhitecardMode(!Na__DlEngine__State.whitecardMode);
                    Na__DlMain__RenderLeftPanel();
                    Na__DlMain__SyncViewCarousel({ wake : false });
                }
            }),
            Na__DlMain__IconButton({
                icon    : 'Grid',
                word    : 'Ground Grid',
                help    : 'Show or hide the studio ground reference grid.',
                active  : Na__DlEngine__State.gridVisible,
                pressed : Na__DlEngine__State.gridVisible,
                onClick : () => {
                    Na__DlEngine__SetGridVisible(!Na__DlEngine__State.gridVisible);
                    Na__DlMain__RenderLeftPanel();
                }
            }),
            Na__DlMain__IconButton({
                icon    : 'Callouts',
                word    : 'Callouts',
                help    : 'Show or hide numbered 3D construction callout pins.',
                active  : Na__DlTools3d__State.calloutsVisible,
                pressed : Na__DlTools3d__State.calloutsVisible,
                onClick : () => {
                    Na__DlTools3d__State.calloutsVisible = !Na__DlTools3d__State.calloutsVisible;
                    Na__DlTools3d__RebuildCalloutDom();
                    Na__DlMain__RenderLeftPanel();
                }
            })
        );
        stageAcc.bodyEl.appendChild(stageBtns);
        host.appendChild(stageAcc.sectionEl);

        // Section 2: Section Cut & 3D Measure
        const measCount = Na__DlTools3d__State.measurements.length;
        const secBadge  = Na__DlTools3d__State.sectionEnabled
            ? ('Cut ' + Na__DlTools3d__State.sectionAxis + ' · ' + Math.round(Na__DlTools3d__State.sectionFraction * 100) + '%')
            : (measCount > 0 ? (measCount + ' dim') : 'Off');

        const secAcc = Na__DlUi__CreateAccordionSection({
            groupKey  : 'left',
            sectionId : 'left_section',
            icon      : 'SectionCut',
            title     : 'Section Cut & Measure',
            badgeText : secBadge,
            infoText  : [
                'Slice live X/Y/Z capped cross-sections (#f0f0f0 fill with #323232 outlines) or snap point-to-point 3D millimetre measurements across vertices and faces.'
            ],
            scopeEl   : host
        });

        const toolRow = Na__DlMain__IconRow();
        toolRow.append(
            Na__DlMain__IconButton({
                icon    : 'SectionCut',
                word    : 'Section Cut',
                key     : 'X',
                help    : 'Toggle live capped cross-section plane.',
                active  : Na__DlTools3d__State.sectionEnabled,
                pressed : Na__DlTools3d__State.sectionEnabled,
                onClick : () => {
                    Na__DlTools3d__State.sectionEnabled = !Na__DlTools3d__State.sectionEnabled;
                    Na__DlTools3d__UpdateSection();
                    Na__DlMain__RenderLeftPanel();
                }
            }),
            Na__DlMain__IconButton({
                icon    : 'Measure',
                word    : '3D Measure',
                key     : 'M',
                help    : 'Click two points on the detail to measure between them in millimetres. Escape exits.',
                active  : Na__DlTools3d__State.measureActive,
                pressed : Na__DlTools3d__State.measureActive,
                onClick : () => {
                    Na__DlTools3d__State.measureActive    = !Na__DlTools3d__State.measureActive;
                    Na__DlTools3d__State.measurePendingPt = null;
                    Na__DlKinematics__SetSuspended(Na__DlTools3d__State.measureActive);
                    if (Na__DlTools3d__State.measureActive) {
                        Na__DlApi__ShowToast('3D Measure active: click two points on the detail.');
                    }
                    Na__DlMain__RenderLeftPanel();
                }
            })
        );

        if (measCount > 0) {
            const clrMeas = Na__DlMain__IconButton({
                icon    : 'ClearMeasure',
                word    : 'Clear (' + measCount + ')',
                help    : 'Remove all drawn 3D measurements.',
                onClick : () => {
                    Na__DlTools3d__State.measurements = [];
                    Na__DlEngine__State.needsRender   = true;
                    Na__DlMain__RenderLeftPanel();
                }
            });
            const badge = document.createElement('span');
            badge.className   = 'na-dl-btn__badge';
            badge.textContent = String(measCount);
            clrMeas.appendChild(badge);
            toolRow.appendChild(clrMeas);
        }
        secAcc.bodyEl.appendChild(toolRow);

        if (Na__DlTools3d__State.sectionEnabled) {
            const axisRow = document.createElement('div');
            axisRow.className = 'na-dl-icon-row na-dl-icon-row--nowrap';

            const axisSeg = document.createElement('div');
            axisSeg.className = 'na-dl-segmented na-dl-segmented--compact';
            axisSeg.setAttribute('role', 'group');
            axisSeg.setAttribute('aria-label', 'Cut direction');

            [['X', 'Vertical Cut', 'Vertical'], ['Y', 'Plan Cut', 'Plan'], ['Z', 'Depth Cut', 'Depth']].forEach(([ax, lbl, shortLbl]) => {
                const ab = document.createElement('button');
                const on = Na__DlTools3d__State.sectionAxis === ax;
                ab.type      = 'button';
                ab.className = 'na-dl-segmented__btn' + (on ? ' na-dl-btn--active' : '');
                ab.setAttribute('aria-label', lbl);
                ab.setAttribute('aria-pressed', String(on));
                ab.textContent = shortLbl;
                Na__DlTip__Attach(ab, { Title : lbl, Help : 'Slice along the ' + ax + ' axis.' });
                ab.addEventListener('click', () => {
                    Na__DlTools3d__State.sectionAxis = ax;
                    Na__DlTools3d__UpdateSection();
                    Na__DlMain__RenderLeftPanel();
                });
                axisSeg.appendChild(ab);
            });
            axisRow.appendChild(axisSeg);

            axisRow.appendChild(Na__DlMain__IconButton({
                icon    : 'Flip',
                word    : 'Flip Cut',
                help    : 'Invert the section plane to inspect the opposite side.',
                onClick : () => {
                    Na__DlTools3d__State.sectionFlipped = !Na__DlTools3d__State.sectionFlipped;
                    Na__DlTools3d__UpdateSection();
                }
            }));

            const secSlider = Na__DlUi__CreateSliderRow({
                label           : 'Cut Position',
                min             : 5,
                max             : 95,
                rangeStep       : 1,
                numberStep      : 1,
                value           : Math.round(Na__DlTools3d__State.sectionFraction * 100),
                unit            : '%',
                rangeId         : 'naDlSectionSlider',
                numberId        : 'naDlSectionNumber',
                liveWhileTyping : true,
                onLiveInput     : (pct) => {
                    Na__DlTools3d__State.sectionFraction = pct / 100.0;
                    Na__DlTools3d__UpdateSection();
                    const b = secAcc.sectionEl.querySelector('.na-dl-acc__badge');
                    if (b) b.textContent = 'Cut ' + Na__DlTools3d__State.sectionAxis + ' · ' + Math.round(pct) + '%';
                },
                onCommit        : (pct) => {
                    Na__DlTools3d__State.sectionFraction = pct / 100.0;
                    Na__DlTools3d__UpdateSection();
                }
            });

            secAcc.bodyEl.append(axisRow, secSlider.wrap);
        }
        host.appendChild(secAcc.sectionEl);

        // Section 3: Assembly Outliner (its own window, or docked on the stage)
        const outOpen   = Na__DlOutliner__IsOpen();
        const outHidden = Na__DlOutliner__GetSnapshot().hidden.length;
        const nodeCount = ctx.nodeMap ? ctx.nodeMap.size : 0;

        const outAcc = Na__DlUi__CreateAccordionSection({
            groupKey  : 'left',
            sectionId : 'left_outliner',
            icon      : 'Outliner',
            title     : 'Assembly Outliner',
            badgeText : outOpen ? 'Open' : (nodeCount + ' nodes'),
            infoText  : [
                'Every part of this detail as a tree, in its own window (or docked on the stage). Up and Down step through the parts, Right and Left go into and out of each assembly. While it is open, a click on a part in 3D selects it instead of opening it. Right-click a part to copy its details for a bug report. Shortcut: O.'
            ],
            scopeEl   : host
        });

        const outBtnRow = document.createElement('div');
        outBtnRow.style.display = 'flex';
        outBtnRow.style.gap     = '6px';

        const toggleOutBtn = document.createElement('button');
        toggleOutBtn.type        = 'button';
        toggleOutBtn.className   = 'na-dl-btn' + (outOpen ? ' na-dl-btn--primary' : '');
        toggleOutBtn.style.flex  = '1';
        toggleOutBtn.textContent = outOpen ? 'Close Assembly Outliner (O)' : 'Open Assembly Outliner (O)';
        Na__DlIcon__Lead(toggleOutBtn, 'Outliner');
        toggleOutBtn.addEventListener('click', () => {
            Na__DlOutliner__Toggle();                                           // <-- Its onOpenChange syncs the header and this panel
        });
        outBtnRow.appendChild(toggleOutBtn);

        if (Na__DlMain__State.selectedEntry || outHidden > 0) {
            const clrSelBtn = Na__DlMain__IconButton({
                icon    : 'Show',
                word    : 'Show All Parts',
                help    : 'Clear active part selection and restore full assembly visibility, parts hidden in the Assembly Outliner too.',
                onClick : () => {
                    Na__DlMain__State.selectedEntry = null;
                    Na__DlBuilder__ApplyFocusState(ctx, null, 'highlight');
                    Na__DlOutliner__RevealNode(null);
                    if (outHidden > 0) Na__DlOutliner__Command('showAll');
                    Na__DlMain__RenderLeftPanel();
                }
            });
            outBtnRow.appendChild(clrSelBtn);
        }

        outAcc.bodyEl.appendChild(outBtnRow);
        host.appendChild(outAcc.sectionEl);

        // Section 4: Selected Element Inspector & 2D Views
        const selEntry = Na__DlMain__State.selectedEntry;
        const inspAcc  = Na__DlUi__CreateAccordionSection({
            groupKey  : 'left',
            sectionId : 'left_inspector',
            icon      : 'Inspector',
            title     : 'Element Inspector',
            badgeText : selEntry ? (selEntry.refValeId || 'Selected') : 'None',
            infoText  : [
                'Click any part in the 3D viewport or Assembly Outliner to inspect its Vale ID, section dimensions, DataLib material, Ghost/Isolate focus modes, and 2D Front/Right/Top projections.'
            ],
            scopeEl   : host
        });

        Na__DlInspector__RenderPartBody(
            inspAcc.bodyEl,
            ctx,
            selEntry,
            Na__DlMain__State.focusMode,
            (newMode) => {
                Na__DlMain__State.focusMode = newMode;
                Na__DlBuilder__ApplyFocusState(
                    ctx,
                    Na__DlMain__State.selectedEntry ? Na__DlMain__State.selectedEntry.uid : null,
                    newMode
                );
                Na__DlMain__RenderLeftPanel();
                Na__DlOutliner__Render();                                       // <-- The outliner's Isolate and Ghost buttons show the new mode
            }
        );
        host.appendChild(inspAcc.sectionEl);

        // Section 5: Gated CAD & SketchUp Masters (Employee+)
        const srcFiles = ctx.bundle.sourceFiles || [];
        if (srcFiles.length > 0) {
            const cadAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'left',
                sectionId : 'left_cad',
                icon      : 'CadMasters',
                title     : 'CAD & SketchUp Masters',
                badgeText : srcFiles.length + (srcFiles.length === 1 ? ' file' : ' files'),
                infoText  : [
                    'Protected ServerData__SourceCadFiles (.skp and .dxf) available exclusively to signed-in Vale staff via X-Accel-Redirect. Never exposed on client share links.'
                ],
                scopeEl   : host
            });

            const dlList = Na__DlMain__IconRow();
            srcFiles.forEach((sf) => {
                const ext = String(sf.ext || '').toUpperCase();
                const a   = Na__DlMain__IconButton({
                    element : 'a',
                    icon    : ext === 'SKP' ? 'DownloadSkp' : 'DownloadDxf',
                    word    : 'Download .' + ext,
                    help    : sf.fileName
                });
                a.href = 'api/library/' + encodeURIComponent(ctx.bundle.detailId) + '/source-download/' + encodeURIComponent(sf.fileName);
                dlList.appendChild(a);
            });
            cadAcc.bodyEl.appendChild(dlList);
            host.appendChild(cadAcc.sectionEl);
        }

        // Section 6: Standards Authoring (Management / AppAdmin - Catalogue Standards Only, Hidden on Client Demos)
        if (Na__DlMain__State.canAuthor && !Na__DlMain__State.activeDemoId) {
            const rawRec      = (ctx.rawBundle && ctx.rawBundle.record) || ctx.bundle.record || {};
            const idBlk       = rawRec.DetailAssembly__Record__Identity || rawRec.DetailAsset__Record__Identity || rawRec.DetailFamily__Record__Identity || {};
            const kinSnap     = Na__DlKinematics__GetSnapshot();
            const isCfgActive = Na__DlParametric__HasConfigurator(rawRec)
                && !Na__DlParametric__IsBaselineParams(rawRec, Na__DlMain__GetActiveParams());
            const isExpActive = Boolean(kinSnap && kinSnap.explodeEnabled && kinSnap.explodeFactor > 0.005);
            const statusTxt   = (isCfgActive || isExpActive)
                ? 'Protected'
                : (idBlk.Identity__Status === 'Approved Standard' ? 'Approved' : (idBlk.Identity__Status || 'Standard'));

            const authAcc = Na__DlUi__CreateAccordionSection({
                groupKey  : 'left',
                sectionId : 'left_authoring',
                icon      : 'AdminAuthoring',
                title     : 'Standards Authoring',
                badgeText : statusTxt,
                infoText  : [
                    'Management and AppAdmin tools for setting SSOT governance status, baking 4:3 Gallery WebP thumbnails, saving 3D view presets, and anchoring numbered callout pins.',
                    'Automatically locked whenever Custom Configurator or Explode preview changes are active so catalogue standards are never overwritten by mistake.'
                ],
                scopeEl   : host
            });

            Na__DlAuthor__RenderPanelBody(authAcc.bodyEl, ctx, {
                getGuardState : () => {
                    const rawR = (Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.rawBundle && Na__DlMain__State.sceneCtx.rawBundle.record) || {};
                    const kS   = Na__DlKinematics__GetSnapshot();
                    return {
                        activeDemoId        : Na__DlMain__State.activeDemoId,
                        isConfiguredPreview : Na__DlParametric__HasConfigurator(rawR)
                            && !Na__DlParametric__IsBaselineParams(rawR, Na__DlMain__GetActiveParams()),
                        isExploded          : Boolean(kS && kS.explodeEnabled && kS.explodeFactor > 0.005),
                        onResetStandard     : async () => {
                            Na__DlKinematics__SetExplodeFactor(0.0);
                            if (Na__DlParametric__HasConfigurator(rawR)) {
                                await Na__DlConfigurator__ApplyPatch(Na__DlParametric__DefaultParams(rawR), false);
                            }
                            Na__DlMain__RenderActionsTab();
                            Na__DlMain__RenderLeftPanel();
                        }
                    };
                },
                onIndexChanged : () => Na__DlMain__RefreshLibraryIndex(),
                onRecordSaved  : async () => {
                    await Na__DlMain__RefreshLibraryIndex();
                    Na__DlMain__RenderActionsTab();
                    Na__DlMain__RenderLeftPanel();
                    Na__DlMain__SyncViewCarousel({ wake : true });
                }
            });
            host.appendChild(authAcc.sectionEl);
        }

        host.scrollTop = prevScroll;
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Parametric Rebuild, Navigation & Boot
// -----------------------------------------------------------------------------

    async function Na__DlMain__RebuildParametricScene(newParams) {
        const curCtx = Na__DlMain__State.sceneCtx;
        if (!curCtx || !curCtx.rawBundle) return;

        const prevSnap  = Na__DlKinematics__GetSnapshot();
        const savedCamP = Na__DlEngine__State.camera ? Na__DlEngine__State.camera.position.clone() : null;
        const savedCamT = Na__DlEngine__State.controls ? Na__DlEngine__State.controls.target.clone() : null;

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
        Na__DlMain__RenderActionsTab();
        Na__DlMain__RenderLeftPanel();
        Na__DlMain__SyncViewCarousel({ wake : false });
    }

    async function Na__DlMain__RefreshLibraryIndex() {
        if (Na__DlMain__State.isClientLink) return;
        const idx = await Na__DlApi__RequestJson('library/index');
        Na__DlMain__State.indexPayload = idx;
        Na__DlMain__State.canAuthor    = Boolean(idx.canAuthor);
        Na__DlMain__State.canConfigure = idx.canConfigure !== false;
        Na__DlGallery__SetData(idx);
        Na__DlMain__SyncHeaderControls();
    }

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
        } else if (cfgSnap.activeDemo && cfgSnap.activeDemo.demoId && cfgSnap.isDirty) {
            demoCtx = {
                demoId           : cfgSnap.activeDemo.demoId,
                title            : cfgSnap.activeDemo.title,
                clientName       : cfgSnap.activeDemo.clientName,
                projectCode      : cfgSnap.activeDemo.projectCode,
                parameterSummary : cfgSnap.parameterSummary + ' (Unsaved edits)',
                unsavedCustom    : true,
                onSaveFirst      : () => Na__DlConfigurator__SaveFromBridge({ saveAsNew : false, openShareAfter : true })
            };
        } else if (cfgSnap.supported && cfgSnap.isDirty) {
            demoCtx = {
                unsavedCustom   : true,
                onSaveFirst     : () => {
                    Na__DlMain__SetRightTab('configure', false);
                    const cfgHost = document.getElementById('naDlConfiguratorDrawer');
                    Na__DlUi__SetOpenSection('right_configure', 'cfg_save_demo', cfgHost);
                    const cliInp = document.getElementById('naDlCfgClientName');
                    if (cliInp) cliInp.focus();
                },
                onResetStandard : async () => {
                    const rawR = (Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.rawBundle && Na__DlMain__State.sceneCtx.rawBundle.record) || {};
                    if (Na__DlParametric__HasConfigurator(rawR)) {
                        await Na__DlConfigurator__ApplyPatch(Na__DlParametric__DefaultParams(rawR), false);
                    }
                    Na__DlMain__OpenViewerShareModal();
                }
            };
        }

        Na__DlShares__OpenModal(Na__DlMain__State.activeValeId, ident.Identity__Name || '', demoCtx);
    }

    async function Na__DlMain__ShowGallery(pushHistory, targetTab) {
        if (Na__DlMain__State.isClientLink) return;
        targetTab = targetTab || Na__DlRoute__Read().tab || undefined;          // <-- No tab given (Back): the tab in the address

        Na__DlMain__State.activeValeId = null;
        Na__DlMain__State.activeDemoId = null;

        document.getElementById('naDlViewerRoot').hidden         = true;
        document.getElementById('naDlGalleryRoot').hidden        = false;
        document.getElementById('naDlBreadcrumbBack').hidden     = true;
        document.getElementById('naDlConfiguratorToggle').hidden = true;
        document.getElementById('naDlOutlinerToggle').hidden     = true;
        document.getElementById('naDlShareBtn').hidden           = true;
        Na__DlOutliner__ClearScene();                                           // <-- No detail open: the outliner empties; its window stays where it is
        Na__DlCarousel__Hide();

        if (pushHistory !== false) {
            const url = Na__DlRoute__TabUrl(targetTab);                         // <-- The tab's path (/client-demo, /components...); detail, demo, configure and view dropped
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

    async function Na__DlMain__OpenDetail3d(valeId, pushHistory, options) {
        const opts             = options || {};
        const demoId           = (opts.demoId || '').trim();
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

        Na__DlMain__State.activeValeId         = valeId;
        Na__DlMain__State.activeDemoId         = demoId || null;
        Na__DlMain__State.sceneCtx             = sceneCtx;
        Na__DlMain__State.selectedEntry        = null;
        Na__DlMain__State.focusMode            = 'highlight';
        Na__DlMain__State.activeSceneId        = null;
        Na__DlMain__State.clientParamOverrides = null;

        // CRITICAL UI RULE (Adam, 02-Dec-2026): Every accordion section across Left & Right panels starts folded on init/load
        Na__DlUi__ResetAllAccordions();

        if (!Na__DlMain__State.isClientLink) {
            Na__DlConfigurator__BindDetail(
                valeId,
                rawBundle.record,
                rawBundle.customDemo || null,
                null
            );

            const canCfg = Na__DlParametric__HasConfigurator(rawBundle.record) && Na__DlMain__State.canConfigure;
            Na__DlMain__State.activeRightTab = (openConfigurator && canCfg) ? 'configure' : null;
        } else {
            Na__DlMain__State.activeRightTab = null;
        }

        Na__DlMain__SyncRightTabsDom();
        Na__DlMain__UpdateViewerSubtitle();
        Na__DlMain__SyncHeaderControls();

        Na__DlKinematics__BindScene(sceneCtx);
        Na__DlOutliner__BindScene(sceneCtx);
        Na__DlTools3d__BindScene(sceneCtx);

        const scenes = (sceneCtx.assemblyDoc && sceneCtx.assemblyDoc.DetailAssembly__Record__Scenes) || [];
        if (scenes.length > 0) {
            Na__DlMain__ApplySavedSceneFull(scenes[0], { animate : false, fromCarousel : true });
        } else {
            Na__DlEngine__ZoomExtents();
            Na__DlMain__RenderActionsTab();
        }

        Na__DlMain__SyncViewCarousel({ initialReveal : true, wake : true });
        Na__DlMain__RenderLeftPanel();
    }

    async function Na__DlMain__Start() {
        const params         = new URLSearchParams(window.location.search);
        const detailParam    = (params.get('detail') || '').trim();
        const demoParam      = (params.get('demo') || '').trim();
        const shareParam     = (params.get('share') || '').trim();
        const viewParam      = (params.get('view') || '').trim();
        const configureParam = (params.get('configure') || '').trim() === '1';

        const cfgResp = await fetch('02__Src__AppModules/02__AppData/Na__DetailLibrary__AppConfig__.json');
        Na__DlMain__State.appConfig = await cfgResp.json();
        Na__DlActivity__Initialize({ getState : () => Na__DlMain__State });  // <-- v0.7.3: key actions to the server's activity ledger (listens only)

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

        // Decorate Side Panel Titles & Tabs With Icons + Wire Drag-Resizable Columns
        const leftTitle  = document.getElementById('naDlLeftPanelTitle');
        const tabActions = document.getElementById('naDlTabActions');
        const tabConfig  = document.getElementById('naDlTabConfigure');
        const rightTitle = document.getElementById('naDlRightPanelTitle');
        if (leftTitle) Na__DlIcon__Lead(leftTitle, 'StageDisplay');
        if (rightTitle) Na__DlIcon__Lead(rightTitle, 'Animated');
        if (tabActions) Na__DlIcon__Lead(tabActions, 'Animated');
        if (tabConfig) Na__DlIcon__Lead(tabConfig, 'Configurator');

        Na__DlUi__InitSidePanels({
            shellEl         : document.getElementById('naDlViewerRoot'),
            leftColumnEl    : document.getElementById('naDlLeftColumn'),
            rightColumnEl   : document.getElementById('naDlRightColumn'),
            leftPanelEl     : document.getElementById('naDlLeftPanel'),
            rightPanelEl    : document.getElementById('naDlRightPanel'),
            leftGripEl      : document.getElementById('naDlLeftGrip'),
            rightGripEl     : document.getElementById('naDlRightGrip'),
            leftReopenBtn   : document.getElementById('naDlLeftReopenBtn'),
            rightReopenBtn  : document.getElementById('naDlRightReopenBtn'),
            onColumnChanged : () => Na__DlMain__SyncHeaderControls()
        });

        Na__DlCarousel__Initialize(document.getElementById('naDlViewCarousel'), {
            onSelectScene : (sc, idx, animateFlight) => {
                Na__DlMain__ApplySavedSceneFull(sc, {
                    animate      : animateFlight !== false,
                    fromCarousel : true
                });
            }
        });

        const leftFoldBtn  = document.getElementById('naDlLeftFoldBtn');
        const rightFoldBtn = document.getElementById('naDlRightFoldBtn');
        if (leftFoldBtn) {
            Na__DlTip__Attach(leftFoldBtn, { Title : 'Fold Settings & Tools', Help : 'Collapse the left panel to expand the 3D stage.' });
            leftFoldBtn.addEventListener('click', () => Na__DlUi__SetColumnFolded('left', true));
        }
        if (rightFoldBtn) {
            Na__DlTip__Attach(rightFoldBtn, { Title : 'Fold Right Panel', Help : 'Collapse the right panel to expand the 3D stage.' });
            rightFoldBtn.addEventListener('click', () => Na__DlUi__SetColumnFolded('right', true));
        }
        if (tabActions) tabActions.addEventListener('click', () => Na__DlMain__ToggleRightGroup('actions'));
        if (tabConfig) tabConfig.addEventListener('click', () => Na__DlMain__ToggleRightGroup('configure'));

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
                Na__DlRoute__ReplaceTab(tabKey);                                // <-- The tab's path in the address (was ?view=demos)
            }
        });

        Na__DlConfigurator__Initialize(document.getElementById('naDlConfiguratorDrawer'), {
            onParamsChange   : (newParams) => Na__DlMain__RebuildParametricScene(newParams),
            captureThumbnail : async (widthPx) => {
                // Guarantee saved Client Demo thumbnails are never exploded even if Explode slider was moved
                const snap    = Na__DlKinematics__GetSnapshot();
                const prevExp = (snap && snap.explodeEnabled) ? snap.explodeFactor : 0.0;
                if (prevExp > 0.005) Na__DlKinematics__SetExplodeFactor(0.0);
                try {
                    return Na__DlEngine__CaptureCardThumbnailWebp(widthPx || 1200);
                } finally {
                    if (prevExp > 0.005) Na__DlKinematics__SetExplodeFactor(prevExp);
                }
            },
            onDemoSaved      : async (savedDemo, openShareAfter) => {
                Na__DlMain__State.activeDemoId = savedDemo.demoId;
                if (Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.rawBundle) {
                    Na__DlMain__State.sceneCtx.rawBundle.customDemo = savedDemo;
                }
                const url = new URL(window.location.href);
                url.searchParams.set('detail', savedDemo.baseValeId);
                url.searchParams.set('demo', savedDemo.demoId);
                window.history.replaceState({ detail : savedDemo.baseValeId, demo : savedDemo.demoId }, '', url.toString());

                Na__DlMain__UpdateViewerSubtitle();
                Na__DlMain__RenderLeftPanel();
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
            onClose : () => Na__DlMain__SetRightTab(null, true)
        });

        // Assembly Outliner (26): its own window or docked; arrows step the parts, pick only in 3D while open, right-click to copy
        let outLeftPanelTimer = 0;
        const outRenderLeftPanelSoon = () => {                                  // <-- Held arrow keys select many parts a second: the 3D lights at once, the panel once they rest
            window.clearTimeout(outLeftPanelTimer);
            outLeftPanelTimer = window.setTimeout(() => Na__DlMain__RenderLeftPanel(), 90);
        };
        Na__DlOutliner__Initialize(document.getElementById('naDlOutlinerDrawer'), (entry) => {
            Na__DlMain__State.selectedEntry = entry;
            Na__DlBuilder__ApplyFocusState(Na__DlMain__State.sceneCtx, entry ? entry.uid : null, Na__DlMain__State.focusMode);
            outRenderLeftPanelSoon();
        }, {
            canvasEl      : canvasEl,
            onSelectGroup : (uids) => {                                         // <-- A group row (one Vale ID, material or tier): light every part in it
                Na__DlMain__State.selectedEntry = null;
                Na__DlBuilder__ApplyFocusState(Na__DlMain__State.sceneCtx, uids, Na__DlMain__State.focusMode);
                outRenderLeftPanelSoon();
            },
            getFocusMode  : () => Na__DlMain__State.focusMode,
            setFocusMode  : (mode) => {
                Na__DlMain__State.focusMode = mode || 'highlight';
                Na__DlBuilder__ApplyFocusState(
                    Na__DlMain__State.sceneCtx,
                    Na__DlMain__State.selectedEntry ? Na__DlMain__State.selectedEntry.uid : null,
                    Na__DlMain__State.focusMode
                );
                outRenderLeftPanelSoon();
            },
            onOpenChange  : () => {
                Na__DlMain__SyncHeaderControls();
                Na__DlMain__RenderLeftPanel();
            },
            getContext    : () => ({
                demoId         : Na__DlMain__State.activeDemoId,
                sectionEnabled : Na__DlTools3d__State.sectionEnabled
            })
        });

        Na__DlKinematics__Initialize(canvasEl, {
            onPoseChange : (snap) => Na__DlMain__SyncSlidersFromPose(snap),
            onPartClick  : (entry) => {
                Na__DlMain__State.selectedEntry = entry;
                Na__DlOutliner__RevealNode(entry ? entry.uid : null);
                Na__DlBuilder__ApplyFocusState(Na__DlMain__State.sceneCtx, entry ? entry.uid : null, Na__DlMain__State.focusMode);
                Na__DlMain__RenderLeftPanel();
            }
        });

        Na__DlTools3d__Initialize(
            canvasEl,
            document.getElementById('naDlSvgOverlay'),
            document.getElementById('naDlCalloutsLayer'),
            document.getElementById('naDlCalloutCard'),
            () => Na__DlMain__RenderLeftPanel()
        );

        // Interactive Annotations (42): add by clicking a part (N), drag, edit in place, renumber, undo, Save Annotations
        Na__DlAnno__Initialize({
            stageEl       : document.getElementById('naDlStageCentre'),
            canvasEl      : canvasEl,
            getContext    : () => ({
                canAuthor    : Na__DlMain__State.canAuthor,
                isClientLink : Na__DlMain__State.isClientLink,
                activeDemoId : Na__DlMain__State.activeDemoId
            }),
            onToolChanged : () => Na__DlMain__RenderLeftPanel()
        });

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
            if (!Na__DlMain__IsConfigureAvailable()) return;
            if (!Na__DlUi__IsColumnFolded('right') && Na__DlMain__State.activeRightTab === 'configure') {
                Na__DlMain__SetRightTab(null, true);
            } else {
                Na__DlMain__SetRightTab('configure', true);
            }
        });

        document.getElementById('naDlOutlinerToggle').addEventListener('click', () => {
            Na__DlOutliner__Toggle();                                           // <-- In its own window by default (a click may open one); its onOpenChange syncs the header and the left panel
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
            else Na__DlMain__ShowGallery(false, Na__DlRoute__Read().tab || (v === 'demos' ? 'demos' : 'details'));
        });

        // Keyboard Hotkeys
        window.addEventListener('keydown', (ev) => {
            const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : '';
            if (tag === 'input' || tag === 'textarea' || tag === 'select') {
                if (ev.key === 'Escape') ev.target.blur();
                return;
            }
            if (ev.ctrlKey || ev.metaKey || ev.altKey) return;                  // <-- Ctrl+S, Ctrl+C, Ctrl+F, Ctrl+L belong to the browser and the annotation editor, not the plain-letter keys
            if (Na__DlOutliner__HandleStageKey(ev)) return;                     // <-- Outliner open: Up and Down step the parts, Right and Left go in and out of assemblies
            const inViewer = !document.getElementById('naDlViewerRoot').hidden;
            if (ev.key === '/' && !document.getElementById('naDlGalleryRoot').hidden) {
                ev.preventDefault();
                Na__DlGallery__FocusSearch();
            } else if ((ev.key === 'f' || ev.key === 'F') && inViewer) {
                Na__DlEngine__ZoomExtents();
            } else if ((ev.key === 'c' || ev.key === 'C') && !Na__DlMain__State.isClientLink && inViewer) {
                const cfgToggle = document.getElementById('naDlConfiguratorToggle');
                if (cfgToggle && !cfgToggle.hidden) {
                    cfgToggle.click();
                    Na__DlUi__WakePanel('right', 2200);
                }
            } else if ((ev.key === 'o' || ev.key === 'O') && !Na__DlMain__State.isClientLink && inViewer) {
                const outToggle = document.getElementById('naDlOutlinerToggle');
                if (outToggle && !outToggle.hidden) outToggle.click();
            } else if ((ev.key === 'x' || ev.key === 'X') && !Na__DlMain__State.isClientLink && inViewer) {
                Na__DlTools3d__State.sectionEnabled = !Na__DlTools3d__State.sectionEnabled;
                Na__DlTools3d__UpdateSection();
                if (Na__DlTools3d__State.sectionEnabled) {
                    Na__DlUi__SetOpenSection('left', 'left_section', document.getElementById('naDlLeftScroll'));
                    Na__DlUi__WakePanel('left', 2200);
                }
                Na__DlMain__RenderLeftPanel();
            } else if ((ev.key === 'm' || ev.key === 'M') && !Na__DlMain__State.isClientLink && inViewer) {
                Na__DlTools3d__State.measureActive    = !Na__DlTools3d__State.measureActive;
                Na__DlTools3d__State.measurePendingPt = null;
                Na__DlKinematics__SetSuspended(Na__DlTools3d__State.measureActive);
                Na__DlMain__RenderLeftPanel();
            } else if ((ev.key === 's' || ev.key === 'S') && inViewer) {
                const rawR = (Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.rawBundle && Na__DlMain__State.sceneCtx.rawBundle.record) || {};
                const engT = (rawR.DetailAssembly__Record__Configurator && rawR.DetailAssembly__Record__Configurator.Configurator__EngineType) || 'CasementWindowParametric';
                if (engT === 'CasementWindowParametric') {
                    const curP = Na__DlMain__GetActiveParams();
                    Na__DlMain__PatchHardwareParams({ ShowStays : curP.ShowStays === 'off' ? 'on' : 'off' });
                }
            } else if ((ev.key === 'l' || ev.key === 'L') && inViewer) {
                const rawR = (Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.rawBundle && Na__DlMain__State.sceneCtx.rawBundle.record) || {};
                const engT = (rawR.DetailAssembly__Record__Configurator && rawR.DetailAssembly__Record__Configurator.Configurator__EngineType) || 'CasementWindowParametric';
                if (engT === 'CasementWindowParametric') {
                    const curP = Na__DlMain__GetActiveParams();
                    Na__DlMain__PatchHardwareParams({ ShowFasteners : curP.ShowFasteners === 'off' ? 'on' : 'off' });
                }
            } else if (ev.key === 'Escape' && inViewer) {
                Na__DlTools3d__State.measureActive    = false;
                Na__DlTools3d__State.measurePendingPt = null;
                Na__DlKinematics__SetSuspended(false);
                Na__DlMain__State.selectedEntry       = null;
                Na__DlBuilder__ApplyFocusState(Na__DlMain__State.sceneCtx, null, 'highlight');
                Na__DlOutliner__RevealNode(null);
                Na__DlMain__RenderLeftPanel();
            }
        });

        // Expose Inspection & Automation Bridge for the Detail Library MCP Server
        window.__Na__DetailLibrary__McpBridge = {
            getState : () => ({
                activeValeId    : Na__DlMain__State.activeValeId,
                activeDemoId    : Na__DlMain__State.activeDemoId,
                isClientLink    : Na__DlMain__State.isClientLink,
                canAuthor       : Na__DlMain__State.canAuthor,
                canConfigure    : Na__DlMain__State.canConfigure,
                activeRightTab  : Na__DlMain__State.activeRightTab,
                leftFolded      : Na__DlUi__IsColumnFolded('left'),
                rightFolded     : Na__DlUi__IsColumnFolded('right'),
                openAccordions  : {
                    left            : Na__DlUi__GetOpenSection('left'),
                    right_actions   : Na__DlUi__GetOpenSection('right_actions'),
                    right_configure : Na__DlUi__GetOpenSection('right_configure')
                },
                kinematics      : Na__DlKinematics__GetSnapshot(),
                configurator    : Na__DlConfigurator__GetSnapshot(),
                viewCarousel    : Na__DlCarousel__GetSnapshot(),
                sectionEnabled  : Na__DlTools3d__State.sectionEnabled,
                meshCount       : Na__DlMain__State.sceneCtx ? Na__DlMain__State.sceneCtx.meshNodes.length : 0,
                outliner        : Na__DlOutliner__GetSnapshot()
            }),
            outliner            : (cmd, arg) => Na__DlOutliner__Command(cmd, arg),   // <-- Drive the Assembly Outliner as a person would (open, select, step, into, out, search, hide, menu, copyText...)
            openDetail : (id, demoId, openConfig) => Na__DlMain__OpenDetail3d(id, true, {
                demoId           : demoId || '',
                openConfigurator : Boolean(openConfig)
            }),
            openDemosManager    : () => Na__DlMain__ShowGallery(true, 'demos'),
            setRightTab         : (tabId) => Na__DlMain__SetRightTab(tabId, true),
            setColumnFolded     : (side, folded) => Na__DlUi__SetColumnFolded(side, folded),
            setColumnWidth      : (side, px) => Na__DlUi__SetColumnWidth(side, px),
            toggleColumn        : (side) => Na__DlUi__ToggleColumn(side),
            openAccordion       : (groupKey, sectionId) => {
                const scopeMap = {
                    left            : 'naDlLeftScroll',
                    right_actions   : 'naDlActionsScroll',
                    right_configure : 'naDlConfiguratorDrawer'
                };
                const scopeEl = document.getElementById(scopeMap[groupKey] || '');
                if (sectionId && groupKey === 'right_actions') Na__DlMain__SetRightTab('actions', false);
                if (sectionId && groupKey === 'right_configure') Na__DlMain__SetRightTab('configure', false);
                Na__DlUi__SetOpenSection(groupKey, sectionId || null, scopeEl);
                return Na__DlUi__GetOpenSection(groupKey);
            },
            getConfigurator     : () => Na__DlConfigurator__GetSnapshot(),
            saveDemo            : (opts) => Na__DlConfigurator__SaveFromBridge(opts),
            getViewCarousel     : () => Na__DlCarousel__GetSnapshot(),
            selectScene         : (sceneId, animate) => {
                const snap   = Na__DlCarousel__GetSnapshot();
                const ctx    = Na__DlMain__State.sceneCtx;
                const scenes = (ctx && ctx.assemblyDoc && ctx.assemblyDoc.DetailAssembly__Record__Scenes) || [];
                const target = scenes.find((s) => s.Scene__Id === sceneId);
                if (target) {
                    Na__DlCarousel__SetActiveSceneId(sceneId, true);
                    Na__DlMain__ApplySavedSceneFull(target, { animate : animate !== false, fromCarousel : true });
                    return sceneId;
                }
                return snap.activeSceneId;
            },
            stepScene           : (offset) => Na__DlCarousel__Step(Number(offset) || 1),
            bakeSceneThumbnails : (widthPx) => Na__DlMain__BakeCurrentAssemblySceneThumbnails(widthPx),
            configure           : (patchObj) => Na__DlConfigurator__ApplyPatch(patchObj, true),
            toggleHardware      : (patchObj) => Na__DlMain__PatchHardwareParams(patchObj),
            toggleFastenerLatch : (mechId) => Na__DlKinematics__ToggleFastenerLatch(mechId),
            triggerNightVent    : () => Na__DlKinematics__TriggerNightVent(),
            stepPegHole         : (idx, mechId) => Na__DlKinematics__StepPegHole(idx, mechId),
            choreographCasement : (jid, deg, dur) => Na__DlKinematics__ChoreographCasementTo(jid, deg, dur),
            setJointValue       : (jid, deg) => Na__DlKinematics__SetJointValue(jid, deg),
            setExplode          : (f) => Na__DlKinematics__SetExplodeFactor(f),
            setSection          : (enabled, axis, fraction, flipped) => {
                Na__DlTools3d__State.sectionEnabled = Boolean(enabled);
                if (axis) Na__DlTools3d__State.sectionAxis = axis;
                if (Number.isFinite(fraction)) Na__DlTools3d__State.sectionFraction = fraction;
                if (typeof flipped === 'boolean') Na__DlTools3d__State.sectionFlipped = flipped;
                Na__DlTools3d__UpdateSection();
                Na__DlMain__RenderLeftPanel();
            },
            bakeSection2d         : (opts) => Na__DlSectionBake__Slice(Na__DlMain__State.sceneCtx, opts),
            partBounds            : (filterText) => Na__DlSectionBake__PartBounds(Na__DlMain__State.sceneCtx, filterText),
            zoomExtents           : () => Na__DlEngine__ZoomExtents(),
            frameForCardThumbnail : (opts) => Na__DlEngine__FrameForCardThumbnail(opts),
            applyCameraScene      : (sc) => Na__DlEngine__ApplyCameraScene(sc),
            selectNode            : (uidOrRef, focusMode) => {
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
                Na__DlMain__RenderLeftPanel();
                return entry ? { uid : entry.uid, label : entry.label, refValeId : entry.refValeId, focusMode : Na__DlMain__State.focusMode } : null;
            },
            openShareModal : (id) => {
                if (id && id !== Na__DlMain__State.activeValeId) {
                    Na__DlShares__OpenModal(id, '');
                    return id;
                }
                Na__DlMain__OpenViewerShareModal();
                return Na__DlMain__State.activeValeId;
            },
            bakeThumbnail : (id, widthPx) => {
                const rawR = (Na__DlMain__State.sceneCtx && Na__DlMain__State.sceneCtx.rawBundle && Na__DlMain__State.sceneCtx.rawBundle.record) || {};
                if (Na__DlMain__State.activeDemoId || (Na__DlParametric__HasConfigurator(rawR) && !Na__DlParametric__IsBaselineParams(rawR, Na__DlMain__GetActiveParams()))) {
                    throw new Error('Catalogue standard thumbnail protection: reset Configurator to standard defaults (and close any Client Demo) before baking a standard thumbnail.');
                }
                return Na__DlAuthor__SaveCurrentThumbnail(id || Na__DlMain__State.activeValeId, null, widthPx);
            }
        };

        if (detailParam) {
            if (!Na__DlMain__State.isClientLink) {
                await Na__DlMain__RefreshLibraryIndex();
            }
            await Na__DlMain__OpenDetail3d(detailParam, false, {
                demoId           : demoParam,
                openConfigurator : configureParam
            });
        } else {
            await Na__DlRoute__Start({                                          // <-- The tab in the address: /components, /client-demo/<demo or search>...
                viewParam   : viewParam,
                showGallery : (tabKey) => Na__DlMain__ShowGallery(false, tabKey),
                getDemo     : (demoId) => Na__DlApi__RequestJson('demos/' + encodeURIComponent(demoId)),
                openDemo    : async (baseId, demoId) => {
                    await Na__DlMain__RefreshLibraryIndex();
                    await Na__DlMain__OpenDetail3d(baseId, false, { demoId : demoId });
                }
            });
        }
    }

    Na__DlMain__Start().catch((error) => {
        console.error('[ValeVision Detail Library] Boot failed:', error);
        Na__DlApi__ShowToast('Failed to start Detail Library: ' + error.message, true);
    });

// endregion -------------------------------------------------------------------
