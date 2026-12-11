// =============================================================================
// VALEVISION 3D MCP - THE APP'S OWN SUMS FOR A PROJECT'S ANNOTATIONS, IN NODE
// =============================================================================
//
// FILE       : Na__ValeVisionMcp__AnnotationsSums__.mjs
// PURPOSE    : Lay a project's Annotations__SceneData over the app's defaults, make any changes
//              asked for with the app's own functions, and say what each note and volume is
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - NO COPY OF THE SUMS. It imports the app's Na__Annotations__SceneData__.js (lay over the
//   defaults, next uid, a note, a volume, a style made tidy, what a client is sent) and
//   Na__Annotations__VolumeMaths__.js (the box, a face pushed or pulled, the world grid). So a
//   volume drawn here is exactly the volume the page's Draw Volume tool would save.
// - A VOLUME IS GIVEN EITHER WAY: min_mm and max_mm, its two opposite corners, or corner_mm and
//   size_mm. A push or pull names a face (Top, Bottom, Left, Right, Front, Back) and how far, out
//   positive, as the page's Push/Pull does.
// - OFF THE GRID IS SAID, NOT REFUSED: the page's tools land on the 5 mm world grid unless
//   Control snaps to a vertex, so an agent may place to the mm too. Each volume says onGrid.
//
// INPUT, on stdin:  { "sceneData": {...} | null, "appDir": "...", "ops": {...} | null }
// OUTPUT, on stdout: { "normalised": {...}, "notes": [...], "volumes": [...], "made": [...], "client": {...} }
// A REFUSAL, on stderr as one JSON line { "error", "hint" }, exit code 2.
//
// FRAMES:
// - Every point is integer mm in three.js axes, Y up, as saved: X left to right, Z towards the
//   viewer of a front view. Sizes are [X, Y, Z].
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build, after Na__ValeVisionMcp__FurnishingsSums__.mjs.
//
// =============================================================================

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';


// -----------------------------------------------------------------------------
// REGION | The App's Own Modules
// -----------------------------------------------------------------------------

const input  = JSON.parse(readFileSync(0, 'utf8'));
const annDir = join(input.appDir, '02__Src__AppModules', '18__System__Annotations');
const url    = (...parts) => pathToFileURL(join(annDir, ...parts)).href;

function Na__AnnSums__Refuse(error, hint) {
    process.stderr.write(JSON.stringify({ error, hint : hint || null }) + '\n');
    process.exit(2);
}

const Data = await import(url('02__Core__Data', 'Na__Annotations__SceneData__.js'));
const Box  = await import(url('02__Core__Data', 'Na__Annotations__VolumeMaths__.js'));

const config  = JSON.parse(readFileSync(join(annDir, 'Na__Annotations__AppConfig__.json'), 'utf8'));
const tools   = config.Annotations__ModellingTools__Config;
const styles  = config.Annotations__VolumeStyle__Config;
const limits  = config.Annotations__Notes__Config;
const gridMm  = tools.Annotations__ModellingTools__GridMm;
const leastMm = tools.Annotations__ModellingTools__MinSizeMm;
const scene   = Data.Na__AnnData__Normalise(input.sceneData || {}, config);
const notes   = scene[Data.Na__AnnData__K_NOTES];
const volumes = scene[Data.Na__AnnData__K_VOLUMES];
const ops     = input.ops || null;
const made    = [];

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reading What Was Asked
// -----------------------------------------------------------------------------

function Na__AnnSums__Mm(values, what) {
    if (!Array.isArray(values) || values.length !== 3 || !values.every(Number.isFinite)) {
        Na__AnnSums__Refuse(what + ' must be three numbers, in mm.', 'Three.js axes, Y up: [x, y, z].');
    }
    return values.map((value) => Math.round(value));
}

function Na__AnnSums__Note(uid) {
    const note = Data.Na__AnnData__FindNote(scene, uid);
    if (!note) Na__AnnSums__Refuse('There is no note ' + uid + '.', 'It has: ' + (notes.map((row) => row.Annotations__Note__Uid).join(', ') || 'none') + '.');
    return note;
}

function Na__AnnSums__Volume(uid) {
    const volume = Data.Na__AnnData__FindVolume(scene, uid);
    if (!volume) Na__AnnSums__Refuse('There is no volume ' + uid + '.', 'It has: ' + (volumes.map((row) => row.Annotations__Volume__Uid).join(', ') || 'none') + '.');
    return volume;
}

function Na__AnnSums__Kind(key) {
    const kinds = Data.Na__AnnData__NoteKinds(config);
    const found = kinds.find((row) => row.key.toLowerCase() === String(key).toLowerCase() || row.label.toLowerCase() === String(key).toLowerCase());
    if (!found) Na__AnnSums__Refuse('There is no kind of note called ' + key + '.', 'The kinds are: ' + kinds.map((row) => row.key).join(', ') + '.');
    return found;
}

