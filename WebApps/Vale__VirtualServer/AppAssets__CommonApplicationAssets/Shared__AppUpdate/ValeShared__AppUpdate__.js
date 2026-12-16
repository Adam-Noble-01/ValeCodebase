/* =============================================================================
   VALE SHARED - APP UPDATE (LIVE UPDATE MODAL & CACHE REFRESH)
   =============================================================================

   FILE       : ValeShared__AppUpdate__.js
   NAMESPACE  : window.ValeAppUpdate
   MODULE     : Shared App Update (every Vale app on app.valegardenhouses.com)
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Detect live server pushes quickly, purge changed files from the
                browser cache, and present a clear Vale update modal with push
                details, safe pre-reload save flushing, and a docked reminder
   CREATED    : 07-Oct-2026

   DESCRIPTION:
   - WHY: Cloudflare gives every script and stylesheet a 4-hour browser cache,
     so after a push a browser (above all an installed app on an iPad) kept
     running the old files for up to 4 hours, or a mix of old and new.
   - THE DEPLOY STAMP: after every source push and undo, the Vale Virtual
     Server Manager writes /ValeApps__DeployStamp__.json at the server root:
     the URLs each push changed, newest last (7 days). Never cached.
   - AT START-UP this script reads the stamp. If a push has changed this app's
     files (those under data-app-base, the shared /AppAssets__CommonApplicationAssets/,
     and any optional data-app-extra-bases) since this browser last checked, it
     fetches each changed file again past the cache (cache: 'reload') and reloads
     the page once so the user starts on the newest build. A first visit with no
     service worker only notes the stamp, since everything just came from the server.
   - WHILE OPEN it checks every 30 seconds while visible, immediately on tab
     return or window focus (with a 10-second minimum gap), on online return,
     and whenever the user runs Check for Updates manually. When a push lands:
       1. Changed files are purged past the browser cache immediately.
       2. If window.ValeAppUpdate__CanReload() returns true (e.g. ValeVision
          Theia with no video playing), the page reloads cleanly on its own.
       3. Otherwise a clear Vale Live Update modal opens showing when the push
          landed, who pushed it, the version change (when configured), how many
          files changed (with an expandable file list), and Reload Now / Later.
       4. Clicking Later collapses the modal to a compact bottom-right reminder
          pill so the user can finish their edit and reload in one click later.
       5. Clicking Reload Now awaits an optional window.ValeAppUpdate__BeforeReload()
          hook so apps with open edits (such as Lantern Designer) flush pending
          saves cleanly before the browser reloads.
   - Never in the way: no stamp (a PC dev server, a first push not yet made),
     no network, or blocked storage: it stays quiet and never throws.

   USAGE (in an app's <head>, before the app's own scripts):
     <script src="/AppAssets__CommonApplicationAssets/Shared__AppUpdate/ValeShared__AppUpdate__.js"
             data-app-base="/lantern-designer/"
             data-app-extra-bases="/detail-library/"
             data-app-name="Lantern Designer"
             data-app-version-url="02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json"
             data-app-version-path="VghLantern__Application__Config.VghLantern__Application__Config__AppVersion"></script>

     data-app-base          the app's public route (the start of every URL it loads)
     data-app-extra-bases   optional comma-separated extra public routes this app
                            imports at runtime (e.g. "/detail-library/")
     data-app-name          the app title shown in the update modal
     data-app-version-url   optional JSON file fetched with cache:'reload' to show
                            the newly pushed version badge in the modal
     data-app-version-path  dot-separated key path inside data-app-version-url

     window.ValeAppUpdate__CanReload         = function() { return true when auto-reload loses nothing; };
     window.ValeAppUpdate__BeforeReload      = function() { return Promise of { ok, message }; };
     window.ValeAppUpdate__GetCurrentVersion = function() { return '0.10.29'; };

     ValeAppUpdate.Check(opts)   check now (returns Promise of outcome string)
     ValeAppUpdate.GetStatus()   read latest stamp, last push and pending update info
     ValeAppUpdate.ShowModal()   open the modal for any pending update
     ValeAppUpdate.Dismiss()     collapse modal to the compact corner pill
     ?app-update-preview=modal   preview the live update modal on any host

   =============================================================================

   DEVELOPMENT LOG:
   16-Dec-2026 - Version 2.0.0
   - Replaced the small bottom toast bar with a full Vale-styled Live Update
     modal displaying push time, relative age, author, version transition (when
     configured), changed file count and expandable changed file list.
   - Shortened visible polling from 10 minutes to 30 seconds and checked
     immediately on tab return / window focus (10-second minimum gap).
   - Clicking Later collapses the modal to a subtle bottom-right reminder pill
     instead of losing the update prompt; a newer push while waiting merges into
     the pending update and re-opens the modal.
   - Added window.ValeAppUpdate__BeforeReload() async save-flush hook with
     timeout and inline error recovery so unsaved work is never lost on reload.
   - Exposed GetStatus(), ShowModal(), Dismiss() and interactive Check() options
     so apps can wire a manual Check for Updates menu action.
   16-Dec-2026 - Version 1.1.0
   - Added opt-in data-app-extra-bases so an app that dynamically imports another
     Vale app's runtime (such as Lantern Designer importing /detail-library/) also
     purges changed files under those extra routes, including a one-time 6-hour
     backfill when an existing browser upgrades to an extra-base declaration.
   07-Oct-2026 - Version 1.0.0
   - Initial build (ValeVision Theia, ValeVision 3D, ValeVision Gallery, ValeVision
     Help), with the Server Manager's deploy stamp (0.9.0).

   ============================================================================= */

