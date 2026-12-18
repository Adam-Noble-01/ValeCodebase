// =============================================================================
// VALEVISION3D - FURNISHINGS - THE FURNISHINGS PANEL
// =============================================================================
//
// FILE       : Na__Furnishings__AssetBrowser__.js
// NAMESPACE  : Na__FurnCards
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The panel on the left: Assets (category tabs, search, picture cards to drag onto
//              the model), In This Project (every piece placed) and Changes (who did what)
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - PEOPLE'S PANEL (Na__Entourage__AssetBrowser__.js): one panel as dropdown sections, one open at
//   a time (../../22__System__SceneAssets/Na__SceneAssets__Hub__.js), opened by unfolding
//   Furnishings in Tools & Settings and shut by folding it.
// - CARDS ARE PICTURES, drawn by ValeVision's own whitecard engine when each asset was converted
//   (F05), so a card shows exactly what lands. An asset with no picture yet shows its name alone.
// - CATEGORY TABS ACROSS THE TOP, in the register's order (Lounge, Dining, Kitchen...), each with its
//   graphic (F03, F04); a missing graphic shows the label alone. All shows every category. The panel
//   opens on Furnishings__Panel__DefaultCategory (Outdoor Furniture), or All if that has no pieces.
// - DRAG A CARD ON. Further than the threshold is a drag, and the piece follows the pointer; less is
//   a click, which arms the card for the next click on the model. Pointer events, not HTML drag and
//   drop: the drag runs over a WebGL canvas with its own listeners.
// - WHILE THIS PANEL IS OPEN THE TOOL IS ON THE MODEL: ring on hover, drag to move, the turn handle,
//   right-click. Closed, the model behaves as normal.
// - A PROJECT'S OWN PIN OF EACH ASSET (F06). A newer version in the library changes nothing here
//   until Update to Latest is pressed for that asset, which only an admin is offered.
//
// INTEGRATION:
// - Opened and closed by Tools & Settings > Furnishings (./Na__Furnishings__MenuSection__.js).
// - @delegate: ../../22__System__SceneAssets/Na__SceneAssets__Hub__.js
// - @delegate: ../20__System__Tools/Na__Furnishings__PlaceTool__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Version 0.1.2 (ValeVision3D v2.99.68)
// - Updated selected-piece rotation hint text to match Shift free rotation and
//   the circular ground halo.
//
// 16-Dec-2026 - Version 0.1.1 (ValeVision3D v2.99.67)
// - Added per-piece Visibility Eye toggles beside every row in In This Project and a
//   Hide / Unhide action button on the selected piece, synced with the 3D floating
//   control bar and faded ghost rendering while the panel is open.
//
// 15-Dec-2026 - Version 0.1.0 (ValeVision3D v2.99.51)
// - Switched to shared progressive loading (Na__SceneAssets__ProgressiveFeed__.js)
//   and L1/L2 temporary browser caching (Na__SceneAssets__BrowserCache__.js):
//   loads the first 10 furnishing cards immediately, builds out remaining cards
//   progressively in background chunks, and caches thumbnail blobs in IndexedDB
//   until a new model, app version or library index loads.
//
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__AssetBrowser__.js.
//
// 26-Nov-2026 - Version 0.0.2 (ValeVision3D v2.99.3)
// - Opens on the config's default category (Outdoor Furniture), falling back to All when it has
//   no pieces. All, Lounge and Dining still work.
// - The instruction paragraph under the search is gone: the same words are the tooltip of an (i)
//   beside the search (../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js). The line under the search shows only while a clicked card is armed.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Data and Runtime
    // ------------------------------------------------------------
    import {
        Na__FurnLib__LoadIndex,
        Na__FurnLib__FileUrl,
        Na__FurnLib__IconUrl,
        Na__FurnLib__PinFromRow,
        Na__FurnLib__NewerVersion,
        Na__FurnLib__UpdatePin,
        Na__FurnLib__ResolvePin
    } from '../02__Core__Data/Na__Furnishings__Library__.js';
    import {
        Na__FurnData__WORK_EVENT,
        Na__FurnData__SYSTEM,
        Na__FurnData__Work,
        Na__FurnData__TakeAnswer,
        Na__FurnData__IsDirty,
        Na__FurnData__TidyTurn,
        Na__FurnData__IsHidden
    } from '../02__Core__Data/Na__Furnishings__SceneData__.js';
    import {
        Na__SceneChanges__AddStyles,
        Na__SceneChanges__Icon,
        Na__SceneChanges__CountWaiting,
        Na__SceneChanges__WhoDid,
        Na__SceneChanges__WhoLine,
        Na__SceneChanges__Draw
    } from '../../22__System__SceneAssets/Na__SceneAssets__ChangesPanel__.js';
    import { Na__SceneHub__Create } from '../../22__System__SceneAssets/Na__SceneAssets__Hub__.js';
    import { Na__SceneInfo__Tip } from '../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js';
    import {
        Na__SceneCache__EnsureScope,
        Na__SceneCache__SyncLibrary,
        Na__SceneCache__LibrarySignature,
        Na__SceneCache__GetImageUrlSync,
        Na__SceneCache__GetImageUrl
    } from '../../22__System__SceneAssets/Na__SceneAssets__BrowserCache__.js';
    import { Na__SceneFeed__CreateController } from '../../22__System__SceneAssets/Na__SceneAssets__ProgressiveFeed__.js';
    import { Na__FurnRun__GetSceneData, Na__FurnRun__GetContext, Na__FurnRun__SyncItems } from '../03__System__SceneLayer/Na__Furnishings__Runtime__.js';
    import { Na__FurnLayer__CentreWorld } from '../03__System__SceneLayer/Na__Furnishings__SceneLayer__.js';
    import { Na__RenderLoop__RequestRender } from '../../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Shell and Tool
    // ------------------------------------------------------------
    import {
        Na__FurnShell__REPLACED_EVENT,
        Na__FurnShell__El,
        Na__FurnShell__Button,
        Na__FurnShell__Open,
        Na__FurnShell__Close,
        Na__FurnShell__IsOpen,
        Na__FurnShell__MarkChanged,
        Na__FurnShell__BeforeChange,
        Na__FurnShell__Config,
        Na__FurnShell__Prepare,
        Na__FurnShell__Save,
        Na__FurnShell__AfterReplaced,
        Na__FurnShell__Toast
    } from './Na__Furnishings__PanelShell__.js';
    import {
        Na__FurnTool__Start,
        Na__FurnTool__Stop,
        Na__FurnTool__Select,
        Na__FurnTool__SelectedItem,
        Na__FurnTool__ArmCard,
        Na__FurnTool__ArmedId,
        Na__FurnTool__BeginCardDrag,
        Na__FurnTool__MoveCardDrag,
        Na__FurnTool__EndCardDrag,
        Na__FurnTool__CarrySelected,
        Na__FurnTool__CopySelected,
        Na__FurnTool__TurnSelected,
        Na__FurnTool__RemoveSelected,
        Na__FurnTool__SwapSelected,
        Na__FurnTool__ToggleHidden
    } from '../20__System__Tools/Na__Furnishings__PlaceTool__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Panel, and the Tab That Shows Every Category
    // ------------------------------------------------------------
    const Na__FurnCards__PANEL_ID  = 'naFurnishingsAssetsPanel';
    const Na__FurnCards__CACHE_KEY = 'furnishings';
    const Na__FurnCards__ALL       = 'All';
    // ------------------------------------------------------------

    // MODULE VARIABLES | What the Open Panel Holds
    // ------------------------------------------------------------
    const Na__FurnCards__State = {
        context    : null,
        tab        : 'assets',                                                 // <-- The open section's key, '' with all folded
        hub        : null,
        opening    : null,
        search     : '',
        category   : Na__FurnCards__ALL,
        categories : [],                                                       // <-- The index's, in the register's order
        assets     : [],                                                       // <-- Placeable rows of the index
        cardEls    : new Map(),
        feed       : Na__SceneFeed__CreateController(),                        // <-- Progressive first-10 + background grid builder
        listEl     : null,
        hintEl     : null,
        onlyMine   : false,
        newer      : new Map()                                                 // <-- assetId -> a newer library version, for an admin's Update to Latest
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Asset's Index Row, or Null
    // ------------------------------------------------------------
    function Na__FurnCards__RowOf(assetId) {
        return Na__FurnCards__State.assets.find((row) => row.Asset__Id === assetId) || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Asset's Name: the Library's, the Project's Pin's, or Its Code
    // ------------------------------------------------------------
    function Na__FurnCards__AssetName(assetId) {
        const row = Na__FurnCards__RowOf(assetId);
        if (row) return row.Asset__Name;
        const sceneData = Na__FurnRun__GetSceneData();
        const pin = sceneData && sceneData.Furnishings__SceneData__Assets[assetId];
        return pin && pin.Furnishings__Pin__Name ? pin.Furnishings__Pin__Name : assetId;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Category an Asset Is In, by Its Series
    // ------------------------------------------------------------
    function Na__FurnCards__CategoryOf(assetId) {
        const row = Na__FurnCards__RowOf(assetId);
        if (!row) return '';
        if (row.Asset__Category) return row.Asset__Category;
        const category = Na__FurnCards__State.categories.find((candidate) => (candidate.Category__Series || []).includes(row.Asset__Series));
        return category ? category.Category__Key : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Every Placeable Asset in a Category, or All
    // ------------------------------------------------------------
    function Na__FurnCards__RowsIn(categoryKey) {
        const state = Na__FurnCards__State;
        if (!categoryKey || categoryKey === Na__FurnCards__ALL) return state.assets;
        return state.assets.filter((row) => Na__FurnCards__CategoryOf(row.Asset__Id) === categoryKey);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Asset's Card Picture: the Project's Pinned Version's, or the Library's Latest
    // ------------------------------------------------------------
    function Na__FurnCards__ImageOf(assetId) {
        const sceneData = Na__FurnRun__GetSceneData();
        const pin = (sceneData && sceneData.Furnishings__SceneData__Assets[assetId]) || Na__FurnLib__PinFromRow(Na__FurnCards__RowOf(assetId));
        return pin && pin.Furnishings__Pin__ThumbnailFile ? Na__FurnLib__FileUrl(pin.Furnishings__Pin__ThumbnailFile) : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cache Key for One Furnishing's Thumbnail Image
    // ------------------------------------------------------------
    function Na__FurnCards__ThumbKey(assetId) {
        const sceneData = Na__FurnRun__GetSceneData();
        const pin = (sceneData && sceneData.Furnishings__SceneData__Assets[assetId]) || Na__FurnLib__PinFromRow(Na__FurnCards__RowOf(assetId));
        return assetId + '@' + ((pin && pin.Furnishings__Pin__Version) || '0') + '@' + ((pin && pin.Furnishings__Pin__ThumbnailFile) || '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Picture Element for a Card, or the Name Alone When There Is None
    // ------------------------------------------------------------
    function Na__FurnCards__Picture(assetId, className, preloadedUrl) {
        const rawUrl = Na__FurnCards__ImageOf(assetId);
        const url    = preloadedUrl || Na__SceneCache__GetImageUrlSync(Na__FurnCards__CACHE_KEY, Na__FurnCards__ThumbKey(assetId)) || rawUrl;
        const frame  = Na__FurnShell__El('div', className || 'na-furn-card__picture');
        if (!url) {
            frame.classList.add('na-furn-card__picture--none');
            return frame;
        }
        const image = document.createElement('img');
        image.alt = '';
        image.draggable = false;
        image.loading = 'lazy';
        image.src = url;
        image.addEventListener('error', () => { image.remove(); frame.classList.add('na-furn-card__picture--none'); });
        frame.appendChild(image);
        return frame;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sizes as a Card Says Them: 800 x 825 x 780 mm
    // ------------------------------------------------------------
    function Na__FurnCards__SizeLine(row) {
        return [row.Asset__WidthMm, row.Asset__DepthMm, row.Asset__HeightMm].map((value) => Math.round(value || 0)).join(' x ') + ' mm';
    }
    // ------------------------------------------------------------


    // MODULE CONSTANTS | How to Use the Panel, Said by the (i) Beside the Search
    // ------------------------------------------------------------
    const Na__FurnCards__HOW_TO      = 'Drag a card onto the model, or click a card then click the model. Select any piece for its floating Eye (freeze off), Move and Rotate controls, drag its ring handle to turn it, or right-click to replace or delete.';
    const Na__FurnCards__SVG_EYE_ON  = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const Na__FurnCards__SVG_EYE_OFF = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.6 10.6 0 0 1 12 18.5C5.6 18.5 2 12 2 12a18.8 18.8 0 0 1 5.06-5.94"/><path d="M9.9 5.74A9.8 9.8 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a18.9 18.9 0 0 1-2.67 3.68"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="2.5" y1="2.5" x2="21.5" y2="21.5"/></svg>';
    // ------------------------------------------------------------


    // HELPER FUNCTION | Say What the Model Will Do, Only While a Card Is Armed
    // ------------------------------------------------------------
    // The standing instructions are the (i)'s tooltip (Adam, 26-Nov-2026, the paragraph struck
    // out); the line under the search shows only while a clicked card waits for the model.
    // ------------------------------------------------------------
    function Na__FurnCards__WriteHint() {
        const hint = Na__FurnCards__State.hintEl;
        if (!hint) return;
        const armed = !!Na__FurnTool__ArmedId();
        hint.textContent = armed ? 'Click the model to drop one. Escape or the card again to stop.' : '';
        hint.hidden = !armed;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show Which Card Is Armed
    // ------------------------------------------------------------
    function Na__FurnCards__PaintArmed() {
        const armed = Na__FurnTool__ArmedId();
        Na__FurnCards__State.cardEls.forEach((card, id) => card.classList.toggle('na-veg-card--armed', id === armed));
        Na__FurnCards__WriteHint();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Cards
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Dragging from a Card
    // ------------------------------------------------------------
    function Na__FurnCards__WireCard(card, assetId) {
        card.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            const threshold = Na__FurnShell__Config().Furnishings__DevTools__Config.Furnishings__DevTools__DragThresholdPx;
            const fromX = event.clientX, fromY = event.clientY;
            let dragging = false;
            const onMove = (moved) => {
                if (!dragging && Math.hypot(moved.clientX - fromX, moved.clientY - fromY) >= threshold) {
                    dragging = true;
                    Na__FurnTool__BeginCardDrag(assetId, moved, Na__FurnCards__Picture(assetId, 'na-furn-ghost__picture'));
                } else if (dragging) {
                    Na__FurnTool__MoveCardDrag(moved);
                }
            };
            const onUp = (released) => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                if (dragging) {
                    Na__FurnTool__EndCardDrag(released);
                } else {
                    Na__FurnTool__ArmCard(assetId);
                    Na__FurnCards__PaintArmed();
                }
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Cards the Tab and the Search Leave, Grouped by Category
    // ------------------------------------------------------------
    // Loads the first 10 furnishing cards immediately (caching their thumbnail
    // blobs in L1/L2), then continues building out the remaining cards in chunks.
    // ------------------------------------------------------------
    function Na__FurnCards__DrawMatches(holder) {
        const state = Na__FurnCards__State;
        state.feed.cancel();
        holder.textContent = '';
        state.cardEls.clear();
        if (state.assets.length === 0) {
            holder.appendChild(Na__FurnShell__El('p', 'na-veg-panel__hint', 'No furnishings in the library yet. They arrive as pieces are ported from the core library.'));
            return null;
        }
        const needle = state.search.trim().toLowerCase();
        const rows = Na__FurnCards__RowsIn(state.category).filter((row) => {
            if (!needle) return true;
            return (row.Asset__Name + ' ' + row.Asset__Id + ' ' + (row.Asset__Keywords || []).join(' ')).toLowerCase().includes(needle);
        });
        if (rows.length === 0) {
            holder.appendChild(Na__FurnShell__El('p', 'na-veg-panel__hint', 'No pieces match.'));
            return null;
        }

        // Flatten in category register order so progressive chunks preserve exact grouping
        const ordered = [];
        state.categories.forEach((category) => {
            rows.forEach((row) => {
                if (Na__FurnCards__CategoryOf(row.Asset__Id) === category.Category__Key) {
                    ordered.push({ category, row });
                }
            });
        });

        const ownerWin = (holder.ownerDocument && holder.ownerDocument.defaultView) || window;
        let lastCategoryKey = '';
        let grid = null;

        return state.feed.start({
            items       : ordered,
            ownerWindow : ownerWin,
            prepareItem : async (entry) => {
                const rawUrl = Na__FurnCards__ImageOf(entry.row.Asset__Id);
                if (!rawUrl) return { imageUrl : '' };
                const cachedUrl = await Na__SceneCache__GetImageUrl(
                    Na__FurnCards__CACHE_KEY,
                    Na__FurnCards__ThumbKey(entry.row.Asset__Id),
                    rawUrl
                );
                return { imageUrl : cachedUrl || rawUrl };
            },
            mountItem : (entry, prepared) => {
                if (!holder.isConnected) return;
                const category = entry.category;
                const row      = entry.row;
                if (category.Category__Key !== lastCategoryKey) {
                    holder.appendChild(Na__FurnShell__El('div', 'na-veg-panel__section', category.Category__Label));
                    grid = Na__FurnShell__El('div', 'na-furn-cards');
                    holder.appendChild(grid);
                    lastCategoryKey = category.Category__Key;
                }
                const card = Na__FurnShell__El('div', 'na-veg-card na-furn-card' + (Na__FurnTool__ArmedId() === row.Asset__Id ? ' na-veg-card--armed' : ''));
                card.setAttribute('role', 'button');
                card.dataset.assetId = row.Asset__Id;
                card.title = row.Asset__Name + ' (' + row.Asset__Id + ')';
                card.appendChild(Na__FurnCards__Picture(row.Asset__Id, null, prepared ? prepared.imageUrl : ''));
                card.appendChild(Na__FurnShell__El('div', 'na-veg-card__name', row.Asset__Name));
                card.appendChild(Na__FurnShell__El('div', 'na-veg-card__meta', Na__FurnCards__SizeLine(row)));
                Na__FurnCards__WireCard(card, row.Asset__Id);
                state.cardEls.set(row.Asset__Id, card);
                grid.appendChild(card);
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Panel's Look, from the Config
    // ------------------------------------------------------------
    function Na__FurnCards__PanelConfig() {
        const panel = (Na__FurnShell__Config() || {}).Furnishings__Panel__Config || {};
        return {
            iconsOnly       : panel.Furnishings__Panel__CategoryTabStyle === 'IconsOnly',
            showEmpty       : panel.Furnishings__Panel__ShowEmptyCategories === true,
            defaultCategory : panel.Furnishings__Panel__DefaultCategory || Na__FurnCards__ALL
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Category the Panel Opens On: the Config's, or All When It Has No Tab
    // ------------------------------------------------------------
    // A default with no pieces in the library would have no tab (ShowEmptyCategories false) and
    // open on nothing, so it falls back to All.
    // ------------------------------------------------------------
    function Na__FurnCards__OpeningCategory() {
        const look = Na__FurnCards__PanelConfig();
        const key = look.defaultCategory;
        const known = Na__FurnCards__State.categories.some((category) => category.Category__Key === key);
        if (!known) return Na__FurnCards__ALL;
        if (!look.showEmpty && Na__FurnCards__RowsIn(key).length === 0) return Na__FurnCards__ALL;
        return key;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Category Tabs: All, Then Each Category (With Pieces, Unless Set Otherwise)
    // ------------------------------------------------------------
    // Labelled: a glyph and the label. IconsOnly: the glyph alone, the label its tooltip; a
    // category whose glyph fails to load falls back to its label, so no tab is ever blank.
    // ------------------------------------------------------------
    function Na__FurnCards__Tabs(onPick) {
        const state = Na__FurnCards__State;
        const look = Na__FurnCards__PanelConfig();
        const row = Na__FurnShell__El('div', 'na-furn-tabs' + (look.iconsOnly ? ' na-furn-tabs--icons' : ''));
        const tabs = [{ Category__Key : Na__FurnCards__ALL, Category__Label : 'All', Category__Icon : '' }]
            .concat(state.categories.filter((category) => look.showEmpty || Na__FurnCards__RowsIn(category.Category__Key).length > 0));
        tabs.forEach((category) => {
            const tab = Na__FurnShell__El('button', 'na-furn-tab' + (state.category === category.Category__Key ? ' na-furn-tab--on' : ''));
            tab.type = 'button';
            tab.title = category.Category__Label;
            tab.setAttribute('aria-label', category.Category__Label);
            tab.setAttribute('aria-pressed', String(state.category === category.Category__Key));
            const label = Na__FurnShell__El('span', 'na-furn-tab__label', category.Category__Label);
            if (category.Category__Icon) {
                const icon = document.createElement('img');
                icon.className = 'na-furn-tab__icon';
                icon.alt = '';
                icon.src = Na__FurnLib__IconUrl(category.Category__Icon);
                icon.addEventListener('error', () => {                         // <-- A graphic not drawn yet: the label alone
                    icon.remove();
                    if (look.iconsOnly) tab.appendChild(label);
                });
                tab.appendChild(icon);
            }
            if (!look.iconsOnly || !category.Category__Icon) tab.appendChild(label);
            tab.addEventListener('click', () => onPick(category.Category__Key));
            row.appendChild(tab);
        });
        return row;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Assets Section
    // ------------------------------------------------------------
    function Na__FurnCards__DrawCards() {
        const state = Na__FurnCards__State;
        const holder = state.listEl;
        if (!holder) return;
        holder.textContent = '';
        const matches = Na__FurnShell__El('div', '');

        holder.appendChild(Na__FurnCards__Tabs((key) => {
            state.category = key;
            Na__FurnCards__DrawCards();
        }));
        if (Na__FurnCards__PanelConfig().iconsOnly) {                          // <-- Icons alone: say which category is showing
            const chosen = state.categories.find((category) => category.Category__Key === state.category);
            holder.appendChild(Na__FurnShell__El('div', 'na-furn-tabs__chosen', chosen ? chosen.Category__Label : 'All'));
        }

        const finding = Na__FurnShell__El('div', 'na-veg-row');
        const search = Na__FurnShell__El('input', 'na-veg-field');
        search.type = 'search';
        search.placeholder = 'Search furnishings';
        search.value = state.search;
        search.style.flex = '1 1 auto';
        search.style.width = 'auto';
        search.addEventListener('input', () => {
            state.search = search.value;
            Na__FurnCards__DrawMatches(matches);
        });
        finding.appendChild(search);
        finding.appendChild(Na__SceneInfo__Tip(Na__FurnCards__HOW_TO, 'How to place furnishings'));
        finding.classList.add('na-scene-info-row');
        holder.appendChild(finding);

        state.hintEl = Na__FurnShell__El('p', 'na-veg-panel__hint');
        holder.appendChild(state.hintEl);
        Na__FurnCards__WriteHint();
        holder.appendChild(matches);
        Na__FurnCards__DrawMatches(matches);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | In This Project
// -----------------------------------------------------------------------------

    // FUNCTION | Bring the Selection to the Middle of the View
    // ------------------------------------------------------------
    async function Na__FurnCards__FocusSelected() {
        const item = Na__FurnTool__SelectedItem();
        if (!item) return;
        const dev = Na__FurnShell__Config().Furnishings__DevTools__Config;
        const { camera, controls } = Na__FurnRun__GetContext();
        const pin = await Na__FurnLib__ResolvePin(Na__FurnRun__GetSceneData(), item.Furnishings__Item__AssetId);
        const centre = Na__FurnLayer__CentreWorld(pin, item.Furnishings__Item__PositionMm, Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg));
        const size = pin.Furnishings__Pin__SizeMm;
        const reachM = Math.max(dev.Furnishings__DevTools__FocusMinM, (Math.max(size[0], size[1], size[2]) / 1000) * dev.Furnishings__DevTools__FocusFactor);
        const offset = camera.position.clone().sub(controls.target).setLength(reachM);
        controls.target.set(centre.x, centre.y + size[2] / 2000, centre.z);
        camera.position.copy(controls.target).add(offset);
        controls.update();
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What the Selected Piece Can Do, and What It Could Be Replaced With
    // ------------------------------------------------------------
    function Na__FurnCards__AppendDetail(holder) {
        const item = Na__FurnTool__SelectedItem();
        if (!item) return;
        const isHidden = Na__FurnData__IsHidden(item);
        const turnKey = Na__FurnShell__Config().Furnishings__DevTools__Config.Furnishings__DevTools__TurnKeyDeg;
        holder.appendChild(Na__FurnShell__El('div', 'na-veg-panel__section', Na__FurnCards__AssetName(item.Furnishings__Item__AssetId) + (isHidden ? ' (Hidden)' : '')));
        const actions = Na__FurnShell__El('div', 'na-veg-row');
        actions.style.flexWrap = 'wrap';
        actions.appendChild(Na__FurnShell__Button('Focus', '', Na__FurnCards__FocusSelected, 'Bring it to the middle of the view'));
        actions.appendChild(Na__FurnShell__Button(isHidden ? 'Unhide' : 'Hide', '', () => Na__FurnTool__ToggleHidden(item.Furnishings__Item__Uid), isHidden ? 'Show this piece normally again' : 'Freeze this piece off: faded while Furnishings is open, hidden when closed'));
        actions.appendChild(Na__FurnShell__Button('Move', '', Na__FurnTool__CarrySelected, 'It follows the pointer until the next click. M does the same'));
        actions.appendChild(Na__FurnShell__Button('Turn ' + turnKey, '', () => Na__FurnTool__TurnSelected(turnKey), 'About the middle of its footprint. R does the same, Shift+R the other way'));
        actions.appendChild(Na__FurnShell__Button('Copy', '', Na__FurnTool__CopySelected, 'Another beside it, the same way round. Ctrl+D duplicates; Ctrl+C and Ctrl+V copy and paste'));
        actions.appendChild(Na__FurnShell__Button('Delete', 'na-veg-btn--danger', Na__FurnTool__RemoveSelected, 'Delete does the same'));
        holder.appendChild(actions);

        const turned = Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg);
        holder.appendChild(Na__FurnShell__El('p', 'na-veg-panel__hint', 'Turned ' + turned + ' degrees. Drag the handle in front of its halo (or the floating Rotate button) to turn it; hold Shift to turn freely.'));

        const category = Na__FurnCards__CategoryOf(item.Furnishings__Item__AssetId);
        const others = Na__FurnCards__RowsIn(category).filter((row) => row.Asset__Id !== item.Furnishings__Item__AssetId);
        if (others.length > 0) {
            holder.appendChild(Na__FurnShell__El('div', 'na-veg-panel__section', 'Replace with'));
            const swaps = Na__FurnShell__El('div', 'na-furn-swaps');
            others.forEach((row) => {
                const button = Na__FurnShell__El('button', 'na-furn-swap');
                button.type = 'button';
                button.title = row.Asset__Name;
                button.appendChild(Na__FurnCards__Picture(row.Asset__Id, 'na-furn-swap__picture'));
                button.appendChild(Na__FurnShell__El('span', 'na-furn-swap__name', row.Asset__Name));
                button.addEventListener('click', () => Na__FurnTool__SwapSelected(row.Asset__Id));
                swaps.appendChild(button);
            });
            holder.appendChild(swaps);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Update to Latest, for an Asset the Library Has a Newer Version Of (an Admin's)
    // ------------------------------------------------------------
    function Na__FurnCards__AppendPinned(holder) {
        const state = Na__FurnCards__State;
        const sceneData = Na__FurnRun__GetSceneData();
        const pinned = sceneData.Furnishings__SceneData__Assets;
        const ids = Object.keys(pinned);
        if (ids.length === 0) return;
        holder.appendChild(Na__FurnShell__El('div', 'na-veg-panel__section', 'This project\'s versions of its pieces'));
        ids.forEach((assetId) => {
            const row = Na__FurnShell__El('div', 'na-veg-row na-veg-row--between');
            row.appendChild(Na__FurnShell__El('span', '', Na__FurnCards__AssetName(assetId) + ' ' + (pinned[assetId].Furnishings__Pin__Version || '?')));
            const newer = state.newer.get(assetId);
            if (Na__FurnData__Work().isAdmin && newer) {
                row.appendChild(Na__FurnShell__Button('Update to ' + newer, '', async () => {
                    Na__FurnShell__BeforeChange('');
                    const moved = await Na__FurnLib__UpdatePin(sceneData, assetId);
                    if (!moved) return;
                    Na__FurnShell__MarkChanged();
                    state.newer.delete(assetId);
                    await Na__FurnRun__SyncItems();
                    Na__FurnCards__DrawProject();
                }, 'Every piece of it in this project draws from the library\'s newer version'));
            }
            holder.appendChild(row);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Which Pinned Assets Have a Newer Version in the Library
    // ------------------------------------------------------------
    async function Na__FurnCards__CheckNewer() {
        const state = Na__FurnCards__State;
        const sceneData = Na__FurnRun__GetSceneData();
        state.newer.clear();
        for (const assetId of Object.keys(sceneData.Furnishings__SceneData__Assets)) {
            const newer = await Na__FurnLib__NewerVersion(sceneData, assetId);
            if (newer) state.newer.set(assetId, newer);
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The In This Project Section
    // ------------------------------------------------------------
    function Na__FurnCards__DrawProject() {
        const state = Na__FurnCards__State;
        const holder = state.listEl;
        if (!holder) return;
        holder.textContent = '';
        const items = Na__FurnRun__GetSceneData().Furnishings__SceneData__Items;
        const selected = Na__FurnTool__SelectedItem();
        const work = Na__FurnData__Work();
        const myCode = work.me ? work.me.code : '';

        if (items.length === 0) {
            holder.appendChild(Na__FurnShell__El('p', 'na-veg-panel__hint', 'Nothing placed yet. Open Assets above and drag a card onto the model.'));
        } else {
            const mine = Na__FurnShell__El('label', 'na-scene-mine');
            const tick = Na__FurnShell__El('input', 'na-veg-tick__input');
            tick.type = 'checkbox';
            tick.id = 'naFurnishingsOnlyMine';
            tick.checked = state.onlyMine;
            tick.addEventListener('change', () => {
                state.onlyMine = tick.checked;
                Na__FurnCards__DrawProject();
            });
            mine.appendChild(tick);
            mine.appendChild(Na__FurnShell__El('span', '', 'Only mine'));
            holder.appendChild(mine);

            holder.appendChild(Na__FurnShell__El('div', 'na-veg-panel__section', 'Pieces'));
            items.forEach((item) => {
                const who = Na__SceneChanges__WhoDid(work.summary, 'piece:' + item.Furnishings__Item__Uid, myCode);
                if (state.onlyMine && !who.mine) return;
                const isSelected = selected === item;
                const isHidden   = Na__FurnData__IsHidden(item);
                const wrap = Na__FurnShell__El('div', 'na-furn-project-row' + (isHidden ? ' na-furn-project-row--frozen' : ''));
                const row = Na__FurnShell__El('button', 'na-veg-list-row na-scene-list-row na-furn-project-row__main' + (isSelected ? ' na-veg-list-row--selected' : ''));
                row.type = 'button';
                row.appendChild(Na__FurnShell__El('span', 'na-furn-project-row__name', Na__FurnCards__AssetName(item.Furnishings__Item__AssetId)));
                row.appendChild(Na__FurnShell__El('span', 'na-veg-list-row__meta', item.Furnishings__Item__Uid + (isHidden ? ' · Hidden' : '')));
                if (who.name || who.waiting) row.appendChild(Na__SceneChanges__WhoLine(who));
                row.addEventListener('click', () => Na__FurnTool__Select(isSelected ? '' : item.Furnishings__Item__Uid));

                const eye = Na__FurnShell__El('button', 'na-furn-row-eye' + (isHidden ? ' na-furn-row-eye--off' : ''));
                eye.type = 'button';
                eye.innerHTML = isHidden ? Na__FurnCards__SVG_EYE_OFF : Na__FurnCards__SVG_EYE_ON;
                eye.title = isHidden ? 'Unhide this piece' : 'Hide this piece (fades while editing, hidden when Furnishings closes)';
                eye.setAttribute('aria-label', eye.title);
                eye.setAttribute('aria-pressed', String(!isHidden));
                eye.addEventListener('click', (event) => {
                    event.stopPropagation();
                    Na__FurnTool__ToggleHidden(item.Furnishings__Item__Uid);
                });

                wrap.appendChild(row);
                wrap.appendChild(eye);
                holder.appendChild(wrap);
            });
        }
        if (selected) Na__FurnCards__AppendDetail(holder);
        Na__FurnCards__AppendPinned(holder);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Panel
// -----------------------------------------------------------------------------

    // SUB FUNCTION | The Changes Section
    // ------------------------------------------------------------
    function Na__FurnCards__DrawChanges() {
        const state = Na__FurnCards__State;
        if (!state.listEl) return;
        const work = Na__FurnData__Work();
        Na__SceneChanges__Draw(state.listEl, {
            system    : Na__FurnData__SYSTEM,
            summary   : work.summary,
            isAdmin   : work.isAdmin,
            nameOf    : (what) => (what ? Na__FurnCards__AssetName(what) : ''),
            saveFirst : async () => (Na__FurnData__IsDirty() ? Na__FurnShell__Save() : true),
            onAnswer  : async (answer) => {
                Na__FurnTool__Select('');
                await Na__FurnData__TakeAnswer(answer);
                await Na__FurnShell__AfterReplaced();
            },
            onItem    : (item) => Na__FurnTool__Select(item.Uid),
            toast     : Na__FurnShell__Toast,
            redraw    : Na__FurnCards__DrawChanges
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Changes Row Says How Many Are Waiting
    // ------------------------------------------------------------
    function Na__FurnCards__PaintCount() {
        const hub = Na__FurnCards__State.hub;
        if (!hub) return;
        const work = Na__FurnData__Work();
        hub.setCount('changes', Na__SceneChanges__CountWaiting(work.summary, work.isAdmin ? '' : (work.me && work.me.code)));
    }
    // ------------------------------------------------------------


    // HANDLER | Who Did What Has Changed
    // ------------------------------------------------------------
    function Na__FurnCards__OnWorkChanged() {
        const state = Na__FurnCards__State;
        Na__FurnCards__PaintCount();
        if (!state.listEl) return;
        if (state.tab === 'project') Na__FurnCards__DrawProject();
        if (state.tab === 'changes') Na__FurnCards__DrawChanges();
    }
    // ------------------------------------------------------------


    // FUNCTION | Open a Section, Folding the One That Was Open
    // ------------------------------------------------------------
    function Na__FurnCards__ShowTab(tab) {
        const hub = Na__FurnCards__State.hub;
        return hub ? hub.open(tab) : Promise.resolve();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Draw the Open Section Again
    // ------------------------------------------------------------
    function Na__FurnCards__Redraw() {
        const state = Na__FurnCards__State;
        if (!state.listEl) return;
        if (state.tab === 'project') Na__FurnCards__DrawProject();
        else if (state.tab === 'changes') Na__FurnCards__DrawChanges();
        else if (state.tab === 'assets') Na__FurnCards__DrawCards();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Section That Is a List: It Draws into Its Body While Open
    // ------------------------------------------------------------
    function Na__FurnCards__ListSection(key, draw) {
        return (body) => {
            const state = Na__FurnCards__State;
            state.tab    = key;
            state.listEl = body;
            draw();
            return () => {
                if (state.listEl !== body) return;                             // <-- A section opened since owns the list now
                state.listEl = null;
                state.hintEl = null;
            };
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Panel's Sections, in Order
    // ------------------------------------------------------------
    function Na__FurnCards__Sections() {
        const state = Na__FurnCards__State;
        return [
            {
                key   : 'assets',
                label : 'Assets',
                icon  : 'Furnishings',
                title : 'The library as pictures: drag a card onto the model, or click a card then the model',
                mount : (body) => {
                    Na__FurnTool__Select('');                                  // <-- Back to the cards is letting go of what was selected
                    const stop = Na__FurnCards__ListSection('assets', Na__FurnCards__DrawCards)(body);
                    return () => {
                        state.feed.cancel();
                        const armed = Na__FurnTool__ArmedId();
                        if (armed) Na__FurnTool__ArmCard(armed);               // <-- The card again disarms it: a card left armed would still drop pieces
                        state.cardEls.clear();
                        stop();
                    };
                }
            },
            {
                key   : 'project',
                label : 'In This Project',
                icon  : 'InThisProject',
                title : 'Every piece placed here: select, focus, turn, copy, replace or take out',
                mount : Na__FurnCards__ListSection('project', Na__FurnCards__DrawProject)
            },
            {
                key   : 'changes',
                label : 'Changes',
                icon  : 'Changes',
                title : 'Who has added, moved or deleted what here, and removing your own changes',
                mount : Na__FurnCards__ListSection('changes', Na__FurnCards__DrawChanges)
            }
        ];
    }
    // ------------------------------------------------------------


    // HANDLER | The Tool Changed Something: What Shows Follows It
    // ------------------------------------------------------------
    function Na__FurnCards__OnToolChanged() {
        const state = Na__FurnCards__State;
        if (!state.listEl) return;
        if (state.tab === 'project') Na__FurnCards__DrawProject();
        else if (state.tab === 'assets') Na__FurnCards__PaintArmed();
    }
    // ------------------------------------------------------------


    // HANDLER | A Piece Was Taken on the Model: Its Details Come Up
    // ------------------------------------------------------------
    function Na__FurnCards__OnPicked() {
        const state = Na__FurnCards__State;
        if (state.hub && state.tab !== 'project') Na__FurnCards__ShowTab('project');
    }
    // ------------------------------------------------------------


    // HANDLER | The Object Was Replaced by an Undo or a Save: Read It Again
    // ------------------------------------------------------------
    function Na__FurnCards__OnReplaced() {
        Na__FurnCards__Redraw();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stop What the Panel Was Doing
    // ------------------------------------------------------------
    function Na__FurnCards__OnClose() {
        const state = Na__FurnCards__State;
        state.feed.cancel();
        if (state.hub) {
            const hub = state.hub;
            state.hub = null;
            hub.destroy();
        }
        Na__FurnTool__Stop();
        state.listEl = null;
        state.hintEl = null;
        state.cardEls.clear();
        window.removeEventListener(Na__FurnShell__REPLACED_EVENT, Na__FurnCards__OnReplaced);
        window.removeEventListener(Na__FurnData__WORK_EVENT, Na__FurnCards__OnWorkChanged);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Panel, Opening on a Section
    // ------------------------------------------------------------
    // A second ask while the first is still loading waits for it: one panel, one set of sections.
    // ------------------------------------------------------------
    async function Na__FurnCards__Build(context, tab) {
        const state = Na__FurnCards__State;
        if (Na__FurnShell__IsOpen(Na__FurnCards__PANEL_ID)) return;
        if (!state.opening) {
            state.opening = Na__FurnCards__BuildNow(context, tab).finally(() => { state.opening = null; });
        }
        await state.opening;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build It Now
    // ------------------------------------------------------------
    async function Na__FurnCards__BuildNow(context, tab) {
        const state = Na__FurnCards__State;
        state.context = context;
        let index = { categories : [], assets : [] };
        await Promise.all([
            Na__FurnShell__Prepare(context),
            Na__SceneCache__EnsureScope(context),
            Na__FurnLib__LoadIndex().then((loaded) => { index = loaded; }).catch((error) => {
                Na__FurnShell__Toast('The furnishings library could not be read: ' + (error && error.message) + '.', true);
            })
        ]);
        state.categories = index.categories;
        state.assets = index.assets.filter((row) => (row.Asset__Status || 'Active') === 'Active' && !!Na__FurnLib__PinFromRow(row));
        state.category = Na__FurnCards__OpeningCategory();
        await Na__SceneCache__SyncLibrary(
            Na__FurnCards__CACHE_KEY,
            Na__SceneCache__LibrarySignature(state.assets, state.categories.map((c) => c.Category__Key))
        );
        await Na__FurnCards__CheckNewer();
        Na__SceneChanges__AddStyles();

        const panel = Na__FurnShell__Open({
            id      : Na__FurnCards__PANEL_ID,
            title   : 'Furnishings',
            side    : 'left',
            hub     : true,
            icon    : Na__SceneChanges__Icon('Furnishings', 'na-scene-hub__title-icon'),
            onClose : Na__FurnCards__OnClose
        });
        state.hub = Na__SceneHub__Create(panel.body, {
            sections : Na__FurnCards__Sections(),
            onOpened : (key) => {
                if (!key) state.tab = '';
            }
        });
        state.listEl = null;
        window.addEventListener(Na__FurnShell__REPLACED_EVENT, Na__FurnCards__OnReplaced);
        window.addEventListener(Na__FurnData__WORK_EVENT, Na__FurnCards__OnWorkChanged);
        Na__FurnCards__PaintCount();
        await Na__FurnTool__Start(context, {
            onChanged      : Na__FurnCards__OnToolChanged,
            onPicked       : Na__FurnCards__OnPicked,
            rowOf          : Na__FurnCards__RowOf,
            categoryOf     : Na__FurnCards__CategoryOf,
            rowsInCategory : Na__FurnCards__RowsIn,
            imageOf        : Na__FurnCards__ImageOf
        });
        await Na__FurnCards__ShowTab(tab || 'assets');
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Panel on Assets, If It Is Not Open
    // ------------------------------------------------------------
    async function Na__FurnCards__Open(context) {
        await Na__FurnCards__Build(context, 'assets');
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Panel, If It Is Open
    // ------------------------------------------------------------
    function Na__FurnCards__Close() {
        Na__FurnShell__Close(Na__FurnCards__PANEL_ID);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Panel on a Section, or Go to That Section If It Is Open
    // ------------------------------------------------------------
    async function Na__FurnCards__OpenOn(context, tab) {
        await Na__FurnCards__Build(context, tab);
        await Na__FurnCards__ShowTab(tab);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Asset Browser API
    // ------------------------------------------------------------
    export {
        Na__FurnCards__PANEL_ID,
        Na__FurnCards__Open,
        Na__FurnCards__Close,
        Na__FurnCards__OpenOn
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