// A STYLE AS AN AGENT GIVES IT | A preset's name, plain words for each part, or both: the parts win
function Na__AnnSums__Style(row, base) {
    const style = Object.assign({}, base || {});
    if (row.preset !== undefined) {
        const preset = styles.Annotations__VolumeStyle__Presets.find((one) => one.Preset__Label.toLowerCase() === String(row.preset).toLowerCase());
        if (!preset) Na__AnnSums__Refuse('There is no style preset called ' + row.preset + '.', 'The presets are: ' + styles.Annotations__VolumeStyle__Presets.map((one) => one.Preset__Label).join(', ') + '.');
        Object.assign(style, preset.Preset__Style);
    }
    const given = row.style || {};
    const words = {
        edge_colour          : 'Annotations__Style__EdgeColour',
        edge_line            : 'Annotations__Style__EdgeLine',
        edge_width_px        : 'Annotations__Style__EdgeWidthPx',
        face_colour          : 'Annotations__Style__FaceColour',
        face_opacity_percent : 'Annotations__Style__FaceOpacityPercent'
    };
    Object.keys(given).forEach((key) => {
        if (!words[key]) Na__AnnSums__Refuse('A style has no ' + key + '.', 'It has: ' + Object.keys(words).join(', ') + '.');
        if (key === 'edge_line' && !styles.Annotations__VolumeStyle__EdgeLines.some((line) => line.toLowerCase() === String(given[key]).toLowerCase())) {
            Na__AnnSums__Refuse('An edge line cannot be ' + given[key] + '.', 'It is one of: ' + styles.Annotations__VolumeStyle__EdgeLines.join(', ') + '.');
        }
        if (/colour$/.test(key) && !/^#[0-9a-f]{6}$/i.test(String(given[key]))) {
            Na__AnnSums__Refuse('A colour is six hex digits, such as #d9281c: ' + given[key] + ' is not.', null);
        }
        style[words[key]] = given[key];
    });
    return Data.Na__AnnData__TidyStyle(style, config);
}

// A BOX AS AN AGENT GIVES IT | Two corners, or one corner and a size
function Na__AnnSums__BoxOf(row, what) {
    let box = null;
    if (row.min_mm !== undefined || row.max_mm !== undefined) {
        if (row.min_mm === undefined || row.max_mm === undefined) Na__AnnSums__Refuse(what + ' needs both min_mm and max_mm.', 'Or corner_mm with size_mm.');
        box = Box.Na__AnnBox__FromCorners(Na__AnnSums__Mm(row.min_mm, 'min_mm'), Na__AnnSums__Mm(row.max_mm, 'max_mm'));
    } else if (row.corner_mm !== undefined || row.size_mm !== undefined) {
        if (row.corner_mm === undefined || row.size_mm === undefined) Na__AnnSums__Refuse(what + ' needs both corner_mm and size_mm.', 'Or min_mm with max_mm.');
        const corner = Na__AnnSums__Mm(row.corner_mm, 'corner_mm'), size = Na__AnnSums__Mm(row.size_mm, 'size_mm');
        box = Box.Na__AnnBox__FromCorners(corner, [corner[0] + size[0], corner[1] + size[1], corner[2] + size[2]]);
    }
    if (box && !Box.Na__AnnBox__IsSolid(box, leastMm)) {
        Na__AnnSums__Refuse(what + ' would be thinner than ' + leastMm + ' mm on a side: ' + Box.Na__AnnBox__Size(box).join(' x ') + ' mm.', 'Every side is at least ' + leastMm + ' mm.');
    }
    return box;
}

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Changing
// -----------------------------------------------------------------------------

