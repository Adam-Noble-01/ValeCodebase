/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | LINEWORK STORE
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__LineworkStore__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - LineworkStore
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Keep rendered linework in the project file, and know when it is stale
   CREATED    : 07-Aug-2026

   DESCRIPTION:
   - Turns the in-memory result cache into a block that lives in the project JSON,
     and turns it back again when the project is opened.
   - So a lantern rendered on Tuesday still has its linework on Thursday, on a
     different machine, without anybody pressing anything.

   ---------------------------------------------------------------------------

   WHY THIS BLOCK CARRIES A FINGERPRINT

   Stored linework is only worth having if it can be trusted, and linework that has
   outlived its geometry is worse than none: it looks authoritative and it is wrong.

   So the block records a fingerprint of the lantern it was produced from. On load
   the fingerprint is recomputed from the lantern in hand and compared. Match, and
   the linework is restored and shown. Differ, and it is ignored - the drawing shows
   nothing and the button offers a fresh render, exactly as if the file had never
   held any.

   The fingerprint covers the same blocks the in-memory cache key covers, so a change
   that would have discarded the cache mid-session also discards it across sessions.
   Sheet layout, notes and identity are excluded, which is what lets someone reopen a
   project, move a view on the sheet and still have their linework.

   ---------------------------------------------------------------------------

   ON THE SHAPE OF WHAT IS WRITTEN

   Plain numbers in plain arrays, four per segment, in drawing millimetres. Not
   packed, not encoded, not compressed - because the point of putting this in the
   project file is that something OTHER than this module can read it later, and the
   next script to want these coordinates should not have to find this file first to
   learn how to unpack them.

   The cost of that choice is size: a fully rendered lantern adds a few hundred
   kilobytes to a project. Coordinates are rounded to the same precision the SVG
   layer draws at, which is what keeps it to a few hundred rather than a few
   thousand - full double precision would roughly treble the figure and not change
   a single pixel of any drawing.

   ---------------------------------------------------------------------------

   PUBLIC API:
       BlockName()                                  -> the project block key
       Fingerprint(stageKey)                        -> short stable string
                                                       (of the LANTERN only - see
                                                       MODEL_BUILD_TOKEN for the
                                                       half it cannot cover)
       Serialise(entries, meta)                     -> block object
       Deserialise(block, fingerprint)              -> [{ ViewKey, Segments }] or []
       DescribeBlock(block)                         -> one line for logs

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   16-Dec-2026 - Version 0.10.29 - MODEL_BUILD_TOKEN bumped to v16: jack rafter
                 aluminium cores (45_2011) meeting hips take a vertical compound
                 plumb-mitre cut flush against the 48_2001 hip core vertical
                 side web (6 mm off hip line); stopped glaze bar cores under
                 roof vents extend +26 mm up-slope over the 44_2006 front lip to
                 butt its upright web, and 44_2006 left/right end extensions
                 step cleanly around the flanking glaze bar glazing wings.
   16-Dec-2026 - Version 0.10.27 - MODEL_BUILD_TOKEN bumped to v13: aluminium
                 glaze bar cores (45_2011) meeting the ridge take a vertical
                 plumb cut against the ridge core web / ridge end, the hip and
                 ridge aluminium cores (48_2001 / 47_2001) plumb-mitre together
                 at the convergence centreline, and the roof vent kerb cill
                 weather bar (44_2006) extends with notched ends to the flanking
                 rafter webs in mill finish aluminium. Every stored drawing
                 renders again under the new token.
   11-Dec-2026 - Version 0.10.23 - MODEL_BUILD_TOKEN bumped to v12: the spire
                 finial (50_2001) obsolete -30..+30 mm mounting spigot was
                 removed and its geometry raised by 70 mm so its base seats
                 flat at local Z 100 mm on top of the ridge end cap (matching
                 the ball finial 50_1001). Every stored drawing with a spire
                 finial renders again under the new token.
   09-Dec-2026 - Version 0.10.22 - MODEL_BUILD_TOKEN bumped to v11: every vent edge
                 sits on a bar (D37), the two hip apex cowls are made identical
                 (D39, up to 1.5 mm at every pitch, 22.5 included), and an ETR
                 vent's drawing is posed shut by the runtime's rig (D42), so 15 of
                 its 16 push-chain links are no longer drawn. It also covers the
                 ridge lead built as runs over each vent (D38, landed 02:34:29).
   09-Dec-2026 - Version 0.10.21 - MODEL_BUILD_TOKEN bumped to v10: the ridge and
                 hips hold their heights at every pitch (D28, D35, D36), so every
                 lantern away from 22.5 draws its ridge and hips differently under
                 the same stage key, and every stored drawing renders again. The
                 same bump covers the stage sampler's fix in this version: a
                 vent's sash panes no longer draw a second time at the vent's
                 own origin, so every stored drawing with vents was wrong.
   08-Dec-2026 - Version 0.10.19 - MODEL_BUILD_TOKEN bumped to v9: the roof vents
                 are staged, so a lantern with an opener chosen draws differently
                 under the same stage key, and every stored drawing renders again.
   04-Dec-2026 - Version 0.10.7 - MODEL_BUILD_TOKEN bumped to v8 with no change to
                 the staged geometry, so every stored drawing renders again once
                 and any drawing v0.10.6 stored under the wrong key is replaced.

   ============================================================================= */

