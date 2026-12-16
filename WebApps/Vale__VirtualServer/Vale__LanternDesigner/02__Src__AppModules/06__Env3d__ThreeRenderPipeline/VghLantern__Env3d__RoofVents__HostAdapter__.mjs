/* =============================================================================
   VGHLANTERN - 3D ENVIRONMENT | ROOF VENTS - DETAIL LIBRARY HOST ADAPTER
   =============================================================================

   FILE       : VghLantern__Env3d__RoofVents__HostAdapter__.mjs
   NAMESPACE  : VghLantern
   MODULE     : Env3d - RoofVents HostAdapter
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Be the Lantern's host for the Detail Library's shared runtime:
                hand it Lantern materials for every DataLib key and finish slot
                (R11), stamp the element views on what it builds, and link its
                hover chip styles
   CREATED    : 08-Dec-2026

   DESCRIPTION:
   - The roof vent is a Detail Library part, built in the Lantern by the
     Detail Library's own runtime (80__System__SsotSharedRuntime, loaded from
     /detail-library/ at runtime, never copied: Lantern lesson L224). The
     runtime builds three.js objects but never makes a material of its own
     choosing: it asks its host, CreateMaterial(matKey, slotInfo), for each
     DataLib material key it meets. This module is that host.
   - Everything this module decides is read from its own config file,
     Na__Env3d__RoofVents__Config.json, beside it. The SketchUp export reads the
     same finish map from there, so the 3D View and the SketchUp file can never
     paint a vent differently.

   ---------------------------------------------------------------------------

   THE FINISH SLOTS (R11, D15)

   Adam: vent aluminium follows the lantern's outside colour, vent timber its
   inside colour, brass and stainless fixed. The Detail Library's vent builder
   paints its cappings with ExternalFinishMat, its joinery with
   InternalFinishMat and its ironmongery with HardwareFinishMat. Those are
   DataLib keys, and the Lantern's own finishes are not DataLib keys at all
   (its MAT620 is Anthracite Grey; the DataLib's MAT620 is standing seam zinc),
   so a key can never be translated to a Lantern finish. The SLOT can.

   So a material is resolved in this order:
   1. The slot the runtime names in slotInfo (FinishSlot), through SlotAliases.
   2. Failing that, and only if InferSlotFromFinishMatKeys is on: the slot whose
      finish key in the vent's DetailParams equals this material key.
   3. A slotted material is the Lantern material of the slot's LanternRole, in
      the finish the placement solve names for it (vent.HostFinishes, through
      HostFinishField), else the first non-empty finish of its FinishFields
      read from the lantern.
   4. An unslotted key listed in MaterialMap takes the Lantern material named
      there (the sash glass is the Lantern glass, the lead the Lantern lead).
   5. Anything else is the DataLib material itself, built once and shared.

   WHY THE DATALIB MATERIALS ARE SHARED AND NEVER DISPOSED BY A REBUILD

   SceneManager disposes every material on a cleared group unless it carries
   userData.VghLantern__Shared. The Lantern's own library materials carry it;
   the DataLib materials made here carry it too and live in this module's
   cache until DisposeAll, so a rebuild never frees a material another vent
   (or another surface) is still drawing with.

   THE ELEMENT STAMPS

   The element views judge a mesh by VghLantern__ElementType and
   VghLantern__SpecMaterial. A runtime build carries neither, so every mesh
   would read as the group default. CreateMaterial records, per material, the
   stamp its slot or map entry gives; StampBuiltDetail then writes the stamp
   onto each mesh by its material, so the sash glass reads as Glazing and only
   the aluminium survives the Aluminium Structure view.

   NO RENDER LOOP HERE

   The host this module returns has RequestRender only. Who draws, and who
   steps the rigs, is the vent mesh builder's business: it owns the surfaces
   and the rigs.

   ============================================================================= */

import * as THREE from 'three';

import {
    VghLantern__Env3d__MaterialLibrary__Frame,
    VghLantern__Env3d__MaterialLibrary__Component,
    VghLantern__Env3d__MaterialLibrary__GlazeBarCap,
    VghLantern__Env3d__MaterialLibrary__GlazeBarTrim,
    VghLantern__Env3d__MaterialLibrary__Glazing,
    VghLantern__Env3d__MaterialLibrary__RoofVentGlazing,
    VghLantern__Env3d__MaterialLibrary__LeadFlashing,
    VghLantern__Env3d__MaterialLibrary__MillAluminium,
    VghLantern__Env3d__MaterialLibrary__SapeleHardwood
} from './VghLantern__Env3d__MaterialLibrary__.mjs';

