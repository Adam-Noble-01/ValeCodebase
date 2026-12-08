// =============================================================================
// VALEVISION DETAIL LIBRARY - NODE TEST FIXTURE: A BUNDLE READ FROM DISK
// =============================================================================
//
// FILE    : Na__DetailLibrary__BundleFromDisk__.mjs
// PURPOSE : Builds the same { tier, detailId, record, assets, itemMeta } bundle
//           the API's GET /api/library/bundle/<id> returns (full, not lean),
//           straight from the Object Library on disk, so the runtime's Node
//           tests need no server. The asset set follows the API's assembly
//           rule: Item__UniqueRefs + node refs + Configurator bar and extra
//           refs (+ every Configurator__OpenerAssetRefs list).
// CREATED : 08-Dec-2026 (Detail Library v0.7.16, the SSOT shared runtime)
//
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE    = path.dirname(fileURLToPath(import.meta.url));
const LIB_DIR = path.resolve(HERE, '..', '10__ObjectLibrary__ValeStandards');

function readJson(p) {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
}

let indexCache = null;
function itemsById() {
    if (!indexCache) {
        const idx = readJson(path.join(LIB_DIR, 'ObjectLibrary__MasterIndex__.json'));
        indexCache = new Map();
        (idx.ObjectLibrary__MasterIndex__Items || []).forEach((it) => {
            if (it && it.Item__ValeId) indexCache.set(it.Item__ValeId, it);
        });
    }
    return indexCache;
}

export function Na__DlTest__ListAssemblyIds() {
    return Array.from(itemsById().values())
        .filter((it) => it.Item__Tier === 'assembly')
        .map((it) => it.Item__ValeId);
}

export function Na__DlTest__BundleFromDisk(valeId) {
    const items = itemsById();
    const item  = items.get(valeId);
    if (!item) throw new Error('No master index item ' + valeId);
    const record = readJson(path.join(LIB_DIR, item.Item__DataPath));
    const tier   = item.Item__Tier;
    const assets = {};

    if (tier === 'component' || tier === 'product' || tier === 'profile') {
        assets[valeId] = record;
    } else if (tier === 'assembly') {
        const nodes    = record.DetailAssembly__Record__Nodes || [];
        const nodeRefs = nodes.map((n) => n && n.Node__RefValeId).filter(Boolean);
        const cfg      = record.DetailAssembly__Record__Configurator || {};
        const extra    = ['Configurator__VerticalBarRefId', 'Configurator__HorizontalBarRefId'].map((k) => cfg[k]).filter(Boolean);
        (cfg.Configurator__ExtraAssetRefs || []).forEach((r) => { if (typeof r === 'string' && r) extra.push(r); });
        const openerRefs = cfg.Configurator__OpenerAssetRefs || {};
        Object.keys(openerRefs).forEach((k) => {
            (Array.isArray(openerRefs[k]) ? openerRefs[k] : []).forEach((r) => { if (typeof r === 'string' && r) extra.push(r); });
        });
        const all = new Set([].concat(item.Item__UniqueRefs || [], nodeRefs, extra));
        Array.from(all).sort().forEach((refId) => {
            const ref = items.get(refId);
            if (ref) assets[refId] = readJson(path.join(LIB_DIR, ref.Item__DataPath));
        });
    }

    return {
        ok          : true,
        clientMode  : false,
        detailId    : valeId,
        tier        : tier,
        customDemo  : null,
        itemMeta    : item,
        record      : record,
        assets      : assets,
        resources   : [],
        sourceFiles : []
    };
}
