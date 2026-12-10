// =============================================================================
// VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: INDEX
// =============================================================================
//
// FILE       : Na__DetailLibrary__SsotRuntime__Index__.js
// NAMESPACE  : Na__DlSsot
// MODULE     : SsotSharedRuntime - One Import for a Host App
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Re-exports the whole runtime, so a host (the Lantern Designer)
//              loads it with one dynamic import:
//              await import('/detail-library/02__Src__AppModules/80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__Index__.js')
//              A Node host that must not load three imports the Resolve and
//              Loader modules directly instead.
// CREATED    : 08-Dec-2026
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.16 (the SSOT shared runtime)
// - Created.
// 09-Dec-2026 - Detail Library v0.7.18 (the opening presets, D33)
// - Re-exports the roof vent opening presets (VentPresets).
// 09-Dec-2026 - (D42, one mechanism march for every output)
// - Re-exports Na__DlSsot__PoseVentSuMm (VentMechanism). A Node host imports
//   the VentMechanism module directly: it is three-free.
//
// =============================================================================

export {
    Na__DlSsot__FetchManifest,
    Na__DlSsot__FetchBundle,
    Na__DlSsot__ClearLoaderCache,
    Na__DlSsot__ExcludeToList,
    Na__DlSsot__ReadVersionStamp
} from './Na__DetailLibrary__SsotRuntime__Loader__.js';

export {
    Na__DlSsot__ResolveDetailSuMm,
    Na__DlSsot__ComposeNodeMatrixSu,
    Na__DlSsot__RotationRowsSu,
    Na__DlSsot__Mat4Identity,
    Na__DlSsot__Mat4Multiply,
    Na__DlSsot__Mat4TransformPoint,
    Na__DlSsot__BaseValeId,
    Na__DlSsot__AuthoredEdgesSuMm
} from './Na__DetailLibrary__SsotRuntime__Resolve__.js';

export {
    Na__DlSsot__BuildDetailObject3d,
    Na__DlSsot__CloneDetailObject3d,
    Na__DlSsot__SetLineResolution,
    Na__DlSsot__DisposeDetailObject3d,
    Na__DlSsot__ApplySuMatrixToObject3d,
    Na__DlSsot__SuMatrixToThree
} from './Na__DetailLibrary__SsotRuntime__SceneBuild__.js';

export {
    Na__DlSsot__ANIM_SPEED_SCALE,
    Na__DlSsot__ScaleAnimMs,
    Na__DlSsot__CreateKinematicsRig
} from './Na__DetailLibrary__SsotRuntime__KinematicsRig__.js';

export {
    Na__DlSsot__ROOF_VENT_PRESET_TOLERANCE_DEG,
    Na__DlSsot__ROOF_VENT_PRESET_ANIM_MS,
    Na__DlSsot__RoofVentOpeningPresets,
    Na__DlSsot__RoofVentPresetIsOn
} from './Na__DetailLibrary__SsotRuntime__VentPresets__.js';

export {
    Na__DlSsot__PoseVentSuMm
} from './Na__DetailLibrary__SsotRuntime__VentMechanism__.js';

export {
    Na__DlSsot__EnsureStyles,
    Na__DlSsot__CreateHoverPrompt
} from './Na__DetailLibrary__SsotRuntime__HoverPrompt__.js';
