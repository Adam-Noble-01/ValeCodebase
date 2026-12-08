/* =============================================================================
   VGHLANTERN - CROSS SECTION VIEW | CAP FACTORY
   =============================================================================

   FILE       : VghLantern__CrossSection__CapFactory__.mjs
   NAMESPACE  : VghLantern
   MODULE     : CrossSection - CapFactory
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Turn computed cap arrays into drawable fill and profile objects
   CREATED    : 05-Aug-2026

   DESCRIPTION:
   - The only place this system creates a material. CapGeometry returns numbers,
     SystemLogic decides when, and this module owns everything drawable in between.
   - Materials are cached and shared across rebuilds exactly as MaterialLibrary and
     the setting-out LineFactory do, so a recompute allocates geometry only, and
     are flagged shared so a scene group clear disposes the geometry and leaves
     them alone.

   ---------------------------------------------------------------------------

   WHY THE FILL IS UNLIT

   The cut face is a drawing convention, not a surface. Lighting it would give the
   two halves of one continuous cut different tones depending on which way the
   plane faces, which reads as two different materials rather than one cut. It is
   therefore MeshBasicMaterial with tone mapping off, so the configured hex is the
   hex that lands on screen.

   Double sided deliberately: a reviewer who orbits past the plane sees the same
   face from behind rather than watching the model's insides pop through it.

   ---------------------------------------------------------------------------

   WHY THIS TOUCHES THE FAT LINE ADDON RATHER THAN REUSING SetOut__LineFactory

   That factory is keyed to the setting-out style table - a caller hands it a
   Class__Family key and it looks the appearance up. A section profile has no such
   key; its appearance comes from this system's own config. Every caveat that
   factory documents about the addon applies here too and is honoured the same way.

   ---------------------------------------------------------------------------

   WHY THE PROFILE LINE IS DRAWN NEARER THE CAMERA (v0.10.12)

   The fill and the line now sit 0.02 and 0.01 mm behind the cut, right on the
   members' own walls (1.2 and 0.4 mm before, which let those walls stand in
   front of them: cracks in the fill and a profile broken into dashes). At that
   depth the line would fight the fill and the walls for the same pixels, so the
   line material carries a polygon offset (Appearance LineDepthBiasUnits) that
   draws it a few depth steps nearer the camera, whatever the distance. The fat
   line is drawn as triangles, so the offset applies to it.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   08-Dec-2026 - v0.10.12 - The profile line's polygon offset (above).
   05-Aug-2026 - Initial port from ValeVision3D 41__System__CrossSectionView.

   ============================================================================= */

import * as THREE from 'three';

import { LineSegments2 }        from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial }         from 'three/addons/lines/LineMaterial.js';

import {
    VghLantern__CrossSection__ConfigAccess__RequireString,
    VghLantern__CrossSection__ConfigAccess__RequireNumber
} from './VghLantern__CrossSection__ConfigAccess__.mjs';

