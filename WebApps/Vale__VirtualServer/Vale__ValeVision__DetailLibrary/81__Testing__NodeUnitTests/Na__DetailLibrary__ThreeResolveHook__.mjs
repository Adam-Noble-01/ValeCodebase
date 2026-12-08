// =============================================================================
// VALEVISION DETAIL LIBRARY - NODE TEST HOOK: RESOLVE 'three' TO THE VENDORED r184
// =============================================================================
//
// FILE    : Na__DetailLibrary__ThreeResolveHook__.mjs
// PURPOSE : The browser resolves 'three' and 'three/addons/' through the host
//           page's import map. Node has no import map and the repo has no
//           node_modules, so this in-thread hook maps the same two specifiers
//           to ValeVision 3D's vendored three.js r184 (the Detail Library's own
//           engine copy), or the Lantern Designer's copy when that is absent.
// USE     : import this module FIRST, then load any module that imports three
//           with a dynamic import() (static imports are linked before any
//           module body runs, so they would miss the hook).
// CREATED : 08-Dec-2026 (Detail Library v0.7.16, the SSOT shared runtime)
//
// =============================================================================

import { registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE        = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(HERE, '..', '..');
const CANDIDATES  = [
    path.join(SERVER_ROOT, 'Vale__ValeVision3D', '04__Lib__ThirdParty__VersionLocked', '01__Vendor__ThreeJs__v0.184.0'),
    path.join(SERVER_ROOT, 'Vale__LanternDesigner', '04__Src__Dependencies__VersionLocked', '01__Vendor__ThreeJs__v0.184.0')
];

const THREE_ROOT = CANDIDATES.find((p) => fs.existsSync(path.join(p, 'build', 'three.module.js')));
if (!THREE_ROOT) {
    throw new Error('Na__DetailLibrary__ThreeResolveHook: no vendored three.js r184 found in ' + CANDIDATES.join(' or '));
}

const THREE_MAIN   = pathToFileURL(path.join(THREE_ROOT, 'build', 'three.module.js')).href;
const THREE_ADDONS = pathToFileURL(path.join(THREE_ROOT, 'examples', 'jsm')).href + '/';

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === 'three') {
            return { url : THREE_MAIN, shortCircuit : true };
        }
        if (specifier.startsWith('three/addons/')) {
            return { url : THREE_ADDONS + specifier.slice('three/addons/'.length), shortCircuit : true };
        }
        return nextResolve(specifier, context);
    }
});

export const Na__DlTest__ThreeRoot = THREE_ROOT;
