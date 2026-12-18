// =============================================================================
// VALEVISION3D - FURNISHINGS - SCENE LAYER
// =============================================================================
//
// FILE       : Na__Furnishings__SceneLayer__.js
// NAMESPACE  : Na__FurnLayer
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Hold the placed pieces in the scene: each asset version's GLB pair loaded once,
//              a copy of it per piece at its insertion point and turn, cut by sections, hidden
//              from drawings, and found under the pointer
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - A PIECE IS THE MODEL'S OWN KIND OF OBJECT. Its pair is loaded by the model loader's own
//   functions and dressed by the active engine as the model's categories are (host.loadPair,
//   host.dress), so a placed sofa looks exactly like a sofa exported with the project.
// - ONE LOAD A VERSION, ONE COPY A PIECE. The loaded pair is a template that is never drawn. Each
//   piece is a copy of it made BEFORE dressing (a copy's userData is JSON-cloned, which would lose
//   the material swap's references), sharing its geometry and its loaded materials, then dressed
//   on its own. Nothing shared is ever disposed while the page is open.
// - OUTSIDE THE MODEL ROOT, as people and plants are: walk collision, layer toggles, bounds, the
//   phase library and Projected Linework never see a piece.
// - NOT THROUGH A DRAWING (F07). Every render passes the hook first: an orthographic camera (plans,
//   elevations, a sheet's 2D viewports) sees an empty root. A whole group is hidden by the root's
//   .visible, never a fat line by its own (rule 10).
// - SECTION CUTS: every material of every piece takes the section system's clip list, checked on
//   each render. A cut piece shows no cap: the caps are the model's.
// - TRANSPARENCY fades every piece's faces and lines together, from each material's own resting
//   values, kept the first time; at 0 they are back exactly as dressed.
// - A FAULT HERE NEVER REACHES THE MODEL: the hook turns the layer off for this visit and says so.
//
// FRAMES:
// - Saved: integer mm in three.js axes, the asset's insertion point, and RotationDeg about +Y.
//   The GLB is metres, Y up, from the insertion point, so a piece's node is placed and turned
//   with no other sum. A pin's footprint centre and size are SketchUp-axis mm in the asset's own
//   frame, converted once here: three = (x, z, -y). The asset's front faces SketchUp -Y, which
//   is three +Z before the turn.
//
// INTEGRATION:
// - Driven by ./Na__Furnishings__Runtime__.js. options.host carries everything it needs from the
//   app, so it imports nothing of the app's: loadPair, dress, release, addRenderHook, getClipList,
//   requestFrame, afterChange.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Version 0.0.3 (ValeVision3D v2.99.68)
// - Na__FurnLayer__FootprintFor returns halfWidth alongside halfDepth so circular
//   underlying ground halos size cleanly to both horizontal axes of each piece.
//
// 16-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.67)
// - Per-piece freeze-off visibility (hidden true): isolated per-piece material clones
//   (keeping fat-line onBeforeCompile depth bias and shared live lineResolution), faded
//   ghost rendering while the Furnishings panel is open (setEditing true) and complete
//   hiding when closed, Layer-1 glass raycast support, and optional includeFrozen filter
//   on pick so dragged pieces land on the floor rather than on frozen ghosts.
//
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Units and the Root's Name
    // ------------------------------------------------------------
    const Na__FurnLayer__MM_TO_M   = 0.001;
    const Na__FurnLayer__DEG       = Math.PI / 180;
    const Na__FurnLayer__ROOT_NAME = 'Na__Furnishings__Root';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pure Functions (frames)