// =============================================================================
// REGION | Roof Vents Host Adapter Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Config File Identity
    // ------------------------------------------------------------
    // Resolved against this module's own URL, so the file is found wherever the
    // app is mounted (/lantern-designer/ live, a test server's own prefix).
    const CONFIG_FILE_URL     =  new URL('./Na__Env3d__RoofVents__Config.json', import.meta.url);
    const CONFIG_ROOT_KEY     =  'VghLantern__Env3d__RoofVents__Config';
    const SECTION_PREFIX      =  'VghLantern__Env3d__RoofVents__Config__';
    const CONFIG_FILE_LABEL   =  'Na__Env3d__RoofVents__Config.json';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Slot and Role Vocabulary
    // ------------------------------------------------------------
    // The three finish slots the Detail Library vent builder paints with, by the
    // DetailParams field that carries each slot's key.
    const SLOT_PARAM_FIELDS  =  {
        External : 'ExternalFinishMat',
        Internal : 'InternalFinishMat',
        Hardware : 'HardwareFinishMat'
    };

    // The LanternRole value that means "the DataLib material itself".
    const ROLE_DATALIB  =  'DataLib';

    // LanternRole names the config may use, each to the library accessor that
    // makes it. Finish-driven roles take the finish name; fixed roles ignore it.
    const LANTERN_ROLE_BUILDERS  =  {
        Frame           : VghLantern__Env3d__MaterialLibrary__Frame,
        Component       : VghLantern__Env3d__MaterialLibrary__Component,
        GlazeBarCap     : VghLantern__Env3d__MaterialLibrary__GlazeBarCap,
        GlazeBarTrim    : VghLantern__Env3d__MaterialLibrary__GlazeBarTrim,
        Glazing         : VghLantern__Env3d__MaterialLibrary__Glazing,
        RoofVentGlazing : VghLantern__Env3d__MaterialLibrary__RoofVentGlazing,
        LeadFlashing    : VghLantern__Env3d__MaterialLibrary__LeadFlashing,
        MillAluminium   : VghLantern__Env3d__MaterialLibrary__MillAluminium,
        SapeleHardwood  : VghLantern__Env3d__MaterialLibrary__SapeleHardwood
    };

    // The userData keys the element views, the inspector and the builder read.
    const USERDATA_ELEMENT_TYPE   =  'VghLantern__ElementType';
    const USERDATA_SPEC_MATERIAL  =  'VghLantern__SpecMaterial';
    const USERDATA_PART_KEY       =  'VghLantern__PartKey';
    const USERDATA_PART_NAME      =  'VghLantern__PartName';
    const USERDATA_VENT_ID        =  'VghLantern__VentId';
    const USERDATA_VENT_SLOT      =  'VghLantern__VentFinishSlot';
    const USERDATA_EDGE_LINE      =  'VghLantern__RoofVentEdgeLine';
    const USERDATA_SHARED         =  'VghLantern__Shared';
    const PART_KEY_ROOF_VENT      =  'roofVent';
    const ELEMENT_TYPE_GLAZING    =  'Glazing';
    const ELEMENT_TYPE_STRUCTURAL =  'Structural';

    const DATALIB_ROOT_KEYS       =  ['Na__DataLib__CoreIndex__Materials', 'Na__AppConfig__MaterialsLibrary'];
    const MATERIAL_NAME_PREFIX    =  'VghLantern__Env3d__Material__RoofVent__';
    const LOG_PREFIX              =  '[VghLantern__Env3d__RoofVentsHost] ';
    // ------------------------------------------------------------


    // MODULE VARIABLES | Loaded Once Per Page
    // ------------------------------------------------------------
    let VghLantern__Env3d__RoofVentsHost__ConfigPromise   =  null;
    let VghLantern__Env3d__RoofVentsHost__ConfigRoot      =  null;
    let VghLantern__Env3d__RoofVentsHost__DataLibPromise  =  null;
    let VghLantern__Env3d__RoofVentsHost__DataLibLookup   =  null;      // <-- Map: DataLib key or SketchUpName -> entry
    let VghLantern__Env3d__RoofVentsHost__DataLibCache    =  {};        // <-- DataLib key -> shared THREE.Material
    let VghLantern__Env3d__RoofVentsHost__StylesHref      =  '';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config Access