// =============================================================================
// REGION | Cross Section Cap Factory Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants and Cache
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Object Naming
    // ------------------------------------------------------------
    const OBJECT_NAME_FILL     =  'VghLantern__CrossSection__CapFill';
    const OBJECT_NAME_OUTLINE  =  'VghLantern__CrossSection__CapProfile';
    // ------------------------------------------------------------


    // MODULE VARIABLES | Material Cache Keyed by Appearance
    // ------------------------------------------------------------
    let VghLantern__CrossSection__CapFactory__FillCache     =  {};           // <-- 'colour' to MeshBasicMaterial
    let VghLantern__CrossSection__CapFactory__OutlineCache  =  {};           // <-- 'colour|width' to LineMaterial
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Material Construction
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get the Cached Cut Face Material
    // ------------------------------------------------------------
    function VghLantern__CrossSection__CapFactory__FillMaterial() {
        const colourHex  =  VghLantern__CrossSection__ConfigAccess__RequireString('Appearance', 'FillColour');
        if (VghLantern__CrossSection__CapFactory__FillCache[colourHex]) {
            return VghLantern__CrossSection__CapFactory__FillCache[colourHex];
        }

        const material  =  new THREE.MeshBasicMaterial({
            color       : new THREE.Color(colourHex),
            side        : THREE.DoubleSide,                                  // <-- Readable from either side of the plane
            toneMapped  : false,                                             // <-- A drawing convention, not a lit surface
            fog         : false
        });

        material.name  =  'VghLantern__CrossSection__Fill__' + colourHex;
        material.userData.VghLantern__Shared  =  true;                       // <-- SceneManager must not dispose this on a group clear

        VghLantern__CrossSection__CapFactory__FillCache[colourHex]  =  material;
        return material;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Get the Cached Profile Line Material
    // ------------------------------------------------------------
    // depthTest stays ON, unlike the setting-out linework. A section profile
    // belongs to the cut face it outlines, so it must disappear behind the model
    // when the reviewer orbits round to the kept side rather than floating through
    // the lantern the way a construction line is meant to.
    function VghLantern__CrossSection__CapFactory__OutlineMaterial() {
        const colourHex  =  VghLantern__CrossSection__ConfigAccess__RequireString('Appearance', 'LineColour');
        const widthPx    =  VghLantern__CrossSection__ConfigAccess__RequireNumber('Appearance', 'LineWidthPx');
        const biasUnits  =  VghLantern__CrossSection__ConfigAccess__RequireNumber('Appearance', 'LineDepthBiasUnits');
        const cacheKey   =  colourHex + '|' + widthPx + '|' + biasUnits;

        if (VghLantern__CrossSection__CapFactory__OutlineCache[cacheKey]) {
            return VghLantern__CrossSection__CapFactory__OutlineCache[cacheKey];
        }

        // Colour is constructed rather than assigned after the fact: the addon's
        // colour setter writes raw into the uniform and skips the colour management
        // conversion, so only the constructor path keeps the hex looking right.
        const material  =  new LineMaterial({
            color       : new THREE.Color(colourHex),
            linewidth   : widthPx,
            worldUnits  : false,                                             // <-- CSS pixels, so the profile holds its weight at any zoom
            dashed      : false,
            depthTest   : true,
            transparent : false,
            toneMapped  : false
        });

        // Nearer the camera by a few depth steps, so the line never breaks up against
        // the fill 0.01 mm behind it or the member walls it runs along. Depth steps
        // rather than millimetres, because depth precision falls away with distance.
        material.polygonOffset        =  biasUnits !== 0;
        material.polygonOffsetFactor  =  0;
        material.polygonOffsetUnits   =  biasUnits;

        material.name  =  'VghLantern__CrossSection__Profile__' + colourHex;
        material.userData.VghLantern__Shared  =  true;

        VghLantern__CrossSection__CapFactory__OutlineCache[cacheKey]  =  material;
        return material;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Object Construction
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Cut Face Fill From World Space Triangle Positions
    // ------------------------------------------------------------
    // insetWorld pushes the fill back along the kept-side normal. It is never zero:
    // the cut is applied at the renderer and takes every material with it, so a
    // fill sitting exactly on the plane is one rounding error away from being
    // clipped along with the model it is meant to close.
    export function VghLantern__CrossSection__CapFactory__BuildFill(positions, planeNormal, insetWorld) {
        if (!positions || positions.length === 0) return null;

        const geometry  =  new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const mesh  =  new THREE.Mesh(geometry, VghLantern__CrossSection__CapFactory__FillMaterial());
        mesh.name   =  OBJECT_NAME_FILL;
        mesh.position.copy(planeNormal).multiplyScalar(insetWorld);
        mesh.userData.VghLantern__CrossSection__Helper  =  true;             // <-- Never cut by the next recompute

        return mesh;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Cut Profile Line From World Space Segment Pairs
    // ------------------------------------------------------------
    export function VghLantern__CrossSection__CapFactory__BuildOutline(positions, planeNormal, insetWorld) {
        if (!positions || positions.length === 0) return null;

        const geometry  =  new LineSegmentsGeometry();
        geometry.setPositions(positions);

        const object3d  =  new LineSegments2(geometry, VghLantern__CrossSection__CapFactory__OutlineMaterial());
        object3d.name   =  OBJECT_NAME_OUTLINE;
        object3d.position.copy(planeNormal).multiplyScalar(insetWorld);
        object3d.frustumCulled  =  false;                                    // <-- The bounding sphere carries no line-width margin
        object3d.userData.VghLantern__CrossSection__Helper  =  true;

        return object3d;
    }
    // ------------------------------------------------------------


    // FUNCTION | Seed the Line Width Resolution for a Surface
    // ------------------------------------------------------------
    // Same reasoning as the setting-out factory: the addon refreshes this uniform
    // per object per frame, but the scene draws on demand, so until something
    // invalidates the surface nothing has rendered and the uniform still holds its
    // one-by-one default - which would draw the profile as a screen-filling slab.
    export function VghLantern__CrossSection__CapFactory__SeedResolution(surface) {
        if (!surface || !surface.HostElement) return;

        const widthPx   =  surface.HostElement.clientWidth;
        const heightPx  =  surface.HostElement.clientHeight;
        if (widthPx < 1 || heightPx < 1) return;

        const keys  =  Object.keys(VghLantern__CrossSection__CapFactory__OutlineCache);
        for (let i = 0; i < keys.length; i++) {
            VghLantern__CrossSection__CapFactory__OutlineCache[keys[i]].resolution.set(widthPx, heightPx);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Dispose Every Cached Material
    // ------------------------------------------------------------
    // Called only on full teardown, matching MaterialLibrary and the setting-out
    // LineFactory. Clearing the section group disposes geometry and leaves these.
    export function VghLantern__CrossSection__CapFactory__DisposeMaterials() {
        const caches  =  [
            VghLantern__CrossSection__CapFactory__FillCache,
            VghLantern__CrossSection__CapFactory__OutlineCache
        ];

        for (let c = 0; c < caches.length; c++) {
            const keys  =  Object.keys(caches[c]);
            for (let i = 0; i < keys.length; i++) {
                const material  =  caches[c][keys[i]];
                if (material && typeof material.dispose === 'function') material.dispose();
            }
        }

        VghLantern__CrossSection__CapFactory__FillCache     =  {};
        VghLantern__CrossSection__CapFactory__OutlineCache  =  {};
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