// -----------------------------------------------------------------------------

    // FUNCTION | A Pin's Footprint in the Piece's Own Three.js Frame, Metres
    // ------------------------------------------------------------
    // Returns { cx, cz, halfX, halfZ, height }: the footprint's centre and half sizes about the
    // insertion point, before the turn. SketchUp y runs front to back, three z the other way.
    // ------------------------------------------------------------
    function Na__FurnLayer__LocalFootprint(pin) {
        const size   = Array.isArray(pin && pin.Furnishings__Pin__SizeMm) ? pin.Furnishings__Pin__SizeMm : [0, 0, 0];
        const centre = Array.isArray(pin && pin.Furnishings__Pin__FootprintCentreMm) ? pin.Furnishings__Pin__FootprintCentreMm : [0, 0];
        return {
            cx     : (centre[0] || 0) * Na__FurnLayer__MM_TO_M,
            cz     : -(centre[1] || 0) * Na__FurnLayer__MM_TO_M,
            halfX  : Math.max(0.05, (size[0] || 0) * Na__FurnLayer__MM_TO_M / 2),
            halfZ  : Math.max(0.05, (size[1] || 0) * Na__FurnLayer__MM_TO_M / 2),
            height : Math.max(0.05, (size[2] || 0) * Na__FurnLayer__MM_TO_M)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Local Point (Three.js Frame, Metres) Turned and Placed in the World
    // ------------------------------------------------------------
    function Na__FurnLayer__LocalToWorld(x, z, positionM, yawRad) {
        const c = Math.cos(yawRad), s = Math.sin(yawRad);
        return new THREE.Vector3(positionM.x + x * c + z * s, positionM.y, positionM.z - x * s + z * c);
    }
    // ------------------------------------------------------------


    // FUNCTION | Where the Footprint's Centre Is in the World, Metres
    // ------------------------------------------------------------
    function Na__FurnLayer__CentreWorld(pin, positionMm, rotationDeg) {
        const foot = Na__FurnLayer__LocalFootprint(pin);
        const p = new THREE.Vector3(positionMm[0], positionMm[1], positionMm[2]).multiplyScalar(Na__FurnLayer__MM_TO_M);
        return Na__FurnLayer__LocalToWorld(foot.cx, foot.cz, p, (rotationDeg || 0) * Na__FurnLayer__DEG);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Insertion Point That Puts the Footprint's Centre at a World Point, Mm
    // ------------------------------------------------------------
    // How a turn about the footprint's centre, or a drop at the pointer, is saved: the centre stays
    // where it is, and the insertion point moves round it.
    // ------------------------------------------------------------
    function Na__FurnLayer__InsertionForCentre(pin, centreWorldM, rotationDeg) {
        const foot = Na__FurnLayer__LocalFootprint(pin);
        const offset = Na__FurnLayer__LocalToWorld(foot.cx, foot.cz, new THREE.Vector3(0, 0, 0), (rotationDeg || 0) * Na__FurnLayer__DEG);
        return [
            Math.round((centreWorldM.x - offset.x) / Na__FurnLayer__MM_TO_M),
            Math.round(centreWorldM.y / Na__FurnLayer__MM_TO_M),
            Math.round((centreWorldM.z - offset.z) / Na__FurnLayer__MM_TO_M)
        ];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Layer
// -----------------------------------------------------------------------------

    // FUNCTION | Make the Layer
    // ------------------------------------------------------------
    // options: { scene, host }. rows given to sync are { uid, assetId, pin, positionMm, rotationDeg }.
    // ------------------------------------------------------------
    function Na__FurnLayer__Create(options) {
        const scene = options.scene;
        const host  = options.host || {};

        const root = new THREE.Group();
        root.name = Na__FurnLayer__ROOT_NAME;
        root.userData.Na__FurnishingsRoot = true;
        scene.add(root);

        const state = {
            failed             : false,
            shown              : true,
            editing            : false,                                        // <-- True while the Furnishings panel is open: frozen pieces show as ghosts
            transparency       : 0,
            frozenGhostPercent : 78,                                           // <-- Transparency percent of a frozen piece while editing
            hiddenUid          : '',                                           // <-- One piece temporarily hidden during a Replace hover preview
            templates          : new Map(),                                    // <-- mesh|linework files -> Promise of the loaded pair, never drawn
            pieces             : new Map(),                                    // <-- uid -> { uid, assetId, pin, node, pair, loading, positionMm, rotationDeg, hidden, materials }
            previewMaterials   : [],                                           // <-- Isolated materials of the active drag/replace preview
            materials          : [],                                           // <-- Every material of every drawn piece, for clips
            lastClip           : undefined,
            syncToken          : 0
        };

        // HELPER FUNCTION | The Template for a Pin: Its Pair, Loaded Once
        // ------------------------------------------------------------
        function templateFor(pin) {
            const key = pin.Furnishings__Pin__MeshFile + '|' + (pin.Furnishings__Pin__LineworkFile || '');
            if (!state.templates.has(key)) {
                const promise = host.loadPair(pin).catch((error) => {
                    state.templates.delete(key);                               // <-- A later sync may retry
                    throw error;
                });
                state.templates.set(key, promise);
            }
            return state.templates.get(key);
        }
        // ------------------------------------------------------------


        // HELPER FUNCTION | Isolate Materials on One Piece or Preview Node So Per-Piece Fading Never Bleeds
        // ------------------------------------------------------------
        function isolateNodeMaterials(targetNode, previousOwned) {
            if (!targetNode) return [];
            const activeSet = new Set();
            const bySource  = new Map();
            const mapOne = (material) => {
                if (!material) return material;
                if (material.userData && material.userData.Na__FurnOwner === targetNode) {
                    activeSet.add(material);
                    return material;
                }
                if (!bySource.has(material)) {
                    const cloned = material.clone();
                    if (material.onBeforeCompile) cloned.onBeforeCompile = material.onBeforeCompile;
                    if (material.resolution) cloned.resolution = material.resolution;
                    const rest = (material.userData && material.userData.Na__FurnRest)
                        ? material.userData.Na__FurnRest
                        : { transparent : material.transparent, opacity : material.opacity, depthWrite : material.depthWrite };
                    cloned.userData = Object.assign({}, cloned.userData, {
                        Na__FurnOwner : targetNode,
                        Na__FurnRest  : { transparent : rest.transparent, opacity : rest.opacity, depthWrite : rest.depthWrite }
                    });
                    bySource.set(material, cloned);
                }
                const isolated = bySource.get(material);
                activeSet.add(isolated);
                return isolated;
            };
            targetNode.traverse((object) => {
                if (!object.material) return;
                object.material = Array.isArray(object.material) ? object.material.map(mapOne) : mapOne(object.material);
            });
            (previousOwned || []).forEach((oldMat) => {
                if (oldMat && !activeSet.has(oldMat) && typeof oldMat.dispose === 'function') oldMat.dispose();
            });
            return Array.from(activeSet);
        }
        // ------------------------------------------------------------


        // HELPER FUNCTION | Dispose Isolated Materials Belonging to a Removed Piece or Preview
        // ------------------------------------------------------------
        function disposeOwnedMaterials(list) {
            (list || []).forEach((material) => {
                if (material && typeof material.dispose === 'function') material.dispose();
            });
        }
        // ------------------------------------------------------------


        // HELPER FUNCTION | Every Material Under the Root, Once Each
        // ------------------------------------------------------------
        function collectMaterials() {
            const seen = new Set();
            root.traverse((object) => {
                if (!object.material) return;
                (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => { if (material) seen.add(material); });
            });
            state.materials = Array.from(seen);
            state.lastClip = undefined;                                        // <-- New materials take the clip list on the next render
        }
        // ------------------------------------------------------------


        // HELPER FUNCTION | Fade One List of Isolated Materials to a Transparency Percent
        // ------------------------------------------------------------
        function fadeMaterialList(materials, percent) {
            const share = 1 - Math.max(0, Math.min(100, percent)) / 100;
            (materials || []).forEach((material) => {
                if (!material.userData.Na__FurnRest) {
                    material.userData.Na__FurnRest = { transparent : material.transparent, opacity : material.opacity, depthWrite : material.depthWrite };
                }
                const rest = material.userData.Na__FurnRest;
                const fading = share < 1;
                const transparent = fading ? true : rest.transparent;
                const opacity = rest.opacity * share;
                if (material.transparent !== transparent || material.opacity !== opacity) {
                    material.transparent = transparent;
                    material.opacity     = opacity;
                    material.depthWrite  = fading ? false : rest.depthWrite;
                    material.needsUpdate = true;
                }
            });
        }
        // ------------------------------------------------------------


        // HELPER FUNCTION | Update Each Piece's Visibility and Per-Piece Transparency
        // ------------------------------------------------------------
        // Frozen pieces (piece.hidden) disappear completely when the Furnishings panel is closed,
        // and draw as a faded ghost while the Furnishings panel is open (state.editing).
        // ------------------------------------------------------------
        function applyVisibilityAndTransparency() {
            const ghostPercent = Math.max(state.transparency, state.frozenGhostPercent);
            state.pieces.forEach((piece) => {
                const swappedOut = piece.uid === state.hiddenUid;
                piece.node.visible = !swappedOut && (!piece.hidden || state.editing);
                if (piece.materials && piece.materials.length > 0) {
                    fadeMaterialList(piece.materials, piece.hidden ? ghostPercent : state.transparency);
                }
            });
            if (state.previewMaterials.length > 0) {
                fadeMaterialList(state.previewMaterials, state.transparency);
            }
        }
        // ------------------------------------------------------------


        // HELPER FUNCTION | Put a Piece's Node Where Its Row Says
        // ------------------------------------------------------------
        function placeNode(piece) {
            const p = piece.positionMm || [0, 0, 0];
            piece.node.position.set(p[0] * Na__FurnLayer__MM_TO_M, p[1] * Na__FurnLayer__MM_TO_M, p[2] * Na__FurnLayer__MM_TO_M);
            piece.node.rotation.set(0, (piece.rotationDeg || 0) * Na__FurnLayer__DEG, 0);
            piece.node.updateMatrixWorld(true);
        }
        // ------------------------------------------------------------


        // HELPER FUNCTION | Load, Copy, Dress and Show One Piece
        // ------------------------------------------------------------
        async function buildPiece(piece, token) {
            const template = await templateFor(piece.pin);
            if (token !== state.syncToken && !state.pieces.has(piece.uid)) return;    // <-- Taken away while it loaded
            const pair = template.clone(true);
            pair.userData.Na__FurnUid = piece.uid;
            if (host.dress) await host.dress(pair);
            if (state.pieces.get(piece.uid) !== piece) {                       // <-- Replaced or taken away while it was dressed
                if (host.release) host.release(pair);
                return;
            }
            piece.pair = pair;
            piece.materials = isolateNodeMaterials(pair, piece.materials);
            piece.node.add(pair);
            piece.loading = false;
            collectMaterials();
            applyVisibilityAndTransparency();
            if (host.afterChange) host.afterChange();
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // HELPER FUNCTION | Take One Piece Out
        // ------------------------------------------------------------
        function removePiece(uid) {
            const piece = state.pieces.get(uid);
            if (!piece) return;
            state.pieces.delete(uid);
            root.remove(piece.node);
            if (piece.pair && host.release) host.release(piece.pair);
            disposeOwnedMaterials(piece.materials);
            piece.materials = [];
        }
        // ------------------------------------------------------------


        // FUNCTION | Bring the Pieces in Line with the Rows
        // ------------------------------------------------------------
        // A piece already drawn from the same files only moves. A changed pin loads afresh.
        // Resolves when every piece asked for has loaded, or failed: failures are returned.
        // ------------------------------------------------------------
        async function sync(rows) {
            const token = ++state.syncToken;
            const wanted = new Map((rows || []).map((row) => [row.uid, row]));
            Array.from(state.pieces.keys()).forEach((uid) => { if (!wanted.has(uid)) removePiece(uid); });

            const loads = [];
            wanted.forEach((row, uid) => {
                const existing = state.pieces.get(uid);
                const sameFiles = existing && existing.pin.Furnishings__Pin__MeshFile === row.pin.Furnishings__Pin__MeshFile
                    && (existing.pin.Furnishings__Pin__LineworkFile || '') === (row.pin.Furnishings__Pin__LineworkFile || '');
                if (existing && sameFiles) {
                    const hiddenChanged = existing.hidden !== (row.hidden === true);
                    existing.pin = row.pin;
                    existing.assetId = row.assetId;
                    existing.positionMm = row.positionMm;
                    existing.rotationDeg = row.rotationDeg;
                    existing.hidden = row.hidden === true;
                    placeNode(existing);
                    if (hiddenChanged && host.afterChange) host.afterChange();
                    return;
                }
                if (existing) removePiece(uid);
                const node = new THREE.Group();
                node.name = 'Na__Furnishings__Piece__' + uid;
                node.userData.Na__FurnUid = uid;
                const piece = { uid, assetId : row.assetId, pin : row.pin, node, pair : null, loading : true, positionMm : row.positionMm, rotationDeg : row.rotationDeg, hidden : row.hidden === true, materials : [] };
                state.pieces.set(uid, piece);
                root.add(node);
                placeNode(piece);
                loads.push(buildPiece(piece, token).then(() => null, (error) => ({ uid, assetId : row.assetId, error : (error && error.message) || String(error) })));
            });
            applyVisibilityAndTransparency();
            if (host.requestFrame) host.requestFrame();
            const failures = (await Promise.all(loads)).filter(Boolean);
            collectMaterials();
            applyVisibilityAndTransparency();
            return failures;
        }
        // ------------------------------------------------------------


        // FUNCTION | Move a Piece on Screen Without Changing Its Row (a Drag or a Turn in Hand)
        // ------------------------------------------------------------
        function previewTransform(uid, positionMm, rotationDeg) {
            const piece = state.pieces.get(uid);
            if (!piece) return;
            piece.positionMm = positionMm;
            piece.rotationDeg = rotationDeg;
            placeNode(piece);
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | Hide One Piece While Something Stands In for It (a Replace Picture Rested On)
        // ------------------------------------------------------------
        // Its node, a plain group, is hidden: never a fat line by its own .visible (rule 10).
        // ------------------------------------------------------------
        function setHiddenUid(uid) {
            state.hiddenUid = uid || '';
            applyVisibilityAndTransparency();
            if (host.afterChange) host.afterChange();
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | A Preview Piece: a Card Being Dragged, or a Replace Picture Rested On
        // ------------------------------------------------------------
        // Not in the record and never picked. One at a time: a new one replaces the last. Resolves
        // once it is drawn, or at once when only its place changed.
        // ------------------------------------------------------------
        const preview = { key : '', node : null, pair : null, token : 0 };
        async function setPreview(pin, positionMm, rotationDeg) {
            const key = pin.Furnishings__Pin__MeshFile + '|' + (pin.Furnishings__Pin__LineworkFile || '');
            if (preview.node && preview.key === key) {
                const p = positionMm || [0, 0, 0];
                preview.node.position.set(p[0] * Na__FurnLayer__MM_TO_M, p[1] * Na__FurnLayer__MM_TO_M, p[2] * Na__FurnLayer__MM_TO_M);
                preview.node.rotation.set(0, (rotationDeg || 0) * Na__FurnLayer__DEG, 0);
                preview.node.updateMatrixWorld(true);
                if (host.requestFrame) host.requestFrame();
                return;
            }
            clearPreview();
            const token = ++preview.token;
            const node = new THREE.Group();
            node.name = 'Na__Furnishings__Preview';
            preview.key = key;
            preview.node = node;
            const p = positionMm || [0, 0, 0];
            node.position.set(p[0] * Na__FurnLayer__MM_TO_M, p[1] * Na__FurnLayer__MM_TO_M, p[2] * Na__FurnLayer__MM_TO_M);
            node.rotation.set(0, (rotationDeg || 0) * Na__FurnLayer__DEG, 0);
            root.add(node);
            const pair = (await templateFor(pin)).clone(true);
            if (host.dress) await host.dress(pair);
            if (token !== preview.token) { if (host.release) host.release(pair); return; }   // <-- Replaced while it loaded
            preview.pair = pair;
            state.previewMaterials = isolateNodeMaterials(pair, state.previewMaterials);
            node.add(pair);
            node.updateMatrixWorld(true);
            collectMaterials();
            applyVisibilityAndTransparency();
            if (host.afterChange) host.afterChange();
            if (host.requestFrame) host.requestFrame();
        }
        function clearPreview() {
            preview.token++;
            if (preview.node) root.remove(preview.node);
            if (preview.pair && host.release) host.release(preview.pair);
            disposeOwnedMaterials(state.previewMaterials);
            state.previewMaterials = [];
            preview.key = '';
            preview.node = null;
            preview.pair = null;
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | Show or Hide Every Piece
        // ------------------------------------------------------------
        function setShown(shown) {
            state.shown = shown !== false;
            root.visible = state.shown && !state.failed;
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | Fade Every Piece, 0 to 100
        // ------------------------------------------------------------
        function setTransparency(percent) {
            state.transparency = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
            applyVisibilityAndTransparency();
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | Set Editing State (Furnishings Panel Open Shows Frozen Ghosts; Closed Hides Them)
        // ------------------------------------------------------------
        function setEditing(editing) {
            const next = editing === true;
            if (state.editing === next) return;
            state.editing = next;
            applyVisibilityAndTransparency();
            if (host.afterChange) host.afterChange();
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | Set the Transparency Percent Used for Frozen Ghosts While Editing
        // ------------------------------------------------------------
        function setFrozenGhostPercent(percent) {
            if (!Number.isFinite(percent)) return;
            state.frozenGhostPercent = Math.max(0, Math.min(95, percent));
            applyVisibilityAndTransparency();
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | The Engine Has Dressed Every Piece Again: Take Its Materials Afresh
        // ------------------------------------------------------------
        function afterRedress() {
            state.pieces.forEach((piece) => {
                if (piece.pair) piece.materials = isolateNodeMaterials(piece.pair, piece.materials);
            });
            if (preview.pair) state.previewMaterials = isolateNodeMaterials(preview.pair, state.previewMaterials);
            collectMaterials();
            applyVisibilityAndTransparency();
            if (host.afterChange) host.afterChange();
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | Run Inside Every renderer.render, for the Camera About to Draw
        // ------------------------------------------------------------
        function onBeforeSceneRender(camera) {
            if (state.failed) { root.visible = false; return; }
            root.visible = state.shown && !camera.isOrthographicCamera;        // <-- Drawings never see a piece (F07)
            if (!root.visible) return;
            if (host.getClipList) {
                const clip = host.getClipList();
                if (clip !== state.lastClip) {
                    state.lastClip = clip;
                    state.materials.forEach((material) => {
                        material.clippingPlanes = clip;
                        material.clipShadows    = (clip !== null);
                    });
                }
            }
        }
        // ------------------------------------------------------------


        // FUNCTION | Put the Layer in Front of Every Render of the Scene
        // ------------------------------------------------------------
        function installRenderHook() {
            const hook = (renderer, _scene, camera) => {
                try {
                    onBeforeSceneRender(camera);
                } catch (error) {
                    state.failed = true;
                    root.visible = false;
                    console.warn('[ValeVision3D Furnishings] Drawing failed, so furnishings are off for this visit. The model is unaffected:', error);
                }
            };
            if (host.addRenderHook) host.addRenderHook(hook);
        }
        // ------------------------------------------------------------


        // HELPER FUNCTION | The Meshes a Ray May Hit: Faces Only, Shown Pieces Only
        // ------------------------------------------------------------
        function faceMeshes(excludeUid, includeFrozen) {
            const meshes = [];
            state.pieces.forEach((piece) => {
                if (!piece.pair || !piece.node.visible || piece.uid === excludeUid) return;
                if (piece.hidden && includeFrozen === false) return;
                piece.pair.traverseVisible((object) => {
                    if (!object.isMesh || object.isLine2 || object.isLineSegments2) return;   // <-- Fat lines are isMesh
                    meshes.push(object);
                });
            });
            return meshes;
        }
        // ------------------------------------------------------------


        // FUNCTION | The Nearest Piece Hit by a World Ray: { uid, point, normal, distance }, or Null
        // ------------------------------------------------------------
        // A point a section has cut away does not count. excludeUid leaves one piece out (the one
        // being carried, so a vase lands on the table and never on itself). includeFrozen false
        // skips frozen ghosts so carried pieces land on the real floor or table beneath them.
        // ------------------------------------------------------------
        const raycaster = new THREE.Raycaster();
        raycaster.layers.enable(1);                                            // <-- Layer-1 glass parts on furniture are pickable too
        function pick(ray, excludeUid, includeFrozen) {
            if (!root.visible && !state.shown) return null;
            raycaster.ray.copy(ray);
            raycaster.near = 0;
            raycaster.far  = Infinity;
            const clip = host.getClipList ? host.getClipList() : null;
            const hits = raycaster.intersectObjects(faceMeshes(excludeUid, includeFrozen), false);
            for (let k = 0; k < hits.length; k++) {
                const hit = hits[k];
                if (clip && clip.some((plane) => plane.distanceToPoint(hit.point) < 0)) continue;
                let object = hit.object, uid = null;
                while (object && !uid) { uid = object.userData && object.userData.Na__FurnUid; object = object.parent; }
                if (!uid) continue;
                const normal = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
                if (normal.dot(ray.direction) > 0) normal.negate();
                return { uid, point : hit.point.clone(), normal, distance : hit.distance };
            }
            return null;
        }
        // ------------------------------------------------------------


        // FUNCTION | A Piece's Footprint in the World, for the Ring and the Turn Handle
        // ------------------------------------------------------------
        // Returns { centre, corners, front, height } in world metres, or null. paddingM grows it.
        // ------------------------------------------------------------
        function footprintOf(uid, paddingM) {
            const piece = state.pieces.get(uid);
            if (!piece) return null;
            return Na__FurnLayer__FootprintFor(piece.pin, piece.positionMm, piece.rotationDeg, paddingM);
        }
        // ------------------------------------------------------------


        // FUNCTION | What Is Drawn, for a Check or the MCP
        // ------------------------------------------------------------
        function stats() {
            let loading = 0, drawn = 0, frozen = 0;
            state.pieces.forEach((piece) => {
                if (piece.hidden) frozen++;
                if (piece.pair) drawn++;
                else if (piece.loading) loading++;
            });
            return { pieces : state.pieces.size, drawn, frozen, loading, templates : state.templates.size, materials : state.materials.length, shown : state.shown, editing : state.editing, transparency : state.transparency, failed : state.failed };
        }
        // ------------------------------------------------------------


        // FUNCTION | Take Everything Out of the Scene
        // ------------------------------------------------------------
        function dispose() {
            clearPreview();
            Array.from(state.pieces.keys()).forEach(removePiece);
            scene.remove(root);
        }
        // ------------------------------------------------------------

        return { root, sync, previewTransform, setHiddenUid, setPreview, clearPreview, setShown, setTransparency, setEditing, setFrozenGhostPercent, afterRedress, installRenderHook, pick, footprintOf, stats, dispose };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Footprint from a Pin, a Position and a Turn: { centre, corners, front, halfWidth, halfDepth, height }
    // ------------------------------------------------------------
    function Na__FurnLayer__FootprintFor(pin, positionMm, rotationDeg, paddingM) {
        const foot = Na__FurnLayer__LocalFootprint(pin);
        const pad  = Number.isFinite(paddingM) ? paddingM : 0;
        const p    = new THREE.Vector3(positionMm[0], positionMm[1], positionMm[2]).multiplyScalar(Na__FurnLayer__MM_TO_M);
        const yaw  = (rotationDeg || 0) * Na__FurnLayer__DEG;
        const hx = foot.halfX + pad, hz = foot.halfZ + pad;
        const corners = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => Na__FurnLayer__LocalToWorld(foot.cx + x, foot.cz + z, p, yaw));
        const centre  = Na__FurnLayer__LocalToWorld(foot.cx, foot.cz, p, yaw);
        const front   = Na__FurnLayer__LocalToWorld(0, 1, new THREE.Vector3(0, 0, 0), yaw);     // <-- The asset's front, SketchUp -Y, is three +Z before the turn
        return { centre, corners, front, halfWidth : hx, halfDepth : hz, height : foot.height };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Layer API
    // ------------------------------------------------------------
    export {
        Na__FurnLayer__ROOT_NAME,
        Na__FurnLayer__LocalFootprint,
        Na__FurnLayer__LocalToWorld,
        Na__FurnLayer__CentreWorld,
        Na__FurnLayer__InsertionForCentre,
        Na__FurnLayer__FootprintFor,
        Na__FurnLayer__Create
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