// =============================================================================
// REGION | Projected Edges Linework Store Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Block Identity
    // ------------------------------------------------------------
    // Named in the application's lantern block convention so the schema normaliser
    // treats it like any other recorded block. SchemaVersion is written into every
    // block so that a later change of shape can be recognised rather than guessed
    // at: a reader that does not know the version it finds should ignore the block
    // and let the user render again, which costs a second and is always safe.
    const BLOCK_NAME      =  'Lantern__ProjectedLinework__Data';
    const SCHEMA_VERSION  =  1;
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Staged Model Build Token
    // ------------------------------------------------------------
    // WHAT THE FINGERPRINT CANNOT SEE
    //
    // The fingerprint below is taken over the LANTERN. It catches a shape that has
    // changed and it is exactly right for that. What it cannot catch is the MODEL
    // BUILD changing underneath an unchanged lantern - a mesh builder added to the
    // stage, a part's geometry corrected, an asset re-exported. The lantern is
    // untouched, so the fingerprint still matches, so a render made before the
    // change is restored on load and quietly shown as current.
    //
    // That is not hypothetical. The ridge end cap was added to the staged model on
    // 20-Aug-2026 and every project on disk carried a stored render made minutes
    // earlier without it. The drawings came back missing a part that was plainly
    // there in 3D, with nothing on screen or in the console to say why - which is
    // the worst kind of wrong, because the picture looks finished.
    //
    // BUMP THIS whenever the geometry ProjectedEdges stages changes: a builder
    // added to or removed from ModelStage, a part's shape corrected, a component
    // asset replaced. Every stored block then reads as belonging to an older model
    // and is re-rendered rather than restored. Bumping needlessly costs one render;
    // not bumping when it was needed costs a wrong drawing nobody questions.
    //
    // 20-Oct-2026 (v0.9.0): the glass is now cut into panels between the bars and
    // hips, stopping short of the eaves upstand with the top pane run on, rather
    // than one slab per slope through every member.
    // 26-Nov-2026 (v0.10.3): hip eaves corners are now built out flush to both
    // outer glazing eaves lines with V-mitred blocking, a 12mm plywood end cap
    // board and a watertight sealed 2mm lead flashing envelope, and dressed 2mm
    // lead apex cowls are staged at every hip apex junction.
    // 04-Dec-2026 (v0.10.7): the staged geometry is UNCHANGED. Bumped to clear
    // stored drawings that may be wrong: v0.10.6 could draw the previous shape
    // under the new shape's key and store it under the new shape's fingerprint
    // (see CaptureText in the Pipeline), and a block like that matches its lantern
    // and would be restored for ever. v0.10.6 had not reached the live server
    // (04-Dec-2026), so only projects edited on a development PC running it can
    // hold one. The cost is one render per stored lantern, the first time each
    // project is opened.
    // 08-Dec-2026 (v0.10.19): the Detail Library's roof vents are staged, shut and
    // without their seals and foam strips (R14). A lantern saved since v0.10.14
    // with an opener chosen keeps its stage key but now gains vents, and its
    // shortened panes and cut bars, so its stored drawing is no longer the
    // lantern. Lanterns without vents draw as before and render once again.
    // 09-Dec-2026 (v0.10.21, D28, D35, D36): the ridge and hip blocking and lead
    // hold their heights over the bar datum at every pitch, the hip sections are
    // cut at the true backing angle, and the ridge beam's top is backed to the
    // glass from about 36.8 degrees. Every pitch but 22.5 draws its ridge and hips
    // differently under the same stage key; at 22.5 every mesh is unchanged and
    // its drawings simply render once again. Also v0.10.21: the stage sampler
    // refreshes the world matrix of glass too, so a vent's sash panes stop
    // drawing a second time at the vent's own origin.
    // 09-Dec-2026 (v0.10.22, D37, D39, D42): every vent edge sits on a bar, so a
    // vented face's block bar moves to the vent's edge (Mode01) or a bar is added
    // there (Mode02); the two hip apex cowls are made identical by a centred
    // section table, moving each by up to 1.5 mm at every pitch, 22.5 included,
    // so lanterns without vents render once again too. Also: an ETR vent's
    // drawing is posed shut by the runtime's rig, so 15 of its 16 push-chain
    // links (up to 94 mm behind the motor casing) are no longer drawn. And the
    // ridge lead is built as runs, cut over each vent (D38, landed before this).
    // 11-Dec-2026 (v0.10.23): the spire finial (50_2001) obsolete -30..+30 mm
    // spigot was removed and its body raised by 70 mm so it seats flat at local
    // Z 100 mm on top of the ridge end cap (47_1011 / 47_1012), matching 50_1001.
    // Every stored drawing of a spire lantern renders again.
    // 16-Dec-2026 (v0.10.27): aluminium glaze bar cores (45_2011) meeting the
    // ridge take a vertical plumb cut against the ridge core web / ridge end,
    // hip and ridge cores (48_2001 / 47_2001) plumb-mitre at the convergence
    // centreline, and the vent kerb cill weather bar (44_2006) extends with
    // notched ends to the flanking rafter webs. Every stored drawing renders again.
    // 16-Dec-2026 (v0.10.29): jack rafter aluminium cores (45_2011) meeting hips
    // take a vertical compound plumb-mitre cut flush onto the 48_2001 hip core
    // side web (6 mm off hip line), stopped glaze bar cores under roof vents
    // extend +26 mm up-slope over 44_2006's front glazing lip to butt flush
    // against its upright web, and 44_2006's left/right end extensions step
    // cleanly around the flanking glaze bar wings (v = 5.05..33.5 tongue over
    // the 19.5 mm wing). Every stored drawing renders again.
    const MODEL_BUILD_TOKEN  =  '2026-12-16-jack-rafter-hip-plumb-cut-v16';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Stored Precision
    // ------------------------------------------------------------
    // Two decimal places of a millimetre, matching the SVG layer's own rounding.
    // Storing more would be storing digits that provably never reach a drawing.
    const STORED_DECIMALS  =  2;
    const STORED_FACTOR    =  Math.pow(10, STORED_DECIMALS);
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Identity and Fingerprinting
// -----------------------------------------------------------------------------

    // FUNCTION | The Project Block This Module Owns
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__LineworkStore__BlockName() {
        return BLOCK_NAME;
    }
    // ------------------------------------------------------------


    // FUNCTION | Reduce a Stage Key to a Short Stable String
    // ------------------------------------------------------------
    // FNV-1a over the serialised lantern. Not a cryptographic hash and not trying to
    // be: it is guarding against a lantern having changed, not against somebody
    // forging one, and the failure it must avoid is a FALSE MATCH.
    //
    // Length is included alongside the hash for that reason. Two different lanterns
    // colliding on a 32 bit hash is around a one in four billion event; colliding on
    // the hash AND the exact serialised length is not something that happens by
    // accident, and the cost of the extra safety is eight characters.
    export function VghLantern__ProjectedEdges__LineworkStore__Fingerprint(stageKey) {
        if (typeof stageKey !== 'string' || stageKey.length === 0) return null;

        let hash  =  0x811c9dc5;
        for (let i = 0; i < stageKey.length; i++) {
            hash  ^=  stageKey.charCodeAt(i);
            hash   =  Math.imul(hash, 0x01000193) >>> 0;
        }

        return hash.toString(16).padStart(8, '0') + '-' + stageKey.length.toString(16);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Writing
// -----------------------------------------------------------------------------

    // SUB HELPER FUNCTION | Round One Segment Buffer for Storage
    // ------------------------------------------------------------
    function VghLantern__ProjectedEdges__LineworkStore__RoundBuffer(segments) {
        const out  =  new Array(segments.length);

        for (let i = 0; i < segments.length; i++) {
            out[i]  =  Math.round(segments[i] * STORED_FACTOR) / STORED_FACTOR;
        }

        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Project Block From Rendered Results
    // ------------------------------------------------------------
    // entries is [{ ViewKey, Segments }]. meta carries whatever the caller knows
    // about the render that produced them; everything in it is recorded, because
    // the whole reason this block has a meta section is that a script written next
    // year should be able to work out where these numbers came from without asking
    // anybody.
    export function VghLantern__ProjectedEdges__LineworkStore__Serialise(entries, meta, limits) {
        const bounds  =  limits || {};
        const views   =  {};
        let   total   =  0;
        let   refused =  0;

        entries.forEach(function(entry) {
            if (!entry || !entry.Segments || entry.Segments.length < 4) return;

            const count  =  Math.floor(entry.Segments.length / 4);

            // A view too big to store is skipped rather than truncated. Half a
            // drawing restored next session would look like linework that had lost
            // detail, which is a worse answer than none: this way the button simply
            // offers a render, which is honest and takes a second.
            if (typeof bounds.MaxSegmentsPerView === 'number' && count > bounds.MaxSegmentsPerView) {
                console.warn('[VghLantern ProjectedEdges] ' + entry.ViewKey + ' has ' + count +
                             ' segments, over the ' + bounds.MaxSegmentsPerView +
                             ' storage ceiling. It will not be saved with the project.');
                refused++;
                return;
            }

            total  +=  count;

            views[entry.ViewKey]  =  {
                SegmentCount : count,
                Coordinates  : VghLantern__ProjectedEdges__LineworkStore__RoundBuffer(entry.Segments)
            };
        });

        if (Object.keys(views).length === 0) return null;

        const stamp  =  new Date();

        const block  =  {
            Meta : {
                Description         : 'Projected 3D linework, rendered from the solid model and stored so it survives between sessions. Coordinates are drawing millimetres in Env2d space (x right, y DOWN), four numbers per segment: x0, y0, x1, y1. They are already in the space the 2D viewports draw in, so they need no fitting, scaling or centring. Ignore this block entirely if LanternFingerprint does not match the lantern you are holding: the linework belongs to a shape that has since changed.',
                SchemaVersion       : SCHEMA_VERSION,
                ModelBuildToken     : MODEL_BUILD_TOKEN,
                RenderedAtIso       : stamp.toISOString(),
                RenderedAtEpochMs   : stamp.getTime(),
                RenderedAtLocal     : stamp.toString(),
                RenderedBy          : (meta && meta.RenderedBy)  || 'unknown',
                AppVersion          : (meta && meta.AppVersion)  || 'unknown',
                Backend             : (meta && meta.Backend)     || 'unknown',
                LanternFingerprint  : (meta && meta.Fingerprint) || null,
                CoordinateSpace     : 'Env2d drawing millimetres, y down',
                CoordinateOrder     : 'x0, y0, x1, y1',
                CoordinateDecimals  : STORED_DECIMALS,
                ViewCount           : Object.keys(views).length,
                ViewsRefused        : refused,
                SegmentCount        : total
            },
            Views : views
        };

        // Measured rather than estimated, because the ceiling exists to protect a
        // real localStorage quota and a guess would either waste the allowance or
        // blow through it. Serialising twice costs a few milliseconds once per
        // render, against a save that fails for the whole project.
        if (typeof bounds.MaxKilobytes === 'number') {
            const kilobytes  =  JSON.stringify(block).length / 1024;

            if (kilobytes > bounds.MaxKilobytes) {
                console.warn('[VghLantern ProjectedEdges] Rendered linework is ' + Math.round(kilobytes) +
                             ' kB, over the ' + bounds.MaxKilobytes + ' kB storage ceiling. ' +
                             'It stays on screen but will not be saved with the project.');
                return null;
            }

            block.Meta.ApproximateKilobytes  =  Math.round(kilobytes);
        }

        return block;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reading
// -----------------------------------------------------------------------------

    // FUNCTION | Recover Rendered Linework From a Project Block
    // ------------------------------------------------------------
    // Returns an empty list rather than throwing for every reason it might decline:
    // no block, a schema it does not recognise, or a fingerprint belonging to a
    // different shape. In all three cases the correct behaviour is identical - show
    // nothing and let the user render - so they are not worth distinguishing to the
    // caller, only to the console.
    export function VghLantern__ProjectedEdges__LineworkStore__Deserialise(block, fingerprint) {
        if (!block || !block.Meta || !block.Views) return [];

        if (block.Meta.SchemaVersion !== SCHEMA_VERSION) {
            console.info('[VghLantern ProjectedEdges] Stored linework is schema v' + block.Meta.SchemaVersion +
                         ' and this build reads v' + SCHEMA_VERSION + '. Ignoring it; render again to replace it.');
            return [];
        }

        // A block written before the staged model last changed shape. The lantern
        // may be identical and its fingerprint may match perfectly; the MODEL it
        // was projected from is not the one this build stages, so the linework is
        // of a different object. See MODEL_BUILD_TOKEN above.
        if (block.Meta.ModelBuildToken !== MODEL_BUILD_TOKEN) {
            console.info('[VghLantern ProjectedEdges] Stored linework was projected from model build "'
                         + (block.Meta.ModelBuildToken || 'untokened') + '" and this build stages "'
                         + MODEL_BUILD_TOKEN + '". Ignoring it; render again to replace it.');
            return [];
        }

        if (!fingerprint || block.Meta.LanternFingerprint !== fingerprint) {
            console.info('[VghLantern ProjectedEdges] Stored linework belongs to an earlier shape of this lantern. Ignoring it.');
            return [];
        }

        const recovered  =  [];

        Object.keys(block.Views).forEach(function(viewKey) {
            const view  =  block.Views[viewKey];
            if (!view || !Array.isArray(view.Coordinates)) return;

            const usable  =  Math.floor(view.Coordinates.length / 4) * 4;
            if (usable < 4) return;

            const segments  =  new Float32Array(usable);
            for (let i = 0; i < usable; i++) segments[i]  =  view.Coordinates[i];

            recovered.push({ ViewKey : viewKey, Segments : segments });
        });

        return recovered;
    }
    // ------------------------------------------------------------


    // FUNCTION | Describe a Stored Block in One Line
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__LineworkStore__DescribeBlock(block) {
        if (!block || !block.Meta) return 'no stored linework';

        return block.Meta.ViewCount + ' view(s), ' +
               block.Meta.SegmentCount + ' segments, rendered ' +
               block.Meta.RenderedAtIso + ' by ' + block.Meta.RenderedBy +
               ' [' + block.Meta.Backend + ']';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