(function() {

    if (window.ValeAppUpdate) return;                                          // <-- Loaded twice: keep the first

// -----------------------------------------------------------------------------
// REGION | Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Stamp, Timing, Formatting
    // ------------------------------------------------------------
    var Na__StampUrl        = '/ValeApps__DeployStamp__.json';
    var Na__SharedPrefix    = '/AppAssets__CommonApplicationAssets/';
    var Na__FirstRunMs      = 6 * 3600e3;                                      // <-- Never checked: pushes this recent (the cache keeps 4 h)
    var Na__EveryMs         = 30e3;                                            // <-- Check every 30 s while open and visible
    var Na__AwayMs          = 0;                                               // <-- Check immediately on returning to the tab
    var Na__MinGapMs        = 10e3;                                            // <-- Minimum gap between background checks
    var Na__FlushTimeoutMs  = 6000;                                            // <-- Safety cap awaiting BeforeReload() save flush
    var Na__Months          = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var Na__Script          = document.currentScript;
    // ------------------------------------------------------------


    // MODULE VARIABLES | Session State
    // ------------------------------------------------------------
    var Na__Base            = '';
    var Na__ExtraBases      = [];
    var Na__ExtrasToken     = '';
    var Na__Name            = 'This app';
    var Na__VersionUrl      = '';
    var Na__VersionPath     = '';
    var Na__BootVersion     = '';
    var Na__Busy            = null;                                            // <-- The check running now (a Promise)
    var Na__LastAt          = 0;
    var Na__HiddenAt        = 0;
    var Na__LastStamp       = '';
    var Na__LastAppPush     = null;                                            // <-- Newest push touching this app (even if already applied)
    var Na__PendingUpdate   = null;                                            // <-- Pending update awaiting reload in this open tab
    var Na__Modal           = null;
    var Na__Pill            = null;
    var Na__KeyHandler      = null;
    var Na__Reloading       = false;
    var Na__PreviewMode     = false;
    var Na__Memory          = {};                                              // <-- When storage is blocked
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Storage and Formatting Helpers
// -----------------------------------------------------------------------------

    function Na__Get(store, key) {
        try { return window[store].getItem(key); }
        catch (e) { return Object.prototype.hasOwnProperty.call(Na__Memory, store + key) ? Na__Memory[store + key] : null; }
    }

    function Na__Set(store, key, value) {
        try { window[store].setItem(key, value); }
        catch (e) { Na__Memory[store + key] = value; }
    }

    function Na__AppliedKey()  { return 'ValeAppUpdate__Applied__' + Na__Base; }
    function Na__ExtrasKey()   { return 'ValeAppUpdate__Extras__' + Na__Base; }
    function Na__ReloadedKey() { return 'ValeAppUpdate__Reloaded__' + Na__Base; }


    // HELPER FUNCTION | Make an Element With Class and Optional Text
    // ------------------------------------------------------------
    function Na__El(tag, className, text) {
        var el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined && text !== null) el.textContent = String(text);
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a Dot-Separated Path From a JSON Object
    // ------------------------------------------------------------
    function Na__ReadPath(obj, dotPath) {
        if (!obj || !dotPath) return '';
        var parts = String(dotPath).split('.');
        var cur = obj;
        var i;
        for (i = 0; i < parts.length; i++) {
            if (!cur || typeof cur !== 'object') return '';
            cur = cur[parts[i]];
        }
        return (typeof cur === 'string' || typeof cur === 'number') ? String(cur).trim() : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a UTC ISO Timestamp in Vale British Style
    // ------------------------------------------------------------
    function Na__FormatWhen(utcIso) {
        if (!utcIso) return 'Recently';
        var dt = new Date(utcIso);
        if (isNaN(dt.getTime())) return String(utcIso);
        var dd = String(dt.getDate());
        if (dd.length < 2) dd = '0' + dd;
        var mmm = Na__Months[dt.getMonth()] || '';
        var yyyy = dt.getFullYear();
        var hh = String(dt.getHours());
        if (hh.length < 2) hh = '0' + hh;
        var mm = String(dt.getMinutes());
        if (mm.length < 2) mm = '0' + mm;
        return dd + '-' + mmm + '-' + yyyy + ', ' + hh + ':' + mm;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Plain-English Relative Age for a UTC Timestamp
    // ------------------------------------------------------------
    function Na__RelativeAge(utcIso) {
        if (!utcIso) return '';
        var ms = Date.parse(utcIso);
        if (isNaN(ms)) return '';
        var sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
        if (sec < 45) return 'just now';
        var min = Math.round(sec / 60);
        if (min === 1) return '1 minute ago';
        if (min < 60) return min + ' minutes ago';
        var hrs = Math.round(min / 60);
        if (hrs === 1) return '1 hour ago';
        if (hrs < 24) return hrs + ' hours ago';
        var days = Math.round(hrs / 24);
        return days === 1 ? '1 day ago' : (days + ' days ago');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format the Pusher Account Name Cleanly
    // ------------------------------------------------------------
    function Na__FormatBy(by, kind) {
        var name = String(by || '').trim();
        if (name) name = name.charAt(0).toUpperCase() + name.slice(1);
        if (kind === 'undo') return name ? ('Rollback by ' + name) : 'Server rollback';
        return name || 'Vale Server Manager';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Strip This App's Base Route for Compact Display
    // ------------------------------------------------------------
    function Na__ShortUrl(url) {
        var text = String(url || '');
        if (Na__Base && text.indexOf(Na__Base) === 0) {
            var trimmed = text.slice(Na__Base.length);
            return trimmed || 'index.html';
        }
        return text;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read the Running App Version (When Provided)
    // ------------------------------------------------------------
    function Na__CurrentVersion() {
        try {
            if (typeof window.ValeAppUpdate__GetCurrentVersion === 'function') {
                var live = String(window.ValeAppUpdate__GetCurrentVersion() || '').trim();
                if (live) return live;
            }
        } catch (e) { /* non-fatal */ }
        return Na__BootVersion || '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Normalise a Version Label With Leading "v"
    // ------------------------------------------------------------
    function Na__VerTag(ver) {
        var v = String(ver || '').trim();
        if (!v) return '';
        return v.charAt(0).toLowerCase() === 'v' ? v : ('v' + v);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Deploy Stamp Reading & Cache Refresh
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Stamp From the Server (null: none, or no network)
    // ------------------------------------------------------------
    function Na__ReadStamp() {
        return fetch(Na__StampUrl, { cache: 'no-store', credentials: 'same-origin' })
            .then(function(res) { return res.ok ? res.json() : null; })
            .catch(function() { return null; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fetch the App's Live Version From Its Config JSON
    // ------------------------------------------------------------
    function Na__FetchLiveVersion() {
        if (!Na__VersionUrl || !Na__VersionPath) return Promise.resolve('');
        return fetch(Na__VersionUrl, { cache: 'reload', credentials: 'same-origin' })
            .then(function(res) { return res.ok ? res.json() : null; })
            .then(function(doc) { return doc ? Na__ReadPath(doc, Na__VersionPath) : ''; })
            .catch(function() { return ''; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does URL Start With Any Prefix in List?
    // ------------------------------------------------------------
    function Na__MatchesAny(url, prefixes) {
        for (var i = 0; i < prefixes.length; i++) {
            if (url.indexOf(prefixes[i]) === 0) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does a Push URL Belong to This App (Main, Shared, or Extra)?
    // ------------------------------------------------------------
    function Na__ClassifyUrl(url) {
        if (typeof url !== 'string') return '';
        if (url.indexOf(Na__Base) === 0 || url.indexOf(Na__SharedPrefix) === 0) return 'main';
        if (Na__ExtraBases.length > 0 && Na__MatchesAny(url, Na__ExtraBases)) return 'extra';
        return '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Record the Most Recent Push Touching This App (For Status)
    // ------------------------------------------------------------
    function Na__FindLastAppPush(doc) {
        var list = (doc && doc.ValeDeploy__Pushes__Recent) || [];
        var i, j, push, urls;
        for (i = list.length - 1; i >= 0; i--) {
            push = list[i];
            urls = (push && push.ValeDeploy__Push__Urls) || [];
            for (j = 0; j < urls.length; j++) {
                if (Na__ClassifyUrl(urls[j])) {
                    return {
                        stamp     : String(push.ValeDeploy__Push__Stamp || ''),
                        utc       : String(push.ValeDeploy__Push__Utc || ''),
                        kind      : String(push.ValeDeploy__Push__Kind || 'push'),
                        by        : String(push.ValeDeploy__Push__By || ''),
                        fileCount : urls.length
                    };
                }
            }
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Collect All Pushes and URLs Changed for This App
    // ------------------------------------------------------------
    function Na__CollectChanges(doc, applied, extraApplied) {
        var now = Date.now(), seen = {}, urls = [], pushes = [];
        (doc.ValeDeploy__Pushes__Recent || []).forEach(function(push) {
            var stamp      = String(push.ValeDeploy__Push__Stamp || '');
            var utc        = String(push.ValeDeploy__Push__Utc || '');
            var kind       = String(push.ValeDeploy__Push__Kind || 'push');
            var by         = String(push.ValeDeploy__Push__By || '');
            var recent     = now - Date.parse(utc || 0) < Na__FirstRunMs;
            var mainFresh  = applied ? stamp > applied : recent;
            var extraFresh = Na__ExtraBases.length > 0 && (extraApplied ? stamp > extraApplied : recent);
            if (!mainFresh && !extraFresh) return;

            var matched = [];
            (push.ValeDeploy__Push__Urls || []).forEach(function(url) {
                var bucket = Na__ClassifyUrl(url);
                if (!bucket) return;
                if (!((bucket === 'main' && mainFresh) || (bucket === 'extra' && extraFresh))) return;
                matched.push(url);
                if (!seen[url]) {
                    seen[url] = true;
                    urls.push(url);
                }
            });

            if (matched.length) {
                pushes.push({
                    stamp : stamp,
                    utc   : utc,
                    kind  : kind,
                    by    : by,
                    urls  : matched
                });
            }
        });

        var newest = pushes.length ? pushes[pushes.length - 1] : null;
        return {
            urls       : urls,
            pushes     : pushes,
            stamp      : newest ? newest.stamp : String(doc.ValeDeploy__Stamp__Latest || ''),
            utc        : newest ? newest.utc : '',
            kind       : newest ? newest.kind : 'push',
            by         : newest ? newest.by : '',
            pushCount  : pushes.length,
            fileCount  : urls.length
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Merge a Newly Arrived Push Into an Already-Pending Update
    // ------------------------------------------------------------
    function Na__MergePending(existing, incoming, serverVersion) {
        var seenUrls = {}, urls = [], seenStamps = {}, pushes = [];
        var addPush = function(p) {
            if (!p || (p.stamp && seenStamps[p.stamp])) return;
            if (p.stamp) seenStamps[p.stamp] = true;
            pushes.push(p);
        };
        var addUrl = function(u) {
            if (typeof u !== 'string' || seenUrls[u]) return;
            seenUrls[u] = true;
            urls.push(u);
        };
        if (existing) {
            (existing.pushes || []).forEach(addPush);
            (existing.urls || []).forEach(addUrl);
        }
        (incoming.pushes || []).forEach(addPush);
        (incoming.urls || []).forEach(addUrl);

        var newest = pushes.length ? pushes[pushes.length - 1] : incoming;
        return {
            stamp          : incoming.stamp || (existing && existing.stamp) || '',
            utc            : (newest && newest.utc) || incoming.utc || (existing && existing.utc) || '',
            kind           : (newest && newest.kind) || incoming.kind || 'push',
            by             : (newest && newest.by) || incoming.by || (existing && existing.by) || '',
            pushes         : pushes,
            pushCount      : pushes.length || incoming.pushCount || 1,
            urls           : urls,
            fileCount      : urls.length,
            currentVersion : (existing && existing.currentVersion) || Na__CurrentVersion(),
            serverVersion  : serverVersion || (existing && existing.serverVersion) || ''
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fetch Each File Again Past the Cache (404 replaces deleted too)
    // ------------------------------------------------------------
    function Na__Purge(urls) {
        return Promise.all(urls.map(function(url) {
            return fetch(url, { cache: 'reload', credentials: 'same-origin' })
                .then(function(res) { return res.arrayBuffer(); })                 // <-- Read to the end, so the cache keeps it
                .catch(function() { return null; });
        }));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | May the Page Reload Automatically Without Losing Anything?
    // ------------------------------------------------------------
    function Na__CanReload() {
        try { return typeof window.ValeAppUpdate__CanReload === 'function' && !!window.ValeAppUpdate__CanReload(); }
        catch (e) { return false; }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Reload Once Per Stamp (Never a Loop)
    // ------------------------------------------------------------
    function Na__Reload(latest) {
        if (Na__Get('sessionStorage', Na__ReloadedKey()) === latest) return false;
        Na__Set('sessionStorage', Na__ReloadedKey(), latest);
        window.location.reload();
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Run Optional BeforeReload Hook With a Safety Timeout
    // ------------------------------------------------------------
    function Na__RunBeforeReload() {
        if (typeof window.ValeAppUpdate__BeforeReload !== 'function') {
            return Promise.resolve({ ok: true });
        }
        return new Promise(function(resolve) {
            var settled = false;
            var finish = function(result) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (result === false) resolve({ ok: false, message: 'Could not save pending changes before reloading.' });
                else if (result && typeof result === 'object' && result.ok === false) {
                    resolve({ ok: false, message: String(result.message || result.error || 'Could not save pending changes before reloading.') });
                } else {
                    resolve({ ok: true });
                }
            };
            var timer = setTimeout(function() {
                finish({ ok: false, message: 'Saving took too long. Check your connection, or choose Reload Anyway.' });
            }, Na__FlushTimeoutMs);

            try {
                Promise.resolve(window.ValeAppUpdate__BeforeReload()).then(finish, function(err) {
                    finish({ ok: false, message: (err && err.message) ? err.message : 'Saving failed before reload.' });
                });
            } catch (err) {
                finish({ ok: false, message: (err && err.message) ? err.message : 'Saving failed before reload.' });
            }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Check the Stamp; Purge and Reload (or Open the Live Update Modal)
    // ------------------------------------------------------------
    // reason: 'start' (reload at once), 'resume', 'focus', 'interval', 'online', 'manual'
    // opts  : { showIfPending: boolean }
    // Resolves to 'none', 'current', 'other-apps', 'reloading', 'offered' or 'kept'.
    // ------------------------------------------------------------
    function Na__Check(reason, opts) {
        var options = opts || {};
        if (Na__Busy) return Na__Busy;
        if (reason !== 'start' && reason !== 'manual' && Date.now() - Na__LastAt < Na__MinGapMs) {
            return Promise.resolve(Na__PendingUpdate ? 'offered' : 'current');
        }
        Na__LastAt = Date.now();
        Na__Busy = Na__ReadStamp().then(function(doc) {
            var latest = doc && String(doc.ValeDeploy__Stamp__Latest || '');
            if (!latest) {
                if (options.showIfPending && Na__PendingUpdate) { Na__ShowModal(Na__PendingUpdate); return 'offered'; }
                return 'none';
            }
            Na__LastStamp   = latest;
            Na__LastAppPush = Na__FindLastAppPush(doc);

            var applied = Na__Get('localStorage', Na__AppliedKey());
            var extrasNeedBackfill = !!(Na__ExtrasToken && Na__Get('localStorage', Na__ExtrasKey()) !== Na__ExtrasToken);
            if (applied === latest && !extrasNeedBackfill) {
                if (options.showIfPending && Na__PendingUpdate) { Na__ShowModal(Na__PendingUpdate); return 'offered'; }
                return Na__PendingUpdate ? 'offered' : 'current';
            }
            if (!applied && !(navigator.serviceWorker && navigator.serviceWorker.controller)) {
                Na__Set('localStorage', Na__AppliedKey(), latest);             // <-- A first visit: everything just came from the server
                if (Na__ExtrasToken) Na__Set('localStorage', Na__ExtrasKey(), Na__ExtrasToken);
                return 'current';
            }

            var extraApplied = extrasNeedBackfill ? null : applied;
            var changes = Na__CollectChanges(doc, applied, extraApplied);
            if (!changes.urls.length) {
                Na__Set('localStorage', Na__AppliedKey(), latest);
                if (Na__ExtrasToken) Na__Set('localStorage', Na__ExtrasKey(), Na__ExtrasToken);
                if (options.showIfPending && Na__PendingUpdate) { Na__ShowModal(Na__PendingUpdate); return 'offered'; }
                return Na__PendingUpdate ? 'offered' : 'other-apps';
            }

            return Na__Purge(changes.urls).then(function() {
                return Na__FetchLiveVersion();
            }).then(function(serverVersion) {
                Na__Set('localStorage', Na__AppliedKey(), latest);
                if (Na__ExtrasToken) Na__Set('localStorage', Na__ExtrasKey(), Na__ExtrasToken);
                var reloadToken = extrasNeedBackfill ? (latest + '|' + Na__ExtrasToken) : latest;
                if ((reason === 'start' || Na__CanReload()) && Na__Reload(reloadToken)) return 'reloading';
                if (reason === 'start') return 'kept';                         // <-- Already reloaded for this stamp once
                Na__PendingUpdate = Na__MergePending(Na__PendingUpdate, changes, serverVersion);
                Na__ShowModal(Na__PendingUpdate);
                return 'offered';
            });
        }).catch(function(error) {
            console.warn('[ValeAppUpdate] check failed:', error);
            return 'none';
        }).then(function(outcome) {
            Na__Busy = null;
            return outcome;
        });
        return Na__Busy;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Live Update Modal & Docked Reminder Pill
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Inject Self-Contained Vale Update Modal Styles Once
    // ------------------------------------------------------------
    function Na__Styles() {
        if (document.getElementById('ValeAppUpdate__Styles')) return;
        var css = document.createElement('style');
        css.id = 'ValeAppUpdate__Styles';
        css.textContent =
            ':root{' +
                '--ValeAppUpdate_Brand:#172b3a;' +
                '--ValeAppUpdate_BrandDark:#0f1d27;' +
                '--ValeAppUpdate_Accent:#2f6f9f;' +
                '--ValeAppUpdate_Live:#2f7d4b;' +
                '--ValeAppUpdate_White:#ffffff;' +
                '--ValeAppUpdate_Surface:#f5f7f9;' +
                '--ValeAppUpdate_Border:#d7dee4;' +
                '--ValeAppUpdate_Text:#172b3a;' +
                '--ValeAppUpdate_TextMuted:#5a6d7a;' +
                '--ValeAppUpdate_Error:#b42318;' +
                '--ValeAppUpdate_ErrorSoft:#fde7e5;' +
                '--ValeAppUpdate_Font:"Open Sans","Segoe UI",system-ui,sans-serif' +
            '}' +
            '.ValeAppUpdate__Overlay{position:fixed;inset:0;z-index:4800;display:flex;align-items:center;justify-content:center;' +
                'padding:16px;box-sizing:border-box;background:rgba(23,43,58,0.52);font-family:var(--ValeAppUpdate_Font);' +
                'animation:ValeAppUpdate__FadeIn 180ms ease-out}' +
            '.ValeAppUpdate__Overlay *{box-sizing:border-box}' +
            '.ValeAppUpdate__Dialog{width:100%;max-width:512px;background:var(--ValeAppUpdate_White);color:var(--ValeAppUpdate_Text);' +
                'border-radius:10px;border:1px solid var(--ValeAppUpdate_Border);box-shadow:0 20px 48px rgba(23,43,58,0.3);' +
                'overflow:hidden;animation:ValeAppUpdate__CardIn 210ms ease-out}' +
            '.ValeAppUpdate__Header{display:flex;align-items:flex-start;gap:12px;padding:20px 22px 14px;border-bottom:1px solid var(--ValeAppUpdate_Border)}' +
            '.ValeAppUpdate__Icon{flex-shrink:0;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;' +
                'background:var(--ValeAppUpdate_Brand);color:var(--ValeAppUpdate_White)}' +
            '.ValeAppUpdate__HeadText{flex:1;min-width:0}' +
            '.ValeAppUpdate__Title{margin:0;font-size:17px;font-weight:600;line-height:1.3;color:var(--ValeAppUpdate_Text)}' +
            '.ValeAppUpdate__Subtitle{margin:3px 0 0;font-size:12.5px;line-height:1.45;color:var(--ValeAppUpdate_TextMuted)}' +
            '.ValeAppUpdate__Badge{flex-shrink:0;align-self:flex-start;padding:4px 9px;border-radius:999px;' +
                'background:var(--ValeAppUpdate_Surface);border:1px solid var(--ValeAppUpdate_Border);' +
                'font-size:11.5px;font-weight:600;color:var(--ValeAppUpdate_Brand);white-space:nowrap}' +
            '.ValeAppUpdate__Body{padding:16px 22px 18px}' +
            '.ValeAppUpdate__Meta{margin:0 0 12px;padding:12px 14px;border-radius:8px;background:var(--ValeAppUpdate_Surface);' +
                'border:1px solid var(--ValeAppUpdate_Border);display:grid;grid-template-columns:86px 1fr;row-gap:6px;column-gap:10px;font-size:13px;line-height:1.45}' +
            '.ValeAppUpdate__MetaLabel{font-weight:600;color:var(--ValeAppUpdate_TextMuted)}' +
            '.ValeAppUpdate__MetaValue{color:var(--ValeAppUpdate_Text);min-width:0;word-break:break-word}' +
            '.ValeAppUpdate__MetaSub{color:var(--ValeAppUpdate_TextMuted);font-size:12px}' +
            '.ValeAppUpdate__Details{margin:0 0 12px;border:1px solid var(--ValeAppUpdate_Border);border-radius:8px;background:var(--ValeAppUpdate_White)}' +
            '.ValeAppUpdate__DetailsSummary{padding:8px 12px;font-size:12.5px;font-weight:600;color:var(--ValeAppUpdate_Accent);cursor:pointer;user-select:none}' +
            '.ValeAppUpdate__DetailsSummary:hover{color:var(--ValeAppUpdate_Brand)}' +
            '.ValeAppUpdate__FileList{margin:0;padding:8px 12px 10px 26px;border-top:1px solid var(--ValeAppUpdate_Border);' +
                'max-height:148px;overflow:auto;font:400 11.5px/1.55 Consolas,"Courier New",monospace;color:var(--ValeAppUpdate_TextMuted)}' +
            '.ValeAppUpdate__FileList li{margin:0 0 2px;word-break:break-all}' +
            '.ValeAppUpdate__Note{margin:0;font-size:12.5px;line-height:1.5;color:var(--ValeAppUpdate_TextMuted)}' +
            '.ValeAppUpdate__Error{margin:12px 0 0;padding:9px 12px;border-radius:7px;background:var(--ValeAppUpdate_ErrorSoft);' +
                'color:var(--ValeAppUpdate_Error);font-size:12.5px;font-weight:600;line-height:1.45}' +
            '.ValeAppUpdate__Footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;padding:14px 22px;background:var(--ValeAppUpdate_Surface);' +
                'border-top:1px solid var(--ValeAppUpdate_Border);flex-wrap:wrap}' +
            '.ValeAppUpdate__Btn{border-radius:7px;padding:8px 16px;font:600 13.5px/1.3 var(--ValeAppUpdate_Font);cursor:pointer;' +
                'transition:background 140ms ease,border-color 140ms ease,opacity 140ms ease}' +
            '.ValeAppUpdate__Btn:disabled{opacity:0.6;cursor:wait}' +
            '.ValeAppUpdate__BtnSecondary{background:var(--ValeAppUpdate_White);color:var(--ValeAppUpdate_TextMuted);border:1px solid var(--ValeAppUpdate_Border)}' +
            '.ValeAppUpdate__BtnSecondary:hover:not(:disabled){color:var(--ValeAppUpdate_Text);border-color:var(--ValeAppUpdate_Brand)}' +
            '.ValeAppUpdate__BtnDanger{background:var(--ValeAppUpdate_White);color:var(--ValeAppUpdate_Error);border:1px solid var(--ValeAppUpdate_Error)}' +
            '.ValeAppUpdate__BtnDanger:hover:not(:disabled){background:var(--ValeAppUpdate_ErrorSoft)}' +
            '.ValeAppUpdate__BtnPrimary{background:var(--ValeAppUpdate_Brand);color:var(--ValeAppUpdate_White);border:1px solid var(--ValeAppUpdate_Brand)}' +
            '.ValeAppUpdate__BtnPrimary:hover:not(:disabled){background:var(--ValeAppUpdate_BrandDark)}' +
            '.ValeAppUpdate__Pill{position:fixed;right:18px;bottom:calc(18px + env(safe-area-inset-bottom, 0px));z-index:4500;' +
                'display:inline-flex;align-items:center;gap:10px;max-width:calc(100vw - 32px);padding:8px 10px 8px 14px;' +
                'border-radius:999px;background:var(--ValeAppUpdate_Brand);color:var(--ValeAppUpdate_White);' +
                'font:400 13px/1.3 var(--ValeAppUpdate_Font);box-shadow:0 10px 28px rgba(23,43,58,0.3);' +
                'animation:ValeAppUpdate__PillIn 200ms ease-out}' +
            '.ValeAppUpdate__PillDot{width:8px;height:8px;border-radius:50%;background:#4ade80;flex-shrink:0;' +
                'box-shadow:0 0 0 3px rgba(74,222,128,0.28)}' +
            '.ValeAppUpdate__PillText{font-weight:600;white-space:nowrap}' +
            '.ValeAppUpdate__PillBtn{border:0;border-radius:999px;padding:5px 11px;font:600 12px/1.2 var(--ValeAppUpdate_Font);cursor:pointer}' +
            '.ValeAppUpdate__PillBtn--ghost{background:rgba(255,255,255,0.14);color:var(--ValeAppUpdate_White)}' +
            '.ValeAppUpdate__PillBtn--ghost:hover{background:rgba(255,255,255,0.24)}' +
            '.ValeAppUpdate__PillBtn--primary{background:var(--ValeAppUpdate_White);color:var(--ValeAppUpdate_Brand)}' +
            '.ValeAppUpdate__PillBtn--primary:hover{opacity:0.92}' +
            '@keyframes ValeAppUpdate__FadeIn{from{opacity:0}to{opacity:1}}' +
            '@keyframes ValeAppUpdate__CardIn{from{opacity:0;transform:translateY(8px) scale(0.985)}to{opacity:1;transform:translateY(0) scale(1)}}' +
            '@keyframes ValeAppUpdate__PillIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}' +
            '@media (prefers-reduced-motion: reduce){.ValeAppUpdate__Overlay,.ValeAppUpdate__Dialog,.ValeAppUpdate__Pill{animation:none}}';
        document.head.appendChild(css);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Crisp SVG Refresh Icon Inside the Header Disc
    // ------------------------------------------------------------
    function Na__IconSvg() {
        return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" ' +
               'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
               '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>' +
               '<path d="M3 3v5h5"/>' +
               '<path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>' +
               '<path d="M16 16h5v5"/>' +
               '</svg>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Close Modal Node Cleanly
    // ------------------------------------------------------------
    function Na__CloseModalOnly() {
        if (Na__KeyHandler) {
            document.removeEventListener('keydown', Na__KeyHandler, true);
            Na__KeyHandler = null;
        }
        if (Na__Modal && Na__Modal.parentNode) Na__Modal.parentNode.removeChild(Na__Modal);
        Na__Modal = null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remove Docked Corner Pill
    // ------------------------------------------------------------
    function Na__HidePill() {
        if (Na__Pill && Na__Pill.parentNode) Na__Pill.parentNode.removeChild(Na__Pill);
        Na__Pill = null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Version / Push Badge Label
    // ------------------------------------------------------------
    function Na__BuildBadgeText(info) {
        var cur = Na__VerTag(info && info.currentVersion);
        var srv = Na__VerTag(info && info.serverVersion);
        if (cur && srv && cur !== srv) return cur + ' \u2192 ' + srv;
        if (srv) return srv;
        if (info && info.kind === 'undo') return 'Rollback';
        return 'Live Push';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Trigger Safe Flush + Reload
    // ------------------------------------------------------------
    function Na__DoReload(uiRefs, skipFlush) {
        if (Na__Reloading) return;
        if (Na__PreviewMode) {
            Na__CloseModalOnly();
            Na__HidePill();
            return;
        }
        Na__Reloading = true;
        var hasHook = !skipFlush && typeof window.ValeAppUpdate__BeforeReload === 'function';
        if (uiRefs && uiRefs.reloadBtn) {
            uiRefs.reloadBtn.disabled = true;
            uiRefs.reloadBtn.textContent = hasHook ? 'Saving & Reloading...' : 'Reloading...';
        }
        if (uiRefs && uiRefs.laterBtn) uiRefs.laterBtn.disabled = true;
        if (uiRefs && uiRefs.forceBtn) uiRefs.forceBtn.disabled = true;
        if (uiRefs && uiRefs.errorEl)  { uiRefs.errorEl.hidden = true; uiRefs.errorEl.textContent = ''; }

        var prep = skipFlush ? Promise.resolve({ ok: true }) : Na__RunBeforeReload();
        prep.then(function(res) {
            if (res && res.ok === false) {
                Na__Reloading = false;
                if (uiRefs && uiRefs.reloadBtn) {
                    uiRefs.reloadBtn.disabled = false;
                    uiRefs.reloadBtn.textContent = 'Retry Save & Reload';
                }
                if (uiRefs && uiRefs.laterBtn) uiRefs.laterBtn.disabled = false;
                if (uiRefs && uiRefs.forceBtn) {
                    uiRefs.forceBtn.hidden = false;
                    uiRefs.forceBtn.disabled = false;
                }
                if (uiRefs && uiRefs.errorEl) {
                    uiRefs.errorEl.textContent = res.message || 'Pending changes could not be saved before reloading.';
                    uiRefs.errorEl.hidden = false;
                }
                return;
            }
            window.location.reload();
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collapse Modal to the Compact Bottom-Right Reminder Pill
    // ------------------------------------------------------------
    function Na__ShowPill(info) {
        if (!document.body || !info) return;
        Na__Styles();
        Na__HidePill();

        var pill = Na__El('div', 'ValeAppUpdate__Pill');
        pill.setAttribute('role', 'status');
        pill.setAttribute('aria-live', 'polite');

        pill.appendChild(Na__El('span', 'ValeAppUpdate__PillDot'));
        var ver = Na__VerTag(info.serverVersion);
        pill.appendChild(Na__El('span', 'ValeAppUpdate__PillText', ver ? ('Update ready (' + ver + ')') : 'Update ready'));

        var detailsBtn = Na__El('button', 'ValeAppUpdate__PillBtn ValeAppUpdate__PillBtn--ghost', 'Details');
        detailsBtn.type = 'button';
        detailsBtn.addEventListener('click', function() { Na__ShowModal(Na__PendingUpdate || info); });

        var reloadBtn = Na__El('button', 'ValeAppUpdate__PillBtn ValeAppUpdate__PillBtn--primary', 'Reload');
        reloadBtn.type = 'button';
        reloadBtn.addEventListener('click', function() {
            if (typeof window.ValeAppUpdate__BeforeReload === 'function') {
                Na__ShowModal(Na__PendingUpdate || info);
                Na__DoReload(Na__Modal && Na__Modal.__valeUiRefs, false);
            } else {
                Na__DoReload({ reloadBtn: reloadBtn }, false);
            }
        });

        pill.appendChild(detailsBtn);
        pill.appendChild(reloadBtn);
        document.body.appendChild(pill);
        Na__Pill = pill;
    }
    // ------------------------------------------------------------


    // FUNCTION | Show the Vale Live Update Modal
    // ------------------------------------------------------------
    function Na__ShowModal(info) {
        if (!document.body) {
            document.addEventListener('DOMContentLoaded', function() { Na__ShowModal(info); });
            return;
        }
        var data = info || Na__PendingUpdate;
        if (!data) return;

        Na__Styles();
        Na__CloseModalOnly();
        Na__HidePill();

        var overlay = Na__El('div', 'ValeAppUpdate__Overlay');
        overlay.id = 'ValeAppUpdate__ModalOverlay';

        var dialog = Na__El('div', 'ValeAppUpdate__Dialog');
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-labelledby', 'ValeAppUpdate__TitleEl');

        // Header
        var header = Na__El('div', 'ValeAppUpdate__Header');
        var icon = Na__El('div', 'ValeAppUpdate__Icon');
        icon.innerHTML = Na__IconSvg();
        var headText = Na__El('div', 'ValeAppUpdate__HeadText');
        var title = Na__El('h2', 'ValeAppUpdate__Title', Na__Name + ' Update Available');
        title.id = 'ValeAppUpdate__TitleEl';
        var subtitle = Na__El('p', 'ValeAppUpdate__Subtitle', 'A new live server update is ready to load.');
        headText.appendChild(title);
        headText.appendChild(subtitle);
        var badge = Na__El('span', 'ValeAppUpdate__Badge', Na__BuildBadgeText(data));
        header.appendChild(icon);
        header.appendChild(headText);
        header.appendChild(badge);
        dialog.appendChild(header);

        // Body
        var body = Na__El('div', 'ValeAppUpdate__Body');

        var meta = Na__El('div', 'ValeAppUpdate__Meta');
        var addMetaRow = function(label, valueText, subText) {
            meta.appendChild(Na__El('div', 'ValeAppUpdate__MetaLabel', label));
            var val = Na__El('div', 'ValeAppUpdate__MetaValue');
            val.appendChild(document.createTextNode(valueText));
            if (subText) {
                val.appendChild(document.createTextNode(' '));
                val.appendChild(Na__El('span', 'ValeAppUpdate__MetaSub', '(' + subText + ')'));
            }
            meta.appendChild(val);
        };

        addMetaRow('Pushed', Na__FormatWhen(data.utc), Na__RelativeAge(data.utc));
        addMetaRow('By', Na__FormatBy(data.by, data.kind), '');
        var fileCount = Number(data.fileCount) || (data.urls ? data.urls.length : 0);
        var pushCount = Number(data.pushCount) || 1;
        var changeSummary = fileCount + ' file' + (fileCount === 1 ? '' : 's') + ' updated';
        if (pushCount > 1) changeSummary = pushCount + ' pushes \u00B7 ' + changeSummary;
        addMetaRow('Changes', changeSummary, '');
        body.appendChild(meta);

        // Expandable changed files list
        if (data.urls && data.urls.length) {
            var details = Na__El('details', 'ValeAppUpdate__Details');
            details.appendChild(Na__El('summary', 'ValeAppUpdate__DetailsSummary', 'View updated files (' + data.urls.length + ')'));
            var ul = Na__El('ul', 'ValeAppUpdate__FileList');
            var limit = Math.min(data.urls.length, 60);
            for (var i = 0; i < limit; i++) {
                ul.appendChild(Na__El('li', '', Na__ShortUrl(data.urls[i])));
            }
            if (data.urls.length > limit) {
                ul.appendChild(Na__El('li', '', '... and ' + (data.urls.length - limit) + ' more files'));
            }
            details.appendChild(ul);
            body.appendChild(details);
        }

        // Reassurance note
        var hasHook = typeof window.ValeAppUpdate__BeforeReload === 'function';
        var noteText = 'Updated files have already been refreshed in your browser cache.' +
            (hasHook ? ' Pending changes will be saved automatically before reloading.' : '');
        body.appendChild(Na__El('p', 'ValeAppUpdate__Note', noteText));

        var errorEl = Na__El('p', 'ValeAppUpdate__Error', '');
        errorEl.setAttribute('role', 'alert');
        errorEl.hidden = true;
        body.appendChild(errorEl);
        dialog.appendChild(body);

        // Footer actions
        var footer = Na__El('div', 'ValeAppUpdate__Footer');
        var laterBtn = Na__El('button', 'ValeAppUpdate__Btn ValeAppUpdate__BtnSecondary', 'Later');
        laterBtn.type = 'button';
        var forceBtn = Na__El('button', 'ValeAppUpdate__Btn ValeAppUpdate__BtnDanger', 'Reload Anyway');
        forceBtn.type = 'button';
        forceBtn.hidden = true;
        var reloadBtn = Na__El('button', 'ValeAppUpdate__Btn ValeAppUpdate__BtnPrimary', 'Reload Now');
        reloadBtn.type = 'button';

        var uiRefs = { reloadBtn: reloadBtn, laterBtn: laterBtn, forceBtn: forceBtn, errorEl: errorEl };
        overlay.__valeUiRefs = uiRefs;

        var onDismiss = function() {
            if (Na__Reloading) return;
            Na__CloseModalOnly();
            Na__ShowPill(Na__PendingUpdate || data);
        };

        laterBtn.addEventListener('click', onDismiss);
        reloadBtn.addEventListener('click', function() { Na__DoReload(uiRefs, false); });
        forceBtn.addEventListener('click', function() { Na__DoReload(uiRefs, true); });
        overlay.addEventListener('mousedown', function(e) { if (e.target === overlay) onDismiss(); });

        Na__KeyHandler = function(e) {
            if (e.key === 'Escape' && !Na__Reloading) {
                e.preventDefault();
                e.stopPropagation();
                onDismiss();
            }
        };
        document.addEventListener('keydown', Na__KeyHandler, true);

        footer.appendChild(laterBtn);
        footer.appendChild(forceBtn);
        footer.appendChild(reloadBtn);
        dialog.appendChild(footer);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
        Na__Modal = overlay;

        try { reloadBtn.focus(); } catch (e) { /* focus failures are non-fatal */ }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Start and Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Build Current Status Snapshot for App Menus and Diagnostics
    // ------------------------------------------------------------
    function Na__GetStatus() {
        return {
            version         : '2.0.0',
            base            : Na__Base,
            name            : Na__Name,
            currentVersion  : Na__CurrentVersion(),
            lastCheckedAt   : Na__LastAt,
            lastStamp       : Na__LastStamp,
            lastAppPush     : Na__LastAppPush ? Object.assign({}, Na__LastAppPush) : null,
            pendingUpdate   : Na__PendingUpdate ? Object.assign({}, Na__PendingUpdate) : null,
            formatWhen      : Na__FormatWhen
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Boot Polling, Visibility Hooks, and Preview Mode
    // ------------------------------------------------------------
    function Na__Start() {
        var data = (Na__Script && Na__Script.dataset) || {};
        Na__Base        = String(data.appBase || '').trim();
        Na__Name        = String(data.appName || '').trim() || Na__Name;
        Na__VersionUrl  = String(data.appVersionUrl || '').trim();
        Na__VersionPath = String(data.appVersionPath || '').trim();
        Na__BootVersion = String(data.appCurrentVersion || '').trim();

        if (!Na__Base || Na__Base.charAt(0) !== '/' || !window.fetch || !window.Promise) return;
        if (Na__Base.charAt(Na__Base.length - 1) !== '/') Na__Base += '/';

        Na__ExtraBases = String(data.appExtraBases || '').split(',').map(function(prefix) {
            prefix = prefix.trim();
            if (!prefix || prefix.charAt(0) !== '/') return '';
            return prefix.charAt(prefix.length - 1) === '/' ? prefix : prefix + '/';
        }).filter(Boolean);
        Na__ExtrasToken = Na__ExtraBases.join(',');

        window.ValeAppUpdate = {
            Version   : '2.0.0',
            Check     : function(opts) { return Na__Check('manual', opts); },
            GetStatus : Na__GetStatus,
            ShowModal : function(customInfo) { Na__ShowModal(customInfo || Na__PendingUpdate); },
            Dismiss   : function() {
                Na__CloseModalOnly();
                if (Na__PendingUpdate) Na__ShowPill(Na__PendingUpdate);
            }
        };

        if (/[?&]app-update-preview=(modal|bar)\b/.test(window.location.search)) {
            Na__PreviewMode = true;
            Na__PendingUpdate = {
                stamp          : '20261216-160500',
                utc            : new Date().toISOString(),
                kind           : 'push',
                by             : 'adam',
                pushCount      : 1,
                fileCount      : 3,
                currentVersion : Na__CurrentVersion() || '0.10.28',
                serverVersion  : '0.10.29',
                urls           : [
                    Na__Base + 'index.html',
                    Na__Base + '02__Src__AppModules/35__System__SpecificationMode/Na__Specification__Config.json',
                    '/AppAssets__CommonApplicationAssets/Shared__AppUpdate/ValeShared__AppUpdate__.js'
                ]
            };
            Na__ShowModal(Na__PendingUpdate);
            return;
        }

        Na__Check('start');

        document.addEventListener('visibilitychange', function() {
            if (document.visibilityState === 'hidden') { Na__HiddenAt = Date.now(); return; }
            if (!Na__AwayMs || (Na__HiddenAt && Date.now() - Na__HiddenAt >= Na__AwayMs)) {
                Na__Check('resume');
            }
        });
        window.addEventListener('focus', function() {
            if (document.visibilityState === 'visible') Na__Check('focus');
        });
        window.addEventListener('pageshow', function(e) { if (e.persisted) Na__Check('resume'); });
        window.addEventListener('online', function() { Na__Check('online'); });
        setInterval(function() { if (document.visibilityState === 'visible') Na__Check('interval'); }, Na__EveryMs);
    }

    Na__Start();

// endregion -------------------------------------------------------------------

})();
