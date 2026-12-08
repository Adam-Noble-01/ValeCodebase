// =============================================================================
// VALEVISION DETAIL LIBRARY - ASSEMBLY OUTLINER - THE TREE'S DATA AND COPY TEXT
// =============================================================================
//
// FILE       : Na__DetailLibrary__AssemblyOutliner__Model__.js
// NAMESPACE  : Na__DlAotModel
// MODULE     : AssemblyOutliner - Model, Part Details and Copy Details
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Read a detail's scene into the outliner's tree (parents,
//              children, depth, tiers, Vale IDs, materials, joints,
//              mechanisms, the SSOT audit), describe one part in full, and
//              write the text Copy Details puts on the clipboard
// CREATED    : 08-Dec-2026
//
// DESCRIPTION:
// - Adam, 08-Dec-2026: "add a copy feature allowing a user to copy the details
//   of that element to clipboard for easy pasting for bug identification and
//   fixing". The text names the part every way a fix needs it: its label, its
//   Vale ID, its node UID in the assembly record, its path, where it sits in
//   the scene (SketchUp mm, Z up), its materials, resources, joint and
//   mechanism role, its audit issues, and the scene it was copied from.
// - The model is read only: nothing here changes the scene.
// - Children keep the record's order, so the tree reads as the JSON does.
//
// INTEGRATION:
// - Used by Na__DetailLibrary__AssemblyOutliner__.js (the shell), the tree,
//   the Selection pane and the right-click menu.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Version 0.0.1 (Detail Library v0.7.12)
// - First version: Build, RunAudit, Describe, the copy texts (details, JSON,
//   branch) and the group-by keys (Vale ID, material, tier).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    import * as THREE from 'three';
    import { Na__DlCoords__ThreeMetresToSuMm } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Each Node Kind's Tier: Key, Code, Name and Icon
    // ------------------------------------------------------------
    const Na__DlAotModel__TIERS = {
        ComponentInstance    : { key : 'cmp',  code : 'CMP', name : 'Component',           plural : 'Components',          icon : 'TierComponents' },
        ProfileSweepInstance : { key : 'prf',  code : 'PRF', name : 'Profile Sweep',       plural : 'Profile Sweeps',      icon : 'Views2d' },
        ProductInstance      : { key : 'prd',  code : 'PRD', name : 'Product',             plural : 'Products',            icon : 'TierProducts' },
        SubAssemblyGroup     : { key : 'grp',  code : 'GRP', name : 'Sub-Assembly',        plural : 'Sub-Assemblies',      icon : 'TierDetails' },
        AnimatedSubAssembly  : { key : 'anim', code : 'ANM', name : 'Moving Sub-Assembly', plural : 'Moving Sub-Assemblies', icon : 'Animated' }
    };
    const Na__DlAotModel__TIER_OTHER = { key : 'asm', code : 'ASM', name : 'Assembly', plural : 'Assemblies', icon : 'TierDetails' };
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Group-By Modes
    // ------------------------------------------------------------
    const Na__DlAotModel__GROUP_MODES = [
        { key : 'tree',     label : 'Assembly tree' },
        { key : 'code',     label : 'By Vale ID' },
        { key : 'material', label : 'By material' },
        { key : 'tier',     label : 'By tier' }
    ];
    // ------------------------------------------------------------

    const Na__DlAotModel__KEY_PAD = 13;                                            // <-- "Vale ID      : " in the copy text

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Node Kind's Tier
    // ------------------------------------------------------------
    function Na__DlAotModel__Tier(kind) {
        return Na__DlAotModel__TIERS[kind] || Na__DlAotModel__TIER_OTHER;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Label Without Its Trailing Code ("Bead (44_2016)" -> "Bead")
    // ------------------------------------------------------------
    function Na__DlAotModel__ShortName(label, code) {
        const text = String(label || '').trim();
        if (!code) return text;
        const tail = ' (' + code + ')';
        return text.endsWith(tail) ? text.slice(0, -tail.length).trim() : text;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Number for People (mm to two places, no trailing zeros)
    // ------------------------------------------------------------
    function Na__DlAotModel__Num(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) return String(value);
        return String(Math.round(n * 100) / 100);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Triple for People ("120, 0, 35.5")
    // ------------------------------------------------------------
    function Na__DlAotModel__Triple(list) {
        if (!Array.isArray(list)) return '';
        return list.map(Na__DlAotModel__Num).join(', ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Today and Now as 08-Dec-2026 14:32
    // ------------------------------------------------------------
    function Na__DlAotModel__Stamp(date) {
        const d      = date || new Date();
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const pad    = (n) => String(n).padStart(2, '0');
        return pad(d.getDate()) + '-' + months[d.getMonth()] + '-' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building the Model
// -----------------------------------------------------------------------------

    // FUNCTION | Read a Scene Into the Tree
    // ------------------------------------------------------------
    // Returns { nodes : Map uid -> node, roots, order (depth first), detailId,
    // detailName, issues, counts }. An empty model for no scene.
    // ------------------------------------------------------------
    function Na__DlAotModel__Build(sceneCtx) {
        const model = {
            sceneCtx   : sceneCtx || null,
            nodes      : new Map(),
            roots      : [],
            order      : [],
            detailId   : '',
            detailName : '',
            tierName   : '',
            issues     : [],
            joints     : [],
            mechanisms : [],
            counts     : { nodes : 0, parts : 0, groups : 0, byTier : {} }
        };
        if (!sceneCtx || !sceneCtx.nodeMap) return model;

        const asmDoc = sceneCtx.assemblyDoc || {};
        const ident  = asmDoc.DetailAssembly__Record__Identity || {};
        const kin    = asmDoc.DetailAssembly__Record__Kinematics || {};
        const bundle = sceneCtx.bundle || {};
        model.detailId   = ident.Identity__ValeId || bundle.detailId || '';
        model.detailName = ident.Identity__Name || '';
        model.tierName   = ident.Identity__Tier || bundle.tier || '';
        model.joints     = kin.Kinematics__Joints || [];
        model.mechanisms = kin.Kinematics__Mechanisms || [];

        // JOINTS AND MECHANISM ROLES | By the node they move
        const jointByUid = new Map();
        model.joints.forEach((j) => { if (j && j.Joint__TargetNodeUid) jointByUid.set(j.Joint__TargetNodeUid, j); });
        const mechByUid = new Map();
        const addRole = (uid, role) => {
            if (!uid) return;
            if (!mechByUid.has(uid)) mechByUid.set(uid, []);
            mechByUid.get(uid).push(role);
        };
        model.mechanisms.forEach((m) => {
            if (!m) return;
            Object.keys(m).forEach((key) => {
                const value = m[key];
                const role  = key.replace(/^Mech__/, '').replace(/NodeUids?$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
                if (/NodeUid$/.test(key) && typeof value === 'string') addRole(value, { mech : m, role : role, index : 0, of : 0 });
                if (/NodeUids$/.test(key) && Array.isArray(value)) value.forEach((uid, i) => addRole(uid, { mech : m, role : role, index : i + 1, of : value.length }));
            });
        });

        const resById = new Map(((bundle.resources) || []).map((r) => [r.Resource__Id, r]));

        // THE NODES | In the record's order
        for (const entry of sceneCtx.nodeMap.values()) {
            const assetDoc = entry.assetDoc || null;
            const spec     = (assetDoc && assetDoc.DetailAsset__Record__Specification) || {};
            const aIdent   = (assetDoc && assetDoc.DetailAsset__Record__Identity) || {};
            const tier     = Na__DlAotModel__Tier(entry.kind);
            const code     = entry.refValeId || '';
            const node = {
                uid        : entry.uid,
                parentUid  : entry.parentUid || null,
                entry      : entry,
                kind       : entry.kind || '',
                tier       : tier,
                code       : code,
                label      : entry.label || entry.uid,
                name       : Na__DlAotModel__ShortName(entry.label || entry.uid, code),
                qty        : Number(entry.quantity) || 1,
                assetName  : aIdent.Identity__Name || '',
                status     : aIdent.Identity__Status || '',
                version    : aIdent.Identity__Version || '',
                summary    : spec.Spec__Summary || aIdent.Identity__Summary || '',
                matFace    : spec.Spec__DefaultFaceMat || '',
                matEdge    : spec.Spec__DefaultEdgeMat || '',
                slotMats   : (entry.nodeRec && entry.nodeRec.Node__SlotMaterials) || null,
                section    : spec.Spec__SectionProfileMm || '',
                envelope   : (spec.Spec__WidthMm || spec.Spec__DepthMm || spec.Spec__HeightMm)
                    ? [spec.Spec__WidthMm || 0, spec.Spec__DepthMm || 0, spec.Spec__HeightMm || 0] : null,
                resources  : (spec.Spec__ResourceIds || []).map((rid) => {
                    const r = resById.get(rid);
                    return { id : rid, name : r ? (r.Resource__Name || rid) : rid, group : r ? (r.Resource__Group || '') : '', found : Boolean(r) };
                }),
                joint      : jointByUid.get(entry.uid) || null,
                roles      : mechByUid.get(entry.uid) || [],
                hasViews2d : Boolean(assetDoc && assetDoc.DetailAsset__Record__Views2d),
                hasAsset   : Boolean(assetDoc),
                children   : [],
                depth      : 0,
                below      : 0,
                issues     : [],
                search     : ''
            };
            node.search = [node.name, node.label, node.code, node.uid, node.assetName, node.matFace, node.tier.name]
                .join(' \u0001 ').toLowerCase();
            model.nodes.set(node.uid, node);
        }

        // PARENTS AND CHILDREN | A parent missing from the record makes a root
        for (const node of model.nodes.values()) {
            const parent = node.parentUid ? model.nodes.get(node.parentUid) : null;
            if (parent && parent !== node) parent.children.push(node.uid);
            else model.roots.push(node.uid);
        }

        // DEPTH, ORDER AND COUNTS BELOW | Depth first, guarded against a loop
        const seen = new Set();
        const walk = (uid, depth) => {
            if (seen.has(uid)) return 0;
            seen.add(uid);
            const node = model.nodes.get(uid);
            node.depth = depth;
            model.order.push(uid);
            let below = 0;
            node.children.forEach((c) => { below += 1 + walk(c, depth + 1); });
            node.below = below;
            return below;
        };
        model.roots.forEach((uid) => walk(uid, 0));

        // COUNTS
        for (const node of model.nodes.values()) {
            model.counts.nodes += 1;
            if (node.hasAsset) model.counts.parts += 1;
            if (node.children.length > 0) model.counts.groups += 1;
            model.counts.byTier[node.tier.key] = (model.counts.byTier[node.tier.key] || 0) + 1;
        }

        Na__DlAotModel__RunAudit(model);
        return model;
    }
    // ------------------------------------------------------------


    // FUNCTION | The SSOT Audit: Each Part's Vale ID, Record, Face Material and Resources
    // ------------------------------------------------------------
    // The same rules as the outliner has always run (Decision D10), now kept
    // on each node too, so a row can carry its own warning.
    // ------------------------------------------------------------
    function Na__DlAotModel__RunAudit(model) {
        model.issues = [];
        for (const node of model.nodes.values()) {
            node.issues = [];
            const isPart = node.kind === 'ComponentInstance' || node.kind === 'ProductInstance' || node.kind === 'ProfileSweepInstance';
            if (!isPart) continue;
            if (!node.code) {
                node.issues.push('Missing Vale ID reference');
            } else if (!node.hasAsset) {
                node.issues.push('Missing asset record for ' + node.code);
            } else {
                if (!node.matFace || !/^MAT\d{3}__/.test(node.matFace)) node.issues.push('Face material not indexed (' + (node.matFace || 'none') + ')');
                node.resources.forEach((r) => { if (!r.found) node.issues.push('Unresolved resource ' + r.id); });
            }
            node.issues.forEach((text) => model.issues.push({ uid : node.uid, code : node.code, label : node.name, text : text }));
        }
        return model.issues;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Paths and Group Keys
// -----------------------------------------------------------------------------

    // FUNCTION | A Node's Ancestors, Root First (Not Including Itself)
    // ------------------------------------------------------------
    function Na__DlAotModel__Ancestors(model, uid) {
        const out  = [];
        const seen = new Set();
        let cur = model && model.nodes.get(uid);
        while (cur && cur.parentUid && model.nodes.has(cur.parentUid) && !seen.has(cur.parentUid)) {
            seen.add(cur.parentUid);
            cur = model.nodes.get(cur.parentUid);
            out.unshift(cur.uid);
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Node's Path as Words ("44_3001 > GRP-02 > PRT-44_2016-01")
    // ------------------------------------------------------------
    function Na__DlAotModel__PathText(model, uid) {
        const parts = Na__DlAotModel__Ancestors(model, uid).concat([uid]);
        return [model.detailId || 'Detail'].concat(parts).join(' > ');
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Node Below One (Not Including Itself)
    // ------------------------------------------------------------
    function Na__DlAotModel__Descendants(model, uid) {
        const out   = [];
        const node  = model && model.nodes.get(uid);
        if (!node) return out;
        const stack = node.children.slice().reverse();
        const seen  = new Set([uid]);
        while (stack.length > 0) {
            const next = stack.pop();
            if (seen.has(next)) continue;
            seen.add(next);
            out.push(next);
            const child = model.nodes.get(next);
            if (child) for (let i = child.children.length - 1; i >= 0; i--) stack.push(child.children[i]);
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Groups for a Group-By Mode: [{ id, key, label, sub, members }]
    // ------------------------------------------------------------
    // Only parts (nodes with an asset) are grouped: a sub-assembly has no
    // Vale ID or material of its own. By tier lists every node.
    // ------------------------------------------------------------
    function Na__DlAotModel__Groups(model, mode) {
        const map = new Map();
        const add = (key, label, sub, uid) => {
            if (!map.has(key)) map.set(key, { id : 'grp:' + mode + ':' + key, key : key, label : label, sub : sub, members : [] });
            map.get(key).members.push(uid);
        };
        model.order.forEach((uid) => {
            const node = model.nodes.get(uid);
            if (mode === 'tier') {
                add(node.tier.key, node.tier.plural, '', uid);
                return;
            }
            if (!node.hasAsset && !node.code) return;
            if (mode === 'code') add(node.code || '(no Vale ID)', node.code || '(no Vale ID)', node.assetName || node.name, uid);
            if (mode === 'material') add(node.matFace || '(no material)', node.matFace || '(no material)', '', uid);
        });
        const groups = Array.from(map.values());
        if (mode === 'code' || mode === 'material') groups.sort((a, b) => a.key.localeCompare(b.key));
        return groups;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Describing One Part
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Where a Node Sits in the Scene: Centre and Size in SketchUp mm (Z Up)
    // ------------------------------------------------------------
    function Na__DlAotModel__WorldBox(entry) {
        if (!entry || !entry.object3d) return null;
        try {
            entry.object3d.updateWorldMatrix(true, true);
            const box = new THREE.Box3().setFromObject(entry.object3d);
            if (box.isEmpty()) return null;
            const centre = Na__DlCoords__ThreeMetresToSuMm(box.getCenter(new THREE.Vector3()));
            const size   = box.getSize(new THREE.Vector3());
            const sizeSu = [size.x * 1000, size.z * 1000, size.y * 1000].map((v) => Math.round(v * 100) / 100);   // <-- SketchUp X, Y (three -Z), Z (three Y)
            const minSu  = Na__DlCoords__ThreeMetresToSuMm(new THREE.Vector3(box.min.x, box.min.y, box.max.z));
            return { centre : centre, size : sizeSu, min : minSu };
        } catch (error) {
            return null;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Nearest Joint Above a Node (the Part Moves With It)
    // ------------------------------------------------------------
    function Na__DlAotModel__MovesWith(model, uid) {
        const chain = Na__DlAotModel__Ancestors(model, uid).reverse();
        for (let i = 0; i < chain.length; i++) {
            const node = model.nodes.get(chain[i]);
            if (node && node.joint) return node.joint;
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Everything Known About One Node, in Sections for the Pane and the Copy
    // ------------------------------------------------------------
    // extras : { jointValues : Map joint id -> current value, hidden : bool }.
    // Returns { node, title, code, sections : [{ title, rows : [{ label, value, mono, copy }] }], issues }.
    // ------------------------------------------------------------
    function Na__DlAotModel__Describe(model, uid, extras) {
        const node = model && model.nodes.get(uid);
        if (!node) return null;
        const ex    = extras || {};
        const entry = node.entry;
        const rec   = entry.nodeRec || {};
        const sections = [];
        const section  = (title) => { const s = { title : title, rows : [] }; sections.push(s); return s; };
        const row      = (s, label, value, mono) => {
            if (value === undefined || value === null || value === '') return;
            s.rows.push({ label : label, value : String(value), mono : Boolean(mono) });
        };

        // PART
        const part = section('Part');
        row(part, 'Name', node.name);
        row(part, 'Vale ID', node.code, true);
        row(part, 'UID', node.uid, true);
        row(part, 'Kind', node.tier.name + ' (' + node.kind + ')');
        if (node.qty > 1) row(part, 'Quantity', node.qty);
        if (node.assetName && node.assetName !== node.name) row(part, 'Asset name', node.assetName);
        row(part, 'Status', [node.status, node.version ? 'v' + node.version : ''].filter(Boolean).join(' | '));
        if (ex.hidden) row(part, 'Visibility', 'Hidden in the outliner');

        // PLACE
        const place = section('Place');
        row(place, 'Path', Na__DlAotModel__PathText(model, uid), true);
        if (node.children.length > 0) row(place, 'Contains', node.children.length + ' direct, ' + node.below + ' in all');
        row(place, 'Position', rec.Node__PositionSuMm ? Na__DlAotModel__Triple(rec.Node__PositionSuMm) + ' mm (in its parent)' : '', true);
        const rot = rec.Node__RotationSuDeg;
        if (Array.isArray(rot) && rot.some((v) => Math.abs(Number(v) || 0) > 1e-6)) row(place, 'Rotation', Na__DlAotModel__Triple(rot) + ' deg', true);
        const scl = rec.Node__Scale;
        if (Array.isArray(scl) && scl.some((v) => Math.abs((Number(v) || 1) - 1) > 1e-6)) row(place, 'Scale', Na__DlAotModel__Triple(scl), true);
        const exo = rec.Node__ExplodeOffsetMm;
        if (Array.isArray(exo) && exo.some((v) => Math.abs(Number(v) || 0) > 1e-6)) row(place, 'Explode offset', Na__DlAotModel__Triple(exo) + ' mm', true);
        const world = Na__DlAotModel__WorldBox(entry);
        if (world) {
            row(place, 'Scene centre', Na__DlAotModel__Triple(world.centre) + ' mm', true);
            row(place, 'Scene size', world.size.map(Na__DlAotModel__Num).join(' x ') + ' mm', true);
        }
        if (rec.Node__Sweep) {
            const sw = rec.Node__Sweep;
            if (sw.Sweep__StartSuMm) row(place, 'Sweep start', Na__DlAotModel__Triple(sw.Sweep__StartSuMm) + ' mm', true);
            if (sw.Sweep__EndSuMm) row(place, 'Sweep end', Na__DlAotModel__Triple(sw.Sweep__EndSuMm) + ' mm', true);
        }

        // MATERIAL AND SIZE
        if (node.hasAsset) {
            const mat = section('Material and size');
            row(mat, 'Face', node.matFace, true);
            row(mat, 'Edges', node.matEdge, true);
            if (node.slotMats && typeof node.slotMats === 'object') {
                Object.keys(node.slotMats).forEach((slot) => row(mat, 'Slot ' + slot, node.slotMats[slot], true));
            }
            row(mat, 'Section', node.section ? node.section + ' mm' : '');
            if (node.envelope) row(mat, 'Envelope', node.envelope.map(Na__DlAotModel__Num).join(' x ') + ' mm (W x D x H)');
        }

        // RESOURCES
        if (node.resources.length > 0) {
            const res = section('Resources');
            node.resources.forEach((r) => row(res, r.found ? (r.group || 'Resource') : 'Missing', r.name + ' [' + r.id + ']'));
        }

        // MOVEMENT
        const moves    = Na__DlAotModel__MovesWith(model, uid);
        const valueOf  = (j) => (ex.jointValues && ex.jointValues.has(j.Joint__Id)) ? Na__DlAotModel__Num(ex.jointValues.get(j.Joint__Id)) : null;
        if (node.joint || moves || node.roles.length > 0) {
            const mov = section('Movement');
            if (node.joint) {
                const j   = node.joint;
                const now = valueOf(j);
                row(mov, 'Joint', j.Joint__Id + ' | ' + (j.Joint__Type || '') + (j.Joint__Label ? ' | ' + j.Joint__Label : ''), true);
                row(mov, 'Range', Na__DlAotModel__Num(j.Joint__MinAngleDeg || 0) + ' to ' + Na__DlAotModel__Num(j.Joint__MaxAngleDeg || 0) + (now !== null ? ' (now ' + now + ')' : ''));
                if (j.Joint__PivotPointSuMm) row(mov, 'Pivot', Na__DlAotModel__Triple(j.Joint__PivotPointSuMm) + ' mm', true);
                if (j.Joint__AxisSuVector) row(mov, 'Axis', Na__DlAotModel__Triple(j.Joint__AxisSuVector), true);
            }
            if (moves && moves !== node.joint) {
                const now = valueOf(moves);
                row(mov, 'Moves with', moves.Joint__Id + (moves.Joint__Label ? ' | ' + moves.Joint__Label : '') + (now !== null ? ' (now ' + now + ')' : ''), true);
            }
            node.roles.forEach((r) => {
                const where = r.of > 0 ? ' ' + r.index + ' of ' + r.of : '';
                row(mov, 'Mechanism', (r.mech.Mech__Id || '') + ' | ' + (r.mech.Mech__Type || '') + ' | ' + r.role + where, true);
            });
        }

        // AUDIT
        const aud = section('Audit');
        if (node.issues.length === 0) row(aud, 'SSOT', node.hasAsset ? 'Clean' : 'Not a part (nothing to check)');
        node.issues.forEach((text, i) => row(aud, 'Issue ' + (i + 1), text));

        return {
            node     : node,
            title    : node.name,
            code     : node.code,
            summary  : node.summary,
            sections : sections.filter((s) => s.rows.length > 0),
            issues   : node.issues.slice()
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Copy Texts
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One "Key        : value" Line
    // ------------------------------------------------------------
    function Na__DlAotModel__Line(key, value) {
        return String(key).padEnd(Na__DlAotModel__KEY_PAD, ' ') + ': ' + value;
    }
    // ------------------------------------------------------------


    // FUNCTION | Copy Details: One Part, Ready to Paste Into a Bug Report
    // ------------------------------------------------------------
    // context : { url, focusMode, explodeFactor, joints : [{ id, value }],
    //             hiddenCount, sectionEnabled, demoId, extras for Describe }.
    // ------------------------------------------------------------
    function Na__DlAotModel__DetailsText(model, uid, context) {
        const ctx  = context || {};
        const desc = Na__DlAotModel__Describe(model, uid, ctx);
        if (!desc) return '';
        const lines = [];
        lines.push('VALE DETAIL LIBRARY | ELEMENT DETAILS');
        lines.push(Na__DlAotModel__Line('Detail', (model.detailId ? model.detailId + ' ' : '') + (model.detailName || '') + (model.tierName ? ' (' + model.tierName + ')' : '')));
        if (ctx.demoId) lines.push(Na__DlAotModel__Line('Client demo', ctx.demoId));
        desc.sections.forEach((s) => {
            lines.push('');
            lines.push(s.title.toUpperCase());
            s.rows.forEach((r) => lines.push(Na__DlAotModel__Line(r.label, r.value)));
        });
        if (desc.summary) {
            lines.push('');
            lines.push('SUMMARY');
            lines.push(desc.summary);
        }
        lines.push('');
        lines.push('SCENE');
        if (ctx.focusMode) lines.push(Na__DlAotModel__Line('Focus mode', ctx.focusMode));
        if (Number.isFinite(ctx.explodeFactor)) lines.push(Na__DlAotModel__Line('Explode', Na__DlAotModel__Num(ctx.explodeFactor)));
        (ctx.joints || []).forEach((j) => lines.push(Na__DlAotModel__Line('Joint', j.id + ' = ' + Na__DlAotModel__Num(j.value))));
        if (typeof ctx.sectionEnabled === 'boolean') lines.push(Na__DlAotModel__Line('Section cut', ctx.sectionEnabled ? 'On' : 'Off'));
        if (Number.isFinite(ctx.hiddenCount)) lines.push(Na__DlAotModel__Line('Hidden parts', String(ctx.hiddenCount)));
        lines.push(Na__DlAotModel__Line('Record', 'Node ' + uid + ' in ' + (model.detailId || 'the detail') + "'s assembly record" + (desc.code ? '; asset ' + desc.code : '')));
        if (ctx.url) lines.push(Na__DlAotModel__Line('Page', ctx.url));
        lines.push(Na__DlAotModel__Line('Copied', Na__DlAotModel__Stamp()));
        return lines.join('\n');
    }
    // ------------------------------------------------------------


    // FUNCTION | Copy as JSON: the Same Part as Data (Records Without Their Geometry)
    // ------------------------------------------------------------
    function Na__DlAotModel__DetailsJson(model, uid, context) {
        const ctx  = context || {};
        const node = model && model.nodes.get(uid);
        if (!node) return '';
        const asset  = node.entry.assetDoc || null;
        const world  = Na__DlAotModel__WorldBox(node.entry);
        const record = Object.assign({}, node.entry.nodeRec || {});
        const data = {
            Detail : { ValeId : model.detailId, Name : model.detailName, Tier : model.tierName, DemoId : ctx.demoId || null },
            Element : {
                Uid           : node.uid,
                Name          : node.name,
                Label         : node.label,
                ValeId        : node.code || null,
                Kind          : node.kind,
                Tier          : node.tier.name,
                Quantity      : node.qty,
                Path          : Na__DlAotModel__PathText(model, uid),
                Children      : node.children.slice(),
                NodeRecord    : record,
                AssetIdentity : asset ? (asset.DetailAsset__Record__Identity || null) : null,
                AssetSpec     : asset ? (asset.DetailAsset__Record__Specification || null) : null,
                SceneBoxSuMm  : world,
                Joint         : node.joint,
                Mechanisms    : node.roles.map((r) => ({ Id : r.mech.Mech__Id, Type : r.mech.Mech__Type, Role : r.role, Index : r.index, Of : r.of })),
                Issues        : node.issues.slice()
            },
            Scene : {
                FocusMode      : ctx.focusMode || null,
                ExplodeFactor  : Number.isFinite(ctx.explodeFactor) ? ctx.explodeFactor : null,
                Joints         : ctx.joints || [],
                SectionEnabled : typeof ctx.sectionEnabled === 'boolean' ? ctx.sectionEnabled : null,
                HiddenCount    : Number.isFinite(ctx.hiddenCount) ? ctx.hiddenCount : null
            },
            Page   : ctx.url || '',
            Copied : Na__DlAotModel__Stamp()
        };
        return JSON.stringify(data, null, 4);
    }
    // ------------------------------------------------------------


    // FUNCTION | Copy Branch: a Node and Everything Below It, Indented
    // ------------------------------------------------------------
    function Na__DlAotModel__BranchText(model, uid) {
        const node = model && model.nodes.get(uid);
        if (!node) return '';
        const lines = [];
        const base  = node.depth;
        [uid].concat(Na__DlAotModel__Descendants(model, uid)).forEach((id) => {
            const n = model.nodes.get(id);
            if (!n) return;
            lines.push('    '.repeat(Math.max(0, n.depth - base)) + '- ' + n.name
                + (n.code ? ' [' + n.code + ']' : '') + ' (' + n.uid + ')' + (n.qty > 1 ? ' x' + n.qty : ''));
        });
        return lines.join('\n');
    }
    // ------------------------------------------------------------


    // FUNCTION | Copy List: a Group's Members, One a Line
    // ------------------------------------------------------------
    function Na__DlAotModel__ListText(model, title, uids) {
        const lines = [title + ' (' + uids.length + ')'];
        uids.forEach((uid) => {
            const n = model.nodes.get(uid);
            if (n) lines.push('- ' + n.name + (n.code ? ' [' + n.code + ']' : '') + ' (' + n.uid + ')' + (n.matFace ? ' | ' + n.matFace : ''));
        });
        return lines.join('\n');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Outliner's Model
    // ------------------------------------------------------------
    export {
        Na__DlAotModel__GROUP_MODES,
        Na__DlAotModel__Tier,
        Na__DlAotModel__Build,
        Na__DlAotModel__RunAudit,
        Na__DlAotModel__Ancestors,
        Na__DlAotModel__PathText,
        Na__DlAotModel__Descendants,
        Na__DlAotModel__Groups,
        Na__DlAotModel__Describe,
        Na__DlAotModel__DetailsText,
        Na__DlAotModel__DetailsJson,
        Na__DlAotModel__BranchText,
        Na__DlAotModel__ListText
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