// -----------------------------------------------------------------------------

    // FUNCTION | Load the Roof Vents Config File Once
    // ------------------------------------------------------------
    // Resolves to the root object, or to null when the file cannot be read, in
    // which case the vents are simply not drawn (one console error says why).
    export function VghLantern__Env3d__RoofVentsHost__LoadConfig() {
        if (VghLantern__Env3d__RoofVentsHost__ConfigPromise) return VghLantern__Env3d__RoofVentsHost__ConfigPromise;

        VghLantern__Env3d__RoofVentsHost__ConfigPromise  =  fetch(CONFIG_FILE_URL.href, { credentials : 'same-origin' })
            .then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            })
            .then(function (json) {
                VghLantern__Env3d__RoofVentsHost__ConfigRoot  =  (json && json[CONFIG_ROOT_KEY]) || null;
                if (!VghLantern__Env3d__RoofVentsHost__ConfigRoot) {
                    console.error(LOG_PREFIX + CONFIG_FILE_LABEL + ' has no ' + CONFIG_ROOT_KEY + ' root.');
                }
                return VghLantern__Env3d__RoofVentsHost__ConfigRoot;
            })
            .catch(function (error) {
                console.error(LOG_PREFIX + 'Could not read ' + CONFIG_FILE_LABEL + ': ' + (error && error.message));
                VghLantern__Env3d__RoofVentsHost__ConfigPromise  =  null;                       // <-- A later build may try again
                return null;
            });

        return VghLantern__Env3d__RoofVentsHost__ConfigPromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether the Config Has Loaded
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVentsHost__IsConfigLoaded() {
        return !!VghLantern__Env3d__RoofVentsHost__ConfigRoot;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read a Config Section
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVentsHost__Section(sectionName) {
        const root  =  VghLantern__Env3d__RoofVentsHost__ConfigRoot;
        return (root && root[SECTION_PREFIX + sectionName]) || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read a Required Value of a Given Kind
    // ------------------------------------------------------------
    // kind is 'number', 'string', 'boolean', 'array' or 'object'. No fallback
    // literal at the call site: a missing key is a config fault, logged with the
    // file and the key, and answered with the empty value of its kind so the vent
    // is visibly wrong rather than plausibly wrong.
    export function VghLantern__Env3d__RoofVentsHost__Require(sectionName, fieldName, kind) {
        const section  =  VghLantern__Env3d__RoofVentsHost__Section(sectionName);
        const value    =  section ? section[fieldName] : undefined;

        if (kind === 'array'   && Array.isArray(value))                                    return value;
        if (kind === 'object'  && value && typeof value === 'object' && !Array.isArray(value)) return value;
        if (kind === 'number'  && typeof value === 'number' && !isNaN(value))              return value;
        if (kind === 'boolean' && typeof value === 'boolean')                              return value;
        if (kind === 'string'  && typeof value === 'string')                               return value;

        console.error(LOG_PREFIX + 'Missing or wrong kind (' + kind + ') config key "' + fieldName + '" in ' +
            CONFIG_FILE_LABEL + ' -> ' + SECTION_PREFIX + sectionName + '. Add it to the JSON; never a fallback in JS.');

        if (kind === 'array')   return [];
        if (kind === 'object')  return {};
        if (kind === 'number')  return 0;
        if (kind === 'boolean') return false;
        return '';
    }
    // ------------------------------------------------------------


    // FUNCTION | The Absolute URL of One Runtime File
    // ------------------------------------------------------------
    // fileField names the Runtime config field holding the file name.
    export function VghLantern__Env3d__RoofVentsHost__RuntimeFileUrl(fileField) {
        return VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'DetailLibraryBaseUrl', 'string') +
               VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'RuntimeFolder', 'string') +
               VghLantern__Env3d__RoofVentsHost__Require('Runtime', fileField, 'string');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Preparation (DataLib Lookup and Hover Chip Styles)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Index a DataLib Materials File by Key and SketchUp Name
    // ------------------------------------------------------------
    // Faces name their material by SketchUpName (MAT101__Glass__ClearDefault),
    // while the file keys the same entry by its series key (MAT101__GenericGlass);
    // both are indexed so either finds it.
    function VghLantern__Env3d__RoofVentsHost__IndexDataLib(rawLibrary) {
        const lookup  =  new Map();
        if (!rawLibrary) return lookup;

        let library  =  null;
        for (let r = 0; r < DATALIB_ROOT_KEYS.length && !library; r++) {
            library  =  rawLibrary[DATALIB_ROOT_KEYS[r]] || null;
        }
        if (!library) return lookup;

        const seriesKeys  =  Object.keys(library);
        for (let s = 0; s < seriesKeys.length; s++) {
            const series  =  library[seriesKeys[s]];
            if (!series || typeof series !== 'object') continue;

            const entryKeys  =  Object.keys(series);
            for (let e = 0; e < entryKeys.length; e++) {
                const entry  =  series[entryKeys[e]];
                if (!entry || typeof entry !== 'object') continue;
                lookup.set(entryKeys[e], entry);
                if (entry.SketchUpName) lookup.set(entry.SketchUpName, entry);
            }
        }
        return lookup;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fetch JSON or Resolve to Null
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentsHost__FetchJsonOrNull(url, credentials) {
        if (!url) return Promise.resolve(null);
        return fetch(url, { credentials : credentials })
            .then(function (response) { return response.ok ? response.json() : null; })
            .catch(function () { return null; });
    }
    // ------------------------------------------------------------


    // FUNCTION | Load the DataLib Materials Lookup Once
    // ------------------------------------------------------------
    // The Detail Library API first (this PC's DataLib, same origin), then the
    // published DataLib. Never throws: with neither, every DataLib material falls
    // to the documented unknown surface and the vent still builds.
    export function VghLantern__Env3d__RoofVentsHost__LoadDataLib() {
        if (VghLantern__Env3d__RoofVentsHost__DataLibPromise) return VghLantern__Env3d__RoofVentsHost__DataLibPromise;

        const apiUrl       =  VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'DetailLibraryBaseUrl', 'string') +
                              VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'DataLibMaterialsPath', 'string');
        const fallbackUrl  =  VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'DataLibFallbackUrl', 'string');

        VghLantern__Env3d__RoofVentsHost__DataLibPromise  =  VghLantern__Env3d__RoofVentsHost__FetchJsonOrNull(apiUrl, 'same-origin')
            .then(function (local) {
                return local || VghLantern__Env3d__RoofVentsHost__FetchJsonOrNull(fallbackUrl, 'omit');
            })
            .then(function (raw) {
                VghLantern__Env3d__RoofVentsHost__DataLibLookup  =  VghLantern__Env3d__RoofVentsHost__IndexDataLib(raw);
                if (VghLantern__Env3d__RoofVentsHost__DataLibLookup.size === 0) {
                    console.warn(LOG_PREFIX + 'No DataLib materials could be read; fixed vent parts take the unknown surface.');
                }
                return VghLantern__Env3d__RoofVentsHost__DataLibLookup;
            });

        return VghLantern__Env3d__RoofVentsHost__DataLibPromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Link the Runtime's Hover Chip Styles Once
    // ------------------------------------------------------------
    // The chip is the Detail Library's own (R12), so its styles come from the
    // Detail Library too: one link element, added once per page. The runtime's
    // own Na__DlSsot__EnsureStyles is used when it has one; this is the fallback,
    // and it adds nothing when the runtime's link is already in the page.
    export function VghLantern__Env3d__RoofVentsHost__EnsureStyles() {
        if (typeof document === 'undefined') return;
        if (document.querySelector('link[data-na-dl-ssot-styles]')) return;

        const href  =  VghLantern__Env3d__RoofVentsHost__RuntimeFileUrl('StylesFile');
        if (!href || VghLantern__Env3d__RoofVentsHost__StylesHref === href) return;

        const link  =  document.createElement('link');
        link.rel    =  'stylesheet';
        link.href   =  href;
        link.setAttribute('data-vghlantern-roofvents', 'runtime-styles');
        document.head.appendChild(link);
        VghLantern__Env3d__RoofVentsHost__StylesHref  =  href;
    }
    // ------------------------------------------------------------


    // FUNCTION | Everything a Build Needs Before It Starts
    // ------------------------------------------------------------
    // Resolves to true when the config is loaded and the vents are enabled.
    export async function VghLantern__Env3d__RoofVentsHost__Prepare() {
        const root  =  await VghLantern__Env3d__RoofVentsHost__LoadConfig();
        if (!root) return false;
        if (!VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'Enabled', 'boolean')) return false;

        await VghLantern__Env3d__RoofVentsHost__LoadDataLib();
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | DataLib Materials
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Colour a DataLib Entry Renders In
    // ------------------------------------------------------------
    // RenderAlbedoHex is the render-tuned albedo where the DataLib gives one;
    // BaseColor is the SketchUp swatch. setStyle reads both forms ('#rrggbb' and
    // 'rgb(r, g, b)') as sRGB and converts to the working space.
    function VghLantern__Env3d__RoofVentsHost__EntryColour(entry, unknownHex) {
        const colour  =  new THREE.Color();
        const source  =  (entry && (entry.RenderAlbedoHex || entry.BaseColor)) || unknownHex;
        colour.setStyle(source);
        return colour;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One DataLib Material
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentsHost__BuildDataLibMaterial(matKey) {
        const lookup      =  VghLantern__Env3d__RoofVentsHost__DataLibLookup;
        const entry       =  lookup ? (lookup.get(matKey) || null) : null;
        const roughness   =  VghLantern__Env3d__RoofVentsHost__Require('DataLibSurface', 'Roughness', 'number');
        const metalness   =  VghLantern__Env3d__RoofVentsHost__Require('DataLibSurface', 'Metalness', 'number');
        const unknownHex  =  VghLantern__Env3d__RoofVentsHost__Require('DataLibSurface', 'UnknownMaterialHex', 'string');
        const forceDouble =  VghLantern__Env3d__RoofVentsHost__Require('DataLibSurface', 'ForceDoubleSided', 'boolean');

        if (!entry) console.warn(LOG_PREFIX + 'DataLib has no material "' + matKey + '"; drawn in the unknown surface.');

        const surface  =  {
            color     : VghLantern__Env3d__RoofVentsHost__EntryColour(entry, unknownHex),
            roughness : (entry && typeof entry.PbrRoughness === 'number') ? entry.PbrRoughness : roughness,
            metalness : (entry && typeof entry.PbrMetallic  === 'number') ? entry.PbrMetallic  : metalness,
            side      : (forceDouble || (entry && entry.IsDoubleSided === true)) ? THREE.DoubleSide : THREE.FrontSide
        };

        // A clear coat needs the physical model; every other entry stays on the
        // cheaper standard one, as the Lantern's own library does.
        const hasClearCoat  =  !!(entry && typeof entry.PbrClearCoat === 'number' && entry.PbrClearCoat > 0);
        if (hasClearCoat) {
            surface.clearcoat  =  entry.PbrClearCoat;
            if (typeof entry.PbrClearCoatRoughness === 'number') surface.clearcoatRoughness  =  entry.PbrClearCoatRoughness;
        }
        if (entry && entry.Transparent === true) {
            surface.transparent  =  true;
            if (typeof entry.Opacity === 'number') surface.opacity  =  entry.Opacity;
            if (entry.DepthWrite === false)        surface.depthWrite  =  false;
        }

        const material  =  hasClearCoat ? new THREE.MeshPhysicalMaterial(surface) : new THREE.MeshStandardMaterial(surface);
        if (entry && typeof entry.EnvMapIntensity === 'number') material.envMapIntensity  =  entry.EnvMapIntensity;

        material.name                          =  MATERIAL_NAME_PREFIX + matKey;
        material.userData[USERDATA_SHARED]     =  true;                     // <-- SceneManager must not dispose this on clear
        return material;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Shared DataLib Material for a Key
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVentsHost__DataLibMaterial(matKey) {
        const key  =  String(matKey || '');
        if (VghLantern__Env3d__RoofVentsHost__DataLibCache[key]) return VghLantern__Env3d__RoofVentsHost__DataLibCache[key];

        const material  =  VghLantern__Env3d__RoofVentsHost__BuildDataLibMaterial(key);
        VghLantern__Env3d__RoofVentsHost__DataLibCache[key]  =  material;
        return material;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Finish Slot Resolution (R11)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read One Field From a Lantern Block
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentsHost__LanternField(lantern, blockKey, fieldKey) {
        const block  =  lantern ? lantern[blockKey] : null;
        const value  =  block ? block[fieldKey] : null;
        return (value === null || value === undefined) ? '' : String(value);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Finish Name a Slot Takes
    // ------------------------------------------------------------
    // One home for which lantern fields are the outside and inside colour: the
    // placement solve's vent.HostFinishes (its HostFinishField). The slot's
    // FinishFields are read only for a vent without HostFinishes.
    // An empty result is passed to the library as it is: the library answers an
    // unknown finish with its documented neutral surface, so a lantern that never
    // had a finish reads as wrong rather than as a plausible colour.
    export function VghLantern__Env3d__RoofVentsHost__SlotFinish(lantern, slotEntry, hostFinishes) {
        const hostField  =  slotEntry ? (slotEntry.HostFinishField || '') : '';
        if (hostField && hostFinishes && hostFinishes[hostField]) return String(hostFinishes[hostField]);

        const fields  =  (slotEntry && Array.isArray(slotEntry.FinishFields)) ? slotEntry.FinishFields : [];
        for (let i = 0; i < fields.length; i++) {
            const value  =  VghLantern__Env3d__RoofVentsHost__LanternField(lantern, fields[i].Block, fields[i].Field);
            if (value) return value;
        }
        return '';
    }
    // ------------------------------------------------------------


    // FUNCTION | The Finish Slot a Material Belongs To
    // ------------------------------------------------------------
    // Returns 'External', 'Internal', 'Hardware' or '' (no slot). See THE FINISH
    // SLOTS in the header for the order.
    export function VghLantern__Env3d__RoofVentsHost__ResolveSlot(matKey, slotInfo, detailParams) {
        const aliases   =  VghLantern__Env3d__RoofVentsHost__Require('Finishes', 'SlotAliases', 'object');
        const declared  =  slotInfo ? (slotInfo.FinishSlot || slotInfo.Slot || '') : '';
        if (declared && aliases[declared]) return aliases[declared];

        if (!detailParams) return '';
        if (!VghLantern__Env3d__RoofVentsHost__Require('Finishes', 'InferSlotFromFinishMatKeys', 'boolean')) return '';

        const slotKeys  =  Object.keys(SLOT_PARAM_FIELDS);
        for (let i = 0; i < slotKeys.length; i++) {
            const paramKey  =  detailParams[SLOT_PARAM_FIELDS[slotKeys[i]]];
            if (paramKey && paramKey === matKey) return slotKeys[i];
        }
        return '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make the Material a Role Names
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentsHost__RoleMaterial(roleKey, finishName, matKey) {
        if (roleKey === ROLE_DATALIB) return VghLantern__Env3d__RoofVentsHost__DataLibMaterial(matKey);

        const builder  =  LANTERN_ROLE_BUILDERS[roleKey];
        if (builder) return builder(finishName);

        console.error(LOG_PREFIX + 'Unknown LanternRole "' + roleKey + '" in ' + CONFIG_FILE_LABEL +
            '; ' + matKey + ' falls back to its DataLib material.');
        return VghLantern__Env3d__RoofVentsHost__DataLibMaterial(matKey);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Host Object
// -----------------------------------------------------------------------------

    // FUNCTION | Create the Host for One Runtime Build
    // ------------------------------------------------------------
    // lantern       : the design being drawn (finishes are read from it).
    // detailParams  : the vent's DetailParams from the placement solve (only its
    //                 three finish keys are read, for slot inference).
    // requestRender : the builder's callback for host.RequestRender (draw a
    //                 frame and step the rigs); may be null for a drawing build.
    // hostFinishes  : the vent's HostFinishes from the solve (OutsideFinishName,
    //                 InsideFinishName); may be null.
    //
    // The returned object is what the runtime receives as host. Its Stamps map
    // (material uuid -> stamp) is read back by StampBuiltDetail.
    export function VghLantern__Env3d__RoofVentsHost__Create(lantern, detailParams, requestRender, hostFinishes) {
        const slotMap      =  VghLantern__Env3d__RoofVentsHost__Require('Finishes', 'SlotMap', 'object');
        const materialMap  =  VghLantern__Env3d__RoofVentsHost__Require('Finishes', 'MaterialMap', 'object');
        const dlDefault    =  VghLantern__Env3d__RoofVentsHost__Require('Finishes', 'DataLibDefault', 'object');
        const stamps       =  new Map();

        function VghLantern__Env3d__RoofVentsHost__CreateMaterial(matKey, slotInfo) {
            const key   =  String(matKey || '');
            const slot  =  VghLantern__Env3d__RoofVentsHost__ResolveSlot(key, slotInfo, detailParams);

            let material  =  null;
            let stamp     =  null;

            if (slot && slotMap[slot]) {
                const slotEntry  =  slotMap[slot];
                const finish     =  VghLantern__Env3d__RoofVentsHost__SlotFinish(lantern, slotEntry, hostFinishes);
                material  =  VghLantern__Env3d__RoofVentsHost__RoleMaterial(slotEntry.LanternRole, finish, key);
                stamp     =  { ElementType : slotEntry.ElementType, SpecMaterial : slotEntry.SpecMaterial, Slot : slot, MatKey : key };

            } else if (materialMap[key]) {
                const mapEntry  =  materialMap[key];
                // TEMPORARY STOP-GAP FOR FUTURE AGENTS (09-Dec-2026):
                // Env3dRole routes 3D rendering of vent sash DGU glass (44_1001,
                // two 4 mm panes = 4 glass surfaces per ray) to RoofVentGlazing
                // while leaving LanternRole ("Glazing") untouched for SketchUp
                // export. Remove Env3dRole once main lantern glass uses DGUs.
                const role3d    =  mapEntry.Env3dRole || mapEntry.LanternRole;
                material  =  VghLantern__Env3d__RoofVentsHost__RoleMaterial(role3d, '', key);
                stamp     =  { ElementType : mapEntry.ElementType, SpecMaterial : mapEntry.SpecMaterial, Slot : '', MatKey : key };

            } else {
                material  =  VghLantern__Env3d__RoofVentsHost__DataLibMaterial(key);
                stamp     =  { ElementType : dlDefault.ElementType, SpecMaterial : dlDefault.SpecMaterial, Slot : '', MatKey : key };
            }

            // Keyed by uuid rather than written onto the material, because the
            // Lantern library materials are shared with the whole lantern and must
            // not carry a vent's meaning.
            if (!stamps.has(material.uuid)) stamps.set(material.uuid, stamp);
            return material;
        }

        function VghLantern__Env3d__RoofVentsHost__RequestRender() {
            if (typeof requestRender === 'function') requestRender();
        }

        return {
            CreateMaterial : VghLantern__Env3d__RoofVentsHost__CreateMaterial,
            RequestRender  : VghLantern__Env3d__RoofVentsHost__RequestRender,
            Stamps         : stamps
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Stamping a Built Detail
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Whether an Object Is One of the Detail Library's Lines
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentsHost__IsLine(node) {
        return !!(node.isLine || node.isLineSegments || node.isLine2 || node.isLineSegments2);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Stamp a Mesh Should Carry
    // ------------------------------------------------------------
    // A mesh with face groups has several materials. A Structural material wins
    // (a sash frame with a glass face group still reads as the sash); failing
    // that, glass wins, so a glazed unit with its edge seal in the same mesh
    // (the vent's CFG-RV-SASH-DGU: glass plus the black EPDM gasket) reads as
    // Glazing and goes with No Glazing; failing that, the first material.
    // Before RELEASE 1 the seal won and the vent glass stayed in No Glazing
    // (headless Run10, 08-Dec-2026).
    function VghLantern__Env3d__RoofVentsHost__MeshStamp(mesh, stamps) {
        const materials  =  Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        let glassStamp   =  null;
        let firstStamp   =  null;

        for (let i = 0; i < materials.length; i++) {
            const stamp  =  materials[i] ? stamps.get(materials[i].uuid) : null;
            if (!stamp) continue;
            if (stamp.ElementType === ELEMENT_TYPE_STRUCTURAL) return stamp;
            if (stamp.ElementType === ELEMENT_TYPE_GLAZING) { if (!glassStamp) glassStamp  =  stamp; continue; }
            if (!firstStamp) firstStamp  =  stamp;
        }
        return glassStamp || firstStamp;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether a Mesh Sits Inside a Non-Framework Group
    // ------------------------------------------------------------
    // Walks ancestors up to the built detail root, matching each group's node
    // uid (SceneBuild sets grp.name = rn.Uid). Used to keep opening sash leaf
    // hardware (such as mill-aluminium actuator brackets 44_1002 / 44_1003 in
    // GRP-03-VENTSASHLEAF) out of Structure Only and Aluminium Structure views
    // while leaving stationary kerb mill aluminium (44_2006) visible.
    function VghLantern__Env3d__RoofVentsHost__IsUnderGroup(node, root, groupUids) {
        if (!Array.isArray(groupUids) || groupUids.length === 0) return false;
        let current  =  node ? node.parent : null;
        while (current) {
            if (current.name && groupUids.indexOf(current.name) >= 0) return true;
            if (current === root) break;
            current  =  current.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Stamp Element Views and Identity Onto a Built Detail
    // ------------------------------------------------------------
    // root      : the runtime's built.Root
    // host      : the host this module created for that build
    // ventId    : the solve's vent id ('VNT-F1'), or '' for a drawing build
    // Also hides the Detail Library's edge lines when the config says so.
    export function VghLantern__Env3d__RoofVentsHost__StampBuiltDetail(root, host, ventId) {
        if (!root) return;

        const showLines         =  VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'ShowDetailLibraryEdgeLines', 'boolean');
        const nonFrameworkUids  =  VghLantern__Env3d__RoofVentsHost__Require('Finishes', 'NonFrameworkGroupUids', 'array');
        const nonFrameworkType  =  VghLantern__Env3d__RoofVentsHost__Require('Finishes', 'NonFrameworkElementType', 'string');
        const stamps            =  host ? host.Stamps : new Map();

        root.traverse(function (node) {
            if (VghLantern__Env3d__RoofVentsHost__IsLine(node)) {
                node.userData[USERDATA_EDGE_LINE]  =  true;
                node.visible  =  showLines;
                return;
            }
            if (!node.isMesh) return;

            const stamp  =  VghLantern__Env3d__RoofVentsHost__MeshStamp(node, stamps);
            if (stamp) {
                let elementType  =  stamp.ElementType;
                if (elementType === ELEMENT_TYPE_STRUCTURAL && nonFrameworkType &&
                    VghLantern__Env3d__RoofVentsHost__IsUnderGroup(node, root, nonFrameworkUids)) {
                    elementType  =  nonFrameworkType;
                }
                node.userData[USERDATA_ELEMENT_TYPE]   =  elementType;
                node.userData[USERDATA_SPEC_MATERIAL]  =  stamp.SpecMaterial;
                node.userData[USERDATA_VENT_SLOT]      =  stamp.Slot;
                if (elementType === ELEMENT_TYPE_GLAZING) node.renderOrder  =  1;   // <-- Match main lantern glazing draw order
            }
            node.userData[USERDATA_PART_KEY]  =  PART_KEY_ROOF_VENT;
            node.userData[USERDATA_VENT_ID]   =  ventId || '';
            if (!node.userData[USERDATA_PART_NAME]) node.userData[USERDATA_PART_NAME]  =  node.name || '';
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Teardown
// -----------------------------------------------------------------------------

    // FUNCTION | Dispose Every DataLib Material Made Here
    // ------------------------------------------------------------
    // Full teardown only (the pipeline's own dispose). A rebuild never calls it.
    export function VghLantern__Env3d__RoofVentsHost__DisposeAll() {
        const keys  =  Object.keys(VghLantern__Env3d__RoofVentsHost__DataLibCache);
        for (let i = 0; i < keys.length; i++) {
            const material  =  VghLantern__Env3d__RoofVentsHost__DataLibCache[keys[i]];
            if (material && typeof material.dispose === 'function') material.dispose();
        }
        VghLantern__Env3d__RoofVentsHost__DataLibCache  =  {};
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