if (ops) {
    if (ops.show_by_default !== undefined) scene.Annotations__SceneData__ShowByDefault = ops.show_by_default === true;

    (ops.remove || []).forEach((uid) => {
        const list = String(uid).charAt(0) === 'N' ? notes : volumes;
        const key  = list === notes ? 'Annotations__Note__Uid' : 'Annotations__Volume__Uid';
        const at   = list.findIndex((row) => row[key] === uid);
        if (at === -1) Na__AnnSums__Refuse('There is no note or volume ' + uid + ' to remove.', 'It has: ' + notes.concat(volumes).map((row) => row.Annotations__Note__Uid || row.Annotations__Volume__Uid).join(', ') + '.');
        list.splice(at, 1);
    });

    (ops.change_notes || []).forEach((row) => {
        const note = Na__AnnSums__Note(row.uid);
        if (row.kind !== undefined) note.Annotations__Note__Kind = Na__AnnSums__Kind(row.kind).key;
        if (row.title !== undefined) note.Annotations__Note__Title = String(row.title).slice(0, limits.Annotations__Notes__MaxTitleLength);
        if (row.text !== undefined) note.Annotations__Note__Text = String(row.text).slice(0, limits.Annotations__Notes__MaxTextLength);
        if (row.anchor_mm !== undefined) note.Annotations__Note__AnchorMm = Na__AnnSums__Mm(row.anchor_mm, 'anchor_mm');
        if (row.label_mm !== undefined) note.Annotations__Note__LabelMm = Na__AnnSums__Mm(row.label_mm, 'label_mm');
        if (row.client_visible !== undefined) note.Annotations__Note__ClientVisible = row.client_visible === true;
    });

    (ops.add_notes || []).forEach((row) => {
        if (row.anchor_mm === undefined) Na__AnnSums__Refuse('A new note needs anchor_mm: the point of the model it is about.', 'vv3d_probe_surface finds a point on the model.');
        const text = String(row.text || '');
        if (text.length > limits.Annotations__Notes__MaxTextLength) Na__AnnSums__Refuse('A note holds ' + limits.Annotations__Notes__MaxTextLength + ' characters: this is ' + text.length + '.', null);
        const note = Data.Na__AnnData__NewNote(scene, config, {
            kind          : row.kind === undefined ? undefined : Na__AnnSums__Kind(row.kind).key,
            title         : row.title,
            text,
            anchorMm      : Na__AnnSums__Mm(row.anchor_mm, 'anchor_mm'),
            labelMm       : row.label_mm === undefined ? undefined : Na__AnnSums__Mm(row.label_mm, 'label_mm'),
            clientVisible : row.client_visible
        });
        notes.push(note);
        made.push(note.Annotations__Note__Uid);
    });

    (ops.change_volumes || []).forEach((row) => {
        const volume = Na__AnnSums__Volume(row.uid);
        if (row.name !== undefined) volume.Annotations__Volume__Name = String(row.name).slice(0, 80);
        const box = Na__AnnSums__BoxOf(row, 'Volume ' + row.uid);
        if (box) Data.Na__AnnData__SetBox(volume, box);
        (Array.isArray(row.push_pull) ? row.push_pull : (row.push_pull ? [row.push_pull] : [])).forEach((push) => {
            const face = Box.Na__AnnBox__FaceFromName(push.face);
            if (!face) Na__AnnSums__Refuse('A volume has no ' + push.face + ' face.', 'Its faces are Top, Bottom, Left, Right, Front and Back.');
            if (!Number.isFinite(push.distance_mm)) Na__AnnSums__Refuse('A push or pull needs distance_mm: out is positive, in is negative.', null);
            Data.Na__AnnData__SetBox(volume, Box.Na__AnnBox__PushFaceBy(Data.Na__AnnData__BoxOf(volume), face.axis, face.side, Math.round(push.distance_mm), leastMm));
        });
        if (row.style !== undefined || row.preset !== undefined) volume.Annotations__Volume__Style = Na__AnnSums__Style(row, volume.Annotations__Volume__Style);
        if (row.client_visible !== undefined) volume.Annotations__Volume__ClientVisible = row.client_visible === true;
    });

    (ops.add_volumes || []).forEach((row) => {
        const box = Na__AnnSums__BoxOf(row, 'A new volume');
        if (!box) Na__AnnSums__Refuse('A new volume needs min_mm and max_mm, or corner_mm and size_mm.', null);
        const volume = Data.Na__AnnData__NewVolume(scene, config, {
            name          : row.name,
            minMm         : box.min,
            maxMm         : box.max,
            style         : Na__AnnSums__Style(row, null),
            clientVisible : row.client_visible
        });
        volumes.push(volume);
        made.push(volume.Annotations__Volume__Uid);
    });
}

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Saying What Is There
// -----------------------------------------------------------------------------

const onGrid = (point) => point.every((value) => Box.Na__AnnBox__SnapMm(value, gridMm) === value);
const client = Data.Na__AnnData__ForViewer(scene, false);

process.stdout.write(JSON.stringify({
    normalised : scene,
    made,
    notes : notes.map((note) => {
        const kind = Data.Na__AnnData__KindOf(config, note.Annotations__Note__Kind);
        return {
            uid           : note.Annotations__Note__Uid,
            kind          : kind.key,
            kindLabel     : kind.label,
            title         : note.Annotations__Note__Title || '',
            text          : note.Annotations__Note__Text || '',
            anchorMm      : note.Annotations__Note__AnchorMm,
            labelMm       : note.Annotations__Note__LabelMm,
            clientVisible : note.Annotations__Note__ClientVisible !== false
        };
    }),
    volumes : volumes.map((volume) => {
        const box = Data.Na__AnnData__BoxOf(volume);
        return {
            uid           : volume.Annotations__Volume__Uid,
            name          : volume.Annotations__Volume__Name || '',
            minMm         : box.min,
            maxMm         : box.max,
            sizeMm        : Box.Na__AnnBox__Size(box),
            onGrid        : onGrid(box.min) && onGrid(box.max),
            style         : Data.Na__AnnData__TidyStyle(volume.Annotations__Volume__Style, config),
            clientVisible : volume.Annotations__Volume__ClientVisible !== false
        };
    }),
    client : { notes : client.notes.length, volumes : client.volumes.length },
    kinds  : Data.Na__AnnData__NoteKinds(config),
    presets : styles.Annotations__VolumeStyle__Presets.map((preset) => preset.Preset__Label),
    gridMm
}));

// endregion -------------------------------------------------------------------
